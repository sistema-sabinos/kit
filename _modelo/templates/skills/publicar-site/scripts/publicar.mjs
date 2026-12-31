// Publica uma pagina HTML na Cloudflare Pages levando so ela e os arquivos que ela chama. O programa da Cloudflare
// sobe a pasta inteira que receber (pula nove nomes, e .env, _contexto/ e dados/ nao estao entre eles): por isso a
// pagina vai pra uma pasta limpa fora do projeto, e e essa que sobe.
// Cada envio sai num ramo sorteado e ganha endereco proprio: ninguem adivinha o link, e a pagina mandada pro cliente
// anterior segue no ar. O link mostra sempre o ultimo envio do ramo dele: com --mesmo-link, a pagina corrigida vai pro
// link que o cliente ja tem. Com --fixo vai pro endereco principal do projeto e troca tudo que estava la.
// Uso, da raiz do projeto (o ensaio roda tambem sem o --env-file):
//   node --env-file=.env .claude/skills/publicar-site/scripts/publicar.mjs <pagina.html> --ensaio   monta e lista, sem rede
//   node --env-file=.env .claude/skills/publicar-site/scripts/publicar.mjs <pagina.html> [--fixo | --mesmo-link <link>]
// Saida: 0 no ar (ou ensaio sem problema), 1 recusado ou envio que nao terminou, 2 uso errado.
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const API = 'https://api.cloudflare.com/client/v4'
// conferido em 2026-12-30: developers.cloudflare.com/pages/platform/limits/
export const LIMITE = 25 * 1024 * 1024
const PRAZO_API_MS = 30_000
// a primeira vez baixa o programa; fica abaixo dos 10 minutos que o terminal da IA espera
const PRAZO_ENVIO_MS = 8 * 60_000
const WINDOWS = process.platform === 'win32'

