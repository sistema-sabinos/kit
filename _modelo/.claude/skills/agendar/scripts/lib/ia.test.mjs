// Testes da IA do robo, sem chamar a IA de verdade: um claude falso (script node) faz o papel
// do claude, anota o que recebeu (argumentos, ambiente e entrada padrao) e responde.
// Rodar: node --test ia.test.mjs
import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, win32 } from 'node:path'
import { chamarIa, diasDoLogin, loginVencendo, acharClaude, ambienteDoFilho, lerStatusPadrao, pastaNeutra, FRASE_FORA_DA_ASSINATURA, VARIAVEIS_FORA, ARGS_IA } from './ia.mjs'

const FALSO = `
import { writeFileSync, readFileSync } from 'node:fs'
const args = process.argv.slice(2)
const pasta = process.env.FALSO_PASTA
if (args[0] === 'auth') {
  writeFileSync(pasta + '/status.json', JSON.stringify({ args, env: process.env }))
  process.stdout.write(JSON.stringify({ loggedIn: true, authMethod: process.env.FALSO_AUTH || 'claude.ai' }))
  process.exit(Number(process.env.FALSO_STATUS || 0))
}
let entrada = ''
process.stdin.on('data', (d) => { entrada += d })
process.stdin.on('end', () => {
  writeFileSync(pasta + '/chamada.json', JSON.stringify({ args, env: process.env, entrada, pid: process.pid }))
  // dorme mais que o prazo do teste e sai sozinho depois: sem o kill, o teste reprova sem travar
  if (process.env.FALSO_DORME) { setTimeout(() => process.exit(0), 20000); return }
  process.stdout.write(JSON.stringify({ type: 'result', is_error: false, result: 'resposta: ' + entrada.length }))
})
`

function falso(envExtra = {}) {
  const pasta = mkdtempSync(join(tmpdir(), 'ia-'))
  const script = join(pasta, 'claude-falso.mjs')
  writeFileSync(script, FALSO)
  const chamadas = []
  // spy no spawn de verdade: guarda comando, argumentos e opcoes de cada filho
  const executar = (cmd, args, opts) => { chamadas.push({ cmd, args, opts }); return spawn(cmd, args, opts) }
  return {
    pasta, chamadas, executar,
    achar: () => ({ comando: process.execPath, antes: [script] }),
    envBase: { ...process.env, FALSO_PASTA: pasta, ...envExtra },
    lido: (nome) => JSON.parse(readFileSync(join(pasta, nome), 'utf8')),
    limpar: () => rmSync(pasta, { recursive: true, force: true }),
  }
}

test('5.75 C: authMethod fora do claude.ai recusa com a frase e nunca chama a IA', async () => {
  // oauth_token (o token do claude setup-token) e da assinatura: aceito desde a 5.75 C2
  for (const authMethod of ['api_key', 'api_key_helper', 'third_party', 'none', undefined]) {
    let chamou = 0
    const executar = () => { chamou++; throw new Error('nao podia chamar') }
    await assert.rejects(
      chamarIa('oi', { executar, achar: () => ({ comando: 'claude', antes: [] }), lerStatus: async () => ({ status: 0, authMethod }) }),
      (e) => e.message === FRASE_FORA_DA_ASSINATURA,
      String(authMethod),
    )
    assert.equal(chamou, 0, String(authMethod))
  }
})

test('5.75 C: status do login saindo 1 (ou quebrando) recusa, mesmo dizendo claude.ai', async () => {
  for (const lerStatus of [async () => ({ status: 1, authMethod: 'claude.ai' }), async () => { throw new Error('sem claude') }]) {
    let chamou = 0
    await assert.rejects(
      chamarIa('oi', { executar: () => { chamou++ }, achar: () => ({ comando: 'claude', antes: [] }), lerStatus }),
      (e) => e.message === FRASE_FORA_DA_ASSINATURA,
    )
    assert.equal(chamou, 0)
  }
  // com o claude falso de verdade: auth status sai 1
  const f = falso({ FALSO_STATUS: '1' })
  try {
    await assert.rejects(chamarIa('oi', { executar: f.executar, achar: f.achar, envBase: f.envBase }), (e) => e.message === FRASE_FORA_DA_ASSINATURA)
    assert.equal(f.chamadas.length, 1, 'so o auth status rodou')
    assert.deepEqual(f.chamadas[0].args.slice(1), ['auth', 'status', '--json'])
    assert.equal(existsSync(join(f.pasta, 'chamada.json')), false)
  } finally { f.limpar() }
  // e o lerStatusPadrao le o authMethod do JSON
  const g = falso({ FALSO_AUTH: 'api_key' })
  try {
    const st = await lerStatusPadrao({ claude: g.achar(), env: g.envBase, cwd: g.pasta, executar: g.executar })
    assert.deepEqual(st, { status: 0, authMethod: 'api_key', loginExpiresAt: null })
  } finally { g.limpar() }
})

