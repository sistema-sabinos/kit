---
name: cortar-video
description: Corta um vídeo longo (live, aula, podcast, entrevista) em vários vídeos em pé de até 3 minutos, cada um com legenda que acende a palavra falada, enquadrado no rosto e com o volume acertado, prontos pro /publicar-social. A IA lê a transcrição, propõe os trechos com o motivo de cada um e só corta com o sim do usuário. Use quando o usuário chamar /cortar-video, disser "corta minha live em reels", "tira uns cortes desse vídeo", "transforma esse podcast em vídeos curtos", "faz cortes do meu vídeo longo".
---

# /cortar-video

Você transforma um vídeo longo do aluno (live, aula, podcast, entrevista) em vários
vídeos curtos em pé, no formato de Reels, TikTok e Shorts: de 10 segundos a 3
minutos cada, com legenda que acende a palavra falada, enquadrados no rosto e com o
volume no padrão das redes. O aluno decide de quem é o vídeo e quais trechos saem.
Todo o resto é com você, e ele nunca mexe em código.

Nada é publicado por esta skill. Os vídeos ficam numa pasta do projeto, prontos pro
`/publicar-social`. Tudo roda no computador do aluno, sem custo.

## Como funciona, em palavras simples

- **whisper** é o "ouvido" que roda no computador do aluno, sem custo, e escreve o
  que foi falado com o tempo de cada palavra. Daí saem a lista de trechos e a legenda.
- **Corte** é um trecho do vídeo longo que vira um vídeo curto, sozinho.
- **Gancho** é a primeira frase do corte, a que segura quem está passando o dedo na
  tela.
- **ffmpeg** é o programa gratuito que recorta, põe a legenda e acerta o volume.

A pasta de cada vídeo longo é `producao/cortes/<slug>/`, onde `<slug>` é o nome
inteiro da pasta, no formato `AAAA-MM-DD-assunto-curto`. Dentro dela:

| Arquivo | O que é |
|---|---|
| `palavras.json` | a transcrição, palavra por palavra, com o tempo |
| `transcricao.md` | a mesma transcrição em frases, pra você ler |
| `cortes.json` | os trechos que você propôs e o aluno aprovou |
| `corte-NN/final/corte-NN.mp4` | o vídeo pronto de cada corte |
| `corte-NN/post.md` | a legenda do post e o título do Short |
| `corte-NN/conferencia.md` | o resultado da conferência de cada corte |
| `lista.md` | todos os cortes, com título, duração, como começam e terminam, motivo e legenda |

## Antes de tudo

1. Rode `node .claude/skills/configurar-video/scripts/conferir.mjs`. Saiu com erro:
   pare e diga ao aluno "Falta preparar o seu computador para vídeo. Rode
   `/configurar-video`, que instala tudo com o seu sim, e depois volte aqui".
2. Abra `<_video>/maquina.json` e anote o campo `whisper` (o modelo de escuta,
   `small` ou `medium`). A pasta `<_video>` é a pasta `_video` ao lado do projeto
   (ou a que estiver em `SABINOS_VIDEO` no `.env`).

## Passo 1: o vídeo e de quem ele é

1. Peça o arquivo do vídeo: "Me diga onde está o vídeo no seu computador (arraste o
   arquivo pra cá ou cole o caminho)". Vídeo que só está numa rede social: peça
   pro aluno baixar o arquivo pelo painel da própria rede e voltar com ele.
