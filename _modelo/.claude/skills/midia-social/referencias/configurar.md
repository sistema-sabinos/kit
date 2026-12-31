# Configurar o pacote de midia social

> Cada comando abre so a secao que ele precisa, na primeira vez. Ninguem configura tudo de uma vez.
> Chave de API nunca vai no chat: vai no arquivo `.env`, na raiz do projeto, uma por linha. Senha de site tambem vai no `.env`: a IA le de la pra fazer o login e nunca mostra no chat.
> Todo numero aqui foi conferido na data escrita no topo da secao. Plano e limite de plataforma
> mudam: se a data tiver mais de 90 dias, pedir ao Claude pra conferir de novo antes de confiar.

## Buffer

conferido em 2026-10-04, e a chave em 2026-12-31. Fontes: https://support.buffer.com/article/859-does-buffer-have-an-api,
https://marcandrews.com/buffer-free-plan-limits-2026-exactly-what-you-get/,
https://support.buffer.com/articles/how-to-create-your-buffer-api-key-ShIgYVwM6j e
https://developers.buffer.com/guides/authentication.html

O Buffer e o programa que agenda o post e publica na hora marcada, mesmo com o computador desligado.
O plano gratis serve pra comecar: 3 redes ligadas, 10 posts esperando na fila de cada rede, e a
API (o caminho que o SabinOS usa pra falar com ele) liberada, com 3.000 pedidos a cada 30 dias.

1. Criar a conta em https://buffer.com (plano gratis).
2. Ligar as redes, uma por vez: Instagram (precisa ser conta profissional, ver a secao Instagram),
   TikTok e YouTube.
3. Criar a chave da API: no Buffer, menu da conta, opcao de API, "+ New Key" (o Claude guia clique a
   clique se o menu tiver mudado de nome). Em "Permissions", deixar tudo marcado, como ja vem, e conferir
   as duas de arquivo: `assets:read` (ler) e `assets:write` (enviar). O Buffer para de aceitar midia por
   link em 2027-04-14, e dali em diante so entra arquivo enviado com elas. Na validade, escolher "1 year"
   (um ano), a maior: vencida, a chave para, e nada mais se agenda ate criar outra.
   Permissao nova so vale em chave nova: a criada antes de 2026-12-03 nao tem essas duas, entao criar outra
   e trocar no `.env`. Se o plano nao deixar ter mais uma, refazer a antiga: ela para na hora, e a nova
   entra no lugar dela no `.env`.
4. O Claude roda `node .claude/skills/conectar/scripts/chave.mjs abrir BUFFER_API_KEY`: o arquivo `.env`
   abre com a linha pronta. Colar a chave ali, salvar e fechar.
5. Avisar no chat. O Claude roda `node .claude/skills/midia-social/scripts/canais.mjs`
   e mostra as redes que achou.
6. Se estiver certo, o Claude roda de novo com `--gravar`. Pronto: os ids das redes ficam no
   `_contexto/midia-social.md`.

## Deposito do video

conferido em 2026-10-04, e a parte do Buffer em 2026-12-31. Fontes: https://developers.buffer.com/guides/hosting-media.html,
https://buffer.com/resources/api-media-uploads/,
https://cloudinary.com/documentation/developer_onboarding_faq_free_plan,
https://community.cloudflare.com/t/why-using-r2-free-tier-involves-giving-card-info/945179 e
https://developers.cloudflare.com/r2/buckets/public-buckets/

O sistema manda pro Buffer um link do video, e o Buffer busca o arquivo nesse link na hora de postar.
Por isso o video mora antes num "deposito" na internet: o Cloudinary ou o R2 da Cloudflare. O Buffer
passou a aceitar o arquivo direto, ate 100 MB por envio, mas nao diz se isso vale no plano gratis, entao o
sistema segue pelo deposito, que funciona nos dois ate 2027-04-14, quando o Buffer para de aceitar link.

### Cloudinary (comece por este)

Gratis e sem cartao de credito. No plano gratis cada video pode ter ate 100 MB (um video de 1 minuto
fica bem abaixo disso).

1. Criar a conta em https://cloudinary.com (plano gratis).
2. No painel, achar o "Cloud name", a "API Key" e o "API Secret".
3. O Claude roda `node .claude/skills/conectar/scripts/chave.mjs abrir CLOUDINARY_CLOUD_NAME
   CLOUDINARY_API_KEY CLOUDINARY_API_SECRET` (uma linha so): o `.env` abre com as tres linhas prontas.
   Colar cada valor na sua, salvar e fechar.
4. No `_contexto/midia-social.md`, a linha `deposito: cloudinary` (ja vem assim).

### R2 da Cloudflare (se o Cloudinary nao servir)

Use se o Cloudinary recusar o envio ou se o video passar de 100 MB.

O R2 da Cloudflare e gratis ate 10 GB guardados, mas pede cartao de credito pra ativar: a
Cloudflare faz uma checagem de valor pequeno no cartao, que nao vira cobranca. E o deposito que o criador do SabinOS
usa na operacao dele.

