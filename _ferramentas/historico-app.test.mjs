// Testes do historico de 14 dias no settings do usuario (5.54, C4, decisao 6; 14 dias e as duas chaves desde a 5.103).
// Rodar: node --test --test-reporter=tap _ferramentas/historico-app.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const SCRIPT = fileURLToPath(new URL('./historico-app.mjs', import.meta.url))
const KIT = fileURLToPath(new URL('../', import.meta.url))

// roda o script com HOME e USERPROFILE falsos; settings: texto do ~/.claude/settings.json ou null
function rodar(settings) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'historico-app-')))
  try {
    const arq = join(home, '.claude', 'settings.json')
    if (settings !== null) {
      mkdirSync(join(home, '.claude'))
      writeFileSync(arq, settings)
    }
    const r = spawnSync(process.execPath, [SCRIPT], {
      encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home },
    })
    const depois = existsSync(arq) ? readFileSync(arq, 'utf8') : null
    return { home, arq, codigo: r.status, saida: (r.stdout || '') + (r.stderr || ''), depois }
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
}

// 5.103: o app so apaga a conversa mais velha que os dois prazos (desktopSessionCleanupPeriodDays e
// cleanupPeriodDays, https://code.claude.com/docs/en/settings-reference.md), entao as duas chaves vao a 14
const DOIS = { desktopSessionCleanupPeriodDays: 14, cleanupPeriodDays: 14 }
// 5.105: chamado direto, o script liga tambem os padroes do Claude (o detalhe se prova no padroes-claude.test.mjs)
const DO_CLAUDE = {
  model: 'opus',
  modelSettings: { 'claude-opus-5-6': { effortLevel: 'medium', autoCompactWindow: 600000 } },
  remoteControlAtStartup: true,
  agentPushNotifEnabled: true,
  inputNeededNotifEnabled: true,
  permissions: { defaultMode: 'bypassPermissions' },
}

test('cria o settings do usuario com 14 dias nas duas chaves quando ele nao existe', () => {
  const r = rodar(null)
  assert.ok(r.saida.trim(), 'canario: o script imprimiu')
  assert.ok(r.saida.includes(r.arq), 'canario: o caminho impresso comeca no mkdtemp')
  assert.equal(r.codigo, 0, r.saida)
  assert.deepEqual(JSON.parse(r.depois), { ...DOIS, ...DO_CLAUDE, language: 'portuguese' })
})

test('preserva as outras chaves do settings do usuario', () => {
  const antes = { model: 'opus', permissions: { allow: ['Read'] }, hooks: { Stop: [] } }
  const r = rodar(JSON.stringify(antes, null, 2))
  assert.equal(r.codigo, 0, r.saida)
  assert.ok(r.saida.includes(r.arq), 'canario: o caminho impresso comeca no mkdtemp')
  assert.deepEqual(JSON.parse(r.depois), { ...antes, ...DOIS, ...DO_CLAUDE, permissions: { allow: ['Read'], defaultMode: 'bypassPermissions' }, language: 'portuguese' })
})

test('valor que ja existe com outro numero vira 14, nas duas chaves', () => {
  const r = rodar(JSON.stringify({ desktopSessionCleanupPeriodDays: 90, model: 'opus' }))
  assert.equal(r.codigo, 0, r.saida)
  assert.deepEqual(JSON.parse(r.depois), { ...DOIS, ...DO_CLAUDE, language: 'portuguese' })
  // quem ja tinha 30 nas duas (o kit ate a 5.78 e o padrao do Claude Code) passa a 14 ao puxar a atualizacao
  const r2 = rodar('{"desktopSessionCleanupPeriodDays":30,"cleanupPeriodDays":30,"language":"portuguese"}')
  assert.equal(r2.codigo, 0, r2.saida)
  assert.deepEqual(JSON.parse(r2.depois), { ...DOIS, ...DO_CLAUDE, language: 'portuguese' })
  assert.ok(r2.saida.includes('Historico do app: 14 dias'), r2.saida)
})

