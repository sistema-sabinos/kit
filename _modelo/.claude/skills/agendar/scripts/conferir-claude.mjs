// Confere se o robo com IA acha o Claude Code com o computador sozinho (5.78, bloco B). O Agendador do Windows e o
// launchd nao passam o CLAUDE_CODE_EXECPATH da extensao nem do app: a conferencia procura sem ele, como o motor vai
// procurar. Imprime so palavras: FALTA, ou OK e depois LOGADO ou SEM-LOGIN, e
// VENCE-EM <dias> quando o login acaba em 7 dias ou menos. Nada do que o status devolve vai pra tela.
// Uso: node .claude/skills/agendar/scripts/conferir-claude.mjs [--login]
//   --login: roda o `auth login` da assinatura pelo caminho achado (logo depois do instalador o PATH da sessao ainda
//   nao tem a pasta nova) e confere de novo. Com o login perto de vencer, renova do mesmo jeito.
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { acharClaude, ambienteDoFilho, rodarFilho, pastaNeutra } from '../../../hooks/lib/claude-filho.mjs'
import { lerStatusPadrao, loginVencendo, LOGINS_DA_ASSINATURA } from './lib/ia.mjs'

// Abaixo dos 600000 ms, o teto da ferramenta que roda o script: o node imprime a palavra antes de ser cortado
// (revisao interna da 5.78)
export const PRAZO_LOGIN_MS = 9 * 60_000
// O PATH que o launchd entrega quando o plist nao poe EnvironmentVariables (o plistMac do agendador.mjs nao poe)
export const PATH_DO_LAUNCHD = '/usr/bin:/bin:/usr/sbin:/sbin'

// O ambiente do agendador: sem o EXECPATH (em qualquer maiuscula) e sem as variaveis que mandariam pra cobranca da API.
// No Mac, o PATH vira o do launchd: o da conversa traz pasta do .zshrc (nvm, npm) que o robo agendado nao enxerga
// (revisao interna da 5.78). No Windows o Agendador roda com o PATH do usuario, o mesmo da conversa.
// O login por variavel (CLAUDE_CODE_OAUTH_TOKEN) vale so no shell que abriu a conversa e nao e salvo: o robo agendado
// nao recebe, entao a conferencia tambem nao (achado da final da 5.78)
const SO_DA_CONVERSA = ['CLAUDE_CODE_EXECPATH', 'CLAUDE_CODE_OAUTH_TOKEN']
export function ambienteDoAgendador(env = process.env, plataforma = process.platform) {
  const semExec = Object.fromEntries(Object.entries(env).filter(([k]) => !SO_DA_CONVERSA.includes(k.toUpperCase())))
  if (plataforma !== 'win32') {
    for (const k of Object.keys(semExec)) if (k.toUpperCase() === 'PATH') delete semExec[k]
    semExec.PATH = PATH_DO_LAUNCHD
  }
  return ambienteDoFilho(semExec)
}

export async function conferir({ env = process.env, casa, existe, plataforma, lerStatus = lerStatusPadrao, executar, login = false, agora = () => new Date() } = {}) {
  const envFilho = ambienteDoAgendador(env, plataforma ?? process.platform)
  let claude
  try {
    claude = acharClaude({ env: envFilho, ...(casa === undefined ? {} : { casa }), ...(existe ? { existe } : {}), ...(plataforma ? { plataforma } : {}) })
  } catch (e) {
    if (e?.semClaude) return { achou: false, logado: false }
    throw e
  }
  const cwd = pastaNeutra()
  const ver = async () => {
    try {
      const st = await lerStatus({ claude, env: envFilho, cwd, executar })
      const logado = st?.status === 0 && LOGINS_DA_ASSINATURA.includes(st.authMethod)
      const dias = logado ? loginVencendo(st.loginExpiresAt, agora()) : null
      return { logado, ...(dias === null ? {} : { venceEm: dias }) }
    } catch { return { logado: false } }
  }
  const antes = login ? await ver() : null
  if (antes && (!antes.logado || antes.venceEm !== undefined)) {
    await rodarFilho({ executar, comando: claude.comando, args: [...claude.antes, 'auth', 'login', '--claudeai'], env: envFilho, cwd, prazoMs: PRAZO_LOGIN_MS, quem: 'o login do Claude Code' }).catch(() => {})
  }
  return { achou: true, ...(await ver()) }
}

// realpath dos dois lados, como o motor: o caminho com atalho dava falso calado na comparacao crua
function rodandoDireto() {
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (rodandoDireto()) {
  const r = await conferir({ login: process.argv.includes('--login') })
  console.log(r.achou ? 'OK' : 'FALTA')
  if (r.achou) console.log(r.logado ? 'LOGADO' : 'SEM-LOGIN')
  if (r.venceEm !== undefined) console.log('VENCE-EM ' + r.venceEm)
}
