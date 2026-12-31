---
name: publicar-site
description: >
  Publica uma página HTML no ar via Cloudflare Pages, só ela e os arquivos que ela usa, e retorna um link
  próprio pra compartilhar. Use quando o usuário disser "coloca esse HTML no ar", "quero um link pra essa
  página", "deploy", "publica esse HTML", "corrige a página que já mandei", "tira essa página do ar" ou
  "publicar-site". Depois de criar proposta ou landing page, só oferecer. Quando a pessoa pede pra publicar, avisar em duas linhas o que vai pro ar
  e seguir, sem esperar resposta.
---

# /publicar-site, Deploy no Cloudflare Pages

## O que faz

Põe uma página HTML no ar e retorna um link com HTTPS, que abre em qualquer aparelho, pronto pra mandar pro cliente.

Sobe só a página e o que ela usa: foto, estilo, letra e script. O resto da pasta fica no computador, com a chave do `.env`, o `_contexto/`, a planilha e a proposta do outro cliente.

São três jeitos de publicar:

- **Link próprio, o padrão.** É o da proposta e do orçamento. Cada envio ganha um endereço sorteado, só dele: ninguém adivinha o link, o nome do cliente não aparece nele, o Google não mostra, e o link que você mandou ontem pra outro cliente continua abrindo.
- **Correção no mesmo link, com `--mesmo-link <link>`.** A proposta foi com o preço errado? A versão certa entra no link que o cliente já tem. Publicada sem isso, ela sai em outro link, e ele continua vendo a errada.
- **Endereço principal, com `--fixo`.** É o da página feita pra ser achada, como a de venda ou a do seu domínio. O envio troca tudo que está nesse endereço: a página, as fotos e qualquer outra página que more ali.

Este envio está ainda sem prova numa conta de verdade: os testes usam uma Cloudflare de mentira. No primeiro, diga isso à pessoa e abra o link antes de ela mandar pra alguém.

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
2. **API Token do Cloudflare:** no painel, em "Account API tokens", criar um token com uma permissão só, a "Cloudflare Pages" da conta, em modo de editar. Ele aparece uma vez, então copie na hora
3. **ID da conta:** no painel, em "Workers & Pages", no quadro "Account Details"
4. **Nome do projeto:** você inventa, com letra minúscula, número e hífen. Ele aparece em todo link, então use o nome do seu negócio, nunca o de um cliente. Se o projeto ainda não existe, o primeiro envio cria

Os três valores vão no arquivo `.env`, na raiz do projeto, nunca no chat. A IA abre ele no seu editor com as linhas prontas, por `node .claude/skills/conectar/scripts/chave.mjs abrir CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID CLOUDFLARE_PROJECT_NAME`, e você cola, salva e fecha:
```
CLOUDFLARE_API_TOKEN=seu_token_aqui
CLOUDFLARE_ACCOUNT_ID=seu_account_id_aqui
CLOUDFLARE_PROJECT_NAME=nome-do-seu-projeto
```

Se o `.env` ainda não existe, o mesmo comando cria.

---

## Workflow

Os comandos rodam da raiz do projeto, onde está o `.env`.

1. Rodar `node .claude/skills/conectar/scripts/chave.mjs tem CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID CLOUDFLARE_PROJECT_NAME` (o valor nunca aparece no chat); com algum `falta`, guiar configuração
2. Ensaiar, que lista o que sobe e o projeto, sem enviar nada:
   ```bash
   node --env-file=.env .claude/skills/publicar-site/scripts/publicar.mjs <pagina.html> --ensaio
   ```
   Se recusar, fazer o que a mensagem pede e ensaiar de novo: pendência (`[PREENCHER]`, `[a confirmar]`, `{{CAMPO}}`, `R$ XX`) vira pergunta à pessoa, e foto de outra pasta se copia pra perto da página. O ensaio conta também:
   - As páginas desta pasta que já foram pro ar. Se é a correção de uma delas, mesmo com outro nome de arquivo, publicar com `--mesmo-link <link>`. Na dúvida, perguntar: "É a correção da que você já mandou, ou é outra?"
   - Arquivo que a página cita e que não está subindo. Se ela usa mesmo, pôr no `<head>` dela a linha `<link rel="preload" href="fotos/a.png">`, uma pra cada arquivo: a tela fica igual, e o arquivo passa a subir. Nome que um script monta em pedaços o ensaio não vê, e se confere no passo 5
3. Avisar em duas linhas o que vai pro ar (arquivo e nome do projeto) e o risco (o link fica público pra quem tiver ele), e seguir sem esperar resposta: publicar roda sem pedir (regra 4 do `AGENTS.md`). Com `--fixo`, a segunda linha diz também que o envio troca tudo que está no endereço principal: a página, as fotos e qualquer outra página que more ali. Com `--mesmo-link`, ela diz que quem já tem o link passa a ver esta página
4. Publicar, com `timeout` de 600000, porque a primeira vez baixa o programa da Cloudflare. A página feita pra ser achada leva `--fixo` no fim, e a correção de uma já mandada leva `--mesmo-link <link>`:
   ```bash
   node --env-file=.env .claude/skills/publicar-site/scripts/publicar.mjs <pagina.html>
   ```
5. Abrir o link, conferir que a página e as fotos aparecem, e só então entregar. Se ele não abrir na hora, esperar uns minutos e tentar de novo. O script anota o dia, a página e o link em `links-publicados.md`, ao lado da página: é por ali que se acha depois o link de cada cliente, então não apagar

**Output:**
> "Publicado. Link: https://[sorteio].[projeto].pages.dev"

---

## Regras

- Publicar só pelo script. O `wrangler pages deploy` rodado direto numa pasta sobe tudo que está nela, então ele nunca serve pra contornar uma recusa
- O link próprio fica no ar por 30 dias, e depois disso enquanto estiver entre os 100 envios mais novos do projeto (conferido em 2026-12-30: developers.cloudflare.com/pages/platform/limits/)
- Voltar a página que o `--fixo` trocou: no painel da Cloudflare, "Workers & Pages", o projeto, "Deployments", os três pontinhos da versão antiga e "Rollback to this deployment"
- Tirar do ar a página de um cliente: fazer uma página curta de proposta encerrada e publicar com `--mesmo-link` no link dele. Quem abrir vê essa. Só dizer que saiu depois de abrir o link e ver a página nova
- A versão que saiu segue guardada na conta da Cloudflare, num endereço que só aparece lá. Pra apagar também, ainda sem prova numa conta de verdade: da raiz do projeto, `npx --yes wrangler@4 pages deployment list --project-name <projeto>` mostra o id de cada envio ao lado do sorteio que está no link, e `npx --yes wrangler@4 pages deployment delete <id> --project-name <projeto> --force` apaga o mais velho dos dois. Ali o programa da Cloudflare lê a chave do `.env` sozinho. A Cloudflare diz que o envio mais novo de cada link não se apaga (conferido em 2026-12-31: developers.cloudflare.com/pages/configuration/preview-deployments/), por isso a troca vem antes
- Apagar o projeto no painel derruba todos os links dele, de todos os clientes: só com o sim da pessoa

## Dica

Pra ter um domínio próprio (ex: propostas.seusite.com.br), conecte seu domínio no painel do Cloudflare Pages, em "Custom domains". Ele mostra a página publicada com `--fixo`.

Comprar domínio ou assinar plano pago gasta dinheiro: isso continua só com o "pode ir" da pessoa naquele momento.
