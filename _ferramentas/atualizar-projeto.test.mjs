// Testes do motor de atualizacao de projeto.
// Rodar: node --test _ferramentas/atualizar-projeto.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { hashArquivo, montarPlano, aplicarPlano, desfazer, registrarMudanca, mesclarSettings, resumo, TIRADAS_DO_KIT, compararMae, PERMISSOES_DO_KIT, lerMudancas, listar, avisosDoBackup } from './atualizar-projeto.mjs'
import { spawnSync } from 'node:child_process'

// fileURLToPath, e nao URL.pathname: no Windows o pathname vem com barra sobrando.
const MOTOR = fileURLToPath(new URL('./atualizar-projeto.mjs', import.meta.url))
const CRLF = String.fromCharCode(13, 10)

const COMPONENTES = {
  componentes: {
    nucleo: { depende: [], caminhos: ['.claude/skills/iniciar/'] },
    bastao: { depende: [], caminhos: ['.claude/skills/bastao/'] },
    checar: { depende: ['nucleo'], caminhos: ['.claude/skills/checar/'] },
  },
  mistos: ['AGENTS.md'],
  ignorar: { pastas: ['templates/'], arquivos: ['README.md'], finais: ['.test.mjs'] },
}

function escrever(base, arquivos) {
  for (const [rel, txt] of Object.entries(arquivos)) {
    const p = join(base, rel)
    mkdirSync(dirname(p), { recursive: true })
    writeFileSync(p, txt)
  }
}

// Kit de mentira. modelo: o _modelo de agora. historico: { caminho: { conteudo: versao } }.
// Todo arquivo do modelo de agora entra na tabela como 3.5, como o gerador faz.
function montarKit(raiz, modelo, historico = {}) {
  const kit = join(raiz, 'kit')
  escrever(join(kit, '_modelo'), modelo)
  const arquivos = {}
  for (const [rel, versoes] of Object.entries(historico)) {
    arquivos[rel] = {}
    for (const [conteudo, versao] of Object.entries(versoes)) arquivos[rel][hashArquivo(Buffer.from(conteudo))] = versao
  }
  for (const [rel, txt] of Object.entries(modelo)) {
    arquivos[rel] ??= {}
    arquivos[rel][hashArquivo(Buffer.from(txt))] ??= '3.5'
  }
  escrever(kit, {
    VERSAO: '3.5\n',
    '_ferramentas/componentes.json': JSON.stringify(COMPONENTES),
    '_ferramentas/impressoes.json': JSON.stringify({ versao: '3.5', arquivos }),
  })
  return kit
}

function montarProjeto(raiz, arquivos) {
  const projeto = join(raiz, 'projeto')
  escrever(projeto, { '_contexto/empresa.md': 'minha empresa\n', ...arquivos })
  return projeto
}

function comPasta(fn) {
  const raiz = mkdtempSync(join(tmpdir(), 'atualizar-'))
  try { return fn(raiz) } finally { rmSync(raiz, { recursive: true, force: true }) }
}

const acaoDe = (plano, caminho) => plano.itens.find(i => i.caminho === caminho)?.acao
const INICIAR = '.claude/skills/iniciar/SKILL.md'
const BASTAO = '.claude/skills/bastao/SKILL.md'
const CHECAR = '.claude/skills/checar/SKILL.md'
const SETUP = '.claude/skills/setup/SKILL.md'

test('arquivo intocado de versao antiga e trocado sem perguntar', () => comPasta(raiz => {
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n' }, { [INICIAR]: { 'velho\n': '3.0' } })
  const projeto = montarProjeto(raiz, { [INICIAR]: 'velho\n' })
  const plano = montarPlano({ kit, projeto })
  assert.equal(acaoDe(plano, INICIAR), 'trocar')
  assert.equal(plano.itens.find(i => i.caminho === INICIAR).de, '3.0')
}))

test('CRLF e LF contam como o mesmo arquivo', () => comPasta(raiz => {
  assert.equal(hashArquivo(Buffer.from('a' + CRLF + 'b' + CRLF)), hashArquivo(Buffer.from('a\nb\n')))
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n' }, { [INICIAR]: { 'velho\n': '3.0' } })
  const projeto = montarProjeto(raiz, { [INICIAR]: 'velho' + CRLF })
  assert.equal(acaoDe(montarPlano({ kit, projeto }), INICIAR), 'trocar')
}))

test('arquivo mexido pela pessoa vira pergunta', () => comPasta(raiz => {
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n' }, { [INICIAR]: { 'velho\n': '3.0' } })
  const projeto = montarProjeto(raiz, { [INICIAR]: 'velho com nota minha\n' })
  assert.equal(acaoDe(montarPlano({ kit, projeto }), INICIAR), 'perguntar')
}))

test('arquivo igual ao kit fica como igual', () => comPasta(raiz => {
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n' })
  const projeto = montarProjeto(raiz, { [INICIAR]: 'novo\n' })
  assert.equal(acaoDe(montarPlano({ kit, projeto }), INICIAR), 'igual')
}))

test('arquivo que falta num componente instalado e adicionado', () => comPasta(raiz => {
  const extra = '.claude/skills/iniciar/extra.mjs'
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n', [extra]: 'x\n' })
  const projeto = montarProjeto(raiz, { [INICIAR]: 'novo\n' })
  assert.equal(acaoDe(montarPlano({ kit, projeto }), extra), 'adicionar')
}))

test('componente novo so entra escolhido, e puxa a dependencia', () => comPasta(raiz => {
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n', [CHECAR]: 'checar\n' })
  const projeto = montarProjeto(raiz, {})
  const quieto = montarPlano({ kit, projeto })
  assert.equal(quieto.itens.length, 0)
  assert.equal(quieto.componentes.checar, 'disponivel')
  const plano = montarPlano({ kit, projeto, escolhidos: ['checar'] })
  assert.equal(plano.componentes.checar, 'escolhido')
  assert.equal(plano.componentes.nucleo, 'puxado')
  assert.equal(plano.puxadoPor.nucleo, 'checar')
  assert.equal(acaoDe(plano, CHECAR), 'adicionar')
  assert.equal(acaoDe(plano, INICIAR), 'adicionar')
}))

test('componente desconhecido estoura', () => comPasta(raiz => {
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n' })
  const projeto = montarProjeto(raiz, {})
  assert.throws(() => montarPlano({ kit, projeto, escolhidos: ['nao-existe'] }), /componente desconhecido/)
}))

test('arquivo que saiu do kit: intocado sugere remover, mexido fica quieto', () => comPasta(raiz => {
  const outra = '.claude/skills/outra/SKILL.md'
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n' }, { [SETUP]: { 'setup velho\n': '3.0' }, [outra]: { 'x\n': '3.0' } })
  const projeto = montarProjeto(raiz, { [SETUP]: 'setup velho\n', [outra]: 'x mexido\n' })
  const plano = montarPlano({ kit, projeto })
  assert.equal(acaoDe(plano, SETUP), 'sugerir-remover')
  assert.equal(acaoDe(plano, outra), undefined)
}))

test('semente, misto e skill do projeto nunca entram no plano', () => comPasta(raiz => {
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n', '_contexto/empresa.md': 'molde\n', 'AGENTS.md': 'kit\n' })
  const projeto = montarProjeto(raiz, { [INICIAR]: 'novo\n', 'AGENTS.md': 'meu\n', '.claude/skills/pauta/SKILL.md': 'minha\n' })
  const plano = montarPlano({ kit, projeto })
  for (const c of ['_contexto/empresa.md', 'AGENTS.md', '.claude/skills/pauta/SKILL.md']) assert.equal(acaoDe(plano, c), undefined, c)
  assert.deepEqual(plano.mistos, ['AGENTS.md'])
}))

test('versao do projeto: o recibo manda; sem recibo, estima pela mais nova que bateu', () => comPasta(raiz => {
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n', [BASTAO]: 'b35\n' },
    { [INICIAR]: { 'velho\n': '3.0' }, [BASTAO]: { 'b34\n': '3.4' } })
  const projeto = montarProjeto(raiz, { [INICIAR]: 'velho\n', [BASTAO]: 'b34\n' })
  const sem = montarPlano({ kit, projeto })
  assert.equal(sem.versaoProjeto, '3.4')
  assert.equal(sem.versaoEstimada, true)
  escrever(projeto, { '.sabinos/instalado.json': JSON.stringify({ versao: '3.3', arquivos: {}, mudancas: {} }) })
  const com = montarPlano({ kit, projeto })
  assert.equal(com.versaoProjeto, '3.3')
  assert.equal(com.versaoEstimada, false)
}))

// cenario comum: iniciar intocado (troca), bastao mexido (pergunta), setup saiu do kit
function cenario(raiz) {
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n', [BASTAO]: 'bastao novo\n', 'AGENTS.md': 'kit\n' },
    { [INICIAR]: { 'velho\n': '3.0' }, [BASTAO]: { 'bastao velho\n': '3.0' }, [SETUP]: { 'setup\n': '3.0' } })
  const projeto = montarProjeto(raiz, {
    [INICIAR]: 'velho' + CRLF, [BASTAO]: 'bastao com nota minha\n', [SETUP]: 'setup\n', 'AGENTS.md': 'meu agents\n',
  })
  return { kit, projeto }
}
const ler = (projeto, rel) => readFileSync(join(projeto, rel), 'utf8')

test('aplicar copia so o aprovado, guarda backup e o recibo nao abencoa o mexido', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  const r = aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }) })
  assert.equal(ler(projeto, INICIAR), 'novo\n')
  assert.equal(ler(projeto, BASTAO), 'bastao com nota minha\n')
  assert.ok(existsSync(join(projeto, SETUP)), 'sugerir-remover nao sai sem aprovacao')
  const backup = join(projeto, '.sabinos', r.backup, 'arquivos')
  assert.equal(readFileSync(join(backup, INICIAR), 'utf8'), 'velho' + CRLF)
  assert.equal(readFileSync(join(backup, 'AGENTS.md'), 'utf8'), 'meu agents\n', 'misto sempre entra no backup')
  const recibo = JSON.parse(ler(projeto, '.sabinos/instalado.json'))
  assert.equal(recibo.versao, '3.5')
  assert.ok(recibo.arquivos[INICIAR])
  assert.equal(recibo.arquivos[BASTAO], undefined, 'arquivo mexido nao entra no recibo')
  assert.equal(acaoDe(montarPlano({ kit, projeto }), BASTAO), 'perguntar', 'continua perguntando na proxima')
}))

test('aplicar com tambem troca o mexido e remove o que saiu, com a pasta vazia junto', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }), tambem: [BASTAO, SETUP] })
  assert.equal(ler(projeto, BASTAO), 'bastao novo\n')
  assert.ok(!existsSync(join(projeto, '.claude/skills/setup')))
}))

test('aplicar recusa aprovar caminho que nao e pergunta nem sugestao', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  assert.throws(() => aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }), tambem: ['_contexto/empresa.md'] }), /fora do plano/)
}))

test('desfazer volta os bytes de antes e apaga o que entrou', () => comPasta(raiz => {
  const extra = '.claude/skills/iniciar/extra.mjs'
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n', [extra]: 'x\n' }, { [INICIAR]: { 'velho\n': '3.0' } })
  const projeto = montarProjeto(raiz, { [INICIAR]: 'velho' + CRLF })
  const r = aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }) })
  assert.ok(existsSync(join(projeto, extra)))
  desfazer({ projeto, backup: r.backup })
  assert.equal(ler(projeto, INICIAR), 'velho' + CRLF)
  assert.ok(!existsSync(join(projeto, extra)))
  assert.ok(!existsSync(join(projeto, '.sabinos/instalado.json')), 'recibo que nao existia sai junto')
}))

test('registrar mudanca grava no recibo e recusa estado invalido', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }) })
  registrarMudanca({ projeto, id: 'regra-trava', estado: 'recusada', agora: new Date('2026-09-22T10:00:00Z') })
  assert.equal(JSON.parse(ler(projeto, '.sabinos/instalado.json')).mudancas['regra-trava'], 'recusada 2026-09-22')
  assert.throws(() => registrarMudanca({ projeto, id: 'x', estado: 'talvez' }), /estado invalido/)
}))

test('recibo e mudanca levam a data do relogio da pessoa, nunca a de UTC', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  const noite = new Date(2026, 9, 5, 23, 30)   // 23h30 local: em UTC no Brasil ja seria dia 6
  aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }), agora: noite })
  registrarMudanca({ projeto, id: 'regra-trava', estado: 'aplicada', agora: noite })
  const r = JSON.parse(ler(projeto, '.sabinos/instalado.json'))
  assert.equal(r.data, '2026-10-05')
  assert.equal(r.mudancas['regra-trava'], 'aplicada 2026-10-05')
}))

// linha de comando: roda o motor de verdade, como a skill roda
function rodar(args, env = process.env) {
  try {
    return { saida: execFileSync(process.execPath, [MOTOR, ...args], { encoding: 'utf8', stdio: 'pipe', env }), codigo: 0 }
  } catch (e) {
    return { saida: (e.stdout || '') + (e.stderr || ''), codigo: e.status }
  }
}

test('linha de comando: opcao digitada errada ou sem valor para com erro, sem mexer em nada', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  const errada = rodar(['aplicar', projeto, '--kit', kit, '--tambme', 'checar'])
  assert.equal(errada.codigo, 1)
  assert.match(errada.saida, /opcao desconhecida: --tambme/)
  const sem = rodar(['plano', projeto, '--kit'])
  assert.equal(sem.codigo, 1)
  assert.match(sem.saida, /--kit precisa de um valor/)
  assert.ok(!existsSync(join(projeto, '.sabinos')), 'nada foi gravado')
}))

test('duas copias no mesmo segundo ganham nomes diferentes, na ordem certa', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  const mesmo = new Date(2026, 8, 22, 10, 0, 0)
  const a = aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }), agora: mesmo })
  const b = aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }), agora: mesmo })
  assert.notEqual(a.backup, b.backup)
  assert.ok(b.backup > a.backup, 'a segunda fica com o carimbo um segundo depois')
  const d1 = desfazer({ projeto, backup: b.backup, agora: mesmo })
  const d2 = desfazer({ projeto, backup: a.backup, agora: mesmo })
  assert.notEqual(d1.seguranca, d2.seguranca)
}))

test('linha de comando: plano mostra resumo, aplicar copia o motor pro projeto, conferir fica verde', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  const p = rodar(['plano', projeto, '--kit', kit])
  assert.equal(p.codigo, 0, p.saida)
  assert.match(p.saida, /Troca sem perguntar/)
  assert.ok(existsSync(join(projeto, '.sabinos/plano.json')))
  const a = rodar(['aplicar', projeto])
  assert.equal(a.codigo, 0, a.saida)
  assert.ok(existsSync(join(projeto, '.sabinos/atualizar-projeto.mjs')), 'desfazer precisa funcionar sem o kit baixado')
  assert.ok(!existsSync(join(projeto, '.sabinos/plano.json')))
  const c = rodar(['conferir', projeto, '--kit', kit])
  assert.equal(c.codigo, 0, c.saida)
  assert.match(c.saida, /em dia/)
}))

test('linha de comando: aplicar sem plano, com plano velho, ou fora de projeto falha', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  const semPlano = rodar(['aplicar', projeto])
  assert.equal(semPlano.codigo, 1)
  assert.match(semPlano.saida, /rode "plano"/)
  rodar(['plano', projeto, '--kit', kit])
  writeFileSync(join(projeto, INICIAR), 'mexi depois do plano\n')
  const velho = rodar(['aplicar', projeto])
  assert.equal(velho.codigo, 1)
  assert.match(velho.saida, /mudou depois do plano/)
  const fora = rodar(['plano', join(raiz, 'kit'), '--kit', kit])
  assert.equal(fora.codigo, 1)
  assert.match(fora.saida, /nao parece projeto/)
}))

test('desfazer devolve o arquivo removido e o mexido aprovado, com os bytes de antes', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  const r = aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }), tambem: [SETUP, BASTAO] })
  desfazer({ projeto, backup: r.backup, agora: new Date('2026-09-22T10:00:00Z') })
  assert.equal(ler(projeto, SETUP), 'setup\n')
  assert.equal(ler(projeto, BASTAO), 'bastao com nota minha\n')
}))

test('desfazer guarda copia de seguranca do estado atual antes de mexer, e usa o backup renomeado', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  const r = aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }) })
  writeFileSync(join(projeto, 'AGENTS.md'), 'editado depois\n')
  writeFileSync(join(projeto, INICIAR), 'novo\nnota extra\n')
  const d = desfazer({ projeto, backup: r.backup, agora: new Date('2026-09-22T10:00:00Z') })
  assert.match(d.seguranca, /^antes-desfazer-\d{8}-\d{6}$/)
  assert.ok(!existsSync(join(projeto, '.sabinos', r.backup)), 'o backup usado sai do nome antigo')
  assert.ok(existsSync(join(projeto, '.sabinos', `desfeito-${r.backup}`)), 'e vira desfeito-<nome>')
  const arquivosSeguranca = join(projeto, '.sabinos', d.seguranca, 'arquivos')
  assert.equal(readFileSync(join(arquivosSeguranca, 'AGENTS.md'), 'utf8'), 'editado depois\n')
}))

