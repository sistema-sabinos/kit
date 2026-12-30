---
name: conselho
description: >
  Reúne o Conselho do projeto ou da pasta-mãe e aponta o que está quebrado ou caro. Gasta umas 10
  conversas normais (até 35 com muita história), só com o sim. Rodar com /conselho, "chama o conselho",
  "reunião do conselho", "como meus projetos se ligam", "revisão técnica das minhas skills" e, no projeto,
  "vistoria o código" (do app, antes de publicar) ou "confere os fatos do plano" (na internet). Pedido de
  conselho ou opinião ("me dá um conselho", "o que você acha") fica na conversa normal; conselheiro de uma
  pessoa famosa é a /clonar-especialista; decisão de gastar, contratar ou assinar é a /diretoria.
---

# /conselho, a reunião de organização e a técnica

O negócio cresce aos pedaços: uma planilha aqui, uma rotina ali, um fornecedor que só o dono
conhece, uma skill que alguém criou e ninguém mais abriu. Um dia ninguém sabe mais quem passa o
quê pra quem, nem o que a IA faz sozinha e quanto custa. O Conselho olha as ligações: cada papel
da mesa lê os arquivos procurando o que está quebrado do lado dele, o Ponto de Falha procura o que
quebra junto, e a conversa arruma o que é seguro, pergunta o resto e conta tudo no fim.

A `/diretoria` decide uma coisa cara (gastar, contratar, assinar). O Conselho não decide gasto:
quando a reunião bate num gasto, ela aponta a `/diretoria` e não faz a conta.

Quem conduz é esta conversa. Ela não é um dos papéis e não dá parecer próprio: monta o pacote,
chama os papéis, junta, fecha o nível de cada recomendação pela tabela e grava a ata.

## Passo 0, onde estou

Olhar a raiz da pasta aberta:

- tem `_contexto/empresa.md` e `.claude/skills/conselho/SKILL.md`: é um **projeto**. A reunião
  olha só ele por dentro.
- tem `_modelo/AGENTS.md` e `.claude/skills/conselho/SKILL.md`: é a **pasta-mãe**. A reunião olha
  como os projetos se ligam e não mexe dentro de nenhum.
- nenhum dos dois: parar e dizer "Abra a pasta-mãe do SabinOS ou a pasta de um projeto e me
  chame de novo." Sem ler nem gravar nada.

Robô do `/agendar`, rotina agendada e sessão sem gente na frente nunca rodam a reunião nem a
vistoria: as duas precisam da pessoa pra dizer sim no aviso e pra decidir o vermelho.

## Passo 1, a mesa e o aviso

Dois pedidos não chamam a mesa e têm folha própria, só num projeto. **Vistoriar o código** ("vistoria o
código", "revisa o código antes de publicar") segue `referencias/vistoria.md`, e **conferir na internet** os
fatos de um plano segue `referencias/conferente.md`. Os dois dizem o gasto e esperam o sim. Na pasta-mãe,
avisar que isso se pede na pasta do projeto.

Antes de abrir qualquer arquivo, escolher a mesa pelo assunto do pedido:

- **técnica**: o pedido fala de skill, agente, robô, automação, rotina agendada, script, prompt,
  IA, modelo, custo de IA ou de serviço pago, integração, dado ou medida.
- **organização**: fala de quem faz o quê, fluxo, processo, pessoa, fornecedor, ou de como as
  áreas ou os projetos se ligam. Pedido sem pergunta cai aqui.
- **mista**: fala dos dois lados.
- **na dúvida** (o pedido não deixa claro qual dos três casos acima é o dele): perguntar numa
  pergunta só, com as três opções e o custo de cada uma, e seguir com a escolhida.

As duas mesas juntas nunca saem por padrão: a mista só vem quando o pedido fala dos dois lados ou
a pessoa escolhe.

O custo depende de quanta história o projeto tem. Com a lista de textos do Passo 2 (só os nomes, sem
abrir), rodar:

`node .claude/skills/conselho/scripts/indice.mjs <arquivo> [<arquivo>...]`

A primeira linha diz a faixa, e o número do aviso sai daqui:

| Mesa | Faixa pequena | Faixa grande |
|---|---|---|
| organização | umas 10 | de 15 a 20 |
| técnica | umas 10 | de 15 a 20 |
| mista | umas 20 | de 25 a 35 |

Depois, uma mensagem curta com a mesa e o número:

- organização: "Posso chamar o Conselho: quatro leituras dos seus arquivos, cada uma de um ângulo
  (como o trabalho passa de mão em mão, ferramentas e dados, o que depende só de você e o que
  quebra junto). Gasta <número> conversas normais da sua cota. Quer?"
- técnica: "Posso chamar o Conselho técnico: quatro leituras dos seus arquivos (como as peças
  técnicas se apoiam, como a IA é usada, o que os números mostram e o que quebra junto). Gasta
  <número> conversas normais da sua cota. Quer?"
