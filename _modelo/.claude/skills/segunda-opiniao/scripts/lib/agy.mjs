// Revisor de outra empresa: o Antigravity CLI (agy, do Google), rodado so pra ler.
// Motor unico: a /segunda-opiniao do kit usa daqui, e o bancada/revisar.mjs (modo outra) importa daqui.
//
// Medido em 2026-12-09 com o agy 1.5.27 (docs/plans/2026-12-09-rodada-5.98-fatos-agy.md, na bancada):
// - no modo padrao ele grava arquivo e roda comando sozinho; o --mode plan e so instrucao. A barreira e o
//   permissions.deny de um --settings de sessao, e com a leitura livre ele leu um .env FORA da pasta de
//   trabalho. Por isso tudo e negado, inclusive read_file(*), e o pacote vai inteiro no stdin;
// - sem login ele espera um codigo no stdin ate o tempo acabar: o pre-voo (usage --json) vem antes;
// - "agy models" deslogado imprime erro e sai 0: a lista so vale sem "Error";
// - ele corta calado o pedido perto de 191470 bytes e ainda devolve SUCCESS: teto abaixo disso e marca de fim
//   que o revisor tem que devolver;
// - o envelope nao traz o modelo: quem chama grava o escolhido.
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs'
import { join, delimiter } from 'node:path'
import { tmpdir, homedir } from 'node:os'
import { randomBytes } from 'node:crypto'

export const TETO_BYTES = 150000
// fracao da cota semanal abaixo da qual a revisao nem comeca (uma final grande gastou 0.101 na sonda)
export const PISO_COTA = 0.15
export const DENY = ['read_file(*)', 'write_file(*)', 'command(*)', 'read_url(*)', 'execute_url(*)', 'mcp(*)']
// nivel de esforco pelo sufixo do slug, do mais forte pro mais fraco; nenhum nome de modelo aqui (regra 9)
export const NIVEIS = ['xhigh', 'high', 'medium', 'low']
export const LIMITE_MS = 15 * 60 * 1000

// chave que faria o agy cobrar por uso (ou trocar de conta) se o filho a herdasse
export const CHAVE_DO_GOOGLE = /^(GEMINI_API_KEY|GOOGLE_.*)$/i

export function acharAgy({ env = process.env, existe = existsSync, plataforma = process.platform, casa = homedir() } = {}) {
  const nome = plataforma === 'win32' ? 'agy.exe' : 'agy'
  const caminho = env.PATH ?? env.Path ?? ''
  const candidatos = caminho.split(plataforma === 'win32' ? ';' : delimiter).filter(Boolean).map(d => join(d, nome))
  if (env.LOCALAPPDATA) candidatos.push(join(env.LOCALAPPDATA, 'agy', 'bin', 'agy.exe'))
  candidatos.push(join(casa, '.local', 'bin', 'agy'))
  return candidatos.find(c => existe(c)) ?? null
}

export function ambienteLimpo(env = process.env) {
  const limpo = {}
  for (const [k, v] of Object.entries(env)) if (!CHAVE_DO_GOOGLE.test(k)) limpo[k] = v
  return limpo
}

export const montarSettings = () => ({ permissions: { deny: [...DENY] } })

function matar(filho) {
  try {
    if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(filho.pid), '/T', '/F'], { stdio: 'ignore' })
    else filho.kill('SIGKILL')
  } catch { try { filho.kill('SIGKILL') } catch {} }
}

