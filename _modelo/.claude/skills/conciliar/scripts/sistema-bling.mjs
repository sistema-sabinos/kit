#!/usr/bin/env node
// Contas a pagar e a receber do Bling pro /conciliar (rodada 5.115). So leitura: a funcao que fala com o
// Bling aqui dentro nem recebe metodo, e sai sempre GET. O acesso (chave e renovacao) e do pacote de
// marketplace, carregado na hora. Imprime uma palavra de resultado e contagens: mensagem do Bling, nome,
// valor e chave nunca saem.
// Uso: node sistema-bling.mjs AAAA-MM [--uma-a-uma "<canal>"]... [--raiz <pasta do projeto>]
//   grava dados/extrato/conciliacao/entrada/bling.json; depois, conciliar.mjs importar <esse arquivo>
//   --uma-a-uma: nesse canal cada venda cai sozinha na conta (loja propria), entao ela se confere uma por uma
// Saida: 0 certo; 1 nao deu (nada gravado, o arquivo de antes fica); 2 erro de uso.
import { realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dataValida } from '../../caixa/scripts/lib/fatos.mjs'
import { centavosDoNumero, diaMais, gravarAtomico } from '../../extrato/scripts/lib/caderno.mjs'
import { RAIZ_PADRAO, backupFechado, pastaExtrato } from '../../extrato/scripts/extrato.mjs'
import { JANELA_PARTE } from './lib/motor.mjs'
import { limpar, maisMeses, pastaConciliacao, semAcento } from './lib/previstos.mjs'

export const LIMITE = 100
export const TETO_PAGINAS = 200
export const PAUSA_MS = 350 // o Bling aceita 3 pedidos por segundo
// 7 e "confirmado", que a documentacao nao explica: aberta afirma menos que paga
const SITUACAO = { 1: 'aberta', 2: 'paga', 3: 'parcial', 4: 'cancelada', 5: 'cancelada', 6: 'parcial', 7: 'aberta' }
const FORMA = { 1: 'dinheiro', 3: 'cartao', 4: 'cartao' }

// palavra: o que se imprime. onde: nome fixo daqui, nunca texto que veio do Bling.
export class ErroBling extends Error {
  constructor(palavra, onde = '') { super(palavra); this.palavra = palavra; this.onde = onde }
}
const estranha = onde => { throw new ErroBling('resposta-estranha', onde) }

// O mes pedido e os dias em volta em que o motor ainda procura pagamento em partes.
export function periodo(mes) {
  return { de: diaMais(`${mes}-01`, -JANELA_PARTE), ate: diaMais(maisMeses(`${mes}-01`, 1), JANELA_PARTE - 1) }
}

function palavraDoErro(e, onde) {
  if (e instanceof ErroBling) return e
  if (e && e.status === 403) return new ErroBling('sem-permissao', onde)
  const m = String((e && e.message) || '')
  if ((e && e.status === 401) || /autorizacao do Bling venceu/.test(m)) return new ErroBling('acesso-vencido')
  if (/^falta BLING_/.test(m)) return new ErroBling('falta-chave')
  return new ErroBling('erro-bling', onde)
}

