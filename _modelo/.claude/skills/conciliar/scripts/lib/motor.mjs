// Motor da conciliacao (rodada 5.114): cruza o que passou no banco com o que era pra acontecer. Sem
// disco, sem relogio e sem rede. Junta TODAS as explicacoes possiveis de cada lancamento e so depois
// decide: uma so, resolve; duas que disputam, pergunta. Na duvida pergunta, nunca escolhe calado.
//
// lancamento: { chave, conta, grupo, data, centavos, descricao, nome, documento, categoria }
//   grupo: a conta de verdade (a mesma conta em duas fontes tem um grupo so)
// previsto:   { id, sentido, descricao, pessoa, documento, vencimento, pagoEm, centavos, situacao, forma }
// aberto:     { pedido, pessoa, descricao, falta, de, ate }   (pedido do /caixa com saldo)
// casamento:  { chave, grupo, data, centavos, descricao, previsto, parte, fechou, valorPrevisto, por }
//   valorPrevisto: quanto a conta valia quando se casou; mudou na origem, o fechou nao vale mais
// explicacao: { chave, grupo, data, centavos, descricao, texto, categoria }
// desfeitos:  Set de chaveDesfeito(lancamento, idDoPrevisto)

export const JANELA_PAGO = 3
export const JANELA_VENCIMENTO = 10
export const JANELA_PARTE = 45
export const JANELA_TRANSFERENCIA = 2
export const FOLGA = 0.2
export const TETO_SOMA = 12
export const FORA_DO_BANCO = new Set(['dinheiro', 'cartao', 'cartao de credito', 'cartao de debito', 'credito', 'debito'])
// venda de marketplace cai junto com outras, com comissao e frete descontados: a conta diz "repasse <canal>" (5.115)
export const canalDoRepasse = forma => (/^repasse(?: |$)/.test(forma || '') ? forma.slice(8) || 'sem canal' : '')
export const foraDoBanco = forma => FORA_DO_BANCO.has(forma) || canalDoRepasse(forma) !== ''
export const ESTADOS = ['casado', 'regra', 'explicado', 'transferencia', 'sem-resposta']

const cache = new Map()
function numeroDoDia(dia) {
  let n = cache.get(dia)
  if (n === undefined) { n = Date.parse(dia + 'T00:00:00Z') / 86400000; cache.set(dia, n) }
  return n
}
const dias = (a, b) => Math.abs(numeroDoDia(a) - numeroDoDia(b))
const LIGACAO = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'ltda', 'me', 'sa', 'eireli', 'mei', 'epp', 'the'])
const palavrasGuardadas = new Map()
export function palavras(s) {
  const t = String(s ?? '')
  let r = palavrasGuardadas.get(t)
  if (!r) {
    r = new Set(t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z0-9]+/).filter(x => x.length > 1 && !/^\d+$/.test(x) && !LIGACAO.has(x)))
    palavrasGuardadas.set(t, r)
  }
  return r
}
const emComum = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n }
export const chaveDesfeito = (l, previsto) => [l.grupo, l.data, l.centavos, l.descricao, previsto].join('|')

// Quem pagou ou recebeu contra a pessoa esperada: 'bate', 'contradiz' ou 'nada' (nao da pra dizer).
export function quem(l, pessoa, documento, descricao = '') {
  if (l.documento && documento) return l.documento === documento ? 'bate' : 'contradiz'
  const p = palavras(pessoa)
  if (!p.size) return 'nada'
  // sem o nome separado, a descricao do banco serve pra confirmar, nunca pra contradizer
  const n = l.nome ? palavras(l.nome) : palavras(l.descricao)
  const c = emComum(p, n)
  if (c >= 2 || (c === 1 && (p.size === 1 || (l.nome && n.size === 1)))) return 'bate'
  if (!l.nome || !n.size || c) return 'nada'
  return emComum(palavras(descricao), n) ? 'nada' : 'contradiz'
}

function combinacoes(lista, alvo, valor) {
  const r = []
  for (let i = 0; i < lista.length; i++) {
    for (let j = i + 1; j < lista.length; j++) {
      const dois = valor(lista[i]) + valor(lista[j])
      if (dois === alvo) r.push([lista[i], lista[j]])
      for (let k = j + 1; k < lista.length; k++) if (dois + valor(lista[k]) === alvo) r.push([lista[i], lista[j], lista[k]])
    }
  }
  return r
}

