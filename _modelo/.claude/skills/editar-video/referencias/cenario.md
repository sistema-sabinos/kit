# Cenário do fundo verde (passo 2)

"Quer usar uma foto sua de cenário (um escritório, uma loja, uma sala) ou
prefere que eu gere três opções com inteligência artificial? Tem também uma
cor lisa ou um degradê, que sai na hora e sem custo."

- **Foto do aluno**: peça o arquivo e copie para `producao/<slug>/cenarios/`.
- **Cor lisa ou degradê** (sem custo, feito pelo ffmpeg, já no tamanho do vídeo,
  1080x1920). Pergunte a cor (ou duas, pro degradê) e troque os códigos `0x1b2a49`
  (cor de cima) e `0x4a6fa5` (cor de baixo):

```
ffmpeg -y -f lavfi -i "gradients=s=1080x1920:c0=0x1b2a49:c1=0x4a6fa5:x0=540:y0=0:x1=540:y1=1920:d=1:n=2" -frames:v 1 producao/<slug>/public/cenario.png
```

  Cor lisa, uma só: `ffmpeg -y -f lavfi -i "color=c=0x1b2a49:s=1080x1920" -frames:v 1 producao/<slug>/public/cenario.png`.
  Abra a imagem, mostre ao aluno e confirme. Nesse caso não há o que copiar depois.
- **Imagem por IA**: use a `/gerar-imagens` no mesmo padrão dela. Rode
  `node .claude/skills/gerar-imagens/scripts/motor.mjs` para ver o degrau
  disponível. No degrau `zero-ia` não há como gerar: peça uma foto.
  **Avise antes de gerar:** "A imagem sai em pé, no formato do vídeo, com o assunto
  principal no centro; se vier um pouco mais larga, as beiradas dos lados são cortadas."
  - Degrau `gemini` custa dinheiro por imagem: confira na web, hoje, o preço por
    imagem na página oficial de preços do Google AI, conte 3 imagens, mostre a
    conta ("3 imagens a US$ X cada, total US$ Y") e espere o "pode ir".
  - Degrau `codex`: dentro da cota do plano do aluno ele roda sem pedir (regra 4).
    Com `codex_credito_avulso: sim` no `_contexto/ferramentas.md`, passar da cota
    gasta os créditos avulsos que ele comprou: diga isso e espere o "pode ir" antes
    de gerar, como nos outros gastos. Sem a linha, pergunte uma vez se ele comprou
    créditos avulsos do Codex e grave `sim` ou `não` lá.

  Escreva `producao/<slug>/cenarios/cenas.json` com três cenas, cada uma com
  `out` e uma `descricao` do lugar, fotorrealista, sem pessoa e sem texto, com o
  assunto principal no centro. Depois do sim, rode:
  - codex: `node .claude/skills/gerar-imagens/scripts/gerar-cenario.mjs --degrau codex --cenas producao/<slug>/cenarios/cenas.json --uso video`
  - gemini, com o preço do dia já na primeira chamada e o `--autorizado` só
    depois do sim: `node .claude/skills/gerar-imagens/scripts/gerar-cenario.mjs --degrau gemini --cenas producao/<slug>/cenarios/cenas.json --preco-usd <preço do dia> --contexto "cenario <slug>" --autorizado --uso video --video <slug>`
    Saída 3 com `parou` é o limite de gasto (orçamento do mês ou teto por vez): repasse
    a mensagem como veio, sem gerar. Se parou no teto por vez (regra `teto-do-lote`),
    mostre o valor das imagens, peça o "pode ir" citando esse valor e, com o sim,
    rode de novo com `--acima-do-teto <o valor citado>` junto do `--autorizado`.

  Abra as três (leitura de imagem), mostre ao aluno e pergunte qual.
- Copie a escolhida para `producao/<slug>/public/cenario.png`.
