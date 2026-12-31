// Testes da montagem do anuncio. Funcoes puras: contrato e resposta da API entram prontos.
// Os atributos da categoria imitam o formato de GET /categories/<id>/attributes medido em 2026-09-30.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizar, precoDeLista, modalidadeDoML, embalagem, casarFicha, montarItem, contatoNoTexto } from './montar-item.mjs'

const ATRIBUTOS = [
  { id: 'BRAND', name: 'Marca', tags: { required: true, catalog_required: true } },
  { id: 'MODEL', name: 'Modelo', tags: { required: true, catalog_required: true } },
  { id: 'POWER_SUPPLY_TYPE', name: 'Tipo de alimentação', tags: { catalog_required: true }, values: [{ id: '1', name: 'Bateria' }, { id: '2', name: 'Corrente doméstica' }] },
  { id: 'COLOR', name: 'Cor', tags: {}, values: [{ id: '52049', name: 'Preto' }] },
  { id: 'GTIN', name: 'Código universal de produto', tags: { conditional_required: true } },
  { id: 'EMPTY_GTIN_REASON', name: 'Motivo de GTIN vazio', tags: { conditional_required: true }, values: [{ id: '17055158', name: 'O produto é um kit ou pack' }, { id: '17055160', name: 'O produto não tem código cadastrado' }] },
  { id: 'ITEM_CONDITION', name: 'Condição do item', tags: { read_only: true } },
]
const CATEGORIA = { id: 'MLB1', nome: 'Moedores', max_title_length: 60, max_pictures_per_item: 3 }
const copy = {
  titulo: 'Moedor Eletrico Acme Inox 200w',
  descricao: 'Texto da descricao',
  ficha: { Marca: 'Acme', Modelo: 'M-1', 'Tipo de alimentacao': 'Corrente domestica', Cor: 'Preto', Voltagem: '127V', Largura: '' },
  precos: { ml_classico: 84.9, ml_premium: 89.9 },
  gtin: null,
}
const decisao = { tipo: 'individual', preco: { tabela: 96.5, alvo_pos_desconto: 84.9 }, marca: 'Acme' }
const auditoria = { veredito: 'aprovado', modalidade_escolhida: 'classico' }
const imagens = { aprovado_pelo_usuario: true, imagens: [
  { n: 2, arquivo: 'anuncios/x/imagens/02-uso.jpg' },
  { n: 1, arquivo: 'anuncios/x/imagens/01-capa.jpg' },
  { n: 3, arquivo: 'anuncios/x/imagens/03-medidas.jpg' },
  { n: 4, arquivo: 'anuncios/x/imagens/04-extra.jpg' },
] }
const linha = { produto: 'Moedor', peso_g: '400', dimensoes_cm: '18.5x10.5x10', variacoes: '' }
const base = { copy, decisao, auditoria, imagens, linha, categoria: CATEGORIA, atributosDaCategoria: ATRIBUTOS, estoque: 5, garantiaDias: 90 }

test('normalizar tira acento, caixa e espaco sobrando', () => {
  assert.equal(normalizar('  Tipo de Alimentação '), 'tipo de alimentacao')
})

test('precoDeLista usa a tabela da decisao e calcula o desconto', () => {
  assert.deepEqual(precoDeLista({ decisao, copy, modalidade: 'classico' }), { preco: 96.5, desconto_pct: 12, aviso: null })
})

test('precoDeLista sem tabela cai no preco do copy e avisa', () => {
  const r = precoDeLista({ decisao: { tipo: 'individual' }, copy, modalidade: 'premium' })
  assert.equal(r.preco, 89.9)
  assert.equal(r.desconto_pct, null)
  assert.match(r.aviso, /sem preco de tabela/)
  assert.equal(precoDeLista({ decisao: {}, copy: { precos: {} }, modalidade: 'classico' }).preco, null)
})

test('precoDeLista premium usa o preco do copy e desconta da tabela', () => {
  const d = { preco: { tabela: 56.7, alvo_pos_desconto: 49.9 } }
  const c = { precos: { ml_classico: 49.9, ml_premium: 52.9 } }
  assert.deepEqual(precoDeLista({ decisao: d, copy: c, modalidade: 'premium' }), { preco: 56.7, desconto_pct: 7, aviso: null })
  assert.deepEqual(precoDeLista({ decisao: d, copy: c, modalidade: 'classico' }), { preco: 56.7, desconto_pct: 12, aviso: null })
})