test('a copia de seguranca do desfazer pode ela mesma ser desfeita', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  const r = aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }) })
  writeFileSync(join(projeto, 'AGENTS.md'), 'editado depois\n')
  const d = desfazer({ projeto, backup: r.backup, agora: new Date('2026-09-22T10:00:00Z') })
  assert.equal(ler(projeto, 'AGENTS.md'), 'meu agents\n', 'o primeiro desfazer volta pro estado de antes de aplicar')
  desfazer({ projeto, backup: d.seguranca, agora: new Date('2026-09-22T10:05:00Z') })
  assert.equal(ler(projeto, 'AGENTS.md'), 'editado depois\n', 'desfazer a copia de seguranca traz de volta o que tinha antes dela')
}))

test('linha de comando desfazer escolhe a copia mais nova pela data no nome, nao pela ordem alfabetica', () => comPasta(raiz => {
  const projeto = montarProjeto(raiz, {})
  const dir = join(projeto, '.sabinos')
  for (const nome of ['antes-3.9-20260101-100000', 'antes-3.10-20260102-100000']) {
    mkdirSync(join(dir, nome, 'arquivos'), { recursive: true })
    writeFileSync(join(dir, nome, 'adicionados.json'), '[]')
  }
  const r = rodar(['desfazer', projeto])
  assert.equal(r.codigo, 0, r.saida)
  assert.match(r.saida, /Usando a mais nova \(antes-3\.10-20260102-100000\)/)
}))

const GITIGNORE = ['antes-*/', 'desfeito-*/', 'plano.json']
const linhasDe = (projeto) => ler(projeto, '.sabinos/.gitignore').split(/\r?\n/).filter(Boolean)

test('plano cria .sabinos/.gitignore com as tres linhas, e rodar de novo nao duplica', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  assert.equal(rodar(['plano', projeto, '--kit', kit]).codigo, 0)
  assert.deepEqual(linhasDe(projeto), GITIGNORE)
  assert.equal(rodar(['plano', projeto, '--kit', kit]).codigo, 0)
  assert.deepEqual(linhasDe(projeto), GITIGNORE)
}))

test('.gitignore da .sabinos: linha que a pessoa pos fica, e so entra o que falta', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  escrever(projeto, { '.sabinos/.gitignore': 'minha-linha' + CRLF + 'plano.json' + CRLF })
  assert.equal(rodar(['plano', projeto, '--kit', kit]).codigo, 0)
  assert.deepEqual(linhasDe(projeto), ['minha-linha', 'plano.json', 'antes-*/', 'desfeito-*/'])
  assert.ok(!/[^\r]\n/.test(ler(projeto, '.sabinos/.gitignore')), 'arquivo CRLF continua CRLF')
}))

test('aplicarPlano tambem garante o .gitignore da .sabinos', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }) })
  assert.deepEqual(linhasDe(projeto), GITIGNORE)
}))

test('aplicar em projeto sem recibo e tudo igual só registra, sem pasta antes-', () => comPasta(raiz => {
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n', 'AGENTS.md': 'kit\n' })
  const projeto = montarProjeto(raiz, { [INICIAR]: 'novo\n', 'AGENTS.md': 'kit\n' })
  const r = aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }), registro: true })
  assert.ok(existsSync(join(projeto, '.sabinos/instalado.json')), 'canario: o recibo foi gravado')
  const nomes = readdirSync(join(projeto, '.sabinos'))
  assert.ok(nomes.length > 0, 'canario: .sabinos nao esta vazia')
  assert.deepEqual(nomes.filter(n => n.startsWith('antes-')), [])
  assert.equal(r.backup, null)
}))

test('atualizacao de projeto antigo sem recibo e tudo igual guarda o misto (sem --registro)', () => comPasta(raiz => {
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n', 'AGENTS.md': 'kit\n' })
  const projeto = montarProjeto(raiz, { [INICIAR]: 'novo\n', 'AGENTS.md': 'do usuario\n' })
  const plano = montarPlano({ kit, projeto })
  assert.ok(plano.mistos.includes('AGENTS.md'), 'canario: AGENTS.md e misto no plano')
  const r = aplicarPlano({ kit, projeto, plano })
  assert.ok(r.backup, 'sem copia, o desfazer nao volta o AGENTS.md que a conversa mexer')
  assert.equal(ler(projeto, `.sabinos/${r.backup}/arquivos/AGENTS.md`), 'do usuario\n')
}))

test('linha de comando: registro do setup, depois atualizacao, desfazer sem --backup acha uma copia só', () => comPasta(raiz => {
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n', 'AGENTS.md': 'kit\n' })
  const projeto = montarProjeto(raiz, { [INICIAR]: 'novo\n', 'AGENTS.md': 'kit\n' })
  assert.equal(rodar(['plano', projeto, '--kit', kit]).codigo, 0)
  const reg = rodar(['aplicar', projeto, '--registro'])
  assert.equal(reg.codigo, 0, reg.saida)
  assert.match(reg.saida, /Nada trocado; so o registro da versao\./)
  const kit2 = montarKit(join(raiz, 'v2'), { [INICIAR]: 'mais novo\n', 'AGENTS.md': 'kit\n' }, { [INICIAR]: { 'novo\n': '3.4' } })
  assert.equal(rodar(['plano', projeto, '--kit', kit2]).codigo, 0)
  const ap = rodar(['aplicar', projeto])
  assert.match(ap.saida, /Copia de seguranca: /, 'canario: a atualizacao de verdade fez copia')
  const d = rodar(['desfazer', projeto])
  assert.equal(d.codigo, 0, d.saida)
  assert.ok(!/Outras:/.test(d.saida), d.saida)
  assert.equal(ler(projeto, INICIAR), 'novo\n')
}))

// 5.60 (bloco 3): o /atualizar-sabinos le so o que falta decidir. Entrada fora do recibo e com Desde
// depois da versaoBase; "Desde a 5.49" na prosa nunca e lido como campo.
const MUDANCAS_FALSO = [
  '# Mudancas', '', '## Como usar (instrução pro agente)', '', '1. Migrar o CLAUDE.md antes do AGENTS.md.', '',
  '## velha', '', '**Desde:** 3.4', '**Pra você:** pv velha.', '**O que é:** a.', '**Te afeta se:** t velha.', '**Como testar:** x.', '',
  '## meio', '', '**Desde:** 3.5', '**Pra você:** pv meio.', '**O que é:** Desde a 9.9 na prosa.', '**Te afeta se:** t meio.', '**Como testar:** x.', '',
  '## nova', '', '**Desde:** 3.6', '**Pra você:** pv nova.', '**O que é:** a.', '**Te afeta se:** t nova.', '**Como testar:** x.', '',
  '## sem-carimbo', '', '**Desde:** próxima', '**Pra você:** pv sc.', '**O que é:** a.', '**Te afeta se:** t sc.', '**Como testar:** x.', '',
].join(CRLF)
function kitComMudancas(raiz) {
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n', 'AGENTS.md': 'kit\n' })
  escrever(kit, { '_ferramentas/mudancas.md': MUDANCAS_FALSO })
  return kit
}
const idsDe = saida => saida.split('\n').filter(l => / \| Desde /.test(l)).map(l => l.split(' | ')[0])
const recibo = projeto => JSON.parse(ler(projeto, '.sabinos/instalado.json'))

test('pendentes: corta pela versaoBase, pula o id do recibo, e proxima ou sem base sempre entra', () => comPasta(raiz => {
  const kit = kitComMudancas(raiz)
  const projeto = montarProjeto(raiz, { [INICIAR]: 'novo\n', 'AGENTS.md': 'kit\n' })
  const semRecibo = rodar(['pendentes', projeto, '--kit', kit])
  assert.equal(semRecibo.codigo, 0, semRecibo.saida)
  assert.deepEqual(idsDe(semRecibo.saida), ['velha', 'meio', 'nova', 'sem-carimbo'], 'canario: sem base, todas entram')
  assert.match(semRecibo.saida, /sem versao base/)
  escrever(projeto, { '.sabinos/instalado.json': JSON.stringify({ versao: '3.5', arquivos: {}, mudancas: { nova: 'recusada 2026-11-12' }, versaoBase: '3.4' }) })
  const r = rodar(['pendentes', projeto, '--kit', kit])
  assert.deepEqual(idsDe(r.saida), ['meio', 'sem-carimbo'])
  assert.ok(r.saida.includes('meio | Desde 3.5 | Te afeta se: t meio. | Pra você: pv meio.'), r.saida)
  assert.match(r.saida, /faltam 2\s*$/)
  assert.ok(r.saida.startsWith('## Como usar') && r.saida.includes('Migrar o CLAUDE.md'), 'o Como usar vem antes da lista')
  escrever(projeto, { '.sabinos/instalado.json': JSON.stringify({ versao: '3.5', arquivos: {}, mudancas: {}, versaoBase: '3.6' }) })
  assert.deepEqual(idsDe(rodar(['pendentes', projeto, '--kit', kit]).saida), ['sem-carimbo'], 'a prosa "Desde a 9.9" nao vira campo')
}))

// 5.96 (bloco C): entrada com o campo Saiu e historico de recurso que saiu do kit; o pendentes nunca a lista,
// mas o --id ainda imprime. No kit de verdade, o projeto anterior a 5.26 sem o relogar.mjs deixa de receber a
// oferta do relogin automatico e recebe a do Chrome de leitura
test('pendentes: entrada com Saiu nunca entra, e o relogin automatico do kit saiu da oferta', () => comPasta(raiz => {
  const kit = kitComMudancas(raiz)
  const saiu = ['', '## retirada', '', '**Desde:** 3.6', '**Pra você:** pv r.', '**O que é:** a.', '**Te afeta se:** t r.', '**Como testar:** x.', '**Saiu:** 3.7. Fica so como historico.', ''].join(CRLF)
  writeFileSync(join(kit, '_ferramentas', 'mudancas.md'), MUDANCAS_FALSO + saiu)
  const projeto = montarProjeto(raiz, { [INICIAR]: 'novo\n' })
  const r = rodar(['pendentes', projeto, '--kit', kit])
  assert.deepEqual(idsDe(r.saida), ['velha', 'meio', 'nova', 'sem-carimbo'], 'canario: as outras seguem; a retirada nao entra')
  const id = rodar(['pendentes', projeto, '--kit', kit, '--id', 'retirada'])
  assert.equal(id.codigo, 0, id.saida)
  assert.ok(id.saida.includes('**Saiu:** 3.7'), 'o --id ainda imprime a historica')
  const real = fileURLToPath(new URL('..', import.meta.url))
  const { entradas } = lerMudancas(readFileSync(join(real, '_ferramentas', 'mudancas.md'), 'utf8'))
  assert.ok(entradas.find(e => e.id === 'relogin-automatico')?.saiu, 'a entrada do relogin carrega o Saiu')
  escrever(projeto, { '.sabinos/instalado.json': JSON.stringify({ versao: '5.20', arquivos: {}, mudancas: {}, versaoBase: '5.20' }) })
  const ids = idsDe(rodar(['pendentes', projeto, '--kit', real]).saida)
  assert.ok(ids.includes('ml-chrome-de-leitura') && ids.includes('regra-senha-no-env'), 'canario: o projeto 5.20 recebe as entradas de depois')
  assert.equal(ids.includes('relogin-automatico'), false, 'o projeto 5.20 recebe a oferta do relogin que saiu')
}))

// verificacao interna da 5.96: a regra-senha-de-site (5.26) segue na oferta, porque a troca da regra 15 em
// projeto anterior a 5.26 depende dela, mas o texto dela nao pode mandar ligar o login automatico que saiu
test('mudancas.md: entrada que o pendentes oferece nao manda ligar o login automatico que saiu', () => {
  const LIGAR = /ligar\p{L}* (?:o |isso )?(?:re)?login autom/iu
  assert.ok(LIGAR.test('a senha de site só fica guardada se você ligar o login automático daquela conta'), 'canario: a frase velha casa')
  assert.ok(LIGAR.test('salvo na conta em que você ligar o relogin automático'), 'canario: a do relogin casa')
  const real = fileURLToPath(new URL('..', import.meta.url))
  const { entradas } = lerMudancas(readFileSync(join(real, '_ferramentas', 'mudancas.md'), 'utf8'))
  const oferecidas = entradas.filter(e => !e.saiu)
  assert.ok(oferecidas.some(e => e.id === 'regra-senha-de-site'), 'canario: a regra-senha-de-site segue na oferta')
  // so o que a entrada conta pra pessoa: o Como aplicar da infra-senha-no-env cita a frase velha pra acha-la
  const conta = e => e.bloco.split('\n').filter(l => l.startsWith('**Pra você:**') || l.startsWith('**O que é:**')).join('\n')
  assert.ok(conta(oferecidas.find(e => e.id === 'regra-senha-de-site')).includes('**O que é:**'), 'canario: o recorte le o O que e')
  assert.deepEqual(oferecidas.filter(e => LIGAR.test(conta(e))).map(e => e.id), [])
})

test('pendentes --id imprime o bloco inteiro; id desconhecido ou kit sem mudancas.md sai 1', () => comPasta(raiz => {
  const kit = kitComMudancas(raiz)
  const projeto = montarProjeto(raiz, { [INICIAR]: 'novo\n' })
  const r = rodar(['pendentes', projeto, '--kit', kit, '--id', 'meio'])
  assert.equal(r.codigo, 0, r.saida)
  assert.ok(r.saida.startsWith('## meio\n') && r.saida.trim().endsWith('**Como testar:** x.') && !r.saida.includes('## nova'), r.saida)
  const x = rodar(['pendentes', projeto, '--kit', kit, '--id', 'fantasma'])
  assert.equal(x.codigo, 1)
  assert.match(x.saida, /entrada desconhecida no mudancas\.md: fantasma/)
  rmSync(join(kit, '_ferramentas', 'mudancas.md'))
  const s = rodar(['pendentes', projeto, '--kit', kit])
  assert.equal(s.codigo, 1)
  assert.match(s.saida, /sem _ferramentas\/mudancas\.md/)
}))

test('versaoBase: o setup (--registro) grava a do kit, o aplicar preserva, e recibo antigo sem base fica sem corte', () => comPasta(raiz => {
  const kit = kitComMudancas(raiz)
  const projeto = montarProjeto(raiz, { [INICIAR]: 'novo\n', 'AGENTS.md': 'kit\n' })
  aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }), registro: true })
  assert.equal(recibo(projeto).versaoBase, '3.5')
  assert.deepEqual(idsDe(rodar(['pendentes', projeto, '--kit', kit]).saida), ['nova', 'sem-carimbo'], 'aluno novo nao recebe o que o molde ja trouxe')
  const kit2 = montarKit(join(raiz, 'v2'), { [INICIAR]: 'mais novo\n', 'AGENTS.md': 'kit\n' }, { [INICIAR]: { 'novo\n': '3.5' } })
  writeFileSync(join(kit2, 'VERSAO'), '3.6\n')
  aplicarPlano({ kit: kit2, projeto, plano: montarPlano({ kit: kit2, projeto }) })
  assert.equal(recibo(projeto).versaoBase, '3.5', 'a base fica, nunca vira a versao de antes')
  const antigo = montarProjeto(join(raiz, 'antigo'), { [INICIAR]: 'novo\n', 'AGENTS.md': 'kit\n' })
  escrever(antigo, { '.sabinos/instalado.json': JSON.stringify({ versao: '3.4', arquivos: {}, mudancas: {} }) })
  aplicarPlano({ kit, projeto: antigo, plano: montarPlano({ kit, projeto: antigo }), registro: true })
  assert.equal(recibo(antigo).versaoBase, null)
  const sem = montarProjeto(join(raiz, 'sem'), { [INICIAR]: 'novo\n', 'AGENTS.md': 'kit\n' })
  aplicarPlano({ kit, projeto: sem, plano: montarPlano({ kit, projeto: sem }) })
  assert.equal(recibo(sem).versaoBase, null, 'projeto sem recibo atualizado sem --registro nao ganha corte')
}))

test('linha de comando: registrar rodado de outra pasta (a pasta-mae) grava no recibo do projeto', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }) })
  const mae = join(raiz, 'mae')
  mkdirSync(mae)
  const r = execFileSync(process.execPath, [MOTOR, 'registrar', projeto, 'skill-pedir', 'aplicada'], { cwd: mae, encoding: 'utf8' })
  assert.match(r, /Registrado: skill-pedir aplicada/)
  assert.match(JSON.parse(ler(projeto, '.sabinos/instalado.json')).mudancas['skill-pedir'], /^aplicada /)
  assert.ok(!existsSync(join(mae, '.sabinos')), 'nada gravado na pasta de onde rodou')
}))

