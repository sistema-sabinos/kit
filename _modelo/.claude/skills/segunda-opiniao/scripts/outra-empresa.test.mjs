import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { win32 } from 'node:path'
import { revisarPacote, estado, caminhosDoPacote, temPermissao, foraDoProjeto, AREA } from './outra-empresa.mjs'

const CERCA = '`'.repeat(3)
const PERMISSAO = ['# Permissoes', '', CERCA + 'autonomia', `area: ${AREA}`, 'pode: enviar', 'definido_em: 2026-12-09', 'frase: pode mandar', CERCA, ''].join('\n')
const USAGE = (f = 0.9) => ({ code: 0, stdout: JSON.stringify({ status: 'SUCCESS', command: { data: { groups: [{ buckets: [{ remaining_fraction: f }] }] } } }), stderr: '' })

function falso({ usage = USAGE(), revisao } = {}) {
  const chamadas = []
  const rodar = async (cmd, args, opts) => {
    chamadas.push({ args, opts })
    if (args[0] === 'usage') return usage
    if (args[0] === 'models') return { code: 0, stdout: 'prov-a-high\tA\n', stderr: '' }
    if (args[0] === '--version') return { code: 0, stdout: '1.5.27', stderr: '' }
    const marca = opts.entrada.trim().split('\n').at(-1)
    return revisao ? revisao(marca) : { code: 0, stdout: JSON.stringify({ status: 'SUCCESS', response: `${marca}\nachado: falta o prazo` }), stderr: '' }
  }
  return { rodar, chamadas }
}

function projeto({ permissao = true } = {}) {
  const raiz = mkdtempSync(join(tmpdir(), 'proj-outra-'))
  mkdirSync(join(raiz, '_contexto'))
  mkdirSync(join(raiz, 'dados', 'sessao'), { recursive: true })
  writeFileSync(join(raiz, '_contexto', 'autonomia.md'), permissao ? PERMISSAO : '# Permissoes\n')
  writeFileSync(join(raiz, '_contexto', 'decisoes.md'), 'DECISAO-ANTIGA: frete gratis acima de 99')
  writeFileSync(join(raiz, 'dados', 'sessao', 'token.json'), 'SESSAO-ISCA')
  return raiz
}
const pacote = (raiz, nome, arquivos) => {
  const p = join(raiz, nome)
  writeFileSync(p, ['PEDIDO: revisa', 'PROPOSTA: mudar o frete', 'ARQUIVOS:', ...arquivos.map(a => `- ${a}`), '', 'fim'].join('\n'))
  return p
}

