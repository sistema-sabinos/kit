// Testes da validacao da receita. Rodar: node --test receita.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { validarQuando, validarReceita, carregarReceita, FOLGA_DO_AGENDADOR_MIN } from './receita.mjs'

const BOA = {
  nome: 'estoque-zerado', quando: { tipo: 'diario', hora: '08:00' }, prazoMinutos: 10,
  async conferirAcesso() { return { ok: true } }, async rodar() { return { avisos: [] } },
}

test('quando aceita diario e semanal bem escritos', () => {
  assert.doesNotThrow(() => validarQuando({ tipo: 'diario', hora: '00:00' }))
  assert.doesNotThrow(() => validarQuando({ tipo: 'semanal', dia: 'sab', hora: '23:59' }))
})

test('quando recusa hora sem zero, hora 24, dia por extenso e tipo desconhecido', () => {
  assert.throws(() => validarQuando({ tipo: 'diario', hora: '8:00' }), /HH:MM/)
  assert.throws(() => validarQuando({ tipo: 'diario', hora: '24:00' }), /HH:MM/)
  assert.throws(() => validarQuando({ tipo: 'semanal', dia: 'segunda', hora: '08:00' }), /dom, seg/)
  assert.throws(() => validarQuando({ tipo: 'mensal', hora: '08:00' }), /diario/)
})

test('receita recusa nome fora do padrao, prazo fora da faixa e funcao faltando', () => {
  assert.doesNotThrow(() => validarReceita(BOA))
  assert.throws(() => validarReceita({ ...BOA, nome: 'Estoque Zerado' }), /nome da receita/)
  assert.throws(() => validarReceita({ ...BOA, prazoMinutos: 0 }), /prazoMinutos/)
  assert.throws(() => validarReceita({ ...BOA, prazoMinutos: 121 }), /prazoMinutos/)
  assert.throws(() => validarReceita({ ...BOA, rodar: undefined }), /rodar/)
  assert.throws(() => validarReceita(undefined), /export default/)
})

