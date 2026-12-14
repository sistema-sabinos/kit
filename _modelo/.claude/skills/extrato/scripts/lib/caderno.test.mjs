// Testes do motor do caderno, com dado montado. Rodar: node --test caderno.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  centavosDoNumero, valorCsv, dataDoLancamento, normalizarTexto, protegerCelula, normalizarPluggy, importar,
  somaDaConta, conferir, aplicarRegras, resumoDoMes, semRegra, lerCaderno, gravarCaderno, lerRegras, gravarRegras, arquivos,
} from './caderno.mjs'

const C1 = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const C2 = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff'
const PER = { de: '2026-11-01', ate: '2026-12-14', importadoEm: '2026-12-14T090000' }

const lanc = (id, data, centavos, extra = {}) => ({ conta: C1, origem: 'pluggy', idOrigem: id, data, centavos, moeda: 'BRL', descricao: `desc ${id}`, status: 'POSTED', ...extra })

function comPasta(fn) {
  const p = mkdtempSync(join(tmpdir(), 'caderno-'))
  try { return fn(p) } finally { rmSync(p, { recursive: true, force: true }) }
}

test('centavos pelo texto do numero, sem float', () => {
  assert.equal(centavosDoNumero(-212.45), -21245)
  assert.equal(centavosDoNumero(0.1), 10)
  assert.equal(centavosDoNumero(0.2), 20)
  assert.equal(centavosDoNumero(0.1) + centavosDoNumero(0.2), 30)
  // multiplicar o float erraria aqui: 1.13 * 100 = 112.99999999999999 e 0.29 * 100 = 28.999999999999996
  assert.equal(centavosDoNumero(1.13), 113)
  assert.equal(centavosDoNumero(-0.29), -29)
  assert.equal(centavosDoNumero(1234), 123400)
  assert.equal(centavosDoNumero(-0.5), -50)
  assert.equal(centavosDoNumero(0), 0)
  for (const ruim of [1.005, 0.000001, 1e21, NaN, Infinity, '10', null]) assert.throws(() => centavosDoNumero(ruim), e => typeof e.palavra === 'string', String(ruim))
})

test('valorCsv poe o sinal fora', () => {
  assert.equal(valorCsv(-150), '-1,50')
  assert.equal(valorCsv(150), '1,50')
  assert.equal(valorCsv(-5), '-0,05')
})

test('data: meia-noite UTC vale o dia escrito; hora de verdade vale o dia de Brasilia', () => {
  assert.equal(dataDoLancamento('2026-12-01T00:00:00.000Z'), '2026-12-01')
  assert.equal(dataDoLancamento('2026-12-01'), '2026-12-01')
  assert.equal(dataDoLancamento('2026-12-02T01:30:00.000Z'), '2026-12-01')
  assert.equal(dataDoLancamento('2026-12-02T14:30:00.000Z'), '2026-12-02')
  assert.throws(() => dataDoLancamento('ontem'), e => e.palavra === 'data-estranha')
})

test('texto sem acento e celula protegida contra formula', () => {
  assert.equal(normalizarTexto('  PIX  Recebido  JOÃO '), 'pix recebido joao')
  assert.equal(protegerCelula('=HYPERLINK("x")'), `'=HYPERLINK("x")`)
  assert.equal(protegerCelula('-PIX'), `'-PIX`)
  assert.equal(protegerCelula('PIX'), 'PIX')
  assert.equal(protegerCelula('a\r\nb'), 'a b')
})

test('normalizarPluggy', () => {
  const l = normalizarPluggy({ id: 't1', date: '2026-12-01T00:00:00.000Z', description: 'PIX', amount: -10.5, status: 'POSTED' }, { id: C1, currencyCode: 'BRL' })
  assert.deepEqual(l, { conta: C1, origem: 'pluggy', idOrigem: 't1', data: '2026-12-01', centavos: -1050, moeda: 'BRL', descricao: 'PIX', status: 'POSTED' })
  assert.throws(() => normalizarPluggy({ date: '2026-12-01', amount: 1 }, { id: C1 }), e => e.palavra === 'lancamento-sem-id')
})

