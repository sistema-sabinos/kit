#!/usr/bin/env node
// O cofre do GitHub e privado mesmo? Quem chama: /syncar (primeira vez), /compartilhar e /checar. Da raiz do projeto:
//   node .claude/skills/syncar/scripts/conferir-cofre.mjs [pasta]
// (na pasta-mae, node _modelo/.claude/skills/syncar/scripts/conferir-cofre.mjs)
// Imprime uma linha, "<resposta>: <motivo>":
//   privado (saida 0): sem login nao aparece, e com o login deste computador o git ls-remote enxerga
//   publico (saida 1): o GitHub mostra pra quem nao entrou em conta nenhuma
//   nao-conferi (saida 2): faltou uma das duas provas; nunca vale como privado
// As duas provas porque o 404 sem login e igual pra cofre privado e pra endereco errado (docs.github.com, "Troubleshooting
// the REST API", conferido em 2026-12-30).
// O endereco do origin pode trazer usuario, senha ou token dentro: daqui so sai o dono e o nome do cofre, e nunca o
// texto de erro do git ou do Node.
import { spawnSync } from 'node:child_process'
import { existsSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// somados ficam abaixo dos 120 s do terminal da IA; o do login espera a pessoa entrar na janela do GitHub
const PRAZO_LOCAL_MS = 8000, PRAZO_LOGIN_MS = 80000
export const PRAZO_SITE_MS = 10000
const HOST_DO_GITHUB = /^(?:www\.|ssh\.)?github\.com$/i

// https, ssh:// e a forma curta do ssh (git@host:dono/cofre.git), com ou sem .git. So os caracteres que o GitHub aceita no
// nome. null quando nao e do GitHub ou nao da pra ler: a excecao do new URL() leva o endereco inteiro dentro e nao pode subir
function nomeDoCofre(origin) {
  const curto = /^(?:[^/@]+@)?([^/:@]+):(?!\/\/)\/?(.+)$/.exec(origin)
  let u
  try { u = new URL(curto ? `ssh://${curto[1]}/${curto[2]}` : origin) } catch { return null }
  const m = /^\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(u.pathname)
  return m && HOST_DO_GITHUB.test(u.hostname) ? `${m[1]}/${m[2]}` : null
}

// api, rodar e prazoSite entram por parametro so pro teste
export async function conferirCofre(dir = '.', { api = 'https://api.github.com', rodar = spawnSync, prazoSite = PRAZO_SITE_MS } = {}) {
  const nao = motivo => ({ resposta: 'nao-conferi', motivo })
  const git = (...args) => rodar('git', ['-C', dir, ...args], { encoding: 'utf8', timeout: PRAZO_LOCAL_MS, windowsHide: true })
  // sem .git proprio, o git sobe e responde pelo cofre da pasta de cima (o da pasta-mae)
  const topo = git('rev-parse', '--show-prefix')
  if (topo.status === 0 ? topo.stdout.trim() : !existsSync(join(dir, '.git'))) return nao('esta pasta ainda não tem cofre próprio')
  const origin = git('remote', 'get-url', 'origin')
  if (origin.status === 2) return nao('esta pasta ainda não está ligada a um cofre no GitHub')
  if (origin.status !== 0) return nao('o Git deste computador não conseguiu ler esta pasta')
  // o envio pode ter endereco proprio (pushurl), e conferir so o de leitura aprovaria o cofre errado
  if (git('remote', 'get-url', '--push', '--all', 'origin').stdout.trim() !== origin.stdout.trim()) return nao('esta pasta lê de um cofre e manda o backup pra outro endereço; deixar um só, o certo, e conferir de novo')
  const nome = nomeDoCofre(origin.stdout.trim())
  if (!nome) return nao('o endereço ligado a esta pasta não é de um cofre do GitHub')
  let status
  try { ({ status } = await fetch(`${api}/repos/${nome}`, { method: 'HEAD', signal: AbortSignal.timeout(prazoSite) })) } catch { return nao('não deu pra falar com o GitHub agora: internet fora, ou algo bloqueando') }
  if (status === 200) return { resposta: 'publico', motivo: `qualquer pessoa abre https://github.com/${nome} sem login` }
  if (status === 403 || status === 429) return nao('o GitHub pediu um tempo (muita pergunta saindo desta internet); dá pra ler agora no navegador a etiqueta ao lado do nome do cofre, ou conferir de novo em uma hora')
  if (status !== 404) return nao(`o GitHub respondeu com o erro ${status}`)
  // stdio ignore: o que o git diz nem entra aqui. Login novo abre a janela do GitHub, porque tem gente na frente; no
  // terminal ninguem pede senha, nem o git (GIT_TERMINAL_PROMPT) nem o ssh (SSH_ASKPASS_REQUIRE)
  const login = rodar('git', ['-C', dir, 'ls-remote', 'origin'], {
    stdio: 'ignore', timeout: PRAZO_LOGIN_MS, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', SSH_ASKPASS_REQUIRE: 'force' },
  })
  if (login.status === 0) return { resposta: 'privado', motivo: 'sem login ninguém vê, e o login deste computador enxerga' }
  if (login.error?.code === 'ETIMEDOUT') return nao('a entrada no GitHub não terminou a tempo; termina na janela que ficou aberta e me avisa')
  return nao('o GitHub não achou o cofre com o login deste computador: endereço errado, cofre apagado, ou falta entrar na conta')
}

function chamadoDireto() {
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (chamadoDireto()) {
  const r = await conferirCofre(process.argv[2])
  console.log(`${r.resposta}: ${r.motivo}`)
  process.exitCode = { privado: 0, publico: 1, 'nao-conferi': 2 }[r.resposta]
}
