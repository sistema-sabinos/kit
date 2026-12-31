// Rodada 5.118: a palavra combinada "corta, corta" que passou do corte e ficou na voz do video. O corta_corta.py acha, e
// quem avisa e o alinhar.py (antes do render), o verificar-video.py (que o conferir-final.mjs mostra no cenario proprio) e
// o fiscal.py (fundo verde). Nenhum deles corta nem reprova por causa dela: numa receita pode ser fala boa. Roda cada
// script de verdade, com midia do ffmpeg; o whisper e o render do Remotion sao de mentira. O verificador que passa com o
// aviso esta no cadeia.test.mjs, no teste da pessoa fora do zero (5.58).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rodarPython } from '../../../configurar-video/scripts/lib/plataforma.mjs'
import { hashPasta } from '../../../configurar-video/scripts/lib/pasta-video.mjs'
import { conferirFinal } from '../../scripts/conferir-final.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
const py = (nome, args) => rodarPython(join(AQUI, nome), args, { env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONDONTWRITEBYTECODE: '1' } })
const texto = (r) => String(r.stdout || '') + String(r.stderr || '')
// transcricao do whisper de mentira: palavras de 0,4 s, uma colada na outra
const ditas = (fala) => fala.split(' ').map((t, i) => ({ text: ' ' + t, startMs: i * 400, endMs: i * 400 + 400 }))

function comTemp(fn) {
  const d = mkdtempSync(join(tmpdir(), 'corta-corta-'))
  try { return fn(d) } finally { rmSync(d, { recursive: true, force: true }) }
}
function ff(...args) {
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { encoding: 'utf8' })
  assert.equal(r.status, 0, 'ffmpeg falhou: ' + r.stderr)
}
// peca de 3 s com a pessoa em cinza, e a fala dada na transcricao da voz
function peca(d, fala, props = {}) {
  const pasta = join(d, 'producao', 'p'), pub = join(pasta, 'public'), final = join(pasta, 'final', 'p.mp4')
  for (const p of [pub, dirname(final)]) mkdirSync(p, { recursive: true })
  ff('-f', 'lavfi', '-i', 'color=c=gray:s=320x568:r=30:d=3', '-f', 'lavfi', '-i', 'sine=f=300:d=3:r=48000', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', final)
  copyFileSync(final, join(pub, 'pessoa.mp4'))
  ff('-f', 'lavfi', '-i', 'sine=f=300:d=3:r=48000', join(pub, 'voz.wav'))
  writeFileSync(join(pub, 'voz.legendas.json'), JSON.stringify(ditas(fala)))
  writeFileSync(join(pasta, 'props.json'), JSON.stringify({ pessoa: 'pessoa.mp4', voz: 'voz.wav', legendas: 'voz.alinhado.json', duracaoSeg: 3, segmentos: [], sfx: [], ...props }))
  return { pub, final, props: join(pasta, 'props.json') }
}

test('5.118: alinhar avisa o "corta, corta" que sobrou na voz, com o segundo, mesmo quando a legenda engole a palavra', () => comTemp((d) => {
  const rodar = (falado, roteiro) => {
    const leg = join(d, 'leg.json'), fala = join(d, 'fala.txt'), sai = join(d, 'alinhado.json')
    writeFileSync(leg, JSON.stringify(ditas(falado)))
    writeFileSync(fala, roteiro, 'utf8')
    const r = py('alinhar.py', [leg, fala, sai])
    assert.equal(r.status, 0, texto(r))
    assert.match(r.stdout, /palavras do whisper/, 'canario: a saida do alinhar veio')
    const legenda = JSON.parse(readFileSync(sai, 'utf8')).map((c) => c.text.trim()).join(' ')
    return { legenda, avisos: r.stdout.split(/\r?\n/).filter((l) => l.startsWith('aviso:')) }
  }
  const vazou = rodar('o preco e dez corta corta o preco e doze', 'O preço é doze')
  assert.match(vazou.legenda, /corta corta/, 'canario: a palavra foi parar na legenda')
  assert.deepEqual(vazou.avisos, ['aviso: a voz diz "corta, corta" aos 1.6 s. Pergunte ao aluno, uma vez só: essa fala faz parte do vídeo (numa receita, por exemplo) ou sobrou de um erro? Se sobrou, acerte o corte dali na decupagem e refaça do passo 3.3. Se faz parte, siga.'])
  // vizinha ouvida errada ("dese"): a troca tira a palavra da legenda, e a voz continua dizendo
  const engoliu = rodar('custa dese corta corta agora sim', 'custa dez agora sim')
  assert.doesNotMatch(engoliu.legenda, /corta/, 'canario: a legenda engoliu a palavra')
  assert.equal(engoliu.avisos.length, 1)
}))

test('5.118: segundos do corta_corta acha a palavra dupla como o blocos.py, e nao a sozinha', () => comTemp((d) => {
  const harness = join(d, 'harness.py'), entrada = join(d, 'falas.json')
  writeFileSync(harness, ['import json, sys', 'sys.path.insert(0, sys.argv[1])', 'import corta_corta',
    'print(json.dumps([corta_corta.segundos(f) for f in json.load(open(sys.argv[2], encoding="utf-8"))]))'].join('\n') + '\n')
  const falas = [
    ['foi Corta, CÓRTA! de novo', [0.4]], // caixa, acento e pontuacao
    ['foi corta-corta de novo', [0.4]], // as duas coladas numa palavra so
    ['foi corta corta corta de novo e corta corta', [0.4, 2.8]], // tres seguidas contam uma, e a de depois conta outra
    ['corta o pano e corta a linha pra cortar corte corta', []], // sozinha, separada ou em outra forma
    ['o preco e doze', []],
  ]
  writeFileSync(entrada, JSON.stringify(falas.map(([f]) => ditas(f))))
  const r = rodarPython(harness, [AQUI, entrada], { env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } })
  assert.equal(r.status, 0, texto(r))
  assert.deepEqual(JSON.parse(r.stdout), falas.map(([, s]) => s))
}))

