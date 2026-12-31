const fs = require("fs");
const path = require("path");
const { lerValor, faltouValor, lerPost, resumo, converterPng, porQueParou } = require("./post.js");

function parseArgs(args = process.argv.slice(2)) {
  const opts = { images: [], caption: "", legendaDe: null, converterPng: false, dryRun: false, configurar: false, sobra: [], semValor: [] };
  for (let i = 0; i < args.length; i++) {
    const valor = () => lerValor(args[i], args[++i], opts.semValor);
    if (args[i] === "--images") opts.images = valor().split(",").map(s => s.trim()).filter(Boolean);
    else if (args[i] === "--caption") opts.caption = valor();
    else if (args[i] === "--legenda-de") opts.legendaDe = valor();
    else if (args[i] === "--converter-png") opts.converterPng = true;
    else if (args[i] === "--dry-run") opts.dryRun = true;
    else if (args[i] === "--configurar") opts.configurar = true;
    else opts.sobra.push(args[i]);
  }
  return opts;
}

// conferido em 2026-10-08 no changelog da Meta; v25.0 vale ate 29/07/2028.
// Versao nova: META_GRAPH_VERSAO=v26.0 no .env, sem mexer aqui.
function graph(env = process.env) {
  return `https://graph.facebook.com/${env.META_GRAPH_VERSAO || "v25.0"}`;
}

// entram pelo rodar(); o teste passa os dele
let TOKEN, USER_ID, IMGBB_KEY, GRAPH, fetchFn = fetch, pausa;
// Prazos de cada chamada: conexao presa vira erro, em vez de deixar a tela parada.
// Curto pras chamadas da Meta, longo pro envio da imagem.
const PRAZO_MS = 30_000;
const PRAZO_ENVIO_MS = 5 * 60_000;
// O que o carrossel leva pela API (developers.facebook.com/documentation/instagram-platform, content-publishing e
// ig-user/media, conferidas em 2026-12-31). O 20 e o mesmo do aplicativo; a tabela de erros da Meta ainda fala em 10, e se
// ela recusar um maior a frase dela sai na tela
const MAX_IMAGENS = 20;
const MAX_PESO = 8 * 1024 * 1024;
// Na hora de publicar, so estes codigos provam que nada saiu: 9 limite do dia, 10 e 200 permissao, 25 conta restrita, 100
// pedido errado e 190 token (developers.facebook.com, instagram-platform/instagram-graph-api/reference/error-codes e
// docs/graph-api/guides/error-handling, conferidas em 2026-12-31). Os outros a Meta chama de passageiros ou manda conferir o
// estado do carrossel, e ha relato de post no ar com erro na resposta
const RECUSA_CERTA = [9, 10, 25, 100, 190, 200];

// Troca as linhas NOME=valor do .env, mantendo o resto e o final de linha do arquivo.
function gravarEnv(arquivo, trocar, apagar = []) {
  const texto = fs.existsSync(arquivo) ? fs.readFileSync(arquivo, "utf8") : "";
  const quebra = texto.includes("\r\n") ? "\r\n" : "\n";
  const nomes = new Set([...Object.keys(trocar), ...apagar]);
  const linhas = texto.split(/\r?\n/).filter(l => l !== "" && !nomes.has(l.split("=")[0].trim()));
  for (const [nome, valor] of Object.entries(trocar)) linhas.push(`${nome}=${valor}`);
  fs.writeFileSync(arquivo, linhas.join(quebra) + quebra);
}

