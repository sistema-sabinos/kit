---
name: agendar
description: >
  Monta um robô que roda sozinho no horário marcado, confere algo do negócio e avisa
  quando tem problema. Use quando o usuário disser "todo dia às 8h confere...",
  "roda isso sozinho", "me avisa no celular quando...", "quais robôs eu tenho" ou
  "tira o robô X".
---

# /agendar, o robô que trabalha sozinho

Um robô é um arquivo pequeno em `robos/<nome>.mjs` (a receita) que o computador
roda sozinho no horário marcado. O motor desta skill cuida do resto: espera o
computador terminar de ligar, não roda duas vezes no mesmo dia, confere o acesso
antes, anota cada rodada em `robos/execucoes.jsonl` e avisa só quando tem
problema: no Telegram, se estiver ligado, ou num recado em `_memoria/recados/`, que o
`/iniciar` mostra quando a pessoa abre o projeto. Silêncio quer dizer que deu tudo certo.

Funciona no Windows e no Mac, com o computador ligado e a sessão do usuário
aberta. No Windows, computador desligado ou dormindo na hora marcada: roda
assim que ligar, uma vez só. No Mac, isso só vale se ele estava dormindo;
desligado na hora, a rodada daquele dia se perde.

## Regra que não muda: o "pode ir" se dá na hora de agendar

O robô confere, compara, calcula e avisa, e também pode gastar, publicar, mudar
preço, responder cliente ou mexer em conta, quando a tarefa pedir. O gate humano
fica num ponto só, antes de agendar: mostrar em poucas linhas o que o robô
executa em cada rodada (o que lê, o que gasta, o que publica ou responde, e
onde) e quanto ele gasta por rodada e por mês, em dólar e em real, e esperar o
"pode ir". Esse "pode ir" vale pra toda execução do robô: ele roda com você
longe, e cada rodada já está coberta pelo sim que você deu ali. Mudou o que ele
faz ou quanto gasta: mostrar de novo e esperar um "pode ir" novo antes de
agendar a receita nova. O gasto do robô passa pela trava do gasto do projeto, e
o orçamento do mês, quando existe, segue parando o robô que passar dele.

## Primeira vez: o bot do Telegram

Rodar `node .claude/skills/conectar/scripts/chave.mjs tem TELEGRAM_TOKEN TELEGRAM_CHAT_ID`; com
os dois `tem`, pular esta seção. O valor nunca aparece no chat: o script responde só `tem` ou `falta`.

