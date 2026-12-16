// 5.103 (D3): o teto do carrossel por rede mora so no redes.mjs; o texto da /carrossel e da
// /publicar-social diz os mesmos numeros da tabela. Rodar: node --test --test-reporter=tap redes.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { TETO_CARROSSEL, TETO_MAIOR, MIN_SLIDES_TIKTOK, VIDEO_SLIDE_MAX_S } from './redes.mjs'

const ler = rel => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8').replace(/\r\n/g, '\n')
const CARROSSEL = '../../../carrossel/SKILL.md'
const PUBLICAR = '../../../publicar-social/SKILL.md'

test('a tabela: Instagram 20, TikTok 10 com minimo 4, video ate 60 s, sem Facebook', () => {
  assert.deepEqual(TETO_CARROSSEL, { instagram: 20, tiktok: 10 })
  assert.equal(TETO_MAIOR, 20)
  assert.equal(MIN_SLIDES_TIKTOK, 4)
  assert.equal(VIDEO_SLIDE_MAX_S, 60)
})

test('o texto da /carrossel e da /publicar-social diz os numeros da tabela, e o 10 unico saiu', () => {
  const { instagram: ig, tiktok: tt } = TETO_CARROSSEL
  const carrossel = ler(CARROSSEL)
  assert.ok(carrossel.includes('## Workflow em 3 Fases'), 'canario: a SKILL do carrossel foi lida')
  for (const frase of [
    `no máximo ${ig} slides, o teto do Instagram; o TikTok leva até ${tt}`,
    `até ${ig} no Instagram, e acima de ${tt} o TikTok fica fora`,
    `Mais de ${ig} HTMLs em \`html/\``,
    `até ${VIDEO_SLIDE_MAX_S} s`,
  ]) assert.ok(carrossel.includes(frase), frase)
  for (const velho of ['teto de 10, o limite do agendador', 'no máximo 10 slides', 'o agendador aceita no máximo 10']) assert.ok(!carrossel.includes(velho), velho)
  const publicar = ler(PUBLICAR)
  assert.ok(publicar.includes(`ate ${ig} slides no Instagram e ate ${tt} no TikTok`), 'publicar-social: o teto por rede')
  assert.ok(publicar.includes(`tem ate ${VIDEO_SLIDE_MAX_S} s`), 'publicar-social: a duracao do video')
})
