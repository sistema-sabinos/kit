// Conferencia contra a fonte (rodada 5.101, D8): todo preco, porcentagem, prazo, data e quantidade do
// texto pronto tem de estar na fonte. Dado montado por codigo; teste negativo confere antes que a
// saida nao veio vazia; pasta temporaria apagada no finally. Cada teste tem nome "CF<n>:", que e o
// espera dos mutantes da rodada (docs/plans/2026-12-15-rodada-5.101-mutantes/).
// Rodar: node --test --test-reporter=tap .claude/skills/humanizar/scripts/conferir-fonte.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { conferir, mostrar, principal } from './conferir-fonte.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
const LIB = join(AQUI, '..', '..', 'ler-avaliacoes', 'scripts', 'lib')
const LF = String.fromCharCode(10)
const CR = String.fromCharCode(13)
const NBSP = String.fromCharCode(0xa0)
const CEDILHA = String.fromCharCode(0xe7)
// dia fixo: a data de hoje passa sem fonte, entao o teste nao depende do relogio
const HOJE = new Date(2026, 11, 15)

const fora = (texto, fonte) => conferir(texto, fonte, { hoje: HOJE }).fora.map(i => `${i.tipo} ${i.texto}`)

function comPasta(fn) {
  const raiz = mkdtempSync(join(tmpdir(), 'conferir-fonte-'))
  try {
    return fn(raiz)
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
}

function rodar(argv, cwd) {
  const saida = []
  const avisos = []
  const codigo = principal(argv, s => saida.push(s), s => avisos.push(s), cwd, HOJE)
  return { codigo, saida: saida.join(LF), avisos: avisos.join(LF) }
}

// projeto de mentira com a humanizar e a biblioteca de texto, do jeito que a skill chama
function projeto(raiz, comLib = true) {
  const scripts = join(raiz, '.claude', 'skills', 'humanizar', 'scripts')
  mkdirSync(scripts, { recursive: true })
  for (const f of ['varrer.mjs', 'conferir-fonte.mjs', 'lib/pendencia.mjs']) cpSync(join(AQUI, f), join(scripts, f))
  if (comLib) cpSync(LIB, join(raiz, '.claude', 'skills', 'ler-avaliacoes', 'scripts', 'lib'), { recursive: true })
}

const CLI = '.claude/skills/humanizar/scripts/conferir-fonte.mjs'

test('CF1: numero fora da fonte reprova, item por item, com a linha', () => {
  const fonte = 'Cliente quer site com 5 paginas. Fechamos em R$ 1.500,00, entrega em 20 dias.'
  const texto = ['Investimento: R$ 2.000,00.', 'Site com 5 paginas, entregue em 20 dias.', 'Bonus: 3 revisoes.'].join(LF)
  const r = conferir(texto, fonte, { hoje: HOJE })
  assert.ok(r.itens.length > 0, 'canario: a conferencia viu os numeros do texto')
  assert.ok(r.fora.length > 0)
  assert.deepEqual(r.fora.map(i => [i.linha, i.tipo, i.texto]), [[1, 'preco', 'R$ 2.000,00'], [3, 'quantidade', '3 revisoes']])
  const s = mostrar(r)
  assert.match(s, /2 numeros do texto nao estao na fonte/)
  assert.ok(s.includes('linha 1, preco: R$ 2.000,00'), s)
  assert.ok(s.includes('linha 3, quantidade: 3 revisoes'), s)
})

test('CF2: o mesmo numero em outro formato passa (R$ 1.500,00, R$1500, 1.500 reais, quinze dias)', () => {
  const fonte = 'O cliente topou mil e quinhentos reais pelo site, entrega em quinze dias, desconto de dez por cento, em tres vezes.'
  const texto = 'Investimento: R$ 1.500,00 (ou R$1500 a vista, 1.500 reais, R$' + NBSP + '1.500).' + LF + 'Prazo: 15 dias. Desconto: 10%. Pagamento em 3x.'
  const r = conferir(texto, fonte, { hoje: HOJE })
  assert.ok(r.itens.filter(i => i.tipo === 'preco').length === 4, 'canario: os quatro precos viraram fato')
  assert.ok(r.itens.some(i => i.tipo === 'prazo'), 'canario: o prazo virou fato')
  assert.deepEqual(r.fora, [])
  assert.match(mostrar(r), /numeros do texto estao na fonte/)
  // e o contrario: o numero por extenso no texto e o algarismo na fonte
  assert.deepEqual(fora('Entrega em quinze dias, por mil e quinhentos reais.', 'Prazo 15 dias. Valor R$ 1.500.'), [])
})

test('CF3: porcentagem fora da fonte reprova, e numero com palavra na fonte nao cobre porcentagem', () => {
  const r = fora('Pacote de R$ 900 com 15% de desconto, entrega em 10 dias.', 'Pacote de R$ 900, entrega em 10 dias.')
  assert.ok(r.length > 0)
  assert.deepEqual(r, ['porcentagem 15% de desconto'])
  assert.deepEqual(fora('Desconto de 10%.', 'Ensaio com 10 fotos.'), ['porcentagem 10%'])
  assert.deepEqual(fora('Juros de 2 por cento ao mes.', 'Parcelado no cartao.'), ['porcentagem 2 por cento ao mes'])
})

test('CF4: prazo fora da fonte reprova (dias uteis, meses, horas)', () => {
  const fonte = 'Entrega em 15 dias, pagamento 50% na entrada.'
  const r = fora('Entrega em 15 dias uteis, pagamento 50% na entrada. Suporte por 3 meses. Resposta em 2 horas.', fonte)
  assert.ok(r.length > 0)
  assert.deepEqual(r, ['prazo 15 dias uteis', 'prazo 3 meses', 'prazo 2 horas'])
  assert.deepEqual(fora('Entrega amanha.', fonte), ['prazo amanha'])
})

test('CF5: texto sem numero passa, e ordinal fica fora', () => {
  for (const fonte of ['Briefing: loja de roupa quer site.', '']) {
    const r = conferir('Proposta feita com carinho pra sua loja. Na primeira etapa a gente conversa.', fonte, { hoje: HOJE })
    assert.equal(r.itens.length, 0)
    assert.equal(r.fora.length, 0)
    assert.match(mostrar(r), /nada pra conferir/)
  }
})

test('CF6: fonte vazia reprova qualquer numero', () => {
  const texto = 'Site por R$ 1.500 em 15 dias, com 5 paginas.'
  for (const vazia of ['', '   ' + CR + LF + CR + LF, ['', '']]) {
    const r = conferir(texto, vazia, { hoje: HOJE })
    assert.ok(r.fora.length > 0)
    assert.deepEqual(r.fora.map(i => i.tipo), ['preco', 'prazo', 'quantidade'])
    assert.equal(r.fonteVazia, true)
    assert.match(mostrar(r), /a fonte esta vazia/)
  }
})

test('CF7: data fora da fonte reprova; a mesma data em outro formato e a de hoje passam', () => {
  const fonte = 'Entrega combinada pra 20/01/2027, ajuste em 10/03.'
  const texto = ['Proposta de 15/12/2026.', 'Entrega em 20 de janeiro de 2027.', 'Ajuste em 10 de mar' + CEDILHA + 'o.', 'Inicio em 05/01/2027.', 'Todos os direitos reservados, 2026.'].join(LF)
  const r = conferir(texto, fonte, { hoje: HOJE })
  assert.ok(r.itens.filter(i => i.tipo === 'data').length === 4, 'canario: as quatro datas viraram fato')
  assert.deepEqual(r.fora.map(i => [i.linha, i.tipo, i.texto]), [[4, 'data', '05/01/2027']])
  // num outro dia, a data da proposta deixa de ser a de hoje e reprova
  assert.deepEqual(conferir('Proposta de 15/12/2026.', fonte, { hoje: new Date(2026, 11, 16) }).fora.map(i => i.tipo), ['data'])
  // o mes da data da fonte vale sozinho
  assert.deepEqual(fora('Entrega em janeiro.', fonte), [])
  assert.deepEqual(fora('Entrega em fevereiro.', fonte), ['prazo fevereiro'])
})

test('CF8: proposta em HTML confere so o texto que aparece na tela, com a linha do arquivo', () => {
  const html = [
    '<!DOCTYPE html>',
    '<html><head><style>body { max-width: 720px; line-height: 1.6 }</style>',
    '<meta name="viewport" content="width=device-width, initial-scale=1"></head>',
    '<body><h2>1. Investimento</h2>',
    '<p class="valor">R$&nbsp;<strong>1.500</strong></p>',
    '<!-- rascunho: R$ 9.999 -->',
    '<p>Prazo de 20 dias.</p>',
    '<svg width="24" height="24"><path d="M10 20"/></svg>',
    '<p>Bonus de 3 revisoes</p>',
    '</body></html>',
  ].join(LF)
  const fonte = 'Site por 1500 reais, entrega em 20 dias.'
  const r = conferir(html, fonte, { hoje: HOJE })
  assert.ok(r.itens.some(i => i.tipo === 'preco'), 'canario: o preco com &nbsp; e negrito virou fato')
  assert.ok(r.fora.length > 0)
  assert.deepEqual(r.fora.map(i => [i.linha, i.tipo, i.texto]), [[9, 'quantidade', '3 revisoes']])
})

test('CF9: tabela com numero solto cobre o preco do texto, e numero de lista nao conta', () => {
  const tabela = ['Servico;Preco', 'Logo;800', 'Site;1500,00'].join(LF)
  const texto = ['1. Logo: R$ 800', '2. Site: R$ 1.500', '3. Manutencao: R$ 200', '## 4) Prazo combinado'].join(LF)
  const r = fora(texto, tabela)
  assert.ok(r.length > 0)
  assert.deepEqual(r, ['preco R$ 200'])
})

test('CF10: linha de comando de dentro de um projeto: 0, 1 com a lista e 2 no erro de uso', () => comPasta(r => {
  projeto(r)
  mkdirSync(join(r, 'dados', 'humanizar'), { recursive: true })
  mkdirSync(join(r, '_contexto'), { recursive: true })
  writeFileSync(join(r, 'dados', 'humanizar', 'fonte.txt'), 'Cliente fecha o site por R$ 1.500, metade na entrada, entrega em 20 dias.')
  writeFileSync(join(r, '_contexto', 'empresa.md'), '# Empresa' + CR + LF + 'Contato: (11) 98765-4321' + CR + LF)
  const pagina = ['<!DOCTYPE html>', '<html><body>', '<p>Investimento: R$ 1.500,00</p>', '<p>Entrega em 20 dias.</p>', '<p>Contato: (11) 98765-4321</p>']
  writeFileSync(join(r, 'proposta.html'), [...pagina, '<p>Bonus: 3 revisoes</p>', '</body></html>'].join(LF))
  writeFileSync(join(r, 'certa.html'), [...pagina, '</body></html>'].join(LF))
  const opcoes = { cwd: r, encoding: 'utf8' }
  const fontes = ['--fonte', 'dados/humanizar/fonte.txt', '--fonte', '_contexto/empresa.md']
  const ruim = spawnSync(process.execPath, [CLI, '--texto', 'proposta.html', ...fontes], opcoes)
  assert.equal(ruim.stderr, '')
  assert.ok(ruim.stdout.length > 0)
  assert.equal(ruim.status, 1)
  assert.match(ruim.stdout, /linha 6, quantidade: 3 revisoes/)
  const boa = spawnSync(process.execPath, [CLI, '--texto', 'certa.html', ...fontes], opcoes)
  assert.ok(boa.stdout.length > 0)
  assert.equal(boa.status, 0, boa.stdout + boa.stderr)
  assert.match(boa.stdout, /estao na fonte/)
  // sem a empresa.md, o telefone do prestador fica sem fonte
  const semEmpresa = spawnSync(process.execPath, [CLI, '--texto', 'certa.html', '--fonte', 'dados/humanizar/fonte.txt'], opcoes)
  assert.equal(semEmpresa.status, 1)
  assert.match(semEmpresa.stdout, /98765/)
  // erro de uso e arquivo que nao existe saem 2, com o motivo
  assert.equal(rodar([], r).codigo, 2)
  assert.equal(rodar(['--texto', 'certa.html'], r).codigo, 2)
  assert.equal(rodar(['--texto', 'certa.html', '--fonte'], r).codigo, 2)
  assert.equal(rodar(['--texto', 'certa.html', '--texto', 'proposta.html', '--fonte', 'dados/humanizar/fonte.txt'], r).codigo, 2)
  assert.equal(rodar(['certa.html', '--fonte', 'dados/humanizar/fonte.txt'], r).codigo, 2)
  const sumido = rodar(['--texto', 'certa.html', '--fonte', 'nao-existe.txt'], r)
  assert.equal(sumido.codigo, 2)
  assert.match(sumido.avisos, /nao-existe\.txt/)
}))

test('CF11: sem o texto.mjs a linha de comando sai 2 com mensagem clara', () => comPasta(r => {
  projeto(r, false)
  writeFileSync(join(r, 'texto.txt'), 'Site por R$ 1.500.')
  writeFileSync(join(r, 'fonte.txt'), 'Site por R$ 1.500.')
  const p = spawnSync(process.execPath, [CLI, '--texto', 'texto.txt', '--fonte', 'fonte.txt'], { cwd: r, encoding: 'utf8' })
  assert.ok(p.stderr.length > 0)
  assert.equal(p.status, 2)
  assert.match(p.stderr, /texto\.mjs/)
  assert.match(p.stderr, /ler-avaliacoes/)
}))

// ---------- achados da revisao interna do bloco (5.101) ----------

test('CF12: hora, legenda, telefone, CEP e numero de rua da fonte nunca liberam preco, porcentagem, prazo ou parcela', () => {
  const whats = ['15/12/2026 14:32 - Joana: oi, quero um site pra loja', '[15/12/2026, 14:35:10] Joana: quanto fica?', '15/12/2026 14:40 - Eu: fica R$ 1.500'].join(LF)
  const r1 = fora('Desconto de 14%. Entrega em 35 dias. Taxa de R$ 40. Em 32x.', whats)
  assert.ok(r1.length > 0)
  assert.deepEqual(r1, ['porcentagem 14%', 'prazo 35 dias', 'preco R$ 40', 'parcela 32x'])
  const transcricao = ['[0:12] Eu: fica 1500 reais', '[1:45] Eu: uns 20 dias'].join(LF)
  assert.deepEqual(fora('Desconto de 12%. Entrega em 45 dias. Em 12x.', transcricao), ['porcentagem 12%', 'prazo 45 dias', 'parcela 12x'])
  assert.deepEqual(fora('Site por R$ 1.500, entrega em 20 dias.', transcricao), [], 'canario: o que a transcricao diz passa')
  const legendas = Array.from({ length: 30 }, (_, i) => `${i + 1}${LF}00:00:${String(i).padStart(2, '0')},000 --> 00:00:${String(i + 1).padStart(2, '0')},000${LF}Cliente: quero o site pra minha loja${LF}`).join(LF)
  assert.deepEqual(fora('Desconto de 10%. Entrega em 20 dias. Taxa de R$ 25. Ate 12x.', legendas), ['porcentagem 10%', 'prazo 20 dias', 'preco R$ 25', 'parcela 12x'])
  const empresa = ['# Empresa', 'Contato: (11) 98765-4321', 'Endereco: Rua das Flores, 150, CEP 01310-100.'].join(LF)
  assert.deepEqual(fora('Desconto de 11%. Instalacao R$ 150. Garantia de 100 dias. Em ate 11x.', empresa), ['porcentagem 11%', 'preco R$ 150', 'prazo 100 dias', 'parcela 11x'])
  // o contato do texto se confere com o contato da fonte, e so com ele
  assert.deepEqual(fora('Fale com a gente: (11) 98765-4321, Rua das Flores, 150, CEP 01310100.', empresa), [])
  assert.deepEqual(fora('Fale com a gente: (11) 91234-0000.', empresa), ['telefone (11) 91234-0000'])
})

test('CF13: quantidade pede o mesmo numero com o mesmo substantivo na fonte', () => {
  const r = fora('Pacote com 50 fotos editadas e 30 artes. Site com 20 paginas.', 'Pagamento 50% na entrada, entrega em 30 dias. Reuniao marcada pra 20/01/2027.')
  assert.ok(r.length > 0)
  assert.deepEqual(r, ['quantidade 50 fotos', 'quantidade 30 artes', 'quantidade 20 paginas'])
  assert.deepEqual(fora('Pacote com 50 fotos e ate 3 revisoes.', 'Ensaio de cinquenta fotos, com 3 revisoes.'), [])
  assert.deepEqual(fora('Garantia de 2 anos.', 'Pagamento em 2 ou 3 vezes, site por R$ 1.500.'), ['prazo 2 anos'])
})

test('CF14: preco falado sem reais na transcricao libera o preco certo, sem liberar contagem', () => {
  assert.deepEqual(fora('Investimento: R$ 1.500.', 'Cliente: entao fechou, mil e quinhentos pelo site.'), [])
  assert.deepEqual(fora('Investimento: R$ 1.500.', 'Ele disse que paga 1500 o site.'), [])
  assert.deepEqual(fora('Pagamento em 3x de R$ 500.', 'Ela paga em tres parcelas de 500.'), [])
  // sem palavra de preco, com substantivo colado ou abaixo de 10, o numero falado nao vira preco
  const r = fora('Taxa de R$ 50. Taxa de R$ 15. Taxa de R$ 5.', 'O pacote fica por 50 fotos. Reuniao com 15 pessoas. Ela paga 5 o cafe.')
  assert.ok(r.length > 0)
  assert.deepEqual(r, ['preco R$ 50', 'preco R$ 15', 'preco R$ 5'])
})

test('CF15: numeracao, data em outro formato, 24/7, fracao e CSV com virgula passam', () => {
  const fonte = 'Site sai R$ 1.500; site e logo, R$ 2.300. Entrega combinada pra 20/01/2027. Suporte 24 horas, metade na entrada.'
  const texto = ['Etapa 1: briefing. Etapa 2: layout.', 'Opcao 1: site por R$ 1.500.', 'Op' + CEDILHA + String.fromCharCode(0xe3) + 'o 2: site e logo por R$ 2.300.',
    'Entrega em janeiro de 2027.', 'Proposta gerada em 2026-12-15, Sao Paulo, dezembro de 2026.', 'Suporte 24/7 e metade (1/2) na entrada.'].join(LF)
  const r = conferir(texto, fonte, { hoje: HOJE })
  assert.ok(r.itens.some(i => i.tipo === 'data') && r.itens.some(i => i.texto === '24/7'), 'canario: data e 24/7 viraram fato')
  assert.deepEqual(r.fora, [])
  const html = ['<!DOCTYPE html>', '<html><body>', '<h2><span class="num">01</span> Escopo</h2>', '<h2><span class="num">02</span> Investimento</h2>', '<p>R$ 1.500</p>', '</body></html>'].join(LF)
  assert.deepEqual(fora(html, 'Site por R$ 1.500.'), [])
  assert.deepEqual(fora('## 01 Escopo' + LF + 'Logo por R$ 800, entrega em 15 dias.', ['Servico,Preco,Prazo', 'Logo,800,15', 'Site,1500,20'].join(LF)), [])
  // a numeracao so sai depois do nome da parte: "2 opcoes" continua quantidade
  assert.deepEqual(fora('Tem 2 opcoes de layout.', 'Site sai R$ 1.500.'), ['quantidade 2 opcoes'])
  // a data de hoje em ISO passa so no dia de hoje
  assert.deepEqual(conferir('Gerada em 2026-12-15.', '', { hoje: new Date(2026, 11, 16) }).fora.map(i => i.tipo), ['data'])
})

test('CF16: PDF, Word e planilha como fonte saem 2 pedindo texto, e Latin-1 se le certo', () => comPasta(r => {
  writeFileSync(join(r, 't.txt'), 'Site por R$ 3.700, entrega em 9 dias, desconto de 7%, em 4x.')
  writeFileSync(join(r, 'tabela.pdf'), Buffer.concat([Buffer.from('%PDF-1.4' + LF, 'ascii'), Buffer.from('3700 9 7 4 0 1 2 3', 'ascii')]))
  writeFileSync(join(r, 'semextensao'), Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('3700 9 7 4', 'ascii')]))
  writeFileSync(join(r, 'transcricao.docx'), 'Site por R$ 3.700, entrega em 9 dias, desconto de 7%, em 4x.')
  for (const f of ['tabela.pdf', 'semextensao', 'transcricao.docx']) {
    const p = rodar(['--texto', 't.txt', '--fonte', f], r)
    assert.equal(p.codigo, 2, f)
    assert.equal(p.saida, '', f + ': nada de conferencia com fonte que nao foi lida')
    assert.match(p.avisos, /Converta pra texto antes/)
    assert.ok(p.avisos.includes(f), p.avisos)
  }
  writeFileSync(join(r, 'latin1.txt'), Buffer.concat([Buffer.from('Entrega em 10 de mar', 'ascii'), Buffer.from([0xe7]), Buffer.from('o.', 'ascii')]))
  writeFileSync(join(r, 't2.txt'), 'Entrega em 10/03.')
  const lat = rodar(['--texto', 't2.txt', '--fonte', 'latin1.txt'], r)
  assert.ok(lat.saida.length > 0)
  assert.equal(lat.codigo, 0, lat.saida + lat.avisos)
}))