test('linha de comando: desfazer duas vezes sem --backup nao reaplica a atualizacao', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  assert.equal(rodar(['plano', projeto, '--kit', kit]).codigo, 0)
  assert.equal(rodar(['aplicar', projeto]).codigo, 0)
  const um = rodar(['desfazer', projeto])
  assert.equal(um.codigo, 0, um.saida)
  assert.equal(ler(projeto, INICIAR), 'velho' + CRLF)
  const dois = rodar(['desfazer', projeto])
  assert.equal(dois.codigo, 1, dois.saida)
  assert.match(dois.saida, /nenhuma copia/)
  assert.equal(ler(projeto, INICIAR), 'velho' + CRLF, 'a atualizacao nao voltou')
}))

test('desfazer: se nao der pra renomear a pasta, restaura mesmo assim e avisa', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  const r = aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }) })
  escrever(projeto, { [`.sabinos/desfeito-${r.backup}/ocupado.txt`]: 'x\n' })
  const d = desfazer({ projeto, backup: r.backup, agora: new Date('2026-09-22T10:00:00Z') })
  assert.equal(d.renomeado, false)
  assert.equal(ler(projeto, INICIAR), 'velho' + CRLF, 'os arquivos ja voltaram')
  assert.ok(existsSync(join(projeto, '.sabinos', r.backup)), 'a pasta ficou com o nome antigo')
}))

test('linha de comando: desfazer que nao renomeia sai com 0 e manda renomear a mao', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  const r = aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }) })
  escrever(projeto, { [`.sabinos/desfeito-${r.backup}/ocupado.txt`]: 'x\n' })
  const d = rodar(['desfazer', projeto, '--backup', r.backup])
  assert.equal(d.codigo, 0, d.saida)
  assert.match(d.saida, new RegExp(`nao consegui renomear .*${r.backup}; apague ou renomeie a mao`))
}))

test('registrar mudanca sem id recusa antes de gravar', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }) })
  assert.throws(() => registrarMudanca({ projeto, estado: 'aplicada' }), /id obrigatorio/)
}))

