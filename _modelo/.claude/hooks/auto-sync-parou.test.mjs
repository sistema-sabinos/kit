// 5.118: o backup que parava calado. O add que falha, a trava do git e o envio que nao acaba se provam aqui, fora do
// auto-sync.test.mjs, porque usam git lento de proposito e cada mutante roda o arquivo inteiro. O que fica fora do envio, no
// auto-sync-segurou.test.mjs
import { test } from 'node:test'
import assert from 'node:assert'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { autoSync, conferirPreparados, idadeBackup, temGitVivo, PIOR_CAMINHO_MS } from './auto-sync.mjs'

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
const CHAVE_FALSA = 'sk-' + 'Ab1'.repeat(10)
const temNoRemoto = (r, arq) => spawnSync('git', ['--git-dir', r.remoto, 'cat-file', '-e', `main:${arq}`]).status === 0
// 5.118: o add que falha. Antes o resultado ia fora: pasta pesada estourava os 30 s, a trava do git (index.lock) ficava, e dali
// em diante toda rodada devolvia 'nada', apagava o aviso velho e nada mais subia
const travaDoGit = dir => join(git(dir, 'rev-parse', '--absolute-git-dir'), 'index.lock')
const avisoDe = dir => readFileSync(join(dir, '.backup-falhou'), 'utf8')
const dormir = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const esperar = (pronto, voltas = 200) => { for (let i = 0; i < voltas && !pronto(); i++) dormir(50); return pronto() }

// filtro do git que dorme com a trava na mao: anota se viu a trava e acorda quando o arquivo "solta" aparece. Sem ele acorda sozinho
// entre 15 e 20 s: mais que o maior prazo do estourar, menos que os 30 s do prazo curto do git
const FILTRO = [
  "import { existsSync, readFileSync, writeFileSync, writeSync } from 'node:fs'",
  'const [, , solta, viu] = process.argv, corpo = readFileSync(0)',
  "writeFileSync(viu, existsSync('.git/index.lock') ? 'com trava' : 'sem trava')",
  'for (let i = 0; i < 300 && !existsSync(solta); i++) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)',
  'writeSync(1, corpo)',
].join('\n')
const NUCLEO = git('.', '--exec-path')   // a pasta do git de verdade: no Windows o do PATH pode ser so o lancador de Git/cmd

// repositorio de mentira em que o add dos arquivos do padrao nao acaba, com o git da pasta dada na frente do PATH. Morto o git, o
// filtro fica orfao segurando a pasta no Windows: a limpeza solta ele antes e insiste
function comAddLento(padrao, pasta, fn) {
  const r = montar(), solta = join(r.raiz, 'solta'), viu = join(r.raiz, 'viu'), filtro = join(r.raiz, 'filtro.mjs')
  const oQueViu = () => { try { return readFileSync(viu, 'utf8') } catch { return '' } }
  const PATH = process.env.PATH
  try {
    writeFileSync(filtro, FILTRO)
    git(r.a, 'config', 'filter.lento.clean', [process.execPath, filtro, solta, viu].map(p => `"${p.replaceAll(sep, '/')}"`).join(' '))
    mkdirSync(join(r.a, '.git', 'info'), { recursive: true })
    writeFileSync(join(r.a, '.git', 'info', 'attributes'), `${padrao} filter=lento\n`)
    process.env.PATH = pasta + delimiter + PATH
    fn(r, {
      solta: () => writeFileSync(solta, ''),
      // o prazo curto estoura com o filtro ja dormindo; na maquina carregada o git pode nem ter chegado nele, e ai o prazo cresce
      estourar(antes = () => {}) {
        for (const prazoAddMs of [1500, 5000, 12000]) {
          antes()
          rmSync(viu, { force: true })
          const veio = autoSync(r.a, AGORA, { prazoAddMs })
          if (esperar(oQueViu) === 'com trava') return veio
        }
        return assert.fail('canario: o add nunca chegou no filtro com a trava na mao')
      },
    })
  } finally {
    process.env.PATH = PATH
    writeFileSync(solta, '')
    rmSync(r.raiz, { recursive: true, force: true, maxRetries: 50, retryDelay: 100 })
  }
}

