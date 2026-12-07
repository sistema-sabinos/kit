// Testes do ver-video.mjs sem rede: o fetch e o https.request viram falsos num modulo
// carregado antes do script (--import), e cada chamada fica anotada num arquivo.
// Rodar: node --test ver-video.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const SCRIPT = fileURLToPath(new URL('./ver-video.mjs', import.meta.url))

// falso: upload aceita, o estado do arquivo vem de ESTADO, a chamada de analise cai na rede
const FALSO = `
import fs from 'node:fs'
import https from 'node:https'
import { EventEmitter } from 'node:events'
import cp from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
const anotar = (l) => fs.appendFileSync(process.env.LOG_FALSO, l + String.fromCharCode(10))
// 5.90: cada chamada anota a URL inteira e o cabecalho da chave, pra provar que a chave saiu da URL
const anotarChave = (url, cab = {}) => fs.appendFileSync(process.env.LOG_CHAVE, JSON.stringify({ url: String(url), chave: cab['x-goog-api-key'] ?? null }) + String.fromCharCode(10))
const resposta = (corpo, cabecalhos = {}) => ({ status: 200, ok: true, headers: new Headers(cabecalhos), json: async () => corpo, text: async () => JSON.stringify(corpo) })
// 5.92 (D-4): BAIXAR_FALSO troca o yt-dlp por um falso que anota a URL e grava o mp4; sem ele nada muda
if (process.env.BAIXAR_FALSO) {
  cp.spawnSync = (bin, args = []) => {
    if (bin === 'where' || bin === 'which') return { status: 0, stdout: bin, stderr: '' }
    if (args.includes('--help')) return { status: 0, stdout: '', stderr: '' }
    anotar('BAIXAR ' + args[args.length - 1])
    fs.writeFileSync(args[args.indexOf('-o') + 1].replace('%(ext)s', 'mp4'), Buffer.alloc(30000))
    return { status: 0, stdout: '', stderr: '' }
  }
  syncBuiltinESMExports()
}
globalThis.fetch = async (url, op = {}) => {
  const u = String(url)
  anotar((op.method || 'GET') + ' ' + u.split('?')[0])
  anotarChave(u, op.headers)
  if (op.method === 'DELETE') return resposta({})
  // LISTA_STATUS: a listagem recusada; o corpo ecoa a chave, pra provar que o script nao imprime o corpo
  if (u.split('?')[0].endsWith('/models') && process.env.LISTA_STATUS) return { status: Number(process.env.LISTA_STATUS), ok: false, headers: new Headers(), json: async () => ({ error: { message: 'API key not valid: ' + (op.headers || {})['x-goog-api-key'] } }), text: async () => 'API key not valid: ' + (op.headers || {})['x-goog-api-key'] }
  if (u.split('?')[0].endsWith('/models')) return resposta({ models: JSON.parse(process.env.LISTA || '[]').map((id) => ({ name: 'models/' + id, supportedGenerationMethods: ['generateContent'] })) })
  if (u.includes('/upload/')) return resposta({}, { 'x-goog-upload-url': 'https://falso.invalido/subir' })
  if (u.startsWith('https://falso.invalido/subir')) return resposta({ file: { name: 'files/abc' } })
  return resposta({ state: process.env.ESTADO, uri: 'https://falso.invalido/files/abc', name: 'files/abc', mimeType: 'video/mp4' })
}
https.request = (url, op, responder) => {
  const req = new EventEmitter()
  req.setTimeout = () => req
  anotar('POST ' + String(url).split('?')[0])
  anotarChave(url, op.headers)
  // ANALISE=ok: o Gemini responde com o texto e o uso de tokens; sem-uso: 200 sem usageMetadata; truncada: 200 com
  // o corpo cortado; corte: a conexao cai no meio do corpo; sem ela, a rede cai antes da resposta.
  // 5.92: na rota da Interactions o ok vem no formato dela (steps e usage, o uso copiado da sonda D-3 da 5.91)
  const interactions = String(url).includes('/interactions')
  const corpos = {
    ok: interactions
      ? JSON.stringify({ id: 'int-1', status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'VEREDITO: APROVADO' }] }], usage: { total_tokens: 2390, total_input_tokens: 1188, input_tokens_by_modality: [{ modality: 'text', tokens: 66 }, { modality: 'video', tokens: 1122 }], total_cached_tokens: 0, total_output_tokens: 575, total_tool_use_tokens: 0, total_thought_tokens: 627, initial_input_tokens: 1188 } })
      : JSON.stringify({ candidates: [{ content: { parts: [{ text: 'VEREDITO: APROVADO' }] } }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 100 } }),
    'sem-uso': JSON.stringify({ candidates: [{ content: { parts: [{ text: 'VEREDITO: APROVADO' }] } }] }),
    truncada: '{"candidates":',
    corte: '{"candidates":',
  }
  req.end = (corpo) => setImmediate(() => {
    fs.appendFileSync(process.env.LOG_CORPO, String(corpo) + String.fromCharCode(10))
    if (!corpos[process.env.ANALISE]) return req.emit('error', new Error('rede caiu de proposito'))
    const res = new EventEmitter()
    res.statusCode = 200
    res.setEncoding = () => {}
    responder(res)
    res.emit('data', corpos[process.env.ANALISE])
    if (process.env.ANALISE === 'corte') return res.emit('error', new Error('socket caiu no meio do corpo'))
    res.emit('end')
  })
  return req
}
`

