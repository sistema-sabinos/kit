import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, utimesSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { acertarVolume, gerarIndiceVideos, idDaComposicao, render } from './render.mjs'
import { hashPasta } from '../../configurar-video/scripts/lib/pasta-video.mjs'

// Volume sem musica: o ffprobe diz se ha som, a primeira passada do ffmpeg mede e a segunda grava.
const MEDIDA = { input_i: '-20.86', input_tp: '-3.32', input_lra: '4.00', input_thresh: '-31.10', target_offset: '0.37' }
function falsoVolume({ som = 'audio', medida = MEDIDA, sonda = 0, medir = 0, aplicar = 0 } = {}) {
  const chamadas = []
  const executar = (cmd, args, op) => {
    chamadas.push({ cmd, args, op })
    if (cmd === 'ffprobe') return { status: sonda, stdout: som, stderr: sonda ? 'sonda caiu' : '' }
    if (cmd === 'ffmpeg' && args.at(-1) === '-') return { status: medir, stdout: '', stderr: medida ? `lixo antes\n${JSON.stringify(medida, null, 1)}\n` : 'sem json' }
    writeFileSync(cmd === 'ffmpeg' ? args.at(-1) : args.find((a) => String(a).endsWith('.mp4')), cmd === 'ffmpeg' ? 'com volume' : 'video')
    return { status: cmd === 'ffmpeg' ? aplicar : 0, stdout: '', stderr: cmd === 'ffmpeg' && aplicar ? 'ffmpeg caiu' : '' }
  }
  return { executar, chamadas }
}

test('5.110 sem musica: o final sai medido e ajustado pra -14 LUFS e -1 dBTP, com a imagem copiada', () => {
  const c = cenario()
  try {
    writeFileSync(join(c.peca, 'props.json'), '{}')
    const f = falsoVolume()
    const r = render(base(c, { executar: f.executar }))
    assert.equal(readFileSync(r.saida, 'utf8'), 'com volume')
    assert.equal(r.semSom, false)
    const [medir, aplicar] = f.chamadas.filter((x) => x.cmd === 'ffmpeg').map((x) => x.args.join(' '))
    assert.match(medir, /loudnorm=I=-14:TP=-1:.*print_format=json/)
    assert.match(aplicar, /loudnorm=I=-14:TP=-1:.*measured_I=-20\.86:measured_TP=-3\.32:measured_LRA=4\.00:measured_thresh=-31\.10:offset=0\.37/)
    assert.match(aplicar, /alimiter=/)
    assert.match(aplicar, /-c:v copy/)
    assert.equal(f.chamadas.some((x) => ehMix(x.args)), false, 'sem musica nao chama o mix')
  } finally { c.limpar() }
})

test('5.110 sem musica e sem som pra medir (sem faixa, mudo ou curto demais): segue a copia e avisa', () => {
  for (const caso of [{ som: '' }, { medida: { ...MEDIDA, input_i: '-inf', input_tp: '-inf' } }]) {
    const c = cenario()
    try {
      writeFileSync(join(c.peca, 'props.json'), '{}')
      const f = falsoVolume(caso)
      const r = render(base(c, { executar: f.executar }))
      assert.ok(f.chamadas.some((x) => x.cmd === 'ffprobe'), 'canario: a sonda rodou')
      assert.equal(readFileSync(r.saida, 'utf8'), 'video')
      assert.equal(r.semSom, true)
    } finally { c.limpar() }
  }
})

test('5.110 sem musica: falha da sonda, da medida ou do ajuste para com erro e nao deixa final', () => {
  for (const caso of [{ sonda: 1 }, { medir: 1 }, { medida: null }, { aplicar: 1 }]) {
    const c = cenario()
    try {
      writeFileSync(join(c.peca, 'props.json'), '{}')
      const f = falsoVolume(caso)
      assert.throws(() => render(base(c, { executar: f.executar })), (e) => e.codigo === 1 && /ajuste do volume falhou/.test(e.message), JSON.stringify(caso))
      assert.equal(existsSync(join(c.peca, 'final', 'peca-teste.mp4')), false, JSON.stringify(caso))
    } finally { c.limpar() }
  }
})

