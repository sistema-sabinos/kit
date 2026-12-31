// Separa a fala do video pra transcricao: a primeira faixa de audio (0:a:0), a mesma que o cortar.mjs mede e
// monta, num WAV mono de 16 kHz. Sem isso o transcrever.mjs do motor deixa o ffmpeg escolher a faixa (a marcada
// como padrao ou a de mais canais), e a legenda podia sair de uma faixa e o som do corte de outra.
// A pausa maior que 0,7 s fica com 0,7 s: o whisper nao anota pausa, estica a palavra por cima dela, e as frases vizinhas
// saiam varios segundos fora do lugar. O <saida>.pausas.json guarda o que ficou no som, e o frases.mjs, que roda logo depois
// da transcricao, devolve o tempo do video a cada palavra.
//
// uso: node .claude/skills/cortar-video/scripts/fala.mjs <video> <saida.wav>
// Saida: 0 gravou; 1 video que falta, sem faixa de audio ou erro do ffmpeg.
import { spawnSync } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readSync, realpathSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HZ = 16000
const JANELA = 800 // amostras: 50 ms, a janela do blocos.py do motor
const PAUSA = 14 // janelas: 0,7 s, a pausa que quebra a frase no frases.mjs
// janelas de silencio que ficam de cada lado da pausa: 0,35 s. Com metade disso o whisper trocava palavra de lado em 2 de 37
// pausas; com 0,7 s ao todo, em nenhuma de 36 (4 gravacoes, nos modelos medium e small, 2026-12-31)
const RESTO = 7
const PRAZO = 60 * 60 * 1000

// o volume de cada janela, em dB, lendo 1 minuto por vez: a live de horas nao vai inteira pra memoria
function volumes(pcm, janelas) {
  const db = [], buf = Buffer.alloc(1200 * JANELA * 2), x = new Int16Array(buf.buffer)
  while (db.length < janelas) {
    const n = Math.min(1200, janelas - db.length)
    readSync(pcm, buf, 0, n * JANELA * 2, db.length * JANELA * 2)
    for (let k = 0; k < n; k++) {
      let soma = 0
      for (let i = k * JANELA; i < (k + 1) * JANELA; i++) soma += (x[i] / 32768) ** 2
      db.push(10 * Math.log10(soma / JANELA + 1e-12))
    }
  }
  return db
}

// Os trechos de voz entre as pausas, em janelas. O silencio vai ate 12 dB acima do piso, como no blocos.py, com duas travas a
// mais, porque o que sai do som some da transcricao: o piso e sempre o percentil 1 (com o 10, uma frase dita 20 dB mais
// baixo numa gravacao de pouca pausa saia quase inteira), e o silencio fica pelo menos 20 dB abaixo da voz forte. Medido em
// gravacao de verdade (2026-12-31): a fala corrida mais baixa ficou 19 dB abaixo dela, e a pausa de um quarto barulhento, 25
function trechosDeVoz(db) {
  const vivo = db.filter((v) => v > -90).sort((a, b) => a - b) // o zero digital de video editado nao e o piso do quarto
  if (!vivo.length) return [[0, db.length]]
  const p = (q) => vivo[Math.floor((vivo.length - 1) * q)]
  const limiar = Math.min(p(0.01) + 12, p(0.95) - 20)
  const voz = []
  let de = 0, quieto = 0
  db.forEach((v, k) => {
    if (v <= limiar) { quieto++; return }
    if (quieto >= PAUSA) {
      if (k > quieto) voz.push([de, k - quieto])
      de = k
    }
    quieto = 0
  })
  voz.push([de, db.length - (quieto >= PAUSA ? quieto : 0)])
  return voz
}

