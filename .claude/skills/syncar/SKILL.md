---
name: syncar
description: >
  Salva o estado atual do workspace no GitHub (commit + push). Configura o git e o
  repositório na primeira vez, guiando quem nunca usou GitHub. Use quando o usuário
  chamar /syncar, disser "salva no github", "faz backup", "synca", "salva tudo".
---

# /syncar, Backup no GitHub

## O que faz

Garante que todo o trabalho da pasta está salvo num repositório GitHub **privado** do usuário. Na primeira vez, configura tudo do zero. Nas seguintes, é um commit com mensagem descritiva e push.

## Primeira vez (sem git configurado)

Explicar em uma frase antes de começar:

> "Vou criar um cofre na nuvem pro seu trabalho (chama GitHub, é grátis). Se o computador quebrar, nada se perde. Preciso que você crie uma conta, eu te guio."

Parou no meio de outra vez (pasta já ligada ao cofre e nada enviado: `git remote -v` mostra o `origin` e `git branch -r` não mostra nada): continuar do passo 7, mesmo com `.backup-falhou` na raiz.

1. Verificar se `git` está instalado; se não, a IA avisa e instala, como no `/setup` (Conferir os programas): no Windows pelo `winget install --id Git.Git -e --source winget --accept-source-agreements --accept-package-agreements --disable-interactivity` e a pessoa só clica em **Sim** na janela do Windows; no Mac a IA roda `xcode-select --install` e diz que abriu uma janela da Apple, pra clicar em **Instalar** e depois em **Concordo**. Nunca passar comando pra pessoa digitar no terminal
2. Configurar `user.name` e `user.email` se estiverem vazios (perguntar nome e email)
3. `git init` se a pasta não for repositório ou for pedaço de um repositório de fora (`git rev-parse --show-prefix` não vazio)
4. Se a pasta ainda não tiver `.gitignore`, criar com pelo menos: `.env`, `.env.*`,
   `node_modules/`, `*.log` e os formatos de vídeo e áudio (o GitHub recusa arquivo
   acima de 100 MB, e um vídeo baixado dentro da pasta derruba o backup inteiro).
   Se já existir, conferir que cobre isso e completar o que faltar, nunca sobrescrever
5. Guiar a criação do repositório **privado** no github.com (passo a passo com cliques, sem jargão). No fim o GitHub mostra o endereço do repositório (`https://github.com/<conta>/<nome>.git`): pedir pra copiar e colar aqui, e ligar a pasta a ele. Se `git remote -v` já mostrar um `origin` apontando pra outro lugar, primeiro `git remote remove origin` (trocar só o endereço, com o `set-url`, deixa o backup automático ligado, e ele manda tudo pro cofre novo antes da conferência do passo 7). Depois, `git remote add origin <endereço>`. Sem esse passo o push do passo 8 falha com "'origin' does not appear to be a git repository".
6. Resolver a autenticação **antes** do primeiro push, porque é aqui que trava. Senha
   de conta do GitHub não funciona mais desde 2021, e a mensagem de erro do git não
   explica isso:
   - **Windows:** o Git for Windows já instala o Git Credential Manager. O primeiro
     contato, a conferência do passo 7, abre o navegador sozinho e a pessoa só clica em
     autorizar. Não pedir senha nem token.
   - **Mac:** o git que vem com o macOS guarda a credencial no Keychain (`osxkeychain`),
     mas **não** faz o login pelo navegador, e a senha da conta o GitHub recusa. Antes
     do push, a IA avisa e instala o GitHub CLI, sem esperar resposta (`brew install gh` se já
     houver Homebrew; sem ele, baixar o instalador `.pkg` de cli.github.com e abrir com
     `open`, dizendo pra clicar em **Continuar** e **Instalar** e que a senha, se pedir,
     é a de ligar o Mac). Depois, último caso mastigado, porque o login é da pessoa: a
     IA roda `gh auth login --web --hostname github.com --git-protocol https` em segundo
     plano e `gh auth setup-git` quando ele terminar, lê na saída o código (8 letras e números, tipo ABCD-1234)
     e diz no chat: "Abre a página **github.com/login/device**, cola este código:
     **XXXX-XXXX** e clica em **Authorize**." Sem esse passo o push pede senha,
     recusa a senha certa e a pessoa acha que errou a conta.
