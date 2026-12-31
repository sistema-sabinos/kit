/**
 * O método do /trafego: em que faixa cada anúncio está e o que propor pra ele.
 *
 * Quatro faixas, sempre no NÍVEL DO ANÚNCIO. Campanha é soma, e soma esconde:
 * um anúncio bom paga o ruim e ninguém descobre qual é qual.
 *
 * "Ticket" é quanto vale UM resultado: o preço do produto, ou o valor de um
 * contato. Todo limite aqui é múltiplo do ticket, nunca um valor em reais, pra
 * régua acompanhar sozinha quando o preço mudar.
 *
 * Aritmética pura: este arquivo não lê arquivo, não acessa rede e não escreve
 * em conta nenhuma. Quem faz I/O é o regua.mjs.
 */

export const METODO = Object.freeze({
  corte: Object.freeze({
    tickets_sem_resultado: 1,
    fracao_da_fatia: 0.5,
    resultados_para_condenar_por_retorno: 5,
    janela_de_protecao_dias: 7,
  }),
  aviso: Object.freeze({ queda_de_ctr: 0.2, cpm_estavel: 0.15, frequencia_local: 3 }),
  // O passo e a espera são da Meta; a página e a data estão no referencias/metodo.md.
  passe: Object.freeze({ resultados_minimos: 5, aumento_por_dia: 0.2, espera_dias: Object.freeze([2, 3]) }),
  entrega: Object.freeze({ dias_minimos: 2 }),
  // Verba copiada em centavos sai cem vezes maior. Metade disso já é estranho demais pra ser verba de verdade.
  verba: Object.freeze({ vezes_a_media_da_semana: 50 }),
  plataforma_como_fonte: Object.freeze({ margem_de_aprovacao: 1.3 }),
  teto_de_acoes: 10,
});

const brl = (n) => `R$ ${Number(n || 0).toFixed(2).replace('.', ',')}`;
// Zero lido e número que não veio são coisas diferentes: sem leitura volta null.
const valorLido = (x) => (x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));

/**
 * De quem é a verba deste anúncio: do conjunto, quando o extrato traz a dele, ou
 * da campanha. A `chave` é a mesma que a ata usa pra saber quem subiu.
 */
export function verbaDe(a) {
  const doConjunto = valorLido(a.orcamento_dia_conjunto);
  return doConjunto > 0
    ? { chave: `conjunto ${a.conjunto ?? a.id}`, valor: doConjunto }
    : { chave: `campanha ${a.campanha ?? a.id}`, valor: Number(a.orcamento_dia_campanha || 0) };
}
const ehConjunto = (chave) => chave.startsWith('conjunto ');

/**
 * Quanto subir quem passou. O valor em reais só sai quando o extrato traz a verba
 * de quem a tem. Se ela já é gasta inteira, quem confere é a pessoa: a soma do
 * extrato pode estar no meio do dia.
 */
function acaoDoPasse({ chave, valor }, { aumento_por_dia: passo, espera_dias: [de, ate] }) {
  const emReais = valor > 0 ? ` (de ${brl(valor)} pra no máximo ${brl(valor * (1 + passo))} por dia)` : '';
  const [dono, quem] = ehConjunto(chave) ? ['do conjunto dele', 'ele'] : ['da campanha', 'ela'];
  return `subir a verba ${dono} em até ${Math.round(passo * 100)}% num dia${emReais}, só se ${quem} já gasta a verba inteira, e esperar de ${de} a ${ate} dias antes de julgar ou subir de novo`;
}

/**
 * O ponto de empate. Não existe campo pra digitar, de propósito: se desse pra
 * digitar, alguém digitaria 1,00 e a régua perderia o sentido.
 *
 * Com export do checkout, o piso é a cobertura medida, ou seja, quanto da
 * receita paga aponta pra um anúncio. O resto da receita existe (orgânico,
 * cliente antigo, indicação, link sem rastreio) e nunca vai aparecer no painel.
 *
 * Sem checkout, o resultado vem da própria plataforma, que conta na data do
 * clique e credita quem só viu. Aí não há fonte externa pra medir, e a régua
 * compensa pro lado caro: piso 1,00 e aprovação 30% acima dele.
 *
 * O 1,30 é multiplicador do piso, e nunca um número absoluto. Com número
 * absoluto, qualquer margem declarada a partir de 1,30 fazia piso e aprovação
 * virarem o mesmo valor, e a régua mandava botar verba num anúncio parado no
 * ponto de empate, ou seja, de lucro zero. A margem mínima é 1 dividido pela
 * margem de contribuição, então margem de 50% já empata em 2,00: quem preenche
 * o campo direito cai nesse caso, e não numa borda rara.
 */
