---
name: publicar-instagram
description: >
  Publica carrosséis e posts no Instagram e TikTok direto do Claude Code, pelo Post for Me
  ou pela Graph API, com setup guiado na primeira vez. Use quando o usuário disser
  "publicar no Instagram", "publicar no TikTok", "postar o carrossel no Instagram", ou
  pedir pra enviar imagens pro Instagram/TikTok.
---

# /publicar-instagram, Publicar no Instagram e TikTok

> Alternativa ao pacote de mídia social (`/publicar-social`, pelo Buffer), só pra quem não quer o
> Buffer. Nunca promover num projeto que já tem o pacote: ficariam duas rotas pro mesmo trabalho.

Os dois caminhos estão ainda sem prova numa conta de verdade: os testes usam uma Meta e um Post for Me de mentira, montados pela documentação oficial de 2026-12-31. Na primeira publicação, dizer isso à pessoa e abrir o link antes de dar por pronto.

## Setup (primeira vez)

Na primeira vez, guiar o usuário pra escolher e configurar o método de publicação.

### Perguntar o método

> "Pra publicar direto do Claude Code, você tem duas opções:
>
> **1. Post for Me** (recomendado)
> - Publica no Instagram, TikTok e LinkedIn com uma API só
> - Carrossel de até 10 imagens no Instagram, 32 no TikTok e 20 no LinkedIn
> - Setup em 5 minutos, token não expira
> - Pago: hoje custa <valor conferido agora na página de preço deles>
> - Site: postforme.dev
>
> **2. Graph API do Instagram** (avançado)
> - Publica direto pela API oficial do Meta/Facebook
> - Só Instagram (TikTok e LinkedIn não)
> - Carrossel de 2 a 20 imagens
> - Token expira a cada 60 dias (precisa renovar)
> - Setup mais técnico (~15 min)
> - Gratuito
>
> Nas duas, a sua conta do Instagram precisa ser profissional.
>
> O caminho padrão do SabinOS pra publicar é o `/publicar-social`, pelo Buffer, que vem no pacote de mídia social. Estas duas opções são pra quem não quer o Buffer.
>
> Qual você prefere?"

Antes de mandar a pergunta, abrir a página de preço do Post for Me (postforme.dev/pricing) e trocar o `<valor conferido agora na página de preço deles>` pelo preço e pelo plano de hoje. O kit não guarda esse número, porque preço de empresa muda; se a página não abrir, dizer que é pago e que o valor se confere lá, na hora de assinar.

---

### Setup Post for Me

Se escolheu Post for Me:

1. **Criar conta:**
   > "Acessa postforme.dev, cria uma conta e assina o plano, porque a chave só sai com a assinatura ativa.
   > No painel, cria um projeto Quick Start, liga o Instagram nele (e o TikTok, se quiser) e conecta a sua
   > conta. Na página API Keys, cria a chave e copia na hora: ela aparece inteira uma vez só. Me avisa que
   > copiou, que eu abro o arquivo das chaves com a linha pronta: você cola, salva e fecha (não cola a
   > chave aqui no chat)."

   Com o aviso, rodar `node .claude/skills/conectar/scripts/chave.mjs abrir POSTFORME_API_KEY`.

2. **Conferir a key:** só pelo teste do passo 3. Ninguém lê o `.env` pelo terminal nem pede a chave
   no chat.

3. **Testar conexão:**
   ```bash
   node --env-file=.env .claude/skills/publicar-instagram/scripts/publish-postforme.js --platform instagram --testar
   ```
   A chave vai do `.env` direto pro script, sem ninguém ler o `.env` pelo terminal.
   Se responder "Chave ok" com a conta conectada, tá pronto. Se não, guiar o usuário pra conectar a conta no dashboard.

4. **Conferir o script de publicação:**
   O `scripts/publish-postforme.js` vem dentro desta skill e roda de lá (`.claude/skills/publicar-instagram/scripts/publish-postforme.js` depois de promovida). Não copiar pra fora: ele usa o `post.js`, que mora ao lado, e assim a skill viaja inteira quando a pasta for compartilhada.

5. Confirmar:
   > "Pronto! Script de publicação no lugar. A sua conta está conectada. Pra publicar, é só chamar /publicar-instagram com as imagens."