// 5.52 (chat 3): o ver-video chamado direto passa pela trava do gasto; os testes de faxina vao com o sim e uma
// raiz temporaria sem orcamento (teto por lote padrao), pra nunca tocar no dados/ do kit.
// Conserto da interna: chamado direto, o --raiz nao vale mais; o teste roda uma copia do script dentro de um
// projeto temporario, que vira a raiz dele pelo caminho (o mesmo jeito do projeto do aluno)
const SKILLS = path.join(path.dirname(SCRIPT), '..')
// isca: a chave falsa que nao pode aparecer em URL nenhuma
const ISCA = 'isca-chave-5x90-nao-vaza'
function copiarScripts(dir) {
  for (const [pasta, nomes] of [['assistir-video', ['ver-video.mjs', 'custo.mjs', 'baixar-video.mjs']], [path.join('conectar', 'scripts', 'lib'), ['orcamento.mjs', 'raiz.mjs', 'autonomia.mjs', 'programa.mjs']]]) {
    fs.mkdirSync(path.join(dir, '.claude', 'skills', pasta), { recursive: true })
    for (const n of nomes) fs.copyFileSync(path.join(SKILLS, pasta, n), path.join(dir, '.claude', 'skills', pasta, n))
  }
  return path.join(dir, '.claude', 'skills', 'assistir-video', 'ver-video.mjs')
}
// vezes: roda o script mais de uma vez na mesma pasta (o log de chamadas e de cada rodada); anteriores guarda as outras
// alvo: um link no lugar do arquivo (o download temporario cai na pasta do teste, pelo TEMP)
function rodar(estado, { args = ['--usd', '0.01', '--autorizado'], antes = () => {}, env = {}, raiz = false, modelo = 'gemini-3.8-flash', vezes = 1, alvo = null } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ver-video-'))
  try {
    const script = copiarScripts(dir)
    const falso = path.join(dir, 'falso.mjs')
    fs.writeFileSync(falso, FALSO)
    const video = path.join(dir, 'aula.mp4')
    fs.writeFileSync(video, Buffer.alloc(1000))
    const log = path.join(dir, 'chamadas.log')
    const logChave = path.join(dir, 'chaves.log')
    const logCorpo = path.join(dir, 'corpos.log')
    antes(dir)
    const anteriores = []
    let r, chamadas
    for (let i = 0; i < vezes; i++) {
      if (r) anteriores.push({ status: r.status, stderr: r.stderr, chamadas })
      fs.rmSync(log, { force: true })
      fs.rmSync(logChave, { force: true })
      fs.rmSync(logCorpo, { force: true })
      r = spawnSync(process.execPath, ['--import', pathToFileURL(falso).href, script, alvo ?? video, ...(modelo ? ['--model', modelo] : []), ...args, ...(raiz ? ['--raiz', dir] : [])], {
        cwd: dir, encoding: 'utf8', env: { ...process.env, GEMINI_API_KEY: ISCA, LOG_FALSO: log, LOG_CHAVE: logChave, LOG_CORPO: logCorpo, ESTADO: estado, ...(alvo ? { TEMP: dir, TMP: dir, TMPDIR: dir } : {}), ...env },
      })
      chamadas = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : ''
    }
    const ler = (rel) => fs.existsSync(path.join(dir, rel)) ? fs.readFileSync(path.join(dir, rel), 'utf8') : ''
    const chaves = ler('chaves.log').trim().split(NL).filter(Boolean).map((l) => JSON.parse(l))
    const corpos = ler('corpos.log').trim().split(NL).filter(Boolean).map((l) => JSON.parse(l))
    return { status: r.status, stderr: r.stderr, stdout: r.stdout, chamadas, chaves, corpos, anteriores, custos: ler('dados/custos.jsonl'), reservas: ler('dados/orcamento-reservas.json'), permissao: ler('dados/permissao-gastos.jsonl') }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

const NL = String.fromCharCode(10)
function projeto(dir, { orcamento = 1, autonomia = null } = {}) {
  fs.mkdirSync(path.join(dir, '_contexto'))
  fs.writeFileSync(path.join(dir, '_contexto', 'orcamento.md'), ['```orcamento', `orcamento_mes_usd: ${orcamento}`, '```', ''].join(NL))
  if (autonomia) fs.writeFileSync(path.join(dir, '_contexto', 'autonomia.md'), ['```autonomia', 'area: gasto-ia', 'pode: gastar', `teto: ${autonomia}`, '```', ''].join(NL))
}

test('trava: chamado direto sem --usd, ou sem o sim e sem permissao, para antes de subir o video', () => {
  const sem = rodar('ACTIVE', { args: [] })
  assert.equal(sem.status, 3, sem.stderr)
  assert.match(sem.stderr, /parou: assistir com o Gemini é pago/)
  assert.equal(sem.chamadas, '', 'nada foi pra rede')
  const semSim = rodar('ACTIVE', { args: ['--usd', '0.5'], antes: (d) => projeto(d) })
  assert.equal(semSim.status, 3, semSim.stderr)
  assert.match(semSim.stderr, /Barrada pela trava gasto, regra pode-ir/)
  assert.equal(semSim.chamadas, '')
})

test('trava: com a permissao de gasto, assiste sem o sim, anota o custo com a reserva e fecha ela', () => {
  const r = rodar('ACTIVE', { args: ['--usd', '0.5'], antes: (d) => projeto(d, { autonomia: '1 USD mes' }), env: { ANALISE: 'ok' } })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /VEREDITO: APROVADO/)
  assert.match(r.stderr, /\[permissao\] foi pela permissao .*resta US\$ 0\.50 de US\$ 1\.00 no mes/)
  const [linha] = r.custos.trim().split(NL).map((l) => JSON.parse(l))
  const [perm] = r.permissao.trim().split(NL).map((l) => JSON.parse(l))
  assert.equal(linha.reserva, perm.reserva, 'a linha de custo leva a reserva da liberacao')
  assert.deepEqual(JSON.parse(r.reservas), [], 'a reserva fechou depois do registro')
})

// 5.52 (chat 3, conserto da interna): o --sem-registro pulava a trava inteira sem prova nenhuma. Agora quem ja
// reservou passa --reserva <id>, e o ver-video confere que ela existe, e do pai dele e nao tem linha de custo
const reservaDe = (pid, extra = {}) => (d) => {
  projeto(d, { orcamento: 0.5 })
  fs.mkdirSync(path.join(d, 'dados'))
  // saldo zerado por esta reserva: conferir o saldo de novo pararia
  fs.writeFileSync(path.join(d, 'dados', 'orcamento-reservas.json'), JSON.stringify([{ id: 'de-quem-chamou', usd: 0.5, pid, em: new Date().toISOString() }]))
  if (extra.custo) fs.writeFileSync(path.join(d, 'dados', 'custos.jsonl'), JSON.stringify({ servico: 'gemini-cru', usd: 0.5, reserva: 'de-quem-chamou' }) + NL)
}
test('trava: com --reserva do processo que chamou nao confere o saldo de novo e nao anota o custo', () => {
  // o pai do ver-video aqui e este processo de teste
  const r = rodar('ACTIVE', { args: ['--reserva', 'de-quem-chamou'], antes: reservaDe(process.pid), env: { ANALISE: 'ok' }, raiz: true })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /VEREDITO: APROVADO/)
  assert.equal(r.custos, '', 'com a reserva quem chamou anota')
  assert.equal(JSON.parse(r.reservas).length, 1, 'quem chamou fecha a reserva dele')
})

