// Testes do lote de criativos. Os de "no Chrome" abrem o Google Chrome de verdade, sem janela, e
// desenham as pecas com as letras do kit; o Playwright vem do projeto (npm install --prefix
// .claude/skills/gerar-imagens) ou, na bancada, da pasta em SABINOS_PLAYWRIGHT. Sem nenhum dos dois,
// esses aparecem como PULADOS no placar (nunca como verdes).
// Rodar: node --test criativo.test.mjs
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { acharPlaywright, INSTALAR } from '../../gerar-imagens/scripts/lib/render.mjs'
import { acharPecas, lerPecas, srcRelativo, gravarPrancha, montarLote, conferirHtml, executar } from './criativo.mjs'
import { caixaVisivel } from './peca.mjs'

const SCRIPT = fileURLToPath(new URL('./criativo.mjs', import.meta.url))

async function carregarPlaywright() {
  const caminhos = []
  try { caminhos.push(acharPlaywright()) } catch {}
  if (process.env.SABINOS_PLAYWRIGHT) {
    try { caminhos.push(createRequire(join(process.env.SABINOS_PLAYWRIGHT, 'package.json')).resolve('playwright')) } catch {}
  }
  for (const c of caminhos) { try { return await import(pathToFileURL(c).href) } catch {} }
  return null
}

const pw = await carregarPlaywright()
const pular = pw ? false : `sem Playwright. Rode na raiz do projeto: ${INSTALAR}`
let navegador

before(async () => {
  if (pular) return
  navegador = await (pw.chromium || pw.default.chromium).launch({ channel: 'chrome' })
})
after(async () => { if (navegador) await navegador.close() })

const recusaAbrir = async () => { throw new Error('nao era pra abrir o navegador') }
const pngTam = arq => { const b = readFileSync(arq); return [b.readUInt32BE(16), b.readUInt32BE(20)] }
function lote() {
  const dir = mkdtempSync(join(tmpdir(), 'criativo-'))
  mkdirSync(join(dir, 'fotos'))
  return dir
}
const gravar = (dir, nome, dados) => writeFileSync(join(dir, `${nome}.peca.json`), JSON.stringify(dados))

// recorte de mentira desenhado pelo proprio Chrome: um pote de 300 x 500 no meio de 600 x 800 transparente
async function pngDoChrome() {
  const pagina = await navegador.newPage()
  try {
    const url = await pagina.evaluate(() => {
      const c = document.createElement('canvas')
      c.width = 600; c.height = 800
      const g = c.getContext('2d')
      g.fillStyle = '#1d6b4f'; g.fillRect(150, 150, 300, 500)
      g.fillStyle = '#ffffff'; g.fillRect(150, 150, 300, 110)
      return c.toDataURL('image/png')
    })
    return Buffer.from(url.split(',')[1], 'base64')
  } finally { await pagina.close() }
}

