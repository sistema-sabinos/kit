// O Chrome dedicado do projeto: um Chrome separado, com perfil proprio em dados/chrome-perfil/,
// aberto com porta de depuracao propria deste projeto. Site que bloqueia navegador sem sessao (o
// Mercado Livre) roda nesse Chrome, onde a pessoa logou uma vez.
// Cada projeto tem a sua porta (hash do caminho, numa faixa alta) e grava no perfil uma sentinela
// com a porta e o guid do Chrome que abriu. Antes de usar a porta, a lib confere que quem responde
// nela e o Chrome deste perfil: o guid muda a cada abertura, entao outro Chrome na mesma porta, ou
// um Chrome velho com o mesmo numero, nao passa.
// O caminho do binario no Windows sai das variaveis de ambiente, nunca de letra de unidade
// escrita aqui (o kit precisa rodar no Windows e no Mac).
// Os pacotes (mercado-livre, midia-social) tem uma casca chrome.mjs que reexporta esta lib e poe o
// Playwright do proprio pacote; esta lib nao importa pacote nenhum.
// 5.96 (D1): a leitura de pagina publica de concorrente roda noutro Chrome, o de leitura, com perfil
// proprio em dados/chrome-leitura/, sem login nenhum e porta propria; o Chrome dedicado logado fica pro
// que e da propria conta (o simulador de custos). Login automatico nao existe no kit (D7).
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, renameSync, rmSync, realpathSync, linkSync } from 'node:fs'
import { join, resolve, dirname, basename, relative, isAbsolute, sep, win32, posix } from 'node:path'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { createHash, randomUUID } from 'node:crypto'
import { RAIZ } from './raiz.mjs'
import { programa, fraseSair } from './programa.mjs'

// Abaixo das portas efemeras do Windows, do Mac e do Linux (32768 em diante) e longe das portas
// comuns de depuracao; a faixa estava sem registro na IANA em 2026-10-23.
export const FAIXA = { inicio: 29200, tamanho: 700 }
export const SENTINELA = '.sabinos-porta.json'
// quantas portas seguintes a lib tenta quando a do projeto esta com outro programa
const TENTATIVAS = 10

// A lib nunca faz login sozinha: avisa e para. No Chrome dedicado (logado) quem entra na conta e a
// pessoa; no Chrome de leitura (sem login) muro ou captcha e barrado, e a saida e o modo assistido
// (5.96, D5), nunca entrar numa conta.
export const AVISO = {
  'sessao-caida': 'a pagina pediu login: a sessao do Chrome dedicado caiu. Entre de novo na conta e rode outra vez',
  captcha: 'o Mercado Livre pediu verificacao (captcha): resolva na janela do Chrome dedicado e rode de novo',
  barrado: 'o Mercado Livre barrou o Chrome de leitura (muro de verificacao ou captcha). Nao insista agora: use o modo assistido. Abra as paginas no seu Chrome de sempre, salve cada uma com Ctrl+S na pasta dados/ml-salvo e rode o mesmo comando com --de-salvos dados/ml-salvo',
  logado: 'o Chrome de leitura nao mostrou a marca de visitante do Mercado Livre (o link Entre ou Crie a sua conta no topo): ou alguem entrou numa conta nele, ou o site mudou o topo. A leitura de concorrente so roda sem login: saia da conta nessa janela do Chrome de leitura e rode de novo; se ja estava sem conta, use o modo assistido (Ctrl+S na pasta dados/ml-salvo e --de-salvos dados/ml-salvo)',
}

export function perfilDedicado(raiz = RAIZ) {
  return join(raiz, 'dados', 'chrome-perfil')
}

// 5.96 (D1): o perfil do Chrome de leitura, sem login, so pra pagina publica de concorrente
export function perfilLeitura(raiz = RAIZ) {
  return join(raiz, 'dados', 'chrome-leitura')
}

const ehLeitura = perfil => basename(resolve(perfil)).toLowerCase() === 'chrome-leitura'
const nomeDoChrome = perfil => (ehLeitura(perfil) ? 'Chrome de leitura' : 'Chrome dedicado')
// a base da leitura fica meia faixa adiante da do logado: com os +10 do pulo de cada uma, nunca se cruzam
const DESLOCAMENTO_LEITURA = FAIXA.tamanho / 2

// No Windows caixa e barra nao mudam o caminho.
function chave(caminho, plataforma = process.platform) {
  const normal = resolve(caminho).split(String.fromCharCode(92)).join('/')
  return plataforma === 'win32' ? normal.toLowerCase() : normal
}

// A sentinela leva o caminho do perfil que a gravou: a pasta de um projeto copiada com o Chrome
// dele aberto leva a sentinela junto, e a copia nao pode passar pelo Chrome do original.
function lerSentinela(perfil) {
  try {
    const s = JSON.parse(readFileSync(join(perfil, SENTINELA), 'utf8'))
    if (Number.isInteger(s?.porta) && s.porta >= 1024 && s.porta <= 65535 && typeof s.guid === 'string' &&
      typeof s.perfil === 'string' && chave(s.perfil) === chave(perfil)) return { porta: s.porta, guid: s.guid, semJanela: s.semJanela === true, saida: s.saida === true }
  } catch {}
  return null
}

function gravarSentinela(perfil, dados) {
  writeFileSync(join(perfil, SENTINELA), JSON.stringify({ ...dados, perfil: resolve(perfil) }) + '\n')
}

// A porta que a sentinela do perfil gravou vence; sem ela, o hash do caminho da raiz (o perfil de
// leitura, deslocado meia faixa).
export function portaDoProjeto(raiz = RAIZ, { plataforma = process.platform, perfil = perfilDedicado(raiz) } = {}) {
  const s = lerSentinela(perfil)
  if (s) return s.porta
  const h = createHash('sha256').update(chave(raiz, plataforma)).digest().readUInt32BE(0) % FAIXA.tamanho
  return FAIXA.inicio + (ehLeitura(perfil) ? (h + DESLOCAMENTO_LEITURA) % FAIXA.tamanho : h)
}

