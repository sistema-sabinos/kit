#!/usr/bin/env node
// Motor de atualizacao de projeto SabinOS. Compara cada arquivo do projeto com a tabela
// de impressoes digitais de todas as versoes do _modelo e monta o plano: troca o que
// ninguem mexeu, pergunta o que foi mexido, nunca toca semente nem arquivo do negocio.
// Uso:
//   node atualizar-projeto.mjs plano <projeto> [--kit <kit>] [--componentes a,b|todos]
//   node atualizar-projeto.mjs aplicar <projeto> [--tambem caminho1,caminho2] [--registro]
//   node atualizar-projeto.mjs conferir <projeto> [--kit <kit>]
//   node atualizar-projeto.mjs registrar <projeto> <id-da-mudanca> aplicada|recusada
//   node atualizar-projeto.mjs desfazer <projeto> [--backup <antes-...>]
//   node atualizar-projeto.mjs settings <projeto> [--kit <kit>] [--gravar]
//   node atualizar-projeto.mjs pendentes <projeto> [--kit <kit>] [--id <id-da-mudanca>]
//   node atualizar-projeto.mjs mae <kit-novo> [--mae <pasta>]   (so compara, como antes da 5.91)
//   node atualizar-projeto.mjs mae plano <kit-novo> [--mae <pasta>]
//   node atualizar-projeto.mjs mae aplicar [--mae <pasta>] [--tambem a,b] [--sem-motor]
//   node atualizar-projeto.mjs mae desfazer [--mae <pasta>] [--backup <_kit-anterior-...>]
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, copyFileSync, rmSync, rmdirSync, renameSync, realpathSync } from 'node:fs'
import { join, dirname, resolve, relative, sep } from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

// data do relogio da pessoa: em UTC, 22h no Brasil ja e o dia seguinte
const diaLocal = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// CRLF e LF contam como o mesmo conteudo: o git do aluno troca o final de linha sozinho.
// latin1 guarda cada byte como esta, entao arquivo binario tambem passa sem estragar.
export function hashArquivo(buf) {
  const txt = Buffer.from(buf).toString('latin1').split('\r\n').join('\n')
  return createHash('sha256').update(txt, 'latin1').digest('hex').slice(0, 16)
}

export function listar(dir, base = dir, acc = []) {
  if (!existsSync(dir)) return acc
  for (const nome of readdirSync(dir)) {
    const p = join(dir, nome)
    if (statSync(p).isDirectory()) listar(p, base, acc)
    else acc.push(relative(base, p).split(sep).join('/'))
  }
  return acc
}

export function ignorado(rel, regras) {
  const ig = regras.ignorar
  return ig.pastas.some(p => rel.startsWith(p)) || ig.arquivos.includes(rel) || ig.finais.some(f => rel.endsWith(f))
}

export function componenteDe(rel, regras) {
  for (const [nome, c] of Object.entries(regras.componentes)) {
    if (c.caminhos.some(p => (p.endsWith('/') ? rel.startsWith(p) : rel === p))) return nome
  }
  return null
}

function lerJson(p, padrao) {
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : padrao
}

// 'anterior-3.0' vem antes de qualquer numero
function compararVersao(a, b) {
  const partes = v => (v.startsWith('anterior') ? [-1] : v.split('.').map(Number))
  const x = partes(a), y = partes(b)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0)
    if (d) return d
  }
  return 0
}

// Rodada 5.28: o settings.json e misto. O deny e a trava do MCP do kit entram por juncao, sem tirar
// nada da pessoa; desde a 5.49 sai so o que o kit tirou (TIRADAS_DO_KIT). O bloco da
// trava do MCP do kit entra se nao houver um igual; a chamada antiga da trava sai do bloco dela, e o
// resto do bloco (outro hook da pessoa) fica (Codex comum, achado 3). Devolve o que faltava e o que tirou.
// pelo nome do script: comando da pessoa que so cita a palavra fica (Codex comum, volta 2)
// e so o script que o node roda, com ou sem pasta e aspas; o nome como argumento de outro fica (final do Codex)
// opcao do node antes do script (`node --no-warnings ...`) segue sendo a trava (volta 2 da comum)
const RE_HOOK_MCP = /^\s*node(?:\.exe)?(?:\s+--?[\w-]+(?:=\S*)?)*\s+(?:"(?:[^"]*[\\/])?barrar-mcp\.mjs"|(?:\S*[\\/])?barrar-mcp\.mjs)\s*$/i
const ehHookMcp = h => typeof h?.command === 'string' && RE_HOOK_MCP.test(h.command)
const citaMcp = b => (b?.hooks || []).some(ehHookMcp)
const semHookMcp = lista => lista
  .map(b => (citaMcp(b) ? { ...b, hooks: b.hooks.filter(h => !ehHookMcp(h)) } : b))
  .filter(b => !Array.isArray(b.hooks) || b.hooks.length > 0)

// 5.54 (C2): o aviso de fechamento, no SessionStart e no PreCompact, pela mesma regra do nome do script
const RE_HOOK_AVISO = /^\s*node(?:\.exe)?(?:\s+--?[\w-]+(?:=\S*)?)*\s+(?:"(?:[^"]*[\\/])?aviso-fechamento\.mjs"|(?:\S*[\\/])?aviso-fechamento\.mjs)\s*$/i
const ehHookAviso = h => typeof h?.command === 'string' && RE_HOOK_AVISO.test(h.command)
const citaAviso = b => (b?.hooks || []).some(ehHookAviso)
const semHookAviso = lista => lista
  .map(b => (citaAviso(b) ? { ...b, hooks: b.hooks.filter(h => !ehHookAviso(h)) } : b))
  .filter(b => !Array.isArray(b.hooks) || b.hooks.length > 0)
const EVENTOS_DO_AVISO = { SessionStart: 'inicio da conversa', PreCompact: 'antes de compactar' }

// 5.76 (bloco D, decisoes 12 a 14, 2026-11-25): os dois blocos da barrar-perigoso (o do shell e o da edicao, com o
// --edicao), pela mesma regra do nome do script. Fica so quando os dois blocos do kit estao iguais e nao ha outra chamada
const RE_HOOK_PERIGOSO = /^\s*node(?:\.exe)?(?:\s+--?[\w-]+(?:=\S*)?)*\s+(?:"(?:[^"]*[\\/])?barrar-perigoso\.mjs"|(?:\S*[\\/])?barrar-perigoso\.mjs)(?:\s+--edicao)?\s*$/i
const ehHookPerigoso = h => typeof h?.command === 'string' && RE_HOOK_PERIGOSO.test(h.command)
const citaPerigoso = b => (b?.hooks || []).some(ehHookPerigoso)
const semHookPerigoso = lista => lista
  .map(b => (citaPerigoso(b) ? { ...b, hooks: b.hooks.filter(h => !ehHookPerigoso(h)) } : b))
  .filter(b => !Array.isArray(b.hooks) || b.hooks.length > 0)
const citaEdicao = b => (b?.hooks || []).some(h => ehHookPerigoso(h) && /\s--edicao\s*$/.test(h.command))

// 5.90 (C): a trava da hora do diario, bloco proprio no PreToolUse da edicao, pela mesma regra do nome do script
const RE_HOOK_HORA = /^\s*node(?:\.exe)?(?:\s+--?[\w-]+(?:=\S*)?)*\s+(?:"(?:[^"]*[\\/])?hora-diario\.mjs"|(?:\S*[\\/])?hora-diario\.mjs)\s*$/i
const ehHookHora = h => typeof h?.command === 'string' && RE_HOOK_HORA.test(h.command)
const citaHora = b => (b?.hooks || []).some(ehHookHora)
const semHookHora = lista => lista
  .map(b => (citaHora(b) ? { ...b, hooks: b.hooks.filter(h => !ehHookHora(h)) } : b))
  .filter(b => !Array.isArray(b.hooks) || b.hooks.length > 0)

// 5.92 (E): a trava do heredoc com barra invertida, bloco proprio no PreToolUse do Bash, pela mesma regra do nome do script
const RE_HOOK_HEREDOC = /^\s*node(?:\.exe)?(?:\s+--?[\w-]+(?:=\S*)?)*\s+(?:"(?:[^"]*[\\/])?heredoc-barra\.mjs"|(?:\S*[\\/])?heredoc-barra\.mjs)\s*$/i
const ehHookHeredoc = h => typeof h?.command === 'string' && RE_HOOK_HEREDOC.test(h.command)
const citaHeredoc = b => (b?.hooks || []).some(ehHookHeredoc)
const semHookHeredoc = lista => lista
  .map(b => (citaHeredoc(b) ? { ...b, hooks: b.hooks.filter(h => !ehHookHeredoc(h)) } : b))
  .filter(b => !Array.isArray(b.hooks) || b.hooks.length > 0)

