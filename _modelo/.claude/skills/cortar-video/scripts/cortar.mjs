// Corta o video longo nos trechos do cortes.json (ja conferido e aprovado pelo aluno) e grava, pra cada um,
// um video em pe 1080x1920 a 30 fps com legenda queimada e volume em -14 LUFS, pronto pro /publicar-social:
//   <pasta>/corte-NN/final/corte-NN.mp4   o video (a pasta corte-NN e a que o /publicar-social recebe)
//   <pasta>/corte-NN/post.md              legenda do post e titulo do Short, no molde da /pauta
//   <pasta>/corte-NN/conferencia.md       resultado da zona segura e do volume, com o conserto sugerido, e a marca
//                                         do que foi cortado (a lista diz "desatualizado" quando o cortes.json muda)
//   <pasta>/lista.md                      todos os cortes, com titulo, duracao, como comecam e terminam, motivo e legenda
// Cada corte: recorte 9:16 no rosto (rosto.py + enquadrar.mjs), legenda ASS (legenda.mjs) queimada pelo filtro
// subtitles com a Fredoka da gerar-imagens, volume pelo loudnorm em duas passadas (mede, depois aplica linear)
// e conferencia pelo zona-segura.py (nivel duro) e pelo loudness.py do motor. Corte que reprova fica na lista
// com o motivo, e os outros seguem.
// Do motor, o mesmo jeito do montar-blocos.py (editar-video/motor/scripts): rotacao do celular na medida,
// HDR convertido por tonemap no zscale (sem zscale, so remarca e avisa), escala lanczos, grade de 30 quadros,
// rampa de 10 ms no audio, libx264 crf 16 e aac 192k a 48 kHz.
//
// uso: node .claude/skills/cortar-video/scripts/cortar.mjs <pasta-do-corte> [--so 1,3]
// Saida: 0 todo corte pronto e aprovado; 1 lista recusada, algum corte reprovou ou falhou.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { RAIZ } from '../../conectar/scripts/lib/raiz.mjs'
import { pastaVideo } from '../../configurar-video/scripts/lib/pasta-video.mjs'
import { rodarPython } from '../../configurar-video/scripts/lib/plataforma.mjs'
import { conferirCortes, FOLGA_DEPOIS, lerPasta, resumo } from './conferir-cortes.mjs'
import { lerPalavras, relogio } from './frases.mjs'
import { enquadrar } from './enquadrar.mjs'
import { FONTE, montarAss } from './legenda.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
export const MOTOR_KIT = resolve(AQUI, '..', '..', 'editar-video', 'motor')
const FONTES = resolve(AQUI, '..', '..', 'gerar-imagens', 'scripts', 'fontes')
const ROSTO = join(AQUI, 'rosto.py')
const YUNET = join(MOTOR_KIT, 'scripts', 'modelos', 'face_detection_yunet_2023mar.onnx')

// montar-blocos.py: HDR, TONEMAP, REMARCAR e RAMPA
const HDR = { 'arib-std-b67': 'HLG', smpte2084: 'PQ' }
const TONEMAP = 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p'
const REMARCAR = 'setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709'
const RAMPA = 0.01
// lra 50 nas duas passadas, como o mix-final.py e o render.mjs: aplicando com 11, o alvo de LRA fica abaixo do
// medido (fala com pausa passa de 20), o loudnorm larga o modo linear pelo dinamico e erra o integrado (prova a mao
// da 5.102: -12,4 LUFS); medindo com 11 e aplicando com 50, o offset nao serve, e fala com um estalo sai a -12,3 (5.113)
export const ALVO = { lufs: -14, pico: -1.5, lra: 50 }

const MIN = 60 * 1000
const PRAZO = { sonda: MIN, medir: 20 * MIN, montar: 60 * MIN, rosto: 60 * MIN, gate: 10 * MIN }
const ENV_PY = { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8', PYTHONDONTWRITEBYTECODE: '1' }

const doisDigitos = (n) => String(n).padStart(2, '0')
const naGrade = (s) => Math.round(s * 30) / 30

function rodar(executar, cmd, args, { prazo, cwd, oque }) {
  const r = executar(cmd, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: prazo, cwd })
  if (r.error?.code === 'ETIMEDOUT' || (r.status === null && r.signal)) throw new Error(`${oque} passou de ${Math.round(prazo / MIN)} min e foi parado`)
  if (r.error) throw new Error(`${oque} nao rodou: ${r.error.message}`)
  return r
}

