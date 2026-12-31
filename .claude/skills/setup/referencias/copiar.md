**Sumário:** Onde cada resposta mora; O que copiar de `_modelo/` para `<pasta-do-projeto>/`; O que nunca copiar; `AGENTS.md` do projeto (com `CLAUDE.md` de ponteiro); `tarefas.md`.

### Onde cada resposta mora

Cada resposta do `RESPONDA-AQUI.txt` tem uma gaveta no projeto. O arquivo da pasta-mãe guarda a resposta inteira; a
gaveta guarda o resumo que as skills leem, no máximo duas linhas (uma em `## Números` e em `## Diferencial`), escrito pelas palavras da
pessoa. Resposta que ficou em branco deixa na gaveta "ainda não contou", e a lacuna vai pro `tarefas.md` como manda o
Passo 1.

| Pergunta | Arquivo | Seção |
|---|---|---|
| 1 | `_contexto/empresa.md` | `## Quem é` |
| 2 | `~/.claude/contexto/historia.md` | fora do projeto, no Passo 3 |
| 3 | `_contexto/preferencias.md` | `## Tom` |
| 4 | `_contexto/empresa.md` | `## Quem é` |
| 4 | `_contexto/empresa.md` | `## Como o negócio funciona` |
| 4 | `_contexto/empresa.md` | `## Diferencial` |
| 5 | `_contexto/empresa.md` | `## Números` |
| 6 | `_contexto/empresa.md` | `## Como o negócio funciona` |
| 7 | `_contexto/empresa.md` | `## Regra do ramo` |
| 8 | `_contexto/empresa.md` | `## Cliente e concorrência` |
| 9 | `_contexto/empresa.md` | `## Quem é` |
| 10 | `_contexto/empresa.md` | `## Cliente e concorrência` |
| 11 | `_contexto/empresa.md` | `## O que mais toma tempo hoje` |
| 12 | `_contexto/empresa.md` | `## Como o negócio funciona` |
| 13 | `_contexto/estrategia.md` | `## Gargalo` |
| 14 | `_contexto/empresa.md` | `## Onde moram os dados` |
| 15 | `_contexto/empresa.md` | `## Ferramentas em uso` |
| 16 | `_contexto/empresa.md` | `## Equipe` |
| 17 | `_contexto/estrategia.md` | `## Prioridade principal` |

A 14 e a 15 também montam o `_contexto/ferramentas.md` (abaixo), e a 7 com regra ou dado sensível vale a releitura
das skills do Passo 4. Sem conselho, órgão nem dado sensível, a `## Regra do ramo` diz "sem regra especial". A 9 e a
16 dão a linha `Perfil:` do `## Quem é` (Passo 0), e a linha `Diferencial:` do bloco [4] vai pra `## Diferencial`, numa
linha.

### O que copiar de `_modelo/` para `<pasta-do-projeto>/`

- `.claude/settings.json`: copiar como está se o auto-sync ficou ligado; se a
  pessoa recusou, copiar sem o bloco `Stop`. Nesse caso de recusa, a regra 5 do
  `AGENTS.md` do projeto (que descreve o hook salvando sozinho com o GitHub ligado
  e, sem GitHub, manda lembrar o `/syncar` uma vez) precisa ser reescrita: trocar por este texto exato, numa linha só (o
  título em negrito é como o `/checar` e o `/atualizar-sabinos` reconhecem a regra manual):

  **5. Backup manual.** Este projeto não tem backup automático configurado (a pessoa escolheu assim no setup). No fim de cada sessão de trabalho, sugerir o `/syncar` em uma linha; sem GitHub ligado (sem `origin`), é ele que liga o backup.

  Caminho padrão (auto-sync aceito) mantém a regra 5 como
  está no `_modelo/AGENTS.md`. O `settings.json` traz uma lista curta de comandos
  do kit que rodam sem pedir licença (o `permissions.allow`). Diga isso à pessoa
  numa linha: a lista só passa a valer depois que ela responde que sim quando o
  Claude Code pergunta se ela confia na pasta, e com as perguntas desligadas ela
  não muda nada.
