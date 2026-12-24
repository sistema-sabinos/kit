const fs = require("fs");
const path = require("path");

// --- Parse args ---
function parseArgs(args) {
  const opts = { platform: "", images: [], caption: "", accountId: "", draft: false, dryRun: false, testar: false };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--platform") opts.platform = args[++i];
    else if (args[i] === "--images") opts.images = args[++i].split(",").map(s => s.trim());
    else if (args[i] === "--caption") opts.caption = args[++i];
    else if (args[i] === "--account-id") opts.accountId = args[++i];
    else if (args[i] === "--draft") opts.draft = true;
    else if (args[i] === "--dry-run") opts.dryRun = true;
    else if (args[i] === "--testar") opts.testar = true;
  }
  return opts;
}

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
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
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

async function uploadImage(filePath) {
  const { upload_url, media_url } = await apiFetch("/v1/media/create-upload-url", { method: "POST" });
  const ext = path.extname(filePath).toLowerCase();
  const contentType = [".jpg", ".jpeg"].includes(ext) ? "image/jpeg" : "image/png";
  const body = fs.readFileSync(filePath);
  const res = await fetchFn(upload_url, { method: "PUT", headers: { "Content-Type": contentType }, body, signal: AbortSignal.timeout(5 * 60_000) });
  if (!res.ok) throw new Error(`Upload ${res.status}: ${await res.text()}`);
  return media_url;
}

async function createPost(opts, accountId, mediaUrls) {
  const payload = {
    caption: opts.caption,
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

// Devolve o codigo de saida. O teste passa a chave e o fetch dele.
async function rodar(args, { chave, fetchFn: f = fetch, log = console.log, erro = console.error }) {
  API_KEY = chave;
  fetchFn = f;
  const opts = parseArgs(args);
  if (!API_KEY) { erro("POSTFORME_API_KEY nao encontrada no .env"); return 1; }
  if (!opts.platform) { erro("--platform obrigatorio (instagram, tiktok, linkedin)"); return 1; }

  // --testar: so confere a chave e a conta conectada, sem subir nada. A chave chega pelo
  // `node --env-file=.env`, sem ninguem ler o .env pelo terminal.
  if (opts.testar) {
    const contas = await listAccounts(opts.platform);
    if (!contas.length) { erro(`Chave ok, mas nenhuma conta ${opts.platform} conectada no Post for Me`); return 1; }
    log(`Chave ok: ${contas.length} conta(s) ${opts.platform} conectada(s): ${contas.map(a => a.username || a.id).join(", ")}`);
    return 0;
  }

  if (!opts.images.length && opts.platform !== "linkedin") { erro("--images obrigatorio"); return 1; }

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

  if (opts.dryRun) {
    log(`\nDRY RUN: nao vai publicar`);
    log(`Plataforma: ${opts.platform}`);
    log(`Imagens: ${opts.images.join(", ")}`);
    log(`Legenda: ${opts.caption.slice(0, 100)}...`);
    log(`Draft: ${opts.draft}`);
    return 0;
  }

  // Upload
  log(`\nFazendo upload de ${opts.images.length} imagens...`);
  const mediaUrls = [];
  for (const img of opts.images) {
    const url = await uploadImage(img);
    log(`  OK: ${path.basename(img)}`);
    mediaUrls.push(url);
  }

  // Publicar
  log(`\nPublicando...`);
  const result = await createPost(opts, accountId, mediaUrls);
  log(`Publicado! ID: ${result.id || JSON.stringify(result)}`);
  return 0;
}

if (require.main === module) {
  rodar(process.argv.slice(2), { chave: process.env.POSTFORME_API_KEY })
    .then(c => { process.exitCode = c; })
    .catch(e => { console.error(e.message); process.exitCode = 1; });
}

module.exports = { rodar };
