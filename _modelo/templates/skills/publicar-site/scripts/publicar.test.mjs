// Testes da /publicar-site. Sem rede e sem conta: a Cloudflare e o programa dela sao de mentira, e o npx de verdade
// da lugar a um npx falso posto no PATH.
// Rodar: node --test publicar.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, delimiter, dirname, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { publicar, rodarWrangler, LIMITE } from './publicar.mjs'

const SCRIPT = fileURLToPath(new URL('./publicar.mjs', import.meta.url))
const BARRA = String.fromCharCode(92), ESC = String.fromCharCode(27)
// iscas: nenhuma das duas pode aparecer na tela
const CHAVE = 'isca-do-token-77'
const CONTA = 'a1'.repeat(16)
const ENV = { CLOUDFLARE_API_TOKEN: CHAVE, CLOUDFLARE_ACCOUNT_ID: CONTA, CLOUDFLARE_PROJECT_NAME: 'loja-teste' }
const HTML = corpo => `<!doctype html>\n<html lang="pt-BR"><head><meta charset="utf-8"><title>Proposta</title></head>\n<body>${corpo}</body></html>\n`

const listar = pasta => readdirSync(pasta, { recursive: true, withFileTypes: true }).filter(e => e.isFile())
  .map(e => join(e.parentPath, e.name).slice(pasta.length + 1).split(sep).join('/')).sort()

// pasta de projeto de mentira, com o que o teste pedir, sempre limpa no fim
async function comPasta(arquivos, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'publicar-teste-'))
  try {
    mkdirSync(join(dir, 'temp'))
    for (const [rel, dado] of Object.entries(arquivos)) {
      mkdirSync(dirname(join(dir, rel)), { recursive: true })
      writeFileSync(join(dir, rel), dado)
    }
    return await fn(dir)
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }) }
}

// Cloudflare de mentira: responde como a API do Pages (codigos conferidos em 2026-12-30) e guarda o que pediram
function cloudflare({ existe = true, principal = 'main', dominio = 'loja-teste.pages.dev', recusa, cai } = {}) {
  const chamadas = []
  const pedir = async (url, op) => {
    chamadas.push({ url: String(url), metodo: op.method, corpo: op.body ? JSON.parse(op.body) : null, chave: op.headers.Authorization, prazo: op.signal instanceof AbortSignal })
    if (cai) throw cai
    const r = (status, j) => ({ status, json: async () => j })
    if (recusa) return r(recusa.status, { success: false, errors: [{ code: recusa.code, message: recusa.message }], result: null })
    if (!existe && op.method === 'GET') return r(404, { success: false, errors: [{ code: 8000007, message: 'Project not found.' }], result: null })
    return r(200, { success: true, errors: [], result: { name: 'loja-teste', subdomain: dominio, production_branch: principal } })
  }
  return { chamadas, pedir }
}

// no lugar do programa da Cloudflare: guarda a linha de comando e fotografa a pasta que subiria
function programa(resposta = { codigo: 0, saida: '' }) {
  const envios = []
  const rodar = async (args, { cwd, env }) => {
    const pasta = join(cwd, args[2])
    envios.push({ args, env, arquivos: listar(pasta), pagina: readFileSync(join(pasta, 'index.html'), 'utf8') })
    if (resposta instanceof Error) throw resposta
    return resposta
  }
  return { envios, rodar }
}

async function chamar(dir, args, { env = ENV, nuvem = cloudflare(), prog = programa() } = {}) {
  const tela = []
  const [pagina, ...opcoes] = args
  const codigo = await publicar([join(dir, pagina), ...opcoes], { env, pedir: nuvem.pedir, rodar: prog.rodar, log: t => tela.push(t), erro: t => tela.push(t), temp: join(dir, 'temp') })
  return { codigo, texto: tela.join('\n'), chamadas: nuvem.chamadas, envios: prog.envios }
}
const nadaSaiu = r => { assert.equal(r.chamadas.length, 0, 'foi pra rede'); assert.equal(r.envios.length, 0, 'enviou') }

test('PS1: sobe a pagina e a foto dela, e mais nada da pasta', () => comPasta({
  'propostas/proposta-acme.html': HTML('<img src="fotos/logo.png">'),
  'propostas/fotos/logo.png': 'logo',
  'propostas/fotos/outra.png': 'outra',
  'propostas/proposta-outro-cliente.html': HTML('segredo do outro'),
  'propostas/.env': 'X=1',
  'propostas/_contexto/empresa.md': 'margem',
  'propostas/clientes.xlsx': 'planilha',
}, async dir => {
  const r = await chamar(dir, ['propostas/proposta-acme.html'])
  assert.equal(r.codigo, 0, r.texto)
  assert.equal(r.envios.length, 1)
  assert.deepEqual(r.envios[0].arquivos, ['fotos/logo.png', 'index.html'])
  assert.equal(r.envios[0].pagina, HTML('<img src="fotos/logo.png">'))
  // a tela mostra a mesma lista
  assert.deepEqual(r.texto.split('\n').filter(l => l.startsWith('- ')).map(l => l.split(' ')[1].replace(',', '')), ['proposta-acme.html', 'fotos/logo.png'])
}))

test('PS2: acha o que a pagina chama em cada jeito de chamar, e deixa quieto o que e da internet', () => comPasta({
  'pagina.html': HTML(`
    <link rel="stylesheet" href="css/estilo.css?v=2"><link rel='shortcut icon' href=icone.ico><link rel="preload" as="style" href="css/depois.css">
    <link rel="canonical" href="https://exemplo.invalido/"><link rel="stylesheet" href="https://fonts.exemplo.invalido/css2?family=Inter">
    <style>/* url(comentada.png) */ @import"css/base.css"; .capa { background: url( 'fotos/capa.jpg' ) } .x { background: url(data:image/png;base64,AAAA) }</style>
    <div style="background-image:url(&quot;fotos/fundo.webp&quot;)"></div>
    <img alt="5 > 3" src="fotos/foto%20do%20caf%C3%A9.png" srcset="fotos/p.png 1x,fotos/g.png 2x, https://cdn.exemplo.invalido/x.png 3x">
    <video poster="fotos/poster.png" src="video.mp4"></video>
    <svg><use href="icones.svg#carrinho"></use><image xlink:href="fotos/no-svg.png"/></svg>
    <!-- <img src="comentada.png"> <script src="comentado.js"></script> -->
    <script src="js/app.js"></script><script>const t = '<img src="' + foto + '">' + "<!--"; // <img src="montada.png">
    </script>
    <img src="//cdn.exemplo.invalido/y.png"><img src="data:image/gif;base64,R0lGOD"><a href="mailto:a@exemplo.invalido">email</a><a href="#topo">topo</a><img src="fotos/fim.png">`),
  // estilo que so outro estilo chama, e os dois em circulo: cada um sobe uma vez, e a volta nao roda pra sempre
  'css/estilo.css': '@import "volta.css"; @font-face { src: url("../fontes/letra.eot?#iefix"), url("../fontes/letra.woff2") format("woff2") } .a { background: url(textura.png) }',
  'css/volta.css': "@import 'estilo.css'; b{}", 'css/base.css': 'body { margin: 0 }', 'css/depois.css': 'a{}', 'css/textura.png': 'x', 'fontes/letra.eot': 'x', 'fontes/letra.woff2': 'x',
  'icone.ico': 'x', 'icones.svg': '<svg></svg>', 'js/app.js': 'var a',
  'video.mp4': 'x', 'comentada.png': 'x', 'comentado.js': 'x', 'montada.png': 'x',
  ...Object.fromEntries(['capa.jpg', 'fundo.webp', 'foto do café.png', 'p.png', 'g.png', 'poster.png', 'no-svg.png', 'fim.png'].map(f => ['fotos/' + f, 'x'])),
}, async dir => {
  const r = await chamar(dir, ['pagina.html'])
  assert.equal(r.codigo, 0, r.texto)
  assert.deepEqual(r.envios[0].arquivos, ['css/base.css', 'css/depois.css', 'css/estilo.css', 'css/textura.png', 'css/volta.css', 'fontes/letra.eot', 'fontes/letra.woff2', 'fotos/capa.jpg', 'fotos/fim.png',
    'fotos/foto do café.png', 'fotos/fundo.webp', 'fotos/g.png', 'fotos/no-svg.png', 'fotos/p.png', 'fotos/poster.png', 'icone.ico', 'icones.svg', 'index.html', 'js/app.js', 'video.mp4'])
}))

