// O som vai pra transcricao com as pausas encurtadas, e o tempo do video volta depois (5.118): o whisper nao anota pausa,
// estica a palavra por cima dela. Aqui o som e gerado pelo ffmpeg (tom no lugar da voz, ruido baixo de quarto) e as palavras sao de
// mentira, coladas como o whisper escreve: estes testes nao pedem o whisper instalado.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { separarFala } from './fala.mjs'

const aqui = (nome) => fileURLToPath(new URL(`./${nome}`, import.meta.url))
const rodar = (nome, ...args) => spawnSync(process.execPath, [aqui(nome), ...args], { encoding: 'utf8', timeout: 60000 })
let d
before(() => { d = mkdtempSync(join(tmpdir(), 'fala-')) })
after(() => { if (d) rmSync(d, { recursive: true, force: true }) })

function ff(...args) {
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { encoding: 'utf8', timeout: 60000 })
  assert.equal(r.status, 0, 'ffmpeg falhou: ' + r.stderr)
}
// voz: trechos [de, ate, amplitude] em segundos. O ruido do quarto comeca em ruidoDe (antes dele, zero digital); fundo e um
// tom continuo, no lugar da musica
function som(nome, dura, voz, { ruidoDe = 0, fundo = 0 } = {}) {
  const arq = join(d, nome)
  const fala = voz.map(([de, ate, a]) => `${a}*between(t,${de},${ate - 0.0001})`).join('+') || '0'
  ff('-f', 'lavfi', '-i', `aevalsrc='(${fala})*(0.75+0.25*sin(2*PI*4*t))*sin(2*PI*220*t)+${fundo}*sin(2*PI*330*t)':s=16000:d=${dura}`,
    '-f', 'lavfi', '-i', `anoisesrc=d=${dura}:c=pink:a=0.002:r=16000:seed=7`,
    '-filter_complex', `[1]volume='gte(t,${ruidoDe})':eval=frame[r];[0][r]amix=inputs=2:normalize=0`, '-c:a', 'pcm_s16le', arq)
  return arq
}
const pcm = (arq) => spawnSync('ffmpeg', ['-v', 'error', '-i', arq, '-f', 's16le', '-'], { maxBuffer: 1 << 26, timeout: 60000 }).stdout
const dura = (arq) => pcm(arq).length / 32000
const pausas = (wav) => JSON.parse(readFileSync(wav.replace('.wav', '.pausas.json'), 'utf8')).pedacos
// a borda da pausa sai em janela de 50 ms
const perto = (achado, certo) => {
  assert.equal(achado.length, certo.length, JSON.stringify(achado))
  achado.forEach((p, k) => ['som', 'voz'].forEach((q) => p[q].forEach((x, i) => assert.ok(Math.abs(x - certo[k][q][i]) <= 0.051, `${q} ${JSON.stringify(achado)}`))))
}

test('5.118 fala: a pausa longa fica com 0,7 s no som, e o .pausas.json diz de onde a voz para e volta', () => {
  // 5 s de pausa entre a primeira e a segunda fala, e 0,6 s (que nao e pausa) antes da terceira
  const cru = som('live.wav', 13, [[0, 3, 0.4], [8, 10, 0.4], [10.6, 13, 0.4]]), wav = join(d, 'live-fala.wav')
  const r = rodar('fala.mjs', cru, wav)
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /As pausas ficaram 4\.[23] s mais curtas, e o frases\.mjs devolve esse tempo/)
  perto(pausas(wav), [{ som: [0, 3.35], voz: [0, 3] }, { som: [7.65, 13], voz: [8, 13] }])
  // o que ficou e o som de verdade, na ordem, sem nada a mais entre um pedaco e outro
  const inteiro = pcm(cru), curto = pcm(wav), [a, b] = pausas(wav).map((p) => p.som.map((s) => Math.round(s * 16000) * 2))
  assert.equal(inteiro.length, 13 * 32000, 'canario: o som cru tem 13 s')
  assert.ok(curto.equals(Buffer.concat([inteiro.subarray(a[0], a[1]), inteiro.subarray(b[0], b[1])])), `o som curto tem ${curto.length} bytes`)
  assert.deepEqual(readdirSync(d).filter((n) => n.startsWith('live-fala')).sort(), ['live-fala.pausas.json', 'live-fala.wav'])
})

