// Criativo de anuncio da Meta: cada <nome>.peca.json da pasta do lote vira um PNG por formato (4:5,
// 9:16 e 1:1), desenhado no Chrome do computador com as letras que vem com o kit, conferido contra a
// zona que o Instagram cobre e juntado numa folha de contato (prancha.html). Custo zero.
// Uso, da raiz do projeto:
//   node .claude/skills/criativo-anuncio/scripts/criativo.mjs copy <pasta do lote | arquivo.peca.json>
//   node .claude/skills/criativo-anuncio/scripts/criativo.mjs montar <pasta do lote | arquivo.peca.json> [--so <nome>] [--formato 9:16] [--conferencia]
//   node .claude/skills/criativo-anuncio/scripts/criativo.mjs conferir --html <peca.html> --formato 9:16 [--conferencia <saida.png>]
// Saida: 0 tudo certo; 1 peca com problema (texto na zona coberta, fora da peca ou que nao coube,
// peca.json errado, letra fora das tres), com o motivo em px e borda. O copy so avisa e sai 0.
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { abrirNavegador } from '../../gerar-imagens/scripts/lib/render.mjs'
import { cssFontes, conferirFontes } from '../../gerar-imagens/scripts/lib/fontes.mjs'
import { lerArgs } from '../../gerar-imagens/scripts/lib/args.mjs'
import { montarPrancha } from '../../gerar-imagens/scripts/prancha.mjs'
import { FORMATOS, ORDEM_FORMATOS, validarPeca, htmlDaPeca, nomeDaPeca, avisosDaCopy, caixaVisivel } from './peca.mjs'
import { faixas, invasoes, descrever, htmlConferencia, medirCaixas, ajustarTexto } from './zona.mjs'

const lerTexto = arq => {
  const t = readFileSync(arq, 'utf8')
  return t.charCodeAt(0) === 0xfeff ? t.slice(1) : t
}

export function acharPecas(alvo) {
  if (!alvo) throw new Error('faltou a pasta do lote (ou um arquivo .peca.json)')
  const abs = resolve(alvo)
  if (!existsSync(abs)) throw new Error(`nao achei ${abs}`)
  const daPasta = p => readdirSync(p).filter(n => /\.peca\.json$/i.test(n)).sort().map(n => join(p, n))
  // um arquivo so monta so ele, e a prancha (o lote) segue com todas as pecas da pasta, na numeracao delas
  if (statSync(abs).isFile()) {
    const pasta = dirname(abs)
    const lote = daPasta(pasta)
    // o disco do Windows acha "02-B.peca.json" no "02-b.peca.json": vale o nome do disco, sem duplicar a peca
    const noDisco = lote.includes(abs) ? abs : lote.find(a => a.toLowerCase() === abs.toLowerCase())
    return { pasta, arquivos: [noDisco ?? abs], lote: noDisco ? lote : [...lote, abs].sort() }
  }
  const arquivos = daPasta(abs)
  if (!arquivos.length) throw new Error(`a pasta ${abs} nao tem nenhum arquivo .peca.json`)
  return { pasta: abs, arquivos, lote: arquivos }
}

function lerJson(arq) {
  try { return JSON.parse(lerTexto(arq)) } catch (e) { throw new Error(`${nomeDaPeca(arq)}: o JSON nao abriu (${String(e.message).split('\n')[0]})`) }
}

// confere todas antes de abrir o navegador: uma peca errada para o lote sem desenhar nada
export function lerPecas(arquivos, { existe } = {}) {
  const pecas = [], erros = []
  for (const arquivo of arquivos) {
    try { pecas.push({ arquivo, ...validarPeca(lerJson(arquivo), { base: dirname(arquivo), nome: nomeDaPeca(arquivo), existe }) }) } catch (e) { erros.push(e.message) }
  }
  if (erros.length) throw new Error(erros.join('\n'))
  // a borda transparente do recorte sai da conta (o produto aparece maior); foto de teste que nao existe fica inteira
  for (const { peca } of pecas) {
    try { peca.visivel = caixaVisivel(readFileSync(peca.foto)) } catch { peca.visivel = null }
  }
  return pecas
}

// endereco da imagem visto do HTML: relativo, pro HTML abrir por file: (outro disco vira file:///)
export function srcRelativo(dirHtml, abs) {
  const rel = relative(dirHtml, abs)
  if (!rel || isAbsolute(rel)) return pathToFileURL(abs).href
  return rel.split(sep).map(encodeURIComponent).join('/')
}

