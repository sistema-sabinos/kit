// Rodada 5.103 (D10): a palavra combinada "corta, corta" no blocos.py. A pessoa erra, diz "corta, corta" e repete a
// frase; o blocos.py marca os blocos da palavra dupla, mesmo quando a pausa entre os dois "corta" passa do gap de
// 0,45 s e separa os dois em blocos vizinhos (ate 2 s entre eles). Sem whisper: a transcricao vem montada (a funcao
// marcar_corta tirada do blocos.py pelo ast) ou de um whisper de mentira que devolve um texto por trecho.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, readFileSync, mkdirSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rodarPython } from '../../../configurar-video/scripts/lib/plataforma.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
const BLOCOS = join(AQUI, 'blocos.py')
const ENV = { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONDONTWRITEBYTECODE: '1' }
const texto = (r) => String(r.stdout || '') + String(r.stderr || '')

async function comTemp(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'blocos-corta-'))
  try { await fn(dir) } finally { rmSync(dir, { recursive: true, force: true }) }
}

// roda a marcar_corta do blocos.py com os blocos dados (lista de [ini, fim, texto]) e devolve as marcas
function marcas(d, blocos) {
  const harness = join(d, 'harness.py')
  writeFileSync(harness, [
    'import ast, json, sys',
    'src = open(sys.argv[1], encoding="utf-8").read()',
    'fn = [n for n in ast.parse(src).body if isinstance(n, ast.FunctionDef) and n.name == "marcar_corta"]',
    'assert len(fn) == 1, "sem a funcao marcar_corta"',
    'ns = {}',
    'exec(compile(ast.Module(fn, []), "trecho", "exec"), ns)',
    'blocos = json.loads(open(sys.argv[2], encoding="utf-8").read())',
    'print(json.dumps(ns["marcar_corta"]([tuple(b) for b in blocos])))',
  ].join('\n') + '\n')
  const entrada = join(d, 'blocos.json')
  writeFileSync(entrada, JSON.stringify(blocos), 'utf8')
  const r = rodarPython(harness, [BLOCOS, entrada], { env: ENV })
  assert.equal(r.status, 0, texto(r))
  assert.ok(String(r.stdout || '').trim().length > 0, 'a funcao nao devolveu nada')
  return JSON.parse(String(r.stdout).trim())
}

test('5.103 D10: no mesmo bloco, "corta, corta" marca; "corta" sozinho e fala sem a palavra nao marcam', () => comTemp((d) => {
  assert.deepEqual(marcas(d, [[0, 2, 'o preco e dez reais corta, corta'], [3, 5, 'o preco e doze reais']]), ['corta, corta', ''])
  // caixa e acento do whisper nao atrapalham
  assert.deepEqual(marcas(d, [[0, 2, 'Córta. CORTA!']]), ['corta, corta'])
  // "corta" sozinho, no meio da fala, nao marca
  assert.deepEqual(marcas(d, [[0, 2, 'essa faca corta tudo'], [3, 5, 'e corta o tomate fino']]), ['', ''])
  assert.deepEqual(marcas(d, [[0, 1, 'corta']]), [''])
  // nenhum
  assert.deepEqual(marcas(d, [[0, 2, 'bom dia'], [3, 4, 'hoje tem produto novo']]), ['', ''])
  assert.deepEqual(marcas(d, []), [])
}))

test('5.103 D10: blocos vizinhos, "corta" no fim de um e no comeco do seguinte com 0,6 s marca os dois; com 3 s nao', () => comTemp((d) => {
  // pausa de 0,6 s entre os dois "corta": passa do gap de 0,45 s e o envelope separa em dois blocos
  assert.deepEqual(marcas(d, [[0, 2, 'o preco e dez corta'], [2.6, 3.0, 'corta'], [4, 6, 'o preco e doze']]),
    ['corta, corta (com o 2)', 'corta, corta (com o 1)', ''])
  // exatamente 2 s ainda vale
  assert.deepEqual(marcas(d, [[0, 2, 'errei corta'], [4, 4.5, 'corta']]), ['corta, corta (com o 2)', 'corta, corta (com o 1)'])
  // 3 s entre os dois: e fala normal, nao marca
  assert.deepEqual(marcas(d, [[0, 2, 'o preco e dez corta'], [5, 5.4, 'corta']]), ['', ''])
  // "corta" no fim de um bloco e outra palavra no comeco do seguinte nao marca
  assert.deepEqual(marcas(d, [[0, 2, 'a faca corta'], [2.5, 4, 'bem fino']]), ['', ''])
}))

