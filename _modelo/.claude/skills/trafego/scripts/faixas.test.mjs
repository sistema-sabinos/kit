// Testes do método do /trafego. Aritmética pura, sem rede e sem arquivo.
// Rodar: node --test _modelo/.claude/skills/trafego/scripts/faixas.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faixaDoAnuncio, METODO, empateDe, PERFIS, ticketDeContato, receitaDoAnuncio, nomeDoResultado, quadroDe, diaMenos } from './faixas.mjs';

const ctxBase = {
  ticket: 40,
  empate: { piso: 1, aprova: 1.3 },
  metodo: METODO,
  nome_resultado: 'venda',
  fatia: 120,
};

test('gastou 1 ticket sem nenhum resultado, cai na hora', () => {
  const v = faixaDoAnuncio({ id: 'a', gasto: 44.12, resultados: 0, receita: 0 }, ctxBase);
  assert.equal(v.faixa, 'CRITICO');
  assert.equal(v.acao, 'pausar');
  assert.match(v.motivo, /sem nenhuma venda/);
});

test('gastou menos de 1 ticket, ninguém julga quem ainda não falou', () => {
  const v = faixaDoAnuncio({ id: 'a', gasto: 12, resultados: 0, receita: 0 }, ctxBase);
  assert.equal(v.faixa, 'RONDA');
  assert.equal(v.acao, 'deixar rodar');
});

test('5 resultados acima do meio da faixa viram PASSE', () => {
  const v = faixaDoAnuncio({ id: 'a', gasto: 100, resultados: 5, receita: 200 }, ctxBase);
  assert.equal(v.faixa, 'PASSE');
  assert.match(v.acao, /^subir a verba da campanha/);
});

test('retorno 0,7948 sobre 3 resultados não condena: pouco volume é variância', () => {
  const ctx = { ...ctxBase, fatia: 120, empate: { piso: 1, aprova: 1.3 } };
  const v = faixaDoAnuncio({ id: 'a', gasto: 100, resultados: 3, receita: 79.48 }, ctx);
  assert.equal(v.faixa, 'RONDA');
  assert.equal(v.protegido_por, 'volume');
  assert.match(v.motivo, /pouco volume/);
});

test('retorno de 7 dias acima do piso segura o corte de um dia magro', () => {
  const ctx = { ...ctxBase, fatia: 120 };
  const anuncio = { id: 'a', gasto: 100, resultados: 5, receita: 50,
    semana: { gasto: 400, resultados: 20, receita: 1004 } };
  const v = faixaDoAnuncio(anuncio, ctx);
  assert.equal(v.faixa, 'RONDA');
  assert.equal(v.protegido_por, 'janela');
  assert.match(v.motivo, /2,51|2\.51/);
});

// A semana precisa estar ACIMA do piso pra que o teste prove alguma coisa: com
// receita 150 sobre gasto 100 o retorno da semana é 1,5, e o que segura o corte
// é só a checagem de resultados maiores que zero. Com receita zero o teste
// passaria mesmo se essa checagem fosse deletada, e provaria nada.
test('sem resultado nenhum na semana, a proteção da janela não salva', () => {
  const ctx = { ...ctxBase, fatia: 120 };
  const anuncio = { id: 'a', gasto: 100, resultados: 5, receita: 50,
    semana: { gasto: 100, resultados: 0, receita: 150 } };
  const v = faixaDoAnuncio(anuncio, ctx);
  assert.equal(v.faixa, 'CRITICO');
});

// Caso real da operação de referência: três anúncios pausados com R$ 62, R$ 59 e
// R$ 56 num negócio onde uma venda custa R$ 319. Nenhum tinha sido reprovado pelo
// mercado; todos foram sufocados por uma campanha que concentrou verba em outro
// conjunto. A ordem das regras precisa segurar isso sozinha.
test('R$ 62 gastos num ticket de R$ 319 não caem: ainda não gastou o que vale um resultado', () => {
  const ctx = { ...ctxBase, ticket: 319, fatia: 120 };
  const v = faixaDoAnuncio({ id: 'a', gasto: 62, resultados: 0, receita: 0 }, ctx);
  assert.equal(v.faixa, 'RONDA');
  assert.match(v.motivo, /menos de 1 ticket/);
});

test('metade da fatia abaixo do piso com 5 resultados cai', () => {
  const ctx = { ...ctxBase, fatia: 120 };
  const v = faixaDoAnuncio({ id: 'a', gasto: 100, resultados: 5, receita: 50 }, ctx);
  assert.equal(v.faixa, 'CRITICO');
  assert.match(v.motivo, /abaixo do piso/);
});

test('sem checkout o piso é 1,00 e a aprovação sobe pra 1,30', () => {
  const e = empateDe({ origem: 'meta' });
  assert.equal(e.piso, 1);
  assert.equal(e.aprova, 1.3);
});

test('cobertura de 35% derruba o piso e o mesmo anúncio deixa de ser CRITICO', () => {
  const e = empateDe({ origem: 'checkout', cobertura: 0.35 });
  assert.equal(e.piso, 0.35);
  assert.ok(Math.abs(e.aprova - 0.675) < 1e-9);
  const ctx = { ...ctxBase, fatia: 120, empate: e };
  const v = faixaDoAnuncio({ id: 'a', gasto: 100, resultados: 5, receita: 50 }, ctx);
  assert.equal(v.faixa, 'RONDA');
});

test('margem declarada acima da cobertura vira o piso, e a aprovação nunca fica abaixo do piso', () => {
  const e = empateDe({ origem: 'checkout', cobertura: 0.35, margem_declarada: 1.3 });
  assert.equal(e.piso, 1.3);
  assert.ok(e.aprova >= e.piso);
});

// A margem mínima é o empate do negócio, e a fórmula de mercado é 1 dividido
// pela margem de contribuição: margem de 50% empata em 2,00 e margem de 30%
// empata em 3,33. Quem preenche o campo direito passa de 1,30 quase sempre, e
// com o 1,30 como número absoluto o piso alcançava a aprovação e a régua mandava
// botar verba num anúncio de lucro zero.
test('margem declarada de 1,30 não aprova anúncio no empate: a aprovação é múltiplo do piso', () => {
  const e = empateDe({ origem: 'meta', margem_declarada: 1.3 });
  assert.equal(e.piso, 1.3);
  assert.ok(e.aprova > e.piso, `aprova ${e.aprova} precisa ficar acima do piso ${e.piso}`);
  assert.ok(Math.abs(e.aprova - 1.69) < 1e-9, `aprova deu ${e.aprova}`);
});

