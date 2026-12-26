#!/usr/bin/env node
// /extrato: conta do banco pelo Open Finance (Pluggy Passport, na conta do proprio aluno), so leitura.
// Rodada 5.100. Dois tipos de comando (D3): os que leem o .env e falam com o banco imprimem so a
// palavra de resultado e gravam o detalhe em dados/extrato/; os que mostram numero leem so esses
// arquivos e nunca abrem o .env. Nenhum valor, documento, nome de pessoa ou numero de conta sai da
// sonda: ela conta e classifica.
// Uso: node extrato.mjs <comando> [--raiz <pasta do projeto>] [--hoje AAAA-MM-DD]
//  falam com o banco (leem o .env: PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET, PLUGGY_ITENS), so palavra:
//   sonda         -> cnpj-ok | sem-cnpj | <erro>
//   sincronizar   -> primeira-sincronizacao | sincronizado | divergente | backup-aberto | <erro>
//  so arquivos de dados/extrato/, nunca o .env:
//   ver-sonda | conferencia | contas | pendentes [AAAA-MM] | resumo AAAA-MM
//   importar-ofx <arquivo> [--saldo 1234,56]   (o extrato baixado do banco, plano B do Pluggy Passport)
//   mesma-conta <velha> <nova> | conta-diferente <nova>   (conta que trocou de fonte ou de identificador)
//   conta <id> [--apelido "Nubank PJ"] [--dono empresa|pessoal]
//   regra --texto "mercado pago" --categoria "repasse do marketplace"
// Saida: 0 tudo certo; 1 resposta negativa, erro da conexao ou recusa do portao; 2 em erro de uso.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, realpathSync, statSync, rmSync, renameSync } from 'node:fs'
import { join, dirname, resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { lerEnv } from '../../conectar/scripts/lib/env.mjs'
import { hojeLocal, dataValida } from '../../caixa/scripts/lib/fatos.mjs'
import { reais } from '../../caixa/scripts/lib/dinheiro.mjs'
import { criarCliente, ErroPluggy } from './lib/pluggy.mjs'
import {
  ErroCaderno, arquivos, lerCaderno, gravarCaderno, lerRegras, gravarRegras, lerJson, gravarJson, normalizarPluggy,
  importar, somaDaConta, conferir, centavosDoNumero, resumoDoMes, semRegra, normalizarTexto,
  linhasValidas, contraparteDaPluggy, lerContrapartes, gravarContrapartes,
} from './lib/caderno.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
export const RAIZ_PADRAO = resolve(AQUI, '..', '..', '..', '..')
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const DIAS_SONDA = 90
// primeira sincronizacao busca um ano; as seguintes voltam 30 dias antes da anterior, pra pegar
// lancamento que o banco confirmou atrasado e correcao de valor
export const DIAS_PRIMEIRA = 365
export const DIAS_SOBREPOSICAO = 30
const SEM_FIM = '9999-12-31'

export const pastaExtrato = raiz => join(raiz, 'dados', 'extrato')

// Digito verificador do CNPJ, no calculo da Receita que vale pro numerico e pro alfanumerico
// (emitido desde julho de 2026): cada caractere vale o codigo dele menos 48, pesos de 2 a 9.
function dvCnpj(base) {
  const pesos = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2].slice(13 - base.length)
  let soma = 0
  for (let i = 0; i < base.length; i++) soma += (base.charCodeAt(i) - 48) * pesos[i]
  const r = soma % 11
  return r < 2 ? 0 : 11 - r
}

export function cnpjValido(texto) {
  if (!/^[0-9A-Z]{12}\d{2}$/.test(texto)) return false
  // todo caractere igual (00000000000000) fecha o calculo e o validador oficial recusa
  if (/^(.)\1{13}$/.test(texto)) return false
  const d1 = dvCnpj(texto.slice(0, 12))
  const d2 = dvCnpj(texto.slice(0, 12) + d1)
  return texto.slice(12) === `${d1}${d2}`
}

// O taxNumber vem formatado e as vezes mascarado (achados da comum): tira a pontuacao; 11
// digitos e CPF; 14 caracteres com digito verificador certo e CNPJ (numerico ou alfanumerico).
// Qualquer outra coisa, mascara incluida, e desconhecido e nunca aprova.
export function classificarTitular(taxNumber) {
  if (typeof taxNumber !== 'string' || !/^[0-9A-Za-z.\-/ ]+$/.test(taxNumber)) return 'desconhecido'
  const limpo = taxNumber.replace(/[.\-/ ]/g, '').toUpperCase()
  if (/^\d{11}$/.test(limpo)) return 'cpf'
  if (cnpjValido(limpo)) return 'cnpj'
  return 'desconhecido'
}

export function tipoDoSaldo(balance) {
  if (typeof balance !== 'number' || !Number.isFinite(balance)) return 'ausente'
  return Number.isInteger(balance) ? 'inteiro' : 'decimal'
}

