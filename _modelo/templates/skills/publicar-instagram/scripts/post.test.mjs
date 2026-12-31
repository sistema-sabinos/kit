// Testes da leitura do post (imagens e legenda) e da copia em JPEG. A copia roda de verdade, com o que o Windows ou o Mac
// ja tem; o comando do Mac se confere tambem com um sips de mentira. Sem rede.
// Rodar: node --test post.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'

const requerer = createRequire(import.meta.url)
const { lerPost, converterPng } = requerer('./post.js')

const JPG = Buffer.from('ffd8ffe000104a464946', 'hex'), PNG = Buffer.from('89504e470d0a1a0a', 'hex')
const REDE = { rede: 'Instagram', letras: 2200 }
const ler = o => lerPost({ images: [], caption: '', legendaDe: null, ...o }, REDE)

async function comPasta(arquivos, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'post teste ç-'))
  try {
    for (const [nome, dado] of Object.entries(arquivos)) writeFileSync(join(dir, nome), dado)
    return await fn(dir)
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

// PNG de verdade, com transparencia: cor(x, y) devolve [r, g, b, a]
function png(largura, altura, cor) {
  const linhas = Array.from({ length: altura }, (_, y) => Buffer.from([0, ...Array.from({ length: largura }, (_, x) => cor(x, y)).flat()]))
  const pedaco = (tipo, dado) => {
    const t = Buffer.concat([Buffer.from(tipo), dado]), n = Buffer.alloc(4), c = Buffer.alloc(4)
    n.writeUInt32BE(dado.length)
    c.writeUInt32BE(crc32(t))
    return Buffer.concat([n, t, c])
  }
  const cabeca = Buffer.alloc(13)
  cabeca.writeUInt32BE(largura, 0)
  cabeca.writeUInt32BE(altura, 4)
  cabeca.set([8, 6], 8)
  return Buffer.concat([PNG, pedaco('IHDR', cabeca), pedaco('IDAT', deflateSync(Buffer.concat(linhas))), pedaco('IEND', Buffer.alloc(0))])
}

// largura e altura de um JPEG, do bloco SOF
function medida(d) {
  for (let i = 2; i < d.length; i += 2 + d.readUInt16BE(i + 2)) {
    if (d[i + 1] >= 0xc0 && d[i + 1] <= 0xc2) return `${d.readUInt16BE(i + 7)}x${d.readUInt16BE(i + 5)}`
  }
}

test('PO1: o tipo sai do comeco do arquivo, nunca do nome, e a ordem fica a pedida', () => comPasta({
  'b.jpg': JPG, 'a.png': PNG, 'renomeado.jpg': PNG, 'do-chrome.jfif': JPG,
}, dir => {
  const nomes = ['b.jpg', 'a.png', 'renomeado.jpg', 'do-chrome.jfif']
  const r = ler({ images: nomes.map(n => join(dir, n)) })
  assert.deepEqual(r.problemas, [])
  assert.deepEqual(r.imagens.map(i => [i.nome, i.tipo]), [['b.jpg', 'jpeg'], ['a.png', 'png'], ['renomeado.jpg', 'png'], ['do-chrome.jfif', 'jpeg']])
  assert.ok(r.imagens[0].dado.equals(JPG), 'canario: o arquivo foi lido')
}))

test('PO2: arquivo que nao existe, arquivo preso e pasta tem cada um o seu recado', () => comPasta({ 'certa.jpg': JPG, 'presa.jpg': JPG }, dir => {
  mkdirSync(join(dir, 'final'))
  // o Windows devolve EBUSY quando outro programa segura o arquivo
  const fs = requerer('node:fs'), lerDeVerdade = fs.readFileSync
  fs.readFileSync = (arquivo, ...resto) => {
    if (String(arquivo).endsWith('presa.jpg')) throw Object.assign(new Error('preso'), { code: 'EBUSY' })
    return lerDeVerdade(arquivo, ...resto)
  }
  try {
    const r = ler({ images: ['certa.jpg', 'sumiu.jpg', 'presa.jpg', 'final'].map(n => join(dir, n)), legendaDe: join(dir, 'post.md') })
    assert.deepEqual(r.imagens.map(i => i.nome), ['certa.jpg'], 'canario: a certa passou')
    assert.equal(r.problemas.length, 4, r.problemas.join('\n'))
    assert.match(r.problemas[0], /sumiu\.jpg: não achei esse arquivo/)
    assert.match(r.problemas[1], /presa\.jpg: o arquivo está aí, mas não consegui abrir\. Feche o programa/)
    assert.match(r.problemas[2], /final: é uma pasta/)
    assert.match(r.problemas[3], /post\.md: não achei esse arquivo/)
  } finally { fs.readFileSync = lerDeVerdade }
}))

test('PO3: o que nao e imagem JPG nem PNG por dentro e recusado, com o nome e o caminho da foto e do video', () => comPasta({
  'foto.heic': Buffer.from('00000018667479706865696300000000', 'hex'), 'foto.webp': 'RIFFxxxxWEBP', 'texto.jpg': 'oi', 'vazio.png': '', 'slide-02.mp4': Buffer.from('00000018667479706d703432', 'hex'),
}, dir => {
  const nomes = ['foto.heic', 'foto.webp', 'texto.jpg', 'vazio.png', 'slide-02.mp4']
  const r = ler({ images: nomes.map(n => join(dir, n)) })
  assert.deepEqual(r.imagens, [])
  assert.equal(r.problemas.length, 5)
  nomes.forEach((n, i) => assert.ok(r.problemas[i].includes(n + ': não é imagem JPG nem PNG por dentro. Se é foto, salve como JPG e rode de novo; vídeo se publica pelo aplicativo'), r.problemas[i]))
}))

test('PO4: a legenda sai do post.md inteira, com o R$50, e so a secao Legenda', () => comPasta({
  'windows.md': ['# Post: moedor', '', 'ia: nao', '', '## Legenda', 'Moedor por R$50, "no pix"', '', 'Amo café <3 e preço < 50', '', '## YouTube titulo', 'Outro texto', ''].join('\r\n'),
  'fim.md': '## Legenda\nsó isto',
  // o Bloco de Notas e o PowerShell podem gravar uma marca invisivel no comeco do arquivo
  'com-marca.md': String.fromCharCode(0xfeff) + '## Legenda\nsó isto',
  'minuscula.md': '## legenda\nsó isto',
}, dir => {
  const r = ler({ legendaDe: join(dir, 'windows.md') })
  assert.deepEqual(r.problemas, [])
  assert.equal(r.legenda, 'Moedor por R$50, "no pix"\n\nAmo café <3 e preço < 50')
  for (const f of ['fim.md', 'com-marca.md', 'minuscula.md']) assert.equal(ler({ legendaDe: join(dir, f) }).legenda, 'só isto', f)
  assert.equal(ler({ caption: 'direto' }).legenda, 'direto', 'o --caption segue valendo')
}))

test('PO5: post.md sem a legenda, com ela vazia ou com lugar por preencher e recusado', () => comPasta({
  'sem.md': '# Post\n\ntexto solto\n', 'vazia.md': '## Legenda\n\n## YouTube titulo\nx\n', 'molde.md': '## Legenda\nCompre já\n<texto do Instagram e do TikTok>\n',
}, dir => {
  for (const f of ['sem.md', 'vazia.md']) assert.match(ler({ legendaDe: join(dir, f) }).problemas.join(), new RegExp(f.replace('.', '[.]') + ': não achei texto na seção "## Legenda"[.] Pra sair sem legenda, tire o --legenda-de'))
  assert.match(ler({ legendaDe: '' }).problemas.join(), /não achei esse arquivo/, '--legenda-de sem o arquivo nao publica sem legenda')
  assert.deepEqual(ler({ legendaDe: join(dir, 'molde.md') }).problemas, ['a legenda ainda tem lugar por preencher: <texto do Instagram e do TikTok>. Ponha o dado de verdade'])
  // e as marcas da /humanizar, digitada ou no arquivo; o que so parece marca passa
  assert.deepEqual(ler({ caption: 'Moedor por R$ XX, entrega [a confirmar]\n{{LINK}} e de novo {{LINK}}' }).problemas, ['a legenda ainda tem lugar por preencher: R$ XX, [a confirmar], {{LINK}}. Ponha o dado de verdade'])
  assert.deepEqual(ler({ caption: 'Tamanho XX G e XXG, [Kit 3], preço < 50\ne estoque > 10' }).problemas, [])
}))

test('PO6: legenda acima do teto da rede e recusada com o numero, e a do tamanho exato passa', () => {
  assert.deepEqual(ler({ caption: 'a'.repeat(2200) }).problemas, [])
  const [p, ...resto] = ler({ caption: 'a'.repeat(2201) }).problemas
  assert.match(p, /a legenda tem 2201 caracteres, e o Instagram aceita até 2200/)
  assert.deepEqual(resto, [])
})

const TEM_CONVERSOR = ['win32', 'darwin'].includes(process.platform)
test('PO7: a copia em JPEG sai no mesmo tamanho, com o transparente em branco, e o PNG fica como esta', { skip: !TEM_CONVERSOR && 'so no Windows e no Mac' }, () => comPasta({
  'a.png': png(12, 9, x => x < 6 ? [200, 20, 20, 255] : [0, 0, 0, 0]), 'b.png': png(30, 10, () => [10, 90, 200, 255]),
}, dir => {
  const antes = readFileSync(join(dir, 'a.png'))
  const { imagens } = ler({ images: ['a.png', 'b.png'].map(n => join(dir, n)) })
  assert.deepEqual(imagens.map(i => i.tipo), ['png', 'png'], 'canario')
  converterPng(imagens)
  assert.deepEqual(imagens.map(i => [i.nome, i.tipo, i.dado.toString('hex', 0, 3), medida(i.dado)]), [['a.png', 'jpeg', 'ffd8ff', '12x9'], ['b.png', 'jpeg', 'ffd8ff', '30x10']])
  assert.ok(readFileSync(join(dir, 'a.png')).equals(antes))
  assert.deepEqual(readdirSync(dir).sort(), ['a.png', 'b.png'], 'nada sobra ao lado do arquivo da pessoa')
  if (process.platform !== 'win32') return
  const foto = join(dir, 'a.jpg')
  writeFileSync(foto, imagens[0].dado)
  const cores = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', "Add-Type -AssemblyName System.Drawing; $b = New-Object System.Drawing.Bitmap $env:FOTO; $c = $b.GetPixel(1, 4); $t = $b.GetPixel(11, 4); $c.R, $c.G, $t.R, $t.G, $t.B -join ' '; $b.Dispose()"], { encoding: 'utf8', env: { ...process.env, FOTO: foto } })
  const [r, g, ...branco] = cores.stdout.trim().split(' ').map(Number)
  assert.ok(r > 150 && g < 90, 'canario: o lado pintado segue vermelho: ' + cores.stdout + cores.stderr)
  assert.ok(branco.length === 3 && branco.every(n => n > 235), 'o transparente nao ficou branco: ' + cores.stdout)
}))

test('PO8: PNG estragada nao para as outras, e o recado diz so o nome dela', { skip: !TEM_CONVERSOR && 'so no Windows e no Mac' }, () => {
  const boa = nome => ({ nome, tipo: 'png', dado: png(8, 8, () => [10, 90, 200, 255]) })
  assert.throws(() => converterPng([boa('a.png'), { nome: 'estragada.png', tipo: 'png', dado: PNG }, boa('c.png')]), /a cópia em JPEG de estragada\.png neste computador/)
})

// programa de mentira: guarda a linha de comando e faz o que o teste mandar
function programa(faz = () => {}) {
  const chamadas = []
  return { chamadas, rodar: (cmd, args, op) => { chamadas.push({ cmd, args, op }); return faz(cmd, args) ?? { status: 0, stderr: '' } } }
}
const imagem = nome => ({ nome, tipo: 'png', dado: PNG })

test('PO9: no Mac quem converte e o sips, um arquivo por vez, com prazo', () => {
  const p = programa((_, args) => writeFileSync(args.at(-1), JPG)), imagens = [imagem('a.png'), imagem('b.png')]
  converterPng(imagens, { plataforma: 'darwin', rodar: p.rodar })
  assert.deepEqual(p.chamadas.map(c => c.cmd), ['sips', 'sips'])
  for (const { args, op } of p.chamadas) {
    assert.deepEqual(args.slice(0, 6), ['-s', 'format', 'jpeg', '-s', 'formatOptions', '92'])
    assert.equal(args[7], '--out')
    assert.ok(op.timeout > 0)
  }
  assert.ok(imagens.every(i => i.tipo === 'jpeg' && i.dado.equals(JPG)))
})

test('PO10: copia que nao sai diz o que fazer, nao troca a imagem e nao deixa pasta temporaria', () => {
  // programa que nao existe, que termina com erro, que nao grava nada e que grava outra coisa
  const falhas = [() => ({ error: new Error('ENOENT') }), () => ({ status: 1, stderr: 'quebrou' }), () => ({ status: 0 }), (_, args) => { writeFileSync(args.at(-1), PNG) }]
  for (const [i, faz] of falhas.entries()) {
    const p = programa(faz), im = imagem('a.png')
    assert.throws(() => converterPng([im], { plataforma: 'darwin', rodar: p.rodar }), /não consegui fazer a cópia em JPEG de a\.png[^]*Salve como JPG/, 'falha ' + i)
    assert.equal(im.tipo, 'png')
    const pasta = join(p.chamadas[0].args.at(-1), '..')
    assert.throws(() => readdirSync(pasta), /ENOENT/, 'sobrou a pasta temporaria na falha ' + i)
  }
})

test('PO12: slide que ficou so no HTML e recusado pelo numero, olhando a pasta e nunca a lista', () => comPasta({}, dir => {
  // a pasta do carrossel como a /carrossel deixa: html/ com o desenho e final/ com a foto de cada slide
  const montar = (nome, pastas) => {
    for (const [p, nomes] of Object.entries(pastas)) {
      mkdirSync(join(dir, nome, p), { recursive: true })
      for (const n of nomes) writeFileSync(join(dir, nome, p, n), JPG)
    }
    return (pasta, ...nomes) => ler({ images: nomes.map(n => join(dir, nome, pasta, n)) }).problemas
  }
  const htmls = ['slide-03.html', 'slide-02.html', 'slide-01.html']
  const inteiro = montar('inteiro', { html: htmls, final: ['slide-01.jpg', 'slide-02.png', 'slide-03.jpeg'] })
  assert.deepEqual(inteiro('final', 'slide-01.jpg', 'slide-02.png', 'slide-03.jpeg'), [], 'canario: o carrossel inteiro passa')
  assert.deepEqual(inteiro('final', 'slide-01.jpg'), [], 'dividir em dois posts e escolha da pessoa')
  const furado = montar('furado', { html: htmls, final: ['slide-02.jpg'], 'html-916': [...htmls, 'slide-04.html'], 'final-916': ['slide-01.jpg', 'slide-03.jpg'] })
  const diz = (pasta, faltam) => [`falta imagem em ${pasta}/: ${faltam}. O HTML existe e a imagem não saiu. Arrume pela /carrossel antes de publicar, ou apague o HTML se o slide saiu do post de propósito`]
  assert.deepEqual(furado('final', 'slide-02.jpg'), diz('final', 'slide-01, slide-03'))
  assert.deepEqual(furado('final-916', 'slide-01.jpg', 'slide-03.jpg'), diz('final-916', 'slide-02, slide-04'), 'a versao em pe olha a pasta dela')
  // video no lugar da imagem, rascunho e pasta com outro nome nao contam como falta
  const video = montar('video', { html: [...htmls, 'rascunho.html', 'slide-4.html', 'slide-04-antigo.html'], final: ['slide-01.jpg', 'slide-02.mp4', 'slide-03.jpg'], fotos: ['slide-01.jpg'] })
  assert.deepEqual(video('final', 'slide-01.jpg', 'slide-03.jpg'), [])
  assert.deepEqual(video('fotos', 'slide-01.jpg'), [])
  // caminho curto, de quem chama de dentro da pasta do carrossel
  const daqui = process.cwd()
  process.chdir(join(dir, 'furado', 'final'))
  try { assert.deepEqual(ler({ images: ['slide-02.jpg'] }).problemas, diz('final', 'slide-01, slide-03')) } finally { process.chdir(daqui) }
}))

test('PO11: post.md que nao esta em UTF-8 e recusado com o que fazer, em vez de ir pro ar com a letra quebrada', () => comPasta({
  // como o Set-Content e o Out-File do PowerShell que vem no Windows gravam; o acento pode estar fora da legenda
  'antigo.md': Buffer.from('## Legenda\r\nPromoção de café\r\n', 'latin1'), 'titulo.md': Buffer.from('# Promoção\r\n\r\n## Legenda\r\nso isto\r\n', 'latin1'),
  'dobro.md': Buffer.concat([Buffer.from('fffe', 'hex'), Buffer.from('## Legenda\r\nPromoção de café\r\n', 'utf16le')]),
  'certo.md': '## Legenda\r\nPromoção de café\r\n',
}, dir => {
  assert.equal(ler({ legendaDe: join(dir, 'certo.md') }).legenda, 'Promoção de café', 'canario: em UTF-8 passa')
  for (const f of ['antigo.md', 'titulo.md', 'dobro.md']) {
    const r = ler({ legendaDe: join(dir, f) })
    assert.deepEqual(r.problemas, [f + ': está num formato antigo do Windows, e os acentos sairiam quebrados. Salve de novo em UTF-8 (no Bloco de Notas: Arquivo, Salvar como, Codificação UTF-8) e confira a legenda'])
    assert.equal(r.legenda, '')
  }
}))
