// Trava da hora do diario (5.90, C): a linha nova "- HH:MM, ..." do diario de hoje tem de trazer a
// hora do relogio, com folga de 5 minutos pra cada lado. Hora escrita de cabeca entrava invertida e
// a regra so em texto nao segurou. Node puro, sem IA, sem git e sem rede.
// PreToolUse de Edit, Write e MultiEdit, em bloco proprio do settings.json, sem onFailure e com
// timeout curto: sai 2 so quando acha a hora errada; erro, entrada que nao le ou arquivo que nao
// abre saem 0, porque esta trava nunca pode parar o trabalho por defeito dela.
// Confere so `_memoria/diario/<hoje>.md` e `<hoje>-<origem>.md`, com o hoje pela data local (a
// mesma do carimbo do auto-sync). Diario de dia passado passa livre: o /atualizar grava ali a
// marca de fechamento e o "dispensada" com a hora de agora.
// O hook monta o diario como vai ficar (Write: o conteudo; Edit e MultiEdit: as trocas aplicadas no
// arquivo atual, em sequencia) e compara linha a linha com o de agora. Linha que nao existia e
// conferida, menos a que so corrige uma linha que saiu: mesmo texto depois da hora (hora corrigida)
// ou mesma hora em minutos (texto corrigido). Fica de fora a gravacao pelo terminal (>>) e o Codex,
// que roda sem hooks.
import { readFileSync, realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const TOLERANCIA_MIN = 5
const RE_HORA = /^- (\d{1,2}):(\d{2}), (.*)$/

// copia de proposito do diaLocal e do RE_DIA do aviso-fechamento.mjs (o teste prova que concordam):
// importar de outro hook quebrava esta trava inteira quando o aluno mantinha um aviso antigo
const p2 = n => String(n).padStart(2, '0')
export function diaLocal(d = new Date()) {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
}
export const RE_DIA = /^(\d{4}-\d{2}-\d{2})(?:-([a-z0-9-]+))?\.md$/
export const horaLocal = (d = new Date()) => `${p2(d.getHours())}:${p2(d.getMinutes())}`

// nome do diario de hoje, ou null quando o caminho (ja resolvido) nao e `_memoria/diario/<hoje>[-origem].md`.
// No Windows a pasta e o nome nao diferenciam maiuscula, entao `_MEMORIA/DIARIO/<hoje>.MD` e o mesmo arquivo
export function diarioDeHoje(caminho, hoje, plataforma = process.platform) {
  const partes = String(caminho).split(/[\\/]+/)
  if (partes.length < 3) return null
  const win = plataforma === 'win32'
  const igual = (a, b) => (win ? a.toLowerCase() === b : a === b)
  if (!igual(partes.at(-3), '_memoria') || !igual(partes.at(-2), 'diario')) return null
  // no Windows o nome do arquivo tambem nao diferencia maiuscula: `2026-12-04.MD` e o diario
  const m = RE_DIA.exec(win ? partes.at(-1).toLowerCase() : partes.at(-1))
  return m && m[1] === hoje ? m[0] : null
}

const linhas = t => (typeof t === 'string' ? t.split(/\r?\n/).map(l => l.trim()) : [])

// o texto como fica depois de uma troca do Edit; null quando a troca nao acha o trecho (a Edit falha sozinha)
function trocar(texto, e) {
  const velho = typeof e?.old_string === 'string' ? e.old_string : null
  const novo = typeof e?.new_string === 'string' ? e.new_string : null
  if (velho === null || novo === null) return null
  if (velho === '') return texto === '' ? novo : null
  if (!texto.includes(velho)) return null
  return e.replace_all ? texto.split(velho).join(novo) : texto.replace(velho, () => novo)
}

// o diario como vai ficar depois da gravacao, ou null quando nao da pra saber
export function resultado(entrada, atual) {
  const ti = entrada.tool_input || {}
  if (entrada.tool_name === 'Write') return typeof ti.content === 'string' ? ti.content : null
  const edicoes = entrada.tool_name === 'Edit' ? [ti] : entrada.tool_name === 'MultiEdit' && Array.isArray(ti.edits) ? ti.edits : null
  if (!edicoes) return null
  let texto = atual
  for (const e of edicoes) { texto = trocar(texto, e); if (texto === null) return null }
  return texto
}

const ler = l => { const m = RE_HORA.exec(l); return m ? { min: Number(m[1]) * 60 + Number(m[2]), texto: m[3].trim() } : null }

const contar = ls => { const m = new Map(); for (const l of ls) m.set(l, (m.get(l) || 0) + 1); return m }
// cada ocorrencia a mais de uma linha em um lado que o outro nao tem
const aMais = (um, outro, quanto) => [...um].flatMap(([l, n]) => Array(Math.max(0, quanto(l, n, outro))).fill(l))

// linhas do depois que o antes nao tinha, contadas por ocorrencia (linha antiga duplicada e nova), tirando a
// correcao de uma linha que saiu
export function linhasNovas(antes, depois) {
  const a = contar(linhas(antes)), d = contar(linhas(depois))
  const novas = aMais(d, a, (l, n, doAntes) => n - (doAntes.get(l) || 0))
  const sairam = aMais(a, d, (l, n, doDepois) => n - (doDepois.get(l) || 0)).map(ler).filter(Boolean)
  const consumir = achar => { const i = sairam.findIndex(achar); if (i < 0) return false; sairam.splice(i, 1); return true }
  return novas.filter(l => {
    const n = ler(l)
    if (!n) return true
    return !(consumir(s => s.texto === n.texto) || consumir(s => s.min === n.min))
  })
}

// distancia em minutos entre a hora da linha e agora, pela volta do relogio (23:58 e 00:01 dao 3)
function distancia(min, agora) {
  const d = Math.abs(min - (agora.getHours() * 60 + agora.getMinutes()))
  return Math.min(d, 1440 - d)
}

// primeira linha nova com a hora fora da folga, ou null
export function horaErrada(novas, agora) {
  for (const l of novas) {
    const m = RE_HORA.exec(l)
    if (!m) continue
    const h = Number(m[1]), min = Number(m[2])
    if (h > 23 || min > 59 || distancia(h * 60 + min, agora) > TOLERANCIA_MIN) return l
  }
  return null
}

function lerSeExiste(caminho) {
  try { return readFileSync(caminho, 'utf8') } catch (e) { if (e.code === 'ENOENT') return ''; throw e }
}

// recado pro stderr quando barra, '' quando passa
export function julgar(entrada, agora = new Date(), env = process.env, plataforma = process.platform) {
  const ti = entrada?.tool_input
  if (!ti || typeof ti.file_path !== 'string') return ''
  const base = env.CLAUDE_PROJECT_DIR || entrada.cwd || process.cwd()
  const caminho = resolve(base, ti.file_path)
  if (!diarioDeHoje(caminho, diaLocal(agora), plataforma)) return ''
  const atual = lerSeExiste(caminho)
  const depois = resultado(entrada, atual)
  if (depois === null) return ''
  const errada = horaErrada(linhasNovas(atual, depois), agora)
  if (!errada) return ''
  const certa = horaLocal(agora)
  return `Barrada pela trava hora-diario, regra hora-errada: a linha "${errada.slice(0, 120)}" do diário de hoje não tem a hora de agora. Agora são ${certa}, regrave a linha com essa hora (a hora do diário vem do relógio, nunca da memória); pra corrigir a hora de uma linha antiga, mantenha o texto dela igual.\n`
}

function chamadoDireto() {
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)) } catch { return false }
}

if (chamadoDireto()) {
  let recado = ''
  try { recado = julgar(JSON.parse(readFileSync(0, 'utf8'))) } catch { recado = '' }
  if (recado) { process.stderr.write(recado); process.exitCode = 2 } else process.exitCode = 0
}
