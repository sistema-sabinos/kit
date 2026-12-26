// Leitor do extrato em arquivo OFX (rodada 5.114), o plano B do Pluggy Passport. So le: devolve contas e
// lancamentos no formato do caderno, em centavos. Aceita o OFX antigo (SGML, tag sem fechamento) e o
// novo (XML), em UTF-8 ou Windows-1252.
// O FITID nao serve de chave: so vale dentro da conta, ha banco que repete entre meses e ha relato de
// numero novo a cada download. A chave e o conteudo, com a contagem dos iguais do mesmo dia.
import { createHash } from 'node:crypto'
import { ErroCaderno, normalizarTexto } from './caderno.mjs'

const hex = (texto, n) => createHash('sha256').update(texto).digest('hex').slice(0, n)
const falha = () => { throw new ErroCaderno('ofx-estranho') }

export function decodificar(buffer) {
  const cabecalho = buffer.subarray(0, 600).toString('latin1')
  if (/CHARSET:\s*1252/i.test(cabecalho) || /encoding="(windows-1252|iso-8859-1)"/i.test(cabecalho)) {
    // ha banco que declara 1252 e grava UTF-8: acento que fecha em UTF-8 estrito ganha
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer) } catch { return new TextDecoder('windows-1252').decode(buffer) }
  }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer) } catch { return new TextDecoder('windows-1252').decode(buffer) }
}

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
function texto(s) {
  return s
    .replace(/&(?:#(\d{1,7})|(amp|lt|gt|quot|apos|nbsp));/gi, (tudo, n, nome) => {
      if (nome) return ENTIDADES[nome.toLowerCase()]
      return Number(n) <= 0x10ffff ? String.fromCodePoint(Number(n)) : tudo
    })
    .replace(/[\p{Cc}\s]+/gu, ' ')
    .trim()
}

// Valor de uma tag simples: vai ate a proxima tag ou o fim da linha, com ou sem fechamento.
function campo(bloco, tag) {
  const m = new RegExp(`<${tag}>([^<\r\n]*)`, 'i').exec(bloco)
  return m ? texto(m[1]) : ''
}

// Trecho de um agregado (STMTRS, LEDGERBAL): esses sempre fecham, tambem no SGML.
function agregados(t, tag) {
  return [...t.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'gi'))].map(m => m[1])
}

function dia(s) {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(s)
  if (!m) return falha()
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  if (d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) return falha()
  return `${m[1]}-${m[2]}-${m[3]}`
}

// "-1234.56", "1.234,56", "1,234.56" e "+10": o ultimo separador seguido de 1 ou 2 digitos e o decimal.
export function centavosOfx(s) {
  const m = /^([+-]?)(\d[\d.,]*)$/.exec(String(s).replace(/\s/g, ''))
  if (!m) return falha()
  const dec = /[.,](\d{1,2})$/.exec(m[2])
  // zeros a direita da segunda casa ("10.5000") nao mudam o valor; outra terceira casa recusa
  const longo = /^(\d+)[.,](\d{2})0+$/.exec(m[2])
  let inteiro
  let casas
  if (longo) { inteiro = longo[1]; casas = longo[2] } else {
    casas = dec ? dec[1] : ''
    inteiro = dec ? m[2].slice(0, -dec[0].length) : m[2]
    if (/[.,]/.test(inteiro) && !/^\d{1,3}([.,]\d{3})+$/.test(inteiro)) return falha()
    // "1.234" sozinho pode ser mil ou tres casas: recusa em vez de adivinhar
    if (!dec && (inteiro.match(/[.,]/g) || []).length === 1) return falha()
    inteiro = inteiro.replace(/[.,]/g, '')
  }
  const c = Number(inteiro) * 100 + Number(casas.padEnd(2, '0'))
  if (!Number.isSafeInteger(c)) return falha()
  return m[1] === '-' && c !== 0 ? -c : c
}

export const idConta = (banco, agencia, numero) => 'ofx-' + hex(`${banco}|${agencia}|${numero}`, 12)