7. **Conferir que o cofre é privado, antes de mandar qualquer arquivo.** Avisar em uma frase ("Vou conferir se o cofre está fechado. Se abrir a janela de login do GitHub, entra com a sua conta.") e rodar, daqui da pasta-mãe, `node _modelo/.claude/skills/syncar/scripts/conferir-cofre.mjs`. Ele olha o cofre sem login, depois com o login deste computador, e responde numa linha, com o motivo:

   <!-- comum:cofre -->
   - `privado`: seguir pro passo 8.
   - `publico`: parar, nada sobe. Dizer: "Esse cofre está aberto: se eu mandar agora, qualquer pessoa na internet vai poder ler o que está nesta pasta. Vamos fechar antes." E guiar, com o nome da tela em inglês e, entre parênteses, o da tela traduzida: "Abre o cofre no GitHub e clica em **Settings** (Configurações; se não aparecer, está nos três pontinhos). Desce até o fim, na **Danger Zone** (Zona de Perigo), clica em **Change visibility** (Alterar visibilidade) e escolhe privado (private). Confirma que é esse cofre, clica em **I have read and understand these effects** (Li e entendi esses efeitos) e em **Make this repository private** (Tornar este repositório privado)." Só o dono do cofre consegue fechar: no computador do sócio, avisar o dono agora. Rodar a conferência de novo: só com `privado` o envio segue. Cofre que já tinha arquivo enquanto estava aberto: fechar não apaga o que alguém já copiou, e chave que estava lá dentro se troca no serviço.
   - `publico` de propósito (site, projeto de código aberto): dizer o risco do mesmo jeito e sugerir um cofre aberto só pra isso e este fechado, porque ele leva a memória do negócio. Na conta grátis, o site publicado pelo GitHub Pages sai do ar quando o cofre dele fecha.
   - `nao-conferi`: dizer o motivo como veio, resolver (o endereço é o passo 5, o login é o passo 6; pasta que o Git não leu, o `git status` mostra o erro) e rodar de novo. Se o GitHub não responde ou pediu um tempo, a pessoa abre o cofre no navegador e lê a etiqueta ao lado do nome: **Private** (Privado) segue, **Public** (Público) é o `publico` acima. Sem uma das duas, nada sobe.
   <!-- /comum:cofre -->
8. `git add -A` (com a conferência do passo 1 de "Vezes seguintes"), primeiro commit, `git branch -M main` (o Git de algumas máquinas nasce com o branch `master`, e aí o push pra `main` falha com "src refspec main does not match any"), `git push -u origin main`

## Vezes seguintes

0. Antes de tudo, ver se tem algo pra subir: `git status --porcelain` sem nenhuma linha e a primeira linha do `git status -sb` com `...origin/` e sem a palavra `ahead` (ela aparece quando tem commit daqui que ainda não subiu). Com `.backup-falhou` na raiz ou recado `_memoria/recados/*-auto-sync-parado.md`, pular este passo e seguir "O envio automático parou". Nada pra subir: anotar o `git rev-parse HEAD`, rodar `git pull --ff-only` pra trazer o que o outro computador mandou e responder "Está tudo salvo no GitHub, não tinha nada novo pra subir." Se o pull trouxe arquivo, mais uma linha pela lista `git diff --name-only <HEAD anotado> HEAD`: "Veio do outro computador: README.md e .gitignore." Pull que falhou: dizer o motivo pela tabela de "O envio automático parou"; `--ff-only` recusado segue o roteiro de conflito de lá. Parar aqui, sem commit.
1. `git add -A`, e conferir o que vai subir antes do commit rodando `node _modelo/.claude/hooks/auto-sync.mjs --conferir` daqui da pasta-mãe: é a mesma conferência do backup automático dos projetos, lista sem commitar nada cada arquivo preparado com cara de chave ou acima de 50 MB, e sai 1 quando acha. Com `erro:` (sai 2), nenhum commit: resolver pelo motivo, na tabela de "O envio automático parou". Cada arquivo da lista sai com `git reset -q -- <arquivo>`, e a pessoa ouve o porquê em uma frase. Nunca procurar prefixo de chave com `grep` à mão: os próprios arquivos do kit citam os prefixos e sairiam do backup por engano. Nunca sobe
2. Commit com mensagem curta descrevendo o que mudou de verdade (não "updates")
3. `git push`. Recusado porque o outro computador mandou antes: `git pull --rebase` e `git push` de novo, e dizer em uma linha o que veio de lá ("trouxe 2 arquivos mudados no outro computador: README.md e .gitignore", pela lista `git diff --name-only ORIG_HEAD HEAD`). Conflito no pull: seguir "O envio automático parou", abaixo.
4. Confirmar quantos arquivos subiram e os principais pelo nome, pela lista do `git diff --name-only origin/<ramo>...HEAD` anotada logo antes do `git push` do passo 3, com o `origin/<ramo>` que aparece depois de `...` na primeira linha do `git status -sb`: ela conta o commit de agora e os que já esperavam pra subir. "Salvo. Subiram 7 arquivos: agora.md, o diário de hoje e o roteiro do vídeo, e mais 4." No máximo 3 nomes; o resto vira "e mais N".

