// Leitor da Biblioteca de Anuncios da Meta salva pela pessoa (5.101, D9). As paginas sao montadas aqui,
// nas duas linguas, sem nenhum HTML da Meta copiado: cartao sem data, cartao com varias versoes, texto
// quase igual com preco diferente, cartao repetido e lixo de script, style e comentario no meio; e, desde
// a revisao interna, linha do anuncio parecida com rotulo, rodape depois do ultimo cartao, elemento
// escondido, comentario com "<script" dentro, UTF-16 e Latin-1. A recusa de arquivo dentro do projeto
// roda num repositorio git temporario, com juncao pra fora.
// Rodar: node --test --test-reporter=tap .claude/skills/espionar-concorrente/scripts/biblioteca-meta.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, symlinkSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { executar, agrupar, lerCartoes } from './biblioteca-meta.mjs'

const SCRIPT = fileURLToPath(new URL('./biblioteca-meta.mjs', import.meta.url))
const HOJE = '2026-12-15'
const CRLF = String.fromCharCode(13, 10)

function comPasta(fn) {
  const pasta = mkdtempSync(join(tmpdir(), 'biblioteca-meta-'))
  try { return fn(pasta) } finally { rmSync(pasta, { recursive: true, force: true }) }
}
const git = (raiz, ...args) => spawnSync('git', ['-C', raiz, ...args], { encoding: 'utf8' })

// lixo que nao pode virar cartao: rotulo dentro de style, script e comentario
const LIXO = `<style>.cartao::after{content:"Identificação da biblioteca: 9990001"} body{margin:0}</style>
<script>window.dados={"rotulo":"Library ID: 9990002","inicio":"Veiculação iniciada em 1 de jan de 2020"}</script>
<!-- Identificação da biblioteca: 9990003 -->`

