// Extrato baixado do banco em OFX (rodada 5.114), o plano B do Pluggy Passport. Entra no mesmo caderno, com
// o mesmo portao de saldo, e nunca abre o .env. Quem chama e o extrato.mjs, comando importar-ofx.
// O saldo do arquivo so vale quando e do ultimo dia dele; senao a pessoa informa com --saldo, ou a
// conta fica "nao conferido", dito com essas palavras.
import { readFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs'
import { join, resolve, relative, isAbsolute } from 'node:path'
import { reais, centavos } from '../../caixa/scripts/lib/dinheiro.mjs'
import { ErroCaderno, arquivos, gravarCaderno, gravarContrapartes, gravarJson, importar, lerContrapartes, protegerCelula, valoresPorLancamento } from './lib/caderno.mjs'
import { lerOfx, idConta, chavesPorConteudo, contraparteDaDescricao } from './lib/ofx.mjs'
import { hojeLocal } from '../../caixa/scripts/lib/fatos.mjs'
import { pastaExtrato, backupFechado, comTrava, carimbo, menosDias, lerTudo, nomeConta, STATUS, CONFIRMAR } from './extrato.mjs'

const somaAte = (linhas, conta, dia) => linhas.reduce((s, l) => (l.conta === conta && l.data <= dia ? s + Number(l.centavos) : s), 0)
const diaSeguinte = dia => menosDias(dia, -1)
const br = dia => dia.split('-').reverse().join('/')
const diz = (...linhas) => ({ linhas, codigo: 1 })

const RECADO = {
  'ofx-estranho': 'nao consegui ler esse arquivo como extrato OFX: confira se o banco baixou em OFX, e nao em PDF ou planilha',
  'ofx-de-cartao': 'esse arquivo e de fatura de cartao: aqui entra so o extrato da conta corrente',
}

// Dentro do projeto e fora de dados/extrato/, o arquivo do banco poderia subir pro GitHub.
export function emPastaDeBackup(raiz, arquivo) {
  const rel = relative(resolve(raiz), resolve(arquivo)).split(String.fromCharCode(92)).join('/')
  const dentro = rel !== '..' && !rel.startsWith('../') && !isAbsolute(rel)
  return dentro && !rel.toLowerCase().startsWith('dados/extrato/')
}

// depoisDoCaderno: gancho de teste que simula o processo caindo entre o caderno e o estado
export async function importarOfx({ raiz, arquivo, saldo, hoje, agora = new Date(), backup = backupFechado, depoisDoCaderno = () => {} }) {
  const informado = saldo === undefined ? null : centavos(saldo)
  if (saldo !== undefined && informado === null) return { linhas: ['--saldo tem de ser um valor em reais, tipo 1234,56'], codigo: 2 }
  if (!existsSync(arquivo)) return diz('nao achei esse arquivo')
  if (emPastaDeBackup(raiz, arquivo)) return diz('esse arquivo esta numa pasta que pode ir pro backup: mova pra dados/extrato/ e importe de la')
  if (!backup(raiz)) return diz('a pasta dados/extrato/ iria pro backup do GitHub: rode o /checar e acerte o .gitignore antes')
  let lido
  try { lido = lerOfx(readFileSync(arquivo)) } catch (e) {
    if (e instanceof ErroCaderno && RECADO[e.palavra]) return diz(RECADO[e.palavra])
    throw e
  }
  if (informado !== null && lido.contas.length > 1) return diz('o arquivo tem mais de uma conta: importe sem --saldo')
  // nenhum arquivo cobre dia que ainda nao aconteceu
  const limite = hoje || hojeLocal()
  for (const c of lido.contas) {
    if (c.de > limite || c.lancamentos.some(l => l.data > limite)) return diz('o arquivo traz lancamento de dia que ainda nao chegou: baixe de novo no banco')
    if (c.ate > limite) c.ate = limite
  }
  const pasta = pastaExtrato(raiz)
  const t = await comTrava(pasta, () => {
    const saida = { linhas: [], codigo: 0 }
    for (const c of lido.contas) {
      const r = juntar(pasta, c, { arquivo, informado, agora, depoisDoCaderno })
      saida.linhas.push(...r.linhas)
      saida.codigo = Math.max(saida.codigo, r.codigo)
    }
    return saida
  })
  if (!t.ocupado) return t.valor
  return t.abandonada
    ? diz('a ultima operacao do extrato parou sem soltar a trava: rode o comando destravar e depois este de novo')
    : diz('outra operacao do extrato esta gravando agora (uma sincronizacao, por exemplo): tente de novo em instantes')
}

function juntar(pasta, c, { arquivo, informado, agora, depoisDoCaderno }) {
  const a = arquivos(pasta)
  const { linhas, contas, estado } = lerTudo(pasta)
  if (!estado.contas) estado.contas = {}
  const id = idConta(c.banco, c.agencia, c.numero)
  const nome = nomeConta(contas, id)
  if (c.moeda !== 'BRL') return diz('essa conta nao e em real: fica fora do caderno')
  const est = estado.contas[id]
  if (contas[id] && contas[id].fora) return diz(`a ${nome} esta fora do caderno: ${contas[id].fora}`)
  if (contas[id] && contas[id].ate) return diz(`a ${nome} ja entra pelo Pluggy Passport desde ${br(diaSeguinte(contas[id].ate))}: nao precisa mais do arquivo`)
  const buraco = (de, ate) => diz(`faltam os dias de ${br(de)} a ${br(ate)} da ${nome}: baixe o extrato com esses dias e importe antes`)
  if (est && c.de > diaSeguinte(est.ultimaSincronizacao)) return buraco(diaSeguinte(est.ultimaSincronizacao), menosDias(c.de, 1))
  if (est && diaSeguinte(c.ate) < est.inicio) return buraco(diaSeguinte(c.ate), menosDias(est.inicio, 1))

  const stamp = `${carimbo(agora)}.${String(agora.getMilliseconds()).padStart(3, '0')}`
  const estadoAntes = JSON.parse(JSON.stringify(estado))
  const lancamentos = chavesPorConteudo(c.lancamentos).map(l => ({ ...l, conta: id, origem: 'ofx', status: 'POSTED' }))
  // arquivo baixado no meio do dia e importado depois do dia inteiro: o que ele nao traz do ultimo dia
  // veio depois dele. Nem apaga o que ja se sabe, nem confere com aquele saldo (prova real da 5.114)
  const noArquivo = new Set(lancamentos.map(l => l.idOrigem))
  const doUltimoDia = valoresPorLancamento(linhas, id, { de: c.ate, antes: diaSeguinte(c.ate) })
  const falta = [...doUltimoDia].some(([k, v]) => v.centavos !== 0 && !noArquivo.has(k))
  // a hora em que cada arquivo nasceu decide; sem ela, arquivo que traz coisa nova naquele dia e
  // correcao do banco, e o que so tem menos e o velho
  // so conta a hora de quem cobre esse mesmo dia: o arquivo de outro mes nao opina aqui
  const cobertura = (est && est.cobertura) || []
  const horaDoDia = cobertura.filter(x => x.de <= c.ate && x.ate >= c.ate).map(x => x.geradoEm).sort().pop() || ''
  const temHoras = horaDoDia && c.geradoEm && horaDoDia !== c.geradoEm
  const trazNovo = lancamentos.some(l => l.data === c.ate && !(doUltimoDia.get(l.idOrigem) || {}).centavos)
  const parcial = falta && (temHoras ? c.geradoEm < horaDoDia : !trazNovo)
  const r = importar(linhas, lancamentos, { conta: id, de: c.de, ate: parcial ? menosDias(c.ate, 1) : c.ate, importadoEm: stamp })
  const contrapartes = lerContrapartes(pasta)
  for (const l of lancamentos) {
    const q = contraparteDaDescricao(l.descricao)
    if (q) contrapartes.set(`${id}|${l.idOrigem}`, { nome: protegerCelula(q.nome), documento: q.documento })
  }
  const novo = est ? { ...est } : { fonte: 'ofx', inicio: c.de, saldoInicial: null, ultimaSincronizacao: c.ate }
  // arquivo mais antigo que o caderno: o comeco anda pra tras e o saldo inicial acompanha
  if (est && c.de < est.inicio) {
    if (est.saldoInicial !== null) novo.saldoInicial = est.saldoInicial - somaAte(r.linhas, id, menosDias(est.inicio, 1))
    novo.inicio = c.de
  }
  const saldoBanco = informado !== null ? informado : c.saldo && c.saldo.em === c.ate && !parcial ? c.saldo.centavos : null
  if (c.ate > novo.ultimaSincronizacao) novo.ultimaSincronizacao = c.ate
  if (c.geradoEm && !cobertura.some(x => x.de === c.de && x.ate === c.ate && x.geradoEm === c.geradoEm)) novo.cobertura = [...cobertura, { de: c.de, ate: c.ate, geradoEm: c.geradoEm }]
  // todo saldo que o banco ja disse fica guardado pelo dia e se confere de novo a cada importacao:
  // reimportar um mes antigo nao pode apagar a divergencia de um mes novo (achado da comum)
  const saldos = { ...novo.saldos }
  // o dia que ganhou lancamento agora tinha um saldo de meio de dia: ele nao vale mais
  for (const l of r.novas) if (l.data in saldos) { delete saldos[l.data]; if (novo.ancora === l.data) delete novo.ancora }
  if (saldoBanco !== null) {
    saldos[c.ate] = saldoBanco
    if (novo.saldoInicial === null) { novo.saldoInicial = saldoBanco - somaAte(r.linhas, id, c.ate); novo.ancora = c.ate }
  }
  novo.saldos = saldos
  const esperadoEm = dia => novo.saldoInicial + somaAte(r.linhas, id, dia)
  const errado = Object.keys(saldos).sort().find(dia => saldos[dia] !== esperadoEm(dia))
  let conf
  if (errado) conf = { status: 'divergente', em: stamp, dia: errado, saldoBanco: saldos[errado], esperado: esperadoEm(errado), diferenca: saldos[errado] - esperadoEm(errado) }
  else if (!(novo.ultimaSincronizacao in saldos)) conf = { status: 'sem-saldo', em: stamp }
  else conf = { status: Object.keys(saldos).length === 1 && novo.ancora in saldos ? 'primeira' : 'conferido', em: stamp }
  novo.ultimaConferencia = conf
  novo.ultimoImport = { novos: r.novos, correcoes: r.correcoes, sumidos: r.sumidos, repetidosNaFonte: r.repetidosNaFonte, outroStatus: r.outroStatus }
  estado.contas[id] = novo
  contas[id] = contas[id] || { apelido: '', dono: '', titular: 'desconhecido', moeda: 'BRL', subtipo: 'extrato em arquivo' }
  // ja ha conta entrando pelo Pluggy Passport: esta pode ser a mesma
  if (!est && Object.keys(estadoAntes.contas).some(x => estadoAntes.contas[x].fonte !== 'ofx' && contas[x] && !contas[x].ate && !contas[x].fora)) contas[id].confirmar = true

  mkdirSync(a.bruto, { recursive: true })
  copyFileSync(arquivo, join(a.bruto, `${stamp}-${id}.ofx`))
  // mesma ordem do sincronizar: marca, caderno, contas e estado. Marca de outra operacao que caiu
  // fica; aqui so se resolve a queda da importacao desta mesma conta
  const marcaAlheia = Boolean(estadoAntes.sincronizando) && estadoAntes.sincronizandoConta !== id
  gravarJson(a.estado, marcaAlheia ? estadoAntes : { ...estadoAntes, sincronizando: stamp, sincronizandoConta: id })
  gravarCaderno(pasta, r.linhas)
  depoisDoCaderno()
  if (contrapartes.size) gravarContrapartes(pasta, contrapartes)
  gravarJson(a.contas, contas)
  if (!marcaAlheia) { delete estado.sincronizando; delete estado.sincronizandoConta }
  gravarJson(a.estado, estado)

  const l = [`${nome}: ${br(c.de)} a ${br(c.ate)}, ${r.novos} lancamento(s) novo(s), ${r.correcoes + r.sumidos} ajuste(s); ${STATUS[conf.status]}`]
  if (conf.status === 'divergente') l.push(`  no fim do dia ${br(conf.dia)} o banco diz ${reais(conf.saldoBanco)}, o caderno da ${reais(conf.esperado)}: diferenca de ${reais(conf.diferenca)}`)
  if (conf.status === 'sem-saldo') l.push(`  falta o saldo do fim do dia ${br(novo.ultimaSincronizacao)}: veja no app do banco e importe de novo com --saldo`)
  if (contas[id].confirmar) l.push(`  ${CONFIRMAR(nomeConta(contas, id))}`)
  if (!contas[id].dono) l.push(`  diga de quem e a conta: conta ${id} --apelido "nome" --dono empresa|pessoal`)
  return { linhas: l, codigo: conf.status === 'divergente' ? 1 : 0 }
}
