// Monta a legenda de um corte em ASS (o formato que o filtro subtitles do ffmpeg queima no video): ate 3
// palavras na tela por vez, com a palavra que esta sendo falada em amarelo e o resto em branco com contorno
// preto (o contorno e o que o zona-segura.py do motor enxerga). O grupo fecha antes de 3 palavras quando a
// frase termina (ponto, interrogacao, exclamacao) ou quando vem uma pausa de 0,5 s.
// Posicao dentro da regua "duro" da zona segura (editar-video/referencias/zona-segura.md, sobre 1080x1920:
// texto entre y 250 e y 1436, e entre x 60 e x 940): margem de 60 a esquerda e 140 a direita, e o pe do
// texto em y 1400 (margem de baixo de 520). Duas linhas no maximo, que sobem a partir dali.
// A fonte e a Fredoka da gerar-imagens/scripts/fontes/: a libass acha pelo nome da familia gravado no arquivo
// ("Fredoka Light", o peso padrao da fonte variavel) e engrossa sozinha com o negrito ligado.

export const FONTE = { arquivo: 'Fredoka.ttf', familia: 'Fredoka Light' }
export const POSICAO = { largura: 1080, altura: 1920, margemEsquerda: 60, margemDireita: 140, margemBaixo: 520, tamanho: 96, contorno: 7 }
export const MAX_PALAVRAS = 3
export const PAUSA_GRUPO = 0.5
const SEGURA_DEPOIS = 0.5
const AMARELO = '&H00FFFF&'   // a cor do ASS vem ao contrario (azul, verde, vermelho): 00 FF FF e o amarelo
const FIM_DE_FRASE = /[.?!]["')\]]*$/
const ms = (s) => Math.round(s * 1000) / 1000

// Chave e barra invertida mudam o sentido do texto no ASS: saem do que foi falado.
export function limpar(t) {
  return String(t).replace(/[{]/g, '(').replace(/[}]/g, ')').split(String.fromCharCode(92)).join('').replace(/\s+/g, ' ').trim()
}

export function tempoAss(seg) {
  const cs = Math.max(0, Math.round(seg * 100))
  const h = Math.floor(cs / 360000), m = Math.floor((cs % 360000) / 6000), s = Math.floor((cs % 6000) / 100), c = cs % 100
  const dois = (n) => String(n).padStart(2, '0')
  return `${h}:${dois(m)}:${dois(s)}.${dois(c)}`
}

// palavras: [{ texto, ini, fim }] em segundos do video longo (saida do lerPalavras); so entram as que cabem no corte.
export function grupos(palavras, inicio, fim) {
  const dentro = palavras.filter((p) => p.ini >= inicio - 0.05 && p.fim <= fim + 0.05)
    .map((p) => ({ texto: limpar(p.texto), ini: ms(Math.max(0, p.ini - inicio)), fim: ms(Math.min(fim - inicio, p.fim - inicio)) }))
    .filter((p) => p.texto)
  const out = []
  let atual = []
  for (const p of dentro) {
    const ult = atual[atual.length - 1]
    if (ult && (atual.length >= MAX_PALAVRAS || FIM_DE_FRASE.test(ult.texto) || p.ini - ult.fim >= PAUSA_GRUPO)) { out.push(atual); atual = [] }
    atual.push(p)
  }
  if (atual.length) out.push(atual)
  return out
}

export function eventos(palavras, inicio, fim) {
  const gs = grupos(palavras, inicio, fim)
  const dur = fim - inicio
  const linhas = []
  gs.forEach((g, k) => {
    const proximo = gs[k + 1]?.[0].ini ?? Infinity
    const fimGrupo = Math.min(dur, proximo, g[g.length - 1].fim + SEGURA_DEPOIS)
    g.forEach((p, i) => {
      const de = p.ini
      const ate = i + 1 < g.length ? g[i + 1].ini : fimGrupo
      if (ate - de < 0.01) return
      const texto = g.map((q, j) => (j === i ? `{${String.fromCharCode(92)}c${AMARELO}}${q.texto}{${String.fromCharCode(92)}r}` : q.texto)).join(' ')
      linhas.push({ de, ate, texto })
    })
  })
  return linhas
}

export function montarAss(palavras, inicio, fim) {
  const p = POSICAO
  const cab = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${p.largura}`,
    `PlayResY: ${p.altura}`,
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Corte,${FONTE.familia},${p.tamanho},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,${p.contorno},0,2,${p.margemEsquerda},${p.margemDireita},${p.margemBaixo},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ]
  const ev = eventos(palavras, inicio, fim).map((e) => `Dialogue: 0,${tempoAss(e.de)},${tempoAss(e.ate)},Corte,,0,0,0,,${e.texto}`)
  return [...cab, ...ev].join('\n') + '\n'
}