test('PS3: arquivo que fica fora da pasta da pagina e recusado, com o nome dele', () => comPasta({
  'marca/logo.png': 'x', 'propostas/logo.png': 'x', '.env': 'X=1', '_contexto/empresa.md': 'x',
}, async dir => {
  const pagina = src => writeFileSync(join(dir, 'propostas/p.html'), HTML(`<img src="${src}">`))
  pagina('logo.png')
  assert.equal((await chamar(dir, ['propostas/p.html'])).codigo, 0, 'canario: a mesma foto ao lado da pagina passa')
  const fora = ['../marca/logo.png', '../.env', '../_contexto/empresa.md', '%2e%2e/marca/logo.png', 'x/../../marca/logo.png', '..' + BARRA + 'marca' + BARRA + 'logo.png']
  // o caminho inteiro so existe neste computador: nem o da foto que esta ao lado da pagina serve
  const inteiro = ['/marca/logo.png', ...['marca/logo.png', 'propostas/logo.png'].map(f => join(dir, f)).flatMap(f => [f, f.split(BARRA).join('/'), 'file:///' + f.split(BARRA).join('/')])]
  for (const [lista, motivo] of [[fora, 'fica fora da pasta da página'], [inteiro, 'é caminho deste computador']]) {
    for (const src of lista) {
      pagina(src)
      const r = await chamar(dir, ['propostas/p.html'])
      assert.equal(r.codigo, 1, src + ' passou')
      assert.ok(r.texto.includes(`- ${src}: ${motivo}`), src + ' sem o nome e o motivo na recusa: ' + r.texto)
      nadaSaiu(r)
    }
  }
}))

test('PS4: atalho (juncao ou link) que leva pra fora da pasta da pagina e recusado', () => comPasta({
  'fora/logo.png': 'x', 'site/p.html': HTML('<img src="fotos/logo.png">'), 'site/reais/logo.png': 'x',
}, async dir => {
  symlinkSync(join(dir, 'site/reais'), join(dir, 'site/fotos'), 'junction')
  assert.equal((await chamar(dir, ['site/p.html'])).codigo, 0, 'canario: o atalho que fica dentro da pasta passa')
  rmSync(join(dir, 'site/fotos'), { recursive: true })
  symlinkSync(join(dir, 'fora'), join(dir, 'site/fotos'), 'junction')
  assert.ok(existsSync(join(dir, 'site/fotos/logo.png')), 'canario: pelo atalho o arquivo existe')
  const r = await chamar(dir, ['site/p.html'])
  assert.equal(r.codigo, 1)
  assert.match(r.texto, /- fotos\/logo\.png: é um atalho/)
  nadaSaiu(r)
}))

test('PS5: chave, contexto, memoria, dados, planilha e .md ficam, mesmo dentro da pasta da pagina', () => comPasta({
  '.env': 'X=1', '_contexto/foto.png': 'x', '_Memoria/foto.png': 'x', 'dados/foto.png': 'x', '.claude/foto.png': 'x', 'clientes.xlsx': 'x', 'notas.md': 'x', 'lista.csv': 'x',
  'contrato.pdf': 'x', 'outra.html': HTML('x'), 'marca/foto.png': 'x',
}, async dir => {
  const pagina = src => writeFileSync(join(dir, 'p.html'), HTML(`<img src="${src}">`))
  pagina('marca/foto.png')
  assert.equal((await chamar(dir, ['p.html'])).codigo, 0, 'canario: foto em pasta comum passa')
  for (const src of ['.env', '_contexto/foto.png', '_Memoria/foto.png', 'dados/foto.png', '.claude/foto.png', 'clientes.xlsx', 'notas.md', 'lista.csv', 'contrato.pdf', 'outra.html']) {
    pagina(src)
    const r = await chamar(dir, ['p.html'])
    assert.equal(r.codigo, 1, src + ' passou')
    assert.ok(r.texto.includes('- ' + src + ': '), src + ' sem o nome na recusa: ' + r.texto)
    nadaSaiu(r)
  }
  // o nome de foto que e atalho pra pasta guardada tambem fica
  symlinkSync(join(dir, 'dados'), join(dir, 'fotos'), 'junction')
  pagina('fotos/foto.png')
  assert.equal((await chamar(dir, ['p.html'])).codigo, 1, 'o atalho pra dados/ passou')
}))

test('PS6: arquivo que a pagina ou o estilo dela chama e nao existe para o envio, com o nome', () => comPasta({
  'p.html': HTML('<link rel="stylesheet" href="css/a.css"><img src="sumiu.png"><img src="fotos">'), 'css/a.css': 'b{background:url(some-tambem.png)}', 'fotos/x.png': 'x',
}, async dir => {
  const r = await chamar(dir, ['p.html'])
  assert.equal(r.codigo, 1)
  assert.match(r.texto, /- sumiu\.png: .*não existe.*Traga o arquivo/)
  assert.match(r.texto, /- fotos: /, 'pasta no lugar do arquivo')
  assert.match(r.texto, /- some-tambem\.png \(chamado por css\/a\.css\): .*não existe/)
  nadaSaiu(r)
}))

