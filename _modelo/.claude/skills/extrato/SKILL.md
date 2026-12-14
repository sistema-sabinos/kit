---
name: extrato
description: >
  Liga a conta do banco da empresa pelo Open Finance (Meu Pluggy), só pra ler, junta as
  movimentações num caderno com o saldo conferido e fecha o mês por categoria. Use quando o
  usuário disser "conecta o banco", "puxa o extrato", "o saldo bateu?", "como fechou o mês
  no banco?", "quanto saiu de tarifa?", "organiza o financeiro pelo banco", ou logo depois de
  instalar o pacote extrato.
---

# /extrato, conta do banco pelo Open Finance

O banco entra pelo Open Finance, pelo Meu Pluggy, um serviço grátis da Pluggy em que a
pessoa liga as contas dela mesma. A conexão fica no nome da pessoa e as chaves ficam no
`.env` do projeto: ninguém de fora, nem quem fez o kit, recebe nada.

É só leitura, e quem garante é o script: ele só sabe pedir pra ver item, conta, lançamento
e fatura. Pagar, transferir ou mudar qualquer coisa no banco não existe nele. Comandos
rodam da raiz do projeto, com `node .claude/skills/extrato/scripts/extrato.mjs <comando>`.

## Primeira vez

Antes de começar, avisar: o Meu Pluggy é grátis e não vence com o teste de 15 dias do painel
de desenvolvedor da Pluggy; dá pra acrescentar banco depois. O que vence é a autorização de
cada banco na Demo, que vale 1 ano (ver "O que ficar de olho").

Guiar a pessoa, um passo por vez, conferindo com ela o que a tela mostra. Os nomes dos
botões abaixo são os das telas do guia oficial do Meu Pluggy; se a tela dela estiver
diferente, pedir um print e seguir por ele.

Conectar o banco no Meu Pluggy:

1. Abrir meu.pluggy.ai e criar a conta.
2. Na tela "Bem vindo(a)", clicar em "Fazer backup da minha conta".
3. Em "Selecione a instituição", clicar na aba "Empresas" (a conta do CNPJ) e escolher o
   banco.
4. Preencher o documento que a tela pedir e clicar em "Conectar". A autorização acontece
   no app do banco, como qualquer Open Finance. Pronto quando o banco aparece na conta.

Criar a aplicação no painel da Pluggy:

5. Abrir dashboard.pluggy.ai, criar a conta e, se pedir, um time com qualquer nome.
6. Em "Customization", abrir "Connector list", clicar em "Select the banks", marcar
   "MeuPluggy" e clicar em "Save".
7. Em "Applications", clicar em "Create Application", pôr um nome (ex.: "SabinOS") e uma
   descrição curta, e clicar em "Create".
8. O cartão da aplicação mostra o "Client ID" (com o botão de copiar) e o "Client Secret"
   (o olho mostra). O secret só aparece uma vez: colar já no `.env` (passo 12).

Pegar o Item ID:

9. No cartão, clicar em "Preview in Demo".
10. Clicar em "Conectar conta", escolher "MeuPluggy" e, em "Verificação de Segurança",
    "Conectar". No Meu Pluggy, escolher o banco e clicar em "Allow".
11. De volta à Demo, em "Items" aparece "MeuPluggy" com "Atualizada": nos três
    pontinhos, "Copiar Item ID". Um Item ID por banco: com mais de um banco, repetir os
    passos 10 e 11.

Guardar as chaves:

12. A pessoa abre o `.env` do projeto no editor e cola no fim, nunca no chat, três linhas:
    `PLUGGY_CLIENT_ID=`, `PLUGGY_CLIENT_SECRET=` e `PLUGGY_ITENS=` (os Item IDs separados
    por vírgula). Salvar.

Aviso de fim do teste grátis com oferta de plano Pro no painel: ignorar, a leitura segue
grátis.

## Do sim ao primeiro resumo

Quando a pessoa acabou de instalar o pacote (ou disse "quero organizar o banco"), seguir na
mesma conversa, um passo por vez, até o primeiro resumo. Se ela parar no meio, anotar no
`tarefas.md` em que passo parou, e o próximo `/extrato` retoma dali.

1. **Ligar o banco:** a "Primeira vez" acima, do cadastro às três linhas no `.env`.
2. **Conferir:** `chave.mjs tem ...` e depois `sonda`. Com `cnpj-ok`, seguir; com outra
   palavra, a tabela de "Conferir a conexão" diz o que fazer.