test('CF17: o aviso de fonte vazia olha cada fonte e diz qual', () => comPasta(r => {
  writeFileSync(join(r, 'fonte.txt'), '')
  writeFileSync(join(r, 'empresa.md'), '# Empresa' + LF + 'Atendimento: (11) 98765-4321' + LF)
  writeFileSync(join(r, 't.txt'), 'Desconto de 11% e entrega em 11 dias.')
  const p = rodar(['--texto', 't.txt', '--fonte', 'fonte.txt', '--fonte', 'empresa.md'], r)
  assert.ok(p.saida.length > 0)
  assert.equal(p.codigo, 1)
  assert.match(p.saida, /a fonte fonte\.txt esta vazia/)
  assert.ok(!p.saida.includes('empresa.md esta vazia'))
  assert.deepEqual(conferir('Site por R$ 1.500.', ['Site por R$ 1.500.', ''], { hoje: HOJE }).vazias, [1])
}))

test('CF18: barra no preco, ano da data, script, svg e lista no meio da linha do HTML', () => {
  // numero solto da tabela nunca libera preco com barra ou "por"
  const tabela = ['Servico;Preco', 'Site;500'].join(LF)
  assert.deepEqual(fora('Site: R$ 500.', tabela), [], 'canario: a celula libera o preco sem barra')
  assert.deepEqual(fora('Manutencao: R$ 500/mes.', tabela), ['preco R$ 500/mes'])
  assert.deepEqual(fora('Entrega em 20/01/2028.', 'Entrega combinada pra 20/01/2027.'), ['data 20/01/2028'])
  const html = [
    '<!DOCTYPE html>',
    '<html><body><script>const preco = "R$ 9.999"; const dias = "45 dias"</script>',
    '<svg viewBox="0 0 10 10"><text x="1" y="2">R$ 7.777 em 12x</text></svg>',
    '<section><p>Escopo fechado.</p><h2>2. Prazo</h2></section>',
    '<p>Site por R$ 1.500.</p>',
    '</body></html>',
  ].join(LF)
  const r = conferir(html, 'Site por R$ 1.500.', { hoje: HOJE })
  assert.ok(r.itens.some(i => i.tipo === 'preco'), 'canario: o preco visivel virou fato')
  assert.deepEqual(r.fora, [])
})