test('PS7: pagina com pendencia e recusada, dizendo a linha', () => comPasta({ 'js/a.js': "const fone = '[PREENCHER]'\n" }, async dir => {
  const com = async corpo => { writeFileSync(join(dir, 'p.html'), HTML(corpo)); return chamar(dir, ['p.html']) }
  for (const marca of ['[PREENCHER]', '[preencher: prazo]', '[a preencher]', '[a confirmar]', '[A Confirmar com o cliente]', '[confirmar]', '[a definir]', '{{NOME}}', '{{ nome do cliente }}', '{{']) {
    const r = await com(`<p>Oi</p>\n<p>Prazo: ${marca}</p>`)
    assert.equal(r.codigo, 1, marca + ' passou')
    assert.ok(r.texto.includes(`linha 4: ficou ${marca}`), marca + ' sem a linha: ' + r.texto)
    nadaSaiu(r)
  }
  // "XX" no lugar de numero, no texto que a pessoa le
  for (const [texto, marca] of [['[à confirmar]'], ['[à preencher]'], ['R$ XX,XX'], ['R$ X'], ['XX%'], ['XX dias'], ['XX/XX/2026', 'XX/XX'], ['(XX) XXXXX-XXXX', 'XXXXX-XXXX'], ['XX cm']]) {
    const r = await com(`<p>Oi</p>\n<p>Prazo: <b>${texto}</b></p>`)
    assert.equal(r.codigo, 1, texto + ' passou')
    assert.ok(r.texto.includes(`linha 4: ficou ${marca ?? texto} sem resposta`), texto + ' sem a linha: ' + r.texto)
  }
  // colchete e espaco escritos em codigo de HTML aparecem iguais na tela, e a linha continua certa depois deles
  for (const [texto, marca] of [['&#91;PREENCHER&#93;', '[PREENCHER]'], ['&#x5B;a confirmar&#x5d;', '[a confirmar]'], ['R$&nbsp;XX,XX', 'R$ XX,XX']]) {
    const r = await com(`<p>&amp;&#10;&nbsp;Oi</p>\n<p>Prazo: <b>${texto}</b></p>`)
    assert.equal(r.codigo, 1, texto + ' passou')
    assert.ok(r.texto.includes(`linha 4: ficou ${marca} sem resposta`), texto + ' sem a linha: ' + r.texto)
  }
  // e dentro do campo e da descricao da foto, que a tela tambem mostra
  for (const campo of ['<input value="&#91;PREENCHER&#93;">', '<img src="data:," alt="&#91;PREENCHER&#93;">']) assert.match((await com(`<p>Oi</p>\n${campo}`)).texto, /linha 4: ficou \[PREENCHER\] sem resposta/, campo)
  const duas = await com('[PREENCHER:\n em meses] e [a confirmar]')
  assert.match(duas.texto, /linha 3: ficou \[PREENCHER: em meses\]/)
  assert.match(duas.texto, /linha 4: ficou \[a confirmar\]/)
  // no codigo a marca tambem conta, na pagina e no arquivo que vai junto
  for (const marca of ['[PREENCHER]', '[a confirmar]', '{{LOJA}}']) assert.ok((await com(`<script>\nlet loja = '${marca}'\n</script>`)).texto.includes(`linha 4: ficou ${marca}`), marca + ' no script passou')
  assert.match((await com('<script src="js/a.js"></script>')).texto, /js\/a\.js, linha 1: ficou \[PREENCHER\]/)
}))

test('PS8: texto e codigo de verdade nao sao pendencia', () => comPasta({
  'p.html': HTML('<p>Valor a confirmar com o cliente. Como preencher o [Kit 3].</p><script>const l = [confirmar, definir]; acoes[preencher](); const e = <b style={{color: cor}}>x</b>; const mascara = "XX/XX/XXXX"</script>'
    // tamanho de roupa, seculo, campo de formulario, e imagem e letra embutidas, que podem ter "XX/XX" no meio
    + '<p>Camiseta XXG, tamanhos XX G M P, arte do século XX.</p><input placeholder="XX/XX/XXXX"><img src="data:image/png;base64,AA/XX/XX+R$XX"><style>.a{src:url(data:font/woff2;base64,AA/XX/XX/+XX%)}</style>'),
}, async dir => {
  const r = await chamar(dir, ['p.html'])
  assert.equal(r.codigo, 0, r.texto)
}))

test('PS9: cada envio sai num ramo sorteado, com endereco proprio e sem o nome do cliente', () => comPasta({ 'proposta-acme.html': HTML('oi') }, async dir => {
  const ramos = []
  for (let i = 0; i < 2; i++) {
    const r = await chamar(dir, ['proposta-acme.html'])
    assert.equal(r.codigo, 0, r.texto)
    const [{ args }] = r.envios
    assert.deepEqual(args.slice(0, 4), ['pages', 'deploy', 'site', '--project-name=loja-teste'])
    const ramo = args[4].replace('--branch=', '')
    assert.match(ramo, /^[0-9a-f]{20}$/)
    assert.ok(!args.join(' ').includes('acme'), 'o nome do cliente foi pro envio')
    assert.ok(r.texto.includes(`https://${ramo}.loja-teste.pages.dev`), r.texto)
    assert.ok(!/https:\S*acme/.test(r.texto), 'o nome do cliente foi pro endereco')
    ramos.push(ramo)
  }
  assert.notEqual(ramos[0], ramos[1])
}))

test('PS10: --fixo vai pro endereco principal do projeto e diz, antes e depois, que troca tudo que estava la', () => comPasta({ 'venda.html': HTML('oi') }, async dir => {
  const r = await chamar(dir, ['venda.html', '--fixo'], { nuvem: cloudflare({ principal: 'producao' }) })
  assert.equal(r.codigo, 0, r.texto)
  assert.equal(r.envios[0].args[4], '--branch=producao')
  assert.match(r.texto, /https:\/\/loja-teste\.pages\.dev\s/)
  assert.match(r.texto, /Trocou tudo que estava nele: a página, as fotos e qualquer outra página que morasse ali/)
  assert.match((await chamar(dir, ['venda.html', '--fixo', '--ensaio'])).texto, /endereço principal do projeto loja-teste e troca tudo que está nele/)
  for (const args of [['venda.html'], ['venda.html', '--ensaio']]) assert.ok(!/troca|trocou/i.test((await chamar(dir, args)).texto), 'o link proprio nao troca nada')
  // o nome do ramo vem da conta e vai pro terminal: o que tem caractere de comando para antes
  const estranho = await chamar(dir, ['venda.html', '--fixo'], { nuvem: cloudflare({ principal: 'main&calc' }) })
  assert.equal(estranho.codigo, 1)
  assert.equal(estranho.envios.length, 0)
}))