test('5.75 C: o filho roda sem as 4 variaveis da chave, vindas do sistema ou do .env, e a isca nunca aparece', async () => {
  const isca = 'isca-' + 'falsa-' + process.pid
  const iscas = { ANTHROPIC_API_KEY: isca, anthropic_auth_token: isca, CLAUDE_CODE_USE_BEDROCK: isca, Claude_Code_Use_Vertex: isca }
  const f = falso(iscas)
  try {
    // o .env do projeto com a mesma isca: nada dele entra no filho
    writeFileSync(join(f.pasta, '.env'), Object.entries(iscas).map(([k, v]) => `${k}=${v}`).join('\n') + '\n')
    const texto = await chamarIa('rascunhe', { executar: f.executar, achar: f.achar, envBase: f.envBase, cwd: f.pasta })
    assert.equal(texto, 'resposta: 8')
    assert.equal(texto.includes(isca), false)
    for (const nome of ['status.json', 'chamada.json']) {
      const bruto = readFileSync(join(f.pasta, nome), 'utf8')
      assert.ok(bruto.length > 100, 'canario: o falso gravou o ambiente')
      assert.ok(bruto.includes('FALSO_PASTA'), 'canario: o ambiente do filho veio')
      assert.equal(bruto.includes(isca), false, `${nome} recebeu a isca`)
      const nomes = Object.keys(JSON.parse(bruto).env).map((k) => k.toUpperCase())
      for (const v of VARIAVEIS_FORA) assert.equal(nomes.includes(v), false, `${nome} recebeu ${v}`)
    }
    // canario: sem a retirada, a isca chegaria
    assert.equal(JSON.stringify(f.envBase).includes(isca), true)
    assert.equal(JSON.stringify(ambienteDoFilho(f.envBase)).includes(isca), false)
    // na recusa a isca tambem nao aparece no erro
    const g = falso({ ...iscas, FALSO_AUTH: 'api_key' })
    try {
      await assert.rejects(chamarIa('oi', { executar: g.executar, achar: g.achar, envBase: g.envBase }), (e) => !String(e.message + e.stack).includes(isca))
    } finally { g.limpar() }
  } finally { f.limpar() }
})

test('5.75 C: sem shell, pedido pela entrada padrao e nunca nos argumentos, sem ferramenta e sem modelo', async () => {
  const f = falso()
  const pedido = 'responda "isso" & aquilo | mais; e o resto %PATH% $HOME'
  try {
    await chamarIa(pedido, { executar: f.executar, achar: f.achar, envBase: f.envBase, cwd: f.pasta })
    assert.equal(f.chamadas.length, 2)
    for (const c of f.chamadas) {
      assert.equal(c.opts.shell, false)
      assert.equal(c.args.some((a) => a.includes('isso')), false, 'o pedido foi pros argumentos')
    }
    const chamada = f.lido('chamada.json')
    assert.equal(chamada.entrada, pedido)
    assert.deepEqual(chamada.args, ARGS_IA)
    assert.deepEqual(ARGS_IA.slice(ARGS_IA.indexOf('--tools'), ARGS_IA.indexOf('--tools') + 2), ['--tools', ''])
    assert.deepEqual(ARGS_IA.slice(ARGS_IA.indexOf('--disallowedTools'), ARGS_IA.indexOf('--disallowedTools') + 2), ['--disallowedTools', 'mcp__*'])
    assert.equal(ARGS_IA.includes('--model'), false)
  } finally { f.limpar() }
})