- mista: "Posso chamar o Conselho com as duas mesas: sete leituras dos seus arquivos (a
  organização e a parte técnica, e o que quebra junto). Gasta <número> conversas normais da sua
  cota. Quer?"

Com o papel de ML na mesa (Passo 4), é uma leitura a mais, e o aviso diz qual.

Num projeto, quando o pedido é sobre um plano que depende de coisa de fora (serviço, regra, lei, limite,
preço ou prazo), entra também o **Conferente**, que abre hoje a página oficial de cada uma: somar 2 ao número
e juntar ao aviso "e alguém confere na internet o que pode ter mudado".

(O número vem de 25 reuniões de verdade num projeto só, de 2026-12-10 a 2026-12-24, e de duas de teste em
2026-12-24, contra a conversa comum do teste de 2026-11-14. Com o modelo de hoje, cada leitura gastou quase
3 conversas num projeto de até 200 KB de texto e de 3 a 4,5 acima disso. A organização e a mista pequena
não foram medidas assim: o número delas sai da mesma conta por leitura. Muda com o modelo e com o plano.)

Sem o sim, a conversa segue normal. Com o sim, Passo 2.

## Passo 2, o pacote

No projeto, ler e listar por caminho: `_contexto/empresa.md`, `_contexto/estrategia.md`,
`_contexto/ferramentas.md`, `_contexto/automacoes.md`, `_contexto/infra.md`,
`_contexto/orcamento.md`, os nomes de `_contexto/pessoas/`, `tarefas.md`, o fim do
`_memoria/decisoes.md`, os recados de `_memoria/recados/`, a lista de `.claude/skills/` e as
subpastas que têm `AGENTS.md` (frentes do projeto). O que não existir fica de fora sem aviso.

Na pasta-mãe, os projetos são as pastas da raiz com `_contexto/` dentro (as que começam com `_`
ou `.` e a `docs/` nunca são projeto). De cada projeto entram `_contexto/empresa.md`,
`_contexto/ferramentas.md`, `_contexto/automacoes.md`, `_contexto/estrategia.md` e os nomes de
`_contexto/pessoas/`. Mais de 6 projetos: perguntar quais entram, com opções.

Com a mesa técnica ou a mista, entram também, no projeto: as pastas `.claude/skills/` e
`.claude/agents/` (o papel abre o que precisa dentro delas), as pastas da raiz que guardam script
ou robô (com arquivo `.mjs`, `.js`, `.py` ou `.ps1` fora de `.claude/`, sem `node_modules/`), o
`.claude/settings.json`, `_contexto/licoes.md`, `dados/custos.jsonl` e os 7 arquivos mais novos de
`_memoria/diario/`. Na pasta-mãe, de cada projeto: `_contexto/infra.md`, `dados/custos.jsonl`, os
nomes das pastas de `.claude/skills/` e as pastas com script ou robô; e a pasta `_ferramentas/` da
mãe. Skill e ferramenta que vieram do SabinOS e ninguém mexeu se atualizam pelo `/atualizar-sabinos`:
achado nelas vai pra resposta como aviso, nunca como mudança.

Pedido sobre o app do pacote de criar app: entram também `app/arquitetura.md`, `app/mapa.md` e
`app/funcoes.csv`, os que existirem.

**Ninguém escolhe trecho pelos papéis.** Cada um recebe o caminho dos arquivos inteiros e, dos grandes, o
índice que o `indice.mjs` imprimiu (rodar de novo se a lista mudou). O índice mostra onde está cada
coisa; quem decide o que abrir é o papel.

