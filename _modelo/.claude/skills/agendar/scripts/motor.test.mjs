// Testes da rodada de um robo, com aviso, boot e cao de guarda simulados.
// Rodar: node --test motor.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync, utimesSync, mkdirSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rodarRobo, falhaAntesDeRodar, esperarRedePadrao, vigiarSeAgendado } from './motor.mjs'
import { caminhoTrava, travar, lerRegistro, registrar } from './registro.mjs'
import { FRASE_FORA_DA_ASSINATURA, chamarIa, acharClaude } from './lib/ia.mjs'

// o acharClaude de verdade com a pasta do usuario trocada: no Windows o homedir() nao segue o HOME vazio (achado da
// comum do plano da 5.78)
// comum do plano da 5.78); e o disco so vale dentro da casa, porque no Mac ele olha /opt/homebrew/bin (interna)
const acharSemNada = (o, casa) => acharClaude({ ...o, casa, existe: (p) => p.startsWith(casa) && existsSync(p) })

function cenario() {
  const raiz = mkdtempSync(join(tmpdir(), 'motor-'))
  const falas = []
  const armados = []
  const base = {
    raiz,
    argv: ['node', 'motor.mjs'],
    env: {},
    pastaTrava: raiz,
    agora: () => new Date(2026, 8, 24, 8, 0),
    avisar: async (texto) => { falas.push(texto); return { entregue: true } },
    esperarBoot: async () => false,
    esperarRede: async () => true,
    armar: (opts) => {
      const cao = { ...opts, desarmado: false, desarmar() { cao.desarmado = true } }
      armados.push(cao)
      return cao
    },
  }
  const caminhoLivro = join(raiz, 'robos', 'execucoes.jsonl')
  return {
    raiz, falas, armados, base, caminhoLivro,
    livro: () => lerRegistro(caminhoLivro),
    limpar: () => rmSync(raiz, { recursive: true, force: true }),
  }
}

function receita(extra = {}) {
  const estado = { rodadas: 0 }
  const r = {
    nome: 'robo-teste',
    quando: { tipo: 'diario', hora: '08:00' },
    prazoMinutos: 5,
    async conferirAcesso() { return { ok: true } },
    async rodar() { estado.rodadas++; return { avisos: [] } },
    ...extra,
  }
  return { r, estado }
}

test('rodada sem problema registra feito e fica calada', async () => {
  const c = cenario()
  const { r, estado } = receita()
  try {
    assert.deepEqual(await rodarRobo({ ...c.base, receita: r }), { resultado: 'feito', codigo: 0 })
    assert.equal(estado.rodadas, 1)
    const livro = c.livro()
    assert.equal(livro.length, 1)
    assert.equal(livro[0].chave, 'robo-teste:2026-09-24')
    assert.equal(livro[0].resultado, 'feito')
    assert.equal(c.falas.length, 0)
  } finally { c.limpar() }
})

test('segunda disparada no mesmo dia nao roda de novo', async () => {
  const c = cenario()
  const { r, estado } = receita()
  try {
    await rodarRobo({ ...c.base, receita: r })
    assert.deepEqual(await rodarRobo({ ...c.base, receita: r }), { resultado: 'ja-rodou', codigo: 0 })
    assert.equal(estado.rodadas, 1)
    assert.equal(c.livro().length, 1)
  } finally { c.limpar() }
})

test('acesso caido pula, avisa uma vez com o motivo e fecha o dia', async () => {
  const c = cenario()
  const { r, estado } = receita({ async conferirAcesso() { return { ok: false, motivo: 'o token do Mercado Livre venceu' } } })
  try {
    assert.deepEqual(await rodarRobo({ ...c.base, receita: r }), { resultado: 'pulou:acesso', codigo: 0 })
    assert.equal(c.falas.length, 1)
    assert.match(c.falas[0], /o token do Mercado Livre venceu/)
    assert.equal(c.livro()[0].motivo, 'o token do Mercado Livre venceu')
    assert.deepEqual(await rodarRobo({ ...c.base, receita: r }), { resultado: 'ja-rodou', codigo: 0 })
    assert.equal(c.falas.length, 1)
    assert.equal(estado.rodadas, 0)
  } finally { c.limpar() }
})

test('erro na rodada vira falhou com codigo 1, avisa, e a proxima disparada tenta de novo', async () => {
  const c = cenario()
  let vez = 0
  const { r } = receita({ async rodar() { vez++; if (vez === 1) throw new Error('api fora'); return { avisos: [] } } })
  try {
    assert.deepEqual(await rodarRobo({ ...c.base, receita: r }), { resultado: 'falhou', codigo: 1 })
    assert.equal(c.livro()[0].motivo, 'api fora')
    assert.equal(c.falas.length, 1)
    assert.match(c.falas[0], /deu erro e parou/)
    assert.deepEqual(await rodarRobo({ ...c.base, receita: r }), { resultado: 'feito', codigo: 0 })
    assert.equal(vez, 2)
  } finally { c.limpar() }
})

test('erro dentro de conferirAcesso vira falhou, nunca pulou', async () => {
  const c = cenario()
  const { r } = receita({ async conferirAcesso() { throw new Error('dns') } })
  try {
    assert.deepEqual(await rodarRobo({ ...c.base, receita: r }), { resultado: 'falhou', codigo: 1 })
    assert.equal(c.livro()[0].resultado, 'falhou')
  } finally { c.limpar() }
})

test('aviso da receita vai pro Telegram e o relatorio vai pra relatorios/', async () => {
  const c = cenario()
  const { r } = receita({ async rodar() { return { avisos: ['2 anuncios zerados', '  '], relatorio: '# estoque\n' } } })
  try {
    await rodarRobo({ ...c.base, receita: r })
    assert.equal(c.falas.length, 1)
    assert.equal(c.falas[0], 'robo-teste:\n2 anuncios zerados')
    assert.equal(readFileSync(join(c.raiz, 'relatorios', 'robo-teste-2026-09-24.md'), 'utf8'), '# estoque\n')
  } finally { c.limpar() }
})

