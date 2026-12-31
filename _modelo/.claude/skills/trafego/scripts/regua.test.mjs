// Testes da leitura da régua e do texto do quadro.
// Rodar: node --test _modelo/.claude/skills/trafego/scripts/regua.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerRegua, textoDoQuadro, conferirConta } from './regua.mjs';
import { quadroDe } from './faixas.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const REGUA_MD = [
  '# Régua de tráfego',
  '',
  'Bloco lido pelo /trafego. Edite os valores e mantenha os nomes.',
  '',
  '```regua',
  'objetivo: conversa',
  'perfil: local',
  'ticket: 60',
  'margem_minima: 0',
  'origem_do_resultado: meta',
  'contas: 123456789012345, 987654321098765',
  '```',
  '',
  '## Como cheguei nesse ticket',
  'De cada 10 conversas, 3 viram paciente. Cada paciente paga R$ 800, e 25% pode ir pra anúncio.',
].join('\n');

test('lê o bloco da régua e ignora o texto em volta', () => {
  const r = lerRegua(REGUA_MD);
  assert.equal(r.objetivo, 'conversa');
  assert.equal(r.perfil, 'local');
  assert.equal(r.ticket, 60);
  assert.equal(r.margem_minima, 0);
  assert.deepEqual(r.contas, ['123456789012345', '987654321098765']);
});

test('régua sem bloco avisa o que fazer em vez de devolver vazio', () => {
  assert.throws(() => lerRegua('# só um título\n\nnada aqui'), /bloco .*regua/i);
});

test('régua sem ticket avisa, porque sem ticket não existe corte', () => {
  assert.throws(() => lerRegua('```regua\nobjetivo: conversa\n```'), /ticket/i);
});

test('o texto do quadro abre pelo placar e traz o motivo de cada corte', () => {
  const entrada = { conta: '1', ate: '2026-09-18', hoje: '2026-09-18', resultado_ate: '2026-09-18',
    anuncios: [{ id: 'a', nome: 'dentista-01', gasto: 70, resultados: 0 }] };
  const txt = textoDoQuadro(quadroDe(entrada, lerRegua(REGUA_MD)), lerRegua(REGUA_MD));
  assert.match(txt, /CRITICO/);
  assert.match(txt, /dentista-01/);
  assert.match(txt, /mais de 1 ticket/);
  assert.match(txt, /pode ir/i);
});

// Todo `.md` deste kit é CRLF, e a régua é o único markdown que o código lê em
// produção. Hoje o parse aguenta porque o `\s*$` do regex engole o `\r`, e isso
// é acidente e não garantia: sem este teste, uma refatoração da quebra de linha
// reintroduz em silêncio o bug que já apareceu três vezes no licoes.md.
test('régua com quebra de linha do Windows é lida igual', () => {
  const r = lerRegua(REGUA_MD.split('\n').join('\r\n'));
  assert.equal(r.ticket, 60);
  assert.equal(r.objetivo, 'conversa');
  assert.deepEqual(r.contas, ['123456789012345', '987654321098765']);
});