test('5.118: add que estoura o prazo devolve falhou, avisa e nao deixa trava, e a rodada seguinte envia', () => {
  comAddLento('*.jpg', NUCLEO, (r, add) => {
    writeFileSync(join(r.a, 'foto.jpg'), 'pesada\n')
    writeFileSync(join(r.a, 'notas.md'), 'linha 1\nlinha 2\n')
    writeFileSync(join(r.a, '.backup-falhou'), 'velho\n')
    const antes = git(r.a, 'rev-parse', 'HEAD')
    assert.equal(add.estourar(), 'falhou')
    assert.ok(!existsSync(travaDoGit(r.a)), 'a trava era do nosso add, e sai na hora')
    assert.match(avisoDe(r.a), /pra resolver\.\nTinha muito arquivo novo[^\n]*A próxima resposta tenta de novo[^\n]*\nErro do git:\n[^\n]*ETIMEDOUT/)
    assert.equal(git(r.a, 'rev-parse', 'HEAD'), antes, 'nenhum commit pela metade')
    add.solta()
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.ok(temNoRemoto(r, 'foto.jpg') && /linha 2/.test(doRemoto(r, 'notas.md')))
    assert.ok(!existsSync(join(r.a, '.backup-falhou')), 'o envio que deu certo apaga o aviso')
  })
})

// O git.exe de Git/cmd so chama o de verdade: o prazo mata ele, e o de verdade segue vivo, nao deixa apagar a trava (EPERM) e
// termina sozinho. Fora do Windows nao existe lancador, e nada se testa
test('5.118: git que sobrevive ao prazo, pelo lancador do Windows, tambem avisa, e solta a trava quando acaba', () => {
  const lancador = join(NUCLEO, '..', '..', '..', 'cmd')
  if (process.platform !== 'win32') return
  assert.ok(existsSync(join(lancador, 'git.exe')), 'canario: achou o lancador do Git')
  comAddLento('*.jpg', lancador, (r, add) => {
    writeFileSync(join(r.a, 'foto.jpg'), 'pesada\n')
    assert.equal(add.estourar(), 'falhou')
    assert.ok(existsSync(travaDoGit(r.a)), 'canario: o git de verdade segue vivo com a trava')
    assert.match(avisoDe(r.a), /Tinha muito arquivo novo/)
    add.solta()
    assert.ok(esperar(() => !existsSync(travaDoGit(r.a)), 400), 'o git de verdade acaba e solta a trava')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.ok(temNoRemoto(r, 'foto.jpg'))
  })
})

test('5.118: o add do recado que estoura o prazo tambem avisa e nao deixa trava', () => {
  comAddLento('_memoria/recados/*', NUCLEO, (r, add) => {
    writeFileSync(join(r.a, 'config.md'), `chave = ${CHAVE_FALSA}\n`)
    writeFileSync(join(r.a, 'outro.md'), 'normal\n')
    const antes = git(r.a, 'rev-parse', 'HEAD')
    // sem o recado no disco o primeiro add passa direto, e quem encontra o filtro e so o do recado
    assert.equal(add.estourar(() => rmSync(join(r.a, '_memoria'), { recursive: true, force: true })), 'falhou')
    assert.match(git(r.a, 'diff', '--cached', '--name-only'), /outro\.md/, 'canario: o primeiro add tinha passado')
    assert.ok(!existsSync(travaDoGit(r.a)))
    assert.match(avisoDe(r.a), /Tinha muito arquivo novo/)
    assert.equal(git(r.a, 'rev-parse', 'HEAD'), antes)
    add.solta()
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.ok(temNoRemoto(r, 'outro.md') && !temNoRemoto(r, 'config.md'))
  })
})

// trava deixada por outra rodada, com a idade dada em minutos, num repositorio com trabalho novo e aviso velho
async function comTrava(minutos, fn) {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'notas.md'), 'linha 1\nlinha 2\n')
    writeFileSync(join(r.a, '.backup-falhou'), 'velho\n')
    const trava = travaDoGit(r.a), quando = new Date(AGORA.getTime() - minutos * 60 * 1000)
    writeFileSync(trava, '')
    utimesSync(trava, quando, quando)
    assert.notEqual(spawnSync('git', ['-C', r.a, 'add', '-A']).status, 0, 'canario: com a trava o add recusa')
    await fn(r, trava)
  } finally { rmSync(r.raiz, { recursive: true, force: true, maxRetries: 50, retryDelay: 100 }) }
}
function ficouParado(r, trava) {
  assert.ok(existsSync(trava), 'a trava fica no lugar')
  assert.equal(git(r.a, 'log', '-1', '--format=%s'), 'inicio', 'nada commitado')
  assert.match(avisoDe(r.a), /pra resolver\.\nOutro programa[^\n]*A próxima resposta tenta de novo[^\n]*\nErro do git:\n[^\n]*index\.lock/)
}

test('5.118: trava do git com mais de 30 minutos e nenhum git vivo sai, e o backup vai', () => comTrava(31, (r, trava) => {
  assert.equal(autoSync(r.a, AGORA, { gitVivo: () => false }), 'enviado')
  assert.ok(!existsSync(trava))
  assert.match(doRemoto(r, 'notas.md'), /linha 2/)
  assert.ok(!existsSync(join(r.a, '.backup-falhou')))
}))

