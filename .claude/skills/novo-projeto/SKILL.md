---
name: novo-projeto
description: >
  Adiciona um projeto novo ao SabinOS já configurado, aproveitando a identidade que já
  existe. Use quando o usuário disser "adicionar projeto", "quero outro projeto",
  "novo cliente grande que merece pasta própria" ou "vou começar um projeto novo", com
  pelo menos um projeto já criado.
---

# /novo-projeto, adicionar projeto

Esta skill roda a partir da pasta-mãe (a raiz do SabinOS, onde este arquivo
mora dentro de `.claude/skills/novo-projeto/`), igual à `/setup`, mas parte do
princípio de que já existe pelo menos um projeto na casa. Todo caminho abaixo
é relativo a essa raiz, salvo quando marcado como caminho do projeto ou
caminho global. Chamada de dentro de um projeto (regra 13 do `AGENTS.md` do
projeto: o aluno começou ali um projeto que merece pasta própria), a raiz é a
pasta de cima (`..`) e o resto segue igual; no fim, avisar pra abrir a pasta
nova no programa em uso (VS Code: Arquivo > Abrir Pasta; app do Claude: aba
Code, seletor de pasta) e começar um chat novo lá.

## Regra de formato das perguntas (obrigatória em toda a conversa)

Toda pergunta feita ao usuário sai em 4 partes:

1. A pergunta, em linguagem de gente, sem jargão.
2. Uma linha de **por que estou perguntando**, o que a resposta muda no
   projeto.
3. **Dois ou três exemplos de resposta boa**, curtos, de ramos diferentes.
4. Se a resposta vier vaga, curta ou "não sei", **uma repergunta de
   acompanhamento** antes de seguir. Nunca aceitar resposta oca e passar
   direto pra próxima.

**Pergunta com resposta de lista sai com botão.** Uma pergunta por vez. Quando a resposta cabe numa lista curta (sim ou não, 2 a 4 caminhos, várias marcadas), usar a ferramenta de pergunta com opções (AskUserQuestion): 1 pergunta por chamada, 2 a 4 opções, cabeçalho de até 12 letras, e o "Other" fica pra quem quer escrever. As opções saem da linha `Opções` da pergunta quando ela existe, senão dos exemplos da parte 3. O porquê (parte 2) vai numa linha antes. Opção clicada conta como resposta completa; a repergunta da parte 4 só vale quando o "Other" vier vago. Quando a pergunta pede um detalhe que a opção não traz (qual conselho ou qual dado sensível, quem faz o quê na equipe), uma pergunta aberta curta logo depois pega esse detalhe, gravado junto da opção. Sem botão (Codex, ou sessão sem a ferramenta), as mesmas opções saem numeradas em texto (1, 2, 3) e a pessoa responde com o número. Pergunta aberta continua aberta, com os exemplos em texto; se for opcional, fecha com "se quiser pular, diz pular".

## Passo 0, se situar

Antes de tudo, conferir os programas em silêncio, igual ao `/setup`: rodar a
conferência de `.claude/skills/setup/referencias/programas.md` (seção "Conferir os programas",
itens 1 a 4), com os mesmos comandos e textos. Ela pede Node 22 ou mais, e quem
fez o `/setup` numa versão antiga do kit pode estar com um Node velho. `OK`
segue sem falar nada.

Antes de perguntar qualquer coisa, ler o que o sistema já sabe sobre a pessoa
e sobre os projetos que já existem:

1. `~/.claude/CLAUDE.md` (o arquivo de instrução global do usuário, fora
   desta pasta-mãe), a seção entre `<!-- sabinos:inicio -->` e
   `<!-- sabinos:fim -->` gravada pelo `/setup` ou por um `/novo-projeto`
   anterior, e o `~/.claude/contexto/projetos.md`, se existir (uma linha por
   projeto já criado).
2. O `AGENTS.md` (o `CLAUDE.md` de cada projeto é só o ponteiro `@AGENTS.md`,
   o conteúdo real está no `AGENTS.md`), o `_contexto/empresa.md` e o
   `_contexto/preferencias.md` (de onde sai a linha `Modo:` do "Quanto eu posso
   fazer sozinho?") de CADA pasta de projeto que já existe na raiz. Pasta de projeto é a que tem
   `_contexto/` dentro: as que começam com `_` ou com `.` e a `docs/` da
   própria pasta-mãe não são projeto e ficam de fora (a `docs/` vem no kit e
   passa por projeto num filtro só de nome).

Com essas leituras em mãos, confirmar o entendimento em até 3 linhas, citando
o nome real da pessoa e os projetos existentes de verdade, sem inventar nada
que não veio dessas leituras:

> "Pelo que já sei: você é [nome], toca [projeto A, o que é] e [projeto B, o
> que é]. O projeto novo é sobre o quê?"

