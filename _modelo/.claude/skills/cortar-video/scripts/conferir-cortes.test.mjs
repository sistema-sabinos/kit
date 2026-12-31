import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { conferirCortes, encaixar, resumo } from './conferir-cortes.mjs'
import { lerPalavras } from './frases.mjs'

const SCRIPT = fileURLToPath(new URL('./conferir-cortes.mjs', import.meta.url))
// 400 palavras, uma a cada 0,5 s, cada uma com 0,4 s de fala e 0,1 s de pausa (200 s de video)
const PALAVRAS = Array.from({ length: 400 }, (_, i) => ({ text: ` p${i}`, startMs: i * 500, endMs: i * 500 + 400 }))
// o gancho e o comeco do trecho como foi falado: as quatro palavras a partir do inicio
const dito = (inicio) => [0, 1, 2, 3].map((k) => `p${Math.round(inicio * 2) + k}`).join(' ')
const corte = (inicio, fim, extra = {}) => ({ inicio, fim, titulo: 'Titulo', gancho: dito(inicio), motivo: 'ideia fechada com gancho forte', legenda: 'Legenda do post', ...extra })
const dados = (cortes, extra = {}) => ({ video: 'producao/cortes/x/live.mp4', origem: 'meu', cortes, ...extra })

test('conferir: a palavra entra quando o pedido passa da metade dela, com a folga e sem passar do meio da pausa', () => {
  // longe da borda de qualquer frase (elas quebram a cada 20 s): 5,13 cai antes da metade da p10 (5,0 a 5,4) e 30,3 depois da
  // metade da p60 (30,0 a 30,4); pausa de 0,1 s: a folga para no meio (0,05 s)
  const e = encaixar(5.13, 30.3, lerPalavras(PALAVRAS))
  assert.deepEqual(e && [e.inicio, e.fim], [4.95, 30.45])
  // pedido que so encosta na palavra nao puxa ela: o comeco no fim da p10, o fim no comeco da p60
  const fora = encaixar(5.3, 30.1, lerPalavras(PALAVRAS))
  assert.deepEqual([fora.primeira, fora.ultima, fora.inicio, fora.fim], [11, 59, 5.45, 29.95])
  // pausa larga (1 s): a folga inteira, 0,20 s antes e 0,15 s depois
  const largas = lerPalavras([{ text: ' a', startMs: 8000, endMs: 9000 }, { text: ' b', startMs: 10000, endMs: 10500 }, { text: ' c', startMs: 11500, endMs: 12000 }])
  const e2 = encaixar(10, 10.5, largas)
  assert.deepEqual([e2.inicio, e2.fim], [9.8, 10.65])
  // primeira palavra do video: nunca antes do zero
  assert.equal(encaixar(0.1, 20, lerPalavras(PALAVRAS)).inicio, 0)
})

// Conferencia da 5.118: a ultima palavra do trecho acaba em 817,9 s e a frase seguinte so comeca em 823,0. Pedindo o fim
// em 820,2 saia 818,05 sem aviso nenhum, e pedindo 822,0 saia 823,55, com a primeira palavra da frase seguinte
const MEDIDO = [
  ...Array.from({ length: 80 }, (_, i) => ({ text: ` dito${i}`, startMs: 778000 + i * 500, endMs: 778400 + i * 500 })),
  { text: ' Agora', startMs: 823000, endMs: 823400 }, { text: ' outra', startMs: 823900, endMs: 824300 },
]

test('5.118 encaixar: fim pedido no silencio vale, parando antes da frase seguinte, sem nenhuma palavra dela', () => {
  const ps = lerPalavras(MEDIDO)
  assert.deepEqual([ps[79].fim, ps[80].texto, ps[80].ini], [817.9, 'Agora', 823], 'canario: o silencio vai de 817,9 a 823,0')
  const sai = (fim) => { const e = encaixar(790, fim, ps); return [e.fim, ps[e.ultima].texto] }
  assert.deepEqual([820.2, 822, 822.98].map(sai), [[820.2, 'dito79'], [822, 'dito79'], [822.8, 'dito79']])
  // o pedido ja entrou na frase seguinte, mas a menos de 1 s do comeco dela: ela fica de fora, ate com a primeira palavra passada
  assert.deepEqual([823.1, 823.5].map(sai), [[822.8, 'dito79'], [822.8, 'dito79']])
  // depois da ultima palavra do video
  assert.deepEqual(sai(900), [900, 'outra'])
})