test('trava: --reserva que nao existe, de outro processo ou ja usada para antes de subir o video', () => {
  const casos = [
    ['inexistente', ['--reserva', 'inventada'], reservaDe(process.pid), /a reserva inventada não existe/],
    ['sem id', ['--reserva'], reservaDe(process.pid), /faltou o id depois do --reserva/],
    ['de outro processo', ['--reserva', 'de-quem-chamou'], reservaDe(process.pid + 1), /não é do processo que chamou/],
    ['ja usada', ['--reserva', 'de-quem-chamou'], reservaDe(process.pid, { custo: true }), /já tem linha de custo/],
  ]
  for (const [nome, args, antes, motivo] of casos) {
    const r = rodar('ACTIVE', { args, antes, env: { ANALISE: 'ok' }, raiz: true })
    assert.equal(r.status, 3, `${nome}: ${r.stderr}`)
    assert.match(r.stderr, motivo, nome)
    assert.equal(r.chamadas, '', `${nome}: nada foi pra rede`)
  }
})

// Codex comum (5.52, chat 3): a conferencia nao marcava a reserva como usada, e dois filhos com o mesmo id passavam
test('trava: a mesma --reserva so vale uma vez; a segunda chamada para antes da rede', () => {
  const r = rodar('ACTIVE', { args: ['--reserva', 'de-quem-chamou'], antes: reservaDe(process.pid), env: { ANALISE: 'ok' }, raiz: true, vezes: 2 })
  const [primeira] = r.anteriores
  assert.equal(primeira.status, 0, primeira.stderr)
  assert.match(primeira.chamadas, /POST .*upload/, 'canario: a primeira foi pra rede')
  assert.equal(r.status, 3, r.stderr)
  assert.match(r.stderr, /a reserva de-quem-chamou já foi usada por outra chamada/)
  assert.equal(r.chamadas, '', 'a segunda nao foi pra rede')
})

// Codex comum (5.52, chat 3): modelo fora da tabela gravava usd null, a linha saia da soma e o saldo ficava inteiro
test('custo: modelo fora da tabela conta a estimativa da trava, marcada, e entra na soma do mes', () => {
  const r = rodar('ACTIVE', { args: ['--usd', '0.5', '--autorizado'], antes: (d) => projeto(d), env: { ANALISE: 'ok' }, modelo: 'gemini-flash-latest' })
  assert.equal(r.status, 0, r.stderr)
  const [linha] = r.custos.trim().split(NL).map((l) => JSON.parse(l))
  assert.equal(linha.modelo, 'gemini-flash-latest', 'canario: o modelo fora da tabela foi usado')
  assert.equal(linha.usd, 0.5, 'a linha leva a estimativa')
  assert.equal(linha.usd_estimado, true)
  assert.ok(linha.reserva, 'a linha leva a reserva')
  assert.deepEqual(JSON.parse(r.reservas), [], 'a reserva fechou com a linha')
})