// um cartao; "separado" poe o rotulo e o numero em pecas diferentes, e o atributo com > confere a tag
function cartaoHtml(c) {
  const rotulo = c.separado ? `<span>${c.rotuloId}:</span><span>${c.id}</span>` : `<span>${c.rotuloId}: ${c.id}</span>`
  return `<div class="cartao">
<div><span>${c.status}</span></div>
<div>${rotulo}</div>
${c.data ? `<div><span>${c.rotuloData}</span> <span>${c.data}</span></div>` : ''}
${c.versoes ?? ''}
<div role="button">${c.detalhes}</div>
<div><a href="#" data-x="a>b">${c.pagina}</a></div>
<div>${c.patrocinado}</div>
<div><div>${c.texto}</div></div>
${c.botao ? `<div role="button">${c.botao}</div>` : ''}
</div>`
}
const pagina = cartoes => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Biblioteca</title>${LIXO}</head>
<body><div>${LIXO}</div>${cartoes.map(cartaoHtml).join('\n')}<script>var x = "Library ID: 9990004"</script></body></html>`

const PT = { rotuloId: 'Identificação da biblioteca', rotuloData: 'Veiculação iniciada em', detalhes: 'Ver detalhes do an&uacute;ncio', patrocinado: 'Patrocinado', botao: 'Saiba mais', status: 'Ativo' }
const FONE = "Fone Bluetooth À Prova D'Água! Só R$ 49,90 hoje, frete grátis"
const PAGINA_PT = pagina([
  { ...PT, id: '1110001', data: '3 de mar. de 2026', pagina: 'Loja Fone Bom', texto: FONE },
  { ...PT, id: '1110002', separado: true, data: '10 de março de 2026', pagina: 'Loja Fone Bom', texto: 'fone bluetooth a prova d agua so R$59,90 hoje frete gratis',
    versoes: '<div>Este anúncio tem várias versões</div><div>3 anúncios usam esse criativo e esse texto</div>' },
  { ...PT, id: '1110003', rotuloId: 'ID da biblioteca', data: null, pagina: 'Casa Bem', texto: 'Organizador de gaveta em bambu &amp; encaixe sem ferramenta' },
  { ...PT, id: '1110004', status: 'Inativo', data: '1 de dezembro de 2026', pagina: 'Casa Bem', texto: 'Kit com 6 potes herm&eacute;ticos pra geladeira' },
  { ...PT, id: '1110005', data: '20 de ago de 2026', pagina: 'Som Total', texto: 'Fone sem fio com cancelamento de ruído e 30 horas de bateria' },
  { ...PT, id: '1110001', data: '3 de mar. de 2026', pagina: 'Loja Fone Bom', texto: FONE },
])

const EN = { rotuloId: 'Library ID', rotuloData: 'Started running on', detalhes: 'See ad details', patrocinado: 'Sponsored', botao: 'Shop now', status: 'Active' }
const PAGINA_EN = pagina([
  { ...EN, id: '2220001', data: 'Nov 2, 2026', versoes: '<div>This ad has multiple versions</div>', pagina: 'Sound Shop', texto: 'Wireless earbuds with 30 hours of battery. Now $19.99!' },
  { ...EN, id: '2220002', separado: true, data: '20 Oct 2026', pagina: 'Sound Shop', texto: 'Wireless earbuds with 30 hours of battery, now $24.99' },
  { ...EN, id: '2220003', status: 'Inactive', data: null, pagina: 'Home Store', texto: 'Bamboo drawer organizer' },
])

// texto copiado da pagina e colado no Bloco de Notas: uma coisa por linha, em CRLF
const TEXTO_PT = [
  'Ativo', 'Identificação da biblioteca: 3330001', 'Veiculação iniciada em 5 de nov. de 2026', 'Ver detalhes do anúncio',
  'Loja Exemplo', 'Patrocinado', 'Garrafa térmica de inox, 12 horas gelada', 'Comprar agora',
  'Ativo', 'Identificação da biblioteca: 3330002', 'Ver detalhes do anúncio', 'Loja Exemplo', 'Patrocinado', 'Copo térmico com tampa', 'Comprar agora',
].join(CRLF)

const CABECA = ['| dias no ar | desde | anuncios | ativos | versoes | pagina | texto |', '|---|---|---|---|---|---|---|']

function ler(nome, conteudo, raiz) {
  return comPasta(pasta => {
    const arq = join(pasta, nome)
    writeFileSync(arq, conteudo)
    return executar([arq, '--hoje', HOJE], raiz ? { raiz } : {})
  })
}

test('pagina em portugues: tira script e style, separa os cartoes, junta o texto quase igual com preco diferente e ordena pelos mais antigos no ar', () => {
  const r = ler('fone.html', PAGINA_PT)
  assert.ok(r.linhas.length > 0, 'saida vazia')
  assert.equal(r.codigo, 0, r.linhas.join(' / '))
  assert.deepEqual(r.linhas, [
    ...CABECA,
    `| 287 | 2026-03-03 | 2 | 2 | 3 | Loja Fone Bom | ${FONE} |`,
    '| 117 | 2026-08-20 | 1 | 1 | - | Som Total | Fone sem fio com cancelamento de ruído e 30 horas de bateria |',
    '| 14 | 2026-12-01 | 1 | 0 | - | Casa Bem | Kit com 6 potes herméticos pra geladeira |',
    '| sem data | - | 1 | 1 | - | Casa Bem | Organizador de gaveta em bambu & encaixe sem ferramenta |',
    'cartoes lidos: 5, sem data: 1, grupos: 4, repetidos ignorados: 1; dias contados ate 2026-12-15',
  ])
})

test('pagina em ingles: Library ID, Started running on e o aviso de varias versoes sem contagem', () => {
  const r = ler('earbuds.htm', PAGINA_EN)
  assert.ok(r.linhas.length > 0, 'saida vazia')
  assert.equal(r.codigo, 0, r.linhas.join(' / '))
  assert.deepEqual(r.linhas, [
    ...CABECA,
    '| 56 | 2026-10-20 | 2 | 2 | sim | Sound Shop | Wireless earbuds with 30 hours of battery. Now $19.99! |',
    '| sem data | - | 1 | 0 | - | Home Store | Bamboo drawer organizer |',
    'cartoes lidos: 3, sem data: 1, grupos: 2; dias contados ate 2026-12-15',
  ])
})

test('texto colado num .txt le do mesmo jeito, com o status antes do rotulo e a data abreviada', () => {
  const r = ler('garrafa.txt', TEXTO_PT)
  assert.ok(r.linhas.length > 0, 'saida vazia')
  assert.equal(r.codigo, 0, r.linhas.join(' / '))
  assert.match(r.linhas.join('\n'), /\| 2026-11-05 \| 1 \| 1 \| - \| Loja Exemplo \| Garrafa térmica de inox, 12 horas gelada \|/)
  assert.match(r.linhas.join('\n'), /\| sem data \| - \| 1 \| 1 \| - \| Loja Exemplo \| Copo térmico com tampa \|/)
  assert.equal(r.linhas.at(-1), 'cartoes lidos: 2, sem data: 1, grupos: 2; dias contados ate 2026-12-15')
})

test('agrupa pelo texto normalizado: minusculas, sem acento, sem pontuacao e sem preco; anuncio diferente do mesmo produto fica separado', () => {
  const c = (texto, inicio = '2026-12-01') => ({ id: null, status: 'ativo', inicio, pagina: null, texto, versoes: null })
  const g = agrupar([
    c("PROMOÇÃO! Fone Bluetooth À Prova D'Água por R$ 49,90"),
    c('promocao: fone bluetooth a prova d agua, por R$59,90.'),
    c('Fone sem fio com 30 horas de bateria'),
  ], HOJE)
  assert.ok(g.length > 0, 'nenhum grupo')
  assert.deepEqual(g.map(x => x.anuncios), [2, 1])
})

test('conta os dias no ar da data de inicio ate hoje, e o grupo leva o cartao mais antigo', () => {
  const c = inicio => ({ id: null, status: 'ativo', inicio, pagina: null, texto: 'Garrafa termica de inox', versoes: null })
  const g = agrupar([c('2026-11-05'), c('2026-03-03'), c(null)], HOJE)
  assert.equal(g.length, 1)
  assert.equal(g[0].dias, 287)
  assert.equal(g[0].desde, '2026-03-03')
  assert.equal(agrupar([c('2026-12-01')], HOJE)[0].dias, 14)
})

test('arquivo sem nenhum rotulo da Biblioteca para com o recado de salvar de novo', () => {
  // o "somente HTML" traz o rotulo so dentro de script, que nao e texto visivel
  const r = ler('somente-html.html', '<html><body><script>var d = {"label":"Library ID: 123456"}</script><div>Carregando...</div></body></html>')
  assert.ok(r.linhas.length > 0, 'saida vazia')
  assert.equal(r.codigo, 1)
  assert.match(r.linhas[0], /^isso nao parece a pagina da Biblioteca salva/)
  assert.match(r.linhas[0], /"Pagina da Web, completa"/)
  assert.match(r.linhas[0], /dados\/privado\/meta-salvo\//)
  const tipo = ler('pagina.mhtml', 'x')
  assert.equal(tipo.codigo, 1)
  assert.match(tipo.linhas[0], /^isso nao parece a pagina da Biblioteca salva/)
})

test('arquivo dentro do projeto que o git nao ignora e recusado; em dados/privado/meta-salvo/ ignorado, le; rastreado, recusa de novo', () => comPasta(raiz => {
  assert.equal(git(raiz, 'init', '-q').status, 0)
  const pasta = join(raiz, 'dados', 'privado', 'meta-salvo')
  mkdirSync(pasta, { recursive: true })
  const arq = join(pasta, 'fone.html')
  writeFileSync(arq, PAGINA_PT)
  // ja na pasta certa, mas o .gitignore do projeto ainda nao a protege: o recado manda o /checar
  const r = executar([arq, '--hoje', HOJE], { raiz })
  assert.ok(r.linhas.length > 0, 'saida vazia')
  assert.equal(r.codigo, 1)
  assert.match(r.linhas[0], /^recusado: este projeto ainda nao protege dados\/privado\/ .*Rode o \/checar/)
  assert.doesNotMatch(r.linhas[0], /Mova pra/)
  // fora da dados/privado/: o recado manda mover
  mkdirSync(join(raiz, 'notas'))
  const solto = join(raiz, 'notas', 'fone.html')
  writeFileSync(solto, PAGINA_PT)
  const m = executar([solto, '--hoje', HOJE], { raiz })
  assert.equal(m.codigo, 1)
  assert.match(m.linhas[0], /^recusado: .* vai pro backup\. Mova pra dados\/privado\/meta-salvo\//)
  writeFileSync(join(raiz, '.gitignore'), 'dados/privado/\n')
  const ok = executar([arq, '--hoje', HOJE], { raiz })
  assert.equal(ok.codigo, 0, ok.linhas.join(' / '))
  assert.match(ok.linhas.at(-1), /^cartoes lidos: 5, sem data: 1, /)
  assert.equal(git(raiz, 'add', '-f', 'dados/privado/meta-salvo/fone.html').status, 0)
  const rastreado = executar([arq, '--hoje', HOJE], { raiz })
  assert.equal(rastreado.codigo, 1)
  assert.match(rastreado.linhas[0], /^recusado: /)
}))

test('projeto sem git: arquivo dentro dele le, porque nada sobe pro backup', () => comPasta(raiz => {
  assert.notEqual(git(raiz, 'rev-parse', '--is-inside-work-tree').status, 0, 'a pasta temporaria esta dentro de um git')
  mkdirSync(join(raiz, 'notas'))
  const arq = join(raiz, 'notas', 'fone.html')
  writeFileSync(arq, PAGINA_PT)
  const r = executar([arq, '--hoje', HOJE], { raiz })
  assert.ok(r.linhas.length > 0, 'saida vazia')
  assert.equal(r.codigo, 0, r.linhas.join(' / '))
}))

test('juncao dentro do projeto que aponta pra fora: o git enxerga o arquivo por ela e a leitura recusa', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'biblioteca-meta-'))
  const fora = mkdtempSync(join(tmpdir(), 'biblioteca-meta-fora-'))
  const link = join(raiz, 'notas', 'link')
  try {
    assert.equal(git(raiz, 'init', '-q').status, 0)
    mkdirSync(join(raiz, 'notas'))
    writeFileSync(join(fora, 'f.html'), PAGINA_PT)
    symlinkSync(fora, link, 'junction')
    // pelo caminho de fora, le; pela juncao de dentro, recusa
    assert.equal(executar([join(fora, 'f.html'), '--hoje', HOJE], { raiz }).codigo, 0)
    const r = executar([join(link, 'f.html'), '--hoje', HOJE], { raiz })
    assert.ok(r.linhas.length > 0, 'saida vazia')
    assert.equal(r.codigo, 1, r.linhas.join(' / '))
    assert.match(r.linhas[0], /^recusado: /)
  } finally {
    try { unlinkSync(link) } catch {}
    rmSync(raiz, { recursive: true, force: true })
    rmSync(fora, { recursive: true, force: true })
  }
})

test('arquivo fora do projeto (Downloads) le sem recusa, mesmo com o projeto sem a pasta no .gitignore', () => comPasta(raiz => {
  assert.equal(git(raiz, 'init', '-q').status, 0)
  const r = ler('fone.html', PAGINA_PT, raiz)
  assert.ok(r.linhas.length > 0, 'saida vazia')
  assert.equal(r.codigo, 0, r.linhas.join(' / '))
}))

test('pela linha de comando: imprime a tabela e sai 0; --hoje que nao existe no calendario sai 2 com o uso', () => comPasta(pasta => {
  const arq = join(pasta, 'fone.html')
  writeFileSync(arq, PAGINA_PT)
  const r = spawnSync(process.execPath, [SCRIPT, arq, '--hoje', HOJE], { encoding: 'utf8' })
  assert.ok(r.stdout.length > 0, 'saida vazia: ' + r.stderr)
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.match(r.stdout, /cartoes lidos: 5, sem data: 1, /)
  const errado = spawnSync(process.execPath, [SCRIPT, arq, '--hoje', '2026-02-31'], { encoding: 'utf8' })
  assert.equal(errado.status, 2)
  assert.match(errado.stdout, /^uso: /)
}))

// Achados da revisao interna da 5.101 (bloco C)

// so as linhas de grupo da tabela, sem a cabeca nem a contagem
const linhasDaTabela = r => r.linhas.filter(l => l.startsWith('| ') && !l.startsWith('| dias no ar'))
const cartaoSolto = (texto, inicio = '2026-12-01') => ({ id: null, status: 'ativo', inicio, pagina: null, texto, versoes: null })
const tamanhos = cartoes => agrupar(cartoes, HOJE).map(g => g.anuncios)

test('linha do anuncio que cita versoes ou comeca com data fica no texto: rotulo so conta na linha inteira', () => {
  const VERSOES = 'Disponível em 3 versões de cor, frete grátis pra todo o Brasil'
  const DATA = '25 de dezembro de 2026 é o último dia da promoção da garrafa térmica'
  const r = ler('rotulo.html', pagina([
    { ...PT, id: '4440001', data: '3 de mar. de 2026', pagina: 'Loja Cor', texto: VERSOES },
    { ...PT, id: '4440002', data: '3 de mar. de 2026', pagina: 'Loja Cor', texto: DATA },
  ]))
  assert.ok(r.linhas.length > 0, 'saida vazia')
  assert.equal(r.codigo, 0, r.linhas.join(' / '))
  assert.deepEqual(linhasDaTabela(r), [
    `| 287 | 2026-03-03 | 1 | 1 | - | Loja Cor | ${VERSOES} |`,
    `| 287 | 2026-03-03 | 1 | 1 | - | Loja Cor | ${DATA} |`,
  ])
})

test('texto depois do ultimo cartao (rodape, resto da pagina) fica fora dele, com botao no fim do anuncio ou sem', () => {
  const T = 'Garrafa térmica de inox 1 litro, mantém gelado 24 horas, frete grátis'
  const RODAPE = '<footer>' + ['Sobre anúncios e dados', 'Privacidade', 'Termos', 'Cookies', 'Português (Brasil)', 'English (US)'].map(x => `<a>${x}</a>`).join('') + '</footer>'
  for (const botao of ['Saiba mais', null]) {
    const html = pagina([
      { ...PT, id: '5550001', data: '3 de mar. de 2026', pagina: 'Loja Inox', texto: T, botao },
      { ...PT, id: '5550002', data: '10 de março de 2026', pagina: 'Loja Inox', texto: T, botao },
    ]).replace('</body>', RODAPE + '</body>')
    const r = ler('rodape.html', html)
    assert.ok(r.linhas.length > 0, 'saida vazia')
    assert.deepEqual(linhasDaTabela(r), [`| 287 | 2026-03-03 | 2 | 2 | - | Loja Inox | ${T} |`], 'botao: ' + botao)
  }
})

test('o preco sai antes de comparar: o mesmo texto com preco diferente fica junto, com moeda ou so com centavos', () => {
  assert.deepEqual(tamanhos([cartaoSolto('Garrafa térmica por R$ 49,90'), cartaoSolto('Garrafa térmica por R$ 59,99')]), [2])
  assert.deepEqual(tamanhos([cartaoSolto('Garrafa térmica 49,90'), cartaoSolto('Garrafa térmica 59,99')]), [2])
})

test('limiar de 0,6: 3 palavras em comum de 5 diferentes junta; 3 de 7 separa', () => {
  assert.deepEqual(tamanhos([cartaoSolto('Garrafa térmica inox azul'), cartaoSolto('Garrafa térmica inox verde')]), [2])
  assert.deepEqual(tamanhos([cartaoSolto('Garrafa térmica inox azul'), cartaoSolto('Garrafa térmica inox verde com tampa')]), [1, 1])
})

test('mesmo tempo no ar: o grupo com mais anuncios vem primeiro', () => {
  const g = agrupar([cartaoSolto('Copo térmico com tampa'), cartaoSolto('Garrafa térmica de inox'), cartaoSolto('Garrafa térmica de inox')], HOJE)
  assert.deepEqual(g.map(x => [x.texto, x.anuncios]), [['Garrafa térmica de inox', 2], ['Copo térmico com tampa', 1]])
})

test('comentario e elemento escondido nao viram cartao, e comentario com "<script" dentro nao come os cartoes', () => {
  const escondidos = '<!-- versao antiga: <script> -->' +
    '<!-- bloco antigo >\nIdentificação da biblioteca: 9990005\n-->' +
    '<div style="display: none"><div><span>Ativo</span></div><div><span>Library ID: 9990006</span></div><div>Sponsored</div><div>texto fantasma</div></div>' +
    '<section hidden><p>Library ID: 9990007</p></section><input type="hidden" value="x">'
  const html = pagina([
    { ...PT, id: '6660001', data: '3 de mar. de 2026', pagina: 'Loja Inox', texto: 'Garrafa térmica de inox' },
    { ...PT, id: '6660002', data: '3 de mar. de 2026', pagina: 'Loja Inox', texto: 'Copo térmico com tampa' },
  ]).replace('<div class="cartao">', escondidos + '<div class="overflow-hidden cartao" data-hidden="nao">')
  const r = ler('escondido.html', html)
  assert.ok(r.linhas.length > 0, 'saida vazia')
  assert.equal(r.codigo, 0, r.linhas.join(' / '))
  assert.equal(r.linhas.at(-1), 'cartoes lidos: 2, sem data: 0, grupos: 2; dias contados ate 2026-12-15')
  assert.doesNotMatch(r.linhas.join('\n'), /fantasma/)
})

test('UTF-16 com BOM e Latin-1 leem certo; UTF-16 sem BOM para com o recado da codificacao', () => {
  const esperado = ler('utf8.txt', TEXTO_PT).linhas
  assert.ok(esperado.length > 2, 'saida vazia')
  const le16 = Buffer.from(TEXTO_PT, 'utf16le')
  const be16 = Buffer.from(TEXTO_PT, 'utf16le').swap16()
  assert.deepEqual(ler('le.txt', Buffer.concat([Buffer.from([0xff, 0xfe]), le16])).linhas, esperado)
  assert.deepEqual(ler('be.txt', Buffer.concat([Buffer.from([0xfe, 0xff]), be16])).linhas, esperado)
  assert.deepEqual(ler('latin1.txt', Buffer.from(TEXTO_PT, 'latin1')).linhas, esperado)
  const html16 = ler('pagina16.html', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(PAGINA_EN, 'utf16le')]))
  assert.equal(html16.codigo, 0, html16.linhas.join(' / '))
  const sem = ler('sem-bom.txt', le16)
  assert.equal(sem.codigo, 1)
  assert.match(sem.linhas[0], /codificacao/)
})

test('a contagem e sempre a ultima linha, mesmo com o aviso de caractere escondido', () => {
  const r = ler('invisivel.txt', ['Ativo', 'Library ID: 7770001', 'Started running on Mar 3, 2026', 'Loja', 'Sponsored', 'Garrafa ' + String.fromCharCode(0x202e) + 'termica'].join(CRLF))
  assert.ok(r.linhas.length > 0, 'saida vazia')
  assert.match(r.linhas.at(-2), /^atencao: caractere escondido/)
  assert.equal(r.linhas.at(-1), 'cartoes lidos: 1, sem data: 0, grupos: 1; dias contados ate 2026-12-15')
})

// Achado da revisao final da 5.101: o tamanho dos cartoes anteriores limitava a leitura do ultimo

const cabecaEn = id => ['Active', `Library ID: ${id}`, 'Started running on Mar 3, 2026', 'Sound Shop', 'Sponsored']

test('o ultimo cartao mais longo que os anteriores le inteiro ate o botao, sem teto tirado deles', () => {
  const paragrafos = Array.from({ length: 20 }, (_, i) => `Paragrafo ${i + 1}`)
  const cartoes = lerCartoes([...cabecaEn('8880001'), 'Paragrafo curto', 'Shop now', ...cabecaEn('8880002'), ...paragrafos, 'Shop now', 'Sobre anuncios', 'Privacidade'])
  assert.equal(cartoes.length, 2)
  assert.equal(cartoes[0].texto, 'Paragrafo curto')
  assert.equal(cartoes[1].texto, paragrafos.join(' '))
  assert.equal(cartoes[1].cortado, undefined)
})

test('sem botao nem rodape, o teto fixo corta o ultimo cartao e avisa na linha de contagem', () => {
  const resto = Array.from({ length: 120 }, (_, i) => `linha solta ${i + 1}`)
  const r = ler('sem-fim.txt', [...cabecaEn('8880003'), 'Garrafa termica de inox', ...resto].join(CRLF))
  assert.ok(r.linhas.length > 0, 'saida vazia')
  assert.equal(r.codigo, 0, r.linhas.join(' / '))
  assert.match(r.linhas.at(-1), /^cartoes lidos: 1, .*; ultimo cartao cortado em \d+ linhas, sem botao nem rodape/)
  // com botao, mesmo depois de muita linha, nao corta nem avisa
  const comBotao = ler('com-botao.txt', [...cabecaEn('8880004'), ...resto.slice(0, 40), 'Shop now', ...resto].join(CRLF))
  assert.doesNotMatch(comBotao.linhas.at(-1), /cortado/)
})

test('a SKILL cita o modo dos Anuncios da Meta no passo 0 e nas Dependencias', () => {
  const skill = readFileSync(fileURLToPath(new URL('../SKILL.md', import.meta.url)), 'utf8')
  const secao = (de, ate) => {
    const i = skill.indexOf(de), j = skill.indexOf(ate, i)
    assert.ok(i >= 0 && j > i, 'secao nao achada: ' + de)
    return skill.slice(i, j)
  }
  assert.match(secao('## Dependências', '## Fluxo'), /Anúncios da Meta/)
  assert.match(secao('### 0. Sem a pesquisa', '### Modo de um anúncio só'), /Anúncios da Meta/)
})
