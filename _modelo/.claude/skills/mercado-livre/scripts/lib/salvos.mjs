// Modo assistido (5.96, D6): quando o Mercado Livre barra o Chrome de leitura, a pessoa abre a pagina
// no Chrome dela, rola ate o fim, salva com Ctrl+S (Pagina da Web, completa) em dados/ml-salvo/ e o
// leitor roda com --de-salvos. Esta lib acha o arquivo de cada pagina e carrega num Chrome local sem
// janela, com JavaScript desligado e a rede cortada: nada sai pra internet e o que a pagina salva
// rodaria fica parado. Quem le a pagina sao os mesmos leitores de DOM da coleta pelo robo.
// Casa arquivo com pagina por: o comentario "saved from url" que o Chrome grava no Ctrl+S (ainda nao
// conferido num Ctrl+S real, por isso nunca e o unico caminho), o link canonical ou o og:url da
// pagina, e por ultimo o nome do arquivo (MLB-123.html, MLB-123-opinioes.html, MLB-123-perguntas.html,
// busca-<termo>.html). O que nao esta salvo vira lista do que a pessoa ainda precisa salvar, nunca
// dado inventado.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { join, resolve, isAbsolute, relative, sep } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { RAIZ } from './raiz.mjs'

export const PASTA_SALVOS = 'dados/ml-salvo'

// a pasta do --de-salvos: sem valor, a padrao; caminho relativo parte da raiz do projeto. So vale
// dentro de dados/ml-salvo/ (subpasta pode): so ela fica fora do backup e do compartilhar, e a pagina
// salva leva nome e dados da conta. Conta o caminho real, entao nem .. nem juncao escapam dela.
export function pastaDosSalvos(valor, raiz = RAIZ) {
  const p = typeof valor === 'string' && valor.trim() ? valor.trim() : PASTA_SALVOS
  const pasta = isAbsolute(p) ? p : resolve(raiz, p)
  const base = resolve(raiz, PASTA_SALVOS)
  const real = c => (existsSync(c) ? realpathSync.native(c) : null)
  const [de, ate] = real(pasta) && real(base) ? [real(base), real(pasta)] : [base, pasta]
  const r = relative(de, ate)
  if (r === '..' || r.startsWith('..' + sep) || isAbsolute(r)) throw new Error(`a pasta do --de-salvos tem de ficar dentro de ${PASTA_SALVOS}/, a unica fora do backup (a pagina salva leva dados da sua conta). Salve as paginas la e rode com --de-salvos ${PASTA_SALVOS}`)
  return pasta
}

// --de-salvos [pasta] numa lista de argumentos: null sem a flag; a pasta (ou a padrao) com ela
export function deSalvosNoArgv(argv) {
  const i = argv.indexOf('--de-salvos')
  if (i < 0) return null
  const v = argv[i + 1]
  return v && !v.startsWith('--') ? v : PASTA_SALVOS
}

