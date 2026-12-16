#!/usr/bin/env node
// Revisor de outra empresa da /segunda-opiniao: manda o pacote pro Antigravity (agy, do Google), so pra ler.
// Uso: node .claude/skills/segunda-opiniao/scripts/outra-empresa.mjs --estado
//      node .claude/skills/segunda-opiniao/scripts/outra-empresa.mjs --revisar <pacote.md>
// --estado nao manda nada: diz se o agy esta ausente, deslogado, sem cota ou ligado.
// --revisar so roda com a permissao "enviar" da area revisor-outra-empresa no _contexto/autonomia.md, porque
// o texto vai pro Google e pode treinar o modelo. O agy nao le arquivo nenhum (tudo negado): a secao
// ARQUIVOS: do pacote lista um caminho por linha e o script embute o texto de cada um no pedido.
// Saida: 0 com a revisao no stdout; 1 recusa (permissao ou pacote); 2 o agy nao rodou (a revisao segue com o
// revisor daqui).
import { readFileSync, existsSync, statSync, realpathSync } from 'node:fs'
import { join, dirname, resolve, relative, sep, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lerAutonomia } from '../../conectar/scripts/lib/autonomia.mjs'
import { acharAgy, preVoo, revisarComAgy, executar, PISO_COTA, TETO_BYTES } from './lib/agy.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
export const RAIZ = resolve(AQUI, '..', '..', '..', '..')
export const AREA = 'revisor-outra-empresa'
// pasta e arquivo que nunca saem do computador, nem com permissao: o que o _modelo/.gitignore trata como
// chave ou sessao de login (achado da revisao interna da 5.98: a lista so tinha o .env e a sessao)
export const PROIBIDO = [
  /(^|\/)\.env[^/]*$/i, /(^|\/)\.secrets?(\/|$)/i, /(^|\/)secrets(\/|$)/i, /totp[^/]*\.json$/i,
  /(^|\/)dados\/sessao(\/|$)/i, /(^|\/)dados\/chrome-perfil(\/|$)/i, /(^|\/)dados\/chrome-leitura(\/|$)/i,
  /(^|\/)dados\/navegador-saida(\/|$)/i, /(^|\/)dados\/ml-salvo(\/|$)/i, /(^|\/)\.playwright-mcp(\/|$)/i,
  /(^|\/)\.auth(\/|$)/i, /storage-state[^/]*\.json$/i, /\.har$/i, /(^|\/)\.git(\/|$)/i,
  // 5.101 (Bloco D): a conversa de cliente que o /atendimento guarda, e a conta do banco do /extrato, que
  // faltava aqui desde a 5.100 (conserto)
  /(^|\/)dados\/privado(\/|$)/i, /(^|\/)dados\/extrato(\/|$)/i,
  // e a conversa exportada do WhatsApp com o nome que o app da, arquivo, .zip ou pasta (achado da comum no Bloco D)
  /(^|\/)(_chat\.txt$|conversa do whatsapp com |whatsapp chat - |whatsapp chat with )/i,
]

// caminho relativo ao projeto que sai dele: vazio, subindo ("..") ou absoluto, que e o que o relative devolve
// quando o arquivo esta em outro disco do Windows (achado do Antigravity na 5.98). O modulo de caminho entra
// como parametro pra o teste provar a regra do Windows em qualquer maquina
export const foraDoProjeto = (rel, caminho = { isAbsolute }) => !rel || rel.startsWith('..') || caminho.isAbsolute(rel)

export function temPermissao(raiz = RAIZ) {
  const arq = join(raiz, '_contexto', 'autonomia.md')
  if (!existsSync(arq)) return false
  const { areas } = lerAutonomia(readFileSync(arq, 'utf8'))
  return Boolean(areas[AREA]?.pode?.includes('enviar'))
}

// caminhos da secao ARQUIVOS: ate a primeira linha em branco. Aceita citacao ("> "), negrito, item de lista,
// crase e a lista na mesma linha separada por virgula (o molde do revisor traz "> ARQUIVOS: ..."; achado da
// revisao interna da 5.98: so a forma em lista na linha de baixo era lida, e o resto saia vazio e calado)
// Toda secao ARQUIVOS: do pacote conta, nao so a primeira: o molde do revisor copiado no pacote traz
// "> ARQUIVOS: ..." antes da secao de verdade, e a lista real sumia calada (achado do Antigravity na 5.98)
export function caminhosDoPacote(texto) {
  const linhas = String(texto).split(/\r?\n/).map(l => l.replace(/^\s*>\s?/, ''))
  const cabeca = /^\s*(\*\*)?ARQUIVOS(\*\*)?\s*:(\*\*)?/i
  const limpar = (s) => s.trim().replace(/^[-*]\s+/, '').replace(/^`|`$/g, '').trim()
  const out = []
  linhas.forEach((l, i) => {
    if (!cabeca.test(l)) return
    out.push(...l.replace(cabeca, '').split(',').map(limpar))
    for (const seguinte of linhas.slice(i + 1)) {
      if (!seguinte.trim() || cabeca.test(seguinte)) break
      out.push(...seguinte.split(',').map(limpar))
    }
  })
  return [...new Set(out.filter(c => c && !/^\.{3}$|^…$/.test(c)))]
}

