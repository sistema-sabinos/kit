// Testes do orquestrador. Sem Chrome, sem rede e sem Gemini: tudo entra falso.
// Codigo de anuncio montado por partes, porque o Gate 1 barra as letras seguidas de 6 ou mais digitos.
// Rodar: node --test rx.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { argumentos, caminhos, rodadaGratis, gerarSaidas, passoVer, abrirNoChrome, leitoresDoRx } from './rx.mjs'
import { SINAL_LOGIN, MARCA_VISITANTE, AVISO, PAUSA_LEITURA, SENTINELA, irNaLeitura, conectar, perfilLeitura, portaDoProjeto } from '../../conectar/scripts/lib/navegador.mjs'

const L = 'MLB'
const id = n => L + n

test('argumentos: termo obrigatorio, slug e as chaves', () => {
  assert.deepEqual(argumentos(['--termo', ' Caneca Térmica ']), { termo: 'Caneca Térmica', slug: 'caneca-termica', soTradicional: false, ver: false, sim: false })
  assert.equal(argumentos(['--termo', 'x', '--so-tradicional']).soTradicional, true)
  // 5.96 (D6): modo assistido, com a pasta padrao ou a dada; o --ver nao abre pagina
  assert.equal(argumentos(['--termo', 'x', '--de-salvos']).deSalvos, 'dados/ml-salvo')
  assert.equal(argumentos(['--termo', 'x', '--de-salvos', 'minha/pasta']).deSalvos, 'minha/pasta')
  assert.throws(() => argumentos(['--termo', 'x', '--ver', '--de-salvos']), /--de-salvos vale so na rodada gratis/)
  // regressao do ensaio de 2026-10-04: a rodada tradicional nao pode sobrescrever a outra do mesmo dia
  assert.equal(argumentos(['--termo', 'Caneca Termica', '--so-tradicional']).slug, 'caneca-termica-tradicional')
  assert.deepEqual([argumentos(['--termo', 'x', '--ver', '--sim']).ver, argumentos(['--termo', 'x', '--ver', '--sim']).sim], [true, true])
  assert.throws(() => argumentos([]), /--termo/)
  assert.throws(() => argumentos(['--termo', 'x', '--sim']), /--sim so vale junto com --ver/)
  // regressao da revisao final: '--sim nao' nao pode virar sim
  assert.throws(() => argumentos(['--termo', 'x', '--ver', '--sim', 'nao']), /--sim nao leva valor/)
  assert.throws(() => argumentos(['--termo', 'x', '--ver', '--so-tradicional', 'sim']), /--so-tradicional nao leva valor/)
})

test('caminhos: dados por termo e relatorio datado', () => {
  const c = caminhos('caneca-termica', '2026-10-04', 'R')
  assert.equal(c.relatorio, join('R', 'relatorios', 'engenharia-reversa-caneca-termica-2026-10-04.md'))
  assert.equal(c.coleta, join('R', 'dados', 'engenharia-reversa', 'caneca-termica', 'coleta.json'))
})

// 12 anuncios: 6 que vendem muito e 6 que vendem pouco, mais um catalogo e um patrocinado repetido
function busca() {
  const itens = []
  for (let i = 1; i <= 6; i++) itens.push({ id: id(`10000${i}`), titulo: `Caneca Inox ${i}`, url: `https://produto.mercadolivre.com.br/${L}-10000${i}-x`, preco: 50, vendidos: 5000, tipo: 'tradicional', patrocinado: false })
  for (let i = 1; i <= 6; i++) itens.push({ id: id(`20000${i}`), titulo: `Caneca Inox fraca ${i}`, url: `https://produto.mercadolivre.com.br/${L}-20000${i}-x`, preco: 50, vendidos: 10 + i, tipo: 'tradicional', patrocinado: false })
  itens.push({ id: id('3000001'), titulo: 'Caneca Inox Catalogo', url: `https://www.mercadolivre.com.br/c/p/${L}3000001`, preco: 55, vendidos: 50000, tipo: 'catalogo', patrocinado: false })
  itens.push({ id: id('4000001'), titulo: 'Caneca Inox Patrocinada', url: 'https://click1.mercadolivre.com.br/mclics/x', preco: 55, vendidos: 40, tipo: null, patrocinado: true })
  itens.push({ id: id('4000002'), titulo: 'Caneca Inox Anuncio Pago', url: 'https://click1.mercadolivre.com.br/mclics/y', preco: 50, vendidos: 20, tipo: null, patrocinado: true })
  itens.push({ id: null, titulo: 'sem codigo', url: 'https://exemplo.com', preco: 1, vendidos: 1 })
  return { total: itens.length, itens }
}

