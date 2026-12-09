// Testes do Gate A. Sem navegador: a pagina entra falsa. Rodar: node --test ml.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { urlDaBusca, medirPresenca, presencaNoML } from './ml.mjs'
import { SINAL_LOGIN, MARCA_VISITANTE, AVISO, PAUSA_LEITURA, SENTINELA, irNaLeitura, conectar, perfilLeitura, portaDoProjeto } from '../../../conectar/scripts/lib/navegador.mjs'

const card = (titulo, rotulo = '', link = '') => ({ titulo, rotulo, link: link || `https://produto.exemplo/${encodeURIComponent(titulo)}` })

test('urlDaBusca: minusculo, espaco vira hifen, acento codificado', () => {
  assert.equal(urlDaBusca(' Max Titanium '), 'https://lista.mercadolivre.com.br/max-titanium')
  assert.equal(urlDaBusca('Ypê'), 'https://lista.mercadolivre.com.br/yp%C3%AA')
})

test('presente: 3 ou mais anuncios com a marca no titulo ou no rotulo do cartao', () => {
  const bruto = { qtd: '1.234 resultados', itens: [card('Whey Acme 900g'), card('Isolado Termofort', 'ACME'), card('Creatina Acme'), card('Outra coisa')] }
  const r = medirPresenca(bruto, 'Acme')
  assert.equal(r.veredito, 'PRESENTE')
  assert.equal(r.totalBusca, 1234)
  assert.equal(r.anunciosComAMarca, 3)
  assert.equal(r.cardsLidos, 4)
})

test('apelido conta; rara abaixo de 3', () => {
  const bruto = { qtd: '80 resultados', itens: [card('Termofort 60 caps'), card('Outra marca')] }
  assert.equal(medirPresenca(bruto, 'Acme', ['Termofort']).veredito, 'RARA')
})

test('cartao repetido (mesmo link) conta uma vez so', () => {
  const um = card('Whey Acme', '', 'https://produto.exemplo/1')
  const bruto = { qtd: '3 resultados', itens: [um, { ...um }, card('Acme Creatina', '', 'https://produto.exemplo/2')] }
  const r = medirPresenca(bruto, 'Acme')
  assert.equal(r.cardsLidos, 2)
  assert.equal(r.veredito, 'RARA')
})

test('marca limpa do site: pagina de nenhum anuncio e AUSENTE, nunca erro', () => {
  const r = medirPresenca({ qtd: '', itens: [], semResultado: true }, 'Acme')
  assert.equal(r.veredito, 'AUSENTE')
  assert.equal(r.totalBusca, 0)
})

test('busca com cartoes mas nenhum da marca e AUSENTE', () => {
  const r = medirPresenca({ qtd: '9.000 resultados', itens: [card('Produto qualquer'), card('Outro')] }, 'Acme')
  assert.equal(r.veredito, 'AUSENTE')
  assert.equal(r.totalBusca, 9000)
})

test('zero cartao sem a pagina de nenhum anuncio e erro: o layout mudou', () => {
  assert.throws(() => medirPresenca({ qtd: '', itens: [], semResultado: false }, 'Acme'), /nenhum anuncio lido/)
})

test('marca com acento casa com titulo sem acento', () => {
  const bruto = { qtd: '500 resultados', itens: [card('Detergente YPE 500ml'), card('Lava-louças Ypê'), card('Ype Clear')] }
  assert.equal(medirPresenca(bruto, 'Ypê').veredito, 'PRESENTE')
})

// pedeLogin: a pagina mostra o formulario de entrada (o sinal que o paginaPedeLogin le)
// visitante: a pagina mostra a marca de visitante do topo (5.96, o Chrome de leitura confere)
function paginaFalsa({ ctx, url = 'https://lista.mercadolivre.com.br/acme', bruto, pedeLogin = false, visitante = true }) {
  const visitas = []
  return {
    visitas,
    context: () => ctx,
    goto: async u => { visitas.push(u) },
    waitForTimeout: async () => {},
    url: () => url,
    evaluate: async (f, arg) => (arg === SINAL_LOGIN ? pedeLogin : arg === MARCA_VISITANTE ? visitante : bruto),
  }
}

