// 5.118: projeto que parou de baixar no meio neste computador: o backup espera, a conferencia do /syncar para, e o --trazer completa.
// Em arquivo proprio porque cada mutante roda o arquivo inteiro
import { test } from 'node:test'
import assert from 'node:assert'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { autoSync } from './auto-sync.mjs'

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
const temNoRemoto = (r, arq) => spawnSync('git', ['--git-dir', r.remoto, 'cat-file', '-e', `main:${arq}`]).status === 0
// 5.118: o add que falha. Antes o resultado ia fora: pasta pesada estourava os 30 s, a trava do git (index.lock) ficava, e dali
// em diante toda rodada devolvia 'nada', apagava o aviso velho e nada mais subia
const travaDoGit = dir => join(git(dir, 'rev-parse', '--absolute-git-dir'), 'index.lock')
const avisoDe = dir => readFileSync(join(dir, '.backup-falhou'), 'utf8')
// os comandos do /syncar e do /setup, rodados de fora da pasta: [codigo, o que a tela diz]
const peloComando = (args, dir) => {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('./auto-sync.mjs', import.meta.url)), ...args], { cwd: tmpdir(), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } })
  return [r.status, (r.stdout + r.stderr).trim()]
}
const trazer = pasta => peloComando(['--trazer', pasta], tmpdir()), conferir = pasta => peloComando(['--conferir'], pasta)
// clone que parou depois da historia e antes da lista dos arquivos
function clonarCortado(r) {
  const c = join(r.raiz, 'c')
  execFileSync('git', ['clone', '-q', '--no-checkout', r.remoto, c])
  configurar(c)
  assert.ok(!existsSync(join(c, '.git', 'index')), 'canario: o clone parou antes da lista dos arquivos')
  writeFileSync(join(c, '.gitignore'), GI_BASE)
  return c
}

// git clone cortado no meio (notebook fechado, caminho comprido la): o historico veio e a lista dos arquivos nao, e pro git o que
// falta foi apagado. Subir isso tirava o projeto da nuvem e, no puxar seguinte, do outro computador, calado
test('5.118: projeto que nao chegou inteiro neste computador nao apaga o resto dele da nuvem', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'longe.md'), 'ainda nao chegou\n')
    git(r.a, 'add', 'longe.md')
    git(r.a, 'commit', '-q', '-m', 'mais um')
    git(r.a, 'push', '-q')
    const c = clonarCortado(r)
    writeFileSync(join(c, 'notas.md'), 'linha 1\nescrita aqui\n')
    const nuvem = git(r.remoto, 'rev-parse', 'main')
    // com a trava que o clone deixou, nova ou ja velha, o motivo dito e este, e a velha sai pro /syncar conseguir trabalhar
    for (const minutos of [5, 31]) {
      const trava = travaDoGit(c), hora = new Date(AGORA.getTime() - minutos * 60_000)
      writeFileSync(trava, '')
      utimesSync(trava, hora, hora)
      assert.equal(autoSync(c, AGORA, { gitVivo: () => false }), 'falhou')
      assert.match(avisoDe(c), /não chegou inteiro neste computador/)
      assert.equal(existsSync(trava), minutos === 5)
      rmSync(trava, { force: true })
    }
    assert.equal(git(r.remoto, 'rev-parse', 'main'), nuvem, 'a nuvem ficou como estava')
    assert.equal(git(c, 'rev-parse', 'HEAD'), nuvem, 'nenhum commit nasceu aqui')
    // o passo do /syncar: volta so o que falta, e o que mudou aqui fica, com o nome na tela
    assert.deepEqual(trazer(c), [0, 'Tudo aqui. Ficaram como estavam, porque mudaram neste computador: notas.md'])
    assert.equal(git(c, 'ls-files', '-d'), '')
    assert.equal(readFileSync(join(c, 'longe.md'), 'utf8'), 'ainda nao chegou\n')
    assert.equal(autoSync(c, AGORA), 'enviado')
    assert.equal(doRemoto(r, 'notas.md'), 'linha 1\nescrita aqui\n')
    assert.ok(temNoRemoto(r, 'longe.md'))
    assert.ok(!existsSync(join(c, '.backup-falhou')))
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