// 5.93 (B, D5 a D7): a regra 5 do AGENTS.md e o Stop do auto-sync andam juntos. A regra manual se acha pelo titulo
// (D5), o Stop pelo nome do script, como o /checar. So aviso, nunca conserto: so a pessoa sabe qual ponta vale (D7).
// Sem AGENTS.md ou com settings.json ilegivel, calado: o resto do conferir segue
// 5.93 (B, revisao interna): a regra 5 se acha pelo titulo em negrito no comeco da linha. Auto-sync e so o titulo
// '**5. Auto-sync.**', o unico que o _modelo ja teve (git log -S no _modelo/AGENTS.md e nos CLAUDE.md de antes);
// a manual e o titulo que fala de backup, em qualquer numero (Codex comum volta 2 e Codex final); o auto-sync tambem
// vale em qualquer numero (a pessoa pos uma regra propria como 5). O Stop do backup se reconhece como no /atualizar-kit: o
// auto-sync.mjs ou o 'auto-sync:' do bash de antes da 4.3c. O backup-pasta-mae.mjs fica fora: so a pasta-mae o
// chama, pelo _ferramentas/ dela, e o AGENTS.md dela nao tem regra 5
// Codex final: a manual vale em qualquer numero (o proprio aviso a gera como N no Auto-sync renumerado), pelo titulo que fala de backup
const RE_MANUAL_QUALQUER = /^\s*\*\*(\d+)\.([^*]*backup[^*]*)\*\*/gim
const RE_SYNC_QUALQUER = /^\s*\*\*(\d+)\. Auto-sync\.\*\*/m
const ehStopDoBackup = h => typeof h?.command === 'string' && (h.command.includes('auto-sync.mjs') || h.command.includes('auto-sync:'))
const REGRA5_MANUAL = `**5. Backup manual.** Este projeto não tem backup automático configurado (a pessoa escolheu assim no setup). No fim de cada sessão de trabalho, sugerir o \`/syncar\` em uma linha; sem GitHub ligado (sem \`origin\`), é ele que liga o backup.`
export function avisosDoBackup(projeto) {
  let agents, settings
  try { agents = readFileSync(join(projeto, 'AGENTS.md'), 'utf8') } catch { return [] }
  try { settings = lerJson(join(projeto, '.claude', 'settings.json'), {}) } catch { return [] }
  const stop = settings?.hooks?.Stop
  if (stop !== undefined && !Array.isArray(stop)) return []
  // Codex comum volta 2: hooks que nao e lista (settings malformado) conta como sem backup, nunca derruba o conferir
  const temSync = (stop ?? []).some(b => Array.isArray(b?.hooks) && b.hooks.some(ehStopDoBackup))
  // interna 2: a regra do auto-sync renumerada (a pessoa pos uma propria como 5) segue sendo a do auto-sync
  const temRegraSync = RE_SYNC_QUALQUER.test(agents)
  // Codex final volta 2: o titulo de backup que fala de automatico nao e a manual
  const m = [...agents.matchAll(RE_MANUAL_QUALQUER)].find(x => !/autom/i.test(x[2]))?.[1]
  // Codex comum: o conserto tira do Stop so o comando do backup (o Stop pode ter hook da pessoa junto) e, com o
  // Auto-sync renumerado, nomeia e troca a regra pelo numero dela (N), nunca a 5 da pessoa
  // Codex comum volta 2: so a regra 5 que fala de backup e a manual; regra 5 da pessoa sobre outro assunto fica calada
  if (m && !temRegraSync && temSync) return [`Aviso do backup: a regra ${m} do AGENTS.md diz backup manual, mas o .claude/settings.json tem o Stop que salva sozinho no GitHub (o auto-sync) no fim de cada resposta. Pergunte à pessoa: quer o backup automático? Se quer, troque a regra ${m} do AGENTS.md pela "5. Auto-sync" do _modelo/AGENTS.md do kit, com o número ${m}. Se não quer, tire do Stop do .claude/settings.json só o comando do backup (o que cita auto-sync.mjs ou auto-sync:) e mantenha os outros; o bloco Stop só sai inteiro se ficar vazio.`]
  const n = agents.match(RE_SYNC_QUALQUER)?.[1]
  if (temRegraSync && !temSync) return [`Aviso do backup: a regra ${n} do AGENTS.md diz que o backup é automático, mas o .claude/settings.json não tem o Stop que chama o auto-sync.mjs, então nada salva sozinho. Pergunte à pessoa: quer o backup automático? Se quer, acrescente ao Stop do .claude/settings.json o comando do backup (o que chama o .claude/hooks/auto-sync.mjs, igual ao do _modelo/.claude/settings.json do kit) e mantenha os outros; sem Stop, crie o bloco com esse comando só (e copie o .claude/hooks/auto-sync.mjs do _modelo, se faltar). Se não quer, troque a regra ${n} do AGENTS.md por esta, numa linha só: ${REGRA5_MANUAL.replace('**5. Backup manual.**', `**${n}. Backup manual.**`)}`]
  return []
}

// 5.49 (bloco B, 2026-11-03, blocos 1, 2 e 11): o que o kit ja pos no settings e tirou. O deny de
// leitura do .env, das pastas de chave e de sessao e do perfil do Chrome (as formas ./ do _modelo, as **/
// da pasta-mae e o Read(./.env.*) de antes da 5.28), o deny do run_code_unsafe, o ask velho do .env e o
// SessionStart do barrar-mcp (a anotacao do navegador). Sai so a regra igual, letra por letra; o resto da
// pessoa fica. Regra que o kit voltar a pedir nao sai.
export const TIRADAS_DO_KIT = {
  deny: [
    'Read(./.env)', 'Read(**/.env)', 'Read(**/.env.local)', 'Read(**/.env.*.local)', 'Read(./.env.*)',
    'Read(./secrets/**)', 'Read(./.secrets/**)', 'Read(./dados/sessao/**)', 'Read(./dados/chrome-perfil/**)',
    'Read(**/secrets/**)', 'Read(**/.secrets/**)', 'Read(**/dados/sessao/**)', 'Read(**/dados/chrome-perfil/**)',
    'Read(**/.auth/**)', 'Read(**/*.har)', 'Read(**/storage-state*.json)', 'Read(**/*totp*.json)',
    'Read(~/AppData/Local/Google/Chrome/User Data/**)', 'Read(~/Library/Application Support/Google/Chrome/**)',
    'mcp__playwright__browser_run_code_unsafe', 'mcp__navegador__browser_run_code_unsafe',
  ],
  // 5.76 (bloco D, decisao 14): a regra ask da permissao escrita pergunta em todo modo e ganha do allow do fiscal;
  // quem confere o autonomia.md agora e a trava, pelo bloco da edicao
  ask: ['Read(./.env)', 'Read(./.env.*)', 'Edit(/_contexto/autonomia.md)'],
  allow: [],
  SessionStart: 'anotação do navegador (barrar-mcp)',
}

// 5.52 (chat 3, Task 3c, decisoes 2 e 18): o que o settings do _modelo traz em permissions, lista fechada (a mesma
// que o Gate 9 do verificar-kit cobra). 5.76 (bloco D): o ask da permissao escrita saiu (TIRADAS_DO_KIT.ask), e o
// _modelo fica sem ask nenhum, porque regra ask pergunta ate no bypass. O allow solta da caixinha so o script do kit, o git do backup, a instalacao das skills e o
// ffmpeg: nada de node ou python soltos (node -e apaga), rm, Remove-Item, mcp__, Edit nem Write amplos. O allow
// so vale depois de a pessoa confiar na pasta e nao muda nada no modo bypass; a trava barrar-perigoso roda antes
// dele em todo comando. A pasta-mae fica sem allow (ela nao liga o barrar-perigoso no shell). O allow casa pelo
// comeco do texto: o .. no caminho e o pacote a mais no npm --prefix saem dele, e a trava pergunta (regra
// fora-do-allow); o --output do git e o ffmpeg gravando no autonomia.md tambem perguntam (grava-autonomia). Furos
// nomeados no T53: o script gravado dentro de .claude/skills/ ou _ferramentas/ roda calado, e o ffmpeg -y grava por
// cima de outro arquivo do aluno sem pergunta
export const PERMISSOES_DO_KIT = {
  allow: [
    'Bash(node .claude/skills/*)', 'Bash(node _ferramentas/*)',
    'Bash(git status *)', 'Bash(git diff *)', 'Bash(git log *)', 'Bash(git add *)', 'Bash(git commit *)', 'Bash(git pull *)', 'Bash(git push *)',
    'Bash(npm install)', 'Bash(npm install --prefix .claude/skills/*)', 'Bash(npm ci)', 'Bash(npm ci --prefix .claude/skills/*)',
    'Bash(ffmpeg *)', 'Bash(ffprobe *)',
    'Bash(python .claude/skills/*)', 'Bash(python3 .claude/skills/*)',
  ],
}