// o pacote com o texto de cada arquivo embutido; recusa (lanca) caminho fora do projeto ou proibido
export function montarPacote(texto, raiz = RAIZ) {
  const partes = [String(texto)]
  // realpathSync.native devolve o nome longo no Windows; a versao JS deixava o nome curto (ENV~1) passar
  // pelo filtro do .env (achado da revisao interna da 5.98). Nome curto escrito no pacote recusa de saida
  const base = realpathSync.native(raiz)
  const fora = (r) => foraDoProjeto(r)
  for (const c of caminhosDoPacote(texto)) {
    const abs = resolve(raiz, c)
    // o caminho pedido, relativo ao projeto do jeito que foi escrito: passa pela lista (juncao "dados/sessao" que
    // aponta pra pasta limpa, achado da comum do Codex na 5.98) e pela recusa de nome curto, tambem no absoluto
    // (nome curto com juncao, achado do Antigravity na 5.98)
    const pedido = relative(resolve(raiz), abs).split(sep).join('/')
    if (/~\d/.test(pedido)) throw new Error(`nome curto do Windows nao vale no pacote, use o nome inteiro: ${c}`)
    if (!existsSync(abs)) throw new Error(`arquivo do pacote nao existe: ${c}`)
    const real = realpathSync.native(abs)
    const rel = relative(base, real)
    // em outro disco o relative devolve o caminho absoluto, sem ".." (achado do Antigravity na 5.98)
    if (fora(rel) || fora(pedido) || resolve(base, rel) !== real) throw new Error(`arquivo fora do projeto nao vai pro revisor: ${c}`)
    const barra = rel.split(sep).join('/')
    if (PROIBIDO.some(p => p.test(barra) || p.test(pedido))) throw new Error(`arquivo de chave, sessao, perfil do Chrome, dado de cliente ou do banco nunca vai pro revisor: ${c}`)
    if (!statSync(real).isFile()) throw new Error(`no pacote vai arquivo, nao pasta: ${c}`)
    partes.push(`=== arquivo: ${barra} ===`, readFileSync(real, 'utf8'))
  }
  return partes.join('\n')
}

export async function estado({ agy = acharAgy(), rodar = executar, env = process.env } = {}) {
  if (!agy) return { estado: 'ausente', linha: 'ausente: o Antigravity nao esta instalado (opcional; liga pelo /conectar)' }
  const p = await preVoo({ agy, rodar, env })
  if (!p.ok) return { estado: 'deslogado', linha: `deslogado: ${p.motivo} (o login e um clique, pelo /conectar)` }
  const pct = Math.round(p.fracao * 100)
  if (p.fracao < PISO_COTA) return { estado: 'sem-cota', linha: `sem cota: sobram ${pct}% da cota da semana` }
  return { estado: 'ligado', linha: `ligado: sobram ${pct}% da cota da semana` }
}

export async function revisarPacote({ arquivo, raiz = RAIZ, ...resto }) {
  if (!temPermissao(raiz)) return { codigo: 1, saida: `Recusado: falta a permissao "enviar" da area ${AREA} no _contexto/autonomia.md. O texto vai pro Google e pode treinar o modelo: pergunte antes e grave o sim.` }
  let pacote
  try {
    // o proprio arquivo do pacote passa pela mesma lista (passar o .env como pacote mandaria ele inteiro)
    const barra = realpathSync.native(resolve(arquivo)).split(sep).join('/')
    // o caminho pedido tambem, como nos da secao ARQUIVOS: (achado da final do Codex na 5.98: juncao no pacote)
    const pedido = resolve(arquivo).split(sep).join('/')
    // e o nome curto dentro do projeto, como na secao ARQUIVOS: (segunda volta da final do Codex na 5.98)
    const dentro = relative(resolve(raiz), resolve(arquivo))
    if (!dentro.startsWith('..') && !isAbsolute(dentro) && /~\d/.test(dentro)) throw new Error(`nome curto do Windows nao vale no pacote, use o nome inteiro: ${arquivo}`)
    if (PROIBIDO.some(p => p.test(barra) || p.test(pedido))) throw new Error(`o pacote nao pode ser arquivo de chave, sessao, perfil do Chrome, dado de cliente ou do banco: ${arquivo}`)
    pacote = montarPacote(readFileSync(resolve(arquivo), 'utf8'), raiz)
  } catch (e) { return { codigo: 1, saida: `Recusado: ${e.message}` } }
  const r = await revisarComAgy({ pacote, ...resto })
  if (!r.verde) return { codigo: 2, saida: `Revisor de outra empresa: nao rodou (${r.motivo}). A revisao segue com o revisor daqui.` }
  const cota = r.fracaoDepois == null ? '' : `, sobram ${Math.round(r.fracaoDepois * 100)}% da cota da semana`
  return { codigo: 0, saida: `${r.resposta}\n\n[revisor de outra empresa: ${r.modelo}${cota}]` }
}

function chamadoDireto() {
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (chamadoDireto()) {
  const [op, arquivo] = process.argv.slice(2)
  if (op === '--estado') console.log((await estado()).linha)
  else if (op === '--revisar' && arquivo) {
    const r = await revisarPacote({ arquivo })
    console.log(r.saida)
    process.exitCode = r.codigo
  } else {
    console.error(`uso: --estado | --revisar <pacote.md> (pacote ate ${TETO_BYTES} bytes ja com os arquivos)`)
    process.exitCode = 1
  }
}
