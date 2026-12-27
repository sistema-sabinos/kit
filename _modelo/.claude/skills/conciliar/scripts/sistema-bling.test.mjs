// Testes do leitor do Bling com um Bling de mentira, no formato da documentacao oficial. Dado inventado.
// Rodar: node --test sistema-bling.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { executar, lerBling, periodo } from './sistema-bling.mjs'
import { executar as conciliarCli } from './conciliar.mjs'
import { lerPrevistos } from './lib/previstos.mjs'
import { pastaExtrato } from '../../extrato/scripts/extrato.mjs'

const ISCA = 'iscaBling7Kq'
const falha = (status, extra = {}) => Object.assign(new Error(`o Bling recusou GET: ${status} ${ISCA}`), { status, resposta: { error: { message: ISCA } }, ...extra })

// Responde como o Bling: filtra pelo nome certo de cada lado e, com nome errado, devolve tudo calado.
function blingDeMentira({ pagar = [], receber = [], pedidos = [], canais = [], contatos = {}, borderos = {}, detalhe = {}, erro = () => null } = {}) {
  const pedidosFeitos = []
  const req = async (metodo, caminho, { query = {} } = {}) => {
    pedidosFeitos.push({ metodo, caminho, query })
    const e = erro(caminho, query)
    if (e) throw e
    const pagina = l => ({ data: l.slice((query.pagina - 1) * query.limite, query.pagina * query.limite) })
    const entre = (l, campo, a, b) => (a && b ? l.filter(c => c[campo] >= a && c[campo] <= b) : l)
    if (caminho === '/contas/pagar') return pagina(entre(pagar, 'vencimento', query.dataVencimentoInicial, query.dataVencimentoFinal))
    if (caminho === '/contas/receber') return pagina(query.tipoFiltroData === 'V' ? entre(receber, 'vencimento', query.dataInicial, query.dataFinal) : receber)
    if (caminho === '/pedidos/vendas') return pagina(entre(pedidos, 'data', query.dataInicial, query.dataFinal))
    if (caminho === '/canais-venda') return pagina(canais)
    const [, pasta, id] = /^\/(contas\/pagar|contas\/receber|contatos|borderos|pedidos\/vendas)\/(\d+)$/.exec(caminho) || []
    const achado = {
      'contas/pagar': () => { const c = pagar.find(x => x.id === Number(id)); return c && { ...c, historico: '', borderos: [], ...detalhe[id] } },
      'contas/receber': () => { const c = receber.find(x => x.id === Number(id)); return c && { ...c, historico: '', borderos: [], ...detalhe[id] } },
      contatos: () => contatos[id], borderos: () => borderos[id], 'pedidos/vendas': () => pedidos.find(x => x.id === Number(id)),
    }[pasta]
    const data = achado && achado()
    if (!data) throw falha(404)
    return { data }
  }
  return { req, pedidosFeitos }
}
const aPagar = (id, vencimento, valor, situacao = 1, contato = 50) => ({ id, situacao, vencimento, valor, contato: { id: contato }, formaPagamento: { id: 1 } })
const venda = (id, vencimento, valor, pedido, situacao = 1) => ({
  id, situacao, vencimento, valor, dataEmissao: '2026-11-20', contato: { id: 9, nome: 'Cliente Teste', numeroDocumento: '12345678909', tipo: 'F' }, formaPagamento: { id: 2, codigoFiscal: 15 },
  origem: { id: pedido, tipoOrigem: 'venda', numero: String(pedido + 1000), dataEmissao: '2026-11-20', valor },
})
const ler = (b, op = {}) => lerBling({ req: b.req, mes: '2026-12', pausaMs: 0, ...op })