test('5.103 D10: blocos.py grava a coluna marca na tabela, com o whisper de mentira e os dois "corta" em blocos vizinhos', () => comTemp((d) => {
  // whisper de mentira: o trecho 1 termina em "corta", o 2 comeca em "corta"
  const wdir = join(d, 'whisper')
  mkdirSync(wdir)
  writeFileSync(join(wdir, 'ggml-falso.bin'), '')
  if (process.platform === 'win32') {
    writeFileSync(join(wdir, 'eco.cmd'), ['@echo off', 'echo %* | findstr /C:"seg1.wav" >nul', 'if errorlevel 1 (echo corta e o preco certo) else (echo o preco errado corta)', ''].join(String.fromCharCode(13, 10)))
  } else {
    writeFileSync(join(wdir, 'eco'), ['#!/bin/sh', 'case "$*" in *seg1.wav*) echo "o preco errado corta";; *) echo "corta e o preco certo";; esac', ''].join('\n'))
    chmodSync(join(wdir, 'eco'), 0o755)
  }
  // dois trechos de 1 s com 1 s de silencio no meio: o envelope acha 2 blocos, a 1 s um do outro
  const bruto = join(d, 'bruto.wav'), sai = join(d, 'blocos.md')
  const ff = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=f=440:d=1:sample_rate=16000', '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono:d=1', '-f', 'lavfi', '-i', 'sine=f=440:d=1:sample_rate=16000', '-filter_complex', '[0][1][2]concat=n=3:v=0:a=1', '-ac', '1', bruto], { encoding: 'utf8' })
  assert.equal(ff.status, 0, 'ffmpeg falhou: ' + ff.stderr)
  const r = rodarPython(BLOCOS, [bruto, sai, '--modelo', 'falso', '--whisper-bin', 'eco'], { env: { ...ENV, WHISPER_DIR: wdir } })
  assert.equal(r.status, 0, texto(r))
  const tabela = readFileSync(sai, 'utf8').split(/\r?\n/)
  assert.equal(tabela[0], '| n | inicio (s) | fim (s) | dur (s) | whisper | marca |')
  const linhas = tabela.filter((l) => /^[|] [0-9]+ [|]/.test(l))
  assert.equal(linhas.length, 2, 'canario: o envelope achou os 2 trechos')
  const cols = linhas.map((l) => l.split('|').map((c) => c.trim()))
  assert.deepEqual(cols.map((c) => c[5]), ['o preco errado corta', 'corta e o preco certo'], 'canario: o whisper de mentira respondeu por trecho')
  assert.deepEqual(cols.map((c) => c[6]), ['corta, corta (com o 2)', 'corta, corta (com o 1)'])
}))

