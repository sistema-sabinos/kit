---
name: iniciar
description: >
  Inicia a sessão carregando o contexto do negócio e mostrando onde o usuário parou; com
  bastão salvo, oferece retomar por ele. Use no começo de cada sessão nova, quando o
  usuário disser "bom dia, vamos trabalhar", "o que ficou pendente", "onde paramos" ou
  "continua de onde paramos".
---

# /iniciar, Começo de sessão

## O que fazer

0. Primeiro, conferir onde a conversa roda pela variável `CLAUDE_CODE_REMOTE`: `node -e "console.log(process.env.CLAUDE_CODE_REMOTE || '')"`. Saiu `true`: a conversa está rodando na nuvem, longe deste computador, sem o `.env`, a pasta-mãe e o backup automático. A primeira linha do resumo avisa "esta conversa está rodando na nuvem; abre uma conversa nova com o ambiente Local", e o resto do `/iniciar` segue. Saiu vazio: seguir calado. Antes de ler qualquer memória, trazer do GitHub o que outro computador (ou o sócio) mandou, senão a leitura sai velha: com repositório próprio (`git rev-parse --show-prefix` vazio; com texto, a pasta é pedaço de um repositório de fora, e aí nada se traz), remote e sem rebase ou merge pela metade, rodar `node .claude/hooks/auto-sync.mjs --trazer`, que completa o projeto que parou de baixar no meio neste computador, e depois `git pull --ff-only --quiet`. O primeiro responde `Nada parou no meio aqui`: seguir calado. `Tudo aqui`: uma linha no resumo, "este projeto tinha parado de baixar no meio neste computador; trouxe o resto". `Ainda falta` ou `erro:`: sem ler memória e sem oferecer `/setup`, resolver pela linha `não chegou inteiro` da tabela do `/syncar`. No pull, deu certo ou não tinha nada: seguir calado. Recusou porque os dois lados andaram: uma linha no resumo, "o GitHub tem coisa nova que ainda não juntei com a daqui; o `/syncar` junta com você". Sem internet: uma linha, "sem internet, li a versão deste computador". Sem repositório ou sem remote: calado. Nunca dizer "pull", "rebase" ou "merge" pra pessoa: é "trazer" e "juntar"
1. Verificar se existe `.backup-falhou` na raiz. Se existir, ler o arquivo: o backup
   automático não subiu pra nuvem, e isso entra no campo Backup do resumo, logo depois do aviso da nuvem do passo 0
2. Ler os recados: cada arquivo `.md` de `_memoria/recados/` (o `.gitkeep` não conta) é um aviso de robô ou de outra máquina, com `de:`, `quando:` e `precisa de ação:` no topo. Entram no resumo logo depois do backup. Projeto de antes da 4.3 pode ainda ter `robos/avisos-pendentes.md`: entra junto, e depois do resumo oferecer passar cada linha dele pra um recado; linha que já tem recado com o mesmo `de:`, `quando:` e texto não se converte de novo (dois avisos do mesmo robô no mesmo minuto são legítimos, por isso o texto entra na comparação). Convertidas as linhas, oferecer apagar o `robos/avisos-pendentes.md`, e só apagar com o sim. Se existir a pasta `robos/` com receitas (`.mjs`), rodar `node .claude/skills/agendar/scripts/agendador.mjs atrasados`: robô que parou de rodar entra no mesmo campo
3. Verificar se `_contexto/empresa.md` está configurado (sem `<!-- NOT CONFIGURED -->`)
4. O `AGENTS.md` e os cinco do começo de conversa (`_contexto/empresa.md`, `preferencias.md`, `estrategia.md`, `agora.md`, `autonomia.md`) já chegaram pela regra do começo de conversa: usar o que está na conversa, sem reler (reler custa mais de 4 mil tokens por sessão e não traz nada novo). Ler só o que ainda não foi lido nesta conversa, e o que o passo 0 trouxe de outro computador (`git diff --name-only ORIG_HEAD HEAD`, quando o pull trouxe alguma coisa)
5. Ler, se existirem, `_contexto/trilha.md` e `tarefas.md`
6. Apresentar o resumo e perguntar o que o usuário quer fazer. Se existir `.claude/bastao.md`
   (ponto salvo pelo `/bastao` numa conversa anterior), a pergunta vira: "Tem uma tarefa salva
   pra continuar: <o Objetivo geral do bastão, em uma linha>. Retomo dela?". Com o sim, seguir a retomada da
   skill `/bastao`
