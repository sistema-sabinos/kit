---
name: carrossel
description: >
  Cria carrosséis completos pra Instagram e TikTok com a identidade visual do usuário, do
  texto ao PNG. Use quando o usuário mencionar "carrossel", "carousel",
  "slides instagram", "slides tiktok", "faz um carrossel", ou pedir pra transformar um
  tema em carrossel.
---

# /carrossel, Criação de Carrossel

## Setup (primeira vez)

Antes de criar qualquer carrossel, checar 5 coisas. Se tudo estiver OK, pular direto pro workflow. Se faltar algo, resolver na hora de forma conversacional.

### 1. Design guide

Ler o guia visual da marca (linha "a marca" do Mapa no `AGENTS.md`; pasta de projeto com `marca/` própria usa a dela). Se os campos estiverem vazios (template padrão):

> "Pra criar o carrossel com a sua cara, preciso de algumas coisas. Me conta:
> 1. Qual a cor principal da sua marca? (hex tipo #FF5C35, ou descreve: "azul escuro", "laranja quente")
> 2. Tem preferência de fonte? (Se não, eu escolho uma que combine com o seu negócio)
> 3. Tem logo? Se sim, joga o arquivo na pasta `marca/` e me diz o nome"

Com as respostas, preencher a parte de identidade do guia visual da marca (logo, cores, fontes). O visual dos slides se escolhe no passo 2. A partir da cor principal, gerar variações claras e escuras pra usar nos slides (uma versão mais clara pro destaque sutil, uma mais escura pra fundos). Escolher um fundo escuro e um fundo claro que combinem com o tom da cor (cores quentes pedem fundos mais aconchegantes, cores frias pedem fundos mais neutros).

Se o usuário disser "não sei" ou "escolhe pra mim": propor uma cor principal e um par de fontes que combinem com o negócio (lido no `_contexto/empresa.md`), mostrar e só gravar no guia visual da marca com o ok. Sem o ok, seguir com visual limpo e neutro, sem inventar marca.

### 2. Estilo de design dos slides

Ler `references/design-carrossel.md`. Se o arquivo contiver a linha `<!-- estilo: pendente -->`, significa que o usuário ainda não escolheu o estilo. Perguntar:

> "Como você quer o visual dos slides?
> 1. **Minimalista:** limpo, muito espaço em branco, layouts simples. Elegante e clean
> 2. **Elaborado:** texturas, composições ousadas, layouts variados. Impactante e marcante no feed
> 3. **Tweet:** simula um tweet/post do Twitter. Fundo branco, foto de perfil e @handle no topo, texto grande embaixo. Ultra-limpo e familiar"

Conforme a resposta, **substituir o conteúdo inteiro** de `references/design-carrossel.md` pelo conteúdo do arquivo de estilo escolhido:
- Minimalista: copiar conteúdo de `references/design-minimalista.md`
- Elaborado: copiar conteúdo de `references/design-elaborado.md`
- Tweet: copiar conteúdo de `references/design-tweet.md`

Se `design-carrossel.md` NÃO contiver `<!-- estilo: pendente -->`, o estilo já foi escolhido. Não perguntar de novo.

Se escolher **tweet**, perguntar também:
> "Pra o estilo tweet, preciso de algumas coisas:
> 1. Seu nome (como quer que apareça no slide)
> 2. Seu @ do Instagram
> 3. Uma foto de perfil: abro a pasta `marca/` pra você, e você copia a foto pra lá com o nome `foto-perfil.jpg` (não arrasta pro chat). Se não tiver agora, uso as iniciais do seu nome
> 4. A sua conta do Instagram é verificada, com o selo azul ao lado do nome? (sim/não) Se for, ponho o selo no slide também"

Pra foto de perfil, criar e abrir a pasta com `node .claude/skills/conectar/scripts/abrir-pasta.mjs marca` antes de mandar a pergunta.

Salvar essas informações na seção `## Perfil do autor` do guia visual da marca pra não perguntar de novo:
```markdown
## Perfil do autor
- **Nome:** [nome]
- **Handle:** @[handle]
- **Foto:** marca/foto-perfil.jpg (ou "iniciais" se não tiver)
- **Badge verificado:** sim (conta verificada) ou não
```

Se o design guide já tiver a seção "Perfil do autor" preenchida, não perguntar de novo. Exceção: badge com `sim` sem "conta verificada" do lado veio da pergunta antiga. Confirmar uma vez se a conta tem o selo e gravar a resposta, porque selo em conta sem ele engana quem lê.

Se o usuário não souber ou não tiver preferência, usar **elaborado** como padrão.

O usuário pode trocar depois a qualquer momento: "muda o estilo do carrossel pra tweet" e o Claude copia o outro arquivo.

### 3. Tom de voz

Ler a voz da marca (Mapa do `AGENTS.md`) e as proibições de escrita do `_contexto/preferencias.md`. Se a voz da marca estiver vazia:

> "Como você prefere que eu escreva os textos dos slides?
> - Informal e direto (papo de colega)?
> - Profissional mas acessível?
> - Técnico e denso?
> E tem algo que te incomoda em texto de IA? (ex: travessões, emojis, frases curtas demais)"

Salvar na voz da marca. O que incomoda em texto de IA vai pras proibições de escrita do `_contexto/preferencias.md`.

### 4. Contexto do negócio

Ler `_contexto/empresa.md`. Se ainda tiver `<!-- NOT CONFIGURED -->` ou a seção "Quem é" estiver no texto entre colchetes do molde, perguntar ali mesmo, uma pergunta por mensagem, no formato de 4 partes da casa (pergunta simples, por que pergunto, exemplos, repergunta se vier vago):

> "O que você vende ou faz, e pra quem?
>
> Pergunto porque carrossel que fala com todo mundo não prende ninguém: o texto precisa da dor de quem compra de você.
>
> Tipo: 'vendo moedor de café manual pra quem toma café em casa', ou 'faço consultoria de Mercado Livre pra loja pequena'."

Se vier vago ("vendo de tudo"), reperguntar uma vez pedindo o produto que mais vende e quem mais compra. Com a resposta, preencher as seções "Quem é" e "Como o negócio funciona" de `_contexto/empresa.md` e tirar a linha `<!-- NOT CONFIGURED -->`. O resto do arquivo fica como está.

### 5. Playwright

Conferir se `.claude/skills/midia-social/node_modules/playwright` existe; senão, `npm install --prefix .claude/skills/midia-social` (o mesmo da seção Chrome dedicado da `/midia-social`). Ele desenha os slides no Google Chrome do computador, sem baixar outro navegador.

---

## Dependências

- **Identidade visual:** o guia visual da marca (preenchido no setup ou antes)
- **Regras de design:** `references/design-carrossel.md` (dentro desta skill)
- **Contexto:** `_contexto/empresa.md`
- **Tom de voz:** a voz da marca, com as proibições de escrita do `_contexto/preferencias.md`
- **Render dos slides:** o `slides.mjs` da `/midia-social`
- **Imagem por IA (opcional):** a escada da `/gerar-imagens`, quando o projeto tem, com o estilo da seção `## Imagens geradas` do guia visual da marca

## Input

O usuário fornece:
- Tema, ideia, texto livre, link ou arquivo de referência
- Imagens (opcional): a foto entra por `producao/<slug>/imagens/`, criada e aberta com `node .claude/skills/conectar/scripts/abrir-pasta.mjs producao/<slug>/imagens`; o aluno copia a foto pra pasta que abriu e não arrasta pro chat. Foto colada no chat: copiar na hora pra `producao/<slug>/imagens/` e conferir que o arquivo existe lá, porque o programa guarda a colada numa pasta temporária que some. Sem o caminho da foto colada, pedir pra pôr na pasta. Sem foto, criar design visual sem foto
- Número do episódio ou série (se aplicável)

## Onde o post mora

Cada carrossel é uma pasta `producao/<slug>/`, com `<slug>` no formato `AAAA-MM-DD-assunto-curto` (data de hoje, assunto em minúsculas, sem acento, com hífen). É a mesma pasta que a `/publicar-social` lê pra agendar:

- `final/slide-01.png`, `final/slide-02.png`...: os slides prontos, em 4:5, e nada mais nessa pasta (no máximo 20 slides, o teto do Instagram; o TikTok leva até 10, então carrossel de 11 a 20 vai só pro Instagram, com um aviso de uma linha, e nenhum slide é cortado).
- Slide em vídeo, só no Instagram: o carrossel mistura imagem e vídeo no Instagram. Recurso novo, ainda em teste pela Buffer: avisar a pessoa disso numa frase, e se a Buffer ou o Instagram recusar o post, refazer com aquele slide em imagem. O vídeo entra na sequência com o mesmo nome dos outros, em mp4 (`final/slide-03.mp4` no lugar do `slide-03.png`), na mesma proporção do primeiro slide (4:5, 1080x1350), porque o Instagram corta todos pela do primeiro, e com até 60 s. Ele vem pronto da pessoa, já em 4:5: o carrossel não grava vídeo. O corte da `/cortar-video` sai em pé (9:16) e a `/publicar-social` recusa essa mistura: ele vai sozinho, como Reel, e aquele slide do carrossel fica em imagem. Com vídeo, o carrossel não vai pro TikTok, e a `/publicar-social` diz isso numa linha.
- `final-916/`: a versão em pé pro TikTok, se pedida, com o mesmo número de slides.
- `post.md`: a legenda, no formato do molde da mídia social.
- `roteiro.md`, `imagens/` e `html/`: o texto aprovado, as fotos e os HTMLs dos slides.

**Pasta que veio da `/pauta`.** Antes de criar uma pasta nova, olhar `producao/*/roteiro.md` (fora `_molde` e `_pauta`) atrás de uma pasta do mesmo assunto com a tabela `## Carrossel` preenchida. Achando uma ou mais, listar em ordem de data e perguntar qual é. Confirmada, usar essa pasta: o texto dos slides parte da tabela do `roteiro.md` (já aprovado no Gate 2 da `/pauta`), e o `post.md` que ela escreveu fica, só revisado. Sem pasta da `/pauta`, criar `producao/<slug>/`.

**Molde do `post.md`.** Usar o primeiro que existir: `producao/_molde/post.md` ou `.claude/skills/midia-social/moldes/producao/_molde/post.md`.

---

## Workflow em 3 Fases

### Fase 1, Texto

1. Ler a voz da marca e as proibições de escrita do `_contexto/preferencias.md` pra calibrar tom
2. Ler `_contexto/empresa.md` pra entender contexto e público
3. Se o input for um link, buscar o conteúdo com os fallbacks corretos:
   - **Links normais (artigos, blogs, docs):** tentar WebFetch direto. Se falhar ou retornar pouco conteúdo, usar Jina Reader: prefixar a URL com `https://r.jina.ai/` (ex: `https://r.jina.ai/https://exemplo.com/artigo`)
   - **Links do X/Twitter (x.com ou twitter.com):** substituir o domínio por `api.fxtwitter.com` e usar WebFetch (ex: `https://x.com/user/status/123` vira `https://api.fxtwitter.com/user/status/123`). Funciona também pra `x.com/i/status/ID`. Retorna texto, mídia e links do tweet sem precisar de login
   - **Links do Instagram:** WebFetch não funciona. Avisar o usuário pra copiar o texto do post e colar direto
   - **Links de YouTube:** usar a `/transcribe`, que tenta antes a legenda pronta, de graça. Se ela falhar, tentar WebFetch na página
4. **Se o usuário mencionar algo que você não conhece ou não tem certeza do que é** (nome de produto, ferramenta, evento, pessoa, termo técnico): pesquisar antes de escrever. Usar WebSearch, WebFetch ou qualquer ferramenta disponível. Nunca chutar, corrigir o usuário ou assumir que ele errou. Se ele citou uma ferramenta ou termo que você não conhece, vai atrás pra descobrir o que é. O usuário sabe do que tá falando, você é que pode não saber
5. Definir o ângulo do carrossel: educacional, oportunidade, contrário, provocativo ou inspiracional

6. **Briefing rápido**, perguntar ao usuário (numa mensagem só):
   > "Antes de escrever, me confirma:
   > - Quantos slides? (padrão: 6 a 9; até 20 no Instagram, e acima de 10 o TikTok fica fora)
   > - Algum slide em vídeo? (só no Instagram; você me passa ele pronto, até 60 s, no formato dos slides, 1080 por 1350. Vídeo gravado em pé no celular vai num post só dele, como Reel)
   > - Vai querer imagem na capa ou dentro dos slides? Se sim, quantas imagens você tem?
   >   - Se tiver imagens: abro a pasta `producao/<slug>/imagens/` pra você; copia as fotos pra ela e me diz os nomes (não arrasta pro chat)
   >   - Se não tiver: faço um design visual que funciona bem sem foto
   >   - Se quiser, posso gerar imagens por IA (ver seção Geração de Imagens abaixo)
   > - CTA do último slide? (ex: 'segue pra mais', 'link na bio', 'comenta X')
   > - Tipo: dica prática, tendência, opinião forte, bastidores, ou outro?"

   Se o usuário responder tudo junto ("faz sobre X com 8 slides"), não ficar perguntando mais. Usar bom senso pros campos que faltaram.

   Se o usuário fornecer imagens, criar a pasta `producao/<slug>/imagens/` e confirmar que as imagens estão lá antes de seguir.

7. **Planejar a espinha dorsal do carrossel e mostrar pro usuário.** Montar e apresentar:

   > **Espinha dorsal do carrossel:**
   >
   > **Ângulo:** [a opinião/tese do usuário sobre o assunto. Se ele disse "quero falar que X tá matando Y", esse é o ângulo. Nunca diluir]
   >
   > **Tensão central:** [a fricção, contradição ou dado surpreendente]
   >
   > **Mecanismo:** [por que isso acontece, a causa real]
   >
   > **Provas:** [2-3 evidências concretas]
   >
   > **Virada:** [o que muda pra quem tá lendo]
   >
   > **5 opções de capa:**
   > A: [título] / [subtítulo]
   > B: [título] / [subtítulo]
   > C: [título] / [subtítulo]
   > D: [título] / [subtítulo]
   > E: [título] / [subtítulo]
   >
   > Qual capa você prefere? E a narrativa tá no caminho certo ou quer ajustar algo?

   **CHECKPOINT 1:** Esperar o usuário escolher a capa e aprovar a direção narrativa. Se ele quiser mudar o ângulo, ajustar a espinha dorsal antes de escrever. Só avançar quando a narrativa estiver alinhada.

   Cada opção de capa deve ter título (max 8 palavras) + subtítulo próprio. Nunca o mesmo subtítulo pra todas. Precisa criar tensão ou curiosidade. Nunca descritivo ("5 dicas de X"), sempre com ângulo ("por que X não funciona como você pensa").

8. **Escrever os slides com base na espinha dorsal e capa aprovadas.** Seguir o arco narrativo:

   **Slide 1 (Capa):** usar a capa escolhida no checkpoint 1.

   **Slide 2 (Hook):** Abre com um fato, dado ou situação que cria tensão. Contextualiza o problema e faz a pessoa querer entender o porquê. O slide termina preparando o terreno pro próximo (a pessoa precisa passar pro próximo pra resolver a tensão, sem precisar de "swipe pra ver mais").

   **Slides 3-4 (Mecanismo):** Explica POR QUE isso acontece, indo além do "o que" pra mostrar o motor por trás. Dados concretos aqui: número + fonte + ano. Se não tiver dado, usar um exemplo real e específico (nome de empresa, produto, caso). Nunca genérico.

   **Do slide 5 ao antepenúltimo (Provas e aprofundamento):** Um ponto por slide, cada um aprofundando um aspecto diferente. Cada slide deve adicionar uma camada nova, não repetir o anterior com palavras diferentes. Se um slide apresenta um dado, o seguinte contradiz ou expande, e o outro conecta com a realidade do leitor. Num carrossel de 6 essa faixa não existe e as provas entram junto do mecanismo, nos slides 3 e 4.

   **Penúltimo (Virada e item salvável):** Aqui o carrossel muda de tom: em vez de resumir o que foi dito, traz uma virada genuína, tipo "e o que isso significa pra quem tá lendo?" ou "o que muda a partir de agora?". Conexão prática e específica, não genérica.

   **Slide final (CTA):** Chamada pra ação + menção ao canal/marca. Curto. O CTA precisa ter uma frase-ponte que conecta o conteúdo do carrossel com a ação (não um "segue pra mais" solto).

**Regras de construção do texto:**
- Cada slide é um parágrafo de reportagem, em frases corridas. 2-4 frases que fluem com conectivos naturais (porque, só que, por isso, enquanto, mas, então, aí)
- Artigos sempre presentes: "um mercado", "a marca", "os dados". Nunca cortar artigo pra economizar espaço
- Cada frase deve funcionar lida em voz alta. Se soar robótico, reescrever
- Preferir 2 frases curtas com ponto a 1 frase longa com vírgula. Ritmo é mais importante que economia
- Cada slide termina preparando o terreno pro próximo. A passagem entre slides deve ser inevitável pela tensão narrativa, não por aviso ("continue no próximo")
- Dentro de cada slide, o texto é um bloco coeso. Entre slides, há curiosity gap
- Toda afirmação factual precisa de especificidade: dado + fonte + ano. "O mercado cresceu 34% em 2024 (Statista)" em vez de "o mercado cresceu muito"
- Se não tiver dado verificável, não inventar. Melhor uma opinião forte e honesta do que um número falso

**Teste de qualidade (rodar mentalmente antes de entregar):**
- **Teste da leitura em voz alta:** cada slide soa como alguém falando ou como texto gerado por IA?
- **Teste da substituição:** se trocar o tema por outro qualquer e o texto ainda funcionar, tá genérico demais. Reescrever com especificidade
- **Teste da promessa:** o que o hook prometeu foi entregue antes do CTA?
- **Teste do "e daí?":** cada slide responde "e daí?" do anterior. Se um slide não avança a narrativa, cortar

**Padrões proibidos:**
- Sem estruturas binárias: "não é X, é Y" ou "X diminui, Y acelera" (parece IA)
- Sem cacoetes: "e isso muda tudo", "no fim das contas", "a pergunta que fica", "de forma X", "cada vez mais", "em um mundo onde", "é preciso", "simplesmente", "basicamente"
- Sem jargão corporativo: "ecossistema", "mindset", "sinergia", "potencializar", "alavancagem", "disruptivo"
- Sem aberturas genéricas: "hoje vamos falar sobre", "neste carrossel você vai", "muitas pessoas perguntam"
- Sem fechamentos fracos: "continue no próximo", "swipe pra ver mais", "não para por aí"
- Sem CTA cordial: "espero que tenha gostado", "se esse conteúdo te ajudou", "não esqueça de seguir"
- Sem travessões, nem na legenda, a menos que o preferencias.md diga o contrário
- Se soar como template, redação de vestibular ou post genérico de Instagram: reescrever do zero

9. Gerar legenda Instagram:
   - Gancho nos primeiros 125 caracteres (é o que aparece antes do "...mais")
   - 2-3 parágrafos curtos de desenvolvimento
   - CTA no final
   - 3 a 5 hashtags relevantes (o Instagram limita a 5 por post)

10. Mostrar o texto completo de todos os slides + legenda no chat (não só salvar no arquivo)

11. Salvar o texto dos slides em `producao/<slug>/roteiro.md` (numa pasta que veio da `/pauta`, atualizar a coluna "Texto (literal)" da tabela `## Carrossel`). A legenda vai no `post.md`: copiar o molde (seção "Onde o post mora") pra `producao/<slug>/post.md`, trocar o título, pôr a legenda inteira (gancho, desenvolvimento, CTA e hashtags) no lugar do texto entre `<` e `>` da seção `## Legenda`, e apagar as seções `## YouTube titulo` e `## YouTube descricao`, que carrossel não usa (o YouTube só recebe vídeo). A linha `ia:` fica `ia: sim` se algum slide usar imagem gerada por IA, senão `ia: nao`. Nenhum texto entre `<` e `>` pode sobrar na legenda: o agendador recusa o post enquanto houver.

**CHECKPOINT 2:** Mostrar o texto completo + legenda. Esperar o usuário aprovar ou pedir ajustes antes de seguir pra Fase 2. Se pedir pra mudar um slide, ajustar só aquele.

---

### Fase 2, Visual (HTMLs + PNGs)

1. Ler o guia visual da marca pra identidade visual (cores, fontes, logo)
2. Ler `references/design-carrossel.md` pra regras de design (layouts, ritmo, imagens, elementos fixos)
3. Criar HTMLs seguindo as regras do arquivo de design. Enfeite que passa da borda de propósito (número gigante, marca d'água) leva `data-sangra` no elemento dele, como em `<div class="fundo" data-sangra>04</div>`; frase que a pessoa tem de ler nunca leva. Texto e número que a pessoa lê vão escritos no elemento, fora do `content` do CSS, da numeração automática do `<ol>` e de bloco com `clip-path`: o passo 5 não mede esses três
4. Salvar HTMLs em `producao/<slug>/html/`
5. Renderizar, com o PNG direto em `final/` (1080x1350). **Slide 1 primeiro**, e mostrar pro usuário:
   ```bash
   node .claude/skills/midia-social/scripts/slides.mjs --pasta producao/<slug> --so 01
   ```

**CHECKPOINT:** Mostrar slide 1 renderizado. Se aprovado, renderizar os demais com o mesmo comando sem `--so`. Se pedir ajuste, editar o HTML e re-renderizar só aquele slide (`--so NN`). Mais de 20 HTMLs em `html/`: o script não grava nada, porque o Instagram aceita no máximo 20. De 11 a 20, grava todos e avisa numa linha que o TikTok fica fora. Slide em vídeo não tem HTML: o número dele fica sem `slide-NN.html`, e o mp4 entra direto em `final/` com esse número.

**Slide reprovado.** O script mede o texto antes da foto. Se uma frase passa da borda, ou um bloco de dentro corta ela, o slide sai como `REPROVADO`, com a frase e a borda, e fica sem PNG (o antigo é apagado). Os outros são gravados. Arrumar o HTML com letra menor, quebra de linha ou bloco mais alto, e renderizar de novo com `--so NN`. Se só couber com menos texto, propor a frase mais curta e esperar o ok, porque o texto já foi aprovado. O carrossel só fecha, e só vai pra `/publicar-social`, com todos os slides em `final/`.

Os PNGs ficam em `producao/<slug>/final/`, com nome `slide-01.png`, `slide-02.png`... (dois dígitos, é por esse nome que o agendador acha e ordena os slides).

> **Dica:** se o usuário não gostar do visual, separar o que é da marca do que é do formato. Cor, fonte e logo mudam no guia visual da marca (linha "a marca" do Mapa no `AGENTS.md`), e valem pra todo conteúdo. Layout, ritmo e elementos do carrossel mudam em `references/design-carrossel.md`: pode editar direto ou pedir "muda a regra X no design do carrossel".

---

### Fase 3, Versão TikTok (opcional)

Só vale pra carrossel de até 10 slides e sem vídeo (o teto do TikTok; acima disso, pular esta fase e dizer o porquê numa linha). Após finalizar o Instagram, perguntar:
> "Quer a versão TikTok também? (1080x1920, formato vertical)"

Se sim:
- Adaptar os HTMLs: height 1920px no slide e no `html,body`, aumentar padding, ajustar espaçamento
- **Bottom safe zone:** deixar 484px livres embaixo (UI do TikTok sobrepõe; é a mesma folga de baixo que o sistema usa no vídeo em pé, o nível duro da régua de zona segura)
- Salvar os HTMLs em `producao/<slug>/html-916/` e renderizar (1080x1920):
  ```bash
  node .claude/skills/midia-social/scripts/slides.mjs --pasta producao/<slug> --916
  ```
- Os PNGs ficam em `producao/<slug>/final-916/`, com o mesmo número de slides do `final/`

---

## Output final

```
producao/<AAAA-MM-DD-assunto>/
  post.md                   <- legenda (formato do molde da mídia social)
  roteiro.md                <- texto aprovado dos slides
  imagens/                  <- fotos do usuário ou geradas (se houver)
  html/                     <- slide-01.html, slide-02.html...
  final/                    <- slide-01.png, slide-02.png (ou .mp4)... e só isso
  html-916/, final-916/     <- versão TikTok (se pedida)
```

Fechar dizendo onde está a pasta e como sai pro ar: "Pra agendar no Instagram e no TikTok, chama a `/publicar-social` com essa pasta e o horário."

## Geração de imagens (opcional)

Se o usuário quiser imagens mas não tiver nenhuma, oferecer gerar por IA, pela mesma escada da `/gerar-imagens`: o Codex do plano primeiro, o Gemini com o custo avisado antes, e sem IA quando nenhum dos dois está ligado.

### A escada da /gerar-imagens

1. **Tem a `/gerar-imagens`?** Ela é de outro pacote. Se o pacote dela está no projeto, existe o `.claude/skills/gerar-imagens/scripts/motor.mjs`. Sem ele, seguir sem IA (as fotos da pessoa ou o design sem foto) e dizer numa linha: "A imagem por IA vem da `/gerar-imagens`, que este projeto ainda não tem; ela entra pelo `/atualizar-sabinos`, no componente `gerar-imagens`."
2. **Degrau**, quando o pacote da `/gerar-imagens` está no projeto: rodar `node .claude/skills/gerar-imagens/scripts/motor.mjs`. Ele diz o degrau: `codex` (Codex logado com a conta do ChatGPT, sem cobrança por imagem dentro da cota do plano), `gemini` (chave do Gemini no `.env`, pago por imagem) ou `zero-ia` (sem IA: as fotos da pessoa ou o design sem foto, custo zero).
3. **Estilo da marca.** Ler a seção `## Imagens geradas` do guia visual da marca. Com a linha `Estilo:` preenchida, ela entra na descrição de toda imagem. Vazia, só com o exemplo entre parênteses ou sem a seção: calibrar uma vez, antes da primeira imagem: 3 amostras curtas do mesmo tema em estilos diferentes (ex.: foto realista com luz natural; ilustração chapada nas cores da marca; foto com fundo de cor sólida). Elas entram como 3 imagens na conta do passo 4 e só são geradas no passo 5, depois do custo dito (e do "pode ir", no Gemini), numa lista própria, antes das imagens do carrossel. Mostrar as três e gravar o estilo da escolhida como `- **Estilo:** <estilo>` na seção (sem a seção, criar antes de `## Observações adicionais`); as imagens do carrossel saem depois, já com ele. Depois disso, todo carrossel lê a linha, sem calibrar de novo; a pessoa troca quando quiser, pedindo outro estilo.
4. **Custo antes.** Degrau `codex`: dizer quantas imagens vão, dentro da cota do plano, e rodar. Com `codex_credito_avulso: sim` no `_contexto/ferramentas.md`, passar do limite do plano gasta os créditos avulsos do Codex, e o lote espera o "pode ir" desta rodada. Degrau `gemini`: conferir na web, hoje, o preço por imagem do modelo de imagem do Gemini (página oficial de preços do Google AI), mostrar a conta (número de imagens vezes o preço do dia) e esperar o "pode ir". Sem ele, nada é gerado e o carrossel segue sem IA.
5. **Gerar**, quando o pacote da `/gerar-imagens` está no projeto, numa chamada só por lista. Gravar `producao/<slug>/imagens/cenas.json` como uma lista JSON, um item por imagem: `[{ "out": "producao/<slug>/imagens/foto-01.png", "descricao": "<o que a imagem mostra>, <o estilo da seção Imagens geradas>" }]` (o script recusa objeto solto ou um objeto por linha), e rodar, quando o pacote da `/gerar-imagens` está no projeto:
   `node .claude/skills/gerar-imagens/scripts/gerar-cenario.mjs --degrau codex --cenas producao/<slug>/imagens/cenas.json --uso carrossel`
   Gemini, só depois do "pode ir": `--degrau gemini --preco-usd <preço do dia> --contexto "<slug>, carrossel" --autorizado --uso carrossel`. O script confere o orçamento e grava o custo no `dados/custos.jsonl` sozinho. Saída 3 falando de `limite_gasto_usd`: o lote passou do teto por vez; pedir o "pode ir" citando o valor e rodar de novo com `--acima-do-teto <o valor citado>`. Codex com saída 1 e `cota_estourada: true`: as que faltaram vão pro Gemini só com o "pode ir" dele; sem, seguem sem IA.
6. **Mostrar** cada imagem pro usuário aprovar antes de usar no slide. A imagem sai em 4:5 e sem texto: o texto do slide entra no HTML.

### Outro gerador pago (chave de outro serviço)

Se o usuário já tiver chave de outro serviço pago de imagem (OpenAI, Stability AI, Replicate ou outro, com a chave no `.env`) e preferir ele à escada acima, dá pra usar, nesta ordem e sem pular passo:

1. **Preço do dia.** Abrir a página oficial de preços do serviço, hoje, e anotar o preço por imagem no tamanho que vai ser pedido. Preço de imagem por IA muda de um mês pro outro: nunca dizer de memória.
2. **Avisar o custo antes.** Mostrar a conta: "São N imagens a US$ X cada, total US$ Y, pelo preço de hoje na página do <serviço>. Pode ir?"
3. **Esperar o "pode ir".** Sem ele, nada é gerado.
4. **Conferir o orçamento do mês** antes de gerar:
   ```bash
   node .claude/skills/conectar/scripts/lib/liberar-gasto-cli.mjs --usd <total em dólar> --autorizado --contexto "<slug>, carrossel"
   ```
   Se o total passa do teto por vez (o `limite_gasto_usd` do `_contexto/mercado-livre.md`, ou US$ 4 sem esse arquivo ou sem o campo), o "pode ir" do passo 2 já citou o valor: junte `--acima-do-teto <o total do passo 2>` nesta mesma chamada, sem perguntar de novo. O orçamento do mês não aceita esse jeito.
   Código 3: nada é gerado, e a pessoa ouve o motivo do campo `parou`, com as palavras dele. Código 0: gerar.
5. **Registrar o gasto** em `dados/custos.jsonl`, uma linha por rodada, no contrato `{em, servico, usd, contexto}`, com a `reserva` que a liberação devolveu (sem `reserva` na resposta, sem o `--reserva`). O registrador do pacote faz isso:
   ```bash
   node .claude/skills/midia-social/scripts/lib/custos.mjs --servico "<serviço> (carrossel)" --usd <total em dólar> --contexto "<slug>, N imagens" --area imagem --reserva <reserva>
   ```

Imagem gerada por IA no slide deixa o `post.md` com `ia: sim`.

---

## Regras

- Texto aprovado na Fase 1 não muda na Fase 2 (visual fiel ao texto)
- Se o setup já foi feito antes, não repetir as perguntas. Ir direto pro workflow
- Se faltar algo no meio do caminho (ex: Playwright não instalado), resolver na hora sem travar
- Cor, fonte e logo são da marca: mudam no guia visual da marca (linha "a marca" do Mapa no `AGENTS.md`). Layout, ritmo e elementos do formato carrossel mudam em `references/design-carrossel.md`
