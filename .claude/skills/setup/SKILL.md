---
name: setup
description: >
  Cria o primeiro projeto do SabinOS por entrevista no chat, uma pergunta por vez. Use
  quando o usuário disser "primeiro projeto", "configura o sistema", "vamos começar", na
  primeira mensagem nesta pasta-mãe sem projeto, ou quando ela ainda não tiver nenhuma
  pasta de projeto.
---

# /setup, primeiro projeto

Esta skill roda a partir da pasta-mãe (a raiz do SabinOS, onde este arquivo mora
dentro de `.claude/skills/setup/`). Todo caminho abaixo é relativo a essa raiz,
salvo quando marcado como caminho do projeto ou caminho global.

## Regra de formato das perguntas (obrigatória em toda a entrevista)

Quem responde nunca usou IA a sério. Pergunta seca gera resposta de uma linha, e
resposta de uma linha vira memória inútil. Por isso **toda pergunta feita na
conversa sai em 4 partes**:

1. A pergunta, em linguagem de gente, sem jargão.
2. Uma linha de **por que estou perguntando**, o que a resposta muda no sistema.
3. **Dois ou três exemplos de resposta boa**, curtos, de ramos diferentes.
4. Se a resposta vier vaga, curta ou "não sei", **uma repergunta de acompanhamento**
   antes de seguir. Nunca aceitar resposta oca e passar direto pra próxima.

**Pergunta com resposta de lista sai com botão.** Uma pergunta por vez. Quando a resposta cabe numa lista curta (sim ou não, 2 a 4 caminhos, várias marcadas), usar a ferramenta de pergunta com opções (AskUserQuestion): 1 pergunta por chamada, 2 a 4 opções, cabeçalho de até 12 letras, e o "Other" fica pra quem quer escrever. As opções saem da linha `Opções` da pergunta quando ela existe, senão dos exemplos da parte 3. O porquê (parte 2) vai numa linha antes. Opção clicada conta como resposta completa; a repergunta da parte 4 só vale quando o "Other" vier vago. Quando a pergunta pede um detalhe que a opção não traz (qual conselho ou qual dado sensível, quem faz o quê na equipe), uma pergunta aberta curta logo depois pega esse detalhe, gravado junto da opção. Sem botão (Codex, ou sessão sem a ferramenta), as mesmas opções saem numeradas em texto (1, 2, 3) e a pessoa responde com o número. Pergunta aberta continua aberta, com os exemplos em texto; se for opcional, fecha com "se quiser pular, diz pular".

As 17 perguntas do `RESPONDA-AQUI.txt` já trazem a pergunta, o porquê e os exemplos
prontos, bloco a bloco. Na conversa, usar esse texto direto (partes 1 a 3), só
adaptando pra tom de fala. A parte 4, a repergunta, é montada na hora, dirigida ao
que a resposta deixou faltando.

## Passo 0, a entrevista

Antes de qualquer pergunta, conferir os programas. Leia agora `.claude/skills/setup/referencias/programas.md` e siga.

Abrir `RESPONDA-AQUI.txt` e classificar cada uma das 17 perguntas em três estados:

- **Respondida:** tem conteúdo real embaixo de "Sua resposta:", com detalhe suficiente
  pra usar.
- **Vaga:** tem texto, mas curto, genérico ou do tipo "não sei", "tanto faz", "normal",
  sem profundidade pra virar memória útil.
- **Em branco:** nada escrito embaixo de "Sua resposta:". A hora entre colchetes na linha do rótulo (o carimbo) e a
  linha `Diferencial:` sozinha não contam como resposta.

Resposta gravada a partir de opção clicada conta como Respondida.

Com a classificação em mãos, seguir pelo ramo que cabe:

**Nenhuma respondida:** abrir com este texto exato:

> "Oi! Antes de trabalhar pra você, preciso te conhecer. São 17 perguntas, uma de cada
> vez, e quando der é só clicar numa opção. Vou guardando cada resposta no arquivo RESPONDA-AQUI.txt: se você parar no meio das
> perguntas ou a conversa cair, a gente continua de onde parou. Depois delas, o melhor é
> ir até o fim de uma vez."