test('CF19: o voz-do-cliente.md nao entra como fonte de numero', () => comPasta(r => {
  mkdirSync(join(r, 'marca'))
  writeFileSync(join(r, 'marca', 'voz-do-cliente.md'), '"Chegou em 2 dias, amei" (avaliacao de concorrente)')
  writeFileSync(join(r, 't.txt'), 'Entrega em 2 dias.')
  const p = rodar(['--texto', 't.txt', '--fonte', 'marca/voz-do-cliente.md'], r)
  assert.equal(p.codigo, 2)
  assert.equal(p.saida, '')
  assert.match(p.avisos, /voz-do-cliente\.md empresta palavra do cliente, nunca numero/)
}))

test('CF20: cada caminho novo no seu lugar: hora, legenda, rua, substantivo, frase de preco, tabela sem cabecalho e linha da fonte', () => {
  // hora sai da fonte e do texto e se confere como hora: "fica 14:30" nao vira preco
  assert.deepEqual(fora('Taxa de R$ 14.', 'Eu: a reuniao fica 14:30.'), ['preco R$ 14'])
  assert.deepEqual(fora('Atendimento das 9:00 as 18:00, reuniao as 14:30.', 'Atendo das 9h as 18h.'), ['hora 14:30'])
  // numeracao de legenda e numero de rua nao viram quantidade
  const legendas = Array.from({ length: 10 }, (_, i) => `${i + 1}${LF}00:00:${String(i).padStart(2, '0')},000 --> 00:00:${String(i + 1).padStart(2, '0')},000${LF}Cliente: quero o site${LF}`).join(LF)
  assert.deepEqual(fora('Bonus: 7.', legendas), ['quantidade 7'])
  assert.deepEqual(fora('Bonus: 150.', 'Endereco: Rua das Flores, 150.'), ['quantidade 150'])
  // o mesmo numero com outro substantivo nao cobre a quantidade
  assert.deepEqual(fora('Site com 5 paginas.', 'Reuniao com 5 pessoas.'), ['quantidade 5 paginas'])
  // numero falado sem palavra de preco por perto nao vira preco
  assert.deepEqual(fora('Taxa de R$ 15.', 'Reuniao marcada na sala 15.'), ['preco R$ 15'])
  // linha de tabela sem cabecalho com dois numeros e ambigua: nenhum vira preco; com um so, vira
  assert.deepEqual(fora('Logo por R$ 800.', 'Logo;800;15'), ['preco R$ 800'])
  assert.deepEqual(fora('Logo por R$ 800.', 'Logo;800'), [])
  // a linha de baixo da fonte nao empresta o substantivo pro numero de cima
  assert.deepEqual(fora('Pacote com 50 fotos.', 'Pacote: 50' + LF + 'Fotos extras: 20'), ['quantidade 50 fotos'])
})

