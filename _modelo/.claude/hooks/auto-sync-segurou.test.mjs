// 5.118: o que o backup segura com recado enquanto o resto sobe: pasta com Git proprio, arquivo grande ou de nome comprido, e o que
// chega do outro lado com o mesmo nome. Fora do auto-sync-parou.test.mjs porque cada mutante roda o arquivo inteiro
import { test } from 'node:test'
import assert from 'node:assert'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, realpathSync, rmSync, existsSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { autoSync, conferirPreparados, idadeBackup } from './auto-sync.mjs'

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

// pasta com Git proprio dentro do projeto, com um commit; e o cofre so dela, com tudo la
function comGitProprio(r, nome, arquivo) {
  const pasta = join(r.a, nome)
  mkdirSync(pasta)
  git(pasta, 'init', '-q', '-b', 'main')
  configurar(pasta)
  writeFileSync(join(pasta, arquivo), 'x\n')
  git(pasta, 'add', arquivo)
  git(pasta, 'commit', '-q', '-m', 'x')
  return pasta
}
function darCofre(r, pasta) {
  const cofre = join(r.raiz, 'cofre-dela.git')
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', cofre])
  git(pasta, 'remote', 'add', 'origin', cofre)
  git(pasta, 'push', '-q', '-u', 'origin', 'main')
}
const RECADO = join('_memoria', 'recados', '2026-10-05-dono-auto-sync-segurou.md')
const segurados = dir => existsSync(join(dir, RECADO)) ? readFileSync(join(dir, RECADO), 'utf8').split('\n').filter(l => l.startsWith('- ')) : []
const ehPonteiro = (dir, rel) => git(dir, 'ls-files', '-s', '--', rel).startsWith('160000 ')

const doRemoto = (r, arq) => execFileSync('git', ['--git-dir', r.remoto, 'show', `main:${arq}`], { encoding: 'utf8' })
const CHAVE_FALSA = 'sk-' + 'Ab1'.repeat(10)
const temNoRemoto = (r, arq) => spawnSync('git', ['--git-dir', r.remoto, 'cat-file', '-e', `main:${arq}`]).status === 0
const MOLDE_GI = fileURLToPath(new URL('../../.gitignore', import.meta.url))

