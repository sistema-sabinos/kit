// Testes do custo do /assistir-video. Sem rede e sem gravar no projeto: pasta temporaria.
// Rodar: node --test custo.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { tokensDaResposta, linhaDeCusto, registrarCusto, PRECOS, dataLocal, escolherModelo, TOKENS_POR_SEGUNDO, LIMITE_FAIXA } from './custo.mjs'

test('raciocinio do modelo entra como saida, porque o Google cobra como saida', () => {
  assert.deepEqual(tokensDaResposta({ promptTokenCount: 1000, candidatesTokenCount: 200, thoughtsTokenCount: 300 }), { entrada: 1000, saida: 500 })
  assert.deepEqual(tokensDaResposta(undefined), { entrada: 0, saida: 0 })
})

// 5.92 (D10): o uso que a Interactions devolveu de verdade na sonda D-3 da 5.91 (resultados.json, copiado literal)
const USO_INTERACTIONS = { total_tokens: 2390, total_input_tokens: 1188, input_tokens_by_modality: [{ modality: 'text', tokens: 66 }, { modality: 'video', tokens: 1122 }], total_cached_tokens: 0, total_output_tokens: 575, total_tool_use_tokens: 0, total_thought_tokens: 627, initial_input_tokens: 1188 }

test('5.92 uso: le o formato da Interactions (usage) igual ao da generateContent, sem zerar a linha', () => {
  assert.deepEqual(tokensDaResposta(USO_INTERACTIONS), { entrada: 1188, saida: 575 + 627 })
  const l = linhaDeCusto({ modelo: 'gemini-4-hydrogen', uso: USO_INTERACTIONS, contexto: 'c', hoje: '2026-12-06', agora: 'a' })
  assert.equal(l.tokens_entrada, 1188)
  assert.equal(l.tokens_saida, 1202)
  assert.equal(l.usd, Math.round(((1188 * 1.5 + 1202 * 7.5) / 1e6) * 1e6) / 1e6)
  assert.ok(l.usd > 0, 'canario: a linha nao saiu zerada')
})

test('linha no contrato do kit {em, servico, usd, contexto} com o preco da tabela', () => {
  const l = linhaDeCusto({ modelo: 'gemini-3.8-flash', uso: { promptTokenCount: 1e6, candidatesTokenCount: 1e6 }, contexto: 'assistir-video x', hoje: '2026-10-04', agora: '2026-10-04T12:00:00.000Z' })
  assert.equal(l.em, '2026-10-04T12:00:00.000Z')
  assert.equal(l.servico, 'gemini-video')
  assert.equal(l.usd, PRECOS['gemini-3.8-flash'].entrada + PRECOS['gemini-3.8-flash'].saida)
  assert.equal(l.contexto, 'assistir-video x')
  assert.equal(l.tokens_entrada, 1e6)
})

test('depois do fim da promocao vale o preco cheio', () => {
  const l = linhaDeCusto({ modelo: 'gemini-3.8-flash', uso: { promptTokenCount: 1e6 }, contexto: 'c', hoje: '2027-01-02', agora: 'a' })
  assert.equal(l.usd, PRECOS['gemini-3.8-flash'].depois.entrada)
})

test('as 22h do ultimo dia da promocao no Brasil ainda vale a promocao (dia local, nao UTC)', () => {
  const antes = process.env.TZ
  try {
    process.env.TZ = 'America/Sao_Paulo'
    const agora = new Date('2026-12-31T22:00:00-03:00')
    assert.ok(agora.toISOString().startsWith('2027-01-01'), 'canario: em UTC ja virou o ano')
    assert.equal(dataLocal(agora), '2026-12-31')
    const l = linhaDeCusto({ modelo: 'gemini-3.8-flash', uso: { promptTokenCount: 1e6 }, contexto: 'c', hoje: dataLocal(agora), agora: agora.toISOString() })
    assert.equal(l.usd, PRECOS['gemini-3.8-flash'].entrada)
  } finally {
    if (antes === undefined) delete process.env.TZ
    else process.env.TZ = antes
  }
})

test('modelo fora da tabela grava os tokens com usd null e diz por que, nunca inventa preco', () => {
  const l = linhaDeCusto({ modelo: 'gemini-9-pro', uso: { promptTokenCount: 10 }, contexto: 'c', hoje: '2026-10-04', agora: 'a' })
  assert.equal(l.usd, null)
  assert.match(l.nota, /tabela/)
  assert.equal(l.tokens_entrada, 10)
})

