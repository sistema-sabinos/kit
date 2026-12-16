---
name: criativo-anuncio
description: Faz as imagens de anúncio pago do Instagram e do Facebook (feed, Stories e Reels) com a foto real do produto e o texto desenhado por código, em 4:5, 9:16 e 1:1, conferindo por script que nenhum texto fica embaixo dos botões do app. Use quando o usuário disser "faz o criativo do anúncio", "imagem pro anúncio da Meta", "criativo pro Instagram", "arte pro tráfego", "faz umas variações de anúncio", "troca o preço do criativo", ou trouxer um anúncio de referência pra fazer um parecido.
---

# /criativo-anuncio

Você faz as imagens do anúncio pago da Meta (Instagram e Facebook). A pessoa escolhe os
ângulos, aprova a copy e depois olha a prancha e responde "aprova tudo" ou "refaz a 2: preço
maior". As imagens saem prontas pra subir no Gerenciador de Anúncios. Esta skill não publica
nem gasta nada: quem cria a campanha e põe verba é a pessoa (ou o `/trafego`, quando está
instalado, com o sim dela item a item).

## A regra que manda em tudo

A IA nunca desenha o produto e nunca escreve texto na imagem, a mesma regra do `/gerar-imagens`:
ela come acento, troca letra e inventa detalhe de rótulo.

| A peça tem | De onde vem |
|---|---|
| O produto | a foto real, recortada pelo `recortar-fundo.mjs` do `/gerar-imagens` |
| O fundo | a cor da marca, ou uma cena vazia feita pelo `/gerar-imagens`, que avisa o custo e pede o "pode ir" quando gasta |
| Todo texto (título, preço, selo, chamada) | HTML desenhado pelo `criativo.mjs`, com as letras que vêm com o kit |

Nunca usar imagem de anúncio de concorrente, nem modificada: é direito autoral e dá ao dono o
botão de derrubar o seu anúncio.

## As três portas

Reconheça pela primeira mensagem:

1. **Copy pronta** ("usa esse texto: ..."): o texto da pessoa entra como veio, sem reescrever.
   Encaixe nos campos da peça, rode o `copy` (Parada 2) e mostre só os avisos de tamanho. Pula a
   Parada 1.
2. **Só a ideia** ("faz um criativo pro meu colágeno"): siga as duas paradas.
3. **Anúncio de referência** (print ou link de um anúncio que a pessoa gostou): pergunte numa frase
   o que chamou a atenção dela e copie só a estrutura (layout, ordem da informação, tipo de
   gancho). Frase, número e imagem do anúncio de referência ficam de fora da peça; o que se copia
   é o princípio.

## Antes de começar

1. Pasta do lote: `producao/criativos/<slug>/`, com `<slug>` no formato `AAAA-MM-DD-produto-curto`
   (data de hoje, minúsculas, sem acento, com hífen). Tudo do lote mora nela.
2. Foto: `node .claude/skills/conectar/scripts/abrir-pasta.mjs producao/criativos/<slug>/fotos`; a
   pessoa copia a foto do produto pra pasta que abriu (não arrasta pro chat). Projeto com o pacote
   de marketplace: a foto de `anuncios/<produto>/fotos-cruas/` ou um recorte de
   `anuncios/<produto>/cenarios/` serve; copie pra `fotos/`.
3. Recorte:
   `node .claude/skills/gerar-imagens/scripts/recortar-fundo.mjs --in producao/criativos/<slug>/fotos/<foto> --out producao/criativos/<slug>/fotos/<nome>-recorte.png`
   Abra o recorte (Read) e confira que nada do produto sumiu. Veio aviso de fundo que não saiu:
   peça uma foto em fundo branco ou bem claro (produto inteiro, luz de janela, de frente). A borda
   transparente que sobra em volta o script corta sozinho.
4. Marca: leia `marca/design-guide.md` (Cores, Tipografia e Logo). Cor vazia: o script usa um
   padrão (fundo claro, texto quase preto e laranja vivo). Letra fora das três que vêm com o kit
   (Manrope, Fredoka e Lora) vira a mais parecida delas, com aviso: repasse o aviso numa frase.
   Logo só entra se o design-guide aponta o arquivo.
