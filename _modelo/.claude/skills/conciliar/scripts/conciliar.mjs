#!/usr/bin/env node
// /conciliar: o que passou no banco contra o que estava anotado (rodada 5.114). Le o caderno do /extrato
// e os pedidos do /caixa; grava so em dados/extrato/conciliacao/ (e no /caixa, pelo comando pedido, com o
// sim da pessoa). Nunca fala com o banco nem com sistema nenhum, e nunca abre o .env.
// Uso: node conciliar.mjs <comando> [--raiz <pasta do projeto>] [--hoje AAAA-MM-DD]
//   mes AAAA-MM            cruza tudo e mostra o que bateu, o que precisa de resposta e o que nao passou
//   casados AAAA-MM        o que ja esta casado, com o codigo pra desfazer
//   casar <lanc> <conta> [<conta>...] [--fechou | --falta]
//   pedido <lanc> <pedido do /caixa>
//   explicar <lanc> --texto "almoco com cliente" [--categoria "alimentacao"]
//   desfazer <lanc>
//   anotar --sentido pagar|receber --descricao "Internet" --vencimento AAAA-MM-DD --valor 120 [--pessoa "Vivo"] [--documento ...] [--meses 12]
//   previstos [AAAA-MM] | tirar <conta>
//   importar <arquivo .json ou .csv> [--mapa <mapa.json>]
// <lanc> e o codigo de 8 letras que o mes mostra. Saida: 0 certo; 1 recusa; 2 erro de uso.
import { readFileSync, existsSync, realpathSync } from 'node:fs'
import { join, resolve, relative, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { montarCsv } from '../../caixa/scripts/lib/csv.mjs'
import { reais, paraCsv } from '../../caixa/scripts/lib/dinheiro.mjs'
import { hojeLocal, dataValida } from '../../caixa/scripts/lib/fatos.mjs'
import { registrarPagamento, anularPagamento } from '../../caixa/scripts/caixa.mjs'
import { ErroCaderno, aplicarRegras, gravarAtomico, lerContrapartes, linhasValidas, normalizarTexto, protegerCelula, resumoDoMes, valoresPorLancamento } from '../../extrato/scripts/lib/caderno.mjs'
import { RAIZ_PADRAO, CONFIRMAR, STATUS, backupFechado, carimbo, comTrava, lerTudo, nomeConta, pastaExtrato } from '../../extrato/scripts/extrato.mjs'
import { conciliar, totaisDoMes, palavras, canalDoRepasse, foraDoBanco } from './lib/motor.mjs'
import { ErroPrevisto, anotar, importarSistema, lerPlanilha, lerPrevistos, limpar, pastaConciliacao, previstosDoCaixa, tirar } from './lib/previstos.mjs'
import { abrirRegistro } from './lib/registro.mjs'

export const TETO_PERGUNTAS = 20
const MES = /^\d{4}-(0[1-9]|1[0-2])$/
const recusa = m => { throw new ErroPrevisto(m) }
const br = dia => dia.split('-').reverse().join('/')
export const codigoDe = chave => createHash('sha256').update(chave).digest('hex').slice(0, 8)

// A mesma conta em duas fontes (arquivo e Pluggy Passport) e uma so pra casar.
function grupoDe(contas, id) {
  let g = id
  for (let n = 0; contas[g] && contas[g].continua && n < 50; n++) g = contas[g].continua
  return g
}

function lancamentosDaEmpresa({ linhas, contas, estado, regras }, contrapartes) {
  const validas = linhasValidas(linhas, contas)
  const r = []
  for (const id of Object.keys(contas).sort()) {
    if (contas[id].dono !== 'empresa' || contas[id].fora || !(estado.contas && estado.contas[id])) continue
    for (const [idOrigem, v] of valoresPorLancamento(validas, id)) {
      const chave = `${id}|${idOrigem}`
      const quem = contrapartes.get(chave) || { nome: '', documento: '' }
      r.push({ chave, conta: id, grupo: grupoDe(contas, id), data: v.data, centavos: v.centavos, descricao: v.descricao, nome: quem.nome, documento: quem.documento, categoria: aplicarRegras(v.descricao, regras) })
    }
  }
  return r
}

function portao({ contas, estado }) {
  if (estado.sincronizando) recusa('a ultima busca do extrato parou no meio: rode o sincronizar (ou importe o arquivo de novo) antes de conciliar')
  for (const id of Object.keys(contas).sort()) {
    if (contas[id].confirmar) recusa(CONFIRMAR(nomeConta(contas, id)))
  }
  const daEmpresa = Object.keys(contas).filter(id => contas[id].dono === 'empresa' && !contas[id].fora && estado.contas && estado.contas[id])
  if (!daEmpresa.length) recusa('nenhuma conta marcada como da empresa: puxe o extrato e diga de quem e cada conta no /extrato')
  for (const id of daEmpresa) {
    if ((estado.contas[id].ultimaConferencia || {}).status === 'divergente') recusa(`o saldo da ${nomeConta(contas, id)} nao bate com o banco: rode a conferencia do /extrato antes de conciliar`)
  }
  return daEmpresa
}

// Carrega, resolve o que ficou no meio, roda o motor e guarda o que ele decidiu.
function rodada(raiz, em) {
  const pasta = pastaExtrato(raiz)
  const dados = lerTudo(pasta)
  const daEmpresa = portao(dados)
  const lancamentos = lancamentosDaEmpresa(dados, lerContrapartes(pasta))
  const porChave = new Map(lancamentos.map(l => [l.chave, l]))
  const registro = abrirRegistro(pasta, em)
  resolverIntencoes(raiz, registro)
  const caixa = previstosDoCaixa(raiz)
  const previstos = [...lerPrevistos(pasta), ...caixa.pagos]
  const r = conciliar({ lancamentos, previstos, abertos: caixa.abertos, ...registro.estado() })
  registro.guardar(r, porChave)
  return { pasta, ...dados, daEmpresa, registro, previstos, porId: new Map(previstos.map(p => [p.id, p])), abertos: new Map(caixa.abertos.map(a => [a.pedido, a])), ...r }
}

// O comando pedido grava em dois lugares. A intencao diz quantos pagamentos iguais o /caixa ja tinha: se
// agora tem mais, o pagamento entrou e so falta o casamento; senao, nada foi gravado la.
const iguaisNoCaixa = (raiz, i) => previstosDoCaixa(raiz).pagos.filter(p => p.idOrigem === i.pedido && p.sentido === 'receber' && p.forma === 'pix' && p.vencimento === i.data && p.centavos === i.parte)
function resolverIntencoes(raiz, registro) {
  for (const i of registro.estado().intencoes) {
    const iguais = iguaisNoCaixa(raiz, i)
    if (iguais.length > i.antes) registro.casar(i, [{ previsto: iguais[i.antes].id, valorPrevisto: i.parte, parte: i.parte, fechou: true }], 'pedido', i.pedido)
    else registro.desistir(i)
  }
}

function acharLancamento(itens, codigo) {
  if (!/^[0-9a-f]{8}$/.test(codigo || '')) recusa('diga o codigo de 8 letras do lancamento, o que aparece entre colchetes no mes')
  const achados = itens.filter(i => codigoDe(i.chave) === codigo)
  if (achados.length !== 1) recusa(achados.length ? 'esse codigo aponta pra mais de um lancamento' : `nao achei o lancamento ${codigo}`)
  return achados[0]
}
const livre = i => { if (i.estado === 'casado' || i.estado === 'explicado') recusa(`esse lancamento ja esta ${i.estado}: use o desfazer antes`); return i }

const sentidoDe = i => (i.centavos > 0 ? 'receber' : 'pagar')
const falado = i => `${br(i.data)} ${i.centavos > 0 ? 'entrou' : 'saiu'} ${reais(Math.abs(i.centavos))}, "${limpar(i.descricao)}"${i.nome ? ` (${limpar(i.nome)})` : ''}`
const contaFalada = (p, falta) => `${p.descricao || 'sem descricao'}${p.pessoa ? `, ${p.pessoa}` : ''}, ${falta !== p.centavos ? `faltam ${reais(falta)} de ` : ''}${reais(p.centavos)}, ${p.pagoEm ? `pago em ${br(p.pagoEm)}` : `vence ${br(p.vencimento)}`}`

function candidatoFalado(c, d) {
  const conta = id => `[${id}] ${contaFalada(d.porId.get(id), d.faltando.get(id))}`
  const duvida = c.quem === 'contradiz' ? ', mas o nome de quem pagou e outro' : c.quem === 'bate' ? ', e o nome bate' : ''
  if (c.tipo === 'pedido') { const a = d.abertos.get(c.pedido); return `pedido ${c.pedido} do /caixa: ${a.pessoa}, ${a.descricao}, faltam ${reais(a.falta)}${duvida}` }
  if (c.tipo === 'transferencia') return `transferencia entre as suas contas, com o lancamento [${codigoDe(c.chave)}]`
  if (c.tipo === 'soma') return `${c.chaves.length > 1 ? `junto com ${c.chaves.length - 1} outro(s) lancamento(s) (${c.chaves.map(k => codigoDe(k)).join(', ')}), fecha` : 'fecha a soma de'}: ${c.previstos.map(conta).join(' + ')}`
  return `${{ exato: 'mesmo valor', parecido: 'valor parecido', parte: 'parte' }[c.tipo]}: ${conta(c.previstos[0])}${duvida}`
}

// Quem aparece mais de uma vez sem nenhuma pista vira uma pergunta so: a resposta e uma regra, que vale
// pra todos e pros proximos meses. Quem tem candidato segue sozinho.
function agrupar(perguntas) {
  const grupos = new Map()
  for (const i of [...perguntas].sort((a, b) => (a.data + a.chave < b.data + b.chave ? -1 : 1))) {
    const nome = [...palavras(i.nome)].sort().join(' ')
    const k = i.pergunta.candidatos.length ? `so ${i.chave}` : nome ? `nome ${nome}` : `texto ${normalizarTexto(i.descricao)}`
    if (grupos.has(k)) grupos.get(k).push(i)
    else grupos.set(k, [i])
  }
  const peso = g => g.reduce((s, i) => s + Math.abs(i.centavos), 0)
  return [...grupos.values()].sort((a, b) => peso(b) - peso(a) || (a[0].chave < b[0].chave ? -1 : 1))
}

function grupoFalado(g) {
  const soma = f => g.filter(f).reduce((s, i) => s + Math.abs(i.centavos), 0)
  const [entrou, saiu] = [soma(i => i.centavos > 0), soma(i => i.centavos < 0)]
  // o texto da regra tem de estar na descricao, que e onde a regra procura
  const textos = new Map()
  for (const i of g) { const t = i.nome && normalizarTexto(i.descricao).includes(normalizarTexto(i.nome)) ? i.nome : i.descricao; textos.set(normalizarTexto(t), limpar(t)) }
  const total = [entrou && `entrou ${reais(entrou)}`, saiu && `saiu ${reais(saiu)}`].filter(Boolean).join(', ')
  return `  ${g.length}x ${limpar(g[0].nome || g[0].descricao)}: ${total}: o que e? (regra com o texto ${[...textos.values()].slice(0, 3).map(t => `"${t}"`).join(' ou ')})`
}

const NOME_ESTADO = { casado: 'bateu com o que estava anotado', regra: 'explicado pela categoria', explicado: 'explicado por voce', transferencia: 'transferencia entre as suas contas', 'sem-resposta': 'preciso de voce' }

function explicacaoDe(i, d) {
  if (i.estado === 'casado') return i.casamentos.map(c => { const p = d.porId.get(c.previsto); return p ? `${p.descricao}${p.pessoa ? `, ${p.pessoa}` : ''}` : c.previsto }).join(' + ')
  if (i.estado === 'explicado') return i.explicacao.texto
  return ''
}

// Pra onde foi cada lancamento, ja com as respostas da pessoa (o resumo do /extrato so conhece as regras).
function destino(i, d) {
  if (i.estado === 'explicado') return i.explicacao.categoria || i.explicacao.texto
  if (i.categoria) return i.categoria
  if (i.estado === 'casado') return i.casamentos.map(c => (d.porId.get(c.previsto) || {}).descricao || 'conta anotada').join(' + ')
  return i.estado === 'transferencia' ? NOME_ESTADO.transferencia : 'sem explicacao'
}

function mostrarMes(raiz, mes, em) {
  const d = rodada(raiz, em)
  const contasEmpresa = Object.fromEntries(d.daEmpresa.map(id => [id, d.contas[id]]))
  const r = resumoDoMes(d.linhas, { contas: contasEmpresa, estado: d.estado, regras: d.regras, mes })
  if (r.recusa === 'antes-do-caderno') recusa(`o caderno da ${r.conta} comeca em ${br(r.inicio)}: esse mes nao esta inteiro nele`)
  if (r.recusa === 'depois-da-sincronizacao') recusa(`a ${r.conta} foi buscada pela ultima vez em ${br(r.ate)}: puxe o extrato antes`)
  if (r.recusa) recusa(`o /extrato recusou o mes: ${r.recusa}`)
  const t = totaisDoMes(d.itens, mes)
  // dois caminhos independentes somam o mesmo mes: se nao derem igual, nada sai
  const entradas = r.porConta.reduce((s, c) => s + c.entradas, 0)
  const saidas = r.porConta.reduce((s, c) => s + c.saidas, 0)
  if (entradas !== t.entradas || saidas !== t.saidas) recusa(`a soma da conciliacao nao fechou com a do extrato (${reais(t.entradas + t.saidas)} contra ${reais(entradas + saidas)}): nao use este mes e avise`)

  const doMes = d.itens.filter(i => i.data.startsWith(mes))
  const l = [`conciliacao de ${mes.slice(5)}/${mes.slice(0, 4)}`]
  // a mesma conta em duas fontes sai numa linha so, com o saldo da fonte mais nova
  const linhasConta = new Map()
  for (const c of [...r.porConta].sort((a, b) => ((d.contas[a.id].desde || '') < (d.contas[b.id].desde || '') ? -1 : 1))) {
    const g = grupoDe(d.contas, c.id)
    const antes = linhasConta.get(g) || { entradas: 0, saidas: 0 }
    linhasConta.set(g, { ...c, entradas: antes.entradas + c.entradas, saidas: antes.saidas + c.saidas })
  }
  for (const c of linhasConta.values()) l.push(`${c.apelido}: entrou ${reais(c.entradas)}, saiu ${reais(-c.saidas)}${c.ate ? `, ate ${br(c.ate)}` : ''}; ${STATUS[c.conferencia] || c.conferencia}`)
  for (const e of Object.keys(NOME_ESTADO)) l.push(`${NOME_ESTADO[e]}: ${t.porEstado[e].quantos}`)

  const perguntas = agrupar(doMes.filter(i => i.pergunta))
  if (perguntas.length) l.push('', `perguntas, da maior pra menor${perguntas.length > TETO_PERGUNTAS ? ` (as ${TETO_PERGUNTAS} maiores de ${perguntas.length})` : ''}:`)
  for (const g of perguntas.slice(0, TETO_PERGUNTAS)) {
    if (g.length > 1) { l.push(grupoFalado(g)); continue }
    const i = g[0]
    l.push(`  [${codigoDe(i.chave)}] ${falado(i)}${i.pergunta.candidatos.length ? '' : ': o que foi?'}`)
    for (const c of i.pergunta.candidatos.slice(0, 5)) l.push(`      pode ser ${candidatoFalado(c, d)}`)
    if (i.pergunta.candidatos.length > 5) l.push(`      (e mais ${i.pergunta.candidatos.length - 5})`)
  }

  // a busca mais atrasada manda: conta que vence depois dela ninguem sabe ainda
  const ateOnde = d.daEmpresa.filter(id => !d.contas[id].ate).map(id => d.estado.contas[id].ultimaSincronizacao).sort()[0]
  const dia = p => p.pagoEm || p.vencimento
  const previstosDoMes = d.previstos.filter(p => dia(p).startsWith(mes) && p.situacao !== 'cancelada').sort((a, b) => (dia(a) + a.id < dia(b) + b.id ? -1 : 1))
  const abertas = previstosDoMes.filter(p => p.situacao !== 'saiu' && !foraDoBanco(p.forma) && d.faltando.get(p.id) > 0)
  const naoPassou = abertas.filter(p => dia(p) <= ateOnde)
  const futuras = abertas.length - naoPassou.length
  if (naoPassou.length) l.push('', 'anotado e nao passou no banco:')
  for (const p of naoPassou) l.push(`  [${p.id}] pra ${p.sentido}: ${contaFalada(p, d.faltando.get(p.id))}${p.situacao === 'paga' ? ' (esta como pago, e o dinheiro nao apareceu)' : ''}`)
  const porCanal = new Map()
  for (const p of previstosDoMes) {
    const canal = canalDoRepasse(p.forma)
    if (!canal || p.situacao === 'saiu') continue
    const c = porCanal.get(canal) || { quantas: 0, centavos: 0 }
    porCanal.set(canal, { quantas: c.quantas + 1, centavos: c.centavos + p.centavos })
  }
  if (porCanal.size) l.push('', 'vendas que caem por repasse (valor da venda, antes de comissao e frete: nao bate com o deposito, e aqui nao se confere uma por uma):')
  for (const [canal, c] of [...porCanal].sort((a, b) => b[1].centavos - a[1].centavos || (a[0] < b[0] ? -1 : 1))) l.push(`  ${canal}: ${c.quantas} venda(s), ${reais(c.centavos)}`)
  const outras = []
  if (futuras) outras.push(`${futuras} conta(s) vencem depois da ultima busca (${br(ateOnde)}): ainda nao da pra saber`)
  const saiu = previstosDoMes.filter(p => p.situacao === 'saiu').length
  if (saiu) outras.push(`${saiu} conta(s) sairam do sistema de onde vieram: ficaram de fora`)
  const mortas = new Set(doMes.filter(i => i.estado === 'casado').flatMap(i => i.casamentos.map(c => d.porId.get(c.previsto))).filter(p => p.situacao === 'cancelada' || p.situacao === 'saiu'))
  if (mortas.size) outras.push(`${mortas.size} conta(s) cancelada(s) ou que sairam do sistema, e o dinheiro passou no banco: ${[...mortas].map(p => p.descricao || p.id).join(', ')}`)
  const semBanco = previstosDoMes.filter(p => foraDoBanco(p.forma) && !canalDoRepasse(p.forma) && p.situacao !== 'saiu')
  if (semBanco.length) outras.push(`${semBanco.length} em dinheiro ou cartao, total ${reais(semBanco.reduce((s, p) => s + p.centavos, 0))}: nao se confere aqui, porque dinheiro nao passa no banco e cartao cai junto e com desconto`)
  if (d.reabertos.length) outras.push(`o banco ou o sistema mudou ${d.reabertos.length} lancamento(s) que ja estavam resolvidos: eles voltaram pra lista`)
  if (d.somasDemais) outras.push(`${d.somasDemais} caso(s) com opcao demais pra procurar soma: se um pagamento juntou varias contas, diga quais`)
  for (const id of Object.keys(d.contas)) if (d.contas[id].dono !== 'empresa' && !d.contas[id].fora) outras.push(`a ${nomeConta(d.contas, id)} ficou de fora (${d.contas[id].dono === 'pessoal' ? 'e pessoal' : 'falta dizer de quem e'})`)
  if (outras.length) l.push('', ...outras.map(x => `aviso: ${x}`))

  const destinos = new Map()
  for (const i of doMes) destinos.set(destino(i, d), (destinos.get(destino(i, d)) || 0) + i.centavos)
  if (destinos.size) l.push('', 'pra onde foi e de onde veio:', ...[...destinos].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(([k, c]) => `  ${limpar(k)}: ${reais(c)}`))

  const planilha = join(pastaConciliacao(d.pasta), `${mes}.csv`)
  gravarPlanilha(planilha, doMes, naoPassou, d)
  l.push('', `planilha do mes: dados/extrato/conciliacao/${mes}.csv`, `gerado por: node .claude/skills/conciliar/scripts/conciliar.mjs mes ${mes}`)
  return l
}

function gravarPlanilha(caminho, doMes, naoPassou, d) {
  const colunas = ['data', 'conta', 'entrou', 'saiu', 'descricao', 'quem', 'situacao', 'explicacao', 'categoria']
  const linhas = [...doMes].sort((a, b) => (a.data + a.chave < b.data + b.chave ? -1 : 1)).map(i => ({
    data: br(i.data), conta: protegerCelula(nomeConta(d.contas, i.conta)), entrou: i.centavos > 0 ? paraCsv(i.centavos) : '', saiu: i.centavos < 0 ? paraCsv(-i.centavos) : '',
    descricao: protegerCelula(limpar(i.descricao)), quem: protegerCelula(limpar(i.nome)), situacao: NOME_ESTADO[i.estado], explicacao: protegerCelula(explicacaoDe(i, d)),
    categoria: protegerCelula((i.explicacao && i.explicacao.categoria) || i.categoria || ''),
  }))
  // sem valor nas colunas de dinheiro: a soma da planilha tem de dar o que passou no banco
  for (const p of naoPassou) linhas.push({ data: br(p.pagoEm || p.vencimento), situacao: 'anotado e nao passou no banco', descricao: protegerCelula(p.descricao), quem: protegerCelula(p.pessoa), explicacao: `pra ${p.sentido}, ${reais(d.faltando.get(p.id))}` })
  gravarAtomico(caminho, montarCsv(colunas, linhas))
}

function casar(raiz, em, codigo, ids, { fechou, falta }) {
  const d = rodada(raiz, em)
  const i = livre(acharLancamento(d.itens, codigo))
  if (!ids.length || new Set(ids).size !== ids.length) recusa('diga com qual conta casar, uma vez cada')
  const contas = ids.map(id => d.porId.get(id) || recusa(`nao achei a conta ${id}`))
  for (const p of contas) {
    if (p.sentido !== sentidoDe(i)) recusa(`a conta ${p.id} e pra ${p.sentido}, e o dinheiro ${i.centavos > 0 ? 'entrou' : 'saiu'}`)
    if (d.faltando.get(p.id) <= 0) recusa(`a conta ${p.id} ja esta fechada`)
    if (p.situacao === 'cancelada' || p.situacao === 'saiu') recusa(`a conta ${p.id} esta ${p.situacao === 'saiu' ? 'fora do sistema de onde veio' : 'cancelada'}`)
  }
  const valor = Math.abs(i.centavos)
  const total = contas.reduce((s, p) => s + d.faltando.get(p.id), 0)
  if (fechou && falta) recusa('escolha um: --fechou ou --falta')
  if (total !== valor && !fechou && !falta) recusa(`o banco tem ${reais(valor)} e a conta pede ${reais(total)}: fechou assim mesmo (--fechou) ou ainda falta (--falta)? Nada foi gravado.`)
  if (falta && valor >= total) recusa('nao falta nada: o valor do banco cobre a conta. Se foi juros ou multa, e --fechou')
  if (falta && contas.length > 1) recusa('pra pagamento de parte, case com uma conta so')
  const partes = contas.map(p => ({ previsto: p.id, valorPrevisto: p.centavos, parte: contas.length === 1 ? Math.min(valor, d.faltando.get(p.id)) : d.faltando.get(p.id), fechou: !falta }))
  d.registro.casar(i, partes, 'pessoa')
  return [`casado: ${falado(i)} com ${contas.map(p => p.descricao || p.id).join(' + ')}${falta ? `; ainda faltam ${reais(total - valor)}` : ''}`]
}

// depoisDoCaixa: gancho de teste que simula o processo caindo entre o /caixa e o casamento
function casarPedido(raiz, em, codigo, pedido, depoisDoCaixa) {
  const d = rodada(raiz, em)
  const i = livre(acharLancamento(d.itens, codigo))
  if (i.centavos < 0) recusa('pedido do /caixa so recebe dinheiro que entrou')
  const a = d.abertos.get(pedido) || recusa(`o pedido ${pedido} nao esta em aberto no /caixa`)
  if (i.centavos > a.falta) recusa(`entraram ${reais(i.centavos)} e o pedido so espera ${reais(a.falta)}: confira se e dele`)
  const intencao = { pedido, data: i.data, parte: i.centavos }
  const antes = iguaisNoCaixa(raiz, intencao).length
  d.registro.intencao(i, pedido, i.centavos, antes)
  const r = registrarPagamento(raiz, pedido, { valor: paraCsv(i.centavos), data: i.data, forma: 'pix' })
  depoisDoCaixa()
  d.registro.casar(i, [{ previsto: iguaisNoCaixa(raiz, intencao)[antes].id, valorPrevisto: i.centavos, parte: i.centavos, fechou: true }], 'pedido', pedido)
  return [`anotado no /caixa e casado: ${falado(i)}, pedido ${pedido} de ${a.pessoa}; ${r.falta ? `faltam ${reais(r.falta)}` : 'pedido quitado'}`]
}

function explicar(raiz, em, codigo, { texto, categoria }) {
  if (!limpar(texto)) recusa('falta o --texto com o que foi')
  const d = rodada(raiz, em)
  const i = livre(acharLancamento(d.itens, codigo))
  d.registro.explicar(i, texto, categoria || '')
  return [`anotado: ${falado(i)}: ${limpar(texto)}`]
}

function desfazer(raiz, em, codigo) {
  const d = rodada(raiz, em)
  const i = acharLancamento(d.itens, codigo)
  if (i.estado === 'explicado') { d.registro.desfazerExplicacao(i); return [`desfeito: ${falado(i)} volta pra lista`] }
  if (i.estado !== 'casado') recusa('esse lancamento nao esta casado nem explicado')
  const doCaixa = i.casamentos.find(c => c.por === 'pedido')
  if (doCaixa) {
    // primeiro o /caixa: se ele recusar, nada mudou; se cair logo depois, o casamento fica sem par e a
    // proxima rodada solta ele. Entre pagamentos iguais quem some e sempre o ultimo numero
    const iguais = iguaisNoCaixa(raiz, { pedido: doCaixa.pedido, data: i.data, parte: doCaixa.parte }).map(p => p.id)
    const r = anularPagamento(raiz, doCaixa.pedido, { valor: paraCsv(doCaixa.parte), data: i.data, forma: 'pix' })
    const ultimo = iguais[iguais.length - 1]
    const outro = ultimo !== doCaixa.previsto && d.registro.estado().casamentos.find(c => c.previsto === ultimo)
    d.registro.desfazerCasamento(i, [doCaixa.previsto], outro ? { casamento: outro, de: ultimo, para: doCaixa.previsto } : null)
    return [`desfeito: ${falado(i)} volta pra lista, e o pagamento saiu do pedido ${doCaixa.pedido} (faltam ${reais(r.falta)})`]
  }
  d.registro.desfazerCasamento(i, i.casamentos.map(c => c.previsto))
  return [`desfeito: ${falado(i)} volta pra lista`]
}

function casados(raiz, em, mes) {
  const d = rodada(raiz, em)
  const lista = d.itens.filter(i => i.data.startsWith(mes) && (i.estado === 'casado' || i.estado === 'explicado'))
  if (!lista.length) return [`nada casado em ${mes}`]
  return lista.map(i => `[${codigoDe(i.chave)}] ${falado(i)}: ${explicacaoDe(i, d)}${i.estado === 'casado' ? ` (${i.casamentos[0].por === 'sozinho' ? 'casou sozinho' : 'voce confirmou'})` : ''}`)
}

function listarPrevistos(raiz, mes) {
  const caixa = previstosDoCaixa(raiz).pagos
  const lista = [...lerPrevistos(pastaExtrato(raiz)), ...caixa].filter(p => !mes || p.vencimento.startsWith(mes)).sort((a, b) => (a.vencimento + a.id < b.vencimento + b.id ? -1 : 1))
  if (!lista.length) return [`nenhuma conta anotada${mes ? ` em ${mes}` : ''}`]
  return lista.map(p => `[${p.id}] pra ${p.sentido}: ${contaFalada(p, p.centavos)}, ${p.situacao}, ${p.origem}`)
}

// So entra arquivo de dentro da pasta protegida: em outro lugar do projeto ele iria pro GitHub.
function importar(raiz, arquivo, mapa) {
  const entrada = join(pastaConciliacao(pastaExtrato(raiz)), 'entrada')
  const abrir = caminho => {
    const rel = relative(entrada, resolve(caminho))
    if (!rel || rel.startsWith('..') || isAbsolute(rel)) recusa('ponha o arquivo em dados/extrato/conciliacao/entrada/, que nunca vai pro backup, e importe de la')
    if (!existsSync(caminho)) recusa(`nao achei o arquivo ${rel}`)
    return readFileSync(caminho, 'utf8')
  }
  const json = (texto, qual) => { try { return JSON.parse(texto.replace(new RegExp('^' + String.fromCharCode(0xfeff)), '')) } catch { return recusa(`o ${qual} nao e um JSON valido`) } }
  const texto = abrir(arquivo)
  const planilha = /\.csv$/i.test(arquivo)
  if (planilha && !mapa) recusa('planilha precisa do --mapa, dizendo o que e cada coluna')
  const r = importarSistema(pastaExtrato(raiz), planilha ? lerPlanilha(texto, json(abrir(mapa), 'mapa')) : json(texto, 'arquivo'))
  return [
    `${r.sistema}: ${r.quantidade} conta(s) no arquivo, ${r.novos} nova(s), ${r.mudados} mudada(s), ${r.sairam} que sairam do sistema`,
    `total pra pagar ${reais(r.totalPagar)}, pra receber ${reais(r.totalReceber)} (sem as canceladas): confira com a tela do sistema`,
  ]
}

const COM_VALOR = ['--raiz', '--hoje', '--texto', '--categoria', '--sentido', '--descricao', '--pessoa', '--documento', '--vencimento', '--valor', '--meses', '--mapa']
const SEM_VALOR = ['--fechou', '--falta']
function lerArgs([comando, ...resto]) {
  const a = { comando, pos: [], f: {}, erro: null }
  for (let i = 0; i < resto.length; i++) {
    const x = resto[i]
    if (COM_VALOR.includes(x)) { const v = resto[++i]; if (v === undefined) a.erro = `falta o valor de ${x}`; else a.f[x.slice(2)] = v }
    else if (SEM_VALOR.includes(x)) a.f[x.slice(2)] = true
    else if (x.startsWith('--')) a.erro = `opcao desconhecida ${x}`
    else a.pos.push(x)
  }
  return a
}

export async function executar(argv, escrever = console.log, { agora = new Date(), backup = backupFechado, depoisDoCaixa = () => {} } = {}) {
  const a = lerArgs(argv)
  const { pos, f } = a
  if (a.erro || (f.hoje && !dataValida(f.hoje))) { escrever(a.erro || 'uso: --hoje AAAA-MM-DD'); return 2 }
  const raiz = f.raiz ? resolve(f.raiz) : RAIZ_PADRAO
  const em = carimbo(agora)
  const mes = pos[0] || (f.hoje || hojeLocal()).slice(0, 7)
  const comMes = fn => () => (MES.test(mes) ? fn() : null)
  const fn = {
    mes: comMes(() => mostrarMes(raiz, mes, em)),
    casados: comMes(() => casados(raiz, em, mes)),
    previstos: () => (pos[0] && !MES.test(pos[0]) ? null : listarPrevistos(raiz, pos[0])),
    casar: () => casar(raiz, em, pos[0], pos.slice(1), f),
    pedido: () => casarPedido(raiz, em, pos[0], pos[1], depoisDoCaixa),
    explicar: () => explicar(raiz, em, pos[0], f),
    desfazer: () => desfazer(raiz, em, pos[0]),
    anotar: () => {
      const n = anotar(pastaExtrato(raiz), f, { meses: f.meses === undefined ? 1 : Number(f.meses) })
      return [`anotado: ${contaFalada(n[0], n[0].centavos)}${n.length > 1 ? `, e mais ${n.length - 1} mes(es)` : ''} [${n.map(p => p.id).join(', ')}]`]
    },
    tirar: () => { const p = tirar(pastaExtrato(raiz), pos[0]); return [`tirada: ${contaFalada(p, p.centavos)}`] },
    importar: () => (pos[0] ? importar(raiz, pos[0], f.mapa) : null),
  }[a.comando]
  let linhas = null
  let codigo = 0
  if (fn) {
    try {
      if (!backup(raiz)) recusa('a pasta dados/extrato/ iria pro backup do GitHub: rode o /checar e acerte o .gitignore antes')
      const t = await comTrava(pastaExtrato(raiz), fn)
      if (t.ocupado) recusa(t.abandonada ? 'a ultima operacao do extrato parou sem soltar a trava: rode o destravar do /extrato e depois este de novo' : 'outra operacao do extrato esta gravando agora: tente de novo em instantes')
      linhas = t.valor
    } catch (e) {
      if (e instanceof ErroPrevisto) linhas = [e.message]
      else if (e instanceof ErroCaderno) linhas = [`arquivo de dados/extrato com problema: ${e.palavra}`]
      else if (!e.code && /caixa|pedido|ilegivel|pagamento|formato/.test(e.message || '')) linhas = [`o /caixa recusou: ${limpar(e.message)}`]
      else throw e
      codigo = 1
    }
  }
  if (!linhas) { escrever('uso: node conciliar.mjs mes AAAA-MM | casados AAAA-MM | casar <lanc> <conta...> [--fechou | --falta] | pedido <lanc> <pedido> | explicar <lanc> --texto "..." | desfazer <lanc> | anotar ... | previstos [AAAA-MM] | tirar <conta> | importar <arquivo> [--mapa <json>]'); return 2 }
  for (const x of linhas) escrever(x)
  return codigo
}

function chamadoDireto() {
  if (!process.argv[1]) return false
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (chamadoDireto()) {
  executar(process.argv.slice(2)).then(c => { process.exitCode = c }, () => { console.log('erro-inesperado'); process.exitCode = 1 })
}