3. **Puxar o último ano:** `sincronizar`. Na primeira vez sai `primeira-sincronizacao`.
4. **Dizer de quem é cada conta:** `contas`. Conta de CNPJ já entra como da empresa; pra
   cada uma, perguntar um apelido ("Nubank PJ") e, nas outras, se é da empresa ou pessoal,
   e gravar com `conta`.
5. **Categorias:** `pendentes` (sem mês) mostra o que ficou sem categoria no ano. Propor
   regras começando pelas que mais aparecem e pesam (tarifa, repasse do marketplace,
   fornecedor, imposto, pró-labore, transferência entre as próprias contas), uma pergunta
   por vez, e gravar cada sim com `regra`. Parar quando o que sobrar for miudeza, e dizer
   quanto ficou sem categoria.
6. **Primeiro resumo:** `resumo` do último mês inteiro. Apresentar em poucas linhas, com o
   comando que gerou. O saldo fica "ainda não conferido" até a segunda sincronização, e isso
   se diz com essas palavras.
7. **Rotina:** combinar com a pessoa uma vez por semana pra "puxa o extrato": `sincronizar`,
   `conferencia`, `pendentes` do mês e as regras novas. No fim do mês, o `resumo` dele. Na
   segunda sincronização o saldo passa a ser conferido com o banco.

Transferência entre as próprias contas aparece como saída numa e entrada na outra: uma regra
com a categoria "transferência entre contas" junta as duas, e o total delas no mês tem de dar
perto de zero.

Se em algum passo a tela pedir cartão de crédito ou pagamento, parar e avisar: o Meu
Pluggy é grátis, e cobrança ali é sinal de caminho errado.

Conferir as três linhas sem abrir o arquivo:
`node .claude/skills/conectar/scripts/chave.mjs tem PLUGGY_CLIENT_ID PLUGGY_CLIENT_SECRET PLUGGY_ITENS`.
Depois, rodar `sonda`.

## Conferir a conexão

`sonda` fala com o banco e responde com uma palavra só. O detalhe (quantas movimentações
dos últimos 90 dias chegaram, se a conta é de CPF ou de CNPJ) fica num arquivo em
`dados/extrato/`, e `ver-sonda` mostra esse detalhe sem abrir o `.env`. Nenhum dos dois mostra
valor, nome de pessoa, número de conta ou documento.

| palavra | o que dizer à pessoa |
|---|---|
| `cnpj-ok` | A conta da empresa conectou e o banco está entregando as movimentações. |
| `sem-cnpj` | Conectou, mas nenhuma conta corrente da empresa, em real, trouxe movimentação nos últimos 90 dias. Rodar `ver-sonda` e conferir no Meu Pluggy se o banco da empresa entrou. |
| `falta-chave` e os nomes | Falta essa linha no `.env`. |
| `item-invalido` | O `PLUGGY_ITENS` tem algo que não é um Item ID: copiar de novo no app Demo. |
| `credencial-recusada` | Client ID ou Client Secret errado, ou a aplicação foi desligada no painel. |
| `segredo-vencido` | O Client Secret vale 180 dias e venceu: gerar outro no painel e trocar no `.env`. |
| `item-sem-acesso` ou `nao-achado` | Esse Item ID não é desta aplicação, ou a autorização caiu: autorizar de novo no app Demo e copiar o Item ID. |
| `limite` | O banco ou a Pluggy pediu calma: tentar daqui a uma hora. |
| `limite-mensal` | Acabou a cota do mês desse CPF ou CNPJ naquele banco: volta no dia 1º. |
| `sem-rede`, `tempo-esgotado` ou `fora-do-ar` | Internet ou serviço fora: tentar mais tarde. |
| `resposta-estranha`, `paginas-demais` ou `erro-inesperado` | Algo mudou do lado da Pluggy: avisar a pessoa e não insistir. |

## Puxar o extrato e conferir o saldo

`sincronizar` busca as movimentações das contas correntes em real e junta tudo no caderno
(`dados/extrato/caderno.csv`, que abre no Excel). Também responde com uma palavra só:

