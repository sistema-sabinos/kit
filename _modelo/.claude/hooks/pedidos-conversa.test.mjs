// Testes da devolucao dos pedidos depois do resumo (5.105).
// Rodar: node --test --test-reporter=tap _modelo/.claude/hooks/pedidos-conversa.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { lerPedidos, textoDosPedidos, partesDosPedidos, TETO } from './pedidos-conversa.mjs'

const HOOK = fileURLToPath(new URL('./pedidos-conversa.mjs', import.meta.url))
const HUMANO = { kind: 'human' }

// as linhas no formato que o Claude Code grava (visto em 94 conversas reais em 2026-12-24)
const humano = (texto, extra = {}) => ({ type: 'user', origin: HUMANO, message: { role: 'user', content: texto }, ...extra })
const emBlocos = (...textos) => humano(textos.map(text => ({ type: 'text', text })))
const noMeio = (texto, extra = {}) => ({ type: 'attachment', attachment: { type: 'queued_command', commandMode: 'prompt', origin: HUMANO, prompt: [{ type: 'text', text: texto }], ...extra } })
const botao = answers => ({ type: 'user', message: { content: [{ type: 'tool_result', content: 'x' }] }, toolUseResult: { answers } })
const resumo = n => [
  { type: 'system', subtype: 'compact_boundary', compactMetadata: { trigger: 'auto' } },
  { type: 'user', isCompactSummary: true, origin: HUMANO, message: { content: `This session is being continued. RESUMO-${n}` } },
]
const ia = texto => ({ type: 'assistant', message: { content: [{ type: 'text', text: texto }] } })
const jsonl = linhas => linhas.flat().map(l => JSON.stringify(l)).join('\n') + '\n'