test('com o teto batido, o texto não entrega lista de corte nenhuma', () => {
  const anuncios = Array.from({ length: 11 }, (_, i) => ({ id: `a${i}`, nome: `an-${i}`, gasto: 70, resultados: 0 }));
  const entrada = { conta: '1', ate: '2026-09-18', hoje: '2026-09-18', resultado_ate: '2026-09-18', anuncios };
  const regua = lerRegua(REGUA_MD);
  const txt = textoDoQuadro(quadroDe(entrada, regua), regua);
  assert.match(txt, /confira o ticket/i);
  assert.doesNotMatch(txt, /Proposta: pausar/);
  assert.doesNotMatch(txt, /CRITICO \(/);
});

test('proposta de corte com régua de leads ou local avisa que a régua é dedução', () => {
  const entrada = { conta: '1', ate: '2026-09-18', hoje: '2026-09-18', resultado_ate: '2026-09-18',
    anuncios: [{ id: 'a', nome: 'queimando', gasto: 70, resultados: 0 }] };
  const local = lerRegua(REGUA_MD);
  const leads = lerRegua(REGUA_MD.replace('perfil: local', 'perfil: leads'));
  const low = lerRegua(REGUA_MD.replace('perfil: local', 'perfil: low_ticket'));
  assert.equal(leads.perfil, 'leads');
  assert.equal(low.perfil, 'low_ticket');
  for (const regua of [local, leads]) {
    const txt = textoDoQuadro(quadroDe(entrada, regua), regua);
    assert.match(txt, /Proposta: pausar/);
    assert.match(txt, /dedução do método/);
  }
  const txtLow = textoDoQuadro(quadroDe(entrada, low), low);
  assert.match(txtLow, /Proposta: pausar/);
  assert.doesNotMatch(txtLow, /dedução/);
});

test('sem nada a cortar, o texto diz isso e não inventa proposta', () => {
  const entrada = { conta: '1', ate: '2026-09-18', hoje: '2026-09-18', resultado_ate: '2026-09-18',
    anuncios: [{ id: 'a', nome: 'novinho', gasto: 20, resultados: 0 }] };
  const regua = lerRegua(REGUA_MD);
  const txt = textoDoQuadro(quadroDe(entrada, regua), regua);
  assert.match(txt, /Nada a cortar/i);
  assert.doesNotMatch(txt, /Proposta: pausar/);
});

const REGUA_COMPRA = [
  '```regua',
  'objetivo: compra',
  'perfil: low_ticket',
  'ticket: 40',
  'margem_minima: 0',
  'origem_do_resultado: meta',
  'contas: 123456789012345',
  '```',
].join('\n');

function extratoB(anuncio) {
  return { conta: '123456789012345', de: '2026-09-19', ate: '2026-09-19', hoje: '2026-09-19',
    resultado_ate: '2026-09-19', anuncios: [anuncio] };
}

test('sem o orçamento da campanha o texto avisa da cegueira e larga a frase de tranquilidade', () => {
  const regua = lerRegua(REGUA_COMPRA);
  const txt = textoDoQuadro(quadroDe(extratoB(
    { id: 'b1', nome: 'queimando', gasto: 5000, resultados: 50, receita: 1000, ativo: true },
  ), regua), regua);
  assert.match(txt, /orcamento_dia_campanha/);
  assert.match(txt, /corte por retorno/);
  assert.doesNotMatch(txt, /Nada a cortar/i);
});

test('com o orçamento da campanha o aviso some, e o texto continua entregando o corte', () => {
  const regua = lerRegua(REGUA_COMPRA);
  const txt = textoDoQuadro(quadroDe(extratoB(
    { id: 'b1', nome: 'queimando', gasto: 5000, resultados: 50, receita: 1000, campanha: 'c1', orcamento_dia_campanha: 6000, ativo: true },
  ), regua), regua);
  // Teste negativo: sem conferir que a saída veio cheia, o "não apareceu" passa
  // por verde num texto vazio.
  assert.ok(txt.trim().length > 0);
  assert.match(txt, /queimando/);
  assert.match(txt, /Proposta: pausar/);
  assert.doesNotMatch(txt, /orcamento_dia_campanha/);
});

// Trava 6 da spec: a régua só olha conta declarada. O campo `contas` era
// parseado e nunca comparado com nada, então a proteção existia no papel e não
// no código. Julgar a conta de outro negócio com esta régua erra o ticket, o
// piso e o corte de uma vez, e por isso recusar é melhor que responder.
test('conta do extrato fora da lista declarada é recusada, com os dois números na mensagem', () => {
  const c = conferirConta({ conta: '999999999999999' }, lerRegua(REGUA_MD));
  assert.equal(c.ok, false);
  assert.match(c.erro, /999999999999999/);
  assert.match(c.erro, /123456789012345/);
});

test('conta declarada passa sem aviso nenhum', () => {
  const c = conferirConta({ conta: '987654321098765' }, lerRegua(REGUA_MD));
  // Teste negativo: confere que a conferência rodou de verdade antes de
  // celebrar a ausência de aviso.
  assert.equal(c.ok, true);
  assert.equal(c.conferida, true);
  assert.equal(c.aviso, null);
});

test('régua sem contas declaradas aceita e segue, com aviso de uma linha', () => {
  const semContas = lerRegua(REGUA_MD.replace('contas: 123456789012345, 987654321098765', 'perfil: local'));
  assert.deepEqual(semContas.contas, []);
  const c = conferirConta({ conta: '999999999999999' }, semContas);
  assert.equal(c.ok, true);
  assert.equal(c.conferida, false);
  assert.ok(c.aviso && c.aviso.length > 0);
  assert.match(c.aviso, /contas/);
});

test('extrato sem o campo conta segue com aviso, porque não há o que comparar', () => {
  const c = conferirConta({ anuncios: [] }, lerRegua(REGUA_MD));
  assert.equal(c.ok, true);
  assert.equal(c.conferida, false);
  assert.ok(c.aviso && c.aviso.length > 0);
});

test('com dado parado, o aviso vem na primeira linha do texto', () => {
  const entrada = { conta: '1', ate: '2026-09-18', hoje: '2026-09-18', resultado_ate: '2026-09-16',
    anuncios: [{ id: 'a', nome: 'dentista-01', gasto: 70, resultados: 0 }] };
  const txt = textoDoQuadro(quadroDe(entrada, lerRegua(REGUA_MD)), lerRegua(REGUA_MD));
  assert.match(txt.split('\n')[0], /param em 2026-09-16/);
});

// A trava 6 age no bloco de linha de comando, entao ela so se prova rodando o
// script como processo. Testar o modulo direto deixa a ligacao sem cobertura, e
// quando ela cai a regua nao fica calada: ela julga a conta de outro negocio
// com o ticket e o corte errados, e imprime a proposta com confianca total.
const SCRIPT_CLI = fileURLToPath(new URL('./regua.mjs', import.meta.url));

function rodarCLI(reguaTexto, dados) {
  const pasta = mkdtempSync(join(tmpdir(), 'trafego-cli-'));
  try {
    const fRegua = join(pasta, 'regua.md');
    const fDados = join(pasta, 'dados.json');
    writeFileSync(fRegua, reguaTexto, 'utf8');
    writeFileSync(fDados, JSON.stringify(dados), 'utf8');
    const r = spawnSync(process.execPath, [SCRIPT_CLI, '--dados', fDados, '--regua', fRegua], { encoding: 'utf8' });
    return { code: r.status, saida: r.stdout ?? '', erro: r.stderr ?? '' };
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
}

const ANUNCIOS_CLI = {
  anuncios: [{ id: 'a', nome: 'dentista-01', gasto: 70, resultados: 0, campanha: 'C', orcamento_dia_campanha: 100 }],
};

test('o script recusa extrato de conta que a régua não declara', () => {
  const r = rodarCLI(REGUA_MD, { conta: '999999999999999', ...ANUNCIOS_CLI });
  assert.equal(r.code, 1, 'conta de fora precisa sair com código de erro');
  assert.ok(r.erro.includes('999999999999999'), 'a mensagem precisa dizer qual conta veio no extrato');
  assert.ok(r.erro.includes('nada foi julgado aqui'), 'a mensagem precisa deixar claro que ninguém foi julgado');
  assert.equal(r.saida.trim(), '', 'nenhum quadro pode sair quando o extrato é de outro negócio');
});

test('o script julga normalmente quando a conta está declarada', () => {
  const r = rodarCLI(REGUA_MD, { conta: '123456789012345', ...ANUNCIOS_CLI });
  assert.equal(r.code, 0);
  assert.ok(r.saida.length > 0, 'o quadro não pode sair vazio');
  assert.ok(r.saida.includes('Quadro de'), 'o quadro precisa sair de verdade');
});

// 5.102 (bloco C, D24): o texto lista o CRITICO pela fila do dinheiro queimado, do
// maior pro menor, e o quadro do JSON segue na ordem do extrato.
test('fila do CRITICO no texto: do maior pro menor, com R$ X sem retorno', () => {
  const regua = lerRegua(REGUA_COMPRA);
  const entrada = { conta: '123456789012345', ate: '2026-12-15', hoje: '2026-12-15', resultado_ate: '2026-12-15', anuncios: [
    { id: 'a', nome: 'an-a', gasto: 300, resultados: 5, receita: 240, campanha: 'c1', orcamento_dia_campanha: 400, ativo: true },
    { id: 'b', nome: 'an-b', gasto: 100, resultados: 0, ativo: true },
    { id: 'c', nome: 'an-c', gasto: 1500, resultados: 0, ativo: true },
  ] };
  const resultado = quadroDe(entrada, regua);
  assert.deepEqual(resultado.quadro.map((x) => x.id), ['a', 'b', 'c']);
  const txt = textoDoQuadro(resultado, regua);
  assert.match(txt, /CRITICO \(3\)/);
  assert.ok(txt.includes('  an-c: R$ 1.500 sem retorno. gastou'), txt);
  assert.ok(txt.includes('  an-b: R$ 100 sem retorno. gastou'), txt);
  assert.ok(txt.includes('  an-a: R$ 60 sem retorno. retorno 0.80'), txt);
  assert.ok(txt.indexOf('an-c:') < txt.indexOf('an-b:') && txt.indexOf('an-b:') < txt.indexOf('an-a:'), 'a fila sai do maior pro menor');
});

test('extrato do conector sem rastreio em compra: o aviso abre o texto e nenhuma pausa sai', () => {
  const regua = lerRegua(REGUA_COMPRA);
  const entrada = { conta: '123456789012345', fonte: 'conector', ate: '2026-12-15', hoje: '2026-12-15', resultado_ate: '2026-12-15',
    anuncios: [{ id: 'q', nome: 'queimando', gasto: 70, resultados: 0, ativo: true }] };
  const txt = textoDoQuadro(quadroDe(entrada, regua), regua);
  assert.match(txt.split('\n')[0], /rastreio não conferido/);
  assert.match(txt, /queimando/);
  assert.doesNotMatch(txt, /Proposta: pausar/);
});

test('régua sem contas preenchidas segue, e avisa que não conferiu', () => {
  const semContas = REGUA_MD.replace('contas: 123456789012345, 987654321098765', 'contas: ');
  const r = rodarCLI(semContas, { conta: '999999999999999', ...ANUNCIOS_CLI });
  assert.equal(r.code, 0, 'quem ainda não preencheu contas não pode ficar travado');
  assert.ok(r.saida.length > 0, 'o quadro não pode sair vazio');
  assert.ok(r.saida.includes('sem a linha `contas` preenchida'), 'o aviso precisa aparecer no quadro');
});

// 5.103 (bloco C, D11): a decisão da ata que venceu abre o quadro, antes até dos avisos,
// com o antes (baseline da ata) e o agora (a semana do extrato de hoje).
const ATA_VENCIDA = {
  data: '2026-12-08', anuncio: 'v1', faixa: 'CRITICO', motivo: 'gastou sem retorno', resposta: 'pausa', via: 'conector',
  baseline: { gasto: 300, resultados: 2, custo_por_resultado: 150 }, reavaliar_em: '2026-12-15',
};

test('5.103 D11: a ata vencida abre o quadro, antes dos avisos, com o antes e o agora', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'trafego-cli-'));
  try {
    const fRegua = join(pasta, 'regua.md');
    const fDados = join(pasta, 'dados.json');
    const fAta = join(pasta, 'decisoes.jsonl');
    writeFileSync(fRegua, REGUA_COMPRA, 'utf8');
    // conector sem rastreio em compra: o aviso de rastreio aparece, e a reavaliação vem antes dele
    writeFileSync(fDados, JSON.stringify({ conta: '123456789012345', fonte: 'conector', ate: '2026-12-15', hoje: '2026-12-16', resultado_ate: '2026-12-15',
      anuncios: [{ id: 'v1', nome: 'video-depoimento', gasto: 20, resultados: 1, ativo: true, semana: { gasto: 80, resultados: 2 } }] }), 'utf8');
    writeFileSync(fAta, JSON.stringify(ATA_VENCIDA) + '\n', 'utf8');
    const r = spawnSync(process.execPath, [SCRIPT_CLI, '--dados', fDados, '--regua', fRegua, '--ata', fAta], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const linhas = r.stdout.split('\n');
    assert.ok(linhas.length > 3, 'o quadro não pode sair vazio');
    assert.equal(linhas[0], 'REAVALIAR HOJE (1)');
    assert.ok(linhas[1].startsWith('  video-depoimento: combinamos reavaliar hoje. Em 2026-12-08: CRITICO, pausa.'), linhas[1]);
    assert.ok(linhas[1].includes('Antes, nos 7 dias da decisão: R$ 300,00 de gasto, 2 resultado(s), R$ 150,00 por resultado.'), linhas[1]);
    assert.ok(linhas[1].includes('Agora, nos últimos 7 dias: R$ 80,00 de gasto, 2 resultado(s), R$ 40,00 por resultado.'), linhas[1]);
    const aviso = r.stdout.indexOf('AVISO:');
    assert.ok(aviso > 0, 'canário: o extrato precisa levantar um aviso pra ordem valer alguma coisa');
    assert.ok(r.stdout.indexOf('REAVALIAR HOJE') < aviso, 'a reavaliação vem antes dos avisos');
    // no JSON a lista vai junto, pra outra ferramenta ler
    const j = spawnSync(process.execPath, [SCRIPT_CLI, '--dados', fDados, '--regua', fRegua, '--ata', fAta, '--json'], { encoding: 'utf8' });
    assert.deepEqual(JSON.parse(j.stdout).reavaliar.map((x) => x.anuncio), ['v1']);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});

test('5.103 D11: sem decisão vencida o quadro abre como antes', () => {
  const regua = lerRegua(REGUA_COMPRA);
  const entrada = { conta: '123456789012345', fonte: 'conector', ate: '2026-12-15', hoje: '2026-12-15', resultado_ate: '2026-12-15',
    anuncios: [{ id: 'q', nome: 'queimando', gasto: 70, resultados: 0, ativo: true }] };
  const resultado = { ...quadroDe(entrada, regua), reavaliar: [] };
  const txt = textoDoQuadro(resultado, regua);
  assert.match(txt.split('\n')[0], /rastreio não conferido/);
  assert.doesNotMatch(txt, /REAVALIAR HOJE/);
});

// 5.118 (tarefa 4): o ticket "1.500" era lido como R$ 1,50 e o quadro propunha pausar
// anúncio são; "1.500,00" e "R$ 1.500" caíam no recado falso de ticket ausente.
const reguaCom = (...linhas) => lerRegua(['```regua', 'objetivo: compra', ...linhas, '```'].join('\n'));

test('5.118 ticket em reais: milhar com ponto, centavo com vírgula e R$ na frente leem certo', () => {
  for (const [escrito, vale] of [
    ['40', 40], ['1500', 1500], ['1.500', 1500], ['1.500,00', 1500], ['1500,50', 1500.5], ['1500.50', 1500.5], ['2.350,90', 2350.9],
    ['R$ 319', 319], ['R$ 1.500', 1500], ['59,90', 59.9], ['12.345.678,90', 12345678.9], ['2 mil', 2000],
  ]) assert.equal(reguaCom(`ticket: ${escrito}`).ticket, vale, escrito);
});

test('5.118 ticket ilegível: o recado diz a linha e o que esperava, e nada se adivinha', () => {
  assert.equal(reguaCom('ticket: 1.500').ticket, 1500, 'canário: o mesmo bloco com valor legível passa');
  for (const escrito of ['mil e quinhentos', '1,500', '1.50.00', '1.5000', '0.900', '-40', '1500 por venda']) {
    assert.throws(() => reguaCom(`ticket: ${escrito}`), (e) => {
      assert.ok(e.message.includes(`\`ticket: ${escrito}\``), `sem a linha: ${e.message}`);
      assert.match(e.message, /Esperava um valor em reais/, escrito);
      return true;
    });
  }
  // zero é legível, e ticket zero segue sendo falta de ticket
  assert.throws(() => reguaCom('ticket: 0'), /sem `ticket`/);
});

test('5.118 cobertura: fração com ponto ou vírgula, e porcentagem só com o sinal', () => {
  const ler = (escrito) => reguaCom('ticket: 40', `cobertura: ${escrito}`).cobertura;
  for (const [escrito, vale] of [['0.9', 0.9], ['0,9', 0.9], ['0.900', 0.9], ['90%', 0.9], ['87,5%', 0.875], ['1', 1], ['0', 0]]) {
    assert.equal(ler(escrito), vale, escrito);
  }
  // 90 sem o sinal pode ser 90% ou 0,9 mal digitado, e 0,9% seria cobertura quase zero
  for (const escrito of ['90', '1.5', '120%', '0,9%', 'quase tudo']) {
    assert.throws(() => ler(escrito), (e) => e.message.includes(`\`cobertura: ${escrito}\``) && e.message.includes('como 87%'), escrito);
  }
});

// Quem tem margem de 8% faz a conta e escreve 12.5, e a saída que o recado dava era pôr 0, que aprova anúncio no prejuízo.
test('5.118 margem_minima: retorno mínimo de 0 a 10, ou a margem com o sinal, que a régua faz a conta', () => {
  const ler = (escrito) => reguaCom('ticket: 40', `margem_minima: ${escrito}`).margem_minima;
  for (const [escrito, vale] of [['0', 0], ['0.9', 0.9], ['0,9', 0.9], ['2.5', 2.5], ['2,5', 2.5], ['3.33', 3.33], ['10', 10], ['40%', 2.5], ['8%', 12.5], ['12,5 %', 8], ['100%', 1]]) {
    assert.equal(ler(escrito), vale, escrito);
  }
  // 12.5 pode ser a conta de quem tem margem de 8% ou a margem mal digitada: o recado pede o sinal
  for (const escrito of ['90', '12.5', '10,5', '0%', '0,4%', '120%']) {
    assert.throws(() => ler(escrito), (e) => e.message.includes(`\`margem_minima: ${escrito}\``) && e.message.includes('1 dividido pela margem') && e.message.includes('a margem com o sinal, como 8%'), escrito);
  }
});

const DIA_518 = { conta: '123456789012345', de: '2026-12-15', ate: '2026-12-15', hoje: '2026-12-15', resultado_ate: '2026-12-15' };

test('5.118 pelo script: ticket 1.500 com R$ 200 gastos fica em RONDA, e valor ilegível sai 1 sem quadro', () => {
  const dados = { ...DIA_518, anuncios: [{ id: 'a', nome: 'anuncio-bom', gasto: 200, resultados: 0, ativo: true }] };
  const com = (ticket) => rodarCLI(REGUA_COMPRA.replace('ticket: 40', `ticket: ${ticket}`), dados);
  assert.match(com('40').saida, /Proposta: pausar 1 /, 'canário: com ticket 40 o mesmo anúncio cai');
  const caro = com('1.500');
  assert.equal(caro.code, 0, caro.erro);
  assert.ok(caro.saida.includes('Ticket R$ 1500,00'), caro.saida);
  assert.match(caro.saida, /RONDA \(1\)/);
  assert.doesNotMatch(caro.saida, /CRITICO|Proposta: pausar/);
  const ilegivel = com('mil e quinhentos');
  assert.equal(ilegivel.code, 1);
  assert.equal(ilegivel.saida.trim(), '', 'nenhum quadro sai de régua que não foi entendida');
  assert.ok(ilegivel.erro.includes('`ticket: mil e quinhentos`'), ilegivel.erro);
});

// O mesmo "1.500", na outra porta: o Number lê o texto como um e meio, e a receita
// de mil e quinhentos viraria R$ 1,50 e derrubaria anúncio que vende.
test('5.118 extrato com número em texto: "1.500", vírgula e R$ são recusados, com o anúncio e o campo', () => {
  const bom = { id: 'a', nome: 'campeao', gasto: 100, resultados: 6, receita: '1500.5', campanha: 'c1', orcamento_dia_campanha: 150, ativo: true, semana: { gasto: '700', resultados: 30 } };
  const rodar = (muda) => rodarCLI(REGUA_COMPRA, { ...DIA_518, anuncios: [{ ...bom, ...muda }] });
  const certo = rodar({});
  assert.equal(certo.code, 0, certo.erro);
  assert.match(certo.saida, /PASSE \(1\)/, 'canário: número simples entre aspas segue lido');
  for (const [campo, muda, veio] of [
    ['receita', { receita: '1.500' }, '1.500'], ['gasto', { gasto: 'R$ 100' }, 'R$ 100'], ['orcamento_dia_campanha', { orcamento_dia_campanha: '150,00' }, '150,00'],
    ['resultados', { resultados: '' }, ''], ['semana.gasto', { semana: { gasto: '1.200,00', resultados: 30 } }, '1.200,00'],
    ['semana.resultados', { semana: { gasto: 700, resultados: '1.500' } }, '1.500'], ['semana.receita', { semana: { gasto: 700, resultados: 30, receita: '1.500' } }, '1.500'],
    ['gasto_ontem', { gasto_ontem: '1.500' }, '1.500'], ['orcamento_dia_conjunto', { orcamento_dia_conjunto: '1.500' }, '1.500'],
  ]) {
    const r = rodar(muda);
    assert.equal(r.code, 1, campo);
    assert.equal(r.saida.trim(), '', campo);
    assert.ok(r.erro.includes(`${campo} "${veio}" no anúncio campeao`), r.erro);
  }
});

// Sem aspas o JSON já entrega um e meio, e R$ 1.500 de receita viravam corte de anúncio que vende.
test('5.118 extrato com 1.500 sem aspas é recusado antes de qualquer conta', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'trafego-cli-'));
  try {
    writeFileSync(join(pasta, 'regua.md'), REGUA_COMPRA, 'utf8');
    const rodar = (receita) => {
      const texto = JSON.stringify({ ...DIA_518, anuncios: [{ id: 'a', nome: 'campeao', gasto: 300, resultados: 6, receita: 777, campanha: 'c1', orcamento_dia_campanha: 400, ativo: true }] }, null, 2);
      writeFileSync(join(pasta, 'dados.json'), texto.replace('777', receita), 'utf8');
      return spawnSync(process.execPath, [SCRIPT_CLI, '--dados', join(pasta, 'dados.json'), '--regua', join(pasta, 'regua.md'), '--ata', join(pasta, 'sem-ata.jsonl')], { encoding: 'utf8' });
    };
    assert.match(rodar('1500').stdout, /PASSE \(1\)/, 'canário: escrito certo, ele passa');
    for (const escrito of ['1.500', '1.500,00']) {
      const r = rodar(escrito);
      assert.equal(r.status, 1, escrito);
      assert.equal(r.stdout.trim(), '', escrito);
      assert.match(r.stderr, /receita 1\.500/, escrito);
    }
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});

