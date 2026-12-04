---
name: assistir-video
description: >
  Assiste um vídeo de verdade (YouTube, Instagram, TikTok, Kwai, Facebook, X,
  Vimeo ou arquivo local), vendo IMAGEM e ouvindo ÁUDIO via Gemini (pago, centavos,
  sempre avisado antes). Use quando o usuário chamar /assistir-video ou quiser o que
  APARECE NA TELA: "assiste esse vídeo com imagem", "o que aparece na tela", "que site
  ou painel ele mostra", "esse cara tá falando verdade?" num vídeo que mostra coisa na
  tela. Pra saber só o que o vídeo fala, a rota padrão é a /transcribe, grátis.
---

# Assistir vídeo (com visão, via Gemini)

Manda o **Gemini assistir o vídeo** processando áudio + imagem (~1 frame/seg). Diferente de transcrever (só o áudio vira texto), aqui o modelo **vê a tela**: descreve ferramentas, sites, painéis e demonstrações que aparecem, com timestamps.

Funciona em qualquer projeto que tenha esta skill. Usa a `GEMINI_API_KEY` do arquivo `.env` na raiz do projeto (o `/conectar` ensina a criar a chave; é paga por uso).

## Quando usar

- O usuário cola um link de vídeo e quer saber o que dizem E o que mostram.
- Checar se o que um vídeo promete é verdade (o modo padrão já separa uma seção de "afirmações verificáveis" pra conferir depois com WebSearch).
- Tutorial onde o que importa está na tela (painel, software, passo a passo).
- Resumo, perguntas específicas, ou achar o timestamp de um trecho.

Para áudio puro (podcast, vídeo sem nada visual relevante), a skill `transcribe` também serve, e é grátis; esta aqui ganha quando a TELA importa.

## Como rodar

```bash
node .claude/skills/assistir-video/ver-video.mjs "<url ou arquivo>" --usd <estimativa em dólar> --autorizado
```

O `--usd` é a estimativa da seção Custo: o script passa pela trava do gasto do kit (orçamento do mês, ou o limite por vez sem ele) antes de chamar o Gemini, e sem `--usd` para sem gastar. `--autorizado` é o "pode ir" da pessoa. Com a permissão de gasto escrita no `_contexto/autonomia.md`, rode sem o `--autorizado`: o script confere o limite dela e a linha `[permissao]` diz quanto resta; conte à pessoa logo depois quanto gastou. Saída 3 é parada antes de gastar: repasse o motivo como veio.

Opções:
- `--pergunta "..."` responde uma pergunta específica em vez da análise completa.
- `--barato` usa o modelo marcado `barato` na tabela (hoje um flash) em vez do `padrao` (hoje um pro). Se a chave não enxerga o barato, o script para sem gastar (saída 3) em vez de usar o pro, que custa mais: refaça a estimativa com o preço do pro e peça o sim de novo antes de rodar sem o `--barato`. **É o que derruba o custo de verdade** (cai a qualidade da leitura de texto miúdo na tela).
- `--model gemini-3.1-pro-preview` força um modelo específico (normalmente desnecessário, ver abaixo).
- `--lowres` pede resolução de mídia baixa. Não muda o número de tokens nos modelos 3.x, então não conte com ele pra economizar; use `--barato`.
- `--baixar` força baixar mesmo sendo YouTube. `--manter` não apaga o arquivo temporário. `--so-baixar` só baixa e imprime o caminho (grátis: não chama o Gemini nem precisa de chave). O `--reserva`, o `--sem-registro` e o `--raiz` são só dos scripts do `/editar-video` que chamam este (o fiscal e o Gemini no cru), e o ver-video confere a reserva deles antes de gastar: a IA nunca usa essas opções.

O texto sai no stdout. O stderr mostra a rota usada, o modelo, os tokens e o custo em dólar. Cada chamada paga vira uma linha em `dados/custos.jsonl` sozinha.

## De onde ele aceita vídeo

| Origem | Como funciona |
|---|---|
| YouTube | link direto, o Gemini busca sozinho (não baixa nada aqui, é a rota mais barata) |
| TikTok, Kwai, Facebook, X, Vimeo e afins | baixa com `yt-dlp` e sobe pela Files API |
| Instagram | o `yt-dlp` costuma levar "empty media response" sem cookie de sessão logada; Reel e post público baixam pelo Chrome dedicado (veja abaixo) |
| Arquivo local (.mp4/.mov/.webm/...) | sobe direto pela Files API |

