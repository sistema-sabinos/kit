import { test } from 'node:test'
import assert from 'node:assert'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, readdirSync, copyFileSync, symlinkSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { autoSync, lerOrigem, carimbo, semInternet, semLogin, caraDeChave, conferirPreparados, idadeBackup, lerCheckIgnore, segredoForaDoBackup, SEGREDOS } from './auto-sync.mjs'

const SCRIPT = fileURLToPath(new URL('./auto-sync.mjs', import.meta.url))
const AGORA = new Date(2026, 9, 5, 22, 7)   // 22h no Brasil: em UTC ja seria dia 6

function git(dir, ...args) {
  return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function configurar(dir) {
  git(dir, 'config', 'user.name', 'Teste')
  git(dir, 'config', 'user.email', 'teste@exemplo.com')
  git(dir, 'config', 'commit.gpgsign', 'false')
  git(dir, 'config', 'core.autocrlf', 'false')
  // o .gitignore global de quem roda o teste nao pode barrar o .env no lugar do projeto
  git(dir, 'config', 'core.excludesFile', join(dir, 'sem-exclude-global'))
}

// sem o .env barrado o backup nao sobe nada (5.59, A)
const GI_BASE = '.origem\n.backup-falhou\n.env*\n!.env.example\n'

// remoto local (git init --bare) com dois clones, A e B, nunca GitHub
function montar() {
  const raiz = mkdtempSync(join(tmpdir(), 'auto-sync-'))
  const remoto = join(raiz, 'remoto.git')
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remoto])
  const a = join(raiz, 'a')
  mkdirSync(a)
  git(a, 'init', '-q', '-b', 'main')
  configurar(a)
  git(a, 'remote', 'add', 'origin', remoto)
  writeFileSync(join(a, 'notas.md'), 'linha 1\n')
  // o que o .gitignore do molde bloqueia de proposito e o hook escreve
  writeFileSync(join(a, '.gitignore'), GI_BASE)
  git(a, 'add', '-A')
  git(a, 'commit', '-q', '-m', 'inicio')
  git(a, 'push', '-q', '-u', 'origin', 'main')
  const b = join(raiz, 'b')
  execFileSync('git', ['clone', '-q', remoto, b])
  configurar(b)
  writeFileSync(join(b, '.origem'), 'notebook\n')
  return { raiz, remoto, a, b }
}

const doRemoto = (r, arq) => execFileSync('git', ['--git-dir', r.remoto, 'show', `main:${arq}`], { encoding: 'utf8' })