---

### Setup Graph API

Se escolheu Graph API:

1. **Guiar configuração do Meta Developer:**
   > "Vou te guiar passo a passo. A sua conta do Instagram precisa ser profissional e estar ligada a uma
   > Página do Facebook. Com isso certo:
   > 1. Acessa developers.facebook.com e cria um app: caso de uso 'Outro' (Other), tipo 'Empresa' (Business)
   > 2. No app, adiciona o produto 'Instagram' e escolhe a configuração com login do Facebook
   > 3. Vai no Graph API Explorer (developers.facebook.com/tools/explorer/)
   > 4. Seleciona o seu app e gera um token com estes escopos:
   >    - instagram_content_publish
   >    - instagram_basic
   >    - pages_show_list
   >    - pages_read_engagement
   > 5. Me avisa que o token saiu, que eu abro o arquivo das chaves com as três linhas prontas:
   >    `INSTAGRAM_TOKEN_CURTO` é o token, e `META_APP_ID` e `META_APP_SECRET` ficam em Configurações do
   >    app > Básico. Você cola os três, salva e fecha (não cola nada disso aqui no chat)."

   Com o aviso, rodar
   `node .claude/skills/conectar/scripts/chave.mjs abrir INSTAGRAM_TOKEN_CURTO META_APP_ID META_APP_SECRET`.

2. **Trocar pelo token de 60 dias e achar a conta:**
   ```bash
   node --env-file=.env .claude/skills/publicar-instagram/scripts/publish-graph-api.js --configurar
   ```
   Troca o token curto pelo longo, acha a Página e a conta do Instagram ligada a ela, grava
   `INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_USER_ID` e `INSTAGRAM_USERNAME` (o nome da conta, que o
   ensaio mostra) no `.env`, apaga o `INSTAGRAM_TOKEN_CURTO` e só
   imprime "ok, conta @x ligada". Se o login tiver mais de uma conta ligada, ele lista as contas e não
   grava nada: rodar `node .claude/skills/conectar/scripts/chave.mjs abrir INSTAGRAM_CONTA`, a pessoa
   escreve ali a conta que publica, salva, fecha e avisa no chat, e a IA roda de novo. Se ele disser que nenhuma Página tem conta ligada, conferir os escopos do
   token, a começar pelo `pages_show_list`.
   Nenhum segredo vai pra tela nem pra linha de comando. A versão da
   Graph API é a v25.0; outra versão vai no `.env` como `META_GRAPH_VERSAO=v26.0`.

3. **Configurar imgbb (host de imagens):**
   > "A Graph API precisa de URL pública pra cada imagem. O imgbb faz isso de graça, e a cópia some de lá sozinha em um dia:
   > 1. Acessa api.imgbb.com
   > 2. Cria conta e copia a API Key
   > 3. Me avisa que copiou, que eu abro o arquivo das chaves com a linha pronta: você cola, salva e
   >    fecha (não cola a chave aqui no chat)"

   Com o aviso, rodar `node .claude/skills/conectar/scripts/chave.mjs abrir IMGBB_API_KEY`.

4. **Conferir o script:**
   O `scripts/publish-graph-api.js` vem dentro desta skill e roda de lá (`.claude/skills/publicar-instagram/scripts/publish-graph-api.js` depois de promovida). Não copiar pra fora: ele também usa o `post.js`.

5. **Avisar sobre renovação:**
   > "Importante: o seu token do Instagram expira em 60 dias. Quando parar de funcionar, roda /publicar-instagram de novo que eu te guio pra renovar (token curto novo no `.env` e o `--configurar` de novo)."

---

## Workflow de publicação (após setup)

### 1. Detectar o que publicar

Se o usuário chamou `/publicar-instagram` sem argumentos, olhar `producao/*/final/` (fora `_molde` e `_pauta`) com `slide-NN.png` e sem `publicacao.md`; oferecer o mais recente. A legenda é a seção `## Legenda` do `post.md` da mesma pasta. Sem nenhuma, perguntar: "O que você quer publicar? Me passa o caminho das imagens."

Se chamou com caminho (ex: `/publicar-instagram producao/2026-10-08-moedor/`):
- Usar as imagens de `final/` e a seção `## Legenda` do `post.md` daquela pasta

