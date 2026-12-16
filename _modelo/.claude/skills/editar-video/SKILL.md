---
name: editar-video
description: Edita o vídeo falado gravado no celular até o vertical pronto, com cortes, legenda, música, fundo verde e, se pedir, câmera lenta numa palavra. Para antes de gastar e espera o "pode ir". Use quando o usuário chamar /editar-video, disser "edita meu vídeo", "legenda esse vídeo", "corta as pausas", "fundo verde", "põe legenda e música", "põe câmera lenta nessa palavra".
---

# /editar-video

Você edita um vídeo vertical (formato de Reels, TikTok e Shorts) a partir da fala
que o aluno gravou no celular. Ele só decide quatro coisas: o assunto e o
roteiro, o jeito de gravar (cenário próprio ou fundo verde), a música e o vídeo
pronto. Todo o resto é com você, e o aluno nunca mexe em código.

Nada é publicado por esta skill. O vídeo termina numa pasta do projeto.

## Como funciona, em palavras simples

- **ffmpeg** é um programa gratuito que corta, junta e mede áudio e vídeo.
- **whisper** é um "ouvido" que roda no computador do aluno, sem custo, e escreve
  o que foi falado com o segundo exato de cada palavra. É daí que sai a legenda.
- **Remotion** é o programa que monta o vídeo final a partir de uma receita:
  zoom, legenda, gráficos, tudo desenhado por código. O nome da etapa é
  "render" (gerar o vídeo final, o que leva alguns minutos).
- **Fundo verde** (chroma key) é um pano verde atrás da pessoa. O sistema apaga
  o verde e põe qualquer cenário no lugar.
- **Mix** é juntar voz, música e efeitos num volume equilibrado.

Os scripts moram em `.claude/skills/editar-video/scripts/` e em
`<_video>/motor/scripts/`. A pasta `<_video>` é a pasta `_video` ao lado do
projeto (ou a que estiver em `SABINOS_VIDEO` no `.env`). Os arquivos de cada
vídeo ficam em `producao/<slug>/`, onde `<slug>` é o nome inteiro da pasta, no
formato `AAAA-MM-DD-assunto-curto`.

Os scripts do motor rodam sempre por este comando fino, que escolhe sozinho o
programa certo do sistema:

```
node .claude/skills/editar-video/scripts/py.mjs <nome-do-script> <argumentos>
```

Todos os comandos abaixo que começam assim servem para os dois sistemas
(Windows e Mac). Nunca escreva o comando do programa direto.

## Antes de tudo

1. Rode `node .claude/skills/configurar-video/scripts/conferir.mjs`. Ele diz o que
   falta instalar. Saiu com erro, ou qualquer script desta skill saiu com código 3
   falando em `/configurar-video`: pare e diga ao aluno "Falta preparar o seu
   computador para vídeo. Rode `/configurar-video`, que instala tudo com o seu
   sim, e depois volte aqui".
2. Abra `<_video>/maquina.json` e anote dois campos: `whisper` (o modelo de
   escuta, `small` ou `medium`) e `extras3d` (se o computador aguenta o cenário em
   relevo, `true` ou `false`). O 3D só entra com `extras3d: true`. Nesta versão o
   modelo de profundidade que o relevo usa não vem instalado, então o `extras3d`
   sai `false` (o `nota3d` do arquivo explica) e o cenário fica parado.
3. Veja se há vídeos anteriores: abra o `notas.md` mais recente em `producao/` e
   aplique o que estiver marcado "entra no próximo".

## Passo 1: assunto e roteiro (o aluno aprova antes de gravar)

1. Pergunte: "Sobre o que é o vídeo, e o que a pessoa que assiste leva
   embora?". Resposta vaga ("faz aí") vira uma proposta sua, dita em voz alta.
