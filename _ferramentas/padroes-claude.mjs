// Padroes do Claude no computador (5.105, decisoes de 2026-12-24): Opus no nivel medio, conversa que
// resume perto de 600 mil, Remote Control e bypass ligados. Grava no ~/.claude/settings.json do usuario, porque o
// Claude Code ignora Remote Control e bypass vindos do settings do projeto
// (https://code.claude.com/docs/en/remote-control.md e .../permission-modes.md, conferido em 2026-12-24), e nas
// configuracoes do VS Code, que tem chave propria pro bypass. Quem chama e o historico-app.mjs.
// Remote Control e bypass voltam ligados a cada atualizacao, mesmo desligados pela pessoa. Modelo que nao e Opus,
// nivel e janela que a pessoa escolheu ficam. Os dois avisos no celular ligam quando faltam, e desligado fica.
// Nunca grava skipDangerousModePermissionPrompt: essa chave aceita o termo do Claude Code no lugar da pessoa.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

// o apelido acompanha o Opus mais novo; nivel e janela moram por modelo, pelo nome inteiro
export const MODELO = 'opus'
export const MODELO_NIVEL = 'claude-opus-5-6'
export const NIVEL = 'medium'
export const JANELA = 600000
export const VERSAO_MINIMA = '2.1.354'

const BYPASS = 'bypassPermissions'
const DO_VSCODE = { 'claudeCode.allowDangerouslySkipPermissions': true, 'claudeCode.initialPermissionMode': BYPASS }
const BOM = String.fromCharCode(0xFEFF)
const ehObjeto = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const opusFixo = v => v == null || v === '' || /^(?:opus(?:\[1m\])?|claude-opus-.+)$/.test(v)

// texto do arquivo sem BOM, ou '' quando ele nao existe
function lerTexto(caminho) {
  const t = existsSync(caminho) ? readFileSync(caminho, 'utf8') : ''
  return t.startsWith(BOM) ? t.slice(1) : t
}

// pedacos do JSONC com a posicao no texto, sem espaco nem comentario; null com comentario ou aspas abertos
function pedacos(texto) {
  const re = /\s+|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|("(?:[^"\\\r\n]|\\.)*")|([{}[\],:])|([^\s{}[\],:"/]+)/y
  const lista = []
  while (re.lastIndex < texto.length) {
    const ini = re.lastIndex
    const m = re.exec(texto)
    if (!m) return null
    if (m[1] || m[2] || m[3]) lista.push({ v: m[0], ini, fim: re.lastIndex })
  }
  return lista
}

// o JSON puro: sem comentario e sem a virgula que sobra antes de fechar
function lerPedacos(lista) {
  const puro = lista.filter((p, i) => !(p.v === ',' && ['}', ']'].includes(lista[i + 1]?.v)))
  try { return JSON.parse(puro.map(p => p.v).join(' ')) } catch { return null }
}

// Troca ou acrescenta chaves do primeiro nivel de um JSONC sem mexer no resto do texto. Chave repetida troca em
// todas. null quando o texto nao e um objeto que da pra ler, antes ou depois.
export function ajustarJsonc(texto, chaves) {
  const base = texto.trim() ? texto : '{}'
  const lista = pedacos(base)
  if (!lista || !ehObjeto(lerPedacos(lista))) return null
  const trocas = []
  const achadas = new Set()
  let nivel = 0
  for (let i = 0; i < lista.length; i++) {
    const { v } = lista[i]
    if (nivel === 1 && v.startsWith('"') && lista[i + 1]?.v === ':') {
      const chave = JSON.parse(v)
      let j = i + 2
      for (let dentro = 0; dentro > 0 || ![',', '}'].includes(lista[j].v); j++) {
        if ('{['.includes(lista[j].v)) dentro++
        else if (']}'.includes(lista[j].v)) dentro--
      }
      if (Object.hasOwn(chaves, chave)) {
        achadas.add(chave)
        trocas.push({ ini: lista[i + 2].ini, fim: lista[j - 1].fim, por: JSON.stringify(chaves[chave]) })
      }
      i = j - 1
      continue
    }
    if (v === '{') nivel++
    else if (v === '}') nivel--
  }
  const faltam = Object.keys(chaves).filter(c => !achadas.has(c))
  if (faltam.length) {
    const nl = base.includes('\r\n') ? '\r\n' : '\n'
    const vazio = lista[1].v === '}'
    const linhas = faltam.map(c => `${nl}  ${JSON.stringify(c)}: ${JSON.stringify(chaves[c])}`).join(',')
    trocas.push({ ini: lista[0].fim, fim: lista[0].fim, por: linhas + (vazio ? nl : ',') })
  }
  let novo = base
  for (const t of trocas.sort((a, b) => b.ini - a.ini)) novo = novo.slice(0, t.ini) + t.por + novo.slice(t.fim)
  const depois = lerPedacos(pedacos(novo) ?? [])
  return ehObjeto(depois) && Object.keys(chaves).every(c => depois[c] === chaves[c]) ? novo : null
}

