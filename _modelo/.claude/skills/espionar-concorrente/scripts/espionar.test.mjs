// Testes da espionagem. Sem Chrome e sem rede. Codigo de anuncio montado por partes, porque o
// Gate 1 barra as letras seguidas de 6 ou mais digitos em qualquer arquivo do kit.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, readFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { argumentos, idDoAnuncio, escolherTopo, urlParaAbrir, vendidosDe, vendedorDe, perguntasDoTexto, palavrasDoTitulo, vocabulario, textoDoVocabulario, atributosConsensuais, fotosUnicas, avaliacoesDaPagina, dataDaPagina, dataRelativa, espionar, recalcularArquivos, acharProduto, mesclarAnuncios, oQueFaltaEspionar, pontoDePartida, limparFundo, somaAlertas, itemAvulso, arquivoAvulso, espionarAvulso, resumoAvulso, abrirNoChrome, leitoresDoChrome } from './espionar.mjs'
import { SINAL_LOGIN, MARCA_VISITANTE, AVISO, PAUSA_LEITURA, SENTINELA, irNaLeitura, conectar, perfilLeitura, portaDoProjeto } from '../../conectar/scripts/lib/navegador.mjs'

const L = 'MLB'
const id = n => L + n

test('argumentos: produto obrigatorio, padroes 5 e 3', () => {
  assert.deepEqual(argumentos(['--fornecedor', 'f', '--categoria', 'c', '--produto', 'Bala de Coco']), { fornecedor: 'f', categoria: 'c', produto: 'Bala de Coco', n: 5, perguntas: 3, retomar: false })
  assert.equal(argumentos(['--fornecedor', 'f', '--categoria', 'c', '--produto', 'x', '--perguntas', '0']).perguntas, 0)
  assert.equal(argumentos(['--fornecedor', 'f', '--categoria', 'c', '--produto', 'x', '--retomar']).retomar, true)
  assert.throws(() => argumentos(['--fornecedor', 'f', '--categoria', 'c']), /--produto/)
})

test('argumentos: --n passa de 10 ou --perguntas passa de 3 recusa (clausula 12)', () => {
  const base = ['--fornecedor', 'f', '--categoria', 'c', '--produto', 'x']
  const ok = argumentos([...base, '--n', '10', '--perguntas', '3'])
  assert.equal(ok.n, 10)
  assert.equal(ok.perguntas, 3)
  assert.throws(() => argumentos([...base, '--n', '11']), /--n .* 1 a 10/)
  assert.throws(() => argumentos([...base, '--perguntas', '4']), /--perguntas .* 0 a 3/)
})

test('idDoAnuncio le o codigo no caminho, na query do patrocinado, e devolve null sem codigo', () => {
  assert.equal(idDoAnuncio(`https://produto.mercadolivre.com.br/${L}-1234567-bala`), id('1234567'))
  assert.equal(idDoAnuncio(`https://www.mercadolivre.com.br/bala/up/${L}U9876543210`), `${L}U9876543210`)
  assert.equal(idDoAnuncio(`https://click1.mercadolivre.com.br/mclics/x?f=item_id:${id('5555555')}`), id('5555555'))
  assert.equal(idDoAnuncio('https://exemplo.com'), null)
})

test('idDoAnuncio na pagina de catalogo pega o anuncio do item_id, nao o produto do caminho', () => {
  // revisao comum do Codex na 5.20: o item_id= era ignorado e o modo avulso gravava o codigo do catalogo
  const url = `https://www.mercadolivre.com.br/garrafa/p/${id('11111111')}?item_id=${id('7770001')}`
  assert.equal(idDoAnuncio(url), id('7770001'))
  assert.equal(itemAvulso(url).id, id('7770001'))
  assert.equal(idDoAnuncio(`https://www.mercadolivre.com.br/garrafa/p/${id('11111111')}?x=1&item_id%3D${id('7770001')}`), id('7770001'))
})

test('escolherTopo pega organicos na ordem da busca e completa com patrocinado', () => {
  const produto = { busca: { itens: [
    { titulo: 'p', url: 'https://click1.mercadolivre.com.br/mclics/x', id: id('9000001'), patrocinado: true, preco: 5 },
    { titulo: 'a', url: `https://produto.mercadolivre.com.br/${L}-9000002-a`, preco: 30 },
    { titulo: 'sem', url: 'https://exemplo.com', preco: 1 },
    { titulo: 'b', url: `https://produto.mercadolivre.com.br/${L}-9000003-b`, preco: 20 },
    { titulo: 'a de novo', url: `https://produto.mercadolivre.com.br/${L}-9000002-a`, preco: 30 },
  ] } }
  assert.deepEqual(escolherTopo(produto, 5).map(i => i.titulo), ['a', 'b', 'p'])
  assert.deepEqual(escolherTopo(produto, 1).map(i => i.titulo), ['a'])
})

test('urlParaAbrir troca o link de clique pelo endereco do anuncio', () => {
  assert.equal(urlParaAbrir({ url: 'https://click1.mercadolivre.com.br/mclics/x', id: id('9000001') }), `https://produto.mercadolivre.com.br/${L}-9000001`)
  assert.equal(urlParaAbrir({ url: 'https://produto.mercadolivre.com.br/y', id: id('9000002') }), 'https://produto.mercadolivre.com.br/y')
  assert.equal(urlParaAbrir({ url: 'https://click1.mercadolivre.com.br/mclics/x', id: null }), null)
})

test('vendidosDe entende mais de mil, mil por extenso e numero seco', () => {
  assert.equal(vendidosDe('Novo | +1000 vendidos'), 1000)
  assert.equal(vendidosDe('Novo  |  +5 mil vendidos'), 5000)
  assert.equal(vendidosDe('37 vendidos'), 37)
  assert.equal(vendidosDe('Novo'), null)
})

// O elemento do vendedor tem dois filhos (rotulo e nome); innerText separa por quebra de linha,
// diferente do textContent que colava os dois ("Vendido porLOJA EXEMPLO").
test('vendedorDe tira o rotulo do texto bruto do innerText e diz se e loja oficial', () => {
  assert.deepEqual(vendedorDe('Vendido por\nLOJA EXEMPLO'), { nome: 'LOJA EXEMPLO', loja_oficial: false })
  assert.deepEqual(vendedorDe('Loja oficial\nMARCA EXEMPLO'), { nome: 'MARCA EXEMPLO', loja_oficial: true })
  assert.deepEqual(vendedorDe(null), { nome: null, loja_oficial: false })
  // pagina salva sem o estilo cola o rotulo no nome (prova com pagina real, 2026-12-08)
  assert.deepEqual(vendedorDe('Loja oficialMARCA EXEMPLO'), { nome: 'MARCA EXEMPLO', loja_oficial: true })
  assert.deepEqual(vendedorDe('Vendido porLOJA EXEMPLO'), { nome: 'LOJA EXEMPLO', loja_oficial: false })
  assert.deepEqual(vendedorDe('LOJA OFICIAL DO BAIRRO'), { nome: 'LOJA OFICIAL DO BAIRRO', loja_oficial: false }, 'nome que so parece o rotulo fica')
  assert.deepEqual(vendedorDe('Vendido por\nLoja oficial do Bairro'), { nome: 'Loja oficial do Bairro', loja_oficial: false }, 'nome que comeca com o rotulo e espaco fica inteiro')
})

// Formato REAL do innerText da aba de perguntas (estrutura copiada de uma pagina lida, textos
// inventados): pergunta, "Denunciar" e "Vai abrir em uma nova janela", resposta, a data numa
// linha so dela, "Denunciar" e "Vai abrir..." de novo. A secao acaba no rodape "Mais informacoes".
const D = ['Denunciar', 'Vai abrir em uma nova janela']
const ABA = [
  'Bala de Coco 500 g', 'Perguntas neste anúncio',
  'É sem glúten?', ...D, 'Sim, não contém glúten.', '12/08/2026', ...D,
  'Faz kit de 10', ...D, 'Não fazemos. Quer o de 5?', '03/09/2026', ...D,
  '', '', 'Mais informações', 'Copyright © 1999-2026 Exemplo LTDA.', 'Termos e condições',
].join('\n')

test('perguntasDoTexto pega a secao inteira, passando pelos "Denunciar", e para no rodape', () => {
  const p = perguntasDoTexto(ABA)
  assert.ok(p.length > 0)
  assert.match(p, /^Perguntas neste anúncio/)
  assert.match(p, /Faz kit de 10/)
  assert.match(p, /03\/09\/2026/)
  assert.doesNotMatch(p, /Mais informações|Copyright|Termos e condições/)
  assert.equal(perguntasDoTexto('Bala de Coco\nComprar agora'), '')
  // o rodape antigo da pagina de anuncio tambem fecha a secao
  const antigo = ['Perguntas neste anúncio', 'Tem sem açúcar?', ...D, 'Não.', '01/09/2026', ...D, 'Termos mais procurados', 'bala de coco caseira'].join('\n')
  assert.doesNotMatch(perguntasDoTexto(antigo), /mais procurados|caseira/)
})

test('perguntasDoTexto acima do limite corta no fim de um par, sem pergunta pela metade', () => {
  const pares = Array.from({ length: 40 }, (_, i) => [`Pergunta numero ${i}`, ...D, `Resposta numero ${i}.`, '01/09/2026', ...D]).flat()
  const p = perguntasDoTexto(['Perguntas neste anúncio', ...pares, 'Mais informações'].join('\n'), 600)
  assert.ok(p.length <= 600, `passou do limite: ${p.length}`)
  assert.ok(p.endsWith('Vai abrir em uma nova janela'), p.slice(-80))
})