Ficam fora sempre: `.env`, `.mcp.json` e qualquer arquivo de senha, `~/.claude`, pasta de fora
deste lugar. A pergunta da reunião sai com as palavras da pessoa; sem pergunta, vale "como as
áreas e os processos se ligam, e o que arrumar" (ou, na mesa técnica escolhida na pergunta da dúvida, "como as
skills, as rotinas e a IA estão montadas, e o que arrumar").

## Passo 3, a ata

Antes de chamar os papéis, criar `_memoria/conselho/AAAA-MM-DD-<tema>.md` (tema curto, minúsculas
e hífen) com a pergunta, o lugar (projeto ou pasta-mãe), a linha `Mesa: <organização, técnica ou
mista> (<pelo assunto ou pela escolha da pessoa>)` e a lista do pacote. O nome da ata sem o
`.md` (`AAAA-MM-DD-<tema>`) é o nome da reunião no script de cópia. Cada parecer entra
assim que volta, debaixo de `## <papel>`. Criar e acrescentar sempre pela ferramenta de escrever
e editar arquivo, nunca por comando de terminal (`cat >>`, `echo >>`, `Add-Content`): a trava do
kit pode barrar, e o parecer se perde no meio da reunião.

Reunião que caiu no meio: ler o arquivo do mesmo tema em `_memoria/conselho/` e chamar só o papel
que ainda não tem parecer. Com `## Resposta` gravada, a reunião acabou e não se refaz.

## Passo 4, os papéis

Cada papel vai pelo subagente `conselho-conselheiro` (`subagent_type: conselho-conselheiro`), que
só lê arquivo: não tem terminal, internet nem como gravar. Se ele não aparecer (pasta
`.claude/agents/` criada nesta sessão pede reiniciar o Claude Code), parar e pedir pra pessoa
reiniciar; nunca trocar calado por outro tipo de subagente.

Os papéis da mesa rodam juntos, e o Ponto de Falha vem depois:

- organização: `fluxo`, `ferramentas-dados` e `dono-tempo`;
- técnica: `arquiteto-ia`, `engenheiro-llmops` e `cientista-dados`;
- mista: os papéis das duas.

O `engenheiro-ml` só entra, na técnica ou na mista, quando o pedido fala de prever, classificar,
recomendar, reconhecer áudio ou imagem ou treinar um modelo, ou quando a pessoa pede. Fora disso ele
quase sempre responde que não cabe modelo, e a leitura se paga à toa.

O prompt de cada um é o conteúdo inteiro de `.claude/skills/conselho/referencias/<papel>.md`, e o
nome do papel é o do título da referência (o que vem depois de "Papel"), mais no fim:

```
PAPEL: <nome>
LUGAR: <projeto ou pasta-mãe>
PERGUNTA: <com as palavras da pessoa>
ARQUIVOS: <lista do pacote, por caminho>
ÍNDICE: <a saída do indice.mjs, sem a linha da faixa, ou "nenhum arquivo grande">
```

Depois que todos voltaram, o Ponto de Falha vai pelo mesmo subagente, com
`referencias/ponto-de-falha.md`, o mesmo bloco e, debaixo de `PARECERES:`, os pareceres da mesa
colados inteiros, com a linha `Não li:` de cada um: ele começa pelo que ninguém leu e toca a pergunta.

Com o Conferente no aviso, escrever a lista dele e mandar rodar em segundo plano, junto com os papéis da
mesa, como diz `referencias/conferente.md`. O Ponto de Falha não espera por ele.

Cada leitura devolve, no fim, quanto usou; somar e guardar pra linha `Tokens:` da ata.

O parecer volta com `PAPEL: <nome>` na primeira linha. Sem ele, ou com o nome de outro papel,
despachar de novo uma vez.

## Passo 5, a contestação (só quando há divergência)

Ler os pareceres. Há divergência quando dois papéis falam do mesmo alvo (o mesmo arquivo,
a mesma rotina, a mesma tarefa) e dão nível diferente, recomendam o oposto, ou um diz que há
problema e o outro diz que está ok. Sem divergência, este passo não roda.

Com divergência, uma volta só: cada papel envolvido vai de novo pelo `conselho-conselheiro`, com a
referência dele, o bloco do Passo 4 e, debaixo de `CONTESTAÇÃO:`, só as linhas "O que fazer" e "O
risco" do outro papel sobre aquele alvo. Ele responde se mantém ou muda, com arquivo e linha.
Divergência que ficou entra na resposta como risco, com os dois lados.

