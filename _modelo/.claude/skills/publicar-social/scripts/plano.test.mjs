// Testes do plano de publicacao. Sem rede e sem disco: ls, mtime e leitura injetados.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { relative } from 'node:path'
import { brasiliaParaUTC, utcDeBrasilia, lerTextoDoPost, acharMidia, montarPlano, idsValidosAgora, linhasValidas, gravarPublicacao, tirarIds } from './plano.mjs'

const agora = new Date('2026-10-04T12:00:00Z')
const POST = ['# Post: teste', '', 'ia: sim', '', '## Legenda', 'Linha 1', 'Linha 2', '', '## YouTube título', 'Titulo do Short', '', '## YouTube Descrição', 'Desc do Short'].join('\r\n')
const CONFIG = { canal_instagram: 'canal-ig-1', canal_tiktok: 'canal-tt-1', canal_youtube: 'canal-yt-1', categoria_youtube: '22' }

test('brasiliaParaUTC soma 3 horas e confere o formato', () => {
  assert.equal(brasiliaParaUTC('2026-10-10 11:30', agora), '2026-10-10T14:30:00.000Z')
  assert.equal(brasiliaParaUTC('2026-10-10T23:30', agora), '2026-10-11T02:30:00.000Z')
})

test('brasiliaParaUTC recusa formato sem zero, data que nao existe e horario em menos de 5 minutos', () => {
  assert.throws(() => brasiliaParaUTC('2026-10-1 9:30', agora), /AAAA-MM-DD HH:MM/)
  assert.throws(() => brasiliaParaUTC('2026-02-31 10:00', agora), /nao existe/)
  assert.throws(() => brasiliaParaUTC('2026-10-10 25:00', agora), /nao existe/)
  assert.throws(() => brasiliaParaUTC('2026-10-04 09:03', agora), /5 minutos/)
})

test('lerTextoDoPost le as secoes sem ligar pra acento e caixa', () => {
  assert.deepEqual(lerTextoDoPost(POST), { legenda: 'Linha 1\nLinha 2', tituloYoutube: 'Titulo do Short', descricaoYoutube: 'Desc do Short', ia: true })
  assert.equal(lerTextoDoPost('## Legenda\nx').ia, false)
  assert.throws(() => lerTextoDoPost('# nada'), /Legenda/)
})

test('lerTextoDoPost recusa post.md com o texto do molde ainda no lugar', () => {
  const molde = ['# Post: <titulo curto>', '', 'ia: nao', '', '## Legenda', '<texto do Instagram e do TikTok>', '', '## YouTube titulo', '<titulo do Short>'].join('\n')
  assert.throws(() => lerTextoDoPost(molde), /molde/)
  assert.throws(() => lerTextoDoPost('## Legenda\nCompre ja\n\n## YouTube titulo\n<titulo do Short>'), /youtube titulo/i)
  assert.equal(lerTextoDoPost('## Legenda\nPreco < R$ 50 no link').legenda, 'Preco < R$ 50 no link')
})

test('item 47: lerTextoDoPost recusa marcador no meio da frase da legenda e do YouTube', () => {
  assert.throws(() => lerTextoDoPost('## Legenda\nLeve o <produto> hoje.'), /molde/)
  assert.throws(() => lerTextoDoPost('## Legenda\nok\n\n## YouTube titulo\nTitulo <x> aqui'), /molde/)
  assert.equal(lerTextoDoPost('## Legenda\nTe amo <3 e preco < 50').legenda, 'Te amo <3 e preco < 50')
})

// achado da revisao do grupo G: comparacao com espaco nos dois lados nao e marcador do molde
test('item 47: lerTextoDoPost deixa passar comparacao com < e > na mesma linha', () => {
  assert.throws(() => lerTextoDoPost('## Legenda\nLeve o <nome do produto> hoje.'), /molde/, 'canario: marcador com espaco dentro barra')
  for (const t of ['Preco < 50 e estoque > 10', 'Te amo <3 e mais de 10 > nada'])
    assert.equal(lerTextoDoPost('## Legenda\n' + t).legenda, t)
})

