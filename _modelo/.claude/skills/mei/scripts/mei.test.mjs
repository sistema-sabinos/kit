// Testes do calendario e do teto do MEI. Rodar: node --test mei.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, readFileSync, writeFileSync, cpSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { proximoDas, valorDas, dasDaGuia, proximaDeclaracao, limiteDoAno, situacaoTeto, executar } from './mei.mjs'
import { executar as caixa, carregar } from '../../caixa/scripts/caixa.mjs'
import { lerArquivoFatos } from '../../caixa/scripts/lib/fatos.mjs'
import { valoresEmReais } from '../../caixa/scripts/lib/dinheiro.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
const SCRIPT = join(AQUI, 'mei.mjs')
const FATOS = join(AQUI, '..', 'referencias', 'fatos.md')
const fatos = lerArquivoFatos(FATOS)

function comRaiz(fn) {
  const raiz = mkdtempSync(join(tmpdir(), 'mei-'))
  try { return fn(raiz) } finally { rmSync(raiz, { recursive: true, force: true }) }
}

const rodar = (raiz, ...args) => {
  const out = []
  executar([...args, '--raiz', raiz], l => out.push(l))
  return out.join('\n')
}

// pedido ja quitado, pra o vendido e o recebido andarem juntos
function venda(raiz, valor, data) {
  // venda paga no dia: o sinal leva a mesma data (sem --data-sinal ele cairia em hoje, 5.7)
  caixa(['pedido', '--cliente', 'C', '--item', 'bolo', '--valor', valor, '--sinal', valor, '--data-sinal', data, '--entrega', data, '--data', data, '--raiz', raiz], () => {})
}

test('o fatos.md do MEI tem o que o script le, e os numeros batem entre si', () => {
  const [anual, mensal, excesso] = valoresEmReais(fatos.find(f => f.id === 'mei-teto').fato)
  assert.equal(anual, 8100000)
  assert.equal(mensal * 12, anual, 'o teto mensal vezes 12 tem que dar o anual')
  assert.equal(excesso, Math.round(anual * 1.2), 'o limite dos 20% tem que ser 1,2 vezes o teto')
  assert.equal(valorDas(fatos, 'comercio'), 8205)
  assert.equal(valorDas(fatos, 'servico'), 8605)
  assert.equal(valorDas(fatos, 'misto'), 8705)
})

test('os fatos de 2027 batem com a lei: teto com 20%, e DAS com 5% do salario minimo mais a parcela fixa (5.106)', () => {
  const [anual, mensal, excesso] = valoresEmReais(fatos.find(f => f.id === 'mei-teto-2027').fato)
  assert.deepEqual([anual, mensal, excesso], [11000000, 916667, 13200000])
  // INSS 5% de R$ 1.743 = 87,15; ICMS 1, ISS 5, CBS e IBS juntos 1 (LC 214, Anexo XXIII)
  const inss = Math.round(174300 * 0.05)
  assert.equal(valorDas(fatos, 'comercio', 2027), inss + 100 + 100)
  assert.equal(valorDas(fatos, 'servico', 2027), inss + 500 + 100)
  assert.equal(valorDas(fatos, 'misto', 2027), inss + 100 + 500 + 100)
})

test('teto pelo ano: 81 mil ate 2026, 110 mil em 2027, e o de 2028 so vale depois de confirmado (5.106)', () => {
  assert.equal(limiteDoAno(fatos, '2020-01-01', 2025).limite, 8100000)
  assert.equal(limiteDoAno(fatos, '2020-01-01', 2026).limite, 8100000)
  assert.deepEqual(limiteDoAno(fatos, '2020-01-01', 2027), { limite: 11000000, meses: 12 })
  // abriu em julho de 2027: 6 meses de R$ 9.166,67
  assert.deepEqual(limiteDoAno(fatos, '2027-07-10', 2027), { limite: 5500002, meses: 6 })
  assert.deepEqual(limiteDoAno(fatos, '2027-01-04', 2027), { limite: 11000000, meses: 12 })
  // a lei de 2028 depende do orcamento: enquanto o fato diz "a confirmar", a conta segue no teto menor
  assert.deepEqual(limiteDoAno(fatos, '2020-01-01', 2028), { limite: 11000000, meses: 12, aConfirmar: 14000000 })
  const confirmado = fatos.map(f => f.id === 'mei-teto-2028' ? { ...f, fato: f.fato.replace(' (a confirmar)', '') } : f)
  assert.notDeepEqual(confirmado, fatos, 'canario: o fato de 2028 tem a marca')
  assert.deepEqual(limiteDoAno(confirmado, '2020-01-01', 2028), { limite: 14000000, meses: 12 })
  assert.deepEqual(limiteDoAno(confirmado, '2020-01-01', 2029), { limite: 14000000, meses: 12 })
})