// o que uma pagina mostra: imagem, video, som, legenda, estilo, letra e script. Planilha, .md, PDF e outra pagina ficam
const TIPOS = 'png|jpe?g|gif|webp|avif|svg|ico|mp4|webm|mov|mp3|m4a|wav|ogg|vtt|css|m?js|woff2?|ttf|otf|eot'
const SOBE = new RegExp(`\\.(?:${TIPOS})$`, 'i')
const FOTO_DE_OUTRO_TIPO = /\.(?:jfif|hei[cf]|bmp|tiff?)$/i
// nome de arquivo desses escrito em qualquer canto do texto. Entre aspas ele pode ter espaco; solto, a busca so comeca
// no inicio da palavra, senao uma foto embutida de alguns MB levaria horas
const CITADO = new RegExp(`"([^"\\n]+\\.(?:${TIPOS}))(?=["?#])|'([^'\\n]+\\.(?:${TIPOS}))(?=['?#])|(?<![^\\s"'()<>=,;\`])([^\\s"'()<>=,;\`]+\\.(?:${TIPOS}))(?![\\w-])`, 'gi')
// dado do negocio, e tudo que comeca com ponto (.env, .git, .claude)
const GUARDADO = /^(?:\.|(?:_contexto|_memoria|dados)$)/i
// endereco da internet, ou pedaco da propria pagina: fica como esta
const DE_FORA = /^(?:#|\/\/|(?!file:)[a-z][a-z0-9+.-]+:)/i
// ao lado da pagina, uma linha por link: a lista da Cloudflare so mostra o sorteio, sem dizer de qual pagina ele e
const REGISTRO = 'links-publicados.md'

const MOTIVO = {
  fora: 'fica fora da pasta da página. Copie pra perto dela e troque o caminho na página',
  inteiro: 'é caminho deste computador, que no ar não existe. Deixe o arquivo perto da página e chame só pelo nome, como fotos/logo.png',
  guardado: 'é guardado do negócio e nunca vai pro ar. Se for foto da página, copie pra perto dela',
  tipo: 'esse tipo de arquivo não sobe com a página, que leva só foto, vídeo, som, estilo, letra e script. Tire ele dela',
  formato: 'foto nesse formato não abre em todo navegador. Salve como JPG ou PNG e troque o nome na página',
  ausente: 'a página chama esse arquivo e ele não existe; no ar ela sairia quebrada. Traga o arquivo ou tire ele da página',
  atalho: 'é um atalho que leva pra fora da pasta da página. Troque pelo arquivo de verdade',
  grafia: 'a página escreve esse nome de dois jeitos, um com maiúscula e outro com minúscula, e no ar são endereços diferentes. Deixe igual nos dois lugares',
}
const CHAVE_RECUSADA = 'a Cloudflare recusou a chave. Confira no .env se o CLOUDFLARE_API_TOKEN tem a permissão "Cloudflare Pages" de editar e se o CLOUDFLARE_ACCOUNT_ID é da mesma conta.'

// A marca que o kit deixa quando falta resposta. CAMPO, XIS e TAMANHO sao copia da leitura da /humanizar
// (scripts/lib/pendencia.mjs), que este molde nao alcanca; a bancada cobra as duas iguais
const CAMPO = /\[\s*(?:(?:[aà]\s+)?preencher\b[^[\]]*|[aà]\s+(?:confirmar|definir)\b[^[\]]*|(?:confirmar|definir)\s*)\](?!\()|\{\{[^{}]*\}\}/
// "XX" no lugar de numero: junto de moeda, porcentagem, medida, prazo ou de outro "XX"
const XIS = [
  /(?:r|us)\$\s*x+(?![a-z0-9])(?:[.,]x+)*/, // R$ XX, R$ X,XX
  /(?<![a-z0-9])x+(?:[.,]x+)?\s?%/, // XX%
  /(?<![a-z0-9])x{2,}(?:(?:[,./:-]|\s+x\s+)x{2,})+(?![a-z0-9])/, // XX/XX/XXXX, XX x XX
  /(?<![a-z0-9])x{2,}\s?(?:cm|mm|km|kg|mg|ml|mah|hz|rpm|watts?|volts?|litros?|gramas?|metros?|dias?|horas?|semanas?|m[eê]s(?:es)?|minutos?|parcelas?|vezes|unidades?|pe[cç]as?|itens|fotos|p[aá]ginas?)(?![a-z0-9])/,
  /(?<![a-z0-9])x{2,}\s(?:g|l|m|w|v)(?![a-z0-9])/, // XX g
]
const TAMANHO = /^X+\s[GLM]$/
// chave dupla que ficou aberta tambem e pendencia
const ABERTA = /\{\{[^{}<\n]{0,60}/
const uma = lista => new RegExp(lista.map(r => r.source).join('|'), 'gi')
const MARCA = uma([CAMPO, ABERTA]), MARCA_NO_TEXTO = uma([CAMPO, ABERTA, ...XIS])
// no codigo vale so a forma que nao se confunde com ele: [confirmar] pode ser variavel, e style={{...}} e React
const MARCA_NO_CODIGO = /\[\s*(?:(?:A\s+)?PREENCHER\b[^[\]]*|[Aa]\s+(?:confirmar|definir|CONFIRMAR|DEFINIR)\b[^[\]]*)\]|\{\{\s*[\p{L}\p{N}_ .-]+\}\}/gu

class Parada extends Error {}

const peso = b => b < 1024 * 1024 ? `${Math.ceil(b / 1024)} KB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
const semEntidade = s => s.replace(/&quot;/g, '"').replace(/&(?:#39|apos);/g, "'").replace(/&amp;/g, '&')
// o caminho como esta escrito, sem o que vem depois de ? ou #
function limpo(endereco) {
  const caminho = endereco.split(String.fromCharCode(92)).join('/').split(/[?#]/)[0]
  try { return decodeURIComponent(caminho) } catch { return caminho } // % solto no nome: vale como esta escrito
}

// ---- o que a pagina chama

const doCss = css => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?:url\(|@import)\s*(?:"([^"]*)"|'([^']*)')|url\(\s*([^)"'\s]+)/gi)].map(m => m[1] ?? m[2] ?? m[3])
const doSrcset = lista => [...(lista ?? '').matchAll(/[\s,]*(\S*[^\s,])(?:,|\s+[^,]*(?:,|$)|$)/g)].map(m => m[1])

// chama: o que a pagina carrega sozinha; links: o que a pessoa clica. Comentario e texto de script ficam de fora: o
// script monta endereco em pedacos, e pedaco nao e arquivo
function lerPagina(html) {
  const chama = [], links = []
  const semMiolo = html.replace(/<!--[\s\S]*?-->|<script\b([^>]*)>[\s\S]*?<\/script\s*>|<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi, (_, script, css) => {
    if (css) chama.push(...doCss(css))
    return script === undefined ? '' : `<script ${script}>`
  })
  for (const [, nome, miolo] of semMiolo.matchAll(/<([a-z][a-z0-9:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi)) {
    const tag = nome.toLowerCase(), a = {}
    for (const [, chave, d, s, n] of miolo.matchAll(/([^\s"'<>/=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g)) a[chave.toLowerCase()] ??= semEntidade(d ?? s ?? n)
    chama.push(a.src, a.poster, ...doSrcset(a.srcset), ...doSrcset(a.imagesrcset), ...doCss(a.style ?? ''))
    if (tag === 'object') chama.push(a.data)
    if (tag === 'use' || tag === 'image') chama.push(a.href ?? a['xlink:href'])
    if (tag === 'link' && /\b(?:stylesheet|icon|preload|modulepreload)\b/i.test(a.rel)) chama.push(a.href)
    if (tag === 'a' || tag === 'area') links.push(a.href)
  }
  const locais = lista => lista.map(u => (u ?? '').trim()).filter(u => !DE_FORA.test(u) && u.split(/[?#]/)[0])
  return { chama: locais(chama), links: [...new Set(locais(links))] }
}

// ---- a pasta limpa

// caminho dentro da raiz, com barra normal, ou null quando sai dela
function dentro(raiz, alvo) {
  const r = relative(raiz, alvo)
  return !r || r === '..' || r.startsWith('..' + sep) || isAbsolute(r) ? null : r.split(sep).join('/')
}
const barrado = rel => rel.split('/').some(p => GUARDADO.test(p)) ? MOTIVO.guardado : SOBE.test(rel) ? null : FOTO_DE_OUTRO_TIPO.test(rel) ? MOTIVO.formato : MOTIVO.tipo

// o arquivo que um endereco da pagina chama, ou o motivo de ele nao subir. Quem diz se ele e guardado e o caminho de
// verdade no disco, porque atalho com nome de foto pode levar pra outro lugar
function achar(endereco, base, raiz, raizReal) {
  const caminho = limpo(endereco)
  if (/^(?:file:|[a-z]:|\/)/i.test(caminho)) return { motivo: MOTIVO.inteiro }
  const abs = resolve(base, caminho), rel = dentro(raiz, abs)
  if (!rel) return { motivo: MOTIVO.fora }
  let real
  try { real = realpathSync.native(abs) } catch { return { motivo: MOTIVO.ausente } }
  const relReal = dentro(raizReal, real)
  const motivo = relReal ? barrado(relReal) : MOTIVO.atalho
  return motivo ? { motivo } : { rel, abs, real }
}

// colchete e espaco escritos em codigo (&#91;) aparecem iguais na tela. Copia da leitura da /humanizar; a quebra de linha fica como
// esta, pra conta das linhas nao mudar
const ENTIDADE = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const comLetra = t => t.replace(/&(#\d+|#x[0-9a-f]+|nbsp|amp|lt|gt|quot|apos);/gi, (m, e) => {
  const k = e.toLowerCase(), codigo = k[1] === 'x' ? parseInt(k.slice(2), 16) : Number(k.slice(1))
  return k[0] !== '#' ? ENTIDADE[k] : codigo > 31 && codigo <= 0x10ffff ? String.fromCodePoint(codigo) : m
})

function pendencias(texto, ehPagina) {
  const achadas = []
  const procurar = (onde, marca) => {
    for (const m of onde.matchAll(marca)) if (!TAMANHO.test(m[0])) achadas.push({ linha: onde.slice(0, m.index).split('\n').length, ficou: m[0].replace(/\s+/g, ' ').slice(0, 80) })
  }
  procurar(texto, MARCA_NO_CODIGO)
  if (ehPagina) {
    const apagar = m => m.replace(/[^\n]+/g, l => ' '.repeat(l.length))
    const semScript = texto.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, apagar)
    // o "XX" vale so no texto que a pessoa le: foto e letra embutidas podem ter "XX/XX" no meio
    const lido = semScript.replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>|<(?:"[^"]*"|'[^']*'|[^'">])*>/gi, apagar)
    procurar(comLetra(semScript), MARCA)
    procurar(comLetra(lido), MARCA_NO_TEXTO)
  }
  return achadas.sort((a, b) => a.linha - b.linha).map(a => `linha ${a.linha}: ficou ${a.ficou} sem resposta`)
}

// O que a pagina, o estilo e o script citam pelo nome, existe aqui e nao subiu. O leitor nao conhece todo jeito de chamar
// arquivo (data-src, import dentro de script, foto dentro de SVG): em vez de calar, ele conta. Endereco escrito num script
// parte da pasta dele ou da pasta da pagina
function esquecidos(textos, lista, links, raiz) {
  const clicados = new Set(links.map(limpo)), achados = new Set()
  for (const [rel, texto] of textos) {
    for (const [, duplas, simples, solto] of texto.replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, '').matchAll(CITADO)) {
      const nome = limpo(duplas ?? simples ?? solto)
      if (DE_FORA.test(nome) || clicados.has(nome)) continue
      const aqui = [resolve(raiz, dirname(rel), nome), resolve(raiz, nome)].filter(f => existsSync(f) && statSync(f).isFile())
      if (aqui.length && !aqui.some(f => lista.has(dentro(raiz, f)))) achados.add(dentro(raiz, aqui[0]) ?? nome)
    }
  }
  return [...achados]
}

// Monta em `destino` a pasta que sobe: a pagina vira index.html (o nome dela, que costuma ter o do cliente, nao vai pro
// endereco), e cada arquivo entra com o nome por que a pagina chama, porque la maiuscula e minuscula sao diferentes
function montar(pagina, destino) {
  const nome = basename(pagina)
  if (!/\.html?$/i.test(nome)) throw new Parada(`Só publico página HTML, e ${nome} é outro tipo de arquivo.`)
  let html
  try { html = readFileSync(pagina, 'utf8') } catch (e) {
    throw new Parada(e.code === 'ENOENT' ? `Não achei a página ${nome}. Confira o nome e a pasta.` : `A página ${nome} está aí, mas não consegui abrir. Feche o programa que está com ela aberta e rode de novo.`)
  }
  if (!/<(?:!doctype\s+html|html|head|body)\b/i.test(html)) throw new Parada(`O arquivo ${nome} não tem uma página HTML dentro.`)
  const raiz = dirname(resolve(pagina)), raizReal = realpathSync.native(raiz)
  const lista = new Map(), textos = new Map(), problemas = new Set()
  mkdirSync(destino, { recursive: true })
  const levar = (rel, origem, chamado) => {
    const tamanho = statSync(origem).size
    if (tamanho > LIMITE) { problemas.add(`${chamado}: tem ${peso(tamanho)}, e a Cloudflare aceita até ${LIMITE / 1024 / 1024} MB por arquivo. Diminua ele e rode de novo`); return '' }
    const dado = readFileSync(origem)
    mkdirSync(dirname(join(destino, rel)), { recursive: true })
    writeFileSync(join(destino, rel), dado)
    lista.set(rel, tamanho)
    const texto = /\.(?:html|css|m?js|svg)$/i.test(rel) ? dado.toString('utf8') : ''
    textos.set(rel, texto)
    for (const p of pendencias(texto, rel === 'index.html')) problemas.add(rel === 'index.html' ? p : `${rel}, ${p}`)
    return texto
  }
  levar('index.html', pagina, nome)
  const { chama, links } = lerPagina(html)
  const fila = chama.map(endereco => ({ endereco, base: raiz, por: '' }))
  // a fila cresce no caminho: cada estilo traz o que ele mesmo chama
  for (const { endereco, base, por } of fila) {
    const { motivo, rel, abs, real } = achar(endereco, base, raiz, raizReal)
    if (motivo) { problemas.add(`${endereco}${por}: ${motivo}`); continue }
    if (lista.has(rel)) continue
    const texto = levar(rel, real, endereco + por)
    if (!/\.css$/i.test(rel)) continue
    for (const e of doCss(texto)) if (!DE_FORA.test(e) && e.split(/[?#]/)[0]) fila.push({ endereco: e, base: dirname(abs), por: ` (chamado por ${rel})` })
  }
  // no Windows e no Mac, Fotos/ e fotos/ sao a mesma pasta: o segundo nome cai dentro do primeiro e no ar nao existe
  const montados = new Set(readdirSync(destino, { recursive: true }).map(f => f.split(sep).join('/')))
  for (const rel of lista.keys()) if (!montados.has(rel)) problemas.add(`${rel}: ${MOTIVO.grafia}`)
  // link pra propria pagina, ou pra foto que subiu, funciona no ar
  const semDestino = links.filter(l => !['/', './', 'index.html', nome].includes(limpo(l)) && !lista.has(dentro(raiz, resolve(raiz, limpo(l)))))
  return { nome, lista, problemas: [...problemas], links: semDestino, citados: esquecidos(textos, lista, links, raiz) }
}

// ---- os links que ja sairam

const CABECALHO = '# Links publicados desta pasta\n\nQuem escreve aqui é a `/publicar-site`. Este arquivo é o único lugar que diz qual link é de qual página: não apague.\n\n'

// da linha mais velha pra mais nova
function anotados(registro) {
  let texto
  try { texto = readFileSync(registro, 'utf8') } catch { return [] }
  return texto.split(/\r?\n/).map(l => /^- (\S+) \| (.+) \| (https:\S+)$/.exec(l)).filter(Boolean).map(([linha, dia, nome, link]) => ({ linha, dia, nome, link }))
}

function anotar(registro, nome, link) {
  const antes = existsSync(registro) ? readFileSync(registro, 'utf8') : CABECALHO
  writeFileSync(registro, `${antes.replace(/\n?$/, '\n')}- ${new Date().toLocaleDateString('sv-SE')} | ${nome} | ${link}\n`)
}

function lerLink(link) {
  const [, ramo, dominio] = /^(?:https:\/\/)?([0-9a-f]{20})\.([a-z0-9-]+\.pages\.dev)(?:[/?#]|$)/i.exec(link) ?? []
  if (!ramo) throw new Parada(`Nada foi pro ar: ${link} não é link próprio deste comando, que começa com 20 letras e números. Copie o link inteiro, do ${REGISTRO}. A página do endereço principal se troca com --fixo.`)
  return { ramo: ramo.toLowerCase(), dominio: dominio.toLowerCase() }
}

// ---- a Cloudflare

function conferirEnv(env) {
  const faltam = ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_PROJECT_NAME'].filter(n => !env[n])
  if (faltam.length) throw new Parada(`Nada foi pro ar: falta no .env ${faltam.join(', ')} (ou o comando rodou sem o --env-file=.env).`)
  if (!/^[0-9a-f]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID)) throw new Parada('Nada foi pro ar: o CLOUDFLARE_ACCOUNT_ID do .env não parece um ID de conta, que tem 32 letras e números.')
  // o nome vai pro endereco e pra linha de comando
  if (!/^[a-z0-9][a-z0-9-]*$/.test(env.CLOUDFLARE_PROJECT_NAME)) throw new Parada('Nada foi pro ar: o CLOUDFLARE_PROJECT_NAME do .env só pode ter letra minúscula, número e hífen, como loja-da-maria.')
}

async function falar(pedir, env, method, caminho, corpo) {
  try {
    const r = await pedir(`${API}/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/pages/projects${caminho}`, {
      method,
      headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`, 'Content-Type': 'application/json' },
      body: corpo && JSON.stringify(corpo),
      signal: AbortSignal.timeout(PRAZO_API_MS),
    })
    const j = await r.json()
    return { status: r.status, projeto: j.result, erro: j.errors?.[0] }
  } catch { throw new Parada('Nada foi pro ar: não consegui falar com a Cloudflare. Confira a internet e rode de novo.') }
}