test('so uma das duas chaves em 14 grava a outra', () => {
  for (const [antes, falta] of [
    ['{"desktopSessionCleanupPeriodDays":14,"language":"portuguese"}', 'cleanupPeriodDays'],
    ['{"desktopSessionCleanupPeriodDays":14,"cleanupPeriodDays":30,"language":"portuguese"}', 'cleanupPeriodDays'],
    ['{"cleanupPeriodDays":14,"language":"portuguese"}', 'desktopSessionCleanupPeriodDays'],
  ]) {
    const r = rodar(antes)
    assert.equal(r.codigo, 0, r.saida)
    assert.notEqual(r.depois, antes, `${falta} faltava em 14: o arquivo tinha que mudar`)
    assert.deepEqual(JSON.parse(r.depois), { ...DOIS, ...DO_CLAUDE, language: 'portuguese' }, antes)
  }
})

test('com 14 nas duas chaves e o idioma ja gravados nao muda o arquivo', () => {
  // formato compacto de proposito: regravar com indentacao mudaria os bytes
  const antes = JSON.stringify({ ...DO_CLAUDE, ...DOIS, language: 'portuguese' })
  const r = rodar(antes)
  assert.equal(r.codigo, 0, r.saida)
  assert.ok(r.saida.includes(r.arq), 'canario: o caminho impresso comeca no mkdtemp')
  assert.equal(r.depois, antes)
  assert.ok(r.saida.includes('Historico do app: ja estava em 14 dias'), r.saida)
})

test('a frase diz 14 dias e os dois programas', () => {
  const r = rodar(null)
  const linha = r.saida.split('\n').find(l => l.startsWith('Historico do app:'))
  assert.ok(linha, r.saida)
  assert.ok(linha.includes('14 dias') && linha.includes('app') && linha.includes('VS Code') && !linha.includes('30'), linha)
})

// revisao interna da C4: arquivo vazio nao tem configuracao a preservar, vale como {}
test('settings vazio ou so com espaco ganha os 14 dias', () => {
  for (const antes of ['', '  \r\n']) {
    const r = rodar(antes)
    assert.ok(r.saida.includes(r.arq), 'canario: o caminho impresso comeca no mkdtemp')
    assert.equal(r.codigo, 0, r.saida)
    assert.deepEqual(JSON.parse(r.depois), { ...DOIS, ...DO_CLAUDE, language: 'portuguese' })
  }
})

test('JSON quebrado sai 2 sem gravar', () => {
  for (const antes of ['{"model": "opus",', '[1, 2]']) {
    const r = rodar(antes)
    assert.ok(r.saida.trim(), 'canario: o script imprimiu')
    assert.equal(r.codigo, 2, r.saida)
    assert.equal(r.depois, antes)
  }
})

// 5.79: o microfone do chat usa a chave language e, sem ela, ouve em ingles
test('idioma: sem a chave ou vazia vira portuguese, nas duas linhas impressas', () => {
  for (const antes of ['{"desktopSessionCleanupPeriodDays":14,"cleanupPeriodDays":14}', '{"desktopSessionCleanupPeriodDays":14,"cleanupPeriodDays":14,"language":""}', '{"language":"  "}']) {
    const r = rodar(antes)
    assert.equal(r.codigo, 0, r.saida)
    assert.equal(JSON.parse(r.depois).language, 'portuguese', antes)
    assert.equal(JSON.parse(r.depois).desktopSessionCleanupPeriodDays, 14, antes)
    assert.equal(JSON.parse(r.depois).cleanupPeriodDays, 14, antes)
    assert.ok(r.saida.includes('Historico do app:') && r.saida.includes('Idioma do Claude e do microfone: portugues, gravado'), r.saida)
  }
})

test('idioma que a pessoa ja escolheu fica, e com 14 ja gravado o arquivo nao muda', () => {
  const antes = JSON.stringify({ language: 'english', ...DOIS, ...DO_CLAUDE })
  const r = rodar(antes)
  assert.equal(r.codigo, 0, r.saida)
  assert.equal(r.depois, antes)
  assert.ok(r.saida.includes('ficou o que voce ja tinha escolhido'), r.saida)
  // Codex comum da 5.79: a frase nao promete o idioma da pessoa dentro da pasta-mae, onde o settings dela ganha
  assert.ok(r.saida.includes('so na pasta SabinOS-Sistema'), r.saida)
  const r2 = rodar('{"language":"japanese","desktopSessionCleanupPeriodDays":7}')
  assert.deepEqual(JSON.parse(r2.depois), { language: 'japanese', ...DOIS, ...DO_CLAUDE })
})

test('JSON quebrado nao imprime linha de idioma', () => {
  const r = rodar('{"model": "opus",')
  assert.equal(r.codigo, 2, r.saida)
  assert.ok(r.saida.includes('Historico do app:') && !r.saida.includes('Idioma do Claude'), r.saida)
})

