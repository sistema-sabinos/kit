// Chama o Claude trancado pras duas leituras do /conselho que saem da conversa: o Conferente (so a internet) e a vistoria (so o codigo
// que vai no pedido). As duas rodam fora do projeto e so na assinatura; o que fazer com a resposta e do script que chamou.
// O --restricted tira o terminal, prende a leitura na pasta em que o filho roda e deixa de fora a configuracao e o CLAUDE.md da pessoa.
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HOOKS = new URL('../../../hooks/', import.meta.url)
const TRANCA = ['-p', '--restricted', '--permission-mode', 'dontAsk', '--strict-mcp-config', '--no-session-persistence', '--output-format', 'stream-json', '--verbose', '--model', 'opus']
// o --restricted e da 2.1.248; o onFailure do hook da porta, que barra em vez de deixar passar quando o hook quebra, ja existe nesta
const MINIMA = '2.1.328'
// regua do aviso: uma conversa normal da 0,32 dolar na tabela (medida de 2026-11-14). Nada disso se cobra dentro do plano
const CONVERSAS_POR_DOLAR = 3.1
const LF = String.fromCharCode(10)

// erro com a frase que a pessoa pode ler; qualquer outro erro e defeito do script
export const recado = texto => Object.assign(new Error(texto), { recado: true })
export const usoErrado = texto => Object.assign(recado(texto), { uso: true })
export const inteiro = n => Math.round(n).toLocaleString('pt-BR')
export function opcao(args, nome) { const i = args.indexOf(nome); return i < 0 ? undefined : args[i + 1] }
export const REUNIAO = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/

export function chamadoDireto(url) {
  try { return realpathSync(fileURLToPath(url)) === realpathSync(process.argv[1]) } catch { return false }
}
// Roda o comando e transforma recado em frase; uso errado sai 2, o resto 1
export async function comando(fazer) {
  try { console.log(await fazer(process.argv.slice(2))) } catch (e) {
    console.error(e.recado ? e.message : `o script quebrou: ${e.stack}`)
    process.exitCode = e.uso ? 2 : 1
  }
}

// A pasta-mae tem esta mesma skill e nao tem hooks/: la estas leituras nao rodam
export async function pecas() {
  const traz = arquivo => {
    const onde = new URL(arquivo, HOOKS)
    if (!existsSync(onde)) throw recado('isto só roda dentro de um projeto do SabinOS: abra a pasta do projeto e me peça de novo')
    return import(onde.href)
  }
  return { ...(await traz('lib/claude-filho.mjs')), ...(await traz('auto-sync.mjs')) }
}

const maisVelha = (a, b) => { const [x, y] = [a, b].map(v => v.split('.').map(Number)), i = x.findIndex((n, j) => n !== y[j]); return i >= 0 && x[i] < y[i] }

// Acha o Claude Code e confere login e versao antes de gastar qualquer coisa
export async function abrir(env = process.env) {
  const p = await pecas(), limpo = p.ambienteDoFilho(env), cwd = p.pastaNeutra()
  let claude
  try { claude = p.acharClaude({ env: limpo }) } catch { throw recado('não achei o Claude Code neste computador') }
  if (env.NODE_TEST_CONTEXT && !/\.mjs$/i.test(claude.antes[0] ?? '')) throw recado('teste sem o Claude de mentira: o de verdade gastaria cota')
  if (!await p.naAssinatura({ claude, env: limpo, cwd, prazoMs: 30_000 })) throw recado('o Claude Code não está no login da assinatura, e fora dela isto seria cobrado. Nada rodou')
  const v = await p.rodarFilho({ comando: claude.comando, args: [...claude.antes, '--version'], env: limpo, cwd, prazoMs: 30_000, quem: 'a versão' }).catch(() => null)
  const versao = /\d+\.\d+\.\d+/.exec(v?.saida ?? '')?.[0]
  if (!versao || maisVelha(versao, MINIMA)) throw recado(`seu Claude Code está na versão ${versao ?? 'que não consegui ler'} e isto pede a ${MINIMA} ou mais nova. Me peça "atualiza o Claude Code"`)
  return { ...p, claude, env: limpo, versao, inicio: Date.now(), gasto: { tokens: 0, conversas: 0 } }
}

