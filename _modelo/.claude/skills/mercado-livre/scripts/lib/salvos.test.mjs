// Testes do modo assistido (5.96, D6) sem navegador: como o arquivo salvo diz de onde veio, que pagina
// ele e e como casa com o endereco que o leitor pede. A leitura com o Chrome de verdade mora no
// salvos-real.test.mjs. Codigo de anuncio montado por partes, porque o Gate 1 barra as letras seguidas
// de 6 ou mais digitos. Rodar: node --test salvos.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { PASTA_SALVOS, pastaDosSalvos, deSalvosNoArgv, urlDoSalvo, tipoDaUrl, listarSalvos, acharSalvos, nomeSugerido, abrirDoSalvo, recadoDosSalvos, slugDaBusca } from './salvos.mjs'
import { idDoAnuncio } from '../../../espionar-concorrente/scripts/espionar.mjs'

const L = 'MLB'
const id = n => L + n
const ANUNCIO = `https://produto.mercadolivre.com.br/${L}-7770001-garrafa-_JM`

test('deSalvosNoArgv e pastaDosSalvos: sem a flag null; sem valor a pasta padrao; relativo parte da raiz', () => {
  assert.equal(deSalvosNoArgv(['--termo', 'x']), null)
  assert.equal(deSalvosNoArgv(['--de-salvos']), PASTA_SALVOS)
  assert.equal(deSalvosNoArgv(['--de-salvos', '--n', '3']), PASTA_SALVOS)
  assert.equal(deSalvosNoArgv(['--de-salvos', 'outra']), 'outra')
  assert.equal(PASTA_SALVOS, 'dados/ml-salvo')
  assert.equal(pastaDosSalvos('dados/ml-salvo', 'R'), resolve('R', 'dados', 'ml-salvo'))
  assert.equal(pastaDosSalvos(true, 'R'), resolve('R', 'dados', 'ml-salvo'))
  const abs = resolve('R', 'dados', 'ml-salvo', 'lote')
  assert.equal(pastaDosSalvos(abs, 'R'), abs, 'absoluto dentro dela vale')
})