// o arquivo grande que outra mao preparou tem de sair do envio, e isso tambem escreve no indice: a trava velha sai antes de tudo
test('5.118: trava velha sai tambem quando ja tem arquivo preparado', () => comTrava(31, (r, trava) => {
  rmSync(trava)
  writeFileSync(join(r.a, 'preparado.bin'), Buffer.alloc(3 * 1024, 'z'))
  git(r.a, 'add', 'preparado.bin')
  const velha = new Date(AGORA.getTime() - 31 * 60 * 1000)
  writeFileSync(trava, '')
  utimesSync(trava, velha, velha)
  assert.equal(autoSync(r.a, AGORA, { gitVivo: () => false, limiteBytes: 2 * 1024 }), 'enviado')
  assert.ok(!temNoRemoto(r, 'preparado.bin') && /linha 2/.test(doRemoto(r, 'notas.md')))
}))

// o commit da manha sem internet nao depende do add da tarde
test('5.118: commit que esperava a internet sobe mesmo quando o add desta resposta falha', () => comTrava(5, (r, trava) => {
  rmSync(trava)
  git(r.a, 'remote', 'set-url', 'origin', 'http://127.0.0.1:9/nada.git')
  writeFileSync(join(r.a, 'proposta-da-manha.md'), 'quatro horas de trabalho\n')
  assert.equal(autoSync(r.a, AGORA), 'sem-internet')
  git(r.a, 'remote', 'set-url', 'origin', r.remoto)
  writeFileSync(trava, '')
  writeFileSync(join(r.a, 'da-tarde.md'), 'x\n')
  assert.equal(autoSync(r.a, AGORA, { gitVivo: () => false }), 'falhou')
  assert.ok(temNoRemoto(r, 'proposta-da-manha.md') && !temNoRemoto(r, 'da-tarde.md'))
  assert.match(avisoDe(r.a), /Outro programa está usando o backup/, 'o aviso do add continua')
}))

test('5.118: trava velha com git vivo no computador fica no lugar, e o aviso diz', () => comTrava(31, async (r, trava) => {
  // git de verdade parado esperando a entrada: quem ve ele e a lista de processos real, sem funcao de mentira
  const vivo = spawn('git', ['cat-file', '--batch'], { cwd: r.b, stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true })
  const fim = new Promise(ok => vivo.on('close', ok))
  try {
    assert.equal(autoSync(r.a, AGORA), 'falhou')
    ficouParado(r, trava)
  } finally { vivo.stdin.end(); await fim }
}))

test('5.118: trava nova do git fica no lugar mesmo sem git vivo, e o aviso diz', () => comTrava(29, (r, trava) => {
  assert.equal(autoSync(r.a, AGORA, { gitVivo: () => false }), 'falhou')
  ficouParado(r, trava)
  // canario: solta a trava, o mesmo projeto manda
  rmSync(trava)
  assert.equal(autoSync(r.a, AGORA), 'enviado')
}))

// sem o programa, prazo estourado no meio da lista, resposta que nao e a lista: nada disso prova que nao tem git vivo
test('5.118: temGitVivo so diz que nao tem quando a lista de processos respondeu inteira e sem git', () => {
  const lista = (...nomes) => nomes.map((n, i) => `"${n}","${i ? 90000 + i : process.pid}","Console","1","9.040 K"\r\n`).join('')
  // lista de processos sem prazo prenderia o hook inteiro
  const comPrazo = r => (programa, args, opcoes) => { assert.ok(opcoes.timeout > 0 && opcoes.timeout <= 30000, programa); return r }
  const win = r => temGitVivo('win32', comPrazo(r)), mac = r => temGitVivo('darwin', comPrazo(r))
  const semGit = lista('node.exe', 'GitHubDesktop.exe', 'git-credential-manager.exe')
  assert.equal(win({ status: 0, stdout: semGit }), false, 'canario: a lista respondeu, e nenhum e o git')
  assert.equal(mac({ status: 1, stdout: '' }), false, 'canario: o pgrep procurou e nao achou')
  assert.equal(win({ status: 0, stdout: lista('node.exe', 'git.exe') }), true)
  assert.equal(mac({ status: 0, stdout: '90001\n' }), true)
  assert.equal(win({ status: null, stdout: semGit }), true, 'a lista estourou o prazo no meio')
  assert.equal(win({ status: null, stdout: null }), true, 'sem o tasklist')
  assert.equal(win({ status: 0, stdout: 'INFORMACOES: nenhuma tarefa em execucao\r\n' }), true, 'a resposta nao e a lista')
  assert.equal(mac({ status: null, stdout: null }), true, 'sem o pgrep')
  assert.equal(mac({ status: 3, stdout: '' }), true, 'o pgrep deu erro')
})

