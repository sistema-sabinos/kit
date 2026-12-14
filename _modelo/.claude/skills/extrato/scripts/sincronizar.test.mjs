// Testes do sincronizar e dos comandos que so leem dados/extrato/, sem rede: o banco e falso.
// Rodar: node --test sincronizar.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, readFileSync, readdirSync, existsSync, mkdirSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { executar, sincronizar, backupFechado, pastaExtrato, comTrava, processoVivo, destravar } from './extrato.mjs'

const ITEM = '11111111-2222-4333-8444-555555555555'
const CONTA = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const DOLAR = 'cccccccc-dddd-4eee-8fff-000000000000'
const CARTAO = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff'
const ISCA = 'iscaSegredoPluggy7Kq2Zx'
const ENV_OK = `PLUGGY_CLIENT_ID=id-do-app\nPLUGGY_CLIENT_SECRET=${ISCA}\nPLUGGY_ITENS=${ITEM}\n`

const tx = (id, date, amount, status = 'POSTED', description = `PIX FULANO ${id}`) => ({ id, date, amount, status, description, type: amount < 0 ? 'DEBIT' : 'CREDIT' })
const BASE = [tx('t1', '2026-12-01T00:00:00.000Z', -10.5), tx('t2', '2026-12-02T00:00:00.000Z', 100), tx('t3', '2026-12-03T00:00:00.000Z', 0.05, 'PENDING')]

function resposta(status, corpo) {
  return new Response(JSON.stringify(corpo), { status })
}

// banco falso com estado mutavel: saldo e transacoes da conta corrente
function banco(b) {
  const chamadas = []
  const fetch = async (url, init) => {
    const u = new URL(url)
    chamadas.push(u.pathname + u.search)
    if (u.pathname === '/auth') return resposta(200, { apiKey: 'k' })
    assert.equal(init.method, 'GET')
    if (u.pathname === '/accounts') return resposta(200, { page: 1, totalPages: 1, results: [
      { id: CONTA, type: 'BANK', subtype: 'CHECKING_ACCOUNT', taxNumber: '11.222.333/0001-81', balance: b.saldo, currencyCode: 'BRL', name: 'FULANO DE TAL' },
      { id: DOLAR, type: 'BANK', subtype: 'CHECKING_ACCOUNT', taxNumber: '11.222.333/0001-81', balance: 5, currencyCode: 'USD' },
      { id: CARTAO, type: 'CREDIT', subtype: 'CREDIT_CARD', taxNumber: '11.222.333/0001-81', balance: 77, currencyCode: 'BRL' },
    ] })
    if (u.pathname === '/v2/transactions') {
      assert.equal(u.searchParams.get('accountId'), CONTA, 'so a conta corrente em real e buscada')
      assert.equal(u.searchParams.get('dateTo'), null)
      b.dateFrom = u.searchParams.get('dateFrom')
      return resposta(200, { next: null, results: b.txs })
    }
    throw new Error('rota inesperada ' + u.pathname)
  }
  return { fetch, chamadas }
}

function comRaiz(env, fn) {
  const raiz = mkdtempSync(join(tmpdir(), 'extrato-sync-'))
  return Promise.resolve()
    .then(() => { if (env !== null) writeFileSync(join(raiz, '.env'), env) })
    .then(() => fn(raiz))
    .finally(() => rmSync(raiz, { recursive: true, force: true }))
}

// relogio do teste: cada chamada um minuto depois da outra, pra o nome do bruto nunca depender da maquina
let minuto = 0
async function rodar(raiz, fetch, hoje, ...args) {
  const saida = []
  const agora = new Date(2026, 11, 14, 9, minuto++ % 60, 0)
  const codigo = await executar([...args, '--raiz', raiz, '--hoje', hoje], l => saida.push(l), { fetch, agora })
  return { codigo, saida: saida.join('\n') }
}

const git = (raiz, ...args) => spawnSync('git', ['-C', raiz, ...args], { encoding: 'utf8' })
const caderno = raiz => readFileSync(join(pastaExtrato(raiz), 'caderno.csv'), 'utf8')
const estado = raiz => JSON.parse(readFileSync(join(pastaExtrato(raiz), 'estado.json'), 'utf8'))

