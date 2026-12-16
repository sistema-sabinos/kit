// Testes do peca.json e do HTML de cada formato (sem navegador). Rodar: node --test peca.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import {
  FORMATOS, LAYOUTS, LIMITES, CORES_PADRAO, validarPeca, htmlDaPeca, areaDoFormato, avisosDaCopy,
  fonteMaisParecida, corSobre, contraste, partesDoPreco, nomeDaPeca, caixaVisivel, estiloAparado,
} from './peca.mjs'
import { ZONA_9X16, limites, faixas } from './zona.mjs'

const SKILL = fileURLToPath(new URL('..', import.meta.url))
const LOTE = join('producao', 'criativos', 'lote')
const sempre = { existe: () => true, base: LOTE }
const base = (extra = {}) => ({
  layout: 'preco',
  foto: 'fotos/pote.png',
  textos: { titulo: 'Colágeno tipo II', preco: 'R$ 89,90', preco_de: 'R$ 129,90', selo: 'Oferta', chamada: 'Comprar' },
  ...extra,
})
const erroDe = (dados, op = sempre) => { try { validarPeca(dados, op); return '' } catch (e) { return e.message } }

test('layout que nao existe reprova e lista os seis', () => {
  const m = erroDe(base({ layout: 'antes-e-depois' }))
  assert.match(m, /layout "antes-e-depois" nao existe/)
  for (const l of ['titulo', 'preco', 'numero', 'beneficios', 'depoimento', 'imagem-cheia']) assert.ok(m.includes(l), l)
  assert.deepEqual(Object.keys(LAYOUTS), ['titulo', 'preco', 'numero', 'beneficios', 'depoimento', 'imagem-cheia'])
})

test('formato que nao existe reprova; sem formatos saem os tres, na ordem 4:5, 9:16, 1:1', () => {
  assert.match(erroDe(base({ formatos: ['4:5', '2:3'] })), /formato "2:3" nao existe; use 4:5, 9:16 ou 1:1/)
  assert.match(erroDe(base({ formatos: [] })), /formatos precisa ser uma lista/)
  assert.deepEqual(validarPeca(base(), sempre).peca.formatos, ['4:5', '9:16', '1:1'])
  assert.deepEqual(validarPeca(base({ formatos: ['1:1', '9:16'] }), sempre).peca.formatos, ['9:16', '1:1'])
})

test('foto que falta reprova pelo caminho; sem foto e foto que nao e recorte em png tambem', () => {
  const m = erroDe(base(), { existe: () => false, base: LOTE })
  assert.match(m, /nao achei a foto .*pote\.png/)
  assert.match(erroDe(base({ foto: undefined })), /falta a foto do produto/)
  assert.match(erroDe(base({ foto: 'fotos/pote.jpg' })), /recortada em \.png: rode o recortar-fundo\.mjs/)
  assert.match(erroDe(base({ logo: 'marca/logo.png' }), { existe: p => !p.includes('logo'), base: LOTE }), /nao achei o arquivo de logo/)
})

test('cada layout exige os textos dele, e o erro diz qual', () => {
  const exige = { titulo: 'titulo', preco: 'preco', numero: 'legenda', depoimento: 'autor', 'imagem-cheia': 'titulo' }
  for (const [layout, campo] of Object.entries(exige)) {
    const textos = { titulo: 'a', preco: 'R$ 1', numero: '60', legenda: 'b', depoimento: 'c', autor: 'd', beneficios: ['x', 'y'] }
    delete textos[campo]
    assert.match(erroDe(base({ layout, textos })), new RegExp(`o layout ${layout} precisa do texto "${campo}"`), layout)
  }
  assert.match(erroDe(base({ layout: 'beneficios', textos: { titulo: 'a', beneficios: ['so um'] } })), /beneficios precisa ser uma lista de 2 a 5/)
  assert.match(erroDe(base({ layout: 'beneficios', textos: { titulo: 'a', beneficios: ['1', '2', '3', '4', '5', '6'] } })), /2 a 5/)
  assert.match(erroDe(base({ textos: undefined })), /faltam os textos da imagem/)
  assert.match(erroDe(base({ layout: 'depoimento', textos: { depoimento: 'a', autor: 'b', estrelas: 7 } })), /estrelas vai de 0 a 5/)
  // numero escrito sem aspas vale
  assert.equal(validarPeca(base({ layout: 'numero', textos: { numero: 60, legenda: 'capsulas' } }), sempre).peca.textos.numero, '60')
})