export function sondar(video, executar = spawnSync) {
  const r = rodar(executar, 'ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,color_transfer:stream_side_data=rotation:format=duration', '-of', 'json', video], { prazo: PRAZO.sonda, oque: 'o ffprobe' })
  let j = {}
  try { j = JSON.parse(r.stdout || '{}') } catch { /* sem leitura: cai no erro abaixo */ }
  const v = (j.streams || []).find((s) => s.codec_type === 'video')
  if (!v) throw new Error(`nao achei imagem no video ${video}`)
  let largura = Number(v.width), altura = Number(v.height)
  const rot = (v.side_data_list || []).find((d) => 'rotation' in d)?.rotation ?? 0
  if (Math.abs(Number(rot)) % 180 === 90) [largura, altura] = [altura, largura]   // como a tela mostra
  return { largura, altura, trc: v.color_transfer || '', audio: (j.streams || []).some((s) => s.codec_type === 'audio'), duracao: Number(j.format?.duration) || 0 }
}

export function temZscale(executar = spawnSync) {
  const r = rodar(executar, 'ffmpeg', ['-hide_banner', '-filters'], { prazo: PRAZO.sonda, oque: 'o ffmpeg' })
  return /^\s*\S+\s+zscale\s/m.test(r.stdout || '')
}

// O loudnorm escreve a medida em JSON no fim da saida de erro.
export function lerLoudnorm(saida) {
  const achado = String(saida || '').match(/\{[^{}]*"input_i"[^{}]*\}/g)
  if (!achado) throw new Error('o ffmpeg nao devolveu a medida de volume')
  const m = JSON.parse(achado[achado.length - 1])
  for (const k of ['input_i', 'input_tp', 'input_lra', 'input_thresh', 'target_offset']) {
    if (!Number.isFinite(Number(m[k]))) throw new Error(`o trecho nao tem som que de pra medir (${k} = ${m[k]})`)
  }
  return m
}

export function filtroVideo({ crop, trc = '', zscale = true }) {
  const partes = ['fps=30']
  if (crop) partes.push(crop)
  partes.push('scale=1080:1920:flags=lanczos,setsar=1')
  if (HDR[trc]) partes.push(zscale ? TONEMAP : REMARCAR)
  partes.push(`subtitles=f=legenda.ass:fontsdir=fontes`)
  return partes.join(',')
}

export function filtroAudio(m, duracao) {
  const a = ALVO
  return [
    `loudnorm=I=${a.lufs}:TP=${a.pico}:LRA=${a.lra}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`,
    'aresample=48000',
    `afade=t=in:d=${RAMPA}:curve=tri`,
    `afade=t=out:st=${Math.max(0, duracao - RAMPA).toFixed(3)}:d=${RAMPA}:curve=tri`,
  ].join(',')
}

export function postMd(c) {
  return [`# Post: ${c.titulo}`, '', 'ia: nao', '', '## Legenda', c.legenda, '', '## YouTube titulo', c.titulo, '', '## YouTube descricao', c.legenda, ''].join('\n')
}

const marcar = (...campos) => createHash('sha256').update(JSON.stringify(campos)).digest('hex').slice(0, 16)

// Marca do que foi cortado: o corte-NN/ de uma rodada anterior so vale pra lista enquanto o cortes.json de agora
// pede o mesmo trecho com os mesmos textos (o --so refaz uns e deixa os outros como estavam). O gancho fica de fora: ele
// nao entra no video nem no post.md.
export function marcaDoCorte(c, video) {
  return marcar(String(video), c.inicio, c.fim, c.titulo, c.legenda)
}

