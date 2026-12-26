// Cliente so de leitura da API da Pluggy (Open Finance pelo Pluggy Passport, na conta do proprio aluno).
// Rodada 5.100, D2 e D3: fala com o banco so pelo POST /auth e por GET numa lista fechada de caminhos.
// Outro metodo, outro caminho ou parametro fora da lista para antes de qualquer rede: o kit nunca
// move dinheiro nem muda nada na conta. Erro sai como uma palavra (ErroPluggy.palavra), nunca com
// corpo de resposta, cabecalho ou URL, porque o segredo e o dado do banco viajam ali.
// Fatos da API (docs.pluggy.ai, conferidos em 2026-12-14): apiKey de 2 horas no header X-API-KEY;
// /v2/transactions pagina por cursor (`next` traz o `after`), ate 500 por pagina; GET com parametro
// nao documentado responde 400 INVALID_PARAMETERS desde 2026-11-23.
import { fetchComTimeout, ehTimeout } from '../../../conectar/scripts/lib/fetch-timeout.mjs'

export const BASE = 'https://api.pluggy.ai'
export const TETO_PAGINAS = 200
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATA = /^\d{4}-\d{2}-\d{2}$/
const INTEIRO = /^[1-9]\d{0,3}$/

// Caminho de leitura aceito e os parametros de cada um (os documentados na referencia).
const LEITURA = [
  { caminho: /^\/items\/([^/?#]+)$/, params: [] },
  { caminho: /^\/accounts$/, params: ['itemId', 'type', 'page', 'pageSize'] },
  { caminho: /^\/accounts\/([^/?#]+)$/, params: [] },
  { caminho: /^\/v2\/transactions$/, params: ['accountId', 'dateFrom', 'dateTo', 'after'] },
  { caminho: /^\/bills$/, params: ['accountId', 'page', 'pageSize'] },
]
const VALIDA = {
  itemId: v => UUID.test(v),
  accountId: v => UUID.test(v),
  type: v => v === 'BANK' || v === 'CREDIT',
  page: v => INTEIRO.test(v),
  pageSize: v => INTEIRO.test(v) && Number(v) <= 500,
  dateFrom: v => DATA.test(v),
  dateTo: v => DATA.test(v),
  after: v => typeof v === 'string' && v.length > 0 && v.length <= 2000,
}

export class ErroPluggy extends Error {
  constructor(palavra) {
    super(palavra)
    this.name = 'ErroPluggy'
    this.palavra = palavra
  }
}

// Trava do so leitura: devolve sem nada quando o pedido cabe na lista; senao lanca.
export function conferirPermitido(metodo, caminho, params = {}) {
  if (metodo === 'POST' && caminho === '/auth' && Object.keys(params).length === 0) return
  if (metodo !== 'GET') throw new ErroPluggy('fora-da-lista')
  const regra = LEITURA.find(r => r.caminho.test(caminho))
  if (!regra) throw new ErroPluggy('fora-da-lista')
  const id = regra.caminho.exec(caminho)[1]
  if (id !== undefined && !UUID.test(id)) throw new ErroPluggy('fora-da-lista')
  for (const [k, v] of Object.entries(params)) {
    if (!regra.params.includes(k) || !VALIDA[k](String(v))) throw new ErroPluggy('fora-da-lista')
  }
}

// Status HTTP e o codeDescription (identificador estavel da Pluggy) viram uma palavra.
export function palavraDoErro(status, codigo, naAuth = false) {
  if (status === 401) return codigo === 'CLIENT_SECRET_EXPIRED' ? 'segredo-vencido' : 'credencial-recusada'
  if (status === 403) return naAuth ? 'credencial-recusada' : 'item-sem-acesso'
  if (status === 404) return 'nao-achado'
  if (status === 423) return 'limite-mensal'
  if (status === 429) return 'limite'
  if (status >= 500) return 'fora-do-ar'
  return 'resposta-estranha'
}

function lerJson(texto) {
  try { return JSON.parse(texto) } catch { return undefined }
}

// O `after` do proximo pedido sai do `next` ("?accountId=...&after=..."); so ele e aproveitado.
export function cursorDe(next) {
  if (next === null || next === undefined) return null
  if (typeof next !== 'string') throw new ErroPluggy('resposta-estranha')
  const i = next.indexOf('?')
  const after = new URLSearchParams(i === -1 ? next : next.slice(i + 1)).get('after')
  if (!after) throw new ErroPluggy('resposta-estranha')
  return after
}

export function criarCliente({ clientId, clientSecret, fetch = fetchComTimeout, timeoutMs } = {}) {
  let apiKey = null

  async function chamar(metodo, caminho, params = {}, corpo) {
    conferirPermitido(metodo, caminho, params)
    const url = new URL(BASE + caminho)
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v))
    const headers = { accept: 'application/json' }
    if (corpo !== undefined) headers['content-type'] = 'application/json'
    if (caminho !== '/auth') headers['x-api-key'] = apiKey
    let resp, texto
    try {
      resp = await fetch(url.toString(), { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo) }, timeoutMs ? { timeoutMs } : undefined)
      texto = await resp.text()
    } catch (e) {
      throw new ErroPluggy(ehTimeout(e) ? 'tempo-esgotado' : 'sem-rede')
    }
    const json = lerJson(texto)
    if (!resp.ok) throw new ErroPluggy(palavraDoErro(resp.status, json && typeof json.codeDescription === 'string' ? json.codeDescription : '', caminho === '/auth'))
    if (json === undefined || json === null || typeof json !== 'object') throw new ErroPluggy('resposta-estranha')
    return json
  }

  async function autenticar() {
    if (!clientId || !clientSecret) throw new ErroPluggy('falta-chave')
    const r = await chamar('POST', '/auth', {}, { clientId, clientSecret })
    if (typeof r.apiKey !== 'string' || !r.apiKey) throw new ErroPluggy('resposta-estranha')
    apiKey = r.apiKey
  }

  async function ler(caminho, params) {
    if (!apiKey) await autenticar()
    return chamar('GET', caminho, params)
  }

  // Lista com page/totalPages (/accounts e /bills), com teto de paginas.
  async function paginado(caminho, params) {
    const todos = []
    for (let page = 1; ; page++) {
      if (page > TETO_PAGINAS) throw new ErroPluggy('paginas-demais')
      const r = await ler(caminho, { ...params, page, pageSize: 500 })
      if (!Array.isArray(r.results)) throw new ErroPluggy('resposta-estranha')
      todos.push(...r.results)
      const total = Number(r.totalPages)
      if (!Number.isFinite(total) || page >= total) return todos
    }
  }

  return {
    autenticar,
    item: id => ler(`/items/${id}`, {}),
    contas: itemId => paginado('/accounts', { itemId }),
    conta: id => ler(`/accounts/${id}`, {}),
    faturas: accountId => paginado('/bills', { accountId }),
    async transacoes(accountId, { dateFrom, dateTo } = {}) {
      const base = { accountId }
      if (dateFrom) base.dateFrom = dateFrom
      if (dateTo) base.dateTo = dateTo
      const todas = []
      let after = null
      for (let n = 1; ; n++) {
        if (n > TETO_PAGINAS) throw new ErroPluggy('paginas-demais')
        const r = await ler('/v2/transactions', after ? { ...base, after } : base)
        if (!Array.isArray(r.results)) throw new ErroPluggy('resposta-estranha')
        todas.push(...r.results)
        after = cursorDe(r.next)
        if (!after) return todas
      }
    },
  }
}
