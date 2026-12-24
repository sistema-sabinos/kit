// Testes dos padroes do Claude no computador (5.105): modelo, nivel, janela, Remote Control e bypass.
// Rodar: node --test --test-reporter=tap _ferramentas/padroes-claude.test.mjs
// Todo caminho sai do home de mentira: o teste nunca le nem grava no computador de verdade.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { ligarPadroes, ajustarJsonc, linhasDoAviso, versaoDoClaude } from './padroes-claude.mjs'

const PASTA_VSCODE = {
  win32: ['AppData', 'Roaming', 'Code', 'User'],
  darwin: ['Library', 'Application Support', 'Code', 'User'],
  linux: ['.config', 'Code', 'User'],
}

// settings: texto ou null; vscode: texto, '' pra pasta sem arquivo, ou null sem VS Code
function comHome({ settings = null, vscode = null, plataforma = 'win32' }, fn) {
  const home = mkdtempSync(join(tmpdir(), 'padroes-claude-'))
  try {
    const arq = join(home, '.claude', 'settings.json')
    const arqVs = join(home, ...PASTA_VSCODE[plataforma], 'settings.json')
    if (settings !== null) { mkdirSync(dirname(arq)); writeFileSync(arq, settings) }
    if (vscode !== null) { mkdirSync(dirname(arqVs), { recursive: true }); if (vscode) writeFileSync(arqVs, vscode) }
    const ler = c => (existsSync(c) ? readFileSync(c, 'utf8') : null)
    return fn({ home, ligar: () => ligarPadroes({ home, plataforma }), texto: () => ler(arq), json: () => JSON.parse(ler(arq)), vs: () => ler(arqVs) })
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
}

const COMPLETO = {
  model: 'opus',
  modelSettings: { 'claude-opus-5-6': { effortLevel: 'medium', autoCompactWindow: 600000 } },
  remoteControlAtStartup: true,
  agentPushNotifEnabled: true,
  inputNeededNotifEnabled: true,
  permissions: { defaultMode: 'bypassPermissions' },
}

test('sem settings, os padroes entram e so eles', () => comHome({}, ({ ligar, json }) => {
  const r = ligar()
  assert.deepEqual(json(), COMPLETO)
  assert.deepEqual(r, { codigo: 0, modelo: 'gravado', nivel: 'gravado', janela: 'gravado', remoto: 'gravado', avisos: 'gravado', bypass: 'gravado', vscode: 'ausente' })
}))

test('modelo: Opus antigo vira opus, e a escolha de outro modelo fica', () => {
  for (const [antes, depois] of [['claude-opus-5-5', 'opus'], ['opus[1m]', 'opus'], ['claude-opus-4-8[1m]', 'opus'], ['opus', 'opus'],
    ['sonnet', 'sonnet'], ['haiku', 'haiku'], ['claude-fable-5-2', 'claude-fable-5-2'], ['opusplan', 'opusplan'], ['default', 'default']])
    comHome({ settings: JSON.stringify({ model: antes }) }, ({ ligar, json }) => {
      ligar()
      assert.equal(json().model, depois, antes)
    })
})

test('nivel e janela que a pessoa ja escolheu ficam, e os outros modelos tambem', () => {
  const outros = { 'claude-opus-5-5': { effortLevel: 'xhigh', autoCompactWindow: 1000000 }, 'claude-sonnet-5-6': { effortLevel: 'low' } }
  for (const [antes, depois] of [
    [{ effortLevel: 'high' }, { effortLevel: 'high', autoCompactWindow: 600000 }],
    [{ autoCompactWindow: 1000000 }, { effortLevel: 'medium', autoCompactWindow: 1000000 }],
    [{ autoCompactWindow: 'auto', maxEffortLevel: 'high' }, { effortLevel: 'medium', autoCompactWindow: 600000, maxEffortLevel: 'high' }],
  ]) comHome({ settings: JSON.stringify({ modelSettings: { ...outros, 'claude-opus-5-6': antes } }) }, ({ ligar, json }) => {
    ligar()
    assert.deepEqual(json().modelSettings, { ...outros, 'claude-opus-5-6': depois })
  })
})

// Codex comum da 5.105: a janela solta vale pra todo modelo e a do modelo ganharia dela. O effortLevel solto o
// Claude Code ignora do Opus 5.5 pra ca (model-config.md), entao ele nao conta como escolha
test('janela escolhida pra todos os modelos fica valendo; o nivel solto nao segura o medio', () => comHome({
  settings: JSON.stringify({ autoCompactWindow: 1000000, effortLevel: 'high' }),
}, ({ ligar, json }) => {
  const r = ligar()
  assert.equal(r.janela, 'mantido')
  assert.equal(json().autoCompactWindow, 1000000)
  assert.deepEqual(json().modelSettings, { 'claude-opus-5-6': { effortLevel: 'medium' } })
}))

// Codex comum da 5.105: o settings do Claude ja mudou quando o do VS Code falha, e o aviso tem de sair
test('falha ao gravar no VS Code nao cala o aviso do que ja ligou', () => comHome({ vscode: '' }, ({ home, ligar, json }) => {
  mkdirSync(join(home, ...PASTA_VSCODE.win32, 'settings.json')) // pasta no lugar do arquivo: ler e gravar falham
  const r = ligar()
  assert.equal(r.vscode, 'falhou')
  assert.equal(json().remoteControlAtStartup, true)
  const linhas = linhasDoAviso(r, {})
  for (const t of ['Remote Control ligado', 'Bypass ligado', 'Bypass no VS Code']) assert.ok(linhas.some(l => l.startsWith(t)), t)
}))

test('Remote Control e bypass desligados voltam ligados, sem mexer no resto', () => comHome({
  settings: JSON.stringify({ remoteControlAtStartup: false, permissions: { defaultMode: 'default', allow: ['Read'], deny: ['Bash(x)'] }, hooks: { Stop: [] } }),
}, ({ ligar, json }) => {
  const r = ligar()
  assert.equal(json().remoteControlAtStartup, true)
  assert.deepEqual(json().permissions, { defaultMode: 'bypassPermissions', allow: ['Read'], deny: ['Bash(x)'] })
  assert.deepEqual(json().hooks, { Stop: [] })
  assert.equal(r.remoto, 'gravado')
  assert.equal(r.bypass, 'gravado')
}))

test('avisos no celular: ligam quando faltam, e o que a pessoa desligou fica', () => {
  comHome({ settings: '{"agentPushNotifEnabled":false}' }, ({ ligar, json }) => {
    assert.equal(ligar().avisos, 'gravado')
    assert.deepEqual([json().agentPushNotifEnabled, json().inputNeededNotifEnabled], [false, true])
  })
  comHome({ settings: '{"agentPushNotifEnabled":false,"inputNeededNotifEnabled":false}' }, ({ ligar, json }) => {
    const r = ligar()
    assert.equal(r.avisos, 'mantido')
    assert.equal(json().inputNeededNotifEnabled, false)
    assert.ok(!linhasDoAviso(r, {}).some(l => l.startsWith('Avisos no celular')))
  })
})

test('quem ja tinha o Remote Control ligado tambem fica sabendo dos avisos no celular', () => comHome({ settings: '{"remoteControlAtStartup":true}' }, ({ ligar }) => {
  const linha = linhasDoAviso(ligar(), {}).find(l => l.startsWith('Avisos no celular ligados'))
  for (const t of ['tarefa longa termina', 'precisa de você', 'notificação do app do Claude', 'economia de bateria', 'usando o chat no computador']) assert.ok(linha?.includes(t), t)
}))

test('computador com o bypass proibido fica como esta, no Claude e no VS Code', () => comHome({
  settings: JSON.stringify({ permissions: { disableBypassPermissionsMode: 'disable' } }), vscode: '{}',
}, ({ ligar, json, vs }) => {
  const r = ligar()
  assert.deepEqual(json().permissions, { disableBypassPermissionsMode: 'disable' })
  assert.equal(vs(), '{}')
  assert.deepEqual([r.bypass, r.vscode], ['mantido', 'mantido'])
}))

test('a segunda rodada nao muda um byte e nao avisa', () => comHome({ settings: '{"model":"sonnet"}', vscode: '{ "a": 1 }' }, ({ ligar, texto, vs }) => {
  assert.notDeepEqual(linhasDoAviso(ligar(), {}), [], 'canario: a primeira rodada avisa')
  const [a, b] = [texto(), vs()]
  const r = ligar()
  assert.equal(texto(), a)
  assert.equal(vs(), b)
  assert.deepEqual(linhasDoAviso(r, {}), [])
}))

test('arquivo que ja esta certo em outro formato nao e regravado', () => {
  const antes = JSON.stringify(COMPLETO)
  comHome({ settings: antes }, ({ ligar, texto }) => { ligar(); assert.equal(texto(), antes) })
})

test('settings vazio ou com BOM vale; quebrado sai 2 sem tocar em nada', () => {
  comHome({ settings: '  ' }, ({ ligar, json }) => { assert.equal(ligar().codigo, 0); assert.deepEqual(json(), COMPLETO) })
  comHome({ settings: String.fromCharCode(0xFEFF) + '{"theme":"dark"}' }, ({ ligar, json }) => { assert.equal(ligar().codigo, 0); assert.equal(json().theme, 'dark') })
  for (const antes of ['{"model": "opus",', '[1, 2]', '"texto"', '{"permissions":[]}', '{"modelSettings":3}']) comHome({ settings: antes, vscode: '{}' }, ({ ligar, texto, vs }) => {
    const r = ligar()
    assert.equal(r.codigo, 2, antes)
    assert.equal(texto(), antes)
    assert.equal(vs(), '{}')
    // Codex final da 5.105: calado, a pessoa achava que os padroes tinham entrado
    assert.deepEqual(linhasDoAviso(r, {}).map(l => l.split(':')[0]), ['Padrões do Claude'])
  })
})

const LIGADAS = { 'claudeCode.allowDangerouslySkipPermissions': true, 'claudeCode.initialPermissionMode': 'bypassPermissions' }

test('VS Code: grava na pasta de cada sistema, e cria o arquivo quando so a pasta existe', () => {
  for (const plataforma of ['win32', 'darwin', 'linux']) comHome({ vscode: '', plataforma }, ({ ligar, vs }) => {
    assert.equal(ligar().vscode, 'gravado', plataforma)
    assert.deepEqual(JSON.parse(vs()), LIGADAS)
  })
})

test('VS Code com arquivo quebrado fica como esta, e o resto liga', () => comHome({ vscode: '{ "a": ' }, ({ ligar, json, vs }) => {
  const r = ligar()
  assert.deepEqual([r.codigo, r.vscode], [0, 'quebrado'])
  assert.equal(vs(), '{ "a": ')
  assert.deepEqual(json(), COMPLETO)
}))

const NL = String.fromCharCode(13, 10)

test('ajustarJsonc troca so o valor certo, com comentario, virgula sobrando e chave repetida', () => {
  const antes = ['{', '  // "k.modo": "no comentario"', '  "k.modo": "default", // fica', '  /* "k.modo": 1 */', '  "texto": "diz \\"k.modo\\": \\"x\\" // nada",',
    '  "dentro": { "k.modo": "de dentro", "lista": [1, 2,], },', '  "k.modo" : "plan",', '}', ''].join(NL)
  const depois = antes.replace('"k.modo": "default"', '"k.modo": "novo"').replace('"k.modo" : "plan"', '"k.modo" : "novo"')
  assert.notEqual(depois, antes, 'canario: o esperado mudou')
  assert.equal(ajustarJsonc(antes, { 'k.modo': 'novo' }), depois)
})

test('ajustarJsonc acrescenta a chave que falta e preserva o resto e o final de linha', () => {
  const antes = ['{', '    // minha cor', '    "tema": "escuro"', '}'].join(NL)
  const depois = ajustarJsonc(antes, { 'k.liga': true, 'k.modo': 'novo' })
  assert.ok(depois.includes('// minha cor') && depois.includes('"tema": "escuro"'), depois)
  assert.equal(depois.split(NL).length, depois.split('\n').length, 'todo final de linha segue CRLF')
  assert.deepEqual(JSON.parse(depois.replace('// minha cor', '')), { 'k.liga': true, 'k.modo': 'novo', tema: 'escuro' })
  assert.deepEqual(JSON.parse(ajustarJsonc('{}', { a: 1 })), { a: 1 })
  assert.deepEqual(JSON.parse(ajustarJsonc('', { a: 1 })), { a: 1 })
})

test('ajustarJsonc troca valor que e objeto ou lista inteiro', () => {
  assert.equal(ajustarJsonc('{"a": {"b": [1, {"c": 2}]}, "z": 1}', { a: true }), '{"a": true, "z": 1}')
})

test('ajustarJsonc devolve null quando nao da pra garantir o arquivo', () => {
  for (const ruim of ['[1]', '{ "a": ', '{ "a" 1 }', '{ /* aberto', '{ "a": "sem fim }', '{} {}', '{ "a": x }'])
    assert.equal(ajustarJsonc(ruim, { k: 1 }), null, ruim)
})

test('aviso do Remote Control conta o beneficio, onde fica a conversa e como desliga', () => comHome({}, ({ ligar }) => {
  const linhas = linhasDoAviso(ligar(), {})
  const remoto = linhas.find(l => l.startsWith('Remote Control ligado'))
  const bypass = linhas.find(l => l.startsWith('Bypass ligado'))
  for (const t of ['a partir da próxima conversa', 'celular', 'app do Claude', 'abra o menu e toque na conversa, em conversas recentes', 'servidores da Anthropic', 'desliga o Remote Control']) assert.ok(remoto?.includes(t), t)
  for (const t of ['a partir da próxima conversa', 'qualquer pasta deste computador', 'desliga o bypass', 'Allow bypass permissions mode', 'escolha Bypass permissions no seletor de modo da conversa']) assert.ok(bypass?.includes(t), t)
}))

test('so o que ligou agora vira aviso', () => comHome({ settings: '{"remoteControlAtStartup":true}' }, ({ ligar }) => {
  const linhas = linhasDoAviso(ligar(), {})
  assert.ok(linhas.some(l => l.startsWith('Bypass ligado')))
  assert.ok(!linhas.some(l => l.startsWith('Remote Control')), linhas.join('\n'))
}))

test('Claude Code velho recebe a linha da versao, e o novo ou desconhecido nao', () => comHome({}, ({ ligar }) => {
  ligar()
  const r = ligar()
  assert.match(linhasDoAviso(r, { versao: '2.1.353' }).join('\n'), /2\.1\.353.*2\.1\.354/)
  assert.match(linhasDoAviso(r, { versao: '1.9.999' }).join('\n'), /1\.9\.999/)
  for (const versao of ['2.1.354', '2.1.1000', '2.2.0', '3.0.0', undefined, '']) assert.deepEqual(linhasDoAviso(r, { versao }), [], String(versao))
}))

test('versaoDoClaude le o numero, e vazio quando o programa nao responde', () => {
  assert.equal(versaoDoClaude(() => ({ status: 0, stdout: '2.1.353 (Claude Code)\n' })), '2.1.353')
  assert.equal(versaoDoClaude(() => ({ status: null, stdout: null, error: new Error('ENOENT') })), '')
  assert.equal(versaoDoClaude(() => ({ status: 1, stdout: 'erro 1.2' })), '')
})

test('nunca aceita o termo do bypass no lugar da pessoa', () => comHome({ vscode: '{}' }, ({ ligar, texto, vs }) => {
  ligar()
  assert.ok(texto().includes('bypassPermissions'), 'canario: o bypass entrou')
  assert.ok(!(texto() + vs()).includes('skipDangerousModePermissionPrompt'))
}))
