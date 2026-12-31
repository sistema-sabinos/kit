// Testes do Post for Me. Sem rede: fetch falso por URL.
// Rodar: node --test publish-postforme.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { rodar } = createRequire(import.meta.url)('./publish-postforme.js')
const SCRIPT = fileURLToPath(new URL('./publish-postforme.js', import.meta.url))

const CHAVE = 'pfm77'
const conta = (id, username, status = 'connected') => ({ id, username, status, platform: 'instagram', access_token: 'tok-' + id })
const LOJA = [[conta('spc_1', 'loja')]]
const PNG = Buffer.from('89504e470d0a1a0a', 'hex'), JPG = Buffer.from('ffd8ffe0', 'hex')
const saiu = { post_id: 'sp_1', success: true, error: null, platform_data: { url: 'https://www.instagram.com/p/abc/' } }

// paginas: uma lista de contas por pagina, na ordem em que a API devolve. O post passa por `estados`, um por consulta (o
// ultimo se repete), e o resultado so aparece na lista quando ele esta "processed", como na documentacao. `falhas` troca a
// resposta de uma rota por um Error (a conexao cai) ou por { status, corpo }
function api(paginas, chamadas, { estados = ['processed'], resultados = [saiu], falhas = {} } = {}) {
  let consultas = 0, envios = 0
  return async (url, op = {}) => {
    const u = new URL(String(url))
    const metodo = op.method || 'GET'
    chamadas.push({ url: String(url), metodo, corpo: op.body, cabecalho: op.headers })
    const r = (j, status = 200) => ({ ok: status < 400, status, json: async () => j, text: async () => JSON.stringify(j) })
    if (u.host !== 'api.postforme.dev' && u.host !== 'envio.teste') throw new Error('host inesperado: ' + u.host)
    const falha = falhas[`${metodo} ${u.pathname}`]
    if (falha instanceof Error) throw falha
    if (falha) return r(falha.corpo, falha.status)
    if (u.pathname === '/v1/social-accounts') {
      const de = Number(u.searchParams.get('offset') || 0)
      const todas = paginas.flat()
      const tam = paginas[0]?.length || 0
      const data = todas.slice(de, de + tam)
      const resta = de + tam < todas.length
      return r({ data, meta: { total: todas.length, offset: de, limit: tam, next: resta ? `https://api.postforme.dev/v1/social-accounts?offset=${de + tam}` : null } })
    }
    // um endereco por envio, como na API de verdade
    if (u.pathname === '/v1/media/create-upload-url') return r({ upload_url: `https://envio.teste/${++envios}`, media_url: `https://media.teste/${envios}` })
    if (u.host === 'envio.teste') return r({})
    if (u.pathname === '/v1/social-posts' && metodo === 'POST') return r({ id: 'sp_1', status: JSON.parse(op.body).isDraft ? 'draft' : 'processing' })
    if (u.pathname === '/v1/social-posts/sp_1') return r({ id: 'sp_1', status: estados[Math.min(consultas++, estados.length - 1)] })
    if (u.pathname === '/v1/social-post-results' && u.searchParams.get('post_id') === 'sp_1') return r({ data: resultados, meta: { next: null } })
    throw new Error('rota inesperada: ' + u.pathname)
  }
}

async function chamar(args, paginas, mundo) {
  const chamadas = [], saida = [], pausas = []
  const codigo = await rodar(args, { chave: CHAVE, fetchFn: api(paginas, chamadas, mundo), log: m => saida.push(m), erro: m => saida.push(m), pausa: async ms => { pausas.push(ms) } })
  const texto = saida.join('\n')
  assert.ok(texto.length > 0, 'canario: houve saida')
  assert.ok(!texto.includes('tok-') && !texto.includes(CHAVE), 'segredo na saida: ' + texto)
  return { codigo, chamadas, texto, pausas }
}

// pasta com as imagens pedidas; fn recebe a lista pronta pro --images e a pasta
async function comImagens(nomes, fn, dado = PNG) {
  const dir = mkdtempSync(join(tmpdir(), 'pfm-'))
  try {
    for (const n of nomes) writeFileSync(join(dir, n), dado)
    return await fn(nomes.map(n => join(dir, n)).join(','), dir)
  } finally { rmSync(dir, { recursive: true, force: true }) }
}
const varias = n => Array.from({ length: n }, (_, i) => `slide-${String(i + 1).padStart(2, '0')}.png`)
const soLeu = r => assert.ok(r.chamadas.every(c => c.metodo === 'GET'), 'algo subiu')
const criou = r => r.chamadas.filter(c => c.metodo === 'POST' && c.url.endsWith('/v1/social-posts'))