// Ha banco que escreve quem pagou dentro da descricao: "Pix recebido - NOME - documento - banco". O
// documento e a ancora: o nome e o pedaco logo antes dele. CPF mascarado da so o nome.
const DOCUMENTO = /^([0-9A-Z]{2}\.[0-9A-Z]{3}\.[0-9A-Z]{3}\/[0-9A-Z]{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2})$/
const MASCARADO = /^[^\s\w]{3}\.\d{3}\.\d{3}-[^\s\w]{2}$/
export function contraparteDaDescricao(descricao) {
  const partes = String(descricao).split(' - ').map(p => p.trim())
  const i = partes.findIndex(p => DOCUMENTO.test(p) || MASCARADO.test(p))
  if (i < 2 || !partes[i - 1]) return null
  return { nome: partes[i - 1], documento: MASCARADO.test(partes[i]) ? '' : partes[i].replace(/[^0-9A-Z]/g, '') }
}

export function chavesPorConteudo(lancamentos) {
  const vezes = new Map()
  return lancamentos.map(l => {
    const base = hex(`${l.data}|${l.centavos}|${normalizarTexto(l.descricao)}`, 16)
    const n = (vezes.get(base) || 0) + 1
    vezes.set(base, n)
    return { ...l, idOrigem: `ofx:${base}:${n}` }
  })
}

export function lerOfx(buffer) {
  const t = decodificar(buffer)
  if (!/<OFX>/i.test(t)) return falha()
  const blocos = agregados(t, 'STMTRS')
  // a hora em que o arquivo nasceu, pra saber qual de dois e o mais velho
  const geradoEm = (/^\d{8,14}/.exec(campo(t, 'DTSERVER')) || [''])[0].padEnd(14, '0').replace(/^0+$/, '')
  const gerado = /^\d{8}/.test(campo(t, 'DTSERVER')) ? dia(campo(t, 'DTSERVER')) : null
  if (!blocos.length) {
    if (/<CCSTMTRS>/i.test(t)) throw new ErroCaderno('ofx-de-cartao')
    return falha()
  }
  const contas = blocos.map(b => {
    const numero = campo(b, 'ACCTID')
    if (!numero) return falha()
    const lista = agregados(b, 'BANKTRANLIST')[0]
    if (lista === undefined) return falha()
    // no SGML o STMTTRN pode vir sem fechamento: cada um vai ate o proximo ou o fim da lista
    const lancamentos = lista.split(/<STMTTRN>/i).slice(1).map(x => {
      const memo = campo(x, 'MEMO')
      const nome = campo(x, 'NAME')
      const descricao = nome && memo && !normalizarTexto(memo).includes(normalizarTexto(nome)) ? `${nome} ${memo}` : memo || nome
      return { data: dia(campo(x, 'DTPOSTED')), centavos: centavosOfx(campo(x, 'TRNAMT')), descricao, fitid: campo(x, 'FITID') }
    })
    const inicio = dia(campo(lista, 'DTSTART'))
    const fim = dia(campo(lista, 'DTEND'))
    if (inicio > fim) return falha()
    // o periodo declarado pode ser menor que o dos lancamentos: vale o que cobre os dois
    const de = lancamentos.reduce((m, l) => (l.data < m ? l.data : m), inicio)
    const ultimo = lancamentos.reduce((m, l) => (l.data > m ? l.data : m), inicio)
    // arquivo baixado no meio do mes pode declarar o mes inteiro: ele so cobre ate o dia em que nasceu
    const cobre = gerado && gerado >= ultimo && gerado < fim ? gerado : fim
    const ate = ultimo > cobre ? ultimo : cobre
    const saldoBloco = agregados(b, 'LEDGERBAL')[0]
    const saldo = saldoBloco === undefined ? null : { centavos: centavosOfx(campo(saldoBloco, 'BALAMT')), em: dia(campo(saldoBloco, 'DTASOF')) }
    return { banco: campo(b, 'BANKID'), agencia: campo(b, 'BRANCHID'), numero, moeda: campo(b, 'CURDEF').toUpperCase() || 'BRL', de, ate, geradoEm, saldo, lancamentos }
  })
  return { contas }
}