test('margem declarada de 2,00 leva o piso a 2,00 e a aprovação a 2,60', () => {
  const e = empateDe({ origem: 'meta', margem_declarada: 2.0 });
  assert.equal(e.piso, 2);
  assert.ok(Math.abs(e.aprova - 2.6) < 1e-9, `aprova deu ${e.aprova}`);
});

// A invariante que impede o defeito de voltar por outra porta. Varre a margem de
// 0 a 5 de 0,1 em 0,1 nos quatro caminhos que o empate tem.
test('a aprovação fica estritamente acima do piso em toda margem de 0 a 5', () => {
  const caminhos = [
    { origem: 'meta', cobertura: null },
    { origem: 'meta', cobertura: 0.87 },
    { origem: 'checkout', cobertura: null },
    { origem: 'checkout', cobertura: 0 },
    { origem: 'checkout', cobertura: 0.35 },
    { origem: 'checkout', cobertura: 0.87 },
    { origem: 'checkout', cobertura: 0.999 },
    { origem: 'checkout', cobertura: 1 },
  ];
  let conferidos = 0;
  for (let i = 0; i <= 50; i += 1) {
    const margem_declarada = i / 10;
    for (const c of caminhos) {
      const e = empateDe({ ...c, margem_declarada });
      assert.ok(e.aprova > e.piso,
        `${c.origem} cobertura ${c.cobertura} margem ${margem_declarada}: aprova ${e.aprova} não ficou acima do piso ${e.piso}`);
      conferidos += 1;
    }
  }
  // A varredura precisa ter rodado de verdade: um laço que não entra passa calado.
  assert.equal(conferidos, 51 * caminhos.length);
});

test('anúncio exatamente no empate declarado não vira PASSE', () => {
  const e = empateDe({ origem: 'meta', margem_declarada: 1.3 });
  const v = faixaDoAnuncio({ id: 'a', gasto: 600, resultados: 13, receita: 780 },
    { ...ctxBase, empate: e, fatia: 800 });
  assert.notEqual(v.faixa, 'PASSE');
  assert.doesNotMatch(v.acao, /verba/);
});

test('CTR caindo 20% com CPM estável é criativo cansando', () => {
  const a = { id: 'a', gasto: 100, resultados: 3, receita: 400,
    ctr: 0.8, ctr_base: 1.0, cpm: 30, cpm_base: 31 };
  const v = faixaDoAnuncio(a, { ...ctxBase, fatia: 400 });
  assert.equal(v.faixa, 'AVISO');
  assert.match(v.acao, /ângulo novo/);
});

test('CTR caindo menos que o limite não vira Aviso', () => {
  const a = { id: 'a', gasto: 100, resultados: 3, receita: 400,
    ctr: 0.9, ctr_base: 1.0, cpm: 30, cpm_base: 31 };
  const v = faixaDoAnuncio(a, { ...ctxBase, fatia: 400 });
  assert.notEqual(v.faixa, 'AVISO');
});

test('frequência acima de 3 em negócio local é saturação', () => {
  const a = { id: 'a', gasto: 100, resultados: 3, receita: 400, frequencia: 3.4 };
  const v = faixaDoAnuncio(a, { ...ctxBase, fatia: 400, perfil: 'local' });
  assert.equal(v.faixa, 'AVISO');
  assert.match(v.motivo, /frequência/);
});

test('frequência alta fora do negócio local não vira Aviso', () => {
  const a = { id: 'a', gasto: 100, resultados: 3, receita: 400, frequencia: 3.4 };
  const v = faixaDoAnuncio(a, { ...ctxBase, fatia: 400, perfil: 'low_ticket' });
  assert.notEqual(v.faixa, 'AVISO');
});

test('um contato vale o que ele traz, e isso é conta e não chute', () => {
  // De cada 10 contatos, 2 viram cliente. Cada um paga 5000. 20% pode ir pra anúncio.
  assert.equal(ticketDeContato({ fecham_em_10: 2, valor_do_cliente: 5000, fatia_pro_anuncio: 0.2 }), 200);
});

test('consultório: 3 de 10 fecham, paciente paga 800, 25% pro anúncio', () => {
  assert.equal(ticketDeContato({ fecham_em_10: 3, valor_do_cliente: 800, fatia_pro_anuncio: 0.25 }), 60);
});

test('10 conversas com ticket 60 viram receita de 600', () => {
  const r = receitaDoAnuncio({ resultados: 10, receita: 0 }, { objetivo: 'conversa', ticket: 60 });
  assert.equal(r, 600);
});

test('em compra, a receita informada manda, e o ticket só entra quando ela falta', () => {
  assert.equal(receitaDoAnuncio({ resultados: 2, receita: 700 }, { objetivo: 'compra', ticket: 319 }), 700);
  assert.equal(receitaDoAnuncio({ resultados: 2, receita: 0 }, { objetivo: 'compra', ticket: 319 }), 638);
});

// Sem este caso, a regra mais importante do método fica sem prova: os outros
// testes passariam igual se a checagem de objetivo sumisse da função, porque
// nenhum deles tem receita informada FORA de compra.
test('fora de compra, a receita informada é ignorada e vale o sintético', () => {
  assert.equal(receitaDoAnuncio({ resultados: 5, receita: 900 }, { objetivo: 'lead', ticket: 60 }), 300);
  assert.equal(receitaDoAnuncio({ resultados: 5, receita: 900 }, { objetivo: 'conversa', ticket: 60 }), 300);
});

test('cada perfil traz a estrutura de teste e quanto esperar até o Passe', () => {
  assert.equal(PERFIS.alto_ticket.estrutura, '1-5-1');
  assert.equal(PERFIS.low_ticket.dias_ate_passe, 3);
  assert.equal(PERFIS.leads.estrutura, '1-3-1');
  assert.equal(PERFIS.leads.dias_ate_passe, 10);
  assert.equal(PERFIS.local.estrutura, '1-1-2');
  // Nenhum perfil declara piso de gasto: a ordem das regras já segura quem
  // gastou menos de um ticket.
  for (const p of Object.values(PERFIS)) assert.equal('piso_de_gasto_tickets' in p, false);
});

test('o nome do resultado acompanha o objetivo, no singular e no plural', () => {
  assert.equal(nomeDoResultado('conversa', 1), 'conversa');
  assert.equal(nomeDoResultado('lead', 3), 'leads');
  assert.equal(nomeDoResultado('compra', 1), 'venda');
});

const reguaLocal = { objetivo: 'conversa', perfil: 'local', ticket: 60, margem_minima: 0, origem_do_resultado: 'meta' };