Logo depois, antes da primeira pergunta, um botão só, cabeçalho `Outra IA`, com o porquê numa linha antes ("se você
usa, ela pode já saber parte das respostas, e a conversa aqui fica mais curta"): "Você já usa outra IA no dia a dia,
tipo ChatGPT ou Gemini?" [Uso, sim] [Não uso]. Com "Uso, sim", seguir a seção "Respostas de outra IA" de `.claude/skills/setup/referencias/outra-ia.md`; com
"Não uso", seguir direto.

Em seguida, sem perguntar ritmo, fazer as 17 perguntas na ordem dos
blocos (A a F), uma por vez, no formato da regra acima, pulando as marcadas como
(opcional) se a pessoa começar a cansar.

**Alguma respondida:** (a conversa caiu no meio) dizer
"Já tenho X das 17 respostas guardadas, sigo de onde parou.", com o X da linha `respondidas` do
`node _ferramentas/respostas.mjs estado`, que só lê o arquivo, e
seguir. Resposta com `outra IA]` no rótulo, ainda sem `conferida`, se confirma antes de tudo, pela seção "Respostas
de outra IA" de `.claude/skills/setup/referencias/outra-ia.md`. Perguntar primeiro as essenciais vagas ou em branco e a 7 (e a 6, pela ressalva
abaixo), na ordem dos blocos, sem repetir o que já foi respondido bem.
Depois, se faltar alguma não essencial, botão com [Responder agora] [Deixar pra depois]; o
"depois" vai pro `tarefas.md` do projeto (Passo 5), uma linha por pergunta: "me contar aqui
no projeto quando der: <pergunta>". Com 10 ou mais respondidas, sem essencial faltando, com
a 7 respondida e os canais conhecidos (pela 6 ou pela 4), seguir direto pro Passo 1.

Nos dois ramos, gravar cada resposta dentro do próprio `RESPONDA-AQUI.txt`, embaixo do "Sua
resposta:" dela, **na hora, antes da pergunta seguinte**. Resposta de botão se grava pelo
texto da opção, com o que vier no "Other" junto. Nunca acumular pra gravar no fim: a
gravação imediata é o que faz a conversa sobreviver a uma queda no meio das 17 perguntas, e
é por ela que a conversa nova cai no ramo "Alguma respondida" e segue de onde parou; sem
ela, a pessoa perde tudo e recomeça do zero.

Na mesma gravação, a linha do rótulo ganha a hora em que a pessoa respondeu: `Sua resposta: [AAAA-MM-DD HH:MM]`,
tirada da linha `Hora local:` que chega na conversa a cada mensagem e a cada clique de botão. Resposta corrigida troca
a hora pela nova. Sem essa linha (no Codex, ou depois que o projeto existe), o rótulo fica sem hora. O carimbo é só
marca de quando se gravou: nunca vai pros arquivos do projeto, nem pro `bem-vindo.html`.

Essenciais: 1, 3, 4, 8, 9, 11, 12, 14, 15, 16 e 17. As outras seis (2, 5, 6, 7, 10 e 13)
podem ficar pra depois, com duas ressalvas, as duas de botão. A 7
(ramo regulado) é perguntada em uma linha, porque restrição de conselho ou órgão muda o que
toda skill pode escrever. A 6 (canais) decide quais pacotes se oferecem no Passo 4: quando a
resposta da 4 não citou canal nenhum, ela vira um botão direto com as opções dela; quando a
4 já citou, a 6 se grava com o que a 4 disse, sem perguntar de novo.

**O diferencial vem junto da 4.** A 4 que não disse por que o cliente escolhe a pessoa e não o concorrente ganha uma
repergunta só disso, mesmo completa no resto, no formato de 4 partes: "E por que o seu cliente escolhe você e não o
concorrente?", porque sem isso o texto de venda sai genérico, com exemplos como "entrego no mesmo dia na região" ou
"sou a única que faz sem glúten aqui". A resposta se grava numa linha `Diferencial: <texto>` logo abaixo da resposta
da 4, dentro do bloco [4] do `RESPONDA-AQUI.txt`; quando a própria 4 já trouxe o diferencial, a linha se grava do
mesmo jeito, com o trecho dela, sem repergunta. Não sabe ainda: `Diferencial: ainda não sabe`, e a lacuna vai pro
`tarefas.md`. Quem ainda não tem negócio e vai usar o sistema pro trabalho e carreira não recebe essa repergunta;
quem vai abrir um negócio recebe, no futuro: "e o que vai fazer o cliente escolher você e não o concorrente?". Ao
vivo a 4 vem antes da 9: a repergunta sai logo depois da 4, menos quando a própria 4 já disse que não há negócio (aí
ela espera a pergunta curta da 9). Se a 9 mostrar depois que é trabalho e carreira, a linha `Diferencial:` e a lacuna
dela saem.