// Codex comum do bloco B: o segundo "corta", dito sozinho entre pausas, dura menos que o minimo de 0,5 s e sumia
// no filtro antes da transcricao. O curto perto de um trecho vai pro whisper; sem "corta" no texto, sai da tabela
test('5.103 D10: "corta" curto e isolado depois da pausa marca; curto sem "corta" sai da tabela', () => comTemp((d) => {
  const wdir = join(d, 'whisper')
  mkdirSync(wdir)
  writeFileSync(join(wdir, 'ggml-falso.bin'), '')
  if (process.platform === 'win32') {
    writeFileSync(join(wdir, 'eco.cmd'), ['@echo off', 'echo %* | findstr /C:"seg1.wav" >nul', 'if not errorlevel 1 (echo o preco errado corta& exit /b 0)',
      'echo %* | findstr /C:"curto1.wav" >nul', 'if not errorlevel 1 (echo corta& exit /b 0)',
      'echo %* | findstr /C:"curto" >nul', 'if not errorlevel 1 (echo cortar& exit /b 0)', 'echo o preco certo', ''].join(String.fromCharCode(13, 10)))
  } else {
    writeFileSync(join(wdir, 'eco'), ['#!/bin/sh', 'case "$*" in *seg1.wav*) echo "o preco errado corta";; *curto1.wav*) echo "corta";; *curto*) echo "cortar";; *) echo "o preco certo";; esac', ''].join('\n'))
    chmodSync(join(wdir, 'eco'), 0o755)
  }
  // 1 s de fala, 0,6 s de pausa, 0,35 s ("corta"), 1 s de pausa, 1 s de fala, 0,6 s de pausa, 0,3 s ("cortar", que
  // nao e a palavra combinada: a revisao final trocou o "hum" por ele, pra provar que o fluxo usa o ouviu_corta)
  const bruto = join(d, 'bruto.wav'), sai = join(d, 'blocos.md')
  const tom = s => ['-f', 'lavfi', '-i', `sine=f=440:d=${s}:sample_rate=16000`]
  const mudo = s => ['-f', 'lavfi', '-i', `anullsrc=r=16000:cl=mono:d=${s}`]
  const ff = spawnSync('ffmpeg', ['-y', '-v', 'error', ...tom(1), ...mudo(0.6), ...tom(0.35), ...mudo(1), ...tom(1), ...mudo(0.6), ...tom(0.3),
    '-filter_complex', '[0][1][2][3][4][5][6]concat=n=7:v=0:a=1', '-ac', '1', bruto], { encoding: 'utf8' })
  assert.equal(ff.status, 0, 'ffmpeg falhou: ' + ff.stderr)
  const r = rodarPython(BLOCOS, [bruto, sai, '--modelo', 'falso', '--whisper-bin', 'eco'], { env: { ...ENV, WHISPER_DIR: wdir } })
  assert.equal(r.status, 0, texto(r))
  const linhas = readFileSync(sai, 'utf8').split(/\r?\n/).filter((l) => /^[|] [0-9]+ [|]/.test(l))
  const cols = linhas.map((l) => l.split('|').map((c) => c.trim()))
  assert.deepEqual(cols.map((c) => c[5]), ['o preco errado corta', 'corta', 'o preco certo'], 'o curto com "corta" entra na ordem, o "cortar" sai')
  assert.deepEqual(cols.map((c) => c[6]), ['corta, corta (com o 2)', 'corta, corta (com o 1)', ''])
}))

// roda uma funcao do blocos.py (tirada pelo ast, como a marcar_corta) com os argumentos dados em JSON
function chamar(d, nome, args) {
  const harness = join(d, 'harness-' + nome + '.py')
  writeFileSync(harness, [
    'import ast, json, sys',
    'src = open(sys.argv[1], encoding="utf-8").read()',
    'fn = [n for n in ast.parse(src).body if isinstance(n, ast.FunctionDef) and n.name == sys.argv[3]]',
    'assert len(fn) == 1, "sem a funcao " + sys.argv[3]',
    'ns = {}',
    'exec(compile(ast.Module(fn, []), "trecho", "exec"), ns)',
    'print(json.dumps(ns[sys.argv[3]](*json.loads(open(sys.argv[2], encoding="utf-8").read()))))',
  ].join('\n') + '\n')
  const entrada = join(d, nome + '.json')
  writeFileSync(entrada, JSON.stringify(args), 'utf8')
  const r = rodarPython(harness, [BLOCOS, entrada, nome], { env: ENV })
  assert.equal(r.status, 0, texto(r))
  assert.ok(String(r.stdout || '').trim().length > 0, 'a funcao nao devolveu nada')
  return JSON.parse(String(r.stdout).trim())
}

// Revisao final (Codex e Antigravity): o segundo "corta" curto comeca 2,5 s depois do trecho longo, mas 0,65 s depois
// do primeiro curto, e ficava fora do whisper; e o "corta" curto colado no comeco da repeticao, longe do erro, tambem
test('5.103 D10: "corta" curto em corrente ou antes da repeticao vai pro whisper; curto longe de tudo fica fora', () => comTemp((d) => {
  const cand = (trechos, curtos) => chamar(d, 'candidatos_corta', [trechos, curtos])
  // canario: o curto logo depois do trecho ja entrava antes do conserto
  assert.deepEqual(cand([[0, 1], [10, 11]], [[2.5, 2.85]]), [[2.5, 2.85]])
  // corrente: o segundo curto a 0,65 s do primeiro; o de 7 s fica a mais de 2 s de tudo
  assert.deepEqual(cand([[0, 1], [10, 11]], [[3.5, 3.85], [2.5, 2.85], [7, 7.3]]), [[2.5, 2.85], [3.5, 3.85]])
  // antes da repeticao: pausa de 3 s depois do erro, "corta" curto e 1,45 s depois a repeticao
  assert.deepEqual(cand([[0, 1], [6, 7]], [[4.2, 4.55]]), [[4.2, 4.55]])
  // corrente pra tras: o segundo curto perto da repeticao puxa o primeiro
  assert.deepEqual(cand([[0, 1], [8, 9]], [[4.5, 4.85], [6, 6.35]]), [[4.5, 4.85], [6, 6.35]])
  // sem curto perto de trecho nenhum, a corrente nao comeca
  assert.deepEqual(cand([[0, 1]], [[3.5, 3.85], [4.5, 4.8]]), [])
}))

