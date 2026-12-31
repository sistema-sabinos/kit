// Confere a lista de cortes que a IA propos (cortes.json) contra a transcricao, antes de mostrar ao aluno e
// antes de cortar. Recusa: duracao fora de 10 s a 180 s (3 min, o teto da recomendacao pra quem nao segue o
// perfil), cortes que se sobrepoem, motivo com menos de duas palavras, titulo, gancho ou legenda vazios, gancho
// que nao e falado no comeco do trecho, trecho sem fala, e o video sem direito de uso: sem o campo "origem", com
// "terceiro", ou "autorizado" sem "autorizacao".
// Inicio e fim caem na borda de uma palavra. Tempo a menos de 1 s do comeco ou do fim de uma frase vale essa borda, porque a
// transcricao mostra frases e quem olha o relogio do video pede em segundo inteiro; longe delas, a palavra entra quando o
// pedido passa da metade dela. A folga e a do corte sugerido do motor (0,20 s antes e 0,15 s depois, nunca passando do meio
// da pausa ate a palavra vizinha: editar-video/motor/scripts/assistir-cru.py, cortes_sugeridos). Tempo no silencio vale como
// foi pedido, parando antes da palavra vizinha, e a lista diz quantos segundos sem fala entraram naquela ponta.
//
// uso: node .claude/skills/cortar-video/scripts/conferir-cortes.mjs <pasta-do-corte>
//      (le <pasta>/cortes.json e <pasta>/palavras.json; imprime a lista encaixada, em linhas curtas)
// Saida: 0 lista boa; 1 recusada (cada motivo numa linha) ou arquivo que falta.
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { RAIZ } from '../../conectar/scripts/lib/raiz.mjs'
import { agruparFrases, lerPalavras, relogio } from './frases.mjs'

export const MIN_S = 10
export const MAX_S = 180
export const FOLGA_ANTES = 0.2
export const FOLGA_DEPOIS = 0.15
const PERTO = 1 // segundos: a distancia em que a borda da frase vale mais que o tempo pedido
export const ORIGENS = ['meu', 'autorizado', 'terceiro']
const NA_LISTA = 10 // palavras do comeco e do fim do trecho que a lista mostra

const texto = (v) => typeof v === 'string' && v.trim().length > 0
const palavrasDe = (v) => (texto(v) ? v.trim().split(/\s+/).length : 0)
const r2 = (n) => Math.round(n * 100) / 100

// As bordas de frase perto do pedido, cada uma com a palavra que ela deixa na ponta do trecho e ate onde vai o silencio. O
// pedido que ja entrou na frase vizinha, a menos de 1 s, deixa ela de fora e leva o silencio de entre as duas.
function bordasDeFrase(inicio, fim, palavras) {
  const doInicio = [], doFim = []
  let a = 0
  for (const f of agruparFrases(palavras)) {
    const z = a + f.palavras - 1
    doInicio.push({ longe: Math.abs(inicio - f.ini), palavra: a, silencio: f.ini })
    doFim.push({ longe: Math.abs(fim - f.fim), palavra: z, silencio: f.fim })
    if (inicio <= f.fim) doInicio.push({ longe: f.fim - inicio, palavra: z + 1, silencio: inicio })
    if (fim >= f.ini) doFim.push({ longe: fim - f.ini, palavra: a - 1, silencio: fim })
    a = z + 1
  }
  return [doInicio, doFim].map((bordas) => bordas.reduce((x, y) => (y.longe < x.longe ? y : x), { longe: PERTO }))
}

// palavras em segundos, na ordem (saida do lerPalavras). Devolve o inicio e o fim encaixados, a primeira e a ultima palavra
// e os segundos sem fala de cada ponta (mudo), ou null quando ninguem fala entre os dois tempos.
export function encaixar(inicio, fim, palavras) {
  const meio = (p) => (p.ini + p.fim) / 2
  const [bi, bf] = bordasDeFrase(inicio, fim, palavras)
  const i = bi.palavra ?? palavras.findIndex((p) => inicio <= meio(p))
  const j = bf.palavra ?? palavras.findLastIndex((p) => fim >= meio(p))
  if (i < 0 || j < i) return null
  const a = palavras[i], b = palavras[j], antes = palavras[i - 1], depois = palavras[j + 1]
  const ini = Math.max(0, Math.min(a.ini, Math.max(a.ini - FOLGA_ANTES, antes ? (antes.fim + a.ini) / 2 : 0)))
  const fi = Math.max(b.fim, Math.min(b.fim + FOLGA_DEPOIS, depois ? (b.fim + depois.ini) / 2 : Infinity))
  // o silencio pedido entra, sem pisar na folga da palavra vizinha
  const de = Math.min(ini, Math.max(bi.silencio ?? inicio, antes ? antes.fim + FOLGA_DEPOIS : 0))
  const ate = Math.max(fi, Math.min(bf.silencio ?? fim, depois ? depois.ini - FOLGA_ANTES : Infinity))
  return { inicio: r2(de), fim: r2(ate), primeira: i, ultima: j, mudo: { inicio: r2(a.ini - de), fim: r2(ate - b.fim) } }
}

