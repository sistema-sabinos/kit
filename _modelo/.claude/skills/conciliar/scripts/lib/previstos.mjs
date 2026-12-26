// O que era pra acontecer: conta anotada na mao, conta que veio do sistema da pessoa e pagamento do
// /caixa, todos no mesmo formato (rodada 5.114). Nada daqui fala com o banco nem abre o .env. Valor em
// centavos; texto de fora entra como dado, numa linha so e sem caractere de controle.
import { createHash, randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { readFileSync, existsSync } from 'node:fs'
import { lerCsv, montarCsv } from '../../../caixa/scripts/lib/csv.mjs'
import { centavos as lerReais } from '../../../caixa/scripts/lib/dinheiro.mjs'
import { dataValida } from '../../../caixa/scripts/lib/fatos.mjs'
import { carregar, saldo } from '../../../caixa/scripts/caixa.mjs'
import { centavosDoNumero, diaMais, gravarAtomico, protegerCelula, valorCsv } from '../../../extrato/scripts/lib/caderno.mjs'

export const COLUNAS_PREVISTOS = ['id', 'origem', 'id_origem', 'sentido', 'descricao', 'pessoa', 'documento', 'vencimento', 'pago_em', 'centavos', 'valor', 'situacao', 'forma']
export const SITUACOES = ['aberta', 'paga', 'parcial', 'cancelada']
const RESERVADOS = ['anotado', 'caixa']
export const DIAS_DEPOIS_DA_ENTREGA = 30

// Recado pronto pra pessoa; o conciliar.mjs imprime a mensagem e nada mais.
export class ErroPrevisto extends Error {}
const recusa = m => { throw new ErroPrevisto(m) }

export const pastaConciliacao = pasta => join(pasta, 'conciliacao')
const arquivo = pasta => join(pastaConciliacao(pasta), 'previstos.csv')
const hex = (texto, n) => createHash('sha256').update(texto).digest('hex').slice(0, n)
export const limpar = s => protegerCelula(String(s ?? '').replace(/[\p{Cc}\u2028\u2029]+/gu, ' ').replace(/ +/g, ' ').trim())
export const semAcento = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
export const limparDocumento = s => String(s ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase()

export function lerPrevistos(pasta) {
  if (!existsSync(arquivo(pasta))) return []
  const t = readFileSync(arquivo(pasta), 'utf8')
  const r = lerCsv(t)
  if (t.includes(String.fromCharCode(0xfffd)) || COLUNAS_PREVISTOS.some(c => !r.colunas.includes(c))) recusa('o arquivo previstos.csv foi salvo num formato que estraga ele: desfaca a mudanca feita no Excel')
  return r.linhas.map(l => {
    if (!/^\d+$/.test(l.centavos) || !dataValida(l.vencimento)) recusa(`previstos.csv: linha ${l.id} estragada`)
    return { id: l.id, origem: l.origem, idOrigem: l.id_origem, sentido: l.sentido, descricao: l.descricao, pessoa: l.pessoa, documento: l.documento, vencimento: l.vencimento, pagoEm: l.pago_em, centavos: Number(l.centavos), situacao: l.situacao, forma: l.forma }
  })
}

export function gravarPrevistos(pasta, lista) {
  gravarAtomico(arquivo(pasta), montarCsv(COLUNAS_PREVISTOS, lista.map(p => ({
    id: p.id, origem: p.origem, id_origem: p.idOrigem, sentido: p.sentido, descricao: p.descricao, pessoa: p.pessoa, documento: p.documento,
    vencimento: p.vencimento, pago_em: p.pagoEm, centavos: String(p.centavos), valor: valorCsv(p.centavos), situacao: p.situacao, forma: p.forma,
  }))))
}

// Mesmo dia n meses depois; dia que nao existe no mes cai no ultimo (31/01 vira 28/02).
export function maisMeses(dia, n) {
  const [a, m, d] = dia.split('-').map(Number)
  const total = a * 12 + (m - 1) + n
  const ano = Math.floor(total / 12)
  const mes = total % 12
  const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate()
  const p = x => String(x).padStart(2, '0')
  return `${ano}-${p(mes + 1)}-${p(Math.min(d, ultimo))}`
}

export function anotar(pasta, o, { meses = 1 } = {}) {
  if (o.sentido !== 'pagar' && o.sentido !== 'receber') recusa('diga se e pra pagar ou receber')
  if (!limpar(o.descricao)) recusa('falta a descricao da conta')
  if (!dataValida(o.vencimento || '')) recusa('o vencimento tem de ser AAAA-MM-DD')
  const valor = lerReais(o.valor)
  if (valor === null || valor <= 0) recusa('o valor tem de ser em reais e maior que zero')
  if (!Number.isInteger(meses) || meses < 1 || meses > 60) recusa('os meses vao de 1 a 60')
  const lista = lerPrevistos(pasta)
  const usados = new Set(lista.map(p => p.id))
  const novos = []
  for (let n = 0; n < meses; n++) {
    let id
    do { id = 'a-' + randomBytes(3).toString('hex') } while (usados.has(id))
    usados.add(id)
    novos.push({ id, origem: 'anotado', idOrigem: '', sentido: o.sentido, descricao: limpar(o.descricao), pessoa: limpar(o.pessoa), documento: limparDocumento(o.documento), vencimento: maisMeses(o.vencimento, n), pagoEm: '', centavos: valor, situacao: 'aberta', forma: '' })
  }
  gravarPrevistos(pasta, [...lista, ...novos])
  return novos
}

export function tirar(pasta, id) {
  const lista = lerPrevistos(pasta)
  const p = lista.find(x => x.id === id)
  if (!p) recusa(`nao achei a conta ${id}`)
  if (p.origem !== 'anotado') recusa(`a conta ${id} veio do ${p.origem}: mude la e importe de novo`)
  gravarPrevistos(pasta, lista.filter(x => x !== p))
  return p
}

function conferirConta(c, i, { de, ate }) {
  const onde = `conta ${i + 1}`
  const ruim = (campo, porque) => recusa(`${onde}, ${campo}: ${porque}. Nada foi importado.`)
  if (!c || typeof c !== 'object') ruim('linha', 'ilegivel')
  const id = typeof c.id === 'number' ? String(c.id) : limpar(c.id)
  if (!id) ruim('id', 'faltando')
  if (c.sentido !== 'pagar' && c.sentido !== 'receber') ruim('sentido', 'tem de ser pagar ou receber')
  const pagoEm = c.pago_em || ''
  if (pagoEm && !dataValida(pagoEm)) ruim('pago_em', 'data ilegivel')
  const vencimento = c.vencimento || pagoEm
  if (!dataValida(vencimento)) ruim('vencimento', 'data ilegivel ou faltando')
  if (vencimento < de || vencimento > ate) ruim('vencimento', `${vencimento} fora do periodo de ${de} a ${ate}`)
  let valor
  try { valor = centavosDoNumero(c.valor) } catch { ruim('valor', 'tem de ser numero com ate 2 casas') }
  if (valor <= 0) ruim('valor', 'tem de ser maior que zero')
  const situacao = c.situacao || (pagoEm ? 'paga' : 'aberta')
  if (!SITUACOES.includes(situacao)) ruim('situacao', `tem de ser ${SITUACOES.join(', ')}`)
  return { idOrigem: id, sentido: c.sentido, descricao: limpar(c.descricao), pessoa: limpar(c.pessoa), documento: limparDocumento(c.documento), vencimento, pagoEm, centavos: valor, situacao, forma: semAcento(limpar(c.forma)) }
}

// Uma linha ruim recusa tudo: metade de um sistema importado parece inteiro, e a conta sai errada calada.
export function importarSistema(pasta, objeto) {
  const o = objeto && typeof objeto === 'object' ? objeto : {}
  const sistema = semAcento(o.sistema).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  if (!sistema || RESERVADOS.includes(sistema)) recusa('falta o nome do sistema')
  if (!dataValida(o.de || '') || !dataValida(o.ate || '') || o.de > o.ate) recusa('falta o periodo que o arquivo cobre (de e ate, em AAAA-MM-DD)')
  if (!Array.isArray(o.contas)) recusa('falta a lista de contas')
  const vindas = o.contas.map((c, i) => conferirConta(c, i, o))
  const chave = c => `${c.sentido}|${c.idOrigem}`
  const porChave = new Map()
  vindas.forEach((c, i) => {
    if (porChave.has(chave(c))) recusa(`conta ${i + 1}: id ${c.idOrigem} repetido no arquivo. Nada foi importado.`)
    porChave.set(chave(c), c)
  })
  const r = { sistema, novos: 0, mudados: 0, sairam: 0, quantidade: vindas.length, totalPagar: 0, totalReceber: 0 }
  for (const c of vindas) if (c.situacao !== 'cancelada') r[c.sentido === 'pagar' ? 'totalPagar' : 'totalReceber'] += c.centavos
  const lista = lerPrevistos(pasta).map(p => {
    if (p.origem !== sistema) return p
    const c = porChave.get(chave(p))
    if (c) {
      porChave.delete(chave(p))
      if (Object.keys(c).every(k => c[k] === p[k])) return p
      r.mudados++
      return { ...p, ...c }
    }
    if (p.situacao === 'saiu' || p.vencimento < o.de || p.vencimento > o.ate) return p
    r.sairam++
    return { ...p, situacao: 'saiu' }
  })
  for (const c of porChave.values()) {
    lista.push({ id: 's-' + hex(`${sistema}|${chave(c)}`, 10), origem: sistema, ...c })
    r.novos++
  }
  gravarPrevistos(pasta, lista)
  return r
}

function dataDaPlanilha(s) {
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s)
  return br ? `${br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}` : s
}

// Planilha com o mapa de colunas confirmado pela pessoa, no formato do importarSistema. mapa:
// { sistema, de?, ate?, sentido: 'pagar' | 'receber' | 'sinal' | { coluna, pagar: [], receber: [] },
//   colunas: { vencimento, valor, descricao, pessoa, ... }, situacoes: { "Pago": "paga" } }
export function lerPlanilha(texto, mapa) {
  if (texto.includes(String.fromCharCode(0xfffd))) recusa('a planilha foi salva num formato que estraga acento: salve de novo como "CSV UTF-8"')
  const { colunas, linhas } = lerCsv(texto)
  const nome = c => String(c).trim().toLowerCase()
  const cols = (mapa && mapa.colunas) || {}
  if (!cols.valor || !(cols.vencimento || cols.pago_em)) recusa('o mapa precisa dizer qual coluna e o valor e qual e a data')
  const usadas = [...Object.values(cols), ...(mapa.sentido && mapa.sentido.coluna ? [mapa.sentido.coluna] : [])]
  const faltam = usadas.filter(c => !colunas.includes(nome(c)))
  if (faltam.length) recusa(`a planilha nao tem a coluna ${faltam.join(', ')}`)
  const situacoes = new Map(Object.entries(mapa.situacoes || {}).map(([k, v]) => [semAcento(k), v]))
  const vezes = new Map()
  const contas = linhas.map((l, i) => {
    const onde = `linha ${i + 2} da planilha`
    const v = campo => (cols[campo] ? l[nome(cols[campo])] ?? '' : '')
    const valor = lerReais(v('valor'))
    if (valor === null) recusa(`${onde}: valor "${limpar(v('valor'))}" ilegivel. Nada foi importado.`)
    let sentido = mapa.sentido
    if (sentido === 'sinal') sentido = valor < 0 ? 'pagar' : 'receber'
    else if (sentido && typeof sentido === 'object') {
      const x = semAcento(l[nome(sentido.coluna)])
      const eh = lista => (lista || []).some(y => semAcento(y) === x)
      if (eh(sentido.pagar) === eh(sentido.receber)) recusa(`${onde}: "${limpar(l[nome(sentido.coluna)])}" nao diz se e pra pagar ou receber. Nada foi importado.`)
      sentido = eh(sentido.pagar) ? 'pagar' : 'receber'
    }
    let situacao = ''
    if (v('situacao')) {
      situacao = situacoes.get(semAcento(v('situacao'))) || semAcento(v('situacao'))
      if (!SITUACOES.includes(situacao)) recusa(`${onde}: situacao "${limpar(v('situacao'))}" sem par no mapa. Nada foi importado.`)
    }
    const c = { sentido, vencimento: dataDaPlanilha(v('vencimento')), pago_em: dataDaPlanilha(v('pago_em')), valor: Math.abs(valor) / 100, situacao }
    for (const k of ['descricao', 'pessoa', 'documento', 'forma']) c[k] = v(k)
    if (cols.id) c.id = v('id')
    else {
      const base = hex([sentido, c.vencimento || c.pago_em, valor, semAcento(c.descricao), semAcento(c.pessoa)].join('|'), 12)
      vezes.set(base, (vezes.get(base) || 0) + 1)
      c.id = `${base}-${vezes.get(base)}`
    }
    return c
  })
  const datas = contas.map(c => c.vencimento || c.pago_em).sort()
  return { sistema: mapa.sistema || 'planilha', de: mapa.de || datas[0], ate: mapa.ate || datas[datas.length - 1], contas }
}

// O /caixa segue dono do que e dele: aqui so se le, na hora.
export function previstosDoCaixa(raiz) {
  const dados = carregar(raiz)
  const porId = new Map(dados.pedidos.map(p => [p.id, p]))
  const vezes = new Map()
  const pagos = dados.pagamentos.map(x => {
    const p = porId.get(x.pedido) || { cliente: '', item: '' }
    const base = `${x.pedido}|${x.data}|${x.centavos}|${semAcento(x.forma)}`
    vezes.set(base, (vezes.get(base) || 0) + 1)
    return {
      id: 'c-' + hex(`${base}|${vezes.get(base)}`, 10), origem: 'caixa', idOrigem: x.pedido, sentido: x.centavos > 0 ? 'receber' : 'pagar', descricao: limpar(p.item), pessoa: limpar(p.cliente), documento: '',
      vencimento: x.data, pagoEm: x.data, centavos: Math.abs(x.centavos), situacao: 'paga', forma: semAcento(x.forma),
    }
  }).filter(p => p.centavos > 0)
  const abertos = dados.pedidos.filter(p => p.situacao !== 'cancelado').map(p => ({ pedido: p.id, pessoa: limpar(p.cliente), descricao: limpar(p.item), falta: saldo(dados, p).falta, de: p.data, ate: diaMais(p.entrega, DIAS_DEPOIS_DA_ENTREGA) })).filter(p => p.falta > 0)
  return { pagos, abertos }
}
