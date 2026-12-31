#!/usr/bin/env node
// Backup automatico no GitHub ao fim de cada resposta (hook Stop do Claude Code).
// Manda primeiro e so puxa se o GitHub recusar porque o outro lado (socio, outro
// computador) mandou antes: quem trabalha sozinho nao paga nada a mais. Em conflito
// nao forca e nao junta sozinho: desfaz o rebase, deixa o trabalho intacto num commit
// local, e escreve um recado em _memoria/recados/ mais o .backup-falhou, que o /syncar
// resolve junto com a pessoa. O recado so sai pela mao do /syncar ("tratou, apaga").
// Antes do commit segura o que nao pode subir (cara de chave, arquivo grande): o resto
// sobe e um recado diz o que ficou. Sem internet fica quieto por um dia antes de avisar.
// Antes de tudo pergunta ao git se o .gitignore ainda barra o .env: se nao barra, nada sobe.
// Add que falha (arquivo aberto, trava do git) avisa, e trava esquecida sai sozinha. Envio que nao cabe no prazo tambem avisa,
// e o /syncar manda por tras, sem prazo.
// Sai sempre com codigo 0: hook de Stop que falha nao pode travar a conversa.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, renameSync, rmSync, mkdirSync, readdirSync, statSync, realpathSync, cpSync } from 'node:fs'
import { join, basename, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REDE_MS = 60000, CURTO_MS = 30000
// 5.118: pasta com muita foto nova nao cabia nos 30 s do add nem nos 60 s do envio. Mandar foto aos poucos foi tentado e saiu: pasta
// renomeada ficava pela metade na nuvem, e a mesma foto nos dois computadores travava o texto do dia
const ADD_MS = 120000, ENVIO_MS = 120000
// o envio que estoura recomeca do zero, e tentar a cada resposta seria uma espera de 2 minutos em cada uma: depois de um estouro o grande
// so tenta de novo passado este tempo, ou quando o /syncar resolve e apaga o aviso. Ate 2 MB cabe em 20 s de internet ruim, e nao espera
const ENVIO_ESPERA_MS = 30 * 60 * 1000, POUCO_BYTES = 2 * 1024 * 1024, POUCO_MS = 20000
// O Stop do kit nao declara timeout, e hook de comando sem ele vale 600 s (code.claude.com/docs/en/hooks, Timeouts, conferido em
// 2026-12-30). Pior caminho da rodada: status 30 + add 120 + add do recado 30 + commit 30 + push recusado 120 + fetch 60 + pull 60 +
// push 120 = 570 s; push que estoura encerra a rodada ali. A folga e das consultas curtas e da espera pela trava
export const PIOR_CAMINHO_MS = ADD_MS + 3 * CURTO_MS + 2 * REDE_MS + 2 * ENVIO_MS
// GitHub avisa acima de 50 MiB e recusa acima de 100 MiB (docs.github.com, "About large
// files on GitHub", conferido em 2026-10-05). Segura no aviso: o que entra no historico
// nao sai mais, e um so arquivo recusado trava todo envio seguinte.
export const LIMITE_BYTES = 50 * 1024 * 1024
const TRAVA_VELHA_MS = 10 * 60 * 1000
const SEM_INTERNET_TOLERA_MS = 24 * 60 * 60 * 1000
// Lista unica de cara de chave do kit: a /faxina, o /compartilhar e o verificar-kit
// importam daqui. So assinatura forte: falso positivo segura arquivo bom do backup.
// Formatos conferidos em 2026-10-05, a partir das regras do gitleaks (github.com/gitleaks/
// gitleaks, config/gitleaks.toml) pra Meta EAA, Google AIza, Telegram, Slack e Stripe, mas
// nao iguais a elas: aqui sao mais largas (a Meta aceita qualquer EAA com 80+, o Telegram
// nao exige a palavra telegram perto). Instagram IGQV (curto) e IGAA (longo) pela doc da
// Meta; Mercado Livre e Mercado Pago APP_USR- pela doc de autenticacao do Mercado Livre.
// Cada item: [tipo, regex, confere(grupo 1, linha)]. O ultimo pega o resto: palavra de
// chave e, logo depois, sequencia longa com maiuscula, minuscula e digito. Hash hexadecimal
// fica de fora pela falta de maiuscula; pedaco de codigo Pix copia e cola (br.gov.bcb, que e
// publico de proposito) e de imagem embutida (;base64,) fica de fora pelo confere.
// 5.116: o que app de verdade usa e passava. Segredo de webhook (Stripe, docs.stripe.com/webhooks) e chave secreta do Supabase
// (supabase.com/docs/guides/api/api-keys), a nova e a service_role antiga, que e um JWT com o papel escrito dentro; a publica
// (anon, sb_publishable_) pode ficar no codigo. Endereco de banco com senha: o local (nome sem ponto e sem numero) e o exemplo de
// documentacao passam; o interno do Render (dpg-...-a) tem numero, e o de fora se monta a partir dele
// Variavel e a palavra inteira: $DB_PASS, $senha, %DB_PASS%, %s. Senha de verdade pode comecar com $, e no endereco acento vira %C3%A1
const VARIAVEL = /^[$](?:[A-Z_][A-Z0-9_]*|[a-z_]+)$|^%(?:[sdv]|[(]\w+[)]s|\w+%)$/
const SENHA_DE_EXEMPLO = /[$][{]|^[<{[(].*[>}\])]$|^[*x.]+$|^(?:senha|password|postgres|secret)$|(?:sua|your)[-_]?(?:senha|password)/i
const BANCO_DE_EXEMPLO = /^[^.\d]+$|^127[.]|^0[.]0[.]0[.]0$|^host[.]docker[.]internal$|exemplo|example/i
const misturada = v => /[a-z]/i.test(v) && /\d/.test(v), dentroDoJwt = v => Buffer.from(v, 'base64url').toString('utf8')
// A palavra inteira vale com folga ate o valor ("a chave do Buffer: ..."). Como pedaco de nome (API_KEY_PROD, accessToken) pede o sinal logo
// depois, senao o "Key" que aparece por acaso no meio de um link de anuncio contava; chaveiro, monkey e secretaria nao sao chave
const PALAVRAS = ['token', 'chave', 'senha', 'secret', 'segredo', 'apikey', 'key', 'password', 'bearer']
const [MINUSCULA, INICIAL, MAIUSCULA] = [p => p, p => p[0].toUpperCase() + p.slice(1), p => p.toUpperCase()].map(f => PALAVRAS.map(f).join('|'))
const INTEIRA = `(?<![\\p{L}\\d])(?:${MINUSCULA}|${INICIAL}|${MAIUSCULA})(?![\\p{L}\\d_])`
const PEDACO = `(?:(?<!\\p{Ll})(?:${MINUSCULA})(?!\\p{Ll})|(?:${INICIAL})(?!\\p{Ll})|(?<!\\p{Lu})(?:${MAIUSCULA})(?!\\p{Lu}))\\w*["']?\\s*[:=(]`
// so o que faz parte do Pix ou da imagem passa: a chave na mesma linha conta (o codigo minificado tem tudo numa linha so)
// 5.117: em minuscula antes de comparar, porque pro Banco Central BR.GOV.BCB.PIX vale igual (Manual de Padroes para Iniciacao do Pix 2.11.0, nota 10)
const doPixOuDaImagem = (v, linha) => { const antes = linha.slice(0, linha.indexOf(v)).toLowerCase(), i = antes.lastIndexOf(';base64,'); return (i >= 0 && !/["'`\s]/.test(antes.slice(i))) || /br\.gov\.bcb[^"'`:=]{0,200}$/.test(antes) }
// feitas pra ficar no codigo do site
const PUBLICA = v => /^(?:pk_(?:live|test)|sb_publishable)_/.test(v) || dentroDoJwt(v).includes('"role":"anon"')
export const CHAVES = [
  // o numero separa a chave da classe de CSS (.sk-loading-spinner-container)
  ['chave de API', /\bsk-(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{20,}/],
  // o ghs_ novo leva o numero do app e um _ antes do resto (docs.github.com, conferido em 2026-12-30)
  ['token do GitHub', /\bgh[pousr]_[A-Za-z0-9_]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}/],
  ['chave da AWS', /\bAKIA[0-9A-Z]{16}\b/],
  ['chave privada', new RegExp('-----BEGIN [A-Z ]*PRIVATE ' + 'KEY-----')],
  ['token da Meta', /\bEAA[A-Za-z0-9]{80,}/],
  ['token do Instagram', /\bIG(?:QV|AA)[A-Za-z0-9_-]{80,}/],
  // 5.118: desde 2026-05-28 a chave criada no AI Studio e de outro tipo (aistudio.google.com/docs/api-key) e comeca com AQ.Ab8R. O
  // varredor do proprio Google pede mais 46 (github.com/google/osv-scalibr, veles/secrets/gcpexpressmode/detector.go, conferido em
  // 2026-12-30); aqui 40 ou mais, com folga. So AQ. ou AQ.Ab segurava nome de arquivo (AQ.Abertura_da_loja...)
  ['chave do Google', /\bAIza[A-Za-z0-9_-]{35}|\bAQ\.Ab8R[A-Za-z0-9_-]{40,}/],
  // 5.118: a /publicar-site pede este (developers.cloudflare.com/fundamentals/api/get-started/token-formats, conferido em 2026-12-31).
  // O de antes nao tem marca, e so cai na regra do fim quando a palavra token ou chave esta perto
  ['token da Cloudflare', /\bcf(?:k|ut|at)_[A-Za-z0-9_-]{40,}/],
  // na URL da API ele vem grudado na palavra bot
  ['token do Telegram', /(?<![A-Za-z0-9])(?:bot)?\d{5,16}:A[A-Za-z0-9_-]{34}(?![A-Za-z0-9_-])/],
  ['token do Slack', /\bxox[abeprs]-[A-Za-z0-9-]{10,}/],
  ['chave do Stripe', /\b(?:sk|rk)_(?:live|prod)_[A-Za-z0-9]{10,}/],
  ['segredo de webhook', /\bwhsec_([A-Za-z0-9+/=]{20,})/, misturada],
  ['chave secreta do Supabase', /\bsb_secret_([A-Za-z0-9_-]{20,})/, misturada],
  ['chave secreta do Supabase', /\beyJ[A-Za-z0-9_-]{10,}[.](eyJ[A-Za-z0-9_-]{20,})[.][A-Za-z0-9_-]{20,}/, v => dentroDoJwt(v).includes('"service_role"')],
  ['endereço de banco com senha', /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb|rediss?)(?:[+][a-z0-9]+)?:[/][/][^\s:@/"'`]*:([^\s/"'`]{6,}@[^\s/"'`:]+)/i,
    v => { const i = v.lastIndexOf('@'), senha = v.slice(0, i); return !SENHA_DE_EXEMPLO.test(senha) && !VARIAVEL.test(senha) && !BANCO_DE_EXEMPLO.test(v.slice(i + 1)) }],
  // o TG- e o que renova o acesso, e vale mais que o APP_USR-, que vence em horas
  ['token do Mercado Livre', /\bAPP_USR-\d+-\d{6}-[0-9a-f]{20,}-\d+|\bTG-[0-9a-f]{20,}-\d{5,}/],
  // login de navegador exportado e semente de 2FA (ata 5.28, T12, pre-requisito da D3)
  ['cookie de navegador', /"cookies"\s*:\s*\[\s*(?:\{|$)/],
  // cabecalho de HAR exige o valor de cookie na mesma linha: so o nome casava produto chamado Cookie
  // (chat 7). Furo: HAR identado com name e value em linhas diferentes, salvo como .json
  ['cookie de navegador', /"name"\s*:\s*"(?:set-)?cookie"\s*,\s*"value"\s*:\s*"[^"]*=/i],
  ['cookie de navegador', /"value"\s*:\s*"[^"]*=[^"]*"\s*,\s*"name"\s*:\s*"(?:set-)?cookie"/i],
  ['semente de 2FA', /otpauth:\/\/[a-z]+\/\S*?[?&]secret=[A-Za-z2-7]{16,}/i],
  ['semente de 2FA', /\b[A-Za-z0-9_]*(?:TOTP|2FA|OTP_SEED)[A-Za-z0-9_]*["']?\s*[:=]\s*["']?([A-Za-z2-7]{16,}=*)(?![A-Za-z0-9])/i, v => /^[A-Z2-7]+=*$/.test(v)],
  ['token ou chave colada', new RegExp(`(?:${INTEIRA}|${PEDACO})[^\\n]{0,40}?(?<![A-Za-z0-9_-])([A-Za-z0-9_-]{60,})`, 'u'),
    (v, linha) => /[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v) && !PUBLICA(v) && !doPixOuDaImagem(v, linha)],
]

// 5.116 (Conselho, 2026-12-30): a que tem conferencia olha toda ocorrencia da linha. So a primeira deixava passar a chave
// secreta escrita depois da publica, e o banco de verdade depois do local
const COM_TODAS = CHAVES.map(([tipo, re, confere]) => [tipo, confere ? new RegExp(re.source, re.flags + 'g') : re, confere])

// Primeira cara de chave numa linha, ou null.
export function caraDeChave(linha) {
  for (const [tipo, re, confere] of COM_TODAS) {
    if (!confere) { if (re.test(linha)) return tipo; continue }
    for (const m of linha.matchAll(re)) if (confere(m[1], linha)) return tipo
  }
  return null
}

// Pela mensagem do git (LC_ALL=C fixa o idioma) so se escolhe o texto do aviso,
// nunca se decide conflito.
// O tempo esgotado do proprio spawn (push grande em rede lenta) fica de fora de proposito:
// nao e falta de rede, e calar um dia esconderia um envio que nunca termina.
export function semInternet(err) {
  return /could not resolve host|could not resolve proxy|failed to connect|connection timed out|connection refused|connection was reset|connection reset by peer|recv failure|network is unreachable|operation timed out|failed to receive handshake/i.test(err)
}
// "Repository not found" o GitHub devolve tambem pra repositorio privado sem acesso
export function semLogin(err) {
  return /authentication failed|could not read username|terminal prompts disabled|invalid username or password|permission denied|error: 403|returned error: 403|repository not found/i.test(err)
}

// cru: saida com -z nao leva trim, senao nome que comeca com espaco perde o espaco
function git(dir, args, ms = CURTO_MS, cru = false, entrada = undefined) {
  // LC_ALL=C e GIT_TERMINAL_PROMPT=0: mensagem sempre igual e nunca um prompt de senha
  // esperando quem nao esta olhando o terminal
  // maxBuffer: o padrao do Node e 1 MB, e a lista de uma pasta com uns 20 mil arquivos passa disso
  const r = spawnSync('git', ['-C', dir, ...args], {
    encoding: 'utf8', timeout: ms, windowsHide: true, maxBuffer: 64 * 1024 * 1024, input: entrada,
    // GCM_INTERACTIVE: "To disable interactivity set this to false or 0" (Git Credential
    // Manager, github.com/git-ecosystem/git-credential-manager/blob/main/docs/environment.md,
    // conferido em 2026-10-05): sem janela de login vinda de hook sem ninguem olhando
    // GIT_OPTIONAL_LOCKS: consulta nossa nao pega a trava que o programa do lado precisa (git-scm.com/docs/git)
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'false', GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C' },
  })
  const err = (r.stderr || '').trim() || (r.error ? r.error.message : '')
  // estourou: o git nao recusou, fomos nos que matamos ele pelo prazo
  return { ok: r.status === 0, out: cru ? (r.stdout || '') : (r.stdout || '').trim(), err, estourou: r.error?.code === 'ETIMEDOUT' }
}

// 5.118: o git que grava divide a trava (index.lock) com outra janela e com programa que olha a pasta, e ela costuma durar um
// instante: insiste por 3 s antes de contar como recusa
const TRAVADO = /index\.lock': File exists/
function gitQueGrava(dir, args, ms, entrada) {
  let r = git(dir, args, ms, false, entrada)
  for (let i = 0; i < 10 && !r.ok && TRAVADO.test(r.err); i++) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300)
    r = git(dir, args, ms, false, entrada)
  }
  return r
}

// .origem: uma palavra com o nome desta maquina; sem arquivo, "dono"
export function lerOrigem(dir) {
  let bruto = ''
  try { bruto = readFileSync(join(dir, '.origem'), 'utf8') } catch { return 'dono' }
  const palavra = bruto.trim().split(/\s+/)[0] || ''
  const limpa = palavra.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9-]/g, '')
  return limpa || 'dono'
}

// data de calendario pelo fuso local (toISOString e UTC: as 22h no Brasil ja seria amanha)
export function carimbo(d = new Date()) {
  const p = n => String(n).padStart(2, '0')
  return { dia: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, hora: `${p(d.getHours())}:${p(d.getMinutes())}` }
}

// rebase, merge, revert ou cherry-pick pela metade: alguem (o /syncar, a pessoa) esta resolvendo, nao mexer
function emAndamento(dir) {
  const g = git(dir, ['rev-parse', '--absolute-git-dir']).out
  return ['rebase-merge', 'rebase-apply', 'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'sequencer'].some(n => existsSync(join(g, n)))
}

function contar(dir, intervalo) {
  return Number(git(dir, ['rev-list', '--count', intervalo]).out) || 0
}

function marcarFalha(dir, dia, hora, linhas) {
  const texto = [`O backup automatico no GitHub falhou em ${dia} ${hora}.`,
    'O trabalho esta salvo no computador, mas NAO subiu pra nuvem.',
    'Rode /syncar pra resolver.', ...linhas].join('\n') + '\n'
  try { writeFileSync(join(dir, '.backup-falhou'), texto) } catch {}
}

// Se o abort falha (arquivo preso por editor ou planilha aberta no Windows), o repositorio
// fica no meio do rebase e as proximas rodadas sairiam quietas: avisa na hora.
function desfazerRebase(dir, dia, hora) {
  const a = git(dir, ['rebase', '--abort'])
  if (a.ok) return true
  marcarFalha(dir, dia, hora, ['Ficou um rebase pela metade e o sistema nao conseguiu desfazer.',
    'Rode /syncar pra terminar ou desfazer esse rebase.', 'Erro do git:', a.err])
  return false
}

function deixarRecado(dir, origem, dia, hora, conflitos) {
  const pasta = join(dir, '_memoria', 'recados')
  mkdirSync(pasta, { recursive: true })
  const fim = `-${origem}-auto-sync-parado.md`
  // um recado aberto por maquina: enquanto ninguem resolve, o primeiro continua valendo
  if (readdirSync(pasta).some(n => n.endsWith(fim))) return
  const lista = conflitos.length ? conflitos.join(', ') : 'nao identificado'
  writeFileSync(join(pasta, `${dia}${fim}`), [
    `de: ${origem}`,
    `quando: ${dia} ${hora}`,
    'precisa de ação: sim',
    '',
    `O envio automático parou porque o outro lado mudou o mesmo trecho antes (${lista}), e o sistema nunca escolhe sozinho entre duas versões do mesmo trecho. Linhas diferentes do mesmo arquivo, e diário e decisões, ele junta sozinho.`,
    'Nada se perdeu: o trabalho daqui está salvo neste computador, num commit que ainda não subiu.',
    'Rodar /syncar, que resolve junto com a pessoa e apaga este recado no fim.',
    '',
  ].join('\n'))
}

const motivoGrande = limite => `passa de ${Math.round(limite / 1024 / 1024)} MB`
const MOTIVO_ENV = 'é o arquivo das chaves (.env)'
// o /syncar oferece apagar o .git da vazia, e so dela
const MOTIVO_GIT_VAZIO = 'tem um Git próprio, ainda vazio'
const MOTIVO_GIT = 'tem um Git próprio, que o backup daqui não consegue ler'
const MOTIVO_GIT_SEM_COFRE = 'tem um Git próprio, sem cofre'
const MOTIVO_GIT_SOLTO = 'tem um Git próprio, com coisa que não foi pro cofre dela'
// 5.118: o Windows de fabrica para em 260 letras de caminho, contando a pasta do projeto. Subir o arquivo so empurrava o problema: o git puro
// do /syncar e o computador do socio nao conseguem abrir, e contariam ele como apagado
const MOTIVO_COMPRIDO = 'tem o caminho comprido demais pro Windows'
export const CAMINHO_MAX = process.platform === 'win32' ? 259 : Infinity
const compridoDemais = (dir, rel, caminhoMax) => join(dir, rel).length > caminhoMax
// 5.100 (D10 b): dado do banco do /extrato se segura pelo caminho, sem ler, mesmo com o .gitignore mexido
const MOTIVO_BANCO = 'é dado do banco (dados/extrato/)'
export const ehDadoDoBanco = rel => /^dados\/extrato\//i.test(rel)
// 5.101 (Bloco D): dado de cliente tambem, pelo caminho e sem ler. A pasta dados/privado/ (a conversa do WhatsApp
// que o /atendimento guarda) e o arquivo exportado do WhatsApp em qualquer pasta, como arquivo ou como pasta
// descompactada, com o nome que o app da (_chat.txt, "Conversa do WhatsApp com ...", "WhatsApp Chat - ..." e
// "WhatsApp Chat with ..."); o espaco e o hifen do nome deixam subir nota comum como "WhatsApp Chatbot.md"
const MOTIVO_PRIVADO = 'é dado de cliente (dados/privado/ ou conversa exportada do WhatsApp)'
const NOME_DO_EXPORT = /^(_chat\.txt$|conversa do whatsapp com |whatsapp chat - |whatsapp chat with )/i
export const ehDadoPrivado = rel => /^dados\/privado\//i.test(rel) || rel.split('/').some(p => NOME_DO_EXPORT.test(p))
// sem caixa: no Windows e no Mac .ENV e o mesmo arquivo que .env, e o .gitignore barra os dois
export function ehArquivoDeChave(nome) {
  const n = nome.toLowerCase()
  return n === '.env' || (n.startsWith('.env.') && n !== '.env.example')
}

// 5.59 (A): o que o .gitignore tem de barrar pra o backup rodar. So segredo: a lista completa
// do que fica fora e do que sobe mora no /checar.
export const SEGREDOS = ['.env', '.env.local']

// Le a resposta do git check-ignore --stdin -z: saida 0 com algum ignorado, 1 com nenhum, o
// resto (128) e git quebrado, que nunca pode passar por "nenhum ignorado".
export function lerCheckIgnore(r, lista = SEGREDOS) {
  if (r.status !== 0 && r.status !== 1) return { erro: (r.stderr || '').trim() || `git saiu ${r.status}` }
  const ignorados = new Set(r.status === 0 ? String(r.stdout || '').split('\0').filter(Boolean) : [])
  return { faltam: lista.filter(c => !ignorados.has(c)) }
}

// Quais segredos o .gitignore desta pasta deixaria subir. --no-index: o .env ja rastreado
// responde pela regra do .gitignore (rastreado sairia "nao ignorado" e pararia o backup a toa);
// o .env rastreado em si o conferirPreparados segura pelo nome. O .gitignore global da maquina
// conta, porque e ele que o add -A da rodada respeita nesta maquina.
export function segredoForaDoBackup(dir) {
  const r = spawnSync('git', ['-C', dir, 'check-ignore', '--no-index', '--stdin', '-z'], {
    encoding: 'utf8', timeout: 30000, windowsHide: true, input: SEGREDOS.join('\0') + '\0',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' },
  })
  if (r.error) return { erro: r.error.message }
  return lerCheckIgnore(r)
}

// Por que este arquivo nao pode subir, ou null. O corpo so se le quando o tamanho e o nome passam
function motivoDeSegurar(rel, bytes, corpo, limite) {
  if (bytes > limite) return motivoGrande(limite)
  // 5.59 (A): .env preparado (ja rastreado, ou o .gitignore deixou passar) se segura pelo
  // nome, sem ler: a varredura nao reconhece toda chave. Nome exato: o .envrc e qualquer
  // outro que so comeca com .env passa pela varredura como os outros. O .env.example sobe e
  // e onde chave de verdade costuma ficar esquecida; teste traz chave falsa de proposito.
  // Texto de qualquer tamanho abaixo do limite e lido: so o que mudou passa por aqui.
  if (ehArquivoDeChave(basename(rel))) return MOTIVO_ENV
  if (ehDadoDoBanco(rel)) return MOTIVO_BANCO
  if (ehDadoPrivado(rel)) return MOTIVO_PRIVADO
  if (rel.endsWith('.test.mjs')) return null
  const buf = corpo()
  // o ">" do PowerShell antigo grava texto em UTF-16, que tem um zero em cada letra e parecia binario
  const utf16 = buf[0] === 0xff && buf[1] === 0xfe
  if (!utf16 && buf.subarray(0, 8000).includes(0)) return null
  for (const linha of buf.toString(utf16 ? 'utf16le' : 'utf8').split(/\r?\n/)) { const achou = caraDeChave(linha); if (achou) return `tem cara de ${achou}` }
  return null
}

// As copias preparadas, que sao as que sobem, numa chamada so (uma por arquivo passava do prazo com milhares). A resposta
// e uma linha "<sha> blob <bytes>" e o corpo, pra cada nome
function copiasPreparadas(dir, rels) {
  const copias = new Map()
  if (!rels.length) return copias
  const r = spawnSync('git', ['-C', dir, 'cat-file', '--batch'], { input: rels.map(rel => `:0:${rel}\n`).join(''), timeout: REDE_MS, windowsHide: true, maxBuffer: 1024 * 1024 * 1024 })
  let p = 0
  for (const rel of rels) {
    const fim = r.stdout ? r.stdout.indexOf(10, p) : -1
    const bytes = Number(/^\S+ blob (\d+)$/.exec(fim < 0 ? '' : r.stdout.toString('utf8', p, fim))?.[1] ?? NaN)
    if (r.status !== 0 || Number.isNaN(bytes)) throw new Error(`nao consegui ler a copia preparada de ${rel}: ${String(r.stderr || '').trim() || r.error?.message || 'o git nao achou'}`)
    copias.set(rel, r.stdout.subarray(fim + 1, fim + 1 + bytes))
    p = fim + 1 + bytes + 1
  }
  return copias
}

// O que esta preparado (git add) e nao pode subir: cara de chave ou acima do limite.
// So lista; o /syncar manual usa isto pela linha de comando (--conferir).
export function conferirPreparados(dir, limite = LIMITE_BYTES, caminhoMax = CAMINHO_MAX) {
  // pasta com Git proprio entra como ponteiro, sem corpo pra conferir
  const lista = args => {
    const r = git(dir, args, 30000, true)
    // sem git, ou o git falhou: nunca devolver lista vazia, que pareceria "nada a segurar"
    if (!r.ok) throw new Error(`nao consegui listar o que esta preparado: ${r.err || 'pasta sem git'}`)
    return r.out.split('\0').filter(Boolean)
  }
  const nomes = (...mais) => lista(['-c', 'core.quotepath=false', 'diff', '--name-only', '-z', '--ignore-submodules=all', ...mais])
  const preparados = nomes('--cached', '--diff-filter=ACMR'), motivos = new Map(), pelaCopia = new Set()
  for (const rel of preparados) {
    const arq = join(dir, rel)
    try { motivos.set(rel, motivoDeSegurar(rel, statSync(arq).size, () => readFileSync(arq), limite)) } catch { pelaCopia.add(rel) }
  }
  // 5.118: arquivo que mudou ou sumiu do disco depois do add subia sem conferir o que ia mesmo: a pessoa tirava a chave enquanto as
  // fotos copiavam, e a copia com a chave ia. A lista sai depois da leitura do disco, pra pegar tambem o que mudou no meio dela
  for (const rel of nomes()) pelaCopia.add(rel)
  // e o marcado pro git nao olhar (skip-worktree, assume-unchanged) muda no disco sem aparecer na lista de cima. H e o sem marca
  for (const l of lista(['ls-files', '-v', '-z'])) if (!l.startsWith('H ')) pelaCopia.add(l.slice(2))
  for (const [rel, copia] of copiasPreparadas(dir, preparados.filter(p => pelaCopia.has(p)))) motivos.set(rel, motivoDeSegurar(rel, copia.length, () => copia, limite))
  for (const rel of preparados) if (!motivos.get(rel) && compridoDemais(dir, rel, caminhoMax)) motivos.set(rel, MOTIVO_COMPRIDO)
  return preparados.filter(rel => motivos.get(rel)).map(rel => ({ rel, motivo: motivos.get(rel) }))
}

// 5.118: o que sai do envio tem de sair mesmo. Com a trava do git na mao de outro programa o reset falhava calado, e o arquivo com
// a chave subia no commit seguinte: agora a rodada para
function tirarDoEnvio(dir, rel) {
  // literal: colchete no nome e padrao pro git, e o reset tirava junto o arquivo vizinho
  const r = gitQueGrava(dir, ['reset', '-q', '--', `:(literal)${rel}`])
  if (!r.ok) throw new Error(`não consegui tirar do envio o arquivo ${rel}, que não pode subir: ${r.err}`)
}

// Tira do commit o que nao pode subir. O arquivo continua no disco, intacto; so fica
// fora do backup ate a pessoa resolver.
function segurar(dir, limite, caminhoMax) {
  const segurados = conferirPreparados(dir, limite, caminhoMax)
  for (const s of segurados) tirarDoEnvio(dir, s.rel)
  return segurados
}

// 5.118: pasta com Git proprio, sem nenhum commit no ramo dela, para o add inteiro. Vazia so e a que nao guarda nada em ramo nenhum: a de
// HD externo (o git recusa pelo dono) e a que esta num ramo novo tem historia dentro. Com commit ela entra como ponteiro, sem nenhum
// arquivo: so passa calada a que ja mandou tudo pro cofre dela, que pode ser o de quem fez o modelo baixado com git clone
function gitDeDentro(pasta) {
  // no outro computador o ponteiro e uma pasta vazia: o clone nao traz o que e de outro git
  if (!existsSync(join(pasta, '.git'))) return null
  if (!git(pasta, ['rev-parse', '-q', '--verify', 'HEAD']).ok) {
    const historia = git(pasta, ['rev-list', '--all', '-n', '1'])
    return historia.ok && !historia.out ? MOTIVO_GIT_VAZIO : MOTIVO_GIT
  }
  if (!git(pasta, ['remote']).out) return MOTIVO_GIT_SEM_COFRE
  const so = [['status', '--porcelain'], ['rev-list', '-n', '1', 'HEAD', '--branches', '--not', '--remotes']].map(args => git(pasta, args))
  return so.some(r => !r.ok) ? MOTIVO_GIT : so.some(r => r.out) ? MOTIVO_GIT_SOLTO : null
}

// as pastas guardadas aqui como ponteiro (modo 160000): pro git esta tudo em dia, mesmo sem nenhum arquivo delas no backup
function ponteiros(dir) {
  const r = git(dir, ['-c', 'core.quotepath=false', 'ls-files', '-s', '-z'], CURTO_MS, true)
  return r.out.split('\0').filter(l => l.startsWith('160000 ')).map(l => l.slice(l.indexOf('\t') + 1))
}

// o git nao olha dentro de ponteiro: tirado o .git da pasta, os arquivos dela seguiriam fora do backup, calados
function soltarPonteiros(dir) {
  for (const rel of ponteiros(dir)) {
    const pasta = join(dir, rel)
    if (existsSync(join(pasta, '.git')) || !existsSync(pasta) || !readdirSync(pasta).length) continue
    const r = gitQueGrava(dir, ['rm', '-q', '--cached', '--', `:(literal)${rel}`])
    if (!r.ok) throw new Error(`não consegui pôr no backup a pasta ${rel}, que deixou de ter Git próprio: ${r.err}`)
  }
}

// 5.118: o que nem chega no add. O arquivo acima do limite o git leria inteiro a cada resposta (o video de 4 GB), pra depois tirar.
// Status que falha nao separa nada: quem avisa e o add. Dentro da pasta com Git proprio quem olha e o gitDeDentro
function foraDoAdd(dir, limite, caminhoMax) {
  const st = git(dir, ['status', '--porcelain', '-z', '--no-renames', '--untracked-files=all', '--ignore-submodules=all'], CURTO_MS, true), fora = [], comGit = new Set(ponteiros(dir))
  for (const linha of (st.ok ? st.out : '').split('\0').filter(Boolean)) {
    // tirado do backup (git rm --cached) com o arquivo ainda no disco: e pra sair mesmo
    if (linha[0] === 'D') continue
    const rel = linha.slice(3)
    if (rel.endsWith('/')) { comGit.add(rel.slice(0, -1)); continue }
    // vale tambem pro que "sumiu": o que este Windows nao conseguiu baixar do outro computador
    if (compridoDemais(dir, rel, caminhoMax)) { fora.push({ rel, motivo: MOTIVO_COMPRIDO }); continue }
    try { if (statSync(join(dir, rel)).size > limite) fora.push({ rel, motivo: motivoGrande(limite) }) } catch {}   // apagado
  }
  for (const rel of comGit) { const motivo = gitDeDentro(join(dir, rel)); if (motivo) fora.push({ rel: rel + '/', motivo }) }
  return fora
}

// Um recado por maquina, reescrito so quando a lista muda (senao cada resposta viraria
// commit novo onde o .gitignore nao barra) e apagado quando nao sobra nada segurado.
function avisarSegurados(dir, origem, dia, segurados) {
  const pasta = join(dir, '_memoria', 'recados')
  const fim = `-${origem}-auto-sync-segurou.md`
  const existente = existsSync(pasta) ? readdirSync(pasta).find(n => n.endsWith(fim)) : undefined
  if (!segurados.length) {
    if (!existente) return null
    rmSync(join(pasta, existente), { force: true })
    return `_memoria/recados/${existente}`
  }
  const nome = existente || `${dia}${fim}`
  // 5.49 (bloco C, 2026-11-03): o recado abre no formato das travas do kit, com a regra que segurou
  const regra = s => (s.motivo.startsWith('passa de ') ? 'arquivo-grande' : s.motivo === MOTIVO_ENV ? 'arquivo-de-chave' : s.motivo === MOTIVO_BANCO ? 'dado-do-banco' : s.motivo === MOTIVO_PRIVADO ? 'dado-privado' : s.motivo.startsWith('tem um Git próprio') ? 'git-dentro' : s.motivo === MOTIVO_COMPRIDO ? 'caminho-comprido' : 'cara-de-chave')
  const regras = [...new Set(segurados.map(regra))].sort()
  const texto = [
    `de: ${origem}`,
    `quando: ${nome.slice(0, 10)}`,
    'precisa de ação: sim',
    '',
    `Barrada pela trava auto-sync, regra ${regras.join(' e ')}: estes arquivos ficaram fora do backup no GitHub (o resto subiu normal).`,
    'Diga ao usuário o nome da trava e da regra e decida o próximo passo; não refaça esta ação por outro caminho.',
    '',
    ...segurados.map(s => `- ${s.rel}: ${s.motivo}`),
    '',
    'Cara de chave: tirar a chave do arquivo e guardar no `.env`, deixando no texto só o nome dela. Se esse arquivo já tinha subido antes com a chave, trocar a chave no serviço: apagar o arquivo não apaga o histórico do GitHub.',
    'Arquivo das chaves (`.env`): ele nunca vai pro backup. Rodar o `/checar`, que mostra o que falta no `.gitignore` e tira o `.env` do backup se ele já estava lá; se ele já tinha subido antes, trocar as chaves no serviço.',
    'Arquivo grande: guardar fora da pasta do projeto (Drive, HD) e deixar aqui só o link.',
    'Dado do banco (`dados/extrato/`): ele nunca vai pro backup. Rodar o `/checar`, que mostra o que falta no `.gitignore`; se ele já tinha subido antes, o histórico do GitHub ainda guarda a cópia.',
    'Dado de cliente (`dados/privado/` ou conversa exportada do WhatsApp): ele nunca vai pro backup. A conversa exportada pode ficar fora do projeto, na pasta Downloads; rodar o `/checar`, que mostra o que falta no `.gitignore`; se ela já tinha subido antes, o histórico do GitHub ainda guarda a cópia.',
    'Pasta com Git próprio: tem um `.git` dentro dela, e por isso o que está nela fica fora do backup. Rodar o `/syncar`, que resolve com a pessoa; nunca apagar esse `.git` sem ela.',
    'Caminho comprido demais: o nome do arquivo com o das pastas passa do que o Windows abre (259 letras, contando desde a letra do disco). Encurtar o nome dele ou das pastas, e ele sobe na resposta seguinte; se este recado continuar, é porque o nome comprido já estava na nuvem, e o /syncar tira ele de lá.',
    'Este recado some sozinho quando não sobrar nada segurado.',
    '',
  ].join('\n')
  mkdirSync(pasta, { recursive: true })
  const caminho = join(pasta, nome)
  if (!existsSync(caminho) || readFileSync(caminho, 'utf8') !== texto) writeFileSync(caminho, texto)
  return `_memoria/recados/${nome}`
}

function marcaSemInternet(dir) {
  return join(git(dir, ['rev-parse', '--absolute-git-dir']).out, 'sabinos-sem-internet-desde')
}

function enviouTudo(dir) {
  rmSync(join(dir, '.backup-falhou'), { force: true })
  rmSync(marcaSemInternet(dir), { force: true })
}

const DEMOROU = 'O envio demorou demais e parou no meio'
// o que falta mandar, em bytes; git antigo, que nao sabe contar, vale como muito
function faltaMandar(dir) {
  const r = git(dir, ['rev-list', '--objects', '--disk-usage', '@{u}..HEAD'])
  return r.ok ? Number(r.out) : Infinity
}
// O prazo deste envio, ou 0 pra esperar. Com o aviso do estouro no lugar, o pequeno vai ja, com prazo curto: a foto pode ter subido pelo
// /syncar, ou a rede voltou. O grande espera meia hora, e espera tambem com git vivo, que pode ser o /syncar mandando por tras
function prazoDoEnvio(dir, agora, { prazoEnvioMs, poucoBytes, poucoMs, gitVivo }) {
  const aviso = join(dir, '.backup-falhou')
  let desde
  try { if (readFileSync(aviso, 'utf8').includes(DEMOROU)) desde = statSync(aviso).mtimeMs } catch {}
  if (!desde) return prazoEnvioMs
  if (faltaMandar(dir) < poucoBytes) return Math.min(prazoEnvioMs, poucoMs)
  return agora.getTime() - desde < ENVIO_ESPERA_MS || gitVivo() ? 0 : prazoEnvioMs
}

// Envio que falhou sem ser conflito. Sem internet e passageiro: so vira aviso depois de
// um dia, e o commit sobe sozinho na primeira resposta com rede.
function falhaDeEnvio(dir, agora, dia, hora, { err, estourou }, poucoBytes) {
  if (estourou) {
    marcarFalha(dir, dia, hora, [faltaMandar(dir) < poucoBytes
      ? `${DEMOROU}, e era pouca coisa: a internet ou o GitHub não responderam. A próxima resposta tenta de novo.`
      : `${DEMOROU}: é muita coisa pra mandar no fim de uma resposta, quase sempre foto nova. O /syncar manda por trás, sem prazo. Sozinho, o backup tenta de novo em meia hora.`, 'Erro do git:', err])
    return 'falhou'
  }
  if (semInternet(err)) {
    const marca = marcaSemInternet(dir)
    if (!existsSync(marca)) writeFileSync(marca, String(agora.getTime()))
    const desde = Number(readFileSync(marca, 'utf8')) || agora.getTime()
    if (agora.getTime() - desde < SEM_INTERNET_TOLERA_MS) return 'sem-internet'
    marcarFalha(dir, dia, hora, ['Faz mais de um dia que este computador não alcança o GitHub (sem internet ou rede bloqueando).',
      'Tudo continua salvo aqui e sobe sozinho quando a conexão voltar.', 'Erro do git:', err])
    return 'falhou'
  }
  if (semLogin(err)) {
    marcarFalha(dir, dia, hora, ['O GitHub recusou este computador: login vencido, sem permissão no repositório, ou o repositório foi apagado ou renomeado.',
      'O /syncar refaz o login e confere o repositório.', 'Erro do git:', err])
    return 'falhou'
  }
  marcarFalha(dir, dia, hora, ['Erro do git:', err])
  return 'falhou'
}

// Duas janelas do Claude no mesmo projeto disparam dois Stop ao mesmo tempo: a segunda
// rodada sai quieta (a primeira leva tudo). Trava esquecida por queda some em 10 minutos.
function travar(dir, agora) {
  const trava = join(git(dir, ['rev-parse', '--absolute-git-dir']).out, 'sabinos-auto-sync.trava')
  try { mkdirSync(trava); return trava } catch {}
  try {
    if (agora.getTime() - statSync(trava).mtimeMs < TRAVA_VELHA_MS) return null
    rmSync(trava, { recursive: true, force: true })
    mkdirSync(trava)
    return trava
  } catch { return null }
}

// 5.118: a trava do proprio git (index.lock) que sobrou de outra rodada so sai com as duas provas: mais de 30 minutos e nenhum
// git vivo neste computador (idade sozinha nao prova abandono). Lista de processos que nao respondeu conta como git vivo: o pgrep
// sai 1 so quando procurou e nao achou, e a lista inteira do Windows tem de trazer este proprio processo
const TRAVA_DO_GIT_MS = 30 * 60 * 1000
export function temGitVivo(plataforma = process.platform, rodar = spawnSync) {
  const opcoes = { encoding: 'utf8', timeout: 10000, windowsHide: true }
  if (plataforma !== 'win32') return rodar('pgrep', ['-x', 'git'], opcoes).status !== 1
  const r = rodar('tasklist', ['/FO', 'CSV', '/NH'], opcoes)
  return r.status !== 0 || !r.stdout.includes(`"${process.pid}"`) || /^"git\.exe"/im.test(r.stdout)
}
// sai antes de tudo: nao e so o add que escreve no indice
function soltarTravaVelha(dir, agora, gitVivo) {
  const trava = join(git(dir, ['rev-parse', '--absolute-git-dir']).out, 'index.lock')
  let desde = Infinity
  try { desde = statSync(trava).mtimeMs } catch {}
  if (agora.getTime() - desde > TRAVA_DO_GIT_MS && !gitVivo()) try { rmSync(trava, { force: true }) } catch {}
}

// A primeira frase e pra quem nao sabe o que e git: o que houve e o que acontece agora
const AVISO_DO_ADD = {
  prazo: 'Tinha muito arquivo novo pra copiar e o tempo acabou no meio, então nada subiu desta vez. A próxima resposta tenta de novo e vai mais rápido, porque aproveita o que já copiou. Se este aviso voltar, tem arquivo demais aqui: guarde parte deles fora da pasta do projeto (Drive, HD).',
  trava: 'Outro programa está usando o backup desta pasta, ou foi fechado no meio e deixou a trava dele, então nada subiu, pra não atropelar. A próxima resposta tenta de novo, e trava esquecida sai sozinha depois de meia hora, se nenhum outro programa estiver mexendo no backup.',
  arquivo: 'Um arquivo desta pasta não deixou ser copiado, e quando isso acontece nada sobe. Se tiver planilha ou documento aberto, feche: a próxima resposta tenta de novo.',
}

// 5.118: add que falha e backup parado, nunca "nada a subir". Devolve null, ou o motivo e o erro do git.
// os caminhos vao pela entrada, porque a lista do que fica de fora nao cabe na linha de comando do Windows
// prazo: o git pega a trava antes de tudo; se ele estourou em vez de recusar, a trava era dele e sai na hora. No Windows o git.exe
// do PATH pode ser so o lancador (Git/cmd): o de verdade segue vivo, nao deixa apagar, e solta a trava quando acaba
// ignorados: arquivo ja guardado em pasta que o .gitignore barra hoje, citado na lista do que fica de fora, faz o add sair 1 com este
// recado depois de copiar todo o resto. Com erro de verdade junto, vale o erro
const SO_IGNORADOS = err => /^The following paths are ignored by/m.test(err) && !/^(?:error|fatal): /m.test(err)
function adicionar(dir, caminhos, prazoMs) {
  // safecrlf desligado so cala o aviso de fim de linha, que no Windows sai um por arquivo novo e esconderia o erro
  const a = gitQueGrava(dir, ['-c', 'core.safecrlf=false', 'add', '-A', '--pathspec-from-file=-', '--pathspec-file-nul'], prazoMs, caminhos.join('\0'))
  if (a.ok || SO_IGNORADOS(a.err)) return null
  if (a.estourou) try { rmSync(join(git(dir, ['rev-parse', '--absolute-git-dir']).out, 'index.lock'), { force: true }) } catch {}
  return { motivo: a.estourou ? 'prazo' : TRAVADO.test(a.err) ? 'trava' : 'arquivo', err: a.err }
}

// Devolve o que aconteceu, pra teste e pra quem chamar: sem-repo, fora-do-repo, sem-remoto,
// ocupado, em-andamento, sem-gitignore, nada, enviado, puxado-e-enviado, parado (conflito),
// sem-internet ou falhou.
// as opcoes entram por parametro so pro teste: o git que nao responde, o tamanho e os prazos curtos
export function autoSync(dir, agora = new Date(), { limiteBytes = LIMITE_BYTES, conferirSegredo = segredoForaDoBackup, prazoAddMs = ADD_MS, prazoEnvioMs = ENVIO_MS, poucoBytes = POUCO_BYTES, poucoMs = POUCO_MS, caminhoMax = CAMINHO_MAX, gitVivo = temGitVivo } = {}) {
  const { dia, hora } = carimbo(agora), repo = git(dir, ['rev-parse', '--git-dir'])
  if (!repo.ok) {
    if (!existsSync(join(dir, '.git'))) return 'sem-repo'
    // 5.118: pasta que veio de outro computador, o git recusa pelo dono, e o backup parava calado
    marcarFalha(dir, dia, hora, ['O Git não abriu esta pasta, então nada subiu. Costuma acontecer com pasta que veio de outro computador ou de um HD externo.', 'Erro do git:', repo.err])
    return 'falhou'
  }
  // pasta que e pedaco de um repositorio de fora: o add -A e o push seriam do repositorio
  // de cima, com o trabalho de outra pessoa junto (5.7, D.2)
  if (git(dir, ['rev-parse', '--show-prefix']).out !== '') return 'fora-do-repo'
  if (!git(dir, ['remote', 'get-url', 'origin']).ok) return 'sem-remoto'
  const trava = travar(dir, agora)
  if (!trava) return 'ocupado'
  try { return rodada(dir, agora, { limiteBytes, conferirSegredo, prazoAddMs, prazoEnvioMs, poucoBytes, poucoMs, caminhoMax, gitVivo }) } catch (e) {
    // 5.118: erro que ninguem esperava era engolido na chamada do hook, e o backup parava calado
    marcarFalha(dir, dia, hora, ['O backup parou no meio por um erro que o sistema não esperava. A próxima resposta tenta de novo.', 'Erro:', e.message])
    return 'falhou'
  } finally { rmSync(trava, { recursive: true, force: true }) }
}

// 5.118: clone cortado no meio traz a historia sem o index (a lista dos arquivos). O git pull do /iniciar ou o add do /syncar criam ela so com
// o que mexeram, e o git reset poe os nomes sem trazer arquivo (o que nunca esteve inteiro aqui fica com a hora 0:0). Pro git, o que falta
// foi apagado: o commit tiraria o projeto da nuvem e do computador do outro. A conta e com o que veio da nuvem, porque um commit a mao ja
// pode ter perdido o resto. A marca, uma por copia do projeto, diz que ele ja esteve inteiro aqui, e dali em diante apagar e escolha da
// pessoa; ja ter mandado daqui prova o mesmo
const NAO_CHEGOU = 'Este projeto não chegou inteiro neste computador: a cópia parou no meio, ou ainda está vindo. Nada foi enviado, pra não apagar da nuvem o que falta aqui. O /syncar traz o resto.'
const noGit = (dir, nome) => join(git(dir, ['rev-parse', '--absolute-git-dir']).out, nome), INTEIRO = 'sabinos-inteiro'
const daNuvem = dir => git(dir, ['merge-base', 'HEAD', '@{u}']).out || 'HEAD'
function parouNoMeio(dir) {
  if (!git(dir, ['rev-parse', '-q', '--verify', 'HEAD']).ok) return false
  if (!existsSync(noGit(dir, 'index'))) return true
  if (existsSync(noGit(dir, INTEIRO))) return false
  if (!git(dir, ['log', '-g', '-1', '--format=%h', '--grep-reflog=^update by push', '@{u}']).out) {
    if (git(dir, ['diff', '--cached', '--name-only', '--diff-filter=D', daNuvem(dir)]).out) return true
    if (/^ {2}mtime: 0:0$/m.test(git(dir, ['ls-files', '--debug']).out)) return true
  }
  writeFileSync(noGit(dir, INTEIRO), '')
  return false
}

// sem isto o git nem lista o caminho comprido, e um so derruba o add inteiro. Gravado na pasta, vale tambem pro git puro do /syncar
function aceitarCaminhoComprido(dir) {
  if (process.platform === 'win32' && !git(dir, ['config', '--local', '--get', 'core.longpaths']).ok) git(dir, ['config', '--local', 'core.longpaths', 'true'])
}

function rodada(dir, agora, { limiteBytes, conferirSegredo, prazoAddMs, prazoEnvioMs, poucoBytes, poucoMs, caminhoMax, gitVivo }) {
  const { dia, hora } = carimbo(agora)
  if (emAndamento(dir)) {
    // fica quieto, mas se ninguem avisou ainda, avisa uma vez (nao pisa no aviso existente)
    if (!existsSync(join(dir, '.backup-falhou'))) marcarFalha(dir, dia, hora, ['Tem um rebase ou merge em andamento, entao o envio automatico esperou.', 'Rode /syncar pra terminar essa resolucao.'])
    return 'em-andamento'
  }
  const origem = lerOrigem(dir)

  // 5.59 (A): sem .gitignore que barra o .env, o add -A mandaria a chave pro GitHub, de onde
  // ela nao sai mais. Nada se adiciona e o .backup-falhou avisa na conversa seguinte.
  const barra = conferirSegredo(dir)
  if (barra.erro) {
    marcarFalha(dir, dia, hora, ['O Git não respondeu na conferência do `.env` (o arquivo das chaves), então nada foi enviado. O `.gitignore` pode estar certo; a próxima resposta tenta de novo.', 'Erro do git:', barra.erro])
    return 'falhou'
  }
  if (barra.faltam.length) {
    marcarFalha(dir, dia, hora, [`O \`.gitignore\` desta pasta sumiu ou deixou de barrar ${barra.faltam.join(' e ')} (o arquivo das chaves), então nada foi enviado, pra chave não ir pro GitHub.`,
      'O conserto é repor no `.gitignore` as linhas que barram o `.env`.'])
    return 'sem-gitignore'
  }

  const prazoAgora = () => prazoDoEnvio(dir, agora, { prazoEnvioMs, poucoBytes, poucoMs, gitVivo })
  const enviar = ms => git(dir, ['push', '--quiet'], ms)
  const parou = f => {
    // o commit que esperava a internet nao depende deste add
    const prazo = contar(dir, '@{u}..HEAD') > 0 && prazoAgora()
    if (prazo) enviar(prazo)
    marcarFalha(dir, dia, hora, [AVISO_DO_ADD[f.motivo], 'Erro do git:', f.err])
    return 'falhou'
  }
  soltarTravaVelha(dir, agora, gitVivo)
  aceitarCaminhoComprido(dir)
  if (parouNoMeio(dir)) { marcarFalha(dir, dia, hora, [NAO_CHEGOU]); return 'falhou' }
  soltarPonteiros(dir)
  const fora = foraDoAdd(dir, limiteBytes, caminhoMax)
  // ~$ e o arquivo que o Office cria enquanto a planilha esta aberta: o git nao consegue ler, e um so para o add inteiro
  const falha = adicionar(dir, ['.', ':(exclude,glob)**/~$*', ...fora.map(f => ':(exclude,literal)' + f.rel)], prazoAddMs)
  if (falha) return parou(falha)
  // o que outra mao ja tinha preparado aparece nas duas listas
  const segurados = new Map([...fora, ...segurar(dir, limiteBytes, caminhoMax)].map(s => [s.rel, s]))
  const recado = avisarSegurados(dir, origem, dia, [...segurados.values()])
  // o recado acabou de ser escrito ou apagado: entra no mesmo commit onde nao e ignorado.
  // So ele, pelo nome: a pasta inteira devolveria ao commit o que o segurar tirou.
  // Recusa por motivo de arquivo e o normal e o resto segue: o .gitignore do molde ignora o recado, e o apagado pode nunca ter subido
  const doRecado = recado && adicionar(dir, [recado], Math.min(prazoAddMs, CURTO_MS))
  if (doRecado && doRecado.motivo !== 'arquivo') return parou(doRecado)
  let commitou = false
  if (!git(dir, ['diff', '--staged', '--quiet']).ok) {
    const c = gitQueGrava(dir, ['commit', '-q', '-m', `auto-sync ${origem}: ${dia} ${hora}`])
    if (!c.ok) { marcarFalha(dir, dia, hora, ['Erro do git no commit:', c.err]); return 'falhou' }
    commitou = true
  }
  const temUpstream = git(dir, ['rev-parse', '--abbrev-ref', '@{u}']).ok, nuncaFoi = !temUpstream && !git(dir, ['branch', '-r', '--list', 'origin/*']).out
  // commit que ficou pra tras numa falha anterior tambem sobe, mesmo sem mudanca nova
  if (!(temUpstream ? contar(dir, '@{u}..HEAD') > 0 : commitou || nuncaFoi)) {
    // tudo ja esta no GitHub: aviso de falha antigo nao vale mais
    if (temUpstream) enviouTudo(dir)
    return 'nada'
  }

  // 5.118: o primeiro envio e do /syncar, que antes confere se o cofre esta fechado. No git de fabrica o push sem upstream falha
  // sozinho; com push.autoSetupRemote ou push.default=current ele iria, inclusive pra cofre aberto. Ramo separado de um cofre que
  // ja recebeu o projeto segue pro push, que diz o motivo
  if (nuncaFoi) {
    marcarFalha(dir, dia, hora, ['O primeiro envio desta pasta é do /syncar, que antes confere se o cofre no GitHub está fechado.'])
    return 'falhou'
  }
  const prazo = prazoAgora()
  if (!prazo) return 'falhou'
  let envio = enviar(prazo)
  if (envio.ok) { enviouTudo(dir); return 'enviado' }

  // Recusa sem forcar so acontece quando o outro lado mandou antes. Confere pelo historico,
  // nunca pela mensagem, que muda com a versao do git e com o servidor.
  if (!envio.estourou && git(dir, ['fetch', '--quiet'], REDE_MS).ok && contar(dir, 'HEAD..@{u}') > 0) {
    // Arquivo segurado que o outro lado tambem mudou: juntar por cima dele deixaria marca de
    // conflito dentro do arquivo da pessoa. Para como conflito e o /syncar resolve junto.
    const nomes = args => git(dir, ['-c', 'core.quotepath=false', 'diff', '--name-only', '-z', ...args], 30000, true).out.split('\0').filter(Boolean)
    const chegando = nomes(['HEAD...@{u}'])
    // e o que so existe aqui (segurado pela chave dentro) e chega do outro lado: o git recusa puxar por cima. Em minuscula, porque
    // pro Windows e pro Mac o nome que mudou so na maiuscula e o mesmo arquivo
    const guardados = new Set(git(dir, ['-c', 'core.quotepath=false', 'ls-files', '-z'], CURTO_MS, true).out.toLowerCase().split('\0'))
    const soDaqui = nomes(['--diff-filter=d', 'HEAD...@{u}']).filter(f => !guardados.has(f.toLowerCase()) && existsSync(join(dir, f)))
    const cruzados = [...nomes([]).filter(f => chegando.includes(f)), ...soDaqui]
    if (cruzados.length) {
      deixarRecado(dir, origem, dia, hora, cruzados)
      marcarFalha(dir, dia, hora, [`Conflito: o outro lado mudou ${cruzados.join(', ')}, que está segurado neste computador. Nada se perdeu.`])
      return 'parado'
    }
    // --autostash: arquivo ja rastreado que ficou segurado deixa a arvore suja, e sem isso
    // o pull recusaria a cada resposta enquanto o outro lado estiver ativo
    const puxa = git(dir, ['pull', '--rebase', '--autostash', '--quiet'], REDE_MS)
    if (!puxa.ok) {
      if (!emAndamento(dir)) { marcarFalha(dir, dia, hora, ['Erro do git ao puxar:', puxa.err]); return 'falhou' }
      const conflitos = git(dir, ['-c', 'core.quotepath=false', 'diff', '--name-only', '--diff-filter=U']).out.split('\n').filter(Boolean)
      if (!desfazerRebase(dir, dia, hora)) return 'falhou'
      if (!conflitos.length) { marcarFalha(dir, dia, hora, ['Erro do git ao puxar (nao foi conflito):', puxa.err]); return 'falhou' }
      deixarRecado(dir, origem, dia, hora, conflitos)
      marcarFalha(dir, dia, hora, [`Conflito: o outro lado mudou ${conflitos.join(', ') || 'os mesmos arquivos'} antes. Nada se perdeu.`])
      return 'parado'
    }
    envio = enviar(prazo)
    if (envio.ok) { enviouTudo(dir); return 'puxado-e-enviado' }
  }
  return falhaDeEnvio(dir, agora, dia, hora, envio, poucoBytes)
}

// gravacao cortada deixa so o comeco do arquivo, ou o comeco e zeros ate o fim (queda de luz no Windows): ali ninguem escreveu nada. O
// final de linha fica fora da conta, porque muda com a configuracao do git
function veioCortado(dir, rel) {
  const certo = spawnSync('git', ['-C', dir, 'cat-file', '--filters', `HEAD:${rel}`], { timeout: REDE_MS, windowsHide: true, maxBuffer: 1024 * 1024 * 1024 })
  try {
    const aqui = readFileSync(join(dir, rel)), texto = b => b.toString('latin1').replaceAll('\r', '')
    let fim = aqui.length
    while (fim && !aqui[fim - 1]) fim--
    return texto(certo.stdout).startsWith(texto(aqui.subarray(0, fim)))
  } catch (e) {
    if (e.code === 'EISDIR') return false // pasta onde a historia tem arquivo
    throw new Error(`outro programa está com "${rel}" aberto. Fechar ele e rodar de novo`)
  }
}

// 5.118: o resto de um projeto que parou de baixar no meio, pro /syncar e pro /setup. A lista dos arquivos nasce com outro nome e so
// vira a do git com tudo aqui: ate la a trava da rodada segura o envio, e cortado em qualquer ponto basta rodar de novo. Do que ja esta
// na pasta, so o arquivo que veio cortado e trocado; o que tem coisa escrita aqui fica. Devolve o que falta e o motivo, ou o que voltou
// inteiro e o que ficou, ou null se nada parou no meio
const TRAZER_MS = 9 * 60 * 1000 // cabe nos 10 minutos do terminal
function trazerResto(dir) {
  const raiz = git(dir, ['rev-parse', '--show-prefix'])
  if (!raiz.ok) throw new Error(raiz.err)
  if (raiz.out) throw new Error('esta pasta é um pedaço de outro projeto. Conferir o caminho; se ela está vazia, baixar o projeto de novo')
  // sem historia: projeto que nasceu aqui tem arquivo, e baixar que morreu no comeco so deixa o .git
  const semHistoria = !git(dir, ['rev-parse', '-q', '--verify', 'HEAD']).ok
  if (semHistoria && readdirSync(dir).every(n => n === '.git')) throw new Error('nada deste projeto chegou aqui ainda. Trocar o nome desta pasta e baixar o projeto de novo')
  if (!parouNoMeio(dir)) return null
  // commit feito a mao aqui ja perdeu o que nao chegou: sai da historia, e o que ele tinha de novo segue na pasta
  const semEle = git(dir, ['reset', '-q', '--soft', daNuvem(dir)])
  if (!semEle.ok) throw new Error(`uma junção ficou aberta nesta pasta. Resolver o conflito e rodar de novo. O Git disse: ${semEle.err}`)
  const lista = noGit(dir, 'index'), nova = lista + '-trazendo'
  aceitarCaminhoComprido(dir)
  // a trava de uma vez que cortaram no meio
  rmSync(nova + '.lock', { force: true })
  process.env.GIT_INDEX_FILE = nova
  try {
    const leu = git(dir, ['read-tree', 'HEAD']), nome = leu.err.match(/invalid path '(.+)'/)?.[1]
    if (!leu.ok) throw new Error(nome ? `o nome "${nome}" tem um sinal que o Windows não aceita, e por causa dele nada chega. Trocar esse nome no computador onde ele nasceu, esperar o backup de lá e baixar o projeto de novo, com outro nome de pasta` : leu.err)
    // sai com erro ate por achar arquivo que ja estava aqui: quem diz se faltou e a lista
    const veio = git(dir, ['checkout-index', '-a', '-q'], TRAZER_MS)
    const nomes = (args, ms) => {
      const r = git(dir, args, ms, true)
      if (!r.ok) throw new Error(r.err)
      return r.out.split('\0').filter(Boolean)
    }
    const falta = nomes(['ls-files', '-d', '-z'], CURTO_MS)
    if (falta.length) return { falta, motivo: veio.estourou ? '' : veio.err.split('\n')[0] }
    const mudados = nomes(['diff', '--name-only', '-z'], TRAZER_MS), cortados = mudados.filter(rel => veioCortado(dir, rel))
    if (cortados.length) {
      // quem so tirou o fim do arquivo cai aqui tambem
      for (const rel of cortados) cpSync(join(dir, rel), join(noGit(dir, 'sabinos-cortados'), rel))
      const volta = git(dir, ['checkout-index', '-f', '-q', '-z', '--stdin'], TRAZER_MS, true, cortados.join('\0') + '\0')
      if (!volta.ok) throw new Error(volta.err)
    }
    renameSync(nova, lista)
    writeFileSync(noGit(dir, INTEIRO), '')
    return { falta, cortados, ficaram: mudados.filter(rel => !cortados.includes(rel)) }
  } finally { delete process.env.GIT_INDEX_FILE }
}

// 5.54 (A3, achado 20): quanto o backup desta pasta esta atrasado, sem rede e sem commit (o
// /checar e o fim do /atualizar-kit mostram a linha). A idade vem do mtime mais velho do que o
// git status lista: a data do @{u} e a do ultimo envio e fica velha mesmo com arquivo sujo de hoje.
const IDADE_VERMELHA_MS = 24 * 60 * 60 * 1000

function haQuanto(ms) {
  const h = Math.floor(ms / 3600000)
  if (h < 1) return 'menos de 1 hora'
  if (h < 24) return `${h} ${h === 1 ? 'hora' : 'horas'}`
  const d = Math.floor(h / 24)
  return `${d} ${d === 1 ? 'dia' : 'dias'}`
}

export function idadeBackup(dir, agora = new Date()) {
  const so = (linha) => ({ foraDoBackup: 0, semSubir: 0, vermelho: true, linha })
  if (!git(dir, ['rev-parse', '--git-dir']).ok) return so(existsSync(join(dir, '.git')) ? 'Backup vermelho: o Git não abriu esta pasta, e nada sobe daqui.' : 'Backup vermelho: pasta sem git, o trabalho existe só neste computador.')
  if (git(dir, ['rev-parse', '--show-prefix']).out !== '') return so('Backup vermelho: esta pasta está dentro de outro repositório; o backup não roda aqui.')
  const temRemoto = git(dir, ['remote', 'get-url', 'origin']).ok
  const st = git(dir, ['-c', 'core.quotepath=false', 'status', '--porcelain', '-z', '--untracked-files=all', '--ignore-submodules=all'], 30000, true)
  // status que falha volta vazio: sem a guarda, viraria zero arquivos e "Backup em dia"
  if (!st.ok) return so('Backup vermelho: não deu pra conferir o que está fora do backup (o git status falhou).')
  const itens = st.out.split('\0').filter(Boolean)
  // ponteiro que o git da por em dia e tem arquivo so aqui
  itens.push(...ponteiros(dir).filter(rel => !itens.some(i => i.slice(3) === rel) && gitDeDentro(join(dir, rel))).map(rel => ' M ' + rel))
  let foraDoBackup = 0
  let maisVelho = Infinity
  for (let i = 0; i < itens.length; i++) {
    const rel = itens[i].slice(3)
    // renomeado e copiado trazem o nome antigo no item seguinte
    if (/[RC]/.test(itens[i].slice(0, 2))) i++
    foraDoBackup++
    // apagado nao tem mtime: conta, mas a idade fica com os outros
    try { maisVelho = Math.min(maisVelho, statSync(join(dir, rel)).mtimeMs) } catch {}
  }
  // so apagado fora do backup: sem mtime, a idade de reserva e a do commit do HEAD (o apagamento
  // nao subiu desde ele, entao e no maximo isso), senao a linha dizia "menos de 1 hora" pra sempre
  const soApagado = foraDoBackup > 0 && maisVelho === Infinity
  if (soApagado) maisVelho = (Number(git(dir, ['log', '-1', '--format=%ct', 'HEAD']).out) || 0) * 1000 || agora.getTime()
  const idade = maisVelho === Infinity ? 0 : Math.max(0, agora.getTime() - maisVelho)
  const upstream = temRemoto && git(dir, ['rev-parse', '--abbrev-ref', '@{u}']).ok
  const semSubir = upstream ? contar(dir, '@{u}..HEAD') : contar(dir, 'HEAD')
  let envio = 'nada enviado ainda'
  if (upstream) {
    const t = Number(git(dir, ['log', '-1', '--format=%ct', '@{u}']).out)
    if (t) { const c = carimbo(new Date(t * 1000)); envio = `último envio ${c.dia} ${c.hora}` }
  }
  const partes = []
  const qtos = `${foraDoBackup} ${foraDoBackup === 1 ? 'arquivo' : 'arquivos'}`
  if (soApagado) partes.push(`${qtos} ${foraDoBackup === 1 ? 'apagado' : 'apagados'} fora do backup, último commit há ${haQuanto(idade)}`)
  else if (foraDoBackup) partes.push(`${qtos} fora do backup, o mais velho mexido há ${haQuanto(idade)}`)
  if (semSubir) partes.push(`${semSubir} ${semSubir === 1 ? 'commit' : 'commits'} sem subir`)
  if (!temRemoto) partes.push('sem nuvem (sem remote), o trabalho existe só neste computador')
  else partes.push(envio)
  // sem upstream nada subiu ainda (inclusive remoto sem nenhum commit): nunca "em dia"
  const vermelho = !upstream || semSubir > 0 || (foraDoBackup > 0 && idade > IDADE_VERMELHA_MS)
  const titulo = vermelho ? 'Backup vermelho' : foraDoBackup ? 'Backup pendente' : 'Backup em dia'
  return { foraDoBackup, semSubir, vermelho, linha: `${titulo}: ${partes.join('; ')}.` }
}

// rodada 5.20 (decisao 9, N37): o Node entrega o import.meta.url com o atalho resolvido e o
// argv[1] do jeito que veio, entao com o projeto aberto por juncao ou link a guarda velha dava
// false e o backup nao rodava, calado. Os dois lados passam pelo realpathSync
function chamadoDireto() {
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])
  } catch {
    return false
  }
}