const porTexto = f => (a, b) => (f(a) < f(b) ? -1 : f(a) > f(b) ? 1 : 0)
const empurrar = (mapa, k, v) => { const l = mapa.get(k); if (l) l.push(v); else mapa.set(k, [v]) }

// Casamento e explicacao presos em lancamento que o banco mudou: religa quando sobra um unico
// lancamento livre com o mesmo conteudo (reconectar o banco troca todos os identificadores).
function religar(registros, lancamentos) {
  const porChave = new Map(lancamentos.map(l => [l.chave, l]))
  const vale = r => { const l = porChave.get(r.chave); return l && l.centavos === r.centavos ? l : null }
  const ocupados = new Set(registros.filter(vale).map(r => r.chave))
  const donos = new Map()
  for (const r of registros) if (!vale(r)) empurrar(donos, r.chave, r)
  const livres = new Map()
  for (const l of lancamentos) if (!ocupados.has(l.chave)) empurrar(livres, `${l.grupo}|${l.data}|${l.centavos}`, l)
  // quantos orfaos disputam o mesmo conteudo: dois Pix iguais nao se religam no palpite
  const disputa = new Map()
  for (const [r] of donos.values()) empurrar(disputa, `${r.grupo}|${r.data}|${r.centavos}`, r)
  const para = new Map()
  const religados = []
  const reabertos = []
  for (const [chave, rs] of donos) {
    const r = rs[0]
    const k = `${r.grupo}|${r.data}|${r.centavos}`
    const candidatos = livres.get(k) || []
    const iguais = candidatos.filter(l => l.descricao === r.descricao)
    const rivais = disputa.get(k)
    const rivaisIguais = rivais.filter(x => x.descricao === r.descricao)
    const novo = iguais.length === 1 && rivaisIguais.length === 1 ? iguais[0] : !iguais.length && candidatos.length === 1 && rivais.length === 1 ? candidatos[0] : null
    if (novo) { para.set(chave, novo.chave); religados.push({ de: chave, para: novo.chave }) } else reabertos.push(r)
  }
  const certos = registros.filter(r => vale(r) || para.has(r.chave)).map(r => (para.has(r.chave) && !vale(r) ? { ...r, chave: para.get(r.chave) } : r))
  return { certos, religados, reabertos }
}