test('PS11: projeto que falta nasce antes do envio, e so quando a Cloudflare diz que ele falta', () => comPasta({ 'p.html': HTML('oi') }, async dir => {
  const base = `https://api.cloudflare.com/client/v4/accounts/${CONTA}/pages/projects`
  const novo = await chamar(dir, ['p.html'], { nuvem: cloudflare({ existe: false }) })
  assert.equal(novo.codigo, 0, novo.texto)
  assert.deepEqual(novo.chamadas.map(c => [c.metodo, c.url, c.corpo]), [['GET', base + '/loja-teste', null], ['POST', base, { name: 'loja-teste', production_branch: 'main' }]])
  assert.ok(novo.chamadas.every(c => c.chave === 'Bearer ' + CHAVE && c.prazo), 'chave no cabecalho e prazo em toda chamada')
  assert.equal(novo.envios.length, 1)
  const existe = await chamar(dir, ['p.html'])
  assert.deepEqual(existe.chamadas.map(c => c.metodo), ['GET'])
  // conta errada tambem responde 404: criar projeto ali seria chute
  const errada = await chamar(dir, ['p.html'], { nuvem: cloudflare({ recusa: { status: 404, code: 7003, message: 'Could not route' } }) })
  assert.equal(errada.codigo, 1)
  assert.deepEqual(errada.chamadas.map(c => c.metodo), ['GET'])
  assert.equal(errada.envios.length, 0)
}))

test('PS12: nome de projeto ja usado por outra pessoa: o link leva o endereco que a Cloudflare deu', () => comPasta({ 'p.html': HTML('oi') }, async dir => {
  const r = await chamar(dir, ['p.html'], { nuvem: cloudflare({ existe: false, dominio: 'loja-teste-4xk.pages.dev' }) })
  assert.match(r.texto, /https:\/\/[0-9a-f]{20}\.loja-teste-4xk\.pages\.dev/)
}))

test('PS13: nenhum valor de chave sai na tela, nem quando a Cloudflare repete ela no erro', () => comPasta({ 'p.html': HTML('oi') }, async dir => {
  const eco = `conta ${CONTA} com a chave ${CHAVE}`
  const casos = {
    'deu certo': {},
    'API recusou': { nuvem: cloudflare({ recusa: { status: 500, code: 1, message: eco } }) },
    'rede caiu': { nuvem: cloudflare({ cai: new Error(eco) }) },
    'programa falhou': { prog: programa({ codigo: 1, saida: `[ERROR] falhou: ${eco}\n` }) },
    'programa estourou aqui dentro': { prog: programa(new Error(eco)) },
  }
  for (const [nome, op] of Object.entries(casos)) {
    const r = await chamar(dir, ['p.html'], op)
    assert.ok(r.texto.length > 20, 'canario: houve texto na tela: ' + nome)
    assert.ok(!r.texto.includes(CHAVE) && !r.texto.includes(CONTA), nome + ': chave na tela: ' + r.texto)
    if (['API recusou', 'programa falhou', 'programa estourou aqui dentro'].includes(nome)) assert.ok(r.texto.includes('conta (chave) com a chave (chave)'), nome + ': canario: o recado repetia a chave: ' + r.texto)
  }
}))

test('PS14: --ensaio monta e lista, sem rede, sem programa e sem precisar de chave', () => comPasta({ 'p.html': HTML('<img src="a.png">'), 'a.png': 'x' }, async dir => {
  const r = await chamar(dir, ['p.html', '--ensaio'], { env: {} })
  assert.equal(r.codigo, 0, r.texto)
  assert.match(r.texto, /- a\.png/)
  assert.match(r.texto, /nada saiu deste computador/)
  nadaSaiu(r)
  assert.match((await chamar(dir, ['p.html', '--ensaio'])).texto, /projeto loja-teste/, 'com o .env, o ensaio diz o projeto pro aviso')
}))

test('PS15: sem chave, ou com conta e projeto fora do formato, diz o nome do que arrumar e nao sai do computador', () => comPasta({ 'p.html': HTML('oi') }, async dir => {
  const casos = [
    [{ ...ENV, CLOUDFLARE_API_TOKEN: '', CLOUDFLARE_PROJECT_NAME: undefined }, /CLOUDFLARE_API_TOKEN, CLOUDFLARE_PROJECT_NAME/],
    [{ ...ENV, CLOUDFLARE_ACCOUNT_ID: 'loja/../outra' }, /CLOUDFLARE_ACCOUNT_ID/],
    ...['loja & calc', 'Loja', '-loja', 'loja.teste', '%PATH%'].map(n => [{ ...ENV, CLOUDFLARE_PROJECT_NAME: n }, /CLOUDFLARE_PROJECT_NAME/]),
  ]
  for (const [env, espera] of casos) {
    const r = await chamar(dir, ['p.html'], { env })
    assert.equal(r.codigo, 1, `${env.CLOUDFLARE_ACCOUNT_ID} ${env.CLOUDFLARE_PROJECT_NAME} passou`)
    assert.match(r.texto, espera)
    nadaSaiu(r)
  }
}))

test('PS16: arquivo maior que o limite da Cloudflare e recusado antes de enviar, dizendo qual', () => comPasta({ 'p.html': HTML('<video src="video.mp4"></video>'), 'video.mp4': '' }, async dir => {
  truncateSync(join(dir, 'video.mp4'), LIMITE)
  assert.equal(LIMITE, 25 * 1024 * 1024)
  assert.equal((await chamar(dir, ['p.html', '--ensaio'])).codigo, 0, 'canario: no limite passa')
  truncateSync(join(dir, 'video.mp4'), LIMITE + 1024 * 1024)
  const r = await chamar(dir, ['p.html'])
  assert.equal(r.codigo, 1)
  assert.match(r.texto, /- video\.mp4: tem 26,0 MB, e a Cloudflare aceita até 25 MB por arquivo\. Diminua/)
  nadaSaiu(r)
  // a propria pagina, com foto demais embutida
  truncateSync(join(dir, 'p.html'), LIMITE + 1024 * 1024)
  assert.match((await chamar(dir, ['p.html'])).texto, /- p\.html: tem 26,0 MB/)
}))

test('PS17: so publica pagina HTML que existe', () => comPasta({ 'notas.md': '<html>', '.env': '<html>', 'fala.html': 'so um texto solto', 'capa.htm': HTML('oi') }, async dir => {
  assert.equal((await chamar(dir, ['capa.htm'])).codigo, 0, 'canario: .htm passa')
  for (const f of ['notas.md', '.env', 'fala.html', 'sumiu.html']) {
    const r = await chamar(dir, [f])
    assert.equal(r.codigo, 1, f + ' passou')
    assert.ok(r.texto.includes(f), r.texto)
    nadaSaiu(r)
  }
  // pagina que esta ali e nao abre (presa por outro programa) nao manda a pessoa procurar arquivo
  assert.match((await chamar(dir, ['sumiu.html'])).texto, /Não achei a página/)
  mkdirSync(join(dir, 'presa.html'))
  const presa = await chamar(dir, ['presa.html'])
  assert.equal(presa.codigo, 1)
  assert.match(presa.texto, /presa\.html está aí, mas não consegui abrir[^]*Feche o programa/)
}))