async function comRaiz(fn) {
  const raiz = mkdtempSync(join(tmpdir(), 'bling-'))
  try {
    const arquivo = join(pastaExtrato(raiz), 'conciliacao', 'entrada', 'bling.json')
    const rodar = async (b, ...a) => {
      const s = []
      const codigo = await executar(['2026-12', ...a, '--raiz', raiz], x => s.push(x), { cliente: typeof b === 'function' ? b : async () => b.req, pausaMs: 0 })
      return { codigo, texto: s.join('\n') }
    }
    return await fn({ raiz, arquivo, rodar })
  } finally { rmSync(raiz, { recursive: true, force: true }) }
}

test('periodo: cobre os 45 dias que o motor olha de cada lado do mes', () => {
  assert.deepEqual(periodo('2027-01'), { de: '2026-11-17', ate: '2027-03-17' })
  assert.deepEqual(periodo('2026-02'), { de: '2025-12-18', ate: '2026-04-14' })
})

test('cada lado vai com o filtro de data dele, e so com GET', async () => {
  const b = blingDeMentira({ pagar: [aPagar(1, '2026-12-10', 120.5), aPagar(2, '2026-08-10', 9)], receber: [venda(3, '2026-12-12', 80, 700), venda(4, '2026-03-01', 7, 701)], pedidos: [{ id: 700, data: '2026-11-20', loja: { id: 0 } }], contatos: { 50: { id: 50, nome: 'Vivo', numeroDocumento: '02558157000162' } } })
  const { arquivo } = await ler(b)
  assert.deepEqual(arquivo.contas.map(c => [c.id, c.sentido]), [[1, 'pagar'], [3, 'receber']])
  assert.equal(arquivo.contas[0].pessoa, 'Vivo')
  assert.equal(arquivo.contas[0].documento, '02558157000162')
  assert.ok(b.pedidosFeitos.length > 4 && b.pedidosFeitos.every(p => p.metodo === 'GET'))
})

test('le todas as paginas', async () => {
  const pagar = Array.from({ length: 205 }, (_, i) => aPagar(i + 1, '2026-12-10', 10))
  const { arquivo } = await ler(blingDeMentira({ pagar, contatos: { 50: { nome: 'X' } } }))
  assert.equal(arquivo.contas.length, 205)
})

test('venda de loja vira repasse com o nome do canal; venda sem loja segue uma por uma', async () => {
  const b = blingDeMentira({
    receber: [venda(1, '2026-12-05', 100, 700), venda(2, '2026-12-06', 50, 701), venda(3, '2026-12-07', 30, 702)],
    pedidos: [{ id: 700, data: '2026-11-20', loja: { id: 33 } }, { id: 701, data: '2026-11-20', loja: { id: 0 } }, { id: 702, data: '2026-10-02', loja: { id: 44 } }],
    canais: [{ id: 33, descricao: 'Mercado Livre' }],
  })
  const { arquivo, avisos } = await ler(b)
  // o 702 ficou fora da lista por data: foi buscado sozinho, e o canal 44 nao tem nome
  assert.deepEqual(arquivo.contas.map(c => c.forma), ['repasse Mercado Livre', '', 'repasse loja 44'])
  assert.equal(arquivo.contas[1].descricao, 'venda 1701')
  assert.equal(avisos.canais.size, 2)
  assert.deepEqual([...avisos.canais], [['Mercado Livre', 1], ['loja 44', 1]])
  // loja propria que recebe um Pix por venda sai do repasse, e so ela
  const solta = await ler(b, { umaAUma: ['mercado livre'] })
  assert.deepEqual(solta.arquivo.contas.map(c => c.forma), ['', '', 'repasse loja 44'])
  await assert.rejects(ler(b, { umaAUma: ['Mercado Livra'] }), { palavra: 'canal-desconhecido' })
})