test('acharMidia pega o mp4 mais novo sem -preview', () => {
  const ls = () => ['a.mp4', 'b.mp4', 'b-preview.mp4']
  const mtime = f => ({ 'a.mp4': 2, 'b.mp4': 1, 'b-preview.mp4': 9 })[f.split(/[\\/]/).pop()]
  assert.equal(acharMidia('fin', { ls, mtime }).video.split(/[\\/]/).pop(), 'a.mp4')
})

test('acharMidia de carrossel ordena os slides e pega final-916 quando existe', () => {
  const ls = d => d.endsWith('916') ? ['slide-02.png', 'slide-01.png'] : ['slide-02.png', 'slide-01.png', 'legenda.txt']
  const m = acharMidia('fin', { ls, mtime: () => 1 })
  assert.equal(m.tipo, 'carrossel')
  assert.deepEqual(m.slides.map(s => s.split(/[\\/]/).pop()), ['slide-01.png', 'slide-02.png'])
  assert.equal(m.slides916.length, 2)
})

test('acharMidia recusa pasta com mp4 e slides juntos, e pasta vazia', () => {
  assert.throws(() => acharMidia('fin', { ls: () => ['v.mp4', 'slide-01.png'], mtime: () => 1 }), /deixar so um/)
  assert.throws(() => acharMidia('fin', { ls: () => ['nota.txt'], mtime: () => 1 }), /nenhum mp4 nem slide/)
})

const base = { dir: 'producao/p', quando: '2026-10-10 11:30', config: CONFIG, agora, mtime: () => 1, lerTexto: () => POST }

test('montarPlano de video: tres redes, YouTube com titulo e categoria, rotulo de IA, capa em ms', () => {
  const p = montarPlano({ ...base, capa: '2,5', ls: () => ['v.mp4'] })
  assert.equal(p.tipo, 'video')
  assert.deepEqual(p.posts.map(x => x.rede), ['instagram', 'tiktok', 'youtube'])
  assert.deepEqual(p.posts[0].metadata, { instagram: { type: 'reel', shouldShareToFeed: true, isAiGenerated: true } })
  assert.deepEqual(p.posts[2].metadata.youtube, { title: 'Titulo do Short', categoryId: '22', privacy: 'public', notifySubscribers: true, madeForKids: false, embeddable: true, isAiGenerated: true })
  assert.equal(p.posts[2].text, 'Desc do Short')
  assert.equal(p.capaMs, 2500)
})

test('montarPlano de video sem capa avisa que a capa vira o primeiro quadro', () => {
  assert.ok(montarPlano({ ...base, ls: () => ['v.mp4'] }).avisos.some(a => /primeiro quadro/.test(a)))
})

test('montarPlano so usa as redes com canal configurado, e --redes com canal faltando aponta o guia', () => {
  const p = montarPlano({ ...base, config: { canal_instagram: 'canal-ig-1' }, ls: () => ['v.mp4'] })
  assert.deepEqual(p.posts.map(x => x.rede), ['instagram'])
  assert.throws(() => montarPlano({ ...base, config: { canal_instagram: 'c' }, redes: ['tiktok'], ls: () => ['v.mp4'] }), /canal_tiktok/)
  assert.throws(() => montarPlano({ ...base, redes: ['facebook'], ls: () => ['v.mp4'] }), /facebook/)
  assert.throws(() => montarPlano({ ...base, config: {}, ls: () => ['v.mp4'] }), /nenhuma rede/)
})

test('montarPlano de carrossel: Instagram post, TikTok sem rotulo e com aviso na legenda, YouTube fora', () => {
  const ls = d => d.endsWith('916') ? [] : ['slide-01.png', 'slide-02.png', 'slide-03.png', 'slide-04.png']
  const p = montarPlano({ ...base, ls })
  assert.equal(p.tipo, 'carrossel')
  assert.deepEqual(p.posts.map(x => x.rede), ['instagram', 'tiktok'])
  assert.deepEqual(p.posts[0].metadata, { instagram: { type: 'post', shouldShareToFeed: true, isAiGenerated: true } })
  assert.deepEqual(p.posts[1].metadata, { tiktok: { title: 'Linha 1' } })
  assert.match(p.posts[1].text, /gerad[ao]s? com IA/)
  assert.ok(p.avisos.some(a => /YouTube/.test(a)))
})

