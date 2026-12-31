// O cofre do GitHub: privado pede as duas provas (404 sem login e o ls-remote com o login da pessoa), e o endereco do
// origin, que pode trazer usuario e senha dentro, nunca sai. Nada aqui toca na rede: o GitHub e um servidor de mentira
// desta maquina, e o git de verdade so conversa com um repositorio local, por um ssh de mentira.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { execFile, execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { conferirCofre, PRAZO_SITE_MS } from './conferir-cofre.mjs'

const SCRIPT = fileURLToPath(new URL('./conferir-cofre.mjs', import.meta.url))
const COFRE = 'https://github.com/dona-bia/loja.git'
// iscas montadas em pedacos, pra varredura de chave do kit nao acusar o teste
const USUARIO = 'usuaria' + 'isca'
const SENHA = 'Isca' + 'Da' + 'Porta' + '77'
const TOKEN = 'ghp' + '_' + 'IscaDaBia'.repeat(4)

// GitHub de mentira: responde sempre o mesmo status (null: nunca responde) e guarda cada pedido
async function comSite(status, fn) {
  const pedidos = []
  const servidor = createServer((req, res) => { pedidos.push(req); if (status) { res.writeHead(status); res.end() } })
  await new Promise(pronto => servidor.listen(0, '127.0.0.1', pronto))
  try { return await fn(`http://127.0.0.1:${servidor.address().port}`, pedidos) } finally {
    servidor.closeAllConnections()
    await new Promise(fechou => servidor.close(fechou))
  }
}

// git de mentira: a pasta e o topo do proprio repositorio, com o origin dado, e o ls-remote devolve o que o teste pedir
function programas(origin, { ls = { status: 0 } } = {}) {
  const chamadas = []
  const rodar = (programa, args, opcoes) => {
    chamadas.push({ args, opcoes })
    if (args.includes('--show-prefix')) return { status: 0, stdout: '\n' }
    if (args.includes('get-url')) return origin ? { status: 0, stdout: origin + '\n' } : { status: 2, stdout: '' }
    return ls
  }
  return { rodar, chamadas, login: () => chamadas.filter(c => c.args.includes('ls-remote')) }
}

test('200 sem login e publico: diz o endereco limpo e nem chega a pedir o login', async () => {
  const p = programas(COFRE)
  const r = await comSite(200, api => conferirCofre('.', { api, rodar: p.rodar }))
  assert.equal(r.resposta, 'publico')
  assert.ok(r.motivo.includes('https://github.com/dona-bia/loja'), r.motivo)
  assert.equal(p.login().length, 0)
})

test('404 sem login e o login enxergando: privado', async () => {
  const p = programas(COFRE)
  const r = await comSite(404, api => conferirCofre('.', { api, rodar: p.rodar }))
  assert.equal(r.resposta, 'privado', r.motivo)
  assert.equal(p.login().length, 1, 'canario: o login foi conferido')
})

test('404 sem o login enxergar: nao-conferi, porque endereco errado responde igual a cofre privado', async () => {
  const p = programas(COFRE, { ls: { status: 128 } })
  const r = await comSite(404, api => conferirCofre('.', { api, rodar: p.rodar }))
  assert.equal(p.login().length, 1, 'canario: o login foi conferido')
  assert.equal(r.resposta, 'nao-conferi')
  assert.match(r.motivo, /login deste computador/)
})

test('login que nao termina no prazo: nao-conferi, com o recado de terminar na janela que ja esta aberta', async () => {
  const p = programas(COFRE, { ls: { status: null, error: Object.assign(new Error('spawnSync git ETIMEDOUT'), { code: 'ETIMEDOUT' }) } })
  const r = await comSite(404, api => conferirCofre('.', { api, rodar: p.rodar }))
  assert.equal(r.resposta, 'nao-conferi')
  assert.match(r.motivo, /não terminou a tempo; termina na janela que ficou aberta/)
})

