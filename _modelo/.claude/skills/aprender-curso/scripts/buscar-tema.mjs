// Busca no YouTube os videos de um tema, pra quem chega na /aprender-curso so com o assunto (passo 0 da SKILL).
// Gratis e sem chave: o yt-dlp le a busca ("ytsearch10:<tema>") sem baixar nada. Roda uma busca por lingua
// (a pesquisa e mundial: ingles e portugues) e diz de que busca veio cada video.
// Fica fora: video com menos de 3 min (Shorts, trailer), video sem duracao (live) e o mesmo video nas duas
// buscas; cada canal entra com ate 3 videos, pra lista nao virar de um canal so. Mostra ate 10, alternando
// as linguas. Com o sim da pessoa, os links seguem pela lista de links soltos do passo 1.
// Uso (da raiz do projeto):
//   node .claude/skills/aprender-curso/scripts/buscar-tema.mjs --en "<tema em ingles>" --pt "<tema em portugues>" [--json]
import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fraseSair } from '../../conectar/scripts/lib/programa.mjs'

export const POR_BUSCA = 10
export const MINIMO_S = 180
export const POR_CANAL = 3
export const TETO = 10
// mesmo prazo da playlist no listar-aulas (abaixo dos 120 s em que o terminal da IA corta o comando)
const PRAZO_BUSCA_MS = 100000

// youtube:lang da lingua da busca: sem ele o YouTube traduz o titulo do video em portugues pro ingles
// (medido em 2026-12-16), e a pessoa escolhe por um titulo que o video nao tem
export function argsDaBusca(tema, lingua, limite = POR_BUSCA) {
  return ['--flat-playlist', '-J', '--no-warnings', '--extractor-args', `youtube:lang=${lingua}`, `ytsearch${limite}:${tema}`]
}

export function buscar(tema, lingua, { rodar = execFileSync, prazo = PRAZO_BUSCA_MS } = {}) {
  const saida = rodar('yt-dlp', argsDaBusca(tema, lingua), { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: prazo })
  return (JSON.parse(saida).entries ?? []).map(e => ({
    id: e.id,
    titulo: e.title ?? '',
    canal: e.channel ?? e.uploader ?? null,
    duracao: e.duration ?? null,
    url: e.url ?? e.webpage_url ?? null,
  }))
}

// As buscas uma depois da outra dividem o mesmo prazo: cada uma com o prazo inteiro passava dos 120 s do terminal
// somadas, e o terminal cortava antes do recado (revisao final do Antigravity na 5.103). buscas: [[lingua, tema]]
export function buscarTodas(buscas, { rodar = execFileSync, agora = Date.now } = {}) {
  const inicio = agora()
  return buscas.map(([lingua, tema]) => ({ lingua, itens: buscar(tema, lingua, { rodar, prazo: Math.max(1, PRAZO_BUSCA_MS - (agora() - inicio)) }) }))
}

// buscas: [{ lingua: 'en', itens }, { lingua: 'pt', itens }]. Alterna as linguas, na ordem de cada busca.
export function escolherVideos(buscas) {
  const vistos = new Set()
  const porCanal = new Map()
  const fila = buscas.map(b => b.itens.map(v => ({ ...v, lingua: b.lingua })))
  const fora = { curtos: 0, semDuracao: 0, repetidos: 0, mesmoCanal: 0 }
  const videos = []
  for (let k = 0; fila.some(f => k < f.length); k++) {
    for (const f of fila) {
      const v = f[k]
      if (!v) continue
      if (vistos.has(v.id)) { fora.repetidos++; continue }
      vistos.add(v.id)
      if (v.duracao == null) { fora.semDuracao++; continue }
      if (v.duracao < MINIMO_S) { fora.curtos++; continue }
      const canal = (v.canal ?? '').toLowerCase()
      if ((porCanal.get(canal) ?? 0) >= POR_CANAL) { fora.mesmoCanal++; continue }
      porCanal.set(canal, (porCanal.get(canal) ?? 0) + 1)
      videos.push(v)
    }
  }
  return { videos: videos.slice(0, TETO), sobra: Math.max(0, videos.length - TETO), fora }
}

// arredonda os minutos antes de separar a hora: 7180 s e 2 h 0 min, nunca 1 h 60 min (revisao final do Antigravity)
const duracaoTexto = s => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min` }
const LINGUA = { en: 'ingles', pt: 'portugues' }

export function linhasDaBusca(r) {
  const linhas = r.videos.map((v, i) => `${String(i + 1).padStart(2)}. [${LINGUA[v.lingua] ?? v.lingua}] ${v.titulo} | ${v.canal ?? 'canal sem nome'} | ${duracaoTexto(v.duracao)} | ${v.url}`)
  const f = r.fora
  linhas.push(`Fora da lista: ${f.curtos} curtos (menos de ${MINIMO_S / 60} min), ${f.semDuracao} sem duracao, ${f.repetidos} repetidos, ${f.mesmoCanal} passando de ${POR_CANAL} do mesmo canal${r.sobra ? `, ${r.sobra} alem dos ${TETO}` : ''}`)
  if (r.videos.length < 3) linhas.push('AVISO: menos de 3 videos. Pergunte a pessoa outro jeito de dizer o tema e busque de novo.')
  return linhas
}

export function recadoDaBusca(e) {
  if (e?.code === 'ETIMEDOUT') return 'A busca no YouTube demorou demais e eu parei de esperar. Quem le esta mensagem e a IA: tente de novo uma vez; se demorar de novo, peca a pessoa os links dos videos e siga pela lista de links soltos da SKILL (passo 1).'
  return `Nao consegui buscar no YouTube. Confira a internet e se o yt-dlp esta instalado. Quem le esta mensagem e a IA: se faltar o yt-dlp, diga a pessoa em uma frase, peca o sim e instale voce mesma, nunca passe o comando pra ela (Windows: winget install --id yt-dlp.yt-dlp -e --source winget --accept-source-agreements --accept-package-agreements --disable-interactivity; Mac: brew install yt-dlp; no Windows, depois peca pra pessoa ${fraseSair(undefined, 'sair')}) Detalhe: ${String(e?.message ?? e).split('\n')[0]}`
}

function chamadoDireto() {
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])
  } catch {
    return false
  }
}
if (chamadoDireto()) {
  const args = process.argv.slice(2)
  const valor = nome => { const i = args.indexOf(nome); return i < 0 ? null : args[i + 1] }
  const buscas = [['en', valor('--en')], ['pt', valor('--pt')]].filter(([, tema]) => tema && !tema.startsWith('--'))
  if (!buscas.length) {
    console.error('Uso: node .claude/skills/aprender-curso/scripts/buscar-tema.mjs --en "<tema em ingles>" --pt "<tema em portugues>" [--json]')
    process.exit(1)
  }
  let lidas
  try { lidas = buscarTodas(buscas) } catch (e) {
    console.error(recadoDaBusca(e))
    process.exit(1)
  }
  const r = escolherVideos(lidas)
  if (args.includes('--json')) console.log(JSON.stringify(r, null, 2))
  else for (const l of linhasDaBusca(r)) console.log(l)
}
