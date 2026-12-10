---
name: segunda-opiniao
description: >
  Passa a proposta por um revisor que não viu a conversa, atrás de contradição, furo e
  suposição sem prova. Use antes de pedir o ok de algo de risco alto (não tem volta ou
  gasta dinheiro fora da permissão), uma vez quando nasce permissão nova no
  `_contexto/autonomia.md`, quando a skill da tarefa mandar, e quando o usuário disser
  "revisa isso", "tem furo nisso?", "pede uma segunda opinião".
---

# /segunda-opiniao, um olhar de fora antes do ok

Quem montou a proposta passou a conversa inteira convencido dela, e é aí que o
furo se esconde. Antes de pedir o ok, a proposta vai pra um revisor de contexto
limpo: alguém que não viu a conversa, recebe só o que a pessoa pediu e o que vai
ser feito, e tem a ordem de achar o que está errado. A pessoa recebe a proposta
já corrigida e, em linguagem simples, se o revisor aprovaria e por quê.

Uma revisão custa caro (uma rodada medida passou de 100 mil tokens e um minuto e
meio de espera), então ela fica pro que pesa e pro que a pessoa pede. Entra
sempre, sem precisar pedir:

- antes do ok de tudo que é de risco alto: o que não tem volta (apagar de vez),
  gasto que passa do teto ou que a permissão do
  `_contexto/autonomia.md` não cobre (o crédito avulso do Codex entra aqui, e
  pede o "pode ir"), domínio e cartão, verba total maior de campanha, e a estrutura de pasta e o pacote de skills que
  o `/setup` e o `/novo-projeto` criam (a mesma lista da seção "Risco alto" do
  `detalhe-regras.md`);
- uma vez quando nasce permissão nova no `_contexto/autonomia.md`, antes de
  gravar: a revisão olha a permissão inteira (a área, o que ela pode e o teto), e
  o uso dela depois segue sem revisão a cada vez;
