// Gerador de slides do carrossel: abre cada html/slide-NN.html no Chrome do computador e grava
// final/slide-NN.png. Usa o Playwright do proprio pacote (package.json desta skill) e o Chrome ja
// instalado, o mesmo jeito do render do gerar-imagens: nenhum navegador baixado, nada pago.
// Slide com texto que a foto cortaria nao e gravado: diz a frase e a borda e sai 1 (5.118).
// Uso (da raiz do projeto):
//   node .claude/skills/midia-social/scripts/slides.mjs --pasta producao/<slug> [--so 01] [--916]
import { existsSync, readdirSync, mkdirSync, renameSync, unlinkSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { RAIZ } from './lib/raiz.mjs'
import { TETO_MAIOR, TETO_CARROSSEL } from './lib/redes.mjs'

export const INSTALAR = 'npm install --prefix .claude/skills/midia-social'
// o maior teto da tabela por rede (o do Instagram); acima do teto do TikTok grava e avisa
export const TETO = TETO_MAIOR
const USO = 'uso: node .claude/skills/midia-social/scripts/slides.mjs --pasta producao/<slug> [--so 01] [--916]'
const NOME = /^slide-(\d{2})\.html$/
const IMAGEM = /^slide-(\d+)\.(?:png|jpe?g)$/i // a conta das duas publicacoes, sem o video

export function lerArgs(argv) {
  const valor = nome => { const i = argv.indexOf(nome); return i >= 0 ? argv[i + 1] : undefined }
  const so = valor('--so')
  return { pasta: valor('--pasta'), so: so === undefined ? undefined : String(so).padStart(2, '0'), vertical: argv.includes('--916') }
}

export function medidas(vertical) {
  return vertical
    ? { html: 'html-916', final: 'final-916', viewport: { width: 1080, height: 1920 } }
    : { html: 'html', final: 'final', viewport: { width: 1080, height: 1350 } }
}

// Roda dentro da pagina e devolve o texto que some da foto: o que passa da borda do slide e o que um bloco de dentro
// corta (overflow). O jeito de achar o texto veio do medirCaixas da /criativo-anuncio (zona.mjs), copiado porque skill
// nao importa de outra. Mede palavra por palavra e, em cima e embaixo, pela tinta da letra: a caixa que o Chrome
// devolve sobra pros dois lados, e titulo de entrelinha apertada reprovaria inteiro. O texto do ::before e do ::after,
// o numero automatico de lista e o corte de clip-path ficam de fora, e a /carrossel manda escrever o texto no elemento.
export function textoCortado() {
  const FOLGA = 2 // px: a caixa do texto vem com fracao, e isso nao se ve na foto
  const slide = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }
  const faixa = document.createRange(), tela = document.createElement('canvas').getContext('2d')
  const andar = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), corpo = document.body.getBoundingClientRect()
  const cortes = []
  let bloco, palavras

  // o bloco corta por dentro da borda dele, que encolhe ou cresce com a escala. Girado ou espelhado, vai a caixa inteira; o svg nao
  // tem offsetWidth
  const porDentro = (el, r) => {
    const giro = giroDe(el), x = r.width / el.offsetWidth, y = r.height / el.offsetHeight
    if (Math.abs(giro.b) > 0.001 || Math.abs(giro.c) > 0.001 || Math.min(giro.a, giro.d) < 0 || !(x > 0 && y > 0)) return r
    const left = r.left + el.clientLeft * x, top = r.top + el.clientTop * y
    return { left, top, right: left + el.clientWidth * x, bottom: top + el.clientHeight * y }
  }

  // o que pode cortar o texto de um elemento: o slide e cada bloco com overflow em volta dele
  const cercasDe = el => {
    const cercas = [slide]
    while (el && el !== document.body) {
      const s = getComputedStyle(el), r = el.getBoundingClientRect()
      // pagina unica com os slides lado a lado: painel do tamanho do slide, inteiro fora da tela, e outro slide
      if (r.width >= slide.right && r.height >= slide.bottom && (r.left >= slide.right || r.right <= 0)) return []
      // overflow em span e negrito (inline) nao corta nada; no svg, que tambem e inline, corta
      if (s.overflow !== 'visible' && (s.display !== 'inline' || el.tagName === 'svg')) cercas.push(porDentro(el, r))
      // elemento solto (absolute, fixed) so e cortado por quem da a posicao dele; o svg nao tem offsetParent
      const solto = /absolute|fixed/.test(s.position) && el.offsetParent !== undefined
      el = solto ? el.offsetParent : el.parentElement
      // body sem position nao segura elemento solto
      if (solto && el === document.body && getComputedStyle(el).position === 'static') return cercas
    }
    // o body so corta sozinho com overflow no html tambem, como na versao em pe em que os dois ficaram em 1350
    if (el && [el, el.parentElement].every(e => getComputedStyle(e).overflow !== 'visible')) cercas.push(corpo)
    return cercas
  }

  // o que gira ou estica a letra, somando os pais; o svg ja da a conta pronta, com o viewBox
  const giroDe = el => {
    const pronto = el.getScreenCTM?.()
    if (pronto) return pronto
    const giro = new DOMMatrix()
    for (; el; el = el.parentElement) giro.preMultiplySelf(new DOMMatrix(getComputedStyle(el).transform))
    return giro
  }

  for (let n = andar.nextNode(); n; n = andar.nextNode()) {
    const pai = n.parentElement
    const cercas = pai.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ? cercasDe(pai) : []
    if (!cercas.length) continue
    // a frase junta o bloco inteiro, por dentro de negrito e de quebra de linha
    let dono = pai
    while (getComputedStyle(dono).display === 'inline') dono = dono.parentElement
    if (dono !== bloco) { bloco = dono; palavras = [] }
    const s = getComputedStyle(pai), sangra = Boolean(pai.closest('[data-sangra]'))
    // pra que lado da tela o alto da letra aponta, ja com a escala: [0, -1] no texto comum. A sobra dela vai junto
    const giro = giroDe(pai), tombada = s.writingMode !== 'horizontal-tb' && s.textOrientation !== 'upright'
    const [altoX, altoY] = tombada ? [giro.a, giro.b] : [-giro.c, -giro.d]
    tela.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
    for (const { 0: palavra, index } of n.data.matchAll(/\S+/g)) {
      palavras.push(palavra)
      faixa.setStart(n, index)
      faixa.setEnd(n, index + palavra.length)
      const m = tela.measureText(s.textTransform === 'uppercase' ? palavra.toUpperCase() : palavra)
      const sobraCima = m.fontBoundingBoxAscent - m.actualBoundingBoxAscent, sobraBaixo = m.fontBoundingBoxDescent - m.actualBoundingBoxDescent
      const sobra = lado => (lado > 0 ? sobraCima * lado : sobraBaixo * -lado)
      let pior = { px: FOLGA }
      for (const r of faixa.getClientRects()) for (const c of cercas) {
        for (const [borda, px] of [['de cima', c.top - r.top - sobra(-altoY)], ['de baixo', r.bottom - sobra(altoY) - c.bottom], ['da esquerda', c.left - r.left - sobra(-altoX)], ['da direita', r.right - sobra(altoX) - c.right]]) {
          if (px > pior.px) pior = { borda, px, dentro: c !== slide && (c === corpo ? 'html,body' : 'bloco onde esta') }
        }
      }
      if (!pior.borda) continue
      let f = cortes.find(x => x.palavras === palavras && x.borda === pior.borda && x.sangra === sangra)
      if (!f) cortes.push(f = { ...pior, sangra, palavras, de: palavras.length - 1 })
      f.ate = palavras.length
      f.px = Math.max(f.px, pior.px)
    }
  }
  return cortes.map(({ palavras, de, ate, px, ...f }) => ({ ...f, px: Math.ceil(px), frase: palavras.slice(de, ate).join(' ').replace(/ (?=[,.;:!?])/g, '') }))
}

