// Testes do anular (5.114): pagamento anotado errado sai e a divida reabre. Rodar: node --test anular.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { executar, carregar } from './caixa.mjs'

function comRaiz(fn) {
  const raiz = mkdtempSync(join(tmpdir(), 'caixa-anular-'))
  try { return fn(raiz) } finally { rmSync(raiz, { recursive: true, force: true }) }
}

function rodar(raiz, ...args) {
  const saida = []
  executar([...args, '--raiz', raiz], l => saida.push(l))
  return saida.join('\n')
}

const DIA = ['--data', '2026-12-10']
const pagos = raiz => carregar(raiz).pagamentos.map(p => p.centavos)
function pedido(raiz) {
  const m = /pedido (\S+) anotado/.exec(rodar(raiz, 'pedido', '--cliente', 'Marina', '--item', 'bolo', '--valor', '100', '--entrega', '2026-12-20', ...DIA))
  assert.ok(m, 'canario: o pedido foi anotado')
  return m[1]
}

test('anular reabre o que falta, e com dois iguais tira um so', () => comRaiz(raiz => {
  const id = pedido(raiz)
  rodar(raiz, 'pago', id, '--valor', '40', ...DIA)
  rodar(raiz, 'pago', id, '--valor', '40', ...DIA)
  assert.match(rodar(raiz, 'anular', id, '--valor', '40', ...DIA), /falta R\$ 60,00/)
  assert.deepEqual(pagos(raiz), [4000])
  assert.match(rodar(raiz, 'aberto', '--hoje', '2026-12-10'), /falta R\$ 60,00/)
}))

test('anular sem linha igual recusa e nao grava; abaixo do devolvido tambem', () => comRaiz(raiz => {
  const id = pedido(raiz)
  rodar(raiz, 'pago', id, '--valor', '50', ...DIA)
  assert.throws(() => rodar(raiz, 'anular', id, '--valor', '49', ...DIA), /nao achei pagamento/)
  assert.throws(() => rodar(raiz, 'anular', id, '--valor', '50', '--data', '2026-12-11'), /nao achei pagamento/)
  assert.throws(() => rodar(raiz, 'anular', id, '--valor', '50'), /fora do formato/)
  rodar(raiz, 'devolvido', id, '--valor', '30', ...DIA)
  assert.throws(() => rodar(raiz, 'anular', id, '--valor', '50', ...DIA), /devolucao maior que o pago/)
  assert.deepEqual(pagos(raiz), [5000, -3000])
}))
