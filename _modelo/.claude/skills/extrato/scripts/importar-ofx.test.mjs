// Testes do importar-ofx: caderno, saldo, buraco entre arquivos e pasta do backup. Dado inventado.
// Rodar: node --test importar-ofx.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { executar, pastaExtrato } from './extrato.mjs'
import { importarOfx } from './importar-ofx.mjs'
import { idConta } from './lib/ofx.mjs'
import { lerCaderno, lerJson, arquivos } from './lib/caderno.mjs'

const ID = idConta('0260', '', '12345-6')
const NOV = [['20261103', '100.00', 'Pix A', '1'], ['20261110', '-30.50', 'Boleto', '2']]

function ofx(trns, { de = '20261101', ate = '20261130', saldo = null, saldoEm = ate, gerado = '' } = {}) {
  const l = trns.map(([d, v, m, f]) => `<STMTTRN><DTPOSTED>${d}<TRNAMT>${v}<FITID>${f}<MEMO>${m}</STMTTRN>`).join('')
  const s = saldo === null ? '' : `<LEDGERBAL><BALAMT>${saldo}<DTASOF>${saldoEm}</LEDGERBAL>`
  return `<OFX>${gerado && `<DTSERVER>${gerado}`}<STMTRS><CURDEF>BRL<BANKACCTFROM><BANKID>0260<ACCTID>12345-6</BANKACCTFROM><BANKTRANLIST><DTSTART>${de}<DTEND>${ate}${l}</BANKTRANLIST>${s}</STMTRS></OFX>`
}

async function comRaiz(fn) {
  const tudo = mkdtempSync(join(tmpdir(), 'extrato-ofx-'))
  try {
    const raiz = join(tudo, 'projeto')
    mkdirSync(raiz)
    // relogio proprio, um minuto por importacao, pra o nome do bruto nao depender da maquina
    let minuto = 0
    const importar = async (texto, op = {}) => {
      const arquivo = join(tudo, 'baixado.ofx')
      writeFileSync(arquivo, texto)
      const r = await importarOfx({ raiz, arquivo, hoje: '2027-02-01', agora: new Date(2026, 11, 1, 10, minuto++), ...op })
      return { ...r, texto: r.linhas.join('\n') }
    }
    const rodar = async (...args) => {
      const saida = []
      const codigo = await executar([...args, '--raiz', raiz], x => saida.push(x))
      return { codigo, texto: saida.join('\n') }
    }
    const estado = () => lerJson(arquivos(pastaExtrato(raiz)).estado, null)
    return await fn({ tudo, raiz, importar, rodar, estado, caderno: () => lerCaderno(pastaExtrato(raiz)) })
  } finally { rmSync(tudo, { recursive: true, force: true }) }
}

test('ofx: primeira importacao acha o saldo inicial e a segunda confere', () => comRaiz(async ({ importar, estado, caderno }) => {
  const a = await importar(ofx(NOV, { saldo: '1069.50' }))
  assert.equal(a.codigo, 0, a.texto)
  assert.equal(caderno().length, 2)
  assert.equal(estado().contas[ID].saldoInicial, 100000)
  const b = await importar(ofx([['20261205', '10.00', 'Pix B', '1']], { de: '20261201', ate: '20261231', saldo: '1079.50' }))
  assert.match(b.texto, /saldo conferido com o banco/)
  const c = await importar(ofx([['20270105', '1.00', 'x', '1']], { de: '20270101', ate: '20270131', saldo: '1079.50' }))
  assert.equal(c.codigo, 1)
  assert.match(c.texto, /diferenca de -R\$ 1,00/)
}))