test('5.118 encaixar: inicio pedido no silencio vale, depois da frase de antes, sem nenhuma palavra dela', () => {
  const ps = lerPalavras(MEDIDO)
  const sai = (inicio) => { const e = encaixar(inicio, 824.2, ps); return [e.inicio, ps[e.primeira].texto] }
  assert.deepEqual([817.95, 818.5, 822].map(sai), [[818.05, 'Agora'], [818.5, 'Agora'], [822, 'Agora']])
  // ainda dentro da frase de antes, a menos de 1 s do fim dela
  assert.deepEqual(sai(817.5), [818.05, 'Agora'])
  // antes da primeira palavra do video, e nunca antes do zero
  assert.deepEqual([encaixar(700, 790, ps).inicio, encaixar(-3, 790, ps).inicio, encaixar(700, 790, ps).primeira], [700, 0, 0])
  // so silencio entre o inicio e o fim, e tempo depois de toda a fala: nada pra encaixar
  assert.equal(encaixar(819, 822, ps), null)
  assert.equal(encaixar(900, 950, ps), null)
  assert.equal(encaixar(10, 20, ps), null)
})

// tres frases coladas, como o whisper escreve: 10 a 16 s, 16 a 21 e 21 a 27, uma palavra a cada 0,5 s
const COLADAS = lerPalavras(Array.from({ length: 34 }, (_, i) => ({ text: ` c${i}${[11, 21, 33].includes(i) ? '.' : ''}`, startMs: 10000 + i * 500, endMs: 10500 + i * 500 })))

test('5.118 encaixar: pedido a menos de 1 s do comeco ou do fim de uma frase vale essa borda, sem palavra da vizinha', () => {
  const pega = (inicio, fim) => { const e = encaixar(inicio, fim, COLADAS); return [e.primeira, e.ultima] }
  // a frase do meio, pedida pelo relogio do player (segundo inteiro) ou com ate 0,9 s de erro pra qualquer lado
  for (const [inicio, fim] of [[16, 21], [16.1, 21.1], [15.1, 21.9], [16.9, 20.1], [15.6, 20.4]]) assert.deepEqual(pega(inicio, fim), [12, 21], `pedido ${inicio} a ${fim}`)
  // longe das bordas vale o pedido, palavra por palavra: 14,9 ja passou da metade da palavra de 14,5, e 22,1 nao chegou na da de 22,0
  assert.deepEqual(pega(14.9, 22.1), [10, 23])
  // perto do fim da frase o silencio de depois dela fica de fora, e perto do comeco, o de antes
  const ps = lerPalavras(MEDIDO)
  assert.deepEqual([817.2, 818.2, 818.8].map((fim) => encaixar(790, fim, ps).fim), [818.05, 818.05, 818.05])
  assert.deepEqual([822.1, 823.4].map((inicio) => encaixar(inicio, 824.2, ps).inicio), [822.8, 822.8])
  // frase curta tem as duas bordas perto: vale a mais perto (a Agora outra vai de 823,0 a 824,3)
  assert.deepEqual([encaixar(790, 823.6, ps).fim, encaixar(790, 823.7, ps).fim], [822.8, 824.45])
})

