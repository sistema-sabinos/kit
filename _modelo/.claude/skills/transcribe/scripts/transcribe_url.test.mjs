// Testes do transcribe_url.py com o faster-whisper e o yt-dlp falsos (PYTHONPATH), rodando o
// Python de verdade com a saida num pipe, como a IA le. N33 e N34 da varredura da 5.19.
// Rodar: node --test transcribe_url.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// O mesmo Python do plataforma.mjs da /configurar-video, escrito aqui: a /transcribe nao depende do
// pacote de video, e import de la quebraria no projeto sem ele (5.20, chat 5)
function python(plat = process.platform) {
  if (plat === 'win32') return { cmd: 'py', base: ['-3.12'] }
  return { cmd: plat === 'darwin' ? 'python3.12' : 'python3', base: [] }
}

const SCRIPT = fileURLToPath(new URL('./transcribe_url.py', import.meta.url))
const NL = String.fromCharCode(10)

// Fala com acento e cedilha, fogo (U+1F525) e nota musical (U+266A), montada por codigo
const FALA = `promo${String.fromCharCode(0xe7, 0xe3)}o de ver${String.fromCharCode(0xe3)}o ${String.fromCodePoint(0x1f525)} ${String.fromCodePoint(0x266a)}`

// Como o faster-whisper de verdade (provado com o 1.2.1): com o filtro de fala, o trecho em que ele nao ouve
// voz fica de fora, o duration_after_vad diz quanto sobrou e o tempo dos outros segue o do video inteiro; sem
// o filtro sai tudo, ate a frase inventada em cima da musica. Sem trecho nenhum, a lingua e um chute
const WHISPER = [
  'import json, os',
  'class _Seg:',
  '    def __init__(self, start, end, text):',
  '        self.start, self.end, self.text = start, end, text',
  'class _Info:',
  '    def __init__(self, duracao, sobrou, trechos):',
  '        self.language = "pt" if trechos else "en"',
  '        self.duration, self.duration_after_vad = duracao, sobrou',
  'class WhisperModel:',
  '    def __init__(self, *a, **k):',
  '        pass',
  '    def transcribe(self, audio, **k):',
  '        if not os.path.exists(audio):',
  '            raise FileNotFoundError(audio)',
  '        with open(os.environ["FALSO_ESCUTA"], "w", encoding="utf-8") as f:',
  '            json.dump(k, f)',
  '        with open(os.environ["FALSO_FALA"], encoding="utf-8") as f:',
  '            trechos = json.load(f)',
  '        duracao = sobrou = float(max(t["fim"] for t in trechos))',
  '        if k.get("vad_filter"):',
  '            trechos = [t for t in trechos if t["voz"]]',
  '            sobrou = float(sum(t["fim"] - t["ini"] for t in trechos))',
  '        trechos = [t for t in trechos if t["texto"]]',
  '        return iter([_Seg(t["ini"], t["fim"], t["texto"]) for t in trechos]), _Info(duracao, sobrou, trechos)',
].join(NL)

// Como o yt-dlp de verdade: link de video dentro de playlist, sem noplaylist, vira a playlist
const YTDLP = [
  'import json, os',
  'class YoutubeDL:',
  '    def __init__(self, opts):',
  '        self.opts = opts',
  '    def __enter__(self):',
  '        return self',
  '    def __exit__(self, *a):',
  '        return False',
  '    def extract_info(self, url, download=True):',
  '        with open(os.environ["FALSO_REGISTRO"], "a", encoding="utf-8") as f:',
  '            f.write(json.dumps({"url": url, "noplaylist": self.opts.get("noplaylist", False)}) + chr(10))',
  '        with open(os.environ["FALSO_OPCOES"], "w", encoding="utf-8") as f:',
  '            json.dump(self.opts, f)',
  '        if "list=" in url and not self.opts.get("noplaylist"):',
  '            return {"_type": "playlist", "id": "PLfalso", "title": "playlist", "entries": []}',
  '        destino = self.opts["outtmpl"].replace("%(id)s", "vid1").replace("%(ext)s", "wav")',
  '        open(destino, "wb").close()',
  '        return {"id": "vid1", "title": "aula", "duration": 5, "extractor": "youtube", "uploader": "canal"}',
].join(NL)

