// O que vai no post, lido e conferido no computador antes de qualquer envio: as imagens e a legenda. Os dois publish-*.js
// passam por aqui, no ensaio e na publicacao.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

function porQueNaoAbriu(e) {
  if (e.code === "ENOENT") return "não achei esse arquivo. Confira o nome e a pasta";
  if (e.code === "EISDIR") return "é uma pasta. Aqui vai o nome do arquivo";
  return "o arquivo está aí, mas não consegui abrir. Feche o programa que está com ele aberto e rode de novo";
}

// O que os scripts lancam ja vem explicado. O que o proprio fetch lanca (sem internet, prazo estourado, resposta cortada) tem
// outro nome de erro e vem em ingles
const porQueParou = e => e.name === "Error" ? e.message : `a conexão falhou no meio (${e.message}). Confira a internet e rode de novo`;

// O valor que vem depois de uma opcao. No PowerShell que vem no Windows, as aspas vazias de `--caption "" --dry-run` somem, e
// a legenda que acaba em aspas ('TV de 50"') gruda nela a opcao seguinte. Nos dois o ensaio sumiria, e o post iria pro ar: a
// opcao entra em semValor, e o script para. Aspas vazias que chegam inteiras no --caption querem dizer "sem legenda"
function lerValor(opcao, valor, semValor) {
  if (valor === undefined || (!valor.trim() && opcao !== "--caption") || /^--|\s--[a-z]/.test(valor)) semValor.push(opcao);
  return valor ?? "";
}
const faltouValor = opcoes => `faltou o valor de ${opcoes.join(" e ")}, ou o terminal juntou nele a opção seguinte. ${opcoes.includes("--caption") ? "Ponha a legenda no post.md e use o --legenda-de; pra sair sem legenda, tire o --caption" : "Confira as aspas e rode de novo"}`;

// Sai do comeco do arquivo, nunca do nome: PNG renomeado pra .jpg segue PNG, e a Meta recusa
function tipoDaImagem(dado) {
  const inicio = dado.toString("hex", 0, 4);
  return inicio.startsWith("ffd8ff") ? "jpeg" : inicio === "89504e47" ? "png" : null;
}