test('canal salvo no comando vale tambem no periodo sem venda de loja', async () => {
  const pagar = [aPagar(1, '2026-12-10', 10)]
  const contatos = { 50: { nome: 'X' } }
  const canais = [{ id: 33, descricao: 'Minha Loja' }]
  assert.equal((await ler(blingDeMentira({ pagar, contatos, canais }), { umaAUma: ['Minha loja'] })).arquivo.contas.length, 1)
  await assert.rejects(ler(blingDeMentira({ pagar, contatos, canais }), { umaAUma: ['Outra'] }), { palavra: 'canal-desconhecido' })
  // sem poder ler os canais nao da pra dizer que o nome esta errado
  const semCanais = blingDeMentira({ pagar, contatos, erro: c => (c === '/canais-venda' ? falha(403) : null) })
  assert.equal((await ler(semCanais, { umaAUma: ['loja 33'] })).arquivo.contas.length, 1)
  // mas o nome salvo nao casa com 'loja 33': ignorar calado tiraria a loja da conferencia
  await assert.rejects(ler(semCanais, { umaAUma: ['Minha Loja'] }), { palavra: 'sem-permissao', onde: 'canais de venda' })
})

test('sem permissao de ler os canais a venda de loja continua separada', async () => {
  const b = blingDeMentira({ receber: [venda(1, '2026-12-05', 100, 700)], pedidos: [{ id: 700, data: '2026-11-20', loja: { id: 33 } }], erro: c => (c === '/canais-venda' ? falha(403) : null) })
  assert.equal((await ler(b)).arquivo.contas[0].forma, 'repasse loja 33')
})

test('conta paga de uma vez traz a data do bordero; em varias vezes ou em parte, nao inventa uma data so', async () => {
  const pagar = [aPagar(1, '2026-12-10', 100, 2), aPagar(2, '2026-12-11', 60, 3), aPagar(3, '2026-12-12', 40, 1), aPagar(4, '2026-12-13', 70, 2), aPagar(5, '2026-12-13', 70, 2)]
  const op = { pagar, contatos: { 50: { nome: 'Vivo' } }, detalhe: { 1: { borderos: [8], historico: 'Internet' }, 2: { borderos: [9] }, 4: { borderos: [8, 9] }, 5: { borderos: [] } }, borderos: { 8: { data: '2026-12-14' }, 9: { data: '2026-12-09' } } }
  const { arquivo, avisos } = await ler(blingDeMentira(op))
  assert.deepEqual(arquivo.contas.map(c => [c.situacao, c.pago_em]), [['paga', '2026-12-14'], ['parcial', ''], ['aberta', ''], ['paga', ''], ['paga', '']])
  assert.equal(arquivo.contas[0].descricao, 'Internet')
  assert.equal(avisos.semData, 1, 'so a 5: a 4 tem duas datas, e isso nao e falta')
  const sem = await ler(blingDeMentira({ ...op, erro: c => (c.startsWith('/borderos') ? falha(403) : null) }))
  assert.deepEqual([sem.arquivo.contas[0].pago_em, sem.avisos.semData], ['', 3])
})

test('situacoes do Bling: devolvida e cancelada saem, confirmada conta como aberta, desconhecida recusa', async () => {
  const pagar = [1, 2, 3, 4, 5, 6, 7].map(s => aPagar(s, '2026-12-10', 10, s))
  const { arquivo } = await ler(blingDeMentira({ pagar, contatos: { 50: { nome: 'X' } } }))
  assert.deepEqual(arquivo.contas.map(c => c.situacao), ['aberta', 'paga', 'parcial', 'cancelada', 'cancelada', 'parcial', 'aberta'])
  await assert.rejects(ler(blingDeMentira({ pagar: [aPagar(1, '2026-12-10', 10, 8)] })), { palavra: 'resposta-estranha' })
})