// Rodada 5.37: o video saiu do ML, e a gerar-imagens e o video-produto viraram componentes.
// Projeto montado como 5.32 (ML com a gerar-imagens, video com as tres skills), no kit de verdade:
// segue com tudo instalado e nada da gerar-imagens nem do video-produto aparece como saido do kit.
test('projeto 5.32 com o video antigo segue com video-produto e gerar-imagens, sem sugerir remover', () => comPasta(raiz => {
  const kit = fileURLToPath(new URL('../', import.meta.url))
  const skills = ['mercado-livre', 'gerar-imagens', 'configurar-video', 'video-produto', 'editar-video', 'assistir-video']
  const arquivos = { '.sabinos/instalado.json': JSON.stringify({ versao: '5.32', arquivos: {} }) }
  for (const s of skills) arquivos[`.claude/skills/${s}/SKILL.md`] = readFileSync(join(kit, '_modelo', '.claude', 'skills', s, 'SKILL.md'), 'utf8')
  const projeto = montarProjeto(raiz, arquivos)
  const plano = montarPlano({ kit, projeto })
  for (const c of ['mercado-livre', 'gerar-imagens', 'video', 'video-produto', 'assistir-video']) assert.equal(plano.componentes[c], 'instalado', c)
  assert.deepEqual(Object.keys(plano.puxadoPor).filter(c => c !== 'nucleo'), [])
  const saidos = plano.itens.filter(i => i.acao === 'sugerir-remover').map(i => i.caminho)
  assert.deepEqual(saidos.filter(c => /skills\/(gerar-imagens|video-produto|configurar-video|editar-video)\//.test(c)), [])
  assert.ok(plano.itens.some(i => i.caminho === '.claude/skills/video-produto/SKILL.md' && i.acao === 'igual'), 'canario: o SKILL.md do video-produto entrou no plano')
  assert.ok(!resumo(plano).includes('video-produto,') && !/ainda nao tem:.*(video-produto|gerar-imagens)/.test(resumo(plano)))
}))

// 5.101 (Bloco D): a /atendimento le a conversa exportada do WhatsApp e manda os audios pro transcritor em lote
// da /transcribe; no kit de verdade, so o pacote loja escolhido num projeto vazio traz o transcritor junto
test('5.101 D: so o pacote loja escolhido puxa a /transcribe, com o transcritor em lote', () => comPasta(raiz => {
  const kit = fileURLToPath(new URL('../', import.meta.url))
  const projeto = montarProjeto(raiz, {})
  const plano = montarPlano({ kit, projeto, escolhidos: ['loja'] })
  assert.equal(plano.componentes.loja, 'escolhido')
  assert.equal(plano.componentes.transcribe, 'puxado')
  assert.equal(plano.puxadoPor.transcribe, 'loja')
  assert.equal(plano.componentes.video, 'disponivel', 'canario: o que a loja nao pede fica de fora')
  for (const rel of ['.claude/skills/atendimento/scripts/whatsapp.mjs', '.claude/skills/transcribe/scripts/transcrever_zip.py', '.claude/skills/transcribe/SKILL.md'])
    assert.equal(plano.itens.find(i => i.caminho === rel)?.acao, 'adicionar', rel)
  assert.match(resumo(plano), /Entra junto por dependencia: transcribe \(exigido por loja\)/)
}))

test('componente video depende do assistir-video (o olho final do editar-video usa ele)', () => {
  const real = JSON.parse(readFileSync(fileURLToPath(new URL('./componentes.json', import.meta.url)), 'utf8'))
  assert.deepEqual(real.componentes.video.depende, ['nucleo', 'assistir-video', 'gerar-imagens'])
})

// Rodada 5.28: o settings.json e misto (metade do kit, metade da pessoa). O deny e a trava do MCP
// entram por juncao, sem tirar nada da pessoa. 5.49 (bloco B, 2026-11-03): o kit tirou o deny
// e o SessionStart do barrar-mcp, e so isso sai (TIRADAS_DO_KIT)
const SETTINGS_DO_KIT = JSON.parse(readFileSync(fileURLToPath(new URL('../_modelo/.claude/settings.json', import.meta.url)), 'utf8'))
const ehBlocoMcp = b => (b.hooks || []).some(h => typeof h.command === 'string' && h.command.includes('barrar-mcp.mjs'))
// 5.49 (bloco B): o ask da pessoa era o Read(./.env) antigo, que agora sai; vira um ask dela de verdade
const SETTINGS_DA_PESSOA = {
  permissions: { allow: ['Bash(npm test)'], ask: ['Bash(git push)'], deny: ['Read(./meu/**)'] },
  hooks: {
    PreToolUse: [{ matcher: 'Write', hooks: [{ type: 'command', command: 'node meu-hook.mjs' }] }],
    Stop: [{ hooks: [{ type: 'command', command: 'node outro.mjs' }] }],
  },
}

// 5.52 (chat 3, Task 3c): o kit voltou a ter permissions, so o ask da permissao escrita e o allow da lista fechada
// 5.76 (bloco D, decisao 14): o ask da permissao escrita saiu do kit; falta so o allow
const FALTA_DO_KIT = PERMISSOES_DO_KIT.allow.map(r => `allow ${r}`)
test('mesclarSettings junta a trava do mcp sem tirar nada da pessoa e e idempotente', () => {
  assert.deepEqual(SETTINGS_DO_KIT.permissions, PERMISSOES_DO_KIT, 'canario: o settings do kit traz a lista fechada exportada (5.52)')
  assert.ok(PERMISSOES_DO_KIT.allow.length > 0 && PERMISSOES_DO_KIT.ask === undefined, 'canario: a lista fechada nao veio vazia e nao tem ask')
  const { settings, faltava, tirou } = mesclarSettings(structuredClone(SETTINGS_DA_PESSOA), SETTINGS_DO_KIT)
  // 5.52 (chat 3, Task 3c): allow, ask e deny da pessoa ficam, na frente, e o do kit entra depois
  assert.deepEqual(settings.permissions, {
    allow: [...SETTINGS_DA_PESSOA.permissions.allow, ...PERMISSOES_DO_KIT.allow],
    ask: SETTINGS_DA_PESSOA.permissions.ask,
    deny: SETTINGS_DA_PESSOA.permissions.deny,
  })
  assert.ok(settings.hooks.PreToolUse.some(b => b.matcher === 'Write'), 'o hook da pessoa fica')
  assert.equal(settings.hooks.PreToolUse.filter(ehBlocoMcp).length, 1)
  assert.deepEqual(settings.hooks.PreToolUse.find(ehBlocoMcp), SETTINGS_DO_KIT.hooks.PreToolUse.find(ehBlocoMcp))
  assert.deepEqual(settings.hooks.Stop, SETTINGS_DA_PESSOA.hooks.Stop, 'o Stop sem auto-sync fica como a pessoa deixou')
  // 5.49 (bloco B): o deny e a anotacao do navegador sairam do kit; 5.52 (chat 3): o ask e o allow do kit faltam
  // 5.54 (C2): e o aviso de fechamento nos dois eventos
  assert.deepEqual(faltava, [...FALTA_DO_KIT, 'trava do MCP (barrar-mcp)', 'trava barrar-perigoso (shell e edicao, com onFailure e timeout)', 'trava da hora do diario (hora-diario)', 'trava do heredoc com barra invertida (heredoc-barra)', 'aviso de fechamento (inicio da conversa)', 'aviso de fechamento (antes de compactar)'])
  assert.deepEqual(tirou, [])
  // sem permissions da pessoa, o permissions nasce so com o do kit
  assert.deepEqual(mesclarSettings({}, SETTINGS_DO_KIT).settings.permissions, { allow: PERMISSOES_DO_KIT.allow })
  const segunda = mesclarSettings(structuredClone(settings), SETTINGS_DO_KIT)
  assert.deepEqual(segunda.settings, settings, 'a segunda passada nao muda nada')
  assert.deepEqual(segunda.faltava, [])
  // bloco antigo da trava do mcp (sem o onFailure) e trocado pelo do kit, nunca duplicado
  const velho = structuredClone(settings)
  velho.hooks.PreToolUse.find(ehBlocoMcp).hooks[0].onFailure = undefined
  const trocado = mesclarSettings(JSON.parse(JSON.stringify(velho)), SETTINGS_DO_KIT)
  assert.equal(trocado.settings.hooks.PreToolUse.filter(ehBlocoMcp).length, 1)
  assert.deepEqual(trocado.settings.hooks.PreToolUse.find(ehBlocoMcp), SETTINGS_DO_KIT.hooks.PreToolUse.find(ehBlocoMcp))
  assert.deepEqual(trocado.faltava, ['trava do MCP (barrar-mcp)'])
  // hook da pessoa no mesmo bloco da chamada antiga da trava fica, com o matcher dela (Codex comum)
  const misturado = structuredClone(SETTINGS_DA_PESSOA)
  misturado.hooks.PreToolUse.push({ matcher: 'mcp__x__.*', hooks: [{ type: 'command', command: 'node barrar-mcp.mjs' }, { type: 'command', command: 'node auditoria.mjs' }] })
  misturado.hooks.PreToolUse.push({ matcher: 'Bash', hooks: [{ type: 'command', command: 'node regra.mjs --nome barrar-mcp' }] })
  const junto = mesclarSettings(misturado, SETTINGS_DO_KIT).settings
  assert.ok(junto.hooks.PreToolUse.some(b => b.matcher === 'Bash' && b.hooks[0].command === 'node regra.mjs --nome barrar-mcp'), 'hook que so cita a palavra sumiu')
  assert.ok(junto.hooks.PreToolUse.some(b => b.matcher === 'mcp__x__.*' && b.hooks.length === 1 && b.hooks[0].command === 'node auditoria.mjs'), 'o hook de auditoria da pessoa sumiu')
  assert.equal(junto.hooks.PreToolUse.filter(ehBlocoMcp).length, 1)
  assert.deepEqual(junto.hooks.PreToolUse.find(ehBlocoMcp), SETTINGS_DO_KIT.hooks.PreToolUse.find(ehBlocoMcp))
})

// final do Codex no fechamento da 5.28: so e a trava o hook cujo script e o barrar-mcp.mjs; o nome como
// argumento de outro script fica
test('mesclarSettings guarda hook da pessoa que passa barrar-mcp.mjs como argumento', () => {
  const pessoa = structuredClone(SETTINGS_DA_PESSOA)
  const argumento = 'node auditoria.mjs --arquivo barrar-mcp.mjs'
  pessoa.hooks.PreToolUse.push({ matcher: 'Write', hooks: [{ type: 'command', command: argumento }] })
  pessoa.hooks.PreToolUse.push({ matcher: 'mcp__.*', hooks: [{ type: 'command', command: 'node "C:/Users/Fulano de Tal/p/.claude/hooks/barrar-mcp.mjs"' }] })
  // volta 2 (comum): opcao do node antes do script segue sendo a trava
  pessoa.hooks.PreToolUse.push({ matcher: 'mcp__.*', hooks: [{ type: 'command', command: 'node --no-warnings "C:/Fulano de Tal/.claude/hooks/barrar-mcp.mjs"' }] })
  const { settings } = mesclarSettings(pessoa, SETTINGS_DO_KIT)
  assert.ok(settings.hooks.PreToolUse.some(b => b.matcher === 'Write' && b.hooks[0].command === argumento), 'o hook com o nome no argumento sumiu')
  assert.ok(!JSON.stringify(settings).includes('Fulano de Tal'), 'a chamada antiga da trava, com espaco no caminho, devia sair')
  assert.equal(settings.hooks.PreToolUse.filter(b => b.matcher === 'mcp__.*').length, 1)
})

// 5.76 (bloco D, decisao 14): o projeto da 5.75 tem o bloco do shell sem onFailure nem timeout, nenhum bloco da edicao
// e o ask da permissao escrita. Os dois blocos do kit entram, a chamada velha sai do bloco dela e o ask sai
test('mesclarSettings (5.76) troca a trava do shell, poe a da edicao, tira o ask do autonomia.md e e idempotente', () => {
  const doKit = SETTINGS_DO_KIT.hooks.PreToolUse.filter(b => (b.hooks || []).some(h => /barrar-perigoso\.mjs/.test(h.command)))
  assert.equal(doKit.length, 2, 'canario: o kit tem os dois blocos da barrar-perigoso')
  assert.ok(doKit.every(b => b.hooks[0].onFailure === 'block' && b.hooks[0].timeout === 40), 'canario: onFailure e timeout no kit')
  const comando = 'node "${CLAUDE_PROJECT_DIR}/.claude/hooks/barrar-perigoso.mjs"'
  const da575 = {
    permissions: { ask: ['Edit(/_contexto/autonomia.md)', 'Bash(git push)'], allow: [...PERMISSOES_DO_KIT.allow] },
    hooks: { PreToolUse: [
      { matcher: 'Bash|PowerShell', hooks: [{ type: 'command', command: comando }, { type: 'command', command: 'node meu-log.mjs' }] },
      { matcher: 'Write', hooks: [{ type: 'command', command: 'node meu-hook.mjs --nome barrar-perigoso.mjs' }] },
      SETTINGS_DO_KIT.hooks.PreToolUse.find(ehBlocoMcp),
    ] },
  }
  const { settings, faltava, tirou } = mesclarSettings(structuredClone(da575), SETTINGS_DO_KIT)
  assert.deepEqual(settings.permissions.ask, ['Bash(git push)'], 'o ask do autonomia.md sai e o da pessoa fica')
  assert.ok(tirou.includes('ask Edit(/_contexto/autonomia.md)'), tirou.join(', '))
  assert.ok(faltava.includes('trava barrar-perigoso (shell e edicao, com onFailure e timeout)'), faltava.join(', '))
  const pre = settings.hooks.PreToolUse
  for (const k of doKit) assert.equal(pre.filter(b => JSON.stringify(b) === JSON.stringify(k)).length, 1, 'um de cada bloco do kit: ' + k.matcher)
  assert.equal(pre.flatMap(b => b.hooks).filter(h => h.command.startsWith('node "') && h.command.includes('barrar-perigoso.mjs')).length, 2, 'nenhuma chamada velha sobra')
  assert.ok(pre.some(b => b.matcher === 'Bash|PowerShell' && b.hooks.length === 1 && b.hooks[0].command === 'node meu-log.mjs'), 'o hook da pessoa no bloco velho fica')
  assert.ok(pre.some(b => b.matcher === 'Write' && b.hooks[0].command.includes('--nome barrar-perigoso.mjs')), 'o nome como argumento de outro fica')
  const segunda = mesclarSettings(structuredClone(settings), SETTINGS_DO_KIT)
  assert.deepEqual([segunda.settings, segunda.faltava, segunda.tirou], [settings, [], []], 'a segunda passada nao muda nada')
  // bloco do kit duplicado pela pessoa vira um so
  const dobrado = structuredClone(settings)
  dobrado.hooks.PreToolUse.push(structuredClone(doKit[1]))
  const um = mesclarSettings(dobrado, SETTINGS_DO_KIT).settings.hooks.PreToolUse
  assert.equal(um.filter(b => JSON.stringify(b) === JSON.stringify(doKit[1])).length, 1)
})

// 5.90 (C): a trava da hora do diario entra num bloco proprio do PreToolUse; chamada velha ou bloco mexido vira um so,
// e o hook da pessoa que dividia o bloco fica
test('mesclarSettings (5.90) junta a trava da hora do diario, troca a velha e e idempotente', () => {
  const ehHora = b => (b.hooks || []).some(h => /\/hora-diario\.mjs"?$/.test(h.command))
  const doKit = SETTINGS_DO_KIT.hooks.PreToolUse.filter(ehHora)
  assert.equal(doKit.length, 1, 'canario: o kit chama a trava da hora num bloco so')
  assert.equal(doKit[0].matcher, 'Edit|Write|MultiEdit')
  assert.ok(doKit[0].hooks.length === 1 && doKit[0].hooks[0].onFailure === undefined && doKit[0].hooks[0].timeout <= 10, 'sem onFailure e com timeout curto')
  const comKit = mesclarSettings(structuredClone(SETTINGS_DA_PESSOA), SETTINGS_DO_KIT).settings
  assert.equal(comKit.hooks.PreToolUse.filter(ehHora).length, 1)
  const segunda = mesclarSettings(structuredClone(comKit), SETTINGS_DO_KIT)
  assert.ok(!segunda.faltava.includes('trava da hora do diario (hora-diario)'), 'a segunda passada nao junta de novo')
  const pessoa = structuredClone(comKit)
  pessoa.hooks.PreToolUse = pessoa.hooks.PreToolUse.filter(b => !ehHora(b))
  pessoa.hooks.PreToolUse.push({ matcher: 'Write', hooks: [{ type: 'command', command: 'node "C:/Fulano de Tal/p/.claude/hooks/hora-diario.mjs"' }, { type: 'command', command: 'node meu-log.mjs' }] })
  pessoa.hooks.PreToolUse.push({ matcher: 'Edit', hooks: [{ type: 'command', command: 'node outro.mjs --sobre hora-diario.mjs' }] })
  const r = mesclarSettings(pessoa, SETTINGS_DO_KIT)
  assert.deepEqual(r.faltava, ['trava da hora do diario (hora-diario)'])
  const pre = r.settings.hooks.PreToolUse
  assert.equal(pre.filter(ehHora).length, 1)
  assert.deepEqual(pre.find(ehHora), doKit[0])
  assert.ok(!JSON.stringify(pre).includes('Fulano de Tal'), 'a chamada velha sai')
  assert.ok(pre.some(b => b.matcher === 'Write' && b.hooks.length === 1 && b.hooks[0].command === 'node meu-log.mjs'), 'o hook da pessoa no bloco velho fica')
  assert.ok(pre.some(b => b.matcher === 'Edit' && b.hooks[0].command === 'node outro.mjs --sobre hora-diario.mjs'), 'o nome como argumento de outro fica')
})

// 5.92 (E): a trava do heredoc entra num bloco proprio do PreToolUse do Bash, pelo mesmo caminho da hora do diario
test('mesclarSettings (5.92) junta a trava do heredoc, troca a velha e e idempotente', () => {
  const ehHeredoc = b => (b.hooks || []).some(h => /\/heredoc-barra\.mjs"?$/.test(h.command))
  const doKit = SETTINGS_DO_KIT.hooks.PreToolUse.filter(ehHeredoc)
  assert.equal(doKit.length, 1, 'canario: o kit chama a trava do heredoc num bloco so')
  assert.equal(doKit[0].matcher, 'Bash')
  assert.ok(doKit[0].hooks.length === 1 && doKit[0].hooks[0].onFailure === undefined && doKit[0].hooks[0].timeout <= 10, 'sem onFailure e com timeout curto')
  const comKit = mesclarSettings(structuredClone(SETTINGS_DA_PESSOA), SETTINGS_DO_KIT).settings
  assert.equal(comKit.hooks.PreToolUse.filter(ehHeredoc).length, 1)
  const segunda = mesclarSettings(structuredClone(comKit), SETTINGS_DO_KIT)
  assert.ok(!segunda.faltava.includes('trava do heredoc com barra invertida (heredoc-barra)'), 'a segunda passada nao junta de novo')
  const pessoa = structuredClone(comKit)
  pessoa.hooks.PreToolUse = pessoa.hooks.PreToolUse.filter(b => !ehHeredoc(b))
  pessoa.hooks.PreToolUse.push({ matcher: 'Bash', hooks: [{ type: 'command', command: 'node "C:/Fulano de Tal/p/.claude/hooks/heredoc-barra.mjs"' }, { type: 'command', command: 'node meu-log.mjs' }] })
  pessoa.hooks.PreToolUse.push({ matcher: 'Bash', hooks: [{ type: 'command', command: 'node outro.mjs --sobre heredoc-barra.mjs' }] })
  const r = mesclarSettings(pessoa, SETTINGS_DO_KIT)
  assert.deepEqual(r.faltava, ['trava do heredoc com barra invertida (heredoc-barra)'])
  const pre = r.settings.hooks.PreToolUse
  assert.equal(pre.filter(ehHeredoc).length, 1)
  assert.deepEqual(pre.find(ehHeredoc), doKit[0])
  assert.ok(!JSON.stringify(pre).includes('Fulano de Tal'), 'a chamada velha sai')
  assert.ok(pre.some(b => b.matcher === 'Bash' && b.hooks.length === 1 && b.hooks[0].command === 'node meu-log.mjs'), 'o hook da pessoa no bloco velho fica')
  assert.ok(pre.some(b => b.matcher === 'Bash' && b.hooks[0].command === 'node outro.mjs --sobre heredoc-barra.mjs'), 'o nome como argumento de outro fica')
})

// 5.49 (bloco B, 2026-11-03): o settings do projeto da 5.39, com o deny, o ask velho e o
// SessionStart do barrar-mcp que o kit tirou, e o que a pessoa pos por conta
const SETTINGS_DA_539 = {
  permissions: {
    allow: ['Bash(npm test)'],
    ask: ['Read(./.env)', 'Read(./.env.*)', 'Bash(git push)'],
    deny: [...TIRADAS_DO_KIT.deny, 'Read(./meu/**)'],
  },
  hooks: {
    PreToolUse: [SETTINGS_DO_KIT.hooks.PreToolUse.find(ehBlocoMcp)],
    SessionStart: [
      { matcher: 'startup', hooks: [{ type: 'command', command: 'node boas-vindas.mjs' }] },
      { hooks: [{ type: 'command', command: 'node "${CLAUDE_PROJECT_DIR}/.claude/hooks/barrar-mcp.mjs"' }, { type: 'command', command: 'node lembrete.mjs' }] },
      { hooks: [{ type: 'command', command: 'node .claude/hooks/barrar-mcp.mjs' }] },
    ],
  },
}

test('mesclarSettings tira o que o kit tirou e deixa o que e da pessoa', () => {
  assert.ok(TIRADAS_DO_KIT.deny.length >= 16 && TIRADAS_DO_KIT.ask.length === 3, 'canario: a lista das tiradas nao veio vazia')
  const { settings, faltava, tirou } = mesclarSettings(structuredClone(SETTINGS_DA_539), SETTINGS_DO_KIT)
  // 5.52 (chat 3, Task 3c): o ask e o allow do kit entram junto do que fica da pessoa
  // 5.54 (C2): e o aviso de fechamento entra no fim do SessionStart e no PreCompact
  assert.deepEqual(faltava, [...FALTA_DO_KIT, 'trava barrar-perigoso (shell e edicao, com onFailure e timeout)', 'trava da hora do diario (hora-diario)', 'trava do heredoc com barra invertida (heredoc-barra)', 'aviso de fechamento (inicio da conversa)', 'aviso de fechamento (antes de compactar)'])
  assert.deepEqual(settings.permissions, { allow: ['Bash(npm test)', ...PERMISSOES_DO_KIT.allow], ask: ['Bash(git push)'], deny: ['Read(./meu/**)'] })
  assert.deepEqual(settings.hooks.SessionStart, [
    { matcher: 'startup', hooks: [{ type: 'command', command: 'node boas-vindas.mjs' }] },
    { hooks: [{ type: 'command', command: 'node lembrete.mjs' }] },
    ...SETTINGS_DO_KIT.hooks.SessionStart,
  ], 'o hook da pessoa fica, inclusive o que dividia o bloco com a trava')
  assert.equal(tirou.length, TIRADAS_DO_KIT.deny.length + 2 + 1, tirou.join(', '))
  assert.ok(tirou.includes('ask Read(./.env.*)') && tirou.includes('anotação do navegador (barrar-mcp)'), tirou.join(', '))
  const segunda = mesclarSettings(structuredClone(settings), SETTINGS_DO_KIT)
  assert.deepEqual([segunda.settings, segunda.faltava, segunda.tirou], [settings, [], []], 'a segunda passada nao muda nada')
  // so as tiradas: o deny some inteiro e o permissions fica so com o do kit (5.52), e do SessionStart
  // sobra so o do kit (5.54, C2)
  const soDoKit = mesclarSettings({ permissions: { deny: [...TIRADAS_DO_KIT.deny] }, hooks: { SessionStart: [SETTINGS_DA_539.hooks.SessionStart[2]] } }, SETTINGS_DO_KIT).settings
  assert.deepEqual(soDoKit.permissions, { allow: PERMISSOES_DO_KIT.allow })
  assert.deepEqual(soDoKit.hooks.SessionStart, SETTINGS_DO_KIT.hooks.SessionStart)
  // sem nada do kit em permissions, o permissions some inteiro
  const semKit = mesclarSettings({ permissions: { deny: [...TIRADAS_DO_KIT.deny] } }, { hooks: SETTINGS_DO_KIT.hooks }).settings
  assert.equal(semKit.permissions, undefined)
  // regra que o kit voltar a pedir nao sai
  const pede = mesclarSettings(structuredClone(SETTINGS_DA_539), { ...SETTINGS_DO_KIT, permissions: { deny: ['Read(./.env)'] } })
  assert.ok(pede.settings.permissions.deny.includes('Read(./.env)'))
  // 5.52 (chat 3, Task 3c): o TIRADAS_DO_KIT.allow nasce vazio, entao nenhum allow da pessoa sai
  assert.deepEqual(TIRADAS_DO_KIT.allow, [])
})

// 5.54 (C2): o aviso de fechamento entra no SessionStart e no PreCompact do projeto ja instalado. Toda
// chamada do aviso-fechamento.mjs sai pela regex do nome do script e entra o bloco do kit, entao comando
// de outra versao ou bloco mexido pela pessoa vira um so; o resto do bloco da pessoa fica
const EVENTOS_DO_AVISO = ['SessionStart', 'PreCompact']
// chamada do script (caminho com barra antes do nome); o nome so como argumento de outro nao conta
const ehAviso = h => typeof h?.command === 'string' && /\/aviso-fechamento\.mjs"?$/.test(h.command)
const chamadasDoAviso = lista => (lista ?? []).flatMap(b => b.hooks || []).filter(ehAviso).length
const blocoAvisoDoKit = ev => SETTINGS_DO_KIT.hooks[ev].find(b => (b.hooks || []).some(ehAviso))

test('mesclarSettings junta o aviso de fechamento nos dois eventos e a segunda rodada nao duplica', () => {
  for (const ev of EVENTOS_DO_AVISO) assert.equal(chamadasDoAviso(SETTINGS_DO_KIT.hooks[ev]), 1, `canario: o kit chama o aviso no ${ev}`)
  const { settings, faltava } = mesclarSettings(structuredClone(SETTINGS_DA_PESSOA), SETTINGS_DO_KIT)
  for (const ev of EVENTOS_DO_AVISO) {
    assert.equal(chamadasDoAviso(settings.hooks[ev]), 1, ev)
    assert.ok(settings.hooks[ev].some(b => JSON.stringify(b) === JSON.stringify(blocoAvisoDoKit(ev))), ev)
  }
  assert.deepEqual(faltava, [...FALTA_DO_KIT, 'trava do MCP (barrar-mcp)', 'trava barrar-perigoso (shell e edicao, com onFailure e timeout)', 'trava da hora do diario (hora-diario)', 'trava do heredoc com barra invertida (heredoc-barra)', 'aviso de fechamento (inicio da conversa)', 'aviso de fechamento (antes de compactar)'])
  const segunda = mesclarSettings(structuredClone(settings), SETTINGS_DO_KIT)
  assert.deepEqual([segunda.settings, segunda.faltava, segunda.tirou], [settings, [], []], 'a segunda passada nao muda nada')
})

test('mesclarSettings: bloco antigo do aviso com comando diferente vira um so, e o hook da pessoa fica', () => {
  const velho = 'node --no-warnings "C:/Fulano de Tal/p/.claude/hooks/aviso-fechamento.mjs"'
  const argumento = 'node registro.mjs --sobre aviso-fechamento.mjs'
  const pessoa = structuredClone(SETTINGS_DA_PESSOA)
  pessoa.hooks.SessionStart = [
    { matcher: 'startup', hooks: [{ type: 'command', command: 'node boas-vindas.mjs' }] },
    { hooks: [{ type: 'command', command: velho }, { type: 'command', command: 'node lembrete.mjs' }] },
    { hooks: [{ type: 'command', command: argumento }] },
  ]
  // o do kit mexido pela pessoa (timeout) e, junto, o bloco igual ao do kit
  const mexido = structuredClone(blocoAvisoDoKit('PreCompact'))
  mexido.hooks[0].timeout = 5
  pessoa.hooks.PreCompact = [mexido, structuredClone(blocoAvisoDoKit('PreCompact'))]
  const { settings } = mesclarSettings(pessoa, SETTINGS_DO_KIT)
  for (const ev of EVENTOS_DO_AVISO) {
    assert.equal(chamadasDoAviso(settings.hooks[ev]), 1, `${ev}: ${JSON.stringify(settings.hooks[ev])}`)
    assert.ok(settings.hooks[ev].some(b => JSON.stringify(b) === JSON.stringify(blocoAvisoDoKit(ev))), ev)
  }
  assert.ok(!JSON.stringify(settings).includes('Fulano de Tal'), 'a chamada antiga do aviso devia sair')
  assert.deepEqual(settings.hooks.SessionStart.slice(0, 3), [
    { matcher: 'startup', hooks: [{ type: 'command', command: 'node boas-vindas.mjs' }] },
    { hooks: [{ type: 'command', command: 'node lembrete.mjs' }] },
    { hooks: [{ type: 'command', command: argumento }] },
  ], 'o SessionStart da pessoa fica, inclusive o hook que dividia o bloco e o que so cita o nome')
})

// 5.54 (C2, revisao interna): o PreCompact da pessoa fica, o que divide o bloco com a chamada velha e o solto
test('mesclarSettings: o PreCompact da pessoa fica, inclusive o que dividia o bloco com o aviso antigo', () => {
  const pessoa = structuredClone(SETTINGS_DA_PESSOA)
  pessoa.hooks.PreCompact = [
    { hooks: [{ type: 'command', command: 'node meu-resumo.mjs' }] },
    { hooks: [{ type: 'command', command: 'node "C:/velho/.claude/hooks/aviso-fechamento.mjs"' }, { type: 'command', command: 'node minha-copia.mjs' }] },
  ]
  const { settings, faltava } = mesclarSettings(pessoa, SETTINGS_DO_KIT)
  assert.ok(faltava.includes('aviso de fechamento (antes de compactar)'), 'canario: o PreCompact foi remexido')
  assert.deepEqual(settings.hooks.PreCompact, [
    { hooks: [{ type: 'command', command: 'node meu-resumo.mjs' }] },
    { hooks: [{ type: 'command', command: 'node minha-copia.mjs' }] },
    blocoAvisoDoKit('PreCompact'),
  ])
})

test('mesclarSettings: o barrar-mcp antigo no SessionStart sai e o aviso fica', () => {
  const mcpVelho = SETTINGS_DA_539.hooks.SessionStart[2]
  const so = mesclarSettings({ hooks: { SessionStart: [structuredClone(mcpVelho)] } }, SETTINGS_DO_KIT)
  assert.deepEqual(so.settings.hooks.SessionStart, [blocoAvisoDoKit('SessionStart')])
  assert.ok(so.tirou.includes(TIRADAS_DO_KIT.SessionStart), so.tirou.join(', '))
  const junto = mesclarSettings({ hooks: { SessionStart: [structuredClone(blocoAvisoDoKit('SessionStart')), structuredClone(mcpVelho)] } }, SETTINGS_DO_KIT)
  assert.deepEqual(junto.settings.hooks.SessionStart, [blocoAvisoDoKit('SessionStart')])
  assert.ok(!junto.faltava.includes('aviso de fechamento (inicio da conversa)'), junto.faltava.join(', '))
})

// o recibo regravado leva o corte do aviso: nasce no primeiro aplicar e nunca muda depois
test('aplicar grava o avisoFechamentoDesde: nasce com o --registro e o segundo aplicar nao muda', () => comPasta(raiz => {
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n' })
  const projeto = montarProjeto(raiz, { [INICIAR]: 'novo\n' })
  const noite = new Date(2026, 10, 9, 23, 30)   // 23h30 local: em UTC no Brasil ja seria dia 10
  aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }), registro: true, agora: noite })
  assert.equal(JSON.parse(ler(projeto, '.sabinos/instalado.json')).avisoFechamentoDesde, '2026-11-09')
  aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }), agora: new Date(2026, 11, 1, 10) })
  const r = JSON.parse(ler(projeto, '.sabinos/instalado.json'))
  assert.equal(r.data, '2026-12-01', 'canario: o segundo aplicar regravou o recibo')
  assert.equal(r.avisoFechamentoDesde, '2026-11-09')
}))

