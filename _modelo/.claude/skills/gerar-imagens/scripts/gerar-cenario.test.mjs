// Testes do gerador de cenario. Rodar: node --test gerar-cenario.test.mjs
// Codex e Gemini entram falsos: nenhum teste gasta cota nem dinheiro.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { REGRAS, montarPrompt, cotaEstourou, escolherModeloImagem, erroSemModelo, avisoDePreco, PRECO_IMAGEM, PRAZO_LISTA_MS, PRAZO_GERAR_MS, viaCodex, viaGemini, codigoDeSaida, main } from './gerar-cenario.mjs'
import { rodarComPrazo } from './motor.mjs'
import { EventEmitter } from 'node:events'
import { CAMINHO_ENV } from '../../conectar/scripts/lib/env.mjs'
import { CAMINHO_TETO as CAMINHO_CONFIG } from '../../conectar/scripts/lib/orcamento.mjs'

const RAIZ_FALSA = join('/home', 'aluno', 'loja')
const cenas = [
  { out: join(RAIZ_FALSA, 'anuncios', 'kit', 'cenarios', 'a.png'), descricao: 'bancada de madeira clara' },
  { out: join(RAIZ_FALSA, 'anuncios', 'kit', 'cenarios', 'b.png'), descricao: 'mesa de cozinha' },
]

test('REGRAS proibem produto, texto e pessoa, e pedem o centro vazio', () => {
  for (const t of ['produto', 'texto', 'pessoa', 'CENTRO']) assert.ok(REGRAS.includes(t), t)
})

test('montarPrompt lista cada cena com o caminho de barra normal e as regras', () => {
  const p = montarPrompt(cenas)
  assert.ok(p.includes(REGRAS))
  assert.ok(p.includes('CENA 1') && p.includes('CENA 2'))
  assert.ok(p.includes('mesa de cozinha'))
  assert.ok(!p.includes(String.fromCharCode(92)))
})

test('montarPrompt de video pede o assunto no centro, sem centro vazio e sem anuncio', () => {
  const anuncio = montarPrompt(cenas)
  // o caminho das cenas do teste tem anuncios/, por isso a busca e pela frase, nao pela palavra solta
  assert.ok(anuncio.includes('VAZIO') && anuncio.includes('foto de anuncio') && anuncio.includes('foto de produto'), 'canario: o caminho do anuncio segue com centro vazio')
  const p = montarPrompt(cenas, { uso: 'video' })
  assert.ok(!p.includes('VAZIO'), 'o prompt de video ainda pede o centro vazio')
  assert.ok(!p.includes('foto de anuncio') && !p.includes('foto de produto'), 'o prompt de video ainda fala de anuncio')
  assert.ok(p.includes('CENTRO') && p.includes('video vertical'))
  assert.ok(p.includes('mesa de cozinha'))
})

test('cotaEstourou reconhece limite de uso e ignora erro comum', () => {
  assert.equal(cotaEstourou("You've hit your usage limit. Try again later."), true)
  assert.equal(cotaEstourou('error 429 Too Many Requests'), true)
  assert.equal(cotaEstourou('arquivo nao encontrado'), false)
})

test('escolherModeloImagem prefere o flash de imagem mais novo e estavel', () => {
  const ids = ['gemini-2.5-flash-image', 'gemini-3-pro-image-preview', 'gemini-3.1-flash-image-preview', 'gemini-3.1-flash-image', 'gemini-2.5-pro', 'imagen-4.0-generate-001']
  assert.equal(escolherModeloImagem(ids), 'gemini-3.1-flash-image')
  assert.equal(escolherModeloImagem(['gemini-2.5-pro']), null)
})

test('escolherModeloImagem so escolhe modelo com preco na tabela', () => {
  // revisao comum do Codex na 5.20: preview fora da tabela passava pela trava de preco e gerava
  assert.equal(escolherModeloImagem(['gemini-3.1-flash-image-preview']), null)
  assert.equal(escolherModeloImagem(['gemini-3-pro-image-preview', 'gemini-2.5-pro']), null)
  assert.equal(escolherModeloImagem(['gemini-nano-banana-2.2', 'gemini-3.1-flash-image']), 'gemini-3.1-flash-image', 'versao nova sem preco fica de fora, a reserva com preco vale')
  assert.equal(escolherModeloImagem(['gemini-3-pro-image-preview'], { 'gemini-3-pro-image-preview': { usd: 0.1 } }), 'gemini-3-pro-image-preview', 'canario: com preco na tabela, entra')
})

