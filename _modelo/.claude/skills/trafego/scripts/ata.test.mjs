// Testes da ata do /trafego (rodada 5.103, D11): baseline, reavaliar_em, a regra de vencida
// copiada do mercado-livre e a linha antiga, de antes dos campos novos.
// Rodar: node --test --test-reporter=tap _modelo/.claude/skills/trafego/scripts/ata.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  PRAZO_PADRAO_DIAS, decisoesVigentes, estadoDaDecisao, lerAta, montarLinha, reavaliacoes, semanaDe, somarDias,
} from './ata.mjs';

const SCRIPT = fileURLToPath(new URL('./ata.mjs', import.meta.url));
const EXTRATO = {
  conta: '123', hoje: '2026-12-16',
  anuncios: [
    { id: 'a1', nome: 'video-depoimento', gasto: 40, resultados: 1, semana: { gasto: 300, resultados: 2, receita: 0 } },
    { id: 'a2', nome: 'carrossel-preco', gasto: 10, resultados: 0, semana: { gasto: 90, resultados: 0 } },
  ],
};
const LINHA = { data: '2026-12-09', anuncio: 'a1', faixa: 'CRITICO', motivo: 'gastou sem retorno', resposta: 'pausa', via: 'conector' };

test('5.103 D11: ata nova ganha baseline da semana do anúncio e reavaliar_em 7 dias depois', () => {
  const d = montarLinha(LINHA, EXTRATO);
  assert.deepEqual(d.baseline, { gasto: 300, resultados: 2, custo_por_resultado: 150 });
  assert.equal(PRAZO_PADRAO_DIAS, 7);
  assert.equal(d.reavaliar_em, '2026-12-16');
  // sem resultado não existe custo por resultado: fica null, nunca Infinity
  assert.equal(montarLinha({ ...LINHA, anuncio: 'a2' }, EXTRATO).baseline.custo_por_resultado, null);
  // data combinada com a pessoa fica como veio; virada de ano soma certo
  assert.equal(montarLinha({ ...LINHA, reavaliar_em: '2026-12-30' }, EXTRATO).reavaliar_em, '2026-12-30');
  assert.equal(somarDias('2026-12-28', 7), '2027-01-04');
  // sem a semana do anúncio, a gravação recusa e diz o que trazer
  assert.throws(() => montarLinha({ ...LINHA, anuncio: 'zz' }, EXTRATO), /semana/);
  assert.throws(() => montarLinha({ ...LINHA, reavaliar_em: '16/12/2026' }, EXTRATO), /reavaliar_em/);
  assert.equal(semanaDe(EXTRATO, 'zz'), null);
});

// revisao final do Codex: o Date vira 2026-02-30 em 2 de marco sem erro, e a ata guardava a data que nao existe
test('5.103 D11: data que não existe no calendário recusa, na data e no reavaliar_em; 29 de fevereiro de ano bissexto passa', () => {
  assert.equal(montarLinha({ ...LINHA, reavaliar_em: '2028-02-29' }, EXTRATO).reavaliar_em, '2028-02-29', 'canario: dia que existe passa');
  assert.throws(() => montarLinha({ ...LINHA, reavaliar_em: '2026-02-30' }, EXTRATO), /reavaliar_em inválido/);
  assert.throws(() => montarLinha({ ...LINHA, reavaliar_em: '2026-04-31' }, EXTRATO), /reavaliar_em inválido/);
  assert.throws(() => montarLinha({ ...LINHA, data: '2027-02-29' }, EXTRATO), /data inválida/);
  // linha já gravada com dia que não existe fica sem prazo, em vez de vencer um dia antes
  assert.equal(estadoDaDecisao({ ...LINHA, reavaliar_em: '2026-02-30' }, '2026-03-01').estado, 'sem_prazo');
});

