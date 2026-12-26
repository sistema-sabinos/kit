### Extrato do banco (depois da loja)

Os caminhos deste bloco partem da pasta-mãe (a raiz do SabinOS). Quem lê de dentro de um projeto (a `/mapear`, o `/atualizar-sabinos`) acha a origem um nível acima, em `../` (`_modelo/.claude/skills/` vira `../_modelo/.claude/skills/`), e copia pra dentro da pasta do projeto.

Perguntar na conversa, no formato de 4 partes:

> "Tenho um pacote que puxa as movimentações da conta do banco da empresa pelo Open
> Finance, só pra ler: ele nunca paga, transfere nem muda nada no banco. Junta tudo num
> caderno no seu computador, confere o saldo com o que o banco informa, fecha o mês por
> categoria e bate cada entrada e saída com as contas que você tem pra pagar e receber: as
> anotadas aqui ou as do sistema ou planilha que você já usa. A conexão é pelo Pluggy Passport, que é grátis e fica no seu nome. Quer que eu
> instale?
>
> Pergunto porque ligar o banco leva uns 20 minutos no navegador, com o app do banco na
> mão, e só vale se você quer acompanhar o dinheiro da empresa por aqui.
>
> Tipo: 'quero', 'quero, mas me explica o Pluggy Passport', ou 'agora não'."

Resposta positiva: copiar pro projeto as pastas `extrato` e `conciliar` de `_modelo/.claude/skills/`. O
extrato usa os scripts do caixa: se o projeto ainda não tem o pacote de loja, copiar junto
as três pastas dele (`atendimento`, `caixa` e `cobrar`), e a `transcribe` se ainda não estiver
no projeto, dizendo que elas ficam quietas até alguém chamar o `/caixa`. Nunca copiar arquivo
terminado em `.test.mjs`.

O `.gitignore` do projeto precisa da linha `dados/extrato/` (sem ela, o `/extrato` recusa
buscar o banco): se faltar, acrescentar no fim do arquivo, depois de toda linha que começa
com `!`, mostrando o antes e o depois.

E em seguida:

- Na seção "Estrutura de pastas" do `AGENTS.md` do projeto, uma linha:

    - pacote extrato: `dados/extrato/` (o que veio do banco, o caderno, as regras de categoria, as contas e a conciliação), só neste computador e fora do backup

- Em `_contexto/ferramentas.md`: `| pacote extrato | instalado | <AAAA-MM-DD> | falta ligar o banco pelo Pluggy Passport |`
- Em `tarefas.md`: "ligar o banco: rodar `/extrato` e seguir a primeira vez".

Depois dos registros, perguntar se dá pra ligar o banco agora (uns 20 minutos, com o app do
banco à mão). Com o sim, ler `.claude/skills/extrato/SKILL.md` do projeto e seguir "Do sim ao
primeiro resumo", do cadastro no Pluggy Passport ao primeiro resumo do mês, emendar no `/conciliar` ("Primeira vez"), e tirar a linha do
`tarefas.md` quando acabar. Sem tempo agora, a linha do `tarefas.md` fica, e o próximo
`/extrato` começa por ela. No `/setup` e no `/novo-projeto`, essa pergunta fica pro fim, depois
que o projeto estiver criado.

Resposta negativa: não copiar nada, e anotar em `tarefas.md` que o pacote extrato existe e
pode ser instalado depois pelo `/mapear`.