test('a guia que vence em janeiro ainda e a do ano velho; a de fevereiro ja e a do novo (5.106)', () => comRaiz(raiz => {
  assert.deepEqual(dasDaGuia(fatos, 'comercio', '2027-01-20'), { valor: 8205, ano: 2026, certo: true })
  assert.deepEqual(dasDaGuia(fatos, 'comercio', '2027-02-22'), { valor: 8915, ano: 2027, certo: true })
  assert.deepEqual(dasDaGuia(fatos, 'comercio', '2028-01-20'), { valor: 8915, ano: 2027, certo: true })
  assert.deepEqual(dasDaGuia(fatos, 'comercio', '2028-02-21'), { valor: 8915, ano: 2027, certo: false })
  rodar(raiz, 'configurar', '--abertura', '2020-01-01', '--tipo', 'comercio')
  assert.match(rodar(raiz, 'proximos', '--hoje', '2026-12-24'), /DAS de R\$ 82,05 vence em 27 dia\(s\), 2027-01-20/)
  assert.match(rodar(raiz, 'proximos', '--hoje', '2027-02-01'), /DAS de R\$ 89,15 vence em 21 dia\(s\), 2027-02-22/)
  const novo = rodar(raiz, 'proximos', '--hoje', '2028-02-01')
  assert.match(novo, /^DAS vence em 20 dia\(s\), 2028-02-21/)
  assert.match(novo, /o valor de 2028 sai na guia do PGMEI \(em 2027 era R\$ 89,15\)/)
}))

test('proximos em 2027 e 2028 mostra o teto do ano, e em 2028 diz que o maior falta confirmar (5.106)', () => comRaiz(raiz => {
  rodar(raiz, 'configurar', '--abertura', '2020-01-01', '--tipo', 'comercio')
  venda(raiz, '90000', '2027-03-10')
  assert.match(rodar(raiz, 'proximos', '--hoje', '2027-06-01'), /teto 2027: R\$ 90\.000,00 de R\$ 110\.000,00, 81%/)
  assert.match(rodar(raiz, 'proximos', '--hoje', '2028-06-01'), /teto 2028: R\$ 0,00 de R\$ 110\.000,00, 0% \(a lei prevê R\$ 140\.000,00 em 2028, a confirmar\)/)
}))

test('quem passou do teto em 2026 tem a regra de transicao; em 2027 volta a regra de sempre (5.106)', () => {
  const frase = (valor, ano) => comRaiz(raiz => {
    rodar(raiz, 'configurar', '--abertura', '2020-01-01', '--tipo', 'comercio')
    venda(raiz, valor, `${ano}-03-10`)
    return rodar(raiz, 'alertas', '--hoje', `${ano}-10-06`)
  })
  const ate20 = frase('90000', 2026)
  assert.match(ate20, /Passou do teto em até 20%.*continua MEI em 2027 automaticamente/)
  assert.doesNotMatch(ate20, /virar microempresa/)
  assert.match(frase('105000', 2026), /MAIS DE 20%.*até R\$ 110\.000,00 no ano, dá pra pedir a volta ao MEI em janeiro de 2027/)
  const alto = frase('120000', 2026)
  assert.match(alto, /MAIS DE 20%.*não dá pra pedir a volta ao MEI em janeiro de 2027/)
  assert.match(frase('120000', 2027), /Passou do teto em até 20%.*virar microempresa em janeiro/)
})

test('DAS: dia 20; sabado e domingo vao pro dia util seguinte; passou do dia, e o do mes que vem', () => {
  assert.deepEqual(proximoDas('2026-10-06'), { data: '2026-10-20', movido: false })
  assert.deepEqual(proximoDas('2026-10-20'), { data: '2026-10-20', movido: false })
  assert.deepEqual(proximoDas('2026-10-21'), { data: '2026-11-20', movido: false })
  assert.deepEqual(proximoDas('2026-06-01'), { data: '2026-06-22', movido: true })
  assert.deepEqual(proximoDas('2026-09-21'), { data: '2026-09-21', movido: true })
  assert.deepEqual(proximoDas('2026-12-22'), { data: '2027-01-20', movido: false })
})

