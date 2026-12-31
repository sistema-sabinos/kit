// Confere chave do .env sem mostrar o valor. 5.49 (autonomia, 2026-11-04): o deny do .env saiu (bloco 11);
// a IA pode ler o .env pra usar, e o valor nunca vai pro chat (regra 15). Quem quer saber se a chave
// esta la, ou se colou certo, roda isto em vez de abrir o arquivo. Nenhum valor sai, nem pedaco dele,
// nem o texto da linha do --em. Nao importa a lib/env.mjs do mercado-livre, que e pacote.
// 5.118: abrir e o unico que grava. Poe no fim do arquivo a linha NOME= de cada nome que falta, vazia, sem mexer no que
// ja esta la, e abre ele no editor da pessoa, pra ela colar.
// Uso:
//   node .claude/skills/conectar/scripts/chave.mjs tem NOME [NOME...] [--arquivo <caminho>]
//   node .claude/skills/conectar/scripts/chave.mjs nomes [--arquivo <caminho>]
//   node .claude/skills/conectar/scripts/chave.mjs bate NOME --em <arquivo>:<linha> [--arquivo <caminho>]
//   node .claude/skills/conectar/scripts/chave.mjs bate NOME --com <outro .env> [--arquivo <caminho>]
//   node .claude/skills/conectar/scripts/chave.mjs abrir NOME [NOME...] [--arquivo <caminho>]
// Na pasta-mae, <pasta>/.env olha o .env de um projeto (um nivel abaixo, so).
// Saida: 0 com tudo tem (ou bate, ou aberto), 1 com algum falta (ou nao bate, ou sem editor que abrisse), 2 em erro de
// uso, de leitura ou de gravacao.
import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, resolve } from 'node:path'
import { abrirNoEditor } from './lib/editor.mjs'

const ARQUIVOS = ['.env', 'app/codigo/.env.local', '../.env']
const DO_PROJETO = /^[\p{L}\p{N}_][\p{L}\p{N} _.-]*\/\.env$/u
const naLista = arq => ARQUIVOS.includes(arq) || DO_PROJETO.test(arq)
const barras = s => (s || '').split(String.fromCharCode(92)).join('/')
const NOME = /^[A-Za-z_][A-Za-z0-9_]*$/
// origem do --em que ja e segredo: comparar ali nao prova nada e ainda abriria o arquivo. O
// .env.example (e .sample, .template, .<x>.example) sobe pro GitHub e e onde a faxina acha chave
// esquecida: fica liberado, no molde do FONTE_SEGREDO do barrar-perigoso (interna do fechamento)
const ORIGEM_PROIBIDA = [
  /(^|\/)\.env(?!(\.[^/.]+)*\.(example|sample|template)$)[^/]*$/i, /(^|\/)dados\/sessao\//i, /(^|\/)dados\/chrome-perfil\//i, /(^|\/)dados\/chrome-leitura\//i, /\.har$/i,
  /(^|\/)storage-state[^/]*\.json$/i, /(^|\/)\.auth(\/|$)/i, /(^|\/)[^/]*totp[^/]*\.json$/i,
]

function sair(codigo, recado) {
  if (recado) console.error(recado)
  process.exit(codigo)
}

function lerArgs(argv) {
  const [comando, ...resto] = argv
  const a = { comando, nomes: [], arquivo: '.env', em: null, com: null }
  for (let i = 0; i < resto.length; i++) {
    if (resto[i] === '--arquivo') a.arquivo = resto[++i]
    else if (resto[i] === '--em') a.em = resto[++i]
    else if (resto[i] === '--com') a.com = resto[++i]
    else a.nomes.push(resto[i])
  }
  return a
}

const preso = arq => `outro programa está com o ${arq} preso. Feche ele e rode de novo`

// devolve o texto, ou null quando o arquivo nao existe; o recado de erro nunca leva conteudo
function lerTexto(caminho) {
  try { return readFileSync(caminho, 'utf8') } catch (e) {
    if (e.code === 'ENOENT') return null
    sair(2, e.code === 'EBUSY' ? preso(caminho) : `nao deu pra ler ${caminho} (${e.code || 'erro'})`)
  }
}

const LINHA = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/
function lerEnv(texto) {
  const valores = new Map()
  for (const linha of texto.split(/\r?\n/)) {
    const l = linha.trim()
    if (!l || l.startsWith('#')) continue
    const m = l.match(LINHA)
    if (!m) continue
    let v = m[2].trim()
    if (v.length >= 2 && (v[0] === '"' || v[0] === "'") && v.at(-1) === v[0]) v = v.slice(1, -1)
    valores.set(m[1], v)
  }
  return valores
}