test('primeira sincronizacao grava caderno, ancora e bruto, e so imprime a palavra', () => comRaiz(ENV_OK, async raiz => {
  const b = { saldo: 1000, txs: BASE }
  const r = await rodar(raiz, banco(b).fetch, '2026-12-14', 'sincronizar')
  assert.equal(r.saida, 'primeira-sincronizacao')
  assert.equal(r.codigo, 0)
  assert.equal(b.dateFrom, '2025-12-14')
  const e = estado(raiz).contas[CONTA]
  // saldo inicial = saldo do banco menos o que entrou no caderno (o pendente fica fora)
  assert.equal(e.saldoInicial, 100000 - (-1050 + 10000))
  assert.equal(e.pendentesNaPrimeira, 5)
  assert.equal(e.inicio, '2025-12-14')
  assert.equal(caderno(raiz).split('\r\n').filter(Boolean).length, 3)
  const contas = JSON.parse(readFileSync(join(pastaExtrato(raiz), 'contas.json'), 'utf8'))
  assert.equal(contas[CONTA].dono, 'empresa')
  assert.equal(contas[DOLAR].fora, 'moeda diferente de real')
  assert.equal(contas[CARTAO], undefined)
  assert.equal(readdirSync(join(pastaExtrato(raiz), 'bruto')).length, 1)
  for (const s of [ISCA, 'FULANO', '1000']) assert.ok(!r.saida.includes(s))
}))

test('segunda sincronizacao: fecha, aceita lancamento novo e correcao, e diverge quando o saldo nao bate', () => comRaiz(ENV_OK, async raiz => {
  const b = { saldo: 1000, txs: BASE }
  const { fetch } = banco(b)
  await rodar(raiz, fetch, '2026-12-14', 'sincronizar')
  // nada mudou: fecha
  assert.equal((await rodar(raiz, fetch, '2026-12-15', 'sincronizar')).saida, 'sincronizado')
  assert.equal(b.dateFrom, '2026-11-14')
  assert.equal(estado(raiz).contas[CONTA].ultimaConferencia.status, 'conferido')
  // lancamento novo e o pendente confirmado, saldo acompanha
  b.txs = [tx('t1', '2026-12-01T00:00:00.000Z', -10.5), tx('t2', '2026-12-02T00:00:00.000Z', 100), tx('t3', '2026-12-03T00:00:00.000Z', 0.05), tx('t4', '2026-12-15T13:00:00.000Z', 50)]
  b.saldo = 1050.05
  assert.equal((await rodar(raiz, fetch, '2026-12-16', 'sincronizar')).saida, 'sincronizado')
  // o banco corrigiu o t1 de -10,50 pra -11,00
  b.txs[0] = tx('t1', '2026-12-01T00:00:00.000Z', -11)
  b.saldo = 1049.55
  assert.equal((await rodar(raiz, fetch, '2026-12-17', 'sincronizar')).saida, 'sincronizado')
  assert.match(caderno(raiz), /correcao;t1;pluggy;2026-12-01;1050;/)
  assert.match(caderno(raiz), /correcao;t1;pluggy;2026-12-01;-1100;/)
  // um centavo sumiu do saldo sem lancamento
  b.saldo = 1049.54
  const d = await rodar(raiz, fetch, '2026-12-18', 'sincronizar')
  assert.equal(d.saida, 'divergente')
  assert.equal(d.codigo, 1)
  const c = await rodar(raiz, null, '2026-12-18', 'conferencia')
  assert.equal(c.codigo, 1)
  assert.match(c.saida, /SALDO NAO BATE/)
  assert.match(c.saida, /diferenca de -R\$ 0,01/)
  const res = await rodar(raiz, null, '2026-12-18', 'resumo', '2026-12')
  assert.equal(res.codigo, 1)
  assert.match(res.saida, /resumo recusado/)
}))

