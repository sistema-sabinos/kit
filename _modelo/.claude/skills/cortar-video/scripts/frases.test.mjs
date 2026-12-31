import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { agruparFrases, devolverTempo, lerPalavras, relogio, transcricaoMd } from './frases.mjs'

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

// 5.118: duas pausas encurtadas no som. A primeira fala vai de 0 a 10 s; depois de 5 s, a segunda vai de 15 a 20; depois de 2 s,
// a terceira vai de 22 a 25. No som curto as emendas caem em 10,35 e 16,05 s
const PEDACOS = [{ som: [0, 10.35], voz: [0, 10] }, { som: [14.65, 20.35], voz: [15, 20] }, { som: [21.65, 25], voz: [22, 25] }]
// palavra do som curto, com o tempo em que o whisper diz que ouviu ela (o do DTW, perto do fim da palavra)
const w = (text, ini, fim, ouvida) => ({ ...p(text, ini, fim), timestampMs: ouvida === null ? null : Math.round(ouvida * 1000) })
const voltar = (...lista) => devolverTempo(lista, PEDACOS).map((x) => [x.text.trim(), x.startMs, x.endMs])

test('5.118 frases: a palavra volta pro tempo do video, do lado da pausa em que foi ouvida, e nenhuma fica por cima da pausa', () => {
  // coladas, como o whisper escreve: a "fim." so comeca depois da emenda, e foi ouvida antes dela
  assert.deepEqual(voltar(w('ate', 9, 9.5, 9.4), w('o', 9.5, 10.4, 9.7), w('fim.', 10.4, 10.8, 9.9), w('Agora', 10.8, 11.4, 11.2), w('e', 16.3, 16.5, 16.7), w('so', 18.8, 19.9, 19.1)), [
    ['ate', 9000, 9400], ['o', 9400, 9600], ['fim.', 9600, 10000], ['Agora', 15100, 15700], ['e', 22000, 22300], ['so', 24400, 25000]])
  // a palavra que o whisper escreve passando do fim do som para onde a voz para
  assert.deepEqual(voltar(w('tchau', 19.2, 20.2, 19.9)), [['tchau', 24800, 25000]])
  // sem o tempo do DTW, vale o meio da palavra
  assert.deepEqual(voltar(w('fim.', 9.4, 10.8, null), w('Agora', 10, 11, null)), [['fim.', 9400, 10000], ['Agora', 15000, 15300]])
  // o resto da palavra segue igual
  const [x, y] = devolverTempo([w('Agora', 10.8, 11.4, 11.2), w('vai', 11.4, 11.6, null)], PEDACOS)
  assert.deepEqual([x.text, x.confidence, x.timestampMs, y.timestampMs], [' Agora', 0.9, 15500, null])
})

test('5.118 frases: palavra de 5 s por cima de barulho, e frase adiantada por ele, ficam a no maximo 1 s de onde foram ouvidas', () => {
  // depois da "cliente." vem um barulho de 4 s que nao e silencio: o whisper cola a frase seguinte nela, e so o DTW diz a hora
  const barulho = [w('cliente', 1, 2, 1.6), w('Eu', 2, 2.2, 6.4), w('levo', 2.2, 2.5, 6.6), w('tres', 2.5, 6.9, 6.8), w('dias', 6.9, 9.7, 7.3), w('Agora', 9.7, 9.9, 9.8)]
  assert.deepEqual(voltar(...barulho), [['cliente', 1000, 2000], ['Eu', 5400, 6100], ['levo', 6100, 6300], ['tres', 6300, 6900], ['dias', 6900, 8300], ['Agora', 9500, 9900]])
  // e o buraco do barulho vira quebra de frase no transcricao.md, como a pausa
  assert.deepEqual(agruparFrases(lerPalavras(devolverTempo(barulho, PEDACOS))).map((f) => f.texto), ['cliente', 'Eu levo tres dias', 'Agora'])
})