// Codex comum (5.52, chat 3): a liberacao pela permissao que nao cobrou devolve o teto; a que cobrou, nao
test('permissao: upload que falha devolve o teto da permissao; analise cobrada nao devolve', () => {
  const falhou = rodar('FAILED', { args: ['--usd', '0.5'], antes: (d) => projeto(d, { autonomia: '1 USD mes' }) })
  assert.notEqual(falhou.status, 0)
  const linhas = falhou.permissao.trim().split(NL).map((l) => JSON.parse(l))
  assert.equal(linhas.length, 2, falhou.permissao)
  assert.equal(linhas[1].devolucao, true)
  assert.equal(linhas[1].reserva, linhas[0].reserva)
  const cobrou = rodar('ACTIVE', { args: ['--usd', '0.5'], antes: (d) => projeto(d, { autonomia: '1 USD mes' }), env: { ANALISE: 'ok' } })
  assert.equal(cobrou.status, 0, cobrou.stderr)
  assert.equal(cobrou.permissao.trim().split(NL).length, 1, 'cobranca de verdade nunca devolve')
})

// Codex final (5.52, chat 3): resposta sem usageMetadata devolvia o teto, mesmo com o corpo cortado. Depois que a
// analise saiu, a cobranca e incerta: a reserva fica aberta, o teto nao volta e o aviso sai
test('permissao: analise que saiu e voltou sem uso de tokens (200 sem usageMetadata, corpo cortado, conexao caida) nao devolve', () => {
  for (const analise of ['sem-uso', 'truncada', 'corte']) {
    const r = rodar('ACTIVE', { args: ['--usd', '0.5'], antes: (d) => projeto(d, { autonomia: '1 USD mes' }), env: { ANALISE: analise } })
    assert.match(r.chamadas, /POST .*generateContent/, `${analise}: canario, a analise foi pra rede`)
    assert.match(r.stderr, /Pode ter sido cobrada/, `${analise}: ${r.stderr}`)
    assert.match(r.stderr, /ficou aberta/, `${analise}: o aviso diz que a reserva ficou aberta`)
    assert.equal(r.custos, '', analise)
    const linhas = r.permissao.trim().split(NL).map((l) => JSON.parse(l))
    assert.equal(linhas.length, 1, `${analise}: o teto da permissao nao volta (${r.permissao})`)
    assert.equal(JSON.parse(r.reservas).length, 1, `${analise}: a reserva fica aberta`)
    if (analise !== 'sem-uso') assert.equal(r.status, 1, analise)
  }
  const corte = rodar('ACTIVE', { args: ['--usd', '0.5'], antes: (d) => projeto(d, { autonomia: '1 USD mes' }), env: { ANALISE: 'corte' } })
  assert.match(corte.stderr, /a chamada caiu antes da resposta \(socket caiu no meio do corpo\)/, 'a conexao caida vira erro da chamada')
})

test('trava: --sem-registro sozinho passa pela trava inteira e so tira a linha de custo', () => {
  const nada = rodar('ACTIVE', { args: ['--sem-registro'], env: { ANALISE: 'ok' } })
  assert.equal(nada.status, 3, nada.stderr)
  assert.match(nada.stderr, /parou: assistir com o Gemini é pago/, 'sem --usd nao gasta')
  assert.equal(nada.chamadas, '')
  // com orcamento do mes a trava reservaria: para, fecha a reserva e pede a do chamador
  const mes = rodar('ACTIVE', { args: ['--usd', '0.1', '--autorizado', '--sem-registro'], antes: (d) => projeto(d), env: { ANALISE: 'ok' } })
  assert.equal(mes.status, 3, mes.stderr)
  assert.match(mes.stderr, /o --sem-registro não vale/)
  assert.equal(mes.chamadas, '')
  assert.deepEqual(JSON.parse(mes.reservas), [], 'a reserva que a trava abriu fechou')
  // teto por lote (sem orcamento do mes), com o sim: assiste e nao anota (quem chamou anota)
  const lote = rodar('ACTIVE', { args: ['--usd', '0.1', '--autorizado', '--sem-registro'], env: { ANALISE: 'ok' } })
  assert.equal(lote.status, 0, lote.stderr)
  assert.equal(lote.custos, '')
})

test('trava: chamado direto, o --raiz nao vale (abriria a trava numa pasta com outra permissao)', () => {
  const r = rodar('ACTIVE', { args: ['--usd', '0.5'], antes: (d) => projeto(d, { autonomia: '1 USD mes' }), env: { ANALISE: 'ok' }, raiz: true })
  assert.equal(r.status, 2, r.stderr)
  assert.match(r.stderr, /o --raiz é só de script que já passou pela trava/)
  assert.equal(r.chamadas, '')
  assert.equal(r.permissao, '')
})