test('registrarCusto acrescenta uma linha por chamada em dados/custos.jsonl', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'custo-'))
  try {
    registrarCusto({ em: 'a', servico: 's', usd: 0.1, contexto: 'c' }, raiz)
    registrarCusto({ em: 'b', servico: 's', usd: 0.2, contexto: 'c' }, raiz)
    const linhas = readFileSync(join(raiz, 'dados', 'custos.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)
    assert.equal(linhas.length, 2)
    assert.equal(linhas[1].usd, 0.2)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

// 5.90: a escolha do modelo sai da tabela (marca padrao e barato), nunca do regex nem do alias sem preco
const HOJE = ['gemini-4-carbon', 'gemini-4-neon', 'gemini-4-hydrogen', 'gemini-4-argon', 'gemini-3.8-flash', 'gemini-3.6-flash',
  'gemini-3.1-pro-preview', 'gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-pro-latest', 'gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-omni-1.2-flash']

// 5.92 (D9): padrao no carbon e barato no hydrogen (sonda D-2 da 5.91); as linhas antigas ficam, sem marca, pro --model
test('5.92 escolha: com a lista de hoje fica o carbon (padrao); 3.1 Pro e 3.8 Flash ficam so com preco', () => {
  const r = escolherModelo(HOJE)
  assert.equal(r.modelo, 'gemini-4-carbon')
  assert.equal(r.recusa, null)
  assert.equal(PRECOS['gemini-4-carbon'].marca, 'padrao')
  assert.equal(PRECOS['gemini-4-hydrogen'].marca, 'barato')
  assert.deepEqual(Object.keys(PRECOS).filter((id) => PRECOS[id].marca).sort(), ['gemini-4-carbon', 'gemini-4-hydrogen'])
  assert.ok(['gemini-3.1-pro-preview', 'gemini-3.8-flash', 'gemini-4-neon'].every((id) => PRECOS[id] && !PRECOS[id].marca), 'linhas antigas so com preco')
  assert.ok(['gemini-4-carbon', 'gemini-4-hydrogen'].every((id) => PRECOS[id].conferido_em === '2026-12-06'))
  assert.deepEqual([PRECOS['gemini-4-carbon'].entrada, PRECOS['gemini-4-carbon'].saida], [4, 20])
  assert.deepEqual([PRECOS['gemini-4-hydrogen'].entrada, PRECOS['gemini-4-hydrogen'].saida], [1.5, 7.5])
  // carbon e hydrogen nao tem faixa por tamanho de prompt (pagina de preco de 2026-12-06)
  assert.equal(PRECOS['gemini-4-carbon'].acima_de_200k, undefined)
  assert.equal(PRECOS['gemini-4-hydrogen'].acima_de_200k, undefined)
})

test('5.92 escolha: --barato fica com o hydrogen; sem ele na lista recusa em vez de cair no carbon', () => {
  assert.equal(escolherModelo(HOJE, { barato: true }).modelo, 'gemini-4-hydrogen')
  // sem o barato, o --barato nao pode virar o carbon (a trava liberou pela estimativa do barato)
  const so = escolherModelo(['gemini-3.8-flash', 'gemini-4-carbon'], { barato: true })
  assert.equal(so.modelo, null)
  assert.match(so.recusa, /o modelo barato da tabela \(gemini-4-hydrogen\) não está disponível na sua chave/)
  assert.match(so.recusa, /custa mais/)
  assert.match(so.recusa, /Nada foi gasto/)
})

test('5.92 escolha: sem o padrao na lista, cair pro barato (mais barato) segue com aviso', () => {
  const r = escolherModelo(['gemini-4-hydrogen', 'gemini-3.1-pro-preview', 'gemini-2.5-pro'])
  assert.equal(r.modelo, 'gemini-4-hydrogen')
  assert.match(r.avisos.join(' '), /marcado como padrao não está na lista da sua chave; usando o barato/)
})

// 5.92 (D9): recalibrado pela D-2 (carbon 3.742 tokens em 34 s, uns 110 por segundo)
test('5.92 estimativa: 110 tokens por segundo e o limite da faixa de 200k segue na constante', () => {
  assert.equal(TOKENS_POR_SEGUNDO, 110)
  assert.equal(LIMITE_FAIXA, 200_000)
})

test('5.90 escolha: lista sem nenhum marcado recusa, nunca cai no alias sem preco', () => {
  const r = escolherModelo(['gemini-2.5-pro', 'gemini-pro-latest', 'gemini-flash-latest', 'gemini-3.1-pro-preview', 'gemini-3.8-flash'])
  assert.equal(r.modelo, null)
  assert.match(r.recusa, /nenhum modelo da tabela de preço/)
  assert.match(r.recusa, /Nada foi gasto/)
  // canario: a mesma lista com um marcado escolhe
  assert.equal(escolherModelo(['gemini-pro-latest', 'gemini-4-hydrogen']).modelo, 'gemini-4-hydrogen')
})

test('5.90 escolha: modelo novo listado e fora da tabela vira aviso; velho, alias e lixo nao', () => {
  const r = escolherModelo([...HOJE, 'gemini-5-xenon', 'gemini-4.2-flash-image'])
  assert.equal(r.avisos.length, 1, r.avisos.join(' | '))
  assert.match(r.avisos[0], /^modelo novo na lista, fora da tabela de preço: /)
  assert.match(r.avisos[0], /gemini-5-xenon/)
  assert.match(r.avisos[0], /gemini-4-argon/, 'argon listado e fora da tabela aparece')
  assert.doesNotMatch(r.avisos[0], /2\.5|latest|image|lite|omni|3\.6/)
  // a familia 4 fora de uma tabela com as marcas antigas teria sido pega (o defeito da 5.67)
  const antiga = {
    'gemini-3.1-pro-preview': { ...PRECOS['gemini-3.1-pro-preview'], marca: 'padrao' },
    'gemini-3.8-flash': { ...PRECOS['gemini-3.8-flash'], marca: 'barato' },
  }
  assert.match(escolherModelo(HOJE, { precos: antiga }).avisos.join(' '), /gemini-4-carbon, gemini-4-neon, gemini-4-hydrogen, gemini-4-argon/)
})

test('5.90 custo: acima de 200 mil tokens de prompt o 3.1 Pro cobra a faixa de cima, abaixo a normal', () => {
  const p = PRECOS['gemini-3.1-pro-preview']
  const abaixo = linhaDeCusto({ modelo: 'gemini-3.1-pro-preview', uso: { promptTokenCount: 200_000, candidatesTokenCount: 1e6 }, contexto: 'c', hoje: '2026-12-04', agora: 'a' })
  assert.equal(abaixo.usd, Math.round((0.2 * p.entrada + p.saida) * 1e6) / 1e6)
  const acima = linhaDeCusto({ modelo: 'gemini-3.1-pro-preview', uso: { promptTokenCount: 200_001, candidatesTokenCount: 1e6 }, contexto: 'c', hoje: '2026-12-04', agora: 'a' })
  assert.equal(acima.usd, Math.round((0.200001 * 4 + 18) * 1e6) / 1e6)
  assert.notEqual(acima.usd, abaixo.usd)
})

// 5.92 (Codex comum do plano): a faixa sai da entrada ja normalizada, senao a resposta da Interactions (sem
// promptTokenCount) cobraria a faixa de baixo com 250 mil tokens de prompt
test('5.92 custo: 3.1 Pro com 250.001 tokens de entrada no formato da Interactions cobra a faixa de cima', () => {
  const uso = { ...USO_INTERACTIONS, total_input_tokens: 250_001, total_output_tokens: 1e6, total_thought_tokens: 0 }
  const l = linhaDeCusto({ modelo: 'gemini-3.1-pro-preview', uso, contexto: 'c', hoje: '2026-12-06', agora: 'a' })
  assert.equal(l.tokens_entrada, 250_001, 'canario: a entrada foi lida')
  assert.equal(l.usd, Math.round((0.250001 * 4 + 18) * 1e6) / 1e6)
})

test('5.90 a familia 4 com --model explicito sai com custo, sem usd null', () => {
  const l = linhaDeCusto({ modelo: 'gemini-4-carbon', uso: { promptTokenCount: 1e6, candidatesTokenCount: 1e6 }, contexto: 'c', hoje: '2026-12-04', agora: 'a' })
  assert.equal(l.usd, 24)
})

// 5.110: o Flash-Lite entra so com preco, pro --model; nunca na escolha, nem com o --barato, nem sozinho na lista
test('5.110 flash-lite: com --model sai com custo certo, e a escolha automatica nunca pega ele', () => {
  const id = 'gemini-3.5-flash-lite'
  const l = linhaDeCusto({ modelo: id, uso: { promptTokenCount: 1e6, candidatesTokenCount: 1e6 }, contexto: 'c', hoje: '2026-12-24', agora: 'a' })
  assert.equal(l.usd, 2.8)
  assert.deepEqual([PRECOS[id].entrada, PRECOS[id].saida, PRECOS[id].marca], [0.3, 2.5, undefined])
  assert.ok(HOJE.includes(id), 'canario: a lista da chave traz o flash-lite')
  assert.equal(escolherModelo(HOJE).modelo, 'gemini-4-carbon')
  assert.equal(escolherModelo(HOJE, { barato: true }).modelo, 'gemini-4-hydrogen')
  assert.equal(escolherModelo([id]).modelo, null)
  assert.equal(escolherModelo([id], { barato: true }).modelo, null)
})

test('5.110 SKILL.md: o --lowres nao promete economia em video, nem na familia 4', () => {
  const linha = readFileSync(new URL('./SKILL.md', import.meta.url), 'utf8').split('\n').find((x) => x.startsWith('- `--lowres`'))
  assert.ok(linha, 'canario: a linha do --lowres existe')
  assert.match(linha, /70 tokens por quadro/)
  assert.match(linha, /famílias 3 e 4/)
  assert.doesNotMatch(linha, /não foi medido/)
})