2. **Pasta da `/pauta` primeiro.** A `/pauta` já cria a pasta do post, com
   `brief.md`, `roteiro.md` e `post.md`. Antes de criar qualquer pasta, procure
   uma do mesmo assunto: o aluno diz qual ("é o do moedor da pauta"), ou existe
   `producao/*/roteiro.md` (fora `_molde` e `_pauta`) com a tabela de vídeo
   (`Bloco | Fala (literal) | ...`) sobre o mesmo assunto e sem `.mp4` em `final/`.
   Achou mais de uma: liste todas em ordem de data e pergunte qual. Confirmada,
   essa pasta é o `<slug>`: crie só as pastas `bruto/`, `trab/`, `public/` e
   `final/` que faltarem, sem apagar nem reescrever o `brief.md`, o `roteiro.md`
   e o `post.md` dela, e pule para o item 5.
3. **Sem pasta da `/pauta`**, crie `producao/AAAA-MM-DD-<assunto>/` com as pastas
   `bruto/`, `trab/`, `public/` e `final/` dentro (os comandos dos próximos passos
   gravam nelas), e os arquivos `brief.md` (a ideia) e `roteiro.md` (a fala). Se o
   projeto tem o pacote de mídia social, copie também o molde do post para
   `producao/<slug>/post.md`: o primeiro que existir entre
   `producao/_molde/post.md` e
   `.claude/skills/midia-social/moldes/producao/_molde/post.md`. Ele é preenchido
   no passo 8. Sem nenhum dos dois, o projeto não tem o pacote e o `post.md` sai
   à mão no passo 8.
4. Escreva o roteiro assim:
   - **Primeiro, a mensagem em uma frase**: o que a pessoa leva embora. A
     primeira frase do vídeo promete isso e a última entrega. Vídeo com dois ou
     três destinos (piada, aula e recado) confunde.
   - **Uma frase por linha**, nenhuma com mais de 8 palavras. Frase longa o aluno
     não consegue ler e gravar.
   - **Fale com "você"**, de forma solta, como conversa. Termo técnico só se for
     explicado.
   - **A última frase puxa a seguinte**, e o fecho é uma chamada ligada à promessa
     do vídeo ("se você quer mais dicas assim, me segue" ou, num canal de
     opinião, "comenta aqui o que você acha").
   - O tempo é o que o conteúdo pede. Corte o que dá para tirar sem perder nada.
   - Número, preço e regra de plataforma entram conferidos na fonte, no dia.
   - Se o assunto é saúde, suplemento, emagrecimento ou dinheiro, passe pelo
     "Promessa e regras" de `referencias/checklist-qc.md` antes de mostrar.
   - Escreva `roteiro.md` como tabela com as colunas **Fala**, **Na tela** e
     **Som**. A coluna "Na tela" diz o gráfico ou o recurso de cada frase. As
     ideias por tipo de vídeo (aula, opinião, vlog, receita, anúncio, review e outros):

     Leia agora `.claude/skills/editar-video/referencias/nichos.md` e siga.
5. **Roteiro que veio da `/pauta`.** Ele tem outras colunas:
   `Bloco | Fala (literal) | O que aparece na tela | Duracao`. Leia assim:
   "Fala (literal)" é a **Fala**, "O que aparece na tela" é o **Na tela**, e cada
   bloco é uma linha de fala. "Duracao" é só o alvo de tempo do bloco, nunca corte
   obrigatório: o corte sai da fala gravada (passo 3). Não há coluna **Som**: o
   som se decide no passo 5. Não converta nem reescreva o arquivo, porque foi esse
   texto que o aluno aprovou na `/pauta`; mudança que ele pedir agora entra na
   própria tabela, no formato dela. A seção `## Carrossel` do molde, se sobrou,
   não vale para vídeo.
6. **Gate do roteiro.** Mostre o roteiro e pergunte: "É isso que você vai
   falar? Aprova, ou me diz o que mudar". Nada de gravar, nem de editar, antes do sim.
   No roteiro da `/pauta`, a pergunta é só "É este que você vai gravar, do jeito
   que está?", já que ele foi aprovado lá.

## Passo 2: fundo verde ou cenário próprio

Pergunte, antes de ele gravar:

"Você vai gravar na frente de um cenário seu (sua mesa, sua parede, sua
loja), ou na frente de um pano verde? Com o pano verde eu troco o fundo por
qualquer cenário e ponho gráficos atrás da sua cabeça. Com cenário próprio o vídeo
sai com zoom, palavra grande e cartões. Qual dos dois?"