**Quem ainda não tem negócio.** Logo depois do clique em "Ainda não tenho negócio" na 9, uma pergunta aberta curta
pega o detalhe: "Você quer abrir um negócio, ou vai usar o sistema pro seu trabalho e carreira?". Quando a 4 ou a 9
dizem que ainda não tem negócio, "ainda não" na 4, na 8 e na 11 é resposta completa e conta como Respondida: a gaveta
recebe "ainda não tem" e nada vai pro `tarefas.md` como lacuna.

Com o "Uso, sim" do botão `Outra IA`, ou na retomada com resposta `outra IA]` no rótulo: Leia agora `.claude/skills/setup/referencias/outra-ia.md` e siga.

### Perfil, pela 9 e pela 16

Com a 9 e a 16 respondidas, o perfil sai desta tabela, sem adivinhar:

| Pergunta 9 | Só eu | Eu e mais 1 ou 2 | Equipe de 3 ou mais |
|---|---|---|---|
| Só o meu negócio | solopreneur | solopreneur | empresa |
| Atendo clientes de fora | freelancer | agencia | agencia |
| As duas coisas | freelancer | agencia | agencia |
| Ainda não tenho negócio | pela pergunta curta | pela pergunta curta | pela pergunta curta |

- `solopreneur` vira `criador` quando a 4 diz que o que se vende é conteúdo ou audiência (canal, publi, curso).
- "As duas coisas" com "Só eu" sai `freelancer`, e o resumo do Passo 1 pergunta numa linha qual dos dois pesa mais
  hoje: o próprio negócio troca pra `solopreneur`.
- "Ainda não tenho negócio": quem vai abrir um negócio é `solopreneur`, começando; quem vai usar pro trabalho e
  carreira é `profissional`.
- Resposta da 9 ou da 16 fora das opções (escrita à mão, ou vinda de outra IA): confirmar no botão dela antes de usar a
  tabela.

No resumo do Passo 1 o perfil sai em palavra simples: `solopreneur`, "negócio seu, tocado por você"; `criador`,
"criador de conteúdo"; `freelancer`, "você vendendo serviço pra cliente"; `agencia`, "você e equipe atendendo
clientes"; `empresa`, "empresa com equipe por setor"; `profissional`, "uso pro seu trabalho e carreira". No Passo 5 ele
vira a linha `Perfil: <perfil>` no `## Quem é` do `empresa.md`, com uma dessas seis palavras escrita igual.

## Passo 1, confirmar o entendimento

Resumir em até 8 linhas o que foi entendido: quem é a pessoa, o que o negócio faz,
as principais dores, o foco atual, o quick win esperado e o perfil da tabela do Passo 0,
em palavra simples. Quando parte das respostas veio de outra IA, o resumo diz isso numa linha
e pede pra conferir se ainda vale, porque memória de IA envelhece. Mostrar o resumo e pedir
confirmação antes de seguir para a construção.
Perfil corrigido pela pessoa vira, no `_contexto/licoes.md` do projeto (Passo 5), a linha
`[perfil] tabela deu <perfil>, pessoa corrigiu pra <perfil> (9: <resposta>, 16: <resposta>)`.

Antes de fechar o resumo, checar as perguntas **essenciais** (1, 3, 4, 8, 9, 11, 12,
14, 15, 16 e 17 do `RESPONDA-AQUI.txt`). Toda essencial que ficou vaga ou em branco
recebe uma repergunta dirigida agora, no formato de 4 partes, antes de montar o
resumo. As não essenciais (2, 5, 6, 7, 10, 13) que ficaram vagas ou em branco não
travam o resumo: se a pessoa não completar quando perguntada uma vez, seguir e
anotar a lacuna para o `tarefas.md` do projeto (Passo 5), no mesmo formato: "me contar
aqui no projeto quando der: <pergunta>".

Se a mesma pergunta essencial voltar vaga depois da repergunta, aceitar o que veio,
anotar a lacuna e seguir sem insistir mais uma vez.

A 4 sem a linha `Diferencial:` ganha agora a repergunta do diferencial do Passo 0, também
quando as respostas vieram escritas no arquivo; se o diferencial já está no texto da 4, só
se grava a linha com o trecho dela, e "Ainda não tenho negócio" sem o detalhe
ganha a pergunta curta de lá.

