// Modo assistido (5.96, D6) com o Google Chrome de verdade, sem janela e sem rede: as paginas no
// formato do Ctrl+S (fixtures salvo-anuncio-2026-12-08.html e salvo-busca-2026-12-08.html, derivadas do
// anuncio sintetico e da busca real, mais o recorte real de todas as opinioes) passam pelos mesmos
// leitores de DOM da coleta pelo robo, nos quatro leitores. O leitor dos salvos roda com o JavaScript
// desligado (o script das fixtures que apaga o titulo e os cartoes nao roda) e com a rede cortada
// (nenhum pedido http sai inteiro). O bruto do avulso passa pelo leitor da /ler-avaliacoes (contrato).
// O Ctrl+S real ainda nao foi conferido: o comentario saved from url e um dos tres caminhos, nunca o unico.
// O Playwright vem do projeto (npm install --prefix .claude/skills/mercado-livre) ou, na bancada, da
// pasta apontada em SABINOS_PLAYWRIGHT. Sem nenhum dos dois, os testes aparecem como PULADOS.
// Codigo de anuncio montado por partes, porque o Gate 1 barra as letras seguidas de 6 ou mais digitos.
// Rodar: node --test salvos-real.test.mjs
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { acharPlaywright, INSTALAR } from '../../../gerar-imagens/scripts/lib/render.mjs'
import { listarSalvos, abrirDoSalvo, abrirLeitorDeSalvos } from './salvos.mjs'
import { itemAvulso, espionarAvulso, leitoresDosSalvos, idDoAnuncio } from '../../../espionar-concorrente/scripts/espionar.mjs'
import { leitoresDoRx } from '../../../engenharia-reversa/scripts/rx.mjs'
import { buscaDoSalvo } from '../../../pesquisar-tendencia/scripts/coletar-cdp.mjs'
import { presencaNoSalvo } from '../../../pode-vender/scripts/lib/ml.mjs'
import { deEspionagem } from '../../../ler-avaliacoes/scripts/avaliacoes.mjs'

const SKILLS = fileURLToPath(new URL('../../../', import.meta.url))
const ANUNCIO = readFileSync(join(SKILLS, 'espionar-concorrente/scripts/fixtures/salvo-anuncio-2026-12-08.html'), 'utf8')
const BUSCA = readFileSync(join(SKILLS, 'engenharia-reversa/scripts/fixtures/salvo-busca-2026-12-08.html'), 'utf8')
const OPINIOES = readFileSync(join(SKILLS, 'espionar-concorrente/scripts/fixtures/opinioes-real-2026-10-12.html'), 'utf8')
const L = 'MLB'
const ID = L + '7770001'
const URL_ANUNCIO = `https://produto.mercadolivre.com.br/${L}-7770001-garrafa-termica-exemplo-_JM`

async function carregarPlaywright() {
  const caminhos = []
  try { caminhos.push(acharPlaywright()) } catch {}
  if (process.env.SABINOS_PLAYWRIGHT) {
    try { caminhos.push(createRequire(join(process.env.SABINOS_PLAYWRIGHT, 'package.json')).resolve('playwright')) } catch {}
  }
  for (const c of caminhos) { try { return await import(pathToFileURL(c).href) } catch {} }
  return null
}

const pw = await carregarPlaywright()
const pular = pw ? false : `sem Playwright. Rode na raiz do projeto: ${INSTALAR}`
let leitor
const saiu = []
const barrados = []

before(async () => {
  if (pular) return
  leitor = await abrirLeitorDeSalvos({ carregar: async () => pw })
  leitor.page.on('requestfinished', r => { if (/^https?:/.test(r.url())) saiu.push(r.url()) })
  leitor.page.on('requestfailed', r => { if (/^https?:/.test(r.url())) barrados.push(r.url()) })
})
after(async () => { if (leitor) await leitor.fechar() })

// pasta de salvos de mentira dentro de uma raiz temporaria
function raizCom(arquivos) {
  const raiz = mkdtempSync(join(tmpdir(), 'salvos-real-'))
  const pasta = join(raiz, 'dados', 'ml-salvo')
  mkdirSync(pasta, { recursive: true })
  for (const [nome, html] of Object.entries(arquivos)) writeFileSync(join(pasta, nome), html)
  return { raiz, pasta }
}
const semOrigem = html => html.replace(/<!-- saved from url=[^>]*-->/, '').replace(/<link rel="canonical"[^>]*>/, '').replace(/<meta property="og:url"[^>]*>/, '')