A ata registra numa linha: `Contestação: não disparou` ou `Contestação: disparou (<papéis>, <alvo>);
recomendações que mudaram: <quantas>`.

## Passo 6, o nível de cada recomendação

Juntar as recomendações dos pareceres numa lista. Só entra recomendação que conserta um problema
achado, com arquivo e linha: algo quebrado, faltando, repetido, caro sem motivo, arriscado ou preso
numa pessoa só, que faz diferença no dia a dia. Fato que o Conferente trouxe entra com o endereço da página
no lugar do arquivo e da linha. Ajuste cosmético, "seria bom ter" e tarefa que ninguém pediu ficam de fora,
e não viram pergunta. Tarefa nova no `tarefas.md` só entra pra algo já decidido que falta fazer;
dúvida que só a pessoa responde ("quem faz", "qual vale") vira pergunta na resposta, no máximo 3,
as que mais pesam. Projeto ou pasta-mãe em ordem: a resposta diz isso em uma linha, cita o que
está bem amarrado e não mexe em nada; inventar problema é tão ruim quanto deixar passar.

O nível de cada uma sai desta tabela, pelo alvo e pela ação. O nível que o papel sugeriu só pode **subir** o da tabela, nunca baixar. Alvo que não
está na tabela vale vermelho. Pra subir, o papel diz o que quebra, o que gasta ou o que não tem volta;
sem isso, fica o da tabela.

| Alvo | Ação | Nível |
|---|---|---|
| a ata e o registro de `_memoria/conselho/` | criar e acrescentar | verde |
| `_memoria/recados/` | acrescentar recado | verde |
| `_contexto/empresa.md`, `_contexto/estrategia.md`, `_contexto/ferramentas.md`, `_contexto/automacoes.md`, `_contexto/pessoas/<nome>.md` do projeto aberto | acrescentar ou trocar linha | amarelo |
| `tarefas.md` do projeto aberto | acrescentar tarefa | amarelo |
| plano, desenho, `backlog.md` e `andamento.md` de dentro do projeto aberto | anotar ou trocar linha | amarelo |
| código do app, só na vistoria | consertar defeito conferido, como manda `referencias/vistoria.md` | amarelo |
| `_contexto/autonomia.md` | qualquer mudança | vermelho |
| skill, agente ou qualquer coisa em `.claude/` | criar ou mudar | vermelho |
| rotina do `/agendar` ou automação nova | criar, ligar ou mudar | vermelho |
| qualquer arquivo ou pasta | apagar ou mover | vermelho |
| dinheiro, mensagem pra fora, publicação, conta de terceiro | qualquer | vermelho |
| arquivo de outro projeto (reunião na pasta-mãe) | qualquer escrita que não seja recado | vermelho |

Anotação que decide gasto, publicação, permissão, conta de terceiro ou apagar alguma coisa vale pelo que
ela decide: é vermelha, mesmo num arquivo do amarelo. E o que mora em `.claude/` é vermelho até quando se
chama plano.

Na pasta-mãe não há amarelo: o que um projeto precisa mudar vira recado no `_memoria/recados/`
dele (`AAAA-MM-DD-conselho-<assunto>.md`, começando com `de: conselho`, `quando:` e `precisa de
ação: sim`), e a mudança se faz numa conversa aberta na pasta daquele projeto.

## Passo 7, aplicar o verde e o amarelo

Verde se aplica direto. Amarelo se aplica sozinho, com volta garantida, menos quando a linha
`Modo:` do `_contexto/preferencias.md` diz Consultivo: aí o amarelo vira pergunta, um por vez.

Antes de criar ou mexer em cada arquivo fora da ata, de qualquer nível (o vermelho que a pessoa aprovou
também, seja qual for a hora em que ele se aplica), guardar a cópia pelo
script, que copia byte a byte e anota o registro antes da mudança:

`node .claude/skills/conselho/scripts/copia.mjs antes <arquivo> [<arquivo>...] --reuniao <AAAA-MM-DD-tema>`

Uma chamada só, com todos os arquivos da vez, sem laço nem fila de comandos (`for`, `&&`, `;`):
no teste, o laço e a fila quebraram no terminal do Windows.