test('precoDeLista com o preco da modalidade acima da tabela entra no preco da modalidade e avisa', () => {
  const r = precoDeLista({ decisao: { preco: { tabela: 50, alvo_pos_desconto: 45 } }, copy: { precos: { ml_premium: 52.9 } }, modalidade: 'premium' })
  assert.equal(r.preco, 52.9)
  assert.equal(r.desconto_pct, null)
  assert.match(r.aviso, /nao fica acima do preco da modalidade/)
})

test('marca real da decisao passa; Genérica so em produto sem marca', () => {
  assert.ok(!montarItem(base).pendencias.some(p => /Marca/.test(p)), 'marca real passa')
  const genericaComMarca = montarItem({ ...base, copy: { ...copy, ficha: { ...copy.ficha, Marca: 'Genérica' } } })
  assert.ok(genericaComMarca.pendencias.some(p => /Marca "Genérica" fora da regra/.test(p)), genericaComMarca.pendencias.join(' | '))
  const semMarcaNaDecisao = montarItem({ ...base, decisao: { ...decisao, marca: null } })
  assert.ok(semMarcaNaDecisao.pendencias.some(p => /Marca "Acme" fora da regra/.test(p)), semMarcaNaDecisao.pendencias.join(' | '))
  const generica = montarItem({ ...base, copy: { ...copy, ficha: { ...copy.ficha, Marca: 'Genérica' } }, decisao: { ...decisao, marca: null } })
  assert.ok(!generica.pendencias.some(p => /Marca/.test(p)), generica.pendencias.join(' | '))
  const semMarca = montarItem({ ...base, copy: { ...copy, ficha: { ...copy.ficha, Marca: 'Sem marca' } }, decisao: { ...decisao, marca: null } })
  assert.ok(semMarca.pendencias.some(p => /leva "Genérica"/.test(p)), 'Sem marca nao e o valor do Mercado Livre')
})

test('produto com marca e titulo sem ela vira pendencia', () => {
  const semNoTitulo = montarItem({ ...base, copy: { ...copy, titulo: 'Moedor Eletrico Inox 200w' } })
  assert.ok(semNoTitulo.pendencias.some(p => /titulo do copy.json nao tem a marca "Acme"/.test(p)), semNoTitulo.pendencias.join(' | '))
  assert.ok(!montarItem(base).pendencias.some(p => /titulo do copy.json/.test(p)), 'titulo com a marca passa')
})

test('modalidadeDoML traduz e recusa o que nao conhece', () => {
  assert.equal(modalidadeDoML('classico'), 'gold_special')
  assert.equal(modalidadeDoML('premium'), 'gold_pro')
  assert.equal(modalidadeDoML(undefined), null)
})

test('embalagem arredonda pra cima e sai em cm e g, e as flags mandam', () => {
  assert.deepEqual(embalagem({ linha }).atributos, [
    { id: 'SELLER_PACKAGE_LENGTH', value_name: '19 cm' },
    { id: 'SELLER_PACKAGE_WIDTH', value_name: '11 cm' },
    { id: 'SELLER_PACKAGE_HEIGHT', value_name: '10 cm' },
    { id: 'SELLER_PACKAGE_WEIGHT', value_name: '400 g' },
  ])
  const f = embalagem({ linha, embalagemFlag: '20x15x12', pesoFlag: '1200' })
  assert.equal(f.atributos[0].value_name, '20 cm')
  assert.equal(f.atributos[3].value_name, '1200 g')
  assert.equal(f.pendencia, null)
})

test('embalagem sem dado vira pendencia, com virgula decimal aceita', () => {
  assert.match(embalagem({ linha: null }).pendencia, /--embalagem/)
  assert.match(embalagem({ linha: { dimensoes_cm: '10x10', peso_g: '300' } }).pendencia, /--embalagem/)
  assert.equal(embalagem({ linha: { dimensoes_cm: '10,2x5x5', peso_g: '99,5' } }).atributos[0].value_name, '11 cm')
})

