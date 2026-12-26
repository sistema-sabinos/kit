// Testes do leitor de OFX, com arquivo montado aqui e dado inventado. Rodar: node --test ofx.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lerOfx, centavosOfx, chavesPorConteudo, idConta, contraparteDaDescricao } from './ofx.mjs'

const CAB = (charset = '1252') => `OFXHEADER:100\r\nDATA:OFXSGML\r\nVERSION:102\r\nENCODING:USASCII\r\nCHARSET:${charset}\r\n\r\n`
const sgml = (trns, { de = '20261101', ate = '20261130', saldo = '<LEDGERBAL><BALAMT>1000.00<DTASOF>20261130</LEDGERBAL>' } = {}) =>
  `<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL<BANKACCTFROM><BANKID>0260<ACCTID>12345-6<ACCTTYPE>CHECKING</BANKACCTFROM>` +
  `<BANKTRANLIST><DTSTART>${de}000000[-3:BRT]<DTEND>${ate}000000[-3:BRT]${trns}</BANKTRANLIST>${saldo}</STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`
const trn = (data, valor, memo, fitid = 'x') => `\r\n<STMTTRN>\r\n<TRNTYPE>OTHER\r\n<DTPOSTED>${data}\r\n<TRNAMT>${valor}\r\n<FITID>${fitid}\r\n<MEMO>${memo}\r\n</STMTTRN>`

const palavra = fn => { try { fn() } catch (e) { return e.palavra } return 'nao lancou' }

test('ofx: tag sem fechamento e acento em 1252', () => {
  const r = lerOfx(Buffer.from(CAB() + sgml(trn('20261103000000[-3:BRT]', '-120.50', 'Pagamento João &amp; Cia')), 'latin1'))
  assert.equal(r.contas.length, 1)
  const c = r.contas[0]
  assert.deepEqual([c.banco, c.numero, c.moeda, c.de, c.ate], ['0260', '12345-6', 'BRL', '2026-11-01', '2026-11-30'])
  assert.deepEqual(c.saldo, { centavos: 100000, em: '2026-11-30' })
  assert.deepEqual(c.lancamentos, [{ data: '2026-11-03', centavos: -12050, descricao: 'Pagamento João & Cia', fitid: 'x' }])
})

test('ofx: cabecalho diz 1252 e o arquivo e UTF-8, o acento sai certo', () => {
  const r = lerOfx(Buffer.from(CAB() + sgml(trn('20261103', '10.00', 'Transferência')), 'utf8'))
  assert.equal(r.contas[0].lancamentos[0].descricao, 'Transferência')
})

test('ofx: XML com tudo fechado e lancamento sem fechamento dao o mesmo resultado', () => {
  const fechado = trn('20261103', '10.00', 'Pix').replace(/<(TRNTYPE|DTPOSTED|TRNAMT|FITID|MEMO)>([^\r]*)/g, '<$1>$2</$1>')
  const aberto = trn('20261103', '10.00', 'Pix').replace('</STMTTRN>', '')
  assert.ok(fechado.includes('</MEMO>') && !aberto.includes('</STMTTRN>'), 'canario: as duas formas sao diferentes')
  const de = x => lerOfx(Buffer.from('<?xml version="1.0" encoding="UTF-8"?>' + sgml(x + x))).contas[0].lancamentos
  assert.equal(de(fechado).length, 2)
  assert.deepEqual(de(fechado), de(aberto))
})

test('ofx: valor com ponto, virgula e milhar; ambiguo recusa', () => {
  const casos = [['-1234.56', -123456], ['1.234,56', 123456], ['1,234.56', 123456], ['+10', 1000], ['0.05', 5], ['10.5', 1050], ['10.5000', 1050], ['1.234.567', 123456700], ['-0.00', 0]]
  for (const [t, c] of casos) assert.equal(centavosOfx(t), c, t)
  for (const t of ['1.234', '12.345', 'abc', '', '1.2.3', '--5']) assert.equal(palavra(() => centavosOfx(t)), 'ofx-estranho', t)
})

test('ofx: chave pelo conteudo conta os iguais do dia e ignora o FITID', () => {
  const l = fitid => ({ data: '2026-11-03', centavos: 5000, descricao: 'Pix  Recebido', fitid })
  const a = chavesPorConteudo([l('1'), l('2')]).map(x => x.idOrigem)
  assert.equal(new Set(a).size, 2)
  assert.deepEqual(a, chavesPorConteudo([l('9'), l('8')]).map(x => x.idOrigem))
  const outroDia = chavesPorConteudo([{ ...l('1'), data: '2026-11-04' }])[0].idOrigem
  assert.ok(!a.includes(outroDia), 'FITID igual em outro dia e outro lancamento')
})

test('ofx: periodo estica ate cobrir o lancamento, e conta tem id estavel sem o numero', () => {
  const c = lerOfx(Buffer.from(CAB() + sgml(trn('20261201', '1.00', 'fora')))).contas[0]
  assert.equal(c.ate, '2026-12-01')
  assert.match(idConta('0260', '1', '12345-6'), /^ofx-[0-9a-f]{12}$/)
  assert.ok(!idConta('0260', '1', '12345-6').includes('12345'))
  assert.notEqual(idConta('0260', '1', '12345-6'), idConta('0260', '2', '12345-6'))
})

test('ofx: PDF, cartao, data impossivel e conta sem numero recusam com palavra', () => {
  assert.equal(palavra(() => lerOfx(Buffer.from('%PDF-1.7'))), 'ofx-estranho')
  assert.equal(palavra(() => lerOfx(Buffer.from('<OFX><CCSTMTRS><CURDEF>BRL</CCSTMTRS></OFX>'))), 'ofx-de-cartao')
  assert.equal(palavra(() => lerOfx(Buffer.from(sgml(trn('20261131', '1.00', 'x'))))), 'ofx-estranho')
  assert.equal(palavra(() => lerOfx(Buffer.from(sgml('').replace('<ACCTID>12345-6', '')))), 'ofx-estranho')
})

test('ofx: nome e documento escritos na descricao saem separados; mascarado so da o nome', () => {
  const bolinha = String.fromCharCode(0x2022).repeat(3)
  const banco = 'BANCO TAL S.A. (0999) Agência: 1 Conta: 123-4'
  assert.deepEqual(contraparteDaDescricao(`Transferência recebida pelo Pix - LOJA TAL LTDA - 11.222.333/0001-81 - ${banco}`), { nome: 'LOJA TAL LTDA', documento: '11222333000181' })
  assert.deepEqual(contraparteDaDescricao(`Transferência enviada pelo Pix - Ana Reis - ${bolinha}.222.333-${bolinha.slice(1)} - ${banco}`), { nome: 'Ana Reis', documento: '' })
  assert.deepEqual(contraparteDaDescricao(`Pix - Ana Reis - ***.222.333-** - ${banco}`), { nome: 'Ana Reis', documento: '' })
  for (const x of ['Pagamento de boleto efetuado - DAS-SIMPLES NACIONAL', 'Tarifa', '', '11.222.333/0001-81 - x', 'Pix - 11.222.333/0001-81']) assert.equal(contraparteDaDescricao(x), null, x)
})

test('ofx: quebra de linha e controle escritos por entidade nao passam pra descricao', () => {
  const c = lerOfx(Buffer.from(sgml(trn('20261103', '1.00', 'a&#10;b&#27;c')))).contas[0]
  assert.equal(c.lancamentos[0].descricao, 'a b c')
})
