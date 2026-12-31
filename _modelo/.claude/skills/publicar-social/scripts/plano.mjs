// Plano de publicacao: da pasta producao/<post>/ sai o que vai pra cada rede, sem tocar em rede nenhuma.
// Separado da casca pra a simulacao (o que o aluno ve antes do "pode ir") ser exatamente o que roda depois.
// Regras do Buffer medidas em uso real: carrossel vai como type "post"; TikTok foto nao aceita rotulo de IA
// e precisa de 4 imagens; YouTube nao recebe imagem e exige categoria. O teto de slides e por rede, na
// tabela do midia-social/scripts/lib/redes.mjs (5.103, D3): Instagram 20, TikTok 10. Slide em video
// (slide-NN.mp4) so vai pro Instagram, e o tipo de cada slide anda junto ate o agendador (D4).
import { readdirSync, statSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { exigir } from '../../midia-social/scripts/lib/config.mjs'
import { TETO_CARROSSEL, TETO_MAIOR, MIN_SLIDES_TIKTOK, VIDEO_SLIDE_MAX_S } from '../../midia-social/scripts/lib/redes.mjs'

export const REDES = ['instagram', 'tiktok', 'youtube']

// Brasilia e UTC-3 o ano todo (sem horario de verao desde 2019).
export function utcDeBrasilia(quando) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(String(quando || '').trim())
  if (!m) throw new Error('--quando no formato "AAAA-MM-DD HH:MM" (horario de Brasilia), ex.: "2026-10-10 11:30"')
  const [a, me, d, h, mi] = m.slice(1).map(Number)
  const local = new Date(Date.UTC(a, me - 1, d, h, mi))
  if (local.getUTCFullYear() !== a || local.getUTCMonth() !== me - 1 || local.getUTCDate() !== d || h > 23 || mi > 59) throw new Error(`a data ${quando} nao existe`)
  return new Date(local.getTime() + 3 * 3600e3).toISOString()
}

// Volta do instante pro relogio de Brasilia, "AAAA-MM-DD HH:MM". O Historico usa este relogio e
// nao o do computador: em Manaus ou Rio Branco a hora do computador nao bate com a tabela.
export function horaDeBrasilia(d = new Date()) {
  const b = new Date(d.getTime() - 3 * 3600e3)
  const p = n => String(n).padStart(2, '0')
  return `${b.getUTCFullYear()}-${p(b.getUTCMonth() + 1)}-${p(b.getUTCDate())} ${p(b.getUTCHours())}:${p(b.getUTCMinutes())}`
}

export function brasiliaParaUTC(quando, agora = new Date()) {
  const utc = utcDeBrasilia(quando)
  if (new Date(utc).getTime() < agora.getTime() + 5 * 60e3) throw new Error('--quando precisa ser pelo menos 5 minutos no futuro')
  return utc
}

const semAcento = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

export function lerTextoDoPost(texto) {
  const linhas = String(texto).replace(/^﻿/, '').split(/\r?\n/)
  const secoes = {}
  let atual = null
  for (const l of linhas) {
    const h = /^##\s+(.+)$/.exec(l)
    if (h) { atual = semAcento(h[1]); secoes[atual] = []; continue }
    if (atual) secoes[atual].push(l)
  }
  // texto do molde (qualquer trecho entre < e >) nunca vai pro ar; marcador encosta nos sinais,
  // comparacao ("preco < 50 e estoque > 10") tem espaco e passa (achado da revisao do grupo G)
  const pega = nome => {
    const t = (secoes[nome] || []).join('\n').trim()
    if (t.split('\n').some(l => /<[^<>\s](?:[^<>]*[^<>\s])?>/.test(l))) throw new Error(`post.md ainda tem texto do molde (entre < e >) em "## ${nome}": escrever o texto de verdade antes de publicar`)
    return t
  }
  const legenda = pega('legenda')
  if (!legenda) throw new Error('post.md sem a secao "## Legenda" (quem escreve e a /pauta; molde em producao/_molde/post.md)')
  const ia = linhas.some(l => /^ia:\s*sim\s*$/i.test(l.trim()))
  return { legenda, tituloYoutube: pega('youtube titulo'), descricaoYoutube: pega('youtube descricao'), ia }
}