test('5.118 encaixar: tempo arredondado na borda nao puxa a palavra vizinha, nem com as palavras coladas ou curtas', () => {
  // o transcricao.md arredonda pra duas casas: 10,004 vira 10,00 e 10,506 vira 10,51. Uma frase so, de 5 a 14,5 s
  const bordas = [5000, 7000, 8600, 9500, 10004, 10506, 10530, 11200, 12800, 14500]
  const ps = lerPalavras(bordas.slice(1).map((endMs, i) => ({ text: ` c${i}`, startMs: bordas[i], endMs })))
  const pega = (inicio, fim) => { const e = encaixar(inicio, fim, ps); return [e.primeira, e.ultima] }
  assert.deepEqual(pega(10.0, 10.51), [4, 4])
  assert.deepEqual(pega(9.5, 10.0), [3, 3])
  // a palavra de 24 ms nao se perde quando o trecho comeca ou acaba nela
  assert.deepEqual(pega(10.51, 11.2), [5, 6])
  assert.deepEqual(pega(9.5, 10.53), [3, 5])
})

// o corte de um trecho do MEDIDO (a dito24 comeca em 790,0) e as linhas da lista que falam do silencio
const medido = (inicio, fim) => conferirCortes(dados([corte(inicio, fim, { gancho: inicio > 818 ? 'Agora outra' : 'dito24 dito25 dito26' })]), MEDIDO)
const semFala = (r) => { assert.equal(r.ok, true, r.erros.join(' | ')); return resumo(r).split('\n').map((l) => l.trim()).filter((l) => /sem fala/.test(l)) }

test('5.118 lista: corte que comeca ou acaba no silencio diz os segundos sem fala daquela ponta, e os outros nao dizem nada', () => {
  const pedido = medido(790, 820.2)
  assert.deepEqual([pedido.cortes[0].inicio, pedido.cortes[0].fim, pedido.cortes[0].duracao], [789.95, 820.2, 30.25])
  assert.match(pedido.cortes[0].termina, /dito79$/)
  assert.deepEqual(semFala(pedido), ['No fim: mais 2,3 segundos sem fala.'])
  assert.deepEqual(semFala(medido(790, 822)), ['No fim: mais 4,1 segundos sem fala.'])
  assert.deepEqual(semFala(medido(790, 819.4)), ['No fim: mais 1,5 segundo sem fala.'])
  assert.deepEqual(semFala(medido(790, 819.9)), ['No fim: mais 2 segundos sem fala.'])
  // canario: fim copiado da transcricao, a menos de 1 s dele e no meio da fala nao tem o que avisar
  for (const fim of [817.9, 818.8, 817.2, 812.3]) assert.deepEqual(semFala(medido(790, fim)), [], `fim em ${fim}`)
  // antes da primeira palavra, e nas duas pontas de uma vez
  assert.deepEqual(semFala(conferirCortes(dados([corte(770, 790, { gancho: 'dito0 dito1' })]), MEDIDO)), ['No começo: mais 8 segundos sem fala.'])
  assert.deepEqual(semFala(medido(819, 830)), ['No começo: mais 4 segundos sem fala.', 'No fim: mais 5,7 segundos sem fala.'])
})

test('5.118 conferir: trecho sem nenhuma palavra falada diz isso, e nao que o fim veio antes do inicio', () => {
  const r = medido(818.5, 822.5)
  assert.deepEqual(r.erros, ['corte 1: ninguem fala entre 818.5 e 822.5 s; confira os tempos na transcricao'])
})

// fala de live, meio segundo por palavra: a primeira frase tem quatro palavras de entrada antes do gancho
const LIVE = ['Então gente, olha só, tem um erro que trava quase todo mundo na primeira venda e eu vou mostrar como sair dele sem gastar nada.',
  'O preço certo sai da conta do frete, da taxa e da embalagem, e quase ninguém faz essa conta antes de anunciar.',
  'No fim do mês a pessoa vendeu muito e não sobrou nada, porque o produto que mais saía era o que dava prejuízo.',
].join(' ').split(' ').map((t, i) => ({ text: ` ${t}`, startMs: i * 500, endMs: i * 500 + 400 }))
const daLive = (gancho, inicio = 0) => conferirCortes(dados([corte(inicio, LIVE.length / 2, { gancho })]), LIVE)