test('5.118: peso com ponto de milhar sao gramas inteiras, nunca 1,5, e o decimal continua', () => {
  const peso = p => embalagem({ linha, pesoFlag: p }).atributos[3]?.value_name
  assert.deepEqual(['1200', '99,5', '400.5'].map(peso), ['1200 g', '100 g', '401 g'], 'canario: inteiro e decimal seguem iguais')
  assert.deepEqual(['1.500', '1,500', '12.500'].map(peso), ['1500 g', '1500 g', '12500 g'])
  assert.equal(embalagem({ linha: { dimensoes_cm: '30x20x10', peso_g: '1.050' } }).atributos[3].value_name, '1050 g', 'o peso do catalogo tambem')
})

test('5.118: medida da embalagem com tres casas nao vira chute: pendencia com o que foi escrito', () => {
  assert.equal(embalagem({ linha, embalagemFlag: '18.5x10,25x10' }).pendencia, null, 'canario: medida com decimal passa')
  for (const medida of ['1.500x30x20', '3.175x5x5', '1,500x0,300x0,200']) {
    const r = embalagem({ linha, embalagemFlag: medida })
    assert.deepEqual(r.atributos, [], medida)
    assert.ok(r.pendencia.includes(`"${medida}"`), r.pendencia)
    assert.match(r.pendencia, /em cm, com no maximo 2 casas no decimal.*--embalagem/)
  }
})

test('casarFicha casa pelo nome sem acento, usa value_id quando o valor existe na lista', () => {
  const r = casarFicha(copy.ficha, ATRIBUTOS)
  assert.deepEqual(r.atributos, [
    { id: 'BRAND', value_name: 'Acme' },
    { id: 'MODEL', value_name: 'M-1' },
    { id: 'POWER_SUPPLY_TYPE', value_id: '2' },
    { id: 'COLOR', value_id: '52049' },
  ])
  assert.deepEqual(r.semCasa, ['Voltagem'])
  assert.deepEqual(r.faltando, [])
  assert.deepEqual(r.faltandoCatalogo, [])
})

test('casarFicha separa obrigatorio que trava de obrigatorio de catalogo que so avisa', () => {
  const r = casarFicha({ Marca: 'Acme' }, ATRIBUTOS)
  assert.deepEqual(r.faltando, ['Modelo'])
  assert.deepEqual(r.faltandoCatalogo, ['Tipo de alimentação'])
})

test('casarFicha ignora valor vazio e atributo so de leitura', () => {
  const r = casarFicha({ Marca: '  ', 'Condição do item': 'Novo' }, ATRIBUTOS)
  assert.ok(!r.atributos.some(a => a.id === 'ITEM_CONDITION'))
  assert.deepEqual(r.faltando, ['Marca', 'Modelo'])
})

test('montarItem monta o corpo inteiro na forma que a validacao aceitou', () => {
  const r = montarItem(base)
  assert.equal(r.planoB, null)
  assert.deepEqual(r.pendencias, [])
  assert.deepEqual(r.corpo, {
    family_name: 'Moedor Eletrico Acme Inox 200w',
    category_id: 'MLB1',
    price: 96.5,
    currency_id: 'BRL',
    available_quantity: 5,
    buying_mode: 'buy_it_now',
    condition: 'new',
    listing_type_id: 'gold_special',
    status: 'paused',
    shipping: { mode: 'me2' },
    sale_terms: [{ id: 'WARRANTY_TYPE', value_name: 'Garantia do vendedor' }, { id: 'WARRANTY_TIME', value_name: '90 dias' }],
    attributes: [
      { id: 'BRAND', value_name: 'Acme' },
      { id: 'MODEL', value_name: 'M-1' },
      { id: 'POWER_SUPPLY_TYPE', value_id: '2' },
      { id: 'COLOR', value_id: '52049' },
      { id: 'EMPTY_GTIN_REASON', value_id: '17055160' },
      { id: 'SELLER_PACKAGE_LENGTH', value_name: '19 cm' },
      { id: 'SELLER_PACKAGE_WIDTH', value_name: '11 cm' },
      { id: 'SELLER_PACKAGE_HEIGHT', value_name: '10 cm' },
      { id: 'SELLER_PACKAGE_WEIGHT', value_name: '400 g' },
    ],
  })
  assert.ok(!('title' in r.corpo), 'a API recusa title junto com family_name (medido)')
})