// Token curto, App ID e App Secret vem do .env (a pessoa grava la, nunca no chat). Troca pelo token
// longo, acha a conta do Instagram ligada a Pagina e grava no .env. Nenhum segredo vai pra tela.
async function configurar({ env = process.env, fetchFn = fetch, envPath = path.join(process.cwd(), ".env"), log = console.log } = {}) {
  const faltam = ["META_APP_ID", "META_APP_SECRET", "INSTAGRAM_TOKEN_CURTO"].filter(n => !env[n]);
  if (faltam.length) throw new Error(`faltam no .env: ${faltam.join(", ")}`);
  const g = graph(env);
  const pedir = async (url, oQue) => {
    const json = await (await fetchFn(url, { signal: AbortSignal.timeout(PRAZO_MS) })).json();
    if (json.error) throw new Error(`a Meta recusou ${oQue}: ${json.error.message}`);
    return json;
  };
  const troca = new URLSearchParams({ grant_type: "fb_exchange_token", client_id: env.META_APP_ID, client_secret: env.META_APP_SECRET, fb_exchange_token: env.INSTAGRAM_TOKEN_CURTO });
  const longo = (await pedir(`${g}/oauth/access_token?${troca}`, "a troca do token")).access_token;
  if (!longo) throw new Error("a Meta nao devolveu o token longo");
  const comToken = campos => new URLSearchParams({ ...campos, access_token: longo });
  // a lista vem paginada (paging.next): le todas as folhas, com teto pra nao girar sem fim
  const paginas = [];
  let proxima = `${g}/me/accounts?${comToken({})}`;
  for (let folha = 0; proxima && folha < 20; folha++) {
    const j = await pedir(proxima, "a lista de Paginas");
    paginas.push(...(j.data || []));
    proxima = j.paging?.next || null;
  }
  // todas as contas ligadas, nunca a primeira que aparecer: o login pode ter a pessoal e a da loja
  const contas = [];
  for (const p of paginas) {
    const j = await pedir(`${g}/${p.id}?${comToken({ fields: "instagram_business_account" })}`, "a Pagina");
    const id = j.instagram_business_account?.id;
    if (!id || contas.some(c => c.id === id)) continue;
    const c = await pedir(`${g}/${id}?${comToken({ fields: "username" })}`, "a conta do Instagram");
    contas.push({ id, username: c.username || id });
  }
  if (!contas.length) throw new Error("nenhuma Pagina deste login tem conta do Instagram profissional ligada");
  const pedida = (env.INSTAGRAM_CONTA || "").replace(/^@/, "");
  const escolhida = pedida ? contas.find(c => c.username === pedida || c.id === pedida) : contas.length === 1 ? contas[0] : null;
  if (!escolhida) {
    const nomes = contas.map(c => `@${c.username}`).join(", ");
    throw new Error(pedida
      ? `a conta @${pedida} nao esta neste login (achei ${nomes}). Nada gravado`
      : `achei ${contas.length} contas do Instagram neste login: ${nomes}. Escreve no .env a linha INSTAGRAM_CONTA=<a conta que publica> e roda de novo. Nada gravado`);
  }
  // o nome vai junto do numero, pro ensaio dizer em qual conta sai. Fica separado da INSTAGRAM_CONTA, que a pessoa escreve
  // pra escolher: trocada sem rodar o --configurar, ela mostraria uma conta e o post sairia em outra
  gravarEnv(envPath, { INSTAGRAM_ACCESS_TOKEN: longo, INSTAGRAM_USER_ID: escolhida.id, INSTAGRAM_USERNAME: escolhida.username }, ["INSTAGRAM_TOKEN_CURTO"]);
  log(`ok, conta @${escolhida.username} ligada`);
  return escolhida.id;
}

// O endereco do imgbb e publico, entao a copia vai com prazo e some de la em 24 horas (expiration, em segundos, no endereco
// como no exemplo de api.imgbb.com). Basta: a Meta busca a imagem na hora, e o que nao foi publicado em 24 horas vence nela
// tambem (instagram-platform/content-publishing). As duas paginas conferidas em 2026-12-31
async function uploadToImgbb({ nome, dado }) {
  const body = new URLSearchParams({ key: IMGBB_KEY, image: dado.toString("base64"), name: path.parse(nome).name });
  const res = await fetchFn("https://api.imgbb.com/1/upload?expiration=86400", { method: "POST", body, signal: AbortSignal.timeout(PRAZO_ENVIO_MS) });
  const json = await res.json();
  if (!json.success) throw new Error(`imgbb: ${JSON.stringify(json)}`);
  return json.data.url;
}

// 190 e token vencido ou cancelado, e aparece na primeira imagem: sem isto a culpa cairia nela
// (developers.facebook.com/docs/graph-api/guides/error-handling)
function recusa(erro, oQue) {
  return new Error(erro.code === 190 ? "o token do Instagram venceu ou foi cancelado. Gere outro e rode o --configurar, como na primeira vez" : `a Meta recusou ${oQue}: ${erro.message}`);
}

async function createContainer(imageUrl, nome) {
  const params = new URLSearchParams({ image_url: imageUrl, is_carousel_item: "true", access_token: TOKEN });
  const res = await fetchFn(`${GRAPH}/${USER_ID}/media`, { method: "POST", body: params, signal: AbortSignal.timeout(PRAZO_MS) });
  const json = await res.json();
  if (json.error) throw recusa(json.error, nome);
  return json.id;
}