// 5.103 (D3): o teto passou de 10 unico pra tabela por rede (Instagram 20, TikTok 10); o teste segue os numeros novos
const nSlides = (n, ext = 'png') => Array.from({ length: n }, (_, i) => `slide-${String(i + 1).padStart(2, '0')}.${ext}`)

test('carrossel com menos de 4 slides tira o TikTok, e com mais de 20 recusa', () => {
  const tres = montarPlano({ ...base, ls: d => d.endsWith('916') ? [] : ['slide-01.png', 'slide-02.png', 'slide-03.png'] })
  assert.deepEqual(tres.posts.map(x => x.rede), ['instagram'])
  const vinte = montarPlano({ ...base, ls: d => d.endsWith('916') ? [] : nSlides(20) })
  assert.deepEqual(vinte.posts.map(x => x.rede), ['instagram'], 'canario: 20 slides ainda vao pro Instagram')
  assert.throws(() => montarPlano({ ...base, ls: d => d.endsWith('916') ? [] : nSlides(21) }), /no maximo 20/)
})

test('5.103 D3: tabela de teto por rede, Instagram 20, TikTok 10 com minimo 4', async () => {
  const { TETO_CARROSSEL, TETO_MAIOR, MIN_SLIDES_TIKTOK } = await import('../../midia-social/scripts/lib/redes.mjs')
  assert.deepEqual(TETO_CARROSSEL, { instagram: 20, tiktok: 10 })
  assert.equal(TETO_MAIOR, 20)
  assert.equal(MIN_SLIDES_TIKTOK, 4)
  const dez = montarPlano({ ...base, ls: d => d.endsWith('916') ? [] : nSlides(10) })
  assert.deepEqual(dez.posts.map(x => x.rede), ['instagram', 'tiktok'], '10 slides ainda vao pro TikTok')
})

test('5.103 D3: carrossel com 11 slides sai do TikTok com o aviso de uma linha, sem cortar slide', () => {
  const p = montarPlano({ ...base, ls: d => d.endsWith('916') ? [] : nSlides(11) })
  assert.deepEqual(p.posts.map(x => x.rede), ['instagram'])
  assert.equal(p.slides.length, 11, 'nenhum slide cortado')
  const aviso = p.avisos.filter(a => /^TikTok fora: /.test(a))
  assert.equal(aviso.length, 1, p.avisos.join(' | '))
  assert.match(aviso[0], /11 slides e o TikTok aceita ate 10/)
  assert.ok(!aviso[0].includes('\n'))
  assert.throws(() => montarPlano({ ...base, redes: ['tiktok'], ls: d => d.endsWith('916') ? [] : nSlides(11) }), /nenhuma rede sobrou.*TikTok aceita ate 10/)
})

// medidas de mentira: o primeiro slide 1080x1350 e o video do nome pedido
const medidas = tabela => f => tabela[f.split(/[\\/]/).pop()] || { largura: 1080, altura: 1350, duracao: 0 }
const MISTO = ['slide-03.png', 'slide-01.png', 'slide-02.mp4', 'nota.txt']

test('5.103 D4: acharMidia com png e mp4 misturados devolve os slides em ordem, com o tipo de cada um', () => {
  const m = acharMidia('fin', { ls: d => d.endsWith('916') ? [] : MISTO, mtime: () => 1 })
  assert.equal(m.tipo, 'carrossel')
  assert.deepEqual(m.itens.map(i => [i.arquivo.split(/[\\/]/).pop(), i.tipo]), [['slide-01.png', 'imagem'], ['slide-02.mp4', 'video'], ['slide-03.png', 'imagem']])
  assert.deepEqual(m.slides.map(s => s.split(/[\\/]/).pop()), ['slide-01.png', 'slide-02.mp4', 'slide-03.png'])
  assert.throws(() => acharMidia('fin', { ls: () => ['slide-01.png', 'slide-02.png', 'slide-02.mp4'], mtime: () => 1 }), /dois slides com o numero 02/)
  assert.throws(() => acharMidia('fin', { ls: () => ['slide-01.png', 'slide-02.mov'], mtime: () => 1 }), /so em mp4/)
})

