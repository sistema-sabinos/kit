// Custo de cada video assistido, gravado em dados/custos.jsonl no contrato do kit
// ({em, servico, usd, contexto}). A skill nao depende de outra, por isso a tabela mora aqui.
import { appendFileSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// A skill mora em <projeto>/.claude/skills/assistir-video/, tres niveis abaixo da raiz.
export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

// US$ por 1 milhao de tokens, pagina oficial aistudio.google.com/docs/pricing.
// Preco muda: conferir na pagina e trocar aqui, com a data nova. Modelo fora da tabela grava
// os tokens com usd null, e quem le confere o preco.
// 5.90: a escolha do modelo sai desta tabela. So entra na escolha automatica a linha com marca:
// 'padrao' (o de sempre) e 'barato' (o --barato). Linha sem marca so tem preco, pro --model explicito
// sair com o custo certo. Modelo novo so ganha marca depois de testado com gabarito.
// acima_de_200k: o preco quando o prompt passa de 200 mil tokens (o Google cobra a chamada inteira nessa faixa).
// 5.92: padrao no carbon e barato no hydrogen, pela sonda D-2 da 5.91 (gabarito de 6 fatos: carbon 6 e 6 sem
// inventar, o 3.1 Pro inventou nas duas). Nenhum dos dois tem faixa por tamanho de prompt. O 3.1 Pro e o 3.8 Flash
// ficam sem marca, pro --model explicito sair com o custo certo.
// 5.110: o 3.5 Flash-Lite entra do mesmo jeito, so com preco (o "lite" tambem segue no LIXO, fora da escolha).
export const PRECOS = {
  'gemini-4-carbon': { marca: 'padrao', entrada: 4, saida: 20, conferido_em: '2026-12-06' },
  'gemini-4-hydrogen': { marca: 'barato', entrada: 1.5, saida: 7.5, conferido_em: '2026-12-06' },
  'gemini-3.1-pro-preview': { entrada: 2, saida: 12, acima_de_200k: { entrada: 4, saida: 18 }, conferido_em: '2026-12-06' },
  'gemini-3.8-flash': { entrada: 0.75, saida: 3.75, promocional_ate: '2026-12-31', depois: { entrada: 1.5, saida: 7.5 }, conferido_em: '2026-12-06' },
  'gemini-4-neon': { entrada: 3, saida: 15, conferido_em: '2026-12-04' },
  'gemini-3.5-flash-lite': { entrada: 0.3, saida: 2.5, conferido_em: '2026-12-24' },
}

// Tokens de entrada por segundo de video (resolucao padrao). 5.92: recalibrado pela sonda D-2 da 5.91 (video de
// 34 s): carbon 3.742 tokens (3742 / 34 = 110,06), hydrogen 3.658 (107,6), contra 3.147 no 3.1 Pro (92,6; o 91 de
// antes foi medido em 2026-10-04). Fica o do padrao, arredondado: 110.
export const TOKENS_POR_SEGUNDO = 110
// Acima deste prompt o modelo com acima_de_200k cobra a faixa de cima (entrada e saida).
export const LIMITE_FAIXA = 200_000

// Fora da escolha: o que nao assiste video e devolve texto (imagem, voz, embedding, agente).
export const LIXO = /image|tts|lite|robotics|embedding|computer-use|customtools|deep-research|antigravity|omni|thinking/i

const versaoDe = (id) => { const m = id.match(/^gemini-(\d+(?:\.\d+)?)-/); return m ? parseFloat(m[1]) : null }

// Escolha pura: entra a lista de ids que a API devolveu, sai o modelo, os avisos e, sem candidato, a recusa.
// So escolhe modelo que a API lista E que tem marca na tabela; o --barato prefere a marca 'barato', e sem ela
// listada vale a outra marca. Modelo gemini listado, fora da tabela e de versao igual ou maior que a do mais
// novo com marca vira aviso (e o que pegaria uma familia nova). Alias sem versao (gemini-pro-latest) nunca entra:
// nao tem preco e gravaria usd null.
export function escolherModelo(ids, { barato = false, precos = PRECOS } = {}) {
  const uteis = ids.filter((id) => id.startsWith('gemini-') && !LIXO.test(id))
  const marcados = Object.keys(precos).filter((id) => precos[id].marca)
  const topo = Math.max(...marcados.map(versaoDe).filter((v) => v !== null))
  const novos = uteis.filter((id) => !precos[id] && versaoDe(id) !== null && versaoDe(id) >= topo)
  const avisos = novos.length ? [`modelo novo na lista, fora da tabela de preço: ${novos.join(', ')}; conferir preço e atualizar a tabela (assistir-video/custo.mjs)`] : []
  const ordem = barato ? ['barato', 'padrao'] : ['padrao', 'barato']
  for (const marca of ordem) {
    const achado = marcados.find((id) => precos[id].marca === marca && uteis.includes(id))
    if (achado) {
      // 5.90 (Codex comum e interna): cair pra marca mais cara recusa, porque a trava liberaria pela estimativa do barato.
      // Cair pra mais barata segue com aviso.
      const pedido = marcados.find((id) => precos[id].marca === ordem[0])
      if (marca !== ordem[0] && pedido && precos[achado].entrada > precos[pedido].entrada) {
        return { modelo: null, avisos, recusa: `o modelo barato da tabela (${pedido}) não está disponível na sua chave do Gemini. Rodar sem o --barato usa o ${achado}, que custa mais (US$ ${precos[achado].entrada} por milhão de tokens de entrada, contra US$ ${precos[pedido].entrada}): refaça a estimativa com esse preço, mostre à pessoa e peça o sim de novo. Nada foi gasto.` }
      }
      if (marca !== ordem[0]) avisos.push(`o modelo marcado como ${ordem[0]} não está na lista da sua chave; usando o ${marca}, ${achado}`)
      return { modelo: achado, avisos, recusa: null }
    }
  }
  return { modelo: null, avisos, recusa: `nenhum modelo da tabela de preço (assistir-video/custo.mjs) está na lista da sua chave do Gemini. Confira o preço do dia em aistudio.google.com/docs/pricing, atualize a tabela e rode de novo. Nada foi gasto.` }
}

// Le os dois formatos de uso: o usageMetadata da generateContent e o usage da Interactions (5.92, aprender-2),
// com o raciocinio somado na saida nos dois
export function tokensDaResposta(uso = {}) {
  uso = uso || {}
  if (uso.total_input_tokens !== undefined) return { entrada: uso.total_input_tokens ?? 0, saida: (uso.total_output_tokens ?? 0) + (uso.total_thought_tokens ?? 0) }
  return { entrada: uso.promptTokenCount ?? 0, saida: (uso.candidatesTokenCount ?? 0) + (uso.thoughtsTokenCount ?? 0) }
}

// 'hoje' sai do calendario local; o Date#toISOString fala UTC, e das 21h a meia-noite no Brasil
// o UTC ja virou o dia, e no ultimo dia da promocao a linha sairia com o preco cheio.
export function dataLocal(d = new Date()) {
  const dois = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`
}

export function linhaDeCusto({ modelo, uso, contexto, hoje, agora }) {
  const t = tokensDaResposta(uso)
  const p = PRECOS[modelo]
  const base = { em: agora, servico: 'gemini-video', modelo, tokens_entrada: t.entrada, tokens_saida: t.saida, contexto }
  if (!p) return { ...base, usd: null, nota: `modelo fora da tabela de preco (assistir-video/custo.mjs): conferir na pagina oficial do Gemini` }
  let preco = p.promocional_ate && hoje > p.promocional_ate ? p.depois : p
  // a faixa vem do prompt da propria resposta, como o Google cobra; pela entrada ja lida, nos dois formatos de uso
  if (p.acima_de_200k && t.entrada > LIMITE_FAIXA) preco = p.acima_de_200k
  return { ...base, usd: Math.round(((t.entrada * preco.entrada + t.saida * preco.saida) / 1e6) * 1e6) / 1e6 }
}

export function registrarCusto(linha, raiz = RAIZ) {
  mkdirSync(join(raiz, 'dados'), { recursive: true })
  appendFileSync(join(raiz, 'dados', 'custos.jsonl'), JSON.stringify(linha) + '\n')
}