// o primeiro comando de quem abre o projeto cortado ja cria a lista, so com o que ele trouxe: o git pull do /iniciar, ou o git add do
// /syncar. A trava que so olhava se a lista existe abria ali, e a nuvem ia de 8 arquivos pra 3. Os outros a IA tenta sozinha
test('5.118: lista pela metade, de comando do kit ou da IA, segura o backup e a conferencia', () => {
  const r = montar()
  try {
    for (const f of ['longe.md', 'perto.md']) writeFileSync(join(r.a, f), 'da nuvem\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    const c = clonarCortado(r)
    writeFileSync(join(r.a, 'diario.md'), 'de hoje\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    const nuvem = git(r.remoto, 'rev-parse', 'main')
    const segura = depoisDe => {
      const [codigo, tela] = conferir(c)
      assert.equal(codigo, 2, depoisDe + ': ' + tela)
      assert.match(tela, /^erro: .*não chegou inteiro neste computador/)
      rmSync(join(c, '.backup-falhou'), { force: true })
      assert.equal(autoSync(c, AGORA), 'falhou', depoisDe)
      assert.match(avisoDe(c), /não chegou inteiro neste computador/)
      assert.equal(git(r.remoto, 'rev-parse', 'main'), nuvem, depoisDe)
    }
    git(c, 'pull', '-q', '--ff-only')
    assert.equal(git(c, 'ls-files'), 'diario.md', 'canario: a lista nasceu so com o que o pull trouxe')
    segura('git pull')
    git(c, 'add', '-A')
    segura('git add')
    // completa a lista e nao traz arquivo nenhum
    git(c, 'reset', '-q')
    assert.match(git(c, 'ls-files'), /longe\.md/, 'canario: a lista ficou completa')
    segura('git reset')
    // trazido so o que falta, o cortado passaria por arquivo mexido
    writeFileSync(join(c, 'perto.md'), 'da nu')
    git(c, 'checkout', '--', 'longe.md', 'notas.md')
    assert.equal(git(c, 'ls-files', '-d'), '', 'canario: nao falta arquivo')
    segura('git checkout')
    // o commit a mao ja jogou fora o que nao chegou: a conta e com o que veio da nuvem
    rmSync(join(c, 'longe.md'))
    git(c, 'add', '-A')
    git(c, 'commit', '-q', '-m', 'a mao')
    segura('git commit')
    assert.deepEqual(trazer(c), [0, 'Tudo aqui. Tinham vindo cortados, e voltaram inteiros (a versão daqui ficou em .git/sabinos-cortados): perto.md'])
    assert.equal(git(c, 'rev-parse', 'HEAD'), nuvem, 'o commit que perdia arquivo saiu')
    assert.deepEqual(['longe.md', 'perto.md', 'diario.md'].map(f => readFileSync(join(c, f), 'utf8')), ['da nuvem\n', 'da nuvem\n', 'de hoje\n'])
    // inteiro uma vez, apagar volta a ser escolha da pessoa, mesmo sem nenhum commit feito aqui
    rmSync(join(c, 'perto.md'))
    git(c, 'add', '-A')
    assert.deepEqual(conferir(c), [0, '[]'])
    assert.equal(autoSync(c, AGORA), 'enviado')
    assert.ok(!temNoRemoto(r, 'perto.md') && temNoRemoto(r, 'longe.md'))
  } finally { rmSync(r.raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
})

// o app do Claude abre conversa numa copia separada (git worktree), e as duas dividem a configuracao do git
test('5.118: copia separada inteira nao da por inteiro o projeto cortado', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'longe.md'), 'da nuvem\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    const c = clonarCortado(r), copia = join(r.raiz, 'copia')
    git(c, 'worktree', 'add', '-q', '-b', 'conversa', copia)
    assert.ok(existsSync(join(copia, 'longe.md')), 'canario: a copia nasceu inteira')
    assert.deepEqual(conferir(copia), [0, '[]'])
    git(c, 'add', '-A')
    assert.equal(conferir(c)[0], 2)
  } finally { rmSync(r.raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
})

test('5.118: em projeto que chegou inteiro, apagar arquivo nunca vira projeto pela metade', () => {
  const r = montar(), semMarca = dir => rmSync(join(dir, '.git', 'sabinos-inteiro'))
  try {
    for (const f of ['um.md', 'dois.md']) writeFileSync(join(r.a, f), 'x\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    // quem atualiza o kit nao tem a marca, e a primeira rodada pode achar um git rm ja preparado: ja ter mandado daqui responde por ela
    semMarca(r.a)
    git(r.a, 'rm', '-q', 'um.md')
    assert.deepEqual(conferir(r.a), [0, '[]'])
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    // clone bom em que a primeira coisa que a pessoa faz e apagar
    const d = join(r.raiz, 'd')
    execFileSync('git', ['clone', '-q', '-c', 'core.autocrlf=false', r.remoto, d])
    configurar(d)
    rmSync(join(d, 'dois.md'))
    assert.equal(autoSync(d, AGORA), 'enviado')
    for (const f of ['um.md', 'dois.md']) assert.ok(!temNoRemoto(r, f), f)
    // clone bom, ainda sem commit daqui: a primeira resposta marca, e na segunda a pessoa apaga e pede o /syncar
    git(r.b, 'pull', '-q')
    git(r.b, 'reset', '-q', '--hard')   // o clone nasceu com o final de linha do git de quem roda o teste
    assert.equal(git(r.b, 'log', '-g', '--format=%gs').includes('commit'), false, 'canario: nenhum commit feito aqui')
    assert.equal(autoSync(r.b, AGORA), 'nada')
    git(r.b, 'rm', '-q', 'notas.md')
    assert.deepEqual(conferir(r.b), [0, '[]'])
    assert.equal(autoSync(r.b, AGORA), 'enviado')
    assert.ok(!temNoRemoto(r, 'notas.md'))
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

// Codex comum: o git reset da receita antiga punha a lista no lugar antes dos arquivos. Cortado ali (Esc, programa fechado), ou com o
// backup da pasta-mae rodando noutra janela, o que ainda faltava saia da nuvem como apagado
test('5.118: trazer o resto cortado no meio nao solta a trava, e rodar de novo termina', () => {
  const r = montar()
  try {
    const arquivos = ['clientes/ana.md', 'clientes/bia.md', 'zebra.md']
    mkdirSync(join(r.a, 'clientes'))
    for (const f of [...arquivos, 'modelo']) writeFileSync(join(r.a, f), 'da nuvem\nfim\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    const c = clonarCortado(r), nuvem = git(r.remoto, 'rev-parse', 'main')
    // um arquivo no lugar da pasta faz o git parar ali; e a trava de uma vez cortada antes ficou
    writeFileSync(join(c, 'clientes'), '')
    writeFileSync(join(c, '.git', 'index-trazendo.lock'), '')
    const [codigo, tela] = trazer(c)
    assert.equal(codigo, 1, tela)
    // rodar de novo nao resolve o que tem motivo: sem ele na tela, era a mesma linha pra sempre
    assert.match(tela, /^Ainda falta: clientes\/ana\.md, clientes\/bia\.md.*\. O Git parou em "[^"\n]*clientes[^"\n]*": resolver isso e rodar de novo$/)
    assert.equal(autoSync(c, AGORA), 'falhou')
    assert.match(avisoDe(c), /não chegou inteiro neste computador/)
    assert.equal(git(r.remoto, 'rev-parse', 'main'), nuvem, 'a nuvem ficou como estava')
    rmSync(join(c, 'clientes'))
    // com uma juncao aberta o git nao volta pra historia da nuvem, e seguir dali poderia completar pela historia que perdeu arquivo
    writeFileSync(join(c, '.git', 'MERGE_HEAD'), nuvem + '\n')
    const [comJuncao, porque] = trazer(c)
    assert.equal(comJuncao, 2, porque)
    assert.match(porque, /^erro: uma junção ficou aberta nesta pasta\. .*middle of a merge/)
    rmSync(join(c, '.git', 'MERGE_HEAD'))
    // Codex final: o arquivo que o corte deixou pela metade esta na pasta, entao nao falta. Contar so a falta mandava a metade pra nuvem.
    // A metade e so o comeco do arquivo, e na queda de luz o Windows completa com zeros. O que tem coisa escrita aqui nunca se troca
    for (const pasta of ['clientes', 'modelo']) mkdirSync(join(c, pasta))
    writeFileSync(join(c, 'modelo', 'index.html'), 'da pessoa')
    writeFileSync(join(c, 'zebra.md'), 'da nuvem\r\nf')
    writeFileSync(join(c, 'clientes', 'ana.md'), Buffer.concat([Buffer.from('da n'), Buffer.alloc(5)]))
    writeFileSync(join(c, 'clientes', 'bia.md'), 'da nu, e escrito aqui\n')
    assert.deepEqual(trazer(c), [0, 'Tudo aqui. Tinham vindo cortados, e voltaram inteiros (a versão daqui ficou em .git/sabinos-cortados): clientes/ana.md, zebra.md. Ficaram como estavam, porque mudaram neste computador: clientes/bia.md, modelo'])
    assert.equal(readFileSync(join(c, 'modelo', 'index.html'), 'utf8'), 'da pessoa')
    // quem so tirou o fim do arquivo tem a versao curta de volta
    assert.equal(readFileSync(join(c, '.git', 'sabinos-cortados', 'zebra.md'), 'utf8'), 'da nuvem\r\nf')
    assert.deepEqual(arquivos.map(f => readFileSync(join(c, f), 'utf8')), ['da nuvem\nfim\n', 'da nu, e escrito aqui\n', 'da nuvem\nfim\n'])
    assert.ok(!existsSync(join(c, '.git', 'index-trazendo')), 'a lista provisoria sobrou')
    // projeto inteiro fica como esta: o arquivo que a pessoa apagou nao volta
    rmSync(join(c, 'zebra.md'))
    assert.deepEqual(trazer(c), [0, 'Nada parou no meio aqui'])
    assert.ok(!existsSync(join(c, 'zebra.md')))
    const solta = join(r.raiz, 'solta')
    mkdirSync(solta)
    const semGit = trazer(solta)
    assert.equal(semGit[0], 2, semGit[1])
    assert.match(semGit[1], /^erro: .*not a git repository/)
    // clone que parou antes de a historia chegar: nada a completar, e a tela diz a saida
    git(solta, 'init', '-q')
    assert.deepEqual(trazer(solta), [2, 'erro: nada deste projeto chegou aqui ainda. Trocar o nome desta pasta e baixar o projeto de novo'])
    // projeto que nasceu aqui e ainda nao tem commit: o /iniciar passa por ele, e mandar baixar de novo seria mandar largar o trabalho
    writeFileSync(join(solta, 'plano.md'), 'da pessoa')
    assert.deepEqual(trazer(solta), [0, 'Nada parou no meio aqui'])
    // pasta que so mora dentro de outro projeto: a lista de cima dizia "nada parou no meio"
    const vazia = join(c, 'baixado')
    mkdirSync(vazia)
    assert.deepEqual(trazer(vazia), [2, 'erro: esta pasta é um pedaço de outro projeto. Conferir o caminho; se ela está vazia, baixar o projeto de novo'])
  } finally { rmSync(r.raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
})

// o arquivo cortado aberto noutro programa nao deixa ler, e isso contava como mudanca da pessoa: a metade ia pra nuvem
test('5.118: arquivo cortado que outro programa segura para o --trazer com o nome dele', { skip: process.platform !== 'win32' && 'so o Windows prende arquivo aberto' }, async () => {
  const r = montar()
  let preso
  try {
    const c = clonarCortado(r)
    writeFileSync(join(c, 'notas.md'), 'lin')
    preso = spawn('powershell', ['-NoProfile', '-Command', "$f = [IO.File]::Open($env:ALVO, 'Open', 'ReadWrite', 'None'); 'preso'; Start-Sleep 60"], { env: { ...process.env, ALVO: join(c, 'notas.md') }, stdio: ['ignore', 'pipe', 'ignore'] })
    await new Promise((pronto, falhou) => { preso.stdout.once('data', pronto); preso.once('close', () => falhou(new Error('canario: o arquivo nao ficou preso'))) })
    assert.deepEqual(trazer(c), [2, 'erro: outro programa está com "notas.md" aberto. Fechar ele e rodar de novo'])
    assert.equal(conferir(c)[0], 2)
    preso.kill()
    await new Promise(pronto => preso.once('close', pronto))
    assert.deepEqual(trazer(c), [0, 'Tudo aqui. Tinham vindo cortados, e voltaram inteiros (a versão daqui ficou em .git/sabinos-cortados): notas.md'])
  } finally {
    preso?.kill()
    rmSync(r.raiz, { recursive: true, force: true, maxRetries: 50, retryDelay: 100 })
  }
})

// no /setup o gancho ainda nao rodou naquela pasta. Do jeito de fabrica o git do Windows para na pasta comprida, e rodar de novo parava
// no mesmo lugar pra sempre
test('5.118: trazer o resto passa do caminho comprido demais pro Windows', () => {
  const r = montar()
  try {
    const funda = ['clientes', ...['um', 'dois', 'tres'].map(n => n + ' pasta do cliente'.repeat(5))]
    mkdirSync(join(r.a, ...funda), { recursive: true })
    writeFileSync(join(r.a, ...funda, 'contrato.md'), 'da nuvem\n')
    writeFileSync(join(r.a, 'zebra.md'), 'da nuvem\n')
    git(r.a, '-c', 'core.longpaths=true', 'add', '-A')
    git(r.a, 'commit', '-q', '-m', 'do Mac do socio')
    git(r.a, 'push', '-q')
    const c = join(r.raiz, 'c')
    execFileSync('git', ['clone', '-q', '--no-checkout', r.remoto, c])
    assert.ok(join(c, ...funda).length > 260, 'canario: passa de 260')
    assert.deepEqual(trazer(c), [0, 'Tudo aqui'])
    for (const a of [[...funda, 'contrato.md'], ['zebra.md']]) assert.equal(readFileSync(join(c, ...a), 'utf8').trim(), 'da nuvem')
  } finally { rmSync(r.raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
})

// um arquivo so, com nome que o Mac aceita, e o git do Windows nao traz nenhum: a tela diz qual e, e o que fazer
test('5.118: nome de arquivo que o Windows nao aceita sai dito, com a saida', { skip: process.platform !== 'win32' && 'so o Windows recusa' }, () => {
  const r = montar()
  try {
    const corpo = git(r.a, 'rev-parse', 'HEAD:notas.md')
    git(r.a, '-c', 'core.protectNTFS=false', 'update-index', '--add', '--cacheinfo', `100644,${corpo},Proposta 10:12.md`)
    git(r.a, '-c', 'core.protectNTFS=false', 'commit', '-q', '-m', 'do Mac do socio')
    git(r.a, 'push', '-q')
    const [codigo, tela] = trazer(clonarCortado(r))
    assert.equal(codigo, 2, tela)
    assert.equal(tela, 'erro: o nome "Proposta 10:12.md" tem um sinal que o Windows não aceita, e por causa dele nada chega. Trocar esse nome no computador onde ele nasceu, esperar o backup de lá e baixar o projeto de novo, com outro nome de pasta')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

// a pasta que acabou de nascer tambem nao tem a lista dos arquivos, e nao tem historia nenhuma: ali nada chegou pela metade
test('5.118: projeto novo, sem commit nenhum, segue como primeiro envio', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'auto-sync-novo-'))
  try {
    git(raiz, 'init', '-q', '-b', 'main')
    configurar(raiz)
    git(raiz, 'remote', 'add', 'origin', join(raiz, 'nao-existe.git'))
    writeFileSync(join(raiz, '.gitignore'), GI_BASE)
    assert.ok(!existsSync(join(raiz, '.git', 'index')), 'canario: sem lista de arquivos')
    assert.equal(autoSync(raiz, AGORA), 'falhou')
    assert.match(avisoDe(raiz), /primeiro envio desta pasta é do \/syncar/)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})
