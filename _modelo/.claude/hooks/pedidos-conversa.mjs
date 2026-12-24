// Pedidos depois do resumo (5.105): quando a conversa enche e o Claude Code a troca por um resumo, este gancho le
// a conversa inteira, que o proprio Claude Code guarda no computador (transcript_path), e devolve o que a pessoa
// escreveu e respondeu, ao pe da letra. Assim o pedido nao depende do que o resumo lembrou, no 1o ou no 10o resumo.
// So le: nao grava nada, porque chave colada no chat nao pode ir parar em arquivo do projeto.
// Quem chama: o aviso-fechamento.mjs nos projetos; o settings da pasta-mae direto (SessionStart, matcher compact).
// Uso a mao, so leitura: node pedidos-conversa.mjs --tudo <conversa.jsonl> --parte <n>
// Saida de gancho vai ate 10.000 caracteres (https://code.claude.com/docs/en/hooks.md, conferido em 2026-12-24).
import { readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const TETO = 9000
const TETO_DO_PEDIDO = 1500
const TAMANHO_DA_PARTE = 20000
const CABECALHO = 'Pedidos desta conversa, ao pé da letra, do mais antigo pro mais novo. Antes de seguir, confira quais já foram atendidos e quais seguem abertos. Quando um contradiz o outro, vale o mais novo.'

// blocos que o programa cola junto da mensagem da pessoa
const RE_DO_SISTEMA = /<(browser_instruction|system-reminder|ide_[a-z_]+|local-command-[a-z]+)>[\s\S]*?<\/\1>/g
// so a mensagem que e inteira o comando; citado no meio de um texto, ele fica como a pessoa escreveu
const RE_COMANDO = /^(?:<command-message>[^<]*<\/command-message>\s*)?<command-name>([^<]*)<\/command-name>(?:\s*<command-args>([\s\S]*)<\/command-args>)?$/

function limpar(conteudo) {
  const blocos = typeof conteudo === 'string' ? [conteudo]
    : Array.isArray(conteudo) ? conteudo.filter(b => b?.type === 'text' && typeof b.text === 'string').map(b => b.text) : []
  const texto = blocos.map(b => b.replace(RE_DO_SISTEMA, '').trim()).filter(Boolean).join('\n')
  const comando = RE_COMANDO.exec(texto)
  return comando ? `${comando[1].trim()} ${(comando[2] ?? '').trim()}`.trim() : texto
}

function doRegistro(o) {
  if (!o || typeof o !== 'object' || o.isSidechain || o.isMeta || o.isCompactSummary) return []
  const respostas = o.toolUseResult?.answers
  if (respostas && typeof respostas === 'object')
    return Object.entries(respostas).map(([p, r]) => ({ tipo: 'botao', texto: `${p}\nResposta: ${r}` }))
  const a = o.type === 'attachment' && o.attachment?.type === 'queued_command' && o.attachment.commandMode === 'prompt' ? o.attachment : null
  // mandado no meio do trabalho vem como anexo da fila; o resto, como mensagem da pessoa
  const [origem, conteudo] = a ? [a.origin, a.prompt] : o.type === 'user' && !o.toolUseResult ? [o.origin, o.message?.content] : []
  const texto = origem?.kind === 'human' ? limpar(conteudo) : ''
  return texto ? [{ tipo: 'pedido', texto }] : []
}

// Os registros da conversa que vale: do ultimo pra tras, pelo pai de cada um, como o Claude Code monta. Quem volta
// a conversa pra um ponto anterior deixa o trecho abandonado no arquivo, fora dessa linha. No resumo, o pai segue no
// logicalParentUuid. Pai que nao esta no arquivo: devolve todos, porque perder pedido e pior que repetir.
function daConversaQueVale(registros) {
  const porId = new Map(registros.filter(o => o?.uuid && !o.isSidechain).map(o => [o.uuid, o]))
  const vale = new Set()
  // progresso chega fora de ordem: o fim da conversa e a ultima mensagem, anexo ou aviso do sistema
  let id = [...porId.values()].findLast(o => ['user', 'assistant', 'attachment', 'system'].includes(o.type))?.uuid
  while (id && !vale.has(id)) {
    const o = porId.get(id)
    if (!o) return registros
    vale.add(id)
    id = o.parentUuid ?? o.logicalParentUuid
  }
  return registros.filter(o => !o?.uuid || vale.has(o.uuid))
}

// texto do .jsonl da conversa -> [{ tipo: 'pedido' | 'botao', texto }], na ordem; linha que nao le e pulada
export function lerPedidos(jsonl) {
  const registros = jsonl.split('\n').flatMap(l => {
    try { return [JSON.parse(l)] } catch { return [] }
  })
  return daConversaQueVale(registros).flatMap(doRegistro)
}

const linha = (p, i) => `${i + 1}. ${p.tipo === 'botao' ? '(pergunta com botão) ' : ''}${p.texto}`

function pedidosDe(caminho) {
  try { return lerPedidos(readFileSync(caminho, 'utf8')).map(linha) } catch { return [] }
}

function fatiar(texto, tamanho) {
  const partes = []
  for (let i = 0; i < texto.length; i += tamanho) partes.push(texto.slice(i, i + tamanho))
  return partes
}

export function partesDosPedidos(caminho, tamanho = TAMANHO_DA_PARTE) {
  return fatiar(pedidosDe(caminho).join('\n\n'), tamanho)
}

export function textoDosPedidos(caminho, teto = TETO) {
  const todos = pedidosDe(caminho)
  if (!todos.length) return ''
  const inteiro = [CABECALHO, ...todos].join('\n\n')
  if (inteiro.length <= teto) return inteiro

  // nao coube: o primeiro e os mais novos, cortados se preciso, e a ordem de ler tudo antes de continuar
  const curtos = todos.map(t => (t.length <= TETO_DO_PEDIDO ? t : `${t.slice(0, TETO_DO_PEDIDO)} [cortado aqui: faltam ${t.length - TETO_DO_PEDIDO} letras]`))
  const barra = String.fromCharCode(92)
  const comBarra = c => c.split(barra).join('/')
  const partes = Math.ceil(todos.join('\n\n').length / TAMANHO_DA_PARTE)
  const ordem = fora => `Nem tudo coube aqui: ${fora} de ${todos.length} pedidos ficaram de fora e pedido longo está cortado. Antes de continuar o trabalho, leia todos inteiros (${partes} ${partes === 1 ? 'parte' : 'partes'}, trocando o número no fim):\nnode "${comBarra(fileURLToPath(import.meta.url))}" --tudo "${comBarra(caminho)}" --parte 1`
  let livre = teto - [CABECALHO, ordem(todos.length), curtos[0]].join('\n\n').length
  const novos = []
  for (let i = curtos.length - 1; i > 0 && curtos[i].length + 2 <= livre; i--) {
    novos.unshift(curtos[i])
    livre -= curtos[i].length + 2
  }
  return [CABECALHO, ordem(todos.length - 1 - novos.length), curtos[0], ...novos].join('\n\n')
}

function chamadoDireto() {
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)) } catch { return false }
}

if (chamadoDireto()) {
  const [modo, conversa, , numero] = process.argv.slice(2)
  if (modo === '--tudo') {
    const partes = partesDosPedidos(conversa)
    const parte = partes[Number(numero ?? 1) - 1]
    console.log(parte ?? `Essa parte não existe: a conversa tem ${partes.length} partes.`)
    process.exitCode = parte === undefined ? 1 : 0
  } else {
    try {
      const e = JSON.parse(readFileSync(0, 'utf8'))
      if (e?.hook_event_name === 'SessionStart' && e.source === 'compact') process.stdout.write(textoDosPedidos(e.transcript_path))
    } catch { /* calado: nunca atrapalha a volta do resumo */ }
    process.exitCode = 0
  }
}