- **Cenário próprio**: o vídeo é do tipo `videov2`.
- **Fundo verde**: o vídeo é do tipo `camadas`.

Mande o aluno para a receita de gravação: leia e resuma em poucas linhas as regras do jeito
escolhido (luz de frente, celular em pé na altura dos olhos, e para o verde o pano esticado e a distância de 1,5 m).

Leia agora `.claude/skills/editar-video/referencias/receita-gravacao.md` e siga.

**No fundo verde, escolha o cenário agora** (a imagem que vai atrás da pessoa):

Leia agora `.claude/skills/editar-video/referencias/cenario.md` e siga.

Combine a entrega: crie e abra a pasta do bruto com
`node .claude/skills/conectar/scripts/abrir-pasta.mjs producao/<slug>/bruto` e diga ao
aluno: "Abri a pasta `producao/<slug>/bruto/`. Quando gravar, copia o vídeo pra pasta
que abriu e me avisa, e eu continuo daqui. E não arrasta o vídeo pro chat, porque lá
ele fica numa pasta temporária do programa, fora do projeto."

## Passo 3: preparo (tudo grátis, tudo no computador)

Use `<modelo>` igual ao campo `whisper` do `maquina.json`. Os caminhos são
relativos à raiz do projeto.

**3.1 Sincronia.** Celular que perde quadro deixa o áudio escorregar da boca.

Leia agora `.claude/skills/editar-video/referencias/decupagem.md` e siga a seção "Sincronia do bruto (passo 3.1)".

**3.2 Achar as frases.** O script acha os blocos de fala pelo volume e confirma o
texto com o whisper:

```
node .claude/skills/editar-video/scripts/py.mjs blocos.py producao/<slug>/bruto/<arquivo>.mp4 producao/<slug>/trab/blocos.md --modelo <modelo> --nomes marca/nomes.md
```

O `--nomes` passa ao whisper os nomes próprios da marca, e ele erra menos a
grafia. Sem a lista, ou com ela vazia, o script avisa e segue sem ela.

Saiu uma tabela (número, início, fim, duração, texto e marca de cada bloco). Serve para
gravação frase por frase e para gravação corrida: trecho longo se divide sozinho
nas pausas curtas. A coluna marca traz `corta, corta` no bloco em que o aluno
errou e disse a palavra combinada (a regra do corte está no
`referencias/decupagem.md`). Ainda não escolha nada.

**3.2b Assistir o cru.** Antes de cortar, veja o vídeo inteiro como um editor:

```
node .claude/skills/editar-video/scripts/py.mjs assistir-cru.py producao/<slug>/bruto/<arquivo>.mp4 producao/<slug>/trab/blocos.md producao/<slug>/trab/cru
```

Leia `referencias/decupagem.md` e siga o que ele manda: abra as folhas e as
tiras de `trab/cru/`, com o `trab/cru/bordas.md` do lado, e grave
`producao/<slug>/trab/decupagem.md` (assunto, gancho, arco, takes repetidos e a
tabela de cortes, com o corte final de cada trecho).

Opcional e pago, o Gemini no cru (ele ouve o cru e diz que take foi mais bem dito):
siga a seção "Gemini no cru (opcional e pago)" do `referencias/decupagem.md`.

**3.2c Mapa do corte.** Mostre ao aluno, em até 5 linhas: o que fica, o que sai,
se algo mexe no roteiro aprovado e por quê. Pergunte "Posso montar assim?" e só
siga com o sim.

**3.3 Montar a fala.** Junte os trechos `sim` da decupagem, com o corte final de
cada um, na ordem da tabela:

```
node .claude/skills/editar-video/scripts/py.mjs montar-blocos.py producao/<slug>/bruto/<arquivo>.mp4 producao/<slug>/trab/fala-montada.mp4 <ini>:<fim> <ini>:<fim> --decupagem producao/<slug>/trab/decupagem.md
```