Pasta que já tem `publicacao.md` já foi enviada: perguntar antes de publicar de novo. Se lá está anotado um comando com `--resultado`, rodar ele. Se está "não sei se saiu", pedir pra pessoa olhar o perfil. Saiu: trocar a linha pelo dia, a rede e o link. A rede recusou, ou o post não saiu: tirar só a linha dela, porque o que saiu nas outras segue valendo. Não sobrou linha nenhuma: apagar o `publicacao.md`, porque a pasta segue por publicar. Sem argumentos, ver também se algum `publicacao.md` ficou sem resposta, e resolver antes de oferecer a próxima pasta.

Sem `post.md`, gravar um em `producao/<slug>/` (imagem solta: ao lado dela), com o texto na seção `## Legenda`. É desse arquivo que o script lê a legenda.

### 2. Detectar o método configurado

Rodar `node .claude/skills/conectar/scripts/chave.mjs tem POSTFORME_API_KEY INSTAGRAM_ACCESS_TOKEN`
(o valor nunca aparece no chat) e ler linha a linha:
- Se tem `POSTFORME_API_KEY` -> usar Post for Me
- Se tem `INSTAGRAM_ACCESS_TOKEN` -> usar Graph API
- Se tem os dois -> perguntar qual usar (no Instagram, mais de 10 imagens só a Graph API leva)
- Se não tem nenhum -> rodar setup

### 3. Ensaiar

Toda publicação começa pelo ensaio, o `--dry-run`. Os comandos rodam da raiz do projeto (onde está o `.env`), chamando o script dentro da skill.

```bash
# Post for Me, Instagram
node --env-file=.env .claude/skills/publicar-instagram/scripts/publish-postforme.js \
  --platform "instagram" \
  --images "producao/<slug>/final/slide-01.png,producao/<slug>/final/slide-02.png,..." \
  --legenda-de "producao/<slug>/post.md" \
  --dry-run

# Post for Me, TikTok (SEMPRE como draft, pra pessoa escolher a música no app)
node --env-file=.env .claude/skills/publicar-instagram/scripts/publish-postforme.js \
  --platform "tiktok" \
  --images "producao/<slug>/final/slide-01.png,producao/<slug>/final/slide-02.png,..." \
  --legenda-de "producao/<slug>/post.md" \
  --draft \
  --dry-run

# Graph API, Instagram
node --env-file=.env .claude/skills/publicar-instagram/scripts/publish-graph-api.js \
  --images "producao/<slug>/final/slide-01.png,producao/<slug>/final/slide-02.png,..." \
  --legenda-de "producao/<slug>/post.md" \
  --converter-png \
  --dry-run
```

O ensaio só confere, sem enviar imagem e sem criar post: se cada arquivo existe e é imagem por dentro, se ficou slide sem imagem na pasta (tem o HTML e falta em `final/`: se arruma pela `/carrossel`), a quantidade, o formato, o tamanho da legenda e se ficou nela lugar por preencher (`[PREENCHER]`, `[a confirmar]`, `{{CAMPO}}`, `R$ XX`). Depois mostra a conta, a ordem das imagens e a legenda inteira, pra comparar com o que a pessoa aprovou. Se recusar, a lista traz tudo de uma vez: acertar e ensaiar de novo. Lugar por preencher vira pergunta à pessoa.

O que ele não prova: se a rede aceita o post. Na Graph API ele nem fala com a Meta, então token vencido e proporção recusada só aparecem ao publicar. No Post for Me ele consulta a chave e a conta, e para aí. A imagem que o Post for Me vai cortar também passa calada: conferir a proporção antes, pela regra do fim.

- **Legenda:** vai pelo `--legenda-de`, que lê a seção `## Legenda` do `post.md`. Digitada no `--caption`, o terminal come o `$` do preço, e o valor errado vai pro ar
- **PNG na Graph API:** a Meta só aceita JPEG. O `--converter-png` manda uma cópia em JPEG, feita na hora com o que o Windows e o Mac já têm, sem instalar nada, e o seu PNG fica como está. Sem essa opção, o script recusa e diz quais são os PNG. O Post for Me aceita PNG e converte do lado dele