test('escolherModeloImagem prefere o nano-banana ao nome antigo nas duas ordens, e o antigo fica de reserva', () => {
  const novo = 'gemini-nano-banana-2.1'
  const antigo = 'gemini-3.1-flash-image'
  assert.equal(escolherModeloImagem([antigo, novo]), novo)
  assert.equal(escolherModeloImagem([novo, antigo]), novo)
  assert.equal(escolherModeloImagem([antigo, 'gemini-3.1-flash-lite-image']), antigo, 'so com o antigo, o antigo segue valendo')
  assert.equal(escolherModeloImagem([novo, 'gemini-2.5-pro']), novo, 'so com o novo, o novo vale')
  const familia = Object.fromEntries(['gemini-nano-banana-2.1', 'gemini-nano-banana-3-preview', 'gemini-nano-banana-2'].map(id => [id, { usd: 0.03 }]))
  assert.equal(escolherModeloImagem(Object.keys(familia), familia), 'gemini-nano-banana-3-preview', 'a versao mais nova da familia vai na frente')
})

test('5.99: com a tabela real, o nano-banana-3 vence o 2.1 nas duas ordens, e o 2.1 segue de reserva', () => {
  const tres = 'gemini-nano-banana-3'
  const dois = 'gemini-nano-banana-2.1'
  assert.ok(PRECO_IMAGEM[tres] && PRECO_IMAGEM[dois], 'canario: os dois na tabela de preco')
  assert.equal(escolherModeloImagem([dois, tres, 'gemini-3.1-flash-image']), tres)
  assert.equal(escolherModeloImagem([tres, dois]), tres)
  assert.equal(escolherModeloImagem([dois, 'gemini-3.1-flash-image']), dois, 'chave sem o 3: o 2.1 vale')
})

test('erroSemModelo: lista sem modelo de imagem fala de faturamento; modelo de imagem de nome desconhecido manda atualizar o kit', () => {
  const semImagem = erroSemModelo(['gemini-2.5-pro', 'gemini-3.7-flash'])
  assert.ok(semImagem.length > 0, 'mensagem vazia')
  assert.ok(semImagem.includes('faturamento') && !semImagem.includes('/atualizar-sabinos'), semImagem)
  const desconhecido = erroSemModelo(['gemini-2.5-pro', 'gemini-9-ultra-image-gen'])
  assert.ok(desconhecido.includes('/atualizar-sabinos') && desconhecido.includes('gemini-9-ultra-image-gen'), desconhecido)
  assert.ok(!desconhecido.includes('faturamento'), desconhecido)
})

test('erroSemModelo: chave que so lista o lite nao manda atualizar o kit, que continua deixando o lite de fora', () => {
  const lite = 'gemini-3.1-flash-lite-image'
  assert.equal(escolherModeloImagem([lite]), null, 'canario: o lite segue fora da escolha')
  const so = erroSemModelo(['gemini-2.5-pro', lite])
  assert.ok(so.length > 0, 'mensagem vazia')
  assert.ok(so.includes(lite) && so.includes('faturamento'), so)
  assert.ok(!so.includes('/atualizar-sabinos'), so)
  const misto = erroSemModelo([lite, 'gemini-9-ultra-image-gen'])
  assert.ok(misto.includes('/atualizar-sabinos') && !misto.includes(lite), misto)
})

test('viaGemini para antes de gastar quando o --preco-usd fica abaixo do preco do modelo que a chave libera', async () => {
  const precoBaixo = PRECO_IMAGEM['gemini-nano-banana-2.1'].usd
  assert.ok(precoBaixo < PRECO_IMAGEM['gemini-3.1-flash-image'].usd, 'canario: o modelo de reserva custa mais')
  const { buscar, urls } = geminiFalso({ respostas: [comImagem, comImagem] })
  const custos = []
  const gravados = []
  const r = await viaGemini(cenas, { chave: 'k', precoUsd: precoBaixo, contexto: 'x', buscar, gravar: (p) => gravados.push(p), registrarCusto: (c) => custos.push(c), esperar: async () => {} })
  assert.ok(urls.length > 0, 'canario: a lista de modelos foi pedida')
  assert.ok(r.parou && r.parou.includes('gemini-3.1-flash-image') && r.parou.includes('--preco-usd'), String(r.parou))
  assert.equal(urls.filter(u => u.includes(':generateContent')).length, 0, 'gerou imagem com o preco errado')
  assert.deepEqual([custos.length, gravados.length, r.custo_usd], [0, 0, 0])
  assert.deepEqual(r.geradas, [])
})