test('SKILL: nao ensina a IA a pular a trava', () => {
  const skill = fs.readFileSync(path.join(path.dirname(SCRIPT), 'SKILL.md'), 'utf8')
  assert.match(skill, /--sem-registro/, 'canario: a SKILL fala da opcao')
  assert.doesNotMatch(skill, /nem passa pela trava/)
  assert.match(skill, /a IA nunca usa essas opções/)
})

// 5.90 (B5): o texto que a IA le diz o jeito novo (tabela datada e aviso), com a pagina de preco que nao redireciona
test('5.90 SKILL: assistir-video e aprender-curso explicam a escolha pela tabela, o aviso e o link novo', () => {
  const ler = (rel) => fs.readFileSync(path.join(SKILLS, rel), 'utf8').replace(/\r?\n\s*/g, ' ')
  const av = ler('assistir-video/SKILL.md')
  assert.match(av, /## Modelo: escolhido na hora, pela tabela de preço datada/)
  assert.match(av, /\[modelo\] modelo novo na lista, fora da tabela de preço/)
  assert.match(av, /para antes de gastar e de subir o vídeo \(saída 3\)/)
  assert.doesNotMatch(av, /nunca chumbado|o flash mais novo/)
  // 5.92 (D9): carbon e hydrogen nao tem faixa; a estimativa sai dos 110 por segundo
  assert.doesNotMatch(av, /36 minutos|hoje um pro|hoje um flash/)
  assert.match(av, /uns 110 tokens de entrada por segundo de vídeo/)
  assert.match(av, /o script para sem gastar \(saída 3\) em vez de usar o padrão/)
  // 5.92 (D10): o corte de trecho e camada pela Interactions
  assert.match(av, /`--de <segundos>` e `--ate <segundos>`/)
  assert.match(av, /`--so-tela`/)
  assert.match(av, /`--fps <n>`/)
  // 5.92 (D-4 aprovada): link do YouTube com esses flags vai direto, sem baixar; o de outra rede baixa
  assert.match(av, /link do YouTube vai direto pela rota nova, sem baixar/)
  assert.match(av, /link de outra rede \(Instagram, TikTok etc\.\) é baixado e sobe como arquivo/)
  assert.doesNotMatch(av, /ainda não foi provado/)
  const ac = ler('aprender-curso/SKILL.md')
  assert.match(ac, /a linha marcada `barato`/)
  assert.match(ac, /aviso `\[modelo\]`/)
  // 5.92 (D10 e D-4): arquivo e link do YouTube vao so com a imagem, pela Interactions
  assert.match(ac, /"<arquivo da aula>" --barato --so-tela --fps 1 --usd/)
  assert.match(ac, /"<link da aula>" --barato --so-tela --fps 1 --usd/)
  assert.doesNotMatch(ac, /ainda nao foi provado/)
  for (const [nome, t] of [['assistir-video', av], ['aprender-curso', ac]]) {
    assert.match(t, /aistudio\.google\.com\/docs\/pricing/, nome)
    assert.doesNotMatch(t, /ai\.google\.dev\/gemini-api\/docs\/pricing/, nome)
  }
})

test('faxina: a copia no Gemini e apagada mesmo quando a chamada de analise cai', () => {
  const r = rodar('ACTIVE')
  assert.match(r.chamadas, /POST .*upload/, 'canario: o upload falso rodou')
  assert.match(r.stderr, /a chamada caiu/)
  assert.equal(r.status, 1)
  assert.match(r.chamadas, /DELETE .*files\/abc/, 'a copia no Gemini ficou pra tras')
})

// 5.90: a escolha do modelo sai da tabela do custo.mjs e vem antes da trava e do envio
const LISTA_HOJE = JSON.stringify(['gemini-4-carbon', 'gemini-4-neon', 'gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.1-pro-preview', 'gemini-2.5-pro', 'gemini-pro-latest'])
const SEM_MARCA = JSON.stringify(['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-pro-latest', 'gemini-flash-latest', 'gemini-3.1-pro-preview', 'gemini-3.8-flash'])

test('5.92 escolha: sem --model usa o marcado padrao (carbon), e o --barato o marcado barato (hydrogen)', () => {
  const r = rodar('ACTIVE', { modelo: null, env: { ANALISE: 'ok', LISTA: LISTA_HOJE } })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.chamadas, /^GET .*\/models$/m, 'canario: listou os modelos')
  assert.match(r.chamadas, /POST .*models\/gemini-4-carbon:generateContent/)
  const b = rodar('ACTIVE', { modelo: null, args: ['--usd', '0.01', '--autorizado', '--barato'], env: { ANALISE: 'ok', LISTA: LISTA_HOJE } })
  assert.equal(b.status, 0, b.stderr)
  assert.match(b.chamadas, /POST .*models\/gemini-4-hydrogen:generateContent/)
})

test('5.90 escolha: modelo novo listado e fora da tabela sai como aviso no terminal', () => {
  const r = rodar('ACTIVE', { modelo: null, env: { ANALISE: 'ok', LISTA: JSON.stringify([...JSON.parse(LISTA_HOJE), 'gemini-5-xenon']) } })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stderr, /\[modelo\] modelo novo na lista, fora da tabela de preço: gemini-5-xenon/)
  const sem = rodar('ACTIVE', { modelo: null, env: { ANALISE: 'ok', LISTA: LISTA_HOJE } })
  assert.doesNotMatch(sem.stderr, /modelo novo na lista/, 'canario: sem modelo novo, sem aviso')
})