test('declaracao anual: 31 de maio sobre o ano anterior; quem abriu este ano so declara no ano que vem', () => {
  assert.deepEqual(proximaDeclaracao('2026-05-01', '2024-03-10'), { prazo: '2026-05-31', referente: 2025, dias: 30 })
  assert.deepEqual(proximaDeclaracao('2026-06-01', '2024-03-10'), { prazo: '2027-05-31', referente: 2026, dias: 364 })
  assert.equal(proximaDeclaracao('2026-05-01', '2026-02-01'), null)
  assert.equal(proximaDeclaracao('2026-10-06', '2026-02-01').referente, 2026)
})

test('teto proporcional: no ano da abertura conta o mes da abertura inteiro ate dezembro', () => {
  assert.deepEqual(limiteDoAno(fatos, '2026-09-15', 2026), { limite: 2700000, meses: 4 })
  assert.deepEqual(limiteDoAno(fatos, '2026-01-01', 2026), { limite: 8100000, meses: 12 })
  assert.deepEqual(limiteDoAno(fatos, '2020-05-01', 2026), { limite: 8100000, meses: 12 })
  assert.throws(() => limiteDoAno(fatos, '2027-01-01', 2026), /depois de 2026/)
})

test('faixas do teto: 81 mil cravado nao passou; um centavo acima passou; 97.200 e um centavo passou dos 20%', () => {
  const casos = [['56699,99', 'ok'], ['56700', '70'], ['72900', '90'], ['81000', '90'], ['81000,01', 'passou'], ['97200', 'passou'], ['97200,01', 'passou-20']]
  for (const [v, faixa] of casos) {
    comRaiz(r => {
      venda(r, v, '2026-03-10')
      const t = situacaoTeto(fatos, '2020-01-01', carregar(r), 2026)
      assert.equal(t.faixa, faixa, `${v} deu ${t.faixa}`)
    })
  }
})

test('teto conta pelo maior entre vendido e recebido', () => comRaiz(raiz => {
  // vendeu 80 mil em dezembro de 2025 e recebeu em janeiro: em 2026 o recebido manda
  caixa(['pedido', '--cliente', 'Festa', '--item', 'buffet', '--valor', '80000', '--entrega', '2025-12-20', '--data', '2025-12-01', '--raiz', raiz], () => {})
  const id = carregar(raiz).pedidos[0].id
  caixa(['pago', id, '--valor', '80000', '--data', '2026-01-05', '--raiz', raiz], () => {})
  const t26 = situacaoTeto(fatos, '2020-01-01', carregar(raiz), 2026)
  assert.deepEqual([t26.vendido, t26.recebido, t26.faturamento], [0, 8000000, 8000000])
  const t25 = situacaoTeto(fatos, '2020-01-01', carregar(raiz), 2025)
  assert.deepEqual([t25.vendido, t25.recebido, t25.faturamento], [8000000, 0, 8000000])
  assert.equal(t26.faixa, '90')
}))

test('no ano da abertura, venda de antes do CNPJ nao conta pro teto (achado da revisao)', () => comRaiz(raiz => {
  for (const m of ['03', '04', '05', '06', '07', '08', '09']) venda(raiz, '4000', `2026-${m}-10`)
  venda(raiz, '1000', '2026-10-05')
  const t = situacaoTeto(fatos, '2026-10-01', carregar(raiz), 2026)
  assert.deepEqual([t.limite, t.faturamento, t.faixa], [2025000, 100000, 'ok'])
  // canario: o ano todo, sem o recorte, passaria do teto
  assert.equal(situacaoTeto(fatos, '2020-01-01', carregar(raiz), 2026).faturamento, 2900000)
}))

test('fato mei-teto reescrito com o mensal antes do anual para a conta em vez de errar calado', () => {
  const trocado = fatos.map(f => f.id === 'mei-teto' ? { ...f, fato: 'média de R$ 6.750 por mês, R$ 81 mil por ano' } : f)
  assert.throws(() => limiteDoAno(trocado, '2020-01-01', 2026), /anual = mensal x 12/)
  // R$ 9.166,67 x 12 passa 4 centavos do anual por arredondamento; diferenca de verdade segue parando
  const torto = fatos.map(f => f.id === 'mei-teto-2027' ? { ...f, fato: 'Teto de R$ 110 mil no ano, média de R$ 9.167 por mês' } : f)
  assert.throws(() => limiteDoAno(torto, '2020-01-01', 2027), /fato mei-teto-2027/)
})