- `.claude/hooks/barrar-perigoso.mjs`, só o script (nunca o `.claude/hooks/barrar-perigoso.test.mjs`,
  que é teste de desenvolvimento e não serve de nada no projeto do aluno). É a trava de
  segurança dos comandos; o que ela segura está na regra 12 do `.claude/detalhe-regras.md`,
  e só aquela lista vale. Vai sempre, em todo projeto,
  mesmo quando a pessoa recusou o auto-sync: o `settings.json` copiado já chama ela pelo
  bloco `PreToolUse`, e sem o arquivo o projeto nasce apontando pra um script que não existe.
- `.claude/hooks/barrar-mcp.mjs`, só o script (nunca o `.test.mjs`). É a trava das
  ferramentas de fora (navegador, email, redes); o que ela segura também está na regra 12
  do `.claude/detalhe-regras.md`. Vai sempre, como a
  outra trava: o `settings.json` copiado já chama ela.
- `.claude/hooks/lib/`, a pasta inteira, só os scripts (nunca os `.test.mjs`). É o fiscal
  da trava: quando ela fica em dúvida, pergunta a ele se pode, em vez de abrir uma caixa
  pra pessoa. Vai sempre, junto das duas travas: sem ela, toda dúvida vira não pode.
- `.claude/hooks/auto-sync.mjs`, só o script (nunca o `auto-sync.test.mjs`). É o
  backup automático que o bloco `Stop` do `settings.json` chama: manda o trabalho
  pro GitHub ao fim de cada resposta e, se outro computador mexeu no mesmo
  arquivo, para e deixa recado em vez de forçar. Vai sempre, como a trava: com o
  auto-sync recusado ele fica no projeto sem nada chamando.
- `.claude/hooks/aviso-fechamento.mjs`, só o script (nunca o `.test.mjs`). É o aviso
  que o `settings.json` chama no começo da conversa e antes do resumo: lembra os dias
  do diário que ficaram sem o `/atualizar`. Vai sempre: sem ele o projeto nasce com o
  `settings.json` apontando pra um script que não existe.
- `.claude/hooks/pedidos-conversa.mjs`, só o script (nunca o `.test.mjs`). O aviso chama
  ele quando a conversa enche e vira resumo: devolve pra IA os pedidos da pessoa, ao pé
  da letra. Vai sempre: sem ele o pedido depende do que o resumo lembrou.
- `.claude/hooks/hora-diario.mjs`, só o script (nunca o `.test.mjs`). É a trava da hora
  do diário, que o `settings.json` chama quando a IA grava: barra a linha nova do diário
  de hoje com a hora errada. Vai sempre, pelo mesmo motivo do aviso.
- `.claude/hooks/heredoc-barra.mjs`, só o script (nunca o `.test.mjs`). É a trava do
  heredoc, que o `settings.json` chama antes de cada comando do terminal: barra o texto
  pro python ou node com caminho de drive de barra simples. Vai sempre, pelo mesmo
  motivo do aviso.
- `.claude/detalhe-regras.md`, copiar como está. É o detalhe das regras (formato
  do diário e do recado, rotina, criação de skill, Codex) que o `AGENTS.md` manda
  ler antes de escrever; sem ele o Mapa aponta pra um arquivo que não existe.
- `.gitignore`, copiar como está. É fechado por padrão: só o tipo liberado (texto, planilha, imagem, PDF, script) vai pro backup.
- `.gitattributes`, copiar como está. Faz o diário e as decisões, que só recebem
  linha nova, juntarem as duas versões sozinhos quando dois computadores escrevem
  ao mesmo tempo, em vez de travar o backup.