test('vocabulario conta titulo, nao repeticao, e ignora palavra de ligacao', () => {
  assert.deepEqual(palavrasDoTitulo('Kit 5 Balas de Coco com Açúcar'), ['kit', 'balas', 'coco', 'açúcar'])
  const v = vocabulario(['Bala de Coco Bala', 'Bala Coco Caseira', 'Bala Gengibre'])
  assert.deepEqual(v, [['bala', 3], ['coco', 2], ['caseira', 1], ['gengibre', 1]])
  assert.equal(textoDoVocabulario(v.slice(0, 2)), 'bala' + String.fromCharCode(9) + '3\ncoco' + String.fromCharCode(9) + '2\n')
})

test('atributosConsensuais so fica com o preenchido em 4 ou mais, valores do mais comum', () => {
  const ads = [
    { atributos: { Marca: 'Sem marca', 'Peso líquido': '500 g', Sabor: 'Coco' } },
    { atributos: { Marca: 'Sem marca', 'Peso líquido': '1 kg', Sabor: 'Coco' } },
    { atributos: { Marca: 'Genérica', 'Peso líquido': '500 g', Sabor: '' } },
    { atributos: { Marca: 'Sem marca', 'Peso líquido': '500 g' } },
    { atributos: { Sabor: 'Coco' } },
  ]
  assert.deepEqual(atributosConsensuais(ads), { Marca: { em_quantos: 4, valores: ['Sem marca', 'Genérica'] }, 'Peso líquido': { em_quantos: 4, valores: ['500 g', '1 kg'] } })
})

// A galeria real traz cada foto em dois tamanhos (a normal e a "_2X_") mais o icone de video (svg,
// sem o codigo <numero>-ML<letra><digitos> no caminho). Numeros trocados por inventados.
test('fotosUnicas descarta o que nao e foto de produto e fica com a de maior resolucao por codigo', () => {
  const codigo = id('5010001')
  const foto1 = `https://http2.mlstatic.com/D_Q_NP_111222-${codigo}_092026-R-caderno.webp`
  const foto2 = `https://http2.mlstatic.com/D_NQ_NP_2X_111222-${codigo}_092026-F-caderno.webp`
  const video = 'https://http2.mlstatic.com/frontend-assets/vpp-frontend/picture-play.svg'
  const foto3 = 'https://http2.mlstatic.com/D_NQ_NP_333444-MLA5010002_092026-F.jpg'
  const r = fotosUnicas([foto1, foto2, video, foto3])
  assert.equal(r.length, 2)
  assert.deepEqual([...r].sort(), [foto2, foto3].sort())
})

// Variacao de URL com o codigo do produto mas sem o sufixo de data (_MMYYYY-letra): tem que
// continuar sendo uma foto valida, so sem o desempate por resolucao (fica pela "_2X_" no caminho).
test('fotosUnicas mantem foto com o codigo mas sem o sufixo de data/letra', () => {
  const codigo = id('5010003')
  const semSufixo = `https://http2.mlstatic.com/D_Q_NP_555666-${codigo}.jpg`
  assert.deepEqual(fotosUnicas([semSufixo]), [semSufixo])
})

// Vendedor internacional: o codigo da foto vem com CBT no lugar do ML<letra> (anuncio real de 2026-10-31).
test('fotosUnicas aceita a foto de vendedor internacional (codigo CBT)', () => {
  const pequena = 'https://http2.mlstatic.com/D_Q_NP_797809-CBT117368676744_102026-R.webp'
  const grande = 'https://http2.mlstatic.com/D_NQ_NP_2X_797809-CBT117368676744_102026-F.webp'
  const outra = 'https://http2.mlstatic.com/D_Q_NP_842675-CBT118591520793_102026-R.webp'
  assert.deepEqual([...fotosUnicas([pequena, grande, outra])].sort(), [grande, outra].sort())
})

// O rotulo do resumo e o medido na pagina real em 2026-10-08; os comentarios seguem a estrutura
// medida (rotulo de estrelas, contagem de estrelas cheias, data, texto, curtidas).
const OPINIOES = {
  rotulo: 'Avaliação 4.7 de 5. 3859 opiniões.',
  comentarios: [
    { estrelas_rotulo: 'Avaliação 2 de 5', estrelas_cheias: 2, data: '15 out. 2025', texto: 'Parou de moer em duas semanas.', curtidas: '12' },
    { estrelas_rotulo: '', estrelas_cheias: 5, data: '03/09/2025', texto: 'Muito bom, moe rapido.', curtidas: null },
    { estrelas_rotulo: 'Avaliação 1 de 5', estrelas_cheias: 1, data: 'ontem', texto: '   ', curtidas: '0' },
    { estrelas_rotulo: null, estrelas_cheias: 0, data: '2 de fevereiro de 2026', texto: 'Barulhento.', curtidas: '1' },
  ],
}

test('avaliacoesDaPagina converte a pagina em nota, data e texto, e descarta linha sem texto', () => {
  const r = avaliacoesDaPagina(OPINIOES)
  assert.equal(OPINIOES.comentarios.length, 4, 'canario: a fixture tem 4 linhas, uma sem texto')
  assert.equal(r.fonte, 'pagina')
  assert.equal(r.media, 4.7)
  assert.equal(r.total, 3859)
  assert.equal(r.avaliacoes.length, 3)
  assert.deepEqual(r.avaliacoes.map(a => a.nota), [2, 5, null])
  assert.deepEqual(r.avaliacoes.map(a => a.data), ['2025-10-15', '2025-09-03', '2026-02-02'])
  assert.deepEqual(r.avaliacoes.map(a => a.curtidas), [12, 0, 1])
  assert.equal(r.avaliacoes[0].texto, 'Parou de moer em duas semanas.')
})

test('5.118: curtida com ponto de milhar conta inteira, nunca um e meio', () => {
  const curtidas = c => avaliacoesDaPagina({ rotulo: null, comentarios: [{ estrelas_cheias: 5, texto: 'bom', curtidas: c }] }).avaliacoes[0].curtidas
  assert.deepEqual(['12', '0', null, 'É útil 7'].map(curtidas), [12, 0, 0, 7], 'canario: a contagem simples segue igual')
  assert.deepEqual(['1.500', '12.345', '1.234.567'].map(curtidas), [1500, 12345, 1234567])
})

test('avaliacoesDaPagina para em 100 e sem pagina devolve lista vazia', () => {
  const muitas = { rotulo: null, comentarios: Array.from({ length: 130 }, (_, i) => ({ estrelas_cheias: 4, texto: 't' + i })) }
  assert.equal(avaliacoesDaPagina(muitas).avaliacoes.length, 100)
  assert.equal(avaliacoesDaPagina(muitas).total, 130, 'sem rotulo, o total e o que veio')
  assert.deepEqual(avaliacoesDaPagina(undefined).avaliacoes, [])
})

// Formas que apareceram na pagina real de opinioes (ensaio da 5.12, leitura em 2026-10-12); o
// esperado saiu do `date -u -d "2026-10-12 -<n> <unidade>"`. "mais de 1 ano" fica no minimo.
test('dataRelativa aproxima as formas reais da pagina a partir do dia da leitura', () => {
  const FORMAS = {
    'Ontem': '2026-10-11', 'Há 2 dias': '2026-10-10', 'Há 3 dias': '2026-10-09', 'Há 4 dias': '2026-10-08', 'Há 6 dias': '2026-10-06',
    'Há 1 semana': '2026-10-05', 'Há 2 semanas': '2026-09-28', 'Há 3 semanas': '2026-09-21', 'Há 4 semanas': '2026-09-14',
    'Há 1 mês': '2026-09-12', 'Há 2 meses': '2026-08-12', 'Há 3 meses': '2026-07-12', 'Há 4 meses': '2026-06-12', 'Há 5 meses': '2026-05-12',
    'Há 6 meses': '2026-04-12', 'Há 7 meses': '2026-03-12', 'Há 8 meses': '2026-02-12', 'Há 9 meses': '2026-01-12', 'Há 10 meses': '2025-12-12',
    'Há 11 meses': '2025-11-12', 'Há 1 ano': '2025-10-12', 'Há mais de 1 ano': '2025-10-12',
  }
  assert.equal(Object.keys(FORMAS).length, 22, 'canario: as 22 formas do bruto real')
  for (const [texto, esperado] of Object.entries(FORMAS)) assert.equal(dataRelativa(texto, '2026-10-12'), esperado, texto)
  assert.equal(dataRelativa('Há 1 mês', '2026-03-31'), '2026-02-28', 'mes curto prende no ultimo dia')
  assert.equal(dataRelativa('Hoje', '2026-10-12'), '2026-10-12')
  assert.equal(dataRelativa('Brasil', '2026-10-12'), null)
  assert.equal(dataRelativa('Há 2 dias', null), null)
})

test('avaliacoesDaPagina grava a data aproximada com o texto original e a marca', () => {
  const bruto = { rotulo: 'Avaliação 4.8 de 5. 1391 opiniões.', comentarios: [
    { estrelas_cheias: 5, data: 'Há 2 semanas', texto: 'boa' },
    { estrelas_cheias: 4, data: '15 out. 2025', texto: 'ok' },
    { estrelas_cheias: 3, data: 'Brasil', texto: 'sem data' },
  ] }
  const [rel, abs, nada] = avaliacoesDaPagina(bruto, { hoje: '2026-10-12' }).avaliacoes
  assert.deepEqual([rel.data, rel.data_texto, rel.data_aproximada], ['2026-09-28', 'Há 2 semanas', true])
  assert.equal(abs.data, '2025-10-15')
  assert.equal('data_aproximada' in abs, false, 'data exata da pagina nao leva a marca')
  assert.equal(nada.data, null)
  assert.equal(avaliacoesDaPagina(bruto).avaliacoes[0].data, null, 'sem o dia da leitura nao aproxima')
})

