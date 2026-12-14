// Testes da sonda do /extrato, sem rede: o fetch e falso. Rodar: node --test extrato.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, readFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { executar, classificarTitular, tipoDoSaldo, menosDias, carimbo, RAIZ_PADRAO, pastaExtrato } from './extrato.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
const SCRIPT = join(AQUI, 'extrato.mjs')
const ITEM = '11111111-2222-4333-8444-555555555555'
const ITEM2 = '22222222-3333-4444-8555-666666666666'
const CONTA = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const CARTAO = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff'
const ISCA = 'iscaSegredoPluggy7Kq2Zx'
// dado que nunca pode sair da sonda: documento, numero da conta, nome, saldo, descricao, valor
const SENSIVEIS = ['11.222.333/0001-81', '11222333000181', '98765-4', 'FULANO DE TAL', '1234.56', 'PIX FULANO', '10.5', ISCA]

function comRaiz(env, fn) {
  const raiz = mkdtempSync(join(tmpdir(), 'extrato-'))
  return Promise.resolve()
    .then(() => { if (env !== null) writeFileSync(join(raiz, '.env'), env) })
    .then(() => fn(raiz))
    .finally(() => rmSync(raiz, { recursive: true, force: true }))
}

const ENV_OK = `PLUGGY_CLIENT_ID=id-do-app\nPLUGGY_CLIENT_SECRET=${ISCA}\nPLUGGY_ITENS=${ITEM}\n`

function resposta(status, corpo) {
  return new Response(JSON.stringify(corpo), { status })
}

function conta(extra = {}) {
  return { id: CONTA, type: 'BANK', subtype: 'CHECKING_ACCOUNT', number: '98765-4', name: 'FULANO DE TAL', taxNumber: '11.222.333/0001-81', balance: 1234.56, currencyCode: 'BRL', ...extra }
}

// banco falso: um item, as contas dadas e duas transacoes por conta corrente
function banco({ contas = [conta()], item = { id: ITEM, status: 'UPDATED', executionStatus: 'SUCCESS', connector: { name: 'Nubank', type: 'PERSONAL_BANK' }, lastUpdatedAt: '2026-12-14T03:00:00.000Z', consentExpiresAt: null }, erroItem = null, erroAuth = null } = {}) {
  return async (url, init) => {
    const u = new URL(url)
    if (u.pathname === '/auth') return erroAuth ? resposta(erroAuth[0], erroAuth[1]) : resposta(200, { apiKey: 'k' })
    assert.equal(init.method, 'GET')
    if (u.pathname.startsWith('/items/')) return erroItem ? resposta(erroItem, { code: erroItem, message: ISCA }) : resposta(200, item)
    if (u.pathname === '/accounts') return resposta(200, { page: 1, totalPages: 1, results: contas })
    if (u.pathname === '/v2/transactions') return resposta(200, { next: null, results: [
      { id: 't1', date: '2026-12-01T00:00:00.000Z', description: 'PIX FULANO', amount: -10.5, status: 'POSTED', balance: 1234.56 },
      { id: 't2', date: '2026-12-02T14:30:00.000Z', description: 'PIX FULANO', amount: 10.5, status: 'PENDING' },
    ] })
    if (u.pathname === '/bills') return resposta(200, { page: 1, totalPages: 1, results: [{ id: 'f1', totalAmount: 1234.56 }] })
    throw new Error('rota inesperada ' + u.pathname)
  }
}

async function rodar(raiz, fetch, ...args) {
  const saida = []
  const codigo = await executar([...args, '--raiz', raiz, '--hoje', '2026-12-14'], l => saida.push(l), { fetch })
  return { codigo, saida: saida.join('\n') }
}

function semSensivel(texto, onde) {
  assert.ok(texto.length > 0, `${onde}: saida vazia`)
  for (const s of SENSIVEIS) assert.ok(!texto.includes(s), `${onde} vazou ${s}`)
}

function arquivoDaSonda(raiz) {
  const nomes = readdirSync(pastaExtrato(raiz)).filter(n => n.startsWith('sonda-'))
  assert.equal(nomes.length, 1)
  return readFileSync(join(pastaExtrato(raiz), nomes[0]), 'utf8')
}