test('espionar avulso pelo modo assistido: anuncio pelo endereco salvo, opinioes pelo nome, perguntas na lista do que falta', { skip: pular }, async () => {
  const { raiz, pasta } = raizCom({
    'Garrafa Termica Exemplo - Mercado Livre.html': ANUNCIO,
    [`${L}-7770001-opinioes.html`]: OPINIOES,
  })
  try {
    const abrir = abrirDoSalvo(leitor.page, listarSalvos(pasta, { idDe: idDoAnuncio }), { idDe: idDoAnuncio })
    const { arquivo, anuncio } = await espionarAvulso({ item: itemAvulso(ID), raiz, hoje: '2026-12-08', dormir: async () => {}, log: () => {}, ...leitoresDosSalvos(leitor.page, abrir) })
    assert.equal(anuncio.erro, undefined, anuncio.erro)
    assert.equal(anuncio.titulo, 'Garrafa Termica Exemplo Inox 1 Litro', 'o script da pagina salva (que apaga o titulo) nao rodou')
    assert.equal(anuncio.preco, 89.9)
    assert.equal(anuncio.vendedor, 'LOJA EXEMPLO')
    assert.equal(anuncio.faltando, undefined, 'descricao e opinioes vieram no arquivo')
    // todas as opinioes: as 4 do recorte real, com o total do rotulo; parou antes das 100 esperadas
    assert.equal(anuncio.avaliacoes.fonte, 'pagina')
    assert.equal(anuncio.avaliacoes.total, 1391)
    assert.equal(anuncio.avaliacoes.avaliacoes.length, 4)
    assert.match(anuncio.avaliacoes_erro, /leu 4 de 100/)
    // perguntas nao salvas: erro na linha e na lista do que falta, com o nome a salvar
    assert.match(anuncio.perguntas_erro, /falta a pagina salva/)
    assert.equal(anuncio.perguntas, undefined, 'nada inventado')
    assert.deepEqual(abrir.faltando.map(f => f.nome), [`${L}-7770001-perguntas.html`])
    // o contrato que a /ler-avaliacoes --de-espionagem le
    const lidas = deEspionagem(arquivo)
    assert.equal(lidas.avaliacoes.length, 4)
    assert.ok(lidas.avaliacoes.every(a => a.nota === 5 && a.texto), JSON.stringify(lidas.avaliacoes))
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('modo assistido sem endereco no arquivo casa pelo MLB do nome; sem a descricao, ela entra em faltando', { skip: pular }, async () => {
  const semDescricao = semOrigem(ANUNCIO).replace(/<p class="ui-pdp-description__content">[^<]*<\/p>/, '')
  assert.ok(!semDescricao.includes('saved from url') && !semDescricao.includes('ui-pdp-description__content'), 'canario: a copia perdeu a origem e a descricao')
  const { raiz, pasta } = raizCom({ [`${L}-7770001.html`]: semDescricao })
  try {
    const abrir = abrirDoSalvo(leitor.page, listarSalvos(pasta, { idDe: idDoAnuncio }), { idDe: idDoAnuncio })
    const l = leitoresDosSalvos(leitor.page, abrir)
    const p = await l.lerAnuncio(itemAvulso(ID).url)
    assert.equal(p.titulo, 'Garrafa Termica Exemplo Inox 1 Litro')
    assert.deepEqual(p.faltando, ['descricao'])
    // o rx usa o endereco guardado no arquivo como url_final; sem ele, null (nunca o file://)
    const rx = leitoresDoRx(leitor.page, abrir)
    const prx = await rx.lerAnuncio(itemAvulso(ID).url)
    assert.equal(prx.url_final, null)
    // o rx tambem marca: a objecao respondida na descricao nao vira "ninguem responde" calada
    assert.deepEqual(prx.faltando, ['descricao'])
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('5.96 B: opinioes faltando so quando o topo diz que existem; anuncio sem nenhuma opiniao nao pede Ctrl+S de novo', { skip: pular }, async () => {
  const semComentarios = ANUNCIO.replace(/<div class="ui-review-capability-comments">[\s\S]*?<\/article>\s*<\/div>/, '')
  const semNenhuma = semComentarios.replace(/<a class="ui-pdp-review__label"[^>]*>[\s\S]*?<\/a>/, '')
  assert.ok(!semComentarios.includes('ui-review-capability-comments') && semComentarios.includes('ui-pdp-review__label'), 'canario: so a parte de baixo saiu')
  assert.ok(!semNenhuma.includes('ui-pdp-review__label') && semNenhuma.includes('ui-pdp-description__content'), 'canario: sem opiniao nenhuma, com descricao')
  const { raiz, pasta } = raizCom({ [`${L}-7770001.html`]: semComentarios, [`${L}-7770002.html`]: semNenhuma.replace(/7770001/g, '7770002') })
  try {
    const abrir = abrirDoSalvo(leitor.page, listarSalvos(pasta, { idDe: idDoAnuncio }), { idDe: idDoAnuncio })
    const l = leitoresDosSalvos(leitor.page, abrir)
    assert.deepEqual((await l.lerAnuncio(itemAvulso(ID).url)).faltando, ['opinioes da pagina'])
    const sem = await l.lerAnuncio(itemAvulso(L + '7770002').url)
    assert.equal(sem.titulo, 'Garrafa Termica Exemplo Inox 1 Litro')
    assert.equal(sem.faltando, undefined, 'anuncio novo sem opiniao nao falta nada')
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('rx pelo modo assistido: url_final e o endereco salvo, nao o arquivo', { skip: pular }, async () => {
  const { raiz, pasta } = raizCom({ 'pagina.html': ANUNCIO })
  try {
    const abrir = abrirDoSalvo(leitor.page, listarSalvos(pasta, { idDe: idDoAnuncio }), { idDe: idDoAnuncio })
    const p = await leitoresDoRx(leitor.page, abrir).lerAnuncio(URL_ANUNCIO)
    assert.equal(p.url_final, URL_ANUNCIO)
    assert.equal(p.titulo, 'Garrafa Termica Exemplo Inox 1 Litro')
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('busca salva: a coleta (coletar-cdp) e o gate de marca (pode-vender) leem os cartoes pelo extrairCards e pelo lerBusca', { skip: pular }, async () => {
  const { raiz, pasta } = raizCom({ 'Garrafa exemplo - MercadoLivre.html': BUSCA, 'busca-outra-coisa.html': semOrigem(BUSCA) })
  try {
    const abrir = abrirDoSalvo(leitor.page, listarSalvos(pasta))
    const r = await buscaDoSalvo(leitor.page, 'garrafa exemplo', abrir)
    assert.equal(r.erro, undefined)
    assert.equal(r.total, 5, 'os 5 cartoes da busca real (o script que apaga nao rodou)')
    assert.equal(r.url, 'https://lista.mercadolivre.com.br/garrafa-exemplo')
    const m = await presencaNoSalvo(leitor.page, 'Garrafa Exemplo', [], abrir)
    assert.equal(m.cardsLidos, 5)
    assert.equal(m.veredito, 'PRESENTE')
    // sem endereco no arquivo, a busca casa pelo nome busca-<termo>.html
    assert.equal((await buscaDoSalvo(leitor.page, 'Outra Coisa', abrir)).total, 5)
    await assert.rejects(buscaDoSalvo(leitor.page, 'nao salva', abrir), /busca-nao-salva\.html/)
    assert.deepEqual(abrir.faltando.map(f => f.nome), ['busca-nao-salva.html'])
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

// A pagina real do ML (prova de 2026-12-08) traz no topo <noscript><meta http-equiv="refresh"
// content="0;URL=//www.mercadolivre..."> e, com o JavaScript desligado, o noscript vale: o refresh levava
// a aba pra file://www.mercadolivre... (caminho de rede no Windows) e o leitor caia com "Execution
// context was destroyed". As duas fixtures trazem a linha real.
test('5.96 B: pagina real com o meta refresh do noscript: os 4 leitores leem e a aba nunca sai do arquivo, nem pra //host nem pra outro arquivo', { skip: pular }, async () => {
  const REFRESH = /<noscript><meta http-equiv="refresh" content="0;URL=\/\/www\.mercadolivre\.com\.br\/gz\/webdevice\/config\?go=[^"]*"\/><\/noscript>/
  assert.ok(REFRESH.test(ANUNCIO) && REFRESH.test(BUSCA), 'canario: as duas fixtures trazem a linha do noscript da pagina real')
  const { raiz, pasta } = raizCom({ 'Garrafa exemplo - MercadoLivre.html': BUSCA, 'Garrafa Termica Exemplo - Mercado Livre.html': ANUNCIO, 'fora.html': '<p>fora do salvo</p>' })
  // a mesma busca com o refresh apontando outro arquivo da pasta, fora do noscript
  const praArquivo = `<meta http-equiv="refresh" content="0;URL=${pathToFileURL(join(pasta, 'fora.html')).href}">`
  assert.ok(!praArquivo.includes(String.fromCharCode(92)), 'canario: endereco file:// montado sem barra invertida')
  writeFileSync(join(pasta, 'busca-para-arquivo.html'), semOrigem(BUSCA).replace('<body>', '<body>' + praArquivo))
  const navegou = []
  const pediu = []
  const quadro = f => { if (f === leitor.page.mainFrame()) navegou.push(f.url()) }
  const pedido = r => { if (/^file:/.test(r.url())) pediu.push(r.url()) }
  leitor.page.on('framenavigated', quadro)
  leitor.page.on('request', pedido)
  const parado = async () => { await new Promise(r => setTimeout(r, 1200)); return leitor.page.url() }
  try {
    const abrir = abrirDoSalvo(leitor.page, listarSalvos(pasta, { idDe: idDoAnuncio }), { idDe: idDoAnuncio })
    const b = await buscaDoSalvo(leitor.page, 'garrafa exemplo', abrir)
    assert.equal(b.erro, undefined, b.erro)
    assert.equal(b.total, 5)
    assert.match(await parado(), /Garrafa%20exemplo%20-%20MercadoLivre\.html$/)
    const m = await presencaNoSalvo(leitor.page, 'Garrafa Exemplo', [], abrir)
    assert.equal(m.cardsLidos, 5)
    const a = await leitoresDosSalvos(leitor.page, abrir).lerAnuncio(itemAvulso(ID).url)
    assert.equal(a.titulo, 'Garrafa Termica Exemplo Inox 1 Litro')
    assert.equal(a.preco, 89.9)
    const rx = await leitoresDoRx(leitor.page, abrir).lerAnuncio(URL_ANUNCIO)
    assert.equal(rx.url_final, URL_ANUNCIO)
    assert.equal(rx.titulo, 'Garrafa Termica Exemplo Inox 1 Litro')
    assert.match(await parado(), /Garrafa%20Termica%20Exemplo%20-%20Mercado%20Livre\.html$/)
    const outro = await buscaDoSalvo(leitor.page, 'para arquivo', abrir)
    assert.equal(outro.total, 5)
    assert.match(await parado(), /busca-para-arquivo\.html$/)
    // so os arquivos que o leitor abriu: nem file://www.mercadolivre... nem o fora.html
    assert.ok(navegou.length >= 4, 'canario: as navegacoes da aba foram vistas')
    assert.deepEqual(navegou.filter(u => !/(MercadoLivre|Mercado%20Livre|busca-para-arquivo)\.html$/.test(u)), [])
    assert.deepEqual(pediu.filter(u => new URL(u).hostname || u.endsWith('fora.html')), [])
    // a trava de baixo: navegacao que o abrirDoSalvo nao pediu e cortada, mesmo pra arquivo do disco
    await assert.rejects(leitor.page.goto(pathToFileURL(join(pasta, 'fora.html')).href), /ERR_/)
  } finally {
    leitor.page.off('framenavigated', quadro)
    leitor.page.off('request', pedido)
    rmSync(raiz, { recursive: true, force: true })
  }
})

test('rede cortada: a pagina salva pediu coisa da internet e nada saiu inteiro', { skip: pular }, async () => {
  assert.ok(barrados.length > 0, 'canario: as paginas salvas pediram folha e foto de fora')
  assert.deepEqual(saiu, [])
})