const ordenar = lista => lista.filter(f => /^slide-\d+\.(png|jpe?g)$/i.test(f)).sort()
// slide do carrossel: imagem ou video em mp4 (5.103, D4); o tipo sai do nome do arquivo daqui, nunca da URL do deposito
const SLIDE = /^slide-(\d+)\.(png|jpe?g|mp4)$/i
const SLIDE_VIDEO_OUTRO = /^slide-\d+\.(mov|m4v|webm|avi|mkv)$/i
const tipoDoSlide = f => /\.mp4$/i.test(f) ? 'video' : 'imagem'
// Slide que o slides.mjs reprovou por texto cortado fica com o HTML e sem imagem, e o carrossel sairia sem ele, calado
// (5.118). O nome aqui e o que o slides.mjs desenha: outro html da pasta nao vira slide
const semImagem = (htmls, slides) => {
  const tem = slides.map(f => Number(SLIDE.exec(f)[1]))
  return htmls.map(f => /^slide-(\d{2})\.html$/.exec(f)?.[1]).filter(n => n && !tem.includes(Number(n))).sort()
}
const pararSeFalta = (pasta, faltam) => { if (faltam.length) throw new Error(`falta imagem em ${pasta}/: ${faltam.map(n => `slide-${n}`).join(', ')}. O HTML existe e a imagem nao saiu. Arrumar pela /carrossel antes de agendar, ou apagar o HTML se o slide saiu do post de proposito`) }

export function acharMidia(dirFinal, { ls = d => { try { return readdirSync(d) } catch { return [] } }, mtime = f => statSync(f).mtimeMs } = {}) {
  const nomes = ls(dirFinal)
  const mp4 = nomes.filter(f => /\.mp4$/i.test(f) && !f.includes('-preview') && !SLIDE.test(f)).map(f => join(dirFinal, f)).sort((a, b) => mtime(b) - mtime(a))
  const outro = nomes.find(f => SLIDE_VIDEO_OUTRO.test(f))
  if (outro) throw new Error(`${outro}: video no carrossel vai so em mp4. Converter pra mp4 (ou deixar como imagem) antes de agendar`)
  const nomesSlides = nomes.filter(f => SLIDE.test(f)).sort()
  const slides = nomesSlides.map(f => join(dirFinal, f))
  if (mp4.length && slides.length) throw new Error(`${dirFinal} tem mp4 e slide ao mesmo tempo: deixar so um tipo de post na pasta final/`)
  if (mp4.length) return { tipo: 'video', video: mp4[0] }
  if (!slides.length) throw new Error(`nenhum mp4 nem slide-NN.png em ${dirFinal}: o arquivo final ainda nao chegou`)
  // o png e o mp4 com o mesmo numero deixariam a ordem no chute
  const numeros = nomesSlides.map(f => Number(SLIDE.exec(f)[1]))
  const repetido = numeros.find((n, i) => numeros.indexOf(n) !== i)
  if (repetido !== undefined) throw new Error(`${dirFinal} tem dois slides com o numero ${String(repetido).padStart(2, '0')}: deixar so um`)
  pararSeFalta('final', semImagem(ls(join(dirFinal, '..', 'html')), nomesSlides))
  const itens = nomesSlides.map(f => ({ arquivo: join(dirFinal, f), tipo: tipoDoSlide(f) }))
  const dir916 = dirFinal + '-916', nomes916 = ordenar(ls(dir916))
  return { tipo: 'carrossel', slides, itens, slides916: nomes916.map(f => join(dir916, f)), faltam916: semImagem(ls(join(dirFinal, '..', 'html-916')), nomes916) }
}

// Largura, altura (como a tela mostra) e duracao pelo ffprobe, que vem com o ffmpeg. O mesmo jeito da
// sondar() da /cortar-video, copiado porque pacote nao importa de outro pacote.
export function medirMidia(arquivo, executar = spawnSync) {
  const nome = arquivo.split(/[\\/]/).pop()
  const r = executar('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:stream_side_data=rotation:format=duration', '-of', 'json', arquivo], { encoding: 'utf8', timeout: 60_000 })
  if (r.error) throw new Error(`nao consegui medir ${nome}: o ffprobe, que vem com o ffmpeg, nao rodou (${r.error.message})`)
  let j = {}
  try { j = JSON.parse(r.stdout || '{}') } catch { /* sem leitura: cai no erro abaixo */ }
  const v = (j.streams || []).find(s => s.codec_type === 'video')
  if (!v) throw new Error(`nao achei imagem em ${nome}`)
  let largura = Number(v.width), altura = Number(v.height)
  const rot = (v.side_data_list || []).find(d => 'rotation' in d)?.rotation ?? 0
  if (Math.abs(Number(rot)) % 180 === 90) [largura, altura] = [altura, largura]
  return { largura, altura, duracao: Number(j.format?.duration) || 0 }
}