Se a resposta de confirmação vier com correção ou informação nova ("está certo, só
que..."), acusar o recebimento em uma linha, dizendo o que mudou no entendimento, e
só então seguir para o Passo 2. Quem corrige e não recebe resposta sobre a correção
não sabe se foi ouvido, e passa o resto do onboarding na dúvida.

## Passo 2, perguntas que só funcionam em conversa

Cinco interações que não têm como vir prontas de um arquivo, sempre em chat,
mesmo quando as 17 respostas vieram escritas no `RESPONDA-AQUI.txt`:

Leia agora `.claude/skills/setup/referencias/conversa.md` e siga.

## Passo 3, identidade global

Escrever em `~/.claude/CLAUDE.md` (o arquivo de instrução global do usuário, fora
desta pasta-mãe) uma seção demarcada por `<!-- sabinos:inicio -->` e
`<!-- sabinos:fim -->`. Regras exatas:

- **Arquivo não existe:** criar com só essa seção dentro.
- **Existe, sem os marcadores:** adicionar a seção no final do arquivo, sem tocar
  em nada que já está escrito ali. Antes de montar o bloco, ler o arquivo. Regra de
  casa (as quatro abaixo) que já esteja escrita fora dos marcadores não se repete
  dentro: o bloco leva só a linha "regras de casa: já no começo deste arquivo".
  Mostrar o que foi pulado junto com o bloco.
- **Existe, com os marcadores:** substituir só o miolo entre eles, mantendo tudo
  antes e depois.

Esse arquivo entra em toda conversa, de qualquer pasta, antes da primeira palavra
do usuário. O modelo presta mais atenção no começo e no fim do que está na mesa,
e cada linha dele é cobrada em toda mensagem. Por isso o bloco segue quatro regras
de forma, nesta ordem de importância:

- **Só regra.** Quem a pessoa é cabe em duas linhas no topo (nome, como prefere
  ser chamada, o que faz, nível de tecnologia: mais simples pra quem nunca usou
  nada disso, mais direta pra quem já se vira). Se a pessoa deu nome ao
  assistente no Passo 2, uma linha logo abaixo: "Você se chama <nome>: atenda
  por esse nome e use ele quando se apresentar." Pedido de troca depois muda
  só essa linha, entre os marcadores. História, lista de projetos e
  notas de ferramenta não entram: vão pra `~/.claude/contexto/` e o bloco aponta
  pra ela em uma linha, "abrir quando a tarefa pedir". Nunca com `@import`, senão
  volta tudo pra mesa. Listar a pasta antes (criar se não existir). Nomes fixos:
  `historia.md` (quem a pessoa é e de onde vem), `projetos.md` (uma linha por
  projeto) e `ferramentas.md` (notas de ferramenta). Arquivo que já existe só
  recebe acréscimo no fim, debaixo de um título `## SabinOS, <AAAA-MM-DD>`, e nunca
  se reescreve. Mostrar a lista do que vai ser gravado ali junto com o bloco, antes
  de gravar.
- **Nunca copiar a lista de skills ou comandos.** O Claude Code já injeta, em
  toda conversa, o nome e a descrição de cada skill instalada. Cópia manual paga
  duas vezes e envelhece.
- **As regras de casa no topo, e repetidas em uma linha no rodapé.** São quatro:
  pesquisa mundial (buscar em qualquer idioma, principalmente inglês, entregar em
  português); economia de conversa (processo fechado, conversa nova); chave de
  API só no `.env`, nunca no chat nem em outro arquivo, e senha de site também vai
  no `.env`, que a IA lê pra fazer o login e nunca mostra no chat, menos no Mercado
  Livre, onde o login é sempre da pessoa; e gate humano
  (nada que gasta dinheiro roda sem o "pode ir" da pessoa naquele momento, fora da
  permissão escrita de cada projeto). No rodapé, a mesma regra do gate já na forma curta, "naquele momento,
  fora da permissão escrita" (sem o "de cada projeto"), pra o `/atualizar-kit` achar "permissão
  escrita" ali e não propor troca de uma linha recém-gravada. Depois delas, o tom
  de escrita resumido em poucas linhas.
- **Curto.** Meta: menos de 900 tokens, uns 3.500 caracteres. Regra que vale só
  pra um projeto não entra aqui; vai pro `AGENTS.md` daquele projeto. Cada regra
  mora na camada mais alta em que é verdade, e só lá. Exceção de propósito: as
  quatro regras de casa se repetem no `AGENTS.md` do projeto e no da pasta-mãe,
  porque o projeto precisa valer sozinho no Codex e em outra máquina, que não
  leem este arquivo.

Mostrar o bloco inteiro para o usuário antes de gravar, com o tamanho em
caracteres (`node _ferramentas/medir-mesa.mjs` mede depois de gravado).

## Passo 4, descoberta de skills

Antes de escolher as skills, fazer as ofertas de pacote do Passo 5, na ordem em que
aparecem lá: Anúncio pago, Venda em marketplace, Vídeo, Mídia social, Loja, Extrato do banco e Criar app.
Aqui só se pergunta e se anota a resposta; a cópia continua no Passo 5. A escolha das 3 a
6 skills considera o que entrou: com o pacote de mídia social aceito, `publicar-instagram`
e `roteiro-post` da biblioteca ficam fora (o pacote já posta, e a `/pauta` faz roteiro e
carrossel em `producao/`), senão ficam duas rotas pro mesmo trabalho.

O perfil principal já saiu da tabela do Passo 0, confirmado no Passo 1: `agencia` (múltiplos
clientes com processo de entrega), `freelancer` (solo, vende serviço), `solopreneur`
(negócio próprio, produto ou audiência), `criador` (conteúdo e canal), `empresa`
(equipe organizada por setor), `profissional` (produtividade pessoal e carreira).

Antes de buscar fora, consultar a biblioteca local em `_modelo/templates/skills/`:
o que já existe pronto ali cobre boa parte dos casos comuns.

Sem internet, ou com o `npx` falhando: anotar no `tarefas.md` do projeto "buscar
skills prontas com o /find-skills", dizer isso em uma linha e seguir só com a
biblioteca local; nunca pular o passo calado.

Depois, rodar a skill `find-skills` com termos do negócio da pessoa, em português
**e** em inglês (exemplo: para uma clínica de estética facial, buscar tanto
"estética facial" quanto "aesthetics clinic"; para agendamento, tanto "agendamento
de horário" quanto "appointment scheduling"). Repetir com os termos das dores
(pergunta 11), das entregas (pergunta 12) e do quick win (pergunta 17).

Política obrigatória diante de qualquer skill de terceiro encontrada:

> "Skill de terceiro nunca se instala às cegas: ler o conteúdo da skill encontrada,
> aproveitar só o que serve e gerar uma skill própria adaptada ao negócio do
> usuário, dentro do projeto. O que não existir em lugar nenhum, criar do zero.
> Cada skill criada é curta, tem frontmatter name/description e segue o formato de
> 4 partes quando pergunta algo."

Meta: entre 3 e 6 skills ativadas no projeto novo, escolhidas pela dor (pergunta
11), pelas entregas (pergunta 12) e pelo quick win (pergunta 17).
O pacote de marketplace, quando entra, conta como um bloco só (o de vídeo e o de mídia social também) e fica fora dessa
conta. Menos é mais: skill que a pessoa não vai usar nos primeiros 30 dias fica
de fora.

Quando a pergunta 7 apontou conselho, órgão ou dado sensível (o que vai pra `## Regra do ramo` do `empresa.md`), reler cada skill
gerada procurando exemplo que contradiga o próprio limite que ela declara (um
exemplo de "monte minha dieta" numa skill que proíbe montar plano alimentar, e
assim por diante). O exemplo é o que o modelo imita na hora do uso, então exemplo
e limite que brigam entre si viram a regra sendo furada exatamente no caso
regulado.

## Passo 5, criar o projeto por cópia seletiva

Tudo daqui pra frente acontece de uma vez, depois que os passos 0 a 4 já
resolveram todas as respostas. Não gerar arquivo por arquivo durante a entrevista.

### Consentimento do auto-sync (antes de copiar `settings.json`)

Explicar em uma frase e perguntar:

> "Esse sistema salva o trabalho sozinho num backup na nuvem (GitHub) ao fim de
> cada resposta, pra você nunca perder nada. Quer deixar ligado? Se ainda não tem
> GitHub configurado, o /syncar te guia nisso depois."

Guardar a escolha para aplicar na cópia do `settings.json` abaixo.

### Quanto eu posso fazer sozinho? (logo depois do auto-sync)

Pergunta de botão, cabeçalho `Sozinho`, fora do `RESPONDA-AQUI.txt`. O porquê numa linha
antes: "Pergunto pra saber quando eu paro pra te consultar e quando eu sigo. Dá pra mudar
quando quiser, é só falar."

> "Quanto eu posso fazer sozinho?"

Opções, nesta ordem, com o Colaborativo como padrão:

1. **Consultivo:** te pergunto tudo, até escolha de gosto (cor, título, qual das opções).
2. **Colaborativo (padrão):** pergunto o que muda o trabalho e sigo no resto. Gastar,
   publicar e mandar mensagem pra fora eu sempre te pergunto antes.
3. **Delegado:** o colaborativo, e o gasto pequeno com IA paga (imagem, vídeo) eu faço
   sozinho até um limite que você diz, e te aviso logo depois quanto foi. Essa permissão
   fica escrita no `_contexto/autonomia.md` e só liga depois que você disser o valor.
4. **Executivo:** o delegado, e escolha de gosto eu faço sem parar pra perguntar e te digo
   qual foi.

Em todo modo, o que gasta dinheiro (verba de anúncio, tráfego pago, crédito avulso) segue
com o seu "pode ir". Resposta fora das opções ou "não sei" fica no
Colaborativo. Guardar a escolha para o `preferencias.md` (Passo 5, "O que copiar").

O limite do gasto sozinho entra só pelo passo do orçamento do mês do `/configurar-video`,
porque a permissão de gasto só vale com o orçamento do mês definido. No Delegado e no
Executivo, com o pacote de vídeo instalado, uma linha no `tarefas.md`: "dizer até quanto a
IA pode gastar sozinha com IA paga: o `/configurar-video` pergunta no passo do orçamento do
mês". Sem o pacote de vídeo, contar em uma frase que o gasto sozinho liga junto com ele.

### Equipe e computadores (logo depois do quanto posso fazer sozinho)

Perguntar na conversa, no formato de 4 partes:

> "Você toca isso sozinho num computador só, ou tem sócio, equipe ou mais de um
> computador mexendo nesse projeto?
>
> Pergunto porque, com mais de um, cada computador assina o que faz com um nome
> curto, e o backup sabe parar e te avisar quando dois mexerem no mesmo pedaço de arquivo,
> em vez de um apagar o outro.
>
> Tipo: 'só eu, no notebook', 'eu e minha sócia, cada uma no seu', ou 'eu, no
> notebook e no computador da loja'."

Sozinho: o projeto ganha `.origem` com a palavra `dono`, e nada mais muda.

Mais de um: pedir um nome curto pra cada outro computador ou pessoa (uma palavra,
minúscula, só letras sem acento, números ou hífen, tipo `loja`, `ana`, `notebook`); este computador, o principal, continua
`dono`. A gravação desse ramo (`.origem`, `ferramentas.md` e `tarefas.md`) está no item `.origem` do `copiar.md`, na hora de gerar.

Com o auto-sync recusado a pergunta vale igual: o commit feito pelo `/syncar`
também assina com a origem.

Leia agora `.claude/skills/setup/referencias/pacote-trafego.md` e siga.

Só quando a pergunta 4 ou a 6 do questionário cita marketplace, Mercado Livre,
Shopee, Amazon ou Magalu, ou a pessoa diz que quer começar a vender online.
Leia agora `.claude/skills/setup/referencias/pacote-marketplace.md` e siga.

Leia agora `.claude/skills/setup/referencias/pacote-video.md` e siga.
Leia agora `.claude/skills/setup/referencias/pacote-video-produto.md` e siga.

Quando a pergunta 4 ou a 6 do questionário cita Instagram, TikTok, YouTube, rede social, post ou vídeo, ou
quando o pacote de marketplace acabou de entrar.
Leia agora `.claude/skills/setup/referencias/pacote-midia-social.md` e siga.

Quando a pergunta 4, 6, 11, 14 ou 17 do questionário cita venda direta ao cliente: WhatsApp, encomenda, Pix, sinal,
cardápio, loja física, delivery ou "vendo pelo Instagram".
Leia agora `.claude/skills/setup/referencias/pacote-loja.md` e siga.

Quando a pergunta 4 ou a do regime (no bloco da loja) mostra que o negócio tem CNPJ, ou a 11 ou a 17
cita banco, extrato, saldo, fluxo de caixa ou fechar o mês.
Leia agora `.claude/skills/setup/referencias/pacote-extrato.md` e siga.

Quando a pergunta 4 ou a 6 do questionário cita app, aplicativo, sistema, plataforma,
SaaS, site com login ou "quero vender assinatura de um programa".
Leia agora `.claude/skills/setup/referencias/pacote-criar-app.md` e siga.

### Nome da pasta

Kebab case do nome do negócio ou projeto, **sem acento nem caractere especial**
(ex: "Doce Vida Confeitaria" vira `doce-vida-confeitaria/`, "Açaí do Zé" vira
`acai-do-ze/`). Acento em nome de pasta cria conflito de normalização entre Mac e
Windows no git, e o backup passa a ver o mesmo arquivo como dois. Se já existir
uma pasta com esse nome na raiz, avisar e perguntar outro nome antes de seguir.

Hora de gerar. Leia agora `.claude/skills/setup/referencias/copiar.md` e siga.
Depois da cópia, a ponte. Leia agora `.claude/skills/setup/referencias/ponte-codex.md` e siga.

## Passo 6, conferência de limpeza

Listar a pasta do projeto criada e checar, um a um:

- Nenhuma pasta vazia sem função (pasta vazia só se justifica se algo vai cair
  nela em breve, como `dados/`).
- Nenhuma skill copiada que não foi ativada de propósito.
- Nenhum arquivo de template sobrando (`templates/perfis/`, `templates/skills/`
  não deveriam existir dentro do projeto).

Mostrar a estrutura final da pasta em árvore, cabendo numa tela só, pro usuário
ver de uma olhada o que foi criado.

### Lista final de skills, em linguagem simples

Depois da árvore, entregar em prosa, sem jargão técnico: "Esses comandos ficaram
prontos pro seu negócio", seguido de uma linha por skill ativada dizendo o que ela
faz na prática (não o nome do arquivo nem termo técnico), cobrindo tanto as skills
base quanto as escolhidas ou criadas no Passo 4.
O pacote de marketplace entra como uma linha só: "/mercado-livre, a sua esteira
de marketplace, do produto novo ao anúncio publicado".
O de vídeo e o de mídia social, quando entram, também: "/configurar-video, que
prepara o vídeo (depois /editar-video)" e "/midia-social, os
seus posts da semana, agendados e medidos".
O pacote criar app, quando entra, também: "/app-estudar, o começo do seu app (ele diz
qual é o próximo passo ao terminar cada etapa)".

## Passo 7, registrar e encerrar

1. Adicionar a pasta do projeto no `.gitignore` da pasta-mãe, uma linha só (ex:
   `loja-de-bolos/`).
   Nota: no `.gitignore` fechado (o de hoje, que começa com `*`) essa linha é
   redundante e inofensiva, porque a pasta de projeto já fica fora; ela segura
   o `.gitignore` antigo, aberto, de quem veio de versão anterior à 4.4.
2. Semear `_contexto/agora.md` do projeto:
   - **Onde paramos:** "Sistema recém-criado pelo SabinOS."
   - **Pendências:** fica vazia (só entra o que espera alguém de fora: fornecedor,
     cliente, contador, plataforma).

   E, no topo do `tarefas.md`, nesta ordem: "Abrir esta pasta no VS Code ou no app do Claude
   e rodar /iniciar", "/conectar pra ligar as
   ferramentas", "/mapear pra criar mais comandos" e, enquanto o projeto não tem
   GitHub ligado (o normal no primeiro dia, com ou sem auto-sync), "/syncar pra ligar
   o backup no GitHub". Essa linha é o lembrete único que a regra 5 do `AGENTS.md` pede.
3. Registrar o projeto em `~/.claude/contexto/projetos.md` (criar a pasta e o
   arquivo se não existirem): uma linha com nome, pasta e o que o projeto faz, sem
   apagar as linhas que já estavam lá. Mostrar a linha antes de gravar.
4. Registrar a versão do SabinOS no projeto. Da pasta-mãe, rodar
   `node _ferramentas/atualizar-projeto.mjs plano <pasta-do-projeto>` e depois
   `node _ferramentas/atualizar-projeto.mjs aplicar <pasta-do-projeto> --registro`. Tudo sai
   "igual" e nada é trocado: o que fica é o recibo `.sabinos/instalado.json` e o
   motor guardado, que deixam o `/atualizar-sabinos` saber, na versão seguinte,
   o que veio do SabinOS e o que é da pessoa. A saída do `aplicar` pode trazer
   a linha que começa com `Historico do app:` (o prazo de 14 dias de conversas guardadas
   no app e no VS Code ou terminal deste computador) e a que começa com `Idioma do Claude e do microfone:` (o português do
   microfone do chat, que sem ele ouve em inglês): mostrar essas linhas como vieram. Se a primeira disser
   que o arquivo tem JSON quebrado, o arquivo tem um erro de escrita e nada foi
   gravado: dizer isso em uma frase e seguir, sem consertar sozinho. As linhas `Remote Control ligado`, `Avisos no celular ligados` e `Bypass ligado`
   contam pra que serve e como desligar: mostrar uma vez só, inteiras, como vieram, com qualquer outra linha que sair junto.
5. **Teste de aceite.** Reler do disco, nunca da memória da conversa, o
   `_contexto/empresa.md`, o `_contexto/estrategia.md` e o
   `_contexto/preferencias.md` do projeto, e provar com três fatos tirados deles,
   numa frase só:

   > "Pra conferir que ficou certo: você <quem é e o que faz>, o foco agora é
   > <foco>, e comigo você quer <o jeito>. Bateu?"

   Bateu: seguir. Não bateu: corrigir o arquivo de onde saiu o fato errado,
   anotar no `_contexto/licoes.md` do projeto (entendimento errado corrigido) e
   repetir só o fato corrigido. O teste lê o arquivo porque é ele que o sistema
   vai ler amanhã: fato que ficou só na conversa some.
6. **`bem-vindo.html`.** Leia agora `.claude/skills/setup/referencias/bem-vindo.md` e siga.
7. Mensagem final, ensinando clique a clique, cobrindo Windows e Mac, como abrir a
   pasta nova (VS Code: menu Arquivo, opção Abrir Pasta, ou arrastar a pasta pro
   ícone do VS Code; app do Claude: aba Code, seletor de pasta, com o Worktree da
   linha embaixo da caixa de mensagem desligado). Na fala, só o programa em uso,
   lido pelo shell (`echo "$CLAUDE_CODE_ENTRYPOINT"` no Bash,
   `$env:CLAUDE_CODE_ENTRYPOINT` no PowerShell): `claude-vscode`, só o VS Code;
   começando com `claude-desktop`, só o app; vazio ou outro valor, os dois. Antes de fechar, dizer que a estrutura de hoje é o começo, com
   este texto:

   > "Os comandos de hoje cobrem o que mais pesa agora. A estrutura cresce com o
   > uso: toda vez que você notar que está fazendo algo pela terceira vez, me fala
   > que vira comando, e quando eu errar, eu anoto pra não repetir. Em um mês esse
   > sistema vai estar bem mais parecido com o seu negócio do que está hoje."

   E fechar com a economia de conversa:

   > "Esse processo fechou, abre uma conversa nova já dentro da pasta do projeto."

## Regras gerais

- Gerar tudo do Passo 5 em diante de uma vez só, depois de fechados os Passos 0 a
  4. Nunca criar arquivo por arquivo durante a entrevista. As confirmações do
  Passo 5 (auto-sync, quanto posso fazer sozinho, equipe e computadores, sistema operacional só quando o
  Passo 0 não rodou, e por fim a estrutura de pastas proposta) vêm antes de gerar
  e não contam como quebrar essa regra. Cada uma sai sozinha, no seu bloco, com
  botão. Quando a entrevista já deu a resposta, a opção correspondente vem
  primeiro, com "(sugerido)". O anúncio pago e as ofertas de pacote seguem a ordem
  do Passo 4.
- Depois de gerar, mostrar só o resumo do que foi criado, não o conteúdo de cada
  arquivo linha por linha.
- Resposta vaga ou em branco não essencial, perguntada uma vez e ainda vaga: aceitar
  o que veio, registrar a lacuna em `tarefas.md` e seguir sem virar interrogatório.
- `_modelo/` nunca se edita durante o setup. Tudo que muda por causa de uma
  resposta do usuário vai para dentro da pasta do projeto.
- Erro corrigido, retrabalho ou regra que mudou durante o próprio setup (por
  exemplo, uma resposta que só ficou clara depois de reperguntada, um ajuste
  de rota no meio da entrevista, ou a pessoa corrigindo o resumo do Passo 1,
  que conta como entendimento errado corrigido) vira uma linha datada em
  `_contexto/licoes.md` do projeto, na hora. Setup que termina com o
  `licoes.md` sem nenhuma linha depois de uma correção dessas está incompleto.
- Trecho em `referencias/` se lê inteiro no ponto que o ponteiro manda, nunca de memória.
