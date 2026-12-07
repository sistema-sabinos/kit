// Prova o Gemini no cru sem rede e sem chave: a trava do gasto, o ver-video e o registro de custo sao scripts de
// mentira que anotam com que argumentos foram chamados.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { estimarUsd, MODELO, pergunta } from './gemini-cru.mjs'
import { PRECOS } from '../../assistir-video/custo.mjs'

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'gemini-cru.mjs')
const BORDAS = '# Bordas do cru\n\n| n | trecho | corte sugerido | inicio | fim | whisper |\n|---|---|---|---|---|---|\n'
  + '| 1 | 1.00:2.00 | 0.80:2.15 | ok | ok | Esse produto vende muito |\n| 2 | 3.00:4.00 | 2.80:4.15 | ok | virado em 4.15 | Esse produto vende muito |\n'

function cenario(d, { trava = '{"codigo":0,"reserva":"r9"}', verVideo = 0, verCusto = '', custoAviso = '' } = {}) {
  const bruto = join(d, 'bruto.mp4')
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=s=64x64:d=2', '-f', 'lavfi', '-i', 'sine=d=2', '-shortest', bruto])
  assert.equal(r.status, 0)
  writeFileSync(join(d, 'bordas.md'), BORDAS)
  const falso = (nome, corpo) => { writeFileSync(join(d, nome), corpo); return join(d, nome) }
  const anota = (arq) => `require('fs').appendFileSync(${JSON.stringify(join(d, arq))}, JSON.stringify(process.argv.slice(2)) + '\\n')`
  return {
    bruto,
    args: ['--liberar-gasto', falso('trava.cjs', `${anota('trava.log')}; console.log(${JSON.stringify(trava)}); process.exitCode = ${JSON.parse(trava).codigo}`),
      '--ver-video', falso('ver.cjs', `${anota('ver.log')}; require('fs').writeFileSync(${JSON.stringify(join(d, 'leve.log'))}, require('child_process').spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=height:format=duration', '-of', 'csv=p=0', process.argv[2]], { encoding: 'utf8' }).stdout); console.log('TRECHO | 2 | problema | tropeca no fim'); console.error(${JSON.stringify(verCusto)}); process.exitCode = ${verVideo}`),
      '--registrar-custo', falso('custo.cjs', `${anota('custo.log')}; console.error(${JSON.stringify(custoAviso)})`)],
  }
}
const rodar = (args) => spawnSync('node', [SCRIPT, ...args], { encoding: 'utf8' })
async function comTemp(fn) {
  const d = mkdtempSync(join(tmpdir(), 'gemini-cru-'))
  try { await fn(d) } finally { rmSync(d, { recursive: true, force: true }) }
}

// 5.92 (D9): o modelo segue a marca barato da tabela do custo.mjs (hoje o hydrogen), nunca um nome fixo
test('5.92: gemini-cru usa o marcado barato da tabela e estima pelo preco dele', () => {
  assert.equal(MODELO, Object.keys(PRECOS).find((id) => PRECOS[id].marca === 'barato'))
  assert.equal(MODELO, 'gemini-4-hydrogen')
  // 300 s: (300*100 + 3000) tokens de entrada a 1,50 mais 4000 de saida a 7,50 por milhao
  assert.equal(estimarUsd(300, '2026-12-06'), Math.ceil(((33000 * 1.5 + 4000 * 7.5) / 1e6) * 1000) / 1000)
})

test('5.48: a estimativa dobra no fim da promocao (linha com promocional_ate)', () => {
  const p = PRECOS['gemini-3.8-flash']
  assert.ok(p.promocional_ate, 'canario: a linha tem promocao')
  assert.ok(estimarUsd(300, '2027-01-02', p) > estimarUsd(300, '2026-12-31', p))
})

test('5.48: a pergunta leva um trecho por linha do bordas.md, com o texto do whisper', () => {
  const p = pergunta(BORDAS)
  assert.match(p, /^1 \| 1[.]00:2[.]00 \| Esse produto vende muito$/m)
  assert.match(p, /^2 \| 3[.]00:4[.]00 \| Esse produto vende muito$/m)
  assert.doesNotMatch(p, /\| n \| trecho/)
})