test('CNPJ com lancamento confirmado: cnpj-ok, e o arquivo nao leva dado sensivel', () => comRaiz(ENV_OK, async raiz => {
  const r = await rodar(raiz, banco(), 'sonda')
  assert.equal(r.saida, 'cnpj-ok')
  assert.equal(r.codigo, 0)
  const arq = arquivoDaSonda(raiz)
  semSensivel(arq, 'arquivo da sonda')
  const j = JSON.parse(arq)
  assert.deepEqual(j.periodo, { de: '2026-09-15', ate: '2026-12-14' })
  const c = j.itens[0].contas[0]
  assert.equal(c.titular, 'cnpj')
  assert.equal(c.saldo, 'decimal')
  assert.equal(c.confirmados, 1)
  assert.equal(c.pendentes, 1)
  assert.equal(c.comSaldoPorLancamento, 1)
  assert.equal(c.comHoraForaDaMeiaNoite, 1)
  const v = await rodar(raiz, banco(), 'ver-sonda')
  assert.equal(v.codigo, 0)
  assert.match(v.saida, /Nubank/)
  assert.match(v.saida, /titular cnpj/)
  semSensivel(v.saida, 'ver-sonda')
}))

test('so CPF, CPF formatado com 14 caracteres, documento mascarado e conta em dolar nao aprovam', async () => {
  const casos = [
    conta({ taxNumber: '123.456.789-09' }),
    conta({ taxNumber: '333.333.333-33' }),
    conta({ taxNumber: '***.456.789-**' }),
    conta({ taxNumber: '11.222.333/0001-81', currencyCode: 'USD' }),
    conta({ taxNumber: 'XX.222.333/0001-81' }),
    conta({ taxNumber: '12.345.678/0001-90' }),
  ]
  for (const c of casos) {
    await comRaiz(ENV_OK, async raiz => {
      const r = await rodar(raiz, banco({ contas: [c] }), 'sonda')
      assert.equal(r.saida, 'sem-cnpj', JSON.stringify(c.taxNumber))
      assert.equal(r.codigo, 1)
    })
  }
})

test('cartao entra contado, sem valor', () => comRaiz(ENV_OK, async raiz => {
  const r = await rodar(raiz, banco({ contas: [conta(), conta({ id: CARTAO, type: 'CREDIT', subtype: 'CREDIT_CARD' })] }), 'sonda')
  assert.equal(r.saida, 'cnpj-ok')
  const j = JSON.parse(arquivoDaSonda(raiz))
  assert.equal(j.itens[0].contas[1].faturas, 1)
}))

test('CNPJ achado mas lancamentos travados no banco: sai a palavra do erro, nao sem-cnpj', () => comRaiz(ENV_OK, async raiz => {
  const base = banco()
  const fetch = async (url, init) => (new URL(url).pathname === '/v2/transactions' ? resposta(429, { message: ISCA }) : base(url, init))
  const r = await rodar(raiz, fetch, 'sonda')
  assert.equal(r.saida, 'limite')
  assert.equal(r.codigo, 1)
}))

test('erro no unico item sai com a palavra, sem corpo nem segredo', () => comRaiz(ENV_OK, async raiz => {
  const r = await rodar(raiz, banco({ erroItem: 403 }), 'sonda')
  assert.equal(r.saida, 'item-sem-acesso')
  assert.equal(r.codigo, 1)
  semSensivel(arquivoDaSonda(raiz), 'arquivo da sonda com erro')
}))

test('um item com erro e outro bom: o bom decide', () => comRaiz(`PLUGGY_CLIENT_ID=a\nPLUGGY_CLIENT_SECRET=${ISCA}\nPLUGGY_ITENS=${ITEM}, ${ITEM2}\n`, async raiz => {
  const base = banco()
  const fetch = async (url, init) => (new URL(url).pathname === `/items/${ITEM}` ? resposta(404, { message: ISCA }) : base(url, init))
  const r = await rodar(raiz, fetch, 'sonda')
  assert.equal(r.saida, 'cnpj-ok')
  const j = JSON.parse(arquivoDaSonda(raiz))
  assert.equal(j.itens[0].erro, 'nao-achado')
}))

test('segredo vencido e credencial errada viram palavra', async () => {
  for (const [erroAuth, esperado] of [[[401, { codeDescription: 'CLIENT_SECRET_EXPIRED', message: ISCA }], 'segredo-vencido'], [[401, { codeDescription: 'CLIENT_KEYS_UNAUTHORIZED' }], 'credencial-recusada']]) {
    await comRaiz(ENV_OK, async raiz => {
      const r = await rodar(raiz, banco({ erroAuth }), 'sonda')
      assert.equal(r.saida, esperado)
      assert.equal(r.codigo, 1)
      assert.ok(!existsSync(pastaExtrato(raiz)), 'sem conexao nao grava sonda')
    })
  }
})

