# Catalogo de Ferramentas

Referencia de APIs, CLIs e conectores que podem ser usados dentro de skills do Claude Code.
Consulte este arquivo antes de criar skills novas pra saber o que ja esta disponivel.
Onde diz "Salvar X no `.env`": a IA roda `node .claude/skills/conectar/scripts/chave.mjs abrir X`, que abre o arquivo no editor
da pessoa com a linha `X=` pronta; a pessoa cola o valor, salva e fecha a aba; e a IA confere com
`node .claude/skills/conectar/scripts/chave.mjs tem X`. O valor nunca vai no chat.

---

## Criar visuais (HTML pra PNG)

### Playwright CLI
**O que faz:** Renderiza qualquer HTML em imagem PNG (carrosseis, slides, propostas, cards)
**Precisa de conta:** Nao, roda local
**Como instalar:**
```bash
npx playwright install chromium
```
**Como usar numa skill:**
```bash
npx playwright screenshot --viewport-size=1080,1350 --full-page "file:///caminho/slide.html" "slide.png"
```
**Tamanhos comuns:**
- Instagram feed: 1080x1350
- Instagram/TikTok story: 1080x1920
- Slide 16:9: 1920x1080
- Card quadrado: 1080x1080

### Remotion
**O que faz:** Gera videos programaticamente a partir de componentes React (animacoes, criativos de ads, intros)
**Precisa de conta:** Nao, roda local
**Como instalar:** `npx create-video@latest`
**Quando usar:** Skills que geram criativos animados, abertura de videos, anuncios em video, motion graphics simples
**Atencao:** mais complexo que Playwright. So usar quando precisar de animacao/video, nao pra imagem estatica

---

## Publicar na web

### Cloudflare Pages API
**O que faz:** Publica arquivos HTML estaticos com link publico (propostas, landing pages, estudos, mini-LPs)
**Precisa de conta:** Sim, Cloudflare (gratis)
**Configurar:** Pelo modelo `publicar-site` da biblioteca (`../skills/publicar-site/`, entra no projeto pelo `/mapear`), que guia as tres chaves do `.env` e sobe so a pagina e o que ela usa: link proprio por padrao, `--fixo` na pagina feita pra ser achada. Nunca rodar `wrangler pages deploy` na pasta do projeto: ele sobe tudo que esta nela, com planilha, contexto e proposta de outro cliente
**Quando usar:** Sempre que a skill gerar um HTML que precisa ser compartilhado por link