if (chamadoDireto()) {
  const dir = process.env.CLAUDE_PROJECT_DIR || process.cwd()
  if (process.argv[2] === '--conferir') {
    // /syncar: lista o que nao pode subir do que ja esta preparado, sem commitar nada.
    // Sai 1 quando acha, 2 quando nao conseguiu conferir, pra a skill nao seguir no automatico.
    try {
      if (parouNoMeio(dir)) throw new Error(NAO_CHEGOU)
      const r = conferirPreparados(dir)
      console.log(JSON.stringify(r, null, 1))
      process.exitCode = r.length ? 1 : 0
    } catch (e) { console.error(`erro: ${e.message}`); process.exitCode = 2 }
  } else if (process.argv[2] === '--idade') {
    // /checar e /atualizar-kit (5.54, A3): uma linha com o atraso do backup, sem rede e sem commit
    try {
      console.log(idadeBackup(process.argv[3] ? resolve(process.argv[3]) : dir).linha)
    } catch (e) { console.error(`erro: ${e.message}`); process.exitCode = 2 }
  } else if (process.argv[2] === '--trazer') {
    // /syncar e /setup (5.118): sai 1 enquanto faltar arquivo, pra rodar de novo
    try {
      const r = trazerResto(process.argv[3] ? resolve(process.argv[3]) : dir)
      const lista = l => l.slice(0, 20).join(', ') + (l.length > 20 ? ` e mais ${l.length - 20}` : ''), frase = (texto, l) => l.length ? `. ${texto}: ${lista(l)}` : ''
      console.log(!r ? 'Nada parou no meio aqui'
        : r.falta.length ? `Ainda falta: ${lista(r.falta)}. ${r.motivo ? `O Git parou em "${r.motivo}": resolver isso e rodar de novo` : 'Rodar de novo: ele continua de onde parou'}`
          : `Tudo aqui${frase('Tinham vindo cortados, e voltaram inteiros (a versão daqui ficou em .git/sabinos-cortados)', r.cortados)}${frase('Ficaram como estavam, porque mudaram neste computador', r.ficaram)}`)
      process.exitCode = r?.falta.length ? 1 : 0
    } catch (e) { console.error(`erro: ${e.message}`); process.exitCode = 2 }
  } else if (process.argv[2]) {
    // o Stop do Claude Code nunca passa argumento: argumento estranho e digitacao errada,
    // e digitacao errada nunca pode virar backup de verdade
    console.error(`opcao desconhecida: ${process.argv[2]} (as opcoes sao --conferir, --idade [pasta] e --trazer [pasta])`)
    process.exitCode = 3
  } else if (process.env.CLAUDE_CODE_REMOTE === 'true') {
    // 5.54 (A2): sessao na nuvem roda numa copia do repositorio fora do computador do aluno; o
    // backup de la commitaria e subiria pro branch da sessao, longe do /iniciar daqui
    process.exitCode = 0
  } else {
    try { autoSync(dir) } catch {}
    process.exitCode = 0
  }
}
