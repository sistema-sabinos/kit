#!/usr/bin/env node
// Conferencia contra a fonte, da /humanizar: le o texto pronto (proposta, copy de venda) e a fonte
// (briefing, transcricao da reuniao, tabela de preco, respostas da pessoa) e reprova todo preco,
// porcentagem, parcela, prazo, data, medida, quantidade e contato do texto que nao esta na fonte.
// Uso, da raiz do projeto:
//   node .claude/skills/humanizar/scripts/conferir-fonte.mjs --texto proposta.html --fonte briefing.txt [--fonte tabela.csv]
// O numero sai do fatos() do varrer.mjs, a mesma leitura da trava antes/depois, sem copia: "R$ 1.500,00",
// "R$1500" e "1.500 reais" sao o mesmo preco; "15 dias" e "quinze dias", o mesmo prazo.
// Um fato do texto bate quando a fonte tem o mesmo tipo e o mesmo valor ("15 dias uteis" e "15 dias" sao
// prazos diferentes). Alem disso, e so assim, numero solto da fonte (sem unidade) libera:
// - celula de tabela (";", "|", tab, ou virgula em bloco de 2 linhas ou mais): pelo cabecalho da coluna
//   (preco na moeda do cabecalho, real quando ele nao diz; desconto, parcela, prazo com a unidade
//   quando o cabecalho diz; outro nome vira o substantivo da quantidade). Linha sem cabecalho com um
//   numero so libera preco em real;
// - preco falado sem "reais" ("fechou, mil e quinhentos pelo site", "paga 1500 o site"): numero de 10
//   pra cima, com palavra de preco (paga, fica, fechou, valor, por...) ate 4 palavras antes na mesma
//   frase e sem substantivo colado depois ("por 50 fotos" nao libera preco);
// - "3 parcelas" e "tres vezes" liberam "3x".
// Quantidade ("50 fotos") pede o mesmo numero com o mesmo substantivo inteiro, no singular ("fotos" e
// "foto" batem; "produtos" e "producoes" nao); numero sem substantivo no texto pede o mesmo numero solto
// na fonte. Nada disso vale pro que tem barra ou "por" ("R$ 500/mes").
// Hora (14:32, 14:32:10, [1:45], 00:00:01,000), numeracao de legenda, telefone, CEP, CNPJ, CPF e numero
// de rua saem dos dois lados antes de tudo e se comparam so entre si: nunca liberam preco, porcentagem,
// prazo ou parcela. Hora com segundo ou fracao pede o mesmo segundo e a mesma fracao; hora do texto
// sem eles bate com a da fonte que comeca igual.
// Data (15/12/2026, 2026-12-15, "15 de dezembro de 2026", "janeiro de 2027", o ano do copyright) se
// compara por dia, mes e ano; data do texto sem dia ou sem ano vale pelo que tem. Data da fonte sem ano
// vale pelo ano da proxima vez que o dia chega, contando de hoje ("20/01" dito em dezembro de 2026 libera
// 20/01/2027, nunca 20/01/2026 nem outro ano). A data de hoje passa sem fonte (a data da proposta), e o
// ano de hoje solto, sem substantivo depois, tambem (o rodape); "2026 paginas" e quantidade.
// "24/7" e prazo; "1/2", "2/3" e "3/4" sao fracao.
// Ordinal ("primeira etapa") e numeracao ("Etapa 1", "Opcao 2", "1. Escopo", "## 01 Escopo", o marcador
// "1." ou "2)" no comeco de titulo, item ou paragrafo do HTML, e o "01" no comeco de titulo) ficam fora:
// numeram a estrutura do texto. Numero dentro de destaque ("<strong>50</strong> fotos") e fato e conta.
// HTML (com doctype, <html> ou <body>) confere so o texto que aparece na tela: estilo, script, svg,
// comentario e atributo de tag saem, e a linha continua a do arquivo.
// Lugar por preencher tambem reprova, com ou sem numero no texto: "[PREENCHER]", "[a confirmar]", "{{CAMPO}}" e
// "R$ XX" (a leitura mora no lib/pendencia.mjs). No HTML, vale ainda o de dentro do svg e o do endereco do botao.
// PDF, Word, planilha e apresentacao saem 2 com o recado de converter pra texto; arquivo que nao e
// UTF-8 se le como Latin-1; o marca/voz-do-cliente.md nao entra como fonte (empresta palavra, nunca numero).
// Limite conhecido, fora da trava: ela ve se o numero esta na fonte, nunca se esta no mesmo lugar nem
// com o mesmo sentido ("R$ 1.500 de entrada" contra "R$ 1.500 no total" passa). Isso fica pra leitura.
// Saida: 0 todo numero do texto esta na fonte (ou o texto nao tem numero) e nada ficou por preencher; 1 lista,
// item por item, o que nao esta na fonte e o que falta preencher; 2 erro de uso, arquivo que nao deu pra ler ou
// biblioteca de texto ausente.
import { readFileSync, realpathSync } from 'node:fs'
import { resolve, basename, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fatos, normalizar, decodificar } from './varrer.mjs'
import { pendencias, camposAbertos } from './lib/pendencia.mjs'