Com mais de uma conta da mesma rede no Post for Me, o script para e mostra a lista: perguntar em
qual publicar e repetir com `--account-id <id>`, no ensaio e na publicação.

### 4. Avisar em duas linhas

Publicar roda sem pedir (regra 4 do `AGENTS.md`). Com o ensaio sem recusa, mostrar em duas linhas o que vai sair e como desfazer, e seguir pro passo 5 sem esperar resposta:

> "Vou publicar no Instagram [a conta que o ensaio mostrou]: 8 imagens, da slide-01 à slide-08, com a legenda que começa em '[primeiras palavras]'.
> Fica público na hora. Pra desfazer, você apaga o post pelo aplicativo."

No TikTok, a segunda linha diz que vai como rascunho, e que ninguém vê até a pessoa publicar pelo aplicativo.

### 5. Publicar

O mesmo comando do ensaio, sem o `--dry-run` e com `timeout` de 600000. Carrossel grande passa dos dois minutos do terminal, e comando cortado no meio parece falha com o post já no ar.

### 6. Contar o que aconteceu

Dizer só o que a tela disse:

- **"Publicado", com o link:** passar o link. Se ela avisar que a legenda ficou de fora ou que o link não veio, contar isso também
- **"Ainda está processando" (Post for Me):** ele recebeu o post, e a rede não respondeu em um minuto e meio. Dizer que foi enviado e que falta a resposta, e daqui a uns minutos rodar o comando com `--resultado` que a tela mostrou. Publicar de novo poria o post duas vezes no ar
- **"Nada foi publicado":** contar o motivo, acertar e voltar pro ensaio
- **"Não sei se o post saiu" ou "entrou", ou comando cortado no meio:** pedir pra pessoa abrir o perfil antes de tentar de novo
- **Rascunho no TikTok:** chegou no aplicativo da pessoa. Ela abre o aviso, escolhe a música e publica por lá

Na mesma hora, sem esperar a pessoa, anotar no `publicacao.md`, ao lado do `post.md`, uma linha por rede: o dia, a rede e o link. Se a resposta não veio, o comando com `--resultado` no lugar do link. Se a tela disse "Não sei", ou o comando foi cortado no meio, "não sei se saiu". "Nada foi publicado" não se anota. É por esse arquivo que o passo 1 sabe amanhã o que já saiu, e o que pode ter saído.

Se o usuário quiser publicar no TikTok também (e usar Post for Me), perguntar:
> "Quer publicar no TikTok também? Vai como rascunho pra você escolher a música no app."

---

## Regras

- TikTok via Post for Me: SEMPRE como draft (flag `--draft`). No Instagram, essa opção só guarda o post dentro do Post for Me
- Se o token da Graph API expirou, guiar renovação em vez de dar erro genérico
- Legenda max: 2200 caracteres (Instagram/TikTok), 3000 (LinkedIn)
- Imagens por post: Graph API, de 2 a 20, o mesmo teto do aplicativo do Instagram; Post for Me, até 10 imagens no Instagram, 32 no TikTok e 20 no LinkedIn (conferido em 2026-12-31: developers.facebook.com/documentation/instagram-platform/content-publishing e docs.postforme.dev/guides/carousels)
- Carrossel maior: o script para antes de enviar, porque o Post for Me corta as que passam sem avisar. De 11 a 20 imagens no Instagram, publicar pela Graph API, se ela estiver ligada, ou dividir em dois posts. Mais de 20, nem o aplicativo leva: dividir, ou a pessoa escolhe o que sai. O último slide costuma ser a chamada pra ação, então nunca tirar slide por conta própria
- Proporção: o Instagram corta todas as imagens do carrossel pela primeira, e a Meta aceita de 4:5 (em pé) a 1,91:1 (deitada). Mais alta que 4:5, como a 9:16 da versão TikTok e a foto de celular em pé, a Graph API recusa, e o Post for Me corta do lado dele sem avisar, com a tela dizendo "Publicado" (docs.postforme.dev/guides/media, conferido em 2026-12-31). Conferir a medida de cada imagem antes (1080 por 1350 é 4:5), e refazer a que passar
- Nunca commitar `.env` no git (já tá no .gitignore)