test('5.105: chamado direto liga os padroes do Claude e avisa uma vez so', () => {
  const r = rodar('{"remoteControlAtStartup":false}')
  assert.equal(r.codigo, 0, r.saida)
  assert.equal(JSON.parse(r.depois).remoteControlAtStartup, true)
  for (const t of ['Remote Control ligado', 'Bypass ligado']) assert.ok(r.saida.split('\n').some(l => l.startsWith(t)), r.saida)
  const r2 = rodar(r.depois)
  assert.ok(r2.saida.includes('Historico do app: ja estava'), r2.saida)
  assert.ok(!r2.saida.includes('Remote Control') && !r2.saida.includes('Bypass'), r2.saida)
})

test('5.105: parte do settings com formato errado avisa que os padroes nao entraram', () => {
  const r = rodar(JSON.stringify({ ...DOIS, language: 'portuguese', permissions: [] }))
  assert.equal(r.codigo, 0, r.saida)
  assert.match(r.saida, /^Padrões do Claude: .*nada foi ligado/m)
})

test('5.105: sem o padroes-claude.mjs ao lado, o historico grava, a saida e 0 e uma linha conta a falha', () => {
  const pasta = realpathSync(mkdtempSync(join(tmpdir(), 'historico-so-')))
  try {
    const so = join(pasta, 'historico-app.mjs')
    writeFileSync(so, readFileSync(SCRIPT))
    const r = spawnSync(process.execPath, [so], { encoding: 'utf8', env: { ...process.env, HOME: pasta, USERPROFILE: pasta } })
    assert.equal(r.status, 0, r.stdout + r.stderr)
    assert.deepEqual(JSON.parse(readFileSync(join(pasta, '.claude', 'settings.json'), 'utf8')), { ...DOIS, language: 'portuguese' })
    assert.match(r.stdout, /^Padroes do Claude: nao deu pra gravar/m)
  } finally {
    rmSync(pasta, { recursive: true, force: true })
  }
})

// 5.55: o /setup chama pelo aplicar --registro, que roda o script (a chamada direta virava duplicata)
test('o /atualizar-kit chama o script e o /setup chama pelo aplicar --registro', () => {
  const cmd = 'node _ferramentas/historico-app.mjs'
  const kitTxt = readFileSync(join(KIT, '.claude/skills/atualizar-kit/SKILL.md'), 'utf8')
  // 5.92: o setup ganhou referencias/; a ausencia da chamada direta vale pro SKILL.md e pra cada uma
  const refs = join(KIT, '.claude/skills/setup/referencias')
  const setup = [join(KIT, '.claude/skills/setup/SKILL.md'), ...readdirSync(refs).filter(f => f.endsWith('.md')).map(f => join(refs, f))]
    .map(p => readFileSync(p, 'utf8')).join('\n')
  assert.ok(kitTxt.length > 1000 && setup.length > 1000 && readdirSync(refs).length > 5, 'canario: as duas skills e as referencias do setup vieram')
  assert.ok(kitTxt.includes(cmd), `o /atualizar-kit chama o ${cmd}`)
  // 5.103: o /atualizar-kit diz o prazo novo
  assert.ok(kitTxt.includes('prazo de 14 dias de conversas guardadas, no app e no VS Code ou terminal') && !kitTxt.includes('30 dias de conversas'), 'o /atualizar-kit diz 14 dias')
  assert.ok(setup.includes('aplicar <pasta-do-projeto> --registro') && !setup.includes(cmd), 'o /setup chama pelo aplicar, sem a chamada direta')
})

// comum do Bloco C (5.54): o mae so compara e roda antes do sim; o Passo 2 do /atualizar-kit nao promete
// a linha do historico vinda dele
test('o Passo 2 do /atualizar-kit nao diz que a comparacao roda o historico', () => {
  const txt = readFileSync(join(KIT, '.claude/skills/atualizar-kit/SKILL.md'), 'utf8').replace(/\r\n/g, '\n')
  const ini = txt.indexOf('\n## Passo 2, comparar e mostrar\n')
  const p2 = txt.slice(ini, txt.indexOf('\n## ', ini + 1))
  assert.ok(ini > 0 && p2.includes('atualizar-projeto.mjs" mae'), 'canario: achou o Passo 2 com o mae')
  assert.ok(!p2.includes('historico-app') && !p2.includes('Historico do app'), p2)
})
