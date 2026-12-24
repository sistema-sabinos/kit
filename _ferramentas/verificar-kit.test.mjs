import { test } from 'node:test'
import assert from 'node:assert'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, readdirSync, statSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, resolve, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { rodarGates, carregarProibidos, foraDoBackup, podeIrSoAcimaDoTeto, codexAvulsoSemPodeIr, gastoSemPedirSemPermissao } from './verificar-kit.mjs'
import { hashArquivo, vaiNaTabelaMae, listar as listarMotor, PERMISSOES_DO_KIT } from './atualizar-projeto.mjs'

// dois testes leem a lista real, que so existe na _kits; num clone publico eles pulam
const CAMINHO_BANCADA = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'bancada', 'proibidos.json')
const SEM_BANCADA = existsSync(CAMINHO_BANCADA) ? false : 'fora da _kits: bancada/proibidos.json nao existe'

function kitFalso() {
  const dir = mkdtempSync(join(tmpdir(), 'kit-'))
  mkdirSync(join(dir, '.claude/skills/iniciar'), { recursive: true })
  writeFileSync(join(dir, '.claude/skills/iniciar/SKILL.md'),
    '---\nname: iniciar\ndescription: Inicia a sessao.\n---\n\n# /iniciar\n')
  return dir
}

// termos sinteticos: a lista real mora na bancada (bancada/proibidos.json), fora do kit,
// e nenhum termo dela pode aparecer aqui, porque este arquivo vai no zip
const TERMOS = ['termo-secreto-exemplo', 'segundo-termo-exemplo']
// Este arquivo e o detector passam pelo Gate 1 como qualquer outro (5.21), entao isca de termo e
// de segredo se monta por codigo. NOME e o nome do produto sem o "s", que esta na lista da
// bancada: em pedacos, porque o detector so junta letras com 1 caractere no meio. O SEGREDO
// junta o valor pela soma, e o detector pede o valor colado depois do "=".
const NOME = ['sab', 'ino'].join('')
const SEGREDO = 'GEMINI_API_KEY=' + 'AIzaSyD9x1abcdefgh'