Se só existir um projeto até agora, ajustar pro singular: "você é [nome] e
toca [projeto A, o que é]. O projeto novo é sobre o quê?"

Se a resposta de confirmação vier com correção ou informação nova ("é isso, só
que..."), acusar o recebimento em uma linha, dizendo o que mudou no entendimento,
antes de seguir.

## Passo 0.5, sala própria ou pasta dentro de um projeto que já existe

Nem todo projeto novo merece um workspace inteiro. Um cliente pequeno de uma
agência, uma campanha, um lançamento, um produto novo da mesma loja cabem numa
subpasta do projeto que já existe, com contexto próprio e sem duplicar skills,
backup e memória. Perguntar antes de qualquer outra coisa, no formato de 4
partes:

> "Isso é um negócio ou uma frente nova que merece uma sala própria, com
> memória, comandos e backup separados? Ou é um cliente, um projeto ou uma
> campanha que vive dentro de [projeto A] e só precisa de uma pasta com o
> contexto dele?
>
> Pergunto porque sala própria custa mais pra montar e pra manter (é um
> workspace inteiro), e pasta dentro fica pronta em dois minutos.
>
> Tipo: 'é outro negócio meu, um brechó, nada a ver com a loja de bolos' vira
> sala própria. 'é um cliente novo da agência' ou 'é a campanha de Natal da
> loja' vira pasta dentro."

Pasta dentro de um projeto, ou modo link (a pasta já existe; ele pula a pergunta acima): Leia agora `.claude/skills/novo-projeto/referencias/rota-leve.md` e siga.

**Rota completa (sala própria).** Seguir do Passo 1 em diante.

## Passo 1, entender o projeto novo

Perguntas no formato de 4 partes de cima, uma por mensagem:

1. "Qual o nome do projeto e o que é?" (por que pergunto: vira o nome da
   pasta e a primeira linha do contexto dele; exemplos: "cliente novo de
   social media, a Padaria Central" / "projeto interno de reorganizar o
   estoque" / "negócio novo de brechó online, ainda começando")
2. "O que vai ser produzido aí dentro?" (por que pergunto: define as
   subpastas e quais skills fazem sentido pro dia a dia dele; exemplos:
   "relatório de campanha toda semana pra esse cliente" / "posts e vídeos pro
   Instagram" / "planilha de estoque e nota fiscal")
3. "Tem prazo ou meta?" (por que pergunto: entra no contexto do projeto pra
   eu cobrar na direção certa; exemplos: "fechar contrato de 6 meses com esse
   cliente" / "sem prazo fixo, é projeto contínuo" / "lançar até o fim do
   ano")
4. "Esse projeto tem regra ou órgão próprio que limita o que pode fazer ou
   dizer?" (por que pergunto: negócio ou cliente regulado tem linha que não
   se cruza em anúncio, texto ou promessa, e isso vira regra fixa que toda
   skill de conteúdo deste projeto respeita; exemplos: "é cliente advogado, a
   OAB proíbe prometer resultado de processo" / "não, é só um brechó, sem
   regra especial" / "vende suplemento, tem regra da ANVISA que proíbe
   alegar cura de qualquer coisa")

A pergunta 4 repete a regra do ramo do `/setup`, agora por
projeto: cada pasta pode ter um ramo, um cliente e uma regra diferente do
projeto principal.

Onde cada resposta mora no projeto novo (resumo de no máximo duas linhas por gaveta):

| Pergunta | Arquivo | Seção |
|---|---|---|
| 1 | `_contexto/empresa.md` | `## Quem é` |
| 2 | `_contexto/empresa.md` | `## Como o negócio funciona` |
| 3 | `_contexto/estrategia.md` | `## Prioridade principal` |
| 4 | `_contexto/empresa.md` | `## Regra do ramo` |

## Passo 2, descoberta de skills

Antes de escolher as skills, fazer as ofertas de pacote do Passo 3, na ordem em que
aparecem lá: Anúncio pago, Venda em marketplace, Vídeo, Mídia social, Loja, Extrato do banco e Criar app.
Aqui só se pergunta e se anota a resposta; a cópia continua no Passo 3. A escolha das 3 a
6 skills considera o que entrou: com o pacote de mídia social aceito, `publicar-instagram`
e `roteiro-post` da biblioteca ficam fora (o pacote já posta, e a `/pauta` faz roteiro e
carrossel em `producao/`), senão ficam duas rotas pro mesmo trabalho.

Perfil do projeto novo: quando o `empresa.md` do projeto irmão tem a linha
`Perfil:` no `## Quem é`, mostrar esse perfil em palavra simples (as do Passo 0
do `/setup`) e perguntar com botão se este projeto é do mesmo tipo. Sem a linha,
ou com um não, detectar a partir das respostas do Passo 1:
`agencia` (múltiplos clientes com processo de entrega), `freelancer` (solo,
vende serviço), `solopreneur` (negócio próprio, produto ou audiência),
`criador` (conteúdo e canal), `empresa` (equipe organizada por setor),
`profissional` (produtividade pessoal e carreira). O perfil escolhido vira a
linha `Perfil: <perfil>` no `## Quem é` do `empresa.md` do projeto novo.

Antes de buscar fora, consultar a biblioteca local em
`_modelo/templates/skills/`: o que já existe pronto ali cobre boa parte dos
casos comuns.

Sem internet, ou com o `npx` falhando: anotar no `tarefas.md` do projeto "buscar
skills prontas com o /find-skills", dizer isso em uma linha e seguir só com a
biblioteca local; nunca pular o passo calado.

Depois, rodar a skill `find-skills` com termos do projeto, em português **e**
em inglês (exemplo: pra um cliente de estética facial, buscar tanto "estética
facial" quanto "aesthetics clinic"; pra um projeto de agendamento, tanto
"agendamento de horário" quanto "appointment scheduling"). Repetir com os
termos do que vai ser produzido (pergunta 2) e da meta (pergunta 3).

Política obrigatória diante de qualquer skill de terceiro encontrada:

> "Skill de terceiro nunca se instala às cegas: ler o conteúdo da skill
> encontrada, aproveitar só o que serve e gerar uma skill própria adaptada ao
> projeto, dentro da pasta dele. O que não existir em lugar nenhum, criar do
> zero. Cada skill criada é curta, tem frontmatter name/description e segue o
> formato de 4 partes quando pergunta algo."

Meta: entre 3 e 6 skills ativadas no projeto novo, escolhidas pelo que vai
ser produzido (pergunta 2) e pela meta (pergunta 3).
O pacote de marketplace, quando entra, conta como um bloco só (o de vídeo e o de mídia social também) e fica fora dessa
conta. Menos é mais: skill que o projeto não vai usar nos primeiros 30 dias fica
de fora.

Quando a pergunta 4 apontou conselho, órgão ou dado sensível deste projeto,
reler cada skill gerada procurando exemplo que contradiga o próprio limite que
ela declara. O exemplo é o que o modelo imita na hora do uso, então exemplo e
limite que brigam entre si viram a regra sendo furada no caso regulado.

## Passo 3, criar por cópia seletiva

Tudo daqui pra frente acontece de uma vez, depois que os Passos 0 a 2 já
resolveram todas as respostas. Não gerar arquivo por arquivo durante a
conversa.

### Consentimento do auto-sync (antes de copiar `settings.json`)

Explicar em uma frase e perguntar:

> "Esse projeto também pode salvar o trabalho sozinho num backup na nuvem
> (GitHub) ao fim de cada resposta. Quer deixar ligado, do mesmo jeito que
> nos outros projetos?"

Guardar a escolha para aplicar na cópia do `settings.json` abaixo.

### Quanto eu posso fazer sozinho? (logo depois do auto-sync)

Pergunta de botão, cabeçalho `Sozinho`, gêmea da do `/setup` (Passo 5). O porquê numa linha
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

O projeto novo copia o modo do projeto irmão: com a linha `Modo:` no `preferencias.md` do
irmão (lido no Passo 0), a opção dele vem primeiro, com "(sugerido)", no lugar do padrão.
Com dois ou mais irmãos em modos diferentes, o "(sugerido)" vai pro modo que aparece em mais
projetos. Empate entre eles: nenhum leva "(sugerido)" e a pergunta sai com o Colaborativo
como padrão. Irmão sem a linha `Modo:` não conta.
A permissão de gasto do irmão nunca se copia: cada projeto tem o seu limite, gravado só
quando a pessoa disser o valor.

Em todo modo, o que gasta dinheiro (verba de anúncio, tráfego pago, crédito avulso) segue
com o seu "pode ir". Resposta fora das opções ou "não sei" fica no
Colaborativo. Guardar a escolha para o `preferencias.md` ("O que copiar", abaixo).

O limite do gasto sozinho entra só pelo passo do orçamento do mês do `/configurar-video`,
porque a permissão de gasto só vale com o orçamento do mês definido. No Delegado e no
Executivo, com o pacote de vídeo instalado, uma linha no `tarefas.md`: "dizer até quanto a
IA pode gastar sozinha com IA paga: o `/configurar-video` pergunta no passo do orçamento do
mês". Sem o pacote de vídeo, contar em uma frase que o gasto sozinho liga junto com ele.

Leia agora `.claude/skills/setup/referencias/pacote-trafego.md` e siga.

Só quando as respostas do Passo 1 ou o `empresa.md` lido no Passo 0 citam
marketplace, Mercado Livre, Shopee, Amazon ou Magalu, ou a pessoa diz que quer
começar a vender online.
Leia agora `.claude/skills/setup/referencias/pacote-marketplace.md` e siga.

Leia agora `.claude/skills/setup/referencias/pacote-video.md` e siga.
Leia agora `.claude/skills/setup/referencias/pacote-video-produto.md` e siga.

Quando as respostas do Passo 1 ou o `empresa.md` lido no Passo 0 cita Instagram, TikTok, YouTube, rede social, post ou vídeo, ou
quando o pacote de marketplace acabou de entrar.
Leia agora `.claude/skills/setup/referencias/pacote-midia-social.md` e siga.

Quando as respostas do Passo 1 ou o `empresa.md` lido no Passo 0 cita venda direta ao cliente: WhatsApp, encomenda, Pix, sinal,
cardápio, loja física, delivery ou "vendo pelo Instagram".
Leia agora `.claude/skills/setup/referencias/pacote-loja.md` e siga.

Quando as respostas do Passo 1, a pergunta do regime (no bloco da loja) ou o `empresa.md` lido no Passo 0 mostram
que o negócio tem CNPJ, ou citam banco, extrato, saldo, fluxo de caixa ou fechar o mês.
Leia agora `.claude/skills/setup/referencias/pacote-extrato.md` e siga.

Quando as respostas do Passo 1 ou o `empresa.md` lido no Passo 0 cita app, aplicativo,
sistema, plataforma, SaaS, site com login ou "quero vender assinatura de um programa".
Leia agora `.claude/skills/setup/referencias/pacote-criar-app.md` e siga.

### Nome da pasta

Kebab case do nome do projeto, **sem acento nem caractere especial** (ex:
"Padaria Central" vira `padaria-central/`, "Açaí do Zé" vira `acai-do-ze/`;
acento em nome de pasta cria conflito de normalização entre Mac e Windows no
git). Se já existir uma pasta com esse nome na raiz, avisar e
perguntar outro nome antes de seguir.

Hora de gerar. Leia agora `.claude/skills/novo-projeto/referencias/copiar.md` e siga.

### `AGENTS.md` do projeto (com `CLAUDE.md` de ponteiro)

Partir de `_modelo/AGENTS.md` inteiro e mexer só no título e na seção
`## Sobre este negócio` (a que traz o comentário `NOT CONFIGURED`): trocar
pelo nome do projeto novo e por um resumo real do que ele é, vindo das
respostas do Passo 1. As outras seções (`## Mapa`, `## Tabela de destinos`,
`## Gatilhos`, `## Recall`, `## Rotinas`, `## Regras de operação`,
`## Estrutura de pastas`, `## Codex`) não se mexem, com três exceções: a regra 5
quando o auto-sync foi recusado (acima), a lista de `## Estrutura de pastas` e as
linhas do perfil que entram na `## Tabela de destinos` (as duas abaixo). Onde o texto cita a
biblioteca por `../_modelo/templates/skills/` (o relativo da pasta do projeto
até a pasta-mãe, já que `templates/` não é copiada), só conferir que continua
assim e deixar como está. Reescrever esse caminho de novo gera
`../_modelo/../_modelo/`, que não resolve.

Salvar esse conteúdo como `AGENTS.md` na raiz do projeto novo, e ao lado dele
criar `CLAUDE.md` com uma linha só: `@AGENTS.md`. O Claude Code carrega o
mesmo conteúdo através desse ponteiro, sem duplicar informação em dois
arquivos.

A lista de pastas dentro de "Estrutura de pastas" precisa refletir o que
existe **de verdade** neste projeto, não o que está escrito no `_modelo/` nem
no template do perfil: usar como
inspiração a lista do template de perfil correspondente em
`_modelo/templates/perfis/agents-md-<perfil>.md` (`agencia`, `freelancer`,
`solopreneur` e `empresa` têm modelo pronto; `criador` parte do de
`solopreneur`; `profissional` usa uma estrutura simples:
`trabalho/projetos/`, `trabalho/reunioes/`, `anotacoes/` e `tarefas.md`). O template de perfil traz também uma `## Tabela de destinos` com linhas
próprias do perfil: elas entram dentro da `## Tabela de destinos` do `AGENTS.md`,
nunca como um segundo título igual.
Passar a estrutura de pastas proposta, junto com as skills e os pacotes
escolhidos, pela `/segunda-opiniao` (a skill desta pasta-mãe), mostrar e só
criar depois da pessoa confirmar.

Pasta que nasce agora e ainda não tem arquivo leva um `README.md` de uma linha
dizendo pra que serve, no mesmo espírito do `dados/README.md`. Sem isso ela cai
na conferência de pasta vazia do Passo 4 e some no primeiro backup pro GitHub,
que não guarda pasta vazia.

### `tarefas.md`

Criar na raiz do projeto com as pendências que apareceram na conversa:
decisões adiadas (ex: identidade visual sem definir) e qualquer item que a
pessoa mencionou querer resolver depois. As linhas do topo são as do Passo 4
(Registrar e encerrar, item 2).

Leia agora `.claude/skills/setup/referencias/ponte-codex.md` e siga.

## Passo 4, limpeza, registro e encerramento

### Conferência de limpeza

Listar a pasta do projeto criada e checar, um a um:

- Nenhuma pasta vazia sem função (pasta vazia só se justifica se algo vai
  cair nela em breve, como `dados/`).
- Nenhuma skill copiada que não foi ativada de propósito.
- Nenhum arquivo de template sobrando (`templates/perfis/`,
  `templates/skills/` não deveriam existir dentro do projeto).

Mostrar a estrutura final da pasta em árvore, cabendo numa tela só, pro
usuário ver de uma olhada o que foi criado.

### Lista final de skills, em linguagem simples

Depois da árvore, entregar em prosa, sem jargão técnico: "Esses comandos
ficaram prontos pro seu projeto", seguido de uma linha por skill ativada
dizendo o que ela faz na prática (não o nome do arquivo nem termo técnico),
cobrindo tanto as skills base quanto as escolhidas ou criadas no Passo 2.
O pacote de marketplace entra como uma linha só: "/mercado-livre, a sua esteira
de marketplace, do produto novo ao anúncio publicado".
O de vídeo e o de mídia social, quando entram, também: "/configurar-video, que
prepara o vídeo (depois /editar-video)" e "/midia-social, os
seus posts da semana, agendados e medidos".
O pacote criar app, quando entra, também: "/app-estudar, o começo do seu app (ele diz
qual é o próximo passo ao terminar cada etapa)".

### Registrar e encerrar

1. Adicionar a pasta do projeto no `.gitignore` da pasta-mãe, uma linha só
   (ex: `padaria-central/`).
   Nota: no `.gitignore` fechado (o de hoje, que começa com `*`) essa linha é
   redundante e inofensiva, porque a pasta de projeto já fica fora; ela segura
   o `.gitignore` antigo, aberto, de quem veio de versão anterior à 4.4.
2. Semear `_contexto/agora.md` do projeto:
   - **Onde paramos:** "Projeto recém-criado pelo SabinOS."
   - **Pendências:** fica vazia (só entra o que espera alguém de fora:
     fornecedor, cliente, contador, plataforma).

   E, no topo do `tarefas.md`, nesta ordem: "Abrir esta pasta no VS Code ou no app do
   Claude e rodar /iniciar", "/conectar pra ligar as ferramentas", "/mapear pra criar
   mais comandos" e, enquanto o projeto não tem GitHub ligado (o normal no
   primeiro dia, com ou sem auto-sync), "/syncar pra ligar o backup no GitHub".
   Essa linha é o lembrete único que a regra 5 do `AGENTS.md` pede.
3. Registrar o projeto novo em `~/.claude/contexto/projetos.md` (criar a
   pasta e o arquivo se não existirem): uma linha com nome, pasta e o que o
   projeto faz, sem apagar as linhas dos projetos que já estavam lá. A seção
   global do `~/.claude/CLAUDE.md` não cresce: ela entra em toda conversa e
   carrega só regra e duas linhas de quem a pessoa é (regra de forma do
   Passo 3 do `/setup`). Mostrar a linha adicionada antes de gravar.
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
   `_contexto/preferencias.md` do projeto novo, e provar com três fatos tirados
   deles, numa frase só:

   > "Pra conferir que ficou certo: este projeto <o que é e pra quem>, o foco
   > agora é <foco>, e comigo você quer <o jeito>. Bateu?"

   Bateu: seguir. Não bateu: corrigir o arquivo de onde saiu o fato errado,
   anotar no `_contexto/licoes.md` do projeto (entendimento errado corrigido) e
   repetir só o fato corrigido. O teste lê o arquivo porque é ele que o sistema
   vai ler amanhã: fato que ficou só na conversa some.

   Exceção de propósito entre os gêmeos: o `bem-vindo.html` do Passo 7 do
   `/setup` fica só no primeiro projeto. Ele apresenta a casa a quem chegou
   agora, e quem cria o segundo projeto já conhece.
6. Mensagem final, ensinando clique a clique, cobrindo Windows e Mac, como
   abrir a pasta nova (VS Code: menu Arquivo, opção Abrir Pasta, ou
   arrastar a pasta pro ícone do VS Code; app do Claude: aba Code, seletor de
   pasta, com o Worktree da linha embaixo da caixa de mensagem desligado). Na
   fala, só o programa em uso, lido pelo shell (`echo "$CLAUDE_CODE_ENTRYPOINT"`
   no Bash, `$env:CLAUDE_CODE_ENTRYPOINT` no PowerShell): `claude-vscode`, só o
   VS Code; começando com `claude-desktop`, só o app; vazio ou outro valor, os
   dois. Antes de fechar, dizer que a
   estrutura de hoje é o começo, com este texto:

   > "Os comandos de hoje cobrem o que mais pesa agora. A estrutura cresce
   > com o uso: toda vez que você notar que está fazendo algo pela terceira
   > vez, me fala que vira comando, e quando eu errar, eu anoto pra não
   > repetir. Em um mês esse sistema vai estar bem mais parecido com o seu
   > projeto do que está hoje."

   E fechar com a economia de conversa:

   > "Esse processo fechou, abre uma conversa nova já dentro da pasta do
   > projeto."

## Regras gerais

- Gerar tudo do Passo 3 em diante de uma vez só, depois de fechados os
  Passos 0 a 2. Nunca criar arquivo por arquivo durante a conversa. As
  confirmações do Passo 3 (auto-sync, quanto posso fazer sozinho, identidade visual e a estrutura de pastas
  proposta) vêm antes de gerar, cada uma no seu bloco, uma por vez, e não contam
  como quebrar essa regra. Quando a conversa já deu a resposta, a opção
  correspondente vem primeiro, com "(sugerido)". O anúncio pago e as ofertas de
  pacote seguem a ordem do Passo 2.
- Depois de gerar, mostrar só o resumo do que foi criado, não o conteúdo de
  cada arquivo linha por linha.
- Resposta vaga ou em branco, perguntada uma vez e ainda vaga: aceitar o que
  veio, registrar a lacuna em `tarefas.md` e seguir sem virar interrogatório.
- `_modelo/` nunca se edita durante esta skill. Tudo que muda por causa de
  uma resposta do usuário vai para dentro da pasta do projeto.
- Nunca copiar sozinho o `_contexto/empresa.md` de outro projeto pra este: o
  que é comum entre projetos (nome da pessoa, tom, ferramentas gerais) vem
  das leituras do Passo 0, o que é específico deste projeto vem só das
  respostas do Passo 1.
- Trecho em `referencias/` se lê inteiro no ponto que o ponteiro manda, nunca de memória.
