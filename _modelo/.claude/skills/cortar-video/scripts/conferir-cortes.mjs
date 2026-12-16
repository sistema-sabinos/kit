// Confere a lista de cortes que a IA propos (cortes.json) contra a transcricao, antes de mostrar ao aluno e
// antes de cortar. Recusa: duracao fora de 10 s a 180 s (3 min, o teto da recomendacao pra quem nao segue o
// perfil), cortes que se sobrepoem, motivo com menos de duas palavras, titulo, gancho ou legenda vazios, e o
// video sem direito de uso: sem o campo "origem", com "terceiro", ou "autorizado" sem "autorizacao".
// Inicio e fim se encaixam na fronteira da palavra mais perto, com a mesma folga do corte sugerido do motor
// (0,20 s antes e 0,15 s depois, nunca passando do meio da pausa ate a palavra vizinha:
// editar-video/motor/scripts/assistir-cru.py, cortes_sugeridos).
//
// uso: node .claude/skills/cortar-video/scripts/conferir-cortes.mjs <pasta-do-corte>
//      (le <pasta>/cortes.json e <pasta>/palavras.json; imprime a lista encaixada, em linhas curtas)
// Saida: 0 lista boa; 1 recusada (cada motivo numa linha) ou arquivo que falta.
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { RAIZ } from '../../conectar/scripts/lib/raiz.mjs'
import { lerPalavras, relogio } from './frases.mjs'

export const MIN_S = 10
export const MAX_S = 180
export const FOLGA_ANTES = 0.2
export const FOLGA_DEPOIS = 0.15
export const ORIGENS = ['meu', 'autorizado', 'terceiro']

const texto = (v) => typeof v === 'string' && v.trim().length > 0
const palavrasDe = (v) => (texto(v) ? v.trim().split(/\s+/).length : 0)
const r2 = (n) => Math.round(n * 100) / 100

function maisPerto(palavras, campo, alvo) {
  let k = 0
  for (let i = 1; i < palavras.length; i++) if (Math.abs(palavras[i][campo] - alvo) < Math.abs(palavras[k][campo] - alvo)) k = i
  return k
}

// palavras em segundos, na ordem (saida do lerPalavras). Devolve o inicio e o fim encaixados, ou null.
export function encaixar(inicio, fim, palavras) {
  const i = maisPerto(palavras, 'ini', inicio)
  const j = maisPerto(palavras, 'fim', fim)
  if (j < i) return null
  const a = palavras[i], b = palavras[j]
  const antes = i > 0 ? (palavras[i - 1].fim + a.ini) / 2 : 0
  const depois = j + 1 < palavras.length ? (b.fim + palavras[j + 1].ini) / 2 : Infinity
  const ini = Math.max(0, Math.min(a.ini, Math.max(a.ini - FOLGA_ANTES, antes)))
  const fi = Math.max(b.fim, Math.min(b.fim + FOLGA_DEPOIS, depois))
  return { inicio: r2(ini), fim: r2(fi), primeira: i, ultima: j }
}