async function abrirPagina(navegador, htmlArq, f) {
  const pagina = await navegador.newPage({ viewport: { width: f.largura, height: f.altura }, deviceScaleFactor: 1 })
  await pagina.goto(pathToFileURL(htmlArq).href, { waitUntil: 'networkidle' })
  await pagina.addStyleTag({ content: cssFontes() })
  await pagina.evaluate(() => document.fonts.ready)
  return pagina
}

// letra, ajuste do tamanho e medida das caixas de texto, nessa ordem
export async function conferirPagina(pagina, dims) {
  await conferirFontes(pagina)
  const ajuste = await pagina.evaluate(ajustarTexto)
  const caixas = await pagina.evaluate(medirCaixas)
  const inv = invasoes(caixas, dims)
  const problemas = inv.map(descrever)
  // imagem que nao abriu (arquivo corrompido ou que nao e imagem) deixaria a peca sem o produto e aprovada
  const quebradas = await pagina.evaluate(() => Array.from(document.images).filter(i => !i.complete || i.naturalWidth === 0).map(i => i.getAttribute('src') || ''))
  const legivel = q => { try { return decodeURI(q) } catch { return q } }
  for (const q of quebradas) problemas.push(`a imagem ${legivel(q)} nao abriu: confira o arquivo (foto, logo ou cena) e troque por um que abra`)
  for (const c of caixas) if (c.solto) problemas.push(`o texto "${c.texto}" vem do CSS (${c.solto}) com posicao propria, e a conferencia nao sabe onde ele cai: ponha o texto num elemento da pagina`)
  if (!ajuste.coube) problemas.unshift('o texto nao coube na area da peca nem com a letra 40% menor: encurte o texto ou troque de layout')
  return { ajuste, caixas, invasoes: inv, problemas }
}

async function pintarConferencia(pagina, dims, r, saida) {
  const camada = htmlConferencia({ faixas: faixas(dims), caixas: r.caixas, invasoes: r.invasoes })
  await pagina.evaluate(h => document.body.insertAdjacentHTML('beforeend', h), camada)
  await pagina.screenshot({ path: saida, type: 'png' })
}

// Folha de contato com todas as pecas da pasta, uma figura por formato; o PNG que nao saiu aparece
// como "falta o arquivo". Numero da figura = numero da peca, pra pessoa dizer "refaz a 2".
export function gravarPrancha(pasta, arquivos) {
  const imagens = []
  arquivos.forEach((arq, i) => {
    let formatos = ORDEM_FORMATOS
    try { const d = lerJson(arq); if (Array.isArray(d.formatos)) formatos = ORDEM_FORMATOS.filter(f => d.formatos.includes(f)) } catch {}
    for (const fmt of formatos) imagens.push({ n: i + 1, arquivo: join(pasta, `${nomeDaPeca(arq)}-${FORMATOS[fmt].sufixo}.png`), papel: `${nomeDaPeca(arq)} ${fmt}`, motor: 'foto' })
  })
  const slug = basename(pasta)
  const { html, faltando } = montarPrancha({ slug, titulo: `Criativos do anúncio ${slug}`, custo_usd_total: 0, imagens })
  const destino = join(pasta, 'prancha.html')
  writeFileSync(destino, html)
  return { prancha: destino, faltando }
}

export async function montarLote({ alvo, so, formato, conferencia = false, navegador, abrir = abrirNavegador, existe } = {}) {
  const { pasta, arquivos, lote } = acharPecas(alvo)
  if (formato && !FORMATOS[formato]) throw new Error(`formato "${formato}" nao existe; use 4:5, 9:16 ou 1:1`)
  const escolhidos = so ? arquivos.filter(a => nomeDaPeca(a) === so) : arquivos
  if (!escolhidos.length) throw new Error(`nao achei a peca "${so}" em ${pasta}; tem: ${arquivos.map(nomeDaPeca).join(', ')}`)
  const pecas = lerPecas(escolhidos, { existe })
  const nav = navegador || await abrir()
  const resultado = []
  try {
    const dirHtml = join(pasta, 'html')
    mkdirSync(dirHtml, { recursive: true })
    for (const { peca, avisos } of pecas) {
      const item = { peca: peca.nome, avisos, formatos: [] }
      for (const fmt of peca.formatos.filter(x => !formato || x === formato)) {
        const f = FORMATOS[fmt]
        const dims = { largura: f.largura, altura: f.altura, formato: fmt }
        const htmlArq = join(dirHtml, `${peca.nome}-${f.sufixo}.html`)
        writeFileSync(htmlArq, htmlDaPeca(peca, fmt, { src: abs => srcRelativo(dirHtml, abs) }))
        const png = join(pasta, `${peca.nome}-${f.sufixo}.png`)
        const zonaPng = join(pasta, `${peca.nome}-${f.sufixo}-zona.png`)
        // o PNG de antes sai: peca que passou a reprovar nao deixa a versao velha pra subir por engano
        rmSync(png, { force: true })
        rmSync(zonaPng, { force: true })
        const pagina = await abrirPagina(nav, htmlArq, f)
        try {
          const r = await conferirPagina(pagina, dims)
          if (!r.problemas.length) await pagina.screenshot({ path: png, type: 'png' })
          if (conferencia) await pintarConferencia(pagina, dims, r, zonaPng)
          item.formatos.push({ formato: fmt, png: r.problemas.length ? null : png, conferencia: conferencia ? zonaPng : null, escala: r.ajuste.escala, problemas: r.problemas, invasoes: r.invasoes })
        } finally {
          await pagina.close()
        }
      }
      resultado.push(item)
    }
  } finally {
    if (!navegador) await nav.close()
  }
  const { prancha } = gravarPrancha(pasta, lote)
  const ok = resultado.every(i => i.formatos.every(x => !x.problemas.length))
  return { ok, pasta, prancha, pecas: resultado, custo_usd: 0 }
}