export function mesclarSettings(daPessoa, doKit) {
  const settings = structuredClone(daPessoa ?? {})
  const faltava = []
  const tirou = []
  const lista = chave => {
    const atual = settings.permissions?.[chave]
    return Array.isArray(atual) ? atual : (atual == null ? [] : [atual])
  }
  const doKitDeny = doKit?.permissions?.deny ?? []
  const deny = lista('deny')
  for (const regra of doKitDeny) if (!deny.includes(regra)) { deny.push(regra); faltava.push(regra) }
  // 5.52 (chat 3, Task 3c): o ask e o allow do kit entram por juncao, como o deny, sem tirar nada da pessoa
  const juntas = { ask: lista('ask'), allow: lista('allow') }
  for (const chave of ['ask', 'allow']) {
    for (const regra of doKit?.permissions?.[chave] ?? []) {
      if (!juntas[chave].includes(regra)) { juntas[chave].push(regra); faltava.push(`${chave} ${regra}`) }
    }
  }
  for (const [chave, atual] of [['deny', deny], ['ask', juntas.ask], ['allow', juntas.allow]]) {
    const fica = atual.filter(r => !TIRADAS_DO_KIT[chave].includes(r) || (doKit?.permissions?.[chave] ?? []).includes(r))
    tirou.push(...atual.filter(r => !fica.includes(r)).map(r => `${chave} ${r}`))
    if (fica.length) settings.permissions = { ...(settings.permissions ?? {}), [chave]: fica }
    else if (settings.permissions) delete settings.permissions[chave]
  }
  if (settings.permissions && !Object.keys(settings.permissions).length) delete settings.permissions
  const blocoKit = (doKit?.hooks?.PreToolUse ?? []).find(citaMcp)
  if (blocoKit) {
    settings.hooks ??= {}
    const daLista = settings.hooks.PreToolUse ?? []
    if (!daLista.some(b => JSON.stringify(b) === JSON.stringify(blocoKit))) {
      settings.hooks.PreToolUse = semHookMcp(daLista).concat(structuredClone(blocoKit))
      faltava.push('trava do MCP (barrar-mcp)')
    }
  }
  // 5.76 (bloco D, decisao 14): os blocos da barrar-perigoso do kit (shell e edicao, com onFailure e timeout) entram
  // inteiros; a chamada antiga sai do bloco dela e o resto do bloco (outro hook da pessoa) fica
  const blocosPerigoso = (doKit?.hooks?.PreToolUse ?? []).filter(citaPerigoso)
  if (blocosPerigoso.length) {
    settings.hooks ??= {}
    const daLista = settings.hooks.PreToolUse ?? []
    const chamadas = daLista.flatMap(b => b?.hooks || []).filter(ehHookPerigoso).length
    const iguais = blocosPerigoso.every(k => daLista.some(b => JSON.stringify(b) === JSON.stringify(k)))
    if (!iguais || chamadas !== blocosPerigoso.length) {
      settings.hooks.PreToolUse = semHookPerigoso(daLista).concat(structuredClone(blocosPerigoso))
      faltava.push('trava barrar-perigoso (shell e edicao, com onFailure e timeout)')
    }
  }
  // 5.90 (C): fica so o bloco da hora do diario igual ao do kit, uma chamada so; fora isso, toda chamada sai e o do kit entra
  const blocoHora = (doKit?.hooks?.PreToolUse ?? []).find(citaHora)
  if (blocoHora) {
    settings.hooks ??= {}
    const daLista = settings.hooks.PreToolUse ?? []
    const chamadas = daLista.flatMap(b => b?.hooks || []).filter(ehHookHora).length
    if (chamadas !== 1 || !daLista.some(b => JSON.stringify(b) === JSON.stringify(blocoHora))) {
      settings.hooks.PreToolUse = semHookHora(daLista).concat(structuredClone(blocoHora))
      faltava.push('trava da hora do diario (hora-diario)')
    }
  }
  // 5.92 (E): fica so o bloco da trava do heredoc igual ao do kit, uma chamada so; fora isso, toda chamada sai e o do kit entra
  const blocoHeredoc = (doKit?.hooks?.PreToolUse ?? []).find(citaHeredoc)
  if (blocoHeredoc) {
    settings.hooks ??= {}
    const daLista = settings.hooks.PreToolUse ?? []
    const chamadas = daLista.flatMap(b => b?.hooks || []).filter(ehHookHeredoc).length
    if (chamadas !== 1 || !daLista.some(b => JSON.stringify(b) === JSON.stringify(blocoHeredoc))) {
      settings.hooks.PreToolUse = semHookHeredoc(daLista).concat(structuredClone(blocoHeredoc))
      faltava.push('trava do heredoc com barra invertida (heredoc-barra)')
    }
  }
  // a chamada do barrar-mcp sai do bloco SessionStart; o resto do bloco (outro hook da pessoa) fica
  const inicio = settings.hooks?.SessionStart
  if (Array.isArray(inicio) && inicio.some(citaMcp) && !(doKit?.hooks?.SessionStart ?? []).some(citaMcp)) {
    const fica = semHookMcp(inicio)
    if (fica.length) settings.hooks.SessionStart = fica
    else delete settings.hooks.SessionStart
    tirou.push(TIRADAS_DO_KIT.SessionStart)
  }
  // 5.54 (C2): fica so o bloco do aviso igual ao do kit, uma chamada so; fora isso, toda chamada do
  // aviso sai e o bloco do kit entra. Depois da saida do barrar-mcp, que nao pega este bloco
  for (const [evento, nome] of Object.entries(EVENTOS_DO_AVISO)) {
    const blocoAviso = (doKit?.hooks?.[evento] ?? []).find(citaAviso)
    if (!blocoAviso) continue
    settings.hooks ??= {}
    const daLista = settings.hooks[evento] ?? []
    const chamadas = daLista.flatMap(b => b?.hooks || []).filter(ehHookAviso).length
    if (chamadas === 1 && daLista.some(b => JSON.stringify(b) === JSON.stringify(blocoAviso))) continue
    settings.hooks[evento] = semHookAviso(daLista).concat(structuredClone(blocoAviso))
    faltava.push(`aviso de fechamento (${nome})`)
  }
  return { settings, faltava, tirou }
}

export function montarPlano({ kit, projeto, escolhidos = [] }) {
  const regras = lerJson(join(kit, '_ferramentas', 'componentes.json'))
  const impressoes = lerJson(join(kit, '_ferramentas', 'impressoes.json'))
  const versaoKit = readFileSync(join(kit, 'VERSAO'), 'utf8').trim()
  const recibo = lerJson(join(projeto, '.sabinos', 'instalado.json'), null)
  const modelo = join(kit, '_modelo')
  const doKit = listar(modelo).filter(rel => !ignorado(rel, regras))
  const doKitSet = new Set(doKit)
  const hashDe = rel => hashArquivo(readFileSync(join(projeto, rel)))
  // conhecido = conteudo que o kit ja entregou algum dia, ou que o recibo registrou
  const conhecido = (rel, h) => Boolean(impressoes.arquivos[rel]?.[h]) || recibo?.arquivos?.[rel] === h

  // componente instalado = pelo menos um arquivo dele (de qualquer versao) existe no projeto
  const todos = [...new Set([...Object.keys(impressoes.arquivos), ...doKit])]
  const componentes = {}
  for (const nome of Object.keys(regras.componentes)) {
    const tem = todos.some(rel => componenteDe(rel, regras) === nome && existsSync(join(projeto, rel)))
    componentes[nome] = tem ? 'instalado' : 'disponivel'
  }
  for (const nome of escolhidos === 'todos' ? Object.keys(regras.componentes) : escolhidos) {
    if (!regras.componentes[nome]) throw new Error(`componente desconhecido: ${nome}`)
    if (componentes[nome] === 'disponivel') componentes[nome] = 'escolhido'
  }
  // dependencia: o que um componente ativo exige entra junto, e o plano diz quem puxou
  const puxadoPor = {}
  for (let mudou = true; mudou;) {
    mudou = false
    for (const [nome, c] of Object.entries(regras.componentes)) {
      if (componentes[nome] === 'disponivel') continue
      for (const dep of c.depende) {
        if (componentes[dep] !== 'disponivel') continue
        componentes[dep] = 'puxado'
        puxadoPor[dep] = nome
        mudou = true
      }
    }
  }

  const itens = []
  for (const rel of doKit) {
    const comp = componenteDe(rel, regras)
    if (!comp || componentes[comp] === 'disponivel') continue
    if (!existsSync(join(projeto, rel))) { itens.push({ caminho: rel, acao: 'adicionar', componente: comp }); continue }
    const h = hashDe(rel)
    if (h === hashArquivo(readFileSync(join(modelo, rel)))) itens.push({ caminho: rel, acao: 'igual', componente: comp })
    else if (conhecido(rel, h)) itens.push({ caminho: rel, acao: 'trocar', componente: comp, de: impressoes.arquivos[rel]?.[h] ?? recibo?.versao })
    else itens.push({ caminho: rel, acao: 'perguntar', componente: comp })
  }
  // o kit entregou e depois tirou: intocado, sugere remover; mexido, virou da pessoa
  for (const rel of Object.keys(impressoes.arquivos)) {
    if (doKitSet.has(rel) || ignorado(rel, regras) || regras.mistos.includes(rel)) continue
    if (!existsSync(join(projeto, rel))) continue
    if (conhecido(rel, hashDe(rel))) itens.push({ caminho: rel, acao: 'sugerir-remover', componente: componenteDe(rel, regras) })
  }

  // sem recibo, a melhor estimativa e a versao mais nova entre os arquivos que bateram
  let versaoProjeto = recibo?.versao ?? null
  if (!recibo) {
    const rotulos = Object.keys(impressoes.arquivos)
      .filter(rel => existsSync(join(projeto, rel)))
      .map(rel => impressoes.arquivos[rel][hashDe(rel)])
      .filter(Boolean)
      .sort(compararVersao)
    versaoProjeto = rotulos.at(-1) ?? null
  }
  // fora dos itens de proposito: o aplicar nunca mexe no settings.json, que e da conversa
  const settingsKit = join(modelo, '.claude', 'settings.json')
  const settingsProjeto = join(projeto, '.claude', 'settings.json')
  let settingsFalta = null
  let settingsSobra = null
  if (existsSync(settingsKit) && existsSync(settingsProjeto)) {
    try {
      const m = mesclarSettings(lerJson(settingsProjeto), lerJson(settingsKit))
      settingsFalta = m.faltava.length
      settingsSobra = m.tirou.length
    } catch { settingsFalta = -1 }
  }
  return {
    versaoKit, versaoProjeto, versaoEstimada: !recibo, escolhidos, componentes, puxadoPor, itens,
    mistos: regras.mistos.filter(m => existsSync(join(projeto, m))), settingsFalta, settingsSobra,
  }
}