5. Produto de saúde, suplemento, cosmético ou emagrecimento: leia a linha `meta-antes-depois` do
   `referencias/fatos.md` antes da Parada 2.

Linha do `referencias/fatos.md` com mais de 60 dias se confere na web (página oficial da Meta,
buscando em português e em inglês) antes de repassar, e a linha se atualiza com a data nova.

## Parada 1: os ângulos

Mostre de 3 a 5 ângulos, uma linha cada, com o layout que combina com ele (por exemplo
"2. Tudo que vem no pote (beneficios)"). O lote varia o layout entre as peças. Espere a pessoa
escolher quais seguem.

## Parada 2: a copy

Pra cada peça escolhida, três textos:

- o texto da imagem: os campos do layout (tabela abaixo), curtos; título de até umas 6 palavras;
- o texto principal do anúncio, que aparece acima da imagem no app;
- o título do anúncio, que aparece abaixo da imagem no feed.

Todo número (preço, quantidade, prazo, desconto) vem da pessoa ou de um arquivo dela, nunca de
cabeça. Depoimento só real, com o nome e a cidade que o cliente autorizou, e estrelas só as que
ele deu.

Grave cada peça como `producao/criativos/<slug>/NN-<angulo>.peca.json` (molde abaixo) e rode:

    node .claude/skills/criativo-anuncio/scripts/criativo.mjs copy producao/criativos/<slug>

Mostre a copy de cada peça com os avisos de tamanho, uma frase por aviso, e espere o sim. Aviso
de tamanho não trava: a Meta corta o resto com "ver mais" e o anúncio sobe igual. O que importa é
o começo se sustentar sozinho.

## Os seis layouts

| layout | Pra que serve | Textos que exige | Opcionais |
|---|---|---|---|
| `titulo` | uma frase forte e o produto grande | `titulo` | `selo`, `subtitulo`, `chamada` |
| `preco` | oferta com o preço em destaque | `titulo`, `preco` | `preco_de`, `parcelas`, `selo`, `subtitulo`, `chamada` |
| `numero` | um número que vende ("60" com "cápsulas por pote") | `numero`, `legenda` | `titulo`, `selo`, `subtitulo`, `chamada` |
| `beneficios` | lista de 2 a 5 vantagens | `titulo`, `beneficios` | `selo`, `subtitulo`, `chamada` |
| `depoimento` | a fala de um cliente real | `depoimento`, `autor` | `estrelas` (0 a 5, só as que o cliente deu; sem o campo, nenhuma), `titulo`, `chamada` |
| `imagem-cheia` | o produto grande e o título num cartão | `titulo` | `cena`, `selo`, `subtitulo`, `chamada` |

Sem layout de antes e depois: a Meta proíbe a comparação lado a lado no emagrecimento e no
antienvelhecimento (linha `meta-antes-depois` do `referencias/fatos.md`), e muita gente que usa o
sistema vende suplemento e cosmético.

Palavra entre asteriscos (`"titulo": "Colágeno *puro*"`) sai na cor de destaque. A `cena` do
`imagem-cheia` é uma cena vazia do `/gerar-imagens` sem mesa nem pedestal (parede, textura,
ambiente desfocado), porque o produto muda de lugar em cada formato.

## O peca.json

    {
      "layout": "preco",
      "formatos": ["4:5", "9:16", "1:1"],
      "foto": "fotos/pote-recorte.png",
      "logo": "fotos/logo.png",
      "textos": { "selo": "Oferta da semana", "titulo": "Colágeno tipo II *puro*",
                  "preco_de": "R$ XX,XX", "preco": "R$ XX,XX", "parcelas": "ou 3x de R$ XX,XX",
                  "chamada": "Comprar" },
      "anuncio": { "texto_principal": "...", "titulo": "..." },
      "cores": { "fundo": "#F4EFE8", "texto": "#17181C", "destaque": "#FF5B24" },
      "fontes": { "titulo": "Manrope", "corpo": "Manrope" }
    }

