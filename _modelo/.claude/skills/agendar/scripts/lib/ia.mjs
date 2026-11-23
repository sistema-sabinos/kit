// IA do robo: pede um texto ao Claude Code (claude -p) logado na assinatura do aluno.
//
// A IA do robo so devolve texto: roda sem ferramenta nenhuma (--tools "" e sem MCP), entao
// nao le arquivo, nao abre site e nao age. Quem age e a receita, no que o "pode ir" cobriu.
//
// Trava do dinheiro, antes de cada chamada:
// 1. o filho roda sem ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN, CLAUDE_CODE_USE_BEDROCK,
//    CLAUDE_CODE_USE_VERTEX, ANTHROPIC_BASE_URL e ANTHROPIC_PROFILE no ambiente (com chave de API a
//    chamada vai pra cobranca da API, fora do plano; o endereco trocado manda o pedido pra outro
//    servidor; o perfil fica acima do login da assinatura, interna da 5.75). O
//    .env do projeto nunca entra no ambiente do filho;
// 2. `claude auth status` (com esse mesmo ambiente) tem que sair 0 com authMethod claude.ai ou
//    oauth_token (o token do `claude setup-token`, que "authenticates with your Claude
//    subscription", https://code.claude.com/docs/en/authentication, conferido em 2026-11-19).
//    Qualquer outro jeito de login nao chama.
// O filho roda com --safe-mode (sem CLAUDE.md, skill, hook, plugin e MCP de quem usa) e com
// --disable-slash-commands (pedido que comeca com "/" vira texto, nunca comando).
// O pedido vai pela entrada padrao, sem shell: argumento com espaco virava varios e flag de
// varios valores engolia o pedido (licao de 2026-11-14). Sem nome de modelo: vale o padrao
// da conta. Nada daqui imprime valor de variavel.
import { spawn } from 'node:child_process'
import { existsSync, realpathSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { posix, win32 } from 'node:path'

export const FRASE_FORA_DA_ASSINATURA = 'a IA do robô não está na sua assinatura (ela cobraria por fora); abra o projeto e peça pra olhar o robô'
export const VARIAVEIS_FORA = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'ANTHROPIC_BASE_URL', 'ANTHROPIC_PROFILE']
export const LOGINS_DA_ASSINATURA = ['claude.ai', 'oauth_token']
export const ARGS_IA = ['-p', '--output-format', 'json', '--no-session-persistence', '--safe-mode', '--disable-slash-commands', '--strict-mcp-config', '--tools', '', '--disallowedTools', 'mcp__*']
export const PRAZO_STATUS_MS = 30_000

const segundos = (ms) => Math.ceil(ms / 1000)
const erroDePrazo = (prazoMs, pid) => Object.assign(new Error(`a IA do robô passou do prazo de ${segundos(prazoMs)} s e foi parada`), { prazo: true, pid })

// Valor de variavel sem diferenciar maiuscula (no Windows vem Path, PATH ou APPDATA).
const variavel = (env, nome) => env[nome] ?? Object.entries(env).find(([k]) => k.toUpperCase() === nome)?.[1]

// No Windows o nome da variavel nao diferencia maiuscula: compara sempre em maiuscula.
export function ambienteDoFilho(base = process.env) {
  const fora = new Set(VARIAVEIS_FORA)
  const env = {}
  for (const [k, v] of Object.entries(base)) if (!fora.has(k.toUpperCase())) env[k] = v
  return env
}