test('como o aluno roda: de dentro do projeto, sem --raiz, le dados/mei.json e o caixa', () => {
  const proj = mkdtempSync(join(tmpdir(), 'proj-'))
  try {
    for (const s of ['mei', 'caixa']) cpSync(join(AQUI, '..', '..', s), join(proj, '.claude', 'skills', s), { recursive: true })
    const m = '.claude/skills/mei/scripts/mei.mjs'
    const c = spawnSync(process.execPath, [m, 'configurar', '--abertura', '2025-03-02', '--tipo', 'comercio'], { cwd: proj, encoding: 'utf8' })
    assert.equal(c.status, 0, c.stderr)
    assert.ok(existsSync(join(proj, 'dados', 'mei.json')))
    const p = spawnSync(process.execPath, [m, 'proximos', '--hoje', '2026-10-06'], { cwd: proj, encoding: 'utf8' })
    assert.equal(p.status, 0, p.stderr)
    assert.match(p.stdout, /DAS de R\$ 82,05 vence em 14 dia/)
  } finally {
    rmSync(proj, { recursive: true, force: true })
  }
})

test('alertas: calado longe de tudo; fala do DAS a 5 dias, da declaracao a 30 e do teto a partir de 70%', () => comRaiz(raiz => {
  rodar(raiz, 'configurar', '--abertura', '2020-01-01', '--tipo', 'comercio')
  assert.equal(rodar(raiz, 'alertas', '--hoje', '2026-10-06'), '')
  assert.match(rodar(raiz, 'alertas', '--hoje', '2026-10-15'), /^DAS de R\$ 82,05 vence em 5 dia\(s\), 2026-10-20 \(terça\)/)
  assert.match(rodar(raiz, 'alertas', '--hoje', '2026-05-02'), /declaração anual de 2025 até 2026-05-31, faltam 29 dia/)
  venda(raiz, '60000', '2026-03-10')
  assert.match(rodar(raiz, 'alertas', '--hoje', '2026-10-06'), /teto 2026: R\$ 60\.000,00 de R\$ 81\.000,00, 74%\. Vale começar a conversa com o contador/)
}))

test('alertas avisa fato vencido (canario: com fatos de hoje fica calado)', () => comRaiz(raiz => {
  rodar(raiz, 'configurar', '--abertura', '2020-01-01', '--tipo', 'servico')
  assert.equal(rodar(raiz, 'alertas', '--hoje', '2026-10-06'), '')
  assert.match(rodar(raiz, 'alertas', '--hoje', '2027-01-06'), /fatos do MEI com mais de 60 dias/)
}))

test('proximos mostra DAS do tipo, declaracao e teto com as duas contas', () => comRaiz(raiz => {
  rodar(raiz, 'configurar', '--abertura', '2026-09-15', '--tipo', 'misto')
  const s = rodar(raiz, 'proximos', '--hoje', '2026-09-21')
  assert.match(s, /DAS de R\$ 87,05 vence hoje, 2026-09-21 \(segunda\), o dia 20 cai no fim de semana/)
  assert.match(s, /declaração anual de 2026: até 2027-05-31, faltam 252 dia/)
  assert.match(s, /teto 2026: R\$ 0,00 de R\$ 27\.000,00 \(proporcional a 4 meses\), 0%/)
  rodar(raiz, 'configurar', '--abertura', '2026-02-01', '--tipo', 'misto')
  assert.match(rodar(raiz, 'proximos', '--hoje', '2026-03-01'), /declaração anual: a primeira é em maio de 2027/)
}))

test('configurar recusa data e tipo errados; sem configurar, o recado diz o que fazer', () => comRaiz(raiz => {
  assert.throws(() => rodar(raiz, 'configurar', '--abertura', '2026-13-01', '--tipo', 'comercio'), /abertura/)
  assert.throws(() => rodar(raiz, 'configurar', '--abertura', '2026-01-01', '--tipo', 'industria'), /tipo "industria"/)
  const r = spawnSync(process.execPath, [SCRIPT, 'proximos', '--raiz', raiz], { encoding: 'utf8' })
  assert.equal(r.status, 1)
  assert.match(r.stderr, /falta configurar/)
}))