test('montarItem poe as imagens na ordem do mapa e corta no teto da categoria', () => {
  const r = montarItem(base)
  assert.deepEqual(r.imagens, ['anuncios/x/imagens/01-capa.jpg', 'anuncios/x/imagens/02-uso.jpg', 'anuncios/x/imagens/03-medidas.jpg'])
  assert.ok(r.avisos.some(a => /4 imagens/.test(a) && /3/.test(a)))
})

test('montarItem com GTIN manda o codigo, kit manda o motivo de kit', () => {
  assert.ok(montarItem({ ...base, copy: { ...copy, gtin: '7890000000000' } }).corpo.attributes.some(a => a.id === 'GTIN' && a.value_name === '7890000000000'))
  const kit = montarItem({ ...base, decisao: { ...decisao, tipo: 'kit' }, linha: null, embalagemFlag: '20x20x10', pesoFlag: '800' })
  assert.ok(kit.corpo.attributes.some(a => a.id === 'EMPTY_GTIN_REASON' && a.value_id === '17055158'))
})

test('montarItem junta as pendencias que travam, sem inventar valor', () => {
  const r = montarItem({ ...base, copy: { ...copy, titulo: 'X'.repeat(61), ficha: { Marca: 'Acme' } }, auditoria: { veredito: 'aprovado' }, linha: null, estoque: null, garantiaDias: null })
  const texto = r.pendencias.join(' | ')
  for (const trecho of [/titulo tem 61/, /Modelo/, /modalidade/, /--embalagem/, /--estoque/, /--garantia-dias/]) assert.match(texto, trecho)
})

test('montarItem manda pro plano B produto com variacao', () => {
  assert.match(montarItem({ ...base, linha: { ...linha, variacoes: 'cores' } }).planoB, /variacao/)
  assert.match(montarItem({ ...base, decisao: { ...decisao, variacoes: ['azul', 'rosa'] } }).planoB, /variacao/)
})

test('montarItem avisa campo de catalogo faltando e campo da ficha sem casa', () => {
  const r = montarItem({ ...base, copy: { ...copy, ficha: { Marca: 'Acme', Modelo: 'M-1', Voltagem: '127V' } } })
  assert.deepEqual(r.pendencias, [])
  assert.ok(r.avisos.some(a => /Tipo de alimentação/.test(a)))
  assert.ok(r.avisos.some(a => /Voltagem/.test(a)))
})

test('montarItem recusa estoque que nao e inteiro positivo', () => {
  for (const estoque of [0, -1, 2.5]) assert.ok(montarItem({ ...base, estoque }).pendencias.some(p => /--estoque/.test(p)), String(estoque))
})

test('montarItem avisa valor da ficha fora da lista fechada, com as opcoes, e manda como texto', () => {
  const r = montarItem({ ...base, copy: { ...copy, ficha: { ...copy.ficha, 'Tipo de alimentação': 'Elétrico (tomada)' } } })
  const aviso = r.avisos.find(a => /Elétrico \(tomada\)/.test(a))
  assert.ok(aviso, 'sem aviso de fora da lista')
  assert.match(aviso, /texto livre/)
  assert.match(aviso, /Bateria, Corrente doméstica/)
  assert.ok(r.corpo.attributes.some(a => a.id === 'POWER_SUPPLY_TYPE' && a.value_name === 'Elétrico (tomada)'))
  const f = casarFicha({ 'Tipo de alimentação': 'Solar' }, ATRIBUTOS)
  assert.deepEqual(f.foraDaLista, [{ nome: 'Tipo de alimentação', valor: 'Solar', opcoes: ['Bateria', 'Corrente doméstica'] }])
})

test('casarFicha nunca pega a embalagem pela ficha, nem cobra como faltando', () => {
  const comEmbalagem = [...ATRIBUTOS, { id: 'SELLER_PACKAGE_WEIGHT', name: 'Peso do pacote', tags: { required: true } }]
  const r = casarFicha({ Marca: 'Acme', 'Peso do pacote': '10 g' }, comEmbalagem)
  assert.ok(!r.atributos.some(a => a.id === 'SELLER_PACKAGE_WEIGHT'))
  assert.ok(!r.faltando.includes('Peso do pacote'))
  assert.ok(!montarItem({ ...base, atributosDaCategoria: comEmbalagem }).pendencias.some(p => /Peso do pacote/.test(p)))
})