test('depoimento sem estrelas nao inventa nota: sem o campo, nenhuma estrela; com o campo, as que o cliente deu', () => {
  const textos = { depoimento: 'Chegou rapido.', autor: 'Marcia, de Campinas' }
  const sem = validarPeca(base({ layout: 'depoimento', textos }), sempre).peca
  const hSem = htmlDaPeca(sem, '4:5')
  assert.ok(hSem.includes('Marcia, de Campinas'), 'canario: o HTML e o do depoimento')
  assert.equal(sem.textos.estrelas, 0)
  assert.equal((hSem.match(/class="estrela"/g) || []).length, 0)
  const tres = validarPeca(base({ layout: 'depoimento', textos: { ...textos, estrelas: 3 } }), sempre).peca
  assert.equal((htmlDaPeca(tres, '4:5').match(/class="estrela"/g) || []).length, 3)
})

test('erro junta todos os problemas da peca numa mensagem so, com o nome dela', () => {
  const m = erroDe(base({ layout: 'x', formatos: ['5:4'], cores: { fundo: 'azul' } }), { ...sempre, nome: '02-oferta' })
  assert.match(m, /^02-oferta tem problema:/)
  assert.equal((m.match(/\n- /g) || []).length, 3)
  assert.match(m, /a cor fundo e no formato "#ff5b24", e veio "azul"/)
})

test('cor vazia vira o padrao; texto que some no fundo troca pela cor que aparece, com aviso', () => {
  const { peca } = validarPeca(base(), sempre)
  assert.equal(peca.cores.fundo, CORES_PADRAO.fundo)
  assert.equal(peca.cores.sobre, corSobre(CORES_PADRAO.destaque))
  const r = validarPeca(base({ cores: { fundo: '#FFFFFF', texto: '#EEEEEE' } }), sempre)
  assert.equal(r.peca.cores.texto, '#141414')
  assert.ok(r.avisos.some(a => a.includes('quase some no fundo')))
  // destaque claro no fundo claro: a palavra realcada usa a cor do texto
  assert.equal(validarPeca(base({ cores: { fundo: '#FFFFFF', destaque: '#FFE14D' } }), sempre).peca.cores.realce, CORES_PADRAO.texto)
})

test('corSobre e contraste: preto em fundo claro, branco em fundo escuro', () => {
  assert.equal(corSobre('#FFE14D'), '#141414')
  assert.equal(corSobre('#1E3A8A'), '#FFFFFF')
  assert.equal(Math.round(contraste('#000000', '#FFFFFF')), 21)
  assert.equal(contraste('#123456', '#123456'), 1)
})

test('letra fora das tres vira a mais parecida, com aviso; as tres passam caladas', () => {
  assert.deepEqual(fonteMaisParecida('manrope'), { familia: 'Manrope', aviso: null })
  assert.deepEqual(fonteMaisParecida('Lora'), { familia: 'Lora', aviso: null })
  for (const [nome, familia] of [['Montserrat', 'Manrope'], ['Open Sans', 'Manrope'], ['Playfair Display', 'Lora'], ['Georgia', 'Lora'],
    ['Nunito', 'Fredoka'], ['Arial Rounded MT', 'Fredoka'], ['Noto Sans', 'Manrope'], ['PT Serif', 'Lora']]) {
    const r = fonteMaisParecida(nome)
    assert.equal(r.familia, familia, nome)
    assert.match(r.aviso, new RegExp(`"${nome}" nao vem com o kit; a peca usa a ${familia}`))
  }
  const { peca, avisos } = validarPeca(base({ fontes: { titulo: 'Montserrat', corpo: 'Fredoka' } }), sempre)
  assert.deepEqual(peca.fontes, { titulo: 'Manrope', corpo: 'Fredoka' })
  assert.equal(avisos.filter(a => a.includes('nao vem com o kit')).length, 1)
})

