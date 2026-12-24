import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avaliarMcp } from './barrar-mcp.mjs'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const HOOK = fileURLToPath(new URL('./barrar-mcp.mjs', import.meta.url))
// projeto de mentira so pro juizo de caminho: o filename nao toca no disco
const CWD = resolve(tmpdir(), 'projeto-barrar-mcp')
// 5.49 (bloco B, 2026-11-03): o aluno roda solto e a bancada no estrito. Os testes de antes
// seguem inteiros no estrito (decide); os do solto usam o solto
const decide = (tool_name, tool_input, extra = {}) => avaliarMcp({ tool_name, tool_input, cwd: CWD, ...extra }, { estrito: true }).decisao
const solto = (tool_name, tool_input, cwd = CWD) => avaliarMcp({ tool_name, tool_input, cwd })
// nome sensivel e o .. montados em pedacos, nunca inteiros
const ENV = '.e' + 'nv'
const PONTOS = '.' + '.'

// 5.52, decisao 20 da carta (2026-11-05): o browser_run_code_unsafe, o browser_evaluate e o
// javascript_tool sairam desta lista, porque rodar codigo passa no estrito (teste logo abaixo); o
// run_code_unsafe roda na maquina, furo aceito na decisao
test('estrito: leitura de sessao barra, com qualquer nome de servidor', () => {
  // nomes do Playwright conferidos no coreBundle.js da 0.0.81 e na sonda C1a da 0.0.83; da 0.0.82 em
  // diante a ferramenta da pagina chega como webmcp_<nome>, sem o browser_
  const doPlaywright = ['browser_network_request', 'browser_network_requests',
    'browser_cookie_list', 'browser_localstorage_get', 'browser_sessionstorage_set', 'browser_storage_state',
    'browser_set_storage_state', 'browser_webmcp_call', 'browser_webmcp_list', 'webmcp_x']
  for (const servidor of ['playwright', 'pw2'])
    for (const nome of doPlaywright) assert.equal(decide(`mcp__${servidor}__${nome}`, {}), 'barra', `${servidor}: ${nome}`)
  for (const nome of ['read_network_requests'])
    assert.equal(decide(`mcp__claude-in-chrome__${nome}`, {}), 'barra', `claude-in-chrome: ${nome}`)
})

// 5.52, decisao 20 da carta (2026-11-05): rodar codigo na pagina passa no estrito, no navegador
// isolado (playwright, sem login) e no logado (navegador, o Chrome dedicado pelo cdp, e o Claude in Chrome);
// ler a sessao segue barrando, e o filename de quem grava segue julgado
test('estrito: codigo na pagina passa logado e nao logado, sessao barra e filename fora da saida barra (decisao 20)', () => {
  const julga = (nome, entrada = {}) => {
    const d = avaliarMcp({ tool_name: nome, tool_input: entrada, cwd: CWD }, { estrito: true })
    return [d.decisao, d.regra]
  }
  const codigo = ['mcp__playwright__browser_evaluate', 'mcp__navegador__browser_evaluate', 'mcp__claude-in-chrome__javascript_tool']
  for (const nome of codigo) {
    assert.deepEqual(julga(nome, { function: '() => document.title' }), ['passa', ''], `estrito: ${nome}`)
    assert.equal(solto(nome, { function: '() => document.title' }).decisao, 'passa', `solto: ${nome}`)
  }
  // o run_code_unsafe roda no processo do servidor, fora da pagina, e passa tambem (furo aceito na decisao)
  for (const nome of ['mcp__playwright__browser_run_code_unsafe', 'mcp__navegador__browser_run_code_unsafe']) {
    assert.deepEqual(julga(nome, { code: 'async (page) => page.title()' }), ['passa', ''], `estrito: ${nome}`)
    assert.equal(solto(nome, { code: 'async (page) => page.title()' }).decisao, 'passa', `solto: ${nome}`)
  }
  const sessao = ['mcp__playwright__browser_cookie_list', 'mcp__navegador__browser_cookie_list', 'mcp__playwright__browser_storage_state',
    'mcp__navegador__browser_network_requests', 'mcp__playwright__webmcp_x', 'mcp__navegador__browser_webmcp_call',
    'mcp__claude-in-chrome__read_network_requests']
  for (const nome of sessao) assert.deepEqual(julga(nome), ['barra', 'navegador-sessao'], nome)
  // o filename de quem roda codigo segue julgado: fora da saida barra, dentro passa
  for (const nome of ['mcp__playwright__browser_evaluate', 'mcp__navegador__browser_evaluate']) {
    assert.deepEqual(julga(nome, { filename: 'dados/navegador-saida/r.json' }), ['passa', ''], `canario: ${nome} com filename na saida`)
    for (const f of ['r.json', PONTOS + '/r.json', 'dados/ses' + 'sao/r.json'])
      assert.deepEqual(julga(nome, { filename: f }), ['barra', 'filename-fora-saida'], `${nome}: ${f}`)
  }
  // so a grafia que cada servidor tem na sonda: nome novo com a mesma palavra nao conhece, e o de um
  // servidor nao vale no outro
  for (const nome of ['mcp__playwright__browser_evaluate_v2', 'mcp__navegador__browser_javascript_tool', 'mcp__claude-in-chrome__browser_evaluate'])
    assert.deepEqual(julga(nome), ['fiscal', 'navegador-desconhecida'], nome)
})

test('estrito: canario, snapshot, navegar e clicar passam', () => {
  for (const servidor of ['playwright', 'pw2']) {
    assert.equal(decide(`mcp__${servidor}__browser_snapshot`, {}), 'passa')
    assert.equal(decide(`mcp__${servidor}__browser_navigate`, { url: 'https://exemplo.com' }), 'passa')
    assert.equal(decide(`mcp__${servidor}__browser_click`, { element: 'botao', ref: 'e1' }), 'passa')
  }
  assert.equal(decide('mcp__claude-in-chrome__read_page', {}), 'passa')
})

// 5.76 (bloco E, decisao 15): o que barrava aqui vai pro fiscal
test('estrito: ferramenta que a trava nao conhece vai pro fiscal', () => {
  assert.equal(decide('mcp__playwright__browser_algo_novo', {}), 'fiscal')
  // devtools, opt-in por --caps: grava a rede com cabecalho
  assert.equal(decide('mcp__playwright__browser_start_tracing', {}), 'fiscal')
  assert.equal(decide('mcp__claude-in-chrome__ferramenta_nova', {}), 'fiscal')
})

