import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { MARCA, RE_DIA as RE_DIA_AVISO, diaLocal as diaLocalAviso } from './aviso-fechamento.mjs'
import { diaLocal, diarioDeHoje, julgar, RE_DIA, TOLERANCIA_MIN } from './hora-diario.mjs'

const HOOK = fileURLToPath(new URL('./hora-diario.mjs', import.meta.url))

const p2 = n => String(n).padStart(2, '0')
const diaDe = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
const horaDe = d => `${p2(d.getHours())}:${p2(d.getMinutes())}`
// dia local n dias atras (0 = hoje) e hora local daqui a n minutos
const dia = n => { const d = new Date(); d.setDate(d.getDate() - n); return diaDe(d) }
const hora = n => horaDe(new Date(Date.now() + n * 60000))
// tres horas longe do relogio, nos dois sentidos da volta: sempre fora da folga
const ERRADA = () => hora(180)
const CERTA = () => hora(0)
// linha antiga do diario, quatro horas antes: longe do relogio, entao so passa se a trava a reconhece como antiga
const CEDO = hora(-240)
const L = (h, t) => `- ${h}, ${t}`

// projeto falso, sempre em mkdtemp; diarios = { 'AAAA-MM-DD.md': ['linha', ...] }
function montar(diarios = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'hora-diario-'))
  mkdirSync(join(dir, '_memoria', 'diario'), { recursive: true })
  for (const [nome, linhas] of Object.entries(diarios))
    writeFileSync(join(dir, '_memoria', 'diario', nome), `# ${nome.slice(0, 10)}\n\n${linhas.join('\n')}\n`)
  return dir
}
const caminho = (dir, nome) => join(dir, '_memoria', 'diario', nome)

function rodar(dir, entrada) {
  const env = { ...process.env, CLAUDE_PROJECT_DIR: dir }
  const stdin = typeof entrada === 'string' ? entrada : JSON.stringify({ cwd: dir, ...entrada })
  const r = spawnSync(process.execPath, [HOOK], { input: stdin, encoding: 'utf8', env })
  return { status: r.status, stderr: r.stderr, stdout: r.stdout }
}
const escrever = (dir, nome, content) => rodar(dir, { tool_name: 'Write', tool_input: { file_path: caminho(dir, nome), content } })
const editar = (dir, nome, old_string, new_string) => rodar(dir, { tool_name: 'Edit', tool_input: { file_path: caminho(dir, nome), old_string, new_string } })

const passou = r => assert.deepEqual([r.status, r.stderr, r.stdout], [0, '', ''])
function barrou(r) {
  assert.notEqual(r.stderr, '', 'canario: o recado nao veio vazio')
  assert.equal(r.status, 2, r.stderr)
  assert.match(r.stderr, /trava hora-diario/)
}