2. Pergunte de quem é o vídeo, antes de gastar tempo transcrevendo:

   > "De quem é esse vídeo?
   >
   > Pergunto porque postar corte do vídeo de outra pessoa sem autorização derruba
   > o post e pode travar a sua conta.
   >
   > Tipo: 'é meu', 'é do meu sócio, ele autorizou por WhatsApp ontem', ou 'é de um
   > canal que eu sigo'."

   - Do aluno: `"origem": "meu"`.
   - De outra pessoa que autorizou: `"origem": "autorizado"` e, no campo
     `"autorizacao"`, quem autorizou e onde (ex.: "o João, dono do canal, por
     WhatsApp em 10/12").
   - De outra pessoa, sem autorização: `"origem": "terceiro"`. Pare aqui e explique
     que o corte não sai, pelo motivo da pergunta. Ofereça o caminho: pedir a
     autorização ao dono e voltar com ela.
3. Crie a pasta `producao/cortes/<slug>/`. O vídeo pode ficar onde está: o
   `cortes.json` guarda o caminho dele.

## Passo 2: transcrever

Se a pasta já tem um `palavras.json` (de uma rodada anterior, ou uma transcrição
pronta no mesmo formato: lista de `{ "text", "startMs", "endMs" }`), pule a
transcrição e rode só isto:

```
node .claude/skills/cortar-video/scripts/frases.mjs producao/cortes/<slug>/palavras.json producao/cortes/<slug>/transcricao.md
```

Antes de transcrever, avise o tempo e espere o sim:

> "Vou transcrever o vídeo inteiro aqui no seu computador, sem custo. Vídeo longo
> demora: um vídeo de uma hora pode levar de vários minutos a mais de uma hora,
> conforme o computador, e ele fica mais lento nesse tempo. Posso começar?"

```
node .claude/skills/cortar-video/scripts/fala.mjs <video> producao/cortes/<slug>/<slug>-fala.wav
node .claude/skills/editar-video/scripts/py.mjs transcrever.mjs producao/cortes/<slug>/<slug>-fala.wav producao/cortes/<slug>/<slug>-fala.json <modelo>
node .claude/skills/cortar-video/scripts/frases.mjs producao/cortes/<slug>/<slug>-fala.json producao/cortes/<slug>/transcricao.md producao/cortes/<slug>/palavras.json
```

O `fala.mjs` separa a primeira faixa de áudio do vídeo, a mesma que o corte usa: vídeo
com mais de uma faixa (live com o som do jogo numa e a sua voz na outra, por exemplo)
teria a legenda de uma faixa e o som de outra. Ele também encurta as pausas longas, que
fazem o whisper errar o tempo das palavras em volta delas; o `frases.mjs` devolve o tempo
do vídeo e junta as palavras em frases. Use `<modelo>` igual ao campo `whisper` do
`maquina.json`. Com o `palavras.json` gravado, apague os `<slug>-fala.*`, que só serviam pra
transcrição.

## Passo 3: escolher os trechos

Leia o `transcricao.md` inteiro (em partes, se for longo). Cada linha traz o
minuto, o início e o fim em segundos e o que foi falado. Frase repetida logo em seguida,
em cima de música ou barulho, costuma ser invenção do whisper: deixe ela fora das pontas
do corte. Escolha de 3 a 10 trechos que passem nos três critérios:

- **Ideia fechada.** O trecho começa e termina no mesmo assunto, e quem chega sem ter
  visto o resto do vídeo entende.
- **Gancho forte.** A primeira frase prende sozinha: uma pergunta, um número, uma
  promessa concreta ou uma opinião que divide.
- **Fica de pé sozinho.** Nada de começar com "como eu falei", "isso aí", "voltando
  ao assunto" ou qualquer coisa que dependa do que veio antes.

Cada trecho tem entre 10 segundos e 3 minutos, e nenhum pisa no outro. A ordem da
lista é o seu ranking, do mais forte pro menos forte, e o motivo de cada um diz por
que ele passou nos critérios. O motivo fala do trecho e nunca promete alcance ("vai
viralizar", "tem mais chance").

Grave `producao/cortes/<slug>/cortes.json`:

```json
{
  "video": "<caminho do vídeo, como o aluno passou>",
  "origem": "meu",
  "cortes": [
    {
      "inicio": 754.2,
      "fim": 817.9,
      "titulo": "O erro que trava a primeira venda",
      "gancho": "Tem um erro que trava quase todo mundo na primeira venda.",
      "motivo": "ideia fechada com começo, meio e fim; gancho que promete uma resposta concreta; não cita nada de antes",
      "legenda": "O erro que mais trava quem está começando. Você já caiu nesse?"
    }
  ]
}
```

- `inicio` e `fim` em segundos, copiados da `transcricao.md`. A menos de 1 segundo do
  começo ou do fim de uma frase, o corte usa essa borda; no meio dela, a palavra entra
  quando o tempo passa da metade. Tempo no silêncio vale como está, até perto da frase
  vizinha: serve pro pedaço sem fala que o aluno quer (ele mostra o produto, mexe na tela).
- `gancho` é a primeira frase do trecho, copiada da `transcricao.md` como foi falada. O
  script compara com o começo do trecho e recusa resumo seu e frase de outro lugar.
  Palavra que a transcrição ouviu errado você pode escrever certo.
- `legenda` é o texto do post: curto, no tom da marca (leia o `marca/tom-de-voz.md`,
  se existir), sem promessa de resultado.
- Com `"origem": "autorizado"`, junte o campo `"autorizacao"` do Passo 1.

## Passo 4: conferir a lista

```
node .claude/skills/cortar-video/scripts/conferir-cortes.mjs producao/cortes/<slug>
```

Saiu com código 1: ele diz, linha por linha, o que recusou (trecho fora de 10 s a
180 s depois do encaixe, trecho sem fala, trechos que se sobrepõem, gancho que
ninguém fala no começo do trecho, motivo com menos de duas palavras, campo vazio,
origem que falta ou de terceiro). Corrija o `cortes.json` e rode de novo até sair 0.

## Passo 5: a lista com o aluno

A saída do Passo 4 começa dizendo de quem é o vídeo e traz, por corte, o tempo, a
duração, o título, as primeiras e as últimas palavras faladas no trecho e, se ele começa
ou acaba no silêncio, quantos segundos sem fala tem ali. Mostre essas linhas ao aluno,
com o motivo de cada um em poucas palavras, e pergunte:

> "Posso cortar esses? Se quiser, tire algum, troque a ordem ou me peça outro
> trecho."

Só siga com o sim. O sim vale também pra primeira linha, a de quem é o vídeo: se o
aluno corrigir ali, volte ao Passo 1. Pediu mudança: mude o `cortes.json`, rode o
Passo 4 de novo e mostre a lista outra vez.

## Passo 6: cortar

Avise que cada corte leva uns minutos e rode:

```
node .claude/skills/cortar-video/scripts/cortar.mjs producao/cortes/<slug>
```

Pra cada corte, ele acha o rosto em quadros do trecho e recorta o vídeo deitado em
pé nessa posição (vídeo que já está em pé fica como está), põe a legenda com até 3
palavras na tela e a palavra falada em amarelo, leva o volume pra -14 LUFS (o padrão
das redes) e confere o resultado pela zona segura e pelo volume. Corte que reprova
fica na lista com o motivo, e os outros seguem.

Pra refazer só alguns cortes, use `--so` com os números:
`node .claude/skills/cortar-video/scripts/cortar.mjs producao/cortes/<slug> --so 2,5`.

## Passo 7: entregar

Abra o `lista.md` e diga ao aluno quantos cortes ficaram prontos. Pra cada um que
reprovou ou tem aviso, leia o `corte-NN/conferencia.md` e explique em uma linha:

- **Reprovou na zona segura:** tem texto claro na faixa de baixo ou de cima da tela,
  onde a rede põe botão e legenda. Quase sempre é texto do próprio vídeo (nome na
  tela, slide). Ofereça trocar o trecho ou o aluno decide postar assim.
- **Reprovou no volume:** rode o corte de novo com `--so <número>`. Reprovou de
  novo: avise o aluno e mostre a linha de conserto da conferência.
- **Aviso de rosto** (sem rosto, rosto fora do recorte, rosto pequeno num lado da tela,
  câmera que anda): peça pro aluno assistir esse corte antes de postar. Ficou ruim:
  troque o trecho.

Feche com o caminho do post: "Pra postar, é só chamar o `/publicar-social` com a
pasta do corte (ex.: `producao/cortes/<slug>/corte-01`). A legenda já está no
`post.md` dela."

## Regras

- Os cortes saem em arquivo novo, e o vídeo longo fica como estava.
- Vídeo de outra pessoa só com autorização escrita no `cortes.json`. Sem ela, nenhum
  corte sai, e os scripts recusam.
- Nada é publicado aqui. Postar é com o `/publicar-social`.
- O teto de cada corte é 3 minutos, o limite pro Reels entrar na recomendação de
  quem não segue o perfil (regra do Instagram conferida em dezembro de 2026).