// a fala e um texto so (do comeco ao fim do audio) ou a lista de trechos, cada um com "voz": o filtro ouve ou nao
function cenario(fala = FALA) {
  const trechos = typeof fala === 'string' ? [{ ini: 0, fim: 5, texto: fala, voz: true }] : fala
  const d = mkdtempSync(join(tmpdir(), 'transcribe-url-'))
  const stubs = join(d, 'stubs')
  mkdirSync(stubs)
  writeFileSync(join(stubs, 'faster_whisper.py'), WHISPER)
  writeFileSync(join(stubs, 'yt_dlp.py'), YTDLP)
  // o check_dependencies procura o ffmpeg no PATH: um arquivo vazio basta pro shutil.which
  writeFileSync(join(stubs, 'ffmpeg.exe'), '')
  writeFileSync(join(stubs, 'ffmpeg'), '')
  chmodSync(join(stubs, 'ffmpeg'), 0o755)
  writeFileSync(join(d, 'fala.json'), JSON.stringify(trechos))
  writeFileSync(join(d, 'audio.wav'), '')
  const env = { ...process.env }
  // modo UTF-8 ligado por fora esconderia o defeito do cp1252
  for (const k of ['PYTHONUTF8', 'PYTHONIOENCODING', 'PYTHONLEGACYWINDOWSSTDIO']) delete env[k]
  const chavePath = Object.keys(env).find(k => k.toUpperCase() === 'PATH') ?? 'PATH'
  env[chavePath] = `${stubs}${delimiter}${env[chavePath] ?? ''}`
  Object.assign(env, { PYTHONPATH: stubs, FALSO_FALA: join(d, 'fala.json'), FALSO_ESCUTA: join(d, 'escuta.json'), FALSO_REGISTRO: join(d, 'registro.jsonl'), FALSO_OPCOES: join(d, 'opcoes.json') })
  const p = python()
  const rodar = (alvo, ...extra) => spawnSync(p.cmd, [...p.base, SCRIPT, alvo, ...extra], { env, cwd: d, timeout: 60000 })
  // roda o script inteiro (como __main__) com o sys.version_info trocado, pra provar a recusa sem
  // ter um Python velho instalado
  const rodarFingindo = (versao, alvo) => spawnSync(p.cmd, [...p.base, '-c', FINGIR_VERSAO, SCRIPT, versao, alvo], { env, cwd: d, timeout: 60000 })
  const registro = () => readFileSync(join(d, 'registro.jsonl'), 'utf8').trim().split(NL).map(l => JSON.parse(l))
  const opcoes = () => JSON.parse(readFileSync(join(d, 'opcoes.json'), 'utf8'))
  // os parametros com que o Whisper foi chamado na ultima rodada
  const escuta = () => JSON.parse(readFileSync(join(d, 'escuta.json'), 'utf8'))
  return { d, rodar, rodarFingindo, registro, opcoes, escuta, limpar: () => rmSync(d, { recursive: true, force: true }) }
}

const FINGIR_VERSAO = 'import runpy, sys; alvo = sys.argv[1]; ' +
  'sys.version_info = tuple(int(n) for n in sys.argv[2].split(".")) + ("final", 0); ' +
  'sys.argv = [alvo] + sys.argv[3:]; runpy.run_path(alvo, run_name="__main__")'

test('fala com acento, emoji e nota musical sai inteira em UTF-8 pelo pipe, com codigo 0', () => {
  const c = cenario()
  try {
    const r = c.rodar(join(c.d, 'audio.wav'))
    assert.ifError(r.error)
    assert.ok(r.stdout.length > 0, `saida veio vazia: ${r.stderr}`)
    assert.equal(r.status, 0, r.stderr.toString('utf8'))
    assert.ok(r.stdout.includes(Buffer.from(FALA, 'utf8')), `fala nao veio em UTF-8: ${r.stdout.toString('hex')}`)
    // c3 a7 c3 a3 e a cedilha e o til em UTF-8; f0 9f 94 a5 o fogo; e2 99 aa a nota
    for (const hex of ['c3a7c3a3', 'f09f94a5', 'e299aa']) assert.ok(r.stdout.toString('hex').includes(hex), `faltou ${hex}`)
  } finally { c.limpar() }
})

