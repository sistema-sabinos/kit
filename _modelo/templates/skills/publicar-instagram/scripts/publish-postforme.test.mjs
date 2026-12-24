// Testes do Post for Me. Sem rede: fetch falso por URL.
// Rodar: node --test publish-postforme.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const { rodar } = createRequire(import.meta.url)('./publish-postforme.js')

const CHAVE = 'pfm77'
const conta = (id, username, status = 'connected') => ({ id, username, status, platform: 'instagram', access_token: 'tok-' + id })

// paginas: uma lista de contas por pagina, na ordem em que a API devolve
function api(paginas, chamadas) {
  return async (url, op = {}) => {
    const u = new URL(String(url))
    chamadas.push({ url: String(url), metodo: op.method || 'GET', corpo: op.body, cabecalho: op.headers })
    const r = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
    if (u.host !== 'api.postforme.dev' && u.host !== 'envio.teste') throw new Error('host inesperado: ' + u.host)
    if (u.pathname === '/v1/social-accounts') {
      const de = Number(u.searchParams.get('offset') || 0)
      const todas = paginas.flat()
      const tam = paginas[0]?.length || 0
      const data = todas.slice(de, de + tam)
      const resta = de + tam < todas.length
      return r({ data, meta: { total: todas.length, offset: de, limit: tam, next: resta ? `https://api.postforme.dev/v1/social-accounts?offset=${de + tam}` : null } })
    }
    if (u.pathname === '/v1/media/create-upload-url') return r({ upload_url: 'https://envio.teste/1', media_url: 'https://media.teste/1' })
    if (u.host === 'envio.teste') return r({})
    if (u.pathname === '/v1/social-posts') return r({ id: 'sp_1' })
    throw new Error('rota inesperada: ' + u.pathname)
  }
}

async function chamar(args, paginas) {
  const chamadas = [], saida = []
  const codigo = await rodar(args, { chave: CHAVE, fetchFn: api(paginas, chamadas), log: m => saida.push(m), erro: m => saida.push(m) })
  return { codigo, chamadas, texto: saida.join('\n') }
}

test('--testar fala com o endereco da API e nao mostra token nem chave', async () => {
  const { codigo, chamadas, texto } = await chamar(['--platform', 'instagram', '--testar'], [[conta('spc_1', 'loja')]])
  assert.equal(codigo, 0, texto)
  assert.ok(chamadas.length > 0, 'canario: houve chamada')
  assert.ok(chamadas.every(c => c.url.startsWith('https://api.postforme.dev/v1/')), chamadas[0].url)
  assert.equal(chamadas[0].cabecalho.Authorization, 'Bearer ' + CHAVE)
  assert.match(texto, /Chave ok: 1 conta\(s\) instagram conectada\(s\): loja/)
  assert.ok(!texto.includes('tok-') && !texto.includes(CHAVE), 'segredo na saida')
})

test('conta na segunda pagina aparece; conta desligada nao conta', async () => {
  const { codigo, texto } = await chamar(['--platform', 'instagram', '--testar'], [[conta('spc_1', 'velha', 'disconnected')], [conta('spc_2', 'loja')]])
  assert.equal(codigo, 0, texto)
  assert.match(texto, /1 conta\(s\).*: loja/)
})

test('duas contas sem --account-id: para, lista as duas e nao publica', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pfm-'))
  try {
    const img = join(dir, 'a.png'); writeFileSync(img, 'x')
    const paginas = [[conta('spc_1', 'pessoal')], [conta('spc_2', 'loja')]]
    const r = await chamar(['--platform', 'instagram', '--images', img, '--caption', 'oi'], paginas)
    assert.equal(r.codigo, 1)
    assert.match(r.texto, /pessoal \(spc_1\)/)
    assert.match(r.texto, /loja \(spc_2\)/)
    assert.match(r.texto, /--account-id/)
    assert.ok(r.chamadas.length > 0 && r.chamadas.every(c => c.metodo === 'GET'), 'nada sobe sem a conta escolhida')

    // com a conta escolhida, publica nela e diz o nome dela
    const ok = await chamar(['--platform', 'instagram', '--images', img, '--caption', 'oi', '--account-id', 'spc_2'], paginas)
    assert.equal(ok.codigo, 0, ok.texto)
    assert.match(ok.texto, /Conta: loja/)
    const post = ok.chamadas.find(c => c.url.endsWith('/v1/social-posts'))
    assert.deepEqual(JSON.parse(post.corpo), { caption: 'oi', social_accounts: ['spc_2'], media: [{ url: 'https://media.teste/1' }], isDraft: false })
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('--account-id que nao existe para antes de subir', async () => {
  const r = await chamar(['--platform', 'instagram', '--images', 'a.png', '--account-id', 'spc_9'], [[conta('spc_1', 'loja')]])
  assert.equal(r.codigo, 1)
  assert.match(r.texto, /spc_9/)
  assert.ok(r.chamadas.length > 0 && r.chamadas.every(c => c.metodo === 'GET'))
})

test('--dry-run mostra a conta e nao publica', async () => {
  const r = await chamar(['--platform', 'instagram', '--images', 'a.png', '--caption', 'oi', '--dry-run'], [[conta('spc_1', 'loja')]])
  assert.equal(r.codigo, 0, r.texto)
  assert.match(r.texto, /Conta: loja/)
  assert.ok(r.chamadas.every(c => c.metodo === 'GET'))
})