test('ofx: dois lancamentos iguais no mesmo dia entram os dois, e reimportar da zero novos', () => comRaiz(async ({ importar, caderno }) => {
  const iguais = [['20261103', '50.00', 'Pix', 'a'], ['20261103', '50.00', 'Pix', 'b']]
  await importar(ofx(iguais))
  assert.equal(caderno().length, 2)
  const r = await importar(ofx(iguais.map(([d, v, m]) => [d, v, m, 'outro'])))
  assert.match(r.texto, /0 lancamento\(s\) novo\(s\), 0 ajuste/)
  assert.equal(caderno().length, 2)
}))

test('ofx: arquivo do meio do dia e depois o do dia inteiro completa sem duplicar', () => comRaiz(async ({ importar, caderno }) => {
  await importar(ofx([['20261130', '50.00', 'Pix', '1']]))
  await importar(ofx([['20261130', '50.00', 'Pix', '1'], ['20261130', '50.00', 'Pix', '2'], ['20261130', '7.00', 'Tarde', '3']]))
  assert.equal(caderno().length, 3)
  assert.equal(caderno().reduce((s, l) => s + Number(l.centavos), 0), 10700)
}))

test('ofx: FITID repetido entre meses nao engole lancamento', () => comRaiz(async ({ importar, caderno }) => {
  await importar(ofx([['20261103', '50.00', 'Doc 000001', '000001']]))
  await importar(ofx([['20261203', '50.00', 'Doc 000001', '000001']], { de: '20261201', ate: '20261231' }))
  assert.equal(caderno().length, 2)
}))

test('ofx: buraco entre arquivos recusa e diz os dias, dos dois lados', () => comRaiz(async ({ importar, caderno }) => {
  await importar(ofx(NOV))
  const depois = await importar(ofx([], { de: '20261205', ate: '20261231' }))
  assert.equal(depois.codigo, 1)
  assert.match(depois.texto, /faltam os dias de 01\/12\/2026 a 04\/12\/2026/)
  const antes = await importar(ofx([], { de: '20261001', ate: '20261015' }))
  assert.match(antes.texto, /faltam os dias de 16\/10\/2026 a 31\/10\/2026/)
  assert.equal(caderno().length, 2)
}))

test('ofx: mes anterior importado depois leva o comeco e o saldo inicial pra tras', () => comRaiz(async ({ importar, estado, rodar }) => {
  await importar(ofx(NOV, { saldo: '1069.50' }))
  const r = await importar(ofx([['20261020', '200.00', 'Pix C', '1']], { de: '20261001', ate: '20261031', saldo: '1000.00' }))
  assert.match(r.texto, /saldo conferido com o banco/)
  assert.deepEqual([estado().contas[ID].inicio, estado().contas[ID].saldoInicial, estado().contas[ID].ultimaSincronizacao], ['2026-10-01', 80000, '2026-11-30'])
  await rodar('conta', ID, '--dono', 'empresa', '--apelido', 'PJ')
  assert.match((await rodar('resumo', '2026-11')).texto, /comecou com R\$ 1\.000,00, entrou R\$ 100,00, saiu R\$ 30,50, terminou com R\$ 1\.069,50/)
}))

test('ofx: saldo de outro dia nao confere nada, e o informado confere', () => comRaiz(async ({ importar, estado }) => {
  const a = await importar(ofx(NOV, { saldo: '5000.00', saldoEm: '20261226' }))
  assert.match(a.texto, /falta o saldo do fim do dia 30\/11\/2026/)
  assert.equal(estado().contas[ID].saldoInicial, null)
  const b = await importar(ofx(NOV, { saldo: '5000.00', saldoEm: '20261226' }), { saldo: '1.069,50' })
  assert.equal(b.codigo, 0, b.texto)
  assert.equal(estado().contas[ID].saldoInicial, 100000)
}))