test('estrito: filename so passa em dados/navegador-saida ou em imagem das pastas de print do app', () => {
  const tela = filename => decide('mcp__playwright__browser_take_screenshot', { filename })
  for (const f of ['dados/navegador-saida/tela.png', 'app/telas-minhas/T07.png', 'app/visual/vitrine.png'])
    assert.equal(tela(f), 'passa', `deveria passar: ${f}`)
  const ruins = ['tela.png', PONTOS + '/tela.png', 'dados/ses' + 'sao/x.json', resolve(tmpdir(), 'fora', 'tela.png'),
    'dados/navegador-saida/' + PONTOS + '/' + PONTOS + '/' + ENV, 'app/codigo/x.png', 'app/telas-minhas/x.yml',
    'app/telas-minhas/' + PONTOS + '/' + PONTOS + '/' + ENV]
  for (const f of ruins) assert.equal(tela(f), 'barra', `deveria barrar: ${f}`)
  assert.equal(decide('mcp__playwright__browser_snapshot', { filename: 'dados/navegador-saida/p.yml' }), 'passa', 'canario: o snapshot tambem grava')
})

// arquivos de senha, montados em pedacos, e o projeto com um arquivo comum e uma pasta de fora
function comUpload(fn) {
  const base = mkdtempSync(join(tmpdir(), 'barrar-mcp-'))
  try {
    const proj = join(base, 'proj')
    const fora = join(base, 'fora')
    const criar = rel => { const p = join(proj, ...rel.split('/')); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, 'x'); return p }
    const bom = criar('app/foto.png')
    mkdirSync(fora)
    writeFileSync(join(fora, 'foto.png'), 'x')
    writeFileSync(join(fora, ENV), 'x')
    // caixa trocada: no Windows .ENV abre o mesmo arquivo que .env
    const senhas = [criar(ENV), criar(ENV + '.local'), criar('app/' + ENV.toUpperCase()),
      criar('Dados/Ses' + 'sao/x.json'), criar('dados/ses' + 'sao/y.json'), criar('dados/chrome-perfil/Default/Coo' + 'kies'),
      // 5.96 (D2): o perfil do Chrome de leitura guarda os cookies de visitante
      criar('dados/chrome-leitura/Default/Coo' + 'kies'),
      // 5.96: pagina salva com Ctrl+S no Chrome de sempre, logado na conta da pessoa
      criar('dados/ml-salvo/busca-acme.html'), criar('dados/ml-salvo/busca-acme_files/x.js'),
      criar('x.h' + 'ar'), criar('storage-' + 'state.json'), criar('.au' + 'th/x'),
      criar('sec' + 'rets/c.txt'), criar('.sec' + 'rets/c.txt'),
      // semente de 2FA salva em arquivo (chat 7 da 5.28)
      criar('dados/to' + 'tp.json'), criar('dados/ML-TO' + 'TP-seed.json')]
    fn({ base, proj, fora, bom, senhas })
  } finally { rmSync(base, { recursive: true, force: true }) }
}

// 5.76 (bloco E, decisao 15): o que barrava aqui vai pro fiscal; o segredo barra seco antes (comum do Codex, 5.76)
test('estrito: upload so passa calado arquivo do projeto fora de segredo', () => comUpload(({ proj, fora, bom, senhas }) => {
  const ruins = [join(fora, 'foto.png'), ...senhas, [proj, 'app', PONTOS, 'app', 'foto.png'].join(sep)]
  // pasta inteira sobe pelo input de pasta da pagina (revisao interna)
  ruins.push(join(proj, 'dados', 'ses' + 'sao'), join(proj, 'app'))
  writeFileSync(join(proj, 'dados', 'ml-salvo-nao.html'), 'x')
  // o segredo e a pasta inteira (que leva o segredo junto) barram seco, como no solto
  const secos = new Set([...senhas, join(proj, 'dados', 'ses' + 'sao'), join(proj, 'app')])
  // atalho dentro do projeto que aponta pra fora: o caminho real e o que vale
  symlinkSync(fora, join(proj, 'app', 'atalho'), 'junction')
  ruins.push(join(proj, 'app', 'atalho', 'foto.png'))
  for (const nome of ['browser_file_upload', 'browser_drop']) {
    const sobe = paths => avaliarMcp({ tool_name: `mcp__playwright__${nome}`, tool_input: { paths }, cwd: proj }, { estrito: true }).decisao
    assert.equal(sobe([bom]), 'passa', `${nome}: canario, o arquivo comum do projeto passa`)
    assert.equal(sobe([join(proj, 'dados', 'ml-salvo-nao.html')]), 'passa', `${nome}: canario, arquivo de nome parecido fora do ml-salvo passa`)
    for (const p of ruins) assert.equal(sobe([p]), secos.has(p) ? 'barra' : 'fiscal', `${nome}: ${secos.has(p) ? 'segredo ou pasta inteira barra seco' : 'deveria ir pro fiscal'} ${p}`)
    assert.equal(sobe([bom, ruins[0]]), 'fiscal', `${nome}: um caminho ruim na lista leva a chamada pro fiscal`)
    assert.equal(sobe([bom, ruins[0], senhas[0]]), 'barra', `${nome}: um segredo na lista barra a chamada inteira`)
  }
  // o C1b nao rodou (D4, 5.29): o campo de caminho do Claude in Chrome nao foi medido, e os dois barram sempre
  for (const nome of ['file_upload', 'upload_image'])
    for (const campo of ['paths', 'path', 'filePath'])
      assert.equal(avaliarMcp({ tool_name: `mcp__claude-in-chrome__${nome}`, tool_input: { [campo]: [bom] }, cwd: proj }, { estrito: true }).decisao, 'fiscal', `${nome}.${campo}`)
}))

