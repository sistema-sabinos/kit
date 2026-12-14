// Testes do cliente da Pluggy, sem rede: o fetch e falso. Rodar: node --test pluggy.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { criarCliente, conferirPermitido, palavraDoErro, cursorDe, ErroPluggy, TETO_PAGINAS } from './pluggy.mjs'

const ITEM = '11111111-2222-4333-8444-555555555555'
const CONTA = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const ISCA = 'iscaSegredoPluggy7Kq2Zx'

function resposta(status, corpo) {
  return new Response(typeof corpo === 'string' ? corpo : JSON.stringify(corpo), { status })
}

// fetch falso: responde pela rota e guarda cada chamada
function falso(rotas) {
  const chamadas = []
  const fetch = async (url, init) => {
    const u = new URL(url)
    chamadas.push({ metodo: init.method, caminho: u.pathname, params: Object.fromEntries(u.searchParams), headers: init.headers, body: init.body })
    const r = rotas(u, init)
    if (r instanceof Error) throw r
    return r
  }
  return { fetch, chamadas }
}

const authOk = u => (u.pathname === '/auth' ? resposta(200, { apiKey: 'chave-de-2-horas' }) : null)

async function palavra(promessa) {
  try { await promessa } catch (e) {
    assert.ok(e instanceof ErroPluggy, `erro sem palavra: ${e && e.message}`)
    return e.palavra
  }
  assert.fail('devia ter dado erro')
}

test('auth manda clientId e clientSecret no corpo e usa a apiKey no X-API-KEY', async () => {
  const { fetch, chamadas } = falso(u => authOk(u) || resposta(200, { id: ITEM, status: 'UPDATED' }))
  const c = criarCliente({ clientId: 'id-do-app', clientSecret: ISCA, fetch })
  const item = await c.item(ITEM)
  assert.equal(item.status, 'UPDATED')
  assert.equal(chamadas.length, 2)
  assert.equal(chamadas[0].metodo, 'POST')
  assert.deepEqual(JSON.parse(chamadas[0].body), { clientId: 'id-do-app', clientSecret: ISCA })
  assert.equal(chamadas[1].metodo, 'GET')
  assert.equal(chamadas[1].caminho, `/items/${ITEM}`)
  assert.equal(chamadas[1].headers['x-api-key'], 'chave-de-2-horas')
})

test('erros da auth viram palavra', async () => {
  const casos = [
    [401, { code: 401, codeDescription: 'CLIENT_SECRET_EXPIRED', message: ISCA }, 'segredo-vencido'],
    [401, { code: 401, codeDescription: 'CLIENT_KEYS_UNAUTHORIZED', message: 'x' }, 'credencial-recusada'],
    [403, { code: 403, codeDescription: 'CLIENT_IP_NOT_ALLOWED' }, 'credencial-recusada'],
    [500, 'pane ' + ISCA, 'fora-do-ar'],
  ]
  for (const [status, corpo, esperado] of casos) {
    const { fetch } = falso(() => resposta(status, corpo))
    const c = criarCliente({ clientId: 'id', clientSecret: ISCA, fetch })
    const p = await palavra(c.autenticar())
    assert.equal(p, esperado, `status ${status}`)
    assert.ok(!p.includes(ISCA))
  }
})

test('erros de leitura viram palavra, sem corpo nem segredo', async () => {
  const casos = [[403, 'item-sem-acesso'], [404, 'nao-achado'], [423, 'limite-mensal'], [429, 'limite'], [400, 'resposta-estranha'], [503, 'fora-do-ar']]
  for (const [status, esperado] of casos) {
    const { fetch } = falso(u => authOk(u) || resposta(status, { code: status, message: `vazou ${ISCA}` }))
    const c = criarCliente({ clientId: 'id', clientSecret: ISCA, fetch })
    const e = await c.item(ITEM).catch(x => x)
    assert.equal(e.palavra, esperado, `status ${status}`)
    assert.equal(e.message, esperado)
    assert.ok(!String(e.stack).includes(ISCA))
  }
})

test('rede caida e tempo esgotado viram palavra, sem a mensagem crua', async () => {
  const semRede = falso(() => new Error(`connect ECONNREFUSED com ${ISCA}`))
  assert.equal(await palavra(criarCliente({ clientId: 'id', clientSecret: ISCA, fetch: semRede.fetch }).autenticar()), 'sem-rede')
  const lento = falso(() => Object.assign(new Error(`prazo ${ISCA}`), { code: 'TIMEOUT' }))
  assert.equal(await palavra(criarCliente({ clientId: 'id', clientSecret: ISCA, fetch: lento.fetch }).autenticar()), 'tempo-esgotado')
})

test('corpo que nao e JSON, ou auth sem apiKey, e resposta estranha', async () => {
  const lixo = falso(u => (u.pathname === '/auth' ? resposta(200, '<html>') : null))
  assert.equal(await palavra(criarCliente({ clientId: 'id', clientSecret: 's', fetch: lixo.fetch }).autenticar()), 'resposta-estranha')
  const semChave = falso(() => resposta(200, { outra: 1 }))
  assert.equal(await palavra(criarCliente({ clientId: 'id', clientSecret: 's', fetch: semChave.fetch }).autenticar()), 'resposta-estranha')
})