// devolve o codigo de saida: 0 gravou todos, 1 ficou slide sem gravar ou sobra sem apagar (o motivo vai pelo log)
export async function gerarSlides({ pasta, so, vertical = false, raiz = RAIZ, carregar = () => import('playwright'), log = console.log } = {}) {
  if (!pasta) { log(USO); return 1 }
  const { html, final, viewport } = medidas(vertical)
  const dirHtml = resolve(raiz, pasta, html)
  const todos = existsSync(dirHtml) ? readdirSync(dirHtml).filter(n => NOME.test(n)).sort() : []
  if (!todos.length) { log(`nenhum slide-NN.html em ${dirHtml}: criar os HTMLs antes`); return 1 }
  // a versao em pe (--916) e so do TikTok, entao vale o teto dele
  if (vertical && todos.length > TETO_CARROSSEL.tiktok) { log(`${todos.length} slides em ${html}/: a versao em pe e do TikTok, que aceita no maximo ${TETO_CARROSSEL.tiktok} slides. Nada gravado`); return 1 }
  if (todos.length > TETO) { log(`${todos.length} slides em ${html}/: o agendador aceita no maximo ${TETO} slides (o teto do Instagram). Nada gravado`); return 1 }
  if (!vertical && todos.length > TETO_CARROSSEL.tiktok) log(`${todos.length} slides: acima de ${TETO_CARROSSEL.tiktok} o TikTok fica fora, e o carrossel vai so pro Instagram`)
  const lista = so ? todos.filter(n => NOME.exec(n)[1] === so) : todos
  if (!lista.length) { log(`nao achei ${html}/slide-${so}.html`); return 1 }

  let pw
  try { pw = await carregar() } catch { log(`nao achei o Playwright, que desenha os slides.\nRode uma vez, na pasta do projeto: ${INSTALAR}`); return 1 }
  const chromium = pw.chromium || pw.default?.chromium
  let navegador
  try { navegador = await chromium.launch({ channel: 'chrome' }) } catch (e) {
    log(`nao consegui abrir o Google Chrome pra desenhar os slides (${String(e.message).split('\n')[0]}).\nConfira se o Chrome esta instalado.`)
    return 1
  }
  const dirFinal = resolve(raiz, pasta, final), reprovados = [], semFonte = new Set()
  let slide, presos = 0
  // arquivo aberto em outro programa vira recado, e os outros slides seguem; erro sem codigo vem do navegador, e ai para
  const tentar = async (verbo, png, fazer) => {
    try { await fazer(join(dirFinal, png)); return true } catch (e) {
      if (!e.code) throw e
      presos++
      log(`nao consegui ${verbo} ${final}/${png} (${e.code}), e a versao antiga ficou la. Fechar o programa que esta com ele aberto e rodar de novo antes de publicar`)
      return false
    }
  }
  try {
    mkdirSync(dirFinal, { recursive: true })
    const pagina = await navegador.newPage({ viewport, deviceScaleFactor: 1 })
    // fonte que nao veio (sem internet, ou nome errado no link): o Chrome usa a do computador, e a medida muda
    pagina.on('requestfailed', pedido => { if (['font', 'stylesheet'].includes(pedido.resourceType())) semFonte.add(slide) })
    for (const nome of lista) {
      slide = nome.replace(/\.html$/, '')
      await pagina.goto(pathToFileURL(join(dirHtml, nome)).href, { waitUntil: 'networkidle' })
      await pagina.evaluate(() => document.fonts.ready)
      const png = `${slide}.png`, cortes = await pagina.evaluate(textoCortado), ruins = cortes.filter(c => !c.sangra)
      if (ruins.length) {
        reprovados.push(slide)
        log(`REPROVADO: ${slide} tem texto cortado na foto e nao foi gravado:\n${ruins.map(c => `- "${c.frase}" passa ${c.px} px da borda ${c.borda} do ${c.dentro || 'slide'}`).join('\n')}`)
        // o PNG de antes sairia no lugar do reprovado: a /publicar-social leva o que estiver em final/
        if (readdirSync(dirFinal).includes(png) && await tentar('apagar', png, unlinkSync)) log(`removido: ${final}/${png} (era a versao antiga dele)`)
        // ela aceita jpg e casa pelo numero. Essa imagem nao saiu daqui e pode ser arquivo da pessoa: so ganha "antigo-" na frente, que o
        // backup leva. O video fica: com outro nome ele iria sozinho, como Reel
        for (const outra of readdirSync(dirFinal).filter(n => n !== png && Number(IMAGEM.exec(n)?.[1]) === Number(NOME.exec(nome)[1]))) {
          let guardado = 'antigo-' + outra
          while (existsSync(join(dirFinal, guardado))) guardado = 'antigo-' + guardado
          if (await tentar('guardar', outra, f => renameSync(f, join(dirFinal, guardado)))) log(`guardado: ${final}/${guardado} (era a versao antiga dele)`)
        }
      } else if (await tentar('gravar', png, path => pagina.screenshot({ path, type: 'png' }))) {
        log(`ok: ${final}/${png}${cortes.length ? ` (sangra de proposito: ${cortes.map(c => `"${c.frase}"`).join(', ')})` : ''}`)
      }
    }
    // rodada inteira: PNG de slide cujo HTML saiu da pasta sai tambem, senao a /publicar-social leva junto
    if (!so) {
      const vivos = new Set(todos.map(n => n.replace(/\.html$/, '.png')))
      for (const png of readdirSync(dirFinal).filter(n => /^slide-\d{2}\.png$/.test(n) && !vivos.has(n))) {
        if (await tentar('apagar', png, unlinkSync)) log(`removido: ${final}/${png} (o HTML dele nao existe mais)`)
      }
    }
  } finally {
    await navegador.close()
  }
  if (reprovados.length) log(`Reprovado, sem PNG novo em ${final}/: ${reprovados.join(', ')}. Arrumar o HTML (letra menor ou mais espaco; texto aprovado so muda com o ok da pessoa) e rodar de novo antes de publicar. Se for enfeite que passa da borda de proposito, como numero gigante ou marca d'agua, marcar o elemento dele com data-sangra`)
  // por ultimo, porque e a ordem que vale: com a fonte de volta, o reprovado pode caber sem mexer em nada
  if (semFonte.size) log(`A fonte nao carregou em ${[...semFonte].join(', ')}, e o Chrome usou a letra do computador, que tem outra largura. Conferir a internet e o link da fonte no HTML e rodar de novo antes de mexer no texto`)
  return reprovados.length || presos ? 1 : 0
}

// Compara os caminhos reais: chamado por junção ou link (a ponte .agents/skills), o argv vem
// com o atalho e o import.meta.url já resolvido, e a comparação crua dava falso calado.
function chamadoDireto() {
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

const ehCli = chamadoDireto()
if (ehCli) {
  gerarSlides(lerArgs(process.argv.slice(2)))
    .then(codigo => { process.exitCode = codigo })
    .catch(e => { console.error('ERRO:', e.message); process.exitCode = 1 })
}