test('filtro ignorado, id repetido e resposta sem lista: nada gravado, e o arquivo de antes fica', () => comRaiz(async t => {
  const certo = blingDeMentira({ pagar: [aPagar(1, '2026-12-10', 10)], contatos: { 50: { nome: 'X' } } })
  assert.equal((await t.rodar(certo)).codigo, 0)
  const antes = readFileSync(t.arquivo, 'utf8')
  const ruins = {
    fora: async (m, c) => ({ data: c === '/contas/receber' ? [venda(1, '2026-03-01', 7, 1)] : [] }),
    repetido: async (m, c) => ({ data: c === '/contas/pagar' ? [aPagar(1, '2026-12-01', 5), aPagar(1, '2026-12-01', 5)] : [] }),
    'sem lista': async () => ({}),
  }
  for (const [nome, req] of Object.entries(ruins)) {
    const r = await t.rodar(async () => req)
    assert.equal(r.codigo, 1, nome)
    assert.match(r.texto, /^resposta-estranha/, nome)
  }
  // cai na segunda pagina, com a primeira ja lida
  const muitas = Array.from({ length: 150 }, (_, i) => aPagar(i + 1, '2026-12-10', 10))
  assert.match((await t.rodar(blingDeMentira({ pagar: muitas, erro: (c, q) => (q.pagina === 2 ? falha(500) : null) }))).texto, /^erro-bling: contas a pagar$/)
  assert.equal(readFileSync(t.arquivo, 'utf8'), antes)
}))

test('conta de valor zero fica de fora e avisa, sem derrubar o resto', () => comRaiz(async t => {
  const r = await t.rodar(blingDeMentira({ pagar: [aPagar(1, '2026-12-10', 0), aPagar(2, '2026-12-10', 5)], contatos: { 50: { nome: 'X' } } }))
  assert.match(r.texto, /1 a pagar[^]*1 conta\(s\) de valor zero/)
}))

test('cada falha vira uma palavra, e nem segredo nem texto do Bling saem', () => comRaiz(async t => {
  const casos = [
    [async () => { throw new Error(`falta BLING_CLIENT_ID no .env ${ISCA}`) }, 'falta-chave'],
    [async () => async () => { throw new Error(`a autorizacao do Bling venceu ${ISCA}`) }, 'acesso-vencido'],
    [async () => async () => { throw falha(401) }, 'acesso-vencido'],
    [async () => async () => { throw falha(403) }, 'sem-permissao: contas a pagar'],
    [async () => async () => { throw falha(500) }, 'erro-bling: contas a pagar'],
    [async () => async () => { throw new TypeError(ISCA) }, 'erro-bling: contas a pagar'],
  ]
  for (const [cliente, palavra] of casos) {
    const r = await t.rodar(cliente)
    assert.deepEqual([r.codigo, r.texto], [1, palavra])
  }
  assert.ok(!existsSync(t.arquivo))
  // no caminho certo tambem: nome, documento, descricao e valor so vao pro arquivo
  const b = blingDeMentira({ pagar: [aPagar(1, '2026-12-10', 1234.56)], contatos: { 50: { nome: ISCA, numeroDocumento: '02558157000162' } }, detalhe: { 1: { historico: `${ISCA} aluguel` } } })
  const r = await t.rodar(b)
  assert.ok(readFileSync(t.arquivo, 'utf8').includes(ISCA), 'canario: a isca chegou no arquivo')
  assert.ok(r.codigo === 0 && !r.texto.includes(ISCA) && !/1\.?234|0255/.test(r.texto))
}))