// Slide em video antes de agendar: ate VIDEO_SLIDE_MAX_S segundos e na proporcao do primeiro slide,
// porque o Instagram corta todos pela proporcao do primeiro.
// Com video no carrossel, mede todos os slides: com o video primeiro, a imagem de depois tambem tem de bater
// (Codex comum do bloco A: 9:16 primeiro e PNG 4:5 depois passava, comparando o video com ele mesmo).
export function conferirVideos(itens, medir = medirMidia) {
  const medidas = itens.map(i => medir(i.arquivo))
  const primeiro = medidas[0]
  const prop = m => m.largura / m.altura
  itens.forEach((v, k) => {
    const m = medidas[k]
    const nome = v.arquivo.split(/[\\/]/).pop()
    if (v.tipo === 'video') {
      if (!(m.duracao > 0)) throw new Error(`nao deu pra ler a duracao de ${nome}: conferir se o video abre`)
      if (m.duracao > VIDEO_SLIDE_MAX_S) throw new Error(`${nome} tem ${Math.round(m.duracao)} s: video no carrossel vai ate ${VIDEO_SLIDE_MAX_S} s. Pedir pra pessoa uma versao mais curta, na medida dos slides`)
    }
    if (k === 0) return
    if (Math.abs(prop(m) - prop(primeiro)) > 0.01 * prop(primeiro)) throw new Error(`${nome} esta em ${m.largura}x${m.altura} e o primeiro slide em ${primeiro.largura}x${primeiro.altura}: o Instagram corta todos pela proporcao do primeiro. Deixar todos os slides, video e imagem, na mesma proporcao (4:5, 1080x1350, como os slides)`)
  })
}

export function montarPlano({ dir, quando, capa, redes, config, agora = new Date(), ls, mtime, medir = medirMidia, lerTexto = f => readFileSync(f, 'utf8') }) {
  const avisos = []
  const midia = acharMidia(join(dir, 'final'), { ls, mtime })
  const texto = lerTextoDoPost(lerTexto(join(dir, 'post.md')))
  const dueAt = brasiliaParaUTC(quando, agora)
  for (const r of redes || []) if (!REDES.includes(r)) throw new Error(`--redes: "${r}" nao existe (${REDES.join(', ')})`)
  let escolhidas = redes ? [...redes] : REDES.filter(r => config[`canal_${r}`])
  if (redes) exigir({ config, env: {} }, escolhidas.map(r => `canal_${r}`))
  if (!escolhidas.length) throw new Error('nenhuma rede configurada: rodar /midia-social pra ligar os canais do Buffer')
  const posts = []
  let capaMs
  if (midia.tipo === 'video') {
    if (capa != null) {
      capaMs = Math.round(Number(String(capa).replace(',', '.')) * 1000)
      if (!(capaMs >= 0)) throw new Error('--capa em segundos, ex.: --capa 2.5')
    } else avisos.push('sem --capa: a capa do Reel e do TikTok vira o primeiro quadro do video')
    const meta = {
      instagram: { instagram: { type: 'reel', shouldShareToFeed: true, isAiGenerated: texto.ia } },
      tiktok: { tiktok: { isAiGenerated: texto.ia } },
    }
    for (const rede of escolhidas) {
      if (rede === 'youtube') {
        if (!texto.tituloYoutube || !texto.descricaoYoutube) throw new Error('post.md sem "## YouTube titulo" ou "## YouTube descricao": preencher ou publicar com --redes instagram,tiktok')
        posts.push({ rede, channelId: config.canal_youtube, text: texto.descricaoYoutube, midia: 'video',
          metadata: { youtube: { title: texto.tituloYoutube, categoryId: config.categoria_youtube || '22', privacy: 'public', notifySubscribers: true, madeForKids: false, embeddable: true, isAiGenerated: texto.ia } } })
      } else posts.push({ rede, channelId: config[`canal_${rede}`], text: texto.legenda, midia: 'video', metadata: meta[rede] })
    }
    return { tipo: 'video', arquivos: [midia.video], dueAt, posts, avisos, capaMs }
  }
  const { slides, itens } = midia
  let { slides916 } = midia
  if (slides.length > TETO_MAIOR) throw new Error(`${slides.length} slides: o Buffer aceita no maximo ${TETO_MAIOR} por post (o teto do Instagram). Nada cortado: tirar slides da pasta final/`)
  const comVideo = itens.some(i => i.tipo === 'video')
  if (comVideo) conferirVideos(itens, medir)
  if (escolhidas.includes('youtube')) { escolhidas = escolhidas.filter(r => r !== 'youtube'); avisos.push('YouTube fora: o Buffer so publica video la') }
  if (escolhidas.includes('tiktok')) {
    const motivo = comVideo ? 'carrossel com video so vai pro Instagram'
      : slides.length > TETO_CARROSSEL.tiktok ? `o carrossel tem ${slides.length} slides e o TikTok aceita ate ${TETO_CARROSSEL.tiktok} (o Instagram leva ate ${TETO_CARROSSEL.instagram})`
        : slides.length < MIN_SLIDES_TIKTOK ? `foto la precisa de pelo menos ${MIN_SLIDES_TIKTOK} imagens` : null
    if (motivo) { escolhidas = escolhidas.filter(r => r !== 'tiktok'); avisos.push(`TikTok fora: ${motivo}`) }
  }
  // final-916/ e so do TikTok (final do Codex na 5.103): com ele fora, nem confere nem sobe. Senao a versao em pe
  // antiga de um carrossel ampliado acima de 10 travava o Instagram num "remontar" que o slides.mjs --916 recusa
  if (!escolhidas.includes('tiktok')) slides916 = []
  else pararSeFalta('final-916', midia.faltam916)
  if (slides916.length && slides916.length !== slides.length) throw new Error(`final/ tem ${slides.length} slides e final-916/ tem ${slides916.length}: remontar os dois`)
  if (!escolhidas.length) throw new Error(`nenhuma rede sobrou pra este carrossel${avisos.length ? ` (${avisos.join('; ')})` : ''}`)
  for (const rede of escolhidas) {
    if (rede === 'instagram') posts.push({ rede, channelId: config.canal_instagram, text: texto.legenda, midia: 'slides', metadata: { instagram: { type: 'post', shouldShareToFeed: true, isAiGenerated: texto.ia } } })
    if (rede === 'tiktok') posts.push({ rede, channelId: config.canal_tiktok, midia: slides916.length ? 'slides916' : 'slides',
      text: texto.ia ? `${texto.legenda}\n\n(imagens geradas com IA)` : texto.legenda,
      metadata: { tiktok: { title: texto.legenda.split('\n')[0].slice(0, 90) } } })
  }
  return { tipo: 'carrossel', arquivos: [...slides, ...slides916], slides, itens, slides916, dueAt, posts, avisos }
}