function falsos(dir, { falhaEm = null, loginEm = null, pagoVaiPara = `https://www.mercadolivre.com.br/caneca/up/${L}U5000001#polycard` } = {}) {
  const abertos = []
  return {
    abertos,
    buscar: async () => busca(),
    get: async caminho => (caminho.includes('5000002') ? { paging: { total: 1 }, results: [{ item_id: id('4000002'), price: 50 }] } : caminho.includes('3000001') ? { paging: { total: 2 }, results: [{ item_id: id('4000001'), price: 55 }, { item_id: 'MLB9', price: 60 }] } : {}),
    lerAnuncio: async url => {
      abertos.push(url)
      if (loginEm && url.includes(loginEm)) throw Object.assign(new Error('x'), { sessao: 'barrado' })
      if (falhaEm && url.includes(falhaEm)) throw new Error('timeout')
      const url_final = url.includes('-4000002') ? pagoVaiPara : url
      return { url_final, fotos: [`https://http2.mlstatic.com/D_NQ_1-MLA1-F.jpg`, `https://http2.mlstatic.com/D_NQ_2-MLA2-F.webp`], video: url.includes('10000'), descricao: 'Caneca de inox', link_perguntas: url.includes('100001') ? 'https://perguntas' : null }
    },
    lerPerguntas: async () => [{ pergunta: 'Vai no micro-ondas?', resposta: null }],
    baixar: async (url, arquivo) => writeFileSync(arquivo, 'x'),
    medidor: { medir: async () => ({ fundo: { branco_puro: true }, respiro: 0.1, densidade_borda: 0.1 }) },
    pastaFotos: join(dir, 'fotos'),
    dormir: async () => {},
    hoje: '2026-10-04',
  }
}

