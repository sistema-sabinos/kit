// Prova o /cortar-video de ponta a ponta com o ffmpeg e o Python do video desta maquina, num video deitado de
// 25 s gerado na hora (fundo cinza, tom no audio, um texto branco de contorno preto no pe da tela nos
// primeiros 12 s): o rosto.py roda de verdade (sem rosto, recorte no centro com aviso), a legenda e queimada
// pela libass, o volume vai pra -14 LUFS e a conferencia do motor aprova o corte limpo e reprova o que traz
// texto na faixa de baixo, sem parar o outro.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rodarPython } from '../../configurar-video/scripts/lib/plataforma.mjs'
import { ALVO, cortar, filtroAudio, filtroVideo, lerLoudnorm, listaMd, MOTOR_KIT, postMd } from './cortar.mjs'
import { conferirCortes } from './conferir-cortes.mjs'
import { separarFala } from './fala.mjs'

const ROSTO = fileURLToPath(new URL('./rosto.py', import.meta.url))
const FALA = fileURLToPath(new URL('./fala.mjs', import.meta.url))
const FONTE = fileURLToPath(new URL('../../gerar-imagens/scripts/fontes/Fredoka.ttf', import.meta.url))
const YUNET = join(MOTOR_KIT, 'scripts', 'modelos', 'face_detection_yunet_2023mar.onnx')
const ENV = { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONDONTWRITEBYTECODE: '1' }
const PALAVRAS = Array.from({ length: 50 }, (_, i) => ({ text: ` palavra${i % 7}${i % 9 === 8 ? '.' : ''}`, startMs: i * 500, endMs: i * 500 + 400 }))
// o gancho e o comeco do trecho como foi falado: as quatro palavras a partir do inicio
const dito = (inicio) => PALAVRAS.slice(inicio * 2, inicio * 2 + 4).map((p) => p.text.trim()).join(' ')
const corte = (inicio, fim, titulo) => ({ inicio, fim, titulo, gancho: dito(inicio), motivo: 'ideia fechada que fica de pe sozinha', legenda: `Legenda do ${titulo}` })

let d
const PASTA = 'producao/cortes/teste'
const dir = () => join(d, ...PASTA.split('/'))

function ff(args, cwd) {
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { encoding: 'utf8', cwd })
  assert.equal(r.status, 0, 'ffmpeg falhou: ' + r.stderr)
}
function sonda(arq, campos) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', campos, '-of', 'json', arq], { encoding: 'utf8' })
  return JSON.parse(r.stdout)
}
function gravarCortes(extra = {}) {
  writeFileSync(join(dir(), 'cortes.json'), JSON.stringify({ video: `${PASTA}/live.mp4`, origem: 'meu', cortes: [corte(0.5, 11.5, 'corte com texto embaixo'), corte(13, 24.5, 'corte limpo')], ...extra }))
}

