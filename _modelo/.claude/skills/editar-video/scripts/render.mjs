// Renderiza a peca de ponta a ponta: confere que o motor esta pronto, monta o public por copia, roda o CLI do
// Remotion pelo node, confere que o mp4 e NOVO (nao sobra de outra rodada), mixa a musica (ou, sem ela, acerta o volume) e
// grava em producao/<slug>/final/<slug>.mp4. Se o render falhar, nada e mixado.
//
// uso: node render.mjs --slug <slug> --tipo videov2|camadas [--musica biblioteca/musica/...] [--musica-db -3] [--duck-ratio 2] [--sem-densidade]
// No videov2 confere antes a densidade (densidade.mjs) e para se a edicao estiver parada demais.
// Saida 3 = motor nao configurado ou desatualizado (rodar /configurar-video). Saida 1 = qualquer outra falha.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync, realpathSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { RAIZ } from '../../conectar/scripts/lib/raiz.mjs'
import { caminhos, conferirPronto, pastaVideo } from '../../configurar-video/scripts/lib/pasta-video.mjs'
import { rodarPython } from '../../configurar-video/scripts/lib/plataforma.mjs'
import { prepararPublic, refsBiblioteca, textoDaPeca } from './preparar-public.mjs'
import { conferirPeca } from './densidade.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
const MOTOR_KIT = resolve(AQUI, '..', 'motor')
// folga pro relogio do arquivo (o Windows grava a data de arquivo com atraso de alguns milissegundos)
const FOLGA_MS = 250

export class ErroRender extends Error {
  constructor(mensagem, codigo = 1) { super(mensagem); this.codigo = codigo }
}

export function idDaComposicao(slug) {
  return 'Camadas-' + slug.replace(/[^A-Za-z0-9-]/g, '')
}

// Conteudo de src/videos/index.ts: uma linha de import por video, em ordem, e a lista que o Root.tsx registra.
export function gerarIndiceVideos(nomes) {
  const ord = [...nomes].sort()
  const imports = ord.map((n, i) => `import * as v${i} from './${n}'`).join('\n')
  const itens = ord.map((n, i) => `  { id: '${idDaComposicao(n)}', Componente: v${i}.Componente, DURACAO_SEG: v${i}.DURACAO_SEG },`).join('\n')
  return `// Gerado pelo render.mjs: nao edite. Um arquivo por peca em camadas.\n${imports}${imports ? '\n' : ''}export const lista: { id: string, Componente: React.FC, DURACAO_SEG: number }[] = [\n${itens}${itens ? '\n' : ''}]\n`
}

function copiarCamadas({ pastaPeca, slug, motor }) {
  const comp = join(pastaPeca, 'composicao.tsx')
  if (!existsSync(comp)) throw new ErroRender(`nao achei ${comp}. A peca em camadas precisa do composicao.tsx.`)
  const dir = join(motor, 'src', 'videos')
  mkdirSync(dir, { recursive: true })
  copyFileSync(comp, join(dir, `${slug}.tsx`))
  const dados = join(pastaPeca, 'dados.json')
  if (existsSync(dados)) copyFileSync(dados, join(dir, `${slug}.dados.json`))
  // so a peca deste render: o bundler segue os imports, entao composicao quebrada de outra peca nao derruba esta
  writeFileSync(join(dir, 'index.ts'), gerarIndiceVideos([slug]))
}

function fresco(caminho, inicio) {
  return existsSync(caminho) && statSync(caminho).mtimeMs >= inicio - FOLGA_MS
}