test('hora-diario 1: linha nova no diario de hoje com hora errada barra e diz a hora de agora', () => {
  const dir = montar()
  try {
    const r = escrever(dir, `${dia(0)}.md`, `# ${dia(0)}\n\n${L(ERRADA(), 'anuncio novo (a.md)')}\n`)
    barrou(r)
    const m = /Agora são (\d{2}:\d{2}), regrave a linha com essa hora/.exec(r.stderr)
    assert.ok(m, r.stderr)
    assert.match(r.stderr, /pra corrigir a hora de uma linha antiga, mantenha o texto dela igual/)
    const [h, min] = m[1].split(':').map(Number)
    const agora = new Date()
    const d = Math.abs(h * 60 + min - (agora.getHours() * 60 + agora.getMinutes()))
    assert.ok(Math.min(d, 1440 - d) <= 1, `a hora do recado (${m[1]}) e a do relogio`)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('hora-diario 2: linha nova no diario de hoje com hora certa passa', () => {
  const dir = montar({ [`${dia(0)}.md`]: [L(CEDO, 'abriu o dia')] })
  try {
    barrou(editar(dir, `${dia(0)}.md`, L(CEDO, 'abriu o dia'), `${L(CEDO, 'abriu o dia')}\n${L(ERRADA(), 'post')}`))
    passou(editar(dir, `${dia(0)}.md`, L(CEDO, 'abriu o dia'), `${L(CEDO, 'abriu o dia')}\n${L(CERTA(), 'post')}`))
    passou(escrever(dir, `${dia(0)}.md`, `# ${dia(0)}\n\n${L(CEDO, 'abriu o dia')}\n${L(CERTA(), 'post')}\n`))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('hora-diario 3: marca de fechamento e dispensada no diario de ontem passam', () => {
  const linhas = [L(CEDO, 'carrossel')]
  const dir = montar({ [`${dia(1)}.md`]: linhas, [`${dia(0)}.md`]: linhas })
  try {
    const marca = `${L(CEDO, 'carrossel')}\n${L(ERRADA(), MARCA)}`
    const dispensada = `${L(CEDO, 'carrossel')}\n${L(ERRADA(), `${MARCA} (dispensada)`)}`
    barrou(editar(dir, `${dia(0)}.md`, L(CEDO, 'carrossel'), marca))
    passou(editar(dir, `${dia(1)}.md`, L(CEDO, 'carrossel'), marca))
    passou(editar(dir, `${dia(1)}.md`, L(CEDO, 'carrossel'), dispensada))
    passou(escrever(dir, `${dia(1)}.md`, `# ${dia(1)}\n\n${dispensada}\n`))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('hora-diario 4: Edit que mexe em linha antiga sem trocar a hora passa', () => {
  // a hora errada sai uma vez so: chamada de novo, a virada do minuto trocaria a hora da linha reescrita
  const e = ERRADA()
  const velha = L(e, 'anuncio (a.md)')
  const outra = L(hora(-200), 'foto (b.md)')
  const dir = montar({ [`${dia(0)}.md`]: [velha, outra] })
  try {
    // a linha nova de verdade, junto da antiga intacta, barra
    barrou(editar(dir, `${dia(0)}.md`, `${velha}\n${outra}`, `${velha}\n${outra}\n${L(ERRADA(), 'post')}`))
    // texto da linha antiga trocado, hora igual, e a vizinha intacta: passa
    passou(editar(dir, `${dia(0)}.md`, `${velha}\n${outra}`, `${L(e, 'anuncio novo (a.md)')}\n${outra}`))
    // hora e texto da antiga trocados juntos: e linha nova, e a hora errada barra
    barrou(editar(dir, `${dia(0)}.md`, velha, L(hora(-90), 'post de hoje')))
    // so a hora da antiga corrigida, texto igual: e correcao e passa
    passou(editar(dir, `${dia(0)}.md`, velha, L(hora(-90), 'anuncio (a.md)')))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('hora-diario 5: Write do arquivo inteiro com as linhas antigas e uma nova certa passa', () => {
  const antigas = [L(hora(-300), 'catalogo'), L(ERRADA(), 'anuncio')]
  const dir = montar({ [`${dia(0)}.md`]: antigas })
  try {
    const base = `# ${dia(0)}\n\n${antigas.join('\n')}\n`
    barrou(escrever(dir, `${dia(0)}.md`, `${base}${L(ERRADA(), 'post')}\n`))
    passou(escrever(dir, `${dia(0)}.md`, `${base}${L(CERTA(), 'post')}\n`))
    // o mesmo em CRLF: a linha antiga com o CR no fim segue sendo antiga
    passou(escrever(dir, `${dia(0)}.md`, `${base}${L(CERTA(), 'post')}\n`.replace(/\n/g, '\r\n')))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('hora-diario 6: diario <hoje>-<origem>.md e conferido igual', () => {
  const nome = `${dia(0)}-maquina2.md`
  const dir = montar({ [nome]: [L(CEDO, 'abriu')] })
  try {
    barrou(editar(dir, nome, L(CEDO, 'abriu'), `${L(CEDO, 'abriu')}\n${L(ERRADA(), 'post')}`))
    passou(editar(dir, nome, L(CEDO, 'abriu'), `${L(CEDO, 'abriu')}\n${L(CERTA(), 'post')}`))
    // MultiEdit tambem: as edicoes em sequencia, a segunda sobre o que a primeira deixou
    barrou(rodar(dir, { tool_name: 'MultiEdit', tool_input: { file_path: caminho(dir, nome), edits: [
      { old_string: 'abriu', new_string: 'abriu o dia' }, { old_string: L(CEDO, 'abriu o dia'), new_string: `${L(CEDO, 'abriu o dia')}\n${L(ERRADA(), 'post')}` }] } }))
    // arquivo fora do diario passa
    passou(rodar(dir, { tool_name: 'Write', tool_input: { file_path: join(dir, '_contexto', `${dia(0)}.md`), content: L(ERRADA(), 'x') } }))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('hora-diario 7: entrada quebrada ou erro interno libera', () => {
  const dir = montar()
  try {
    const conteudo = L(ERRADA(), 'post')
    barrou(escrever(dir, `${dia(0)}.md`, conteudo))
    passou(rodar(dir, 'isto nao e json'))
    passou(rodar(dir, ''))
    passou(rodar(dir, { tool_name: 'Write', tool_input: null }))
    // o diario de hoje e uma pasta: ler da erro, e a trava libera
    mkdirSync(caminho(dir, `${dia(0)}.md`))
    passou(escrever(dir, `${dia(0)}.md`, conteudo))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// a folga vale pros dois lados e na virada da meia-noite conta a distancia de verdade
test('hora-diario 8: folga de 5 minutos pros dois lados e na virada da meia-noite', () => {
  const ent = (agora, h) => ({ tool_name: 'Edit', cwd: '/p', tool_input: { file_path: `/p/_memoria/diario/${diaDe(agora)}.md`, old_string: '', new_string: L(h, 'x') } })
  const dez = new Date(2026, 11, 4, 10, 0)
  assert.equal(TOLERANCIA_MIN, 5)
  for (const h of ['10:05', '09:55', '10:00']) assert.equal(julgar(ent(dez, h), dez, {}), '', h)
  for (const h of ['10:06', '09:54', '25:00', '10:60']) assert.notEqual(julgar(ent(dez, h), dez, {}), '', h)
  const quase = new Date(2026, 11, 4, 23, 58)
  assert.equal(julgar(ent(quase, '00:02'), quase, {}), '')
  assert.notEqual(julgar(ent(quase, '00:04'), quase, {}), '')
  const virou = new Date(2026, 11, 5, 0, 1)
  assert.equal(julgar(ent(virou, '23:57'), virou, {}), '')
  assert.notEqual(julgar(ent(virou, '23:55'), virou, {}), '')
})

// comum do Codex: o Edit em pedaco se confere pelo diario montado, nunca pelo pedaco solto
test('hora-diario 9: Edit em pedaco confere a linha inteira montada', () => {
  const dir = montar({ [`${dia(0)}.md`]: [L(CEDO, 'ligou fornecedor'), 'xx, post solto'] })
  try {
    // o pedaco "- HH:MM" sozinho nao parece linha do diario, mas monta uma linha nova com a hora errada
    barrou(editar(dir, `${dia(0)}.md`, 'xx', `- ${ERRADA()}`))
    // so a hora da linha antiga trocada pelo pedaco: correcao, passa
    passou(editar(dir, `${dia(0)}.md`, CEDO, hora(-90)))
    // so o texto da linha antiga trocado pelo pedaco: mesma hora, passa
    passou(editar(dir, `${dia(0)}.md`, 'ligou fornecedor', 'ligou pro fornecedor'))
    // replace_all monta duas linhas novas a partir do mesmo pedaco
    barrou(rodar(dir, { tool_name: 'Edit', tool_input: { file_path: caminho(dir, `${dia(0)}.md`), old_string: 'xx', new_string: `- ${ERRADA()}`, replace_all: true } }))
    // trecho que o arquivo nao tem: a Edit falha sozinha, a trava nao barra
    passou(editar(dir, `${dia(0)}.md`, 'nao existe aqui', L(ERRADA(), 'post')))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// revisao interna: corrigir a hora de uma linha antiga e correcao, e 9:05 e 09:05 sao a mesma hora
test('hora-diario 10: corrigir a hora de linha antiga passa, e 9:05 vira 09:05 sem barrar', () => {
  const dir = montar({ [`${dia(0)}.md`]: [L(CEDO, 'ligou fornecedor'), '- 9:05, conferiu estoque'] })
  try {
    barrou(editar(dir, `${dia(0)}.md`, L(CEDO, 'ligou fornecedor'), `${L(CEDO, 'ligou fornecedor')}\n${L(hora(-90), 'ligou outro')}`))
    passou(editar(dir, `${dia(0)}.md`, L(CEDO, 'ligou fornecedor'), L(hora(-90), 'ligou fornecedor')))
    passou(editar(dir, `${dia(0)}.md`, '- 9:05, conferiu estoque', '- 09:05, conferiu estoque (e.md)'))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// comum do Codex: o caminho se resolve antes da conferencia
test('hora-diario 11: caminho com ./ e .. e conferido como o diario', () => {
  const dir = montar({ [`${dia(0)}.md`]: [L(CEDO, 'abriu')] })
  try {
    const conteudo = `${L(CEDO, 'abriu')}\n${L(ERRADA(), 'post')}\n`
    for (const p of [`${dir}/_memoria/diario/./${dia(0)}.md`, `${dir}/_memoria/x/../diario/${dia(0)}.md`, `_memoria/diario/./${dia(0)}.md`])
      barrou(rodar(dir, { tool_name: 'Write', tool_input: { file_path: p, content: conteudo } }))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('hora-diario 12: _MEMORIA/DIARIO e o diario no Windows e outra pasta fora dele', () => {
  assert.equal(diarioDeHoje(`/p/_MEMORIA/DIARIO/${dia(0)}.md`, dia(0), 'win32'), `${dia(0)}.md`)
  assert.equal(diarioDeHoje(`/p/_MEMORIA/DIARIO/${dia(0)}.md`, dia(0), 'linux'), null)
  assert.equal(diarioDeHoje(`/p/_memoria/diario/${dia(0)}.md`, dia(0), 'linux'), `${dia(0)}.md`)
  // final do Codex: no Windows o nome do arquivo tambem nao diferencia maiuscula; no Linux, como o disco, diferencia
  assert.equal(diarioDeHoje(`/p/_memoria/diario/${dia(0)}.MD`, dia(0), 'win32'), `${dia(0)}.md`)
  assert.equal(diarioDeHoje(`/p/_memoria/diario/${dia(0)}.MD`, dia(0), 'linux'), null)
})

// final do Codex: a linha antiga duplicada e uma ocorrencia nova, e a hora dela se confere
test('hora-diario 15: duplicar linha antiga com hora errada barra, e reescrever a mesma linha uma vez passa', () => {
  const velha = L(CEDO, 'conferiu pedidos')
  const dir = montar({ [`${dia(0)}.md`]: [velha] })
  try {
    passou(editar(dir, `${dia(0)}.md`, velha, velha))
    passou(escrever(dir, `${dia(0)}.md`, `# ${dia(0)}\n\n${velha}\n`))
    barrou(editar(dir, `${dia(0)}.md`, velha, `${velha}\n${velha}`))
    barrou(escrever(dir, `${dia(0)}.md`, `# ${dia(0)}\n\n${velha}\n${velha}\n`))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// caso marcado: so cobrado no Windows, onde a pasta nao diferencia maiuscula
test('hora-diario 13: no Windows, Write em _MEMORIA/DIARIO barra', { skip: process.platform !== 'win32' && 'so no Windows' }, () => {
  const dir = montar()
  try {
    barrou(rodar(dir, { tool_name: 'Write', tool_input: { file_path: `${dir}/_MEMORIA/DIARIO/${dia(0)}.md`, content: L(ERRADA(), 'post') } }))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// a regra do nome e o dia sao copias das do aviso-fechamento.mjs: as duas tem de concordar
test('hora-diario 14: o RE_DIA e o diaLocal concordam com os do aviso-fechamento', () => {
  const nomes = ['2026-12-04.md', '2026-12-04-dono.md', '2026-12-04-maquina-2.md', '2026-12-04-Maquina.md', '2026-12-4.md', '2026-12-04.txt', 'notas.md', '2026-12-04-.md', '2026-12-04_x.md']
  const casam = nomes.map(n => RE_DIA.exec(n)?.slice(0, 3) ?? null)
  assert.ok(casam.some(Boolean) && casam.some(c => !c), 'canario: tem nome aceito e recusado')
  assert.deepEqual(casam, nomes.map(n => RE_DIA_AVISO.exec(n)?.slice(0, 3) ?? null))
  for (const d of [new Date(2026, 0, 1, 0, 0), new Date(2026, 11, 31, 23, 59), new Date()]) assert.equal(diaLocal(d), diaLocalAviso(d))
})