// Registro da publicacao: a secao VALIDO AGORA e a lista do que esta agendado de verdade (uma linha por rede),
// reescrita a cada post apagado ou criado; o Historico so acumula. Linha "incerto" (id "?") e post que pode ter
// entrado no Buffer sem resposta: o proximo --confirmar confere no Buffer antes de qualquer coisa.
const RE_VALIDO = /## VALIDO AGORA\r?\n([\s\S]*?)(?=\r?\n## |$)/
const RE_LINHA = /^\|\s*(instagram|tiktok|youtube)\s*\|\s*([^|\s]+)\s*\|(?:\s*([^|]*?)\s*\|)?(?:\s*([^|]*?)\s*\|)?/
const SCRIPT = 'node .claude/skills/publicar-social/scripts/publicar-social.mjs'

export function linhasValidas(texto) {
  const m = RE_VALIDO.exec(String(texto))
  if (!m) return []
  return m[1].split(/\r?\n/).map(l => RE_LINHA.exec(l)).filter(Boolean).map(x => ({ rede: x[1], id: x[2], quando: x[3] || '', status: x[4] || '' }))
}

export const idsValidosAgora = texto => linhasValidas(texto).map(l => l.id).filter(id => id !== '?')

export function gravarPublicacao(textoAntigo, { linhas, evento, agora = new Date() }) {
  const carimbo = horaDeBrasilia(agora)
  const historicoAntigo = ((/## Historico\r?\n([\s\S]*)$/.exec(String(textoAntigo)) || [])[1] || '').trim()
  const ids = linhas.map(l => l.id).filter(id => id !== '?')
  const valido = linhas.length
    ? ['| Rede | Post ID | Quando (Brasilia) | Status |', '|---|---|---|---|',
      ...linhas.map(l => `| ${l.rede} | ${l.id} | ${l.quando} | ${l.status} |`), '',
      ids.length ? 'Desfazer: `' + `${SCRIPT} --apagar ${ids.join(',')}` + '`' : '',
      linhas.some(l => l.status === 'incerto') ? 'Linha "incerto": o post pode ter entrado no Buffer. O proximo --confirmar confere sozinho.' : '',
    ].filter(Boolean).join('\n')
    : 'nada agendado'
  const historico = [historicoAntigo, `- ${carimbo} (Brasilia): ${evento}`].filter(Boolean).join('\n')
  return `# Publicacao\n\n## VALIDO AGORA\n\n${valido}\n\n## Historico\n\n${historico}\n`
}

export function tirarIds(texto, ids, agora = new Date()) {
  const linhas = linhasValidas(texto)
  const tirados = linhas.filter(l => ids.includes(l.id)).map(l => l.id)
  if (!tirados.length) return { texto, tirados }
  return { texto: gravarPublicacao(texto, { linhas: linhas.filter(l => !ids.includes(l.id)), evento: `apagado com --apagar: ${tirados.join(', ')}`, agora }), tirados }
}