test('montarItem trata descricao vazia como pendencia', () => {
  for (const descricao of ['', '   ', undefined]) assert.ok(montarItem({ ...base, copy: { ...copy, descricao } }).pendencias.some(p => /nao tem descricao/.test(p)), String(descricao))
})

// 5.101 (C2): contato no titulo e na descricao barra. Contato montado por codigo, pra nenhum
// telefone, e-mail ou endereco de site ficar escrito inteiro no kit.
const DDD = '11'
const CEL = ['98765', '4321']
const FIXO = ['3333', '4444']
const SEPS = [' ', '.', '-']
const EMAIL = ['vendas', '@', 'lojaexemplo', '.com', '.br'].join('')
const SITE = ['lojaexemplo', '.com', '.br'].join('')
const TELEFONES = [
  ...SEPS.map(s => `(${DDD}) ${CEL[0]}${s}${CEL[1]}`),
  ...SEPS.map(s => `${DDD}${s}${CEL[0]}${s}${CEL[1]}`),
  ...SEPS.map(s => `${CEL[0]}${s}${CEL[1]}`),
  `9 ${CEL[0].slice(1)}-${CEL[1]}`,
  FIXO.join('-'),
  `(${DDD}) ${FIXO.join('-')}`,
  `${DDD} ${FIXO.join(' ')}`,
  `+55 ${DDD} ${CEL.join('-')}`,
  DDD + CEL.join(''),
  ['0800', '123', '4567'].join(' '),
  `Fone: ${FIXO.join(' ')}`,
  `${DDD} ${CEL.join('')}`,
  `${DDD} ${FIXO.join('')}`,
  DDD + FIXO.join(''),
]
// [tipo na barrada, trecho]. O WhatsApp vem com numero que a regra do telefone sozinha nao pega
const CONTATOS = [
  ['telefone', `(${DDD}) ${CEL.join('-')}`],
  ['e-mail', EMAIL],
  ['link', 'https://' + SITE + '/produto'],
  ['link', 'www.' + SITE],
  ['link', SITE],
  ['link', ['lojaexemplo', '.com'].join('')],
  ['link', ['lojaexemplo', '.Com', '.Br'].join('')],
  ['link', ['LojaExemplo', '.cOM'].join('')],
  ['link', ['bit', '.ly', '/abc123'].join('')],
  ['WhatsApp com numero', 'WhatsApp ' + CEL.join('')],
  ['WhatsApp com numero', 'chama no zap ' + FIXO.join(' ')],
  ['arroba de rede social', 'siga @' + 'lojaexemplo'],
]
const noTitulo = trecho => montarItem({ ...base, copy: { ...copy, titulo: `Moedor Acme ${trecho}` } })
const naDescricao = trecho => montarItem({ ...base, copy: { ...copy, descricao: `Moedor bom de usar. ${trecho} agora.` } })
const barradas = (r, onde) => r.pendencias.filter(p => p.startsWith(onde) && /proibe contato/.test(p))

test('contato no titulo barra cada tipo: telefone, e-mail, link, WhatsApp com numero e arroba', () => {
  for (const [tipo, trecho] of CONTATOS) {
    const b = barradas(noTitulo(trecho), 'o titulo tem')
    assert.ok(b.some(p => p.startsWith(`o titulo tem ${tipo} (`)), `${tipo}: ${trecho} | ${b.join(' | ')}`)
  }
})

test('contato na descricao barra cada tipo: telefone, e-mail, link, WhatsApp com numero e arroba', () => {
  for (const [tipo, trecho] of CONTATOS) {
    const b = barradas(naDescricao(trecho), 'a descricao tem')
    assert.ok(b.some(p => p.startsWith(`a descricao tem ${tipo} (`)), `${tipo}: ${trecho} | ${b.join(' | ')}`)
  }
})

test('telefone barra com e sem DDD, com espaco, ponto ou traco, no titulo e na descricao', () => {
  assert.equal(TELEFONES.length, 20, 'canario: a lista montada tem os 20 formatos')
  for (const tel of TELEFONES) {
    assert.ok(barradas(noTitulo(tel), 'o titulo tem telefone').length === 1, `titulo: ${tel}`)
    assert.ok(barradas(naDescricao(tel), 'a descricao tem telefone').length === 1, `descricao: ${tel}`)
  }
})