test('limite do texto do anuncio: 125 e 44 no texto principal, 40 e 27 no titulo, so aviso', () => {
  const n = k => 'x'.repeat(k)
  assert.deepEqual(avisosDaCopy({ texto_principal: n(44), titulo: n(27) }), [])
  assert.deepEqual(avisosDaCopy(undefined), [])
  const reels = avisosDaCopy({ texto_principal: n(45) })
  assert.equal(reels.length, 1)
  assert.match(reels[0], /texto principal tem 45 caracteres: no Reels aparecem so os primeiros 44/)
  assert.equal(avisosDaCopy({ texto_principal: n(125) }).length, 1)
  assert.match(avisosDaCopy({ texto_principal: n(126) }).join('|'), /feed e no Stories aparecem so os primeiros 125/)
  assert.match(avisosDaCopy({ titulo: n(28) }).join('|'), /feed do Facebook aparecem so os primeiros 27/)
  assert.equal(avisosDaCopy({ titulo: n(28) }).length, 1)
  assert.equal(avisosDaCopy({ titulo: n(41) }).length, 2)
  // acento conta como um caractere
  assert.deepEqual(avisosDaCopy({ titulo: 'ção'.repeat(9) }), [])
  // aviso nao trava a peca
  const { avisos } = validarPeca(base({ anuncio: { texto_principal: n(130), titulo: n(30) } }), sempre)
  assert.equal(avisos.length, 3)
})

test('troca de formato: o mesmo peca.json da os tres tamanhos com a mesma copy', () => {
  const { peca } = validarPeca(base({ textos: { ...base().textos, subtitulo: 'Com *vitamina D*', parcelas: 'ou 3x' } }), sempre)
  const corpo = h => h.slice(h.indexOf('</style>')).replace(/ f(45|916|11) /, ' F ')
  const htmls = Object.fromEntries(Object.keys(FORMATOS).map(f => [f, htmlDaPeca(peca, f)]))
  assert.ok(htmls['4:5'].includes('html,body{width:1440px;height:1800px'))
  assert.ok(htmls['9:16'].includes('html,body{width:1440px;height:2560px'))
  assert.ok(htmls['1:1'].includes('html,body{width:1440px;height:1440px'))
  assert.equal(corpo(htmls['9:16']), corpo(htmls['4:5']))
  assert.equal(corpo(htmls['1:1']), corpo(htmls['4:5']))
  for (const t of ['Colágeno tipo II', 'R$ 89', ',90', 'R$ 129,90', 'Oferta', 'Comprar', 'ou 3x', '<em>vitamina D</em>']) assert.ok(htmls['9:16'].includes(t), t)
  assert.throws(() => htmlDaPeca(peca, '3:4'), /formato "3:4" nao existe/)
})

test('trocar o preco muda so o preco na peca', () => {
  const um = validarPeca(base(), sempre).peca
  const dois = validarPeca(base({ textos: { ...base().textos, preco: 'R$ 79,90' } }), sempre).peca
  for (const f of Object.keys(FORMATOS)) {
    const a = htmlDaPeca(um, f), b = htmlDaPeca(dois, f)
    assert.notEqual(a, b)
    assert.equal(b.replace('R$ 79', 'R$ 89'), a, f)
  }
})

test('texto da pessoa sai escapado e *palavra* vira realce', () => {
  const { peca } = validarPeca(base({ textos: { titulo: '<script>x</script> & *ja*', preco: 'R$ 1' } }), sempre)
  const h = htmlDaPeca(peca, '4:5')
  assert.ok(!h.includes('<script>x'))
  assert.ok(h.includes('&lt;script&gt;x&lt;/script&gt; &amp; <em>ja</em>'))
})