test('bruto de duas sincronizacoes no mesmo segundo nao se sobrescreve', () => comRaiz(ENV_OK, async raiz => {
  const { fetch } = banco({ saldo: 1000, txs: BASE })
  const agora = new Date(2026, 11, 14, 9, 0, 0)
  assert.equal((await sincronizar({ raiz, hoje: '2026-12-14', fetch, agora })).palavra, 'primeira-sincronizacao')
  assert.equal((await sincronizar({ raiz, hoje: '2026-12-14', fetch, agora })).palavra, 'bruto-ja-existe')
}))

test('backup aberto: pasta git sem a linha do .gitignore recusa antes da rede e de gravar', () => comRaiz(ENV_OK, async raiz => {
  assert.equal(git(raiz, 'init', '-q').status, 0)
  const nunca = async () => { throw new Error('nao devia chamar a rede') }
  assert.equal(backupFechado(raiz), false)
  const r = await rodar(raiz, nunca, '2026-12-14', 'sincronizar')
  assert.equal(r.saida, 'backup-aberto')
  assert.equal(r.codigo, 1)
  assert.ok(!existsSync(pastaExtrato(raiz)))
  // com a pasta fora do backup, segue
  writeFileSync(join(raiz, '.gitignore'), '.env\ndados/extrato/\n')
  assert.equal(backupFechado(raiz), true)
  // caderno ja rastreado no git: ignorar nao adianta, recusa de novo
  mkdirSync(pastaExtrato(raiz), { recursive: true })
  writeFileSync(join(pastaExtrato(raiz), 'caderno.csv'), 'x')
  assert.equal(git(raiz, 'add', '-f', 'dados/extrato/caderno.csv').status, 0)
  assert.equal(backupFechado(raiz), false)
}))

test('backup: arquivo de verdade solto por excecao do .gitignore, ou ja rastreado, conta como aberto (revisao final)', () => comRaiz(null, async raiz => {
  assert.equal(git(raiz, 'init', '-q').status, 0)
  git(raiz, 'config', 'user.email', 'teste@exemplo.com')
  git(raiz, 'config', 'user.name', 'teste')
  mkdirSync(join(pastaExtrato(raiz), 'bruto'), { recursive: true })
  // os nomes de amostra ficam ignorados, mas um arquivo real e solto pela excecao
  writeFileSync(join(raiz, '.gitignore'), 'dados/extrato/*\n!dados/extrato/solto.json\n')
  writeFileSync(join(pastaExtrato(raiz), 'solto.json'), '{}')
  assert.equal(backupFechado(raiz), false)
  // com a pasta inteira fora, fecha
  writeFileSync(join(raiz, '.gitignore'), 'dados/extrato/\n')
  assert.equal(backupFechado(raiz), true)
  // um bruto que ja foi pro git (e saiu do disco) segue no historico: aberto
  const bruto = 'dados/extrato/bruto/2026-12-14T090000.000-a.json'
  writeFileSync(join(raiz, bruto), '{}')
  assert.equal(git(raiz, 'add', '-f', bruto).status, 0)
  assert.equal(git(raiz, 'commit', '-q', '-m', 'x').status, 0)
  rmSync(join(raiz, bruto))
  assert.equal(backupFechado(raiz), false)
}))

test('queda entre o caderno e o estado: a marca fica, resumo e conferencia recusam, e a proxima sincronizacao limpa (revisao final)', () => comRaiz(ENV_OK, async raiz => {
  const b = { saldo: 1000, txs: BASE }
  const { fetch } = banco(b)
  await rodar(raiz, fetch, '2026-12-14', 'sincronizar')
  b.txs = [...BASE, tx('t9', '2026-12-14T00:00:00.000Z', 10)]
  const caiu = new Error('processo caiu')
  await assert.rejects(sincronizar({ raiz, hoje: '2026-12-15', fetch, agora: new Date(2026, 11, 15, 9, 0, 0), depoisDoCaderno: () => { throw caiu } }), e => e === caiu)
  assert.ok(estado(raiz).sincronizando, 'a marca ficou no disco')
  for (const cmd of [['resumo', '2026-12'], ['conferencia']]) {
    const r = await rodar(raiz, null, '2026-12-15', ...cmd)
    assert.equal(r.codigo, 1, cmd.join(' '))
    assert.match(r.saida, /parou no meio/, cmd.join(' '))
  }
  // o saldo acompanha o lancamento novo: a proxima sincronizacao fecha e tira a marca
  b.saldo = 1010
  assert.equal((await rodar(raiz, fetch, '2026-12-16', 'sincronizar')).saida, 'sincronizado')
  assert.equal(estado(raiz).sincronizando, undefined)
  assert.equal((await rodar(raiz, null, '2026-12-16', 'conferencia')).codigo, 0)
}))