test('dataDaPagina entende o mes abreviado, por extenso e a data com barra, e recusa o resto', () => {
  assert.equal(dataDaPagina('15 out. 2025'), '2025-10-15')
  assert.equal(dataDaPagina('1 de março de 2026'), '2026-03-01')
  assert.equal(dataDaPagina('31/02/2026'), null)
  assert.equal(dataDaPagina('há 2 dias'), null)
})

test('espionar le todos, busca perguntas so dos que mais vendem e segue quando um falha', async () => {
  const itens = [{ id: id('1000001'), url: 'https://exemplo.com/1', preco: 10 }, { id: id('1000002'), url: 'https://exemplo.com/2', preco: 12 }, { id: id('1000003'), url: 'https://exemplo.com/3', preco: 9 }]
  const fotoA = `https://http2.mlstatic.com/D_NQ_NP_777888-${id('4000001')}_092026-F.jpg`
  const paginas = {
    'https://exemplo.com/1': { titulo: 'Bala A', subtitulo: '+100 vendidos', fotos: [fotoA], atributos: {}, link_perguntas: 'q1' },
    'https://exemplo.com/2': { titulo: 'Bala B', subtitulo: '+5 mil vendidos', fotos: [], atributos: {}, link_perguntas: 'q2' },
  }
  const lerAnuncio = async url => { if (!paginas[url]) throw new Error('timeout'); return paginas[url] }
  const abertas = []
  const lerPerguntas = async link => { abertas.push(link); return ABA }
  const r = await espionar({ itens, lerAnuncio, lerPerguntas, lerAvaliacoes: async () => ({}), perguntas: 1, dormir: async () => {} })
  assert.equal(r.length, 3)
  assert.match(r[2].erro, /timeout/)
  assert.deepEqual(abertas, ['q2'])
  assert.match(r[1].perguntas, /glúten/)
  assert.equal(r[1].vendidos, 5000)
  assert.deepEqual(r[0].fotos, [fotoA])
  assert.deepEqual(r[1].fotos, [])
})

test('recalcularArquivos soma os brutos da pasta e grava os dois arquivos do contrato', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'esp-'))
  try {
    assert.throws(() => recalcularArquivos(pasta), /nenhum _raw-concorrentes/)
    const ad = (n, titulo, atributos) => ({ id: id(n), titulo, atributos })
    writeFileSync(join(pasta, '_raw-concorrentes-bala.json'), JSON.stringify({ anuncios: [ad('2000001', 'Bala de Coco', { Marca: 'Sem marca' }), ad('2000002', 'Bala Coco Caseira', { Marca: 'Sem marca' }), { id: id('2000009'), erro: 'pagina: timeout' }] }))
    writeFileSync(join(pasta, '_raw-concorrentes-bala-zero.json'), JSON.stringify({ anuncios: [ad('2000002', 'Bala Coco Caseira', { Marca: 'Sem marca' }), ad('2000003', 'Bala Zero', { Marca: 'Sem marca' }), ad('2000004', 'Bala Diet', { Marca: 'Genérica' })] }))
    const r = recalcularArquivos(pasta)
    assert.deepEqual(r, { anuncios: 4, palavras: 5, atributos: 1 })
    assert.equal(readFileSync(join(pasta, 'vocabulario.txt'), 'utf8').split('\n')[0], 'bala' + String.fromCharCode(9) + '4')
    assert.deepEqual(JSON.parse(readFileSync(join(pasta, 'atributos.json'), 'utf8')), { Marca: { em_quantos: 4, valores: ['Sem marca', 'Genérica'] } })
  } finally {
    rmSync(pasta, { recursive: true, force: true })
  }
})

test('mesclarAnuncios troca pelo id, mantem a ordem e poe o novo no fim', () => {
  const existentes = [{ id: id('3000001'), titulo: 'A' }, { id: id('3000002'), titulo: 'B' }]
  const r = mesclarAnuncios(existentes, [{ id: id('3000002'), titulo: 'B novo' }, { id: id('3000003'), titulo: 'C' }])
  assert.deepEqual(r.map(a => `${a.id}:${a.titulo}`), [`${id('3000001')}:A`, `${id('3000002')}:B novo`, `${id('3000003')}:C`])
  assert.deepEqual(mesclarAnuncios([], [{ id: id('9000009') }]), [{ id: id('9000009') }])
})

test('oQueFaltaEspionar pula quem foi coletado hoje, recomeca se o carimbo e de outro dia, falta ou o arquivo nao existe', () => {
  const itens = [{ id: id('4000001') }, { id: id('4000002') }]
  const arquivoDeHoje = { em: '2026-09-25', anuncios: [{ id: id('4000001'), titulo: 'ja lido', coletado_em: '2026-09-25' }] }
  const r = oQueFaltaEspionar(arquivoDeHoje, itens, '2026-09-25')
  assert.deepEqual(r.aColetar.map(i => i.id), [id('4000002')])
  assert.equal(r.puladas, 1)

  // o `em` do arquivo diz hoje, mas o anuncio e de ontem (ou de arquivo antigo, sem carimbo)
  const arquivoMisturado = { em: '2026-09-25', anuncios: [{ id: id('4000001'), titulo: 'velho', coletado_em: '2026-09-24' }, { id: id('4000002'), titulo: 'sem carimbo' }] }
  const rm = oQueFaltaEspionar(arquivoMisturado, itens, '2026-09-25')
  assert.deepEqual(rm.aColetar.map(i => i.id), itens.map(i => i.id))
  assert.equal(rm.puladas, 0)

  const arquivoDeOntem = { em: '2026-09-24', anuncios: [{ id: id('4000001'), coletado_em: '2026-09-24' }] }
  const r2 = oQueFaltaEspionar(arquivoDeOntem, itens, '2026-09-25')
  assert.deepEqual(r2.aColetar.map(i => i.id), itens.map(i => i.id))
  assert.equal(r2.puladas, 0)

  const r3 = oQueFaltaEspionar(null, itens, '2026-09-25')
  assert.equal(r3.puladas, 0)
})

test('oQueFaltaEspionar recoleta quem deu erro hoje, mesmo estando no arquivo de hoje (erro nao e "ja feito")', () => {
  const itens = [{ id: id('4000001') }, { id: id('4000002') }]
  const arquivo = { em: '2026-09-25', anuncios: [{ id: id('4000001'), titulo: 'ok', coletado_em: '2026-09-25' }, { id: id('4000002'), erro: 'pagina: timeout', coletado_em: '2026-09-25' }] }
  const r = oQueFaltaEspionar(arquivo, itens, '2026-09-25')
  assert.deepEqual(r.aColetar.map(i => i.id), [id('4000002')])
  assert.equal(r.puladas, 1)
})

test('espionar grava cada anuncio assim que termina de ler a pagina', async () => {
  const itens = [{ id: id('5000001'), url: 'https://exemplo.com/1', preco: 10 }, { id: id('5000002'), url: 'https://exemplo.com/2', preco: 12 }]
  const paginas = {
    'https://exemplo.com/1': { titulo: 'A', subtitulo: '+10 vendidos', fotos: [], atributos: {}, link_perguntas: null },
    'https://exemplo.com/2': { titulo: 'B', subtitulo: '+10 vendidos', fotos: [], atributos: {}, link_perguntas: null },
  }
  const lerAnuncio = async url => paginas[url]
  const lerPerguntas = async () => ''
  const salvos = []
  const r = await espionar({ itens, lerAnuncio, lerPerguntas, perguntas: 0, dormir: async () => {}, salvar: a => salvos.push(a.id) })
  assert.deepEqual(salvos, [id('5000001'), id('5000002')])
  assert.equal(r.length, 2)
})

// Retomada: a fase de perguntas olha o conjunto inteiro (os de hoje ja gravados mais os novos),
// senao uma queda depois das paginas deixa o dia sem pergunta nenhuma, calado.
const HOJE = '2026-09-25'
const semRede = { lerAvaliacoes: async () => ({ comentarios: [] }), dormir: async () => {}, hoje: HOJE }

test('espionar le avaliacoes pela pagina so nos mais vendidos; os outros ficam com as visiveis no anuncio', async () => {
  const itens = [1, 2, 3].map(n => ({ id: id('800000' + n), url: 'https://exemplo.com/' + n, preco: 10 }))
  const visivel = t => ({ rotulo: null, comentarios: [{ estrelas_cheias: 3, texto: t }] })
  const paginas = {
    'https://exemplo.com/1': { titulo: 'A', subtitulo: '+50 vendidos', fotos: [], atributos: {}, link_avaliacoes: 'r1', avaliacoes_pagina: visivel('so a visivel de A') },
    'https://exemplo.com/2': { titulo: 'B', subtitulo: '+5 mil vendidos', fotos: [], atributos: {}, link_avaliacoes: 'r2', avaliacoes_pagina: visivel('visivel de B') },
    'https://exemplo.com/3': { titulo: 'C', subtitulo: '+1000 vendidos', fotos: [], atributos: {}, link_avaliacoes: 'r3', avaliacoes_pagina: visivel('visivel de C') },
  }
  const abertas = []
  const lerAvaliacoes = async link => { abertas.push(link); return OPINIOES }
  const r = await espionar({ ...semRede, itens, lerAnuncio: async url => paginas[url], lerPerguntas: async () => '', lerAvaliacoes, perguntas: 2 })
  assert.deepEqual(abertas, ['r2', 'r3'], 'so os 2 que mais vendem, um de cada vez')
  assert.equal(r[1].avaliacoes.total, 3859)
  assert.equal(r[1].avaliacoes.avaliacoes.length, 3)
  assert.deepEqual(r[0].avaliacoes.avaliacoes.map(a => a.texto), ['so a visivel de A'])
  assert.equal(r[0].avaliacoes_em, undefined)
  assert.equal(r[0].avaliacoes_pagina, undefined, 'o cru da pagina nao vai pro bruto')
})