// ffmpeg de verdade, com som de fala: baixo, com pausa longa e um estalo a cada 2 s. Tom continuo passaria ate
// com o LRA=11, que neste som sai a -15,3 LUFS e reprova (medido em 2026-12-24).
test('5.110 volume de verdade: fala baixa com pausa e pico sai a -14 LUFS, com pico ate -1 dBTP', () => {
  const d = mkdtempSync(join(tmpdir(), 'volume-'))
  const ff = (...args) => { const r = spawnSync('ffmpeg', ['-nostdin', '-y', '-hide_banner', ...args], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stderr }
  const medir = (arq) => {
    const m = ff('-i', arq, '-af', 'loudnorm=print_format=json', '-f', 'null', '-').match(/\{[^{}]*"input_i"[^{}]*\}/)
    assert.ok(m, 'canario: o loudnorm mediu')
    const j = JSON.parse(m[0])
    return { lufs: Number(j.input_i), pico: Number(j.input_tp) }
  }
  try {
    const entrada = join(d, 'cru.mp4'), saida = join(d, 'final.mp4')
    const som = "0.09*sin(2*PI*300*t)*if(lt(mod(t,12),3),1,if(lt(mod(t,12),8),0.13,0.03))+if(lt(mod(t,2),0.01),0.6*sin(2*PI*900*t),0)"
    ff('-f', 'lavfi', '-i', 'color=c=gray:s=160x284:r=10:d=24', '-f', 'lavfi', '-i', `aevalsrc='${som}':s=48000:d=24`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '256k', entrada)
    const antes = medir(entrada)
    assert.ok(antes.lufs < -20, `canario: o cru sai baixo (${antes.lufs})`)
    assert.equal(acertarVolume({ entrada, saida }), true)
    const depois = medir(saida)
    assert.ok(Math.abs(depois.lufs + 14) <= 1, `integrado ${depois.lufs}`)
    assert.ok(depois.pico <= -0.9, `pico ${depois.pico}`)
    // 5.112: um estalo so tira o loudnorm do modo linear, e o offset da medida tem de sair do mesmo LRA: medindo com
    // 11 e aplicando com 50, este som saia a -12,3 LUFS
    const estalo = "0.09*sin(2*PI*300*t)*if(lt(mod(t,12),3),1,if(lt(mod(t,12),8),0.13,0.03))+0.7*sin(2*PI*1000*t)*between(t,3,3.02)"
    const cru2 = join(d, 'estalo.mp4'), final2 = join(d, 'estalo-final.mp4')
    ff('-f', 'lavfi', '-i', 'color=c=gray:s=160x284:r=10:d=24', '-f', 'lavfi', '-i', `aevalsrc='${estalo}':s=48000:d=24`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '256k', cru2)
    assert.equal(acertarVolume({ entrada: cru2, saida: final2 }), true)
    const estalado = medir(final2)
    assert.ok(Math.abs(estalado.lufs + 14) <= 0.5, `com estalo, integrado ${estalado.lufs}`)
    // video mudo: nada pra ajustar
    const mudo = join(d, 'mudo.mp4')
    ff('-f', 'lavfi', '-i', 'color=c=gray:s=160x284:r=10:d=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', mudo)
    assert.equal(acertarVolume({ entrada: mudo, saida: join(d, 'mudo-final.mp4') }), false)
    assert.ok(existsSync(join(d, 'mudo-final.mp4')))
  } finally { rmSync(d, { recursive: true, force: true }) }
})

test('id da composicao so com letras, numeros e hifen', () => {
  assert.equal(idDaComposicao('2026-10-04-como_escolher fornecedor'), 'Camadas-2026-10-04-comoescolherfornecedor')
})

test('indice importa cada video e exporta a lista', () => {
  const t = gerarIndiceVideos(['b-video', 'a-video'])
  assert.match(t, /import \* as v0 from '\.\/a-video'/)
  assert.match(t, /import \* as v1 from '\.\/b-video'/)
  assert.match(t, /id: 'Camadas-a-video'/)
  assert.equal(gerarIndiceVideos([]).includes('export const lista'), true)
})

// Monta raiz, _video e um "motor do kit" de mentira, com pronto.json batendo.
function cenario({ pronto = true } = {}) {
  const d = mkdtempSync(join(tmpdir(), 'render-'))
  const raiz = join(d, 'raiz')
  const base = join(d, 'video')
  const motorKit = join(d, 'kit-motor')
  mkdirSync(join(motorKit, 'scripts'), { recursive: true })
  writeFileSync(join(motorKit, 'scripts', 'mix-final.py'), '# falso\n')
  mkdirSync(join(base, 'motor', 'src', 'videos'), { recursive: true })
  mkdirSync(join(base, 'midia', 'biblioteca', 'musica'), { recursive: true })
  writeFileSync(join(base, 'midia', 'biblioteca', 'musica', 'faixa.mp3'), 'musica')
  if (pronto) writeFileSync(join(base, 'pronto.json'), JSON.stringify({ versaoMotor: hashPasta(motorKit) }))
  const peca = join(raiz, 'producao', 'peca-teste')
  mkdirSync(peca, { recursive: true })
  return { d, raiz, base, motorKit, peca, limpar: () => rmSync(d, { recursive: true, force: true }) }
}

const ehMix = (args) => args.some((a) => String(a).endsWith('mix-final.py'))

// executar falso: registra chamadas; o "render" cria a saida pedida (a menos que criar=false).
// No mix, a saida e o argumento 3 depois do script.
function falso({ criar = true, passado = false } = {}) {
  const chamadas = []
  const executar = (cmd, args, op = {}) => {
    chamadas.push({ cmd, args, op })
    if (ehMix(args)) {
      const i = args.findIndex((a) => String(a).endsWith('mix-final.py'))
      writeFileSync(args[i + 3], 'mixado')
      return { status: 0, stdout: '', stderr: '' }
    }
    const saida = args.find((a) => String(a).endsWith('.mp4'))
    if (criar && saida) {
      writeFileSync(saida, 'video')
      if (passado) { const t = new Date(Date.now() - 3600 * 1000); utimesSync(saida, t, t) }
    }
    return { status: 0, stdout: '', stderr: '' }
  }
  return { executar, chamadas }
}

// semDensidade: as props destes testes sao vazias de proposito; a densidade se prova no densidade.test.mjs
const base = (c, extra = {}) => ({ slug: 'peca-teste', tipo: 'videov2', raiz: c.raiz, base: c.base, motorKit: c.motorKit, semDensidade: true, ...extra })

test('pronto.json de motor diferente sai 3 mandando rodar configurar-video', () => {
  const c = cenario({ pronto: false })
  try {
    writeFileSync(join(c.base, 'pronto.json'), JSON.stringify({ versaoMotor: 'outro' }))
    writeFileSync(join(c.peca, 'props.json'), '{}')
    const f = falso()
    assert.throws(
      () => render(base(c, { executar: f.executar })),
      (e) => e.codigo === 3 && /configurar-video/.test(e.message),
    )
    assert.equal(f.chamadas.length, 0)
  } finally { c.limpar() }
})

test('executar falso que nao cria a saida: erro "render falhou" e nada mixado', () => {
  const c = cenario()
  try {
    writeFileSync(join(c.peca, 'props.json'), '{}')
    const f = falso({ criar: false })
    assert.throws(
      () => render(base(c, { musica: 'biblioteca/musica/faixa.mp3', executar: f.executar })),
      (e) => e.codigo === 1 && /render falhou/.test(e.message),
    )
    assert.equal(f.chamadas.some((x) => ehMix(x.args)), false)
    assert.equal(existsSync(join(c.peca, 'final', 'peca-teste.mp4')), false)
  } finally { c.limpar() }
})

test('saida velha de outra rodada (mtime no passado) tambem e render falho, sem mix', () => {
  const c = cenario()
  try {
    writeFileSync(join(c.peca, 'props.json'), '{}')
    mkdirSync(join(c.base, 'motor', 'out'), { recursive: true })
    const velha = join(c.base, 'motor', 'out', 'peca-teste.mp4')
    writeFileSync(velha, 'velho')
    const t = new Date(Date.now() - 3600 * 1000)
    utimesSync(velha, t, t)
    const f = falso({ criar: false })
    assert.throws(
      () => render(base(c, { musica: 'biblioteca/musica/faixa.mp3', executar: f.executar })),
      (e) => /render falhou/.test(e.message),
    )
    assert.equal(f.chamadas.some((x) => ehMix(x.args)), false)
  } finally { c.limpar() }
})

test('executar que grava a saida com data do passado: render falho', () => {
  const c = cenario()
  try {
    writeFileSync(join(c.peca, 'props.json'), '{}')
    const f = falso({ passado: true })
    assert.throws(
      () => render(base(c, { executar: f.executar })),
      (e) => /render falhou/.test(e.message),
    )
  } finally { c.limpar() }
})

test('render bom sem musica: copia pro final e chama o CLI do Remotion pelo node, com TEMP e public', () => {
  const c = cenario()
  try {
    writeFileSync(join(c.peca, 'props.json'), '{"duracaoSeg":1}')
    const f = falso()
    const r = render(base(c, { executar: f.executar }))
    assert.equal(readFileSync(join(c.peca, 'final', 'peca-teste.mp4'), 'utf8'), 'video')
    assert.equal(r.saida, join(c.peca, 'final', 'peca-teste.mp4'))
    const ch = f.chamadas[0]
    assert.equal(ch.cmd, process.execPath)
    assert.match(ch.args[0], /remotion-cli\.js$/)
    assert.equal(ch.args[1], 'render')
    assert.equal(ch.args[3], 'VideoV2')
    assert.ok(ch.args.includes('--gl=angle'))
    assert.ok(ch.args.includes(`--props=${join(c.peca, 'props.json')}`))
    assert.ok(ch.args.includes(`--public-dir=${join(c.peca, 'public')}`))
    assert.equal(ch.op.cwd, join(c.base, 'motor'))
    assert.equal(ch.op.env.TEMP, join(c.base, 'tmp'))
    assert.equal(ch.op.env.TMP, join(c.base, 'tmp'))
  } finally { c.limpar() }
})

test('render bom com musica: chama o mix com ganho e ducking', () => {
  const c = cenario()
  try {
    writeFileSync(join(c.peca, 'props.json'), '{}')
    const f = falso()
    render(base(c, { musica: 'biblioteca/musica/faixa.mp3', musicaDb: -4, duckRatio: 3, executar: f.executar }))
    const mix = f.chamadas.find((x) => ehMix(x.args))
    assert.ok(mix)
    assert.ok(mix.args.includes(join(c.base, 'midia', 'biblioteca', 'musica', 'faixa.mp3')))
    assert.equal(mix.args[mix.args.indexOf('--musica-db') + 1], '-4')
    assert.equal(mix.args[mix.args.indexOf('--duck-ratio') + 1], '3')
    assert.equal(readFileSync(join(c.peca, 'final', 'peca-teste.mp4'), 'utf8'), 'mixado')
  } finally { c.limpar() }
})

test('musica que nao existe na midia: erro antes de renderizar', () => {
  const c = cenario()
  try {
    writeFileSync(join(c.peca, 'props.json'), '{}')
    const f = falso()
    assert.throws(
      () => render(base(c, { musica: 'biblioteca/musica/nao-tem.mp3', executar: f.executar })),
      (e) => e.codigo === 1 && /musica/.test(e.message),
    )
    assert.equal(f.chamadas.length, 0)
  } finally { c.limpar() }
})

test('faltando midia citada no props: sai 1 listando o que falta, sem renderizar', () => {
  const c = cenario()
  try {
    writeFileSync(join(c.peca, 'props.json'), '{"sfx":[{"arquivo":"biblioteca/sfx/nao-tem.wav"}]}')
    const f = falso()
    assert.throws(
      () => render(base(c, { executar: f.executar })),
      (e) => e.codigo === 1 && /nao-tem\.wav/.test(e.message),
    )
    assert.equal(f.chamadas.length, 0)
  } finally { c.limpar() }
})

test('camadas: copia composicao e dados pra src/videos e regrava o indice so com a peca deste render', () => {
  const c = cenario()
  try {
    writeFileSync(join(c.peca, 'composicao.tsx'), 'export const DURACAO_SEG = 3\n')
    writeFileSync(join(c.peca, 'dados.json'), '{"duracaoSeg":3}')
    writeFileSync(join(c.base, 'motor', 'src', 'videos', 'outra-peca.tsx'), 'export const DURACAO_SEG = 2\n')
    const f = falso()
    render(base(c, { tipo: 'camadas', executar: f.executar }))
    const vd = join(c.base, 'motor', 'src', 'videos')
    assert.equal(readFileSync(join(vd, 'peca-teste.tsx'), 'utf8'), 'export const DURACAO_SEG = 3\n')
    assert.equal(readFileSync(join(vd, 'peca-teste.dados.json'), 'utf8'), '{"duracaoSeg":3}')
    const indice = readFileSync(join(vd, 'index.ts'), 'utf8')
    assert.equal(/outra-peca/.test(indice), false)
    assert.match(indice, /from '\.\/peca-teste'/)
    assert.equal(/dados/.test(indice), false)
    assert.ok(f.chamadas[0].args.includes('Camadas-peca-teste'))
    assert.deepEqual(readdirSync(vd).filter((n) => n.endsWith('.dados.json')), ['peca-teste.dados.json'])
  } finally { c.limpar() }
})

test('CLI que cria o mp4 novo mas sai com status 1: render falhou, nada mixado', () => {
  const c = cenario()
  try {
    writeFileSync(join(c.peca, 'props.json'), '{}')
    const chamadas = []
    const executar = (cmd, args) => {
      chamadas.push(args)
      const saida = args.find((a) => String(a).endsWith('.mp4'))
      if (saida) writeFileSync(saida, 'parcial')
      return { status: 1, stdout: '', stderr: 'inicio\nERRO-FINAL-DO-STDERR' }
    }
    assert.throws(
      () => render(base(c, { musica: 'biblioteca/musica/faixa.mp3', executar })),
      (e) => e.codigo === 1 && /render falhou/.test(e.message) && /ERRO-FINAL-DO-STDERR/.test(e.message),
    )
    assert.equal(chamadas.some((a) => ehMix(a)), false)
    assert.equal(existsSync(join(c.peca, 'final', 'peca-teste.mp4')), false)
  } finally { c.limpar() }
})

test('pularPronto deixa renderizar sem pronto.json (so o teste-rapido usa)', () => {
  const c = cenario({ pronto: false })
  try {
    writeFileSync(join(c.peca, 'props.json'), '{}')
    const f = falso()
    render(base(c, { pularPronto: true, executar: f.executar }))
    assert.ok(existsSync(join(c.peca, 'final', 'peca-teste.mp4')))
  } finally { c.limpar() }
})

test('mix sai 1 depois de gravar arquivo: o final pela metade e apagado', () => {
  const c = cenario()
  try {
    writeFileSync(join(c.peca, 'props.json'), '{}')
    const f = falso()
    const executar = (cmd, args, op) => {
      if (ehMix(args)) {
        const i = args.findIndex((x) => String(x).endsWith('mix-final.py'))
        writeFileSync(args[i + 3], 'pela-metade')
        return { status: 1, stdout: '', stderr: 'mix caiu' }
      }
      return f.executar(cmd, args, op)
    }
    assert.throws(
      () => render(base(c, { musica: 'biblioteca/musica/faixa.mp3', executar })),
      (e) => e.codigo === 1 && /mix da musica falhou/.test(e.message),
    )
    assert.equal(existsSync(join(c.peca, 'final', 'peca-teste.mp4')), false)
  } finally { c.limpar() }
})

test('lerArgumentos aceita volume negativo separado por espaco (--musica-db -6)', async () => {
  const m = await import('./render.mjs')
  assert.equal(typeof m.lerArgumentos, 'function')
  // canario: a forma com = passa, prova que o parser roda
  assert.equal(m.lerArgumentos(['--slug', 'x', '--tipo', 'videov2', '--musica-db=-6']).musicaDb, -6)
  const a = m.lerArgumentos(['--slug', 'x', '--tipo', 'videov2', '--musica-db', '-6', '--duck-ratio', '2'])
  assert.equal(a.musicaDb, -6)
  assert.equal(a.duckRatio, 2)
  assert.equal(a.slug, 'x')
  assert.equal(a.tipo, 'videov2')
  assert.equal(m.lerArgumentos(['--slug', 'x', '--tipo', 'videov2', '--duck-ratio', '-1.5']).duckRatio, -1.5)
  assert.equal(m.lerArgumentos(['--slug', 'x', '--tipo', 'videov2']).musicaDb, -3)
})

// Windows nao deixa apagar o MP4 aberto num player: o rmSync falha com EPERM (com o video aberto so
// pra leitura o copyFileSync por cima falha com EBUSY). O apagar falso faz o papel do player.
test('P8: final aberto no player da recado de fechar o video e nem chama o render', () => {
  const c = cenario()
  try {
    writeFileSync(join(c.peca, 'props.json'), '{"duracaoSeg":1}')
    const final = join(c.peca, 'final', 'peca-teste.mp4')
    mkdirSync(join(c.peca, 'final'), { recursive: true })
    writeFileSync(final, 'video velho')
    const f = falso()
    let tentou = false
    const apagar = (p, op) => {
      if (p === final) { tentou = true; throw Object.assign(new Error(`EPERM, Permission denied: ${p}`), { code: 'EPERM' }) }
      return rmSync(p, op)
    }
    assert.throws(() => render(base(c, { executar: f.executar, apagar })), (e) => {
      assert.match(e.message, /Feche o video no player e rode de novo/)
      assert.ok(e.message.includes(final), 'o recado diz qual video fechar')
      assert.doesNotMatch(e.message, /EPERM|Permission denied/)
      return true
    })
    assert.ok(tentou, 'canario: o render tentou apagar o final pelo apagar injetado')
    assert.equal(f.chamadas.length, 0, 'chamou o render sem conseguir tirar o video antigo')
    assert.equal(readFileSync(final, 'utf8'), 'video velho')
  } finally { c.limpar() }
})
