// Rodada 5.103 (D8): a /aprender-curso com so o tema busca no YouTube pelo yt-dlp, sem chave, em ingles e em
// portugues. Sem rede: a busca roda com um yt-dlp de mentira que guarda a linha de comando e devolve o JSON.
// Roda com: node --test buscar-tema.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { argsDaBusca, buscar, buscarTodas, escolherVideos, linhasDaBusca } from './buscar-tema.mjs'

const CLI = fileURLToPath(new URL('./buscar-tema.mjs', import.meta.url))

const video = (id, canal, duracao, extra = {}) => ({ id, title: `Video ${id}`, channel: canal, duration: duracao, url: `https://www.youtube.com/watch?v=${id}`, ...extra })

test('a busca monta o ytsearch com o tema, a lingua e o limite de 10, sem baixar, e chama o yt-dlp com prazo', () => {
  assert.deepEqual(argsDaBusca('facebook ads course', 'en'), ['--flat-playlist', '-J', '--no-warnings', '--extractor-args', 'youtube:lang=en', 'ytsearch10:facebook ads course'])
  assert.deepEqual(argsDaBusca('trafego pago', 'pt', 5).at(-1), 'ytsearch5:trafego pago')
  const chamadas = []
  const rodar = (prog, args, op) => { chamadas.push({ prog, args, op }); return JSON.stringify({ entries: [video('a1', 'Canal A', 600)] }) }
  const itens = buscar('trafego pago', 'pt', { rodar })
  assert.equal(chamadas.length, 1, 'canario: o yt-dlp de mentira foi chamado')
  assert.equal(chamadas[0].prog, 'yt-dlp')
  assert.deepEqual(chamadas[0].args, ['--flat-playlist', '-J', '--no-warnings', '--extractor-args', 'youtube:lang=pt', 'ytsearch10:trafego pago'])
  assert.ok(chamadas[0].op.timeout > 0 && chamadas[0].op.timeout < 120000, `prazo: ${chamadas[0].op.timeout}`)
  assert.deepEqual(itens, [{ id: 'a1', titulo: 'Video a1', canal: 'Canal A', duracao: 600, url: 'https://www.youtube.com/watch?v=a1' }])
})

test('a escolha alterna as linguas, tira curto, sem duracao e repetido, e segura 3 por canal', () => {
  const en = [video('e1', 'Ben', 3600), video('e2', 'Ben', 100), video('e3', 'Ben', 900), video('e4', 'Ben', 700), video('e5', 'Ben', 800), video('e6', 'Ana', null)]
  const pt = [video('p1', 'Canal BR', 1200), video('e1', 'Ben', 3600), video('p2', 'Canal BR', 400)]
  const ler = itens => buscar('x', 'en', { rodar: () => JSON.stringify({ entries: itens }) })
  const r = escolherVideos([{ lingua: 'en', itens: ler(en) }, { lingua: 'pt', itens: ler(pt) }])
  assert.ok(r.videos.length > 0, 'saida veio vazia')
  assert.deepEqual(r.videos.map(v => `${v.lingua}:${v.id}`), ['en:e1', 'pt:p1', 'en:e3', 'pt:p2', 'en:e4'])
  assert.deepEqual(r.fora, { curtos: 1, semDuracao: 1, repetidos: 1, mesmoCanal: 1 })
  const linhas = linhasDaBusca(r)
  assert.equal(linhas[0], ' 1. [ingles] Video e1 | Ben | 1 h 0 min | https://www.youtube.com/watch?v=e1')
  assert.equal(linhas[1], ' 2. [portugues] Video p1 | Canal BR | 20 min | https://www.youtube.com/watch?v=p1')
  assert.ok(!linhas.some(l => l.startsWith('AVISO')), 'com 5 videos nao avisa')
})