| palavra | o que dizer à pessoa |
|---|---|
| `primeira-sincronizacao` | O último ano entrou no caderno. A conferência do saldo começa na próxima vez. |
| `sincronizado` | Entrou o que era novo e o saldo bateu com o banco. |
| `divergente` | O saldo não bateu: rodar `conferencia`, mostrar a diferença e não mostrar resumo até fechar. |
| `backup-aberto` | A pasta `dados/extrato/` ia pro backup do GitHub, então nada foi buscado. Rodar o `/checar` e acertar o `.gitignore`. |
| `sem-conta-corrente` | As conexões não têm conta corrente em real. Rodar `ver-sonda`. |
| `ja-sincronizando` ou `bruto-ja-existe` | Outra busca está rodando agora: esperar um pouco e rodar de novo. |
| `trava-abandonada` | Uma busca anterior parou no meio sem soltar a trava: rodar `destravar` (ele só tira a trava de processo que já morreu) e sincronizar de novo. |
| as palavras de erro da tabela de cima | O mesmo que na sonda. |

A conta é sempre de script, em centavos: o caderno começa pelo saldo que o banco informou na
primeira vez, e a cada `sincronizar` o saldo do banco tem de dar exatamente esse começo mais
tudo o que entrou no caderno. Lançamento que o banco corrigiu (valor, dia ou descrição) entra
como duas linhas de ajuste, uma que desfaz o de antes e outra com o de agora, e a linha antiga
fica à mostra. O pendente fica fora até o banco confirmar; se o banco conta o pendente no
saldo, a conferência descobre isso sozinha na primeira vez que os pendentes mudam.

Se uma busca cair no meio da gravação, `conferencia` e `resumo` dizem que ela "parou no meio" e
recusam até um `sincronizar` passar de novo por todas as contas.

`conferencia` mostra, conta por conta, se o saldo bateu e, quando não bateu, a diferença. O
Meu Pluggy atualiza os dados uma vez por dia, então a diferença de um lançamento que o banco
ainda não entregou costuma sumir no dia seguinte. Se continuar, contar à pessoa o valor exato
da diferença e não inventar motivo.

## Contas

`contas` lista as contas que já entraram. Conta de CNPJ entra marcada como da empresa; as
outras ficam fora do resumo até a pessoa dizer de quem são:
`conta <id> --apelido "Nubank PJ" --dono empresa` (ou `--dono pessoal`).

## Categorias

`pendentes AAAA-MM` lista o que ficou sem categoria, os de maior valor primeiro. Propor à
pessoa uma regra pra cada linha que se repete (um pedaço da descrição e o nome da categoria) e,
com o sim dela, gravar: `regra --texto "mercado pago" --categoria "repasse do marketplace"`.
Vale a primeira regra que casar, na ordem em que foram criadas. Nunca escrever no caderno nem
nas regras à mão.

## Resumo do mês

`resumo AAAA-MM` traz, por conta, com quanto o mês começou, quanto entrou, quanto saiu e com
quanto terminou, e o total de cada categoria. Apresentar em poucas linhas, em linguagem de
gente, e dizer de onde veio: a última linha traz o comando que gerou os números, e nenhum número
sai de conta de cabeça. O mês que ainda não acabou vai até o dia da última busca, e o resumo
diz isso. Ele recusa o mês com saldo que não bate, o mês de antes do começo do caderno e o
mês que começa depois da última busca (aí é rodar `sincronizar` antes).

## Onde fica cada coisa

Tudo de `dados/extrato/` (o que veio do banco, o caderno, as regras, as contas) fica só neste
computador e nunca vai pro backup do GitHub, nem se o `.gitignore` for mexido: o backup
automático segura a pasta pelo caminho. O que `pendentes`, `conferencia` e `resumo` mostram
entra na conversa com o Claude. Quem preferir pode deixar desligada, nas configurações de
privacidade da conta do Claude, a opção que deixa a Anthropic usar as conversas pra treinar o
modelo.

## O que ficar de olho

- O Client Secret vence a cada 180 dias. Quando vier `segredo-vencido`, é só gerar outro.
- A autorização de cada banco na Demo vale 1 ano. Vencida, a leitura daquele banco para
  (costuma vir `item-sem-acesso`, ou a sonda mostra o status do banco com erro): repetir os
  passos 10 e 11 da primeira vez e, se o Item ID mudar, trocar no `PLUGGY_ITENS`.
- A Pluggy avisa que juntar contas de donos diferentes (o CPF e o CNPJ) no mesmo Meu Pluggy
  pode deixar de valer, sem data. Por isso a conta que importa é a da empresa.
- As regras do Meu Pluggy são da Pluggy e podem mudar. Se a conexão parar, contar à pessoa o
  que a palavra disse, sem prometer prazo.