// ---------- achados da Codex comum, segunda volta (5.101) ----------

test('CF21: numero dentro de destaque no HTML conta; so marcador de lista sai', () => {
  const pagina = corpo => '<!doctype html><body>' + corpo + '</body>'
  assert.deepEqual(fora(pagina('<p>50 fotos</p>'), ''), ['quantidade 50 fotos'], 'canario: sem destaque reprova')
  for (const tag of ['strong', 'b', 'em', 'mark', 'span']) {
    assert.deepEqual(fora(pagina(`<p><${tag}>50</${tag}> fotos</p>`), ''), ['quantidade 50 fotos'], tag)
  }
  assert.deepEqual(fora(pagina('<h2><strong>3</strong> revisoes</h2>'), ''), ['quantidade 3 revisoes'])
  // o marcador continua saindo
  assert.deepEqual(fora(pagina('<h2>1. Escopo</h2><li><span>2)</span> Prazo</li><h2><span class="num">03</span> Investimento</h2>'), ''), [])
})

test('CF22: celula de tabela libera o preco so na moeda do cabecalho', () => {
  const emReal = ['Servico;Preco (R$)', 'Site;1500'].join(LF)
  assert.deepEqual(fora('Investimento: R$ 1500.', emReal), [], 'canario: real contra real passa')
  const r = fora('Investimento: US$ 1500.', emReal)
  assert.ok(r.length > 0)
  assert.deepEqual(r, ['preco US$ 1500'])
  assert.deepEqual(fora('Investimento: US$ 1500.', ['Servico;Preco (US$)', 'Site;1500'].join(LF)), [])
  assert.deepEqual(fora('Investimento: R$ 1500.', ['Servico;Preco (US$)', 'Site;1500'].join(LF)), ['preco R$ 1500'])
  // sem moeda no cabecalho, e linha sem cabecalho, valem em real
  assert.deepEqual(fora('Investimento: US$ 1500.', ['Servico;Preco', 'Site;1500'].join(LF)), ['preco US$ 1500'])
  assert.deepEqual(fora('Investimento: US$ 800.', 'Logo;800'), ['preco US$ 800'])
})