// hook cancelado no meio deixa trava e nao avisa ninguem. Sem timeout no settings.json, o prazo de um hook de comando e 600 s
// (code.claude.com/docs/en/hooks, Timeouts, conferido em 2026-12-30)
test('5.118: o pior caminho da rodada cabe no prazo que o Claude Code da ao hook do fim da resposta', () => {
  const settings = JSON.parse(readFileSync(fileURLToPath(new URL('../settings.json', import.meta.url)), 'utf8'))
  const hook = settings.hooks.Stop.flatMap(b => b.hooks).find(h => h.command.includes('auto-sync.mjs'))
  assert.ok(hook, 'canario: achou o hook do backup no settings do molde')
  const prazo = (hook.timeout ?? 600) * 1000
  assert.ok(PIOR_CAMINHO_MS <= prazo - 30000, `${PIOR_CAMINHO_MS} ms nao deixam 30 s de folga dentro de ${prazo} ms`)
})

// filtro obrigatorio que falha: o git recusa o arquivo em qualquer sistema, como faz com o que outro programa prende no Windows
function prender(dir, nomes) {
  git(dir, 'config', 'filter.preso.clean', 'false')
  git(dir, 'config', 'filter.preso.required', 'true')
  mkdirSync(join(dir, '.git', 'info'), { recursive: true })
  writeFileSync(join(dir, '.git', 'info', 'attributes'), nomes + ' filter=preso\n')
}
const soltar = dir => rmSync(join(dir, '.git', 'info', 'attributes'))