test('5.103 D11: o --gravar acrescenta a linha completa na ata, sem apagar a que já estava', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'trafego-ata-'));
  try {
    const ata = join(pasta, 'decisoes.jsonl');
    const antiga = JSON.stringify({ data: '2026-11-01', anuncio: 'a9', faixa: 'AVISO', motivo: 'x', resposta: 'ok', via: 'manual' });
    writeFileSync(ata, antiga + '\n', 'utf8');
    writeFileSync(join(pasta, 'linha.json'), JSON.stringify(LINHA), 'utf8');
    writeFileSync(join(pasta, 'extrato.json'), JSON.stringify(EXTRATO), 'utf8');
    const r = spawnSync(process.execPath, [SCRIPT, '--gravar', join(pasta, 'linha.json'), '--dados', join(pasta, 'extrato.json'), '--ata', ata], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /reavaliar em 2026-12-16/);
    const linhas = readFileSync(ata, 'utf8').trim().split('\n');
    assert.equal(linhas.length, 2);
    assert.equal(linhas[0], antiga);
    const nova = JSON.parse(linhas[1]);
    assert.deepEqual(nova.baseline, { gasto: 300, resultados: 2, custo_por_resultado: 150 });
    assert.equal(nova.via, 'conector');
    // sem o extrato não tem baseline: sai 1 e a ata fica como estava
    const sem = spawnSync(process.execPath, [SCRIPT, '--gravar', join(pasta, 'linha.json'), '--ata', ata], { encoding: 'utf8' });
    assert.equal(sem.status, 1);
    assert.ok(sem.stderr.length > 0, 'a recusa precisa dizer o motivo');
    assert.equal(readFileSync(ata, 'utf8').trim().split('\n').length, 2);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});

test('5.103 D11: vencida, do dia e futura, pela mesma regra do mercado-livre', () => {
  const d = montarLinha(LINHA, EXTRATO); // reavaliar em 2026-12-16
  const vencida = estadoDaDecisao(d, '2026-12-20');
  assert.equal(vencida.estado, 'vencida');
  assert.match(vencida.motivo, /^combinamos reavaliar hoje\. Em 2026-12-09: CRITICO, pausa\./);
  assert.equal(estadoDaDecisao(d, '2026-12-16').estado, 'vencida', 'no dia do prazo já cobra');
  const futura = estadoDaDecisao(d, '2026-12-15');
  assert.equal(futura.estado, 'em_vigor');
  assert.match(futura.motivo, /reavaliar em 2026-12-16/);
  // a mais recente do anúncio vale: a decisão nova de reavaliar substitui a vencida
  const nova = { ...d, data: '2026-12-16', reavaliar_em: '2026-12-23', resposta: 'mantém pausado' };
  assert.equal(decisoesVigentes([d, nova]).get('a1').resposta, 'mantém pausado');
  assert.deepEqual(reavaliacoes([d, nova], EXTRATO, '2026-12-16'), []);
});

test('5.103 D11: linha antiga sem baseline nem reavaliar_em segue lida e não vira cobrança', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'trafego-ata-'));
  try {
    const ata = join(pasta, 'decisoes.jsonl');
    const antiga = { data: '2026-10-01', anuncio: 'a2', faixa: 'CRITICO', motivo: 'gastou sem retorno', resposta: 'não pausa', via: 'manual' };
    const nova = montarLinha(LINHA, EXTRATO);
    writeFileSync(ata, [JSON.stringify(antiga), '{quebrada', JSON.stringify(nova), ''].join('\n'), 'utf8');
    const avisos = [];
    const linhas = lerAta(ata, { log: (m) => avisos.push(m) });
    assert.equal(linhas.length, 2, 'a antiga e a nova entram; só a quebrada fica de fora');
    assert.equal(linhas[0].anuncio, 'a2');
    assert.deepEqual(avisos, ['ata: linha 2 ignorada, JSON inválido']);
    assert.equal(estadoDaDecisao(linhas[0], '2026-12-16').estado, 'sem_prazo');
    const lista = reavaliacoes(linhas, EXTRATO, '2026-12-16');
    assert.deepEqual(lista.map((r) => r.anuncio), ['a1'], 'só a nova cobra; a antiga nunca combinou prazo');
    assert.deepEqual(lista[0].antes, { gasto: 300, resultados: 2, custo_por_resultado: 150 });
    assert.deepEqual(lista[0].agora, { gasto: 300, resultados: 2, custo_por_resultado: 150 });
    assert.equal(lista[0].nome, 'video-depoimento');
    // ata que ainda não existe não derruba nada
    assert.deepEqual(lerAta(join(pasta, 'nao-existe.jsonl')), []);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});