const evento = linha => { try { return JSON.parse(linha) } catch { return null } }
const PORQUE = { login: 'o login da assinatura caiu; entre de novo no Claude Code', rede: 'sem internet agora', versao: 'esta versão do Claude Code não conhece uma opção; me peça "atualiza o Claude Code"' }

// Uma pergunta, uma resposta. Para no meio se a cota do plano acabar e a chamada entrar no uso extra, que e pago
async function perguntar(c, { args, settings = {}, entrada, cwd, prazoMs, quem }) {
  let sobra = ''
  const vigiar = pedaco => {
    const linhas = (sobra + pedaco).split(LF)
    sobra = linhas.pop()
    return linhas.some(l => l.includes('isUsingOverage') && evento(l)?.rate_limit_info?.isUsingOverage) ? recado('a cota do seu plano acabou e esta leitura entrou no uso extra, que é pago: parei na hora, e pode aparecer uma cobrança pequena. Quando a cota virar, rode de novo') : null
  }
  let r
  try {
    r = await c.rodarFilho({ comando: c.claude.comando, args: [...c.claude.antes, ...TRANCA, '--settings', JSON.stringify({ language: 'portuguese', ...settings }), ...args], env: c.env, cwd, entrada, prazoMs, quem, vigiar })
  } catch (e) { throw e.recado ? e : recado(e.prazo ? `${e.message}; rode de novo` : `não consegui chamar o Claude Code (${e.code ?? e.message})`) }
  const eventos = r.saida.split(LF).map(evento).filter(Boolean), fim = eventos.findLast(e => e.type === 'result'), uso = Object.values(fim?.modelUsage ?? {})
  // o que ja foi gasto conta mesmo quando a resposta nao presta; leitura de cache fica de fora, e a chamada parada no meio nao diz o gasto
  c.gasto.tokens += uso.reduce((a, u) => a + (u.inputTokens ?? 0) + (u.cacheCreationInputTokens ?? 0) + (u.outputTokens ?? 0), 0)
  c.gasto.conversas += (fim?.total_cost_usd ?? 0) * CONVERSAS_POR_DOLAR
  c.modelo = eventos.find(e => e.subtype === 'init')?.model ?? c.modelo
  if (r.status === 0 && fim && !fim.is_error && String(fim.result ?? '').trim()) return fim.result
  const erro = String(fim?.result ?? r.erro ?? ''), classe = c.classeDoErro(erro)
  if (classe === 'cota') {
    const volta = eventos.findLast(e => e.rate_limit_info?.resetsAt)?.rate_limit_info.resetsAt
    throw recado(`a cota do seu plano acabou por agora${volta ? ` e volta em ${new Date(volta * 1000).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : ''}. Rode de novo depois`)
  }
  throw recado(PORQUE[classe] ?? `o Claude não respondeu (${erro.trim().slice(0, 200) || `código ${r.status}`})`)
}

// Tira o JSON da resposta mesmo com cerca de codigo ou frase em volta; duas tentativas. O podeSeguir barra (jogando o erro) antes de cada uma:
// quem le em grupo para tambem a segunda chance de um quando outro ja caiu
export async function perguntarJson(c, pedido, campo) {
  for (let i = 0; i < 2; i++) {
    pedido.podeSeguir?.()
    const t = await perguntar(c, pedido), a = t.indexOf('{'), j = a < 0 ? null : evento(t.slice(a, t.lastIndexOf('}') + 1))
    if (Array.isArray(j?.[campo])) return { ...j, [campo]: j[campo].filter(x => x && typeof x === 'object') }
  }
  throw recado(`${pedido.quem} respondeu fora do combinado duas vezes; rode de novo`)
}

// Pasta neutra so desta leitura. Sai no fim, com erro ou sem, junto com a sobra que o filho deixa em ~/.claude/projects (as vezes com
// trecho do codigo). O nome sorteado garante que nenhuma das duas e pasta da pessoa
export async function emPastaNeutra(c, nome, fazer) {
  const pasta = mkdtempSync(join(c.pastaNeutra(), `sabinos-${nome}-`))
  try { return await fazer(pasta) } finally {
    const sobra = join(c.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'projects', pasta.replace(/[^A-Za-z0-9]/g, '-'))
    for (const p of [pasta, sobra]) {
      try { rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { console.error(`não consegui apagar ${p}: pode apagar na mão`) }
    }
  }
}

const PESSOAL = [
  ['e-mail', /[\w.+-]+(?:@|%40)[\w-]+(?:\.[\w-]+)+/i],
  ['CNPJ', /(?<![\dA-Z])(?:\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}|[\dA-Z]{2}\.[\dA-Z]{3}\.[\dA-Z]{3}\/[\dA-Z]{4}-\d{2})(?!\d)/i],
  ['CPF', /(?<!\d)\d{3}[.\s]?\d{3}[.\s]?\d{3}[-\s]?\d{2}(?!\d)/],
  ['telefone', /(?<!\d)(?:\+?55[\s-]?)?\(?\d{2}\)?[\s-]?(?:9[\s.-]?)?\d{4}[\s.-]?\d{4}(?!\d)/],
  // sem o DDD so conta com o tracinho no meio: 9 numeros corridos podem ser codigo de produto
  ['telefone', /(?<!\d)9\d{4}[\s.-]\d{4}(?!\d)/],
]
export const temEmail = texto => PESSOAL[0][1].test(texto)
const simples = t => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
// entre um nome e outro cabem ate 3 palavras: a pessoa da ficha maria-dores aparece como Maria Souza das Dores
const ENTRE_NOMES = '(?:[^a-z0-9]*|(?:[^a-z0-9]+[a-z0-9]+){1,3}[^a-z0-9]+)'
export function temNome(texto, nomes) {
  const t = simples(texto)
  return nomes.some(n => { const p = simples(n).split(/[^a-z0-9]+/).filter(Boolean); return p.length > 0 && new RegExp(`(?<![a-z0-9])${p.join(ENTRE_NOMES)}(?![a-z0-9])`).test(t) })
}
// O tipo do dado que nao pode sair, ou null. Nunca devolve o valor
export const dadoPessoal = (texto, nomes = []) => PESSOAL.find(([, re]) => re.test(texto))?.[0] ?? (temNome(texto, nomes) ? 'nome de pessoa' : null)
// os nomes que o projeto conhece: um arquivo por pessoa. Pasta que existe e nao abre para tudo, senao o nome sairia sem ninguem conferir
export function nomesDoProjeto(raiz) {
  const pasta = join(raiz, '_contexto', 'pessoas')
  if (!existsSync(pasta)) return []
  try { return readdirSync(pasta).filter(f => f.endsWith('.md') && !/^readme/i.test(f)).map(f => f.slice(0, -3)) } catch (e) { throw recado(`não consegui ler a pasta _contexto/pessoas (${e.code}), e sem ela não dá pra conferir se vai nome de gente junto`) }
}
// Recusa texto com dado de pessoa ou cara de chave, dizendo a linha e o tipo, nunca o valor
export function recusarDado(p, texto, onde, nomes) {
  const ruins = texto.split(/\r?\n/).flatMap((l, i) => { const tipo = p.caraDeChave(l) ?? dadoPessoal(l, nomes); return tipo ? [`linha ${i + 1}: ${tipo}`] : [] })
  // o nome que a quebra de linha partiu nenhuma linha mostra sozinha
  if (!ruins.length && temNome(texto, nomes)) ruins.push('nome de pessoa, partido em duas linhas')
  if (ruins.length) throw recado(`${onde} tem dado que não pode sair daqui (${ruins.join('; ')}). Troque pelo papel (cliente, fornecedor, o app) e rode de novo`)
}
