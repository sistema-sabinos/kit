// Qual editor abre o arquivo das chaves, em que lugar dele, e se o terminal volta. O programa e de mentira em todo teste
// (nenhum VS Code, Bloco de Notas ou Editor de Texto abre): o subir de verdade so roda com o proprio node.
// Rodar: node --test editor.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, delimiter, join } from 'node:path'
import { setTimeout as esperar } from 'node:timers/promises'
import { abrirNoEditor, subir } from './editor.mjs'

const ARQUIVO = join(tmpdir(), 'Loja & Cia', '.env')
const DO_VSCODE = 'claude-vscode'

// guarda o que foi chamado; abre diz quais programas conseguem abrir
function chamar({ entrada = '', plataforma = 'win32', code = false, abre = () => true } = {}) {
  const chamadas = []
  const abriu = abrirNoEditor(ARQUIVO, {
    linha: 13, coluna: 16,
    env: { CLAUDE_CODE_ENTRYPOINT: entrada, PATH: ['outra', '', 'bin do code'].map(p => p && join(tmpdir(), p)).join(delimiter) },
    plataforma,
    existe: f => code && f === join(tmpdir(), 'bin do code', plataforma === 'win32' ? 'code.cmd' : 'code'),
    abrir: (comando, args, opcoes = {}) => { chamadas.push({ comando, args, opcoes }); return abre(comando) },
  })
  return { abriu, chamadas }
}

test('editor: dentro do VS Code, e com o code no PATH, abre na janela que a pessoa ja usa, com o cursor no lugar de colar', () => {
  const mac = chamar({ entrada: DO_VSCODE, plataforma: 'darwin', code: true })
  assert.equal(mac.abriu, 'VS Code')
  assert.deepEqual(mac.chamadas, [{ comando: join(tmpdir(), 'bin do code', 'code'), args: ['-r', '-g', `${ARQUIVO}:13:16`], opcoes: {} }])
  // no Windows o code e um .cmd, que so sobe pelo shell: a linha vai inteira, com os dois caminhos entre aspas
  const win = chamar({ entrada: DO_VSCODE, code: true })
  assert.equal(win.abriu, 'VS Code')
  assert.deepEqual(win.chamadas, [{ comando: `"${join(tmpdir(), 'bin do code', 'code.cmd')}" -r -g "${ARQUIVO}:13:16"`, args: [], opcoes: { shell: true } }])
})

// o TextEdit se chama Editor de Texto no Mac em portugues: e esse o nome que a pessoa ve
test('editor: sem o code, ou fora do VS Code, vai pro Bloco de Notas no Windows e pro Editor de Texto no Mac', () => {
  const casos = [{ entrada: DO_VSCODE, code: false }, { entrada: 'claude-desktop', code: true }, { entrada: '', code: true }]
  for (const caso of casos) {
    const win = chamar(caso)
    assert.equal(win.abriu, 'Bloco de Notas', JSON.stringify(caso))
    assert.deepEqual(win.chamadas, [{ comando: 'notepad.exe', args: [ARQUIVO], opcoes: { fica: true } }])
    const mac = chamar({ ...caso, plataforma: 'darwin' })
    assert.equal(mac.abriu, 'Editor de Texto', JSON.stringify(caso))
    assert.deepEqual(mac.chamadas, [{ comando: 'open', args: ['-a', 'TextEdit', ARQUIVO], opcoes: {} }])
  }
})

test('editor: code que falha passa a vez pro outro, e sem nenhum que abra a resposta e null', () => {
  const semCode = chamar({ entrada: DO_VSCODE, code: true, abre: c => c === 'notepad.exe' })
  assert.equal(semCode.abriu, 'Bloco de Notas')
  assert.equal(semCode.chamadas.length, 2, 'canario: o code foi tentado antes')
  assert.equal(chamar({ entrada: DO_VSCODE, code: true, plataforma: 'darwin', abre: c => c === 'open' }).abriu, 'Editor de Texto')
  for (const plataforma of ['win32', 'darwin']) assert.equal(chamar({ entrada: DO_VSCODE, plataforma, code: true, abre: () => false }).abriu, null, plataforma)
  const linux = chamar({ plataforma: 'linux' })
  assert.deepEqual([linux.abriu, linux.chamadas], [null, []])
})

test('editor: subir diz a verdade: programa que nao existe ou que sai com erro nao abriu nada', () => {
  assert.equal(subir(process.execPath, ['-e', '']), true)
  assert.equal(subir(process.execPath, ['-e', 'process.exit(3)']), false)
  assert.equal(subir('programa-que-nao-existe', []), false)
  assert.equal(subir('programa-que-nao-existe', [], { fica: true }), false)
})

// O comando roda como a IA roda, com a saida num cano: se o programa herdasse a saida, o cano so fecharia junto com ele, e a
// conversa ficaria presa ate a pessoa fechar o Bloco de Notas. O programa de mentira so termina depois que o teste criar o
// arquivo "pode", o que vem antes de qualquer conferencia: teste que reprova nao deixa ele aberto
test('editor: o Bloco de Notas fica aberto e o terminal volta na hora', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'editor-'))
  try {
    const pode = join(dir, 'pode'), fim = join(dir, 'fim')
    const espera = 'const fs = require("fs"); setInterval(() => { if (fs.existsSync(process.argv[1])) { fs.writeFileSync(process.argv[2], ""); process.exit() } }, 20); setTimeout(process.exit, 60000)'
    const chamada = `import { subir } from ${JSON.stringify(new URL('./editor.mjs', import.meta.url).href)}
      console.log(subir(process.execPath, ['-e', ...process.argv.slice(1)], { fica: true }))`
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', chamada, espera, pode, fim], { encoding: 'utf8', timeout: 30_000 })
    const cedo = existsSync(fim)
    writeFileSync(pode, '')
    for (let i = 0; i < 1500 && !existsSync(fim); i++) await esperar(20)
    assert.equal(r.error, undefined, 'o terminal ficou preso no programa aberto')
    assert.equal(r.stdout.trim(), 'true', `nao subiu: ${r.stderr}`)
    assert.ok(!cedo, `canario: ${basename(fim)} so nasce depois`)
    assert.ok(existsSync(fim), 'o programa morreu junto com a chamada')
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }) }
})