test('venda de fora do /caixa entra no teto, no proximos e no alertas (5.7, H.5)', () => comRaiz(raiz => {
  rodar(raiz, 'configurar', '--abertura', '2020-01-01', '--tipo', 'comercio')
  assert.match(rodar(raiz, 'proximos', '--hoje', '2026-10-06'), /teto 2026: R\$ 0,00 de R\$ 81\.000,00, 0%/, 'canario: sem o externo o teto fica em zero')
  rodar(raiz, 'externo', '--ano', '2026', '--valor', '70000', '--origem', 'Mercado Livre', '--hoje', '2026-10-01')
  const p = rodar(raiz, 'proximos', '--hoje', '2026-10-06')
  assert.match(p, /teto 2026: R\$ 70\.000,00 de R\$ 81\.000,00, 86%/)
  assert.match(p, /mais R\$ 70\.000,00 de fora \(Mercado Livre, anotado em 2026-10-01\)/)
  assert.match(rodar(raiz, 'alertas', '--hoje', '2026-10-06'), /teto 2026: R\$ 70\.000,00 de R\$ 81\.000,00, 86%\. Vale começar a conversa com o contador/)
  // o mesmo comando de novo troca o total daquela origem, nao soma
  rodar(raiz, 'externo', '--ano', '2026', '--valor', '75000', '--origem', 'Mercado Livre', '--hoje', '2026-10-05')
  assert.match(rodar(raiz, 'proximos', '--hoje', '2026-10-06'), /teto 2026: R\$ 75\.000,00 de R\$ 81\.000,00, 92%/)
  // venda de outro ano nao conta neste
  assert.equal(situacaoTeto(fatos, '2020-01-01', carregar(raiz), 2025).faturamento, 0)
}))

test('configurar depois de externo e declarei preserva os dois campos (5.7, H.5 e H.6)', () => comRaiz(raiz => {
  rodar(raiz, 'configurar', '--abertura', '2020-01-01', '--tipo', 'comercio')
  rodar(raiz, 'externo', '--ano', '2026', '--valor', '1000', '--origem', 'Shopee', '--hoje', '2026-10-01')
  rodar(raiz, 'declarei', '2025', '--hoje', '2026-05-10')
  rodar(raiz, 'configurar', '--abertura', '2021-02-01', '--tipo', 'servico')
  const j = JSON.parse(readFileSync(join(raiz, 'dados', 'mei.json'), 'utf8'))
  assert.equal(j.abertura, '2021-02-01')
  assert.deepEqual(j.externo, { 2026: { Shopee: { valor: 100000, em: '2026-10-01' } } })
  assert.deepEqual(j.declaradas, { 2025: '2026-05-10' })
  assert.throws(() => rodar(raiz, 'externo', '--ano', '26', '--valor', '10', '--origem', 'X'), /ano "26"/)
  assert.throws(() => rodar(raiz, 'externo', '--ano', '2026', '--valor', '10'), /--origem/)
}))

test('teto zerado no ano: a linha do DAS do alertas lembra de anotar venda de fora (5.7, H.5)', () => comRaiz(raiz => {
  rodar(raiz, 'configurar', '--abertura', '2020-01-01', '--tipo', 'comercio')
  assert.equal(rodar(raiz, 'alertas', '--hoje', '2026-10-06'), '', 'canario: longe do DAS o alertas fica calado')
  assert.match(rodar(raiz, 'alertas', '--hoje', '2026-10-17'), /vence em 3 dia\(s\).*\(teto do MEI: nada anotado em 2026; venda fora do \/caixa se anota com \/mei\)/)
  rodar(raiz, 'externo', '--ano', '2026', '--valor', '500', '--origem', 'Mercado Livre', '--hoje', '2026-10-01')
  assert.doesNotMatch(rodar(raiz, 'alertas', '--hoje', '2026-10-17'), /nada anotado/)
}))

test('declarei <ano> para o aviso da declaracao e o proximos diz que foi entregue (5.7, H.6)', () => comRaiz(raiz => {
  rodar(raiz, 'configurar', '--abertura', '2020-01-01', '--tipo', 'comercio')
  assert.match(rodar(raiz, 'alertas', '--hoje', '2026-05-10'), /declaração anual de 2025/, 'canario: sem o declarei, avisa')
  rodar(raiz, 'declarei', '2025', '--hoje', '2026-05-08')
  assert.doesNotMatch(rodar(raiz, 'alertas', '--hoje', '2026-05-10'), /declaração anual/)
  assert.match(rodar(raiz, 'proximos', '--hoje', '2026-05-10'), /declaração anual de 2025: entregue \(anotado em 2026-05-08\)/)
  // a do ano seguinte volta a contar
  assert.match(rodar(raiz, 'proximos', '--hoje', '2026-06-01'), /declaração anual de 2026: até 2027-05-31/)
}))

test('fatos.md com linha quebrada para tudo, em vez de usar numero errado', () => comRaiz(raiz => {
  const ruim = join(raiz, 'fatos.md')
  writeFileSync(ruim, readFileSync(FATOS, 'utf8').replace('| 2026-10-06 |', '| ontem |'))
  assert.throws(() => rodar(raiz, 'vencidos', '--fatos', ruim), /linha com problema/)
}))