test('5.118 lista: mostra as primeiras e as ultimas palavras faladas no trecho, e nao o gancho digitado', () => {
  const linhas = resumo(daLive('Tem um ERRO que trava quase todo mundo')).split('\n')
  assert.deepEqual(linhas, ['1 cortes conferidos. Vídeo: seu.', '1. 0:00 a 0:35 (35 s) Titulo',
    '   Começa: "Então gente, olha só, tem um erro que trava quase..."',
    '   Termina: "...o produto que mais saía era o que dava prejuízo."'])
  // trecho de poucas palavras sai inteiro, sem reticencias
  const lentas = 'uma fala bem devagar'.split(' ').map((t, i) => ({ text: ` ${t}`, startMs: i * 4000, endMs: i * 4000 + 3000 }))
  const curto = conferirCortes(dados([corte(0, 15, { gancho: 'uma fala' })]), lentas)
  assert.deepEqual([curto.cortes[0]?.comeca, curto.cortes[0]?.termina], ['uma fala bem devagar', 'uma fala bem devagar'], curto.erros.join(' | '))
})

test('5.118 conferir: gancho que fala de outro trecho recusa, com as palavras de verdade pra corrigir', () => {
  const outros = [
    'O preço certo sai da conta do frete, da taxa e da embalagem', // e falado depois, no meio do trecho
    'No fim do mês a pessoa vendeu muito e não sobrou nada', // e a frase do fim do trecho
    'Três passos pra dobrar o que a sua loja fatura', // ninguem falou
    'O segredo da primeira venda', // resumo: o assunto e o mesmo, e a frase nao foi dita ali
    'Quase que trava, só um erro, gente', // as palavras do comeco, em outra ordem
    '...', // sem palavra nenhuma
  ]
  for (const gancho of outros) {
    const r = daLive(gancho)
    assert.equal(r.ok, false, `passou: ${gancho}`)
    assert.deepEqual(r.erros, [`corte 1: o gancho digitado ("${gancho}") nao esta no comeco do trecho, que comeca com "Então gente, olha só, tem um erro que trava quase..." e termina com "...o produto que mais saía era o que dava prejuízo.". Trecho errado: acerte o inicio e o fim. Trecho certo: copie no gancho a primeira frase dele`])
  }
  // canario: o mesmo gancho passa no trecho dele (a segunda frase comeca na palavra 25)
  assert.equal(LIVE[25].text, ' O', 'canario: a segunda frase comeca na palavra 25')
  assert.equal(daLive(outros[0], 12.5).ok, true, daLive(outros[0], 12.5).erros.join(' | '))
})

test('5.118 conferir: acento, maiuscula, pontuacao e palavra que o transcritor ouviu diferente nao travam o gancho', () => {
  for (const gancho of [
    'Então, gente! Olha só: tem um erro que trava quase todo mundo na primeira venda.',
    'TEM UM ERRO QUE TRAVA QUASE TODO MUNDO', // depois das quatro palavras de entrada
    'Tem um erro que trava quase tudo mundo na primeira venda', // uma palavra diferente
    'Entao gente', 'Então, pessoal', // duas palavras, uma diferente
    'Tem 1 erro que trava 90% do mundo na primeira venda', // numero escrito de outro jeito
  ]) assert.equal(daLive(gancho).ok, true, `travou "${gancho}": ${daLive(gancho).erros.join(' | ')}`)
  // toda palavra com acento, e o gancho sem nenhum
  const acentos = 'Você não está só é fácil também'.split(' ').map((t, i) => ({ text: ` ${t}`, startMs: i * 4000, endMs: i * 4000 + 3000 }))
  const r = conferirCortes(dados([corte(0, 27, { gancho: 'Voce nao esta so: e facil tambem' })]), acentos)
  assert.equal(r.ok, true, r.erros.join(' | '))
})

