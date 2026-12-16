// Testes da zona coberta pelo app (a parte pura, sem navegador). Rodar: node --test zona.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { faixas, invasoes, descrever, htmlConferencia } from './zona.mjs'

const D916 = { largura: 1440, altura: 2560, formato: '9:16' }
const D45 = { largura: 1440, altura: 1800, formato: '4:5' }
const D11 = { largura: 1440, altura: 1440, formato: '1:1' }
const caixa = (x, y, largura, altura, texto = 'Compre agora') => ({ texto, x, y, largura, altura })
const bordas = lista => lista.map(i => `${i.borda}:${i.onde}:${i.px}`).sort()

test('faixas do 9:16 em px: 358 em cima, 896 embaixo e 86 de cada lado; 4:5 e 1:1 sem faixa', () => {
  const f = Object.fromEntries(faixas(D916).map(x => [x.borda, x]))
  assert.deepEqual(Object.keys(f).sort(), ['base', 'direita', 'esquerda', 'topo'])
  assert.deepEqual([f.topo.y, f.topo.altura], [0, 358])
  assert.deepEqual([f.base.y, f.base.altura], [1664, 896])
  assert.deepEqual([f.esquerda.x, f.esquerda.largura], [0, 86])
  assert.deepEqual([f.direita.x, f.direita.largura], [1354, 86])
  assert.deepEqual(faixas(D45), [])
  assert.deepEqual(faixas(D11), [])
})

test('passa no limite exato das quatro faixas e com meio pixel de folga', () => {
  assert.deepEqual(invasoes([caixa(86, 358, 1354 - 86, 1664 - 358)], D916), [])
  assert.deepEqual(invasoes([caixa(85.6, 357.6, 100, 40), caixa(1200, 1600, 154.4, 64.4)], D916), [])
})

test('invade em cima: 1 px e no meio da faixa', () => {
  assert.deepEqual(bordas(invasoes([caixa(400, 357, 300, 60)], D916)), ['topo:faixa:1'])
  assert.deepEqual(bordas(invasoes([caixa(400, 100, 300, 60)], D916)), ['topo:faixa:258'])
})

test('invade embaixo: 1 px e no meio da faixa de 35%', () => {
  assert.deepEqual(bordas(invasoes([caixa(400, 1600, 300, 65)], D916)), ['base:faixa:1'])
  // a 1700 px do topo: dentro dos 35% de baixo, acima de uma faixa de 20%
  assert.deepEqual(bordas(invasoes([caixa(400, 1700, 300, 60)], D916)), ['base:faixa:96'])
})

test('invade no lado: 1 px em cada lado e na beira de 6%', () => {
  assert.deepEqual(bordas(invasoes([caixa(85, 800, 200, 50)], D916)), ['esquerda:faixa:1'])
  assert.deepEqual(bordas(invasoes([caixa(1200, 800, 155, 50)], D916)), ['direita:faixa:1'])
  assert.deepEqual(bordas(invasoes([caixa(40, 800, 30, 50)], D916)), ['esquerda:faixa:46'])
})

test('4:5 e 1:1: so o texto que passa da borda da peca reprova', () => {
  assert.deepEqual(invasoes([caixa(100, 1700, 300, 60)], D45), [], 'embaixo no 4:5 nao e faixa')
  assert.deepEqual(invasoes([caixa(20, 10, 300, 60)], D11), [], 'perto da borda, dentro da peca')
  assert.deepEqual(bordas(invasoes([caixa(1300, 900, 200, 50)], D45)), ['direita:fora:60'])
  assert.deepEqual(bordas(invasoes([caixa(-12, 10, 100, 40)], D45)), ['esquerda:fora:12'])
  assert.deepEqual(bordas(invasoes([caixa(100, 1420, 100, 40)], D11)), ['base:fora:20'])
  assert.deepEqual(bordas(invasoes([caixa(100, -5, 100, 40)], D11)), ['topo:fora:5'])
})

test('9:16: texto que sai da peca aparece como fora e como faixa', () => {
  assert.deepEqual(bordas(invasoes([caixa(400, 2540, 300, 40)], D916)), ['base:faixa:916', 'base:fora:20'])
})

test('uma linha por texto e borda, com o maior avanco', () => {
  const r = invasoes([caixa(400, 1700, 300, 60, 'A'), caixa(400, 1800, 300, 60, 'A'), caixa(400, 1700, 300, 60, 'B')], D916)
  assert.deepEqual(r.map(i => `${i.texto}:${i.borda}:${i.px}`).sort(), ['A:base:196', 'B:base:96'])
})

test('descrever diz o texto, os px e a borda, faixa e fora', () => {
  const faixa = descrever({ texto: 'Comprar', borda: 'base', onde: 'faixa', px: 42 })
  assert.match(faixa, /"Comprar" entra 42 px na faixa de baixo/)
  assert.match(faixa, /35%/)
  assert.match(descrever({ texto: 'Oferta', borda: 'direita', onde: 'fora', px: 7 }), /"Oferta" passa 7 px da borda da direita da peca/)
  assert.match(descrever({ texto: 'X', borda: 'topo', onde: 'faixa', px: 3 }), /faixa de cima \(os 14%/)
  assert.match(descrever({ texto: 'X', borda: 'esquerda', onde: 'faixa', px: 3 }), /faixa da esquerda \(os 6%/)
})

test('htmlConferencia pinta as quatro faixas e marca de vermelho so a caixa que invade', () => {
  const caixas = [caixa(400, 1700, 300, 60, 'Fora'), caixa(400, 800, 300, 60, 'Dentro')]
  const h = htmlConferencia({ faixas: faixas(D916), caixas, invasoes: invasoes(caixas, D916) })
  assert.equal((h.match(/rgba\(230,30,30,\.28\)/g) || []).length, 4)
  assert.equal((h.match(/outline:6px solid rgba\(230,0,0/g) || []).length, 1)
  assert.equal((h.match(/outline:2px solid rgba\(0,170,80/g) || []).length, 1)
  assert.ok(h.includes('left:0px;top:1664px;width:1440px;height:896px'))
  assert.ok(h.startsWith('<div data-conferencia'))
})