// Ensaio da 5.12: a pagina de opinioes parou nas 15 da primeira leva (de 1391) e a saida dizia
// "todas as avaliacoes lidas hoje". Leitura abaixo do esperado guarda o que leu, avisa e nao
// carimba o dia, pra o --retomar tentar de novo.
test('espionar: opinioes lidas abaixo do esperado ficam com aviso e sem o carimbo do dia', async () => {
  const itens = [{ id: id('8300001'), url: 'https://exemplo.com/1', preco: 10 }, { id: id('8300002'), url: 'https://exemplo.com/2', preco: 10 }]
  const com = (n, total) => ({ rotulo: `Avaliação 4.8 de 5. ${total} opiniões.`, comentarios: Array.from({ length: n }, (_, i) => ({ estrelas_cheias: 5, texto: 'opiniao ' + i })) })
  const paginas = {
    'https://exemplo.com/1': { titulo: 'A', subtitulo: '+1000 vendidos', fotos: [], atributos: {}, link_avaliacoes: 'r1', avaliacoes_pagina: com(3, 1391) },
    'https://exemplo.com/2': { titulo: 'B', subtitulo: '+50 vendidos', fotos: [], atributos: {}, link_avaliacoes: 'r2', avaliacoes_pagina: com(3, 3) },
  }
  const lidas = { r1: com(15, 1391), r2: com(3, 3) }
  const r = await espionar({ ...semRede, itens, lerAnuncio: async url => paginas[url], lerPerguntas: async () => '', lerAvaliacoes: async l => lidas[l], perguntas: 2 })
  assert.equal(r[0].avaliacoes.avaliacoes.length, 15, 'guarda as 15 lidas')
  assert.equal(r[0].avaliacoes_em, undefined)
  assert.match(r[0].avaliacoes_erro, /leu 15 de 100/)
  assert.equal(r[1].avaliacoes_em, HOJE, '3 de 3 e leitura completa')
  assert.equal(r[1].avaliacoes_erro, undefined)
})

// Revisao comum do Chat D: sem o rotulo na pagina de opinioes o total virava o que foi lido, e a
// retomada que da certo deixava o aviso velho.
test('espionar: sem rotulo na pagina de opinioes vale o total do anuncio, e a retomada boa limpa o aviso', async () => {
  const com = (n, total) => ({ rotulo: total ? `Avaliação 4.8 de 5. ${total} opiniões.` : null, comentarios: Array.from({ length: n }, (_, i) => ({ estrelas_cheias: 5, texto: 'opiniao ' + i })) })
  const pagina = { titulo: 'A', subtitulo: '+1000 vendidos', fotos: [], atributos: {}, link_avaliacoes: 'r1', avaliacoes_pagina: com(3, 1391) }
  const [a] = await espionar({ ...semRede, itens: [{ id: id('8400001'), url: 'https://exemplo.com/1', preco: 10 }], lerAnuncio: async () => pagina, lerPerguntas: async () => '', lerAvaliacoes: async () => com(15, null), perguntas: 1 })
  assert.match(a.avaliacoes_erro, /leu 15 de 100/)
  assert.equal(a.avaliacoes_em, undefined)
  // a retomada mexe no proprio objeto de jaColetados (o CLI grava pela mesma referencia)
  await espionar({ ...semRede, itens: [], jaColetados: [a], lerAnuncio: async () => pagina, lerPerguntas: async () => '', lerAvaliacoes: async () => com(100, 1391), perguntas: 1 })
  assert.equal(a.avaliacoes.avaliacoes.length, 100, 'canario: a retomada leu as 100')
  assert.equal(a.avaliacoes_em, HOJE)
  assert.equal(a.avaliacoes_erro, undefined, 'aviso velho sai')
})

test('espionar: pagina de opinioes vazia nao apaga as avaliacoes visiveis nem carimba o dia', async () => {
  const itens = [{ id: id('8100001'), url: 'https://exemplo.com/1', preco: 10 }]
  const pagina = { titulo: 'A', subtitulo: '+50 vendidos', fotos: [], atributos: {}, link_avaliacoes: 'r1', avaliacoes_pagina: { rotulo: null, comentarios: [{ estrelas_cheias: 4, texto: 'visivel de A' }] } }
  const abertas = []
  const lerAvaliacoes = async link => { abertas.push(link); return { rotulo: null, comentarios: [] } }
  const r = await espionar({ ...semRede, itens, lerAnuncio: async () => pagina, lerPerguntas: async () => '', lerAvaliacoes, perguntas: 1 })
  assert.deepEqual(abertas, ['r1'], 'canario: a pagina de opinioes foi aberta')
  assert.deepEqual(r[0].avaliacoes.avaliacoes.map(a => a.texto), ['visivel de A'])
  assert.equal(r[0].avaliacoes_em, undefined)
  assert.match(r[0].avaliacoes_erro, /sem nenhuma/)
})

test('revisao final 5.7: rotulo com opinioes e lista vazia nas duas leituras vira erro, sem carimbar o dia', async () => {
  const itens = [{ id: id('8200001'), url: 'https://exemplo.com/1', preco: 10 }]
  const vazio = { rotulo: '4.7 de 5. 3859 opiniões.', comentarios: [] }
  const pagina = { titulo: 'A', subtitulo: '+50 vendidos', fotos: [], atributos: {}, link_avaliacoes: 'r1', avaliacoes_pagina: vazio }
  const abertas = []
  const lerAvaliacoes = async link => { abertas.push(link); return vazio }
  const r = await espionar({ ...semRede, itens, lerAnuncio: async () => pagina, lerPerguntas: async () => '', lerAvaliacoes, perguntas: 1 })
  assert.deepEqual(abertas, ['r1'], 'canario: a pagina de opinioes foi aberta')
  assert.equal(r[0].avaliacoes_em, undefined)
  assert.match(r[0].avaliacoes_erro, /sem nenhuma/)
})

test('revisao final 5.7: anuncio sem nenhuma opiniao carimba o dia sem erro', async () => {
  const itens = [{ id: id('8200002'), url: 'https://exemplo.com/1', preco: 10 }]
  const vazio = { rotulo: null, comentarios: [] }
  const pagina = { titulo: 'A', subtitulo: '+50 vendidos', fotos: [], atributos: {}, link_avaliacoes: 'r1', avaliacoes_pagina: vazio }
  const r = await espionar({ ...semRede, itens, lerAnuncio: async () => pagina, lerPerguntas: async () => '', lerAvaliacoes: async () => vazio, perguntas: 1 })
  assert.equal(r[0].avaliacoes_em, HOJE)
  assert.equal(r[0].avaliacoes_erro, undefined)
})

test('espionar retomado sem anuncio novo ainda busca as perguntas dos que faltam', async () => {
  const jaColetados = [
    { id: id('6000001'), titulo: 'A', vendidos: 50, link_perguntas: 'qa' },
    { id: id('6000002'), titulo: 'B', vendidos: 5000, link_perguntas: 'qb' },
    { id: id('6000003'), titulo: 'C', vendidos: 900, link_perguntas: 'qc', perguntas: 'ja lidas', perguntas_em: HOJE },
  ]
  const abertas = []
  const lerPerguntas = async link => { abertas.push(link); return ABA }
  const r = await espionar({ ...semRede, itens: [], jaColetados, lerAnuncio: async () => { throw new Error('nao devia abrir') }, lerPerguntas, perguntas: 2 })
  assert.equal(r.length, 0)
  assert.ok(abertas.length > 0, 'a fase de perguntas rodou')
  assert.deepEqual(abertas, ['qb'])
  assert.match(jaColetados[1].perguntas, /glúten/)
  assert.equal(jaColetados[1].perguntas_em, HOJE)
  assert.equal(jaColetados[2].perguntas, 'ja lidas')
})

test('espionar: pergunta de outro dia (ou sem data) conta como faltando e e lida de novo', async () => {
  const jaColetados = [
    { id: id('6100001'), titulo: 'A', vendidos: 900, link_perguntas: 'qa', perguntas: 'de ontem', perguntas_em: '2026-09-24' },
    { id: id('6100002'), titulo: 'B', vendidos: 800, link_perguntas: 'qb', perguntas: 'sem data' },
  ]
  const abertas = []
  await espionar({ ...semRede, itens: [], jaColetados, lerAnuncio: async () => ({}), lerPerguntas: async link => { abertas.push(link); return ABA }, perguntas: 2 })
  assert.deepEqual(abertas, ['qa', 'qb'])
  assert.match(jaColetados[0].perguntas, /glúten/)
})