export function conferirCortes(dados, listaPalavras) {
  const erros = []
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return { ok: false, erros: ['o cortes.json precisa ser um objeto com "video", "origem" e "cortes"'], cortes: [] }
  if (!texto(dados.video)) erros.push('falta o campo "video" com o caminho do video longo')

  const origem = dados.origem
  if (origem === undefined || origem === null || origem === '') {
    erros.push('falta o campo "origem" (meu, autorizado ou terceiro): sem saber de quem e o video, nenhum corte sai')
  } else if (!ORIGENS.includes(origem)) {
    erros.push(`origem "${origem}" desconhecida: use meu, autorizado ou terceiro`)
  } else if (origem === 'terceiro') {
    erros.push('o video e de terceiro: o corte nao sai. Postar o video de outra pessoa sem autorizacao derruba o post e pode travar a conta. Com a autorizacao do dono, use "origem": "autorizado" e diga em "autorizacao" quem autorizou e onde')
  } else if (origem === 'autorizado' && palavrasDe(dados.autorizacao) < 2) {
    erros.push('origem "autorizado" pede o campo "autorizacao" dizendo quem autorizou e onde (ex.: "o Joao, dono do canal, por WhatsApp em 10/12")')
  }

  let palavras = []
  try { palavras = lerPalavras(listaPalavras) } catch (e) { erros.push(e.message) }

  const lista = dados.cortes
  if (!Array.isArray(lista) || lista.length === 0) {
    erros.push('falta a lista "cortes" com pelo menos um corte')
    return { ok: false, erros, cortes: [] }
  }

  const cortes = []
  lista.forEach((c, k) => {
    const n = k + 1
    const nome = `corte ${n}`
    if (!c || typeof c !== 'object') { erros.push(`${nome}: precisa ser um objeto`); return }
    for (const campo of ['titulo', 'gancho', 'legenda']) if (!texto(c[campo])) erros.push(`${nome}: falta o campo "${campo}"`)
    if (palavrasDe(c.motivo) < 2) erros.push(`${nome}: o "motivo" precisa dizer por que o trecho fica de pe sozinho, com pelo menos duas palavras`)
    if (!Number.isFinite(c.inicio) || !Number.isFinite(c.fim)) { erros.push(`${nome}: "inicio" e "fim" precisam ser numeros, em segundos`); return }
    if (c.fim <= c.inicio) { erros.push(`${nome}: o fim (${c.fim}) vem antes do inicio (${c.inicio})`); return }
    if (!palavras.length) return
    const e = encaixar(c.inicio, c.fim, palavras)
    if (!e) { erros.push(`${nome}: depois de encaixar na palavra, o fim caiu antes do inicio; confira os tempos na transcricao`); return }
    const duracao = r2(e.fim - e.inicio)
    if (duracao < MIN_S) erros.push(`${nome}: tem ${duracao} s depois do encaixe na palavra, abaixo de ${MIN_S} s`)
    if (duracao > MAX_S) erros.push(`${nome}: tem ${duracao} s depois do encaixe na palavra e passa de ${MAX_S} s (3 min); encurte o trecho`)
    cortes.push({ n, inicio: e.inicio, fim: e.fim, duracao, titulo: c.titulo, gancho: c.gancho, motivo: c.motivo, legenda: c.legenda, pedido: { inicio: c.inicio, fim: c.fim } })
  })

  const ordem = [...cortes].sort((a, b) => a.inicio - b.inicio)
  for (let k = 1; k < ordem.length; k++) {
    const a = ordem[k - 1], b = ordem[k]
    if (b.inicio < a.fim) erros.push(`os cortes ${a.n} e ${b.n} se sobrepoem (${relogio(b.inicio)} cai dentro de ${relogio(a.inicio)} a ${relogio(a.fim)}): o mesmo trecho sairia em dois videos`)
  }
  return { ok: erros.length === 0, erros, cortes, origem, autorizacao: dados.autorizacao, video: dados.video }
}

export function resumo(r) {
  if (!r.ok) return ['Lista recusada:', ...r.erros.map((e) => `- ${e}`)].join('\n')
  const dono = r.origem === 'meu' ? 'seu' : `autorizado (${r.autorizacao})`
  return [
    `${r.cortes.length} cortes conferidos. Video: ${dono}.`,
    ...r.cortes.map((c) => `${c.n}. ${relogio(c.inicio)} a ${relogio(c.fim)} (${Math.round(c.duracao)} s) ${c.titulo}. Gancho: "${c.gancho}"`),
  ].join('\n')
}

export function lerPasta(pasta, { raiz = RAIZ } = {}) {
  const dir = isAbsolute(pasta) ? pasta : resolve(raiz, pasta)
  const ler = (nome) => {
    const arq = join(dir, nome)
    if (!existsSync(arq)) throw new Error(`nao achei ${arq}`)
    try { return JSON.parse(readFileSync(arq, 'utf8')) } catch { throw new Error(`${arq} nao e um JSON valido`) }
  }
  return { dir, dados: ler('cortes.json'), palavras: ler('palavras.json') }
}

function chamadoDireto() {
  if (!process.argv[1]) return false
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (chamadoDireto()) {
  const [pasta] = process.argv.slice(2)
  if (!pasta) {
    console.error('uso: node conferir-cortes.mjs <pasta-do-corte>   (a pasta com o cortes.json e o palavras.json)')
    process.exitCode = 1
  } else {
    try {
      const { dados, palavras } = lerPasta(pasta)
      const r = conferirCortes(dados, palavras)
      console.log(resumo(r))
      process.exitCode = r.ok ? 0 : 1
    } catch (e) {
      console.error(e.message)
      process.exitCode = 1
    }
  }
}