export async function lerBling({ req, mes, umaAUma = [], pausaMs = PAUSA_MS }) {
  const { de, ate } = periodo(mes)
  const avisos = { canais: new Map(), semValor: 0, semData: 0 }
  let ultima = 0
  const get = async (onde, caminho, query) => {
    const espera = ultima + pausaMs - Date.now()
    if (espera > 0) await new Promise(r => setTimeout(r, espera))
    ultima = Date.now()
    try { return await req('GET', caminho, { query }) } catch (e) {
      if (e && e.status === 404) return null
      throw palavraDoErro(e, onde)
    }
  }
  const todas = async (onde, caminho, query) => {
    const lista = []
    for (let pagina = 1; pagina <= TETO_PAGINAS; pagina++) {
      const r = await get(onde, caminho, { ...query, pagina, limite: LIMITE })
      if (!r || !Array.isArray(r.data)) estranha(onde)
      lista.push(...r.data)
      if (r.data.length < LIMITE) return lista
    }
    return estranha(onde)
  }
  const um = async (onde, caminho) => { const r = await get(onde, caminho); return (r && r.data) || null }

  // Cada lado filtra a data de um jeito. O de receber ignora calado o nome de filtro do de pagar e devolve
  // o que foi emitido no ultimo ano: por isso toda conta e conferida contra o periodo.
  const brutas = {
    pagar: await todas('contas a pagar', '/contas/pagar', { dataVencimentoInicial: de, dataVencimentoFinal: ate }),
    receber: await todas('contas a receber', '/contas/receber', { tipoFiltroData: 'V', dataInicial: de, dataFinal: ate }),
  }
  for (const [lado, lista] of Object.entries(brutas)) {
    if (lista.some(c => !c || !c.id || !dataValida(c.vencimento || '') || c.vencimento < de || c.vencimento > ate)) estranha(`contas a ${lado}`)
    if (new Set(lista.map(c => c.id)).size !== lista.length) estranha(`contas a ${lado}`)
  }

  // Venda de loja: o marketplace junta varias num deposito so e desconta comissao e frete.
  const deVenda = c => c.origem && c.origem.tipoOrigem === 'venda' && c.origem.id
  const lojaDe = new Map()
  const nomeDoCanal = new Map()
  const vendas = brutas.receber.filter(deVenda)
  if (vendas.length) {
    const dias = vendas.map(c => c.origem.dataEmissao || c.dataEmissao).filter(d => dataValida(d || '')).sort()
    const pedidos = dias.length ? await todas('pedidos de venda', '/pedidos/vendas', { dataInicial: dias[0], dataFinal: dias[dias.length - 1] }) : []
    for (const p of pedidos) if (p) lojaDe.set(p.id, (p.loja && p.loja.id) || 0)
    for (const c of vendas) {
      if (lojaDe.has(c.origem.id)) continue
      const p = await um('pedidos de venda', `/pedidos/vendas/${Number(c.origem.id)}`)
      lojaDe.set(c.origem.id, (p && p.loja && p.loja.id) || 0)
    }
  }
  let leuCanais = false
  if (umaAUma.length || [...lojaDe.values()].some(Boolean)) {
    // sem permissao de ler os canais a separacao continua, so sem o nome bonito
    try { for (const c of await todas('canais de venda', '/canais-venda', {})) nomeDoCanal.set(c.id, limpar(c.descricao)); leuCanais = true } catch (e) { if (e.palavra !== 'sem-permissao') throw e }
  }

  const canalDe = c => { const loja = deVenda(c) && lojaDe.get(c.origem.id); return loja ? nomeDoCanal.get(loja) || `loja ${loja}` : '' }
  const soltos = new Set(umaAUma.map(semAcento))
  const conhecidos = new Set([...nomeDoCanal.values(), ...vendas.map(canalDe)].map(semAcento))
  // nome errado calado deixaria a loja dentro do repasse, que e o contrario do pedido
  if (leuCanais && [...soltos].some(s => !conhecidos.has(s))) throw new ErroBling('canal-desconhecido')
  if (!leuCanais && [...soltos].some(s => !/^loja [0-9]+$/.test(s))) throw new ErroBling('sem-permissao', 'canais de venda')

  const contatos = new Map()
  const contatoDe = async c => {
    if (!c || !c.id || c.nome) return c || {}
    if (!contatos.has(c.id)) contatos.set(c.id, (await um('contatos', `/contatos/${Number(c.id)}`)) || {})
    return contatos.get(c.id)
  }
  // a conta so guarda o numero do bordero; a data em que o dinheiro andou esta dentro dele
  const datas = new Map()
  const datasDoPagamento = async ids => {
    for (const id of ids) {
      if (datas.has(id)) continue
      let b = null
      try { b = await um('borderos', `/borderos/${Number(id)}`) } catch (e) { if (e.palavra !== 'sem-permissao') throw e }
      datas.set(id, b && dataValida(b.data || '') ? b.data : '')
    }
    return [...new Set(ids.map(id => datas.get(id)))]
  }

  const contas = []
  for (const sentido of ['pagar', 'receber']) {
    for (const c of brutas[sentido]) {
      const situacao = SITUACAO[c.situacao]
      if (!situacao) estranha(`contas a ${sentido}`)
      let centavos
      try { centavos = centavosDoNumero(c.valor) } catch { estranha(`contas a ${sentido}`) }
      if (centavos < 0) estranha(`contas a ${sentido}`)
      if (centavos === 0) { avisos.semValor++; continue }
      const conta = { id: c.id, sentido, descricao: '', pessoa: '', documento: '', vencimento: c.vencimento, pago_em: '', valor: c.valor, situacao, forma: FORMA[c.formaPagamento && c.formaPagamento.codigoFiscal] || '' }
      if (sentido === 'receber' && deVenda(c)) conta.descricao = `venda ${c.origem.numero || c.origem.id}`
      const canal = sentido === 'receber' ? canalDe(c) : ''
      if (canal && !soltos.has(semAcento(canal))) {
        avisos.canais.set(canal, (avisos.canais.get(canal) || 0) + 1)
        Object.assign(conta, { pessoa: (c.contato && c.contato.nome) || '', documento: (c.contato && c.contato.numeroDocumento) || '', forma: `repasse ${canal}` })
        contas.push(conta)
        continue
      }
      const d = await um(`contas a ${sentido}`, `/contas/${sentido}/${Number(c.id)}`)
      if (!d) estranha(`contas a ${sentido}`)
      const quem = await contatoDe(d.contato && d.contato.nome ? d.contato : c.contato)
      conta.descricao = conta.descricao || d.historico || (d.numeroDocumento ? `documento ${d.numeroDocumento}` : '')
      conta.pessoa = quem.nome || ''
      conta.documento = quem.numeroDocumento || ''
      conta.forma = conta.forma || FORMA[d.formaPagamento && d.formaPagamento.codigoFiscal] || ''
      // o motor procura em volta de uma data so: paga em varias, ou em parte, fica pelo vencimento
      if (situacao === 'paga') {
        const quando = await datasDoPagamento(Array.isArray(d.borderos) ? d.borderos : [])
        if (quando.length === 1) conta.pago_em = quando[0]
        if (!quando.length || quando.includes('')) avisos.semData++
      }
      contas.push(conta)
    }
  }
  return { arquivo: { sistema: 'bling', de, ate, contas }, avisos }
}

