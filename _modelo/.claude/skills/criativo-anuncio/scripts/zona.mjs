// Zona coberta pela interface do Instagram e do Facebook no anuncio em pe (Stories e Reels). A Meta
// pede, na peca 9:16, cerca de 14% de cima, 35% de baixo e 6% de cada lado sem texto (fatos.md da skill,
// linhas meta-stories-imagem e meta-reels-imagem). Numa peca de 1440 x 2560 isso da 358, 896 e 86 px.
// Nos tres formatos, nenhum texto pode passar da borda da peca.
// A parte pura (faixas, invasoes, descrever, htmlConferencia) roda no Node e tem teste sem navegador;
// medirCaixas e ajustarTexto rodam dentro da pagina, pelo page.evaluate.
export const ZONA_9X16 = {
  topo: 0.14,
  base: 0.35,
  lado: 0.06,
}

const NOME_DA_BORDA = { topo: 'de cima', base: 'de baixo', esquerda: 'da esquerda', direita: 'da direita' }
const PORQUE = {
  topo: 'os 14% de cima, onde ficam o nome do perfil e a barra do Stories',
  base: 'os 35% de baixo, onde ficam a legenda e o botao do anuncio',
  esquerda: 'os 6% da esquerda',
  direita: 'os 6% da direita, onde ficam os botoes',
}

// limites em px de uma peca: o que fica dentro deles pode ter texto
export function limites({ largura, altura, formato }) {
  if (formato !== '9:16') return { topo: 0, base: altura, esquerda: 0, direita: largura }
  const lado = Math.round(largura * ZONA_9X16.lado)
  return {
    topo: Math.round(altura * ZONA_9X16.topo),
    base: altura - Math.round(altura * ZONA_9X16.base),
    esquerda: lado,
    direita: largura - lado,
  }
}

// as faixas sem texto, em px, pra pintar no PNG de conferencia (4:5 e 1:1 nao tem)
export function faixas({ largura, altura, formato }) {
  if (formato !== '9:16') return []
  const l = limites({ largura, altura, formato })
  return [
    { borda: 'topo', x: 0, y: 0, largura, altura: l.topo },
    { borda: 'base', x: 0, y: l.base, largura, altura: altura - l.base },
    { borda: 'esquerda', x: 0, y: 0, largura: l.esquerda, altura },
    { borda: 'direita', x: l.direita, y: 0, largura: largura - l.direita, altura },
  ]
}

// meio pixel de folga: a caixa do texto vem com fracao (357,6) e nao e invasao de verdade
const FOLGA = 0.5

// caixas: [{ texto, x, y, largura, altura }] medidas na pagina. Devolve uma linha por texto e borda,
// com o maior avanco em px: onde 'faixa' (zona coberta) ou 'fora' (passou da borda da peca).
export function invasoes(caixas, { largura, altura, formato }) {
  const l = limites({ largura, altura, formato })
  const achadas = new Map()
  const anotar = (texto, borda, onde, quanto) => {
    if (!(quanto > FOLGA)) return
    const px = Math.ceil(quanto - 1e-9)
    const chave = `${texto}|${borda}|${onde}`
    const antes = achadas.get(chave)
    if (!antes || antes.px < px) achadas.set(chave, { texto, borda, onde, px })
  }
  for (const c of caixas) {
    const esq = c.x, topo = c.y, dir = c.x + c.largura, baixo = c.y + c.altura
    anotar(c.texto, 'topo', 'fora', -topo)
    anotar(c.texto, 'base', 'fora', baixo - altura)
    anotar(c.texto, 'esquerda', 'fora', -esq)
    anotar(c.texto, 'direita', 'fora', dir - largura)
    if (formato !== '9:16') continue
    anotar(c.texto, 'topo', 'faixa', l.topo - topo)
    anotar(c.texto, 'base', 'faixa', baixo - l.base)
    anotar(c.texto, 'esquerda', 'faixa', l.esquerda - esq)
    anotar(c.texto, 'direita', 'faixa', dir - l.direita)
  }
  return [...achadas.values()]
}

