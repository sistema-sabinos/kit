// Chamar o Claude Code filho (claude -p) sem shell: lib unica da IA do robo (agendar), do fiscal da trava e, desde a 5.116,
// das duas leituras do /conselho que saem da conversa (Conferente e vistoria).
// 5.76 (bloco B, 2026-11-25, decisao 1): saiu do agendar/scripts/lib/ia.mjs, que passa a importar daqui; a trava
// nunca importa de pasta de skill. Nada daqui imprime valor de variavel.
import { spawn } from 'node:child_process'
import { existsSync, realpathSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { posix, win32 } from 'node:path'

// Com chave de API a chamada vai pra cobranca da API, fora do plano; o endereco trocado manda o pedido pra outro
// servidor; o perfil fica acima do login da assinatura (interna da 5.75). O .env do projeto nunca entra no filho
export const VARIAVEIS_FORA = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'ANTHROPIC_BASE_URL', 'ANTHROPIC_PROFILE']

const segundos = (ms) => Math.ceil(ms / 1000)
export const erroDePrazo = (prazoMs, pid, quem = 'a IA do robô') => Object.assign(new Error(`${quem} passou do prazo de ${segundos(prazoMs)} s e foi parada`), { prazo: true, pid })

// Valor de variavel sem diferenciar maiuscula (no Windows vem Path, PATH ou APPDATA).
const variavel = (env, nome) => env[nome] ?? Object.entries(env).find(([k]) => k.toUpperCase() === nome)?.[1]

// 5.76 (bloco B, revisao interna, 2026-11-25): a lista fechada deixava passar provedor que o binario 2.1.331 conhece
// (CLAUDE_CODE_USE_FOUNDRY, _GATEWAY, _MANTLE, ANTHROPIC_FOUNDRY_API_KEY, CLAUDE_CODE_GATEWAY_TOKEN...), que manda o
// pedido pra outra nuvem com cobranca. Saem tambem por prefixo
const PREFIXOS_FORA = ['ANTHROPIC_', 'CLAUDE_CODE_USE_', 'AWS_BEARER_TOKEN_BEDROCK', 'CLAUDE_CODE_GATEWAY_']

// No Windows o nome da variavel nao diferencia maiuscula: compara sempre em maiuscula.
export function ambienteDoFilho(base = process.env) {
  const fora = new Set(VARIAVEIS_FORA)
  const env = {}
  for (const [k, v] of Object.entries(base)) {
    const K = k.toUpperCase()
    if (!fora.has(K) && !PREFIXOS_FORA.some((p) => K.startsWith(p))) env[k] = v
  }
  return env
}

// Acha o claude sem shell. Primeiro o CLAUDE_CODE_EXECPATH, que o Claude Code poe no ambiente do hook apontando pro
// binario que esta rodando (a extensao do VS Code traz o dela fora do PATH; sem doc, medido na sonda de 2026-11-25).
// Terminando em .mjs ele roda pelo node: e a costura do fiscal falso dos testes (decisao 7 da 5.76), furo nomeado
// igual ao de quem edita a propria trava. Windows: o instalador nativo deixa claude.exe; o do npm deixa claude.cmd,
// que o spawn sem shell nao roda, entao vai direto no programa de dentro do pacote: o bin/claude.exe (o campo bin do
// pacote hoje, `npm view @anthropic-ai/claude-code bin`) ou, no pacote antigo, o cli.js pelo node. A pasta do npm vem
// do PATH (onde mora o claude.cmd) ou da pasta padrao do npm dentro do APPDATA, sem rodar o npm.
// O agendador (launchd no Mac) roda com PATH curto: as pastas de instalacao entram no fim.
export function acharClaude({ env = process.env, plataforma = process.platform, casa = homedir(), existe = existsSync, node = process.execPath } = {}) {
  // revisao interna: no pacote npm antigo o EXECPATH e o node.exe, e o `node -p <pedido>` rodaria o pedido como
  // JavaScript; so vale o nome claude, claude.exe ou o .mjs da costura
  const exec = variavel(env, 'CLAUDE_CODE_EXECPATH')
  if (exec && /(?:^|[\\/])claude(?:\.exe)?$|\.mjs$/i.test(exec) && existe(exec)) return /\.mjs$/i.test(exec) ? { comando: node, antes: [exec] } : { comando: exec, antes: [] }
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
  // 5.78 (bloco B): a marca semClaude deixa o motor do /agendar dizer no aviso o que falta instalar
  throw Object.assign(new Error('não achei o Claude Code neste computador; abra o projeto e peça pra olhar o robô'), { semClaude: true })
}

