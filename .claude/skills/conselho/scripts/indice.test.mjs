// Testes do indice.mjs com projeto temporario.
// Rodar: node --test indice.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { rodar, indice, CORTE_KB, GRANDE_KB } from './indice.mjs'

const SCRIPT = fileURLToPath(new URL('./indice.mjs', import.meta.url))
const LF = String.fromCharCode(10), CRLF = String.fromCharCode(13, 10)
const CERCA = '`'.repeat(3)

function comProjeto(fn) {
  const p = mkdtempSync(join(tmpdir(), 'conselho-indice-'))
  try { mkdirSync(join(p, '_contexto')); return fn(p) } finally { rmSync(p, { recursive: true, force: true }) }
}

test('cada titulo sai com a faixa de linhas dele, em LF e em CRLF, e # em codigo nao conta', () => {
  const linhas = ['# Andamento', '', '## Hoje', 'a', CERCA + 'sh', '# comentario do codigo', CERCA, '## Feito', 'b']
  for (const fim of [LF, CRLF]) {
    const r = indice(linhas.join(fim) + fim)
    assert.equal(r.linhas, 9)
    assert.deepEqual(r.partes.map(p => [p.titulo, p.de, p.ate]), [['# Andamento', 1, 2], ['## Hoje', 3, 7], ['## Feito', 8, 9]])
  }
})

test('cerca so fecha com o mesmo sinal e o mesmo tamanho: exemplo nao vira titulo e a secao de depois aparece', () => {
  const til = '~'.repeat(3)
  const titulos = l => indice(l.join(LF)).partes.map(p => p.titulo)
  assert.deepEqual(titulos(['# Doc', CERCA + 'text', til, '## Exemplo', CERCA, '## Pendencias', 'viva']), ['# Doc', '## Pendencias'])
  assert.deepEqual(titulos(['# Doc', '`' + CERCA, CERCA, '## Exemplo', CERCA, '`' + CERCA, '## Fim']), ['# Doc', '## Fim'])
  assert.deepEqual(titulos(['# Doc', CERCA + 'um comando' + CERCA, '## Fim']), ['# Doc', '## Fim'], 'codigo na linha abriu cerca')
})

test('a faixa muda no corte: ate ele e pequena, um byte acima e grande', () => comProjeto(p => {
  writeFileSync(join(p, 'a.md'), 'x'.repeat(CORTE_KB * 1024))
  assert.match(rodar(['a.md'], { projeto: p }).stdout, /^Faixa: pequena \(1 textos, 200 KB/)
  writeFileSync(join(p, 'b.md'), 'x')
  assert.match(rodar(['a.md', 'b.md'], { projeto: p }).stdout, /^Faixa: grande \(2 textos/)
  assert.match(rodar(['a.md', 'a.md'], { projeto: p }).stdout, /^Faixa: pequena \(1 textos/, 'o mesmo arquivo contou duas vezes')
}))

test('arquivo pequeno entra na soma sem indice; grande com um titulo so diz como procurar', () => comProjeto(p => {
  writeFileSync(join(p, 'curto.md'), ['# Curto', '## Parte', 'x'].join(LF))
  writeFileSync(join(p, 'longo.md'), ['# Longo', '## Agora', 'y'.repeat(GRANDE_KB * 1024), '## Antes', 'z'].join(LF))
  writeFileSync(join(p, 'lista.md'), ['# Decisoes', '- ' + 'd'.repeat(GRANDE_KB * 1024)].join(LF))
  const s = rodar(['curto.md', 'longo.md', 'lista.md'], { projeto: p }).stdout
  assert.ok(!s.includes('curto.md'), s)
  assert.match(s, /longo\.md: 5 linhas, 16 KB/)
  assert.match(s, /linhas 2 a 3 \(16 KB\): ## Agora/)
  assert.match(s, /linhas 4 a 5 \([\d,]+ KB\): ## Antes/)
  assert.match(s, /lista\.md: 2 linhas, 16 KB\n {2}sem titulos que dividam/)
}))

test('senha, pasta e arquivo que nao existe ficam fora da conta, avisados, e nada e gravado nem mostrado', () => comProjeto(p => {
  const ISCA = 'chave-isca-123'
  writeFileSync(join(p, '.env'), ISCA.repeat(3000))
  writeFileSync(join(p, '.env.local'), ISCA)
  writeFileSync(join(p, '.mcp.json'), ISCA)
  writeFileSync(join(p, '_contexto/empresa.md'), 'segredo-do-negocio ' + 'x'.repeat(GRANDE_KB * 1024))
  const antes = readdirSync(p, { recursive: true }).length
  const r = spawnSync(process.execPath, [SCRIPT, '.env', '.env.local', '.mcp.json', '_contexto', 'sumiu.md', '_contexto/empresa.md'], { cwd: p, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /^Faixa: pequena \(1 textos, 16 KB/)
  for (const f of ['.env (arquivo de senha)', '.env.local (arquivo de senha)', '.mcp.json (arquivo de senha)', '_contexto (pasta', 'sumiu.md (nao existe)']) assert.ok(r.stdout.includes(f), `sem o aviso: ${f}`)
  assert.ok(!r.stdout.includes(ISCA) && !r.stdout.includes('segredo-do-negocio'), 'mostrou conteudo')
  assert.equal(readdirSync(p, { recursive: true }).length, antes)
}))

test('sem arquivo e uso errado saem com codigo proprio', () => comProjeto(p => {
  assert.equal(rodar([], { projeto: p }).codigo, 2)
  assert.equal(rodar(['--tudo'], { projeto: p }).codigo, 2)
  assert.equal(rodar(['sumiu.md'], { projeto: p }).codigo, 1)
}))