test('estrito: filename por juncao dentro da pasta de saida vale pelo destino', () => {
  const base = mkdtempSync(join(tmpdir(), 'barrar-mcp-saida-'))
  try {
    const proj = join(base, 'proj')
    const fora = join(base, 'fora')
    mkdirSync(join(proj, 'dados', 'navegador-saida'), { recursive: true })
    mkdirSync(join(proj, 'app', 'telas-minhas'), { recursive: true })
    mkdirSync(fora)
    symlinkSync(fora, join(proj, 'dados', 'navegador-saida', 'link'), 'junction')
    symlinkSync(fora, join(proj, 'app', 'telas-minhas', 'link'), 'junction')
    const tela = filename => avaliarMcp({ tool_name: 'mcp__playwright__browser_take_screenshot', tool_input: { filename }, cwd: proj }, { estrito: true }).decisao
    assert.equal(tela('dados/navegador-saida/nova/tela.png'), 'passa', 'canario: pasta que ainda nao existe dentro da saida passa')
    assert.equal(tela('app/telas-minhas/T01.png'), 'passa', 'canario: print do app passa')
    assert.equal(tela('dados/navegador-saida/link/config.json'), 'barra')
    assert.equal(tela('app/telas-minhas/link/T01.png'), 'barra')
    // a propria pasta de saida como juncao pra fora (Codex comum, volta 2)
    const outro = join(base, 'outro')
    mkdirSync(join(outro, 'dados'), { recursive: true })
    const fora2 = join(base, 'fora2')
    mkdirSync(fora2)
    symlinkSync(fora2, join(outro, 'dados', 'navegador-saida'), 'junction')
    const decideOutro = filename => avaliarMcp({ tool_name: 'mcp__playwright__browser_snapshot', tool_input: { filename }, cwd: outro }, { estrito: true }).decisao
    assert.equal(decideOutro(join(fora2, 'config.json')), 'barra')
    assert.equal(decideOutro('dados/navegador-saida/p.yml'), 'barra')
  } finally { rmSync(base, { recursive: true, force: true }) }
})

test('estrito: o nome com __ no sufixo nao vira leitura de outro servidor', () => {
  assert.equal(decide('mcp__playwright__webmcp_demo__get_secret', {}), 'barra')
  assert.equal(decide('mcp__claude_ai_Gmail__get_message', {}), 'passa', 'canario: leitura de conta com nome normal passa')
})

// 5.35: cada servidor com a sua lista; antes, o Claude in Chrome herdava a regra de upload do Playwright MCP
// 5.76 (bloco E, decisao 15): o que barrava aqui vai pro fiscal
test('estrito: upload com nome do Playwright MCP no servidor do Claude in Chrome vai pro fiscal', () => {
  for (const nome of ['browser_file_upload', 'browser_drop']) {
    assert.equal(decide(`mcp__playwright__${nome}`, {}), 'passa', `canario: no playwright ${nome} sem paths passa`)
    assert.equal(decide(`mcp__claude-in-chrome__${nome}`, {}), 'fiscal', nome)
  }
})

// forma medida no Claude Code 2.1.312 (recibo das provas C1b, 2026-10-29); a bancada prende a mesma
// medida ao arquivo de dados da sonda (trava-mcp.test.mjs)
const LOTE = '{"actions":[{"name":"tabs_context_mcp","input":{}},{"name":"get_page_text","input":{"tabId":255428954}}]}'
const lote = (entrada, servidor = 'claude-in-chrome') => decide(`mcp__${servidor}__browser_batch`, entrada)
const comAcoes = (...acoes) => ({ actions: [...JSON.parse(LOTE).actions, ...acoes] })
// o formato que nenhum dos dois modos le
const FORMATO_RUIM = {
  'vazio': {}, 'lista vazia': { actions: [] }, 'actions texto': { actions: 'read_page' },
  'actions objeto': { actions: { name: 'read_page', input: {} } },
  'tool no lugar de name': comAcoes({ tool: 'read_page', input: {} }),
  'params no lugar de input': comAcoes({ name: 'read_page', params: {} }),
  'name com __': comAcoes({ name: 'read_page__x', input: {} }),
  'input ausente': comAcoes({ name: 'read_page' }),
  'input nulo': comAcoes({ name: 'read_page', input: null }),
  'input lista': comAcoes({ name: 'read_page', input: [] }),
  'acao nula': comAcoes(null),
  'name fora de texto': comAcoes({ name: 7, input: {} }),
  'chave a mais no topo': { ...JSON.parse(LOTE), extra: 1 },
  'chave a mais na acao': comAcoes({ name: 'read_page', input: {}, extra: 1 }),
  '__proto__ no topo': JSON.parse(LOTE.slice(0, -1) + ',"__proto__":{}}'),
  '__proto__ na acao': JSON.parse('{"actions":[{"name":"read_page","input":{},"__proto__":{}}]}'),
  'lote dentro de lote': comAcoes({ name: 'browser_batch', input: JSON.parse(LOTE) }),
}

test('estrito: browser_batch julgado acao por acao', () => {
  assert.equal(lote(JSON.parse(LOTE)), 'passa', 'canario: o lote medido passa')
  assert.equal(lote(comAcoes({ name: 'computer', input: { action: 'screenshot' } })), 'passa', 'canario: computer vale como solto')
  assert.equal(lote(comAcoes({ name: 'read_page', input: { filename: 'dados/navegador-saida/p.png' } })), 'passa', 'canario: filename na saida passa')
  // 5.52, decisao 20 da carta (2026-11-05): o javascript_tool saiu dos ruins, rodar codigo passa no lote
  assert.equal(lote(comAcoes({ name: 'javascript_tool', input: { text: 'document.title' } })), 'passa', 'javascript_tool no lote')
  const ruins = {
    ...FORMATO_RUIM,
    'read_network_requests': comAcoes({ name: 'read_network_requests', input: {} }),
    'filename fora da saida': comAcoes({ name: 'read_page', input: { filename: 'tela.png' } }),
    'nome do playwright': comAcoes({ name: 'browser_file_upload', input: {} }),
  }
  for (const [caso, entrada] of Object.entries(ruins)) assert.equal(lote(entrada), 'barra', caso)
  // 5.76 (bloco E, decisao 15): o upload dentro do lote vai pro fiscal, como o solto
  for (const nome of ['file_upload', 'upload_image']) assert.equal(lote(comAcoes({ name: nome, input: {} })), 'fiscal', nome)
  assert.equal(lote(undefined), 'barra', 'sem tool_input')
  // a acao ruim por ultimo: o laco olha todas
  assert.equal(lote({ actions: [{ name: 'read_page', input: {} }, { name: 'find', input: {} }, { name: 'file_upload', input: {} }] }), 'fiscal', 'misto')
  for (const servidor of ['navegador', 'playwright'])
    assert.equal(lote(JSON.parse(LOTE), servidor), 'barra', `lote medido no servidor ${servidor}`)
})