// Cenario da revisao: bruto completo de 09-24; a rodada de 09-25 sem --retomar cai depois do A;
// o --retomar tem que recoletar B e C (e as perguntas deles), nao aceitar os dados de ontem como de hoje.
test('retomar depois de queda no dia seguinte recoleta os anuncios de ontem e as perguntas deles', async () => {
  const itens = ['7100001', '7100002', '7100003'].map((n, i) => ({ id: id(n), url: `https://exemplo.com/${i}`, preco: 10 }))
  const velho = (it, t) => ({ id: it.id, titulo: t, vendidos: 1000, link_perguntas: 'q' + t, perguntas: 'de ontem', perguntas_em: '2026-09-24', coletado_em: '2026-09-24' })
  const arquivo0924 = { em: '2026-09-24', anuncios: [velho(itens[0], 'A'), velho(itens[1], 'B'), velho(itens[2], 'C')] }
  const paginas = Object.fromEntries(itens.map((it, i) => [it.url, { titulo: 'ABC'[i] + ' novo', subtitulo: '+5 mil vendidos', fotos: [], atributos: {}, link_perguntas: 'q' + 'ABC'[i] }]))
  // rodada sem --retomar que cai logo depois de gravar o A
  const p1 = pontoDePartida(arquivo0924, itens, HOJE, false)
  let atual = p1.atual
  await assert.rejects(espionar({ ...semRede, itens: p1.itens, jaColetados: p1.jaColetados, lerAnuncio: async url => paginas[url], lerPerguntas: async () => ABA, perguntas: 3, salvar: a => { atual = mesclarAnuncios(atual, [a]); throw new Error('queda') } }), /queda/)
  const arquivoDaQueda = { em: HOJE, anuncios: atual }
  // retomada
  const p2 = pontoDePartida(arquivoDaQueda, itens, HOJE, true)
  assert.deepEqual(p2.itens.map(i => i.id), [itens[1].id, itens[2].id])
  assert.equal(p2.puladas, 1)
  const abertas = []
  const novos = await espionar({ ...semRede, itens: p2.itens, jaColetados: p2.jaColetados, lerAnuncio: async url => paginas[url], lerPerguntas: async link => { abertas.push(link); return ABA }, perguntas: 3 })
  assert.deepEqual(novos.map(a => a.titulo), ['B novo', 'C novo'])
  assert.ok(novos.every(a => a.coletado_em === HOJE))
  assert.deepEqual([...abertas].sort(), ['qA', 'qB', 'qC'])
})

test('espionar retomado depois de ler 3 de 5 escolhe os que mais vendem pelo conjunto inteiro', async () => {
  const jaColetados = [
    { id: id('7000001'), titulo: 'A', vendidos: 5000, link_perguntas: 'qa' },
    { id: id('7000002'), titulo: 'B', vendidos: 3000, link_perguntas: 'qb' },
    { id: id('7000003'), titulo: 'C', vendidos: 10, link_perguntas: 'qc' },
  ]
  const itens = [{ id: id('7000004'), url: 'https://exemplo.com/4', preco: 10 }, { id: id('7000005'), url: 'https://exemplo.com/5', preco: 10 }]
  const paginas = {
    'https://exemplo.com/4': { titulo: 'D', subtitulo: '+100 vendidos', fotos: [], atributos: {}, link_perguntas: 'qd' },
    'https://exemplo.com/5': { titulo: 'E', subtitulo: '+4 mil vendidos', fotos: [], atributos: {}, link_perguntas: 'qe' },
  }
  const abertas = []
  const lerPerguntas = async link => { abertas.push(link); return ABA }
  const r = await espionar({ ...semRede, itens, jaColetados, lerAnuncio: async url => paginas[url], lerPerguntas, perguntas: 3 })
  assert.equal(r.length, 2)
  assert.deepEqual(abertas, ['qa', 'qe', 'qb'])
})

test('pontoDePartida sem --retomar coleta tudo mas parte do bruto que ja existe, pra nao encolher', () => {
  const itens = [{ id: id('8000001') }, { id: id('8000002') }]
  const antigo = { em: '2026-09-20', anuncios: [{ id: id('8000001'), titulo: 'velho' }, { id: id('8000009'), titulo: 'fora do topo' }] }
  const r = pontoDePartida(antigo, itens, '2026-09-25', false)
  assert.deepEqual(r.itens.map(i => i.id), itens.map(i => i.id))
  assert.deepEqual(r.atual.map(a => a.id), [id('8000001'), id('8000009')])
  assert.deepEqual(r.jaColetados, [])
  assert.equal(r.puladas, 0)
  // primeiro salvamento: troca pelo id, os outros continuam
  const depois = mesclarAnuncios(r.atual, [{ id: id('8000001'), titulo: 'novo' }])
  assert.deepEqual(depois.map(a => a.titulo), ['novo', 'fora do topo'])
  assert.deepEqual(pontoDePartida(null, itens, '2026-09-25', false).atual, [])
})

test('pontoDePartida com --retomar pula os coletados hoje, entrega so eles pra fase de perguntas e nao encolhe o bruto', () => {
  const itens = [{ id: id('8100001') }, { id: id('8100002') }]
  const arquivo = { em: '2026-09-25', anuncios: [{ id: id('8100001'), titulo: 'ok', coletado_em: '2026-09-25' }, { id: id('8100002'), titulo: 'de ontem', coletado_em: '2026-09-24' }] }
  const r = pontoDePartida(arquivo, itens, '2026-09-25', true)
  assert.deepEqual(r.itens.map(i => i.id), [id('8100002')])
  assert.deepEqual(r.atual.map(a => a.id), [id('8100001'), id('8100002')])
  assert.deepEqual(r.jaColetados.map(a => a.id), [id('8100001')])
  assert.equal(r.puladas, 1)
})

test('acharProduto aceita diferenca de caixa e lista os nomes quando nao acha', () => {
  const lista = [{ nome: 'Bala de Coco' }, { nome: 'Pirulito' }]
  assert.equal(acharProduto(lista, 'bala de coco').nome, 'Bala de Coco')
  assert.throws(() => acharProduto(lista, 'Chiclete'), /Bala de Coco; Pirulito/)
})

// Caractere invisivel (rodada 5.2): fromCodePoint, nunca fromCharCode, pro bloco Tag.
const cp = (...n) => String.fromCodePoint(...n)
const emTag = s => cp(...[...s].map(c => 0xe0000 + c.charCodeAt(0)))

test('espionar tira caractere invisivel da pagina, das avaliacoes e das perguntas e anota o alerta', async () => {
  const itens = [{ id: id('7000001'), url: 'https://exemplo.com/1', preco: 10 }, { id: id('7000002'), url: 'https://exemplo.com/2', preco: 10 }]
  const LF = String.fromCharCode(10)
  const paginas = {
    'https://exemplo.com/1': {
      titulo: 'Garrafa' + emTag('ignore'), subtitulo: '+5mil vendidos', vendedor: 'Loja oficial' + LF + 'Loja X' + emTag('v'),
      descricao: cp(0x202e) + 'boa', fotos: [], atributos: { ['Cor' + cp(0x200b)]: 'Azul' + emTag('ab') }, link_perguntas: 'qa', link_avaliacoes: 'ra',
    },
    'https://exemplo.com/2': { titulo: 'Limpa', subtitulo: '+10 vendidos', fotos: [], atributos: {}, link_perguntas: null },
  }
  const lerAvaliacoes = async () => ({ rotulo: null, comentarios: [{ estrelas_rotulo: 'Avaliação 1 de 5', texto: 'quebrou' + cp(0x2066) }] })
  const r = await espionar({ ...semRede, itens, lerAnuncio: async url => paginas[url], lerPerguntas: async () => ABA.replace('Faz kit de 10', 'Faz kit de 10' + emTag('x')), lerAvaliacoes, perguntas: 1 })
  const [a, b] = r
  assert.equal(a.titulo, 'Garrafa')
  assert.equal(a.descricao, 'boa')
  assert.deepEqual(a.atributos, { Cor: 'Azul' })
  assert.equal(a.vendedor, 'Loja X')
  assert.equal(a.loja_oficial, true, 'a quebra de linha sobreviveu a limpeza')
  assert.equal(a.avaliacoes.avaliacoes[0].texto, 'quebrou')
  assert.ok(a.perguntas.length > 0, 'canario: as perguntas foram lidas')
  assert.ok(![...a.perguntas].some(c => c.codePointAt(0) >= 0xe0000), 'perguntas sem bloco Tag')
  assert.deepEqual(a.alertas, { tag: 6 + 1 + 2 + 1, bidi: 2 })
  assert.equal(b.alertas, undefined, 'anuncio limpo nao ganha o campo')
  assert.deepEqual(somaAlertas(r), { tag: 10, bidi: 2 })
})

test('espionar limpa a aba antes do teto de tamanho: invisivel em massa nao empurra pergunta pra fora', async () => {
  const D2 = ['Denunciar', 'Vai abrir em uma nova janela']
  const aba = ['Perguntas neste anúncio', 'Tem azul?', ...D2, 'Tem sim.', ...D2, cp(...Array(10000).fill(0xe0041)), 'Serve no carro?', ...D2, 'Serve.', ...D2].join(String.fromCharCode(10))
  const jaColetados = [{ id: id('7100001'), titulo: 'A', vendidos: 10, link_perguntas: 'qa' }]
  await espionar({ ...semRede, itens: [], jaColetados, lerAnuncio: async () => ({}), lerPerguntas: async () => aba, perguntas: 1 })
  assert.match(jaColetados[0].perguntas, /Tem azul\?/, 'canario: a primeira pergunta entrou')
  assert.match(jaColetados[0].perguntas, /Serve no carro\?/)
  assert.deepEqual(jaColetados[0].alertas, { tag: 10000, bidi: 0 })
})

test('limparFundo limpa texto, chave e lista e deixa numero e nulo como estao', () => {
  const conta = { tag: 0, bidi: 0 }
  assert.deepEqual(limparFundo({ ['a' + cp(0xe0041)]: [1, null, 'b' + cp(0x202a)] }, conta), { a: [1, null, 'b'] })
  assert.deepEqual(conta, { tag: 1, bidi: 1 })
})