test('o ls-remote nunca pergunta senha no terminal, e os prazos somados cabem nos 120 s do terminal da IA', async () => {
  const p = programas(COFRE)
  await comSite(404, api => conferirCofre('.', { api, rodar: p.rodar }))
  const [{ args, opcoes }] = p.login()
  assert.deepEqual(args.slice(-2), ['ls-remote', 'origin'])
  assert.equal(opcoes.env.GIT_TERMINAL_PROMPT, '0')
  assert.equal(opcoes.env.SSH_ASKPASS_REQUIRE, 'force')
  const prazos = [PRAZO_SITE_MS, ...p.chamadas.map(c => c.opcoes.timeout)]
  assert.ok(prazos.length > 2 && prazos.every(ms => ms > 0), `falta prazo: ${prazos}`)
  assert.ok(prazos.reduce((a, b) => a + b) < 120000, `prazos: ${prazos}`)
})

test('rede fora, GitHub mudo, GitHub pedindo tempo e erro dele: nao-conferi com o motivo, sem tentar o login', async () => {
  const morto = await comSite(200, api => api)
  // prazo curto so no mudo: nos outros a resposta tem de chegar, mesmo com o computador ocupado
  const casos = [
    [fn => fn(morto), /internet fora/], [fn => comSite(null, fn), /internet fora/, 300],
    [fn => comSite(403, fn), /pediu um tempo.*navegador/], [fn => comSite(429, fn), /pediu um tempo.*navegador/], [fn => comSite(500, fn), /erro 500/],
  ]
  for (const [com, motivo, prazoSite] of casos) {
    const p = programas(COFRE)
    const r = await com(api => conferirCofre('.', { api, rodar: p.rodar, prazoSite }))
    assert.equal(r.resposta, 'nao-conferi', String(motivo))
    assert.match(r.motivo, motivo)
    assert.equal(p.login().length, 0)
  }
})

test('todo jeito de endereco do GitHub chega no mesmo cofre, e a pergunta vai sem login nenhum', async () => {
  const jeitos = [
    COFRE, 'https://github.com/dona-bia/loja', 'https://github.com/dona-bia/loja/', 'https://www.github.com/dona-bia/loja',
    `https://${USUARIO}@github.com/dona-bia/loja.git`, `https://${USUARIO}:${SENHA}@github.com/dona-bia/loja.git`,
    `https://${USUARIO}:${SENHA}@7@github.com/dona-bia/loja.git`, `https://${TOKEN}@github.com/dona-bia/loja.git`,
    'git@github.com:dona-bia/loja.git', 'ssh://git@github.com/dona-bia/loja.git', 'ssh://git@ssh.github.com:443/dona-bia/loja.git',
  ]
  for (const origin of jeitos) {
    const p = programas(origin)
    await comSite(200, async (api, pedidos) => {
      const r = await conferirCofre('.', { api, rodar: p.rodar })
      assert.equal(r.resposta, 'publico', `${origin}: ${r.motivo}`)
      assert.deepEqual(pedidos.map(q => q.url), ['/repos/dona-bia/loja'], origin)
      assert.ok(!('authorization' in pedidos[0].headers) && !('cookie' in pedidos[0].headers), origin)
    })
  }
})

test('sem origin, fora do GitHub ou endereco que nao da pra ler: nao-conferi, sem perguntar nada', async () => {
  const jeitos = [
    '', 'https://gitlab.com/dona-bia/loja.git', 'https://github.com.exemplo.com/dona-bia/loja.git', 'https://github.com/dona-bia',
    'https://github.com/dona-bia/lo%6aa.git', 'https://[github.com/dona-bia/loja.git', '/cofres/loja.git', 'git@outro-lugar:dona-bia/loja.git',
  ]
  for (const origin of jeitos) {
    const p = programas(origin)
    await comSite(200, async (api, pedidos) => {
      const r = await conferirCofre('.', { api, rodar: p.rodar })
      assert.equal(r.resposta, 'nao-conferi', origin)
      assert.match(r.motivo, origin ? /não é de um cofre do GitHub/ : /ainda não está ligada/)
      assert.equal(pedidos.length + p.login().length, 0, origin)
    })
  }
})