Conferir que o push **realmente** subiu (`git status` sem "ahead of origin"), nunca
supor pelo comando não ter reclamado. Se o push falhou, dizer o que aconteceu em
português e resolver junto: backup que falha calado é pior que backup nenhum, porque
a pessoa para de fazer cópia acreditando que está coberta.

Quando o push completa, apagar o arquivo `.backup-falhou` da raiz, se existir: é a
marca que o auto-sync deixa quando não conseguiu subir, e é ela que dispara o aviso
no começo das sessões seguintes.

Quando o `.backup-falhou` diz que o `.gitignore` deixou de barrar o `.env` (outro motivo:
senha recusada vai pelo passo 6, internet fora espera e tenta o `git push` de novo): nada subiu, pra chave não ir pro GitHub. Acrescentar no fim do `.gitignore` as linhas `.env` e `.env.*`
(ou repor o arquivo pelo passo 4), mostrando o antes e o depois, e conferir com
`git check-ignore --no-index .env .env.local`, que tem de responder os dois nomes. A
próxima resposta já manda o backup sozinha. Projeto da pasta-mãe com o mesmo aviso: o
`/syncar` aberto na pasta do projeto resolve.

## O envio automático parou

Quando existe `.backup-falhou` na raiz, ou um recado `_memoria/recados/*-auto-sync-parado.md`, ou a pessoa diz que o backup parou, ou o pull do passo 0 ou do passo 3 falhou.

