#!/usr/bin/env node
/**
 * A porta de entrada do /trafego: lê a régua do negócio e o extrato da conta,
 * chama o método e escreve o quadro em JSON e em texto.
 *
 * O texto sai de cálculo, sempre. Nenhum modelo escreve número aqui: sem
 * evidência, não vira frase.
 *
 * Uso:
 *   node regua.mjs --dados dados/trafego/conta-2026-09-18.json --regua _contexto/trafego.md
 *   node regua.mjs --dados ... --regua ... --json      (só o JSON, pra outra ferramenta ler)
 *   node regua.mjs --dados ... --ata <arquivo>         (a ata; sem ela, dados/trafego/decisoes.jsonl)
 */
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { METODO, quadroDe } from './faixas.mjs';
import { ARQUIVO_ATA, aumentosEmEspera, conferirTextoCru, dataLocal, lerAta, reavaliacoes, textoDaReavaliacao } from './ata.mjs';

// Dinheiro da régua. A regra é a do `centavos`, no caixa/scripts/lib/dinheiro.mjs:
// ponto de milhar, vírgula no centavo, "R$" na frente e "mil" no fim. Está escrita
// aqui porque uma skill não importa de outra. Uma diferença: ponto fora do lugar do
// milhar (1.50.00) volta sem leitura, porque adivinhar aqui pausa anúncio bom.
function emReais(texto) {
  const [, valor, mil] = texto.replace(/^R\$/i, '').replace(/\s/g, '').match(/^(.*?)(mil)?$/i);
  const m = valor.match(/^([1-9]\d{0,2}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/) ?? valor.match(/^(\d+)\.(\d{1,2})$/);
  return m && Number(`${m[1].replace(/\./g, '')}.${m[2] ?? 0}`) * (mil ? 1000 : 1);
}

// Fração e retorno não têm milhar: ponto e vírgula são decimal.
function decimal(texto) {
  const m = texto.match(/^(\d+)(?:[.,](\d+))?\s*(%?)$/);
  return m && { valor: Number(`${m[1]}.${m[2] ?? 0}`), porcento: m[3] === '%' };
}

// Cobertura é parte do todo, de 0 a 1. O sinal de % resolve a dúvida; 90 sem ele
// pode ser 90% ou 0,9 mal digitado, então é recusado.
function parteDoTodo(texto) {
  const d = decimal(texto);
  if (!d || (d.porcento ? d.valor < 1 || d.valor > 100 : d.valor > 1)) return null;
  return d.porcento ? d.valor / 100 : d.valor;
}

// margem_minima é retorno (1 dividido pela margem), e 2.5 é valor normal. Dez é onde
// as duas leituras se cruzam: margem de 10% dá retorno 10. Acima disso pode ser a conta de
// quem tem margem menor ou a margem digitada no lugar dela, então a régua pede a margem com
// o sinal e faz a conta: 8% dá 12,5.
function retornoMinimo(texto) {
  const d = decimal(texto);
  if (!d || (d.porcento ? d.valor < 1 || d.valor > 100 : d.valor > 10)) return null;
  return d.porcento ? 100 / d.valor : d.valor;
}

const NUMERICOS = new Map([
  ['ticket', { ler: emReais, esperava: 'um valor em reais, como 60, 1500, 1.500 ou 1.500,00' }],
  ['cobertura', { ler: parteDoTodo, esperava: 'uma parte de 0 a 1, como 0,87, ou a porcentagem com o sinal, como 87%' }],
  ['margem_minima', { ler: retornoMinimo, esperava: 'quantos reais precisam voltar de cada real de anúncio, de 0 a 10, ou a margem com o sinal, como 8%, que a régua faz a conta. A conta é 1 dividido pela margem: margem de 40% dá 2,5. Sem piso próprio, 0' }],
]);

/** Lê o bloco ```regua``` do markdown. O texto em volta é pra pessoa, e se ignora. */
export function lerRegua(texto) {
  const m = String(texto).match(/```regua\s*\n([\s\S]*?)```/);
  if (!m) {
    throw new Error('não achei o bloco `regua` no arquivo.\nO arquivo precisa de um bloco de código marcado como regua, com ticket e objetivo dentro. O modelo está em referencias/regua-exemplo.md.');
  }
  const r = { contas: [] };
  for (const linha of m[1].split('\n')) {
    const par = linha.match(/^\s*([a-z_]+)\s*:\s*(.+?)\s*$/i);
    if (!par) continue;
    const [, chave, valor] = par;
    if (chave === 'contas') r.contas = valor.split(',').map((x) => x.trim()).filter(Boolean);
    else if (NUMERICOS.has(chave)) {
      const { ler, esperava } = NUMERICOS.get(chave);
      r[chave] = ler(valor);
      if (r[chave] === null) throw new Error(`não entendi a linha \`${chave}: ${valor}\` da régua.\nEsperava ${esperava}. Corrija essa linha em _contexto/trafego.md e rode de novo.`);
    } else r[chave] = valor;
  }
  if (!(r.ticket > 0)) {
    throw new Error('a régua está sem `ticket`.\nSem saber quanto vale um resultado não existe corte: o ticket é a régua de tudo. Rode /trafego e responda a entrevista.');
  }
  r.objetivo = r.objetivo ?? 'compra';
  r.perfil = r.perfil ?? 'low_ticket';
  r.margem_minima = r.margem_minima ?? 0;
  r.origem_do_resultado = r.origem_do_resultado ?? 'meta';
  return r;
}

/**
 * A trava 6 da spec: a régua só olha conta declarada. A conta vem no topo do
 * extrato, num campo só, e é ela que se compara com a linha `contas`.
 *
 * Conta de fora recusa, porque julgar a conta de um negócio com a régua de
 * outro erra o ticket, o piso e o corte de uma vez, e responder errado é pior
 * que não responder. Lista vazia na régua segue com aviso, senão quem ainda não
 * preencheu o campo fica travado sem motivo. Extrato sem o campo `conta`
 * também segue com aviso: sem os dois lados não existe comparação pra fazer.
 */
export function conferirConta(entrada, regua) {
  const declaradas = (regua.contas ?? []).map((x) => String(x).trim()).filter(Boolean);
  const doExtrato = String(entrada?.conta ?? '').trim();
  if (!declaradas.length) {
    return { ok: true, conferida: false, aviso: 'a régua está sem a linha `contas` preenchida, então a conta do extrato não foi conferida. Preencha `contas` em _contexto/trafego.md pra travar a régua nas contas deste negócio.' };
  }
  if (!doExtrato) {
    return { ok: true, conferida: false, aviso: 'o extrato está sem o campo `conta` no topo, então não deu pra conferir se ele é deste negócio. Acrescente `"conta": "<id>"` no JSON do extrato.' };
  }
  if (!declaradas.includes(doExtrato)) {
    return { ok: false, conferida: true, erro: `o extrato é da conta ${doExtrato}, e a régua declara ${declaradas.join(', ')}.\nA régua de um negócio erra o ticket, o piso e o corte quando aplicada na conta de outro, então nada foi julgado aqui.\nConfira o arquivo do extrato, ou acrescente esta conta na linha \`contas\` de _contexto/trafego.md se ela for deste negócio.` };
  }
  return { ok: true, conferida: true, aviso: null };
}

/**
 * A mesma armadilha do ticket, na outra porta. O JavaScript lê o texto "1.500" como
 * um e meio, e uma receita dessas derruba anúncio que vende. Número simples entre
 * aspas passa, porque é assim que a Meta devolve o gasto ("5339.5").
 */
export function conferirNumeros(entrada) {
  const simples = /^(?![1-9]\d{0,2}\.\d{3}$)\d+(\.\d+)?$/;
  for (const a of entrada?.anuncios ?? []) {
    const { gasto, gasto_ontem, resultados, receita, orcamento_dia_campanha, orcamento_dia_conjunto, semana } = a;
    const campos = { gasto, gasto_ontem, resultados, receita, orcamento_dia_campanha, orcamento_dia_conjunto,
      'semana.gasto': semana?.gasto, 'semana.resultados': semana?.resultados, 'semana.receita': semana?.receita };
    for (const [campo, valor] of Object.entries(campos)) {
      if (typeof valor === 'string' && !simples.test(valor)) {
        throw new Error(`o extrato traz ${campo} "${valor}" no anúncio ${a.nome ?? a.id}, e a régua leria outro número.\nNo extrato, número vai sem aspas, sem símbolo e sem ponto de milhar: mil e quinhentos é 1500. Campo que a leitura não trouxe fica fora.`);
      }
    }
  }
}

const brl = (n) => `R$ ${Number(n || 0).toFixed(2).replace('.', ',')}`;
// Reais inteiros, com ponto no milhar: o dinheiro queimado já sai arredondado.
const reais = (n) => `R$ ${String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
// A ordem em que o SKILL.md manda ler.
const ORDEM = ['CRITICO', 'PASSE', 'AVISO', 'RONDA'];

/** O quadro em texto, pronto pra skill ler em voz alta. */
export function textoDoQuadro(resultado, regua) {
  // 5.103 (D11): a decisão da ata que venceu abre o quadro, antes até dos avisos.
  const linhas = [...textoDaReavaliacao(resultado.reavaliar)];
  for (const a of resultado.alertas) linhas.push(`AVISO: ${a}`, '');

  const gasto = resultado.quadro.reduce((s, x) => s + x.gasto, 0);
  const res = resultado.quadro.reduce((s, x) => s + x.resultados, 0);
  linhas.push(`Quadro de ${resultado.quadro.length} anúncio(s): ${brl(gasto)} em jogo, ${res} resultado(s).`);
  linhas.push(`Ticket ${brl(regua.ticket)} · corta abaixo de ${resultado.empate.piso.toFixed(2)} · aprova acima de ${resultado.empate.aprova.toFixed(2)}${resultado.empate.origem === 'meta' ? ' (estimado: o resultado vem da própria plataforma)' : ''}`);
  linhas.push('');

  // O CRITICO sai na ordem da fila (quem mais queima dinheiro primeiro), com o
  // valor na frente do motivo; as outras faixas, na ordem do extrato. O PASSE leva
  // também o quanto subir, que é número e só pode sair daqui.
  const naFila = new Map((resultado.fila_critica ?? []).map((id, i) => [id, i]));
  for (const faixa of ORDEM) {
    const nesta = resultado.quadro.filter((x) => x.faixa === faixa);
    if (!nesta.length) continue;
    linhas.push(`${faixa} (${nesta.length})`);
    if (faixa === 'CRITICO') {
      nesta.sort((x, y) => (naFila.get(x.id) ?? 0) - (naFila.get(y.id) ?? 0));
      for (const x of nesta) linhas.push(`  ${x.nome}: ${reais(x.queimado)} sem retorno. ${x.motivo}`);
    } else {
      for (const x of nesta) linhas.push(`  ${x.nome}: ${x.motivo}${faixa === 'PASSE' ? `. O que fazer: ${x.acao}.` : ''}`);
    }
    linhas.push('');
  }

  const cortes = resultado.quadro.filter((x) => x.faixa === 'CRITICO');
  if (resultado.teto_batido) {
    linhas.push('Nenhuma ação proposta nesta rodada: confira o ticket primeiro.');
  } else if (cortes.length) {
    linhas.push(`Proposta: pausar ${cortes.length} anúncio(s) acima. Nada acontece na conta sem o seu "pode ir".`);
    if (['leads', 'local'].includes(regua.perfil)) linhas.push(`Origem da régua: os limites do perfil ${regua.perfil} são dedução do método, ainda sem medição própria nem de terceiro por trás (referencias/metodo.md). Pese isso antes do "pode ir".`);
  } else if (resultado.cego_por_orcamento) {
    // A frase de tranquilidade some quando a regra que corta está desligada:
    // ela passaria uma segurança que o dado não sustenta.
    linhas.push('A régua está sem o orçamento da campanha e não julgou retorno nesta rodada. Nenhum corte foi proposto, e isso cobre só o que ela conseguiu enxergar: confira a lista de RONDA acima com os próprios olhos.');
  } else {
    linhas.push('Nada a cortar nesta rodada.');
  }
  return linhas.join('\n').trim();
}

function arg(nome) {
  const i = process.argv.indexOf(`--${nome}`);
  return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null;
}

// `fileURLToPath`, nunca `.pathname`: no Windows o pathname volta com barra
// sobrando (`/E:/...`) e a comparação nunca casa. Lição registrada no licoes.md.
// Compara os caminhos reais: chamado por junção ou link (a ponte .agents/skills), o argv vem
// com o atalho e o import.meta.url já resolvido, e a comparação crua dava falso calado.
function chamadoDireto() {
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]); } catch { return false; }
}

const ehCLI = chamadoDireto();
if (ehCLI) {
  try {
    const caminhoRegua = arg('regua') ?? '_contexto/trafego.md';
    const caminhoDados = arg('dados');
    if (!caminhoDados) throw new Error('falta --dados com o caminho do extrato da conta em JSON.');
    const regua = lerRegua(readFileSync(caminhoRegua, 'utf8'));
    const texto = readFileSync(caminhoDados, 'utf8');
    conferirTextoCru(texto);
    const entrada = JSON.parse(texto);
    const conferencia = conferirConta(entrada, regua);
    if (!conferencia.ok) throw new Error(conferencia.erro);
    conferirNumeros(entrada);
    const avisosDaAta = [];
    const ata = lerAta(arg('ata') ?? ARQUIVO_ATA, { log: (m) => avisosDaAta.push(m) });
    const aumentos = aumentosEmEspera(ata, entrada.hoje ?? dataLocal(), METODO.passe.espera_dias[0]);
    const resultado = quadroDe(entrada, regua, { aumentos });
    if (conferencia.aviso) resultado.alertas.unshift(conferencia.aviso);
    resultado.alertas.push(...avisosDaAta);
    resultado.reavaliar = reavaliacoes(ata, entrada);
    console.log(process.argv.includes('--json')
      ? JSON.stringify(resultado, null, 2)
      : textoDoQuadro(resultado, regua));
  } catch (e) {
    console.error(`\n${e.message}\n`);
    process.exit(1);
  }
}
