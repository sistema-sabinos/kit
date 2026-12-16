#!/usr/bin/env node
// Partes mecanicas da /compartilhar. Rodar da raiz do projeto.
//   node .claude/skills/compartilhar/scripts/compartilhar.mjs varrer <pasta>
//     segredo dentro da pasta (sai 2 se achou; a skill para)
//   node .claude/skills/compartilhar/scripts/compartilhar.mjs decisoes <pasta> <etiqueta>
//     copia as entradas [etiqueta] do _memoria/decisoes.md pro decisoes.md da pasta
//   node .claude/skills/compartilhar/scripts/compartilhar.mjs conferir <pasta>
//     caminho que sai da pasta (../) ou absoluto (E:/, /Users/) num texto dela (.md, script,
//     configuracao), ou link quebrado: tudo que falha fora do projeto (sai 1 se achou)
//   erro de uso sai 3, pra nunca se confundir com o 2 de "achou segredo"
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, realpathSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lerDecisoes, alvosDe, varrerSegredos, dataLocal } from '../../faxina/scripts/faxina.mjs'

const eol = txt => ((txt.match(/\r\n/g) || []).length * 2 > (txt.match(/\n/g) || []).length ? '\r\n' : '\n')

// login de navegador guardado em arquivo (ata 5.28, T12): sai pelo nome, porque o conteudo
// nem sempre tem cara de chave. A pasta vale uma linha so, com / no fim; o arquivo, inteiro. Pasta
// sessao e navegador-saida em qualquer lugar, como o chrome-perfil e o chrome-leitura (5.96): a varredura da faxina pula as quatro
// pelo nome, e o que ela nao le sai daqui pelo nome (Codex comum, achado 4). O ml-salvo (5.96, modo
// assistido) guarda pagina salva do Chrome logado da pessoa, com o nome e dados da conta.
// 5.100: dados/extrato/ (conta do banco do /extrato) sai pelo caminho inteiro, porque "extrato"
// sozinho pegaria pasta comum de documentos. 5.101 (Bloco D): dados/privado/ (conversa de cliente do
// /atendimento) tambem pelo caminho inteiro, pelo mesmo motivo
export const SESSAO_PASTA = /(^|\/)(sessao|navegador-saida|chrome-perfil|chrome-leitura|ml-salvo|dados\/extrato|dados\/privado|\.auth|\.playwright-mcp)\//
export const SESSAO_ARQUIVO = /(^|\/)storage-state[^/]*\.json$|\.har$/i

export function varrer(pasta) {
  const todos = readdirSync(pasta, { recursive: true }).map(String).map(p => p.split(sep).join('/'))
  const envs = todos.filter(p => /(^|\/)\.env/.test(p) && !p.endsWith('.env.example'))
  const sessoes = new Set()
  for (const p of todos) {
    const m = SESSAO_PASTA.exec(p)
    if (m) sessoes.add(p.slice(0, m.index + m[0].length))
    else if (SESSAO_ARQUIVO.test(p)) sessoes.add(p)
  }
  const ilegiveis = []
  const naoVarridos = []
  return { segredos: varrerSegredos(pasta, ilegiveis, naoVarridos), envs, sessoes: [...sessoes].sort(), ilegiveis, naoVarridos }
}

// etiqueta e o ultimo pedaco do caminho da pasta: "[projeto] clientes/acme", "[acme]" e "acme" viram "acme"
export function nomeDaEtiqueta(etiqueta) {
  const sem = etiqueta.trim().replace(/^\[projeto\]\s*/i, '').replace(/^\[|\]$/g, '')
  return sem.split(/[\\/]/).filter(Boolean).pop() || sem
}

