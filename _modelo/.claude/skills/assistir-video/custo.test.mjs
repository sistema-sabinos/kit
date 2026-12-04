// Testes do custo do /assistir-video. Sem rede e sem gravar no projeto: pasta temporaria.
// Rodar: node --test custo.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { tokensDaResposta, linhaDeCusto, registrarCusto, PRECOS, dataLocal, escolherModelo, TOKENS_POR_SEGUNDO, LIMITE_FAIXA, MINUTOS_FAIXA } from './custo.mjs'

test('raciocinio do modelo entra como saida, porque o Google cobra como saida', () => {
  assert.deepEqual(tokensDaResposta({ promptTokenCount: 1000, candidatesTokenCount: 200, thoughtsTokenCount: 300 }), { entrada: 1000, saida: 500 })
  assert.deepEqual(tokensDaResposta(undefined), { entrada: 0, saida: 0 })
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

test('5.90 escolha: com a lista de hoje fica o marcado padrao, e a familia 4 com preco nao vira escolha', () => {
  const r = escolherModelo(HOJE)
  assert.equal(r.modelo, 'gemini-3.1-pro-preview')
  assert.equal(r.recusa, null)
  assert.equal(PRECOS['gemini-3.1-pro-preview'].marca, 'padrao')
  assert.ok(['gemini-4-carbon', 'gemini-4-neon', 'gemini-4-hydrogen'].every((id) => PRECOS[id] && !PRECOS[id].marca), 'familia 4 so com preco')
  assert.ok(Object.values(PRECOS).every((p) => p.conferido_em === '2026-12-04'))
})

test('5.90 escolha: --barato fica com o marcado barato; sem ele na lista recusa em vez de cair no mais caro', () => {
  assert.equal(escolherModelo(HOJE, { barato: true }).modelo, 'gemini-3.8-flash')
  // lista do Codex: sem o 3.8, o --barato nao pode virar o Pro (a trava liberou pela estimativa do Flash)
  const so = escolherModelo(['gemini-3.6-flash', 'gemini-3.1-pro-preview'], { barato: true })
  assert.equal(so.modelo, null)
  assert.match(so.recusa, /o modelo barato da tabela \(gemini-3\.8-flash\) não está disponível na sua chave/)
  assert.match(so.recusa, /custa mais/)
  assert.match(so.recusa, /Nada foi gasto/)
})

test('5.90 escolha: sem o padrao na lista, cair pro barato (mais barato) segue com aviso', () => {
  const r = escolherModelo(['gemini-3.8-flash', 'gemini-2.5-pro'])
  assert.equal(r.modelo, 'gemini-3.8-flash')
  assert.match(r.avisos.join(' '), /marcado como padrao não está na lista da sua chave; usando o barato/)
})

test('5.90 faixa: os minutos da faixa de 200k saem das constantes', () => {
  assert.equal(LIMITE_FAIXA, 200_000)
  assert.equal(MINUTOS_FAIXA, Math.floor(200_000 / TOKENS_POR_SEGUNDO / 60))
  assert.equal(MINUTOS_FAIXA, 36)
})

test('5.90 escolha: lista sem nenhum marcado recusa, nunca cai no alias sem preco', () => {
  const r = escolherModelo(['gemini-2.5-pro', 'gemini-pro-latest', 'gemini-flash-latest', 'gemini-4-carbon'])
  assert.equal(r.modelo, null)
  assert.match(r.recusa, /nenhum modelo da tabela de preço/)
  assert.match(r.recusa, /Nada foi gasto/)
  // canario: a mesma lista com um marcado escolhe
  assert.equal(escolherModelo(['gemini-pro-latest', 'gemini-3.8-flash']).modelo, 'gemini-3.8-flash')
})

test('5.90 escolha: modelo novo listado e fora da tabela vira aviso; velho, alias e lixo nao', () => {
  const r = escolherModelo([...HOJE, 'gemini-5-xenon', 'gemini-4.2-flash-image'])
  assert.equal(r.avisos.length, 1, r.avisos.join(' | '))
  assert.match(r.avisos[0], /^modelo novo na lista, fora da tabela de preço: /)
  assert.match(r.avisos[0], /gemini-5-xenon/)
  assert.match(r.avisos[0], /gemini-4-argon/, 'argon listado e fora da tabela aparece')
  assert.doesNotMatch(r.avisos[0], /2\.5|latest|image|lite|omni|3\.6/)
  // a familia 4 fora da tabela teria sido pega (o defeito da 5.67)
  const sem4 = Object.fromEntries(Object.entries(PRECOS).filter(([id]) => !id.startsWith('gemini-4')))
  assert.match(escolherModelo(HOJE, { precos: sem4 }).avisos.join(' '), /gemini-4-carbon, gemini-4-neon, gemini-4-hydrogen, gemini-4-argon/)
})

test('5.90 custo: acima de 200 mil tokens de prompt o 3.1 Pro cobra a faixa de cima, abaixo a normal', () => {
  const p = PRECOS['gemini-3.1-pro-preview']
  const abaixo = linhaDeCusto({ modelo: 'gemini-3.1-pro-preview', uso: { promptTokenCount: 200_000, candidatesTokenCount: 1e6 }, contexto: 'c', hoje: '2026-12-04', agora: 'a' })
  assert.equal(abaixo.usd, Math.round((0.2 * p.entrada + p.saida) * 1e6) / 1e6)
  const acima = linhaDeCusto({ modelo: 'gemini-3.1-pro-preview', uso: { promptTokenCount: 200_001, candidatesTokenCount: 1e6 }, contexto: 'c', hoje: '2026-12-04', agora: 'a' })
  assert.equal(acima.usd, Math.round((0.200001 * 4 + 18) * 1e6) / 1e6)
  assert.notEqual(acima.usd, abaixo.usd)
})

test('5.90 a familia 4 com --model explicito sai com custo, sem usd null', () => {
  const l = linhaDeCusto({ modelo: 'gemini-4-carbon', uso: { promptTokenCount: 1e6, candidatesTokenCount: 1e6 }, contexto: 'c', hoje: '2026-12-04', agora: 'a' })
  assert.equal(l.usd, 24)
  assert.equal(TOKENS_POR_SEGUNDO, 91)
})