const TITULOS = {
  trocar: 'Troca sem perguntar (ninguem mexeu)',
  adicionar: 'Adiciona (novo)',
  perguntar: 'Pergunta antes (foi mexido no projeto)',
  'sugerir-remover': 'Sugere remover (saiu do kit, ninguem mexeu)',
}

export function resumo(plano) {
  const v = plano.versaoProjeto ? `${plano.versaoProjeto}${plano.versaoEstimada ? ' (estimada)' : ''}` : 'desconhecida'
  const l = [`Projeto na versao ${v}, kit na ${plano.versaoKit}.`]
  for (const [acao, titulo] of Object.entries(TITULOS)) {
    const desse = plano.itens.filter(i => i.acao === acao)
    if (!desse.length) continue
    l.push('', `${titulo}: ${desse.length}`)
    for (const i of desse) l.push(`  - ${i.caminho}${i.de ? ` (era ${i.de})` : ''}`)
  }
  l.push('', `Ja em dia: ${plano.itens.filter(i => i.acao === 'igual').length}`)
  const disponiveis = Object.keys(plano.componentes).filter(n => plano.componentes[n] === 'disponivel')
  if (disponiveis.length) l.push(`Componentes que o projeto ainda nao tem: ${disponiveis.join(', ')}`)
  for (const [dep, quem] of Object.entries(plano.puxadoPor)) l.push(`Entra junto por dependencia: ${dep} (exigido por ${quem})`)
  if (plano.mistos.length) l.push(`Arquivos mistos, pra conversa: ${plano.mistos.join(', ')}`)
  if (plano.settingsFalta > 0) l.push(`settings.json: faltam ${plano.settingsFalta} regra(s) ou trava(s) do kit; rodar o passo settings`)
  if (plano.settingsSobra > 0) l.push(`settings.json: sobram ${plano.settingsSobra} regra(s) ou trava(s) que o kit tirou; rodar o passo settings`)
  if (plano.settingsFalta === -1) l.push('settings.json ilegivel: conferir o JSON antes do passo settings')
  return l.join('\n')
}

function limparVazias(projeto, rel) {
  for (let d = dirname(join(projeto, rel)); resolve(d) !== resolve(projeto) && readdirSync(d).length === 0; d = dirname(d)) rmdirSync(d)
}

const RECIBO = join('.sabinos', 'instalado.json')

// o .gitignore do molde (.sabinos/* com !.sabinos/instalado.json) ja deixa so o recibo subir; este,
// de dentro da .sabinos, segura copia e plano no projeto antigo sem essa linha. Motor, copia e plano ficam neste computador; so o recibo sobe.
// So acrescenta a linha que falta, no final de linha que o arquivo ja usa.
const LINHAS_GITIGNORE = ['antes-*/', 'desfeito-*/', 'plano.json']
export function garantirGitignore(projeto) {
  const p = join(projeto, '.sabinos', '.gitignore')
  mkdirSync(dirname(p), { recursive: true })
  const atual = existsSync(p) ? readFileSync(p, 'utf8') : ''
  const fim = atual.includes('\r\n') ? '\r\n' : '\n'
  const tem = new Set(atual.split(/\r?\n/).map(l => l.trim()))
  const faltam = LINHAS_GITIGNORE.filter(l => !tem.has(l))
  if (!faltam.length) return
  const base = atual && !atual.endsWith('\n') ? atual + fim : atual
  writeFileSync(p, base + faltam.map(l => l + fim).join(''))
}

// hora local, com segundos: AAAAMMDD-HHMMSS. Usado no nome de todo backup, pra
// a ordem por data bater com a ordem alfabetica e nunca colidir entre chamadas.
// Nome de copia livre: duas rodadas no mesmo segundo nunca colidem. Avanca um segundo
// no carimbo (e nao um sufixo), pra ordem por data do desfazer continuar valendo.
// 5.91 (D5): dir e a pasta onde a copia mora (a .sabinos do projeto ou a raiz da pasta-mae)
function nomeLivre(dir, prefixo, agora) {
  for (let s = 0; ; s++) {
    const nome = `${prefixo}-${carimboDe(new Date(agora.getTime() + s * 1000))}`
    if (!existsSync(join(dir, nome))) return nome
  }
}

function carimboDe(agora) {
  const z = n => String(n).padStart(2, '0')
  return `${agora.getFullYear()}${z(agora.getMonth() + 1)}${z(agora.getDate())}-${z(agora.getHours())}${z(agora.getMinutes())}${z(agora.getSeconds())}`
}

// 5.49 (bloco B, 2026-11-03): recusa que segura a IA sai com o nome da trava e da regra, sem o
// "erro:" na frente
function recusa(regra, motivo) {
  return Object.assign(new Error(`Barrada pela trava atualizar-projeto, regra ${regra}: ${motivo}. ` +
    'Diga ao usuário o nome da trava e da regra e decida o próximo passo; não refaça esta ação por outro caminho.'), { trava: true })
}

export function aplicarPlano({ kit, projeto, plano, tambem = [], registro = false, agora = new Date() }) {
  const tinhaRecibo = existsSync(join(projeto, RECIBO))
  const porCaminho = new Map(plano.itens.map(i => [i.caminho, i]))
  for (const c of tambem) {
    const i = porCaminho.get(c)
    if (!i || !['perguntar', 'sugerir-remover'].includes(i.acao)) throw recusa('aprovar-fora-do-plano', `fora do plano pra aprovar: ${c}`)
  }
  const copiar = plano.itens.filter(i => ['adicionar', 'trocar'].includes(i.acao) || (i.acao === 'perguntar' && tambem.includes(i.caminho)))
  const remover = plano.itens.filter(i => i.acao === 'sugerir-remover' && tambem.includes(i.caminho))

  garantirGitignore(projeto)
  // o setup registrando a versao (--registro), nada pra trocar e sem recibo: so o recibo, sem
  // copia antes-, senao o desfazer acharia ali a copia do dia da instalacao e voltaria o projeto
  // a ela. Sem o --registro, projeto antigo sem recibo ganha copia: a conversa ainda mexe nos mistos
  const soRegistro = registro && !copiar.length && !remover.length && !existsSync(join(projeto, RECIBO))
  const backup = soRegistro ? null : nomeLivre(join(projeto, '.sabinos'), `antes-${plano.versaoKit}`, agora)
  if (backup) {
    const pasta = join(projeto, '.sabinos', backup)
    mkdirSync(pasta, { recursive: true })
    // misto e recibo entram sempre: a conversa mexe nos mistos depois do motor
    const guardar = [...copiar, ...remover].map(i => i.caminho).concat(plano.mistos, RECIBO.split(sep).join('/'))
    for (const rel of guardar) {
      const origem = join(projeto, rel)
      if (!existsSync(origem)) continue
      mkdirSync(dirname(join(pasta, 'arquivos', rel)), { recursive: true })
      copyFileSync(origem, join(pasta, 'arquivos', rel))
    }
    const adicionados = copiar.map(i => i.caminho).filter(rel => !existsSync(join(projeto, rel)))
    if (!existsSync(join(projeto, RECIBO))) adicionados.push(RECIBO.split(sep).join('/'))
    writeFileSync(join(pasta, 'adicionados.json'), JSON.stringify(adicionados, null, 2) + '\n')
  }

  for (const i of copiar) {
    mkdirSync(dirname(join(projeto, i.caminho)), { recursive: true })
    copyFileSync(join(kit, '_modelo', i.caminho), join(projeto, i.caminho))
  }
  for (const i of remover) {
    rmSync(join(projeto, i.caminho))
    limparVazias(projeto, i.caminho)
  }

  // recibo: so o que agora e igual ao kit. Arquivo mexido e mantido nao entra, senao a
  // proxima atualizacao o acharia "conhecido" e trocaria sem perguntar.
  const anterior = lerJson(join(projeto, RECIBO), {})
  const arquivos = {}
  const iguais = plano.itens.filter(i => i.acao === 'igual').concat(copiar)
  for (const i of iguais) arquivos[i.caminho] = hashArquivo(readFileSync(join(projeto, i.caminho)))
  writeFileSync(join(projeto, RECIBO), JSON.stringify({
    versao: plano.versaoKit, data: diaLocal(agora), arquivos, mudancas: anterior.mudancas ?? {},
    // 5.54 (C2): corte do aviso de fechamento; o recibo se regrava inteiro, entao vem do anterior
    avisoFechamentoDesde: anterior.avisoFechamentoDesde ?? diaLocal(agora),
    // 5.60 (bloco 3): a partir de que versao do kit o "pendentes" oferece entrada do mudancas.md. O
    // setup (--registro, sem recibo) nasce com o molde inteiro, entao a base e o kit dele; quem ja tinha
    // recibo sem a base fica sem corte (null) e so o recibo filtra, como antes. Base preservada, nunca a
    // versao de antes: quem parou no meio perderia as entradas que ainda nao decidiu.
    versaoBase: anterior.versaoBase ?? (registro && !tinhaRecibo ? plano.versaoKit : null),
  }, null, 2) + '\n')
  return { backup, copiados: copiar.map(i => i.caminho), removidos: remover.map(i => i.caminho) }
}