function extrato(anuncios, extras = {}) {
  return { conta: '1', de: '2026-09-18', ate: '2026-09-18', resultado_ate: '2026-09-18',
    gasto_lido_em: '2026-09-18T09:00:00-03:00', hoje: '2026-09-18', anuncios, ...extras };
}

test('o quadro classifica cada anúncio e devolve o empate usado', () => {
  const r = quadroDe(extrato([
    { id: 'a', nome: 'dentista-01', gasto: 70, resultados: 0, campanha: 'c1', orcamento_dia_campanha: 90, ativo: true },
    { id: 'b', nome: 'dentista-02', gasto: 20, resultados: 0, campanha: 'c1', orcamento_dia_campanha: 90, ativo: true },
  ]), reguaLocal);
  assert.equal(r.quadro.length, 2);
  assert.equal(r.quadro[0].faixa, 'CRITICO');
  assert.equal(r.quadro[1].faixa, 'RONDA');
  assert.equal(r.empate.piso, 1);
  assert.equal(r.teto_batido, false);
});

test('resultado que para em ontem não propõe corte nenhum', () => {
  const r = quadroDe(extrato([{ id: 'a', gasto: 70, resultados: 0 }], { resultado_ate: '2026-09-17' }), reguaLocal);
  assert.equal(r.frescor.parado, true);
  assert.equal(r.quadro.filter((x) => x.faixa === 'CRITICO').length, 0);
  assert.match(r.alertas.join(' '), /param em 2026-09-17/);
});

test('onze cortes numa rodada viram alerta de régua errada, e não lista', () => {
  const muitos = Array.from({ length: 11 }, (_, i) => ({ id: `a${i}`, gasto: 70, resultados: 0 }));
  const r = quadroDe(extrato(muitos), reguaLocal);
  assert.equal(r.teto_batido, true);
  assert.match(r.alertas.join(' '), /régua/);
  assert.match(r.alertas.join(' '), /11 anúncios/);
  assert.equal(r.quadro.filter((x) => x.faixa === 'CRITICO').length, 0);
  assert.equal(r.quadro.filter((x) => x.acao === 'pausar').length, 0);
  assert.equal(r.quadro.filter((x) => x.protegido_por === 'teto').length, 11);
});

// O fixture precisa CHEGAR no bloco de frequência pra provar alguma coisa. Um
// anúncio que já caiu no corte por ticket sem resultado sai da função muito
// antes, e o teste passaria igual se a leitura de frequência sumisse do quadro.
test('frequência alta vira Aviso pelo quadro, e a ausência do campo não vira', () => {
  const r = quadroDe(extrato([
    { id: 'a', nome: 'saturado', gasto: 100, resultados: 3, frequencia: 3.4 },
    { id: 'b', nome: 'sem-o-campo', gasto: 100, resultados: 3 },
  ]), reguaLocal);
  assert.equal(r.quadro[0].faixa, 'AVISO');
  assert.equal(r.quadro[1].faixa, 'RONDA');
});

// Campanha de R$ 360 com 3 anúncios ativos e 1 pausado. A fatia de cada ativo é
// 120, e metade dela é 60: quem gastou 55 ainda não chegou lá. Se o pausado
// entrasse na conta, a fatia cairia pra 90, metade 45, e o anúncio seria cortado
// por engano. É esse engano que o teste existe pra pegar.
test('anúncio pausado não entra na conta da fatia', () => {
  const r = quadroDe(extrato([
    { id: 'a', nome: 'no-limite', gasto: 55, resultados: 5, campanha: 'c1', orcamento_dia_campanha: 360, ativo: true },
    { id: 'b', gasto: 5, resultados: 0, campanha: 'c1', orcamento_dia_campanha: 360, ativo: true },
    { id: 'c', gasto: 5, resultados: 0, campanha: 'c1', orcamento_dia_campanha: 360, ativo: true },
    { id: 'd', gasto: 5, resultados: 0, campanha: 'c1', orcamento_dia_campanha: 360, ativo: false },
  ]), { ...reguaLocal, ticket: 10 });
  assert.equal(r.quadro[0].faixa, 'RONDA');
});

test('dez cortes ainda não batem o teto, e onze batem', () => {
  const dez = Array.from({ length: 10 }, (_, i) => ({ id: `a${i}`, gasto: 70, resultados: 0 }));
  assert.equal(quadroDe(extrato(dez), reguaLocal).teto_batido, false);
});

test('a fatia sai do orçamento da campanha dividido pelos anúncios ativos dela', () => {
  // Três anúncios ativos na mesma campanha de R$ 360 por dia: a fatia de cada um
  // é R$ 120, e metade dela é R$ 60. O primeiro já gastou R$ 100 e trouxe 5
  // conversas, que a ticket 10 valem R$ 50: retorno 0,5, abaixo do piso 1.
  const r = quadroDe(extrato([
    { id: 'a', gasto: 100, resultados: 5, campanha: 'c1', orcamento_dia_campanha: 360, ativo: true },
    { id: 'b', gasto: 10, resultados: 1, campanha: 'c1', orcamento_dia_campanha: 360, ativo: true },
    { id: 'c', gasto: 10, resultados: 1, campanha: 'c1', orcamento_dia_campanha: 360, ativo: true },
  ]), { ...reguaLocal, ticket: 10 });
  assert.equal(r.quadro[0].faixa, 'CRITICO');
  assert.match(r.quadro[0].motivo, /abaixo do piso/);
});

// Sem `orcamento_dia_campanha` a fatia vira zero e o guarda `fatia > 0` desliga
// o único corte por retorno que existe. R$ 5.000 gastos, R$ 1.000 de volta e 50
// vendas caíam em RONDA com o motivo "ainda não provou nem reprovou". A régua
// continua sem julgar por retorno nesse caso, e passa a dizer isso em voz alta.
const reguaCompra = { objetivo: 'compra', perfil: 'low_ticket', ticket: 40, margem_minima: 0, origem_do_resultado: 'meta' };

test('anúncio sem orçamento da campanha perde a regra de corte por retorno, e o quadro avisa', () => {
  const r = quadroDe(extrato([
    { id: 'b1', nome: 'queimando', gasto: 5000, resultados: 50, receita: 1000, ativo: true },
  ]), reguaCompra);
  assert.equal(r.cego_por_orcamento, true);
  assert.match(r.alertas.join(' '), /orcamento_dia_campanha/);
  assert.match(r.alertas.join(' '), /corte por retorno/);
});