test('--testar fala com o endereco da API e nao mostra token nem chave', async () => {
  const { codigo, chamadas, texto } = await chamar(['--platform', 'instagram', '--testar'], LOJA)
  assert.equal(codigo, 0, texto)
  assert.ok(chamadas.length > 0, 'canario: houve chamada')
  assert.ok(chamadas.every(c => c.url.startsWith('https://api.postforme.dev/v1/')), chamadas[0].url)
  assert.equal(chamadas[0].cabecalho.Authorization, 'Bearer ' + CHAVE)
  assert.match(texto, /Chave ok: 1 conta\(s\) instagram conectada\(s\): loja/)
})

test('conta na segunda pagina aparece; conta desligada nao conta', async () => {
  const { codigo, texto } = await chamar(['--platform', 'instagram', '--testar'], [[conta('spc_1', 'velha', 'disconnected')], [conta('spc_2', 'loja')]])
  assert.equal(codigo, 0, texto)
  assert.match(texto, /1 conta\(s\).*: loja/)
})

test('duas contas sem --account-id: para, lista as duas e nao publica', () => comImagens(['a.png'], async img => {
  const paginas = [[conta('spc_1', 'pessoal')], [conta('spc_2', 'loja')]]
  const r = await chamar(['--platform', 'instagram', '--images', img, '--caption', 'oi'], paginas)
  assert.equal(r.codigo, 1)
  assert.match(r.texto, /pessoal \(spc_1\)/)
  assert.match(r.texto, /loja \(spc_2\)/)
  assert.match(r.texto, /--account-id/)
  assert.ok(r.chamadas.length > 0, 'canario: houve chamada')
  soLeu(r)

  // com a conta escolhida, publica nela e diz o nome dela
  const ok = await chamar(['--platform', 'instagram', '--images', img, '--caption', 'oi', '--account-id', 'spc_2'], paginas)
  assert.equal(ok.codigo, 0, ok.texto)
  assert.match(ok.texto, /Conta: loja/)
  assert.deepEqual(JSON.parse(criou(ok)[0].corpo), { caption: 'oi', social_accounts: ['spc_2'], media: [{ url: 'https://media.teste/1' }], isDraft: false })
}))

test('--account-id que nao existe para antes de subir', () => comImagens(['a.png'], async img => {
  const r = await chamar(['--platform', 'instagram', '--images', img, '--account-id', 'spc_9'], LOJA)
  assert.equal(r.codigo, 1)
  assert.match(r.texto, /spc_9/)
  assert.ok(r.chamadas.length > 0)
  soLeu(r)
}))

test('--dry-run mostra a conta, a ordem e a legenda inteira do post.md, e nao publica', () => comImagens(varias(2), async (imgs, dir) => {
  writeFileSync(join(dir, 'post.md'), '## Legenda\nMoedor por R$50\n' + 'x'.repeat(300) + '\nfim da legenda\n')
  const r = await chamar(['--platform', 'instagram', '--images', imgs, '--legenda-de', join(dir, 'post.md'), '--dry-run'], LOJA)
  assert.equal(r.codigo, 0, r.texto)
  assert.match(r.texto, /Conta: loja/)
  assert.match(r.texto, /Ensaio: nada foi enviado/)
  assert.match(r.texto, /Imagens, nesta ordem \(2\): slide-01\.png, slide-02\.png/)
  assert.ok(r.texto.includes('Moedor por R$50') && r.texto.includes('fim da legenda'), 'a legenda saiu cortada')
  assert.match(r.texto, /só a publicação mostra se o Instagram aceita/)
  assert.ok(r.chamadas.length > 0, 'canario: a conta foi consultada')
  soLeu(r)
}))

