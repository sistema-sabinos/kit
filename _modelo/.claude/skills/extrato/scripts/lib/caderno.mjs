// Motor do caderno do /extrato (rodada 5.100, D5 a D9). Nao sabe de onde veio o lancamento: o
// adaptador do Pluggy normaliza e o mesmo motor recebe o extrato em arquivo depois. Dinheiro
// sempre em centavos inteiros; nenhum numero do caderno sai da IA.
// Caderno: uma linha por lancamento confirmado (POSTED), chave conta + id_origem. Correcao na
// fonte vira linha nova de ajuste (tipo correcao, com a diferenca), e a linha antiga nunca se
// reescreve: o valor de hoje de um lancamento e a soma das linhas dele.
// Conferencia (portao de saldo): saldo do banco = saldo inicial + soma do caderno da conta. O saldo
// inicial sai da primeira sincronizacao; se o banco conta o pendente no saldo, a diferenca e
// exatamente a variacao dos pendentes desde a primeira, e isso tambem fecha.
import { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { lerCsv, montarCsv } from '../../../caixa/scripts/lib/csv.mjs'
import { paraCsv, reais } from '../../../caixa/scripts/lib/dinheiro.mjs'

export const COLUNAS = ['conta', 'tipo', 'id_origem', 'origem', 'data', 'centavos', 'valor', 'descricao', 'importado_em']
export const COLUNAS_REGRAS = ['texto', 'categoria']
export const COLUNAS_CONTRAPARTES = ['conta', 'id_origem', 'nome', 'documento']
const DATA = /^\d{4}-\d{2}-\d{2}$/
const FMT_SP = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })

export class ErroCaderno extends Error {
  constructor(palavra) {
    super(palavra)
    this.name = 'ErroCaderno'
    this.palavra = palavra
  }
}

// Numero do JSON em centavos pelo texto dele, sem multiplicar float: 0.1 vira 10, -212.45 vira
// -21245. Mais de 2 casas, notacao cientifica ou nao numero: recusa.
export function centavosDoNumero(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new ErroCaderno('valor-estranho')
  const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(n))
  if (!m) throw new ErroCaderno('valor-com-mais-de-2-casas')
  const c = Number(m[2]) * 100 + Number((m[3] || '').padEnd(2, '0'))
  if (!Number.isSafeInteger(c)) throw new ErroCaderno('valor-estranho')
  return m[1] && c !== 0 ? -c : c
}

// Valor pro Excel em portugues, com o sinal fora: o paraCsv da caixa so trata positivo.
export function valorCsv(c) {
  return (c < 0 ? '-' : '') + paraCsv(Math.abs(c))
}

// A Pluggy manda o dia do lancamento como meia-noite UTC ("2026-12-01T00:00:00.000Z"): converter
// pro horario de Brasilia jogaria pro dia anterior, entao vale o dia escrito. Com hora de verdade,
// o dia e o de Brasilia.
export function dataDoLancamento(texto) {
  if (typeof texto !== 'string') throw new ErroCaderno('data-estranha')
  if (DATA.test(texto)) return texto
  if (/^\d{4}-\d{2}-\d{2}T00:00:00(\.0+)?Z$/.test(texto)) return texto.slice(0, 10)
  const d = new Date(texto)
  if (Number.isNaN(d.getTime())) throw new ErroCaderno('data-estranha')
  return FMT_SP.format(d)
}