function pastaDoVscode(home, plataforma) {
  if (plataforma === 'win32') return join(home, 'AppData', 'Roaming', 'Code', 'User')
  if (plataforma === 'darwin') return join(home, 'Library', 'Application Support', 'Code', 'User')
  return join(home, '.config', 'Code', 'User')
}

function ligarNoVscode(home, plataforma) {
  const pasta = pastaDoVscode(home, plataforma)
  if (!existsSync(pasta)) return 'ausente'
  const caminho = join(pasta, 'settings.json')
  try {
    const antes = lerTexto(caminho)
    const novo = ajustarJsonc(antes, DO_VSCODE)
    if (novo === null) return 'quebrado'
    if (novo === antes) return 'igual'
    writeFileSync(caminho, novo)
    return 'gravado'
  } catch {
    // o settings do Claude ja foi gravado: o aviso dele tem de sair mesmo assim
    return 'falhou'
  }
}

// Devolve { codigo, modelo, nivel, janela, remoto, avisos, bypass, vscode }: gravado, igual, mantido (escolha da pessoa ou
// proibido no computador), ausente, quebrado ou falhou (so o VS Code). codigo 2 quer dizer settings ilegivel e nada gravado.
export function ligarPadroes({ home = homedir(), plataforma = process.platform } = {}) {
  const caminho = join(home, '.claude', 'settings.json')
  const texto = lerTexto(caminho)
  let s = null
  try { s = texto.trim() ? JSON.parse(texto) : {} } catch { /* ilegivel */ }
  if (!ehObjeto(s) || [s.permissions, s.modelSettings, s.modelSettings?.[MODELO_NIVEL]].some(v => v != null && !ehObjeto(v)))
    return { codigo: 2, modelo: 'quebrado', nivel: 'quebrado', janela: 'quebrado', remoto: 'quebrado', avisos: 'quebrado', bypass: 'quebrado', vscode: 'quebrado' }

  const r = { codigo: 0 }
  // grava o valor quando pode trocar o que esta la, e diz o que aconteceu
  const por = (dono, chave, valor, podeTrocar) => {
    if (dono[chave] === valor) return 'igual'
    if (!podeTrocar(dono[chave])) return 'mantido'
    dono[chave] = valor
    return 'gravado'
  }
  r.modelo = por(s, 'model', MODELO, opusFixo)
  const doModelo = { ...s.modelSettings?.[MODELO_NIVEL] }
  r.nivel = por(doModelo, 'effortLevel', NIVEL, v => v == null)
  // a janela solta vale pra todo modelo, e a do modelo ganharia dela: numero escolhido ali tambem fica
  const livre = v => v == null || v === 'auto'
  r.janela = por(doModelo, 'autoCompactWindow', JANELA, v => livre(v) && livre(s.autoCompactWindow))
  s.modelSettings = { ...s.modelSettings, [MODELO_NIVEL]: doModelo }
  r.remoto = por(s, 'remoteControlAtStartup', true, () => true)
  // tarefa longa que terminou e Claude esperando a pessoa; so chegam com o Remote Control ligado
  const avisos = ['agentPushNotifEnabled', 'inputNeededNotifEnabled'].map(c => por(s, c, true, v => v == null))
  r.avisos = ['gravado', 'mantido', 'igual'].find(e => avisos.includes(e))
  const proibido = s.permissions?.disableBypassPermissionsMode === 'disable'
  if (proibido) r.bypass = 'mantido'
  else {
    s.permissions = { ...s.permissions }
    r.bypass = por(s.permissions, 'defaultMode', BYPASS, () => true)
  }
  if (Object.values(r).includes('gravado')) {
    mkdirSync(dirname(caminho), { recursive: true })
    writeFileSync(caminho, JSON.stringify(s, null, 2) + '\n')
  }
  r.vscode = proibido ? 'mantido' : ligarNoVscode(home, plataforma)
  return r
}

