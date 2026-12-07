// Trava do heredoc com barra invertida (5.92, E; pedido do Projeto-05 de 2026-12-06): texto passado
// por heredoc ou por -c/-e pro python ou node com barra invertida solta vira caractere de controle no
// arquivo (a barra antes do f num caminho de drive virou form feed). A regra so em texto falhou 3 vezes, entao virou trava.
// Node puro, sem IA, sem git e sem rede. PreToolUse do Bash, em bloco proprio do settings.json, sem
// onFailure e com timeout curto: sai 2 so quando acha o problema; entrada que nao le ou erro saem 0,
// porque esta trava nunca pode parar o trabalho por defeito dela.
// Olha so o corpo do heredoc (<<, sem aspas lido como o bash entrega) e a palavra do <<< dados a python
// (com versao), py ou node (com pasta, .exe, env, time, timeout, nice, nohup, command, exec ou palavra do
// shell como do e then na frente) e o codigo do -c (solto, junto, -Ic, ou colado, -c'...') ou do -e, --eval, -p; o que vem depois do codigo e argv do programa. Barra caminho de drive com barra simples (E:\ seguido de algo que nao e outra
// barra) e \f, \v ou \a soltos. Nao barra \n, \t, \r, \d, \s, \b nem nada em regex do JS ou string crua do python: trava larga demais
// barra uso legitimo e acaba desligada. Fica de fora o Codex, que roda sem hooks.
import { readFileSync } from 'node:fs'

