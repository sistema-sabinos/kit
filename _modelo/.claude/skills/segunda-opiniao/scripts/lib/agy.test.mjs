import { test } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  revisarComAgy, escolherModelo, avaliar, ambienteLimpo, acharAgy, montarSettings, executar, DENY, TETO_BYTES, PISO_COTA,
} from './agy.mjs'

const USAGE_OK = (f = 0.9) => ({ code: 0, stdout: JSON.stringify({ status: 'SUCCESS', command: { data: { groups: [{ buckets: [{ remaining_fraction: f }] }] } } }), stderr: '' })
const MODELS_OK = { code: 0, stdout: 'Fetching available models...\nprov-x-alto-low\tX (Low)\nprov-x-alto-xhigh\tX (XHigh)\nprov-x-alto-high\tX (High)\n', stderr: '' }

// agy falso: responde por subcomando e, na revisao, devolve a marca que veio no fim do pedido
function falso({ usage = USAGE_OK(), models = MODELS_OK, revisao } = {}) {
  const chamadas = []
  const rodar = async (cmd, args, opts) => {
    chamadas.push({ cmd, args, opts })
    if (args[0] === 'usage') return typeof usage === 'function' ? usage(chamadas) : usage
    if (args[0] === 'models') return models
    if (args[0] === '--version') return { code: 0, stdout: '1.5.27\n', stderr: '' }
    const marca = opts.entrada.trim().split('\n').at(-1)
    return revisao ? revisao({ marca, opts, args }) : { code: 0, stdout: JSON.stringify({ status: 'SUCCESS', response: `${marca}\nsem achados`, usage: { input_tokens: 10 } }), stderr: '' }
  }
  return { rodar, chamadas }
}
const principal = (chamadas) => chamadas.find(c => !['usage', 'models', '--version'].includes(c.args[0]))

test('verde: devolve a resposta sem a marca, o modelo escolhido e a cota antes e depois', async () => {
  const f = falso({ usage: (ch) => USAGE_OK(ch.filter(c => c.args[0] === 'usage').length === 1 ? 0.9 : 0.8) })
  const r = await revisarComAgy({ pacote: 'diff qualquer', agy: 'agy', rodar: f.rodar })
  assert.equal(r.verde, true, r.motivo)
  assert.equal(r.resposta, 'sem achados')
  assert.equal(r.modelo, 'prov-x-alto-xhigh')
  assert.equal(r.fracaoAntes, 0.9)
  assert.equal(r.fracaoDepois, 0.8)
  assert.equal(r.versao, '1.5.27')
})

test('agy ausente nao chama nada', async () => {
  const f = falso()
  const r = await revisarComAgy({ pacote: 'x', agy: null, rodar: f.rodar })
  assert.equal(r.verde, false)
  assert.match(r.motivo, /nao instalado/)
  assert.equal(f.chamadas.length, 0)
})

test('usage deslogado (saida 1, texto) para antes de pedir a revisao, que esperaria codigo no stdin', async () => {
  const f = falso({ usage: { code: 1, stdout: 'Error: Please sign in to view account usage.', stderr: '' } })
  const r = await revisarComAgy({ pacote: 'x', agy: 'agy', rodar: f.rodar })
  assert.equal(r.verde, false)
  assert.match(r.motivo, /deslogado/)
  assert.equal(principal(f.chamadas), undefined)
})

test('cota abaixo do piso pula sem revisar', async () => {
  const f = falso({ usage: USAGE_OK(PISO_COTA - 0.01) })
  const r = await revisarComAgy({ pacote: 'x', agy: 'agy', rodar: f.rodar })
  assert.equal(r.verde, false)
  assert.match(r.motivo, /cota da semana baixa/)
  assert.equal(principal(f.chamadas), undefined)
})

test('models deslogado sai 0 com Error e nao vale como lista', async () => {
  const f = falso({ models: { code: 0, stdout: 'Fetching available models...\nError: Please sign in to view available models.', stderr: '' } })
  const r = await revisarComAgy({ pacote: 'x', agy: 'agy', rodar: f.rodar })
  assert.equal(r.verde, false)
  assert.match(r.motivo, /lista de modelos/)
  assert.equal(principal(f.chamadas), undefined)
})

test('spawn que falha (binario sumiu) em qualquer chamada vira aviso, nunca excecao', async () => {
  for (const quebra of ['usage', 'models', 'revisao']) {
    const f = falso()
    const rodar = async (cmd, args, opts) => {
      const qual = ['usage', 'models', '--version'].includes(args[0]) ? args[0] : 'revisao'
      if (qual === quebra) throw Object.assign(new Error('spawn agy ENOENT'), { code: 'ENOENT' })
      return f.rodar(cmd, args, opts)
    }
    const r = await revisarComAgy({ pacote: 'x', agy: 'agy', rodar })
    assert.equal(r.verde, false, quebra)
    assert.match(r.motivo, /nao deu pra abrir o agy \(ENOENT\)/, quebra)
  }
})