export function normalizarTexto(s) {
  return String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

// Celula que comeca com = + - @ vira formula no Excel; o apostrofo faz o Excel ler como texto. Sem
// espaco nas pontas, como o leitor de CSV devolve: a descricao gravada e a buscada se comparam.
export function protegerCelula(s) {
  const t = String(s ?? '').replace(/[\r\n]+/g, ' ').trim()
  return /^[=+\-@\t]/.test(t) ? `'${t}` : t
}

// Transacao da Pluggy (conta corrente) no formato do motor.
export function normalizarPluggy(t, conta) {
  if (!t || typeof t.id !== 'string' || !t.id) throw new ErroCaderno('lancamento-sem-id')
  return {
    conta: conta.id,
    origem: 'pluggy',
    idOrigem: t.id,
    data: dataDoLancamento(t.date),
    centavos: centavosDoNumero(t.amount),
    moeda: t.currencyCode || conta.currencyCode || 'desconhecida',
    descricao: t.description || t.descriptionRaw || '',
    status: t.status,
  }
}

// Quem recebeu (saida) ou quem pagou (entrada), quando o banco conta. Opcional na Pluggy: varia por
// banco e por operacao, entao a falta e normal. O documento sai so com letra e numero.
export function contraparteDaPluggy(t) {
  const p = t && t.paymentData && (t.amount < 0 ? t.paymentData.receiver : t.paymentData.payer)
  if (!p || typeof p !== 'object') return null
  const doc = p.documentNumber && typeof p.documentNumber === 'object' ? p.documentNumber.value : p.documentNumber
  const nome = protegerCelula(typeof p.name === 'string' ? p.name : '')
  const documento = typeof doc === 'string' ? doc.replace(/[^0-9A-Za-z]/g, '').toUpperCase() : ''
  return nome || documento ? { nome, documento } : null
}

// Janela de cada conta (5.114): quando a mesma conta troca de fonte ou volta com outro identificador,
// a velha vale ate um dia (ate) e a nova a partir do seguinte (desde). Cada dia conta uma vez so.
export function naJanela(conta, dia) {
  return !conta || !((conta.desde && dia < conta.desde) || (conta.ate && dia > conta.ate))
}
export const linhasValidas = (linhas, contas) => linhas.filter(l => !(contas[l.conta] && contas[l.conta].fora) && naJanela(contas[l.conta], l.data))

function linha(tipo, l, centavos, importadoEm) {
  return { conta: l.conta, tipo, id_origem: l.idOrigem, origem: l.origem, data: l.data, centavos: String(centavos), valor: valorCsv(centavos), descricao: protegerCelula(l.descricao), importado_em: importadoEm }
}

// Valor de hoje de cada lancamento de uma conta: soma das linhas (lancamento + correcoes). Com
// periodo, so as linhas com data em [de, antes): um lancamento que o banco mudou de mes sai de um
// e entra no outro.
export function valoresPorLancamento(linhas, conta, { de = '', antes = '9999-99-99' } = {}) {
  const m = new Map()
  for (const l of linhas) {
    if (l.conta !== conta || l.data < de || l.data >= antes) continue
    const atual = m.get(l.id_origem)
    // a ultima linha diz onde o lancamento esta hoje (data e descricao); o valor e a soma
    if (atual) { atual.centavos += Number(l.centavos); atual.data = l.data; atual.descricao = l.descricao }
    else m.set(l.id_origem, { centavos: Number(l.centavos), data: l.data, descricao: l.descricao, origem: l.origem })
  }
  return m
}

export function somaDaConta(linhas, conta) {
  let s = 0
  for (const l of linhas) if (l.conta === conta) s += Number(l.centavos)
  return s
}

// Junta os lancamentos buscados de UMA conta no periodo [de, ate] ao caderno.
export function importar(existentes, lancamentos, { conta, de, ate, importadoEm }) {
  if (!DATA.test(de) || !DATA.test(ate)) throw new ErroCaderno('periodo-estranho')
  const antes = valoresPorLancamento(existentes, conta)
  const novas = []
  const vistos = new Set()
  const r = { novos: 0, correcoes: 0, sumidos: 0, repetidosNaFonte: 0, outroStatus: 0, pendentes: 0 }
  for (const t of lancamentos) {
    if (t.conta !== conta) throw new ErroCaderno('conta-trocada')
    if (t.status === 'PENDING') { r.pendentes += t.centavos; continue }
    if (t.status !== 'POSTED') { r.outroStatus++; continue }
    if (vistos.has(t.idOrigem)) { r.repetidosNaFonte++; continue }
    vistos.add(t.idOrigem)
    const atual = antes.get(t.idOrigem)
    if (!atual) { novas.push(linha('lancamento', t, t.centavos, importadoEm)); r.novos++; continue }
    // o banco mudou valor, dia ou descricao: estorna o que estava (no dia e com a descricao de antes)
    // e lanca o de agora, as duas como correcao; a linha antiga fica
    const mudou = atual.centavos !== t.centavos || (atual.centavos !== 0 && (atual.data !== t.data || atual.descricao !== protegerCelula(t.descricao)))
    if (!mudou) continue
    if (atual.centavos !== 0) novas.push(linha('correcao', { ...t, data: atual.data, descricao: atual.descricao }, -atual.centavos, importadoEm))
    if (t.centavos !== 0) novas.push(linha('correcao', t, t.centavos, importadoEm))
    r.correcoes++
  }
  // sumiu da fonte dentro do periodo buscado: estorna com ajuste, sem apagar a linha antiga
  for (const [id, a] of antes) {
    if (vistos.has(id) || a.centavos === 0 || a.data < de || a.data > ate) continue
    novas.push(linha('correcao', { conta, idOrigem: id, origem: a.origem, data: a.data, descricao: a.descricao }, -a.centavos, importadoEm))
    r.sumidos++
  }
  return { linhas: [...existentes, ...novas], novas, ...r }
}

// Portao de saldo. ancora = { saldoInicial, pendentesNaPrimeira, pendenteNoSaldo } em centavos.
// O saldo inicial sai da primeira busca (saldo do banco menos o que entrou no caderno). Se o banco
// conta o pendente no saldo, esse saldo inicial carrega o pendente daquela busca (achado da comum):
// quando os pendentes mudam, a conta descobre o jeito do banco, corrige o saldo inicial e passa a
// conferir sempre do mesmo jeito. Devolve o status e a ancora de agora (saldoInicial, pendenteNoSaldo).
export function conferir(ancora, somaConta, saldoBanco, pendentesAgora) {
  const p0 = ancora.pendentesNaPrimeira || 0
  if (ancora.pendenteNoSaldo === true || ancora.pendenteNoSaldo === false) {
    const esperado = ancora.saldoInicial + somaConta + (ancora.pendenteNoSaldo ? pendentesAgora : 0)
    const diferenca = saldoBanco - esperado
    const ok = ancora.pendenteNoSaldo ? 'conferido-com-pendentes' : 'conferido'
    return { status: diferenca === 0 ? ok : 'divergente', esperado, diferenca, saldoInicial: ancora.saldoInicial, pendenteNoSaldo: ancora.pendenteNoSaldo }
  }
  // jeito do banco ainda desconhecido: testa os dois
  const semPendente = ancora.saldoInicial + somaConta
  const comPendente = ancora.saldoInicial - p0 + somaConta + pendentesAgora
  const fechaSem = saldoBanco === semPendente
  const fechaCom = saldoBanco === comPendente
  if (fechaSem && fechaCom) return { status: 'conferido', esperado: semPendente, diferenca: 0, saldoInicial: ancora.saldoInicial }
  if (fechaSem) return { status: 'conferido', esperado: semPendente, diferenca: 0, saldoInicial: ancora.saldoInicial, pendenteNoSaldo: false }
  if (fechaCom) return { status: 'conferido-com-pendentes', esperado: comPendente, diferenca: 0, saldoInicial: ancora.saldoInicial - p0, pendenteNoSaldo: true }
  return { status: 'divergente', esperado: semPendente, diferenca: saldoBanco - semPendente, saldoInicial: ancora.saldoInicial }
}

export function aplicarRegras(descricao, regras) {
  const d = normalizarTexto(descricao)
  for (const r of regras) if (r.texto && d.includes(normalizarTexto(r.texto))) return r.categoria
  return null
}

export function proximoMes(mes) {
  const [a, m] = mes.split('-').map(Number)
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`
}

// AAAA-MM-DD de n dias depois (negativo, antes), montado pelas partes (nunca corta data em UTC)
export function diaMais(dia, n) {
  const d = new Date(dia + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  const p = x => String(x).padStart(2, '0')
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`
}

// Resumo de um mes (AAAA-MM). contas: { id: { apelido, dono } }; estado: { contas: { id: { inicio,
// saldoInicial, ultimaConferencia } } }. Recusa com conta aberta ou mes antes do caderno.
export function resumoDoMes(linhas, { contas, estado, regras, mes }) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw new ErroCaderno('mes-estranho')
  const ini = `${mes}-01`
  const fim = `${proximoMes(mes)}-01`
  const avisos = []
  const porConta = []
  const categorias = new Map()
  let semCategoria = 0
  for (const id of Object.keys(contas).sort()) {
    const c = contas[id]
    if (c.fora) { avisos.push(`conta ${c.apelido || id} fora do caderno: ${c.fora}`); continue }
    if (c.dono !== 'empresa' && c.dono !== 'pessoal') { avisos.push(`conta ${c.apelido || id} sem dono marcado: fora do resumo`); continue }
    // a conta fora da janela neste mes foi trocada por outra: nao entra nem recusa
    if ((c.ate && ini > c.ate) || (c.desde && fim <= c.desde)) continue
    const est = estado.contas && estado.contas[id]
    if (!est) { avisos.push(`conta ${c.apelido || id} nunca sincronizada: fora do resumo`); continue }
    const conf = est.ultimaConferencia || {}
    const nome = c.apelido || id
    if (c.confirmar) return { recusa: 'conta-a-confirmar', conta: nome, id }
    const iniConta = c.desde && c.desde > ini ? c.desde : ini
    const fimConta = c.ate && diaMais(c.ate, 1) < fim ? diaMais(c.ate, 1) : fim
    if (conf.status === 'divergente') return { recusa: 'conta-aberta', conta: nome }
    if (iniConta < est.inicio) return { recusa: 'antes-do-caderno', conta: nome, inicio: est.inicio }
    // mes que comeca depois da ultima busca nao tem nada conferido (achado da comum)
    if (ini > est.ultimaSincronizacao) return { recusa: 'depois-da-sincronizacao', conta: nome, ate: est.ultimaSincronizacao }
    // extrato em arquivo sem saldo (5.114): entrou e saiu valem; comeco e fim ninguem sabe
    const semSaldo = est.saldoInicial === null
    let saldoInicialMes = semSaldo ? 0 : est.saldoInicial
    for (const l of linhas) if (l.conta === id && l.data < iniConta) saldoInicialMes += Number(l.centavos)
    let entradas = 0
    let saidas = 0
    for (const v of valoresPorLancamento(linhas, id, { de: iniConta, antes: fimConta }).values()) {
      if (v.centavos === 0) continue
      if (v.centavos > 0) entradas += v.centavos
      else saidas += v.centavos
      const cat = aplicarRegras(v.descricao, regras)
      if (!cat) semCategoria++
      const k = cat || 'sem categoria'
      categorias.set(k, (categorias.get(k) || 0) + v.centavos)
    }
    if (est.pendenteNoSaldo === undefined && est.pendentesNaPrimeira) avisos.push(`o saldo da ${nome} pode estar ${reais(est.pendentesNaPrimeira)} fora: havia lancamento pendente na primeira busca, e so a proxima mudanca nos pendentes mostra se o banco conta o pendente no saldo`)
    // mes ainda em andamento: os numeros vao ate a ultima busca
    const ultimoDia = diaMais(fimConta, -1)
    const item = { id, apelido: nome, dono: c.dono, saldoInicial: semSaldo ? null : saldoInicialMes, entradas, saidas, saldoFinal: semSaldo ? null : saldoInicialMes + entradas + saidas, conferencia: conf.status || 'primeira', ate: est.ultimaSincronizacao < ultimoDia ? est.ultimaSincronizacao : null }
    // banco que conta o pendente no saldo: no mes da ultima busca, o numero do banco e o do caderno
    // diferem pelo pendente, e o resumo diz os dois (2a volta da comum)
    const pend = conf.pendentes || 0
    if (est.pendenteNoSaldo === true && pend !== 0 && est.ultimaSincronizacao >= ini && est.ultimaSincronizacao < fim) item.pendentesNoBanco = pend
    porConta.push(item)
  }
  const cats = [...categorias.entries()].map(([categoria, centavos]) => ({ categoria, centavos })).sort((a, b) => a.centavos - b.centavos || a.categoria.localeCompare(b.categoria))
  return { mes, porConta, categorias: cats, semCategoria, avisos }
}