// Volume do video sem musica (5.110): mede e ajusta pra -14 LUFS com pico de -1 dBTP, o mesmo alvo do mix-final.py.
// Antes o final era copia do render, e a fala saia uns 7 dB mais baixa que o alvo das redes. LRA=50 nas duas passadas,
// como o mix-final.py: aplicando com 11, fala com pausa saiu a -15,3 LUFS; medindo com 11 e aplicando com 50, o offset
// nao serve, e fala com um estalo saiu a -12,3 (5.112). O limitador e o do mix-final.
// Devolve false quando nao ha som pra medir (sem faixa, mudo ou curto demais, que o loudnorm mede como -inf): copia.
export function acertarVolume({ entrada, saida, executar = spawnSync }) {
  const rodar = (cmd, args) => {
    const r = executar(cmd, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
    if (!r || r.status !== 0) throw new ErroRender(`o ajuste do volume falhou no ${cmd}. ${String((r && (r.stderr || r.error)) || '').slice(-600)}`)
    return r
  }
  const ffmpeg = (filtro, resto) => rodar('ffmpeg', ['-nostdin', '-y', '-hide_banner', '-nostats', '-i', entrada, '-af', filtro, ...resto])
  const copiar = () => { copyFileSync(entrada, saida); return false }
  const sonda = rodar('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', entrada])
  if (!String(sonda.stdout || '').includes('audio')) return copiar()
  const achado = String(ffmpeg('loudnorm=I=-14:TP=-1:LRA=50:print_format=json', ['-map', '0:a:0', '-f', 'null', '-']).stderr || '').match(/\{[^{}]*"input_i"[^{}]*\}/)
  if (!achado) throw new ErroRender('o ajuste do volume falhou: o ffmpeg nao devolveu a medida.')
  const m = JSON.parse(achado[0])
  if (!Number.isFinite(Number(m.input_i))) return copiar()
  ffmpeg(`loudnorm=I=-14:TP=-1:LRA=50:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,aresample=192000,alimiter=limit=0.84:attack=1:release=60:level=disabled,aresample=48000`,
    ['-map', '0:v:0', '-map', '0:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-movflags', '+faststart', saida])
  return true
}

export function render({
  slug, tipo, raiz = RAIZ, base, motorKit = MOTOR_KIT, musica, musicaDb = -3, duckRatio = 2,
  executar = spawnSync, pularPronto = false, agora = Date.now, apagar = rmSync, semDensidade = false,
}) {
  if (!slug) throw new ErroRender('falta o --slug da peca')
  if (!['videov2', 'camadas'].includes(tipo)) throw new ErroRender('tipo invalido: use videov2 ou camadas')
  const bas = base ?? pastaVideo({ raiz })
  const c = caminhos(bas)
  if (!pularPronto) {
    const p = conferirPronto({ base: bas, motorKit })
    if (!p.ok) throw new ErroRender(p.motivo, 3)
  }
  const pastaPeca = join(raiz, 'producao', slug)
  const props = join(pastaPeca, 'props.json')
  if (tipo === 'videov2' && !existsSync(props)) throw new ErroRender(`nao achei ${props}. Gere as props da peca antes de renderizar.`)
  if (tipo === 'videov2' && !semDensidade) {
    const d = conferirPeca(pastaPeca)
    if (!d.ok) throw new ErroRender(`a edicao esta parada demais, e nada foi renderizado:\n- ${d.falhas.join('\n- ')}\nCorrija o edicao.json, gere as props de novo e rode o render. Trecho parado de proposito, com o aluno de acordo: --sem-densidade.`)
  }
  const musicaAbs = musica ? resolve(c.midia, ...musica.split('/')) : null
  if (musica && !existsSync(musicaAbs)) throw new ErroRender(`a musica ${musica} nao existe na midia (${c.midia}). Escolha uma do registro da biblioteca.`)

  const pub = prepararPublic({ pastaPeca, midia: c.midia, refs: refsBiblioteca(textoDaPeca(pastaPeca, tipo)) })
  if (pub.faltando.length) throw new ErroRender(`faltam na midia: ${pub.faltando.join(', ')}. Confira o nome no registro da biblioteca: o kit gera so o pop e o acende (gerar-sfx.mjs); o resto da biblioteca e do aluno (ver referencias/som.md).`)

  if (tipo === 'camadas') copiarCamadas({ pastaPeca, slug, motor: c.motor })

  const saidaMotor = join(c.motor, 'out', `${slug}.mp4`)
  const final = join(pastaPeca, 'final', `${slug}.mp4`)
  mkdirSync(dirname(saidaMotor), { recursive: true })
  mkdirSync(c.tmp, { recursive: true })
  mkdirSync(dirname(final), { recursive: true })
  rmSync(saidaMotor, { force: true })
  // No Windows o MP4 aberto num player nao sai do lugar (EPERM, EBUSY): a pessoa recebe o
  // recado do que fechar, antes dos minutos de render. Outro erro segue subindo.
  try { apagar(final, { force: true }) } catch (e) {
    if (!['EBUSY', 'EPERM', 'EACCES'].includes(e.code)) throw e
    throw new ErroRender(`o video ${final} esta aberto em outro programa (em geral o player de video). Feche o video no player e rode de novo. O render nem comecou.`)
  }

  const id = tipo === 'camadas' ? idDaComposicao(slug) : 'VideoV2'
  const cli = join(c.motor, 'node_modules', '@remotion', 'cli', 'remotion-cli.js')
  const args = [cli, 'render', 'src/index.ts', id, saidaMotor]
  if (existsSync(props)) args.push(`--props=${props}`)
  args.push(`--public-dir=${join(pastaPeca, 'public')}`, '--gl=angle')
  const inicio = agora()
  const r = executar(process.execPath, args, {
    cwd: c.motor, env: { ...process.env, TEMP: c.tmp, TMP: c.tmp }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024,
  })
  // mp4 novo nao basta: um render que cai depois de gravar arquivo parcial tambem deixa mp4 novo, so o status entrega
  if (!r || r.status !== 0 || !fresco(saidaMotor, inicio)) {
    const dica = r && (r.stderr || r.error) ? ` Detalhe: ${String(r.stderr || r.error).slice(-600)}` : ''
    throw new ErroRender(`o render falhou (status ${r ? r.status : 'sem resposta'}, mp4 novo em ${saidaMotor}: ${fresco(saidaMotor, inicio) ? 'sim' : 'nao'}), e nada foi mixado.${dica}`)
  }

  let semSom = false
  if (musica) {
    const m = rodarPython(join(motorKit, 'scripts', 'mix-final.py'), [saidaMotor, musicaAbs, final, '--musica-db', String(musicaDb), '--duck-ratio', String(duckRatio)], { base: bas, executar })
    if (m.status !== 0 || !fresco(final, inicio)) {
      // mix que cai no meio pode deixar um final pela metade, que pareceria pronto
      rmSync(final, { force: true })
      throw new ErroRender(`o mix da musica falhou. ${String(m.stderr || m.error || '').slice(-600)}`)
    }
  } else {
    try { semSom = !acertarVolume({ entrada: saidaMotor, saida: final, executar }) } catch (e) {
      rmSync(final, { force: true })   // final pela metade pareceria pronto
      throw e
    }
  }
  return { saida: final, semSom, segundos: Math.round((agora() - inicio) / 1000) }
}

