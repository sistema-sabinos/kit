// 5.118: lugar que ficou por preencher no anuncio ("[PREENCHER]", "[A CONFIRMAR]", "{{CAMPO}}", "R$ XX"; a leitura mora
// na /humanizar). A casa manda escrever a marca quando falta o dado, e ela ia pra API sem pendencia. Vale pra ficha
// inteira, com o SKU, mesmo no campo que a categoria nao tem. Devolve uma linha por campo, com os trechos.
// Mora aqui, em arquivo proprio, porque a publicacao direta e o cadastro no Bling usam a mesma conta.
import { pendencias as marcasAbertas } from '../../../humanizar/scripts/lib/pendencia.mjs'

export function buracosDoAnuncio(copy) {
  const campos = [['o titulo', copy?.titulo], ['a descricao', copy?.descricao], ['o GTIN', copy?.gtin],
    ...Object.entries(copy?.ficha || {}).map(([nome, valor]) => [`a ficha, em "${nome}",`, valor])]
  return campos.flatMap(([onde, valor]) => {
    const trechos = [...new Set(marcasAbertas(valor).map(m => `"${m.trecho}"`))]
    return trechos.length ? [`${onde} tem lugar por preencher (${trechos.join(', ')}): o anuncio nao sai com ele. Pergunte a pessoa, troque no copy.json, rode o ml-auditor de novo e monte outra vez`] : []
  })
}