test('CF23: o substantivo se compara inteiro, no singular', () => {
  const r = fora('Pacote com 50 produtos.', 'Inclui 50 producoes.')
  assert.ok(r.length > 0)
  assert.deepEqual(r, ['quantidade 50 produtos'])
  assert.deepEqual(fora('Pacote com 50 produtos e 1 produto.', 'Inclui 1 produto e 50 produtos.'), [])
  assert.deepEqual(fora('Ate 3 revisoes, 2 meses de suporte e 10 itens.', 'Tem 3 revisoes, 2 meses de suporte e 10 itens.'), [])
  assert.deepEqual(fora('Com 2 papeis e 4 flores.', 'Vem 2 papel e 4 flor.'), [])
  assert.deepEqual(fora('Com 5 artigos.', 'Com 5 artes.'), ['quantidade 5 artigos'])
})

test('CF24: o ano de hoje passa so como data ou rodape, nunca como quantidade', () => {
  const r = fora('Site com 2026 paginas.', '')
  assert.ok(r.length > 0)
  assert.deepEqual(r, ['quantidade 2026 paginas'])
  assert.deepEqual(fora('Todos os direitos reservados, 2026.' + LF + 'Copyright 2026 Loja Tal.' + LF + '(c) 2026 Loja Tal.', ''), [])
  assert.deepEqual(fora('Copyright 2025 Loja Tal.', ''), ['data Copyright 2025'])
})