// 5.101 (C2, comum): este teste dizia que CNPJ passa. O item 9 do ml-auditor passou a tirar documento do
// anuncio (Ajuda do ML), entao o CNPJ saiu daqui e foi pro teste do documento, que barra. O "cabo.Com garantia"
// saiu junto: dominio sem caixa barra o ponto sem espaco antes de "Com"
test('medida, voltagem, modelo com numero, CEP, EAN, ISBN e ano passam no titulo e na descricao', () => {
  assert.deepEqual(contatoNoTexto(FIXO.join('-')).map(c => c.nome), ['telefone'], 'canario: o telefone de controle barra')
  const passam = [
    'Medidas 10x20 cm e cabo de 1.5 m', '30 x 40 x 50 cm, 2,5 kg',
    'Bivolt 127V 220V e 110-220V', 'Capinha para iPhone 15 ref. 12345', 'Galaxy S23 Ultra 256GB',
    'Sai de SP, CEP 01310-100', 'Modelo 2024', 'Serve nos modelos 2019-2023',
    'Bateria 3000-4000 mAh e motor 2500-3000 rpm', 'Codigo de barras 7891234567890',
    'Suporte para telefone e celular, bom pra chamada de WhatsApp', 'Fone Bluetooth 5.3 com 40 horas',
    'Atendimento das 08:00 as 18:00', 'Livro ISBN 8535902775', 'ISBN-10: 8535902775', 'Modelo 12 34567',
    'Pacote com 12 unidades de 500 g', 'Codigo 7891234567',
  ]
  for (const texto of passam) {
    assert.deepEqual(contatoNoTexto(texto), [], texto)
    const t = noTitulo(texto)
    assert.equal(t.resumo?.titulo, `Moedor Acme ${texto}`, `a montagem rodou com o titulo: ${texto}`)
    assert.deepEqual(barradas(t, 'o titulo tem'), [], texto)
    const d = naDescricao(texto)
    assert.ok(d.descricao.includes(texto), `a montagem rodou com a descricao: ${texto}`)
    assert.deepEqual(barradas(d, 'a descricao tem'), [], texto)
  }
})

test('documento (CNPJ e CPF formatados) barra no titulo e na descricao', () => {
  const docs = [['12', '.345', '.678', '/0001', '-90'].join(''), ['123', '.456', '.789', '-01'].join('')]
  assert.equal(docs.length, 2, 'canario: CNPJ e CPF montados')
  for (const doc of docs) {
    assert.ok(barradas(noTitulo(`CNPJ ${doc}`), 'o titulo tem documento (CNPJ ou CPF)').length === 1, `titulo: ${doc}`)
    assert.ok(barradas(naDescricao(`Nota com ${doc}`), 'a descricao tem documento (CNPJ ou CPF)').length === 1, `descricao: ${doc}`)
  }
})

// 5.101 (C2, decisao do coordenador): CNPJ do fabricante na regularizacao de produto regulado passa. Os dois
// blocos seguem o formato dos dois anuncios regulados reais da operacao de origem (suplemento e doce), com nome
// e CNPJ ficticios montados aqui; o texto real foi conferido a parte e fica fora do kit
const CNPJ_FAB = ['15', '.000', '.111', '/0001', '-22'].join('')
const CNPJ_DOCE = ['34', '.000', '.222', '/0001', '-33'].join('')
const CNPJ_LOJA = ['12', '.345', '.678', '/0001', '-90'].join('')
const CPF = ['123', '.456', '.789', '-01'].join('')
const REGULADO_SUPLEMENTO = [
  'Capsula com vitamina, modo de uso no rotulo.', '',
  'PROCEDÊNCIA E REGULARIZAÇÃO', '',
  'Alimento notificado na Anvisa sob o nº 25351.000000/2025-00.',
  `Fabricado por Fabrica Exemplo Ltda, CNPJ ${CNPJ_FAB}. Indústria Brasileira.`,
  'Distribuído por Distribuidora Exemplo Ltda.',
].join('\n')
const REGULADO_DOCE = [
  'Suspiro colorido, pacote de 50 g.', '',
  'REGULARIZAÇÃO SANITÁRIA', '',
  'Regularização sanitária: alimento dispensado de registro e de notificação na ANVISA, categoria de balas e confeitos. ' +
    'Regularizado por comunicação de início de fabricação à vigilância sanitária local, sob responsabilidade do fabricante ' +
    `DOCES EXEMPLO LTDA, CNPJ ${CNPJ_DOCE}, São Paulo, SP. Ingredientes conforme o rótulo.`,
].join('\n')
// so o titulo do bloco cita a regularizacao: a linha do CNPJ nao tem palavra nenhuma da lista
const REGULADO_TITULO = ['Moedor bom de usar.', '', 'REGULARIZAÇÃO', '', `Responsável: Empresa Exemplo Ltda, CNPJ ${CNPJ_FAB}.`].join('\n')