Arquivo que ainda não existe (recado, tarefa nova) também passa pelo `antes`: o registro anota
"novo", e a volta apaga.
Depois, mudar o arquivo pela ferramenta de editar, seguindo a tabela de destinos do `AGENTS.md`
(linha nova, data absoluta, a velha trocada mostrando o antes e o depois).

## Passo 8, o vermelho

O vermelho vai pra pessoa, uma pergunta por vez, com o que muda, o porquê e o risco em duas
linhas. Gasto, contrato ou assinatura: oferecer a `/diretoria`. Vermelho de risco alto (lista do
`.claude/detalhe-regras.md`) passa pela `/segunda-opiniao` antes do ok, como manda o `AGENTS.md`.
Sem o sim, fica anotado na ata como "não feito".

Vermelho que é só anotação num arquivo de fora deste lugar (um plano guardado em outra pasta, por
exemplo) vai numa pergunta só, com a lista: "posso anotar estas <quantas> no plano?". O script de cópia não
guarda arquivo de fora: a pergunta avisa que essa anotação não volta pelo "desfazer". Ela é, fora a troca
de chave da vistoria, a única mudança que se faz sem o `antes` do Passo 7.

## Passo 9, a resposta e a ata

Uma resposta só, em linguagem simples, sem citar papel nem parecer:

- **Como está ligado:** o desenho de hoje, em poucas linhas.
- **O que eu arrumei:** cada mudança do verde e do amarelo, com o antes e o depois.
- **O que precisa de você:** o vermelho, se ainda faltar resposta.
- **O que ficou sem leitura:** só quando alguma parte que toca a pergunta ninguém leu; dizer qual. Entram
  aqui até 3 fatos que o Conferente não conseguiu conferir, com o endereço.
- **Pra desfazer:** só se promete o que tem cópia. Rodar `node
  .claude/skills/conselho/scripts/copia.mjs lista --reuniao <AAAA-MM-DD-tema>` e comparar com o que
  mudou. Tudo na lista: "é só pedir: volta o que o conselho mudou na reunião <AAAA-MM-DD-tema>".
  Faltou algum: dizer quais voltam e quais não. Não mudou arquivo: "não mudei nenhum arquivo".

Gravar a resposta debaixo de `## Resposta` na ata, mais a tabela das recomendações:

`| Recomendação | Papel | Nível | Feito | Cópia | Voltou |`

E, debaixo da tabela, a linha `Tokens: <a soma do que cada leitura usou>`, ou `Tokens: não medido`
quando a ferramenta não mostra. Ela é só das leituras e aproximada: a reunião inteira gasta mais.
E uma linha no diário.

## Volta o que o conselho mudou

Quando a pessoa pede pra desfazer (nesta conversa ou em outra):

`node .claude/skills/conselho/scripts/copia.mjs voltar --reuniao <AAAA-MM-DD-tema>`

O nome da reunião vai sempre. Se a pessoa não disser qual, rodar `copia.mjs lista`, mostrar as reuniões
com os arquivos de cada uma e perguntar: a última reunião pode não ter cópia, e a do topo da lista ser
outra. Reunião fora da lista não volta por aqui; dizer isso. A lista só conhece o que foi copiado: antes de
voltar, comparar com a tabela da ata e dizer qual mudança foi feita sem cópia e vai ficar como está.
O script devolve cada arquivo como estava,
apaga o que a reunião criou e anota a volta no registro. Antes, ele guarda o que está em cada
arquivo naquela hora (com o que a pessoa mexeu depois da reunião) e diz onde ficou: contar isso
à pessoa, pra ela pegar de volta o que quiser. Depois, marcar `sim` na coluna Voltou da
ata e dizer o que voltou, arquivo por arquivo. Se o script pedir pra voltar antes outra reunião,
ou as duas juntas, perguntar à pessoa antes: a outra reunião ela não pediu pra desfazer.

## No Codex, ou onde não houver subagente

A conversa faz os papéis da mesa um por vez, no próprio chat, seguindo cada referência como se
fosse a primeira vez que lê o pacote, e o Ponto de Falha por último. Avisar numa linha: "a reunião
foi feita aqui mesmo, sem leituras separadas, então é menos independente". A ata, a tabela e a
cópia valem igual, com `Tokens: não medido`. O Conferente e a vistoria têm o jeito próprio de rodar aqui,
no fim da folha de cada um.