test('ofx: reimportar mes antigo nao apaga a divergencia do mes novo', () => comRaiz(async ({ importar, rodar }) => {
  const nov = ofx([['20261103', '100.00', 'Pix', '1']], { saldo: '1100.00' })
  await importar(nov)
  assert.equal((await importar(ofx([['20261205', '10.00', 'Pix', '1']], { de: '20261201', ate: '20261231', saldo: '999.00' }))).codigo, 1)
  const r = await importar(nov)
  assert.equal(r.codigo, 1, r.texto)
  assert.match(r.texto, /SALDO NAO BATE[^]*31\/12\/2026[^]*diferenca de -R\$ 111,00/)
  await rodar('conta', ID, '--dono', 'empresa')
  assert.match((await rodar('resumo', '2026-12')).texto, /resumo recusado/)
}))

test('ofx: saldo do meio do dia nao vira divergencia quando o dia se completa', () => comRaiz(async ({ importar }) => {
  await importar(ofx(NOV, { saldo: '1069.50' }))
  await importar(ofx([['20261210', '20.00', 'Pix', '1']], { de: '20261201', ate: '20261210', saldo: '1089.50' }))
  const r = await importar(ofx([['20261210', '20.00', 'Pix', '1'], ['20261210', '5.00', 'Tarde', '2']], { de: '20261201', ate: '20261231', saldo: '1094.50' }))
  assert.equal(r.codigo, 0, r.texto)
  assert.match(r.texto, /saldo conferido com o banco/)
}))

test('ofx: arquivo velho do meio do dia, importado depois do dia inteiro, nao apaga a tarde nem acusa o saldo', () => comRaiz(async ({ importar, caderno }) => {
  await importar(ofx([['20261103', '100.00', 'Pix A', '1'], ['20261110', '20.00', 'Manha', '2'], ['20261110', '7.00', 'Tarde', '3']], { saldo: '1127.00' }))
  const r = await importar(ofx([['20261103', '100.00', 'Pix A', '1'], ['20261110', '20.00', 'Manha', '2']], { ate: '20261110', saldo: '1120.00' }))
  assert.match(r.texto, /0 lancamento\(s\) novo\(s\), 0 ajuste/)
  assert.equal(r.codigo, 0, r.texto)
  assert.equal(caderno().length, 3)
  // o que sumiu antes do ultimo dia continua saindo: ali o arquivo cobre o dia inteiro
  assert.match((await importar(ofx([['20261110', '20.00', 'Manha', '2']], { ate: '20261110' }))).texto, /1 ajuste/)
}))

test('ofx: banco que corrige lancamento do ultimo dia troca o valor, sem somar os dois', () => comRaiz(async ({ importar, caderno }) => {
  const soma = () => caderno().reduce((s, l) => s + Number(l.centavos), 0)
  await importar(ofx([['20261130', '50.00', 'Pix', '1']]))
  const r = await importar(ofx([['20261130', '60.00', 'Pix corrigido', '1']]))
  assert.match(r.texto, /1 lancamento\(s\) novo\(s\), 1 ajuste/)
  assert.equal(soma(), 6000)
}))

test('ofx: a hora em que o arquivo nasceu decide quem e o velho', () => comRaiz(async ({ importar, caderno }) => {
  const soma = () => caderno().reduce((s, l) => s + Number(l.centavos), 0)
  const manha = ['20261130', '20.00', 'Manha', '1']
  const tarde = ['20261130', '7.00', 'Tarde', '2']
  await importar(ofx([manha, tarde], { gerado: '20261130220000' }))
  await importar(ofx([manha], { gerado: '20261130120000' }))
  assert.equal(soma(), 2700, 'o velho nao apaga a tarde')
  await importar(ofx([manha], { gerado: '20261201090000' }))
  assert.equal(soma(), 2000, 'o novo sem a tarde: o banco tirou o lancamento')
}))

test('ofx: mes antigo corrigido depois do mes seguinte troca o valor, porque a hora se compara dia a dia', () => comRaiz(async ({ importar, caderno }) => {
  await importar(ofx([['20261130', '50.00', 'Pix', '1']], { gerado: '20261201090000' }))
  await importar(ofx([['20261205', '1.00', 'x', '1']], { de: '20261201', ate: '20261220', gerado: '20261221090000' }))
  await importar(ofx([['20261130', '60.00', 'Pix', '1']], { gerado: '20261202090000' }))
  assert.equal(caderno().filter(l => l.data === '2026-11-30').reduce((s, l) => s + Number(l.centavos), 0), 6000)
}))