test('5.90 recusa: sem nenhum marcado na lista para antes da reserva e do envio, sem alias', () => {
  const r = rodar('ACTIVE', { modelo: null, args: ['--usd', '0.5', '--autorizado'], antes: (d) => projeto(d), env: { ANALISE: 'ok', LISTA: SEM_MARCA } })
  assert.equal(r.status, 3, r.stderr)
  assert.match(r.stderr, /parou: nenhum modelo da tabela de preço/)
  assert.equal(r.chamadas.trim(), 'GET https://generativelanguage.googleapis.com/v1beta/models', 'so a lista foi pra rede: nada subiu, nada foi analisado')
  assert.doesNotMatch(r.chamadas, /latest/)
  assert.equal(r.reservas, '', 'nenhuma reserva foi aberta no orcamento do mes')
  assert.equal(r.custos, '')
  // canario: o mesmo projeto com um marcado na lista reserva e sobe
  const ok = rodar('ACTIVE', { modelo: null, args: ['--usd', '0.5', '--autorizado'], antes: (d) => projeto(d), env: { ANALISE: 'ok', LISTA: LISTA_HOJE } })
  assert.equal(ok.status, 0, ok.stderr)
  assert.match(ok.chamadas, /POST .*upload/)
  assert.notEqual(ok.reservas, '', 'canario: com modelo a trava abriu a reserva (e fechou)')
})

// Codex comum e interna do bloco: com --barato e sem o barato na lista, cair no Pro gastaria mais que a estimativa liberada
test('5.92 barato: sem o barato na lista recusa antes da reserva e do envio, sem cair no carbon', () => {
  const lista = JSON.stringify(['gemini-3.8-flash', 'gemini-4-carbon'])
  const r = rodar('ACTIVE', { modelo: null, args: ['--barato', '--usd', '0.075', '--autorizado'], antes: (d) => projeto(d), env: { ANALISE: 'ok', LISTA: lista } })
  assert.equal(r.status, 3, r.stderr)
  assert.match(r.stderr, /parou: o modelo barato da tabela \(gemini-4-hydrogen\) não está disponível na sua chave/)
  assert.equal(r.chamadas.trim(), 'GET https://generativelanguage.googleapis.com/v1beta/models', 'so a lista foi pra rede')
  assert.equal(r.reservas, '', 'nenhuma reserva aberta')
  assert.equal(r.custos, '')
  // canario: com o hydrogen na lista o --barato segue e analisa com ele
  const ok = rodar('ACTIVE', { modelo: null, args: ['--barato', '--usd', '0.075', '--autorizado'], antes: (d) => projeto(d), env: { ANALISE: 'ok', LISTA: JSON.stringify(['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-4-carbon']) } })
  assert.equal(ok.status, 0, ok.stderr)
  assert.match(ok.chamadas, /POST .*models\/gemini-4-hydrogen:generateContent/)
})

// 5.92 (D9): carbon e hydrogen nao tem faixa de 200k; o pedido de estimativa usa os 110 por segundo e nao fala de faixa
test('5.92 estimativa: o pedido cita os 110 tokens por segundo, sem a faixa de cima', () => {
  const r = rodar('ACTIVE', { args: [] })
  assert.equal(r.status, 3, r.stderr)
  assert.match(r.stderr, /parou: assistir com o Gemini é pago/, 'canario: a mensagem da estimativa saiu')
  assert.match(r.stderr, /segundos do vídeo x 110 tokens x preço de entrada do dia/)
  assert.doesNotMatch(r.stderr, /faixa de cima|minutos passa de/)
})

// 5.92 (D10, aprender-2): --de, --ate, --fps e --so-tela vao pela Interactions (v1beta) com processing static
const corpoDaAnalise = (r) => r.corpos[r.corpos.length - 1]
test('5.92 trecho: --de, --ate, --fps e --so-tela mandam pela Interactions com processing static e so os quadros', () => {
  const r = rodar('ACTIVE', { args: ['--usd', '0.01', '--autorizado', '--de', '17', '--ate', '34', '--fps', '1', '--so-tela'], env: { ANALISE: 'ok' } })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /VEREDITO: APROVADO/, 'o texto sai de steps[].content')
  assert.match(r.chamadas, /^POST https:\/\/generativelanguage\.googleapis\.com\/v1beta\/interactions$/m)
  assert.doesNotMatch(r.chamadas, /generateContent/)
  const corpo = corpoDaAnalise(r)
  assert.equal(corpo.model, 'gemini-3.8-flash')
  const [video, texto] = corpo.input
  assert.deepEqual(video, { type: 'video', uri: 'https://falso.invalido/files/abc', mime_type: 'video/mp4',
    processing: { type: 'static', start_offset: '17s', end_offset: '34s', fps: 1, content_layers: ['frames'] } })
  assert.equal(texto.type, 'text')
  assert.ok(texto.text.length > 0)
  // a chave vai no cabecalho, fora da URL
  const analise = r.chaves.filter((c) => c.url.includes('/interactions'))
  assert.equal(analise.length, 1)
  assert.equal(analise[0].chave, ISCA)
  assert.ok(!analise[0].url.includes(ISCA))
  // o uso da Interactions vira a linha de custo (sem ele a linha sairia zerada)
  const [linha] = r.custos.trim().split(NL).map((l) => JSON.parse(l))
  assert.equal(linha.tokens_entrada, 1188)
  assert.equal(linha.tokens_saida, 1202)
  assert.ok(linha.usd > 0)
  assert.match(r.stderr, /tokens entrada: 1188 \| saída com raciocínio: 1202/)
})