const PROGRAMAS = new Set(['python', 'python3', 'py', 'node'])
// a letra do drive sozinha: id:\d numa regex tem letra antes e passa (revisao interna da 5.92)
const RE_DRIVE = /(?<![A-Za-z0-9_])[A-Za-z]:\\(?!\\)/
// a palavra que traz o codigo logo depois: node -e, --eval, -p, --print, -pe; python -c, solto ou
// junto de flag sem argumento (-Ic, -Bc)
const RE_FLAG_NODE = /^(?:-e|--eval|-p|--print|-pe|-ep)$/
// todas as ocorrencias, pra pular as que caem em string crua do python (Codex final da 5.92)
const RE_DRIVES = new RegExp(RE_DRIVE.source, 'g')
// opcao que leva valor na palavra seguinte: o valor nao e o script (Codex final da 5.92)
const VALOR_NODE = new Set(['-r', '--require', '--import', '--loader', '--experimental-loader', '-C', '--conditions', '--input-type', '--env-file', '--title'])
const RE_VALOR_PYTHON = /^-[bBdEhiIOqsSuvx]*[WX]$/
// python -m modulo: o resto e argv do modulo, como depois do script
const RE_MODULO_PYTHON = /^-[bBdEhiIOqsSuvx]*m/
// redirecionamento (2>&1, >log, >>log, 2>/dev/null, <in, &>arq): quantas palavras ocupa, 0 se nao e;
// sem alvo colado, o alvo e a palavra seguinte (Codex final da 5.92)
const RE_REDIR = /^[0-9]*(?:&>>?|>&|<&|>>|>[|]|<>|>|<)/
const redir = (palavras, k) => { const m = RE_REDIR.exec(palavras[k]); return m ? (palavras[k].length === m[0].length ? 2 : 1) : 0 }
// o codigo pode vir colado ao -c (python -c'print(1)'); o node recusa o -e colado (bad option)
const RE_FLAG_PYTHON = /^-[bBdEhiIOqsSuvx]*c([^]*)$/
// barra em numero impar antes da letra: \\f e barra escapada seguida de f, texto comum
const RE_CONTROLE = /(?<!\\)(?:\\\\)*\\[fva]/g
// palavra depois da qual a barra abre regex no JS, e nao divisao
const PALAVRAS_REGEX = new Set(['return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'instanceof', 'yield', 'await'])
const ID = /[A-Za-z0-9_$]/

// fim de uma string que abre em i (aspas simples, duplas, crase ou tripla do python); a barra
// pula o caractere seguinte, tambem na string crua, onde ela segura a aspa
function fimString(t, i, tripla) {
  const q = t[i]
  i += tripla ? 3 : 1
  while (i < t.length) {
    if (t[i] === '\\') { i += 2; continue }
    if (tripla ? t.startsWith(q.repeat(3), i) : t[i] === q) return i + (tripla ? 3 : 1)
    if (!tripla && q !== '`' && t[i] === '\n') return i
    i++
  }
  return t.length
}

// Trechos onde a barra antes de f, v ou a nao vira caractere de controle (revisao do Codex comum
// da 5.92): literal de regex no JS e string crua no python (r, R, rb, br, rf, fr, triplas).
function livresJs(t) {
  const livres = []
  let antes = ''
  let ultima = ''
  let i = 0
  while (i < t.length) {
    const c = t[i]
    if (c === '/' && t[i + 1] === '/') { const f = t.indexOf('\n', i); i = f === -1 ? t.length : f; continue }
    if (c === '/' && t[i + 1] === '*') { const f = t.indexOf('*/', i + 2); i = f === -1 ? t.length : f + 2; continue }
    if (c === '"' || c === "'" || c === '`') { i = fimString(t, i, false); antes = c; ultima = ''; continue }
    if (ID.test(c)) {
      const ini = i
      while (i < t.length && ID.test(t[i])) i++
      ultima = t.slice(ini, i)
      antes = 'a'
      continue
    }
    if (c === '/') {
      const regex = antes === '' || '(,=:[!&|?{};+-*%<>~^'.includes(antes) || (antes === 'a' && PALAVRAS_REGEX.has(ultima))
      if (regex) {
        const ini = i++
        let classe = false
        while (i < t.length && t[i] !== '\n') {
          if (t[i] === '\\') i++
          else if (t[i] === '[') classe = true
          else if (t[i] === ']') classe = false
          else if (t[i] === '/' && !classe) break
          i++
        }
        livres.push([ini, i])
        i++
        antes = ')'
        ultima = ''
        continue
      }
    }
    if (!/\s/.test(c)) { antes = c; ultima = '' }
    i++
  }
  return livres
}

function livresPy(t) {
  const livres = []
  let i = 0
  while (i < t.length) {
    const c = t[i]
    if (c === '#') { const f = t.indexOf('\n', i); i = f === -1 ? t.length : f; continue }
    let cru = false
    if (ID.test(c)) {
      const ini = i
      while (i < t.length && ID.test(t[i])) i++
      if (t[i] !== '"' && t[i] !== "'") continue
      cru = /^(?:[rR][bBfF]?|[bBfF][rR])$/.test(t.slice(ini, i))
    } else if (c !== '"' && c !== "'") { i++; continue }
    const ini = i
    i = fimString(t, i, t.startsWith(t[i].repeat(3), i))
    if (cru) livres.push([ini, i])
  }
  return livres
}

// a barra solta fora dos trechos livres, ou null
function controle(t, node) {
  const livre = node ? livresJs(t) : livresPy(t)
  for (const m of t.matchAll(RE_CONTROLE)) {
    const pos = m.index + m[0].length - 2
    if (!livre.some(([a, b]) => pos >= a && pos < b)) return m[0].slice(-2)
  }
  return null
}

// o programa da palavra, sem pasta, sem .exe e sem diferenciar maiuscula
const programa = palavra => palavra.split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, '')

// python com versao (python3.12, python2.7) e o mesmo programa (segunda volta da 5.92)
const nome = palavra => programa(palavra).replace(/^python[0-9.]+$/, 'python')
// palavra do shell depois da qual vem o comando (segunda volta da 5.92)
const PALAVRAS_SHELL = new Set(['do', 'then', 'else', 'elif', '!', '{', '(', 'if', 'while', 'until'])
// prefixo que roda o comando seguinte, com as opcoes dele que levam valor; o timeout leva ainda a duracao
const PREFIXOS = { time: ['-o', '-f', '--output', '--format'], timeout: ['-k', '-s', '--kill-after', '--signal'], nice: ['-n', '--adjustment'], nohup: [], command: [], exec: ['-a'] }

// Le o comando como o bash: palavras sem as aspas, comandos partidos por ; & | ( ) e quebra de linha,
// o corpo de cada heredoc e a palavra do here-string (<<<) presos ao comando que os recebe.
export function ler(texto) {
  const comandos = []
  let atual = { palavras: [], corpos: [] }
  let palavra = null
  let pendentes = []
  // a palavra seguinte ao <<< vai pra entrada do programa, como o corpo do heredoc
  let aqui = false
  const fechaPalavra = () => { if (palavra !== null) { (aqui ? atual.corpos : atual.palavras).push(palavra); aqui = false } palavra = null }
  const fechaComando = () => { fechaPalavra(); if (atual.palavras.length) comandos.push(atual); atual = { palavras: [], corpos: [] } }
  const s = String(texto)
  let i = 0
  while (i < s.length) {
    const c = s[i]
    if (c === '\n') {
      const donos = pendentes
      pendentes = []
      fechaComando()
      i++
      // os corpos vem em ordem, um depois do outro, cada um ate a linha do delimitador
      for (const h of donos) {
        const linhas = []
        while (i < s.length) {
          const fim = s.indexOf('\n', i)
          const linha = s.slice(i, fim === -1 ? s.length : fim)
          i = fim === -1 ? s.length : fim + 1
          if ((h.tira ? linha.replace(/^\t+/, '') : linha) === h.fim) break
          linhas.push(linha)
        }
        // delimitador sem aspas: o bash tira a barra antes de barra, $, crase e quebra de linha,
        // e o programa recebe barra simples onde o comando tinha dupla
        const corpo = linhas.join('\n')
        h.dono.corpos.push(h.cru ? corpo : corpo.replace(/\\([\\$`\n])/g, (_, x) => (x === '\n' ? '' : x)))
      }
      continue
    }
    if (c === ' ' || c === '\t') { fechaPalavra(); i++; continue }
    // o & de redirecionamento (2>&1, >&2, <&0, &>arq) e parte da palavra, nao separa comando
    if (c === '&' && (s[i - 1] === '>' || s[i - 1] === '<' || s[i + 1] === '>')) { palavra = (palavra ?? '') + c; i++; continue }
    if (';&|()'.includes(c)) { fechaComando(); i++; continue }
    if (c === '#' && palavra === null) { while (i < s.length && s[i] !== '\n') i++; continue }
    // here-string (<<<): a palavra seguinte, sem as aspas, e a entrada do comando, sem corpo nas linhas de baixo
    if (c === '<' && s[i + 1] === '<' && s[i + 2] === '<') { fechaPalavra(); aqui = true; i += 3; continue }
    if (c === '<' && s[i + 1] === '<') {
      fechaPalavra()
      i += 2
      const tira = s[i] === '-'
      if (tira) i++
      while (s[i] === ' ' || s[i] === '\t') i++
      let fim = ''
      let cru = false
      while (i < s.length && !' \t\n;&|()<>'.includes(s[i])) {
        if (s[i] === "'" || s[i] === '"') {
          const q = s[i]
          const j = s.indexOf(q, i + 1)
          if (j === -1) throw new Error('aspas sem fecho')
          fim += s.slice(i + 1, j)
          cru = true
          i = j + 1
        } else if (s[i] === '\\') { fim += s[i + 1] ?? ''; cru = true; i += 2 } else fim += s[i++]
      }
      pendentes.push({ dono: atual, fim, tira, cru })
      continue
    }
    if (c === "'") {
      const j = s.indexOf("'", i + 1)
      if (j === -1) throw new Error('aspas sem fecho')
      palavra = (palavra ?? '') + s.slice(i + 1, j)
      i = j + 1
      continue
    }
    if (c === '"') {
      let v = ''
      i++
      while (i < s.length && s[i] !== '"') {
        if (s[i] === '\\' && '$`"\\\n'.includes(s[i + 1] ?? '')) { if (s[i + 1] !== '\n') v += s[i + 1]; i += 2 } else v += s[i++]
      }
      if (i >= s.length) throw new Error('aspas sem fecho')
      palavra = (palavra ?? '') + v
      i++
      continue
    }
    if (c === '\\') {
      if (s[i + 1] !== '\n') palavra = (palavra ?? '') + (s[i + 1] ?? '')
      i += 2
      continue
    }
    palavra = (palavra ?? '') + c
    i++
  }
  fechaComando()
  return comandos
}

// o trecho que barra, ou null
export function achar(comando) {
  for (const { palavras, corpos } of ler(comando)) {
    const atribuicao = p => /^[A-Za-z_][A-Za-z0-9_]*=/.test(p)
    // variavel, palavra do shell, env e prefixo na frente: pula ate o programa, em qualquer ordem
    let k = 0
    for (let antes = -1; antes !== k;) {
      antes = k
      while (k < palavras.length && atribuicao(palavras[k])) k++
      while (k < palavras.length && redir(palavras, k)) k += redir(palavras, k)
      while (k < palavras.length && PALAVRAS_SHELL.has(palavras[k])) k++
      const prog = k < palavras.length ? nome(palavras[k]) : ''
      if (prog === 'env') {
        k++
        while (k < palavras.length && (palavras[k].startsWith('-') || atribuicao(palavras[k]))) k++
      } else if (Object.hasOwn(PREFIXOS, prog)) {
        k++
        while (k < palavras.length && palavras[k].startsWith('-')) k += PREFIXOS[prog].includes(palavras[k]) ? 2 : 1
        if (prog === 'timeout') k++
      }
    }
    if (k >= palavras.length || !PROGRAMAS.has(nome(palavras[k]))) continue
    const node = nome(palavras[k]) === 'node'
    const flag = node ? RE_FLAG_NODE : RE_FLAG_PYTHON
    // o heredoc so e codigo quando o programa le o codigo da entrada: com -c, -e, script ou -m ele e dado
    // lido pelo programa e guarda a barra (Codex final da 5.92, volta 2)
    const textos = []
    let codigo = false
    let achou = false
    for (let j = k + 1; j < palavras.length; j++) {
      const p = palavras[j]
      const r = redir(palavras, j)
      if (r) { j += r - 1; continue }
      // -- encerra as opcoes; depois do primeiro codigo o python passa o resto ao programa, e o node
      // segue lendo opcao (o ultimo -e vale) ate o primeiro argumento que nao e opcao (revisao do Codex comum)
      if (p === '--' || (achou && (!node || !p.startsWith('-')))) break
      const igual = /^--(?:eval|print)=/.exec(p)
      const m = flag.exec(p)
      if (igual && node) textos.push(p.slice(igual[0].length))
      else if (m && m[1]) textos.push(m[1])
      else if (m && j < palavras.length - 1) textos.push(palavras[++j])
      // o primeiro posicional (o script, ou o - da entrada) e o -m do python encerram as opcoes:
      // o resto e argv do script (Codex final da 5.92). A lista de opcao com valor nunca fica completa:
      // palavra solta so e script com cara de script (extensao ou pasta) e sem opcao longa sem = logo
      // antes, que pode ser o dono dela (--disable-warning X, --check-hash-based-pycs default); na
      // duvida segue lendo, e o -e ou o -c depois barra (verificador da volta do Codex final)
      else if (p === '-') break
      else if (!node && RE_MODULO_PYTHON.test(p)) { codigo = true; break }
      else if (!p.startsWith('-') && (p.includes('/') || /[.][A-Za-z0-9]+$/.test(p)) && !/^--[^=]+$/.test(palavras[j - 1] ?? '')) { codigo = true; break }
      else if (!p.startsWith('-')) continue
      else { if (node ? VALOR_NODE.has(p) : RE_VALOR_PYTHON.test(p)) j++; continue }
      achou = codigo = true
    }
    if (!codigo) textos.unshift(...corpos)
    for (const t of textos) {
      // string crua do python guarda a barra: caminho de drive dentro dela passa (Codex final da 5.92)
      const cru = node ? [] : livresPy(t)
      for (const d of t.matchAll(RE_DRIVES)) if (!cru.some(([a, b]) => d.index >= a && d.index < b)) return t.slice(d.index, d.index + 10)
      const c = controle(t, node)
      if (c) return c
    }
  }
  return null
}

function principal() {
  let comando
  try {
    comando = JSON.parse(readFileSync(0, 'utf8'))?.tool_input?.command
  } catch { return 0 }
  if (typeof comando !== 'string') return 0
  let achado
  try { achado = achar(comando) } catch { return 0 }
  if (!achado) return 0
  process.stderr.write(
    `trava heredoc-barra: o texto que vai pro python ou node tem barra invertida solta (${JSON.stringify(achado)}), ` +
    'e ela vira caractere de controle no arquivo (caminho de drive com barra simples, ou \\f, \\v, \\a). ' +
    'Use a ferramenta de editar arquivo (Edit ou Write), ou grave um .cjs ou .py no scratchpad e passe o caminho por argumento.\n')
  return 2
}

process.exitCode = principal()