const LF = String.fromCharCode(10)
const TAB = String.fromCharCode(9)
const NBSP = String.fromCharCode(0xa0)
const EURO = String.fromCharCode(0x20ac)
const ORDINAL = String.fromCharCode(0xba)
const GRAU = String.fromCharCode(0xb0)
const CEDILHA = String.fromCharCode(0xe7)
const SUBSTITUTO = String.fromCharCode(0xfffd)
const NUL = String.fromCharCode(0)

// tipo do fato que conta, com o nome que sai na lista; ordinal fica fora
export const TIPOS = { dinheiro: 'preco', percentual: 'porcentagem', parcela: 'parcela', prazo: 'prazo', horario: 'prazo', medida: 'medida', numero: 'quantidade', proporcao: 'quantidade' }

// minuscula sem acento caractere por caractere: a posicao no dobrado vale no original
function dobra(s) {
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const d = s[i].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    out += d.length === 1 ? d : s[i]
  }
  return out
}

// apaga o trecho com espaco do mesmo tamanho (a quebra de linha fica): o fatos() nao ve mais o numero e
// a coluna do resto continua no lugar
function apagar(u, ini, fim) {
  for (let k = ini; k < fim; k++) if (u[k] !== LF) u[k] = ' '
}

// numero da linha de uma posicao, por busca binaria no comeco de cada linha
function linhador(t) {
  const ini = [0]
  for (let k = 0; k < t.length; k++) if (t.charCodeAt(k) === 10) ini.push(k + 1)
  return idx => {
    let lo = 0
    let hi = ini.length - 1
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1
      if (ini[m] <= idx) lo = m
      else hi = m - 1
    }
    return lo + 1
  }
}

// ---------- HTML e numeracao ----------