// git de verdade em tudo, menos no login. A pasta de dentro sem .git proprio respondia pelo cofre da pasta-mae, e pasta que o
// git nao le (de outro dono, num HD externo) virava "ainda nao esta ligada", que leva a criar outro cofre
test('git de verdade: pasta dentro de outra, pasta sem cofre e pasta que o git nao le saem cada uma com o seu motivo', async () => {
  const mae = mkdtempSync(join(tmpdir(), 'conferir-cofre-'))
  try {
    const dentro = join(mae, 'projeto-novo')
    mkdirSync(dentro)
    const conferir = (dir, extra = {}) => comSite(404, api => conferirCofre(dir, { api, rodar: (programa, args, opcoes) =>
      args.includes('ls-remote') ? { status: 0 }
        : spawnSync(programa, args, { ...opcoes, env: { ...process.env, GIT_CONFIG_GLOBAL: join(mae, 'vazio'), GIT_CONFIG_NOSYSTEM: '1', ...extra } }) }))
    const motivo = async (...a) => { const r = await conferir(...a); assert.equal(r.resposta, 'nao-conferi', r.motivo); return r.motivo }
    assert.match(await motivo(mae), /ainda não tem cofre próprio/, 'pasta sem git nenhum')
    execFileSync('git', ['init', '-q', mae])
    assert.match(await motivo(mae), /ainda não está ligada a um cofre/)
    execFileSync('git', ['-C', mae, 'remote', 'add', 'origin', 'https://github.com/dona-bia/pasta-mae.git'])
    assert.equal((await conferir(mae)).resposta, 'privado', 'canario: a pasta-mae tem cofre, e fechado')
    assert.match(await motivo(dentro), /ainda não tem cofre próprio/)
    assert.match(await motivo(mae, { GIT_TEST_ASSUME_DIFFERENT_OWNER: '1' }), /não conseguiu ler esta pasta/)
  } finally { rmSync(mae, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
})

// o endereco de envio pode ser outro (pushurl): conferir so o de leitura diria "privado" com o backup indo pra um cofre aberto
test('pasta que le de um cofre e manda pra outro endereco: nao-conferi, sem perguntar nada', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'conferir-cofre-'))
  try {
    execFileSync('git', ['init', '-q', dir])
    execFileSync('git', ['-C', dir, 'remote', 'add', 'origin', COFRE])
    const conferir = () => comSite(404, async (api, pedidos) => ({ r: await conferirCofre(dir, { api, rodar: (programa, args, opcoes) => args.includes('ls-remote') ? { status: 0 } : spawnSync(programa, args, opcoes) }), pedidos }))
    assert.equal((await conferir()).r.resposta, 'privado', 'canario: com um endereco so, confere')
    // so pra outro cofre, e depois pros dois ao mesmo tempo, com o certo na frente
    const VITRINE = 'https://github.com/dona-bia/vitrine.git'
    for (const envios of [[['--push', VITRINE]], [['--push', COFRE], ['--add', '--push', VITRINE]]]) {
      for (const e of envios) execFileSync('git', ['-C', dir, 'remote', 'set-url', ...e.slice(0, -1), 'origin', e.at(-1)])
      const { r, pedidos } = await conferir()
      assert.equal(r.resposta, 'nao-conferi')
      assert.match(r.motivo, /manda o backup pra outro endereço/)
      assert.equal(pedidos.length, 0)
    }
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
})