test('--dry-run e publicacao conferem arquivo, formato e legenda antes de qualquer chamada', () => comImagens(['certa.png'], async (img, dir) => {
  writeFileSync(join(dir, 'texto.png'), 'oi')
  for (const ensaio of [[], ['--dry-run']]) {
    const r = await chamar(['--platform', 'linkedin', '--images', `${img},${join(dir, 'texto.png')},${join(dir, 'sumiu.png')}`, '--caption', 'a'.repeat(3001), ...ensaio], LOJA)
    assert.equal(r.codigo, 1)
    assert.deepEqual(r.chamadas, [])
    assert.match(r.texto, /Nada foi enviado/)
    assert.deepEqual(r.texto.split('\n').filter(l => l.startsWith('- ')).length, 3, r.texto)
    for (const trecho of ['texto.png: não é imagem', 'sumiu.png: não achei', '3001 caracteres, e o LinkedIn aceita até 3000']) assert.ok(r.texto.includes(trecho), 'faltou ' + trecho)
  }
}))

test('acima do que o servico leva na rede, para antes de subir: ele cortaria as que passam sem avisar', async () => {
  for (const [rede, nome, teto] of [['instagram', 'Instagram', 10], ['tiktok', 'TikTok', 32], ['linkedin', 'LinkedIn', 20]]) {
    await comImagens(varias(teto + 1), async (imgs, dir) => {
      const r = await chamar(['--platform', rede, '--images', imgs, '--caption', 'oi'], LOJA)
      assert.equal(r.codigo, 1, rede)
      assert.deepEqual(r.chamadas, [], rede)
      assert.match(r.texto, new RegExp(`leva até ${teto} imagens no ${nome}, e recebi ${teto + 1}`))
      assert.equal(r.texto.includes('Graph API'), rede === 'instagram', 'so o Instagram tem a outra saida')
      const cabe = await chamar(['--platform', rede, '--images', varias(teto).map(n => join(dir, n)).join(','), '--caption', 'oi', '--dry-run'], LOJA)
      assert.equal(cabe.codigo, 0, cabe.texto)
    })
  }
})

test('rede que o script nao conhece para antes de qualquer chamada: sem o teto dela, o servico cortaria imagem sem avisar', () => comImagens(varias(6), async imgs => {
  for (const rede of ['x', 'threads', 'Instagram']) for (const pedido of [['--images', imgs, '--caption', 'oi'], ['--testar'], ['--resultado', 'sp_1']]) {
    const r = await chamar(['--platform', rede, ...pedido], LOJA)
    assert.equal(r.codigo, 1, rede + ' | ' + r.texto)
    assert.deepEqual(r.chamadas, [], rede + ' foi pra rede')
    assert.ok(r.texto.includes(`Nada foi enviado: "${rede}" não sai por aqui. No --platform vai instagram, tiktok ou linkedin`), r.texto)
  }
}))

