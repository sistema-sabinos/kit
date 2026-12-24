---
name: atualizar-sabinos
description: >
  Traz pra este projeto as melhorias da versão nova do SabinOS sem mexer no que é seu, só
  com o que você aprovar. Use quando o usuário disser "atualiza o SabinOS",
  "tem versão nova?", "puxa as melhorias", "atualiza o sistema". Na pasta-mãe (a que tem
  _modelo/) é a /atualizar-kit.
---

# /atualizar-sabinos, versão nova sem perder nada

## O que faz

Dentro do projeto tem duas coisas misturadas: o que veio do SabinOS (os comandos,
as regras de segurança) e o que é seu (o contexto, a marca, as skills que você
criou, o trabalho feito). Esta skill troca só a primeira parte.

Pra saber se você mexeu num arquivo, ela usa a impressão digital dele: um código
tirado do conteúdo, que muda se muda uma vírgula. Bateu com alguma versão do
SabinOS, ninguém mexeu e dá pra trocar. Não bateu, você personalizou, e ela
pergunta antes.

## Passo 1, tem versão nova?

Os comandos de baixar e descompactar (Passo 1 e Passo 2) rodam pela ferramenta
Bash; no Windows ela é o Git Bash, que vem com o Git. Pela ferramenta PowerShell
eles quebram: o `curl` do PowerShell 5.1 é outro comando e a linha do `tar.exe`
entre aspas não roda.

1. Versão deste projeto: campo `versao` do `.sabinos/instalado.json`. Sem esse
   arquivo, dizer "ainda sem registro de versão".
2. Última versão publicada:
   `curl -fsSL https://raw.githubusercontent.com/sistema-sabinos/kit/main/VERSAO`