### Cloudflare Workers (Wrangler)
**O que faz:** Codigo serverless rodando na borda da Cloudflare (APIs, webhooks, automacoes, redirects, cron jobs)
**Precisa de conta:** Sim, Cloudflare (gratis ate 100k requests/dia)
**Configurar:** Salvar `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` no `.env`. Comando: `npx wrangler deploy --cwd app/codigo --env-file <caminho completo do .env>`, trocando `app/codigo` pela pasta que so tem o codigo ou o site, nunca a raiz do negocio: sem o `wrangler.jsonc` ele se configura sozinho e, achando um `index.html`, sobe a pasta inteira
**Quando usar:** Site inteiro, de varias paginas, e skills que precisam de backend leve sem servidor: webhook de pagamento, redirect com UTMs, cron diario, automacao que precisa de URL publica
**Diferenca pro Pages:** Pagina unica vai pro Pages, pelo `publicar-site`. Site inteiro e codigo dinamico vao pro Workers: e por ele que a Cloudflare manda comecar site novo (conferido em 2026-12-31 em https://developers.cloudflare.com/pages/)

### Vercel CLI
**O que faz:** Publica apps Next.js, Vite, React em segundos com CDN global
**Precisa de conta:** Sim, Vercel. O plano gratis e so pra uso pessoal, sem fim comercial: app ou site do negocio pede o plano pago (conferido em 2026-12-31 em https://vercel.com/legal/terms; o preco se confere na hora)
**Configurar:** a IA roda `npm i -g vercel` e depois `vercel login`, que mostra um link de confirmacao; a IA manda o link no chat e a pessoa so entra na conta e aprova o acesso
**Como usar numa skill:** `vercel --cwd app/codigo --yes --prod`, trocando `app/codigo` pela pasta que so tem o codigo ou o site, nunca a raiz do negocio: ela sobe tudo que esta na pasta, `.env` incluido, e so deixa de fora o que o `.vercelignore` manda e uma lista curta dela, como `.git`, `node_modules` e `.env.local` (conferido em 2026-12-31 em https://vercel.com/docs/deployments/vercel-ignore)
**Quando usar:** Skills que constroem ou fazem deploy de apps Next.js, dashboards, plataformas

---

## Publicar em redes sociais

### Post for Me API
**O que faz:** Publica posts no Instagram e TikTok direto do Claude Code
**Precisa de conta:** Sim, postforme.dev
**Custo:** pago. O preco de hoje se confere na pagina de preco deles (postforme.dev/pricing), na hora; o kit nao guarda o numero
**Rota padrao:** o `/publicar-social` (pacote de midia social, pelo Buffer). O Post for Me e a alternativa pra quem nao quer o Buffer
**Configurar:** Salvar `POSTFORME_API_KEY` no `.env`
**Como usar numa skill:** o script vem no modelo `publicar-instagram` da biblioteca (`../skills/publicar-instagram/`, entra no projeto pelo `/mapear`), que ensaia antes de publicar. Pra conferir a chave e a conta:
```bash
node --env-file=.env .claude/skills/publicar-instagram/scripts/publish-postforme.js --platform instagram --testar
```
**Quando usar:** Skills de carrossel, conteudo visual, publicacao automatica

### WhatsApp Cloud API / provedores
**O que faz:** Envia e recebe mensagens de WhatsApp programaticamente (atendimento, notificacao, automacao)
**Precisa de conta:** Sim, como administrador do negocio no Meta Business. Dois caminhos oficiais:
- **Provedor intermediario (BSP), parceiro da Meta:** mais simples de plugar, e por onde se le o que chega. Antes de ligar, a IA procura o nome dele na lista de parceiros da Meta (https://business.facebook.com/messaging/partner-showcase). Se ele oferecer, da pra manter o numero do WhatsApp Business do celular, com um preco: o aplicativo perde a lista de transmissao, e o WhatsApp instalado no Windows deixa de servir: ali sobra o WhatsApp Web (conferido em 2026-12-31 em https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users). Quem vende por lista usa um numero separado. Cobra mensalidade propria alem do custo Meta (o valor de hoje se confere no site do provedor, na hora)
- **Direto na Meta (Cloud API), sem provedor:** a Meta tem uma porta oficial pro Claude, em teste e liberada aos poucos: `https://mcp.facebook.com/whatsapp_business_tools` (passo a passo em https://developers.facebook.com/documentation/mcp/whatsapp-business-tools-mcp). Ela cadastra o numero, cria o modelo e manda mensagem, mas nao le a caixa de entrada. Pede um aplicativo da pessoa no portal da Meta, com o WhatsApp ligado nele, e um numero separado, que nao esteja em uso em nenhum WhatsApp
**Custo:** a Meta cobra por mensagem entregue. A que o negocio comeca sai em modelo aprovado antes (template), e marketing custa mais que utilidade. Responder quem chamou, em ate 24 horas, tem uma cota gratis por mes, por numero; passou da cota, cada resposta e cobrada, e sem forma de pagamento cadastrada na Meta ela para de chegar. A cota e os precos mudam: conferir na hora em https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing
**Nunca ligar:** programa que nao e parceiro da Meta. Ele entra como dispositivo conectado do WhatsApp, por QR code ou por um codigo de oito caracteres, sem passar pela janela da Meta: quebra os termos do WhatsApp, e a pessoa pode perder o numero do negocio, mesmo so pra ler (https://faq.whatsapp.com/1217634902127718). O provedor oficial tambem pode mostrar um QR code ou pedir um codigo, so que dentro da janela da Meta, com o login do Facebook da pessoa. Robo mexendo no WhatsApp Web corre o mesmo risco. O caminho seguro pra ler conversa e a pessoa exportar ela, e a `/atendimento` le
**Configurar:** Tokens no `.env` (varia por provedor)
**Atencao:** e a integracao de maior friccao deste catalogo (leva dias). Enquanto nao sai, a triagem manual assistida (conversa exportada, ou colada pro Claude classificar e rascunhar) resolve boa parte
**Quando usar:** Skills de atendimento automatico, envio de notificacao, follow-up de venda

---

## Buscar conteudo da web

### WebFetch (nativo)
**O que faz:** Le o conteudo de qualquer URL e traz como texto
**Precisa de conta:** Nao, ja vem no Claude Code
**Quando usar:** Pesquisa de referencias, ler artigos, buscar dados de sites

### WebSearch (nativo)
**O que faz:** Pesquisa no Google e traz resultados
**Precisa de conta:** Nao, ja vem no Claude Code
**Quando usar:** Quando o usuario precisa pesquisar antes de criar conteudo

### Jina Reader
**O que faz:** Converte qualquer URL em markdown limpo (melhor que WebFetch pra artigos longos)
**Precisa de conta:** Nao
**Como usar:** Acessar `https://r.jina.ai/{URL}` via WebFetch
**Quando usar:** Extrair texto de artigos, blog posts, paginas com muito HTML

### DataForSEO
**O que faz:** Da acesso a dados de SEO/SEM em escala: volume de busca, SERP do Google e YouTube, palavras-chave, dificuldade
**Precisa de conta:** Sim, dataforseo.com (pago, mas barato por consulta)
**Configurar:** Salvar `DATAFORSEO_LOGIN` e `DATAFORSEO_PASSWORD` no `.env`
**Quando usar:** Skills de pesquisa de pauta, triagem de tema pra video, analise de oportunidade SEO, validacao de nicho

---

## Extrair conteudo de video

### yt-dlp (CLI)
**O que faz:** Baixa transcricoes/legendas de videos do YouTube e mais de 1000 sites (Instagram, TikTok, X, Vimeo, etc)
**Precisa de conta:** Nao, roda local
**Como instalar:**
```bash
brew install yt-dlp        # Mac
winget install yt-dlp      # Windows
```
**Quando usar:** Skills que partem de um video pra criar conteudo (carrossel, newsletter, roteiro)

---

## Transcrever audio

### OpenAI Whisper API
**O que faz:** Transcreve audio em texto com alta qualidade, suporta varios idiomas
**Precisa de conta:** Sim, OpenAI (pago por minuto de audio; o valor de hoje se confere em https://developers.openai.com/api/docs/pricing, na hora)
**Configurar:** Salvar `OPENAI_API_KEY` no `.env`
**Quando usar:** Transcrever audio de reuniao, podcast, audio de WhatsApp, qualquer arquivo de audio que nao seja video do YouTube
**Atencao:** a OpenAI tira o `whisper-1` da API em 2027-02-26 e indica o `gpt-transcribe` ou o `gpt-live-transcribe` no lugar (conferido em 2026-10-19 em https://developers.openai.com/api/docs/deprecations); conferir o modelo na hora de ligar
**Dica:** Tem versao open-source (whisper.cpp) pra rodar local sem custo, mais lenta

### AssemblyAI
**O que faz:** Transcricao de audio com features extras: identificacao de quem falou (diarization), timestamps por palavra, sentimento, resumo automatico
**Precisa de conta:** Sim, assemblyai.com (free tier generoso)
**Configurar:** Salvar `ASSEMBLYAI_API_KEY` no `.env`
**Quando usar:** Quando precisar saber QUEM falou cada parte (entrevista, reuniao multi-pessoa), ou quiser features alem da transcricao crua

---

## Gerar imagens com IA

### Gemini (Google AI)
**O que faz:** Gera imagens a partir de texto; a mesma chave tambem serve pra assistir video (/assistir-video) e transcrever
**Precisa de conta:** Sim, Google AI Studio. **Pre-pago:** compra minima de credito (o valor de hoje aparece na tela de compra), que expira em 12 meses. Quando o credito zera, TUDO que usa a chave para de uma vez; vale ligar recarga automatica com teto
**Configurar:** Salvar `GEMINI_API_KEY` no `.env`
**Atencao:** nunca fixar nome de modelo no codigo; listar os modelos pela API e escolher em runtime (modelo em preview some sem aviso)
**Quando usar:** Capas, ilustracoes, imagens pra posts, analise de video

### GPT Image (OpenAI)
**O que faz:** Gera e edita imagens a partir de texto (o DALL-E saiu da API em 2026-05-12)
**Precisa de conta:** Sim, OpenAI (pago)
**Configurar:** Salvar `OPENAI_API_KEY` no `.env`
**Atencao:** o id do modelo muda rapido: em 2026-10-19 eram o `gpt-image-2.5-sunburst` (o mais capaz) e o `gpt-image-2.5-flare` (o rapido do dia a dia), e o `gpt-image-1` sai em 2026-10-23. Conferir o id na hora em https://developers.openai.com/api/docs/models
**Quando usar:** Alternativa ao Gemini pra geracao de imagens

### FAL API
**O que faz:** Plataforma de inferencia de modelos de imagem premium: gpt-image-2, Flux, Recraft, Stable Diffusion 3, Nano Banana 2 (Gemini), entre outros
**Precisa de conta:** Sim, fal.ai (pago por imagem, varia por modelo)
**Configurar:** Salvar `FAL_KEY` no `.env`
**Quando usar:** Quando Gemini/GPT Image nao dao a qualidade necessaria. FAL roda os modelos mais novos e tem o melhor pra cada caso de uso (photorealismo, ilustracao, mockup, ad creative)

---

## Trabalhar com planilhas e dados

### Google Sheets API (gspread)
**O que faz:** Le e escreve em planilhas do Google Sheets via Python
**Precisa de conta:** Sim, conta Google + service account no Google Cloud
**Configurar:**
1. Criar service account no console.cloud.google.com
2. Habilitar Google Sheets API e Google Drive API
3. Baixar JSON da service account
4. Compartilhar a planilha com o email da service account como editor
5. Salvar caminho do JSON no `.env`
**Como usar numa skill:**
```python
import gspread
gc = gspread.service_account(filename='credenciais.json')
sheet = gc.open('Nome da Planilha').sheet1
```
**Quando usar:** Skills que leem planilha de controle, atualizam dados, geram relatorio em planilha, sincronizam dados entre sistemas

---

## Trabalhar com codigo e Git

### gh CLI / GitHub API
**O que faz:** Interage com GitHub direto do terminal: criar PRs, releases, issues, ver checks de CI, gerenciar repos
**Precisa de conta:** Sim, GitHub (gratis)
**Como instalar:**
```bash
brew install gh             # Mac
winget install GitHub.cli   # Windows
gh auth login --web
```
Quem roda e a IA, nunca a pessoa. No login, a IA manda no chat o codigo que aparecer (8 caracteres, tipo ABCD-1234)
e o link github.com/login/device; a pessoa abre o link, cola o codigo e clica em Authorize.
**Como usar numa skill:**
```bash
gh pr create --title "..." --body "..."
gh pr list
gh release create v1.0.0
```
**Quando usar:** Skills que automatizam fluxo de Git: abrir PR depois de uma feature, criar release, comentar em issue, listar PRs pendentes

---

## Trafego pago e analytics

> Pra Meta Ads, Google Ads e GA4, nao programar contra a API na mao. Na Meta (Instagram e Facebook), a rota e o conector oficial dela com a skill `/trafego` do SabinOS por cima (regua do negocio, ponto de empate e auditoria por script testado), que e condicional e entra no projeto pelo `/setup` quando o negocio anuncia. Google Ads e GA4 ficam fora da `/trafego`: a rota deles e um plugin de anuncios do marketplace oficial do Claude Code (`/plugins`, categoria de ads: auditoria e criacao de campanha Meta, Google, YouTube e TikTok) ou um conector MCP, nas fichas abaixo. Nome, comando e preco mudam com o tempo: VERIFICAR AO VIVO antes de instalar. Listados tambem em `../skills/catalogo.md` (o catalogo de skills, nesta mesma biblioteca).

### Google Analytics 4 (Data API)
**O que faz:** Le dados de propriedades GA4: sessoes, usuarios, pageviews, conversoes, fontes de trafego, landing pages, dados em tempo real
**Precisa de conta:** Sim, propriedade GA4 + service account com acesso de leitura
**Recomendacao:** Plugin de ads do marketplace oficial (`/plugins`) que leia GA4. O conector oficial do Google (https://developers.google.com/analytics/devguides/MCP, conferido em 2026-12-31) roda no computador e pede Python 3.10, `pipx` ou `uv`, o `gcloud` e um projeto no Google Cloud com as APIs do Analytics ligadas. Sem nenhum dos dois, service account + Data API dentro de uma skill propria criada pelo `/mapear`
**Quando usar:** Skills que precisam ler trafego, performance de landing pages, conversoes, dados de comportamento do site

### Meta Ads (Marketing API)
**O que faz:** Gerencia campanhas no Facebook/Instagram Ads: criar, editar, pausar, duplicar, ler insights, configurar publicos
**Precisa de conta:** Sim, conta de anuncios Meta (pelo conector oficial, so o login do Facebook; pela API direta, token de longa duracao)
**Recomendacao:** Conector oficial de anuncios da Meta (`https://mcp.facebook.com/ads`, adicionado como conector personalizado no claude.ai; o passo esta no `/conectar`, item 5), com a skill `/trafego` por cima pra regua e auditoria. Depois dele, plugin de ads do marketplace oficial (`/plugins`) ou conector MCP de Meta Ads (ex: NotFair, que cobra pra passar do gratis: https://notfair.co/pricing). Alteracao em campanha real so com aprovacao explicita (gate humano)
**Quando usar:** Skills de gestao de midia paga Meta, relatorios de performance, criacao de campanhas, ajuste de orcamento

### Google Ads API
**O que faz:** Le e edita campanhas Google Ads (Search, Performance Max, Shopping), busca keywords, le quality score, gera relatorios via GAQL
**Precisa de conta:** Sim, conta Google Ads. A API direta pede tambem um projeto no Google Cloud com a Google Ads API ligada e o acesso liberado na pagina "Google Ads API Overview" do Cloud Console: o developer token foi aposentado em 2026-09-09 (conferido em 2026-12-31 em https://developers.google.com/google-ads/api/docs/get-started/dev-token)
**Recomendacao:** Plugin de ads do marketplace oficial (`/plugins`) ou conector MCP de Google Ads. O NotFair roda GAQL, keyword planner e auditoria, e e de outra empresa: tem um gratis com limite e cobra pra passar dele (preco na hora em https://notfair.co/pricing). O do proprio Google (https://developers.google.com/google-ads/api/docs/developer-toolkit/mcp-server) roda no computador e pede Python 3.11, `pipx` e o `gcloud`. Alteracao em campanha real so com aprovacao explicita (gate humano)
**Quando usar:** Skills de gestao Google Ads, pesquisa de keywords, relatorios de quality score, monitoramento de campanhas

---

## Conectar com plataformas (MCPs)

MCPs sao conectores que dao acesso direto a plataformas dentro do Claude Code.
O Claude passa a usar esses conectores automaticamente quando fizer sentido.

Os MCPs do kit se ligam pelo script do `/conectar`, que grava no `.mcp.json` do projeto e aprova no settings do usuario, sem chave nenhuma:
Pra ver quais estao ligados neste projeto: `node .claude/skills/conectar/scripts/ligar-mcp.mjs listar`
Pra desligar um: `node .claude/skills/conectar/scripts/ligar-mcp.mjs desligar nome-do-mcp`
Depois de ligar, o servidor sobe numa sessao nova: espera terminar o que roda nas outras conversas e fecha de vez o programa onde voce conversa comigo (VS Code: fecha todas as janelas; app do Claude: icone perto do relogio, botao direito, Sair; no Mac, Cmd+Q nos dois) e abre de novo nesta pasta, numa conversa nova. Gerenciador de Tarefas so se nao fechar. Na fala, o parentese leva so o programa em uso, lido pelo shell (`echo "$CLAUDE_CODE_ENTRYPOINT"` no Bash, `$env:CLAUDE_CODE_ENTRYPOINT` no PowerShell): `claude-vscode`, so o VS Code; comecando com `claude-desktop`, so o app; vazio ou outro valor, os dois.

> **Rota oficial primeiro:** Gmail, Google Drive e Google Calendar tem conectores OFICIAIS
> hospedados pela Anthropic. Voce liga uma vez no site claude.ai (Configuracoes > Conectores,
> login Google) e o Claude Code carrega sozinho, sem instalar nada. Prefira essa rota; os MCPs
> de terceiros abaixo sao alternativa pra quando o conector oficial nao cobrir o caso.
> Sem nenhum dos dois, a escada do `/conectar` diz o proximo caminho (arquivo, navegador logado).

### Playwright (navegador)
**O que faz:** O Claude passa a enxergar e operar um navegador de verdade: abrir sites, ler paginas, preencher formularios, tirar prints
**Precisa de conta:** Nao, roda local e gratis
**Como instalar:**
```bash
node .claude/skills/conectar/scripts/ligar-mcp.mjs ligar playwright
```
Ele abre o Google Chrome que ja esta no computador. So se faltar (`Chromium distribution 'chrome' is not found`): `npx playwright install chrome`
**Chrome dedicado logado (Degrau 5 do /conectar):** o servidor `navegador` usa o Chrome do projeto, aberto por `node .claude/skills/conectar/scripts/abrir-chrome.mjs`, na porta que `node .claude/skills/conectar/scripts/porta.mjs` imprime (o script le a mesma porta sozinho):
```bash
node .claude/skills/conectar/scripts/ligar-mcp.mjs ligar navegador
```
**Quando usar:** Conferencia de precos, site sem API: pela escada do `/conectar`. No Mercado Livre o `navegador` (logado na sua conta) nao abre pagina nenhuma, a trava `barrar-mcp` barra: pesquisa de concorrente vai pelas skills, no Chrome de leitura, sem login, e o painel da conta voce abre na mao. Confirmar com /mcp (deve listar "playwright", e "navegador" se ligou o segundo)

### Notion
**O que faz:** Acessa projetos, bases de dados, briefings e tarefas do Notion
**Precisa de conta:** Sim, API key em notion.so/my-integrations
**Como instalar:** ainda sem script do kit: o servidor `@notionhq/notion-mcp-server` pede a chave, e o `ligar-mcp.mjs` por enquanto so liga servidor sem chave. Enquanto isso, a escada do `/conectar` diz o proximo caminho
**Quando usar:** Skills que precisam ler/escrever tarefas, bases de clientes, documentos

### Gmail
**O que faz:** Le, busca e rascunha emails sem sair do Claude Code
**Precisa de conta:** Sim, conta Google
**Como instalar:** Conector oficial: claude.ai > Configuracoes > Conectores > Gmail (login Google). O Claude Code carrega sozinho. O MCP de terceiro (`@gongrzhe/server-gmail-autoauth-mcp`) pede chave do Google e ainda nao tem script do kit
**Quando usar:** Skills de email, follow-up, comunicacao com clientes

### Google Calendar
**O que faz:** Ve agenda, cria eventos e encontra horarios disponiveis
**Precisa de conta:** Sim, conta Google
**Como instalar:** Conector oficial: claude.ai > Configuracoes > Conectores > Google Calendar. O MCP de terceiro (`@gongrzhe/server-calendar-autoauth-mcp`) pede chave do Google e ainda nao tem script do kit
**Quando usar:** Skills de agendamento, planejamento, organizacao de reunioes

### Canva
**O que faz:** Acessa designs, cria novos assets visuais direto pelo Claude
**Precisa de conta:** Sim, Canva Pro
**Como instalar:** A rota de conexao do Canva muda com frequencia; VERIFICAR AO VIVO antes de instalar (buscar "Canva MCP Claude" e seguir a doc oficial do Canva)
**Quando usar:** Skills de design, criacao visual, materiais de marca

### Google Drive
**O que faz:** Le e busca arquivos do Google Drive direto do Claude (docs, planilhas, PDFs, imagens)
**Precisa de conta:** Sim, conta Google
**Como instalar:** Conector oficial: claude.ai > Configuracoes > Conectores > Google Drive. Carrega sozinho no Claude Code
**Quando usar:** Skills que precisam ler material que mora no Drive (briefings de cliente, base de conhecimento, decks antigos)
**Dica:** Mais simples que Google Sheets API pra leituras pontuais. Pra escrever em planilha, usar gspread

### context7
**O que faz:** Busca documentacao atualizada de bibliotecas, frameworks, SDKs e APIs (React, Next.js, Prisma, Tailwind, etc)
**Precisa de conta:** Nao
**Como instalar:**
```bash
node .claude/skills/conectar/scripts/ligar-mcp.mjs ligar context7
```
**Quando usar:** Sempre que a skill envolver codigo com biblioteca ou framework. Evita que o Claude use info desatualizada do treinamento

### GitHub
**O que faz:** Acessa repos, PRs, issues, codigo e historico de commits direto do Claude
**Precisa de conta:** Sim, GitHub Personal Access Token
**Quando usar:** Skills que leem ou comentam em PRs, buscam codigo em repos, automatizam fluxo de Git. Complementa o `gh CLI`

### Trello
**O que faz:** Le e atualiza boards, listas e cards do Trello via API
**Precisa de conta:** Sim, Trello API key + token
**Configurar:** Salvar `TRELLO_KEY` e `TRELLO_TOKEN` no `.env`
**Quando usar:** Skills que leem briefing de card, atualizam status, criam card a partir de uma demanda. Comum em fluxo de agencia onde o board do Trello e o backlog

### N8N
**O que faz:** Dispara automacoes e workflows do N8N
**Precisa de conta:** Sim, instancia N8N + API key
**Como instalar:** ainda sem script do kit: o servidor `n8n-mcp` pede a chave da instancia, e o `ligar-mcp.mjs` por enquanto so liga servidor sem chave
**Quando usar:** Skills que precisam disparar automacoes externas

### Supabase
**O que faz:** Banco de dados e backend completo
**Precisa de conta:** Sim, projeto Supabase
**Quando usar:** Skills que precisam guardar dados, autenticacao, backend

### Telegram
**O que faz:** Envia e recebe mensagens via bot do Telegram
**Precisa de conta:** Sim, bot token do BotFather
**Quando usar:** Skills de notificacao, comunicacao automatica

---

## Como adicionar ferramentas novas

Se voce usa uma API ou ferramenta que nao esta nessa lista, adicione aqui seguindo o formato:

```markdown
### Nome da Ferramenta
**O que faz:** [descricao em uma frase]
**Precisa de conta:** [Sim/Nao]
**Configurar:** [o que salvar no .env, se aplicavel]
**Como usar numa skill:** [comando ou instrucao]
**Quando usar:** [em que tipo de skill faz sentido]
```
