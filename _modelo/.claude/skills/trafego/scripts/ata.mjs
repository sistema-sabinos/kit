#!/usr/bin/env node
/**
 * A ata do /trafego (dados/trafego/decisoes.jsonl): uma linha por ação ou
 * discordância, com o ponto de partida (`baseline`: gasto, resultados e custo
 * por resultado dos 7 dias antes da ação, tirados da `semana` do anúncio no
 * extrato) e a data de reavaliar (`reavaliar_em`, padrão 7 dias depois).
 *
 * Rodada 5.103 (D11). A regra de "vencida" é a mesma do `estadoDaDecisao` do
 * mercado-livre/scripts/lib/decisoes.mjs (hoje igual ou depois do prazo), copiada
 * aqui porque o pacote `trafego` não depende do `mercado-livre` e um pacote não
 * importa do outro. A ata do Mercado Livre segue em outro arquivo.
 *
 * Linha antiga, de antes dos campos novos, segue lida: fica sem prazo e nunca
 * vira cobrança, porque ninguém combinou reavaliar nada nela.
 *
 * Uso, da raiz do projeto:
 *   node .claude/skills/trafego/scripts/ata.mjs --gravar dados/trafego/linha.json --dados dados/trafego/conta-AAAA-MM-DD.json
 */
import { appendFileSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ARQUIVO_ATA = 'dados/trafego/decisoes.jsonl';
export const PRAZO_PADRAO_DIAS = 7;

const DIA = /^\d{4}-\d{2}-\d{2}$/;
// o dia tem de existir: o Date vira 2026-02-30 em 2 de marco sem erro, e a ata guardaria a data que nao existe
// (revisao final do Codex na 5.103)
const dataValida = (v) => typeof v === 'string' && DIA.test(v) && dataLocal(new Date(`${v}T12:00:00`)) === v;
const p2 = (n) => String(n).padStart(2, '0');

/** Dia local em AAAA-MM-DD: o dia de quem decide, nunca o dia UTC. */
export function dataLocal(d = new Date()) {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

// Sem aspas, o JSON.parse entrega 1.500 como um e meio, e ninguém vê mais o que estava escrito: a conferência olha o
// texto antes dele. Só nos campos de dinheiro e contagem, porque o ctr tem três casas de verdade.
const MILHAR_CRU = /"(gasto|gasto_ontem|resultados|receita|orcamento_dia_campanha|orcamento_dia_conjunto|verba_de|verba_pra)"\s*:\s*([1-9]\d{0,2}(?:\.\d{3})+)(?![\d.])/;
export function conferirTextoCru(texto) {
  const [, campo, valor] = String(texto).match(MILHAR_CRU) ?? [];
  if (campo) throw new Error(`o arquivo traz ${campo} ${valor}, e a conta leria outro número.\nAli o número vai sem ponto de milhar: mil e quinhentos é 1500. Centavo vai com ponto e uma ou duas casas, como 1500.50.`);
}

/** Soma dias de calendário (meio-dia local, pra troca de horário de verão não pular um dia). */
export function somarDias(dia, n) {
  const d = new Date(`${dia}T12:00:00`);
  d.setDate(d.getDate() + n);
  return dataLocal(d);
}

/** Os 7 dias do anúncio no extrato (`semana`), com o custo por resultado já calculado. */
export function semanaDe(extrato, id) {
  const a = (extrato?.anuncios ?? []).find((x) => String(x.id) === String(id));
  const s = a?.semana;
  if (!s || s.gasto == null || s.resultados == null) return null;
  const gasto = Number(s.gasto);
  const resultados = Number(s.resultados);
  if (!Number.isFinite(gasto) || !Number.isFinite(resultados)) return null;
  return { gasto, resultados, custo_por_resultado: resultados > 0 ? Math.round((gasto / resultados) * 100) / 100 : null };
}

/** Data de reavaliar; null na linha antiga, que não combinou prazo nenhum. */
export function prazoDe(d) {
  return dataValida(d?.reavaliar_em) ? d.reavaliar_em : null;
}

/** A mesma regra do mercado-livre: vencida quando hoje é o dia do prazo ou depois dele. */
export function estadoDaDecisao(d, hoje = dataLocal()) {
  const prazo = prazoDe(d);
  if (!prazo) return { estado: 'sem_prazo', motivo: `decisão de ${d.data ?? 'data não anotada'}, sem data de reavaliar` };
  if (String(hoje).slice(0, 10) >= prazo) return { estado: 'vencida', motivo: `combinamos reavaliar hoje. Em ${d.data}: ${acaoDe(d)}.` };
  return { estado: 'em_vigor', motivo: `${acaoDe(d)} (decidido em ${d.data}, reavaliar em ${prazo})` };
}

function acaoDe(d) {
  return [d.faixa, d.resposta].filter(Boolean).join(', ') || 'decisão sem resumo';
}

/** A que vale por anúncio: a de data mais recente; no mesmo dia, a última do arquivo. */
export function decisoesVigentes(linhas) {
  const m = new Map();
  for (const d of linhas) {
    if (!d || d.anuncio == null) continue;
    const k = String(d.anuncio);
    const atual = m.get(k);
    if (!atual || String(d.data ?? '') >= String(atual.data ?? '')) m.set(k, d);
  }
  return m;
}

/**
 * A verba que subiu há menos de `dias`, por dono ("campanha <id>" ou "conjunto <id>"), com o dia em que a espera acaba.
 * Vale a linha mais nova de cada dono. Verba que desceu não entra.
 */
export function aumentosEmEspera(linhas, hoje, dias) {
  const m = new Map();
  for (const d of linhas) {
    if (!(d?.verba_de > 0 && d.verba_pra > d.verba_de) || !dataValida(d.data)) continue;
    const dono = d.conjunto != null ? `conjunto ${d.conjunto}` : `campanha ${d.campanha}`;
    const ate = somarDias(d.data, dias);
    if (hoje < ate && !(m.get(dono)?.data > d.data)) m.set(dono, { data: d.data, ate, de: d.verba_de, pra: d.verba_pra });
  }
  return m;
}

/** Leitura que nunca derruba o quadro: ata ausente ou linha quebrada vira aviso, e o resto segue. */
export function lerAta(arquivo = ARQUIVO_ATA, { log = () => {} } = {}) {
  let bruto;
  try {
    bruto = readFileSync(arquivo, 'utf8');
  } catch (e) {
    if (e.code !== 'ENOENT') log(`ata: erro lendo ${arquivo}: ${e.message}`);
    return [];
  }
  const saida = [];
  bruto.split('\n').forEach((linha, i) => {
    const t = linha.trim();
    if (!t) return;
    let d;
    try { d = JSON.parse(t); } catch { log(`ata: linha ${i + 1} ignorada, JSON inválido`); return; }
    if (!d || typeof d !== 'object' || d.anuncio == null) { log(`ata: linha ${i + 1} ignorada, sem o campo anuncio`); return; }
    saida.push(d);
  });
  return saida;
}

/** As decisões vencidas hoje, com o antes (baseline da ata) e o agora (semana do extrato de hoje). */
export function reavaliacoes(linhas, extrato, hoje = extrato?.hoje ?? dataLocal()) {
  const lista = [];
  for (const d of decisoesVigentes(linhas).values()) {
    const { estado, motivo } = estadoDaDecisao(d, hoje);
    if (estado !== 'vencida') continue;
    const noExtrato = (extrato?.anuncios ?? []).find((x) => String(x.id) === String(d.anuncio));
    lista.push({
      anuncio: String(d.anuncio), nome: noExtrato?.nome ?? d.nome ?? String(d.anuncio),
      data: d.data, reavaliar_em: d.reavaliar_em, motivo,
      antes: d.baseline ?? null, agora: semanaDe(extrato, d.anuncio), verba: d.verba_pra > 0 ? { de: d.verba_de, pra: d.verba_pra } : null,
    });
  }
  return lista.sort((x, y) => String(x.reavaliar_em).localeCompare(String(y.reavaliar_em)));
}

const brl = (n) => `R$ ${Number(n || 0).toFixed(2).replace('.', ',')}`;
const numeros = (b) => `${brl(b.gasto)} de gasto, ${b.resultados} resultado(s), ${b.custo_por_resultado == null ? 'sem resultado pra dividir o custo' : `${brl(b.custo_por_resultado)} por resultado`}`;

/** O bloco que abre o quadro: cada decisão vencida, com o antes e o agora. Vazio quando nada venceu. */
export function textoDaReavaliacao(lista) {
  if (!lista?.length) return [];
  const linhas = [`REAVALIAR HOJE (${lista.length})`];
  for (const r of lista) {
    const antes = r.antes ? `Antes, nos 7 dias da decisão: ${numeros(r.antes)}.` : 'Antes: a ata não guardou o ponto de partida.';
    const agora = r.agora ? `Agora, nos últimos 7 dias: ${numeros(r.agora)}.` : 'Agora: o extrato de hoje não traz a semana desse anúncio.';
    const verba = r.verba ? ` A verba foi de ${brl(r.verba.de)} pra ${brl(r.verba.pra)} por dia.` : '';
    linhas.push(`  ${r.nome}: ${r.motivo}${verba} ${antes} ${agora}`);
  }
  linhas.push('');
  return linhas;
}

/** Monta a linha que vai pra ata: completa data, baseline e reavaliar_em, e recusa o que não fecha. */
export function montarLinha(linha, extrato, hoje = dataLocal()) {
  if (!linha || typeof linha !== 'object') throw new Error('a linha da ata precisa ser um objeto JSON.');
  if (linha.anuncio == null) throw new Error('falta o campo `anuncio` (o id do anúncio) na linha da ata.');
  const d = { ...linha };
  if (d.data == null) d.data = hoje;
  if (!dataValida(d.data)) throw new Error(`data inválida: ${d.data} (use AAAA-MM-DD).`);
  // sem o dono e os dois valores, o quadro não segura o aumento seguinte e o "desfaz" não sabe pra onde voltar
  if (d.verba_de !== undefined || d.verba_pra !== undefined) {
    const certo = (n) => typeof n === 'number' && n > 0;
    if (!certo(d.verba_de) || !certo(d.verba_pra) || (d.campanha == null && d.conjunto == null)) {
      throw new Error('linha de verba pela metade: ela leva `verba_de` e `verba_pra`, em reais por dia e sem aspas, e `campanha` (ou `conjunto`, quando é ele que tem a verba).');
    }
  }
  if (d.baseline == null) {
    d.baseline = semanaDe(extrato, d.anuncio);
    if (!d.baseline) throw new Error(`o extrato não traz a \`semana\` do anúncio ${d.anuncio} (gasto e resultados dos últimos 7 dias). Sem ela a ata fica sem ponto de partida: leia de novo os 7 dias do anúncio, ponha no extrato e rode outra vez.`);
  }
  if (d.reavaliar_em == null) d.reavaliar_em = somarDias(d.data, PRAZO_PADRAO_DIAS);
  if (!dataValida(d.reavaliar_em)) throw new Error(`reavaliar_em inválido: ${d.reavaliar_em} (use AAAA-MM-DD).`);
  return d;
}

export function gravarLinha(d, arquivo = ARQUIVO_ATA) {
  mkdirSync(dirname(arquivo), { recursive: true });
  appendFileSync(arquivo, JSON.stringify(d) + '\n', 'utf8');
  return d;
}

function arg(nome) {
  const i = process.argv.indexOf(`--${nome}`);
  return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null;
}

// Compara os caminhos reais: chamado por junção ou link (a ponte .agents/skills), o argv vem
// com o atalho e o import.meta.url já resolvido, e a comparação crua dava falso calado.
function chamadoDireto() {
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]); } catch { return false; }
}

if (chamadoDireto()) {
  try {
    const caminhoLinha = arg('gravar');
    if (!caminhoLinha) throw new Error('uso: ata.mjs --gravar <linha.json> --dados <extrato.json> [--ata <arquivo>]');
    const lerJson = (caminho) => { const texto = readFileSync(caminho, 'utf8'); conferirTextoCru(texto); return JSON.parse(texto); };
    const linha = lerJson(caminhoLinha);
    const caminhoDados = arg('dados');
    const extrato = caminhoDados ? lerJson(caminhoDados) : null;
    const d = gravarLinha(montarLinha(linha, extrato), arg('ata') ?? ARQUIVO_ATA);
    console.log(`linha gravada na ata: anúncio ${d.anuncio}, ${acaoDe(d)}, reavaliar em ${d.reavaliar_em}`);
  } catch (e) {
    console.error(`\n${e.message}\n`);
    process.exit(1);
  }
}
