// 5.78, bloco B: o /agendar confere o Claude Code como o agendador vai procurar, sem o EXECPATH da extensao.
// Rodar: node --test --test-reporter=tap .claude/skills/agendar/scripts/conferir-claude.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { fileURLToPath } from 'node:url'
import { conferir, ambienteDoAgendador, PATH_DO_LAUNCHD } from './conferir-claude.mjs'

const SCRIPT = fileURLToPath(new URL('./conferir-claude.mjs', import.meta.url))
const pasta = () => mkdtempSync(join(tmpdir(), 'conferir-claude-'))
// o disco de verdade, mas so dentro da casa temporaria: no Mac o acharClaude olha /opt/homebrew/bin e /usr/local/bin,
// e um Claude instalado ali faria o teste depender da maquina (revisao interna da 5.78)
const soNaCasa = (casa) => (p) => p.startsWith(casa) && existsSync(p)

// um claude de verdade no disco (o arquivo existe), na pasta que o EXECPATH apontaria
function exePlantado(dir) {
  const bin = join(dir, 'extensao', 'native-binary')
  mkdirSync(bin, { recursive: true })
  const exe = join(bin, process.platform === 'win32' ? 'claude.exe' : 'claude')
  writeFileSync(exe, '')
  return exe
}

test('5.78 B: com o EXECPATH apontando pra um claude que existe e nada mais, sai FALTA (o agendador nao ve a extensao)', async () => {
  const casa = pasta()
  try {
    const exe = exePlantado(casa)
    // canario: o mesmo arquivo seria achado se o EXECPATH valesse
    const { acharClaude } = await import('../../../hooks/lib/claude-filho.mjs')
    assert.equal(acharClaude({ env: { CLAUDE_CODE_EXECPATH: exe, PATH: '' }, casa }).comando, exe, 'canario: o EXECPATH acharia')
    const r = await conferir({ env: { CLAUDE_CODE_EXECPATH: exe, claude_code_execpath: exe, PATH: '', HOME: '', APPDATA: '' }, casa, existe: soNaCasa(casa) })
    assert.deepEqual(r, { achou: false, logado: false })
  } finally { rmSync(casa, { recursive: true, force: true }) }
})

test('5.78 B: claude na pasta do instalador nativo (.local/bin) e login da assinatura sai OK e LOGADO', async () => {
  const casa = pasta()
  try {
    const bin = join(casa, '.local', 'bin')
    mkdirSync(bin, { recursive: true })
    writeFileSync(join(bin, process.platform === 'win32' ? 'claude.exe' : 'claude'), '')
    const vistos = []
    const lerStatus = async ({ claude }) => { vistos.push(claude.comando); return { status: 0, authMethod: 'claude.ai' } }
    assert.deepEqual(await conferir({ env: { PATH: '' }, casa, lerStatus }), { achou: true, logado: true })
    assert.ok(vistos[0].startsWith(bin), 'o status rodou o claude achado: ' + vistos[0])
    // login por chave de API conta como sem login da assinatura
    assert.deepEqual(await conferir({ env: { PATH: '' }, casa, lerStatus: async () => ({ status: 0, authMethod: 'api_key' }) }), { achou: true, logado: false })
  } finally { rmSync(casa, { recursive: true, force: true }) }
})

test('5.78 B: --login roda o auth login pelo caminho achado, nunca pelo nome claude', async () => {
  const casa = pasta()
  try {
    const bin = join(casa, '.local', 'bin')
    mkdirSync(bin, { recursive: true })
    writeFileSync(join(bin, process.platform === 'win32' ? 'claude.exe' : 'claude'), '')
    let logou = false
    const chamadas = []
    const executar = (comando, args) => {
      chamadas.push([comando, ...args])
      logou = true
      const f = new EventEmitter()
      f.stdin = { on() {}, end() {} }
      f.stdout = new EventEmitter(); f.stderr = new EventEmitter()
      setImmediate(() => f.emit('close', 0))
      return f
    }
    const lerStatus = async () => ({ status: 0, authMethod: logou ? 'claude.ai' : undefined })
    assert.deepEqual(await conferir({ env: { PATH: '' }, casa, lerStatus, executar, login: true }), { achou: true, logado: true })
    assert.equal(chamadas.length, 1)
    assert.ok(chamadas[0][0].startsWith(bin), 'login pelo caminho achado: ' + chamadas[0][0])
    assert.deepEqual(chamadas[0].slice(1), ['auth', 'login', '--claudeai'])
  } finally { rmSync(casa, { recursive: true, force: true }) }
})

