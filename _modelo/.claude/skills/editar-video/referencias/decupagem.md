# Decupagem: assistir o cru antes de cortar

**Sumário:** O que olhar; As regras do corte; O arquivo `trab/decupagem.md`; Depois de montar; Sincronia do bruto (passo 3.1); Gemini no cru (opcional e pago).

Leia este arquivo no passo 3.1 (a seção "Sincronia do bruto") e no 3.2b do
`/editar-video`. Ele diz como olhar o vídeo
cru inteiro, como um editor, antes de escolher qualquer corte. O corte amador
quase sempre vem de escolher pelo texto sem ver a imagem.

## O que olhar

1. **As folhas inteiras, em ordem** (`trab/cru/folha-01.jpg` em diante). Cada
   quadro tem o segundo escrito embaixo. Leia junto com a tabela do
   `trab/cru/bordas.md`, que traz o texto de cada trecho. Se a folha mostra a
   pessoa falando num segundo que nenhum trecho cobre (fala baixa perto de
   ruído de fundo pode ficar de fora), abra o corte final até ali.
2. **A tira de cada trecho que você pensa em deixar** (`tira-01.jpg` em
   diante): três quadros em volta do começo do corte e três em volta do fim.
   Quadro com marca vermelha ("virado" ou "sem rosto") é borda ruim.
3. O que a marca não pega e só o olho vê: olho fechado no começo, mão no rosto,
   boca já aberta antes de falar, pessoa saindo do quadro, alguém passando atrás.
4. **O `trab/cru/gemini.md`, se existir** (o Gemini ouviu o cru). Ele diz que
   trecho tropeçou e qual take de frase repetida foi mais bem dito: use na
   escolha do take. Ele vê só 1 quadro por segundo, então a borda segue pela
   tira, nunca por ele.

## As regras do corte

- **Gancho.** Os primeiros 3 segundos são a frase que promete o que o vídeo
  entrega. Se o cru começa com "oi, tudo bem" ou com a pessoa se ajeitando, isso
  sai.
- **Take repetido.** Frase gravada duas vezes ou mais: fica a última inteira,
  sem tropeço e de frente para a câmera. Se a última tropeça ou vira o rosto,
  fica a anterior. Nunca deixe as duas: frase repetida em sequência é o corte
  mais amador que existe.
- **Borda.** O trecho começa com a pessoa já de frente e termina antes de ela
  virar o rosto para ler. O `bordas.md` traz o corte sugerido (com a folga de
  sempre e sem invadir o trecho vizinho). Se a tira marca "virado" no fim,
  traga o fim para antes do primeiro quadro marcado; se marca no começo, leve o
  começo para depois do último quadro marcado. Nunca a ponto de cortar palavra:
  a última palavra termina no fim do trecho (a coluna `trecho`).
- **Palavra partida.** Texto do whisper que termina ou começa no meio de uma
  palavra ("O gritero...") é tropeço ou divisão errada. Tropeço sai. Na
  gravação corrida, pedaços vizinhos que ficam vão juntos num trecho só (o
  começo do primeiro até o fim do último), e aí a divisão errada não vira corte.