1. Ler o `.backup-falhou` e o recado, se existir, e dizer em uma frase o que houve, sem jargão. Só quando existe o recado `*-auto-sync-parado.md`, ou o `.backup-falhou` fala em `Conflito`, dizer: "o outro computador mudou o mesmo pedaço de arquivo que você, e eu nunca escolho entre duas versões do mesmo pedaço sem você olhar. Nada se perdeu." Sem conflito, ler a causa no `.backup-falhou` (ou na saída do pull que falhou) e dizer em uma frase simples, pela tabela:

   <!-- comum:tabela-erro -->
   | o git diz | pra pessoa |
   |---|---|
   | `Authentication failed`, `could not read Username` | "o GitHub não reconheceu este computador; vamos refazer o login" |
   | `Could not resolve host`, `Failed to connect` | "sem internet agora; o trabalho está salvo aqui e sobe quando a conexão voltar" |
   | `Repository not found` | "o GitHub não achou o cofre: foi apagado, renomeado, ou este login não tem acesso a ele" |
   | `Please tell me who you are`, `empty ident name` | "falta o seu nome e email no Git deste computador" |
   | `does not appear to be a git repository` | "esta pasta ainda não está ligada ao cofre; me passa o endereço do repositório" (passo 5 da "Primeira vez") |
   | `rejected`, `fetch first` | "o outro computador mandou antes; vou trazer e juntar" |
   | `exceeds`, `larger than 100` | "tem um arquivo grande demais pro GitHub; ele precisa sair da pasta" |
   | `deixou de barrar` | "o arquivo que diz o que fica fora do backup deixou o arquivo das suas chaves passar; conserto ele antes de mandar qualquer coisa" |
   | `index.lock` | "outro programa está mexendo no backup desta pasta, ou fechou no meio e deixou a trava dele; a próxima resposta tenta de novo" (se repetir, fechar com a pessoa o outro programa que usa o Git nesta pasta; trava esquecida sai sozinha depois de meia hora) |
   | `adding files failed` | "tem um arquivo que o computador não deixou copiar, quase sempre aberto em outro programa; feche ele e eu tento de novo" (o nome dele está na linha de cima do erro; com `Filename too long` nela, é nome comprido demais pro Windows: encurtar o do arquivo ou o das pastas, e `git rm -q --cached -- <caminho antigo>` se o nome comprido já estava na nuvem) |
   | `não chegou inteiro` | "este projeto parou de baixar no meio neste computador; trago o que falta, sem mexer no que você já fez aqui" (o `auto-sync.mjs` do passo 1 de "Vezes seguintes", com `--trazer <pasta>` no lugar do `--conferir` e 10 minutos de prazo no terminal; enquanto ele disser `Ainda falta`, rodar de novo, que continua de onde parou, e com `O Git parou em`, resolver o motivo antes. Arquivo que veio cortado volta inteiro sozinho, e nenhum outro se apaga: o que a tela diz que `ficaram como estavam` mudou neste computador, e o `git diff` de cada um mostra se junto sumiu pedaço que ninguém tirou. Antes do `Tudo aqui`, nenhum outro comando do Git nessa pasta: até lá o backup dela espera de propósito, porque pro Git o que não chegou foi apagado. Se o Git reclamar da trava, a linha do `index.lock` acima) |
   | `would be overwritten` | "chegou do outro lado um arquivo que aqui já existe fora do backup; guardo o daqui com outro nome, puxo e junto os dois com você" |
   | `ETIMEDOUT` | "o envio demorou demais no fim de uma resposta; vou mandar por trás, e você segue trabalhando" (se o aviso diz que o envio parou, `git push` em segundo plano, que não tem prazo; se diz que o tempo acabou na cópia, antes os passos 1 e 2 de "Vezes seguintes", com 10 minutos de prazo no primeiro) |
   | `pack exceeds maximum allowed size` | "é coisa demais pra um envio só, porque o GitHub aceita até 2 GB por vez; vou mandar em partes" (`git reset -q "@{u}"`, que só desfaz o commit, e os passos 1 a 3 de "Vezes seguintes" com uma pasta por vez, tudo na mesma resposta: o backup do fim dela juntaria o que sobrou num commit só) |
   | `dubious ownership` | "esta pasta veio de outro computador, e o Git daqui não quis abrir; vou liberar ela" (`git config --global --add safe.directory "<o caminho que está no erro>"`) |
   | `O primeiro envio desta pasta` | "o cofre desta pasta ainda não recebeu nada; vou conferir se ele está fechado e mandar o primeiro" (passos 7 e 8 da "Primeira vez") |
   | `não consegui tirar do envio` | "tinha um arquivo que não pode subir e o Git não deixou separar, então segurei tudo; a próxima resposta tenta de novo" (se repetir, o passo 1 de "Vezes seguintes") |
   | `não respondeu na conferência` | "o Git travou na hora de conferir o arquivo das chaves e nada saiu; a próxima resposta tenta de novo" (se repetir, rodar `git check-ignore --no-index .env` e ler o erro) |
   <!-- /comum:tabela-erro -->

   `git pull --ff-only` recusado (`Not possible to fast-forward`): os dois computadores mexeram na pasta-mãe, e o caminho é o conflito do passo 3, abaixo. `.backup-falhou` com a frase `Arquivos da pasta-mae ficaram fora do backup.`: o backup automático segurou arquivo com cara de chave ou acima de 50 MB pra ele não subir, a lista vem logo abaixo da frase, e o caminho é o passo 2.