test('5.103 D4: carrossel com video sai do TikTok com o aviso e passa na conferencia de proporcao e duracao', () => {
  const p = montarPlano({ ...base, ls: d => d.endsWith('916') ? [] : [...MISTO, 'slide-04.png'], medir: medidas({ 'slide-02.mp4': { largura: 1080, altura: 1350, duracao: 60 } }) })
  assert.deepEqual(p.posts.map(x => x.rede), ['instagram'])
  assert.equal(p.avisos.filter(a => a === 'TikTok fora: carrossel com video so vai pro Instagram').length, 1, p.avisos.join(' | '))
  assert.deepEqual(p.itens.map(i => i.tipo), ['imagem', 'video', 'imagem', 'imagem'])
})

test('5.103 D4: video com proporcao diferente da do primeiro slide recusa', () => {
  const ls = d => d.endsWith('916') ? [] : MISTO
  assert.doesNotThrow(() => montarPlano({ ...base, ls, medir: medidas({ 'slide-02.mp4': { largura: 720, altura: 900, duracao: 10 } }) }), 'canario: 720x900 e a mesma 4:5')
  assert.throws(() => montarPlano({ ...base, ls, medir: medidas({ 'slide-02.mp4': { largura: 1080, altura: 1920, duracao: 10 } }) }), /proporcao do primeiro/)
})

// Codex comum do bloco A: com o video como primeiro slide, ele era comparado com ele mesmo
test('5.103 D4: video com proporcao diferente da do primeiro slide recusa, tambem com o video primeiro', () => {
  const ls = d => d.endsWith('916') ? [] : ['slide-01.mp4', 'slide-02.png', 'slide-03.png']
  assert.doesNotThrow(() => montarPlano({ ...base, ls, medir: medidas({ 'slide-01.mp4': { largura: 1080, altura: 1350, duracao: 10 } }) }), 'canario: video 4:5 primeiro com PNGs 4:5 passa')
  assert.throws(() => montarPlano({ ...base, ls, medir: medidas({ 'slide-01.mp4': { largura: 1080, altura: 1920, duracao: 30 } }) }), /slide-02\.png esta em 1080x1350 e o primeiro slide em 1080x1920/)
})

test('5.103 D4: video de 61 s recusa', () => {
  const ls = d => d.endsWith('916') ? [] : MISTO
  assert.throws(() => montarPlano({ ...base, ls, medir: medidas({ 'slide-02.mp4': { largura: 1080, altura: 1350, duracao: 61 } }) }), /61 s: video no carrossel vai ate 60 s\. Pedir pra pessoa uma versao mais curta, na medida dos slides$/)
  assert.throws(() => montarPlano({ ...base, ls, medir: medidas({ 'slide-02.mp4': { largura: 1080, altura: 1350, duracao: 0 } }) }), /duracao/)
})

test('5.103 D4: carrossel so de imagem nao mede nada (nao precisa do ffprobe)', () => {
  let chamou = 0
  montarPlano({ ...base, ls: d => d.endsWith('916') ? [] : nSlides(4), medir: () => { chamou++; return {} } })
  assert.equal(chamou, 0)
})

test('5.103 D4: medirMidia le largura, altura e duracao do ffprobe, vira a medida com rotacao e avisa sem ffprobe', async () => {
  const { medirMidia } = await import('./plano.mjs')
  const saida = (rot) => ({ status: 0, stdout: JSON.stringify({ streams: [{ codec_type: 'video', width: 1920, height: 1080, ...(rot ? { side_data_list: [{ rotation: rot }] } : {}) }, { codec_type: 'audio' }], format: { duration: '12.5' } }) })
  const pedidos = []
  assert.deepEqual(medirMidia('f/slide-02.mp4', (c, a, o) => { pedidos.push([c, o.timeout]); return saida(0) }), { largura: 1920, altura: 1080, duracao: 12.5 })
  assert.deepEqual(pedidos, [['ffprobe', 60000]])
  assert.deepEqual(medirMidia('f/slide-02.mp4', () => saida(-90)), { largura: 1080, altura: 1920, duracao: 12.5 })
  assert.throws(() => medirMidia('f/slide-02.mp4', () => ({ error: new Error('spawnSync ffprobe ENOENT') })), /ffprobe, que vem com o ffmpeg/)
})