export function extrairDecisoes(raiz, pasta, etiqueta, hoje = dataLocal()) {
  const origem = join(raiz, '_memoria', 'decisoes.md')
  if (!existsSync(origem)) return { copiadas: 0, jaEstavam: 0, paraConferir: [] }
  etiqueta = nomeDaEtiqueta(etiqueta)
  const txt = readFileSync(origem, 'utf8')
  const todas = lerDecisoes(txt)
  const tag = etiqueta.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // [acme], [projeto] acme ou [projeto] clientes/acme, seguido de : espaco , ) ou fim de linha
  // (nunca \b: acme casaria acme-2)
  const tagRe = new RegExp(`\\[${tag}\\]|\\[projeto\\]\\s+(?:[^\\s\\]]*/)?${tag}(?=[:\\s,)]|$)`, 'i')
  const primeira = e => e.texto.split('\n')[0]
  const selecionadas = todas.filter(e => tagRe.test(primeira(e)))
  // decisao de fora da pasta que troca uma da pasta: a pessoa decide se vai junto
  // casa a data e, quando citado, o trecho: decisao de outro assunto do mesmo dia fica de fora
  const paraConferir = todas.filter(e => !selecionadas.includes(e) && e.subs.some(s => alvosDe(todas, s, e).some(a => selecionadas.includes(a)))).map(primeira)
  const destino = join(pasta, 'decisoes.md')
  const atual = existsSync(destino) ? readFileSync(destino, 'utf8') : ''
  const novas = selecionadas.filter(e => !atual.replace(/\r\n/g, '\n').includes(e.texto))
  if (!novas.length) return { copiadas: 0, jaEstavam: selecionadas.length, paraConferir }
  if (!atual) {
    const nl = eol(txt)
    const cabeca = [
      `# Decisões de ${etiqueta}`, '',
      `Trazidas do \`_memoria/decisoes.md\` do projeto em ${hoje}. Só acréscimo: decisão que muda vira entrada nova com \`substitui: AAAA-MM-DD\`.`, '', '',
    ].join(nl)
    writeFileSync(destino, cabeca + novas.map(e => e.texto.split('\n').join(nl)).join(nl + nl) + nl)
  } else {
    const atualNl = eol(atual)
    let atualTrimmed = atual
    if (atualNl === '\r\n') {
      atualTrimmed = atual.replace(/(\r\n)+$/, '')
    } else {
      atualTrimmed = atual.replace(/\n+$/, '')
    }
    const sep2 = atualNl + atualNl
    const content = novas.map(e => e.texto.split('\n').join(atualNl)).join(atualNl + atualNl)
    writeFileSync(destino, atualTrimmed + sep2 + content + atualNl)
  }
  return { copiadas: novas.length, jaEstavam: selecionadas.length - novas.length, paraConferir }
}

export function conferir(pasta) {
  const fora = []
  const andar = dir => {
    for (const nome of readdirSync(dir)) {
      const p = join(dir, nome)
      let st
      // link quebrado (pasta movida no Windows) quebra igual do outro lado: aponta
      try { st = statSync(p) } catch { fora.push({ arquivo: relative(pasta, p).split(sep).join('/'), linha: 0, motivo: 'link quebrado' }); continue }
      if (st.isDirectory()) {
        if (nome === '.git' || nome === 'node_modules') continue
        // de .claude/ so as skills, que viajam com a pasta e podem citar caminho do
        // projeto-pai; a syncar e a copia do kit que a propria /compartilhar traz
        if (nome === '.claude') { if (existsSync(join(p, 'skills'))) andar(join(p, 'skills')); continue }
        if (nome === 'syncar' && dir.endsWith(join('.claude', 'skills'))) continue
        andar(p)
        continue
      }
      // tudo que a skill da pasta pode usar: instrucao, script e configuracao
      if (!/\.(md|mjs|cjs|js|json|ya?ml|txt|sh|ps1|py)$/.test(nome)) continue
      readFileSync(p, 'utf8').split(/\r?\n/).forEach((l, i) => {
        // ../ sai da pasta; E:/ ou E:\ e /Users/, /home/, /c/Users/ sao caminho absoluto desta maquina
        if (/(^|[\s(`'"])\.\.[\\/]/.test(l) || /(^|[^A-Za-z0-9])[A-Za-z]:[\\/]/.test(l) || /(^|[\s(`'"])(\/c)?\/(Users|home)\//.test(l)) fora.push({ arquivo: relative(pasta, p).split(sep).join('/'), linha: i + 1 })
      })
    }
  }
  andar(pasta)
  // a syncar confere chave pelo auto-sync.mjs; sem ele do outro lado, ela nao tem como subir seguro
  if (existsSync(join(pasta, '.claude', 'skills', 'syncar', 'SKILL.md')) && !existsSync(join(pasta, '.claude', 'hooks', 'auto-sync.mjs')))
    fora.push({ arquivo: '.claude/skills/syncar/SKILL.md', linha: 0, motivo: 'a syncar vai sem o .claude/hooks/auto-sync.mjs que ela roda' })
  return fora
}

// Compara os caminhos reais: chamado por junção ou link (a ponte .agents/skills), o argv vem
// com o atalho e o import.meta.url já resolvido, e a comparação crua dava falso calado.
function chamadoDireto() {
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (chamadoDireto()) {
  const [cmd, pasta, etiqueta] = process.argv.slice(2)
  if (!pasta || !existsSync(pasta)) { console.error('uso: compartilhar.mjs varrer|decisoes|conferir <pasta> [etiqueta]'); process.exitCode = 3 }
  else if (cmd === 'varrer') {
    const r = varrer(pasta)
    console.log(JSON.stringify(r, null, 1))
    if (r.segredos.length || r.envs.length || r.sessoes.length) process.exitCode = 2
  } else if (cmd === 'decisoes' && etiqueta) console.log(JSON.stringify(extrairDecisoes(process.cwd(), pasta, etiqueta)))
  else if (cmd === 'conferir') {
    const r = conferir(pasta)
    console.log(JSON.stringify(r, null, 1))
    if (r.length) process.exitCode = 1
  } else { console.error('comando desconhecido (ou decisoes sem etiqueta)'); process.exitCode = 3 }
}
