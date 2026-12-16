import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { conferirCortes, encaixar, resumo } from './conferir-cortes.mjs'
import { lerPalavras } from './frases.mjs'

const SCRIPT = fileURLToPath(new URL('./conferir-cortes.mjs', import.meta.url))
// 400 palavras, uma a cada 0,5 s, cada uma com 0,4 s de fala e 0,1 s de pausa (200 s de video)
const PALAVRAS = Array.from({ length: 400 }, (_, i) => ({ text: ` p${i}`, startMs: i * 500, endMs: i * 500 + 400 }))
const corte = (inicio, fim, extra = {}) => ({ inicio, fim, titulo: 'Titulo', gancho: 'Primeira frase', motivo: 'ideia fechada com gancho forte', legenda: 'Legenda do post', ...extra })
const dados = (cortes, extra = {}) => ({ video: 'producao/cortes/x/live.mp4', origem: 'meu', cortes, ...extra })

test('conferir: encaixa inicio e fim na fronteira da palavra mais perto, com a folga e sem passar do meio da pausa', () => {
  // pausa de 0,1 s entre as palavras: a folga para no meio dela (0,05 s)
  const e = encaixar(5.13, 30.1, lerPalavras(PALAVRAS))
  assert.deepEqual(e && [e.inicio, e.fim], [4.95, 29.95])
  // pausa larga (1 s): a folga inteira, 0,20 s antes e 0,15 s depois
  const largas = lerPalavras([{ text: ' a', startMs: 8000, endMs: 9000 }, { text: ' b', startMs: 10000, endMs: 10500 }, { text: ' c', startMs: 11500, endMs: 12000 }])
  const e2 = encaixar(10.4, 10.3, largas)
  assert.deepEqual([e2.inicio, e2.fim], [9.8, 10.65])
  // primeira palavra do video: nunca antes do zero
  assert.equal(encaixar(0.1, 20, lerPalavras(PALAVRAS)).inicio, 0)
})

test('conferir: 181 s recusa e 180 s passa (o teto de 3 min conta depois do encaixe)', () => {
  // inicio na palavra 10 (5,0 s, encaixa em 4,95); fim na palavra 370 (185,4 s, encaixa em 185,45): 180,5 s
  const longo = conferirCortes(dados([corte(5, 185.4)]), PALAVRAS)
  assert.equal(longo.ok, false)
  assert.ok(longo.erros.some((e) => /corte 1: tem 180\.5 s .*passa de 180 s/.test(e)), longo.erros.join(' | '))
  const exato = conferirCortes(dados([corte(5, 184.9)]), PALAVRAS)
  assert.equal(exato.cortes[0]?.duracao, 180)
  assert.equal(exato.ok, true, exato.erros.join(' | '))
})

test('conferir: abaixo de 10 s recusa', () => {
  const r = conferirCortes(dados([corte(5, 12)]), PALAVRAS)
  assert.equal(r.ok, false)
  assert.ok(r.erros.some((e) => /corte 1: tem .* abaixo de 10 s/.test(e)), r.erros.join(' | '))
})

test('conferir: cortes que se sobrepoem recusam, e cortes vizinhos passam', () => {
  const sobre = conferirCortes(dados([corte(5, 30), corte(20, 60)]), PALAVRAS)
  assert.equal(sobre.ok, false)
  assert.ok(sobre.erros.some((e) => /os cortes 1 e 2 se sobrepoem/.test(e)), sobre.erros.join(' | '))
  const vizinhos = conferirCortes(dados([corte(5, 29.9), corte(30, 60)]), PALAVRAS)
  assert.equal(vizinhos.ok, true, vizinhos.erros.join(' | '))
})

test('conferir: sem origem recusa, e nenhum corte sai', () => {
  const sem = dados([corte(5, 60)])
  delete sem.origem
  const r = conferirCortes(sem, PALAVRAS)
  assert.equal(r.ok, false)
  assert.ok(r.erros.some((e) => /falta o campo "origem"/.test(e)), r.erros.join(' | '))
  assert.equal(conferirCortes(dados([corte(5, 60)], { origem: 'outro' }), PALAVRAS).ok, false)
})