test('5.118 SKILL: o exemplo do cortes.json passa no script, e os passos dizem o que a lista mostra e recusa', () => {
  const skill = readFileSync(fileURLToPath(new URL('../SKILL.md', import.meta.url)), 'utf8')
  const passo = (n) => { const i = skill.indexOf(`## Passo ${n}: `); assert.ok(i > 0, `canario: a SKILL tem o Passo ${n}`); return skill.slice(i, skill.indexOf('## ', i + 3)).replace(/\s+/g, ' ') }
  const exemplo = JSON.parse(/```json (.*?) ```/.exec(passo(3))[1])
  const [c] = exemplo.cortes
  // 128 palavras que vao do inicio ao fim do exemplo, e as primeiras sao o gancho dele
  const dita = c.gancho.split(' '), ms = (s) => Math.round(s * 1000)
  const fala = Array.from({ length: 128 }, (_, i) => ({ text: ` ${dita[i] ?? 'fala'}`, startMs: ms(c.inicio) + i * 500, endMs: ms(c.inicio) + i * 500 + 200 }))
  assert.equal(fala.at(-1).endMs, ms(c.fim), 'canario: a fala acaba no fim do exemplo')
  const r = conferirCortes(exemplo, fala)
  assert.equal(r.ok, true, r.erros.join(' | '))
  // o que o Passo 3 diz do tempo, conferido no script: a borda da frase a menos de 1 segundo, e o silencio como foi pedido
  assert.match(passo(3), /A menos de 1 segundo do começo ou do fim de uma frase, o corte usa essa borda; no meio dela, a palavra entra quando o tempo passa da metade\. Tempo no silêncio vale como está, até perto da frase vizinha/)
  const ps = lerPalavras(fala), sai = (fim) => encaixar(c.inicio, fim, ps).fim
  assert.deepEqual([sai(c.fim + 0.9), sai(c.fim + 1.1), sai(c.fim + 8)], [c.fim + 0.15, c.fim + 1.1, c.fim + 8].map((x) => Math.round(x * 100) / 100))
  assert.match(passo(4), /trecho sem fala, .*gancho que ninguém fala no começo do trecho/)
  assert.match(passo(5), /as primeiras e as últimas palavras faladas no trecho e, se ele começa ou acaba no silêncio, quantos segundos sem fala tem ali/)
  assert.doesNotMatch(passo(5), /título e gancho/)
  assert.match(passo(7), /\*\*Aviso de rosto\*\* \([^)]*rosto pequeno num lado da tela/)
})

test('conferir: 181 s recusa e 180 s passa (o teto de 3 min conta depois do encaixe)', () => {
  // inicio na palavra 10 (5,0 s, encaixa em 4,95); fim na palavra 370 (185,4 s, encaixa em 185,45): 180,5 s
  const longo = conferirCortes(dados([corte(5, 185.4)]), PALAVRAS)
  assert.equal(longo.ok, false)
  assert.ok(longo.erros.some((e) => /corte 1: tem 180\.5 s .*passa de 180 s/.test(e)), longo.erros.join(' | '))
  const exato = conferirCortes(dados([corte(5, 184.9)]), PALAVRAS)
  assert.equal(exato.cortes[0]?.duracao, 180)
  assert.equal(exato.ok, true, exato.erros.join(' | '))
})

test('conferir: abaixo de 10 s recusa', () => {
  const r = conferirCortes(dados([corte(5, 12)]), PALAVRAS)
  assert.equal(r.ok, false)
  assert.ok(r.erros.some((e) => /corte 1: tem .* abaixo de 10 s/.test(e)), r.erros.join(' | '))
})

test('conferir: cortes que se sobrepoem recusam, e cortes vizinhos passam', () => {
  const sobre = conferirCortes(dados([corte(5, 30), corte(20, 60)]), PALAVRAS)
  assert.equal(sobre.ok, false)
  assert.ok(sobre.erros.some((e) => /os cortes 1 e 2 se sobrepoem/.test(e)), sobre.erros.join(' | '))
  const vizinhos = conferirCortes(dados([corte(5, 29.9), corte(30, 60)]), PALAVRAS)
  assert.equal(vizinhos.ok, true, vizinhos.erros.join(' | '))
})

test('conferir: sem origem recusa, e nenhum corte sai', () => {
  const sem = dados([corte(5, 60)])
  delete sem.origem
  const r = conferirCortes(sem, PALAVRAS)
  assert.equal(r.ok, false)
  assert.ok(r.erros.some((e) => /falta o campo "origem"/.test(e)), r.erros.join(' | '))
  assert.equal(conferirCortes(dados([corte(5, 60)], { origem: 'outro' }), PALAVRAS).ok, false)
})

