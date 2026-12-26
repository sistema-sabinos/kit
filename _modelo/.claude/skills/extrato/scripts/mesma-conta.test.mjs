// Testes da mesma conta em duas fontes (arquivo e Pluggy Passport, ou banco autorizado de novo) e de quem
// pagou. Banco falso, dado inventado. Rodar: node --test mesma-conta.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { executar, pastaExtrato, sincronizar } from './extrato.mjs'
import { importarOfx } from './importar-ofx.mjs'
import { idConta, lerOfx } from './lib/ofx.mjs'
import { arquivos, lerJson, lerContrapartes, contraparteDaPluggy } from './lib/caderno.mjs'

const ITEM = '11111111-2222-4333-8444-555555555555'
const P1 = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const P2 = 'dddddddd-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const OFX = idConta('0260', '', '12345-6')

const tx = (id, dia, amount, extra = {}) => ({ id, date: `${dia}T00:00:00.000Z`, amount, status: 'POSTED', description: `Pix ${id}`, type: amount < 0 ? 'DEBIT' : 'CREDIT', ...extra })
// contas: { id: { saldo, txs } }
const banco = contas => async url => {
  const u = new URL(url)
  const r = corpo => new Response(JSON.stringify(corpo), { status: 200 })
  if (u.pathname === '/auth') return r({ apiKey: 'k' })
  if (u.pathname === '/accounts') return r({ page: 1, totalPages: 1, results: Object.entries(contas).map(([id, c]) => ({ id, type: 'BANK', subtype: 'CHECKING_ACCOUNT', taxNumber: '11.222.333/0001-81', balance: c.saldo, currencyCode: 'BRL' })) })
  const c = contas[u.searchParams.get('accountId')]
  return r({ next: null, results: c.txs.filter(t => t.date.slice(0, 10) >= u.searchParams.get('dateFrom')) })
}
const ofx = (trns, { de, ate, saldo, servidor = '' }) => `<OFX>${servidor && `<DTSERVER>${servidor}`}<STMTRS><CURDEF>BRL<BANKACCTFROM><BANKID>0260<ACCTID>12345-6</BANKACCTFROM><BANKTRANLIST><DTSTART>${de}<DTEND>${ate}` +
  trns.map(([d, v, m]) => `<STMTTRN><DTPOSTED>${d}<TRNAMT>${v}<FITID>1<MEMO>${m}</STMTTRN>`).join('') + `</BANKTRANLIST><LEDGERBAL><BALAMT>${saldo}<DTASOF>${ate}</LEDGERBAL></STMTRS></OFX>`

async function comRaiz(fn) {
  const tudo = mkdtempSync(join(tmpdir(), 'extrato-mesma-'))
  try {
    const raiz = join(tudo, 'projeto')
    mkdirSync(raiz)
    writeFileSync(join(raiz, '.env'), `PLUGGY_CLIENT_ID=a\nPLUGGY_CLIENT_SECRET=b\nPLUGGY_ITENS=${ITEM}\n`)
    let minuto = 0
    const agora = () => new Date(2026, 11, 20, 9, minuto++)
    const rodar = async (fetch, hoje, ...args) => {
      const saida = []
      const codigo = await executar([...args, '--raiz', raiz, '--hoje', hoje], x => saida.push(x), { fetch, agora: agora() })
      return { codigo, texto: saida.join('\n') }
    }
    const importar = async (texto, hoje) => {
      const arquivo = join(tudo, 'x.ofx')
      writeFileSync(arquivo, texto)
      const r = await importarOfx({ raiz, arquivo, hoje, agora: agora() })
      return { ...r, texto: r.linhas.join('\n') }
    }
    return await fn({ raiz, rodar, importar, contas: () => lerJson(arquivos(pastaExtrato(raiz)).contas, null) })
  } finally { rmSync(tudo, { recursive: true, force: true }) }
}

// novembro inteiro e dezembro ate o dia 10 ao meio-dia pelo arquivo; o banco tem a tarde do dia 10 e o resto
const MOV = [tx('a', '2026-11-05', 100), tx('b', '2026-12-10', 20), tx('tarde', '2026-12-10', 7), tx('d', '2026-12-12', -5)]
async function arquivoDepoisPluggy({ rodar, importar }) {
  await importar(ofx([['20261105', '100.00', 'Pix a']], { de: '20261101', ate: '20261130', saldo: '1100.00' }), '2026-12-10')
  const r = await importar(ofx([['20261210', '20.00', 'Pix b']], { de: '20261201', ate: '20261210', saldo: '1120.00' }), '2026-12-10')
  assert.match(r.texto, /conferido com o banco/)
  await rodar(null, '2026-12-10', 'conta', OFX, '--apelido', 'PJ', '--dono', 'empresa')
  const fetch = banco({ [P1]: { saldo: 1122, txs: MOV } })
  assert.equal((await rodar(fetch, '2026-12-14', 'sincronizar')).texto, 'confirmar-conta')
  return fetch
}

