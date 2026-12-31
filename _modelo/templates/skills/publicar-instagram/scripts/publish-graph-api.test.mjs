// Testes da Graph API: o --configurar, o ensaio e a publicacao. Sem rede: fetch falso por URL.
// Rodar: node --test publish-graph-api.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { configurar, graph, rodar } = createRequire(import.meta.url)('./publish-graph-api.js')
const SCRIPT = fileURLToPath(new URL('./publish-graph-api.js', import.meta.url))

// valores curtos de proposito: o Gate 1 do kit acusa segredo atribuido com 8 ou mais caracteres
const LONGO = 'lng77', CURTO = 'cur77', SEGREDO = 'sec77'
const ENV = { META_APP_ID: 'app1', META_APP_SECRET: SEGREDO, INSTAGRAM_TOKEN_CURTO: CURTO }

function meta(urls, { duasContas = false, paginado = false } = {}) {
  return async url => {
    const u = String(url)
    urls.push(u)
    const r = j => ({ json: async () => j })
    if (u.includes('/oauth/access_token')) return r({ access_token: LONGO })
    if (paginado && u.includes('/me/accounts?after=f2')) return r({ data: [{ id: 'pg2' }] })
    if (paginado && u.includes('/me/accounts')) return r({ data: [{ id: 'pg1' }], paging: { next: 'https://graph.facebook.com/v25.0/me/accounts?after=f2' } })
    if (u.includes('/me/accounts')) return r({ data: [{ id: 'pg1' }, { id: 'pg2' }] })
    if (u.includes('/pg1?')) return r(duasContas ? { instagram_business_account: { id: 'ig5' } } : { id: 'pg1' })
    if (u.includes('/ig5?')) return r({ username: 'pessoal' })
    if (u.includes('/pg2?')) return r({ instagram_business_account: { id: 'ig9' } })
    if (u.includes('/ig9?')) return r({ username: 'lojateste' })
    throw new Error('url inesperada')
  }
}

function pasta(env) {
  const dir = mkdtempSync(join(tmpdir(), 'graph-'))
  writeFileSync(join(dir, '.env'), env)
  return dir
}