test('desfazer a atualizacao que trouxe o aviso tira o hook e o campo juntos', () => comPasta(raiz => {
  const AVISO = '.claude/hooks/aviso-fechamento.mjs'
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n', [AVISO]: 'aviso\n' }, { [INICIAR]: { 'velho\n': '3.0' } })
  escrever(kit, { '_ferramentas/componentes.json': JSON.stringify({
    ...COMPONENTES, componentes: { ...COMPONENTES.componentes, nucleo: { depende: [], caminhos: ['.claude/skills/iniciar/', AVISO] } },
  }) })
  const reciboAntigo = JSON.stringify({ versao: '3.0', data: '2026-01-01', arquivos: {}, mudancas: { x: 'aplicada 2026-01-01' } }, null, 2) + '\n'
  const projeto = montarProjeto(raiz, { [INICIAR]: 'velho\n', '.sabinos/instalado.json': reciboAntigo })
  const r = aplicarPlano({ kit, projeto, plano: montarPlano({ kit, projeto }), agora: new Date(2026, 10, 9, 10) })
  assert.ok(existsSync(join(projeto, AVISO)), 'canario: o aplicar trouxe o hook')
  assert.equal(JSON.parse(ler(projeto, '.sabinos/instalado.json')).avisoFechamentoDesde, '2026-11-09')
  desfazer({ projeto, backup: r.backup })
  assert.ok(!existsSync(join(projeto, AVISO)), 'o hook sai no desfazer')
  assert.equal(ler(projeto, '.sabinos/instalado.json'), reciboAntigo, 'o recibo volta sem o campo')
}))

test('plano avisa settings.json sem as travas do kit e com o que o kit tirou', () => comPasta(raiz => {
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n', '.claude/settings.json': JSON.stringify(SETTINGS_DO_KIT) })
  const projeto = montarProjeto(raiz, { [INICIAR]: 'novo\n', '.claude/settings.json': JSON.stringify(SETTINGS_DA_PESSOA) })
  // 5.52 (chat 3, Task 3c): faltam a trava do mcp, o ask e o allow do kit; 5.54 (C2): e o aviso de
  // fechamento nos dois eventos
  // 5.76 (bloco D): e os dois blocos da barrar-perigoso, contados como uma trava
  // 5.90 (C): e a trava da hora do diario; 5.92 (E): e a trava do heredoc
  const faltam = 2 + FALTA_DO_KIT.length + 2 + 1 + 1
  assert.ok(resumo(montarPlano({ kit, projeto })).split('\n').includes(`settings.json: faltam ${faltam} regra(s) ou trava(s) do kit; rodar o passo settings`))
  writeFileSync(join(projeto, '.claude/settings.json'), JSON.stringify(SETTINGS_DO_KIT))
  assert.ok(!/settings\.json: (faltam|sobram)/.test(resumo(montarPlano({ kit, projeto }))), 'com tudo junto, o aviso some')
  writeFileSync(join(projeto, '.claude/settings.json'), JSON.stringify(SETTINGS_DA_539))
  const n = TIRADAS_DO_KIT.deny.length + 3
  assert.ok(resumo(montarPlano({ kit, projeto })).split('\n').includes(`settings.json: sobram ${n} regra(s) ou trava(s) que o kit tirou; rodar o passo settings`))
}))

test('CLI settings mostra antes e depois, so grava com --gravar, e recusa gravar sem o barrar-mcp.mjs ou o aviso-fechamento.mjs no projeto', () => comPasta(raiz => {
  const kit = montarKit(raiz, { [INICIAR]: 'novo\n', '.claude/settings.json': JSON.stringify(SETTINGS_DO_KIT) })
  const original = JSON.stringify(SETTINGS_DA_PESSOA, null, 2) + '\n'
  const projeto = montarProjeto(raiz, { '.claude/settings.json': original })
  const mostra = rodar(['settings', projeto, '--kit', kit])
  assert.equal(mostra.codigo, 0, mostra.saida)
  assert.match(mostra.saida, /antes/)
  assert.match(mostra.saida, /depois/)
  // 5.52 (chat 3, Task 3c): o antes e o depois mostram o allow, e o depois traz o do kit
  const depois = mostra.saida.split('\n').find(l => l.startsWith('depois: '))
  assert.ok(depois, 'canario: a linha do depois saiu')
  assert.deepEqual(JSON.parse(depois.slice('depois: '.length)).allow, [...SETTINGS_DA_PESSOA.permissions.allow, ...PERMISSOES_DO_KIT.allow])
  assert.match(mostra.saida, /^antes: \{.*"allow":\["Bash\(npm test\)"\]/m)
  assert.equal(ler(projeto, '.claude/settings.json'), original, 'sem --gravar o arquivo fica igual')
  const sem = rodar(['settings', projeto, '--kit', kit, '--gravar'])
  assert.equal(sem.codigo, 1)
  assert.match(sem.saida, /rodar o aplicar antes/)
  assert.equal(ler(projeto, '.claude/settings.json'), original, 'sem o barrar-mcp.mjs o arquivo fica igual')
  escrever(projeto, { '.claude/hooks/barrar-mcp.mjs': 'x\n' })
  // 5.54 (C2, revisao interna): o merge junta a chamada do aviso, entao sem o script o gravar recusa
  assert.ok(EVENTOS_DO_AVISO.every(ev => chamadasDoAviso(mesclarSettings(structuredClone(SETTINGS_DA_PESSOA), SETTINGS_DO_KIT).settings.hooks[ev]) === 1), 'canario: o merge chama o aviso')
  const semAviso = rodar(['settings', projeto, '--kit', kit, '--gravar'])
  assert.ok(recusou(semAviso, 'settings-sem-trava'), semAviso.saida)
  assert.match(semAviso.saida, /aviso-fechamento\.mjs/)
  assert.equal(ler(projeto, '.claude/settings.json'), original, 'sem o aviso-fechamento.mjs o arquivo fica igual')
  escrever(projeto, { '.claude/hooks/aviso-fechamento.mjs': 'x\n' })
  // 5.76 (bloco D, decisao 14): o ask da permissao escrita so sai com a trava que le a Edit e a lib do fiscal no projeto
  for (const [arquivos, oQue] of [[{}, 'sem a trava'], [{ '.claude/hooks/barrar-perigoso.mjs': 'velha\n', '.claude/hooks/lib/fiscal-ia.mjs': 'x\n' }, 'trava velha'],
    [{ '.claude/hooks/barrar-perigoso.mjs': "process.argv.includes('--edicao')\n", '.claude/hooks/lib/fiscal-ia.mjs': null }, 'sem a lib']]) {
    for (const [rel, conteudo] of Object.entries(arquivos)) { if (conteudo === null) rmSync(join(projeto, rel), { force: true }); else escrever(projeto, { [rel]: conteudo }) }
    const velha = rodar(['settings', projeto, '--kit', kit, '--gravar'])
    assert.ok(recusou(velha, 'settings-trava-velha'), oQue + ': ' + velha.saida)
    assert.equal(ler(projeto, '.claude/settings.json'), original, oQue + ': o arquivo fica igual')
  }
  escrever(projeto, { '.claude/hooks/lib/fiscal-ia.mjs': 'x\n' })
  // 5.90 (C): a trava da hora do diario sem o script daria erro de hook em toda edicao
  const semHora = rodar(['settings', projeto, '--kit', kit, '--gravar'])
  assert.ok(recusou(semHora, 'settings-sem-trava'), semHora.saida)
  assert.match(semHora.saida, /hora-diario\.mjs/)
  assert.equal(ler(projeto, '.claude/settings.json'), original, 'sem o hora-diario.mjs o arquivo fica igual')
  escrever(projeto, { '.claude/hooks/hora-diario.mjs': 'x\n' })
  // 5.92 (E): a trava do heredoc sem o script daria erro de hook em todo comando
  const semHeredoc = rodar(['settings', projeto, '--kit', kit, '--gravar'])
  assert.ok(recusou(semHeredoc, 'settings-sem-trava'), semHeredoc.saida)
  assert.match(semHeredoc.saida, /heredoc-barra\.mjs/)
  assert.equal(ler(projeto, '.claude/settings.json'), original, 'sem o heredoc-barra.mjs o arquivo fica igual')
  escrever(projeto, { '.claude/hooks/heredoc-barra.mjs': 'x\n' })
  const grava = rodar(['settings', projeto, '--kit', kit, '--gravar'])
  assert.equal(grava.codigo, 0, grava.saida)
  const gravado = ler(projeto, '.claude/settings.json')
  assert.ok(!gravado.includes(CRLF) && gravado.endsWith('}\n'), 'LF, com quebra no fim')
  assert.deepEqual(JSON.parse(gravado), mesclarSettings(structuredClone(SETTINGS_DA_PESSOA), SETTINGS_DO_KIT).settings)
  assert.match(gravado, /^\{\n {2}"permissions"/)
}))

// 5.49 (bloco B, 2026-11-03): recusa que segura a IA comeca com o nome da trava e da regra
const FIM_DA_RECUSA = 'Diga ao usuário o nome da trava e da regra e decida o próximo passo; não refaça esta ação por outro caminho.'
// a recusa sai no stderr numa linha so, depois do que o comando ja tinha mostrado
const recusou = (r, regra) => r.codigo === 1 && r.saida.split('\n').some(l => l.startsWith(`Barrada pela trava atualizar-projeto, regra ${regra}: `) && l.endsWith(FIM_DA_RECUSA))

test('linha de comando: as recusas saem no formato da trava, e erro de uso segue com erro:', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  const fora = rodar(['plano', join(raiz, 'kit'), '--kit', kit])
  assert.ok(recusou(fora, 'fora-de-projeto'), fora.saida)
  rodar(['plano', projeto, '--kit', kit])
  writeFileSync(join(projeto, INICIAR), 'mexi depois do plano\n')
  const velho = rodar(['aplicar', projeto])
  assert.ok(recusou(velho, 'plano-velho'), velho.saida)
  rodar(['plano', projeto, '--kit', kit])
  const aprovar = rodar(['aplicar', projeto, '--tambem', '_contexto/empresa.md'])
  assert.ok(recusou(aprovar, 'aprovar-fora-do-plano'), aprovar.saida)
  escrever(kit, { '_modelo/.claude/settings.json': JSON.stringify(SETTINGS_DO_KIT) })
  escrever(projeto, { '.claude/settings.json': JSON.stringify(SETTINGS_DA_PESSOA) })
  const sem = rodar(['settings', projeto, '--kit', kit, '--gravar'])
  assert.ok(recusou(sem, 'settings-sem-trava'), sem.saida)
  const uso = rodar(['plano', projeto, '--tambme', 'x'])
  assert.ok(uso.codigo === 1 && uso.saida.startsWith('erro: opcao desconhecida'), 'canario: erro de uso fica como era')
}))

// pasta-mae e kit novo de mentira: as duas com o minimo que o mae confere
function comMae(fn) {
  return comPasta(raiz => {
    const base = { '_modelo/AGENTS.md': 'agents\n', '.claude/skills/setup/SKILL.md': 'setup\n', 'README.md': 'leia\n' }
    const mae = join(raiz, 'mae')
    const kitNovo = join(raiz, 'kit-novo')
    // 5.49 (revisao do bloco B, 2026-11-03): entram o y.md do kit que a pessoa editou (caminho com
    // impressao, conteudo desconhecido), a tabela de impressoes velha, a skill e o template da pessoa, o
    // lixo gerado e o arquivo do kit que saiu; a tabela "mae" cobre o docs/guia.md
    escrever(mae, { ...base, VERSAO: '5.39\n',
      '_modelo/.claude/skills/a/SKILL.md': 'velho\n', '_modelo/.claude/skills/b/SKILL.md': 'mexi\n',
      '_modelo/x.md': 'velho' + CRLF, '_modelo/y.md': 'eu mexi\n', '_modelo/velho.md': 'saiu\n',
      '_modelo/templates/meu.md': 'meu\n', '_modelo/s/__pycache__/a.cpython-312.pyc': 'lixo\n',
      'docs/guia.md': 'guia antigo\n', 'docs/outro.md': 'eu\n', '.claude/skills/velha/SKILL.md': 'velha\n',
      '.claude/skills/minha-skill/SKILL.md': 'minha\n', '_ferramentas/impressoes.json': '{"versao":"5.39"}\n',
      'Projeto-01/_contexto/empresa.md': 'minha\n', '.env': 'X=1\n' })
    const impressao = txt => hashArquivo(Buffer.from(txt))
    escrever(kitNovo, { ...base, VERSAO: '5.41\n',
      '_modelo/.claude/skills/a/SKILL.md': 'novo a\n', '_modelo/.claude/skills/b/SKILL.md': 'novo b\n',
      '_modelo/x.md': 'novo x\n', '_modelo/y.md': 'novo y\n', 'docs/guia.md': 'guia novo\n', 'docs/outro.md': 'outro\n',
      '_ferramentas/novo.mjs': 'x\n',
      '_ferramentas/impressoes.json': JSON.stringify({ versao: '5.41', arquivos: {
        // o mexi so e conhecido noutro caminho: a impressao vale por caminho
        '.claude/skills/a/SKILL.md': { [impressao('velho\n')]: '5.39' },
        '.claude/skills/c/SKILL.md': { [impressao('mexi\n')]: '5.20' },
        'x.md': { [impressao('velho\n')]: '5.30' },
        'y.md': { [impressao('y do kit\n')]: '5.30' },
        'velho.md': { [impressao('saiu\n')]: '5.30' },
      }, mae: {
        'docs/guia.md': { [impressao('guia antigo\n')]: '5.39' },
        '.claude/skills/velha/SKILL.md': { [impressao('velha\n')]: '5.20' },
      } }) })
    return fn({ raiz, mae, kitNovo })
  })
}

test('mae: separa novo, mudou sem mexer, editado e o que some, e igual nao aparece', () => comMae(({ mae, kitNovo }) => {
  const g = compararMae({ kitNovo, mae })
  assert.deepEqual(g, {
    novo: ['_ferramentas/novo.mjs'],
    // o x.md da pasta-mae esta em CRLF: conta como o mesmo conteudo; a tabela de impressoes e gerada
    'mudou-sem-mexer': ['VERSAO', '_ferramentas/impressoes.json', '_modelo/.claude/skills/a/SKILL.md', '_modelo/x.md', 'docs/guia.md'],
    // sem impressao vale editado, a regra segura; o y.md tem impressao, mas de outro conteudo
    editado: ['_modelo/.claude/skills/b/SKILL.md', '_modelo/y.md', 'docs/outro.md'],
    // so o que o kit ja entregou; a skill, o template e o lixo da pessoa ficam fora
    sumiu: ['.claude/skills/velha/SKILL.md', '_modelo/velho.md'],
  })
  const todos = Object.values(g).flat()
  assert.ok(!todos.some(r => r.startsWith('Projeto-01/') || r === '.env' || r === 'README.md'), 'projeto, .env e o igual ficam fora')
  assert.ok(!todos.some(r => r.includes('minha-skill') || r.includes('templates/meu') || r.endsWith('.pyc')), 'o que e da pessoa nao vira "saiu do kit"')
}))

// 5.68: o agente do kit na .claude/agents/ da pasta-mae chega como novo; o que a pessoa criou la fica fora
test('mae: agente novo do kit na pasta-mae entra no novo, e o da pessoa nao aparece', () => comMae(({ mae, kitNovo }) => {
  escrever(kitNovo, { '.claude/agents/conselho-conselheiro.md': 'agente do kit\n' })
  escrever(mae, { '.claude/agents/meu-agente.md': 'meu\n' })
  const g = compararMae({ kitNovo, mae })
  assert.ok(g.novo.includes('_ferramentas/novo.mjs'), 'canario: o novo de sempre segue la')
  assert.ok(g.novo.includes('.claude/agents/conselho-conselheiro.md'), JSON.stringify(g.novo))
  assert.ok(!Object.values(g).flat().includes('.claude/agents/meu-agente.md'), 'agente da pessoa virou "saiu do kit"')
}))