Ele recusa sem a decupagem, com trecho fora dela e com trechos que repetiriam
fala: corrija o `decupagem.md` e rode de novo. Ele imprime a duração e os cortes
medidos de verdade. Guarde esses números: são os `cortesSeg` do estilo cenário
próprio. Se ele avisar HDR ou fora de 9:16, abra um quadro e mostre ao aluno.
Ele também grava `trab/emendas.md`, uma linha por emenda: com aviso, siga a
seção "Depois de montar" do `referencias/decupagem.md` antes de seguir.

**3.4 Voz limpa.** Tira ruído e nivela o volume:

```
node .claude/skills/editar-video/scripts/py.mjs tratar-voz.py producao/<slug>/trab/fala-montada.mp4 producao/<slug>/public/voz.wav
```

Se ele avisar que usou o filtro simples no lugar do limpador de ruído, siga: o
limpador de ruído só não foi instalado, e o resultado ainda fica bom.

**3.5 Legenda palavra por palavra.** Transcreva, confira os nomes e depois acerte
o texto contra o que foi falado de verdade (o whisper erra nome próprio):

```
node .claude/skills/editar-video/scripts/py.mjs transcrever.mjs producao/<slug>/public/voz.wav producao/<slug>/public/voz.legendas.json <modelo>
node .claude/skills/editar-video/scripts/py.mjs conferir-nomes.py producao/<slug>/fala.txt --nomes marca/nomes.md
node .claude/skills/editar-video/scripts/py.mjs alinhar.py producao/<slug>/public/voz.legendas.json producao/<slug>/fala.txt producao/<slug>/public/voz.alinhado.json
```

O `fala.txt` é o roteiro como o aluno falou, bloco a bloco (use o texto da
tabela do passo 3.2). O `conferir-nomes.py` acerta sozinho a caixa e o acento de
nome da lista. Saída 4: mostre ao aluno cada linha `confira:`, pergunte qual
grafia vale, corrija o `fala.txt` e só depois alinhe. O `alinhar.py` mantém
exatamente o que está no arquivo: releia ainda a maiúscula no começo da frase e o
nome fora da lista, e ofereça pôr no `marca/nomes.md` o nome que saiu errado.
Confira por amostra que as palavras estão certas.

## Passo 4A: montagem em cenário próprio (`videov2`)

1. Copie `producao/<slug>/trab/fala-montada.mp4` para
   `producao/<slug>/public/pessoa.mp4`.
2. Abra um quadro de cada bloco (com o ffmpeg) e meça onde fica o topo da cabeça.
   Isso decide onde cabe a palavra-chave.
3. As inserções (print, foto ou clipe por cima da fala):

   Leia agora `.claude/skills/editar-video/referencias/insercoes.md` e siga.

   Grave `producao/<slug>/trab/insercoes.md` (onde entra cada uma e de onde vem) e mostre
   ao aluno. Cada inserção aprovada vira um item de `segmentos`. Clipe que entra com o som
   original no meio da fala vira um item de `buracos`, só depois das perguntas de direito
   de `referencias/insercoes.md` respondidas pelo aluno.
4. O `edicao.json`, campo por campo, o zoom e o acabamento:

   Leia agora `.claude/skills/editar-video/referencias/videov2.md` e siga.
   Leia agora `.claude/skills/editar-video/referencias/movimento.md` e siga.
   Leia agora `.claude/skills/editar-video/referencias/acabamento.md` e siga.

   Escreva `producao/<slug>/edicao.json`: os `cortesSeg` do passo 3.3, `escalasSeg`
   (1,0 no bloco com frase atrás da cabeça), `chaves`, `cartoes`, `flashes`, `ondas`,
   `sfx` e, se pedir, `cameraLenta` (a palavra repetida devagar, no máximo uma ou duas
   por vídeo; no bloco com frase atrás da cabeça, `"escala": 1.0` nela). O zoom segue
   o `referencias/movimento.md`. Todo tempo sai da palavra na fala alinhada.
5. Gere as props:

```
node .claude/skills/editar-video/scripts/py.mjs preparar-props.py producao/<slug>/edicao.json producao/<slug>/props.json --public-dir producao/<slug>/public --midia <_video>/midia
```

   Palavra que não existe na fala derruba o comando com o nome dela: corrija o
   `edicao.json`.

