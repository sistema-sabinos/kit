#!/usr/bin/env node
// Engenharia reversa de um nicho do Mercado Livre: compara os anuncios que mais faturam com
// anuncios fracos do MESMO produto e diz o que separa os dois, quanto custa entrar no
// catalogo e que duvida de cliente ninguem responde.
// Uso, da raiz do projeto (o Chrome de leitura, sem login, abre sozinho; 5.96):
//   node .claude/skills/engenharia-reversa/scripts/rx.mjs --termo "<busca>" [--so-tradicional] [--de-salvos [pasta]]
//   node .claude/skills/engenharia-reversa/scripts/rx.mjs --termo "<busca>" --ver          (estima e para)
//   node .claude/skills/engenharia-reversa/scripts/rx.mjs --termo "<busca>" --ver --sim    (gasta)
// A rodada gratis grava tudo em dados/engenharia-reversa/<termo>/; o --ver trabalha so sobre
// o que ja esta la. Saida: 0 ok; 1 falhou; 2 uso errado; 3 parou antes de gastar.
// --de-salvos (modo assistido, 5.96): a busca, os anuncios e as perguntas saem das paginas salvas com
// Ctrl+S (padrao dados/ml-salvo/), pelos mesmos leitores; o que falta salvar sai listado no fim.
import { existsSync, mkdirSync, writeFileSync, realpathSync } from 'node:fs'
import { join, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { RAIZ } from '../../mercado-livre/scripts/lib/raiz.mjs'
import { conectarLeitura } from '../../mercado-livre/scripts/lib/chrome.mjs'
import { sessaoDaPagina, AVISO, irNaLeitura } from '../../conectar/scripts/lib/navegador.mjs'
import { deSalvosNoArgv, pastaDosSalvos, listarSalvos, abrirDoSalvo, abrirLeitorDeSalvos, recadoDosSalvos } from '../../mercado-livre/scripts/lib/salvos.mjs'
import { tokenMl } from '../../mercado-livre/scripts/lib/tokens.mjs'
import { mlGet } from '../../mercado-livre/scripts/lib/ml-api.mjs'
import { lerEnv } from '../../mercado-livre/scripts/lib/env.mjs'
import { liberarGasto, fecharReserva, avisoDaPermissao } from '../../conectar/scripts/lib/orcamento.mjs'
import { slugDe, lerJson, gravarJson, dataLocal } from '../../mercado-livre/scripts/lib/pipeline.mjs'
import { coletarBusca, buscaDoSalvo, tipoDoLink } from '../../pesquisar-tendencia/scripts/coletar-cdp.mjs'
import { lerPagina, fotosUnicas, urlParaAbrir, idDoAnuncio } from '../../espionar-concorrente/scripts/espionar.mjs'
import { lerArgs } from '../../gerar-imagens/scripts/lib/args.mjs'
import { separarGrupos } from './lib/grupos.mjs'
import { listaDeVendedores, emLotes, tirarDuplicatas } from './lib/catalogo.mjs'
import { abrirMedidor } from './lib/medir.mjs'
import { analisar } from './lib/bateria.mjs'
import { montarRelatorio, recibo } from './lib/relatorio.mjs'
import { descobrirModelo, estimar, precoDoDia, verFotos } from './lib/ver.mjs'

export function argumentos(argv) {
  const a = lerArgs(argv)
  const termo = typeof a.termo === 'string' ? a.termo.trim() : ''
  if (!termo) throw new Error('uso: --termo "<o que o comprador digita na busca>" [--so-tradicional] [--de-salvos [pasta]] [--ver [--sim [--acima-do-teto <valor do pode ir>]]]')
  // chave pura: "--sim nao" viraria sim e gastaria
  for (const chave of ['sim', 'ver', 'so-tradicional']) if (a[chave] !== undefined && a[chave] !== true) throw new Error(`--${chave} nao leva valor: escreva so --${chave}`)
  if (a.sim && !a.ver) throw new Error('--sim so vale junto com --ver')
  // 5.49 (bloco C, 2026-11-03): o valor do pode ir acima do teto por lote (limite_gasto_usd)
  let acimaDoTeto
  if (a['acima-do-teto'] !== undefined) {
    acimaDoTeto = Number(String(a['acima-do-teto']).replace(',', '.'))
    if (!Number.isFinite(acimaDoTeto) || acimaDoTeto <= 0) throw new Error(`--acima-do-teto precisa do valor em dolar que a pessoa ouviu no pode ir, e veio "${a['acima-do-teto']}"`)
    if (!a.sim) throw new Error('--acima-do-teto so vale junto com --ver --sim')
  }
  const soTradicional = Boolean(a['so-tradicional'])
  // a rodada tradicional grava em pasta e relatorio proprios, senao apaga a outra do mesmo dia
  // modo assistido (5.96): a chave so aparece com a flag; o --ver nao abre pagina nenhuma
  const deSalvos = deSalvosNoArgv(argv)
  if (deSalvos && a.ver) throw new Error('--de-salvos vale so na rodada gratis (sem --ver): o --ver trabalha sobre o que ja esta em disco')
  return { termo, slug: slugDe(termo) + (soTradicional ? '-tradicional' : ''), soTradicional, ver: Boolean(a.ver), sim: Boolean(a.sim), ...(acimaDoTeto !== undefined ? { acimaDoTeto } : {}), ...(deSalvos ? { deSalvos } : {}) }
}

export const caminhos = (slug, data, raiz = RAIZ) => ({
  pasta: join(raiz, 'dados', 'engenharia-reversa', slug),
  coleta: join(raiz, 'dados', 'engenharia-reversa', slug, 'coleta.json'),
  fichas: join(raiz, 'dados', 'engenharia-reversa', slug, 'fichas.json'),
  resultado: join(raiz, 'dados', 'engenharia-reversa', slug, 'resultado.json'),
  fotos: join(raiz, 'dados', 'engenharia-reversa', slug, 'fotos'),
  relatorio: join(raiz, 'relatorios', `engenharia-reversa-${slug}-${data}.md`),
})

// Roda dentro da pagina de perguntas: um elemento por pergunta, o texto dela sozinho. Botao de
// denunciar, data e rodape nao estao nesse no. Conferido ao vivo em 2026-10-04.
export function extrairPerguntas() {
  return [...document.querySelectorAll('.ui-pdp-questions__questions-list__item-questions--others-questions')]
    .map(item => ({
      pergunta: item.querySelector('.ui-pdp-questions__questions-list__question')?.textContent?.trim() || null,
      resposta: item.querySelector('.ui-pdp-questions__questions-list__answer-container__answer')?.textContent?.trim() || null,
    }))
    .filter(q => q.pergunta)
}

const pediuLogin = e => Boolean(e?.sessao)

// A parte gratis inteira. Tudo que fala com o mundo entra por parametro.
export async function rodadaGratis({ termo, soTradicional = false, buscar, get, lerAnuncio, lerPerguntas, baixar, medidor, pastaFotos, dormir = ms => new Promise(r => setTimeout(r, ms)), log = () => {}, hoje = dataLocal() }) {
  const busca = await buscar(termo)
  if (busca.erro) throw new Error(busca.erro)
  let pool = busca.itens.filter(i => i.id)
  // so destino conhecido: o patrocinado esconde a pagina atras do link de clique e pode ser
  // catalogo (o ensaio de 2026-10-04 deixou entrar 4 catalogos por ali)
  if (soTradicional) pool = pool.filter(i => i.tipo === 'tradicional' || i.tipo === 'produto')
  const idsCatalogo = [...new Set(pool.filter(i => i.tipo === 'catalogo').map(i => i.id))]
  const listas = await emLotes(idsCatalogo, 5, id => listaDeVendedores(id, get))
  const semDup = tirarDuplicatas(pool, listas)
  const grupos = separarGrupos(semDup.anuncios)
  const escolhidos = [...grupos.campeoes, ...grupos.controle]
  log(`busca: ${busca.itens.length} anuncios; ${grupos.campeoes.length} campeoes e ${grupos.controle.length} fracos escolhidos`)
  const lidos = []
  const falharam = []
  for (const a of escolhidos) {
    try {
      const url = urlParaAbrir(a)
      if (!url) throw new Error('sem endereco pra abrir')
      const p = await lerAnuncio(url)
      const fotos = fotosUnicas(p.fotos)
      // barrado ou logado na pagina de perguntas para a rodada como na do anuncio; outra falha fica
      // anotada em perguntas_erro (lista vazia sem o erro diria que ninguem perguntou)
      let perguntasErro = null
      const perguntas = p.link_perguntas ? await lerPerguntas(p.link_perguntas, a).catch(e => { if (pediuLogin(e)) throw e; perguntasErro = String(e.message).slice(0, 200); return [] }) : []
      // patrocinado chega com link de clique e sem tipo: a pagina aberta diz o destino real
      const destino = a.tipo == null && p.url_final ? { url: p.url_final.split('#')[0].split('?')[0], tipo: tipoDoLink(p.url_final) } : {}
      // catalogo que chegou por patrocinado: o id do anuncio e de um vendedor, o do catalogo esta no link
      if (destino.tipo === 'catalogo') destino.catalogo_id = (p.url_final.match(/\/p\/(MLB\d+)/) || [])[1] ?? null
      lidos.push({ ...a, ...destino, fotos, video: p.video ?? null, descricao: p.descricao ?? null, perguntas, ...(perguntasErro ? { perguntas_erro: perguntasErro } : {}), ...(p.faltando ? { faltando: p.faltando } : {}) })
      log(`${a.id}: ${fotos.length} fotos, ${perguntas.length} perguntas`)
    } catch (e) {
      if (pediuLogin(e)) throw new Error(AVISO[e.sessao])
      falharam.push({ id: a.id, erro: `pagina: ${String(e.message).slice(0, 120)}` })
    }
    await dormir(2000 + Math.floor(Math.random() * 2000))
  }
  mkdirSync(pastaFotos, { recursive: true })
  for (const a of lidos) {
    a.fotos_locais = []
    for (const [i, url] of a.fotos.entries()) {
      const ext = ['.jpg', '.jpeg', '.png', '.webp'].includes(extname(new URL(url).pathname).toLowerCase()) ? extname(new URL(url).pathname).toLowerCase() : '.jpg'
      const arquivo = join(pastaFotos, `${a.id}-${String(i + 1).padStart(2, '0')}${ext}`)
      try { await baixar(url, arquivo); a.fotos_locais.push(arquivo) } catch (e) { log(`${a.id}: foto ${i + 1} nao baixou (${e.message})`) }
    }
    a.capa = a.fotos_locais[0] ? await medidor.medir(a.fotos_locais[0]) : { erro: 'sem foto baixada' }
  }
  // catalogo descoberto ao abrir a pagina ganha a lista de vendedores agora
  const jaTem = new Set(listas.map(l => l.id))
  const faltam = [...new Set(lidos.filter(a => a.catalogo_id && !jaTem.has(a.catalogo_id)).map(a => a.catalogo_id))]
  listas.push(...(await emLotes(faltam, 5, cid => listaDeVendedores(cid, get))))
  const usados = new Set(escolhidos.map(a => a.id).concat(lidos.map(a => a.catalogo_id).filter(Boolean)))
  return {
    termo,
    data: hoje,
    so_tradicional: soTradicional,
    amostra: { busca: busca.itens.length, pool: pool.length, duplicatas: semDup.duplicatas },
    busca: busca.itens,
    grupos: { diagnostico: grupos.diagnostico },
    lidos,
    falharam,
    listas: listas.filter(l => usados.has(l.id)),
  }
}

// Analise e relatorio a partir do que esta em disco. Com fichas, entram os testes do --ver.
export function gerarSaidas(coleta, fichas = null) {
  const lidos = fichas ? coleta.lidos.map(a => ({ ...a, fichas: fichas[a.id] ?? [] })) : coleta.lidos
  const r = analisar({ termo: coleta.termo, data: coleta.data, amostra: coleta.amostra, grupos: coleta.grupos, lidos, falharam: coleta.falharam, listas: coleta.listas, comVer: Boolean(fichas) })
  return { resultado: r, relatorio: montarRelatorio(r) }
}

function gravarSaidas(c, coleta, fichas) {
  const { resultado, relatorio } = gerarSaidas(coleta, fichas)
  gravarJson(c.resultado, resultado)
  mkdirSync(join(c.relatorio, '..'), { recursive: true })
  writeFileSync(c.relatorio, relatorio)
  return resultado
}

// O portao de custo. Devolve o codigo em vez de encerrar o processo: process.exit com a conexao
// do Gemini aberta derruba o Node no Windows (visto no ensaio de 2026-10-04, codigo 127 em vez de 3).
// Codigo 3 = parou antes de gastar (fora da tabela, a trava do conectar parou, ou sem o --sim e fora da
// permissao de gasto do _contexto/autonomia.md, 5.52).
// A trava e a unica do kit: orcamento do mes quando definido, senao o limite_gasto_usd por lote. O pedido
// a trava e o teto (a estimativa com folga, porque o consumo de tokens varia em volta da media medida).
// Teto do gasto real: o mesmo teto mostrado a pessoa e reservado no orcamento (a trava ja conferiu que
// ele cabe no orcamento do mes ou no limite_gasto_usd por lote).
export async function passoVer({ porAnuncio, chave, hoje, sim, acimaDoTeto, descobrir = descobrirModelo, ver = verFotos, log = () => {},
  liberar = (pedido) => liberarGasto(pedido, { contexto: 'engenharia-reversa' }), fechar = fecharReserva }) {
  const fotos = porAnuncio.reduce((n, x) => n + x.fotos.length, 0)
  const modelo = await descobrir(chave)
  const est = estimar({ fotos, modelo, hoje })
  if (est.recusado) return { codigo: 3, saida: { parou: est.recusado, modelo, fotos } }
  const teto = Math.ceil(est.usd * FOLGA_TETO * 100) / 100
  const resumo = { modelo, fotos, estimativa_usd: est.usd, teto_usd: teto, minutos: est.minutos, preco_conferido_em: est.preco.conferido_em, promocional_ate: est.preco.promocional_ate }
  const lib = liberar({ estimativaUsd: teto, autorizado: sim, ...(acimaDoTeto !== undefined ? { acimaDoTetoUsd: acimaDoTeto } : {}) })
  if (lib.aviso) resumo.aviso = lib.aviso
  if (lib.codigo !== 0) return { codigo: 3, saida: { parou: lib.parou, ...resumo, ...(lib.fora_da_permissao ? { fora_da_permissao: lib.fora_da_permissao } : {}) } }
  // 5.52 (chat 3): sem o --sim, o que passou foi pela permissao escrita; a pessoa fica sabendo logo depois
  const permissao = avisoDaPermissao(lib)
  if (permissao) log(permissao)
  const reserva = lib.reserva || null
  const limite = teto
  const aberta = `A reserva ${reserva} do orcamento do mes ficou aberta e conta no saldo: anote em dados/custos.jsonl o que foi cobrado sem linha e feche pelo --saldo do /configurar-video`
  let r
  try { r = await ver(porAnuncio, { modelo, chave, preco: precoDoDia(modelo, hoje), reserva }, { log, limite }) } catch (e) {
    // cobranca que nao virou linha: a reserva fica aberta, ate alguem anotar e fechar
    if (reserva) e.message = `${e.message}. ${aberta}`
    throw e
  }
  // cobranca incerta para a rodada no verFotos e segura a reserva aberta
  if (r.incertas) return { codigo: 1, fichas: r.fichas, erro: `uma resposta do Gemini nao chegou inteira e pode ter sido cobrada; parei pra nao seguir pagando sem saber, e o relatorio nao foi refeito${reserva ? `. ${aberta}` : ''}` }
  // fechar que falha nao pode jogar fora as fichas pagas: vira aviso, e a reserva segue contando ate fechar a mao
  let naoFechou = null
  if (reserva) try { fechar(reserva) } catch (e) { naoFechou = `nao consegui fechar a reserva ${reserva} do orcamento do mes (${e.message}); ela segue contando no saldo ate alguem fechar pelo --saldo do /configurar-video` }
  if (naoFechou) return { codigo: 0, fichas: r.fichas, aviso: naoFechou }
  // Falha em massa (cota, rede) deixa um grupo sem ficha e fabrica "regra": a rodada nao vale.
  const todas = Object.values(r.fichas).flat()
  const comErro = todas.filter(f => f.erro).length
  if (r.parou) return { codigo: 1, fichas: r.fichas, erro: `parei no teto do gasto (US$ ${r.gasto_usd} de US$ ${limite}) antes de ler todas as fotos; o relatorio nao foi refeito` }
  if (todas.length && comErro / todas.length > ERRO_MAX) return { codigo: 1, fichas: r.fichas, erro: `${comErro} de ${todas.length} fotos deram erro no Gemini (cota, rede ou chave); o relatorio nao foi refeito pra nao tirar conclusao de leitura pela metade` }
  // o custo de uma chamada so se sabe depois dela: a ultima foto pode passar do teto, e a pessoa fica sabendo
  if (r.gasto_usd > teto + 1e-9) return { codigo: 0, fichas: r.fichas, aviso: `a ultima foto custou mais que a media e o gasto real (US$ ${r.gasto_usd}) passou do teto de US$ ${teto}; tudo ficou anotado em dados/custos.jsonl` }
  return { codigo: 0, fichas: r.fichas }
}
// folga do teto sobre a estimativa: a media de tokens por foto e medida, e a rodada real varia em volta dela
export const FOLGA_TETO = 1.25
export const ERRO_MAX = 0.2

// O abrir do Chrome de leitura (5.96): toda pagina pelo irNaLeitura (pausa de gente, inclusive a de
// perguntas, que abria logo depois do anuncio) e conferida pelo sessaoDaPagina; barrado e logado
// param a rodada com o AVISO da lib. `ir` so muda no teste.
export function abrirNoChrome(page, { ir = irNaLeitura } = {}) {
  return async url => {
    await ir(page, url, { waitUntil: 'domcontentloaded', timeout: 45000 })
    await page.waitForTimeout(2500)
    const caiu = await sessaoDaPagina(page, 'mercadolivre.com.br')
    if (caiu) throw Object.assign(new Error(AVISO[caiu]), { sessao: caiu })
  }
}

// Os leitores de anuncio e de perguntas sobre um abrir (o do Chrome de leitura ou o dos salvos). O
// url_final e o endereco de onde a pagina veio: no salvo, o que o arquivo guarda (null sem ele). Pagina
// salva sem a descricao (que so carrega rolando) leva faltando: a objecao respondida nela nao vira
// "ninguem responde" sem aviso.
export function leitoresDoRx(page, abrir) {
  return {
    lerAnuncio: async url => {
      const salvo = await abrir(url)
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      await page.waitForTimeout(1500)
      const p = { ...(await page.evaluate(lerPagina)), url_final: salvo ? salvo.url : page.url() }
      return salvo && !p.descricao ? { ...p, faltando: ['descricao'] } : p
    },
    lerPerguntas: async (url, anuncio) => { await abrir(url, anuncio); return page.evaluate(extrairPerguntas) },
  }
}

const fotosEmDisco = coleta => coleta.lidos.map(a => ({ id: a.id, titulo: a.titulo, fotos: (a.fotos_locais ?? []).filter(f => existsSync(f)) }))

async function baixarFoto(url, arquivo) {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  writeFileSync(arquivo, Buffer.from(await r.arrayBuffer()))
}

// Compara os caminhos reais: chamado por junção ou link (a ponte .agents/skills), o argv vem
// com o atalho e o import.meta.url já resolvido, e a comparação crua dava falso calado.
function chamadoDireto() {
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

const ehCli = chamadoDireto()
if (ehCli) {
  let a
  try { a = argumentos(process.argv.slice(2)) } catch (e) { console.error(e.message); process.exit(2) }
  const hoje = dataLocal()
  let browser = null
  let salvos = null
  let medidor = null
  try {
    if (!a.ver) {
      const c = caminhos(a.slug, hoje)
      const token = await tokenMl()
      let page
      let buscar
      let abrir
      if (a.deSalvos) {
        const lista = listarSalvos(pastaDosSalvos(a.deSalvos), { idDe: idDoAnuncio })
        salvos = await abrirLeitorDeSalvos()
        page = salvos.page
        abrir = abrirDoSalvo(page, lista, { idDe: idDoAnuncio })
        salvos.abrir = abrir
        buscar = termo => buscaDoSalvo(page, termo, abrir, { maxItens: 120 })
      } else {
        browser = await conectarLeitura()
        const ctx = browser.contexts()[0] || (await browser.newContext())
        page = await ctx.newPage()
        await page.bringToFront()
        abrir = abrirNoChrome(page)
        buscar = termo => coletarBusca(page, termo, { maxItens: 120, maxPaginas: 2 })
      }
      medidor = await abrirMedidor()
      const coleta = await rodadaGratis({
        termo: a.termo,
        soTradicional: a.soTradicional,
        buscar,
        get: caminho => mlGet(caminho, { token }),
        ...leitoresDoRx(page, abrir),
        baixar: baixarFoto,
        medidor,
        pastaFotos: c.fotos,
        log: m => console.error(m),
        hoje,
      })
      if (browser) await page.close().catch(() => {})
      gravarJson(c.coleta, coleta)
      const r = gravarSaidas(c, coleta, null)
      console.log(recibo(r, { relatorio: c.relatorio, pasta: c.pasta }))
      const semParte = coleta.lidos.filter(x => x.faltando)
      if (semParte.length) console.log(`faltou na pagina salva (role ate o fim antes do Ctrl+S): ${semParte.map(x => `${x.id} (${x.faltando.join(', ')})`).join('; ')}; objecao respondida so na descricao deles pode sair como nao respondida`)
    } else {
      const base = caminhos(a.slug, hoje)
      const coleta = lerJson(base.coleta)
      if (!coleta) throw new Error(`nao achei ${base.coleta}. Rode antes a parte gratis: --termo "${a.termo}" sem --ver`)
      const c = caminhos(a.slug, coleta.data)
      const chave = lerEnv().GEMINI_API_KEY
      if (!chave) throw Object.assign(new Error('falta GEMINI_API_KEY no .env (o /conectar ensina a pegar)'), { codigo: 2 })
      const r = await passoVer({ porAnuncio: fotosEmDisco(coleta), chave, hoje, sim: a.sim, acimaDoTeto: a.acimaDoTeto, log: m => console.error(m) })
      if (r.codigo === 3) console.log(JSON.stringify(r.saida))
      else if (r.codigo === 1) {
        // o que foi pago fica em disco, pra ninguem pagar de novo sem saber
        gravarJson(c.fichas, r.fichas)
        console.error(`${r.erro}. As fichas lidas ficaram em ${c.fichas}`)
      } else {
        gravarJson(c.fichas, r.fichas)
        const res = gravarSaidas(c, coleta, r.fichas)
        console.log(recibo(res, { relatorio: c.relatorio, pasta: c.pasta }))
        if (r.aviso) console.log(`AVISO: ${r.aviso}`)
      }
      process.exitCode = r.codigo
    }
  } catch (e) {
    console.error(e.message)
    process.exitCode = e.codigo ?? 1
  } finally {
    if (medidor) await medidor.fechar()
    // numa conexao por CDP, close so desconecta: o Chrome de leitura continua aberto
    if (browser) await browser.close().catch(() => {})
    if (salvos) {
      if (salvos.abrir) for (const l of recadoDosSalvos(salvos.abrir)) console.log(l)
      await salvos.fechar().catch(() => {})
    }
  }
}