function comConversa(conteudo, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'pedidos-conversa-'))
  try {
    const arq = join(dir, 'conversa.jsonl')
    writeFileSync(arq, conteudo)
    return fn(arq, dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const textos = conteudo => lerPedidos(conteudo).map(p => p.texto)

test('doze pedidos atravessam tres resumos, uma vez cada, em ordem', () => {
  const p = Array.from({ length: 12 }, (_, i) => `pedido numero ${i + 1} fim`)
  const c = jsonl([p.slice(0, 4).map(t => humano(t)), ia('ok'), resumo(1), p.slice(4, 8).map(t => humano(t)), resumo(2), p.slice(8).map(t => humano(t)), resumo(3)])
  assert.deepEqual(textos(c), p)
  comConversa(c, arq => {
    const t = textoDosPedidos(arq)
    const onde = p.map(x => t.indexOf(x))
    assert.ok(onde.every(i => i >= 0) && onde.every((v, i) => !i || v > onde[i - 1]), t)
    for (const x of p) assert.equal(t.split(x).length, 2, x)
    assert.ok(!t.includes('RESUMO-'), t)
  })
})

test('pedido mandado no meio do trabalho e resposta de botao voltam', () => {
  const c = jsonl([humano('faz o anuncio'), noMeio('pode ir ate o fim'), botao({ 'Qual cor?': 'Azul (Recomendado)', 'Publica?': 'Sim' })])
  assert.deepEqual(lerPedidos(c), [
    { tipo: 'pedido', texto: 'faz o anuncio' },
    { tipo: 'pedido', texto: 'pode ir ate o fim' },
    { tipo: 'botao', texto: 'Qual cor?\nResposta: Azul (Recomendado)' },
    { tipo: 'botao', texto: 'Publica?\nResposta: Sim' },
  ])
})

test('o que nao foi a pessoa que escreveu fica fora', () => {
  const c = jsonl([
    humano('de verdade'),
    humano('texto da skill', { isMeta: true }),
    humano('do ajudante', { isSidechain: true }),
    { type: 'user', origin: { kind: 'task-notification' }, message: { content: '<task-notification>x</task-notification>' } },
    { type: 'user', message: { content: 'sem origem' } },
    { type: 'user', origin: HUMANO, message: { content: [{ type: 'tool_result', content: 'saida' }] }, toolUseResult: { stdout: 'saida' } },
    noMeio('aviso de tarefa', { commandMode: 'task-notification', origin: { kind: 'task-notification' } }),
    { type: 'queue-operation', operation: 'enqueue', content: 'repetido na fila' },
    ia('resposta'),
  ])
  assert.deepEqual(textos(c), ['de verdade'])
})

test('os blocos do sistema saem do texto, e o comando com barra fica com o que veio depois', () => {
  const c = jsonl([
    emBlocos('<browser_instruction># Chrome\nregras</browser_instruction>arruma o site', '<system-reminder>data</system-reminder>', '<ide_opened_file>x.md</ide_opened_file>', 'e o rodape'),
    humano('<command-message>bastao</command-message>\n<command-name>/bastao</command-name>\n<command-args>comeca pelo passo 2</command-args>'),
    humano('<command-message>iniciar</command-message>\n<command-name>/iniciar</command-name>'),
    humano('<system-reminder>so sistema</system-reminder>'),
    humano('o preco e < 50 e o <b>titulo</b> fica'),
  ])
  assert.deepEqual(textos(c), ['arruma o site\ne o rodape', '/bastao comeca pelo passo 2', '/iniciar', 'o preco e < 50 e o <b>titulo</b> fica'])
})

// Codex comum da 5.105: comando citado no meio do texto virava o pedido inteiro, e a proibicao em volta sumia
test('comando citado dentro do pedido nao engole o resto do texto', () => {
  const citado = 'Revise este exemplo: <command-name>/syncar</command-name>. Nao execute e nao publique nada.'
  const comeca = '<command-name>/syncar</command-name> e o que aparece no log, nao rode'
  const termina = 'nao rode nem publique isto: <command-name>/syncar</command-name>'
  assert.deepEqual(textos(jsonl([humano(citado), humano(comeca), humano(termina)])), [citado, comeca, termina])
})

// Codex final da 5.105: quem volta a conversa pra um ponto anterior abandona o que veio depois dele
const no = (uuid, parentUuid, registro) => ({ uuid, parentUuid, ...registro })
test('pedido abandonado ao voltar a conversa nao reaparece, nem depois do resumo', () => {
  const volta = [no('u1', null, humano('faz o post')), no('a1', 'u1', ia('ok')), no('u2', 'a1', humano('publica no canal B')), no('a2', 'u2', ia('ok')),
    no('q2', 'a2', noMeio('e no canal C')), no('u3', 'a1', humano('melhor so salvar'))]
  assert.deepEqual(textos(jsonl(volta)), ['faz o post', 'melhor so salvar'])
  const [limite, resumido] = resumo(1)
  const comResumo = [...volta, no('b1', null, { ...limite, logicalParentUuid: 'u3' }), no('s1', 'b1', resumido), no('u4', 's1', humano('agora agenda'))]
  assert.deepEqual(textos(jsonl(comResumo)), ['faz o post', 'melhor so salvar', 'agora agenda'])
})

// Codex comum da 5.105: registro de progresso chega fora de ordem e nao pode virar o fim da conversa
test('progresso atrasado no fim do arquivo nao esconde o pedido mais novo', () => {
  const c = [no('u1', null, humano('faz o post')), no('a1', 'u1', ia('ok')), no('u2', 'a1', humano('nao publique, so salve')), no('p1', 'a1', { type: 'progress' })]
  assert.deepEqual(textos(jsonl(c)), ['faz o post', 'nao publique, so salve'])
})

test('cadeia quebrada devolve todos: na duvida, nenhum pedido se perde', () => {
  assert.deepEqual(textos(jsonl([no('u1', null, humano('um')), no('u2', 'sumiu', humano('dois')), no('u3', 'u2', humano('tres'))])), ['um', 'dois', 'tres'])
})

test('pedido longo volta inteiro, letra por letra, quando a soma cabe', () => {
  const longo = 'detalhe '.repeat(750) + 'ULTIMA'
  assert.ok(longo.length > 6000 && longo.length < TETO, 'canario do tamanho')
  comConversa(jsonl([humano('curto'), humano(longo)]), arq => {
    const t = textoDosPedidos(arq)
    assert.ok(t.includes(longo))
    assert.ok(!t.includes('--tudo'), 'nada ficou de fora, entao nao manda ler o resto')
    assert.ok(t.startsWith('Pedidos desta conversa, ao pé da letra'), t.slice(0, 80))
  })
})

test('pedido gigante nao expulsa os outros, e as partes trazem ele inteiro', () => {
  const gigante = 'INICIO ' + 'x'.repeat(50000) + ' FINAL'
  comConversa(jsonl([humano('primeiro de todos'), humano(gigante), humano('terceiro'), humano('ultimo')]), arq => {
    const t = textoDosPedidos(arq)
    assert.ok(t.length <= TETO, String(t.length))
    for (const x of ['primeiro de todos', 'INICIO', 'terceiro', 'ultimo', '--tudo', '--parte 1']) assert.ok(t.includes(x), x)
    const partes = partesDosPedidos(arq)
    assert.ok(partes.length >= 3 && partes.every(p => p.length <= 20000), partes.map(p => p.length).join())
    assert.ok(partes.join('').includes(gigante))
    assert.ok(t.includes(`${partes.length} partes`), t.slice(0, 700))
  })
})

test('duzentos pedidos: teto respeitado, primeiro e ultimo presentes, e as partes trazem todos', () => {
  const p = Array.from({ length: 200 }, (_, i) => `[${i + 1}] ` + 'palavra '.repeat(20))
  comConversa(jsonl(p.map(x => humano(x))), arq => {
    const t = textoDosPedidos(arq)
    assert.ok(t.length <= TETO, String(t.length))
    assert.ok(t.includes('[1] palavra') && t.includes('[200] palavra') && t.includes('[199] palavra'), t.slice(-300))
    const dentro = p.filter(x => t.includes(x.trim())).length
    assert.ok(dentro > 20 && dentro < 200, String(dentro))
    assert.ok(t.includes(`${200 - dentro} de 200`), t.slice(0, 700))
    const tudo = partesDosPedidos(arq).join('')
    for (const x of p) assert.ok(tudo.includes(x.trim()))
  })
})

test('linha cortada no fim nao derruba as outras; arquivo ausente ou vazio devolve vazio', () => {
  comConversa(jsonl([humano('inteiro')]) + '{"type":"user","origin":{"kind":"hum', arq => assert.ok(textoDosPedidos(arq).includes('inteiro')))
  comConversa('', arq => { assert.equal(textoDosPedidos(arq), ''); assert.deepEqual(partesDosPedidos(arq), []) })
  assert.equal(textoDosPedidos(join(tmpdir(), 'nao-existe-5105.jsonl')), '')
  assert.equal(textoDosPedidos(undefined), '')
  comConversa(jsonl([null, 3, { type: 'user' }, { type: 'user', origin: HUMANO }, { type: 'attachment' }, humano('vale')]), arq => assert.ok(textoDosPedidos(arq).includes('vale')))
})

const rodar = (args, entrada) => spawnSync(process.execPath, [HOOK, ...args], { encoding: 'utf8', input: entrada === undefined ? '' : typeof entrada === 'string' ? entrada : JSON.stringify(entrada) })

test('chamado como gancho: fala so depois do resumo, sai 0 sempre e nao grava nada', () => {
  const isca = 'sk-ant-ISCA-' + 'a1b2'.repeat(8)
  comConversa(jsonl([humano(`usa a chave ${isca}`), humano('segundo')]), (arq, dir) => {
    const antes = readFileSync(arq, 'utf8')
    const r = rodar([], { hook_event_name: 'SessionStart', source: 'compact', transcript_path: arq })
    assert.deepEqual([r.status, r.stderr], [0, ''])
    assert.ok(r.stdout.includes('segundo'), r.stdout)
    for (const e of [{ hook_event_name: 'SessionStart', source: 'startup', transcript_path: arq }, { hook_event_name: 'Stop', transcript_path: arq }, { hook_event_name: 'SessionStart', source: 'compact' }, '{quebrado', 'null'])
      assert.deepEqual((x => [x.status, x.stdout, x.stderr])(rodar([], e)), [0, '', ''], JSON.stringify(e))
    assert.deepEqual(readdirSync(dir), ['conversa.jsonl'], 'nenhum arquivo nasceu')
    assert.equal(readFileSync(arq, 'utf8'), antes)
  })
})

test('--tudo imprime a parte pedida, e parte que nao existe diz quantas ha', () => {
  comConversa(jsonl([humano('A' + 'y'.repeat(30000) + 'Z')]), arq => {
    const [um, dois, tres] = ['1', '2', '3'].map(n => rodar(['--tudo', arq, '--parte', n]))
    assert.deepEqual([um.status, dois.status, tres.status], [0, 0, 1])
    assert.ok(um.stdout.includes('Ayy') && dois.stdout.includes('yyZ'))
    assert.match(tres.stdout, /2 partes/)
  })
})
