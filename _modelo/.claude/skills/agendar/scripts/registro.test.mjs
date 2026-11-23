// Testes do livro de rodadas e da trava. Rodar: node --test registro.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, existsSync, utimesSync, appendFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { RAIZ } from './lib/raiz.mjs'
import { dataLocal, chaveDa, chaveDaRodada, horarioDeDireito, lerRegistro, jaRodou, registrar, ultimaDe, caminhoTrava, travar, RESERVA_IA, RESULTADOS_QUE_FECHAM_O_DIA, reservasDeIa } from './registro.mjs'

function pasta() {
  const dir = mkdtempSync(join(tmpdir(), 'registro-'))
  return { dir, limpar: () => rmSync(dir, { recursive: true, force: true }) }
}

test('a raiz vista de dentro da lib e a pasta que tem esta skill', () => {
  assert.ok(existsSync(join(RAIZ, '.claude', 'skills', 'agendar', 'scripts', 'registro.mjs')), `RAIZ deu ${RAIZ}`)
})

test('dataLocal usa o fuso local e completa com zero', () => {
  assert.equal(dataLocal(new Date(2026, 0, 5, 23, 59)), '2026-01-05')
  assert.equal(chaveDa('estoque', '2026-01-05'), 'estoque:2026-01-05')
})

test('feito e pulou:acesso fecham o dia, falhou nao fecha', () => {
  const p = pasta()
  const livro = join(p.dir, 'robos', 'execucoes.jsonl')
  try {
    registrar(livro, { chave: 'a:2026-09-24', robo: 'a', resultado: 'feito' })
    registrar(livro, { chave: 'b:2026-09-24', robo: 'b', resultado: 'pulou:acesso' })
    registrar(livro, { chave: 'c:2026-09-24', robo: 'c', resultado: 'falhou' })
    assert.equal(lerRegistro(livro).length, 3)
    assert.equal(jaRodou(livro, 'a:2026-09-24'), true)
    assert.equal(jaRodou(livro, 'b:2026-09-24'), true)
    assert.equal(jaRodou(livro, 'c:2026-09-24'), false)
    assert.equal(jaRodou(livro, 'a:2026-09-25'), false)
  } finally { p.limpar() }
})

test('agendado e removido vao pro livro mas nao fecham o dia', () => {
  const p = pasta()
  const livro = join(p.dir, 'robos', 'execucoes.jsonl')
  try {
    registrar(livro, { chave: 'a:2026-09-24', robo: 'a', resultado: 'agendado' })
    registrar(livro, { chave: 'b:2026-09-24', robo: 'b', resultado: 'removido' })
    assert.equal(lerRegistro(livro).length, 2)
    assert.equal(jaRodou(livro, 'a:2026-09-24'), false)
    assert.equal(jaRodou(livro, 'b:2026-09-24'), false)
  } finally { p.limpar() }
})

test('linha corrompida no meio do livro e ignorada e o resto vale', () => {
  const p = pasta()
  const livro = join(p.dir, 'execucoes.jsonl')
  try {
    registrar(livro, { chave: 'a:1', robo: 'a', resultado: 'falhou' })
    appendFileSync(livro, '{"chave":"a:1","rob\n')
    registrar(livro, { chave: 'a:2', robo: 'a', resultado: 'feito' })
    assert.equal(lerRegistro(livro).length, 2)
    assert.equal(ultimaDe(livro, 'a').chave, 'a:2')
    assert.equal(ultimaDe(livro, 'z'), null)
    assert.deepEqual(lerRegistro(join(p.dir, 'nao-existe.jsonl')), [])
  } finally { p.limpar() }
})

test('trava: a segunda tentativa falha enquanto a primeira segura, e solta libera', () => {
  const p = pasta()
  const caminho = caminhoTrava('/proj', 'a', p.dir)
  try {
    const t1 = travar(caminho, 60_000)
    assert.equal(t1.ok, true)
    assert.equal(t1.removeuVelha, false)
    assert.deepEqual(travar(caminho, 60_000), { ok: false })
    t1.soltar()
    assert.equal(existsSync(caminho), false)
    const t3 = travar(caminho, 60_000)
    assert.equal(t3.ok, true)
    t3.soltar()
  } finally { p.limpar() }
})

test('trava com mais que o dobro do prazo e de rodada morta: sai e a nova entra', () => {
  const p = pasta()
  const caminho = caminhoTrava('/proj', 'a', p.dir)
  try {
    writeFileSync(caminho, '999')
    const velho = new Date(Date.now() - 10 * 60_000)
    utimesSync(caminho, velho, velho)
    const t = travar(caminho, 60_000)
    assert.equal(t.ok, true)
    assert.equal(t.removeuVelha, true)
    t.soltar()
  } finally { p.limpar() }
})

test('caminho da trava e estavel e muda com o projeto e com o robo', () => {
  assert.equal(caminhoTrava('/p', 'a', '/t'), caminhoTrava('/p', 'a', '/t'))
  assert.notEqual(caminhoTrava('/p', 'a', '/t'), caminhoTrava('/p', 'b', '/t'))
  assert.notEqual(caminhoTrava('/p', 'a', '/t'), caminhoTrava('/q', 'a', '/t'))
})