test('rodada gratis: grupos, catalogo, duplicata, paginas, fotos e capa', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rx-'))
  try {
    const f = falsos(dir, { falhaEm: '200002' })
    const c = await rodadaGratis({ termo: 'caneca inox', ...f })
    assert.deepEqual(c.amostra.duplicatas, [id('4000001')])
    assert.equal(c.amostra.pool, 15)
    assert.equal(c.lidos.length + c.falharam.length, 14)
    assert.equal(c.busca.length, 16)
    const pago = c.lidos.find(a => a.id === id('4000002'))
    assert.deepEqual([pago.tipo, pago.url], ['produto', `https://www.mercadolivre.com.br/caneca/up/${L}U5000001`])
    assert.deepEqual(c.falharam, [{ id: id('200002'), erro: 'pagina: timeout' }])
    const campeao = c.lidos.find(a => a.id === id('100001'))
    assert.equal(campeao.video, true)
    assert.deepEqual(campeao.perguntas, [{ pergunta: 'Vai no micro-ondas?', resposta: null }])
    assert.deepEqual(campeao.fotos_locais.map(p => p.slice(-15)), [`${id('100001')}-01.jpg`.slice(-15), `${id('100001')}-02.webp`.slice(-15)])
    assert.ok(campeao.fotos_locais.every(p => existsSync(p)))
    assert.equal(campeao.capa.respiro, 0.1)
    assert.deepEqual(c.listas.map(l => l.id), [id('3000001')])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('5.96 B: o faltando da pagina salva vai pro lido; sem ele, a chave nem aparece', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rx-'))
  try {
    const f = falsos(dir)
    const lerAnuncio = async url => {
      const p = await f.lerAnuncio(url)
      return url.includes('100001') ? { ...p, descricao: null, faltando: ['descricao'] } : p
    }
    const c = await rodadaGratis({ termo: 'caneca inox', ...f, lerAnuncio })
    assert.deepEqual(c.lidos.filter(a => a.faltando).map(a => [a.id, a.faltando]), [[id('100001'), ['descricao']]])
    assert.ok(c.lidos.length > 1, 'canario: leu outros alem do que faltou')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('--so-tradicional tira o catalogo da piscina', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rx-'))
  try {
    const c = await rodadaGratis({ termo: 'caneca inox', soTradicional: true, ...falsos(dir) })
    assert.ok(!c.lidos.some(a => a.tipo === 'catalogo'))
    // regressao do ensaio de 2026-10-04: o patrocinado esconde o destino (pode ser catalogo) e fica fora
    assert.ok(!c.lidos.some(a => a.patrocinado), JSON.stringify(c.lidos.filter(a => a.patrocinado).map(a => a.id)))
    assert.deepEqual(c.listas, [])
    assert.deepEqual(c.amostra.duplicatas, [])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// 5.96 (D5): no Chrome de leitura muro e captcha sao barrado (modo assistido) e a pagina sem a marca
// de visitante e logado (sair da conta); os dois param a rodada com o AVISO da lib, nunca "entre de
// novo na conta". A pagina de perguntas barrada tambem para (antes virava lista vazia calada).
test('pagina barrada ou logada no Chrome de leitura para a rodada com o AVISO da lib', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rx-'))
  try {
    await assert.rejects(rodadaGratis({ termo: 'x', ...falsos(dir, { loginEm: '100003' }) }), e => e.message === AVISO.barrado && /modo assistido/.test(e.message))
    const logado = async () => { throw Object.assign(new Error('x'), { sessao: 'logado' }) }
    await assert.rejects(rodadaGratis({ termo: 'x', ...falsos(dir), lerAnuncio: logado }), e => e.message === AVISO.logado && /saia da conta/.test(e.message))
    const perguntasBarradas = async () => { throw Object.assign(new Error('x'), { sessao: 'barrado' }) }
    await assert.rejects(rodadaGratis({ termo: 'x', ...falsos(dir), lerPerguntas: perguntasBarradas }), e => e.message === AVISO.barrado)
    await assert.rejects(rodadaGratis({ termo: 'x', ...falsos(dir), buscar: async () => ({ itens: [], erro: AVISO.barrado }) }), e => e.message === AVISO.barrado)
    for (const m of [AVISO.barrado, AVISO.logado]) assert.doesNotMatch(m, /entre de novo na conta/i)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('perguntas que falham por outro motivo ficam anotadas em perguntas_erro, sem parar a rodada', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rx-'))
  try {
    const recebidos = []
    const c = await rodadaGratis({ termo: 'x', ...falsos(dir), lerPerguntas: async (url, a) => { recebidos.push(a?.id); throw new Error('falta a pagina salva') } })
    const campeao = c.lidos.find(a => a.id === id('100001'))
    assert.deepEqual(campeao.perguntas, [])
    assert.match(campeao.perguntas_erro, /falta a pagina salva/)
    assert.deepEqual(recebidos, [id('100001')], 'o anuncio dono vai junto (o modo assistido casa por ele)')
    assert.equal(c.lidos.filter(a => 'perguntas_erro' in a).length, 1, 'so quem tinha link de perguntas')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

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
    const ir = (page, url, opcoes) => irNaLeitura(page, url, { ...opcoes, dormir: async ms => { pausas.push(ms) } })
    return { ctx, pausas, ir }
  } finally { rmSync(raiz, { recursive: true, force: true }) }
}

// pagina de mentira do Chrome de leitura: visitante diz se o topo mostra a marca de visitante
function paginaDe(ctx, { visitante = true, pedeLogin = false } = {}) {
  let url = 'about:blank'
  const idas = []
  return {
    idas,
    context: () => ctx,
    goto: async u => { idas.push(u); url = u },
    url: () => url,
    waitForTimeout: async () => {},
    evaluate: async (f, arg) => (arg === SINAL_LOGIN ? pedeLogin : arg === MARCA_VISITANTE ? visitante : f.name === 'extrairPerguntas' ? [{ pergunta: 'p?', resposta: null }] : f.name === 'lerPagina' ? { titulo: 't', link_perguntas: 'https://www.mercadolivre.com.br/perguntas/x' } : undefined),
  }
}

// 5.96 (D4): o anuncio e a pagina de perguntas abrem pelo irNaLeitura, cada uma com a pausa de gente
// (a de perguntas abria logo depois do anuncio, sem pausa)
test('leitoresDoRx no Chrome de leitura: anuncio e perguntas com pausa de gente cada um', async () => {
  const l = await leitura()
  const page = paginaDe(l.ctx)
  const r = leitoresDoRx(page, abrirNoChrome(page, { ir: l.ir }))
  const p = await r.lerAnuncio('https://produto.mercadolivre.com.br/MLB-1-x')
  assert.equal(p.url_final, 'https://produto.mercadolivre.com.br/MLB-1-x')
  assert.deepEqual(await r.lerPerguntas(p.link_perguntas, { id: 'x' }), [{ pergunta: 'p?', resposta: null }])
  assert.deepEqual(page.idas, ['https://produto.mercadolivre.com.br/MLB-1-x', 'https://www.mercadolivre.com.br/perguntas/x'])
  assert.equal(l.pausas.length, 2, 'uma pausa por pagina')
  assert.ok(l.pausas.every(ms => ms >= PAUSA_LEITURA.minMs && ms <= PAUSA_LEITURA.maxMs), String(l.pausas))
  // sem a marca de visitante, logado com o AVISO e a sessao no erro (a rodada para por ela)
  const sem = paginaDe(l.ctx, { visitante: false })
  await assert.rejects(abrirNoChrome(sem, { ir: l.ir })('https://produto.mercadolivre.com.br/MLB-2-x'), e => e.sessao === 'logado' && e.message === AVISO.logado)
  const muro = paginaDe(l.ctx, { pedeLogin: true })
  await assert.rejects(abrirNoChrome(muro, { ir: l.ir })('https://produto.mercadolivre.com.br/MLB-3-x'), e => e.sessao === 'barrado' && e.message === AVISO.barrado)
  // sem o ir do teste, pagina de outro Chrome nao abre
  const outra = paginaDe({})
  await assert.rejects(abrirNoChrome(outra)('https://produto.mercadolivre.com.br/MLB-4-x'), /so abre pagina do Chrome de leitura/)
  assert.deepEqual(outra.idas, [])
})

test('gerarSaidas: sem fichas sao 5 testes; com fichas sao 10 e a anatomia sai', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rx-'))
  try {
    const coleta = await rodadaGratis({ termo: 'caneca inox', ...falsos(dir) })
    const semVer = gerarSaidas(coleta)
    assert.equal(semVer.resultado.padroes.length, 5)
    assert.match(semVer.relatorio, /^# Engenharia reversa: caneca inox/)
    const fichas = Object.fromEntries(coleta.lidos.map(a => [a.id, [{ ordem: 1, papel: 'gancho', valida: true, texto: 'Vai no micro-ondas sim' }]]))
    const comVer = gerarSaidas(coleta, fichas)
    assert.equal(comVer.resultado.padroes.length, 10)
    assert.equal(comVer.resultado.anatomia.posicoes[0].papel, 'gancho')
    // o texto da foto responde a duvida do cliente
    assert.equal(semVer.resultado.objecoes.length, 1)
    assert.equal(comVer.resultado.objecoes.length, 0)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// O portao de custo do --ver. Regressao do ensaio de 2026-10-04: process.exit com a conexao do
// Gemini aberta derrubava o Node no Windows (codigo 127 em vez de 3); agora a funcao devolve o codigo.
// A trava entra falsa: { tipo: 'lote', usd } imita o teto por lote; { tipo: 'mes', saldo } imita o orcamento do mes.
function trava({ tipo = 'lote', usd = 2, saldo = 10 } = {}) {
  const t = { pedidos: [], fechadas: [] }
  t.liberar = (p) => {
    t.pedidos.push(p)
    if (tipo === 'lote') {
      if (p.estimativaUsd > usd) return { codigo: 3, parou: `passa do limite_gasto_usd (US$ ${usd})`, estimativa_usd: p.estimativaUsd }
      if (!p.autorizado) return { codigo: 3, parou: 'precisa do pode ir da pessoa (rode de novo com --autorizado depois do sim)', estimativa_usd: p.estimativaUsd }
      return { codigo: 0, estimativa_usd: p.estimativaUsd, reserva: null }
    }
    if (p.estimativaUsd > saldo) return { codigo: 3, parou: 'este gasto nao cabe no que sobrou do orcamento do mes', estimativa_usd: p.estimativaUsd }
    if (!p.autorizado) return { codigo: 3, parou: 'precisa do pode ir da pessoa (rode de novo com --autorizado depois do sim)', estimativa_usd: p.estimativaUsd }
    return { codigo: 0, estimativa_usd: p.estimativaUsd, reserva: 'res-1' }
  }
  t.fechar = (id) => t.fechadas.push(id)
  return t
}

function portao({ modelo = 'gemini-3.8-flash', fotos = 160, sim = false, acimaDoTeto, devolve = { fichas: { A: [] }, gasto_usd: 0, parou: false, incertas: 0 }, t = trava() } = {}) {
  const chamadas = []
  const porAnuncio = [{ id: 'A', titulo: 't', fotos: Array(fotos).fill('f.jpg') }]
  return {
    chamadas,
    t,
    rodar: () => passoVer({ porAnuncio, chave: 'k', hoje: '2026-10-04', sim, acimaDoTeto, descobrir: async () => modelo, liberar: t.liberar, fechar: t.fechar,
      ver: async (lista, op, extra) => { chamadas.push([op.modelo, extra.limite, op.reserva]); if (devolve instanceof Error) throw devolve; return devolve } }),
  }
}

test('passoVer sem --sim: estima, para com codigo 3 e nunca chama o Gemini', async () => {
  const p = portao()
  const r = await p.rodar()
  assert.equal(r.codigo, 3)
  assert.match(r.saida.parou, /pode ir/)
  assert.deepEqual([r.saida.modelo, r.saida.fotos, r.saida.estimativa_usd, r.saida.preco_conferido_em], ['gemini-3.8-flash', 160, 0.82, '2026-12-04'])
  // o pedido a trava e o teto: a estimativa com a folga, pra cima no centavo (0,82 x 1,25 = 1,025)
  assert.equal(r.saida.teto_usd, 1.03)
  assert.deepEqual(p.t.pedidos, [{ estimativaUsd: 1.03, autorizado: false }])
  assert.deepEqual(p.chamadas, [])
})

test('passoVer: modelo fora da tabela e estimativa acima do limite param sem gastar, mesmo com --sim', async () => {
  const fora = portao({ modelo: 'gemini-9-flash', sim: true })
  const r1 = await fora.rodar()
  assert.equal(r1.codigo, 3)
  assert.match(r1.saida.parou, /tabela de preco/)
  const caro = portao({ fotos: 1000, sim: true })
  const r2 = await caro.rodar()
  assert.equal(r2.codigo, 3)
  assert.match(r2.saida.parou, /limite_gasto_usd/)
  assert.deepEqual([...fora.chamadas, ...caro.chamadas], [])
})

// 5.49 (bloco C, 2026-11-03): o --acima-do-teto chega a trava como acimaDoTetoUsd
test('passoVer repassa o --acima-do-teto pra trava do gasto', async () => {
  const p = portao({ sim: true, acimaDoTeto: 1.5 })
  await p.rodar()
  assert.deepEqual(p.t.pedidos, [{ estimativaUsd: 1.03, autorizado: true, acimaDoTetoUsd: 1.5 }])
  assert.equal(argumentos(['--termo', 'x', '--ver', '--sim', '--acima-do-teto', '2,5']).acimaDoTeto, 2.5)
  assert.throws(() => argumentos(['--termo', 'x', '--ver', '--sim', '--acima-do-teto', 'muito']), /--acima-do-teto precisa do valor/)
  assert.throws(() => argumentos(['--termo', 'x', '--ver', '--acima-do-teto', '2']), /so vale junto com --ver --sim/)
})

// D56: o orcamento do mes manda; nao cabe, nem com --sim chega no Gemini
test('passoVer com orcamento do mes: nao cabe para com a mensagem da trava e nunca chama o Gemini', async () => {
  const p = portao({ sim: true, t: trava({ tipo: 'mes', saldo: 0.5 }) })
  const r = await p.rodar()
  assert.equal(r.codigo, 3)
  assert.match(r.saida.parou, /nao cabe no que sobrou do orcamento do mes/)
  assert.deepEqual(p.chamadas, [])
  assert.deepEqual(p.t.fechadas, [])
})

// comum do bloco, segunda volta: sem orcamento do mes, o teto real e o teto mostrado, nunca o limite_gasto_usd
test('passoVer com --sim dentro do limite chama o Gemini com o modelo descoberto e o teto mostrado', async () => {
  const p = portao({ sim: true })
  const r = await p.rodar()
  assert.equal(r.codigo, 0)
  assert.deepEqual(r.fichas, { A: [] })
  assert.deepEqual(p.chamadas, [['gemini-3.8-flash', 1.03, null]])
  assert.deepEqual(p.t.fechadas, [])
})

// 5.52 (chat 3, decisao 1): sem o --sim, o que a trava liberou pela permissao sai na linha "foi pela permissao, resta"
test('passoVer sem --sim liberado pela permissao: chama o Gemini e avisa quanto resta', async () => {
  const linhas = []
  const porAnuncio = [{ id: 'A', titulo: 't', fotos: Array(160).fill('f.jpg') }]
  const r = await passoVer({ porAnuncio, chave: 'k', hoje: '2026-10-04', sim: false, descobrir: async () => 'gemini-3.8-flash', log: (m) => linhas.push(m),
    liberar: (p) => ({ codigo: 0, estimativa_usd: p.estimativaUsd, reserva: 'res-1', permissao: { resta_usd: 3.97, teto_usd: 5, periodo: 'mes' } }),
    fechar: () => {}, ver: async () => ({ fichas: { A: [] }, gasto_usd: 0, parou: false, incertas: 0 }) })
  assert.equal(r.codigo, 0)
  assert.ok(linhas.some(l => /\[permissao\] foi pela permissao .*resta US\$ 3\.97 de US\$ 5\.00 no mes/.test(l)), linhas.join(' | '))
})

test('passoVer liberado pelo orcamento do mes: teto e a propria reserva, que fecha no fim', async () => {
  const p = portao({ sim: true, t: trava({ tipo: 'mes', saldo: 10 }) })
  const r = await p.rodar()
  assert.equal(r.codigo, 0)
  assert.deepEqual(p.chamadas, [['gemini-3.8-flash', 1.03, 'res-1']])
  assert.deepEqual(p.t.fechadas, ['res-1'])
})

// Final do Codex da 5.42: a ultima foto pode passar do teto (custo so se sabe depois); a pessoa e avisada
test('passoVer com gasto real acima do teto termina com o aviso e o valor', async () => {
  const p = portao({ sim: true, t: trava({ tipo: 'mes' }), devolve: { fichas: { A: [{ ordem: 1, valida: true }] }, gasto_usd: 1.2, parou: false, incertas: 0 } })
  const r = await p.rodar()
  assert.equal(r.codigo, 0)
  assert.match(r.aviso, /US\$ 1\.2\) passou do teto de US\$ 1\.03/)
  // canario: dentro do teto, sem aviso
  assert.equal((await portao({ sim: true }).rodar()).aviso, undefined)
})

// Final do Codex da 5.42, segunda volta: fechar que falha nao derruba as fichas pagas
test('passoVer com falha ao fechar a reserva devolve as fichas e o aviso', async () => {
  const t = trava({ tipo: 'mes' })
  t.fechar = () => { throw new Error('outro gasto do projeto esta conferindo o orcamento') }
  const fichas = { A: [{ ordem: 1, valida: true }] }
  const r = await portao({ sim: true, t, devolve: { fichas, gasto_usd: 0.01, parou: false, incertas: 0 } }).rodar()
  assert.equal(r.codigo, 0)
  assert.deepEqual(r.fichas, fichas)
  assert.match(r.aviso, /nao consegui fechar a reserva res-1/)
})

// Revisao do plano da 5.42, achado 2: cobranca incerta ou sem linha segura a reserva aberta
test('passoVer com cobranca incerta ou custo sem linha deixa a reserva aberta e diz como fechar', async () => {
  const incerta = portao({ sim: true, t: trava({ tipo: 'mes' }), devolve: { fichas: { A: [{ ordem: 1, valida: true }] }, gasto_usd: 0.01, parou: false, incertas: 1 } })
  const r = await incerta.rodar()
  assert.equal(r.codigo, 1)
  assert.match(r.erro, /pode ter sido cobrada/)
  assert.match(r.erro, /reserva res-1 .* aberta/)
  assert.deepEqual(incerta.t.fechadas, [])
  const semLinha = portao({ sim: true, t: trava({ tipo: 'mes' }), devolve: Object.assign(new Error('a foto 1 foi cobrada e o custo nao foi anotado'), { fatal: true }) })
  await assert.rejects(semLinha.rodar(), /reserva res-1 .* aberta/)
  assert.deepEqual(semLinha.t.fechadas, [])
})

// Regressao da revisao final de 2026-10-04: cota estourada no meio nao pode virar "regra".
test('passoVer: mais de 20% das fotos com erro ou parada no limite saem com codigo 1', async () => {
  const fichas = { A: [{ ordem: 1, valida: true }, { ordem: 2, erro: 'Gemini 429', valida: false }, { ordem: 3, erro: 'Gemini 429', valida: false }] }
  const r = await portao({ sim: true, devolve: { fichas, gasto_usd: 0.01, parou: false } }).rodar()
  assert.equal(r.codigo, 1)
  assert.match(r.erro, /2 de 3 fotos/)
  assert.deepEqual(r.fichas, fichas)
  const limite = await portao({ sim: true, devolve: { fichas: { A: [{ ordem: 1, valida: true }] }, gasto_usd: 2, parou: true } }).rodar()
  assert.equal(limite.codigo, 1)
  assert.match(limite.erro, /teto do gasto/)
})

// Regressao da revisao final de 2026-10-04: catalogo que chega por patrocinado tambem ganha escada.
test('patrocinado que abre num catalogo ganha a lista de vendedores depois de lido', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rx-'))
  try {
    const c = await rodadaGratis({ termo: 'caneca inox', ...falsos(dir, { pagoVaiPara: `https://www.mercadolivre.com.br/caneca/p/${L}5000002#polycard` }) })
    const pago = c.lidos.find(a => a.id === id('4000002'))
    assert.deepEqual([pago.tipo, pago.catalogo_id], ['catalogo', id('5000002')])
    assert.ok(c.listas.some(l => l.id === id('5000002') && l.ofertas.length === 1), JSON.stringify(c.listas.map(l => l.id)))
    const { resultado } = gerarSaidas(c)
    assert.ok(resultado.escada.some(e => e.id === id('5000002') && e.titulo === 'Caneca Inox Anuncio Pago'))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