export function candidatosDeChrome(env = process.env, plataforma = process.platform) {
  if (plataforma === 'win32') {
    const fim = ['Google', 'Chrome', 'Application', 'chrome.exe']
    return [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean).map(b => win32.join(b, ...fim))
  }
  if (plataforma === 'darwin') {
    const app = ['Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome']
    return ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', posix.join(env.HOME || '', 'Applications', ...app)]
  }
  return ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser']
}

export function acharChrome({ env = process.env, plataforma = process.platform, existe = existsSync } = {}) {
  return candidatosDeChrome(env, plataforma).find(c => existe(c)) || null
}

// Os tres --disable-* sao os que o Playwright passa ao Chrome que ele mesmo abre: sem eles o Chrome
// congela a pagina em segundo plano (prova C1c da 5.32, volta 3). Janela minimizada trava o clique
// mesmo com eles (volta 2): o Windows nao desenha janela minimizada.
export function argumentosDoChrome(perfil, porta, { headless = false } = {}) {
  const a = [`--remote-debugging-port=${porta}`, `--user-data-dir=${perfil}`, '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding']
  if (headless) a.push('--headless=new')
  return a
}

// Onde o navegador da IA grava o que baixa; igual ao SAIDA_NAVEGADOR do hook barrar-mcp.mjs (um
// teste confere), que esta lib nao importa.
export const SAIDA = 'dados/navegador-saida'

// caminho real do pedaco que ja existe, mais o resto que ainda vai nascer (o real do hook)
function caminhoReal(p) {
  const resto = []
  for (let atual = p; ; atual = dirname(atual)) {
    try { return join(realpathSync.native(atual), ...resto) } catch {}
    if (dirname(atual) === atual) return p
    resto.unshift(basename(atual))
  }
}

function dentroDe(base, alvo) {
  const r = relative(base, alvo).split(sep).join('/').toLowerCase()
  return r !== '' && r !== '..' && !r.startsWith('../') && !isAbsolute(r)
}

// O caminho real da SAIDA quando ela fica dentro do projeto; null quando dados/ ou a propria SAIDA e
// juncao ou link pra fora. A regra e a do dentroDaSaida do hook barrar-mcp.mjs (um teste confere).
export function saidaNoProjeto(raiz = RAIZ) {
  const saida = caminhoReal(resolve(raiz, SAIDA))
  return dentroDe(caminhoReal(resolve(raiz)), saida) ? saida : null
}

// Aponta a pasta de download do perfil pra SAIDA do projeto, mexendo so nessa chave e na do
// "perguntar onde salvar" do Default/Preferences. So com o Chrome fechado: aberto, ele reescreve o arquivo ao fechar. Arquivo
// ilegivel fica como esta (o perfil guarda o login), e a SAIDA que sai do projeto nao se aponta. true
// quando a pasta ficou gravada.
export function apontarDownload(perfil, raiz, { log = console.log } = {}) {
  const saida = join(raiz, SAIDA)
  if (!saidaNoProjeto(raiz)) {
    log(`a pasta ${SAIDA} leva pra fora do projeto (atalho ou juncao); o arquivo que o Chrome baixar pode cair na pasta Downloads. Troque o atalho por uma pasta comum e abra o Chrome de novo`)
    return false
  }
  const pasta = join(perfil, 'Default')
  const arquivo = join(pasta, 'Preferences')
  let dados = {}
  if (existsSync(arquivo)) {
    try { dados = JSON.parse(readFileSync(arquivo, 'utf8')) } catch { dados = null }
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
      log(`nao consegui ler ${arquivo}; o arquivo que o Chrome baixar pode cair na pasta Downloads, fora do projeto`)
      return false
    }
  }
  const download = dados.download && typeof dados.download === 'object' ? dados.download : {}
  // com o "perguntar onde salvar" ligado o Chrome abre o Salvar como e o robo fica esperando a pessoa
  dados.download = { ...download, default_directory: resolve(saida), prompt_for_download: false }
  mkdirSync(pasta, { recursive: true })
  mkdirSync(saida, { recursive: true })
  const tmp = arquivo + '.sabinos-tmp'
  writeFileSync(tmp, JSON.stringify(dados))
  renameSync(tmp, arquivo)
  return true
}

// O guid e o fim do webSocketDebuggerUrl do /json/version; null quando a porta nao responde
// como Chrome.
export async function guidDaPorta(porta, { fetchFn = fetch, timeoutMs = 1500 } = {}) {
  try {
    const r = await fetchFn(`http://127.0.0.1:${porta}/json/version`, { signal: AbortSignal.timeout(timeoutMs) })
    if (!r || !r.ok) return null
    const ws = (await r.json())?.webSocketDebuggerUrl
    if (typeof ws !== 'string') return null
    return ws.split('/').pop() || null
  } catch {
    return null
  }
}

export function portaLivre(porta) {
  return new Promise(ok => {
    const s = createServer()
    s.once('error', () => ok(false))
    s.listen(porta, '127.0.0.1', () => s.close(() => ok(true)))
  })
}