export function empateDe({ origem = 'meta', cobertura = null, margem_declarada = 0 } = {}) {
  const base = origem === 'checkout' && cobertura > 0 ? Math.min(1, cobertura) : 1;
  const piso = Math.max(base, Number(margem_declarada) || 0);
  // Com cobertura medida e piso abaixo de 1, a aprovação fica no meio do
  // caminho entre a cobertura e 1,00, que é o racional daquela rota. Quando o
  // piso desse ramo chega a 1 ou passa, a média cairia em cima do piso, então
  // vale o mesmo multiplicador de todo o resto.
  const naMedia = origem === 'checkout' && cobertura > 0 && piso < 1;
  const aprova = naMedia
    ? (piso + 1) / 2
    : piso * METODO.plataforma_como_fonte.margem_de_aprovacao;
  return { piso, aprova, origem, cobertura };
}

export function faixaDoAnuncio(anuncio, ctx) {
  const { ticket, empate, metodo, nome_resultado: nome, fatia = 0 } = ctx;
  const gasto = valorLido(anuncio.gasto);
  const res = Number(anuncio.resultados || 0);
  const receita = Number(anuncio.receita || 0);
  const roas = gasto > 0 ? receita / gasto : null;
  const limite = ticket * metodo.corte.tickets_sem_resultado;

  if (gasto === null) {
    return { faixa: 'RONDA', acao: 'trazer o gasto e rodar de novo', protegido_por: 'sem_leitura',
      motivo: 'o gasto não foi lido (o extrato veio sem o número), então a régua não julgou este anúncio' };
  }
  if (res === 0 && gasto > limite) {
    return { faixa: 'CRITICO', acao: 'pausar', protegido_por: null,
      motivo: `gastou ${brl(gasto)}, mais de 1 ticket (${brl(ticket)}), sem nenhuma ${nome}` };
  }
  // Quem gastou menos que o valor de um resultado ainda não falou, e nenhuma
  // regra de corte encosta nele. É esta ordem que segura o anúncio sufocado
  // pela distribuição da campanha, sem precisar de piso separado por nicho.
  if (gasto < ticket) {
    return { faixa: 'RONDA', acao: 'deixar rodar', protegido_por: null,
      motivo: `gastou ${brl(gasto)}, menos de 1 ticket (${brl(ticket)})` };
  }

  // Segunda regra de corte: já queimou metade do que era dele hoje e o que
  // voltou não paga o que custou.
  if (fatia > 0 && gasto > fatia * metodo.corte.fracao_da_fatia && roas !== null && roas < empate.piso) {
    // Condenar por retorno exige o mesmo volume que aprovar. Com menos que isso
    // o retorno é variância: uma venda a mais ou a menos move o número em um
    // terço. Quem não trouxe nada continua caindo pela regra acima.
    if (res < metodo.corte.resultados_para_condenar_por_retorno) {
      return { faixa: 'RONDA', acao: 'deixar rodar, vigiado', protegido_por: 'volume',
        motivo: `retorno ${roas.toFixed(2)} abaixo do piso ${empate.piso.toFixed(2)}, com só ${res} ${nome}(s): pouco volume pra condenar` };
    }
    // Janela curta não apaga resultado acumulado. Quem já se pagou na semana
    // não morre por um dia magro.
    const s = anuncio.semana;
    const roasSemana = s && Number(s.gasto) > 0 ? Number(s.receita) / Number(s.gasto) : null;
    if (roasSemana !== null && Number(s.resultados) > 0 && roasSemana >= empate.piso) {
      return { faixa: 'RONDA', acao: 'deixar rodar, vigiado', protegido_por: 'janela',
        motivo: `hoje o retorno é ${roas.toFixed(2)}, e em ${metodo.corte.janela_de_protecao_dias} dias é ${roasSemana.toFixed(2)} com ${s.resultados} ${nome}(s): janela curta não apaga resultado acumulado` };
    }
    return { faixa: 'CRITICO', acao: 'pausar', protegido_por: null,
      motivo: `retorno ${roas.toFixed(2)} abaixo do piso ${empate.piso.toFixed(2)}, com ${brl(gasto)} gastos e ${res} ${nome}(s)` };
  }

  if (res >= metodo.passe.resultados_minimos && roas !== null && roas >= empate.aprova) {
    return { faixa: 'PASSE', acao: acaoDoPasse(verbaDe(anuncio), metodo.passe), protegido_por: null,
      motivo: `${res} ${nome}(s) com retorno ${roas.toFixed(2)}, acima de ${empate.aprova.toFixed(2)}` };
  }

  // Criativo cansando e criativo queimando pedem coisas opostas: um pede ângulo
  // novo, o outro pede tesoura. Por isso o Aviso é faixa própria, e não um
  // amarelo genérico onde tudo se mistura.
  if (anuncio.ctr != null && anuncio.ctr_base > 0 && anuncio.cpm_base > 0) {
    // A régua compara o CTR que sobrou contra o teto, em vez de comparar a queda
    // calculada contra o limite. Em ponto flutuante `1 - 0.8/1.0` dá
    // 0.19999999999999996, e uma queda de exatos 20% escaparia da faixa justo no
    // valor mais provável de aparecer em dado arredondado.
    const tetoDoCtr = anuncio.ctr_base * (1 - metodo.aviso.queda_de_ctr);
    const quedaCtr = 1 - anuncio.ctr / anuncio.ctr_base;
    const varCpm = Math.abs(anuncio.cpm / anuncio.cpm_base - 1);
    if (anuncio.ctr <= tetoDoCtr && varCpm < metodo.aviso.cpm_estavel) {
      return { faixa: 'AVISO', acao: 'preparar ângulo novo, sem mexer na verba', protegido_por: null,
        motivo: `as pessoas continuam vendo e pararam de clicar: CTR caiu ${(quedaCtr * 100).toFixed(0)}% com o custo de exibição estável` };
    }
  }
  // Público de bairro satura rápido, e aí a mesma pessoa já viu demais. Vale só
  // no negócio local, onde o limite é geográfico.
  if (ctx.perfil === 'local' && Number(anuncio.frequencia || 0) > metodo.aviso.frequencia_local) {
    return { faixa: 'AVISO', acao: 'preparar ângulo novo, sem mexer na verba', protegido_por: null,
      motivo: `frequência ${Number(anuncio.frequencia).toFixed(1)}: a mesma pessoa já viu demais. Troque o criativo, não aumente a verba` };
  }

  return { faixa: 'RONDA', acao: 'deixar rodar', protegido_por: null,
    motivo: roas === null ? 'sem gasto no período'
      : `retorno ${roas.toFixed(2)} com ${res} ${nome}(s): ainda não provou nem reprovou` };
}

