// Monta o anuncio que vai pra API do Mercado Livre a partir dos contratos da esteira (copy, decisao,
// auditoria, imagens) e do que a API disse da categoria. Funcoes puras: nada de rede nem de disco.
// Formato conferido na conta real em 2026-09-30 com POST /items/validate: o titulo vai em
// family_name (title junto e recusado), e medidas e peso da embalagem sao obrigatorios, em
// numero inteiro, cm e g.
import { marcaDaFicha, marcaNoTitulo, palavraProibidaNoTitulo } from '../../../mercado-livre/scripts/lib/pipeline.mjs'
import { buracosDoAnuncio } from '../../../mercado-livre/scripts/lib/buracos.mjs'

const DIACRITICOS = new RegExp('[\\u0300-\\u036f]', 'g')

export function normalizar(texto) {
  return String(texto ?? '').normalize('NFD').replace(DIACRITICOS, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

// Preco de lista inflado (contrato 3: decisao.preco.tabela) pra dar margem ao desconto da Central
// de Promocoes. O alvo depois do desconto e o preco da modalidade no copy (copy.precos.ml_<modalidade>,
// o mesmo que o Bling usa), e so sem ele o alvo_pos_desconto da decisao. Sem tabela, o alvo entra
// cheio e sem espaco pra desconto.
export function precoDeLista({ decisao, copy, modalidade }) {
  const tabela = Number(decisao?.preco?.tabela)
  const doCopy = Number(copy?.precos?.[`ml_${modalidade}`])
  const alvo = doCopy > 0 ? doCopy : Number(decisao?.preco?.alvo_pos_desconto)
  if (tabela > 0 && alvo > 0 && tabela > alvo) return { preco: tabela, desconto_pct: Math.round((1 - alvo / tabela) * 100), aviso: null }
  if (tabela > 0 && alvo > 0) return { preco: alvo, desconto_pct: null, aviso: 'a tabela da decisao nao fica acima do preco da modalidade: entra no preco da modalidade, sem espaco pra desconto' }
  if (tabela > 0) return { preco: tabela, desconto_pct: null, aviso: null }
  return {
    preco: alvo > 0 ? alvo : null,
    desconto_pct: null,
    aviso: 'sem preco de tabela na decisao: o anuncio entra no preco do copy, sem espaco pra desconto na Central de Promocoes',
  }
}

const MODALIDADE = { classico: 'gold_special', premium: 'gold_pro' }
export const modalidadeDoML = m => MODALIDADE[m] || null

// 5.118: tres casas depois do ponto ou da virgula e milhar: "1.500" sao 1500 g, nunca 1,5. "18.5" e "99,5"
// seguem decimais
const numero = s => {
  const t = String(s ?? '').trim()
  return Number(/^[1-9]\d{0,2}(?:[.,]\d{3})+$/.test(t) ? t.replace(/[.,]/g, '') : t.replace(',', '.'))
}

// Medidas e peso da embalagem. Ordem do contrato 0: comprimento x largura x altura, em cm.
export function embalagem({ linha, embalagemFlag = null, pesoFlag = null }) {
  const escrito = String(embalagemFlag || linha?.dimensoes_cm || '')
  const medidas = escrito.split(/x/i).map(numero)
  const peso = numero(pesoFlag || linha?.peso_g)
  if (medidas.length !== 3 || medidas.some(n => !(n > 0)) || !(peso > 0)) {
    return { atributos: [], pendencia: 'faltam as medidas e o peso da embalagem: passe --embalagem CxLxA (em cm) e --peso-g N, ou preencha dimensoes_cm e peso_g no catalogo do fornecedor' }
  }
  // 1000 cm sao 10 metros: a medida veio com tres casas ("3.175") ou em outra unidade
  if (medidas.some(n => n >= 1000)) {
    return { atributos: [], pendencia: `a embalagem "${escrito}" tem medida de 10 metros ou mais: escreva comprimento x largura x altura em cm, com no maximo 2 casas no decimal (ex.: 30x18,5x10), no --embalagem ou no dimensoes_cm do catalogo do fornecedor` }
  }
  const [c, l, a] = medidas.map(Math.ceil)
  return {
    atributos: [
      { id: 'SELLER_PACKAGE_LENGTH', value_name: `${c} cm` },
      { id: 'SELLER_PACKAGE_WIDTH', value_name: `${l} cm` },
      { id: 'SELLER_PACKAGE_HEIGHT', value_name: `${a} cm` },
      { id: 'SELLER_PACKAGE_WEIGHT', value_name: `${Math.ceil(peso)} g` },
    ],
    pendencia: null,
  }
}

// Ficha do copy ({ "Nome na tela": "valor" }) contra os atributos da categoria. Casa pelo nome sem
// acento; valor que existe na lista fechada do atributo vai pelo id, o resto vai como texto.
// GTIN, o motivo de GTIN vazio e a embalagem (SELLER_PACKAGE_*) sao tratados no montarItem, nunca pela ficha.
// Valor fora da lista fechada vai como texto livre e sai em foraDaLista, pro montarItem avisar.
export function casarFicha(ficha, atributosDaCategoria) {
  const porNome = new Map()
  for (const a of atributosDaCategoria || []) {
    if (a.tags?.read_only || a.id === 'GTIN' || a.id === 'EMPTY_GTIN_REASON' || a.id.startsWith('SELLER_PACKAGE_')) continue
    porNome.set(normalizar(a.name), a)
  }
  const atributos = []
  const semCasa = []
  const foraDaLista = []
  const usados = new Set()
  for (const [nome, valor] of Object.entries(ficha || {})) {
    if (!String(valor ?? '').trim()) continue
    const a = porNome.get(normalizar(nome))
    if (!a) { semCasa.push(nome); continue }
    const naLista = (a.values || []).find(v => normalizar(v.name) === normalizar(valor))
    atributos.push(naLista ? { id: a.id, value_id: naLista.id } : { id: a.id, value_name: String(valor).trim() })
    if (!naLista && (a.values || []).length) foraDaLista.push({ nome: a.name, valor: String(valor).trim(), opcoes: a.values.slice(0, 8).map(v => v.name) })
    usados.add(a.id)
  }
  const falta = tag => [...porNome.values()].filter(a => a.tags?.[tag] && !usados.has(a.id)).map(a => a.name)
  const faltando = falta('required')
  const faltandoCatalogo = falta('catalog_required').filter(n => !faltando.includes(n))
  return { atributos, semCasa, foraDaLista, faltando, faltandoCatalogo }
}

function atributoDeGtin({ copy, decisao, atributosDaCategoria }) {
  if (copy?.gtin) return { id: 'GTIN', value_name: String(copy.gtin) }
  const motivo = (atributosDaCategoria || []).find(a => a.id === 'EMPTY_GTIN_REASON')
  if (!motivo) return null
  const procura = decisao?.tipo === 'kit' ? 'kit ou pack' : 'nao tem codigo'
  const valor = (motivo.values || []).find(v => normalizar(v.name).includes(procura))
  return valor ? { id: 'EMPTY_GTIN_REASON', value_id: valor.id } : null
}

// 5.101 (C2): dado de contato no titulo e na descricao. O Mercado Livre proibe telefone, e-mail,
// usuario de rede ou de mensagem, link e link encurtado em qualquer parte do anuncio, e o anuncio que
// tiver pode ser pausado (Ajuda, dados-de-contato-e-pessoais_1018, e Central de Vendedores, como-
// gerenciar-os-anuncios-com-eficiencia, conferido em 2026-12-15). Molde do gate do video-produto
// (lib/gate.mjs): lista de { nome, re } e a barrada diz o trecho. A lista de la fica la: a fala do
// video barra "telefone", "instagram" e ".com" soltos, e aqui "Suporte para telefone" e produto.
// Telefone so com cara de telefone: medida (10x20 cm, 1.5 m), voltagem (127V, 110-220V), modelo
// (iPhone 15, ref. 12345), CEP (01310-100), EAN de 13 digitos, ISBN e ano (2024) passam; dois anos com traco
// (2019-2023) e faixa com unidade logo depois (3000-4000 rpm) tambem.
const TELEFONE = new RegExp([
  /\(\s?\d{2}\s?\)\s?(?:9[\s.-]?)?\d{4}[\s.-]?\d{4}(?!\d)/.source, // (11) 98765-4321
  /\+\s?55[\s.-]?\(?\d{2}\)?[\s.-]?(?:9[\s.-]?)?\d{4}[\s.-]?\d{4}(?!\d)/.source, // +55 11 98765-4321
  /(?<![\d.,])\d{2}[\s.-](?:9[\s.-]?\d{4}|[2-8]\d{3})[\s.-]\d{4}(?!\d|[.,]\d)/.source, // 11 98765-4321, 11.3333.4444
  /(?<![\d.,])9[\s.]?\d{4}[\s.-]\d{4}(?!\d|[.,]\d)/.source, // 98765-4321, 98765 4321, 9 8765-4321
  /(?<![\d.,])[2-8]\d{3}-\d{4}(?!\d|[.,]\d)/.source, // 3333-4444 (fixo sem DDD, so com traco)
  /(?<![\d.,])[1-9]{2}9\d{8}(?!\d|[.,]\d)/.source, // 11987654321 (celular com DDD, colado)
  /(?<![\d.,])[1-9]{2}[\s.-](?:9\d{8}|[2-8]\d{7})(?!\d|[.,]\d)/.source, // 11 987654321, 11 33334444 (DDD separado, numero colado)
  /(?<![\d.,])[1-9]{2}[2-5]\d{7}(?!\d|[.,]\d)/.source, // 1133334444 (fixo com DDD, colado)
  /(?<!\d)0[358]00[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/.source, // 0800 123 4567
  /(?<![a-z])(?:tel|fone|telefone|celular)(?![a-z])\.?[\s:.-]*\(?\d[\d\s().-]{6,}\d/.source, // Fone: 3333 4444
].join('|'), 'gi')
const UNIDADE_DEPOIS = /^\s?(?:mah|rpm|lm|lumens?|w|watts?|v|volts?|ml|l|litros?|g|kg|mg|mm|cm|m|km|hz|khz|btu|psi|pcs|pecas|unidades|un)(?![a-z\d])/i
const DOIS_ANOS = /^(?:19|20)\d{2}[\s.-](?:19|20)\d{2}$/
// ISBN-10 de livro brasileiro (85...) tem a forma do fixo com DDD colado
const ISBN_ANTES = /isbn[\s:-]*(?:1[03])?[\s:-]*$/i
const pareceMedidaOuAno = (trecho, depois, antes) => DOIS_ANOS.test(trecho) || UNIDADE_DEPOIS.test(depois) || ISBN_ANTES.test(antes)

// Regularizacao de produto regulado (5.101, decisao do coordenador): roda no texto normalizado (sem acento, minusculo)
const REGULARIZACAO = /\b(?:fabricante|fabricad[oa] por|importador|importad[oa] por|distribuidor|distribuid[oa] por|registro|notifica(?:cao|d[oa])|anvisa|ms|inmetro|regulariza(?:cao|d[oa]))\b/
// A linha do CNPJ e o titulo do bloco: o paragrafo de uma linha so, curto, logo antes do paragrafo do CNPJ
function cnpjDaRegularizacao(trecho, depois, antes, texto, indice) {
  const linha = texto.slice(texto.lastIndexOf('\n', indice) + 1, texto.indexOf('\n', indice) < 0 ? texto.length : texto.indexOf('\n', indice))
  if (REGULARIZACAO.test(normalizar(linha))) return true
  const quebras = [...texto.slice(0, indice).matchAll(/\n[ \t]*\n/g)]
  if (!quebras.length) return false
  const ultima = quebras[quebras.length - 1]
  const anterior = quebras.length > 1 ? quebras[quebras.length - 2] : null
  const titulo = texto.slice(anterior ? anterior.index + anterior[0].length : 0, ultima.index).trim()
  return !titulo.includes('\n') && titulo.length <= 80 && REGULARIZACAO.test(normalizar(titulo))
}

const CONTATO = [
  { nome: 'telefone', re: TELEFONE, fora: pareceMedidaOuAno },
  { nome: 'e-mail', re: /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi },
  { nome: 'link', re: /https?:\/\/\S+|www\.\S+/gi },
  { nome: 'link', re: /(?<![a-z0-9.-])(?:bit\.ly|goo\.gl|tinyurl\.com|cutt\.ly|is\.gd|ow\.ly|rebrand\.ly|shorturl\.at|t\.co|t\.me|wa\.me|linktr\.ee|encurtador\.com\.br)(?![a-z])\S*/gi },
  // dominio solto, sem diferenciar maiuscula ("loja.Com.Br" barra). Ponto sem espaco antes de "Com"
  // ("cabo.Com garantia") tambem barra: e erro de digitacao, e a barrada mostra o trecho pra corrigir
  { nome: 'link', re: /(?<![a-z0-9@.-])[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:com|net|org|br|shop|store|site|online)(?:\.br)?(?![a-z0-9])/gi },
  { nome: 'WhatsApp com numero', re: /(?<![a-z])(?:whats\s?app|whats|wpp|zap(?:\s?zap)?)(?![a-z])[\s:.,-]*\(?\+?\d[\d\s().-]{6,}\d/gi },
  { nome: 'arroba de rede social', re: /(?<![a-z0-9._%+-])@[a-z0-9_](?:[a-z0-9_.]*[a-z0-9_])?/gi },
  // endereco exato, que a Ajuda do ML poe junto dos dados de contato (pagina "Dados de contato e identificacao",
  // conferido em 2026-12-15). So com cara de endereco: logradouro com nome em maiuscula e virgula ou "nº" antes
  // do numero. "Tenis Corrida De Rua Leve 42", "Bicicleta Estrada Aro 29" e "corrida de rua, 3 vezes" passam;
  // "Rua Augusta 1500", sem virgula, fica pro ml-auditor, que le o texto.
  // documento formatado, que a mesma pagina da Ajuda tira do anuncio. CPF 123.456.789-01 barra sempre. CNPJ
  // 12.345.678/0001-90 barra, menos o do fabricante ou importador na regularizacao de produto regulado, que e
  // exigido: passa quando a linha dele ou o titulo do bloco cita fabricante, registro, ANVISA e afins
  { nome: 'documento (CNPJ ou CPF)', re: /(?<![\d.])\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)/g },
  { nome: 'documento (CNPJ ou CPF)', re: /(?<![\d.])\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}(?!\d)/g, fora: cnpjDaRegularizacao },
  { nome: 'endereco', re: /(?<![A-Za-zÀ-ÿ])(?:Rua|RUA|Avenida|AVENIDA|Av\.|AV\.|Travessa|TRAVESSA|Alameda|ALAMEDA)\s+(?:d[aeo]s?\s+)?[A-ZÀ-Ý0-9][\wÀ-ÿ'.-]*(?:\s+(?:d[aeo]s?|[A-ZÀ-Ý0-9][\wÀ-ÿ'.-]*)){0,5}(?:,\s*(?:(?:n[º°]|n\.|n[úu]mero)\s*)?|\s+(?:n[º°]|n\.|n[úu]mero)\s*)\d{1,5}(?:\.\d{3})?(?!\d)/g },
]

// Devolve [{ nome, trecho }], um por tipo de contato achado, na ordem da lista.
export function contatoNoTexto(texto) {
  const t = String(texto ?? '')
  const achados = []
  for (const c of CONTATO) {
    if (achados.some(a => a.nome === c.nome)) continue
    for (const m of t.matchAll(c.re)) {
      if (c.fora?.(m[0].trim(), t.slice(m.index + m[0].length), t.slice(Math.max(0, m.index - 20), m.index), t, m.index)) continue
      achados.push({ nome: c.nome, trecho: m[0].trim() })
      break
    }
  }
  return achados
}

const barradaDeContato = (onde, c) => `${onde} tem ${c.nome} ("${c.trecho}"): o Mercado Livre proibe contato no anuncio e pausa o anuncio que tiver. Tire do copy.json, rode o ml-auditor de novo e monte outra vez`

const temVariacao = ({ linha, decisao }) =>
  Boolean(String(linha?.variacoes ?? '').trim()) || (Array.isArray(decisao?.variacoes) && decisao.variacoes.length > 0)

// Devolve { corpo, imagens, descricao, pendencias, avisos, planoB, resumo }. Pendencia trava o envio
// e diz o que fazer; planoB diz por que esse produto vai pelo checklist manual.
export function montarItem({ copy, decisao, auditoria, imagens, linha, categoria, atributosDaCategoria, estoque, garantiaDias, embalagemFlag = null, pesoFlag = null }) {
  const pendencias = []
  const avisos = []
  if (temVariacao({ linha, decisao })) {
    return { corpo: null, imagens: [], descricao: '', pendencias, avisos, planoB: 'produto com variacao (cor, tamanho, sabor): esta versao publica so anuncio simples, use o checklist manual', resumo: null }
  }

  const titulo = String(copy?.titulo ?? '').trim()
  const limite = Number(categoria?.max_title_length) || 60
  if (!titulo) pendencias.push('o copy.json nao tem titulo')
  else if (titulo.length > limite) pendencias.push(`o titulo tem ${titulo.length} caracteres e a categoria aceita ${limite}: encurte no copy.json, rode o ml-auditor de novo e monte outra vez`)
  for (const c of contatoNoTexto(titulo)) pendencias.push(barradaDeContato('o titulo', c))
  const proibida = palavraProibidaNoTitulo({ copy })
  if (proibida) pendencias.push(proibida)

  const modalidade = auditoria?.modalidade_escolhida
  const listingType = modalidadeDoML(modalidade)
  if (!listingType) pendencias.push('a auditoria nao diz a modalidade (classico ou premium): rode a auditoria de novo')

  const preco = precoDeLista({ decisao, copy, modalidade })
  if (!preco.preco) pendencias.push('sem preco: nem a decisao nem o copy trazem preco pra essa modalidade')
  if (preco.aviso) avisos.push(preco.aviso)

  if (!(Number.isInteger(estoque) && estoque > 0)) pendencias.push('falta o estoque: passe --estoque N, com o que o fornecedor confirmou (numero inteiro maior que zero)')
  if (!(Number.isInteger(garantiaDias) && garantiaDias > 0)) pendencias.push('falta a garantia: passe --garantia-dias N (ex.: 90)')

  const ficha = casarFicha(copy?.ficha, atributosDaCategoria)
  for (const nome of ficha.faltando) pendencias.push(`a categoria exige "${nome}" e a ficha do copy.json nao tem: preencha no copy.json, rode o ml-auditor de novo e monte outra vez`)
  for (const nome of ficha.faltandoCatalogo) avisos.push(`a ficha nao tem "${nome}": o Mercado Livre aceita sem, mas o anuncio perde forca na busca`)
  for (const f of ficha.foraDaLista) avisos.push(`"${f.nome}" vai como texto livre ("${f.valor}"); a categoria tem a lista ${f.opcoes.join(', ')}. Trocar na ficha por uma delas faz o anuncio aparecer no filtro`)
  const marca = marcaDaFicha({ copy, decisao })
  if (marca) pendencias.push(marca)
  const marcaTitulo = marcaNoTitulo({ copy, decisao })
  if (marcaTitulo) pendencias.push(marcaTitulo)
  if (ficha.semCasa.length) avisos.push(`campos da ficha que a categoria nao tem e ficaram de fora: ${ficha.semCasa.join(', ')}`)

  if (!String(copy?.descricao ?? '').trim()) pendencias.push('o copy.json nao tem descricao')
  for (const c of contatoNoTexto(copy?.descricao)) pendencias.push(barradaDeContato('a descricao', c))
  pendencias.push(...buracosDoAnuncio(copy))

  const pacote = embalagem({ linha, embalagemFlag, pesoFlag })
  if (pacote.pendencia) pendencias.push(pacote.pendencia)

  const ordem = [...(imagens?.imagens || [])].sort((a, b) => Number(a.n) - Number(b.n)).map(i => i.arquivo)
  const teto = Number(categoria?.max_pictures_per_item) || 12
  if (ordem.length === 0) pendencias.push('o imagens.json nao tem nenhuma imagem')
  if (ordem.length > teto) avisos.push(`o mapa tem ${ordem.length} imagens e a categoria aceita ${teto}: vao as ${teto} primeiras`)

  const gtin = atributoDeGtin({ copy, decisao, atributosDaCategoria })
  const corpo = {
    family_name: titulo,
    category_id: categoria?.id,
    price: preco.preco,
    currency_id: 'BRL',
    available_quantity: estoque,
    buying_mode: 'buy_it_now',
    condition: 'new',
    listing_type_id: listingType,
    status: 'paused',
    shipping: { mode: 'me2' },
    sale_terms: [
      { id: 'WARRANTY_TYPE', value_name: 'Garantia do vendedor' },
      { id: 'WARRANTY_TIME', value_name: `${garantiaDias} dias` },
    ],
    attributes: [...ficha.atributos, ...(gtin ? [gtin] : []), ...pacote.atributos],
  }
  const resumo = {
    titulo, caracteres: titulo.length, limite,
    categoria: `${categoria?.nome} (${categoria?.id})`,
    modalidade: modalidade || null, preco: preco.preco, desconto_pct: preco.desconto_pct,
    estoque, garantia_dias: garantiaDias, imagens: Math.min(ordem.length, teto),
  }
  return { corpo, imagens: ordem.slice(0, teto), descricao: String(copy?.descricao ?? ''), pendencias, avisos, planoB: null, resumo }
}
