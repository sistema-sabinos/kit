const { lerValor, faltouValor, lerPost, resumo, porQueParou } = require("./post.js");

// --- Parse args ---
function parseArgs(args) {
  const opts = { platform: "", images: [], caption: "", legendaDe: null, accountId: "", resultado: "", draft: false, dryRun: false, testar: false, sobra: [], semValor: [] };
  for (let i = 0; i < args.length; i++) {
    const valor = () => lerValor(args[i], args[++i], opts.semValor);
    if (args[i] === "--platform") opts.platform = valor();
    else if (args[i] === "--images") opts.images = valor().split(",").map(s => s.trim()).filter(Boolean);
    else if (args[i] === "--caption") opts.caption = valor();
    else if (args[i] === "--legenda-de") opts.legendaDe = valor();
    else if (args[i] === "--account-id") opts.accountId = valor();
    else if (args[i] === "--resultado") opts.resultado = valor();
    else if (args[i] === "--draft") opts.draft = true;
    else if (args[i] === "--dry-run") opts.dryRun = true;
    else if (args[i] === "--testar") opts.testar = true;
    else opts.sobra.push(args[i]);
  }
  return opts;
}

// O que cada rede leva por aqui. Imagem acima do teto o Post for Me corta calado, e o post sai so com as primeiras
// (docs.postforme.dev/guides/carousels, conferido em 2026-12-31). Por isso rede de fora da tabela e recusada
const REDES = {
  instagram: { nome: "Instagram", imagens: 10, letras: 2200 },
  tiktok: { nome: "TikTok", imagens: 32, letras: 2200 },
  linkedin: { nome: "LinkedIn", imagens: 20, letras: 3000 },
};
// quanto o script espera a rede responder antes de deixar a conferencia pra depois: 18 consultas, uma a cada 5 s
const CONSULTAS = 18;
const PAUSA_MS = 5_000;

const BASE = "https://api.postforme.dev";
let API_KEY = "";
let fetchFn = fetch;