const ehHttp = u => { try { return /^https?:$/.test(new URL(u).protocol) } catch { return false } }
const atributo = (tag, nome) => {
  const m = tag.match(new RegExp(`\\b${nome}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'))
  return m ? (m[2] ?? m[3]).replace(/&amp;/g, '&') : null
}

// O endereco de origem gravado no arquivo: comentario do Ctrl+S, canonical, og:url. null sem nenhum.
export function urlDoSalvo(html) {
  const s = String(html ?? '')
  const salvo = s.match(/<!--\s*saved from url=\(\d+\)(\S+?)\s*-->/i)
  if (salvo && ehHttp(salvo[1])) return salvo[1]
  for (const tag of s.match(/<link\b[^>]*>/gi) || []) {
    if (/^canonical$/i.test(atributo(tag, 'rel') || '') && ehHttp(atributo(tag, 'href'))) return atributo(tag, 'href')
  }
  for (const tag of s.match(/<meta\b[^>]*>/gi) || []) {
    if (/^og:url$/i.test(atributo(tag, 'property') || '') && ehHttp(atributo(tag, 'content'))) return atributo(tag, 'content')
  }
  return null
}

// Que pagina e pelo endereco: busca (lista.), todas as opinioes, perguntas ou anuncio.
export function tipoDaUrl(url) {
  let u
  try { u = new URL(url) } catch { return null }
  if (!/(^|\.)mercadoli[vb]re\.com(\.[a-z]{2})?$/i.test(u.hostname)) return null
  if (/^lista\./i.test(u.hostname)) return 'busca'
  if (u.pathname.startsWith('/noindex/catalog/reviews/')) return 'opinioes'
  if (/\/(perguntas|questions)(\/|$)/i.test(u.pathname)) return 'perguntas'
  return 'anuncio'
}

function tipoDoNome(nome) {
  if (/opini|reviews/i.test(nome)) return 'opinioes'
  if (/pergunta|questions/i.test(nome)) return 'perguntas'
  if (/^busca[-_ ]/i.test(nome)) return 'busca'
  return /MLBU?-?\d/i.test(nome) ? 'anuncio' : null
}

// sem acento e com hifen: busca-nestle.html casa com a busca de Nestlé
function slugLimpo(s) {
  let t = String(s ?? '')
  try { t = decodeURIComponent(t) } catch {}
  return t.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase().replace(/[\s_]+/g, '-')
}
// o termo da busca no endereco (lista.mercadolivre.com.br/<termo>), no formato do nome do arquivo
export function slugDaBusca(url) {
  try { const p = new URL(url).pathname.split('/').filter(Boolean)[0]; return p ? slugLimpo(p.split('#')[0]) : null } catch { return null }
}
const slugDoNome = nome => { const m = nome.match(/^busca[-_ ](.+?)\.html?$/i); return m ? slugLimpo(m[1]) : null }

// Os .html da pasta (so o primeiro nivel: a pasta _files do Ctrl+S guarda as pecas da pagina), em
// ordem de nome. idDe tira o codigo do anuncio de um texto (o idDoAnuncio da espionagem).
export function listarSalvos(pasta, { idDe = () => null } = {}) {
  if (!existsSync(pasta) || !statSync(pasta).isDirectory()) throw new Error(`nao achei a pasta ${pasta}. Salve as paginas do Mercado Livre nela com Ctrl+S (Pagina da Web, completa) e rode de novo`)
  const nomes = readdirSync(pasta).filter(n => /\.html?$/i.test(n) && statSync(join(pasta, n)).isFile()).sort()
  return nomes.map(nome => {
    const arquivo = join(pasta, nome)
    const url = urlDoSalvo(readFileSync(arquivo, 'utf8'))
    const tipo = tipoDaUrl(url) || tipoDoNome(nome)
    return { arquivo, nome, url, tipo, ids: [...new Set([idDe(url ?? ''), idDe(nome)].filter(Boolean))], slug: tipo === 'busca' ? (slugDoNome(nome) || slugDaBusca(url)) : null }
  })
}

const caminho = u => { try { return decodeURIComponent(new URL(u).pathname).replace(/\/+$/, '').toLowerCase() } catch { return null } }

// O arquivo de uma pagina: pelo endereco salvo (com o mesmo codigo), pelo codigo do anuncio ou, na
// busca, pelo termo.
// Devolve todos os que casam, em ordem de nome; quem usa fica com o primeiro e avisa da sobra.
export function acharSalvos(salvos, { tipo, url, ids = [], slug = null }) {
  const alvo = caminho(url)
  const doTipo = salvos.filter(s => s.tipo === tipo)
  // o mesmo caminho com outro codigo (o item_id do catalogo /p/ escolhe o vendedor) e outro anuncio
  const mesmoCodigo = s => !ids.length || !s.ids.length || s.ids.some(i => ids.includes(i))
  const porUrl = doTipo.filter(s => s.url && alvo && caminho(s.url) === alvo && mesmoCodigo(s))
  if (porUrl.length) return porUrl
  if (tipo === 'busca') return doTipo.filter(s => slug && s.slug === slug)
  return doTipo.filter(s => s.ids.some(i => ids.includes(i)))
}

// Nome que a pessoa da ao arquivo que falta
export function nomeSugerido({ tipo, id, slug }) {
  if (tipo === 'busca') return `busca-${slug}.html`
  const base = String(id || 'MLB-codigo').replace(/^(MLBU?)(\d)/, '$1-$2')
  return tipo === 'anuncio' ? `${base}.html` : `${base}-${tipo}.html`
}

// Comeco do erro de pagina que nao foi salva: quem grava por cima (a esteira) reconhece por ele e nao
// troca o que o robo ja tinha lido por esse erro
export const FALTA_SALVO = 'falta a pagina salva de '
export const faltouSalvo = texto => String(texto ?? '').includes(FALTA_SALVO)

// O abrir do modo assistido, no lugar do abrir que vai ao Mercado Livre: recebe o mesmo endereco
// (e o anuncio dono, na pagina de opinioes e de perguntas) e carrega o arquivo salvo. Devolve o
// salvo, com o endereco de origem. Falta anotada em faltando, sobra em avisos.
export function abrirDoSalvo(page, salvos, { idDe = () => null } = {}) {
  const faltando = []
  const avisos = []
  const abrir = async (url, anuncio) => {
    const tipo = tipoDaUrl(url) || 'anuncio'
    const ids = [...new Set([anuncio?.id, idDe(url)].filter(Boolean))]
    const slug = tipo === 'busca' ? slugDaBusca(url) : null
    const achados = acharSalvos(salvos, { tipo, url, ids, slug })
    if (!achados.length) {
      const nome = nomeSugerido({ tipo, id: ids[0], slug })
      if (!faltando.some(f => f.url === url)) faltando.push({ url, nome })
      throw new Error(`${FALTA_SALVO}${url} (salve com Ctrl+S como ${nome})`)
    }
    if (achados.length > 1) avisos.push(`${achados.length} arquivos servem pra ${url}; usei ${achados[0].nome} (${achados.slice(1).map(s => s.nome).join(', ')} ficaram de fora)`)
    ALVO.set(page, pathToFileURL(achados[0].arquivo).href)
    await page.goto(pathToFileURL(achados[0].arquivo).href, { waitUntil: 'load', timeout: 45000 })
    return achados[0]
  }
  return Object.assign(abrir, { faltando, avisos })
}

// O que o leitor imprime no fim do modo assistido
export function recadoDosSalvos(abrir) {
  const linhas = [...abrir.avisos]
  if (abrir.faltando.length) {
    linhas.push(`modo assistido: faltam ${abrir.faltando.length} pagina(s) salva(s). Abra cada uma no seu Chrome, role ate o fim, salve com Ctrl+S (Pagina da Web, completa) na pasta dos salvos com o nome indicado e rode de novo:`)
    for (const f of abrir.faltando) linhas.push(`  ${f.url}  ->  ${f.nome}`)
  }
  return linhas
}

// O arquivo que o abrirDoSalvo mandou abrir em cada aba: a unica navegacao que o leitor deixa passar
const ALVO = new WeakMap()

// A pagina real do ML traz <noscript><meta http-equiv="refresh" content="0;URL=//www.mercadolivre..."> e,
// com o JavaScript desligado, o noscript vale: o refresh levaria a aba pra fora do arquivo (o // vira
// file://www.mercadolivre..., caminho de rede no Windows) e o leitor caia com "Execution context was
// destroyed". O arquivo vai pra aba sem nenhum meta refresh, byte a byte igual no resto.
const META_REFRESH = /<meta\b[^>]*\bhttp-equiv\s*=\s*["']?refresh\b[^>]*>/gi
export const semRefresh = html => html.replace(META_REFRESH, '')

// file: sem host e o disco; com host (file://servidor/...) e rede
const ehDisco = u => { try { const x = new URL(u); return x.protocol === 'file:' && !x.hostname } catch { return false } }

// Chrome local sem janela, sem JavaScript e com a rede cortada, so pra ler arquivo salvo. Navegacao so
// pro arquivo que o abrirDoSalvo pediu, servido sem meta refresh; qualquer outra (refresh, outro
// arquivo, rede) e cortada. Peca da pagina (a pasta _files) so do disco. O Playwright vem do pacote
// Mercado Livre.
export async function abrirLeitorDeSalvos({ carregar = () => import('playwright') } = {}) {
  let pw
  try { pw = await carregar() } catch { throw new Error('o Playwright nao esta instalado. Rode na raiz do projeto: npm install --prefix .claude/skills/mercado-livre') }
  const chromium = pw.chromium || pw.default?.chromium
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const ctx = await browser.newContext({ javaScriptEnabled: false })
    const page = await ctx.newPage()
    await page.route(/^https?:/, r => r.abort())
    await page.route(/^file:/, async r => {
      const req = r.request()
      const url = req.url()
      if (!req.isNavigationRequest()) return ehDisco(url) ? r.continue() : r.abort()
      if (req.frame() !== page.mainFrame() || url !== ALVO.get(page) || !ehDisco(url)) return r.abort()
      const bytes = readFileSync(fileURLToPath(url))
      return r.fulfill({ status: 200, contentType: 'text/html', body: Buffer.from(semRefresh(bytes.toString('latin1')), 'latin1') })
    })
    return { page, fechar: () => browser.close() }
  } catch (e) { await browser.close().catch(() => {}); throw e }
}