test('CNPJ do fabricante na regularizacao passa (formato dos dois anuncios regulados reais)', () => {
  assert.deepEqual(contatoNoTexto(`Loja Exemplo, CNPJ ${CNPJ_LOJA}`).map(c => c.nome), ['documento (CNPJ ou CPF)'], 'canario: CNPJ solto barra')
  for (const descricao of [REGULADO_SUPLEMENTO, REGULADO_DOCE, REGULADO_TITULO]) {
    assert.deepEqual(contatoNoTexto(descricao), [], descricao)
    const r = montarItem({ ...base, copy: { ...copy, descricao } })
    assert.equal(r.descricao, descricao, 'a montagem rodou com a descricao')
    assert.deepEqual(barradas(r, 'a descricao tem'), [], descricao)
  }
})

test('CNPJ fora da regularizacao barra, mesmo com o bloco no texto, e CPF barra sempre', () => {
  const comLoja = `${REGULADO_SUPLEMENTO}\n\nCompre da Loja Exemplo, CNPJ ${CNPJ_LOJA}.`
  const b = barradas(montarItem({ ...base, copy: { ...copy, descricao: comLoja } }), 'a descricao tem documento')
  assert.equal(b.length, 1, 'CNPJ da loja em outro paragrafo')
  assert.ok(b[0].includes(`("${CNPJ_LOJA}")`), b[0])
  assert.ok(barradas(naDescricao(`Loja Exemplo, CNPJ ${CNPJ_LOJA}`), 'a descricao tem documento').length === 1, 'CNPJ solto')
  const comCpf = REGULADO_SUPLEMENTO.replace(`CNPJ ${CNPJ_FAB}`, `CPF ${CPF}`)
  assert.notEqual(comCpf, REGULADO_SUPLEMENTO, 'canario: a troca pelo CPF aconteceu')
  assert.ok(barradas(montarItem({ ...base, copy: { ...copy, descricao: comCpf } }), 'a descricao tem documento').length === 1, 'CPF na linha do fabricante')
})

// Endereco ficticio, montado aqui: logradouro, nome e virgula ou "nº" antes do numero
const ENDERECOS = ['Rua das Flores, 123', 'Av. Paulista, 1000', 'Avenida Brasil nº 50', 'RUA XV DE NOVEMBRO, 200', 'Travessa Sao Jose, 12', 'Alameda Santos n. 8', 'Av. das Nacoes, nº 3.003']

test('endereco com logradouro e numero barra no titulo e na descricao', () => {
  assert.equal(ENDERECOS.length, 7, 'canario: a lista montada tem os 7 enderecos')
  for (const e of ENDERECOS) {
    assert.ok(barradas(noTitulo(e), 'o titulo tem endereco').length === 1, `titulo: ${e}`)
    assert.ok(barradas(naDescricao(e), 'a descricao tem endereco').length === 1, `descricao: ${e}`)
  }
})

test('logradouro sem endereco passa: corrida de rua, estrada, praca e rua sem virgula antes do numero', () => {
  assert.deepEqual(contatoNoTexto(ENDERECOS[0]).map(c => c.nome), ['endereco'], 'canario: o endereco de controle barra')
  const passam = ['Ideal pra rua e trilha, 3 cores', 'Tenis Masculino Corrida De Rua Leve 42', 'Bicicleta Estrada Aro 29',
    'Kit Praca Infantil 3 Pecas', 'Boneca Rua Sesamo 30 cm', 'Rua sem saida', 'Pra corrida de rua, 3 vezes por semana', 'Avenida']
  for (const texto of passam) {
    assert.deepEqual(contatoNoTexto(texto), [], texto)
    const t = noTitulo(texto)
    assert.equal(t.resumo?.titulo, `Moedor Acme ${texto}`, `a montagem rodou com o titulo: ${texto}`)
    assert.deepEqual(barradas(t, 'o titulo tem'), [], texto)
    const d = naDescricao(texto)
    assert.ok(d.descricao.includes(texto), `a montagem rodou com a descricao: ${texto}`)
    assert.deepEqual(barradas(d, 'a descricao tem'), [], texto)
  }
})