## Passo 4B: montagem com fundo verde (`camadas`)

O guia completo está em `referencias/camadas.md`. Os itens 0 a 3 (câmera lenta opcional,
recorte da pessoa, dados da peça e cenário em relevo 3D) têm os comandos lá:

Leia agora `.claude/skills/editar-video/referencias/camadas.md` e siga a seção "Os comandos do passo 4B".

4. **A composição.** Copie
   `.claude/skills/editar-video/motor/exemplos/camadas-exemplo.tsx` para
   `producao/<slug>/composicao.tsx` e troque o que os comentários `TROQUE`
   mandam, seguindo `referencias/camadas.md`. Só você edita esse arquivo.
   Se a chamada "Seguir" ficar, peça a foto de perfil: crie e abra a pasta com
   `node .claude/skills/conectar/scripts/abrir-pasta.mjs producao/<slug>/public`
   e diga ao aluno para copiar a foto pra pasta que abriu com o nome `perfil.jpg`
   (não arrasta pro chat, porque lá ela fica numa pasta temporária do programa, fora
   do projeto). Confira que `producao/<slug>/public/perfil.jpg` existe; sem foto,
   tire a chamada.
5. **Arquivo para o fiscal** (a conferência quadro a quadro).
   Escreva `producao/<slug>/verificar-props.json`:

```json
{ "pessoa": "pessoa.webm", "voz": "voz.wav", "duracaoSeg": <duracaoSeg do dados.json>, "segmentos": [], "sfx": [] }
```

   Se o aluno pediu vídeo sem efeito sonoro, acrescente nesse arquivo
   `"pedidoSemEfeito": "<a frase dele, como ele disse>"`. Só com esse campo o
   fiscal aceita o vídeo inteiro sem efeito (sai um aviso). Sem o pedido, o campo
   não entra, e gráfico sem efeito reprova.

## Passo 5: música e efeitos (o aluno escolhe a música)

Siga `referencias/som.md`. O kit não traz música (licença) e dos efeitos traz só
dois, o `pop` e o `acende`, que ele mesmo gera. O resto da biblioteca é do aluno.

Biblioteca vazia, gerador que falhou ou pedido sem efeito, antes do item 1:

Leia agora `.claude/skills/editar-video/referencias/som.md` e siga a seção "Antes de escolher: biblioteca vazia ou pedido sem efeito".

1. Efeitos: escolha pela coluna "Uso" de `<_video>/midia/biblioteca/sfx/registro.md`.
   Cada gráfico que entra tem um. No cenário próprio vão no `sfx` do
   `edicao.json`; no verde, na lista `SFX` da composição. No cenário próprio, depois
   de pôr os efeitos, gere as props de novo (o mesmo comando do Passo 4A, item 5):
   sem isso o render sai sem os sons.
2. Música: 3 a 5 candidatas de `<_video>/midia/biblioteca/musica/registro.md`
   pelo clima do assunto, uma amostra de 12 segundos de cada uma, e a pergunta
   "Qual número você escolhe?". Sem escolha, o vídeo sai sem música.
3. Sobre licença: se a faixa exigir crédito, guarde o texto para entregar junto.

## Passo 6: render e mix

**Olhada (só cenário próprio).** Antes do render, tire os quadros de olhada:

```
node .claude/skills/editar-video/scripts/olhada.mjs --slug <slug>
```

Ela tira 3 ou 4 quadros parados (plano mais fechado, primeira chave, chave no peito,
cartão) em `producao/<slug>/olhada/`, com a zona segura, o topo da legenda, o rosto
e a caixa da chave desenhados por cima, e escreve o aviso de cada um. Leva 1 a 2 min
pra empacotar o motor e uns 5 s por quadro. Abra cada PNG. Com aviso (chave em cima
do olho, do nariz ou da boca, chave encostando na legenda, rosto fora do quadro),
corrija o `edicao.json`, gere as props de novo e só então renderize. Saiu com
**código 1**: leia a mensagem (mídia faltando, quadro que não saiu ou quadro sem as guias) e rode de novo.