// Lancamentos sem categoria, agrupados pela descricao, os de maior valor primeiro.
export function semRegra(linhas, regras, { mes } = {}) {
  const grupos = new Map()
  const contasVistas = new Set(linhas.map(l => l.conta))
  for (const conta of contasVistas) {
    const periodo = mes ? { de: `${mes}-01`, antes: `${proximoMes(mes)}-01` } : {}
    for (const v of valoresPorLancamento(linhas, conta, periodo).values()) {
      if (v.centavos === 0 || aplicarRegras(v.descricao, regras)) continue
      const k = normalizarTexto(v.descricao) || '(sem descricao)'
      const g = grupos.get(k) || { descricao: k, vezes: 0, centavos: 0 }
      g.vezes++
      g.centavos += v.centavos
      grupos.set(k, g)
    }
  }
  return [...grupos.values()].sort((a, b) => Math.abs(b.centavos) - Math.abs(a.centavos) || a.descricao.localeCompare(b.descricao))
}

// ---- arquivos (gravacao atomica: temporario e rename) ----

export function gravarAtomico(caminho, texto) {
  mkdirSync(dirname(caminho), { recursive: true })
  const tmp = `${caminho}.tmp.${process.pid}`
  writeFileSync(tmp, texto)
  renameSync(tmp, caminho)
}

