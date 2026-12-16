// Teste do transcrever_zip.py (5.101, Bloco D) com o faster-whisper falso (PYTHONPATH), no molde do
// pauta/scripts/transcrever.test.mjs. E o lado da /transcribe do contrato com a /atendimento: o JSON que
// sai daqui (campos e estados) e o que o whatsapp.mjs le. O falso anota cada carga de modelo e cada
// transcricao, com os parametros, e adianta um relogio de mentira pela duracao do audio.
// Rodar: node --test transcrever_zip.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

// O mesmo Python dos outros testes da /transcribe: a skill nao depende do pacote de video
function python(plat = process.platform) {
  if (plat === 'win32') return { cmd: 'py', base: ['-3.12'] }
  return { cmd: plat === 'darwin' ? 'python3.12' : 'python3', base: [] }
}

const SCRIPT = fileURLToPath(new URL('./transcrever_zip.py', import.meta.url))
const NL = String.fromCharCode(10)
// o contrato com a /atendimento (whatsapp.mjs): campos de cada item e de cima, e os estados possiveis
const CAMPOS_ITEM = ['duracao', 'estado', 'nome', 'segundos', 'sha256', 'texto']
const CAMPOS_TOPO = ['itens', 'modelo', 'segundos']
const ESTADOS = ['ausente', 'cache', 'faltou', 'longo', 'transcrito']

const WHISPER = [
  'import json, os, time',
  '_real = time.monotonic',
  '_extra = [0.0]',
  'time.monotonic = lambda: _real() + _extra[0]',
  'def _anota(evento):',
  '    with open(os.environ["FALSO_REGISTRO"], "a", encoding="utf-8") as f:',
  '        f.write(json.dumps(evento) + chr(10))',
  'class _Seg:',
  '    def __init__(self, text):',
  '        self.text = text',
  'class _Info:',
  '    def __init__(self, d):',
  '        self.language = "pt"',
  '        self.duration = d',
  '        self.duration_after_vad = d',
  'class WhisperModel:',
  '    def __init__(self, modelo, **k):',
  '        if os.environ.get("FALSO_SEM_MEMORIA"):',
  '            raise RuntimeError("mkl_malloc: failed to allocate memory")',
  '        _anota({"carga": modelo})',
  '    def transcribe(self, audio, **k):',
  '        dado = json.loads(audio.read().decode("utf-8"))',
  '        _anota({"fala": dado["fala"], "k": k, "tipo": type(audio).__name__})',
  '        def segs():',
  '            _extra[0] += dado["dur"]',
  '            for p in dado["fala"].split("|"):',
  '                yield _Seg(" " + p + " ")',
  '        return segs(), _Info(dado["dur"])',
].join(NL)

const audio = (fala, dur) => JSON.stringify({ fala, dur })

function cenario() {
  const d = mkdtempSync(join(tmpdir(), 'transcrever-zip-'))
  const stubs = join(d, 'stubs')
  mkdirSync(stubs)
  writeFileSync(join(stubs, 'faster_whisper.py'), WHISPER)
  return { d, stubs, registro: join(d, 'registro.jsonl'), cache: join(d, 'cache') }
}

