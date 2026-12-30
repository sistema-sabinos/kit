// 5.116: a lib unica que chama o Claude Code filho (robo do /agendar, fiscal da trava, Conferente e vistoria do /conselho).
// Sem `claude` de verdade: o filho aqui e de mentira
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import * as lib from './claude-filho.mjs'

const { rodarFilho } = lib

// filho de mentira que solta a saida nos pedacos que o teste mandar, como o sistema faz com resposta comprida
const filhoQueSolta = (pedacos, onde = 'stdout', fim = 0) => () => {
  const f = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), pid: 1, mortes: 0, kill() { f.mortes++ } })
  filhoQueSolta.ultimo = f
  setImmediate(async () => {
    for (const p of pedacos) { if (f[onde].destroyed) return; f[onde].write(p); await new Promise(r => setImmediate(r)) }
    f.stdout.end(); f.stderr.end(); setImmediate(() => f.emit('close', fim))
  })
  return f
}

test('5.116: letra acentuada partida entre dois pedacos da saida chega inteira', async () => {
  const frase = Buffer.from('a cobrança não confere a permissão', 'utf8')
  const corte = frase.indexOf(Buffer.from('ç', 'utf8')) + 1
  assert.ok(frase.subarray(0, corte).toString('utf8').endsWith(String.fromCharCode(0xfffd)), 'canario: o corte caiu no meio da letra')
  for (const onde of ['stdout', 'stderr']) {
    const r = await rodarFilho({ executar: filhoQueSolta([frase.subarray(0, corte), frase.subarray(corte)], onde), comando: 'x', args: [], prazoMs: 5000 })
    assert.equal(onde === 'stdout' ? r.saida : r.erro, frase.toString('utf8'), onde)
  }
})

test('5.116: o vigiar para o filho no meio, e sem motivo ele vai ate o fim', async () => {
  const para = rodarFilho({ executar: filhoQueSolta(['um ', 'PARE ', 'tres']), comando: 'x', args: [], prazoMs: 5000, vigiar: d => (d.includes('PARE') ? new Error('mandei parar') : null) })
  await assert.rejects(para, /mandei parar/)
  assert.equal(filhoQueSolta.ultimo.mortes, 1, 'o filho seguiu vivo')
  const vistos = []
  const r = await rodarFilho({ executar: filhoQueSolta(['um ', 'dois']), comando: 'x', args: [], prazoMs: 5000, vigiar: d => { vistos.push(d); return null } })
  assert.deepEqual([r.saida, vistos.join('')], ['um dois', 'um dois'])
  assert.equal(filhoQueSolta.ultimo.mortes, 0)
})

test('5.116: naAssinatura (que era do fiscal) so diz sim pro login do plano', async () => {
  const com = (json, fim = 0) => lib.naAssinatura({ claude: { comando: 'x', antes: [] }, env: {}, cwd: '.', executar: filhoQueSolta([typeof json === 'string' ? json : JSON.stringify(json)], 'stdout', fim) })
  assert.equal(await com({ authMethod: 'claude.ai', apiProvider: 'firstParty' }), true)
  assert.equal(await com({ authMethod: 'oauth_token', apiProvider: 'firstParty' }), true)
  for (const [j, fim] of [[{ authMethod: 'console', apiProvider: 'firstParty' }], [{ authMethod: 'claude.ai', apiProvider: 'bedrock' }], [{}], ['isso nao e json'], [{ authMethod: 'claude.ai', apiProvider: 'firstParty' }, 1]]) {
    assert.equal(await com(j, fim), false, JSON.stringify([j, fim]))
  }
})

// frases da pagina de erros do Claude Code (https://code.claude.com/docs/en/errors, conferida em 2026-12-30): "hit your session
// limit" caia em "respondeu fora do combinado", e a pessoa nao sabia que era a cota
test('5.116: a cota que acabou e reconhecida nas frases de hoje', () => {
  for (const f of ["You've hit your session limit · resets 3:45pm", "You've hit your weekly limit · resets Mon 12:00am", "You've hit your Opus limit · resets 3:45pm",
    "You've hit your monthly spend limit", "You've hit your org's monthly spend limit", 'You have hit your limit', 'Usage limit reached', "You've hit your 5-hour limit", 'API Error: 429 Too Many Requests']) assert.equal(lib.classeDoErro(f), 'cota', f)
  for (const f of ['Not logged in · Please run /login', 'API Error: 401 invalid']) assert.equal(lib.classeDoErro(f), 'login', f)
  // o 401 dentro de outro numero nao e problema de login
  for (const f of ['getaddrinfo ENOTFOUND api.anthropic.com', 'ECONNRESET depois de 14012 ms']) assert.equal(lib.classeDoErro(f), 'rede', f)
  assert.equal(lib.classeDoErro("error: unknown option '--restricted'"), 'versao')
  assert.equal(lib.classeDoErro('qualquer outra coisa'), 'resposta')
})