function lerCsvExigindo(caminho, colunas) {
  if (!existsSync(caminho)) return []
  const texto = readFileSync(caminho, 'utf8')
  if (texto.includes(String.fromCharCode(0xfffd))) throw new ErroCaderno('csv-estragado')
  const r = lerCsv(texto)
  if (colunas.some(c => !r.colunas.includes(c))) throw new ErroCaderno('csv-sem-coluna')
  return r.linhas
}

export const arquivos = pasta => ({
  caderno: join(pasta, 'caderno.csv'),
  regras: join(pasta, 'regras.csv'),
  estado: join(pasta, 'estado.json'),
  contas: join(pasta, 'contas.json'),
  contrapartes: join(pasta, 'contrapartes.csv'),
  bruto: join(pasta, 'bruto'),
})

export function lerCaderno(pasta) {
  const linhas = lerCsvExigindo(arquivos(pasta).caderno, COLUNAS)
  for (const l of linhas) if (!/^-?\d+$/.test(l.centavos) || !DATA.test(l.data)) throw new ErroCaderno('caderno-estragado')
  return linhas
}

export const gravarCaderno = (pasta, linhas) => gravarAtomico(arquivos(pasta).caderno, montarCsv(COLUNAS, linhas))
export const lerRegras = pasta => lerCsvExigindo(arquivos(pasta).regras, COLUNAS_REGRAS)
export const gravarRegras = (pasta, regras) => gravarAtomico(arquivos(pasta).regras, montarCsv(COLUNAS_REGRAS, regras))

// Mapa 'conta|id_origem' -> { nome, documento }. Projeto de antes da 5.114 nao tem o arquivo: mapa vazio.
export function lerContrapartes(pasta) {
  return new Map(lerCsvExigindo(arquivos(pasta).contrapartes, COLUNAS_CONTRAPARTES).map(l => [`${l.conta}|${l.id_origem}`, { nome: l.nome, documento: l.documento }]))
}
export function gravarContrapartes(pasta, mapa) {
  const linhas = [...mapa].map(([k, v]) => ({ conta: k.slice(0, k.indexOf('|')), id_origem: k.slice(k.indexOf('|') + 1), ...v }))
  gravarAtomico(arquivos(pasta).contrapartes, montarCsv(COLUNAS_CONTRAPARTES, linhas))
}

export function lerJson(caminho, padrao) {
  if (!existsSync(caminho)) return padrao
  try { return JSON.parse(readFileSync(caminho, 'utf8')) } catch { throw new ErroCaderno('json-estragado') }
}

export const gravarJson = (caminho, obj) => gravarAtomico(caminho, JSON.stringify(obj, null, 2) + '\n')