// zip montado pelo zipfile do Python, com o conteudo de cada audio vindo pela entrada
function montarZip(destino, arquivos) {
  const p = python()
  const codigo = ['import json, sys, zipfile', 'z = zipfile.ZipFile(sys.argv[1], "w")',
    'for nome, texto in json.loads(sys.stdin.buffer.read().decode("utf-8")).items():',
    '    z.writestr(nome, texto.encode("utf-8"))', 'z.close()'].join(NL)
  const r = spawnSync(p.cmd, [...p.base, '-c', codigo, destino], { input: JSON.stringify(arquivos), encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
}

function rodar(c, alvo, nomes, extra = [], env = {}) {
  const p = python()
  const r = spawnSync(p.cmd, [...p.base, SCRIPT, alvo, '--cache', c.cache, ...extra], {
    input: nomes.join(NL), encoding: 'utf8', timeout: 60000,
    env: { ...process.env, PYTHONPATH: c.stubs, FALSO_REGISTRO: c.registro, ...env },
  })
  assert.ifError(r.error)
  return { ...r, json: r.status === 0 ? JSON.parse(r.stdout) : null }
}

const eventos = c => (existsSync(c.registro) ? readFileSync(c.registro, 'utf8').split(NL).filter(Boolean).map(l => JSON.parse(l)) : [])

test('contrato: le o zip no lugar, carrega o modelo uma vez, VAD e portugues, e o ausente aparece', () => {
  const c = cenario()
  try {
    const zip = join(c.d, 'conversa.zip')
    montarZip(zip, { 'PTT-1.opus': audio('quero dois bolos', 12), 'pasta/PTT-2.opus': audio('pra sabado|as dez', 8) })
    const antes = readFileSync(zip)
    const r = rodar(c, zip, ['PTT-1.opus', 'pasta/PTT-2.opus', 'PTT-3.opus'])
    assert.equal(r.status, 0, r.stderr)
    assert.ok(r.stdout.length > 0, 'saida veio vazia')
    assert.deepEqual(Object.keys(r.json).sort(), CAMPOS_TOPO)
    for (const i of r.json.itens) {
      assert.deepEqual(Object.keys(i).sort(), CAMPOS_ITEM)
      assert.ok(ESTADOS.includes(i.estado), i.estado)
    }
    assert.equal(r.json.modelo, 'medium')
    assert.deepEqual(r.json.itens.map(i => [i.nome, i.estado, i.texto, i.duracao]), [
      ['PTT-1.opus', 'transcrito', 'quero dois bolos', 12],
      ['pasta/PTT-2.opus', 'transcrito', 'pra sabado as dez', 8],
      ['PTT-3.opus', 'ausente', null, null],
    ])
    assert.equal(r.json.itens[0].sha256, createHash('sha256').update(audio('quero dois bolos', 12)).digest('hex'))
    const ev = eventos(c)
    assert.deepEqual(ev.filter(e => e.carga).map(e => e.carga), ['medium'], 'o modelo carrega uma vez so')
    const falas = ev.filter(e => e.fala)
    assert.equal(falas.length, 2)
    for (const e of falas) {
      assert.equal(e.k.vad_filter, true, 'o filtro de silencio (VAD) ligado')
      assert.equal(e.k.language, 'pt', 'a lingua fixa em portugues')
      assert.equal(e.tipo, 'BytesIO', 'o audio vai da memoria, sem caminho no disco')
    }
    // nada extraido: no disco so o zip (intacto), o registro, os stubs e o cache em .json
    assert.deepEqual(readFileSync(zip), antes, 'o zip ficou intacto')
    const soltos = readdirSync(c.d, { recursive: true }).map(String).filter(n => /\.opus$/i.test(n))
    assert.deepEqual(soltos, [], 'nenhum audio extraido pro disco')
    assert.deepEqual(readdirSync(c.cache).sort(), [`${r.json.itens[0].sha256}.json`, `${r.json.itens[1].sha256}.json`].sort())
  } finally { rmSync(c.d, { recursive: true, force: true }) }
})

test('cache pelo sha256: a segunda rodada nao carrega o modelo nem transcreve, e devolve o mesmo texto', () => {
  const c = cenario()
  try {
    const zip = join(c.d, 'conversa.zip')
    montarZip(zip, { 'a.opus': audio('um', 5), 'b.opus': audio('dois', 6) })
    const primeira = rodar(c, zip, ['a.opus', 'b.opus'])
    assert.equal(primeira.status, 0, primeira.stderr)
    const n = eventos(c).length
    assert.ok(n > 0, 'canario: a primeira rodada chamou o falso')
    const segunda = rodar(c, zip, ['a.opus', 'b.opus'])
    assert.equal(segunda.status, 0, segunda.stderr)
    assert.equal(eventos(c).length, n, 'a segunda rodada nao chamou o transcritor nem carregou o modelo')
    assert.deepEqual(segunda.json.itens.map(i => [i.estado, i.texto, i.duracao, i.segundos]), [['cache', 'um', 5, 0], ['cache', 'dois', 6, 0]])
  } finally { rmSync(c.d, { recursive: true, force: true }) }
})

test('orcamento: para antes do teto, marca faltou e longo, diz "faltam N, rode de novo"; a rodada seguinte termina', () => {
  const c = cenario()
  try {
    const zip = join(c.d, 'conversa.zip')
    // estimativa de cada audio: 10 s mais 2 por segundo de fala; o relogio falso anda 1 por segundo
    montarZip(zip, { 'a.opus': audio('a', 20), 'b.opus': audio('b', 20), 'c.opus': audio('c', 60), 'd.opus': audio('d', 20), 'e.opus': audio('e', 20) })
    const r = rodar(c, zip, ['a.opus', 'b.opus', 'c.opus', 'd.opus', 'e.opus'], ['--orcamento', '100'])
    assert.equal(r.status, 0, r.stderr)
    assert.deepEqual(r.json.itens.map(i => i.estado), ['transcrito', 'transcrito', 'longo', 'transcrito', 'faltou'])
    assert.match(r.stderr, /faltam 2, rode de novo/)
    const de = rodar(c, zip, ['a.opus', 'b.opus', 'c.opus', 'd.opus', 'e.opus'], ['--orcamento', '400'])
    assert.deepEqual(de.json.itens.map(i => i.estado), ['cache', 'cache', 'transcrito', 'cache', 'transcrito'])
    assert.doesNotMatch(de.stderr, /faltam/)
  } finally { rmSync(c.d, { recursive: true, force: true }) }
})

test('sem nenhum audio pra transcrever, o modelo nem carrega', () => {
  const c = cenario()
  try {
    const zip = join(c.d, 'conversa.zip')
    montarZip(zip, { '_chat.txt': 'oi' })
    const r = rodar(c, zip, [])
    assert.equal(r.status, 0, r.stderr)
    assert.deepEqual(r.json.itens, [])
    assert.deepEqual(eventos(c), [], 'zero carga e zero transcricao')
  } finally { rmSync(c.d, { recursive: true, force: true }) }
})

test('pasta ja descompactada: le o arquivo dela; nome que sai da pasta conta como ausente', () => {
  const c = cenario()
  try {
    const pasta = join(c.d, 'conversa')
    mkdirSync(pasta)
    writeFileSync(join(pasta, 'PTT-1.opus'), audio('oi', 3))
    writeFileSync(join(c.d, 'fora.opus'), audio('fora', 3))
    const r = rodar(c, pasta, ['PTT-1.opus', '../fora.opus'])
    assert.equal(r.status, 0, r.stderr)
    assert.deepEqual(r.json.itens.map(i => [i.estado, i.texto]), [['transcrito', 'oi'], ['ausente', null]])
  } finally { rmSync(c.d, { recursive: true, force: true }) }
})

test('falta de memoria sai 3 com o recado do --modelo small', () => {
  const c = cenario()
  try {
    const zip = join(c.d, 'conversa.zip')
    montarZip(zip, { 'a.opus': audio('a', 5) })
    const r = rodar(c, zip, ['a.opus'], [], { FALSO_SEM_MEMORIA: '1' })
    assert.equal(r.status, 3, r.stderr)
    assert.match(r.stderr, /--modelo small/)
  } finally { rmSync(c.d, { recursive: true, force: true }) }
})

test('sem o faster-whisper: sai 2 e manda instalar so ele, sem yt-dlp, ffmpeg nem Python 3.11', () => {
  const c = cenario()
  try {
    writeFileSync(join(c.stubs, 'faster_whisper.py'), 'raise ImportError("sem")')
    const zip = join(c.d, 'conversa.zip')
    montarZip(zip, { 'a.opus': audio('a', 5) })
    const r = rodar(c, zip, ['a.opus'])
    assert.equal(r.status, 2, r.stderr)
    assert.match(r.stderr, /pip install faster-whisper/)
    assert.doesNotMatch(r.stderr, /yt-dlp|ffmpeg|3\.11/)
    // o script usa so a biblioteca padrao e o faster-whisper, e o teto fica abaixo dos 600 s da ferramenta de terminal
    const fonte = readFileSync(SCRIPT, 'utf8')
    const importados = [...fonte.matchAll(/^\s*(?:from (\S+) import .+|import (.+))$/gm)].flatMap(m => (m[1] || m[2]).split(',').map(s => s.trim()))
    assert.deepEqual([...new Set(importados)].sort(), ['faster_whisper', 'hashlib', 'io', 'json', 'os', 'sys', 'time', 'zipfile'])
    assert.ok(Number(/^ORCAMENTO = ([\d.]+)$/m.exec(fonte)[1]) < 600)
    assert.ok(statSync(SCRIPT).size > 0)
  } finally { rmSync(c.d, { recursive: true, force: true }) }
})