export async function esperarPorta({ porta, fetchFn, esperarMs = 45_000, passoMs = 1000, dormir = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  const fim = Date.now() + esperarMs
  do {
    const guid = await guidDaPorta(porta, { fetchFn })
    if (guid) return guid
    await dormir(passoMs)
  } while (Date.now() < fim)
  return null
}

// O numero do processo principal do Chrome que responde por esse guid na porta, pelo
// SystemInfo.getProcessInfo do CDP (o getBrowserCommandLine, que diria a pasta do perfil, so
// responde com --enable-automation, que o site enxerga). null quando nao deu pra perguntar.
export function pidDoChrome(porta, guid, { timeoutMs = 3000 } = {}) {
  return new Promise(ok => {
    let ws
    const prazo = setTimeout(() => acabar(null), timeoutMs)
    function acabar(v) {
      clearTimeout(prazo)
      try { ws?.close() } catch {}
      ok(v)
    }
    try {
      ws = new WebSocket(`ws://127.0.0.1:${porta}/devtools/browser/${guid}`)
    } catch {
      return acabar(null)
    }
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'SystemInfo.getProcessInfo' }))
    ws.onmessage = ev => {
      try {
        const m = JSON.parse(ev.data)
        if (m.id === 1) acabar(m.result?.processInfo?.find(p => p.type === 'browser')?.id ?? null)
      } catch { acabar(null) }
    }
    ws.onerror = () => acabar(null)
  })
}

// Um comando do CDP no Chrome desse guid; devolve o result, ou null quando nao deu pra perguntar.
export function comandoCdp(porta, guid, method, params = {}, { timeoutMs = 3000 } = {}) {
  return new Promise(ok => {
    let ws
    const prazo = setTimeout(() => acabar(null), timeoutMs)
    function acabar(v) {
      clearTimeout(prazo)
      try { ws?.close() } catch {}
      ok(v)
    }
    try {
      ws = new WebSocket(`ws://127.0.0.1:${porta}/devtools/browser/${guid}`)
    } catch {
      return acabar(null)
    }
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method, params }))
    ws.onmessage = ev => {
      try {
        const m = JSON.parse(ev.data)
        if (m.id === 1) acabar(m.result ?? null)
      } catch { acabar(null) }
    }
    ws.onerror = () => acabar(null)
  })
}

// Janela minimizada trava o clique do robo (C1c, volta 2): cada janela de aba minimizada volta pra
// normal. Quantas voltaram.
export async function desminimizar(porta, guid, { cdp = comandoCdp } = {}) {
  const alvos = (await cdp(porta, guid, 'Target.getTargets'))?.targetInfos || []
  const vistas = new Set()
  let voltaram = 0
  for (const a of alvos.filter(x => x.type === 'page')) {
    const j = await cdp(porta, guid, 'Browser.getWindowForTarget', { targetId: a.targetId })
    if (!j || vistas.has(j.windowId)) continue
    vistas.add(j.windowId)
    if (j.bounds?.windowState !== 'minimized') continue
    if (!(await cdp(porta, guid, 'Browser.setWindowBounds', { windowId: j.windowId, bounds: { windowState: 'normal' } }))) {
      throw new Error('a janela do Chrome deste projeto esta minimizada e nao voltou pro tamanho normal: minimizada, o clique do robo trava. Restaure a janela e rode de novo.')
    }
    voltaram += 1
  }
  return voltaram
}

// conferido: o Chrome na porta e o deste perfil. outro-na-porta: responde um Chrome com outro
// guid. sem-sentinela: a porta responde, mas o perfil nao diz de quem ela e. porta-fechada:
// ninguem responde.
export async function conferirPerfil({ porta, perfil, fetchFn, timeoutMs } = {}) {
  const guid = await guidDaPorta(porta, { fetchFn, timeoutMs })
  if (!guid) return { estado: 'porta-fechada', guid: null }
  const s = lerSentinela(perfil)
  if (!s) return { estado: 'sem-sentinela', guid }
  return { estado: s.porta === porta && s.guid === guid ? 'conferido' : 'outro-na-porta', guid }
}

// O texto de religar mora so aqui: o log do pulo de porta do abrirChrome usa ele. O sair de vez
// sai do fraseSair, com o programa desta sessao (5.56); RELIGAR fica pras cascas que reexportam.
export const religar = (prog = programa()) => `ligue o \`navegador\` de novo com a porta nova (\`node .claude/skills/conectar/scripts/ligar-mcp.mjs ligar navegador\`, o passo 3 do Degrau 5) e, antes de usar, ${fraseSair(prog, 'saia')} O \`navegador\` que já está rodando só pega a porta nova numa sessão nova`
export const RELIGAR = religar()