test('5.118 frases: na fala corrida, a palavra comeca depois do instante da anterior, acaba antes da seguinte, e a ordem nunca muda', () => {
  // o whisper adiantou as tres em quase 1 s, como na gravacao de verdade
  assert.deepEqual(voltar(w('me', 2.41, 2.56, 3.52), w('da', 2.56, 2.79, 3.62), w('dois', 2.79, 3.24, 3.84)), [['me', 2520, 3220], ['da', 3220, 3320], ['dois', 3320, 3840]])
  // e atrasou a segunda: ela foi ouvida aos 4,4 s, entao ja tinha comecado antes disso
  assert.deepEqual(voltar(w('eu', 3.8, 4, 4), w('gosto', 4.5, 4.8, 4.4)), [['eu', 3700, 4000], ['gosto', 4100, 4800]])
  // o DTW de uma palavra que cai antes do da anterior nao passa ela pra frente na frase
  const ordem = lerPalavras(devolverTempo([w('um', 8, 8.6, 8.5), w('dois', 9, 9.3, 7.9), w('tres', 9.3, 9.6, 9.5)], PEDACOS))
  assert.deepEqual(ordem.map((x) => [x.texto, x.ini, x.fim]), [['um', 8, 8.2], ['dois', 8.2, 9.2], ['tres', 9.2, 9.6]])
})

test('5.118 frases: do som encurtado, grava o palavras.json no tempo do video; sem o .pausas.json, para e nao grava nada', () => {
  const d = mkdtempSync(join(tmpdir(), 'frases-volta-'))
  try {
    const nome = (n) => join(d, n), rodar = (...args) => spawnSync(process.execPath, [SCRIPT, ...args.map(nome)], { encoding: 'utf8', timeout: 60000 })
    // a ultima vem ao contrario, com o fim antes do comeco: o whisper faz isso quando tem musica por cima da voz
    const crua = JSON.stringify([w('fim.', 9.4, 10.6, 9.8), w('Agora', 10.6, 11.2, 11), w('vai.', 11.9, 11.5, 12.1)])
    writeFileSync(nome('x-fala.json'), crua)
    const sem = rodar('x-fala.json', 'transcricao.md', 'palavras.json')
    assert.equal(sem.status, 1)
    assert.match(sem.stderr, /nao achei .*x-fala\.pausas\.json: .*rode o fala\.mjs/)
    assert.deepEqual([existsSync(nome('palavras.json')), existsSync(nome('transcricao.md'))], [false, false])

    writeFileSync(nome('x-fala.pausas.json'), JSON.stringify({ pedacos: PEDACOS }))
    // sem dizer onde gravar as palavras, a transcricao.md sairia num tempo e o palavras.json no outro
    const falta = rodar('x-fala.json', 'transcricao.md')
    assert.equal(falta.status, 1)
    assert.match(falta.stderr, /no terceiro argumento, diga onde gravar o palavras\.json/)
    assert.equal(existsSync(nome('transcricao.md')), false)

    for (const ruim of ['{"x":1}', '[{"x":1}]', '[]']) {
      writeFileSync(nome('x-fala.json'), ruim)
      const r = rodar('x-fala.json', 'transcricao.md', 'palavras.json')
      assert.equal(r.status, 1, ruim)
      assert.match(r.stderr, /fora do formato/, ruim)
      assert.equal(existsSync(nome('palavras.json')), false, ruim)
    }
    writeFileSync(nome('x-fala.json'), crua)
    for (let vez = 1; vez <= 2; vez++) {
      const r = rodar('x-fala.json', 'transcricao.md', 'palavras.json')
      assert.equal(r.status, 0, r.stderr)
      // rodar de novo da o mesmo tempo: a conta sai sempre da transcricao do som curto, que nao muda
      assert.deepEqual(JSON.parse(readFileSync(nome('palavras.json'), 'utf8')).map((x) => [x.startMs, x.endMs]), [[9400, 10000], [15000, 15500], [16100, 16400]], `vez ${vez}`)
    }
    assert.match(readFileSync(nome('transcricao.md'), 'utf8'), /^# Transcricao de palavras\.json\n[\s\S]*^\[0:09\] 9\.40-10\.00 fim\.\n\[0:15\] 15\.00-16\.40 Agora vai\.$/m)
  } finally {
    rmSync(d, { recursive: true, force: true })
  }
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