// Revisao final do Antigravity: o filtro do curto le a palavra como a marcar_corta (caixa e acento), e "cortar" nao conta
test('5.103 D10: o curto entra quando o whisper ouve a palavra "corta", com caixa e acento; "cortar" e "hum" nao', () => comTemp((d) => {
  const ouviu = t => chamar(d, 'ouviu_corta', [t])
  assert.equal(ouviu('corta'), true, 'canario')
  assert.equal(ouviu('Córta.'), true)
  assert.equal(ouviu('CORTA!'), true)
  assert.equal(ouviu('cortar'), false)
  assert.equal(ouviu('hum'), false)
}))

// 5.108 A: as frases vao juntas ao whisper, em pacotes que cabem numa janela de 30 s dele, e cada palavra volta pra
// frase dela pelo tempo. Uma chamada por frase gastava uma janela inteira por frase
test('5.108 A: montar_pacotes junta ate o teto, com pausa, e a frase maior que o teto vai sozinha', () => comTemp((d) => {
  assert.deepEqual(funcao(d, 'montar_pacotes', '[5, 5, 5]'), [[[0, 0, 5], [1, 5.5, 10.5], [2, 11, 16]]])
  assert.deepEqual(funcao(d, 'montar_pacotes', '[10, 10, 10]'), [[[0, 0, 10], [1, 10.5, 20.5]], [[2, 0, 10]]])
  assert.deepEqual(funcao(d, 'montar_pacotes', '[2, 40, 3]'), [[[0, 0, 2]], [[1, 0, 40]], [[2, 0, 3]]])
  assert.deepEqual(funcao(d, 'montar_pacotes', '[]'), [])
}))

test('5.108 A: repartir poe a palavra na frase onde cai o meio dela, e a do silencio na mais perto', () => comTemp((d) => {
  const pacote = '[[3, 0, 2], [4, 2.5, 5]]'
  assert.deepEqual(funcao(d, 'repartir', '[[0, 1, " o"], [1, 2, " preco"], [2.6, 3, " e"], [3, 4, " dez"]], ' + pacote), { 3: 'o preco', 4: 'e dez' })
  // meio em 2.1 (perto da primeira) e em 2.4 (perto da segunda)
  assert.deepEqual(funcao(d, 'repartir', '[[2.0, 2.2, " fim"], [2.3, 2.5, " comeco"]], ' + pacote), { 3: 'fim', 4: 'comeco' })
  assert.deepEqual(funcao(d, 'repartir', '[], ' + pacote), { 3: '', 4: '' })
}))

test('5.108 A: refazer_sozinhas pega a vazia, a do "corta" e as vizinhas, e mais ninguem', () => comTemp((d) => {
  const refaz = (t) => funcao(d, 'refazer_sozinhas', JSON.stringify(t), ['ouviu_corta'])
  assert.deepEqual(refaz(['um', 'dois', 'tres']), [])
  assert.deepEqual(refaz(['', 'dois', 'tres', 'quatro']), [0, 1])
  assert.deepEqual(refaz(['um', 'dois', 'errei Corta', 'o certo', 'cinco']), [1, 2, 3])
  assert.deepEqual(refaz(['um', 'vou cortar', 'tres']), [], '"cortar" nao e a palavra combinada')
}))