test('sem a permissao gravada recusa e nao chama o agy', async () => {
  const raiz = projeto({ permissao: false })
  try {
    const f = falso()
    const r = await revisarPacote({ arquivo: pacote(raiz, 'p.md', ['_contexto/decisoes.md']), raiz, agy: 'agy', rodar: f.rodar })
    assert.equal(r.codigo, 1)
    assert.match(r.saida, /falta a permissao/)
    assert.equal(f.chamadas.length, 0)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('com a permissao, embute o texto dos arquivos no pedido e devolve a revisao', async () => {
  const raiz = projeto()
  try {
    const f = falso()
    const r = await revisarPacote({ arquivo: pacote(raiz, 'p.md', ['_contexto/decisoes.md']), raiz, agy: 'agy', rodar: f.rodar })
    assert.equal(r.codigo, 0, r.saida)
    assert.match(r.saida, /achado: falta o prazo/)
    const pedido = f.chamadas.find(c => c.opts.entrada).opts.entrada
    assert.match(pedido, /DECISAO-ANTIGA: frete gratis acima de 99/)
    assert.match(pedido, /=== arquivo: _contexto\/decisoes\.md ===/)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('arquivo .env, de sessao ou fora do projeto nunca vai, mesmo com permissao (isca)', async () => {
  const raiz = projeto()
  const fora = mkdtempSync(join(tmpdir(), 'fora-outra-'))
  try {
    writeFileSync(join(raiz, '.env'), 'CHAVE=ENV-ISCA')
    writeFileSync(join(fora, 'segredo.txt'), 'FORA-ISCA')
    for (const [c, re] of [['.env', /chave, sessao/], ['dados/sessao/token.json', /chave, sessao/], [join(fora, 'segredo.txt'), /fora do projeto/], ['../' + 'x.txt', /nao existe|fora do projeto/]]) {
      const f = falso()
      const r = await revisarPacote({ arquivo: pacote(raiz, 'p.md', [c]), raiz, agy: 'agy', rodar: f.rodar })
      assert.equal(r.codigo, 1, `${c}: ${r.saida}`)
      assert.match(r.saida, re, c)
      assert.equal(f.chamadas.length, 0, `${c} chamou o agy`)
    }
  } finally { rmSync(raiz, { recursive: true, force: true }); rmSync(fora, { recursive: true, force: true }) }
})

test('segredo que o .gitignore do kit protege nunca vai (isca em cada um), nem o proprio pacote sendo um deles', async () => {
  const raiz = projeto()
  try {
    const iscas = ['.secrets/k.txt', 'secrets/k.txt', 'dados/totp-ml.json', 'storage-state.json', 'dados/x.har', '.auth/estado.json',
      'dados/navegador-saida/baixado.csv', 'dados/ml-salvo/pagina.html', '.playwright-mcp/log.txt', 'dados/chrome-perfil/Default/Cookies', 'dados/chrome-leitura/Default/Cookies', '.git/config']
    for (const c of iscas) {
      mkdirSync(join(raiz, c, '..'), { recursive: true })
      writeFileSync(join(raiz, c), `ISCA-${c}`)
      const f = falso()
      const r = await revisarPacote({ arquivo: pacote(raiz, 'p.md', [c]), raiz, agy: 'agy', rodar: f.rodar })
      assert.equal(r.codigo, 1, `${c}: ${r.saida}`)
      assert.equal(f.chamadas.length, 0, `${c} chamou o agy`)
    }
    writeFileSync(join(raiz, '.env'), 'CHAVE=ENV-ISCA')
    const f = falso()
    const r = await revisarPacote({ arquivo: join(raiz, '.env'), raiz, agy: 'agy', rodar: f.rodar })
    assert.equal(r.codigo, 1, r.saida)
    assert.equal(f.chamadas.length, 0)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

// 5.101 (Bloco D): a conversa de cliente que o /atendimento guarda nunca vai pro revisor de outra empresa
test('5.101 D: dado de cliente em dados/privado nunca vai pro revisor (isca), nem como o proprio pacote', async () => {
  const raiz = projeto()
  try {
    const iscas = ['dados/privado/whatsapp/ana/linha-do-tempo.md', 'dados/privado/whatsapp/ana/cache/a.json']
    mkdirSync(join(raiz, 'dados', 'privado', 'whatsapp', 'ana', 'cache'), { recursive: true })
    writeFileSync(join(raiz, 'dados', 'privados-antigos.md'), 'nota comum')
    const ok = falso()
    assert.equal((await revisarPacote({ arquivo: pacote(raiz, 'p.md', ['dados/privados-antigos.md']), raiz, agy: 'agy', rodar: ok.rodar })).codigo, 0, 'canario: pasta de nome parecido vai')
    for (const c of iscas) {
      writeFileSync(join(raiz, c), `ISCA-${c}`)
      const f = falso()
      const r = await revisarPacote({ arquivo: pacote(raiz, 'p.md', [c]), raiz, agy: 'agy', rodar: f.rodar })
      assert.equal(r.codigo, 1, `${c}: ${r.saida}`)
      assert.equal(f.chamadas.length, 0, `${c} chamou o agy`)
      const g = falso()
      assert.equal((await revisarPacote({ arquivo: join(raiz, c), raiz, agy: 'agy', rodar: g.rodar })).codigo, 1, `${c} como pacote`)
      assert.equal(g.chamadas.length, 0)
    }
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

// 5.101 (achado da comum no Bloco D): a conversa exportada do WhatsApp, em qualquer pasta, tambem nunca vai pro revisor
test('5.101 D: conversa exportada do WhatsApp nunca vai pro revisor (isca), nem como o proprio pacote; nota de nome parecido vai', async () => {
  const raiz = projeto()
  try {
    mkdirSync(join(raiz, 'baixados', 'Conversa do WhatsApp com Bia'), { recursive: true })
    mkdirSync(join(raiz, 'notas'), { recursive: true })
    writeFileSync(join(raiz, 'notas', 'WhatsApp Chatbot.md'), 'nota comum')
    const ok = falso()
    assert.equal((await revisarPacote({ arquivo: pacote(raiz, 'p.md', ['notas/WhatsApp Chatbot.md']), raiz, agy: 'agy', rodar: ok.rodar })).codigo, 0, 'canario: nome parecido vai')
    for (const c of ['Conversa do WhatsApp com Ana.txt', 'baixados/_chat.txt', 'WhatsApp Chat - Caio.txt', 'baixados/Conversa do WhatsApp com Bia/Conversa do WhatsApp com Bia.txt']) {
      writeFileSync(join(raiz, c), `ISCA-${c}`)
      const f = falso()
      const r = await revisarPacote({ arquivo: pacote(raiz, 'p.md', [c]), raiz, agy: 'agy', rodar: f.rodar })
      assert.equal(r.codigo, 1, `${c}: ${r.saida}`)
      assert.equal(f.chamadas.length, 0, `${c} chamou o agy`)
      const g = falso()
      assert.equal((await revisarPacote({ arquivo: join(raiz, c), raiz, agy: 'agy', rodar: g.rodar })).codigo, 1, `${c} como pacote`)
      assert.equal(g.chamadas.length, 0)
    }
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

// 5.101 (conserto do que saiu na 5.76): a conta do banco do /extrato faltava no PROIBIDO
test('5.101 conserto: dado do banco em dados/extrato nunca vai pro revisor (isca), nem como o proprio pacote', async () => {
  const raiz = projeto()
  try {
    mkdirSync(join(raiz, 'dados', 'extrato', 'bruto'), { recursive: true })
    mkdirSync(join(raiz, 'docs', 'extrato'), { recursive: true })
    writeFileSync(join(raiz, 'docs', 'extrato', 'maio.md'), 'nota comum')
    const ok = falso()
    assert.equal((await revisarPacote({ arquivo: pacote(raiz, 'p.md', ['docs/extrato/maio.md']), raiz, agy: 'agy', rodar: ok.rodar })).codigo, 0, 'canario: pasta extrato fora de dados vai')
    for (const c of ['dados/extrato/caderno.csv', 'dados/extrato/regras.csv', 'dados/extrato/bruto/a.json']) {
      writeFileSync(join(raiz, c), `ISCA-${c}`)
      const f = falso()
      const r = await revisarPacote({ arquivo: pacote(raiz, 'p.md', [c]), raiz, agy: 'agy', rodar: f.rodar })
      assert.equal(r.codigo, 1, `${c}: ${r.saida}`)
      assert.match(r.saida, /do banco/)
      assert.equal(f.chamadas.length, 0, `${c} chamou o agy`)
      const g = falso()
      assert.equal((await revisarPacote({ arquivo: join(raiz, c), raiz, agy: 'agy', rodar: g.rodar })).codigo, 1, `${c} como pacote`)
      assert.equal(g.chamadas.length, 0)
    }
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('juncao com nome de sessao apontando pra pasta limpa do projeto nao fura o filtro', async () => {
  const raiz = projeto()
  try {
    mkdirSync(join(raiz, 'cache', 'login'), { recursive: true })
    writeFileSync(join(raiz, 'cache', 'login', 'token.json'), 'SESSAO-JUNCAO-ISCA')
    rmSync(join(raiz, 'dados', 'sessao'), { recursive: true, force: true })
    symlinkSync(join(raiz, 'cache', 'login'), join(raiz, 'dados', 'sessao'), 'junction')
    const f = falso()
    const r = await revisarPacote({ arquivo: pacote(raiz, 'p.md', ['dados/sessao/token.json']), raiz, agy: 'agy', rodar: f.rodar })
    assert.equal(r.codigo, 1, r.saida)
    assert.equal(f.chamadas.length, 0)
    // o mesmo atalho com o arquivo de sessao passado como o proprio pacote
    const g = falso()
    const s = await revisarPacote({ arquivo: join(raiz, 'dados', 'sessao', 'token.json'), raiz, agy: 'agy', rodar: g.rodar })
    assert.equal(s.codigo, 1, s.saida)
    assert.equal(g.chamadas.length, 0)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('arquivo de fora do projeto por caminho absoluto, inclusive em outro disco, nao vai', async () => {
  const raiz = projeto()
  try {
    // este proprio arquivo de teste: no Windows desta bancada fica em outro disco que a pasta temporaria
    const fora = fileURLToPath(import.meta.url)
    const f = falso()
    const r = await revisarPacote({ arquivo: pacote(raiz, 'p.md', [fora]), raiz, agy: 'agy', rodar: f.rodar })
    assert.equal(r.codigo, 1, r.saida)
    assert.match(r.saida, /fora do projeto|nome curto/)
    assert.equal(f.chamadas.length, 0)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('fora do projeto pela regra de caminho do Windows: outro disco, subindo e vazio', () => {
  // a letra do disco se monta por codigo: na copia do mutante e no Mac o arquivo de fora cai no mesmo disco,
  // entao o caso de outro disco se prova pela regra do path.win32, que roda em qualquer maquina
  const disco = (letra, resto) => letra + ':' + win32.sep + resto
  const rel = win32.relative(disco('E', 'proj'), disco('C', 'tmp' + win32.sep + 'segredo.txt'))
  assert.ok(win32.isAbsolute(rel), `em outro disco o relative devolve absoluto: ${rel}`)
  assert.equal(foraDoProjeto(rel, win32), true)
  assert.equal(foraDoProjeto(win32.relative(disco('E', 'proj'), disco('E', 'outra' + win32.sep + 'x.md')), win32), true)
  assert.equal(foraDoProjeto('', win32), true)
  assert.equal(foraDoProjeto(win32.relative(disco('E', 'proj'), disco('E', 'proj' + win32.sep + 'a.md')), win32), false)
})

test('molde do revisor com "> ARQUIVOS: ..." antes da secao real nao apaga a lista de verdade', () => {
  const t = ['> PROPOSTA: ...', '> ARQUIVOS: ...', '', 'PEDIDO: p', 'PROPOSTA: q', 'ARQUIVOS:', '- _contexto/decisoes.md', ''].join('\n')
  assert.deepEqual(caminhosDoPacote(t), ['_contexto/decisoes.md'])
})

test('pacote pelo nome curto de uma juncao com nome de perfil do Chrome nao vai', async () => {
  const raiz = projeto()
  try {
    mkdirSync(join(raiz, 'cache', 'login'), { recursive: true })
    writeFileSync(join(raiz, 'cache', 'login', 'token.json'), 'PERFIL-JUNCAO-ISCA')
    symlinkSync(join(raiz, 'cache', 'login'), join(raiz, 'dados', 'chrome-perfil'), 'junction')
    // com nomes 8.3 ligados (o padrao do disco do sistema no Windows) a juncao ganha CHROME~1; sem eles, o
    // caminho nem existe e recusa igual. Os dois saem com 1 e sem chamar o agy
    const f = falso()
    const r = await revisarPacote({ arquivo: join(raiz, 'dados', 'CHROME~1', 'token.json'), raiz, agy: 'agy', rodar: f.rodar })
    assert.equal(r.codigo, 1, r.saida)
    assert.equal(f.chamadas.length, 0)
    if (existsSync(join(raiz, 'dados', 'CHROME~1'))) assert.match(r.saida, /nome curto/)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('nome curto do Windows (ENV~1) nao fura o filtro do .env', async () => {
  const raiz = projeto()
  try {
    writeFileSync(join(raiz, '.env'), 'CHAVE=ENV-ISCA')
    for (const c of ['ENV~1', 'env~1', 'DADOS~1/sessao/token.json', join(raiz, 'DADOS~1', 'sessao', 'token.json')]) {
      const f = falso()
      const r = await revisarPacote({ arquivo: pacote(raiz, 'p.md', [c]), raiz, agy: 'agy', rodar: f.rodar })
      assert.equal(r.codigo, 1, `${c}: ${r.saida}`)
      assert.ok(!f.chamadas.some(ch => (ch.opts.entrada || '').includes('ENV-ISCA')), `${c} vazou`)
    }
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('agy que nao roda vira aviso de uma linha com saida 2', async () => {
  const raiz = projeto()
  try {
    const f = falso({ usage: { code: 1, stdout: 'Error: Please sign in', stderr: '' } })
    const r = await revisarPacote({ arquivo: pacote(raiz, 'p.md', []), raiz, agy: 'agy', rodar: f.rodar })
    assert.equal(r.codigo, 2)
    assert.match(r.saida, /nao rodou \(deslogado/)
    assert.equal(r.saida.split('\n').length, 1)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})

test('--estado nos quatro casos, sem mandar pedido', async () => {
  assert.equal((await estado({ agy: null })).estado, 'ausente')
  const deslogado = falso({ usage: { code: 1, stdout: 'Error: Please sign in', stderr: '' } })
  assert.equal((await estado({ agy: 'agy', rodar: deslogado.rodar })).estado, 'deslogado')
  assert.equal((await estado({ agy: 'agy', rodar: falso({ usage: USAGE(0.05) }).rodar })).estado, 'sem-cota')
  const ligado = falso({ usage: USAGE(0.62) })
  const e = await estado({ agy: 'agy', rodar: ligado.rodar })
  assert.equal(e.estado, 'ligado')
  assert.match(e.linha, /62%/)
  assert.ok(ligado.chamadas.every(c => c.args[0] === 'usage'))
})

test('caminhosDoPacote le a secao ARQUIVOS ate a linha em branco', () => {
  assert.deepEqual(caminhosDoPacote('x\nARQUIVOS:\n- `a.md`\n* b/c.md\nd.md\n\nE: nao'), ['a.md', 'b/c.md', 'd.md'])
  assert.deepEqual(caminhosDoPacote('sem secao'), [])
  // o molde do revisor traz "> ARQUIVOS: ..." na mesma linha: a lista em linha e a citada tambem valem
  assert.deepEqual(caminhosDoPacote('PEDIDO: x\nARQUIVOS: AGENTS.md, _contexto/decisoes.md'), ['AGENTS.md', '_contexto/decisoes.md'])
  assert.deepEqual(caminhosDoPacote('> ARQUIVOS:\n> AGENTS.md\n> - b.md'), ['AGENTS.md', 'b.md'])
  assert.deepEqual(caminhosDoPacote('> ARQUIVOS: ...'), [])
  assert.deepEqual(caminhosDoPacote('**ARQUIVOS:** a.md'), ['a.md'])
})

test('permissao de outra area nao vale', () => {
  const raiz = projeto({ permissao: false })
  try {
    writeFileSync(join(raiz, '_contexto', 'autonomia.md'), ['# P', '', CERCA + 'autonomia', 'area: apagar', 'pode: apagar', CERCA, ''].join('\n'))
    assert.equal(temPermissao(raiz), false)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
})