2. `.gitignore` que não barra o `.env`: o parágrafo de "Vezes seguintes" que começa por "Quando o `.backup-falhou` diz". Motivo sem conflito (senha, internet, repositório apagado ou renomeado, ou `user.name` e `user.email` do Git vazios, comum num segundo computador): resolver pelo passo 2 (identidade) ou pelo passo 6 (autenticação) da "Primeira vez" e testar com `git push`. Cofre novo no lugar do apagado: em vez do `git push`, os passos 5, 7 e 8 da "Primeira vez". Rebase pela metade (o `.backup-falhou` diz isso): não rodar `git pull --rebase` de novo (com rebase em andamento ele falha), começar pela lista de conflitos do passo 3 (`git diff --name-only --diff-filter=U`) e seguir até o 6, ou desfazer com `git rebase --abort`, que volta tudo como estava. Arquivo segurado (a frase `Arquivos da pasta-mae ficaram fora do backup.`): resolver cada arquivo da lista com a pessoa, a chave pelo caminho da primeira linha de "Regras" (ela cola no `<projeto>/.env` e a chave sai do arquivo só com `bate`) e o arquivo grande pra fora da pasta-mãe; depois seguir "Vezes seguintes" do passo 1 ao 4, com o `--conferir` do passo 1 saindo 0, sem lista (sem nada pra commitar, porque o arquivo só saiu da pasta, pular só o commit; o push do passo 3 segue, porque o backup pode ter commitado outros arquivos antes de parar, e o `git status -sb` sem `ahead` diz que não há o que subir), e fechar pelo passo 6.
3. No rebase os lados do git vêm invertidos: o bloco de cima dos marcadores (HEAD) é o que veio do GitHub, ou seja o de lá, e o de baixo é o commit daqui; confirmar pelo `git log` (as mensagens `auto-sync <origem>`) antes de mostrar as duas versões pra pessoa. Conflito sem rebase em andamento: antes, commitar o que estiver pendente (`git add -A` com a conferência do passo 1 de "Vezes seguintes", e commit pelo passo 2), porque o pull recusa pasta com mudança solta, e depois `git pull --rebase`. Arquivo segurado continua solto e o pull recusaria por causa dele: resolver o segurado com a pessoa primeiro (chave pro `.env` do projeto, arquivo grande pra fora da pasta), pela lista do `.backup-falhou`. Rebase já em andamento (o caminho do passo 2): nada de commitar nem de puxar, começar direto pela lista. Pra cada arquivo da lista `git diff --name-only --diff-filter=U`, mostrar em linguagem simples o que cada lado escreveu (o daqui e o de lá), sem os marcadores do git na frente da pessoa, e perguntar: fica o daqui, fica o de lá, ou junta os dois. Em ata e anotação (`_memoria/`) o normal é juntar, porque os dois lados só acrescentaram: fica tudo, em ordem de data. Arquivo que os dois lados reescrevem (`.gitignore`, `AGENTS.md`, arquivo de `agentes/`) é diferente: antes de juntar, copiar o arquivo como está pra `<arquivo>.antes-de-juntar` (o `.gitignore` da pasta-mãe deixa a cópia fora do backup), juntar com cada seção aparecendo uma vez só, e apagar a cópia quando a pessoa confirmar que ficou certo. Nunca escolher sozinho e nunca apagar o lado de ninguém.
4. Gravar o arquivo resolvido, `git add <arquivo>` e, antes de continuar, o `--conferir` do passo 1 de "Vezes seguintes", porque juntar os dois lados pode passar de 50 MB ou trazer chave colada: saindo 1, parar sem `rebase --continue` e resolver com a pessoa o arquivo da lista (chave pro `.env` do projeto, arquivo grande pra fora da pasta-mãe); saindo 0, `git -c core.editor=true rebase --continue` (sem abrir editor). Repetir até acabar.
5. `git push` e conferir `git status` sem "ahead of origin".
6. Apagar o recado e o `.backup-falhou` (o do arquivo segurado só depois que o `--conferir` saiu 0). Os dois ficam só neste computador, fora do backup (o `.gitignore` barra), então apagar não gera commit. Se o `git status` ainda mostrar o recado apagado (`.gitignore` antigo, que deixava ele subir), commit `envio automático retomado` e `git push`.

Desistir no meio: `git rebase --abort` volta tudo como estava, sem perder nada. Fechar com uma linha de prevenção: conflito nasce de dois computadores mexendo no mesmo arquivo na mesma hora; combinar em qual deles se mexe na pasta-mãe evita a maioria.

## Regras

- **Nunca** commitar `.env` nem arquivo com chave ou senha. Se aparecer chave em arquivo rastreado, avisar e mostrar arquivo e linha (nunca o valor); a IA roda, aqui na pasta-mãe, `node _modelo/.claude/skills/conectar/scripts/chave.mjs abrir NOME --arquivo <projeto>/.env`, que abre o `.env` do projeto que usa a chave com a linha pronta, e a pessoa cola ali, salva e fecha; a IA roda `node _modelo/.claude/skills/conectar/scripts/chave.mjs bate NOME --arquivo <projeto>/.env --em <arquivo>:<linha>` e só com `bate` tira a chave do arquivo, antes de commitar (a IA nunca grava valor no `.env`). Senha de site em arquivo: igual à chave, com o mesmo `abrir` e o mesmo `bate` antes de tirar do arquivo; senha de site também vai no `.env`, e a IA lê de lá só pra fazer o login, sem mostrar no chat
- Repositório sempre privado por padrão, e conferido no passo 7 da "Primeira vez" antes do primeiro envio
- Nunca forçar o envio (`--force`) nem apagar o lado de lá pra o envio passar: esse atalho é o que perde o trabalho do outro computador
- Nunca `git reset --hard`, `git checkout -- .` nem `git clean`: apagam o trabalho que ainda não subiu. Pra voltar atrás no meio de uma junção, só `git rebase --abort`
- Se o auto-sync (hook) estiver ligado, o /syncar manual serve pra commit com mensagem descritiva; não duplicar avisos sobre salvar