test('receita que devolve nada ou avisos fora de lista fecha como feito sem quebrar', async () => {
  for (const volta of [undefined, { avisos: 'texto solto' }, { relatorio: 42 }]) {
    const c = cenario()
    const { r } = receita({ async rodar() { return volta } })
    try {
      assert.deepEqual(await rodarRobo({ ...c.base, receita: r }), { resultado: 'feito', codigo: 0 })
      assert.equal(c.falas.length, 0)
      assert.equal(existsSync(join(c.raiz, 'relatorios')), false)
    } finally { c.limpar() }
  }
})

test('disparo duplo ao mesmo tempo: a segunda sai como ocupado sem rodar', async () => {
  const c = cenario()
  let soltar
  let rodadas = 0
  const { r } = receita({ async rodar() { rodadas++; await new Promise((res) => { soltar = res }); return { avisos: [] } } })
  try {
    const primeira = rodarRobo({ ...c.base, receita: r })
    await new Promise((res) => setImmediate(res))
    assert.equal(typeof soltar, 'function', 'a primeira rodada tinha que estar dentro do rodar')
    assert.deepEqual(await rodarRobo({ ...c.base, receita: r }), { resultado: 'ocupado', codigo: 0 })
    soltar()
    assert.deepEqual(await primeira, { resultado: 'feito', codigo: 0 })
    assert.equal(rodadas, 1)
    assert.equal(c.livro().filter((l) => l.resultado === 'feito').length, 1)
  } finally { c.limpar() }
})

test('trava velha de rodada que morreu e removida, anotada, e a rodada segue', async () => {
  const c = cenario()
  const { r } = receita()
  const caminho = caminhoTrava(c.raiz, 'robo-teste', c.raiz)
  try {
    writeFileSync(caminho, '999')
    const velho = new Date(Date.now() - 60 * 60_000)
    utimesSync(caminho, velho, velho)
    assert.deepEqual(await rodarRobo({ ...c.base, receita: r }), { resultado: 'feito', codigo: 0 })
    assert.deepEqual(c.livro().map((l) => l.resultado), ['trava-velha-removida', 'feito'])
    assert.equal(existsSync(caminho), false)
  } finally { c.limpar() }
})

test('trava de rodada viva segura mesmo depois de a primeira ter comecado ha pouco', async () => {
  const c = cenario()
  const { r, estado } = receita()
  const viva = travar(caminhoTrava(c.raiz, 'robo-teste', c.raiz), 5 * 60_000)
  try {
    assert.equal(viva.ok, true)
    assert.deepEqual(await rodarRobo({ ...c.base, receita: r }), { resultado: 'ocupado', codigo: 0 })
    assert.equal(estado.rodadas, 0)
  } finally { viva.soltar(); c.limpar() }
})

test('modo teste sem Telegram mostra o aviso na tela e nunca grava recado', async () => {
  const c = cenario()
  const { r } = receita({ async rodar() { return { avisos: ['farinha acaba na quinta'] } } })
  const tela = []
  try {
    const res = await rodarRobo({ ...c.base, argv: ['node', 'motor.mjs', '--teste'], receita: r, naTela: (t) => tela.push(t) })
    assert.deepEqual(res, { resultado: 'feito', codigo: 0 })
    assert.deepEqual(c.falas, [], 'nao chamou o aviso, que gravaria recado')
    assert.equal(tela.length, 1)
    assert.match(tela[0], /^\[teste\] robo-teste:\nfarinha acaba na quinta/)
    assert.equal(existsSync(join(c.raiz, '_memoria', 'recados')), false)
    // rodada de verdade sem Telegram continua virando recado pelo aviso
    await rodarRobo({ ...c.base, receita: r, naTela: (t) => tela.push(t) })
    assert.equal(c.falas.length, 1)
  } finally { c.limpar() }
})

test('modo teste avisa mesmo sem problema e nao conta como a rodada do dia', async () => {
  const c = cenario()
  const { r, estado } = receita()
  try {
    const env = { TELEGRAM_TOKEN: 'x', TELEGRAM_CHAT_ID: '1' }
    const res = await rodarRobo({ ...c.base, env, argv: ['node', 'motor.mjs', '--teste'], receita: r })
    assert.deepEqual(res, { resultado: 'feito', codigo: 0 })
    assert.equal(c.falas.length, 1)
    assert.match(c.falas[0], /^\[teste\] robo-teste/)
    assert.equal(existsSync(c.caminhoLivro), false)
    assert.deepEqual(await rodarRobo({ ...c.base, receita: r }), { resultado: 'feito', codigo: 0 })
    assert.equal(estado.rodadas, 2)
  } finally { c.limpar() }
})

test('a chave usa o dia em que a rodada comecou, mesmo passando da meia-noite', async () => {
  const c = cenario()
  const { r } = receita()
  const horas = [new Date(2026, 8, 24, 23, 59), new Date(2026, 8, 25, 0, 1)]
  let i = 0
  try {
    await rodarRobo({ ...c.base, agora: () => horas[Math.min(i++, 1)], receita: r })
    assert.equal(c.livro()[0].chave, 'robo-teste:2026-09-24')
  } finally { c.limpar() }
})

test('cao de guarda armado com o prazo da receita e desarmado no fim, e o boot e esperado', async () => {
  const c = cenario()
  const { r } = receita()
  const boot = []
  try {
    await rodarRobo({ ...c.base, esperarBoot: async (min, nome, opts) => { boot.push({ min, nome, opts }) }, receita: r })
    assert.equal(c.armados.length, 1)
    assert.equal(c.armados[0].ms, 5 * 60_000)
    assert.equal(c.armados[0].desarmado, true)
    assert.equal(boot.length, 1)
    assert.equal(boot[0].min, 10)
    assert.equal(boot[0].opts.soAgendado, true)
  } finally { c.limpar() }
})