test('acharPecas: pasta sem .peca.json recusa; arquivo solto vale; a ordem e a do nome', () => {
  const dir = lote()
  try {
    assert.throws(() => acharPecas(dir), /nao tem nenhum arquivo \.peca\.json/)
    assert.throws(() => acharPecas(undefined), /faltou a pasta do lote/)
    gravar(dir, '02-b', {}); gravar(dir, '01-a', {})
    writeFileSync(join(dir, 'outro.json'), '{}')
    assert.deepEqual(acharPecas(dir).arquivos.map(a => a.slice(dir.length + 1)), ['01-a.peca.json', '02-b.peca.json'])
    assert.equal(acharPecas(join(dir, '02-b.peca.json')).arquivos.length, 1)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('acharPecas: arquivo pedido com outra caixa de letra vale pelo nome do disco e nao duplica no lote', { skip: process.platform !== 'win32' && 'so o disco do Windows ignora maiuscula' }, () => {
  const dir = lote()
  try {
    gravar(dir, '01-a', {}); gravar(dir, '02-b', {})
    assert.ok(existsSync(join(dir, '02-B.peca.json')), 'canario: o disco acha o arquivo com a outra caixa')
    const r = acharPecas(join(dir, '02-B.peca.json'))
    assert.deepEqual(r.lote.map(a => a.slice(dir.length + 1)), ['01-a.peca.json', '02-b.peca.json'])
    assert.deepEqual(r.arquivos.map(a => a.slice(dir.length + 1)), ['02-b.peca.json'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('peca errada para o lote antes de abrir o navegador, com o problema de todas', async () => {
  const dir = lote()
  try {
    gravar(dir, '01-a', { layout: 'carrossel', foto: 'fotos/x.png', textos: { titulo: 'a' } })
    gravar(dir, '02-b', { layout: 'preco', foto: 'fotos/falta.png', textos: { titulo: 'a', preco: 'b' } })
    writeFileSync(join(dir, '03-c.peca.json'), '{ quebrado')
    await assert.rejects(montarLote({ alvo: dir, abrir: recusaAbrir }), e => {
      assert.match(e.message, /01-a tem problema:\n- layout "carrossel" nao existe/)
      assert.match(e.message, /02-b tem problema:\n- nao achei a foto/)
      assert.match(e.message, /03-c: o JSON nao abriu/)
      return true
    })
    await assert.rejects(montarLote({ alvo: dir, so: '09-z', abrir: recusaAbrir }), /nao achei a peca "09-z".*tem: 01-a, 02-b, 03-c/)
    await assert.rejects(montarLote({ alvo: dir, formato: '3:4', abrir: recusaAbrir }), /formato "3:4" nao existe/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('srcRelativo: caminho relativo ao HTML, com espaco codificado', () => {
  const dir = join(tmpdir(), 'lote com espaco')
  assert.equal(srcRelativo(join(dir, 'html'), join(dir, 'fotos', 'pote 1.png')), '../fotos/pote%201.png')
})

test('prancha: titulo do criativo, uma figura por formato e o PNG que falta avisado', () => {
  const dir = lote()
  try {
    gravar(dir, '01-preco', { formatos: ['9:16', '4:5'] })
    gravar(dir, '02-titulo', {})
    writeFileSync(join(dir, '01-preco-4x5.png'), 'x')
    const { prancha, faltando } = gravarPrancha(dir, acharPecas(dir).arquivos)
    const html = readFileSync(prancha, 'utf8')
    assert.ok(html.includes('<h1>Criativos do anúncio criativo-'))
    assert.equal((html.match(/<figure/g) || []).length, 5)
    assert.ok(html.indexOf('01-preco 4:5') < html.indexOf('01-preco 9:16'), 'formatos na ordem 4:5, 9:16, 1:1')
    assert.equal(faltando.length, 4)
    assert.ok(html.includes('foto real, sem IA'))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('copy: conta os caracteres e avisa o que passa do limite, sem abrir o navegador', async () => {
  const dir = lote()
  try {
    gravar(dir, '01-a', { anuncio: { texto_principal: 'x'.repeat(50), titulo: 'y'.repeat(30) } })
    const saida = [], avisos = []
    const c = await executar(['copy', dir], { escrever: s => saida.push(s), avisar: s => avisos.push(s) })
    assert.equal(c, 0)
    const r = JSON.parse(saida[0])
    assert.deepEqual([r.pecas[0].texto_principal, r.pecas[0].titulo], [50, 30])
    assert.equal(avisos.length, 2)
    assert.ok(avisos.every(a => a.startsWith('AVISO 01-a: ')))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('pela linha de comando: sem comando mostra o uso, peca errada sai 1 com o motivo', () => {
  const dir = lote()
  try {
    const uso = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8', timeout: 60000 })
    assert.equal(uso.status, 1)
    assert.match(uso.stderr, /uso: criativo\.mjs copy/)
    gravar(dir, '01-a', { layout: 'nao-existe', foto: 'fotos/x.png', textos: {} })
    const r = spawnSync(process.execPath, [SCRIPT, 'montar', dir], { encoding: 'utf8', timeout: 60000 })
    assert.equal(r.status, 1)
    assert.match(r.stderr, /layout "nao-existe" nao existe/)
    assert.equal(r.stdout, '', 'nada desenhado')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

const TEXTOS = {
  titulo: { selo: 'Novo', titulo: 'Suas manhãs *mais leves*', subtitulo: 'Com vitamina D e magnésio', chamada: 'Conhecer' },
  preco: { selo: 'Oferta da semana', titulo: 'Colágeno tipo II', preco_de: 'R$ 129,90', preco: 'R$ 89,90', parcelas: 'ou 3x de R$ 29,97', chamada: 'Comprar' },
  numero: { numero: '+3.000', legenda: 'clientes que voltaram pra comprar', titulo: 'Colágeno tipo II', chamada: 'Quero o meu' },
  beneficios: { titulo: 'Tudo num pote só', beneficios: ['Colágeno tipo II', 'Vitamina D e magnésio', 'Zero glúten', 'Zero açúcar'], chamada: 'Ver o pote' },
  depoimento: { depoimento: 'Chegou rápido, bem embalado e o pote dura o mês inteiro. Já pedi o segundo.', autor: 'Márcia, de Campinas', estrelas: 5, titulo: 'Colágeno tipo II', chamada: 'Pedir o meu' },
  'imagem-cheia': { selo: 'Frete grátis', titulo: 'Colágeno tipo II *não desnaturado*', subtitulo: 'Com vitamina D', chamada: 'Comprar agora' },
}

test('no Chrome, os seis layouts saem nos tres formatos, do tamanho certo e dentro da zona', { skip: pular }, async () => {
  const dir = lote()
  try {
    writeFileSync(join(dir, 'fotos', 'pote.png'), await pngDoChrome())
    writeFileSync(join(dir, 'fotos', 'logo.png'), await pngDoChrome())
    Object.entries(TEXTOS).forEach(([layout, textos], i) => gravar(dir, `0${i + 1}-${layout}`, { layout, foto: 'fotos/pote.png', logo: 'fotos/logo.png', textos, fontes: { titulo: i % 2 ? 'Fredoka' : 'Lora' } }))
    const r = await montarLote({ alvo: dir, navegador })
    const problemas = r.pecas.flatMap(p => p.formatos.flatMap(f => f.problemas.map(x => `${p.peca} ${f.formato}: ${x}`)))
    assert.deepEqual(problemas, [])
    assert.equal(r.ok, true)
    assert.equal(r.pecas.flatMap(p => p.formatos).length, 18)
    for (const p of r.pecas) {
      assert.deepEqual(pngTam(join(dir, `${p.peca}-4x5.png`)), [1440, 1800])
      assert.deepEqual(pngTam(join(dir, `${p.peca}-9x16.png`)), [1440, 2560])
      assert.deepEqual(pngTam(join(dir, `${p.peca}-1x1.png`)), [1440, 1440])
      assert.ok(existsSync(join(dir, 'html', `${p.peca}-9x16.html`)))
    }
    const prancha = readFileSync(r.prancha, 'utf8')
    assert.equal((prancha.match(/<figure/g) || []).length, 18)
    assert.ok(!prancha.includes('falta o arquivo'))
    assert.equal(r.custo_usd, 0)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('no Chrome, texto e logo na faixa coberta do 9:16 reprovam com px e borda; no miolo passa', { skip: pular }, async () => {
  const dir = lote()
  try {
    writeFileSync(join(dir, 'fotos', 'logo.png'), await pngDoChrome())
    const html = (corpo) => `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;width:1440px;height:2560px;position:relative">${corpo}</body></html>`
    const p = (top, txt) => `<p style="position:absolute;left:300px;top:${top}px;margin:0;font:700 60px/1 Manrope">${txt}</p>`
    writeFileSync(join(dir, 'baixo.html'), html(p(1000, 'No miolo') + p(1700, 'Compre agora')))
    writeFileSync(join(dir, 'logo.html'), html(`<img data-zona="logo" src="fotos/logo.png" style="position:absolute;left:300px;top:100px;width:120px;height:160px">` + p(1000, 'No miolo')))
    writeFileSync(join(dir, 'miolo.html'), html(p(1000, 'No miolo')))
    const baixo = await conferirHtml({ html: join(dir, 'baixo.html'), formato: '9:16', conferencia: join(dir, 'baixo-zona.png'), navegador })
    assert.equal(baixo.ok, false)
    assert.deepEqual(baixo.invasoes.map(i => [i.texto, i.borda, i.onde]), [['Compre agora', 'base', 'faixa']])
    assert.ok(baixo.invasoes[0].px >= 90 && baixo.invasoes[0].px <= 110, `px medido: ${baixo.invasoes[0].px}`)
    assert.match(baixo.problemas[0], /"Compre agora" entra \d+ px na faixa de baixo/)
    assert.deepEqual(pngTam(join(dir, 'baixo-zona.png')), [1440, 2560])
    const logo = await conferirHtml({ html: join(dir, 'logo.html'), formato: '9:16', navegador })
    assert.deepEqual(logo.invasoes.map(i => [i.texto, i.borda, i.px]), [['logo', 'topo', 258]])
    assert.equal((await conferirHtml({ html: join(dir, 'miolo.html'), formato: '9:16', navegador })).ok, true)
    // o mesmo texto a 1700 px do topo, no 4:5, fica dentro da peca de 1800 e passa: la nao tem faixa
    assert.equal((await conferirHtml({ html: join(dir, 'baixo.html'), formato: '4:5', navegador })).ok, true)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('no Chrome, texto do CSS (::before e ::after) com posicao propria reprova: a conferencia nao sabe onde ele cai', { skip: pular }, async () => {
  const dir = lote()
  try {
    const html = (css) => `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body style="margin:0;width:1440px;height:2560px;position:relative"><div class="c" style="position:absolute;left:300px;top:1000px;width:500px;height:80px;font:700 60px/1 Manrope"></div></body></html>`
    // o pai fica no miolo e o texto do ::before vai pra faixa de cima: pela caixa do pai, passaria
    writeFileSync(join(dir, 'solto.html'), html('.c::before{content:"Comprar";position:fixed;left:300px;top:100px}'))
    writeFileSync(join(dir, 'junto.html'), html('.c::before{content:"Comprar"}'))
    // o mesmo solto, mas sem aparecer: nao e texto na peca
    writeFileSync(join(dir, 'escondido.html'), html('.c::before{content:"Comprar";position:fixed;left:300px;top:100px;display:none}'))
    writeFileSync(join(dir, 'invisivel.html'), html('.c::before{content:"Comprar";position:fixed;left:300px;top:100px;visibility:hidden}'))
    const solto = await conferirHtml({ html: join(dir, 'solto.html'), formato: '9:16', navegador })
    assert.equal(solto.ok, false)
    assert.match(solto.problemas.join(' | '), /"Comprar" vem do CSS \(::before\) com posicao propria/)
    // o mesmo texto correndo junto do elemento, no miolo, passa: ali a caixa do pai e onde ele cai
    assert.equal((await conferirHtml({ html: join(dir, 'junto.html'), formato: '9:16', navegador })).ok, true)
    for (const arq of ['escondido.html', 'invisivel.html']) assert.equal((await conferirHtml({ html: join(dir, arq), formato: '9:16', navegador })).ok, true, arq)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('no Chrome, montar um arquivo so refaz so ele, e a prancha segue com o lote inteiro na numeracao do lote', { skip: pular }, async () => {
  const dir = lote()
  try {
    writeFileSync(join(dir, 'fotos', 'pote.png'), await pngDoChrome())
    gravar(dir, '01-a', { layout: 'titulo', foto: 'fotos/pote.png', formatos: ['1:1'], textos: TEXTOS.titulo })
    gravar(dir, '02-b', { layout: 'preco', foto: 'fotos/pote.png', formatos: ['1:1'], textos: TEXTOS.preco })
    const r = await montarLote({ alvo: join(dir, '02-b.peca.json'), navegador })
    assert.deepEqual(r.pecas.map(p => p.peca), ['02-b'], 'canario: so a 02-b foi montada')
    const html = readFileSync(r.prancha, 'utf8')
    assert.equal((html.match(/<figure/g) || []).length, 2)
    assert.ok(html.includes('01-a 1:1') && html.includes('02-b 1:1'))
    assert.match(html, /<div class="n">2<\/div>[\s\S]*?02-b 1:1/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('no Chrome, foto que nao abre reprova a peca e o PNG nao sai', { skip: pular }, async () => {
  // revisao final da 5.102: foto corrompida passava (so a extensao e a existencia eram conferidas) e a peca saia sem produto
  const dir = lote()
  try {
    writeFileSync(join(dir, 'fotos', 'boa.png'), await pngDoChrome())
    writeFileSync(join(dir, 'fotos', 'quebrada.png'), 'isto nao e um png')
    gravar(dir, '01-boa', { layout: 'titulo', foto: 'fotos/boa.png', formatos: ['1:1'], textos: TEXTOS.titulo })
    gravar(dir, '02-quebrada', { layout: 'titulo', foto: 'fotos/quebrada.png', formatos: ['1:1'], textos: TEXTOS.titulo })
    const r = await montarLote({ alvo: dir, navegador })
    const [boa, quebrada] = r.pecas.map(p => p.formatos[0])
    assert.deepEqual(boa.problemas, [], 'canario: a mesma peca com a foto boa passa')
    assert.equal(r.ok, false)
    assert.match(quebrada.problemas.join(' | '), /a imagem .*quebrada\.png nao abriu/)
    assert.equal(quebrada.png, null)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('no Chrome, texto que nao cabe reprova, o PNG nao sai e o PNG velho some', { skip: pular }, async () => {
  const dir = lote()
  try {
    writeFileSync(join(dir, 'fotos', 'pote.png'), await pngDoChrome())
    const longo = 'Palavra comprida que nao para nunca de crescer '.repeat(14)
    gravar(dir, '01-longo', { layout: 'titulo', formatos: ['9:16'], foto: 'fotos/pote.png', textos: { titulo: longo } })
    writeFileSync(join(dir, '01-longo-9x16.png'), 'velho')
    const avisos = []
    const c = await executar(['montar', dir, '--conferencia'], { navegador, escrever: () => {}, avisar: s => avisos.push(s) })
    assert.equal(c, 1)
    assert.ok(avisos.some(a => /^REPROVOU 01-longo 9:16: o texto nao coube/.test(a)), avisos.join('\n'))
    assert.ok(!existsSync(join(dir, '01-longo-9x16.png')), 'o PNG velho tinha que sumir')
    assert.ok(existsSync(join(dir, '01-longo-9x16-zona.png')), 'a conferencia sai mesmo reprovando')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('no Chrome, caixaVisivel le o PNG que o canvas grava (o mesmo do recorte)', { skip: pular }, async () => {
  assert.deepEqual(caixaVisivel(await pngDoChrome()), { x: 150, y: 150, largura: 300, altura: 500, total: { largura: 600, altura: 800 } })
})

test('lerPecas guarda a caixa visivel da foto', { skip: pular }, async () => {
  const dir = lote()
  try {
    writeFileSync(join(dir, 'fotos', 'pote.png'), await pngDoChrome())
    gravar(dir, '01-a', { layout: 'titulo', foto: 'fotos/pote.png', textos: { titulo: 'a' } })
    const [{ peca }] = lerPecas(acharPecas(dir).arquivos)
    assert.deepEqual([peca.visivel.x, peca.visivel.largura], [150, 300])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