// A secao "## Legenda" do post.md. No --caption o terminal come o $ do preco ("R$50" chega "R0"), e o valor errado iria pro
// ar; lida do arquivo, a legenda chega inteira
function lerLegenda(arquivo, problemas) {
  let texto;
  try { texto = fs.readFileSync(arquivo, "utf8"); } catch (e) { problemas.push(`${arquivo}: ${porQueNaoAbriu(e)}`); return ""; }
  // o PowerShell que vem no Windows grava fora do UTF-8, e a leitura troca cada acento por este losango
  if (texto.includes(String.fromCharCode(0xfffd))) {
    problemas.push(`${path.basename(arquivo)}: está num formato antigo do Windows, e os acentos sairiam quebrados. Salve de novo em UTF-8 (no Bloco de Notas: Arquivo, Salvar como, Codificação UTF-8) e confira a legenda`);
    return "";
  }
  // o trimStart tira a marca invisivel que o Bloco de Notas e o PowerShell podem por antes da primeira linha
  const linhas = texto.trimStart().split(/\r?\n/);
  const comeco = linhas.findIndex(l => /^##\s+legenda\s*$/i.test(l));
  const resto = comeco < 0 ? [] : linhas.slice(comeco + 1);
  const fim = resto.findIndex(l => /^##\s/.test(l));
  const legenda = resto.slice(0, fim < 0 ? undefined : fim).join("\n").trim();
  if (!legenda) problemas.push(`${path.basename(arquivo)}: não achei texto na seção "## Legenda". Pra sair sem legenda, tire o --legenda-de`);
  return legenda;
}

// Lugar por preencher na legenda. MOLDE e o texto que o post.md traz entre < e >; em "preço < 50" o sinal tem espaco, e passa.
// CAMPO, XIS e TAMANHO sao copia da leitura da /humanizar (scripts/lib/pendencia.mjs), que este molde nao alcanca; a bancada
// cobra as duas iguais
const MOLDE = /<[^<>\s](?:[^<>\n]*[^<>\s])?>/;
const CAMPO = /\[\s*(?:(?:[aà]\s+)?preencher\b[^[\]]*|[aà]\s+(?:confirmar|definir)\b[^[\]]*|(?:confirmar|definir)\s*)\](?!\()|\{\{[^{}]*\}\}/;
// "XX" no lugar de numero: junto de moeda, porcentagem, medida, prazo ou de outro "XX"
const XIS = [
  /(?:r|us)\$\s*x+(?![a-z0-9])(?:[.,]x+)*/, // R$ XX, R$ X,XX
  /(?<![a-z0-9])x+(?:[.,]x+)?\s?%/, // XX%
  /(?<![a-z0-9])x{2,}(?:(?:[,./:-]|\s+x\s+)x{2,})+(?![a-z0-9])/, // XX/XX/XXXX, XX x XX
  /(?<![a-z0-9])x{2,}\s?(?:cm|mm|km|kg|mg|ml|mah|hz|rpm|watts?|volts?|litros?|gramas?|metros?|dias?|horas?|semanas?|m[eê]s(?:es)?|minutos?|parcelas?|vezes|unidades?|pe[cç]as?|itens|fotos|p[aá]ginas?)(?![a-z0-9])/,
  /(?<![a-z0-9])x{2,}\s(?:g|l|m|w|v)(?![a-z0-9])/, // XX g
];
const TAMANHO = /^X+\s[GLM]$/;
const MARCA = new RegExp([MOLDE, CAMPO, ...XIS].map(r => r.source).join("|"), "gi");
const porPreencher = texto => [...new Set([...texto.matchAll(MARCA)].map(m => m[0]).filter(m => !TAMANHO.test(m)))];

// Slide que a /carrossel reprovou por texto cortado fica com o HTML e sem imagem, e o carrossel sairia sem ele, calado. Olha
// a pasta, nunca a lista: dividir em dois posts e escolha da pessoa. E a conta da /publicar-social (scripts/plano.mjs), que
// este molde nao alcanca; a bancada cobra as duas iguais
const nomesEm = pasta => { try { return fs.readdirSync(pasta); } catch { return []; } };
function slidesSemImagem(images) {
  const pastas = [...new Set(images.map(a => path.dirname(path.resolve(a))))].filter(p => /^final(-916)?$/.test(path.basename(p)));
  return pastas.flatMap(pasta => {
    const nome = path.basename(pasta), tem = nomesEm(pasta).map(n => Number(/^slide-(\d+)\.(?:png|jpe?g|mp4)$/i.exec(n)?.[1]));
    const faltam = nomesEm(path.join(pasta, "..", nome.replace("final", "html"))).map(n => /^slide-(\d{2})\.html$/.exec(n)?.[1]).filter(n => n && !tem.includes(Number(n))).sort();
    return faltam.length ? [`falta imagem em ${nome}/: ${faltam.map(n => `slide-${n}`).join(", ")}. O HTML existe e a imagem não saiu. Arrume pela /carrossel antes de publicar, ou apague o HTML se o slide saiu do post de propósito`] : [];
  });
}

// Devolve { imagens: [{ nome, tipo, dado }], legenda, problemas: [frase] }. `letras` e o teto da legenda na rede.
function lerPost({ images, caption, legendaDe }, { rede, letras }) {
  const imagens = [], problemas = [];
  for (const arquivo of images) {
    try {
      const dado = fs.readFileSync(arquivo), tipo = tipoDaImagem(dado);
      if (tipo) imagens.push({ nome: path.basename(arquivo), tipo, dado });
      else problemas.push(`${arquivo}: não é imagem JPG nem PNG por dentro. Se é foto, salve como JPG e rode de novo; vídeo se publica pelo aplicativo`);
    } catch (e) { problemas.push(`${arquivo}: ${porQueNaoAbriu(e)}`); }
  }
  problemas.push(...slidesSemImagem(images));
  const legenda = legendaDe === null ? caption : lerLegenda(legendaDe, problemas);
  if (legenda.length > letras) problemas.push(`a legenda tem ${legenda.length} caracteres, e o ${rede} aceita até ${letras}. Encurte o texto`);
  const marcas = porPreencher(legenda);
  if (marcas.length) problemas.push(`a legenda ainda tem lugar por preencher: ${marcas.join(", ")}. Ponha o dado de verdade`);
  return { imagens, legenda, problemas };
}

// o ensaio mostra a legenda inteira, pra comparar com o texto aprovado
const resumo = ({ imagens, legenda }) => `Imagens, nesta ordem (${imagens.length}): ${imagens.map(i => i.nome).join(", ") || "nenhuma"}\nLegenda (${legenda.length} caracteres):\n${legenda || "nenhuma"}`;

// fundo branco porque JPEG nao tem transparencia, e o transparente sairia preto. Imagem estragada nao para as outras
const NO_WINDOWS = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$jpeg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$qualidade = New-Object System.Drawing.Imaging.EncoderParameters 1
$qualidade.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 92L
foreach ($i in ($env:PARA_JPEG | ConvertFrom-Json)) {
  try {
    $de = [System.Drawing.Image]::FromFile($i.de)
    $para = New-Object System.Drawing.Bitmap $de.Width, $de.Height
    $tela = [System.Drawing.Graphics]::FromImage($para)
    $tela.Clear([System.Drawing.Color]::White)
    $tela.DrawImage($de, 0, 0, $de.Width, $de.Height)
    $para.Save($i.para, $jpeg, $qualidade)
    $tela.Dispose(); $para.Dispose(); $de.Dispose()
  } catch { }
}`;

// Troca cada PNG da lista por uma copia em JPEG, que e so o que a Graph API aceita. Usa o que o computador ja tem, sem
// instalar nada: o .NET do Windows, pelo PowerShell, ou o sips do Mac. A copia nasce e some numa pasta temporaria: o arquivo
// da pessoa fica como esta, e nao sobra JPEG velho pra ir no lugar do slide que mudou depois
function converterPng(imagens, { plataforma = process.platform, rodar = spawnSync } = {}) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "publicar-instagram-"));
  try {
    const lista = imagens.map(({ dado }, i) => {
      const de = path.join(pasta, `${i}.png`);
      fs.writeFileSync(de, dado);
      return { de, para: path.join(pasta, `${i}.jpg`) };
    });
    const op = { encoding: "utf8", windowsHide: true, timeout: 120_000 };
    if (plataforma === "win32") rodar("powershell", ["-NoProfile", "-NonInteractive", "-Command", NO_WINDOWS], { ...op, env: { ...process.env, PARA_JPEG: JSON.stringify(lista) } });
    else for (const { de, para } of lista) rodar("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "92", de, "--out", para], op);
    // quem diz se deu certo e o arquivo que saiu, nunca o codigo do programa
    const copias = lista.map(({ para }) => fs.existsSync(para) ? fs.readFileSync(para) : Buffer.alloc(0));
    const faltou = imagens.filter((_, i) => tipoDaImagem(copias[i]) !== "jpeg").map(i => i.nome);
    if (faltou.length) throw new Error(`não consegui fazer a cópia em JPEG de ${faltou.join(", ")} neste computador. Salve como JPG num editor de imagem (no Paint: Arquivo, Salvar como, Imagem JPEG) e publique as JPG`);
    imagens.forEach((im, i) => Object.assign(im, { tipo: "jpeg", dado: copias[i] }));
  } finally { fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
}

module.exports = { lerValor, faltouValor, lerPost, resumo, converterPng, porQueParou };