- **Cena que faz sentido.** Não deixe frase que depende de algo que saiu ("esses
  três aqui" sem nada na tela que mostre os três), nem informação dita duas
  vezes. A ordem é a do roteiro aprovado.
- **Erro de fala sai, fala solta que completa fica.** "Olha isso aqui" e "e o
  mais importante" ficam. Tropeço, palavra trocada e frase cortada no meio saem.
- **Palavra combinada.** Bloco com `corta, corta` na coluna marca do
  `trab/blocos.md` (o número é o mesmo do `bordas.md`): o aluno errou, disse
  "corta, corta" e repetiu a frase. Corte do começo da tentativa errada até o
  fim da segunda palavra "corta", e fica a repetição, que vem depois. Com
  `(com o N)`, os dois "corta" caíram em blocos vizinhos, o primeiro no fim de
  um e o segundo no começo do outro. Quando a repetição começa no mesmo bloco do
  segundo "corta", leve o começo desse trecho para depois da palavra, pela
  tira. Sem a marca, vale a regra do take repetido.

## O arquivo `trab/decupagem.md`

Grave sempre com estas seções, nesta ordem. O `montar-blocos.py` confere e
recusa montar sem elas.

```
# Decupagem

## Assunto
<o vídeo em uma frase: o que a pessoa leva embora>

## Gancho
<a frase dos primeiros 3 segundos e o trecho dela>

## Arco
<começo, meio e fim em três linhas>

## Takes repetidos
<cada frase gravada mais de uma vez: os trechos, o escolhido e por quê>

## Cortes

| trecho | fica | motivo |
|---|---|---|
| 19.75:24.75 | sim | gancho, inteiro e de frente |
| 142.35:143.95 | nao | tropeço e vira o rosto; repete inteiro no seguinte |
```

Na coluna `trecho` vai o **corte final** (começo e fim, em segundos, com duas
casas): é exatamente o que o `montar-blocos.py` recebe, sem folga somada. Uma
linha por trecho do `bordas.md`, com `sim` ou `nao` e o motivo em poucas
palavras. Todo trecho `sim` vai para o `montar-blocos.py`, e só eles.

## Depois de montar

O `montar-blocos.py` grava `trab/emendas.md`, uma linha por emenda entre dois
blocos. Com aviso:

- **Voz no fim do bloco** ou **no começo do seguinte**: o corte caiu no meio da
  voz. Leve aquela borda pra dentro da pausa (o fim mais pra frente, o começo
  mais pra trás, sem passar do corte sugerido do `bordas.md`), acerte a tabela
  de cortes e monte de novo.
- **Rosto pula**: a cabeça muda de lugar de um bloco pro outro e o corte salta.
  No cenário próprio, ponha escala diferente nos dois blocos (`movimento.md`,
  troca de plano a cada corte); se os dois precisam de 1,0, mude a borda.
- **Degrau de ruído**: o ruído de fundo muda de nível na emenda. A voz limpa do
  3.4 costuma resolver; ouça a emenda depois dela e, se ainda se ouvir, mude a
  borda.

## Sincronia do bruto (passo 3.1)

Celular que perde quadro deixa o áudio escorregar da boca. Meça:

```
ffprobe -v error -select_streams v:0 -show_entries stream=duration -of csv=p=0 producao/<slug>/bruto/<arquivo>.mp4
ffprobe -v error -select_streams a:0 -show_entries stream=duration -of csv=p=0 producao/<slug>/bruto/<arquivo>.mp4
```

Diferença maior que 0,1 s: rode

```
node .claude/skills/editar-video/scripts/py.mjs sincronizar-bruto.py producao/<slug>/bruto/<arquivo>.mp4 producao/<slug>/trab/bruto-sincronizado.mp4
```

Mova o original para `producao/<slug>/original/` e ponha o sincronizado em
`producao/<slug>/bruto/`. O verificador usa o que estiver em `bruto/`.

## Gemini no cru (opcional e pago)

Opcional e pago: o Gemini ouve o cru e diz que take foi mais bem dito (você vê
as folhas, mas não ouve). Rode primeiro sem `--preco-usd`, que só estima:
`node .claude/skills/editar-video/scripts/gemini-cru.mjs producao/<slug>/bruto/<arquivo>.mp4 producao/<slug>/trab/cru/bordas.md producao/<slug>/trab/cru/gemini.md`.
Mostre a conta ao aluno; com o sim, rode de novo com `--preco-usd <valor> --autorizado --video <slug>`.
Com a permissão de gasto escrita no `_contexto/autonomia.md`, rode com `--preco-usd <valor> --video <slug>`,
sem o `--autorizado`: o script confere a permissão e a linha `[permissao]` diz quanto resta; conte ao aluno
logo depois quanto gastou. Saída 3 é parada antes de gastar: repasse a mensagem como veio.
