// Testes da coleta da conta. API do Mercado Livre e do Bling falsas, sem espera.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pedacos, idsDaConta, itensDaConta, atributosDoBulk, LOTE_BULK, CAMPOS, visitasDaJanela, vendasDaJanela, enriquecerQualidade, notasDeQualidade, skuDoItem, custoDoBling, coletar } from './coletar.mjs'
import { argumentos, snapshotAnterior } from './rodar.mjs'

const nada = async () => {}

test('pedacos divide a lista no tamanho pedido', () => {
  assert.deepEqual(pedacos([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]])
  assert.deepEqual(pedacos([], 20), [])
})

test('idsDaConta segue o scroll ate a lista acabar', async () => {
  const get = async c => (c.includes('scroll_id=s2') ? { results: ['c'], scroll_id: 's3' } : c.includes('scroll_id=s3') ? { results: [], scroll_id: 's4' } : { results: ['a', 'b'], scroll_id: 's2' })
  assert.deepEqual(await idsDaConta(1, get), ['a', 'b', 'c'])
})

test('idsDaConta devolve cada id uma vez so, na ordem em que veio', async () => {
  // o scan ja devolveu id repetido numa conta real, e o /items/bulk recusa o lote com 400
  // fora da ordem alfabetica, pra ordenar no lugar de manter a ordem reprovar
  const paginas = [{ results: ['c', 'a'], scroll_id: 's1' }, { results: ['a', 'b', 'c'], scroll_id: 's2' }, { results: [] }]
  let i = 0
  const get = async () => paginas[i++]
  assert.deepEqual(await idsDaConta(1, get), ['c', 'a', 'b'])
})

// bulk falso: responde como o /items/bulk medido em 2026-12-09 e recusa o lote com id repetido ou acima de 50
function bulkFalso(respostas = {}) {
  const chamadas = []
  const get = async c => {
    chamadas.push(c)
    const ids = new URL(c, 'https://x').searchParams.get('ids').split(',')
    if (new Set(ids).size !== ids.length) throw Object.assign(new Error('400 Duplicate item id'), { status: 400 })
    if (ids.length > 50) throw Object.assign(new Error('400 Too many IDs'), { status: 400 })
    return ids.map(id => respostas[id] ?? { id, status_code: 200, body: { id, status: 'active' } })
  }
  return { chamadas, get }
}

test('itensDaConta le pelo /items/bulk com id e status_code na raiz e cada campo com body.', async () => {
  const api = bulkFalso()
  await itensDaConta(['MLB1', 'MLB2'], api.get, nada, 'id,title,price')
  assert.equal(api.chamadas.length, 1)
  assert.equal(api.chamadas[0], '/items/bulk?ids=MLB1,MLB2&attributes=id,status_code,body.id,body.title,body.price')
  assert.equal(atributosDoBulk(CAMPOS).split(',').length, CAMPOS.split(',').length + 2)
  assert.ok(atributosDoBulk(CAMPOS).split(',').slice(2).every(c => c.startsWith('body.')))
  assert.ok(!api.chamadas.some(c => c.startsWith('/items?ids=')))
})

test('itensDaConta: id repetido nao vai pro bulk', async () => {
  const api = bulkFalso()
  const itens = await itensDaConta(['MLB3', 'MLB1', 'MLB3', 'MLB2', 'MLB1'], api.get, nada)
  assert.deepEqual(itens.map(i => i.id), ['MLB3', 'MLB1', 'MLB2'])
  assert.equal(api.chamadas.length, 1)
  assert.match(api.chamadas[0], /ids=MLB3,MLB1,MLB2&/)
  // repetido em lotes diferentes (posicao 0 e 20): tira repeticao da lista inteira, nao so dentro do lote
  const ids = Array.from({ length: 20 }, (_, i) => `MLB${i + 1}`).concat('MLB1')
  const api2 = bulkFalso()
  const itens2 = await itensDaConta(ids, api2.get, nada)
  assert.equal(itens2.filter(i => i.id === 'MLB1').length, 1)
  assert.equal(itens2.length, 20)
  assert.equal(api2.chamadas.length, 1)
})