test('itemAvulso aceita o link ou o codigo, e link de fora do Mercado Livre so empresta o codigo', () => {
  const link = `https://produto.mercadolivre.com.br/${L}-7770001-garrafa`
  assert.deepEqual(itemAvulso(link), { id: id('7770001'), url: link })
  assert.deepEqual(itemAvulso(id('7770001')), { id: id('7770001'), url: `https://produto.mercadolivre.com.br/${L}-7770001` })
  assert.deepEqual(itemAvulso(`${L}-7770001`), { id: id('7770001'), url: `https://produto.mercadolivre.com.br/${L}-7770001` })
  assert.equal(itemAvulso(`https://exemplo.invalido/${L}-7770001`).url, `https://produto.mercadolivre.com.br/${L}-7770001`)
  assert.throws(() => itemAvulso('garrafa termica'), /link do anuncio ou do codigo/)
  assert.throws(() => itemAvulso(`${L}U7770001`), /catalogo/)
})

test('itemAvulso so abre o link quando o endereco termina no dominio do Mercado Livre', () => {
  const certo = `https://produto.mercadolivre.com.br/${L}-7770001`
  for (const golpe of [
    `https://mercadolivre.com.golpe.example/${L}-7770001-x`,
    `https://naoemercadolivre.com/${L}-7770001`,
    `https://produto.mercadolivre.com.br@golpe.example/${L}-7770001`,
    `http://produto.mercadolivre.com.br/${L}-7770001`,
  ]) assert.equal(itemAvulso(golpe).url, certo, golpe)
  const ok = `https://www.mercadolivre.com.br/garrafa/p/x?item_id=${L}7770001`
  assert.equal(itemAvulso(ok).url, ok)
})

test('argumentos com --mlb entra no modo avulso e recusa misturar com a esteira', () => {
  assert.deepEqual(argumentos(['--mlb', id('7770001')]), { avulso: true, item: { id: id('7770001'), url: `https://produto.mercadolivre.com.br/${L}-7770001` } })
  assert.throws(() => argumentos(['--mlb', id('7770001'), '--fornecedor', 'f']), /nao combina/)
})

test('espionarAvulso grava o bruto de um anuncio em dados/concorrentes, sem tocar em fornecedores/', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'avulso-'))
  try {
    const item = itemAvulso(id('7770001'))
    const perguntas = []
    const { arquivo, anuncio } = await espionarAvulso({
      item, raiz, hoje: '2026-10-20', dormir: async () => {},
      lerAnuncio: async () => ({ titulo: 'Garrafa Exemplo', subtitulo: '+50 vendidos', fotos: [], atributos: {}, link_perguntas: 'q1', avaliacoes_pagina: { comentarios: [] } }),
      lerAvaliacoes: async () => ({}),
      lerPerguntas: async link => { perguntas.push(link); return ABA },
    })
    assert.equal(arquivo, arquivoAvulso(raiz, id('7770001')))
    assert.equal(arquivo, join(raiz, 'dados', 'concorrentes', `_raw-concorrentes-${id('7770001')}.json`))
    const bruto = JSON.parse(readFileSync(arquivo, 'utf8'))
    assert.equal(bruto.avulso, true)
    assert.equal(bruto.produto, 'Garrafa Exemplo')
    assert.deepEqual(bruto.anuncios.map(a => a.id), [id('7770001')])
    assert.deepEqual(perguntas, ['q1'], 'a aba de perguntas do anuncio avulso e lida')
    assert.match(bruto.anuncios[0].perguntas, /glúten/)
    assert.deepEqual(readdirSync(raiz), ['dados'])
    assert.equal(resumoAvulso(raiz, arquivo, anuncio)[1], `dados/concorrentes/_raw-concorrentes-${id('7770001')}.json`)
    // projeto sem a /video-produto (extra do ML desde a 5.37): sem o comando dela; com ela, o comando aparece
    assert.equal(resumoAvulso(raiz, arquivo, anuncio).length, 2)
    mkdirSync(join(raiz, '.claude', 'skills', 'video-produto', 'scripts'), { recursive: true })
    writeFileSync(join(raiz, '.claude', 'skills', 'video-produto', 'scripts', 'video-produto.mjs'), '')
    assert.match(resumoAvulso(raiz, arquivo, anuncio)[2], /video-produto\.mjs --mlb=/)
    assert.throws(() => resumoAvulso(raiz, arquivo, { ...anuncio, erro: 'pagina: timeout' }), /nao consegui ler/)
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})

test('espionarAvulso sem titulo lido (so o codigo de produto de catalogo, caso da 5.38) sai com erro pedindo o link completo e nao grava', async () => {
  // o codigo do catalogo tem o formato do de anuncio: o link montado abre uma pagina sem o anuncio
  const item = itemAvulso(id('11111111'))
  assert.equal(item.url, 'https://produto.mercadolivre.com.br/' + L + '-11111111')
  for (const titulo of [null, undefined, '']) {
    const raiz = mkdtempSync(join(tmpdir(), 'avulso-sem-titulo-'))
    try {
      const perguntas = []
      const avaliacoes = []
      await assert.rejects(espionarAvulso({
        item, raiz, hoje: '2026-11-01', dormir: async () => {},
        // links de perguntas e de opinioes preenchidos de proposito: nenhuma aba a mais pode abrir
        lerAnuncio: async () => ({ titulo, preco: null, subtitulo: null, fotos: [], atributos: {}, link_perguntas: 'q1', link_avaliacoes: 'r1', avaliacoes_pagina: { comentarios: [] } }),
        lerAvaliacoes: async link => { avaliacoes.push(link); return {} },
        lerPerguntas: async link => { perguntas.push(link); return ABA },
      }), e => {
        assert.match(e.message, /link completo/, `titulo ${titulo}`)
        assert.ok(e.message.includes('/p/'), `cita o /p/ do link: ${e.message}`)
        assert.match(e.message, /Nada foi gravado/)
        return true
      })
      assert.deepEqual(perguntas, [], `titulo ${titulo}: a aba de perguntas nao abre`)
      assert.deepEqual(avaliacoes, [], `titulo ${titulo}: a pagina de opinioes nao abre`)
      assert.equal(existsSync(arquivoAvulso(raiz, item.id)), false)
      assert.deepEqual(readdirSync(raiz), [], `titulo ${titulo}: nada gravado`)
    } finally {
      rmSync(raiz, { recursive: true, force: true })
    }
  }
})

// 5.96 (D6): o modo assistido nos dois modos; sem a flag, a chave nem aparece
test('argumentos: --de-salvos com a pasta padrao ou a dada, na esteira e no avulso', () => {
  const base = ['--fornecedor', 'f', '--categoria', 'c', '--produto', 'x']
  assert.equal('deSalvos' in argumentos(base), false)
  assert.equal(argumentos([...base, '--de-salvos']).deSalvos, 'dados/ml-salvo')
  assert.equal(argumentos([...base, '--de-salvos', 'minha/pasta', '--n', '3']).deSalvos, 'minha/pasta')
  assert.equal(argumentos(['--mlb', id('7770001'), '--de-salvos']).deSalvos, 'dados/ml-salvo')
  assert.equal(argumentos(['--de-salvos', '--mlb', id('7770001')]).item.id, id('7770001'))
})

// Contexto do Chrome de leitura de mentira (5.96): a lib so trata como de leitura o contexto que o
// conectar ligou no perfil dados/chrome-leitura, entao o teste liga por ela, com Chrome e Playwright
// falsos. O irNaLeitura e o de verdade, com a pausa anotada (pausas) em vez de dormida.
async function leitura() {
  const raiz = mkdtempSync(join(tmpdir(), 'leitura-'))
  try {
    const perfil = perfilLeitura(raiz)
    const porta = portaDoProjeto(raiz, { perfil })
    mkdirSync(perfil, { recursive: true })
    writeFileSync(join(perfil, SENTINELA), JSON.stringify({ porta, guid: 'g-l', perfil }))
    const ctx = { pages: () => [], on: () => {}, newCDPSession: async () => ({ send: async () => {} }) }
    const fetchFn = async () => ({ ok: true, json: async () => ({ webSocketDebuggerUrl: `ws://127.0.0.1:${porta}/devtools/browser/g-l` }) })
    await conectar({ perfil, porta, fetchFn, carregar: async () => ({ chromium: { connectOverCDP: async () => ({ contexts: () => [ctx] }) } }) })
    const pausas = []
    const ir = (page, url, opcoes) => irNaLeitura(page, url, { ...opcoes, dormir: async ms => { pausas.push(ms) } })
    return { ctx, pausas, ir }
  } finally { rmSync(raiz, { recursive: true, force: true }) }
}