test('CF25: ano escrito no texto pede o ano da fonte; data sem ano na fonte vale pela proxima vez que chega', () => {
  const r = fora('Entrega em 20/01/2099.', 'Entrega em 20/01.')
  assert.ok(r.length > 0)
  assert.deepEqual(r, ['data 20/01/2099'])
  // hoje e 15/12/2026: o proximo 20/01 e de 2027, e o 20/12 ainda e de 2026
  assert.deepEqual(fora('Entrega em 20/01/2027 e ajuste em 20/12/2026.', 'Entrega em 20/01, ajuste em 20/12.'), [])
  assert.deepEqual(fora('Entrega em 20/01/2026.', 'Entrega em 20/01.'), ['data 20/01/2026'])
  assert.deepEqual(fora('Ajuste em 20/12/2027.', 'Ajuste em 20/12.'), ['data 20/12/2027'])
  // o texto sem ano vale pelo que diz
  assert.deepEqual(fora('Entrega em 20/01.', 'Entrega em 20/01/2027.'), [])
})

test('CF26: hora com segundo ou fracao pede o mesmo segundo e a mesma fracao', () => {
  const r = fora('Duracao: 14:32:59.', 'Duracao: 14:32:10.')
  assert.ok(r.length > 0)
  assert.deepEqual(r, ['hora 14:32:59'])
  assert.deepEqual(fora('Duracao: 14:32:10.', 'Duracao: 14:32:10.'), [], 'canario: o mesmo segundo passa')
  assert.deepEqual(fora('Duracao: 14:32.', 'Duracao: 14:32:10.'), [])
  assert.deepEqual(fora('Marca: 00:01:02,500.', 'Marca: 00:01:02,000.'), ['hora 00:01:02,500'])
  assert.deepEqual(fora('Marca: 00:01:02.', 'Marca: 00:01:02,000.'), [])
})