test('conferir: origem terceiro recusa e explica o porque', () => {
  const r = conferirCortes(dados([corte(5, 60)], { origem: 'terceiro' }), PALAVRAS)
  assert.equal(r.ok, false)
  assert.ok(r.erros.some((e) => /video e de terceiro: o corte nao sai/.test(e) && /autoriza/.test(e)), r.erros.join(' | '))
})

test('conferir: autorizado exige a autorizacao dizendo quem e onde', () => {
  const sem = conferirCortes(dados([corte(5, 60)], { origem: 'autorizado' }), PALAVRAS)
  assert.equal(sem.ok, false)
  assert.ok(sem.erros.some((e) => /pede o campo "autorizacao"/.test(e)), sem.erros.join(' | '))
  const com = conferirCortes(dados([corte(5, 60)], { origem: 'autorizado', autorizacao: 'o Joao, dono do canal, por WhatsApp' }), PALAVRAS)
  assert.equal(com.ok, true, com.erros.join(' | '))
  assert.match(resumo(com), /Vídeo: autorizado \(o Joao, dono do canal, por WhatsApp\)/)
})

test('conferir: motivo com uma palavra so e campo vazio recusam', () => {
  const r = conferirCortes(dados([corte(5, 60, { motivo: 'bom', titulo: '' })]), PALAVRAS)
  assert.equal(r.ok, false)
  assert.ok(r.erros.some((e) => /corte 1: o "motivo" precisa/.test(e)), r.erros.join(' | '))
  assert.ok(r.erros.some((e) => /corte 1: falta o campo "titulo"/.test(e)), r.erros.join(' | '))
  const fimAntes = conferirCortes(dados([corte(60, 5)]), PALAVRAS)
  assert.ok(fimAntes.erros.some((e) => /fim \(5\) vem antes do inicio/.test(e)), fimAntes.erros.join(' | '))
})

test('conferir: lista boa sai com o resumo em linhas curtas, na ordem do cortes.json', () => {
  const r = conferirCortes(dados([corte(100, 160, { titulo: 'Segundo melhor' }), corte(5, 60, { titulo: 'Primeiro' })]), PALAVRAS)
  assert.equal(r.ok, true, r.erros.join(' | '))
  const t = resumo(r)
  assert.match(t, /^2 cortes conferidos\. Vídeo: seu\./)
  assert.match(t, /^1\. 1:39 a 2:39 \(60 s\) Segundo melhor$/m)
  assert.match(t, /^2\. 0:04 a 0:59 \(55 s\) Primeiro$/m)
})

test('conferir: linha de comando le a pasta, sai 0 com a lista boa e 1 com a recusada', () => {
  const d = mkdtempSync(join(tmpdir(), 'conferir-cortes-'))
  try {
    writeFileSync(join(d, 'palavras.json'), JSON.stringify(PALAVRAS))
    writeFileSync(join(d, 'cortes.json'), JSON.stringify(dados([corte(5, 60)])))
    const bom = spawnSync(process.execPath, [SCRIPT, d], { encoding: 'utf8' })
    assert.equal(bom.status, 0, bom.stderr)
    assert.match(bom.stdout, /1 cortes conferidos/)
    writeFileSync(join(d, 'cortes.json'), JSON.stringify(dados([corte(5, 60)], { origem: 'terceiro' })))
    const ruim = spawnSync(process.execPath, [SCRIPT, d], { encoding: 'utf8' })
    assert.ok(ruim.stdout.length > 0, 'canario: a recusa saiu')
    assert.equal(ruim.status, 1)
    assert.match(ruim.stdout, /Lista recusada:\n- o video e de terceiro/)
    const semArg = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' })
    assert.equal(semArg.status, 1)
    assert.match(semArg.stderr, /uso: node conferir-cortes\.mjs/)
  } finally {
    rmSync(d, { recursive: true, force: true })
  }
})