test('conferir: origem terceiro recusa e explica o porque', () => {
  const r = conferirCortes(dados([corte(5, 60)], { origem: 'terceiro' }), PALAVRAS)
  assert.equal(r.ok, false)
  assert.ok(r.erros.some((e) => /video e de terceiro: o corte nao sai/.test(e) && /autoriza/.test(e)), r.erros.join(' | '))
})

test('conferir: autorizado exige a autorizacao dizendo quem e onde', () => {
  const sem = conferirCortes(dados([corte(5, 60)], { origem: 'autorizado' }), PALAVRAS)
  assert.equal(sem.ok, false)
  assert.ok(sem.erros.some((e) => /pede o campo "autorizacao"/.test(e)), sem.erros.join(' | '))
  const com = conferirCortes(dados([corte(5, 60)], { origem: 'autorizado', autorizacao: 'o Joao, dono do canal, por WhatsApp' }), PALAVRAS)
  assert.equal(com.ok, true, com.erros.join(' | '))
  assert.match(resumo(com), /Video: autorizado \(o Joao, dono do canal, por WhatsApp\)/)
})

test('conferir: motivo com uma palavra so e campo vazio recusam', () => {
  const r = conferirCortes(dados([corte(5, 60, { motivo: 'bom', titulo: '' })]), PALAVRAS)
  assert.equal(r.ok, false)
  assert.ok(r.erros.some((e) => /corte 1: o "motivo" precisa/.test(e)), r.erros.join(' | '))
  assert.ok(r.erros.some((e) => /corte 1: falta o campo "titulo"/.test(e)), r.erros.join(' | '))
  const fimAntes = conferirCortes(dados([corte(60, 5)]), PALAVRAS)
  assert.ok(fimAntes.erros.some((e) => /fim \(5\) vem antes do inicio/.test(e)), fimAntes.erros.join(' | '))
})

test('conferir: lista boa sai com o resumo em linhas curtas, na ordem do cortes.json', () => {
  const r = conferirCortes(dados([corte(100, 160, { titulo: 'Segundo melhor' }), corte(5, 60, { titulo: 'Primeiro' })]), PALAVRAS)
  assert.equal(r.ok, true, r.erros.join(' | '))
  const t = resumo(r)
  assert.match(t, /^2 cortes conferidos\. Video: seu\./)
  assert.match(t, /^1\. 1:39 a 2:39 \(60 s\) Segundo melhor\. Gancho: "Primeira frase"$/m)
  assert.match(t, /^2\. 0:04 a 0:59 \(55 s\) Primeiro\./m)
})

test('conferir: linha de comando le a pasta, sai 0 com a lista boa e 1 com a recusada', () => {
  const d = mkdtempSync(join(tmpdir(), 'conferir-cortes-'))
  try {
    writeFileSync(join(d, 'palavras.json'), JSON.stringify(PALAVRAS))
    writeFileSync(join(d, 'cortes.json'), JSON.stringify(dados([corte(5, 60)])))
    const bom = spawnSync(process.execPath, [SCRIPT, d], { encoding: 'utf8' })
    assert.equal(bom.status, 0, bom.stderr)
    assert.match(bom.stdout, /1 cortes conferidos/)
    writeFileSync(join(d, 'cortes.json'), JSON.stringify(dados([corte(5, 60)], { origem: 'terceiro' })))
    const ruim = spawnSync(process.execPath, [SCRIPT, d], { encoding: 'utf8' })
    assert.ok(ruim.stdout.length > 0, 'canario: a recusa saiu')
    assert.equal(ruim.status, 1)
    assert.match(ruim.stdout, /Lista recusada:\n- o video e de terceiro/)
    const semArg = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' })
    assert.equal(semArg.status, 1)
    assert.match(semArg.stderr, /uso: node conferir-cortes\.mjs/)
  } finally {
    rmSync(d, { recursive: true, force: true })
  }
})