test('CF27: tabela com tabulacao (colada da planilha) e lida antes da normalizacao', () => {
  const TAB = String.fromCharCode(9)
  const tabela = ['Servico' + TAB + 'Preco' + TAB + 'Prazo', 'Site' + TAB + '1500' + TAB + '20'].join(LF)
  assert.ok(tabela.includes(TAB), 'canario: o dado tem tabulacao de verdade')
  assert.deepEqual(fora('Site por R$ 1500, entrega em 20 dias.', tabela), [])
  const r = fora('Site por R$ 1600, entrega em 25 dias.', tabela)
  assert.ok(r.length > 0)
  assert.deepEqual(r, ['preco R$ 1600', 'prazo 25 dias'])
  // recuo com tabulacao no comeco da linha continua recuo
  assert.deepEqual(fora('Site por R$ 1500.', TAB + 'Ele disse que paga 1500 o site.'), [])
})

// ---------- lugar por preencher (5.118): a proposta com buraco saia com codigo 0 ----------

test('CF28: lugar por preencher reprova com a linha, e a mesma proposta sem os quatro buracos passa', () => comPasta(r => {
  const proposta = (valor, prazo, comeco, contato) => ['<!DOCTYPE html>', '<html><body>', `<p>Investimento: ${valor}</p>`, `<p>Entrega: ${prazo}</p>`, `<p>Come${CEDILHA}o: ${comeco}</p>`, `<p>Fale com a gente: ${contato}</p>`, '</body></html>'].join(LF)
  writeFileSync(join(r, 'fonte.txt'), 'Site por R$ 1.500, entrega em 20 dias, depois da entrada. Contato (11) 98765-4321.')
  writeFileSync(join(r, 'certa.html'), proposta('R$ 1.500', '20 dias', 'depois da entrada', '(11) 98765-4321'))
  writeFileSync(join(r, 'buraco.html'), proposta('[PREENCHER]', '[PREENCHER: prazo]', '[a confirmar]', '{{CONTATO}}'))
  const certa = rodar(['--texto', 'certa.html', '--fonte', 'fonte.txt'], r)
  assert.match(certa.saida, /os 3 numeros do texto estao na fonte/, 'canario: a conferencia leu a proposta')
  assert.equal(certa.codigo, 0, certa.saida)
  const buraco = rodar(['--texto', 'buraco.html', '--fonte', 'fonte.txt'], r)
  assert.ok(buraco.saida.length > 0)
  assert.equal(buraco.codigo, 1, buraco.saida)
  assert.match(buraco.saida, /4 lugares do texto ainda estao por preencher/)
  assert.deepEqual(buraco.saida.split(LF).filter(l => l.startsWith('linha ')),
    ['linha 3, por preencher: [PREENCHER]', 'linha 4, por preencher: [PREENCHER: prazo]', 'linha 5, por preencher: [a confirmar]', 'linha 6, por preencher: {{CONTATO}}'])
}))