test('PS18: a copia temporaria sai do computador no sucesso, no ensaio, na recusa e na falha', () => comPasta({ 'p.html': HTML('oi'), 'ruim.html': HTML('[PREENCHER]') }, async dir => {
  const casos = [['p.html'], ['p.html', '--ensaio'], ['ruim.html'], ['sumiu.html']]
  for (const args of casos) { await chamar(dir, args); assert.deepEqual(readdirSync(join(dir, 'temp')), [], args.join(' ')) }
  const r = await chamar(dir, ['p.html'], { prog: programa(new Error('caiu')) })
  assert.equal(r.envios.length, 1, 'canario: chegou a montar e enviar')
  assert.equal(r.codigo, 1)
  assert.deepEqual(readdirSync(join(dir, 'temp')), [], 'sobrou depois da falha')
}))

test('PS19: envio que falha vira frase com o que fazer, e nunca diz que esta no ar', () => comPasta({ 'p.html': HTML('oi') }, async dir => {
  const casos = [
    [{ codigo: 1, saida: "'npx' is not recognized as an internal or external command" }, /npx.*Node/],
    [{ codigo: null, saida: 'spawn npx ENOENT' }, /npx.*Node/],
    [{ codigo: 1, saida: 'Wrangler requires at least Node.js v22.19.0. You are using v22.1.0.' }, /Node mais novo/],
    [{ codigo: 1, saida: 'X [ERROR] A request to the Cloudflare API failed.\n\n  Authentication error [code: 10000]' }, /permissão "Cloudflare Pages"/],
    [{ codigo: null, saida: '', estourou: true }, /passou de 8 minutos/],
    [{ codigo: 1, saida: `${ESC}[31mX ${ESC}[41;31m[${ESC}[41;97mERROR${ESC}[41;31m]${ESC}[0m fetch failed\n\nIf you think this is a bug then please create an issue` }, /a internet caiu no meio/],
    [{ codigo: 1, saida: 'npm error code ENOTFOUND\nnpm error network request to https://registry.exemplo.invalido failed' }, /a internet caiu no meio/],
    [{ codigo: 1, saida: `${ESC}[31m[ERROR]${ESC}[0m algo quebrou` }, /\n\[ERROR\] algo quebrou$/],
    [{ codigo: 1, saida: 'linha solta\n[ERROR] Failed to upload files. Please try again.' }, /Rode de novo[^]*Failed to upload files/],
  ]
  for (const [resposta, espera] of casos) {
    const r = await chamar(dir, ['p.html'], { prog: programa(resposta) })
    assert.equal(r.codigo, 1, JSON.stringify(resposta))
    assert.match(r.texto, espera)
    assert.ok(!/No ar|https:/.test(r.texto), 'disse que esta no ar: ' + r.texto)
    assert.ok(!r.texto.includes(ESC), 'codigo de cor na tela')
  }
  // as duas primeiras sao as respostas de verdade a uma chave inventada (2026-12-30)
  for (const recusa of [{ status: 401, code: 10000, message: 'Authentication error' }, { status: 400, code: 9106, message: 'Authentication failed (status: 400)' }, { status: 403, code: 1, message: 'sem permissao' }]) {
    const sem = await chamar(dir, ['p.html'], { nuvem: cloudflare({ recusa }) })
    assert.match(sem.texto, /Nada foi pro ar[^]*permissão "Cloudflare Pages"/, String(recusa.status))
  }
  assert.match((await chamar(dir, ['p.html'], { nuvem: cloudflare({ cai: new TypeError('fetch failed') }) })).texto, /Confira a internet/)
}))

test('PS20: link de clicar pra arquivo do computador vira aviso, e a pagina sobe sem ele', () => comPasta({
  'p.html': HTML('<a href="contrato.pdf">contrato</a> <a href="#fim">fim</a> <a href="https://wa.me/5511">zap</a> <a href="tel:+5511">fone</a>'), 'contrato.pdf': 'x',
}, async dir => {
  const r = await chamar(dir, ['p.html'])
  assert.equal(r.codigo, 0, r.texto)
  assert.deepEqual(r.envios[0].arquivos, ['index.html'])
  assert.match(r.texto, /link[^]*voltam pra ela mesma[^]*: contrato\.pdf\./)
  // o link que ja e da propria pagina esta certo como esta
  writeFileSync(join(dir, 'p.html'), HTML('<a href="/">inicio</a> <a href="./">inicio</a> <a href="p.html#fim">fim</a> <a href="index.html">inicio</a> <a href="./grande.png"><img src="grande.png"></a>'))
  writeFileSync(join(dir, 'grande.png'), 'x')
  const limpa = await chamar(dir, ['p.html'])
  assert.equal(limpa.codigo, 0, limpa.texto)
  assert.ok(!limpa.texto.includes('Atenção'), limpa.texto)
}))

// npx de mentira no PATH, numa pasta com espaco: prova o caminho inteiro, do shell ao que o programa recebe
function npxFalso(pasta, corpo) {
  mkdirSync(pasta, { recursive: true })
  writeFileSync(join(pasta, 'falso.mjs'), corpo)
  writeFileSync(join(pasta, 'npx.cmd'), `@"${process.execPath}" "%~dp0falso.mjs" %*\r\n`)
  writeFileSync(join(pasta, 'npx'), `#!/bin/sh\nexec "${process.execPath}" "$(dirname "$0")/falso.mjs" "$@"\n`)
  chmodSync(join(pasta, 'npx'), 0o755)
  const semPath = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== 'PATH'))
  return { ...semPath, ...ENV, PATH: pasta + delimiter + (process.env.PATH ?? process.env.Path) }
}

test('PS21: sobe pelo npx com pasta de usuario que tem espaco no nome', () => comPasta({ 'Maria Silva/pagina da loja.html': HTML('<img src="foto 1.png">'), 'Maria Silva/foto 1.png': 'x' }, async dir => {
  const prova = join(dir, 'prova.json')
  const env = npxFalso(join(dir, 'Maria Silva/programas do node'), `
    import { readdirSync, writeFileSync } from 'node:fs'
    writeFileSync(${JSON.stringify(prova)}, JSON.stringify({ args: process.argv.slice(2), arquivos: readdirSync('site').sort(), ao_lado: readdirSync('.'), chave: process.env.CLOUDFLARE_API_TOKEN, conta: process.env.CLOUDFLARE_ACCOUNT_ID }))
    console.log('Deployment complete!')`)
  mkdirSync(join(dir, 'Maria Silva/temp do windows'))
  const tela = []
  const codigo = await publicar([join(dir, 'Maria Silva/pagina da loja.html')], { env, pedir: cloudflare().pedir, log: t => tela.push(t), erro: t => tela.push(t), temp: join(dir, 'Maria Silva/temp do windows') })
  assert.equal(codigo, 0, tela.join('\n'))
  const p = JSON.parse(readFileSync(prova, 'utf8'))
  assert.deepEqual(p.args.slice(0, 6), ['--yes', 'wrangler@4', 'pages', 'deploy', 'site', '--project-name=loja-teste'])
  assert.match(p.args[6], /^--branch=[0-9a-f]{20}$/)
  assert.equal(p.args.length, 7)
  assert.deepEqual([p.arquivos, p.ao_lado, p.chave, p.conta], [['foto 1.png', 'index.html'], ['site'], CHAVE, CONTA])
  assert.deepEqual(readdirSync(join(dir, 'Maria Silva/temp do windows')), [])
}))

