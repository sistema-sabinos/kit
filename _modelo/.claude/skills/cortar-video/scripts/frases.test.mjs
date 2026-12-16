import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { agruparFrases, lerPalavras, relogio, transcricaoMd } from './frases.mjs'

const SCRIPT = fileURLToPath(new URL('./frases.mjs', import.meta.url))
// palavra no formato do transcrever.mjs: espaco no comeco, tempo em milissegundos
const p = (text, ini, fim) => ({ text: ' ' + text, startMs: ini * 1000, endMs: fim * 1000, timestampMs: ini * 1000, confidence: 0.9 })

test('frases: quebra na pausa de 0,7 s e no ponto final, e guarda o tempo de cada frase', () => {
  const lista = [p('Oi', 0, 0.3), p('gente.', 0.35, 0.8), p('Hoje', 0.9, 1.2), p('eu', 1.25, 1.4), p('mostro', 1.45, 1.9), p('isso', 2.8, 3.1)]
  const f = agruparFrases(lerPalavras(lista))
  assert.equal(f.length, 3, JSON.stringify(f))
  assert.deepEqual(f.map((x) => x.texto), ['Oi gente.', 'Hoje eu mostro', 'isso'])
  assert.equal(f[1].ini, 0.9)
  assert.equal(f[1].fim, 1.9)
  assert.equal(f[2].palavras, 1)
})

test('frases: fala corrida sem pausa nem ponto quebra em 20 s', () => {
  const lista = Array.from({ length: 60 }, (_, i) => p('palavra', i * 0.5, i * 0.5 + 0.45))
  const f = agruparFrases(lerPalavras(lista))
  assert.ok(f.length >= 2, `canario: ${f.length} frases`)
  for (const x of f) assert.ok(x.fim - x.ini <= 20, `frase de ${x.fim - x.ini} s`)
})

test('frases: pausa logo abaixo de 0,7 s nao quebra', () => {
  const f = agruparFrases(lerPalavras([p('um', 0, 0.3), p('dois', 0.99, 1.2)]))
  assert.equal(f.length, 1)
})

test('frases: transcricao fora do formato sai com o que falta', () => {
  assert.throws(() => lerPalavras([]), /vazia ou fora do formato/)
  assert.throws(() => lerPalavras({ texto: 'x' }), /vazia ou fora do formato/)
  assert.throws(() => lerPalavras([{ text: ' oi', startMs: 0 }]), /palavra 1 .*fora do formato/)
  assert.throws(() => lerPalavras([{ text: ' oi', startMs: 500, endMs: 100 }]), /fim depois do comeco/)
})

test('frases: relogio em minuto e hora', () => {
  assert.equal(relogio(75.9), '1:15')
  assert.equal(relogio(3725), '1:02:05')
  assert.equal(relogio(0), '0:00')
})

test('frases: o transcricao.md traz uma linha por frase com os segundos', () => {
  const md = transcricaoMd(agruparFrases(lerPalavras([p('Oi.', 61.5, 62), p('Tchau', 63, 63.4)])), { nome: 'live.json' })
  assert.match(md, /^# Transcricao de live\.json/)
  assert.match(md, /2 frases, 2 palavras, fala ate 1:03\./)
  assert.match(md, /^\[1:01\] 61\.50-62\.00 Oi\.$/m)
  assert.match(md, /^\[1:03\] 63\.00-63\.40 Tchau$/m)
})

test('frases: linha de comando grava o transcricao.md e recusa arquivo fora do formato', () => {
  const d = mkdtempSync(join(tmpdir(), 'frases-'))
  try {
    writeFileSync(join(d, 'palavras.json'), JSON.stringify([p('Oi', 0, 0.3), p('gente.', 0.35, 0.8)]))
    const r = spawnSync(process.execPath, [SCRIPT, join(d, 'palavras.json'), join(d, 'transcricao.md')], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    assert.match(r.stdout, /1 frases/)
    assert.match(readFileSync(join(d, 'transcricao.md'), 'utf8'), /Oi gente\./)

    writeFileSync(join(d, 'ruim.json'), '{"x":1}')
    const r2 = spawnSync(process.execPath, [SCRIPT, join(d, 'ruim.json'), join(d, 't2.md')], { encoding: 'utf8' })
    assert.ok(r2.stderr.length > 0, 'canario: a recusa disse alguma coisa')
    assert.equal(r2.status, 1)
    assert.match(r2.stderr, /fora do formato/)

    const r3 = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' })
    assert.equal(r3.status, 1)
    assert.match(r3.stderr, /uso: node frases\.mjs/)
  } finally {
    rmSync(d, { recursive: true, force: true })
  }
})