test('carrossel com final-916 de tamanho diferente recusa', () => {
  const ls = d => d.endsWith('916') ? ['slide-01.png'] : ['slide-01.png', 'slide-02.png', 'slide-03.png', 'slide-04.png']
  assert.throws(() => montarPlano({ ...base, ls }), /remontar/)
})

// Final do Codex na 5.103: carrossel ampliado de 10 pra 11 com a versao em pe antiga (10) em final-916/. O TikTok sai
// pelo teto, e o final-916/ dele nao pode travar o Instagram num "remontar" que o slides.mjs --916 recusa acima de 10
test('5.103 D3: final-916 antigo de carrossel ampliado acima de 10 nao trava o Instagram e nao sobe', () => {
  const p = montarPlano({ ...base, ls: d => d.endsWith('916') ? nSlides(10) : nSlides(11) })
  assert.deepEqual(p.posts.map(x => x.rede), ['instagram'])
  assert.equal(p.slides.length, 11, 'canario: os 11 slides seguem no plano')
  assert.deepEqual(p.slides916, [])
  assert.equal(p.arquivos.length, 11, 'so os slides do Instagram sobem')
  assert.ok(p.avisos.some(a => /^TikTok fora: .*11 slides/.test(a)), p.avisos.join(' | '))
})

// 5.118: o slides.mjs nao grava a imagem do slide com texto cortado, e o HTML dele segue em html/. As pastas entram pelo
// caminho a partir do post, pra prender tambem onde o plano procura
const pastas = p => d => p[relative(base.dir, d)] || []
const htmls = n => nSlides(n, 'html')
const semOs = (n, ...fora) => nSlides(n).filter(f => !fora.includes(f.slice(6, 8)))

test('5.118: slide com HTML e sem imagem para o plano e diz qual: capa, meio, fim ou mais de um', () => {
  // html/ de tras pra frente: nem todo disco devolve os nomes em ordem, e o recado sai em ordem
  const plano = final => montarPlano({ ...base, ls: pastas({ html: htmls(6).reverse(), final }) })
  assert.equal(plano(nSlides(6)).slides.length, 6, 'canario: o carrossel inteiro segue')
  for (const [faltam, diz] of [[['01'], 'slide-01'], [['03'], 'slide-03'], [['06'], 'slide-06'], [['02', '05'], 'slide-02, slide-05']]) {
    assert.throws(() => plano(semOs(6, ...faltam)), e => {
      assert.ok(e.message.startsWith(`falta imagem em final/: ${diz}. `), e.message)
      assert.match(e.message, /Arrumar pela \/carrossel antes de agendar/)
      // a pessoa pode ter tirado o slide do post, e o recado diz a saida
      assert.match(e.message, /apagar o HTML/)
      return true
    })
  }
})

test('5.118: slide em video, html que o slides.mjs nao desenha e carrossel sem a pasta html/ nao contam como falta', () => {
  const quantos = p => montarPlano({ ...base, ls: pastas(p), medir: medidas({ 'slide-02.mp4': { largura: 1080, altura: 1350, duracao: 20 } }) }).slides.length
  const video = ['slide-01.png', 'slide-02.mp4', 'slide-03.png']
  assert.equal(quantos({ html: ['slide-01.html', 'slide-03.html'], final: video }), 3)
  assert.equal(quantos({ html: htmls(3), final: video }), 3, 'o HTML da imagem que o video substituiu')
  assert.equal(quantos({ html: [...htmls(3), 'rascunho.html', 'slide-4.html', 'slide-004.html', 'slide-04-antigo.html', 'slide-04.html.bak'], final: nSlides(3) }), 3)
  assert.equal(quantos({ final: nSlides(3) }), 3)
})