// Conta no calendario, ao meio-dia UTC, e monta o texto pelas partes (nunca corta data em UTC).
export function menosDias(dia, n) {
  const d = new Date(dia + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() - n)
  const p = x => String(x).padStart(2, '0')
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`
}

// Carimbo do arquivo (hora local, sem separador que o Windows recuse).
export function carimbo(d = new Date()) {
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

const FLAGS = ['--texto', '--categoria', '--apelido', '--dono', '--saldo']

function lerArgs(argv) {
  const [comando, ...resto] = argv
  const a = { comando, raiz: RAIZ_PADRAO, hoje: null, pos: [], f: {}, erro: null }
  for (let i = 0; i < resto.length; i++) {
    const x = resto[i]
    if (x === '--raiz' || x === '--hoje' || FLAGS.includes(x)) {
      const v = resto[++i]
      if (v === undefined) { a.erro = `falta o valor de ${x}`; continue }
      if (x === '--raiz') a.raiz = resolve(v)
      else if (x === '--hoje') a.hoje = v
      else a.f[x.slice(2)] = v
    } else if (x.startsWith('--')) a.erro = `opcao desconhecida ${x}`
    else a.pos.push(x)
  }
  return a
}

// Le as tres chaves; devolve { erro } com palavra e o nome (nunca o valor) do que falta.
export function lerConfig(raiz) {
  const env = lerEnv(join(raiz, '.env'))
  const faltam = ['PLUGGY_CLIENT_ID', 'PLUGGY_CLIENT_SECRET', 'PLUGGY_ITENS'].filter(k => !env[k])
  if (faltam.length) return { erro: `falta-chave ${faltam.join(' ')}` }
  const itens = env.PLUGGY_ITENS.split(',').map(s => s.trim()).filter(Boolean)
  if (!itens.length || itens.some(i => !UUID.test(i))) return { erro: 'item-invalido' }
  return { clientId: env.PLUGGY_CLIENT_ID, clientSecret: env.PLUGGY_CLIENT_SECRET, itens }
}

// Uma conta vista pela sonda: so tipo, classe e contagem.
async function sondarConta(cliente, conta, de, ate) {
  const r = {
    tipo: conta.type || 'desconhecido', subtipo: conta.subtype || 'desconhecido', moeda: conta.currencyCode || 'desconhecida',
    titular: classificarTitular(conta.taxNumber), saldo: tipoDoSaldo(conta.balance),
  }
  try {
    if (conta.type === 'BANK') {
      const t = await cliente.transacoes(conta.id, { dateFrom: de, dateTo: ate })
      r.lancamentos = t.length
      r.confirmados = t.filter(x => x.status === 'POSTED').length
      r.pendentes = t.filter(x => x.status === 'PENDING').length
      r.comSaldoPorLancamento = t.filter(x => typeof x.balance === 'number').length
      r.comHoraForaDaMeiaNoite = t.filter(x => typeof x.date === 'string' && !x.date.endsWith('T00:00:00.000Z')).length
      // o sinal do amount tem de bater com o tipo (DEBIT sai, CREDIT entra); a prova real confere
      r.sinalTrocado = t.filter(x => (x.type === 'DEBIT' && x.amount > 0) || (x.type === 'CREDIT' && x.amount < 0)).length
    } else if (conta.type === 'CREDIT') {
      r.faturas = (await cliente.faturas(conta.id)).length
    }
  } catch (e) {
    if (!(e instanceof ErroPluggy)) throw e
    r.erro = e.palavra
  }
  return r
}

export async function sondar({ raiz, hoje, fetch, agora = new Date() }) {
  const cfg = lerConfig(raiz)
  if (cfg.erro) return { palavra: cfg.erro, codigo: 1 }
  const cliente = criarCliente({ clientId: cfg.clientId, clientSecret: cfg.clientSecret, fetch })
  const ate = hoje || hojeLocal()
  const de = menosDias(ate, DIAS_SONDA)
  const relatorio = { feitaEm: agora.toISOString(), periodo: { de, ate }, itens: [] }
  try {
    await cliente.autenticar()
    for (const [n, itemId] of cfg.itens.entries()) {
      const it = { conexao: n + 1, contas: [] }
      relatorio.itens.push(it)
      try {
        const item = await cliente.item(itemId)
        it.status = item.status || 'desconhecido'
        it.execucao = item.executionStatus || 'desconhecido'
        it.banco = (item.connector && item.connector.name) || 'desconhecido'
        it.tipoConector = (item.connector && item.connector.type) || 'desconhecido'
        it.ultimaAtualizacao = item.lastUpdatedAt || null
        it.consentimentoVence = item.consentExpiresAt || null
        for (const conta of await cliente.contas(itemId)) it.contas.push(await sondarConta(cliente, conta, de, ate))
      } catch (e) {
        if (!(e instanceof ErroPluggy)) throw e
        it.erro = e.palavra
      }
    }
  } catch (e) {
    if (!(e instanceof ErroPluggy)) throw e
    return { palavra: e.palavra, codigo: 1 }
  }
  const pasta = pastaExtrato(raiz)
  mkdirSync(pasta, { recursive: true })
  const arquivo = join(pasta, `sonda-${carimbo(agora)}.json`)
  if (existsSync(arquivo)) return { palavra: 'sonda-ja-existe', codigo: 1 }
  writeFileSync(arquivo, JSON.stringify(relatorio, null, 2) + '\n')
  const daEmpresa = relatorio.itens.filter(it => !it.erro).flatMap(it => it.contas).filter(c => c.tipo === 'BANK' && c.titular === 'cnpj' && c.moeda === 'BRL')
  if (daEmpresa.some(c => !c.erro && c.confirmados > 0)) return { palavra: 'cnpj-ok', codigo: 0 }
  // conta da empresa achada, mas o banco nao entregou os lancamentos: a palavra e o erro, nao sem-cnpj
  const travada = daEmpresa.find(c => c.erro)
  if (travada) return { palavra: travada.erro, codigo: 1 }
  const erros = relatorio.itens.filter(it => it.erro)
  if (erros.length === relatorio.itens.length) return { palavra: erros[0].erro, codigo: 1 }
  return { palavra: 'sem-cnpj', codigo: 1 }
}

// Detalhe da ultima sonda, sem abrir o .env. Varias na pasta: usa a mais nova e diz quantas sobram.
export function verSonda(raiz) {
  const pasta = pastaExtrato(raiz)
  const sondas = existsSync(pasta) ? readdirSync(pasta).filter(n => /^sonda-.+\.json$/.test(n)).sort() : []
  if (!sondas.length) return { linhas: ['nenhuma sonda ainda: rode o comando sonda primeiro'], codigo: 1 }
  const r = JSON.parse(readFileSync(join(pasta, sondas[sondas.length - 1]), 'utf8'))
  const l = [`sonda de ${r.feitaEm}, lancamentos de ${r.periodo.de} a ${r.periodo.ate}`]
  if (sondas.length > 1) l.push(`(${sondas.length - 1} sonda(s) mais antiga(s) na pasta, ignoradas)`)
  for (const it of r.itens) {
    if (it.erro) { l.push(`conexao ${it.conexao}: erro ${it.erro}`); continue }
    l.push(`conexao ${it.conexao}: ${it.banco} (${it.tipoConector}), status ${it.status}/${it.execucao}, atualizada em ${it.ultimaAtualizacao || 'sem data'}, consentimento vence ${it.consentimentoVence || 'sem data'}`)
    if (!it.contas.length) l.push('  nenhuma conta')
    for (const c of it.contas) {
      const base = `  conta ${c.tipo}/${c.subtipo}, titular ${c.titular}, moeda ${c.moeda}, saldo ${c.saldo}`
      if (c.erro) l.push(`${base}, erro ${c.erro}`)
      else if (c.tipo === 'BANK') l.push(`${base}, ${c.lancamentos} lancamentos (${c.confirmados} confirmados, ${c.pendentes} pendentes), ${c.comSaldoPorLancamento} com saldo por lancamento, ${c.comHoraForaDaMeiaNoite} com hora fora da meia-noite, ${c.sinalTrocado ?? 0} com sinal trocado`)
      else if (c.tipo === 'CREDIT') l.push(`${base}, ${c.faturas} faturas`)
      else l.push(base)
    }
  }
  return { linhas: l, codigo: 0 }
}

// D10 (c): numa pasta com git, a pasta dados/extrato/ inteira tem de estar fora do backup. Arquivo
// ja rastreado responde "nao ignorado" (sem --no-index), e isso tambem recusa. Sem git, nada sobe.
// Git que responde com erro conta como aberto.
export const ALVOS_BACKUP = ['dados/extrato/caderno.csv', 'dados/extrato/estado.json', 'dados/extrato/contas.json', 'dados/extrato/regras.csv', 'dados/extrato/bruto/x.json', 'dados/extrato/sonda-x.json', 'dados/extrato/conciliacao/previstos.csv', 'dados/extrato/conciliacao/entrada/x.json']

const gitDe = raiz => (args, input) => spawnSync('git', ['-C', raiz, ...args], {
  encoding: 'utf8', timeout: 30000, windowsHide: true, input, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' },
})

export function backupFechado(raiz, git = gitDe(raiz)) {
  const dentro = git(['rev-parse', '--is-inside-work-tree'])
  // sem git instalado nada sobe; outro erro do processo conta como aberto
  if (dentro.error) return dentro.error.code === 'ENOENT'
  // 128 so libera quando o git diz que a pasta esta fora de repositorio; o mesmo 128 vem de
  // repositorio que o git recusa (dono diferente, permissao), e ai conta como aberto (achado da comum)
  if (dentro.status === 128) return /not a git repository/i.test(String(dentro.stderr || ''))
  if (dentro.status !== 0 || String(dentro.stdout).trim() !== 'true') return false
  // nada de dados/extrato/ pode estar rastreado (adicionado a forca com -f, ou de antes da linha do .gitignore)
  const rastreados = git(['ls-files', '-z', '--', 'dados/extrato'])
  if (rastreados.error || rastreados.status !== 0) return false
  if (String(rastreados.stdout).split('\0').some(Boolean)) return false
  // os nomes de amostra e todo arquivo que ja existe na pasta: uma excecao "!" no .gitignore que
  // solte um arquivo de verdade aparece aqui (revisao final)
  const alvos = [...new Set([...ALVOS_BACKUP, ...arquivosDaPasta(raiz)])]
  const r = git(['check-ignore', '--stdin', '-z'], alvos.join('\0') + '\0')
  if (r.error || (r.status !== 0 && r.status !== 1)) return false
  const ignorados = new Set(r.status === 0 ? String(r.stdout).split('\0').filter(Boolean) : [])
  return alvos.every(a => ignorados.has(a))
}

// Caminhos (relativos a raiz, com /) de todo arquivo que existe em dados/extrato/.
function arquivosDaPasta(raiz) {
  const base = pastaExtrato(raiz)
  if (!existsSync(base)) return []
  return readdirSync(base, { recursive: true, withFileTypes: true })
    .filter(d => d.isFile())
    .map(d => relative(raiz, join(d.parentPath ?? d.path, d.name)).split(String.fromCharCode(92)).join('/'))
}

// Uma operacao que grava em dados/extrato/ por vez (achado da comum: duas sincronizacoes juntas, ou
// um apelido trocado durante uma, sobrescreviam o caderno ou o contas.json da outra). A trava e um
// arquivo criado so se nao existir, com o dono dentro.
export const TRAVA_VELHA_MS = 30 * 60 * 1000

// O processo dono da trava ainda existe? EPERM tambem e vivo (existe, so nao e nosso).
export function processoVivo(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false
  try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' }
}

// A trava guarda "<pid>:<marca unica>". So conta como abandonada quando o processo dono morreu (achado
// da comum: pela idade sozinha, uma sincronizacao lenta perdia a vez); sem pid legivel, vale a idade.
// No fim, so o dono apaga, conferindo a marca.
// Le a trava que esta no lugar: conteudo e se o dono a abandonou (processo morto; sem pid legivel,
// mais de 30 minutos). Sem trava, null.
function lerTrava(trava, agoraMs, vivo) {
  let conteudo = ''
  let idade = 0
  try { conteudo = readFileSync(trava, 'utf8'); idade = agoraMs - statSync(trava).mtimeMs } catch (e) {
    if (e.code === 'ENOENT') return null
    return { conteudo: null, abandonada: false }
  }
  const pid = /^\d+:/.test(conteudo) ? Number(conteudo.split(':')[0]) : null
  return { conteudo, abandonada: pid === null ? idade > TRAVA_VELHA_MS : !vivo(pid) }
}

// Nenhum processo rouba a trava sozinho (2a volta da revisao: soltar trava abandonada no automatico
// abre corrida entre processos). Trava de dono morto responde abandonada, e quem tira e o comando
// destravar, chamado de proposito.
export async function comTrava(pasta, fn, { agoraMs = Date.now(), vivo = processoVivo } = {}) {
  mkdirSync(pasta, { recursive: true })
  const trava = join(pasta, '.trava')
  const marca = `${process.pid}:${randomUUID()}`
  try { writeFileSync(trava, marca, { flag: 'wx' }) } catch (e) {
    if (e.code !== 'EEXIST') throw e
    const t = lerTrava(trava, agoraMs, vivo)
    return { ocupado: true, abandonada: Boolean(t && t.abandonada) }
  }
  try { return { valor: await fn() } } finally {
    let dono = false
    try { dono = readFileSync(trava, 'utf8') === marca } catch { dono = false }
    if (dono) rmSync(trava, { force: true })
  }
}

// Tira a trava so se o dono a abandonou. Renomeia pra fora do lugar e confere que tirou a mesma que
// julgou; se for outra (alguem pegou no meio), devolve e desiste.
export function destravar(raiz, { agoraMs = Date.now(), vivo = processoVivo, antesDeTirar = () => {} } = {}) {
  const trava = join(pastaExtrato(raiz), '.trava')
  const t = lerTrava(trava, agoraMs, vivo)
  if (!t) return { linhas: ['nada travado'], codigo: 0 }
  if (!t.abandonada) return { linhas: ['a trava e de uma operacao que ainda esta rodando: espere ela terminar'], codigo: 1 }
  antesDeTirar()
  const tumba = `${trava}.solta.${randomUUID()}`
  try { renameSync(trava, tumba) } catch (e) {
    if (e.code === 'ENOENT') return { linhas: ['nada travado'], codigo: 0 }
    throw e
  }
  let tirada = null
  try { tirada = readFileSync(tumba, 'utf8') } catch { tirada = null }
  if (tirada !== t.conteudo) {
    try { renameSync(tumba, trava) } catch { /* ja tem outra no lugar */ }
    return { linhas: ['a trava mudou de dono no meio: rode de novo'], codigo: 1 }
  }
  rmSync(tumba, { force: true })
  return { linhas: ['trava abandonada tirada: pode rodar o comando de novo'], codigo: 0 }
}

export function lerTudo(pasta) {
  const a = arquivos(pasta)
  return { linhas: lerCaderno(pasta), contas: lerJson(a.contas, {}), estado: lerJson(a.estado, { contas: {} }), regras: lerRegras(pasta) }
}

// Busca as contas correntes de cada item, junta ao caderno e passa pelo portao de saldo.
// depoisDoCaderno: gancho de teste que simula o processo caindo entre o caderno e o estado
export async function sincronizar({ raiz, hoje, fetch, agora = new Date(), backup = backupFechado, depoisDoCaderno = () => {} }) {
  if (!backup(raiz)) return { palavra: 'backup-aberto', codigo: 1 }
  const t = await comTrava(pastaExtrato(raiz), () => sincronizarSemTrava({ raiz, hoje, fetch, agora, depoisDoCaderno }))
  if (t.ocupado) return { palavra: t.abandonada ? 'trava-abandonada' : 'ja-sincronizando', codigo: 1 }
  return t.valor
}

async function sincronizarSemTrava({ raiz, hoje, fetch, agora, depoisDoCaderno }) {
  const cfg = lerConfig(raiz)
  if (cfg.erro) return { palavra: cfg.erro, codigo: 1 }
  const pasta = pastaExtrato(raiz)
  const a = arquivos(pasta)
  let dados
  let contrapartes
  try { dados = lerTudo(pasta); contrapartes = lerContrapartes(pasta) } catch (e) {
    if (e instanceof ErroCaderno) return { palavra: e.palavra, codigo: 1 }
    throw e
  }
  let { linhas } = dados
  const { contas, estado } = dados
  if (!estado.contas) estado.contas = {}
  // copia do estado de antes: vai pro disco com a marca de gravacao em andamento (revisao final)
  const estadoAntes = JSON.parse(JSON.stringify(estado))
  delete estado.sincronizando
  const cliente = criarCliente({ clientId: cfg.clientId, clientSecret: cfg.clientSecret, fetch })
  const ate = hoje || hojeLocal()
  const stamp = carimbo(agora)
  const n = { primeira: 0, conferidas: 0, divergentes: 0 }
  // contas que passaram pelo portao nesta busca: a marca de queda so sai quando todas passaram
  const passaram = new Set()
  const vieram = new Set()
  const novas = []
  let erro = null
  const anotarErro = e => {
    if (!(e instanceof ErroPluggy) && !(e instanceof ErroCaderno)) throw e
    erro = erro || e.palavra
  }
  try {
    await cliente.autenticar()
  } catch (e) {
    if (!(e instanceof ErroPluggy)) throw e
    return { palavra: e.palavra, codigo: 1 }
  }
  for (const itemId of cfg.itens) {
    let lista
    try { lista = await cliente.contas(itemId) } catch (e) { anotarErro(e); continue }
    for (const conta of lista) {
      if (conta.type !== 'BANK') continue
      if (typeof conta.id !== 'string' || !UUID.test(conta.id)) { erro = erro || 'resposta-estranha'; continue }
      const titular = classificarTitular(conta.taxNumber)
      const antes = contas[conta.id] || {}
      vieram.add(conta.id)
      contas[conta.id] = { ...antes, apelido: antes.apelido || '', dono: antes.dono || (titular === 'cnpj' ? 'empresa' : ''), titular, moeda: conta.currencyCode || 'desconhecida', subtipo: conta.subtype || '' }
      if (conta.currencyCode !== 'BRL') { contas[conta.id].fora = 'moeda diferente de real'; continue }
      const est = estado.contas[conta.id]
      const de = est ? menosDias(est.ultimaSincronizacao, DIAS_SOBREPOSICAO) : menosDias(ate, DIAS_PRIMEIRA)
      try {
        // sem dateTo: o saldo do banco e de agora, entao o lancamento de hoje tem de entrar
        const brutas = await cliente.transacoes(conta.id, { dateFrom: de })
        // milesimos no nome: duas sincronizacoes seguidas no mesmo segundo nao se sobrescrevem
        const arqBruto = join(a.bruto, `${stamp}.${String(agora.getMilliseconds()).padStart(3, '0')}-${conta.id}.json`)
        if (existsSync(arqBruto)) return { palavra: 'bruto-ja-existe', codigo: 1 }
        gravarJson(arqBruto, { buscadoEm: agora.toISOString(), dateFrom: de, transacoes: brutas })
        const saldoBanco = centavosDoNumero(conta.balance)
        const r = importar(linhas, brutas.map(t => normalizarPluggy(t, conta)), { conta: conta.id, de, ate: SEM_FIM, importadoEm: stamp })
        linhas = r.linhas
        for (const t of brutas) {
          const quem = contraparteDaPluggy(t)
          if (quem) contrapartes.set(`${conta.id}|${t.id}`, quem)
        }
        const soma = somaDaConta(linhas, conta.id)
        const importe = { novos: r.novos, correcoes: r.correcoes, sumidos: r.sumidos, repetidosNaFonte: r.repetidosNaFonte, outroStatus: r.outroStatus }
        if (!est) {
          estado.contas[conta.id] = { inicio: de, saldoInicial: saldoBanco - soma, pendentesNaPrimeira: r.pendentes, ultimaSincronizacao: ate, ultimaConferencia: { status: 'primeira', em: stamp, pendentes: r.pendentes }, ultimoImport: importe }
          n.primeira++
          novas.push(conta.id)
          passaram.add(conta.id)
        } else {
          const c = conferir(est, soma, saldoBanco, r.pendentes)
          // a conferencia pode ter descoberto que o banco conta o pendente no saldo e corrigido o inicio
          est.saldoInicial = c.saldoInicial
          if (c.pendenteNoSaldo !== undefined) est.pendenteNoSaldo = c.pendenteNoSaldo
          est.ultimaSincronizacao = ate
          est.ultimaConferencia = { status: c.status, em: stamp, saldoBanco, esperado: c.esperado, diferenca: c.diferenca, pendentes: r.pendentes }
          est.ultimoImport = importe
          passaram.add(conta.id)
          if (c.status === 'divergente') n.divergentes++
          else n.conferidas++
        }
      } catch (e) { anotarErro(e) }
    }
  }
  // conta nova enquanto outra, ainda valendo, nao veio nesta busca (extrato em arquivo, ou banco
  // autorizado de novo com outro identificador): pode ser a mesma, e so a pessoa sabe (5.114)
  const orfa = Object.keys(estadoAntes.contas || {}).some(id => !vieram.has(id) && contas[id] && !contas[id].ate && !contas[id].fora)
  if (orfa) for (const id of novas) contas[id].confirmar = true
  // caderno e estado sao dois arquivos: primeiro a marca no estado de antes, depois o caderno, e por
  // ultimo o estado novo, sem a marca. Se o processo cair no meio, a marca fica e o resumo e a
  // conferencia recusam ate a proxima sincronizacao (revisao final)
  gravarJson(a.estado, { ...estadoAntes, sincronizando: stamp })
  gravarCaderno(pasta, linhas)
  depoisDoCaderno()
  if (contrapartes.size) gravarContrapartes(pasta, contrapartes)
  gravarJson(a.contas, contas)
  // depois de uma queda, a marca so sai quando toda conta do estado passou de novo pelo portao
  // (achado da comum: uma busca que falhou depois da queda apagava a marca e o caderno novo
  // aparecia conferido pelo estado velho)
  // conta de arquivo (5.114) nunca passa por aqui, e a que foi trocada por outra nao volta mais: ela so segura a marca quando a queda foi na importacao dela
  const faltaPassar = id => !passaram.has(id) && estadoAntes.contas[id].fonte !== 'ofx' && !(contas[id] && contas[id].ate)
  if (estadoAntes.sincronizando && (estadoAntes.sincronizandoConta || Object.keys(estadoAntes.contas || {}).some(faltaPassar))) estado.sincronizando = estadoAntes.sincronizando
  gravarJson(a.estado, estado)
  if (n.divergentes) return { palavra: 'divergente', codigo: 1 }
  if (erro) return { palavra: erro, codigo: 1 }
  if (Object.values(contas).some(c => c.confirmar)) return { palavra: 'confirmar-conta', codigo: 1 }
  if (!n.primeira && !n.conferidas) return { palavra: 'sem-conta-corrente', codigo: 1 }
  return n.conferidas ? { palavra: 'sincronizado', codigo: 0 } : { palavra: 'primeira-sincronizacao', codigo: 0 }
}

export const nomeConta = (contas, id) => (contas[id] && contas[id].apelido) || `conta ${id.slice(0, 8)}`

export const STATUS = {
  primeira: 'ainda nao conferido (a conferencia comeca na proxima sincronizacao)',
  conferido: 'saldo conferido com o banco',
  'conferido-com-pendentes': 'saldo conferido com o banco (o banco conta os pendentes no saldo)',
  divergente: 'SALDO NAO BATE com o banco',
  'sem-saldo': 'saldo nao conferido (falta o saldo do ultimo dia do arquivo)',
}

export const CONFIRMAR = conta => `a ${conta} apareceu agora e pode ser uma que ja estava aqui. Veja no comando contas e responda com mesma-conta <velha> <nova> ou conta-diferente <nova>`

// Comandos que so leem dados/extrato/: nunca abrem o .env.
const PAROU_NO_MEIO = 'a ultima sincronizacao parou no meio da gravacao: rode o comando sincronizar de novo antes de olhar o saldo'

export function conferencia(raiz) {
  const { contas, estado } = lerTudo(pastaExtrato(raiz))
  if (estado.sincronizando) return { linhas: [PAROU_NO_MEIO], codigo: 1 }
  const ids = Object.keys(estado.contas || {}).sort()
  if (!ids.length) return { linhas: ['nenhuma conta sincronizada ainda: rode o comando sincronizar'], codigo: 1 }
  const l = []
  let aberta = false
  for (const id of ids) {
    const e = estado.contas[id]
    const c = e.ultimaConferencia || {}
    const i = e.ultimoImport || {}
    l.push(`${nomeConta(contas, id)} (${(contas[id] && contas[id].dono) || 'sem dono'}): ${STATUS[c.status] || c.status}, em ${c.em}`)
    if (c.status === 'divergente') {
      aberta = true
      l.push(`  banco diz ${reais(c.saldoBanco)}, o caderno da ${reais(c.esperado)}: diferenca de ${reais(c.diferenca)}${c.pendentes ? `; pendentes agora: ${reais(c.pendentes)}` : ''}`)
    }
    l.push(`  ultima importacao: ${i.novos || 0} novos, ${i.correcoes || 0} correcoes, ${i.sumidos || 0} sumidos da fonte`)
  }
  return { linhas: l, codigo: aberta ? 1 : 0 }
}

export function listarContas(raiz) {
  const { contas } = lerTudo(pastaExtrato(raiz))
  const ids = Object.keys(contas).sort()
  if (!ids.length) return { linhas: ['nenhuma conta ainda: rode o comando sincronizar'], codigo: 1 }
  return {
    linhas: ids.map(id => { const c = contas[id]; return `${id}  ${c.apelido || '(sem apelido)'}, dono ${c.dono || 'nao marcado'}, titular ${c.titular}, ${c.subtipo || 'conta'}${c.desde ? `, vale desde ${c.desde}` : ''}${c.ate ? `, vale ate ${c.ate}` : ''}${c.fora ? `, fora: ${c.fora}` : ''}${c.confirmar ? ', A CONFIRMAR: e uma conta nova ou uma que ja estava aqui?' : ''}` }),
    codigo: 0,
  }
}

export function marcarConta(raiz, id, { apelido, dono }) {
  const pasta = pastaExtrato(raiz)
  const { contas } = lerTudo(pasta)
  if (!contas[id]) return { linhas: ['conta desconhecida: veja o id no comando contas'], codigo: 1 }
  if (dono !== undefined && dono !== 'empresa' && dono !== 'pessoal') return { linhas: ['dono tem de ser empresa ou pessoal'], codigo: 2 }
  if (apelido === undefined && dono === undefined) return { linhas: ['diga --apelido, --dono ou os dois'], codigo: 2 }
  if (apelido !== undefined) contas[id].apelido = apelido.trim()
  if (dono !== undefined) contas[id].dono = dono
  gravarJson(arquivos(pasta).contas, contas)
  return { linhas: [`conta ${contas[id].apelido || id} anotada: dono ${contas[id].dono || 'nao marcado'}`], codigo: 0 }
}

// A mesma conta em duas fontes. O ultimo dia da velha fica com a nova: o arquivo pode ter sido baixado
// no meio dele, e a busca pelo Pluggy Passport traz o dia inteiro (achado da comum no plano).
export function mesmaConta(raiz, velha, nova) {
  const pasta = pastaExtrato(raiz)
  const { contas, estado } = lerTudo(pasta)
  const ev = estado.contas && estado.contas[velha]
  const en = estado.contas && estado.contas[nova]
  if (!ev || !en || !contas[velha] || !contas[nova] || velha === nova) return { linhas: ['uso: mesma-conta <id da velha> <id da nova>; os ids saem no comando contas'], codigo: 2 }
  if (contas[velha].ate || contas[velha].fora) return { linhas: ['a conta velha ja foi trocada por outra: veja no comando contas'], codigo: 1 }
  const apelido = contas[velha].apelido || contas[nova].apelido || ''
  const dono = contas[velha].dono || contas[nova].dono || ''
  if (en.fonte === 'ofx' && ev.fonte !== 'ofx') {
    // ela ja entra pelo Pluggy Passport, que atualiza sozinho: o arquivo sobra
    contas[nova].fora = 'e a mesma conta que ja entra pelo Pluggy Passport'
    delete contas[nova].confirmar
    gravarJson(arquivos(pasta).contas, contas)
    return { linhas: [`certo: a ${nomeConta(contas, velha)} segue pelo Pluggy Passport, e o arquivo fica de fora pra nao contar duas vezes`], codigo: 0 }
  }
  const corte = ev.ultimaSincronizacao
  if (en.inicio > corte) return { linhas: [`ficaria um buraco: a velha vai ate ${corte} e a nova comeca em ${en.inicio}`], codigo: 1 }
  contas[velha].ate = menosDias(corte, 1)
  Object.assign(contas[nova], { apelido, dono, desde: corte, continua: velha })
  delete contas[nova].confirmar
  gravarJson(arquivos(pasta).contas, contas)
  return { linhas: [`certo: ${nomeConta(contas, nova)} e uma conta so; a fonte antiga vale ate ${contas[velha].ate} e a nova desde ${corte}`], codigo: 0 }
}

export function contaDiferente(raiz, id) {
  const pasta = pastaExtrato(raiz)
  const { contas } = lerTudo(pasta)
  if (!contas[id]) return { linhas: ['conta desconhecida: veja o id no comando contas'], codigo: 1 }
  delete contas[id].confirmar
  gravarJson(arquivos(pasta).contas, contas)
  return { linhas: [`certo: ${nomeConta(contas, id)} e outra conta`], codigo: 0 }
}

export function novaRegra(raiz, { texto, categoria }) {
  const pasta = pastaExtrato(raiz)
  const t = String(texto ?? '').trim()
  const c = String(categoria ?? '').trim()
  if (!normalizarTexto(t) || !c) return { linhas: ['uso: regra --texto "parte da descricao" --categoria "nome"'], codigo: 2 }
  const regras = lerRegras(pasta)
  if (regras.some(r => normalizarTexto(r.texto) === normalizarTexto(t))) return { linhas: [`ja existe regra pra "${t}"`], codigo: 1 }
  gravarRegras(pasta, [...regras, { texto: t, categoria: c }])
  return { linhas: [`regra anotada: descricao com "${t}" vira ${c} (vale a primeira regra que casar, na ordem do arquivo)`], codigo: 0 }
}

export function pendentes(raiz, mes) {
  const { linhas, contas, regras } = lerTudo(pastaExtrato(raiz))
  const grupos = semRegra(linhasValidas(linhas, contas), regras, { mes })
  if (!grupos.length) return { linhas: [mes ? `nada sem categoria em ${mes}` : 'nada sem categoria'], codigo: 0 }
  const l = [`${grupos.length} descricao(oes) sem categoria${mes ? ` em ${mes}` : ''}, as de maior valor primeiro:`]
  for (const g of grupos.slice(0, 30)) l.push(`  ${g.vezes}x, total ${reais(g.centavos)}: ${g.descricao}`)
  if (grupos.length > 30) l.push(`  (e mais ${grupos.length - 30})`)
  return { linhas: l, codigo: 0 }
}

export function resumo(raiz, mes) {
  const { linhas, contas, estado, regras } = lerTudo(pastaExtrato(raiz))
  if (estado.sincronizando) return { linhas: [PAROU_NO_MEIO], codigo: 1 }
  const r = resumoDoMes(linhas, { contas, estado, regras, mes })
  if (r.recusa === 'conta-a-confirmar') return { linhas: [`resumo recusado: ${CONFIRMAR(r.conta)}`], codigo: 1 }
  if (r.recusa === 'conta-aberta') return { linhas: [`resumo recusado: o saldo da ${r.conta} nao bate com o banco. Rode o comando conferencia pra ver a diferenca.`], codigo: 1 }
  if (r.recusa === 'antes-do-caderno') return { linhas: [`resumo recusado: o caderno da ${r.conta} comeca em ${r.inicio}; o primeiro mes inteiro e o seguinte.`], codigo: 1 }
  if (r.recusa === 'depois-da-sincronizacao') return { linhas: [`resumo recusado: a ${r.conta} foi sincronizada pela ultima vez em ${r.ate}; rode o comando sincronizar antes.`], codigo: 1 }
  const l = [`resumo de ${mes}`]
  for (const c of r.porConta) {
    const fimTexto = c.ate ? `estava com ${reais(c.saldoFinal)} na ultima busca, em ${c.ate} (mes em andamento)` : `terminou com ${reais(c.saldoFinal)}`
    if (c.saldoInicial === null) l.push(`${c.apelido} (${c.dono}): entrou ${reais(c.entradas)}, saiu ${reais(-c.saidas)}${c.ate ? ` ate ${c.ate} (mes em andamento)` : ''}; ${STATUS[c.conferencia] || c.conferencia}`)
    else l.push(`${c.apelido} (${c.dono}): comecou com ${reais(c.saldoInicial)}, entrou ${reais(c.entradas)}, saiu ${reais(-c.saidas)}, ${fimTexto}; ${STATUS[c.conferencia] || c.conferencia}`)
    if (c.pendentesNoBanco) l.push(`  o banco mostrava ${reais(c.saldoFinal + c.pendentesNoBanco)}, porque ja conta ${reais(c.pendentesNoBanco)} de lancamento pendente; o caderno so conta quando o banco confirmar`)
  }
  if (!r.porConta.length) l.push('nenhuma conta com dono marcado e sincronizada')
  if (r.categorias.length) {
    l.push('por categoria (entrada positiva, saida negativa):')
    for (const c of r.categorias) l.push(`  ${c.categoria}: ${reais(c.centavos)}`)
  }
  if (r.semCategoria) l.push(`${r.semCategoria} lancamento(s) sem categoria: rode pendentes ${mes}`)
  for (const av of r.avisos) l.push(`aviso: ${av}`)
  l.push(`gerado por: node .claude/skills/extrato/scripts/extrato.mjs resumo ${mes}`)
  return { linhas: l, codigo: 0 }
}

export async function executar(argv, escrever = console.log, { fetch, agora } = {}) {
  const a = lerArgs(argv)
  if (a.hoje && !dataValida(a.hoje)) { escrever('uso: --hoje AAAA-MM-DD'); return 2 }
  if (a.erro) { escrever(a.erro); return 2 }
  // os dois que leem o .env: so a palavra sai
  if (a.comando === 'sonda' || a.comando === 'sincronizar') {
    const op = { raiz: a.raiz, hoje: a.hoje, fetch, agora: agora || new Date() }
    const r = a.comando === 'sonda' ? await sondar(op) : await sincronizar(op)
    escrever(r.palavra)
    return r.codigo
  }
  const mes = a.pos[0]
  // quem grava em dados/extrato/ espera a vez (a sincronizacao pode estar no meio)
  const travado = async fn => {
    const t = await comTrava(pastaExtrato(a.raiz), fn)
    if (!t.ocupado) return t.valor
    if (t.abandonada) return { linhas: ['a ultima operacao do extrato parou sem soltar a trava: rode o comando destravar e depois este de novo'], codigo: 1 }
    return { linhas: ['outra operacao do extrato esta gravando agora (uma sincronizacao, por exemplo): tente de novo em instantes'], codigo: 1 }
  }
  const so = {
    // a leitura tambem espera a vez: no meio de uma sincronizacao, caderno e estado nao andam juntos
    'ver-sonda': () => verSonda(a.raiz),
    destravar: () => destravar(a.raiz),
    // carregado so aqui: o importar-ofx.mjs importa deste arquivo
    'importar-ofx': async () => (a.pos[0] ? (await import('./importar-ofx.mjs')).importarOfx({ raiz: a.raiz, arquivo: a.pos[0], saldo: a.f.saldo, hoje: a.hoje, agora: agora || new Date() }) : { linhas: ['uso: importar-ofx <arquivo> [--saldo 1234,56]'], codigo: 2 }),
    conferencia: () => travado(() => conferencia(a.raiz)),
    contas: () => travado(() => listarContas(a.raiz)),
    conta: () => (a.pos[0] ? travado(() => marcarConta(a.raiz, a.pos[0], { apelido: a.f.apelido, dono: a.f.dono })) : { linhas: ['uso: conta <id> --apelido "nome" --dono empresa|pessoal'], codigo: 2 }),
    'mesma-conta': () => travado(() => mesmaConta(a.raiz, a.pos[0], a.pos[1])),
    'conta-diferente': () => (a.pos[0] ? travado(() => contaDiferente(a.raiz, a.pos[0])) : { linhas: ['uso: conta-diferente <id>'], codigo: 2 }),
    regra: () => travado(() => novaRegra(a.raiz, { texto: a.f.texto, categoria: a.f.categoria })),
    pendentes: () => (mes && !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? { linhas: ['uso: pendentes [AAAA-MM]'], codigo: 2 } : travado(() => pendentes(a.raiz, mes))),
    resumo: () => (mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? travado(() => resumo(a.raiz, mes)) : { linhas: ['uso: resumo AAAA-MM'], codigo: 2 }),
  }[a.comando]
  if (so) {
    let r
    try { r = await so() } catch (e) {
      if (!(e instanceof ErroCaderno)) throw e
      r = { linhas: [`arquivo de dados/extrato com problema: ${e.palavra}`], codigo: 1 }
    }
    for (const linha of r.linhas) escrever(linha)
    return r.codigo
  }
  escrever('uso: node extrato.mjs sonda | sincronizar | importar-ofx <arquivo> | ver-sonda | conferencia | contas | conta <id> | mesma-conta <velha> <nova> | conta-diferente <nova> | regra | pendentes [AAAA-MM] | resumo AAAA-MM | destravar [--raiz <pasta do projeto>]')
  return 2
}

function chamadoDireto() {
  if (!process.argv[1]) return false
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (chamadoDireto()) {
  executar(process.argv.slice(2)).then(c => { process.exitCode = c }, () => { console.log('erro-inesperado'); process.exitCode = 1 })
}
