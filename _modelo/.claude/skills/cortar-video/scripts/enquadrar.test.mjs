import { test } from 'node:test'
import assert from 'node:assert/strict'
import { enquadrar, mediana } from './enquadrar.mjs'

// centro do rosto em fracao da largura; o resto do item (cy, largura) nao pesa na posicao. Em 1920 de largura o rosto tem
// 250 px, acima dos 40% do recorte (243 px): o aviso de rosto pequeno fica de fora destes casos
const rosto = (cx) => [cx, 0.4, 0.13]

test('enquadrar: o recorte segue a mediana do rosto, e um quadro fora da curva nao puxa', () => {
  // 1920x1080: recorte de 608 px; mediana dos centros em 0,25 (480 px), um quadro perdido em 0,9
  const r = enquadrar({ largura: 1920, altura: 1080, centros: [rosto(0.24), rosto(0.25), rosto(0.26), rosto(0.25), rosto(0.9)] })
  assert.equal(r.larguraRecorte, 608)
  assert.equal(r.x, 176)
  assert.equal(r.filtro, 'crop=608:1080:176:0')
  assert.equal(r.avisos.length, 1, 'o quadro em 0,9 fica fora do recorte e avisa')
  assert.match(r.avisos[0], /em 1 de 5 quadros o rosto fica fora do recorte/)
})

test('enquadrar: rosto na borda encosta o recorte na borda, sem passar do video', () => {
  const esq = enquadrar({ largura: 1920, altura: 1080, centros: [rosto(0.02), rosto(0.03)] })
  assert.equal(esq.x, 0)
  const dir = enquadrar({ largura: 1920, altura: 1080, centros: [rosto(0.99), rosto(0.98)] })
  assert.equal(dir.x, 1920 - 608)
  assert.deepEqual([esq.avisos, dir.avisos], [[], []])
})

test('enquadrar: sem rosto em nenhum quadro recorta o centro e avisa', () => {
  const r = enquadrar({ largura: 1920, altura: 1080, centros: [null, null, null] })
  assert.equal(r.x, 656)
  assert.equal(r.avisos.length, 1)
  assert.match(r.avisos[0], /nenhum rosto achado/)
})

