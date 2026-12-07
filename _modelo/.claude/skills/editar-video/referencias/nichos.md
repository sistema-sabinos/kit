# Ideias por tipo de vídeo

**Sumário:** Aula ou explicação; Receita ou passo a passo de cozinha; Antes e depois; Notícia ou novidade da plataforma; Opinião ou comentário (criador de YouTube e Shorts); Vlog e dia a dia (criador de YouTube e Shorts); Anúncio de produto; Review ou unboxing de produto; Tutorial de tela (app, planilha, site); Depoimento de cliente; Bastidor e rotina; Lista de dicas.

Ponto de partida pra coluna "Na tela" do roteiro (passo 1) e pra montagem (passo 4).
Cada linha usa só o que o motor já faz: os campos do `edicao.json` no cenário próprio
(`referencias/videov2.md`) e as peças da composição no fundo verde
(`referencias/camadas.md`). Os campos em minúscula (`chaves`, `cartoes`, `flashes`,
`segmentos`, `empurrao`...) são do cenário próprio; as peças com inicial maiúscula
(`BarraCapitulo`, `ChamadaSeguir`, `ClipeJCut`) são do fundo verde, onde o gráfico de
cada frase segue `referencias/camadas.md`. O efeito vai no `sfx` do cenário próprio
ou na lista `SFX` do fundo verde. Ideia que pede recurso fora dessa lista fica de
fora deste vídeo.

Som: o kit gera só o pop e o acende. Whoosh, impacto, glitch e riser vêm da
biblioteca do aluno (`referencias/som.md`); sem eles na pasta, a ideia vale sem o som.
No cenário próprio o render confere a densidade: efeito sonoro sozinho não quebra
trecho parado, e da `ondas` só a entrada conta (a onda mexendo depois não segura o trecho).

Escolha uma ou duas ideias por vídeo, as que casam com a fala do aluno. Frase que
não pede destaque fica sem nada por cima além da legenda.

## Aula ou explicação

- Cada passo da explicação ganha uma `chaves` com a palavra que resume o passo.
- Número que o aluno precisa lembrar vai num `cartoes`, com a unidade numa segunda
  linha que entra meio segundo depois (`aSeg`).
- Troca de tópico leva um `flashes` (cenário próprio), com whoosh no `sfx` se a
  biblioteca do aluno tiver um.
- No fundo verde, a `BarraCapitulo` mostra em que parte da aula a pessoa está.

## Receita ou passo a passo de cozinha

- Ingrediente e medida aparecem num `cartoes` enquanto a pessoa fala deles.
- Foto do prato pronto ou da panela entra em `segmentos` (tipo imagem, tela cheia),
  curta, logo antes do fecho.
- O `empurrao` no fim aproxima devagar quando a pessoa fala do resultado.

## Antes e depois

- Duas fotos em `segmentos`, uma depois da outra, com um `flashes` entre elas: o
  clarão marca a virada.
- A palavra da mudança ("depois", "três semanas") vira `chaves`.
- A foto do depois em tela cheia entra com whoosh, se a biblioteca do aluno tiver
  um; sem ele, o clarão sozinho marca a entrada.

## Notícia ou novidade da plataforma

- Data e regra entram num `cartoes`, conferidas na fonte no dia (regra do passo 1).
- Print da página oficial vai em `segmentos`, com o `zoom` lento no trecho que
  importa.
- Abertura forte: `abertura` com zoom maior e a primeira `chaves` já no segundo 1.

## Opinião ou comentário (criador de YouTube e Shorts)

- A opinião em uma frase abre o vídeo, com a primeira `chaves` nela: quem rola o
  feed decide ali se fica.
- O assunto comentado (manchete, post, trecho de vídeo) entra em `segmentos`, curto,
  com a fonte escrita na tela; a pessoa volta logo pra dar a opinião.
- Cada argumento ganha uma `chaves` com a palavra dele; o mais forte vai por último.
- Fecho com pergunta pra comentar ("e você, concorda?") num `cartoes` com o pop.

## Vlog e dia a dia (criador de YouTube e Shorts)

- Clipes curtos do dia em `segmentos`, com a voz por cima contando o que acontece;
  a pessoa falando pra câmera amarra um clipe no outro.
- O momento-chave do dia vira a primeira `chaves`, já no começo, como promessa.
- Hora ou lugar entram num `cartoes` pequeno, quando ajudam a seguir a história.

## Anúncio de produto

- O nome do produto é a primeira `chaves`; preço e condição vão num `cartoes`.
- Clipe do produto em uso em `segmentos` (tipo vídeo), mais de uma vez se houver.
- Chamada final na palavra de ação ("link", "comenta"), com o pop.
- Promessa de saúde, dinheiro ou corpo passa antes pelo "Promessa e regras" do
  `referencias/checklist-qc.md`.

## Review ou unboxing de produto

- A caixa ainda lacrada abre o vídeo em `segmentos` (tipo vídeo), e a primeira
  `chaves` diz o que vai sair dela.
- Cada peça tirada da caixa ganha uma `chaves` com o nome dela e o pop no `sfx`.
- Acabamento que a câmera do celular não pega de longe (costura, encaixe, botão)
  entra num `segmentos` com `crop` no detalhe e `zoom` lento.
- O veredito fecha num `cartoes` de duas linhas: o ponto forte em cima e o ponto
  fraco embaixo, entrando depois (`aSeg`), com o acende antes da primeira.
- Preço citado no veredito se confere na loja no dia da gravação (regra do passo 1).

## Tutorial de tela (app, planilha, site)

- A gravação de tela é o centro: `segmentos` tipo vídeo em tela cheia, com `crop` no
  pedaço que interessa e `velocidade` 2 nas partes de espera.
- A pessoa volta entre um trecho de tela e outro, pra explicar o próximo clique.
- O nome do botão a apertar vira `chaves` curta.

## Depoimento de cliente

- Pouca coisa por cima: quem fala é o cliente e o rosto dele vende mais que gráfico.
- O resultado em número vai num único `cartoes`, perto do fim.
- Zoom em `escalasSeg` só na frase mais forte, pra marcar ela.
- O print da mensagem do cliente entra em `segmentos` tipo imagem, com a pessoa
  lendo o trecho em voz alta.

## Bastidor e rotina

- Clipes curtos do dia em `segmentos` (cenário próprio), com a voz por cima contando
  o que acontece.
- Clipe de outra pessoa ou de outra câmera entra pelo `ClipeJCut` (fundo verde).
- Fecho com a `ChamadaSeguir` (fundo verde; precisa da foto de perfil, passo 4B).

## Lista de dicas

- Cada dica abre com o número numa `chaves` ("1", "2", "3") e o pop.
- A dica mais importante fica por último, com `importante` ligado no `sfx` dela.