O arquivo baixado é apagado no fim, e a cópia que fica no servidor do Gemini também (sem `--manter`).

Dependência dessas rotas: `yt-dlp` e `ffmpeg` no PATH. Se o script avisar que falta o `yt-dlp`, a mensagem é pra IA: dizer ao usuário em uma frase o que falta, pedir o sim e instalar com o comando dela, nunca repassar o comando. Se o download por `yt-dlp` falhar por exigir login (caso comum do Instagram) e o pacote de mídia social estiver no projeto (existe `.claude/skills/pauta/scripts/coletar.mjs`), baixar o Reel ou post público pelo Chrome dedicado, como na `/decupar-referencia` (`node .claude/skills/pauta/scripts/coletar.mjs --perfil <@ do criador> --reels <codigo do link>`; o mp4 sai em `inteligencia/base-ideias/<perfil>/videos/<codigo>.mp4`), e passar esse arquivo. Sem o pacote, ou se a página pedir login, o caminho é o usuário baixar o vídeo manualmente e passar o arquivo local. Navegador logado é recurso avançado (`../docs/roadmap-avancado.md`, na pasta-mãe do SabinOS).

## Modelo: escolhido na hora, pela tabela de preço datada

O script pergunta pra API quais modelos a chave enxerga e escolhe, entre eles, o que está marcado na tabela de preço do `custo.mjs` (com data de conferência): o marcado `padrao` e, com `--barato`, o marcado `barato`. Modelo novo que a API lista e a tabela não conhece aparece no terminal como aviso `[modelo] modelo novo na lista, fora da tabela de preço`: aí vale conferir o preço do dia e acrescentar a linha na tabela. Se nenhum modelo marcado estiver na lista, o script para antes de gastar e de subir o vídeo (saída 3) e pede pra atualizar a tabela.

**Por que:** modelo some e nasce sem aviso. Escolher só o que tem preço conferido evita gastar sem saber quanto, e o aviso mostra o modelo novo assim que ele aparece. Modelo novo só vira o marcado depois de testado.

## Custo (pay-per-use, na billing Gemini do usuário)

Tem custo, e ele é baixo. Vídeo é cobrado por segundo de duração: medido em 2026-10-04, uns 91 tokens de entrada por segundo de vídeo (o número mora no `custo.mjs`, `TOKENS_POR_SEGUNDO`). Estimativa = segundos × 91 × preço por milhão de tokens de entrada do modelo, conferido no dia na página oficial (aistudio.google.com/docs/pricing), nunca de memória. Vídeo de mais de uns 36 minutos passa de 200.000 tokens (200.000 ÷ 91 por segundo; os números moram no `custo.mjs`, `LIMITE_FAIXA` e `MINUTOS_FAIXA`), e aí o modelo padrão cobra o preço da faixa de cima da tabela, na entrada e na saída: a estimativa usa esse preço. O `--barato` sai algumas vezes mais em conta que o pro.

Avisar o custo aproximado antes de toda chamada e esperar o "pode ir" (regra do gate humano).

## Fluxo da skill

1. Pegar a URL (ou caminho) do argumento. Se não vier, pedir.
2. Se o usuário fez uma pergunta específica, passar via `--pergunta`. Vídeo longo sem texto miúdo na tela: considerar `--barato`.
3. Avisar o custo aproximado e esperar o "pode ir" (com a permissão de gasto do `_contexto/autonomia.md`, avisar logo depois). Depois rodar o script com o `--usd` e apresentar a análise.
4. Se o usuário pediu pra checar se o vídeo fala verdade, pegar a seção "afirmações verificáveis" e conferir cada uma com WebSearch/WebFetch antes de responder.

## Limitações

- Vídeo privado ou de conta fechada não entra (nem o YouTube não listado, nem post de perfil privado).
- Vídeo muito longo pode estourar contexto; nesse caso usar `--barato` ou pedir foco num trecho via `--pergunta`.
- Só lê o que está na tela: não clica e não mexe em nada.
