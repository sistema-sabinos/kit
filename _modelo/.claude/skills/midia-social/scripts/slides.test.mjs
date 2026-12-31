// Testes do gerador de slides. Rodar: node --test slides.test.mjs
// Os de "no Chrome" abrem o Google Chrome de verdade, sem janela e sem rede, com o Playwright do pacote ou, na
// bancada, o da pasta em SABINOS_PLAYWRIGHT; sem nenhum dos dois aparecem como PULADOS. Nos outros o Playwright
// entra falso, como no render.test do gerar-imagens.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, basename } from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gerarSlides, lerArgs, textoCortado, INSTALAR, TETO } from './slides.mjs'

// cortes: o que a medida da pagina devolve pra cada HTML (sem nada, o slide esta inteiro)
function falso(registro, { launchFalha = false, cortes = {}, caiu = false } = {}) {
  return async () => ({
    chromium: {
      launch: async op => {
        registro.push(['launch', op])
        if (launchFalha) throw new Error('Chromium distribution chrome is not found\nlinha 2')
        return {
          newPage: async op => {
            registro.push(['newPage', op])
            let aberto
            return {
              on: () => {},
              goto: async (u, op) => { aberto = basename(u); registro.push(['goto', u, op]) },
              evaluate: async f => (f === textoCortado ? cortes[aberto] || [] : undefined),
              screenshot: async op => {
                if (caiu) throw new Error('Target page, context or browser has been closed')
                registro.push(['screenshot', op])
                writeFileSync(op.path, 'novo')
              },
            }
          },
          close: async () => registro.push(['close']),
        }
      },
    },
  })
}

function projeto(n, pastaHtml = 'html') {
  const raiz = mkdtempSync(join(tmpdir(), 'slides-'))
  const dir = join(raiz, 'producao', '2026-10-08-moedor', pastaHtml)
  mkdirSync(dir, { recursive: true })
  // gravados fora de ordem: a ordem tem que sair do nome
  for (let i = n; i >= 1; i--) writeFileSync(join(dir, `slide-${String(i).padStart(2, '0')}.html`), `<p>${i}</p>`)
  writeFileSync(join(dir, 'rascunho.html'), '<p>fora</p>')
  return raiz
}

const fotos = r => r.filter(x => x[0] === 'screenshot').map(x => x[1])
const PASTA = 'producao/2026-10-08-moedor'