```
node .claude/skills/editar-video/scripts/render.mjs --slug <slug> --tipo <videov2|camadas> --musica biblioteca/musica/<pasta>/<arquivo>.mp3
```

Sem música, tire o `--musica`. O volume padrão (`--musica-db -3 --duck-ratio 2`) fica,
a menos que o aluno peça outro. Antes de rodar, avise: "Agora o computador vai
montar o vídeo. Leva alguns minutos e ele pode ficar lento enquanto isso".

- Saiu com **código 3**: o motor não está pronto. Mande para `/configurar-video`.
- Saiu com **código 1**: leia a mensagem. Ela diz o que fazer (mídia faltando,
  composição com erro, render que falhou). Corrija e rode de novo.
- No cenário próprio o render confere a densidade antes de começar: trecho longo
  sem nada novo na tela, poucas novidades ou pouca coisa por cima da pessoa param
  o render com o segundo e a fala do trecho. Ponha ali uma troca de zoom, uma
  chave, um cartão ou um flash (efeito sonoro sozinho não resolve), gere as props
  de novo e rode. O `--sem-densidade` só vale com o aluno de acordo que o trecho
  fica parado.
- Deu certo: o vídeo está em `producao/<slug>/final/<slug>.mp4`.

O render só mixa se o vídeo for novo (nunca mixa o arquivo velho de outra rodada).

## Passo 7: conferir por medição

```
node .claude/skills/editar-video/scripts/conferir-final.mjs --slug <slug> --tipo <videov2|camadas>
```

Ele mede a zona segura da legenda, o volume geral (-14 LUFS) e, no `videov2`, a sincronia
da boca com a voz, a duração e se a imagem travou. A régua da zona segura:

Leia agora `.claude/skills/editar-video/referencias/zona-segura.md` e siga.

Reprovou: o próprio gate diz o conserto. Corrija, renderize de novo
e confira de novo. **Até 3 voltas.** Na terceira reprovação, mostre a saída ao
aluno e pergunte o que fazer.

**Boca numa janela só.** Quando o resumo diz `REPROVADO em: verificar-video.` e a
única linha debaixo do `FALHOU:` começa com `boca fora da voz em:` com um segundo
só (sem `;` na linha), olhe antes de refazer. Crie `producao/<slug>/quadros/` e tire
o quadro do segundo apontado e o de meio segundo depois:

```
ffmpeg -y -ss <segundo> -i producao/<slug>/final/<slug>.mp4 -frames:v 1 producao/<slug>/quadros/<segundo>.png
```

Abra os dois (ferramenta de leitura de imagem). A medida compara a pessoa e a voz com
o bruto, e quadro parado não mostra boca descolada: o quadro só acha a causa quando
ela aparece na imagem. O gate de boca só diz o segundo e a diferença (imagem de X s
do bruto, voz de Y s), sem conserto escrito. Corte, salto ou imagem travada no segundo
apontado: o corte dali desalinhou imagem e voz; acerte esse corte no 3.3 e o
`cortesSeg` do `edicao.json`, e renderize. Quadro normal: antes de refazer, mostre
ao aluno o segundo e peça pra ele assistir aquele trecho com som. Boca certa pra ele:
siga a conferência pelo `checklist-qc.md` (abaixo) e o passo 8, com o segundo e o ok
dele no status. Boca descolada: meça o bruto pelo 3.1 Sincronia; com diferença maior
que 0,1 s, sincronize e refaça dali. Bruto já dentro de 0,1 s: o deslocamento entrou
na montagem; refaça do 3.3 (a fala e a voz saem do mesmo corte) e renderize.
Olhar e perguntar não contam como volta; volta é renderizar de novo.

Depois olhe quadros do vídeo com a conferência de qualidade:

Leia agora `.claude/skills/editar-video/referencias/checklist-qc.md` e siga.

**No fundo verde, o fiscal** (confere quadro a quadro: respiro de 40 px entre as
camadas, rosto coberto, fala sem legenda, gráfico sem som, quadro preto):