// soExistente: so usa perfil que ja existe e nunca pula de porta.
// headless: tarefa sem a pessoa na frente; o login feito com janela vale sem janela (C1c, volta 4).
// O Chrome conferido se reaproveita como esta: semJanela diz se ele abriu sem janela, e
// semPastaDeSaida, se abriu antes da pasta de download apontar pro projeto (lib de antes da 5.29; o
// de leitura nao baixa nada e nunca aponta).
export async function abrirChrome({ raiz = RAIZ, perfil = perfilDedicado(raiz), porta = portaDoProjeto(raiz, { perfil }), soExistente = false, headless = false, env = process.env, plataforma = process.platform, existe = existsSync, spawnFn = spawn, fetchFn, livre = portaLivre, perguntarPid = pidDoChrome, cdp = comandoCdp, esperarMs = 45_000, dormir, log = console.log } = {}) {
  const nome = nomeDoChrome(perfil)
  // o de leitura nunca entra em conta (D5): o recado dele so manda abrir uma vez
  if (soExistente && !existe(perfil)) throw Object.assign(new Error(ehLeitura(perfil)
    ? `o perfil do ${nome} nao existe (${perfil}) e aqui ele nao se cria. Abra o ${nome} uma vez com node .claude/skills/conectar/scripts/abrir-chrome.mjs --leitura, sem entrar em conta nenhuma: ele so le pagina publica.`
    : `o perfil do ${nome} nao existe (${perfil}). Perfil novo nao se cria aqui: o Mercado Livre manda perfil novo pra verificacao de conta. Abra o ${nome} do projeto e entre na conta uma vez.`), { estado: 'sem-perfil' })
  const atual = await conferirPerfil({ porta, perfil, fetchFn })
  if (atual.estado === 'conferido') {
    const s = lerSentinela(perfil)
    if (headless && !s.semJanela && (await desminimizar(porta, atual.guid, { cdp })) > 0) log(`a janela do ${nome} estava minimizada e voltou pro tamanho normal: minimizada, o clique do robo trava`)
    return { jaEstavaAberto: true, perfilConferido: true, porta, pid: null, semJanela: s.semJanela, semPastaDeSaida: !s.saida && !ehLeitura(perfil) }
  }
  if (soExistente && atual.estado !== 'porta-fechada') return { jaEstavaAberto: true, perfilConferido: false, porta, pid: null }

  let escolhida = null
  if (atual.estado === 'porta-fechada' && (await livre(porta))) escolhida = porta
  else if (!soExistente) {
    for (let p = porta + 1; p <= porta + TENTATIVAS && escolhida === null; p++) if (await livre(p)) escolhida = p
  }
  if (escolhida === null) {
    throw new Error(soExistente
      ? `a porta ${porta} do ${nome} esta com outro programa. Feche o programa que usa essa porta e rode de novo.`
      : `nenhuma porta livre de ${porta} a ${porta + TENTATIVAS} pro ${nome}. Feche os Chrome dedicados e de leitura de outros projetos e rode de novo.`)
  }

  const chrome = acharChrome({ env, plataforma, existe })
  if (!chrome) throw new Error('nao achei o Google Chrome instalado. Instale em google.com/chrome e rode de novo.')
  if (!soExistente) {
    mkdirSync(perfil, { recursive: true })
    // o perfil guarda a sessao logada: mesmo em projeto antigo, sem a linha no .gitignore da raiz,
    // ele nunca entra no backup
    const ignora = join(perfil, '.gitignore')
    if (!existsSync(ignora)) writeFileSync(ignora, '*\n')
  }
  // so o perfil dedicado do projeto: perfil de fora (a sonda da bancada abre o do Raio-X) nao se mexe
  const saida = chave(perfil, plataforma) === chave(perfilDedicado(raiz), plataforma) && apontarDownload(perfil, raiz, { log })
  const filho = spawnFn(chrome, argumentosDoChrome(perfil, escolhida, { headless }), { detached: true, stdio: 'ignore' })
  if (filho && typeof filho.unref === 'function') filho.unref()
  log(`abrindo o ${nome} na porta ${escolhida} (perfil em ${perfil})`)
  const guid = await esperarPorta({ porta: escolhida, fetchFn, esperarMs, dormir })
  if (!guid) throw new Error(`o Chrome abriu, mas a porta ${escolhida} nao respondeu em ${Math.ceil(esperarMs / 1000)} segundos. Feche todas as janelas do ${nome} e tente de novo.`)
  // dois projetos abrindo ao mesmo tempo podem pegar a mesma porta livre: so grava a sentinela
  // quando quem responde na porta e o processo aberto aqui
  const pid = (filho && filho.pid) || null
  const dono = await perguntarPid(escolhida, guid)
  if (!pid || dono !== pid) throw new Error(`outro Chrome pegou a porta ${escolhida} enquanto o deste projeto abria. Feche o ${nome} deste projeto e rode de novo.`)
  gravarSentinela(perfil, { porta: escolhida, guid, semJanela: headless, saida })
  // o navegador da IA (MCP) liga so no Chrome dedicado: o pulo do de leitura nao pede religar
  if (escolhida !== porta) log(`a porta ${porta} estava com outro programa, entao o ${nome} deste projeto passou pra porta ${escolhida}.${ehLeitura(perfil) ? '' : ` Se o navegador da IA estava ligado na porta antiga, ${RELIGAR}.`}`)
  return { jaEstavaAberto: false, perfilConferido: true, porta: escolhida, pid }
}

// Fecha o Chrome deste projeto pelo CDP, so quando quem responde na porta e ele (conferido); com
// outro estado nao fecha nada e devolve o estado. Script de rotina que abriu o Chrome fecha no fim:
// ele nasce solto (detached) e sobreviveria ao script. A porta cai antes do processo, que ainda
// grava o Preferences por uns 400 ms (P1 da 5.33): so volta com o processo morto, senao quem abre
// logo em seguida perde a pasta de download.
export const FOLGA_SEM_PID_MS = 2000

export function processoVivo(pid) {
  try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' }
}