test('criar o post e so enviar: "Publicado" espera a resposta da rede, e traz o link', () => comImagens(['a.png'], async img => {
  const r = await chamar(['--platform', 'instagram', '--images', img, '--caption', 'oi'], LOJA, { estados: ['processing', 'processing', 'processed'] })
  assert.equal(r.codigo, 0, r.texto)
  const enviado = r.texto.indexOf('Enviado ao Post for Me'), publicado = r.texto.indexOf('Publicado')
  assert.ok(enviado >= 0 && publicado > enviado, r.texto)
  assert.match(r.texto, /Publicado no Instagram: https:\/\/www\.instagram\.com\/p\/abc\//)
  assert.equal(r.chamadas.filter(c => c.url.endsWith('/v1/social-posts/sp_1')).length, 3)
  assert.equal(criou(r).length, 1)
  assert.equal(r.chamadas.find(c => c.metodo === 'PUT').cabecalho['Content-Type'], 'image/png')
  // a rede aceitou e o link nao veio: segue publicado, e a tela diz onde ver
  const semLink = await chamar(['--platform', 'instagram', '--images', img, '--caption', 'oi'], LOJA, { resultados: [{ ...saiu, platform_data: null }] })
  assert.equal(semLink.codigo, 0, semLink.texto)
  assert.match(semLink.texto, /Publicado no Instagram: o link não veio\. Abra o seu perfil/)
}))

test('sobe o conteudo de cada arquivo, e o post leva todas as imagens, na ordem do comando', () => comImagens(varias(3), async (_, dir) => {
  // cada arquivo com o seu conteudo, e uma ordem que nao e a do nome
  const arquivos = [3, 1, 2].map(n => join(dir, `slide-0${n}.png`))
  arquivos.forEach((a, i) => writeFileSync(a, Buffer.concat([PNG, Buffer.from([i])])))
  const r = await chamar(['--platform', 'instagram', '--images', arquivos.join(','), '--caption', 'oi'], LOJA)
  assert.equal(r.codigo, 0, r.texto)
  const subiu = r.chamadas.filter(c => c.metodo === 'PUT')
  assert.deepEqual(subiu.map(c => [c.url, Buffer.from(c.corpo).toString('hex')]), arquivos.map((a, i) => [`https://envio.teste/${i + 1}`, readFileSync(a).toString('hex')]))
  assert.deepEqual(JSON.parse(criou(r)[0].corpo).media, [1, 2, 3].map(n => ({ url: `https://media.teste/${n}` })))
  const API = 'https://api.postforme.dev/v1/'
  assert.deepEqual(r.chamadas.map(c => `${c.metodo} ${c.url}`), [`GET ${API}social-accounts?platform=instagram&offset=0`,
    ...[1, 2, 3].flatMap(n => [`POST ${API}media/create-upload-url`, `PUT https://envio.teste/${n}`]),
    `POST ${API}social-posts`, `GET ${API}social-posts/sp_1`, `GET ${API}social-post-results?post_id=sp_1`])
  // a chave vai em toda chamada da API, e fica fora do endereco que recebe a imagem
  for (const c of r.chamadas) assert.equal(c.cabecalho.Authorization, c.metodo === 'PUT' ? undefined : 'Bearer ' + CHAVE, c.url)
}))

test('a imagem sobe com o tipo que ela e por dentro, mesmo com outro nome', () => comImagens(['renomeada.png'], async img => {
  const r = await chamar(['--platform', 'instagram', '--images', img, '--caption', 'oi'], LOJA)
  assert.equal(r.chamadas.find(c => c.metodo === 'PUT').cabecalho['Content-Type'], 'image/jpeg')
}, JPG))

test('rede que recusa: diz o motivo, sai com 1 e nao diz que publicou', () => comImagens(['a.png'], async img => {
  const r = await chamar(['--platform', 'instagram', '--images', img, '--caption', 'oi'], LOJA, { resultados: [{ post_id: 'sp_1', success: false, error: 'aspect ratio not supported', platform_data: null }] })
  assert.equal(r.codigo, 1)
  assert.match(r.texto, /Nada foi publicado: o Instagram recusou o post: aspect ratio not supported/)
  assert.ok(!r.texto.includes('Publicado no'))
  // a documentacao diz que o motivo pode vir como objeto, e ele chega legivel
  const objeto = await chamar(['--platform', 'instagram', '--images', img, '--caption', 'oi'], LOJA, { resultados: [{ post_id: 'sp_1', success: false, error: { code: 36003 }, platform_data: null }] })
  assert.match(objeto.texto, /o Instagram recusou o post: \{"code":36003\}/)
}))

test('resultado de outro post nao vale como resposta deste', () => comImagens(['a.png'], async img => {
  const r = await chamar(['--platform', 'instagram', '--images', img, '--caption', 'oi'], LOJA, { resultados: [{ ...saiu, post_id: 'sp_velho' }] })
  assert.ok(!r.texto.includes('Publicado no'), r.texto)
  assert.match(r.texto, /ainda está processando/)
}))

test('sem resposta a tempo: diz que ainda esta processando, que nao e pra repetir e como ver depois', () => comImagens(['a.png'], async img => {
  // a consulta que cai no meio da espera nao vira falha: o post ja foi
  for (const mundo of [{ estados: ['processing'] }, { falhas: { 'GET /v1/social-posts/sp_1': new TypeError('fetch failed') } }]) {
    const r = await chamar(['--platform', 'instagram', '--images', img, '--caption', 'oi'], LOJA, mundo)
    assert.equal(r.codigo, 0, 'o codigo mandou repetir: ' + r.texto)
    assert.match(r.texto, /ainda está processando[^]*Não publique de novo/)
    assert.ok(!/publicado no|nada foi publicado/i.test(r.texto), r.texto)
    assert.ok(r.texto.includes('publish-postforme.js --platform instagram --resultado sp_1'), r.texto)
    // espera de verdade entre as consultas (a API aceita 40 chamadas por minuto), e desiste antes dos 2 minutos do terminal
    assert.ok(r.pausas.length > 5 && r.pausas.every(ms => ms >= 3000) && r.pausas.reduce((a, b) => a + b) < 110_000, 'pausas: ' + r.pausas)
  }
}))

test('--resultado conta depois o que aconteceu, sem criar nada', async () => {
  const consulta = ['--platform', 'instagram', '--resultado', 'sp_1']
  const foi = await chamar(consulta, LOJA)
  assert.equal(foi.codigo, 0)
  assert.match(foi.texto, /Publicado no Instagram: https/)
  soLeu(foi)
  assert.equal((await chamar(consulta, LOJA, { resultados: [{ post_id: 'sp_1', success: false, error: 'x', platform_data: null }] })).codigo, 1)
  assert.match((await chamar(consulta, LOJA, { estados: ['processing'] })).texto, /ainda está processando/)
  // numero errado nao vira "processando" pra sempre
  await assert.rejects(chamar(['--platform', 'instagram', '--resultado', 'sp_9'], LOJA, { falhas: { 'GET /v1/social-posts/sp_9': { status: 404, corpo: { message: 'Not Found' } } } }), /API 404/)
})

test('rascunho no TikTok: entregue no aplicativo, e falta a pessoa publicar', () => comImagens(varias(4), async imgs => {
  const r = await chamar(['--platform', 'tiktok', '--images', imgs, '--caption', 'oi', '--draft'], LOJA, { estados: ['processing', 'processed'], resultados: [{ ...saiu, platform_data: null }] })
  assert.equal(r.codigo, 0, r.texto)
  // no rascunho a musica e da pessoa; sem ele, sai publico com musica automatica
  assert.deepEqual(JSON.parse(criou(r)[0].corpo).platform_configurations, { tiktok: { is_draft: true, privacy_status: 'public', auto_add_music: false } })
  const publico = await chamar(['--platform', 'tiktok', '--images', imgs, '--caption', 'oi'], LOJA)
  assert.deepEqual(JSON.parse(criou(publico)[0].corpo).platform_configurations, { tiktok: { is_draft: false, privacy_status: 'public', auto_add_music: true } })
  // o ensaio diz se vai como rascunho, que e o que o aviso conta pra pessoa
  const ensaio = await chamar(['--platform', 'tiktok', '--images', imgs, '--caption', 'oi', '--draft', '--dry-run'], LOJA)
  assert.match(ensaio.texto, /^Vai como rascunho\.$/m)
  assert.ok(!publico.texto.includes('rascunho'), publico.texto)
  assert.match(r.texto, /rascunho no aplicativo do TikTok[^]*Ninguém vê ainda/)
  assert.ok(!r.texto.includes('Publicado no'))
  const demorou = await chamar(['--platform', 'tiktok', '--images', imgs, '--caption', 'oi', '--draft'], LOJA, { estados: ['processing'] })
  assert.ok(demorou.texto.includes('--platform tiktok --draft --resultado sp_1'), demorou.texto)
}))

test('rascunho no Instagram fica guardado no servico: diz isso e nao espera resposta que nao vem', () => comImagens(['a.png'], async img => {
  const r = await chamar(['--platform', 'instagram', '--images', img, '--caption', 'oi', '--draft'], LOJA, { estados: ['draft'] })
  assert.equal(r.codigo, 0, r.texto)
  assert.equal(JSON.parse(criou(r)[0].corpo).isDraft, true)
  assert.match(r.texto, /guardado como rascunho dentro do Post for Me[^]*não foi pro Instagram/)
  assert.ok(!r.chamadas.some(c => c.url.includes('/sp_1')), 'ficou esperando')
}))

test('na hora de criar: recusa e recusa, e resposta que nao veio manda conferir antes de repetir', () => comImagens(['a.png'], async img => {
  const criar = falha => chamar(['--platform', 'instagram', '--images', img, '--caption', 'oi'], LOJA, { falhas: { 'POST /v1/social-posts': falha } })
  const recusou = await criar({ status: 400, corpo: { errors: ['caption is required'] } })
  assert.equal(recusou.codigo, 1)
  assert.match(recusou.texto, /Nada foi publicado: API 400[^]*caption is required/)
  for (const falha of [new TypeError('fetch failed'), { status: 500, corpo: {} }, { status: 502, corpo: {} }]) {
    const r = await criar(falha)
    assert.equal(r.codigo, 1)
    assert.match(r.texto, /Não sei se o post entrou[^]*antes de rodar de novo/)
    assert.ok(!/nada foi publicado/i.test(r.texto), r.texto)
  }
}))

test('envio que cai no meio: nada foi publicado, e nenhum post nasce', () => comImagens(varias(2), async imgs => {
  const r = await chamar(['--platform', 'instagram', '--images', imgs, '--caption', 'oi'], LOJA, { falhas: { 'PUT /1': { status: 403, corpo: { message: 'venceu' } } } })
  assert.equal(r.codigo, 1)
  assert.match(r.texto, /Nada foi publicado: Upload 403/)
  assert.equal(criou(r).length, 0)
  const caiu = await chamar(['--platform', 'instagram', '--images', imgs, '--caption', 'oi'], LOJA, { falhas: { 'PUT /1': new TypeError('fetch failed') } })
  assert.match(caiu.texto, /Nada foi publicado: a conexão falhou no meio \(fetch failed\)/)
}))

test('opcao que pede valor e vem sem ele, ou com a seguinte grudada, para antes de qualquer chamada: ensaio e rascunho nao podem sumir', () => comImagens(['a.png'], async img => {
  const tiktok = ['--platform', 'tiktok', '--images', img]
  assert.equal((await chamar([...tiktok, '--caption', 'oi'], LOJA)).codigo, 0, 'canario: com o valor, publica')
  // os quatro primeiros sao o que o PowerShell 5.1 entrega de `--caption ""` e de `--caption 'TV de 50"'` antes de outra opcao
  for (const torta of [['--caption', '--dry-run'], ['--caption', '--draft'], ['--caption', 'TV de 50" --dry-run'], ['--caption', 'TV de 50" --draft'],
    ...['--platform', '--images', '--caption', '--legenda-de', '--account-id', '--resultado'].map(o => [o]), ['--images', ''], ['--resultado', '']]) {
    const r = await chamar([...tiktok, ...torta], LOJA)
    assert.equal(r.codigo, 1, torta.join(' ') + ' | ' + r.texto)
    assert.deepEqual(r.chamadas, [], torta.join(' ') + ' foi pra rede')
    assert.ok(r.texto.includes(`Nada foi enviado: faltou o valor de ${torta[0]}`), torta.join(' ') + ' | ' + r.texto)
  }
  const semLegenda = await chamar([...tiktok, '--caption', '', '--draft'], LOJA)
  assert.equal(semLegenda.codigo, 0, semLegenda.texto)
  assert.equal(JSON.parse(criou(semLegenda)[0].corpo).caption, '')
}))

test('sem chave, sem rede, sem imagem ou sem conta ligada: para, diz o que falta e sai com 1; texto puro so no LinkedIn', () => comImagens(['a.png'], async img => {
  const pedido = ['--platform', 'instagram', '--images', img, '--caption', 'oi']
  for (const [args, paginas, recado] of [[['--images', img], LOJA, '--platform obrigatorio'], [['--platform', 'instagram', '--caption', 'oi'], LOJA, '--images obrigatorio'],
    [pedido, [[]], 'Nenhuma conta instagram conectada'], [['--platform', 'instagram', '--testar'], [[]], 'Chave ok, mas nenhuma conta instagram conectada']]) {
    const r = await chamar(args, paginas)
    assert.equal(r.codigo, 1, r.texto)
    assert.ok(r.texto.includes(recado), r.texto)
    soLeu(r)
  }
  const texto = await chamar(['--platform', 'linkedin', '--caption', 'oi'], LOJA)
  assert.equal(texto.codigo, 0, texto.texto)
  assert.deepEqual(JSON.parse(criou(texto)[0].corpo).media, [])
  // pela linha de comando, com a rede cortada no processo filho
  const semRede = "data:text/javascript,globalThis.fetch=async()=>{throw new Error('tentou a rede')}"
  for (const [chave, recado] of [['', 'POSTFORME_API_KEY nao encontrada'], [CHAVE, 'tentou a rede']]) {
    const r = spawnSync(process.execPath, ['--import', semRede, SCRIPT, ...pedido], { encoding: 'utf8', env: { ...process.env, POSTFORME_API_KEY: chave } })
    assert.equal(r.status, 1, r.stdout + r.stderr)
    assert.ok(r.stderr.includes(recado) && !r.stderr.includes(CHAVE), r.stderr)
  }
}))

test('opcao que o script nao conhece para antes de qualquer chamada: --ensaio nao pode publicar', () => comImagens(['a.png'], async img => {
  const r = await chamar(['--platform', 'instagram', '--images', img, '--caption', 'oi', '--ensaio'], LOJA)
  assert.equal(r.codigo, 1)
  assert.deepEqual(r.chamadas, [])
  assert.ok(r.texto.includes('--ensaio'), r.texto)
}))