test('receita invalida e recusada antes de criar qualquer arquivo', async () => {
  const c = cenario()
  const { r } = receita({ nome: 'Robo Teste' })
  try {
    await assert.rejects(rodarRobo({ ...c.base, receita: r }), /nome da receita/)
    assert.equal(existsSync(join(c.raiz, 'robos')), false)
  } finally { c.limpar() }
})

test('cao de guarda estourado marca falhou, avisa uma vez, solta a trava, e rodar tardio nao sobrescreve', async () => {
  const c = cenario()
  let soltarRodar
  const { r } = receita({ async rodar() { return new Promise((res) => { soltarRodar = res }) } })
  const caminho = caminhoTrava(c.raiz, 'robo-teste', c.raiz)
  try {
    rodarRobo({ ...c.base, receita: r })
    await new Promise((res) => setImmediate(res))
    assert.equal(c.armados.length, 1)
    const cao = c.armados[0]
    assert.equal(typeof cao.aoEstourar, 'function')
    assert.ok(cao.prazoAvisoMs > 15000, `prazoAvisoMs (${cao.prazoAvisoMs}) tinha que passar de 15000`)
    await cao.aoEstourar()
    assert.deepEqual(c.livro().map((l) => ({ resultado: l.resultado, motivo: l.motivo })), [{ resultado: 'falhou', motivo: 'passou de 5 min' }])
    assert.equal(c.falas.length, 1)
    assert.match(c.falas[0], /foi parado/)
    assert.equal(existsSync(caminho), false)

    soltarRodar({ avisos: [] })
    await new Promise((res) => setImmediate(res))
    assert.equal(c.livro().length, 1)
    assert.equal(c.falas.length, 1)
  } finally { c.limpar() }
})

test('cao de guarda estourado no meio do aviso de sucesso nao dobra o livro nem o aviso', async () => {
  const c = cenario()
  const { r } = receita({ async rodar() { return { avisos: ['x'] } } })
  let vezes = 0
  const avisar = async (texto) => {
    vezes++
    if (vezes === 1) await c.armados[0].aoEstourar()
    c.falas.push(texto)
    return { entregue: true }
  }
  try {
    await rodarRobo({ ...c.base, avisar, receita: r })
    assert.deepEqual(c.livro().map((l) => l.resultado), ['falhou'])
    assert.equal(c.falas.length, 2)
    assert.equal(c.falas.filter((f) => /foi parado/.test(f)).length, 1)
    assert.equal(c.falas.filter((f) => f === 'robo-teste:\nx').length, 1)
  } finally { c.limpar() }
})

test('cao de guarda estourado enquanto conferirAcesso espera impede o rodar e fecha falhou', async () => {
  const c = cenario()
  let liberarAcesso
  let vezesRodar = 0
  const { r } = receita({
    async conferirAcesso() { return new Promise((res) => { liberarAcesso = res }) },
    async rodar() { vezesRodar++; return { avisos: [] } },
  })
  try {
    const promessa = rodarRobo({ ...c.base, receita: r })
    await new Promise((res) => setImmediate(res))
    assert.equal(c.armados.length, 1)
    await c.armados[0].aoEstourar()
    liberarAcesso({ ok: true })
    const res = await promessa
    assert.deepEqual(res, { resultado: 'falhou', codigo: 1 })
    assert.equal(vezesRodar, 0)
    assert.equal(existsSync(join(c.raiz, 'relatorios')), false)
    assert.deepEqual(c.livro().map((l) => l.resultado), ['falhou'])
    assert.equal(c.falas.length, 1)
    assert.match(c.falas[0], /foi parado/)
  } finally { c.limpar() }
})

test('erro antes de travar (pasta da trava nao existe) vira falhou, avisa e registra', async () => {
  const c = cenario()
  const { r } = receita()
  try {
    const res = await rodarRobo({ ...c.base, pastaTrava: join(c.raiz, 'nao-existe', 'mais-fundo'), receita: r })
    assert.deepEqual(res, { resultado: 'falhou', codigo: 1 })
    assert.equal(c.falas.length, 1)
    assert.match(c.falas[0], /deu erro e parou/)
    assert.equal(c.livro()[0].resultado, 'falhou')
  } finally { c.limpar() }
})

test('erro na rodada com o livro quebrado ainda avisa', async () => {
  const c = cenario()
  // a receita estraga o livro (vira pasta) e quebra: gravar 'falhou' vai falhar tambem
  const { r } = receita({ async rodar() { mkdirSync(c.caminhoLivro, { recursive: true }); throw new Error('api fora') } })
  try {
    assert.deepEqual(await rodarRobo({ ...c.base, receita: r }), { resultado: 'falhou', codigo: 1 })
    assert.equal(c.falas.length, 1)
    assert.match(c.falas[0], /deu erro e parou/)
  } finally { c.limpar() }
})

test('modo teste grava o relatorio num arquivo proprio, sem sobrescrever o do dia', async () => {
  const c = cenario()
  const { r } = receita({ async rodar() { return { avisos: [], relatorio: '# do teste\n' } } })
  const pasta = join(c.raiz, 'relatorios')
  try {
    mkdirSync(pasta, { recursive: true })
    writeFileSync(join(pasta, 'robo-teste-2026-09-24.md'), '# do dia\n')
    await rodarRobo({ ...c.base, argv: ['node', 'motor.mjs', '--teste'], receita: r })
    assert.equal(readFileSync(join(pasta, 'robo-teste-2026-09-24.md'), 'utf8'), '# do dia\n')
    assert.equal(readFileSync(join(pasta, 'robo-teste-2026-09-24-teste.md'), 'utf8'), '# do teste\n')
  } finally { c.limpar() }
})