test('5.78 B: o ambiente do agendador tira o EXECPATH e as variaveis de cobranca, e a tela so mostra palavra', () => {
  const isca = 'isca-' + 'conferir-' + process.pid
  const env = ambienteDoAgendador({ CLAUDE_CODE_EXECPATH: 'x', Claude_Code_ExecPath: 'y', ANTHROPIC_API_KEY: isca, CLAUDE_CODE_OAUTH_TOKEN: isca, PATH: '/bin' }, 'win32')
  assert.deepEqual(env, { PATH: '/bin' })
  // no Mac o PATH da conversa (com a pasta do nvm do .zshrc) vira o do launchd
  assert.deepEqual(ambienteDoAgendador({ Path: '/Users/a/.nvm/versions/node/v22/bin:/usr/bin', CLAUDE_CODE_EXECPATH: 'x' }, 'darwin'), { PATH: PATH_DO_LAUNCHD })
  // rodando direto com PATH e casa vazios: a saida e uma palavra por linha, sem caminho nem isca
  const casa = pasta()
  try {
    const r = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8', env: { PATH: '', HOME: casa, USERPROFILE: casa, APPDATA: '', ANTHROPIC_API_KEY: isca, SystemRoot: process.env.SystemRoot ?? '' } })
    assert.notEqual(r.stdout.trim(), '', 'canario: o script imprimiu alguma coisa ' + r.stderr)
    for (const linha of r.stdout.trim().split(/\r?\n/)) assert.ok(['OK', 'FALTA', 'LOGADO', 'SEM-LOGIN'].includes(linha), 'linha fora da lista: ' + linha)
    assert.equal(r.stdout.includes(isca) || r.stderr.includes(isca), false)
  } finally { rmSync(casa, { recursive: true, force: true }) }
})

test('5.108 C: login perto de vencer devolve os dias, longe nao, e o --login renova nesse caso', async () => {
  const casa = pasta()
  try {
    const bin = join(casa, '.local', 'bin')
    mkdirSync(bin, { recursive: true })
    writeFileSync(join(bin, process.platform === 'win32' ? 'claude.exe' : 'claude'), '')
    const agora = () => new Date('2026-12-24T12:00:00Z')
    let vence = '2026-12-30T13:00:00Z', logins = 0
    const lerStatus = async () => ({ status: 0, authMethod: 'claude.ai', loginExpiresAt: vence })
    const executar = () => {
      logins++; vence = '2027-01-24T12:00:00Z'
      const f = new EventEmitter()
      f.stdin = { on() {}, end() {} }; f.stdout = new EventEmitter(); f.stderr = new EventEmitter()
      setImmediate(() => f.emit('close', 0))
      return f
    }
    const op = { env: { PATH: '' }, casa, lerStatus, executar, agora }
    assert.deepEqual(await conferir(op), { achou: true, logado: true, venceEm: 6 })
    assert.equal(logins, 0, 'sem o --login nada abre')
    assert.deepEqual(await conferir({ ...op, login: true }), { achou: true, logado: true })
    assert.equal(logins, 1)
    assert.deepEqual(await conferir({ ...op, login: true }), { achou: true, logado: true })
    assert.equal(logins, 1, 'login longe do fim nao abre a janela')
  } finally { rmSync(casa, { recursive: true, force: true }) }
})