const cochilar = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
function ate(quando) { for (let i = 0; i < 600; i++) { if (quando()) return true; cochilar(50) } return false }
const vivo = pid => { try { process.kill(pid, 0); return true } catch { return false } }

test('PS22: programa que passa do prazo e derrubado, com tudo que ele abriu', t => comPasta({}, async dir => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const marca = join(dir, 'pid.txt')
  const env = npxFalso(join(dir, 'bin'), `
    import { renameSync, writeFileSync } from 'node:fs'
    writeFileSync(${JSON.stringify(marca + '.parcial')}, String(process.pid)); renameSync(${JSON.stringify(marca + '.parcial')}, ${JSON.stringify(marca)})
    setInterval(() => {}, 1000)`)
  let pid = 0
  try {
    const espera = rodarWrangler(['pages', 'deploy', 'site'], { cwd: dir, env, prazo: 1000 })
    assert.ok(ate(() => existsSync(marca)), 'canario: o programa de mentira subiu')
    pid = Number(readFileSync(marca, 'utf8'))
    assert.ok(vivo(pid), 'canario: ele segue vivo antes do prazo')
    t.mock.timers.tick(1000)
    const r = await espera
    assert.equal(r.estourou, true)
    assert.ok(ate(() => !vivo(pid)), 'o programa seguiu rodando sozinho')
    pid = 0
  } finally { if (pid) try { process.kill(pid) } catch {} }
}))

test('PS23: pelo terminal, o ensaio sai 0, a recusa sai 1 e o uso errado sai 2', () => comPasta({ 'p.html': HTML('oi'), 'ruim.html': HTML('{{X}}') }, dir => {
  // sem chave no ambiente: nem com defeito este teste chega na rede
  const rodar = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dir, encoding: 'utf8', timeout: 60_000, env: { ...process.env, CLOUDFLARE_API_TOKEN: '' } })
  const bom = rodar('p.html', '--ensaio')
  assert.equal(bom.status, 0, bom.stderr)
  assert.match(bom.stdout, /- p\.html/)
  assert.equal(rodar('ruim.html', '--ensaio').status, 1)
  const link = 'https://0123456789abcdef0123.loja-teste.pages.dev'
  assert.equal(rodar('p.html', '--mesmo-link', link, '--ensaio').status, 0, 'canario: a opcao certa passa')
  for (const args of [[], ['p.html', 'ruim.html'], ['p.html', '--tudo'], ['--ensaio'], ['p.html', '--mesmo-link'], ['p.html', '--mesmo-link', '--ensaio'], ['p.html', '--fixo', '--mesmo-link', link], ['--mesmo-link', link]]) {
    const r = rodar(...args)
    assert.equal(r.status, 2, args.join(' '))
    assert.match(r.stderr, /uso: /)
  }
}))

test('PS24: a SKILL ensaia antes, publica pelo script, avisa do --fixo e diz que falta prova numa conta de verdade', () => {
  const skill = readFileSync(new URL('../SKILL.md', import.meta.url), 'utf8').replace(/\s+/g, ' ')
  const comando = `.claude/skills/publicar-site/scripts/${basename(SCRIPT)}`
  const ensaio = skill.indexOf(`node --env-file=.env ${comando} <pagina.html> --ensaio`)
  assert.ok(ensaio > 0, 'sem o comando do ensaio')
  assert.ok(skill.lastIndexOf(`node --env-file=.env ${comando} <pagina.html>`) > ensaio, 'o envio vem depois do ensaio')
  assert.ok(skill.includes('Este envio está ainda sem prova numa conta de verdade'), 'nao diz que falta prova')
  const passo = n => skill.slice(skill.indexOf(` ${n}. `, skill.indexOf('## Workflow')), skill.indexOf(` ${n + 1}. `, skill.indexOf('## Workflow')))
  const exige = (texto, frases) => { for (const f of frases) assert.ok(texto.includes(f), 'falta: ' + f) }
  exige(passo(2), ['Se é a correção de uma delas', '`--mesmo-link <link>`', '<link rel="preload" href="fotos/a.png">'])
  exige(passo(3), ['Com `--fixo`, a segunda linha diz também que o envio troca tudo que está no endereço principal: a página, as fotos e qualquer outra página que more ali', 'Com `--mesmo-link`'])
  exige(passo(4), ['`timeout` de 600000', '`--fixo`', '`--mesmo-link <link>`'])
  const depois = skill.slice(skill.indexOf(' 5. ', skill.indexOf('## Workflow')))
  exige(depois, ['Abrir o link, conferir que a página e as fotos aparecem, e só então entregar', '`links-publicados.md`', 'Publicar só pelo script'])
  // tirar do ar: a troca no mesmo link vem antes de apagar, e apagar o projeto vem por ultimo
  const tirar = depois.slice(depois.indexOf('Tirar do ar'))
  const ordem = ['--mesmo-link', 'pages deployment list', 'pages deployment delete', 'Apagar o projeto'].map(f => tirar.indexOf(f))
  assert.ok(ordem.every((p, i) => p > (ordem[i - 1] ?? -1)), 'ordem de tirar do ar: ' + ordem)
  exige(tirar, ['o envio mais novo de cada link não se apaga'])
})

// ---- o link que o cliente ja tem

const linkNovo = r => /No ar: (https:\S+)/.exec(r.texto)?.[1]
const SORTEIO = '0123456789abcdef0123', REGISTRO = 'links-publicados.md'