- `_contexto/` inteira (os 10 arquivos: `empresa.md`, `preferencias.md`,
  `estrategia.md`, `agora.md`, `licoes.md`, `ferramentas.md`, `automacoes.md`,
  `infra.md`, `orcamento.md` e `autonomia.md` (os dois últimos nascem em branco, como estão no `_modelo`), mais a pasta `arquivo/` com o `README.md` e a `pessoas/` com o `.gitkeep`), preenchidos com as respostas colhidas, cada uma na gaveta da tabela "Onde cada resposta mora" (o `automacoes.md` nasce quase
  vazio quando a pessoa não citou rotina; o `infra.md` sai do "Onde as suas coisas
  moram" do Passo 2), nunca deixando o aviso `NOT CONFIGURED` no projeto final.
  No `ferramentas.md`, uma linha pra cada um dos sete assuntos do arquivo, tirada
  das respostas 14 e 15, com o assunto na frente na coluna Ferramenta ("Agenda:
  Google Agenda", "Reunião: nada"): o que ela usa e o sistema ainda não alcança
  fica `só você`; o que ela não tem fica `não ligada`, com o que o `/conectar`
  diz pra isso na Observação (o item do assunto, ou a seção 10 dele, que manda
  pro catálogo de ferramentas); `só você` também quando a pessoa prefere fazer na
  mão ou nenhum degrau da escada do `/conectar` serve, com a Observação "o robô te
  guia passo a passo na tela". Nada
  se liga aqui: é só o mapa.
  No `preferencias.md`, o parágrafo marcado pelo comentário `<!-- nível: iniciante ... -->`
  segue a pergunta 3. "Nunca usei IA" e "Uso o básico" ficam como está. "Já me viro
  bem" troca o parágrafo pela versão direta escrita no próprio comentário ("Linguagem
  direta, termo técnico sem explicação; explicar só quando pedirem. ..."), e o
  comentário sai junto. Mudança de tom pedida no Passo 2 vale por cima disso.
  No fim da seção Formato do `preferencias.md`, a linha do modo do "Quanto eu posso fazer
  sozinho?": `Modo: consultivo. Escolha de gosto (cor, título, qual das opções) também se
  pergunta antes.`, `Modo: colaborativo.`, `Modo: delegado.` ou `Modo: executivo.`; no
  Executivo, mais a linha `Só faz: escolhas de gosto (cor, título, qual das opções).`. O
  `autonomia.md` nasce em branco em todo modo: a permissão de gasto do Delegado e do
  Executivo se grava só quando a pessoa disser o valor.
- `marca/design-guide.md`, preenchido com o que veio do Passo 2 (identidade
  visual), ou mantido neutro se a pessoa não tinha nada ainda. A seção
  Elementos-chave fica vazia, salvo pedido ou manual da marca.
- `marca/tom-de-voz.md`, preenchido com a voz da marca do Passo 2 (o exemplo real
  colado entra inteiro na seção dele), ou com os campos em branco.
- `marca/nomes.md`, copiado do `_modelo/` e semeado com os nomes da resposta 1, embaixo de `## Nomes`, um por
  linha começando com "- ", escritos como devem sair na legenda: o nome da pessoa, como ela quer ser chamada (quando
  é outro) e o nome do negócio (sem negócio, só os dela). Nome que também é palavra comum (Rosa, Bela, Vida) ou sigla
  que também é unidade leva " (avisa)" no fim. A lista cresce depois, quando um nome sai errado num vídeo.
- `dados/README.md` (e a pasta `dados/` que ele documenta).
- `_memoria/` inteira (diário, decisões, recados e arquivo, com os `.gitkeep`): é o
  registro do que aconteceu e por quê, e nasce vazia.
- `.origem` não se copia: nasce da pergunta de equipe acima. Fica fora do backup
  de propósito, porque cada computador tem o seu.
  Com mais de um (pergunta de equipe do Passo 5), gravar o `.origem` com `dono`, registrar em `_contexto/ferramentas.md` a
  linha `| Equipe e máquinas | dono (este computador), <nomes> | <AAAA-MM-DD> | cada computador tem o .origem com o próprio nome; o /syncar grava no computador novo |`
  e, em `tarefas.md`, uma linha por computador, que se basta sozinha (nesse
  computador o agente abre a pasta-mãe, e o projeto só depois): "no computador
  <nome>, com o SabinOS instalado e o Git configurado: abrir a pasta-mãe no VS Code
  ou no app do Claude e pedir 'baixa o projeto <pasta> do GitHub' (o agente roda `git clone <endereço do
  repositório> <pasta>`; se a cópia parar no meio,
  `node _modelo/.claude/hooks/auto-sync.mjs --trazer <pasta>`, de novo enquanto ele disser
  `Ainda falta`, sem outro comando do git nela antes do `Tudo aqui`, porque o que não chegou
  contaria como apagado); antes de abrir o projeto, criar na raiz dele o arquivo
  `.origem` contendo só `<nome>`; acrescentar a linha `<pasta>/` no `.gitignore`
  da pasta-mãe; abrir a pasta do projeto e rodar /syncar uma vez (ele acerta nome e
  email do Git e o login, se precisar)".
  Computador que é de outra pessoa (sócio, funcionário) ganha antes uma linha do convite,
  porque sem ele o GitHub responde que o projeto não existe: "depois do primeiro /syncar,
  convidar <nome> no GitHub (os cliques estão no /syncar, em 'Outro computador no mesmo
  projeto'); <nome> cria a própria conta no GitHub, aceita o convite que chega por e-mail (vale
  7 dias), entra com essa conta no computador novo e só então baixa o projeto".
- As skills base do dia a dia: `iniciar`, `conectar`, `mapear`, `atualizar`,
  `syncar`, `bastao`, `checar`, `agendar`, `atualizar-sabinos`, `faxina`,
  `compartilhar`, `segunda-opiniao`, `find-skills` (o `AGENTS.md` do projeto e o `/mapear`
  mandam rodar a `find-skills` lá dentro, então ela vai junto, senão a instrução
  aponta pra uma skill que não existe na pasta), `aprender-curso` e `clonar-especialista`, mais a `assistir-video` e a
  `transcribe`, que a `aprender-curso` usa pra estudar um curso em vídeo e virar
  mentor (a `clonar-especialista` usa as duas e os scripts da `aprender-curso` pra montar um conselheiro a partir de uma pessoa pública), e a `ler-avaliacoes`, que ranqueia o que os clientes do concorrente reclamam, e a `humanizar`, que tira a cara de IA do texto sem mexer no que ele afirma, e a `pedir`, que responde o "dá pra?" e ajuda a pessoa a pedir, e a `diretoria`, que reúne os pontos de vista do negócio antes de gastar, contratar ou assinar. Copiar também o agente `_modelo/.claude/agents/diretoria-cadeira.md` pra `.claude/agents/` do projeto: a `diretoria` despacha por ele cada cadeira, que só lê arquivo. Entra também a `conselho`, que olha como as áreas e os processos do negócio se ligam ou, na mesa técnica, como as skills, as rotinas e o uso da IA estão montados; copiar junto o agente `_modelo/.claude/agents/conselho-conselheiro.md` pra `.claude/agents/` do projeto: a `conselho` despacha por ele cada papel, que só lê arquivo. Se existir `~/.claude/skills/conselho/` (conselheiro com esse apelido, feito antes), avisar que ele roda no lugar da `conselho` e oferecer trocar o apelido pela `/clonar-especialista`. Das skills copiadas, nunca copiar arquivo terminado em `.test.mjs` (várias trazem testes que só servem no kit: `trafego`, `agendar`, `faxina`, `compartilhar` e outras; conferir no fim com uma busca por `.test.mjs` dentro do projeto, que tem que voltar vazia). Além dessas, copiar
  `otimizar-pc` só se o computador da pessoa for Windows, e a
  pasta `trafego` inteira só se a pergunta de anúncio pago acima teve resposta
  positiva ou "pretendo".
  O pacote de marketplace segue o bloco "Venda em marketplace" de `.claude/skills/setup/referencias/pacote-marketplace.md`.
  Pra `otimizar-pc`, o Passo 0 já sabe, porque rodou a conferência pela
  PowerShell (Windows) ou pela Bash do Mac. A pergunta do sistema operacional só
  entra quando o Passo 0 não rodou. Assumir Windows sem saber entrega a quem usa
  Mac uma skill de PowerShell que não roda, e o erro só aparece quando ele tenta usar.
- As skills escolhidas no Passo 4 (as ativadas de `templates/skills/` mais as
  geradas do zero), já dentro de `<pasta-do-projeto>/.claude/skills/`. Template
  da biblioteca é arquivo solto (`<nome>.md`) ou pasta: vira
  `.claude/skills/<nome>/SKILL.md` (pasta inteira quando for pasta, com os
  `references/`), nunca um `.md` jogado direto em `.claude/skills/`, que assim
  não carrega. E vai sempre adaptado ao negócio (produtos, tom, regra do ramo),
  nunca ativado cru.

### O que nunca copiar

- `templates/` inteira: é a biblioteca de origem e fica só em `_modelo/`; o
  projeto recebe só o que o passo anterior copiou dela.
- `README.md` do `_modelo/`.
- Qualquer skill de `_modelo/.claude/skills/` que não tenha sido escolhida pra
  este negócio.

### `AGENTS.md` do projeto (com `CLAUDE.md` de ponteiro)

Partir de `_modelo/AGENTS.md` inteiro e preencher só a seção `## Sobre este
negócio`: trocar o que o molde deixou marcado como não configurado pelo nome do
negócio e por um resumo real de quem é a pessoa e o que o workspace representa.
As outras seções (`## Mapa`, `## Tabela de destinos`, `## Gatilhos`, `## Recall`,
`## Rotinas`, `## Regras de operação`, `## Estrutura de pastas`, `## Codex`) não se mexem,
com três exceções: a regra 5 de `## Regras de operação` quando o auto-sync foi
recusado (acima), a lista de `## Estrutura de pastas` e as linhas do perfil que
entram na `## Tabela de destinos` (as duas abaixo). O caminho da
biblioteca, `../_modelo/templates/skills/`, já vem certo do molde (o relativo da
pasta do projeto até a pasta-mãe, já que `templates/` não é copiada): conferir e
deixar como está. Reescrever esse caminho de novo gera `../_modelo/../_modelo/`,
que não resolve.

Salvar esse conteúdo como `AGENTS.md` na raiz do projeto (mesmo nome, mesmo
conteúdo do `_modelo/AGENTS.md` personalizado, só muda o arquivo alvo). Ao lado
dele, criar `CLAUDE.md` com uma linha só: `@AGENTS.md`. É esse ponteiro que faz o
Claude Code carregar o mesmo conteúdo, sem duplicar informação em dois arquivos.

A lista de pastas dentro de `## Estrutura de pastas` precisa refletir o que existe **de
verdade** no projeto, não o que está escrito no `_modelo/` nem no template do
perfil: usar como inspiração a lista do
template de perfil correspondente em `_modelo/templates/perfis/agents-md-<perfil>.md`
(`agencia`, `freelancer`, `solopreneur` e `empresa` têm modelo pronto; `criador`
parte do de `solopreneur`; `profissional` usa uma estrutura simples: `trabalho/projetos/`,
`trabalho/reunioes/`, `anotacoes/` e `tarefas.md`). O template de perfil traz também uma `## Tabela de destinos` com linhas
próprias do perfil: elas entram dentro da `## Tabela de destinos` do `AGENTS.md`,
nunca como um segundo título igual. Passar a
estrutura de pastas proposta pela `/segunda-opiniao` (a skill desta pasta-mãe),
mostrar e só criar depois da pessoa confirmar. É a única revisão com revisor
separado do setup: a estrutura, as skills escolhidas e as respostas das outras
confirmações do Passo 5 vão juntas, num pacote só.

Pasta que nasce agora e ainda não tem arquivo (ex: `conteudo/`, `clientes/`)
leva um `README.md` de uma linha dizendo pra que serve, no mesmo espírito do
`dados/README.md`. Sem isso ela cai na conferência de pasta vazia do Passo 6 e
some no primeiro backup pro GitHub, que não guarda pasta vazia.

### `tarefas.md`

Criar na raiz do projeto com as pendências que apareceram na entrevista: lacunas de
perguntas não essenciais deixadas em branco, decisões adiadas (ex: identidade
visual sem definir) e qualquer item que a pessoa mencionou querer resolver depois.
As linhas do topo são as do Passo 7, item 2.
