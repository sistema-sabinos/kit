---
name: midia-social
description: >
  Porta de entrada do pacote de midia social: configura na primeira vez e mostra o proximo
  passo. Use quando o usuario disser "quero comecar nas redes", "configura minhas redes",
  "como estao minhas redes". Agendar um post pronto e com a /publicar-social.
---

# /midia-social, as redes da loja (ou suas) no lugar

## O que faz

Na primeira vez, deixa o pacote pronto pra usar: pergunta se o perfil e da loja ou a sua marca
pessoal, cria as pastas onde tudo vai morar e mostra qual conta configurar primeiro. Depois disso,
vira o painel: diz o que ja esta configurado, o que falta, quantos posts estao na fila e qual o
proximo passo.

## Os comandos do pacote

| Comando | O que faz | Custo |
|---|---|---|
| `/midia-social` | configura e mostra o estado | gratis |
| `/pauta` | sugere os posts da semana e escreve o roteiro de cada um | gratis (Gemini opcional) |
| `/decupar-referencia` | desmonta um video que voce gostou em ficha | gratis (Gemini opcional) |
| `/publicar-social` | agenda o post pronto no Instagram, TikTok e YouTube | gratis |
| `/auditar-instagram` | raio-x da conta e medicao do post 7 dias depois | gratis |
| `/gerenciar-youtube` | le o canal e troca titulo e descricao | gratis |
| `/carrossel` | transforma o roteiro aprovado em slides prontos (PNG) | gratis |

O caminho de um post: `/pauta` escreve o roteiro em `producao/<post>/`, o video e feito (pelo motor
de video do SabinOS, por um editor ou no celular) ou o carrossel sai pela `/carrossel`, e o arquivo pronto vai em
`producao/<post>/final/`, o `/publicar-social` agenda, e 7 dias depois o `/auditar-instagram --medir`
conta o resultado.

## Primeira vez (sem `_contexto/midia-social.md`)

1. Perguntar, no formato da casa:
   > "O perfil que vamos cuidar e o da loja ou a sua marca pessoal?
   >
   > Pergunto porque muda o tipo de ideia que a /pauta sugere: perfil de loja mostra produto e
   > responde duvida de comprador; marca pessoal ensina e mostra bastidor.
   >
   > Tipo: 'da loja', 'o meu pessoal', ou 'da loja, mas quero aparecer nos videos'."

   Sem resposta clara, o padrao e `loja`.
2. Perguntar o nome curto do perfil (vira nome de pasta, ex.: `lojaacme`).
3. Perguntar quantos posts por semana, sugerindo 3: "constancia vale mais que volume, da pra subir depois".
4. Rodar:
   ```
   node .claude/skills/midia-social/scripts/iniciar.mjs --modo <loja|pessoal> --perfil <nome> --ritmo <n>
   ```
   Ele cria o `_contexto/midia-social.md` e as pastas `perfis/<nome>/`, `inteligencia/`,
   `biblioteca/` e `producao/_molde/`, sem apagar nada que ja exista. Mostrar o que foi criado.
5. Oferecer o proximo passo: preencher a bio (`perfis/<nome>/`) e, so se o perfil fala diferente da
   marca, o `tom.md`, ou ligar o Buffer
   (secao "Buffer" de `.claude/skills/midia-social/referencias/configurar.md`).

## Estado (quando o pacote ja esta configurado)

1. Ler o `_contexto/midia-social.md` e rodar `node .claude/skills/conectar/scripts/chave.mjs tem` com os
   nomes de cada conexao: Buffer `BUFFER_API_KEY`; deposito do video `CLOUDINARY_CLOUD_NAME`
   `CLOUDINARY_API_KEY` `CLOUDINARY_API_SECRET` (Cloudinary) ou `R2_ACCESS_KEY_ID` `R2_SECRET_ACCESS_KEY`
   `CLOUDFLARE_ACCOUNT_ID` `R2_BUCKET` `R2_URL_PUBLICA` (R2); Instagram `IG_ACCESS_TOKEN`
   `IG_TOKEN_VENCE_EM`; YouTube `YOUTUBE_CLIENT_ID` `YOUTUBE_REFRESH_TOKEN`. Ler o resultado linha a
   linha (o deposito e um dos dois, entao o codigo de saida nao serve) e dizer, em linguagem simples, o
   que esta pronto e o que falta, apontando a secao do guia de cada um. O valor da chave nunca aparece no chat.
2. Com o Buffer ligado, rodar `node .claude/skills/midia-social/scripts/canais.mjs` (so leitura) e
   conferir que as redes continuam conectadas.
3. Olhar o retrato mais novo em `dados/instagram/<perfil>/` e as pastas de `producao/` com post
   agendado ha 7 dias ou mais e sem a secao "Resultado" no `brief.md`: sugerir o `--medir`.
4. Sugerir o proximo comando.

## Custo

So o Gemini e pago, e e opcional. Antes de qualquer uso, o comando diz quanto vai custar e espera o
"pode ir", fora a permissao de gasto do `_contexto/autonomia.md`, em que o script roda sem o
`--autorizado` e a IA avisa logo depois quanto gastou. Todo gasto vira uma linha em `dados/custos.jsonl`. O Gemini assistindo video (pelo
`ver-video.mjs` da `/assistir-video`) anota sozinho. Outro gasto pago passa pelo orcamento do mes
do projeto: depois do "pode ir" e antes de gastar, rodar
```
node .claude/skills/conectar/scripts/lib/liberar-gasto-cli.mjs --usd <estimativa em dolar> --autorizado --contexto "<o que e>"
```
Se a estimativa passa do teto por vez
(o `limite_gasto_usd` do `_contexto/mercado-livre.md`, ou US$ 4 sem esse arquivo ou sem o campo),
o "pode ir" ja citou o valor: junte `--acima-do-teto <o valor citado>` nessa mesma chamada, sem
perguntar de novo. O orcamento do mes nao aceita esse jeito.
Codigo 3: nao gastar e contar a pessoa o motivo do campo `parou`, com as palavras dele. Codigo 0:
gastar e, no fim, anotar com a `reserva` que a liberacao devolveu:
```
node .claude/skills/midia-social/scripts/lib/custos.mjs --servico "<servico>" --usd <valor em dolar> --tokens <n> --reserva <reserva>
```
Sem `reserva` na resposta (projeto sem orcamento do mes), anotar sem o `--reserva`.

## Chrome dedicado

A coleta da /pauta e a /decupar-referencia leem paginas publicas do Instagram por um Chrome separado,
o mesmo do pacote Mercado Livre quando ele existe. Uma vez por projeto:
```
npm install --prefix .claude/skills/midia-social
node .claude/skills/midia-social/scripts/abrir-chrome.mjs
```

## Regras

- Publicar roda sem pedir (regra 4 do `AGENTS.md`): antes, mostrar em duas linhas o que vai sair e
  como desfazer, e seguir.
- Gasto segue pedindo o "pode ir", do jeito do Custo, acima.
- Nunca logar no Instagram pra coletar: so pagina publica.
- Copiar o principio de um post de sucesso, nunca a frase.
- Chave de API vai no `.env`; senha nunca vai no chat. Senha de site tambem vai no `.env`: a IA le de la pra fazer o login e nunca mostra.