test('PS25: pagina corrigida vai pro link que o cliente ja tem, e antes de sair outro a tela mostra os que ja sairam', () => comPasta({ 'proposta-acme.html': HTML('R$ 1.500') }, async dir => {
  const primeira = await chamar(dir, ['proposta-acme.html']), link = linkNovo(primeira)
  assert.ok(!primeira.texto.includes('--mesmo-link'), 'na primeira vez nao ha link antigo pra lembrar')
  // a versao nova costuma ter outro nome, porque a data vai no nome do arquivo
  writeFileSync(join(dir, 'proposta-acme-2.html'), HTML('R$ 15.000'))
  for (const args of [['proposta-acme-2.html', '--ensaio'], ['proposta-acme-2.html']]) {
    const r = await chamar(dir, args)
    assert.equal(r.codigo, 0, r.texto)
    assert.ok(r.texto.includes(`| proposta-acme.html | ${link}`), 'nao mostrou o link que o cliente tem: ' + r.texto)
    assert.match(r.texto, /continua com a versão antiga[^]*--mesmo-link/)
  }
  const certa = await chamar(dir, ['proposta-acme-2.html', '--mesmo-link', link])
  assert.equal(certa.codigo, 0, certa.texto)
  assert.equal(certa.envios[0].args[4], primeira.envios[0].args[4], 'foi pra outro ramo')
  assert.equal(certa.envios[0].pagina, HTML('R$ 15.000'))
  assert.ok(certa.texto.includes(`No ar, no mesmo link: ${link}\n`), certa.texto)
  assert.match(certa.texto, /Quem já tem esse link vê agora esta página/)
}))

test('PS26: cada link fica anotado ao lado da pagina, e a anotacao nao sobe nem derruba o envio', () => comPasta({ 'clientes/acme/proposta.html': HTML('oi') }, async dir => {
  const pagina = 'clientes/acme/proposta.html', registro = join(dir, 'clientes/acme', REGISTRO)
  const linhas = () => readFileSync(registro, 'utf8').split('\n').filter(l => l.startsWith('- '))
  for (const [args, op] of [[[pagina, '--ensaio']], [[pagina, '--fixo']], [[pagina], { prog: programa({ codigo: 1, saida: 'x' }) }]]) {
    await chamar(dir, args, op)
    assert.ok(!existsSync(registro), 'anotou sem link novo no ar: ' + args.join(' '))
  }
  const um = await chamar(dir, [pagina]), dois = await chamar(dir, [pagina])
  assert.deepEqual(linhas().map(l => l.replace(/^- \d{4}-\d{2}-\d{2} /, '')), [um, dois].map(r => `| proposta.html | ${linkNovo(r)}`))
  assert.match(readFileSync(registro, 'utf8'), /não apag/i, 'o arquivo nao diz pra que serve')
  assert.deepEqual(dois.envios[0].arquivos, ['index.html'])
  // com muito envio, a tela mostra os ultimos e tambem os desta pagina
  writeFileSync(registro, ['- 2026-01-02 | proposta.html | https://a.invalido', ...[1, 2, 3, 4, 5, 6, 7].map(n => `- 2026-02-0${n} | outra${n}.html | https://b${n}.invalido`), ''].join('\n'))
  const cheia = (await chamar(dir, [pagina, '--ensaio'])).texto
  assert.deepEqual([...cheia.matchAll(/https:\/\/(\w+)\.invalido/g)].map(m => m[1]), ['a', 'b3', 'b4', 'b5', 'b6', 'b7'])
  assert.ok(!/invalido/.test((await chamar(dir, [pagina, '--fixo', '--ensaio'])).texto), 'no endereco principal nao ha link antigo pra corrigir')
  // sem conseguir anotar, a pagina esta no ar do mesmo jeito
  rmSync(registro)
  mkdirSync(registro)
  const preso = await chamar(dir, [pagina])
  assert.equal(preso.codigo, 0, preso.texto)
  assert.match(preso.texto, /No ar: https[^]*Não consegui anotar/)
}))

test('PS27: --mesmo-link so aceita link que este comando deu, e do projeto do .env', () => comPasta({ 'p.html': HTML('oi') }, async dir => {
  for (const jeito of [`https://${SORTEIO}.loja-teste.pages.dev`, `https://${SORTEIO}.loja-teste.pages.dev/?fbclid=1`, `${SORTEIO}.loja-teste.pages.dev/`, `HTTPS://${SORTEIO.toUpperCase()}.Loja-Teste.pages.dev`]) {
    const r = await chamar(dir, ['p.html', '--mesmo-link', jeito])
    assert.equal(r.envios[0]?.args[4], `--branch=${SORTEIO}`, 'canario: ' + jeito + ': ' + r.texto)
  }
  const ruins = ['https://loja-teste.pages.dev', 'https://abc12345.loja-teste.pages.dev', `https://${SORTEIO.slice(1)}.loja-teste.pages.dev`, `https://${SORTEIO}a.loja-teste.pages.dev`,
    `https://${SORTEIO}.loja.invalido`, `https://${SORTEIO}.loja-teste.pages.dev.golpe.invalido`, `https://${SORTEIO}&calc.loja-teste.pages.dev`, 'main']
  for (const link of ruins) {
    const r = await chamar(dir, ['p.html', '--mesmo-link', link])
    assert.equal(r.codigo, 1, link + ' passou')
    assert.ok(r.texto.includes(link) && r.texto.includes('--fixo'), r.texto)
    nadaSaiu(r)
  }
  const outro = await chamar(dir, ['p.html', '--mesmo-link', `https://${SORTEIO}.outra-loja.pages.dev`])
  assert.equal(outro.codigo, 1)
  assert.equal(outro.envios.length, 0, 'enviou pra outro projeto')
  assert.match(outro.texto, /outra-loja\.pages\.dev[^]*loja-teste\.pages\.dev[^]*CLOUDFLARE_PROJECT_NAME/)
}))

test('PS28: antes de trocar, o ensaio diz que pagina esta naquele link, e avisa quando ele nao esta anotado ali', () => comPasta({ 'acme.html': HTML('a'), 'beta.html': HTML('b') }, async dir => {
  const link = linkNovo(await chamar(dir, ['beta.html']))
  const r = await chamar(dir, ['acme.html', '--mesmo-link', link, '--ensaio'])
  assert.equal(r.codigo, 0, r.texto)
  assert.match(r.texto, /Esse link hoje mostra beta\.html, de \d{4}-\d{2}-\d{2}\. Quem tem ele vai ver esta página/)
  assert.ok(!/continua com a versão antiga/.test(r.texto))
  nadaSaiu(r)
  const solto = await chamar(dir, ['acme.html', '--mesmo-link', `https://${SORTEIO}.loja-teste.pages.dev`, '--ensaio'])
  assert.match(solto.texto, /não está anotado em links-publicados\.md[^]*Confira se ele é mesmo de quem vai receber esta página/)
}))

// ---- o que a lista diz tem de ser o que sobe