test('a chave e a do projeto da --raiz, nunca a do projeto onde o script mora', () => comRaiz(async t => {
  const antes = globalThis.fetch
  const usados = []
  globalThis.fetch = async (url, init) => { usados.push([new URL(url).pathname, init.headers.authorization]); return new Response('{"data":[]}', { status: 200 }) }
  try {
    const s = []
    const roda = () => executar(['2026-12', '--raiz', t.raiz], x => s.push(x), { pausaMs: 0 })
    assert.equal(await roda(), 1)
    assert.deepEqual([s, usados.length], [['falta-chave'], 0], 'projeto sem chave nao pega a de outro')
    writeFileSync(join(t.raiz, '.env'), ['BLING_ACCESS_TOKEN=' + ISCA, 'BLING_TOKEN_EXPIRES_AT=2099-01-01T00:00:00.000Z', ''].join(String.fromCharCode(10)))
    assert.equal(await roda(), 0, s.join(' '))
    assert.ok(usados.length >= 2 && usados.every(u => u[1] === 'Bearer ' + ISCA))
    assert.ok(!s.join(' ').includes(ISCA))
    // leitura comprida: o acesso trocado no meio (outro robo renovou, ou venceu) vale no pedido seguinte
    const responde = globalThis.fetch
    globalThis.fetch = async (...a) => { writeFileSync(join(t.raiz, '.env'), ['BLING_ACCESS_TOKEN=novo' + ISCA, 'BLING_TOKEN_EXPIRES_AT=2099-01-01T00:00:00.000Z', ''].join(String.fromCharCode(10))); return responde(...a) }
    usados.length = 0
    assert.equal(await roda(), 0)
    assert.deepEqual([usados[0][1], usados.at(-1)[1]], ['Bearer ' + ISCA, 'Bearer novo' + ISCA])
  } finally { globalThis.fetch = antes }
}))

// o travas-codigo.test.mjs da bancada deixa este script citar o pacote de marketplace por causa deste teste
test('projeto sem o pacote de marketplace: o script abre e responde falta-pacote', () => comRaiz(async t => {
  const skills = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const la = join(t.raiz, '.claude', 'skills')
  for (const s of ['conciliar', 'extrato', 'caixa', 'conectar']) cpSync(join(skills, s), join(la, s), { recursive: true })
  const roda = () => spawnSync(process.execPath, [join(la, 'conciliar', 'scripts', 'sistema-bling.mjs'), '2026-12', '--raiz', t.raiz], { encoding: 'utf8' })
  const r = roda()
  assert.deepEqual([r.status, r.stdout.trim(), r.stderr], [1, 'falta-pacote', ''])
  // canario: com o pacote no lugar a resposta muda, entao era ele mesmo que faltava
  cpSync(join(skills, 'mercado-livre'), join(la, 'mercado-livre'), { recursive: true })
  assert.equal(roda().stdout.trim(), 'falta-chave')
}))

test('pasta aberta pro backup e uso errado param antes de falar com o Bling', async () => {
  const s = []
  const cliente = async () => { throw new Error('nao era pra chamar') }
  assert.equal(await executar(['2026-12', '--raiz', tmpdir()], x => s.push(x), { cliente, backup: () => false }), 1)
  assert.deepEqual(s, ['backup-aberto'])
  for (const a of [[], ['12/2026'], ['2026-13'], ['2026-12', '--xis']]) assert.equal(await executar(a, () => {}, { cliente }), 2, a.join(' '))
})

test('o arquivo gravado entra no importar, e a segunda vez nao duplica', () => comRaiz(async t => {
  const b = blingDeMentira({ pagar: [aPagar(1, '2026-12-10', 120.5)], receber: [venda(1, '2026-12-05', 100, 700)], pedidos: [{ id: 700, data: '2026-11-20', loja: { id: 33 } }], canais: [{ id: 33, descricao: 'Mercado Livre' }], contatos: { 50: { nome: 'Vivo' } } })
  await t.rodar(b)
  const importar = async () => { const s = []; await conciliarCli(['importar', t.arquivo, '--raiz', t.raiz], x => s.push(x)); return s.join('\n') }
  assert.match(await importar(), /2 conta\(s\) no arquivo, 2 nova\(s\)[^]*pagar R\$ 120,50, pra receber R\$ 100,00/)
  assert.match(await importar(), /0 nova\(s\), 0 mudada\(s\)/)
  assert.deepEqual(lerPrevistos(pastaExtrato(t.raiz)).map(p => p.forma), ['', 'repasse mercado livre'])
}))