test('destravar: se outro processo pegou a trava no meio, devolve e desiste (revisao final)', () => comRaiz(null, async raiz => {
  const pasta = pastaExtrato(raiz)
  mkdirSync(pasta, { recursive: true })
  const trava = join(pasta, '.trava')
  writeFileSync(trava, '4242:abandonada')
  // entre julgar abandonada e tirar do lugar, outro processo pega a trava
  const r = destravar(raiz, { vivo: () => false, antesDeTirar: () => writeFileSync(trava, '777:do-outro') })
  assert.equal(r.codigo, 1)
  assert.match(r.linhas[0], /mudou de dono/)
  assert.equal(readFileSync(trava, 'utf8'), '777:do-outro', 'a trava do outro continua no lugar')
  assert.deepEqual(readdirSync(pasta).filter(n => n.startsWith('.trava.solta')), [], 'nada de tumba esquecida')
}))

test('queda e depois uma busca que falha: a marca continua ate todas as contas passarem de novo (2a volta da revisao)', () => comRaiz(ENV_OK, async raiz => {
  const b = { saldo: 1000, txs: BASE }
  const base = banco(b).fetch
  await rodar(raiz, base, '2026-12-14', 'sincronizar')
  b.txs = [...BASE, tx('t9', '2026-12-14T00:00:00.000Z', 10)]
  await assert.rejects(sincronizar({ raiz, hoje: '2026-12-15', fetch: base, agora: new Date(2026, 11, 15, 9, 0, 0), depoisDoCaderno: () => { throw new Error('caiu') } }))
  // a busca seguinte autentica, mas a lista de contas falha
  const foraDoAr = async (url, init) => (new URL(url).pathname === '/accounts' ? new Response('{}', { status: 500 }) : base(url, init))
  assert.equal((await rodar(raiz, foraDoAr, '2026-12-15', 'sincronizar')).saida, 'fora-do-ar')
  assert.ok(estado(raiz).sincronizando, 'a marca continua')
  assert.match((await rodar(raiz, null, '2026-12-15', 'resumo', '2026-12')).saida, /parou no meio/)
  b.saldo = 1010
  assert.equal((await rodar(raiz, base, '2026-12-16', 'sincronizar')).saida, 'sincronizado')
  assert.equal(estado(raiz).sincronizando, undefined)
}))

test('pasta sem git: backup fechado', () => comRaiz(null, async raiz => {
  assert.equal(backupFechado(raiz), true)
}))

test('git que recusa o repositorio (dono diferente) conta como backup aberto (achado da comum)', () => {
  const resposta = (status, stderr) => () => ({ status, stdout: '', stderr })
  assert.equal(backupFechado('x', resposta(128, "fatal: detected dubious ownership in repository at '/srv/projeto'")), false)
  assert.equal(backupFechado('x', resposta(128, 'fatal: not a git repository (or any of the parent directories): .git')), true)
  assert.equal(backupFechado('x', () => ({ error: Object.assign(new Error('x'), { code: 'ENOENT' }) })), true)
  assert.equal(backupFechado('x', () => ({ error: Object.assign(new Error('x'), { code: 'EACCES' }) })), false)
})