// Roda o filho sem shell, com prazo: no prazo, mata e rejeita. A frase diz o prazo da chamada
// inteira (prazoDitoMs), nao o pedaco que sobrou pra este filho; quem diz de quem e o prazo.
// 5.116: o vigiar recebe cada pedaco da saida e, se devolver um erro, o filho para ali (a cota que virou uso extra pago)
export function rodarFilho({ executar = spawn, comando, args, env, cwd, entrada = '', prazoMs, prazoDitoMs = prazoMs, quem, vigiar }) {
  return new Promise((ok, falha) => {
    let filho
    try {
      filho = executar(comando, args, { env, cwd, shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
    } catch (e) { falha(e); return }
    let saida = ''
    let erro = ''
    let acabou = false
    const parar = (motivo) => {
      if (acabou) return
      acabou = true
      clearTimeout(relogio)
      // revisao interna: no Windows o kill nao leva o neto, que segurava os canais abertos; fecha os dois aqui
      try { filho.kill() } catch {}
      try { filho.stdout?.destroy(); filho.stderr?.destroy() } catch {}
      falha(motivo)
    }
    const relogio = setTimeout(() => parar(erroDePrazo(prazoDitoMs, filho.pid, quem)), prazoMs)
    // 5.116 (Conselho): sem isto a letra acentuada partida entre dois pedacos da saida virava lixo
    filho.stdout?.setEncoding?.('utf8')
    filho.stderr?.setEncoding?.('utf8')
    filho.stdout?.on('data', (d) => { saida += d; const motivo = vigiar?.(d); if (motivo) parar(motivo) })
    filho.stderr?.on('data', (d) => { erro += d })
    filho.on('error', (e) => { if (acabou) return; acabou = true; clearTimeout(relogio); falha(e) })
    filho.on('close', (status) => { if (acabou) return; acabou = true; clearTimeout(relogio); ok({ status, saida, erro, pid: filho.pid }) })
    filho.stdin?.on('error', () => {})
    filho.stdin?.end(entrada)
  })
}

// O filho roda numa pasta neutra (fora do projeto, sem CLAUDE.md nem hook dele), pelo caminho
// longo: no Windows o tmpdir pode vir curto (8.3, com ~1), e nele o claude -p pede aprovacao
// manual e trava (licao de 2026-11-14).
export function pastaNeutra() {
  try { return realpathSync.native(tmpdir()) } catch { return tmpdir() }
}

export const PRAZO_DO_LOGIN_MS = 5_000
export const LOGINS_DA_ASSINATURA = ['claude.ai', 'oauth_token']
// Conta Console ou apiKeyHelper cobraria API por fora do plano. Antes de chamar, `claude auth status` (com o mesmo ambiente) tem
// que sair 0 com login da assinatura e provedor firstParty. Medido: uns 0,45 s. Morava no fiscal da trava (5.76) e veio pra ca na 5.116
export async function naAssinatura({ claude, env, cwd, executar, prazoMs = PRAZO_DO_LOGIN_MS }) {
  try {
    const r = await rodarFilho({ executar, comando: claude.comando, args: [...claude.antes, 'auth', 'status', '--json'], env, cwd, prazoMs, quem: 'o login do Claude Code' })
    const j = JSON.parse(r.saida)
    return r.status === 0 && LOGINS_DA_ASSINATURA.includes(j?.authMethod) && j?.apiProvider === 'firstParty'
  } catch { return false }
}

// O motivo de o filho nao ter respondido, pelo texto do erro
export function classeDoErro(texto) {
  const t = String(texto || '').toLowerCase()
  if (/unknown option|unknown argument|json-schema/.test(t)) return 'versao'
  if (/rate.?limit|usage limit|limit reached|quota|out of (extra )?usage|hit your (?:[a-z0-9'-]+ ){0,3}limit|too many requests/.test(t)) return 'cota'
  if (/not logged|log ?in|login|unauthori[sz]ed|\b401\b|credential|invalid api key|authentication/.test(t)) return 'login'
  if (/enotfound|econnreset|econnrefused|etimedout|network|fetch failed|getaddrinfo|socket hang up|offline/.test(t)) return 'rede'
  return 'resposta'
}