test('chave faltando ou item fora do formato param antes da rede, dizendo so o nome', async () => {
  const nuncaChama = async () => { throw new Error('nao devia chamar a rede') }
  await comRaiz(`PLUGGY_CLIENT_ID=a\nPLUGGY_CLIENT_SECRET=${ISCA}\n`, async raiz => {
    const r = await rodar(raiz, nuncaChama, 'sonda')
    assert.equal(r.saida, 'falta-chave PLUGGY_ITENS')
    assert.equal(r.codigo, 1)
  })
  await comRaiz(`PLUGGY_CLIENT_ID=a\nPLUGGY_CLIENT_SECRET=${ISCA}\nPLUGGY_ITENS=../x\n`, async raiz => {
    assert.equal((await rodar(raiz, nuncaChama, 'sonda')).saida, 'item-invalido')
  })
  await comRaiz(null, async raiz => {
    assert.equal((await rodar(raiz, nuncaChama, 'sonda')).saida, 'falta-chave PLUGGY_CLIENT_ID PLUGGY_CLIENT_SECRET PLUGGY_ITENS')
  })
})

test('erro inesperado no processo sai como palavra, sem a mensagem e sem rede', () => comRaiz(null, async raiz => {
  // .env que e pasta: a leitura quebra antes de qualquer rede, com mensagem de sistema que cita o caminho
  mkdirSync(join(raiz, '.env', ISCA), { recursive: true })
  const r = spawnSync(process.execPath, [SCRIPT, 'sonda', '--raiz', raiz, '--hoje', '2026-12-14'], { encoding: 'utf8', timeout: 60000 })
  assert.equal(r.stdout.trim(), 'erro-inesperado')
  assert.equal(r.status, 1)
  semSensivel(r.stdout + r.stderr, 'processo de verdade')
}))

test('ver-sonda sem sonda e comando errado', () => comRaiz(null, async raiz => {
  const v = await rodar(raiz, null, 'ver-sonda')
  assert.equal(v.codigo, 1)
  assert.match(v.saida, /nenhuma sonda/)
  assert.equal((await rodar(raiz, null, 'outro')).codigo, 2)
  const r = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' })
  assert.equal(r.status, 2)
}))

test('ver-sonda usa a mais nova e avisa das antigas', () => comRaiz(null, async raiz => {
  mkdirSync(pastaExtrato(raiz), { recursive: true })
  const sonda = feitaEm => JSON.stringify({ feitaEm, periodo: { de: 'a', ate: 'b' }, itens: [] })
  writeFileSync(join(pastaExtrato(raiz), 'sonda-2026-12-13T100000.json'), sonda('velha'))
  writeFileSync(join(pastaExtrato(raiz), 'sonda-2026-12-14T100000.json'), sonda('nova'))
  const v = await rodar(raiz, null, 'ver-sonda')
  assert.match(v.saida, /sonda de nova/)
  assert.match(v.saida, /1 sonda\(s\) mais antiga/)
}))

test('helpers: titular, saldo, data e carimbo', () => {
  assert.equal(classificarTitular('11.222.333/0001-81'), 'cnpj')
  assert.equal(classificarTitular('11222333000181'), 'cnpj')
  // alfanumerico: o exemplo oficial da Receita, em maiuscula e minuscula
  assert.equal(classificarTitular('12.ABC.345/01DE-35'), 'cnpj')
  assert.equal(classificarTitular('12.abc.345/01de-35'), 'cnpj')
  assert.equal(classificarTitular('12.345.678/0001-90'), 'desconhecido')
  assert.equal(classificarTitular('XX.222.333/0001-81'), 'desconhecido')
  assert.equal(classificarTitular('00.000.000/0000-00'), 'desconhecido')
  assert.equal(classificarTitular('11111111111111'), 'desconhecido')
  assert.equal(classificarTitular('123.456.789-09'), 'cpf')
  assert.equal(classificarTitular('***.456.789-**'), 'desconhecido')
  assert.equal(classificarTitular('1234'), 'desconhecido')
  assert.equal(classificarTitular(null), 'desconhecido')
  assert.equal(tipoDoSaldo(120950), 'inteiro')
  assert.equal(tipoDoSaldo(1209.5), 'decimal')
  assert.equal(tipoDoSaldo(undefined), 'ausente')
  assert.equal(menosDias('2026-03-01', 1), '2026-02-28')
  assert.equal(carimbo(new Date(2026, 11, 14, 9, 5, 7)), '2026-12-14T090507')
  assert.equal(RAIZ_PADRAO, join(AQUI, '..', '..', '..', '..'))
})