// 5.92 (achado da interna): com --so-tela o modelo nao recebe o audio; o texto nao pode pedir a fala, senao convida a inventar
test('5.92 so-tela: o texto avisa que veio sem audio e nao pede o que foi dito (padrao e --pergunta)', () => {
  const padrao = rodar('ACTIVE', { args: ['--usd', '0.01', '--autorizado', '--so-tela', '--fps', '1'], env: { ANALISE: 'ok' } })
  assert.equal(padrao.status, 0, padrao.stderr)
  const tPadrao = corpoDaAnalise(padrao).input[1].text
  assert.ok(tPadrao.length > 0, 'canario: o texto veio')
  assert.match(tPadrao, /sem o áudio/)
  assert.doesNotMatch(tPadrao, /áudio e imagem|O QUE FOI DITO|narração, com/i)
  const perg = rodar('ACTIVE', { args: ['--usd', '0.01', '--autorizado', '--so-tela', '--pergunta', 'qual ferramenta?'], env: { ANALISE: 'ok' } })
  assert.equal(perg.status, 0, perg.stderr)
  const tPerg = corpoDaAnalise(perg).input[1].text
  assert.match(tPerg, /qual ferramenta\?/, 'canario: e o texto da pergunta')
  assert.match(tPerg, /sem o áudio/)
  assert.doesNotMatch(tPerg, /áudio e imagem/i)
  // sem o --so-tela (so trecho) o audio vai junto e o texto segue o de sempre
  const trecho = rodar('ACTIVE', { args: ['--usd', '0.01', '--autorizado', '--de', '5'], env: { ANALISE: 'ok' } })
  assert.equal(trecho.status, 0, trecho.stderr)
  assert.match(corpoDaAnalise(trecho).input[1].text, /O QUE FOI DITO/)
})

test('5.92 trecho: so o --de manda o processing com o inicio, sem cortar camada', () => {
  const r = rodar('ACTIVE', { args: ['--usd', '0.01', '--autorizado', '--de', '90.5'], env: { ANALISE: 'ok' } })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.chamadas, /POST .*\/v1beta\/interactions$/m)
  assert.deepEqual(corpoDaAnalise(r).input[0].processing, { type: 'static', start_offset: '90.5s' })
})

test('5.92 trecho: sem os flags novos a rota segue a de hoje (generateContent, sem processing)', () => {
  const r = rodar('ACTIVE', { env: { ANALISE: 'ok' } })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.chamadas, /POST .*models\/gemini-3\.8-flash:generateContent/)
  assert.doesNotMatch(r.chamadas, /interactions/)
  const corpo = corpoDaAnalise(r)
  assert.ok(corpo.contents, 'canario: o corpo e o da generateContent')
  assert.doesNotMatch(JSON.stringify(corpo), /processing|start_offset/)
})

// 5.92 (D-4 aprovada): link do YouTube com trecho ou camada vai direto pela Interactions, no formato da sonda
// ({type: 'video', uri: <link>, processing}, sem mime_type), sem baixar e sem subir; link de outra rede baixa e sobe
const YT = 'https://www.youtube.com/watch?v=9hE5-98ZeCg'
const IG = 'https://www.instagram.com/reel/abc123/'
test('5.92 link: YouTube com --de vai direto pela Interactions com o uri do link, sem baixar nem subir', () => {
  const r = rodar('ACTIVE', { alvo: YT, args: ['--usd', '0.01', '--autorizado', '--de', '10', '--ate', '40', '--fps', '1', '--so-tela'], env: { ANALISE: 'ok', BAIXAR_FALSO: '1' } })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.chamadas, /^POST https:\/\/generativelanguage\.googleapis\.com\/v1beta\/interactions$/m, 'canario: a analise foi pela Interactions')
  assert.doesNotMatch(r.chamadas, /BAIXAR|upload|DELETE/, 'link do YouTube nao baixa, nao sobe e nao deixa copia pra apagar')
  assert.deepEqual(corpoDaAnalise(r).input[0], { type: 'video', uri: YT,
    processing: { type: 'static', start_offset: '10s', end_offset: '40s', fps: 1, content_layers: ['frames'] } })
  assert.match(r.stderr, /\[rota\] link direto do YouTube/)
  // o uso da Interactions vira a linha de custo tambem no link
  const [linha] = r.custos.trim().split(NL).map((l) => JSON.parse(l))
  assert.equal(linha.tokens_entrada, 1188)
})