// versao do Claude Code que esta rodando a conversa (a do VS Code e do app mora fora do PATH), ou do terminal; ''
// quando nenhum responde em 5 segundos
export function versaoDoClaude(executar = spawnSync, env = process.env) {
  const r = executar(env.CLAUDE_CODE_EXECPATH || 'claude', ['--version'], { encoding: 'utf8', timeout: 5000, windowsHide: true })
  return r.status === 0 ? /^\d+\.\d+\.\d+/.exec(r.stdout ?? '')?.[0] ?? '' : ''
}

function maisVelha(versao, minima) {
  const [a, b] = [versao, minima].map(v => v.split('.').map(Number))
  const i = a.findIndex((n, k) => n !== b[k])
  return i >= 0 && a[i] < b[i]
}

// Linhas pro aluno, com acento porque a IA mostra como vieram. So o que ligou agora vira linha.
export function linhasDoAviso(r, { versao } = {}) {
  const l = []
  if (r.codigo === 2)
    l.push('Padrões do Claude: o arquivo de configurações do Claude neste computador tem uma parte com formato errado, e nada foi ligado.')
  if ([r.modelo, r.nivel, r.janela].includes('gravado'))
    l.push('Padrões do Claude gravados: modelo Opus, nível médio e conversa mais longa antes de resumir. O que você já tinha escolhido ficou como estava.')
  if (r.remoto === 'gravado')
    l.push('Remote Control ligado: a partir da próxima conversa, o chat que você abre no computador aparece também no app do Claude, no celular. Você acompanha o trabalho, responde e manda foto de onde estiver. Pra usar: instale o app do Claude no celular, entre com a mesma conta, abra o menu e toque na conversa, em conversas recentes. O computador precisa ficar ligado, com o programa aberto. Enquanto está conectada, a conversa fica guardada nos servidores da Anthropic. Pra desligar, me peça "desliga o Remote Control".')
  if (r.avisos === 'gravado')
    l.push('Avisos no celular ligados: o app do Claude te avisa quando uma tarefa longa termina ou quando o Claude precisa de você. Libere a notificação do app do Claude no celular e, no Android, tire ele da economia de bateria. Enquanto você está usando o chat no computador, o aviso não vai pro celular.')
  if (r.bypass === 'gravado' || r.vscode === 'gravado')
    l.push('Bypass ligado: a partir da próxima conversa, o Claude trabalha sem parar pra pedir permissão, em qualquer pasta deste computador. Pra voltar a ser perguntado, me peça "desliga o bypass". No app do Claude, essa parte é sua: em Settings, Code (ou Claude Code), ligue "Allow bypass permissions mode" e escolha Bypass permissions no seletor de modo da conversa.')
  if (r.vscode === 'falhou')
    l.push('Bypass no VS Code: não deu pra gravar nas configurações do VS Code. Feche o VS Code e rode a atualização de novo, ou ligue na mão pelo guia de instalação, seção 5.')
  if (r.codigo === 0 && r.vscode === 'quebrado')
    l.push('Bypass no VS Code: o arquivo de configurações do VS Code tem um erro de escrita, e nada foi gravado nele.')
  if (/^\d+\.\d+\.\d+$/.test(versao ?? '') && maisVelha(versao, VERSAO_MINIMA))
    l.push(`Seu Claude Code está na versão ${versao} e o Opus 5.6 pede a ${VERSAO_MINIMA} ou mais nova. Me peça "atualiza o Claude Code".`)
  return l
}
