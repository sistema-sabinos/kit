// Testes do motor da conciliacao, um por regra. Dado inventado. Rodar: node --test motor.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { conciliar, totaisDoMes, quem, chaveDesfeito, ESTADOS } from './motor.mjs'

const L = (chave, centavos, data = '2026-12-10', o = {}) => ({ chave, conta: 'A', grupo: o.conta || 'A', data, centavos, descricao: `Pix ${chave}`, nome: '', documento: '', categoria: null, ...o })
const P = (id, centavos, o = {}) => ({ id, sentido: 'pagar', descricao: '', pessoa: '', documento: '', vencimento: '2026-12-10', pagoEm: '', centavos, situacao: 'aberta', forma: '', ...o })
const R = (id, centavos, o = {}) => P(id, centavos, { sentido: 'receber', ...o })
const roda = (lancamentos, previstos = [], o = {}) => conciliar({ lancamentos, previstos, ...o })
const estados = r => Object.fromEntries(r.itens.map(i => [i.chave, i.estado]))
const tipos = (r, chave) => r.itens.find(i => i.chave === chave).pergunta.candidatos.map(c => c.tipo)
const casou = (l, p, o = {}) => ({ chave: l.chave, grupo: l.grupo, data: l.data, centavos: l.centavos, descricao: l.descricao, previsto: p.id, parte: Math.abs(l.centavos), fechou: false, por: 'pessoa', ...o })

test('exato e unico dos dois lados casa sozinho', () => {
  const r = roda([L('x', -12000)], [P('p', 12000)])
  assert.deepEqual(estados(r), { x: 'casado' })
  assert.deepEqual(r.novos.map(n => [n.chave, n.previsto, n.parte, n.por]), [['x', 'p', 12000, 'sozinho']])
  assert.equal(r.faltando.get('p'), 0)
})

test('sentido trocado e um centavo de diferenca nao casam', () => {
  assert.equal(roda([L('x', 12000)], [P('p', 12000)]).novos.length, 0)
  assert.equal(roda([L('x', -12001)], [P('p', 12000)]).novos.length, 0)
})

test('janela: 10 dias do vencimento, 3 da data de pagamento', () => {
  const n = (data, o) => roda([L('x', -500, data)], [P('p', 500, o)]).novos.length
  assert.deepEqual([n('2026-12-20'), n('2026-12-21'), n('2026-11-30'), n('2026-11-29')], [1, 0, 1, 0])
  const pago = { pagoEm: '2026-12-10', vencimento: '2026-12-01' }
  assert.deepEqual([n('2026-12-13', pago), n('2026-12-14', pago), n('2026-12-07', pago), n('2026-12-06', pago)], [1, 0, 1, 0])
})

test('dois pix iguais e um previsto viram pergunta', () => {
  const r = roda([L('x', -5000), L('y', -5000)], [P('p', 5000)])
  assert.deepEqual(estados(r), { x: 'sem-resposta', y: 'sem-resposta' })
  assert.deepEqual(tipos(r, 'x'), ['exato'])
})

test('um pix e dois previstos iguais viram pergunta, e o nome desempata', () => {
  const ps = [R('m', 50000, { pessoa: 'Marina Souza' }), R('r', 50000, { pessoa: 'Rui Lima' })]
  assert.equal(roda([L('x', 50000)], ps).novos.length, 0)
  assert.equal(roda([L('x', 50000, '2026-12-10', { nome: 'MARINA DE SOUZA' })], ps).novos[0].previsto, 'm')
  const dois = roda([L('x', 50000, '2026-12-10', { nome: 'Marina Souza' }), L('y', 50000, '2026-12-10', { nome: 'Rui Lima' })], ps)
  assert.deepEqual(dois.novos.map(n => n.chave + n.previsto), ['xm', 'yr'])
})

test('pix do Rui nao casa com a conta da Marina, e vira pergunta', () => {
  const r = roda([L('x', 50000, '2026-12-10', { nome: 'Rui Lima' })], [R('m', 50000, { pessoa: 'Marina' })])
  assert.deepEqual(estados(r), { x: 'sem-resposta' })
  assert.equal(r.itens[0].pergunta.candidatos[0].quem, 'contradiz')
})