test('5.75 C: sem cwd, o filho roda na pasta neutra pelo caminho longo, nunca o 8.3 com ~', async () => {
  const f = falso()
  try {
    await chamarIa('oi', { executar: f.executar, achar: f.achar, envBase: f.envBase })
    for (const c of f.chamadas) {
      assert.equal(c.opts.cwd, pastaNeutra())
      assert.equal(c.opts.cwd.includes('~'), false, c.opts.cwd)
    }
  } finally { f.limpar() }
})

test('5.75 C: no prazo o filho e morto e a chamada lanca', async () => {
  const f = falso({ FALSO_DORME: '1' })
  try {
    let erro
    try { await chamarIa('oi', { executar: f.executar, achar: f.achar, envBase: f.envBase, prazoMs: 1500 }) } catch (e) { erro = e }
    assert.ok(erro, 'a chamada tinha que lancar')
    assert.match(erro.message, /passou do prazo de 2 s/)
    assert.equal(erro.prazo, true)
    const { pid } = f.lido('chamada.json')
    await new Promise((res) => setTimeout(res, 300))
    assert.throws(() => process.kill(pid, 0), 'o filho continuou vivo')
  } finally { f.limpar() }
})

test('5.75 C: resposta com erro ou fora do formato vira erro, e pedido vazio nem chama', async () => {
  const lerStatus = async () => ({ status: 0, authMethod: 'claude.ai' })
  const achar = () => ({ comando: 'x', antes: [] })
  await assert.rejects(chamarIa('  ', { lerStatus, achar, executar: () => { throw new Error('chamou') } }), /veio vazio/)
  await assert.rejects(chamarIa('oi', { lerStatus, achar, prazoMs: 0, executar: () => { throw new Error('chamou') } }), /não tem mais prazo/)
})

test('5.75 C: acha o claude no Windows (exe, ou o cli.js do npm pelo node) e no Mac pelas pastas de instalacao', () => {
  const tem = (lista) => (p) => lista.includes(p)
  // caminhos do Windows montados pelo win32.join a partir da unidade, sem caminho chumbado
  const w = (...p) => win32.join('C:' + win32.sep, ...p)
  const env = { Path: [w('npm'), w('outra')].join(';') }
  const casa = w('Users', 'a')
  const cli = w('npm', 'node_modules', '@anthropic-ai', 'claude-code', 'cli.js')
  assert.deepEqual(
    acharClaude({ env, plataforma: 'win32', casa, existe: tem([w('Users', 'a', '.local', 'bin', 'claude.exe')]) }),
    { comando: w('Users', 'a', '.local', 'bin', 'claude.exe'), antes: [] },
  )
  assert.deepEqual(
    acharClaude({ env, plataforma: 'win32', casa, node: w('node.exe'), existe: tem([w('npm', 'claude.cmd'), cli]) }),
    { comando: w('node.exe'), antes: [cli] },
  )
  // .cmd sozinho o spawn sem shell nao roda: nao serve
  assert.throws(() => acharClaude({ env, plataforma: 'win32', casa, existe: tem([w('npm', 'claude.cmd')]) }), /não achei o Claude Code/)
  assert.deepEqual(
    acharClaude({ env: { PATH: '/usr/bin:/bin' }, plataforma: 'darwin', casa: '/Users/a', existe: tem(['/Users/a/.local/bin/claude']) }),
    { comando: '/Users/a/.local/bin/claude', antes: [] },
  )
  // nesta maquina (Windows ou Mac de quem roda a suite) o claude de verdade e achado
  if (process.platform === 'win32' || process.platform === 'darwin') {
    let achado
    try { achado = acharClaude() } catch {}
    if (achado) assert.ok(existsSync(achado.comando), achado.comando)
  }
})