test('CF29: no HTML conta o buraco do endereco do botao e o do desenho; script, estilo, comentario e imagem embutida ficam fora', () => {
  const html = [
    '<!DOCTYPE html>',
    '<html><head><style>.a::after { content: "{{X}}" }</style><script>const t = "[PREENCHER]"</script></head>',
    '<body><!-- [PREENCHER] logo -->',
    '<img alt="Logo" src="data:image/png;base64,AA/XX/XX+XX/XX">',
    '<a href="https://exemplo.invalido/',
    '[PREENCHER]">Aceitar</a>',
    '<svg viewBox="0 0 10 10"><text x="1" y="2">{{TOTAL}}</text></svg>',
    '<p>Prazo: <strong>[a</strong> confirmar]</p>',
    '</body></html>',
  ].join(LF)
  const r = conferir(html, 'Site.', { hoje: HOJE })
  assert.deepEqual(r.pendencias.map(p => [p.linha, p.texto]), [[6, '[PREENCHER]'], [7, '{{TOTAL}}'], [8, '[a confirmar]']])
})

test('CF30: buraco reprova mesmo sem numero no texto, e o recado diz que rascunho se mostra a pessoa', () => {
  const r = conferir('Garantia: [PREENCHER]', 'Site.', { hoje: HOJE })
  const s = mostrar(r)
  assert.match(s, /nada pra conferir/, 'canario: o texto nao tem numero')
  assert.match(s, /1 lugar do texto ainda esta por preencher/)
  assert.match(s, /Pergunte a pessoa, troque pela resposta e rode de novo/)
  assert.match(s, /rascunho/)
  // numero fora da fonte e buraco no mesmo texto: as duas listas saem
  const dois = mostrar(conferir('Valor R$ 900.' + LF + 'Prazo: [a confirmar]', 'Site.', { hoje: HOJE }))
  assert.ok(dois.includes('linha 1, preco: R$ 900') && dois.includes('linha 2, por preencher: [a confirmar]'), dois)
  // texto sem buraco nao ganha linha nenhuma
  assert.ok(!mostrar(conferir('Site com [Kit 3].', 'Site com 3 kits.', { hoje: HOJE })).includes('por preencher'))
})