test('a escolha mostra ate 10 e conta a sobra; menos de 3 videos sai com AVISO', () => {
  const muitos = Array.from({ length: 10 }, (_, i) => video(`v${i}`, `Canal ${i}`, 600))
  const r = escolherVideos([{ lingua: 'en', itens: buscar('x', 'en', { rodar: () => JSON.stringify({ entries: muitos }) }) }, { lingua: 'pt', itens: buscar('y', 'pt', { rodar: () => JSON.stringify({ entries: muitos.map(v => ({ ...v, id: v.id + 'pt' })) }) }) }])
  assert.equal(r.videos.length, 10)
  assert.equal(r.sobra, 10)
  assert.match(linhasDaBusca(r).at(-1), /10 alem dos 10/)
  const pouco = escolherVideos([{ lingua: 'en', itens: [] }, { lingua: 'pt', itens: buscar('y', 'pt', { rodar: () => JSON.stringify({ entries: [video('p1', 'C', 600)] }) }) }])
  assert.equal(pouco.videos.length, 1, 'canario: a busca pequena achou o video')
  assert.ok(linhasDaBusca(pouco).some(l => l.startsWith('AVISO: menos de 3 videos')))
})

// Revisao final do Antigravity: duas buscas de ate 100 s cada passavam dos 120 s do terminal somadas
test('as duas buscas dividem o mesmo prazo: a segunda leva so o que sobrou da primeira, e sem sobra corta na hora', () => {
  const prazos = []
  let relogio = 0
  const rodar = (prog, args, op) => { prazos.push(op.timeout); relogio += 70000; return JSON.stringify({ entries: [video(args.at(-1), 'C', 600)] }) }
  const lidas = buscarTodas([['en', 'facebook ads'], ['pt', 'trafego pago']], { rodar, agora: () => relogio })
  assert.deepEqual(lidas.map(l => l.lingua), ['en', 'pt'], 'canario: as duas buscas rodaram')
  assert.equal(prazos[0], 100000)
  assert.equal(prazos[1], 30000)
  // o pior caso total: os 70 s gastos na primeira mais o prazo inteiro da segunda, abaixo dos 120 s do terminal
  assert.ok(70000 + prazos[1] <= 100000, `pior caso ${70000 + prazos[1]}`)
  // a primeira gastou o prazo inteiro: a segunda sai com o minimo, e o yt-dlp corta na hora (ETIMEDOUT, o recado)
  prazos.length = 0
  relogio = 0
  buscarTodas([['en', 'a'], ['pt', 'b']], { rodar: (p, a, op) => { prazos.push(op.timeout); relogio += 150000; return JSON.stringify({ entries: [] }) }, agora: () => relogio })
  assert.deepEqual(prazos, [100000, 1])
})

test('a duracao arredonda os minutos antes de separar a hora: 7180 s e 2 h 0 min, nunca 1 h 60 min', () => {
  const linha = s => linhasDaBusca(escolherVideos([{ lingua: 'en', itens: [{ id: 'x', titulo: 'T', canal: 'C', duracao: s, url: 'u' }] }]))[0]
  assert.match(linha(3600), /\| 1 h 0 min \|/, 'canario')
  assert.match(linha(7180), /\| 2 h 0 min \|/)
  assert.match(linha(3590), /\| 1 h 0 min \|/)
  assert.match(linha(5400), /\| 1 h 30 min \|/)
  assert.match(linha(1200), /\| 20 min \|/)
})

test('CLI: sem tema recusa com o uso; sem o yt-dlp no PATH o recado manda instalar', () => {
  const sem = spawnSync(process.execPath, [CLI], { encoding: 'utf8' })
  assert.equal(sem.status, 1)
  assert.match(sem.stderr, /--en "<tema em ingles>" --pt "<tema em portugues>"/)
  const vazio = fs.mkdtempSync(path.join(os.tmpdir(), 'buscar-tema-'))
  try {
    const env = { ...process.env, PATH: vazio, Path: vazio }
    const r = spawnSync(process.execPath, [CLI, '--en', 'facebook ads', '--pt', 'trafego pago'], { encoding: 'utf8', env })
    assert.equal(r.status, 1)
    assert.ok((r.stderr ?? '').length > 0, 'stderr veio vazio')
    assert.match(r.stderr, /Nao consegui buscar no YouTube/)
    assert.match(r.stderr, /winget install --id yt-dlp\.yt-dlp -e --source winget/)
    assert.match(r.stderr, /brew install yt-dlp/)
  } finally {
    fs.rmSync(vazio, { recursive: true, force: true })
  }
})