test('com o orçamento presente o mesmo anúncio cai, e o aviso de cegueira não aparece', () => {
  const r = quadroDe(extrato([
    { id: 'b1', nome: 'queimando', gasto: 5000, resultados: 50, receita: 1000, campanha: 'c1', orcamento_dia_campanha: 6000, ativo: true },
  ]), reguaCompra);
  // Teste negativo: a saída precisa vir cheia, senão o "não apareceu" não prova nada.
  assert.equal(r.quadro.length, 1);
  assert.equal(r.quadro[0].faixa, 'CRITICO');
  assert.equal(r.cego_por_orcamento, false);
  assert.doesNotMatch(r.alertas.join(' '), /orcamento_dia_campanha/);
});

// Quem já foi decidido pelas duas primeiras regras não perdeu nada com a fatia
// zerada: o corte por 1 ticket sem resultado e a RONDA de quem gastou menos de
// um ticket não olham a fatia. Contar esses no alerta seria alarme falso.
test('anúncio decidido antes da fatia não conta como cego', () => {
  const r = quadroDe(extrato([
    { id: 'x', nome: 'sem-resultado', gasto: 500, resultados: 0, ativo: true },
    { id: 'y', nome: 'novinho', gasto: 10, resultados: 0, ativo: true },
  ]), reguaCompra);
  assert.equal(r.quadro[0].faixa, 'CRITICO');
  assert.equal(r.quadro[1].faixa, 'RONDA');
  assert.equal(r.cego_por_orcamento, false);
});

test('anúncio já pausado aparece no quadro e nunca recebe proposta de pausa', () => {
  const r = quadroDe(extrato([
    { id: 'a', nome: 'antigo', gasto: 70, resultados: 0, ativo: false },
  ]), reguaLocal);
  assert.equal(r.quadro[0].faixa, 'RONDA');
  assert.equal(r.quadro[0].protegido_por, 'ja_pausado');
  assert.equal(r.teto_batido, false);
});

// 5.102 (bloco C, D21 a D24): o extrato do conector oficial da Meta, o portão do
// rastreio e a fila do dinheiro queimado. Cada teste usa um estado só do pixel,
// pra cada mutante da rodada cair num teste só.
const HOJE = '2026-12-15';
function extratoConector(anuncios, extras = {}) {
  return { conta: '1', fonte: 'conector', de: HOJE, ate: HOJE, hoje: HOJE, resultado_ate: HOJE,
    gasto_lido_em: HOJE, anuncios, ...extras };
}
// Os 9 dias antes de `lido_em`, do mais velho ao mais novo: os 7 de antes e os 2 últimos completos.
function serie(lido_em, contagens) {
  assert.equal(contagens.length, 9);
  const s = {};
  contagens.forEach((n, i) => { s[diaMenos(lido_em, 9 - i)] = n; });
  return s;
}
function rastreio(eventos, lido_em = HOJE) {
  const por = {};
  for (const [nome, contagens] of Object.entries(eventos)) por[nome] = serie(lido_em, contagens);
  return { lido_em, evento_resultado: 'Purchase', eventos: por };
}
const SAO = { PageView: [40, 40, 40, 40, 40, 40, 40, 40, 40], Purchase: [1, 0, 2, 1, 0, 1, 1, 1, 1] };
const SEM_RESULTADO = { PageView: [40, 40, 40, 40, 40, 40, 40, 40, 40], Purchase: [1, 0, 1, 0, 0, 1, 0, 0, 0] };
// 70 gastos sem venda num ticket de 40: CRITICO pela primeira regra.
const QUEIMANDO = { id: 'q', nome: 'queimando', gasto: 70, resultados: 0, ativo: true };
const criticos = (r) => r.quadro.filter((x) => x.faixa === 'CRITICO').length;

test('diaMenos conta no calendário, virando mês e ano', () => {
  assert.equal(diaMenos('2026-12-15', 1), '2026-12-14');
  assert.equal(diaMenos('2026-03-01', 1), '2026-02-28');
  assert.equal(diaMenos('2027-01-02', 9), '2026-12-24');
});

test('portão do rastreio: pixel são no conector deixa o corte seguir', () => {
  const r = quadroDe(extratoConector([QUEIMANDO], { rastreio: rastreio(SAO) }), reguaCompra);
  assert.equal(r.quadro.length, 1);
  assert.equal(r.quadro[0].faixa, 'CRITICO');
  assert.doesNotMatch(r.alertas.join(' '), /pixel|rastreio/);
});

test('portão do rastreio: pixel parado rebaixa todo CRITICO e avisa', () => {
  const parado = rastreio({ PageView: [40, 40, 40, 40, 40, 40, 40, 0, 0], Purchase: [0, 0, 0, 0, 0, 0, 0, 0, 0] });
  const r = quadroDe(extratoConector([QUEIMANDO], { rastreio: parado }), reguaCompra);
  assert.equal(r.quadro[0].faixa, 'RONDA');
  assert.equal(r.quadro[0].protegido_por, 'rastreio');
  assert.match(r.quadro[0].motivo, /pixel parou/);
  assert.match(r.alertas.join(' '), /o pixel parou de mandar evento/);
  // O dia de `lido_em` ainda corre e fica fora: evento só nele é pixel parado nos 2 dias completos.
  const soHoje = rastreio({ PageView: [0, 0, 0, 0, 0, 0, 0, 0, 0] });
  soHoje.eventos.PageView[HOJE] = 500;
  const h = quadroDe(extratoConector([QUEIMANDO], { rastreio: soHoje }), reguaCompra);
  assert.equal(h.quadro[0].protegido_por, 'rastreio');
  assert.match(h.alertas.join(' '), /o pixel parou de mandar evento/);
});

test('portão do rastreio: evento de compra sumido com o resto do pixel chegando rebaixa e diz o nome', () => {
  const r = quadroDe(extratoConector([QUEIMANDO], { rastreio: rastreio(SEM_RESULTADO) }), reguaCompra);
  assert.equal(r.quadro[0].faixa, 'RONDA');
  assert.equal(r.quadro[0].protegido_por, 'rastreio');
  assert.match(r.alertas.join(' '), /o evento de Purchase parou de chegar e o resto do pixel segue: confira o pixel antes de cortar/);
  assert.match(r.alertas.join(' '), /teve 3 nos 7 dias antes/);
  // Zerado também nos 7 dias antes é anúncio que não vende: o corte segue.
  const nunca = rastreio({ PageView: SAO.PageView, Purchase: [0, 0, 0, 0, 0, 0, 0, 0, 0] });
  assert.equal(quadroDe(extratoConector([QUEIMANDO], { rastreio: nunca }), reguaCompra).quadro[0].faixa, 'CRITICO');
});