function gravarWav(saida, pcm, trechos) {
  const bytes = trechos.reduce((s, [de, ate]) => s + ate - de, 0), cab = Buffer.alloc(44)
  cab.write('RIFF', 0); cab.writeUInt32LE(36 + bytes, 4); cab.write('WAVEfmt ', 8); cab.writeUInt32LE(16, 16)
  cab.writeUInt16LE(1, 20); cab.writeUInt16LE(1, 22); cab.writeUInt32LE(HZ, 24); cab.writeUInt32LE(HZ * 2, 28)
  cab.writeUInt16LE(2, 32); cab.writeUInt16LE(16, 34); cab.write('data', 36); cab.writeUInt32LE(bytes, 40)
  const wav = openSync(saida, 'w'), buf = Buffer.alloc(1 << 20)
  try {
    writeSync(wav, cab)
    for (const [de, ate] of trechos) {
      for (let k = de; k < ate; k += buf.length) {
        const n = Math.min(buf.length, ate - k)
        readSync(pcm, buf, 0, n, k)
        writeSync(wav, buf, 0, n)
      }
    }
  } finally {
    closeSync(wav)
  }
}

// Devolve quantos segundos sairam. O .pausas.json leva os pedacos que ficaram, em segundos do video: som e o que foi pro WAV, um
// colado no outro, e voz vai de onde a voz volta ate onde ela para.
export function separarFala(video, saida, { executar = spawnSync } = {}) {
  if (!existsSync(video)) throw new Error(`nao achei o video ${resolve(video)}`)
  // a saida se apaga antes do ffmpeg (WAV velho nao pode passar por novo): so num .wav, e nunca o proprio video
  // (o disco do Windows ignora a caixa de letra, entao a comparacao tambem)
  if (resolve(saida).toLowerCase() === resolve(video).toLowerCase()) throw new Error(`a saida e o proprio video (${resolve(saida)}); use outro nome, terminado em .wav`)
  if (!/\.wav$/i.test(saida)) throw new Error(`a saida termina em .wav, e veio ${saida}`)
  const cru = `${saida}.pcm`, pausas = saida.replace(/\.wav$/i, '.pausas.json')
  mkdirSync(dirname(resolve(saida)), { recursive: true })
  for (const arq of [saida, pausas]) rmSync(arq, { force: true })
  let pcm
  try {
    const r = executar('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', video, '-map', '0:a:0', '-ac', '1', '-ar', String(HZ), '-f', 's16le', cru], { encoding: 'utf8', timeout: PRAZO })
    if (r.status !== 0 || !existsSync(cru)) throw new Error(`o ffmpeg nao separou a primeira faixa de audio: ${String(r.stderr || r.error || '').slice(-400)}`)
    pcm = openSync(cru, 'r')
    const total = statSync(cru).size / 2, janelas = Math.floor(total / JANELA)
    const pedacos = trechosDeVoz(volumes(pcm, janelas)).map(([de, ate]) => {
      const fim = ate === janelas ? total : ate * JANELA // a sobra de menos de 50 ms depois da ultima janela
      return { som: [Math.max(0, de - RESTO) * JANELA, Math.min(total, fim + RESTO * JANELA)], voz: [de * JANELA, fim] }
    })
    gravarWav(saida, pcm, pedacos.map(({ som }) => som.map((a) => a * 2)))
    const seg = (a) => Math.round(a / HZ * 1000) / 1000
    writeFileSync(pausas, JSON.stringify({ pedacos: pedacos.map(({ som, voz }) => ({ som: som.map(seg), voz: voz.map(seg) })) }, null, 1) + '\n')
    return seg(pedacos.reduce((resta, { som }) => resta - (som[1] - som[0]), total))
  } finally {
    if (pcm !== undefined) closeSync(pcm)
    rmSync(cru, { force: true })
  }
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
      const tirado = separarFala(video, saida)
      console.log(`Pronto: a primeira faixa de audio em ${saida}. ${tirado ? `As pausas ficaram ${tirado.toFixed(1)} s mais curtas, e o frases.mjs devolve esse tempo` : 'Nenhuma pausa pra encurtar: ou a fala e corrida, ou o som de fundo e alto'}`)
    } catch (e) {
      console.error(e.message)
      process.exitCode = 1
    }
  }
}
