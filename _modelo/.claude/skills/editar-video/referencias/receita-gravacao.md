# Receita de gravação

Como o aluno grava a fala antes da edição. Existem dois jeitos. A pergunta que
decide é: "Você vai gravar na frente de um cenário seu, ou na frente de um pano
verde?". O pano verde deixa o sistema trocar o fundo por qualquer cenário
depois, e o vídeo sai no estilo "camadas" (gráficos atrás da cabeça). O cenário
próprio sai no estilo "cenário próprio" (zoom, palavra-chave, cartão, legenda).

O que vale para os dois jeitos vem primeiro. Depois vem o que muda em cada um.

## O que vale para os dois

- **Celular em pé (vertical, 9:16).** É o formato que as redes usam. Gravar
  deitado e cortar depois joga fora metade da imagem.
- **Câmera de trás.** Ela é melhor que a da frente. Se o celular tem a opção,
  grave em 4K a 30 quadros por segundo: sobra imagem para o sistema dar zoom sem
  perder nitidez. Em 1080p também funciona.
- **Altura dos olhos, celular parado.** Use tripé, uma pilha de livros ou
  qualquer apoio firme. Celular na mão treme e o recorte fica ruim.
- **Enquadramento do peito para cima**, cabeça com pouca folga em cima. Fique
  no centro e mantenha as mãos dentro do quadro.
- **Trave o foco e a luz.** Toque e segure no seu rosto na tela do celular até
  aparecer "AE/AF travado" (ou algo parecido). Sem isso a câmera fica
  "respirando": o brilho muda no meio da fala.
- **Voz limpa.** Desligue ventilador e ar-condicionado, feche a janela se tiver
  barulho de rua. Microfone de lapela (aquele de clipe na gola) melhora muito, se
  você tiver. Sem ele, chegue o celular mais perto, sem cobrir a imagem.
- **Teste antes.** Grave 5 segundos falando alto, ouça com fone e olhe a imagem.
  É a checagem mais barata de todas.
- **Fale frase por frase.** Dê 2 segundos de silêncio entre uma frase e outra. Se
  errar, respire, espere 2 segundos e repita a frase do começo, sem parar a
  gravação. O sistema acha esses silêncios e corta o erro. Gravar corrido, sem
  parar entre as frases, também funciona: o sistema acha as pausas curtas entre
  elas. Mas é com o silêncio que o corte sai mais limpo, e errou, repita a frase
  inteira.
- **Errou? Diga "corta, corta".** Logo depois do erro, fale "corta, corta" (as
  duas vezes, pra não confundir com uma fala normal) e repita a frase do começo.
  O sistema acha a palavra e corta o erro junto com ela. O jeito de antes
  (respirar, esperar 2 segundos e repetir) continua valendo.
- **Comece já falando e termine antes de virar o rosto** para ler o roteiro.
  Cabeça virando ou olhar parado no começo e no fim das frases denuncia que é
  leitura.

## Jeito 1: cenário próprio

Para quem grava em casa, no escritório ou na loja, e quer aparecer lá.

- **Fundo sem bagunça.** Uma parede, uma estante arrumada, um canto do
  escritório. Nada que chame mais atenção que você: fio solto, roupa pendurada,
  caixas empilhadas.
- **Luz de frente.** Fique de frente para uma janela, ou ponha uma luminária
  com luz branca ou levemente quente atrás do celular, um pouco acima dos olhos.
  Luz só de cima ou só de trás faz sombra no rosto. Janela atrás de você deixa
  o rosto escuro.
- **Mesmo lugar sempre.** A mesma mesa, o mesmo canto e a mesma luz em todos os
  vídeos fazem o seu perfil ser reconhecido antes de alguém ler o seu nome.
- **Roupa de cor lisa**, que se destaque do fundo.

## Jeito 2: fundo verde

Para quem quer trocar o cenário depois, por uma foto sua ou uma imagem feita
por IA.

- **Pano verde esticado, sem dobra.** Dobra vira sombra, e sombra no verde
  deixa o recorte com falha. Prenda o pano em cima e puxe para baixo, ou use um
  fundo de pano com suporte. Verde bem aberto e uniforme funciona melhor.
- **Fique a 1,5 m ou mais do pano.** Perto demais, o verde reflete na sua pele,
  no ombro e no cabelo (o sistema tira um pouco, mas quanto menos reflexo, melhor).
- **Duas luzes separadas: uma no pano e uma em você.** A luz no pano deve ser
  igual e sem sombra do começo ao fim. A luz em você fica na frente e um pouco ao
  lado, 45 graus, um pouco acima dos olhos, apontando para você e para baixo.
  Ela não deve bater no pano. Um papelão ou pano preto do lado da luz que bate no verde
  ajuda a separar.
- **Nunca luz vinda de trás de você.** Ela desenha uma borda clara no cabelo.
- **Roupa sem verde.** Nada verde, nem verde claro, nem verde-água. A peça
  verde some junto com o fundo e vira um buraco no corpo. Evite também
  brilho forte (colar, óculos com reflexo) e cabelo muito solto sem escova.
- **Pano sem amassado atrás da cabeça.** É onde o sistema corta e onde o
  gráfico vai ficar, então o recorte precisa estar limpo ali.

## Antes de mandar o vídeo

Confira o vídeo no celular: dá para entender a fala com o som baixo? A luz está
igual do começo ao fim? Tem algo atrás de você que não devia estar? Se alguma
resposta for "não", é mais rápido regravar agora do que consertar depois.

O arquivo vai para `producao/<slug>/bruto/`, a pasta que a IA cria e abre com
`node .claude/skills/conectar/scripts/abrir-pasta.mjs producao/<slug>/bruto`. Copie o
vídeo pra pasta que abriu, e lembre: não arrasta pro chat, porque lá ele fica numa
pasta temporária do programa, fora do projeto. Um vídeo gravado, um arquivo.