test('5.75 C2: acha o bin/claude.exe do pacote npm de hoje, pelo PATH ou pela pasta padrao do APPDATA, e o cli.js segue valendo', () => {
  const tem = (lista) => (p) => lista.includes(p)
  const w = (...p) => win32.join('C:' + win32.sep, ...p)
  const casa = w('Users', 'a')
  const exeDo = (...pasta) => w(...pasta, 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe')
  const cliDo = (...pasta) => w(...pasta, 'node_modules', '@anthropic-ai', 'claude-code', 'cli.js')
  const env = { Path: [w('npm'), w('outra')].join(';') }
  // pelo PATH, onde mora o claude.cmd: o exe do pacote, rodado direto (sem node na frente)
  assert.deepEqual(
    acharClaude({ env, plataforma: 'win32', casa, node: w('node.exe'), existe: tem([w('npm', 'claude.cmd'), exeDo('npm'), cliDo('npm')]) }),
    { comando: exeDo('npm'), antes: [] },
  )
  // PATH curto do agendador, sem o npm: a pasta padrao %APPDATA%\npm
  const appdata = w('Users', 'a', 'AppData', 'Roaming')
  assert.deepEqual(
    acharClaude({ env: { PATH: w('Windows'), AppData: appdata }, plataforma: 'win32', casa, existe: tem([exeDo('Users', 'a', 'AppData', 'Roaming', 'npm')]) }),
    { comando: exeDo('Users', 'a', 'AppData', 'Roaming', 'npm'), antes: [] },
  )
  // pacote antigo, so com o cli.js: pelo node
  assert.deepEqual(
    acharClaude({ env, plataforma: 'win32', casa, node: w('node.exe'), existe: tem([w('npm', 'claude.cmd'), cliDo('npm')]) }),
    { comando: w('node.exe'), antes: [cliDo('npm')] },
  )
  // o claude.exe nativo segue na frente do npm
  assert.equal(acharClaude({ env, plataforma: 'win32', casa, existe: tem([w('Users', 'a', '.local', 'bin', 'claude.exe'), w('npm', 'claude.cmd'), exeDo('npm')]) }).comando, w('Users', 'a', '.local', 'bin', 'claude.exe'))
})

test('5.75 C2: oauth_token (o token do claude setup-token, da assinatura) chama a IA', async () => {
  const f = falso({ FALSO_AUTH: 'oauth_token' })
  try {
    assert.equal(await chamarIa('oi', { executar: f.executar, achar: f.achar, envBase: f.envBase, cwd: f.pasta }), 'resposta: 2')
    assert.equal(f.chamadas.length, 2)
  } finally { f.limpar() }
})

test('5.75 C2: o filho roda sem ANTHROPIC_BASE_URL, com --safe-mode e --disable-slash-commands', async () => {
  const isca = 'http://isca-' + process.pid + '.invalid'
  const f = falso({ ANTHROPIC_BASE_URL: isca, anthropic_base_url: isca })
  try {
    await chamarIa('/cost', { executar: f.executar, achar: f.achar, envBase: f.envBase, cwd: f.pasta })
    for (const nome of ['status.json', 'chamada.json']) {
      const bruto = readFileSync(join(f.pasta, nome), 'utf8')
      assert.ok(bruto.includes('FALSO_PASTA'), 'canario: o ambiente do filho veio')
      assert.equal(bruto.includes(isca), false, `${nome} recebeu o endereco trocado`)
    }
    assert.ok(JSON.stringify(f.envBase).includes(isca), 'canario: a isca estava no ambiente de origem')
    const chamada = f.lido('chamada.json')
    assert.equal(chamada.entrada, '/cost')
    for (const flag of ['--safe-mode', '--disable-slash-commands']) assert.ok(chamada.args.includes(flag), flag)
    assert.ok(VARIAVEIS_FORA.includes('ANTHROPIC_BASE_URL'))
  } finally { f.limpar() }
})

test('5.75 C3: o filho roda sem ANTHROPIC_PROFILE, que fica acima do login da assinatura', async () => {
  const isca = 'perfil-isca-' + process.pid
  const f = falso({ ANTHROPIC_PROFILE: isca, anthropic_profile: isca })
  try {
    await chamarIa('oi', { executar: f.executar, achar: f.achar, envBase: f.envBase, cwd: f.pasta })
    for (const nome of ['status.json', 'chamada.json']) {
      const bruto = readFileSync(join(f.pasta, nome), 'utf8')
      assert.ok(bruto.includes('FALSO_PASTA'), 'canario: o ambiente do filho veio')
      assert.equal(bruto.includes(isca), false, `${nome} recebeu o perfil`)
    }
    assert.ok(JSON.stringify(f.envBase).includes(isca), 'canario: a isca estava no ambiente de origem')
  } finally { f.limpar() }
})

test('5.75 C2: um prazo so pro status e pra chamada: o status lento come o prazo, e a frase nunca diz 0 s', async () => {
  const f = falso()
  try {
    // relogio falso: o status "gasta" 600 ms dos 1000, e a chamada so pode ganhar os 400 que sobram
    let prazoDoStatus
    let erro
    let mortos = 0
    let parouNoPrazoFinal = false
    const filhoQueNaoAcaba = () => {
      const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stderr = new EventEmitter()
      c.stdin = { on() {}, end() {} }; c.kill = () => { mortos++ }; c.pid = 1
      return c
    }
    mock.timers.enable({ apis: ['setTimeout', 'Date'] })
    try {
      const lerStatus = async (o) => { prazoDoStatus = o.prazoMs; mock.timers.tick(600); return { status: 0, authMethod: 'claude.ai' } }
      const p = chamarIa('oi', { executar: filhoQueNaoAcaba, achar: f.achar, envBase: f.envBase, cwd: f.pasta, prazoMs: 1000, lerStatus }).catch((e) => { erro = e })
      const vez = () => new Promise((r) => setImmediate(r))
      await vez()
      mock.timers.tick(399)
      await vez()
      assert.equal(erro, undefined, 'parou antes do prazo final')
      mock.timers.tick(1)
      await vez()
      parouNoPrazoFinal = erro !== undefined
      // solta a chamada de qualquer jeito (sem o conserto ela so pararia bem depois), sem travar o teste
      mock.timers.tick(60_000)
      await vez()
      await p
    } finally { mock.timers.reset() }
    assert.ok(parouNoPrazoFinal, 'tinha que parar no prazo final, 400 ms depois do status')
    assert.ok(erro?.prazo, 'parou pelo prazo')
    assert.equal(mortos, 1, 'o filho foi morto')
    assert.ok(prazoDoStatus <= 1000, `o status ganhou ${prazoDoStatus} ms, mais que o prazo`)
    assert.match(erro.message, /passou do prazo de 1 s e foi parada/)
    // status que gasta o prazo inteiro: para sem abrir a IA, com a frase do prazo
    const g = falso()
    try {
      const lento = async () => { await new Promise((r) => setTimeout(r, 300)); return { status: 0, authMethod: 'claude.ai' } }
      await assert.rejects(chamarIa('oi', { executar: g.executar, achar: g.achar, envBase: g.envBase, cwd: g.pasta, prazoMs: 200, lerStatus: lento }), /passou do prazo de 1 s/)
      assert.equal(g.chamadas.length, 0)
    } finally { g.limpar() }
    // o status padrao recebe o minimo entre 30 s e o que sobra
    const h = falso()
    try {
      const prazos = []
      const executar = (cmd, args, opts) => h.executar(cmd, args, opts)
      const espiao = async (o) => { prazos.push(o.prazoMs); return lerStatusPadrao(o) }
      await chamarIa('oi', { executar, achar: h.achar, envBase: h.envBase, cwd: h.pasta, prazoMs: 5 * 60_000, lerStatus: espiao })
      assert.equal(prazos[0], 30_000)
    } finally { h.limpar() }
  } finally { f.limpar() }
})

test('5.108 C: chamarIa entrega a data do login que o status trouxe, e os dias se contam inteiros', async () => {
  const f = falso()
  try {
    const vistos = []
    const lerStatus = async () => ({ status: 0, authMethod: 'claude.ai', loginExpiresAt: '2026-12-30T13:00:00Z' })
    await chamarIa('oi', { executar: f.executar, achar: f.achar, envBase: f.envBase, lerStatus, aoLerLogin: (v) => vistos.push(v) })
    assert.deepEqual(vistos, ['2026-12-30T13:00:00Z'])
  } finally { f.limpar() }
  const agora = new Date('2026-12-24T12:00:00Z')
  assert.equal(diasDoLogin('2026-12-30T13:00:00Z', agora), 6)
  assert.equal(diasDoLogin('2026-12-24T23:00:00Z', agora), 0)
  assert.equal(diasDoLogin('2026-12-20T00:00:00Z', agora), 0, 'data que ja passou')
  for (const v of [null, undefined, '', 'amanha', 123]) assert.equal(diasDoLogin(v, agora), null, String(v))
  assert.equal(loginVencendo('2026-12-31T13:00:00Z', agora), 7)
  assert.equal(loginVencendo('2027-01-01T13:00:00Z', agora), null)
})