// fala so em ASCII: este teste prova a playlist, nao o UTF-8
test('link de video dentro de playlist (&list=) pede um video so e transcreve ele', () => {
  const c = cenario('aula um')
  try {
    const r = c.rodar('https://www.youtube.com/watch?v=vid1&list=PLfalso')
    assert.ifError(r.error)
    assert.ok(r.stdout.length > 0, `saida veio vazia: ${r.stderr}`)
    assert.equal(r.status, 0, r.stderr.toString('utf8'))
    assert.deepEqual(c.registro(), [{ url: 'https://www.youtube.com/watch?v=vid1&list=PLfalso', noplaylist: true }])
    assert.match(r.stdout.toString('utf8'), /^aula um$/m)
  } finally { c.limpar() }
})

test('todo yt-dlp de uma aula ou video so, na /transcribe e na /aprender-curso, leva --no-playlist', () => {
  const linhas = ['../SKILL.md', '../../aprender-curso/SKILL.md'].flatMap(rel =>
    readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8').split(/\r?\n/).filter(l => l.includes('yt-dlp --')).map(l => `${rel}: ${l}`))
  // 5 desde a 5.106: a data, a legenda, a legenda da /transcribe, a lingua do video e o titulo do link solto
  assert.equal(linhas.length, 5, `canario: comandos yt-dlp achados ${linhas.length}`)
  for (const l of linhas) assert.ok(l.includes('--no-playlist'), `sem --no-playlist: ${l}`)
})

// 5.101 (K1): o YouTube pede motor de JavaScript; sem ele o yt-dlp perde formato ou nao baixa
test('o download liga o Deno e o Node como motor de JavaScript (js_runtimes) que o YouTube pede', () => {
  const c = cenario('aula um')
  try {
    const r = c.rodar('https://www.youtube.com/watch?v=vid1')
    assert.ifError(r.error)
    assert.ok(r.stdout.length > 0, `saida veio vazia: ${r.stderr}`)
    assert.equal(r.status, 0, r.stderr.toString('utf8'))
    const o = c.opcoes()
    assert.equal(o.noplaylist, true, 'canario: o dicionario lido e o das opcoes do download')
    assert.deepEqual(o.js_runtimes, { deno: {}, node: {} })
  } finally { c.limpar() }
})

// 5.101 (K1): o yt-dlp pede o 3.11 desde a 2026.10.26
test('Python abaixo do 3.11 para antes de baixar, com o recado pra IA instalar; o 3.11 segue', () => {
  const c = cenario('aula um')
  try {
    const velho = c.rodarFingindo('3.10.12', 'https://www.youtube.com/watch?v=vid1')
    assert.ifError(velho.error)
    const erro = velho.stderr.toString('utf8')
    assert.ok(erro.length > 0, 'a recusa veio sem mensagem')
    assert.equal(velho.status, 1, erro)
    assert.match(erro, /Python 3\.10 e velho demais: o yt-dlp de hoje pede o Python 3\.11 ou mais novo/)
    assert.ok(erro.includes('Quem le esta mensagem e a IA: diga ao usuario em uma frase o que falta, peca o sim e instale voce mesma'), erro)
    assert.ok(erro.includes('Passo 1 da SKILL.md da /transcribe'), erro)
    assert.equal(velho.stdout.length, 0, 'a recusa escreveu na saida da transcricao')
    assert.equal(existsSync(join(c.d, 'registro.jsonl')), false, 'baixou mesmo recusando a versao')

    const novo = c.rodarFingindo('3.11.0', 'https://www.youtube.com/watch?v=vid1')
    assert.ifError(novo.error)
    assert.ok(novo.stdout.length > 0, `canario: o fingimento roda o script inteiro: ${novo.stderr}`)
    assert.equal(novo.status, 0, novo.stderr.toString('utf8'))
    assert.match(novo.stdout.toString('utf8'), /^aula um$/m)
  } finally { c.limpar() }
})

test('sem o yt-dlp, o recado manda instalar o "yt-dlp[default]"', () => {
  const c = cenario('aula um')
  try {
    // o yt-dlp de verdade pode estar instalado: o falso que falha no import esconde ele
    writeFileSync(join(c.d, 'stubs', 'yt_dlp.py'), 'raise ImportError("sem yt-dlp")')
    const r = c.rodar('https://www.youtube.com/watch?v=vid1')
    assert.ifError(r.error)
    const erro = r.stderr.toString('utf8')
    assert.ok(erro.length > 0, 'o recado veio vazio')
    assert.equal(r.status, 1, erro)
    assert.ok(erro.includes('Missing dependencies: yt-dlp'), erro)
    assert.ok(erro.includes('pip3 install "yt-dlp[default]"'), erro)
  } finally { c.limpar() }
})

test('a SKILL pede o Python 3.11, instala o "yt-dlp[default]" e a legenda liga o Node, com a volta pro yt-dlp antigo', () => {
  const s = readFileSync(fileURLToPath(new URL('../SKILL.md', import.meta.url)), 'utf8')
  const linhas = s.split(/\r?\n/)
  // Windows e Mac: as duas do Passo 2, as duas de atualizar quando so falta o yt-dlp-ejs e as duas do erro
  // de dependencia
  const instalar = linhas.filter(l => /pip3? install/.test(l) && l.includes('yt-dlp'))
  assert.equal(instalar.length, 6, `canario: linhas de instalar o yt-dlp achadas ${instalar.length}`)
  for (const l of instalar) assert.ok(l.includes('"yt-dlp[default]"'), `sem o [default]: ${l}`)
  assert.equal(instalar.filter(l => l.includes('install -U "yt-dlp[default]"')).length, 2, 'falta atualizar o "yt-dlp[default]" nos dois jeitos')
  // 5.101 (Codex comum): yt-dlp antigo sem o [default] passava na conferencia sem o yt-dlp-ejs
  const ejs = linhas.filter(l => /pip3? show yt-dlp-ejs/.test(l))
  assert.deepEqual(ejs.map(l => l.startsWith('python -m pip show') ? 'windows' : 'mac'), ['windows', 'mac'], `conferencia do yt-dlp-ejs: ${ejs.join(' | ')}`)
  for (const l of ejs) assert.ok(l.includes('echo "OK: yt-dlp-ejs" || echo "MISSING: yt-dlp-ejs"'), l)
  assert.ok(linhas.some(l => /^ {2}yt-dlp-ejs: +\[OK\/FALTANDO\]$/.test(l)), 'o resumo da instalacao nao mostra o yt-dlp-ejs')
  const semAcento = s.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ')
  assert.ok(semAcento.includes('so o `yt-dlp-ejs` falta (yt-dlp instalado antes sem o `[default]`), instalar ou atualizar o `"yt-dlp[default]"`'), 'falta o caminho de quando so o yt-dlp-ejs falta')
  const legenda = linhas.filter(l => l.includes('yt-dlp --') && l.includes('--write-subs'))
  assert.equal(legenda.length, 1, `canario: comandos da legenda achados ${legenda.length}`)
  assert.ok(legenda[0].includes('--js-runtimes node'), legenda[0])
  const junto = s.replace(/\s+/g, ' ')
  assert.ok(junto.includes('Precisa do Python 3.11 ou mais novo'), 'a SKILL nao pede o Python 3.11')
  assert.ok(junto.includes('rodar o mesmo comando sem o `--js-runtimes node`'), 'falta a volta pro yt-dlp que nao conhece a opcao')
})

// 5.118: o filtro de fala do transcritor em lote entra aqui. Sem ele, 5 segundos de silencio levaram perto de
// 7 minutos (ata de 2026-12-15) e a musica voltava como frase que ninguem disse
const INVENTADA = 'Thanks for watching!'
const linhas = saida => saida.toString('utf8').split(/\r?\n/).filter(Boolean)

test('o filtro de fala tira o silencio e a musica, e o minuto de cada trecho continua o do video inteiro', () => {
  const c = cenario([
    { ini: 0, fim: 10, texto: INVENTADA, voz: false },
    { ini: 10, fim: 18, texto: 'primeira parte', voz: true },
    { ini: 18, fim: 58, texto: INVENTADA, voz: false },
    { ini: 58, fim: 66, texto: 'segunda parte', voz: true },
    { ini: 66, fim: 76, texto: INVENTADA, voz: false },
  ])
  try {
    const r = c.rodar(join(c.d, 'audio.wav'), '--timestamps')
    assert.ifError(r.error)
    const erro = r.stderr.toString('utf8')
    assert.equal(r.status, 0, erro)
    assert.deepEqual(c.escuta(), { beam_size: 5, vad_filter: true })
    // e o minuto que a /aprender-curso cita: contado so na fala que sobrou, seria 0:00 e 0:08
    assert.deepEqual(linhas(r.stdout), ['--- arquivo local | audio.wav | Unknown | 1:16 ---', '[0:10] primeira parte', '[0:58] segunda parte'])
    assert.match(erro, /Transcription complete \| 2 segments \| Language: pt ---/)
    assert.match(erro, /Filtro de fala: 1:00 de 1:16 ficou de fora/)
  } finally { c.limpar() }
})

test('fala do comeco ao fim, com menos de um segundo de sobra, sai sem o recado do filtro', () => {
  const c = cenario([{ ini: 0, fim: 4.5, texto: 'aula um', voz: true }, { ini: 4.5, fim: 5, texto: '', voz: false }])
  try {
    const r = c.rodar(join(c.d, 'audio.wav'))
    assert.ifError(r.error)
    const erro = r.stderr.toString('utf8')
    assert.match(erro, /Transcription complete \| 1 segments \| Language: pt ---/, 'canario: a transcricao foi ate o fim')
    assert.doesNotMatch(erro, /Filtro de fala/)
  } finally { c.limpar() }
})

test('video sem fala nenhuma sai "(sem fala)" no lugar de vazio, com codigo 0 e sem lingua chutada', () => {
  const c = cenario([{ ini: 0, fim: 20, texto: INVENTADA, voz: false }])
  try {
    for (const extra of [[], ['--timestamps']]) {
      const r = c.rodar(join(c.d, 'audio.wav'), ...extra)
      assert.ifError(r.error)
      const erro = r.stderr.toString('utf8')
      assert.equal(r.status, 0, erro)
      assert.deepEqual(linhas(r.stdout), ['--- arquivo local | audio.wav | Unknown | 0:20 ---', '(sem fala)'])
      assert.match(erro, /Transcription complete \| 0 segments ---/)
      assert.match(erro, /Filtro de fala: 0:20 de 0:20 ficou de fora/)
    }
  } finally { c.limpar() }
})

// o filtro toma voz muito baixa por silencio (provado com o 1.2.1: a mesma frase 60 dB abaixo some com ele e
// sai certa sem ele), e antes da 5.118 ela saia
test('voz baixa demais pro filtro: o recado manda o --sem-filtro, e com ele a fala sai', () => {
  const c = cenario([{ ini: 0, fim: 9, texto: 'aula um', voz: false }])
  try {
    const com = c.rodar(join(c.d, 'audio.wav'))
    assert.ifError(com.error)
    assert.deepEqual(linhas(com.stdout).slice(1), ['(sem fala)'], 'canario: com o filtro a voz baixa some')
    assert.match(com.stderr.toString('utf8'), /ou voz baixa demais\)\.\s+Se o usuario disser que falta fala, rode de novo com --sem-filtro: .+ pode inventar frase onde ninguem fala/)

    const sem = c.rodar(join(c.d, 'audio.wav'), '--sem-filtro')
    assert.ifError(sem.error)
    const erro = sem.stderr.toString('utf8')
    assert.equal(sem.status, 0, erro)
    assert.equal(c.escuta().vad_filter, false)
    assert.deepEqual(linhas(sem.stdout).slice(1), ['aula um'])
    assert.doesNotMatch(erro, /Filtro de fala/)
    // a SKILL ensina a saida que o script manda usar, e o que dizer quando nao tem fala
    const skill = readFileSync(new URL('../SKILL.md', import.meta.url), 'utf8')
    assert.match(skill, /Saiu `\(sem fala\)`: contar[^\n]*Se a pessoa disser que falta fala, rodar de novo com `--sem-filtro`/)
    assert.match(skill, /^- `--sem-filtro`: /m)
  } finally { c.limpar() }
})