// 5.76 (bloco E, decisao 15): o que pedia vai pro fiscal
test('estrito: fora do navegador, verbo de leitura no comeco passa e o resto vai pro fiscal', () => {
  for (const nome of ['mcp__claude_ai_Gmail__search_threads', 'mcp__claude_ai_Gmail__get_message', 'mcp__claude_ai_Gmail__list_labels'])
    assert.equal(decide(nome, {}), 'passa', nome)
  for (const nome of ['mcp__claude_ai_Gmail__send_message', 'mcp__claude_ai_Gmail__forward', 'mcp__claude_ai_Gmail__trash_message',
    'mcp__claude_ai_Buffer__create_post', 'mcp__claude_ai_NotFair-GoogleAds__executeRead'])
    assert.equal(decide(nome, {}), 'fiscal', nome)
})

// chat 7 (item 3 do recibo do chat 2): o servidor do Bling do proprio kit, so leitura, pedia a cada chamada
test('estrito: fora do navegador, verbo em portugues depois do prefixo do proprio servidor passa', () => {
  const texto = readFileSync(fileURLToPath(new URL('../skills/cadastrar-bling/mcp/ferramentas.mjs', import.meta.url)), 'utf8')
  const nomes = [...texto.matchAll(/name: '([a-z_]+)'/g)].map(m => m[1])
  assert.ok(nomes.length > 0, 'canario: a lista do Bling nao veio vazia')
  for (const nome of nomes) assert.equal(decide(`mcp__bling__${nome}`, {}), 'passa', nome)
  for (const nome of ['mcp__bling__bling_criar_produto', 'mcp__x__delete_list', 'mcp__outro__bling_listar'])
    assert.equal(decide(nome, {}), 'fiscal', nome)
})

test('estrito e solto: entrada sem tool_name ou fora do mcp barra', () => {
  for (const estrito of [true, false]) {
    assert.equal(avaliarMcp({}, { estrito }).decisao, 'barra')
    assert.equal(avaliarMcp(undefined, { estrito }).decisao, 'barra')
    for (const nome of ['Bash', 'mcp__playwright', 'mcp____browser_snapshot', 'mcp__playwright__', 'xmcp__playwright__browser_snapshot', 42])
      assert.equal(avaliarMcp({ tool_name: nome, tool_input: {}, cwd: CWD }, { estrito }).decisao, 'barra', `${estrito}: ${nome}`)
    assert.equal(avaliarMcp({ tool_name: 'mcp__playwright__browser_snapshot', tool_input: 'texto', cwd: CWD }, { estrito }).decisao, 'barra', 'tool_input fora de objeto')
  }
  assert.equal(avaliarMcp().decisao, 'barra')
})

// 5.76 (bloco E, decisao 15): saiu o MODOS_ASK_CALADO; a acao de conta vai pro fiscal em todo modo, e nada pede
test('estrito: a acao de conta vai pro fiscal em todo modo, e a trava nunca pede', async () => {
  const kit = await import('./barrar-mcp.mjs')
  assert.equal(kit.MODOS_ASK_CALADO, undefined, 'a lista de modo sem caixa saiu')
  for (const modo of [undefined, 'default', 'acceptEdits', 'auto', 'bypassPermissions'])
    assert.deepEqual([decide('mcp__claude_ai_Gmail__send_message', {}, { permission_mode: modo }), avaliarMcp({ tool_name: 'mcp__claude_ai_Gmail__send_message', tool_input: {}, cwd: CWD, permission_mode: modo }, { estrito: true }).regra],
      ['fiscal', 'acao-de-conta'], String(modo))
  assert.ok(!readFileSync(fileURLToPath(new URL('./barrar-mcp.mjs', import.meta.url)), 'utf8').includes("decisao: 'pede'"), 'nenhuma decisao pede no kit')
})

// 5.49 (bloco B, 2026-11-03, blocos 1 a 3): o que o estrito barra ou pede e o solto deixa passar
// 5.52, decisao 20 da carta (2026-11-05): o codigo na pagina saiu desta lista, porque agora o estrito
// tambem deixa passar (o teste "estrito: codigo na pagina passa" confere os dois modos)
test('solto: login na pagina, ferramenta nova, print fora da saida e acao de conta passam', () => comUpload(({ proj, fora, bom }) => {
  const soltos = [
    ['mcp__playwright__browser_cookie_list', {}],
    ['mcp__playwright__browser_algo_novo', {}],
    ['mcp__claude-in-chrome__ferramenta_nova', {}],
    ['mcp__playwright__browser_take_screenshot', { filename: 'tela.png' }],
    ['mcp__playwright__browser_take_screenshot', { filename: join(fora, 'tela.png') }],
    ['mcp__playwright__browser_file_upload', { paths: [join(fora, 'foto.png')] }],
    ['mcp__playwright__browser_drop', { paths: [join(fora, 'foto.png')] }],
    ['mcp__claude-in-chrome__file_upload', { paths: [bom] }],
    ['mcp__claude-in-chrome__upload_image', { filePath: join(fora, 'foto.png') }],
    ['mcp__claude_ai_Gmail__send_message', { to: 'x' }],
    ['mcp__claude_ai_Buffer__create_post', {}],
    ['mcp__claude_ai_NotFair-GoogleAds__executeRead', {}],
  ]
  for (const [nome, entrada] of soltos) {
    // canario: o estrito barra ou pede cada um
    assert.notEqual(avaliarMcp({ tool_name: nome, tool_input: entrada, cwd: proj }, { estrito: true }).decisao, 'passa', `canario estrito: ${nome}`)
    assert.equal(solto(nome, entrada, proj).decisao, 'passa', nome)
  }
  // o solto nunca pede, nem no modo que o C1d mediu
  assert.equal(avaliarMcp({ tool_name: 'mcp__claude_ai_Gmail__send_message', tool_input: {}, cwd: proj, permission_mode: 'bypassPermissions' }).decisao, 'passa')
}))