async function lerEstado(containerId) {
  const res = await fetchFn(`${GRAPH}/${containerId}?fields=status_code&access_token=${TOKEN}`, { signal: AbortSignal.timeout(PRAZO_MS) });
  return res.json();
}

async function pollStatus(containerId, nome) {
  for (let vez = 0; vez < 20; vez++) {
    const json = await lerEstado(containerId);
    if (json.error) throw recusa(json.error, nome);
    if (json.status_code === "FINISHED") return;
    if (json.status_code === "ERROR") throw new Error(`a Meta não conseguiu preparar ${nome}`);
    await pausa(3_000);
  }
  throw new Error(`a Meta não terminou de preparar ${nome} em um minuto. Rode de novo daqui a pouco`);
}

async function createCarousel(containerIds, caption) {
  const params = new URLSearchParams({
    media_type: "CAROUSEL",
    children: containerIds.join(","),
    caption,
    access_token: TOKEN,
  });
  const res = await fetchFn(`${GRAPH}/${USER_ID}/media`, { method: "POST", body: params, signal: AbortSignal.timeout(PRAZO_MS) });
  const json = await res.json();
  if (json.error) throw recusa(json.error, "o carrossel");
  return json.id;
}

// Quando a resposta da publicacao nao diz se o post saiu, pergunta o estado do carrossel por um minuto: PUBLISHED saiu, ERROR
// e EXPIRED nao saiu (instagram-platform/content-publishing, "Container publishing status", conferida em 2026-12-31).
// FINISHED quer dizer "pronto pra publicar", e nao prova nem que saiu nem que nao: a duvida segue, e a volta e null
async function estadoFinal(carouselId) {
  for (let vez = 0; vez < 6; vez++) {
    await pausa(10_000);
    const { status_code } = await lerEstado(carouselId).catch(() => ({}));
    if (["PUBLISHED", "ERROR", "EXPIRED"].includes(status_code)) return status_code;
  }
  return null;
}

// Sem o numero do post na resposta (a conexao caiu, ou a Meta deu erro passageiro) ele pode ter saido: dizer que falhou
// faria a pessoa repetir, e o post sairia duas vezes
async function publish(carouselId) {
  const params = new URLSearchParams({ creation_id: carouselId, access_token: TOKEN });
  let json;
  try {
    const res = await fetchFn(`${GRAPH}/${USER_ID}/media_publish`, { method: "POST", body: params, signal: AbortSignal.timeout(PRAZO_MS) });
    json = await res.json();
  } catch (e) { json = { error: { message: e.message } }; }
  if (json.id) return json;
  if (RECUSA_CERTA.includes(json.error?.code)) throw new Error(`Nada foi publicado: ${recusa(json.error, "o post").message}`);
  const motivo = json.error?.message ?? "resposta sem o número do post", estado = await estadoFinal(carouselId);
  if (estado === "PUBLISHED") return {};
  if (estado) throw new Error(`Nada foi publicado: a Meta não conseguiu publicar o carrossel (${motivo})`);
  throw new Error(`Não sei se o post saiu: a Meta não confirmou (${motivo}). Abra o seu perfil antes de rodar de novo, senão ele pode sair duas vezes`);
}

async function getPermalink(mediaId) {
  const res = await fetchFn(`${GRAPH}/${mediaId}?fields=permalink&access_token=${TOKEN}`, { signal: AbortSignal.timeout(PRAZO_MS) });
  const json = await res.json();
  return json.permalink || "";
}