// chave colada no topo do arquivo gruda no nome da primeira linha e vira parte dele: dali sai so o numero da linha. Nome
// de chave e maiuscula e numero em pedacos curtos; a semente do codigo de duas etapas, um pedaco so, passa de 16
const PARECE_NOME = /^(?=.{1,64}$)[A-Z0-9]{0,16}(_[A-Z0-9]{0,16})*$/
function linhasEstranhas(texto) {
  return texto.split(/\r?\n/).flatMap((linha, i) => {
    const l = linha.trim()
    if (!l.includes('=') || l.startsWith('#') || PARECE_NOME.test(l.replace(/^export\s+/, '').split('=')[0].trim())) return []
    return `linha ${i + 1}: nome estranho, não mostro porque pode ser uma chave colada no lugar errado`
  })
}

// a linha que vale pro nome (a ultima, como no lerEnv), a partir de 1, e o que vem depois do = nela
function achar(texto, nome) {
  const linhas = texto.split(/\r?\n/), i = linhas.findLastIndex(l => l.trim().match(LINHA)?.[1] === nome)
  const igual = i < 0 ? -1 : linhas[i].indexOf('=')
  return { linha: i + 1, igual, resto: i < 0 ? '' : linhas[i].slice(igual + 1) }
}
// linha vazia so com as aspas (A=""): colada logo depois do =, a chave levaria elas junto, e o Node le tudo como valor
const SO_ASPAS = /^\s*(?:""|'')\s*$/
const ASPAS_SOBRANDO = /^\s*(?:""|'')\S|^\s*[^\s"'].*(?:""|'')\s*$/
// onde a pessoa cola: linha e coluna, a partir de 1, logo depois do =, ou entre as aspas que ja estavam la
function lugarDeColar(texto, nome) {
  const { linha, igual, resto } = achar(texto, nome)
  return { linha, coluna: igual + 2 + (SO_ASPAS.test(resto) ? resto.search(/["']/) + 1 : 0) }
}

// o valor tem de aparecer inteiro: colado em qualquer outro caractere, o .env pode guardar so um
// pedaco e apagar a origem perderia o resto (comum do Codex e cetico do conserto, chat 7). Linha na
// forma NOME=valor, NOME: valor ou "chave": "valor" vale pelo valor inteiro dali (interna do
// fechamento: o token do Telegram, <id>:<hash>, cortado no : batia). No texto solto so espaco, aspas,
// crase e ponta da linha separam; ponto, virgula, ponto e virgula e barra de tabela so com espaco ou
// fim do outro lado (1|chave e chave.resto sao a mesma chave), e o valor de ?nome= ou &nome= de link
// vai ate o & ou o #, so quando a palavra tem ? ou :// (link de verdade). A forma so decide quando o
// valor dela, sem " #comentario", sem , ou ; no fim e sem aspas, e um token limpo; codigo, frase ou
// chave/valor dentro de chaves caem no texto solto (conferente da volta 1 do fechamento).
const FORMAS = [/^(?:export\s+)?[A-Za-z_][A-Za-z0-9_]*\s*=(.*)$/, /^[\p{L}_][\p{L}\p{N}_.-]*\s*:(?:\s+(.*))?$/u, /^"[^"]*"\s*:(.*)$/]
const semAspas = v => (v.length >= 2 && `"'\``.includes(v[0]) && v.at(-1) === v[0] ? v.slice(1, -1) : v)
const LIMPO = /^[^\s()[\]{}"'`]*$/
const SEPARA = /[\s"'`]/
const vazioOuEspaco = c => c === undefined || /\s/.test(c)
function inteiroNa(linha, valor) {
  for (const re of FORMAS) {
    const m = linha.trim().match(re)
    if (!m) continue
    const v = semAspas((m[1] ?? '').replace(/\s+#.*$/, '').trim().replace(/[,;]$/, ''))
    // link dentro da forma (URL=https://x/?token=...) cai no texto solto, onde o doLink le
    if (LIMPO.test(v) && !/\?|:\/\//.test(v)) return v === valor
    break
  }
  for (let i = linha.indexOf(valor); i >= 0; i = linha.indexOf(valor, i + 1)) {
    const a = linha[i - 1]
    const d = linha[i + valor.length]
    const palavra = linha.slice(0, i).split(SEPARA).pop()
    const doLink = a === '=' && /[?&][A-Za-z0-9_.-]+=$/.test(palavra) && /\?|:\/\//.test(palavra)
    // NOME= ou --opcao= como palavra inteira antes do valor (compose, docker -e, set): conferente da volta 2
    const daVariavel = a === '=' && /^(?:--?[A-Za-z][A-Za-z0-9_.-]*|[A-Z_][A-Z0-9_]*)=$/.test(palavra)
    const antesOk = a === undefined || SEPARA.test(a) || doLink || daVariavel || (a === '|' && vazioOuEspaco(linha[i - 2]))
    const depoisOk = d === undefined || SEPARA.test(d) || (doLink && '&#'.includes(d)) || (',.;|'.includes(d) && vazioOuEspaco(linha[i + valor.length + 1]))
    if (antesOk && depoisOk) return true
  }
  return false
}

function linhaDeOrigem(em) {
  const i = (em || '').lastIndexOf(':')
  const caminho = barras(i > 0 ? em.slice(0, i) : '').replace(/^(\.\/)+/, '')
  const n = Number(i > 0 ? em.slice(i + 1) : NaN)
  if (!caminho || !Number.isInteger(n) || n < 1) sair(2, 'use --em <arquivo>:<linha>, com a linha a partir de 1')
  if (isAbsolute(caminho) || /^[A-Za-z]:/.test(caminho) || caminho.split('/').includes('..')) {
    sair(2, '--em aceita so caminho dentro do projeto, sem ..')
  }
  if (ORIGEM_PROIBIDA.some(r => r.test(caminho))) sair(2, `--em recusa ${caminho}: e arquivo de segredo ou de sessao`)
  const texto = lerTexto(caminho)
  if (texto === null) sair(2, `sem ${caminho}`)
  const linhas = texto.split(/\r?\n/)
  if (n > linhas.length) sair(2, `${caminho} tem menos de ${n} linhas`)
  return linhas[n - 1]
}

// no Mac sem as ferramentas da Apple o git e um atalho que so abre a janela de instalar: ali nao tem git, e nem se chama.
// Copia do guardaMac do backup da pasta-mae, porque a skill roda sozinha
function temGit() {
  if (process.platform !== 'darwin') return true
  const r = spawnSync('xcode-select', ['-p'], { encoding: 'utf8', timeout: 10000 })
  return r.status === 0 && existsSync(resolve(r.stdout.trim(), 'usr/bin/git'))
}

// o motivo de nao abrir, ou null: o git segura o arquivo, nao tem git, ou a pasta nao e repositorio. Sem --no-index:
// arquivo que ja entrou no git segue entrando em cada commit mesmo com a regra, e tambem para aqui
function motivoDoGit(caminho) {
  if (!temGit()) return null
  const nome = basename(caminho), pasta = dirname(caminho)
  const git = (...args) => spawnSync('git', ['-C', pasta, ...args], {
    encoding: 'utf8', timeout: 30000, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' },
  })
  const dentro = git('rev-parse', '--git-dir')
  if (dentro.error?.code === 'ENOENT' || /not a git repository/i.test(dentro.stderr)) return null
  if (dentro.status !== 0) return `o git não respondeu se o ${nome} fica fora do backup (${(dentro.stderr || dentro.error?.code || '').trim().split('\n')[0]})`
  // copia separada (a opcao Worktree do app do Claude): o arquivo das chaves nao vai pra la, e o que nasce la some com ela sem
  // aviso, porque o git ignora ele. So a pasta do git de uma copia tem o commondir; a de um submodulo, nao
  if (existsSync(resolve(pasta, dentro.stdout.trim(), 'commondir'))) return 'esta conversa roda numa cópia separada do projeto, e a chave colada aqui some junto com ela. Abra uma conversa nova na pasta do projeto, com o Worktree desligado, e peça de novo'
  if (git('check-ignore', '-q', nome).status === 0) return null
  const motivo = git('ls-files', nome).stdout ? `o ${nome} já entrou no backup desta pasta, e a chave nova poderia ir junto` : `o .gitignore desta pasta não segura o ${nome}, e a chave colada nele poderia ir`
  return `${motivo} pro GitHub. O /checar conserta, no item das chaves; depois rode de novo`
}

// so acrescenta, com o final de linha que o arquivo ja usa: o que a pessoa tem la fica igual byte a byte
function abrir() {
  const caminho = resolve(arquivo)
  const parar = motivo => sair(2, `Nada foi gravado: ${motivo}.`)
  if (!existsSync(dirname(caminho))) parar(`a pasta ${dirname(caminho)} não existe`)
  // o > do PowerShell antigo grava em UTF-16: linha em UTF-8 no fim estragaria o arquivo inteiro
  if (texto?.includes(String.fromCharCode(0))) parar(`o ${arquivo} está numa codificação que o sistema não lê. Abra ele no Bloco de Notas, escolha "Salvar como" com a codificação UTF-8, salve no lugar do antigo e rode de novo`)
  const risco = motivoDoGit(caminho)
  if (risco) parar(risco)
  const antes = texto ?? ''
  const fim = /\r\n[^\n]*$/.test(antes) ? '\r\n' : '\n'
  const emenda = antes && !antes.endsWith('\n') ? fim : ''
  const nomes = [...new Set(a.nomes)]
  const novas = nomes.filter(n => !env.has(n)).map(n => `${n}=${fim}`).join('')
  try {
    if (novas) appendFileSync(caminho, emenda + novas)
  } catch (e) {
    parar(e.code === 'EBUSY' ? preso(arquivo) : `este computador não deixou escrever no ${arquivo} (${e.code}). Se ele estiver como somente leitura, desmarque e rode de novo`)
  }
  // o cursor cai na primeira linha vazia pedida: no topo do arquivo, quem cola na hora estraga a chave de outra conta
  const editor = abrirNoEditor(caminho, lugarDeColar(antes + emenda + novas, nomes.find(n => !tem(n)) ?? nomes[0]))
  const entreAspas = n => SO_ASPAS.test(achar(antes, n).resto)
  const estado = n => !env.has(n) ? 'linha nova, vazia, no fim do arquivo' : tem(n) ? 'já tem valor, e não mexi. Pra trocar, cole o novo no lugar do antigo' : `a linha já estava aí, vazia${entreAspas(n) ? ': cole entre as aspas' : ''}`
  saida.push(
    editor ? `Abri o ${arquivo} no ${editor}: ${caminho}` : `Não consegui abrir o ${arquivo} daqui. Abra você, neste caminho: ${caminho}`,
    ...nomes.map(n => `- ${n}: ${estado(n)}`),
    // fechar a aba: a esquecida guarda a versao velha, e salvar por cima dela depois apaga o token que um script renovou. Pelo
    // X da janela, o Bloco de Notas abre o arquivo de novo sozinho, e no VS Code a conversa fecha junto
    `Cole cada valor logo depois do sinal de igual${nomes.some(entreAspas) ? ' (entre as aspas, na linha que já tem)' : ''}, salve (Ctrl+S) e feche a aba (Ctrl+W); no Mac, Cmd+S e Cmd+W. Chave nunca vai no chat.`,
  )
  return editor ? 0 : 1
}

const a = lerArgs(process.argv.slice(2))
const FORA = 'arquivo fora da lista: use .env, app/codigo/.env.local, ../.env ou <pasta>/.env'
const arquivo = barras(a.arquivo)
const com = a.com === null ? null : barras(a.com)
if (!naLista(arquivo)) sair(2, FORA)
if (!['tem', 'nomes', 'bate', 'abrir'].includes(a.comando)) sair(2, 'comando: tem, nomes, bate ou abrir')
if (['tem', 'abrir'].includes(a.comando) && a.nomes.length === 0) sair(2, 'diga ao menos um NOME')
if (a.comando === 'bate' && (a.nomes.length !== 1 || !!a.em === (com !== null))) {
  sair(2, 'use bate NOME --em <arquivo>:<linha> ou bate NOME --com <outro .env>')
}
if (com !== null && (!naLista(com) || com === arquivo)) sair(2, `--com: ${FORA}, diferente do --arquivo`)
// sem repetir o que veio: quem escreve NOME=valor traz a chave junto
if (a.nomes.some(n => !NOME.test(n))) sair(2, 'nome invalido: passe so o nome da chave, como GEMINI_API_KEY, sem o = e sem o valor')

// --com: o outro .env vira a "linha de origem"; vazio ou ausente la nunca bate
const outro = com === null ? null : lerEnv(lerTexto(com) ?? '').get(a.nomes[0])
const origem = a.comando !== 'bate' ? null : com === null ? linhaDeOrigem(a.em) : outro
const texto = lerTexto(arquivo)
const saida = []
if (texto === null && a.comando !== 'abrir') saida.push(`sem ${arquivo}`)
const env = lerEnv(texto ?? '')
const tem = n => !!env.get(n)
let codigo = texto === null ? 1 : 0

if (a.comando === 'abrir') {
  codigo = abrir()
} else if (a.comando === 'nomes') {
  saida.push(...[...env.keys()].filter(n => tem(n) && PARECE_NOME.test(n)).sort(), ...linhasEstranhas(texto ?? ''))
} else if (a.comando === 'tem') {
  for (const n of a.nomes) {
    const sobrou = ASPAS_SOBRANDO.test(achar(texto ?? '', n).resto)
    saida.push(`${n}: ${!tem(n) ? 'falta' : sobrou ? 'tem, com aspas vazias coladas no valor. Se elas não são da chave, apague as duas e deixe só o resto' : 'tem'}`)
    if (!tem(n)) codigo = 1
  }
} else {
  const n = a.nomes[0]
  // variavel vazia ou ausente e falta antes de comparar: o vazio entrava em laco no indexOf (final do Codex)
  const igual = () => (com === null ? inteiroNa(origem, env.get(n)) : origem === env.get(n))
  const estado = !tem(n) ? 'falta' : igual() ? 'bate' : 'nao bate'
  saida.push(`${n}: ${estado}`)
  codigo = estado === 'bate' ? 0 : 1
}
console.log(saida.join('\n'))
process.exit(codigo)