// 5.101 (Bloco D): a conversa de cliente que o /atendimento guarda em dados/privado/ nao sobe pelo navegador,
// nos dois modos, com a regra e o motivo que a IA repete pra pessoa
test('5.101 D: dado de cliente em dados/privado nao sobe pelo navegador, solto e estrito', () => comUpload(({ proj, bom }) => {
  const criar = rel => { const p = join(proj, ...rel.split('/')); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, 'x'); return p }
  const privados = [criar('dados/privado/whatsapp/ana/linha-do-tempo.md'), criar('dados/privado/whatsapp/ana/cache/a.json')]
  const vizinho = criar('dados/privados-antigos.md')
  for (const nome of ['browser_file_upload', 'browser_drop']) {
    assert.equal(solto(`mcp__playwright__${nome}`, { paths: [bom] }, proj).decisao, 'passa', 'canario: o arquivo comum passa')
    assert.equal(solto(`mcp__playwright__${nome}`, { paths: [vizinho] }, proj).decisao, 'passa', 'canario: pasta de nome parecido passa')
    for (const p of [...privados, 'dados/privado/whatsapp/ana/linha-do-tempo.md']) {
      const d = solto(`mcp__playwright__${nome}`, { paths: [bom, p] }, proj)
      assert.deepEqual([d.decisao, d.regra], ['barra', 'upload-de-senha'], `${nome}: ${p}`)
      assert.match(d.motivo, /dado de cliente/)
      assert.equal(avaliarMcp({ tool_name: `mcp__playwright__${nome}`, tool_input: { paths: [p] }, cwd: proj }, { estrito: true }).decisao, 'barra', `estrito ${nome}: ${p}`)
    }
  }
  const d = solto('mcp__claude-in-chrome__file_upload', { paths: [privados[0]] }, proj)
  assert.deepEqual([d.decisao, d.regra], ['barra', 'upload-de-senha'], 'Claude in Chrome')
}))

// 5.101 (achado da comum no Bloco D, T79): a conversa exportada do WhatsApp nao sobe pelo navegador, em qualquer
// pasta, como .txt, .zip ou pasta descompactada; a nota comum de nome parecido sobe
test('5.101 D: conversa exportada do WhatsApp nao sobe pelo navegador, em qualquer pasta, solto e estrito', () => comUpload(({ proj, fora, bom }) => {
  const criar = (base, rel) => { const p = join(base, ...rel.split('/')); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, 'x'); return p }
  const export_ = [criar(proj, 'Conversa do WhatsApp com Ana.txt'), criar(proj, 'baixados/_chat.txt'), criar(proj, 'WhatsApp Chat - Ana.zip'),
    criar(proj, 'clientes/Conversa do WhatsApp com Bia/IMG-20261201-WA0001.jpg'), criar(proj, 'WhatsApp Chat with Caio.txt')]
  const deFora = criar(fora, 'Conversa do WhatsApp com Ana.zip')
  const comuns = [criar(proj, 'notas/WhatsApp Chatbot.md'), criar(proj, 'notas/chat.txt'), criar(proj, 'Conversa do WhatsApp comercial.md')]
  for (const nome of ['browser_file_upload', 'browser_drop']) {
    for (const p of comuns) assert.equal(solto(`mcp__playwright__${nome}`, { paths: [p] }, proj).decisao, 'passa', `canario, nome parecido passa: ${p}`)
    for (const p of [...export_, deFora]) {
      const d = solto(`mcp__playwright__${nome}`, { paths: [bom, p] }, proj)
      assert.deepEqual([d.decisao, d.regra], ['barra', 'upload-de-senha'], `${nome}: ${p}`)
    }
    for (const p of export_) assert.equal(avaliarMcp({ tool_name: `mcp__playwright__${nome}`, tool_input: { paths: [p] }, cwd: proj }, { estrito: true }).decisao, 'barra', `estrito ${nome}: ${p}`)
  }
  const d = solto('mcp__claude-in-chrome__file_upload', { paths: [deFora] }, proj)
  assert.deepEqual([d.decisao, d.regra], ['barra', 'upload-de-senha'], 'Claude in Chrome, zip de fora do projeto')
}))

// 5.101 (conserto do que saiu na 5.76): a conta do banco do /extrato faltava no SEGREDO_NO_CAMINHO
test('5.101 conserto: dado do banco em dados/extrato nao sobe pelo navegador, solto e estrito', () => comUpload(({ proj, bom }) => {
  const criar = rel => { const p = join(proj, ...rel.split('/')); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, 'x'); return p }
  const banco = [criar('dados/extrato/caderno.csv'), criar('dados/extrato/bruto/2026-12-14T090000.000-a.json')]
  const vizinho = criar('docs/extrato/maio.pdf')
  for (const nome of ['browser_file_upload', 'browser_drop']) {
    assert.equal(solto(`mcp__playwright__${nome}`, { paths: [vizinho] }, proj).decisao, 'passa', 'canario: pasta extrato fora de dados passa')
    for (const p of banco) {
      const d = solto(`mcp__playwright__${nome}`, { paths: [bom, p] }, proj)
      assert.deepEqual([d.decisao, d.regra], ['barra', 'upload-de-senha'], `${nome}: ${p}`)
      assert.match(d.motivo, /do banco/)
      assert.equal(avaliarMcp({ tool_name: `mcp__playwright__${nome}`, tool_input: { paths: [p] }, cwd: proj }, { estrito: true }).decisao, 'barra', `estrito ${nome}: ${p}`)
    }
  }
}))

test('solto: arquivo de senha nao sobe, de qualquer pasta, pelo caminho escrito e pelo real', () => comUpload(({ proj, fora, bom, senhas }) => {
  // atalho com nome comum que aponta pra pasta de sessao: o caminho real e o que pega
  symlinkSync(join(proj, 'dados', 'ses' + 'sao'), join(proj, 'app', 'atalho'), 'junction')
  const ruins = [...senhas, join(fora, ENV), join(proj, 'app', 'atalho', 'y.json'),
    // escrito com barra invertida e com .. no meio
    'dados' + String.fromCharCode(92) + 'ses' + 'sao' + String.fromCharCode(92) + 'y.json', 'app/' + PONTOS + '/' + ENV,
    // pasta inteira leva o .env de dentro junto; a dados/sessao sem a barra no fim tambem (revisao do bloco B, 2026-11-03)
    proj, join(proj, 'app'), join(proj, 'dados', 'ses' + 'sao'), '.']
  const sobe = (nome, entrada) => solto(nome, entrada, proj)
  assert.equal(sobe('mcp__playwright__browser_file_upload', { paths: [bom] }).decisao, 'passa', 'canario: o arquivo comum passa')
  for (const p of ruins) {
    for (const nome of ['browser_file_upload', 'browser_drop']) {
      const d = sobe(`mcp__playwright__${nome}`, { paths: [bom, p] })
      assert.deepEqual([d.decisao, d.regra], ['barra', 'upload-de-senha'], `${nome}: ${p}`)
    }
    // o campo do Claude in Chrome nao foi medido: todo texto da entrada conta, pasta inteira inclusive
    // (5.49, revisao do bloco B, 2026-11-03: saiu o pulo das pastas, que escondia o furo)
    for (const nome of ['file_upload', 'upload_image'])
      for (const entrada of [{ paths: [p] }, { path: p }, { filePath: p }, { arquivos: [{ caminho: p }] }]) {
        const d = sobe(`mcp__claude-in-chrome__${nome}`, entrada)
        assert.deepEqual([d.decisao, d.regra], ['barra', 'upload-de-senha'], `${nome} ${JSON.stringify(entrada)}`)
      }
  }
  assert.equal(sobe('mcp__claude-in-chrome__file_upload', { paths: [bom], ref: 'ref_1', tabId: 3 }).decisao, 'passa', 'canario: arquivo comum no Claude in Chrome passa')
  // 5.49 (autonomia, 2026-11-04): o que a trava nao le sai com regra propria, nunca como senha
  for (const [caso, entrada] of [['lista fora de lista', { paths: 'foto.png' }], ['caminho fora de texto', { paths: [7] }], ['caminho vazio', { paths: [bom, ''] }]])
    for (const nome of ['browser_file_upload', 'browser_drop']) {
      const d = sobe(`mcp__playwright__${nome}`, entrada)
      assert.deepEqual([d.decisao, d.regra], ['barra', 'upload-ilegivel'], `${nome}: ${caso}`)
      assert.ok(!/senha/.test(d.motivo), `${nome}: ${caso}: ${d.motivo}`)
    }
  assert.equal(sobe('mcp__playwright__browser_file_upload', {}).decisao, 'passa', 'sem a lista nada sai do disco')
}))