// parseArgs recusa valor negativo separado por espaco (--musica-db -6); aqui ele vira --musica-db=-6
export function lerArgumentos(argv) {
  const args = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if ((a === '--musica-db' || a === '--duck-ratio') && /^-[\d.]/.test(argv[i + 1] ?? '')) args.push(`${a}=${argv[++i]}`)
    else args.push(a)
  }
  const { values: v } = parseArgs({ args, options: {
    slug: { type: 'string' }, tipo: { type: 'string' }, musica: { type: 'string' },
    'musica-db': { type: 'string', default: '-3' }, 'duck-ratio': { type: 'string', default: '2' },
    'sem-densidade': { type: 'boolean', default: false },
  } })
  return { slug: v.slug, tipo: v.tipo, musica: v.musica, musicaDb: Number(v['musica-db']), duckRatio: Number(v['duck-ratio']), semDensidade: v['sem-densidade'] }
}

// Compara os caminhos reais: chamado por junção ou link (a ponte .agents/skills), o argv vem
// com o atalho e o import.meta.url já resolvido, e a comparação crua dava falso calado.
function chamadoDireto() {
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

const ehCli = chamadoDireto()
if (ehCli) {
  try {
    const r = render(lerArgumentos(process.argv.slice(2)))
    console.log(`Pronto: ${r.saida} (${r.segundos} s de render e mix).${r.semSom ? ' O video nao tem som, entao nao havia volume pra acertar.' : ''} Agora rode o conferir-final.mjs.`)
  } catch (e) {
    console.error(e.message)
    process.exit(e.codigo ?? 1)
  }
}