test('--configurar grava token longo e conta no .env, apaga o token curto e nao mostra segredo', async () => {
  const dir = pasta('OUTRA=1\r\nINSTAGRAM_TOKEN_CURTO=' + CURTO + '\r\nIMGBB_API_KEY=k\r\n')
  try {
    const urls = [], log = []
    const id = await configurar({ env: ENV, fetchFn: meta(urls), envPath: join(dir, '.env'), log: m => log.push(m) })
    assert.equal(id, 'ig9')
    assert.ok(urls.length > 0, 'canario: houve chamada')
    assert.equal(readFileSync(join(dir, '.env'), 'utf8'), 'OUTRA=1\r\nIMGBB_API_KEY=k\r\nINSTAGRAM_ACCESS_TOKEN=' + LONGO + '\r\nINSTAGRAM_USER_ID=ig9\r\nINSTAGRAM_USERNAME=lojateste\r\n')
    const saida = log.join('\n')
    assert.ok(saida.length > 0, 'canario: houve saida')
    assert.equal(saida, 'ok, conta @lojateste ligada')
    for (const s of [LONGO, CURTO, SEGREDO]) assert.ok(!saida.includes(s), 'segredo na saida')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('--configurar sem a variavel usa a v25.0, e META_GRAPH_VERSAO troca a versao', async () => {
  const dir = pasta('')
  try {
    const urls = []
    await configurar({ env: ENV, fetchFn: meta(urls), envPath: join(dir, '.env'), log: () => {} })
    assert.ok(urls.length > 0)
    assert.ok(urls.every(u => u.startsWith('https://graph.facebook.com/v25.0/')))
    const urls26 = []
    await configurar({ env: { ...ENV, META_GRAPH_VERSAO: 'v26.0' }, fetchFn: meta(urls26), envPath: join(dir, '.env'), log: () => {} })
    assert.ok(urls26.length > 0 && urls26.every(u => u.startsWith('https://graph.facebook.com/v26.0/')))
    assert.equal(graph({}), 'https://graph.facebook.com/v25.0')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('--configurar com duas contas no login lista as duas e nao grava; INSTAGRAM_CONTA escolhe', async () => {
  const antes = 'INSTAGRAM_TOKEN_CURTO=' + CURTO + '\n'
  const dir = pasta(antes)
  try {
    const urls = []
    await assert.rejects(configurar({ env: ENV, fetchFn: meta(urls, { duasContas: true }), envPath: join(dir, '.env'), log: () => {} }),
      /achei 2 contas do Instagram neste login: @pessoal, @lojateste\. Escreve no \.env a linha INSTAGRAM_CONTA=/)
    assert.ok(urls.some(u => u.includes('/pg2?')), 'canario: a segunda Pagina foi consultada')
    assert.equal(readFileSync(join(dir, '.env'), 'utf8'), antes)
    const id = await configurar({ env: { ...ENV, INSTAGRAM_CONTA: '@lojateste' }, fetchFn: meta([], { duasContas: true }), envPath: join(dir, '.env'), log: () => {} })
    assert.equal(id, 'ig9')
    assert.match(readFileSync(join(dir, '.env'), 'utf8'), /INSTAGRAM_USER_ID=ig9\nINSTAGRAM_USERNAME=lojateste\n/)
    await assert.rejects(configurar({ env: { ...ENV, INSTAGRAM_CONTA: 'outra' }, fetchFn: meta([], { duasContas: true }), envPath: join(dir, '.env'), log: () => {} }),
      /a conta @outra nao esta neste login \(achei @pessoal, @lojateste\)/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('--configurar segue o paging.next da lista de Paginas antes de escolher a conta', async () => {
  const antes = 'INSTAGRAM_TOKEN_CURTO=' + CURTO + '\n'
  const dir = pasta(antes)
  try {
    const urls = []
    await assert.rejects(configurar({ env: ENV, fetchFn: meta(urls, { duasContas: true, paginado: true }), envPath: join(dir, '.env'), log: () => {} }),
      /achei 2 contas do Instagram neste login: @pessoal, @lojateste/)
    assert.ok(urls.some(u => u.includes('after=f2')), 'canario: a segunda folha foi pedida')
    assert.equal(readFileSync(join(dir, '.env'), 'utf8'), antes)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('--configurar sem as chaves no .env nao chama a rede', async () => {
  const urls = []
  await assert.rejects(configurar({ env: {}, fetchFn: meta(urls), envPath: 'nao-usado', log: () => {} }), /faltam no \.env: META_APP_ID, META_APP_SECRET, INSTAGRAM_TOKEN_CURTO/)
  assert.equal(urls.length, 0)
})

// ---- ensaio e publicacao

const JPG = Buffer.from('ffd8ffe000104a464946', 'hex'), PNG = Buffer.from('89504e470d0a1a0a', 'hex')
const TOKEN = 'tok77', IMGBB = 'img77'
const PRONTO = { INSTAGRAM_ACCESS_TOKEN: TOKEN, INSTAGRAM_USER_ID: 'ig9', IMGBB_API_KEY: IMGBB }
// cada slide com o seu conteudo: com todos iguais, a troca de um pelo outro passaria
const slides = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [`slide-${String(i + 1).padStart(2, '0')}.jpg`, Buffer.concat([JPG, Buffer.from([i])])]))

// monta a pasta do post e devolve chamar(args): --images ja vai com os arquivos dela, na ordem
async function comPost(arquivos, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'graph-'))
  try {
    for (const [nome, dado] of Object.entries(arquivos)) writeFileSync(join(dir, nome), dado)
    const lista = Object.keys(arquivos).filter(n => n !== 'post.md').map(n => join(dir, n)).join(',')
    const chamar = async (args, { env = PRONTO, nuvem = internet(), ...resto } = {}) => {
      const tela = [], pausas = []
      const codigo = await rodar(['--images', lista, ...args], { env, fetchFn: nuvem.fetchFn, log: t => tela.push(t), erro: t => tela.push(t), pausa: async ms => { pausas.push(ms) }, ...resto })
      const texto = tela.join('\n')
      assert.ok(texto.length > 0, 'canario: houve saida')
      for (const s of [TOKEN, IMGBB]) assert.ok(!texto.includes(s), 'segredo na saida: ' + texto)
      return { codigo, texto, chamadas: nuvem.chamadas, pausas }
    }
    return await fn(chamar, dir)
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

// imgbb e Meta de mentira: respondem no formato da documentacao e guardam o que pediram. `falhas` troca a resposta de uma
// rota (imgbb, media, media_publish, status, permalink); se for um Error, a conexao cai
function internet(falhas = {}) {
  const chamadas = []
  const fetchFn = async (url, op = {}) => {
    const u = new URL(String(url)), corpo = Object.fromEntries(op.body ?? [])
    const fim = u.pathname.split('/').pop(), campo = u.searchParams.get('fields')
    const rota = u.host === 'api.imgbb.com' ? 'imgbb' : campo === 'permalink' ? 'permalink' : campo ? 'status' : fim
    chamadas.push({ rota, corpo, id: fim, endereco: `${op.method ?? 'GET'} ${u.origin}${u.pathname}`, busca: Object.fromEntries(u.searchParams) })
    const falha = typeof falhas[rota] === 'function' ? falhas[rota](corpo, fim) : falhas[rota]
    if (falha instanceof Error) throw falha
    const json = falha ?? {
      imgbb: { success: true, data: { url: `https://i.ibb.co/${corpo.name}.jpg` } },
      media: { id: corpo.media_type ? 'carrossel' : `item-${corpo.image_url?.split('/').pop()}` },
      status: { status_code: 'FINISHED' },
      media_publish: { id: 'post9' },
      permalink: { permalink: 'https://www.instagram.com/p/abc/' },
    }[rota]
    if (!json) throw new Error('rota inesperada: ' + url)
    return { ok: true, status: 200, json: async () => json }
  }
  return { chamadas, fetchFn }
}
const parouAntes = r => { assert.equal(r.codigo, 1, r.texto); assert.deepEqual(r.chamadas, [], 'foi pra rede') }

test('publicar: o carrossel nasce com media_type CAROUSEL, os slides na ordem e a legenda inteira', () => comPost({
  ...slides(3), 'post.md': '## Legenda\r\nMoedor por R$50\r\n\r\nLink na bio\r\n',
}, async (chamar, dir) => {
  const r = await chamar(['--legenda-de', join(dir, 'post.md')])
  assert.equal(r.codigo, 0, r.texto)
  assert.deepEqual(r.chamadas.map(c => c.rota), ['imgbb', 'imgbb', 'imgbb', 'media', 'status', 'media', 'status', 'media', 'status', 'media', 'status', 'media_publish', 'permalink'])
  const carrossel = r.chamadas.filter(c => c.rota === 'media').at(-1).corpo
  assert.deepEqual(carrossel, { media_type: 'CAROUSEL', children: 'item-slide-01.jpg,item-slide-02.jpg,item-slide-03.jpg', caption: 'Moedor por R$50\n\nLink na bio', access_token: TOKEN })
  assert.equal(r.chamadas.find(c => c.rota === 'media_publish').corpo.creation_id, 'carrossel')
  assert.match(r.texto, /Publicado!\nLink: https:\/\/www\.instagram\.com\/p\/abc\//)
}))

test('publicar: cada imagem vai com o conteudo dela, na ordem, pra conta e a versao do .env, e so a Meta recebe o token', () => comPost(slides(3), async chamar => {
  const nomes = ['slide-01', 'slide-02', 'slide-03'], arquivos = Object.values(slides(3))
  for (const [env, meta] of [[PRONTO, 'https://graph.facebook.com/v25.0'], [{ ...PRONTO, INSTAGRAM_USER_ID: 'ig5', META_GRAPH_VERSAO: 'v26.0' }, 'https://graph.facebook.com/v26.0']]) {
    const r = await chamar(['--caption', 'oi'], { env }), conta = `${meta}/${env.INSTAGRAM_USER_ID}`
    assert.equal(r.codigo, 0, r.texto)
    assert.deepEqual(r.chamadas.map(c => c.endereco), [
      ...nomes.map(() => 'POST https://api.imgbb.com/1/upload'),
      ...nomes.flatMap(n => [`POST ${conta}/media`, `GET ${meta}/item-${n}.jpg`]),
      `POST ${conta}/media`, `GET ${meta}/carrossel`, `POST ${conta}/media_publish`, `GET ${meta}/post9`])
    const corpos = rota => r.chamadas.filter(c => c.rota === rota).map(c => c.corpo)
    assert.deepEqual(corpos('imgbb'), nomes.map((name, i) => ({ key: IMGBB, image: arquivos[i].toString('base64'), name })))
    assert.deepEqual(corpos('media').slice(0, -1), nomes.map(n => ({ image_url: `https://i.ibb.co/${n}.jpg`, is_carousel_item: 'true', access_token: TOKEN })))
    assert.deepEqual(corpos('media_publish'), [{ creation_id: 'carrossel', access_token: TOKEN }])
    assert.ok(r.chamadas.filter(c => ['status', 'permalink'].includes(c.rota)).every(c => c.busca.access_token === TOKEN), 'consulta sem o token')
  }
}))

test('a copia da imagem no imgbb vence sozinha em um dia, e a chave dele vai no corpo, fora do endereco', () => comPost(slides(2), async chamar => {
  const r = await chamar(['--caption', 'oi'])
  assert.equal(r.codigo, 0, r.texto)
  assert.deepEqual(r.chamadas.filter(c => c.rota === 'imgbb').map(c => c.busca), [{ expiration: '86400' }, { expiration: '86400' }])
}))

test('publicar: cada imagem, e o carrossel, so segue depois do FINISHED, com pausa entre as perguntas; sem ele, nada e publicado', () => comPost(slides(2), async chamar => {
  const vezes = {}
  const r = await chamar(['--caption', 'oi'], { nuvem: internet({ status: (_, id) => (vezes[id] = (vezes[id] ?? 0) + 1) < 3 ? { status_code: 'IN_PROGRESS' } : undefined }) })
  assert.equal(r.codigo, 0, r.texto)
  const ate = ['media', 'status', 'status', 'status']
  assert.deepEqual(r.chamadas.map(c => c.rota), ['imgbb', 'imgbb', ...ate, ...ate, ...ate, 'media_publish', 'permalink'])
  assert.ok(r.pausas.length === 6 && r.pausas.every(ms => ms >= 2000), 'pausas: ' + r.pausas)
  const semFim = await chamar(['--caption', 'oi'], { nuvem: internet({ status: { status_code: 'IN_PROGRESS' } }) })
  assert.equal(semFim.codigo, 1)
  assert.match(semFim.texto, /Nada foi publicado: a Meta não terminou de preparar slide-01\.jpg em um minuto/)
  assert.ok(!semFim.chamadas.some(c => c.rota === 'media_publish'))
  const espera = semFim.pausas.reduce((a, b) => a + b, 0)
  assert.ok(espera >= 45_000 && espera <= 75_000, 'esperou ' + espera)
}))

test('PNG para antes da rede, com o nome de cada um e o que fazer', () => comPost({ 'capa.jpg': JPG, 'slide-02.png': PNG, 'renomeado.jpg': PNG }, async chamar => {
  for (const ensaio of [[], ['--dry-run']]) {
    const r = await chamar(['--caption', 'oi', ...ensaio])
    parouAntes(r)
    assert.match(r.texto, /só aceita JPEG[^]*slide-02\.png, renomeado\.jpg/)
    assert.ok(!r.texto.includes('capa.jpg'), 'a JPEG entrou na lista das PNG')
    assert.ok(r.texto.includes('--converter-png'), 'nao diz o que fazer')
  }
}))

test('--converter-png manda a copia em JPEG no lugar da PNG, e a JPEG vai como esta', () => comPost({ 'a.png': PNG, 'b.jpg': JPG }, async chamar => {
  const pedidas = [], copia = Buffer.from('ffd8ff00', 'hex')
  const converter = lista => lista.forEach(i => { pedidas.push(i.nome); Object.assign(i, { dado: copia, tipo: 'jpeg' }) })
  const r = await chamar(['--caption', 'oi', '--converter-png'], { converter })
  assert.equal(r.codigo, 0, r.texto)
  assert.deepEqual(pedidas, ['a.png'])
  assert.match(r.texto, /^1 em PNG: vai uma cópia em JPEG, e o seu arquivo fica como está\.$/m)
  assert.deepEqual(r.chamadas.filter(c => c.rota === 'imgbb').map(c => c.corpo.image), [copia.toString('base64'), JPG.toString('base64')])
  const falhou = await chamar(['--caption', 'oi', '--converter-png'], { converter: () => { throw new Error('não consegui fazer a cópia') } })
  parouAntes(falhou)
  assert.match(falhou.texto, /não consegui fazer a cópia/)
  // o teto de 8 MB vale pra copia tambem
  const pesou = await chamar(['--caption', 'oi', '--converter-png'], { converter: lista => lista.forEach(i => Object.assign(i, { tipo: 'jpeg', dado: Buffer.concat([JPG, Buffer.alloc(8 * 1024 * 1024)]) })) })
  parouAntes(pesou)
  assert.match(pesou.texto, /a\.png: passa de 8 MB/)
}))

test('de 2 a 20 imagens: fora disso para antes da rede e diz o numero; com 20 publica as 20', async () => {
  for (const n of [1, 21]) await comPost(slides(n), async chamar => {
    const r = await chamar(['--caption', 'oi', '--dry-run'])
    parouAntes(r)
    assert.match(r.texto, new RegExp(`de 2 a 20 imagens, e recebi ${n}\\b`))
  })
  await comPost(slides(20), async chamar => {
    const r = await chamar(['--caption', 'oi'])
    assert.equal(r.codigo, 0, r.texto)
    assert.equal(r.chamadas.filter(c => c.rota === 'media').at(-1).corpo.children.split(',').length, 20)
  })
})

test('--dry-run nao chama a rede: mostra a ordem e a legenda inteira, e diz o que nao prova', () => comPost({
  ...slides(2), 'post.md': '## Legenda\nPrimeira linha\n' + 'x'.repeat(300) + '\nR$50 no fim\n',
}, async (chamar, dir) => {
  const r = await chamar(['--legenda-de', join(dir, 'post.md'), '--dry-run'])
  assert.equal(r.codigo, 0, r.texto)
  assert.deepEqual(r.chamadas, [], 'o ensaio foi pra rede')
  assert.match(r.texto, /Ensaio: nada saiu deste computador/)
  assert.match(r.texto, /Imagens, nesta ordem \(2\): slide-01\.jpg, slide-02\.jpg/)
  assert.ok(r.texto.includes('Primeira linha') && r.texto.includes('R$50 no fim'), 'a legenda saiu cortada')
  assert.match(r.texto, /não fala com a Meta[^]*token[^]*proporção/)
  assert.ok(!/publicado!/i.test(r.texto))
}))

test('o ensaio e a publicacao dizem em qual conta, pelo nome que o --configurar gravou; sem ele, a tela diz que nao tem', () => comPost(slides(2), async chamar => {
  const env = { ...PRONTO, INSTAGRAM_USERNAME: 'lojateste' }
  // quem troca so a INSTAGRAM_CONTA no .env, sem rodar o --configurar, segue publicando na ligada: e o nome dela que aparece
  for (const e of [env, { ...env, INSTAGRAM_CONTA: 'outra' }]) {
    const ensaio = await chamar(['--caption', 'oi', '--dry-run'], { env: e })
    assert.deepEqual([ensaio.codigo, ensaio.chamadas], [0, []], 'o ensaio foi pra rede')
    assert.match(ensaio.texto, /^Conta: @lojateste$/m)
  }
  assert.match((await chamar(['--caption', 'oi'], { env })).texto, /^Conta: @lojateste$/m)
  assert.match((await chamar(['--caption', 'oi', '--dry-run'])).texto, /^Conta: a que o --configurar ligou\. O nome dela não está no \.env/m)
}))

test('arquivo, legenda, quantidade e .env com problema saem juntos numa lista, antes da rede', () => comPost({ 'texto.jpg': 'oi' }, async (chamar, dir) => {
  const r = await chamar(['--caption', 'a'.repeat(2201), '--dry-run'], { env: { INSTAGRAM_USER_ID: 'ig9' } })
  parouAntes(r)
  const itens = r.texto.split('\n').filter(l => l.startsWith('- '))
  assert.equal(itens.length, 4, r.texto)
  for (const trecho of ['INSTAGRAM_ACCESS_TOKEN, IMGBB_API_KEY', 'recebi 1', 'texto.jpg', '2201 caracteres']) assert.ok(itens.some(i => i.includes(trecho)), 'faltou ' + trecho)
  assert.ok(!r.texto.includes('INSTAGRAM_USER_ID'), 'a que existe nao entra na lista')
}))

test('imagem acima de 8 MB para antes da rede, com o nome; a de 8 MB exatos passa, e a PNG so se mede depois da copia', () => comPost({
  'certa.jpg': Buffer.concat([JPG, Buffer.alloc(8 * 1024 * 1024 - JPG.length)]), 'pesada.jpg': Buffer.concat([JPG, Buffer.alloc(8 * 1024 * 1024)]),
  'grande.png': Buffer.concat([PNG, Buffer.alloc(8 * 1024 * 1024)]),
}, async chamar => {
  const r = await chamar(['--caption', 'oi', '--dry-run'])
  parouAntes(r)
  assert.match(r.texto, /pesada\.jpg: passa de 8 MB/)
  assert.ok(!r.texto.includes('certa.jpg') && !r.texto.includes('grande.png: passa'), r.texto)
}))

test('a Meta recusa uma imagem: diz qual e o motivo, e que nada foi publicado', () => comPost(slides(2), async chamar => {
  const nuvem = internet({ media: c => c.image_url?.includes('slide-02') ? { error: { code: 36003, message: 'aspect ratio' } } : undefined })
  const r = await chamar(['--caption', 'oi'], { nuvem })
  assert.equal(r.codigo, 1)
  assert.match(r.texto, /Nada foi publicado: a Meta recusou slide-02\.jpg: aspect ratio/)
  assert.ok(!r.chamadas.some(c => c.rota === 'media_publish'))
  // a recusa do carrossel inteiro e a do imgbb (chave errada) tambem param, cada uma com o motivo dela
  const inteiro = await chamar(['--caption', 'oi'], { nuvem: internet({ media: c => c.media_type ? { error: { code: 36004, message: 'caption too long' } } : undefined }) })
  assert.match(inteiro.texto, /Nada foi publicado: a Meta recusou o carrossel: caption too long/)
  assert.ok(!inteiro.chamadas.some(c => c.rota === 'media_publish'))
  const chaveRuim = await chamar(['--caption', 'oi'], { nuvem: internet({ imgbb: { status_code: 400, error: { message: 'Invalid API v1 key.' } } }) })
  assert.match(chaveRuim.texto, /Nada foi publicado: imgbb: .*Invalid API v1 key/)
  assert.deepEqual([inteiro.codigo, chaveRuim.codigo, chaveRuim.chamadas.length], [1, 1, 1])
  // sem internet, o motivo sai em portugues
  const caiu = await chamar(['--caption', 'oi'], { nuvem: internet({ imgbb: new TypeError('fetch failed') }) })
  assert.match(caiu.texto, /Nada foi publicado: a conexão falhou no meio \(fetch failed\)\. Confira a internet/)
  // recusa que so aparece na consulta do preparo nao fica esperando o prazo inteiro
  const depois = await chamar(['--caption', 'oi'], { nuvem: internet({ status: { status_code: 'ERROR' } }) })
  assert.match(depois.texto, /Nada foi publicado: a Meta não conseguiu preparar slide-01\.jpg/)
  assert.equal(depois.codigo, 1)
}))

test('token vencido: diz que e o token, e nao culpa a imagem', () => comPost(slides(2), async chamar => {
  const vencido = { error: { code: 190, message: 'Error validating access token' } }
  for (const rota of ['media', 'status']) {
    const r = await chamar(['--caption', 'oi'], { nuvem: internet({ [rota]: vencido }) })
    assert.equal(r.codigo, 1)
    assert.match(r.texto, /Nada foi publicado: o token do Instagram venceu/)
  }
}))

// publica com a resposta dada no media_publish; dali pra frente o carrossel responde `estados`, um por consulta (o ultimo se
// repete)
async function publicarCom(chamar, media_publish, ...estados) {
  let depois = null
  const r = await chamar(['--caption', 'oi'], { nuvem: internet({
    media_publish: () => { depois = 0; return media_publish },
    status: () => depois === null ? undefined : estados[Math.min(depois++, estados.length - 1)],
  }) })
  const de = r.chamadas.findIndex(c => c.rota === 'media_publish')
  assert.ok(de > 0, 'canario: chegou a publicar')
  return { ...r, consultas: r.chamadas.slice(de + 1).filter(c => c.rota === 'status') }
}
const NAO_SEI = /Não sei se o post saiu[^]*perfil antes de rodar de novo/

test('na hora de publicar: os codigos de recusa certa dizem que nada saiu, sem perguntar mais nada', () => comPost(slides(2), async chamar => {
  for (const code of [9, 10, 25, 100, 200]) {
    const r = await publicarCom(chamar, { error: { code, message: 'maximum number of posts' } }, { status_code: 'PUBLISHED' })
    assert.equal(r.codigo, 1, code + ' | ' + r.texto)
    assert.match(r.texto, /Nada foi publicado: a Meta recusou o post: maximum number of posts/)
    assert.deepEqual(r.consultas, [])
  }
  assert.match((await publicarCom(chamar, { error: { code: 190, message: 'x' } }, { status_code: 'PUBLISHED' })).texto, /Nada foi publicado: o token do Instagram venceu/)
}))

test('na hora de publicar: no resto quem responde e o estado do carrossel, e sem resposta certa a tela diz que nao sabe', () => comPost(slides(2), async chamar => {
  // conexao que cai, resposta sem o numero do post, e os erros que a Meta trata como passageiros ou manda conferir
  const erros = [[1], [2], [-1, 2207001], [4, 2207051], [24, 2207008], [9007, 2207027]]
  const respostas = [new TypeError('fetch failed'), { success: true }, ...erros.map(([code, error_subcode]) => ({ error: { code, error_subcode, message: 'An unknown error occurred', is_transient: false } }))]
  for (const resposta of respostas) {
    const nome = JSON.stringify(resposta) + ' '
    const saiu = await publicarCom(chamar, resposta, { status_code: 'PUBLISHED' })
    assert.equal(saiu.codigo, 0, nome + saiu.texto)
    assert.match(saiu.texto, /Publicado!\nO link não veio/)
    assert.deepEqual(saiu.consultas.map(c => c.id), ['carrossel'], nome + 'perguntou por outro, ou seguiu perguntando')
    assert.ok(!saiu.chamadas.some(c => c.rota === 'permalink'), nome + 'pediu o link sem ter o numero do post')
    for (const status_code of ['ERROR', 'EXPIRED']) {
      const r = await publicarCom(chamar, resposta, { status_code })
      assert.equal(r.codigo, 1, nome + r.texto)
      assert.match(r.texto, /Nada foi publicado: a Meta não conseguiu publicar o carrossel/)
    }
    for (const estado of [{ status_code: 'FINISHED' }, { status_code: 'IN_PROGRESS' }, { error: { code: 100, message: 'x' } }, new TypeError('fetch failed')]) {
      const r = await publicarCom(chamar, resposta, estado)
      assert.equal(r.codigo, 1, nome + r.texto)
      assert.match(r.texto, NAO_SEI)
      assert.ok(!/nada foi publicado|publicado!/i.test(r.texto), nome + r.texto)
    }
  }
}))

test('na hora de publicar: o post que demora a aparecer e esperado por um minuto, e a consulta que cai no meio nao encerra a espera', () => comPost(slides(2), async chamar => {
  const caiu = new TypeError('fetch failed')
  const demorou = await publicarCom(chamar, caiu, { status_code: 'IN_PROGRESS' }, caiu, { status_code: 'FINISHED' }, { status_code: 'PUBLISHED' })
  assert.equal(demorou.codigo, 0, demorou.texto)
  assert.equal(demorou.consultas.length, 4)
  const semFim = await publicarCom(chamar, caiu, { status_code: 'FINISHED' })
  assert.match(semFim.texto, NAO_SEI)
  const espera = semFim.pausas.reduce((a, b) => a + b, 0)
  assert.ok(semFim.consultas.length > 3 && espera >= 45_000 && espera <= 90_000, 'pausas: ' + semFim.pausas)
}))

test('publicado sem a legenda e publicado sem link sao ditos, e nenhum dos dois vira falha', () => comPost(slides(2), async chamar => {
  const semLegenda = await chamar(['--caption', 'oi'], { nuvem: internet({ media_publish: { id: 'post9', config_issue: 'CAPTION_NOT_ATTACHED' } }) })
  assert.equal(semLegenda.codigo, 0)
  assert.match(semLegenda.texto, /Publicado, mas a Meta deixou a legenda de fora/)
  for (const permalink of [new TypeError('fetch failed'), {}]) {
    const r = await chamar(['--caption', 'oi'], { nuvem: internet({ permalink }) })
    assert.equal(r.codigo, 0, 'o post saiu, e o codigo mandou repetir: ' + r.texto)
    assert.match(r.texto, /Publicado!\nO link não veio/)
  }
}))

test('opcao que o script nao conhece para antes da rede: --ensaio nao pode publicar', () => comPost(slides(2), async chamar => {
  assert.equal((await chamar(['--caption', 'oi'])).codigo, 0, 'canario: sem ela, publica')
  for (const torta of ['--ensaio', '--dryrun', 'solta']) {
    const r = await chamar(['--caption', 'oi', torta])
    parouAntes(r)
    assert.ok(r.texto.includes(torta), r.texto)
  }
}))

test('opcao que pede valor e vem sem ele, ou com a seguinte grudada, para antes da rede: o ensaio nao pode sumir', () => comPost(slides(2), async chamar => {
  assert.equal((await chamar(['--caption', 'oi'])).codigo, 0, 'canario: com o valor, publica')
  // os dois primeiros sao o que o PowerShell 5.1 entrega de `--caption "" --dry-run` e de `--caption 'TV de 50"' --dry-run`
  for (const torta of [['--caption', '--dry-run'], ['--caption', 'TV de 50" --dry-run'], ['--caption'], ['--legenda-de', '--dry-run'], ['--legenda-de', ''], ['--images', '--dry-run'], ['--images', '']]) {
    const r = await chamar(torta)
    parouAntes(r)
    assert.ok(r.texto.includes(`Nada foi publicado: faltou o valor de ${torta[0]}`), torta.join(' ') + ' | ' + r.texto)
    assert.equal(r.texto.includes('pra sair sem legenda, tire o --caption'), torta[0] === '--caption', r.texto)
  }
  // o caminho que o recado ensina, e as aspas vazias que chegam inteiras (Git Bash e PowerShell 7)
  for (const semLegenda of [[], ['--caption', '']]) {
    const r = await chamar(semLegenda)
    assert.equal(r.codigo, 0, r.texto)
    assert.equal(r.chamadas.filter(c => c.rota === 'media').at(-1).corpo.caption, '')
  }
}))

test('pela linha de comando: ensaio sai 0, recusa sai 1, e --configurar continua respondendo', () => comPost({ ...slides(2), 'x.png': PNG }, async (_, dir) => {
  // rede cortada no processo filho: se um dia o ensaio tentar sair, o teste acusa em vez de chamar alguem
  const semRede = "data:text/javascript,globalThis.fetch=async()=>{throw new Error('tentou a rede')}"
  const comando = (...args) => spawnSync(process.execPath, ['--import', semRede, SCRIPT, ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, ...PRONTO, META_APP_ID: '' } })
  const ensaio = comando('--images', 'slide-01.jpg,slide-02.jpg,', '--caption', 'oi', '--dry-run')
  assert.equal(ensaio.status, 0, ensaio.stderr)
  assert.match(ensaio.stdout, /Ensaio: nada saiu deste computador/)
  const png = comando('--images', 'slide-01.jpg,x.png', '--caption', 'oi')
  assert.equal(png.status, 1)
  assert.match(png.stderr, /x\.png/)
  const configurar = comando('--configurar')
  assert.equal(configurar.status, 1)
  assert.match(configurar.stderr, /faltam no \.env: META_APP_ID/)
}))