test('documento diferente contradiz e igual bate, na frente do nome', () => {
  const l = { documento: '111', nome: 'Marina Souza', descricao: '' }
  assert.equal(quem(l, 'Marina Souza', '222'), 'contradiz')
  assert.equal(quem(l, 'Outro Nome', '111'), 'bate')
  assert.equal(quem({ nome: '', documento: '', descricao: 'PIX RECEBIDO MARINA SOUZA' }, 'Marina Souza', ''), 'bate')
  assert.equal(quem({ nome: '', documento: '', descricao: 'PIX RECEBIDO RUI' }, 'Marina Souza', ''), 'nada', 'descricao sozinha nunca contradiz')
  assert.equal(quem({ nome: 'Vivo SA', documento: '', descricao: '' }, 'Internet', '', 'conta da vivo'), 'nada')
})

test('regra internet e conta de 120 com 123,40 viram pergunta; sem palavra em comum a regra vale', () => {
  const l = L('x', -12340, '2026-12-11', { categoria: 'internet' })
  const r = roda([l], [P('p', 12000, { descricao: 'Internet' })])
  assert.deepEqual([estados(r).x, tipos(r, 'x')], ['sem-resposta', ['parecido']])
  assert.equal(estados(roda([l], [P('p', 12000, { descricao: 'Aluguel' })])).x, 'regra')
})

test('categoria nao disputa com exato, e o casado leva a categoria', () => {
  const r = roda([L('x', -12000, '2026-12-10', { categoria: 'internet' })], [P('p', 12000)])
  assert.deepEqual([r.itens[0].estado, r.itens[0].categoria], ['casado', 'internet'])
})

test('parecido vai ate 20% e nao casa sozinho', () => {
  const t = c => { const i = roda([L('x', c)], [P('p', 10000)]).itens[0]; return [i.estado, i.pergunta.tipo] }
  assert.deepEqual(t(-12000), ['sem-resposta', 'qual'])
  assert.deepEqual(t(-8000), ['sem-resposta', 'qual'])
  assert.deepEqual(t(-12001), ['sem-resposta', 'o-que-foi'])
})

test('transferencia: par unico entre contas da casa se resolve sozinho', () => {
  const r = roda([L('x', -50000), L('y', 50000, '2026-12-12', { conta: 'B' })])
  assert.deepEqual(estados(r), { x: 'transferencia', y: 'transferencia' })
  assert.equal(r.itens[0].par, 'y')
  assert.equal(estados(roda([L('x', -50000), L('y', 50000, '2026-12-13', { conta: 'B' })])).x, 'sem-resposta', 'tres dias ja nao')
  assert.equal(estados(roda([L('x', -50000), L('y', 50000)])).x, 'sem-resposta', 'na mesma conta nao e transferencia')
})

test('cliente e fornecedor de 500 em contas diferentes viram pergunta', () => {
  const r = roda([L('x', -50000), L('y', 50000, '2026-12-10', { conta: 'B' })], [P('f', 50000), R('c', 50000)])
  assert.deepEqual(estados(r), { x: 'sem-resposta', y: 'sem-resposta' })
  assert.deepEqual(tipos(r, 'x'), ['exato', 'transferencia'])
  // so um lado tem outra explicacao: os dois perguntam
  assert.deepEqual(estados(roda([L('x', -50000), L('y', 50000, '2026-12-10', { conta: 'B' })], [P('f', 50000)])), { x: 'sem-resposta', y: 'sem-resposta' })
})

test('pedido do caixa: valor que falta ou nome que cabe pergunta, nunca casa; outro nome e fora do prazo nao', () => {
  const abertos = [{ pedido: 'k', pessoa: 'Marina', descricao: 'bolo', falta: 10000, de: '2026-12-01', ate: '2026-12-31' }]
  const t = (c, o, data) => { const i = roda([L('x', c, data, o)], [], { abertos }).itens[0]; return i.pergunta.candidatos.map(x => x.pedido) }
  assert.deepEqual(t(10000), ['k'])
  assert.deepEqual(t(3000), [])
  assert.deepEqual(t(3000, { nome: 'Marina Souza' }), ['k'])
  assert.deepEqual(t(10000, { nome: 'Rui Lima' }), [])
  assert.deepEqual(t(10000, {}, '2027-01-01'), [])
  assert.deepEqual(t(-10000), [])
})