test('itensDaConta: so entra o elemento com status_code 200, e o code antigo sozinho nao vale', async () => {
  const api = bulkFalso({
    MLB2: { id: 'MLB2', status_code: 404, error: 'not_found' },
    MLB3: { id: 'MLB3', status_code: 403, body: { id: 'MLB3', status: 'active' } },
    MLB4: { code: 200, body: { id: 'MLB4', status: 'active' } },
    MLB5: {},
  })
  const itens = await itensDaConta(['MLB1', 'MLB2', 'MLB3', 'MLB4', 'MLB5'], api.get, nada)
  assert.deepEqual(itens.map(i => i.id), ['MLB1'])
})

test('itensDaConta: lista acima do lote se divide em chamadas de ate 20', async () => {
  assert.equal(LOTE_BULK, 20)
  const ids = Array.from({ length: 45 }, (_, i) => `MLB${i + 1}`)
  const api = bulkFalso()
  const itens = await itensDaConta(ids, api.get, nada)
  assert.equal(itens.length, 45)
  const tamanhos = api.chamadas.map(c => new URL(c, 'https://x').searchParams.get('ids').split(',').length)
  assert.deepEqual(tamanhos, [20, 20, 5])
  assert.deepEqual(await itensDaConta([], bulkFalso().get, nada), [])
})

test('visitas: lote que falha vai item por item, e o que falha de novo fica null', async () => {
  const get = async c => {
    if (c.startsWith('/items/visits')) throw new Error('500')
    if (c.includes('/b/')) throw new Error('404')
    return { total_visits: 12 }
  }
  const r = await visitasDaJanela(['a', 'b'], get, 30, new Date(2026, 8, 23, 12), nada)
  assert.deepEqual(r.mapa, { a: 12, b: null })
  assert.deepEqual(r.janela, { de: '2026-08-24', ate: '2026-09-23', dias: 30 })
})

test('vendas somam quantidade por anuncio e pulam pedido cancelado', async () => {
  const get = async () => ({ paging: { total: 3 }, results: [
    { status: 'paid', order_items: [{ item: { id: 'a' }, quantity: 2 }] },
    { status: 'cancelled', order_items: [{ item: { id: 'a' }, quantity: 9 }] },
    { status: 'paid', order_items: [{ item: { id: 'b' }, quantity: 1 }, { item: { id: 'a' }, quantity: 1 }] },
  ] })
  assert.deepEqual(await vendasDaJanela(1, get, 30, new Date(), nada), { porItem: { a: 3, b: 1 }, pedidos: 2, dias: 30 })
})

test('qualidade le a descricao do catalogo quando o anuncio e de catalogo, e aponta obrigatorio faltando', async () => {
  const get = async c => {
    if (c.startsWith('/categories/')) return [{ id: 'BRAND', name: 'Marca', tags: { required: true } }, { id: 'COLOR', name: 'Cor', tags: {} }]
    if (c.startsWith('/products/')) return { short_description: { content: 'x'.repeat(40) } }
    return { plain_text: 'y'.repeat(500) }
  }
  const itens = [{ id: 'a', category_id: 'C1', attributes: [] }, { id: 'b', category_id: 'C1', catalog_listing: true, catalog_product_id: 'P1', attributes: [{ id: 'BRAND', value_name: 'Sem marca' }] }]
  await enriquecerQualidade(itens, get, nada)
  assert.deepEqual([itens[0]._descricao_len, itens[0]._descricao_origem, itens[0]._obrigatorios_faltando], [500, 'item', ['Marca']])
  assert.deepEqual([itens[1]._descricao_len, itens[1]._descricao_origem, itens[1]._obrigatorios_faltando], [40, 'catalogo', []])
})

test('custo do Bling casa pelo SKU e conta quem ficou sem', async () => {
  assert.equal(skuDoItem({ attributes: [{ id: 'SELLER_SKU', value_name: 'LOJA-DOC-001' }] }), 'LOJA-DOC-001')
  const req = async (m, c, { query }) => ({ data: query.codigo === 'LOJA-DOC-001' ? [{ id: 5, precoCusto: '30.00' }] : query.codigo === 'LOJA-DOC-002' ? [{ id: 6, precoCusto: 0 }] : [] })
  const itens = [{ seller_custom_field: 'LOJA-DOC-001' }, { seller_custom_field: 'LOJA-DOC-002' }, { seller_custom_field: 'OUTRO' }, {}]
  assert.deepEqual(await custoDoBling(itens, req, nada), { casados: 1, semCusto: 1, semSku: 2, erros: 0 })
  assert.equal(itens[0]._custo, 30)
})

