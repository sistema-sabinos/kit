### Criar app (depois da loja)

Os caminhos deste bloco partem da pasta-mãe (a raiz do SabinOS). Quem lê de dentro de um projeto (a `/mapear`, o `mercado-livre`, a `comecar-a-vender`, o `/atualizar-sabinos`) acha a origem um nível acima, em `../` (`_modelo/.claude/skills/` vira `../_modelo/.claude/skills/`, `.claude/skills/setup/referencias/` vira `../.claude/skills/setup/referencias/`), e copia pra dentro da pasta do projeto.

Perguntar na conversa, no formato de 4 partes:

> "Tenho também um pacote pra criar um app ou sistema seu, do estudo de um app que já
> existe até o seu no ar com marca própria: planeja, monta, testa, faz a página de venda e
> publica. Montar é grátis; o que custa (domínio, hospedagem paga, conta nas lojas de
> celular, taxa do INPI) é sempre avisado antes, com o valor, e só anda com o seu ok.
>
> Pergunto porque ele é grande (dez comandos que trabalham juntos) e gasta bastante do seu
> plano Claude enquanto o app é construído, então só entra se fizer sentido.
>
> Tipo: 'quero, tenho uma ideia de app', 'quero conhecer, mas sem pressa', ou 'agora não'."

Resposta positiva: copiar pro projeto as dez pastas inteiras de `_modelo/.claude/skills/`
(`app-estudar`, `app-planejar`, `app-visual`, `app-construir`, `app-servidor`,
`app-testar`, `app-comparar`, `app-marca`, `app-lancar`, `app-publicar`). Nunca copiar
arquivo terminado em `.test.mjs` nem pasta `node_modules/`. O pacote vai inteiro ou não
vai: as skills dividem a biblioteca de scripts da `app-estudar` e a `app-publicar` chama os
scripts de três outras. A `ler-avaliacoes`, que o pacote usa na etapa 2, já vem com as
skills base. Depois:

- Na seção "Estrutura de pastas" do `AGENTS.md` do projeto, uma linha:

    - pacote criar app: `app/` (estudo, plano, avaliações, marca e ficha) e `app/codigo/` (o código do app, que vai pro backup junto), criados pela `/app-estudar` na primeira vez

- Em `_contexto/ferramentas.md`: `| pacote criar app | instalado | <AAAA-MM-DD> | contas de hospedagem e pagamento se criam pela /app-servidor, uma por vez |`
- Em `tarefas.md`: "rodar `/app-estudar` com o nome ou o link do app que serve de referência".
- Se o `.gitignore` do projeto não tem a linha `.next/` (projeto que veio de versão antiga), aplicar a entrada `gitignore-criar-app` de `_ferramentas/mudancas.md`, mostrando o antes e o depois. Sem ela, a pasta de build do app sobe pro backup, e o ícone, a fonte e as mudanças de banco de `app/codigo/` ficam de fora.

Resposta negativa: não copiar nada, e anotar em `tarefas.md` que o pacote criar app
existe e pode ser instalado depois pelo `/mapear`.