test('portão do rastreio: conector sem rastreio em compra não corta', () => {
  const r = quadroDe(extratoConector([QUEIMANDO]), reguaCompra);
  assert.equal(r.quadro[0].faixa, 'RONDA');
  assert.equal(r.quadro[0].protegido_por, 'rastreio');
  assert.match(r.alertas.join(' '), /rastreio não conferido/);
});

test('portão do rastreio: rastreio velho conta como não conferido, em compra e em lead', () => {
  const velho = rastreio(SAO, '2026-12-14');
  for (const regua of [reguaCompra, { ...reguaCompra, objetivo: 'lead' }]) {
    const r = quadroDe(extratoConector([QUEIMANDO], { rastreio: velho }), regua);
    assert.equal(r.quadro[0].faixa, 'RONDA', regua.objetivo);
    assert.equal(r.quadro[0].protegido_por, 'rastreio', regua.objetivo);
    assert.match(r.alertas.join(' '), /rastreio não conferido: a leitura do pixel é de 2026-12-14/, regua.objetivo);
  }
});

test('portão do rastreio: rastreio com data depois de hoje conta como não conferido', () => {
  // revisão final da 5.102: a leitura tem de ser de hoje, e a data de amanhã deslocava a janela e passava calada
  const canario = quadroDe(extratoConector([QUEIMANDO], { rastreio: rastreio(SAO) }), reguaCompra);
  assert.equal(canario.quadro[0].faixa, 'CRITICO', 'canario: o mesmo pixel são, lido hoje, deixa o corte seguir');
  const r = quadroDe(extratoConector([QUEIMANDO], { rastreio: rastreio(SAO, diaMenos(HOJE, -1)) }), reguaCompra);
  assert.equal(r.quadro[0].faixa, 'RONDA');
  assert.equal(r.quadro[0].protegido_por, 'rastreio');
  assert.match(r.alertas.join(' '), new RegExp(`rastreio não conferido: a leitura do pixel é de ${diaMenos(HOJE, -1)}`));
});

test('portão do rastreio: lead sem rastreio segue como antes, e lead com rastreio passa pelo portão', () => {
  const lead = { ...reguaCompra, objetivo: 'lead' };
  const sem = quadroDe(extratoConector([QUEIMANDO]), lead);
  assert.equal(sem.quadro[0].faixa, 'CRITICO');
  assert.doesNotMatch(sem.alertas.join(' '), /rastreio|pixel/);
  const com = quadroDe(extratoConector([QUEIMANDO], { rastreio: rastreio(SEM_RESULTADO) }), lead);
  assert.equal(com.quadro[0].protegido_por, 'rastreio');
});

// Codex comum do bloco C, achado 1: lead de formulário no site sem a leitura por evento
// leva o rastreio só com lido_em e evento_resultado, e o corte espera.
test('portão do rastreio: rastreio sem eventos segura o corte, em lead de formulário e em compra', () => {
  for (const [regua, ev] of [[{ ...reguaCompra, objetivo: 'lead' }, 'Lead'], [reguaCompra, 'Purchase']]) {
    const r = quadroDe(extratoConector([QUEIMANDO], { rastreio: { lido_em: HOJE, evento_resultado: ev } }), regua);
    assert.equal(r.quadro.length, 1);
    assert.equal(r.quadro[0].faixa, 'RONDA', regua.objetivo);
    assert.equal(r.quadro[0].protegido_por, 'rastreio', regua.objetivo);
    assert.match(r.alertas.join(' '), /rastreio não conferido: a leitura do pixel veio sem o volume de cada evento por dia/, regua.objetivo);
  }
});

// Codex comum do bloco C, achado 2 (a reprodução dele): dia que não veio na leitura
// contava como zero e liberava o corte que o dado completo seguraria.
test('portão do rastreio: dia sem número do evento do resultado conta como não conferido', () => {
  const dia = '2026-12-16';
  const datas = { hoje: dia, ate: dia, de: dia, resultado_ate: dia, gasto_lido_em: dia };
  const furado = { lido_em: dia, evento_resultado: 'Purchase', eventos: {
    PageView: { '2026-12-14': 40, '2026-12-15': 40 }, Purchase: { '2026-12-14': 0, '2026-12-15': 0 } } };
  const r = quadroDe(extratoConector([QUEIMANDO], { ...datas, rastreio: furado }), reguaCompra);
  assert.equal(r.quadro[0].faixa, 'RONDA');
  assert.equal(r.quadro[0].protegido_por, 'rastreio');
  const alerta = r.alertas.join(' ');
  assert.match(alerta, /rastreio não conferido: a leitura do pixel veio sem o número de Purchase em 2026-12-07, /);
  assert.match(alerta, /2026-12-13\. Dia sem evento entra com 0 escrito/);
  // canário: com os 9 dias escritos (zero vale) e nenhuma compra na janela, o corte segue
  const inteiro = { ...furado, eventos: { ...furado.eventos, Purchase: serie(dia, [0, 0, 0, 0, 0, 0, 0, 0, 0]) } };
  const c = quadroDe(extratoConector([QUEIMANDO], { ...datas, rastreio: inteiro }), reguaCompra);
  assert.equal(c.quadro[0].faixa, 'CRITICO');
  assert.doesNotMatch(c.alertas.join(' '), /rastreio|pixel/);
});

test('portão do rastreio: conversa fica fora, porque a Meta conta a conversa sem pixel', () => {
  const parado = rastreio({ PageView: [40, 40, 40, 40, 40, 40, 40, 0, 0], Purchase: [0, 0, 0, 0, 0, 0, 0, 0, 0] });
  for (const extras of [{}, { rastreio: parado }]) {
    const r = quadroDe(extratoConector([QUEIMANDO], extras), reguaLocal);
    assert.equal(r.quadro[0].faixa, 'CRITICO');
    assert.doesNotMatch(r.alertas.join(' '), /rastreio|pixel/);
  }
});

test('portão do rastreio: export e print ficam fora, só o conector passa pelo portão', () => {
  const parado = rastreio({ PageView: [40, 40, 40, 40, 40, 40, 40, 0, 0], Purchase: [0, 0, 0, 0, 0, 0, 0, 0, 0] });
  for (const fonte of ['export', 'print']) {
    const r = quadroDe(extratoConector([QUEIMANDO], { fonte, rastreio: parado }), reguaCompra);
    assert.equal(r.quadro[0].faixa, 'CRITICO', fonte);
    assert.doesNotMatch(r.alertas.join(' '), /rastreio|pixel/, fonte);
  }
});