// a linha de comando de verdade: o fetch vai pro GitHub de mentira por um --import, e o git conversa com o ssh de mentira
const DESVIO = api => 'data:text/javascript,' + encodeURIComponent(
  `const real = globalThis.fetch; globalThis.fetch = (u, o) => real(String(u).replace('https://api.github.com', '${api}'), o)`)
const SSH_FALSO = `import { spawnSync } from 'node:child_process'
if (process.env.COFRE_RECUSA) { console.error(process.env.COFRE_RECUSA); process.exit(128) }
process.exit(spawnSync('git', ['upload-pack', process.env.COFRE_LOCAL], { stdio: 'inherit' }).status)
`
const barraComum = p => p.split(String.fromCharCode(92)).join('/')

async function linhaDeComando(status, origin, recusa = '') {
  const dir = mkdtempSync(join(tmpdir(), 'conferir-cofre-'))
  try {
    execFileSync('git', ['init', '-q', dir])
    if (origin) execFileSync('git', ['-C', dir, 'remote', 'add', 'origin', origin])
    writeFileSync(join(dir, 'ssh-falso.mjs'), SSH_FALSO)
    const env = { ...process.env, COFRE_LOCAL: dir, COFRE_RECUSA: recusa, GIT_SSH_VARIANT: 'simple',
      GIT_SSH_COMMAND: `"${barraComum(process.execPath)}" "${barraComum(join(dir, 'ssh-falso.mjs'))}"` }
    return await comSite(status, api => new Promise(pronto => execFile(process.execPath, ['--import', DESVIO(api), SCRIPT, dir], { env, encoding: 'utf8' },
      (erro, stdout, stderr) => pronto({ saida: erro ? erro.code : 0, stdout, stderr }))))
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
}

test('linha de comando: uma linha so, e a saida 0 e so do privado', async () => {
  const ssh = 'git@github.com:dona-bia/loja.git'
  const privado = await linhaDeComando(404, ssh)
  const publico = await linhaDeComando(200, ssh)
  const nao = await linhaDeComando(404, ssh, 'ERROR: Repository not found.')
  assert.deepEqual([privado.saida, publico.saida, nao.saida], [0, 1, 2], JSON.stringify([privado, publico, nao]))
  assert.match(privado.stdout, /^privado: .+\n$/)
  assert.match(publico.stdout, /^publico: .+\n$/)
  assert.match(nao.stdout, /^nao-conferi: .+\n$/)
})

test('usuario, senha e token do endereco nunca saem, nem no erro', async () => {
  const iscas = [USUARIO, SENHA, TOKEN]
  const cofre = quem => `ssh://${quem}@github.com/dona-bia/loja.git`
  const casos = [
    [200, cofre(`${USUARIO}:${SENHA}`), '', 'publico'], [404, cofre(`${USUARIO}:${SENHA}`), '', 'privado'],
    [404, cofre(TOKEN), `fatal: unable to access 'https://${USUARIO}:${SENHA}@github.com/dona-bia/loja.git/': ${TOKEN}`, 'nao-conferi'],
    [500, cofre(`${USUARIO}:${SENHA}`), '', 'nao-conferi'],
    [200, `https://${USUARIO}:${SENHA}@gitlab.com/dona-bia/loja.git`, '', 'nao-conferi'],
    // o new URL() do Node poe o endereco inteiro dentro da excecao
    [200, `https://${USUARIO}:${SENHA}@[github.com/${TOKEN}/loja.git`, '', 'nao-conferi'],
    [200, `https://${TOKEN}/dona-bia/loja.git`, '', 'nao-conferi'],
  ]
  for (const [status, origin, recusa, resposta] of casos) {
    const r = await linhaDeComando(status, origin, recusa)
    assert.ok(r.stdout.startsWith(resposta + ': '), `canario: ${resposta} em ${JSON.stringify(r)}`)
    for (const isca of iscas) assert.ok(!(r.stdout + r.stderr).includes(isca), `vazou em ${resposta}: ${origin.length} letras de endereco`)
  }
})
