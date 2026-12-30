#!/usr/bin/env node
// Gates de qualidade do kit SabinOS (pasta-mae + _modelo). Nenhum zip sai com gate vermelho.
// Uso: node verificar-kit.mjs <caminho-do-kit>
import { readFileSync, readdirSync, lstatSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs'
import { join, relative, dirname, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { hashArquivo, ignorado, componenteDe, vaiNaTabelaMae, PERMISSOES_DO_KIT } from './atualizar-projeto.mjs'
// a mesma lista de cara de chave do backup automatico do aluno: o zip nunca sai com o que
// o backup dele seguraria
import { caraDeChave } from '../_modelo/.claude/hooks/auto-sync.mjs'

// 5.60 (bloco 3): Desde e Pra você alimentam o "pendentes" do atualizar-projeto
const CAMPOS_MUDANCA = ['Desde', 'Pra você', 'O que é', 'Por quê', 'Te afeta se', 'Como aplicar', 'Como testar']

// 5.65: agente do _modelo que so le arquivo, com a lista exata de ferramentas (Gate 2)
export const SO_LEITURA = { 'diretoria-cadeira.md': ['Read', 'Grep', 'Glob'], 'conselho-conselheiro.md': ['Read', 'Grep', 'Glob'] }

// A lista de termos proibidos do Gate 1 (nomes, marcas, ids da operacao de origem) mora na
// bancada de desenvolvimento, em bancada/proibidos.json, fora do kit: este arquivo vai no zip
// e no repositorio publico, e a lista escrita aqui seria ela mesma o vazamento. Na pasta-mae
// do aluno o arquivo nao existe, a lista fica vazia e so os detectores estruturais rodam.
const CAMINHO_PROIBIDOS = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'bancada', 'proibidos.json')
const GERADOR_IMPRESSOES = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'bancada', 'gerar-impressoes.mjs')

export function carregarProibidos(caminho = CAMINHO_PROIBIDOS) {
  if (!existsSync(caminho)) return []
  const termos = JSON.parse(readFileSync(caminho, 'utf8')).termos
  return Array.isArray(termos) ? termos : []
}
// excecao escrita do dono, por arquivo e por termo ({ "caminho no kit": ["termo"] }), na mesma lista
export function carregarExcecoes(caminho = CAMINHO_PROIBIDOS) {
  if (!existsSync(caminho)) return {}
  const ex = JSON.parse(readFileSync(caminho, 'utf8')).excecoes
  return ex && typeof ex === 'object' ? ex : {}
}
export const termoDoAchado = (detalhe) => detalhe.match(/^termo proibido: (.+?)(?: \(com espaco, pontuacao ou acento\))?$/)?.[1] ?? null
// termos permitidos: nome do produto (sabinos) nao pode acusar falso positivo do mesmo nome sem o "s" final
const PERMITIDOS = [/sabinos/gi, /sabinos\.zip/gi]
const RE_MLB = /\bMLB\d{6,}\b/
const RE_SEGREDO = /(API_KEY|ACCESS_TOKEN|REFRESH_TOKEN|CLIENT_SECRET|BOT_TOKEN|_SECRET|_PASS|_PASSWORD)\s*[:=]\s*['"]?([A-Za-z0-9._\-]{8,})/g
// valor que e placeholder ou leitura de variavel, nao chave real
const RE_PLACEHOLDER = /xxx|aqui|exemplo|placeholder|process\.env|sua.?chave|seu.?token/i
const RE_LINK = /\[[^\]]*\]\(([^)]+)\)/g
// Gate 6: dependencia de Windows chumbada (exportado pro teste dos guias na bancada)
export const RE_WIN = /(?:\b[A-Z]:[\\/]{1,2}[\w\\/]|schtasks|\.bat\b|\\\\Users\\\\)/i
// linha que ensina Windows e Mac juntos passa (exportado pro conferir-prototipo da bancada)
export const RE_ENSINA = /windows.*mac|mac.*windows/i

// Gate 14: terminal e da IA. Texto que vai pro aluno nunca manda ele digitar, rodar ou colar
// comando no terminal; quem roda e o Claude, o Codex ou outra IA. Exportado pro teste dos guias
// na bancada, como o vazamentosNoTexto. A frase so conta com verbo de ordem (digite, rode, cole,
// execute, escreva) junto de um terminal: "digite / no chat" e "o script escreve no terminal" passam.
// o cmd seguido de + e o atalho do Mac (Cmd+Q), nunca o prompt do Windows (5.54, achado 26)
const TERMINAL = '(?:terminal|power ?shell|prompt de comando|cmd(?! ?\\+)|linha de comando|git bash|bash)'
const VERBO_TERMINAL = '(?:digit(?:e|ar)|rod(?:e|ar)|col(?:e|a|ar)|execut(?:e|ar)|escrev(?:a|er))'
const ARTIGO_TERMINAL = '(?:um |uma |outro |outra |o |a |seu |sua )?'
export const RES_TERMINAL = [
  // "digite no terminal", "cole no PowerShell", "rode isto num terminal novo"
  new RegExp(`\\b${VERBO_TERMINAL}\\b[^.!?\\n]{0,60}?\\b(?:n[oa]|numa?|pel[oa]|dentro d[oa]|em) ${ARTIGO_TERMINAL}${TERMINAL}\\b`, 'i'),
  // "abra o terminal e rode", "abra o Terminal (ou PowerShell) e digite"
  new RegExp(`\\babr(?:a|e|ir)\\b ${ARTIGO_TERMINAL}${TERMINAL}\\b[^.!?\\n]{0,80}?\\b${VERBO_TERMINAL}\\b`, 'i'),
  // "no Prompt de Comando digite", "no terminal, rode"
  new RegExp(`\\b(?:n[oa]|pel[oa]) ${ARTIGO_TERMINAL}${TERMINAL}\\b[ ,:]{1,3}${VERBO_TERMINAL}\\b`, 'i'),
]
// ultimo caso legitimo: a marca fica na propria linha e exige o motivo escrito. Mora no texto, e
// nao na bancada como as excecoes do Gate 1, porque o /atualizar-kit roda este gate na pasta-mae
// do aluno, onde a bancada nao existe: excecao fora do kit deixaria o gate vermelho la.
const MARCA_ULTIMO_CASO = /<!--\s*ultimo-caso:\s*[^\s>-][^>]*-->/i
// aspas retas e curvas (U+201C e U+201D, montadas por codigo pra nao sumirem numa gravacao)
const ABRE = String.fromCharCode(0x201c), FECHA = String.fromCharCode(0x201d)
const RE_ASPAS = new RegExp(`"([^"]+)"|${ABRE}([^${FECHA}]+)${FECHA}`, 'g')
// arquivos que falam direto com o aluno: a linha inteira conta. O resto dos .md (SKILL.md,
// agentes, AGENTS.md, templates de skill) e lido pela IA, e ali so conta a fala que ela
// repassa: linha de citacao (> ...) e trecho entre aspas, fora de bloco de codigo.
export const RE_FALA_DIRETA = /^(?:README\.md|COMECE-AQUI\.md|RESPONDA-AQUI\.txt|_modelo\/README\.md|_modelo\/dados\/README\.md|docs\/.+\.md|_modelo\/templates\/[^/]+\.html)$/

export function terminalProAluno(txt, soFala = false) {
  const achados = []
  let cerca = false
  txt.split(/\r?\n/).forEach((l, i) => {
    if (/^\s*(```|~~~)/.test(l)) { cerca = !cerca; return }
    if (cerca && soFala) return
    if (MARCA_ULTIMO_CASO.test(l)) return
    // tag de html vira espaco, e o acento sai como no termoEspacado do Gate 1
    const limpa = l.replace(/<[^>]+>/g, ' ').normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ')
    let trechos = [limpa]
    if (soFala) {
      const semCodigo = limpa.replace(/`[^`]*`/g, '')
      trechos = [...semCodigo.matchAll(RE_ASPAS)].map(m => m[1] ?? m[2])
      const citacao = semCodigo.match(/^\s*>\s?(.*)$/)
      if (citacao) trechos.push(citacao[1])
    }
    const t = trechos.find(t => RES_TERMINAL.some(re => re.test(t)))
    if (t) achados.push({ linha: i + 1, trecho: t.trim().slice(0, 100) })
  })
  return achados
}

// Gate 15: frase que nega uma coisa pra afirmar outra logo depois (regra 1 do kit). A regra mora
// na /humanizar (a R-1 do varrer.mjs). O import e dinamico: varrer quebrado vira naoRodou do 15 e
// os outros gates seguem rodando. Trecho entre aspas (retas, ate uma quebra de linha dentro, ou
// curvas), entre crases ou em bloco de codigo cita o proibido e passa: o conteudo vira x do mesmo
// tamanho, pra linha bater com o arquivo. Exportado pro teste dos guias na bancada.
let contrasteR1 = null, erroR1 = ''
try { ({ contraste: contrasteR1 } = await import('../_modelo/.claude/skills/humanizar/scripts/varrer.mjs')) } catch (e) { erroR1 = e.message }
const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' }
// acento por nome (&atilde;, &Eacute;, &ccedil;): a letra mais a marca combinante, depois NFC.
// As marcas se montam por codigo (U+0301, U+0300, U+0302, U+0303, U+0327, U+0308).
const MARCA_DE = { acute: 0x301, grave: 0x300, circ: 0x302, tilde: 0x303, cedil: 0x327, uml: 0x308 }
const RE_ENTIDADE = /&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|nbsp)|([a-z])(acute|grave|circ|tilde|cedil|uml));/gi
const RE_CITADO = new RegExp('"[^"\\n]*(?:\\n[^"\\n]*)?"|' + ABRE + '[^' + FECHA + ']*' + FECHA + '|`[^`\\n]*`', 'g')
const apagar = m => m.replace(/[^\n]/g, 'x')