test('PS29: o arquivo sobe com o nome que a pagina usa, e o mesmo nome escrito de dois jeitos e recusado', () => comPasta({ 'fotos/sala.png': 'x', 'fotos/cozinha.png': 'x' }, async dir => {
  // no Windows e no Mac as duas grafias sao a mesma pasta; no Linux a outra grafia nao existe, e a recusa e essa
  const mesmaPasta = existsSync(join(dir, 'FOTOS/sala.png'))
  const com = corpo => { writeFileSync(join(dir, 'p.html'), HTML(corpo)); return chamar(dir, ['p.html']) }
  const trocada = await com('<img src="Fotos/Sala.png">')
  if (mesmaPasta) assert.deepEqual([trocada.codigo, trocada.envios[0]?.arquivos], [0, ['Fotos/Sala.png', 'index.html']], trocada.texto)
  for (const corpo of ['<img src="Fotos/sala.png"><img src="fotos/cozinha.png">', '<img src="fotos/sala.png"><img src="fotos/Sala.png">']) {
    const r = await com(corpo)
    assert.equal(r.codigo, 1, corpo + ' passou')
    assert.match(r.texto, mesmaPasta ? /- fotos\/(?:cozinha|Sala)\.png: [^\n]*maiúscula/ : /não existe/)
    nadaSaiu(r)
  }
}))

test('PS30: o que a pagina cita, existe aqui e nao sobe vira aviso, com o jeito de levar', async () => {
  const casos = {
    'foto que carrega ao rolar': [HTML('<img data-src="a b.png">'), { 'a b.png': 'x' }, 'a b.png'],
    'foto do cartao do link': [HTML('oi').replace('</head>', '<meta property="og:image" content="capa.png"></head>'), { 'capa.png': 'x' }, 'capa.png'],
    'fundo do body': [HTML('oi').replace('<body>', '<body background="a.png">'), { 'a.png': 'x' }, 'a.png'],
    'import dentro do .js': [HTML('<script type="module" src="js/app.js"></script>'), { 'js/app.js': "import './util.js'", 'js/util.js': 'x' }, 'js/util.js'],
    'foto no .js, que o navegador procura a partir da pagina': [HTML('<script src="js/app.js"></script>'), { 'js/app.js': "foto.src = 'fotos/a.png'", 'fotos/a.png': 'x' }, 'fotos/a.png'],
    'foto no script da pagina': [HTML('<script>const t = "a.png?v=2"</script>'), { 'a.png': 'x' }, 'a.png'],
    'foto dentro do SVG': [HTML('<object data="a.svg"></object>'), { 'a.svg': '<svg><image href="b.png"/></svg>', 'b.png': 'x' }, 'b.png'],
    'image-set no estilo': [HTML('<style>.a{background:image-set("a.png" 1x)}</style>'), { 'a.png': 'x' }, 'a.png'],
    'foto de fora da pasta': [HTML('<img data-src="../a.png">'), { '../a.png': 'x' }, '../a.png'],
  }
  for (const [caso, [pagina, arquivos, nome]] of Object.entries(casos)) {
    await comPasta({ 'site/p.html': pagina, ...Object.fromEntries(Object.entries(arquivos).map(([f, d]) => ['site/' + f, d])) }, async dir => {
      const r = await chamar(dir, ['site/p.html'])
      assert.equal(r.codigo, 0, caso + ': ' + r.texto)
      assert.ok(!r.envios[0].arquivos.includes(nome), 'canario: ' + caso + ' nao sobe sozinho')
      assert.ok(r.texto.includes(`não está subindo: ${nome}. `) && r.texto.includes('<link rel="preload" href="'), caso + ' ficou calado: ' + r.texto)
    })
  }
  await comPasta({
    'p.html': HTML('<img src="a.png"><script src="js/a.js"></script><p>veja www.loja.com.br e o arquivo.zip</p><!-- <img src="solta.png"> --><style>/* solta.png */</style><a href="grande.png">ver</a>'),
    'js/a.js': '/* solta.png */ foto.src = "a.png"; outra = "https://cdn.exemplo.invalido/solta.png"; sumiu = "nao-existe.png"', 'a.png': 'x', 'solta.png': 'x', 'grande.png': 'x',
  }, async dir => {
    const r = await chamar(dir, ['p.html'])
    assert.equal(r.codigo, 0, r.texto)
    assert.ok(!r.texto.includes('não está subindo'), 'avisou a toa: ' + r.texto)
  })
  // o jeito que o aviso ensina funciona, e com ele o aviso some
  await comPasta({ 'p.html': HTML('<img data-src="a.png">').replace('</head>', '<link rel="preload" href="a.png"></head>'), 'a.png': 'x' }, async dir => {
    const r = await chamar(dir, ['p.html'])
    assert.deepEqual(r.envios[0].arquivos, ['a.png', 'index.html'])
    assert.ok(!r.texto.includes('não está subindo'), r.texto)
  })
})

test('PS33: pagina com foto pesada solta num script passa em segundos', () => comPasta({ 'p.html': HTML(`<script>const foto = atob("${'QUJD'.repeat(500_000)}")</script>`) }, dir => {
  const r = spawnSync(process.execPath, [SCRIPT, 'p.html', '--ensaio'], { cwd: dir, encoding: 'utf8', timeout: 20_000 })
  assert.equal(r.status, 0, 'nao terminou em 20 segundos: ' + r.stderr)
}))

test('PS31: foto de formato que a internet nao mostra e recusada dizendo pra salvar em outro', () => comPasta({ 'foto.jfif': 'x', 'foto.HEIC': 'x', 'foto.bmp': 'x', 'plano.psd': 'x' }, async dir => {
  const com = src => { writeFileSync(join(dir, 'p.html'), HTML(`<img src="${src}">`)); return chamar(dir, ['p.html']) }
  for (const src of ['foto.jfif', 'foto.HEIC', 'foto.bmp']) {
    const r = await com(src)
    assert.equal(r.codigo, 1)
    assert.ok(r.texto.includes(`- ${src}: `) && /Salve como JPG ou PNG/.test(r.texto) && !/Tire ele dela/.test(r.texto), r.texto)
    nadaSaiu(r)
  }
  assert.match((await com('plano.psd')).texto, /Tire ele dela/)
}))

test('PS32: envio que a Cloudflare nao confirmou nao sai como certo', () => comPasta({ 'p.html': HTML('oi') }, async dir => {
  const r = await chamar(dir, ['p.html'], { prog: programa({ codigo: 0, saida: "Deployment complete! However, we couldn't ascertain the final status of your deployment." }) })
  assert.equal(r.codigo, 0, r.texto)
  assert.match(r.texto, /ainda não confirmou[^]*Abra o link antes de mandar[^]*https:\/\/[0-9a-f]{20}\.loja-teste\.pages\.dev/)
  assert.ok(!/No ar/.test(r.texto), r.texto)
  assert.match(readFileSync(join(dir, REGISTRO), 'utf8'), /p\.html \| https/)
  for (const opcao of [['--fixo'], ['--mesmo-link', `https://${SORTEIO}.loja-teste.pages.dev`]]) {
    const outro = await chamar(dir, ['p.html', ...opcao], { prog: programa({ codigo: 0, saida: "couldn't ascertain the final status" }) })
    assert.ok(outro.texto.includes('ainda não confirmou') && !/No ar|vê agora|Trocou/.test(outro.texto), outro.texto)
  }
}))
