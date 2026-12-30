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
// Sai sempre com codigo 0: hook de Stop que falha nao pode travar a conversa.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, rmSync, mkdirSync, readdirSync, statSync, realpathSync } from 'node:fs'
import { join, basename, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REDE_MS = 60000
// GitHub avisa acima de 50 MiB e recusa acima de 100 MiB (docs.github.com, "About large
// files on GitHub", conferido em 2026-10-05). Segura no aviso: o que entra no historico
// nao sai mais, e um so arquivo recusado trava todo envio seguinte.
const LIMITE_BYTES = 50 * 1024 * 1024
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
  ['chave do Google', /\bAIza[A-Za-z0-9_-]{35}/],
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
function git(dir, args, ms = 30000, cru = false) {
  // LC_ALL=C e GIT_TERMINAL_PROMPT=0: mensagem sempre igual e nunca um prompt de senha
  // esperando quem nao esta olhando o terminal
  const r = spawnSync('git', ['-C', dir, ...args], {
    encoding: 'utf8', timeout: ms, windowsHide: true,
    // GCM_INTERACTIVE: "To disable interactivity set this to false or 0" (Git Credential
    // Manager, github.com/git-ecosystem/git-credential-manager/blob/main/docs/environment.md,
    // conferido em 2026-10-05): sem janela de login vinda de hook sem ninguem olhando
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'false', LC_ALL: 'C' },
  })
  const err = (r.stderr || '').trim() || (r.error ? r.error.message : '')
  return { ok: r.status === 0, out: cru ? (r.stdout || '') : (r.stdout || '').trim(), err }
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

const MOTIVO_ENV = 'é o arquivo das chaves (.env)'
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

// O que esta preparado (git add) e nao pode subir: cara de chave ou acima do limite.
// So lista; o /syncar manual usa isto pela linha de comando (--conferir).
export function conferirPreparados(dir, limite = LIMITE_BYTES) {
  const lista = git(dir, ['-c', 'core.quotepath=false', 'diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR'], 30000, true)
  // sem git, ou o git falhou: nunca devolver lista vazia, que pareceria "nada a segurar"
  if (!lista.ok) throw new Error(`nao consegui listar o que esta preparado: ${lista.err || 'pasta sem git'}`)
  const preparados = lista.out.split('\0').filter(Boolean)
  const segurados = []
  for (const rel of preparados) {
    let st
    try { st = statSync(join(dir, rel)) } catch { continue }
    if (st.size > limite) { segurados.push({ rel, motivo: `passa de ${Math.round(limite / 1024 / 1024)} MB` }); continue }
    // 5.59 (A): .env preparado (ja rastreado, ou o .gitignore deixou passar) se segura pelo
    // nome, sem ler: a varredura nao reconhece toda chave. Nome exato: o .envrc e qualquer
    // outro que so comeca com .env passa pela varredura como os outros. O .env.example sobe e
    // e onde chave de verdade costuma ficar esquecida; teste traz chave falsa de proposito.
    // Texto de qualquer tamanho abaixo do limite e lido: so o que mudou passa por aqui.
    const nome = basename(rel)
    if (ehArquivoDeChave(nome)) { segurados.push({ rel, motivo: MOTIVO_ENV }); continue }
    if (ehDadoDoBanco(rel)) { segurados.push({ rel, motivo: MOTIVO_BANCO }); continue }
    if (ehDadoPrivado(rel)) { segurados.push({ rel, motivo: MOTIVO_PRIVADO }); continue }
    if (rel.endsWith('.test.mjs')) continue
    let buf
    try { buf = readFileSync(join(dir, rel)) } catch { continue }
    // o ">" do PowerShell antigo grava texto em UTF-16, que tem um zero em cada letra e parecia binario
    const utf16 = buf[0] === 0xff && buf[1] === 0xfe
    if (!utf16 && buf.subarray(0, 8000).includes(0)) continue
    let achou = null
    for (const linha of buf.toString(utf16 ? 'utf16le' : 'utf8').split(/\r?\n/)) if ((achou = caraDeChave(linha))) break
    if (achou) segurados.push({ rel, motivo: `tem cara de ${achou}` })
  }
  return segurados
}

// Tira do commit o que nao pode subir. O arquivo continua no disco, intacto; so fica
// fora do backup ate a pessoa resolver.
function segurar(dir, limite) {
  const segurados = conferirPreparados(dir, limite)
  for (const s of segurados) git(dir, ['reset', '-q', '--', s.rel])
  return segurados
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
  const regra = s => (s.motivo.startsWith('passa de ') ? 'arquivo-grande' : s.motivo === MOTIVO_ENV ? 'arquivo-de-chave' : s.motivo === MOTIVO_BANCO ? 'dado-do-banco' : s.motivo === MOTIVO_PRIVADO ? 'dado-privado' : 'cara-de-chave')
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

// Envio que falhou sem ser conflito. Sem internet e passageiro: so vira aviso depois de
// um dia, e o commit sobe sozinho na primeira resposta com rede.
function falhaDeEnvio(dir, agora, dia, hora, err) {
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

// Devolve o que aconteceu, pra teste e pra quem chamar: sem-repo, fora-do-repo, sem-remoto,
// ocupado, em-andamento, sem-gitignore, nada, enviado, puxado-e-enviado, parado (conflito),
// sem-internet ou falhou.
// conferirSegredo entra por parametro so pro teste do git que nao responde
export function autoSync(dir, agora = new Date(), { limiteBytes = LIMITE_BYTES, conferirSegredo = segredoForaDoBackup } = {}) {
  if (!git(dir, ['rev-parse', '--git-dir']).ok) return 'sem-repo'
  // pasta que e pedaco de um repositorio de fora: o add -A e o push seriam do repositorio
  // de cima, com o trabalho de outra pessoa junto (5.7, D.2)
  if (git(dir, ['rev-parse', '--show-prefix']).out !== '') return 'fora-do-repo'
  if (!git(dir, ['remote', 'get-url', 'origin']).ok) return 'sem-remoto'
  const trava = travar(dir, agora)
  if (!trava) return 'ocupado'
  try { return rodada(dir, agora, limiteBytes, conferirSegredo) } finally { rmSync(trava, { recursive: true, force: true }) }
}

function rodada(dir, agora, limiteBytes, conferirSegredo) {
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

  git(dir, ['add', '-A'])
  const recado = avisarSegurados(dir, origem, dia, segurar(dir, limiteBytes))
  // o recado acabou de ser escrito ou apagado: entra no mesmo commit onde nao e ignorado.
  // So ele, pelo nome: a pasta inteira devolveria ao commit o que o segurar tirou.
  if (recado) git(dir, ['add', '-A', '--', recado])
  let commitou = false
  if (!git(dir, ['diff', '--staged', '--quiet']).ok) {
    const c = git(dir, ['commit', '-q', '-m', `auto-sync ${origem}: ${dia} ${hora}`])
    if (!c.ok) { marcarFalha(dir, dia, hora, ['Erro do git no commit:', c.err]); return 'falhou' }
    commitou = true
  }
  const temUpstream = git(dir, ['rev-parse', '--abbrev-ref', '@{u}']).ok
  // commit que ficou pra tras numa falha anterior tambem sobe, mesmo sem mudanca nova
  if (!(temUpstream ? contar(dir, '@{u}..HEAD') > 0 : commitou)) {
    // tudo ja esta no GitHub: aviso de falha antigo nao vale mais
    if (temUpstream) enviouTudo(dir)
    return 'nada'
  }

  let envio = git(dir, ['push', '--quiet'], REDE_MS)
  if (envio.ok) { enviouTudo(dir); return 'enviado' }

  // Recusa sem forcar so acontece quando o outro lado mandou antes. Confere pelo historico,
  // nunca pela mensagem, que muda com a versao do git e com o servidor.
  if (temUpstream && git(dir, ['fetch', '--quiet'], REDE_MS).ok && contar(dir, 'HEAD..@{u}') > 0) {
    // Arquivo segurado que o outro lado tambem mudou: juntar por cima dele deixaria marca de
    // conflito dentro do arquivo da pessoa. Para como conflito e o /syncar resolve junto.
    const nomes = args => git(dir, ['-c', 'core.quotepath=false', 'diff', '--name-only', '-z', ...args], 30000, true).out.split('\0').filter(Boolean)
    const chegando = nomes(['HEAD...@{u}'])
    const cruzados = nomes([]).filter(f => chegando.includes(f))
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
    envio = git(dir, ['push', '--quiet'], REDE_MS)
    if (envio.ok) { enviouTudo(dir); return 'puxado-e-enviado' }
  }
  return falhaDeEnvio(dir, agora, dia, hora, envio.err)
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
  if (!git(dir, ['rev-parse', '--git-dir']).ok) return so('Backup vermelho: pasta sem git, o trabalho existe só neste computador.')
  if (git(dir, ['rev-parse', '--show-prefix']).out !== '') return so('Backup vermelho: esta pasta está dentro de outro repositório; o backup não roda aqui.')
  const temRemoto = git(dir, ['remote', 'get-url', 'origin']).ok
  const st = git(dir, ['-c', 'core.quotepath=false', 'status', '--porcelain', '-z', '--untracked-files=all'], 30000, true)
  // status que falha volta vazio: sem a guarda, viraria zero arquivos e "Backup em dia"
  if (!st.ok) return so('Backup vermelho: não deu pra conferir o que está fora do backup (o git status falhou).')
  const itens = st.out.split('\0').filter(Boolean)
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
      const r = conferirPreparados(dir)
      console.log(JSON.stringify(r, null, 1))
      process.exitCode = r.length ? 1 : 0
    } catch (e) { console.error(`erro: ${e.message}`); process.exitCode = 2 }
  } else if (process.argv[2] === '--idade') {
    // /checar e /atualizar-kit (5.54, A3): uma linha com o atraso do backup, sem rede e sem commit
    try {
      console.log(idadeBackup(process.argv[3] ? resolve(process.argv[3]) : dir).linha)
    } catch (e) { console.error(`erro: ${e.message}`); process.exitCode = 2 }
  } else if (process.argv[2]) {
    // o Stop do Claude Code nunca passa argumento: argumento estranho e digitacao errada,
    // e digitacao errada nunca pode virar backup de verdade
    console.error(`opcao desconhecida: ${process.argv[2]} (as opcoes sao --conferir e --idade [pasta])`)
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