async function apiFetch(endpoint, options = {}) {
  const res = await fetchFn(`${BASE}${endpoint}`, {
    ...options,
    headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json", ...options.headers },
    // prazo: conexao presa vira erro em 60 s, em vez de deixar a tela parada
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw Object.assign(new Error(`API ${res.status}: ${await res.text()}`), { status: res.status });
  return res.json();
}

// A lista vem em paginas: sem ir ate o fim, a conta certa pode ficar de fora.
async function listAccounts(platform) {
  const contas = [];
  for (;;) {
    const r = await apiFetch(`/v1/social-accounts?platform=${platform}&offset=${contas.length}`);
    const pagina = r.data || [];
    contas.push(...pagina);
    if (!r.meta?.next || !pagina.length) break;
  }
  return contas.filter(a => a.status === "connected");
}

async function uploadImage({ dado, tipo }) {
  const { upload_url, media_url } = await apiFetch("/v1/media/create-upload-url", { method: "POST" });
  const res = await fetchFn(upload_url, { method: "PUT", headers: { "Content-Type": `image/${tipo}` }, body: dado, signal: AbortSignal.timeout(5 * 60_000) });
  if (!res.ok) throw new Error(`Upload ${res.status}: ${await res.text()}`);
  return media_url;
}

async function createPost(opts, caption, accountId, mediaUrls) {
  const payload = {
    caption,
    social_accounts: [accountId],
    media: mediaUrls.map(url => ({ url })),
  };
  if (opts.platform === "tiktok") {
    payload.platform_configurations = {
      tiktok: { is_draft: opts.draft, privacy_status: "public", auto_add_music: !opts.draft },
    };
  } else {
    payload.isDraft = opts.draft;
  }
  return apiFetch("/v1/social-posts", { method: "POST", body: JSON.stringify(payload) });
}

// Criar o post e so entregar ao servico: se a rede aceitou, quem diz e o resultado, que so existe depois que o post fica
// "processed" (docs.postforme.dev/guides/post-results). Antes disso devolve null.
async function lerResultado(id) {
  const post = await apiFetch(`/v1/social-posts/${id}`);
  if (post.status !== "processed") return null;
  const { data } = await apiFetch(`/v1/social-post-results?post_id=${id}`);
  return data.find(r => r.post_id === id) ?? null;
}

// Devolve o codigo de saida. O teste passa a chave, o fetch e a pausa dele.
async function rodar(args, { chave, fetchFn: f = fetch, log = console.log, erro = console.error, pausa = ms => new Promise(r => setTimeout(r, ms)) }) {
  API_KEY = chave;
  fetchFn = f;
  const opts = parseArgs(args);
  if (opts.sobra.length) { erro(`Nada foi enviado: não conheço a opção ${opts.sobra.join(" ")}. O ensaio é --dry-run`); return 1; }
  if (opts.semValor.length) { erro(`Nada foi enviado: ${faltouValor(opts.semValor)}`); return 1; }
  if (!API_KEY) { erro("POSTFORME_API_KEY nao encontrada no .env"); return 1; }
  if (!opts.platform) { erro("--platform obrigatorio (instagram, tiktok, linkedin)"); return 1; }
  const rede = REDES[opts.platform];
  if (!rede) { erro(`Nada foi enviado: "${opts.platform}" não sai por aqui. No --platform vai instagram, tiktok ou linkedin`); return 1; }

  // o que aconteceu de verdade, na publicacao e no --resultado
  const contar = (id, r) => {
    if (!r) {
      log(`O Post for Me recebeu o post e ainda está processando: não dá pra dizer que saiu. Não publique de novo. Daqui a uns minutos, veja com:\nnode --env-file=.env .claude/skills/publicar-instagram/scripts/publish-postforme.js --platform ${opts.platform}${opts.draft ? " --draft" : ""} --resultado ${id}`);
      return 0;
    }
    if (!r.success) {
      erro(`Nada foi publicado: o ${rede.nome} recusou o post: ${typeof r.error === "string" ? r.error : JSON.stringify(r.error)}`);
      return 1;
    }
    if (opts.draft) log(`Entregue como rascunho no aplicativo do ${rede.nome}. Ninguém vê ainda: abra o aviso que chegou lá, escolha a música e publique.`);
    else log(`Publicado no ${rede.nome}: ${r.platform_data?.url ?? "o link não veio. Abra o seu perfil pra ver o post."}`);
    return 0;
  };
  if (opts.resultado) return contar(opts.resultado, await lerResultado(opts.resultado));

  // --testar: so confere a chave e a conta conectada, sem subir nada. A chave chega pelo
  // `node --env-file=.env`, sem ninguem ler o .env pelo terminal.
  if (opts.testar) {
    const contas = await listAccounts(opts.platform);
    if (!contas.length) { erro(`Chave ok, mas nenhuma conta ${opts.platform} conectada no Post for Me`); return 1; }
    log(`Chave ok: ${contas.length} conta(s) ${opts.platform} conectada(s): ${contas.map(a => a.username || a.id).join(", ")}`);
    return 0;
  }

  if (!opts.images.length && opts.platform !== "linkedin") { erro("--images obrigatorio"); return 1; }

  // Conferir no computador, antes de qualquer chamada
  const { imagens, legenda, problemas } = lerPost(opts, { rede: rede.nome, letras: rede.letras });
  if (opts.images.length > rede.imagens) problemas.unshift(`o Post for Me leva até ${rede.imagens} imagens no ${rede.nome}, e recebi ${opts.images.length}: as que passam ele corta sem avisar. Divida em dois posts${opts.platform === "instagram" ? " ou publique pela Graph API, que leva até 20" : ""}`);
  if (problemas.length) { erro(["Nada foi enviado. Antes, acerte isto:", ...problemas.map(p => `- ${p}`)].join("\n")); return 1; }

  // Buscar conta
  const accounts = await listAccounts(opts.platform);
  if (!accounts.length) { erro(`Nenhuma conta ${opts.platform} conectada no Post for Me`); return 1; }
  const lista = accounts.map(a => `  ${a.username || "sem nome"} (${a.id})`).join("\n");
  const conta = opts.accountId ? accounts.find(a => a.id === opts.accountId) : accounts.length === 1 ? accounts[0] : null;
  if (!conta) {
    erro(`${opts.accountId ? `A conta ${opts.accountId} nao esta conectada` : `Tem ${accounts.length} contas ${opts.platform} conectadas`}. Escolha uma com --account-id <id>:\n${lista}`);
    return 1;
  }
  const accountId = conta.id;
  log(`Conta: ${conta.username || accountId} (${opts.platform})`);

  if (opts.draft) log("Vai como rascunho.");
  log(resumo({ imagens, legenda }));
  if (opts.dryRun) {
    log(`\nEnsaio: nada foi enviado. A chave e a conta estão certas; só a publicação mostra se o ${rede.nome} aceita o post.`);
    return 0;
  }

  // Upload
  log(`\nFazendo upload das imagens...`);
  const mediaUrls = [];
  try {
    for (const img of imagens) {
      mediaUrls.push(await uploadImage(img));
      log(`  OK: ${img.nome}`);
    }
  } catch (e) { erro(`Nada foi publicado: ${porQueParou(e)}`); return 1; }

  // Publicar
  let post;
  try { post = await createPost(opts, legenda, accountId, mediaUrls); } catch (e) {
    // resposta 4xx e recusa. Conexao que cai ou erro do servidor deixa a duvida, e repetir no escuro publica duas vezes
    if (e.status < 500) erro(`Nada foi publicado: ${e.message}`);
    else erro(`Não sei se o post entrou: o Post for Me não confirmou (${e.message}). Olhe o painel dele e o seu perfil antes de rodar de novo, senão ele pode sair duas vezes`);
    return 1;
  }
  // fora do TikTok o rascunho mora no servico e nunca vai pra rede (docs.postforme.dev/guides/scheduling)
  if (opts.draft && opts.platform !== "tiktok") {
    log(`\nO post ficou guardado como rascunho dentro do Post for Me (${post.id}), e não foi pro ${rede.nome}. Pra publicar, rode de novo sem o --draft.`);
    return 0;
  }
  log(`\nEnviado ao Post for Me (${post.id}). Esperando a resposta do ${rede.nome}...`);
  for (let vez = 0; vez < CONSULTAS; vez++) {
    await pausa(PAUSA_MS);
    // consulta que cai nao muda o que ja foi enviado: tenta de novo na proxima
    const r = await lerResultado(post.id).catch(() => null);
    if (r) return contar(post.id, r);
  }
  return contar(post.id, null);
}

if (require.main === module) {
  rodar(process.argv.slice(2), { chave: process.env.POSTFORME_API_KEY })
    .then(c => { process.exitCode = c; })
    .catch(e => { console.error(porQueParou(e)); process.exitCode = 1; });
}

module.exports = { rodar };