before(() => {
  d = mkdtempSync(join(tmpdir(), 'cortar-video-'))
  mkdirSync(dir(), { recursive: true })
  copyFileSync(FONTE, join(d, 'Fredoka.ttf'))
  const texto = "drawtext=fontfile=Fredoka.ttf:text='ABC ABC':fontcolor=white:fontsize=30:borderw=3:bordercolor=black:x=(w-tw)/2:y=h-45:enable='lt(t,12)'"
  ff(['-f', 'lavfi', '-i', 'color=c=0x303030:s=640x360:r=30:d=25', '-f', 'lavfi', '-i', 'sine=f=300:d=25:sample_rate=48000',
    '-vf', texto, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', join(dir(), 'live.mp4')], d)
  writeFileSync(join(dir(), 'palavras.json'), JSON.stringify(PALAVRAS))
})

after(() => { if (d) rmSync(d, { recursive: true, force: true }) })

test('rosto.py: mede cada trecho no tamanho que a tela mostra, com null onde nao ha rosto', () => {
  const saida = join(d, 'rostos.json')
  const r = rodarPython(ROSTO, [join(dir(), 'live.mp4'), saida, '1:5', '10:20', '--modelo', YUNET, '--amostras', '3'], { env: ENV })
  assert.equal(r.status, 0, `${r.stdout}${r.stderr}`)
  const j = JSON.parse(readFileSync(saida, 'utf8'))
  assert.deepEqual([j.largura, j.altura], [640, 360])
  assert.deepEqual(j.cortes.map((c) => c.trecho), ['1:5', '10:20'])
  assert.deepEqual(j.cortes.map((c) => c.centros), [[null, null, null], [null, null, null]])
  const sem = rodarPython(ROSTO, [join(dir(), 'live.mp4'), saida, '1:5', '--modelo', join(d, 'nao-existe.onnx')], { env: ENV })
  assert.equal(sem.status, 2)
  assert.match(sem.stdout, /nao achei o modelo de rosto/)
})

test('cortar: origem terceiro recusa antes de mexer no video', () => {
  gravarCortes({ origem: 'terceiro' })
  assert.throws(() => cortar({ pasta: PASTA, raiz: d, base: d, log: () => {} }), /video e de terceiro: o corte nao sai/)
  assert.equal(existsSync(join(dir(), 'corte-01')), false)
  assert.equal(existsSync(join(dir(), 'lista.md')), false)
})

test('cortar: o corte limpo sai em pe, legendado, a 30 fps e no volume, e passa na conferencia do motor', () => {
  gravarCortes()
  const { resultados, lista } = cortar({ pasta: PASTA, raiz: d, base: d, so: [2], log: () => {} })
  assert.deepEqual(resultados.map((x) => [x.n, x.estado]), [[2, 'passou']], JSON.stringify(resultados))
  const final = join(dir(), 'corte-02', 'final', 'corte-02.mp4')
  const s = sonda(final, 'stream=codec_type,width,height,r_frame_rate,sample_rate:format=duration')
  const v = s.streams.find((x) => x.codec_type === 'video'), a = s.streams.find((x) => x.codec_type === 'audio')
  assert.deepEqual([v.width, v.height, v.r_frame_rate, a.sample_rate], [1080, 1920, '30/1', '48000'])
  assert.ok(Math.abs(Number(s.format.duration) - 11.6) < 0.15, `duracao ${s.format.duration}`)
  // a legenda queimada: pixel branco no pe da tela (onde a legenda mora) e nenhum no meio
  const q = spawnSync('ffmpeg', ['-v', 'error', '-ss', '2', '-i', final, '-frames:v', '1', '-vf', 'format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 23 }).stdout
  const brancos = (y0, y1) => { let n = 0; for (let y = y0; y < y1; y++) for (let x = 0; x < 1080; x++) if (q[y * 1080 + x] >= 245) n++; return n }
  assert.equal(q.length, 1080 * 1920, 'canario: o quadro veio inteiro')
  assert.ok(brancos(1150, 1436) > 2000, `legenda sem pixel branco (${brancos(1150, 1436)})`)
  assert.equal(brancos(400, 1000), 0)
  const conf = readFileSync(join(dir(), 'corte-02', 'conferencia.md'), 'utf8')
  assert.match(conf, /^Resultado: passou$/m)
  assert.match(conf, /^Avisos: nenhum rosto achado/m)
  assert.match(conf, /== zona-segura: PASSOU/)
  assert.match(conf, /== loudness: PASSOU/)
  assert.equal(readFileSync(join(dir(), 'corte-02', 'post.md'), 'utf8'), postMd(corte(13, 24.5, 'corte limpo')))
  const l = readFileSync(lista, 'utf8')
  assert.match(l, /## 1\. corte com texto embaixo[\s\S]*- Conferência: ainda não cortado/)
  assert.match(l, /## 2\. corte limpo[\s\S]*- Arquivo: corte-02\/final\/corte-02\.mp4[\s\S]*- Conferência: passou[\s\S]*- Pasta pro \/publicar-social: producao\/cortes\/teste\/corte-02/)
  // a fala de verdade do trecho, que comeca na palavra 27 e vai ate a ultima
  const ditas = PALAVRAS.slice(27).map((p) => p.text.trim())
  assert.ok(l.includes(`\n- Começa: "${ditas.slice(0, 10).join(' ')}..."\n- Termina: "...${ditas.slice(-10).join(' ')}"\n`), l)
})

test('cortar: corte com texto na faixa de baixo reprova na zona segura e fica na lista com o motivo', () => {
  gravarCortes()
  const { resultados, lista } = cortar({ pasta: PASTA, raiz: d, base: d, so: [1], log: () => {} })
  assert.deepEqual(resultados.map((x) => [x.n, x.estado, x.motivo]), [[1, 'reprovou', 'reprovou em zona-segura']], JSON.stringify(resultados))
  const conf = readFileSync(join(dir(), 'corte-01', 'conferencia.md'), 'utf8')
  assert.match(conf, /== zona-segura: REPROVOU[\s\S]*BASE/)
  const l = readFileSync(lista, 'utf8')
  assert.match(l, /## 1\. corte com texto embaixo[\s\S]*- Conferência: reprovou em zona-segura \(o detalhe está em corte-01\/conferencia\.md\)/)
  assert.match(l, /## 2\. corte limpo[\s\S]*- Conferência: passou/, 'o corte da rodada anterior segue na lista')
})

test('cortar: corte de antes fica desatualizado na lista quando o cortes.json muda e outro corte e refeito com --so', () => {
  // reproducao da comum: mudar tempo e titulo do 2 e refazer so o 1; o mp4 e o post.md do 2 sao os velhos
  writeFileSync(join(dir(), 'cortes.json'), JSON.stringify({ video: `${PASTA}/live.mp4`, origem: 'meu', cortes: [corte(0.5, 11.5, 'corte com texto embaixo'), corte(14, 24.5, 'corte limpo novo')] }))
  const { lista } = cortar({ pasta: PASTA, raiz: d, base: d, so: [1], log: () => {} })
  const l = readFileSync(lista, 'utf8')
  const dois = l.slice(l.indexOf('## 2. '))
  assert.match(dois, /^## 2\. corte limpo novo/, 'canario: a secao do corte 2 foi lida')
  assert.match(dois, /- Conferência: desatualizado: o cortes\.json mudou depois que este corte foi feito; refaça com --so 2/)
  assert.match(dois, /- Arquivo: corte-02\/final\/corte-02\.mp4 \(de antes da mudança no cortes\.json\)/)
  assert.doesNotMatch(dois, /Conferência: passou/)
  assert.doesNotMatch(dois, /- Avisos:/)
  assert.match(readFileSync(join(dir(), 'corte-02', 'post.md'), 'utf8'), /^# Post: corte limpo$/m, 'o post.md do 2 segue o velho')
  // o 1, refeito agora, segue com a conferencia valendo
  assert.match(l.slice(0, l.indexOf('## 2. ')), /- Conferência: reprovou em zona-segura/)
})

test('cortar: video com duas faixas de audio mede e acerta o volume na mesma faixa, a primeira', () => {
  // primeira faixa mono com o tom (a fala), segunda estereo muda e marcada como padrao: sem o -map, o ffmpeg mede a
  // faixa padrao. A marca vai na segunda de proposito: o ffmpeg grava a marca na primeira, e com ela na primeira a
  // escolha automatica acerta por sorte e o teste passa com o bug (mutante b4)
  const pasta = 'producao/cortes/duas-faixas'
  const alvo = join(d, ...pasta.split('/'))
  mkdirSync(alvo, { recursive: true })
  ff(['-f', 'lavfi', '-i', 'color=c=0x303030:s=640x360:r=30:d=12', '-f', 'lavfi', '-i', 'sine=f=300:d=12:sample_rate=48000',
    '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000', '-map', '0:v', '-map', '1:a', '-map', '2:a', '-t', '12',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-disposition:a:0', '0', '-disposition:a:1', 'default', join(alvo, 'live.mp4')], d)
  const faixas = sonda(join(alvo, 'live.mp4'), 'stream=codec_type,channels:stream_disposition=default').streams.filter((s) => s.codec_type === 'audio').map((s) => [s.channels, s.disposition.default])
  assert.deepEqual(faixas, [[1, 0], [2, 1]], 'canario: a primeira faixa e mono e a segunda estereo, marcada como padrao')
  writeFileSync(join(alvo, 'palavras.json'), JSON.stringify(PALAVRAS))
  writeFileSync(join(alvo, 'cortes.json'), JSON.stringify({ video: `${pasta}/live.mp4`, origem: 'meu', cortes: [corte(0.5, 11.5, 'duas faixas')] }))
  const { resultados } = cortar({ pasta, raiz: d, base: d, log: () => {} })
  assert.deepEqual(resultados.map((x) => [x.n, x.estado, x.motivo]), [[1, 'passou', '']], JSON.stringify(resultados))
  assert.match(readFileSync(join(alvo, 'corte-01', 'conferencia.md'), 'utf8'), /integrado\s+-1[3-4]\.[0-9] LUFS/)
})

test('cortar: --so com corte que nao existe recusa', () => {
  gravarCortes()
  assert.throws(() => cortar({ pasta: PASTA, raiz: d, base: d, so: [9], log: () => {} }), /--so cita corte que nao existe na lista: 9/)
})

test('5.118 cortar: silencio pedido que passa do fim do video recusa antes de cortar, e diz onde o video acaba', () => {
  // a fala acaba em 15,4 s e o video em 25 s: o aluno pede "deixa ate o fim" e a IA escreve um fim que nao existe. O
  // ffmpeg cortaria so ate onde ha video, e o corte sairia mais curto do que a lista que o aluno aprovou
  const pasta = 'producao/cortes/ate-o-fim'
  const alvo = join(d, ...pasta.split('/'))
  mkdirSync(alvo, { recursive: true })
  // so o ffprobe roda de verdade: o passo seguinte, a busca do rosto, acusa que a lista foi aceita
  const executar = (cmd, args, op) => (cmd === 'ffprobe' ? spawnSync(cmd, args, op) : { status: 1, stdout: 'chegou no rosto', stderr: '' })
  const tentar = (fim, palavras = PALAVRAS.slice(0, 31)) => {
    writeFileSync(join(alvo, 'palavras.json'), JSON.stringify(palavras))
    writeFileSync(join(alvo, 'cortes.json'), JSON.stringify({ video: `${PASTA}/live.mp4`, origem: 'meu', cortes: [corte(0, fim, 'ate o fim')] }))
    try { cortar({ pasta, raiz: d, base: d, executar, log: () => {} }) } catch (e) { return e.message }
  }
  assert.match(tentar(40), /^o corte 1 vai ate 40 s, e o video acaba em 25(\.0\d)? s: acerte o "fim"/)
  assert.match(tentar(25), /chegou no rosto/, 'canario: ate o fim do video, passa')
  // sem silencio pedido, a palavra que o transcritor esticou pra depois do fim do video nao trava o corte
  assert.match(tentar(25.4, [...PALAVRAS.slice(0, 49), { text: ' tchau', startMs: 24500, endMs: 25400 }]), /chegou no rosto/)
})

test('5.118 cortar: acertar so o gancho nao manda refazer corte bom, nem o que foi feito quando a marca levava o gancho', () => {
  const pasta = 'producao/cortes/marca'
  const alvo = join(d, ...pasta.split('/'))
  mkdirSync(join(alvo, 'corte-02', 'final'), { recursive: true })
  writeFileSync(join(alvo, 'palavras.json'), JSON.stringify(PALAVRAS))
  writeFileSync(join(alvo, 'corte-02', 'final', 'corte-02.mp4'), 'pronto')
  // video em pe de mentira e ffmpeg que falha: o corte 1 falha na hora, e a lista sai com o 2 da rodada anterior
  const probe = JSON.stringify({ streams: [{ codec_type: 'video', width: 1080, height: 1920 }, { codec_type: 'audio' }], format: { duration: '25' } })
  const executar = (cmd) => (cmd === 'ffprobe' ? { status: 0, stdout: probe, stderr: '' } : { status: 1, stdout: '', stderr: 'ffmpeg de mentira' })
  const dados = (extra) => ({ video: `${PASTA}/live.mp4`, origem: 'meu', cortes: [corte(0, 11, 'um'), { ...corte(13.5, 24.9, 'dois'), ...extra }] })
  const estadoDoDois = (extra = {}) => {
    writeFileSync(join(alvo, 'cortes.json'), JSON.stringify(dados(extra)))
    cortar({ pasta, raiz: d, base: d, so: [1], executar, log: () => {} })
    return /## 2\. [\s\S]*- Conferência: (.*)/.exec(readFileSync(join(alvo, 'lista.md'), 'utf8'))[1]
  }
  // a conta da marca ate a 5.117, com o gancho que valia no dia do corte
  const c = conferirCortes(dados({}), PALAVRAS).cortes[1]
  const marcaDeAntes = (gancho) => createHash('sha256').update(JSON.stringify([`${PASTA}/live.mp4`, c.inicio, c.fim, c.titulo, gancho, c.legenda])).digest('hex').slice(0, 16)
  const voltar = (gancho, lista) => {
    writeFileSync(join(alvo, 'corte-02', 'conferencia.md'), `# Conferência do corte 02\n\nResultado: passou\nAvisos: nenhum\nMarca: ${marcaDeAntes(gancho)}\n\ndetalhe\n`)
    writeFileSync(join(alvo, 'lista.md'), lista)
  }
  // gancho resumido na lista de antes, recusado agora: a IA copia a fala, e o corte que ja existe segue valendo
  voltar('o segredo que eu resumi', '# Cortes\n\n## 1. um\n\n- Gancho: "outro"\n\n## 2. dois\n\n- Gancho: "o segredo que eu resumi"\n')
  assert.equal(estadoDoDois(), 'passou')
  // a lista.md nova nao guarda mais o gancho: na rodada seguinte, e trocando de novo so o gancho, continua valendo
  assert.doesNotMatch(readFileSync(join(alvo, 'lista.md'), 'utf8'), /Gancho/)
  assert.equal(estadoDoDois({ gancho: dito(14) }), 'passou')
  assert.match(readFileSync(join(alvo, 'corte-02', 'conferencia.md'), 'utf8'), /\n\ndetalhe\n$/, 'o resto da conferencia fica como estava')
  // sem a lista.md de antes, a marca velha vale quando o gancho e o mesmo
  voltar(c.gancho, '')
  assert.equal(estadoDoDois(), 'passou')
  // o que muda o video ou o post continua vencendo o corte, com a marca de antes e com a de agora
  assert.match(estadoDoDois({ titulo: 'dois novo' }), /^desatualizado: .*refaça com --so 2$/)
  voltar(c.gancho, '')
  assert.match(estadoDoDois({ legenda: 'outra legenda' }), /^desatualizado: .*refaça com --so 2$/)
})

test('fala: a transcricao sai da primeira faixa de audio, a mesma do corte, mesmo com a segunda marcada como padrao', () => {
  // revisao final da 5.102: o transcrever.mjs do motor deixa o ffmpeg escolher a faixa, e o corte fixa a primeira
  const alvo = join(d, 'fala')
  mkdirSync(alvo, { recursive: true })
  const duas = join(alvo, 'duas.m4a'), wav = join(alvo, 'fala.wav')
  ff(['-f', 'lavfi', '-i', 'sine=f=300:d=4:sample_rate=48000', '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000',
    '-map', '0:a', '-map', '1:a', '-t', '4', '-c:a', 'aac', '-disposition:a:0', '0', '-disposition:a:1', 'default', duas], d)
  const faixas = sonda(duas, 'stream=codec_type,channels:stream_disposition=default').streams.filter((s) => s.codec_type === 'audio').map((s) => [s.channels, s.disposition.default])
  assert.deepEqual(faixas, [[1, 0], [2, 1]], 'canario: a primeira faixa e mono com o tom, a segunda estereo muda e marcada como padrao')
  const r = spawnSync('node', [FALA, duas, wav], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  const m = lerLoudnorm(spawnSync('ffmpeg', ['-nostdin', '-hide_banner', '-i', wav, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)
  assert.ok(Number(m.input_i) > -40, `o WAV tem o tom da primeira faixa (integrado ${m.input_i})`)
  assert.deepEqual(sonda(wav, 'stream=channels,sample_rate').streams.map((s) => [s.channels, s.sample_rate]), [[1, '16000']])
})

test('fala: nunca grava por cima do video, so num .wav, e o video fica intacto', () => {
  // comum do conserto da final: com a entrada igual a saida, o rmSync apagava o video antes do ffmpeg
  const alvo = join(d, 'fala-mesmo')
  mkdirSync(alvo, { recursive: true })
  const video = join(alvo, 'live.mp4'), outro = join(alvo, 'outro.mp4')
  writeFileSync(video, 'video de mentira'); writeFileSync(outro, 'outro video')
  assert.throws(() => separarFala(video, video), /a saida e o proprio video/)
  assert.throws(() => separarFala(video, join(alvo, 'LIVE.MP4')), /a saida e o proprio video|termina em \.wav/)
  assert.throws(() => separarFala(video, outro), /termina em \.wav/)
  assert.equal(readFileSync(video, 'utf8'), 'video de mentira')
  assert.equal(readFileSync(outro, 'utf8'), 'outro video')
})

test('fala: a SKILL separa e transcreve num WAV com o nome do corte, que nao disputa o temporario do whisper', () => {
  // o transcrever.mjs do motor grava <WHISPER_DIR>/<nome do audio>.16k.wav: nome fixo colidiria entre cortes
  const skill = readFileSync(fileURLToPath(new URL('../SKILL.md', import.meta.url)), 'utf8')
  assert.ok(skill.includes('scripts/fala.mjs <video> producao/cortes/<slug>/<slug>-fala.wav'), 'o fala.mjs grava o <slug>-fala.wav')
  assert.ok(skill.includes('transcrever.mjs producao/cortes/<slug>/<slug>-fala.wav producao/cortes/<slug>/<slug>-fala.json'), 'a transcricao le o <slug>-fala.wav')
  assert.ok(!skill.includes('/fala.wav'), 'nenhum fala.wav de nome fixo sobrou')
})

test('cortar: fala com pausa (LRA acima do alvo) fica no modo linear do loudnorm, que crava o volume', () => {
  // prova a mao da 5.102: a gravacao real tinha LRA 21, o LRA=11 derrubava o loudnorm pro modo dinamico e o
  // corte saia a -12,4 LUFS, reprovado. Degraus de volume (alto, medio e baixo, duas vezes) fazem o LRA alto
  const arq = join(d, 'degraus.m4a')
  const tons = [0.9, 0.12, 0.04, 0.9, 0.12, 0.04]
  ff([...tons.flatMap(() => ['-f', 'lavfi', '-i', 'sine=f=300:d=2:sample_rate=48000']),
    '-filter_complex', tons.map((v, i) => `[${i}]volume=${v}[a${i}]`).join(';') + ';' + tons.map((_, i) => `[a${i}]`).join('') + `concat=n=${tons.length}:v=0:a=1`,
    '-c:a', 'aac', arq], d)
  const medir = (af) => lerLoudnorm(spawnSync('ffmpeg', ['-nostdin', '-hide_banner', '-i', arq, '-af', af, '-f', 'null', '-'], { encoding: 'utf8' }).stderr)
  const m = medir(`loudnorm=I=${ALVO.lufs}:TP=${ALVO.pico}:LRA=${ALVO.lra}:print_format=json`)
  assert.ok(Number(m.input_lra) > 11, `canario: o LRA medido (${m.input_lra}) passa dos 11 do alvo de antes`)
  const aplicado = medir(filtroAudio(m, 12).replace('linear=true', 'linear=true:print_format=json'))
  assert.equal(aplicado.normalization_type, 'linear')
})

test('5.113 cortar: fala com pausa e um estalo sai a -14 LUFS (a medida usa o mesmo LRA da aplicacao)', () => {
  // o som do render.test.mjs da editar-video, 5.112: o estalo tira o loudnorm do modo linear, e o offset da medida
  // so serve com o mesmo LRA. Medido em 2026-12-26: medindo com 11 e aplicando com 50, sai a -12,3 LUFS
  const pasta = 'producao/cortes/estalo'
  const alvo = join(d, ...pasta.split('/'))
  mkdirSync(alvo, { recursive: true })
  const estalo = '0.09*sin(2*PI*300*t)*if(lt(mod(t,12),3),1,if(lt(mod(t,12),8),0.13,0.03))+0.7*sin(2*PI*1000*t)*between(t,3,3.02)'
  ff(['-f', 'lavfi', '-i', 'color=c=0x303030:s=640x360:r=30:d=24', '-f', 'lavfi', '-i', `aevalsrc='${estalo}':s=48000:d=24`,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '256k', join(alvo, 'live.mp4')], d)
  writeFileSync(join(alvo, 'palavras.json'), JSON.stringify(PALAVRAS))
  writeFileSync(join(alvo, 'cortes.json'), JSON.stringify({ video: `${pasta}/live.mp4`, origem: 'meu', cortes: [corte(0, 24, 'estalo')] }))
  const { resultados } = cortar({ pasta, raiz: d, base: d, log: () => {} })
  const m = lerLoudnorm(spawnSync('ffmpeg', ['-nostdin', '-hide_banner', '-i', join(alvo, 'corte-01', 'final', 'corte-01.mp4'), '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)
  assert.ok(Math.abs(Number(m.input_i) + 14) <= 0.5, `integrado ${m.input_i}`)
  assert.deepEqual(resultados.map((x) => [x.n, x.estado, x.motivo]), [[1, 'passou', '']], JSON.stringify(resultados))
})

test('cortar: filtros do ffmpeg, medida do loudnorm e lista sem rodar nada', () => {
  assert.equal(filtroVideo({ crop: 'crop=608:1080:176:0' }), 'fps=30,crop=608:1080:176:0,scale=1080:1920:flags=lanczos,setsar=1,subtitles=f=legenda.ass:fontsdir=fontes')
  assert.match(filtroVideo({ crop: '', trc: 'arib-std-b67', zscale: true }), /setsar=1,zscale=t=linear.*tonemap=hable.*,subtitles=/)
  assert.match(filtroVideo({ crop: '', trc: 'smpte2084', zscale: false }), /setsar=1,setparams=color_primaries=bt709.*,subtitles=/)
  const m = lerLoudnorm('lixo\n{\n "input_i" : "-23.10",\n "input_tp" : "-5.00",\n "input_lra" : "3.20",\n "input_thresh" : "-33.40",\n "target_offset" : "0.10"\n}\n')
  assert.equal(m.input_i, '-23.10')
  const af = filtroAudio(m, 11.6)
  assert.match(af, /^loudnorm=I=-14:TP=-1\.5:LRA=50:measured_I=-23\.10:measured_TP=-5\.00:measured_LRA=3\.20:measured_thresh=-33\.40:offset=0\.10:linear=true,aresample=48000,/)
  assert.match(af, /afade=t=out:st=11\.590:d=0\.01/)
  assert.throws(() => lerLoudnorm('{ "input_i" : "-inf", "input_tp" : "-inf", "input_lra" : "0", "input_thresh" : "-70", "target_offset" : "0" }'), /nao tem som/)
  assert.throws(() => lerLoudnorm('sem medida'), /nao devolveu a medida/)
  const r = { video: 'x/live.mp4', origem: 'autorizado', autorizacao: 'a Ana, por email', cortes: [{ n: 1, inicio: 5, fim: 70, duracao: 65, titulo: 'T', gancho: 'cem mil reais', comeca: 'cem reais...', termina: '...e foi isso', motivo: 'M m', legenda: 'L' }] }
  const l = listaMd({ r, dir: join(d, 'vazia'), raiz: d })
  assert.match(l, /^# Cortes de live\.mp4\n\nVídeo: autorizado \(a Ana, por email\)\. 1 cortes/)
  assert.match(l, /- Duração: 65 s \(de 0:05 a 1:10 do vídeo\)/)
  // 5.118: o gancho digitado podia ter numero que ninguem falou, e a lista entregava ele como fala
  assert.match(l, /\n- Começa: "cem reais\.\.\."\n- Termina: "\.\.\.e foi isso"\n/)
  assert.doesNotMatch(l, /cem mil/)
})