test('espera a rede so quando disparado pelo agendador, e antes do conferirAcesso', async () => {
  const ordem = []
  for (const [argv, espera] of [
    [['node', 'motor.mjs', 'robos/x.mjs', '--agendado'], true],
    [['node', 'motor.mjs', 'robos/x.mjs'], false],
    [['node', 'motor.mjs', 'robos/x.mjs', '--teste'], false],
  ]) {
    const c = cenario()
    ordem.length = 0
    const { r } = receita({ async conferirAcesso() { ordem.push('acesso'); return { ok: true } } })
    try {
      await rodarRobo({ ...c.base, argv, esperarRede: async () => { ordem.push('rede'); return true }, receita: r })
      assert.deepEqual(ordem, espera ? ['rede', 'acesso'] : ['acesso'], argv.join(' '))
    } finally { c.limpar() }
  }
})

test('rede que nao volta nao impede a rodada: a receita decide', async () => {
  const c = cenario()
  const { r, estado } = receita()
  try {
    const res = await rodarRobo({ ...c.base, argv: ['node', 'motor.mjs', '--agendado'], esperarRede: async () => false, receita: r })
    assert.deepEqual(res, { resultado: 'feito', codigo: 0 })
    assert.equal(estado.rodadas, 1)
  } finally { c.limpar() }
})

test('esperarRedePadrao tenta de novo ate a rede voltar, desiste no limite e nunca lanca', async () => {
  let vezes = 0
  const volta = await esperarRedePadrao({
    lookup: async () => { vezes++; if (vezes < 3) throw new Error('ENOTFOUND') },
    intervaloMs: 1, limiteMs: 10_000,
  })
  assert.equal(volta, true)
  assert.equal(vezes, 3)
  const nunca = await esperarRedePadrao({ lookup: async () => { throw new Error('ENOTFOUND') }, intervaloMs: 1, limiteMs: 20 })
  assert.equal(nunca, false)
})