// A chave e a do projeto da raiz: com --raiz de outro projeto, a do lugar onde o script mora traria as contas erradas.
async function clienteDoPacote(raiz) {
  let api
  let acesso
  try {
    api = await import('../../mercado-livre/scripts/lib/bling-api.mjs')
    acesso = await import('../../mercado-livre/scripts/lib/tokens.mjs')
  } catch (e) {
    throw new ErroBling(e && e.code === 'ERR_MODULE_NOT_FOUND' ? 'falta-pacote' : 'erro-bling')
  }
  // o acesso e conferido a cada pedido: conta grande leva minutos, e ele pode vencer no meio
  return async (...pedido) => api.clienteBling({ token: await acesso.tokenBling({ caminhoEnv: join(raiz, '.env') }) })(...pedido)
}

export async function executar(argv, escrever = console.log, { cliente = clienteDoPacote, backup = backupFechado, pausaMs } = {}) {
  let mes = ''
  let raiz = RAIZ_PADRAO
  const umaAUma = []
  let uso = false
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--uma-a-uma' && argv[i + 1] && !argv[i + 1].startsWith('--')) umaAUma.push(argv[++i])
    else if (argv[i] === '--raiz' && argv[i + 1]) raiz = resolve(argv[++i])
    else if (!mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(argv[i])) mes = argv[i]
    else uso = true
  }
  if (uso || !mes) { escrever('uso: node sistema-bling.mjs AAAA-MM [--uma-a-uma "<canal>"]'); return 2 }
  try {
    if (!backup(raiz)) throw new ErroBling('backup-aberto')
    const { arquivo, avisos } = await lerBling({ req: await cliente(raiz), mes, umaAUma, ...(pausaMs === undefined ? {} : { pausaMs }) })
    gravarAtomico(join(pastaConciliacao(pastaExtrato(raiz)), 'entrada', 'bling.json'), JSON.stringify(arquivo, null, 1))
    const quantas = s => arquivo.contas.filter(c => c.sentido === s).length
    escrever('ok')
    escrever(`vencimento de ${arquivo.de} a ${arquivo.ate}: ${quantas('pagar')} a pagar, ${quantas('receber')} a receber`)
    for (const [canal, n] of avisos.canais) escrever(`repasse ${canal}: ${n} venda(s)`)
    if (avisos.semData) escrever(`${avisos.semData} conta(s) paga(s) sem a data do pagamento`)
    if (avisos.semValor) escrever(`${avisos.semValor} conta(s) de valor zero ficaram de fora`)
    escrever('gravado em dados/extrato/conciliacao/entrada/bling.json: agora o importar')
    return 0
  } catch (e) {
    const p = palavraDoErro(e, '')
    escrever(p.onde ? `${p.palavra}: ${p.onde}` : p.palavra)
    return 1
  }
}

function chamadoDireto() {
  if (!process.argv[1]) return false
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (chamadoDireto()) executar(process.argv.slice(2)).then(c => { process.exitCode = c }, () => { console.log('erro-inesperado'); process.exitCode = 1 })