export async function fecharChrome({ raiz = RAIZ, perfil = perfilDedicado(raiz), porta = portaDoProjeto(raiz, { perfil }), fetchFn, cdp = comandoCdp, perguntarPid = pidDoChrome, vivo = processoVivo, esperarMs = 15_000, passoMs = 250, dormir = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  const atual = await conferirPerfil({ porta, perfil, fetchFn })
  if (atual.estado !== 'conferido') return { fechado: false, estado: atual.estado, porta }
  const pid = await perguntarPid(porta, atual.guid)
  await cdp(porta, atual.guid, 'Browser.close')
  const fim = Date.now() + esperarMs
  do {
    if (!(await guidDaPorta(porta, { fetchFn })) && !(pid && vivo(pid))) {
      // sem o numero do processo nao da pra ver ele morrer: folga de uns 5 vezes os 432 ms medidos
      if (!pid) await dormir(FOLGA_SEM_PID_MS)
      return { fechado: true, estado: 'conferido', porta }
    }
    await dormir(passoMs)
  } while (Date.now() < fim)
  throw new Error(`pedi pro ${nomeDoChrome(perfil)} fechar, mas a porta ${porta} seguiu aberta. Feche as janelas dele e rode de novo.`)
}

// As opcoes do abrir-chrome.mjs a partir do argv (sem o node e o script). --leitura (5.96) troca o
// Chrome dedicado pelo de leitura, com janela, sem janela ou pra fechar.
export function opcoesDeAbrir(argv) {
  const conhecidas = ['--sem-janela', '--fechar', '--leitura']
  const outra = argv.find(a => !conhecidas.includes(a))
  if (outra) throw new Error(`opcao desconhecida: ${outra}. Use --sem-janela (tarefa sem voce na frente), --fechar ou --leitura (o Chrome de leitura, sem login).`)
  if (argv.includes('--sem-janela') && argv.includes('--fechar')) throw new Error('use --sem-janela ou --fechar, um de cada vez.')
  return { headless: argv.includes('--sem-janela'), fechar: argv.includes('--fechar'), leitura: argv.includes('--leitura') }
}

// O --fechar mora so no abrir-chrome do nucleo; o do ML e o do MS nao aceitam argumento, e o Chrome
// e o mesmo (mesmo perfil e porta, pela mesma lib).
export const FECHAR_CHROME = 'node .claude/skills/conectar/scripts/abrir-chrome.mjs --fechar'

// As linhas de aviso dos tres abrir-chrome.mjs a partir do retorno do abrirChrome e do headless
// pedido. Chrome recem-aberto nao avisa nada. leitura: o recado fecha o Chrome de leitura (5.96).
export function avisosDeAbrir(r, headless = false, leitura = false) {
  if (!r || !r.jaEstavaAberto) return []
  const linhas = []
  const fechar = leitura ? `${FECHAR_CHROME} --leitura` : FECHAR_CHROME
  // D24: com a pessoa pedindo janela, nada se fecha sozinho
  if (r.semJanela && !headless) linhas.push(`Ele esta sem janela porque um robo abriu. Se o robo estiver no meio de uma tarefa, espere ele terminar; depois rode ${fechar} e abra de novo sem o --fechar.`)
  if (r.perfilConferido && r.semPastaDeSaida) linhas.push(`Esse Chrome abriu antes da pasta de download apontar pro projeto: o que ele baixar cai fora do projeto. Rode ${fechar} e abra de novo.`)
  return linhas
}

// carregar traz o Playwright (a casca do pacote resolve do node_modules dela); skill so muda o texto
// das mensagens. Sempre com noDefaults (5.36): sem ele o Playwright segura o download do Chrome
// inteiro numa pasta temporaria que apaga ao desconectar (P1 da 5.33), e qualquer script ligado no
// mesmo Chrome tira o arquivo do baixarNaSaida. O noDefaults tambem desliga a emulacao de foco do
// Playwright, e a pagina que fica atras da aba de outra conexao vira hidden e o clique trava (P0 da
// 5.36): por isso o conectar liga a emulacao de foco pela propria pagina, em cada pagina do contexto
// padrao, as que ja existem e as que nascem depois, com a sessao aberta enquanto o script esta ligado.
// O Chrome de leitura (5.96) se abre pelo abrir-chrome do nucleo com --leitura, de qualquer skill.
export async function conectar({ perfil = perfilDedicado(RAIZ), porta = portaDoProjeto(RAIZ, { perfil }), carregar, skill, fetchFn } = {}) {
  let pw
  try {
    pw = await carregar()
  } catch {
    throw new Error(skill
      ? `o Playwright nao esta instalado nesta skill. Rode na raiz do projeto: npm install --prefix .claude/skills/${skill}`
      : 'o Playwright nao esta instalado.')
  }
  const leitura = ehLeitura(perfil)
  const abrir = leitura ? 'node .claude/skills/conectar/scripts/abrir-chrome.mjs --leitura' : skill ? `node .claude/skills/${skill}/scripts/abrir-chrome.mjs` : null
  const c = await conferirPerfil({ porta, perfil, fetchFn })
  if (c.estado === 'porta-fechada') {
    throw Object.assign(new Error(abrir
      ? `o ${nomeDoChrome(perfil)} nao esta aberto. Rode: ${abrir}`
      : `o ${nomeDoChrome(perfil)} nao esta aberto (porta ${porta}).`), { estado: c.estado })
  }
  if (c.estado !== 'conferido') throw Object.assign(new Error(`na porta ${porta} responde um Chrome que nao e o ${leitura ? 'de leitura ' : ''}deste projeto. Feche esse Chrome e abra o deste projeto${abrir ? `: ${abrir}` : ''}`), { estado: c.estado })
  const url = `http://127.0.0.1:${porta}`
  const browser = await pw.chromium.connectOverCDP(url, { noDefaults: true })
  const ctx = browser.contexts()[0]
  if (leitura) LEITURA.set(ctx, false)
  const focar = pagina => ligarFoco(ctx, pagina)
  // pagina que fecha antes da sessao abrir nao derruba o script
  ctx.on('page', pagina => { focar(pagina).catch(() => {}) })
  for (const pagina of ctx.pages()) await focar(pagina).catch(e => { if (!pagina.isClosed()) throw e })
  return browser
}

// 5.96 (D1, D5): o contexto de cada conexao no Chrome de leitura, com true depois que uma pagina dele
// mostrou a marca de visitante. O sessaoDaPagina le daqui se a pagina e de leitura, sem o leitor passar
// opcao nenhuma.
const LEITURA = new WeakMap()

// Abre o Chrome de leitura se estiver fechado (sem login, nada a esperar da pessoa) e liga nele. O resto
// das opcoes vai pro abrirChrome.
export async function conectarLeitura({ raiz = RAIZ, carregar, skill, fetchFn, ...abrir } = {}) {
  const perfil = perfilLeitura(raiz)
  const r = await abrirChrome({ ...abrir, raiz, perfil, fetchFn })
  return conectar({ perfil, porta: r.porta, carregar, skill, fetchFn })
}

// 5.96 (D4): ritmo de gente no Chrome de leitura. Toda pagina que um leitor abre ali passa por aqui e
// espera de 2 a 4 s antes de ir; pagina de outro Chrome nao passa.
export const PAUSA_LEITURA = { minMs: 2000, maxMs: 4000 }
export async function irNaLeitura(page, url, { dormir = ms => new Promise(r => setTimeout(r, ms)), sortear = Math.random, ...opcoes } = {}) {
  if (!LEITURA.has(contextoDa(page))) throw new Error('o irNaLeitura so abre pagina do Chrome de leitura (ligado pelo conectarLeitura)')
  await dormir(PAUSA_LEITURA.minMs + Math.floor(sortear() * (PAUSA_LEITURA.maxMs - PAUSA_LEITURA.minMs + 1)))
  return page.goto(url, opcoes)
}

function contextoDa(page) {
  try { return typeof page?.context === 'function' ? page.context() : null } catch { return null }
}

// Liga a emulacao de foco numa sessao CDP da pagina e devolve a sessao, que fica aberta: e ela que
// segura a emulacao.
async function ligarFoco(ctx, pagina) {
  const s = await ctx.newCDPSession(pagina)
  await s.send('Emulation.setFocusEmulationEnabled', { enabled: true })
  return s
}

// Script de rotina que baixa (P0 da 5.35): liga pelo conectar() e o Chrome grava
// sozinho na SAIDA que o apontarDownload apontou, com a higiene de nome e a numeracao dele (o evento
// download do Playwright nao dispara assim). Um baixador por vez no projeto (trava no perfil, a de
// processo morto sai). Desde a 5.36 (P0) o ajudante recebe a pagina da acao e le os eventos de download
// do Chrome numa sessao do navegador: so vale o download que comecou depois de a acao disparar, no
// quadro principal da pagina ou num iframe dela, e o arquivo e o filePath do completed dele. O
// download atrasado de uma chamada que estourou o prazo vem com o quadro da pagina dela e nao conta; a
// mesma pagina reaproveitada nao se distingue, entao a chamada que sai sem o fim do download dela grava o
// quadro na MARCA_VENCIDO, e pagina marcada para antes da acao, pra sempre. Conexao de fora da lib que liga no padrao do Playwright leva o download pra pasta
// temporaria dela (P0 da 5.35): ai o prazo estoura com o erro que diz isso.
export const TRAVA_DOWNLOAD = '.sabinos-baixando'
// fora do export: as cascas reexportam a lista da lib inteira
const MARCA_VENCIDO = '.sabinos-baixando-vencido'
// download pela metade: o Chrome grava primeiro um <guid>.tmp, depois o .crdownload, e so no fim troca
// pro nome do arquivo (o ponta a ponta da 5.35 pegou o .tmp, que a P0 nao viu)
const EM_ANDAMENTO = /\.crdownload$|^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.tmp$/i

export async function baixarNaSaida(acao, { pagina, raiz = RAIZ, perfil = perfilDedicado(raiz), prazoMs = 120_000, passoMs = 250, vivo = processoVivo, dormir = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  if (typeof pagina?.context !== 'function') throw new Error('o baixarNaSaida precisa da pagina do Playwright em que a acao clica: baixarNaSaida(acao, { pagina }).')
  const saida = saidaNoProjeto(raiz)
  if (!saida) throw new Error(`a pasta ${SAIDA} leva pra fora do projeto (atalho ou juncao): o robo nao baixa ali. Troque o atalho por uma pasta comum e abra o Chrome de novo.`)
  const fim = Date.now() + prazoMs
  const trava = join(perfil, TRAVA_DOWNLOAD)
  // trava com dono (5.36): so quem criou apaga, e a de processo morto se rouba por rename, que so um
  // processo ganha (dois rmSync + wx juntos deixavam os dois baixarem, final do Codex da 5.35)
  const dono = randomUUID()
  const minha = JSON.stringify({ pid: process.pid, dono })
  for (;;) {
    try {
      writeFileSync(trava, minha, { flag: 'wx' })
      break
    } catch (e) {
      if (e.code === 'ENOENT') throw new Error(`o perfil do Chrome dedicado nao existe (${perfil}). Abra o Chrome dedicado do projeto e rode de novo.`)
      if (e.code !== 'EEXIST') throw e
      let lida = null
      try { lida = readFileSync(trava, 'utf8') } catch {}
      const pid = pidDaTrava(lida)
      const roubada = `${trava}.velha-${dono}`
      let roubou = false
      // ENOENT: outro roubou antes, e a volta tenta o wx; outro erro (arquivo preso no Windows) espera
      if (pid && !(await vivo(pid))) try { renameSync(trava, roubada); roubou = true } catch (e) { if (e.code === 'ENOENT') continue }
      if (roubou) {
        let conteudo = null
        try { conteudo = readFileSync(roubada, 'utf8') } catch {}
        // outro trocou a do morto por uma viva entre a leitura e o rename: ela volta pro lugar; se um
        // terceiro ja criou outra no meio, a roubada sai e esta chamada segue esperando
        if (conteudo !== lida) try { linkSync(roubada, trava) } catch {}
        try { rmSync(roubada, { force: true }) } catch {}
        continue
      }
      if (Date.now() >= fim) throw new Error('outro robo do projeto esta baixando um arquivo e nao terminou a tempo: espere ele acabar e rode de novo.')
      await dormir(passoMs)
    }
  }
  // eventos da sessao do navegador: o comeco de cada download depois da acao (desta pagina ou de outra) e o
  // fim (completed ou canceled) de cada guid
  let sessao = null
  let quadro = null
  let disparou = false
  const nossos = []
  const deOutro = []
  const acabados = new Map()
  try {
    mkdirSync(saida, { recursive: true })
    // download pela metade de uma chamada que estourou o prazo terminaria no meio desta e passaria por
    // arquivo dela (Codex comum da 5.35): a acao so dispara com a pasta sem nenhum
    for (;;) {
      const metade = readdirSync(saida).filter(n => EM_ANDAMENTO.test(n))
      if (!metade.length) break
      if (Date.now() >= fim) throw new Error(`ha download pela metade em ${SAIDA} (${metade.join(', ')}): espere ele acabar; se o Chrome nao esta baixando nada, apague esse arquivo e rode de novo.`)
      await dormir(passoMs)
    }
    // a emulacao de foco tambem aqui: a pagina recem-aberta pode chegar antes da sessao de foco que o
    // conectar abre pelo evento page. A sessao de pagina com navegacao pendente so abre quando a
    // resposta chega (ponta a ponta da 5.36): ela espera so ate o prazo
    const ctx = pagina.context()
    const abrir = ligarFoco(ctx, pagina).then(s => s.send('Page.getFrameTree'))
    abrir.catch(() => {})
    let relogio
    const estouro = new Promise((_, nao) => { relogio = setTimeout(() => nao(new Error(`a pagina nao respondeu em ${Math.ceil(prazoMs / 1000)} segundos (ainda carregando?): abra uma pagina nova (newPage) e rode de novo.`)), Math.max(0, fim - Date.now())) })
    let frameTree
    try { ({ frameTree } = await Promise.race([abrir, estouro])) } finally { clearTimeout(relogio) }
    quadro = frameTree.frame.id
    // o download de um iframe da pagina tambem e dela (Codex comum); a marca fica no quadro principal
    const daPagina = new Set()
    const juntar = no => { daPagina.add(no.frame.id); for (const f of no.childFrames || []) juntar(f) }
    juntar(frameTree)
    const marcas = lerMarcas(perfil)
    if (marcas === null) throw new Error(`a marca ${join(perfil, MARCA_VENCIDO)} esta ilegivel: confira ${SAIDA}, apague a marca e rode de novo.`)
    if (marcas.includes(quadro)) throw new Error(`um download desta pagina estourou o prazo e ainda pode chegar, e chegaria como desta acao: abra uma pagina nova (newPage) e rode a acao nela.`)
    sessao = await ctx.browser().newBrowserCDPSession()
    sessao.on('Browser.downloadWillBegin', e => {
      // o que comecou antes de a acao disparar nao e dela
      if (!disparou) return
      if (daPagina.has(e.frameId)) nossos.push(e)
      else deOutro.push(e)
    })
    sessao.on('Browser.downloadProgress', e => { if (e.state === 'completed' || e.state === 'canceled') acabados.set(e.guid, e) })
    await sessao.send('Browser.setDownloadBehavior', { behavior: 'default', eventsEnabled: true })
    disparou = true
    await acao()
    do {
      if (nossos.length > 1) throw new Error(`a acao comecou ${nossos.length} downloads (${nossos.map(e => e.suggestedFilename).join(', ')}): o robo nao sabe qual e o certo e para aqui.`)
      const fimDoNosso = nossos.length ? acabados.get(nossos[0].guid) : null
      if (fimDoNosso?.state === 'canceled') throw new Error(`o Chrome cancelou o download de ${nossos[0].suggestedFilename}: rode de novo.`)
      if (fimDoNosso) {
        const arquivo = fimDoNosso.filePath ? caminhoReal(resolve(fimDoNosso.filePath)) : null
        if (!arquivo || chave(dirname(arquivo)) !== chave(saida) || !existsSync(arquivo)) throw new Error(`o Chrome terminou o download de ${nossos[0].suggestedFilename}, mas o arquivo nao esta em ${SAIDA} (${fimDoNosso.filePath || 'sem caminho'}): feche o Chrome dedicado e abra de novo, pra pasta de download apontar pro projeto.`)
        return arquivo
      }
      await dormir(passoMs)
    } while (Date.now() < fim)
    const outros = deOutro.length ? ` O download que chegou (${deOutro.map(e => e.suggestedFilename).join(', ')}) veio de outra pagina e nao conta como desta acao.` : ''
    throw new Error(`o arquivo nao apareceu em ${SAIDA} em ${Math.ceil(prazoMs / 1000)} segundos.${outros} Se uma conexao de fora da lib, ligada no padrao do Playwright, estava no mesmo Chrome, o download pode ter ido pra pasta temporaria dela: rode de novo sem ela.`)
  } finally {
    if (sessao) {
      // a chamada que sai sem o fim do download dela marca o quadro
      const pendente = disparou && (!nossos.length || nossos.some(e => !acabados.has(e.guid)))
      if (pendente) {
        // as paginas abertas no Chrome (o targetId da pagina e o frameId do quadro principal, conferido no
        // ponta a ponta); sem a lista, nada se poda
        let abertas = null
        try { abertas = new Set((await sessao.send('Target.getTargets')).targetInfos.filter(t => t.type === 'page').map(t => t.targetId)) } catch {}
        try { marcarQuadro(perfil, quadro, abertas) } catch {}
      }
      try { await sessao.detach() } catch {}
    }
    try { if (JSON.parse(readFileSync(trava, 'utf8')).dono === dono) rmSync(trava, { force: true }) } catch {}
  }
}

// Os quadros marcados pelo download vencido: [] sem marca, null com a marca ilegivel.
function lerMarcas(perfil) {
  let texto
  try { texto = readFileSync(join(perfil, MARCA_VENCIDO), 'utf8') } catch (e) { return e.code === 'ENOENT' ? [] : null }
  try {
    const m = JSON.parse(texto)
    return Array.isArray(m) && m.every(q => typeof q === 'string') ? m : null
  } catch { return null }
}

// A marca nunca sai sozinha (decisao do controlador sobre o achado 1 da comum da 5.36: a chamada
// vencida pode ter deixado mais de um download atrasado). O frameId nao se repete entre paginas: ao
// gravar, sai so a marca de quadro que nao e mais uma pagina aberta no Chrome (abertas, do
// Target.getTargets); sem a lista (null), nada sai (final do Codex: a poda por numero soltava pagina aberta).
function marcarQuadro(perfil, quadro, abertas) {
  const antes = lerMarcas(perfil)
  if (antes === null) return
  const depois = antes.filter(q => q !== quadro && (abertas === null || abertas.has(q))).concat([quadro])
  writeFileSync(join(perfil, MARCA_VENCIDO), JSON.stringify(depois) + '\n')
}

// O pid de quem segura a trava: JSON { pid, dono } ou, de kit anterior, so o pid. Vazia ou ilegivel
// devolve null e conta como viva.
function pidDaTrava(texto) {
  if (typeof texto !== 'string') return null
  let pid = NaN
  const t = texto.trim()
  if (/^\d+$/.test(t)) pid = Number(t)
  else try { pid = JSON.parse(t).pid } catch {}
  return Number.isInteger(pid) && pid > 0 ? pid : null
}

// Pagina de login, cadastro ou verificacao no lugar da que o script pediu. host e o site que o
// script estava lendo (o proprio ou um subdominio dele); site fora da tabela devolve null.
const TABELA = [
  { hosts: ['mercadolivre.com.br', 'mercadolibre.com'], captcha: /captcha/i },
]

function regraDoHost(host) {
  const h = host.toLowerCase()
  return TABELA.find(r => r.hosts.some(x => h === x || h.endsWith('.' + x))) || null
}

// 5.49 (bloco C, 2026-11-03): a palavra login no endereco deixa de parar a coleta. Sessao
// caida so com a pagina pedindo login de verdade, lido na pagina: campo de senha, o campo de
// usuario do formulario de entrada do ML (input name=identifier) ou o botao "Ja tenho conta" do
// muro de verificacao (a.old-user-button), medidos ao vivo sem logar em 2026-11-03. Captcha
// segue pelo endereco.
export const SINAL_LOGIN = 'input[type="password"], input[name="identifier"], a.old-user-button'

// 5.96 (D5, comum do plano): a marca positiva de visitante do ML, os links Entre e Crie a sua conta
// do topo, medidos num Chrome sem login em 2026-12-08 (fixtures/cabecalho-visitante-ml-2026-12-08.html).
// Na mesma sonda, a busca e o anuncio mostraram a marca e a pagina de todas as opinioes nao (o topo
// dela e reduzido).
export const MARCA_VISITANTE = 'a[data-link-id="login"], a[data-link-id="registration"]'

// true quando a pagina mostra um elemento visivel do seletor; pagina que nao responde (no meio de
// navegar) da false
async function mostra(page, seletor) {
  try {
    return true === await page.evaluate(sel => [...document.querySelectorAll(sel)].some(el => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length)), seletor)
  } catch {
    return false
  }
}

export async function paginaPedeLogin(page) {
  return mostra(page, SINAL_LOGIN)
}

export async function paginaDeVisitante(page) {
  return mostra(page, MARCA_VISITANTE)
}

// 5.96 (verificacao interna): a unica pagina medida sem o topo completo e a de todas as opinioes;
// busca, anuncio e todas as perguntas mostraram a marca (sondas de 2026-12-08)
export function paginaSemTopo(url) {
  try { return new URL(url).pathname.startsWith('/noindex/catalog/reviews/') } catch { return false }
}

// Chrome dedicado (logado): captcha, sessao-caida ou null. Chrome de leitura (leitura true): captcha ou
// pedido de login e barrado; sem a marca de visitante nesta pagina e logado, falha fechada: a marca
// sumida por mudanca do site barra em vez de ler logado. So a pagina sem topo (paginaSemTopo) passa
// sem a marca, e so depois de uma pagina do ML com ela na mesma conexao (jaVisitante); as outras
// conferem a marca toda vez, porque a pessoa pode entrar numa conta no meio da coleta.
export function sessaoCaiu({ url, host, pedeLogin = false, leitura = false, visitante = false, jaVisitante = false } = {}) {
  if (typeof url !== 'string' || typeof host !== 'string') return null
  const regra = regraDoHost(host)
  if (!regra) return null
  if (leitura) {
    if (regra.captcha.test(url) || pedeLogin === true) return 'barrado'
    return visitante === true || (jaVisitante === true && paginaSemTopo(url)) ? null : 'logado'
  }
  if (regra.captcha.test(url)) return 'captcha'
  return pedeLogin === true ? 'sessao-caida' : null
}

// 5.49 (bloco C, revisao 2026-11-03): quem le a pagina chama este, que junta o endereco e o sinal
// da pagina num lugar so. Com cada script montando o sessaoCaiu, tirar o pedeLogin de um deles
// passava sem teste nenhum reprovar e a coleta lia a tela de login como se fosse a busca.
// 5.96 (D5): a pagina do Chrome de leitura (ligada pelo conectarLeitura) le tambem a marca de
// visitante; toda pagina do ML precisa mostrar a marca, menos a de opinioes (sem topo completo),
// que passa depois de uma pagina com ela na mesma conexao.
export async function sessaoDaPagina(page, host) {
  const ctx = contextoDa(page)
  const leitura = LEITURA.has(ctx)
  const visitante = leitura && await paginaDeVisitante(page)
  const estado = sessaoCaiu({ url: page.url(), host, pedeLogin: await paginaPedeLogin(page), leitura, visitante, jaVisitante: leitura && LEITURA.get(ctx) === true })
  if (leitura && visitante && estado === null && typeof host === 'string' && regraDoHost(host)) LEITURA.set(ctx, true)
  return estado
}