test('conta nova sem resposta trava o resumo, e a sincronizacao seguinte continua pedindo', () => comRaiz(async t => {
  const fetch = await arquivoDepoisPluggy(t)
  assert.equal(t.contas()[P1].confirmar, true)
  const r = await t.rodar(null, '2026-12-14', 'resumo', '2026-12')
  assert.equal(r.codigo, 1)
  assert.match(r.texto, /mesma-conta <velha> <nova>/)
  assert.equal((await t.rodar(fetch, '2026-12-14', 'sincronizar')).texto, 'confirmar-conta')
}))

test('mesma-conta: pix da tarde do ultimo dia do arquivo entra pela conta nova, e o mes do corte soma cada dia uma vez so', () => comRaiz(async t => {
  const fetch = await arquivoDepoisPluggy(t)
  assert.equal((await t.rodar(null, '2026-12-14', 'mesma-conta', OFX, P1)).codigo, 0)
  assert.deepEqual([t.contas()[OFX].ate, t.contas()[P1].desde, t.contas()[P1].apelido], ['2026-12-09', '2026-12-10', 'PJ'])
  const dez = (await t.rodar(null, '2026-12-14', 'resumo', '2026-12')).texto
  // a fonte velha nao tem nada de 1 a 9; a nova comeca no dia 10 com o saldo certo e soma 27 e -5
  assert.match(dez, /comecou com R\$ 1\.100,00, entrou R\$ 0,00, saiu R\$ 0,00, terminou com R\$ 1\.100,00/)
  assert.match(dez, /comecou com R\$ 1\.100,00, entrou R\$ 27,00, saiu R\$ 5,00/)
  assert.match(dez, /sem categoria: R\$ 22,00/)
  // o corte sobrevive a proxima busca
  assert.equal((await t.rodar(fetch, '2026-12-15', 'sincronizar')).texto, 'sincronizado')
  assert.equal(t.contas()[P1].desde, '2026-12-10')
}))

test('mesma-conta: mes anterior e mes seguinte saem com uma conta so', () => comRaiz(async t => {
  await arquivoDepoisPluggy(t)
  await t.rodar(null, '2026-12-14', 'mesma-conta', OFX, P1)
  const nov = (await t.rodar(null, '2026-12-14', 'resumo', '2026-11')).texto
  assert.equal(nov.split('comecou com').length - 1, 1, nov)
  assert.match(nov, /entrou R\$ 100,00/)
  await t.rodar(banco({ [P1]: { saldo: 1122, txs: MOV } }), '2027-01-05', 'sincronizar')
  const jan = (await t.rodar(null, '2027-01-05', 'resumo', '2027-01')).texto
  assert.equal(jan.split('comecou com').length - 1, 1, jan)
  const pend = (await t.rodar(null, '2027-01-05', 'pendentes')).texto
  assert.match(pend, /1x, total R\$ 100,00: pix a/, 'novembro conta uma vez, pela fonte velha')
}))

test('banco autorizado de novo com outro identificador de conta passa pela mesma pergunta', () => comRaiz(async t => {
  await t.rodar(banco({ [P1]: { saldo: 1122, txs: MOV } }), '2026-12-14', 'sincronizar')
  const nova = banco({ [P2]: { saldo: 1122, txs: MOV.map(x => ({ ...x, id: `n-${x.id}` })) } })
  assert.equal((await t.rodar(nova, '2026-12-16', 'sincronizar')).texto, 'confirmar-conta')
  await t.rodar(null, '2026-12-16', 'mesma-conta', P1, P2)
  const dez = (await t.rodar(null, '2026-12-16', 'resumo', '2026-12')).texto
  assert.match(dez, /sem categoria: R\$ 22,00/)
}))

test('queda no meio, depois da troca de conta, se conserta na busca seguinte', () => comRaiz(async t => {
  await t.rodar(banco({ [P1]: { saldo: 1122, txs: MOV } }), '2026-12-14', 'sincronizar')
  const nova = banco({ [P2]: { saldo: 1122, txs: MOV.map(x => ({ ...x, id: `n-${x.id}` })) } })
  await t.rodar(nova, '2026-12-16', 'sincronizar')
  await t.rodar(null, '2026-12-16', 'mesma-conta', P1, P2)
  await assert.rejects(sincronizar({ raiz: t.raiz, hoje: '2026-12-17', fetch: nova, agora: new Date(2026, 11, 17), depoisDoCaderno: () => { throw new Error('caiu') } }), /caiu/)
  assert.match((await t.rodar(null, '2026-12-17', 'resumo', '2026-12')).texto, /parou no meio/)
  assert.equal((await t.rodar(nova, '2026-12-17', 'sincronizar')).texto, 'sincronizado')
  assert.equal((await t.rodar(null, '2026-12-17', 'resumo', '2026-12')).codigo, 0)
}))

