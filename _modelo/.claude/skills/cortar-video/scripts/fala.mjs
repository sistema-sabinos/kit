// Separa a fala do video pra transcricao: a primeira faixa de audio (0:a:0), a mesma que o cortar.mjs mede e
// monta, num WAV mono de 16 kHz. Sem isso o transcrever.mjs do motor deixa o ffmpeg escolher a faixa (a marcada
// como padrao ou a de mais canais), e a legenda podia sair de uma faixa e o som do corte de outra.
//
// uso: node .claude/skills/cortar-video/scripts/fala.mjs <video> <saida.wav>
// Saida: 0 gravou; 1 video que falta, sem faixa de audio ou erro do ffmpeg.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, realpathSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export function separarFala(video, saida, { executar = spawnSync } = {}) {
  if (!existsSync(video)) throw new Error(`nao achei o video ${resolve(video)}`)
  // a saida se apaga antes do ffmpeg (WAV velho nao pode passar por novo): so num .wav, e nunca o proprio video
  // (o disco do Windows ignora a caixa de letra, entao a comparacao tambem)
  if (resolve(saida).toLowerCase() === resolve(video).toLowerCase()) throw new Error(`a saida e o proprio video (${resolve(saida)}); use outro nome, terminado em .wav`)
  if (!/\.wav$/i.test(saida)) throw new Error(`a saida termina em .wav, e veio ${saida}`)
  mkdirSync(dirname(resolve(saida)), { recursive: true })
  rmSync(saida, { force: true })
  const r = executar('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', video, '-map', '0:a:0', '-ac', '1', '-ar', '16000', saida], { encoding: 'utf8' })
  if (r.status !== 0 || !existsSync(saida)) throw new Error(`o ffmpeg nao separou a primeira faixa de audio: ${String(r.stderr || r.error || '').slice(-400)}`)
  return saida
}

function chamadoDireto() {
  if (!process.argv[1]) return false
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (chamadoDireto()) {
  const [video, saida] = process.argv.slice(2)
  if (!video || !saida) {
    console.error('uso: node fala.mjs <video> <saida.wav>')
    process.exitCode = 1
  } else {
    try {
      separarFala(video, saida)
      console.log(`Pronto: a primeira faixa de audio em ${saida}`)
    } catch (e) {
      console.error(e.message)
      process.exitCode = 1
    }
  }
}