// 5.91 (D5): o mesmo desfazer serve a pasta-mae, com a pasta das copias e os prefixos por parametro.
// desfeito + o nome sem o prefixo "tira" e o nome que a copia usada ganha
export const PREFIXOS_PROJETO = { seguranca: 'antes-desfazer', desfeito: 'desfeito-', tira: '' }
export function desfazer({ projeto, backup, agora = new Date(), dir = join(projeto, '.sabinos'), prefixos = PREFIXOS_PROJETO }) {
  const pasta = join(dir, backup)
  if (!existsSync(pasta)) throw new Error(`copia de seguranca nao encontrada: ${backup}`)
  const apagados = lerJson(join(pasta, 'adicionados.json'), [])
  const restaurados = listar(join(pasta, 'arquivos'))

  // antes de mexer, guarda o que esta ai agora no mesmo formato de backup, pra
  // este desfazer tambem poder ser desfeito (por exemplo, um misto editado depois
  // do aplicar seria perdido na restauracao abaixo se nao fosse salvo aqui antes)
  const seguranca = nomeLivre(dir, prefixos.seguranca, agora)
  const pastaSeguranca = join(dir, seguranca)
  mkdirSync(pastaSeguranca, { recursive: true })
  for (const rel of [...new Set([...apagados, ...restaurados])]) {
    const origem = join(projeto, rel)
    if (!existsSync(origem)) continue
    mkdirSync(dirname(join(pastaSeguranca, 'arquivos', rel)), { recursive: true })
    copyFileSync(origem, join(pastaSeguranca, 'arquivos', rel))
  }
  const adicionadosSeguranca = restaurados.filter(rel => !existsSync(join(projeto, rel)))
  writeFileSync(join(pastaSeguranca, 'adicionados.json'), JSON.stringify(adicionadosSeguranca, null, 2) + '\n')

  for (const rel of apagados) {
    if (!existsSync(join(projeto, rel))) continue
    rmSync(join(projeto, rel))
    limparVazias(projeto, rel)
  }
  for (const rel of restaurados) {
    mkdirSync(dirname(join(projeto, rel)), { recursive: true })
    copyFileSync(join(pasta, 'arquivos', rel), join(projeto, rel))
  }

  // o nome antigo sai da lista de candidatos do "desfazer" seguinte, sem apagar nada.
  // Se o rename falhar, a restauracao ja esta feita: avisa em vez de estourar.
  let renomeado = true
  const resto = backup.startsWith(prefixos.tira) ? backup.slice(prefixos.tira.length) : backup
  try { renameSync(pasta, join(dir, prefixos.desfeito + resto)) } catch { renomeado = false }
  return { restaurados, apagados, seguranca, renomeado }
}

// pela data no nome, nunca pela ordem alfabetica: "antes-3.10-..." vem antes de "antes-3.9-..." em
// texto, mas e o mais novo. Devolve a mais nova e as outras, da mais nova pra mais velha
export function escolherCopia(dir, ehCandidata) {
  const carimboDoNome = n => n.match(/(\d{8}-\d{6})$/)?.[1] ?? ''
  const lista = (existsSync(dir) ? readdirSync(dir).filter(ehCandidata) : [])
    .sort((x, y) => carimboDoNome(x).localeCompare(carimboDoNome(y)))
  return { backup: lista.at(-1), outras: lista.slice(0, -1).reverse() }
}

