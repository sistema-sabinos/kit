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
// 5.76 (bloco B, 2026-11-25, decisao 1): o que e de chamar o filho (ambiente, achar o claude, rodar com prazo, pasta
// neutra) mora na lib unica da trava, hooks/lib/claude-filho.mjs, e daqui sai reexportado
import { ambienteDoFilho, acharClaude, rodarFilho, pastaNeutra, erroDePrazo, VARIAVEIS_FORA } from '../../../../hooks/lib/claude-filho.mjs'

export { ambienteDoFilho, acharClaude, rodarFilho, pastaNeutra, VARIAVEIS_FORA }
export const FRASE_FORA_DA_ASSINATURA = 'a IA do robô não está na sua assinatura (ela cobraria por fora); abra o projeto e peça pra olhar o robô'
export const LOGINS_DA_ASSINATURA = ['claude.ai', 'oauth_token']
export const ARGS_IA = ['-p', '--output-format', 'json', '--no-session-persistence', '--safe-mode', '--disable-slash-commands', '--strict-mcp-config', '--tools', '', '--disallowedTools', 'mcp__*']
export const PRAZO_STATUS_MS = 30_000

export async function lerStatusPadrao({ claude, env, cwd, executar, prazoMs = PRAZO_STATUS_MS }) {
  const r = await rodarFilho({ executar, comando: claude.comando, args: [...claude.antes, 'auth', 'status', '--json'], env, cwd, prazoMs })
  let json = null
  try { json = JSON.parse(r.saida) } catch {}
  return { status: r.status, authMethod: json?.authMethod, loginExpiresAt: json?.loginExpiresAt ?? null }
}

// O login da assinatura tem data pra acabar e usar o Claude nao estica (https://code.claude.com/docs/en/authentication,
// conferido em 2026-12-24). O aviso do proprio claude -p sai so com saida em texto, e o robo pede JSON: sem isto, o robo
// parava sem ninguem saber antes. O campo traz a data mais tarde esperada, por isso a folga de 7 dias.
export const DIAS_DE_AVISO_DO_LOGIN = 7
// Dias inteiros que faltam (0 = vence hoje ou ja passou), ou null sem data ou com data que nao se le
export function diasDoLogin(vence, agora = new Date()) {
  const fim = typeof vence === 'string' ? Date.parse(vence) : NaN
  return Number.isFinite(fim) ? Math.max(0, Math.floor((fim - agora.getTime()) / 86_400_000)) : null
}
export const loginVencendo = (vence, agora) => {
  const dias = diasDoLogin(vence, agora)
  return dias !== null && dias <= DIAS_DE_AVISO_DO_LOGIN ? dias : null
}

export async function chamarIa(pedido, {
  prazoMs = 5 * 60_000,
  envBase = process.env,
  cwd = pastaNeutra(),
  executar,
  achar = acharClaude,
  lerStatus = lerStatusPadrao,
  aoLerLogin,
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
  aoLerLogin?.(st.loginExpiresAt ?? null)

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
