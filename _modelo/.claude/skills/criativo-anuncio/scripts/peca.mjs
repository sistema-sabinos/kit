// A peca de anuncio da Meta como dado: o <nome>.peca.json guarda layout, formatos, textos, cores, letras e
// o caminho da foto real recortada. Daqui sai o HTML de cada formato (4:5, 9:16 e 1:1, todos com 1440
// de largura); trocar o preco no arquivo refaz a peca sem mexer no resto. Nada aqui abre navegador.
// A IA nunca desenha o produto nem escreve texto na imagem: o produto e a foto real e o texto e HTML.
import { existsSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { inflateSync } from 'node:zlib'
import { limites } from './zona.mjs'

// O recorte sai do recortar-fundo do tamanho da foto crua, com o produto no meio e muita borda
// transparente; sem aparar, o produto fica pequeno na peca. Le o PNG (8 bits, RGBA ou cinza com
// transparencia, sem entrelacar, o que o recorte grava) e devolve a caixa do que aparece, em px da
// imagem: { x, y, largura, altura, total: { largura, altura } }. Outro tipo de PNG devolve null e a
// foto entra inteira.
export function caixaVisivel(png, { minimo = 16 } = {}) {
  if (!Buffer.isBuffer(png) || png.length < 33 || png.readUInt32BE(0) !== 0x89504e47) return null
  let p = 8, W = 0, H = 0, bpp = 0
  const partes = []
  while (p + 8 <= png.length) {
    const tam = png.readUInt32BE(p), tipo = png.toString('latin1', p + 4, p + 8), dados = png.subarray(p + 8, p + 8 + tam)
    if (tipo === 'IHDR') {
      W = dados.readUInt32BE(0); H = dados.readUInt32BE(4)
      const [prof, cor, , , entrelace] = [dados[8], dados[9], dados[10], dados[11], dados[12]]
      bpp = prof === 8 && entrelace === 0 ? { 6: 4, 4: 2 }[cor] || 0 : 0
      if (!bpp) return null
    } else if (tipo === 'IDAT') partes.push(dados)
    else if (tipo === 'IEND') break
    p += 12 + tam
  }
  if (!W || !H || !partes.length) return null
  let cru
  try { cru = inflateSync(Buffer.concat(partes)) } catch { return null }
  const linha = W * bpp
  if (cru.length < H * (linha + 1)) return null
  let ant = Buffer.alloc(linha), x0 = W, y0 = H, x1 = -1, y1 = -1
  for (let y = 0; y < H; y++) {
    const filtro = cru[y * (linha + 1)]
    const atual = Buffer.from(cru.subarray(y * (linha + 1) + 1, (y + 1) * (linha + 1)))
    for (let i = 0; i < linha; i++) {
      const a = i >= bpp ? atual[i - bpp] : 0, b = ant[i], c = i >= bpp ? ant[i - bpp] : 0
      let soma = 0
      if (filtro === 1) soma = a
      else if (filtro === 2) soma = b
      else if (filtro === 3) soma = (a + b) >> 1
      else if (filtro === 4) {
        const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c)
        soma = pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      atual[i] = (atual[i] + soma) & 255
    }
    for (let x = 0; x < W; x++) {
      if (atual[x * bpp + bpp - 1] < minimo) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      y1 = y
    }
    ant = atual
  }
  if (x1 < 0) return null
  return { x: x0, y: y0, largura: x1 - x0 + 1, altura: y1 - y0 + 1, total: { largura: W, altura: H } }
}

// object-view-box do Chrome: mostra so a caixa visivel do recorte, com 2% de folga em volta
export function estiloAparado(caixa) {
  if (!caixa) return ''
  const { total: t } = caixa
  const folga = Math.round(Math.max(caixa.largura, caixa.altura) * 0.02)
  const topo = Math.max(0, caixa.y - folga), esq = Math.max(0, caixa.x - folga)
  const dir = Math.max(0, t.largura - caixa.x - caixa.largura - folga), baixo = Math.max(0, t.altura - caixa.y - caixa.altura - folga)
  if (!topo && !esq && !dir && !baixo) return ''
  return `object-view-box:inset(${topo}px ${dir}px ${baixo}px ${esq}px)`
}

export const FORMATOS = {
  '4:5': { largura: 1440, altura: 1800, sufixo: '4x5', classe: 'f45', rem: 12.5 },
  '9:16': { largura: 1440, altura: 2560, sufixo: '9x16', classe: 'f916', rem: 12 },
  '1:1': { largura: 1440, altura: 1440, sufixo: '1x1', classe: 'f11', rem: 12 },
}
export const ORDEM_FORMATOS = ['4:5', '9:16', '1:1']

// campos de textos que cada layout exige
export const LAYOUTS = {
  titulo: ['titulo'],
  preco: ['titulo', 'preco'],
  numero: ['numero', 'legenda'],
  beneficios: ['titulo', 'beneficios'],
  depoimento: ['depoimento', 'autor'],
  'imagem-cheia': ['titulo'],
}

// Limites do texto do anuncio (fatos.md: meta-feed-ig-imagem, meta-stories-imagem, meta-reels-imagem e
// meta-feed-fb-imagem). Passar e aviso: a Meta corta o resto e o anuncio sobe igual.
export const LIMITES = {
  texto_principal: [{ onde: 'feed e no Stories', max: 125 }, { onde: 'Reels', max: 44 }],
  titulo: [{ onde: 'feed do Instagram', max: 40 }, { onde: 'feed do Facebook', max: 27 }],
}
const NOME_CAMPO = { texto_principal: 'O texto principal', titulo: 'O titulo do anuncio' }

export function avisosDaCopy(anuncio) {
  const avisos = []
  for (const [campo, regras] of Object.entries(LIMITES)) {
    const n = [...String(anuncio?.[campo] ?? '').trim()].length
    for (const r of regras) {
      if (n > r.max) avisos.push(`${NOME_CAMPO[campo]} tem ${n} caracteres: no ${r.onde} aparecem so os primeiros ${r.max}, o resto a Meta corta (o anuncio sobe igual). Confira se o comeco se sustenta sozinho.`)
    }
  }
  return avisos
}

// Padrao quando o marca/design-guide.md esta vazio: fundo claro quente, texto quase preto, laranja vivo.
export const CORES_PADRAO = { fundo: '#F4EFE8', texto: '#17181C', destaque: '#FF5B24' }
const PESO_TITULO = { Manrope: 800, Fredoka: 700, Lora: 700 }
const FAMILIAS = Object.keys(PESO_TITULO)

// Letra do design-guide fora das tres que vem com o kit vira a mais parecida delas, com aviso.
export function fonteMaisParecida(nome) {
  const n = String(nome || '').trim()
  const exata = FAMILIAS.find(f => f.toLowerCase() === n.toLowerCase())
  if (exata) return { familia: exata, aviso: null }
  const k = n.toLowerCase()
  let familia = 'Manrope'
  if (/round|fredoka|nunito|quicksand|comfortaa|baloo|varela|sniglet|chewy|grandstander/.test(k)) familia = 'Fredoka'
  else if (!/sans/.test(k) && /serif|georgia|times|garamond|playfair|merriweather|lora|baskerville|didot|bodoni|cormorant|crimson|cambria|palatino|prata|fraunces/.test(k)) familia = 'Lora'
  return { familia, aviso: `a letra "${n}" nao vem com o kit; a peca usa a ${familia}, a mais parecida das tres (Manrope, Fredoka e Lora)` }
}

function rgb(hex) {
  const h = hex.slice(1)
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
}
function luz(hex) {
  const [r, g, b] = rgb(hex).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contraste(a, b) {
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}
// cor do texto que vai em cima de uma cor: a que da mais contraste entre quase preto e branco
export function corSobre(hex) {
  return contraste(hex, '#FFFFFF') >= contraste(hex, '#141414') ? '#FFFFFF' : '#141414'
}

const HEX = /^#[0-9a-f]{6}$/i
const FOTO = /\.png$/i
const IMAGEM = /\.(png|jpe?g|webp)$/i

// Le e confere o peca.json. base: a pasta do arquivo (os caminhos de foto partem dela).
// Devolve { peca, avisos } com a peca pronta pro html, ou lanca com a lista de problemas.
export function validarPeca(dados, { base = '.', nome = 'peca', existe = existsSync } = {}) {
  const erros = []
  const avisos = []
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw new Error(`${nome}: o arquivo nao e um objeto JSON`)
  const layouts = Object.keys(LAYOUTS)
  if (!LAYOUTS[dados.layout]) erros.push(`layout "${dados.layout ?? ''}" nao existe; use um destes: ${layouts.join(', ')}`)

  let formatos = dados.formatos ?? ORDEM_FORMATOS
  if (!Array.isArray(formatos) || !formatos.length) { erros.push('formatos precisa ser uma lista, por exemplo ["4:5", "9:16", "1:1"]'); formatos = [] }
  for (const f of formatos) if (!FORMATOS[f]) erros.push(`formato "${f}" nao existe; use 4:5, 9:16 ou 1:1`)
  formatos = ORDEM_FORMATOS.filter(f => formatos.includes(f))

  const arquivo = (campo, re, explica) => {
    const v = dados[campo]
    if (v === undefined || v === null || v === '') return null
    if (typeof v !== 'string') { erros.push(`${campo} precisa ser o caminho de um arquivo`); return null }
    const abs = resolve(base, v)
    if (!re.test(v)) erros.push(explica)
    else if (!existe(abs)) erros.push(`nao achei ${campo === 'foto' ? 'a foto' : 'o arquivo de ' + campo} ${abs}`)
    return abs
  }
  if (dados.foto === undefined || dados.foto === '') erros.push('falta a foto do produto (campo foto, o recorte em .png)')
  const foto = arquivo('foto', FOTO, 'a foto do produto entra recortada em .png: rode o recortar-fundo.mjs do /gerar-imagens antes')
  const logo = arquivo('logo', IMAGEM, 'o logo precisa ser .png, .jpg ou .webp')
  const cena = arquivo('cena', IMAGEM, 'a cena precisa ser .png, .jpg ou .webp')
  if (cena && dados.layout !== 'imagem-cheia') avisos.push('a cena so entra no layout imagem-cheia; nos outros o fundo e a cor da marca')

  const textos = dados.textos && typeof dados.textos === 'object' ? { ...dados.textos } : {}
  if (!dados.textos) erros.push('faltam os textos da imagem (campo textos)')
  for (const [k, v] of Object.entries(textos)) if (typeof v === 'number' && k !== 'estrelas') textos[k] = String(v)
  for (const campo of LAYOUTS[dados.layout] || []) {
    if (campo === 'beneficios') {
      const b = textos.beneficios
      if (!Array.isArray(b) || b.length < 2 || b.length > 5 || b.some(x => typeof x !== 'string' || !x.trim())) erros.push('beneficios precisa ser uma lista de 2 a 5 frases')
    } else if (typeof textos[campo] !== 'string' || !textos[campo].trim()) erros.push(`o layout ${dados.layout} precisa do texto "${campo}"`)
  }
  for (const [k, v] of Object.entries(textos)) {
    if (k === 'beneficios' || k === 'estrelas') continue
    if (typeof v !== 'string') erros.push(`o texto "${k}" precisa ser uma frase entre aspas`)
  }
  // estrela so a que o cliente deu: sem o campo, nenhuma
  const estrelas = textos.estrelas === undefined ? 0 : Number(textos.estrelas)
  if (!Number.isInteger(estrelas) || estrelas < 0 || estrelas > 5) erros.push('estrelas vai de 0 a 5')

  const cores = { ...CORES_PADRAO }
  for (const k of ['fundo', 'texto', 'destaque']) {
    const v = dados.cores?.[k]
    if (v === undefined || v === '') continue
    if (!HEX.test(String(v))) erros.push(`a cor ${k} e no formato "#ff5b24", e veio "${v}"`)
    else cores[k] = v
  }
  if (erros.length) throw new Error(`${nome} tem problema:\n- ${erros.join('\n- ')}`)

  if (contraste(cores.texto, cores.fundo) < 4.5) {
    const nova = corSobre(cores.fundo)
    avisos.push(`a cor do texto (${cores.texto}) quase some no fundo (${cores.fundo}); a peca usa ${nova}`)
    cores.texto = nova
  }
  cores.sobre = corSobre(cores.destaque)
  // palavra realcada e numero grande vao na cor de destaque so quando ela aparece no fundo
  cores.realce = contraste(cores.destaque, cores.fundo) >= 3 ? cores.destaque : cores.texto
  // no cartao do imagem-cheia as cores se invertem (fundo da cor do texto)
  cores.realceCartao = contraste(cores.destaque, cores.texto) >= 3 ? cores.destaque : cores.fundo

  const fontes = {}
  for (const k of ['titulo', 'corpo']) {
    const r = fonteMaisParecida(dados.fontes?.[k] || 'Manrope')
    if (r.aviso) avisos.push(r.aviso)
    fontes[k] = r.familia
  }
  avisos.push(...avisosDaCopy(dados.anuncio))
  const peca = { nome, layout: dados.layout, formatos, foto, logo, cena: dados.layout === 'imagem-cheia' ? cena : null, textos: { ...textos, estrelas }, cores, fontes, anuncio: dados.anuncio || {} }
  return { peca, avisos }
}

// A area onde mora o texto, em px. No 9:16 e o miolo que a zona do Instagram deixa livre, com folga de
// 64 px: a caixa de uma letra grande passa um pouco da linha dela (o numero de 24rem passa uns 50 px),
// e a conferencia mede a caixa. No 4:5 e no 1:1, a peca com margem.
const FOLGA_9X16 = 64
export function areaDoFormato(formato) {
  const f = FORMATOS[formato]
  if (formato === '9:16') {
    const l = limites({ ...f, formato })
    const g = FOLGA_9X16
    return { x: l.esquerda + g, y: l.topo + g, largura: l.direita - l.esquerda - 2 * g, altura: l.base - l.topo - 2 * g }
  }
  const m = formato === '4:5' ? { lado: 104, topo: 112 } : { lado: 96, topo: 96 }
  return { x: m.lado, y: m.topo, largura: f.largura - 2 * m.lado, altura: f.altura - 2 * m.topo }
}

export const escapar = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// *palavra* realca na cor de destaque
const marcar = s => escapar(s).replace(/\*([^*]+)\*/g, '<em>$1</em>')

export function partesDoPreco(s) {
  const t = String(s).trim()
  const m = t.match(/^(.*\d)(,\d{1,2})$/)
  return m ? { inteiro: m[1], centavos: m[2] } : { inteiro: t, centavos: '' }
}

function css(p, formato) {
  const f = FORMATOS[formato]
  const a = areaDoFormato(formato)
  const c = p.cores
  return `*{box-sizing:border-box;margin:0;padding:0}
html{font-size:${f.rem}px}
html,body{width:${f.largura}px;height:${f.altura}px;overflow:hidden}
body{--fundo:${c.fundo};--texto:${c.texto};--destaque:${c.destaque};--sobre:${c.sobre};--realce:${c.realce};--realce-cartao:${c.realceCartao};--suave:color-mix(in srgb,var(--destaque) 16%,var(--fundo));--ft:'${p.fontes.titulo}';--fc:'${p.fontes.corpo}';--pt:${PESO_TITULO[p.fontes.titulo]};background:var(--fundo);color:var(--texto);font-family:var(--fc);font-weight:500;-webkit-font-smoothing:antialiased}
.peca{position:relative;width:${f.largura}px;height:${f.altura}px;overflow:hidden;background:radial-gradient(circle at 85% 8%,color-mix(in srgb,var(--destaque) 12%,var(--fundo)) 0,var(--fundo) 60%)}
.area{position:absolute;left:${a.x}px;top:${a.y}px;width:${a.largura}px;height:${a.altura}px;display:flex;flex-direction:column;gap:2.6rem}
.logo{align-self:flex-start;height:7rem;max-width:40%;object-fit:contain;object-position:left center}
.selo{align-self:flex-start;background:var(--destaque);color:var(--sobre);font-family:var(--ft);font-weight:var(--pt);font-size:2.5rem;line-height:1;letter-spacing:.08em;text-transform:uppercase;padding:1.3rem 2.2rem;border-radius:99rem}
.titulo{font-family:var(--ft);font-weight:var(--pt);font-size:7.2rem;line-height:1.04;letter-spacing:-.02em}
.titulo.grande{font-size:9.6rem;line-height:1}
.titulo em,.sub em,.lista em{font-style:normal;color:var(--realce)}
.sub{font-size:3.6rem;line-height:1.25;opacity:.82}
.foto{position:relative;flex:1 1 0;min-height:26%;min-width:0;display:flex;align-items:center;justify-content:center;container-type:size}
.foto::before{content:"";position:absolute;width:min(96cqw,84cqh);aspect-ratio:1;border-radius:50%;background:var(--suave)}
.foto img{position:relative;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 2.4rem 3.2rem rgba(0,0,0,.22))}
.cta{align-self:flex-start;background:var(--texto);color:var(--fundo);font-family:var(--ft);font-weight:var(--pt);font-size:3.4rem;line-height:1;padding:2.4rem 4.4rem;border-radius:99rem}
.duas{flex:1 1 0;min-height:0;display:flex;gap:3.2rem;align-items:center}
.duas .foto{align-self:stretch;min-height:0}
.preco-faixa{display:flex;align-items:center;justify-content:space-between;gap:3rem;background:var(--destaque);color:var(--sobre);border-radius:3.2rem;padding:3rem 4rem}
.preco-bloco{display:flex;flex-direction:column;gap:.8rem;min-width:0}
.de{font-size:3.2rem;opacity:.85}
.de s{text-decoration-thickness:.3rem}
.por{font-family:var(--ft);font-weight:var(--pt);font-size:13rem;line-height:.9;letter-spacing:-.03em;white-space:nowrap}
.por small{font-size:.45em;letter-spacing:0;vertical-align:.95em;margin-left:.06em}
.parc{font-size:3rem;font-weight:700}
.preco-faixa .cta{background:var(--sobre);color:var(--destaque);align-self:center;flex:none}
.numero{font-family:var(--ft);font-weight:var(--pt);font-size:24rem;line-height:1;letter-spacing:-.04em;color:var(--realce);white-space:nowrap}
.legenda{font-family:var(--ft);font-weight:700;font-size:5rem;line-height:1.12;max-width:92%}
.lista{list-style:none;flex:1.15 1 0;min-width:0;display:flex;flex-direction:column;gap:3rem}
.lista li{display:flex;align-items:center;gap:2.4rem;font-size:4.2rem;font-weight:700;line-height:1.15}
.check{flex:none;position:relative;width:6.4rem;height:6.4rem;border-radius:50%;background:var(--destaque)}
.check::after{content:"";position:absolute;left:2.3rem;top:1.3rem;width:1.6rem;height:3rem;border:solid var(--sobre);border-width:0 .75rem .75rem 0;transform:rotate(45deg)}
.estrelas{display:flex;gap:1.2rem}
.estrela{width:6rem;height:6rem;background:#F5B400;clip-path:polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)}
.aspas{font-family:var(--ft);font-weight:var(--pt);font-size:16rem;line-height:1;margin-bottom:-7rem;color:var(--realce)}
.citacao{font-family:var(--ft);font-weight:700;font-size:5.6rem;line-height:1.18;letter-spacing:-.01em}
.autor{font-size:3.4rem;font-weight:700;opacity:.8}
.rodape{display:flex;flex-direction:column;gap:2.4rem;flex:1 1 0;min-width:0;justify-content:center}
.cena{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.l-imagem-cheia .foto{min-height:40%}
.com-cena .foto::before{display:none}
.com-cena .foto img{filter:drop-shadow(0 3rem 4rem rgba(0,0,0,.32))}
.cartao{display:flex;flex-direction:column;gap:2.4rem;background:var(--texto);color:var(--fundo);border-radius:3.6rem;padding:4rem 4.4rem}
.cartao .titulo em,.cartao .sub em{color:var(--realce-cartao)}
.cartao .cta{background:var(--destaque);color:var(--sobre)}
.cartao .sub{opacity:.9}
`
}

const se = (cond, html) => (cond ? html : '')

function corpo(p, src) {
  const t = p.textos
  const img = (cam, cls) => `<img class="${cls}" src="${escapar(src(cam))}"${cls === 'produto' && p.visivel ? ` style="${estiloAparado(p.visivel)}"` : ''} alt="">`
  const logo = se(p.logo, `<img class="logo" data-zona="logo" src="${escapar(p.logo && src(p.logo))}" alt="">`)
  const selo = se(t.selo, `<div class="selo" data-texto>${escapar(t.selo)}</div>`)
  const sub = se(t.subtitulo, `<p class="sub" data-texto>${marcar(t.subtitulo)}</p>`)
  const cta = se(t.chamada, `<div class="cta" data-texto>${escapar(t.chamada)}</div>`)
  const foto = `<div class="foto">${img(p.foto, 'produto')}</div>`
  const titulo = (cls = '') => se(t.titulo, `<h1 class="titulo ${cls}" data-texto>${marcar(t.titulo)}</h1>`)
  const area = miolo => `<div class="area" data-area>${miolo}</div>`
  switch (p.layout) {
    case 'titulo':
      return area(logo + selo + titulo('grande') + sub + foto + cta)
    case 'preco': {
      const { inteiro, centavos } = partesDoPreco(t.preco)
      const bloco = `<div class="preco-bloco">${se(t.preco_de, `<span class="de" data-texto>de <s>${escapar(t.preco_de)}</s> por</span>`)}<span class="por" data-texto>${escapar(inteiro)}${se(centavos, `<small>${escapar(centavos)}</small>`)}</span>${se(t.parcelas, `<span class="parc" data-texto>${escapar(t.parcelas)}</span>`)}</div>`
      return area(logo + selo + titulo() + sub + foto + `<div class="preco-faixa">${bloco}${cta}</div>`)
    }
    case 'numero':
      return area(logo + selo + `<div><div class="numero" data-texto>${escapar(t.numero)}</div><p class="legenda" data-texto>${marcar(t.legenda)}</p></div>` + titulo() + sub + foto + cta)
    case 'beneficios': {
      const itens = t.beneficios.map(b => `<li data-texto><span class="check"></span><span>${marcar(b)}</span></li>`).join('')
      return area(logo + selo + titulo() + sub + `<div class="duas"><ul class="lista">${itens}</ul>${foto}</div>` + cta)
    }
    case 'depoimento': {
      const estrelas = se(t.estrelas > 0, `<div class="estrelas">${'<span class="estrela"></span>'.repeat(t.estrelas)}</div>`)
      return area(logo + estrelas + `<div class="aspas" data-texto>&#8220;</div><p class="citacao" data-texto>${escapar(t.depoimento)}</p><p class="autor" data-texto>${escapar(t.autor)}</p>` +
        `<div class="duas">${foto}${se(t.titulo || t.chamada, `<div class="rodape">${titulo()}${cta}</div>`)}</div>`)
    }
    case 'imagem-cheia':
      return (p.cena ? img(p.cena, 'cena') : '') + area(logo + foto + `<div class="cartao">${selo}${titulo('grande')}${sub}${cta}</div>`)
    default:
      throw new Error(`layout ${p.layout} sem desenho`)
  }
}

// src(caminhoAbsoluto) devolve o endereco da imagem visto do HTML (relativo, pro HTML abrir por file:)
export function htmlDaPeca(p, formato, { src = x => x } = {}) {
  const f = FORMATOS[formato]
  if (!f) throw new Error(`formato "${formato}" nao existe; use 4:5, 9:16 ou 1:1`)
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapar(p.nome)} ${formato}</title><style>
${css(p, formato)}</style></head><body><div class="peca ${f.classe} l-${p.layout}${p.cena ? ' com-cena' : ''}">${corpo(p, src)}</div></body></html>
`
}

// nome do PNG final de uma peca num formato: 01-preco.peca.json vira 01-preco-9x16.png
export function nomeDaPeca(arquivo) {
  return basename(arquivo).replace(/(\.peca)?\.json$/i, '')
}