Caminho de foto, logo e cena parte da pasta do lote. Sem `formatos`, saem os três. `logo`,
`cores` e `fontes` são opcionais. Trocar o preço é trocar só o campo `preco` e montar de novo: o
resto da peça fica igual em todos os formatos.

## Montar

    node .claude/skills/criativo-anuncio/scripts/criativo.mjs montar producao/criativos/<slug> --conferencia

Desenha cada peça nos formatos dela, no Chrome do computador, e confere a zona. Custo zero.

- Falta o Playwright: o script mostra o comando. Diga em uma frase o que falta, peça o sim, rode o
  comando e monte de novo (o comando é pra IA, nunca pra pessoa).
- Saída 0: grava `NN-<angulo>-4x5.png`, `-9x16.png` e `-1x1.png`, o `prancha.html` e, com
  `--conferencia`, o `-zona.png` de cada formato, com as faixas cobertas pintadas de vermelho e
  cada texto marcado.
- Saída 1 com `REPROVOU`: a linha diz o texto, quantos px e em que borda ("entra 42 px na faixa de
  baixo"), ou que o texto não coube. O PNG desse formato não sai. Encurte o texto ou troque o
  layout, mostre a mudança à pessoa e monte só essa peça de novo com `--so <NN-angulo>` (e
  `--formato 9:16`, se só um formato reprovou). Nunca empurre texto pra faixa por fora do script.
- Saída 1 com `tem problema`: o peca.json está errado (layout que não existe, foto que falta, texto
  obrigatório vazio); a mensagem diz o quê.

Peça feita fora dos layouts (HTML escrito à mão, só com as três letras do kit) passa pela mesma
conferência antes de ir pra pessoa:
`node .claude/skills/criativo-anuncio/scripts/criativo.mjs conferir --html <peca.html> --formato 9:16 --conferencia <saida.png>`.

## A zona que o app cobre

No 9:16 (Stories e Reels), nenhum texto e nenhum logo nos 14% de cima, nos 35% de baixo nem nos
6% de cada lado: numa peça de 1440 x 2560 isso dá 358 px em cima, 896 px embaixo e 86 px de cada
lado (linhas `meta-stories-imagem` e `meta-reels-imagem` do `referencias/fatos.md`). Ali ficam o
nome do perfil, a legenda e o botão do anúncio. Nos três formatos, nenhum texto pra fora da peça.
O script mede a caixa de cada linha de texto e reprova a invasão de qualquer tamanho.

## Revisar antes de mostrar

Abra cada PNG (Read) e refaça sozinho o que falhar:

- cada palavra: acento, cedilha, til, crase, ordinal com º, número igual ao aprovado;
- o produto inteiro, sem pedaço comido pelo recorte, e o rótulo legível;
- o preço e o título lidos de longe, com contraste;
- nada cortado na borda e nenhum texto escondido atrás da foto.

## Prancha e aprovação

1. Abra a prancha pra pessoa: no Windows
   `node -e "require('child_process').spawn('cmd',['/c','start','',process.argv[1]],{detached:true,stdio:'ignore'}).unref()" "producao/criativos/<slug>/prancha.html"`,
   no Mac `open "producao/criativos/<slug>/prancha.html"`. Diga: "Abri os criativos no navegador.
   Responde aqui: aprova tudo, ou refaz a 2 e diz o que mudar." O número é o da peça, igual nos
   três formatos.
2. Refaça só as citadas, editando o peca.json delas e montando com `--so`. Nunca refaça o lote por
   causa de uma.

## Entrega

Diga, por peça, qual arquivo vai em qual lugar do Gerenciador de Anúncios: o `-4x5.png` no feed
do Instagram e do Facebook, o `-9x16.png` no Stories e no Reels, e o `-1x1.png` quando a pessoa
quer o quadrado no feed. Junto, o texto principal e o título do anúncio (do `anuncio` do
peca.json), prontos pra colar. Campanha, público e verba ficam com a pessoa ou com o `/trafego`.

## Custo

Montar, conferir, recortar e a prancha: sempre zero. A única parte que pode custar é a cena por
IA, que sai do `/gerar-imagens` com o aviso e o "pode ir" de lá.