test('5.118 pelo script: a verba que subiu ontem na ata segura o PASSE de hoje', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'trafego-cli-'));
  try {
    writeFileSync(join(pasta, 'regua.md'), REGUA_COMPRA, 'utf8');
    writeFileSync(join(pasta, 'dados.json'), JSON.stringify({ ...DIA_518, anuncios: [{ id: 'a', nome: 'campeao', gasto: 300, resultados: 6, receita: 1500, campanha: 'c1', orcamento_dia_campanha: 480, ativo: true }] }), 'utf8');
    const rodar = (data) => {
      writeFileSync(join(pasta, 'ata.jsonl'), JSON.stringify({ data, anuncio: 'a', faixa: 'PASSE', resposta: 'sim', campanha: 'c1', verba_de: 400, verba_pra: 480 }) + '\n', 'utf8');
      return spawnSync(process.execPath, [SCRIPT_CLI, '--dados', join(pasta, 'dados.json'), '--regua', join(pasta, 'regua.md'), '--ata', join(pasta, 'ata.jsonl')], { encoding: 'utf8' }).stdout;
    };
    assert.match(rodar('2026-12-13'), /O que fazer: subir a verba da campanha/, 'canário: dois dias depois ele libera');
    assert.match(rodar('2026-12-14'), /O que fazer: esperar até 2026-12-16: a verba da campanha subiu de R\$ 400,00 pra R\$ 480,00 em 2026-12-14\./);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});