const RX_HTML = /<!doctype html|<html[\s>]|<body[\s>]/i
const RX_FORA_DA_TELA = /<(script|style|svg|template)\b[\s\S]*?<\/\1\s*>|<!--[\s\S]*?-->/gi
// so marcador de lista: o numero com ponto ou parentese logo depois da abertura de titulo, item,
// paragrafo ou celula ("<h2>1. Escopo", "<li><span>2)</span> Prazo") e, em titulo, o "01" com zero na
// frente ("<h2><span>01</span> Escopo"). Numero dentro de destaque (strong, b, em, mark) fica: e fato
const RX_LISTA_HTML = /(<(?:h[1-6]|li|p|td|th|dt|dd|div)\b[^>]*>[ \t]*(?:<span\b[^>]*>[ \t]*)?)(\d{1,2})(?=[.)][\s<])|(<h[1-6]\b[^>]*>[ \t]*(?:<span\b[^>]*>[ \t]*)?)(0\d)(?=[\s<])/gi
const RX_TAG = /<[^>]*>/g
const RX_ENTIDADE = /&(#\d+|#x[0-9a-f]+|nbsp|amp|lt|gt|quot|apos);/gi
const ENTIDADE = { nbsp: NBSP, amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
// numero de lista no comeco da linha, com titulo ou marcador antes: "1. Escopo", "## 2) Prazo"
const RX_LISTA = /^([ \t]*(?:#{1,6}[ \t]+)?(?:[-*+][ \t]+)?)(\d{1,2})(?=[.)][ \t])/gm
// titulo com o numero de dois digitos: "## 01 Escopo"
const RX_TITULO_ZERO = /^([ \t]*#{1,6}[ \t]+)(0\d)(?=[ \t])/gm
// numeracao depois do nome da parte: "Etapa 1", "Opcao 2", "Fase 3" (no texto dobrado, sem acento)
const RX_ESTRUTURA = /(?<![a-z0-9])(?:etapa|fase|opcao|passo|parte|item|modulo|secao|capitulo|bloco|nivel|pacote|plano|versao|semana|mes|sprint)s?\s+(\d{1,2})(?![0-9])/dg

// so as quebras de linha ficam, pra linha do fato continuar a do arquivo
const soQuebras = s => s.replace(/[^\n]/g, '')

function entidade(m, e) {
  const k = e.toLowerCase()
  if (k[0] !== '#') return ENTIDADE[k]
  const cp = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10)
  return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m
}

export function textoVisivel(html) {
  return html
    .replace(RX_FORA_DA_TELA, soQuebras)
    .replace(RX_LISTA_HTML, (m, abre, n, abreTitulo, zero) => (abre ?? abreTitulo) + ' '.repeat((n ?? zero).length))
    .replace(RX_TAG, m => ' ' + soQuebras(m))
    .replace(RX_ENTIDADE, entidade)
}

function tirarEstrutura(t) {
  const u = t.split('')
  for (const m of dobra(t).matchAll(RX_ESTRUTURA)) apagar(u, m.indices[1][0], m.indices[1][1])
  return u.join('')
}

// ---------- lugar por preencher ----------

// com a linha do arquivo. No HTML: o texto da tela, com o do svg junto (ele aparece), e o de dentro da tag, onde
// mora o endereco do botao ("https://wa.me/[PREENCHER]")
function porPreencher(texto) {
  const t = String(texto ?? '')
  const naLinha = (base, achados) => {
    const linha = linhador(base)
    return achados.map(p => ({ texto: p.trecho, linha: linha(p.indice) }))
  }
  if (!RX_HTML.test(t)) return naLinha(t, pendencias(t))
  const tela = textoVisivel(t.replace(/<\/?svg\b[^>]*>/gi, soQuebras))
  const semCodigo = t.replace(RX_FORA_DA_TELA, soQuebras)
  const nasTags = [...semCodigo.matchAll(RX_TAG)].flatMap(m => camposAbertos(m[0]).map(p => ({ ...p, indice: m.index + p.indice })))
  return [...naLinha(tela, pendencias(tela)), ...naLinha(semCodigo, nasTags)].sort((a, b) => a.linha - b.linha)
}

// ---------- data, 24/7 e fracao ----------

const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const ALT_MESES = MESES.map(m => (m === 'marco' ? 'mar[c' + CEDILHA + ']o' : m)).join('|')
const RX_24_7 = /(?<![\d/])24\s?[/x]\s?7(?![\d/])/gi
const RX_DATA_ISO = /(?<![\d/.-])(\d{4})-(\d{2})-(\d{2})(?![\d-])/g
const RX_DATA_NUM = /(?<![\d/.,])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d/])/g
const RX_DATA_EXT = new RegExp(`(?<![\\p{L}\\p{N}])(\\d{1,2})[${ORDINAL}${GRAU}o]? de (${ALT_MESES})(?: de (\\d{4}))?(?![\\p{L}\\p{N}])`, 'giu')
const RX_MES_ANO = new RegExp(`(?<![\\p{L}\\p{N}])(${ALT_MESES}) de (\\d{4})(?![\\p{L}\\p{N}])`, 'giu')
// ano do rodape: "(c) 2026", "copyright 2026" e o simbolo de copyright, que vira data so com ano
const RX_COPYRIGHT = new RegExp(`(?:${String.fromCharCode(0xa9)}|\\(c\\)|copyright)\\s*(\\d{4})(?!\\d)`, 'gi')
const mesDoNome = s => MESES.indexOf(s.toLowerCase().replace(CEDILHA, 'c')) + 1

// acha data, "24/7" e fracao, guarda cada uma e apaga o trecho
function tirarDatas(t) {
  const u = t.split('')
  const linha = linhador(t)
  const datas = []
  const extras = []
  const atual = () => u.join('')
  const pegar = (m, dia, mes, ano) => {
    if ((dia !== null && (dia < 1 || dia > 31)) || (mes !== null && (mes < 1 || mes > 12))) return
    const a = ano === undefined ? null : ano.length === 2 ? 2000 + Number(ano) : Number(ano)
    datas.push({ dia, mes, ano: a, texto: m[0], linha: linha(m.index) })
    apagar(u, m.index, m.index + m[0].length)
  }
  const extra = (m, tipo, valor, aceita) => {
    extras.push({ tipo, valor, aceita, texto: m[0], linha: linha(m.index) })
    apagar(u, m.index, m.index + m[0].length)
  }
  for (const m of atual().matchAll(RX_24_7)) extra(m, 'prazo', '24/7', ['prazo 24/7', 'prazo 24 horas'])
  for (const m of atual().matchAll(RX_DATA_ISO)) pegar(m, Number(m[3]), Number(m[2]), m[1])
  for (const m of atual().matchAll(RX_DATA_NUM)) {
    const [a, b] = [Number(m[1]), Number(m[2])]
    // "1/2", "2/3", "3/4" sem ano sao fracao; com zero na frente ou com ano, data
    if (m[3] === undefined && m[1].length === 1 && m[2].length === 1 && a < b && b <= 4) {
      const v = String(Math.round((a / b) * 1e6) / 1e6) + 'x'
      extra(m, 'proporcao', v, ['proporcao ' + v])
    } else pegar(m, a, b, m[3])
  }
  for (const m of atual().matchAll(RX_DATA_EXT)) pegar(m, Number(m[1]), mesDoNome(m[2]), m[3])
  for (const m of atual().matchAll(RX_MES_ANO)) pegar(m, null, mesDoNome(m[1]), m[2])
  for (const m of atual().matchAll(RX_COPYRIGHT)) pegar(m, null, null, m[1])
  return { texto: atual(), datas, extras }
}

// ano de uma data da fonte: o escrito ou, sem ano, o da proxima vez que o dia chega contando de hoje
// ("20/01" dito em dezembro de 2026 e 20/01/2027; "20/12" dito no dia 15/12/2026 e 20/12/2026)
const anoDe = (b, hoje) => b.ano ?? (b.mes > hoje.mes || (b.mes === hoje.mes && (b.dia ?? 31) >= hoje.dia) ? hoje.ano : hoje.ano + 1)
// a data do texto vale pelo que ela diz: sem dia, qualquer dia do mes; sem mes (ano do rodape), qualquer
// mes; com ano, o ano da data da fonte (escrito, ou o da proxima vez que ela chega)
const mesmaData = (a, b, hoje) => (a.dia === null || a.dia === b.dia) && (a.mes === null || a.mes === b.mes) && (a.ano === null || a.ano === anoDe(b, hoje))

// ---------- hora, legenda, telefone, CEP, documento e numero de rua ----------

// hora e marcacao de tempo: 14:32, 14:32:10, [1:45], 00:00:01,000
const RX_HORA = /\[?(?<![\d:])(\d{1,2}):(\d{2})(:\d{2})?([.,]\d{1,3})?\]?(?![\d:])/g
// linha so com numero logo antes da linha da legenda com "-->" (SRT)
const RX_LEGENDA = /^[ \t]*\d{1,5}[ \t]*(?=\n[^\n]*-->)/gm
const RX_DOCUMENTO = /(?<![\d.])(?:\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2})(?![\d-])/g
const RX_CEP = /(?<=\bcep:?\s*)\d{5}-?\d{3}(?!\d)|(?<![\d.,-])\d{5}-\d{3}(?![\d-])/gi
const RX_TELEFONE = /(?<![\d-])(?:\+?55\s?)?(?:\(\d{2}\)\s?|\d{2}\s)\d{4,5}-?\d{4}(?![\d-])|(?<![\d-])9\d{4}-\d{4}(?![\d-])/g
const RX_RUA = new RegExp(`(?<![\\p{L}])(?:rua|r\\.|avenida|av\\.?|alameda|al\\.|travessa|estrada|rodovia|pra[c${CEDILHA}]a|largo)\\s[^,\\n]{1,60}?,\\s*(?:n[${ORDINAL}${GRAU}.]\\s*)?(\\d{1,5})(?![\\d.,]\\d)`, 'dgiu')
const RX_CASA = new RegExp(`(?<![\\p{L}])n[${ORDINAL}${GRAU}]\\s*(\\d{1,5})(?!\\d)`, 'dgiu')

const digitos = s => s.replace(/\D/g, '')

function tirarIds(t) {
  const u = t.split('')
  const linha = linhador(t)
  const ids = []
  const atual = () => u.join('')
  const pegar = (tipo, valor, m, ini = m.index, fim = m.index + m[0].length) => {
    ids.push({ tipo, valor, texto: t.slice(ini, fim).trim(), linha: linha(ini) })
    apagar(u, ini, fim)
  }
  for (const m of atual().matchAll(RX_LEGENDA)) apagar(u, m.index, m.index + m[0].length)
  // segundo e fracao contam: "14:32:59" e outro horario que "14:32:10"; a fracao vira virgula
  for (const m of atual().matchAll(RX_HORA)) pegar('hora', `${Number(m[1])}:${m[2]}${m[3] ?? ''}${m[4] ? ',' + m[4].slice(1) : ''}`, m)
  for (const m of atual().matchAll(RX_DOCUMENTO)) pegar('documento', digitos(m[0]), m)
  for (const m of atual().matchAll(RX_CEP)) pegar('cep', digitos(m[0]), m)
  for (const m of atual().matchAll(RX_TELEFONE)) {
    const d = digitos(m[0])
    pegar('telefone', d.length >= 12 && d.startsWith('55') ? d.slice(2) : d, m)
  }
  for (const rx of [RX_RUA, RX_CASA]) for (const m of atual().matchAll(rx)) pegar('endereco', m[1], m, m.indices[1][0], m.indices[1][1])
  return { texto: atual(), ids }
}

function idNaFonte(i, base) {
  const igual = x => x.tipo === i.tipo && (i.tipo === 'telefone' ? x.valor.endsWith(i.valor) || i.valor.endsWith(x.valor) : x.valor === i.valor)
  if (base.ids.some(igual)) return true
  if (i.tipo !== 'hora') return false
  // hora do texto que diz menos (sem segundo ou sem fracao) bate com a da fonte que comeca igual:
  // "14:32" com "14:32:10"; "14:32:59" contra "14:32:10" nao bate
  if (base.ids.some(x => x.tipo === 'hora' && x.valor.startsWith(i.valor) && /^[:,]/.test(x.valor.slice(i.valor.length)))) return true
  // "9:00" no texto bate com "9h" na fonte
  const [h, mm] = i.valor.split(':')
  return mm === '00' && base.chaves.has(`prazo ${h} horas`)
}

// ---------- tabela ----------

// a tabulacao vira ";" no preparar, antes do normalizar() trocar ela por espaco
const SEPARADORES = [';', '|', ',']
const RX_CELULA_NUMERO = /^(?:r\$\s*)?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?$/i

function celulasDe(linha, sep) {
  let l = linha.trim()
  if (sep === '|') l = l.replace(/^\|/, '').replace(/\|$/, '')
  return l.split(sep).map(c => c.trim())
}

// virgula so separa celula sem espaco depois ("Logo,800,15"); com espaco e frase
const ehLinhaDe = (linha, sep) => linha.includes(sep) && (sep !== ',' || !/,\s/.test(linha))

// o substantivo inteiro, no singular: "fotos" e "foto" batem; "produtos" (produto) e "producoes"
// (producao) nao. Plural em -oes e -aes vira -ao, -ns vira -m, -ais, -eis e -ois viram -l, -res, -zes e
// -ses perdem o -es, e o resto perde o -s
function singular(w) {
  const d = dobra(String(w ?? ''))
  if (/[oa]es$/.test(d)) return d.slice(0, -3) + 'ao'
  if (/ns$/.test(d)) return d.slice(0, -2) + 'm'
  if (/[aeo]is$/.test(d)) return d.slice(0, -2) + 'l'
  if (/[rzs]es$/.test(d)) return d.slice(0, -2)
  return d.replace(/s$/, '')
}

// moeda do valor do fato ("usd 1500") ou do cabecalho da coluna; sem moeda escrita, real
const moedaDoValor = v => (/^(?:usd|eur|gbp) /.exec(v) || [''])[0]
function moedaDoCabecalho(d) {
  if (/us\$|usd|dolar/.test(d)) return 'usd '
  if (/eur/.test(d) || d.includes(EURO)) return 'eur '
  if (/gbp|libra/.test(d)) return 'gbp '
  return ''
}

function tipoDaColuna(h) {
  const d = dobra(h)
  if (/%|desconto|porcent|juros|comiss|taxa/.test(d)) return { tipo: 'percentual' }
  if (/preco|valor|r\$|us\$|custo|investimento|total|mensalidade|reais|usd|eur|dolar/.test(d)) return { tipo: 'dinheiro', moeda: moedaDoCabecalho(d) }
  if (/parcela|vezes/.test(d)) return { tipo: 'parcela' }
  const unidade = /dias? uteis/.test(d) ? 'dias uteis' : /\bdias?\b/.test(d) ? 'dias' : /\bsemanas?\b/.test(d) ? 'semanas'
    : /\bmes(?:es)?\b/.test(d) ? 'meses' : /\bhoras?\b/.test(d) ? 'horas' : null
  if (unidade || /prazo|entrega/.test(d)) return { tipo: 'prazo', unidade }
  const substantivos = (d.match(/[a-z]{3,}/g) || []).map(singular)
  return substantivos.length ? { tipo: 'numero', substantivos } : null
}

function numeroDaCelula(c) {
  if (!RX_CELULA_NUMERO.test(c)) return null
  const f = fatos(c)
  return f.length === 1 ? numeroDe(f[0].valor) : null
}

// bloco de linhas seguidas com o mesmo separador e o mesmo numero de celulas; a primeira linha sem
// algarismo e o cabecalho. Virgula so vale em bloco de 2 linhas ou mais, e vira ";" pro fatos() ler
function tabelas(t) {
  const linhas = t.split(LF)
  const celulas = []
  let i = 0
  while (i < linhas.length) {
    const sep = SEPARADORES.find(s => ehLinhaDe(linhas[i], s))
    if (!sep) { i++; continue }
    const n = celulasDe(linhas[i], sep).length
    let j = i
    while (j < linhas.length && ehLinhaDe(linhas[j], sep) && celulasDe(linhas[j], sep).length === n) j++
    if (n >= 2 && (sep !== ',' || j - i >= 2)) {
      const bloco = linhas.slice(i, j)
      const cabecalho = /\d/.test(bloco[0]) ? null : celulasDe(bloco[0], sep).map(tipoDaColuna)
      for (const linha of cabecalho ? bloco.slice(1) : bloco) {
        const nums = celulasDe(linha, sep).map((c, k) => [k, numeroDaCelula(c)]).filter(([, v]) => v !== null)
        for (const [k, v] of nums) {
          if (cabecalho) { if (cabecalho[k]) celulas.push({ ...cabecalho[k], n: v }) }
          else if (nums.length === 1) celulas.push({ tipo: 'dinheiro', moeda: '', n: v })
        }
      }
      if (sep === ',') for (let k = i; k < j; k++) linhas[k] = linhas[k].split(',').join(';')
    }
    i = Math.max(j, i + 1)
  }
  return { texto: linhas.join(LF), celulas }
}

// ---------- preparo ----------

// HTML vira texto visivel; numeracao, data e identificador saem e viram fato a parte. A fonte tambem
// le tabela e vai linha por linha (linha em branco entre elas), pra celula nao levar a palavra de baixo
function preparar(texto, ehFonte) {
  let t = String(texto ?? '')
  if (RX_HTML.test(t)) t = textoVisivel(t)
  // tabela colada do Excel ou do Google Planilhas vem com tabulacao entre as celulas: vira ";" antes
  // do normalizar() trocar a tabulacao por espaco (a do comeco da linha e recuo e fica)
  if (ehFonte) t = t.split(LF).map(l => { const recuo = l.match(/^[ \t]*/)[0]; return recuo + l.slice(recuo.length).split(TAB).join(';') }).join(LF)
  t = normalizar(t)
    .replace(RX_LISTA, (m, antes, n) => antes + ' '.repeat(n.length))
    .replace(RX_TITULO_ZERO, (m, antes, n) => antes + ' '.repeat(n.length))
  const d = tirarDatas(tirarEstrutura(t))
  const i = tirarIds(d.texto)
  const r = { texto: i.texto, datas: d.datas, extras: d.extras, ids: i.ids, celulas: [] }
  if (ehFonte) {
    const tab = tabelas(r.texto)
    r.celulas = tab.celulas
    r.texto = tab.texto.split(LF).join(LF + LF)
  }
  return r
}

// ---------- conferencia ----------

const chave = f => `${f.tipo === 'horario' ? 'prazo' : f.tipo} ${f.valor}`
const RX_NUMERO_VALOR = /^(?:(?:usd|eur|gbp) )?([-+]?\d+(?:\.\d+)?)/
const numeroDe = v => (RX_NUMERO_VALOR.exec(v) || [])[1] ?? null

// palavra de preco ate 4 palavras antes do numero, na mesma frase
const PRECO = new Set(['preco', 'precos', 'valor', 'valores', 'custa', 'custam', 'custo', 'cobra', 'cobro', 'cobrar', 'cobrou',
  'cobram', 'paga', 'pago', 'pagar', 'pagou', 'pagam', 'pagamento', 'fica', 'ficou', 'ficaria', 'fechou', 'fecha', 'fechamos',
  'fechar', 'fechado', 'sai', 'saiu', 'sairia', 'orcamento', 'investimento', 'total', 'parcela', 'parcelas', 'mensalidade',
  'entrada', 'sinal', 'por'])
// artigo ou preposicao entre o numero e a palavra seguinte: "1500 o site", "mil e quinhentos pelo site"
const LIGA = new Set(['o', 'a', 'os', 'as', 'de', 'do', 'da', 'no', 'na', 'em', 'por', 'ao', 'pelo', 'pela', 'pro', 'pra', 'para', 'com'])

function semSubstantivo(f) {
  if (!f.palavra) return true
  const tk = dobra(f.texto).match(/[a-z]+/g) || []
  return LIGA.has(tk[tk.length - 1]) || LIGA.has(tk[tk.length - 2])
}

function contextoDePreco(linha, ini) {
  const antes = dobra(linha.slice(0, ini)).split(/[.!?;]/).pop()
  return (antes.match(/[a-z]+/g) || []).slice(-4).some(w => PRECO.has(w))
}

// numero solto da fonte (sem unidade): guarda o substantivo dele e o que ele libera
function liberar(f, linhas, base) {
  if (f.tipo !== 'numero' || f.valor.includes('/')) return
  const n = numeroDe(f.valor)
  if (n === null) return
  const sub = singular(f.palavra)
  if (!base.quantidades.has(n)) base.quantidades.set(n, new Set())
  base.quantidades.get(n).add(sub)
  if (sub === 'parcela' || sub === 'vez') base.liberados.add('parcela ' + n)
  else if (Number(n) >= 10 && semSubstantivo(f) && contextoDePreco(linhas[f.linha - 1] || '', f.ini)) base.liberados.add('dinheiro ' + n)
}

function naFonte(f, base) {
  if (f.tipo !== 'numero' && base.chaves.has(chave(f))) return true
  const n = numeroDe(f.valor)
  if (n === null || f.valor.includes('/')) return false
  // quantidade: o mesmo numero com o mesmo substantivo; sem substantivo, o mesmo numero solto
  if (f.tipo === 'numero') return base.quantidades.has(n) && (!f.palavra || base.quantidades.get(n).has(singular(f.palavra)))
  if (f.tipo === 'prazo' || f.tipo === 'horario') {
    const unidade = f.valor.slice(f.valor.indexOf(' ') + 1)
    return base.liberados.has(`prazo ${n} ${unidade}`) || base.liberados.has(`prazo ${n} *`)
  }
  // preco vale na moeda dele: dolar no texto pede dolar na fonte
  return base.liberados.has(`${f.tipo} ${f.tipo === 'dinheiro' ? moedaDoValor(f.valor) : ''}${n}`)
}

// fonte: um texto ou uma lista de textos (cada arquivo de --fonte); hoje: a data que passa sem fonte
export function conferir(texto, fonte, { hoje = new Date() } = {}) {
  const T = preparar(texto, false)
  const F = (Array.isArray(fonte) ? fonte : [fonte]).map(f => preparar(f, true))
  const fonteTexto = F.map(f => f.texto).join(LF + LF)
  const linhasFonte = fonteTexto.split(LF)
  const daFonte = fatos(fonteTexto)
  const datasDaFonte = F.flatMap(f => f.datas)
  const base = { chaves: new Set(daFonte.map(chave)), liberados: new Set(), quantidades: new Map(), ids: F.flatMap(f => f.ids) }
  for (const e of F.flatMap(f => f.extras)) base.chaves.add(`${e.tipo} ${e.valor}`)
  // a data da fonte tambem vale pelo mes ("em dezembro")
  for (const d of datasDaFonte) if (d.mes !== null) base.chaves.add('prazo ' + MESES[d.mes - 1])
  for (const f of daFonte) liberar(f, linhasFonte, base)
  for (const c of F.flatMap(f => f.celulas)) {
    if (c.tipo === 'prazo') base.liberados.add(`prazo ${c.n} ${c.unidade ?? '*'}`)
    else if (c.tipo === 'numero') {
      if (!base.quantidades.has(c.n)) base.quantidades.set(c.n, new Set())
      for (const s of c.substantivos) base.quantidades.get(c.n).add(s)
    } else base.liberados.add(`${c.tipo} ${c.tipo === 'dinheiro' ? c.moeda : ''}${c.n}`)
  }
  const dataHoje = { dia: hoje.getDate(), mes: hoje.getMonth() + 1, ano: hoje.getFullYear() }
  const itens = [
    // o ano de hoje solto, sem substantivo depois ("reservados, 2026."), passa como data do rodape;
    // com substantivo ("2026 paginas") e quantidade e confere como tal
    ...fatos(T.texto).filter(f => Object.hasOwn(TIPOS, f.tipo)).map(f => ({
      tipo: TIPOS[f.tipo], texto: f.texto, linha: f.linha,
      ok: naFonte(f, base) || (f.tipo === 'numero' && !f.palavra && f.valor === String(dataHoje.ano)),
    })),
    ...T.datas.map(d => ({ tipo: 'data', texto: d.texto, linha: d.linha, ok: datasDaFonte.some(x => mesmaData(d, x, dataHoje)) || mesmaData(d, dataHoje, dataHoje) })),
    ...T.extras.map(e => ({ tipo: TIPOS[e.tipo], texto: e.texto, linha: e.linha, ok: e.aceita.some(k => base.chaves.has(k)) })),
    ...T.ids.map(i => ({ tipo: i.tipo, texto: i.texto, linha: i.linha, ok: idNaFonte(i, base) })),
  ].sort((a, b) => a.linha - b.linha)
  const vazias = F.map((f, i) => (f.texto.trim() ? -1 : i)).filter(i => i >= 0)
  return { itens, fora: itens.filter(i => !i.ok), pendencias: porPreencher(texto), fonteVazia: vazias.length === F.length, vazias }
}

// ---------- saida ----------

// nomes: o caminho de cada fonte, na ordem, pro aviso dizer qual esta vazia
export function mostrar(r, nomes = []) {
  const out = []
  if (r.fonteVazia) out.push('Aviso: a fonte esta vazia, entao todo numero do texto fica fora dela.')
  else for (const i of r.vazias || []) out.push(`Aviso: a fonte ${nomes[i] ?? 'numero ' + (i + 1)} esta vazia; o que devia estar nela fica fora da conferencia.`)
  const n = r.itens.length
  if (!n) out.push('Conferencia contra a fonte: nenhum preco, porcentagem, prazo, data ou quantidade no texto, nada pra conferir.')
  else if (!r.fora.length) out.push(`Conferencia contra a fonte: ${n === 1 ? 'o numero do texto esta' : `os ${n} numeros do texto estao`} na fonte (preco, porcentagem, parcela, prazo, data, medida, quantidade e contato).`)
  else {
    const k = r.fora.length
    out.push(`Conferencia contra a fonte: ${k} ${k === 1 ? 'numero do texto nao esta' : 'numeros do texto nao estao'} na fonte. Volte ao texto: troque pelo que a fonte diz, ou por [PREENCHER] com a pergunta a pessoa, e rode de novo. Nunca acrescente na fonte o que a pessoa nao disse.`)
    for (const i of r.fora) out.push(`linha ${i.linha}, ${i.tipo}: ${i.texto}`)
  }
  const p = r.pendencias.length
  if (p) {
    out.push(`Pendencia: ${p} ${p === 1 ? 'lugar do texto ainda esta' : 'lugares do texto ainda estao'} por preencher. Pergunte a pessoa, troque pela resposta e rode de novo. Ate la e rascunho: mostre a ela dizendo o que falta, e nada vai pro cliente nem pro ar. Se for texto de verdade, escreva sem o colchete.`)
    for (const i of r.pendencias) out.push(`linha ${i.linha}, por preencher: ${i.texto}`)
  }
  return out.join(LF)
}

const USO = 'uso: node .claude/skills/humanizar/scripts/conferir-fonte.mjs --texto <arquivo> --fonte <arquivo> [--fonte <outro arquivo>]'

function lerArgv(argv) {
  const a = { texto: undefined, fontes: [] }
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]
    if (k !== '--texto' && k !== '--fonte') throw new Error(`argumento desconhecido ${k}. ${USO}`)
    const v = argv[i + 1]
    if (v === undefined || v.startsWith('--')) throw new Error(`${k} precisa do caminho do arquivo. ${USO}`)
    if (k === '--fonte') a.fontes.push(v)
    else if (a.texto === undefined) a.texto = v
    else throw new Error(`--texto vai uma vez so. ${USO}`)
    i++
  }
  if (a.texto === undefined || !a.fontes.length) throw new Error(`a conferencia pede --texto e pelo menos um --fonte. ${USO}`)
  if (a.fontes.some(f => basename(f).toLowerCase() === 'voz-do-cliente.md')) {
    throw new Error('o marca/voz-do-cliente.md empresta palavra do cliente, nunca numero: avaliacao (inclusive de concorrente) nao prova preco, prazo nem resultado seu. Tire ele do --fonte')
  }
  return a
}