test('pedido aberto de mesmo valor disputa com conta exata', () => {
  const abertos = [{ pedido: 'k', pessoa: '', descricao: '', falta: 10000, de: '2026-12-01', ate: '2026-12-31' }]
  assert.deepEqual(tipos(roda([L('x', 10000)], [R('p', 10000)], { abertos }), 'x'), ['exato', 'pedido'])
})

test('parte so vira pergunta quando o nome bate', () => {
  const ps = [P('p', 10000, { pessoa: 'Ana Reis' })]
  assert.deepEqual(tipos(roda([L('x', -5000, '2026-12-10', { nome: 'Ana Reis' })], ps), 'x'), ['parte'])
  assert.deepEqual(tipos(roda([L('x', -5000)], ps), 'x'), [])
})

test('conta exata sem nome disputa com a parte ou o parecido de quem pagou', () => {
  const ana = { nome: 'Ana Reis' }
  const t = valor => roda([L('x', -10000, '2026-12-10', ana)], [P('p', 10000), P('q', valor, { pessoa: 'Ana Reis' })])
  assert.deepEqual([t(20000).novos.length, tipos(t(20000), 'x')], [0, ['exato', 'parte']])
  assert.deepEqual([t(11000).novos.length, tipos(t(11000), 'x')], [0, ['exato', 'parecido']])
  // com o nome na exata, ela ganha
  assert.equal(roda([L('x', -10000, '2026-12-10', ana)], [P('p', 10000, { pessoa: 'Ana Reis' }), P('q', 20000, { pessoa: 'Ana Reis' })]).novos[0].previsto, 'p')
})

test('soma: um lancamento fecha 2 ou 3 previstos, e 2 ou 3 lancamentos fecham um', () => {
  const a = roda([L('x', -6000)], [P('p', 1000), P('q', 2000), P('s', 3000)])
  assert.deepEqual(a.itens[0].pergunta.candidatos, [{ tipo: 'soma', previstos: ['p', 'q', 's'], chaves: ['x'] }])
  const b = roda([L('x', -2000), L('y', -4000)], [P('p', 6000)])
  assert.deepEqual(b.itens.map(i => i.pergunta.candidatos.at(-1).chaves), [['x', 'y'], ['x', 'y']])
  assert.equal(b.novos.length, 0)
  const muitos = Array.from({ length: 13 }, (_, i) => P(`p${i}`, 100 + i))
  assert.equal(roda([L('x', -60000)], muitos).somasDemais, 1, 'opcao demais nao vira chute')
})

test('dinheiro, cartao, cancelada e saiu nunca casam', () => {
  for (const o of [{ forma: 'dinheiro' }, { forma: 'cartao' }, { situacao: 'cancelada' }, { situacao: 'saiu' }]) assert.equal(roda([L('x', -100)], [P('p', 100, o)]).itens[0].pergunta.candidatos.length, 0, JSON.stringify(o))
})

test('parte paga deixa aberto o que falta, e a segunda parte casa pelo que falta', () => {
  const x = L('x', -4000, '2026-12-08')
  const p = P('p', 10000)
  const r = roda([x], [p], { casamentos: [casou(x, p)] })
  assert.equal(r.faltando.get('p'), 6000)
  assert.equal(roda([x, L('y', -6000)], [p], { casamentos: [casou(x, p)] }).novos[0].chave, 'y')
  assert.equal(roda([x], [p], { casamentos: [casou(x, p, { fechou: true })] }).faltando.get('p'), 0)
})

test('par desfeito nunca volta a casar sozinho, nem com o identificador trocado', () => {
  const x = L('x', -100)
  const desfeitos = new Set([chaveDesfeito(x, 'p')])
  assert.equal(roda([x], [P('p', 100)], { desfeitos }).novos.length, 0)
  assert.equal(roda([{ ...x, chave: 'novo' }], [P('p', 100)], { desfeitos }).novos.length, 0)
})

test('explicado pela pessoa fica explicado e nao serve de candidato', () => {
  const x = L('x', -100)
  const r = roda([x, L('y', 100, '2026-12-10', { conta: 'B' })], [P('p', 100)], { explicacoes: [{ ...casou(x, { id: '' }), previsto: undefined, texto: 'almoco' }] })
  assert.deepEqual(estados(r), { x: 'explicado', y: 'sem-resposta' })
  assert.deepEqual(tipos(r, 'y'), [])
})