test('o teto de cortes conta depois do rebaixamento do rastreio', () => {
  const onze = Array.from({ length: 11 }, (_, i) => ({ ...QUEIMANDO, id: `q${i}` }));
  // canário: sem o portão os onze batem o teto
  assert.equal(quadroDe(extratoConector(onze, { rastreio: rastreio(SAO) }), reguaCompra).teto_batido, true);
  const r = quadroDe(extratoConector(onze, { rastreio: rastreio(SEM_RESULTADO) }), reguaCompra);
  assert.equal(r.teto_batido, false);
  assert.equal(r.quadro.filter((x) => x.protegido_por === 'rastreio').length, 11);
  assert.doesNotMatch(r.alertas.join(' '), /teto/);
});

test('resultado ausente com fonte nunca vira CRITICO: fica sem leitura, com aviso', () => {
  for (const fonte of ['conector', 'print']) {
    const r = quadroDe(extratoConector([
      { id: 'a', nome: 'sem-o-campo', gasto: 70, ativo: true },
      { id: 'b', nome: 'zero-escrito', gasto: 70, resultados: 0, ativo: true },
      { id: 'c', nome: 'pausado', gasto: 70, ativo: false },
    ], { fonte }), reguaLocal);
    assert.equal(r.quadro.length, 3);
    assert.equal(r.quadro[0].faixa, 'RONDA', fonte);
    assert.equal(r.quadro[0].protegido_por, 'sem_leitura', fonte);
    assert.match(r.quadro[0].motivo, /resultado não foi lido/);
    // zero escrito é zero, e o pausado segue com a proteção dele
    assert.equal(r.quadro[1].faixa, 'CRITICO', fonte);
    assert.equal(r.quadro[2].protegido_por, 'ja_pausado', fonte);
    assert.match(r.alertas.join(' '), /resultado não lido: 1 anúncio/);
  }
});

test('extrato sem fonte segue igual: ausente é zero e o rastreio não pesa', () => {
  const parado = rastreio({ PageView: [40, 40, 40, 40, 40, 40, 40, 0, 0], Purchase: [0, 0, 0, 0, 0, 0, 0, 0, 0] });
  const anuncios = [{ id: 'a', nome: 'sem-o-campo', gasto: 70, ativo: true }];
  const antes = quadroDe(extrato(anuncios), reguaCompra);
  const comRastreio = quadroDe(extrato(anuncios, { rastreio: parado }), reguaCompra);
  assert.equal(antes.quadro[0].faixa, 'CRITICO');
  assert.deepEqual(antes.alertas, []);
  assert.deepEqual(comRastreio, antes);
});

test('dinheiro queimado: o gasto que o empate não cobre, em reais inteiros', () => {
  const r = quadroDe(extrato([
    { id: 'zero', gasto: 70.4, resultados: 0, ativo: true },
    { id: 'retorno', gasto: 100, resultados: 5, receita: 50, campanha: 'c1', orcamento_dia_campanha: 120, ativo: true },
    { id: 'novinho', gasto: 10, resultados: 0, ativo: true },
  ]), { ...reguaCompra, margem_minima: 2 });
  assert.equal(r.empate.piso, 2);
  assert.equal(r.quadro[0].faixa, 'CRITICO');
  assert.equal(r.quadro[0].queimado, 70);
  assert.equal(r.quadro[1].faixa, 'CRITICO');
  assert.equal(r.quadro[1].queimado, 75);
  assert.equal('queimado' in r.quadro[2], false);
});

test('fila do CRITICO pelo dinheiro queimado, com o quadro na ordem do extrato', () => {
  const r = quadroDe(extrato([
    { id: 'a', gasto: 300, resultados: 5, receita: 240, campanha: 'c1', orcamento_dia_campanha: 400, ativo: true },
    { id: 'b', gasto: 100, resultados: 0, ativo: true },
    { id: 'c', gasto: 200, resultados: 0, ativo: true },
    { id: 'd', gasto: 10, resultados: 0, ativo: true },
  ]), reguaCompra);
  assert.deepEqual(r.quadro.map((x) => x.id), ['a', 'b', 'c', 'd']);
  assert.deepEqual(r.quadro.map((x) => x.queimado), [60, 100, 200, undefined]);
  assert.deepEqual(r.fila_critica, ['c', 'b', 'a']);
});

test('teto batido não deixa fila nem valor queimado', () => {
  const onze = Array.from({ length: 11 }, (_, i) => ({ id: `a${i}`, gasto: 70, resultados: 0 }));
  const r = quadroDe(extrato(onze), reguaLocal);
  assert.equal(r.teto_batido, true);
  assert.deepEqual(r.fila_critica, []);
  assert.equal(r.quadro.filter((x) => 'queimado' in x).length, 0);
});

// 5.118 (tarefa 4): o PASSE dizia só "liberar verba", sem o quanto.
test('5.118 PASSE diz quanto subir: até 20% num dia, com o teto em reais quando o extrato traz o orçamento', () => {
  const ad = { id: 'a', gasto: 100, resultados: 5, receita: 200 };
  const com = faixaDoAnuncio({ ...ad, orcamento_dia_campanha: 100 }, ctxBase);
  assert.equal(com.faixa, 'PASSE');
  assert.ok(com.acao.includes('em até 20% num dia (de R$ 100,00 pra no máximo R$ 120,00 por dia)'), com.acao);
  assert.ok(com.acao.includes('só se ela já gasta a verba inteira'), com.acao);
  assert.ok(com.acao.includes('esperar de 2 a 3 dias'), com.acao);
  const sem = faixaDoAnuncio(ad, ctxBase);
  assert.ok(sem.acao.includes('em até 20% num dia, só se'), sem.acao);
  assert.doesNotMatch(sem.acao, /R\$|NaN/);
});

// A verba é da campanha: subir por causa de anúncio parado dá o dinheiro pros outros dela.
test('5.118 PASSE de anúncio pausado manda decidir se liga de novo, em vez de subir verba', () => {
  const ad = { id: 'a', gasto: 100, resultados: 5, receita: 200, campanha: 'c1', orcamento_dia_campanha: 100 };
  const com = (muda) => quadroDe(extrato([{ ...ad, ativo: true, ...muda }]), reguaCompra).quadro[0];
  assert.match(com({}).acao, /^subir a verba/, 'canário: ligado, ele pede verba');
  for (const muda of [{ ativo: false }, { campanha_ativa: false }]) {
    const pausado = com(muda);
    assert.equal(pausado.faixa, 'PASSE');
    assert.match(pausado.acao, /liga de novo/);
    assert.doesNotMatch(pausado.acao, /subir a verba/);
  }
});

