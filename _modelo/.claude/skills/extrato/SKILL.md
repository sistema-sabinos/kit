---
name: extrato
description: >
  Liga a conta do banco da empresa pelo Open Finance (Pluggy Passport), só pra ler, junta as
  movimentações num caderno com o saldo conferido e fecha o mês por categoria. Use quando o
  usuário disser "conecta o banco", "puxa o extrato", "importa esse extrato", "o saldo bateu?", "como fechou o mês
  no banco?", "quanto saiu de tarifa?", "organiza o financeiro pelo banco", ou logo depois de
  instalar o pacote extrato.
---

# /extrato, conta do banco pelo Open Finance

O banco entra pelo Open Finance, pelo Pluggy Passport (o antigo Meu Pluggy; quem já tinha conta segue com
a mesma), um serviço grátis da Pluggy em que a
pessoa liga as contas dela mesma. A conexão fica no nome da pessoa e as chaves ficam no
`.env` do projeto: ninguém de fora, nem quem fez o kit, recebe nada.

É só leitura, e quem garante é o script: ele só sabe pedir pra ver item, conta, lançamento
e fatura. Pagar, transferir ou mudar qualquer coisa no banco não existe nele. Comandos
rodam da raiz do projeto, com `node .claude/skills/extrato/scripts/extrato.mjs <comando>`.

## Primeira vez

Antes de começar, avisar: é grátis pra ler os próprios dados, leva uns 20 minutos com o celular na mão,
e as telas mudam de vez em quando. Guiar um passo por vez, conferindo com a pessoa o que aparece. Se a
tela dela estiver diferente, pedir um print sem os códigos e seguir por ele.

Conectar o banco:

1. Abrir https://passport.pluggy.ai e entrar com Google, Microsoft ou código por e-mail. Não tem senha
   pra criar.
2. O primeiro banco tem de ser uma conta de pessoa física no nome dela: é assim que eles confirmam quem
   é. Clicar em "Conectar e adicionar à carteira" e autorizar no app do banco.
3. Clicar em "Conectar minha conta" e fazer o mesmo com o banco da empresa (CNPJ).

Criar o acesso, no mesmo site:

4. Rodar `node .claude/skills/conectar/scripts/chave.mjs abrir PLUGGY_CLIENT_ID PLUGGY_CLIENT_SECRET
   PLUGGY_ITENS` (uma linha só): abre o arquivo das chaves, o `.env`, com as três linhas prontas. Quem
   cola os códigos é a pessoa, direto no arquivo, nunca no chat.
5. Em "Acesso via API", confirmar o CPF se pedir e criar um time pessoal com qualquer nome.
6. Marcar só a conexão da empresa (a pessoal fica desmarcada) e clicar em "Criar acesso".
7. Colar o Client ID e o Client Secret nas duas primeiras linhas. O secret só aparece uma vez: colar
   antes de fechar a tela. Perdeu, dá pra gerar outro ali mesmo.
8. Em "Conexões na API", esperar o banco mostrar "Disponível na API" e copiar o código que fica embaixo
   do nome dele, o **itemId**. É ele que vai na linha `PLUGGY_ITENS=` (na tela o nome é outro, então
   avisar). Mais de um banco da empresa: um itemId por banco, separados por vírgula.
9. Salvar e fechar o arquivo.

O site também oferece "Conectar seu agente", que deixa o Claude ver as contas na conversa. Serve pra
pergunta rápida e não substitui os códigos: só com eles o script puxa o extrato e confere o saldo.

Conta que não passou pela tela nova (quem criou a aplicação no painel antigo) segue funcionando.

## Pelo arquivo do banco (OFX), quando o Pluggy Passport não serve

Banco que não aparece no Pluggy Passport, conexão que caiu ou pessoa que prefere não ligar nada: ela baixa
o extrato em **OFX** no app ou no site do banco (o nome costuma ser "exportar extrato", e às vezes o
OFX aparece como "Money"). PDF e planilha não servem. Cartão de crédito também não.

1. Pedir um mês inteiro por arquivo, salvo na pasta Downloads ou em `dados/extrato/`. Em outra pasta
   do projeto o script recusa, porque de lá o arquivo iria pro GitHub.
2. `importar-ofx "<caminho do arquivo>"`. Ele responde o período, quantos lançamentos entraram e se o
   saldo bateu.
3. "Falta o saldo do fim do dia": perguntar à pessoa quanto o app do banco mostra no fim daquele dia e
   importar de novo com `--saldo 1234,56`. Sem isso o mês sai, com o saldo "não conferido".
4. "Faltam os dias de X a Y": baixar o extrato desses dias antes.

Importar o mesmo período duas vezes não duplica nada.

## A mesma conta por outro caminho

Quem começou pelo arquivo e depois ligou o Pluggy Passport, ou autorizou o banco de novo, pode ver a mesma
conta aparecer como nova. O `sincronizar` responde `confirmar-conta` e o resumo espera. Rodar
`contas`, perguntar à pessoa se é a mesma e gravar:

- é a mesma: `mesma-conta <id da velha> <id da nova>`. Cada dia passa a valer por um caminho só.
- é outra: `conta-diferente <id da nova>`.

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
7. **Rotina:** combinar com a pessoa uma vez por semana pra "puxa o extrato e concilia": `sincronizar`,
   `conferencia`, `pendentes` do mês, as regras novas e o `/conciliar`, que confere o banco com o que
   estava anotado. No fim do mês, o `resumo` dele. Na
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
| `sem-cnpj` | Conectou, mas nenhuma conta corrente da empresa, em real, trouxe movimentação nos últimos 90 dias. Rodar `ver-sonda` e conferir no Pluggy Passport se o banco da empresa entrou. |
| `falta-chave` e os nomes | Falta essa linha no `.env`. |
| `item-invalido` | O `PLUGGY_ITENS` tem algo que não é um Item ID: copiar de novo em "Acesso via API", "Conexões na API". |
| `credencial-recusada` | Client ID ou Client Secret errado, ou a aplicação foi desligada no painel. |
| `segredo-vencido` | O Client Secret vale 180 dias e venceu: gerar outro no painel e trocar no `.env`. |
| `item-sem-acesso` ou `nao-achado` | Esse Item ID não é desta aplicação, ou a autorização caiu: conferir em "Acesso via API" se o banco está "Disponível na API" e copiar o itemId de novo. |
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
| `confirmar-conta` | Apareceu uma conta que pode ser uma das que já estavam aqui: ver "A mesma conta por outro caminho". |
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
Pluggy Passport atualiza os dados uma vez por dia, então a diferença de um lançamento que o banco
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
- A autorização do banco tem prazo e um dia vence. Aí a leitura daquele banco para (costuma vir
  `item-sem-acesso`, ou a sonda mostra o banco com erro): conectar de novo no Pluggy Passport e, se o
  itemId mudar, trocar no `PLUGGY_ITENS`. Se vier `confirmar-conta` depois, é a mesma conta com outro
  número.
- Grátis é pra ler os próprios dados. Usar pra dado de outra pessoa ou de cliente é plano pago deles. O
  site não diz com todas as letras se a conta da empresa do próprio dono entra no grátis: se aparecer
  cobrança, parar e usar o arquivo OFX.
- As regras do Pluggy Passport são da Pluggy e podem mudar. Se a conexão parar, contar à pessoa o
  que a palavra disse, sem prometer prazo.