// Contexto do Chrome de leitura de mentira (5.96): a lib so trata como de leitura o contexto que o
// conectar ligou no perfil dados/chrome-leitura, entao o teste liga por ela, com Chrome e Playwright
// falsos. O irNaLeitura e o de verdade, com a pausa anotada (pausas) em vez de dormida.
async function leitura() {
  const raiz = mkdtempSync(join(tmpdir(), 'leitura-'))
  try {
    const perfil = perfilLeitura(raiz)
    const porta = portaDoProjeto(raiz, { perfil })
    mkdirSync(perfil, { recursive: true })
    writeFileSync(join(perfil, SENTINELA), JSON.stringify({ porta, guid: 'g-l', perfil }))
    const ctx = { pages: () => [], on: () => {}, newCDPSession: async () => ({ send: async () => {} }) }
    const fetchFn = async () => ({ ok: true, json: async () => ({ webSocketDebuggerUrl: `ws://127.0.0.1:${porta}/devtools/browser/g-l` }) })
    await conectar({ perfil, porta, fetchFn, carregar: async () => ({ chromium: { connectOverCDP: async () => ({ contexts: () => [ctx] }) } }) })
    const pausas = []
    const ir = (page, u, opcoes) => irNaLeitura(page, u, { ...opcoes, dormir: async ms => { pausas.push(ms) } })
    return { ctx, pausas, opcoes: { esperarMs: 0, ir } }
  } finally { rmSync(raiz, { recursive: true, force: true }) }
}

test('presencaNoML abre a busca da marca pelo irNaLeitura e mede', async () => {
  const l = await leitura()
  const page = paginaFalsa({ ctx: l.ctx, bruto: { qtd: '10 resultados', itens: [card('Acme 1'), card('Acme 2'), card('Acme 3')] } })
  const r = await presencaNoML(page, 'Acme', [], l.opcoes)
  assert.deepEqual(page.visitas, ['https://lista.mercadolivre.com.br/acme'])
  assert.equal(l.pausas.length, 1, 'a busca abriu com a pausa de gente')
  assert.ok(l.pausas[0] >= PAUSA_LEITURA.minMs && l.pausas[0] <= PAUSA_LEITURA.maxMs, String(l.pausas))
  assert.equal(r.url, 'https://lista.mercadolivre.com.br/acme')
  assert.equal(r.veredito, 'PRESENTE')
})

test('presencaNoML: sem o ir do teste, so abre pagina do Chrome de leitura', async () => {
  const page = paginaFalsa({ ctx: {}, bruto: { qtd: '1 resultado', itens: [card('Acme 1')] } })
  await assert.rejects(presencaNoML(page, 'Acme', [], { esperarMs: 0 }), /so abre pagina do Chrome de leitura/)
  assert.deepEqual(page.visitas, [])
})

// 5.49 (bloco C, 2026-11-03): o pedido de login se le na pagina, nao no endereco.
// 5.96 (D5): no Chrome de leitura o formulario e barrado (manda pro modo assistido) e a pagina sem a
// marca de visitante e logado (manda sair da conta), nunca "entre na conta".
test('presencaNoML para quando o Chrome de leitura e barrado ou esta logado', async () => {
  const l = await leitura()
  const page = paginaFalsa({ ctx: l.ctx, url: 'https://www.mercadolivre.com.br/login?x=1', bruto: { itens: [] }, pedeLogin: true })
  await assert.rejects(presencaNoML(page, 'Acme', [], l.opcoes), e => e.message === AVISO.barrado && /modo assistido/.test(e.message))
  const logado = paginaFalsa({ ctx: l.ctx, bruto: { qtd: '1 resultado', itens: [card('Acme 1')] }, visitante: false })
  await assert.rejects(presencaNoML(logado, 'Acme', [], l.opcoes), e => e.message === AVISO.logado && /saia da conta/.test(e.message))
  const soEndereco = paginaFalsa({ ctx: l.ctx, url: 'https://www.mercadolivre.com.br/login?x=1', bruto: { qtd: '1 resultado', itens: [card('Outra coisa')] } })
  assert.equal((await presencaNoML(soEndereco, 'Acme', [], l.opcoes)).veredito, 'AUSENTE', 'login so no endereco nao para')
})

test('presencaNoML le de novo quando a pagina navegou no meio da leitura', async () => {
  const l = await leitura()
  let vezes = 0
  const page = paginaFalsa({ ctx: l.ctx, bruto: { qtd: '10 resultados', itens: [card('Acme 1'), card('Acme 2'), card('Acme 3')] } })
  const ler = page.evaluate
  // so a leitura da busca (sem argumento) conta; os sinais de sessao seguem respondendo
  page.evaluate = async (f, arg) => {
    if (arg !== undefined) return ler(f, arg)
    vezes++
    if (vezes === 1) throw new Error('page.evaluate: Execution context was destroyed, most likely because of a navigation')
    return ler(f, arg)
  }
  const r = await presencaNoML(page, 'Acme', [], l.opcoes)
  assert.equal(vezes, 2)
  assert.equal(r.veredito, 'PRESENTE')
})

test('presencaNoML nao engole outro erro da pagina', async () => {
  const l = await leitura()
  const page = paginaFalsa({ ctx: l.ctx, bruto: {} })
  const ler = page.evaluate
  page.evaluate = async (f, arg) => { if (arg !== undefined) return ler(f, arg); throw new Error('Target closed') }
  await assert.rejects(presencaNoML(page, 'Acme', [], l.opcoes), /Target closed/)
})