// 5.60 (bloco 3): o /atualizar-sabinos le so o que falta decidir, nunca o mudancas.md inteiro.
// Entrada = titulo "## id"; o campo vale so em negrito no comeco da linha ("Desde a 5.49" na prosa fica).
export function lerMudancas(texto) {
  const blocos = texto.split('\r\n').join('\n').split(/\n(?=## )/)
  const campo = (bloco, nome) => bloco.split('\n').find(l => l.startsWith(`**${nome}:** `))?.slice(nome.length + 6).trim() ?? null
  const entradas = blocos.filter(b => /^## \S+\n/.test(b)).map(b => ({
    id: b.match(/^## (\S+)/)[1], desde: campo(b, 'Desde'), teAfetaSe: campo(b, 'Te afeta se'), praVoce: campo(b, 'Pra você'), saiu: campo(b, 'Saiu'), bloco: b.trim(),
  }))
  return { comoUsar: (blocos.find(b => b.startsWith('## Como usar')) ?? '').trim(), entradas }
}

// Pendente: id fora do recibo e Desde depois da versaoBase. Sem base, so o recibo filtra. Desde
// "próxima" (entrada que o release ainda nao carimbou) ou sem o campo conta sempre.
// 5.96 (bloco C): entrada com o campo Saiu e historico de recurso que saiu do kit (o relogin automatico da
// 5.26): nunca entra na lista, senao o projeto antigo recebia a oferta do que nao existe mais.
export function pendentes({ kit, projeto }) {
  const arq = join(kit, '_ferramentas', 'mudancas.md')
  if (!existsSync(arq)) throw new Error(`sem _ferramentas/mudancas.md em ${kit}: rode pelo motor do kit (node "<kit>/_ferramentas/atualizar-projeto.mjs"), nunca pela copia em .sabinos/`)
  const recibo = lerJson(join(projeto, RECIBO), {})
  const feitas = recibo.mudancas ?? {}
  const base = recibo.versaoBase ?? null
  const { comoUsar, entradas } = lerMudancas(readFileSync(arq, 'utf8'))
  const depoisDaBase = d => !base || !d || !/^\d+\.\d+$/.test(d) || compararVersao(d, base) > 0
  return { base, comoUsar, entradas, lista: entradas.filter(e => !e.saiu && !Object.hasOwn(feitas, e.id) && depoisDaBase(e.desde)) }
}

export function registrarMudanca({ projeto, id, estado, agora = new Date() }) {
  if (!id) throw new Error('id obrigatorio')
  if (!['aplicada', 'recusada'].includes(estado)) throw new Error(`estado invalido: ${estado}`)
  const p = join(projeto, RECIBO)
  if (!existsSync(p)) throw new Error('sem recibo: rode "aplicar" antes')
  const r = lerJson(p)
  r.mudancas = { ...(r.mudancas ?? {}), [id]: `${estado} ${diaLocal(agora)}` }
  writeFileSync(p, JSON.stringify(r, null, 2) + '\n')
}

// 5.49 (bloco B, 2026-11-03, bloco 13): o /atualizar-kit separa as areas "do kit" da pasta-mae
// (a lista do SKILL dele) pelas impressoes do kit novo. Igual nao entra. Mudou-sem-mexer: o conteudo da
// pasta-mae e um que o kit ja entregou. Sem impressao, a regra segura e editado.
// Revisao do bloco B: a tabela "mae" (caminho da pasta-mae, mesma forma) cobre o resto.
// 5.68: .claude/agents/ entra, porque a pasta-mae passa a ter agente do kit (o Claude Code na mae so ve
// os agentes da propria pasta, nunca os do _modelo); agente que a pessoa criou la segue fora, sem impressao
export const AREAS_DA_MAE = ['_modelo/', '.claude/skills/', '.claude/agents/', '_ferramentas/', 'docs/', 'VERSAO', 'README.md', 'COMECE-AQUI.md', 'AGENTS.md', 'CLAUDE.md']
// 5.49 (bloco 13, 2026-11-03): quem entra na tabela "mae". O gerar-impressoes grava e o Gate 10
// confere por esta mesma conta. Fica fora o _modelo que a tabela "arquivos" ja cobre e a propria
// impressoes.json, que muda a cada vez que se gera.
export function vaiNaTabelaMae(rel, regras) {
  if (rel === '_ferramentas/impressoes.json') return false
  if (rel.startsWith('_modelo/') && !ignorado(rel.slice('_modelo/'.length), regras)) return false
  return AREAS_DA_MAE.some(a => (a.endsWith('/') ? rel.startsWith(a) : rel === a))
}
export function compararMae({ kitNovo, mae }) {
  const impressoes = lerJson(join(kitNovo, '_ferramentas', 'impressoes.json'), { arquivos: {} })
  const impressaoDe = rel => impressoes.mae?.[rel] ?? (rel.startsWith('_modelo/') ? impressoes.arquivos?.[rel.slice('_modelo/'.length)] : undefined)
  const daArea = base => new Set(AREAS_DA_MAE.flatMap(a => (a.endsWith('/') ? listar(join(base, a)).map(r => a + r) : (existsSync(join(base, a)) ? [a] : []))))
  const novos = daArea(kitNovo)
  const atuais = daArea(mae)
  const grupos = { novo: [], 'mudou-sem-mexer': [], editado: [], sumiu: [] }
  for (const rel of [...novos].sort()) {
    if (!atuais.has(rel)) { grupos.novo.push(rel); continue }
    const h = hashArquivo(readFileSync(join(mae, rel)))
    if (h === hashArquivo(readFileSync(join(kitNovo, rel)))) continue
    // o VERSAO muda em toda versao e so guarda o numero dela: com so o numero, ninguem mexeu
    const versao = rel === 'VERSAO' && /^\d+(\.\d+)+$/.test(readFileSync(join(mae, rel), 'utf8').trim())
    // a tabela de impressoes e gerada pelo kit e muda em toda versao: ninguem edita (revisao do bloco B)
    const gerada = rel === '_ferramentas/impressoes.json'
    grupos[impressaoDe(rel)?.[h] || versao || gerada ? 'mudou-sem-mexer' : 'editado'].push(rel)
  }
  // so some o que o kit ja entregou um dia (tem impressao no caminho); o resto e da pessoa e fica fora
  // da lista, porque "saiu do kit; apago?" seria falso (revisao do bloco B)
  grupos.sumiu = [...atuais].filter(rel => !novos.has(rel) && impressaoDe(rel)).sort()
  return grupos
}

const TITULOS_DA_MAE = {
  novo: 'Novo (entra no sim so)',
  'mudou-sem-mexer': 'Mudou e ninguem mexeu (entra no sim so)',
  editado: 'Editado na pasta-mae (pergunta um por um)',
  sumiu: 'Some, saiu do kit (pergunta um por um)',
}

function listagemDaMae({ kitNovo, mae, grupos }) {
  const versao = k => (existsSync(join(k, 'VERSAO')) ? readFileSync(join(k, 'VERSAO'), 'utf8').trim() : 'desconhecida')
  const l = [`Pasta-mae na versao ${versao(mae)}, kit novo na ${versao(kitNovo)}.`]
  for (const [g, titulo] of Object.entries(TITULOS_DA_MAE)) {
    l.push('', `${titulo}: ${grupos[g].length}`)
    for (const rel of grupos[g]) l.push(`  - ${rel}`)
  }
  return l.join('\n')
}

// 5.91 (bloco A, D1 a D5): a pasta-mae no mesmo trilho do projeto. Tudo que o motor grava ali mora em pasta
// _kit-anterior-*, que o .gitignore fechado da pasta-mae e o backup-pasta-mae.mjs ja deixam fora pelo nome
const MAE_PLANO = join('_kit-anterior-plano', 'plano.json')
// entra inteiro ou nao entra: o _modelo/ e o que o /setup e o /novo-projeto copiam, e o motor mora no _ferramentas/
export const BLOCO_DO_MOTOR = ['_modelo/', '_ferramentas/', 'VERSAO', '.claude/skills/setup/', '.claude/skills/novo-projeto/']
const doMotor = rel => BLOCO_DO_MOTOR.some(p => (p.endsWith('/') ? rel.startsWith(p) : rel === p))
// a conversa mexe neles depois do motor: entram sempre na copia
export const MISTOS_DA_MAE = ['.gitignore', '.claude/settings.json', 'RESPONDA-AQUI.txt']
// so a copia do aplicar e candidata; a copia manual de antes da 5.91 (_kit-anterior-<AAAA-MM-DD>/) fica fora
const RE_COPIA_MAE = /^_kit-anterior-\d+(?:\.\d+)*-\d{8}-\d{6}$/
export const ehCopiaDaMae = mae => n => RE_COPIA_MAE.test(n) && existsSync(join(mae, n, 'adicionados.json'))
export const PREFIXOS_MAE = { seguranca: '_kit-anterior-desfazer', desfeito: '_kit-anterior-desfeito-', tira: '_kit-anterior-' }

function hashOuNada(p) {
  return existsSync(p) ? hashArquivo(readFileSync(p)) : null
}

// o plano guarda os grupos e, por caminho, o hash na pasta-mae e no kit novo: editado de novo sem mudar
// de grupo e arquivo do kit novo trocado tambem deixam o plano velho (Codex comum do plano)
export function planoDaMae({ kitNovo, mae }) {
  const grupos = compararMae({ kitNovo, mae })
  const hashes = {}
  for (const rel of Object.values(grupos).flat().sort()) hashes[rel] = { mae: hashOuNada(join(mae, rel)), kit: hashOuNada(join(kitNovo, rel)) }
  const versaoKit = readFileSync(join(kitNovo, 'VERSAO'), 'utf8').trim()
  return { kitNovo, versaoKit, grupos, hashes }
}

// sem a linha do _kit-anterior-* depois de toda liberacao (!), o .gitignore ganha a linha no fim, no final de
// linha que o arquivo ja usa. O * sozinho nao conta: um !*/ depois dele traz a copia de volta (Codex final da
// 5.91), e o .gitignore do kit ja traz a linha no bloqueio. A linha datada da skill velha so barra aquela pasta
function garantirGitignoreDaMae(mae) {
  const p = join(mae, '.gitignore')
  const atual = existsSync(p) ? readFileSync(p, 'utf8') : ''
  const linhas = atual.split(/\r?\n/).map(l => l.trim())
  const ultima = linhas.map(l => /^\/?_kit-anterior-\*\/?$/.test(l)).lastIndexOf(true)
  if (ultima >= 0 && !linhas.slice(ultima + 1).some(l => l.startsWith('!'))) return
  const fim = atual.includes('\r\n') ? '\r\n' : '\n'
  writeFileSync(p, (atual && !atual.endsWith('\n') ? atual + fim : atual) + '/_kit-anterior-*/' + fim)
}

export function aplicarNaMae({ mae, tambem = [], semMotor = false, motor, agora = new Date() }) {
  const plano = lerJson(join(mae, MAE_PLANO), null)
  if (!plano) throw new Error('rode "mae plano <kit-novo>" antes de "mae aplicar"')
  const kitNovo = plano.kitNovo
  if (!existsSync(join(kitNovo, 'VERSAO'))) throw recusa('plano-velho', `o kit novo do plano sumiu do disco (${kitNovo}); rode "mae plano" de novo`)
  const atual = planoDaMae({ kitNovo, mae })
  if (JSON.stringify([atual.grupos, atual.hashes]) !== JSON.stringify([plano.grupos, plano.hashes]))
    throw recusa('plano-velho', 'a pasta-mae ou o kit novo mudou depois do plano; rode "mae plano" de novo')
  const { grupos } = plano
  for (const c of tambem) {
    if (!grupos.editado.includes(c) && !grupos.sumiu.includes(c)) throw recusa('aprovar-fora-do-plano', `fora do plano pra aprovar (so o editado e o que some): ${c}`)
  }
  if (semMotor) {
    const dentro = tambem.filter(doMotor)
    if (dentro.length) throw recusa('motor-pela-metade', `--sem-motor com item do bloco do motor no --tambem: ${dentro.join(', ')}`)
  } else {
    const faltam = [...grupos.editado, ...grupos.sumiu].filter(doMotor).filter(r => !tambem.includes(r))
    if (faltam.length) throw recusa('motor-pela-metade', `item do bloco do motor sem aprovacao: ${faltam.join(', ')}; aprovar todos no --tambem ou usar --sem-motor`)
  }
  const entra = rel => !semMotor || !doMotor(rel)
  const copiar = [...grupos.novo, ...grupos['mudou-sem-mexer']].filter(entra).concat(grupos.editado.filter(r => tambem.includes(r)))
  const remover = grupos.sumiu.filter(r => tambem.includes(r))

  // antes da copia de proposito: o desfazer devolve o .gitignore com a linha, porque a copia desfeita e a
  // _kit-anterior-desfazer-* ficam no disco e sem a linha iriam pro GitHub no add -A do auto-sync
  garantirGitignoreDaMae(mae)
  const backup = nomeLivre(mae, `_kit-anterior-${plano.versaoKit}`, agora)
  const pasta = join(mae, backup)
  mkdirSync(pasta, { recursive: true })
  for (const rel of [...copiar, ...remover, ...MISTOS_DA_MAE]) {
    if (!existsSync(join(mae, rel))) continue
    mkdirSync(dirname(join(pasta, 'arquivos', rel)), { recursive: true })
    copyFileSync(join(mae, rel), join(pasta, 'arquivos', rel))
  }
  // misto que nao existia e que a conversa cria depois do motor (settings.json, RESPONDA-AQUI.txt) sai no
  // desfazer; o .gitignore ja existe aqui (o garantirGitignoreDaMae roda antes), entao nunca entra (Codex comum do bloco A)
  writeFileSync(join(pasta, 'adicionados.json'), JSON.stringify([...copiar, ...MISTOS_DA_MAE].filter(rel => !existsSync(join(mae, rel))), null, 2) + '\n')
  // o desfazer roda pela copia do motor, mesmo com o bloco do motor recusado ou o kit baixado apagado
  copyFileSync(motor, join(pasta, 'atualizar-projeto.mjs'))

  for (const rel of copiar) {
    mkdirSync(dirname(join(mae, rel)), { recursive: true })
    copyFileSync(join(kitNovo, rel), join(mae, rel))
  }
  for (const rel of remover) {
    rmSync(join(mae, rel))
    limparVazias(mae, rel)
  }
  rmSync(dirname(join(mae, MAE_PLANO)), { recursive: true, force: true })
  return { backup, copiados: copiar, removidos: remover }
}

// So as opcoes que o motor conhece, sempre com valor. Opcao digitada errada (--tambme)
// para com erro: em silencio ela engolia o valor e nada era aprovado.
const OPCOES = ['kit', 'componentes', 'tambem', 'backup', 'mae', 'id']
const BANDEIRAS = ['registro', 'gravar', 'sem-motor']
function lerArgs(argv) {
  const o = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) { o._.push(argv[i]); continue }
    const nome = argv[i].slice(2)
    if (BANDEIRAS.includes(nome)) { o[nome] = true; continue }
    if (!OPCOES.includes(nome)) throw new Error(`opcao desconhecida: --${nome} (as que existem: ${OPCOES.map(x => '--' + x).join(', ')})`)
    if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) throw new Error(`--${nome} precisa de um valor`)
    o[nome] = argv[++i]
  }
  return o
}