/**
 * Os quatro perfis de nicho. O método é um só; o que muda é o tamanho do que
 * se vende. Quem não cabe em nenhum usa a rota "monte o seu", com as três
 * perguntas do referencias/metodo.md.
 *
 * O perfil governa a estrutura de teste, quantos dias esperar e as regras
 * próprias de leitura (frequência no local, evento raso nos leads). Ele não
 * mexe nos limiares de corte, que são os mesmos em qualquer nicho.
 */
export const PERFIS = Object.freeze({
  alto_ticket: Object.freeze({ estrutura: '1-5-1', dias_ate_passe: 9 }),
  low_ticket: Object.freeze({ estrutura: '1-3-1', dias_ate_passe: 3 }),
  leads: Object.freeze({ estrutura: '1-3-1', dias_ate_passe: 10 }),
  local: Object.freeze({ estrutura: '1-1-2', dias_ate_passe: 14 }),
});

/** Quanto vale um contato: taxa de fechamento × valor do cliente × fatia que pode ir pra anúncio. */
export function ticketDeContato({ fecham_em_10, valor_do_cliente, fatia_pro_anuncio }) {
  return (Number(fecham_em_10) / 10) * Number(valor_do_cliente) * Number(fatia_pro_anuncio);
}

/**
 * Receita do anúncio. Em compra, o valor da venda manda. Em lead e conversa a
 * plataforma não dá valor nenhum, então a receita é quantidade × quanto vale um.
 * É isso que faz o dentista e o infoprodutor caberem na mesma régua.
 */
export function receitaDoAnuncio(anuncio, { objetivo, ticket }) {
  const receita = Number(anuncio.receita || 0);
  if (objetivo === 'compra' && receita > 0) return receita;
  return Number(anuncio.resultados || 0) * Number(ticket || 0);
}