test('trava: sincronizacao em andamento barra a segunda e quem grava; trava velha se solta (achado da comum)', () => comRaiz(ENV_OK, async raiz => {
  const { fetch } = banco({ saldo: 1000, txs: BASE })
  mkdirSync(pastaExtrato(raiz), { recursive: true })
  const trava = join(pastaExtrato(raiz), '.trava')
  writeFileSync(trava, '123')
  assert.equal((await rodar(raiz, fetch, '2026-12-14', 'sincronizar')).saida, 'ja-sincronizando')
  assert.ok(!existsSync(join(pastaExtrato(raiz), 'caderno.csv')), 'nada gravado com a trava de outro')
  const r = await rodar(raiz, null, '2026-12-14', 'regra', '--texto', 'pix', '--categoria', 'pix')
  assert.equal(r.codigo, 1)
  assert.match(r.saida, /tente de novo/)
  // a leitura tambem espera a vez (revisao final): no meio da sincronizacao, caderno e estado nao andam juntos
  for (const cmd of [['resumo', '2026-12'], ['conferencia'], ['pendentes'], ['contas']]) {
    assert.match((await rodar(raiz, null, '2026-12-14', ...cmd)).saida, /tente de novo/, cmd.join(' '))
  }
  // trava de 31 minutos atras sem pid legivel: abandonada, mas ninguem rouba sozinho; o destravar tira
  const velho = new Date(Date.now() - 31 * 60 * 1000)
  utimesSync(trava, velho, velho)
  assert.equal((await rodar(raiz, fetch, '2026-12-14', 'sincronizar')).saida, 'trava-abandonada')
  assert.match((await rodar(raiz, null, '2026-12-14', 'resumo', '2026-12')).saida, /rode o comando destravar/)
  assert.equal((await rodar(raiz, null, '2026-12-14', 'destravar')).codigo, 0)
  assert.equal((await rodar(raiz, fetch, '2026-12-14', 'sincronizar')).saida, 'primeira-sincronizacao')
  assert.ok(!existsSync(trava), 'a trava sai no fim')
}))

test('trava com dono: vivo segura mesmo velha, morto vira abandonada sem roubo, e so o dono apaga (comum e revisao final)', () => comRaiz(null, async raiz => {
  const pasta = pastaExtrato(raiz)
  mkdirSync(pasta, { recursive: true })
  const trava = join(pasta, '.trava')
  const velho = new Date(Date.now() - 31 * 60 * 1000)
  // dono vivo (este processo), trava de 31 minutos: ocupada, e nao abandonada
  writeFileSync(trava, `${process.pid}:outra-marca`)
  utimesSync(trava, velho, velho)
  assert.deepEqual(await comTrava(pasta, () => 'rodou'), { ocupado: true, abandonada: false })
  assert.equal(destravar(raiz).codigo, 1, 'o destravar nao tira a trava de dono vivo')
  // dono que morreu (processo que ja saiu), trava recente: abandonada, e continua no lugar
  const morto = spawnSync(process.execPath, ['-e', '0']).pid
  assert.equal(processoVivo(morto), false, 'canario: o processo de teste ja saiu')
  writeFileSync(trava, `${morto}:marca-do-morto`)
  assert.deepEqual(await comTrava(pasta, () => 'rodou'), { ocupado: true, abandonada: true })
  assert.equal(readFileSync(trava, 'utf8'), `${morto}:marca-do-morto`, 'ninguem rouba sozinho')
  assert.equal(destravar(raiz).codigo, 0)
  assert.ok(!existsSync(trava))
  assert.deepEqual(await comTrava(pasta, () => 'rodou'), { valor: 'rodou' })
  // outro pegou a trava no meio: no fim, a dele fica
  const r = await comTrava(pasta, () => { writeFileSync(trava, '999999:a-do-outro'); return 'ok' })
  assert.deepEqual(r, { valor: 'ok' })
  assert.equal(readFileSync(trava, 'utf8'), '999999:a-do-outro')
  // vivo injetado: decide sem depender do sistema
  writeFileSync(trava, '4242:x')
  assert.deepEqual(await comTrava(pasta, () => 'rodou', { vivo: () => true }), { ocupado: true, abandonada: false })
  assert.deepEqual(await comTrava(pasta, () => 'rodou', { vivo: () => false }), { ocupado: true, abandonada: true })
  assert.equal(destravar(raiz, { vivo: () => false }).codigo, 0)
  assert.equal(destravar(raiz).linhas[0], 'nada travado')
}))

