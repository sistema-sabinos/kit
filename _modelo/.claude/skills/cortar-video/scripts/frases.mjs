// Junta as palavras da transcricao em frases com o tempo e grava um transcricao.md legivel, pra IA escolher
// os trechos do /cortar-video. A transcricao vem do transcrever.mjs do motor (formato Caption do Remotion:
// [{ text, startMs, endMs, ... }], com espaco no comeco de cada palavra) ou pronta, no mesmo formato.
// A frase quebra em pausa de 0,7 s ou mais, em ponto final, interrogacao ou exclamacao, e quando passa de
// 20 s sem nenhum dos dois (fala corrida sem pontuacao viraria uma frase de minutos).
//
// uso: node .claude/skills/cortar-video/scripts/frases.mjs <palavras.json> <transcricao.md>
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

export function gerarTranscricao(entrada, saida) {
  if (!existsSync(entrada)) throw new Error(`nao achei a transcricao ${entrada}`)
  let lista
  try { lista = JSON.parse(readFileSync(entrada, 'utf8')) } catch { throw new Error(`a transcricao ${entrada} nao e um JSON valido`) }
  const frases = agruparFrases(lerPalavras(lista))
  mkdirSync(dirname(resolve(saida)), { recursive: true })
  writeFileSync(saida, transcricaoMd(frases, { nome: basename(entrada) }))
  return frases
}

function chamadoDireto() {
  if (!process.argv[1]) return false
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (chamadoDireto()) {
  const [entrada, saida] = process.argv.slice(2)
  if (!entrada || !saida) {
    console.error('uso: node frases.mjs <palavras.json> <transcricao.md>')
    process.exitCode = 1
  } else {
    try {
      const frases = gerarTranscricao(entrada, saida)
      console.log(`Pronto: ${frases.length} frases em ${saida}`)
    } catch (e) {
      console.error(e.message)
      process.exitCode = 1
    }
  }
}