test('reconexao com id novo religa pelo conteudo; dois iguais e valor mudado reabrem', () => {
  const p = P('p', 100)
  const velho = L('v', -100, '2026-12-10', { descricao: 'Pix Ana' })
  const c = [casou(velho, p)]
  const novo = { ...velho, chave: 'n' }
  const r = roda([novo], [p], { casamentos: c })
  assert.deepEqual([r.religados, estados(r), r.reabertos.length], [[{ de: 'v', para: 'n' }], { n: 'casado' }, 0])
  assert.equal(roda([{ ...novo, descricao: 'PIX ENVIADO ANA' }], [p], { casamentos: c }).religados.length, 1, 'outra fonte escreve diferente, e so ha um')
  const dois = roda([novo, { ...novo, chave: 'm' }], [p], { casamentos: c })
  assert.deepEqual([dois.religados.length, dois.reabertos.length], [0, 1])
  const mudou = roda([{ ...velho, centavos: -200 }], [p], { casamentos: c })
  assert.deepEqual([mudou.reabertos.length, estados(mudou).v], [1, 'sem-resposta'])
  assert.equal(mudou.faltando.get('p'), 100)
})

test('conta tirada da lista solta o casamento', () => {
  const x = L('x', -100)
  const r = roda([x], [], { casamentos: [casou(x, { id: 'sumiu' })] })
  assert.deepEqual([r.reabertos.length, estados(r).x], [1, 'sem-resposta'])
})

function sorteio(semente) {
  let s = semente
  return n => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * n) }
}
function ano(nl, np) {
  const r = sorteio(7)
  const dia = () => `2026-${String(1 + r(12)).padStart(2, '0')}-${String(1 + r(28)).padStart(2, '0')}`
  const ls = Array.from({ length: nl }, (_, i) => L(`l${i}`, (r(2) ? 1 : -1) * (100 + r(20000)), dia(), { conta: r(2) ? 'A' : 'B', categoria: r(3) ? null : 'tarifa', nome: r(2) ? 'Ana Reis' : '' }))
  // metade tem par de verdade no banco, metade e solta
  const ps = Array.from({ length: np }, (_, i) => {
    const l = ls[i * 2]
    if (i % 2) return (l.centavos > 0 ? R : P)(`p${i}`, Math.abs(l.centavos), { vencimento: l.data })
    return (i % 3 ? P : R)(`p${i}`, 100 + r(20000), { vencimento: dia(), pessoa: r(2) ? 'Ana Reis' : 'Rui Lima' })
  })
  return { ls, ps }
}

test('resultado nao muda com a entrada embaralhada, e cada previsto casa uma vez so', () => {
  const { ls, ps } = ano(400, 120)
  const a = roda(ls, ps)
  const b = roda([...ls].reverse(), [...ps].reverse())
  assert.deepEqual(a.itens, b.itens)
  assert.ok(a.novos.length > 3, `canario: casou ${a.novos.length}`)
  assert.equal(new Set(a.novos.map(n => n.previsto)).size, a.novos.length)
  assert.equal(new Set(a.itens.map(i => i.estado)).size >= 3, true)
})

test('soma dos estados fecha com o mes', () => {
  const { ls, ps } = ano(400, 120)
  const r = roda(ls, ps)
  const t = totaisDoMes(r.itens, '2026-05')
  const doMes = ls.filter(l => l.data.startsWith('2026-05'))
  assert.ok(doMes.length > 10, 'canario')
  assert.equal(t.entradas + t.saidas, doMes.reduce((s, l) => s + l.centavos, 0))
  assert.equal(ESTADOS.reduce((s, e) => s + t.porEstado[e].centavos, 0), t.entradas + t.saidas)
  assert.equal(ESTADOS.reduce((s, e) => s + t.porEstado[e].quantos, 0), doMes.length)
})

test('um ano com 5.000 lancamentos e 500 previstos roda em menos de 5 segundos', () => {
  const { ls, ps } = ano(5000, 500)
  const t = process.hrtime.bigint()
  roda(ls, ps)
  const ms = Number(process.hrtime.bigint() - t) / 1e6
  assert.ok(ms < 5000, `${ms} ms`)
})