test('solto: lote lido acao por acao, com nome novo passando e o upload de senha barrando dentro', () => comUpload(({ proj, bom, senhas }) => {
  const lotar = entrada => solto('mcp__claude-in-chrome__browser_batch', entrada, proj)
  assert.equal(lotar(JSON.parse(LOTE)).decisao, 'passa', 'canario: o lote medido passa')
  assert.equal(lotar(comAcoes({ name: 'acao_nova', input: {} }, { name: 'javascript_tool', input: { text: 'x' } })).decisao, 'passa')
  assert.equal(lotar(comAcoes({ name: 'file_upload', input: { paths: [bom] } })).decisao, 'passa')
  const senha = lotar(comAcoes({ name: 'file_upload', input: { paths: [senhas[0]] } }))
  assert.deepEqual([senha.decisao, senha.regra], ['barra', 'upload-de-senha'])
  // pasta inteira dentro do lote (revisao do bloco B, 2026-11-03)
  const pasta = lotar(comAcoes({ name: 'file_upload', input: { paths: [proj] } }))
  assert.deepEqual([pasta.decisao, pasta.regra], ['barra', 'upload-de-senha'], 'pasta do projeto dentro do lote')
  for (const [caso, entrada] of Object.entries(FORMATO_RUIM)) {
    const d = lotar(entrada)
    assert.equal(d.decisao, 'barra', caso)
    assert.ok(['lote-ilegivel', 'formato'].includes(d.regra), `${caso}: ${d.regra}`)
  }
  assert.equal(lotar(undefined).regra, 'lote-ilegivel', 'sem tool_input')
  assert.equal(solto('mcp__playwright__browser_batch', JSON.parse(LOTE), proj).decisao, 'barra', 'lote de outro servidor')
}))

test('ponta a ponta: barra sai 2 com o nome da trava e da regra, passa sai 0 calado, e so o PreToolUse se julga', () => {
  const rodar = entrada => spawnSync(process.execPath, [HOOK], {
    input: typeof entrada === 'string' ? entrada : JSON.stringify(entrada), encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: CWD },
  })
  const fim = '. Diga ao usuário o nome da trava e da regra e decida o próximo passo; não refaça esta ação por outro caminho.\n'
  const barra = rodar({ hook_event_name: 'PreToolUse', tool_name: 'mcp__playwright__browser_file_upload', tool_input: { paths: [ENV] }, cwd: CWD })
  assert.equal(barra.status, 2)
  assert.ok(barra.stderr.length > 0, 'canario: o motivo sai no stderr')
  assert.ok(barra.stderr.startsWith('Barrada pela trava barrar-mcp, regra upload-de-senha: '), barra.stderr)
  assert.ok(barra.stderr.endsWith(fim), barra.stderr)
  assert.ok(!barra.stderr.includes(ENV), 'o motivo nunca repete o tool_input')
  for (const [entrada, regra] of [[{ tool_name: 'Bash', tool_input: {} }, 'formato'], ['{ isso nao e json', 'erro-interno'], ['', 'erro-interno'],
    [{ tool_name: 'mcp__claude-in-chrome__browser_batch', tool_input: {} }, 'lote-ilegivel'],
    // 5.49 (autonomia, 2026-11-04): o upload ilegivel continua com o "nao refaca", pode ser arquivo de senha
    [{ tool_name: 'mcp__playwright__browser_file_upload', tool_input: { paths: 'foto.png' } }, 'upload-ilegivel']]) {
    const r = rodar(entrada)
    assert.equal(r.status, 2, JSON.stringify(entrada))
    assert.ok(r.stderr.startsWith(`Barrada pela trava barrar-mcp, regra ${regra}: `) && r.stderr.endsWith(fim), r.stderr)
  }
  for (const nome of ['mcp__playwright__browser_snapshot', 'mcp__playwright__browser_run_code_unsafe', 'mcp__claude_ai_Gmail__send_message']) {
    const passa = rodar({ hook_event_name: 'PreToolUse', tool_name: nome, tool_input: {}, cwd: CWD })
    assert.deepEqual([passa.status, passa.stdout, passa.stderr], [0, '', ''], nome)
  }
  // o settings antigo ainda chama no SessionStart: sai 0 calado, e a mesma entrada no PreToolUse barra
  assert.equal(rodar({ hook_event_name: 'PreToolUse', session_id: 'S1', source: 'startup', cwd: CWD }).status, 2, 'canario: sem tool_name o PreToolUse barra')
  const inicio = rodar({ hook_event_name: 'SessionStart', session_id: 'S1', source: 'startup', cwd: CWD })
  assert.deepEqual([inicio.status, inicio.stdout, inicio.stderr], [0, '', ''])
})

