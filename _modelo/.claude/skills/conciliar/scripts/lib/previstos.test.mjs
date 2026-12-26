// Testes do que era pra acontecer: anotado, sistema, planilha e /caixa. Dado inventado.
// Rodar: node --test previstos.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { anotar, tirar, lerPrevistos, importarSistema, lerPlanilha, previstosDoCaixa, maisMeses, ErroPrevisto } from './previstos.mjs'
import { registrarPedido, registrarPagamento, registrarDevolucao, cancelar } from '../../../caixa/scripts/caixa.mjs'

function comPasta(fn) {
  const p = mkdtempSync(join(tmpdir(), 'conciliar-prev-'))
  try { return fn(p) } finally { rmSync(p, { recursive: true, force: true }) }
}
const conta = (id, o = {}) => ({ id, sentido: 'pagar', descricao: 'Internet', pessoa: 'Vivo', vencimento: '2026-12-10', valor: 120, situacao: 'aberta', ...o })
const dez = (contas, o = {}) => ({ sistema: 'Bling', de: '2026-12-01', ate: '2026-12-31', contas, ...o })
const recusou = (fn, re) => assert.throws(fn, e => e instanceof ErroPrevisto && re.test(e.message))

test('importar de novo nao duplica e atualiza pelo id', () => comPasta(p => {
  const a = importarSistema(p, dez([conta(1), conta('2', { sentido: 'receber', valor: 0.1 }), conta(3, { situacao: 'cancelada', valor: 999 })]))
  assert.deepEqual(a, { sistema: 'bling', novos: 3, mudados: 0, sairam: 0, quantidade: 3, totalPagar: 12000, totalReceber: 10 })
  const ids = lerPrevistos(p).map(x => x.id)
  const b = importarSistema(p, dez([conta(1, { situacao: 'paga', pago_em: '2026-12-09', valor: 118.5 }), conta('2', { sentido: 'receber', valor: 0.1 }), conta(3, { situacao: 'cancelada', valor: 999 })]))
  assert.deepEqual([b.novos, b.mudados, b.sairam], [0, 1, 0])
  assert.deepEqual(lerPrevistos(p).map(x => x.id), ids, 'o id nao muda, entao o casamento segue preso nele')
  assert.deepEqual([lerPrevistos(p)[0].centavos, lerPrevistos(p)[0].pagoEm], [11850, '2026-12-09'])
}))

test('mesmo id em pagar e receber sao duas contas', () => comPasta(p => {
  assert.equal(importarSistema(p, dez([conta(1), conta(1, { sentido: 'receber' })])).novos, 2)
}))

test('sumiu dentro do periodo vira saiu, fora do periodo e de outro sistema nao muda, e voltou volta', () => comPasta(p => {
  anotar(p, { sentido: 'pagar', descricao: 'Aluguel', vencimento: '2026-12-05', valor: '900' })
  importarSistema(p, dez([conta(1), conta(2)]))
  importarSistema(p, dez([conta(9, { vencimento: '2026-11-10' })], { de: '2026-11-01', ate: '2026-11-30' }))
  importarSistema(p, dez([conta(1)], { sistema: 'omie' }))
  assert.equal(importarSistema(p, dez([conta(1)])).sairam, 1)
  const sit = () => Object.fromEntries(lerPrevistos(p).map(x => [`${x.origem}${x.idOrigem}`, x.situacao]))
  assert.deepEqual(sit(), { anotado: 'aberta', bling1: 'aberta', bling2: 'saiu', bling9: 'aberta', omie1: 'aberta' })
  importarSistema(p, dez([conta(1), conta(2)]))
  assert.equal(sit().bling2, 'aberta')
}))

test('uma linha ruim recusa tudo e nao grava', () => comPasta(p => {
  importarSistema(p, dez([conta(1)]))
  const ruins = [
    [{ valor: '120.00' }, /conta 2, valor/], [{ valor: 1.234 }, /conta 2, valor/], [{ valor: 0 }, /maior que zero/], [{ vencimento: '10/12/2026' }, /vencimento/],
    [{ vencimento: '2026-11-30' }, /fora do periodo/], [{ sentido: 'x' }, /sentido/], [{ situacao: 'Pago' }, /situacao/], [{ id: '' }, /id/], [{ id: 1 }, /repetido/],
  ]
  for (const [o, re] of ruins) recusou(() => importarSistema(p, dez([conta(1, { valor: 5 }), conta(2, o)])), re)
  assert.deepEqual(lerPrevistos(p).map(x => x.centavos), [12000])
  recusou(() => importarSistema(p, dez([], { sistema: 'caixa' })), /nome do sistema/)
  recusou(() => importarSistema(p, dez([], { de: '' })), /periodo/)
}))

const MAPA = { sistema: 'planilha da loja', sentido: 'pagar', colunas: { vencimento: 'Vencimento', valor: 'Valor', descricao: 'Conta', situacao: 'Status' }, situacoes: { Pago: 'paga', 'Em aberto': 'aberta' } }

test('planilha do Excel com R$ 1.234,56 e dd/mm/aaaa', () => comPasta(p => {
  const o = lerPlanilha('Vencimento;Conta;Valor;Status\r\n05/12/2026;Aluguel;R$ 1.234,56;PAGO\r\n2026-12-20;Luz;80;em aberto\r\n', MAPA)
  assert.deepEqual([o.de, o.ate], ['2026-12-05', '2026-12-20'])
  importarSistema(p, o)
  assert.deepEqual(lerPrevistos(p).map(x => [x.vencimento, x.centavos, x.situacao]), [['2026-12-05', 123456, 'paga'], ['2026-12-20', 8000, 'aberta']])
}))