// 5.52 (chat 3): sem permissao, igual a antes; com a permissao de gasto, a trava e chamada sem o --autorizado
const autonomia = (d) => {
  mkdirSync(join(d, '_contexto'), { recursive: true })
  writeFileSync(join(d, '_contexto', 'autonomia.md'), '```autonomia\narea: gasto-ia\npode: gastar\nteto: 1 USD mes\n```\n')
}
test('5.52: sem --autorizado e sem permissao so estima, sai 3 e nao chama trava, Gemini nem registro', () => comTemp((d) => {
  const c = cenario(d)
  for (const extra of [[], ['--preco-usd', '0.02']]) {
    const r = rodar([c.bruto, join(d, 'bordas.md'), join(d, 'gemini.md'), ...extra, '--raiz-custo', d, ...c.args])
    assert.equal(r.status, 3, r.stderr)
    assert.match(r.stdout, /parou: .*US\$ 0[.]0\d+ \(gemini-4-hydrogen, 2 s/)
    for (const f of ['trava.log', 'ver.log', 'custo.log', 'gemini.md']) assert.equal(existsSync(join(d, f)), false, f)
  }
}))

test('5.52: sem --autorizado e com a permissao de gasto, chama a trava sem o sim e avisa que foi pela permissao', () => comTemp((d) => {
  autonomia(d)
  const c = cenario(d, { trava: '{"codigo":0,"reserva":"r9","permissao":{"resta_usd":0.98,"teto_usd":1,"periodo":"mes"}}' })
  const r = rodar([c.bruto, join(d, 'bordas.md'), join(d, 'gemini.md'), '--preco-usd', '0.02', '--raiz-custo', d, ...c.args])
  assert.equal(r.status, 0, r.stderr)
  const trava = JSON.parse(readFileSync(join(d, 'trava.log'), 'utf8'))
  assert.equal(trava.includes('--autorizado'), false, 'sem o sim a trava vai sem o --autorizado')
  assert.ok(existsSync(join(d, 'ver.log')), 'o Gemini foi chamado')
  assert.match(r.stdout, /\[permissao\] foi pela permissao .*resta US\$ 0[.]98 de US\$ 1[.]00 no mes/)
}))

// 5.52 (chat 3): o fluxo com os filhos reais (trava, ver-video e registro; so a rede e falsa), com o orcamento do mes
// igual a estimativa: a reserva e uma so, porque o ver-video com --sem-registro nao confere de novo
const REDE_FALSA = `
import https from 'node:https'
import { EventEmitter } from 'node:events'
const resposta = (corpo, cab = {}) => ({ status: 200, ok: true, headers: new Headers(cab), json: async () => corpo, text: async () => JSON.stringify(corpo) })
globalThis.fetch = async (url, op = {}) => {
  const u = String(url)
  if (op.method === 'DELETE') return resposta({})
  if (u.includes('/upload/')) return resposta({}, { 'x-goog-upload-url': 'https://falso.invalido/subir' })
  if (u.startsWith('https://falso.invalido/subir')) return resposta({ file: { name: 'files/abc' } })
  return resposta({ state: 'ACTIVE', uri: 'https://falso.invalido/files/abc', name: 'files/abc', mimeType: 'video/mp4' })
}
https.request = (url, op, responder) => {
  const req = new EventEmitter()
  req.setTimeout = () => req
  req.end = () => setImmediate(() => {
    const res = new EventEmitter()
    res.statusCode = 200
    res.setEncoding = () => {}
    responder(res)
    res.emit('data', JSON.stringify({ candidates: [{ content: { parts: [{ text: 'TRECHO | 1 | ok | bem dito' }] } }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 100 } }))
    res.emit('end')
  })
  return req
}
`
test('5.52: filhos reais, com permissao e com o sim, saldo igual a estimativa: uma reserva so, que fecha', () => comTemp((d) => {
  const c = cenario(d)
  const falsa = join(d, 'rede-falsa.mjs')
  writeFileSync(falsa, REDE_FALSA)
  for (const [nome, sim] of [['permissao', []], ['sim', ['--autorizado']]]) {
    const raiz = join(d, nome)
    mkdirSync(join(raiz, '_contexto'), { recursive: true })
    writeFileSync(join(raiz, '_contexto', 'orcamento.md'), '```orcamento\norcamento_mes_usd: 0.02\n```\n')
    if (nome === 'permissao') autonomia(raiz)
    const r = spawnSync('node', [SCRIPT, c.bruto, join(d, 'bordas.md'), join(raiz, 'gemini.md'), '--preco-usd', '0.02', ...sim, '--raiz-custo', raiz],
      { encoding: 'utf8', env: { ...process.env, GEMINI_API_KEY: 'falsa', NODE_OPTIONS: `--import ${pathToFileURL(falsa).href}` } })
    assert.equal(r.status, 0, `${nome}: ${r.stdout}${r.stderr}`)
    assert.match(readFileSync(join(raiz, 'gemini.md'), 'utf8'), /bem dito/)
    const custos = readFileSync(join(raiz, 'dados', 'custos.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    assert.equal(custos.length, 1, nome)
    assert.ok(custos[0].reserva, `${nome}: a linha leva a reserva`)
    assert.deepEqual(JSON.parse(readFileSync(join(raiz, 'dados', 'orcamento-reservas.json'), 'utf8')), [], `${nome}: a reserva fechou`)
    assert.equal(existsSync(join(raiz, 'dados', 'permissao-gastos.jsonl')), nome === 'permissao', `${nome}: so o gasto pela permissao entra na conta dela`)
  }
  // 5.52 (conserto da interna): no teto por lote (sem orcamento do mes) nao ha reserva; o ver-video passa pela trava
  // com o mesmo sim e o --sem-registro so tira a linha dele: uma linha de custo, a do gemini-cru
  const lote = join(d, 'lote')
  mkdirSync(lote)
  const r = spawnSync('node', [SCRIPT, c.bruto, join(d, 'bordas.md'), join(lote, 'gemini.md'), '--preco-usd', '0.02', '--autorizado', '--raiz-custo', lote],
    { encoding: 'utf8', env: { ...process.env, GEMINI_API_KEY: 'falsa', NODE_OPTIONS: `--import ${pathToFileURL(falsa).href}` } })
  assert.equal(r.status, 0, `lote: ${r.stdout}${r.stderr}`)
  const custos = readFileSync(join(lote, 'dados', 'custos.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  assert.deepEqual(custos.map((l) => l.servico), ['gemini-cru'], 'lote: uma linha so')
}))

test('5.52 (conserto da interna): no teto por lote, sem reserva, o ver-video vai com o sim e o --sem-registro', () => comTemp((d) => {
  const c = cenario(d, { trava: '{"codigo":0,"reserva":null}' })
  const r = rodar([c.bruto, join(d, 'bordas.md'), join(d, 'gemini.md'), '--preco-usd', '0.02', '--autorizado', ...c.args])
  assert.equal(r.status, 0, r.stderr)
  const ver = JSON.parse(readFileSync(join(d, 'ver.log'), 'utf8'))
  assert.deepEqual(ver.slice(4, 8), ['--usd', '0.02', '--autorizado', '--sem-registro'])
  assert.equal(ver.includes('--reserva'), false)
}))

test('5.48: com a trava barrando, o ver-video nao e chamado', () => comTemp((d) => {
  const c = cenario(d, { trava: '{"codigo":3,"parou":"orcamento do mes acabou"}' })
  const r = rodar([c.bruto, join(d, 'bordas.md'), join(d, 'gemini.md'), '--preco-usd', '0.02', '--autorizado', ...c.args])
  assert.equal(r.status, 3, r.stderr)
  assert.match(r.stdout, /orcamento do mes acabou/)
  assert.ok(existsSync(join(d, 'trava.log')), 'canario: a trava foi chamada')
  assert.equal(existsSync(join(d, 'ver.log')), false)
}))

test('5.48: liberado, chama o ver-video com o modelo fixo e baixa resolucao, grava a resposta e uma linha de custo', () => comTemp((d) => {
  const c = cenario(d)
  const r = rodar([c.bruto, join(d, 'bordas.md'), join(d, 'gemini.md'), '--preco-usd', '0.02', '--autorizado', '--video', 'teste', ...c.args])
  assert.equal(r.status, 0, r.stderr)
  const ver = JSON.parse(readFileSync(join(d, 'ver.log'), 'utf8'))
  // 5.52 (conserto da interna): vai a reserva da trava, que o ver-video confere; nunca um pulo sem prova
  assert.deepEqual(ver.slice(1, 6), ['--model', 'gemini-4-hydrogen', '--lowres', '--reserva', 'r9'])
  assert.equal(ver.includes('--sem-registro'), false)
  assert.equal(ver.includes('--barato'), false)
  // vai a copia leve (480 de altura, o mesmo tempo), nunca o cru do celular, e ela some depois
  assert.notEqual(ver[0], c.bruto)
  assert.equal(existsSync(ver[0]), false)
  const [altura, dur] = readFileSync(join(d, 'leve.log'), 'utf8').trim().split(/\s+/).map(Number)
  assert.equal(altura, 480)
  assert.ok(Math.abs(dur - 2) < 0.2, String(dur))
  assert.match(readFileSync(join(d, 'gemini.md'), 'utf8'), /tropeca no fim/)
  const custo = readFileSync(join(d, 'custo.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  assert.equal(custo.length, 1)
  assert.deepEqual([custo[0][custo[0].indexOf('--usd') + 1], custo[0][custo[0].indexOf('--reserva') + 1], custo[0][custo[0].indexOf('--video') + 1]], ['0.02', 'r9', 'teste'])
}))

test('5.48: anota o custo que o ver-video mediu pelos tokens, nao a estimativa', () => comTemp((d) => {
  const c = cenario(d, { verCusto: '(modelo: gemini-4-hydrogen | tokens entrada: 222 | saída com raciocínio: 181 | custo: US$ 0.031)' })
  const r = rodar([c.bruto, join(d, 'bordas.md'), join(d, 'gemini.md'), '--preco-usd', '0.02', '--autorizado', ...c.args])
  assert.equal(r.status, 0, r.stderr)
  const custo = JSON.parse(readFileSync(join(d, 'custo.log'), 'utf8').trim())
  assert.equal(custo[custo.indexOf('--usd') + 1], '0.031')
  assert.match(r.stdout, /US\$ 0[.]031 anotado \(medido/)
}))

test('5.48: registro de custo que falha calado vira aviso e saida 1, com a resposta gravada', () => comTemp((d) => {
  const c = cenario(d, { custoAviso: '[custo] faltou --servico ou --usd valido; a cobranca nao foi registrada, anote a mao' })
  const r = rodar([c.bruto, join(d, 'bordas.md'), join(d, 'gemini.md'), '--preco-usd', '0.02', '--autorizado', ...c.args])
  assert.equal(r.status, 1)
  assert.match(r.stderr, /NAO foi anotado: \[custo\] faltou/)
  assert.doesNotMatch(r.stdout, /anotado/)
  assert.ok(existsSync(join(d, 'gemini.md')), 'a resposta paga fica gravada')
}))

test('5.48: cru que o ffmpeg nao le para antes da trava, sem reservar orcamento', () => comTemp((d) => {
  const c = cenario(d)
  writeFileSync(c.bruto, 'nao e video')
  const r = rodar([c.bruto, join(d, 'bordas.md'), join(d, 'gemini.md'), '--preco-usd', '0.02', '--autorizado', ...c.args])
  assert.equal(r.status, 1)
  assert.match(r.stderr, /nada foi cobrado nem reservado/)
  for (const f of ['trava.log', 'ver.log', 'custo.log']) assert.equal(existsSync(join(d, f)), false, f)
}))

test('5.48: resposta que nao grava sai na tela e o custo ja ficou anotado', () => comTemp((d) => {
  const c = cenario(d)
  const r = rodar([c.bruto, join(d, 'bordas.md'), join(d, 'pasta-que-nao-existe', 'gemini.md'), '--preco-usd', '0.02', '--autorizado', ...c.args])
  assert.equal(r.status, 1)
  assert.match(r.stderr, /nao consegui gravar[\s\S]*tropeca no fim/)
  assert.ok(existsSync(join(d, 'custo.log')), 'o custo foi anotado antes de gravar')
}))

test('5.48: ver-video falhando nao grava resposta nem custo e avisa que pode ter cobrado', () => comTemp((d) => {
  const c = cenario(d, { verVideo: 1 })
  const r = rodar([c.bruto, join(d, 'bordas.md'), join(d, 'gemini.md'), '--preco-usd', '0.02', '--autorizado', ...c.args])
  assert.equal(r.status, 1)
  assert.match(r.stderr, /pode ter sido cobrado/)
  assert.match(r.stderr, /reserva r9/)
  assert.equal(existsSync(join(d, 'gemini.md')), false)
  assert.equal(existsSync(join(d, 'custo.log')), false)
}))