test('3 HTML viram 3 PNG em final/, em ordem, no 1080x1350', async () => {
  const raiz = projeto(3)
  try {
    const r = [], log = []
    assert.equal(await gerarSlides({ pasta: PASTA, raiz, carregar: falso(r), log: m => log.push(m) }), 0)
    const lista = fotos(r)
    assert.ok(lista.length > 0, 'canario: houve screenshot')
    assert.deepEqual(lista.map(o => basename(o.path)), ['slide-01.png', 'slide-02.png', 'slide-03.png'])
    assert.ok(lista.every(o => o.path.includes(join('2026-10-08-moedor', 'final')) && o.type === 'png'))
    assert.deepEqual(r.find(x => x[0] === 'newPage')[1], { viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 })
    assert.deepEqual(r.find(x => x[0] === 'launch')[1], { channel: 'chrome' })
    const goto = r.find(x => x[0] === 'goto')
    assert.ok(goto[1].startsWith('file:') && goto[1].endsWith('slide-01.html'))
    assert.deepEqual(goto[2], { waitUntil: 'networkidle' })
    assert.ok(existsSync(join(raiz, PASTA, 'final')))
    assert.deepEqual(r.at(-1), ['close'])
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('--916 le html-916/ e grava final-916/ no 1080x1920', async () => {
  const raiz = projeto(2, 'html-916')
  try {
    const r = []
    assert.equal(await gerarSlides({ ...lerArgs(['--pasta', PASTA, '--916']), raiz, carregar: falso(r), log: () => {} }), 0)
    const lista = fotos(r)
    assert.equal(lista.length, 2)
    assert.ok(lista.every(o => o.path.includes(join('2026-10-08-moedor', 'final-916'))))
    assert.deepEqual(r.find(x => x[0] === 'newPage')[1].viewport, { width: 1080, height: 1920 })
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

// 5.103 (D3): o teto passou de 10 pra 20 (o do Instagram, pela tabela por rede); o teste segue o numero novo
test('21 HTML: nenhum screenshot, saida 1 e o aviso do teto', async () => {
  const raiz = projeto(TETO + 1)
  try {
    const r = [], log = []
    assert.equal(TETO, 20, 'o teto do slides.mjs e o do Instagram na tabela por rede')
    assert.equal(await gerarSlides({ pasta: PASTA, raiz, carregar: falso(r), log: m => log.push(m) }), 1)
    assert.ok(log.length > 0, 'canario: houve aviso')
    assert.match(log.join('\n'), /o agendador aceita no maximo 20 slides/)
    assert.equal(r.length, 0, 'nem abriu o navegador')
    assert.ok(!existsSync(join(raiz, PASTA, 'final')))
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('5.103 D3: 11 HTML gravam os 11 e avisam em uma linha que o TikTok fica fora', async () => {
  const raiz = projeto(11)
  try {
    const r = [], log = []
    assert.equal(await gerarSlides({ pasta: PASTA, raiz, carregar: falso(r), log: m => log.push(m) }), 0)
    assert.equal(fotos(r).length, 11)
    assert.equal(log.filter(l => /TikTok fica fora/.test(l)).length, 1, log.join('\n'))
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('5.103 D3: 10 HTML nao avisam do TikTok; 11 em pe (--916, so do TikTok) nao gravam nada', async () => {
  const dez = projeto(10)
  try {
    const log = []
    assert.equal(await gerarSlides({ pasta: PASTA, raiz: dez, carregar: falso([]), log: m => log.push(m) }), 0)
    assert.ok(log.length > 0, 'canario: houve log')
    assert.ok(!log.some(l => /TikTok/.test(l)), log.join('\n'))
  } finally { rmSync(dez, { recursive: true, force: true }) }
  const raiz = projeto(11, 'html-916')
  try {
    const r = [], log = []
    assert.equal(await gerarSlides({ ...lerArgs(['--pasta', PASTA, '--916']), raiz, carregar: falso(r), log: m => log.push(m) }), 1)
    assert.match(log.join('\n'), /TikTok, que aceita no maximo 10 slides/)
    assert.equal(r.length, 0)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('--so 02 gera um slide so', async () => {
  const raiz = projeto(3)
  try {
    const r = []
    assert.equal(await gerarSlides({ ...lerArgs(['--pasta', PASTA, '--so', '2']), raiz, carregar: falso(r), log: () => {} }), 0)
    assert.deepEqual(fotos(r).map(o => basename(o.path)), ['slide-02.png'])
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('sem Playwright sai 1 com o comando de instalar', async () => {
  const raiz = projeto(1)
  try {
    const log = []
    const carregar = async () => { throw new Error("Cannot find package 'playwright'") }
    assert.equal(await gerarSlides({ pasta: PASTA, raiz, carregar, log: m => log.push(m) }), 1)
    assert.ok(log.join('\n').includes(INSTALAR))
    assert.ok(INSTALAR.includes('--prefix .claude/skills/midia-social'))
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('sem Chrome sai 1 numa linha so do erro e nada gravado', async () => {
  const raiz = projeto(1)
  try {
    const r = [], log = []
    assert.equal(await gerarSlides({ pasta: PASTA, raiz, carregar: falso(r, { launchFalha: true }), log: m => log.push(m) }), 1)
    assert.match(log.join('\n'), /Chrome esta instalado/)
    assert.ok(!log.join('\n').includes('linha 2'))
    assert.equal(fotos(r).length, 0)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('rodada inteira tira de final/ o PNG de slide que perdeu o HTML; --so nao mexe', async () => {
  const raiz = projeto(3)
  try {
    const dirFinal = join(raiz, PASTA, 'final')
    mkdirSync(dirFinal, { recursive: true })
    const velhos = () => ['01', '02', '03', '04', '05'].forEach(n => writeFileSync(join(dirFinal, `slide-${n}.png`), 'x'))
    velhos()
    writeFileSync(join(dirFinal, 'capa-extra.png'), 'x')
    assert.equal(await gerarSlides({ pasta: PASTA, so: '01', raiz, carregar: falso([]), log: () => {} }), 0)
    assert.ok(existsSync(join(dirFinal, 'slide-05.png')), 'canario: com --so o 05 fica')
    const log = []
    assert.equal(await gerarSlides({ pasta: PASTA, raiz, carregar: falso([]), log: m => log.push(m) }), 0)
    assert.deepEqual(readdirSync(dirFinal).sort(), ['capa-extra.png', 'slide-01.png', 'slide-02.png', 'slide-03.png'])
    assert.match(log.join('\n'), /removido: final\/slide-04\.png/)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('sem --pasta mostra o uso e sai 1', async () => {
  const log = []
  assert.equal(await gerarSlides({ carregar: falso([]), log: m => log.push(m) }), 1)
  assert.match(log.join('\n'), /^uso: /)
})

// 5.118: slide com texto cortado nao diz mais ok. Aqui a medida entra falsa; a de verdade vai no Chrome, mais abaixo
const corte = (frase, mais) => ({ frase, borda: 'de baixo', px: 40, dentro: false, sangra: false, ...mais })
const lerFinal = dir => Object.fromEntries(readdirSync(dir).map(n => [n, readFileSync(join(dir, n), 'utf8')]))
function comAntigos(n, pastaFinal = 'final') {
  const raiz = projeto(n, pastaFinal.replace('final', 'html')), dirFinal = join(raiz, PASTA, pastaFinal)
  mkdirSync(dirFinal, { recursive: true })
  for (let i = 1; i <= n; i++) writeFileSync(join(dirFinal, `slide-0${i}.png`), 'antigo')
  return { raiz, dirFinal }
}
// arquivo preso por outro programa: uma pasta no lugar do PNG recusa gravar e apagar do mesmo jeito, no Windows e no Mac
const prender = png => { rmSync(png, { force: true }); mkdirSync(png) }

test('5.118: slide com texto cortado fica sem PNG, perde o antigo, diz a frase e a borda, e os outros saem', async () => {
  const { raiz, dirFinal } = comAntigos(3)
  try {
    const log = [], cortes = { 'slide-02.html': [corte('Quem responde primeiro leva'), corte('Ninguém', { borda: 'de cima', px: 27, dentro: 'bloco onde esta' })] }
    assert.equal(await gerarSlides({ pasta: PASTA, raiz, carregar: falso([], { cortes }), log: m => log.push(m) }), 1)
    assert.deepEqual(lerFinal(dirFinal), { 'slide-01.png': 'novo', 'slide-03.png': 'novo' })
    const tudo = log.join('\n')
    assert.match(tudo, /"Quem responde primeiro leva" passa 40 px da borda de baixo do slide$/m)
    assert.match(tudo, /"Ninguém" passa 27 px da borda de cima do bloco onde esta$/m)
    assert.match(tudo, /removido: final\/slide-02\.png/)
    assert.deepEqual(log.filter(l => l.startsWith('ok: ')), ['ok: final/slide-01.png', 'ok: final/slide-03.png'])
    // a ultima linha e a que a IA repassa: o que falta, o que fazer e como declarar o enfeite
    assert.match(log.at(-1), /Reprovado, sem PNG novo em final\/: slide-02\./)
    assert.match(log.at(-1), /antes de publicar/)
    assert.match(log.at(-1), /data-sangra/)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

// Codex final: as publicacoes aceitam jpg, e casam pelo numero, sem ligar pra maiuscula nem pro zero: a imagem de antes iria no lugar do
// reprovado. Pode ser arquivo da pessoa, entao sai do nome sem se apagar, e com o mesmo final, que o backup leva. O video fica, porque
// com outro nome ele iria sozinho, como Reel
test('5.118: JPEG com o numero do slide reprovado sai do nome que as publicacoes leem, e nao se perde', async () => {
  const { raiz, dirFinal } = comAntigos(3)
  try {
    const ficam = ['slide-03.jpg', 'slide-02.mp4', 'antigo-slide-02.jpg'], saem = ['slide-02.jpg', 'slide-2.JPEG', 'Slide-02.PNG']
    rmSync(join(dirFinal, 'slide-02.png'))   // no Windows e no Mac o nome com maiuscula e o mesmo arquivo
    for (const n of [...ficam, ...saem]) writeFileSync(join(dirFinal, n), n)
    const log = [], cortes = { 'slide-02.html': [corte('Preço')] }
    assert.equal(await gerarSlides({ pasta: PASTA, raiz, carregar: falso([], { cortes }), log: m => log.push(m) }), 1)
    assert.deepEqual(lerFinal(dirFinal), { 'slide-01.png': 'novo', 'slide-03.png': 'novo', ...Object.fromEntries(ficam.map(n => [n, n])), 'antigo-antigo-slide-02.jpg': 'slide-02.jpg', 'antigo-slide-2.JPEG': 'slide-2.JPEG', 'antigo-Slide-02.PNG': 'Slide-02.PNG' })
    assert.match(log.join('\n'), /guardado: final\/antigo-slide-2\.JPEG \(era a versao antiga dele\)/)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('5.118: consertado o HTML, a mesma pasta grava tudo e sai 0; --so reprovado nao mexe nos outros', async () => {
  const { raiz, dirFinal } = comAntigos(3)
  try {
    const cortes = { 'slide-02.html': [corte('Quem responde primeiro leva')] }, log = []
    assert.equal(await gerarSlides({ pasta: PASTA, so: '02', raiz, carregar: falso([], { cortes }), log: m => log.push(m) }), 1)
    assert.deepEqual(lerFinal(dirFinal), { 'slide-01.png': 'antigo', 'slide-03.png': 'antigo' })
    assert.equal(log.filter(l => l.startsWith('removido: ')).length, 1, 'canario: o antigo saiu')
    // de novo no mesmo slide ainda cortado: nao tem mais o que apagar, e o recado nao inventa
    log.length = 0
    assert.equal(await gerarSlides({ pasta: PASTA, so: '02', raiz, carregar: falso([], { cortes }), log: m => log.push(m) }), 1)
    assert.ok(log.length > 0 && !/removido|apagar/.test(log.join('\n')), log.join('\n'))
    log.length = 0
    assert.equal(await gerarSlides({ pasta: PASTA, raiz, carregar: falso([]), log: m => log.push(m) }), 0)
    assert.deepEqual(lerFinal(dirFinal), { 'slide-01.png': 'novo', 'slide-02.png': 'novo', 'slide-03.png': 'novo' })
    assert.deepEqual(log, ['ok: final/slide-01.png', 'ok: final/slide-02.png', 'ok: final/slide-03.png'])
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('5.118: a versao em pe reprova igual, em final-916/', async () => {
  const { raiz, dirFinal } = comAntigos(2, 'final-916')
  try {
    const log = [], cortes = { 'slide-01.html': [corte('Preço')] }
    assert.equal(await gerarSlides({ pasta: PASTA, vertical: true, raiz, carregar: falso([], { cortes }), log: m => log.push(m) }), 1)
    assert.deepEqual(lerFinal(dirFinal), { 'slide-02.png': 'novo' })
    assert.match(log.at(-1), /Reprovado, sem PNG novo em final-916\/: slide-01\./)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('5.118: enfeite com data-sangra grava, sai 0 e a linha do ok diz o que sangra', async () => {
  const raiz = projeto(1)
  try {
    const log = [], cortes = { 'slide-01.html': [corte('04', { sangra: true })] }
    assert.equal(await gerarSlides({ pasta: PASTA, raiz, carregar: falso([], { cortes }), log: m => log.push(m) }), 0)
    assert.deepEqual(log, ['ok: final/slide-01.png (sangra de proposito: "04")'])
    // enfeite declarado nao perdoa a frase cortada do mesmo slide, e ele nao entra na lista do que consertar
    cortes['slide-01.html'].push(corte('Segue a gente'))
    log.length = 0
    assert.equal(await gerarSlides({ pasta: PASTA, raiz, carregar: falso([], { cortes }), log: m => log.push(m) }), 1)
    assert.match(log.join('\n'), /"Segue a gente" passa/)
    assert.ok(!log.join('\n').includes('"04"'), log.join('\n'))
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('5.118: PNG antigo que nao deixa apagar vira recado, e os outros slides saem', async () => {
  const { raiz, dirFinal } = comAntigos(3)
  try {
    prender(join(dirFinal, 'slide-02.png'))
    const log = [], cortes = { 'slide-02.html': [corte('Preço')] }
    assert.equal(await gerarSlides({ pasta: PASTA, raiz, carregar: falso([], { cortes }), log: m => log.push(m) }), 1)
    assert.match(log.join('\n'), /nao consegui apagar final\/slide-02\.png/)
    // o PNG e daqui: preso, ele espera no lugar, e nao vira arquivo guardado da pessoa
    assert.ok(!/removido|guardado/.test(log.join('\n')), log.join('\n'))
    assert.equal(readFileSync(join(dirFinal, 'slide-03.png'), 'utf8'), 'novo')
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('5.118: PNG preso no slide bom vira recado com a saida, os outros saem, e ninguem manda mexer na letra', async () => {
  const { raiz, dirFinal } = comAntigos(3)
  try {
    prender(join(dirFinal, 'slide-02.png'))
    const log = []
    assert.equal(await gerarSlides({ pasta: PASTA, raiz, carregar: falso([]), log: m => log.push(m) }), 1)
    assert.equal(log.length, 3, log.join('\n'))
    assert.deepEqual([log[0], log[2]], ['ok: final/slide-01.png', 'ok: final/slide-03.png'])
    assert.match(log[1], /^nao consegui gravar final\/slide-02\.png \(E[A-Z]+\), e a versao antiga ficou la\. Fechar o programa .* e rodar de novo antes de publicar$/)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('5.118: sobra presa de slide que perdeu o HTML vira recado, e a lista dos reprovados sai assim mesmo', async () => {
  const { raiz, dirFinal } = comAntigos(2)
  try {
    prender(join(dirFinal, 'slide-05.png'))
    const log = [], cortes = { 'slide-02.html': [corte('Preço')] }
    assert.equal(await gerarSlides({ pasta: PASTA, raiz, carregar: falso([]), log: m => log.push(m) }), 1, 'so a sobra presa ja sai 1')
    assert.match(log.at(-1), /^nao consegui apagar final\/slide-05\.png/)
    assert.equal(await gerarSlides({ pasta: PASTA, raiz, carregar: falso([], { cortes }), log: m => log.push(m) }), 1)
    assert.match(log.at(-1), /Reprovado, sem PNG novo em final\/: slide-02\./)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('5.118: navegador que cai no meio para tudo, sem culpar arquivo aberto', async () => {
  const raiz = projeto(2)
  try {
    const log = [], r = []
    await assert.rejects(gerarSlides({ pasta: PASTA, raiz, carregar: falso(r, { caiu: true }), log: m => log.push(m) }), /has been closed/)
    assert.deepEqual(log, [])
    assert.deepEqual(r.at(-1), ['close'])
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

async function playwrightDeVerdade() {
  try { return await import('playwright') } catch {}
  try { return await import(pathToFileURL(createRequire(join(process.env.SABINOS_PLAYWRIGHT, 'package.json')).resolve('playwright')).href) } catch { return null }
}
const pw = await playwrightDeVerdade()
const pular = pw ? false : `sem Playwright. Rode na raiz do projeto: ${INSTALAR}`
let navegador, pagina
before(async () => {
  if (pular) return
  navegador = await (pw.chromium || pw.default.chromium).launch({ channel: 'chrome' })
  pagina = await navegador.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 })
})
after(async () => { if (navegador) await navegador.close() })

const HTML = corpo => `<!doctype html><meta charset="utf-8"><style>*{margin:0;padding:0;box-sizing:border-box}body{width:1080px;height:1350px;font:40px/1.5 Arial}</style><body>${corpo}`
// o que a medida acha, em linhas curtas: frase, borda, e quem corta quando nao e o slide (bloco ou html,body)
async function medir(corpo) {
  await pagina.setContent(HTML(corpo))
  return pagina.evaluate(textoCortado)
}
const resumo = cortes => cortes.map(c => [c.frase, c.borda, ...(c.dentro ? [c.dentro.split(' ')[0]] : []), ...(c.sangra ? ['sangra'] : [])].join(' | '))
const solto = (estilo, texto, mais = '') => `<div ${mais} style="position:absolute;${estilo}">${texto}</div>`
// titulo de letra 120 e entrelinha apertada num bloco que corta: a caixa da letra sobra 19 px em cima e embaixo
const titulo = (texto, mais = '') => solto(`left:80px;top:200px;overflow:hidden;font:700 120px/0.8 Arial;${mais}`, texto)

test('5.118 no Chrome: frase que passa de cada borda do slide volta inteira, com a borda e os px', { skip: pular }, async () => {
  assert.deepEqual(resumo(await medir(solto('left:56px;top:1270px;width:900px', 'Esta linha cabe.<br>E quem responde <b>só o número</b>, sem contar o resto, perde a venda.'))),
    ['E quem responde só o número, sem contar o resto, perde a venda. | de baixo'])
  const direita = await medir(solto('left:900px;top:200px;white-space:nowrap', 'Some na beirada do slide'))
  assert.deepEqual(resumo(direita), ['beirada do slide | da direita'])
  assert.ok(direita[0].px > 250, `o px e o da palavra que foi mais longe, e veio ${direita[0].px}`)
  // a mesma linha que some dos dois lados da duas frases, uma por borda
  const [comeco, fim, ...mais] = resumo(await medir(solto('left:-60px;top:200px;white-space:nowrap', 'Começo cortado e uma frase comprida demais pra largura do slide, que some do outro lado')))
  assert.equal(comeco, 'Começo | da esquerda')
  assert.match(fim, /do outro lado \| da direita$/)
  assert.deepEqual(mais, [])
  assert.deepEqual(resumo(await medir(solto('left:200px;top:-30px', 'Topo'))), ['Topo | de cima'])
  // bloco pequeno inteiro do lado de fora tambem e frase perdida, e cada bloco e uma frase
  assert.deepEqual(resumo(await medir(solto('left:1200px;top:200px', '<p>Um bloco</p><p>e outro</p>'))), ['Um bloco | da direita', 'e outro | da direita'])
  assert.deepEqual(await medir(solto('left:56px;top:80px;width:968px', 'Tudo dentro do slide. '.repeat(20))), [])
  // 2 px de folga, porque a caixa do texto vem com fracao
  const [quatro] = await medir(solto('right:-4px;top:80px', 'encostado'))
  assert.equal(quatro.px, 4)
  assert.deepEqual(await medir(solto('right:-2px;top:80px', 'encostado')), [])
})

test('5.118 no Chrome: texto que um bloco de dentro corta tambem reprova, medido pela tinta da letra', { skip: pular }, async () => {
  assert.deepEqual(resumo(await medir(solto('left:80px;top:200px;width:900px;height:80px;overflow:hidden', 'Esta linha cabe<br>e esta o cartão corta'))), ['e esta o cartão corta | de baixo | bloco'])
  // a caixa da letra passa do bloco e a tinta nao: a foto sai inteira
  assert.deepEqual(await medir(titulo('sem corte')), [])
  // o acento da maiuscula e o que some primeiro
  assert.deepEqual(resumo(await medir(titulo('É ALI'))), ['É | de cima | bloco'])
  assert.deepEqual(resumo(await medir(titulo('é ali', 'text-transform:uppercase'))), ['é | de cima | bloco'])
  assert.deepEqual(resumo(await medir(titulo('gol', 'height:100px'))), ['gol | de baixo | bloco'])
  assert.deepEqual(resumo(await medir('<svg width="400" height="100"><text x="340" y="60">rótulo comprido</text></svg>')), ['rótulo comprido | da direita | bloco'])
  // o grafico solto cabe no desenho dele e quem corta e o cartao em volta
  assert.deepEqual(resumo(await medir(solto('left:80px;top:200px;width:300px;height:100px;overflow:hidden', '<svg width="900" height="100" style="position:absolute"><text x="250" y="60">rótulo</text></svg>'))), ['rótulo | da direita | bloco'])
  // Codex comum: o corte e por dentro da borda do bloco. Com moldura grossa a letra some debaixo dela e segue dentro do retangulo de fora
  const moldura = (mais, lugar) => solto(`left:80px;top:200px;width:300px;height:100px;border:20px solid;overflow:hidden;${mais}`, solto(lugar, 'M'))
  for (const [lugar, borda] of [['left:240px;top:0', 'da direita'], ['left:-15px;top:0', 'da esquerda'], ['left:100px;top:-20px', 'de cima'], ['left:100px;top:25px', 'de baixo']])
    assert.deepEqual(resumo(await medir(moldura('', lugar))), [`M | ${borda} | bloco`], lugar)
  assert.deepEqual(await medir(moldura('', 'left:200px;top:0')), [], 'canario: longe da moldura a letra cabe')
  // com o bloco pela metade a moldura tambem fica pela metade; e girado ele segue medido pela caixa de fora, como antes
  const metade = lugar => medir(moldura('transform:scale(.5);transform-origin:0 0', lugar))
  assert.deepEqual(await metade('left:216px;top:0'), [])
  assert.deepEqual(resumo(await metade('left:240px;top:0')), ['M | da direita | bloco'])
  assert.deepEqual(resumo(await metade('left:100px;top:25px')), ['M | de baixo | bloco'])
  assert.deepEqual(await medir(moldura('top:600px;width:900px;transform:rotate(90deg)', 'left:20px;top:0')), [])
  // espelhado, a borda da esquerda aparece na direita: a area de dentro vai de 100 a 360, e a letra em 127 aparece inteira
  assert.deepEqual(await medir(solto('left:100px;top:200px;width:300px;height:100px;border-left:40px solid;overflow:hidden;transform:scaleX(-1)', solto('left:200px;top:20px', 'M'))), [])
  // overflow num span comum nao corta nada, e o numero maior dentro dele sai inteiro na foto
  assert.deepEqual(await medir(solto('left:80px;top:200px', '<span style="overflow:hidden">por <b style="font-size:120px">39</b></span>')), [])
  // o selo solto por cima do cartao que corta mora fora dele: a foto mostra o selo inteiro
  for (const posicao of ['absolute', 'fixed']) assert.deepEqual(await medir('<div style="margin-top:300px;height:100px;overflow:hidden">cartão' + solto(`position:${posicao};left:600px;top:100px`, 'selo') + '</div>'), [], posicao)
})

// a caixa da letra sobra em cima e embaixo dela. Em pe ou girada, essa sobra fica dos lados: medida no lugar errado, reprova
// rotulo inteiro e deixa passar letra cortada. Os casos foram conferidos com a tinta da foto
test('5.118 no Chrome: rotulo em pe, bloco girado ou em escala e svg com viewBox se medem pro lado que a letra aponta', { skip: pular }, async () => {
  const rotulo = (estilo, texto = 'DICA') => medir(solto(`font:700 160px/0.9 Arial;white-space:nowrap;${estilo}`, texto))
  const PE = 'writing-mode:vertical-rl;', VIRADO = PE + 'transform:rotate(180deg);', GIRADO = 'transform-origin:0 0;transform:rotate(-90deg);'
  // uma letra embaixo da outra: a coluna e em pe, e cada letra segue de cabeca pra cima
  const EMPILHADO = PE + 'text-orientation:upright;left:300px;'
  for (const estilo of [PE + 'left:0;top:200px', VIRADO + 'left:0;top:200px', GIRADO + 'left:0;top:900px', EMPILHADO + 'top:-25px']) assert.deepEqual(await rotulo(estilo), [], 'inteiro: ' + estilo)
  for (const estilo of [PE + 'left:300px;top:-30px', VIRADO + 'left:300px;top:-25px', GIRADO + 'left:300px;top:370px', EMPILHADO + 'top:-60px']) assert.deepEqual(resumo(await rotulo(estilo)), ['DICA | de cima'], 'cortado: ' + estilo)
  // em pe, o acento fica na direita, e e o que some primeiro
  assert.deepEqual(resumo(await rotulo(PE + 'right:-10px;top:200px', 'É ALI')), ['É | da direita'])
  const dobro = `<div style="width:540px;transform:scale(2);transform-origin:0 0">${solto('left:40px;top:100px;overflow:hidden;font:700 60px/0.86 Arial', 'sem corte')}</div>`
  assert.deepEqual(await medir(dobro), [])
  // grafico: nome da coluna rente a base e nome do eixo girado, com o desenho esticado 3 e 9 vezes ou encolhido
  const grafico = (lado, texto) => medir(`<svg viewBox="0 0 ${lado} ${lado}" style="position:absolute;left:100px;top:100px;width:900px;height:900px">${texto}</svg>`)
  const eixo = (x, y) => `<text transform="translate(${x} ${y}) rotate(-90)" font-size="16" font-weight="700">Vendas</text>`
  assert.deepEqual(await grafico(300, '<text x="20" y="300" font-size="14">Jan</text>'), [])
  assert.deepEqual(resumo(await grafico(3000, '<text x="200" y="3020" font-size="140">Jan</text>')), ['Jan | de baixo | bloco'])
  assert.deepEqual(await grafico(100, eixo(13, 90)), [])
  assert.deepEqual(resumo(await grafico(100, eixo(40, 53))), ['Vendas | de cima | bloco'])
})

// e a versao em pe com o html,body esquecido em 1350: aqui a tela tem 1350 e os dois ficam em 1000
test('5.118 no Chrome: html e body mais baixos que a foto cortam o texto, e o body que nao corta sozinho nao acusa', { skip: pular }, async () => {
  const texto = solto('left:56px;top:1100px', 'arrasta pro lado'), slide = `<div style="position:relative;height:1350px">${texto}</div>`
  const OS_DOIS = 'html,body{height:1000px;overflow:hidden}', achados = async (css, corpo) => resumo(await medir(`<style>${css}</style>${corpo}`))
  // o recado diz que quem corta e o html,body: o bloco do texto ja esta com a altura certa
  for (const [css, corpo] of [['', slide], ['p{margin-top:1100px}', '<p>arrasta pro lado</p>'], ['body{position:relative}', texto]]) {
    assert.deepEqual(await achados(OS_DOIS + css, corpo), ['arrasta pro lado | de baixo | html,body'], css)
  }
  // overflow num so dos dois vale pra tela inteira; e texto solto num body sem position nao e cortado por ele
  for (const css of ['body{height:1000px;overflow:hidden}', 'html{overflow:hidden}body{height:1000px}']) assert.deepEqual(await achados(css, slide), [], css)
  assert.deepEqual(await achados(OS_DOIS, texto), [])
})

test('5.118 no Chrome: enfeite declarado volta como sangra, e o que nao aparece nao conta', { skip: pular }, async () => {
  const fundo = 'right:60px;bottom:-140px;font-size:640px;line-height:1;opacity:.05'
  assert.deepEqual(resumo(await medir(solto(fundo, '04'))), ['04 | de baixo'], 'canario: sem a marca, reprova')
  assert.deepEqual(resumo(await medir(solto(fundo, '<b>04</b>', 'data-sangra'))), ['04 | de baixo | sangra'])
  // a marca vale so pro enfeite: a frase cortada ao lado dele, no mesmo bloco, segue reprovando
  assert.deepEqual(resumo(await medir(solto('left:56px;top:1400px', '<b data-sangra>04</b> Segue a gente'))), ['04 | de baixo | sangra', 'Segue a gente | de baixo'])
  assert.deepEqual(resumo(await medir(solto('left:56px;top:1400px', 'aparece'))), ['aparece | de baixo'], 'canario: neste lugar, reprova')
  assert.deepEqual(await medir(['visibility:hidden', 'opacity:0'].map(e => solto(`left:56px;top:1400px;${e}`, 'escondido')).join('')), [])
})

// carrossel de faixa unica: um HTML so com os slides lado a lado, e cada arquivo mostra a janela dele
test('5.118 no Chrome: na faixa unica, o texto dos outros slides nao conta, e o deste conta', { skip: pular }, async () => {
  const faixa = meio => solto('left:-1080px;top:0;width:3240px;height:1350px', ['slide anterior', meio, 'slide seguinte'].map((t, i) => solto(`left:${i * 1080}px;top:0;width:1080px;height:1350px`, t)).join(''))
  assert.deepEqual(await medir(faixa('este slide')), [])
  assert.deepEqual(resumo(await medir(faixa(solto('left:56px;top:1400px', 'caiu deste')))), ['caiu deste | de baixo'])
  // so painel do tamanho do slide e outro slide: faixa baixa e coluna estreita fora da tela sao frase perdida
  for (const tamanho of ['width:1080px;height:200px', 'width:200px;height:1350px']) assert.deepEqual(resumo(await medir(solto(`left:1080px;top:0;${tamanho}`, 'perdida'))), ['perdida | da direita'], tamanho)
  // e o body que anda com a faixa sai da tela sem virar outro slide
  const andou = '<style>body{position:relative;transform:translateX(-1080px)}</style>' + solto('left:1080px;top:0;width:1080px;height:1350px', solto('left:56px;top:1400px', 'caiu deste'))
  assert.deepEqual(resumo(await medir(andou)), ['caiu deste | de baixo'])
})

// o Chrome ja aberto do before no lugar de abrir outro: abrir e o pedaco lento, e o jeito de abrir tem teste la em cima
const noAberto = novaPagina => async () => ({ chromium: { launch: async () => ({ newPage: novaPagina, close: async () => {} }) } })

test('5.118 no Chrome: fonte que nao veio, da internet ou de arquivo, e dita com o slide, com ou sem texto cortado', { skip: pular }, async () => {
  const raiz = projeto(5)
  try {
    const fonte = nome => `<link href="https://fonts.googleapis.com/css2?family=${nome}" rel="stylesheet">`
    const paginas = [fonte('Anton') + 'Cabe', fonte('NomeErrado') + solto('left:56px;top:1400px', 'Segue a gente'), fonte('Inter') + 'Cabe', 'Cabe<img src="../imagens/nao-tem.png">',
      '<style>@font-face{font-family:Marca;src:url(../marca/nao-tem.ttf)}p{font-family:Marca}</style><p>Cabe</p>']
    paginas.forEach((corpo, i) => writeFileSync(join(raiz, PASTA, 'html', `slide-0${i + 1}.html`), HTML(corpo)))
    // nenhum pedido sai de verdade: sem internet pra Anton, nome que o Google nao conhece, e a Inter que chega
    const responder = r => (/Anton/.test(r.request().url()) ? r.abort() : r.fulfill(/NomeErrado/.test(r.request().url()) ? { status: 400 } : { contentType: 'text/css', body: '' }))
    const log = [], carregar = noAberto(async op => { const p = await navegador.newPage(op); await p.route(/^https:/, responder); return p })
    assert.equal(await gerarSlides({ pasta: PASTA, raiz, carregar, log: m => log.push(m) }), 1)
    assert.match(log.at(-2), /^Reprovado, sem PNG novo em final\/: slide-02\./)
    // a ultima linha e a ordem que vale
    assert.match(log.at(-1), /^A fonte nao carregou em slide-01, slide-02, slide-05, e o Chrome .* rodar de novo antes de mexer no texto$/)
    // so aviso: o slide que cabe sai mesmo com a letra do computador
    log.length = 0
    assert.equal(await gerarSlides({ pasta: PASTA, so: '01', raiz, carregar, log: m => log.push(m) }), 0)
    assert.equal(log[0], 'ok: final/slide-01.png')
    assert.match(log[1], /^A fonte nao carregou em slide-01, e o Chrome/)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('5.118 no Chrome: de ponta a ponta, o slide cortado perde o PNG e os outros saem em 1080x1350', { skip: pular }, async () => {
  const { raiz, dirFinal } = comAntigos(4)
  try {
    const gravar = (n, corpo) => writeFileSync(join(raiz, PASTA, 'html', `slide-0${n}.html`), HTML(corpo))
    // o PNG do 1 esta preso, e o erro que o Playwright devolve tem de ser entendido
    prender(join(dirFinal, 'slide-01.png'))
    gravar(1, 'Cabe')
    gravar(2, solto('left:56px;top:1330px', 'Segue a gente'))
    gravar(3, solto('right:-60px;bottom:-140px;font-size:640px;line-height:1', '04', 'data-sangra') + 'Cabe')
    gravar(4, 'Cabe')
    const log = [], carregar = noAberto(op => navegador.newPage(op))
    assert.equal(await gerarSlides({ pasta: PASTA, raiz, carregar, log: m => log.push(m) }), 1)
    assert.match(log[0], /^nao consegui gravar final\/slide-01\.png/)
    assert.deepEqual(readdirSync(dirFinal), ['slide-01.png', 'slide-03.png', 'slide-04.png'])
    for (const n of ['slide-03.png', 'slide-04.png']) {
      const png = readFileSync(join(dirFinal, n))
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1080, 1350], n)
    }
    assert.match(log.join('\n'), /"Segue a gente" passa \d+ px da borda de baixo do slide/)
    assert.ok(log.includes('ok: final/slide-03.png (sangra de proposito: "04")'), log.join('\n'))
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})
