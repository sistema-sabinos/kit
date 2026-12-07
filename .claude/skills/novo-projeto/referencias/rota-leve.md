**Rota leve (pasta dentro de um projeto).** Fazer só duas perguntas: o nome e
o que é (vira a pasta e a primeira linha do contexto) e o que vai ser produzido
aí dentro com prazo ou meta, se houver. Junto da segunda, perguntar se esse
cliente ou projeto tem visual ou jeito de falar próprios, diferentes da marca do
projeto-pai.

Antes de criar, conferir se vale uma pasta: vai juntar mais de um arquivo? vai
durar mais que uma semana? tem combinado, prazo ou contato próprio que precisa
ser lembrado? Menos de dois sim: dizer "isso cabe num arquivo, não precisa de
pasta", propor um arquivo só no lugar que a estrutura do projeto-pai já tem
(`projetos/<nome>.md`, por exemplo) e parar aqui com o sim da pessoa. Dois ou
mais: seguir.

1. Sugerir o lugar dentro do projeto-pai, seguindo a estrutura que ele já tem
   (`clientes/<nome>/` numa agência, `projetos/<nome>/` num negócio próprio,
   `conteudo/<nome>/` pra série ou canal).
   Antes de propor, procurar o que o projeto-pai já sabe dessa pasta: o nome
   (e o nome da pasta) nas decisões (inclusive as com `[<nome-da-pasta>]`), no
   diário, no `agora.md`, no `empresa.md` e nos arquivos que o Mapa do
   `AGENTS.md` do projeto-pai lista. O que achar entra no `contexto.md` e no
   `andamento.md` com a data e o caminho de onde saiu; pendência que o diário diz
   que já foi feita entra como feita. Dado pessoal (CPF, telefone pessoal,
   endereço de casa) e senha ficam de fora.
   Passar o lugar e os quatro arquivos do item 2 pela `/segunda-opiniao` (a
   skill desta pasta-mãe) e só então pedir a confirmação.
2. Criar a pasta com quatro arquivos, e só eles (mais a `marca/` quando ela tem
   identidade própria; outra subpasta nasce quando a
   pessoa pedir):
   - `CLAUDE.md`, com a linha `@AGENTS.md`.
   - `AGENTS.md` curto (menos de 30 linhas): o que é e o tipo (cliente,
     produto, conteúdo, interno); uma seção "Antes de agir" dizendo que o que
     é o projeto e o que foi combinado está no `contexto.md`, que onde está e
     o que falta está no `andamento.md`, que texto ou peça pra fora segue a
     marca do projeto-pai (ou a `marca/` desta pasta, se ela tem identidade
     própria), que onde salvar segue a Tabela de destinos do `AGENTS.md` do
     projeto-pai e que decisão sobre esta pasta vai pras decisões do projeto
     com a marca de projeto que a Tabela de destinos do projeto-pai manda e o
     nome da pasta; uma seção "Regras desta pasta", lista
     vazia que cresce com o uso; a regra "sessão que mexeu aqui atualiza o
     `andamento.md` antes de fechar"; e a linha "skill só desta pasta mora em
     `.claude/skills/` daqui e aparece em 'Habilidades desta pasta' (seção que
     nasce com a primeira); com a sessão aberta no projeto-pai, ler o
     `SKILL.md` dela quando o pedido é desta pasta". A pasta `.claude/skills/`
     não se cria vazia.
   - `contexto.md`: o que é e o que precisa ser entregue; prazo, orçamento,
     ferramenta e regra ou órgão próprio, se houver; contato, se for cliente;
     e uma seção "Material de origem", onde transcrição, PDF ou e-mail do
     projeto entram destilados, cada linha com a data e o caminho da fonte.
   - `andamento.md`: "Onde está (AAAA-MM-DD)", com "pasta criada" e o
     primeiro passo que a pessoa citou; "Pendências", em checklist (as
     entregas, se for cliente); e "Feito", vazio.
   - Só se a pessoa disse que tem visual ou jeito de falar próprios:
     `marca/design-guide.md` e `marca/tom-de-voz.md` a partir dos do
     `_modelo/`, preenchidos com o que ela disse (a metade que ela não citou
     fica de fora: vale a do projeto-pai). Sem marca própria, nada de `marca/`.
     A lista de nomes (`marca/nomes.md`) fica só no projeto-pai, onde o vídeo
     se edita: nome próprio desta pasta entra na lista de lá.
3. Registrar a pasta na "Estrutura de pastas" do `AGENTS.md` do projeto-pai,
   uma linha, e, se for cliente, oferecer uma linha em `_contexto/empresa.md`
   do projeto-pai.
4. Encerrar: "Pasta criada em `<caminho>`. Pra trabalhar nela, abre a pasta
   do projeto [A] como sempre e fala do [nome]: o assistente lê o contexto da
   subpasta sozinho." Sem `.gitignore`, sem skill, sem ponte: tudo isso vem do
   projeto-pai. O backup do pai já cobre a subpasta.

Nome da subpasta em kebab case, sem acento nem caractere especial, pelo mesmo
motivo da regra de nome de pasta do Passo 3.

**Modo link (pasta que já existe).** Quando a pessoa diz que a pasta já
existe ("liga a pasta X", "/novo-projeto link X"), ou quando o `/compartilhar`
acha uma pasta sem os quatro arquivos: ler o que tem dentro, criar só o que
falta dos quatro arquivos do item 2 e registrar na Estrutura de pastas do
projeto-pai. O `contexto.md` nasce com o que dá pra deduzir dos arquivos que
já estão lá, cada linha com o caminho de onde saiu. Mostrar o que vai ser
criado, passar pela `/segunda-opiniao` e só gravar com o ok. Nunca mover,
renomear nem reescrever o que já estava dentro da pasta. Se a pasta
já tem linha na Estrutura de pastas, atualizar essa linha em vez de criar outra.
O modo link pula o Passo 0.5 e as perguntas da rota leve: o nome é o da pasta e
o resto se deduz dos arquivos dela e da busca do item 1. Pasta fora de qualquer
projeto: perguntar se ela entra num projeto (mover só com o sim) ou se merece
sala própria (rota completa).
