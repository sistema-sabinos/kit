// O que ja se decidiu na conciliacao (rodada 5.114): casamentos.csv e explicacoes.csv, em
// dados/extrato/conciliacao/. Os dois so recebem linha nova; desfazer e uma linha a mais. Ler e repetir
// os acontecimentos na ordem. Cada linha leva o conteudo do lancamento, pra se achar ele de novo quando
// o banco troca os identificadores.
import { join } from 'node:path'
import { readFileSync, existsSync } from 'node:fs'
import { lerCsv, montarCsv } from '../../../caixa/scripts/lib/csv.mjs'
import { gravarAtomico } from '../../../extrato/scripts/lib/caderno.mjs'
import { ErroPrevisto, limpar, pastaConciliacao } from './previstos.mjs'
import { chaveDesfeito } from './motor.mjs'

const COL_CASAMENTOS = ['acao', 'chave', 'grupo', 'data', 'centavos', 'descricao', 'previsto', 'valor_previsto', 'parte', 'fechou', 'por', 'extra', 'em']
const COL_EXPLICACOES = ['acao', 'chave', 'grupo', 'data', 'centavos', 'descricao', 'texto', 'categoria', 'extra', 'em']
const arq = (pasta, nome) => join(pastaConciliacao(pasta), nome)

function ler(caminho, colunas) {
  if (!existsSync(caminho)) return []
  const t = readFileSync(caminho, 'utf8')
  const r = lerCsv(t)
  if (t.includes(String.fromCharCode(0xfffd)) || colunas.some(c => !r.colunas.includes(c)) || r.linhas.some(l => !/^-?\d+$/.test(l.centavos))) throw new ErroPrevisto(`o arquivo ${caminho.split(/[^\w.-]/).pop()} foi mudado por fora e nao da pra ler: desfaca a mudanca feita no Excel`)
  return r.linhas
}

const conteudo = (l, em) => ({ chave: l.chave, grupo: l.grupo, data: l.data, centavos: String(l.centavos), descricao: l.descricao, em })

export function abrirRegistro(pasta, em) {
  const casos = ler(arq(pasta, 'casamentos.csv'), COL_CASAMENTOS)
  const falas = ler(arq(pasta, 'explicacoes.csv'), COL_EXPLICACOES)
  const gravarCasos = novas => { casos.push(...novas); gravarAtomico(arq(pasta, 'casamentos.csv'), montarCsv(COL_CASAMENTOS, casos)) }
  const gravarFalas = novas => { falas.push(...novas); gravarAtomico(arq(pasta, 'explicacoes.csv'), montarCsv(COL_EXPLICACOES, falas)) }

  function estado() {
    let casamentos = []
    let explicacoes = []
    const desfeitos = new Set()
    const intencoes = new Map()
    for (const l of casos) {
      const r = { chave: l.chave, grupo: l.grupo, data: l.data, centavos: Number(l.centavos), descricao: l.descricao }
      if (l.acao === 'casar') { casamentos.push({ ...r, previsto: l.previsto, parte: Number(l.parte), fechou: l.fechou === 'sim', valorPrevisto: l.valor_previsto ? Number(l.valor_previsto) : undefined, por: l.por, pedido: l.extra }); intencoes.delete(l.chave) }
      else if (l.acao === 'desfazer') { desfeitos.add(chaveDesfeito(r, l.previsto)); casamentos = casamentos.filter(c => c.chave !== l.chave) }
      else if (l.acao === 'soltar') casamentos = casamentos.filter(c => c.chave !== l.chave)
      else if (l.acao === 'religar') casamentos = casamentos.map(c => (c.chave === l.extra ? { ...c, ...r } : c))
      else if (l.acao === 'trocar') casamentos = casamentos.map(c => (c.chave === l.chave && c.previsto === l.extra ? { ...c, previsto: l.previsto } : c))
      else if (l.acao === 'intencao') intencoes.set(l.chave, { ...r, pedido: l.previsto, parte: Number(l.parte), antes: Number(l.extra) })
      else if (l.acao === 'desistir') intencoes.delete(l.chave)
    }
    for (const l of falas) {
      const r = { chave: l.chave, grupo: l.grupo, data: l.data, centavos: Number(l.centavos), descricao: l.descricao }
      if (l.acao === 'explicar') explicacoes.push({ ...r, texto: l.texto, categoria: l.categoria })
      else if (l.acao === 'religar') explicacoes = explicacoes.map(c => (c.chave === l.extra ? { ...c, ...r } : c))
      else explicacoes = explicacoes.filter(c => c.chave !== l.chave)
    }
    return { casamentos, explicacoes, desfeitos, intencoes: [...intencoes.values()] }
  }

  return {
    estado,
    casar: (l, partes, por, pedido = '') => gravarCasos(partes.map(p => ({ ...conteudo(l, em), acao: 'casar', previsto: p.previsto, valor_previsto: String(p.valorPrevisto), parte: String(p.parte), fechou: p.fechou ? 'sim' : '', por, extra: pedido }))),
    explicar: (l, texto, categoria) => gravarFalas([{ ...conteudo(l, em), acao: 'explicar', texto: limpar(texto), categoria: limpar(categoria), extra: '' }]),
    // troca: { casamento, de, para }, quando o pagamento igual que sobrou no /caixa muda de numero
    desfazerCasamento: (l, previstos, troca) => gravarCasos([
      ...previstos.map(p => ({ ...conteudo(l, em), acao: 'desfazer', previsto: p, parte: '', fechou: '', por: 'pessoa', extra: '' })),
      ...(troca ? [{ ...conteudo(troca.casamento, em), acao: 'trocar', previsto: troca.para, parte: '', fechou: '', por: '', extra: troca.de }] : []),
    ]),
    desfazerExplicacao: l => gravarFalas([{ ...conteudo(l, em), acao: 'desfazer', texto: '', categoria: '', extra: '' }]),
    intencao: (l, pedido, parte, antes) => gravarCasos([{ ...conteudo(l, em), acao: 'intencao', previsto: pedido, parte: String(parte), fechou: '', por: 'pedido', extra: String(antes) }]),
    desistir: l => gravarCasos([{ ...conteudo(l, em), acao: 'desistir', previsto: '', parte: '', fechou: '', por: '', extra: '' }]),
    // depois do motor: casamentos novos, lancamentos que voltaram com outro identificador e os que o banco mudou
    guardar({ novos, religados, reabertos }, porChave) {
      const c = []
      const f = []
      const eram = estado()
      for (const { de, para } of religados) {
        const l = porChave.get(para)
        if (eram.casamentos.some(x => x.chave === de)) c.push({ ...conteudo(l, em), acao: 'religar', previsto: '', parte: '', fechou: '', por: '', extra: de })
        if (eram.explicacoes.some(x => x.chave === de)) f.push({ ...conteudo(l, em), acao: 'religar', texto: '', categoria: '', extra: de })
      }
      for (const r of reabertos) {
        if (eram.casamentos.some(x => x.chave === r.chave)) c.push({ ...conteudo(r, em), acao: 'soltar', previsto: '', parte: '', fechou: '', por: '', extra: '' })
        else f.push({ ...conteudo(r, em), acao: 'soltar', texto: '', categoria: '', extra: '' })
      }
      for (const n of novos) c.push({ ...conteudo(n, em), acao: 'casar', previsto: n.previsto, valor_previsto: String(n.valorPrevisto), parte: String(n.parte), fechou: n.fechou ? 'sim' : '', por: n.por, extra: '' })
      if (c.length) gravarCasos(c)
      if (f.length) gravarFalas(f)
    },
  }
}