test('gate 1 pega termo proibido', () => {
  const dir = kitFalso()
  try {
    writeFileSync(join(dir, 'README.md'), '# Kit\n\nUsado na operacao Termo-Secreto-Exemplo.\n')
    writeFileSync(join(dir, 'b.md'), 'Conta segundo-termo-exemplo.\n')
    const { falhas } = rodarGates(dir, { proibidos: TERMOS })
    assert.ok(falhas.some(f => f.gate === 1 && f.arquivo === 'README.md' && /termo-secreto-exemplo/.test(f.detalhe)))
    assert.ok(falhas.some(f => f.gate === 1 && f.arquivo === 'b.md' && /segundo-termo-exemplo/.test(f.detalhe)))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// nome de gente vem com espaco e acento no texto e grudado na lista ("Nome Sobrenome" contra
// "nomesobrenome"); na 5.9 so 1 de 139 arquivos do pacote de estilos com o nome foi barrado
test('gate 1 pega termo grudado da lista escrito com espaco, ponto, hifen ou acento', () => {
  const dir = kitFalso()
  try {
    writeFileSync(join(dir, 'a.md'), 'Feito por Fulano de Tal.\n')
    writeFileSync(join(dir, 'b.md'), 'Revisao do fulano.de-tal.\n')
    writeFileSync(join(dir, 'c.md'), 'Ideia do Fulano D' + String.fromCharCode(0xe9) + ' Tal.\n')
    const { falhas } = rodarGates(dir, { proibidos: ['fulanodetal'] })
    for (const arquivo of ['a.md', 'b.md', 'c.md']) {
      assert.ok(falhas.some(f => f.gate === 1 && f.arquivo === arquivo && /fulanodetal/.test(f.detalhe)),
        `gate 1 devia acusar o termo espacado em ${arquivo}`)
    }
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 1 aceita a excecao escrita so no arquivo e no termo dela', () => {
  const dir = kitFalso()
  try {
    writeFileSync(join(dir, 'a.md'), 'Feito por Fulano de Tal e Beltrano.\n')
    writeFileSync(join(dir, 'b.md'), 'Feito por Fulano de Tal.\n')
    const termos = ['fulano de tal', 'beltrano']
    // canario: sem excecao, os dois arquivos acusam
    assert.equal(rodarGates(dir, { proibidos: termos }).falhas.filter(f => f.gate === 1).length, 3)
    const { falhas } = rodarGates(dir, { proibidos: termos, excecoes: { 'a.md': ['fulano de tal'] } })
    const g1 = falhas.filter(f => f.gate === 1).map(f => `${f.arquivo} ${f.detalhe}`)
    assert.deepEqual(g1.sort(), ['a.md termo proibido: beltrano', 'b.md termo proibido: fulano de tal'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 1 nao junta palavras vizinhas: o termo espacado so conta em fronteira de palavra', () => {
  const dir = kitFalso()
  try {
    // "start flux" contem "art flux" e "grafulano de talhe" contem "fulano de tal": so a
    // fronteira de palavra segura (virgula e aspas ja nao contam como separador)
    writeFileSync(join(dir, 'a.mjs'), "const classe = 'start flux'\nconst nota = 'grafulano de talhe'\n")
    const { falhas } = rodarGates(dir, { proibidos: ['artflux', 'fulanodetal'] })
    assert.deepEqual(falhas.filter(f => f.gate === 1), [])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 1 le .ts e .tsx, e o gate 12 continua sem ler', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, 'motor/x/src'), { recursive: true })
    const travessao = String.fromCharCode(0x2014)
    writeFileSync(join(dir, 'motor/x/src/tema.ts'), '// revisao do termo-secreto-exemplo\n')
    writeFileSync(join(dir, 'motor/x/src/Cena.tsx'), `export const espera = '${travessao}' // termo-secreto-exemplo\n`)
    const { falhas } = rodarGates(dir, { proibidos: TERMOS })
    for (const arquivo of ['tema.ts', 'Cena.tsx']) {
      assert.ok(falhas.some(f => f.gate === 1 && f.arquivo.endsWith(arquivo)), `gate 1 devia ler ${arquivo}`)
    }
    assert.deepEqual(falhas.filter(f => f.gate === 12), [], 'gate 12 nao le .tsx (texto de tela fica como veio)')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// pagina de terceiro capturada (fixtures/), planilha, imagem vetorial, estilo e arquivo sem
// extensao passavam sem leitura: uma captura da conta de origem sairia no zip com o gate verde
test('gate 1 le fixture .html, .csv, .svg, .css e arquivo sem extensao', () => {
  const dir = kitFalso()
  try {
    const real = readFileSync(fileURLToPath(new URL('../_modelo/.claude/skills/espionar-concorrente/scripts/fixtures/opinioes-real-2026-10-12.html', import.meta.url)), 'utf8')
    const meio = Math.floor(real.length / 2)
    const novos = {
      'fixtures/pagina.html': real.slice(0, meio) + ' termo-secreto-exemplo ' + real.slice(meio),
      'dados/lista.csv': 'loja;preco\ntermo-secreto-exemplo;10\n',
      'img/selo.svg': '<svg><text>termo-secreto-exemplo</text></svg>\n',
      'motor/estilo.css': '/* termo-secreto-exemplo */\n',
      'NOTAS': 'termo-secreto-exemplo\n',
      'pasta/.gitignore': '# termo-secreto-exemplo\n',
    }
    for (const [rel, txt] of Object.entries(novos)) {
      mkdirSync(join(dir, dirname(rel)), { recursive: true })
      writeFileSync(join(dir, rel), txt)
    }
    const { falhas } = rodarGates(dir, { proibidos: TERMOS })
    for (const rel of Object.keys(novos)) {
      assert.ok(falhas.some(f => f.gate === 1 && f.arquivo === rel && /termo-secreto-exemplo/.test(f.detalhe)), `gate 1 devia ler ${rel}`)
    }
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('na pasta-mae do aluno, projeto e backup do /atualizar-kit ficam fora da varredura', () => {
  const dir = kitFalso()
  try {
    // projeto do aluno: tem _contexto/, .env e codigo MLB, que sao dele e nunca vao no zip
    mkdirSync(join(dir, 'loja/_contexto'), { recursive: true })
    writeFileSync(join(dir, 'loja/_contexto/agora.md'), '# agora\n')
    writeFileSync(join(dir, 'loja/.env'), 'API_KEY=' + 'abc123def456ghi789\n')
    writeFileSync(join(dir, 'loja/anuncio.md'), 'Anuncio MLB' + '1234567' + '.\n')
    mkdirSync(join(dir, '_kit-anterior-2026-10-04'), { recursive: true })
    writeFileSync(join(dir, '_kit-anterior-2026-10-04/x.md'), 'Conta termo-secreto-exemplo.\n')
    // o _modelo tambem tem _contexto/ e continua sendo varrido
    mkdirSync(join(dir, '_modelo/_contexto'), { recursive: true })
    writeFileSync(join(dir, '_modelo/_contexto/a.md'), 'Conta termo-secreto-exemplo.\n')
    const { falhas } = rodarGates(dir, { proibidos: TERMOS })
    const g1 = falhas.filter(f => f.gate === 1)
    assert.ok(g1.some(f => f.arquivo === '_modelo/_contexto/a.md'), 'canario: o _modelo segue varrido')
    assert.deepEqual(g1.filter(f => /^(loja|_kit-anterior)/.test(f.arquivo)), [])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('na pasta-mae do aluno, a _video do /configurar-video fica fora da varredura', () => {
  const dir = kitFalso()
  try {
    // a _video nao tem _contexto/: motor copiado, whisper e python do aluno, fora do backup
    mkdirSync(join(dir, '_video/motor'), { recursive: true })
    writeFileSync(join(dir, '_video/motor/package.json'), '{ "name": "termo-secreto-exemplo" }\n')
    writeFileSync(join(dir, '_video/maquina.json'), '{ "nota": "' + String.fromCharCode(0x2014) + '" }\n')
    mkdirSync(join(dir, '_videos-velhos'), { recursive: true })
    writeFileSync(join(dir, '_videos-velhos/a.md'), 'Conta termo-secreto-exemplo.\n')
    const { falhas } = rodarGates(dir, { proibidos: TERMOS })
    assert.ok(falhas.some(f => f.gate === 1 && f.arquivo === '_videos-velhos/a.md'), 'canario: so o nome exato _video sai')
    assert.deepEqual(falhas.filter(f => f.arquivo.startsWith('_video/')), [])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('carregarProibidos de caminho inexistente devolve lista vazia', () => {
  assert.deepEqual(carregarProibidos(join(tmpdir(), 'nao-existe-proibidos-exemplo.json')), [])
})

test('carregarProibidos sem argumento le a lista da bancada', { skip: SEM_BANCADA }, () => {
  const termos = carregarProibidos()
  assert.ok(Array.isArray(termos) && termos.length > 0, 'bancada/proibidos.json existe na _kits e tem termos')
})

test('rodarGates sem opcao carrega a lista da bancada e nao avisa', { skip: SEM_BANCADA }, () => {
  const dir = kitFalso()
  try {
    const { falhas, avisos } = rodarGates(dir)
    assert.ok(falhas.length > 0, 'canario: o kit falso sempre falha no gate 3')
    assert.deepEqual(avisos, [])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 1 sem a lista da bancada avisa e segue so com os detectores estruturais', () => {
  const dir = kitFalso()
  const caminho = join(tmpdir(), 'nao-existe-proibidos-exemplo.json')
  try {
    writeFileSync(join(dir, 'a.md'), 'Conta termo-secreto-exemplo.\n')
    writeFileSync(join(dir, 'b.md'), 'Anuncio MLB' + '1234567' + '.\n')
    const { falhas, avisos } = rodarGates(dir, { caminhoProibidos: caminho })
    assert.equal(avisos.length, 1)
    assert.equal(avisos[0], `Gate 1: lista de termos da bancada nao encontrada em ${caminho}; so os detectores estruturais rodaram`)
    assert.ok(!falhas.some(f => f.gate === 1 && f.arquivo === 'a.md'), 'sem lista, termo nenhum acusa')
    assert.ok(falhas.some(f => f.gate === 1 && f.arquivo === 'b.md' && /MLB/.test(f.detalhe)), 'o detector estrutural continua rodando')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 1 fora da bancada (a pasta da lista nao existe) nao avisa', () => {
  const dir = kitFalso()
  const caminho = join(tmpdir(), 'nao-existe-bancada-exemplo', 'proibidos.json')
  try {
    const { falhas, avisos } = rodarGates(dir, { caminhoProibidos: caminho })
    assert.ok(falhas.length > 0, 'canario: o kit falso sempre falha no gate 3')
    assert.deepEqual(avisos, [])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 1 pega valor de segredo mas nao o nome da variavel', () => {
  const dir = kitFalso()
  try {
    writeFileSync(join(dir, 'a.md'), 'Preencha GEMINI_API_KEY no arquivo de chaves\n')
    writeFileSync(join(dir, 'b.md'), SEGREDO + '\n')
    const { falhas } = rodarGates(dir)
    assert.ok(!falhas.some(f => f.gate === 1 && f.arquivo.endsWith('a.md')), 'nome de variavel e permitido')
    assert.ok(falhas.some(f => f.gate === 1 && f.arquivo.endsWith('b.md')), 'valor atribuido e proibido')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 1 ignora placeholder e leitura de env em codigo', () => {
  const dir = kitFalso()
  writeFileSync(join(dir, 'c.md'), 'POSTFORME_API_KEY=pfm_live_xxxxx\nOUTRA_API_KEY=token_longo_aqui\n')
  writeFileSync(join(dir, 'd.js'), 'const API_KEY = process.env.POSTFORME_API_KEY;\n')
  const { falhas } = rodarGates(dir)
  assert.ok(!falhas.some(f => f.gate === 1 && /[cd]\.(md|js)$/.test(f.arquivo)), 'placeholder e process.env sao permitidos')
  rmSync(dir, { recursive: true, force: true })
})

test('permite a palavra sabinos (nome do produto) mas barra o nome do produto sem o s', () => {
  const dir = kitFalso()
  try {
    writeFileSync(join(dir, 'a.md'), 'O SabinOS te ajuda a organizar tudo.\n')
    writeFileSync(join(dir, 'b.md'), `Qualquer duvida, fale com o ${NOME[0].toUpperCase() + NOME.slice(1)}.\n`)
    const { falhas } = rodarGates(dir, { proibidos: [NOME] })
    assert.ok(!falhas.some(f => f.gate === 1 && f.arquivo.endsWith('a.md')), 'sabinos (nome do produto) e permitido')
    assert.ok(falhas.some(f => f.gate === 1 && f.arquivo.endsWith('b.md') && new RegExp(NOME, 'i').test(f.detalhe)), 'o nome sem o s continua proibido')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 1 acusa o detector e o teste dele quando trazem termo ou segredo', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_ferramentas'), { recursive: true })
    writeFileSync(join(dir, '_ferramentas/verificar-kit.mjs'), `const TERMOS = ['${TERMOS[0]}']\n`)
    writeFileSync(join(dir, '_ferramentas/verificar-kit.test.mjs'), `writeFileSync(y, '${SEGREDO}')\n`)
    // canario: o mesmo termo num arquivo comum acusa
    writeFileSync(join(dir, 'c.md'), `Usado na operacao ${TERMOS[0]}.\n`)
    const { falhas } = rodarGates(dir, { proibidos: TERMOS })
    assert.ok(falhas.some(f => f.gate === 1 && f.arquivo === 'c.md'), 'canario: o termo acusa num arquivo comum')
    assert.ok(falhas.some(f => f.gate === 1 && f.arquivo === '_ferramentas/verificar-kit.mjs'), 'o detector com termo da lista tem de acusar')
    assert.ok(falhas.some(f => f.gate === 1 && f.arquivo === '_ferramentas/verificar-kit.test.mjs'), 'o teste do detector com segredo tem de acusar')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('scripts/ dentro de uma skill e permitido', () => {
  const dir = kitFalso()
  // permitido: scripts dentro de skill, na pasta-mae e dentro do _modelo
  mkdirSync(join(dir, '.claude/skills/transcribe/scripts'), { recursive: true })
  writeFileSync(join(dir, '.claude/skills/transcribe/scripts/x.mjs'), 'export const x = 1\n')
  mkdirSync(join(dir, '_modelo/.claude/skills/transcribe/scripts'), { recursive: true })
  writeFileSync(join(dir, '_modelo/.claude/skills/transcribe/scripts/x.mjs'), 'export const x = 1\n')
  // proibido: pasta scripts/ de primeiro nivel, na pasta-mae e dentro do _modelo
  mkdirSync(join(dir, 'scripts'), { recursive: true })
  writeFileSync(join(dir, 'scripts/y.mjs'), 'export const y = 1\n')
  mkdirSync(join(dir, '_modelo/scripts'), { recursive: true })
  writeFileSync(join(dir, '_modelo/scripts/y.mjs'), 'export const y = 1\n')
  const { falhas } = rodarGates(dir)
  assert.ok(!falhas.some(f => f.gate === 1 && f.arquivo === '.claude/skills/transcribe/scripts/x.mjs'), 'scripts dentro de skill na pasta-mae e permitido')
  assert.ok(!falhas.some(f => f.gate === 1 && f.arquivo === '_modelo/.claude/skills/transcribe/scripts/x.mjs'), 'scripts dentro de skill no _modelo e permitido')
  assert.ok(falhas.some(f => f.gate === 1 && f.arquivo === 'scripts/y.mjs' && /pasta proibida/.test(f.detalhe)), 'scripts de 1o nivel na pasta-mae continua proibido')
  assert.ok(falhas.some(f => f.gate === 1 && f.arquivo === '_modelo/scripts/y.mjs' && /pasta proibida/.test(f.detalhe)), 'scripts de 1o nivel dentro do _modelo e proibido')
  rmSync(dir, { recursive: true, force: true })
})

test('gate 1 varre scripts .ps1/.py/.sh/.cjs em busca de termo proibido', () => {
  const dir = kitFalso()
  mkdirSync(join(dir, '.claude/skills/x/scripts'), { recursive: true })
  writeFileSync(join(dir, '.claude/skills/x/scripts/a.ps1'), "# roda na conta termo-secreto-exemplo\n")
  writeFileSync(join(dir, '.claude/skills/x/scripts/b.py'), "# roda na conta termo-secreto-exemplo\n")
  writeFileSync(join(dir, '.claude/skills/x/scripts/c.sh'), "# roda na conta termo-secreto-exemplo\n")
  writeFileSync(join(dir, '.claude/skills/x/scripts/d.cjs'), "// roda na conta termo-secreto-exemplo\n")
  const { falhas } = rodarGates(dir, { proibidos: TERMOS })
  for (const arquivo of ['a.ps1', 'b.py', 'c.sh', 'd.cjs']) {
    assert.ok(falhas.some(f => f.gate === 1 && f.arquivo.endsWith(arquivo) && /termo-secreto-exemplo/.test(f.detalhe)),
      `gate 1 devia acusar termo proibido em ${arquivo}`)
  }
  rmSync(dir, { recursive: true, force: true })
})

test('gate 2 ignora o catalogo de referencia', () => {
  const dir = kitFalso()
  mkdirSync(join(dir, '_modelo/templates/skills'), { recursive: true })
  writeFileSync(join(dir, '_modelo/templates/skills/catalogo.md'), '# Catalogo de Skills\n')
  const { falhas } = rodarGates(dir)
  assert.ok(!falhas.some(f => f.gate === 2 && /catalogo\.md$/.test(f.arquivo)))
  rmSync(dir, { recursive: true, force: true })
})

test('gate 2 pega frontmatter quebrado', () => {
  const dir = kitFalso()
  mkdirSync(join(dir, '.claude/skills/quebrada'), { recursive: true })
  writeFileSync(join(dir, '.claude/skills/quebrada/SKILL.md'), '# sem frontmatter\n')
  mkdirSync(join(dir, '_modelo/.claude/skills/quebrada'), { recursive: true })
  writeFileSync(join(dir, '_modelo/.claude/skills/quebrada/SKILL.md'), '# sem frontmatter\n')
  const { falhas } = rodarGates(dir)
  assert.ok(falhas.some(f => f.gate === 2 && f.arquivo === '.claude/skills/quebrada/SKILL.md'))
  assert.ok(falhas.some(f => f.gate === 2 && f.arquivo === '_modelo/.claude/skills/quebrada/SKILL.md'))
  rmSync(dir, { recursive: true, force: true })
})

test('gate 3 pega arquivo obrigatorio faltando', () => {
  const dir = kitFalso()
  const { falhas } = rodarGates(dir)
  assert.ok(falhas.some(f => f.gate === 3 && /CLAUDE\.md/.test(f.detalhe)))
  rmSync(dir, { recursive: true, force: true })
})

test('manifesto exige os arquivos da pasta-mae e do _modelo', () => {
  const dir = kitFalso()
  const { falhas } = rodarGates(dir)
  assert.ok(falhas.some(f => f.gate === 3 && /RESPONDA-AQUI\.txt/.test(f.detalhe)), 'exige RESPONDA-AQUI.txt da pasta-mae')
  assert.ok(falhas.some(f => f.gate === 3 && /_modelo\/CLAUDE\.md/.test(f.detalhe)), 'exige CLAUDE.md do _modelo')
  rmSync(dir, { recursive: true, force: true })
})

// 5.92: o setup e o novo-projeto partidos leem referencias/ no ponto do ponteiro; zip sem uma delas
// deixa a IA sem o trecho. A lista sai do disco, entao referencia nova sem entrada no manifesto reprova.
test('manifesto exige cada referencia do setup e do novo-projeto', () => {
  const kit = fileURLToPath(new URL('..', import.meta.url))
  const refs = ['setup', 'novo-projeto'].flatMap(s => {
    const d = join(kit, '.claude', 'skills', s, 'referencias')
    return readdirSync(d).filter(f => f.endsWith('.md')).map(f => `.claude/skills/${s}/referencias/${f}`)
  })
  assert.ok(refs.length >= 15, `canario: ${refs.length} referencias achadas`)
  const dir = kitFalso()
  try {
    const { falhas } = rodarGates(dir)
    const faltando = new Set(falhas.filter(f => f.gate === 3).map(f => f.detalhe))
    assert.deepEqual(refs.filter(r => !faltando.has(`faltando: ${r}`)), [], 'referencia fora do manifesto')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 4 pega link interno quebrado', () => {
  const dir = kitFalso()
  writeFileSync(join(dir, 'README.md'), 'Veja [isso](docs/nao-existe.md).\n')
  const { falhas } = rodarGates(dir)
  assert.ok(falhas.some(f => f.gate === 4 && /nao-existe/.test(f.detalhe)))
  rmSync(dir, { recursive: true, force: true })
})

test('gate 5 exige guarda de git no hook', () => {
  const dir = kitFalso()
  mkdirSync(join(dir, '.claude'), { recursive: true })
  writeFileSync(join(dir, '.claude/settings.json'),
    JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: 'command', command: 'git push' }] }] } }))
  const { falhas } = rodarGates(dir)
  assert.ok(falhas.some(f => f.gate === 5))
  rmSync(dir, { recursive: true, force: true })
})

test('gate 5 tambem confere o settings.json do _modelo', () => {
  const dir = kitFalso()
  mkdirSync(join(dir, '_modelo/.claude'), { recursive: true })
  writeFileSync(join(dir, '_modelo/.claude/settings.json'),
    JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: 'command', command: 'git push' }] }] } }))
  const { falhas } = rodarGates(dir)
  assert.ok(falhas.some(f => f.gate === 5 && f.arquivo === '_modelo/.claude/settings.json'))
  rmSync(dir, { recursive: true, force: true })
})

// 5.52 (chat 3, Task 3c): o git do permissions.allow nao e hook; a guarda de repo/remote so se cobra no hook
test('gate 5 (5.52): o git do permissions.allow nao cobra guarda, o git do hook segue cobrando', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '.claude'), { recursive: true })
    const gravar = cfg => writeFileSync(join(dir, '.claude/settings.json'), JSON.stringify(cfg))
    // so a guarda do git: o Stop da pasta-mae sem o backup-pasta-mae.mjs (5.54, A1) e outra cobranca do Gate 5
    const doCinco = () => rodarGates(dir).falhas.filter(f => f.gate === 5 && f.arquivo === '.claude/settings.json' && f.detalhe === 'hook de git sem guarda de repo/remote')
    gravar({ permissions: { allow: ['Bash(git push *)'] }, hooks: { Stop: [{ hooks: [{ type: 'command', command: 'node x.mjs' }] }] } })
    assert.deepEqual(doCinco(), [])
    gravar({ permissions: { allow: ['Bash(git push *)'] }, hooks: { Stop: [{ hooks: [{ type: 'command', command: 'git push' }] }] } })
    assert.equal(doCinco().length, 1, 'canario: o git no hook sem guarda segue acusando')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 1 acusa a mesma cara de chave que o backup do aluno seguraria', () => {
  const dir = kitFalso()
  // montados por partes: escritos inteiros, este teste teria cara de chave
  const corpo = n => 'Ab1Cd2Ef3G'.repeat(Math.ceil(n / 10)).slice(0, n)
  try {
    writeFileSync(join(dir, 'nota.md'), 'solta ' + 'sk-' + corpo(33) + '\n')
    writeFileSync(join(dir, 'gh.md'), 'ok\n' + 'gh' + 'p_' + corpo(36) + '\n')
    writeFileSync(join(dir, 'ig.md'), 'token: ' + 'IGQV' + corpo(120) + '\n')
    writeFileSync(join(dir, 'limpo.md'), 'hash ' + 'a3f9'.repeat(16) + '\n')
    const { falhas } = rodarGates(dir, { proibidos: TERMOS })
    const g1 = falhas.filter(f => f.gate === 1).map(f => `${f.arquivo}: ${f.detalhe}`).sort()
    assert.deepEqual(g1, ['gh.md: cara de token do GitHub (linha 2)', 'ig.md: cara de token do Instagram (linha 1)', 'nota.md: cara de chave de API (linha 1)'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 3 exige o .gitattributes do _modelo (merge=union do auto-sync de equipe)', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo'), { recursive: true })
    const sem = rodarGates(dir).falhas.filter(f => f.gate === 3).map(f => f.detalhe)
    assert.ok(sem.includes('faltando: _modelo/.gitattributes'))
    writeFileSync(join(dir, '_modelo/.gitattributes'), '_memoria/decisoes.md merge=union\n')
    assert.ok(!rodarGates(dir).falhas.some(f => f.gate === 3 && f.detalhe === 'faltando: _modelo/.gitattributes'))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 5 so aceita o auto-sync.mjs chamado pelo Stop, nunca citado em outro evento', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/hooks'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/hooks/auto-sync.mjs'), "git(['rev-parse', '--git-dir']); git(['remote', 'get-url', 'origin'])\n")
    const cmd = 'node "${CLAUDE_PROJECT_DIR}/.claude/hooks/auto-sync.mjs"'
    writeFileSync(join(dir, '_modelo/.claude/settings.json'), JSON.stringify({ hooks: { PreToolUse: [{ hooks: [{ type: 'command', command: cmd }] }] } }))
    assert.ok(rodarGates(dir).falhas.some(f => f.gate === 5 && /Stop do _modelo sem/.test(f.detalhe)))
    writeFileSync(join(dir, '_modelo/.claude/settings.json'), JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: 'command', command: cmd }] }] } }))
    // 5.54 (C1): o aviso-fechamento tem teste proprio
    assert.ok(!rodarGates(dir).falhas.some(f => f.gate === 5 && !/aviso-fechamento/.test(f.detalhe)))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate que nao rodou inteiro vem em naoRodou, e a linha de comando nunca diz ok calado', () => {
  const dir = kitFalso()
  try {
    const { naoRodou } = rodarGates(dir, { proibidos: [] })
    assert.deepEqual(naoRodou.map(n => n.gate).sort(), [1, 7])
    assert.ok(naoRodou.find(n => n.gate === 1).parcial)
    const cli = spawnSync(process.execPath, [fileURLToPath(new URL('./verificar-kit.mjs', import.meta.url)), dir], { encoding: 'utf8' })
    assert.match(cli.stdout, /n\/a +Gate 7: Empacotamento do zip: sem zip ao lado do kit/)
    assert.match(cli.stdout, /\nResultado: \d+ verdes, \d+ com falha, \d+ sem rodar inteiro/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// a ponte .agents/skills e a pasta-mae atras de link chamam o script por um caminho que nao e
// o real; a guarda velha comparava o real com o argv cru, nao rodava nada e saia 0 calada
test('chamado por juncao, o verificador roda igual', () => {
  const dir = kitFalso()
  try {
    symlinkSync(dirname(fileURLToPath(import.meta.url)), join(dir, 'atalho'), 'junction')
    const cli = spawnSync(process.execPath, [join(dir, 'atalho', 'verificar-kit.mjs'), join(dir, '.claude')], { encoding: 'utf8' })
    assert.match(cli.stdout, /\nResultado: \d+ verdes/, `saida vazia pela juncao (status ${cli.status}): ${cli.stderr}`)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 6 acusa caminho windows chumbado dentro de _modelo', () => {
  const dir = kitFalso()
  mkdirSync(join(dir, '_modelo'), { recursive: true })
  writeFileSync(join(dir, '_modelo/x.md'), 'O caminho fica em C:\\Users\\fulano\\dados\n')
  writeFileSync(join(dir, '_modelo/y.mjs'), 'exec("schtasks /create ...")\n')
  const { falhas } = rodarGates(dir)
  assert.ok(falhas.some(f => f.gate === 6 && f.arquivo === '_modelo/x.md'))
  assert.ok(falhas.some(f => f.gate === 6 && f.arquivo === '_modelo/y.mjs'))
  rmSync(dir, { recursive: true, force: true })
})

test('gate 6 pega drive minusculo (case-insensitive) e caminho com barra normal', () => {
  const dir = kitFalso()
  mkdirSync(join(dir, '_modelo'), { recursive: true })
  writeFileSync(join(dir, '_modelo/minusculo.md'), 'o caminho fica em c:\\users\\x\n')
  writeFileSync(join(dir, '_modelo/barra.md'), 'o caminho fica em C:/Users/x\n')
  const { falhas } = rodarGates(dir)
  assert.ok(falhas.some(f => f.gate === 6 && f.arquivo === '_modelo/minusculo.md'), 'drive minusculo tambem acusa')
  assert.ok(falhas.some(f => f.gate === 6 && f.arquivo === '_modelo/barra.md'), 'caminho com barra normal tambem acusa')
  rmSync(dir, { recursive: true, force: true })
})

test('gate 6 ignora doc que ensina os dois sistemas', () => {
  const dir = kitFalso()
  mkdirSync(join(dir, 'docs'), { recursive: true })
  mkdirSync(join(dir, '_ferramentas/lib'), { recursive: true })
  writeFileSync(join(dir, 'docs/robo.md'), 'Agende via Task Scheduler (Windows) ou launchd (Mac).\n')
  writeFileSync(join(dir, '_ferramentas/lib/README.md'), 'Task Scheduler (Windows) ou launchd (Mac) fazem o agendamento.\n')
  const { falhas } = rodarGates(dir)
  assert.ok(!falhas.some(f => f.gate === 6), 'docs/ e _ferramentas/lib/ ficam fora do escopo do gate 6')
  rmSync(dir, { recursive: true, force: true })
})

test('gate 6 ignora linha windows quando ensina os dois sistemas mesmo dentro do escopo verificado', () => {
  const dir = kitFalso()
  mkdirSync(join(dir, '_modelo/.claude/skills/agendar'), { recursive: true })
  writeFileSync(join(dir, '_modelo/.claude/skills/agendar/SKILL.md'),
    '---\nname: agendar\ndescription: Agenda o robo.\n---\n\nAgende via Task Scheduler (Windows) ou launchd (Mac).\n')
  const { falhas } = rodarGates(dir)
  assert.ok(!falhas.some(f => f.gate === 6), 'linha que ensina os dois sistemas nao falha mesmo dentro do _modelo/.claude')
  rmSync(dir, { recursive: true, force: true })
})

test('gate 3 exige AGENTS.md na pasta-mae e no _modelo', () => {
  const dir = kitFalso()
  const { falhas } = rodarGates(dir)
  assert.ok(falhas.some(f => f.gate === 3 && /faltando: AGENTS\.md/.test(f.detalhe)), 'exige AGENTS.md da pasta-mae')
  assert.ok(falhas.some(f => f.gate === 3 && /faltando: _modelo\/AGENTS\.md/.test(f.detalhe)), 'exige AGENTS.md do _modelo')
  rmSync(dir, { recursive: true, force: true })
})

test('AGENTS.md deixa de ser arquivo proibido', () => {
  const dir = kitFalso()
  writeFileSync(join(dir, 'AGENTS.md'), '# Conteudo real\n')
  const { falhas } = rodarGates(dir)
  assert.ok(!falhas.some(f => f.arquivo === 'AGENTS.md' && /arquivo proibido/.test(f.detalhe)), 'AGENTS.md nao e mais banido')
  rmSync(dir, { recursive: true, force: true })
})

test('CLAUDE.md tem que ser so o ponteiro @AGENTS.md', () => {
  const dir = kitFalso()
  writeFileSync(join(dir, 'AGENTS.md'), '# Conteudo real\n')
  writeFileSync(join(dir, 'CLAUDE.md'), '# Ainda tem conteudo velho aqui\n')
  mkdirSync(join(dir, '_modelo'), { recursive: true })
  writeFileSync(join(dir, '_modelo/AGENTS.md'), '# Conteudo real do modelo\n')
  writeFileSync(join(dir, '_modelo/CLAUDE.md'), '@AGENTS.md\n')
  const { falhas } = rodarGates(dir)
  assert.ok(falhas.some(f => f.arquivo === 'CLAUDE.md' && /so o ponteiro @AGENTS\.md/.test(f.detalhe)), 'CLAUDE.md com conteudo velho falha')
  assert.ok(!falhas.some(f => f.arquivo === '_modelo/CLAUDE.md' && /ponteiro/.test(f.detalhe)), 'CLAUDE.md so com @AGENTS.md passa')
  rmSync(dir, { recursive: true, force: true })
})

test('CLAUDE.md ponteiro tolera espaco em volta e comentario html, mas nao texto extra', () => {
  const dir = kitFalso()
  writeFileSync(join(dir, 'CLAUDE.md'), '  \n@AGENTS.md\n\n')
  mkdirSync(join(dir, '_modelo'), { recursive: true })
  writeFileSync(join(dir, '_modelo/CLAUDE.md'), '<!-- ponteiro -->\n@AGENTS.md\n')
  const { falhas } = rodarGates(dir)
  assert.ok(!falhas.some(f => f.arquivo === 'CLAUDE.md' && /ponteiro/.test(f.detalhe)), 'espaco em volta nao quebra o ponteiro')
  assert.ok(!falhas.some(f => f.arquivo === '_modelo/CLAUDE.md' && /ponteiro/.test(f.detalhe)), 'comentario html acima do ponteiro nao quebra')
  rmSync(dir, { recursive: true, force: true })
})

test('.agents continua banido mesmo com o padrao AGENTS.md liberado', () => {
  const dir = kitFalso()
  mkdirSync(join(dir, '.agents/skills'), { recursive: true })
  writeFileSync(join(dir, '.agents/skills/x.md'), '# ponte\n')
  const { falhas } = rodarGates(dir)
  // com .claude/skills ao lado, o x.md e entrada sem par da copia: uma linha so, com o detalhe dela (5.24)
  assert.ok(falhas.some(f => f.gate === 1 && f.arquivo === '.agents/skills/x.md' && /pasta proibida: \.agents|skill so na ponte/.test(f.detalhe)), '.agents/skills continua banido no kit versionado')
  rmSync(dir, { recursive: true, force: true })
})

test('gate exige .agents/ no .gitignore da pasta-mae e do _modelo', () => {
  const dir = kitFalso()
  writeFileSync(join(dir, '.gitignore'), '.env\nnode_modules/\n')
  mkdirSync(join(dir, '_modelo'), { recursive: true })
  writeFileSync(join(dir, '_modelo/.gitignore'), '.env\n')
  const { falhas } = rodarGates(dir)
  assert.ok(falhas.some(f => f.arquivo === '.gitignore' && /\.agents\//.test(f.detalhe)), '.gitignore da pasta-mae sem .agents/ falha')
  assert.ok(falhas.some(f => f.arquivo === '_modelo/.gitignore' && /\.agents\//.test(f.detalhe)), '.gitignore do _modelo sem .agents/ falha')
  rmSync(dir, { recursive: true, force: true })
})

test('gate passa quando os .gitignore ja tem a linha .agents/', () => {
  const dir = kitFalso()
  writeFileSync(join(dir, '.gitignore'), '.env\n.agents/\n')
  mkdirSync(join(dir, '_modelo'), { recursive: true })
  writeFileSync(join(dir, '_modelo/.gitignore'), '.env\n.agents/\n')
  const { falhas } = rodarGates(dir)
  assert.ok(!falhas.some(f => /\.agents\//.test(f.detalhe)), '.gitignore com .agents/ passa nos dois')
  rmSync(dir, { recursive: true, force: true })
})

// 5.54 A4: o Worktree da aba Code do app grava a copia em <pasta>/.claude/worktrees/, e o
// !*.md dos dois .gitignore levaria essa copia inteira pro backup
test('gate 3 exige .claude/worktrees/ no .gitignore da pasta-mae e do _modelo', () => {
  const dir = kitFalso()
  try {
    writeFileSync(join(dir, '.gitignore'), '.env\r\n.agents/\r\n.secrets/\r\nsecrets/\r\n')
    mkdirSync(join(dir, '_modelo'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.gitignore'), '.env\n.agents/\n.secrets/\nsecrets/\n')
    const sem = rodarGates(dir).falhas.filter(f => f.gate === 3 && /\.gitignore precisa/.test(f.detalhe))
    assert.ok(sem.length > 0, 'canario: o gate 3 achou falha de .gitignore')
    assert.deepEqual(sem.map(f => `${f.arquivo}: ${f.detalhe}`).sort(), [
      '.gitignore: .gitignore precisa da linha .claude/worktrees/',
      '_modelo/.gitignore: .gitignore precisa da linha .claude/worktrees/',
    ])
    writeFileSync(join(dir, '.gitignore'), '.env\r\n.agents/\r\n.claude/worktrees/\r\n.secrets/\r\nsecrets/\r\n')
    writeFileSync(join(dir, '_modelo/.gitignore'), '.env\n.agents/\n.claude/worktrees/\n.secrets/\nsecrets/\n')
    const com = rodarGates(dir).falhas.filter(f => f.gate === 3 && /\.gitignore precisa/.test(f.detalhe))
    assert.deepEqual(com, [], 'com a linha (CRLF e LF) o gate 3 fica quieto nos dois')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('gate 3 exige .secrets/ e secrets/ no .gitignore do _modelo', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.gitignore'), '.env\n.agents/\n')
    const sem = rodarGates(dir).falhas.filter(f => f.gate === 3 && f.arquivo === '_modelo/.gitignore')
    assert.ok(sem.some(f => /\.secrets\//.test(f.detalhe)), '_modelo/.gitignore sem .secrets/ falha')
    writeFileSync(join(dir, '_modelo/.gitignore'), '.env\r\n.agents/\r\n.claude/worktrees/\r\n.secrets/\r\n')
    const soPonto = rodarGates(dir).falhas.filter(f => f.gate === 3 && f.arquivo === '_modelo/.gitignore')
    assert.deepEqual(soPonto.map(f => f.detalhe), ['.gitignore precisa da linha secrets/'],
      'so com .secrets/ o gate 3 cobra a secrets/ sem ponto')
    writeFileSync(join(dir, '_modelo/.gitignore'), '.env\r\n.agents/\r\n.claude/worktrees/\r\n.secrets/\r\nsecrets/\r\n')
    const com = rodarGates(dir).falhas.filter(f => f.gate === 3 && f.arquivo === '_modelo/.gitignore')
    assert.deepEqual(com, [], 'com .secrets/ e secrets/ (CRLF) o gate 3 fica quieto no _modelo/.gitignore')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('entrada pasta-secrets-protegida procura chave versionada em qualquer profundidade', () => {
  const txt = readFileSync(fileURLToPath(new URL('./mudancas.md', import.meta.url)), 'utf8')
  const ini = txt.indexOf('## pasta-secrets-protegida')
  assert.ok(ini >= 0, 'canario: a entrada existe')
  const resto = txt.slice(ini + 3)
  const fim = resto.indexOf('\n## ')
  const entrada = fim < 0 ? resto : resto.slice(0, fim)
  const aplicar = entrada.split(/\r?\n/).find(l => l.startsWith('**Como aplicar:**')) || ''
  const testar = entrada.split(/\r?\n/).find(l => l.startsWith('**Como testar:**')) || ''
  assert.ok(aplicar && testar, 'canario: a entrada tem Como aplicar e Como testar')
  for (const l of [aplicar, testar]) {
    assert.match(l, /git ls-files -ci --exclude-standard/)
    assert.doesNotMatch(l, /git ls-files \.secrets secrets/)
  }
})

test('entrada estilo-do-anuncio junta no bloco estilo-anuncio que ja existe', () => {
  const txt = readFileSync(fileURLToPath(new URL('./mudancas.md', import.meta.url)), 'utf8')
  const ini = txt.indexOf('## estilo-do-anuncio')
  assert.ok(ini >= 0, 'canario: a entrada existe')
  const resto = txt.slice(ini + 3)
  const fim = resto.indexOf('\n## ')
  const entrada = fim < 0 ? resto : resto.slice(0, fim)
  const aplicar = entrada.split(/\r?\n/).find(l => l.startsWith('**Como aplicar:**')) || ''
  assert.ok(aplicar, 'canario: a entrada tem Como aplicar')
  assert.match(aplicar, /se o bloco `estilo-anuncio` já existe/)
  assert.match(aplicar, /dentro dele/)
  assert.match(aplicar, /nunca um segundo bloco/)
})

test('entrada estilo-do-anuncio so afeta projeto com a skill gerar-imagens', () => {
  const txt = readFileSync(fileURLToPath(new URL('./mudancas.md', import.meta.url)), 'utf8')
  const ini = txt.indexOf('## estilo-do-anuncio')
  assert.ok(ini >= 0, 'canario: a entrada existe')
  const resto = txt.slice(ini + 3)
  const fim = resto.indexOf('\n## ')
  const entrada = fim < 0 ? resto : resto.slice(0, fim)
  const afeta = entrada.split(/\r?\n/).find(l => l.startsWith('**Te afeta se:**')) || ''
  assert.ok(afeta, 'canario: a entrada tem Te afeta se')
  // a skill vem antes dos dois bracos, senao o braco do guia vale pra projeto sem o pacote
  const ou = afeta.indexOf(' ou ')
  assert.ok(ou > 0, 'canario: o Te afeta se tem os dois bracos')
  assert.match(afeta.slice(0, ou), /o projeto tem `\.claude\/skills\/gerar-imagens\/` e:/)
  assert.match(afeta.slice(ou), /## Estilo por categoria/)
})

test('gate 3 exige .secrets/ e secrets/ no .gitignore da pasta-mae', () => {
  const dir = kitFalso()
  try {
    writeFileSync(join(dir, '.gitignore'), '*\r\n!*.json\r\n.agents/\r\n.claude/worktrees/\r\n')
    const sem = rodarGates(dir).falhas.filter(f => f.gate === 3 && f.arquivo === '.gitignore')
    assert.ok(sem.length > 0, 'canario: o gate 3 achou falha na pasta-mae')
    assert.deepEqual(sem.map(f => f.detalhe).sort(),
      ['.gitignore precisa da linha .secrets/', '.gitignore precisa da linha secrets/'])
    writeFileSync(join(dir, '.gitignore'), GITIGNORE_MAE)
    const com = rodarGates(dir).falhas.filter(f => f.gate === 3 && f.arquivo === '.gitignore')
    assert.deepEqual(com, [], 'o .gitignore real da pasta-mae passa no gate 3')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('gate 6 isenta a skill otimizar-pc (declaradamente so Windows), mas continua acusando fora dela', () => {
  const dir = kitFalso()
  mkdirSync(join(dir, '_modelo/.claude/skills/otimizar-pc'), { recursive: true })
  writeFileSync(join(dir, '_modelo/.claude/skills/otimizar-pc/SKILL.md'),
    '---\nname: otimizar-pc\ndescription: Faxina do PC (Windows).\n---\n\nO caminho fica em C:\\Users\\fulano\\dados\n')
  mkdirSync(join(dir, '_modelo/.claude/skills/otimizar-pc/scripts'), { recursive: true })
  writeFileSync(join(dir, '_modelo/.claude/skills/otimizar-pc/scripts/x.mjs'), 'const p = "C:\\Users\\fulano\\dados";\n')
  mkdirSync(join(dir, '_modelo/.claude/skills/outra'), { recursive: true })
  writeFileSync(join(dir, '_modelo/.claude/skills/outra/SKILL.md'),
    '---\nname: outra\ndescription: Outra skill.\n---\n\nO caminho fica em C:\\Users\\fulano\\dados\n')
  const { falhas } = rodarGates(dir)
  assert.ok(!falhas.some(f => f.gate === 6 && f.arquivo.includes('/otimizar-pc/')), 'otimizar-pc e isenta do gate 6 por ser so Windows')
  assert.ok(falhas.some(f => f.gate === 6 && f.arquivo === '_modelo/.claude/skills/outra/SKILL.md'), 'outra skill continua acusada normalmente')
  rmSync(dir, { recursive: true, force: true })
})

// zip minimo em memoria: um local file header + um central directory header + EOCD,
// com o separador de caminho escolhido pelo teste
// (uma entrada por nome; aceita um nome so ou uma lista)
function zipFalso(nomesEntrada) {
  const nomes = [].concat(nomesEntrada).map(n => Buffer.from(n, 'utf8'))
  const locais = nomes.map(nome => Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(22),
    Buffer.from([nome.length, 0, 0, 0]), nome,
  ]))
  const centrais = nomes.map(nome => Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x01, 0x02]), Buffer.alloc(24),
    Buffer.from([nome.length, 0]), Buffer.alloc(16), nome,
  ]))
  const eocd = Buffer.concat([Buffer.from([0x50, 0x4b, 0x05, 0x06]), Buffer.alloc(18)])
  return Buffer.concat([...locais, ...centrais, eocd])
}

// formato desde a 5.8: o conteudo do kit direto na raiz do zip
const NA_RAIZ = ['COMECE-AQUI.md', '.claude/', '.claude/skills/setup/SKILL.md', '_modelo/AGENTS.md', 'VERSAO']

// BS e a barra invertida, montada por codigo de proposito: escrita literal no fonte,
// ela some numa camada de escape e o zip "quebrado" do teste nasce intacto (ja aconteceu).
const BS = String.fromCharCode(92)

// Os zips de teste moram na pasta pai do kit falso, que e o temp do sistema, compartilhado
// entre os testes. Por isso todo teste daqui limpa no finally: um assert que falha sem limpar
// deixa zip orfao e derruba o teste seguinte por um motivo que nao e dele.
function comZips(arquivos, fn) {
  const dir = kitFalso()
  const caminhos = Object.entries(arquivos).map(([nome, entrada]) => {
    const p = join(dir, '..', nome)
    writeFileSync(p, zipFalso(entrada))
    return p
  })
  try { fn(dir) } finally {
    for (const p of caminhos) rmSync(p, { force: true })
    rmSync(dir, { recursive: true, force: true })
  }
}

test('gate 7 acusa zip com barra invertida no caminho (Compress-Archive)', () => {
  comZips({ 'SabinOS-Sistema.zip': ['COMECE-AQUI.md', '_modelo' + BS + 'AGENTS.md'] }, (dir) => {
    const g7 = rodarGates(dir).falhas.filter(f => f.gate === 7)
    assert.ok(g7.some(f => /no caminho/.test(f.detalhe)), 'zip com barra invertida tem que falhar o gate 7')
  })
})

test('gate 7 aceita o SabinOS-Sistema.zip com o kit na raiz e nao roda sem zip', () => {
  comZips({ 'SabinOS-Sistema.zip': NA_RAIZ }, (dir) => {
    const r = rodarGates(dir)
    assert.ok(!r.falhas.some(f => f.gate === 7), 'zip no formato certo passa o gate 7: ' + JSON.stringify(r.falhas.filter(f => f.gate === 7)))
    assert.ok(!r.naoRodou.some(n => n.gate === 7), 'com o zip ao lado o gate 7 roda')
  })
  const dir = kitFalso()
  try {
    const { falhas, naoRodou } = rodarGates(dir)
    assert.ok(!falhas.some(f => f.gate === 7), 'sem zip o gate 7 nao acusa nada')
    assert.ok(naoRodou.some(n => n.gate === 7), 'sem zip o gate 7 diz que nao rodou')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 7 reprova pasta dupla: tudo dentro de uma pasta de topo (o zip ate a 5.7)', () => {
  comZips({ 'SabinOS-Sistema.zip': NA_RAIZ.map(n => 'SabinOS-Sistema/' + n) }, (dir) => {
    const g7 = rodarGates(dir).falhas.filter(f => f.gate === 7)
    assert.ok(g7.some(f => /pasta dupla/.test(f.detalhe) && /SabinOS-Sistema[/]/.test(f.detalhe)), JSON.stringify(g7))
  })
  // a entrada da propria pasta de topo tambem conta como dentro dela
  comZips({ 'SabinOS-Sistema.zip': ['kit/', ...NA_RAIZ.map(n => 'kit/' + n)] }, (dir) => {
    assert.ok(rodarGates(dir).falhas.some(f => f.gate === 7 && /pasta dupla/.test(f.detalhe)))
  })
})

test('gate 7 exige o COMECE-AQUI.md na raiz do zip', () => {
  comZips({ 'SabinOS-Sistema.zip': NA_RAIZ.filter(n => n !== 'COMECE-AQUI.md').concat('_modelo/COMECE-AQUI.md') }, (dir) => {
    const g7 = rodarGates(dir).falhas.filter(f => f.gate === 7)
    assert.ok(g7.some(f => /sem COMECE-AQUI[.]md na raiz/.test(f.detalhe)), JSON.stringify(g7))
  })
})

test('gate 7 acusa zip com versao no nome junto do novo, e sem o novo nao roda', () => {
  // o antigo com o formato velho: conferir ele daria a falha errada; quem vale e o novo
  comZips({ 'SabinOS-Sistema.zip': NA_RAIZ, 'SabinOS-Sistema-5.7.zip': 'SabinOS-Sistema/COMECE-AQUI.md' }, (dir) => {
    const g7 = rodarGates(dir).falhas.filter(f => f.gate === 7)
    assert.ok(g7.some(f => /zip antigo junto/.test(f.detalhe) && /SabinOS-Sistema-5[.]7[.]zip/.test(f.detalhe)), JSON.stringify(g7))
    assert.ok(g7.every(f => f.arquivo === 'SabinOS-Sistema.zip'), 'as falhas apontam o zip novo')
    assert.ok(!g7.some(f => /pasta dupla/.test(f.detalhe)), 'o antigo nao foi lido como o zip a distribuir')
  })
  comZips({ 'SabinOS-Sistema-5.7.zip': 'SabinOS-Sistema/COMECE-AQUI.md' }, (dir) => {
    const r = rodarGates(dir)
    assert.ok(!r.falhas.some(f => f.gate === 7))
    assert.ok(r.naoRodou.some(n => n.gate === 7 && /formato antigo/.test(n.motivo)), JSON.stringify(r.naoRodou))
  })
})

test('gate 1 pega termo com espaco e em caixa mista (como marca de outro kit)', () => {
  const dir = kitFalso()
  try {
    writeFileSync(join(dir, 'a.md'), '# Minha Loja, Termo Com Espaco Exemplo\n')
    const { falhas } = rodarGates(dir, { proibidos: ['termo com espaco exemplo'] })
    assert.ok(falhas.some(f => f.gate === 1 && f.arquivo.endsWith('a.md') && /termo com espaco exemplo/.test(f.detalhe)))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// ---------------------------------------------------------------------------
// Gate 8: skill de trafego instalada sem regua declarada
// ---------------------------------------------------------------------------

test('gate 8 acusa skill de trafego instalada sem regua declarada', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/skills/trafego'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/skills/trafego/SKILL.md'),
      '---\nname: trafego\ndescription: Cuida do trafego pago.\n---\n\n# /trafego\n')
    const { falhas } = rodarGates(dir)
    assert.ok(
      falhas.some(f => f.gate === 8 &&
        f.arquivo === '_modelo/.claude/skills/trafego/SKILL.md' &&
        f.detalhe === 'skill de trafego sem regua declarada'),
      'skill sem _contexto/trafego.md e sem referencias/regua-exemplo.md tem que falhar')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 8 aceita regua-exemplo no _modelo e regua real no projeto', () => {
  const dir = kitFalso()
  try {
    // no _modelo a skill nasce sem regua de proposito (a regua nasce na entrevista);
    // o regua-exemplo.md e a prova de que o caminho existe
    mkdirSync(join(dir, '_modelo/.claude/skills/trafego/referencias'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/skills/trafego/SKILL.md'),
      '---\nname: trafego\ndescription: Cuida do trafego pago.\n---\n\n# /trafego\n')
    writeFileSync(join(dir, '_modelo/.claude/skills/trafego/referencias/regua-exemplo.md'),
      '# Regua de exemplo\n')
    // num projeto de verdade vale a regua preenchida no _contexto/
    mkdirSync(join(dir, '.claude/skills/trafego'), { recursive: true })
    writeFileSync(join(dir, '.claude/skills/trafego/SKILL.md'),
      '---\nname: trafego\ndescription: Cuida do trafego pago.\n---\n\n# /trafego\n')
    mkdirSync(join(dir, '_contexto'), { recursive: true })
    writeFileSync(join(dir, '_contexto/trafego.md'), '# Regua do negocio\n')
    // canario: uma terceira instalacao, essa sem nada, tem que continuar vermelha.
    // Sem ela este teste ficaria verde tambem no dia em que o gate parasse de rodar.
    mkdirSync(join(dir, 'projeto-b/.claude/skills/trafego'), { recursive: true })
    writeFileSync(join(dir, 'projeto-b/.claude/skills/trafego/SKILL.md'),
      '---\nname: trafego\ndescription: Cuida do trafego pago.\n---\n\n# /trafego\n')
    const { falhas } = rodarGates(dir)
    const daRegua = falhas.filter(f => f.detalhe === 'skill de trafego sem regua declarada')
    assert.equal(daRegua.length, 1, 'so a instalacao sem regua nenhuma pode falhar')
    assert.equal(daRegua[0].arquivo, 'projeto-b/.claude/skills/trafego/SKILL.md')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 3 exige os arquivos da skill de trafego do _modelo', () => {
  const dir = kitFalso()
  try {
    const { falhas } = rodarGates(dir)
    for (const alvo of ['SKILL.md', 'referencias/metodo.md', 'referencias/regua-exemplo.md',
      'scripts/regua.mjs', 'scripts/faixas.mjs']) {
      const rel = '_modelo/.claude/skills/trafego/' + alvo
      assert.ok(falhas.some(f => f.gate === 3 && f.detalhe === `faltando: ${rel}`),
        `o manifesto tem que exigir ${rel}`)
    }
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// CR montado por codigo: escrito literal aqui no fonte ele some numa camada de escape
// e o arquivo "torto" do teste nasce reto, dando verde sem ter testado nada.
const CR = String.fromCharCode(13)

test('gate 6 reprova .mjs com shebang terminando em CR', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/skills/x/scripts'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/skills/x/scripts/torto.mjs'),
      `#!/usr/bin/env node${CR}\nexport const x = 1\n`)
    writeFileSync(join(dir, '_modelo/.claude/skills/x/scripts/reto.mjs'),
      '#!/usr/bin/env node\nexport const x = 1\n')
    // sem shebang, CRLF no corpo nao interessa ao gate: o risco e so a primeira linha
    writeFileSync(join(dir, '_modelo/.claude/skills/x/scripts/sem-shebang.mjs'),
      `export const x = 1${CR}\n`)
    const { falhas } = rodarGates(dir)
    const doShebang = falhas.filter(f => /shebang/.test(f.detalhe))
    assert.equal(doShebang.length, 1, 'so o arquivo de shebang torto pode falhar')
    assert.equal(doShebang[0].gate, 6)
    assert.ok(doShebang[0].arquivo.endsWith('torto.mjs'), 'a falha tem que apontar o torto.mjs')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// ---------------------------------------------------------------------------
// Gate 9: travas de seguranca do settings.json
// ---------------------------------------------------------------------------

// rodada 5.28: a trava do MCP vai nos dois settings
const BLOCO_MCP = { matcher: 'mcp__.*', hooks: [{ type: 'command', command: 'node barrar-mcp.mjs', onFailure: 'block' }] }
// 5.76 (bloco D, decisoes 12 e 13): os dois blocos da barrar-perigoso levam onFailure block e timeout, e o da edicao
// confere o autonomia.md
const BLOCO_PERIGOSO = { matcher: 'Bash|PowerShell|Monitor', hooks: [{ type: 'command', command: 'node barrar-perigoso.mjs', onFailure: 'block', timeout: 40 }] }
const BLOCO_EDICAO = { matcher: 'Edit|Write|MultiEdit', hooks: [{ type: 'command', command: 'node barrar-perigoso.mjs --edicao', onFailure: 'block', timeout: 40 }] }

// 5.49 (bloco B, 2026-11-03, blocos 1, 2 e 11): sairam os testes que cobravam o deny de leitura
// (.env, pastas de chave e de sessao na forma ./ e **/, perfil do Chrome, run_code_unsafe) e o SessionStart
// da anotacao do navegador; este prova que o gate nao cobra mais nenhum dos dois
test('gate 9 aceita os dois settings sem deny e sem SessionStart, so com as travas no PreToolUse', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/hooks'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/hooks/barrar-perigoso.mjs'), 'export function ehPerigoso() { return null }\n')
    // 5.52 (chat 3, Task 3c): o _modelo traz o ask e o allow da lista fechada; a pasta-mae, nenhum permissions
    const permissoes = rel => (rel.startsWith('_modelo') ? { permissions: PERMISSOES_DO_KIT } : {})
    for (const rel of ['.claude', '_modelo/.claude']) {
      mkdirSync(join(dir, rel), { recursive: true })
      writeFileSync(join(dir, rel, 'settings.json'), JSON.stringify({ ...permissoes(rel), hooks: { PreToolUse: [BLOCO_PERIGOSO, BLOCO_EDICAO, BLOCO_MCP] } }))
    }
    const doNove = rodarGates(dir).falhas.filter(f => f.gate === 9 && /settings\.json$/.test(f.arquivo))
    assert.deepEqual(doNove, [])
    // canario: o mesmo kit sem a trava do mcp acusa, entao o gate rodou nos dois
    for (const rel of ['.claude', '_modelo/.claude'])
      writeFileSync(join(dir, rel, 'settings.json'), JSON.stringify({ ...permissoes(rel), hooks: { PreToolUse: [BLOCO_PERIGOSO, BLOCO_EDICAO] } }))
    const sem = rodarGates(dir).falhas.filter(f => f.gate === 9 && /settings\.json$/.test(f.arquivo)).map(f => f.arquivo).sort()
    assert.deepEqual(sem, ['.claude/settings.json', '_modelo/.claude/settings.json'])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// 5.54 (C1): o SessionStart do _modelo volta, com um bloco so, o do aviso-fechamento (sem a trava do mcp)
test('gate 9 nao cobra o deny do kit de verdade; SessionStart so o do aviso no _modelo e o dos pedidos na pasta-mae', () => {
  for (const rel of ['../.claude/settings.json', '../_modelo/.claude/settings.json']) {
    const cfg = JSON.parse(readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8'))
    assert.ok(cfg.hooks?.PreToolUse?.length > 0, `canario: ${rel} foi lido`)
    // 5.52 (chat 3, Task 3c): o deny segue fora; o _modelo ganhou o ask e o allow da lista fechada, a pasta-mae nada
    assert.equal(cfg.permissions?.deny, undefined, `${rel}: o deny saiu`)
    assert.deepEqual(cfg.permissions, rel.includes('_modelo') ? PERMISSOES_DO_KIT : undefined, `${rel}: permissions`)
    if (rel.includes('_modelo')) {
      const blocos = cfg.hooks.SessionStart
      assert.ok(Array.isArray(blocos) && blocos.length === 1, `${rel}: um bloco SessionStart`)
      const comandos = blocos[0].hooks.map(h => h.command)
      assert.ok(comandos.some(c => c.includes('aviso-fechamento.mjs')), `${rel}: chama o aviso-fechamento`)
      assert.equal(comandos.some(c => c.includes('barrar-mcp')), false, `${rel}: citaMcp falso`)
      // 5.105: a pasta-mae ganhou um bloco so, o que devolve os pedidos depois do resumo
    } else assert.deepEqual(cfg.hooks.SessionStart, [{ matcher: 'compact', hooks: [{ type: 'command', command: 'node "${CLAUDE_PROJECT_DIR}/_modelo/.claude/hooks/pedidos-conversa.mjs"' }] }], `${rel}: na pasta-mae so o dos pedidos`)
  }
})

// 5.54 (C1): o SessionStart e o PreCompact do _modelo chamam o aviso-fechamento, que tem de existir
test('gate 5 cobra o aviso-fechamento.mjs no SessionStart e no PreCompact do _modelo', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/hooks'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/hooks/auto-sync.mjs'), "git(dir, ['rev-parse', '--git-dir']); git(dir, ['remote', 'get-url', 'origin'])\n")
    const bloco = c => [{ hooks: [{ type: 'command', command: c }] }]
    const sync = 'node "${CLAUDE_PROJECT_DIR}/.claude/hooks/auto-sync.mjs"'
    const aviso = 'node "${CLAUDE_PROJECT_DIR}/.claude/hooks/aviso-fechamento.mjs"'
    const gravar = hooks => writeFileSync(join(dir, '_modelo/.claude/settings.json'), JSON.stringify({ hooks }))
    const g5 = () => rodarGates(dir, { proibidos: [] }).falhas.filter(f => f.gate === 5).map(f => f.detalhe).sort()
    gravar({ Stop: bloco(sync) })
    assert.deepEqual(g5(), ['PreCompact do _modelo sem o aviso-fechamento.mjs', 'SessionStart do _modelo sem o aviso-fechamento.mjs'])
    gravar({ Stop: bloco(sync), SessionStart: bloco(aviso), PreCompact: bloco(aviso) })
    assert.deepEqual(g5(), ['settings.json chama o aviso-fechamento.mjs, que nao existe'])
    writeFileSync(join(dir, '_modelo/.claude/hooks/aviso-fechamento.mjs'), 'export const MARCA = 1\n')
    assert.deepEqual(g5(), [])
    gravar({ Stop: bloco(sync), SessionStart: bloco(aviso), PreToolUse: bloco(aviso) })
    assert.deepEqual(g5(), ['PreCompact do _modelo sem o aviso-fechamento.mjs'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// 5.52 (chat 3, Task 3c, decisoes 2 e 18): o Gate 9 cobra a lista fechada no _modelo e recusa o que solta tudo
test('gate 9 (5.52): cobra o ask e o allow da lista fechada no _modelo e recusa Bash, Bash(*), mcp__ e bypassPermissions', () => {
  // 5.76 (bloco D, decisao 14): o ask saiu da lista fechada, e regra ask no _modelo reprova
  assert.ok(PERMISSOES_DO_KIT.allow.length >= 10 && PERMISSOES_DO_KIT.ask === undefined, 'canario: a lista fechada nao veio vazia e nao tem ask')
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/hooks'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/hooks/barrar-perigoso.mjs'), 'export function ehPerigoso() { return null }\n')
    mkdirSync(join(dir, '.claude'), { recursive: true })
    const gravar = (rel, extra) => writeFileSync(join(dir, rel), JSON.stringify({ ...extra, hooks: { PreToolUse: [BLOCO_PERIGOSO, BLOCO_EDICAO, BLOCO_MCP] } }))
    const doNove = rel => rodarGates(dir).falhas.filter(f => f.gate === 9 && f.arquivo === rel).map(f => f.detalhe)
    const M = '_modelo/.claude/settings.json'
    gravar('.claude/settings.json', {})
    gravar(M, { permissions: PERMISSOES_DO_KIT })
    assert.deepEqual(doNove(M), [], 'canario: a lista certa passa')
    gravar(M, {})
    const sem = doNove(M)
    assert.equal(sem.filter(d => d.startsWith('permissions.allow sem a regra')).length, PERMISSOES_DO_KIT.allow.length)
    gravar(M, { permissions: { ...PERMISSOES_DO_KIT, ask: ['Edit(/_contexto/autonomia.md)'] } })
    assert.deepEqual(doNove(M), ['permissions.ask com a regra Edit(/_contexto/autonomia.md); a trava nunca pergunta, e quem confere o autonomia.md e o bloco da edicao'])
    gravar(M, { permissions: { ...PERMISSOES_DO_KIT, allow: PERMISSOES_DO_KIT.allow.slice(1) } })
    assert.deepEqual(doNove(M), [`permissions.allow sem a regra ${PERMISSOES_DO_KIT.allow[0]} da lista fechada`])
    for (const regra of ['Bash', 'Bash(*)', 'PowerShell(*)', 'mcp__playwright__browser_click', 'Bash(node *)']) {
      gravar(M, { permissions: { ...PERMISSOES_DO_KIT, allow: [...PERMISSOES_DO_KIT.allow, regra] } })
      const d = doNove(M)
      assert.ok(d.some(x => x === `permissions.allow com regra fora da lista fechada: ${regra}`), regra + ': ' + d.join(' | '))
      if (regra !== 'Bash(node *)') assert.equal(d.length, 2, regra + ': fora da lista e a recusa propria: ' + d.join(' | '))
    }
    gravar(M, { permissions: { ...PERMISSOES_DO_KIT, defaultMode: 'bypassPermissions' } })
    assert.deepEqual(doNove(M), ['settings.json liga o modo bypassPermissions; ele mora no settings do computador, e no do projeto a conversa abre em Manual'])
    gravar(M, { permissions: { ...PERMISSOES_DO_KIT, allow: 'Bash(npm ci)' } })
    assert.deepEqual(doNove(M), ['permissions.allow existe mas nao e uma lista'])
    // a pasta-mae sem allow; o Bash(*) e o bypass reprovam la tambem
    gravar(M, { permissions: PERMISSOES_DO_KIT })
    gravar('.claude/settings.json', { permissions: { allow: ['Bash(*)'] } })
    const mae = doNove('.claude/settings.json')
    assert.ok(mae.some(d => d.startsWith('permissions.allow solta todo comando (Bash(*))')), mae.join(' | '))
    assert.ok(mae.some(d => d.startsWith('permissions.allow na pasta-mae')), mae.join(' | '))
    gravar('.claude/settings.json', { permissions: { defaultMode: 'bypassPermissions' } })
    assert.deepEqual(doNove('.claude/settings.json'), ['settings.json liga o modo bypassPermissions; ele mora no settings do computador, e no do projeto a conversa abre em Manual'])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('gate 9 acusa settings.json quebrado em vez de estourar', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '.claude'), { recursive: true })
    writeFileSync(join(dir, '.claude/settings.json'), '{ isso nao e json }')
    const { falhas } = rodarGates(dir)
    assert.ok(falhas.some(f => f.gate === 9 && /JSON/i.test(f.detalhe)))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('gate 9 acusa deny numero em vez de estourar', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '.claude'), { recursive: true })
    writeFileSync(join(dir, '.claude/settings.json'), JSON.stringify({
      permissions: { deny: 123 },
    }))
    assert.doesNotThrow(() => rodarGates(dir), 'deny com tipo errado nao pode derrubar o verificador inteiro')
    const { falhas } = rodarGates(dir)
    assert.ok(falhas.some(f => f.gate === 9 && /nao e uma lista/.test(f.detalhe)))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('gate 9 acusa ask numero em vez de estourar', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '.claude'), { recursive: true })
    writeFileSync(join(dir, '.claude/settings.json'), JSON.stringify({
      permissions: { ask: 123 },
    }))
    assert.doesNotThrow(() => rodarGates(dir), 'ask com tipo errado nao pode derrubar o verificador inteiro')
    const { falhas } = rodarGates(dir)
    assert.ok(falhas.some(f => f.gate === 9 && /permissions\.ask existe mas nao e uma lista/.test(f.detalhe)))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('gate 9 acusa deny string em vez de aceitar por coincidencia de API', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '.claude'), { recursive: true })
    writeFileSync(join(dir, '.claude/settings.json'), JSON.stringify({
      permissions: { ask: ['Read(./.env)', 'Read(./.env.*)'], deny: 'Read(./secrets/**)' },
    }))
    const { falhas } = rodarGates(dir)
    const doNove = falhas.filter(f => f.gate === 9)
    assert.ok(doNove.some(f => /nao e uma lista/.test(f.detalhe)), 'deny string tem que acusar tipo errado')
    assert.ok(!doNove.some(f => /sem a regra Read\(\.\/secrets\/\*\*\)$/.test(f.detalhe)),
      'nao pode dar a regra como presente so porque e substring dela mesma')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('gate 9 cobra o hook que barra comando perigoso no _modelo', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/settings.json'), JSON.stringify({
    }))
    const { falhas } = rodarGates(dir)
    assert.ok(falhas.some(f => f.gate === 9 && /barrar-perigoso/.test(f.detalhe)),
      'settings do _modelo sem o hook precisa acusar')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('gate 9 acusa matcher que voltou a ser so Bash (perde a trava do PowerShell em silencio)', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/hooks'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/hooks/barrar-perigoso.mjs'), 'export function ehPerigoso() { return null }\n')
    writeFileSync(join(dir, '_modelo/.claude/settings.json'), JSON.stringify({
      hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'node barrar-perigoso.mjs' }] }] },
    }))
    const { falhas } = rodarGates(dir)
    assert.ok(falhas.some(f => f.gate === 9 && f.arquivo === '_modelo/.claude/settings.json' && /matcher.*falta PowerShell, Monitor/.test(f.detalhe)),
      'matcher so com Bash tem que acusar falha no gate 9')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('gate 9 acusa matcher sem o Monitor (rm -rf em segundo plano passava pela trava, 5.20)', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/hooks'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/hooks/barrar-perigoso.mjs'), 'export function ehPerigoso() { return null }\n')
    writeFileSync(join(dir, '_modelo/.claude/settings.json'), JSON.stringify({
      hooks: { PreToolUse: [{ matcher: 'Bash|PowerShell', hooks: [{ type: 'command', command: 'node barrar-perigoso.mjs' }] }] },
    }))
    const { falhas } = rodarGates(dir)
    const doMatcher = falhas.filter(f => f.gate === 9 && /matcher/.test(f.detalhe))
    assert.equal(doMatcher.length, 1, JSON.stringify(falhas.filter(f => f.gate === 9)))
    assert.match(doMatcher[0].detalhe, /falta Monitor\)$/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('gate 9 (5.76): cobra o bloco da edicao, o onFailure block e o timeout dos dois blocos da barrar-perigoso', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/hooks'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/hooks/barrar-perigoso.mjs'), 'export function ehPerigoso() { return null }\n')
    const M = '_modelo/.claude/settings.json'
    const gravar = blocos => writeFileSync(join(dir, M), JSON.stringify({ permissions: PERMISSOES_DO_KIT, hooks: { PreToolUse: [...blocos, BLOCO_MCP] } }))
    const doNove = () => rodarGates(dir).falhas.filter(f => f.gate === 9 && f.arquivo === M).map(f => f.detalhe)
    const com = (b, extra) => ({ ...b, hooks: [{ ...b.hooks[0], ...extra }] })
    gravar([BLOCO_PERIGOSO, BLOCO_EDICAO])
    assert.deepEqual(doNove(), [], 'canario: os dois blocos certos passam')
    gravar([BLOCO_PERIGOSO])
    assert.deepEqual(doNove(), ['hooks.PreToolUse sem o bloco da edicao do barrar-perigoso (--edicao), que confere o autonomia.md'])
    gravar([BLOCO_PERIGOSO, { ...BLOCO_EDICAO, matcher: 'Edit|Write' }])
    assert.deepEqual(doNove(), ['matcher do bloco da edicao do barrar-perigoso sem MultiEdit'])
    gravar([com(BLOCO_PERIGOSO, { onFailure: undefined }), com(BLOCO_EDICAO, { timeout: 10 })])
    assert.deepEqual(doNove(), ['barrar-perigoso do shell sem onFailure block',
      'barrar-perigoso da edicao sem timeout entre 30 e 600 s (o fiscal leva ate uns 22 s no pior caso)'])
    gravar([com(BLOCO_PERIGOSO, { timeout: undefined }), com(BLOCO_EDICAO, { onFailure: 'continue' })])
    assert.deepEqual(doNove(), ['barrar-perigoso do shell sem timeout entre 30 e 600 s (o fiscal leva ate uns 22 s no pior caso)',
      'barrar-perigoso da edicao sem onFailure block'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 9 cobra o barrar-mcp com matcher mcp__.* e onFailure block nos dois settings', () => {
  const casos = [
    [[], 'hooks.PreToolUse sem o barrar-mcp'],
    [[{ ...BLOCO_MCP, matcher: 'mcp__' }], 'matcher do barrar-mcp precisa ser mcp__.* (veio mcp__)'],
    [[{ matcher: 'mcp__.*', hooks: [{ type: 'command', command: 'node barrar-mcp.mjs' }] }], 'barrar-mcp sem onFailure block'],
  ]
  for (const [blocos, detalhe] of casos) {
    const dir = kitFalso()
    try {
      for (const rel of ['.claude', '_modelo/.claude']) {
        mkdirSync(join(dir, rel), { recursive: true })
        writeFileSync(join(dir, rel, 'settings.json'), JSON.stringify({
              hooks: { PreToolUse: [BLOCO_PERIGOSO, ...blocos] },
        }))
      }
      const doNove = rodarGates(dir).falhas.filter(f => f.gate === 9 && /barrar-mcp/.test(f.detalhe))
      for (const arquivo of ['.claude/settings.json', '_modelo/.claude/settings.json'])
        assert.deepEqual(doNove.filter(f => f.arquivo === arquivo).map(f => f.detalhe), [detalhe], `${arquivo}: ${detalhe}`)
    } finally { rmSync(dir, { recursive: true, force: true }) }
  }
})

// 5.49 (bloco B, 2026-11-03, bloco 2): saiu o teste que cobrava o SessionStart do barrar-mcp

// o texto da /mercado-livre ate a 5.19: lido ao pe da letra, gasto abaixo do teto dispensava o "pode ir"
test('gate 9 acusa "pode ir" so pra gasto acima do teto, e o texto novo da /mercado-livre passa', () => {
  const velho = '- Custo: antes de qualquer gasto acima de `limite_gasto_usd` da configuração,\r\n  mostrar a estimativa e esperar o "pode ir". O padrão do pacote é custo zero.\r\n'
  assert.deepEqual(podeIrSoAcimaDoTeto('# Regras\n\n- Estado primeiro.\n' + velho), [4], 'canario: o texto velho tem que casar')
  assert.deepEqual(podeIrSoAcimaDoTeto('Passou do teto: dividir o lote.\n\nAntes do gasto, esperar o "pode ir".\n'), [], 'teto e "pode ir" em paragrafos separados passam')
  assert.deepEqual(podeIrSoAcimaDoTeto('Antes de gastos acima do limite, esperar o "pode ir".\n'), [1], 'variante no plural e com "limite" casa')
  assert.deepEqual(podeIrSoAcimaDoTeto('Antes de todo gasto, esperar o "pode ir". Gasto acima do teto deve ser bloqueado.\n'), [], 'regra pra todo gasto com o teto de trava a mais passa (achado do Codex)')
  assert.deepEqual(podeIrSoAcimaDoTeto('Mesmo pequeno e dentro do teto, esperar o "pode ir"; gasto acima do teto para.\n'), [], '"mesmo dentro do teto" passa')
  const tabela = '| a | b |\n|---|---|\n| 3 | gasto acima do teto para |\n| 1 | sem o "pode ir" nada roda |\n'
  assert.deepEqual(podeIrSoAcimaDoTeto(tabela), [], 'linhas de tabela sem relacao nao grudam')
  assert.deepEqual(podeIrSoAcimaDoTeto('```\ngasto acima do teto\n```\nDepois, o "pode ir".\n'), [], 'cerca de codigo nao gruda na prosa')
  const real = readFileSync(fileURLToPath(new URL('../_modelo/.claude/skills/mercado-livre/SKILL.md', import.meta.url)), 'utf8')
  assert.match(real, /pode ir/, 'canario: a skill real fala do "pode ir"')
  assert.deepEqual(podeIrSoAcimaDoTeto(real), [])
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/skills/x'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/skills/x/SKILL.md'), '---\nname: x\ndescription: x\n---\n\n' + velho)
    const { falhas } = rodarGates(dir, { proibidos: [] })
    assert.ok(falhas.some(f => f.gate === 9 && f.arquivo === '_modelo/.claude/skills/x/SKILL.md' && /linha 6:/.test(f.detalhe)), JSON.stringify(falhas.filter(f => f.gate === 9)))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// o texto da /mercado-livre ate a 5.19: avisava do credito avulso do Codex e ja despachava
test('gate 9 acusa credito avulso do Codex sem o "pode ir", e os textos novos passam', () => {
  const velho = '   - `codex`: dizer uma vez à pessoa "o Codex não cobra por imagem dentro da\r\n     cota do seu plano; se você comprou créditos avulsos do Codex, passar do\r\n     limite do plano gasta esses créditos" e despachar no modo GERAR.\r\n'
  assert.deepEqual(codexAvulsoSemPodeIr('# Passos\n\n' + velho), [3], 'canario: o texto velho tem que casar')
  assert.deepEqual(codexAvulsoSemPodeIr('Passar da cota gasta o crédito avulso.\n\nDepois, o "pode ir".\n'), [1], 'o "pode ir" de outro paragrafo nao vale')
  assert.deepEqual(codexAvulsoSemPodeIr('- Codex: passar da cota gasta créditos avulsos; esperar o "pode ir".\n'), [])
  // a escolha do cenario do editar-video mora na referencia desde a 5.70 (5.92, D5)
  for (const [skill, rel] of [['mercado-livre', 'SKILL.md'], ['gerar-imagens', 'SKILL.md'], ['editar-video', 'referencias/cenario.md']]) {
    const real = readFileSync(fileURLToPath(new URL(`../_modelo/.claude/skills/${skill}/${rel}`, import.meta.url)), 'utf8')
    assert.match(real, /cr[eé]ditos\s+avulsos/,`canario: a ${skill} fala do credito avulso`)
    assert.deepEqual(codexAvulsoSemPodeIr(real), [], skill)
  }
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/skills/x'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/skills/x/SKILL.md'), '---\nname: x\ndescription: x\n---\n\n' + velho)
    const { falhas } = rodarGates(dir, { proibidos: [] })
    assert.ok(falhas.some(f => f.gate === 9 && f.arquivo === '_modelo/.claude/skills/x/SKILL.md' && /linha 6:.*avulso/.test(f.detalhe)), JSON.stringify(falhas.filter(f => f.gate === 9)))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// 5.52 (chat 3, decisao 1): o "todo gasto" isentava o bloco inteiro e deixava passar o orcamento como autorizacao
test('gate 9 (5.52): vazamento do "todo gasto" fechado, o orcamento segue sem autorizar', () => {
  assert.deepEqual(podeIrSoAcimaDoTeto('Antes de todo gasto, o "pode ir". Dentro do orçamento roda sem pedir.\n'), [1], 'o "todo gasto" no mesmo bloco nao solta o orcamento como autorizacao')
  assert.deepEqual(podeIrSoAcimaDoTeto('Antes de todo gasto, esperar o "pode ir". Gasto acima do teto deve ser bloqueado.\n'), [], 'canario: o teto como trava a mais segue passando')
})

// 5.52 (chat 3, decisao 1): gasto "sem pedir" so com a permissao escrita (ou a assinatura, decisao 16) no mesmo trecho
test('gate 9 (5.52): gasto sem pedir, sem perguntar ou avisando depois tem de citar o autonomia.md ou a permissao', () => {
  assert.deepEqual(gastoSemPedirSemPermissao('# Custo\n\nO Gemini gasta sem pedir e avisa depois.\n'), [3], 'canario: gasto sem pedir sem a permissao reprova')
  assert.deepEqual(gastoSemPedirSemPermissao('A IA gera a imagem paga e avisa depois quanto foi.\n'), [1])
  assert.deepEqual(gastoSemPedirSemPermissao('Dentro da permissão do `_contexto/autonomia.md`, a IA gasta sem perguntar e avisa logo depois.\n'), [])
  assert.deepEqual(gastoSemPedirSemPermissao('Uso dentro da cota do plano roda sem pedir; o crédito avulso gasta dinheiro e pede o "pode ir".\n'), [], 'a excecao da assinatura passa')
  assert.deepEqual(gastoSemPedirSemPermissao('O pode ir ja citou o valor do gasto: junte o --acima-do-teto, sem perguntar de novo.\n'), [], '"sem perguntar de novo" e o sim ja dado')
  assert.deepEqual(gastoSemPedirSemPermissao('Sem pedir, a IA renomeia a pasta.\n'), [], 'trecho sem gasto passa')
  assert.deepEqual(gastoSemPedirSemPermissao('O Gemini gasta sem pedir.\n\nA permissão fica no autonomia.md.\n'), [1], 'a permissao de outro paragrafo nao vale')
  // 5.52 (chat 3, conserto da interna): frases comuns de gasto sem permissao que passavam
  for (const frase of ['A imagem custa US$ 0,04: gera sem pedir e avisa depois.', 'O Gemini gasta e avisa logo depois.', 'O Gemini gasta sem pedir, mesmo sem permissão.',
    'O Gemini gasta e não precisa pedir.', 'Gaste sem pedir.', 'A chamada paga roda sem esperar o pode ir.', 'O crédito do Gemini vai sem perguntar.', 'Sem a permissão, o Gemini gasta sem pedir.',
    // Codex comum (5.52, chat 3): citar o autonomia.md negando a permissao nao isenta
    'Sem a permissão do autonomia.md, o Gemini gasta sem pedir.', 'Sem o `_contexto/autonomia.md`, o Gemini gasta sem pedir.',
    // segunda volta: a negacao vale a qualquer distancia dentro da frase
    'Sem a permissao definida no arquivo autonomia.md, o Gemini gasta sem pedir.', 'Não vale o autonomia.md: o Gemini gasta sem pedir.',
    // Codex final (5.52, chat 3): a assinatura e a cota negadas tambem nao isentam
    'Sem assinatura e sem permissao, o Gemini gasta sem pedir.', 'Fora da cota do plano, o Gemini gasta sem perguntar.'])
    assert.deepEqual(gastoSemPedirSemPermissao(frase + '\n'), [1], frase)
  assert.deepEqual(gastoSemPedirSemPermissao('Dentro da assinatura, o Claude gasta sem pedir.\n'), [], 'a assinatura afirmada isenta')
  assert.deepEqual(gastoSemPedirSemPermissao('Codex: sem cobrança por imagem dentro da cota do plano, que roda sem pedir; o crédito avulso gasta e pede o "pode ir".\n'), [], 'o "sem cobranca" da gerar-imagens nao nega a cota')
  assert.deepEqual(gastoSemPedirSemPermissao('Nada gasta dinheiro sem o "pode ir" da pessoa naquele momento.\n'), [], 'a proibicao "sem o pode ir" passa')
  assert.deepEqual(gastoSemPedirSemPermissao('Com a permissão de gasto, o Gemini gasta e avisa logo depois.\n'), [], 'a permissao afirmada isenta')
  assert.deepEqual(gastoSemPedirSemPermissao('O Gemini gasta sem pedir pela permissão do autonomia.md.\n'), [], 'o autonomia.md afirmado depois do sem pedir isenta')
  assert.deepEqual(gastoSemPedirSemPermissao('Nada vai pro ar sem o pode ir.\n'), [], 'a proibicao do pode ir passa')
  const agents = readFileSync(fileURLToPath(new URL('../_modelo/AGENTS.md', import.meta.url)), 'utf8')
  assert.match(agents, /rodam sem pedir/, 'canario: a regra 4 do molde tem a excecao')
  assert.deepEqual(gastoSemPedirSemPermissao(agents), [])
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/skills/x'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/skills/x/SKILL.md'), '---\nname: x\ndescription: x\n---\n\nO Gemini gasta sem pedir.\n')
    const { falhas } = rodarGates(dir, { proibidos: [] })
    assert.ok(falhas.some(f => f.gate === 9 && f.arquivo === '_modelo/.claude/skills/x/SKILL.md' && /linha 6:.*autonomia\.md/.test(f.detalhe)), JSON.stringify(falhas.filter(f => f.gate === 9)))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 9 aceita o _modelo completo, com as duas travas', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/hooks'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/hooks/barrar-perigoso.mjs'), 'export function ehPerigoso() { return null }\n')
    writeFileSync(join(dir, '_modelo/.claude/settings.json'), JSON.stringify({
      permissions: PERMISSOES_DO_KIT, hooks: { PreToolUse: [BLOCO_PERIGOSO, BLOCO_EDICAO, BLOCO_MCP] },
    }))
    const { falhas } = rodarGates(dir)
    const doModelo =falhas.filter(f => f.gate === 9 && f.arquivo === '_modelo/.claude/settings.json')
    assert.strictEqual(doModelo.length, 0, 'com as duas travas, o gate 9 fica quieto')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// Gate 10: atualizador (tabela de impressoes e manifesto de componentes)
// ---------------------------------------------------------------------------

const SKILL_INICIAR = '---\nname: iniciar\ndescription: Inicia.\n---\n\n# /iniciar\n'
const MUDANCA_OK = '# Mudancas\n\n## Como usar (secao comum, sem campos)\n\ntexto\n\n## regra-x\n\n**Desde:** 3.5\n**Pra você:** f.\n**O que é:** a.\n**Por quê:** b.\n**Te afeta se:** c.\n**Como aplicar:** d.\n**Como testar:** e.\n'

function kitComAtualizador() {
  const dir = kitFalso()
  const comp = { componentes: { nucleo: { depende: [], caminhos: ['.claude/skills/iniciar/'] } }, mistos: [],
    ignorar: { pastas: ['templates/'], arquivos: ['README.md'], finais: ['.test.mjs'] } }
  mkdirSync(join(dir, '_modelo/.claude/skills/iniciar'), { recursive: true })
  mkdirSync(join(dir, '_ferramentas'), { recursive: true })
  writeFileSync(join(dir, '_modelo/.claude/skills/iniciar/SKILL.md'), SKILL_INICIAR)
  writeFileSync(join(dir, 'VERSAO'), '3.5\n')
  writeFileSync(join(dir, 'README.md'), '# SabinOS\n\nVersão 3.5 (2026-09-22)\n')
  writeFileSync(join(dir, '_ferramentas/componentes.json'), JSON.stringify(comp))
  writeFileSync(join(dir, '_ferramentas/mudancas.md'), MUDANCA_OK)
  const tabela = { versao: '3.5', arquivos: { '.claude/skills/iniciar/SKILL.md': { [hashArquivo(Buffer.from(SKILL_INICIAR))]: '3.5' } } }
  writeFileSync(join(dir, '_ferramentas/impressoes.json'), JSON.stringify(tabela))
  selarMae(dir)
  return dir
}
// 5.49 (bloco 13, 2026-11-03): a tabela "mae" com o conteudo de hoje do resto das areas do kit
// na pasta-mae, como o gerar-impressoes grava. Teste que reescreve arquivo dessas areas e quer o
// canario verde sela de novo.
function selarMae(dir) {
  const regras = JSON.parse(readFileSync(join(dir, '_ferramentas/componentes.json'), 'utf8'))
  const tabela = JSON.parse(readFileSync(join(dir, '_ferramentas/impressoes.json'), 'utf8'))
  tabela.mae = {}
  for (const rel of listarMotor(dir)) {
    if (vaiNaTabelaMae(rel, regras)) tabela.mae[rel] = { [hashArquivo(readFileSync(join(dir, rel)))]: tabela.versao }
  }
  writeFileSync(join(dir, '_ferramentas/impressoes.json'), JSON.stringify(tabela))
}
const gate10 = dir => rodarGates(dir).falhas.filter(f => f.gate === 10)

test('gate 10 fica quieto em kit sem atualizador', () => {
  const dir = kitFalso()
  try { assert.equal(gate10(dir).length, 0) } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 10 aceita kit em dia e acusa arquivo do _modelo sem impressao', () => {
  const dir = kitComAtualizador()
  try {
    assert.deepEqual(gate10(dir), [], 'canario: o kit montado certo passa')
    writeFileSync(join(dir, '_modelo/.claude/skills/iniciar/SKILL.md'), SKILL_INICIAR + 'linha nova\n')
    assert.ok(gate10(dir).some(f => /impressao digital ausente/.test(f.detalhe)))
    // na pasta-mae do aluno nao existe bancada: a mensagem explica o que significa la
    assert.ok(gate10(dir).some(f => /impressao digital ausente.*\(bancada de desenvolvimento; na pasta-mae do aluno, significa que um arquivo do _modelo foi mexido depois da versao publicada\)/.test(f.detalhe)))
    writeFileSync(join(dir, '_ferramentas/impressoes.json'), JSON.stringify({ versao: '3.4', arquivos: {} }))
    assert.ok(gate10(dir).some(f => /gerada pra 3\.4.*\(bancada de desenvolvimento; na pasta-mae do aluno/.test(f.detalhe)))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// 5.49 (bloco 13, 2026-11-03): sem a tabela "mae", ou sem o conteudo de hoje nela, o /atualizar-kit
// pergunta item por item o que a pessoa nunca mexeu na pasta-mae
test('gate 10 cobra a tabela mae com o conteudo de hoje de cada arquivo das areas do kit', () => {
  const dir = kitComAtualizador()
  try {
    assert.deepEqual(gate10(dir), [], 'canario: o kit selado passa')
    const imp = JSON.parse(readFileSync(join(dir, '_ferramentas/impressoes.json'), 'utf8'))
    assert.ok(imp.mae['.claude/skills/iniciar/SKILL.md'] && imp.mae['_ferramentas/mudancas.md'], 'a tabela do teste nao veio vazia')
    assert.equal(imp.mae['_ferramentas/impressoes.json'], undefined, 'a propria tabela fica fora')
    writeFileSync(join(dir, '.claude/skills/iniciar/SKILL.md'), SKILL_INICIAR + 'linha nova\n')
    mkdirSync(join(dir, 'docs'), { recursive: true })
    writeFileSync(join(dir, 'docs/guia.md'), '# Guia\n')
    mkdirSync(join(dir, '_modelo/templates'), { recursive: true })
    writeFileSync(join(dir, '_modelo/templates/t.md'), 'molde\n')
    const f = gate10(dir)
    for (const rel of ['.claude/skills/iniciar/SKILL.md', 'docs/guia.md', '_modelo/templates/t.md'])
      // a mensagem perdeu o "criado ou mexido aqui": o conferir da mae so roda na bancada
      // (5.49, bloco 13, 2026-11-03, revisao interna)
      assert.ok(f.some(x => x.arquivo === rel && /ausente na tabela mae: rodar bancada\/gerar-impressoes\.mjs/.test(x.detalhe)), `${rel}: ${JSON.stringify(f)}`)
    selarMae(dir)
    assert.deepEqual(gate10(dir), [], 'selado de novo, passa')
    delete imp.mae
    writeFileSync(join(dir, '_ferramentas/impressoes.json'), JSON.stringify(imp))
    assert.ok(gate10(dir).some(x => x.arquivo === '_ferramentas/impressoes.json' && /sem a tabela mae/.test(x.detalhe)))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// 5.49 (bloco 13, 2026-11-03), revisao interna: na pasta-mae do aluno a nota dele em docs/ e a skill
// que ele criou nunca tem impressao. Cobrar ali deixava o Gate 10 vermelho em todo /atualizar-kit.
test('gate 10 so confere a tabela mae na bancada, nunca na pasta-mae do aluno', () => {
  const dir = kitComAtualizador()
  try {
    mkdirSync(join(dir, 'docs'), { recursive: true })
    writeFileSync(join(dir, 'docs/minhas-notas.md'), '# Notas\n')
    mkdirSync(join(dir, '.claude/skills/minha-skill'), { recursive: true })
    writeFileSync(join(dir, '.claude/skills/minha-skill/SKILL.md'), '---\nname: minha-skill\ndescription: Minha.\n---\n')
    const naBancada = rodarGates(dir, { naBancada: true }).falhas.filter(f => f.gate === 10).map(f => f.arquivo).sort()
    assert.deepEqual(naBancada, ['.claude/skills/minha-skill/SKILL.md', 'docs/minhas-notas.md'], 'canario: na bancada o arquivo sem impressao acusa')
    const r = rodarGates(dir, { naBancada: false })
    assert.deepEqual(r.falhas.filter(f => f.gate === 10), [], 'na pasta-mae do aluno, arquivo dele nao acusa')
    assert.ok(r.naoRodou.some(n => n.gate === 10 && n.parcial && /so se confere na bancada/.test(n.motivo)), 'diz que a parte da mae nao rodou')
    // o arquivo do _modelo sem impressao continua acusando la, como antes do bloco 13
    writeFileSync(join(dir, '_modelo/.claude/skills/iniciar/SKILL.md'), SKILL_INICIAR + 'linha nova\n')
    assert.ok(rodarGates(dir, { naBancada: false }).falhas.some(f => f.gate === 10 && /impressao digital ausente:/.test(f.detalhe)))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 10 acusa arquivo de .claude/ sem componente', () => {
  const dir = kitComAtualizador()
  try {
    mkdirSync(join(dir, '_modelo/.claude/skills/nova'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/skills/nova/SKILL.md'), '---\nname: nova\ndescription: N.\n---\n')
    assert.ok(gate10(dir).some(f => /sem componente/.test(f.detalhe)))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 10 acusa VERSAO diferente do README, dependencia inexistente e mudanca sem campo', () => {
  const dir = kitComAtualizador()
  try {
    writeFileSync(join(dir, 'VERSAO'), '3.6\n')
    const comp = JSON.parse(readFileSync(join(dir, '_ferramentas/componentes.json'), 'utf8'))
    comp.componentes.nucleo.depende = ['fantasma']
    writeFileSync(join(dir, '_ferramentas/componentes.json'), JSON.stringify(comp))
    writeFileSync(join(dir, '_ferramentas/mudancas.md'), MUDANCA_OK.replace('**Como testar:** e.\n', ''))
    const f = gate10(dir).map(x => x.detalhe).join(' | ')
    assert.match(f, /README diz 3\.5/)
    assert.match(f, /fantasma/)
    assert.match(f, /regra-x sem o campo "Como testar"/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// 5.60 (bloco 3): o "pendentes" do atualizar-projeto corta pelo Desde e mostra o Pra você
test('gate 10: Desde fora de X.Y ou "próxima" reprova, "próxima" passa, e falta do Pra você reprova', () => {
  const dir = kitComAtualizador()
  try {
    selarMae(dir)
    assert.deepEqual(gate10(dir), [], 'canario: a entrada com Desde 3.5 passa')
    for (const ruim of ['5.60 (rodada)', 'v5.49', '']) {
      writeFileSync(join(dir, '_ferramentas/mudancas.md'), MUDANCA_OK.replace('**Desde:** 3.5', `**Desde:** ${ruim}`))
      selarMae(dir)
      assert.match(gate10(dir).map(x => x.detalhe).join(' | '), /regra-x com Desde/, ruim)
    }
    writeFileSync(join(dir, '_ferramentas/mudancas.md'), MUDANCA_OK.replace('**Desde:** 3.5', '**Desde:** próxima'))
    selarMae(dir)
    assert.deepEqual(gate10(dir), [])
    writeFileSync(join(dir, '_ferramentas/mudancas.md'), MUDANCA_OK.replace('**Pra você:** f.\n', ''))
    selarMae(dir)
    assert.match(gate10(dir).map(x => x.detalhe).join(' | '), /regra-x sem o campo "Pra você"/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// 5.7 C.2: entrada que manda copiar pasta do nucleo, ou que afeta "sempre", passava por
// cima do "fica a sua" em toda primeira atualizacao
const mudancaCom = (afeta, aplicar) => MUDANCA_OK.replace('**Te afeta se:** c.', `**Te afeta se:** ${afeta}`).replace('**Como aplicar:** d.', `**Como aplicar:** ${aplicar}`)

test('gate 10 reprova entrada que manda copiar pasta do nucleo', () => {
  const dir = kitComAtualizador()
  try {
    writeFileSync(join(dir, '_ferramentas/mudancas.md'), mudancaCom('o projeto nao tem a pasta mei.', 'copiar a pasta `.claude/skills/mei/` inteira.'))
    selarMae(dir)
    assert.deepEqual(gate10(dir), [], 'canario: pasta de pacote, fora do nucleo, passa')
    writeFileSync(join(dir, '_ferramentas/mudancas.md'), mudancaCom('o projeto nao tem a pasta iniciar.', 'copiar a pasta `.claude/skills/iniciar/` inteira.'))
    const f = gate10(dir).map(x => x.detalhe)
    assert.ok(f.some(d => /regra-x manda copiar pasta que o motor ja traz/.test(d)), f.join(' | '))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 10 reprova entrada com "Te afeta se: sempre"', () => {
  const dir = kitComAtualizador()
  try {
    writeFileSync(join(dir, '_ferramentas/mudancas.md'), mudancaCom('o projeto nao tem a pasta mei; sempre que faltar.', 'd.'))
    selarMae(dir)
    assert.deepEqual(gate10(dir), [], 'canario: "sempre" no meio da frase passa')
    writeFileSync(join(dir, '_ferramentas/mudancas.md'), mudancaCom('sempre; é skill base, entra em todo projeto.', 'd.'))
    const f = gate10(dir).map(x => x.detalhe)
    assert.ok(f.some(d => /regra-x diz "Te afeta se: sempre"/.test(d)), f.join(' | '))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// ---------------------------------------------------------------------------
// Pacote Mercado Livre (3.6): gates aceitam o nome de plataforma e conferem agentes
// ---------------------------------------------------------------------------

test('gate 1 aceita mercado livre e bling como nome de plataforma', () => {
  const dir = kitFalso()
  try {
    writeFileSync(join(dir, 'README.md'), '# Kit\n\nVende no Mercado Livre e cadastra no Bling.\n')
    const { falhas } = rodarGates(dir)
    // negativo: a saida precisa ter vindo cheia (o kit falso sempre falha no gate 3)
    assert.ok(falhas.length > 0)
    assert.equal(falhas.filter(f => f.gate === 1).length, 0)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 1 pega id numerico e marca vindos da lista', () => {
  const dir = kitFalso()
  try {
    writeFileSync(join(dir, 'README.md'), '# Kit\n\nEstoque no deposito 900000001, marca Segundo-Termo-Exemplo.\n')
    const { falhas } = rodarGates(dir, { proibidos: ['900000001', 'segundo-termo-exemplo'] })
    assert.ok(falhas.some(f => f.gate === 1 && /900000001/.test(f.detalhe)))
    assert.ok(falhas.some(f => f.gate === 1 && /segundo-termo-exemplo/.test(f.detalhe)))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 2 exige name, description e tools em agente do _modelo', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/agents'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/agents/bom.md'),
      '---\nname: bom\ndescription: Faz algo.\ntools: Read, Write\n---\n\nTexto.\n')
    writeFileSync(join(dir, '_modelo/.claude/agents/sem-tools.md'),
      '---\nname: sem-tools\ndescription: Faz algo.\n---\n\nTexto.\n')
    writeFileSync(join(dir, '_modelo/.claude/agents/sem-frontmatter.md'), '# Agente\n')
    const { falhas } = rodarGates(dir)
    const g2 = falhas.filter(f => f.gate === 2)
    assert.ok(g2.some(f => f.arquivo.endsWith('sem-tools.md') && /tools/.test(f.detalhe)))
    assert.ok(g2.some(f => f.arquivo.endsWith('sem-frontmatter.md')))
    assert.equal(g2.filter(f => f.arquivo.endsWith('bom.md')).length, 0)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// 5.65: a cadeira da /diretoria so le; Bash, Write ou internet a mais (ou tools sumida) reprova
test('gate 2 exige a lista exata de tools no agente so de leitura', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/agents'), { recursive: true })
    const rel = '_modelo/.claude/agents/diretoria-cadeira.md'
    const com = tools => writeFileSync(join(dir, rel), `---\nname: diretoria-cadeira\ndescription: Le.\n${tools}---\n\nTexto.\n`)
    const g2 = () => rodarGates(dir).falhas.filter(f => f.gate === 2 && f.arquivo === rel)
    com('tools: Read, Grep, Glob\n')
    assert.equal(g2().length, 0, 'canario: a lista certa passa')
    for (const errada of ['tools: Read, Grep, Glob, Bash\n', 'tools: Read, Grep, Glob, Write\n', 'tools: Read, Grep, Glob, WebFetch\n', 'tools: Read, Grep\n', '']) {
      com(errada)
      assert.ok(g2().some(f => /lista exata/.test(f.detalhe)), `passou: ${errada || 'sem tools'}`)
    }
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// 5.68: agente na .claude/agents/ da pasta-mae passa pelo mesmo Gate 2, lista exata incluida
test('gate 2 confere agente da pasta-mae como o do _modelo', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '.claude/agents'), { recursive: true })
    const rel = '.claude/agents/diretoria-cadeira.md'
    writeFileSync(join(dir, rel), '---\nname: diretoria-cadeira\ndescription: Le.\ntools: Read, Grep, Glob\n---\n\nTexto.\n')
    const g2 = () => rodarGates(dir).falhas.filter(f => f.gate === 2)
    assert.equal(g2().filter(f => f.arquivo === rel).length, 0, 'canario: a lista certa passa na mae')
    writeFileSync(join(dir, rel), '---\nname: diretoria-cadeira\ndescription: Le.\ntools: Read, Grep, Glob, Bash\n---\n\nTexto.\n')
    assert.ok(g2().some(f => f.arquivo === rel && /lista exata/.test(f.detalhe)), 'Bash no agente so de leitura da mae passou')
    // agente que a pessoa criou na mae, sem tools (opcional no Claude Code), nao e do kit e nao reprova
    writeFileSync(join(dir, '.claude/agents/meu-agente.md'), '---\nname: meu-agente\ndescription: Ajuda nas tarefas.\n---\n\nTexto.\n')
    assert.deepEqual(g2().filter(f => f.arquivo === '.claude/agents/meu-agente.md'), [], 'agente da pessoa na mae reprovou')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// Gate 11: o .gitignore do _modelo e fechado por padrao (nega tudo e libera por tipo).
// Arquivo do kit de tipo fora da lista nasceria fora do backup do aluno, calado.
const GITIGNORE_MODELO = readFileSync(fileURLToPath(new URL('../_modelo/.gitignore', import.meta.url)), 'utf8')

test('gate 11 acusa arquivo do _modelo que o .gitignore fechado deixa fora do backup', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/marca'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.gitignore'), GITIGNORE_MODELO)
    writeFileSync(join(dir, '_modelo/marca/arte.psd'), '')
    writeFileSync(join(dir, '_modelo/marca/notas.md'), '# notas\n')
    const g11 = rodarGates(dir, { proibidos: [] }).falhas.filter(f => f.gate === 11)
    assert.ok(g11.length > 0, 'canario: o gate rodou e achou alguma coisa')
    assert.deepEqual(g11.map(f => f.arquivo), ['_modelo/marca/arte.psd'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 11 respeita o .gitignore de subpasta do _modelo', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/motor/out'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.gitignore'), GITIGNORE_MODELO)
    writeFileSync(join(dir, '_modelo/motor/.gitignore'), 'out\n')
    writeFileSync(join(dir, '_modelo/motor/out/a.js'), '')
    writeFileSync(join(dir, '_modelo/motor/b.js'), '')
    const g11 = rodarGates(dir, { proibidos: [] }).falhas.filter(f => f.gate === 11)
    assert.deepEqual(g11.map(f => f.arquivo), ['_modelo/motor/out/a.js'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 11 fica quieto sem .gitignore no _modelo (o Gate 3 cobra a falta)', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo'), { recursive: true })
    writeFileSync(join(dir, '_modelo/arte.psd'), '')
    assert.deepEqual(rodarGates(dir, { proibidos: [] }).falhas.filter(f => f.gate === 11), [])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('o .gitignore do _modelo libera o que o aluno produz e bloqueia o de proposito', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gi-'))
  try {
    writeFileSync(join(dir, '.gitignore'), GITIGNORE_MODELO)
    const entra = ['.gitignore', 'dados/custos.jsonl', 'dados/vendas.xlsx', 'dados/vendas.csv', 'marca/logo.png',
      'marca/FOTO.JPG', 'marca/anim.gif', 'docs/contrato.pdf', 'docs/proposta.docx', '.env.example',
      '_memoria/recados/.gitkeep', '.claude/skills/x/scripts/a.mjs', '.claude/settings.json', 'bem-vindo.html',
      '.claude/skills/configurar-video/referencias/teste-voz.wav',
      '.claude/skills/video-produto/scripts/fontes/Montserrat-Bold.ttf',
      '.claude/skills/gerar-imagens/scripts/fontes/Manrope.ttf', 'x.json']
    const fica = ['.env', '.env.local', '.origem', '.backup-falhou', '.claude/settings.local.json', 'video.mp4',
      'audio.wav', 'arte.psd', 'pacote.zip', 'node_modules/x/a.js', 'dados/chrome-perfil/Default/Preferences.json', 'dados/chrome-leitura/Default/Preferences.json',
      'dist/a.js', '.agents/skills/x.md', 'robos/vigia.log', '.secrets/x.json', 'secrets/x.json']
    assert.deepEqual(foraDoBackup(dir, [...entra, ...fica]), [...fica].sort())
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// .gitignore da pasta-mae: fechado por padrao como o do _modelo. Entra todo arquivo do kit
// fora do _modelo/ (lista real, lida do disco); projeto do aluno e _kit-anterior-* ficam fora.
const RAIZ_KIT = fileURLToPath(new URL('..', import.meta.url))
const GITIGNORE_MAE = readFileSync(join(RAIZ_KIT, '.gitignore'), 'utf8')

function arquivosDoKitForaDoModelo(dir, base = dir, acc = []) {
  for (const nome of readdirSync(dir)) {
    if (nome === '.git' || nome === 'node_modules') continue
    if (dir === base && (nome === '_modelo' || /^_kit-anterior-/.test(nome) || existsSync(join(dir, nome, '_contexto')))) continue
    const caminho = join(dir, nome)
    if (statSync(caminho).isDirectory()) arquivosDoKitForaDoModelo(caminho, base, acc)
    else acc.push(relative(base, caminho).split(sep).join('/'))
  }
  return acc
}

test('o .gitignore da pasta-mae libera o kit e deixa fora segredo, midia, projeto e backup do kit', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gi-mae-'))
  try {
    writeFileSync(join(dir, '.gitignore'), GITIGNORE_MAE)
    const entra = arquivosDoKitForaDoModelo(RAIZ_KIT).filter(r => r !== '.gitignore')
    assert.ok(entra.length > 20, 'canario: a lista real do kit veio cheia')
    for (const r of ['VERSAO', 'RESPONDA-AQUI.txt', '.claude/skills/.gitkeep', '_ferramentas/componentes.json', 'docs/roadmap-avancado.md'])
      assert.ok(entra.includes(r), `canario: ${r} esta na lista`)
    const fica = ['.env', '.env.local', 'video.mp4', 'SabinOS-Sistema-4.4.zip', 'node_modules/x.js', '.backup-falhou',
      '.claude/settings.local.json', '.agents/skills/x.md', 'meu-projeto/_contexto/empresa.md', 'meu-projeto/AGENTS.md',
      '_kit-anterior-4.3/x.md', '_kit-anterior-4.3/_modelo/AGENTS.md', 'docs/aula.mp4', '.origem',
      '.claude/skills/x/.secrets/k.json', '.claude/skills/x/secrets/k.json']
    // canario: o .json da skill fora de pasta de chave continua no backup
    const fora = foraDoBackup(dir, ['.gitignore', ...entra, '.claude/skills/x/config.json', ...fica])
    assert.ok(fora !== null, 'git rodou')
    assert.deepEqual(fora, [...fica].sort())
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 11 acusa arquivo do kit fora do _modelo que o .gitignore da pasta-mae deixa fora', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, 'docs'), { recursive: true })
    writeFileSync(join(dir, '.gitignore'), GITIGNORE_MAE)
    writeFileSync(join(dir, 'docs/aula.mp4'), '')
    writeFileSync(join(dir, 'docs/guia.md'), '# guia\n')
    writeFileSync(join(dir, 'VERSAO'), '4.4\n')
    const g11 = rodarGates(dir, { proibidos: [] }).falhas.filter(f => f.gate === 11)
    assert.ok(g11.length > 0, 'canario: o gate rodou e achou alguma coisa')
    assert.deepEqual(g11.map(f => f.arquivo), ['docs/aula.mp4'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// 5.68: a ata do /conselho na pasta-mae mora em _memoria/ e entra no backup
test('a _memoria/ da pasta-mae entra no backup, menos o aviso do auto-sync deste computador', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mae-memoria-'))
  try {
    const rels = ['.gitignore', '_memoria/conselho/2026-11-16-organizar.md', '_memoria/conselho/antes/LISTA.md',
      '_memoria/recados/2026-11-16-dono-auto-sync-segurou.md', '_memoria/recados/2026-11-16-dono-auto-sync-parado.md']
    const fora = conteudo => {
      writeFileSync(join(dir, '.gitignore'), conteudo)
      return foraDoBackup(dir, rels)
    }
    const semMemoria = GITIGNORE_MAE.split(/\r?\n/).filter(l => !l.startsWith('!/_memoria/')).join('\r\n')
    assert.ok(fora(semMemoria).includes('_memoria/conselho/2026-11-16-organizar.md'), 'canario: sem a linha, a ata fica fora')
    assert.deepEqual(fora(GITIGNORE_MAE).sort(), ['_memoria/recados/2026-11-16-dono-auto-sync-parado.md', '_memoria/recados/2026-11-16-dono-auto-sync-segurou.md'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// 5.68 (interna do ramo): ata e copia do /conselho sao texto da pessoa; os gates de conteudo do kit nao valem nelas
test('gates de conteudo nao varrem a _memoria/ da pasta-mae', () => {
  const dir = kitFalso()
  try {
    const travessao = String.fromCharCode(0x2014)
    mkdirSync(join(dir, '_memoria/conselho'), { recursive: true })
    mkdirSync(join(dir, 'docs'), { recursive: true })
    writeFileSync(join(dir, '_memoria/conselho/2026-11-16-organizar.md'), `# ata\n\nO cliente escreveu: preco ${travessao} prazo.\n`)
    writeFileSync(join(dir, 'docs/nota.md'), `# nota\n\npreco ${travessao} prazo.\n`)
    const falhas = rodarGates(dir, { proibidos: [] }).falhas
    assert.ok(falhas.some(f => f.arquivo === 'docs/nota.md'), 'canario: o mesmo texto em arquivo do kit reprova')
    assert.deepEqual(falhas.filter(f => f.arquivo.startsWith('_memoria/')), [])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 11 sem git vem em naoRodou (uma entrada), nunca ok com aviso', () => {
  const dir = kitFalso()
  const path = process.env.PATH
  try {
    mkdirSync(join(dir, '_modelo'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.gitignore'), GITIGNORE_MODELO)
    writeFileSync(join(dir, '.gitignore'), GITIGNORE_MAE)
    // canario: com o PATH normal o git roda e o 11 fica fora do naoRodou
    assert.ok(!rodarGates(dir, { proibidos: [] }).naoRodou.some(n => n.gate === 11), 'canario: git achado')
    process.env.PATH = ''
    const { naoRodou, avisos } = rodarGates(dir, { proibidos: [] })
    assert.ok(naoRodou.length > 0, 'canario: naoRodou nao veio vazio')
    const g11 = naoRodou.filter(n => n.gate === 11)
    assert.equal(g11.length, 1)
    assert.match(g11[0].motivo, /git nao encontrado/)
    assert.ok(!g11[0].parcial)
    assert.deepEqual(avisos.filter(a => /Gate 11/.test(a)), [])
  } finally {
    process.env.PATH = path
    rmSync(dir, { recursive: true, force: true })
  }
})

// .gitignore da pasta-mae de antes da 4.4 (aberto), colado da v4.3
const GITIGNORE_MAE_43 = ['.env', '.env.*', '.backup-falhou', 'node_modules/', '.DS_Store',
  '# ponte pro Codex, criada em tempo de uso, nunca versionada', '.agents/',
  '# pastas de projeto criadas pelo setup entram aqui, uma linha cada (o /setup adiciona)', ''].join('\n')

function gate11GitignoreMae(conteudo) {
  const dir = kitFalso()
  try {
    writeFileSync(join(dir, '.gitignore'), conteudo)
    return rodarGates(dir, { proibidos: [] }).falhas.filter(f => f.gate === 11 && f.arquivo === '.gitignore')
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

test('gate 11 acusa o .gitignore antigo (aberto) da pasta-mae', () => {
  const g11 = gate11GitignoreMae(GITIGNORE_MAE_43)
  assert.ok(g11.length > 0, 'canario: a lista de falhas nao veio vazia')
  assert.match(g11[0].detalhe, /Arquivos misturados da pasta-m/)
})

test('gate 11 aceita o .gitignore fechado real da pasta-mae (CRLF, comentario no topo)', () => {
  assert.ok(GITIGNORE_MAE.startsWith('#'), 'canario: o arquivo real comeca com comentario')
  assert.deepEqual(gate11GitignoreMae(GITIGNORE_MAE), [])
})

test('gate 11 acusa o .gitignore antigo da pasta-mae tambem em CRLF', () => {
  assert.ok(gate11GitignoreMae(GITIGNORE_MAE_43.replace(/\n/g, '\r\n')).length > 0)
})

// Gate 13: gavetas da memoria do Mapa do _modelo/AGENTS.md
const AGENTS_GAVETAS = [
  '# Sistema', '', '## Mapa', '',
  '- negocio: `_contexto/empresa.md`',
  '- contato: `_contexto/pessoas/`, um por nome',
  '- o que foi feito em cada dia (o diário): `_memoria/diario/AAAA-MM-DD.md`',
  '- decisao: `_memoria/decisoes.md`',
  '- a marca: `marca/tom-de-voz.md`; projeto com `marca/` propria usa a dela',
  '- material: `dados/`', '',
  '## Tabela de destinos', '',
  '- fato → `empresa.md`', '- contato → `pessoas/<nome>.md`', '- feito hoje → o diário',
  '- decisao → `decisoes.md`', '- jeito de falar → a marca', '',
  '## Gatilhos', '', '- comeco → ler `empresa.md`', '',
].join('\r\n')

function kitComGavetas() {
  const dir = kitFalso()
  for (const p of ['_contexto/pessoas', '_memoria/diario', 'marca']) mkdirSync(join(dir, '_modelo', p), { recursive: true })
  writeFileSync(join(dir, '_modelo/AGENTS.md'), AGENTS_GAVETAS)
  for (const f of ['_contexto/empresa.md', '_contexto/pessoas/.gitkeep', '_memoria/diario/.gitkeep', '_memoria/decisoes.md', 'marca/tom-de-voz.md'])
    writeFileSync(join(dir, '_modelo', f), '')
  return dir
}
const gate13 = dir => rodarGates(dir, { proibidos: [] }).falhas.filter(f => f.gate === 13).map(f => f.detalhe)

test('gate 13 passa em kit com toda gaveta do Mapa existindo e com destino', () => {
  const dir = kitComGavetas()
  try { assert.deepEqual(gate13(dir), []) } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 13 acusa gaveta do Mapa que falta no _modelo (arquivo e pasta vazia)', () => {
  const dir = kitComGavetas()
  try {
    rmSync(join(dir, '_modelo/_memoria/decisoes.md'))
    rmSync(join(dir, '_modelo/_memoria/diario/.gitkeep'))
    const g13 = gate13(dir)
    assert.ok(g13.length > 0, 'canario: o gate rodou e achou alguma coisa')
    assert.deepEqual(g13.map(d => d.split(':')[0]).sort(), ['_memoria/decisoes.md', '_memoria/diario/'])
    assert.ok(g13.every(d => /nao existe no _modelo/.test(d)))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 13 acusa gaveta que a Tabela de destinos e os Gatilhos nao citam', () => {
  const dir = kitComGavetas()
  try {
    writeFileSync(join(dir, '_modelo/AGENTS.md'), AGENTS_GAVETAS.replace('- decisao → `decisoes.md`\r\n', ''))
    assert.deepEqual(gate13(dir), ['_memoria/decisoes.md: gaveta sem quem escreve nem le: o nome nao aparece na Tabela de destinos, nos Gatilhos, no Recall nem em Rotinas'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('5.58 B: gate 13 aceita o marca/nomes.md pelo apelido "a marca", como as outras metades da marca', () => {
  const dir = kitComGavetas()
  try {
    const mapa = '- a marca: `marca/tom-de-voz.md`; projeto com `marca/` propria usa a dela'
    assert.ok(AGENTS_GAVETAS.includes(mapa), 'canario: a linha da marca do Mapa de teste')
    writeFileSync(join(dir, '_modelo/AGENTS.md'), AGENTS_GAVETAS.replace(mapa, '- a marca: `marca/tom-de-voz.md` e `marca/nomes.md`'))
    writeFileSync(join(dir, '_modelo/marca/nomes.md'), '')
    assert.deepEqual(gate13(dir), [])
    // canario: sem o apelido na Tabela de destinos, o mesmo Mapa reprova pelos dois arquivos da marca
    writeFileSync(join(dir, '_modelo/AGENTS.md'), AGENTS_GAVETAS.replace(mapa, '- a marca: `marca/tom-de-voz.md` e `marca/nomes.md`').replace('- jeito de falar → a marca\r\n', ''))
    assert.deepEqual(gate13(dir).map(d => d.split(':')[0]).sort(), ['marca/nomes.md', 'marca/tom-de-voz.md'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 13 reprova quando o titulo do Mapa muda, em vez de passar sem conferir', () => {
  const dir = kitComGavetas()
  try {
    writeFileSync(join(dir, '_modelo/AGENTS.md'), AGENTS_GAVETAS.replace('## Mapa', '## Mapa do sistema'))
    assert.deepEqual(gate13(dir).map(d => d.split(':')[0]), ['AGENTS.md'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// o travessao se monta por codigo: literal aqui faria o proprio teste reprovar no Gate 12
test('gate 12 acusa travessao em md, mjs e html do kit, e so neles', () => {
  const dir = kitFalso()
  const D = String.fromCharCode(0x2014), N = String.fromCharCode(0x2013)
  try {
    mkdirSync(join(dir, '_modelo/templates'), { recursive: true })
    writeFileSync(join(dir, '_modelo/AGENTS.md'), `# A\n\nlinha limpa\numa ${D} outra\n`)
    writeFileSync(join(dir, '_modelo/templates/a.mjs'), `// ok\n// x ${N} y\n`)
    writeFileSync(join(dir, '_modelo/templates/b.html'), `<p>a ${D} b</p>\n`)
    writeFileSync(join(dir, '_modelo/templates/limpo.md'), 'nada aqui - hifen comum\n')
    const g12 = rodarGates(dir, { proibidos: [] }).falhas.filter(f => f.gate === 12)
    assert.ok(g12.length > 0, 'canario: o gate rodou e achou alguma coisa')
    assert.deepEqual(g12.map(f => `${f.arquivo} ${f.detalhe.split(':')[0]}`).sort(),
      ['_modelo/AGENTS.md linha 4', '_modelo/templates/a.mjs linha 2', '_modelo/templates/b.html linha 1'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// a faixa se monta por codigo pelo mesmo motivo: literal aqui faria o proprio teste reprovar
test('gate 12 acusa a faixa de acento literal em mjs e js, e so neles', () => {
  const dir = kitFalso()
  const faixa = '[' + String.fromCharCode(0x300) + '-' + String.fromCharCode(0x36f) + ']'
  try {
    mkdirSync(join(dir, '_modelo/templates'), { recursive: true })
    writeFileSync(join(dir, '_modelo/templates/a.mjs'), `// ok\nconst x = s => s.replace(/${faixa}/g, '')\n`)
    writeFileSync(join(dir, '_modelo/templates/b.js'), `const y = /${faixa}/g\n`)
    writeFileSync(join(dir, '_modelo/templates/c.md'), `faixa citada em texto: ${faixa}\n`)
    writeFileSync(join(dir, '_modelo/templates/limpo.mjs'), "const z = s => s.replace(/[a-z]/g, '')\n")
    const g12 = rodarGates(dir, { proibidos: [] }).falhas.filter(f => f.gate === 12)
    assert.ok(g12.length > 0, 'canario: o gate rodou e achou alguma coisa')
    assert.deepEqual(g12.map(f => `${f.arquivo} ${f.detalhe.split(':')[0]}`).sort(),
      ['_modelo/templates/a.mjs linha 2', '_modelo/templates/b.js linha 1'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 5 cobra o auto-sync.mjs com guarda no _modelo', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/hooks'), { recursive: true })
    const settings = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'node "${CLAUDE_PROJECT_DIR}/.claude/hooks/auto-sync.mjs"' }] }] } }
    writeFileSync(join(dir, '_modelo/.claude/settings.json'), JSON.stringify(settings))
    // 5.54 (C1): o aviso-fechamento tem teste proprio
    const g5 = () => rodarGates(dir, { proibidos: [] }).falhas.filter(f => f.gate === 5 && !/aviso-fechamento/.test(f.detalhe)).map(f => f.detalhe)
    assert.deepEqual(g5(), ['settings.json chama o auto-sync.mjs, que nao existe'])
    writeFileSync(join(dir, '_modelo/.claude/hooks/auto-sync.mjs'), "git(dir, ['push'])\n")
    assert.deepEqual(g5(), ['auto-sync.mjs sem guarda de repo/remote'])
    writeFileSync(join(dir, '_modelo/.claude/hooks/auto-sync.mjs'), "git(dir, ['rev-parse', '--git-dir']); git(dir, ['remote', 'get-url', 'origin'])\n")
    assert.deepEqual(g5(), [])
    writeFileSync(join(dir, '_modelo/.claude/settings.json'), JSON.stringify({ hooks: {} }))
    assert.deepEqual(g5(), ['Stop do _modelo sem o auto-sync.mjs'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// 5.54 (A1): o Stop da pasta-mae saiu do bash pro backup-pasta-mae.mjs, e a guarda do Mac mora nele
test('gate 5 cobra o backup-pasta-mae.mjs com a guarda do Mac no Stop da pasta-mae', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '.claude'), { recursive: true })
    mkdirSync(join(dir, '_ferramentas'), { recursive: true })
    const settings = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'node "${CLAUDE_PROJECT_DIR}/_ferramentas/backup-pasta-mae.mjs"' }] }] } }
    writeFileSync(join(dir, '.claude/settings.json'), JSON.stringify(settings))
    const g5 = () => rodarGates(dir, { proibidos: [] }).falhas.filter(f => f.gate === 5).map(f => `${f.arquivo} ${f.detalhe}`)
    assert.deepEqual(g5(), ['.claude/settings.json settings.json chama o backup-pasta-mae.mjs, que nao existe'])
    writeFileSync(join(dir, '_ferramentas/backup-pasta-mae.mjs'), 'autoSync(mae)\n')
    assert.deepEqual(g5(), ['.claude/settings.json backup-pasta-mae.mjs sem a guarda do Mac'])
    writeFileSync(join(dir, '_ferramentas/backup-pasta-mae.mjs'), "if (plataforma !== 'darwin') return true\nspawnSync('xcode-select', ['-p'])\nautoSync(mae)\n")
    assert.deepEqual(g5(), [])
    writeFileSync(join(dir, '.claude/settings.json'), JSON.stringify({ hooks: {} }))
    assert.deepEqual(g5(), ['.claude/settings.json Stop da pasta-mae sem o backup-pasta-mae.mjs'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// Gate 14: terminal e da IA
const gate14 = dir => rodarGates(dir, { proibidos: [] }).falhas.filter(f => f.gate === 14)
const linhas14 = g => g.map(f => `${f.arquivo} ${f.detalhe.split(':')[0]}`).sort()

test('gate 14 acusa frase que manda o aluno usar o terminal no texto que vai pra ele', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/templates'), { recursive: true })
    mkdirSync(join(dir, 'docs'))
    writeFileSync(join(dir, 'README.md'), '# Kit\n\nabra o Terminal (ou PowerShell) e digite `git --version`.\nlinha limpa\n')
    writeFileSync(join(dir, 'COMECE-AQUI.md'), 'Depois, no Prompt de Comando digite isto.\n')
    writeFileSync(join(dir, 'docs/x.md'), 'Cole no PowerShell o que vem abaixo.\n')
    writeFileSync(join(dir, '_modelo/templates/bem-vindo.template.html'), '<p>Se travar, <b>rode</b>\tno   terminal: <code>node -v</code></p>\n')
    writeFileSync(join(dir, 'RESPONDA-AQUI.txt'), 'linha\nAgora ' + String.fromCharCode(0xe9) + ' s' + String.fromCharCode(0xf3) + ' executar num terminal novo.\n')
    assert.deepEqual(linhas14(gate14(dir)), ['COMECE-AQUI.md linha 1', 'README.md linha 3',
      'RESPONDA-AQUI.txt linha 2', '_modelo/templates/bem-vindo.template.html linha 1', 'docs/x.md linha 1'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 14 nao acusa barra no chat nem terminal citado sem ordem ao aluno', () => {
  const dir = kitFalso()
  try {
    writeFileSync(join(dir, 'COMECE-AQUI.md'), 'Digite no terminal o comando abaixo.\n')
    writeFileSync(join(dir, 'README.md'), ['Digite / no chat pra ver os comandos.',
      'O script escreve o resultado no terminal.', 'A IA roda tudo no terminal, voce so aprova.',
      'Abra o Terminal so se a IA pedir.'].join('\n') + '\n')
    const g = gate14(dir)
    assert.ok(g.length > 0, 'canario: o gate rodou e achou alguma coisa')
    assert.deepEqual(linhas14(g), ['COMECE-AQUI.md linha 1'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// aspas curvas montadas por codigo, como o travessao do Gate 12
test('gate 14 em SKILL.md le so a fala repassada ao aluno (citacao e aspas)', () => {
  const dir = kitFalso()
  const A = String.fromCharCode(0x201c), F = String.fromCharCode(0x201d)
  try {
    writeFileSync(join(dir, '.claude/skills/iniciar/SKILL.md'), [
      '---', 'name: iniciar', 'description: Inicia.', '---', '',
      'Rode no terminal o teste antes de responder.',
      '> Abra o terminal e cole a linha abaixo.',
      `Diga: ${A}agora cole no PowerShell e aperte Enter${F}.`,
      'Diga: "pronto, eu rodo no terminal pra voce".',
      'O matcher `"rode no Bash"` e codigo, nao fala.',
      '```powershell', '"digite no terminal"', '```',
    ].join('\n') + '\n')
    assert.deepEqual(linhas14(gate14(dir)), ['.claude/skills/iniciar/SKILL.md linha 7', '.claude/skills/iniciar/SKILL.md linha 8'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// 5.54 (B2, achado 26): o atalho Cmd+Q do Mac nao e o cmd do Windows. O "sai pelo Cmd+Q" sozinho
// ja passava (sem verbo de ordem); o canario e a frase com "Rode" antes, que reprovava.
test('gate 14 nao confunde o Cmd+Q do Mac com o cmd, e o cmd de verdade segue reprovando', () => {
  const dir = kitFalso()
  try {
    writeFileSync(join(dir, 'README.md'), ['Rode o /setup de novo, saindo pelo Cmd+Q.', 'rode no cmd'].join('\n') + '\n')
    assert.deepEqual(linhas14(gate14(dir)), ['README.md linha 2'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 14 aceita a marca de ultimo caso com motivo, e so na linha dela', () => {
  const dir = kitFalso()
  try {
    writeFileSync(join(dir, 'README.md'), [
      'Abra o Terminal e digite `git --version`. <!-- ultimo-caso: o git vem antes da IA existir -->',
      'Abra o Terminal e digite `node -v`.',
      'Abra o Terminal e digite `npm -v`. <!-- ultimo-caso: -->',
    ].join('\n') + '\n')
    assert.deepEqual(linhas14(gate14(dir)), ['README.md linha 2', 'README.md linha 3'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// Gate 15: frase que nega uma coisa pra afirmar outra (regra 1). As frases de teste sao o
// proprio proibido, de proposito, e este .mjs fica fora do gate.
const gate15 = dir => rodarGates(dir, { proibidos: [] }).falhas.filter(f => f.gate === 15)
const linhas15 = g => g.map(f => `${f.arquivo} ${f.detalhe.split(':')[0]}`).sort()

test('gate 15 acusa a frase de contraste em md, txt e html do kit, com acento em entidade', () => {
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/templates'), { recursive: true })
    writeFileSync(join(dir, 'README.md'), '# Kit\n\nIsso não é só um produto, é uma experiência.\n')
    writeFileSync(join(dir, 'LEIA.txt'), 'linha limpa\nA ferramenta não é cara. É barata.\n')
    writeFileSync(join(dir, '_modelo/templates/x.html'), '<p>oi</p>\n<p>Isso n&#227;o &#233; s&#243; um <b>produto</b>, &#xe9; uma experi&#234;ncia.</p>\n' +
      '<p>A ferramenta n&atilde;o &eacute; cara. &Eacute; barata.</p>\n')
    assert.deepEqual(linhas15(gate15(dir)), ['LEIA.txt linha 2', 'README.md linha 3', '_modelo/templates/x.html linha 2', '_modelo/templates/x.html linha 3'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// aspas curvas montadas por codigo, como no Gate 14
test('gate 15 libera trecho entre aspas retas, curvas, crases, aspa que cruza a linha e bloco de codigo', () => {
  const dir = kitFalso()
  const A = String.fromCharCode(0x201c), F = String.fromCharCode(0x201d)
  try {
    writeFileSync(join(dir, 'b.md'), [
      'Evite a construção "Isso não é só um produto, é uma experiência." no texto.',
      `Evite ${A}A ferramenta não é cara. É barata.${F} também.`,
      'O padrão `não é X, é Y` sai da copy.',
      'Exemplo proibido: "Isso não é só um produto,',
      'é uma experiência." fica entre aspas.',
      '```', 'Isso não é só um produto, é uma experiência.', '```',
      '',
      'Isso não é só um produto, é uma experiência.',
      '````md', '```', 'A ferramenta não é cara. É barata.', '```', '````',
    ].join('\n') + '\n')
    const g = gate15(dir)
    assert.ok(g.length > 0, 'canario: o gate rodou e achou a linha sem aspas')
    assert.deepEqual(linhas15(g), ['b.md linha 10'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// o RESPONDA-AQUI.txt da pasta-mae guarda as respostas do aluno, com as palavras dele
// Rodada 5.28 (ata, T11): o MCP do navegador se instala na versao sondada na bancada e diz qual
// navegador usa (o isolado, limpo a cada vez, ou o dedicado pela porta). O nome do pacote vai em
// pedacos, porque este arquivo vai no kit e o proprio Gate 16 o varre.
test('gate 16 reprova o Playwright MCP sem versao fixa ou sem isolated nem cdp-endpoint e aceita a forma fixa', () => {
  const pacote = '@playwright/' + 'mcp'
  const linhas = [
    `claude mcp add playwright -- npx ${pacote}@latest --isolated`,
    `claude mcp add playwright -- npx ${pacote} --isolated`,
    `claude mcp add playwright -- npx ${pacote}@0.0.83 --output-dir dados/navegador-saida`,
    `claude mcp add playwright -- npx ${pacote}@0.0.83 --isolated --output-dir dados/navegador-saida`,
    `claude mcp add navegador -- npx ${pacote}@0.0.83 --cdp-endpoint http://127.0.0.1:9333`,
  ]
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/skills/x'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/skills/x/SKILL.md'), linhas.join('\n') + '\n')
    writeFileSync(join(dir, '_modelo/.claude/skills/x/y.mjs'), `// ${linhas[0]}\n`)
    // 5.54 (B1): o ligar-mcp.mjs guarda a linha no array de args; versao solta ali reprova, a fixa passa
    writeFileSync(join(dir, '_modelo/.claude/skills/x/ligar-mcp.mjs'), [
      `  playwright: () => ['${pacote}', '--isolated', '--output-dir', 'dados/navegador-saida'],`,
      `  playwright: () => ['${pacote}@0.0.83', '--isolated', '--output-dir', 'dados/navegador-saida'],`,
    ].join('\n') + '\n')
    const do16 = rodarGates(dir, { proibidos: [] }).falhas.filter(f => f.gate === 16)
    assert.ok(do16.length > 0, 'canario: o gate 16 acusou alguma coisa')
    assert.deepEqual(do16.map(f => `${f.arquivo} ${f.detalhe.split(':')[0]}`).sort(),
      ['_modelo/.claude/skills/x/SKILL.md linha 1', '_modelo/.claude/skills/x/SKILL.md linha 2', '_modelo/.claude/skills/x/SKILL.md linha 3', '_modelo/.claude/skills/x/ligar-mcp.mjs linha 1', '_modelo/.claude/skills/x/y.mjs linha 1'])
    assert.ok(do16.every(f => /fixar a versao sondada na bancada e dizer qual navegador usa/.test(f.detalhe)))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// Rodada 5.29 (C1a): com --isolated junto do --cdp-endpoint o servidor sobe sem erro e o --isolated vence
// calado, abrindo outro navegador em vez do Chrome dedicado. A linha com os dois reprova.
test('gate 16 reprova o Playwright MCP com isolated e cdp-endpoint juntos', () => {
  const pacote = '@playwright/' + 'mcp'
  const dir = kitFalso()
  try {
    mkdirSync(join(dir, '_modelo/.claude/skills/x'), { recursive: true })
    writeFileSync(join(dir, '_modelo/.claude/skills/x/SKILL.md'), [
      `claude mcp add navegador -- npx ${pacote}@0.0.83 --isolated --cdp-endpoint http://127.0.0.1:<porta>`,
      `claude mcp add navegador -- npx ${pacote}@0.0.83 --cdp-endpoint http://127.0.0.1:<porta> --output-dir dados/navegador-saida`,
    ].join('\n') + '\n')
    const do16 = rodarGates(dir, { proibidos: [] }).falhas.filter(f => f.gate === 16)
    assert.ok(do16.length > 0, 'canario: o gate 16 acusou alguma coisa')
    assert.deepEqual(do16.map(f => `${f.arquivo} ${f.detalhe.split(':')[0]}`), ['_modelo/.claude/skills/x/SKILL.md linha 1'])
    assert.ok(do16[0].detalhe.includes('escolha um: --isolated (limpo) ou --cdp-endpoint (o Chrome dedicado)'), do16[0].detalhe)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('gate 15 nao le .mjs, fixtures nem as respostas do RESPONDA-AQUI.txt', () => {
  const dir = kitFalso()
  try {
    writeFileSync(join(dir, 'RESPONDA-AQUI.txt'), 'Sua resposta:\nA loja não é física, é online.\n')
    mkdirSync(join(dir, '_modelo/x/fixtures'), { recursive: true })
    writeFileSync(join(dir, '_modelo/x/a.mjs'), '// Isso não é só um produto, é uma experiência.\n')
    writeFileSync(join(dir, '_modelo/x/fixtures/pagina.html'), '<p>Isso não é só um produto, é uma experiência.</p>\n')
    writeFileSync(join(dir, '_modelo/x/c.md'), 'Isso não é só um produto, é uma experiência.\n')
    assert.deepEqual(linhas15(gate15(dir)), ['_modelo/x/c.md linha 1'])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