test('linha de comando mae: lista os quatro grupos e recusa pasta que nao e kit', () => comMae(({ raiz, mae, kitNovo }) => {
  const r = rodar(['mae', kitNovo, '--mae', mae])
  assert.equal(r.codigo, 0, r.saida)
  assert.ok(r.saida.startsWith('Pasta-mae na versao 5.39, kit novo na 5.41.'), r.saida)
  for (const linha of ['Novo (entra no sim so): 1', 'Mudou e ninguem mexeu (entra no sim so): 5', 'Editado na pasta-mae (pergunta um por um): 3',
    'Some, saiu do kit (pergunta um por um): 2', '  - docs/outro.md', '  - .claude/skills/velha/SKILL.md'])
    assert.ok(r.saida.split('\n').includes(linha), `sem a linha ${linha}: ${r.saida}`)
  const naoKit = rodar(['mae', join(raiz, 'nada'), '--mae', mae])
  assert.ok(recusou(naoKit, 'fora-do-kit'), naoKit.saida)
}))

// 5.54 (comum do Bloco C): o mae e o passo de comparar e roda antes do "pode aplicar?"; gravar ali mudava
// o settings do computador sem o sim. Os 14 dias (30 ate a 5.78) vem do aplicar do projeto, que o /atualizar-sabinos ja
// instalado roda depois do sim, com o motor da versao nova. Home de mentira com prazo escolhido (90).
function comHomeEKits(fn) {
  return comMae(({ raiz, mae, kitNovo }) => {
    const home = join(raiz, 'home')
    mkdirSync(join(home, '.claude'), { recursive: true })
    const arq = join(home, '.claude', 'settings.json')
    writeFileSync(arq, '{"desktopSessionCleanupPeriodDays": 90}\n')
    const env = { ...process.env, HOME: home, USERPROFILE: home }
    const script = readFileSync(new URL('./historico-app.mjs', import.meta.url))
    writeFileSync(join(kitNovo, '_ferramentas', 'historico-app.mjs'), script)
    const { kit, projeto } = cenario(raiz)
    writeFileSync(join(kit, '_ferramentas', 'historico-app.mjs'), script)
    // 5.105: o historico-app.mjs chama os padroes do Claude, que moram ao lado dele
    writeFileSync(join(kit, '_ferramentas', 'padroes-claude.mjs'), readFileSync(new URL('./padroes-claude.mjs', import.meta.url)))
    return fn({ mae, kitNovo, kit, projeto, home, arq, env })
  })
}

test('linha de comando mae: com o historico-app no kit novo, nao cria nem muda o settings do usuario', () => comHomeEKits(({ mae, kitNovo, arq, env }) => {
  const r = rodar(['mae', kitNovo, '--mae', mae], env)
  assert.equal(r.codigo, 0, r.saida)
  assert.ok(r.saida.startsWith('Pasta-mae na versao'), r.saida)
  assert.ok(!r.saida.includes('Historico do app'), r.saida)
  assert.equal(readFileSync(arq, 'utf8'), '{"desktopSessionCleanupPeriodDays": 90}\n', 'o mae nao mexe no prazo')
  rmSync(arq)
  assert.equal(rodar(['mae', kitNovo, '--mae', mae], env).codigo, 0)
  assert.ok(!existsSync(arq), 'o mae nao cria o settings do usuario')
}))

// 5.103: 14 dias nas duas chaves (desktopSessionCleanupPeriodDays e cleanupPeriodDays)
test('canario do historico: o resumo do plano avisa os 14 dias e o aplicar com a mesma home grava', () => comHomeEKits(({ kit, projeto, home, arq, env }) => {
  const p = rodar(['plano', projeto, '--kit', kit], env)
  assert.equal(p.codigo, 0, p.saida)
  assert.ok(p.saida.split('\n').some(l => l.startsWith('Historico do app:') && l.includes('14 dias') && l.includes('VS Code') && l.includes('aplicar') && !l.includes('30')), p.saida)
  assert.equal(readFileSync(arq, 'utf8'), '{"desktopSessionCleanupPeriodDays": 90}\n', 'o plano nao grava')
  const a = rodar(['aplicar', projeto], env)
  assert.equal(a.codigo, 0, a.saida)
  assert.ok(a.saida.split('\n').some(l => l.startsWith('Historico do app: 14 dias') && l.includes(home)), a.saida)
  const depois = JSON.parse(readFileSync(arq, 'utf8'))
  assert.equal(depois.desktopSessionCleanupPeriodDays, 14)
  assert.equal(depois.cleanupPeriodDays, 14)
}))

test('5.105: o plano conta o que vai ligar no computador sem gravar, e o aplicar liga e avisa', () => comHomeEKits(({ kit, projeto, arq, env }) => {
  const p = rodar(['plano', projeto, '--kit', kit], env)
  const linha = p.saida.split('\n').find(l => l.startsWith('Padroes do Claude:')) || ''
  for (const t of ['Opus', 'Remote Control', 'bypass', 'computador inteiro', '~/.claude/settings.json', 'configuracoes do VS Code']) assert.ok(linha.includes(t), `${t}: ${p.saida}`)
  assert.equal(readFileSync(arq, 'utf8'), '{"desktopSessionCleanupPeriodDays": 90}\n', 'o plano nao grava')
  const a = rodar(['aplicar', projeto], env)
  assert.equal(a.codigo, 0, a.saida)
  for (const t of ['Remote Control ligado', 'Bypass ligado']) assert.ok(a.saida.split('\n').some(l => l.startsWith(t)), a.saida)
  const depois = JSON.parse(readFileSync(arq, 'utf8'))
  assert.equal(depois.remoteControlAtStartup, true)
  assert.equal(depois.permissions.defaultMode, 'bypassPermissions')
}))

test('aplicar: JSON quebrado no settings do usuario nao derruba o aplicar, e kit sem o script nao cita o historico', () => comHomeEKits(({ kit, projeto, arq, env }) => {
  writeFileSync(arq, '{"model":')
  assert.equal(rodar(['plano', projeto, '--kit', kit], env).codigo, 0)
  const q = rodar(['aplicar', projeto], env)
  assert.equal(q.codigo, 0, q.saida)
  assert.ok(q.saida.startsWith('Aplicado.') && q.saida.includes('tem JSON quebrado'), q.saida)
  assert.equal(readFileSync(arq, 'utf8'), '{"model":')
  rmSync(join(kit, '_ferramentas', 'historico-app.mjs'))
  const p = rodar(['plano', projeto, '--kit', kit], env)
  assert.ok(p.saida.startsWith('Projeto na versao') && !p.saida.includes('Historico do app'), p.saida)
}))

// 5.49 (revisao do bloco B, 2026-11-03): entrada antiga do mudancas.md que mandava por de volta o que a
// TIRADAS_DO_KIT tira, ou que confere o hook de antes, deixava o /atualizar-sabinos num vai e volta.
// Fora a travas-soltas, nenhum "Te afeta se", "Como aplicar" ou "Como testar" cita o que saiu.
test('mudancas.md: nenhuma entrada religa o que o kit tirou na 5.49', () => {
  const md = readFileSync(fileURLToPath(new URL('./mudancas.md', import.meta.url)), 'utf8').split(CRLF).join('\n')
  const proibidos = [...new Set([...TIRADAS_DO_KIT.deny, ...TIRADAS_DO_KIT.ask, 'avaliarMcpComPerfil', 'anotarSessao', 'SessionStart', 'code_unsafe'])]
  const entradas = md.split(/\n(?=## )/).slice(1).map(b => [b.match(/^## (\S+)/)[1],
    b.split('\n').filter(l => /^\*\*(Te afeta se|Como aplicar|Como testar):\*\*/.test(l)).join('\n')])
  // canario: o leitor acha as entradas e os campos
  assert.ok(entradas.length > 50 && entradas.find(([id]) => id === 'aviso-backup-falhou')?.[1].includes('.backup-falhou'), 'o leitor nao achou as entradas')
  // 5.76 (bloco D): a trava-com-fiscal e a entrada que tira o ask do autonomia.md, entao cita o que sai, como a travas-soltas
  const religam = entradas.filter(([id, campos]) => !['travas-soltas', 'trava-com-fiscal'].includes(id) && proibidos.some(p => campos.includes(p)))
    .map(([id, campos]) => `${id}: ${proibidos.filter(p => campos.includes(p)).join(' | ')}`)
  assert.deepEqual(religam, [])
})