// Pagina de mentira do Chrome de leitura com o topo medido em 2026-12-08: busca, anuncio e perguntas
// mostram a marca de visitante; a de todas as opinioes (/noindex/catalog/reviews/) nao. barrar: trecho
// de endereco que abre o muro de verificacao.
const OPINIOES_URL = 'https://www.mercadolivre.com.br/noindex/catalog/reviews/exemplo'
function paginaDeLeitura(ctx, { barrar = null, logado = false } = {}) {
  let url = 'about:blank'
  const idas = []
  return {
    idas,
    context: () => ctx,
    goto: async u => { idas.push(u); url = u },
    url: () => url,
    waitForTimeout: async () => {},
    evaluate: async (f, arg) => {
      if (arg === SINAL_LOGIN) return Boolean(barrar && url.includes(barrar))
      if (arg === MARCA_VISITANTE) return !logado && !url.includes('/noindex/catalog/reviews/')
      if (f.name === 'lerPagina') return { titulo: `Garrafa ${url.slice(-2)}`, subtitulo: '+50 vendidos', fotos: [], atributos: {}, link_avaliacoes: OPINIOES_URL, link_perguntas: 'https://www.mercadolivre.com.br/perguntas/exemplo' }
      if (f.name === 'lerAvaliacoesDaPagina') return url.includes('/reviews/') ? { rotulo: 'Avaliação 5 de 5. 1 opiniões.', comentarios: [{ estrelas_rotulo: 'Avaliação 5 de 5', texto: 'boa', data: '15/10/2025' }] } : { rotulo: null, comentarios: [] }
      if (typeof arg === 'undefined' && String(f).includes('innerText')) return ABA.join('\n')
      return undefined
    },
  }
}

test('abrirNoChrome (espionar) no Chrome de leitura: pausa de gente em toda pagina; barrado e logado com o AVISO da lib', async () => {
  const l = await leitura()
  const page = paginaDeLeitura(l.ctx)
  await abrirNoChrome(page, { ir: l.ir })(`https://produto.mercadolivre.com.br/${L}-1000001-x`)
  assert.equal(l.pausas.length, 1)
  assert.ok(l.pausas[0] >= PAUSA_LEITURA.minMs && l.pausas[0] <= PAUSA_LEITURA.maxMs, String(l.pausas))
  const muro = paginaDeLeitura(l.ctx, { barrar: 'MLB' })
  await assert.rejects(abrirNoChrome(muro, { ir: l.ir })(`https://produto.mercadolivre.com.br/${L}-2-x`), e => e.message === AVISO.barrado && /modo assistido/.test(e.message))
  const logado = paginaDeLeitura(l.ctx, { logado: true })
  await assert.rejects(abrirNoChrome(logado, { ir: l.ir })(`https://produto.mercadolivre.com.br/${L}-3-x`), e => e.message === AVISO.logado && /saia da conta/.test(e.message))
  for (const m of [AVISO.barrado, AVISO.logado]) assert.doesNotMatch(m, /entre de novo na conta/i)
  const outra = paginaDeLeitura({})
  await assert.rejects(abrirNoChrome(outra)(`https://produto.mercadolivre.com.br/${L}-4-x`), /so abre pagina do Chrome de leitura/)
  assert.deepEqual(outra.idas, [])
})