test('enquadrar: camera que anda muito avisa', () => {
  const r = enquadrar({ largura: 1920, altura: 1080, centros: [rosto(0.1), rosto(0.2), rosto(0.5), rosto(0.8), rosto(0.9)] })
  assert.ok(r.avisos.some((a) => /fica fora do recorte \(camera que anda/.test(a)), r.avisos.join(' | '))
})

test('enquadrar: rosto em menos da metade dos quadros avisa', () => {
  const r = enquadrar({ largura: 1920, altura: 1080, centros: [rosto(0.5), null, null] })
  assert.equal(r.x, 656)
  assert.ok(r.avisos.some((a) => /rosto achado em so 1 de 3 quadros/.test(a)), r.avisos.join(' | '))
})

test('enquadrar: video ja em pe nao se recorta pelo rosto', () => {
  const certo = enquadrar({ largura: 1080, altura: 1920, centros: [rosto(0.1), rosto(0.1)] })
  assert.deepEqual(certo, { filtro: '', avisos: [] })
  // em pe e fora de 9:16: corta o centro como o montar-blocos.py, com aviso
  const tresQuatro = enquadrar({ largura: 1080, altura: 1440, centros: [rosto(0.1)] })
  assert.equal(tresQuatro.filtro, 'crop=ih*9/16:ih')
  assert.match(tresQuatro.avisos[0], /em pe, fora de 9:16/)
})

test('enquadrar: video quadrado conta como deitado e segue o rosto', () => {
  const r = enquadrar({ largura: 1080, altura: 1080, centros: [rosto(0.7), rosto(0.7)] })
  assert.equal(r.larguraRecorte, 608)
  assert.equal(r.x, 452)
})

test('enquadrar: rosto mais largo que o quadro em pe sai cortado nas laterais e avisa, mesmo com o centro dentro', () => {
  // rosto de 960 px (metade da largura) no centro: o recorte de 608 px corta os dois lados
  const r = enquadrar({ largura: 1920, altura: 1080, centros: Array(12).fill([0.5, 0.5, 0.5]) })
  assert.equal(r.filtro, 'crop=608:1080:656:0')
  assert.equal(r.avisos.length, 1, r.avisos.join(' | '))
  assert.match(r.avisos[0], /em 12 de 12 quadros o rosto fica fora do recorte \(.*cortado nas laterais; o rosto e mais largo que o quadro em pe\)/)
  // centro dentro do recorte (1229 px, o recorte vai ate 1264) e a caixa de 192 px passando da borda: avisa, sem o "mais largo"
  const borda = enquadrar({ largura: 1920, altura: 1080, centros: [[0.5, 0.5, 0.1], [0.5, 0.5, 0.1], [0.64, 0.5, 0.1]] })
  assert.equal(borda.x, 656)
  assert.equal(borda.avisos.length, 1, borda.avisos.join(' | '))
  assert.match(borda.avisos[0], /em 1 de 3 quadros o rosto fica fora do recorte \(camera que anda, duas pessoas se alternando ou rosto cortado nas laterais\)/)
})

test('5.118 enquadrar: rosto pequeno num lado da tela avisa que o resto sai cortado; no centro, ou grande de lado, nao', () => {
  // gravacao de tela com a camera no canto de baixo, medida na 5.118: rosto de 154 px (8% de 1920) com o centro em 1660
  const avisos = (cx, larg, tela = { largura: 1920, altura: 1080 }) => enquadrar({ ...tela, centros: Array(12).fill([cx, 0.87, larg]) }).avisos
  const canto = enquadrar({ largura: 1920, altura: 1080, centros: Array(12).fill([0.8646, 0.87, 0.0802]) })
  assert.equal(canto.filtro, 'crop=608:1080:1312:0', 'canario: o recorte segue o rosto, e o meio da tela (960) fica fora dele')
  assert.deepEqual(canto.avisos, ['o rosto aparece pequeno num lado da tela (gravação de tela com a câmera no canto, por exemplo): o vídeo em pé segue o rosto, e o resto da tela sai cortado. Assista este corte antes de postar. Se o que você mostra na tela faz falta, troque por um trecho em que você aparece maior.'])
  // camera de um terco da tela com o rosto perto, medida com rosto de verdade: 195 px, 10,2% da tela
  assert.deepEqual(avisos(0.8, 0.1016), canto.avisos)
  // do outro lado, e em video quadrado, tambem
  assert.deepEqual(avisos(0.12, 0.08), canto.avisos)
  assert.deepEqual(avisos(0.85, 0.08, { largura: 1080, altura: 1080 }), canto.avisos)
  // rosto do mesmo tamanho no centro; e live com a pessoa grande num lado da tela, ate logo acima da regua (40% de 608 = 243 px)
  assert.deepEqual([avisos(0.5, 0.08), avisos(0.8, 0.2), avisos(0.8, 0.128)], [[], [], []])
  assert.deepEqual(avisos(0.8, 0.125), canto.avisos)
  // um quadro em que o detector erra o tamanho nao muda a conta, pra nenhum lado: vale a mediana
  const comUm = (larg, torto) => enquadrar({ largura: 1920, altura: 1080, centros: [...Array(11).fill([0.84, 0.5, larg]), [0.84, 0.5, torto]] }).avisos
  assert.deepEqual([comUm(0.2, 0.03), comUm(0.08, 0.3)], [[], canto.avisos])
})

test('enquadrar: mediana com quantidade par e impar', () => {
  assert.equal(mediana([3, 1, 2]), 2)
  assert.equal(mediana([4, 1, 3, 2]), 2.5)
  assert.equal(mediana([]), null)
})