function principal(argv) {
  const a = lerArgs(argv)
  const [cmd, alvo] = a._
  if (!cmd || !alvo) throw new Error('uso: plano|aplicar|conferir|registrar|desfazer|settings|pendentes <projeto> ... ou mae plano|aplicar|desfazer|<kit-novo> [--mae <pasta>] ...')
  if (cmd === 'mae') {
    // a mae padrao e a pasta de cima do motor: vale pro _ferramentas/ e pra copia dentro da _kit-anterior-*
    const mae = resolve(a.mae ?? join(dirname(fileURLToPath(import.meta.url)), '..'))
    const ehKit = k => {
      if (!existsSync(join(k, '_modelo', 'AGENTS.md')) || !existsSync(join(k, '.claude', 'skills', 'setup', 'SKILL.md')))
        throw recusa('fora-do-kit', `nao parece um kit SabinOS (sem _modelo/AGENTS.md e .claude/skills/setup/SKILL.md): ${k}`)
    }
    if (alvo === 'aplicar') {
      ehKit(mae)
      const r = aplicarNaMae({ mae, tambem: a.tambem ? a.tambem.split(',') : [], semMotor: a['sem-motor'] === true, motor: fileURLToPath(import.meta.url) })
      console.log(`Aplicado. Copiados: ${r.copiados.length}. Removidos: ${r.removidos.length}.`)
      console.log(`Copia de seguranca: ${r.backup}`)
      console.log(`Pra voltar: node ${r.backup}/atualizar-projeto.mjs mae desfazer`)
      return
    }
    if (alvo === 'desfazer') {
      const { backup: maisNova, outras } = escolherCopia(mae, ehCopiaDaMae(mae))
      const backup = a.backup ?? maisNova
      if (!backup) throw new Error('nenhuma copia de atualizacao da pasta-mae (_kit-anterior-<versao>-<data>/); pra voltar um desfazer, use --backup _kit-anterior-desfazer-...')
      if (!a.backup && outras.length) console.log(`Usando a mais nova (${backup}). Outras: ${outras.join(', ')}`)
      // o motor vai junto pra o desfazer deste desfazer rodar mesmo com o _ferramentas/ de antes. Lido antes,
      // porque rodando pela copia da _kit-anterior-*, a pasta dele muda de nome no desfazer
      const motor = readFileSync(fileURLToPath(import.meta.url))
      const r = desfazer({ projeto: mae, backup, dir: mae, prefixos: PREFIXOS_MAE })
      writeFileSync(join(mae, r.seguranca, 'atualizar-projeto.mjs'), motor)
      console.log(`Desfeito. Voltaram: ${r.restaurados.length}. Sairam: ${r.apagados.length}.`)
      console.log(`Copia de seguranca: ${r.seguranca}`)
      console.log(`Pra voltar este desfazer: node ${r.seguranca}/atualizar-projeto.mjs mae desfazer --backup ${r.seguranca}`)
      if (!r.renomeado) console.log(`Restauracao feita, mas nao consegui renomear ${backup}; apague ou renomeie a mao.`)
      return
    }
    // kit chamado plano, aplicar ou desfazer nao existe: e sempre pasta temporaria (D1)
    const plano = alvo === 'plano'
    if (plano && !a._[2]) throw new Error('uso: mae plano <kit-novo> [--mae <pasta>]')
    const kitNovo = resolve(plano ? a._[2] : alvo)
    for (const k of [kitNovo, mae]) ehKit(k)
    if (!plano) {
      console.log(listagemDaMae({ kitNovo, mae, grupos: compararMae({ kitNovo, mae }) }))
      console.log(`Pra aplicar com copia de seguranca e volta por comando: node "${fileURLToPath(import.meta.url)}" mae plano "${kitNovo}" --mae "${mae}"`)
      return
    }
    const p = planoDaMae({ kitNovo, mae })
    mkdirSync(dirname(join(mae, MAE_PLANO)), { recursive: true })
    writeFileSync(join(mae, MAE_PLANO), JSON.stringify(p, null, 2) + '\n')
    console.log(listagemDaMae({ kitNovo, mae, grupos: p.grupos }))
    const doBloco = [...p.grupos.editado, ...p.grupos.sumiu].filter(doMotor)
    console.log('')
    console.log(doBloco.length ? `Bloco do motor: ${doBloco.join(', ')} (aprovar todos no --tambem, ou --sem-motor deixa o bloco inteiro de fora)` : 'Bloco do motor: nada editado nem saindo; entra com o sim so')
    console.log(`Plano gravado em ${MAE_PLANO.split(sep).join('/')}. Depois do sim: mae aplicar --mae <pasta> [--tambem a,b] [--sem-motor]`)
    return
  }
  const projeto = resolve(alvo)
  if (!existsSync(join(projeto, '_contexto'))) throw recusa('fora-de-projeto', `nao parece projeto SabinOS (sem _contexto/): ${projeto}`)
  const kit = resolve(a.kit ?? join(dirname(fileURLToPath(import.meta.url)), '..'))
  const arqPlano = join(projeto, '.sabinos', 'plano.json')
  // 5.54 (comum do Bloco C): os dias do historico (30 ate a 5.78, 14 nas duas chaves desde a 5.103) entram no aplicar, depois do sim, e nunca no mae, que so
  // compara. O /atualizar-sabinos ja instalado roda o aplicar do motor da versao nova, entao a base que
  // ja existe pega o historico sem precisar de skill nova. Grava so no settings do usuario.
  const historicoDe = k => join(k, '_ferramentas', 'historico-app.mjs')

  if (cmd === 'plano') {
    const escolhidos = a.componentes === 'todos' ? 'todos' : (a.componentes ? a.componentes.split(',') : [])
    const plano = montarPlano({ kit, projeto, escolhidos })
    garantirGitignore(projeto)
    writeFileSync(arqPlano, JSON.stringify({ ...plano, kit }, null, 2) + '\n')
    console.log(resumo(plano))
    if (existsSync(historicoDe(kit))) console.log('Historico do app: o aplicar grava 14 dias de conversas guardadas no app e no VS Code ou terminal, no settings do computador (~/.claude/settings.json), por cima de outro prazo, e o idioma portugues do Claude e do microfone do chat, so se nenhum idioma foi escolhido')
    // 5.105: o aplicar liga os padroes do Claude pelo mesmo script; aqui so conta, sem gravar
    if (existsSync(join(kit, '_ferramentas', 'padroes-claude.mjs'))) console.log('Padroes do Claude: o aplicar liga no computador inteiro, no ~/.claude/settings.json e nas configuracoes do VS Code, o Remote Control (a conversa daqui no app do Claude do celular), os avisos no celular e o modo bypass (o Claude trabalha sem pedir permissao), e poe o Opus no nivel medio, com conversa mais longa antes de resumir, sem trocar outro modelo, nivel ou janela que a pessoa escolheu')
  } else if (cmd === 'aplicar') {
    if (!existsSync(arqPlano)) throw new Error('rode "plano" antes de "aplicar"')
    const plano = lerJson(arqPlano)
    const atual = montarPlano({ kit: plano.kit, projeto, escolhidos: plano.escolhidos })
    if (JSON.stringify(atual.itens) !== JSON.stringify(plano.itens)) throw recusa('plano-velho', 'o projeto mudou depois do plano; rode "plano" de novo')
    const r = aplicarPlano({ kit: plano.kit, projeto, plano, tambem: a.tambem ? a.tambem.split(',') : [], registro: a.registro === true })
    // o motor fica no projeto pra o desfazer funcionar mesmo depois que o kit baixado sumir
    copyFileSync(fileURLToPath(import.meta.url), join(projeto, '.sabinos', 'atualizar-projeto.mjs'))
    rmSync(arqPlano)
    console.log(`Aplicado. Copiados: ${r.copiados.length}. Removidos: ${r.removidos.length}.`)
    console.log(r.backup ? `Copia de seguranca: .sabinos/${r.backup}` : 'Nada trocado; so o registro da versao.')
    // falha no historico nao derruba o aplicar, que ja terminou
    if (existsSync(historicoDe(plano.kit))) {
      const h = spawnSync(process.execPath, [historicoDe(plano.kit)], { encoding: 'utf8' })
      console.log((h.stdout || '').trim() || 'Historico do app: nao deu pra rodar')
    }
  } else if (cmd === 'conferir') {
    const pend = montarPlano({ kit, projeto }).itens.filter(i => ['adicionar', 'trocar'].includes(i.acao))
    if (pend.length) {
      console.log(`Ainda falta: ${pend.map(i => i.caminho).join(', ')}`)
      process.exitCode = 1
    } else console.log('Tudo em dia com o kit.')
    for (const aviso of avisosDoBackup(projeto)) console.log(aviso)
  } else if (cmd === 'registrar') {
    registrarMudanca({ projeto, id: a._[2], estado: a._[3] })
    console.log(`Registrado: ${a._[2]} ${a._[3]}`)
  } else if (cmd === 'desfazer') {
    // desfeito-* fica de fora, e antes-desfazer-* tambem: desfazer a volta reaplicaria a atualizacao, so com --backup.
    const { backup: maisNova, outras } = escolherCopia(join(projeto, '.sabinos'), n => n.startsWith('antes-') && !n.startsWith('antes-desfazer-'))
    const backup = a.backup ?? maisNova
    if (!backup) throw new Error('nenhuma copia de seguranca de atualizacao em .sabinos/ (pra voltar um desfazer, use --backup antes-desfazer-...)')
    if (!a.backup && outras.length) console.log(`Usando a mais nova (${backup}). Outras: ${outras.join(', ')}`)
    const r = desfazer({ projeto, backup })
    console.log(`Desfeito. Voltaram: ${r.restaurados.length}. Sairam: ${r.apagados.length}.`)
    console.log(`Copia de seguranca: .sabinos/${r.seguranca}`)
    if (!r.renomeado) console.log(`Restauracao feita, mas nao consegui renomear .sabinos/${backup}; apague ou renomeie a mao.`)
  } else if (cmd === 'settings') {
    const arqProjeto = join(projeto, '.claude', 'settings.json')
    if (!existsSync(arqProjeto)) throw new Error('o projeto nao tem .claude/settings.json: copiar o do _modelo do kit, como no /setup')
    const daPessoa = lerJson(arqProjeto)
    const { settings, faltava, tirou } = mesclarSettings(daPessoa, lerJson(join(kit, '_modelo', '.claude', 'settings.json')))
    const listas = s => JSON.stringify({
      deny: s.permissions?.deny ?? [], ask: s.permissions?.ask ?? [], allow: s.permissions?.allow ?? [],
      travaDoMcp: (s.hooks?.PreToolUse ?? []).some(citaMcp), travaDaEdicao: (s.hooks?.PreToolUse ?? []).some(citaEdicao), anotacaoDoNavegador: (s.hooks?.SessionStart ?? []).some(citaMcp),
      avisoDeFechamento: Object.keys(EVENTOS_DO_AVISO).every(ev => (s.hooks?.[ev] ?? []).some(citaAviso)),
      travaDaHora: (s.hooks?.PreToolUse ?? []).some(citaHora),
      travaDoHeredoc: (s.hooks?.PreToolUse ?? []).some(citaHeredoc),
    })
    console.log(`antes: ${listas(daPessoa)}`)
    console.log(`depois: ${listas(settings)}`)
    if (faltava.length) console.log(`Falta: ${faltava.join(', ')}`)
    if (tirou.length) console.log(`Sai (o kit tirou): ${tirou.join(', ')}`)
    if (!faltava.length && !tirou.length) console.log('Nada a juntar nem a tirar: o settings.json ja esta como o kit.')
    if (a.gravar) {
      // com onFailure block, chamar a trava sem o arquivo barraria toda ferramenta de fora
      if (!existsSync(join(projeto, '.claude', 'hooks', 'barrar-mcp.mjs'))) throw recusa('settings-sem-trava', 'falta o .claude/hooks/barrar-mcp.mjs no projeto: rodar o aplicar antes')
      // 5.54 (C2): hook do aviso sem o script da erro de hook em toda conversa nova e compactacao
      const chamaAviso = Object.keys(EVENTOS_DO_AVISO).some(ev => (settings.hooks?.[ev] ?? []).some(citaAviso))
      if (chamaAviso && !existsSync(join(projeto, '.claude', 'hooks', 'aviso-fechamento.mjs'))) throw recusa('settings-sem-trava', 'falta o .claude/hooks/aviso-fechamento.mjs no projeto: rodar o aplicar antes')
      // 5.76 (bloco D, decisao 14): o ask da permissao escrita so sai com a trava nova no lugar, a que le a Edit e tem
      // a lib do fiscal; com a velha, o autonomia.md ficaria sem conferencia nenhuma pela Edit
      if ((settings.hooks?.PreToolUse ?? []).some(citaEdicao)) {
        const trava = join(projeto, '.claude', 'hooks', 'barrar-perigoso.mjs')
        let texto = ''
        try { texto = readFileSync(trava, 'utf8') } catch {}
        if (!texto.includes("'--edicao'") || !existsSync(join(projeto, '.claude', 'hooks', 'lib', 'fiscal-ia.mjs')))
          throw recusa('settings-trava-velha', 'o .claude/hooks/barrar-perigoso.mjs do projeto e de antes da 5.76 (nao le a Edit) ou falta a .claude/hooks/lib/: rodar o aplicar antes')
      }
      // 5.90 (C): a trava da hora sem o script daria erro de hook em toda edicao
      if ((settings.hooks?.PreToolUse ?? []).some(citaHora) && !existsSync(join(projeto, '.claude', 'hooks', 'hora-diario.mjs'))) throw recusa('settings-sem-trava', 'falta o .claude/hooks/hora-diario.mjs no projeto: rodar o aplicar antes')
      // 5.92 (E): a trava do heredoc sem o script daria erro de hook em todo comando
      if ((settings.hooks?.PreToolUse ?? []).some(citaHeredoc) && !existsSync(join(projeto, '.claude', 'hooks', 'heredoc-barra.mjs'))) throw recusa('settings-sem-trava', 'falta o .claude/hooks/heredoc-barra.mjs no projeto: rodar o aplicar antes')
      const texto = JSON.stringify(settings, null, 2) + '\n'
      JSON.parse(texto)
      writeFileSync(arqProjeto, texto)
      console.log('Gravado.')
    }
  } else if (cmd === 'pendentes') {
    // sem --id: o "Como usar" (migracao do CLAUDE.md, reavaliar por grupo; Codex comum do desenho) e a lista
    const p = pendentes({ kit, projeto })
    if (a.id) {
      const e = p.entradas.find(x => x.id === a.id)
      if (!e) throw new Error(`entrada desconhecida no mudancas.md: ${a.id}`)
      console.log(e.bloco)
      return
    }
    console.log(p.comoUsar)
    console.log('')
    console.log(`Pendentes (${p.base ? `entradas depois da ${p.base}` : 'sem versao base: so o recibo filtra'}), na ordem do arquivo:`)
    for (const e of p.lista) console.log(`${e.id} | Desde ${e.desde ?? '?'} | Te afeta se: ${e.teAfetaSe ?? '?'} | Pra você: ${e.praVoce ?? '?'}`)
    console.log(`faltam ${p.lista.length}`)
  } else throw new Error(`comando desconhecido: ${cmd}`)
}

// Compara os caminhos reais: chamado por junção ou link (a ponte .agents/skills), o argv vem
// com o atalho e o import.meta.url já resolvido, e a comparação crua dava falso calado.
function chamadoDireto() {
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (chamadoDireto()) {
  try { principal(process.argv.slice(2)) } catch (e) {
    console.error(e.trava ? e.message : `erro: ${e.message}`)
    process.exit(1)
  }
}