1. Criar a conta em https://dash.cloudflare.com e ativar o R2 (pede o cartao).
2. Criar um bucket (um "balde" onde os videos ficam), com um nome so seu.
3. No bucket, em Settings, ligar o acesso publico. A Cloudflare gera um endereco do tipo
   `https://pub-<letras-e-numeros>.r2.dev`. Esse endereco tem limite de uso e a Cloudflare o indica
   pra teste; pra o volume de uma loja (alguns posts por semana) ele serve. Se um dia o post falhar
   por limite, o Claude ajuda a ligar um dominio proprio.
4. Criar a chave da API do R2 (permissao de leitura e escrita no bucket).
5. O Claude roda `node .claude/skills/conectar/scripts/chave.mjs abrir R2_ACCESS_KEY_ID
   R2_SECRET_ACCESS_KEY CLOUDFLARE_ACCOUNT_ID R2_BUCKET R2_URL_PUBLICA` (uma linha so): o `.env` abre com
   as cinco linhas prontas. `R2_BUCKET` e o nome do bucket, e `R2_URL_PUBLICA` e o endereco do passo 3.
   Colar cada valor na sua, salvar e fechar.
6. No `_contexto/midia-social.md`, trocar a linha pra `deposito: r2`.

## Instagram

conferido em 2026-10-04. Fontes: https://developers.facebook.com/docs/instagram-platform/overview/ e
https://developers.facebook.com/docs/instagram-platform/reference/access_token/

Serve pro /auditar-instagram ler os numeros da conta (alcance, salvamentos, quem segue). Postar e
pelo Buffer, que tem a propria ligacao.

1. Virar conta profissional, se ainda nao for: no app do Instagram, Configuracoes, Tipo de conta,
   mudar pra conta comercial ou de criador de conteudo. E gratis.
2. Criar um app em https://developers.facebook.com, com o produto "Instagram" e a opcao de login
   pelo Instagram (Instagram Login). Pra ler so a sua propria conta, o acesso padrao basta: nao
   precisa de analise da Meta.
3. No painel do app, gerar o token da sua conta. Ele vale 60 dias.
4. O Claude roda `node .claude/skills/conectar/scripts/chave.mjs abrir IG_ACCESS_TOKEN IG_TOKEN_VENCE_EM`:
   o `.env` abre com as duas linhas prontas. Na primeira vai o token; na segunda, a data de hoje mais 60
   dias, no formato AAAA-MM-DD. Salvar e fechar.
5. A cada 60 dias, antes de vencer, rodar `/auditar-instagram --renovar`. O proprio comando avisa
   quando faltarem 7 dias. Se vencer, voltar ao passo 3.

## YouTube

conferido em 2026-10-04, e a cota em 2026-12-31. Fontes: https://developers.google.com/youtube/v3/determine_quota_cost,
https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits e
https://dev.to/ko-hi/googles-oauth-testing-mode-expires-refresh-tokens-in-7-days-publish-the-consent-screen-before-24hm

Serve pro /gerenciar-youtube ler o canal e trocar titulo e descricao. Postar o Short e pelo Buffer.
E gratis: o Google da 10.000 "unidades" por dia, e uma consulta comum gasta 1. A busca tem conta
separada, de 100 por dia.

1. Entrar em https://console.cloud.google.com com a conta do canal e criar um projeto.
2. Em "APIs e servicos", ligar a "YouTube Data API v3" e a "YouTube Analytics API".
3. Configurar a tela de consentimento (tipo externo) e, no fim, clicar em "Publicar app" pra ela ficar
   "Em producao". Nao precisa de analise do Google pra usar so na sua conta: na hora do login aparece um
   aviso de app nao verificado, e e so seguir. Se ficar "Em teste", o Google derruba o login a cada 7 dias.
4. Criar uma credencial do tipo "ID do cliente OAuth", aplicativo de computador (desktop), depois de
   publicar o app (credencial criada ainda em teste continua caindo a cada 7 dias).
5. Baixar o arquivo JSON (fica na pasta Downloads; nao precisa trazer pro projeto).
6. Avisar no chat que baixou. O Claude acha o arquivo e roda uma vez
   `node .claude/skills/gerenciar-youtube/scripts/yt.mjs auth --cliente <caminho do arquivo baixado>`:
   ele grava a credencial no `.env` e mostra um endereco de login, que o Claude te passa pra abrir no
   navegador. Voce so escolhe a conta do canal e clica em Permitir, e o login tambem fica no `.env`. Depois disso, o arquivo baixado pode ser apagado.

## Gemini (opcional)

E a unica parte paga do pacote, e e opcional: a /pauta e a /decupar-referencia funcionam sem ele,
lendo a transcricao do video. Com ele, a IA ve a imagem do video tambem, e a analise fica melhor.
Antes de cada uso o comando diz quanto vai custar e espera o seu "pode ir".

A chave se configura pela secao "Gemini" do `/conectar`.
