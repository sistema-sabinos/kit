// Decide o recorte em pe (9:16) de cada corte a partir dos rostos que o rosto.py achou: uma posicao fixa por
// corte, no centro mediano do maior rosto dos quadros amostrados. Sem rosto em nenhum quadro, recorta o
// centro e avisa. Rosto fora do recorte ou cortado nas laterais em algum quadro (camera que anda, duas pessoas se
// alternando, rosto mais largo que o quadro em pe) tambem avisa: esta versao nao acompanha o rosto quadro a quadro.
// Rosto pequeno num lado da tela (camera no canto da gravacao) avisa que o resto dela fica de fora.
// Video que ja esta em pe nao se recorta pelo rosto; fora de 9:16, corta o centro como o motor faz
// (editar-video/motor/scripts/montar-blocos.py, preparo).
// Funcao pura: quem chama mede o video (largura e altura como a tela mostra, ja com a rotacao do celular).

export const PROPORCAO = 9 / 16
const par = (n) => Math.max(2, Math.round(n / 2) * 2)

export function mediana(valores) {
  const v = [...valores].sort((a, b) => a - b)
  if (!v.length) return null
  const m = Math.floor(v.length / 2)
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2
}

// centros: um item por quadro amostrado, [cx, cy, largura] com cx de 0 a 1 na largura do video, ou null.
export function enquadrar({ largura, altura, centros = [] }) {
  const avisos = []
  if (altura > largura) {
    if (Math.abs(largura / altura - PROPORCAO) <= 0.01) return { filtro: '', avisos }
    avisos.push(`o video e ${largura}x${altura} (em pe, fora de 9:16): cortei o centro pra ficar 9:16. Abra um quadro e confira se a pessoa ficou inteira.`)
    return { filtro: largura / altura > PROPORCAO ? 'crop=ih*9/16:ih' : 'crop=iw:iw*16/9', avisos }
  }
  const lc = Math.min(par(altura * PROPORCAO), largura - (largura % 2))
  const achados = centros.filter(Boolean).map((c) => c[0] * largura)
  let x
  if (!achados.length) {
    x = (largura - lc) / 2
    avisos.push('nenhum rosto achado nos quadros deste corte: recortei o centro. Abra um quadro e confira se a pessoa ficou dentro.')
  } else {
    const centro = mediana(achados), rosto = mediana(centros.filter(Boolean).map((c) => (c[2] || 0) * largura))
    x = centro - lc / 2
    if (achados.length * 2 < centros.length) avisos.push(`rosto achado em so ${achados.length} de ${centros.length} quadros: confira o enquadramento.`)
    // camera no canto da gravacao de tela, ou professor do lado do quadro: rosto com menos de 40% da largura do recorte
    // e o centro fora do terco do meio. O rosto sai inteiro, e o que a pessoa mostra fica de fora
    if (rosto < lc * 0.4 && Math.abs(centro / largura - 0.5) > 1 / 6) avisos.push('o rosto aparece pequeno num lado da tela (gravação de tela com a câmera no canto, por exemplo): o vídeo em pé segue o rosto, e o resto da tela sai cortado. Assista este corte antes de postar. Se o que você mostra na tela faz falta, troque por um trecho em que você aparece maior.')
  }
  x = Math.round(Math.min(Math.max(0, x), largura - lc) / 2) * 2
  if (x + lc > largura) x -= 2
  // a caixa inteira do rosto (largura do YuNet), aparada na borda do video: rosto que ja vem cortado na borda do
  // video longo nao tem recorte melhor, e rosto mais largo que o quadro em pe sai cortado dos dois lados
  const caixas = centros.filter(Boolean).map((c) => {
    const cx = c[0] * largura, meia = (c[2] || 0) * largura / 2
    return [Math.max(0, cx - meia), Math.min(largura, cx + meia)]
  })
  const fora = caixas.filter(([e, d]) => e < x || d > x + lc).length
  if (fora) {
    const largo = caixas.some(([e, d]) => d - e > lc)
    avisos.push(`em ${fora} de ${centros.length} quadros o rosto fica fora do recorte (camera que anda, duas pessoas se alternando ou rosto cortado nas laterais${largo ? '; o rosto e mais largo que o quadro em pe' : ''}): confira o video antes de postar.`)
  }
  return { filtro: `crop=${lc}:${altura}:${x}:0`, x, larguraRecorte: lc, avisos }
}