7. Se `_contexto/empresa.md` estiver com NOT CONFIGURED, esta pasta é o `_modelo/` ou uma cópia crua: avisar que o lugar de começar é a pasta-mãe, com `primeiro projeto`
8. Sem `.origem` na raiz e com a linha "Equipe e máquinas" no `_contexto/ferramentas.md`: este é um computador da equipe que ainda não se apresentou. Perguntar na primeira resposta qual nome da linha é este computador e gravar o `.origem` antes de qualquer escrita no diário (regra de começo de conversa do `AGENTS.md`; o passo a passo está na seção "Outro computador no mesmo projeto" do `/syncar`). Sem isso o diário e o backup saem assinados como `dono`
9. Diário de hoje escrito por outro computador: em `_memoria/diario/`, todo arquivo de hoje cuja origem não é a deste computador (o `AAAA-MM-DD.md` é do `dono`; o `AAAA-MM-DD-<nome>.md`, do computador `<nome>`; a deste computador está no `.origem`, e sem ele é `dono`). Cada um vira uma frase no resumo, no campo "Hoje em outro computador". Origem que começa com `robo-` ou que tem linha no `_contexto/automacoes.md` é rotina: vai pro campo Recados como "robô <nome> escreveu hoje", nunca pra "Hoje em outro computador"
10. "Onde paramos" velho: a data vem primeiro do `(AAAA-MM-DD)` no fim do Onde paramos do `agora.md`; só sem ela, do último commit que mexeu no `_contexto/agora.md` (`git log -1 --format=%cs -- _contexto/agora.md`; sem git, a data do arquivo). Com mais de 7 dias, o campo "Onde paramos" ganha no fim "(anotado em <data>, pode estar velho)"
11. Projeto com mais de 30 dias e nenhuma menção a `/faxina` no diário dos últimos 30 dias: uma linha no fim do resumo, "faz um mês sem faxina; quer rodar a `/faxina`? ela só mostra, e mexe com o seu sim"
12. Com a pasta `.claude/skills/caixa/`, rodar `node .claude/skills/caixa/scripts/caixa.mjs alertas`; com a `.claude/skills/mei/` e o `dados/mei.json`, também `node .claude/skills/mei/scripts/mei.mjs alertas`. Saída vazia: nada. Com saída, cada linha vira uma frase no campo "Dinheiro"
13. O começo da conversa trouxe o aviso "Ficou sem fechar" (hook do kit, a partir do diário): ele vira o campo "Ficou sem fechar" do resumo, com os dias e a oferta de fechar agora (`/atualizar`) ou dispensar, como manda a seção "Sessão que ficou sem fechar" do `/atualizar`
14. Decisão recente: ler só o fim do `_memoria/decisoes.md` (as linhas que começam com `- AAAA-MM-DD`). Das últimas linhas, vale a de data mais nova: se ela for de menos de 7 dias, vira o campo "Decidido há pouco", em uma linha, só o que se decidiu, sem o porquê. Sem o arquivo, sem linha datada ou com a mais nova de 7 dias ou mais: o campo some
15. Só com a pasta `.claude/skills/diretoria/` (projeto sem ela não ganha nenhuma das duas linhas), no máximo uma oferta por conversa, a primeira que valer:
    - **"Como foi?":** no `_memoria/decisoes.md`, a linha `[diretoria]` mais velha, de mais de 30 dias, que não é ela mesma uma linha "como foi" e que nenhuma linha `[diretoria] como foi "<começo dela>"` cita. Uma linha no fim do resumo: "faz um mês que você decidiu <a decisão, curta> com a Diretoria; quer ver como foi?". Com o sim, rodar a `/diretoria` pela entrada "Como foi?". Com o não, gravar a linha "como foi" com `dispensado`, no formato do Passo 7 da `/diretoria`, pra ela não voltar
    - **Check-up do mês do negócio:** projeto com mais de 30 dias, sem arquivo em `_memoria/diretoria/` dos últimos 30 dias e sem menção a "check-up do mês do negócio" no diário dos últimos 30 dias. Uma linha no fim do resumo: "faz um mês sem o check-up do mês do negócio; quer levar pra Diretoria? gasta de 10 a 20 conversas normais". Com o sim, rodar a `/diretoria` pela entrada do check-up. Com o não, uma linha no diário, `- HH:MM, check-up do mês do negócio oferecido, dispensado`, pra ela não voltar antes de 30 dias