test('comandos de leitura funcionam sem conseguir abrir o .env', () => comRaiz(ENV_OK, async raiz => {
  const { fetch } = banco({ saldo: 1000, txs: BASE })
  await rodar(raiz, fetch, '2026-12-14', 'sincronizar')
  rmSync(join(raiz, '.env'))
  mkdirSync(join(raiz, '.env', ISCA), { recursive: true })
  for (const cmd of [['conferencia'], ['contas'], ['pendentes'], ['ver-sonda']]) {
    const r = await rodar(raiz, null, '2026-12-14', ...cmd)
    assert.ok(!r.saida.includes('erro-inesperado'), cmd.join(' '))
    assert.ok(!r.saida.includes(ISCA), cmd.join(' '))
  }
  assert.match((await rodar(raiz, null, '2026-12-14', 'conferencia')).saida, /ainda nao conferido/)
}))

test('contas, conta, regra, pendentes e resumo', () => comRaiz(ENV_OK, async raiz => {
  const b = { saldo: 1000, txs: BASE }
  const { fetch } = banco(b)
  await rodar(raiz, fetch, '2025-12-20', 'sincronizar')
  await rodar(raiz, fetch, '2026-12-14', 'sincronizar')
  const lista = await rodar(raiz, null, '2026-12-14', 'contas')
  assert.match(lista.saida, new RegExp(CONTA))
  assert.equal((await rodar(raiz, null, '2026-12-14', 'conta', CONTA, '--apelido', 'Nubank PJ', '--dono', 'empresa')).codigo, 0)
  assert.equal((await rodar(raiz, null, '2026-12-14', 'conta', CONTA, '--dono', 'socio')).codigo, 2)
  assert.equal((await rodar(raiz, null, '2026-12-14', 'conta', 'nao-existe', '--dono', 'empresa')).codigo, 1)
  const p1 = await rodar(raiz, null, '2026-12-14', 'pendentes', '2026-12')
  assert.match(p1.saida, /2 descricao/)
  assert.equal((await rodar(raiz, null, '2026-12-14', 'regra', '--texto', 'fulano t2', '--categoria', 'venda')).codigo, 0)
  assert.equal((await rodar(raiz, null, '2026-12-14', 'regra', '--texto', 'FULANO T2', '--categoria', 'outra')).codigo, 1)
  assert.equal((await rodar(raiz, null, '2026-12-14', 'regra', '--texto', '', '--categoria', 'x')).codigo, 2)
  const res = await rodar(raiz, null, '2026-12-14', 'resumo', '2026-12')
  assert.equal(res.codigo, 0)
  assert.match(res.saida, /Nubank PJ \(empresa\): comecou com R\$ 910,50, entrou R\$ 100,00, saiu R\$ 10,50, estava com R\$ 1\.000,00 na ultima busca, em 2026-12-14 \(mes em andamento\); saldo conferido com o banco/)
  // novembro fechado: termina
  assert.match((await rodar(raiz, null, '2026-12-14', 'resumo', '2026-11')).saida, /terminou com R\$ 910,50/)
  // janeiro ainda nao sincronizado: recusa
  assert.match((await rodar(raiz, null, '2026-12-14', 'resumo', '2027-01')).saida, /sincronizada pela ultima vez em 2026-12-14/)
  assert.match(res.saida, /venda: R\$ 100,00/)
  assert.match(res.saida, /sem categoria: -R\$ 10,50/)
  assert.match(res.saida, /gerado por: node \.claude\/skills\/extrato\/scripts\/extrato\.mjs resumo 2026-12/)
  assert.match(res.saida, /fora do caderno: moeda diferente de real/)
  // o caderno comeca em 2024-12-20: dezembro de 2024 e antes dele
  assert.match((await rodar(raiz, null, '2026-12-14', 'resumo', '2024-12')).saida, /comeca em 2024-12-20/)
  assert.equal((await rodar(raiz, null, '2026-12-14', 'resumo', '12/2026')).codigo, 2)
}))