test('carregarReceita le o export default de um arquivo', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'receita-'))
  try {
    const caminho = join(dir, 'estoque-zerado.mjs')
    writeFileSync(caminho, "export default { nome: 'estoque-zerado', quando: { tipo: 'diario', hora: '08:00' }, prazoMinutos: 10, async conferirAcesso() { return { ok: true } }, async rodar() { return {} } }\n")
    const r = await carregarReceita(caminho)
    assert.equal(r.nome, 'estoque-zerado')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('5.75 B: quando aceita horas em lista e devolve ordenada, no diario e no semanal', () => {
  const q = validarQuando({ tipo: 'diario', horas: ['20:00', '08:00', '14:00'] })
  assert.deepEqual(q.horas, ['08:00', '14:00', '20:00'])
  const s = validarQuando({ tipo: 'semanal', dia: 'seg', horas: ['18:00', '09:00'] })
  assert.deepEqual(s.horas, ['09:00', '18:00'])
  const doze = Array.from({ length: 12 }, (_, i) => `${String(i * 2).padStart(2, '0')}:00`)
  assert.doesNotThrow(() => validarQuando({ tipo: 'diario', horas: doze }))
})

test('5.75 B: quando recusa hora e horas juntos, mais de 12, repetido, fora do formato e lista vazia', () => {
  assert.throws(() => validarQuando({ tipo: 'diario', hora: '08:00', horas: ['09:00'] }), /nao os dois juntos/)
  const treze = Array.from({ length: 13 }, (_, i) => `${String(i).padStart(2, '0')}:30`)
  assert.throws(() => validarQuando({ tipo: 'diario', horas: treze }), /ate 12 horarios/)
  assert.throws(() => validarQuando({ tipo: 'diario', horas: ['08:00', '14:00', '08:00'] }), /08:00 aparece duas vezes/)
  assert.throws(() => validarQuando({ tipo: 'diario', horas: ['08:00', '8:30'] }), /HH:MM.*veio 8:30/)
  assert.throws(() => validarQuando({ tipo: 'diario', horas: ['24:00'] }), /HH:MM/)
  assert.throws(() => validarQuando({ tipo: 'diario', horas: [] }), /lista de horarios/)
  assert.throws(() => validarQuando({ tipo: 'diario', horas: '08:00' }), /lista de horarios/)
})

test('5.75 B: prazo maior que o menor intervalo entre horarios e recusado com os horarios na frase', () => {
  const r = { ...BOA, quando: { tipo: 'diario', horas: ['08:00', '08:30', '14:00'] } }
  // desde a 5.75 C2 o prazo leva a folga do agendador (15 min) junto: 15 + 15 = 30 cabe, 16 nao
  assert.doesNotThrow(() => validarReceita({ ...r, prazoMinutos: 15 }))
  assert.throws(() => validarReceita({ ...r, prazoMinutos: 31 }), /prazo de 31 minutos nao cabe entre as 08:00 e as 08:30, que ficam so 30 minutos/)
})

test('5.75 B: no diario o intervalo da meia-noite conta, do ultimo de hoje ao primeiro de amanha', () => {
  const r = { ...BOA, quando: { tipo: 'diario', horas: ['00:10', '12:00', '23:50'] } }
  assert.doesNotThrow(() => validarReceita({ ...r, prazoMinutos: 5 }))
  assert.throws(() => validarReceita({ ...r, prazoMinutos: 21 }), /entre as 23:50 e as 00:10, que ficam so 20 minutos/)
  // no semanal a volta e a semana inteira: a meia-noite nao aperta
  assert.doesNotThrow(() => validarReceita({ ...r, quando: { tipo: 'semanal', dia: 'seg', horas: ['00:10', '12:00', '23:50'] }, prazoMinutos: 120 }))
  // receita so com hora segue aceitando qualquer prazo de 1 a 120
  assert.doesNotThrow(() => validarReceita({ ...BOA, prazoMinutos: 120 }))
})

test('5.75 C2: prazo mais a folga do agendador (15 min) tem que caber no menor intervalo, e a frase diz a folga', () => {
  assert.equal(FOLGA_DO_AGENDADOR_MIN, 15)
  const r = { ...BOA, quando: { tipo: 'diario', horas: ['08:00', '08:30', '14:00'] } }
  assert.doesNotThrow(() => validarReceita({ ...r, prazoMinutos: 15 }))
  // prazo igual ao intervalo (o que passava antes) e quase igual: recusados
  for (const p of [16, 25, 30]) {
    assert.throws(() => validarReceita({ ...r, prazoMinutos: p }), new RegExp(`prazo de ${p} minutos nao cabe entre as 08:00 e as 08:30, que ficam so 30 minutos uma da outra: cada rodada precisa do prazo mais 15 minutos de folga`), String(p))
  }
  // meia-noite: 23:50 ate 00:10 sao 20 minutos, cabe prazo 5 e nao 6
  const n = { ...BOA, quando: { tipo: 'diario', horas: ['00:10', '12:00', '23:50'] } }
  assert.doesNotThrow(() => validarReceita({ ...n, prazoMinutos: 5 }))
  assert.throws(() => validarReceita({ ...n, prazoMinutos: 6 }), /entre as 23:50 e as 00:10/)
})

test('5.75 C: iaPorDia vai de 0 a 24, inteiro, e sem ele a IA fica desligada', () => {
  assert.doesNotThrow(() => validarReceita({ ...BOA }))
  assert.doesNotThrow(() => validarReceita({ ...BOA, iaPorDia: 0 }))
  assert.doesNotThrow(() => validarReceita({ ...BOA, iaPorDia: 24, creditoAvulso: 'desligado' }))
  for (const ruim of [-1, 25, 1.5, '2', null, NaN]) {
    assert.throws(() => validarReceita({ ...BOA, iaPorDia: ruim, creditoAvulso: 'desligado' }), /iaPorDia tem que ser um numero inteiro de 0 a 24/, String(ruim))
  }
})

test('5.75 C: creditoAvulso e obrigatorio com iaPorDia acima de 0 e so aceita desligado ou ligado', () => {
  assert.throws(() => validarReceita({ ...BOA, iaPorDia: 1 }), /robo com IA precisa de creditoAvulso: 'desligado' ou 'ligado'.*Settings > Usage/)
  assert.throws(() => validarReceita({ ...BOA, iaPorDia: 1, creditoAvulso: 'sim' }), /precisa de creditoAvulso/)
  assert.throws(() => validarReceita({ ...BOA, creditoAvulso: 'talvez' }), /precisa de creditoAvulso/)
  assert.doesNotThrow(() => validarReceita({ ...BOA, iaPorDia: 1, creditoAvulso: 'desligado' }))
  assert.doesNotThrow(() => validarReceita({ ...BOA, iaPorDia: 1, creditoAvulso: 'ligado' }))
})
