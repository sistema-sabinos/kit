// A leitura da marca de pendencia (rodada 5.118): conta o que nao pode ser texto de verdade e deixa passar o resto.
// Cada teste tem nome "PD<n>:", que e o espera dos mutantes (docs/plans/2026-12-30-rodada-5.118-mutantes/).
// Rodar: node --test --test-reporter=tap .claude/skills/humanizar/scripts/lib/pendencia.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pendencias, camposAbertos } from './pendencia.mjs'

const LF = String.fromCharCode(10)
const trechos = t => pendencias(t).map(p => p.trecho)

test('PD1: a marca da casa, "a confirmar" entre colchetes e o campo de modelo contam, em qualquer caixa', () => {
  for (const marca of ['[PREENCHER]', '[preencher]', '[ PREENCHER ]', '[A PREENCHER]', '[PREENCHER: prazo de garantia]', '[a confirmar]', '[A CONFIRMAR]',
    '[a confirmar com o fornecedor]', '[A DEFINIR]', '[confirmar]', '{{CAMPO}}', '{{ nome do cliente }}']) {
    assert.deepEqual(trechos(`Prazo: ${marca} depois da entrada.`), [marca], marca)
  }
  // cada lugar conta uma vez, na ordem, com a posicao dele; a marca quebrada em duas linhas e uma so
  const t = ['Valor [PREENCHER], prazo [a confirmar].', 'Contato: {{CONTATO}}', 'Garantia: [PREENCHER:', '  em meses]'].join(LF)
  assert.deepEqual(trechos(t), ['[PREENCHER]', '[a confirmar]', '{{CONTATO}}', '[PREENCHER: em meses]'])
  assert.deepEqual(pendencias(t).map(p => p.indice), [6, 25, t.indexOf('{{'), t.lastIndexOf('[')])
})

test('PD2: "XX" conta no lugar de numero: moeda, porcentagem, medida, prazo, data e telefone', () => {
  const casos = ['R$ XX', 'R$ XX,XX', 'R$ X', 'R$xx', 'XX%', 'XX,X %', 'XX cm', 'XXmm', 'XX kg', 'XX g', 'XX ml', 'XX W', 'XX dias', 'XX meses', 'XX unidades', 'XX peças',
    'XX/XX/XXXX', 'XX x XX x XX', 'XXXXX-XXXX']
  for (const caso of casos) assert.deepEqual(trechos(`Vem com ${caso} aqui.`), [caso], caso)
  // dentro da marca da casa, o "XX" nao conta de novo
  assert.deepEqual(trechos('Valor: [PREENCHER: R$ XX]'), ['[PREENCHER: R$ XX]'])
})

test('PD3: texto de verdade passa: tamanho de roupa, seculo, colchete comum, instrucao ao comprador e link', () => {
  assert.equal(trechos('Vem com [PREENCHER] aqui.').length, 1, 'canario: a marca de controle conta')
  const passam = ['Camiseta tamanho XX', 'Tamanhos G GG XG XX', 'Kit camisetas XX G M P', 'Vestido XXG e saia XXL', 'Arte do século XX', 'Livro capítulo XXV', 'Edição XX anos',
    'Calça 501 XX original', 'Serve em TODO tipo de pia', 'Caixa 10x20 cm', '[Kit 3]', '[NOVO] Moedor', 'Entrega [a combinar]', 'Medida [confirmar a medida antes de comprar]',
    'Entrega a confirmar com o cliente', 'Como preencher o formulário', '[Preencher o cadastro](https://exemplo.invalido)', 'Oi {nome}', '']
  for (const t of passam) assert.deepEqual(trechos(t), [], t)
})

test('PD4: dentro de tag so vale o colchete e o campo de modelo, porque imagem embutida pode ter "XX/XX"', () => {
  const tag = '<img alt="[PREENCHER]" src="data:image/png;base64,AA/XX/XX+R$XX">'
  assert.equal(trechos(tag).length, 3, 'canario: a leitura do texto veria o pedaco da imagem')
  assert.deepEqual(camposAbertos(tag).map(p => p.trecho), ['[PREENCHER]'])
  assert.deepEqual(camposAbertos('<a href="{{LINK}}">').map(p => [p.trecho, p.indice]), [['{{LINK}}', 9]])
})