test('5.118 fala: video sem pausa e video todo mudo ficam inteiros', () => {
  const casos = {
    'corrida.wav': som('corrida.wav', 6, [[0, 1.9, 0.4], [2.4, 4, 0.4], [4.4, 6, 0.4]]),
    'quarto.wav': som('quarto.wav', 6, []),
    'zero.wav': som('zero.wav', 6, [], { ruidoDe: 99 }),
  }
  assert.ok(pcm(casos['zero.wav']).every((x) => x === 0), 'canario: o som mudo e zero digital')
  for (const [nome, cru] of Object.entries(casos)) {
    const wav = join(d, `fica-${nome}`)
    separarFala(cru, wav)
    assert.deepEqual(pausas(wav), [{ som: [0, 6], voz: [0, 6] }], nome)
    assert.equal(dura(wav), 6, nome)
  }
})

test('5.118 fala: pausa no comeco e no fim tambem encurta, mesmo com um pedaco de zero digital no video', () => {
  // vinheta muda de 3 s (zero digital, de video editado), 1 s de quarto, a fala de 4 a 9 s e 5 s de quarto no fim
  const wav = join(d, 'pontas-fala.wav')
  separarFala(som('pontas.wav', 14, [[4, 9, 0.4]], { ruidoDe: 3 }), wav)
  perto(pausas(wav), [{ som: [3.65, 9.35], voz: [4, 9] }])
  assert.ok(Math.abs(dura(wav) - 5.7) <= 0.11, String(dura(wav)))
})

test('5.118 fala: fala baixa e musica de fundo ficam no som, porque na duvida nao se corta', () => {
  // 3 s de fala 24 dB mais baixa que o resto, colada na unica pausa do video (1,2 s em 20)
  const baixa = join(d, 'baixa-fala.wav')
  separarFala(som('baixa.wav', 20, [[0, 9, 0.5], [9, 12, 0.0315], [13.2, 20, 0.5]]), baixa)
  perto(pausas(baixa), [{ som: [0, 12.35], voz: [0, 12] }, { som: [12.85, 20], voz: [13.2, 20] }])
  // musica 14 dB abaixo da voz, tocando tambem nas pausas de 2 s
  const musica = join(d, 'musica-fala.wav')
  separarFala(som('musica.wav', 13, [[0, 3, 0.4], [5, 8, 0.4], [10, 13, 0.4]], { fundo: 0.08 }), musica)
  assert.deepEqual(pausas(musica), [{ som: [0, 13], voz: [0, 13] }])
})

test('5.118 fala: quando o ffmpeg falha, o som e as pausas de uma rodada anterior nao passam por novos', () => {
  const ruim = join(d, 'sem-som.mp4'), wav = join(d, 'velha-fala.wav')
  ff('-f', 'lavfi', '-i', 'color=c=gray:s=64x64:d=1', ruim)
  writeFileSync(wav, 'velho'); writeFileSync(join(d, 'velha-fala.pausas.json'), '{}')
  assert.throws(() => separarFala(ruim, wav), /o ffmpeg nao separou a primeira faixa de audio/)
  assert.deepEqual(readdirSync(d).filter((n) => n.startsWith('velha-fala')), [])
})