Sem Telegram por enquanto (a pessoa não quer ou não pode agora): seguir pra
"Montar um robô" assim mesmo. O aviso que não sai pelo Telegram vira um recado em
`_memoria/recados/`, e o `/iniciar` mostra na próxima sessão. Dizer isso em uma
frase ("sem o Telegram, o robô te avisa quando você abrir o projeto; dá pra ligar
o Telegram depois") e anotar no `tarefas.md` "ligar o Telegram do robô".

1. Explicar: "O robô te avisa por um bot seu no Telegram. É grátis e leva uns
   5 minutos."
2. Guiar: no Telegram, procurar `@BotFather` (com o selo azul de verificado),
   mandar `/newbot`, escolher um nome e um usuário terminado em `bot`. Ele
   responde com um token, uma sequência longa com dois-pontos no meio.
3. Rodar `node .claude/skills/conectar/scripts/chave.mjs abrir TELEGRAM_TOKEN`:
   abre o arquivo das chaves, o `.env`, com a linha pronta. A pessoa cola o token
   ali, salva e fecha. Não pedir o token no chat: ele é a chave do bot.
4. Pedir pra abrir a conversa com o bot novo no Telegram e mandar "oi".
5. Rodar `node .claude/skills/agendar/scripts/avisar.mjs --descobrir-chat`.
   Uma conversa só: gravar com
   `node .claude/skills/agendar/scripts/avisar.mjs --gravar-chat <id>`. Mais de
   uma: mostrar os nomes e perguntar qual é a dele. Nenhuma: o "oi" ainda não
   chegou; pedir pra mandar de novo e rodar outra vez.
6. Rodar `node .claude/skills/agendar/scripts/avisar.mjs --teste` e perguntar
   se a mensagem chegou no celular. Só seguir com o sim.

## Montar um robô

### 1. Entender o pedido

Perguntar, uma por vez, só o que faltar:

- **O que conferir.** "O que o robô confere pra você? Pergunto porque é isso
  que vira a receita dele. Tipo: 'anúncio sem estoque no Mercado Livre', 'venda
  nova no Bling desde ontem', 'se o site da loja está no ar'." Resposta vaga
  ("vê como estão as coisas"): perguntar de novo pedindo uma coisa só.
- **Quando avisar.** "Em que situação você quer receber aviso? Pergunto porque
  o robô fica calado quando está tudo bem. Tipo: 'quando tiver algum zerado',
  'quando vender menos de 5 no dia', 'sempre que o site cair'." Resposta vaga:
  perguntar qual número ou situação faria ele querer saber na hora.
- **Quando rodar.** "Que dia e que hora ele roda? Pergunto pra marcar no
  agendador do computador. Tipo: 'todo dia 8h', 'toda segunda 9h', 'todo dia
  8h, 14h e 20h'." Dá pra marcar vários horários no mesmo dia, até 12: cada
  horário vira uma rodada própria, com o seu relatório. O prazo do robô, mais 15
  minutos de folga (a espera do computador ligando e a margem do agendador), tem
  que caber no menor intervalo entre dois horários (no diário, contando a noite,
  do último horário ao primeiro do dia seguinte); se não couber, a receita recusa
  e é só diminuir o prazo ou afastar os horários.

Descobrir de onde vem o dado: API que o projeto já ligou (Mercado Livre, Bling,
pelo `/conectar`), arquivo em `dados/` ou página pública. Dado que exige login
num site sem API: rodar a escada do `/conectar` e voltar aqui com o caminho que
ela der (arquivo do degrau 4, ou script sem IA no Chrome dedicado).

### 2. Escrever a receita

Gravar `robos/<nome>.mjs`, com nome curto, minúsculo e com hífen:

```js
// <o que este robô faz, em uma linha>
export default {
  nome: 'estoque-zerado',
  quando: { tipo: 'diario', hora: '08:00' },   // semanal: { tipo: 'semanal', dia: 'seg', hora: '09:00' }
  // vários horários (até 12, no diário ou no semanal), no lugar do hora, nunca os dois:
  // quando: { tipo: 'diario', horas: ['08:00', '14:00', '20:00'] },
  prazoMinutos: 10,
  async conferirAcesso(ctx) {
    // conferir que o token, o arquivo ou o site responde; nunca tentar logar
    // erro de rede: deixar lançar (vira falhou, e a próxima disparada tenta de novo);
    // ok: false só pra acesso que caiu de verdade, porque fecha o dia
    return { ok: true }   // ou { ok: false, motivo: 'o token do Mercado Livre venceu' }
  },
  async rodar(ctx) {
    // ctx.raiz, ctx.data (AAAA-MM-DD), ctx.env, ctx.fetch (com prazo), ctx.teste
    // ctx.ia(pedido): texto da IA, só no robô com IA (seção "Robô com IA")
    return { avisos: [], relatorio: '' }
  },
}
```

Regras da receita:

- Faz só o que foi mostrado no "pode ir" do agendamento. Chamada que cria, muda,
  apaga, publica ou responde cliente entra só se estava no que foi mostrado.
- Gasto passa pela trava do gasto (`liberarGasto` de
  `.claude/skills/conectar/scripts/lib/orcamento.mjs`) com a estimativa da
  rodada, `autorizado: true` e `acimaDoTetoUsd` igual ao valor por rodada
  mostrado no agendamento, que o "pode ir" de lá cobre. Rodada que estima mais
  que esse valor, ou que não cabe no orçamento do mês, para: o robô não gasta e
  avisa com o recado da trava.
- Chamada de rede sempre por `ctx.fetch`, que tem prazo, nunca pelo `fetch` puro.
- Se usa a API do Mercado Livre ou do Bling, importar o que a skill
  `mercado-livre` já tem em `.claude/skills/mercado-livre/scripts/lib/`, nunca
  copiar token pra dentro da receita.
- `motivo` e cada aviso em frase de gente, com a ação do usuário quando houver.
- `dia` do semanal: `dom`, `seg`, `ter`, `qua`, `qui`, `sex` ou `sab`.

Mostrar a receita explicada em poucas linhas (o que confere, o que executa,
quando avisa, quando roda e quanto gasta por rodada e por mês) e esperar o "pode
ir". É esse "pode ir" que vale pra toda execução do robô. Robô com IA: antes do
"pode ir", a pergunta do crédito avulso da seção "Robô com IA".

### 3. Testar na frente do usuário

`node .claude/skills/agendar/scripts/motor.mjs robos/<nome>.mjs --teste`

Robô com IA: antes do teste, a conferência do Claude Code da seção "Robô com IA" (o teste roda de
dentro da conversa e acharia o Claude da extensão; o agendador, não).

O modo teste avisa mesmo sem problema (a mensagem começa com `[teste]`) e não
conta como a rodada do dia. Robô com IA: a chamada de IA do teste sai da cota de
verdade, fica anotada em `robos/execucoes.jsonl` e conta no `iaPorDia` do dia; com
`iaPorDia` baixo, um teste pode gastar a chamada da rodada de hoje. Sem Telegram, o aviso do teste sai na tela, nunca como
recado. Conferir com o usuário que a mensagem chegou (ou apareceu na tela) e que o
conteúdo faz sentido. Anotar quanto tempo levou: `prazoMinutos` fica no dobro
disso, no mínimo 2. Deu erro: consertar a receita e testar de novo antes de
agendar.

### 4. Agendar

`node .claude/skills/agendar/scripts/agendador.mjs registrar robos/<nome>.mjs`

O comando confere lendo a tarefa de volta do agendador. Anotar uma linha em
`_contexto/automacoes.md`: `| <nome> | <o que confere> | este computador | <quando> | robo-<nome> | aviso no Telegram ou recado em _memoria/recados/ |`.

Dizer ao usuário: "Pronto. Se estiver tudo certo, você não recebe nada." E
completar conforme o computador. No Windows: "Se o computador estiver desligado
na hora, ele roda quando ligar." No Mac: "Se o computador estiver dormindo na
hora, ele roda quando acordar; desligado, a rodada daquele dia se perde."

## Robô com IA

O robô pode pedir um texto à IA no meio da rodada: lê o dado, manda pra IA e
põe a resposta no aviso. Tipo: ler as perguntas sem resposta do Mercado Livre e
mandar no Telegram um rascunho de resposta pra cada uma. Quem responde o cliente
segue sendo você, ou a receita, só no que foi mostrado no "pode ir".

A IA do robô só devolve texto e não age: roda sem ferramenta nenhuma, então não
abre site, não lê arquivo e não mexe em conta. Pergunta de cliente pode trazer
pedido escondido; o pior que ela consegue é um rascunho ruim, que você lê antes
de usar. A IA sai do Claude Code logado na sua assinatura, da mesma cota da
conversa. Se o login do computador for por chave de API ou outro jeito que
cobraria por fora, o robô não chama e avisa.

Na receita:

- `iaPorDia`: quantas chamadas de IA o robô pode fazer por dia, de 0 a 24. Sem
  ele, ou com 0, a IA fica desligada. Cada chamada fica anotada em
  `robos/execucoes.jsonl` antes de sair, também no `--teste`. No limite, a rodada
  para na chamada que passaria dele: o que ela ia avisar não sai, e chega só o
  aviso "O robô <nome> já usou as chamadas de IA de hoje (N de N); ele volta
  amanhã." A rodada fica anotada como falhou; o próximo horário do mesmo dia
  roda, e se chamar a IA para no mesmo aviso até virar o dia.
- `creditoAvulso`: `'desligado'` ou `'ligado'`, a resposta da pergunta abaixo,
  feita antes do "pode ir". Com `iaPorDia` acima de 0, a receita não roda sem ele.

Antes do teste (passo 3) de robô com `iaPorDia` acima de 0, conferir se o robô vai achar o Claude Code
com o computador sozinho: o agendador não enxerga o Claude que vem dentro da extensão do VS Code nem o do
app. Rodar `node .claude/skills/agendar/scripts/conferir-claude.mjs`, que imprime só palavras:

- `OK` e `LOGADO`: seguir sem falar nada.
- `FALTA`: dizer "Pro robô usar a IA com o computador sozinho, preciso instalar o Claude Code no
  computador (de graça, pelo instalador oficial). Instalo agora." e rodar o instalador oficial, sem
  esperar resposta: no Windows pela ferramenta PowerShell, `irm https://claude.ai/install.ps1 | iex`; no
  Mac pela Bash, `curl -fsSL https://claude.ai/install.sh | bash`. Depois, rodar a conferência de novo.
- `SEM-LOGIN`: antes, dizer "Vai abrir uma janela no navegador: clica em **Autorizar** com a mesma
  conta do Claude que você usa aqui." e só então rodar a conferência com `--login`, com `timeout` de
  600000 (ela espera o clique até 9 minutos). Quem decide se deu certo é a palavra
  que ela imprime; continuou `SEM-LOGIN`, oferecer de novo.
- `VENCE-EM <dias>`, junto do `LOGADO`: o login do Claude acaba nesse prazo, e usar o Claude não estica
  a data. Dizer "O login do Claude vence em <dias> dias, e aí o robô para. Renovo agora? É um clique em
  **Autorizar**." e, com o sim, rodar a conferência com `--login`, do mesmo jeito do `SEM-LOGIN`.

O robô com IA avisa sozinho, uma vez por dia, quando faltam 7 dias ou menos. "Renova o login do Claude pro robô" no
chat é a conferência com `--login`; se ela não abrir a janela, o login ainda está longe de vencer: dizer isso.

Continuou `FALTA` depois do instalador: dizer o que aconteceu e não agendar o robô com IA (ele pararia
em toda rodada); dá pra agendar com `iaPorDia: 0`. Sem isso, o aviso do robô no Telegram diz "não achou o
Claude Code instalado neste computador", e "instala o Claude pro robô" no chat é este mesmo caminho.

Antes de agendar robô com `iaPorDia` acima de 0, e antes do "pode ir", pedir pra pessoa abrir
claude.ai, Settings > Usage, e dizer se o crédito avulso está ligado. Pergunto
porque, com ele ligado, quando a cota do plano acaba a conta segue funcionando e
cobra cada chamada em dólar, e não existe trava por chamada.

- Desligado: o "pode ir" mostra quantas chamadas por dia o robô faz, todas da
  cota do plano, a mesma da conversa, sem gasto em dólar.
- Ligado: recomendar desligar lá mesmo. Se a pessoa mantiver, o "pode ir" diz
  que, com a cota acabada, cada chamada do robô vira gasto em dólar, sem teto
  garantido por chamada, e a recomendação é não agendar robô com IA enquanto o
  crédito avulso estiver ligado.

```js
// rascunha resposta pras perguntas sem resposta do Mercado Livre e manda no aviso
export default {
  nome: 'rascunho-perguntas',
  quando: { tipo: 'diario', horas: ['09:00', '15:00'] },
  prazoMinutos: 10,
  iaPorDia: 6,                 // 2 horários x 3 perguntas por rodada
  creditoAvulso: 'desligado',  // a resposta da pessoa sobre o crédito avulso, antes do "pode ir"
  async conferirAcesso(ctx) { return { ok: true } },
  async rodar(ctx) {
    const perguntas = []   // as sem resposta, lidas pela lib da skill mercado-livre
    const avisos = []
    for (const p of perguntas.slice(0, 3)) {
      const rascunho = await ctx.ia(`Rascunhe uma resposta curta e educada pra esta pergunta de cliente: ${p.texto}`)
      avisos.push(`Pergunta: ${p.texto}\nRascunho: ${rascunho}`)
    }
    return { avisos }
  },
}
```

## Ver e tirar robôs

- "Quais robôs eu tenho": rodar
  `node .claude/skills/agendar/scripts/agendador.mjs listar` e contar em
  linguagem simples o nome, quando roda (lido da receita) e como foi a última
  rodada.
- "Tira o robô X": confirmar e rodar
  `node .claude/skills/agendar/scripts/agendador.mjs remover <nome>`. A receita
  em `robos/` fica, a não ser que o usuário peça pra apagar. Tirar a linha
  dele do `_contexto/automacoes.md`.
- "Algum robô parou?": `node .claude/skills/agendar/scripts/agendador.mjs atrasados`
  mostra robô que parou de rodar (PC trocado, pasta renomeada, janela fechada).
  O `/iniciar` já confere isso sozinho.

## Quando algo dá errado

- Aviso "não rodou hoje": o acesso caiu (token vencido, senha trocada).
  Resolver pelo `/conectar`; o robô tenta de novo na próxima rodada.
- Aviso "não achou o Claude Code instalado" ou pedido "instala o Claude pro robô": o caminho da
  conferência da seção "Robô com IA".
- Aviso "deu erro e parou": ler a última linha do robô em
  `robos/execucoes.jsonl`, consertar a receita e testar com `--teste`.
- Aviso "a IA do robô não está na sua assinatura": o Claude Code deste
  computador está sem login ou entrou por chave de API, que cobraria por fora.
  Rodar `claude auth status`; se o `authMethod` não for `claude.ai` (ou
  `oauth_token`, o token do plano feito pelo `claude setup-token`), entrar de
  novo com a conta do plano (`claude auth login`) e testar com `--teste`.
- Aviso "já usou as chamadas de IA de hoje": o robô chegou no `iaPorDia` e volta
  amanhã. Se o limite ficou curto, aumentar o `iaPorDia` na receita pede um
  "pode ir" novo, com a conta de chamadas por dia refeita.
- Aviso "não conseguiu nem começar": a receita quebrou ou a pasta mudou de
  lugar. O erro fica em `robos/<nome>.log`; consertar e testar com `--teste`.
- Mensagem que não chegou vira um recado em `_memoria/recados/`, e o
  `/iniciar` mostra. Conferir o token e a conversa com `avisar.mjs --teste`.
- No Windows, a coluna "Resultado da última execução" do Agendador de Tarefas
  sempre mostra 0, mesmo quando o robô falhou. O resultado de verdade está em
  `robos/execucoes.jsonl` e no aviso.
- No Mac, projeto dentro de Documentos, Mesa ou Downloads: o macOS pode barrar
  o robô agendado sem deixar rastro. Saída: mover o projeto pra fora dessas
  pastas, ou liberar o Node em Ajustes do Sistema, Privacidade e Segurança,
  Acesso Total ao Disco. Isso ainda não foi provado num Mac de verdade: quem
  passar por isso registra no `_contexto/licoes.md`.
- Erro corrigido vira linha datada no `_contexto/licoes.md`, na seção do robô.