test('importar de novo nao duplica; pendente fica fora e entra quando confirma', () => {
  const r1 = importar([], [lanc('t1', '2026-12-01', -1000), lanc('t2', '2026-12-02', 500, { status: 'PENDING' })], { conta: C1, ...PER })
  assert.equal(r1.novos, 1)
  assert.equal(r1.pendentes, 500)
  const r2 = importar(r1.linhas, [lanc('t1', '2026-12-01', -1000), lanc('t2', '2026-12-02', 500)], { conta: C1, ...PER })
  assert.equal(r2.novos, 1)
  assert.equal(r2.linhas.length, 2)
  const r3 = importar(r2.linhas, [lanc('t1', '2026-12-01', -1000), lanc('t2', '2026-12-02', 500)], { conta: C1, ...PER })
  assert.equal(r3.novas.length, 0)
  assert.equal(somaDaConta(r3.linhas, C1), -500)
})

test('valor mudou na fonte: estorno e lancamento novo, a linha antiga fica', () => {
  const r1 = importar([], [lanc('t1', '2026-12-01', 10000)], { conta: C1, ...PER })
  const r2 = importar(r1.linhas, [lanc('t1', '2026-12-01', 9000)], { conta: C1, ...PER })
  assert.equal(r2.correcoes, 1)
  assert.deepEqual(r2.linhas.map(l => [l.tipo, l.centavos]), [['lancamento', '10000'], ['correcao', '-10000'], ['correcao', '9000']])
  assert.equal(somaDaConta(r2.linhas, C1), 9000)
  // e o portao fecha com o ajuste
  assert.equal(conferir({ saldoInicial: 0, pendentesNaPrimeira: 0 }, somaDaConta(r2.linhas, C1), 9000, 0).status, 'conferido')
  // buscar de novo igual nao mexe
  assert.equal(importar(r2.linhas, [lanc('t1', '2026-12-01', 9000)], { conta: C1, ...PER }).novas.length, 0)
})

test('dia ou descricao mudou na fonte: o lancamento muda de mes e de categoria (achado da comum)', () => {
  const r1 = importar([], [lanc('t1', '2026-11-30', 10000, { descricao: 'TED' })], { conta: C1, de: '2026-10-01', ate: '2026-12-14', importadoEm: 'x' })
  const r2 = importar(r1.linhas, [lanc('t1', '2026-12-01', 10000, { descricao: 'Liberação Mercado Pago' })], { conta: C1, de: '2026-10-01', ate: '2026-12-14', importadoEm: 'y' })
  assert.equal(r2.correcoes, 1)
  assert.equal(somaDaConta(r2.linhas, C1), 10000)
  const regras = [{ texto: 'mercado pago', categoria: 'repasse' }]
  const resumo = mes => resumoDoMes(r2.linhas, {
    contas: { [C1]: { apelido: 'PJ', dono: 'empresa' } },
    estado: { contas: { [C1]: { inicio: '2026-10-01', saldoInicial: 0, ultimaSincronizacao: '2026-12-14', ultimaConferencia: { status: 'conferido' } } } },
    regras, mes,
  })
  assert.equal(resumo('2026-11').porConta[0].entradas, 0)
  assert.deepEqual(resumo('2026-12').categorias, [{ categoria: 'repasse', centavos: 10000 }])
  assert.equal(resumo('2026-12').porConta[0].saldoInicial, 0)
  // descricao com espaco nas pontas, como o leitor de CSV devolve, nao conta como mudanca
  assert.equal(importar(r2.linhas, [lanc('t1', '2026-12-01', 10000, { descricao: '  Liberação Mercado Pago ' })], { conta: C1, ...PER }).novas.length, 0)
})

test('sumiu da fonte dentro do periodo: estorno por ajuste; fora do periodo: fica', () => {
  const r1 = importar([], [lanc('t1', '2026-12-01', 10000), lanc('t0', '2026-10-01', 300)], { conta: C1, de: '2026-09-01', ate: '2026-12-14', importadoEm: 'x' })
  const r2 = importar(r1.linhas, [], { conta: C1, ...PER })
  assert.equal(r2.sumidos, 1)
  assert.equal(somaDaConta(r2.linhas, C1), 300)
  // sumir de novo nao estorna duas vezes
  assert.equal(importar(r2.linhas, [], { conta: C1, ...PER }).sumidos, 0)
})

