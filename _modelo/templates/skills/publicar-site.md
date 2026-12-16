---
name: publicar-site
description: >
  Publica um arquivo HTML no ar via Cloudflare Pages e retorna um link compartilhável.
  Use quando o usuário disser "coloca esse HTML no ar", "quero um link pra essa página",
  "deploy", "publica esse HTML" ou "publicar-site". Depois de criar proposta ou landing
  page, só oferecer. Quando a pessoa pede pra publicar, avisar em duas linhas o que vai pro ar
  e seguir, sem esperar resposta.
---

# /publicar-site, Deploy no Cloudflare Pages

## O que faz

Envia um arquivo HTML pro Cloudflare Pages e retorna uma URL pública com HTTPS.
O link funciona em qualquer dispositivo e pode ser compartilhado direto com o cliente.

## Como usar

Chame `/publicar-site` seguido do caminho do arquivo:
```
/publicar-site propostas/proposta-cliente-x.html
```

Ou chame sem argumento, o Claude vai perguntar qual arquivo publicar.

---

## Pré-requisitos

Para usar essa skill você precisa:

1. **Conta no Cloudflare** (gratuita): cloudflare.com
2. **API Token do Cloudflare** com permissão de Cloudflare Pages
3. **Nome do projeto** no Cloudflare Pages (vai no `.env` como `CLOUDFLARE_PROJECT_NAME`)

Configure as variáveis de ambiente no arquivo `.env` na raiz do projeto:
```
CLOUDFLARE_API_TOKEN=seu_token_aqui
CLOUDFLARE_ACCOUNT_ID=seu_account_id_aqui
CLOUDFLARE_PROJECT_NAME=nome-do-seu-projeto
```

Se o `.env` não existir, a skill vai guiar você na configuração passo a passo.

---

## Workflow

1. Verificar se o arquivo existe e é um HTML válido
2. Rodar `node .claude/skills/conectar/scripts/chave.mjs tem CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID CLOUDFLARE_PROJECT_NAME` (o valor nunca aparece no chat); com algum `falta`, guiar configuração
3. Avisar em duas linhas o que vai pro ar (arquivo e nome do projeto) e o risco (o link fica público pra quem tiver ele), e seguir sem esperar resposta: publicar roda sem pedir (regra 4 do `AGENTS.md`)
4. Fazer upload via Cloudflare Pages API
5. Retornar a URL pública

**Output:**
> "Publicado. Link: https://[projeto].pages.dev/[arquivo]"

---

## Dica

Pra ter um domínio próprio (ex: propostas.seusite.com.br), conecte seu domínio no painel do Cloudflare Pages depois de publicar. A skill continua funcionando igual.

Comprar domínio ou assinar plano pago gasta dinheiro: isso continua só com o "pode ir" da pessoa naquele momento.