test('5.118: arquivo que nao deixa ser copiado para tudo e avisa, com o erro do git sem a enxurrada de fim de linha', () => {
  const r = montar()
  try {
    prender(r.a, 'planilha.xlsx')
    writeFileSync(join(r.a, 'planilha.xlsx'), 'aberta no Excel')
    writeFileSync(join(r.a, 'aula.md'), 'linha 1\nlinha 2\n')
    // o que o instalador do Git deixa ligado no Windows
    git(r.a, 'config', 'core.autocrlf', 'true')
    assert.match(spawnSync('git', ['-C', r.a, 'add', '-A'], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } }).stderr, /LF will be replaced[\s\S]*fatal/, 'canario: o add recusa e avisa de fim de linha')
    assert.equal(autoSync(r.a, AGORA), 'falhou')
    assert.match(avisoDe(r.a), /pra resolver\.\nUm arquivo desta pasta[^\n]*a próxima resposta tenta de novo\.\nErro do git:\nerror: external filter/)
    assert.doesNotMatch(avisoDe(r.a), /LF will be replaced/)
    assert.ok(!temNoRemoto(r, 'aula.md'))
    soltar(r.a)
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.ok(temNoRemoto(r, 'aula.md') && temNoRemoto(r, 'planilha.xlsx'))
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

const KB = 1024
test('5.118: o arquivo que o Office cria com a planilha aberta nao para o backup', () => {
  const r = montar()
  try {
    prender(r.a, '~$*')
    mkdirSync(join(r.a, 'planilhas'))
    for (const preso of ['~$raiz.xlsx', join('planilhas', '~$caixa.xlsx')]) writeFileSync(join(r.a, preso), 'dono')
    writeFileSync(join(r.a, 'planilhas', 'caixa.xlsx'), 'planilha')
    assert.notEqual(spawnSync('git', ['-C', r.a, 'add', '-A']).status, 0, 'canario: o add sem tirar eles recusa')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.ok(temNoRemoto(r, 'planilhas/caixa.xlsx'))
    assert.ok(!existsSync(join(r.a, '.backup-falhou')))
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

// gancho do proprio git, em sh, pra fazer o papel de outro programa ou da internet lenta
function gancho(dir, nome, linhas) {
  mkdirSync(join(dir, '.git', 'hooks'), { recursive: true })
  writeFileSync(join(dir, '.git', 'hooks', nome), ['#!/bin/sh', ...linhas, ''].join('\n'), { mode: 0o755 })
}
const barraNormal = p => p.replaceAll(sep, '/')

// outro programa pega a trava do git logo depois do add: o reset que tira a chave do envio falhava calado, e ela subia no commit
test('5.118: chave que nao sai do envio para a rodada inteira; trava que dura um instante so faz esperar', () => {
  for (const instante of [false, true]) {
    const r = montar()
    try {
      const trava = barraNormal(travaDoGit(r.a)), ja = barraNormal(join(r.raiz, 'ja'))
      gancho(r.a, 'post-index-change', [`[ -e "${ja}" ] && exit 0`, `: > "${ja}"`, `: > "${trava}"`, ...(instante ? [`(sleep 1; rm -f "${trava}") > /dev/null 2>&1 &`] : [])])
      writeFileSync(join(r.a, 'anotacoes.md'), `a chave: ${CHAVE_FALSA}\n`)
      writeFileSync(join(r.a, 'outro.md'), 'normal\n')
      const antes = git(r.a, 'rev-parse', 'HEAD'), veio = autoSync(r.a, AGORA)
      assert.ok(existsSync(ja), 'canario: o gancho pegou a trava')
      assert.ok(!temNoRemoto(r, 'anotacoes.md'), 'a chave subiu')
      if (instante) {
        assert.equal(veio, 'enviado')
        assert.ok(temNoRemoto(r, 'outro.md'))
        continue
      }
      assert.equal(veio, 'falhou')
      assert.equal(git(r.a, 'rev-parse', 'HEAD'), antes, 'nada commitado')
      assert.match(avisoDe(r.a), /um erro que o sistema não esperava[^\n]*A próxima resposta tenta de novo\.\nErro:\nnão consegui tirar do envio o arquivo anotacoes\.md, que não pode subir: [^\n]*index\.lock/)
      rmSync(travaDoGit(r.a))
      assert.equal(autoSync(r.a, AGORA), 'enviado')
      assert.ok(temNoRemoto(r, 'outro.md') && !temNoRemoto(r, 'anotacoes.md'))
    } finally { rmSync(r.raiz, { recursive: true, force: true, maxRetries: 50, retryDelay: 100 }) }
  }
})

test('5.118: erro que ninguem esperava vira aviso, e a rodada seguinte roda', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, 'notas.md'), 'linha 1\nlinha 2\n')
    assert.equal(autoSync(r.a, AGORA, { conferirSegredo: () => { throw new Error('quebrou no meio') } }), 'falhou')
    assert.match(avisoDe(r.a), /pra resolver\.\nO backup parou no meio[^\n]*A próxima resposta tenta de novo\.\nErro:\nquebrou no meio/)
    assert.equal(autoSync(r.a, AGORA), 'enviado', 'a trava da rodada saiu')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

// poucoBytes 0: aqui todo envio conta como grande. gitVivo fixo, porque os outros testes tem git rodando neste computador
test('5.118: envio que estoura o prazo avisa o que fazer, nao puxa por cima e nao tenta de novo a cada resposta', () => {
  const r = montar(), solta = join(r.raiz, 'solta'), vezes = join(r.raiz, 'vezes'), grande = { poucoBytes: 0, gitVivo: () => false }
  const envios = () => readFileSync(vezes, 'utf8').length
  try {
    writeFileSync(join(r.b, 'do-b.md'), 'veio do outro\n')
    assert.equal(autoSync(r.b, AGORA), 'enviado', 'canario: o outro computador mandou antes')
    gancho(r.a, 'pre-push', [`printf x >> "${barraNormal(vezes)}"`, `while [ ! -e "${barraNormal(solta)}" ]; do sleep 0.1; done`])
    writeFileSync(join(r.a, 'do-a.md'), 'novo\n')
    // a espera se conta da hora em que o aviso foi gravado: aqui vale o relogio de verdade
    assert.equal(autoSync(r.a, new Date(), { ...grande, prazoEnvioMs: 2000 }), 'falhou')
    assert.match(avisoDe(r.a), /pra resolver\.\nO envio demorou demais[^\n]*O \/syncar manda por trás, sem prazo[^\n]*\nErro do git:\n[^\n]*ETIMEDOUT/)
    assert.ok(!existsSync(join(r.a, 'do-b.md')), 'com o tempo esgotado, a rodada acaba ali')
    assert.equal(envios(), 1, 'canario: o gancho conta os envios')
    // a resposta seguinte guarda o trabalho no computador e nao fica mais 2 minutos esperando
    const aviso = avisoDe(r.a)
    writeFileSync(join(r.a, 'da-tarde.md'), 'x\n')
    assert.equal(autoSync(r.a, new Date(Date.now() + 29 * 60 * 1000), grande), 'falhou')
    assert.deepEqual([envios(), avisoDe(r.a), git(r.a, 'status', '--porcelain')], [1, aviso, ''], 'salvo no computador, sem envio novo, com o aviso no lugar')
    writeFileSync(solta, '')
    // passada a espera, com um git vivo pode ser o /syncar mandando por tras: dois envios juntos dividem a internet e prendem a resposta
    assert.equal(autoSync(r.a, new Date(Date.now() + 31 * 60 * 1000), { ...grande, gitVivo: () => true }), 'falhou')
    assert.deepEqual([envios(), avisoDe(r.a)], [1, aviso])
    // sem git vivo, vai sozinho
    assert.equal(autoSync(r.a, new Date(Date.now() + 31 * 60 * 1000), grande), 'puxado-e-enviado')
    assert.ok(temNoRemoto(r, 'do-a.md') && temNoRemoto(r, 'da-tarde.md') && !existsSync(join(r.a, '.backup-falhou')))
  } finally {
    writeFileSync(solta, '')
    rmSync(r.raiz, { recursive: true, force: true, maxRetries: 50, retryDelay: 100 })
  }
})

// a foto ja subiu por tras, ou a rede que nao respondia voltou: o texto novo ficava meia hora esperando por causa do aviso
test('5.118: depois do estouro, envio pequeno vai na resposta seguinte, e o aviso dele nao fala em foto', () => {
  const r = montar(), solta = join(r.raiz, 'solta')
  try {
    // a rede que nao responde: segura uns 15 s e deixa passar, entao so o prazo mais curto que isso devolve falhou
    gancho(r.a, 'pre-push', ['i=0', `while [ ! -e "${barraNormal(solta)}" ] && [ $i -lt 150 ]; do sleep 0.1; i=$((i+1)); done`])
    writeFileSync(join(r.a, 'um.md'), 'x\n')
    assert.equal(autoSync(r.a, new Date(), { prazoEnvioMs: 2000 }), 'falhou')
    assert.match(avisoDe(r.a), /pra resolver\.\nO envio demorou demais[^\n]*pouca coisa[^\n]*A próxima resposta tenta de novo\.\nErro do git:\n[^\n]*ETIMEDOUT/)
    assert.doesNotMatch(avisoDe(r.a), /foto|meia hora/)
    // a rede segue sem responder: tenta de novo, com o prazo curto, e a pessoa nao espera os 2 minutos em cada resposta
    assert.equal(autoSync(r.a, new Date(), { prazoEnvioMs: 60000, poucoMs: 2000 }), 'falhou')
    writeFileSync(solta, '')
    writeFileSync(join(r.a, 'dois.md'), 'x\n')
    assert.equal(autoSync(r.a, new Date(), { gitVivo: () => true }), 'enviado', 'nem a hora nem o git vivo seguram o que e pequeno')
    assert.ok(temNoRemoto(r, 'um.md') && temNoRemoto(r, 'dois.md') && !existsSync(join(r.a, '.backup-falhou')))
    // 3 MB que nao encolhem ja contam como grande
    writeFileSync(join(r.a, '.backup-falhou'), 'O envio demorou demais e parou no meio.\n')
    writeFileSync(join(r.a, 'foto.bin'), randomBytes(3 * 1024 * 1024))
    assert.equal(autoSync(r.a, new Date()), 'falhou')
    assert.ok(!temNoRemoto(r, 'foto.bin'))
  } finally {
    writeFileSync(solta, '')
    rmSync(r.raiz, { recursive: true, force: true, maxRetries: 50, retryDelay: 100 })
  }
})

test('5.118: resolvido pelo /syncar, que apaga o aviso, o envio volta na resposta seguinte', () => {
  const r = montar()
  try {
    writeFileSync(join(r.a, '.backup-falhou'), 'O envio demorou demais e parou no meio.\n')
    writeFileSync(join(r.a, 'um.md'), 'x\n')
    assert.equal(autoSync(r.a, new Date(), { poucoBytes: 0 }), 'falhou', 'canario: com o aviso no lugar, espera')
    rmSync(join(r.a, '.backup-falhou'))
    writeFileSync(join(r.a, 'dois.md'), 'x\n')
    assert.equal(autoSync(r.a, new Date(), { poucoBytes: 0 }), 'enviado')
    assert.ok(temNoRemoto(r, 'um.md') && temNoRemoto(r, 'dois.md'))
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

// pasta que veio de outro computador ou de HD externo: o git recusa pelo dono, e o backup saia calado como pasta sem git
test('5.118: pasta com git que o Git nao abre avisa, e o --idade diz por que', () => {
  const r = montar(), antes = process.env.GIT_TEST_ASSUME_DIFFERENT_OWNER
  try {
    process.env.GIT_TEST_ASSUME_DIFFERENT_OWNER = '1'
    assert.notEqual(spawnSync('git', ['-C', r.a, 'rev-parse', '--git-dir']).status, 0, 'canario: o git recusa a pasta')
    assert.equal(autoSync(r.a, AGORA), 'falhou')
    assert.match(avisoDe(r.a), /pra resolver\.\nO Git não abriu esta pasta[^\n]*\nErro do git:\n[^\n]*dubious ownership/)
    assert.match(idadeBackup(r.a).linha, /^Backup vermelho: o Git não abriu esta pasta/)
  } finally {
    if (antes === undefined) delete process.env.GIT_TEST_ASSUME_DIFFERENT_OWNER
    else process.env.GIT_TEST_ASSUME_DIFFERENT_OWNER = antes
    rmSync(r.raiz, { recursive: true, force: true })
  }
})

// Com push.autoSetupRemote ou push.default=current o git manda sozinho o primeiro envio, por cima da conferencia do cofre aberto,
// que e do /syncar
test('5.118: o primeiro envio fica pro /syncar, mesmo com o git configurado pra mandar sozinho', () => {
  for (const [nome, valor] of [['push.autoSetupRemote', 'true'], ['push.default', 'current']]) {
    const raiz = mkdtempSync(join(tmpdir(), 'auto-sync-primeiro-'))
    try {
      const cofre = join(raiz, 'cofre.git'), dir = join(raiz, 'projeto')
      execFileSync('git', ['init', '-q', '--bare', '-b', 'main', cofre])
      mkdirSync(dir)
      git(dir, 'init', '-q', '-b', 'main')
      configurar(dir)
      git(dir, 'config', nome, valor)
      git(dir, 'remote', 'add', 'origin', cofre)
      writeFileSync(join(dir, '.gitignore'), GI_BASE)
      writeFileSync(join(dir, 'notas.md'), 'x\n')
      // na resposta seguinte, sem nada novo, o projeto inteiro continua por mandar: a rodada nao pode responder "nada"
      assert.equal(autoSync(dir, AGORA), 'falhou', nome)
      rmSync(join(dir, '.backup-falhou'))
      assert.equal(autoSync(dir, AGORA), 'falhou', nome)
      assert.match(avisoDe(dir), /pra resolver\.\nO primeiro envio desta pasta é do \/syncar, que antes confere se o cofre no GitHub está fechado\./, nome)
      assert.equal(execFileSync('git', ['--git-dir', cofre, 'for-each-ref'], { encoding: 'utf8' }), '', 'nada chegou no cofre: ' + nome)
      // canario: feito o primeiro envio, o backup de cada resposta segue sozinho
      git(dir, 'push', '-q', '-u', 'origin', 'main')
      writeFileSync(join(dir, 'notas.md'), 'y\n')
      assert.equal(autoSync(dir, AGORA), 'enviado', nome)
      // conversa em ramo separado: o cofre ja recebeu o projeto, e o recado do primeiro envio mandaria pro lugar errado
      git(dir, 'config', '--unset', nome)
      git(dir, 'checkout', '-q', '-b', 'claude/proposta')
      writeFileSync(join(dir, 'notas.md'), 'z\n')
      assert.equal(autoSync(dir, AGORA), 'falhou', nome)
      assert.match(avisoDe(dir), /claude\/proposta has no upstream branch/)
    } finally { rmSync(raiz, { recursive: true, force: true }) }
  }
})

// projeto que nasceu de um modelo baixado guarda o endereco dele com outro nome: o que veio de la nao prova que o cofre da pessoa ja
// recebeu alguma coisa, e o primeiro envio ia sem ninguem conferir se ele esta fechado
test('5.118: o que veio do cofre de um modelo nao libera o primeiro envio', () => {
  const r = montar()
  try {
    const cofre = join(r.raiz, 'cofre-dela.git')
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', cofre])
    git(r.b, 'remote', 'rename', 'origin', 'upstream')
    git(r.b, 'branch', '--unset-upstream')
    git(r.b, 'remote', 'add', 'origin', cofre)
    git(r.b, 'config', 'push.default', 'current')
    assert.match(git(r.b, 'branch', '-r'), /upstream\/main/, 'canario: o ramo do modelo esta la')
    writeFileSync(join(r.b, 'notas.md'), 'do negocio\n')
    assert.equal(autoSync(r.b, AGORA), 'falhou')
    assert.match(avisoDe(r.b), /primeiro envio desta pasta é do \/syncar/)
    assert.equal(execFileSync('git', ['--git-dir', cofre, 'for-each-ref'], { encoding: 'utf8' }), '', 'nada chegou no cofre')
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})

// a pasta grande que agora passa no add tem lista grande: acima de 1 MB (o padrao do Node) o git era morto, a conferencia
// lancava e o backup parava calado
test('5.118: lista do que esta preparado com mais de 1 MB nao derruba a conferencia', () => {
  const dir = mkdtempSync(join(tmpdir(), 'auto-sync-lista-'))
  try {
    git(dir, 'init', '-q', '-b', 'main')
    configurar(dir)
    writeFileSync(join(dir, 'nota.md'), 'normal\n')
    const blob = git(dir, 'hash-object', '-w', 'nota.md')
    // nome curto de proposito: caminho de mais de 259 letras fica fora por outro motivo no Windows
    const nomes = Array.from({ length: 11_000 }, (_, i) => `fotos/${String(i).padStart(5, '0')}-${'foto-do-produto-'.repeat(6)}.jpg`)
    assert.ok(nomes.join('').length > 1024 * 1024, 'canario: a lista passa de 1 MB')
    execFileSync('git', ['-C', dir, 'update-index', '--index-info'], { input: nomes.map(n => `100644 ${blob}\t${n}\n`).join('') })
    writeFileSync(join(dir, 'config.md'), `chave = ${CHAVE_FALSA}\n`)
    git(dir, 'add', 'config.md')
    assert.deepEqual(conferirPreparados(dir), [{ rel: 'config.md', motivo: 'tem cara de chave de API' }])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// a pessoa tira a chave do arquivo, ou apaga ele, enquanto o add das fotos ainda roda: a conferencia lia o disco, ja limpo, e a copia
// preparada subia com a chave
test('5.118: o que se confere e a copia que vai subir, mesmo que o arquivo mude ou suma do disco depois do add', () => {
  const dir = mkdtempSync(join(tmpdir(), 'auto-sync-copia-'))
  try {
    git(dir, 'init', '-q', '-b', 'main')
    configurar(dir)
    const chave = `a chave: ${CHAVE_FALSA}\n`
    for (const [nome, corpo] of [['mudou é.md', chave], ['sumiu.md', chave], ['encolheu.bin', Buffer.alloc(3 * KB, 1)], ['ficou suja.md', 'limpo\n'], ['igual.md', 'limpo\n']]) writeFileSync(join(dir, nome), corpo)
    git(dir, 'add', '.')
    assert.equal(conferirPreparados(dir, 2 * KB).length, 3, 'canario: com o disco igual a copia, os tres se seguram')
    // o git nao conta que este mudou, e o disco nao entrega: na duvida, a copia responde
    writeFileSync(join(dir, 'escondido.md'), chave)
    git(dir, 'add', 'escondido.md')
    git(dir, 'update-index', '--skip-worktree', 'escondido.md')
    rmSync(join(dir, 'escondido.md'))
    // as duas marcas que mandam o git nao olhar o disco: a pessoa limpou o arquivo, e a copia preparada segue com a chave
    for (const [nome, marca] of [['marcado.md', '--skip-worktree'], ['assumido.md', '--assume-unchanged']]) {
      writeFileSync(join(dir, nome), chave)
      git(dir, 'add', nome)
      git(dir, 'update-index', marca, nome)
      writeFileSync(join(dir, nome), 'limpo\n')
    }
    assert.equal(git(dir, 'diff', '--name-only'), '', 'canario: pro git, nada mudou')
    writeFileSync(join(dir, 'mudou é.md'), 'a chave: no .env\n')
    rmSync(join(dir, 'sumiu.md'))
    writeFileSync(join(dir, 'encolheu.bin'), 'x')
    writeFileSync(join(dir, 'ficou suja.md'), chave)
    assert.deepEqual(conferirPreparados(dir, 2 * KB).sort((a, b) => (a.rel < b.rel ? -1 : 1)), [
      { rel: 'assumido.md', motivo: 'tem cara de chave de API' },
      { rel: 'encolheu.bin', motivo: 'passa de 0 MB' },
      { rel: 'escondido.md', motivo: 'tem cara de chave de API' },
      { rel: 'marcado.md', motivo: 'tem cara de chave de API' },
      { rel: 'mudou é.md', motivo: 'tem cara de chave de API' },
      { rel: 'sumiu.md', motivo: 'tem cara de chave de API' },
    ])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('5.118: chave tirada do arquivo no meio do add nao sobe, e a versao limpa vai na resposta seguinte', () => {
  const r = montar(), ja = barraNormal(join(r.raiz, 'ja'))
  try {
    gancho(r.a, 'post-index-change', [`[ -e "${ja}" ] && exit 0`, `: > "${ja}"`, "echo 'a chave: no .env' > anotacoes.md"])
    writeFileSync(join(r.a, 'anotacoes.md'), `a chave: ${CHAVE_FALSA}\n`)
    writeFileSync(join(r.a, 'outro.md'), 'normal\n')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.ok(existsSync(ja), 'canario: o gancho mexeu no arquivo depois do add')
    assert.ok(temNoRemoto(r, 'outro.md') && !temNoRemoto(r, 'anotacoes.md'), 'a chave subiu')
    assert.equal(autoSync(r.a, AGORA), 'enviado')
    assert.match(doRemoto(r, 'anotacoes.md'), /no \.env/)
    assert.doesNotMatch(execFileSync('git', ['--git-dir', r.remoto, 'log', '-p', '--all'], { encoding: 'utf8' }), new RegExp(CHAVE_FALSA))
  } finally { rmSync(r.raiz, { recursive: true, force: true }) }
})