const NOMES = { compra: ['venda', 'vendas'], lead: ['lead', 'leads'], conversa: ['conversa', 'conversas'] };
export function nomeDoResultado(objetivo, n = 1) {
  const par = NOMES[objetivo] ?? NOMES.compra;
  return n === 1 ? par[0] : par[1];
}

const DIA = /^\d{4}-\d{2}-\d{2}$/;
const dois = (x) => String(x).padStart(2, '0');

/**
 * O dia AAAA-MM-DD menos n dias, contado no calendário. O Date.UTC só faz a
 * conta de virar mês e ano: a data entra e sai como texto, sem fuso no meio.
 */
export function diaMenos(dia, n) {
  const [a, m, d] = String(dia).split('-').map(Number);
  const t = new Date(Date.UTC(a, m - 1, d - n));
  return `${t.getUTCFullYear()}-${dois(t.getUTCMonth() + 1)}-${dois(t.getUTCDate())}`;
}

/**
 * O portão do rastreio. "Gastou sem resultado" só é corte honesto quando o
 * pixel está contando: com o pixel parado, todo anúncio aparece zerado, e a
 * régua mandaria pausar a conta inteira por um defeito de rastreio.
 *
 * Vale só no extrato do conector, e só onde o resultado passa pelo pixel:
 * compra sempre, lead quando o extrato traz o rastreio (formulário no site),
 * conversa nunca (a conversa no WhatsApp e no Messenger a própria Meta conta).
 * Leitura do pixel de antes de hoje conta como não conferida.
 *
 * Os dias completos são o dia antes de `lido_em` e os anteriores. A janela de
 * 2 dias e a conta de 1 evento são escolha da rodada 5.102, sem medida.
 * Devolve null quando o portão não se aplica ou o pixel está são.
 */
export function portaoDoRastreio(entrada, objetivo) {
  if (entrada.fonte !== 'conector' || objetivo === 'conversa') return null;
  const r = entrada.rastreio;
  const hoje = entrada.hoje ?? entrada.ate;
  const naoConferido = (porque) => ({ estado: 'nao_conferido', sufixo: 'e o rastreio não foi conferido hoje',
    alerta: `rastreio não conferido: ${porque} Corte sem o pixel conferido pode estar julgando um pixel quebrado, então nenhum corte é proposto nesta rodada. Leia hoje o volume de eventos do pixel (ads_get_dataset_stats) e rode de novo.` });
  if (r == null) return objetivo === 'compra' ? naoConferido('o extrato veio do conector sem a leitura do pixel.') : null;
  const legivel = typeof r === 'object' && DIA.test(String(r.lido_em)) && Boolean(r.evento_resultado);
  if (!legivel) return naoConferido('a leitura do pixel veio sem lido_em em AAAA-MM-DD ou sem evento_resultado.');
  // A leitura é de hoje, nem antes nem depois: data de amanhã deslocaria a janela dos 9 dias.
  if (!hoje || r.lido_em !== hoje) return naoConferido(`a leitura do pixel é de ${r.lido_em}, e hoje é ${hoje ?? 'sem data no extrato'}. Leitura de outro dia não libera corte.`);
  // Sem o volume de cada evento a régua não enxerga o pixel: o rastreio vai só
  // com lido_em e evento_resultado, e o corte espera.
  if (r.eventos == null || typeof r.eventos !== 'object') return naoConferido('a leitura do pixel veio sem o volume de cada evento por dia (o campo eventos).');

  const recentes = [diaMenos(r.lido_em, 2), diaMenos(r.lido_em, 1)];
  const antes = Array.from({ length: 7 }, (_, i) => diaMenos(r.lido_em, 3 + i));
  const soma = (nome, dias) => dias.reduce((s, d) => s + (Number(r.eventos[nome]?.[d]) || 0), 0);
  const chegouAlgum = Object.keys(r.eventos).some((nome) => soma(nome, recentes) > 0);
  if (!chegouAlgum) return { estado: 'parado', sufixo: 'e o pixel parou de mandar evento',
    alerta: `o pixel parou de mandar evento: nenhum evento chegou em ${recentes[0]} e ${recentes[1]}. Todo anúncio aparece zerado com o pixel parado, então nenhum corte é proposto. Confira o pixel no Gerenciador de Eventos da Meta antes de cortar.` };
  // O evento do resultado precisa de número escrito em cada um dos 9 dias (0
  // vale): dia que não veio na leitura contaria como zero e esconderia o evento
  // que sumiu.
  const ev = String(r.evento_resultado);
  const faltam = [...antes].reverse().concat(recentes).filter((d) => !Number.isFinite(r.eventos[ev]?.[d]));
  if (faltam.length > 0) return naoConferido(`a leitura do pixel veio sem o número de ${ev} em ${faltam.join(', ')}. Dia sem evento entra com 0 escrito.`);
  // Chegou evento nos 2 dias, então se o do resultado está zerado neles, o
  // resto do pixel segue mandando.
  const antesDoZero = soma(ev, antes);
  if (soma(ev, recentes) === 0 && antesDoZero >= 1) return { estado: 'sem_resultado', sufixo: `e o evento de ${ev} parou de chegar`,
    alerta: `o evento de ${ev} parou de chegar e o resto do pixel segue: confira o pixel antes de cortar. Em ${recentes[0]} e ${recentes[1]} chegaram outros eventos e nenhum de ${ev}, que teve ${antesDoZero} nos 7 dias antes. Pode ser semana sem venda de verdade; por isso a régua segura o corte e deixa a conferência com você.` };
  return null;
}