test('5.118: na versao em pe, slide sem imagem tambem para, e so com o TikTok no plano', () => {
  const plano = (final916, redes) => montarPlano({ ...base, redes, ls: pastas({ html: htmls(5), final: nSlides(5), 'html-916': htmls(5), 'final-916': final916 }) })
  assert.equal(plano(nSlides(5)).slides916.length, 5, 'canario: a versao em pe inteira segue')
  assert.throws(() => plano(semOs(5, '04')), /falta imagem em final-916\/: slide-04\. /)
  // todos reprovados: sem parar aqui, o TikTok levaria a versao 4:5 calado
  assert.throws(() => plano([]), /falta imagem em final-916\/: slide-01, slide-02, slide-03, slide-04, slide-05\. /)
  assert.equal(plano(semOs(5, '04'), ['instagram']).slides.length, 5, 'so Instagram: a versao em pe nem entra')
})

test('idsValidosAgora le so a secao VALIDO AGORA', () => {
  const t = '# Publicacao\n\n## VALIDO AGORA\n\n| Rede | Post ID |\n|---|---|\n| instagram | p1 |\n| tiktok | p2 |\n\n## Historico\n\n| instagram | velho |\n'
  assert.deepEqual(idsValidosAgora(t), ['p1', 'p2'])
  assert.deepEqual(idsValidosAgora(''), [])
})

test('utcDeBrasilia converte sem exigir horario no futuro', () => {
  assert.equal(utcDeBrasilia('2026-01-01 10:00'), '2026-01-01T13:00:00.000Z')
})

test('gravarPublicacao reescreve o VALIDO AGORA a partir das linhas e acumula o historico', () => {
  const linha = (rede, id, status = 'scheduled') => ({ rede, id, quando: '2026-10-10 11:30', status })
  const t1 = gravarPublicacao('', { linhas: [linha('instagram', 'p1')], evento: 'agendado instagram p1', agora })
  assert.deepEqual(linhasValidas(t1), [linha('instagram', 'p1')])
  assert.match(t1, /--apagar p1/)
  const t2 = gravarPublicacao(t1, { linhas: [linha('instagram', 'p1'), linha('tiktok', '?', 'incerto')], evento: 'tiktok incerto', agora })
  assert.deepEqual(idsValidosAgora(t2), ['p1'])
  assert.equal(linhasValidas(t2)[1].status, 'incerto')
  const t3 = gravarPublicacao(t2, { linhas: [], evento: 'apagado instagram p1', agora })
  assert.deepEqual(linhasValidas(t3), [])
  assert.match(t3, /nada agendado/)
  for (const ev of ['agendado instagram p1', 'tiktok incerto', 'apagado instagram p1']) assert.ok(t3.includes(ev), ev)
})

test('gravarPublicacao carimba o historico na hora de Brasilia com o rotulo, igual a tabela, mesmo com o computador em Manaus', async () => {
  const { spawnSync } = await import('node:child_process')
  const url = new URL('./plano.mjs', import.meta.url).href
  const codigo = `const { gravarPublicacao } = await import(${JSON.stringify(url)}); console.log('hora ' + new Date('2026-10-20T01:30:00Z').getHours()); console.log(gravarPublicacao('', { linhas: [], evento: 'ev', agora: new Date('2026-10-20T01:30:00Z') }))`
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', codigo], { encoding: 'utf8', env: { ...process.env, TZ: 'America/Manaus' } })
  assert.equal(r.status, 0, r.stderr)
  assert.ok(r.stdout.includes('## Historico'), 'canario: a sonda devolveu o registro')
  assert.match(r.stdout, /^hora 21$/m, 'canario: o fuso de Manaus pegou na sonda')
  assert.match(r.stdout, /^- 2026-10-19 22:30 \(Brasilia\): ev$/m)
  assert.ok(!r.stdout.includes('UTC'))
})

test('tirarIds tira do VALIDO AGORA so os ids pedidos e diz quais achou', () => {
  const t = gravarPublicacao('', { linhas: [{ rede: 'instagram', id: 'p1', quando: 'q', status: 'scheduled' }, { rede: 'tiktok', id: 'p2', quando: 'q', status: 'scheduled' }], evento: 'x', agora })
  const r = tirarIds(t, ['p2', 'p9'], agora)
  assert.deepEqual(r.tirados, ['p2'])
  assert.deepEqual(idsValidosAgora(r.texto), ['p1'])
  assert.equal(tirarIds('', ['p1'], agora).tirados.length, 0)
})