// 5.60 (bloco 3): o leitor do pendentes acha toda entrada do arquivo real com Desde e Pra você
test('mudancas.md: o leitor do pendentes acha toda entrada com Desde e Pra você, e o Como usar', () => {
  const md = readFileSync(fileURLToPath(new URL('./mudancas.md', import.meta.url)), 'utf8')
  const { comoUsar, entradas } = lerMudancas(md)
  const titulos = md.split(CRLF).filter(l => /^## \S+$/.test(l)).length
  assert.ok(entradas.length > 50 && entradas.length === titulos, `canario: ${entradas.length} entradas, ${titulos} titulos`)
  assert.deepEqual(entradas.filter(e => !/^(\d+\.\d+|próxima)$/.test(e.desde ?? '') || !e.praVoce).map(e => e.id), [])
  assert.ok(comoUsar.startsWith('## Como usar') && comoUsar.includes('pendentes') && !comoUsar.includes('## aviso-backup-falhou'), comoUsar.slice(0, 80))
})

// 5.54 (C2): o aplicar nunca grava o settings, entao o hook do aviso so chega ao projeto ja instalado
// por uma entrada que manda rodar o settings --gravar
test('mudancas.md: a entrada do aviso de fechamento manda juntar o hook pelo settings', () => {
  const md = readFileSync(fileURLToPath(new URL('./mudancas.md', import.meta.url)), 'utf8').split(CRLF).join('\n')
  const bloco = md.split(/\n(?=## )/).find(b => b.startsWith('## aviso-fechamento\n'))
  assert.ok(bloco, 'falta a entrada aviso-fechamento')
  const campo = nome => bloco.split('\n').find(l => l.startsWith(`**${nome}:**`)) ?? ''
  assert.match(campo('Te afeta se'), /aviso-fechamento/)
  assert.match(campo('Como aplicar'), /\.claude\/hooks\/aviso-fechamento\.mjs/)
  assert.match(campo('Como aplicar'), /settings \..*--gravar/)
  assert.match(campo('Como testar'), /aviso-fechamento/)
})

// merge do main na 5.54: o mesmo comando settings junta a permissao por area e o aviso de fechamento,
// entao cada entrada conta o que a outra poe na linha Falta, e a primeira preve o --gravar parando
test('mudancas.md: permissao-por-area e aviso-fechamento contam o que o settings junta da outra', () => {
  const md = readFileSync(fileURLToPath(new URL('./mudancas.md', import.meta.url)), 'utf8').split(CRLF).join('\n')
  const aplicar = id => (md.split(/\n(?=## )/).find(b => b.startsWith(`## ${id}\n`)) ?? '').split('\n').find(l => l.startsWith('**Como aplicar:**')) ?? ''
  const perm = aplicar('permissao-por-area'), aviso = aplicar('aviso-fechamento')
  assert.ok(perm.includes('settings .') && aviso.includes('settings .'), 'o leitor nao achou as duas entradas')
  assert.match(perm, /aviso-fechamento/)
  assert.match(perm, /falta o \.claude\/hooks\/aviso-fechamento\.mjs/)
  assert.match(perm, /a partir da próxima conversa/)
  assert.match(aviso, /permissao-por-area/)
  assert.match(aviso, /`allow` só passa a valer depois que a pessoa responde que confia na pasta/)
})

// 5.91 (bloco A, D1 a D5): a pasta-mae atualiza pelo motor, com plano gravado, recusa de plano velho, copia
// em _kit-anterior-* e desfazer. Pasta-mae de mentira com o .gitignore fechado do kit e os tres mistos
const GITIGNORE_DO_KIT = readFileSync(fileURLToPath(new URL('../.gitignore', import.meta.url)))
const MISTOS_DA_MAE = ['.gitignore', '.claude/settings.json', 'RESPONDA-AQUI.txt']
// o editado e o que some de dentro do bloco do motor (o _modelo/), que entram juntos ou nenhum
const DO_MOTOR = '_modelo/.claude/skills/b/SKILL.md,_modelo/y.md,_modelo/velho.md'
function comMaeAplicar(fn) {
  return comMae(ctx => {
    writeFileSync(join(ctx.mae, '.gitignore'), GITIGNORE_DO_KIT)
    escrever(ctx.mae, { '.claude/settings.json': '{"meu":1}\n', 'RESPONDA-AQUI.txt': 'respostas\n' })
    return fn(ctx)
  })
}
// todo arquivo da pasta-mae fora das _kit-anterior-*, com os bytes
const foto = mae => Object.fromEntries(listar(mae).filter(r => !r.startsWith('_kit-anterior-')).sort().map(r => [r, readFileSync(join(mae, r)).toString('base64')]))
const copiasDe = mae => readdirSync(mae).filter(n => /^_kit-anterior-5\.41-\d{8}-\d{6}$/.test(n))
const maePlano = (kitNovo, mae) => rodar(['mae', 'plano', kitNovo, '--mae', mae])

test('mae plano grava o plano em _kit-anterior-plano/ com os 4 grupos e os dois hashes de cada caminho', () => comMaeAplicar(({ mae, kitNovo }) => {
  const r = maePlano(kitNovo, mae)
  assert.equal(r.codigo, 0, r.saida)
  const plano = JSON.parse(ler(mae, '_kit-anterior-plano/plano.json'))
  assert.deepEqual(plano.grupos, compararMae({ kitNovo, mae }))
  const caminhos = Object.values(plano.grupos).flat()
  assert.ok(caminhos.length === 11, `canario: os 4 grupos vieram cheios (${caminhos.length})`)
  assert.deepEqual(Object.keys(plano.hashes).sort(), [...caminhos].sort())
  assert.deepEqual(plano.hashes['_ferramentas/novo.mjs'], { mae: null, kit: hashArquivo(Buffer.from('x\n')) })
  assert.deepEqual(plano.hashes['_modelo/velho.md'], { mae: hashArquivo(Buffer.from('saiu\n')), kit: null })
  assert.ok(r.saida.split('\n').includes('Editado na pasta-mae (pergunta um por um): 3'), r.saida)
  assert.ok(r.saida.includes('_kit-anterior-plano/plano.json'), r.saida)
  assert.ok(r.saida.split('\n').some(l => l.startsWith('Bloco do motor') && l.includes('_modelo/y.md') && l.includes('_modelo/velho.md') && !l.includes('docs/outro.md')), r.saida)
}))

test('mae aplicar troca o novo e o que ninguem mexeu, guarda a copia com os mistos e o adicionados.json, e so mexe no editado e no some aprovados', () => comMaeAplicar(({ mae, kitNovo }) => {
  assert.equal(maePlano(kitNovo, mae).codigo, 0)
  const r = rodar(['mae', 'aplicar', '--mae', mae, '--tambem', DO_MOTOR])
  assert.equal(r.codigo, 0, r.saida)
  assert.equal(ler(mae, '_ferramentas/novo.mjs'), 'x\n')
  assert.equal(ler(mae, 'docs/guia.md'), 'guia novo\n')
  assert.equal(ler(mae, '_modelo/x.md'), 'novo x\n')
  assert.equal(ler(mae, '_modelo/y.md'), 'novo y\n', 'editado aprovado entra')
  assert.equal(ler(mae, 'docs/outro.md'), 'eu\n', 'editado fora do --tambem fica')
  assert.ok(!existsSync(join(mae, '_modelo/velho.md')), 'o que some aprovado sai')
  assert.equal(ler(mae, '.claude/skills/velha/SKILL.md'), 'velha\n', 'o que some fora do --tambem fica')
  const copias = copiasDe(mae)
  assert.equal(copias.length, 1, readdirSync(mae).join(', '))
  const copia = join(mae, copias[0])
  assert.equal(readFileSync(join(copia, 'arquivos', '_modelo/x.md'), 'utf8'), 'velho' + CRLF)
  assert.equal(readFileSync(join(copia, 'arquivos', '_modelo/velho.md'), 'utf8'), 'saiu\n')
  for (const m of MISTOS_DA_MAE) assert.ok(existsSync(join(copia, 'arquivos', m)), `misto sempre na copia: ${m}`)
  assert.ok(!existsSync(join(copia, 'arquivos', 'docs/outro.md')), 'o que nao muda fica fora da copia')
  assert.deepEqual(JSON.parse(readFileSync(join(copia, 'adicionados.json'), 'utf8')), ['_ferramentas/novo.mjs'])
  assert.ok(existsSync(join(copia, 'atualizar-projeto.mjs')), 'a copia leva o motor')
  assert.ok(!existsSync(join(mae, '_kit-anterior-plano')), 'o plano usado sai')
  assert.ok(r.saida.split('\n').includes(`Pra voltar: node ${copias[0]}/atualizar-projeto.mjs mae desfazer`), r.saida)
}))

test('mae aplicar recusa plano velho: grupo mudou, editado aprovado editado de novo, arquivo do kit novo trocado, kit novo sumiu', () => {
  const casos = [
    ['grupo mudou', ({ mae }) => escrever(mae, { 'docs/guia.md': 'mexi agora\n' }), []],
    ['editado de novo', ({ mae, kitNovo }) => {
      escrever(mae, { 'docs/outro.md': 'eu de novo\n' })
      assert.ok(compararMae({ kitNovo, mae }).editado.includes('docs/outro.md'), 'canario: segue no mesmo grupo')
    }, ['docs/outro.md']],
    ['kit novo trocado', ({ mae, kitNovo }) => {
      const antes = compararMae({ kitNovo, mae })
      escrever(kitNovo, { 'docs/outro.md': 'outro 2\n' })
      assert.deepEqual(compararMae({ kitNovo, mae }), antes, 'canario: os grupos nao mudam')
    }, ['docs/outro.md']],
    ['kit novo sumiu', ({ kitNovo }) => rmSync(kitNovo, { recursive: true, force: true }), []],
  ]
  for (const [nome, mexer, tambem] of casos) comMaeAplicar(ctx => {
    assert.equal(maePlano(ctx.kitNovo, ctx.mae).codigo, 0, nome)
    mexer(ctx)
    const antes = foto(ctx.mae)
    const r = rodar(['mae', 'aplicar', '--mae', ctx.mae, '--tambem', [DO_MOTOR, ...tambem].join(',')])
    assert.ok(recusou(r, 'plano-velho'), `${nome}: ${r.saida}`)
    assert.deepEqual(foto(ctx.mae), antes, `${nome}: nada mudou`)
    assert.deepEqual(copiasDe(ctx.mae), [], `${nome}: sem copia`)
  })
})

test('mae aplicar recusa aprovar fora do plano e o bloco do motor pela metade, sem mexer em nada', () => comMaeAplicar(({ mae, kitNovo }) => {
  assert.equal(maePlano(kitNovo, mae).codigo, 0)
  const antes = foto(mae)
  for (const tambem of ['docs/guia.md', '_ferramentas/novo.mjs', 'Projeto-01/_contexto/empresa.md']) {
    const r = rodar(['mae', 'aplicar', '--mae', mae, '--tambem', `${DO_MOTOR},${tambem}`])
    assert.ok(recusou(r, 'aprovar-fora-do-plano'), `${tambem}: ${r.saida}`)
  }
  for (const args of [[], ['--tambem', '_modelo/y.md,docs/outro.md'], ['--sem-motor', '--tambem', '_modelo/y.md']]) {
    const r = rodar(['mae', 'aplicar', '--mae', mae, ...args])
    assert.ok(recusou(r, 'motor-pela-metade'), `${args.join(' ')}: ${r.saida}`)
  }
  assert.deepEqual(foto(mae), antes)
  assert.deepEqual(copiasDe(mae), [])
  assert.ok(existsSync(join(mae, '_kit-anterior-plano/plano.json')), 'o plano fica pra a proxima tentativa')
}))

test('mae aplicar --sem-motor deixa o bloco do motor intacto e aplica o resto', () => comMaeAplicar(({ mae, kitNovo }) => {
  const doBloco = f => Object.fromEntries(Object.entries(f).filter(([r]) => /^(_modelo\/|_ferramentas\/|VERSAO$|\.claude\/skills\/(setup|novo-projeto)\/)/.test(r)))
  const antes = doBloco(foto(mae))
  assert.ok(Object.keys(antes).length > 5, 'canario: o bloco do motor tem arquivo')
  assert.equal(maePlano(kitNovo, mae).codigo, 0)
  const r = rodar(['mae', 'aplicar', '--mae', mae, '--sem-motor', '--tambem', 'docs/outro.md,.claude/skills/velha/SKILL.md'])
  assert.equal(r.codigo, 0, r.saida)
  assert.deepEqual(doBloco(foto(mae)), antes)
  assert.equal(ler(mae, 'docs/guia.md'), 'guia novo\n')
  assert.equal(ler(mae, 'docs/outro.md'), 'outro\n')
  assert.ok(!existsSync(join(mae, '.claude/skills/velha')))
}))

test('mae desfazer volta byte a byte, apaga o que entrou e guarda o antes; o desfazer do desfazer pelo --backup volta a versao nova', () => comMaeAplicar(({ mae, kitNovo }) => {
  const antes = foto(mae)
  assert.equal(maePlano(kitNovo, mae).codigo, 0)
  assert.equal(rodar(['mae', 'aplicar', '--mae', mae, '--tambem', DO_MOTOR]).codigo, 0)
  writeFileSync(join(mae, 'RESPONDA-AQUI.txt'), 'respondi depois\n')
  const depois = foto(mae)
  assert.notDeepEqual(depois, antes, 'canario: o aplicar mudou a pasta-mae')
  const [copia] = copiasDe(mae)
  const d = rodar(['mae', 'desfazer', '--mae', mae])
  assert.equal(d.codigo, 0, d.saida)
  assert.deepEqual(foto(mae), antes, 'volta byte a byte')
  assert.ok(!existsSync(join(mae, '_ferramentas/novo.mjs')), 'o que entrou sai')
  const seguranca = readdirSync(mae).filter(n => /^_kit-anterior-desfazer-\d{8}-\d{6}$/.test(n))
  assert.equal(seguranca.length, 1, readdirSync(mae).join(', '))
  assert.equal(readFileSync(join(mae, seguranca[0], 'arquivos', 'RESPONDA-AQUI.txt'), 'utf8'), 'respondi depois\n', 'o antes do desfazer fica guardado')
  assert.ok(!existsSync(join(mae, copia)) && existsSync(join(mae, `_kit-anterior-desfeito-${copia.slice('_kit-anterior-'.length)}`)), readdirSync(mae).join(', '))
  const dois = rodar(['mae', 'desfazer', '--mae', mae])
  assert.equal(dois.codigo, 1, dois.saida)
  assert.match(dois.saida, /nenhuma copia/)
  assert.deepEqual(foto(mae), antes, 'o segundo desfazer sem --backup nao reaplica')
  const volta = rodar(['mae', 'desfazer', '--mae', mae, '--backup', seguranca[0]])
  assert.equal(volta.codigo, 0, volta.saida)
  assert.deepEqual(foto(mae), depois, 'o desfazer do desfazer volta a versao nova')
}))

// Codex comum do bloco A: misto que nao existia antes e a conversa cria depois do motor sai no desfazer;
// o .gitignore, ganho do motor, volta com a linha que deixa as copias fora do GitHub
test('mae desfazer tira o settings.json criado depois do aplicar e mantem a linha do .gitignore', () => comMae(({ mae, kitNovo }) => {
  writeFileSync(join(mae, '.gitignore'), '.env\n')
  assert.ok(!existsSync(join(mae, '.claude/settings.json')) && !existsSync(join(mae, 'RESPONDA-AQUI.txt')), 'canario: os dois mistos nao existem')
  assert.equal(maePlano(kitNovo, mae).codigo, 0)
  assert.equal(rodar(['mae', 'aplicar', '--mae', mae, '--tambem', DO_MOTOR]).codigo, 0)
  const [copia] = copiasDe(mae)
  assert.deepEqual(JSON.parse(readFileSync(join(mae, copia, 'adicionados.json'), 'utf8')).sort(), ['.claude/settings.json', 'RESPONDA-AQUI.txt', '_ferramentas/novo.mjs'])
  escrever(mae, { '.claude/settings.json': '{"hooks":{}}\n' })
  const d = rodar(['mae', 'desfazer', '--mae', mae])
  assert.equal(d.codigo, 0, d.saida)
  assert.ok(!existsSync(join(mae, '.claude/settings.json')), 'o settings criado depois sai')
  assert.equal(ler(mae, '.gitignore'), '.env\n/_kit-anterior-*/\n', 'a linha das copias fica')
}))

test('mae desfazer: a copia manual antiga (_kit-anterior-2026-11-01/) nao vira candidata', () => comMaeAplicar(({ mae, kitNovo }) => {
  escrever(mae, { '_kit-anterior-2026-11-01/README.md': 'versao velha\n', '_kit-anterior-2026-11-01/_modelo/x.md': 'bem velho\n' })
  const antes = foto(mae)
  const so = rodar(['mae', 'desfazer', '--mae', mae])
  assert.equal(so.codigo, 1, so.saida)
  assert.match(so.saida, /nenhuma copia/)
  assert.deepEqual(foto(mae), antes)
  assert.ok(existsSync(join(mae, '_kit-anterior-2026-11-01/README.md')), 'a copia manual fica')
  assert.equal(maePlano(kitNovo, mae).codigo, 0)
  assert.equal(rodar(['mae', 'aplicar', '--mae', mae, '--tambem', DO_MOTOR]).codigo, 0)
  const d = rodar(['mae', 'desfazer', '--mae', mae])
  assert.equal(d.codigo, 0, d.saida)
  assert.ok(!d.saida.includes('2026-11-01'), d.saida)
  assert.deepEqual(foto(mae), antes)
  assert.equal(ler(mae, '_kit-anterior-2026-11-01/README.md'), 'versao velha\n')
}))

test('.gitignore antigo da pasta-mae ganha a linha do _kit-anterior-, no final de linha dele, uma vez so; o fechado nao muda', () => {
  comMaeAplicar(({ mae, kitNovo }) => {
    assert.equal(maePlano(kitNovo, mae).codigo, 0)
    assert.equal(rodar(['mae', 'aplicar', '--mae', mae, '--tambem', DO_MOTOR]).codigo, 0)
    assert.ok(readFileSync(join(mae, '.gitignore')).equals(GITIGNORE_DO_KIT), 'o fechado fica byte a byte')
  })
  comMaeAplicar(({ mae, kitNovo }) => {
    const velho = '.env' + CRLF + 'Projeto-01/' + CRLF
    writeFileSync(join(mae, '.gitignore'), velho)
    for (let i = 0; i < 2; i++) {
      assert.equal(maePlano(kitNovo, mae).codigo, 0)
      const r = rodar(['mae', 'aplicar', '--mae', mae, ...(i ? [] : ['--tambem', DO_MOTOR])])
      assert.equal(r.codigo, 0, r.saida)
    }
    assert.equal(ler(mae, '.gitignore'), velho + '/_kit-anterior-*/' + CRLF)
  })
  // a linha datada que o Passo 3.1 da skill velha mandava por so cobre aquela pasta: ganha a linha do padrao;
  // regra que ja cobre o padrao fica como esta (revisao interna da 5.91)
  for (const [velho, esperado] of [
    ['.env\n_kit-anterior-2026-11-01/\n', '.env\n_kit-anterior-2026-11-01/\n/_kit-anterior-*/\n'],
    ['.env\n_kit-anterior-*\n', '.env\n_kit-anterior-*\n'],
    // Codex final da 5.91: o * com liberacao depois nao barra a copia, e a linha antes de um ! tambem nao
    ['*\n!*/\n!*.md\n!*.json\n!*.mjs\n', '*\n!*/\n!*.md\n!*.json\n!*.mjs\n/_kit-anterior-*/\n'],
    ['/_kit-anterior-*/\n!*/\n', '/_kit-anterior-*/\n!*/\n/_kit-anterior-*/\n'],
  ]) {
    comMaeAplicar(({ mae, kitNovo }) => {
      writeFileSync(join(mae, '.gitignore'), velho)
      assert.equal(maePlano(kitNovo, mae).codigo, 0)
      const r = rodar(['mae', 'aplicar', '--mae', mae, '--tambem', DO_MOTOR])
      assert.equal(r.codigo, 0, r.saida)
      assert.equal(ler(mae, '.gitignore'), esperado)
    })
  }
})

test('a copia do motor na _kit-anterior- roda o desfazer com o --mae padrao, de outra pasta', () => comMaeAplicar(({ raiz, mae, kitNovo }) => {
  const antes = foto(mae)
  assert.equal(maePlano(kitNovo, mae).codigo, 0)
  const a = rodar(['mae', 'aplicar', '--mae', mae, '--tambem', DO_MOTOR])
  const linha = a.saida.split('\n').find(l => l.startsWith('Pra voltar: node '))
  assert.ok(linha, a.saida)
  const motor = linha.slice('Pra voltar: node '.length).replace(/ mae desfazer$/, '')
  assert.match(motor, /^_kit-anterior-5\.41-\d{8}-\d{6}\/atualizar-projeto\.mjs$/)
  const d = execFileSync(process.execPath, [join(mae, motor), 'mae', 'desfazer'], { cwd: raiz, encoding: 'utf8' })
  assert.match(d, /^Desfeito\./)
  assert.deepEqual(foto(mae), antes)
}))

// a saida do mae de antes da 5.91 (o /atualizar-kit velho instalado no aluno chama o motor novo com ele)
const MAE_DE_ANTES = ['Pasta-mae na versao 5.39, kit novo na 5.41.', '', 'Novo (entra no sim so): 1', '  - _ferramentas/novo.mjs', '',
  'Mudou e ninguem mexeu (entra no sim so): 5', '  - VERSAO', '  - _ferramentas/impressoes.json', '  - _modelo/.claude/skills/a/SKILL.md', '  - _modelo/x.md', '  - docs/guia.md', '',
  'Editado na pasta-mae (pergunta um por um): 3', '  - _modelo/.claude/skills/b/SKILL.md', '  - _modelo/y.md', '  - docs/outro.md', '',
  'Some, saiu do kit (pergunta um por um): 2', '  - .claude/skills/velha/SKILL.md', '  - _modelo/velho.md', ''].join('\n')

test('mae <kit-novo> de antes imprime igual, mais a linha do mae plano no fim, e nao grava nada', () => comMaeAplicar(({ mae, kitNovo }) => {
  const antes = readdirSync(mae).sort()
  const r = rodar(['mae', kitNovo, '--mae', mae])
  assert.equal(r.codigo, 0, r.saida)
  assert.ok(r.saida.startsWith(MAE_DE_ANTES), r.saida)
  const resto = r.saida.slice(MAE_DE_ANTES.length).split('\n')
  assert.deepEqual(resto.slice(1), [''], 'uma linha so a mais')
  assert.match(resto[0], /mae plano/)
  assert.deepEqual(readdirSync(mae).sort(), antes)
}))

test('nada que o motor grava na pasta-mae fica fora de _kit-anterior-*, e o .gitignore do kit deixa tudo fora do backup', () => comMaeAplicar(({ mae, kitNovo }) => {
  assert.equal(spawnSync('git', ['init', '-q', mae]).status, 0)
  const raizAntes = new Set(readdirSync(mae))
  const novos = new Set()
  const passos = [['plano', kitNovo, '--mae', mae], ['aplicar', '--mae', mae, '--tambem', DO_MOTOR], ['desfazer', '--mae', mae]]
  for (const p of passos) {
    const r = rodar(['mae', ...p])
    assert.equal(r.codigo, 0, `${p[0]}: ${r.saida}`)
    for (const n of readdirSync(mae)) if (!raizAntes.has(n)) novos.add(n)
    // o que a pasta tem agora dentro das novas, inclusive o plano antes do aplicar
    const arquivos = [...novos].filter(n => existsSync(join(mae, n))).flatMap(n => listar(join(mae, n)).map(r2 => `${n}/${r2}`))
    if (!arquivos.length) continue
    const ig = spawnSync('git', ['-C', mae, 'check-ignore', ...arquivos], { encoding: 'utf8' })
    assert.deepEqual(ig.stdout.split('\n').filter(Boolean).sort(), [...arquivos].sort(), `${p[0]}: fora do backup`)
  }
  assert.ok(novos.size >= 3, `canario: plano, copia e seguranca do desfazer (${[...novos].join(', ')})`)
  assert.deepEqual([...novos].filter(n => !n.startsWith('_kit-anterior-')), [])
}))

// 5.93 (B, D5 a D7): a regra 5 e o Stop do auto-sync andam juntos. O texto da regra manual vem do copiar.md do
// /setup (D5) e tem de ser o mesmo no do /novo-projeto (gemeos); a do auto-sync vem do _modelo/AGENTS.md
const linhaQueComeca = (rel, inicio) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
  .split('\n').map(l => l.trim()).find(l => l.startsWith(inicio))
const REGRA5_MANUAL = linhaQueComeca('../.claude/skills/setup/referencias/copiar.md', '**5. Backup manual.**')
const REGRA5_SYNC = linhaQueComeca('../_modelo/AGENTS.md', '**5. Auto-sync.**')
const STOP_DO_KIT = { Stop: SETTINGS_DO_KIT.hooks.Stop }
function projetoDoBackup(raiz, regra5, hooks) {
  const arquivos = {}
  if (regra5 !== undefined) arquivos['AGENTS.md'] = `# Projeto\n\n## Regras de operação\n\n${regra5}\n\n**6. Outra.** texto\n`
  if (hooks !== undefined) arquivos['.claude/settings.json'] = typeof hooks === 'string' ? hooks : JSON.stringify({ hooks })
  return montarProjeto(raiz, arquivos)
}

test('regra 5: o texto manual existe e e o mesmo no copiar.md do /setup e do /novo-projeto', () => {
  assert.ok(REGRA5_MANUAL && REGRA5_MANUAL.length > 40, 'copiar.md do /setup sem a regra 5 manual')
  assert.ok(REGRA5_SYNC, '_modelo/AGENTS.md sem a regra 5 do auto-sync')
  assert.equal(linhaQueComeca('../.claude/skills/novo-projeto/referencias/copiar.md', '**5. Backup manual.**'), REGRA5_MANUAL)
})

test('regra 5: manual com o Stop do auto-sync da aviso com o conserto dos dois lados', () => comPasta(raiz => {
  const avisos = avisosDoBackup(projetoDoBackup(raiz, REGRA5_MANUAL, STOP_DO_KIT))
  assert.equal(avisos.length, 1, JSON.stringify(avisos))
  assert.match(avisos[0], /quer o backup automático\?/)
  assert.match(avisos[0], /troque a regra 5 do AGENTS\.md pela "5\. Auto-sync" do _modelo\/AGENTS\.md/)
  assert.match(avisos[0], /tire do Stop do \.claude\/settings\.json só o comando do backup/)
  assert.doesNotMatch(avisos[0], /reaplique/)
}))

test('regra 5: a do auto-sync sem o Stop da aviso com o conserto dos dois lados', () => comPasta(raiz => {
  const casos = { vazio: {}, outro: { Stop: [{ hooks: [{ type: 'command', command: 'node outro.mjs' }] }] }, semSettings: undefined }
  for (const [nome, hooks] of Object.entries(casos)) {
    const avisos = avisosDoBackup(projetoDoBackup(join(raiz, nome), REGRA5_SYNC, hooks))
    assert.equal(avisos.length, 1, `${nome}: ${JSON.stringify(avisos)}`)
    assert.match(avisos[0], /quer o backup automático\?/)
    assert.match(avisos[0], /acrescente ao Stop do \.claude\/settings\.json o comando do backup/)
    assert.match(avisos[0], /auto-sync\.mjs/)
    assert.ok(avisos[0].endsWith(REGRA5_MANUAL), 'o conserto do outro lado traz o texto exato da regra manual')
    assert.doesNotMatch(avisos[0], /tire do Stop/)
  }
}))

test('regra 5: manual sem Stop e auto-sync com Stop ficam calados', () => comPasta(raiz => {
  assert.deepEqual(avisosDoBackup(projetoDoBackup(join(raiz, 'a'), REGRA5_MANUAL, {})), [])
  assert.deepEqual(avisosDoBackup(projetoDoBackup(join(raiz, 'b'), REGRA5_MANUAL, undefined)), [])
  assert.deepEqual(avisosDoBackup(projetoDoBackup(join(raiz, 'c'), REGRA5_SYNC, STOP_DO_KIT)), [])
}))

// o Stop do backup de antes da 4.3c (fcd8e1e2^:SabinOS-Sistema/_modelo/.claude/settings.json): bash que faz o commit
// 'auto-sync:' e o push sozinho, sem o auto-sync.mjs. O /atualizar-kit reconhece pelo 'auto-sync:' no comando
const STOP_BASH = { Stop: [{ hooks: [{ type: 'command', command: `bash -c 'git rev-parse --git-dir >/dev/null 2>&1 || exit 0; git remote get-url origin >/dev/null 2>&1 || exit 0; git add -A >/dev/null 2>&1; git diff --staged --quiet && exit 0; git commit -m "auto-sync: $(date +"%Y-%m-%d %H:%M")" >/dev/null 2>&1; git push --quiet; true'` }] }] }
// a regra 5 do auto-sync como saiu no _modelo de 2026-09 (git log -S no _modelo/AGENTS.md: o titulo nunca mudou)
const REGRA5_SYNC_ANTIGA = '**5. Auto-sync.** O hook em `.claude/settings.json` salva o trabalho sozinho (commit e push) ao fim de cada resposta, se o GitHub estiver configurado. Por isso, não oferecer `/syncar` espontaneamente nem tratar "salvar" como pendência. Só rodar `/syncar` se o usuário pedir.'

test('regra 5: o Stop antigo em bash conta como o Stop do backup', () => comPasta(raiz => {
  assert.ok(STOP_BASH.Stop[0].hooks[0].command.includes('auto-sync:') && !STOP_BASH.Stop[0].hooks[0].command.includes('auto-sync.mjs'), 'canario: o Stop bash nao cita o script')
  assert.deepEqual(avisosDoBackup(projetoDoBackup(join(raiz, 'a'), REGRA5_SYNC, STOP_BASH)), [])
  const avisos = avisosDoBackup(projetoDoBackup(join(raiz, 'b'), REGRA5_MANUAL, STOP_BASH))
  assert.equal(avisos.length, 1, JSON.stringify(avisos))
  assert.match(avisos[0], /diz backup manual/)
  assert.match(avisos[0], /tire do Stop do \.claude\/settings\.json só o comando do backup/)
}))

test('regra 5: titulo livre que nao e o do auto-sync, com o Stop do backup, da o aviso do manual', () => comPasta(raiz => {
  const livre = '**5. Backup.** Sem backup automático: no fim da sessão, sugerir o `/syncar`.'
  for (const [nome, hooks] of Object.entries({ kit: STOP_DO_KIT, bash: STOP_BASH })) {
    const avisos = avisosDoBackup(projetoDoBackup(join(raiz, nome), livre, hooks))
    assert.equal(avisos.length, 1, `${nome}: ${JSON.stringify(avisos)}`)
    assert.match(avisos[0], /diz backup manual/)
  }
  assert.deepEqual(avisosDoBackup(projetoDoBackup(join(raiz, 'sem'), livre, {})), [], 'titulo livre sem Stop fica calado')
  assert.deepEqual(avisosDoBackup(projetoDoBackup(join(raiz, 'semRegra5'), '**4. Outra.** texto', STOP_DO_KIT)), [], 'sem regra 5 fica calado')
}))

// Codex comum volta 2: regra 5 da pessoa sobre outro assunto era lida como backup manual e o aviso mandava sobrescreve-la
test('regra 5: regra 5 da pessoa sobre outro assunto, com o Stop do backup, fica calada', () => comPasta(raiz => {
  const testes = '**5. Testes.** Rodar a suíte antes de entregar.'
  assert.deepEqual(avisosDoBackup(projetoDoBackup(join(raiz, 'kit'), testes, STOP_DO_KIT)), [])
  assert.deepEqual(avisosDoBackup(projetoDoBackup(join(raiz, 'bash'), testes, STOP_BASH)), [])
  assert.equal(avisosDoBackup(projetoDoBackup(join(raiz, 'canario'), REGRA5_MANUAL, STOP_DO_KIT)).length, 1, 'canario: a manual com Stop segue avisando')
}))

// Codex final: o proprio aviso gera '**6. Backup manual.**' no Auto-sync renumerado; a manual fora da 5 passava calada
test('regra 5: a regra manual renumerada, com o Stop do backup, da o aviso pelo numero dela', () => comPasta(raiz => {
  const renum = '**5. Fotos no Drive.** regra da pessoa\n\n' + REGRA5_MANUAL.replace('**5. Backup manual.**', '**6. Backup manual.**')
  assert.ok(renum.includes('**6. Backup manual.**'), 'canario: a manual desceu pra 6')
  const avisos = avisosDoBackup(projetoDoBackup(join(raiz, 'a'), renum, STOP_DO_KIT))
  assert.equal(avisos.length, 1, JSON.stringify(avisos))
  assert.match(avisos[0], /a regra 6 do AGENTS\.md diz backup manual/)
  assert.match(avisos[0], /troque a regra 6 do AGENTS\.md/)
  assert.doesNotMatch(avisos[0], /regra 5/)
  assert.deepEqual(avisosDoBackup(projetoDoBackup(join(raiz, 'b'), renum, {})), [], 'sem Stop fica calado')
}))

// Codex final volta 2: titulo que fala de backup automatico nao e a regra manual
test('regra 5: titulo de backup automatico, com o Stop do backup, fica calado', () => comPasta(raiz => {
  const auto = '**5. Backup automático.** O hook salva sozinho no fim de cada resposta.'
  assert.deepEqual(avisosDoBackup(projetoDoBackup(join(raiz, 'a'), auto, STOP_DO_KIT)), [])
  const ambas = auto + '\n\n' + REGRA5_MANUAL.replace('**5. Backup manual.**', '**6. Backup manual.**')
  const avisos = avisosDoBackup(projetoDoBackup(join(raiz, 'b'), ambas, STOP_DO_KIT))
  assert.equal(avisos.length, 1, 'canario: a manual depois da automatica segue avisando')
  assert.match(avisos[0], /a regra 6 do AGENTS\.md diz backup manual/)
}))

// Codex comum volta 2: bloco do Stop com hooks que nao e lista derrubava o conferir
test('regra 5: bloco do Stop com hooks malformado nao derruba o aviso', () => comPasta(raiz => {
  for (const [nome, bloco] of Object.entries({ objeto: { hooks: {} }, texto: { hooks: 'x' }, nulo: null })) {
    assert.doesNotThrow(() => avisosDoBackup(projetoDoBackup(join(raiz, nome), REGRA5_MANUAL, { Stop: [bloco] })), nome)
    assert.deepEqual(avisosDoBackup(projetoDoBackup(join(raiz, nome + '2'), REGRA5_MANUAL, { Stop: [bloco] })), [], nome)
  }
}))

test('regra 5: a do auto-sync no texto antigo, com o Stop, fica calada', () => comPasta(raiz => {
  assert.deepEqual(avisosDoBackup(projetoDoBackup(join(raiz, 'a'), REGRA5_SYNC_ANTIGA, STOP_DO_KIT)), [])
  assert.deepEqual(avisosDoBackup(projetoDoBackup(join(raiz, 'b'), REGRA5_SYNC_ANTIGA, STOP_BASH)), [])
  assert.equal(avisosDoBackup(projetoDoBackup(join(raiz, 'c'), REGRA5_SYNC_ANTIGA, {})).length, 1, 'sem Stop avisa')
}))

// interna 2: a pessoa pos uma regra propria como 5 e o Auto-sync desceu pra 6; o titulo do auto-sync vale em qualquer numero
test('regra 5: o Auto-sync renumerado conta como a regra do auto-sync', () => comPasta(raiz => {
  const renum = '**5. Fotos no Drive.** regra da pessoa\n\n' + REGRA5_SYNC.replace('**5. Auto-sync.**', '**6. Auto-sync.**')
  assert.ok(renum.includes('**6. Auto-sync.**'), 'canario: a regra do auto-sync desceu pra 6')
  assert.deepEqual(avisosDoBackup(projetoDoBackup(join(raiz, 'a'), renum, STOP_DO_KIT)), [], 'com o Stop fica calado')
  const avisos = avisosDoBackup(projetoDoBackup(join(raiz, 'b'), renum, {}))
  assert.equal(avisos.length, 1, JSON.stringify(avisos))
  assert.match(avisos[0], /acrescente ao Stop do \.claude\/settings\.json o comando do backup/)
}))

// o lado 'quer o automatico' mandava reaplicar o bloco Stop do _modelo: lido como substituir, apagava o hook da pessoa
test('regra 5: o conserto do lado automatico acrescenta o backup ao Stop sem tirar os outros', () => comPasta(raiz => {
  const outro = { Stop: [{ hooks: [{ type: 'command', command: 'node outro.mjs' }] }] }
  const avisos = avisosDoBackup(projetoDoBackup(raiz, REGRA5_SYNC, outro))
  assert.equal(avisos.length, 1, JSON.stringify(avisos))
  assert.match(avisos[0], /acrescente ao Stop do \.claude\/settings\.json o comando do backup \(o que chama o \.claude\/hooks\/auto-sync\.mjs, igual ao do _modelo\/\.claude\/settings\.json do kit\) e mantenha os outros/)
  assert.doesNotMatch(avisos[0], /reaplique/)
  const ler = rel => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
  const entrada = ler('./mudancas.md').split('## regra5-com-stop')[1]?.split('\n## ')[0] ?? ''
  assert.ok(entrada.length > 0, 'canario: a entrada regra5-com-stop existe')
  assert.match(entrada, /acrescentar ao `Stop` do `\.claude\/settings\.json` o comando do backup/)
  assert.doesNotMatch(entrada, /reaplicar o bloco `Stop`/)
  const checar = ler('../_modelo/.claude/skills/checar/SKILL.md')
  assert.match(checar, /acrescentar ao `Stop` do `settings\.json` do projeto o comando do backup/)
  assert.doesNotMatch(checar, /reaplicar o bloco `Stop`/)
}))

// Codex comum: com o Auto-sync na 6, o conserto do lado 'nao quer' trocava a regra 5 (a da pessoa) e deixava a 6
test('regra 5: o aviso do Auto-sync renumerado nomeia a regra pelo numero dela', () => comPasta(raiz => {
  const renum = '**5. Fotos no Drive.** regra da pessoa\n\n' + REGRA5_SYNC.replace('**5. Auto-sync.**', '**6. Auto-sync.**')
  const avisos = avisosDoBackup(projetoDoBackup(raiz, renum, {}))
  assert.equal(avisos.length, 1, JSON.stringify(avisos))
  assert.match(avisos[0], /a regra 6 do AGENTS\.md diz que o backup é automático/)
  assert.match(avisos[0], /troque a regra 6 do AGENTS\.md/)
  assert.ok(avisos[0].endsWith(REGRA5_MANUAL.replace('**5. Backup manual.**', '**6. Backup manual.**')), 'a regra manual sai com o numero 6')
  assert.doesNotMatch(avisos[0], /regra 5|\*\*5\. Backup manual/)
}))

// Codex comum: tirar o bloco Stop inteiro apagava o hook da pessoa que divide o Stop com o backup
test('regra 5: o conserto do lado manual tira so o comando do backup do Stop', () => comPasta(raiz => {
  const avisos = avisosDoBackup(projetoDoBackup(raiz, REGRA5_MANUAL, STOP_DO_KIT))
  assert.equal(avisos.length, 1, JSON.stringify(avisos))
  assert.match(avisos[0], /tire do Stop do \.claude\/settings\.json só o comando do backup \(o que cita auto-sync\.mjs ou auto-sync:\) e mantenha os outros/)
  assert.match(avisos[0], /o bloco Stop só sai inteiro se ficar vazio/)
  assert.doesNotMatch(avisos[0], /tire o bloco Stop/)
  // o mesmo conserto na entrada regra5-com-stop do mudancas.md e no /checar
  const ler = rel => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
  const entrada = ler('./mudancas.md').split('## regra5-com-stop')[1]?.split('\n## ')[0] ?? ''
  const checar = ler('../_modelo/.claude/skills/checar/SKILL.md')
  for (const [nome, texto] of Object.entries({ mudancas: entrada, checar })) {
    assert.ok(texto.length > 0, `${nome}: texto achado`)
    assert.match(texto, /só o comando do backup \(o que cita `auto-sync\.mjs` ou `auto-sync:`\) e manter os outros/, nome)
    assert.match(texto, /o bloco `Stop` só sai inteiro se ficar vazio/, nome)
    assert.doesNotMatch(texto, /tirar só o bloco `Stop`/, nome)
  }
}))

test('regra 5: settings.json quebrado ou sem AGENTS.md nao derruba o conferir', () => comPasta(raiz => {
  assert.deepEqual(avisosDoBackup(projetoDoBackup(join(raiz, 'a'), REGRA5_MANUAL, '{ quebrado')), [])
  assert.deepEqual(avisosDoBackup(projetoDoBackup(join(raiz, 'b'), REGRA5_MANUAL, '{"hooks":{"Stop":"x"}}')), [])
  assert.deepEqual(avisosDoBackup(projetoDoBackup(join(raiz, 'c'), undefined, STOP_DO_KIT)), [])
  const { kit, projeto } = cenario(join(raiz, 'd'))
  rmSync(join(projeto, 'AGENTS.md'))
  escrever(projeto, { '.claude/settings.json': '{ quebrado' })
  const c = rodar(['conferir', projeto, '--kit', kit])
  assert.ok(c.saida.length > 0, 'o conferir rodou e imprimiu')
  assert.doesNotMatch(c.saida, /erro:|Aviso do backup/)
}))

test('linha de comando: o conferir mostra o aviso da regra 5 sem mudar o resultado', () => comPasta(raiz => {
  const { kit, projeto } = cenario(raiz)
  rodar(['plano', projeto, '--kit', kit])
  rodar(['aplicar', projeto])
  escrever(projeto, { 'AGENTS.md': `${REGRA5_MANUAL}\n`, '.claude/settings.json': JSON.stringify({ hooks: STOP_DO_KIT }) })
  const c = rodar(['conferir', projeto, '--kit', kit])
  assert.equal(c.codigo, 0, c.saida)
  assert.match(c.saida, /em dia/)
  assert.match(c.saida, /Aviso do backup: .*quer o backup automático\?/)
}))