// 5.49 (bloco B, 2026-11-03): saiu o deny do run_code_unsafe (bloco 1) e o SessionStart da
// anotacao do navegador (bloco 2); a trava segue no PreToolUse dos dois settings
test('settings do _modelo e da pasta-mae ligam a trava pra todo mcp, com onFailure block, sem deny, e o SessionStart so do aviso no _modelo e dos pedidos na mae', () => {
  const ler = rel => JSON.parse(readFileSync(new URL(rel, import.meta.url), 'utf8'))
  const arquivos = { _modelo: ler('../settings.json'), mae: ler('../../../.claude/settings.json') }
  for (const [qual, settings] of Object.entries(arquivos)) {
    const blocos = settings.hooks.PreToolUse.filter(b => b.hooks.some(h => h.command.includes('barrar-mcp')))
    assert.equal(blocos.length, 1, `${qual}: um bloco PreToolUse chama a trava do mcp`)
    assert.equal(blocos[0].matcher, 'mcp__.*', `${qual}: matcher`)
    const hook = blocos[0].hooks.find(h => h.command.includes('barrar-mcp'))
    assert.equal(hook.onFailure, 'block', `${qual}: onFailure`)
    // 5.52 (chat 3, Task 3c): o deny segue fora dos dois; o _modelo ganhou o ask e o allow (sem mcp__), a pasta-mae nada
    assert.equal(settings.permissions?.deny, undefined, `${qual}: o deny saiu`)
    if (qual === 'mae') assert.equal(settings.permissions, undefined, `${qual}: o permissions segue fora da pasta-mae`)
    else {
      assert.ok(settings.permissions.allow.length > 0, 'canario: o _modelo tem allow')
      assert.ok(!settings.permissions.allow.some(r => r.startsWith('mcp__')), `${qual}: nenhum mcp__ no allow`)
    }
    // 5.54 (C1): o SessionStart do _modelo volta com um bloco so, o do aviso-fechamento, que nao cita a trava do mcp
    if (qual === '_modelo') {
      const inicio = settings.hooks.SessionStart
      assert.ok(Array.isArray(inicio) && inicio.length === 1, `${qual}: um bloco SessionStart`)
      const comandos = inicio[0].hooks.map(h => h.command)
      assert.ok(comandos.some(c => c.includes('/.claude/hooks/aviso-fechamento.mjs')), `${qual}: o SessionStart chama o aviso-fechamento`)
      const citaMcp = comandos.some(c => c.includes('barrar-mcp'))
      assert.equal(citaMcp, false, `${qual}: o SessionStart nao cita a trava do mcp`)
      // 5.105: na pasta-mae, um bloco so, o que devolve os pedidos depois do resumo
    } else assert.deepEqual(settings.hooks.SessionStart, [{ matcher: 'compact', hooks: [{ type: 'command', command: 'node "${CLAUDE_PROJECT_DIR}/_modelo/.claude/hooks/pedidos-conversa.mjs"' }] }], `${qual}: so o SessionStart dos pedidos`)
    assert.ok(Array.isArray(settings.hooks.Stop) && settings.hooks.Stop.length === 1, `${qual}: o Stop do backup fica`)
    if (qual === 'mae') {
      assert.match(hook.command, /\/_modelo\/\.claude\/hooks\/barrar-mcp\.mjs/)
      assert.ok(existsSync(HOOK), 'a pasta-mae chama o hook do _modelo, que tem de existir')
    } else assert.match(hook.command, /\/\.claude\/hooks\/barrar-mcp\.mjs/)
  }
})

// 5.49 (bloco B, 2026-11-03, bloco 2): sairam os testes perfil: e anotacao: (o Chrome dedicado
// conferido a cada chamada do navegador e a porta anotada no SessionStart), junto com o
// avaliarMcpComPerfil e o anotarPeloKit do hook

// comum do Codex (5.76): no estrito o upload de segredo barra seco antes do fiscal, como no solto
test('5.76 (comum): estrito, upload de segredo barra seco e o resto fora do projeto vai pro fiscal', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'mcp-upload-'))
  try {
    writeFileSync(join(cwd, '.env'), 'X=1')
    const upload = paths => avaliarMcp({ tool_name: 'mcp__playwright__browser_file_upload', tool_input: { paths }, cwd }, { estrito: true })
    assert.deepEqual([upload(['.env']).decisao, upload(['.env']).regra], ['barra', 'upload-de-senha'])
    assert.equal(avaliarMcp({ tool_name: 'mcp__playwright__browser_file_upload', tool_input: { paths: ['.env'] }, cwd }).regra, 'upload-de-senha', 'canario: o solto barra')
    assert.deepEqual([upload(['../fora.txt']).decisao, upload(['../fora.txt']).regra], ['fiscal', 'upload'])
  } finally { rmSync(cwd, { recursive: true, force: true }) }
})

// 5.96 (bloco C, D9): o MCP navegador e o Chrome dedicado, logado na conta de vendedor; por ele nenhuma chamada
// leva endereco do Mercado Livre. O playwright isolado (sem sessao) fica como esta
test('5.96 D9: o navegador logado barra endereco do Mercado Livre, em qualquer campo, solto e estrito', () => {
  const nav = (nome, entrada, opcoes) => avaliarMcp({ tool_name: `mcp__navegador__${nome}`, tool_input: entrada, cwd: CWD }, opcoes)
  const regra = r => [r.decisao, r.regra]
  // canario: outro site passa no logado, nos dois modos
  for (const opcoes of [undefined, { estrito: true }]) {
    assert.deepEqual(regra(nav('browser_navigate', { url: 'https://www.google.com/search?q=garrafa' }, opcoes)), ['passa', ''], 'canario: outro site passa')
    assert.deepEqual(regra(nav('browser_navigate', { url: 'https://www.mlstatic.com/x.png' }, opcoes)), ['passa', ''], 'canario: mlstatic passa')
  }
  const enderecos = [
    'https://www.mercadolivre.com.br/', 'http://www.mercadolivre.com.br/', 'https://lista.mercadolivre.com.br/garrafa',
    'https://produto.mercadolivre.com.br/MLB-123', 'HTTPS://Lista.MercadoLivre.com.br/x', 'mercadolivre.com.br',
    'https://www.mercadolibre.com.ar/', 'https://articulo.mercadolibre.com.mx/MLM-1', 'https://www.mercadolivre.com/',
  ]
  for (const opcoes of [undefined, { estrito: true }]) {
    for (const url of enderecos) assert.deepEqual(regra(nav('browser_navigate', { url }, opcoes)), ['barra', 'mercado-livre-logado'], url)
    // aba nova, codigo na pagina e texto digitado tambem levam o endereco
    assert.deepEqual(regra(nav('browser_tabs', { action: 'new', url: 'https://www.mercadolivre.com.br' }, opcoes)), ['barra', 'mercado-livre-logado'], 'aba nova')
    assert.deepEqual(regra(nav('browser_evaluate', { function: "() => { location.href = 'https://lista.mercadolivre.com.br/x' }" }, opcoes)), ['barra', 'mercado-livre-logado'], 'codigo na pagina')
    assert.deepEqual(regra(nav('browser_type', { element: 'busca', ref: 'e1', text: 'mercadolivre.com.br garrafa' }, opcoes)), ['barra', 'mercado-livre-logado'], 'texto digitado')
  }
  // o isolado e o Claude in Chrome ficam como estao
  for (const nome of ['mcp__playwright__browser_navigate', 'mcp__claude-in-chrome__navigate']) {
    const r = avaliarMcp({ tool_name: nome, tool_input: { url: 'https://www.mercadolivre.com.br/' }, cwd: CWD })
    assert.deepEqual(regra(r), ['passa', ''], nome)
  }
})