test('importar recusa lancamento de outra conta e conta repetido da fonte', () => {
  assert.throws(() => importar([], [lanc('t1', '2026-12-01', 1, { conta: C2 })], { conta: C1, ...PER }), e => e.palavra === 'conta-trocada')
  const r = importar([], [lanc('t1', '2026-12-01', 1), lanc('t1', '2026-12-01', 1), lanc('t3', '2026-12-01', 1, { status: 'OUTRO' })], { conta: C1, ...PER })
  assert.equal(r.novos, 1)
  assert.equal(r.repetidosNaFonte, 1)
  assert.equal(r.outroStatus, 1)
})

test('portao: fecha, fecha pelos pendentes, diverge', () => {
  const ancora = { saldoInicial: 100000, pendentesNaPrimeira: 2000 }
  assert.equal(conferir(ancora, -5000, 95000, 0).status, 'conferido')
  // o banco conta o pendente no saldo: a diferenca e a variacao dos pendentes
  assert.equal(conferir(ancora, -5000, 96000, 3000).status, 'conferido-com-pendentes')
  const d = conferir(ancora, -5000, 94999, 0)
  assert.equal(d.status, 'divergente')
  assert.equal(d.diferenca, -1)
})

test('portao: pendente na primeira busca com banco que conta o pendente no saldo (achado da comum)', () => {
  // primeira busca: nada confirmado, debito de R$ 10 pendente, banco mostra R$ 990
  const ancora = { saldoInicial: 99000, pendentesNaPrimeira: -1000 }
  // o debito confirma, o saldo segue R$ 990
  const c = conferir(ancora, -1000, 99000, 0)
  assert.equal(c.status, 'conferido-com-pendentes')
  assert.equal(c.pendenteNoSaldo, true)
  assert.equal(c.saldoInicial, 100000, 'o inicio corrigido tira o pendente da primeira busca')
  // dai em diante confere sempre do mesmo jeito, e o caderno da R$ 990 de verdade
  const segue = { saldoInicial: c.saldoInicial, pendentesNaPrimeira: -1000, pendenteNoSaldo: true }
  assert.equal(conferir(segue, -1000, 99000, 0).status, 'conferido-com-pendentes')
  assert.equal(c.saldoInicial + -1000, 99000)
  assert.equal(conferir(segue, -1000, 98999, 0).status, 'divergente')
  // banco que nao conta o pendente: o mesmo comeco fecha pelo outro lado
  const outro = conferir({ saldoInicial: 100000, pendentesNaPrimeira: -1000 }, -1000, 99000, 0)
  assert.equal(outro.status, 'conferido')
  assert.equal(outro.pendenteNoSaldo, false)
  // pendente igual nas duas buscas: nao da pra saber o jeito do banco, e nada se decide
  assert.equal(conferir({ saldoInicial: 99000, pendentesNaPrimeira: -1000 }, 0, 99000, -1000).pendenteNoSaldo, undefined)
})

test('regras: primeira que casa, sem acento e sem caixa', () => {
  const regras = [{ texto: 'MERCADO PAGO', categoria: 'repasse' }, { texto: 'pix', categoria: 'pix' }]
  assert.equal(aplicarRegras('Liberação Mercado Pago', regras), 'repasse')
  assert.equal(aplicarRegras('PIX ENVIADO', regras), 'pix')
  assert.equal(aplicarRegras('TED', regras), null)
})

function montarResumo(extra = {}) {
  const linhas = importar([], [
    lanc('a', '2026-10-31', 500),
    lanc('b', '2026-11-03', 10000, { descricao: 'Liberação Mercado Pago' }),
    lanc('c', '2026-11-10', -2500, { descricao: 'Boleto fornecedor' }),
    lanc('d', '2026-12-01', -100),
  ], { conta: C1, de: '2026-10-01', ate: '2026-12-14', importadoEm: 'x' }).linhas
  return resumoDoMes(linhas, {
    contas: { [C1]: { apelido: 'Nubank PJ', dono: 'empresa' }, [C2]: { apelido: 'sem dono' } },
    estado: { contas: { [C1]: { inicio: '2026-10-01', saldoInicial: 1000, ultimaSincronizacao: '2026-12-14', ultimaConferencia: { status: 'conferido' } } } },
    regras: [{ texto: 'mercado pago', categoria: 'repasse' }],
    mes: '2026-11',
    ...extra,
  })
}