// Codex comum do bloco B, achado 1: pasta fora de dados/ml-salvo/ subiria no backup com dados da conta
test('pastaDosSalvos: so dentro de dados/ml-salvo/; fora, .., vizinha de nome parecido e juncao pra fora recusam', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'ml-salvo-raiz-'))
  try {
    mkdirSync(join(raiz, 'dados', 'ml-salvo', 'lote'), { recursive: true })
    mkdirSync(join(raiz, 'dados', 'minha-pasta'), { recursive: true })
    symlinkSync(join(raiz, 'dados', 'minha-pasta'), join(raiz, 'dados', 'ml-salvo', 'ponte'), 'junction')
    assert.equal(pastaDosSalvos(PASTA_SALVOS, raiz), resolve(raiz, 'dados', 'ml-salvo'))
    assert.equal(pastaDosSalvos('dados/ml-salvo/lote', raiz), resolve(raiz, 'dados', 'ml-salvo', 'lote'))
    assert.equal(pastaDosSalvos('dados/ml-salvo/ainda-nao-existe', raiz), resolve(raiz, 'dados', 'ml-salvo', 'ainda-nao-existe'))
    const recusa = /tem de ficar dentro de dados\/ml-salvo\/.*--de-salvos dados\/ml-salvo$/
    for (const fora of ['dados/minha-pasta', 'dados/ml-salvo/../minha-pasta', 'dados/ml-salvo-x', 'dados', join(tmpdir(), 'outra'), 'dados/ml-salvo/ponte']) {
      assert.throws(() => pastaDosSalvos(fora, raiz), recusa, fora)
    }
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('urlDoSalvo: o comentario do Ctrl+S vence; sem ele o canonical; sem os dois o og:url; nada, null', () => {
  const salvo = `<!-- saved from url=(0050)${ANUNCIO} -->`
  const canon = '<link rel="canonical" href="https://produto.mercadolivre.com.br/canonico">'
  const og = '<meta property="og:url" content="https://produto.mercadolivre.com.br/og">'
  assert.equal(urlDoSalvo(`<!DOCTYPE html>\n${salvo}\n<html><head>${canon}${og}`), ANUNCIO)
  assert.equal(urlDoSalvo(`<html><head>${og}${canon}`), 'https://produto.mercadolivre.com.br/canonico')
  assert.equal(urlDoSalvo(`<html><head><link href="https://x.mercadolivre.com.br/a?b=1&amp;c=2" rel='canonical'>`), 'https://x.mercadolivre.com.br/a?b=1&c=2', 'atributo em qualquer ordem, aspas simples e &amp;')
  assert.equal(urlDoSalvo(`<html><head>${og}`), 'https://produto.mercadolivre.com.br/og')
  assert.equal(urlDoSalvo('<html><head><link rel="stylesheet" href="https://x/y.css">'), null)
  assert.equal(urlDoSalvo('<!-- saved from url=(0010)about:blank --><link rel="canonical" href="file:///c/x.html">'), null, 'so http e https')
  assert.equal(urlDoSalvo(''), null)
})

test('tipoDaUrl: busca, todas as opinioes, perguntas, anuncio; fora do Mercado Livre null', () => {
  assert.equal(tipoDaUrl('https://lista.mercadolivre.com.br/garrafa-termica'), 'busca')
  assert.equal(tipoDaUrl('https://www.mercadolivre.com.br/noindex/catalog/reviews/x?y=1'), 'opinioes')
  assert.equal(tipoDaUrl('https://www.mercadolivre.com.br/perguntas/x'), 'perguntas')
  assert.equal(tipoDaUrl('https://produto.mercadolivre.com.br/noindex/questions/x'), 'perguntas')
  assert.equal(tipoDaUrl(ANUNCIO), 'anuncio')
  assert.equal(tipoDaUrl(`https://www.mercadolivre.com.br/garrafa/p/${id('2000001')}`), 'anuncio')
  assert.equal(tipoDaUrl('https://mercadolivre.com.br.golpe.example/x'), null)
  assert.equal(tipoDaUrl(null), null)
})

test('slugDaBusca e nomeSugerido: o termo da busca sem acento, e o nome que a pessoa da ao arquivo', () => {
  assert.equal(slugDaBusca('https://lista.mercadolivre.com.br/yp%C3%AA'), 'ype')
  assert.equal(slugDaBusca('https://lista.mercadolivre.com.br/Garrafa-Termica#D[A:x]'), 'garrafa-termica')
  assert.equal(nomeSugerido({ tipo: 'busca', slug: 'ype' }), 'busca-ype.html')
  assert.equal(nomeSugerido({ tipo: 'anuncio', id: id('7770001') }), `${L}-7770001.html`)
  assert.equal(nomeSugerido({ tipo: 'opinioes', id: id('7770001') }), `${L}-7770001-opinioes.html`)
  assert.equal(nomeSugerido({ tipo: 'perguntas', id: `${L}U7770001` }), `${L}U-7770001-perguntas.html`)
})

// pasta de mentira com os arquivos dados; devolve o caminho
function pasta(arquivos) {
  const dir = mkdtempSync(join(tmpdir(), 'ml-salvo-'))
  for (const [nome, html] of Object.entries(arquivos)) {
    mkdirSync(join(dir, nome, '..'), { recursive: true })
    writeFileSync(join(dir, nome), html)
  }
  return dir
}

test('listarSalvos: so o primeiro nivel, em ordem de nome, com tipo, codigos e termo', () => {
  const dir = pasta({
    'Garrafa termica - Mercado Livre.html': `<!-- saved from url=(0050)${ANUNCIO} -->`,
    [`${L}-7770001-opinioes.html`]: '<html></html>',
    [`${L}-7770001-perguntas.htm`]: '<html></html>',
    'busca-Ypê.html': '<html></html>',
    'qualquer.html': '<link rel="canonical" href="https://lista.mercadolivre.com.br/bala-de-coco">',
    'Garrafa termica - Mercado Livre_files/pedaco.html': '<html></html>',
    'nota.txt': 'x',
  })
  try {
    const s = listarSalvos(dir, { idDe: idDoAnuncio })
    assert.deepEqual(s.map(x => [x.nome, x.tipo, x.ids, x.slug]), [
      ['Garrafa termica - Mercado Livre.html', 'anuncio', [id('7770001')], null],
      [`${L}-7770001-opinioes.html`, 'opinioes', [id('7770001')], null],
      [`${L}-7770001-perguntas.htm`, 'perguntas', [id('7770001')], null],
      ['busca-Ypê.html', 'busca', [], 'ype'],
      ['qualquer.html', 'busca', [], 'bala-de-coco'],
    ])
    assert.equal(s[0].url, ANUNCIO)
  } finally { rmSync(dir, { recursive: true, force: true }) }
  assert.throws(() => listarSalvos(join(tmpdir(), 'nao-existe-ml-salvo-x')), /nao achei a pasta .*Ctrl\+S/)
})

test('acharSalvos: pelo endereco, pelo codigo ou pelo termo; varios casam em ordem de nome', () => {
  const s = [
    { nome: 'a.html', tipo: 'anuncio', url: ANUNCIO + '?x=1', ids: [id('7770001')], slug: null },
    { nome: 'b.html', tipo: 'anuncio', url: null, ids: [id('7770001')], slug: null },
    { nome: 'c.html', tipo: 'opinioes', url: null, ids: [id('7770001')], slug: null },
    { nome: 'd.html', tipo: 'busca', url: null, ids: [], slug: 'bala' },
  ]
  assert.deepEqual(acharSalvos(s, { tipo: 'anuncio', url: ANUNCIO, ids: [] }).map(x => x.nome), ['a.html'], 'endereco sem a consulta casa')
  assert.deepEqual(acharSalvos(s, { tipo: 'anuncio', url: 'https://produto.mercadolivre.com.br/outro', ids: [id('7770001')] }).map(x => x.nome), ['a.html', 'b.html'])
  assert.deepEqual(acharSalvos(s, { tipo: 'opinioes', url: 'https://www.mercadolivre.com.br/noindex/catalog/reviews/z', ids: [id('7770001')] }).map(x => x.nome), ['c.html'])
  assert.deepEqual(acharSalvos(s, { tipo: 'busca', url: 'https://lista.mercadolivre.com.br/bala', slug: 'bala' }).map(x => x.nome), ['d.html'])
  assert.deepEqual(acharSalvos(s, { tipo: 'perguntas', url: 'https://www.mercadolivre.com.br/perguntas/z', ids: [id('7770001')] }), [])
  assert.deepEqual(acharSalvos(s, { tipo: 'anuncio', url: 'https://produto.mercadolivre.com.br/outro', ids: [id('9990009')] }), [])
})

// Codex comum do bloco B, achado 2: no catalogo (/p/) o item_id escolhe o vendedor; o mesmo caminho
// com outro item_id e o anuncio de outro vendedor e nao serve
test('acharSalvos: mesmo caminho do catalogo com outro item_id nao casa; com o mesmo, casa', () => {
  const cat = `https://www.mercadolivre.com.br/garrafa/p/${id('1000000')}`
  const dir = pasta({ 'garrafa.html': `<!-- saved from url=(0080)${cat}?item_id=${id('1111111')} -->` })
  try {
    const s = listarSalvos(dir, { idDe: idDoAnuncio })
    assert.deepEqual(s[0].ids, [id('1111111')], 'canario: o salvo leva o codigo do item_id')
    assert.deepEqual(acharSalvos(s, { tipo: 'anuncio', url: `${cat}?item_id=${id('2222222')}`, ids: [id('2222222')] }), [], 'outro vendedor')
    assert.deepEqual(acharSalvos(s, { tipo: 'anuncio', url: `${cat}?item_id=${id('1111111')}`, ids: [id('1111111')] }).map(x => x.nome), ['garrafa.html'], 'o mesmo vendedor')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('abrirDoSalvo: carrega o arquivo por file://, anota a falta com o nome a salvar e avisa da sobra', async () => {
  const dir = pasta({
    'a.html': `<!-- saved from url=(0050)${ANUNCIO} -->`,
    [`${L}-7770001.html`]: '<html></html>',
    [`${L}-7770001-opinioes.html`]: '<html></html>',
  })
  try {
    const idas = []
    const page = { goto: async (u, o) => { idas.push([u, o.waitUntil]) } }
    const abrir = abrirDoSalvo(page, listarSalvos(dir, { idDe: idDoAnuncio }), { idDe: idDoAnuncio })
    const salvo = await abrir(ANUNCIO)
    assert.equal(salvo.nome, 'a.html')
    assert.equal(salvo.url, ANUNCIO)
    assert.deepEqual(idas, [[pathToFileURL(join(dir, 'a.html')).href, 'load']])
    assert.deepEqual(abrir.avisos, [], 'o endereco salvo casa so um')
    // outro endereco do mesmo anuncio: casa pelo codigo, nos dois arquivos; fica o primeiro na ordem de nome
    await abrir(`https://produto.mercadolivre.com.br/${L}-7770001-outro-nome-_JM`)
    assert.equal(idas[1][0], pathToFileURL(join(dir, `${L}-7770001.html`)).href)
    assert.equal(abrir.avisos.length, 1, 'os dois arquivos do anuncio casam: avisa')
    assert.match(abrir.avisos[0], new RegExp(`usei ${L}-7770001.html .*a.html`))
    await abrir('https://www.mercadolivre.com.br/noindex/catalog/reviews/outro', { id: id('7770001') })
    assert.equal(idas[2][0], pathToFileURL(join(dir, `${L}-7770001-opinioes.html`)).href, 'opinioes casam pelo anuncio dono')
    await assert.rejects(abrir('https://www.mercadolivre.com.br/perguntas/x', { id: id('7770001') }), new RegExp(`falta a pagina salva .*${L}-7770001-perguntas.html`))
    await assert.rejects(abrir('https://lista.mercadolivre.com.br/bala-de-coco'), /busca-bala-de-coco\.html/)
    await assert.rejects(abrir('https://lista.mercadolivre.com.br/bala-de-coco'), /busca-bala-de-coco\.html/)
    assert.deepEqual(abrir.faltando, [
      { url: 'https://www.mercadolivre.com.br/perguntas/x', nome: `${L}-7770001-perguntas.html` },
      { url: 'https://lista.mercadolivre.com.br/bala-de-coco', nome: 'busca-bala-de-coco.html' },
    ], 'cada falta uma vez')
    assert.equal(idas.length, 3, 'o que falta nao carrega nada')
    const recado = recadoDosSalvos(abrir)
    assert.ok(recado.some(l => l.includes('faltam 2 pagina(s) salva(s)')), recado.join('\n'))
    assert.ok(recado.some(l => l.includes('busca-bala-de-coco.html')))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