test('5.92 link: Instagram com --de baixa e sobe como arquivo antes da Interactions', () => {
  const r = rodar('ACTIVE', { alvo: IG, args: ['--usd', '0.01', '--autorizado', '--de', '5'], env: { ANALISE: 'ok', BAIXAR_FALSO: '1' } })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.chamadas, /^BAIXAR https:\/\/www\.instagram\.com\/reel\/abc123\/$/m)
  assert.match(r.chamadas, /POST .*upload/)
  assert.match(r.chamadas, /POST .*\/v1beta\/interactions$/m)
  assert.deepEqual(corpoDaAnalise(r).input[0], { type: 'video', uri: 'https://falso.invalido/files/abc', mime_type: 'video/mp4', processing: { type: 'static', start_offset: '5s' } })
})

test('5.92 link: YouTube sem os flags segue a rota de hoje (generateContent com o link, sem baixar)', () => {
  const r = rodar('ACTIVE', { alvo: YT, env: { ANALISE: 'ok', BAIXAR_FALSO: '1' } })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.chamadas, /POST .*models\/gemini-3\.8-flash:generateContent/)
  assert.doesNotMatch(r.chamadas, /interactions|BAIXAR|upload/)
  assert.deepEqual(corpoDaAnalise(r).contents[0].parts[1], { file_data: { file_uri: YT } })
})

test('5.92 trecho: valor fora do aceito para antes de gastar e de subir o video', () => {
  const casos = [
    [['--fps', '0'], /--fps/],
    [['--fps', '25'], /--fps/],
    [['--de', 'abc'], /--de/],
    [['--de', '30', '--ate', '20'], /--ate/],
  ]
  for (const [extra, motivo] of casos) {
    const r = rodar('ACTIVE', { args: ['--usd', '0.01', '--autorizado', ...extra], env: { ANALISE: 'ok' } })
    assert.equal(r.status, 2, `${extra.join(' ')}: ${r.stderr}`)
    assert.match(r.stderr, motivo, extra.join(' '))
    assert.equal(r.chamadas, '', `${extra.join(' ')}: nada foi pra rede`)
  }
})

test('5.90 lista recusada: 403 na listagem manda conferir a chave, sem imprimir a chave e sem gastar', () => {
  const r = rodar('ACTIVE', { modelo: null, args: ['--usd', '0.5', '--autorizado'], antes: (d) => projeto(d), env: { ANALISE: 'ok', LISTA: LISTA_HOJE, LISTA_STATUS: '403' } })
  assert.equal(r.status, 3, r.stderr)
  assert.match(r.stderr, /parou: o Gemini recusou a lista de modelos \(HTTP 403\)\. Confira a chave com node \.claude\/skills\/conectar\/scripts\/chave\.mjs/)
  assert.doesNotMatch(r.stderr, /atualize a tabela/)
  assert.ok(r.chaves.some((c) => c.chave === ISCA), 'canario: a isca chegou no cabecalho da listagem')
  assert.ok(!r.stderr.includes(ISCA) && !r.stdout.includes(ISCA), 'a chave nao sai no terminal')
  assert.equal(r.reservas, '')
  assert.equal(r.chamadas.trim(), 'GET https://generativelanguage.googleapis.com/v1beta/models')
})

const daGoogle = (c) => c.url.startsWith('https://generativelanguage.googleapis.com')
test('5.90 chave: nenhum fetch leva a chave na URL; todos levam no cabecalho x-goog-api-key', () => {
  const r = rodar('ACTIVE', { modelo: null, env: { ANALISE: 'ok', LISTA: LISTA_HOJE } })
  assert.equal(r.status, 0, r.stderr)
  const doFetch = r.chaves.filter((c) => daGoogle(c) && !c.url.includes(':generateContent'))
  assert.ok(doFetch.length >= 4, `canario: lista, upload, estado e apagar passaram pelo falso (${doFetch.length})`)
  for (const c of doFetch) {
    assert.doesNotMatch(c.url, /key=/, c.url)
    assert.ok(!c.url.includes(ISCA), c.url)
    assert.equal(c.chave, ISCA, c.url)
  }
})

test('5.90 chave: a analise pelo postarJson (https.request) leva a chave no cabecalho, fora da URL', () => {
  const r = rodar('ACTIVE', { env: { ANALISE: 'ok' } })
  assert.equal(r.status, 0, r.stderr)
  const analise = r.chaves.filter((c) => c.url.includes(':generateContent'))
  assert.equal(analise.length, 1, 'canario: a analise passou pelo falso do https.request')
  assert.doesNotMatch(analise[0].url, /key=/)
  assert.ok(!analise[0].url.includes(ISCA))
  assert.equal(analise[0].chave, ISCA)
  assert.ok(!r.stderr.includes(ISCA) && !r.stdout.includes(ISCA), 'a chave nao sai no terminal')
})

test('faxina: a copia no Gemini e apagada mesmo quando o processamento do upload falha', () => {
  const r = rodar('FAILED')
  assert.match(r.chamadas, /POST .*upload/, 'canario: o upload falso rodou')
  assert.match(r.stderr, /nao conseguiu processar|não conseguiu processar/, 'canario: caiu no processamento')
  assert.notEqual(r.status, 0)
  assert.match(r.chamadas, /DELETE .*files\/abc/, 'a copia no Gemini ficou pra tras')
})
