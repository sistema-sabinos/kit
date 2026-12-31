// Marca de pendencia: o lugar que ficou por preencher num texto que ia sair pronto ("[PREENCHER]",
// "[a confirmar]", "{{CAMPO}}", "R$ XX"). Mora na /humanizar, que todo projeto tem, porque a conferencia
// contra a fonte e a publicacao no Mercado Livre usam a mesma leitura.
// Conta so o que nao pode ser texto de verdade. Passam: colchete comum ("[Kit 3]", "[a combinar]"), instrucao
// ao comprador ("[confirmar a medida antes de comprar]"), link de Markdown ("[Preencher o cadastro](https...)")
// e o "XX" de tamanho de roupa, seculo ou nome ("tamanho XX", "XXG", "seculo XX", "Edicao XX anos").

const CAMPO = /\[\s*(?:(?:[aà]\s+)?preencher\b[^[\]]*|[aà]\s+(?:confirmar|definir)\b[^[\]]*|(?:confirmar|definir)\s*)\](?!\()|\{\{[^{}]*\}\}/
// "XX" no lugar de numero: junto de moeda, porcentagem, medida, prazo ou de outro "XX"
const XIS = [
  /(?:r|us)\$\s*x+(?![a-z0-9])(?:[.,]x+)*/, // R$ XX, R$ X,XX
  /(?<![a-z0-9])x+(?:[.,]x+)?\s?%/, // XX%
  /(?<![a-z0-9])x{2,}(?:(?:[,./:-]|\s+x\s+)x{2,})+(?![a-z0-9])/, // XX/XX/XXXX, XX x XX
  /(?<![a-z0-9])x{2,}\s?(?:cm|mm|km|kg|mg|ml|mah|hz|rpm|watts?|volts?|litros?|gramas?|metros?|dias?|horas?|semanas?|m[eê]s(?:es)?|minutos?|parcelas?|vezes|unidades?|pe[cç]as?|itens|fotos|p[aá]ginas?)(?![a-z0-9])/,
  /(?<![a-z0-9])x{2,}\s(?:g|l|m|w|v)(?![a-z0-9])/, // XX g
]
const SO_CAMPO = new RegExp(CAMPO.source, 'gi')
const TUDO = new RegExp([CAMPO, ...XIS].map(r => r.source).join('|'), 'gi')
// tudo em maiuscula, "XX G" e lista de tamanho de roupa ("Tamanhos XX G M P"), nunca grama
const TAMANHO = /^X+\s[GLM]$/

const achar = (re, texto) => [...String(texto ?? '').matchAll(re)]
  .filter(m => !TAMANHO.test(m[0]))
  .map(m => ({ trecho: m[0].replace(/\s+/g, ' ').slice(0, 80), indice: m.index }))

// Os dois devolvem [{ trecho, indice }], um por lugar, na ordem do texto
export const pendencias = texto => achar(TUDO, texto)
// dentro de tag de HTML vale so o colchete e o campo de modelo: imagem embutida pode ter "XX/XX" no meio
export const camposAbertos = texto => achar(SO_CAMPO, texto)