## Se está configurado

Apresentar um resumo curto:

```
Contexto carregado.

**Nuvem:** [só aparece com o passo 0 dando `true`: "esta conversa está rodando na
nuvem; abre uma conversa nova com o ambiente Local"]
**Backup:** [só aparece se `.backup-falhou` existir: "o último backup no GitHub
falhou, seu trabalho está só neste computador. Rode /syncar pra resolver"]
**Recados:** [só aparece se houver recado ou se o `atrasados` apontar robô:
quantos recados, quantos com "precisa de ação: sim", o mais recente em uma
linha, e o nome de cada robô parado desde quando. Depois do resumo, perguntar
quais já foram tratados e apagar só esses]
**Negócio:** [nome e o que faz, em uma linha]
**Foco agora:** [prioridade principal do estrategia.md]
**Trilha:** [só aparece se `_contexto/trilha.md` existir e `etapa_atual` for menor que 10: "etapa N de 10, <nome da etapa>", e o que espera o contador se houver]
**Dinheiro:** [só aparece com saída do passo 12: quem está devendo há mais de 7 dias, DAS ou declaração do MEI chegando, teto do MEI acima de 70%. Depois do resumo, oferecer o `/cobrar` ou o `/mei`]
**Hoje em outro computador:** [só aparece com diário de hoje de outra origem: uma frase por computador]
**Ficou sem fechar:** [só aparece com o aviso do passo 13: os dias e "fecho agora pelo `/atualizar` ou dispenso?"]
**Decidido há pouco:** [só aparece com o passo 14: a decisão mais nova dos últimos 7 dias, em uma linha, sem o porquê]
**Onde paramos:** [do agora.md, a última coisa em andamento; omitir se vazio]
**Pendências:** [do agora.md, até 2 itens mais relevantes; omitir se não houver]
**Lembretes:** [preferência importante de escrita, se houver]

O que você quer fazer hoje?
[2 ou 3 sugestões, ver "Sugestões do dia"]
```

Até 8 linhas, fora as sugestões. Não reescrever o que está nos arquivos, só o essencial pra retomar.

## Sugestões do dia

Fecham a mensagem do resumo. As outras perguntas de depois do resumo (recados tratados, `/cobrar` ou `/mei`, nome deste computador) vão antes, em texto. As sugestões saem do "Onde paramos" e das Pendências do `agora.md` e do foco do `estrategia.md`: 2 ou 3, cada uma escrita como pedido completo, do jeito que a pessoa poderia ter pedido (o quê, de qual produto ou canal, como fica pronto). Com a ferramenta de pergunta com botão (`AskUserQuestion`), o "O que você quer fazer hoje?" vira a pergunta dela, com cabeçalho `Hoje`, e sai do bloco do resumo pra não aparecer duas vezes; cada sugestão vira uma opção com rótulo de até 5 palavras e o pedido completo na descrição, e o campo livre da ferramenta é o "ou escreve do seu jeito". Sem a ferramenta (no Codex, por exemplo), ou com 1 sugestão só, elas saem numeradas em texto (1, 2, 3) embaixo da pergunta, seguidas de "ou escreve do seu jeito", e a pessoa responde com o número. Com bastão salvo, a pergunta do passo 6 vem antes e as sugestões só aparecem se a pessoa não retomar. Sem nada no `agora.md` e no `estrategia.md`, fica só a pergunta.

## Se não está configurado

> "Essa pasta ainda não é um projeto configurado. O lugar de começar é a pasta-mãe (um nível acima), dizendo `primeiro projeto` por lá. Depois disso o /iniciar te mostra onde parou toda vez."

## Comportamento

- Tom direto, sem "Olá! Que bom te ver!"
- Não listar os arquivos lidos, só usar
- Se `tarefas.md` tiver itens em aberto relevantes pro momento, citar até 3
- Depois do resumo, esperar o usuário dizer o que quer
- Não inventar pendência pra parecer útil: campo sem nada some do resumo