```
node .claude/skills/editar-video/scripts/py.mjs fiscal.py <Composicao> producao/<slug>/final/<slug>.mp4 producao/<slug>/trab/bruto-pad.mp4 producao/<slug>/fiscal --remotion <_video>/motor/node_modules/@remotion/cli/remotion-cli.js --public-dir producao/<slug>/public --props-base producao/<slug>/verificar-props.json --transcrever <_video>/motor/scripts/transcrever.mjs --modelo <modelo> --midia <_video>/midia
```

`<Composicao>` é `Camadas-` seguido do `<slug>` só com as letras, os números e os
hífens dele (a pasta `2026-10-04-fornecedor` vira `Camadas-2026-10-04-fornecedor`). O
resultado sai `APROVADO` ou `REPROVADO`, com `producao/<slug>/fiscal/relatorio.md`
(o segundo, o que houve, o quadro marcado e a etapa que corrige). Reprovou: volte
à etapa que o relatório manda, corrija, renderize e rode o fiscal de novo.
**Até 3 voltas.** Na terceira reprovação, mostre o relatório ao aluno e pergunte
o que fazer. O vídeo só vai ao aluno como pronto depois de aprovado.

O fiscal transcreve o final com o mesmo modelo de escuta do computador: passe
`--modelo <modelo>` (o campo `whisper` do `maquina.json`). Escreva o `<_video>` com o
caminho completo da pasta (o mesmo que o `conferir.mjs` mostra); o fiscal também
transforma caminho relativo em completo antes de rodar o transcritor. Se a
transcrição não sair, o `relatorio.md` traz a mensagem de erro dela: leia antes de
rodar de novo, que o fiscal leva uns 5 minutos.

### Olho final (desligado por padrão)

Um revisor de inteligência artificial (Gemini) assiste o vídeo contra o roteiro e
aponta o que o script não vê. **Custa dinheiro.** Só liga se o aluno pedir, e só
nas camadas:

1. Confira na web, hoje, o preço do Gemini para vídeo (página oficial de preços do
   Google AI) e faça a conta de um vídeo desta duração.