test('falha antes de rodar (receita quebrada) na rodada agendada grava robos/<nome>.log e avisa com o nome do robo', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'motor-'))
  const falas = []
  try {
    await falhaAntesDeRodar({
      argv: ['node', 'motor.mjs', 'robos/estoque-zerado.mjs', '--agendado'],
      alvo: 'robos/estoque-zerado.mjs',
      erro: new Error('Unexpected token }'),
      raiz,
      env: {},
      avisar: async (texto, opts) => { falas.push({ texto, opts }) },
      agora: () => new Date(2026, 8, 24, 8, 0),
    })
    const log = readFileSync(join(raiz, 'robos', 'estoque-zerado.log'), 'utf8')
    assert.ok(log.length > 0, 'log veio vazio')
    assert.match(log, /Unexpected token \}/)
    assert.match(log, /2026-09-24/)
    assert.equal(falas.length, 1)
    assert.match(falas[0].texto, /estoque-zerado/)
    assert.match(falas[0].texto, /não conseguiu nem começar/)
    assert.equal(falas[0].opts.robo, 'estoque-zerado')
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('falha antes de rodar nao lanca nem se o aviso quebrar', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'motor-'))
  try {
    await falhaAntesDeRodar({
      argv: ['node', 'motor.mjs', 'robos/x.mjs', '--agendado'],
      alvo: 'robos/x.mjs', erro: new Error('quebrou'), raiz, env: {},
      avisar: async () => { throw new Error('sem rede') }, agora: () => new Date(2026, 8, 24, 8, 0),
    })
    assert.match(readFileSync(join(raiz, 'robos', 'x.log'), 'utf8'), /quebrou/)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('vigia do pai liga so no Windows e so na rodada do agendador', () => {
  for (const [plataforma, argv, liga] of [
    ['win32', ['node', 'motor.mjs', 'robos/x.mjs', '--agendado'], true],
    ['win32', ['node', 'motor.mjs', 'robos/x.mjs'], false],
    ['win32', ['node', 'motor.mjs', 'robos/x.mjs', '--teste'], false],
    ['darwin', ['node', 'motor.mjs', 'robos/x.mjs', '--agendado'], false],
  ]) {
    let chamadas = 0
    const r = vigiarSeAgendado({ plataforma, argv, vigiar: () => { chamadas++ } })
    assert.equal(chamadas, liga ? 1 : 0, `${plataforma} ${argv.join(' ')}`)
    assert.equal(r, liga)
  }
})

test('falha antes de rodar na rodada manual grava o log mas nao manda aviso: quem rodou ja ve o erro na tela', async () => {
  for (const argv of [['node', 'motor.mjs', 'robos/x.mjs'], ['node', 'motor.mjs', 'robos/x.mjs', '--teste']]) {
    const raiz = mkdtempSync(join(tmpdir(), 'motor-'))
    const falas = []
    try {
      await falhaAntesDeRodar({
        argv, alvo: 'robos/x.mjs', erro: new Error('quebrou'), raiz, env: {},
        avisar: async (texto) => { falas.push(texto) }, agora: () => new Date(2026, 8, 24, 8, 0),
      })
      const log = readFileSync(join(raiz, 'robos', 'x.log'), 'utf8')
      assert.ok(log.length > 0, 'log veio vazio')
      assert.match(log, /quebrou/)
      assert.deepEqual(falas, [], argv.join(' '))
    } finally { rmSync(raiz, { recursive: true, force: true }) }
  }
})

test('5.75 B: com horas o motor nao roda duas vezes o mesmo horario e roda o horario seguinte', async () => {
  const c = cenario()
  let agora = new Date(2026, 8, 24, 8, 0)
  const base = { ...c.base, agora: () => agora }
  const { r, estado } = receita({ quando: { tipo: 'diario', horas: ['08:00', '14:00'] }, async rodar() { estado.rodadas++; return { relatorio: `# ${agora.getHours()}\n` } } })
  try {
    assert.deepEqual(await rodarRobo({ ...base, receita: r }), { resultado: 'feito', codigo: 0 })
    agora = new Date(2026, 8, 24, 9, 30)
    assert.deepEqual(await rodarRobo({ ...base, receita: r }), { resultado: 'ja-rodou', codigo: 0 })
    agora = new Date(2026, 8, 24, 14, 0)
    assert.deepEqual(await rodarRobo({ ...base, receita: r }), { resultado: 'feito', codigo: 0 })
    assert.equal(estado.rodadas, 2)
    assert.deepEqual(c.livro().map((l) => l.chave), ['robo-teste:2026-09-24@0800', 'robo-teste:2026-09-24@1400'])
    // cada horario grava o seu relatorio, o da tarde nao apaga o da manha
    assert.equal(readFileSync(join(c.raiz, 'relatorios', 'robo-teste-2026-09-24-0800.md'), 'utf8'), '# 8\n')
    assert.equal(readFileSync(join(c.raiz, 'relatorios', 'robo-teste-2026-09-24-1400.md'), 'utf8'), '# 14\n')
  } finally { c.limpar() }
})

test('5.75 B2: o relatorio da rodada perdida de ontem leva a data de ontem e nao apaga o de hoje no mesmo horario', async () => {
  const c = cenario()
  let agora = new Date(2026, 8, 24, 7, 0)
  const base = { ...c.base, agora: () => agora }
  const { r } = receita({ quando: { tipo: 'diario', horas: ['08:00', '20:00'] }, async rodar() { return { relatorio: `# ${agora.getDate()}-${agora.getHours()}\n` } } })
  try {
    assert.deepEqual(await rodarRobo({ ...base, receita: r }), { resultado: 'feito', codigo: 0 })
    agora = new Date(2026, 8, 24, 20, 0)
    assert.deepEqual(await rodarRobo({ ...base, receita: r }), { resultado: 'feito', codigo: 0 })
    assert.deepEqual(c.livro().map((l) => l.chave), ['robo-teste:2026-09-23@2000', 'robo-teste:2026-09-24@2000'])
    assert.equal(readFileSync(join(c.raiz, 'relatorios', 'robo-teste-2026-09-23-2000.md'), 'utf8'), '# 24-7\n')
    assert.equal(readFileSync(join(c.raiz, 'relatorios', 'robo-teste-2026-09-24-2000.md'), 'utf8'), '# 24-20\n')
  } finally { c.limpar() }
})

test('5.75 B: rodada perdida de ontem a noite, rodada de manha antes do primeiro horario, fecha o horario de ontem', async () => {
  const c = cenario()
  const { r } = receita({ quando: { tipo: 'diario', horas: ['08:00', '20:00'] } })
  try {
    assert.deepEqual(await rodarRobo({ ...c.base, agora: () => new Date(2026, 8, 24, 7, 0), receita: r }), { resultado: 'feito', codigo: 0 })
    assert.equal(c.livro()[0].chave, 'robo-teste:2026-09-23@2000')
  } finally { c.limpar() }
})

// IA do robo: o ia simulado anota cada chamada e o que o livro tinha na hora (a reserva vem antes)
function iaFalsa(c, resposta = 'rascunho da IA') {
  const chamadas = []
  const ia = async (pedido, opcoes) => {
    chamadas.push({ pedido, opcoes, livro: c.livro().map((l) => l.resultado) })
    return resposta
  }
  return { chamadas, ia }
}
const comIa = (extra = {}) => ({ iaPorDia: 2, creditoAvulso: 'desligado', ...extra })

test('5.75 C: iaPorDia 0 (ou sem ele) desliga o ctx.ia, que lanca sem chamar a IA', async () => {
  for (const extra of [{}, { iaPorDia: 0 }]) {
    const c = cenario()
    const f = iaFalsa(c)
    const erros = []
    const { r } = receita({ ...extra, async rodar(ctx) { try { await ctx.ia('oi') } catch (e) { erros.push(e.message) } return {} } })
    try {
      assert.deepEqual(await rodarRobo({ ...c.base, ia: f.ia, receita: r }), { resultado: 'feito', codigo: 0 })
      assert.equal(erros.length, 1)
      assert.match(erros[0], /este robô não tem IA ligada/)
      assert.equal(f.chamadas.length, 0)
      assert.deepEqual(c.livro().map((l) => l.resultado), ['feito'])
    } finally { c.limpar() }
  }
})

test('5.75 C: ctx.ia grava a reserva no livro antes de chamar, com a chave do dia, e devolve o texto', async () => {
  const c = cenario()
  const f = iaFalsa(c)
  let texto
  const { r } = receita({ ...comIa(), async rodar(ctx) { texto = await ctx.ia('rascunhe a resposta'); return {} } })
  try {
    assert.deepEqual(await rodarRobo({ ...c.base, ia: f.ia, receita: r }), { resultado: 'feito', codigo: 0 })
    assert.equal(texto, 'rascunho da IA')
    assert.equal(f.chamadas.length, 1)
    assert.equal(f.chamadas[0].pedido, 'rascunhe a resposta')
    assert.deepEqual(f.chamadas[0].livro, ['ia-reservada'], 'a reserva tinha que estar no livro antes da chamada')
    const reserva = c.livro()[0]
    assert.deepEqual(Object.keys(reserva).sort(), ['chave', 'inicio', 'resultado', 'robo'])
    assert.equal(reserva.chave, 'robo-teste:2026-09-24')
    assert.equal(reserva.robo, 'robo-teste')
  } finally { c.limpar() }
})

test('5.75 C: livro que nao grava a reserva nao deixa chamar a IA', async () => {
  const c = cenario()
  const f = iaFalsa(c)
  // livro que le mas nao grava (so leitura): a contagem passa e a gravacao da reserva falha
  const { r } = receita({ ...comIa(), async rodar(ctx) {
    mkdirSync(join(c.raiz, 'robos'), { recursive: true }); writeFileSync(c.caminhoLivro, ''); chmodSync(c.caminhoLivro, 0o444)
    await ctx.ia('oi'); return {}
  } })
  try {
    assert.deepEqual(await rodarRobo({ ...c.base, ia: f.ia, receita: r }), { resultado: 'falhou', codigo: 1 })
    assert.equal(f.chamadas.length, 0)
  } finally { try { chmodSync(c.caminhoLivro, 0o666) } catch {} c.limpar() }
})

test('5.75 C: no teto do iaPorDia o ctx.ia lanca a frase do teto e a rodada vira o aviso de erro', async () => {
  const c = cenario()
  const f = iaFalsa(c)
  const { r } = receita({ ...comIa(), async rodar(ctx) { for (let i = 0; i < 3; i++) await ctx.ia(`pedido ${i}`); return {} } })
  try {
    assert.deepEqual(await rodarRobo({ ...c.base, ia: f.ia, receita: r }), { resultado: 'falhou', codigo: 1 })
    assert.equal(f.chamadas.length, 2)
    const livro = c.livro()
    assert.equal(livro.filter((l) => l.resultado === 'ia-reservada').length, 2)
    assert.equal(livro.at(-1).motivo, 'o robô já usou 2 chamadas de IA de hoje')
    assert.deepEqual(c.falas, ['O robô robo-teste já usou as chamadas de IA de hoje (2 de 2); ele volta amanhã.'])
  } finally { c.limpar() }
})

test('5.75 C: reserva de processo que morreu (sem rodada fechada) conta no teto, e a de ontem nao', async () => {
  const c = cenario()
  const f = iaFalsa(c)
  const { r } = receita({ ...comIa({ iaPorDia: 1 }), async rodar(ctx) { await ctx.ia('oi'); return {} } })
  try {
    registrar(c.caminhoLivro, { chave: 'robo-teste:2026-09-23', robo: 'robo-teste', resultado: 'ia-reservada', inicio: '2026-09-23T11:00:00.000Z' })
    assert.deepEqual(await rodarRobo({ ...c.base, ia: f.ia, receita: r }), { resultado: 'feito', codigo: 0 })
    assert.equal(f.chamadas.length, 1, 'a reserva de ontem nao conta hoje')
  } finally { c.limpar() }
  const d = cenario()
  const g = iaFalsa(d)
  try {
    registrar(d.caminhoLivro, { chave: 'robo-teste:2026-09-24', robo: 'robo-teste', resultado: 'ia-reservada', inicio: '2026-09-24T11:00:00.000Z' })
    assert.deepEqual(await rodarRobo({ ...d.base, ia: g.ia, receita: r }), { resultado: 'falhou', codigo: 1 })
    assert.equal(g.chamadas.length, 0)
    assert.equal(d.livro().at(-1).motivo, 'o robô já usou 1 chamada de IA de hoje')
  } finally { d.limpar() }
})

test('5.75 C: ia-reservada nao fecha o dia: rodada que morre depois da reserva roda de novo', async () => {
  const c = cenario()
  const f = iaFalsa(c)
  let vez = 0
  const { r } = receita({ ...comIa(), async rodar(ctx) { vez++; await ctx.ia('oi'); if (vez === 1) throw new Error('caiu depois da IA'); return {} } })
  try {
    assert.deepEqual(await rodarRobo({ ...c.base, ia: f.ia, receita: r }), { resultado: 'falhou', codigo: 1 })
    assert.deepEqual(await rodarRobo({ ...c.base, ia: f.ia, receita: r }), { resultado: 'feito', codigo: 0 })
    assert.equal(vez, 2)
    assert.deepEqual(c.livro().map((l) => l.resultado), ['ia-reservada', 'falhou', 'ia-reservada', 'feito'])
  } finally { c.limpar() }
})

test('5.75 C: com horas a reserva usa a chave do dia, sem o @HHMM, e o teto vale pro dia inteiro', async () => {
  const c = cenario()
  const f = iaFalsa(c)
  let agora = new Date(2026, 8, 24, 8, 0)
  const { r } = receita({ ...comIa({ iaPorDia: 1 }), quando: { tipo: 'diario', horas: ['08:00', '14:00'] }, async rodar(ctx) { await ctx.ia('oi'); return {} } })
  try {
    assert.deepEqual(await rodarRobo({ ...c.base, agora: () => agora, ia: f.ia, receita: r }), { resultado: 'feito', codigo: 0 })
    agora = new Date(2026, 8, 24, 14, 0)
    assert.deepEqual(await rodarRobo({ ...c.base, agora: () => agora, ia: f.ia, receita: r }), { resultado: 'falhou', codigo: 1 })
    assert.equal(f.chamadas.length, 1)
    const livro = c.livro()
    assert.equal(livro[0].chave, 'robo-teste:2026-09-24')
    assert.equal(livro[0].resultado, 'ia-reservada')
    assert.equal(livro[1].chave, 'robo-teste:2026-09-24@0800')
  } finally { c.limpar() }
})

test('5.75 C2: no --teste a reserva vai pro livro (so ela) e conta no teto: o teste nao fura o iaPorDia', async () => {
  const c = cenario()
  const f = iaFalsa(c)
  const telas = []
  const { r } = receita({ ...comIa({ iaPorDia: 1 }), async rodar(ctx) { await ctx.ia('oi'); return { avisos: ['rascunho'] } } })
  const teste = { argv: ['node', 'motor.mjs', '--teste'], naTela: (t) => telas.push(t) }
  try {
    assert.deepEqual(await rodarRobo({ ...c.base, ...teste, ia: f.ia, receita: r }), { resultado: 'feito', codigo: 0 })
    assert.equal(f.chamadas.length, 1)
    assert.deepEqual(f.chamadas[0].livro, ['ia-reservada'], 'a reserva do teste entra antes da chamada')
    assert.deepEqual(c.livro().map((l) => [l.resultado, l.chave, l.teste]), [['ia-reservada', 'robo-teste:2026-09-24', true]], 'o resto do teste nao grava')
    // segundo teste no mesmo dia: para no teto, sem chamar, com o aviso do teto
    assert.deepEqual(await rodarRobo({ ...c.base, ...teste, ia: f.ia, receita: r }), { resultado: 'falhou', codigo: 1 })
    assert.equal(f.chamadas.length, 1)
    assert.equal(telas.at(-1), 'O robô robo-teste já usou as chamadas de IA de hoje (1 de 1); ele volta amanhã.')
    // e a rodada de verdade do dia tambem: a cota que o teste gastou conta
    assert.deepEqual(await rodarRobo({ ...c.base, ia: f.ia, receita: r }), { resultado: 'falhou', codigo: 1 })
    assert.equal(f.chamadas.length, 1)
    assert.equal(c.livro().at(-1).motivo, 'o robô já usou 1 chamada de IA de hoje')
  } finally { c.limpar() }
})

test('5.75 C2: aviso do teto e o especifico, sem "deu erro e parou", com plural certo', async () => {
  for (const [n, frase] of [[1, '1 chamada'], [3, '3 chamadas']]) {
    const c = cenario()
    const f = iaFalsa(c)
    const { r } = receita({ ...comIa({ iaPorDia: n }), async rodar(ctx) { for (let i = 0; i <= n; i++) await ctx.ia('oi'); return { avisos: ['nao sai'] } } })
    try {
      assert.deepEqual(await rodarRobo({ ...c.base, ia: f.ia, receita: r }), { resultado: 'falhou', codigo: 1 })
      assert.equal(f.chamadas.length, n)
      assert.deepEqual(c.falas, [`O robô robo-teste já usou as chamadas de IA de hoje (${n} de ${n}); ele volta amanhã.`])
      assert.equal(c.falas.join('').includes('deu erro e parou'), false)
      assert.equal(c.livro().at(-1).motivo, `o robô já usou ${frase} de IA de hoje`)
    } finally { c.limpar() }
  }
})

test('5.75 C2: a reserva usa o dia da chamada: rodada que passa da meia-noite gasta do dia novo', async () => {
  const c = cenario()
  const f = iaFalsa(c)
  let agora = new Date(2026, 8, 24, 23, 59)
  const { r } = receita({ ...comIa({ iaPorDia: 1 }), async rodar(ctx) { agora = new Date(2026, 8, 25, 0, 1); await ctx.ia('oi'); return {} } })
  try {
    // o dia 24 ja tinha gasto a cota: a chamada das 00:01 e do dia 25 e passa
    registrar(c.caminhoLivro, { chave: 'robo-teste:2026-09-24', robo: 'robo-teste', resultado: 'ia-reservada', inicio: '2026-09-24T11:00:00.000Z' })
    assert.deepEqual(await rodarRobo({ ...c.base, agora: () => agora, ia: f.ia, receita: r }), { resultado: 'feito', codigo: 0 })
    assert.equal(f.chamadas.length, 1)
    const livro = c.livro()
    assert.equal(livro[1].resultado, 'ia-reservada')
    assert.equal(livro[1].chave, 'robo-teste:2026-09-25')
    assert.equal(livro.at(-1).chave, 'robo-teste:2026-09-24', 'a rodada segue com a chave do dia em que comecou')
  } finally { c.limpar() }
})

test('5.75 C: a chamada da IA leva o que sobra do prazo da rodada, com folga antes do cao de guarda', async () => {
  const c = cenario()
  const f = iaFalsa(c)
  const { r } = receita({ ...comIa(), async rodar(ctx) { await ctx.ia('oi'); return {} } })
  try {
    await rodarRobo({ ...c.base, ia: f.ia, receita: r })
    const ms = f.chamadas[0].opcoes.prazoMs
    assert.ok(ms > 0 && ms <= 5 * 60_000 - 10_000, `prazo da IA ${ms}`)
    assert.ok(ms > 5 * 60_000 - 20_000, `prazo da IA ${ms} comeu demais`)
  } finally { c.limpar() }
})

test('5.75 C: depois do cao de guarda o ctx.ia nao chama mais', async () => {
  const c = cenario()
  const f = iaFalsa(c)
  let seguir
  const erros = []
  const { r } = receita({ ...comIa(), async rodar(ctx) { await new Promise((res) => { seguir = res }); try { await ctx.ia('oi') } catch (e) { erros.push(e.message) } return {} } })
  try {
    const p = rodarRobo({ ...c.base, ia: f.ia, receita: r })
    await new Promise((res) => setImmediate(res))
    await c.armados[0].aoEstourar()
    seguir()
    await p
    assert.equal(f.chamadas.length, 0)
    assert.match(erros[0], /passou do prazo/)
  } finally { c.limpar() }
})

test('5.75 C: IA fora da assinatura vira aviso com a frase do login, e a rodada fecha falhou', async () => {
  const c = cenario()
  const ia = async () => { throw Object.assign(new Error(FRASE_FORA_DA_ASSINATURA), { foraDaAssinatura: true }) }
  const { r } = receita({ ...comIa(), async rodar(ctx) { await ctx.ia('oi'); return {} } })
  try {
    assert.deepEqual(await rodarRobo({ ...c.base, ia, receita: r }), { resultado: 'falhou', codigo: 1 })
    assert.deepEqual(c.falas, [`O robô robo-teste parou: ${FRASE_FORA_DA_ASSINATURA}.`])
    assert.equal(c.livro().at(-1).motivo, FRASE_FORA_DA_ASSINATURA)
  } finally { c.limpar() }
})

test('5.78 B: sem o Claude Code no computador, o aviso diz o que falta e o pedido que conserta', async () => {
  const c = cenario()
  // o chamarIa de verdade, com o acharClaude de verdade num computador sem nada: PATH, casa e APPDATA vazios
  const casa = mkdtempSync(join(tmpdir(), 'casa-vazia-'))
  const ia = (pedido, op) => chamarIa(pedido, { ...op, envBase: { PATH: '', APPDATA: '' }, achar: (o) => acharSemNada(o, casa) })
  const { r } = receita({ ...comIa(), async rodar(ctx) { await ctx.ia('oi'); return {} } })
  try {
    assert.deepEqual(await rodarRobo({ ...c.base, ia, receita: r }), { resultado: 'falhou', codigo: 1 })
    assert.deepEqual(c.falas, ['O robô robo-teste não achou o Claude Code instalado neste computador. Abra o projeto e peça: instala o Claude pro robô.'])
    assert.match(c.livro().at(-1).motivo, /não achei o Claude Code/)
  } finally { c.limpar(); rmSync(casa, { recursive: true, force: true }) }
})

test('5.75 C: a chave do .env do projeto nunca vai pro ctx.ia nem aparece no livro ou no aviso', async () => {
  const c = cenario()
  const f = iaFalsa(c)
  const isca = 'isca-' + 'motor-' + Date.now()
  const env = { ANTHROPIC_API_KEY: isca, ANTHROPIC_AUTH_TOKEN: isca, CLAUDE_CODE_USE_BEDROCK: isca, CLAUDE_CODE_USE_VERTEX: isca }
  const { r } = receita({ ...comIa(), async rodar(ctx) { return { avisos: [await ctx.ia('oi')] } } })
  try {
    await rodarRobo({ ...c.base, env, ia: f.ia, receita: r })
    assert.equal(f.chamadas.length, 1)
    assert.equal(JSON.stringify(f.chamadas[0].opcoes).includes(isca), false)
    assert.deepEqual(Object.keys(f.chamadas[0].opcoes), ['prazoMs', 'aoLerLogin'])
    assert.equal(readFileSync(c.caminhoLivro, 'utf8').includes(isca), false)
    assert.equal(c.falas.join('\n').includes(isca), false)
  } finally { c.limpar() }
})

// 5.108 C: o login do Claude tem data pra acabar, e o robo com IA avisa antes, uma vez por dia
const iaQueVence = (vence) => async (pedido, { aoLerLogin }) => { aoLerLogin(vence); return 'texto' }
const daqui = (c, dias) => new Date(c.base.agora().getTime() + dias * 86_400_000 + 3_600_000).toISOString()

test('5.108 C: login a 5 dias do fim avisa uma vez no dia, a rodada fecha feito e o aviso nao conta como rodada', async () => {
  const c = cenario()
  const { r } = receita({ ...comIa(), quando: { tipo: 'diario', horas: ['07:00', '08:00'] }, async rodar(ctx) { await ctx.ia('oi'); return {} } })
  try {
    const ia = iaQueVence(daqui(c, 5))
    assert.deepEqual(await rodarRobo({ ...c.base, ia, receita: r }), { resultado: 'feito', codigo: 0 })
    assert.deepEqual(c.falas, ['O login do Claude neste computador vence em 5 dias, e aí o robô robo-teste para. Abra o projeto e peça: renova o login do Claude pro robô.'])
    assert.equal(c.livro().filter((l) => l.resultado === 'login-avisado').length, 1)
    // o aviso so sai com o cao de guarda desarmado, senao o envio lento estoura o prazo da rodada ja fechada
    let desarmadoNoAviso = null
    const outro = cenario()
    try {
      const avisar = async () => { desarmadoNoAviso = outro.armados[0].desarmado; return { entregue: true } }
      await rodarRobo({ ...outro.base, avisar, ia, receita: r })
      assert.equal(desarmadoNoAviso, true)
    } finally { outro.limpar() }
    // outro horario do mesmo dia: roda e nao avisa de novo
    const antes = () => new Date(2026, 8, 24, 7, 0)
    assert.deepEqual(await rodarRobo({ ...c.base, agora: antes, ia, receita: r }), { resultado: 'feito', codigo: 0 })
    assert.equal(c.falas.length, 1)
  } finally { c.limpar() }
})

test('5.108 C: login longe do fim, sem data ou com data que nao se le fica calado; aviso que falha nao derruba a rodada', async () => {
  for (const caso of ['longe', null, 'nao e data']) {
    const c = cenario()
    const { r } = receita({ ...comIa(), async rodar(ctx) { await ctx.ia('oi'); return {} } })
    try {
      const vence = caso === 'longe' ? daqui(c, 8) : caso
      assert.equal((await rodarRobo({ ...c.base, ia: iaQueVence(vence), receita: r })).resultado, 'feito')
      assert.deepEqual(c.falas, [], String(caso))
    } finally { c.limpar() }
  }
  const c = cenario()
  const { r } = receita({ ...comIa(), async rodar(ctx) { await ctx.ia('oi'); return {} } })
  try {
    const avisar = async () => { throw new Error('sem rede') }
    assert.deepEqual(await rodarRobo({ ...c.base, avisar, ia: iaQueVence(daqui(c, 1)), receita: r }), { resultado: 'feito', codigo: 0 })
    assert.equal(c.livro().some((l) => l.resultado === 'login-avisado'), false, 'aviso que nao saiu nao fica anotado')
  } finally { c.limpar() }
})