// Tudo que da pra conferir no computador, antes da rede: volta a lista inteira do que acertar
function conferir(opts, env, converter) {
  const { imagens, legenda, problemas } = lerPost(opts, { rede: "Instagram", letras: 2200 });
  const faltam = ["INSTAGRAM_ACCESS_TOKEN", "INSTAGRAM_USER_ID", "IMGBB_API_KEY"].filter(n => !env[n]);
  if (faltam.length) problemas.unshift(`falta no .env: ${faltam.join(", ")}`);
  const n = opts.images.length;
  if (n < 2 || n > MAX_IMAGENS) problemas.unshift(`o carrossel leva de 2 a ${MAX_IMAGENS} imagens, e recebi ${n}. ${n < 2 ? "Imagem sozinha se publica pelo aplicativo do Instagram" : "Tire as que sobram ou divida em dois posts"}`);
  const png = imagens.filter(i => i.tipo === "png");
  if (png.length && !opts.converterPng) problemas.push(`a Meta só aceita JPEG, e estas são PNG: ${png.map(i => i.nome).join(", ")}. Rode de novo com --converter-png, que manda uma cópia em JPEG e deixa o seu arquivo como está`);
  else if (png.length && !problemas.length) try { converter(png); } catch (e) { problemas.push(e.message); }
  for (const i of imagens) if (i.tipo === "jpeg" && i.dado.length > MAX_PESO) problemas.push(`${i.nome}: passa de 8 MB, o teto da Meta. Diminua a imagem e rode de novo`);
  return { imagens, legenda, problemas, convertidas: png.length };
}

// Devolve o codigo de saida. O teste passa o .env, o fetch e a tela dele.
async function rodar(args, { env = process.env, fetchFn: f = fetch, log = console.log, erro = console.error, converter = converterPng, pausa: p = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  const opts = parseArgs(args);
  if (opts.sobra.length) { erro(`Nada foi publicado: não conheço a opção ${opts.sobra.join(" ")}. O ensaio é --dry-run`); return 1; }
  if (opts.semValor.length) { erro(`Nada foi publicado: ${faltouValor(opts.semValor)}`); return 1; }
  if (opts.configurar) { await configurar({ env, fetchFn: f, log }); return 0; }
  [TOKEN, USER_ID, IMGBB_KEY, GRAPH, fetchFn] = [env.INSTAGRAM_ACCESS_TOKEN, env.INSTAGRAM_USER_ID, env.IMGBB_API_KEY, graph(env), f];
  pausa = p;

  const { imagens, legenda, problemas, convertidas } = conferir(opts, env, converter);
  if (problemas.length) { erro(["Nada foi publicado. Antes, acerte isto:", ...problemas.map(p => `- ${p}`)].join("\n")); return 1; }
  if (convertidas) log(`${convertidas} em PNG: vai uma cópia em JPEG, e o seu arquivo fica como está.`);
  log(`Conta: ${env.INSTAGRAM_USERNAME ? `@${env.INSTAGRAM_USERNAME}` : "a que o --configurar ligou. O nome dela não está no .env, e entra na próxima renovação do token"}`);
  log(resumo({ imagens, legenda }));
  if (opts.dryRun) {
    log("\nEnsaio: nada saiu deste computador. Ele não fala com a Meta: só a publicação mostra se o token ainda vale e se ela aceita a proporção das imagens.");
    return 0;
  }

  let carouselId;
  try {
    log(`\nFazendo upload das imagens pro imgbb...`);
    const imageUrls = [];
    for (const img of imagens) {
      imageUrls.push(await uploadToImgbb(img));
      log(`  OK: ${img.nome}`);
    }

    log(`\nPreparando as imagens no Instagram...`);
    const containerIds = [];
    for (const [i, { nome }] of imagens.entries()) {
      const id = await createContainer(imageUrls[i], nome);
      await pollStatus(id, nome);
      log(`  OK: ${nome}`);
      containerIds.push(id);
    }

    log(`\nMontando o carrossel...`);
    carouselId = await createCarousel(containerIds, legenda);
    await pollStatus(carouselId, "o carrossel");
  } catch (e) { erro(`Nada foi publicado: ${porQueParou(e)}`); return 1; }

  log(`\nPublicando...`);
  let post;
  try { post = await publish(carouselId); } catch (e) { erro(e.message); return 1; }
  // daqui pra baixo o post ja saiu: nada mais vira falha
  const link = post.id ? await getPermalink(post.id).catch(() => "") : "";
  log(post.config_issue === "CAPTION_NOT_ATTACHED" ? "\nPublicado, mas a Meta deixou a legenda de fora. Abra o post no aplicativo e ponha a legenda por lá." : "\nPublicado!");
  log(link ? `Link: ${link}` : "O link não veio. Abra o seu perfil pra ver o post.");
  return 0;
}

module.exports = { parseArgs, graph, gravarEnv, configurar, rodar, MAX_IMAGENS };

if (require.main === module) {
  rodar(process.argv.slice(2))
    .then(c => { process.exitCode = c; })
    .catch(e => { console.error(porQueParou(e)); process.exitCode = 1; });
}