// Acha o claude sem shell. Windows: o instalador nativo deixa claude.exe; o do npm deixa
// claude.cmd, que o spawn sem shell nao roda, entao vai direto no programa de dentro do pacote:
// o bin/claude.exe (o campo bin do pacote hoje, `npm view @anthropic-ai/claude-code bin`) ou, no
// pacote antigo, o cli.js pelo node. A pasta do npm vem do PATH (onde mora o claude.cmd) ou da
// pasta padrao %APPDATA%\npm, sem rodar o npm.
// O agendador (launchd no Mac) roda com PATH curto: as pastas de instalacao entram no fim.
export function acharClaude({ env = process.env, plataforma = process.platform, casa = homedir(), existe = existsSync, node = process.execPath } = {}) {
  const caminho = variavel(env, 'PATH') ?? ''
  if (plataforma === 'win32') {
    const pastas = String(caminho).split(win32.delimiter).filter(Boolean)
    for (const p of [...pastas, win32.join(casa, '.local', 'bin')]) {
      if (existe(win32.join(p, 'claude.exe'))) return { comando: win32.join(p, 'claude.exe'), antes: [] }
    }
    const appdata = variavel(env, 'APPDATA')
    const doNpm = [...pastas.filter((p) => existe(win32.join(p, 'claude.cmd'))), ...(appdata ? [win32.join(appdata, 'npm')] : [])]
    for (const p of doNpm) {
      const pacote = win32.join(p, 'node_modules', '@anthropic-ai', 'claude-code')
      if (existe(win32.join(pacote, 'bin', 'claude.exe'))) return { comando: win32.join(pacote, 'bin', 'claude.exe'), antes: [] }
      if (existe(win32.join(pacote, 'cli.js'))) return { comando: node, antes: [win32.join(pacote, 'cli.js')] }
    }
  } else {
    const pastas = String(caminho).split(posix.delimiter).filter(Boolean)
    for (const p of [...pastas, posix.join(casa, '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin']) {
      if (existe(posix.join(p, 'claude'))) return { comando: posix.join(p, 'claude'), antes: [] }
    }
  }
  throw new Error('não achei o Claude Code neste computador; abra o projeto e peça pra olhar o robô')
}

// Roda o filho sem shell, com prazo: no prazo, mata e rejeita. A frase diz o prazo da chamada
// inteira (prazoDitoMs), nao o pedaco que sobrou pra este filho.
export function rodarFilho({ executar = spawn, comando, args, env, cwd, entrada = '', prazoMs, prazoDitoMs = prazoMs }) {
  return new Promise((ok, falha) => {
    let filho
    try {
      filho = executar(comando, args, { env, cwd, shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
    } catch (e) { falha(e); return }
    let saida = ''
    let erro = ''
    let acabou = false
    const relogio = setTimeout(() => {
      if (acabou) return
      acabou = true
      try { filho.kill() } catch {}
      falha(erroDePrazo(prazoDitoMs, filho.pid))
    }, prazoMs)
    filho.stdout?.on('data', (d) => { saida += d })
    filho.stderr?.on('data', (d) => { erro += d })
    filho.on('error', (e) => { if (acabou) return; acabou = true; clearTimeout(relogio); falha(e) })
    filho.on('close', (status) => { if (acabou) return; acabou = true; clearTimeout(relogio); ok({ status, saida, erro, pid: filho.pid }) })
    filho.stdin?.on('error', () => {})
    filho.stdin?.end(entrada)
  })
}

export async function lerStatusPadrao({ claude, env, cwd, executar, prazoMs = PRAZO_STATUS_MS }) {
  const r = await rodarFilho({ executar, comando: claude.comando, args: [...claude.antes, 'auth', 'status', '--json'], env, cwd, prazoMs })
  let json = null
  try { json = JSON.parse(r.saida) } catch {}
  return { status: r.status, authMethod: json?.authMethod }
}

// O filho roda numa pasta neutra (fora do projeto, sem CLAUDE.md nem hook dele), pelo caminho
// longo: no Windows o tmpdir pode vir curto (8.3, com ~1), e nele o claude -p pede aprovacao
// manual e trava (licao de 2026-11-14).
export function pastaNeutra() {
  try { return realpathSync.native(tmpdir()) } catch { return tmpdir() }
}

export async function chamarIa(pedido, {
  prazoMs = 5 * 60_000,
  envBase = process.env,
  cwd = pastaNeutra(),
  executar = spawn,
  achar = acharClaude,
  lerStatus = lerStatusPadrao,
} = {}) {
  if (typeof pedido !== 'string' || !pedido.trim()) throw new Error('o pedido pra IA do robô veio vazio')
  if (!Number.isFinite(prazoMs) || prazoMs <= 0) throw new Error('a rodada não tem mais prazo pra chamar a IA')
  // Um prazo final so pro status e pra chamada juntos: o motor passa o que sobra antes do cao
  // de guarda, e o status nao pode ganhar prazo proprio por cima disso.
  const limite = Date.now() + prazoMs
  const env = ambienteDoFilho(envBase)
  const claude = achar({ env })
  let st
  try {
    st = await lerStatus({ claude, env, cwd, executar, prazoMs: Math.min(PRAZO_STATUS_MS, limite - Date.now()) })
  } catch (e) {
    if (e?.prazo && Date.now() >= limite) throw erroDePrazo(prazoMs, e.pid)
    st = null
  }
  if (!st || st.status !== 0 || !LOGINS_DA_ASSINATURA.includes(st.authMethod)) throw Object.assign(new Error(FRASE_FORA_DA_ASSINATURA), { foraDaAssinatura: true })

  const resta = limite - Date.now()
  if (resta <= 0) throw erroDePrazo(prazoMs)
  const r = await rodarFilho({ executar, comando: claude.comando, args: [...claude.antes, ...ARGS_IA], env, cwd, entrada: pedido, prazoMs: resta, prazoDitoMs: prazoMs })
  let json = null
  try { json = JSON.parse(r.saida) } catch {}
  if (r.status !== 0 || !json || json.is_error || typeof json.result !== 'string') {
    throw new Error(`a IA do robô não respondeu (código ${r.status}); na próxima rodada ele tenta de novo`)
  }
  return json.result
}