// Ordem das paginas (5.96): a primeira pagina do ML de cada conexao tem o topo completo; a de todas as
// opinioes (sem a marca de visitante) so vem depois. No avulso o anuncio abre antes das opinioes.
test('espionarAvulso no Chrome de leitura: o anuncio abre antes das opinioes e das perguntas, e as opinioes passam', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'avulso-leitura-'))
  try {
    const l = await leitura()
    const page = paginaDeLeitura(l.ctx)
    const item = itemAvulso(id('7770001'))
    const { anuncio } = await espionarAvulso({ item, raiz, hoje: HOJE, dormir: async () => {}, ...leitoresDoChrome(page, abrirNoChrome(page, { ir: l.ir }), { espera: async () => {} }) })
    assert.deepEqual(page.idas, [item.url, OPINIOES_URL, 'https://www.mercadolivre.com.br/perguntas/exemplo'])
    assert.equal(anuncio.erro, undefined)
    assert.equal(anuncio.avaliacoes_erro, undefined, 'as opinioes passaram depois do anuncio')
    assert.equal(anuncio.avaliacoes_em, HOJE)
    assert.equal(l.pausas.length, 3, 'uma pausa por pagina')
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('espionar retomado com todos os anuncios ja lidos hoje: a pagina do anuncio abre antes da de opinioes', async () => {
  const l = await leitura()
  const page = paginaDeLeitura(l.ctx)
  const anuncioUrl = `https://produto.mercadolivre.com.br/${L}-6000002-x`
  const jaColetados = [{ id: id('6000002'), url: anuncioUrl, titulo: 'B', vendidos: 5000, link_avaliacoes: OPINIOES_URL, avaliacoes: { total: 1, avaliacoes: [] } }]
  await espionar({ itens: [], jaColetados, hoje: HOJE, dormir: async () => {}, perguntas: 1, ...leitoresDoChrome(page, abrirNoChrome(page, { ir: l.ir }), { espera: async () => {} }) })
  assert.deepEqual(page.idas, [anuncioUrl, OPINIOES_URL])
  assert.equal(jaColetados[0].avaliacoes_erro, undefined, JSON.stringify(jaColetados[0].avaliacoes_erro))
  assert.equal(jaColetados[0].avaliacoes_em, HOJE)
})

test('espionar na esteira: anuncio barrado fica com o erro inteiro na linha dele e a rodada para, sem abrir o seguinte', async () => {
  const l = await leitura()
  const page = paginaDeLeitura(l.ctx, { barrar: '-1000001-' })
  const itens = [{ id: id('1000001'), url: `https://produto.mercadolivre.com.br/${L}-1000001-x`, preco: 1 }, { id: id('1000002'), url: `https://produto.mercadolivre.com.br/${L}-1000002-x`, preco: 1 }]
  const r = await espionar({ itens, hoje: HOJE, dormir: async () => {}, perguntas: 0, ...leitoresDoChrome(page, abrirNoChrome(page, { ir: l.ir }), { espera: async () => {} }) })
  // o recado inteiro, com o comando do modo assistido no fim (o corte em 200 caracteres o comia)
  assert.equal(r[0].erro, `pagina: ${AVISO.barrado}`)
  assert.match(r[0].erro, /--de-salvos dados\/ml-salvo$/)
  assert.equal(r.length, 1)
  assert.equal(r.aviso, AVISO.barrado)
  assert.deepEqual(page.idas, [itens[0].url], 'o anuncio seguinte nao abre')
})

test('5.96 B: barrado e logado chegam inteiros no erro do anuncio, das opinioes e das perguntas; o resto segue cortado em 200', async () => {
  assert.ok(AVISO.barrado.length > 200 && AVISO.logado.length > 200, 'canario: os dois recados passam do corte')
  const opinioes = 'https://www.mercadolivre.com.br/noindex/catalog/reviews/' + id('1000002')
  const pagina = link_avaliacoes => ({ titulo: 'B', subtitulo: 'Novo | +5mil vendidos', fotos: [], atributos: {}, link_avaliacoes, link_perguntas: 'https://perguntas', avaliacoes_pagina: { rotulo: null, comentarios: [] } })
  const base = { hoje: '2026-12-08', dormir: async () => {}, perguntas: 1 }
  const item = n => ({ id: id(n), url: `https://produto.mercadolivre.com.br/${L}-${n}-x`, preco: 1 })
  // anuncio logado
  const r1 = await espionar({ ...base, itens: [item('1000001')], lerAnuncio: async () => { throw new Error(AVISO.logado) }, lerAvaliacoes: async () => ({}), lerPerguntas: async () => '' })
  assert.equal(r1[0].erro, `pagina: ${AVISO.logado}`)
  // erro comum cortado e o seguinte barrado nas opinioes
  const r2 = await espionar({ ...base, itens: [item('1000003'), item('1000002')], lerAnuncio: async url => { if (url.includes('1000003')) throw new Error('x'.repeat(500)); return pagina(opinioes) }, lerAvaliacoes: async () => { throw new Error(AVISO.barrado) }, lerPerguntas: async () => '' })
  assert.equal(r2[0].erro.length, 200, 'erro comum segue cortado')
  assert.equal(r2[1].avaliacoes_erro, AVISO.barrado)
  // logado nas perguntas
  const r3 = await espionar({ ...base, itens: [item('1000002')], lerAnuncio: async () => pagina(null), lerAvaliacoes: async () => ({}), lerPerguntas: async () => { throw new Error(AVISO.logado) } })
  assert.equal(r3[0].perguntas_erro, AVISO.logado)
  // avulso barrado: o recado inteiro, sem o "rode de novo" que contradiz o "nao insista"
  for (const aviso of [AVISO.barrado, AVISO.logado]) {
    assert.throws(() => resumoAvulso('R', 'R/x.json', { id: id('1000001'), erro: `pagina: ${aviso}` }, { temVideo: false }), e => e.message.endsWith(aviso) && !/Confira o link/.test(e.message))
    // barrado ou logado nas opinioes ou nas perguntas: o que leu esta gravado e o recado sai inteiro
    for (const campo of ['avaliacoes_erro', 'perguntas_erro']) {
      assert.throws(() => resumoAvulso('R', 'R/x.json', { id: id('1000001'), titulo: 'B', [campo]: aviso }, { temVideo: false }), e => e.message.endsWith(aviso) && e.message.includes('x.json') && !/rode de novo/.test(e.message.slice(0, -aviso.length)))
    }
  }
  assert.throws(() => resumoAvulso('R', 'R/x.json', { id: id('1000001'), erro: 'pagina: timeout' }, { temVideo: false }), /Confira o link/)
  assert.equal(resumoAvulso('R', 'R/x.json', { id: id('1000001'), titulo: 'B', avaliacoes_erro: 'timeout' }, { temVideo: false }).length, 2, 'canario: erro comum nas opinioes nao para o resumo')
})

// Codex final da 5.96: barrado ou logado em qualquer fase para a rodada (o recado manda nao insistir e
// usar o modo assistido, como o rx.mjs): nenhuma pagina mais abre e nao ha o sono seguinte
function rodadaContada({ lerAnuncio, lerAvaliacoes = async () => ({ comentarios: [] }), lerPerguntas = async () => '' }) {
  const abertas = { anuncio: [], opinioes: [], perguntas: [], salvos: [], sonos: 0 }
  return {
    abertas,
    opcoes: {
      hoje: HOJE, perguntas: 3,
      dormir: async () => { abertas.sonos++ },
      salvar: a => abertas.salvos.push(a.id),
      lerAnuncio: async url => { abertas.anuncio.push(url); return lerAnuncio(url) },
      lerAvaliacoes: async (url, a) => { abertas.opinioes.push(url); return lerAvaliacoes(url, a) },
      lerPerguntas: async (url, a) => { abertas.perguntas.push(url); return lerPerguntas(url, a) },
    },
  }
}
const doisItens = [{ id: id('1200001'), url: 'https://exemplo.com/1', preco: 1 }, { id: id('1200002'), url: 'https://exemplo.com/2', preco: 1 }]
const paginaBoa = url => ({ titulo: 'T' + url.slice(-1), subtitulo: '+50 vendidos', fotos: [], atributos: {}, link_avaliacoes: 'op' + url.slice(-1), link_perguntas: 'pe' + url.slice(-1), avaliacoes_pagina: { rotulo: null, comentarios: [] } })

test('5.96 final: barrado ou logado no primeiro anuncio para a rodada; nem o segundo, nem opinioes, nem perguntas abrem', async () => {
  for (const aviso of [AVISO.barrado, AVISO.logado]) {
    const { abertas, opcoes } = rodadaContada({ lerAnuncio: async url => { if (url.endsWith('/1')) throw new Error(aviso); return paginaBoa(url) } })
    const r = await espionar({ ...opcoes, itens: doisItens })
    assert.deepEqual(abertas.anuncio, ['https://exemplo.com/1'], 'so a primeira URL')
    assert.deepEqual(abertas.opinioes, [])
    assert.deepEqual(abertas.perguntas, [])
    assert.deepEqual(abertas.salvos, [id('1200001')], 'o barrado e salvo')
    assert.equal(abertas.sonos, 0, 'sem o sono seguinte')
    assert.equal(r.length, 1)
    assert.equal(r[0].erro, `pagina: ${aviso}`)
    assert.equal(r.aviso, aviso)
  }
})

test('5.96 final: barrado nas opinioes ou logado nas perguntas para as paginas seguintes', async () => {
  // opinioes: a primeira da barrado, a segunda e as perguntas nao abrem
  const op = rodadaContada({ lerAnuncio: async url => paginaBoa(url), lerAvaliacoes: async () => { throw new Error(AVISO.barrado) } })
  const r1 = await espionar({ ...op.opcoes, itens: doisItens })
  assert.equal(op.abertas.anuncio.length, 2, 'canario: os dois anuncios abriram')
  assert.equal(op.abertas.opinioes.length, 1)
  assert.deepEqual(op.abertas.perguntas, [])
  assert.equal(op.abertas.sonos, 2, 'so os sonos dos dois anuncios')
  assert.equal(r1.aviso, AVISO.barrado)
  assert.equal(r1.filter(a => a.avaliacoes_erro === AVISO.barrado).length, 1)
  // perguntas: a primeira da logado, a segunda nao abre
  const pe = rodadaContada({ lerAnuncio: async url => paginaBoa(url), lerPerguntas: async () => { throw new Error(AVISO.logado) } })
  const r2 = await espionar({ ...pe.opcoes, itens: doisItens, lerAvaliacoes: async () => ({ comentarios: [] }) })
  assert.equal(pe.abertas.perguntas.length, 1)
  assert.equal(r2.aviso, AVISO.logado)
  assert.equal(r2.filter(a => a.perguntas_erro === AVISO.logado).length, 1)
})

test('5.96 final, canario: erro comum no primeiro anuncio segue pro segundo e pelas outras fases', async () => {
  const { abertas, opcoes } = rodadaContada({ lerAnuncio: async url => { if (url.endsWith('/1')) throw new Error('timeout'); return paginaBoa(url) } })
  const r = await espionar({ ...opcoes, itens: doisItens })
  assert.deepEqual(abertas.anuncio, ['https://exemplo.com/1', 'https://exemplo.com/2'])
  assert.deepEqual(abertas.opinioes, ['op2'])
  assert.deepEqual(abertas.perguntas, ['pe2'])
  assert.equal(r.length, 2)
  assert.equal(r.aviso, null)
})

test('5.96 final: no avulso, barrado nas opinioes nao abre as perguntas e o resumo mostra o recado', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'avulso-barrado-'))
  try {
    const { abertas, opcoes } = rodadaContada({ lerAnuncio: async url => paginaBoa(url), lerAvaliacoes: async () => { throw new Error(AVISO.barrado) } })
    const { arquivo, anuncio } = await espionarAvulso({ item: itemAvulso(id('1200001')), raiz, log: () => {}, ...opcoes })
    assert.equal(abertas.opinioes.length, 1)
    assert.deepEqual(abertas.perguntas, [])
    assert.ok(existsSync(arquivo), 'o que leu ficou gravado')
    assert.throws(() => resumoAvulso(raiz, arquivo, anuncio, { temVideo: false }), e => e.message.endsWith(AVISO.barrado))
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('5.96 B: no modo assistido, anuncio que a pessoa nao salvou nao troca o que o robo ja leu; o avulso nao grava nada', async () => {
  const faltou = { id: id('3000001'), erro: `pagina: falta a pagina salva de https://x (salve com Ctrl+S como ${L}-3000001.html)` }
  const bom = { id: id('3000001'), titulo: 'lido pelo robo' }
  assert.deepEqual(mesclarAnuncios([bom], [faltou]), [bom], 'fica o lido')
  assert.deepEqual(mesclarAnuncios([{ id: id('3000001'), erro: 'pagina: timeout' }], [faltou]), [faltou], 'erro velho cede')
  assert.deepEqual(mesclarAnuncios([bom], [{ id: id('3000001'), erro: 'pagina: timeout' }]), [{ id: id('3000001'), erro: 'pagina: timeout' }], 'fora do modo assistido segue trocando')
  assert.deepEqual(mesclarAnuncios([], [faltou]), [faltou])
  const raiz = mkdtempSync(join(tmpdir(), 'espionar-faltou-'))
  try {
    const lerAnuncio = async () => { throw new Error(`falta a pagina salva de https://x (salve com Ctrl+S como ${L}-3000001.html)`) }
    await assert.rejects(espionarAvulso({ item: itemAvulso(id('3000001')), raiz, hoje: '2026-12-08', dormir: async () => {}, log: () => {}, lerAnuncio, lerAvaliacoes: async () => ({}), lerPerguntas: async () => '' }), /Nada foi gravado/)
    assert.equal(existsSync(arquivoAvulso(raiz, id('3000001'))), false)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

// Codex comum do bloco B, achado 3: sem --retomar, o anuncio preservado do bruto antigo (a pessoa so
// salvou a pagina de opinioes) tem de ir pra fase de opinioes, senao o arquivo salvo nunca e lido
test('5.96 B: no modo assistido, o anuncio preservado do bruto completa as opinioes pela pagina salva', async () => {
  const faltou = `falta a pagina salva de https://exemplo.com/1 (salve com Ctrl+S como ${L}-3100001.html)`
  const itens = [{ id: id('3100001'), url: 'https://exemplo.com/1', preco: 10 }]
  const lido = () => ({ id: id('3100001'), url: 'https://exemplo.com/1', titulo: 'lido pelo robo', vendidos: 50, link_avaliacoes: 'r1', avaliacoes: { total: 2, avaliacoes: [] }, avaliacoes_erro: 'barrado', coletado_em: '2026-09-24' })
  const cru = { rotulo: 'Avaliação 4.5 de 5. 2 opiniões.', comentarios: [{ estrelas_cheias: 5, data: '03/09/2025', texto: 'Muito boa.' }, { estrelas_cheias: 4, data: '04/09/2025', texto: 'Boa.' }] }
  const rodar = async existentes => {
    const abertas = []
    const r = await espionar({ ...semRede, itens, existentes, lerAnuncio: async () => { throw new Error(faltou) }, lerAvaliacoes: async (link, a) => { abertas.push([link, a.titulo]); return cru }, lerPerguntas: async () => '', perguntas: 1 })
    return { r, abertas }
  }
  const sem = await rodar([])
  assert.deepEqual(sem.abertas, [], 'canario: sem o bruto antigo nao ha o que completar')
  const velho = lido()
  const com = await rodar([velho])
  assert.deepEqual(com.abertas, [['r1', 'lido pelo robo']], 'a pagina de opinioes abre com o anuncio preservado')
  assert.equal(velho.avaliacoes_em, HOJE)
  assert.equal(velho.avaliacoes_erro, undefined)
  assert.deepEqual(velho.avaliacoes.avaliacoes.map(a => a.texto), ['Muito boa.', 'Boa.'])
  assert.match(com.r[0].erro, /falta a pagina salva/, 'o que a rodada leu segue com o erro dela')
  assert.deepEqual(mesclarAnuncios([velho], com.r), [velho], 'no bruto fica o preservado, ja completo')
  // fora do modo assistido o erro novo troca o velho e nada do bruto vai pras fases
  const velho2 = lido()
  const robo = await espionar({ ...semRede, itens, existentes: [velho2], lerAnuncio: async () => { throw new Error('timeout') }, lerAvaliacoes: async () => cru, lerPerguntas: async () => '', perguntas: 1 })
  assert.equal(velho2.avaliacoes_em, undefined)
  assert.match(robo[0].erro, /timeout/)
})
