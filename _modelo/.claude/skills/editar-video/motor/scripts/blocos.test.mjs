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
