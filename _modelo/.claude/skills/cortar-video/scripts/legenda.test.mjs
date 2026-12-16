import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { FONTE, POSICAO, eventos, grupos, limpar, montarAss, tempoAss } from './legenda.mjs'

const BARRA = String.fromCharCode(92)
const ZONA = fileURLToPath(new URL('../../editar-video/motor/scripts/zona-segura.py', import.meta.url))
const FONTE_ARQ = fileURLToPath(new URL(`../../gerar-imagens/scripts/fontes/${FONTE.arquivo}`, import.meta.url))
const w = (texto, ini, fim) => ({ texto, ini, fim })

test('legenda: ate 3 palavras por vez, e o grupo fecha no fim da frase e na pausa de 0,5 s', () => {
  const ps = [w('um', 10, 10.2), w('dois', 10.3, 10.5), w('tres', 10.6, 10.8), w('quatro', 10.9, 11.1), w('cinco.', 11.2, 11.4), w('seis', 11.5, 11.7), w('sete', 12.5, 12.7)]
  const g = grupos(ps, 10, 13).map((x) => x.map((p) => p.texto).join(' '))
  assert.deepEqual(g, ['um dois tres', 'quatro cinco.', 'seis', 'sete'])
})

test('legenda: so entram as palavras do corte, com o tempo contado do inicio do corte', () => {
  const g = grupos([w('antes', 1, 1.5), w('dentro', 10.2, 10.6), w('depois', 30, 31)], 10, 20)
  assert.equal(g.length, 1)
  assert.deepEqual(g[0][0], { texto: 'dentro', ini: 0.2, fim: 0.6 })
})

test('legenda: a palavra falada sai em amarelo e as outras do grupo em branco, sem buraco entre elas', () => {
  const ev = eventos([w('Oi', 10, 10.3), w('gente', 10.4, 10.8), w('boa', 10.9, 11.1)], 10, 20)
  assert.equal(ev.length, 3)
  const amarelo = `{${BARRA}c&H00FFFF&}`
  assert.equal(ev[0].texto, `${amarelo}Oi{${BARRA}r} gente boa`)
  assert.equal(ev[1].texto, `Oi ${amarelo}gente{${BARRA}r} boa`)
  assert.equal(ev[0].ate, ev[1].de, 'a troca de palavra nao pisca')
  assert.equal(ev[0].de, 0)
  // a ultima palavra segura 0,5 s na tela, sem passar do fim do corte
  assert.ok(Math.abs(ev[2].ate - 1.6) < 1e-9, String(ev[2].ate))
  assert.equal(eventos([w('fim', 19.6, 19.9)], 10, 20)[0].ate, 10)
})

test('legenda: chave e barra invertida saem do texto falado', () => {
  assert.equal(limpar(`a{b}c${BARRA}N  d`), 'a(b)cN d')
})

test('legenda: tempo no formato do ASS', () => {
  assert.equal(tempoAss(0), '0:00:00.00')
  assert.equal(tempoAss(75.256), '0:01:15.26')
  assert.equal(tempoAss(3725.5), '1:02:05.50')
})

test('legenda: a posicao fica dentro da regua duro do zona-segura.py do motor', () => {
  const py = readFileSync(ZONA, 'utf8')
  const m = py.match(/"duro":\s*\{\s*"topo":\s*([0-9]+),\s*"base":\s*([0-9]+),\s*"esquerda":\s*([0-9]+),\s*"direita":\s*([0-9]+)\s*\}/)
  assert.ok(m, 'canario: a regua duro foi lida do zona-segura.py')
  const [topo, base, esquerda, direita] = m.slice(1).map(Number)
  const p = POSICAO
  assert.deepEqual([p.largura, p.altura], [1080, 1920])
  assert.ok(p.margemEsquerda >= esquerda, `margem esquerda ${p.margemEsquerda} < ${esquerda}`)
  assert.ok(p.margemDireita >= direita, `margem direita ${p.margemDireita} < ${direita}`)
  // o pe do texto, com o contorno, fica acima da faixa de baixo
  assert.ok(p.altura - p.margemBaixo + p.contorno <= p.altura - base, `pe do texto em ${p.altura - p.margemBaixo}`)
  // ate 3 linhas cabem abaixo da faixa de cima
  assert.ok(p.altura - p.margemBaixo - 3 * p.tamanho * 1.25 >= topo)
  const ass = montarAss([w('oi', 1, 1.5)], 0, 10)
  assert.match(ass, new RegExp(`^Style: Corte,${FONTE.familia},${p.tamanho},.*,2,${p.margemEsquerda},${p.margemDireita},${p.margemBaixo},1$`, 'm'))
  assert.match(ass, /^PlayResX: 1080$/m)
  assert.match(ass, /^Dialogue: 0,0:00:01\.00,0:00:02\.00,Corte,,0,0,0,,/m)
})

// A libass acha a fonte pelo nome da familia gravado no arquivo (name ID 1); com o nome errado ela cai
// calada numa fonte do sistema. Le a tabela name do TTF direto.
function familiaDoArquivo(arq) {
  const d = readFileSync(arq)
  const n = d.readUInt16BE(4)
  for (let i = 0; i < n; i++) {
    const r = 12 + 16 * i
    if (d.toString('latin1', r, r + 4) !== 'name') continue
    const off = d.readUInt32BE(r + 8)
    const cont = d.readUInt16BE(off + 2), textos = off + d.readUInt16BE(off + 4)
    for (let k = 0; k < cont; k++) {
      const e = off + 6 + 12 * k
      if (d.readUInt16BE(e) === 3 && d.readUInt16BE(e + 6) === 1) {
        const b = d.subarray(textos + d.readUInt16BE(e + 10), textos + d.readUInt16BE(e + 10) + d.readUInt16BE(e + 8))
        return Buffer.from(b).swap16().toString('utf16le')
      }
    }
  }
  return null
}

test('legenda: o nome da fonte no ASS e o que esta gravado no arquivo da gerar-imagens', () => {
  assert.equal(familiaDoArquivo(FONTE_ARQ), FONTE.familia)
})