test('viaGemini sem modelo que case: a mensagem segue o motivo', async () => {
  const comLista = (models) => async (url) => {
    if (url.includes('/models?')) return { status: 200, json: async () => ({ models }) }
    throw new Error('nao devia gerar sem modelo')
  }
  const base = { chave: 'k', precoUsd: 0.07, contexto: 'x', gravar: () => {}, registrarCusto: () => {}, esperar: async () => {} }
  await assert.rejects(viaGemini(cenas, { ...base, buscar: comLista([{ name: 'models/gemini-2.5-pro', supportedGenerationMethods: ['generateContent'] }]) }), /faturamento/)
  await assert.rejects(viaGemini(cenas, { ...base, buscar: comLista([{ name: 'models/gemini-nano-cereja-1', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-9-flash-image-x', supportedGenerationMethods: ['generateContent'] }]) }), /atualizar-sabinos/)
})

test('viaGemini passa prazo curto na lista de modelos e longo na geracao', async () => {
  const prazos = []
  const { buscar } = geminiFalso({ respostas: [comImagem] })
  const espiao = async (url, op, extra) => { prazos.push([url.includes('/models?') ? 'lista' : 'gerar', extra?.timeoutMs]); return buscar(url, op) }
  await viaGemini([cenas[0]], { chave: 'k', precoUsd: 0.07, contexto: 'x', buscar: espiao, gravar: () => {}, registrarCusto: () => {}, esperar: async () => {} })
  assert.deepEqual(prazos, [['lista', PRAZO_LISTA_MS], ['gerar', PRAZO_GERAR_MS]])
  assert.equal(PRAZO_LISTA_MS, 30000)
  assert.ok(PRAZO_GERAR_MS > PRAZO_LISTA_MS)
})

test('avisoDePreco: avisa so quando o preco passado fica abaixo do preco do modelo escolhido', () => {
  const tabela = { 'modelo-a': { usd: 0.067, conferido_em: '2026-10-20' } }
  const aviso = avisoDePreco('modelo-a', 0.03, tabela)
  assert.ok(aviso && aviso.includes('modelo-a') && aviso.includes('2026-10-20'), String(aviso))
  assert.equal(avisoDePreco('modelo-a', 0.067, tabela), null)
  assert.equal(avisoDePreco('modelo-fora', 0.001, tabela), null)
  for (const [id, p] of Object.entries(PRECO_IMAGEM)) {
    assert.equal(escolherModeloImagem([id]), id, `${id} da tabela de preco nao e escolhido pelo script`)
    assert.ok(p.usd > 0 && /^\d{4}-\d{2}-\d{2}$/.test(p.conferido_em), id)
  }
})

test('viaCodex: sandbox de escrita, pasta do projeto, prompt no stdin; confere o disco', async () => {
  const vistos = []
  let gerado = false
  const r = await viaCodex(cenas, {
    raiz: RAIZ_FALSA,
    executar: (cmd, args, op) => { vistos.push({ cmd, args, op }); gerado = true; return { status: 0, stdout: 'ok', stderr: '' } },
    carimbo: (p) => (p === cenas[0].out && gerado) ? 1 : null,
  })
  assert.deepEqual(vistos[0].args, ['exec', '--skip-git-repo-check', '--sandbox', 'workspace-write', '-'])
  assert.equal(vistos[0].op.cwd, RAIZ_FALSA)
  assert.ok(vistos[0].op.input.includes('bancada de madeira clara'))
  assert.deepEqual(r.geradas, [cenas[0].out])
  assert.deepEqual(r.faltaram, [cenas[1].out])
  assert.equal(r.cota_estourada, false)
  assert.equal(r.custo_usd, 0)
})

test('viaCodex: cota estourada aparece no resultado', async () => {
  const r = await viaCodex(cenas, { raiz: RAIZ_FALSA, executar: () => ({ status: 1, stdout: '', stderr: 'usage limit reached' }), carimbo: () => null })
  assert.equal(r.cota_estourada, true)
  assert.equal(r.faltaram.length, 2)
})

test('viaCodex recusa saida fora da pasta do projeto antes de chamar', async () => {
  let chamou = false
  await assert.rejects(viaCodex([{ out: join('/home', 'outro', 'x.png'), descricao: 'x' }], { raiz: RAIZ_FALSA, executar: () => { chamou = true }, carimbo: () => null }), /dentro da pasta do projeto/)
  assert.equal(chamou, false)
})

test('viaCodex: arquivo que ja existia antes e nao mudou de carimbo conta como nao gerado, mesmo presente no disco', async () => {
  const r = await viaCodex(cenas, {
    raiz: RAIZ_FALSA,
    executar: () => ({ status: 1, stdout: '', stderr: 'usage limit reached' }),
    carimbo: (p) => p === cenas[0].out ? 1000 : null,
  })
  assert.deepEqual(r.faltaram, [cenas[0].out, cenas[1].out])
  assert.deepEqual(r.geradas, [])
  assert.equal(r.cota_estourada, true)
})

// 5.25, tarefa 3b: o codex que passa do prazo no Windows sai inteiro, nunca orfao gastando cota
test('viaCodex: estouro do prazo no Windows derruba a arvore do codex e o recado chega no resultado', async () => {
  const derrubados = []
  const prazos = []
  const filho = new EventEmitter()
  filho.pid = 777
  filho.stdout = new EventEmitter()
  filho.stderr = new EventEmitter()
  filho.stdin = { on() {}, end() {} }
  filho.kill = () => { setImmediate(() => filho.emit('close', null)) }
  const r = await viaCodex(cenas, {
    raiz: RAIZ_FALSA,
    executar: (c, a, op) => { prazos.push(op.timeout); return rodarComPrazo(c, a, { ...op, timeout: 30 }, { plataforma: 'win32', subir: () => filho, encerrar: pid => derrubados.push(pid) }) },
    carimbo: () => null,
  })
  assert.deepEqual(prazos, [20 * 60 * 1000], 'canario: o prazo de 20 min chegou ao executor')
  assert.deepEqual(derrubados, [777])
  assert.match(r.erro ?? '', /^o codex passou de 0 s sem terminar e foi encerrado/)
  assert.deepEqual(r.faltaram, [cenas[0].out, cenas[1].out])
})

function geminiFalso({ respostas }) {
  const urls = []
  const fila = [...respostas]
  const buscar = async (url) => {
    urls.push(url)
    if (url.includes('/models?')) return { status: 200, json: async () => ({ models: [{ name: 'models/gemini-3.1-flash-image', supportedGenerationMethods: ['generateContent'] }] }) }
    const r = fila.shift()
    return { status: r.status, json: async () => r.corpo }
  }
  return { buscar, urls }
}
const comImagem = { status: 200, corpo: { candidates: [{ content: { parts: [{ inlineData: { data: Buffer.from('png').toString('base64') } }] } }] } }

test('viaGemini: escolhe o modelo pela lista, grava, registra custo por imagem', async () => {
  const { buscar, urls } = geminiFalso({ respostas: [comImagem, comImagem] })
  const gravados = []
  const custos = []
  const r = await viaGemini(cenas, { chave: 'k', precoUsd: 0.07, contexto: 'designer kit', buscar, gravar: (p, b) => gravados.push([p, b.toString()]), registrarCusto: (c) => custos.push(c), esperar: async () => {} })
  assert.equal(r.modelo, 'gemini-3.1-flash-image')
  assert.ok(urls[1].includes('models/gemini-3.1-flash-image:generateContent'))
  assert.equal(gravados.length, 2)
  assert.equal(gravados[0][1], 'png')
  assert.equal(custos.length, 2)
  // o em sai do registrador comum (hora local com o fuso); a linha leva a cena pra media do orcamento
  assert.deepEqual(Object.keys(custos[0]).sort(), ['cenas', 'contexto', 'servico', 'usd'])
  assert.equal(custos[0].servico, 'gemini-imagem')
  assert.equal(custos[0].cenas, 1)
  assert.equal(r.custo_usd, 0.14)
})

test('viaGemini leva o video e a reserva da liberacao pra linha de custo', async () => {
  const { buscar } = geminiFalso({ respostas: [comImagem] })
  const custos = []
  await viaGemini([cenas[0]], { chave: 'k', precoUsd: 0.07, contexto: 'x', video: 'reel-1', reserva: 'r-1', buscar, gravar: () => {}, registrarCusto: (c) => custos.push(c), esperar: async () => {} })
  assert.equal(custos[0].video, 'reel-1')
  assert.equal(custos[0].reserva, 'r-1')
})

test('viaGemini: 429 espera e tenta de novo; resposta sem imagem nao cobra', async () => {
  const semImagem = { status: 200, corpo: { candidates: [{ content: { parts: [{ text: 'nao consigo' }] } }] } }
  const { buscar } = geminiFalso({ respostas: [{ status: 429, corpo: {} }, comImagem, semImagem] })
  const esperas = []
  const custos = []
  const r = await viaGemini(cenas, { chave: 'k', precoUsd: 0.07, contexto: 'x', buscar, gravar: () => {}, registrarCusto: (c) => custos.push(c), esperar: async (ms) => esperas.push(ms) })
  assert.equal(esperas.length, 1)
  assert.deepEqual(r.geradas, [cenas[0].out])
  assert.deepEqual(r.faltaram, [cenas[1].out])
  assert.equal(custos.length, 1)
})

test('viaCodex e viaGemini levam o uso de video ate o prompt', async () => {
  let entrada = ''
  await viaCodex(cenas, { raiz: RAIZ_FALSA, uso: 'video', executar: (c, a, op) => { entrada = op.input; return { status: 0, stdout: '', stderr: '' } }, carimbo: () => null })
  assert.ok(entrada.includes('fundo verde'), 'viaCodex')
  const corpos = []
  const { buscar } = geminiFalso({ respostas: [comImagem, comImagem] })
  const espiao = async (url, op) => { if (op?.body) corpos.push(op.body); return buscar(url, op) }
  await viaGemini(cenas, { chave: 'k', precoUsd: 0.07, contexto: 'x', uso: 'video', buscar: espiao, gravar: () => {}, registrarCusto: () => {}, esperar: async () => {} })
  assert.equal(corpos.length, 2, 'canario: o Gemini falso recebeu as duas cenas')
  assert.ok(corpos.every(c => c.includes('fundo verde')), 'viaGemini')
})

test('item 14: cenario de video pede imagem vertical 9:16 no Gemini e no prompt; o de anuncio segue 1:1', async () => {
  const proporcao = async (uso) => {
    const corpos = []
    const { buscar } = geminiFalso({ respostas: [comImagem] })
    const espiao = async (url, op) => { if (op?.body) corpos.push(JSON.parse(op.body)); return buscar(url, op) }
    await viaGemini([cenas[0]], { chave: 'k', precoUsd: 0.07, contexto: 'x', uso, buscar: espiao, gravar: () => {}, registrarCusto: () => {}, esperar: async () => {} })
    assert.equal(corpos.length, 1, 'canario: o Gemini falso recebeu a cena')
    return corpos[0].generationConfig?.imageConfig?.aspectRatio
  }
  assert.equal(await proporcao(undefined), '1:1', 'o cenario de anuncio deixou de ser quadrado')
  assert.equal(await proporcao('video'), '9:16', 'o Gemini recebe pedido quadrado pro fundo de video vertical')
  const p = montarPrompt(cenas, { uso: 'video' })
  assert.ok(p.includes('9:16') && !p.includes('1:1'), 'o prompt de video (o do Codex tambem) ainda pede imagem quadrada')
  assert.ok(montarPrompt(cenas).includes('1:1'), 'canario: o prompt de anuncio segue pedindo 1:1')
})

test('5.103 D6: imagem do carrossel sai 4:5 no Gemini e no prompt, sem texto, sem centro vazio e sem fotorrealista fixo', async () => {
  const corpos = []
  const { buscar } = geminiFalso({ respostas: [comImagem] })
  const espiao = async (url, op) => { if (op?.body) corpos.push(JSON.parse(op.body)); return buscar(url, op) }
  await viaGemini([cenas[0]], { chave: 'k', precoUsd: 0.07, contexto: 'x', uso: 'carrossel', buscar: espiao, gravar: () => {}, registrarCusto: () => {}, esperar: async () => {} })
  assert.equal(corpos.length, 1, 'canario: o Gemini falso recebeu a cena')
  assert.equal(corpos[0].generationConfig.imageConfig.aspectRatio, '4:5')
  const p = montarPrompt(cenas, { uso: 'carrossel' })
  assert.ok(p.includes('4:5') && p.includes('carrossel') && p.includes('NENHUM texto'))
  assert.ok(!p.includes('VAZIO') && !p.includes('foto de anuncio') && !p.includes('fotorrealista'), 'o prompt do carrossel herdou regra do anuncio')
  assert.ok(p.includes('mesa de cozinha'))
  let entrada = ''
  await viaCodex(cenas, { raiz: RAIZ_FALSA, uso: 'carrossel', executar: (c, a, op) => { entrada = op.input; return { status: 0, stdout: '', stderr: '' } }, carimbo: () => null })
  assert.ok(entrada.includes('slide de carrossel'), 'viaCodex')
})

test('viaGemini: erro no meio do lote nao perde o que ja foi gerado e pago, e a funcao nao rejeita', async () => {
  let chamadasGenerate = 0
  const buscar = async (url) => {
    if (url.includes('/models?')) return { status: 200, json: async () => ({ models: [{ name: 'models/gemini-3.1-flash-image', supportedGenerationMethods: ['generateContent'] }] }) }
    chamadasGenerate++
    if (chamadasGenerate === 2) throw new Error('rede caiu no meio do lote')
    return { status: 200, json: async () => comImagem.corpo }
  }
  const custos = []
  const original = console.error
  const erros = []
  console.error = (...a) => erros.push(a.join(' '))
  try {
    const r = await viaGemini(cenas, { chave: 'k', precoUsd: 0.07, contexto: 'x', buscar, gravar: () => {}, registrarCusto: (c) => custos.push(c), esperar: async () => {} })
    assert.deepEqual(r.geradas, [cenas[0].out])
    assert.deepEqual(r.faltaram, [cenas[1].out])
    assert.equal(custos.length, 1)
    assert.ok(erros.some(l => l.includes(cenas[1].out) && l.includes('rede caiu no meio do lote')))
  } finally {
    console.error = original
  }
})

test('viaGemini: falha ao registrar o custo nao devolve a imagem ja gerada e paga pra fila', async () => {
  const { buscar } = geminiFalso({ respostas: [comImagem, comImagem] })
  const gravados = []
  const original = console.error
  const erros = []
  console.error = (...a) => erros.push(a.join(' '))
  try {
    const r = await viaGemini(cenas, {
      chave: 'k', precoUsd: 0.07, contexto: 'x', buscar,
      gravar: (p, b) => gravados.push([p, b.toString()]),
      registrarCusto: () => { throw new Error('disco cheio') },
      esperar: async () => {},
    })
    assert.deepEqual(r.geradas, [cenas[0].out, cenas[1].out])
    assert.deepEqual(r.faltaram, [])
    assert.equal(gravados.length, 2)
    assert.equal(r.custo_usd, 0.14)
    assert.ok(erros.some(l => l.includes(cenas[0].out) && l.includes('disco cheio')))
  } finally {
    console.error = original
  }
})

test('viaGemini: resposta paga que nao consegue ser salva ainda registra o custo e avisa', async () => {
  const { buscar } = geminiFalso({ respostas: [comImagem, comImagem] })
  const custos = []
  const original = console.error
  const erros = []
  console.error = (...a) => erros.push(a.join(' '))
  try {
    const r = await viaGemini(cenas, {
      chave: 'k', precoUsd: 0.07, contexto: 'x', buscar,
      gravar: (p) => { if (p === cenas[0].out) throw new Error('sem permissao na pasta') },
      registrarCusto: (c) => custos.push(c),
      esperar: async () => {},
    })
    assert.deepEqual(r.faltaram, [cenas[0].out])
    assert.deepEqual(r.geradas, [cenas[1].out])
    assert.equal(custos.length, 2)
    assert.equal(r.custo_usd, 0.14)
    assert.ok(erros.some(l => l.includes(cenas[0].out) && l.includes('paga') && l.includes('sem permissao na pasta')))
  } finally {
    console.error = original
  }
})

test('viaGemini: resposta fora do 200 fala o status e a mensagem da API', async () => {
  const negado = { status: 403, corpo: { error: { message: 'API key not valid' } } }
  const { buscar } = geminiFalso({ respostas: [negado, { status: 400, corpo: {} }] })
  const original = console.error
  const erros = []
  console.error = (...a) => erros.push(a.join(' '))
  try {
    const r = await viaGemini(cenas, { chave: 'k', precoUsd: 0.07, contexto: 'x', buscar, gravar: () => {}, registrarCusto: () => {}, esperar: async () => {} })
    assert.deepEqual(r.faltaram, [cenas[0].out, cenas[1].out])
    assert.ok(erros.length > 0, 'nenhuma linha de erro saiu')
    assert.ok(erros.some(l => l.includes(`[gemini] ${cenas[0].out}: HTTP 403`) && l.includes('API key not valid')))
    assert.ok(erros.some(l => l.includes(`[gemini] ${cenas[1].out}: HTTP 400`)))
  } finally {
    console.error = original
  }
})

// A casca de linha de comando e a trava do dinheiro: os testes abaixo rodam o script de
// verdade, sem chave, e provam a ordem das travas (limite e "pode ir" antes da chave, chave
// antes da rede). Dentro do kit nao pode existir .env nem configuracao do aluno.
const SCRIPT = fileURLToPath(new URL('./gerar-cenario.mjs', import.meta.url))

function rodarCli(args, n) {
  if (existsSync(CAMINHO_ENV)) assert.fail(`existe um .env em ${CAMINHO_ENV}: este teste nao roda com chave de verdade por perto. Tire o arquivo e rode de novo.`)
  if (existsSync(CAMINHO_CONFIG)) assert.fail(`existe ${CAMINHO_CONFIG}: o teste precisa do limite padrao de 2 dolares. Tire o arquivo e rode de novo.`)
  const pasta = mkdtempSync(join(tmpdir(), 'gerar-cenario-cli-'))
  try {
    const lista = Array.from({ length: n }, (_, i) => ({ out: join(pasta, `c${i}.png`), descricao: 'bancada clara' }))
    const arquivo = join(pasta, 'cenas.json')
    writeFileSync(arquivo, JSON.stringify(lista))
    const env = { ...process.env }
    delete env.GEMINI_API_KEY
    const r = spawnSync(process.execPath, [SCRIPT, '--degrau', 'gemini', '--cenas', arquivo, ...args], { cwd: pasta, env, encoding: 'utf8', timeout: 30000 })
    return { status: r.status, stdout: r.stdout || '', stderr: r.stderr || '' }
  } finally {
    rmSync(pasta, { recursive: true, force: true })
  }
}

test('CLI gemini: sem --autorizado para com saida 3 antes de gastar', () => {
  const r = rodarCli(['--preco-usd', '0.05'], 1)
  assert.equal(r.status, 3, r.stderr)
  assert.ok(r.stdout.trim().length > 0, 'saida vazia')
  const j = JSON.parse(r.stdout)
  assert.ok(j.parou && j.parou.includes('pode ir'))
  assert.equal(j.estimativa_usd, 0.05)
})

test('CLI gemini: acima do limite para com saida 3 mesmo autorizado, antes de olhar a chave', () => {
  const r = rodarCli(['--preco-usd', '1', '--autorizado'], 5)
  assert.equal(r.status, 3, r.stderr)
  assert.ok(r.stdout.trim().length > 0, 'saida vazia')
  const j = JSON.parse(r.stdout)
  assert.ok(j.parou && j.parou.includes('limite_gasto_usd'))
  assert.equal(j.estimativa_usd, 5)
  assert.ok(!r.stderr.includes('GEMINI_API_KEY'))
})

test('CLI gemini: dentro do limite e autorizado, sem chave, sai 2 sem chamar a rede', () => {
  const r = rodarCli(['--preco-usd', '0.05', '--autorizado'], 1)
  assert.equal(r.status, 2, r.stderr)
  assert.ok(r.stderr.includes('falta GEMINI_API_KEY'))
  assert.equal(r.stdout.trim(), '')
})

test('CLI: --uso com valor desconhecido sai 2 com a mensagem de uso', () => {
  const r = rodarCli(['--uso', 'reels', '--preco-usd', '0.05'], 1)
  assert.equal(r.status, 2, r.stderr)
  assert.ok(r.stderr.includes('--uso video|anuncio'), r.stderr)
})

test('codigoDeSaida: parou vale 3 mesmo com cena faltando, faltou vale 1, tudo gerado vale 0', () => {
  const parou = 'precisa do pode ir da pessoa'
  const tabela = [
    [{ parou, faltaram: [] }, 3],
    [{ parou, faltaram: ['a'] }, 3],
    [{ faltaram: ['a'] }, 1],
    [{ faltaram: [] }, 0],
  ]
  for (const [r, esperado] of tabela) assert.equal(codigoDeSaida(r), esperado, JSON.stringify(r))
})

// 5.52 (chat 3, decisao 1): sem o --autorizado, a permissao de gasto escrita libera e o script diz quanto resta
test('main gemini: sem --autorizado e com a permissao de gasto, libera, imprime "foi pela permissao, resta" e grava a conta dela', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'gerar-cenario-permissao-'))
  const original = console.error
  const erros = []
  try {
    mkdirSync(join(raiz, '_contexto'))
    writeFileSync(join(raiz, '_contexto', 'orcamento.md'), '```orcamento\norcamento_mes_usd: 10\n```\n')
    writeFileSync(join(raiz, '_contexto', 'autonomia.md'), '```autonomia\narea: gasto-ia\npode: gastar\nteto: 1 USD dia\n```\n')
    const arquivo = join(raiz, 'cenas.json')
    writeFileSync(arquivo, JSON.stringify([{ out: join(raiz, 'c0.png'), descricao: 'bancada clara' }]))
    console.error = (...a) => erros.push(a.join(' '))
    // sem chave: para depois da liberacao, antes da rede
    await main(['--degrau', 'gemini', '--cenas', arquivo, '--preco-usd', '0.05'], { raiz, ler: () => ({}) })
    console.error = original
    assert.equal(process.exitCode, 2, erros.join(' | '))
    assert.ok(erros.some(l => /\[permissao\] foi pela permissao .*resta US\$ 0\.95 de US\$ 1\.00 no dia/.test(l)), erros.join(' | '))
    // Codex comum (5.52, chat 3): parou antes da rede, nada cobrou, e a reserva fechada devolve o teto
    const linhas = readFileSync(join(raiz, 'dados', 'permissao-gastos.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l))
    assert.equal(linhas.length, 2)
    assert.deepEqual([linhas[1].devolucao, linhas[1].reserva, linhas[1].usd], [true, linhas[0].reserva, 0.05])
    erros.length = 0
    console.error = (...a) => erros.push(a.join(' '))
    await main(['--degrau', 'gemini', '--cenas', arquivo, '--preco-usd', '0.05'], { raiz, ler: () => ({}) })
    console.error = original
    assert.ok(erros.some(l => /resta US\$ 0\.95 de US\$ 1\.00 no dia/.test(l)), 'a segunda tentativa acha o teto inteiro: ' + erros.join(' | '))
  } finally {
    console.error = original
    process.exitCode = 0
    rmSync(raiz, { recursive: true, force: true })
  }
})

// Codex comum (5.52, chat 3, segunda volta): o POST que lanca (ECONNRESET depois de sair) pode ter cobrado
test('main gemini: POST da geracao que lanca e cobranca incerta, segura a reserva aberta e nao devolve o teto da permissao', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'gerar-cenario-incerta-'))
  const original = console.error
  const erros = []
  let posts = 0
  const buscar = async (url, op = {}) => {
    if (url.includes('/models?')) return { status: 200, json: async () => ({ models: [{ name: 'models/gemini-3.1-flash-image', supportedGenerationMethods: ['generateContent'] }] }) }
    if (op.method === 'POST') { posts++; throw Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' }) }
    throw new Error('url inesperada ' + url)
  }
  try {
    mkdirSync(join(raiz, '_contexto'))
    writeFileSync(join(raiz, '_contexto', 'orcamento.md'), '```orcamento\norcamento_mes_usd: 10\n```\n')
    writeFileSync(join(raiz, '_contexto', 'autonomia.md'), '```autonomia\narea: gasto-ia\npode: gastar\nteto: 1 USD dia\n```\n')
    const arquivo = join(raiz, 'cenas.json')
    writeFileSync(arquivo, JSON.stringify([{ out: join(raiz, 'c0.png'), descricao: 'bancada clara' }]))
    console.error = (...a) => erros.push(a.join(' '))
    await main(['--degrau', 'gemini', '--cenas', arquivo, '--preco-usd', '0.5'], { raiz, ler: () => ({ GEMINI_API_KEY: 'k' }), buscar })
    console.error = original
    assert.equal(posts, 1, 'canario: o POST rodou e lancou: ' + erros.join(' | '))
    const linhas = readFileSync(join(raiz, 'dados', 'permissao-gastos.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l))
    assert.equal(linhas.length, 1, 'sem linha de devolucao')
    assert.equal(JSON.parse(readFileSync(join(raiz, 'dados', 'orcamento-reservas.json'), 'utf8')).length, 1, 'a reserva ficou aberta')
    assert.ok(erros.some(l => /ficou aberta/.test(l)), erros.join(' | '))
  } finally {
    console.error = original
    process.exitCode = 0
    rmSync(raiz, { recursive: true, force: true })
  }
})