function recusada({ status, erro }) {
  if (status === 401 || status === 403 || /auth/i.test(erro?.message)) return new Parada(`Nada foi pro ar: ${CHAVE_RECUSADA}`)
  return new Parada(`Nada foi pro ar: a Cloudflare não aceitou o projeto (${erro?.message ?? `código ${status}`}). Tente daqui a pouco; se repetir, confira o CLOUDFLARE_PROJECT_NAME do .env.`)
}

// O projeto nasce por aqui, antes do envio: o programa da Cloudflare, rodado por uma IA, manda projeto novo pra outro
// servico dela. So cria com o codigo de projeto que nao existe (o mesmo que o programa confere): conta errada tambem da 404
async function projetoPronto(pedir, env, dizer) {
  const nome = env.CLOUDFLARE_PROJECT_NAME
  const achado = await falar(pedir, env, 'GET', `/${nome}`)
  if (achado.projeto) return achado.projeto
  if (achado.erro?.code !== 8000007) throw recusada(achado)
  const novo = await falar(pedir, env, 'POST', '', { name: nome, production_branch: 'main' })
  if (!novo.projeto) throw recusada(novo)
  dizer(`Criei o projeto ${nome} na sua conta da Cloudflare.`)
  return novo.projeto
}

// No Windows o npx e um .cmd, que so sobe pelo shell, e ali a linha vai inteira: nada nela tem espaco nem caractere de
// comando, porque a pasta entra pelo cwd e projeto e ramo ja passaram na conferencia. O prazo do proprio spawn mataria
// so o shell e o envio seguiria sozinho; por isso o cronometro daqui derruba a arvore toda
export function rodarWrangler(args, { cwd, env, prazo = PRAZO_ENVIO_MS }) {
  const [npx, ...resto] = ['npx', '--yes', 'wrangler@4', ...args]
  const op = { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }
  return new Promise(pronto => {
    const filho = WINDOWS ? spawn([npx, ...resto].join(' '), { ...op, shell: true }) : spawn(npx, resto, op)
    let saida = ''
    const fim = r => { clearTimeout(cronometro); pronto({ codigo: null, saida, ...r }) }
    for (const cano of [filho.stdout, filho.stderr]) cano.setEncoding('utf8').on('data', d => { saida += d })
    const cronometro = setTimeout(() => {
      if (WINDOWS) spawnSync('taskkill', ['/PID', String(filho.pid), '/T', '/F'], { stdio: 'ignore', timeout: 10_000 })
      else filho.kill()
      filho.stdout.destroy()
      filho.stderr.destroy()
      filho.unref()
      fim({ estourou: true })
    }, prazo)
    filho.on('error', e => fim({ saida: e.message }))
    filho.on('close', codigo => fim({ codigo }))
  })
}