- quando a skill da tarefa manda passar por aqui num passo dela;
- quando a pessoa pede ("revisa", "se autorrevisa", "se autoverifica", "tem furo
  nisso?").

O resto (uma linha de memória, um texto curto, uma mudança que tem volta, o que a
permissão já cobre) segue sem revisão: o ok da pessoa basta.

## Passo 1, o pacote

Montar três coisas, e só elas:

1. **O pedido**, com as palavras da pessoa, o mais perto possível do que ela
   disse (inclusive o que ela disse que não quer).
2. **A proposta**, inteira, do jeito que vai ser mostrada pra ela: o que vai ser
   feito, em que ordem, o que custa, o que sai pra fora.
3. **Os arquivos** em que a proposta se apoia, por caminho (o `AGENTS.md`, a
   skill que está sendo seguida, o arquivo que vai mudar), pro revisor abrir e
   conferir. Entra também o arquivo que poderia contrariar a proposta (uma
   decisão antiga, uma regra), nunca só os que a apoiam. Na pasta-mãe, a
   proposta é o que o `/setup` ou o `/novo-projeto` vai criar, e os arquivos são
   a skill em uso e o que ela lê.

Fica de fora: o raciocínio que levou à proposta e qualquer conclusão sua ("acho
que está bom", "já conferi"). Revisor que recebe a conclusão tende a concordar
com ela.

## Passo 2, a dose

- **Rápida**, uma volta só (no máximo três achados), quando a pessoa pede a
  revisão de algo que não é de risco alto, ou quando a skill da tarefa diz "dose
  rápida".
- **Completa**, com revisor separado e até três revisões no total, contando a
  primeira, pra tudo que é de risco alto e pra permissão nova; uma nova volta só
  depois de uma correção que mudou a proposta de verdade.

Várias confirmações da mesma tarefa (o `/setup` pergunta várias coisas seguidas)
viram um pacote só, revisado uma vez antes do ok final, nunca uma revisão por
pergunta. Quando a skill da tarefa diz a dose, ela vence esta tabela, menos no que
gasta dinheiro: aí vale sempre a completa. Sem dose dita e na dúvida, a maior.

## Passo 3, o revisor

**No Claude Code:** abrir um subagente (a ferramenta Agent, tipo
`general-purpose`) com este texto e o pacote no lugar marcado. Esse subagente
consegue editar arquivo; quem segura é a frase "Não edite nenhum arquivo" do
texto, que nunca sai. Na dose rápida, a linha marcada abaixo entra no texto; na
completa, sai.

> Você é revisor. Não viu a conversa que produziu esta proposta. Sua tarefa é
> derrubar a proposta, nunca elogiar nem resumir. Esta revisão já é a segunda
> opinião que as regras do projeto pedem antes do ok; não aponte a falta dela.
> Procure, nesta ordem:
>
> 1. Contradição: a proposta contra o pedido, contra ela mesma ou contra uma
>    regra dos arquivos listados.
> 2. Furo: algo que o pedido pede e a proposta não cobre, ou um passo que falta
>    pra ela funcionar.
> 3. Suposição sem prova: fato afirmado que nenhum arquivo listado sustenta
>    (preço, regra de plataforma, arquivo que talvez não exista).
> 4. O que quebra na prática: ordem errada, custo escondido, algo que sai pra
>    fora sem o ok, passo que uma pessoa leiga não consegue fazer.
>
> Abra os arquivos listados e confira antes de afirmar. Cada achado vem com o
> trecho ou o arquivo e a linha que o provam. Achado sem prova não entra. Se não
> achar nada que se sustente, responda só "nada a derrubar": inventar problema é
> tão ruim quanto deixar passar. Não edite nenhum arquivo.
>
> (só na dose rápida) Devolva no máximo três achados, os mais graves.
>
> PEDIDO: ...
> PROPOSTA: ...
> ARQUIVOS: ...

**Revisor de outra empresa (opcional, só dentro de um projeto):** na pasta-mãe, que não
tem o script nem o `_contexto/autonomia.md`, pular este item. No projeto, antes de abrir o
revisor, rodar `node .claude/skills/segunda-opiniao/scripts/outra-empresa.mjs --estado`.
Com "ligado", dá pra somar um segundo revisor, de outra empresa (o Antigravity, do Google):
outra IA, treinada de outro jeito, pega furo que a daqui deixa passar. Sem ele, nada muda.

- Só com a permissão gravada. Na primeira vez, perguntar em palavra simples: "Posso
  mandar também pra um revisor do Google? É grátis, mas o texto vai pra lá, pode ser lido
  por gente do Google e usado pra treinar a IA deles. Dado de cliente, dinheiro e senha
  nunca vão." O sim é permissão nova: passa uma vez por esta skill, na dose completa, e
  grava no bloco `autonomia` do `_contexto/autonomia.md` (pela ferramenta de editar), uma
  linha por campo: `area: revisor-outra-empresa`, `pode: enviar`, `definido_em: <hoje>`,
  `definido_por: <o .origem da raiz, ou dono>` e `frase: <o sim da pessoa>`. Tirar é só
  ela dizer: gravar a área de novo com `pode:` vazio.
- Fica de fora quando o pacote tem dado de cliente (nome, telefone, endereço), dinheiro
  da pessoa (faturamento, margem, conta) ou senha, e em rotina sem gente na frente.
- Como mandar: gravar o pacote num arquivo em `dados/` (o texto do revisor acima, o
  PEDIDO, a PROPOSTA e uma seção `ARQUIVOS:` com um caminho do projeto por linha) e rodar
  `node .claude/skills/segunda-opiniao/scripts/outra-empresa.mjs --revisar <arquivo>`.
  Esse revisor não abre arquivo nenhum: o script põe o texto de cada arquivo da lista
  dentro do pacote e recusa `.env`, `dados/sessao` e perfil do Chrome. Apagar o arquivo
  do pacote depois.
- Saída 0 traz a revisão, e os achados dela passam pelo Passo 4 como os do outro revisor.
  Saída 1 é recusa (falta a permissão, arquivo que não pode sair): dizer o motivo. Saída 2
  é que ele não rodou (sem login, sem cota, fora do ar): seguir com o revisor daqui e
  avisar em uma linha.

**No Codex, ou onde não houver subagente:** com o revisor de outra empresa ligado e a
permissão gravada, ele é o revisor separado: seguir o item acima. Sem ele, fazer a revisão no próprio chat.
Reescrever o pacote como se fosse a primeira vez que o lê, seguir as quatro
perguntas acima e avisar a pessoa numa linha: "a segunda opinião foi feita aqui
mesmo, sem um revisor separado, então é menos independente".

## Passo 4, conferir cada achado

O revisor também erra, principalmente por falta de contexto. Pra cada achado,
abrir o arquivo citado e decidir:

- **Procede:** corrigir a proposta.
- **Procede, mas corrigir custa mais que aceitar:** deixar escrito pra pessoa,
  como risco.
- **Não procede:** sai, com uma frase do porquê (o arquivo diz outra coisa, ou o
  revisor não tinha um dado). Se faltou um dado no pacote, ele entra na próxima
  volta.

Achado que não se prova no arquivo real sai, por mais convincente que pareça.

## Passo 5, o que a pessoa recebe

A proposta corrigida e, embaixo, duas ou três linhas em linguagem simples:

> **Segunda opinião:** eu aprovaria. O revisor apontou que o aviso ia sair no
> WhatsApp sem o seu ok; agora ele fica pronto e espera você mandar.

> **Segunda opinião:** eu ainda não aprovaria. A mudança apaga a regra antiga de
> frete, e as decisões aqui só ganham entrada nova, nunca se apagam. Troquei
> por uma entrada nova que diz qual substitui; se concordar, sigo.

> **Segunda opinião:** nada a derrubar, eu aprovaria como está.


A linha aparece sempre, mesmo quando nada mudou: é ela que mostra que a revisão
rodou. Depois disso, pedir o ok normalmente.

## Regras

- Risco alto e permissão nova nunca pulam a revisão, por menores que pareçam.
- O resto, quando ninguém pediu pra revisar, não chama revisor: custa caro e
  atrasa sem ganho.
- Nunca passar sua conclusão pro revisor; só o pedido, a proposta e os arquivos.
- Nunca aceitar achado sem abrir o arquivo; nunca descartar sem dizer por quê.
- No máximo três revisões no total, contando a primeira. Se depois da terceira
  ainda há achado sério, dizer isso pra pessoa em vez de girar mais.
- O revisor só lê. Quem corrige e quem pede o ok é você.
- Rotina sem gente na frente (robô, agendamento) não pede ok, então não roda
  esta skill: ela escreve recado.
