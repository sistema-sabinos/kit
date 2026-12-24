// Mapa do pacote do /conselho, antes de qualquer leitura: soma o tamanho dos textos, diz a faixa de custo
// do aviso e, pra cada arquivo grande, da o indice (titulo, linhas e tamanho). O papel recebe o arquivo
// inteiro e o indice: ninguem escolhe trecho por ele. So le e imprime, nunca grava nem mostra conteudo.
// Uso (da raiz do projeto ou da pasta-mae):
//   node .claude/skills/conselho/scripts/indice.mjs <arquivo> [<arquivo>...]
// Passar so os textos do pacote, um por um; pasta, .env e .mcp.json ficam fora da conta e saem avisados.
// Sai 0 com o mapa; 1 quando nenhum arquivo existe; 2 com uso errado.
import { existsSync, readFileSync, statSync, realpathSync } from 'node:fs'
import { resolve, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const LF = String.fromCharCode(10)
const KB = 1024
// medido em 25 reunioes de um projeto real (2026-12-10 a 2026-12-24): as 9 de ate 200 KB de texto gastaram ate
// 9 conversas normais, e as 16 acima, de 10 a 37
export const CORTE_KB = 200
// abaixo disto o papel le o arquivo numa vez so, e o indice nao ajuda
export const GRANDE_KB = 16

const fechado = nome => /^\.env/i.test(nome) || /^\.mcp\.json$/i.test(nome)

// a cerca de codigo fecha so com o mesmo sinal, no minimo do mesmo tamanho e sem texto depois; crase com outra
// crase na mesma linha e codigo solto, nao cerca
const CERCA = /^ {0,3}(`{3,}|~{3,})(.*)$/

// titulos de markdown com a faixa de linhas de cada um; # dentro de cerca de codigo nao e titulo
export function indice(texto) {
  const linhas = texto.split(/\r?\n/)
  if (linhas.at(-1) === '') linhas.pop()
  const partes = []
  let cerca = ''
  linhas.forEach((l, i) => {
    const c = CERCA.exec(l)
    if (c && !cerca && !(c[1][0] === '`' && c[2].includes('`'))) { cerca = c[1]; return }
    if (c && cerca && c[1][0] === cerca[0] && c[1].length >= cerca.length && !c[2].trim()) { cerca = ''; return }
    const m = cerca ? null : /^(#{1,3})\s+(.+?)\s*$/.exec(l)
    if (m) partes.push({ titulo: `${m[1]} ${m[2]}`, de: i + 1 })
  })
  partes.forEach((p, i) => {
    p.ate = (partes[i + 1]?.de ?? linhas.length + 1) - 1
    p.tamanho = Buffer.byteLength(linhas.slice(p.de - 1, p.ate).join(LF), 'utf8')
  })
  return { linhas: linhas.length, partes }
}

const kb = n => (n / KB).toLocaleString('pt-BR', { maximumFractionDigits: n < 10 * KB ? 1 : 0 })

export function rodar(args, { projeto = process.cwd() } = {}) {
  if (!args.length || args.some(a => a.startsWith('--'))) return { codigo: 2, stderr: 'uso: indice.mjs <arquivo> [<arquivo>...]' }
  let total = 0, quantos = 0
  const fora = [], mapa = []
  for (const a of new Set(args)) {
    const cheio = resolve(projeto, a)
    if (fechado(basename(cheio))) { fora.push(`fora: ${a} (arquivo de senha)`); continue }
    if (!existsSync(cheio)) { fora.push(`fora: ${a} (nao existe)`); continue }
    if (!statSync(cheio).isFile()) { fora.push(`fora: ${a} (pasta; passe os textos dela, um por um)`); continue }
    const buf = readFileSync(cheio)
    total += buf.length
    quantos++
    if (buf.length <= GRANDE_KB * KB) continue
    const { linhas, partes } = indice(buf.toString('utf8'))
    mapa.push(`${a}: ${linhas} linhas, ${kb(buf.length)} KB`)
    // com um titulo so (lista de decisoes, por exemplo) o indice nao diz onde esta nada
    if (partes.length < 2) mapa.push('  sem titulos que dividam: ler o comeco e o fim, e procurar o assunto no resto')
    else for (const p of partes) mapa.push(`  linhas ${p.de} a ${p.ate} (${kb(p.tamanho)} KB): ${p.titulo.length > 110 ? p.titulo.slice(0, 107) + '...' : p.titulo}`)
  }
  if (!quantos) return { codigo: 1, stdout: ['nenhum texto do pacote existe', ...fora].join(LF) }
  const faixa = total > CORTE_KB * KB ? 'grande' : 'pequena'
  return { codigo: 0, stdout: [`Faixa: ${faixa} (${quantos} textos, ${kb(total)} KB; o corte e ${CORTE_KB} KB)`, ...mapa, ...fora].join(LF) }
}

function chamadoDireto() {
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (chamadoDireto()) {
  const r = rodar(process.argv.slice(2))
  if (r.stdout) console.log(r.stdout)
  if (r.stderr) console.error(r.stderr)
  process.exitCode = r.codigo
}