test('os seis layouts viram HTML com a area de texto e a foto, e o logo vai marcado data-zona', () => {
  const textos = { titulo: 'a', preco: 'R$ 1', numero: '60', legenda: 'b', depoimento: 'c', autor: 'd', beneficios: ['x', 'y'] }
  for (const layout of Object.keys(LAYOUTS)) {
    const { peca } = validarPeca(base({ layout, textos, logo: 'marca/logo.png' }), sempre)
    const h = htmlDaPeca(peca, '9:16', { src: c => 'img/' + c.split(/[\\/]/).pop() })
    assert.ok(h.includes('data-area'), layout)
    assert.ok(h.includes('src="img/pote.png"'), layout)
    assert.ok(h.includes('<img class="logo" data-zona="logo" src="img/logo.png"'), layout)
    assert.ok(h.includes(`l-${layout}`), layout)
  }
  const { peca } = validarPeca(base({ layout: 'imagem-cheia', cena: 'fotos/cena.jpg' }), sempre)
  assert.ok(htmlDaPeca(peca, '1:1').includes('<img class="cena"'))
  const sem = validarPeca(base({ layout: 'imagem-cheia' }), sempre).peca
  assert.ok(!htmlDaPeca(sem, '1:1').includes('class="cena"'), 'imagem-cheia sem cena fica na cor da marca')
  assert.ok(validarPeca(base({ cena: 'fotos/cena.jpg' }), sempre).avisos.some(a => a.includes('cena so entra no layout imagem-cheia')))
})

test('a area de texto do 9:16 fica dentro do miolo livre; a do 4:5 e a do 1:1 dentro da peca', () => {
  const a = areaDoFormato('9:16'), l = limites({ ...FORMATOS['9:16'], formato: '9:16' })
  assert.ok(a.x >= l.esquerda && a.y >= l.topo && a.x + a.largura <= l.direita && a.y + a.altura <= l.base, JSON.stringify(a))
  for (const f of ['4:5', '1:1']) {
    const b = areaDoFormato(f)
    assert.ok(b.x > 0 && b.y > 0 && b.x + b.largura < FORMATOS[f].largura && b.y + b.altura < FORMATOS[f].altura, f)
  }
})

test('preco quebra os centavos; nome da peca sai do arquivo', () => {
  assert.deepEqual(partesDoPreco('R$ 1.299,90'), { inteiro: 'R$ 1.299', centavos: ',90' })
  assert.deepEqual(partesDoPreco('Grátis'), { inteiro: 'Grátis', centavos: '' })
  assert.equal(nomeDaPeca(join(LOTE, '01-preco.peca.json')), '01-preco')
})

// PNG RGBA de teste, com o filtro de linha pedido (0 a 4), pra provar a leitura do recorte
function pngDeTeste(W, H, alfa, filtro) {
  const linha = W * 4
  const partes = []
  let ant = Buffer.alloc(linha)
  for (let y = 0; y < H; y++) {
    const atual = Buffer.alloc(linha)
    for (let x = 0; x < W; x++) atual.set([10 + x, 20 + y, 30, alfa(x, y)], x * 4)
    const f = typeof filtro === 'function' ? filtro(y) : filtro
    const saida = Buffer.alloc(linha)
    for (let i = 0; i < linha; i++) {
      const a = i >= 4 ? atual[i - 4] : 0, b = ant[i], c = i >= 4 ? ant[i - 4] : 0
      const p = a + b - c
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c
      const pred = [0, a, b, (a + b) >> 1, paeth][f]
      saida[i] = (atual[i] - pred) & 255
    }
    partes.push(Buffer.from([f]), saida)
    ant = atual
  }
  const bloco = (tipo, dados) => { const t = Buffer.alloc(4); t.writeUInt32BE(dados.length); return Buffer.concat([t, Buffer.from(tipo, 'latin1'), dados, Buffer.alloc(4)]) }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', ihdr), bloco('IDAT', deflateSync(Buffer.concat(partes))), bloco('IEND', Buffer.alloc(0))])
}