test('5.108 A: blocos.py chama o whisper uma vez com o pacote, reparte pelo tempo e repete sozinhas a frase vazia e as vizinhas', () => comTemp((d) => {
  const wdir = join(d, 'whisper'), diario = join(d, 'chamadas.jsonl')
  mkdirSync(wdir)
  writeFileSync(join(wdir, 'ggml-falso.bin'), '')
  // whisper de mentira: com -oj grava o JSON do pacote (a segunda frase volta vazia); sem ele, responde na tela
  writeFileSync(join(wdir, 'falso.mjs'), [
    "import { appendFileSync, writeFileSync } from 'node:fs'",
    'const a = process.argv.slice(2)',
    'appendFileSync(' + JSON.stringify(diario) + ', JSON.stringify(a) + String.fromCharCode(10))',
    "if (a.includes('-oj')) {",
    "  const p = (de, ate, text) => ({ offsets: { from: de, to: ate }, text })",
    "  writeFileSync(a[a.indexOf('-of') + 1] + '.json', JSON.stringify({ transcription: [p(2000, 2300, ' segunda'), p(2300, 2900, ' frase'), p(3800, 4600, ' terceira'), p(5700, 6300, ' quarta')] }))",
    "} else console.log('sozinha ' + a.at(-1).match(/seg([0-9]+)[.]wav$/)[1])",
  ].join('\n'))
  if (process.platform === 'win32') writeFileSync(join(wdir, 'eco.cmd'), ['@echo off', '"' + process.execPath + '" "%~dp0falso.mjs" %*', ''].join(String.fromCharCode(13, 10)))
  else {
    writeFileSync(join(wdir, 'eco'), ['#!/bin/sh', '"' + process.execPath + '" "$(dirname "$0")/falso.mjs" "$@"', ''].join('\n'))
    chmodSync(join(wdir, 'eco'), 0o755)
  }
  // quatro frases de 1 s com 1 s de silencio: no pacote elas comecam em 0, 1.85, 3.7 e 5.55 s (0,35 s de folga e 0,5 de pausa)
  const bruto = join(d, 'bruto.wav'), sai = join(d, 'blocos.md')
  const tom = ['-f', 'lavfi', '-i', 'sine=f=440:d=1:sample_rate=16000'], mudo = ['-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono:d=1']
  const ff = spawnSync('ffmpeg', ['-y', '-v', 'error', ...mudo, ...tom, ...mudo, ...tom, ...mudo, ...tom, ...mudo, ...tom, ...mudo, '-filter_complex', '[0][1][2][3][4][5][6][7][8]concat=n=9:v=0:a=1', '-ac', '1', bruto], { encoding: 'utf8' })
  assert.equal(ff.status, 0, 'ffmpeg falhou: ' + ff.stderr)
  const r = rodarPython(BLOCOS, [bruto, sai, '--modelo', 'falso', '--whisper-bin', 'eco'], { env: { ...ENV, WHISPER_DIR: wdir } })
  assert.equal(r.status, 0, texto(r))
  const linhas = readFileSync(sai, 'utf8').split(/\r?\n/).filter((l) => /^[|] [0-9]+ [|]/.test(l)).map((l) => l.split('|')[5].trim())
  assert.deepEqual(linhas, ['sozinha 1', 'sozinha 2', 'terceira', 'quarta'])
  const chamadas = readFileSync(diario, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  assert.equal(chamadas.length, 3, 'uma chamada com o pacote, uma da frase vazia e uma da vizinha')
  assert.ok(chamadas[0].includes('-oj') && chamadas[0].filter((x) => x === '-f').length === 1, 'canario: a primeira chamada leva o pacote unico')
  assert.ok(chamadas.slice(1).every((c) => !c.includes('-oj')), 'as outras duas vao sem o arquivo de tempos')
}))

// roda uma funcao pura do blocos.py (tirada pelo ast, sem importar o arquivo) e devolve o retorno em JSON
function funcao(d, nome, args, ajudantes = []) {
  const arq = join(d, 'chama.py')
  writeFileSync(arq, [
    'import ast, json, sys',
    'fonte = open(sys.argv[1], encoding="utf-8").read()',
    'nomes = ' + JSON.stringify([nome, ...ajudantes]),
    'no = [n for n in ast.parse(fonte).body if isinstance(n, ast.FunctionDef) and n.name in nomes]',
    'assert len(no) == len(nomes), "funcao nao achada"',
    'ns = {}',
    'exec(compile(ast.Module(body=no, type_ignores=[]), "f", "exec"), ns)',
    'print(json.dumps(ns[' + JSON.stringify(nome) + '](' + args + ')))',
  ].join('\n'))
  const r = rodarPython(arq, [BLOCOS], { env: ENV })
  assert.equal(r.status, 0, texto(r))
  return JSON.parse(r.stdout)
}