const avisoDe = dir => readFileSync(join(dir, '.backup-falhou'), 'utf8')
// filtro obrigatorio que falha: o git recusa o arquivo em qualquer sistema, como faz com o que outro programa prende no Windows
function prender(dir, nomes) {
  git(dir, 'config', 'filter.preso.clean', 'false')
  git(dir, 'config', 'filter.preso.required', 'true')
  mkdirSync(join(dir, '.git', 'info'), { recursive: true })
  writeFileSync(join(dir, '.git', 'info', 'attributes'), nomes + ' filter=preso\n')
}
// O .gitignore do molde barra o recado: o add dele sai 1, e 128 quando o recado ja foi apagado. Isso e o normal, nunca backup parado
test('5.118: com o .gitignore do molde, o recado do arquivo segurado fica de fora e o resto sobe', () => {
  const r = montar()
  try {
    copyFileSync(MOLDE_GI, join(r.a, '.gitignore'))
    assert.match(git(r.a, 'check-ignore', '~$caixa.xlsx'), /caixa/, 'o arquivo que o Office cria com a planilha aberta fica de fora ja no molde')
    writeFileSync(join(r.a, 'config.md'), `chave = ${CHAVE_FALSA}\n`)
    writeFileSync(join(r.a, 'outro.md'), 'normal\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    const recado = '_memoria/recados/2026-10-05-dono-auto-sync-segurou.md'
    assert.ok(existsSync(join(r.a, recado)), 'canario: o recado foi escrito')
    assert.notEqual(spawnSync('git', ['-C', r.a, 'add', '--', recado]).status, 0, 'canario: o git recusa o recado ignorado')
    assert.ok(temNoRemoto(r, 'outro.md') && !temNoRemoto(r, 'config.md'))
    writeFileSync(join(r.a, 'config.md'), 'chave = no .env\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.ok(!existsSync(join(r.a, recado)), 'canario: resolvido, o recado saiu')
    assert.ok(temNoRemoto(r, 'config.md'))
    assert.ok(!existsSync(join(r.a, '.backup-falhou')))
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

const KB = 1024
test('5.118: a lista do que fica de fora passa do tamanho da linha de comando do Windows', () => {
  const r = montar()
  try {
    const nomes = Array.from({ length: 300 }, (_, i) => `video com acentuação ${String(i).padStart(3, '0')} ${'do produto '.repeat(11)}.mov`)
    assert.ok(nomes.join('').length > 40 * KB, 'canario: a lista passa dos 32 KB da linha de comando')
    for (const n of nomes) writeFileSync(join(r.a, n), Buffer.alloc(2 * KB, 'x'))
    writeFileSync(join(r.a, 'proposta.md'), 'novo\n')
    assert.equal(autoSync(r.a, AGORA, { limiteBytes: KB }), 'enviado')
    // uma pergunta so: uma por arquivo eram 300 git, e o teste inteiro passava de meio minuto
    const subiram = execFileSync('git', ['--git-dir', r.remoto, 'ls-tree', '--name-only', '-z', 'main'], { encoding: 'utf8' }).split('\0')
    assert.deepEqual([subiram.includes('proposta.md'), nomes.filter(n => subiram.includes(n)).length], [true, 0])
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

// o git lia o video de 4 GB inteiro a cada resposta pra depois tirar ele do envio
test('5.118: arquivo acima do limite nem e lido, e sai do envio mesmo que outra mao ja tenha preparado', () => {
  const r = montar()
  try {
    const lidos = join(r.raiz, 'lidos'), filtro = join(r.raiz, 'anota.mjs')
    writeFileSync(filtro, "import { appendFileSync, readFileSync, writeSync } from 'node:fs'\nappendFileSync(process.argv[2], process.argv[3] + ' ')\nwriteSync(1, readFileSync(0))\n")
    git(r.a, 'config', 'filter.anota.clean', [process.execPath, filtro, lidos].map(p => `"${p.replaceAll(sep, '/')}"`).join(' ') + ' %f')
    mkdirSync(join(r.a, '.git', 'info'), { recursive: true })
    writeFileSync(join(r.a, '.git', 'info', 'attributes'), '*.mov filter=anota\n')
    writeFileSync(join(r.a, 'curto.mov'), 'x')
    writeFileSync(join(r.a, 'bruto.mov'), Buffer.alloc(3 * KB, 'y'))
    writeFileSync(join(r.a, 'preparado.bin'), Buffer.alloc(3 * KB, 'z'))
    git(r.a, 'add', 'preparado.bin')
    assert.equal(autoSync(r.a, AGORA, { limiteBytes: 2 * KB }), 'enviado')
    assert.match(readFileSync(lidos, 'utf8'), /curto\.mov/, 'canario: o filtro anota quem o git leu')
    assert.doesNotMatch(readFileSync(lidos, 'utf8'), /bruto\.mov/)
    assert.deepEqual(['curto.mov', 'bruto.mov', 'preparado.bin'].filter(n => temNoRemoto(r, n)), ['curto.mov'])
    const recado = readFileSync(join(r.a, '_memoria', 'recados', '2026-10-05-dono-auto-sync-segurou.md'), 'utf8')
    assert.deepEqual(recado.split('\n').filter(l => l.startsWith('- ')).sort(), ['- bruto.mov: passa de 0 MB', '- preparado.bin: passa de 0 MB'])
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

// app que nasceu com git init dentro do projeto: "does not have a commit checked out" derrubava o add inteiro, em toda resposta
// e a que ja tinha commit entrava como ponteiro: nenhum arquivo dela subia, e ninguem avisava
test('5.118: pasta com Git proprio, vazio ou sem cofre, fica fora com recado, e o resto sobe', () => {
  const r = montar()
  try {
    for (const [pasta, comCommit] of [['app', false], ['site pronto', true]]) {
      const dentro = join(r.a, pasta)
      mkdirSync(dentro)
      git(dentro, 'init', '-q', '-b', 'main')
      configurar(dentro)
      writeFileSync(join(dentro, 'pagina.md'), 'x\n')
      if (comCommit) { git(dentro, 'add', 'pagina.md'); git(dentro, 'commit', '-q', '-m', 'x') }
    }
    assert.throws(() => git(r.a, 'add', '-A'), /does not have a commit checked out/, 'canario: ela para o add inteiro')
    writeFileSync(join(r.a, 'contrato.md'), 'novo\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.ok(temNoRemoto(r, 'contrato.md'))
    const recado = readFileSync(join(r.a, '_memoria', 'recados', '2026-10-05-dono-auto-sync-segurou.md'), 'utf8')
    assert.match(recado, /regra git-dentro:/)
    assert.deepEqual(recado.split('\n').filter(l => l.startsWith('- ')), ['- app/: tem um Git próprio, ainda vazio', '- site pronto/: tem um Git próprio, sem cofre'])
    // resolvido pelo /syncar, a pasta sobe e o recado sai; a que ganhou cofre proprio entra como ponteiro, e quem guarda ela e o cofre dela
    rmSync(join(r.a, 'app', '.git'), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    darCofre(r, join(r.a, 'site pronto'))
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.match(execFileSync('git', ['--git-dir', r.remoto, 'ls-tree', 'main', 'site pronto'], { encoding: 'utf8' }), /^160000/, 'o ponteiro nao tem corpo pra conferir, e nao derruba a rodada')
    assert.ok(temNoRemoto(r, 'app/pagina.md') && !existsSync(join(r.a, '_memoria', 'recados', '2026-10-05-dono-auto-sync-segurou.md')))
  } finally { rmSync(r.raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
})

// modelo de site baixado com git clone: o endereco e de quem fez, e o que a pessoa mudava ali ficava so neste computador, calado
test('5.118: pasta com Git proprio e endereco de fora so passa calada com tudo dela ja guardado la', () => {
  const r = montar(), AVISO = ['- modelo de site/: tem um Git próprio, com coisa que não foi pro cofre dela']
  try {
    const modelo = comGitProprio(r, 'modelo de site', 'pagina.md')
    darCofre(r, modelo)
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.ok(ehPonteiro(r.a, 'modelo de site') && !segurados(r.a).length, 'canario: sem mudanca, entra so como ponteiro')
    assert.equal(idadeBackup(r.a, AGORA).foraDoBackup, 0)
    writeFileSync(join(modelo, 'pagina.md'), 'da pessoa\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado', 'o recado sobe')
    assert.deepEqual(segurados(r.a), AVISO, 'mudanca que nem virou commit')
    git(modelo, 'commit', '-q', '-am', 'y')
    assert.equal(autoSync(r.a, AGORA), 'nada')
    assert.deepEqual(segurados(r.a), AVISO, 'commit que o cofre dela nao tem')
    assert.equal(idadeBackup(r.a, AGORA).foraDoBackup, 1)
    git(modelo, 'push', '-q')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.deepEqual(segurados(r.a), [])
    git(modelo, 'checkout', '-q', '-b', 'teste')
    git(modelo, 'commit', '-q', '--allow-empty', '-m', 'z')
    git(modelo, 'checkout', '-q', 'main')
    autoSync(r.a, AGORA)
    assert.deepEqual(segurados(r.a), AVISO, 'commit num ramo que nao e o da frente')
  } finally { rmSync(r.raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
})

// ate a 5.90 a pasta sem cofre entrava como ponteiro: quem ja tem um seguia com "Backup em dia" e nenhum arquivo dela no GitHub. E o git
// nao olha dentro de ponteiro: tirado o .git da pasta, os arquivos seguiam fora
test('5.118: ponteiro que a versao antiga guardou vira recado, e resolvido os arquivos sobem', () => {
  const r = montar()
  try {
    const app = comGitProprio(r, 'app', 'tela.md')
    git(r.a, 'add', 'app')
    git(r.a, 'commit', '-q', '-m', 'versao antiga')
    git(r.a, 'push', '-q')
    assert.equal(git(r.a, 'status', '--porcelain'), '', 'canario: pro git esta tudo em dia')
    assert.match(idadeBackup(r.a, AGORA).linha, /1 arquivo fora do backup/)
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.deepEqual(segurados(r.a), ['- app/: tem um Git próprio, sem cofre'])
    // no outro computador a pasta vem vazia, porque o clone nao traz o que e de outro git: nada a avisar nem a tirar
    git(r.b, 'pull', '-q')
    writeFileSync(join(r.b, 'do-b.md'), 'x\n')
    assert.equal(autoSync(r.b, AGORA), 'enviado')
    assert.ok(existsSync(join(r.b, 'app')) && ehPonteiro(r.b, 'app'), 'o ponteiro segue la')
    assert.ok(!existsSync(join(r.b, '_memoria', 'recados', '2026-10-05-notebook-auto-sync-segurou.md')))
    rmSync(join(app, '.git'), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    assert.equal(autoSync(r.a, AGORA), 'puxado-e-enviado')
    assert.ok(temNoRemoto(r, 'app/tela.md') && !segurados(r.a).length)
  } finally { rmSync(r.raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
})

// o /syncar oferece apagar o .git da pasta que o recado chama de vazia: a palavra so sai pra que nao guarda nada mesmo
test('5.118: pasta com Git proprio que guarda historia, e o backup nao le, nunca e chamada de vazia', () => {
  const r = montar(), antes = Object.fromEntries(['GIT_TEST_ASSUME_DIFFERENT_OWNER', 'GIT_CONFIG_GLOBAL'].map(k => [k, process.env[k]]))
  const recado = () => readFileSync(join(r.a, '_memoria', 'recados', '2026-10-05-dono-auto-sync-segurou.md'), 'utf8')
  const linhas = () => recado().split('\n').filter(l => l.startsWith('- '))
  try {
    const app = join(r.a, 'app')
    mkdirSync(app)
    git(app, 'init', '-q', '-b', 'main')
    configurar(app)
    writeFileSync(join(app, 'tela.md'), 'cinco dias de trabalho\n')
    git(app, 'add', 'tela.md')
    git(app, 'commit', '-q', '-m', 'x')
    // ramo novo, sem commit, com a historia inteira no outro
    git(app, 'checkout', '-q', '--orphan', 'site-novo')
    writeFileSync(join(r.a, 'proposta.md'), 'novo\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.ok(temNoRemoto(r, 'proposta.md'))
    assert.match(recado(), /regra git-dentro:/)
    assert.deepEqual(linhas(), ['- app/: tem um Git próprio, que o backup daqui não consegue ler'])
    // HD externo: o git recusa pelo dono a de dentro, e a de fora (e o cofre de mentira) ja esta liberada
    git(app, 'checkout', '-q', '-f', 'main')
    // num arquivo, porque o envio pro cofre de mentira nao herda a configuracao que vem pelo ambiente. O git compara o caminho inteiro, e o
    // tmpdir do Windows vem encurtado
    const global = join(r.raiz, 'gitconfig')
    for (const p of [r.a, r.remoto]) execFileSync('git', ['config', '--file', global, '--add', 'safe.directory', realpathSync.native(p).replaceAll(sep, '/')])
    Object.assign(process.env, { GIT_TEST_ASSUME_DIFFERENT_OWNER: '1', GIT_CONFIG_GLOBAL: global })
    assert.equal(spawnSync('git', ['-C', r.a, 'rev-parse', 'HEAD']).status, 0, 'canario: a de fora esta liberada')
    assert.notEqual(spawnSync('git', ['-C', app, 'rev-parse', 'HEAD']).status, 0, 'canario: o git recusa a pasta de dentro')
    writeFileSync(join(r.a, 'proposta.md'), 'mudou\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.deepEqual(linhas(), ['- app/: tem um Git próprio, que o backup daqui não consegue ler'])
  } finally {
    for (const [k, v] of Object.entries(antes)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
    rmSync(r.raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
})

// o add sai 1 quando a lista cita arquivo de pasta que o .gitignore barra, ate pra deixar de fora, e mesmo assim copia todo o resto
test('5.118: arquivo ja guardado em pasta barrada, que passou do limite, fica de fora e nao para o resto', () => {
  const r = montar()
  try {
    mkdirSync(join(r.a, 'dist'))
    writeFileSync(join(r.a, 'dist', 'catalogo.pdf'), 'curto')
    git(r.a, 'add', 'dist/catalogo.pdf')
    git(r.a, 'commit', '-q', '-m', 'entrou antes da linha do .gitignore')
    writeFileSync(join(r.a, '.gitignore'), GI_BASE + 'dist/\n')
    writeFileSync(join(r.a, 'dist', 'catalogo.pdf'), Buffer.alloc(3 * KB, 'x'))
    writeFileSync(join(r.a, 'proposta.md'), 'novo\n')
    assert.equal(spawnSync('git', ['-C', r.a, 'add', '-A', '--', '.', ':(exclude,literal)dist/catalogo.pdf']).status, 1, 'canario: o git sai 1')
    git(r.a, 'reset', '-q')
    assert.equal(autoSync(r.a, AGORA, { limiteBytes: 2 * KB }), 'enviado')
    assert.deepEqual([doRemoto(r, 'proposta.md'), doRemoto(r, 'dist/catalogo.pdf')], ['novo\n', 'curto'])
    // e o erro de verdade, na mesma saida, continua parando
    prender(r.a, 'planilha.xlsx')
    writeFileSync(join(r.a, 'planilha.xlsx'), 'aberta no Excel')
    assert.equal(autoSync(r.a, AGORA, { limiteBytes: 2 * KB }), 'falhou')
    assert.match(avisoDe(r.a), /Um arquivo desta pasta não deixou ser copiado/)
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

// Passo 6 da /compartilhar: a pasta ganha linha no .gitignore e sai com git rm --cached, com os arquivos ainda no disco
test('5.118: pasta tirada do backup sai mesmo, ate o arquivo grande dela, e sem recado', () => {
  const r = montar()
  try {
    mkdirSync(join(r.a, 'cliente'))
    for (const [nome, kb] of [['a.md', 1], ['video.mov', 1], ['z.md', 1]]) writeFileSync(join(r.a, 'cliente', nome), Buffer.alloc(kb * KB, 'x'))
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.ok(temNoRemoto(r, 'cliente/video.mov'), 'canario: a pasta estava no cofre')
    writeFileSync(join(r.a, 'cliente', 'video.mov'), Buffer.alloc(5 * KB, 'x'))
    writeFileSync(join(r.a, '.gitignore'), GI_BASE + 'cliente/\n')
    git(r.a, 'rm', '-r', '-q', '--cached', '-f', 'cliente')
    assert.equal(autoSync(r.a, AGORA, { limiteBytes: 2 * KB }), 'enviado')
    assert.deepEqual(['a.md', 'video.mov', 'z.md'].filter(n => temNoRemoto(r, 'cliente/' + n)), [])
    assert.ok(existsSync(join(r.a, 'cliente', 'video.mov')) && !existsSync(join(r.a, '_memoria')), 'fica no computador, e ninguem reclama do tamanho dele')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

// o Git do Windows para em 260 letras: o arquivo comprido derrubava o add inteiro, em toda resposta, e a pasta comprida ficava de fora
// calada, com a rodada dizendo enviado
// (subir ele so empurrava o problema: o git puro do /syncar e o Windows do socio nao abrem o caminho, e o contavam como apagado)
test('5.118: arquivo com o caminho comprido demais pro Windows fica fora com recado, e o resto sobe', () => {
  const r = montar()
  try {
    const nome = 'proposta comercial '.repeat(11).trim() + '.md', funda = ['clientes', ...['um', 'dois', 'tres'].map(n => n + ' pasta do cliente'.repeat(5))]
    mkdirSync(join(r.a, ...funda), { recursive: true })
    mkdirSync(join(r.a, 'propostas'))
    const arquivos = [['propostas', nome], [...funda, 'contrato.md']]
    for (const a of arquivos) { assert.ok(join(r.a, ...a).length > 260, 'canario: passa de 260'); writeFileSync(join(r.a, ...a), 'x\n') }
    if (process.platform === 'win32') assert.notEqual(spawnSync('git', ['-c', 'core.longpaths=false', '-C', r.a, 'add', '-A']).status, 0, 'canario: do jeito de fabrica o git recusa')
    writeFileSync(join(r.a, 'curto.md'), 'x\n')
    // o limite do Windows, valendo em qualquer sistema que rode o teste
    assert.equal(autoSync(r.a, AGORA, { caminhoMax: 259 }), 'enviado')
    assert.deepEqual([['curto.md'], ...arquivos].map(a => temNoRemoto(r, a.join('/'))), [true, false, false])
    assert.deepEqual(segurados(r.a).map(l => l.split(': ')[1]), Array(2).fill('tem o caminho comprido demais pro Windows'))
    assert.match(readFileSync(join(r.a, RECADO), 'utf8'), /regra caminho-comprido:/)
    if (process.platform !== 'win32') return
    assert.equal(autoSync(r.a, AGORA), 'nada', 'no Windows o limite ja vale sozinho')
    // o Windows abre 259 letras e recusa 260
    const daMedida = n => 'm'.repeat(n - r.a.length - 4) + '.md'
    for (const n of [259, 260]) writeFileSync(join(r.a, daMedida(n)), 'x\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.deepEqual([259, 260].map(n => temNoRemoto(r, daMedida(n))), [true, false])
    rmSync(join(r.a, daMedida(260)))
    // o git puro do /syncar passa a ler esses caminhos, e a conferencia dele tambem tira do envio
    git(r.a, 'add', '-A')
    assert.deepEqual(conferirPreparados(r.a).map(s => s.rel).sort(), arquivos.map(a => a.join('/')).sort())
  } finally { rmSync(r.raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
})

// veio do Mac do socio, e o Windows daqui nao conseguiu gravar: contado como apagado, ele sairia da nuvem
test('5.118: arquivo comprido que este Windows nao baixou nao e contado como apagado', () => {
  const r = montar()
  try {
    mkdirSync(join(r.a, 'clientes'))
    for (const n of ['proposta comprida.md', 'curta.md']) writeFileSync(join(r.a, 'clientes', n), 'x\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    git(r.b, 'pull', '-q')
    for (const n of ['proposta comprida.md', 'curta.md']) rmSync(join(r.b, 'clientes', n))
    assert.equal(autoSync(r.b, AGORA, { caminhoMax: join(r.b, 'clientes', 'curta.md').length }), 'enviado')
    assert.ok(!temNoRemoto(r, 'clientes/curta.md'), 'canario: apagado de verdade sai da nuvem')
    assert.ok(temNoRemoto(r, 'clientes/proposta comprida.md'))
  } finally { rmSync(r.raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
})

// segurado aqui pela chave dentro, e chega limpo do outro lado: o git recusa puxar por cima, e o texto do dia parava com "Erro do git"
test('5.118: arquivo que so existe aqui e chega do outro lado vira conflito com recado', () => {
  const r = montar()
  try {
    writeFileSync(join(r.b, 'acesso.md'), 'limpo\n')
    assert.equal(autoSync(r.b, AGORA), 'enviado')
    writeFileSync(join(r.a, 'acesso.md'), `chave ${CHAVE_FALSA}\n`)
    writeFileSync(join(r.a, 'do-a.md'), 'x\n')
    assert.equal(autoSync(r.a, AGORA), 'parado')
    assert.match(avisoDe(r.a), /Conflito: o outro lado mudou acesso\.md/)
    assert.ok(existsSync(join(r.a, '_memoria', 'recados', '2026-10-05-dono-auto-sync-parado.md')))
    assert.equal(readFileSync(join(r.a, 'acesso.md'), 'utf8'), `chave ${CHAVE_FALSA}\n`, 'o daqui segue intacto')
    // resolvido com a pessoa, que guarda o daqui em outro lugar
    rmSync(join(r.a, 'acesso.md'))
    assert.equal(autoSync(r.a, AGORA), 'puxado-e-enviado')
    assert.ok(temNoRemoto(r, 'do-a.md') && readFileSync(join(r.a, 'acesso.md'), 'utf8') === 'limpo\n')
  } finally { rmSync(r.raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
})

// no Windows e no Mac, notas.md e Notas.md sao o mesmo arquivo: o conserto de cima via o nome novo como arquivo que so existe aqui
test('5.118: o outro lado que troca so a maiuscula do nome nao vira conflito', () => {
  const r = montar()
  try {
    git(r.b, 'mv', 'notas.md', 'Notas.md')
    assert.equal(autoSync(r.b, AGORA), 'enviado')
    assert.ok(temNoRemoto(r, 'Notas.md') && !temNoRemoto(r, 'notas.md'), 'canario: o nome mudou na nuvem')
    writeFileSync(join(r.a, 'do-a.md'), 'x\n')
    assert.equal(autoSync(r.a, AGORA), 'puxado-e-enviado')
    assert.ok(temNoRemoto(r, 'do-a.md') && temNoRemoto(r, 'Notas.md'))
  } finally { rmSync(r.raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
})

// pro git, colchete no nome e padrao: segurar "foto [1].md" tirava junto do envio a "foto 1.md", sem recado
test('5.118: segurar um arquivo com colchete no nome nao tira o vizinho do envio', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'nota [1].md'), `a chave: ${CHAVE_FALSA}\n`)
    writeFileSync(join(r.a, 'nota 1.md'), 'normal\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.deepEqual([temNoRemoto(r, 'nota 1.md'), temNoRemoto(r, 'nota [1].md')], [true, false])
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})