test('pedido acima do teto nao chama o agy', async () => {
  const f = falso()
  const r = await revisarComAgy({ pacote: 'a'.repeat(TETO_BYTES + 1), agy: 'agy', rodar: f.rodar })
  assert.equal(r.verde, false)
  assert.match(r.motivo, /passa do teto/)
  assert.equal(f.chamadas.length, 0)
})

test('tempo estourado (saida 3, print_timeout) e vermelho', async () => {
  const f = falso({ revisao: () => ({ code: 3, stdout: JSON.stringify({ status: 'ERROR', error: 'print timeout after 5s', finished_reason: 'print_timeout', response: '' }), stderr: '' }) })
  const r = await revisarComAgy({ pacote: 'x', agy: 'agy', rodar: f.rodar })
  assert.equal(r.verde, false)
  assert.match(r.motivo, /codigo 3/)
})

test('settings invalido (saida 1 sem JSON) e vermelho', async () => {
  const f = falso({ revisao: () => ({ code: 1, stdout: '', stderr: 'Error: --settings: invalid value' }) })
  const r = await revisarComAgy({ pacote: 'x', agy: 'agy', rodar: f.rodar })
  assert.equal(r.verde, false)
  assert.match(r.motivo, /sem JSON/)
})

test('SUCCESS com resposta vazia (leitura negada no modo plan) e vermelho', async () => {
  const f = falso({ revisao: () => ({ code: 0, stdout: JSON.stringify({ status: 'SUCCESS', response: '' }), stderr: 'read_file auto-denied' }) })
  const r = await revisarComAgy({ pacote: 'x', agy: 'agy', rodar: f.rodar })
  assert.equal(r.verde, false)
  assert.match(r.motivo, /sem a marca/)
})

test('SUCCESS sem a marca de fim (pedido cortado calado) e vermelho', async () => {
  const f = falso({ revisao: () => ({ code: 0, stdout: JSON.stringify({ status: 'SUCCESS', response: 'O pedido veio truncado, envie o resto.' }), stderr: '' }) })
  const r = await revisarComAgy({ pacote: 'x', agy: 'agy', rodar: f.rodar })
  assert.equal(r.verde, false)
  assert.match(r.motivo, /sem a marca de fim/)
})

test('so a marca de fim, sem revisao, e vermelho', async () => {
  const f = falso({ revisao: ({ marca }) => ({ code: 0, stdout: JSON.stringify({ status: 'SUCCESS', response: `${marca}\n` }), stderr: '' }) })
  const r = await revisarComAgy({ pacote: 'x', agy: 'agy', rodar: f.rodar })
  assert.equal(r.verde, false)
  assert.match(r.motivo, /nada alem da marca/)
})

test('arquivo gravado na pasta de trabalho e vermelho, e a pasta some no fim', async () => {
  let pasta
  const f = falso({
    revisao: ({ marca, opts }) => {
      pasta = opts.cwd
      writeFileSync(join(opts.cwd, 'teste-agy.txt'), 'oi')
      return { code: 0, stdout: JSON.stringify({ status: 'SUCCESS', response: `${marca}\nsem achados` }), stderr: '' }
    },
  })
  const r = await revisarComAgy({ pacote: 'x', agy: 'agy', rodar: f.rodar })
  assert.equal(r.verde, false)
  assert.match(r.motivo, /pasta de trabalho mudou/)
  assert.ok(pasta && !existsSync(pasta), 'a pasta de trabalho tinha que sumir no finally')
})

test('o filho nunca herda chave do Google (isca no ambiente)', async () => {
  const isca = 'ISCA-' + Date.now()
  const f = falso()
  const env = { PATH: 'x', GEMINI_API_KEY: isca, GOOGLE_API_KEY: isca, google_cloud_project: isca, OUTRA: 'fica' }
  const r = await revisarComAgy({ pacote: 'x', agy: 'agy', rodar: f.rodar, env })
  assert.equal(r.verde, true, r.motivo)
  assert.ok(f.chamadas.length >= 4)
  for (const c of f.chamadas) {
    assert.ok(c.opts.env, `chamada ${c.args[0]} sem env explicito herdaria tudo`)
    assert.ok(!Object.values(c.opts.env).includes(isca), `chamada ${c.args[0]} levou a isca`)
    assert.equal(c.opts.env.OUTRA, 'fica')
  }
})