test('a barrada de contato diz o trecho, o porque e o que fazer', () => {
  const r = montarItem({ ...base, copy: { ...copy, descricao: `Duvidas: ${EMAIL}` } })
  const b = barradas(r, 'a descricao tem e-mail')
  assert.equal(b.length, 1, r.pendencias.join(' | '))
  assert.ok(b[0].includes(`("${EMAIL}")`), b[0])
  assert.match(b[0], /o Mercado Livre proibe contato no anuncio e pausa o anuncio que tiver/)
  assert.match(b[0], /Tire do copy\.json, rode o ml-auditor de novo e monte outra vez/)
})

// 5.118: a casa manda escrever [PREENCHER] quando falta o dado, e o anuncio ia pra API com a marca no meio
const buracos = troca => montarItem({ ...base, copy: { ...copy, ...troca } }).pendencias.filter(p => /por preencher/.test(p))

test('5.118: lugar por preencher no titulo, na descricao, na ficha, no SKU ou no GTIN vira pendencia, com o campo e o trecho', () => {
  assert.deepEqual(buracos({}), [], 'canario: o anuncio completo passa')
  const ficha = troca => ({ ficha: { ...copy.ficha, ...troca } })
  const casos = [
    [{ titulo: 'Moedor Acme [PREENCHER]' }, 'o titulo', '[PREENCHER]'],
    [{ descricao: 'Moedor bom de usar. Garantia de [PREENCHER: prazo].' }, 'a descricao', '[PREENCHER: prazo]'],
    [{ descricao: 'Moedor bom de usar. Peso: XX g.' }, 'a descricao', 'XX g'],
    [ficha({ Modelo: '[preencher]' }), 'a ficha, em "Modelo",', '[preencher]'],
    [ficha({ SKU: '{{SKU}}' }), 'a ficha, em "SKU",', '{{SKU}}'],
    [{ gtin: '[A CONFIRMAR]' }, 'o GTIN', '[A CONFIRMAR]'],
  ]
  for (const [troca, campo, trecho] of casos) {
    const b = buracos(troca)
    assert.equal(b.length, 1, `${campo}: ${b.join(' | ')}`)
    assert.ok(b[0].startsWith(`${campo} tem lugar por preencher ("${trecho}")`), b[0])
    assert.match(b[0], /Pergunte a pessoa, troque no copy\.json, rode o ml-auditor de novo e monte outra vez/)
  }
  // um campo com dois buracos e uma linha so; dois campos, duas linhas
  assert.deepEqual(buracos({ descricao: 'Prazo [PREENCHER], garantia [a confirmar], peso [PREENCHER].', gtin: '[PREENCHER]' }).map(p => p.split(':')[0]),
    ['a descricao tem lugar por preencher ("[PREENCHER]", "[a confirmar]")', 'o GTIN tem lugar por preencher ("[PREENCHER]")'])
})

test('5.118: colchete comum, tamanho de roupa e instrucao ao comprador passam', () => {
  assert.equal(buracos({ titulo: 'Moedor Acme [PREENCHER]' }).length, 1, 'canario: a marca de controle barra')
  const troca = { titulo: 'Camiseta Acme Tamanho XX', descricao: 'Vem com [2 unidades]. [Confirmar a medida antes de comprar]. Tamanhos G GG XX.', ficha: { ...copy.ficha, Tamanho: 'XX' } }
  assert.deepEqual(buracos(troca), [])
})

test('5.108 D: palavra proibida no titulo vira pendencia; na descricao, nao', () => {
  assert.ok(noTitulo('Frete Grátis').pendencias.some(p => /titulo do copy.json tem "gratis"/.test(p)), noTitulo('Frete Grátis').pendencias.join(' | '))
  assert.ok(!naDescricao('Frete grátis').pendencias.some(p => /nao aceita no titulo/.test(p)))
  assert.ok(!montarItem(base).pendencias.some(p => /nao aceita no titulo/.test(p)), 'titulo limpo passa')
})