export function conciliar({ lancamentos: ls, previstos: ps, abertos = [], casamentos = [], explicacoes = [], desfeitos = new Set() }) {
  // ordem propria: o resultado nao depende da ordem em que os arquivos vieram
  const lancamentos = [...ls].sort(porTexto(l => `${l.data}|${l.chave}`))
  const previstos = [...ps].sort(porTexto(p => p.id))
  const porId = new Map(previstos.map(p => [p.id, p]))

  const marcados = [...casamentos.map(r => ({ ...r, casa: true })), ...explicacoes].sort(porTexto(r => `${r.chave}|${r.previsto || ''}`))
  const lig = religar(marcados, lancamentos)
  const reabertos = [...lig.reabertos]
  // conta que saiu da lista (tirada, cancelada depois) nao segura casamento
  const semPrevisto = new Set(lig.certos.filter(r => r.casa && !porId.has(r.previsto)).map(r => r.chave))
  // venda que passou a cair por repasse: o que casou sozinho era valor igual por acaso. O que a pessoa confirmou fica.
  for (const r of lig.certos) if (r.casa && r.por === 'sozinho' && porId.has(r.previsto) && canalDoRepasse(porId.get(r.previsto).forma)) semPrevisto.add(r.chave)
  for (const c of semPrevisto) reabertos.push(lig.certos.find(r => r.chave === c))
  const certos = lig.certos.filter(r => !semPrevisto.has(r.chave))

  const casadosDe = new Map()
  const explicadoDe = new Map()
  const usado = new Map()
  for (const r of certos) {
    if (!r.casa) { explicadoDe.set(r.chave, r); continue }
    empurrar(casadosDe, r.chave, r)
    const u = usado.get(r.previsto) || { parte: 0, fechou: false }
    usado.set(r.previsto, { parte: u.parte + r.parte, fechou: u.fechou || Boolean(r.fechou && (r.valorPrevisto === undefined || r.valorPrevisto === porId.get(r.previsto).centavos)) })
  }
  const falta = p => { const u = usado.get(p.id); return !u ? p.centavos : u.fechou ? 0 : Math.max(0, p.centavos - u.parte) }

  const vivos = previstos.filter(p => p.situacao !== 'cancelada' && p.situacao !== 'saiu' && !foraDoBanco(p.forma) && falta(p) > 0)
    .map(p => ({ ...p, falta: falta(p), dia: p.pagoEm || p.vencimento, folga: p.pagoEm ? JANELA_PAGO : JANELA_VENCIMENTO }))
  const livres = lancamentos.filter(l => l.centavos !== 0 && !casadosDe.has(l.chave) && !explicadoDe.has(l.chave))
  const naJanela = (p, l) => dias(p.dia, l.data) <= p.folga
  const podem = (p, l) => p.sentido === (l.centavos > 0 ? 'receber' : 'pagar') && !desfeitos.has(chaveDesfeito(l, p.id))

  // 1. todos os candidatos de cada um
  const porValor = new Map()
  for (const l of livres) empurrar(porValor, l.centavos, l)
  const cand = new Map()
  for (const l of livres) {
    const valor = Math.abs(l.centavos)
    const c = { exatos: [], parecidos: [], partes: [], pedidos: [], transferencias: [], somas: [] }
    const texto = new Set([...palavras(l.descricao), ...palavras(l.nome), ...palavras(l.categoria)])
    for (const p of vivos) {
      if (!podem(p, l) || dias(p.dia, l.data) > JANELA_PARTE) continue
      const q = quem(l, p.pessoa, p.documento, p.descricao)
      if (p.falta === valor) { if (naJanela(p, l)) c.exatos.push({ p, q }); continue }
      if (Math.abs(p.falta - valor) <= p.falta * FOLGA) {
        const alvo = [...palavras(p.pessoa), ...palavras(p.descricao)].filter(x => x.length >= 4)
        if (naJanela(p, l) && q !== 'contradiz' && (!l.categoria || alvo.some(x => texto.has(x)))) { c.parecidos.push({ p, q }); continue }
      }
      if (valor < p.falta && q === 'bate') c.partes.push({ p, q })
    }
    if (l.centavos > 0) {
      for (const a of abertos) {
        if (l.data < a.de || l.data > a.ate || desfeitos.has(chaveDesfeito(l, a.pedido))) continue
        const q = quem(l, a.pessoa, '', a.descricao)
        if ((a.falta === valor && q !== 'contradiz') || (q === 'bate' && valor <= a.falta)) c.pedidos.push({ a, q })
      }
    }
    for (const o of porValor.get(-l.centavos) || []) if (o.grupo !== l.grupo && dias(o.data, l.data) <= JANELA_TRANSFERENCIA) c.transferencias.push(o)
    cand.set(l.chave, c)
  }

  // 2. quem casa sozinho: um exato de cada lado, sem disputa e sem contradicao
  const alvoDe = c => {
    const bons = c.exatos.filter(e => e.q !== 'contradiz')
    const batem = bons.filter(e => e.q === 'bate')
    if (c.exatos.length === 1) return bons[0] || null
    return batem.length === 1 ? batem[0] : null
  }
  const pretendentes = new Map()
  for (const l of livres) for (const e of cand.get(l.chave).exatos) if (e.q !== 'contradiz') empurrar(pretendentes, e.p.id, { l, q: e.q })
  const novos = []
  const resolvido = new Map()
  for (const l of livres) {
    const c = cand.get(l.chave)
    const e = alvoDe(c)
    if (!e || c.transferencias.length || c.pedidos.length) continue
    // o nome de quem pagou esta em outra conta, de valor parecido ou maior: pode ser parte dela
    if (e.q !== 'bate' && [...c.parecidos, ...c.partes].some(x => x.q === 'bate')) continue
    const todos = pretendentes.get(e.p.id)
    const batem = todos.filter(x => x.q === 'bate')
    if (todos.length > 1 && !(batem.length === 1 && batem[0].l === l)) continue
    novos.push({ chave: l.chave, grupo: l.grupo, data: l.data, centavos: l.centavos, descricao: l.descricao, previsto: e.p.id, parte: e.p.falta, fechou: true, valorPrevisto: e.p.centavos, por: 'sozinho' })
    resolvido.set(l.chave, 'casado')
    casadosDe.set(l.chave, [novos[novos.length - 1]])
  }
  const tomados = new Set(novos.map(n => n.previsto))
  for (const c of cand.values()) for (const k of ['exatos', 'parecidos', 'partes']) c[k] = c[k].filter(e => !tomados.has(e.p.id))

  // 3. transferencia entre as proprias contas: par unico e sem outra explicacao dos dois lados
  const semOutra = c => !c.exatos.length && !c.parecidos.length && !c.partes.length && !c.pedidos.length
  for (const c of cand.values()) c.transferencias = c.transferencias.filter(o => resolvido.get(o.chave) !== 'casado')
  const parDe = new Map()
  for (const l of livres) {
    if (resolvido.has(l.chave)) continue
    const c = cand.get(l.chave)
    if (c.transferencias.length !== 1 || !semOutra(c)) continue
    const o = c.transferencias[0]
    const co = cand.get(o.chave)
    if (co.transferencias.length === 1 && semOutra(co)) { resolvido.set(l.chave, 'transferencia'); parDe.set(l.chave, o.chave) }
  }

  // 4. categoria explica quem nao tem candidato; a transferencia em duvida nao tira o lugar dela
  for (const l of livres) if (!resolvido.has(l.chave) && l.categoria && semOutra(cand.get(l.chave))) resolvido.set(l.chave, 'regra')

  // 5. somas, so pra quem ficou sem nada
  const orfaos = livres.filter(l => !resolvido.has(l.chave) && !l.categoria && semOutra(cand.get(l.chave)) && !cand.get(l.chave).transferencias.length)
  const sobra = vivos.filter(p => !tomados.has(p.id))
  let somasDemais = 0
  for (const l of orfaos) {
    const op = sobra.filter(p => podem(p, l) && naJanela(p, l) && p.falta < Math.abs(l.centavos) && quem(l, p.pessoa, p.documento, p.descricao) !== 'contradiz')
    if (op.length > TETO_SOMA) { somasDemais++; continue }
    for (const g of combinacoes(op, Math.abs(l.centavos), p => p.falta)) cand.get(l.chave).somas.push({ previstos: g.map(p => p.id), chaves: [l.chave] })
  }
  for (const p of sobra) {
    const op = orfaos.filter(l => podem(p, l) && naJanela(p, l) && Math.abs(l.centavos) < p.falta && quem(l, p.pessoa, p.documento, p.descricao) !== 'contradiz')
    if (op.length > TETO_SOMA) { somasDemais++; continue }
    for (const g of combinacoes(op, p.falta, l => Math.abs(l.centavos))) for (const l of g) cand.get(l.chave).somas.push({ previstos: [p.id], chaves: g.map(x => x.chave) })
  }

  const itens = lancamentos.filter(l => l.centavos !== 0).map(l => {
    if (casadosDe.has(l.chave)) return { ...l, estado: 'casado', casamentos: casadosDe.get(l.chave), pergunta: null }
    if (explicadoDe.has(l.chave)) return { ...l, estado: 'explicado', explicacao: explicadoDe.get(l.chave), pergunta: null }
    const estado = resolvido.get(l.chave)
    if (estado === 'transferencia') return { ...l, estado, par: parDe.get(l.chave), pergunta: null }
    if (estado) return { ...l, estado, pergunta: null }
    const c = cand.get(l.chave)
    const candidatos = [
      ...c.exatos.map(e => ({ tipo: 'exato', previstos: [e.p.id], quem: e.q })),
      ...c.pedidos.map(e => ({ tipo: 'pedido', pedido: e.a.pedido, quem: e.q })),
      ...c.transferencias.map(o => ({ tipo: 'transferencia', chave: o.chave })),
      ...c.parecidos.map(e => ({ tipo: 'parecido', previstos: [e.p.id], quem: e.q })),
      ...c.partes.map(e => ({ tipo: 'parte', previstos: [e.p.id], quem: e.q })),
      ...c.somas.map(s => ({ tipo: 'soma', ...s })),
    ]
    return { ...l, estado: 'sem-resposta', pergunta: { tipo: candidatos.length ? 'qual' : 'o-que-foi', candidatos } }
  })
  const faltando = new Map(previstos.map(p => [p.id, tomados.has(p.id) ? 0 : falta(p)]))
  return { itens, novos, religados: lig.religados, reabertos, faltando, somasDemais }
}

// Total de cada estado no mes. Quem chama confere contra o resumo do /extrato, que soma por outro caminho.
export function totaisDoMes(itens, mes) {
  const porEstado = Object.fromEntries(ESTADOS.map(e => [e, { quantos: 0, centavos: 0 }]))
  let entradas = 0
  let saidas = 0
  for (const i of itens) {
    if (!i.data.startsWith(mes)) continue
    if (!porEstado[i.estado]) throw new Error(`estado desconhecido: ${i.estado}`)
    porEstado[i.estado].quantos++
    porEstado[i.estado].centavos += i.centavos
    if (i.centavos > 0) entradas += i.centavos
    else saidas += i.centavos
  }
  return { porEstado, entradas, saidas }
}