3. Igual: "Você já está na última versão (X). Nada a fazer." e encerrar.
4. Publicada **mais antiga** que a do projeto: avisar ("o projeto está na X e a
   publicada é a Y, mais antiga") e perguntar se é isso mesmo antes de seguir.
5. Sem internet ou erro: explicar em português o que aconteceu e parar.
6. Tem versão nova: antes de qualquer coisa, deixar a escolha com a pessoa ("se o
   sistema está te atendendo, pode ficar como está; atualizar traz melhorias e
   você escolhe uma por uma"), e seguir só com o sim.

## Passo 2, baixar pra uma pasta temporária

Nada é baixado pra dentro do projeto.

1. Pasta temporária do computador: `node -e "console.log(require('os').tmpdir())"`.
   Chamar de `<tmp>`.
2. Baixar a versão marcada (troque `<v>` pelo número do Passo 1):
   `curl -fsSL -o "<tmp>/sabinos-<v>.zip" https://github.com/sistema-sabinos/kit/archive/refs/tags/v<v>.zip`
   Sem internet ou erro: explicar em português o que aconteceu e parar.
3. Descompactar: no Windows `"C:/Windows/System32/tar.exe" -xf "<tmp>/sabinos-<v>.zip" -C "<tmp>"`, no Mac `unzip -q -o "<tmp>/sabinos-<v>.zip" -d "<tmp>"`.
   No Windows vai o caminho completo porque, no terminal do Git, o `tar` comum é
   outro programa e não abre zip.
4. O kit baixado é a pasta `<tmp>/kit-<v>`, com o número exato do Passo 1 (pode
   haver pasta `kit-` de download antigo ao lado). Chamar de `<kit>`. Sem
   `_ferramentas/atualizar-projeto.mjs` dentro dela, parar: o download não é um
   kit SabinOS.

Aqui nada de baixar e rodar direto (`curl ... | bash`): o arquivo vem só deste
endereço fixo, fica salvo numa pasta e roda pelo `node`, e dá pra conferir antes
de rodar. Nunca usar outro endereço.

## Passo 3, montar o plano e mostrar

1. Da pasta do projeto: `node "<kit>/_ferramentas/atualizar-projeto.mjs" plano .`
2. Traduzir a saída pra linguagem de gente, curto:

   > "Achei a versão 3.6. O que muda aqui:
   > **Troca sem perguntar** (ninguém mexeu): `/iniciar`, `/mapear`
   > **Novo:** um arquivo novo do `/assistir-video`
   > **Você mexeu, preciso que decida:** `/bastao`
   > **Saiu do SabinOS:** `/setup` (sugiro tirar)
   > Nada do que é seu entra na troca. Posso seguir?"

   Quando o plano imprimir a linha que começa com `Historico do app:`, mostrar
   sempre essa parte, antes do "Posso seguir?", em palavras simples: o aplicar
   vai fazer o Claude guardar as conversas por 14 dias neste computador, no app e no VS Code ou terminal, e, se ainda não tem idioma escolhido, deixar o Claude e o microfone do chat em português. O sim
   do "Posso seguir?" vale pra isso também, porque o aplicar grava junto. Se a
   pessoa não quiser os 14 dias, dizer que eles vêm com a troca e perguntar se
   segue assim ou deixa a atualização pra depois.

   Quando imprimir a linha que começa com `Padroes do Claude:`, contar junto, em uma
   frase simples: a atualização liga no computador inteiro o Remote Control (usar
   esta conversa pelo app do Claude no celular), com aviso no celular, e o modo bypass (o Claude trabalha
   sem pedir permissão), e deixa o Opus no nível médio. Vem com a troca, como os 14
   dias, e dá pra desligar depois.

3. "Componentes que o projeto ainda não tem": oferecer cada um numa linha, com o
   que ele faz, e perguntar quais entram. Pergunta no formato de 4 partes (a
   pergunta, uma linha de por que está perguntando, 2 ou 3 exemplos de resposta,
   e repergunta se vier vaga). Com escolha, rodar de novo com
   `--componentes nome1,nome2`. Esse `--componentes` vai em toda rodada nova do
   `plano` daqui pra frente (inclusive se precisar refazer o plano), senão a
   escolha se perde. "Entra junto por dependência": avisar em uma linha.
   O `mei` só se oferece a quem é MEI: ler a linha **Registro:** do
   `_contexto/empresa.md` e, sem ela, fazer antes a pergunta do regime do bloco "Loja"
   de `../.claude/skills/setup/referencias/pacote-loja.md` e gravar a linha com a resposta. Com `regime a conferir`,
   lembrar em uma linha a tarefa de descobrir o regime, sem perguntar de novo. Vale
   também quando entra o `loja`, porque o `/caixa` usa essa linha.
4. Cada "você mexeu": mostrar em prosa o que a versão da pessoa tem de diferente e
   o que a nova traz. Perguntar por arquivo: "fica a sua" ou "pega a nova".
5. Cada "saiu do SabinOS": perguntar pelo nome. Só sai com sim nominal.

## Passo 4, aplicar

`node "<kit>/_ferramentas/atualizar-projeto.mjs" aplicar . --tambem <caminhos>`

Em `--tambem`, só os caminhos que a pessoa aprovou no Passo 3 (os "pega a nova" e
os "pode tirar"), separados por vírgula. Sem nenhum, rodar sem `--tambem`.

O motor guarda cópia de tudo que vai mudar em `.sabinos/antes-<versão>-<data>/`
antes de mexer. Dizer isso à pessoa.

As linhas que começam com `Remote Control ligado`, `Avisos no celular ligados` e
`Bypass ligado` contam o que passou a valer no computador, pra que serve e como
desligar: mostrar uma vez só,
inteiras, como vieram, com qualquer outra linha que sair junto. Atualizando vários projetos na mesma conversa, elas só saem
no primeiro.

## Passo 5, mudanças que pedem conversa

1. Da pasta do projeto: `node "<kit>/_ferramentas/atualizar-projeto.mjs" pendentes .`
   (o motor do kit baixado, nunca a cópia em `.sabinos/`). Ele imprime a seção
   "Como usar" do `mudancas.md`, uma linha por mudança que falta decidir e, no
   fim, `faltam N`. Nunca abrir o `mudancas.md` inteiro.
2. Seguir o "Como usar" que saiu: no máximo 3 por vez, cada uma contada como
   novidade pela frase do **Pra você**, antes e depois na tela, aplicar com o sim,
   testar e registrar. Pra aplicar uma, `pendentes . --id <id>` traz a entrada
   inteira.
3. `faltam 0`: dizer que não tem mudança pra conversar e seguir pro Passo 6.

## Passo 6, conferir e fechar

1. `node "<kit>/_ferramentas/atualizar-projeto.mjs" conferir .` precisa dizer
   "Tudo em dia com o kit". Se disser o que falta, mostrar e resolver antes de
   fechar.
2. Se o projeto tem `.claude/settings.json`, conferir que continua JSON válido:
   `node -e "JSON.parse(require('fs').readFileSync('.claude/settings.json','utf8'))"`.
3. Anotar no diário de hoje (`_memoria/diario/AAAA-MM-DD.md`, ou `AAAA-MM-DD-<origem>.md` quando o `.origem` existe e é diferente de `dono`; criando a pasta e o arquivo com `# AAAA-MM-DD` se faltar): `- HH:MM, SabinOS atualizado pra <v> [atualização do SabinOS]: <o que entrou em uma linha>` (o rótulo entre colchetes faz o aviso de sessão sem fechar ignorar a linha). Mudança do `mudancas.md` que a pessoa recusou vira linha no `_memoria/decisoes.md`, no formato do cabeçalho dele, com o motivo dela.
4. Fechar: "Pronto, projeto na versão <v>. A pasta-mãe (de onde nascem os
   projetos novos) continua na versão dela; antes de criar outro projeto, rode
   `/atualizar-kit` lá. Se algo ficou estranho, é só pedir
   'desfaz a atualização' que eu volto tudo como estava. Esse processo fechou,
   abre uma conversa nova." O download fica na pasta temporária do computador
   (uns 10 MB, o zip e a pasta aberta) e pode ser apagado à mão quando quiser.

## Desfazer

Pedido de desfazer: `node .sabinos/atualizar-projeto.mjs desfazer .` (o motor
fica guardado no projeto justamente pra isso). Volta os arquivos de antes, inclusive
`AGENTS.md` e `settings.json`, e apaga o que tinha entrado. Antes de voltar, ele guarda o estado de agora em `.sabinos/antes-desfazer-<data>/`, então até o desfazer tem volta. Mostrar a saída.

Se o `aplicar` falhou no meio e foi rodado de novo, existem duas cópias `antes-<v>-` da mesma versão `<v>`: a volta ao estado original é pela mais antiga **dessa versão**, com `node .sabinos/atualizar-projeto.mjs desfazer . --backup <nome>`. Cópia de outra versão (por exemplo a da instalação) fica de fora.

## Regras

- Nada do que é da pessoa muda sem aprovação: só o "troca sem perguntar", que ela
  aprova de uma vez no Passo 3, entra sem pergunta por arquivo
- "Pode fazer tudo" ou "decide você" vale só pro grupo que está na tela: o
  "troca sem perguntar" do Passo 3 ou as até 3 mudanças do Passo 5 que estão
  sendo mostradas. Arquivo que a pessoa mexeu, o que saiu do SabinOS e o que
  grava fora da pasta continuam com pergunta pelo nome, um por um; o prazo das
  conversas é a exceção, vai com o sim do Passo 3
- Endereço fixo, `github.com/sistema-sabinos/kit`; nunca outro
- Nada fora da pasta do projeto, fora a pasta temporária do download e o que o
  plano avisa pelo nome antes e só grava com o sim: o prazo das conversas
  guardadas e o idioma português (só se não tem outro) no `~/.claude/settings.json` do computador, os
  padrões do Claude (Opus, Remote Control e bypass) no mesmo arquivo e nas configurações do VS Code, o bloco do
  `~/.claude/CLAUDE.md` e a troca do servidor do navegador no `~/.claude.json`
  e no `settings.json` da pasta `.claude` do usuário
- Falar como gente: "impressão digital", "cópia de segurança", "juntar os dois
  textos"; nunca "hash", "merge", "diff"
- Se a trava barrar algum comando no caminho, dizer o nome da trava e da regra
  e decidir o próximo passo como manda a regra Travas do `AGENTS.md`