test('sem chave nao chama a rede', async () => {
  const { fetch, chamadas } = falso(() => resposta(200, {}))
  assert.equal(await palavra(criarCliente({ clientId: '', clientSecret: 's', fetch }).autenticar()), 'falta-chave')
  assert.equal(chamadas.length, 0)
})

test('so leitura: metodo ou caminho fora da lista para antes da rede', () => {
  const fora = [
    ['PATCH', `/items/${ITEM}`, {}],
    ['DELETE', `/items/${ITEM}`, {}],
    ['POST', '/items', {}],
    ['POST', '/payments', {}],
    ['POST', '/auth', { x: '1' }],
    ['GET', '/payments', {}],
    ['GET', '/v2/items', {}],
    ['GET', '/items/../payments', {}],
    ['GET', '/items/nao-e-uuid', {}],
    ['GET', '/accounts', { itemId: 'nao-e-uuid' }],
    ['GET', '/accounts', { itemId: ITEM, outro: '1' }],
    ['GET', '/v2/transactions', { accountId: CONTA, pageSize: '500' }],
    ['GET', '/v2/transactions', { accountId: CONTA, dateFrom: '14/12/2026' }],
    ['GET', '/bills', { accountId: CONTA, pageSize: '501' }],
  ]
  for (const [m, c, p] of fora) {
    assert.throws(() => conferirPermitido(m, c, p), e => e.palavra === 'fora-da-lista', `${m} ${c} ${JSON.stringify(p)}`)
  }
  const dentro = [
    ['POST', '/auth', {}],
    ['GET', `/items/${ITEM}`, {}],
    ['GET', '/accounts', { itemId: ITEM, page: 1, pageSize: 500 }],
    ['GET', `/accounts/${CONTA}`, {}],
    ['GET', '/v2/transactions', { accountId: CONTA, dateFrom: '2026-09-15', dateTo: '2026-12-14', after: 'abc' }],
    ['GET', '/bills', { accountId: CONTA }],
  ]
  for (const [m, c, p] of dentro) assert.doesNotThrow(() => conferirPermitido(m, c, p), `${m} ${c}`)
})

test('id fora do formato nao chega a rede', async () => {
  const { fetch, chamadas } = falso(u => authOk(u) || resposta(200, {}))
  const c = criarCliente({ clientId: 'id', clientSecret: 's', fetch })
  assert.equal(await palavra(c.item('../payments')), 'fora-da-lista')
  assert.equal(chamadas.filter(x => x.caminho !== '/auth').length, 0)
})

test('transacoes seguem o cursor ate o next nulo', async () => {
  const paginas = { '': { results: [{ id: 't1' }, { id: 't2' }], next: `?accountId=${CONTA}&after=cur1` }, cur1: { results: [{ id: 't3' }], next: null } }
  const { fetch, chamadas } = falso(u => authOk(u) || resposta(200, paginas[u.searchParams.get('after') || '']))
  const c = criarCliente({ clientId: 'id', clientSecret: 's', fetch })
  const t = await c.transacoes(CONTA, { dateFrom: '2026-09-15', dateTo: '2026-12-14' })
  assert.deepEqual(t.map(x => x.id), ['t1', 't2', 't3'])
  const gets = chamadas.filter(x => x.metodo === 'GET')
  assert.equal(gets.length, 2)
  assert.deepEqual(gets[1].params, { accountId: CONTA, dateFrom: '2026-09-15', dateTo: '2026-12-14', after: 'cur1' })
})

test('transacoes param no teto de paginas', async () => {
  let n = 0
  const { fetch } = falso(u => authOk(u) || resposta(200, { results: [{ id: `t${n}` }], next: `?after=c${++n}` }))
  const c = criarCliente({ clientId: 'id', clientSecret: 's', fetch })
  assert.equal(await palavra(c.transacoes(CONTA)), 'paginas-demais')
  assert.equal(n, TETO_PAGINAS)
})

test('contas juntam as paginas pelo totalPages', async () => {
  const { fetch } = falso(u => authOk(u) || resposta(200, { page: Number(u.searchParams.get('page')), totalPages: 2, results: [{ id: `c${u.searchParams.get('page')}` }] }))
  const c = criarCliente({ clientId: 'id', clientSecret: 's', fetch })
  assert.deepEqual((await c.contas(ITEM)).map(x => x.id), ['c1', 'c2'])
})

test('cursorDe aceita o next como vem e recusa next sem after', () => {
  assert.equal(cursorDe(null), null)
  assert.equal(cursorDe(`?accountId=${CONTA}&after=eyJ0IjoxfQ%3D%3D`), 'eyJ0IjoxfQ==')
  assert.throws(() => cursorDe('?accountId=x'), e => e.palavra === 'resposta-estranha')
  assert.throws(() => cursorDe(42), e => e.palavra === 'resposta-estranha')
})

test('palavraDoErro cobre os codigos da tabela', () => {
  assert.equal(palavraDoErro(401, 'CLIENT_SECRET_EXPIRED', true), 'segredo-vencido')
  assert.equal(palavraDoErro(401, 'CLIENT_DISABLED', true), 'credencial-recusada')
  assert.equal(palavraDoErro(410, 'ENDPOINT_DEPRECATED'), 'resposta-estranha')
})