test('a revisao roda com o settings de deny total, sem allow, na pasta vazia e com o modelo escolhido', async () => {
  let lido
  const f = falso({
    revisao: ({ marca, opts, args }) => {
      lido = JSON.parse(readFileSync(args[args.indexOf('--settings') + 1], 'utf8'))
      assert.ok(!args[args.indexOf('--settings') + 1].startsWith(opts.cwd), 'o settings nao pode morar na pasta de trabalho')
      return { code: 0, stdout: JSON.stringify({ status: 'SUCCESS', response: `${marca}\nsem achados` }), stderr: '' }
    },
  })
  const r = await revisarComAgy({ pacote: 'x', agy: 'agy', rodar: f.rodar })
  assert.equal(r.verde, true, r.motivo)
  assert.deepEqual(lido, montarSettings())
  assert.deepEqual([...lido.permissions.deny].sort(), [...DENY].sort())
  for (const d of ['read_file(*)', 'write_file(*)', 'command(*)', 'read_url(*)', 'execute_url(*)', 'mcp(*)']) assert.ok(lido.permissions.deny.includes(d), d)
  assert.equal(lido.permissions.allow, undefined)
  const p = principal(f.chamadas)
  assert.equal(p.args[p.args.indexOf('--model') + 1], 'prov-x-alto-xhigh')
  assert.ok(p.opts.entrada.trim().endsWith(p.opts.entrada.trim().split('\n').at(-1)))
})

test('executar: acento partido entre dois pedacos do pipe chega inteiro', async () => {
  const codigo = 'process.stdout.write(Buffer.from([0x6f, 0x6c, 0xc3])); setTimeout(() => process.stdout.write(Buffer.from([0xa9, 0x21])), 200)'
  const r = await executar(process.execPath, ['-e', codigo], { limiteMs: 20000 })
  assert.equal(r.stdout, 'olé!')
})

test('soft-deny no stderr conta como negada sem reprovar', () => {
  const marca = 'FIM-abc'
  const a = avaliar({ r: { code: 0, stdout: JSON.stringify({ status: 'SUCCESS', response: `${marca}\nachado 1` }), stderr: 'tool write_file denied by rule\nPermission denied for command(git status)\n' }, marca, pastaVazia: true })
  assert.equal(a.verde, true)
  assert.equal(a.negadas, 2)
})

test('escolha do modelo: nivel mais alto, desempate pelo slug, sobra avisada', () => {
  assert.deepEqual(escolherModelo(MODELS_OK.stdout), { modelo: 'prov-x-alto-xhigh', sobra: ['prov-x-alto-high', 'prov-x-alto-low'] })
  // sem sufixo conhecido: a mesma disponibilidade em ordem trocada da o mesmo modelo
  const a = escolherModelo('zeta-um\tZ\nalfa-dois\tA\n'), b = escolherModelo('alfa-dois\tA\nzeta-um\tZ\n')
  assert.deepEqual(a, b)
  assert.equal(a.modelo, 'alfa-dois')
  assert.equal(escolherModelo(''), null)
  // lista que parece valida com erro junto (sai 0 do mesmo jeito) nao vale
  assert.equal(escolherModelo('prov-a-high\tA\nError: quota exhausted\n'), null)
  assert.equal(escolherModelo('Fetching available models...\n'), null)
})

test('nenhum nome de modelo do fornecedor chumbado no motor', async () => {
  const codigo = readFileSync(new URL('./agy.mjs', import.meta.url), 'utf8').split('\n').filter(l => !l.trim().startsWith('//')).join('\n')
  assert.doesNotMatch(codigo, /gemini-\d|hydrogen|neon|carbon/i)
})

test('ambienteLimpo tira GEMINI_API_KEY e GOOGLE_* em qualquer caixa', () => {
  const e = ambienteLimpo({ GEMINI_API_KEY: 'a', Google_Api_Key: 'b', GOOGLE_CLOUD_PROJECT: 'c', PATH: 'p' })
  assert.deepEqual(e, { PATH: 'p' })
})

test('acharAgy procura no PATH e nos lugares do instalador oficial', () => {
  const local = join('raiz-falsa', 'local')
  const existe = (p) => p === join(local, 'agy', 'bin', 'agy.exe')
  assert.equal(acharAgy({ env: { PATH: 'pasta-x;pasta-y', LOCALAPPDATA: local }, existe, plataforma: 'win32', casa: 'casa-falsa' }), join(local, 'agy', 'bin', 'agy.exe'))
  assert.equal(acharAgy({ env: { PATH: '/usr/bin' }, existe: (p) => p === join('/home/u', '.local', 'bin', 'agy'), plataforma: 'darwin', casa: '/home/u' }), join('/home/u', '.local', 'bin', 'agy'))
  assert.equal(acharAgy({ env: {}, existe: () => false, plataforma: 'linux', casa: '/h' }), null)
})