test('caixaVisivel acha o produto no recorte com os cinco filtros de linha do PNG', () => {
  const alfa = (x, y) => (x >= 10 && x < 20 && y >= 5 && y < 25 ? 255 : x === 2 ? 9 : 0)
  const esperado = { x: 10, y: 5, largura: 10, altura: 20, total: { largura: 40, altura: 30 } }
  for (const f of [0, 1, 2, 3, 4, y => y % 5]) assert.deepEqual(caixaVisivel(pngDeTeste(40, 30, alfa, f)), esperado, String(f))
  assert.equal(caixaVisivel(pngDeTeste(8, 8, () => 0, 0)), null, 'tudo transparente')
  assert.equal(caixaVisivel(Buffer.from('nao e png')), null)
  const rgb = pngDeTeste(8, 8, () => 255, 0)
  rgb[8 + 8 + 9] = 2
  assert.equal(caixaVisivel(rgb), null, 'PNG sem transparencia entra inteiro')
})

test('estiloAparado corta a borda transparente com 2% de folga', () => {
  const caixa = { x: 100, y: 200, largura: 800, altura: 1600, total: { largura: 2048, altura: 2048 } }
  assert.equal(estiloAparado(caixa), 'object-view-box:inset(168px 1116px 216px 68px)')
  assert.equal(estiloAparado({ x: 0, y: 0, largura: 50, altura: 50, total: { largura: 50, altura: 50 } }), '')
  assert.equal(estiloAparado(null), '')
  const { peca } = validarPeca(base(), sempre)
  peca.visivel = caixa
  assert.ok(htmlDaPeca(peca, '4:5').includes('style="object-view-box:inset(168px 1116px 216px 68px)"'))
})

// Os numeros moram no referencias/fatos.md (fonte e data) e no codigo; a SKILL.md escreve os px.
const linhaDoFato = (texto, id) => texto.split(/\r?\n/).find(l => l.startsWith(`| ${id} |`)) || ''
test('os numeros do codigo sao os do fatos.md e os da SKILL.md', () => {
  const fatos = readFileSync(join(SKILL, 'referencias', 'fatos.md'), 'utf8')
  const stories = linhaDoFato(fatos, 'meta-stories-imagem'), reels = linhaDoFato(fatos, 'meta-reels-imagem')
  const feedIg = linhaDoFato(fatos, 'meta-feed-ig-imagem'), feedFb = linhaDoFato(fatos, 'meta-feed-fb-imagem')
  assert.ok(stories && reels && feedIg && feedFb && linhaDoFato(fatos, 'meta-antes-depois'), 'canario: as cinco linhas existem')
  const pct = n => `${Math.round(n * 100)}%`
  for (const l of [stories, reels]) {
    assert.ok(l.includes(`${pct(ZONA_9X16.topo)} de cima, ${pct(ZONA_9X16.base)} de baixo e ${pct(ZONA_9X16.lado)} de cada lado`), l)
    assert.ok(l.includes(`${FORMATOS['9:16'].largura} x ${FORMATOS['9:16'].altura}`), l)
  }
  for (const l of [feedIg, feedFb]) assert.ok(l.includes(`${FORMATOS['4:5'].largura} x ${FORMATOS['4:5'].altura}`), l)
  const [feed, rls] = LIMITES.texto_principal, [ig, fb] = LIMITES.titulo
  assert.ok(feedIg.includes(`texto principal ${feed.max} `) && stories.includes(`texto principal ${feed.max} `))
  assert.ok(reels.includes(`texto principal ${rls.max} `))
  assert.ok(feedIg.includes(`título ${ig.max} `) && feedFb.includes(`título ${fb.max} `))

  const skill = readFileSync(join(SKILL, 'SKILL.md'), 'utf8').replace(/\s+/g, ' ')
  const m = skill.match(/nos (\d+)% de cima, nos (\d+)% de baixo nem nos (\d+)% de cada lado: numa peça de (\d+) x (\d+) isso dá (\d+) px em cima, (\d+) px embaixo e (\d+) px de cada lado/)
  assert.ok(m, 'a SKILL.md deixou de escrever a zona em % e em px')
  const f = Object.fromEntries(faixas({ ...FORMATOS['9:16'], formato: '9:16' }).map(x => [x.borda, x]))
  assert.deepEqual(m.slice(1).map(Number), [14, 35, 6, 1440, 2560, f.topo.altura, f.base.altura, f.esquerda.largura])
  assert.deepEqual([pct(ZONA_9X16.topo), pct(ZONA_9X16.base), pct(ZONA_9X16.lado)], ['14%', '35%', '6%'])
})
