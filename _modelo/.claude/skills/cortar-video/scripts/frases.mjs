// Junta as palavras da transcricao em frases com o tempo e grava um transcricao.md legivel, pra IA escolher
// os trechos do /cortar-video. A transcricao vem do transcrever.mjs do motor (formato Caption do Remotion:
// [{ text, startMs, endMs, ... }], com espaco no comeco de cada palavra) ou pronta, no mesmo formato.
// A frase quebra em pausa de 0,7 s ou mais, em ponto final, interrogacao ou exclamacao, e quando passa de
// 20 s sem nenhum dos dois (fala corrida sem pontuacao viraria uma frase de minutos).
// Na transcricao do som que o fala.mjs preparou, com as pausas encurtadas, cada palavra volta antes pro tempo do video,
// pelo <transcricao>.pausas.json, e o palavras.json que o resto da skill le sai com esse tempo.
//
// uso: node .claude/skills/cortar-video/scripts/frases.mjs <slug>-fala.json <transcricao.md> <palavras.json>
//      node .claude/skills/cortar-video/scripts/frases.mjs <palavras.json> <transcricao.md>      (transcricao ja pronta)
// Saida: 0 gravou; 1 transcricao fora do formato ou arquivo que falta.
import { existsSync, readFileSync, writeFileSync, mkdirSync, realpathSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const PAUSA_MS = 700
export const MAX_FRASE_MS = 20000
const FIM_DE_FRASE = /[.?!]["')\]]*$/

// Confere o formato e devolve as palavras em segundos, na ordem do tempo. Lanca erro que diz o que falta.
export function lerPalavras(lista) {
  if (!Array.isArray(lista) || lista.length === 0) {
    throw new Error('a transcricao esta vazia ou fora do formato: o arquivo precisa ser uma lista de palavras [{ "text", "startMs", "endMs" }], como a que o transcrever.mjs grava')
  }
  const palavras = lista.map((p, i) => {
    const ok = p && typeof p.text === 'string' && Number.isFinite(p.startMs) && Number.isFinite(p.endMs) && p.endMs >= p.startMs
    if (!ok) throw new Error(`a palavra ${i + 1} da transcricao esta fora do formato (precisa de "text", "startMs" e "endMs", com o fim depois do comeco)`)
    return { texto: p.text.trim(), ini: p.startMs / 1000, fim: p.endMs / 1000 }
  }).filter((p) => p.texto)
  if (!palavras.length) throw new Error('a transcricao nao tem nenhuma palavra com texto')
  return palavras.sort((a, b) => a.ini - b.ini)
}

// lista: as palavras no tempo do som com as pausas encurtadas. pedacos: o que o fala.mjs deixou nele, em segundos do video.
// O whisper cola uma palavra na outra, estica a que vem antes do silencio ou do barulho, e as vezes adianta a frase inteira. O
// timestampMs (o DTW dele) diz quando a palavra foi ouvida, e cai perto do fim dela: 0,3 s antes dele ela esta comecando ou no meio
// (medido contra a voz do Windows, modelos medium e small, 2026-12-31). Esse instante diz de que lado da pausa a palavra fica; ela
// comeca entre o da anterior e o dela, vai no maximo 1 s pra cada lado de onde foi ouvida, e acaba antes de a seguinte comecar. Sem
// o timestampMs, vale o meio da palavra. E nenhuma passa de onde a voz para, nem comeca antes de onde ela volta.
export function devolverTempo(lista, pedacos) {
  const entre = (t, de, ate) => Math.min(Math.max(t, de), ate)
  let som = 0, antes = 0
  const mapa = pedacos.map((p) => { const de = som; som += p.som[1] - p.som[0]; return { ...p, de, ate: som } })
  const palavras = lista.map((p) => {
    const ini = p.startMs / 1000, fim = p.endMs / 1000, temDtw = Number.isFinite(p.timestampMs)
    const dita = Math.max(antes, temDtw ? p.timestampMs / 1000 - 0.3 : (ini + fim) / 2)
    const m = mapa.find((x) => dita < x.ate) ?? mapa.at(-1)
    const volta = (t) => Math.round(entre(t - m.de + m.som[0], m.voz[0], m.voz[1]) * 1000)
    const de = entre(ini, Math.max(antes, dita - 0.7), dita), ate = entre(fim, dita + 0.3, dita + 1.3)
    antes = dita
    return { ...p, startMs: volta(de), endMs: volta(ate), ...(temDtw && { timestampMs: volta(p.timestampMs / 1000) }) }
  })
  return palavras.map((p, k) => ({ ...p, endMs: Math.min(p.endMs, palavras[k + 1]?.startMs ?? Infinity) }))
}

export function agruparFrases(palavras, { pausaMs = PAUSA_MS, maxMs = MAX_FRASE_MS } = {}) {
  const frases = []
  let atual = null
  for (const p of palavras) {
    const quebra = !atual
      || (p.ini - atual.fim) * 1000 >= pausaMs
      || FIM_DE_FRASE.test(atual.ultima)
      || (p.fim - atual.ini) * 1000 > maxMs
    if (quebra) {
      atual = { ini: p.ini, fim: p.fim, palavras: [p.texto], ultima: p.texto }
      frases.push(atual)
    } else {
      atual.fim = Math.max(atual.fim, p.fim)
      atual.palavras.push(p.texto)
      atual.ultima = p.texto
    }
  }
  return frases.map((f) => ({ ini: f.ini, fim: f.fim, texto: f.palavras.join(' '), palavras: f.palavras.length }))
}

// 75 -> "1:15"; 3725 -> "1:02:05"
export function relogio(seg) {
  const s = Math.max(0, Math.floor(seg))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60
  const dois = (n) => String(n).padStart(2, '0')
  return h ? `${h}:${dois(m)}:${dois(r)}` : `${m}:${dois(r)}`
}

export function transcricaoMd(frases, { nome = 'o video' } = {}) {
  const palavras = frases.reduce((s, f) => s + f.palavras, 0)
  const fim = frases.length ? frases[frases.length - 1].fim : 0
  const linhas = [
    `# Transcricao de ${nome}`,
    '',
    `${frases.length} frases, ${palavras} palavras, fala ate ${relogio(fim)}.`,
    'Cada linha: [minuto:segundo] inicio-fim em segundos, e o que foi falado. Use os segundos no cortes.json.',
    '',
    ...frases.map((f) => `[${relogio(f.ini)}] ${f.ini.toFixed(2)}-${f.fim.toFixed(2)} ${f.texto}`),
  ]
  return linhas.join('\n') + '\n'
}

export function gerarTranscricao(entrada, saida, palavrasJson) {
  if (!existsSync(entrada)) throw new Error(`nao achei a transcricao ${entrada}`)
  let lista
  try { lista = JSON.parse(readFileSync(entrada, 'utf8')) } catch { throw new Error(`a transcricao ${entrada} nao e um JSON valido`) }
  const pausas = entrada.replace(/(\.json)?$/i, '.pausas.json')
  if (palavrasJson && !existsSync(pausas)) throw new Error(`nao achei ${pausas}: sem ele o tempo do video nao volta; rode o fala.mjs e a transcricao de novo`)
  if (!palavrasJson && existsSync(pausas)) throw new Error(`a transcricao ${entrada} saiu do som com as pausas encurtadas: no terceiro argumento, diga onde gravar o palavras.json com o tempo do video`)
  // antes do lerPalavras: com musica por cima da voz, o whisper escreve palavra com o fim antes do comeco, e o DTW acerta ela
  if (palavrasJson && Array.isArray(lista)) lista = devolverTempo(lista, JSON.parse(readFileSync(pausas, 'utf8')).pedacos)
  const frases = agruparFrases(lerPalavras(lista))
  if (palavrasJson) writeFileSync(palavrasJson, JSON.stringify(lista, null, 2) + '\n')
  mkdirSync(dirname(resolve(saida)), { recursive: true })
  writeFileSync(saida, transcricaoMd(frases, { nome: basename(palavrasJson ?? entrada) }))
  return frases
}

function chamadoDireto() {
  if (!process.argv[1]) return false
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (chamadoDireto()) {
  const [entrada, saida, palavrasJson] = process.argv.slice(2)
  if (!entrada || !saida) {
    console.error('uso: node frases.mjs <slug>-fala.json <transcricao.md> <palavras.json>, ou <palavras.json> <transcricao.md> com a transcricao ja pronta')
    process.exitCode = 1
  } else {
    try {
      const frases = gerarTranscricao(entrada, saida, palavrasJson)
      console.log(`Pronto: ${frases.length} frases em ${saida}`)
    } catch (e) {
      console.error(e.message)
      process.exitCode = 1
    }
  }
}