export async function conferirHtml({ html, formato, conferencia, navegador, abrir = abrirNavegador }) {
  if (!html || !existsSync(resolve(html))) throw new Error(`nao achei o HTML ${html ? resolve(html) : '(faltou --html)'}`)
  const f = FORMATOS[formato]
  if (!f) throw new Error(`--formato precisa ser 4:5, 9:16 ou 1:1, e veio "${formato ?? ''}"`)
  const dims = { largura: f.largura, altura: f.altura, formato }
  const nav = navegador || await abrir()
  try {
    const pagina = await abrirPagina(nav, resolve(html), f)
    try {
      const r = await conferirPagina(pagina, dims)
      if (conferencia) await pintarConferencia(pagina, dims, r, resolve(conferencia))
      return { ok: !r.problemas.length, formato, problemas: r.problemas, invasoes: r.invasoes, conferencia: conferencia ? resolve(conferencia) : null }
    } finally {
      await pagina.close()
    }
  } finally {
    if (!navegador) await nav.close()
  }
}

export function copyDoLote(alvo) {
  const { arquivos } = acharPecas(alvo)
  return arquivos.map(arq => {
    const anuncio = lerJson(arq).anuncio || {}
    const conta = c => [...String(anuncio[c] ?? '').trim()].length
    return { peca: nomeDaPeca(arq), texto_principal: conta('texto_principal'), titulo: conta('titulo'), avisos: avisosDaCopy(anuncio) }
  })
}

export async function executar(argv, { escrever = console.log, avisar = console.error, ...opcoes } = {}) {
  const [comando, ...resto] = argv
  const alvo = resto[0] && !resto[0].startsWith('--') ? resto[0] : undefined
  const a = lerArgs(resto)
  if (comando === 'copy') {
    const pecas = copyDoLote(alvo)
    for (const p of pecas) for (const x of p.avisos) avisar(`AVISO ${p.peca}: ${x}`)
    escrever(JSON.stringify({ ok: true, pecas }))
    return 0
  }
  if (comando === 'montar') {
    const r = await montarLote({ alvo, so: typeof a.so === 'string' ? a.so : undefined, formato: typeof a.formato === 'string' ? a.formato : undefined, conferencia: Boolean(a.conferencia), ...opcoes })
    for (const p of r.pecas) {
      for (const x of p.avisos) avisar(`AVISO ${p.peca}: ${x}`)
      for (const f of p.formatos) for (const x of f.problemas) avisar(`REPROVOU ${p.peca} ${f.formato}: ${x}`)
    }
    escrever(JSON.stringify(r))
    return r.ok ? 0 : 1
  }
  if (comando === 'conferir') {
    const r = await conferirHtml({ html: a.html, formato: a.formato, conferencia: typeof a.conferencia === 'string' ? a.conferencia : undefined, ...opcoes })
    for (const x of r.problemas) avisar(`REPROVOU ${r.formato}: ${x}`)
    escrever(JSON.stringify(r))
    return r.ok ? 0 : 1
  }
  throw new Error('uso: criativo.mjs copy <pasta> | montar <pasta> [--so <nome>] [--formato 9:16] [--conferencia] | conferir --html <arquivo> --formato 9:16 [--conferencia <saida.png>]')
}

// Compara os caminhos reais: chamado por juncao ou link (a ponte .agents/skills), o argv vem
// com o atalho e o import.meta.url ja resolvido, e a comparacao crua dava falso calado.
function chamadoDireto() {
  if (!process.argv[1]) return false
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (chamadoDireto()) {
  executar(process.argv.slice(2)).then(c => { process.exitCode = c }, e => { console.error(e.message); process.exitCode = 1 })
}