// PDF, Word, planilha e apresentacao: a assinatura do comeco do arquivo ou a extensao
const ASSINATURAS = [[0x25, 0x50, 0x44, 0x46], [0x50, 0x4b, 0x03, 0x04], [0xd0, 0xcf, 0x11, 0xe0], [0x7b, 0x5c, 0x72, 0x74, 0x66]]
const EXT_FORA = new Set(['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.odt', '.ods', '.odp', '.rtf', '.pages', '.numbers', '.key'])
const CONVERTER = 'Converta pra texto antes: abra o arquivo, copie o texto pra um .txt (planilha: salve como CSV) e passe esse arquivo no lugar dele'

function ler(cwd, caminho) {
  let b
  try {
    b = readFileSync(resolve(cwd, caminho))
  } catch (e) {
    throw new Error(`nao consegui ler ${caminho} (${e.code || e.message}): confira o caminho a partir da raiz do projeto`)
  }
  if (EXT_FORA.has(extname(caminho).toLowerCase()) || ASSINATURAS.some(a => a.every((x, k) => b[k] === x))) {
    throw new Error(`${caminho} e PDF, Word, planilha ou apresentacao, e a conferencia so le texto. ${CONVERTER}`)
  }
  let t = decodificar(b)
  if (t.includes(NUL)) throw new Error(`${caminho} nao parece texto (tem byte zero no meio). ${CONVERTER}`)
  const utf16 = (b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff)
  // Bloco de Notas antigo e CSV do Excel saem em Latin-1: o acento vira caractere trocado em UTF-8
  if (!utf16 && t.includes(SUBSTITUTO)) t = b.toString('latin1')
  return t
}

export function principal(argv, escrever = console.log, avisar = console.error, cwd = process.cwd(), hoje = new Date()) {
  try {
    const a = lerArgv(argv)
    const r = conferir(ler(cwd, a.texto), a.fontes.map(f => ler(cwd, f)), { hoje })
    escrever(mostrar(r, a.fontes))
    return r.fora.length || r.pendencias.length ? 1 : 0
  } catch (e) {
    avisar(`conferir-fonte: ${e.message}`)
    return 2
  }
}

// Compara os caminhos reais: chamado por juncao ou link (a ponte .agents/skills), o argv vem com o
// atalho e o import.meta.url ja resolvido, e a comparacao crua dava falso calado.
function chamadoDireto() {
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (chamadoDireto()) {
  try {
    process.exitCode = principal(process.argv.slice(2))
  } catch (e) {
    console.error(e.message)
    process.exitCode = 2
  }
}