test('ofx: mesmo numero em outra agencia e outra conta', () => comRaiz(async ({ importar, caderno, estado }) => {
  const ag = n => ofx(NOV).replace('<ACCTID>', `<BRANCHID>${n}<ACCTID>`)
  await importar(ag('0001'))
  await importar(ag('0002'))
  assert.equal(Object.keys(estado().contas).length, 2)
  assert.equal(caderno().length, 4)
}))

test('ofx: sem saldo o resumo nao mostra comeco e fim', () => comRaiz(async ({ importar, rodar }) => {
  await importar(ofx(NOV))
  await rodar('conta', ID, '--dono', 'empresa', '--apelido', 'PJ')
  const r = await rodar('resumo', '2026-11')
  assert.equal(r.codigo, 0, r.texto)
  assert.match(r.texto, /PJ \(empresa\): entrou R\$ 100,00, saiu R\$ 30,50; saldo nao conferido/)
  assert.doesNotMatch(r.texto, /comecou|terminou|NaN|null/)
}))

test('ofx: arquivo em dados/ fora de extrato e recusado; dentro de dados/extrato/ entra', () => comRaiz(async ({ raiz, importar, rodar }) => {
  for (const [pasta, codigo] of [['dados', 1], ['dados/extrato', 0]]) {
    mkdirSync(join(raiz, pasta), { recursive: true })
    const arquivo = join(raiz, pasta, 'nov.ofx')
    writeFileSync(arquivo, ofx(NOV))
    const r = await importar(ofx(NOV), { arquivo })
    assert.equal(r.codigo, codigo, r.texto)
    if (codigo) { assert.match(r.texto, /pode ir pro backup/); assert.ok(!existsSync(join(pastaExtrato(raiz), 'caderno.csv'))) }
  }
  assert.equal((await rodar('importar-ofx', join(raiz, 'dados/extrato/nov.ofx'))).codigo, 0, 'pela linha de comando tambem')
}))

test('ofx: lancamento de dia que ainda nao chegou recusa o arquivo', () => comRaiz(async ({ raiz, importar }) => {
  const r = await importar(ofx(NOV), { hoje: '2026-11-09' })
  assert.match(r.texto, /ainda nao chegou/)
  assert.ok(!existsSync(join(pastaExtrato(raiz), 'caderno.csv')))
}))

test('ofx: com o backup aberto nada entra', () => comRaiz(async ({ raiz, importar }) => {
  const r = await importar(ofx(NOV), { backup: () => false })
  assert.equal(r.codigo, 1)
  assert.ok(!existsSync(pastaExtrato(raiz)))
}))

test('ofx: queda no meio trava o resumo e a reimportacao conserta', () => comRaiz(async ({ importar, rodar, caderno }) => {
  await assert.rejects(importar(ofx(NOV, { saldo: '1069.50' }), { depoisDoCaderno: () => { throw new Error('caiu') } }), /caiu/)
  assert.match((await rodar('conferencia')).texto, /parou no meio/)
  const r = await importar(ofx(NOV, { saldo: '1069.50' }))
  assert.equal(r.codigo, 0, r.texto)
  assert.equal(caderno().length, 2)
  assert.doesNotMatch((await rodar('conferencia')).texto, /parou no meio/)
}))

test('ofx: arquivo que nao e OFX sai com recado de gente', () => comRaiz(async ({ importar }) => {
  const r = await importar('data;valor\n01/11/2026;10')
  assert.equal(r.codigo, 1)
  assert.match(r.texto, /confira se o banco baixou em OFX/)
}))