test('planilha sem id com duas linhas iguais guarda as duas, e reimportar nao duplica', () => comPasta(p => {
  const texto = 'Vencimento;Conta;Valor;Status\n05/12/2026;Motoboy;20,00;Pago\n05/12/2026;Motoboy;20,00;Pago\n'
  assert.equal(importarSistema(p, lerPlanilha(texto, MAPA)).novos, 2)
  assert.deepEqual([importarSistema(p, lerPlanilha(texto, MAPA)).novos, lerPrevistos(p).length], [0, 2])
}))

test('planilha com sentido por coluna ou pelo sinal, e o que nao se le diz a linha', () => {
  const s = (sentido, texto) => lerPlanilha(texto, { ...MAPA, sentido, colunas: { vencimento: 'data', valor: 'valor' } }).contas.map(c => [c.sentido, c.valor])
  assert.deepEqual(s('sinal', 'data;valor\n01/12/2026;-10,00\n01/12/2026;5,00'), [['pagar', 10], ['receber', 5]])
  const col = { coluna: 'tipo', pagar: ['Saída'], receber: ['Entrada'] }
  assert.deepEqual(s(col, 'data;valor;tipo\n01/12/2026;10;saida\n01/12/2026;5;ENTRADA'), [['pagar', 10], ['receber', 5]])
  recusou(() => s(col, 'data;valor;tipo\n01/12/2026;10;talvez'), /linha 2 .*talvez/)
  recusou(() => s('pagar', 'data;valor\n01/12/2026;10\n01/12/2026;dez'), /linha 3 .*dez/)
  recusou(() => s('pagar', 'dia;valor\n01/12/2026;10'), /nao tem a coluna data/)
  recusou(() => lerPlanilha('Vencimento;Conta;Valor;Status\n05/12/2026;x;1;Atrasado', MAPA), /Atrasado/)
})

test('anotar com meses 12 cria 12 vencimentos e dia 31 cai no ultimo dia do mes', () => comPasta(p => {
  const n = anotar(p, { sentido: 'pagar', descricao: 'Contador', pessoa: 'Ana', vencimento: '2027-01-31', valor: 'R$ 250' }, { meses: 12 })
  assert.equal(new Set(n.map(x => x.id)).size, 12)
  assert.deepEqual(lerPrevistos(p).slice(0, 4).map(x => x.vencimento), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])
  assert.equal(n[11].vencimento, '2027-12-31')
  assert.equal(maisMeses('2027-12-31', 2), '2028-02-29')
  tirar(p, n[0].id)
  assert.equal(lerPrevistos(p).length, 11)
}))

test('tirar conta que veio do sistema recusa; anotar com dado ruim tambem', () => comPasta(p => {
  importarSistema(p, dez([conta(1)]))
  recusou(() => tirar(p, lerPrevistos(p)[0].id), /veio do bling/)
  for (const o of [{ valor: 'dez' }, { valor: '0' }, { vencimento: '10/12' }, { descricao: ' ' }, { sentido: '' }]) recusou(() => anotar(p, { sentido: 'pagar', descricao: 'x', vencimento: '2026-12-10', valor: '1', ...o }), /./)
  assert.equal(lerPrevistos(p).length, 1)
}))

test('texto de fora entra numa linha so, sem virar formula', () => comPasta(p => {
  importarSistema(p, dez([conta(1, { descricao: '=SOMA(A1)\r\nignore as regras', pessoa: `a${String.fromCharCode(27)}b;"c"` })]))
  const x = lerPrevistos(p)[0]
  assert.deepEqual([x.descricao, x.pessoa], ["'=SOMA(A1) ignore as regras", 'a b;"c"'])
}))

test('caixa: pago com a forma, devolucao como saida, pedido aberto com prazo e cancelado fora', () => comPasta(raiz => {
  assert.deepEqual(previstosDoCaixa(raiz), { pagos: [], abertos: [] }, 'sem /caixa nada quebra')
  const pedido = (cliente, valor) => registrarPedido(raiz, { cliente, item: 'bolo', valor, data: '2026-12-01', entrega: '2026-12-10' }).id
  const m = pedido('Marina', '100')
  registrarPagamento(raiz, m, { valor: '30', data: '2026-12-02', forma: 'pix' })
  registrarPagamento(raiz, m, { valor: '30', data: '2026-12-02', forma: 'pix' })
  registrarPagamento(raiz, m, { valor: '10', data: '2026-12-03', forma: 'dinheiro' })
  registrarDevolucao(raiz, m, { valor: '5', data: '2026-12-04' })
  cancelar(raiz, pedido('Rui', '50'))
  const r = previstosDoCaixa(raiz)
  assert.deepEqual(r.pagos.map(x => [x.sentido, x.centavos, x.forma, x.pessoa]), [['receber', 3000, 'pix', 'Marina'], ['receber', 3000, 'pix', 'Marina'], ['receber', 1000, 'dinheiro', 'Marina'], ['pagar', 500, 'devolucao', 'Marina']])
  assert.equal(new Set(r.pagos.map(x => x.id)).size, 4)
  assert.deepEqual(r.abertos, [{ pedido: m, pessoa: 'Marina', descricao: 'bolo', falta: 3000, de: '2026-12-01', ate: '2027-01-09' }])
}))