test('5.118 SKILL: os comandos do Passo 2 devolvem o tempo do video, e o corte pedido no silencio acaba no tempo pedido', () => {
  // os comandos como estao na SKILL, menos o whisper: a fala vai de 0 a 12 s, para 5 s, e volta de 17 a 24
  const nome = (n) => join(d, n), video = som('volta.wav', 24, [[0, 12, 0.4], [17, 24, 0.4]])
  const comandos = readFileSync(aqui('../SKILL.md'), 'utf8').split('\n').map((l) => l.trim()).filter((l) => /^node .*(fala|transcrever|frases)\.mjs /.test(l))
    .map((l) => l.split(' ').map((a) => (a === '<video>' ? video : a.startsWith('producao/cortes/<slug>/') ? nome(a.slice(23).replace('<slug>', 'volta')) : a)))
  const [pronta, fala, ouvir, frases] = comandos
  assert.deepEqual(comandos.map((c) => c.slice(1, -1).find((a) => /\w\.mjs$/.test(a) && !a.endsWith('py.mjs')).split('/').pop()), ['frases.mjs', 'fala.mjs', 'transcrever.mjs', 'frases.mjs'], 'canario: os quatro comandos do Passo 2')
  assert.equal(rodar('fala.mjs', ...fala.slice(2)).status, 0)
  assert.deepEqual([ouvir[3], ouvir[4]], [fala[3], frases[2]], 'o whisper le o som que o fala.mjs gravou, e o frases.mjs le o que o whisper escreveu')
  // no som curto a emenda cai em 12,35 s. As palavras vem coladas, e a ultima da frase passa por cima dela
  const tempos = [...Array.from({ length: 23 }, (_, i) => i / 2), 11.5, 12.5, ...Array.from({ length: 14 }, (_, i) => 13 + i / 2)]
  const palavras = tempos.slice(1).map((ate, i) => ({ text: ` w${i}${i === 23 ? '.' : ''}`, startMs: tempos[i] * 1000, endMs: ate * 1000, timestampMs: tempos[i] * 1000 + 400 }))
  assert.deepEqual([palavras[23].text, palavras[23].startMs, palavras[23].endMs], [' w23.', 11500, 12500], 'canario: a palavra 23 passa da emenda')
  writeFileSync(ouvir[4], JSON.stringify(palavras))
  const f = rodar('frases.mjs', ...frases.slice(2)), certa = /^\[0:00\] 0\.00-12\.00 w0 [^\n]* w23\.\n\[0:17\] 17\.00-\d\d\.\d\d w24 /m
  assert.equal(f.status, 0, f.stderr)
  assert.match(readFileSync(nome('transcricao.md'), 'utf8'), certa)
  // com a transcricao ja pronta, o primeiro comando escreve a mesma transcricao.md
  rmSync(nome('transcricao.md'))
  assert.equal(rodar('frases.mjs', ...pronta.slice(2)).status, 0)
  assert.match(readFileSync(nome('transcricao.md'), 'utf8'), certa)
  // pedindo o fim no meio da pausa, sai no tempo pedido, sem a palavra de depois dela, e a lista conta os segundos
  writeFileSync(nome('cortes.json'), JSON.stringify({ video: 'x.mp4', origem: 'meu', cortes: [{ inicio: 0, fim: 14.5, titulo: 'T', gancho: 'w0 w1 w2', motivo: 'mostra o produto', legenda: 'l' }] }))
  const c = rodar('conferir-cortes.mjs', d)
  assert.equal(c.status, 0, c.stdout + c.stderr)
  assert.match(c.stdout, /1\. 0:00 a 0:14 \(15 s\) T\n {3}Começa: "w0 [^\n]*\n {3}Termina: "[^\n]*w22 w23\."\n {3}No fim: mais 2,5 segundos sem fala\.\n/)
})

test('fala: sem os argumentos sai com o uso', () => {
  const r = rodar('fala.mjs')
  assert.equal(r.status, 1)
  assert.match(r.stderr, /uso: node fala\.mjs <video> <saida\.wav>/)
  assert.equal(existsSync(join(d, 'undefined')), false)
})