const COR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g')

function porqueParou({ saida, estourou }) {
  if (estourou) return `passou de ${PRAZO_ENVIO_MS / 60_000} minutos e foi interrompido. Confira a internet e rode de novo.`
  const dito = saida.replace(COR, '')
  if (/not recognized|reconhecido como|spawn npx/i.test(dito)) return 'não achei o npx, que vem junto com o Node. Instale o Node de novo e repita.'
  if (/requires at least Node/i.test(dito)) return 'o programa da Cloudflare pede um Node mais novo que o deste computador. Atualize o Node e repita.'
  if (/authentication error/i.test(dito)) return CHAVE_RECUSADA
  if (/fetch failed|\b(?:ENOTFOUND|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN)\b/.test(dito)) return 'a internet caiu no meio do envio. Confira a conexão e rode de novo.'
  const linhas = dito.split('\n').map(l => l.trim()).filter(Boolean), i = linhas.findIndex(l => /error/i.test(l))
  return ['o programa da Cloudflare parou. Rode de novo; se repetir, foi isto que ele disse:', ...linhas.slice(i < 0 ? -4 : i).slice(0, 4)].join('\n')
}

// ---- do comeco ao fim. Devolve o codigo de saida; o teste passa a rede, o programa e a tela dele

export async function publicar(args, { env = process.env, pedir = fetch, rodar = rodarWrangler, log = console.log, erro = console.error, temp = tmpdir() } = {}) {
  const fixo = args.includes('--fixo'), i = args.indexOf('--mesmo-link'), pedido = i < 0 ? null : args[i + 1]
  const [pagina, ...sobra] = args.filter((a, n) => a !== '--ensaio' && a !== '--fixo' && (i < 0 || (n !== i && n !== i + 1)))
  if (!pagina || sobra.length || pagina.startsWith('--') || (i >= 0 && (fixo || !pedido || pedido.startsWith('--')))) { erro('uso: publicar.mjs <pagina.html> [--ensaio] [--fixo | --mesmo-link <link>]'); return 2 }
  const chaves = [env.CLOUDFLARE_API_TOKEN, env.CLOUDFLARE_ACCOUNT_ID].filter(Boolean)
  const semChave = texto => chaves.reduce((t, c) => t.split(c).join('(chave)'), texto)
  const dizer = (...linhas) => log(semChave(linhas.join('\n')))
  const pasta = mkdtempSync(join(temp, 'publicar-site-'))
  try {
    const mesmo = pedido && lerLink(pedido)
    const { nome, lista, problemas, links, citados } = montar(pagina, join(pasta, 'site'))
    if (problemas.length) throw new Parada(['Nada foi pro ar. Antes, acerte isto:', ...problemas.map(p => `- ${p}`)].join('\n'))
    dizer('Sobe isto, e mais nada:', ...[...lista].map(([rel, b]) => `- ${rel === 'index.html' ? `${nome} (a página)` : rel}, ${peso(b)}`))
    if (citados.length) dizer(`Atenção: a página cita arquivo que existe aqui e não está subindo: ${citados.join(', ')}. Se ela usa mesmo, ponha no <head> dela <link rel="preload" href="${citados[0]}">, um pra cada, e ensaie de novo.`)
    if (links.length) dizer(`Atenção: estes links da página, no ar, voltam pra ela mesma, porque o arquivo deles não sobe: ${links.join(', ')}.`)
    const registro = join(dirname(resolve(pagina)), REGISTRO), jaForam = anotados(registro)
    if (mesmo) {
      const atual = jaForam.findLast(a => a.link === `https://${mesmo.ramo}.${mesmo.dominio}`)
      dizer(atual ? `Esse link hoje mostra ${atual.nome}, de ${atual.dia}. Quem tem ele vai ver esta página.`
        : `Esse link não está anotado em ${REGISTRO}, ao lado da página. Confira se ele é mesmo de quem vai receber esta página: quem tem ele vai ver ela.`)
    } else if (!fixo && jaForam.length) {
      dizer('Desta pasta já foram pro ar:', ...jaForam.filter((a, n) => n >= jaForam.length - 5 || a.nome === nome).map(a => a.linha),
        'Se esta página corrige uma delas, o link que a pessoa já tem continua com a versão antiga. Pra corrigir nele, use --mesmo-link e o link dela.')
    }
    if (args.includes('--ensaio')) {
      const onde = fixo ? `endereço principal do projeto ${env.CLOUDFLARE_PROJECT_NAME} e troca tudo que está nele` : `projeto ${env.CLOUDFLARE_PROJECT_NAME}`
      dizer(`Ensaio: nada saiu deste computador.${env.CLOUDFLARE_PROJECT_NAME ? ` Sem o --ensaio, vai pro ${onde}.` : ''}`)
      return 0
    }
    conferirEnv(env)
    const projeto = await projetoPronto(pedir, env, dizer)
    const dominio = projeto.subdomain ?? `${env.CLOUDFLARE_PROJECT_NAME}.pages.dev`
    if (mesmo && mesmo.dominio !== dominio) throw new Parada(`Nada foi pro ar: esse link é de ${mesmo.dominio}, e o .env aponta pra ${dominio}. Acerte o CLOUDFLARE_PROJECT_NAME, ou publique sem o --mesmo-link.`)
    const ramo = mesmo ? mesmo.ramo : fixo ? projeto.production_branch ?? 'main' : randomBytes(10).toString('hex')
    if (!/^[\w./-]+$/.test(ramo)) throw new Parada('Nada foi pro ar: o endereço principal deste projeto está ligado a um ramo que este comando não sabe usar. Ponha outro nome no CLOUDFLARE_PROJECT_NAME do .env.')
    dizer('Enviando. A primeira vez baixa o programa da Cloudflare e leva uns minutos.')
    const r = await rodar(['pages', 'deploy', 'site', `--project-name=${env.CLOUDFLARE_PROJECT_NAME}`, `--branch=${ramo}`], { cwd: pasta, env })
    if (r.codigo !== 0) throw new Parada(`O envio não terminou: ${porqueParou(r)}`)
    const link = `https://${fixo ? '' : `${ramo}.`}${dominio}`
    // o programa sai com 0 tambem quando a Cloudflare nao confirma o fim
    if (/couldn.t ascertain/i.test(r.saida)) dizer(`Enviado, e a Cloudflare ainda não confirmou. Abra o link antes de mandar pra alguém: ${link}`)
    else if (fixo) dizer(`No ar, no endereço principal: ${link}`, 'Trocou tudo que estava nele: a página, as fotos e qualquer outra página que morasse ali.')
    else if (mesmo) dizer(`No ar, no mesmo link: ${link}`, 'Quem já tem esse link vê agora esta página.')
    else dizer(`No ar: ${link}`, 'O endereço é só desta página: quem tem o link abre, e o Google não mostra.')
    if (!fixo) try { anotar(registro, nome, link) } catch { dizer(`Não consegui anotar o link em ${REGISTRO}, ao lado da página. Guarde ele junto do nome do cliente.`) }
    return 0
  } catch (e) {
    erro(semChave(e instanceof Parada ? e.message : `Nada foi pro ar: deu erro aqui no computador (${e.message}).`))
    return 1
  } finally {
    // no Windows a pasta pode ficar presa um instante depois que o programa sai
    try { rmSync(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) } catch { erro(`Sobrou uma cópia da página em ${pasta}. Pode apagar.`) }
  }
}

// Compara os caminhos reais: chamado por junção ou link (a ponte .agents/skills), o argv vem
// com o atalho e o import.meta.url já resolvido, e a comparação crua dava falso calado.
function chamadoDireto() {
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (chamadoDireto()) process.exitCode = await publicar(process.argv.slice(2))