/**
 * Anúncio ligado com gasto zero: não entrega, ou tem explicação? Null quando ele
 * está pausado, gastou, ou o gasto não foi lido.
 *
 * O alarme pede quatro coisas escritas no extrato: ele está ligado, a campanha e
 * o conjunto por cima também, ele já está no ar há dias_minimos (a Meta costuma
 * analisar em 24 horas) e o zero cobre dias_minimos, porque de manhã a conta
 * inteira está zerada. O segundo dia vem do período do extrato, do dia anterior
 * (`gasto_ontem`) ou da semana toda em zero: sem ele, quem parou no meio da semana
 * ficaria calado até a semana inteira zerar. Uma delas escrita ao contrário explica
 * o zero, e o quadro só conta a explicação. Uma que não veio vira pergunta, com o
 * nome do campo. Os 2 dias são escolha da rodada 5.118, sem medida.
 */
export function entregaDoAnuncio(a, entrada) {
  if (a.ativo === false || valorLido(a.gasto) !== 0) return null;
  const minimo = METODO.entrega.dias_minimos;
  const dia = (x) => String(x ?? '').slice(0, 10).match(DIA)?.[0] ?? null;
  const [de, ate, hoje, noAr] = [entrada.de, entrada.ate, entrada.hoje ?? entrada.ate, a.no_ar_desde].map(dia);
  const semana = valorLido(a.semana?.gasto);
  const ontem = valorLido(a.gasto_ontem);
  const periodoBasta = Boolean(de && ate && de <= diaMenos(ate, minimo - 1));
  const explicado = (motivo) => ({ estado: 'explicado', acao: 'deixar rodar', motivo });

  if (a.campanha_ativa === false) return explicado('sem gasto, porque a campanha ou o conjunto por cima está pausado ou já terminou');
  if (noAr && hoje && noAr > hoje) return explicado(`sem gasto, porque o começo está marcado pra ${noAr}`);
  if (noAr && hoje && noAr > diaMenos(hoje, minimo)) return explicado(`sem gasto, e a data de entrada no ar é ${noAr}: com menos de ${minimo} dias no ar, a Meta ainda pode estar analisando`);
  if (!periodoBasta && ontem > 0) return explicado(`sem gasto no período lido, e gastou ${brl(ontem)} no dia anterior`);

  const falta = [];
  if (a.ativo !== true) falta.push('ativo');
  if (a.campanha_ativa !== true) falta.push('campanha_ativa');
  if (!hoje) falta.push('hoje');
  if (!noAr) falta.push('no_ar_desde');
  if (!periodoBasta && ontem === null && semana !== 0) falta.push('gasto_ontem');
  if (falta.length > 0) return { estado: 'pergunta', falta, acao: 'conferir a entrega',
    motivo: `sem gasto, e o extrato não traz ${falta.join(', ')}: pode ser anúncio novo, desligado por cima ou sem entregar` };
  const zero = periodoBasta ? `de ${de} a ${ate}` : semana === 0 ? 'nos últimos 7 dias'
    : `no período lido nem no dia anterior${semana > 0 ? `, e gastou ${brl(semana)} nos últimos 7 dias` : ''}`;
  return { estado: 'sem_entrega', acao: 'conferir a entrega', motivo: `ligado e sem entregar: nenhum gasto ${zero}` };
}