test('pasta sem git e repositorio sem remoto saem quietos', () => {
  const dir = mkdtempSync(join(tmpdir(), 'auto-sync-'))
  try {
    assert.equal(autoSync(dir), 'sem-repo')
    git(dir, 'init', '-q')
    writeFileSync(join(dir, 'x.md'), 'x\n')
    assert.equal(autoSync(dir), 'sem-remoto')
    assert.equal(git(dir, 'status', '--porcelain'), '?? x.md', 'sem remoto nao commita nada')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('projeto dentro de repositorio de fora sai fora-do-repo e nao commita', () => {
  const r = montar()
  try {
    const dentro = join(r.a, 'projeto')
    mkdirSync(dentro)
    writeFileSync(join(dentro, 'x.md'), 'x\n')
    assert.equal(git(dentro, 'rev-parse', '--show-prefix'), 'projeto/', 'canario: a pasta e pedaco do repositorio a')
    const antes = git(r.a, 'rev-parse', 'HEAD')
    assert.equal(autoSync(dentro, AGORA), 'fora-do-repo')
    assert.equal(git(r.a, 'rev-parse', 'HEAD'), antes, 'nenhum commit novo no repositorio de fora')
    assert.match(git(r.a, 'status', '--porcelain'), /\?\? projeto\//, 'o arquivo continua solto')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('sozinho: manda direto, assina com a origem e a data local, limpa o .backup-falhou', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'notas.md'), 'linha 1\nlinha 2\n')
    writeFileSync(join(r.a, '.backup-falhou'), 'antigo\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.equal(git(r.a, 'log', '-1', '--format=%s'), 'auto-sync dono: 2026-10-05 22:07')
    assert.match(doRemoto(r, 'notas.md'), /linha 2/)
    assert.ok(!existsSync(join(r.a, '.backup-falhou')))
    assert.equal(autoSync(r.a, AGORA), 'nada', 'sem mudanca nova nao faz commit vazio')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('commit que ficou pra tras numa falha anterior sobe mesmo sem mudanca nova', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'notas.md'), 'linha 1\npendente\n')
    git(r.a, 'commit', '-q', '-am', 'feito com a rede fora')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.match(doRemoto(r, 'notas.md'), /pendente/)
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('dois computadores em arquivos diferentes: o segundo puxa e manda, sem recado', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'a.md'), 'do dono\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    writeFileSync(join(r.b, 'b.md'), 'do notebook\n')
    assert.equal(autoSync(r.b, AGORA), 'puxado-e-enviado')
    assert.equal(doRemoto(r, 'a.md'), 'do dono\n')
    assert.equal(doRemoto(r, 'b.md'), 'do notebook\n')
    assert.ok(!existsSync(join(r.b, '_memoria')), 'sem conflito nao tem recado')
    assert.match(git(r.b, 'log', '-1', '--format=%s'), /^auto-sync notebook: /)
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('conflito: para, desfaz o rebase, deixa recado e nao perde nada dos dois lados', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'notas.md'), 'versao do dono\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    writeFileSync(join(r.b, 'notas.md'), 'versao do notebook\n')
    assert.equal(autoSync(r.b, AGORA), 'parado')
    // nada perdido: o lado de la continua no remoto, o lado de ca no arquivo e num commit local
    assert.equal(doRemoto(r, 'notas.md'), 'versao do dono\n')
    assert.equal(readFileSync(join(r.b, 'notas.md'), 'utf8'), 'versao do notebook\n')
    assert.match(git(r.b, 'log', '-1', '--format=%s'), /^auto-sync notebook: /)
    assert.equal(git(r.b, 'status', '--porcelain', '--untracked-files=no'), '', 'arvore limpa, sem rebase pela metade')
    const gd = git(r.b, 'rev-parse', '--absolute-git-dir')
    assert.ok(!existsSync(join(gd, 'rebase-merge')) && !existsSync(join(gd, 'rebase-apply')))
    // recado no formato do contrato, e o aviso de sempre
    const pasta = join(r.b, '_memoria', 'recados')
    assert.deepEqual(readdirSync(pasta), ['2026-10-05-notebook-auto-sync-parado.md'])
    const recado = readFileSync(join(pasta, '2026-10-05-notebook-auto-sync-parado.md'), 'utf8')
    assert.match(recado, /^de: notebook\nquando: 2026-10-05 22:07\nprecisa de ação: sim\n/)
    assert.match(recado, /notas\.md/)
    assert.match(readFileSync(join(r.b, '.backup-falhou'), 'utf8'), /NAO subiu/)
    // a proxima resposta tenta de novo, para de novo e nao duplica o recado
    writeFileSync(join(r.b, 'outra.md'), 'mais trabalho\n')
    assert.equal(autoSync(r.b, new Date(2026, 9, 6, 9, 0)), 'parado')
    assert.deepEqual(readdirSync(pasta), ['2026-10-05-notebook-auto-sync-parado.md'])
    assert.equal(readFileSync(join(r.b, 'outra.md'), 'utf8'), 'mais trabalho\n')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('recado de envio parado fica neste computador: o .gitignore do molde barra e o hook ainda le do disco', () => {
  const molde = readFileSync(fileURLToPath(new URL('../../.gitignore', import.meta.url)), 'utf8')
  const linha = molde.split(/\r?\n/).find(l => l.trim() === '_memoria/recados/*-auto-sync-parado.md')
  assert.ok(linha, 'o .gitignore do molde tem a linha')
  const conflito = (gitignore) => {
    const r = montar()
    try {
      writeFileSync(join(r.b, '.gitignore'), gitignore)
      writeFileSync(join(r.a, 'notas.md'), 'versao do dono\n')
      assert.equal(autoSync(r.a, AGORA), 'enviado')
      writeFileSync(join(r.b, 'notas.md'), 'versao do notebook\n')
      assert.equal(autoSync(r.b, AGORA), 'parado')
      writeFileSync(join(r.b, 'outra.md'), 'mais\n')
      assert.equal(autoSync(r.b, new Date(2026, 9, 6, 9, 0)), 'parado')
      assert.deepEqual(readdirSync(join(r.b, '_memoria', 'recados')), ['2026-10-05-notebook-auto-sync-parado.md'], 'um recado so, lido do disco')
      return git(r.b, 'log', '--all', '--format=', '--name-only')
    } finally { rmSync(r.raiz, { recursive: true, force: true }) }
  }
  assert.match(conflito(GI_BASE), /auto-sync-parado/, 'canario: sem a linha, o recado entra no commit')
  assert.doesNotMatch(conflito(`${GI_BASE}${linha}\n`), /auto-sync-parado/)
})

test('rebase pela metade (o /syncar resolvendo) nao e tocado', () => {
  const r = montar()
  try {
    mkdirSync(join(git(r.a, 'rev-parse', '--absolute-git-dir'), 'rebase-merge'))
    writeFileSync(join(r.a, 'x.md'), 'x\n')
    assert.equal(autoSync(r.a, AGORA), 'em-andamento')
    assert.equal(git(r.a, 'status', '--porcelain', 'x.md'), '?? x.md', 'nao commitou no meio da resolucao')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('revert pela metade (REVERT_HEAD) nao e tocado', () => {
  const r = montar()
  try {
    const gd = git(r.a, 'rev-parse', '--absolute-git-dir')
    writeFileSync(join(gd, 'REVERT_HEAD'), git(r.a, 'rev-parse', 'HEAD') + '\n')
    writeFileSync(join(r.a, 'x.md'), 'x\n')
    assert.equal(autoSync(r.a, AGORA), 'em-andamento')
    assert.equal(git(r.a, 'status', '--porcelain', 'x.md'), '?? x.md', 'nao commitou os marcadores do revert')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('revert ou cherry-pick de varios commits pela metade (sequencer) nao e tocado', () => {
  const r = montar()
  try {
    mkdirSync(join(git(r.a, 'rev-parse', '--absolute-git-dir'), 'sequencer'))
    writeFileSync(join(r.a, 'x.md'), 'x\n')
    assert.equal(autoSync(r.a, AGORA), 'em-andamento')
    assert.equal(git(r.a, 'status', '--porcelain', 'x.md'), '?? x.md', 'nao commitou no meio da sequencia')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('em-andamento escreve .backup-falhou so quando nao existe e nao commita', () => {
  const r = montar()
  try {
    mkdirSync(join(git(r.a, 'rev-parse', '--absolute-git-dir'), 'rebase-merge'))
    writeFileSync(join(r.a, 'x.md'), 'x\n')
    assert.equal(autoSync(r.a, AGORA), 'em-andamento')
    assert.match(readFileSync(join(r.a, '.backup-falhou'), 'utf8'), /2026-10-05 22:07[\s\S]*em andamento[\s\S]*\/syncar/)
    writeFileSync(join(r.a, '.backup-falhou'), 'do syncar\n')
    assert.equal(autoSync(r.a, AGORA), 'em-andamento')
    assert.equal(readFileSync(join(r.a, '.backup-falhou'), 'utf8'), 'do syncar\n', 'aviso existente fica como esta')
    assert.equal(git(r.a, 'status', '--porcelain', 'x.md'), '?? x.md')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('conflito em arquivo com acento: o recado lista o nome literal', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'relatório.md'), 'base\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    git(r.b, 'pull', '-q')
    writeFileSync(join(r.a, 'relatório.md'), 'do dono\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    writeFileSync(join(r.b, 'relatório.md'), 'do notebook\n')
    assert.equal(autoSync(r.b, AGORA), 'parado')
    const recado = readFileSync(join(r.b, '_memoria', 'recados', '2026-10-05-notebook-auto-sync-parado.md'), 'utf8')
    assert.ok(recado.includes('relatório.md'))
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('aviso velho some quando tudo ja esta no GitHub', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'notas.md'), 'linha 1\nnova\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    writeFileSync(join(r.a, '.backup-falhou'), 'velho\n')
    assert.equal(autoSync(r.a, AGORA), 'nada')
    assert.ok(!existsSync(join(r.a, '.backup-falhou')))
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('remoto inalcancavel: marca .backup-falhou e nao inventa conflito', () => {
  const r = montar()
  try {
    git(r.a, 'remote', 'set-url', 'origin', join(r.raiz, 'sumiu.git'))
    writeFileSync(join(r.a, 'x.md'), 'x\n')
    assert.equal(autoSync(r.a, AGORA), 'falhou')
    assert.match(readFileSync(join(r.a, '.backup-falhou'), 'utf8'), /2026-10-05 22:07[\s\S]*NAO subiu/)
    assert.ok(!existsSync(join(r.a, '_memoria')))
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

// chave falsa montada por partes: escrita inteira, este arquivo teria cara de chave
const CHAVE_FALSA = 'sk-' + 'Ab1'.repeat(10)
const temNoRemoto = (r, arq) => spawnSync('git', ['--git-dir', r.remoto, 'cat-file', '-e', `main:${arq}`]).status === 0

test('cara de chave fica fora do backup, o resto sobe, e o recado some quando resolve', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'config.md'), `chave = ${CHAVE_FALSA}\n`)
    writeFileSync(join(r.a, 'outro.md'), 'normal\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.ok(temNoRemoto(r, 'outro.md'), 'canario: o resto subiu')
    assert.ok(!temNoRemoto(r, 'config.md'), 'a chave nao subiu')
    assert.ok(!git(r.a, 'log', '--all', '--format=', '--name-only').includes('config.md'), 'nem em commit local')
    assert.match(readFileSync(join(r.a, 'config.md'), 'utf8'), /chave = sk-/, 'o arquivo continua no disco')
    const recado = join(r.a, '_memoria', 'recados', '2026-10-05-dono-auto-sync-segurou.md')
    const texto = readFileSync(recado, 'utf8')
    // o mesmo cabecalho de todo recado (de, quando, precisa de acao), que o /iniciar le
    assert.match(texto, /^de: dono\nquando: 2026-10-05\nprecisa de ação: sim\n/)
    assert.match(texto, /- config\.md: tem cara de chave de API/)
    // 5.49 (bloco C, 2026-11-03): o corpo abre no formato das travas do kit
    assert.match(texto, /\n\nBarrada pela trava auto-sync, regra cara-de-chave: estes arquivos ficaram fora do backup/)
    assert.ok(texto.includes('não refaça esta ação por outro caminho.'))
    assert.ok(!texto.includes(CHAVE_FALSA), 'o recado nunca repete a chave')
    // a resposta seguinte, sem nada novo, nao reescreve o recado nem faz commit
    assert.equal(autoSync(r.a, new Date(2026, 9, 6, 9, 0)), 'nada')
    writeFileSync(join(r.a, 'config.md'), 'chave = no .env\n')
    assert.equal(autoSync(r.a, new Date(2026, 9, 6, 9, 5)), 'enviado')
    assert.ok(temNoRemoto(r, 'config.md'))
    assert.ok(!existsSync(recado), 'resolvido, o recado sai')
    assert.ok(!temNoRemoto(r, '_memoria/recados/2026-10-05-dono-auto-sync-segurou.md'))
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('token do Instagram, chave no .env.example e chave em texto grande ficam fora; hash e exemplo sobem', () => {
  const r = montar()
  // montados por partes: maiuscula, minuscula e digito, nunca um token inteiro escrito
  const corpo = n => 'Ab1Cd2Ef3G'.repeat(Math.ceil(n / 10)).slice(0, n)
  try {
    writeFileSync(join(r.a, 'notas-instagram.md'), 'Token de acesso do Instagram: ' + 'IGQV' + corpo(120) + '\n')
    writeFileSync(join(r.a, '.env.example'), 'OPENAI_API_KEY=' + CHAVE_FALSA + '\n')
    writeFileSync(join(r.a, 'export.csv'), 'a,b\n'.repeat(700000) + 'segredo,' + CHAVE_FALSA + '\n')
    writeFileSync(join(r.a, 'hash.md'), 'key sha256 ' + 'a3f9'.repeat(16) + '\n')
    writeFileSync(join(r.a, 'doc.md'), 'Authorization: Bearer ' + 'APP_' + 'USR-12345678-031820-X-12345678\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.ok(temNoRemoto(r, 'hash.md') && temNoRemoto(r, 'doc.md'), 'canario: o que nao e chave subiu')
    for (const arq of ['notas-instagram.md', '.env.example', 'export.csv']) assert.ok(!temNoRemoto(r, arq), `${arq} nao subiu`)
    const texto = readFileSync(join(r.a, '_memoria', 'recados', '2026-10-05-dono-auto-sync-segurou.md'), 'utf8')
    assert.match(texto, /- notas-instagram\.md: tem cara de token do Instagram/)
    assert.match(texto, /- \.env\.example: tem cara de chave de API/)
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('--conferir lista o preparado com cara de chave, sai 1, e nao commita nem tira do stage', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'config.md'), `chave = ${CHAVE_FALSA}\n`)
    writeFileSync(join(r.a, 'ok.md'), 'normal\n')
    git(r.a, 'add', '-A')
    const s = spawnSync(process.execPath, [SCRIPT, '--conferir'], { cwd: r.a, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: r.a } })
    assert.equal(s.status, 1)
    assert.deepEqual(JSON.parse(s.stdout), [{ rel: 'config.md', motivo: 'tem cara de chave de API' }])
    assert.match(git(r.a, 'diff', '--cached', '--name-only'), /config\.md/, 'continua preparado: quem decide e a skill')
    assert.equal(git(r.a, 'log', '--format=%s', '-1'), 'inicio', 'nada commitado')
    git(r.a, 'reset', '-q', '--', 'config.md')
    const limpo = spawnSync(process.execPath, [SCRIPT, '--conferir'], { cwd: r.a, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: r.a } })
    assert.equal(limpo.status, 0)
    assert.deepEqual(JSON.parse(limpo.stdout), [])
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('--conferir sem git sai 2 (nunca verde sem conferir) e opcao errada nunca faz backup', () => {
  const solta = mkdtempSync(join(tmpdir(), 'auto-sync-'))
  const r = montar()
  try {
    writeFileSync(join(solta, 'x.md'), 'chave = ' + CHAVE_FALSA + '\n')
    const s = spawnSync(process.execPath, [SCRIPT, '--conferir'], { cwd: solta, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: solta } })
    assert.equal(s.status, 2)
    assert.match(s.stderr, /nao consegui listar/)
    writeFileSync(join(r.a, 'novo.md'), 'algo\n')
    const e = spawnSync(process.execPath, [SCRIPT, '--conferi'], { cwd: r.a, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: r.a } })
    assert.equal(e.status, 3)
    assert.equal(git(r.a, 'log', '--format=%s', '-1'), 'inicio', 'nada commitado')
    assert.ok(!temNoRemoto(r, 'novo.md'), 'nada enviado')
  } finally { rmSync(solta, { recursive: true, force: true }); rmSync(r.raiz, { recursive: true, force: true }) }
})

// Rodada 5.28 (ata, T12): login de navegador exportado (storageState, HAR) e semente de 2FA
// nao tem palavra de chave nem maiuscula misturada, e a regra larga deixava passar. Iscas
// montadas em pedacos, nunca um cookie ou uma semente inteira escrita.
const SEMENTE = 'JBSWY3DP' + 'EHPK3PXP'
test('caraDeChave: cookie de storageState e de HAR, otpauth e semente sob nome de 2FA', () => {
  const iscas = [
    ['  "coo' + 'kies": [{ "name": "sid", "value": "abc" }]', 'cookie de navegador'],
    ['  "coo' + 'kies": [', 'cookie de navegador'],
    ['{ "name": "Coo' + 'kie", "value": "sid=abc" }', 'cookie de navegador'],
    // comum do Codex no chat 7: a ordem inversa numa linha so
    ['{"value":"sid=abc","name":"Coo' + 'kie"}', 'cookie de navegador'],
    ['otp' + 'auth://totp/loja:eu?secret=' + SEMENTE + '&issuer=loja', 'semente de 2FA'],
    ['ML_' + 'TOTP_SEED=' + SEMENTE, 'semente de 2FA'],
  ]
  for (const [linha, tipo] of iscas) assert.equal(caraDeChave(linha), tipo, `isca sem o tipo certo: ${tipo}`)
})

test('caraDeChave: canario, titulo em caixa alta, prosa e cookies vazio passam limpos', () => {
  assert.equal(caraDeChave('chave = sk-' + 'Ab1'.repeat(10)), 'chave de API', 'canario: o sk- tinha de casar')
  for (const linha of [
    'titulo: CANETAMARKERBOBBIEGOODS',
    '"coo' + 'kies": []',
    'SEED=CANETAMARKERBOBBIEGOODS',
    'Configure o 2FA: autenticacaoemdoispassos',
    // chat 7 (item 2 do recibo do chat 2): produto chamado Cookie num catalogo
    '{ "name": "Coo' + 'kie", "preco": 12 }',
  ]) assert.equal(caraDeChave(linha), null, `falso positivo: ${linha}`)
})

// 5.116: chaves que app de verdade usa e passavam. Formatos pela doc, em 2026-12-30: docs.stripe.com/webhooks (whsec_) e
// supabase.com/docs/guides/api/api-keys (sb_secret_, e a service_role antiga, que e um JWT). Iscas montadas em pedacos
const jwtDe = papel => ['{"alg":"HS256","typ":"JWT"}', `{"iss":"supabase","ref":"abcdefghijklmnop","role":"${papel}","iat":1700000000}`].map(p => Buffer.from(p).toString('base64url')).join('.') + '.' + 'aB3d'.repeat(11)
test('5.116: caraDeChave pega segredo de webhook, chave secreta do Supabase e endereco de banco com senha', () => {
  const iscas = [
    ['const s = "whs' + 'ec_' + 'aB3d'.repeat(8) + '"', 'segredo de webhook'],
    ["  segredo: 'sb_" + 'secret_' + 'aB3d_-'.repeat(5) + "',", 'chave secreta do Supabase'],
    ['const admin = createClient(url, "' + jwtDe('service_role') + '")', 'chave secreta do Supabase'],
    ['const url = "postgres' + 'ql://postgres.abcdef:' + 'S3nh4Forte9' + '@aws-0-sa-east-1.pooler.supabase.com:6543/postgres"', 'endereço de banco com senha'],
    // o endereco direto do Supabase comeca com db., e senha de verdade pode ter $ no meio
    ['postgresql://postgres:' + 'S3nh4$Forte9' + '@db.abcdefghijklmnop.supabase.co:5432/postgres', 'endereço de banco com senha'],
    ['mongodb+srv://loja:' + 'S3nh4Forte9' + '@cluster0.ab1cd.mongodb.net/loja', 'endereço de banco com senha'],
    // acento e simbolo viram %XX no endereco, e senha pode comecar com $: nenhum dos dois e variavel (Codex comum)
    ['postgresql://app:' + '%C3%A1Abcd123' + '@db.acme.com:5432/app', 'endereço de banco com senha'],
    ['postgresql://app:' + '$Enh4Forte9' + '@db.acme.com:5432/app', 'endereço de banco com senha'],
    // o endereco interno do Render nao tem ponto, e o de fora se monta a partir dele; o driver no nome e comum em Python
    ['postgres://app:' + 'S3nh4Forte9' + '@dpg-ab1cd2ef3-a/loja', 'endereço de banco com senha'],
    ['postgresql+psycopg2://app:' + 'S3nh4Forte9' + '@db.acme.com/loja', 'endereço de banco com senha'],
  ]
  for (const [linha, tipo] of iscas) assert.equal(caraDeChave(linha), tipo, `isca sem o tipo certo: ${tipo}`)
})

// Achados da vistoria do Conselho lendo este detector (2026-12-30). Formatos conferidos no mesmo dia: docs.github.com (ghu_, ghr_ e o
// ghs_ novo, com o numero do app na frente), a URL da API do Telegram e developers.mercadolivre.com.br (o TG-, que renova o acesso)
test('5.116: token do jeito que aparece em codigo de verdade: na URL, em camelCase, com sufixo e depois de um hash', () => {
  const longa = 'aB3dE5fG7h'.repeat(7)
  for (const [linha, tipo] of [
    ['gh' + 'u_' + 'aB3d'.repeat(9), 'token do GitHub'], ['gh' + 'r_' + 'aB3d'.repeat(9), 'token do GitHub'], ['gh' + 's_123456_eyJ' + 'aB3d'.repeat(9) + '.x.y', 'token do GitHub'],
    ['fetch("https://api.telegram.org/bot' + '123456789:A' + 'aB3dE'.repeat(7).slice(1) + '/sendMessage")', 'token do Telegram'],
    ['TG-' + '5b9032b4e23464aed1f959f' + '-1234567', 'token do Mercado Livre'],
    ['const access' + 'Token = "' + longa + '"', 'token ou chave colada'], ['api' + 'Key: "' + longa + '",', 'token ou chave colada'],
    ['API_' + 'KEY_PROD=' + longa, 'token ou chave colada'], ['SEGREDO_CLIENTE=' + longa, 'token ou chave colada'],
    ['headers: { api' + 'key: "' + longa + '" }', 'token ou chave colada'], ['guardar' + 'Token("' + longa + '")', 'token ou chave colada'],
    [JSON.stringify({ key: 'a1b2c3d4e5f60718'.repeat(4), token: longa }), 'token ou chave colada'],
    // codigo minificado tem tudo numa linha so: a imagem e o Pix nao escondem a chave que esta do lado (Codex comum)
    ['const secret="' + longa + '";const icone="data:image/png;base64,AAAA"', 'token ou chave colada'], ['icone="data:image/png;base64,AAAA";secret="' + longa + '"', 'token ou chave colada'],
    ['pix: 00020126580014br.gov.bcb.pix0136a1b2c3d4-e5f6 token: ' + longa, 'token ou chave colada'],
  ]) assert.equal(caraDeChave(linha), tipo, `isca sem o tipo certo: ${tipo}, ${linha.slice(0, 14)}`)
})

test('5.116: exemplo de documentacao, banco local, variavel e chave publica passam limpos', () => {
  for (const linha of [
    'STRIPE_WEBHOOK_' + 'SECRET=whsec_...',
    'STRIPE_WEBHOOK_' + 'SECRET=whsec_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    'a secreta comeca com sb_secret_ e a publicavel com sb_publishable_',
    'const k = "sb_publish' + 'able_' + 'aB3d_-'.repeat(5) + '"',
    'const publica = createClient(url, "' + jwtDe('anon') + '")',
    'postgresql://postgres:postgres@localhost:5432/postgres',
    'postgresql://postgres:S3nh4Forte9@127.0.0.1:54322/postgres',
    'postgresql://usuario:senha@host:5432/banco',
    // endereco sem ponto so existe dentro do computador ou do Docker (Conselho, 2026-12-30)
    'postgres://app:S3nh4Forte9@db:5432/loja',
    'postgres://postgres:S3nh4Forte9@supabase-db:5432/postgres',
    'DATABASE_URL=postgres://app:$DB_PASSWORD@aws-0-sa-east-1.pooler.supabase.com:6543/postgres',
    'psql postgres://app:$senha_do_banco@db.acme.com/app',
    'set URL=postgres://app:%DB_PASSWORD%@db.acme.com/app',
    'url = "postgres://app:%s@db.acme.com/app" % senha',
    'url = "postgres://app:%(senha)s@db.acme.com/app"',
    'mysql://loja:<senha>@mysql.hospedagem.com.br/loja',
    'postgresql://postgres.abc:[YOUR-PASSWORD]@aws-0-sa-east-1.pooler.supabase.com:6543/postgres',
    'const url = `postgresql://${usuario}:${senha}@${host}/loja`',
    'https://exemplo.com.br/agenda:hoje@salao',
    'postgres://app:S3nh4Forte9@host.docker.internal:5432/loja',
    // feitas pra ficar no codigo do site: a anon do Supabase e a publicavel do Stripe, com o nome de sempre
    'NEXT_PUBLIC_SUPABASE_ANON_' + 'KEY=' + jwtDe('anon'),
    'Authorization: Bearer ' + jwtDe('anon'),
    'NEXT_PUBLIC_STRIPE_PUBLISHABLE_' + 'KEY=pk_' + 'live_' + 'aB3dE5fG7h'.repeat(10),
    // nome de foto de produto e o "Key" que cai por acaso num link de anuncio (visto num arquivo de verdade)
    '![Chaveiro do Goku](fotos/Chaveiro_Goku_Super_Saiyajin_Metal_Colecionavel_Anime_2024_Novo_Lacrado.jpg)',
    'monkey: Luffy_Gear_5_Action_Figure_One_Piece_Edicao_Limitada_2024_Original_Lacrado',
    '[Kit](https://click1.exemplo.com.br/count?a=aB3dE5%2BQnWGKey%2FBhX%2B' + 'aB3dE5fG7h'.repeat(7) + '%3D)',
    'a secretária mandou: ' + 'aB3dE5fG7h'.repeat(7),
    // a imagem embutida e o codigo Pix sao publicos, com o nome do dono no meio e tudo
    'key: data:image/png;base64,iVBORw0KGgo/' + 'aB3dE5fG7h'.repeat(7) + '+' + 'aB3dE5fG7h'.repeat(7),
    'chave: 00020126580014br.gov.bcb.pix0136a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d5204000053039865802BR5913Doce da Ana6008SaoPaulo62' + 'aB3dE5fG7h'.repeat(6) + '6304ABCD',
    // classe do SpinKit: comeca igual a chave de API
    '.sk-loading-spinner-container { color: red }',
  ]) assert.equal(caraDeChave(linha), null, `falso positivo: ${linha.slice(0, 60)}`)
})

// A excecao do Pix e da imagem perdeu a maiuscula na reescrita da 5.116, e a pagina com o Pix da loja ficava fora do backup
test('5.117: codigo Pix e imagem embutida em maiuscula passam limpos', () => {
  const longa = 'aB3dE5fG7h'.repeat(7)
  const pix = '00020126580014BR.GOV.BCB.PIX0136a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d5204000053039865802BR5913DOCE DA ANA6009SAO PAULO62070503***6304ABCD'
  for (const linha of [
    'chave pix: ' + pix,
    '{"chavePix":"' + pix + '"}',
    'key: data:image/png;BASE64,iVBORw0KGgo/' + longa + '+' + longa,
  ]) {
    assert.equal(caraDeChave(linha), null, `falso positivo: ${linha.slice(0, 60)}`)
    // canario: sem o nome do Pix e da imagem a mesma linha casa, entao quem a deixou passar foi a excecao
    assert.equal(caraDeChave(linha.replace('GOV', 'XXX').replace('BASE64', 'BASE32')), 'token ou chave colada', `canario: ${linha.slice(0, 60)}`)
  }
})

// 5.118: a chave do Google criada no AI Studio desde 2026-05-28 trocou o AIza por AQ.Ab8R e passava solta na linha. Formato pelo
// varredor do proprio Google (github.com/google/osv-scalibr, veles/secrets/gcpexpressmode/detector.go, 2026-12-30): mais 46
test('5.118: chave nova do Google solta na linha e segurada; texto, nome de arquivo, hash e imagem com AQ passam', () => {
  const corpo = 'N6' + 'aB3d_-'.repeat(7) + 'xY', nova = 'AQ' + '.Ab8R' + corpo
  assert.equal(corpo.length, 46, 'canario: a isca tem o tamanho que o Google publica')
  for (const linha of [
    nova,
    'a Ana mandou esta aqui: ' + nova + ', guarda pra mim',
    '- ' + nova + '.',
    'GEMINI_API_KEY=' + nova,
    '"x-goog-api-key": "' + nova + '",',
    'https://generativelanguage.googleapis.com/v1beta/models?key=' + nova,
    // a velha continua valendo
    'AI' + 'za' + 'aB3d_'.repeat(7),
  ]) assert.equal(caraDeChave(linha), 'chave do Google', `passou: ${linha.slice(0, 24)}`)
  for (const linha of [
    'AQ. e a sigla de agua quente na planta do banheiro',
    'Perguntas em FAQ.' + 'aB3dE5fG7h'.repeat(5),
    'comeca com AQ.Ab8R e segue ate o fim',
    'GEMINI_API' + '_KEY=AQ.Ab8RN6...',
    'fotos/AQ.Abertura_da_Loja_Nova_do_Centro_com_Desconto_de_Inauguracao_2026_Final.jpg',
    'planilhas/AQ.Relatorio-de-Vendas-da-Loja-do-Centro-2026-12-30-Versao-Final-Revisada-2.xlsx',
    'AQ.' + 'a1b2c3d4e5f60718'.repeat(4),
    'data:image/png;base64,iVBORw0KGgoAQAb8R' + corpo + corpo,
    // o ponto que separa as partes de um login: a de antes pode terminar em AQ
    'eyJhbGciOiJIUzI1NiJ' + 'AQ' + '.' + 'eyJzdWIiOiIx' + corpo,
  ]) assert.equal(caraDeChave(linha), null, `falso positivo: ${linha.slice(0, 60)}`)
  const dir = mkdtempSync(join(tmpdir(), 'auto-sync-google-'))
  try {
    git(dir, 'init', '-q', '-b', 'main')
    configurar(dir)
    writeFileSync(join(dir, 'anotado.md'), 'reuniao de hoje\n' + nova + '\n')
    writeFileSync(join(dir, 'nota.md'), 'a sigla AQ. fica na planta\n')
    git(dir, 'add', 'anotado.md', 'nota.md')
    assert.deepEqual(conferirPreparados(dir), [{ rel: 'anotado.md', motivo: 'tem cara de chave do Google' }])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// Conselho, 2026-12-30: a chave publica antes da secreta, ou o banco local antes do de verdade, escondia a segunda
test('5.118: token novo da Cloudflare solto na linha e segurado, e nome parecido passa', () => {
  const corpo = 'aB3dE5fG7h'.repeat(4) + '1a2b3c4d'
  for (const inicio of ['cfk_', 'cfut_', 'cfat_']) assert.equal(caraDeChave(`anotei: ${inicio}${corpo}`), 'token da Cloudflare', inicio)
  for (const passa of ['cfat_resumo_do_mes.md', `cfx_${corpo}`, 'ver cfut_ na documentação']) assert.equal(caraDeChave(passa), null, passa)
})

test('5.116: a chave que nao e a primeira da linha tambem conta', () => {
  const real = 'postgres' + 'ql://postgres.abcdef:' + 'S3nh4Forte9' + '@aws-0-sa-east-1.pooler.supabase.com:6543/postgres'
  for (const [linha, tipo] of [
    ['const publica = "' + jwtDe('anon') + '", secreta = "' + jwtDe('service_role') + '"', 'chave secreta do Supabase'],
    ['url: local ? "postgresql://postgres:postgres@localhost:5432/postgres" : "' + real + '"', 'endereço de banco com senha'],
  ]) assert.equal(caraDeChave(linha), tipo, 'a segunda da linha passou: ' + tipo)
})

test('5.116: texto em UTF-16, que o PowerShell antigo grava com ">", e varrido como texto', () => {
  const dir = mkdtempSync(join(tmpdir(), 'auto-sync-utf16-'))
  try {
    git(dir, 'init', '-q', '-b', 'main')
    configurar(dir)
    writeFileSync(join(dir, 'chave.txt'), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('chave = sk-' + 'Ab1'.repeat(10), 'utf16le')]))
    writeFileSync(join(dir, 'foto.bin'), Buffer.from([0x89, 0x50, 0, 0, 1]))
    git(dir, 'add', 'chave.txt', 'foto.bin')
    assert.deepEqual(conferirPreparados(dir), [{ rel: 'chave.txt', motivo: 'tem cara de chave de API' }])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('conferir: login salvo em json com cookie fica fora do backup', () => {
  const dir = mkdtempSync(join(tmpdir(), 'auto-sync-login-'))
  try {
    git(dir, 'init', '-q', '-b', 'main')
    configurar(dir)
    mkdirSync(join(dir, 'dados'))
    const login = ['{', '  "coo' + 'kies": [', '    { "name": "sid", "value": "abc", "domain": ".loja.com" }', '  ],', '  "origins": []', '}', ''].join('\n')
    writeFileSync(join(dir, 'dados', 'login.json'), login)
    writeFileSync(join(dir, 'nota.md'), 'normal\n')
    git(dir, 'add', 'dados/login.json', 'nota.md')
    assert.deepEqual(conferirPreparados(dir), [{ rel: 'dados/login.json', motivo: 'tem cara de cookie de navegador' }])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('arquivo acima do limite fica fora do backup e o recado diz o tamanho', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'video-cru.pdf'), 'x'.repeat(2048))
    writeFileSync(join(r.a, 'leve.md'), 'ok\n')
    assert.equal(autoSync(r.a, AGORA, { limiteBytes: 1024 }), 'enviado')
    assert.ok(temNoRemoto(r, 'leve.md'))
    assert.ok(!temNoRemoto(r, 'video-cru.pdf'))
    const texto = readFileSync(join(r.a, '_memoria', 'recados', '2026-10-05-dono-auto-sync-segurou.md'), 'utf8')
    assert.match(texto, /- video-cru\.pdf: passa de /)
    // 5.49 (bloco C, 2026-11-03): a regra do arquivo grande no formato das travas
    assert.match(texto, /Barrada pela trava auto-sync, regra arquivo-grande: /)
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('segunda rodada ao mesmo tempo sai quieta; trava esquecida ha mais de 10 minutos e liberada', () => {
  const r = montar()
  try {
    const trava = join(git(r.a, 'rev-parse', '--absolute-git-dir'), 'sabinos-auto-sync.trava')
    mkdirSync(trava)
    writeFileSync(join(r.a, 'x.md'), 'x\n')
    assert.equal(autoSync(r.a, new Date()), 'ocupado')
    assert.equal(git(r.a, 'status', '--porcelain', 'x.md'), '?? x.md', 'nao mexeu em nada')
    assert.equal(autoSync(r.a, new Date(Date.now() + 11 * 60 * 1000)), 'enviado')
    assert.ok(!existsSync(trava), 'a rodada solta a trava no fim')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('sem internet: quieto no primeiro dia, aviso depois de 24h, e tudo sobe quando a rede volta', () => {
  const r = montar()
  try {
    const url = git(r.a, 'remote', 'get-url', 'origin')
    git(r.a, 'remote', 'set-url', 'origin', 'http://127.0.0.1:9/nada.git')
    writeFileSync(join(r.a, 'x.md'), 'x\n')
    assert.equal(autoSync(r.a, AGORA), 'sem-internet')
    assert.ok(!existsSync(join(r.a, '.backup-falhou')), 'queda curta nao alarma')
    assert.equal(autoSync(r.a, new Date(2026, 9, 6, 23, 0)), 'falhou')
    assert.match(readFileSync(join(r.a, '.backup-falhou'), 'utf8'), /mais de um dia[\s\S]*sobe sozinho/)
    git(r.a, 'remote', 'set-url', 'origin', url)
    assert.equal(autoSync(r.a, new Date(2026, 9, 6, 23, 5)), 'enviado')
    assert.ok(temNoRemoto(r, 'x.md'))
    assert.ok(!existsSync(join(r.a, '.backup-falhou')))
    assert.ok(!existsSync(join(git(r.a, 'rev-parse', '--absolute-git-dir'), 'sabinos-sem-internet-desde')))
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('arquivo ja rastreado segurado nao trava o puxar quando o outro lado mandou antes', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'cfg.md'), 'ok\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    writeFileSync(join(r.b, 'b.md'), 'do notebook\n')
    assert.match(autoSync(r.b, AGORA), /enviado$/)
    writeFileSync(join(r.a, 'cfg.md'), `ok\nchave = ${CHAVE_FALSA}\n`)
    writeFileSync(join(r.a, 'a.md'), 'do dono\n')
    assert.equal(autoSync(r.a, AGORA), 'puxado-e-enviado')
    assert.equal(doRemoto(r, 'a.md'), 'do dono\n')
    assert.equal(doRemoto(r, 'b.md'), 'do notebook\n')
    assert.doesNotMatch(doRemoto(r, 'cfg.md'), /sk-/, 'a chave nao subiu')
    assert.match(readFileSync(join(r.a, 'cfg.md'), 'utf8'), /chave = sk-/, 'e continua no disco')
    assert.equal(git(r.a, 'stash', 'list'), '', 'nada esquecido no stash')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('arquivo segurado que o outro lado tambem mudou: para como conflito, sem marca dentro do arquivo', () => {
  const r = montar()
  try {
    writeFileSync(join(r.b, 'notas.md'), 'linha 1 do notebook\n')
    assert.equal(autoSync(r.b, AGORA), 'enviado')
    writeFileSync(join(r.a, 'notas.md'), `linha 1 chave = ${CHAVE_FALSA}\n`)
    writeFileSync(join(r.a, 'a.md'), 'do dono\n')
    assert.equal(autoSync(r.a, AGORA), 'parado')
    assert.equal(readFileSync(join(r.a, 'notas.md'), 'utf8'), `linha 1 chave = ${CHAVE_FALSA}\n`, 'arquivo intacto, sem <<<<<<<')
    assert.equal(git(r.a, 'stash', 'list'), '')
    assert.equal(doRemoto(r, 'notas.md'), 'linha 1 do notebook\n')
    assert.deepEqual(readdirSync(join(r.a, '_memoria', 'recados')).sort(),
      ['2026-10-05-dono-auto-sync-parado.md', '2026-10-05-dono-auto-sync-segurou.md'])
    assert.match(readFileSync(join(r.a, '.backup-falhou'), 'utf8'), /notas\.md, que está segurado/)
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('chave dentro de _memoria/recados tambem fica fora', () => {
  const r = montar()
  try {
    mkdirSync(join(r.a, '_memoria', 'recados'), { recursive: true })
    writeFileSync(join(r.a, '_memoria', 'recados', 'nota.md'), `${CHAVE_FALSA}\n`)
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.ok(temNoRemoto(r, '_memoria/recados/2026-10-05-dono-auto-sync-segurou.md'), 'canario: o recado subiu')
    assert.ok(!temNoRemoto(r, '_memoria/recados/nota.md'))
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('nome que comeca com espaco nao escapa da varredura', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, ' chave.txt'), `${CHAVE_FALSA}\n`)
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.ok(!temNoRemoto(r, ' chave.txt'))
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('mensagem do git escolhe o texto: rede, login ou outro', () => {
  assert.ok(semInternet('error: RPC failed; curl 56 Recv failure: Connection was reset'))
  assert.ok(!semInternet('spawnSync git ETIMEDOUT'), 'push lento que estoura o tempo nao e falta de rede')
  assert.ok(semLogin('remote: Repository not found.\nfatal: repository \'https://github.com/a/b.git/\' not found'))
  assert.ok(semInternet('fatal: unable to access \'https://github.com/a/b.git/\': Could not resolve host: github.com'))
  assert.ok(semInternet('fatal: unable to access \'http://127.0.0.1:9/\': Failed to connect to 127.0.0.1 port 9 after 2 ms'))
  assert.ok(semLogin('remote: Invalid username or password.\nfatal: Authentication failed for \'https://github.com/a/b.git/\''))
  assert.ok(semLogin('fatal: could not read Username for \'https://github.com\': terminal prompts disabled'))
  assert.ok(!semInternet('fatal: Authentication failed'), 'login nao vira rede')
  assert.ok(!semLogin('fatal: \'/x/sumiu.git\' does not appear to be a git repository') && !semInternet('fatal: \'/x/sumiu.git\' does not appear to be a git repository'))
})

test('lerOrigem: uma palavra, sem acento, minuscula; sem arquivo ou vazio vira dono', () => {
  const dir = mkdtempSync(join(tmpdir(), 'auto-sync-'))
  try {
    assert.equal(lerOrigem(dir), 'dono')
    writeFileSync(join(dir, '.origem'), 'Escritório Centro\r\n')
    assert.equal(lerOrigem(dir), 'escritorio')
    writeFileSync(join(dir, '.origem'), '  \n')
    assert.equal(lerOrigem(dir), 'dono')
    writeFileSync(join(dir, '.origem'), '../../x')
    assert.equal(lerOrigem(dir), 'x', 'nunca vira caminho')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('carimbo usa o fuso local', () => {
  assert.deepEqual(carimbo(AGORA), { dia: '2026-10-05', hora: '22:07' })
})

test('rodado como hook: sai com codigo 0 mesmo fora de repositorio', () => {
  const dir = mkdtempSync(join(tmpdir(), 'auto-sync-'))
  try {
    const r = spawnSync(process.execPath, [SCRIPT], { cwd: dir, env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, input: '{}', encoding: 'utf8' })
    assert.equal(r.status, 0)
    assert.equal(r.stderr, '')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// 5.54 (A2, achado 12): na sessao na nuvem o Claude Code poe CLAUDE_CODE_REMOTE=true e o Stop roda
// numa copia do repositorio fora do computador do aluno; o backup sai 0 sem commitar, o --conferir segue
test('sessao na nuvem (CLAUDE_CODE_REMOTE=true): o hook sai 0 e nao commita; o --conferir segue', () => {
  const r = montar()
  try {
    const semNuvem = { ...process.env, CLAUDE_PROJECT_DIR: r.a }
    delete semNuvem.CLAUDE_CODE_REMOTE
    const nuvem = { ...semNuvem, CLAUDE_CODE_REMOTE: 'true' }
    writeFileSync(join(r.a, 'novo.md'), 'feito na nuvem\n')
    const antes = git(r.a, 'rev-parse', 'HEAD')
    const s = spawnSync(process.execPath, [SCRIPT], { cwd: r.a, env: nuvem, input: '{}', encoding: 'utf8' })
    assert.equal(s.status, 0, s.stderr)
    assert.equal(git(r.a, 'rev-parse', 'HEAD'), antes, 'na nuvem nada se commita')
    assert.equal(git(r.a, 'status', '--porcelain'), '?? novo.md', 'o arquivo novo fica onde estava')
    assert.ok(!temNoRemoto(r, 'novo.md'), 'na nuvem nada sobe')
    const c = spawnSync(process.execPath, [SCRIPT, '--conferir'], { cwd: r.a, env: nuvem, encoding: 'utf8' })
    assert.equal(c.status, 0, c.stderr)
    assert.deepEqual(JSON.parse(c.stdout), [], 'o --conferir roda na nuvem e devolve a lista')
    // canario: sem a variavel o mesmo hook commita e sobe
    const l = spawnSync(process.execPath, [SCRIPT], { cwd: r.a, env: semNuvem, input: '{}', encoding: 'utf8' })
    assert.equal(l.status, 0, l.stderr)
    assert.notEqual(git(r.a, 'rev-parse', 'HEAD'), antes, 'canario: sem a variavel o hook commita')
    assert.ok(temNoRemoto(r, 'novo.md'), 'canario: sem a variavel o arquivo sobe')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

// rodada 5.20 (decisao 9, N37): pela juncao ou link ate a pasta do hook, o auto-sync roda igual
// ao caminho real. A opcao errada mostra o recado e sai 3 so quando o corpo roda; com a guarda
// velha, pela juncao, saia 0 calado
test('pela juncao ou link ate a pasta do hook, o auto-sync roda igual ao caminho real', () => {
  const dir = mkdtempSync(join(tmpdir(), 'auto-sync-juncao-'))
  try {
    const real = join(dir, 'real')
    const ponte = join(dir, 'ponte')
    mkdirSync(real)
    copyFileSync(SCRIPT, join(real, 'auto-sync.mjs'))
    // 'junction' vira juncao no Windows (a mesma do mklink /J) e e ignorado no Mac e no Linux
    symlinkSync(real, ponte, 'junction')
    for (const pasta of [real, ponte]) {
      const r = spawnSync(process.execPath, [join(pasta, 'auto-sync.mjs'), '--conferi'], {
        cwd: dir, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
      })
      assert.equal(r.status, 3, `por ${pasta === real ? 'caminho real' : 'juncao'}: saida ${r.status}`)
      assert.match(r.stderr, /opcao desconhecida/)
    }
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// 5.54 (A3, achado 20): o --idade diz quanto o backup esta atrasado, sem rede e sem commit
const DIA_MS = 24 * 60 * 60 * 1000
const retrato = dir => [git(dir, 'status', '--porcelain', '--untracked-files=all'), git(dir, 'rev-parse', 'HEAD')].join('|')

test('idade: limpo e em dia da "em dia", com a data do ultimo envio', () => {
  const r = montar()
  try {
    const i = idadeBackup(r.a, new Date())
    assert.ok(i.linha.length > 0, 'canario: a linha veio')
    assert.match(i.linha, /^Backup em dia/)
    assert.match(i.linha, /último envio \d{4}-\d{2}-\d{2} \d{2}:\d{2}/)
    assert.equal(i.foraDoBackup, 0)
    assert.equal(i.semSubir, 0)
    assert.equal(i.vermelho, false)
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('idade: arquivo novo e arquivo mudado dao a contagem e nada se commita', () => {
  const r = montar()
  try {
    mkdirSync(join(r.a, 'pasta'))
    writeFileSync(join(r.a, 'pasta', 'novo.md'), 'novo\n')
    writeFileSync(join(r.a, 'notas.md'), 'linha 1\nmudou\n')
    const antes = retrato(r.a)
    assert.match(antes, /pasta\/novo\.md/, 'canario: o retrato ve o arquivo novo')
    const i = idadeBackup(r.a, new Date())
    assert.equal(i.foraDoBackup, 2)
    assert.match(i.linha, /2 arquivos fora do backup/)
    assert.equal(i.vermelho, false, 'mexido agora: o Stop manda no fim da resposta')
    assert.equal(retrato(r.a), antes, 'nada commitado nem preparado')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('idade: commit sem push da a contagem e fica vermelho', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'notas.md'), 'linha 1\nlocal\n')
    git(r.a, 'commit', '-q', '-am', 'so local')
    const i = idadeBackup(r.a, new Date())
    assert.equal(i.semSubir, 1)
    assert.match(i.linha, /1 commit sem subir/)
    assert.equal(i.vermelho, true)
    assert.match(i.linha, /^Backup vermelho/)
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('idade: sem remoto diz "só neste computador"', () => {
  const dir = mkdtempSync(join(tmpdir(), 'auto-sync-'))
  try {
    git(dir, 'init', '-q')
    writeFileSync(join(dir, 'x.md'), 'x\n')
    const i = idadeBackup(dir, new Date())
    assert.match(i.linha, /só neste computador/)
    assert.equal(i.vermelho, true)
    assert.equal(git(dir, 'status', '--porcelain'), '?? x.md', 'nada commitado')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('idade: com o agora fixo, arquivo sujo logo abaixo de 1 dia nao fica vermelho e logo acima fica', () => {
  const r = montar()
  try {
    const arq = join(r.a, 'notas.md')
    writeFileSync(arq, 'linha 1\nsujo\n')
    const abaixo = new Date(AGORA.getTime() - DIA_MS + 60000)
    utimesSync(arq, abaixo, abaixo)
    const i1 = idadeBackup(r.a, AGORA)
    assert.equal(i1.foraDoBackup, 1, 'canario: o arquivo sujo foi visto')
    assert.equal(i1.vermelho, false, i1.linha)
    assert.match(i1.linha, /^Backup pendente/)
    const acima = new Date(AGORA.getTime() - DIA_MS - 60000)
    utimesSync(arq, acima, acima)
    const i2 = idadeBackup(r.a, AGORA)
    assert.equal(i2.vermelho, true, i2.linha)
    assert.match(i2.linha, /^Backup vermelho/)
    assert.match(i2.linha, /há 1 dia/)
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('idade: so arquivo apagado usa a data do commit do HEAD e fica vermelho depois de 1 dia', () => {
  const r = montar()
  try {
    rmSync(join(r.a, 'notas.md'))
    assert.match(git(r.a, 'status', '--porcelain'), /^D notas\.md$/, 'canario: o git ve o apagado')
    const agora = idadeBackup(r.a, new Date())
    assert.equal(agora.foraDoBackup, 1)
    assert.match(agora.linha, /^Backup pendente: 1 arquivo apagado fora do backup, último commit há menos de 1 hora/)
    assert.doesNotMatch(agora.linha, /mexido/)
    assert.equal(agora.vermelho, false, agora.linha)
    const depois = idadeBackup(r.a, new Date(Date.now() + 3 * DIA_MS))
    assert.equal(depois.vermelho, true, depois.linha)
    assert.match(depois.linha, /^Backup vermelho: 1 arquivo apagado fora do backup, último commit há 3 dias/)
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('idade: remoto configurado sem nenhum commit nao da "em dia"', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'auto-sync-'))
  try {
    const remoto = join(raiz, 'remoto.git')
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remoto])
    const dir = join(raiz, 'a')
    mkdirSync(dir)
    git(dir, 'init', '-q', '-b', 'main')
    git(dir, 'remote', 'add', 'origin', remoto)
    const i = idadeBackup(dir, new Date())
    assert.ok(i.linha.length > 0, 'canario: a linha veio')
    assert.equal(i.vermelho, true, i.linha)
    assert.match(i.linha, /^Backup vermelho: nada enviado ainda\.$/)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('idade: git status que falha da vermelho, nunca "em dia"', () => {
  const r = montar()
  const antes = process.env.GIT_INDEX_FILE
  try {
    const canario = idadeBackup(r.a, new Date())
    assert.match(canario.linha, /^Backup em dia/, 'canario: sem a costura o repo esta em dia')
    // indice que nao e indice: o git status sai com erro e nao lista nada
    const falso = join(r.raiz, 'indice-falso.txt')
    writeFileSync(falso, 'isto nao e um indice do git\n')
    process.env.GIT_INDEX_FILE = falso
    assert.notEqual(spawnSync('git', ['-C', r.a, 'status', '--porcelain']).status, 0, 'canario: o git status falha mesmo')
    const i = idadeBackup(r.a, new Date())
    assert.equal(i.vermelho, true, i.linha)
    assert.match(i.linha, /^Backup vermelho: não deu pra conferir o que está fora do backup/)
  } finally {
    if (antes === undefined) delete process.env.GIT_INDEX_FILE
    else process.env.GIT_INDEX_FILE = antes
    rmSync(r.raiz, { recursive: true, force: true })
  }
})

test('--idade [pasta] pela linha de comando: imprime a linha, sai 0 e nao commita; a opcao errada cita as duas', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'novo.md'), 'novo\n')
    const antes = retrato(r.a)
    const s = spawnSync(process.execPath, [SCRIPT, '--idade', r.a], { cwd: r.raiz, env: { ...process.env, CLAUDE_PROJECT_DIR: r.raiz }, encoding: 'utf8' })
    assert.equal(s.status, 0, s.stderr)
    assert.match(s.stdout, /^Backup pendente: 1 arquivo fora do backup/)
    assert.equal(retrato(r.a), antes, 'o --idade nao commita')
    // sem a pasta vale a do projeto aberto
    const p = spawnSync(process.execPath, [SCRIPT, '--idade'], { cwd: r.raiz, env: { ...process.env, CLAUDE_PROJECT_DIR: r.a }, encoding: 'utf8' })
    assert.match(p.stdout, /1 arquivo fora do backup/)
    const e = spawnSync(process.execPath, [SCRIPT, '--idad'], { cwd: r.raiz, env: { ...process.env, CLAUDE_PROJECT_DIR: r.a }, encoding: 'utf8' })
    assert.equal(e.status, 3)
    assert.match(e.stderr, /--conferir/)
    assert.match(e.stderr, /--idade/)
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

// 5.59 (A): o .gitignore que nao barra o .env para o backup inteiro
const MOLDE_GI = fileURLToPath(new URL('../../.gitignore', import.meta.url))
const MAE_GI = fileURLToPath(new URL('../../../.gitignore', import.meta.url))

test('sem .gitignore que barra o .env nada sobe: sem arquivo e com !.env no fim do molde', () => {
  const casos = [
    ['sem .gitignore', null, /deixou de barrar \.env e \.env\.local/],
    ['molde com !.env no fim', readFileSync(MOLDE_GI, 'utf8') + '\n!.env\n', /deixou de barrar \.env \(/],
  ]
  for (const [nome, gi, recado] of casos) {
    const r = montar()
    try {
      if (gi === null) rmSync(join(r.a, '.gitignore'))
      else writeFileSync(join(r.a, '.gitignore'), gi)
      writeFileSync(join(r.a, '.env'), 'OPENAI_API_KEY=' + CHAVE_FALSA + '\n')
      writeFileSync(join(r.a, 'notas.md'), 'linha 1\nlinha 2\n')
      const local = git(r.a, 'rev-parse', 'HEAD')
      const remoto = git(r.a, 'rev-parse', 'origin/main')
      assert.equal(autoSync(r.a, AGORA), 'sem-gitignore', nome)
      assert.equal(git(r.a, 'rev-parse', 'HEAD'), local, `${nome}: nenhum commit novo`)
      assert.equal(execFileSync('git', ['--git-dir', r.remoto, 'rev-parse', 'main'], { encoding: 'utf8' }).trim(), remoto, `${nome}: o remoto nao mudou`)
      assert.equal(git(r.a, 'diff', '--cached', '--name-only'), '', `${nome}: nada preparado`)
      const aviso = readFileSync(join(r.a, '.backup-falhou'), 'utf8')
      assert.match(aviso, recado, nome)
      assert.match(aviso, /nada foi enviado/)
      // canario: com o .gitignore de volta, o mesmo projeto manda e o .env fica de fora
      writeFileSync(join(r.a, '.gitignore'), GI_BASE)
      assert.equal(autoSync(r.a, AGORA), 'enviado', `${nome}: com o .gitignore certo sobe`)
      assert.ok(temNoRemoto(r, 'notas.md') && !temNoRemoto(r, '.env'), nome)
      assert.ok(!existsSync(join(r.a, '.backup-falhou')), 'o envio que deu certo apaga o aviso')
    } finally { rmSync(r.raiz, { recursive: true, force: true }) }
  }
})

test('.env ja rastreado e mudado: o resto sobe e o .env fica segurado, com a regra arquivo-de-chave', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, '.env'), 'A=1\n')
    git(r.a, 'add', '-f', '.env')
    git(r.a, 'commit', '-q', '-m', 'env rastreado')
    git(r.a, 'push', '-q')
    writeFileSync(join(r.a, '.env'), 'OPENAI_API_KEY=' + CHAVE_FALSA + '\n')
    writeFileSync(join(r.a, 'notas.md'), 'linha 1\nlinha 2\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.equal(doRemoto(r, 'notas.md'), 'linha 1\nlinha 2\n', 'o resto subiu')
    assert.equal(doRemoto(r, '.env'), 'A=1\n', 'a mudanca do .env nao subiu')
    const texto = readFileSync(join(r.a, '_memoria', 'recados', '2026-10-05-dono-auto-sync-segurou.md'), 'utf8')
    assert.match(texto, /regra arquivo-de-chave:/)
    assert.match(texto, /- \.env: é o arquivo das chaves \(\.env\)/)
    assert.match(texto, /Arquivo das chaves \(`\.env`\): ele nunca vai pro backup/)
    assert.equal(readFileSync(join(r.a, '.env'), 'utf8'), 'OPENAI_API_KEY=' + CHAVE_FALSA + '\n', 'o arquivo continua no disco, intacto')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

// 5.100 (D10 b): com o .gitignore mexido, o dado do banco do /extrato e segurado pelo caminho, sem ler
test('dado do banco em dados/extrato/ fica segurado mesmo sem a linha do .gitignore, com a regra dado-do-banco', () => {
  const r = montar()
  try {
    mkdirSync(join(r.a, 'dados', 'extrato', 'bruto'), { recursive: true })
    writeFileSync(join(r.a, 'dados', 'extrato', 'caderno.csv'), 'conta;centavos\nx;-1050\n')
    writeFileSync(join(r.a, 'dados', 'extrato', 'bruto', 'a.json'), '{"t":1}\n')
    mkdirSync(join(r.a, 'dados', 'extrato', 'conciliacao', 'entrada'), { recursive: true })
    writeFileSync(join(r.a, 'dados', 'extrato', 'conciliacao', 'previstos.csv'), 'id;centavos\nx;1\n')
    writeFileSync(join(r.a, 'dados', 'extrato', 'conciliacao', 'entrada', 'bling.json'), '{}\n')
    writeFileSync(join(r.a, 'dados', 'extratos-antigos.md'), 'pasta vizinha com nome parecido sobe\n')
    writeFileSync(join(r.a, 'notas.md'), 'linha 1\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.ok(temNoRemoto(r, 'notas.md') && temNoRemoto(r, 'dados/extratos-antigos.md'), 'canario: o resto subiu')
    assert.ok(!temNoRemoto(r, 'dados/extrato/caderno.csv'), 'o caderno nao subiu')
    assert.ok(!temNoRemoto(r, 'dados/extrato/bruto/a.json'), 'o bruto nao subiu')
    for (const x of ['previstos.csv', 'entrada/bling.json']) assert.ok(!temNoRemoto(r, `dados/extrato/conciliacao/${x}`), `a conciliacao nao subiu: ${x}`)
    const texto = readFileSync(join(r.a, '_memoria', 'recados', '2026-10-05-dono-auto-sync-segurou.md'), 'utf8')
    assert.match(texto, /regra dado-do-banco:/)
    assert.match(texto, /- dados\/extrato\/caderno\.csv: é dado do banco \(dados\/extrato\/\)/)
    assert.equal(readFileSync(join(r.a, 'dados', 'extrato', 'caderno.csv'), 'utf8'), 'conta;centavos\nx;-1050\n', 'o arquivo continua no disco, intacto')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

// 5.101 (Bloco D): dado de cliente se segura pelo caminho, sem ler, mesmo sem a linha do .gitignore: a pasta
// dados/privado/ e o arquivo exportado do WhatsApp em qualquer pasta, como arquivo ou como pasta descompactada
test('dado de cliente em dados/privado/ e conversa exportada do WhatsApp em qualquer pasta ficam segurados, com a regra dado-privado', () => {
  const r = montar()
  try {
    const arquivos = {
      'dados/privado/whatsapp/ana/linha-do-tempo.md': 'linha do tempo\n',
      'dados/privado/whatsapp/ana/cache/ab.json': '{"texto":"oi"}\n',
      'Conversa do WhatsApp com Ana.txt': 'conversa do Android\n',
      'clientes/Conversa do WhatsApp com Bia/Conversa do WhatsApp com Bia.txt': 'pasta descompactada\n',
      'clientes/Conversa do WhatsApp com Bia/IMG-20261201-WA0001.jpg': 'foto\n',
      'WhatsApp Chat - Caio/_chat.txt': 'conversa do iPhone\n',
      'baixados/_chat.txt': 'iPhone solto\n',
    }
    for (const [rel, txt] of Object.entries(arquivos)) {
      mkdirSync(join(r.a, ...rel.split('/').slice(0, -1)), { recursive: true })
      writeFileSync(join(r.a, ...rel.split('/')), txt)
    }
    writeFileSync(join(r.a, 'dados', 'privados-antigos.md'), 'pasta vizinha com nome parecido sobe\n')
    writeFileSync(join(r.a, 'clientes', 'conversa-com-bia.md'), 'nota com nome parecido sobe\n')
    writeFileSync(join(r.a, 'clientes', 'WhatsApp Chatbot.md'), 'nota com nome parecido sobe\n')
    writeFileSync(join(r.a, 'notas.md'), 'linha 1\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.ok(temNoRemoto(r, 'notas.md') && temNoRemoto(r, 'dados/privados-antigos.md') && temNoRemoto(r, 'clientes/conversa-com-bia.md') && temNoRemoto(r, 'clientes/WhatsApp Chatbot.md'), 'canario: o resto subiu')
    for (const rel of Object.keys(arquivos)) assert.ok(!temNoRemoto(r, rel), `${rel} nao subiu`)
    const texto = readFileSync(join(r.a, '_memoria', 'recados', '2026-10-05-dono-auto-sync-segurou.md'), 'utf8')
    assert.match(texto, /regra dado-privado:/)
    assert.match(texto, /- dados\/privado\/whatsapp\/ana\/linha-do-tempo\.md: é dado de cliente \(dados\/privado\/ ou conversa exportada do WhatsApp\)/)
    assert.match(texto, /- baixados\/_chat\.txt: é dado de cliente/)
    assert.match(texto, /Dado de cliente \(`dados\/privado\/` ou conversa exportada do WhatsApp\): ele nunca vai pro backup/)
    assert.equal(readFileSync(join(r.a, 'baixados', '_chat.txt'), 'utf8'), 'iPhone solto\n', 'o arquivo continua no disco, intacto')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('conferirPreparados segura o .env pelo nome exato; .envrc e .envio passam pela varredura', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, '.env'), 'X=1\n')
    writeFileSync(join(r.a, '.env.local'), 'Y=2\n')
    writeFileSync(join(r.a, '.env.example'), 'Z=exemplo\n')
    writeFileSync(join(r.a, '.envrc'), 'export OPENAI_API_KEY=' + CHAVE_FALSA + '\n')
    writeFileSync(join(r.a, '.envio.md'), 'lista de envio\n')
    mkdirSync(join(r.a, 'app', 'codigo'), { recursive: true })
    writeFileSync(join(r.a, 'app', 'codigo', '.env.local'), 'W=3\n')
    // .ENV e o mesmo arquivo que .env no Windows e no Mac: em outra pasta, pra caber junto
    mkdirSync(join(r.a, 'caixa'))
    writeFileSync(join(r.a, 'caixa', '.ENV'), 'SENHA=teste123\n')
    git(r.a, 'add', '-f', '.env', '.env.local', '.env.example', '.envrc', '.envio.md', 'app/codigo/.env.local', 'caixa/.ENV')
    const segurados = Object.fromEntries(conferirPreparados(r.a).map(s => [s.rel, s.motivo]))
    assert.deepEqual(segurados, {
      '.env': 'é o arquivo das chaves (.env)',
      '.env.local': 'é o arquivo das chaves (.env)',
      '.envrc': 'tem cara de chave de API',
      'app/codigo/.env.local': 'é o arquivo das chaves (.env)',
      'caixa/.ENV': 'é o arquivo das chaves (.env)',
    })
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('git que nao responde na conferencia do .env: nada sobe, falhou, e o aviso nao culpa o .gitignore', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'notas.md'), 'linha 1\nlinha 2\n')
    const local = git(r.a, 'rev-parse', 'HEAD')
    assert.equal(autoSync(r.a, AGORA, { conferirSegredo: () => ({ erro: 'fatal: quebrou' }) }), 'falhou')
    assert.equal(git(r.a, 'rev-parse', 'HEAD'), local, 'nenhum commit novo')
    assert.equal(git(r.a, 'diff', '--cached', '--name-only'), '', 'nada preparado')
    const aviso = readFileSync(join(r.a, '.backup-falhou'), 'utf8')
    assert.match(aviso, /O Git não respondeu na conferência/)
    assert.match(aviso, /fatal: quebrou/)
    assert.doesNotMatch(aviso, /deixou de barrar/)
    // canario: sem a conferencia injetada, o mesmo projeto manda
    assert.equal(autoSync(r.a, AGORA), 'enviado')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

test('lerCheckIgnore: 128 e erro, 1 e nenhum ignorado, 0 lista os ignorados', () => {
  assert.deepEqual(lerCheckIgnore({ status: 128, stdout: '', stderr: 'fatal: quebrou\n' }), { erro: 'fatal: quebrou' })
  assert.deepEqual(lerCheckIgnore({ status: 1, stdout: '' }), { faltam: SEGREDOS })
  assert.deepEqual(lerCheckIgnore({ status: 0, stdout: '.env\0' }), { faltam: ['.env.local'] })
  assert.deepEqual(lerCheckIgnore({ status: 0, stdout: '.env\0.env.local\0' }), { faltam: [] })
})

test('o .gitignore do molde e o da pasta-mae passam na conferencia do auto-sync', () => {
  for (const gi of [MOLDE_GI, MAE_GI]) {
    const dir = mkdtempSync(join(tmpdir(), 'auto-sync-gi-'))
    try {
      git(dir, 'init', '-q')
      configurar(dir)
      // canario: sem .gitignore a conferencia acusa
      assert.deepEqual(segredoForaDoBackup(dir), { faltam: SEGREDOS })
      copyFileSync(gi, join(dir, '.gitignore'))
      assert.deepEqual(segredoForaDoBackup(dir), { faltam: [] }, gi)
    } finally { rmSync(dir, { recursive: true, force: true }) }
  }
})

// 5.118: tres linhas do auto-sync que nenhum outro teste via cair. Aqui, e nao nos arquivos do backup que para, porque la cada teste a
// mais custa uma rodada inteira de mutante
test('5.118: arquivo que outro programa prende logo depois do add se confere pela copia', { skip: process.platform !== 'win32' && 'so o Windows prende arquivo aberto' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'auto-sync-preso-')), arq = join(dir, 'anotacoes.md')
  let preso
  try {
    git(dir, 'init', '-q')
    configurar(dir)
    writeFileSync(arq, `a chave: ${CHAVE_FALSA}\n`)
    // hora velha: arquivo do mesmo instante da lista o git le de novo, e preso ele contaria como mexido
    utimesSync(arq, new Date(2026, 8, 1), new Date(2026, 8, 1))
    git(dir, 'add', 'anotacoes.md')
    preso = spawn('powershell', ['-NoProfile', '-Command', "$f = [IO.File]::Open($env:ALVO, 'Open', 'ReadWrite', 'None'); 'preso'; Start-Sleep 60"], { env: { ...process.env, ALVO: arq }, stdio: ['ignore', 'pipe', 'ignore'] })
    await new Promise((pronto, falhou) => { preso.stdout.once('data', pronto); preso.once('close', () => falhou(new Error('canario: o arquivo nao ficou preso'))) })
    assert.throws(() => readFileSync(arq), /EBUSY|EPERM|EACCES/, 'canario: daqui ninguem le')
    assert.equal(git(dir, 'diff', '--name-only'), '', 'canario: pro git ele nao mudou')
    assert.deepEqual(conferirPreparados(dir), [{ rel: 'anotacoes.md', motivo: 'tem cara de chave de API' }])
  } finally {
    preso?.kill()
    rmSync(dir, { recursive: true, force: true, maxRetries: 50, retryDelay: 100 })
  }
})

test('5.118: arquivo que virou pasta com Git proprio conta uma vez so na idade do backup', () => {
  const r = montar(), pasta = join(r.a, 'notas.md')
  try {
    rmSync(pasta)
    mkdirSync(pasta)
    git(pasta, 'init', '-q', '-b', 'main')
    configurar(pasta)
    writeFileSync(join(pasta, 'tela.md'), 'x\n')
    git(pasta, 'add', 'tela.md')
    git(pasta, 'commit', '-q', '-m', 'x')
    git(r.a, 'add', 'notas.md')
    assert.match(git(r.a, 'ls-files', '-s', 'notas.md'), /^160000 /, 'canario: entrou como ponteiro')
    assert.equal(idadeBackup(r.a, AGORA).foraDoBackup, 1)
  } finally { rmSync(r.raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
})

// o aviso fala em copia que "ainda esta vindo": o git que baixa noutra janela segura a trava ate o fim, e sem ela ele nao fecha a lista
test('5.118: trazer o resto com a copia ainda vindo noutra janela nao tira a trava do git dela', () => {
  const r = montar(), c = join(r.raiz, 'c'), trava = join(c, '.git', 'index.lock')
  try {
    execFileSync('git', ['clone', '-q', '--no-checkout', r.remoto, c])
    writeFileSync(trava, '')
    const t = spawnSync(process.execPath, [SCRIPT, '--trazer', c], { cwd: tmpdir(), encoding: 'utf8' })
    assert.deepEqual([t.status, (t.stdout + t.stderr).trim()], [0, 'Tudo aqui'])
    assert.ok(existsSync(trava), 'a trava era do outro git')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})