// O silencio que entrou no corte, dito pro aluno. Menos de meio segundo e so a folga.
function linhasSemFala(mudo) {
  return [['começo', mudo.inicio], ['fim', mudo.fim]].filter(([, seg]) => seg >= 0.5).map(([lado, seg]) => {
    const n = seg.toFixed(1).replace('.0', '')
    return `No ${lado}: mais ${n.replace('.', ',')} segundo${Number(n) < 2 ? '' : 's'} sem fala.`
  })
}

const soltas = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []

// quantas palavras de a aparecem em b na mesma ordem (a maior sequencia comum)
function emOrdem(a, b) {
  let linha = Array(b.length + 1).fill(0)
  for (const x of a) {
    const nova = [0]
    b.forEach((y, k) => nova.push(x === y ? linha[k] + 1 : Math.max(linha[k + 1], nova[k])))
    linha = nova
  }
  return linha[b.length]
}

// O gancho e a primeira frase do trecho, como foi falada: metade das palavras dele, na ordem, tem de estar no comeco,
// com ate 5 de entrada antes ("entao, gente, olha so"). Palavra que o transcritor ouviu diferente passa, e frase de
// outro trecho nao: em 4000 ganchos sorteados de 87 textos do kit, todo gancho certo com uma palavra trocada passou, e
// 0,4% dos de outro trecho (2026-12-31)
function ganchoNoComeco(gancho, fala) {
  const g = soltas(gancho)
  return g.length > 0 && emOrdem(g, soltas(fala.slice(0, g.length + 5).join(' '))) >= g.length / 2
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
    if (!e) { erros.push(`${nome}: ninguem fala entre ${c.inicio} e ${c.fim} s; confira os tempos na transcricao`); return }
    const duracao = r2(e.fim - e.inicio)
    if (duracao < MIN_S) erros.push(`${nome}: tem ${duracao} s depois do encaixe na palavra, abaixo de ${MIN_S} s`)
    if (duracao > MAX_S) erros.push(`${nome}: tem ${duracao} s depois do encaixe na palavra e passa de ${MAX_S} s (3 min); encurte o trecho`)
    // o que o trecho fala de verdade no comeco e no fim: e isso que a lista mostra, no lugar do gancho digitado
    const fala = palavras.slice(e.primeira, e.ultima + 1).map((p) => p.texto), resto = fala.length > NA_LISTA ? '...' : ''
    const comeca = fala.slice(0, NA_LISTA).join(' ') + resto, termina = resto + fala.slice(-NA_LISTA).join(' ')
    if (texto(c.gancho) && !ganchoNoComeco(c.gancho, fala)) erros.push(`${nome}: o gancho digitado ("${c.gancho}") nao esta no comeco do trecho, que comeca com "${comeca}" e termina com "${termina}". Trecho errado: acerte o inicio e o fim. Trecho certo: copie no gancho a primeira frase dele`)
    cortes.push({ n, inicio: e.inicio, fim: e.fim, duracao, titulo: c.titulo, gancho: c.gancho, comeca, termina, mudo: e.mudo, motivo: c.motivo, legenda: c.legenda, pedido: { inicio: c.inicio, fim: c.fim } })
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
    `${r.cortes.length} cortes conferidos. Vídeo: ${dono}.`,
    ...r.cortes.flatMap((c) => [`${c.n}. ${relogio(c.inicio)} a ${relogio(c.fim)} (${Math.round(c.duracao)} s) ${c.titulo}`,
      ...[`Começa: "${c.comeca}"`, `Termina: "${c.termina}"`, ...linhasSemFala(c.mudo)].map((l) => `   ${l}`)]),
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
