// Testes das duas leituras que saem da conversa: o Conferente (conferente.mjs) e a vistoria (vistoria.mjs), com o que elas dividem
// (claude-trancado.mjs). Projeto temporario e Claude de mentira, que anota o que recebeu: nenhum gasta cota.
// Rodar: node --test leituras.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { TETO_KB, esconder, fatiar, pegar, proporGrupos } from './vistoria.mjs'
import { dadoPessoal } from './claude-trancado.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url)), LF = String.fromCharCode(10), CR = String.fromCharCode(13)
// a copia da pasta-mae nao tem hooks/: o teste usa os do _modelo
const HOOKS = [resolve(AQUI, '../../../hooks'), resolve(AQUI, '../../../../_modelo/.claude/hooks')].find(p => existsSync(join(p, 'lib', 'claude-filho.mjs')))
const { CHAVES } = await import(pathToFileURL(join(HOOKS, 'auto-sync.mjs')).href)
const REUNIAO = '2026-12-30-agenda', DIZ = `_memoria/conselho/${REUNIAO}`

// iscas montadas em pedacos: inteiras, o proprio backup seguraria este arquivo
const CHAVE = ['sk', 'live', 'Isca0123456789abcdef'].join('_')
const [ABRE, FECHA] = ['BEGIN', 'END'].map(p => `-----${p} PRIVATE ${'KEY'}-----`)
const MIOLO = 'MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC7'
const EMAIL = ['fulana', 'exemplo.com.br'].join('@')

const FALSO = `import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const args = process.argv.slice(2), quero = JSON.parse(readFileSync(process.env.FALSO_QUERO, 'utf8')), LOG = process.env.FALSO_LOG
const diz = x => console.log(JSON.stringify(x))
if (args[0] === 'auth') { diz(quero.login ?? { authMethod: 'claude.ai', apiProvider: 'firstParty' }); process.exit(0) }
if (args[0] === '--version') { console.log((quero.versao ?? '2.1.357') + ' (Claude Code)'); process.exit(0) }
const andar = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? andar(d + '/' + e.name) : [d + '/' + e.name]))
let entrada = ''
process.stdin.on('data', d => { entrada += d }).on('end', () => {
  const sistema = args.includes('--system-prompt') ? args[args.indexOf('--system-prompt') + 1] : ''
  const quem = entrada.startsWith('Leia pelo ângulo desta ficha') ? (entrada.includes('Diga só o que os outros deixaram passar') ? 'ponto' : 'papel') : sistema.startsWith('Você confere fatos') ? 'conferente' : 'cetico'
  const antes = existsSync(LOG) ? readFileSync(LOG, 'utf8').split(String.fromCharCode(10)).filter(l => l.startsWith('{"quem":"' + quem + '"')).length : 0
  appendFileSync(LOG, JSON.stringify({ quem, args, entrada, cwd: process.cwd(), chave: Object.keys(process.env).some(k => /^ANTHROPIC_/i.test(k)), arquivos: Object.fromEntries(andar('.').map(f => [f.slice(2), readFileSync(f, 'utf8')])) }) + String.fromCharCode(10))
  const sobra = join(process.env.CLAUDE_CONFIG_DIR, 'projects', process.cwd().replace(/[^A-Za-z0-9]/g, '-'))
  mkdirSync(sobra, { recursive: true }); writeFileSync(join(sobra, 'sobra.txt'), 'trecho do codigo')
  // 'ponto@x.ts' vale so pro pedido que tem x.ts: os leitores andam juntos, e a ordem de chegada nao se sabe
  const chave = Object.keys(quero).find(k => k.startsWith(quem + '@') && entrada.includes(k.slice(quem.length + 1))) ?? quem, q = quero[chave]
  const r = Array.isArray(q) ? q[Math.min(antes, q.length - 1)] : q
  const responde = () => {
    diz({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed', resetsAt: 1798621800, isUsingOverage: r === 'EXTRA' } })
    if (r === 'EXTRA') { setTimeout(() => {}, 60000); return }
    if (r === 'COTA') { diz({ type: 'result', is_error: true, result: "You've hit your session limit · resets 3:45pm", total_cost_usd: 0 }); writeFileSync(LOG + '.caiu', ''); process.exitCode = 1; return }
    diz({ type: 'result', is_error: false, result: typeof r === 'string' ? r : JSON.stringify(r), total_cost_usd: 1, modelUsage: { m: { inputTokens: 10, cacheCreationInputTokens: 20, outputTokens: 30, cacheReadInputTokens: 9999 } } })
  }
  // 'espera' segura a resposta: ate outra chamada comecar ('ponto@x.ts') ou ate alguem cair ('queda'), com folga pro script perceber
  const alvo = quero.espera?.[chave]
  if (!alvo) return responde()
  const [de, arquivo] = alvo.split('@'), veio = () => (alvo === 'queda' ? existsSync(LOG + '.caiu') : readFileSync(LOG, 'utf8').split(String.fromCharCode(10)).some(l => l.startsWith('{"quem":"' + de + '"') && l.includes(arquivo)))
  const vigia = setInterval(() => { if (veio()) { clearInterval(vigia); setTimeout(responde, 700) } }, 50)
})
`