test('5.75 B: receita so com hora mantem a chave velha nome:AAAA-MM-DD', () => {
  const agora = new Date(2026, 8, 24, 7, 0)
  assert.equal(chaveDaRodada('estoque', { tipo: 'diario', hora: '08:00' }, agora), 'estoque:2026-09-24')
  assert.equal(chaveDaRodada('estoque', { tipo: 'semanal', dia: 'seg', hora: '08:00' }, agora), 'estoque:2026-09-24')
})

test('5.75 B: com horas a chave e a do ultimo horario que ja passou, e antes do primeiro cai no ultimo de ontem', () => {
  const q = { tipo: 'diario', horas: ['08:00', '14:00', '20:00'] }
  assert.equal(chaveDaRodada('e', q, new Date(2026, 8, 24, 8, 0)), 'e:2026-09-24@0800')
  assert.equal(chaveDaRodada('e', q, new Date(2026, 8, 24, 13, 59)), 'e:2026-09-24@0800')
  assert.equal(chaveDaRodada('e', q, new Date(2026, 8, 24, 14, 5)), 'e:2026-09-24@1400')
  assert.equal(chaveDaRodada('e', q, new Date(2026, 8, 24, 23, 0)), 'e:2026-09-24@2000')
  assert.equal(chaveDaRodada('e', q, new Date(2026, 8, 24, 7, 0)), 'e:2026-09-23@2000')
  // virada de mes
  assert.equal(chaveDaRodada('e', q, new Date(2026, 9, 1, 6, 0)), 'e:2026-09-30@2000')
})

test('5.75 B: no semanal o horario de direito e o ultimo dia e horario marcado que passou', () => {
  // 2026-09-21 e segunda, 2026-09-24 e quinta
  const q = { tipo: 'semanal', dia: 'seg', horas: ['09:00', '18:00'] }
  assert.equal(chaveDaRodada('s', q, new Date(2026, 8, 24, 10, 0)), 's:2026-09-21@1800')
  assert.equal(chaveDaRodada('s', q, new Date(2026, 8, 21, 12, 0)), 's:2026-09-21@0900')
  assert.equal(chaveDaRodada('s', q, new Date(2026, 8, 21, 8, 0)), 's:2026-09-14@1800')
  assert.equal(horarioDeDireito(q, new Date(2026, 8, 21, 18, 0)).getTime(), new Date(2026, 8, 21, 18, 0).getTime())
})

test('5.75 C: ia-reservada nao fecha o dia e so conta as reservas da chave do dia', () => {
  const p = pasta()
  const livro = join(p.dir, 'robos', 'execucoes.jsonl')
  try {
    assert.equal(RESULTADOS_QUE_FECHAM_O_DIA.includes(RESERVA_IA), false)
    registrar(livro, { chave: 'a:2026-09-24', robo: 'a', resultado: RESERVA_IA })
    registrar(livro, { chave: 'a:2026-09-24', robo: 'a', resultado: RESERVA_IA })
    registrar(livro, { chave: 'a:2026-09-23', robo: 'a', resultado: RESERVA_IA })
    registrar(livro, { chave: 'b:2026-09-24', robo: 'b', resultado: RESERVA_IA })
    registrar(livro, { chave: 'a:2026-09-24', robo: 'a', resultado: 'falhou' })
    assert.equal(jaRodou(livro, 'a:2026-09-24'), false)
    assert.equal(reservasDeIa(livro, 'a:2026-09-24'), 2)
    assert.equal(reservasDeIa(livro, 'a:2026-09-25'), 0)
  } finally { p.limpar() }
})

test('5.75 C2: livro com a ultima linha cortada (sem quebra no fim) nao engole a linha nova nem a reserva', () => {
  const p = pasta()
  const livro = join(p.dir, 'robos', 'execucoes.jsonl')
  try {
    registrar(livro, { chave: 'a:2026-09-23', robo: 'a', resultado: 'feito' })
    appendFileSync(livro, '{"chave":"a:2026-09-24","robo":"a","resul')
    assert.equal(lerRegistro(livro).length, 1, 'canario: a linha cortada nao le')
    registrar(livro, { chave: 'a:2026-09-24', robo: 'a', resultado: RESERVA_IA })
    registrar(livro, { chave: 'a:2026-09-24', robo: 'a', resultado: 'feito' })
    assert.equal(reservasDeIa(livro, 'a:2026-09-24'), 1)
    assert.equal(jaRodou(livro, 'a:2026-09-24'), true)
    assert.deepEqual(lerRegistro(livro).map((l) => l.resultado), ['feito', RESERVA_IA, 'feito'])
    // livro vazio e livro que nao existe: a primeira linha entra sem quebra sobrando
    const outro = join(p.dir, 'robos', 'outro.jsonl')
    registrar(outro, { chave: 'b:2026-09-24', robo: 'b', resultado: 'feito' })
    assert.equal(readFileSync(outro, 'utf8').startsWith('{'), true)
  } finally { p.limpar() }
})