test('erro do Bling conta em erros, nao em semSku', async () => {
  const req = async (m, c, { query }) => { if (query.codigo === 'LOJA-DOC-001') throw new Error('Bling fora'); return { data: [] } }
  const itens = [{ seller_custom_field: 'LOJA-DOC-001' }, { seller_custom_field: 'LOJA-DOC-001' }, { seller_custom_field: 'OUTRO' }]
  assert.deepEqual(await custoDoBling(itens, req, nada), { casados: 0, semCusto: 0, semSku: 1, erros: 2 })
})

test('coletar exige a conta e monta os totais', async () => {
  await assert.rejects(coletar({ get: async () => ({}), uid: null }), /ML_USER_ID/)
  const get = async c => {
    if (c.includes('/items/search')) return { results: ['a', 'b'] }
    if (c.startsWith('/items/bulk?ids=')) return [{ id: 'a', status_code: 200, body: { id: 'a', status: 'active' } }, { id: 'b', status_code: 200, body: { id: 'b', status: 'paused' } }]
    if (c.startsWith('/items/visits')) return [{ item_id: 'a', total_visits: 3 }]
    if (c.startsWith('/orders/search')) return { paging: { total: 0 }, results: [] }
    if (c.startsWith('/users/')) return { seller_reputation: { level_id: '5_green' } }
    if (c.startsWith('/seller-promotions')) throw new Error('403')
    return {}
  }
  const s = await coletar({ get, uid: 1, dormir: nada, agora: new Date(2026, 8, 23, 12) })
  assert.deepEqual(s.totais, { itens: 2, ativos: 1, pausados: 1, encerrados: 0 })
  assert.equal(s.data, '2026-09-23')
  assert.match(s.promocoes.erro, /403/)
})

test('rodar: argumentos e a foto anterior de outro dia', () => {
  assert.deepEqual(argumentos([]), { dias: 30, semKeywords: false })
  assert.throws(() => argumentos(['--dias', '0']), /1 a 90/)
  const pasta = mkdtempSync(join(tmpdir(), 'aud-'))
  try {
    assert.equal(snapshotAnterior(join(pasta, 'nao-existe'), '2026-09-23'), null)
    writeFileSync(join(pasta, '2026-09-16.json'), JSON.stringify({ data: '2026-09-16' }))
    writeFileSync(join(pasta, '2026-09-23.json'), JSON.stringify({ data: '2026-09-23' }))
    assert.equal(snapshotAnterior(pasta, '2026-09-23').data, '2026-09-16')
  } finally {
    rmSync(pasta, { recursive: true, force: true })
  }
})

test('5.106: nota de qualidade so dos ativos, com as pendencias que o ML aponta; a que falha fica sem nota', async () => {
  const itens = [{ id: 'MLB1', status: 'active' }, { id: 'MLB2', status: 'paused' }, { id: 'MLB3', status: 'active' }]
  const pedidos = []
  const get = async c => {
    pedidos.push(c)
    if (c.includes('MLB3')) throw new Error('404')
    return { score: 69, level: 'good', buckets: [{ variables: [{ rules: [
      { status: 'PENDING', wordings: { title: 'Adicione um video.' } }, { status: 'COMPLETED', wordings: { title: 'Fotos ok.' } }, { status: 'PENDING', wordings: { title: 'Adicione um video.' } }] }] }] }
  }
  await notasDeQualidade(itens, get, async () => {})
  assert.deepEqual(pedidos, ['/item/MLB1/performance', '/item/MLB3/performance'])
  assert.deepEqual(itens[0]._qualidade, { nota: 0.69, pendencias: ['Adicione um video.'] })
  assert.equal(itens[1]._qualidade, undefined)
  assert.equal(itens[2]._qualidade, null)
})