test('conta-diferente destrava sem corte, e conta que voltou a vir nao vira pergunta', () => comRaiz(async t => {
  await arquivoDepoisPluggy(t)
  assert.equal((await t.rodar(null, '2026-12-14', 'conta-diferente', P1)).codigo, 0)
  assert.deepEqual([t.contas()[P1].confirmar, t.contas()[P1].desde, t.contas()[OFX].ate], [undefined, undefined, undefined])
  assert.equal((await t.rodar(null, '2026-12-14', 'resumo', '2026-12')).codigo, 0)
}))

test('arquivo de conta que ja entra pelo Pluggy Passport: a pessoa confirma e o arquivo fica de fora', () => comRaiz(async t => {
  const fetch = banco({ [P1]: { saldo: 1122, txs: MOV } })
  await t.rodar(fetch, '2026-12-14', 'sincronizar')
  const nov = ofx([['20261105', '100.00', 'Pix a']], { de: '20261101', ate: '20261130', saldo: '1100.00' })
  assert.match((await t.importar(nov, '2026-12-14')).texto, /pode ser uma que ja estava aqui/)
  assert.match((await t.rodar(null, '2026-12-14', 'mesma-conta', P1, OFX)).texto, /segue pelo Pluggy Passport/)
  assert.equal(t.contas()[P1].ate, undefined)
  const r = (await t.rodar(null, '2026-12-14', 'resumo', '2026-11')).texto
  assert.equal(r.split('comecou com').length - 1, 1, r)
  assert.doesNotMatch((await t.rodar(null, '2026-12-14', 'pendentes')).texto, /2x/)
  assert.match((await t.importar(nov, '2026-12-14')).texto, /esta fora do caderno/)
}))

test('mesma-conta com buraco no meio recusa e nao muda nada', () => comRaiz(async t => {
  await t.importar(ofx([], { de: '20250101', ate: '20250131', saldo: '10.00' }), '2026-12-14')
  await t.rodar(banco({ [P1]: { saldo: 1122, txs: MOV } }), '2026-12-14', 'sincronizar')
  const r = await t.rodar(null, '2026-12-14', 'mesma-conta', OFX, P1)
  assert.equal(r.codigo, 1)
  assert.match(r.texto, /ficaria um buraco/)
  assert.equal(t.contas()[OFX].ate, undefined)
}))

test('ofx baixado no meio do mes que declara o mes inteiro so cobre ate o dia em que nasceu', () => comRaiz(async t => {
  const texto = ofx([['20261205', '1.00', 'x']], { de: '20261201', ate: '20261231', saldo: '10.00', servidor: '20261226120000' })
  assert.equal(lerOfx(Buffer.from(texto)).contas[0].ate, '2026-12-26')
  // data de servidor velha ou absurda nao encurta nada
  assert.equal(lerOfx(Buffer.from(texto.replace('20261226120000', '20100101'))).contas[0].ate, '2026-12-31')
  // sem a data do servidor, vale o dia de hoje
  await t.importar(ofx([['20261205', '1.00', 'x']], { de: '20261201', ate: '20261231', saldo: '10.00' }), '2026-12-20')
  assert.equal(lerJson(arquivos(pastaExtrato(t.raiz)).estado, null).contas[OFX].ultimaSincronizacao, '2026-12-20')
}))

test('contraparte: recebedor na saida, pagador na entrada, ausente sem linha', () => comRaiz(async t => {
  const quem = (name, value) => ({ name, documentNumber: { type: 'CPF', value } })
  const pd = { payer: quem('Quem Paga', '111.222.333-44'), receiver: quem('Quem Recebe', '11.222.333/0001-81') }
  const txs = [tx('e', '2026-12-01', 10, { paymentData: pd }), tx('s', '2026-12-02', -10, { paymentData: pd }), tx('n', '2026-12-03', -1, { paymentData: null })]
  await t.rodar(banco({ [P1]: { saldo: 5, txs } }), '2026-12-14', 'sincronizar')
  const m = lerContrapartes(pastaExtrato(t.raiz))
  assert.deepEqual([...m], [[`${P1}|e`, { nome: 'Quem Paga', documento: '11122233344' }], [`${P1}|s`, { nome: 'Quem Recebe', documento: '11222333000181' }]])
  assert.deepEqual(contraparteDaPluggy({ amount: 1, paymentData: { payer: { name: '=CMD()\nx', documentNumber: '1.2' } } }), { nome: "'=CMD() x", documento: '12' })
}))

test('caderno da 5.86 sem os arquivos novos abre igual', () => comRaiz(async t => {
  await t.rodar(banco({ [P1]: { saldo: 1122, txs: MOV } }), '2026-12-14', 'sincronizar')
  assert.ok(!existsSync(arquivos(pastaExtrato(t.raiz)).contrapartes), 'sem paymentData o arquivo nem nasce')
  assert.equal(lerContrapartes(pastaExtrato(t.raiz)).size, 0)
  const r = await t.rodar(null, '2026-12-14', 'resumo', '2026-12')
  assert.equal(r.codigo, 0, r.texto)
  assert.match(r.texto, /comecou com R\$ 1\.100,00, entrou R\$ 27,00, saiu R\$ 5,00, estava com R\$ 1\.122,00/)
}))