// 1 dividido pela margem nunca dá menos que 1. Quem escreveu 0,40 pôs a margem no lugar da conta,
// o piso ficava em 1,00 calado, e o anúncio que empata em 2,50 saía aprovado pra receber verba.
test('5.118 margem mínima em fração: o quadro avisa que ela não mudou nada, antes de subir verba', () => {
  const ad = { id: 'a', gasto: 100, resultados: 5, receita: 200, campanha: 'c1', orcamento_dia_campanha: 400, ativo: true };
  const com = (margem_minima) => quadroDe(extrato([ad]), { ...reguaCompra, margem_minima });
  assert.equal(com(0.4).quadro[0].faixa, 'PASSE', 'canário: com a fração no lugar do retorno, ele sai aprovado');
  assert.equal(com(2.5).quadro[0].faixa, 'RONDA', 'canário: com o retorno certo, não sai');
  assert.equal(com(0.4).alertas.length, 1);
  assert.ok(com(0.4).alertas[0].startsWith('margem mínima sem efeito: a linha `margem_minima` está em 0,4,'), com(0.4).alertas[0]);
  assert.match(com(0.4).alertas[0], /1 dividido pela margem: margem de 40% dá 2,5/);
  for (const certa of [0, 1, 2.5]) assert.deepEqual(com(certa).alertas, [], String(certa));
});

// Anúncio ligado com gasto zero caía na RONDA com "gastou R$ 0,00", e ninguém ficava sabendo.
// O PARADO tem tudo o que prova a falta de entrega; cada teste tira ou muda uma coisa só.
const PARADO = { id: 'z', nome: 'zerado', gasto: 0, resultados: 0, ativo: true, campanha_ativa: true, no_ar_desde: '2026-12-01', semana: { gasto: 0, resultados: 0 } };
const deUmDia = (anuncio) => quadroDe(extratoConector([anuncio], { fonte: 'export' }), reguaCompra);

test('5.118 ligado e sem entregar: gasto zero lido vira alerta, com o que olhar', () => {
  const r = deUmDia(PARADO);
  assert.equal(r.quadro[0].faixa, 'RONDA');
  assert.equal(r.quadro[0].motivo, 'ligado e sem entregar: nenhum gasto nos últimos 7 dias');
  assert.equal(r.alertas.length, 1);
  assert.ok(r.alertas[0].startsWith('ligado e sem entregar: 1 anúncio(s)') && r.alertas[0].includes('zerado'), r.alertas[0]);
  for (const olhar of ['a Meta reprovou', 'o pagamento da conta falhou', 'a campanha ou o conjunto por cima está pausado']) assert.ok(r.alertas[0].includes(olhar), olhar);
  // dois dias lidos com zero também provam, mesmo com gasto no começo da semana
  const parou = quadroDe(extratoConector([{ ...PARADO, semana: { gasto: 80, resultados: 1 } }], { fonte: 'export', de: '2026-12-14' }), reguaCompra);
  assert.equal(parou.quadro[0].motivo, 'ligado e sem entregar: nenhum gasto de 2026-12-14 a 2026-12-15');
  assert.match(parou.alertas.join(' '), /^ligado e sem entregar: 1 /);
  // canário: gastou, saiu do alerta
  assert.deepEqual(deUmDia({ ...PARADO, gasto: 1 }).alertas, []);
});

test('5.118 gasto que não veio nunca conta como zero: fica sem julgamento e vira pergunta', () => {
  for (const gasto of [undefined, null, '', '1.500,00']) {
    const r = deUmDia({ ...PARADO, gasto });
    assert.equal(r.quadro[0].faixa, 'RONDA', String(gasto));
    assert.equal(r.quadro[0].protegido_por, 'sem_leitura', String(gasto));
    assert.match(r.quadro[0].motivo, /o gasto não foi lido/, String(gasto));
    assert.equal(r.alertas.length, 1, String(gasto));
    assert.ok(r.alertas[0].startsWith('gasto não lido: 1 anúncio(s)') && r.alertas[0].includes('zerado'), r.alertas[0]);
  }
  // o que já está pausado não vira pergunta
  assert.deepEqual(deUmDia({ ...PARADO, gasto: undefined, ativo: false }).alertas, []);
});

test('5.118 gasto zero com explicação fica em silêncio, e o quadro diz qual', () => {
  for (const [caso, muda, motivo] of [
    ['no ar desde ontem', { no_ar_desde: '2026-12-14' }, 'a data de entrada no ar é 2026-12-14: com menos de 2 dias no ar'],
    ['começo marcado pra frente', { no_ar_desde: '2026-12-20' }, 'o começo está marcado pra 2026-12-20'],
    ['campanha pausada', { campanha_ativa: false }, 'a campanha ou o conjunto por cima está pausado'],
    ['só hoje sem gasto', { gasto_ontem: 80, semana: { gasto: 80, resultados: 1 } }, 'gastou R$ 80,00 no dia anterior'],
    ['anúncio pausado', { ativo: false }, 'menos de 1 ticket'],
  ]) {
    const r = deUmDia({ ...PARADO, ...muda });
    assert.deepEqual(r.alertas, [], caso);
    assert.equal(r.quadro[0].faixa, 'RONDA', caso);
    assert.ok(r.quadro[0].motivo.includes(motivo), `${caso}: ${r.quadro[0].motivo}`);
  }
  // a borda: com dois dias no ar ele já devia ter gastado (a data vale também do jeito que a Meta devolve, com a hora)
  assert.match(deUmDia({ ...PARADO, no_ar_desde: '2026-12-13T09:30:00-0300' }).alertas.join(' '), /^ligado e sem entregar: 1 /);
});

test('5.118 gasto zero sem o dado que explica vira pergunta com o nome do campo', () => {
  // sem a semana zerada, quem prova o segundo dia é o gasto do dia anterior
  for (const [tirado, pedido] of [['ativo', 'ativo'], ['campanha_ativa', 'campanha_ativa'], ['no_ar_desde', 'no_ar_desde'], ['semana', 'gasto_ontem']]) {
    const { [tirado]: _, ...sem } = PARADO;
    const r = deUmDia(sem);
    assert.equal(r.alertas.length, 1, tirado);
    assert.ok(r.alertas[0].startsWith(`ligado e sem entregar, a conferir: zerado (falta ${pedido})`), r.alertas[0]);
    assert.ok(r.quadro[0].motivo.includes(`o extrato não traz ${pedido}`), r.quadro[0].motivo);
  }
  // o extrato mais curto que existe: ligado, zero escrito e mais nada
  const curto = deUmDia({ id: 'z', nome: 'zerado', gasto: 0, resultados: 0, ativo: true });
  assert.ok(curto.alertas[0].includes('(falta campanha_ativa, no_ar_desde, gasto_ontem)'), curto.alertas[0]);
  // extrato sem data nenhuma pede a data, e nunca o no_ar_desde que já veio
  const semData = quadroDe({ fonte: 'export', anuncios: [PARADO] }, reguaCompra);
  assert.ok(semData.alertas[0].includes('(falta hoje)'), semData.alertas[0]);
});

