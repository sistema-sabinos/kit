**Sumário:** O que copiar de `_modelo/` para `<pasta-do-projeto>/`; O que nunca copiar.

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
  backup automático que o bloco `Stop` do `settings.json` chama. Vai sempre, como a
  trava: sem ele o projeto nasce com o `settings.json` apontando pra um script que não existe.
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
- `.gitignore`, copiar como está.
- `.gitattributes`, copiar como está. Faz o diário e as decisões, que só recebem
  linha nova, juntarem as duas versões sozinhos quando dois computadores escrevem
  ao mesmo tempo, em vez de travar o backup.
- `_contexto/` inteira (`empresa.md`, `preferencias.md`, `estrategia.md`,
  `agora.md`, `licoes.md`, `ferramentas.md`, `automacoes.md`, `infra.md` e as
  pastas `arquivo/` e `pessoas/`), preenchidos
  com o que já se sabe da pessoa pelas leituras do Passo 0 (nome, tom,
  ferramentas que já valem pra ela em qualquer projeto) mais o que é
  específico deste projeto novo (respostas do Passo 1, cada uma na gaveta da tabela do
  Passo 1), nunca deixando o aviso `NOT CONFIGURED` no projeto final. Gaveta que o Passo 1
  não alimenta e que não vem do Passo 0 fica com "ainda não contou". O `orcamento.md` e o `autonomia.md` também
  vão, mas nascem em branco, como estão no `_modelo`. No `ferramentas.md`, uma linha pra
  cada um dos sete assuntos, como o `/setup` faz (Passo 5): o que já vale pra
  pessoa em qualquer projeto vem do `ferramentas.md` do projeto irmão; o que
  for só deste projeto, perguntar numa mensagem. No `preferencias.md`, o
  parágrafo do nível (o que o molde marca com `<!-- nível: iniciante ... -->`)
  segue o do projeto irmão: se lá ele já virou a versão direta, aqui também.
  No fim da seção Formato do `preferencias.md`, a linha do modo do "Quanto eu posso fazer
  sozinho?": `Modo: consultivo. Escolha de gosto (cor, título, qual das opções) também se
  pergunta antes.`, `Modo: colaborativo.`, `Modo: delegado.` ou `Modo: executivo.`; no
  Executivo, mais a linha `Só faz: escolhas de gosto (cor, título, qual das opções).`. O
  `autonomia.md` nasce em branco em todo modo: a permissão de gasto do Delegado e do
  Executivo se grava só quando a pessoa disser o valor.
- `marca/design-guide.md`: perguntar rapidamente se este projeto muda algo do
  visual já usado nos outros projetos da pessoa. Identidade própria, preencher
  com ela. Se ela vier de um site, pedir um print da página inicial (serve também
  o do Instagram) e mostrar o que saiu antes de preencher: a leitura do endereço
  traz só o texto. Do site sai só a marca: a cor principal, a cor de fundo, a cor do
  texto, as fontes, o logo e uma linha sobre o clima. Canto arredondado, sombra,
  jeito do botão e montagem da página ficam de fora, a não ser que a pessoa peça
  com todas as letras tudo igual ao site ou mande um manual da marca que fale
  deles. Mesma identidade dos outros, copiar o `design-guide.md` já
  preenchido do projeto irmão (lido no Passo 0) em vez de deixar em branco,
  senão as skills visuais vão perguntar cor e fonte de novo. Só fica neutro se
  ela ainda não tiver visual definido em lugar nenhum, avisando que dá pra
  preencher depois com o `/atualizar`, dentro da pasta do projeto (nomear o
  comando; sem isso a frase vira lacuna e sai um chute). Essa identidade vale
  pro conteúdo da marca (post, carrossel, proposta, slide). Foto de anúncio de
  marketplace usa as cores e as letras da categoria do produto, sem cor, letra
  ou logo da marca, e quem resolve é a `/mercado-livre`.
- `marca/tom-de-voz.md`: na mesma pergunta do visual, perguntar se este projeto
  fala com o cliente de outro jeito (outro público, outro tratamento). Mesma voz,
  copiar o `tom-de-voz.md` preenchido do projeto irmão; voz própria, as três
  perguntas da "Voz da marca" de `.claude/skills/setup/referencias/conversa.md`, aqui em uma mensagem.
- `marca/nomes.md`: copiar o `nomes.md` do projeto irmão quando a marca é a
  mesma; marca própria, o do `_modelo/` semeado com o nome do projeto da pergunta 1 (do jeito que deve sair na
  legenda, com " (avisa)" quando também é palavra comum).
- `dados/README.md` (e a pasta `dados/` que ele documenta).
- `_memoria/` inteira, como está no molde: `diario/`, `recados/` e
  `arquivo/` com o `.gitkeep` e o `decisoes.md` só com o cabeçalho. Nunca o
  diário nem as decisões de outro projeto: cada projeto começa o registro dele
  do zero.
- `.origem`: se um projeto irmão tem `.origem` (olhar na pasta dele), criar igual,
  porque é o nome desta máquina; sem irmão com `.origem`, gravar `dono`.
- As skills base do dia a dia: `iniciar`, `conectar`, `mapear`, `atualizar`,
  `syncar`, `bastao`, `checar`, `agendar`, `atualizar-sabinos`, `find-skills` (o
  `AGENTS.md` do projeto e o `/mapear` mandam rodar a `find-skills` lá dentro,
  então ela vai junto, senão a instrução aponta pra uma skill que não existe na
  pasta), `faxina`, `compartilhar`, `segunda-opiniao` (o `AGENTS.md` do projeto
  manda passar todo pedido de ok por ela), `aprender-curso` e
  `clonar-especialista`, mais a `assistir-video`
  e a `transcribe`, que a `aprender-curso` usa pra estudar um curso em vídeo e
  virar mentor (a `clonar-especialista` usa as duas e os scripts da `aprender-curso` pra montar um conselheiro a partir de uma pessoa pública), e a `ler-avaliacoes`, que ranqueia o que os clientes do concorrente
  reclamam, e a `humanizar`, que tira a cara de IA do texto sem mexer no que ele afirma, e a `pedir`, que responde o "dá pra?" e ajuda a pessoa a pedir, e a `diretoria`, que reúne os pontos de vista do negócio antes de gastar, contratar ou assinar. Copiar também o agente `_modelo/.claude/agents/diretoria-cadeira.md` pra `.claude/agents/` do projeto: a `diretoria` despacha por ele cada cadeira, que só lê arquivo. Entra também a `conselho`, que olha como as áreas e os processos do negócio se ligam ou, na mesa técnica, como as skills, as rotinas e o uso da IA estão montados; copiar junto o agente `_modelo/.claude/agents/conselho-conselheiro.md` pra `.claude/agents/` do projeto: a `conselho` despacha por ele cada papel, que só lê arquivo. Se existir `~/.claude/skills/conselho/` (conselheiro com esse apelido, feito antes), avisar que ele roda no lugar da `conselho` e oferecer trocar o apelido pela `/clonar-especialista`. Das skills copiadas, nunca copiar arquivo terminado em `.test.mjs` (várias trazem testes que só servem no kit: `trafego`, `agendar`, `faxina`, `compartilhar` e outras; conferir no fim com uma busca por `.test.mjs` dentro do projeto, que tem que voltar vazia). Além dessas, copiar
  `otimizar-pc` só se o computador da pessoa for Windows (já sabido do
  Passo 0, ou perguntar se não ficou claro), e a pasta `trafego` inteira só se a
  pergunta de anúncio pago acima teve resposta positiva ou "pretendo".
  O pacote de marketplace segue o bloco "Venda em marketplace" de `.claude/skills/setup/referencias/pacote-marketplace.md`.
- As skills escolhidas no Passo 2 (as ativadas de `templates/skills/` mais as
  geradas do zero), já dentro de `<pasta-do-projeto>/.claude/skills/`. Template
  da biblioteca é arquivo solto (`<nome>.md`) ou pasta: vira
  `.claude/skills/<nome>/SKILL.md` (pasta inteira quando for pasta, com os
  `references/`), nunca um `.md` jogado direto em `.claude/skills/`, que assim
  não carrega. E vai sempre adaptado ao projeto, nunca ativado cru.

### O que nunca copiar

- `templates/` inteira: é a biblioteca de origem e fica só em `_modelo/`; o
  projeto recebe só o que o passo anterior copiou dela.
- `README.md` do `_modelo/`.
- Qualquer skill de `_modelo/.claude/skills/` que não tenha sido escolhida
  pra este projeto.