test('resumo do mes: saldo inicial, entradas, saidas, final e categorias', () => {
  const r = montarResumo()
  assert.equal(r.porConta.length, 1)
  assert.deepEqual(r.porConta[0], { id: C1, apelido: 'Nubank PJ', dono: 'empresa', saldoInicial: 1500, entradas: 10000, saidas: -2500, saldoFinal: 9000, conferencia: 'conferido', ate: null })
  assert.deepEqual(r.categorias, [{ categoria: 'sem categoria', centavos: -2500 }, { categoria: 'repasse', centavos: 10000 }])
  assert.equal(r.semCategoria, 1)
  assert.match(r.avisos.join('|'), /sem dono marcado/)
})

test('resumo recusa conta aberta e mes antes do caderno', () => {
  const aberto = montarResumo({ estado: { contas: { [C1]: { inicio: '2026-10-01', saldoInicial: 0, ultimaConferencia: { status: 'divergente' } } } } })
  assert.deepEqual(aberto, { recusa: 'conta-aberta', conta: 'Nubank PJ' })
  const antes = montarResumo({ mes: '2026-09' })
  assert.equal(antes.recusa, 'antes-do-caderno')
  // mes depois da ultima busca: nada conferido (achado da comum)
  assert.deepEqual(montarResumo({ mes: '2027-01' }), { recusa: 'depois-da-sincronizacao', conta: 'Nubank PJ', ate: '2026-12-14' })
  // mes em andamento: os numeros vao ate a ultima busca
  assert.equal(montarResumo({ mes: '2026-12' }).porConta[0].ate, '2026-12-14')
})

test('resumo com banco que conta o pendente: diz o numero do banco e o pendente (2a volta da comum)', () => {
  const estado = { contas: { [C1]: { inicio: '2026-10-01', saldoInicial: 100000, pendenteNoSaldo: true, ultimaSincronizacao: '2026-12-14', ultimaConferencia: { status: 'conferido-com-pendentes', pendentes: -1000 } } } }
  const r = resumoDoMes([], { contas: { [C1]: { apelido: 'PJ', dono: 'empresa' } }, estado, regras: [], mes: '2026-12' })
  assert.equal(r.porConta[0].saldoFinal, 100000)
  assert.equal(r.porConta[0].pendentesNoBanco, -1000)
  // mes fechado antes da ultima busca: o pendente de hoje nao e dele
  assert.equal(resumoDoMes([], { contas: { [C1]: { apelido: 'PJ', dono: 'empresa' } }, estado, regras: [], mes: '2026-11' }).porConta[0].pendentesNoBanco, undefined)
  assert.throws(() => montarResumo({ mes: '2026-13' }), e => e.palavra === 'mes-estranho')
})

test('semRegra agrupa pela descricao e ignora o que ja tem regra', () => {
  const linhas = importar([], [
    lanc('a', '2026-11-01', -100, { descricao: 'Tarifa' }),
    lanc('b', '2026-11-02', -100, { descricao: 'TARIFA' }),
    lanc('c', '2026-11-03', 5000, { descricao: 'Mercado Pago' }),
  ], { conta: C1, ...PER }).linhas
  assert.deepEqual(semRegra(linhas, [{ texto: 'mercado pago', categoria: 'repasse' }]), [{ descricao: 'tarifa', vezes: 2, centavos: -200 }])
})

test('caderno e regras: grava, le de volta igual e recusa arquivo estragado', () => comPasta(p => {
  const r = importar([], [lanc('t1', '2026-12-01', -1050, { descricao: '=cmd; "x"' })], { conta: C1, ...PER })
  gravarCaderno(p, r.linhas)
  const lido = lerCaderno(p)
  assert.equal(lido.length, 1)
  assert.equal(lido[0].centavos, '-1050')
  assert.equal(lido[0].valor, '-10,50')
  assert.equal(lido[0].descricao, `'=cmd; "x"`)
  gravarRegras(p, [{ texto: 'pix; ted', categoria: 'transferencia' }])
  assert.deepEqual(lerRegras(p), [{ texto: 'pix; ted', categoria: 'transferencia' }])
  writeFileSync(arquivos(p).caderno, readFileSync(arquivos(p).caderno, 'utf8').replace('-1050', 'dez'))
  assert.throws(() => lerCaderno(p), e => e.palavra === 'caderno-estragado')
}))