// p: { raiz, roda(script, ...args), quero(obj), log(), grava(rel, texto), le(rel) }
function comProjeto(fn, { hooks = true } = {}) {
  const raiz = mkdtempSync(join(tmpdir(), 'conselho-leituras-'))
  try {
    const scripts = join(raiz, '.claude', 'skills', 'conselho', 'scripts'), fora = join(raiz, '.fora')
    for (const d of [scripts, fora, join(raiz, '_memoria', 'conselho'), join(raiz, '_contexto', 'pessoas')]) mkdirSync(d, { recursive: true })
    for (const f of ['claude-trancado.mjs', 'conferente.mjs', 'vistoria.mjs']) cpSync(join(AQUI, f), join(scripts, f))
    cpSync(join(AQUI, '../referencias'), join(scripts, '../referencias'), { recursive: true })
    if (hooks) { mkdirSync(join(raiz, '.claude', 'hooks', 'lib'), { recursive: true }); for (const f of ['auto-sync.mjs', 'lib/claude-filho.mjs']) cpSync(join(HOOKS, f), join(raiz, '.claude', 'hooks', f)) }
    writeFileSync(join(fora, 'claude-falso.mjs'), FALSO)
    const LOG = join(fora, 'log.jsonl'), env = { ...process.env, CLAUDE_CODE_EXECPATH: join(fora, 'claude-falso.mjs'), FALSO_LOG: LOG, FALSO_QUERO: join(fora, 'quero.json'), CLAUDE_CONFIG_DIR: join(fora, 'config'), [['ANTHROPIC', 'API', 'KEY'].join('_')]: 'isca-de-cobranca' }
    const p = {
      raiz, env, quero: o => writeFileSync(join(fora, 'quero.json'), JSON.stringify(o)),
      grava: (rel, texto) => { mkdirSync(dirname(join(raiz, rel)), { recursive: true }); writeFileSync(join(raiz, rel), texto) }, le: rel => readFileSync(join(raiz, rel), 'utf8'),
      log: () => (existsSync(LOG) ? readFileSync(LOG, 'utf8').split(LF).filter(Boolean).map(l => JSON.parse(l)) : []),
      roda: (script, ...args) => { const r = spawnSync(process.execPath, [join(scripts, script), ...args], { cwd: raiz, env, encoding: 'utf8', timeout: 50_000 }); return { codigo: r.status, saida: r.stdout.trim(), erro: r.stderr.trim() } },
      sobras: () => { const d = join(fora, 'config', 'projects'); return existsSync(d) ? readdirSync(d) : [] },
    }
    p.quero({})
    return fn(p)
  } finally { rmSync(raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
}
const valorDe = (args, nome) => args[args.indexOf(nome) + 1]

// ---------- o que as duas dividem ----------
test('dado de pessoa e achado pelo tipo, e numero de lei, preco e data passam', () => {
  for (const [t, tipo] of [[`fale com ${EMAIL}`, 'e-mail'], [`https://x.com/?q=${EMAIL.replace('@', '%40')}`, 'e-mail'], ['CPF 123.456.789-09', 'CPF'], ['12.345.678/0001-90', 'CNPJ'], ['12.ABC.345/01DE-35', 'CNPJ'],
    ['(11) 91234-5678', 'telefone'], ['+55 11 91234 5678', 'telefone'], ['a Maria das Dores paga', 'nome de pessoa'],
    // do jeito que se escreve no dia a dia: com espaco, com o 9 separado, sem DDD, com sobrenome no meio
    ['CPF 123 456 789 09', 'CPF'], ['(11) 9 1234-5678', 'telefone'], ['11 9 1234.5678', 'telefone'], ['me chama no 91234-5678', 'telefone'], ['a Maria Souza das Dores paga', 'nome de pessoa']]) assert.equal(dadoPessoal(t, ['maria-das-dores']), tipo, t)
  for (const t of ['Lei 13.709/2018, art. 7', 'R$ 1.234.567,89 por mês', 'em 2026-12-30 às 14:30', 'limite de 100.000 por dia', 'mariana vende flor', 'NCM 9504.50.00', 'CEP 01310-100', 'EAN 7891234567895', 'pedido 2000009876543210', 'de 9 a 12 de janeiro de 2027', 'entre 2026 e 2027']) assert.equal(dadoPessoal(t, ['maria']), null, t)
  assert.equal(dadoPessoal('a Maria foi com o Pedro, a Ana e o tio ver as Dores', ['maria-dores']), null, 'dois nomes longe um do outro nao sao a mesma pessoa')
})

test('na pasta-mae, que nao tem hooks, as duas param com a frase e nao chamam ninguem', () => comProjeto(p => {
  p.grava(`${DIZ}-conferir.md`, '1. Pix: cobrar o sinal. Pergunta: mudou?')
  p.grava('app/codigo/a.js', 'x')
  for (const r of [p.roda('conferente.mjs', '--reuniao', REUNIAO), p.roda('vistoria.mjs', 'escolher')]) {
    assert.equal(r.codigo, 1)
    assert.match(r.erro, /só roda dentro de um projeto/)
  }
  assert.equal(p.log().length, 0)
}, { hooks: false }))

test('login fora da assinatura e versao velha param antes de gastar, nas duas', () => comProjeto(p => {
  p.grava(`${DIZ}-conferir.md`, '1. Pix: cobrar o sinal. Pergunta: mudou?')
  p.grava('app/codigo/api/pagar.js', 'stripe')
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda de salão.')
  for (const [quero, frase] of [[{ login: { authMethod: 'console', apiProvider: 'firstParty' } }, /login da assinatura/], [{ login: { authMethod: 'claude.ai', apiProvider: 'bedrock' } }, /login da assinatura/], [{ versao: '2.1.327' }, /versão 2\.1\.327 e isto pede a 2\.1\.328/]]) {
    p.quero(quero)
    for (const r of [p.roda('conferente.mjs', '--reuniao', REUNIAO), p.roda('vistoria.mjs', 'ler', '--reuniao', REUNIAO, '--grupos', 'tudo')]) assert.match(`${r.codigo} ${r.erro}`, new RegExp('^1 .*' + frase.source), r.saida)
  }
  assert.equal(p.log().length, 0, 'alguem foi chamado')
}))

// ---------- o Conferente ----------
const FATO = (titulo, mais = {}) => ({ item: 1, titulo, o_que_acontece: `${titulo} acontece.`, o_que_fazer: `resolver ${titulo}.`, peso: 'antes_de_publicar', fonte: `https://oficial.exemplo/${titulo}`, data_da_fonte: '2026-12-01', trecho: `trecho de ${titulo}`, ...mais })
const LISTA = ['# O que o plano usa de fora', '', '1. Pix do cartão: cobrar o sinal. Pergunta: conta nova recebe Pix hoje?', '2. Resend: mandar a confirmação. Pergunta: qual o limite do grátis hoje?'].join(LF)

test('Conferente: so entra o que passou nos dois leitores, e o resto sai dito, item por item', () => comProjeto(p => {
  p.grava(`${DIZ}-conferir.md`, [LISTA, '3. Stripe: cobrar o plano. Pergunta: qual a taxa hoje?', '4. LGPD: apagar a conta. Pergunta: qual o prazo?'].join(LF))
  p.quero({ conferente: { achados: [FATO('Alfa', { peso: 'para_tudo' }), FATO('Beta', { peso: 'PARA TUDO' }), FATO('Gama', { peso: 'para_tudo' }), FATO('Delta'), FATO('Epsilon', { peso: 'para_tudo' }), FATO('Zeta')], igual: [3], nao_deu_pra_conferir: [{ item: 2, por_que: 'a página do limite não abriu' }] },
    // sem voto pro 6: conferencia que nao houve nao vira sim. A segunda pagina do 2 e a mesma, entao nao conta
    cetico: { itens: [{ n: '1', estado: 'confere', oficial: true, segunda: 'https://oficial.exemplo/dois' }, { n: 2, estado: 'confere', oficial: true, segunda: 'http://www.oficial.exemplo/Beta/#limites' }, { n: 3, estado: 'confere', oficial: false, por_que: 'é um blog' }, { n: 4, estado: 'trecho_existe_mas_nao_sustenta', oficial: true, por_que: 'a página fala de outro plano' }, { n: 5, estado: 'pagina_nao_abriu', oficial: true }] } })
  const r = p.roda('conferente.mjs', '--reuniao', REUNIAO)
  assert.equal(r.codigo, 0, r.erro)
  const [, bom, igual, semConferir, caiu] = p.le(`${DIZ}-conferido.md`).split(/^## .*$/m)
  assert.ok(bom.includes('**Alfa** (pode derrubar o plano)') && bom.includes('Segunda página oficial: https://oficial.exemplo/dois'), bom)
  assert.ok(/\*\*Beta\*\* \(pode derrubar o plano\)[^]*Achei numa página só/.test(bom), 'o fato que derruba o plano com uma pagina so sai avisado')
  // o segundo leitor so viu o que acontece e o trecho: a sugestao e a data sao de um leitor so, e saem ditas
  assert.ok(bom.includes('Sugestão do leitor, que ninguém conferiu: resolver Alfa.') && bom.includes('data que o leitor viu: 2026-12-01'), bom)
  for (const nome of ['Gama', 'Delta', 'Epsilon', 'Zeta']) assert.ok(!bom.includes(nome), `${nome} passou sem os dois votos`)
  assert.ok(igual.includes('- Stripe') && !igual.includes('LGPD'), igual)
  assert.ok(semConferir.includes('Epsilon (pode derrubar o plano): https://oficial.exemplo/Epsilon') && semConferir.includes('Zeta') && semConferir.includes('Resend: a página do limite não abriu'), semConferir)
  assert.ok(semConferir.includes('LGPD: o leitor não disse nada deste item'), 'item que ninguem olhou sumiu calado')
  assert.ok(caiu.includes('Gama (pode derrubar o plano): é um blog. https://oficial.exemplo/Gama') && caiu.includes('Delta (resolver antes de publicar): a página fala de outro plano'), caiu)
  assert.match(caiu, /Tokens: 120/)
  assert.match(r.saida, /conferidos em página oficial: 2; sem conferir: 4; caíram na segunda leitura: 2\..*umas 6 conversas normais/)
}))

test('Conferente: silencio nao vira sinal verde, e conferencia que nao aconteceu nao fica gravada', () => comProjeto(p => {
  const roda = () => p.roda('conferente.mjs', '--reuniao', REUNIAO), conferente = o => p.quero({ conferente: { achados: [], ...o } }), falhou = [{ item: 1, por_que: 'fora do ar' }, { item: 2, por_que: 'fora do ar' }]
  p.grava(`${DIZ}-conferir.md`, LISTA)
  // nenhuma pagina abriu: nada foi conferido, e a proxima vez tem de tentar de novo
  conferente({ nao_deu_pra_conferir: falhou })
  const nada = roda()
  assert.equal(nada.codigo, 1)
  assert.match(nada.erro, /não consegui conferir nada agora: Pix do cartão: fora do ar; Resend: fora do ar/)
  assert.ok(!existsSync(join(p.raiz, `${DIZ}-conferido.md`)))
  // metade: diz que nao confirmou, em vez de "nada muda"
  conferente({ igual: [1], nao_deu_pra_conferir: 'o limite do Resend' })
  assert.equal(roda().codigo, 0)
  assert.equal(p.log().length, 2, 'a que falhou contou como feita')
  const meio = p.le(`${DIZ}-conferido.md`)
  assert.ok(meio.includes('Nenhum fato passou nas duas leituras.') && !meio.includes('Nada que mude o plano') && meio.includes('- o limite do Resend') && meio.includes('- Resend: o leitor não disse nada deste item'), meio)
  p.grava(`${DIZ}-conferir.md`, LISTA.replace('conta nova', 'conta recém-aberta'))
  conferente({ igual: [1, 2] })
  assert.equal(roda().codigo, 0)
  assert.ok(p.le(`${DIZ}-conferido.md`).includes('Nada que mude o plano.'))
}))

test('Conferente: roda trancado, fora do projeto, so com a internet e a porta, e nao deixa sobra', () => comProjeto(p => {
  p.grava(`${DIZ}-conferir.md`, LISTA)
  p.quero({ conferente: { achados: [FATO('Alfa')], nao_deu_pra_conferir: [] }, cetico: { itens: [{ n: 1, estado: 'confere', oficial: true }] } })
  assert.equal(p.roda('conferente.mjs', '--reuniao', REUNIAO).codigo, 0)
  const log = p.log()
  assert.deepEqual(log.map(l => l.quem), ['conferente', 'cetico'])
  for (const l of log) {
    assert.ok(l.args.includes('--restricted') && valorDe(l.args, '--permission-mode') === 'dontAsk' && l.args.includes('--strict-mcp-config'), 'sem a tranca')
    assert.equal(valorDe(l.args, '--tools'), 'WebSearch,WebFetch')
    assert.ok(!resolve(l.cwd).startsWith(resolve(p.raiz)) && !existsSync(l.cwd), 'rodou no projeto ou deixou a pasta')
    assert.deepEqual([l.arquivos, l.chave], [{}, false], 'viu arquivo ou chave de cobranca')
    const [porta] = JSON.parse(valorDe(l.args, '--settings')).hooks.PreToolUse
    assert.ok(porta.matcher === 'WebSearch|WebFetch' && porta.hooks[0].args[1] === 'porta' && porta.hooks[0].onFailure === 'block', JSON.stringify(porta))
  }
  assert.ok(log[0].entrada.includes('1. Pix do cartão') && !log[0].entrada.includes('# O que o plano usa'), 'so os itens da lista saem')
  assert.deepEqual(p.sobras(), [], 'sobra em ~/.claude/projects')
}))

test('Conferente: lista com dado de pessoa ou chave para antes, dizendo linha e tipo, nunca o valor', () => comProjeto(p => {
  p.grava('_contexto/pessoas/maria-das-dores.md', '# Maria')
  for (const [ruim, tipo] of [[EMAIL, 'e-mail'], ['(11) 91234-5678', 'telefone'], ['123.456.789-09', 'CPF'], [CHAVE, 'chave do Stripe'], ['Maria das Dores', 'nome de pessoa']]) {
    p.grava(`${DIZ}-conferir.md`, `${LISTA}${LF}3. Serviço: usa ${ruim}. Pergunta: mudou?`)
    const r = p.roda('conferente.mjs', '--reuniao', REUNIAO)
    assert.equal(r.codigo, 1, ruim)
    assert.ok(r.erro.includes(`linha 5: ${tipo}`) && !(r.erro + r.saida).includes(ruim), r.erro)
  }
  // sem conseguir ler os nomes, a conferencia de nome nao acontece: parar, em vez de seguir calado
  rmSync(join(p.raiz, '_contexto/pessoas'), { recursive: true })
  p.grava('_contexto/pessoas', 'virou arquivo')
  p.grava(`${DIZ}-conferir.md`, LISTA)
  assert.match(p.roda('conferente.mjs', '--reuniao', REUNIAO).erro, /não consegui ler a pasta _contexto\/pessoas/)
  assert.equal(p.log().length, 0)
}))

test('Conferente: lista que falta, vazia, comprida ou sem pergunta explica o que falta', () => comProjeto(p => {
  const roda = () => { const r = p.roda('conferente.mjs', '--reuniao', REUNIAO); assert.equal(r.codigo, 1); return r.erro }
  assert.match(roda(), /falta a lista/)
  p.grava(`${DIZ}-conferir.md`, 'sem numero nenhum')
  assert.match(roda(), /de 1 a 12 itens numerados, e achei 0/)
  p.grava(`${DIZ}-conferir.md`, Array.from({ length: 13 }, (_, i) => `${i + 1}. Coisa: uso. Pergunta: mudou?`).join(LF))
  assert.match(roda(), /achei 13/)
  p.grava(`${DIZ}-conferir.md`, ['1. Coisa: uso. Pergunta: mudou?', '2. Outra coisa: uso.'].join(LF))
  assert.match(roda(), /o item 2 da lista não termina/)
  // o item sem numero nao seria conferido, e ninguem saberia
  p.grava(`${DIZ}-conferir.md`, [LISTA, '- Stripe: cobrar. Pergunta: qual a taxa?'].join(LF))
  assert.match(roda(), /a linha 5 da lista não tem número/)
  assert.equal(p.roda('conferente.mjs', '--reuniao', 'sem-data').codigo, 2)
  assert.equal(p.log().length, 0)
}))

test('Conferente: lista ja conferida nao gasta de novo; mudou a lista, confere', () => comProjeto(p => {
  p.grava(`${DIZ}-conferir.md`, LISTA)
  p.quero({ conferente: { achados: [], igual: [1, 2] } })
  assert.equal(p.roda('conferente.mjs', '--reuniao', REUNIAO).codigo, 0)
  assert.equal(p.log().length, 1, 'sem achado, o segundo leitor nao roda')
  // vale o que esta escrito, nao a hora do arquivo: o backup e a copia trocam a hora
  const depois = new Date(Date.now() + 5000)
  utimesSync(join(p.raiz, `${DIZ}-conferir.md`), depois, depois)
  assert.match(p.roda('conferente.mjs', '--reuniao', REUNIAO).saida, /já foi conferida, sem gasto novo/)
  assert.equal(p.log().length, 1)
  // mudou com a leitura no meio, ou depois dela: o item novo ninguem olhou
  p.grava(`${DIZ}-conferir.md`, [LISTA, '3. Stripe: cobrar. Pergunta: qual a taxa?'].join(LF))
  utimesSync(join(p.raiz, `${DIZ}-conferir.md`), new Date(0), new Date(0))
  p.roda('conferente.mjs', '--reuniao', REUNIAO)
  assert.equal(p.log().length, 2)
}))

test('Conferente: cota que acaba e uso extra pago param com a frase, sem gravar; resposta torta ganha uma segunda chance', () => comProjeto(p => {
  p.grava(`${DIZ}-conferir.md`, LISTA)
  for (const [quero, frase] of [['COTA', /a cota do seu plano acabou por agora e volta em \d{2}\/\d{2}\/\d{4}/], ['EXTRA', /entrou no uso extra, que é pago: parei na hora, e pode aparecer uma cobrança pequena/]]) {
    p.quero({ conferente: quero })
    // o filho do uso extra fica 60 s vivo, e o prazo do roda e 50: quem esperasse por ele sairia sem codigo
    const r = p.roda('conferente.mjs', '--reuniao', REUNIAO)
    assert.equal(r.codigo, 1)
    assert.match(r.erro, frase)
    assert.ok(!existsSync(join(p.raiz, `${DIZ}-conferido.md`)))
  }
  assert.equal(p.log().length, 2, 'insistiu depois da cota')
  p.quero({ conferente: ['x', 'x', 'isto não é o json', { achados: [], igual: [1, 2] }] })
  assert.equal(p.roda('conferente.mjs', '--reuniao', REUNIAO).codigo, 0)
  assert.equal(p.log().length, 4)
}))

test('a porta barra e-mail e nome na busca e no endereco, e deixa o assunto passar', () => comProjeto(p => {
  const porta = (entrada, ...nomes) => spawnSync(process.execPath, [join(p.raiz, '.claude/skills/conselho/scripts/conferente.mjs'), 'porta', ...nomes], { input: entrada, encoding: 'utf8' }).status
  const pede = tool_input => JSON.stringify({ tool_name: 'x', tool_input })
  assert.equal(porta(pede({ query: 'limite do Resend grátis' }), 'Fulana Souza'), 0)
  assert.equal(porta(pede({ url: 'https://resend.com/pricing', prompt: 'qual o limite' }), 'Fulana Souza'), 0)
  for (const ruim of [{ query: `quem é ${EMAIL}` }, { url: `https://x.exemplo/?q=${EMAIL.replace('@', '%40')}` }, { url: 'https://x.exemplo/?q=fulana%20souza' }, { url: 'https://x.exemplo', prompt: 'mande pra Fulana Souza' }, { url: 'https://x.exemplo', prompt: `mande pra Fulana${LF}Souza` },
    // um "%" solto no texto desligava a leitura do endereco codificado; e o codigo pode vir dobrado
    { url: 'https://x.exemplo/?q=fulana%20souza', prompt: 'a taxa de 5% mudou?' }, { url: 'https://x.exemplo/?q=fulana%2520souza' }]) assert.equal(porta(pede(ruim), 'Fulana Souza'), 2, JSON.stringify(ruim))
  for (const estranho of ['isto não é json', '{"tool_name":"x"}']) assert.equal(porta(estranho), 2, 'na duvida, nao passa')
}))

// ---------- a vistoria: escolher ----------
const APP = {
  'app/codigo/src/app/api/pagar/route.ts': 'import Stripe from "stripe"', 'app/codigo/src/lib/desconto.ts': 'export const total = (preco: number) => preco * 0.9',
  'app/codigo/src/app/entrar/acoes.ts': 'await supabase.auth.signInWithPassword({})', 'app/codigo/banco/0001.sql': 'create policy "ver" on clientes',
  'app/codigo/src/app/agenda/acoes.ts': '"use server"', 'app/codigo/servidor.js': 'app.post("/x", (req, res) => eval(req.body.a))',
  'app/codigo/src/app/clientes/page.tsx': 'supabase.from("clientes").select()', 'app/codigo/src/lib/formato.ts': 'export const hora = 1',
  'app/codigo/src/components/Botao.tsx': 'export const Botao = () => null',
}
// arquivo de quase um grupo inteiro cada um, pra eles nao caberem juntos
const gordo = (texto, kb = 40) => texto + LF + '//'.padEnd(kb * 1024 - texto.length - 1, 'x')
const comApp = (p, arquivos = APP, kb = 40) => { for (const [f, t] of Object.entries(arquivos)) p.grava(f, gordo(t, kb)) }

test('escolher: agrupa por assunto, do que mais doi pro que menos, com o gasto das tres opcoes, e nada some calado', () => comProjeto(p => {
  comApp(p)
  p.grava('app/codigo/main.dart', 'void main() {}')
  p.grava('app/codigo/estilo.css', 'a{}')
  p.grava('app/codigo/node_modules/x/index.js', 'stripe')
  p.grava('app/codigo/src/lib/gerado.js', gordo('x', 260))
  p.grava('app/codigo/src/lib/cobranca.ts', gordo('stripe', 60))
  p.grava('app/codigo/src/lib/chaves.ts', `const a = "${CHAVE}"`)
  p.grava('app/codigo/auth.config.ts', gordo('export const authConfig = {}'))
  p.grava('app/codigo/src/lib/desconto.test.ts', 'test()')
  // pasta que se pula pelo nome pode ser parte do app: sai dita, pra pessoa ou a conversa notar
  p.grava('app/codigo/src/app/api/vendor/route.ts', 'stripe')
  const r = p.roda('vistoria.mjs', 'escolher'), s = r.saida
  assert.equal(r.codigo, 0, r.erro)
  const ordem = ['api/pagar/route.ts', 'entrar/acoes.ts', '0001.sql', 'agenda/acoes.ts', 'clientes/page.tsx'].map(f => s.indexOf(f))
  assert.ok(ordem.every((n, i) => n > 0 && (i === 0 || n > ordem[i - 1])), `fora de ordem: ${ordem}${LF}${s}`)
  // 0,14 conversa por KB lido e 2,5 por grupo: 7 grupos de 40 KB e um de 60 dao 47,6 mais 20
  assert.match(s, /- recomendados: grupos 1 a 8, .*: umas 68 conversas normais e uns 24 minutos/)
  assert.match(s, /- essenciais: grupos 1 a 6,/)
  assert.match(s, /- tudo: grupos 1 a 10,/)
  assert.match(s, /acesso \(1 arquivos, 40 KB\): auth\.config\.ts/, 'o arquivo do login ficou de fora')
  assert.match(s, /Fica de fora, teste, tipo ou arquivo já montado \(1\): src\/lib\/desconto\.test\.ts/)
  assert.match(s, /Fica de fora, pasta com nome de teste, de código de terceiro ou de versão montada \(1\): src\/app\/api\/vendor$/m)
  // do maior pro menor, so o que vai ser lido: a tela que ficou de fora nao entra
  assert.match(s, /^Passa de 15 KB, .* \(10\): src\/lib\/cobranca\.ts \(60 KB\), (?!.*Botao)/m)
  assert.ok(/porta de entrada \(1 arquivos, 40 KB\): servidor\.js/.test(s), 'Express com eval ficou de fora da porta')
  assert.match(s, /tela sem dinheiro, acesso nem dado \(1\): src\/components\/Botao\.tsx/)
  assert.match(s, /parece gerado \(1\): src\/lib\/gerado\.js/)
  assert.match(s, /não sei ler: \.dart \(1\)/)
  assert.match(s, /\(1 arquivos, 60 KB\): src\/lib\/cobranca\.ts/, 'arquivo maior que o teto vai sozinho')
  assert.ok(s.includes('src/lib/chaves.ts linha 1 (chave do Stripe)') && !s.includes(CHAVE), s)
  assert.ok(!s.includes('node_modules') && !s.includes('estilo.css'))
  assert.equal(p.log().length, 0, 'escolher chamou o Claude')
  assert.deepEqual(readdirSync(join(p.raiz, '_memoria', 'conselho')), [], 'escolher gravou antes do sim')
}))

test('escolher: app pequeno e uma leitura so, com as telas; pasta sem codigo conhecido diz que nao sabe ler', () => comProjeto(p => {
  comApp(p, APP, 1)
  const s = p.roda('vistoria.mjs', 'escolher').saida
  assert.match(s, /Com o sim: node \S+vistoria\.mjs ler --reuniao <AAAA-MM-DD-tema> --grupos recomendados$/)
  p.grava('meu codigo/api/pagar.js', 'stripe')
  assert.match(p.roda('vistoria.mjs', 'escolher', '--pasta', 'meu codigo').saida, /--grupos recomendados --pasta "meu codigo"$/, 'sem a pasta, o ler leria outro codigo')
  assert.ok(s.includes('em um grupo.') && s.includes('1. o app inteiro (9 arquivos') && s.includes('Botao.tsx'), s)
  assert.equal(s.split('conversas normais').length - 1, 1, 'uma opcao so')
  p.grava('outra/main.dart', 'void main() {}')
  const r = p.roda('vistoria.mjs', 'escolher', '--pasta', 'outra')
  assert.equal(r.codigo, 1)
  assert.match(r.erro, /não sei ler este app.*\.dart \(1\)/)
  for (const f of ['a', 'b']) p.grava(`so-tela/${f}.tsx`, gordo('export const T = 1'))
  assert.match(p.roda('vistoria.mjs', 'escolher', '--pasta', 'so-tela').erro, /^não sobrou código pra ler em so-tela: é tela sem dinheiro, acesso nem dado: a\.tsx, b\.tsx$/)
  // ha codigo, e ficou todo de fora: o motivo e outro, e a chave que ja apareceu tem de ser dita
  p.grava('gigante/index.html', gordo(`<script>const s = "${CHAVE}"</script>`, 260))
  for (const args of [['escolher'], ['ler', '--reuniao', REUNIAO, '--grupos', 'tudo']]) {
    p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
    const g = p.roda('vistoria.mjs', ...args, '--pasta', 'gigante')
    assert.equal(g.codigo, 1)
    assert.ok(g.erro.includes('não sobrou código pra ler em gigante: passa de 200 KB e parece gerado: index.html') && g.erro.includes('Chave escrita no código, que já é defeito: index.html linha 1 (chave do Stripe)'), g.erro)
  }
}))

test('escolher: o comando do sim traz so as opcoes que existem', () => comProjeto(p => {
  p.grava('app/codigo/src/app/clientes/page.tsx', gordo('supabase.from("clientes").select()'))
  p.grava('app/codigo/src/lib/formato.ts', gordo('export const hora = 1'))
  const so = p.roda('vistoria.mjs', 'escolher').saida
  assert.ok(!so.includes('- recomendados:') && /--grupos tudo$/.test(so), so)
  // pedir a que nao existe dizia que os arquivos tinham sumido
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  const vazia = p.roda('vistoria.mjs', 'ler', '--reuniao', REUNIAO, '--grupos', 'essenciais')
  assert.equal(vazia.codigo, 1)
  assert.match(vazia.erro, /^a opção essenciais não tem nada pra ler neste app\. Peça com --grupos tudo$/)
  assert.equal(p.log().length, 0)
  comApp(p)
  assert.match(p.roda('vistoria.mjs', 'escolher').saida, /--grupos <recomendados, essenciais ou tudo>$/)
}))

test('escolher: regra do Firebase, rota do Flask e consulta do Drizzle entram pelo que fazem', () => comProjeto(p => {
  const quem = { 'firestore.rules': ['allow read: if true;', 1], 'database.rules.json': ['{"rules":{".read":true}}', 1], 'app.py': ['@app.route("/pagar")', 3], 'vendas.py': ['valor = request.form["v"]', 3], 'src/app/fichas/page.tsx': ['const l = await db.select().from(fichas)', 4], 'src/app/ajuda/page.tsx': ['const l = Array.from(itens)', null] }
  for (const [f, [texto]] of Object.entries(quem)) p.grava(`app/codigo/${f}`, gordo(texto))
  const { grupos, telas } = proporGrupos(join(p.raiz, 'app', 'codigo'), CHAVES)
  for (const [f, [, nivel]] of Object.entries(quem)) assert.equal(telas.includes(f) ? null : grupos.find(g => g.arquivos.includes(f))?.nivel, nivel, f)
}))

test('escolher: pasta de fora do projeto, a .claude e a que nao existe sao recusadas', () => comProjeto(p => {
  comApp(p, APP, 1)
  for (const [pasta, frase] of [['..', /dentro deste projeto/], ['.claude/skills', /fora da pasta \.claude/], ['nao-tem', /não achei a pasta nao-tem/]]) {
    const r = p.roda('vistoria.mjs', 'escolher', '--pasta', pasta)
    assert.equal(r.codigo, 1, pasta)
    assert.match(r.erro, frase)
  }
  // nome que comeca com dois pontos nao e a pasta de cima
  p.grava('..app/pagar.js', 'stripe')
  assert.equal(p.roda('vistoria.mjs', 'escolher', '--pasta', '..app').codigo, 0)
}))

test('escolher: atalho na pasta do codigo nao se segue, e sai dito', () => comProjeto(p => {
  p.grava('app/codigo/index.js', 'stripe')
  p.grava('app/pagamentos/cobrar.js', 'stripe')
  const atalhos = ['pagamentos', 'node_modules'].map(n => join(p.raiz, 'app', 'codigo', n))
  for (const a of atalhos) symlinkSync(join(p.raiz, 'app', 'pagamentos'), a, 'junction')
  try {
    const s = p.roda('vistoria.mjs', 'escolher').saida
    assert.ok(!s.includes('cobrar.js') && /^Fica de fora, atalho pra outro lugar \(1\): pagamentos$/m.test(s), s)
    p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
    p.quero({ papel: { achados: [] }, ponto: { achados: [] } })
    assert.equal(lerV(p, '--grupos', 'tudo').codigo, 0)
    assert.match(fecha(p).saida, /^Fora da divisão, ninguém leu: pagamentos$/m)
    // so o atalho na pasta: o motivo nao e "app que eu nao sei ler"
    rmSync(join(p.raiz, 'app/codigo/index.js'))
    assert.match(p.roda('vistoria.mjs', 'escolher').erro, /^não sobrou código pra ler em app\/codigo: é atalho pra outro lugar: pagamentos$/)
  } finally { for (const a of atalhos) rmSync(a) }
}))

test('dois grupos que cabem numa leitura viram um, e nenhum passa do teto sozinho por juntar', () => comProjeto(p => {
  comApp(p, APP, 14)
  const base = join(p.raiz, 'app', 'codigo'), { grupos, telas } = proporGrupos(base, CHAVES)
  assert.ok(grupos.every(g => g.bytes <= TETO_KB * 1024), JSON.stringify(grupos))
  for (const a of grupos) for (const b of grupos) if (a !== b) assert.ok(a.bytes + b.bytes > TETO_KB * 1024, `cabiam juntos: ${a.assunto} e ${b.assunto}`)
  assert.equal(grupos.flatMap(g => g.arquivos).length + telas.length, 9, 'arquivo sumiu ou dobrou')
  // o git do Windows troca o final de linha, e na vistoria simulada isso virou um grupo a mais no aviso
  for (const f of Object.keys(APP)) p.grava(f, p.le(f).split(LF).join(CR + LF))
  assert.deepEqual(proporGrupos(base, CHAVES).grupos, grupos, 'o final de linha mudou os grupos')
}))

test('o que manda mensagem pro cliente entra na opcao recomendada, mesmo lendo ficha dele', () => comProjeto(p => {
  const envios = ['import { Resend } from "resend"', 'const t = nodemailer.createTransport({})', 'import smtplib', 'client = Twilio(a, b)']
  for (const [i, quem] of envios.entries()) p.grava(`app/codigo/src/lib/aviso${i}.ts`, gordo(`${quem}${LF}banco.from("clientes")`))
  const { grupos } = proporGrupos(join(p.raiz, 'app', 'codigo'), CHAVES)
  for (const i of envios.keys()) assert.equal(grupos.find(g => g.arquivos.includes(`src/lib/aviso${i}.ts`)).nivel, 3, envios[i])
}))

// ---------- a vistoria: esconder a chave ----------
test('esconder: a chave sai, a conta das linhas fica e a moldura sem miolo passa', () => {
  const codigo = ['const a = 1', `const s = "${CHAVE}"; const b = 2`, `// colei aqui ${CHAVE}`, `const pem = \`${ABRE}`, MIOLO, MIOLO, `${FECHA}\``, 'const c = 3', `const monta = k => "${ABRE}" + k + "${FECHA}"`, 'fim'].join(LF)
  const { texto, chaves } = esconder(codigo, CHAVES), linhas = texto.split(LF)
  assert.ok(!texto.includes(CHAVE) && !texto.includes(MIOLO), texto)
  assert.equal(linhas.length, 10)
  assert.equal(linhas[1], 'const s = "[chave escondida]"; const b = 2')
  assert.deepEqual([linhas[0], linhas[7], linhas[9]], ['const a = 1', 'const c = 3', 'fim'])
  assert.ok(linhas[8].includes('monta = k'), 'codigo que monta a moldura nao e chave')
  assert.deepEqual(chaves, [{ linha: 2, tipo: 'chave do Stripe' }, { linha: 3, tipo: 'chave do Stripe' }, { linha: 4, tipo: 'chave privada' }])
  const duas = esconder(`x("${CHAVE}", "ok", "${CHAVE}9")`, CHAVES)
  assert.equal(duas.texto, 'x("[chave escondida]", "ok", "[chave escondida]")')
  // a moldura sem miolo nao pode esconder do detector a chave que vem na mesma linha
  const junto = esconder(`const m = "${ABRE}", s = "${CHAVE}"`, CHAVES)
  assert.deepEqual([junto.texto.includes(CHAVE), junto.chaves], [false, [{ linha: 1, tipo: 'chave do Stripe' }]])
  // a chave com senha tem cabecalho antes do miolo: vale o bloco ate o END
  const comSenha = esconder([ABRE, 'Proc-Type: 4,ENCRYPTED', '', MIOLO, FECHA, 'fim'].join(LF), CHAVES)
  assert.deepEqual([comSenha.texto.includes(MIOLO), comSenha.texto.split(LF)[5]], [false, 'fim'])
  // no codigo minificado a imagem embutida esta na mesma linha da chave
  const minificado = `const secret="${'Abc123'.repeat(12)}";const icone="data:image/png;base64,AAAA"`
  assert.equal(esconder(minificado, CHAVES).texto, 'const secret="[chave escondida]";const icone="data:image/png;base64,AAAA"')
  // sem o END (cortada, ou montada em pedacos) o miolo sai do mesmo jeito, e o resto do arquivo fica
  const semFim = esconder([ABRE, MIOLO, `"${MIOLO}"`, 'const depois = 1'].join(LF), CHAVES)
  assert.deepEqual([semFim.texto.includes(MIOLO), semFim.texto.split(LF)[3], semFim.chaves], [false, 'const depois = 1', [{ linha: 1, tipo: 'chave privada' }]])
  // codigo que so limpa a moldura nao e chave, nem com uma linha de tracos no meio
  const limpa = [`pem.replace("${ABRE}", "")`, '// ' + '='.repeat(60), `.replace("${FECHA}", "")`].join(LF)
  assert.deepEqual(esconder(limpa, CHAVES), { texto: limpa, chaves: [] })
  // codigo que so cita a moldura la em cima nao leva junto tudo que vem ate a chave de verdade
  const longe = esconder([`if (pem.startsWith("${ABRE}")) usar(pem)`, 'const meio = 1', ABRE, MIOLO, FECHA].join(LF), CHAVES)
  assert.deepEqual([longe.texto.split(LF).slice(0, 2), longe.chaves], [[`if (pem.startsWith("${ABRE}")) usar(pem)`, 'const meio = 1'], [{ linha: 3, tipo: 'chave privada' }]])
  // duas no mesmo texto: o codigo que vem depois delas nao pode sumir
  assert.equal(esconder(`x("${CHAVE},${CHAVE}"); if (y) apagar("tudo")`, CHAVES).texto, 'x("[chave escondida]"); if (y) apagar("tudo")')
})

test('ler: arquivo que o PowerShell antigo gravou em UTF-16 se le como texto, e a chave dele aparece', () => comProjeto(p => {
  p.grava('app/codigo/banco.sql', '')
  writeFileSync(join(p.raiz, 'app/codigo/banco.sql'), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(`create policy "ver" on clientes -- ${CHAVE}`, 'utf16le')]))
  const s = p.roda('vistoria.mjs', 'escolher').saida
  assert.ok(s.includes('banco.sql linha 1 (chave do Stripe)'), s)
}))

// ---------- a vistoria: ler ----------
const acho = (titulo, gravidade, linhas = '7', arquivo = 'src/app/api/pagar/route.ts') => ({ arquivo, linhas, titulo, o_que_acontece: `${titulo} acontece.`, gravidade })
const PAPEL = { achados: [acho('preço da tela', 1, '40-52'), acho('nome feio', 4)] }, PONTO = { achados: [acho('aviso repetido', 2, '4-6'), acho('sem nota', 'alta', '9')] }
const fecha = (p, ...mais) => p.roda('vistoria.mjs', 'fechar', '--reuniao', REUNIAO, ...mais)
const lerV = (p, ...mais) => p.roda('vistoria.mjs', 'ler', '--reuniao', REUNIAO, ...mais)
// PAPEL tres vezes e PONTO uma dao 5 achados graves por grupo
const anota = (p, ...defs) => p.grava('app/defeitos.md', defs.map(d => `### ${d}: preço da tela${LF}${LF}- Prova: achado na vistoria`).join(LF + LF))
const decide = (p, n, texto = '1, 2, 3, 4 e 5: DEF-001') => { anota(p, 'DEF-001'); p.grava(`${DIZ}-vistoria/destino-${n}.md`, texto) }
const lidosEm = l => [...l.entrada.matchAll(/<codigo arquivo="([^"]+)"/g)].map(m => m[1])

test('fatiar: vizinhos juntos ate o teto, na ordem, e arquivo maior sozinho', () => {
  const c = (f, kb) => [f, 'x'.repeat(kb * 1024)], nomes = l => fatiar(l, 15 * 1024).map(f => f.map(([n]) => n).join('+'))
  assert.deepEqual(nomes([c('a', 5), c('b', 5), c('c', 5), c('d', 1), c('e', 40), c('f', 2)]), ['a+b+c', 'd', 'e', 'f'])
  assert.deepEqual(nomes([c('a', 40)]), ['a'])
  assert.deepEqual(nomes([]), [])
})

test('ler: um grupo por vez, com o codigo no pedido, sem ferramenta, sem copia no disco e sem a chave', () => comProjeto(p => {
  comApp(p)
  p.grava('app/codigo/.env.local', 'SEGREDO=isca')
  p.grava('app/codigo/src/app/api/pagar/route.ts', gordo(`import Stripe from "stripe"${LF}const a = "${CHAVE}"`).split(LF).join(CR + LF))
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda de um salão, feita em Next.js.')
  p.quero({ papel: PAPEL, ponto: PONTO })
  const r = lerV(p, '--grupos', 'essenciais')
  assert.equal(r.codigo, 0, r.erro)
  assert.match(r.saida, /^grupo 1 lido \(dinheiro.*\): 5 achados de gravidade 1 e 2 pra conferir e 3 menores/)
  assert.ok(r.saida.includes(`grupo-1.md e, antes de consertar, escreva o destino de cada grave em ${DIZ}-vistoria/destino-1.md`), r.saida)
  assert.match(r.saida, /Até aqui: 1 grupos, 8 achados, umas 12 conversas normais de leitura\. Tokens: 240/)
  // seguir e parar, os dois comandos em toda volta: quem para no meio tambem precisa fechar
  assert.match(r.saida, /Faltam 3\. Pra ler o próximo: node \S+vistoria\.mjs ler --reuniao 2026-12-30-agenda\. Pra parar aqui, com os destinos escritos: node \S+vistoria\.mjs fechar --reuniao 2026-12-30-agenda$/)
  const log = p.log(), ponto = log.at(-1)
  assert.deepEqual(log.map(l => l.quem), ['papel', 'papel', 'papel', 'ponto'])
  // cada papel da mesa tecnica le uma vez, com a ficha da reuniao
  for (const f of ['Arquiteto de IA', 'Engenheiro de IA generativa', 'Cientista de dados', 'Ponto de Falha']) assert.equal(log.filter(l => l.entrada.includes(`<ficha>${LF}# Papel ${f}`)).length, 1, f)
  for (const l of log) {
    assert.ok(l.args.includes('--restricted') && valorDe(l.args, '--permission-mode') === 'dontAsk' && valorDe(l.args, '--tools') === '', 'leitor com ferramenta')
    assert.deepEqual([l.arquivos, l.chave], [{}, false], 'codigo no disco ou chave de cobranca')
    assert.deepEqual(lidosEm(l), ['src/app/api/pagar/route.ts'], 'leu fora do grupo')
    assert.ok(!l.entrada.slice(l.entrada.indexOf('<codigo'), l.entrada.lastIndexOf('</codigo>')).includes(CR), 'final de linha do Windows no pedido')
    assert.ok(l.entrada.includes('Contexto: Agenda de um salão') && l.entrada.includes('1: import Stripe from "stripe"') && l.entrada.includes('Onde está escrito [chave escondida]'), l.entrada.slice(0, 400))
    assert.ok(!existsSync(l.cwd), 'a pasta neutra ficou pra tras')
  }
  assert.ok(!JSON.stringify(log).includes(CHAVE) && !JSON.stringify(log).includes('SEGREDO=isca'), 'a chave saiu do projeto')
  for (const f of ['arquiteto-ia', 'engenheiro-llmops', 'cientista-dados']) assert.ok(ponto.entrada.includes(`## ${f}${LF}1. [src/app/api/pagar/route.ts 40-52] preço da tela`), `o Ponto de Falha nao viu o que ${f} achou`)
  assert.deepEqual(p.sobras(), [])
  const [, um, dois, resto] = p.le(`${DIZ}-vistoria/grupo-1.md`).split('## Gravidade ')
  assert.ok(um.startsWith('1, trava tudo (3)') && um.split('`src/app/api/pagar/route.ts:40-52`: preço da tela').length === 4, um)
  // linha 4 antes da 9; gravidade que nao e numero se confere, nunca some
  assert.ok(dois.startsWith('2, quebra uma função (2)') && dois.indexOf('aviso repetido') < dois.indexOf('sem nota'), dois)
  // a conta segue de uma parte pra outra: o numero vale pro grupo inteiro, e e ele que o destino usa
  assert.ok(resto.startsWith('3 e 4, só pra lista (3)') && resto.includes('6. `src/app/api/pagar/route.ts:7`: nome feio'), resto)
  assert.deepEqual(readdirSync(join(p.raiz, `${DIZ}-vistoria`)).sort(), ['app.md', 'grupo-1.json', 'grupo-1.md', 'plano.json'])
}))

test('ler: achado com quebra de linha no meio ocupa uma linha so, e nenhum numero se repete', () => comProjeto(p => {
  p.grava('app/codigo/api/pagar.js', 'stripe')
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  p.quero({ papel: { achados: [{ arquivo: 'api/pagar.js', linhas: '1', titulo: `cobra${LF}2. duas vezes`, o_que_acontece: `Passos:${CR}${LF}1. paga${LF}2. paga de novo`, gravidade: 1 }] }, ponto: { achados: [] } })
  assert.equal(lerV(p, '--grupos', 'tudo').codigo, 0)
  assert.deepEqual(p.le(`${DIZ}-vistoria/grupo-1.md`).split(/[\r\n]+/).flatMap(l => /^(\d+)\. /.exec(l)?.[1] ?? []), ['1', '2', '3'])
}))

// a resposta fica guardada: um item vazio nela quebraria o relatorio de novo a cada tentativa, e a leitura paga nunca sairia
test('ler: item vazio na resposta sai, sem travar a vistoria', () => comProjeto(p => {
  p.grava('app/codigo/api/pagar.js', 'stripe')
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  p.quero({ papel: { achados: [null, 'solto', acho('cobra duas vezes', 1, '1', 'api/pagar.js')] }, ponto: { achados: [null] } })
  const r = lerV(p, '--grupos', 'tudo')
  assert.match(r.saida, /^grupo 1 lido \(o app inteiro\): 3 achados de gravidade 1 e 2/, r.erro)
}))

test('ler: quem acaba nao regrava o plano, entao duas leituras juntas nao apagam a conta uma da outra', () => comProjeto(p => {
  comApp(p)
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  p.quero({ papel: PAPEL, ponto: PONTO })
  assert.equal(lerV(p, '--grupos', 'essenciais').codigo, 0)
  // com o plano trancado, regravar quebra
  const noPlano = join(p.raiz, `${DIZ}-vistoria/plano.json`)
  chmodSync(noPlano, 0o444)
  try { assert.throws(() => writeFileSync(noPlano, ''), 'canario: o plano nao ficou trancado'); assert.match(lerV(p).saida, /^grupo 2 lido/) } finally { chmodSync(noPlano, 0o666) }
  assert.match(fecha(p).erro, /grupo 1: 1, 2, 3, 4, 5 \(sem linha\); grupo 2: 1, 2, 3, 4, 5 \(sem linha\)/)
}))

test('ler de novo segue do proximo, sem reler; opcao maior no meio soma; no fim nao gasta', () => comProjeto(p => {
  comApp(p)
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  p.quero({ papel: PAPEL, ponto: PONTO })
  for (const n of [1, 2, 3, 4]) { assert.equal(lerV(p, ...(p.log().length ? [] : ['--grupos', 'essenciais'])).codigo, 0); decide(p, n) }
  assert.equal(new Set(p.log().flatMap(lidosEm)).size, 4, 'releu um grupo')
  assert.match(lerV(p).saida, /todos os 4 grupos escolhidos já foram lidos\. Até aqui: 4 grupos, 32 achados.*vistoria\.mjs fechar --reuniao 2026-12-30-agenda/s)
  assert.equal(p.log().length, 16, 'gastou sem ter o que ler')
  // mexer no codigo entre uma leitura e outra nao muda a divisao combinada com a pessoa
  p.grava('app/codigo/src/lib/novo-stripe.ts', gordo('stripe'))
  assert.match(lerV(p, '--grupos', 'recomendados').saida, /^grupo 5 lido \(porta de entrada/)
  assert.ok(!JSON.parse(p.le(`${DIZ}-vistoria/plano.json`)).grupos.some(g => g.arquivos.includes('src/lib/novo-stripe.ts')))
}))

test('ler: com dois grupos devendo destino, o proximo espera, sem gastar', () => comProjeto(p => {
  comApp(p)
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  p.quero({ papel: PAPEL, ponto: PONTO })
  // um devendo e o normal: ele se confere enquanto o seguinte e lido
  assert.equal(lerV(p, '--grupos', 'essenciais').codigo, 0)
  assert.match(lerV(p).saida, /^grupo 2 lido/)
  decide(p, 1, '1 e 2: DEF-001')
  const r = lerV(p), antes = p.log().length
  assert.equal(r.codigo, 1)
  assert.match(r.erro, /^antes do próximo: achado grave sem destino que valha\. grupo 1: 3, 4, 5 \(sem linha\); grupo 2: 1, 2, 3, 4, 5 \(sem linha\)\./)
  assert.equal(antes, 8, 'leu antes de decidir')
  decide(p, 1)
  assert.match(lerV(p).saida, /^grupo 3 lido/)
}))

test('ler: arquivo que mudou de lugar no meio e dito, e grupo que ficou vazio nao vira lido', () => comProjeto(p => {
  comApp(p, APP, 14)
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  p.quero({ papel: PAPEL, ponto: PONTO })
  const plano = () => JSON.parse(p.le(`${DIZ}-vistoria/plano.json`)).grupos, some = f => rmSync(join(p.raiz, 'app/codigo', f)), tudo = n => decide(p, n, `${Array.from({ length: JSON.parse(p.le(`${DIZ}-vistoria/grupo-${n}.json`)).graves }, (_, i) => i + 1).join(', ')}: DEF-001`)
  lerV(p, '--grupos', 'tudo')
  const [, dois, tres, ...mais] = plano()
  assert.ok(dois.arquivos.length > 1 && tres && !mais.length, 'canario: a divisao de teste mudou')
  some(dois.arquivos[0])
  tres.arquivos.forEach(some)
  const r = lerV(p), antes = p.log().length
  assert.ok(r.saida.startsWith('grupo 2 lido') && r.saida.includes('Sumiu do disco depois da divisão, e ninguém leu: ') && [dois.arquivos[0], ...tres.arquivos].every(f => r.saida.includes(f)), r.saida)
  tudo(1)
  tudo(2)
  assert.match(lerV(p).saida, /^todos os 2 grupos escolhidos já foram lidos/)
  assert.equal(p.log().length, antes, 'gastou com grupo vazio')
  // o arquivo que so mudou de nome e codigo que ninguem leu; o teste do conserto nao conta
  p.grava('app/codigo/src/lib/mudou-de-nome.ts', 'x')
  p.grava('app/codigo/src/lib/conserto.test.ts', 'x')
  const s = fecha(p).saida
  assert.ok(s.startsWith('Vistoria: 2 de 3 grupos') && s.includes('Grupos que ninguém leu: 3 (') && s.includes(`Sumiu do disco depois da divisão, e ninguém leu: ${dois.arquivos[0]}`) && s.endsWith('Código novo depois da divisão, que ninguém leu: src/lib/mudou-de-nome.ts'), s)
}))

test('ler: cota que acaba no meio do grupo nao joga fora a fatia ja paga', () => comProjeto(p => {
  comApp(p, APP, 14)
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  p.quero({ papel: PAPEL, ponto: PONTO, 'ponto@desconto.ts': 'COTA' })
  const caiu = lerV(p, '--grupos', 'tudo'), antes = p.log().length
  assert.equal(caiu.codigo, 1)
  assert.match(caiu.erro, /a cota do seu plano acabou por agora/)
  assert.ok(!existsSync(join(p.raiz, `${DIZ}-vistoria/grupo-1.md`)), 'grupo pela metade saiu como lido')
  const pagas = p.log().filter(l => !(l.quem === 'ponto' && lidosEm(l).includes('src/lib/desconto.ts'))).length
  p.quero({ papel: PAPEL, ponto: PONTO })
  const volta = lerV(p)
  assert.match(volta.saida, /^grupo 1 lido/)
  const pedidos = ls => ls.flatMap(l => lidosEm(l).map(f => `${l.quem}@${f}`)), primeira = pedidos(p.log().slice(0, antes)).filter(q => q !== 'ponto@src/lib/desconto.ts'), segunda = pedidos(p.log().slice(antes))
  assert.ok(primeira.includes('papel@src/lib/desconto.ts') && segunda.includes('ponto@src/lib/desconto.ts'), JSON.stringify([primeira, segunda]))
  // vale resposta por resposta: na parte em que so o ultimo leitor caiu, os outros tres nao se pagam de novo
  for (const q of primeira) assert.ok(!segunda.includes(q), `pagou de novo por ${q}`)
  // cada resposta de mentira gasta 60 tokens, e as da vez que caiu tambem contam
  assert.ok(volta.saida.includes(`Tokens: ${(60 * (pagas + p.log().length - antes)).toLocaleString('pt-BR')}`), `${pagas} pagas antes: ${volta.saida}`)
  assert.ok(!existsSync(join(p.raiz, `${DIZ}-vistoria/grupo-1-partes.json`)))
}))

test('ler: depois que um leitor cai, nenhuma conversa nova comeca', () => comProjeto(p => {
  comApp(p, Object.fromEntries(Object.entries(APP).filter(([f]) => /pagar|desconto/.test(f))), 14)
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  // a parte do pagar so responde depois da queda da outra: o Ponto de Falha dela gastaria depois do aviso de parar
  p.quero({ papel: PAPEL, ponto: PONTO, 'papel@route.ts': PAPEL, 'papel@desconto.ts': 'COTA', espera: { 'papel@route.ts': 'queda' } })
  assert.equal(lerV(p, '--grupos', 'tudo').codigo, 1)
  assert.deepEqual([...new Set(p.log().map(l => l.quem))], ['papel'])
  // o que ja vinha vindo chegou e ficou guardado
  p.quero({ papel: PAPEL, ponto: PONTO })
  const antes = p.log().length
  assert.match(lerV(p).saida, /^grupo 1 lido/)
  assert.ok(!p.log().slice(antes).some(l => l.quem === 'papel' && lidosEm(l).includes('src/app/api/pagar/route.ts')), 'pagou de novo a resposta que chegou depois da queda')
}))

test('ler: depois da queda, a resposta torta de outro leitor nao ganha segunda chance', () => comProjeto(p => {
  comApp(p, Object.fromEntries(Object.entries(APP).filter(([f]) => /pagar|desconto/.test(f))), 14)
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  p.quero({ 'papel@route.ts': 'isto não é o json', 'papel@desconto.ts': 'COTA', espera: { 'papel@route.ts': 'queda' } })
  assert.match(lerV(p, '--grupos', 'tudo').erro, /cota do seu plano/)
  assert.equal(p.log().filter(l => lidosEm(l).includes('src/app/api/pagar/route.ts')).length, 3, 'abriu conversa nova depois do aviso de parar')
}))

test('ler: a pasta e a que a vistoria comecou', () => comProjeto(p => {
  comApp(p)
  p.grava('site/pagar.js', 'stripe')
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  p.quero({ papel: PAPEL, ponto: PONTO })
  assert.equal(lerV(p, '--grupos', 'essenciais').codigo, 0)
  const antes = p.log().length, r = lerV(p, '--pasta', 'site')
  assert.equal(r.codigo, 1)
  assert.match(r.erro, /esta vistoria começou na pasta app\/codigo\. Pra ler site, comece outra/)
  assert.equal(p.log().length, antes, 'gastou lendo a pasta errada')
  assert.match(lerV(p, '--pasta', 'app/codigo').saida, /^grupo 2 lido/)
}))

test('ler: arquivo que mudou depois da queda se le de novo, e o parecer do codigo velho nao entra', () => comProjeto(p => {
  // dois arquivos, uma fatia cada: a do desconto cai, a outra fica guardada
  comApp(p, Object.fromEntries(Object.entries(APP).filter(([f]) => /pagar|desconto/.test(f))), 14)
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  p.quero({ papel: { achados: [acho('do codigo velho', 1)] }, ponto: { achados: [] }, 'papel@desconto.ts': 'COTA' })
  assert.match(lerV(p, '--grupos', 'tudo').erro, /cota do seu plano/)
  assert.ok(existsSync(join(p.raiz, `${DIZ}-vistoria/grupo-1-partes.json`)), 'canario: nada ficou guardado')
  const antes = p.log().length
  p.grava('app/codigo/src/app/api/pagar/route.ts', gordo('import Stripe from "stripe" // consertado', 14))
  p.quero({ papel: { achados: [acho('do codigo novo', 1)] }, ponto: { achados: [] } })
  assert.match(lerV(p).saida, /^grupo 1 lido/)
  assert.ok(p.log().slice(antes).some(l => l.entrada.includes('// consertado')), 'o codigo novo nao chegou nos leitores')
  assert.ok(!p.le(`${DIZ}-vistoria/grupo-1.md`).includes('do codigo velho'))
}))

test('pegar: vale a marca mais velha entre as vivas, e a de quem caiu nao segura ninguem', () => {
  const casa = mkdtempSync(join(tmpdir(), 'marca-')), g = { n: 1 }, minha = join(casa, `grupo-1.lendo-${process.pid}`)
  const outra = (pid, segundos) => { const f = join(casa, `grupo-1.lendo-${pid}`), d = new Date(Date.now() + segundos * 1000); writeFileSync(f, ''); utimesSync(f, d, d); return f }
  try {
    // quem chegou antes esta vivo: ele fica, e a marca dele nao se mexe
    const dele = outra(process.ppid, -5)
    assert.equal(pegar(casa, g), false, 'os dois ficaram com o mesmo grupo')
    assert.deepEqual([existsSync(dele), existsSync(minha)], [true, false])
    // a marca do outro grupo nao conta
    assert.equal(pegar(casa, { n: 11 }), true)
    // os dois ao mesmo tempo: o mais novo e que sai, entao daqui eu fico, e ele, vendo a minha, desiste
    outra(process.ppid, 5)
    assert.equal(pegar(casa, g), true)
    rmSync(minha)
    // vivo ha mais de 40 minutos e numero de processo que o computador deu pra outro programa
    outra(process.ppid, -41 * 60)
    assert.equal(pegar(casa, g), true)
    rmSync(minha)
    rmSync(dele)
    outra(999999999, -5)
    assert.equal(pegar(casa, g), true, 'marca de processo morto segurou o grupo')
    // outra leitura acabou entre a escolha do grupo e a marca: ler de novo pagaria duas vezes
    rmSync(minha)
    writeFileSync(join(casa, 'grupo-1.json'), '{}')
    assert.deepEqual([pegar(casa, g), existsSync(minha)], [false, false])
  } finally { rmSync(casa, { recursive: true, force: true }) }
})

test('ler: uso extra pago para no meio, sem marcar o grupo nem deixar pasta', () => comProjeto(p => {
  comApp(p)
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  p.quero({ papel: 'EXTRA' })
  const r = lerV(p, '--grupos', 'tudo')
  assert.equal(r.codigo, 1)
  assert.match(r.erro, /entrou no uso extra, que é pago: parei na hora/)
  assert.ok(!existsSync(p.log()[0].cwd), 'a pasta neutra ficou')
  assert.deepEqual(readdirSync(join(p.raiz, `${DIZ}-vistoria`)).sort(), ['app.md', 'plano.json'], 'sobrou marca de leitura')
}))

test('ler: sem a opcao, sem o app.md ou com dado de pessoa nele, para antes de gastar', () => comProjeto(p => {
  comApp(p, APP, 1)
  assert.match(lerV(p).erro, /ainda não começou: passe --grupos/)
  assert.match(lerV(p, '--grupos', 'tudo').erro, /falta o _memoria\/conselho\/2026-12-30-agenda-vistoria\/app\.md/)
  p.grava(`${DIZ}-vistoria/app.md`, `Agenda.${LF}Dono: ${EMAIL}`)
  const r = lerV(p, '--grupos', 'tudo')
  assert.ok(r.erro.includes('linha 2: e-mail') && !r.erro.includes(EMAIL), r.erro)
  p.grava('_contexto/pessoas/maria-das-dores.md', '# Maria')
  p.grava(`${DIZ}-vistoria/app.md`, `Agenda da Maria${LF}das Dores.`)
  assert.match(lerV(p, '--grupos', 'tudo').erro, /nome de pessoa, partido em duas linhas/)
  for (const ruim of [['--grupos', 'metade'], ['--grupos']]) assert.equal(lerV(p, ...ruim).codigo, 2)
  assert.equal(p.roda('vistoria.mjs', 'apagar').codigo, 2)
  assert.equal(p.log().length, 0)
}))

test('ler: dois ao mesmo tempo pegam grupos diferentes, e a marca esquecida por uma queda vence', () => comProjeto(p => {
  comApp(p)
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  p.quero({ papel: PAPEL, ponto: PONTO })
  // o processo do teste faz o papel da outra leitura: esta vivo
  const marca = n => `${DIZ}-vistoria/grupo-${n}.lendo-${process.pid}`
  p.grava(marca(1), '')
  assert.match(lerV(p, '--grupos', 'essenciais').saida, /^grupo 2 lido/)
  const velha = new Date(Date.now() - 41 * 60_000)
  utimesSync(join(p.raiz, marca(1)), velha, velha)
  assert.match(lerV(p).saida, /^grupo 1 lido/)
  for (const n of [1, 2]) decide(p, n)
  // quem lia morreu (fecharam o VS Code no meio): a marca nova dele nao segura ninguem, e sai do disco no fim
  p.grava(`${DIZ}-vistoria/grupo-3.lendo-999999999`, '')
  p.grava(`${DIZ}-vistoria/grupo-3-partes.json`, '{"prontas":{"a')
  const nova = new Date(Date.now() + 60_000)
  p.grava(marca(3), '')
  utimesSync(join(p.raiz, marca(3)), nova, nova)
  assert.match(lerV(p).saida, /^grupo 3 lido/)
  assert.deepEqual(readdirSync(join(p.raiz, `${DIZ}-vistoria`)).filter(f => f.startsWith('grupo-3.lendo')), [`grupo-3.lendo-${process.pid}`], 'sobrou a marca de quem morreu, ou saiu a de outra leitura')
  decide(p, 3)
  p.grava(marca(4), '')
  const r = lerV(p)
  assert.equal(r.codigo, 1)
  assert.match(r.erro, /já estão sendo lidos agora/)
  assert.ok(existsSync(join(p.raiz, marca(4))), 'apagou a marca de outra leitura')
}))

// ---------- a vistoria: fechar ----------
test('fechar: achado grave sem destino nao deixa fechar, e o destino vale pelo que diz', () => comProjeto(p => {
  const destino = (...l) => p.grava(`${DIZ}-vistoria/destino-1.md`, l.join(LF))
  comApp(p)
  p.grava('app/codigo/src/(painel)/s/[slug]/aviso.ts', 'export const aviso = 1')
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  p.quero({ papel: PAPEL, ponto: PONTO })
  assert.match(`${fecha(p).codigo} ${fecha(p).erro}`, /^1 não achei a vistoria 2026-12-30-agenda/)
  // comecou e nao leu nada (sem login, ou cota que caiu): nao ha achado pra perder, e a /app-publicar pode seguir pelo outro caminho
  p.quero({ login: { authMethod: 'console', apiProvider: 'firstParty' } })
  assert.equal(lerV(p, '--grupos', 'essenciais').codigo, 1)
  assert.match(`${fecha(p).codigo} ${fecha(p).saida}`, /^0 Vistoria: nenhum grupo lido/)
  p.quero({ papel: PAPEL, ponto: PONTO })
  lerV(p, '--grupos', 'essenciais')
  assert.match(fecha(p).erro, /sem destino que valha\. grupo 1: 1, 2, 3, 4, 5 \(sem linha\)\./)
  // cada recusa diz o motivo: quem ve so "sem destino", com a linha escrita, escreve a mesma linha de novo
  anota(p, 'DEF-001')
  destino('# grupo 1', '1: DEF-001', '2: errado, não procede', '3: a conferir', '4: resolvido', '1 a 5: DEF-001', '44: DEF-002')
  const r = fecha(p)
  assert.equal(r.codigo, 1)
  assert.match(r.erro, /grupo 1: 2 \(errado sem arquivo do projeto e linha\), 3 \(a conferir sem dizer o que falta saber\), 4 \(não entendi o destino\), 5 \(sem linha\)\..*destino-<n>\.md, com cada número, sem faixa/)
  // parece prova e nao e: versao de programa, arquivo que nao existe, arquivo de outro projeto e o proprio molde copiado
  const vizinho = mkdtempSync(join(tmpdir(), 'vizinho-')), atalho = join(p.raiz, 'atalho')
  writeFileSync(join(vizinho, 'prova.ts'), 'x')
  symlinkSync(vizinho, atalho, 'junction')
  try {
    for (const [ruim, porque] of [['errado, o node.js 20 já cuida disso', 'errado sem arquivo'], ['errado, já tratado, src/nao-existe.ts:12', 'errado sem arquivo'], [`errado, já tratado, ../${basename(vizinho)}/prova.ts:1`, 'errado sem arquivo'], ['errado, já tratado, atalho/prova.ts:1', 'errado sem arquivo'], ['a conferir, <o que falta saber>', 'a conferir sem dizer']]) {
      destino('1, 3, 4, 5: DEF-001', `2: ${ruim}`)
      assert.ok(fecha(p).erro.includes(`grupo 1: 2 (${porque}`), ruim)
    }
  } finally { rmSync(atalho); rmSync(vizinho, { recursive: true }) }
  // com crase, como a folha mostra, com negrito, com pasta do Next.js, com um menor que a conversa subiu e outro que ela so comentou
  destino('- `1, 2: def-001`', '**3:** errado, o aviso já é conferido em src/(painel)/s/[slug]/aviso.ts linha 1', '4 e 5: a conferir, é o painel do Stripe que diz', '7: DEF-002', '8: menor, fica só no relatório')
  assert.match(fecha(p).erro, /grupo 1: 7 \(DEF-002 não está no app\/defeitos\.md com "achado na vistoria"\)/, 'defeito que ninguem anotou fechou')
  // a ata nao serve quando existe o app/, e o DEF-002 antigo, da /app-testar, tambem nao
  p.grava(`${DIZ}.md`, 'DEF-002, achado na vistoria')
  p.grava('app/defeitos.md', ['Os DEF-001 a DEF-020 vieram do teste.', '### DEF-001: preço da tela', '- Prova: achado na vistoria', '', '### DEF-002: botão torto', '- Prova: print', '', '### DEF-020: outro', '- Prova: achado na vistoria', '## A conferir', '- a cor do DEF-002, achado na vistoria'].join(LF))
  assert.match(fecha(p).erro, /grupo 1: 7 \(DEF-002 não está/)
  anota(p, 'DEF-1', 'DEF-002')
  p.grava('app/codigo/src/lib/formato.ts', gordo(`export const hora = "${CHAVE}"`))
  const ok = fecha(p)
  assert.equal(ok.codigo, 0, ok.erro)
  assert.match(ok.saida, /^Vistoria: 1 de 8 grupos, 8 achados, 5 de gravidade 1 e 2: 2 defeitos confirmados, 2 a conferir, 1 errados$/m)
  assert.match(ok.saida, /^Tokens: 240, só da leitura$/m)
  // o grave que ficou a conferir sai pelo nome, pra ir na resposta e na checagem de publicar
  assert.ok(ok.saida.includes(['Ficaram a conferir:', '- grupo 1, achado 4: `src/app/api/pagar/route.ts:4-6`: aviso repetido (é o painel do Stripe que diz)', '- grupo 1, achado 5: `src/app/api/pagar/route.ts:9`: sem nota (é o painel do Stripe que diz)'].join(LF)), ok.saida)
  assert.match(ok.saida, /^Dos 3 menores, 1 subiram pra conferência; o resto ninguém conferiu$/m)
  assert.match(ok.saida, /^Grupos que ninguém leu: 2 \(dinheiro\), .*8 \(resto do servidor\)$/m)
  assert.match(ok.saida, /^Fora da divisão, ninguém leu: src\/components\/Botao\.tsx$/m)
  assert.match(ok.saida, /^Chave ainda escrita no código: src\/lib\/formato\.ts linha 1 \(chave do Stripe\)$/m)
  assert.ok(!/Sumiu|Código novo/.test(ok.saida) && !ok.saida.includes(CHAVE), ok.saida)
  // leitura no meio: o relatorio dela chegaria depois do fecho, sem dono. De processo que morreu, a marca nao segura
  p.grava(`${DIZ}-vistoria/grupo-2.lendo-${process.pid}`, '')
  assert.match(fecha(p).erro, /grupo 2 ainda está sendo lido/)
  rmSync(join(p.raiz, `${DIZ}-vistoria/grupo-2.lendo-${process.pid}`))
  p.grava(`${DIZ}-vistoria/grupo-2.lendo-999999999`, '')
  assert.equal(fecha(p).codigo, 0)
  assert.equal(p.roda('vistoria.mjs', 'fechar').codigo, 2)
}))

test('fechar: o destino vale com espaco no caminho, com aspas e com a linha entre parenteses', () => comProjeto(p => {
  p.grava('meu codigo/api/pagar.js', 'stripe')
  p.grava('meu codigo/Meu Painel/aviso.ts', 'export const aviso = 1')
  p.grava('meu codigo/Loja/aviso.ts', 'export const aviso = 1')
  p.grava(`${DIZ}-vistoria/app.md`, 'Loja.')
  p.quero({ papel: { achados: [acho('cobra duas vezes', 1, '7', 'api/pagar.js')] }, ponto: { achados: [] } })
  assert.equal(lerV(p, '--grupos', 'tudo', '--pasta', 'meu codigo').codigo, 0)
  const com = d => { p.grava(`${DIZ}-vistoria/destino-1.md`, `1, 2, 3: ${d}`); return fecha(p) }
  for (const lugar of ['meu codigo/api/pagar.js:1', 'Meu Painel/aviso.ts:1', '"Meu Painel/aviso.ts:1"', '"Meu Painel/aviso.ts":1', 'Meu Painel/aviso.ts, na linha 1', 'api/pagar.js (linha 1)', 'tela de 15" e api/pagar.js:1']) {
    const r = com(`errado, isso já é conferido em ${lugar}`)
    assert.equal(r.codigo, 0, `${lugar}: ${r.erro}`)
  }
  assert.match(com('a conferir, "Enable RLS" ligado no painel?').saida, /cobra duas vezes \("Enable RLS" ligado no painel\?\)$/m)
  // pedaco de nome, pasta e hora continuam sem valer; entre aspas vale o nome inteiro, mesmo que um pedaco dele exista
  for (const ruim of ['errado, já conferido em "Outra Loja/aviso.ts":1', 'errado, já conferido em "Outra Loja/aviso.ts:1"', 'errado, já conferido, Painel/aviso.ts:1', 'errado, já conferido, minhaapi/pagar.js:1', 'errado, já conferido, meu codigo:1', 'errado, conferi às 12:30', 'a conferir, ""']) assert.equal(com(ruim).codigo, 1, ruim)
}))

test('a pasta do codigo que mudou de nome no meio segue com o --pasta novo', () => comProjeto(p => {
  p.grava('site/pagar.js', 'stripe')
  p.grava('outra/pagar.js', 'stripe')
  p.grava(`${DIZ}-vistoria/app.md`, 'Loja.')
  p.quero({ papel: { achados: [acho('cobra duas vezes', 1, '7', 'pagar.js')] }, ponto: { achados: [] } })
  assert.equal(lerV(p, '--grupos', 'tudo', '--pasta', 'site').codigo, 0)
  p.grava(`${DIZ}-vistoria/destino-1.md`, '1, 2, 3: errado, já conferido, pagar.js:1')
  // com a pasta no lugar, outra e outra vistoria
  assert.match(fecha(p, '--pasta', 'outra').erro, /esta vistoria começou na pasta site\. Pra ler outra, comece outra/)
  renameSync(join(p.raiz, 'site'), join(p.raiz, 'loja'))
  assert.match(fecha(p).erro, /não achei a pasta site\. .*passe --pasta <pasta>/)
  assert.match(fecha(p, '--pasta', 'loja').saida, /^Vistoria: 1 de 1 grupos/)
  // dali em diante vale a nova, sem repetir
  assert.equal(fecha(p).codigo, 0)
  assert.match(lerV(p).saida, /^todos os 1 grupos escolhidos já foram lidos/)
}))

test('fechar: achado grave de leitura que parou no meio nao some, e o resto do grupo continua na fila', () => comProjeto(p => {
  // dois arquivos, uma fatia cada: na do desconto so o ultimo leitor cai, depois de a outra ter chegado ao fim
  comApp(p, Object.fromEntries(Object.entries(APP).filter(([f]) => /pagar|desconto/.test(f))), 14)
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  p.quero({ papel: { achados: [acho('cobra duas vezes', 1)] }, 'papel@desconto.ts': { achados: [acho('desconto dobrado', 1, '7', 'src/lib/desconto.ts')] }, ponto: { achados: [] }, 'ponto@desconto.ts': 'COTA', espera: { 'ponto@desconto.ts': 'ponto@route.ts' } })
  assert.match(lerV(p, '--grupos', 'tudo').erro, /cota do seu plano/)
  const caiu = fecha(p), relatorio = p.le(`${DIZ}-vistoria/grupo-1.md`)
  assert.equal(caiu.codigo, 1, 'fechou com achado grave que ninguem viu')
  assert.ok(caiu.erro.includes('grupo 1: 1, 2, 3, 4, 5, 6 (sem linha)') && caiu.erro.includes('Leia o _memoria/conselho/2026-12-30-agenda-vistoria/grupo-<n>.md'), caiu.erro)
  // o achado da parte que nao chegou ao fim tambem aparece, e o arquivo dela nao conta como lido
  assert.ok(relatorio.includes('cobra duas vezes') && relatorio.includes('desconto dobrado') && /^Arquivos: src\/app\/api\/pagar\/route\.ts$/m.test(relatorio), relatorio)
  decide(p, 1, '1, 2, 3, 4, 5, 6: DEF-001')
  const ok = fecha(p).saida
  // a chamada que caiu nao gastou: 7 respostas de 60 tokens
  assert.ok(ok.startsWith('Vistoria: 1 de 2 grupos, 6 achados, 6 de gravidade 1 e 2: 1 defeitos confirmados') && ok.includes('Tokens: 420,') && ok.includes('Grupos que ninguém leu: 2 (o app inteiro, o que faltou)'), ok)
  // outro dia, o ler le so o que faltou
  const antes = p.log().length
  p.quero({ papel: PAPEL, ponto: PONTO })
  assert.match(lerV(p).saida, /^grupo 2 lido/)
  assert.deepEqual([...new Set(p.log().slice(antes).flatMap(lidosEm))], ['src/lib/desconto.ts'])
}))

test('fechar: parecer do codigo que ja mudou nao entra no relatorio nem conta como lido', () => comProjeto(p => {
  comApp(p, Object.fromEntries(Object.entries(APP).filter(([f]) => /pagar|desconto/.test(f))), 14)
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  // a parte do pagar chega ao fim, a outra cai
  p.quero({ papel: { achados: [acho('do codigo velho', 1)] }, ponto: { achados: [] }, 'papel@desconto.ts': 'COTA', espera: { 'papel@desconto.ts': 'ponto@route.ts' } })
  assert.equal(lerV(p, '--grupos', 'tudo').codigo, 1)
  // consertaram o pagar, e a leitura nova dele tambem para no meio
  p.grava('app/codigo/src/app/api/pagar/route.ts', gordo('import Stripe from "stripe" // consertado', 14))
  p.quero({ papel: { achados: [acho('do codigo novo', 1)] }, ponto: 'COTA', 'papel@desconto.ts': 'COTA', espera: { 'papel@desconto.ts': 'ponto@route.ts' } })
  assert.equal(lerV(p).codigo, 1)
  assert.match(fecha(p).erro, /grupo 1: 1, 2, 3 \(sem linha\)/)
  const relatorio = p.le(`${DIZ}-vistoria/grupo-1.md`)
  assert.ok(relatorio.includes('do codigo novo') && !relatorio.includes('do codigo velho') && /^Arquivos: nenhum lido até o fim$/m.test(relatorio), relatorio)
  assert.deepEqual(JSON.parse(p.le(`${DIZ}-vistoria/plano.json`)).grupos[1].arquivos.sort(), ['src/app/api/pagar/route.ts', 'src/lib/desconto.ts'])
}))

test('fechar: nem a primeira parte chegou ao fim, e o achado aparece do mesmo jeito', () => comProjeto(p => {
  p.grava('app/codigo/api/pagar.js', 'stripe')
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  p.quero({ papel: PAPEL, ponto: 'COTA' })
  assert.equal(lerV(p, '--grupos', 'tudo').codigo, 1)
  assert.match(fecha(p).erro, /grupo 1: 1, 2, 3 \(sem linha\)/)
  assert.match(p.le(`${DIZ}-vistoria/grupo-1.md`), /^Arquivos: nenhum lido até o fim$/m)
  decide(p, 1, '1, 2, 3: DEF-001')
  assert.match(fecha(p).saida, /^Grupos que ninguém leu: 2 \(o app inteiro, o que faltou\)$/m)
}))

test('fechar: sem as skills de app, o defeito vale na ata', () => comProjeto(p => {
  comApp(p, Object.fromEntries(Object.entries(APP).map(([f, texto]) => [f.replace('app/codigo', 'site'), texto])), 1)
  p.grava(`${DIZ}-vistoria/app.md`, 'Agenda.')
  p.quero({ papel: PAPEL, ponto: PONTO })
  const lido = lerV(p, '--grupos', 'tudo', '--pasta', 'site'), { graves } = JSON.parse(p.le(`${DIZ}-vistoria/grupo-1.json`))
  assert.equal(lido.codigo, 0, lido.erro)
  p.grava(`${DIZ}-vistoria/destino-1.md`, `${Array.from({ length: graves }, (_, i) => i + 1).join(', ')}: DEF-001`)
  for (const ata of ['DEF-0012: outro', 'Ainda falta anotar o DEF-001.']) {
    p.grava(`${DIZ}.md`, ata)
    assert.match(fecha(p).erro, /DEF-001 não está no _memoria\/conselho\/2026-12-30-agenda\.md no começo de uma linha\)/, ata)
  }
  p.grava(`${DIZ}.md`, '| 1 | DEF-001 | preço da tela |')
  assert.equal(fecha(p).codigo, 0)
}))