// bloco de codigo: fecha so com a mesma marca (crase ou til) e pelo menos o mesmo tamanho da
// abertura, como no Markdown; cerca de 4 crases guarda linha de 3 dentro
function semCitado(txt) {
  let cerca = null
  return txt.split('\n').map(l => {
    const m = l.match(/^\s*(`{3,}|~{3,})/)
    if (m && !cerca) { cerca = m[1]; return '' }
    if (m && cerca && m[1][0] === cerca[0] && m[1].length >= cerca.length && !l.trim().slice(m[1].length).trim()) { cerca = null; return '' }
    return cerca ? '' : l
  }).join('\n').replace(RE_CITADO, apagar)
}

// html: tag vira espaco e entidade vira o caractere (acento escrito como &#233; ou &eacute; tambem conta)
function deEntidade(m, dec, hex, nome, letra, marca) {
  if (nome) return ENTIDADES[nome.toLowerCase()]
  if (letra) return MARCA_DE[marca.toLowerCase()] ? (letra + String.fromCharCode(MARCA_DE[marca.toLowerCase()])).normalize('NFC') : m
  const c = dec ? Number(dec) : parseInt(hex, 16)
  return c === 10 || c === 13 ? ' ' : c > 0x10ffff ? m : String.fromCodePoint(c)
}

export function contrasteNoTexto(txt, html = false) {
  if (!contrasteR1) throw new Error(`a R-1 da /humanizar nao carregou (${erroR1})`)
  let t = String(txt).replace(/\r\n?/g, '\n')
  if (html) t = t.replace(/<[^>]*>/g, m => m.replace(/[^\n]/g, ' ')).replace(RE_ENTIDADE, deEntidade)
  // o trecho sai da linha original, sem a mascara de x
  const linhas = t.split('\n')
  return contrasteR1(semCitado(t)).map(o => ({ linha: o.linha, trecho: linhas[o.linha - 1].trim().slice(0, 120) }))
}

// Gate 9 (gate humano do gasto): o teto limite_gasto_usd e trava a mais, e o "pode ir" vale pra
// todo gasto. Paragrafo ou item de lista que liga o "pode ir" a gasto "acima de" teto deixa a IA
// gastar calada abaixo dele (a /mercado-livre dizia isso ate a 5.19). Desde a 5.37 vale o mesmo pro
// orcamento do mes e o saldo: "dentro do orcamento roda sem pedir" troca o "pode ir" pelo orcamento, e
// a decisao de 2026-10-30 foi o orcamento como limite a mais. Devolve a linha de cada um.
// 5.52 (chat 3): o "todo gasto" isenta so a primeira regra (o teto como trava a mais). Ate a 5.51 o bloco com "todo
// gasto" passava inteiro, e "todo gasto pede o pode ir; dentro do orcamento roda sem pedir" saia limpo.
export function podeIrSoAcimaDoTeto(txt) {
  return blocos(txt).filter(({ texto: t }) => {
    // bloco que ja diz a regra pra todo gasto pode falar do teto como trava a mais
    const todoGasto = /\btodo gasto\b|mesmo (?:[\p{L} ]+ e )?(?:dentro|abaixo) do (?:teto|or[cç]amento)/iu.test(t)
    if (!todoGasto && /gastos? acima d[eo] (?:`?limite_gasto_usd`?|teto|limite|or[cç]amento|saldo)/iu.test(t) && /pode ir/i.test(t)) return true
    return /(?:dentro|abaixo) d[oa] (?:or[cç]amento|saldo)|cabe no (?:or[cç]amento|saldo)|com saldo\b/iu.test(t)
      && /sem (?:pedir|perguntar|o ["“]?pode ir)|n[aã]o precisa (?:pedir|perguntar|do ["“]?pode ir)|dispensa o ["“]?pode ir/iu.test(t)
  }).map(b => b.ini)
}

// Gate 9 (permissao de gasto, 5.52, decisao 1): a unica autorizacao previa de gasto e a permissao escrita no
// _contexto/autonomia.md. Paragrafo ou item que fala de gasto e manda gastar "sem pedir", "sem perguntar" ou
// "avisar depois" tem de citar o autonomia.md ou a permissao ali mesmo, senao a IA gasta calada sem ela.
// 5.52 (chat 3, conserto da interna): custa/custo, qualquer forma de gastar (gaste, gastei) e credito tambem falam de gasto
const FALA_DE_GASTO = /\bgast\p{L}*|dinheiro|\bpag[oa]s?\b|cobran[cç]a|\bcobra\b|\bcust(?:a|am|o|os)\b|\bcr[eé]ditos?\b/iu
// "sem perguntar de novo" e o sim que ja citou o valor (o --acima-do-teto), nao gasto sem pedir.
// 5.52 (chat 3, conserto da interna): "avisa logo depois", "nao precisa pedir" e "sem esperar o pode ir" tambem
const SEM_PEDIR = /\bsem (?:pedir|perguntar)\b(?! de novo)|\bavis\p{L}* (?:\p{L}+ ){0,2}depois\b|\bn[aã]o precisa (?:pedir|perguntar)\b|\bsem esperar (?:o |pelo )?["“]?pode ir/iu
// a outra excecao escrita da regra 4 (decisao 16): uso dentro da assinatura (a cota do plano) roda sem pedir.
// A permissao so isenta quando o trecho a afirma: "sem permissao" ou "sem a permissao" nao vale
// Codex comum (5.52, chat 3, duas voltas): a permissao (autonomia.md ou a palavra permissao) so isenta afirmada. Na
// mesma frase (do . ! ? ; seguido de espaco, ou do comeco da linha, ate a mencao), um "sem" ou "nao" antes dela, a
// qualquer distancia, nega; o "sem pedir", "sem perguntar", "sem esperar" e "nao precisa pedir" da propria frase de
// gasto nao contam como negacao.
// Codex final (5.52, chat 3): a assinatura e a cota do plano seguem a mesma regra, e "fora da/do" tambem nega:
// "Sem assinatura, gasta sem pedir" e "Fora da cota do plano, gasta sem perguntar" nao isentam. O "sem cobranca"
// diz que nao custa e tambem nao conta: "sem cobranca por imagem dentro da cota do plano" isenta
const MENCAO_PERMISSAO = /autonomia\.md|permiss[aã]o|assinatura|cota do (?:seu )?plano/giu
const FRASE_DE_GASTO = /\bsem (?:pedir|perguntar|esperar|cobran[cç]a)(?![\p{L}])|\bn[aã]o precisa (?:pedir|perguntar)\b/giu
const NEGACAO = /(?<![\p{L}])(?:sem|n[aã]o|fora d[ao])(?![\p{L}])/iu
function citaPermissaoAfirmada(t) {
  for (const frase of t.split(/[.!?;](?=\s|$)|\r?\n/)) {
    for (const m of frase.matchAll(MENCAO_PERMISSAO)) {
      if (!NEGACAO.test(frase.slice(0, m.index).replace(FRASE_DE_GASTO, ''))) return true
    }
  }
  return false
}
export function gastoSemPedirSemPermissao(txt) {
  return blocos(txt).filter(({ texto: t }) => FALA_DE_GASTO.test(t) && SEM_PEDIR.test(t) && !citaPermissaoAfirmada(t)).map(b => b.ini)
}

// Gate 9 (Codex avulso): passar da cota do plano gasta o credito avulso que a pessoa comprou, e
// ate a 5.19 a /mercado-livre e a /gerar-imagens so avisavam e geravam. Paragrafo ou item que fala
// do credito avulso tem de pedir o "pode ir" ali mesmo (decisao da 5.20, chat 5).
export function codexAvulsoSemPodeIr(txt) {
  return blocos(txt).filter(({ texto: t }) => /cr[eé]ditos? avulsos?/i.test(t) && !/pode ir/i.test(t)).map(b => b.ini)
}

// Paragrafo ou item de lista, com a linha onde comeca. Linha de tabela e cerca de codigo sao bloco
// proprio: nao grudam no paragrafo vizinho
function blocos(txt) {
  const saida = []
  let bloco = [], ini = 0
  const fechar = () => {
    if (bloco.length) saida.push({ ini, texto: bloco.join(' ') })
    bloco = []
  }
  const sozinha = l => /^\s*(?:\||```)/.test(l)
  let anterior = ''
  String(txt).split(/\r?\n/).forEach((l, i) => {
    if (!l.trim() || /^\s*(?:[-*]|\d+\.)\s/.test(l) || sozinha(l) || sozinha(anterior)) fechar()
    anterior = l
    if (!l.trim()) return
    if (!bloco.length) ini = i + 1
    bloco.push(l.trim())
  })
  fechar()
  return saida
}

// Detectores de conteudo do Gate 1 sobre um texto: devolve o detalhe de cada achado.
// Exportado pro teste dos guias na bancada, que moram fora do kit e o gate nunca olha.
export function vazamentosNoTexto(txt, proibidos) {
  const achados = []
  let baixo = txt.toLowerCase()
  for (const re of PERMITIDOS) baixo = baixo.replace(re, '')
  let semAcento = null
  for (const termo of proibidos) {
    if (baixo.includes(termo)) { achados.push(`termo proibido: ${termo}`); continue }
    // o mesmo termo com espaco, ponto, hifen ou sublinhado entre as letras, ou com acento
    // ("Nome Sobrenome" contra "nomesobrenome"), so em fronteira de palavra: sem ela, palavras vizinhas
    // no codigo ("start, flux") formariam um termo (medido no pacote de estilos da 5.9)
    semAcento ??= baixo.normalize('NFD').replace(/\p{M}/gu, '')
    if (termoEspacado(termo).test(semAcento)) achados.push(`termo proibido: ${termo} (com espaco, pontuacao ou acento)`)
  }
  if (RE_MLB.test(txt)) achados.push('id de anuncio (MLB)')
  for (const m of txt.matchAll(RE_SEGREDO)) {
    if (!RE_PLACEHOLDER.test(m[2])) achados.push(`valor de segredo atribuido (${m[1]})`)
  }
  txt.split(/\r?\n/).forEach((l, i) => {
    const tipo = caraDeChave(l)
    if (tipo) achados.push(`cara de ${tipo} (linha ${i + 1})`)
  })
  return achados
}

const OBRIGATORIOS = [
  'COMECE-AQUI.md', 'README.md', 'CLAUDE.md', 'AGENTS.md', 'RESPONDA-AQUI.txt', '.gitignore',
  '.claude/settings.json',
  '.claude/skills/setup/SKILL.md', '.claude/skills/novo-projeto/SKILL.md',
  // 5.92: o setup e o novo-projeto partidos leem cada referencia no ponto do ponteiro
  ...['programas', 'outra-ia', 'conversa', 'pacote-trafego', 'pacote-marketplace', 'pacote-video', 'pacote-video-produto',
    'pacote-midia-social', 'pacote-loja', 'pacote-extrato', 'pacote-criar-app', 'copiar', 'ponte-codex', 'bem-vindo']
    .map(r => `.claude/skills/setup/referencias/${r}.md`),
  '.claude/skills/novo-projeto/referencias/rota-leve.md', '.claude/skills/novo-projeto/referencias/copiar.md',
  '.claude/skills/find-skills/SKILL.md', '.claude/skills/syncar/SKILL.md',
  '.claude/skills/atualizar-kit/SKILL.md',
  '_ferramentas/verificar-kit.mjs', '_ferramentas/backup-pasta-mae.mjs',
  // 5.108: o AGENTS.md da pasta-mae manda ler o resto das regras dela aqui, fora da heranca dos projetos
  '_ferramentas/regras-da-pasta-mae.md',
  // 5.54 (C4): o /setup e o /atualizar-kit chamam no fim pro historico do app (30 dias ate a 5.78, 14 nas duas chaves desde a 5.103)
  '_ferramentas/historico-app.mjs',
  // 5.105: o historico-app.mjs chama os padroes do computador (modelo, janela, Remote Control e bypass)
  '_ferramentas/padroes-claude.mjs',
  // 5.66: o /setup grava pelo importar a resposta que a pessoa trouxe de outra IA
  '_ferramentas/respostas.mjs',
  // 5.66: o settings da pasta-mae chama o hook da hora no UserPromptSubmit e no PostToolUse da AskUserQuestion
  '_ferramentas/hora-local.mjs',
  '_ferramentas/lib/README.md', '_ferramentas/lib/watchdog.mjs',
  '_ferramentas/lib/fetch-timeout.mjs', '_ferramentas/lib/boot-guard.mjs',
  '_ferramentas/lib/backup-env.mjs',
  'docs/roadmap-avancado.md',
  '_modelo/CLAUDE.md', '_modelo/AGENTS.md', '_modelo/.gitignore', '_modelo/.claude/settings.json',
  // merge=union do diario e das decisoes: sem ele o auto-sync de equipe para em todo diario
  '_modelo/.gitattributes',
  '_modelo/.claude/hooks/barrar-perigoso.mjs',
  '_modelo/.claude/hooks/auto-sync.mjs',
  // 5.54 (C1): o settings chama o aviso no SessionStart e no PreCompact
  '_modelo/.claude/hooks/aviso-fechamento.mjs',
  // 5.105: o aviso-fechamento e o settings da pasta-mae chamam pra devolver os pedidos depois do resumo
  '_modelo/.claude/hooks/pedidos-conversa.mjs',
  // 5.90 (C): o settings chama a trava da hora do diario no Edit, Write e MultiEdit
  '_modelo/.claude/hooks/hora-diario.mjs',
  // 5.92 (E): o settings chama a trava do heredoc com barra invertida no Bash
  '_modelo/.claude/hooks/heredoc-barra.mjs',
  // 5.28: o settings chama o hook do MCP com onFailure block; sem o arquivo, toda ferramenta de fora barra
  '_modelo/.claude/hooks/barrar-mcp.mjs',
  // a regra curta do AGENTS.md do molde manda ler o detalhe aqui (5.7, D.1)
  '_modelo/.claude/detalhe-regras.md',
  '_modelo/_contexto/empresa.md', '_modelo/_contexto/preferencias.md',
  '_modelo/_contexto/estrategia.md', '_modelo/_contexto/agora.md',
  '_modelo/_contexto/licoes.md', '_modelo/_contexto/ferramentas.md',
  '_modelo/marca/design-guide.md', '_modelo/marca/tom-de-voz.md', '_modelo/marca/nomes.md', '_modelo/dados/README.md',
  '_modelo/templates/bem-vindo.template.html',
  '_modelo/.claude/skills/iniciar/SKILL.md', '_modelo/.claude/skills/conectar/SKILL.md',
  '_modelo/.claude/skills/mapear/SKILL.md', '_modelo/.claude/skills/atualizar/SKILL.md',
  '_modelo/.claude/skills/syncar/SKILL.md', '_modelo/.claude/skills/assistir-video/SKILL.md',
  '_modelo/.claude/skills/transcribe/SKILL.md', '_modelo/.claude/skills/bastao/SKILL.md',
  '_modelo/.claude/skills/find-skills/SKILL.md', '_modelo/.claude/skills/otimizar-pc/SKILL.md',
  '_modelo/.claude/skills/checar/SKILL.md',
  '_modelo/.claude/skills/trafego/SKILL.md',
  '_modelo/.claude/skills/trafego/referencias/metodo.md',
  '_modelo/.claude/skills/trafego/referencias/regua-exemplo.md',
  '_modelo/.claude/skills/trafego/scripts/regua.mjs',
  '_modelo/.claude/skills/trafego/scripts/faixas.mjs',
  '_modelo/.claude/skills/comecar-a-vender/SKILL.md',
  '_modelo/.claude/skills/comecar-a-vender/referencias/fatos.md',
  '_modelo/.claude/skills/comecar-a-vender/scripts/fatos.mjs',
  '_modelo/.claude/skills/agendar/SKILL.md',
  '_modelo/.claude/skills/agendar/scripts/motor.mjs',
  '_modelo/.claude/skills/agendar/scripts/agendador.mjs',
  '_modelo/.claude/skills/agendar/scripts/avisar.mjs',
  '_modelo/.claude/skills/agendar/scripts/receita.mjs',
  '_modelo/.claude/skills/agendar/scripts/registro.mjs',
  '_modelo/.claude/skills/agendar/scripts/lib/raiz.mjs',
  '_modelo/.claude/skills/agendar/scripts/lib/env.mjs',
  '_modelo/.claude/skills/agendar/scripts/lib/boot-guard.mjs',
  '_modelo/.claude/skills/agendar/scripts/lib/watchdog.mjs',
  '_modelo/.claude/skills/agendar/scripts/lib/fetch-timeout.mjs',
  '_modelo/templates/ferramentas/catalogo.md', '_modelo/templates/skills/catalogo.md',
  '_modelo/templates/skills/financeiro.md', '_modelo/templates/skills/copy-venda.md',
  '_modelo/templates/perfis/agents-md-agencia.md', '_modelo/templates/perfis/agents-md-empresa.md',
  '_modelo/templates/perfis/agents-md-freelancer.md', '_modelo/templates/perfis/agents-md-solopreneur.md',
  '_modelo/.claude/skills/mercado-livre/SKILL.md',
  '_modelo/.claude/skills/mercado-livre/package.json',
  '_modelo/.claude/skills/mercado-livre/referencias/configuracao-exemplo.md',
  '_modelo/.claude/skills/mercado-livre/referencias/contratos.md',
  '_modelo/.claude/skills/mercado-livre/referencias/regras-ml.md',
  '_modelo/.claude/skills/mercado-livre/referencias/precificacao.md',
  '_modelo/.claude/skills/mercado-livre/referencias/clips.md',
  '_modelo/.claude/skills/mercado-livre/referencias/navegador.md',
  // 5.29: a escada do /conectar e os cuidados do navegador, agora no nucleo
  '_modelo/.claude/skills/conectar/referencias/navegador.md',
  '_modelo/.claude/skills/conectar/referencias/escada.md',
  '_modelo/.claude/skills/mercado-livre/scripts/abrir-chrome.mjs',
  '_modelo/.claude/skills/mercado-livre/scripts/autorizar.mjs',
  '_modelo/.claude/skills/mercado-livre/scripts/lib/raiz.mjs',
  '_modelo/.claude/skills/mercado-livre/scripts/lib/env.mjs',
  '_modelo/.claude/skills/mercado-livre/scripts/lib/tokens.mjs',
  '_modelo/.claude/skills/mercado-livre/scripts/lib/fetch-timeout.mjs',
  '_modelo/.claude/skills/video-produto/scripts/lib/fetch-timeout.mjs',
  '_modelo/.claude/skills/mercado-livre/scripts/lib/config.mjs',
  '_modelo/.claude/skills/mercado-livre/scripts/lib/chrome.mjs',
  // 5.28 (D4): a lib de navegador unica no nucleo; as cascas do ML e do MS importam dela
  '_modelo/.claude/skills/conectar/scripts/lib/navegador.mjs',
  '_modelo/.claude/skills/conectar/scripts/lib/raiz.mjs',
  '_modelo/.claude/skills/conectar/scripts/porta.mjs',
  '_modelo/.claude/skills/conectar/scripts/abrir-chrome.mjs',
  '_modelo/.claude/skills/midia-social/scripts/lib/chrome.mjs',
  '_modelo/.claude/skills/mercado-livre/scripts/lib/ml-api.mjs',
  '_modelo/.claude/skills/mercado-livre/scripts/lib/bling-api.mjs',
  '_modelo/.claude/skills/mercado-livre/scripts/lib/decisoes.mjs',
  '_modelo/.claude/skills/mercado-livre/scripts/lib/pipeline.mjs',
  '_modelo/.claude/skills/pode-vender/SKILL.md',
  '_modelo/.claude/skills/pode-vender/referencias/vereditos-exemplo.md',
  '_modelo/.claude/skills/analisar-catalogo/SKILL.md',
  '_modelo/.claude/skills/decidir-anuncio/SKILL.md',
  '_modelo/.claude/skills/montar-anuncio/SKILL.md',
  '_modelo/.claude/skills/montar-anuncio/referencias/modelo-descricao.md',
  '_modelo/.claude/skills/montar-anuncio/scripts/simular.mjs',
  '_modelo/.claude/skills/publicar-marketplace/SKILL.md',
  '_modelo/.claude/skills/pesquisar-tendencia/SKILL.md',
  '_modelo/.claude/skills/pesquisar-tendencia/scripts/pesquisar.mjs',
  '_modelo/.claude/skills/pesquisar-tendencia/scripts/coletar-cdp.mjs',
  '_modelo/.claude/skills/espionar-concorrente/SKILL.md',
  '_modelo/.claude/skills/espionar-concorrente/scripts/espionar.mjs',
  '_modelo/.claude/skills/cadastrar-bling/SKILL.md',
  '_modelo/.claude/skills/cadastrar-bling/scripts/cadastrar.mjs',
  '_modelo/.claude/skills/cadastrar-bling/mcp/package.json',
  '_modelo/.claude/skills/cadastrar-bling/mcp/servidor.mjs',
  '_modelo/.claude/skills/cadastrar-bling/mcp/ferramentas.mjs',
  '_modelo/.claude/skills/mercado-ads/SKILL.md',
  '_modelo/.claude/skills/mercado-ads/referencias/estrategia.md',
  '_modelo/.claude/skills/mercado-ads/scripts/rodar.mjs',
  '_modelo/.claude/skills/auditar-conta/SKILL.md',
  '_modelo/.claude/skills/auditar-conta/scripts/rodar.mjs',
  '_modelo/.claude/agents/ml-minerador.md', '_modelo/.claude/agents/ml-espiao.md',
  '_modelo/.claude/agents/ml-copywriter.md', '_modelo/.claude/agents/ml-designer.md',
  '_modelo/.claude/agents/ml-auditor.md', '_modelo/.claude/agents/ml-publicador.md',
  '_modelo/.claude/agents/pauta-leitor.md',
  // 5.65: a /diretoria e a cadeira que ela despacha (so leitura, Gate 2)
  '_modelo/.claude/skills/diretoria/SKILL.md', '_modelo/.claude/agents/diretoria-cadeira.md',
  '_modelo/.claude/skills/diretoria/referencias/cadeira-dinheiro.md',
  '_modelo/.claude/skills/diretoria/referencias/cadeira-vendas.md',
  '_modelo/.claude/skills/diretoria/referencias/cadeira-operacao.md',
  '_modelo/.claude/skills/diretoria/referencias/cadeira-regras.md',
  '_modelo/.claude/skills/diretoria/referencias/cadeira-pessoas.md',
  '_modelo/.claude/skills/diretoria/referencias/cadeira-marca.md',
  '_modelo/.claude/skills/diretoria/referencias/cadeira-pe-no-chao.md',
  // 5.68: o /conselho, o papel que ele despacha (so leitura, Gate 2) e a copia da pasta-mae
  '_modelo/.claude/skills/conselho/SKILL.md', '_modelo/.claude/agents/conselho-conselheiro.md',
  '_modelo/.claude/skills/conselho/scripts/copia.mjs', '_modelo/.claude/skills/conselho/scripts/indice.mjs',
  // 5.116: o Conferente e a vistoria, com a folha de cada um nos dois gemeos
  '_modelo/.claude/skills/conselho/scripts/claude-trancado.mjs', '_modelo/.claude/skills/conselho/scripts/conferente.mjs',
  '_modelo/.claude/skills/conselho/scripts/vistoria.mjs',
  '_modelo/.claude/skills/conselho/referencias/conferente.md', '_modelo/.claude/skills/conselho/referencias/vistoria.md',
  '.claude/skills/conselho/referencias/conferente.md', '.claude/skills/conselho/referencias/vistoria.md',
  '_modelo/.claude/skills/conselho/referencias/fluxo.md',
  '_modelo/.claude/skills/conselho/referencias/ferramentas-dados.md',
  '_modelo/.claude/skills/conselho/referencias/dono-tempo.md',
  '_modelo/.claude/skills/conselho/referencias/ponto-de-falha.md',
  '.claude/skills/conselho/SKILL.md', '.claude/agents/conselho-conselheiro.md',
  // 5.67: a mesa tecnica do /conselho, nos dois gemeos (a pasta-mae tambem cobra as referencias)
  '_modelo/.claude/skills/conselho/referencias/arquiteto-ia.md',
  '_modelo/.claude/skills/conselho/referencias/engenheiro-llmops.md',
  '_modelo/.claude/skills/conselho/referencias/engenheiro-ml.md',
  '_modelo/.claude/skills/conselho/referencias/cientista-dados.md',
  '.claude/skills/conselho/referencias/fluxo.md', '.claude/skills/conselho/referencias/ferramentas-dados.md',
  '.claude/skills/conselho/referencias/dono-tempo.md', '.claude/skills/conselho/referencias/ponto-de-falha.md',
  '.claude/skills/conselho/referencias/arquiteto-ia.md', '.claude/skills/conselho/referencias/engenheiro-llmops.md',
  '.claude/skills/conselho/referencias/engenheiro-ml.md', '.claude/skills/conselho/referencias/cientista-dados.md',
  'VERSAO', '_ferramentas/atualizar-projeto.mjs', '_ferramentas/componentes.json',
  '_ferramentas/impressoes.json', '_ferramentas/mudancas.md',
  '_modelo/.claude/skills/atualizar-sabinos/SKILL.md',
]

const PASTAS_PROIBIDAS = ['.agents', 'scripts']
const PROIBIDOS_ARQUIVOS = ['.env']

// padrao AGENTS.md: AGENTS.md carrega o conteudo real, CLAUDE.md e so o ponteiro pro Codex ler tambem.
// "so o ponteiro" = depois de tirar espaco em volta e comentario html, sobra exatamente "@AGENTS.md"
function ehSoPonteiroClaude(txt) {
  const semComentarios = txt.replace(/<!--[\s\S]*?-->/g, '')
  return semComentarios.trim() === '@AGENTS.md'
}

// Gate 9: o matcher de um hook PreToolUse e lista de nome exato de ferramenta separada
// por "|" ou "," (doc oficial, code.claude.com/docs/en/hooks, 2026-09-21), entao cobrir
// as ferramentas e ter cada nome na lista, em qualquer ordem. O Monitor (comando em segundo
// plano) entrou na 5.20 (N11): sem ele, rm -rf mandado pelo Monitor passava pela trava.
const MATCHER_DA_TRAVA = ['Bash', 'PowerShell', 'Monitor']
// 5.76 (bloco D, decisao 13): login 5 s, fiscal 15 s, espera do transcript 1,5 s e a partida do node; abaixo disso o
// hook morre no meio do fiscal (com onFailure block, barra o que o fiscal deixaria)
const PRAZO_MINIMO_DA_TRAVA = 30
function faltaNoMatcher(matcher) {
  const partes = typeof matcher === 'string' ? matcher.split(/[|,]/).map(s => s.trim()) : []
  return MATCHER_DA_TRAVA.filter(n => !partes.includes(n))
}

// Gate 11: quais destes arquivos o .gitignore do _modelo (ou da pasta-mae) deixa fora do backup do aluno.
// Pergunta ao proprio git (check-ignore), que e quem decide no auto-sync, numa copia
// temporaria: so a estrutura de pastas com arquivos vazios, mais o conteudo real de cada
// .gitignore. Devolve os caminhos ignorados em ordem, ou null quando o git nao roda.
export function foraDoBackup(dirModelo, rels) {
  const tmp = mkdtempSync(join(tmpdir(), 'gate11-'))
  try {
    for (const rel of rels) {
      const destino = join(tmp, rel)
      mkdirSync(dirname(destino), { recursive: true })
      writeFileSync(destino, rel.split('/').pop() === '.gitignore' ? readFileSync(join(dirModelo, rel)) : '')
    }
    const opcoes = { encoding: 'utf8', windowsHide: true }
    if (spawnSync('git', ['init', '-q', tmp], opcoes).status !== 0) return null
    // o .gitignore global da maquina de quem roda nao pode mudar a resposta
    const r = spawnSync('git', ['-C', tmp, '-c', `core.excludesFile=${join(tmp, 'nada')}`, 'check-ignore', '-z', '--stdin'],
      { ...opcoes, input: rels.join('\0') + '\0' })
    if (r.status === 1) return []
    if (r.status !== 0) return null
    return r.stdout.split('\0').filter(Boolean).sort()
  } finally { rmSync(tmp, { recursive: true, force: true }) }
}

// Na pasta-mae do aluno o /atualizar-kit roda o verificador com os projetos dele dentro: projeto
// (pasta com _contexto/, menos o _modelo) e backup _kit-anterior-* sao do aluno e nunca vao no zip.
// A _video tambem: nasce no /configurar-video (motor copiado, whisper, python) e o gitignore da
// pasta-mae a deixa fora do backup, entao varrer ela deixava o Gate 11 vermelho pra quem ja edita video.
// O agentes/ tambem: a /clonar-especialista grava ali o conselheiro, com citacao literal do
// especialista nas fichas e o material bruto em fontes/, fora do backup de proposito.
// A _memoria/ da pasta-mae tambem (5.68): ata e copia do /conselho, texto da pessoa com o que ela
// colou; entra no backup, mas os gates de conteudo do kit nao valem nela (interna do ramo).
function ehDoAluno(dir, nome) {
  if (/^_kit-anterior-/.test(nome) || nome === '_video' || nome === 'agentes' || nome === '_memoria') return true
  return nome !== '_modelo' && existsSync(join(dir, nome, '_contexto'))
}

const ehLink = caminho => { try { return lstatSync(caminho).isSymbolicLink() } catch { return false } }

// Link e juncao ficam fora de vez: o kit nunca leva um, e seguir faria o verificador ler a
// pasta de outro lugar (a ponte .agents/skills do /setup acendia Gate 1 e 11 na pasta-mae).
// Ponte em link: o .agents sai inteiro da listagem. Ponte em copia (quem nao consegue criar link
// copia a pasta): no formato (.agents/skills pasta de verdade e .claude/skills ao lado) sai da
// listagem so o .agents/skills, e o resto do .agents segue proibido arquivo por arquivo. Desde a
// 5.24 cada entrada da copia se julga sozinha e vira no maximo uma falha do Gate 1: sem par no
// .claude/skills (skill que so existe ali, fora do backup), tipo diferente do par (arquivo com
// nome de skill nao e copia, revisao do Codex na 5.21), ou, na que tem par, cada arquivo de nome
// proibido (.env) la dentro. Limite: o conteudo da entrada sem par nao se varre.
const ehPasta = caminho => { try { return lstatSync(caminho).isDirectory() } catch { return false } }
function proibidosEm(caminho, rel, acc = []) {
  if (ehLink(caminho)) return acc
  if (!ehPasta(caminho)) {
    if (PROIBIDOS_ARQUIVOS.includes(rel.split('/').pop())) acc.push(rel)
    return acc
  }
  for (const n of readdirSync(caminho).sort()) proibidosEm(join(caminho, n), `${rel}/${n}`, acc)
  return acc
}
function julgarPonteEmCopia(base) {
  const skills = join(base, '.agents', 'skills')
  const origem = join(base, '.claude', 'skills')
  if (!ehPasta(join(base, '.agents')) || !ehPasta(skills) || !ehPasta(origem)) return { formato: false, achados: [] }
  const nomes = new Set(readdirSync(origem))
  const achados = []
  for (const n of readdirSync(skills).sort()) {
    const rel = `.agents/skills/${n}`
    // .env solto ali nao e skill: mandar mover pra .claude/skills levaria a chave junto
    if (PROIBIDOS_ARQUIVOS.includes(n)) achados.push({ arquivo: rel, detalhe: 'arquivo proibido' })
    else if (!nomes.has(n)) achados.push({ arquivo: rel, detalhe: 'skill so na ponte do Codex (fora do backup): com o sim da pessoa, mover pra .claude/skills' })
    else if (ehPasta(join(skills, n)) !== ehPasta(join(origem, n))) achados.push({ arquivo: rel, detalhe: 'tipo diferente do .claude/skills (arquivo no lugar de pasta ou o contrario): com o sim da pessoa, trocar pela copia do .claude/skills' })
    else for (const r of proibidosEm(join(skills, n), rel)) achados.push({ arquivo: r, detalhe: 'arquivo proibido' })
  }
  return { formato: true, achados }
}
function listar(dir, base = dir, acc = [], copia = false) {
  for (const nome of readdirSync(dir)) {
    if (nome === '.git' || nome === 'node_modules') continue
    if (dir === base && ehDoAluno(dir, nome)) continue
    const caminho = join(dir, nome)
    if (dir === base && nome === '.agents' && ehLink(join(caminho, 'skills'))) continue
    if (copia && dir === join(base, '.agents') && nome === 'skills') continue
    const tipo = lstatSync(caminho)
    if (tipo.isSymbolicLink()) continue
    if (tipo.isDirectory()) listar(caminho, base, acc, copia)
    else acc.push(relative(base, caminho).replace(/\\/g, '/'))
  }
  return acc
}

function ehTexto(rel) {
  return /\.(md|json|txt|mjs|js|cjs|yml|yaml|ps1|py|sh)$/i.test(rel)
}

// Gate 1 le tambem .ts e .tsx (o motor de video guarda nome em codigo de tela, e o /app-testar
// traz testes .spec.ts). O ehTexto fica como esta porque o Gate 12 usa ele, e .ts/.tsx guardam
// travessao de tela. Le ainda .html, .csv, .svg, .css e arquivo sem extensao (VERSAO, .gitignore):
// fixtures/ guarda pagina de terceiro capturada, justo onde nome de loja e id entrariam calados.
function ehTextoGate1(rel) {
  return ehTexto(rel) || /\.(ts|tsx|html|csv|svg|css)$/i.test(rel) || /(^|\/)\.?[^/.]+$/.test(rel)
}

const CACHE_ESPACADO = new Map()
function termoEspacado(termo) {
  let re = CACHE_ESPACADO.get(termo)
  if (!re) {
    const letras = [...termo.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]/g, '')]
    re = new RegExp('(?<![a-z0-9])' + letras.join('[ ._-]?') + '(?![a-z0-9])')
    CACHE_ESPACADO.set(termo, re)
  }
  return re
}

// opcoes.proibidos: lista de termos do Gate 1 (os testes passam a sua). Sem ela, carrega de
// opcoes.caminhoProibidos, que por padrao e o bancada/proibidos.json ao lado do kit.
export function rodarGates(dirKit, opcoes = {}) {
  const falhas = []
  const avisos = []
  // gate que nao rodou (ou rodou pela metade) nunca imprime ok calado: a regra da bancada
  const naoRodou = []
  const ponte = julgarPonteEmCopia(dirKit)
  const arquivos = existsSync(dirKit) ? listar(dirKit, dirKit, [], ponte.formato) : []
  const set = new Set(arquivos)

  let PROIBIDOS = opcoes.proibidos
  let EXCECOES = opcoes.excecoes ?? {}
  if (!Array.isArray(PROIBIDOS)) {
    const caminho = opcoes.caminhoProibidos || CAMINHO_PROIBIDOS
    PROIBIDOS = carregarProibidos(caminho)
    EXCECOES = opcoes.excecoes ?? carregarExcecoes(caminho)
    // Na pasta-mae do aluno nao existe bancada/ ao lado do kit, e o aviso seria jargao na tela
    // dele. Na bancada (a pasta existe e o arquivo sumiu) o aviso continua, porque ai o gate ficou cego.
    if (!PROIBIDOS.length && existsSync(dirname(caminho))) avisos.push(`Gate 1: lista de termos da bancada nao encontrada em ${caminho}; so os detectores estruturais rodaram`)
  }
  if (!PROIBIDOS.length) naoRodou.push({ gate: 1, parcial: true, motivo: 'sem a lista de termos da bancada: rodaram so os detectores de chave e de id (normal fora da bancada)' })

  // Gate 1: vazamento de informacao nossa
  for (const rel of arquivos) {
    if (!ehTextoGate1(rel)) continue
    const txt = readFileSync(join(dirKit, rel), 'utf8')
    const permitidos = EXCECOES[rel] ?? []
    for (const detalhe of vazamentosNoTexto(txt, PROIBIDOS)) {
      if (!permitidos.includes(termoDoAchado(detalhe))) falhas.push({ gate: 1, arquivo: rel, detalhe })
    }
  }
  for (const rel of arquivos) {
    // pasta proibida so conta como pasta de PRIMEIRO NIVEL do kit ou do _modelo/
    // (scripts/ dentro de .claude/skills/<nome>/ ou de _ferramentas/ e permitido)
    const topo = rel.split('/')[0]
    const topoModelo = rel.startsWith('_modelo/') ? rel.split('/')[1] : null
    for (const proibida of PASTAS_PROIBIDAS) {
      if (topo === proibida || topoModelo === proibida) {
        falhas.push({ gate: 1, arquivo: rel, detalhe: `pasta proibida: ${proibida}` })
      }
    }
    if (PROIBIDOS_ARQUIVOS.includes(rel.split('/').pop())) falhas.push({ gate: 1, arquivo: rel, detalhe: 'arquivo proibido' })
  }
  // ponte do Codex em copia: uma linha por entrada julgada (julgarPonteEmCopia), fora de arquivos
  for (const a of ponte.achados) falhas.push({ gate: 1, ...a })

  // Gate 2: frontmatter das skills (pasta-mae, _modelo e templates do _modelo)
  for (const rel of arquivos) {
    const eSkill = (rel.startsWith('.claude/skills/') || rel.startsWith('_modelo/.claude/skills/')) && rel.endsWith('SKILL.md')
    const eTemplate = rel.startsWith('_modelo/templates/skills/') && rel.endsWith('.md') &&
      !rel.includes('/references/') && rel !== '_modelo/templates/skills/catalogo.md'
    if (!eSkill && !eTemplate) continue
    const txt = readFileSync(join(dirKit, rel), 'utf8')
    const m = txt.match(/^---\r?\n([\s\S]*?)\r?\n---/)
    if (!m) { falhas.push({ gate: 2, arquivo: rel, detalhe: 'sem frontmatter' }); continue }
    if (!/^name:\s*\S/m.test(m[1])) falhas.push({ gate: 2, arquivo: rel, detalhe: 'sem name' })
    if (!/^description:\s*\S/m.test(m[1])) falhas.push({ gate: 2, arquivo: rel, detalhe: 'sem description' })
  }

  // Gate 2 (agentes): todo .claude/agents/*.md do _modelo precisa de name, description e tools,
  // senao o Claude Code ignora o agente calado e a esteira despacha pro vazio.
  // 5.68: a pasta-mae tambem tem agente do kit (.claude/agents/ da raiz), e a lista exata vale la
  // igual; agente que a pessoa criou na mae fica fora, porque tools e opcional no Claude Code (comum do B1)
  for (const rel of arquivos) {
    if (!/^(_modelo\/)?\.claude\/agents\/[^/]+\.md$/.test(rel)) continue
    if (!rel.startsWith('_modelo/') && !SO_LEITURA[rel.split('/').pop()]) continue
    const txt = readFileSync(join(dirKit, rel), 'utf8')
    const m = txt.match(/^---\r?\n([\s\S]*?)\r?\n---/)
    if (!m) { falhas.push({ gate: 2, arquivo: rel, detalhe: 'agente sem frontmatter' }); continue }
    for (const campo of ['name', 'description', 'tools']) {
      if (!new RegExp(`^${campo}:\\s*\\S`, 'm').test(m[1])) falhas.push({ gate: 2, arquivo: rel, detalhe: `agente sem ${campo}` })
    }
    // 5.65: agente so de leitura tem a lista exata; frase de prompt nao segura injecao, a lista segura
    const exatas = SO_LEITURA[rel.split('/').pop()]
    if (exatas) {
      const t = /^tools:\s*(.+)$/m.exec(m[1])
      const lista = t ? t[1].split(',').map(s => s.trim()).filter(Boolean) : []
      if (lista.join(',') !== exatas.join(',')) falhas.push({ gate: 2, arquivo: rel, detalhe: `agente so de leitura com tools fora da lista exata (${exatas.join(', ')}): ${lista.join(', ') || 'sem tools'}` })
    }
  }

  // Gate 8: skill de trafego instalada precisa de regua declarada.
  // Mora aqui perto do Gate 2 porque olha skill como ele, e leva numero proprio pra
  // saida do CLI nao misturar com a conferencia de frontmatter.
  // No _modelo/ a skill vai sem regua de proposito (ela nasce na entrevista), entao o
  // referencias/regua-exemplo.md ao lado da skill conta como prova de que o caminho existe.
  for (const rel of arquivos) {
    const m = rel.match(/^(.*?)\.claude\/skills\/trafego\/SKILL\.md$/)
    if (!m) continue
    const base = m[1]
    const temRegua = set.has(`${base}_contexto/trafego.md`) ||
      set.has(`${base}.claude/skills/trafego/referencias/regua-exemplo.md`)
    if (!temRegua) falhas.push({ gate: 8, arquivo: rel, detalhe: 'skill de trafego sem regua declarada' })
  }

  // Gate 3: manifesto de arquivos obrigatorios (pasta-mae e _modelo)
  for (const obrig of OBRIGATORIOS) {
    if (!set.has(obrig)) falhas.push({ gate: 3, arquivo: '-', detalhe: `faltando: ${obrig}` })
  }

  // Gate 3 (padrao AGENTS.md): CLAUDE.md so pode ser o ponteiro @AGENTS.md, nunca conteudo proprio
  for (const rel of ['CLAUDE.md', '_modelo/CLAUDE.md']) {
    if (!set.has(rel)) continue
    const txt = readFileSync(join(dirKit, rel), 'utf8')
    if (!ehSoPonteiroClaude(txt)) {
      falhas.push({ gate: 3, arquivo: rel, detalhe: 'CLAUDE.md deve ser so o ponteiro @AGENTS.md' })
    }
  }

  // Gate 3 (padrao AGENTS.md): .gitignore precisa ignorar a ponte .agents/ (criada em tempo de uso)
  for (const rel of ['.gitignore', '_modelo/.gitignore']) {
    if (!set.has(rel)) continue
    const txt = readFileSync(join(dirKit, rel), 'utf8')
    if (!/^\.agents\/\s*$/m.test(txt)) {
      falhas.push({ gate: 3, arquivo: rel, detalhe: '.gitignore precisa da linha .agents/' })
    }
    // copia do Worktree da aba Code do app (5.54 A4): o !*.md levaria ela inteira pro backup
    if (!/^\.claude\/worktrees\/\s*$/m.test(txt)) {
      falhas.push({ gate: 3, arquivo: rel, detalhe: '.gitignore precisa da linha .claude/worktrees/' })
    }
  }
  // .secrets/ e onde skill de terceiro costuma gravar chave, e secrets/ e a pasta de chave do
  // deny: as duas fora do backup do projeto (sem a linha, o !*.json leva a chave). Na pasta-mae
  // o * so segura a da raiz; em .claude/skills/<x>/.secrets/ o !*.json vence sem a linha
  for (const rel of ['.gitignore', '_modelo/.gitignore']) {
    if (!set.has(rel)) continue
    const txt = readFileSync(join(dirKit, rel), 'utf8')
    if (!/^\.secrets\/\s*$/m.test(txt)) {
      falhas.push({ gate: 3, arquivo: rel, detalhe: '.gitignore precisa da linha .secrets/' })
    }
    if (!/^secrets\/\s*$/m.test(txt)) {
      falhas.push({ gate: 3, arquivo: rel, detalhe: '.gitignore precisa da linha secrets/' })
    }
  }

  // Gate 4: links internos resolvem
  for (const rel of arquivos) {
    if (!rel.endsWith('.md')) continue
    const txt = readFileSync(join(dirKit, rel), 'utf8')
    for (const m of txt.matchAll(RE_LINK)) {
      const alvo = m[1].trim()
      if (/^(https?:|mailto:|#)/.test(alvo)) continue
      const limpo = alvo.split('#')[0]
      if (!limpo) continue
      const abs = resolve(dirKit, dirname(rel), limpo)
      if (!existsSync(abs)) falhas.push({ gate: 4, arquivo: rel, detalhe: `link quebrado: ${alvo}` })
    }
  }

  // Gate 5: hook de auto-sync com guarda de repo/remote (pasta-mae e _modelo)
  for (const rel of ['.claude/settings.json', '_modelo/.claude/settings.json']) {
    const settings = join(dirKit, rel)
    if (!existsSync(settings)) continue
    // 5.52 (chat 3, Task 3c): so os hooks contam; o git do permissions.allow do _modelo nao e hook
    let txt = readFileSync(settings, 'utf8')
    try { txt = JSON.stringify(JSON.parse(txt).hooks ?? {}) } catch { /* JSON quebrado: le o texto inteiro, e o Gate 9 acusa */ }
    if (/git/.test(txt) && !/git rev-parse --git-dir/.test(txt)) {
      falhas.push({ gate: 5, arquivo: rel, detalhe: 'hook de git sem guarda de repo/remote' })
    }
  }

  // Gate 5 (_modelo e pasta-mae): o backup saiu da linha de bash pro script, e a guarda mora nele.
  // 5.54 (A1): o Stop da pasta-mae chama o backup-pasta-mae.mjs, que guarda o Mac sem as ferramentas da Apple
  const BACKUP_DO_STOP = [
    { settings: '_modelo/.claude/settings.json', onde: 'do _modelo', chamada: '.claude/hooks/auto-sync.mjs', script: '_modelo/.claude/hooks/auto-sync.mjs', nome: 'auto-sync.mjs',
      guarda: s => s.includes("'rev-parse', '--git-dir'") && s.includes("'remote', 'get-url', 'origin'"), semGuarda: 'auto-sync.mjs sem guarda de repo/remote' },
    { settings: '.claude/settings.json', onde: 'da pasta-mae', chamada: '_ferramentas/backup-pasta-mae.mjs', script: '_ferramentas/backup-pasta-mae.mjs', nome: 'backup-pasta-mae.mjs', guarda: s => s.includes("'darwin'") && s.includes("'xcode-select'"), semGuarda: 'backup-pasta-mae.mjs sem a guarda do Mac' },
  ]
  for (const b of BACKUP_DO_STOP) {
    if (!set.has(b.settings)) continue
    const txt = readFileSync(join(dirKit, b.settings), 'utf8')
    const falha5 = detalhe => falhas.push({ gate: 5, arquivo: b.settings, detalhe })
    let stop = []
    try { stop = (JSON.parse(txt).hooks?.Stop || []).flatMap(h => h.hooks || []).map(h => h.command || '') } catch { falha5('settings.json nao e JSON valido') }
    // so vale chamado do Stop: citado em outro evento, o backup nunca roda
    if (!stop.some(c => c.includes(b.chamada))) falha5(`Stop ${b.onde} sem o ${b.nome}`)
    else if (!set.has(b.script)) falha5(`settings.json chama o ${b.nome}, que nao existe`)
    else if (!b.guarda(readFileSync(join(dirKit, b.script), 'utf8'))) falha5(b.semGuarda)
  }

  // Gate 5 (_modelo, 5.54 C1): o aviso de sessao sem fechar sobe no SessionStart e no PreCompact
  if (set.has('_modelo/.claude/settings.json')) {
    const rel = '_modelo/.claude/settings.json'
    let hooks = null
    try { hooks = JSON.parse(readFileSync(join(dirKit, rel), 'utf8')).hooks || {} } catch { /* o JSON quebrado ja acusa acima */ }
    if (hooks) {
      const chama = ev => (hooks[ev] || []).flatMap(h => h.hooks || []).some(h => (h.command || '').includes('.claude/hooks/aviso-fechamento.mjs'))
      const faltam = ['SessionStart', 'PreCompact'].filter(ev => !chama(ev))
      for (const ev of faltam) falhas.push({ gate: 5, arquivo: rel, detalhe: `${ev} do _modelo sem o aviso-fechamento.mjs` })
      if (!faltam.length && !set.has('_modelo/.claude/hooks/aviso-fechamento.mjs'))
        falhas.push({ gate: 5, arquivo: rel, detalhe: 'settings.json chama o aviso-fechamento.mjs, que nao existe' })
    }
  }

  // Gate 6: portabilidade Windows/Mac (todo arquivo texto dentro de _modelo/ e do .claude/ da pasta-mae)
  for (const rel of arquivos) {
    if (!ehTexto(rel)) continue
    if (!(rel.startsWith('_modelo/') || rel.startsWith('.claude/'))) continue
    // a skill otimizar-pc se declara Windows-only no proprio frontmatter (Mac recebe orientacao
    // manual em vez de automacao), entao dependencia de Windows chumbada ali nao e vazamento
    if (rel.includes('/otimizar-pc/')) continue
    const linhas = readFileSync(join(dirKit, rel), 'utf8').split('\n')
    linhas.forEach((l, i) => {
      if (RE_WIN.test(l) && !RE_ENSINA.test(l))
        falhas.push({ gate: 6, arquivo: rel, detalhe: `linha ${i + 1}: dependencia de Windows chumbada` })
    })
  }

  // Gate 6 (final de linha): .mjs com shebang terminando em CR nao roda direto no Unix,
  // porque o CR vira parte do nome do interpretador. Roda no kit inteiro, e nao so no
  // escopo do resto do Gate 6, porque as ferramentas da raiz tambem tem shebang.
  for (const rel of arquivos) {
    if (!rel.endsWith('.mjs')) continue
    const primeira = readFileSync(join(dirKit, rel), 'utf8').split('\n')[0]
    if (primeira.startsWith('#!') && primeira.endsWith('\r'))
      falhas.push({ gate: 6, arquivo: rel, detalhe: 'linha 1: shebang terminando em CR (nao executa no Unix)' })
  }

  // Gate 7: empacotamento do zip de distribuicao (so roda se o zip existir ao lado do kit).
  // A spec ZIP (APPNOTE 4.4.17.1) exige "/" como separador; Compress-Archive grava "\\" e o
  // descompactador do macOS vira 90 arquivos soltos sem pasta. Gerar sempre com tar.exe.
  // Desde a 5.8 o zip se chama SabinOS-Sistema.zip, sem versao no nome, e leva o conteudo do
  // kit direto na raiz: o Extrair Tudo do Windows e o Utilitario de Arquivo do Mac criam a
  // pasta com o nome do zip, e o aluno abre e ja ve o COMECE-AQUI.md. Zip com tudo dentro de
  // uma pasta de topo (o formato ate a 5.7) dava pasta dentro de pasta e reprova.
  const pastaPai = join(dirKit, '..')
  const naPasta = existsSync(pastaPai) ? readdirSync(pastaPai) : []
  const nomeZip = naPasta.find(n => n.toLowerCase() === 'sabinos-sistema.zip')
  // zip com versao no nome junto do novo e sobra de antes da 5.8: distribuir o errado e facil
  const antigos = naPasta.filter(n => /^SabinOS-Sistema-\d+\.\d+\.zip$/i.test(n)).sort()
  if (!nomeZip) naoRodou.push({ gate: 7, motivo: antigos.length
    ? `sem SabinOS-Sistema.zip ao lado do kit, so no formato antigo (${antigos.join(', ')}); o preparar do release gera o novo`
    : 'sem zip ao lado do kit (normal fora da hora de empacotar)' })
  else if (antigos.length)
    falhas.push({ gate: 7, arquivo: nomeZip, detalhe: `zip antigo junto (${antigos.join(', ')}); tirar da pasta pra nao distribuir o errado` })
  const zipDist = nomeZip ? join(pastaPai, nomeZip) : null
  if (zipDist && existsSync(zipDist)) {
    const buf = readFileSync(zipDist)
    const ASSINATURA_CD = Buffer.from([0x50, 0x4b, 0x01, 0x02])
    let i = buf.indexOf(ASSINATURA_CD)
    let entradas = 0
    let comBarra = 0
    const nomes = []
    while (i !== -1) {
      const tamNome = buf.readUInt16LE(i + 28)
      const nome = buf.slice(i + 46, i + 46 + tamNome).toString('utf8')
      entradas++
      nomes.push(nome)
      if (nome.includes('\\')) comBarra++
      i = buf.indexOf(ASSINATURA_CD, i + 46 + tamNome)
    }
    const topo = new Set(nomes.map(n => n.split('/')[0]))
    if (entradas === 0)
      falhas.push({ gate: 7, arquivo: nomeZip, detalhe: 'zip sem central directory legivel' })
    else if (comBarra > 0)
      falhas.push({ gate: 7, arquivo: nomeZip, detalhe: `${comBarra} de ${entradas} entradas com "\\" no caminho (quebra a extracao no macOS; gerar com tar.exe, nunca Compress-Archive)` })
    else if (topo.size === 1 && nomes.every(n => n.includes('/')))
      falhas.push({ gate: 7, arquivo: nomeZip, detalhe: `pasta dupla: as ${entradas} entradas estao dentro de ${[...topo][0]}/; o conteudo do kit vai direto na raiz do zip` })
    else if (!nomes.includes('COMECE-AQUI.md'))
      falhas.push({ gate: 7, arquivo: nomeZip, detalhe: 'sem COMECE-AQUI.md na raiz do zip; quem extrai abre a pasta e nao acha por onde comecar' })
  }

  // Gate 9: travas de seguranca do settings.json.
  // Protegem o aluno na origem, em vez de so avisar depois que o estrago aconteceu.
  // A trava do MCP (barrar-mcp, T2 a T4) vai nos dois settings, pra toda ferramenta de todo servidor,
  // com onFailure block (hook que nao sobe barra a chamada).
  // 5.49 (bloco B, 2026-11-03, blocos 1, 2 e 11): saiu a cobranca do deny de leitura (o .env, as
  // pastas de chave e de sessao, o perfil do Chrome e o run_code_unsafe) e do SessionStart da anotacao do
  // navegador. O gate segue so conferindo que o permissions, quando existe, traz listas.
  for (const rel of ['.claude/settings.json', '_modelo/.claude/settings.json']) {
    const settings = join(dirKit, rel)
    if (!existsSync(settings)) continue
    let cfg
    try {
      cfg = JSON.parse(readFileSync(settings, 'utf8'))
    } catch {
      falhas.push({ gate: 9, arquivo: rel, detalhe: 'settings.json nao e JSON valido' })
      continue
    }
    const ask = (cfg.permissions && cfg.permissions.ask) || []
    const deny = (cfg.permissions && cfg.permissions.deny) || []
    // tipo errado (numero, string) nao pode estourar nem ser comparado por
    // Array.prototype.includes: string tem includes tambem, mas ai vira "e substring de"
    // em vez de "e um item da lista", e da falha pela metade sem dizer o problema real.
    let tipoOk = true
    if (!Array.isArray(ask)) {
      falhas.push({ gate: 9, arquivo: rel, detalhe: 'permissions.ask existe mas nao e uma lista' })
      tipoOk = false
    }
    if (!Array.isArray(deny)) {
      falhas.push({ gate: 9, arquivo: rel, detalhe: 'permissions.deny existe mas nao e uma lista' })
      tipoOk = false
    }
    if (!tipoOk) continue
    // 5.52 (chat 3, Task 3c, decisoes 2 e 18): o _modelo traz o ask da permissao escrita e o allow da lista fechada
    // (PERMISSOES_DO_KIT, a mesma do mesclarSettings), nada a mais nem a menos; a pasta-mae fica sem allow. Nos
    // dois, regra que solta todo comando (Bash, Bash(*), PowerShell, PowerShell(*)), mcp__ no allow e o modo
    // bypassPermissions reprovam
    const allow = (cfg.permissions && cfg.permissions.allow) || []
    if (!Array.isArray(allow)) {
      falhas.push({ gate: 9, arquivo: rel, detalhe: 'permissions.allow existe mas nao e uma lista' })
      continue
    }
    for (const regra of allow) {
      if (typeof regra === 'string' && /^\s*(?:Bash|PowerShell)\s*(?:\(\s*\*?\s*\))?\s*$/.test(regra))
        falhas.push({ gate: 9, arquivo: rel, detalhe: `permissions.allow solta todo comando (${regra}); so a lista fechada do kit` })
      if (typeof regra === 'string' && /^\s*mcp__/.test(regra))
        falhas.push({ gate: 9, arquivo: rel, detalhe: `permissions.allow solta ferramenta de fora (${regra}); mcp__ nunca entra no allow do kit` })
    }
    if (JSON.stringify(cfg).includes('"bypassPermissions"'))
      falhas.push({ gate: 9, arquivo: rel, detalhe: 'settings.json liga o modo bypassPermissions; ele mora no settings do computador, e no do projeto a conversa abre em Manual' })
    if (rel.startsWith('_modelo/')) {
      // 5.76 (bloco D, decisao 14): regra ask pergunta ate no bypass e ganha do allow do fiscal; o _modelo fica sem nenhuma
      for (const regra of ask)
        falhas.push({ gate: 9, arquivo: rel, detalhe: `permissions.ask com a regra ${regra}; a trava nunca pergunta, e quem confere o autonomia.md e o bloco da edicao` })
      for (const regra of PERMISSOES_DO_KIT.allow) if (!allow.includes(regra))
        falhas.push({ gate: 9, arquivo: rel, detalhe: `permissions.allow sem a regra ${regra} da lista fechada` })
      for (const regra of allow) if (!PERMISSOES_DO_KIT.allow.includes(regra))
        falhas.push({ gate: 9, arquivo: rel, detalhe: `permissions.allow com regra fora da lista fechada: ${regra}` })
    } else if (allow.length) {
      falhas.push({ gate: 9, arquivo: rel, detalhe: 'permissions.allow na pasta-mae; ela nao liga o barrar-perigoso no shell e fica sem allow' })
    }
    const blocoMcp = ((cfg.hooks && cfg.hooks.PreToolUse) || []).find(entrada =>
      (entrada.hooks || []).some(h => typeof h.command === 'string' && h.command.includes('barrar-mcp')))
    if (!blocoMcp) {
      falhas.push({ gate: 9, arquivo: rel, detalhe: 'hooks.PreToolUse sem o barrar-mcp' })
    } else {
      if (blocoMcp.matcher !== 'mcp__.*')
        falhas.push({ gate: 9, arquivo: rel, detalhe: `matcher do barrar-mcp precisa ser mcp__.* (veio ${blocoMcp.matcher})` })
      if (!blocoMcp.hooks.some(h => typeof h.command === 'string' && h.command.includes('barrar-mcp') && h.onFailure === 'block'))
        falhas.push({ gate: 9, arquivo: rel, detalhe: 'barrar-mcp sem onFailure block' })
    }
    // o hook de comando destrutivo nasce so no _modelo (a pasta que vira projeto do aluno);
    // a pasta-mae faz setup e atualizacao, e leva a do MCP (5.28; a de leitura saiu na 5.49)
    if (rel.startsWith('_modelo/')) {
      const pre = (cfg.hooks && cfg.hooks.PreToolUse) || []
      const chamaTrava = (entrada, daEdicao) => (entrada.hooks || []).some(h => typeof h.command === 'string' && h.command.includes('barrar-perigoso') &&
        /\s--edicao\s*$/.test(h.command) === daEdicao)
      const entradaComBarreira = pre.find(entrada => chamaTrava(entrada, false))
      // 5.76 (bloco D, decisoes 12 e 13): o bloco da edicao (Edit, Write e MultiEdit, com --edicao) confere o autonomia.md, e
      // os dois blocos levam onFailure block (trava que cai barra, nunca deixa passar) e timeout que cobre o fiscal
      const entradaDaEdicao = pre.find(entrada => chamaTrava(entrada, true))
      for (const [nome, entrada] of [['do shell', entradaComBarreira], ['da edicao', entradaDaEdicao]]) {
        if (!entrada) continue
        const h = entrada.hooks.find(x => typeof x.command === 'string' && x.command.includes('barrar-perigoso'))
        if (h.onFailure !== 'block') falhas.push({ gate: 9, arquivo: rel, detalhe: `barrar-perigoso ${nome} sem onFailure block` })
        if (!(typeof h.timeout === 'number' && h.timeout >= PRAZO_MINIMO_DA_TRAVA && h.timeout <= 600))
          falhas.push({ gate: 9, arquivo: rel, detalhe: `barrar-perigoso ${nome} sem timeout entre ${PRAZO_MINIMO_DA_TRAVA} e 600 s (o fiscal leva ate uns 22 s no pior caso)` })
      }
      if (!entradaDaEdicao) {
        falhas.push({ gate: 9, arquivo: rel, detalhe: 'hooks.PreToolUse sem o bloco da edicao do barrar-perigoso (--edicao), que confere o autonomia.md' })
      } else {
        const partes = typeof entradaDaEdicao.matcher === 'string' ? entradaDaEdicao.matcher.split(/[|,]/).map(s => s.trim()) : []
        const faltam = ['Edit', 'Write', 'MultiEdit'].filter(n => !partes.includes(n))
        if (faltam.length) falhas.push({ gate: 9, arquivo: rel, detalhe: `matcher do bloco da edicao do barrar-perigoso sem ${faltam.join(', ')}` })
      }
      if (!entradaComBarreira) {
        falhas.push({ gate: 9, arquivo: rel, detalhe: 'hooks.PreToolUse sem o barrar-perigoso' })
      } else if (faltaNoMatcher(entradaComBarreira.matcher).length) {
        // menor 2 (revisao pos-revisao): so conferir que ALGUM PreToolUse cita o hook nao
        // prova que ele roda pras tres ferramentas. Se o matcher voltar a ser so "Bash",
        // a trava do PowerShell morre em silencio e a suite/gates continuavam verdes.
        falhas.push({ gate: 9, arquivo: rel, detalhe: `hooks.PreToolUse: matcher do barrar-perigoso nao cobre ${MATCHER_DA_TRAVA.join(', ')} (falta ${faltaNoMatcher(entradaComBarreira.matcher).join(', ')})` })
      }
    }
  }
  for (const rel of arquivos) {
    if (!rel.endsWith('.md')) continue
    const texto = readFileSync(join(dirKit, rel), 'utf8')
    for (const linha of podeIrSoAcimaDoTeto(texto))
      falhas.push({ gate: 9, arquivo: rel, detalhe: `linha ${linha}: "pode ir" so pra gasto acima do teto, ou orcamento e saldo no lugar dele; fora da permissao escrita no _contexto/autonomia.md o gasto pede o "pode ir" na hora, e o limite_gasto_usd e o orcamento sao trava a mais` })
    for (const linha of gastoSemPedirSemPermissao(texto))
      falhas.push({ gate: 9, arquivo: rel, detalhe: `linha ${linha}: gasto "sem pedir", "sem perguntar" ou "avisa depois" sem citar o _contexto/autonomia.md ou a permissao no mesmo trecho; so a permissao escrita dispensa o "pode ir"` })
    for (const linha of codexAvulsoSemPodeIr(texto))
      falhas.push({ gate: 9, arquivo: rel, detalhe: `linha ${linha}: credito avulso do Codex sem o "pode ir" no mesmo trecho; passar da cota gasta dinheiro, e o lote espera o "pode ir" na hora` })
  }

  // Gate 10: atualizador. So roda quando o kit declara componentes (o kit de verdade
  // declara, e o Gate 3 cobra os arquivos). Tabela velha e o erro mais caro daqui: um
  // arquivo do kit novo sem impressao vira "mexido pela pessoa" em todo projeto que
  // atualizar, e o aluno passa a ser perguntado sobre arquivo que nunca tocou.
  const arqComp = join(dirKit, '_ferramentas/componentes.json')
  if (existsSync(arqComp)) {
    const falha10 = (arquivo, detalhe) => falhas.push({ gate: 10, arquivo, detalhe })
    const lerJsonGate = rel => {
      try { return JSON.parse(readFileSync(join(dirKit, rel), 'utf8')) } catch { falha10(rel, 'ausente ou nao e JSON valido'); return null }
    }
    const regras = lerJsonGate('_ferramentas/componentes.json')
    const imp = lerJsonGate('_ferramentas/impressoes.json')
    const versao = set.has('VERSAO') ? readFileSync(join(dirKit, 'VERSAO'), 'utf8').trim() : null
    const topoReadme = set.has('README.md') ? readFileSync(join(dirKit, 'README.md'), 'utf8').split('\n').slice(0, 5).join('\n') : ''
    const mv = topoReadme.match(/Vers.o (\d+\.\d+)/)
    if (!versao) falha10('VERSAO', 'arquivo de versao ausente')
    else if (!mv || mv[1] !== versao) falha10('VERSAO', `VERSAO diz ${versao}, README diz ${mv ? mv[1] : 'nada'}`)
    if (regras && imp) {
      // a bancada so existe na _kits; na pasta-mae do aluno a mensagem precisa dizer o que significa la
      const BANCADA = 'rodar bancada/gerar-impressoes.mjs (bancada de desenvolvimento; na pasta-mae do aluno, significa que um arquivo do _modelo foi mexido depois da versao publicada)'
      if (imp.versao !== versao) falha10('_ferramentas/impressoes.json', `gerada pra ${imp.versao}, kit na ${versao}: ${BANCADA}`)
      for (const rel of arquivos) {
        if (!rel.startsWith('_modelo/')) continue
        const r = rel.slice('_modelo/'.length)
        if (ignorado(r, regras)) continue
        if (!imp.arquivos?.[r]?.[hashArquivo(readFileSync(join(dirKit, rel)))])
          falha10(rel, `impressao digital ausente: ${BANCADA}`)
        if (r.startsWith('.claude/') && !regras.mistos.includes(r) && !componenteDe(r, regras))
          falha10(rel, 'arquivo de .claude/ sem componente: o atualizador nunca o levaria')
      }
      // 5.49 (bloco 13, 2026-11-03): a tabela "mae" e o que deixa o /atualizar-kit dar um sim so ao
      // que a pessoa nao mexeu na pasta-mae. Sem ela, ou sem o conteudo de hoje, tudo vira editado.
      // So se confere na bancada, onde o gerador mora: na pasta-mae do aluno, nota dele em docs/ e
      // skill que ele criou nunca tem impressao, e o aviso sairia falso em todo /atualizar-kit
      // (o motor ja deixa esses de fora). 5.49 (bloco 13, 2026-11-03), revisao interna.
      const BANCADA_MAE = 'rodar bancada/gerar-impressoes.mjs antes do zip'
      if (!(opcoes.naBancada ?? existsSync(GERADOR_IMPRESSOES))) naoRodou.push({ gate: 10, parcial: true, motivo: 'a tabela mae so se confere na bancada (normal fora da bancada)' })
      else if (!imp.mae || typeof imp.mae !== 'object') falha10('_ferramentas/impressoes.json', `sem a tabela mae: ${BANCADA_MAE}`)
      else {
        for (const rel of arquivos) {
          if (vaiNaTabelaMae(rel, regras) && !imp.mae[rel]?.[hashArquivo(readFileSync(join(dirKit, rel)))])
            falha10(rel, `impressao digital ausente na tabela mae: ${BANCADA_MAE}`)
        }
      }
      for (const [nome, c] of Object.entries(regras.componentes)) {
        for (const dep of c.depende) if (!regras.componentes[dep]) falha10('_ferramentas/componentes.json', `${nome} depende de ${dep}, que nao existe`)
      }
    }
    if (set.has('_ferramentas/mudancas.md')) {
      // entrada = titulo "## id-em-kebab"; titulo de secao comum ("## Como usar ...") fica fora
      const blocos = readFileSync(join(dirKit, '_ferramentas/mudancas.md'), 'utf8').split(/\r?\n## /).slice(1)
        .filter(b => /^[a-z0-9-]+\s*$/.test(b.split(/\r?\n/)[0]))
      if (!blocos.length) falha10('_ferramentas/mudancas.md', 'nenhuma entrada')
      for (const b of blocos) {
        const id = b.split(/\r?\n/)[0].trim()
        for (const campo of CAMPOS_MUDANCA) if (!b.includes(`**${campo}:**`)) falha10('_ferramentas/mudancas.md', `${id} sem o campo "${campo}"`)
        // "próxima" passa: o kit em desenvolvimento tem entrada nova entre uma release e outra, e quem
        // recusa a sobra e o release.mjs, logo depois do carimbo
        const desde = b.match(/^\*\*Desde:\*\* (.*?)\s*$/m)?.[1]
        if (desde !== undefined && desde !== 'próxima' && !/^\d+\.\d+$/.test(desde)) falha10('_ferramentas/mudancas.md', `${id} com Desde "${desde}": vale a versao do kit (X.Y) ou "próxima"`)
        // o motor ja traz o nucleo respeitando o "fica a sua"; entrada que manda copiar a
        // pasta dele, ou que afeta "sempre", passa por cima da escolha da pessoa (5.7, C.2).
        // Pasta de pacote (mei, carrossel) segue valendo: oferece a quem ainda nao tem.
        if (/\*\*Te afeta se:\*\*\s*sempre\b/i.test(b)) falha10('_ferramentas/mudancas.md', `${id} diz "Te afeta se: sempre": dizer o que falta no projeto, senao a entrada volta em toda atualizacao`)
        const nucleo = regras?.componentes?.nucleo?.caminhos ?? []
        const aplicar = b.match(/\*\*Como aplicar:\*\*(.*)/)?.[1] ?? ''
        for (const [, pasta] of aplicar.matchAll(/copiar a pasta `([^`]+)`/g)) {
          if (nucleo.some(p => (p.endsWith('/') ? pasta.startsWith(p) : pasta === p))) falha10('_ferramentas/mudancas.md', `${id} manda copiar pasta que o motor ja traz (${pasta}, do nucleo)`)
        }
      }
    }
  }

  // Gate 11: backup do aluno. O .gitignore do _modelo nega tudo e libera por tipo, entao
  // arquivo do kit de tipo fora da lista nasceria fora do backup de todo projeto, calado.
  // Sem git a conferencia nao roda: vira naoRodou (uma entrada so), nunca ok com aviso.
  // Arquivo proibido (.env) fica fora do backup de proposito e quem acusa e o Gate 1: aqui o
  // pedido de liberar no .gitignore empurrava a chave pro backup.
  const proibidoNoBackup = r => PROIBIDOS_ARQUIVOS.includes(r.split('/').pop())
  const semGit11 = qual => {
    if (!naoRodou.some(n => n.gate === 11)) naoRodou.push({ gate: 11, motivo: `git nao encontrado: ${qual} nao foi conferido; instalar o git e rodar de novo` })
  }
  if (set.has('_modelo/.gitignore')) {
    const doModelo = arquivos.filter(r => r.startsWith('_modelo/')).map(r => r.slice('_modelo/'.length))
    const fora = foraDoBackup(join(dirKit, '_modelo'), doModelo)
    if (fora === null) semGit11('o backup do aluno')
    else for (const r of fora) if (!proibidoNoBackup(r)) falhas.push({ gate: 11, arquivo: `_modelo/${r}`, detalhe: 'fora do backup do aluno: liberar o tipo ou o caminho no _modelo/.gitignore' })
  }
  // O .gitignore da pasta-mae tambem e fechado por padrao: arquivo do kit fora do _modelo/
  // que ele deixa fora some do repositorio da pasta-mae do aluno, calado.
  if (set.has('.gitignore')) {
    // .gitignore de antes da 4.4 era aberto (lista do que fica fora): o /atualizar-kit antigo
    // nao o troca, entao a conferencia final acusa. Fora do ramo do git, pra rodar sem ele.
    const primeira = readFileSync(join(dirKit, '.gitignore'), 'utf8').split('\n').map(l => l.trim())
      .find(l => l && !l.startsWith('#'))
    if (primeira !== '*') falhas.push({ gate: 11, arquivo: '.gitignore', detalhe: "é o antigo (aberto); seguir o passo 'Arquivos misturados da pasta-mãe' do .claude/skills/atualizar-kit/SKILL.md" })
    const fora = foraDoBackup(dirKit, arquivos.filter(r => !r.startsWith('_modelo/')))
    if (fora === null) semGit11('o .gitignore da pasta-mae')
    // .agents/ fica fora do backup de proposito (Gate 3) e quem acusa o que sobra nele e o Gate 1:
    // aqui o pedido de liberar no .gitignore empurrava a ponte do Codex pro backup (5.24)
    else for (const r of fora) if (!proibidoNoBackup(r) && !r.startsWith('.agents/')) falhas.push({ gate: 11, arquivo: r, detalhe: 'fora do repositorio da pasta-mae: liberar o tipo ou o caminho no .gitignore da pasta-mae' })
  }

  // Gate 12: travessao (U+2014 e U+2013) em qualquer texto do kit. O bem-vindo e os guias
  // ja tinham teste proprio; o resto do kit passou calado com ele dentro ate a 4.3.
  // Tambem a faixa de acento literal (U+0300 a U+036F entre colchetes) em .mjs e .js: invisivel
  // no editor e facil de quebrar numa camada de escape; o conserto e a classe p{M} com a flag u.
  const faixaAcento = '[' + String.fromCharCode(0x300) + '-' + String.fromCharCode(0x36f) + ']'
  for (const rel of arquivos) {
    if (!ehTexto(rel) && !rel.endsWith('.html')) continue
    const ehCodigo = /\.(mjs|js)$/i.test(rel)
    readFileSync(join(dirKit, rel), 'utf8').split('\n').forEach((l, i) => {
      if (/[\u2013\u2014]/.test(l)) falhas.push({ gate: 12, arquivo: rel, detalhe: `linha ${i + 1}: travessao (U+2014 ou U+2013)` })
      if (ehCodigo && l.includes(faixaAcento)) falhas.push({ gate: 12, arquivo: rel, detalhe: `linha ${i + 1}: faixa de acento literal (U+0300 a U+036F); usar a classe p{M} com a flag u` })
    })
  }

  // Gate 14: terminal e da IA. Frase que manda o aluno digitar, rodar ou colar comando no
  // terminal, no texto que vai pra ele (detalhe e escopo no terminalProAluno, la em cima).
  for (const rel of arquivos) {
    const direto = RE_FALA_DIRETA.test(rel)
    if (!direto && !rel.endsWith('.md')) continue
    for (const { linha, trecho } of terminalProAluno(readFileSync(join(dirKit, rel), 'utf8'), !direto))
      falhas.push({ gate: 14, arquivo: rel, detalhe: `linha ${linha}: manda o aluno usar o terminal ("${trecho}"); trocar por "a IA roda" ou por clique, ou marcar <!-- ultimo-caso: motivo --> na linha` })
  }

  // Gate 15: frase de contraste (regra 1) no texto do kit: .md, .txt e .html, fora fixtures/
  // (pagina de terceiro guardada como dado de teste) e fora o RESPONDA-AQUI.txt, que na pasta-mae
  // guarda as respostas do aluno com as palavras dele (o /atualizar-kit mantem). Codigo .mjs fica
  // fora: comentario e teste trazem o proibido de proposito. Detalhe no contrasteNoTexto.
  if (!contrasteR1) naoRodou.push({ gate: 15, motivo: `a R-1 da /humanizar nao carregou (${erroR1}); conferir se a humanizar e a ler-avaliacoes estao no _modelo` })
  else {
    try {
      for (const rel of arquivos) {
        if (!/\.(md|txt|html)$/i.test(rel) || /(^|\/)fixtures\//.test(rel) || rel === 'RESPONDA-AQUI.txt') continue
        for (const { linha, trecho } of contrasteNoTexto(readFileSync(join(dirKit, rel), 'utf8'), /\.html$/i.test(rel)))
          falhas.push({ gate: 15, arquivo: rel, detalhe: `linha ${linha}: frase que nega uma coisa pra afirmar outra ("${trecho}"); reescrever afirmando direto, ou por entre aspas se for exemplo citado` })
      }
    } catch (e) {
      naoRodou.push({ gate: 15, motivo: `a R-1 da /humanizar quebrou no meio (${e.message.split('\n')[0]})` })
    }
  }

  // Gate 16: Playwright MCP com versao fixa (rodada 5.28, ata T11). A linha que instala o pacote traz a
  // versao sondada na bancada (o pacote novo pode trazer ferramenta que a trava do MCP nao conhece) e diz
  // qual navegador usa: --isolated (limpo a cada vez) ou --cdp-endpoint (o Chrome dedicado pela porta).
  // O nome do pacote vai em pedacos aqui, senao o gate acusaria este arquivo.
  const MCP_SEM_VERSAO = /@playwright\/mcp(?!@\d+\.\d+\.\d+)/
  const MCP_COM_VERSAO = '@playwright/' + 'mcp@'
  for (const rel of arquivos) {
    if (!/\.(md|html|mjs)$/i.test(rel)) continue
    readFileSync(join(dirKit, rel), 'utf8').split(/\r?\n/).forEach((l, i) => {
      if (MCP_SEM_VERSAO.test(l) || (l.includes(MCP_COM_VERSAO) && !/--isolated|--cdp-endpoint/.test(l)))
        falhas.push({ gate: 16, arquivo: rel, detalhe: `linha ${i + 1}: Playwright MCP sem versao fixa ou sem --isolated nem --cdp-endpoint; fixar a versao sondada na bancada e dizer qual navegador usa` })
      // 5.29 (C1a): com os dois, o --isolated vence calado e abre outro navegador, fora do Chrome dedicado
      else if (l.includes(MCP_COM_VERSAO) && l.includes('--isolated') && l.includes('--cdp-endpoint'))
        falhas.push({ gate: 16, arquivo: rel, detalhe: `linha ${i + 1}: Playwright MCP com --isolated e --cdp-endpoint juntos; escolha um: --isolated (limpo) ou --cdp-endpoint (o Chrome dedicado)` })
    })
  }

  // Gate 13: gavetas da memoria. Todo caminho de memoria que o Mapa do _modelo/AGENTS.md
  // promete tem que existir no _modelo e ter quem escreva ou leia (Tabela de destinos ou Gatilhos)
  if (set.has('_modelo/AGENTS.md')) {
    for (const { caminho, detalhe } of gavetasSoltas(readFileSync(join(dirKit, '_modelo/AGENTS.md'), 'utf8'), set))
      falhas.push({ gate: 13, arquivo: '_modelo/AGENTS.md', detalhe: `${caminho}: ${detalhe}` })
  }

  return { falhas, avisos, naoRodou, total: arquivos.length }
}

// Gate 13. Gaveta que a Tabela de destinos e os Gatilhos chamam pelo apelido do Mapa, e nao
// pelo nome: o Mapa manda skill e regra dizer "o diario" e "a marca", e o caminho sair dele.
// A memoria fria (as duas pastas arquivo/) e lida pelo Recall e escrita pela /faxina, que
// a secao Rotinas descreve: por isso as duas secoes tambem contam como quem usa.
const APELIDOS_GAVETA = { 'diario': 'o diário', 'design-guide.md': 'a marca', 'tom-de-voz.md': 'a marca', 'nomes.md': 'a marca', 'arquivo': 'memória fria' }
const RAIZES_GAVETA = ['_contexto/', '_memoria/', 'marca/']

function secaoMd(txt, titulo) {
  const linhas = txt.split(/\r?\n/)
  const ini = linhas.findIndex(l => l.trim() === `## ${titulo}`)
  if (ini === -1) return ''
  const fim = linhas.findIndex((l, i) => i > ini && l.startsWith('## '))
  return linhas.slice(ini + 1, fim === -1 ? undefined : fim).join('\n')
}

// Devolve [{caminho, detalhe}] de cada gaveta do Mapa que falta no _modelo ou que ninguem usa.
// setKit: caminhos do kit relativos a raiz (pasta conta como existente se tem arquivo dentro,
// porque pasta vazia nao vai no zip nem no git). Caminho com coringa (AAAA, <, *) vira a pasta
// antes do primeiro pedaco com coringa: _memoria/diario/AAAA-MM-DD.md confere _memoria/diario/.
// A raiz sozinha (`marca/` citada no texto) e mencao da pasta, nao gaveta.
export function gavetasSoltas(agentsMd, setKit) {
  const mapa = secaoMd(agentsMd, 'Mapa')
  const quemUsa = ['Tabela de destinos', 'Gatilhos', 'Recall', 'Rotinas'].map(t => secaoMd(agentsMd, t)).join('\n')
  const arquivos = [...setKit]
  const vistos = new Set()
  const achados = []
  // titulo renomeado deixaria a secao vazia e o gate verde sem ter conferido nada
  for (const t of ['Mapa', 'Tabela de destinos']) {
    if (!secaoMd(agentsMd, t).trim()) achados.push({ caminho: 'AGENTS.md', detalhe: `secao "## ${t}" nao encontrada ou vazia: o Gate 13 nao conseguiu conferir as gavetas` })
  }
  for (const linha of mapa.split('\n')) {
    if (!linha.trimStart().startsWith('- ')) continue
    for (const m of linha.matchAll(/`([^`]+)`/g)) {
      let caminho = m[1].trim()
      if (!RAIZES_GAVETA.some(r => caminho.startsWith(r))) continue
      const partes = caminho.split('/')
      const iCoringa = partes.findIndex(p => /AAAA|<|\*/.test(p))
      if (iCoringa !== -1) caminho = partes.slice(0, iCoringa).join('/') + '/'
      if (RAIZES_GAVETA.includes(caminho) || vistos.has(caminho)) continue
      vistos.add(caminho)
      const ehPasta = caminho.endsWith('/')
      const noModelo = `_modelo/${caminho}`
      const existe = ehPasta ? arquivos.some(r => r.startsWith(noModelo)) : setKit.has(noModelo)
      if (!existe) achados.push({ caminho, detalhe: `gaveta do Mapa que nao existe no _modelo${ehPasta ? ' (pasta sem arquivo dentro; pasta vazia leva .gitkeep)' : ''}` })
      const nomeGaveta = caminho.split('/').filter(Boolean).pop()
      const citado = quemUsa.includes(ehPasta ? `${nomeGaveta}/` : nomeGaveta) ||
        (APELIDOS_GAVETA[nomeGaveta] && quemUsa.includes(APELIDOS_GAVETA[nomeGaveta]))
      if (!citado) achados.push({ caminho, detalhe: 'gaveta sem quem escreve nem le: o nome nao aparece na Tabela de destinos, nos Gatilhos, no Recall nem em Rotinas' })
    }
  }
  return achados
}

const NOMES = {
  1: 'Vazamento de informacao', 2: 'Frontmatter das skills',
  3: 'Manifesto de arquivos', 4: 'Links internos', 5: 'Hook de auto-sync',
  6: 'Portabilidade Windows/Mac', 7: 'Empacotamento do zip',
  8: 'Regua do /trafego', 9: 'Travas de seguranca', 10: 'Atualizador',
  11: 'Backup do aluno (.gitignore)', 12: 'Travessao', 13: 'Gavetas da memoria',
  14: 'Terminal e da IA', 15: 'Frase de contraste (regra 1)', 16: 'Playwright MCP com versao fixa',
}

// fui chamado direto? O Node entrega o import.meta.url com link e juncao resolvidos e o argv
// como veio; os dois lados pelo realpathSync, senao chamado por atalho nao roda e sai 0 calado
function chamadoDireto() {
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

if (chamadoDireto()) {
  const dir = process.argv[2] || resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const { falhas, avisos, total, naoRodou = [] } = rodarGates(dir)
  console.log(`Kit: ${dir} (${total} arquivos)\n`)
  for (const a of avisos) console.log(`aviso: ${a}\n`)
  const GATES = Object.keys(NOMES).map(Number)
  for (const g of GATES) {
    const desse = falhas.filter(f => f.gate === g)
    const nr = naoRodou.find(n => n.gate === g)
    const estado = desse.length ? 'FALHOU' : !nr ? 'ok    ' : nr.parcial ? 'parcial' : 'n/a   '
    console.log(`${estado}  Gate ${g}: ${NOMES[g]}${desse.length ? ` (${desse.length})` : ''}${nr && !desse.length ? `: ${nr.motivo}` : ''}`)
    for (const f of desse.slice(0, 15)) console.log(`        ${f.arquivo}: ${f.detalhe}`)
    if (desse.length > 15) console.log(`        ... e mais ${desse.length - 15}`)
  }
  const vermelhos = new Set(falhas.map(f => f.gate)).size
  const fora = naoRodou.filter(n => !falhas.some(f => f.gate === n.gate)).length
  console.log(`\nResultado: ${GATES.length - vermelhos - fora} verdes, ${vermelhos} com falha, ${fora} sem rodar inteiro${vermelhos ? '' : ' (nenhuma conferencia falhou)'}`)
  // exitCode, nunca process.exit: o import do Gate 15 e um await no topo (licao 3.12)
  process.exitCode = falhas.length ? 1 : 0
}