/**
 * O quadro: classifica o extrato inteiro e devolve o que a skill vai ler em voz
 * alta. Nenhuma ação é aplicada aqui, e este arquivo não sabe escrever em conta
 * nenhuma. Ele calcula e propõe. `aumentos` é a verba que subiu há pouco, lida da
 * ata pelo regua.mjs: { "campanha <id>": { data, ate, de, pra } }.
 */
export function quadroDe(entrada, regua, { aumentos = new Map() } = {}) {
  const metodo = METODO;
  const objetivo = regua.objetivo ?? 'compra';
  const ticket = Number(regua.ticket || 0);
  const empate = empateDe({
    origem: regua.origem_do_resultado ?? 'meta',
    cobertura: regua.cobertura ?? null,
    margem_declarada: regua.margem_minima ?? 0,
  });
  const alertas = [];
  const nomes = (lista) => lista.map((a) => a.nome ?? a.id).join(', ');

  // 1 dividido pela margem nunca dá menos que 1. Número abaixo do piso quase sempre é a
  // margem em fração (0,40), que o piso cobre calado, e aí o PASSE sai sem contar a margem.
  const margemSemEfeito = regua.margem_minima > 0 && regua.margem_minima < empate.piso;
  if (margemSemEfeito) {
    alertas.push(`margem mínima sem efeito: a linha \`margem_minima\` está em ${String(regua.margem_minima).replace('.', ',')}, abaixo do piso da régua, e não mudou nada. Ela é quantos reais precisam voltar de cada real de anúncio, e a conta é 1 dividido pela margem: margem de 40% dá 2,5. Corrija a linha em _contexto/trafego.md e rode de novo antes de subir verba, porque um PASSE desta rodada pode estar dando prejuízo.`);
  }

  // A fatia é a verba diária de quem a tem (a campanha ou o conjunto) dividida
  // pelos anúncios ativos dele. Se apura agrupando o extrato. A semana de um ativo
  // que não veio deixa a soma sem número, e aí a verba não se compara com nada.
  const donos = new Map();
  for (const a of entrada.anuncios ?? []) {
    const { chave, valor } = verbaDe(a);
    const d = donos.get(chave) ?? { valor, ativos: 0, semana: 0 };
    if (a.ativo !== false) d.ativos += 1;
    d.semana += valorLido(a.semana?.gasto) ?? (a.ativo === false ? 0 : NaN);
    donos.set(chave, d);
  }
  const foraDoTamanho = [...donos].filter(([, d]) => d.semana > 0 && d.valor > (metodo.verba.vezes_a_media_da_semana * d.semana) / 7);
  for (const [chave, d] of foraDoTamanho) {
    alertas.push(`verba fora do tamanho: ${ehConjunto(chave) ? 'o' : 'a'} ${chave} está com ${brl(d.valor)} por dia no extrato, e gastou em média ${brl(d.semana / 7)} por dia na semana. A Meta guarda verba em centavos: se foi esse o número copiado, divida por 100 e rode de novo. Com a verba errada, anúncio que dá prejuízo pode escapar do corte.`);
  }
  // O PASSE diz "subir a verba". Quando outra coisa vem antes, a linha dele diz qual.
  const antesDaVerba = (chave) => {
    if (margemSemEfeito) return 'acertar a margem mínima antes de mexer na verba';
    if (foraDoTamanho.some(([c]) => c === chave)) return 'conferir a verba do extrato antes de subir';
    const subiu = aumentos.get(chave);
    return subiu ? `esperar até ${subiu.ate}: a verba ${ehConjunto(chave) ? 'do conjunto' : 'da campanha'} subiu de ${brl(subiu.de)} pra ${brl(subiu.pra)} em ${subiu.data}` : null;
  };

  // Dado velho não decide. Um anúncio que converteu hoje apareceria com zero, e
  // o corte estaria julgando o atraso do arquivo em vez do anúncio.
  const hoje = entrada.hoje ?? entrada.ate;
  const parado = Boolean(entrada.resultado_ate && hoje && entrada.resultado_ate < hoje);
  if (parado) {
    alertas.push(`os resultados param em ${entrada.resultado_ate} e hoje é ${hoje}. Os zeros abaixo podem ser dado parado, e nenhum corte é proposto nesta rodada.`);
  }

  // Com `fonte` preenchida, resultado ausente é leitura que faltou, e zero só
  // vale escrito. Extrato sem `fonte` segue lendo ausente como zero, como antes.
  const semLeitura = (a) => Boolean(entrada.fonte) && a.ativo !== false && a.resultados == null;
  const naoLidos = (entrada.anuncios ?? []).filter(semLeitura).length;
  if (naoLidos > 0) {
    alertas.push(`resultado não lido: ${naoLidos} anúncio(s) ativo(s) vieram sem o campo resultados. Campo ausente quer dizer que a leitura faltou, então nenhum deles recebe corte nesta rodada. Pra julgar, traga o número de resultados de cada anúncio, pela ferramenta do conector ou pelo export.`);
  }
  const semGasto = (entrada.anuncios ?? []).filter((a) => a.ativo !== false && valorLido(a.gasto) === null);
  if (semGasto.length > 0) {
    alertas.push(`gasto não lido: ${semGasto.length} anúncio(s) ativo(s) vieram sem o número do gasto: ${nomes(semGasto)}. Pode ser leitura que faltou ou anúncio que não gastou nada, então a régua não julgou nenhum deles. Confira o gasto de cada um e escreva no extrato, com 0 quando a leitura disser zero.`);
  }
  const portao = portaoDoRastreio(entrada, objetivo);
  if (portao) alertas.push(portao.alerta);

  // Sem a verba da campanha nem a do conjunto a fatia vira zero, e o guarda `fatia > 0`
  // desliga o único corte por retorno que existe. A regra pode desligar; o que
  // não pode é desligar calada, porque o texto sai tranquilizador em cima de um
  // anúncio que está queimando dinheiro.
  const limiteSemResultado = ticket * metodo.corte.tickets_sem_resultado;
  let cegos = 0;
  const entregas = [];

  const quadro = (entrada.anuncios ?? []).map((a) => {
    const { chave, valor: verba } = verbaDe(a);
    const fatia = verba / (donos.get(chave).ativos || 1);
    // Só perde alguma coisa quem chegaria até a regra da fatia: anúncio pausado
    // nunca recebe corte, quem gastou menos de um ticket ainda não foi julgado,
    // e quem gastou mais de um ticket sem resultado já caiu antes dela.
    const gastoA = valorLido(a.gasto) ?? 0;
    const decididoAntes = a.ativo === false || gastoA < ticket
      || (Number(a.resultados || 0) === 0 && gastoA > limiteSemResultado);
    if (fatia <= 0 && !decididoAntes) cegos += 1;
    const receita = receitaDoAnuncio(a, { objetivo, ticket });
    const semana = a.semana
      ? { ...a.semana, receita: receitaDoAnuncio(a.semana, { objetivo, ticket }) }
      : undefined;
    const v = faixaDoAnuncio({ ...a, receita, semana }, {
      ticket, empate, metodo, perfil: regua.perfil, fatia,
      nome_resultado: nomeDoResultado(objetivo, 1),
    });

    // Quatro razões pra rebaixar um CRITICO, todas de honestidade: anúncio já
    // pausado não se pausa de novo, resultado que faltou na leitura fica fora
    // da conta, dado parado julgaria o atraso do arquivo em vez do anúncio, e
    // pixel parado julgaria o rastreio em vez do anúncio.
    let { faixa, acao, motivo, protegido_por } = v;
    if (faixa === 'CRITICO' && a.ativo === false) {
      faixa = 'RONDA'; acao = 'nada a fazer'; protegido_por = 'ja_pausado';
      motivo = `${v.motivo}, e este anúncio já está pausado`;
    } else if (faixa === 'CRITICO' && semLeitura(a)) {
      faixa = 'RONDA'; acao = 'deixar rodar, vigiado'; protegido_por = 'sem_leitura';
      motivo = `gastou ${brl(gastoA)} e o resultado não foi lido (o extrato veio sem o campo resultados): nenhum corte proposto`;
    } else if (faixa === 'CRITICO' && parado) {
      faixa = 'RONDA'; acao = 'deixar rodar, vigiado'; protegido_por = 'dado_parado';
      motivo = `${v.motivo}, e o dado está parado: nenhum corte proposto`;
    } else if (faixa === 'CRITICO' && portao) {
      faixa = 'RONDA'; acao = 'deixar rodar, vigiado'; protegido_por = 'rastreio';
      motivo = `${v.motivo}, ${portao.sufixo}: nenhum corte proposto`;
    } else if (faixa === 'PASSE' && (a.ativo === false || a.campanha_ativa === false)) {
      // Verba nova não chega em anúncio pausado: vai pros outros da campanha.
      acao = 'decidir se liga de novo, antes de pensar em verba';
    } else if (faixa === 'PASSE') {
      acao = antesDaVerba(chave) ?? acao;
    }
    const entrega = entregaDoAnuncio(a, entrada);
    if (entrega) {
      ({ acao, motivo } = entrega);
      entregas.push({ nome: a.nome ?? a.id, ...entrega });
    }

    const linha = {
      id: a.id, nome: a.nome ?? a.id, faixa, acao, motivo, protegido_por,
      gasto: gastoA, resultados: Number(a.resultados || 0),
      roas: gastoA > 0 ? receita / gastoA : null,
    };
    // O dinheiro queimado: o gasto que o ponto de empate não cobre. Quem não
    // trouxe resultado nenhum queima o gasto inteiro.
    if (faixa === 'CRITICO') linha.queimado = Math.max(0, Math.round(gastoA - receita / empate.piso));
    return linha;
  });

  if (cegos > 0) {
    alertas.push(`${cegos} anúncio(s) estão sem orcamento_dia_campanha, então neles a regra de corte por retorno ficou desligada e nenhum pode ser condenado por retorno ruim nesta rodada. Pra destravar, traga o orçamento diário da campanha e o campo campanha de cada anúncio.`);
  }

  const semEntrega = entregas.filter((x) => x.estado === 'sem_entrega');
  if (semEntrega.length > 0) {
    alertas.push(`ligado e sem entregar: ${semEntrega.length} anúncio(s) sem gastar nada: ${nomes(semEntrega)}. Olhe nesta ordem, no Gerenciador de Anúncios: se a Meta reprovou o anúncio, se o pagamento da conta falhou e se a campanha ou o conjunto por cima está pausado ou já terminou. Se nada disso aparecer, a campanha pode estar dando a verba toda pra outro anúncio dela.`);
  }
  const perguntas = entregas.filter((x) => x.estado === 'pergunta');
  if (perguntas.length > 0) {
    const lista = perguntas.map((x) => `${x.nome} (falta ${x.falta.join(', ')})`).join('; ');
    alertas.push(`ligado e sem entregar, a conferir: ${lista}. Com gasto zero, pode ser anúncio novo, desligado por cima ou sem entregar. Traga no extrato o campo que falta, ou pergunte à pessoa, e rode de novo.`);
  }

  // Teto de dez. Bater no teto é sinal de régua errada, e não de dia ruim: uma
  // lista de quinze cortes quer dizer que o ticket está errado.
  const cortes = quadro.filter((x) => x.faixa === 'CRITICO').length;
  const teto_batido = cortes > metodo.teto_de_acoes;
  if (teto_batido) {
    alertas.push(`${cortes} anúncios caíram em CRITICO nesta rodada, acima do teto de ${metodo.teto_de_acoes}. Antes de pausar qualquer coisa, confira o ticket: régua errada derruba a conta inteira.`);
    // Teto batido não entrega lista de corte: nem no texto, nem no --json.
    for (const x of quadro.filter((q) => q.faixa === 'CRITICO')) {
      x.faixa = 'RONDA'; x.acao = 'conferir o ticket'; x.protegido_por = 'teto';
      x.motivo = `${x.motivo}, e o teto de cortes bateu: nenhum corte proposto`;
      delete x.queimado;
    }
    // A verba espera junto: o PASSE saiu da mesma régua que o teto pôs em dúvida.
    for (const x of quadro.filter((q) => q.faixa === 'PASSE')) x.acao = 'conferir o ticket antes de mexer na verba';
  }

  // A fila do corte: o quadro segue na ordem do extrato, e a fila põe na
  // frente quem mais queima dinheiro. Empate de valor fica na ordem do extrato.
  const fila_critica = quadro.filter((x) => x.faixa === 'CRITICO')
    .sort((x, y) => y.queimado - x.queimado).map((x) => x.id);

  return {
    quadro, empate,
    frescor: { resultado_ate: entrada.resultado_ate ?? null, gasto_lido_em: entrada.gasto_lido_em ?? null, parado },
    alertas, teto_batido, cego_por_orcamento: cegos > 0, fila_critica,
  };
}