// O extrato do dia é de um dia só: quem gastava e parou no meio da semana (reprovado, cartão recusado) ficava em
// silêncio até a semana inteira zerar, seis dias depois.
test('5.118 anúncio que gastava e parou: o dia anterior zerado vira alerta, e sem ele o quadro pergunta', () => {
  const PAROU = { ...PARADO, semana: { gasto: 360, resultados: 6 } };
  const parou = deUmDia({ ...PAROU, gasto_ontem: 0 });
  assert.equal(parou.quadro[0].motivo, 'ligado e sem entregar: nenhum gasto no período lido nem no dia anterior, e gastou R$ 360,00 nos últimos 7 dias');
  assert.match(parou.alertas.join(' '), /^ligado e sem entregar: 1 anúncio/);
  assert.ok(deUmDia(PAROU).alertas[0].startsWith('ligado e sem entregar, a conferir: zerado (falta gasto_ontem)'), deUmDia(PAROU).alertas[0]);
  assert.deepEqual(deUmDia({ ...PAROU, gasto_ontem: 60 }).alertas, [], 'canário: ontem gastou, então hoje pode ser só a manhã');
});

// O perfil de alto ticket põe a verba no conjunto. Com a soma no campo da campanha, o PASSE mandava pôr cem reais a
// mais num conjunto de cem.
test('5.118 verba que mora no conjunto: a fatia e o quanto subir saem da verba dele', () => {
  const ad = (id, muda) => ({ id, campanha: 'c1', conjunto: `s-${id}`, orcamento_dia_conjunto: 100, ativo: true, gasto: 45, resultados: 5, receita: 30, ...muda });
  const r = quadroDe(extrato([ad('a', { gasto: 100, receita: 500 }), ad('b'), ad('c', { gasto: 60 }), ad('d'), ad('e')]), reguaCompra);
  assert.equal(r.quadro[0].faixa, 'PASSE');
  assert.match(r.quadro[0].acao, /^subir a verba do conjunto dele em até 20% num dia \(de R\$ 100,00 pra no máximo R\$ 120,00 por dia\), só se ele já gasta/);
  // cada conjunto tem um anúncio, então a fatia é a verba inteira: 45 fica abaixo da metade e 60 passa
  assert.deepEqual(r.quadro.slice(1).map((x) => x.faixa), ['RONDA', 'CRITICO', 'RONDA', 'RONDA']);
  assert.equal(r.cego_por_orcamento, false);
  // dois no mesmo conjunto dividem a verba dele, e os mesmos 45 passam da metade de cinquenta
  const dois = quadroDe(extrato([ad('b', { conjunto: 's' }), ad('d', { conjunto: 's' })]), reguaCompra);
  assert.deepEqual(dois.quadro.map((x) => x.faixa), ['CRITICO', 'CRITICO']);
});

test('5.118 margem mínima sem efeito segura a verba também na linha do PASSE', () => {
  const ad = { id: 'a', gasto: 100, resultados: 5, receita: 200, campanha: 'c1', orcamento_dia_campanha: 400, ativo: true };
  const com = (margem_minima) => quadroDe(extrato([ad]), { ...reguaCompra, margem_minima }).quadro[0];
  assert.match(com(0).acao, /^subir a verba/, 'canário: sem o alerta, ele pede verba');
  assert.equal(com(0.4).acao, 'acertar a margem mínima antes de mexer na verba');
});

// A Meta guarda verba em centavos. Copiada sem dividir, cem reais viram dez mil, a fatia cresce cem vezes e o corte por
// retorno desliga calado.
test('5.118 verba em centavos no extrato: o quadro estranha o tamanho e segura o PASSE', () => {
  const ad = (id, muda) => ({ id, campanha: 'c1', ativo: true, gasto: 100, resultados: 5, receita: 200, semana: { gasto: 350, resultados: 20, receita: 900 }, ...muda });
  const com = (verba, muda) => quadroDe(extrato([ad('a', { orcamento_dia_campanha: verba, ...muda }), ad('b', { orcamento_dia_campanha: verba, ...muda })]), reguaCompra);
  assert.deepEqual(com(100).alertas, [], 'canário: a verba certa não estranha');
  const r = com(10000);
  assert.equal(r.alertas.length, 1);
  assert.ok(r.alertas[0].startsWith('verba fora do tamanho: a campanha c1 está com R$ 10000,00 por dia no extrato, e gastou em média R$ 100,00 por dia na semana'), r.alertas[0]);
  // Codex final: ele dizia que o corte ficava desligado, e o mesmo quadro podia trazer um corte por retorno na fila
  assert.ok(r.alertas[0].endsWith('Com a verba errada, anúncio que dá prejuízo pode escapar do corte.'), r.alertas[0]);
  assert.match(r.alertas[0], /divida por 100/);
  assert.equal(r.quadro[0].acao, 'conferir a verba do extrato antes de subir');
  // sem a semana não há com o que comparar, e com a semana de um só a conta sairia pela metade
  assert.deepEqual(com(10000, { semana: undefined }).alertas, []);
  const metade = [ad('a', { orcamento_dia_campanha: 100, semana: { gasto: 10, resultados: 0 } }), ad('b', { orcamento_dia_campanha: 100, semana: undefined })];
  assert.deepEqual(quadroDe(extrato(metade), reguaCompra).alertas, []);
});

test('5.118 verba que subiu há pouco: o PASSE manda esperar até o dia, em vez de subir de novo', () => {
  const ad = (campanha) => ({ id: campanha, campanha, orcamento_dia_campanha: 120, gasto: 100, resultados: 5, receita: 200, ativo: true });
  const aumentos = new Map([['campanha c1', { data: '2026-09-17', ate: '2026-09-19', de: 100, pra: 120 }]]);
  const r = quadroDe(extrato([ad('c1'), ad('c2')]), reguaCompra, { aumentos });
  assert.equal(r.quadro[0].acao, 'esperar até 2026-09-19: a verba da campanha subiu de R$ 100,00 pra R$ 120,00 em 2026-09-17');
  assert.match(r.quadro[1].acao, /^subir a verba da campanha/, 'a outra campanha segue livre');
});