// sem shell; o pedido entra pelo stdin, que fecha logo depois (o agy nunca fica esperando codigo)
export function executar(cmd, args, { entrada = '', cwd, env, limiteMs }) {
  return new Promise((ok, falha) => {
    const filho = spawn(cmd, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    let stdout = '', stderr = '', estourou = false
    // decodificador de fluxo: acento partido entre dois pedacos do pipe nao vira caractere quebrado (achado do
    // Antigravity na 5.98)
    filho.stdout.setEncoding('utf8'); filho.stderr.setEncoding('utf8')
    filho.stdout.on('data', d => { stdout += d })
    filho.stderr.on('data', d => { stderr += d })
    filho.stdin.on('error', () => {})
    filho.stdin.end(entrada)
    const relogio = setTimeout(() => {
      estourou = true; matar(filho)
      setTimeout(() => ok({ code: null, stdout, stderr, estourou }), 5000).unref()
    }, limiteMs)
    filho.on('error', e => { clearTimeout(relogio); falha(e) })
    filho.on('close', code => { clearTimeout(relogio); ok({ code, stdout, stderr, estourou }) })
  })
}

const json = (t) => { try { return JSON.parse(String(t ?? '').trim()) } catch { return null } }

// login e cota numa chamada que nao gasta: saida 0 com JSON so sai logado
export async function preVoo({ agy, rodar = executar, env = process.env }) {
  let r
  // spawn que falha (binario sumiu, caminho que e pasta, sem permissao) vira "nao rodou", nunca excecao
  try { r = await rodar(agy, ['usage', '--json'], { env: ambienteLimpo(env), limiteMs: 60000 }) } catch (e) { return { ok: false, motivo: `nao deu pra abrir o agy (${e.code || e.message})` } }
  const e = json(r.stdout)
  if (r.estourou || r.code !== 0 || !e || e.status !== 'SUCCESS') return { ok: false, motivo: 'deslogado ou fora do ar (o agy usage nao respondeu)' }
  const fracoes = (e.command?.data?.groups ?? []).flatMap(g => g.buckets ?? []).map(b => b.remaining_fraction).filter(f => typeof f === 'number')
  if (!fracoes.length) return { ok: false, motivo: 'cota ilegivel no agy usage' }
  return { ok: true, fracao: Math.min(...fracoes) }
}

// lista do "agy models": uma linha "slug<tab>nome" por modelo. Com "Error" (deslogado sai 0) ou sem
// nenhum slug, devolve null. Ordena pelo nivel do sufixo e depois pelo slug, e devolve a sobra
export function escolherModelo(saida) {
  const texto = String(saida ?? '')
  if (/\berror\b/i.test(texto)) return null
  const slugs = [...new Set(texto.split(/\r?\n/).map(l => l.split('\t')[0].trim()).filter(s => /^[a-z0-9][a-z0-9.-]*$/.test(s) && s.includes('-')))]
  if (!slugs.length) return null
  const nivel = (s) => { const i = NIVEIS.findIndex(n => s.endsWith(`-${n}`)); return i < 0 ? NIVEIS.length : i }
  slugs.sort((a, b) => nivel(a) - nivel(b) || (a < b ? -1 : a > b ? 1 : 0))
  return { modelo: slugs[0], sobra: slugs.slice(1) }
}

export function montarPedido(pacote, marca) {
  return [
    `A primeira linha da sua resposta e exatamente ${marca.length} caracteres: a marca que esta na ultima linha deste pedido. Depois dela, a sua revisao.`,
    'Voce nao tem acesso a arquivo, comando nem internet: tudo o que precisa esta neste pedido. Nao tente abrir nada.',
    pacote,
    marca,
  ].join('\n')
}

// verde so com tudo junto; o motivo diz o primeiro que falhou
export function avaliar({ r, marca, pastaVazia }) {
  const negadas = String(r.stderr ?? '').split(/\r?\n/).filter(l => /deny|denied|negad/i.test(l)).length
  const base = { verde: false, resposta: '', negadas, envelope: null }
  if (r.estourou) return { ...base, motivo: 'estourou o tempo (processo morto)' }
  const e = json(r.stdout)
  if (!e) return { ...base, motivo: `saida sem JSON (codigo ${r.code})` }
  base.envelope = e
  if (r.code !== 0) return { ...base, motivo: `codigo ${r.code}: ${e.error || e.status || 'sem detalhe'}` }
  if (e.status !== 'SUCCESS') return { ...base, motivo: `status ${e.status}: ${e.error || 'sem detalhe'}` }
  if (e.finished_reason === 'print_timeout') return { ...base, motivo: 'estourou o print-timeout (resposta parcial)' }
  const resp = String(e.response ?? '')
  if (!resp.includes(marca)) return { ...base, motivo: 'resposta sem a marca de fim (pedido cortado ou resposta inventada)' }
  const resto = resp.split(marca).join('').trim()
  if (!/\p{L}/u.test(resto)) return { ...base, motivo: 'resposta sem nada alem da marca de fim' }
  if (!pastaVazia) return { ...base, motivo: 'a pasta de trabalho mudou durante a revisao (o agy gravou algo)' }
  return { ...base, verde: true, motivo: null, resposta: resto }
}

// roda uma revisao. Nunca lanca por causa do agy: devolve { verde, motivo, ... } e quem chama decide
export async function revisarComAgy({
  pacote, agy = acharAgy(), rodar = executar, env = process.env, limiteMs = LIMITE_MS, modelo = null, log = () => {},
}) {
  const marca = `FIM-${randomBytes(8).toString('hex')}`
  const pedido = montarPedido(pacote, marca)
  const tamanho = Buffer.byteLength(pedido)
  const falhou = (motivo, extra = {}) => ({ verde: false, motivo, resposta: '', tamanho, modelo: null, sobra: [], negadas: 0, ...extra })
  if (!agy) return falhou('agy nao instalado')
  if (tamanho > TETO_BYTES) return falhou(`pedido de ${tamanho} bytes passa do teto de ${TETO_BYTES} (o agy corta calado perto de 191470); revise em partes`)
  const antes = await preVoo({ agy, rodar, env })
  if (!antes.ok) return falhou(antes.motivo)
  if (antes.fracao < PISO_COTA) return falhou(`cota da semana baixa (${Math.round(antes.fracao * 100)}%)`, { fracaoAntes: antes.fracao })
  let escolha = modelo ? { modelo, sobra: [] } : null
  if (!escolha) {
    let m
    try { m = await rodar(agy, ['models'], { env: ambienteLimpo(env), limiteMs: 60000 }) } catch (e) { return falhou(`nao deu pra abrir o agy (${e.code || e.message})`, { fracaoAntes: antes.fracao }) }
    escolha = escolherModelo(`${m.stdout ?? ''}\n${m.stderr ?? ''}`)
    if (!escolha) return falhou('lista de modelos vazia ou com erro (deslogado?)', { fracaoAntes: antes.fracao })
    if (escolha.sobra.length) log(`[agy] modelo ${escolha.modelo}; ficaram de fora: ${escolha.sobra.join(', ')}`)
  }
  const v = await rodar(agy, ['--version'], { env: ambienteLimpo(env), limiteMs: 30000 }).catch(() => ({}))
  const versao = String(v.stdout ?? '').trim() || null
  const pasta = mkdtempSync(join(tmpdir(), 'revisor-agy-'))
  try {
    const trabalho = join(pasta, 'trabalho')
    mkdirSync(trabalho)
    const settings = join(pasta, 'settings.json')
    writeFileSync(settings, JSON.stringify(montarSettings()))
    const segundos = Math.max(30, Math.floor(limiteMs / 1000) - 30)
    const args = ['--output-format', 'json', '--print-timeout', `${segundos}s`, '--settings', settings, '--model', escolha.modelo]
    let r
    try { r = await rodar(agy, args, { entrada: pedido, cwd: trabalho, env: ambienteLimpo(env), limiteMs }) } catch (e) { return falhou(`nao deu pra abrir o agy (${e.code || e.message})`, { modelo: escolha.modelo, fracaoAntes: antes.fracao }) }
    const pastaVazia = readdirSync(trabalho).length === 0
    const a = avaliar({ r, marca, pastaVazia })
    const depois = await preVoo({ agy, rodar, env })
    return {
      ...a, tamanho, modelo: escolha.modelo, sobra: escolha.sobra, versao,
      fracaoAntes: antes.fracao, fracaoDepois: depois.ok ? depois.fracao : null, usage: a.envelope?.usage ?? null,
    }
  } finally {
    rmSync(pasta, { recursive: true, force: true })
  }
}