const QUATRO_FAIXAS = { ...DIA_518, anuncios: [
  { id: 'r', nome: 'novinho', gasto: 10, resultados: 0, ativo: true },
  { id: 'v', nome: 'cansado', gasto: 100, resultados: 3, receita: 400, ctr: 0.8, ctr_base: 1, cpm: 30, cpm_base: 31, campanha: 'c5', orcamento_dia_campanha: 400, ativo: true },
  { id: 'p', nome: 'campeao', gasto: 100, resultados: 6, receita: 900, campanha: 'c4', orcamento_dia_campanha: 400, ativo: true },
  { id: 'c', nome: 'queimando', gasto: 70, resultados: 0, ativo: true },
] };

test('5.118 ordem do texto: CRITICO, PASSE, AVISO e RONDA', () => {
  const regua = lerRegua(REGUA_COMPRA);
  const txt = textoDoQuadro(quadroDe(QUATRO_FAIXAS, regua), regua);
  assert.deepEqual([...txt.matchAll(/^([A-Z]+) \(\d+\)$/gm)].map((m) => m[1]), ['CRITICO', 'PASSE', 'AVISO', 'RONDA']);
});

test('5.118 PASSE no texto: a linha diz quanto subir, em reais, e quanto esperar', () => {
  const regua = lerRegua(REGUA_COMPRA);
  const linha = textoDoQuadro(quadroDe(QUATRO_FAIXAS, regua), regua).split('\n').find((l) => l.startsWith('  campeao:')) ?? '';
  assert.ok(linha.includes('6 venda(s) com retorno 9.00'), `canário: a linha do campeão traz o motivo: ${linha}`);
  assert.ok(linha.includes('de R$ 400,00 pra no máximo R$ 480,00 por dia'), linha);
  assert.ok(linha.includes('esperar de 2 a 3 dias'), linha);
});

test('5.118 teto de cortes batido: o PASSE manda conferir o ticket, no texto e no quadro', () => {
  const regua = lerRegua(REGUA_COMPRA);
  const campeao = QUATRO_FAIXAS.anuncios[2];
  const r = quadroDe({ ...DIA_518, anuncios: [campeao, ...Array.from({ length: 11 }, (_, i) => ({ id: `q${i}`, gasto: 70, resultados: 0, ativo: true }))] }, regua);
  assert.equal(r.teto_batido, true, 'canário: onze cortes batem o teto');
  assert.equal(r.quadro[0].faixa, 'PASSE');
  assert.match(r.quadro[0].acao, /conferir o ticket/);
  const txt = textoDoQuadro(r, regua);
  assert.ok(txt.includes('campeao: 6 venda(s)'), txt);
  assert.doesNotMatch(txt, /subir a verba/);
});