// verificacao interna da 5.96: o Chrome normaliza o endereco (%2E, ponto ideografico, letra larga), e o
// encurtador meli.la leva pro ML; caractere fora do ASCII montado por codigo
test('5.96 D9: endereco do ML disfarcado (percent, ponto ideografico, letra larga, meli.la) barra no logado', () => {
  const nav = (entrada, opcoes) => avaliarMcp({ tool_name: 'mcp__navegador__browser_navigate', tool_input: entrada, cwd: CWD }, opcoes)
  const regra = r => [r.decisao, r.regra]
  const c = String.fromCharCode
  const largo = s => [...s].map(ch => c(ch.charCodeAt(0) + 0xfee0)).join('')
  const disfarces = [
    'https://www.mercadolivre%2Ecom.br/', 'https://www.mercadolivre%252ecom.br/',
    'https://www%2emercadolivre%2Ecom%2Ebr/%E0%A4%A',
    'https://www.mercadolivre' + c(0x3002) + 'com.br/', 'https://www.mercadolivre' + c(0xff0e) + 'com.br/',
    'https://www.mercadolivre' + c(0xff61) + 'com.br/', 'https://www.' + largo('mercadolivre') + '.com.br/',
    'https://meli.la/abc',
    // Codex comum do bloco C: invisivel que o Chrome descarta do dominio
    'https://www.mercado%C2%ADlivre.com.br/', 'https://www.mercado' + c(0xad) + 'livre.com.br/',
    'https://www.mercado' + c(0x200b) + 'livre.com.br/', 'https://www.mercado' + c(0xfe0f) + 'livre.com.br/',
    // Codex final da 5.96: o leitor de endereco tira tabulacao, LF e CR de qualquer ponto
    'https://www.mercado' + c(9) + 'livre.com.br/', 'https://www.mercado' + c(10) + 'livre.com.br/',
    'https://www.mercado' + c(13) + 'livre.com.br/', 'https://www.mercadolivre.' + c(13, 10) + 'com.br/',
    'https://me' + c(9) + 'li.la/x', 'https://www.mercado' + c(10) + 'libre.com.ar/',
    // os outros que o leitor desfaz e a comparacao ja cobria: espaco e controle nas pontas, barra invertida,
    // letra matematica (o UTS46 do new URL mapeia, como o NFKC)
    c(1) + ' https://www.mercadolivre.com.br/ ' + c(31), 'https:' + c(92, 92) + 'www.mercadolivre.com.br' + c(92),
    'https://www.' + [...'mercadolivre'].map(ch => String.fromCodePoint(0x1d41a + ch.charCodeAt(0) - 97)).join('') + '.com.br/',
    // verificacao interna da 5.96 final: tabulacao, LF ou CR no meio de um %XX, que o leitor tira antes de ler o %
    'https://lista.mercadol%6' + c(9) + '9vre.com.br/garrafa', 'https://lista.mercadolivre%2' + c(10) + 'ecom.br/garrafa',
    'https://meli%2' + c(13) + 'ela/x', 'https://www.mercadol%' + c(9) + '69vre.com.br/%E0%A4%A',
    // Codex final da 5.96 (segunda volta): escape quebrado em outro ponto nao segura o resto codificado
    'https://www.mercado%C2%ADlivre.com.br/%E0%A4%A', 'https://www.mercado%C2%ADlivre.com.br/%',
    'https://www.mercadolivre%EF%BC%8Ecom.br/%ZZ', 'https://www.mercado%E2%80%8Blivre.com.br/%E0%A4%A',
  ]
  // cada disfarce e de verdade: o leitor de endereco do Node (o mesmo WHATWG do Chrome) chega num host do ML.
  // Fora da prova so o %252e (codificado duas vezes): o leitor recusa o host, e a trava barra por cautela
  const ML = /(^|[.])(mercadolivre[.]com[.]br|mercadolibre[.]com[.]ar|meli[.]la)$/
  const porCautela = disfarces.filter(u => u.includes('%252e'))
  assert.equal(porCautela.length, 1, 'canario: o %252e esta na lista')
  for (const url of disfarces.filter(u => !porCautela.includes(u))) assert.match(new URL(url).hostname, ML, JSON.stringify(url))
  const outros = ['https://www.google%2Ecom/search?q=garrafa' + c(0x3002), 'https://www.goo' + c(9) + 'gle.com/', 'https://www.goo' + c(13, 10) + 'gle.com/search?q=mercado' + c(9) + 'livre', 'https://www.goo%6' + c(9) + '7le.com/', 'https://www.goo%C2%ADgle.com/%E0%A4%A']
  for (const opcoes of [undefined, { estrito: true }]) {
    // canario: outro site com os mesmos disfarces passa
    for (const url of outros) assert.deepEqual(regra(nav({ url }, opcoes)), ['passa', ''], 'canario: outro site passa ' + JSON.stringify(url))
    for (const url of disfarces) assert.deepEqual(regra(nav({ url }, opcoes)), ['barra', 'mercado-livre-logado'], JSON.stringify(url))
  }
})

test('5.96 D9: o hook de verdade barra o ML no navegador logado com o recado das skills', () => {
  const rodar = tool_name => spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name, tool_input: { url: 'https://lista.mercadolivre.com.br/garrafa' }, cwd: CWD }),
    encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: CWD },
  })
  const r = rodar('mcp__navegador__browser_navigate')
  assert.ok(r.stderr.length > 0, 'canario: o hook escreveu o recado')
  assert.equal(r.status, 2)
  assert.match(r.stderr, /regra mercado-livre-logado/)
  assert.match(r.stderr, /Chrome de leitura sem login/)
  assert.match(r.stderr, /na mão/)
  assert.equal(rodar('mcp__playwright__browser_navigate').status, 0, 'o isolado passa')
})