// Ate a 5.117 a marca levava o gancho, e acertar so ele mandava refazer um corte bom. A marca daquele tempo vale com o gancho
// de agora ou com o que a lista.md de entao guardou, e o corte que segue valendo ganha a marca nova.
function trocarMarcasAntigas(r, dir) {
  const arqLista = join(dir, 'lista.md'), secoes = existsSync(arqLista) ? readFileSync(arqLista, 'utf8').split(/^## /m) : []
  for (const c of r.cortes) {
    const arq = join(dir, `corte-${doisDigitos(c.n)}`, 'conferencia.md'), marca = lerConferencia(arq)?.marca
    const daLista = /^- Gancho: "(.*)"\r?$/m.exec(secoes.find((s) => s.startsWith(`${c.n}. `)))?.[1]
    const antiga = [c.gancho, daLista].some((g) => marca === marcar(String(r.video), c.inicio, c.fim, c.titulo, g, c.legenda))
    if (antiga) writeFileSync(arq, readFileSync(arq, 'utf8').replace(`Marca: ${marca}`, `Marca: ${marcaDoCorte(c, r.video)}`))
  }
}

export function conferenciaMd(n, { resultado, avisos = [], detalhe = '', marca = '' }) {
  return [`# Conferência do corte ${doisDigitos(n)}`, '', `Resultado: ${resultado}`, `Avisos: ${avisos.length ? avisos.join(' | ') : 'nenhum'}`, `Marca: ${marca}`, '', detalhe.trim(), ''].join('\n')
}

function lerConferencia(arq) {
  if (!existsSync(arq)) return null
  const t = readFileSync(arq, 'utf8')
  const campo = (nome, padrao) => new RegExp(`^${nome}: (.*)$`, 'm').exec(t)?.[1]?.trim() ?? padrao
  return { resultado: campo('Resultado', ''), avisos: campo('Avisos', 'nenhum'), marca: campo('Marca', '') }
}

export function listaMd({ r, dir, raiz }) {
  const rel = (p) => relative(raiz, p).split(String.fromCharCode(92)).join('/')
  const dono = r.origem === 'meu' ? 'seu' : `autorizado (${r.autorizacao})`
  const linhas = [
    `# Cortes de ${basename(String(r.video))}`,
    '',
    `Vídeo: ${dono}. ${r.cortes.length} cortes, do mais forte pro menos forte. Pra postar um, chame o /publicar-social com a pasta dele.`,
  ]
  for (const c of r.cortes) {
    const nome = `corte-${doisDigitos(c.n)}`
    const conf = lerConferencia(join(dir, nome, 'conferencia.md'))
    const pronto = existsSync(join(dir, nome, 'final', `${nome}.mp4`))
    const atual = Boolean(conf) && conf.marca === marcaDoCorte(c, r.video)
    const estado = !conf ? 'ainda não cortado'
      : !atual ? `desatualizado: o cortes.json mudou depois que este corte foi feito; refaça com --so ${c.n}`
        : conf.resultado === 'passou' ? 'passou' : `${conf.resultado} (o detalhe está em ${nome}/conferencia.md)`
    linhas.push('', `## ${c.n}. ${c.titulo}`, '',
      `- Arquivo: ${!pronto ? 'ainda não existe' : atual ? `${nome}/final/${nome}.mp4` : `${nome}/final/${nome}.mp4 (de antes da mudança no cortes.json)`}`,
      `- Duração: ${Math.round(c.duracao)} s (de ${relogio(c.inicio)} a ${relogio(c.fim)} do vídeo)`,
      `- Começa: "${c.comeca}"`,
      `- Termina: "${c.termina}"`,
      `- Por que esse trecho: ${c.motivo}`,
      `- Legenda do post: ${c.legenda}`,
      `- Conferência: ${estado}`)
    if (atual && conf.avisos !== 'nenhum') linhas.push(`- Avisos: ${conf.avisos}`)
    linhas.push(`- Pasta pro /publicar-social: ${rel(join(dir, nome))}`)
  }
  return linhas.join('\n') + '\n'
}

export function conferirArquivo(arquivo, { base, motorKit = MOTOR_KIT, executar = spawnSync }) {
  const gates = [
    { nome: 'zona-segura', script: 'zona-segura.py', args: [arquivo, '--nivel', 'duro'] },
    { nome: 'loudness', script: 'loudness.py', args: [arquivo] },
  ]
  const partes = [], reprovados = []
  for (const g of gates) {
    const r = rodarPython(join(motorKit, 'scripts', g.script), g.args, { base, executar, env: ENV_PY, timeout: PRAZO.gate })
    const ok = r.status === 0
    if (!ok) reprovados.push(g.nome)
    partes.push(`== ${g.nome}: ${ok ? 'PASSOU' : 'REPROVOU'}\n${`${r.stdout || ''}${r.stderr || ''}`.trim()}`)
  }
  return { ok: !reprovados.length, reprovados, texto: partes.join('\n\n') }
}

function rostos({ video, trechos, base, executar, tmp }) {
  const saida = join(tmp, 'rostos.json')
  const r = rodarPython(ROSTO, [video, saida, ...trechos, '--modelo', YUNET], { base, executar, env: ENV_PY, timeout: PRAZO.rosto })
  if (r.status !== 0 || !existsSync(saida)) throw new Error(`a busca do rosto falhou: ${`${r.stdout || ''}${r.stderr || ''}`.trim().slice(-600) || 'sem mensagem'}. Se fala de biblioteca do Python, rode /configurar-video.`)
  return JSON.parse(readFileSync(saida, 'utf8'))
}

function montarUm({ c, video, sonda, zscale, palavras, centros, dir, tmp, executar }) {
  const nome = `corte-${doisDigitos(c.n)}`
  const ini = naGrade(c.inicio), dur = naGrade(c.fim - c.inicio)
  const enq = enquadrar({ largura: sonda.largura, altura: sonda.altura, centros })
  const avisos = [...enq.avisos]
  if (HDR[sonda.trc] && !zscale) avisos.push(`o video e HDR (${HDR[sonda.trc]}) e este ffmpeg nao tem o filtro zscale; a cor pode sair lavada. Rode /configurar-video.`)
  writeFileSync(join(tmp, 'legenda.ass'), montarAss(palavras, ini, ini + dur))
  const corte = ['-ss', ini.toFixed(3), '-t', dur.toFixed(3), '-i', video]
  // a medida e a montagem leem a mesma faixa de audio, a primeira: sem o -map, o ffmpeg mede a faixa com mais canais
  // (a estereo muda de um video com a fala na primeira, mono) e o volume sai medido numa faixa e aplicado na outra
  const medida = rodar(executar, 'ffmpeg', ['-nostdin', '-hide_banner', ...corte, '-map', '0:a:0', '-af', `loudnorm=I=${ALVO.lufs}:TP=${ALVO.pico}:LRA=${ALVO.lra}:print_format=json`, '-f', 'null', '-'], { prazo: PRAZO.medir, cwd: tmp, oque: `a medida do volume do ${nome}` })
  if (medida.status !== 0) throw new Error(`a medida do volume falhou: ${String(medida.stderr).slice(-600)}`)
  const m = lerLoudnorm(medida.stderr)
  const pasta = join(dir, nome)
  mkdirSync(join(pasta, 'final'), { recursive: true })
  const parcial = join(pasta, `${nome}.parcial.mp4`)
  const final = join(pasta, 'final', `${nome}.mp4`)
  try {
    const fc = `[0:v]${filtroVideo({ crop: enq.filtro, trc: sonda.trc, zscale })}[v];[0:a:0]${filtroAudio(m, dur)}[a]`
    const r = rodar(executar, 'ffmpeg', ['-nostdin', '-y', '-v', 'error', ...corte, '-filter_complex', fc, '-map', '[v]', '-map', '[a]',
      '-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', parcial],
    { prazo: PRAZO.montar, cwd: tmp, oque: `a montagem do ${nome}` })
    if (r.status !== 0 || !existsSync(parcial)) throw new Error(`o ffmpeg nao montou o ${nome}: ${String(r.stderr).slice(-800)}`)
    renameSync(parcial, final)
  } finally {
    rmSync(parcial, { force: true })
  }
  writeFileSync(join(pasta, 'post.md'), postMd(c))
  return { nome, pasta, final, avisos }
}

export function cortar({ pasta, raiz = RAIZ, base, motorKit = MOTOR_KIT, so, executar = spawnSync, log = console.log }) {
  const { dir, dados, palavras: lista } = lerPasta(pasta, { raiz })
  const r = conferirCortes(dados, lista)
  if (!r.ok) throw new Error(resumo(r))
  const video = isAbsolute(r.video) ? r.video : resolve(raiz, r.video)
  if (!existsSync(video)) throw new Error(`nao achei o video ${video} (campo "video" do cortes.json)`)
  trocarMarcasAntigas(r, dir)
  const escolhidos = so ? r.cortes.filter((c) => so.includes(c.n)) : r.cortes
  const fora = (so || []).filter((n) => !r.cortes.some((c) => c.n === n))
  if (fora.length) throw new Error(`--so cita corte que nao existe na lista: ${fora.join(', ')}`)
  const bas = base ?? pastaVideo({ raiz })
  const sonda = sondar(video, executar)
  if (!sonda.audio) throw new Error('o video nao tem som: sem a fala nao ha legenda nem volume pra acertar')
  // o fim pedido no silencio pode passar do fim do video, e o corte sairia mais curto do que a lista disse
  const alem = sonda.duracao && r.cortes.find((c) => c.mudo.fim > FOLGA_DEPOIS && c.fim > sonda.duracao + 0.1)
  if (alem) throw new Error(`o corte ${alem.n} vai ate ${alem.fim} s, e o video acaba em ${Math.round(sonda.duracao * 100) / 100} s: acerte o "fim" dele no cortes.json, confira a lista e mostre pro aluno de novo`)
  const zscale = HDR[sonda.trc] ? temZscale(executar) : true
  const palavras = lerPalavras(lista)
  const tmp = mkdtempSync(join(tmpdir(), 'cortar-video-'))
  const resultados = []
  try {
    mkdirSync(join(tmp, 'fontes'))
    copyFileSync(join(FONTES, FONTE.arquivo), join(tmp, 'fontes', FONTE.arquivo))
    const deitado = sonda.altura <= sonda.largura
    const achados = deitado ? rostos({ video, trechos: escolhidos.map((c) => `${c.inicio}:${c.fim}`), base: bas, executar, tmp }) : null
    escolhidos.forEach((c, k) => {
      const nome = `corte-${doisDigitos(c.n)}`
      log(`${nome}: montando ${Math.round(c.duracao)} s (de ${relogio(c.inicio)} a ${relogio(c.fim)})...`)
      let feito
      try {
        feito = montarUm({ c, video, sonda, zscale, palavras, centros: achados?.cortes[k]?.centros ?? [], dir, tmp, executar })
      } catch (e) {
        mkdirSync(join(dir, nome), { recursive: true })
        // o video de uma rodada anterior nao pode ficar na pasta que o /publicar-social le
        rmSync(join(dir, nome, 'final', `${nome}.mp4`), { force: true })
        writeFileSync(join(dir, nome, 'conferencia.md'), conferenciaMd(c.n, { resultado: 'falhou ao cortar', detalhe: e.message, marca: marcaDoCorte(c, r.video) }))
        resultados.push({ n: c.n, estado: 'falhou', motivo: e.message })
        log(`${nome}: falhou ao cortar: ${e.message}`)
        return
      }
      const conf = conferirArquivo(feito.final, { base: bas, motorKit, executar })
      const resultado = conf.ok ? 'passou' : `reprovou em ${conf.reprovados.join(', ')}`
      writeFileSync(join(feito.pasta, 'conferencia.md'), conferenciaMd(c.n, { resultado, avisos: feito.avisos, detalhe: conf.texto, marca: marcaDoCorte(c, r.video) }))
      resultados.push({ n: c.n, estado: conf.ok ? 'passou' : 'reprovou', motivo: conf.ok ? '' : resultado, avisos: feito.avisos, arquivo: feito.final })
      log(`${nome}: ${resultado}${feito.avisos.length ? ` (aviso: ${feito.avisos.join(' | ')})` : ''}`)
    })
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
  const arqLista = join(dir, 'lista.md')
  writeFileSync(arqLista, listaMd({ r, dir, raiz }))
  return { resultados, lista: arqLista }
}

function chamadoDireto() {
  if (!process.argv[1]) return false
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (chamadoDireto()) {
  try {
    const { values: v, positionals: [pasta] } = parseArgs({ allowPositionals: true, options: { so: { type: 'string' } } })
    if (!pasta) throw new Error('uso: node cortar.mjs <pasta-do-corte> [--so 1,3]')
    const so = v.so ? v.so.split(',').map((x) => Number(x.trim())) : undefined
    if (so && so.some((n) => !Number.isInteger(n) || n < 1)) throw new Error('--so recebe os numeros dos cortes separados por virgula, como --so 1,3')
    const { resultados, lista } = cortar({ pasta, so })
    const bons = resultados.filter((x) => x.estado === 'passou').length
    console.log(`\n${bons} de ${resultados.length} cortes prontos e aprovados. Lista em ${lista}`)
    process.exitCode = bons === resultados.length ? 0 : 1
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