export function descrever(i) {
  if (i.onde === 'fora') return `"${i.texto}" passa ${i.px} px da borda ${NOME_DA_BORDA[i.borda]} da peca`
  return `"${i.texto}" entra ${i.px} px na faixa ${NOME_DA_BORDA[i.borda]} (${PORQUE[i.borda]})`
}

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// Camada da conferencia: faixas em vermelho claro, caixa de texto que invade com borda vermelha e o
// resto com borda verde fina. Tudo com data-conferencia, que o medirCaixas ignora.
export function htmlConferencia({ faixas: fs, caixas, invasoes: inv }) {
  const ruins = new Set(inv.map(i => i.texto))
  const partes = fs.map(f => `<div data-conferencia style="position:fixed;left:${f.x}px;top:${f.y}px;width:${f.largura}px;height:${f.altura}px;background:rgba(230,30,30,.28);z-index:2147483646;pointer-events:none"></div>`)
  for (const c of caixas) {
    const cor = ruins.has(c.texto) ? 'rgba(230,0,0,.95)' : 'rgba(0,170,80,.85)'
    const larg = ruins.has(c.texto) ? 6 : 2
    partes.push(`<div data-conferencia style="position:fixed;left:${c.x}px;top:${c.y}px;width:${c.largura}px;height:${c.altura}px;outline:${larg}px solid ${cor};z-index:2147483647;pointer-events:none"></div>`)
  }
  return `<div data-conferencia title="${esc('conferencia da zona')}">${partes.join('')}</div>`
}

// Roda dentro da pagina. Cada trecho de texto visivel vira uma caixa por linha (Range.getClientRects,
// o mesmo jeito do print de pagina do /editar-video), mais o elemento marcado data-zona (o logo) e o
// texto que vem do CSS (::before e ::after), este pela caixa do elemento. Texto do CSS com posicao propria
// (fora do fluxo ou com transform) pode cair longe do elemento e nenhuma API mede onde: vai marcado solto,
// e a conferencia reprova pedindo o texto num elemento da pagina.
export function medirCaixas() {
  const ignorar = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TITLE'])
  const caixas = []
  const raiz = document.body || document.documentElement
  const fora = el => !el || ignorar.has(el.tagName) || el.closest('[data-conferencia]') || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })
  const curto = s => s.replace(/\s+/g, ' ').trim().slice(0, 40)
  const anotar = (texto, r) => { if (r.width > 0 && r.height > 0) caixas.push({ texto, x: r.left, y: r.top, largura: r.width, altura: r.height }) }
  const andar = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT)
  for (let n = andar.nextNode(); n; n = andar.nextNode()) {
    const texto = curto(n.textContent)
    if (!texto || fora(n.parentElement)) continue
    const faixa = document.createRange()
    faixa.selectNodeContents(n)
    for (const r of faixa.getClientRects()) anotar(texto, r)
  }
  for (const el of raiz.querySelectorAll('[data-zona]')) {
    if (fora(el)) continue
    anotar(el.getAttribute('data-zona') || el.tagName.toLowerCase(), el.getBoundingClientRect())
  }
  for (const el of [raiz, ...raiz.querySelectorAll('*')]) {
    if (fora(el)) continue
    for (const pseudo of ['::before', '::after']) {
      const estilo = getComputedStyle(el, pseudo)
      const conteudo = String(estilo.content).replace(/url\([^)]*\)/g, '')
      const m = conteudo.match(/"([^"]+)"|'([^']+)'/)
      if (!m) continue
      // texto do CSS que nao aparece nao e texto na peca
      if (estilo.display === 'none' || estilo.visibility !== 'visible' || Number(estilo.opacity) === 0) continue
      const texto = curto(m[1] || m[2]), r = el.getBoundingClientRect()
      // solto entra mesmo com o pai sem tamanho (um span vazio): e o pai sem tamanho que esconderia o texto
      if (estilo.position !== 'static' || estilo.transform !== 'none' || estilo.translate !== 'none') caixas.push({ texto, x: r.left, y: r.top, largura: r.width, altura: r.height, solto: pseudo })
      else anotar(texto, r)
    }
  }
  return caixas
}

// Roda dentro da pagina. A area de texto ([data-area]) tem tamanho fixo; texto grande demais pra ela
// diminui a letra da peca inteira (o tamanho de tudo sai do font-size do html) de 4 em 4%, ate 60%.
// coube: false quando nem assim coube, e a peca reprova pedindo texto mais curto.
export function ajustarTexto() {
  const area = document.querySelector('[data-area]')
  if (!area) return { escala: 1, coube: true }
  const html = document.documentElement
  const base = parseFloat(getComputedStyle(html).fontSize)
  const transborda = () => {
    if (area.scrollHeight > area.clientHeight + 1 || area.scrollWidth > area.clientWidth + 1) return true
    return [...area.querySelectorAll('[data-texto]')].some(e => e.scrollWidth > e.clientWidth + 1)
  }
  let escala = 1
  while (transborda() && escala > 0.61) {
    escala = Math.round((escala - 0.04) * 100) / 100
    html.style.fontSize = (base * escala) + 'px'
  }
  return { escala, coube: !transborda() }
}