2. Mostre sempre: "O olho final custa cerca de US$ X neste vídeo. Posso ir?". Quem
   confere o limite é o próprio fiscal, antes de chamar o Gemini: com o orçamento do
   mês definido (`_contexto/orcamento.md`, pelo `/configurar-video`), ele vê se o gasto
   cabe no que sobrou do mês; sem orçamento, vale o teto por vez: o campo
   `limite_gasto_usd` do bloco
   `mercado-livre` em `_contexto/mercado-livre.md` (sem o campo, o teto é US$ 4).
   Não coube: o relatório diz
   "olho final pulado" com o motivo, e você repassa. Se parou no teto por vez (regra
   `teto-do-lote`) e o valor mudou desde a pergunta, mostre o novo e peça o "pode ir"
   citando ele ("O olho final passa do seu limite por vez: custa US$ X. Posso ir com
   US$ X?"); com o sim, rode o fiscal de novo com `--acima-do-teto <o valor citado>`
   junto dos itens do passo 3.
   O orçamento do mês não aceita esse jeito: se o que sobrou não cobre, pergunte se
   ele quer subir o orçamento ou seguir sem o olho final.
3. Só com o sim, rode o fiscal de novo com mais estes itens:
   `--roteiro producao/<slug>/roteiro.md --preco-usd <valor em dólar do olho final> --autorizado --video <slug> --ver-video .claude/skills/assistir-video/ver-video.mjs --registrar-custo .claude/skills/configurar-video/scripts/lib/registrar-custo-cli.mjs --liberar-gasto .claude/skills/conectar/scripts/lib/liberar-gasto-cli.mjs`
   Se o valor passa do teto por vez (o `limite_gasto_usd`, ou US$ 4 sem o campo), o
   sim do passo 2 já citou ele: junte `--acima-do-teto <o valor do passo 2>` nesta
   mesma chamada, sem perguntar de novo, que o fiscal leva uns 5 minutos.
   Com a permissão de gasto escrita no `_contexto/autonomia.md`, o passo 2 vira aviso
   e a chamada vai sem o `--autorizado`: o fiscal confere a permissão e, se passou
   por ela, o relatório diz quanto resta; conte ao aluno logo depois quanto gastou.
4. O custo vira uma linha em `dados/custos.jsonl`, sozinho. Se o relatório disser
   que o `ver-video` falhou, pode ter havido cobrança: diga ao aluno para
   conferir no painel do Gemini.
5. Problema "grave" apontado pelo olho final se confere no quadro antes de
   corrigir: tire o quadro do segundo apontado e olhe. O que não procede vai ao
   aluno no status, sem mexer no vídeo.

## Passo 8: o aluno assiste

Guarde a versão: copie `producao/<slug>/final/<slug>.mp4` para
`producao/<slug>/final/<slug>-v1.mp4` antes de qualquer novo render (o render
apaga o anterior). Abra o vídeo para o aluno (no Windows
`node -e "require('child_process').spawn('cmd',['/c','start','',process.argv[1]],{detached:true,stdio:'ignore'}).unref()" "<caminho>"`, pelo Node porque o `cmd /c` direto no terminal Git Bash não faz nada; no Mac `open "<caminho>"`) e diga:

"Pronto, abri o vídeo. Assiste inteiro, até o fim, e me responde: aprova, ou
me diz o que mudar e em que segundo."

Cada pedido de mudança vira uma nova rodada: ajuste, render, conferir, fiscal,
`-v2`. Aprovado, diga onde está o arquivo. Esta skill nunca publica.

**O `post.md` do vídeo aprovado.** É dele que a `/publicar-social` tira a
legenda, e sem ele o vídeo não agenda.

Leia agora `.claude/skills/editar-video/referencias/post.md` e siga.

## Passo 9: aprendizado da peça (obrigatório)

Antes de fechar, escreva em `producao/<slug>/notas.md` uma entrada datada com
três blocos: o que atrasou ou deu retrabalho, o que o aluno pediu para mudar, e o
que entra no próximo vídeo (com o arquivo ou o passo desta skill que muda). Se a
mesma lição aparecer pela segunda vez, registre também no `_contexto/licoes.md` do
projeto e avise o aluno do que mudou.

## Regras que não se negociam

- **Gate humano:** o roteiro se aprova antes de gravar, a música é escolha do
  aluno, o vídeo se aprova no fim, e gasto (imagem por IA, olho final) só com o
  "pode ir" daquele momento, com o preço do dia conferido na web antes, fora a
  permissão de gasto do `_contexto/autonomia.md`, em que o script roda sem o
  `--autorizado` e a IA avisa logo depois quanto gastou.
- **Custo avisado antes.** Todo gasto vira uma linha em `dados/custos.jsonl`.
- **Nada de dado de memória:** preço, regra de plataforma e número do roteiro se
  conferem na fonte, no dia.
- **Pesquisa em qualquer idioma**, principalmente inglês, quando o assunto do
  vídeo pedir pesquisa. A entrega sai em português.
- O aluno não edita código nem roda comando, e o motor fica fechado pra ele.
- Trecho em `referencias/` se lê inteiro no ponto que o ponteiro manda, nunca de
  memória.

## Referências

- `referencias/receita-gravacao.md`: como gravar (cenário próprio e fundo verde).
- `referencias/cenario.md`: a escolha do cenário no fundo verde (passo 2).
- `referencias/decupagem.md`: a sincronia do bruto, assistir o cru, escolher os cortes e o Gemini no cru (passos 3.1 e 3.2b).
- `referencias/camadas.md`: o estilo do fundo verde, passo a passo.
- `referencias/videov2.md`: o `edicao.json` do cenário próprio, campo por campo.
- `referencias/insercoes.md`: imagem por cima da fala (só no passo 4A).
- `referencias/movimento.md`: zoom, corte e abertura.
- `referencias/som.md`: efeitos, música e volume.
- `referencias/acabamento.md`: grão, vinheta e luz.
- `referencias/post.md`: o `post.md` do vídeo aprovado (passo 8).
- `referencias/zona-segura.md`: onde pode haver texto na tela.
- `referencias/checklist-qc.md`: a conferência de qualidade.
- `referencias/nichos.md`: ideias de tela por tipo de vídeo.