test('5.118: a conferencia final avisa o "corta, corta" que sobrou na voz, no segundo do video pronto, sem sujar o motor do kit', () => comTemp((d) => {
  // na voz ele esta em 0,0 e 1,6 s; no video entram um buraco (0,5 a 1,0 s) e uma camera lenta (1,9 a 2,4 s), e so o
  // que vem depois anda: 0,0 e 2,6 s. A lenta so alcanca a fala depois que o buraco a empurrou pra 2,1 s
  const { pub, final, props } = peca(d, 'corta corta o preco corta corta agora', {
    lentas: [{ deSeg: 1.9, ateSeg: 2.4 }], buracos: [{ deSeg: 0.5, ateSeg: 1, arquivo: 'pessoa.mp4', audio: 'voz.wav' }],
  })
  // copia do motor so com o que a conferencia usa: o conferir-final roda os scripts de dentro do kit, e __pycache__ ali
  // muda o hash do motor e faz o render seguinte pedir a /configurar-video
  const motor = join(d, 'motor'), s = join(motor, 'scripts')
  mkdirSync(join(s, 'modelos'), { recursive: true })
  for (const n of ['zona-segura.py', 'loudness.py', 'verificar-video.py', 'corta_corta.py', 'modelos/face_detection_yunet_2023mar.onnx']) copyFileSync(join(AQUI, n), join(s, n))
  const antes = hashPasta(motor), env = { ...process.env }
  // o conferir-final nao passa variavel do Python: o env do teste nao pode esconder o defeito
  for (const k of ['PYTHONDONTWRITEBYTECODE', 'PYTHONIOENCODING', 'PYTHONUTF8']) delete env[k]
  const saida = conferirFinal({ slug: 'p', tipo: 'videov2', raiz: d, base: d, motorKit: motor, executar: (cmd, args, op) => spawnSync(cmd, args, { ...op, env }) }).texto
  assert.match(saida, /== verificar-video: [A-Z]+\nverificado: p\.mp4/, 'canario: o verificador rodou ate o fim')
  assert.deepEqual([...saida.matchAll(/aviso: a voz diz "corta, corta" aos ([0-9.]+) s\. Pergunte ao aluno, uma vez só: essa fala faz parte do vídeo/g)].map((m) => m[1]), ['0.0', '2.6'], saida)
  assert.equal(hashPasta(motor), antes, 'a conferencia deixou arquivo no motor do kit')
  // sem a transcricao, o verificador diz que nao olhou, em vez de calar
  rmSync(join(pub, 'voz.legendas.json'))
  const sem = texto(py('verificar-video.py', [props, final, '--public-dir', pub]))
  assert.match(sem, /aviso: sem a transcrição da voz \(public\/voz\.legendas\.json\): não conferi se sobrou "corta, corta"/)
  assert.doesNotMatch(sem, /a voz diz|Traceback/)
}))

test('5.118: o fiscal avisa o "corta, corta" ouvido no video pronto, e nao reprova por ele', () => comTemp((d) => {
  const { pub, final, props } = peca(d, 'o preco e doze')
  // render e whisper de mentira: a camada sai preta, e a transcricao e a do video pronto
  const cli = join(d, 'motor', 'node_modules', '@remotion', 'cli', 'remotion-cli.js'), preto = join(d, 'preto.mp4'), ouvir = join(d, 'ouvir.mjs')
  mkdirSync(dirname(cli), { recursive: true })
  ff('-f', 'lavfi', '-i', 'color=c=black:s=540x960:r=30:d=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', preto)
  writeFileSync(cli, `require('fs').copyFileSync(${JSON.stringify(preto)}, process.argv[5])\n`)
  writeFileSync(ouvir, `import { writeFileSync } from 'node:fs'\nwriteFileSync(process.argv[3], ${JSON.stringify(JSON.stringify(ditas('o preco corta corta o preco')))})\n`)
  const r = py('fiscal.py', ['Camadas-p', final, final, join(d, 'fiscal'), '--remotion', cli, '--public-dir', pub, '--props-base', props, '--transcrever', ouvir])
  assert.match(String(r.stdout), /# Fiscal: p\.mp4/, texto(r))
  const relatorio = readFileSync(join(d, 'fiscal', 'relatorio.md'), 'utf8')
  assert.match(relatorio, /6 palavras faladas/, 'canario: o fiscal leu a transcricao')
  assert.match(relatorio, /^- 1 s: a voz diz "corta, corta" aos 0\.8 s\. Pergunte ao aluno/m)
  assert.doesNotMatch(readFileSync(join(d, 'fiscal', 'falhas.json'), 'utf8'), /corta, corta/, 'o aviso virou falha')
}))
