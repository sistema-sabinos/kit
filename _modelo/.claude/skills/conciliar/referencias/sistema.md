# Puxar as contas do sistema ou da planilha da pessoa

O alvo é sempre o mesmo: um arquivo em `dados/extrato/conciliacao/entrada/` com as contas a pagar e a
receber, que o `importar` confere e grava. Só leitura: nada se cria, baixa ou muda no sistema dela.

## Achar o caminho

Seguir a escada do `/conectar`, do mais simples pro mais trabalhoso, e parar no primeiro que servir:

1. **Já ligado no projeto?** O Bling tem leitor pronto: seção "Bling" logo abaixo.
2. **API do sistema.** Conferir na documentação oficial, na hora, se lê contas a pagar e a receber.
3. **Arquivo exportado.** Quase todo sistema exporta planilha: a pessoa baixa e põe na pasta `entrada`.
4. **Navegador logado,** pra baixar esse mesmo arquivo. Nunca pra copiar valor da tela.

Endereços oficiais (conferidos em 2026-12-26; reconferir antes de usar):

| sistema | leitura de contas |
|---|---|
| Bling | leitor pronto, na seção abaixo. Documentação: https://developer.bling.com.br/referencia |
| Omie | https://app.omie.com.br/api/v1/financas/contapagar/ e `/contareceber/` |
| Conta Azul | https://developers.contaazul.com/open-api-docs/open-api-finance (cada busca cobre no máximo 365 dias) |
| Tiny/Olist | `GET /contas-pagar` e `GET /contas-receber`, em https://api-docs.erp.olist.com |

## Bling: o leitor já vem pronto

`node .claude/skills/conciliar/scripts/sistema-bling.mjs AAAA-MM`

Lê as contas a pagar e a receber que vencem no mês e nos 45 dias em volta, e grava `entrada/bling.json`.
Só lê: nada muda no Bling. Depois, `importar dados/extrato/conciliacao/entrada/bling.json`. A chave e a
renovação do acesso são as do `/conectar`, item 8.

Primeira linha da resposta:

| palavra | o que fazer |
|---|---|
| `ok` | seguir pro `importar` |
| `falta-pacote` | o acesso ao Bling vem no pacote de marketplace, que é grátis. Oferecer pelo `/mapear`, dizendo que o resto dele fica quieto. Sem querer, exportar as contas numa planilha (seção "Com planilha") |
| `falta-chave` ou `acesso-vencido` | refazer o passo a passo do Bling no `/conectar`, item 8 |
| `sem-permissao: <o quê>` | marcar essa permissão no aplicativo do Bling e autorizar de novo, pelo mesmo item |
| `canal-desconhecido` | o nome do `--uma-a-uma` não existe no Bling: conferir com a pessoa |
| `backup-aberto` | rodar o `/checar` e acertar o `.gitignore` antes |
| `erro-bling` | esperar uns minutos e tentar de novo |
| `resposta-estranha` | tentar mais uma vez; repetiu, parar e avisar, sem montar o arquivo na mão |

Fora o `ok`, nada foi gravado e o arquivo anterior continua lá.

**Venda de loja.** O marketplace junta várias vendas num depósito só e desconta comissão e frete. Por isso a
venda que veio de uma loja ligada ao Bling não se confere uma por uma: o `mes` mostra a quantidade e o
total por canal, separado. O script lista os canais que achou. Na primeira vez, mostrar a lista e perguntar:

> "Em algum desses canais o dinheiro de cada venda cai sozinho na sua conta?
>
> Pergunto porque marketplace junta várias vendas num depósito só, e aí não dá pra conferir uma por uma.
>
> Tipo: 'não, tudo cai junto', ou 'no meu site cada Pix cai separado'."

Canal em que cai separado: rodar com `--uma-a-uma "<nome do canal>"` (repetir pra cada um) e guardar o comando
inteiro no `_contexto/ferramentas.md`, porque ele vale em toda rodada.

**O que já foi provado:** contas a receber vindas de venda, numa conta de verdade, em 2026-12-26. Conta a
pagar, conta já paga e conta que nasce de nota fiscal seguem a documentação do Bling, sem prova com conta de
verdade. Na primeira vez, conferir a quantidade e o total na tela do Bling antes de conciliar.

## Com API: um script pequeno no projeto

`scripts/sistema-<nome>.mjs`, na pasta do projeto. Regras dele:

- Só `GET` (ou o método de listar, em API que só tem `POST`). Nada que crie, altere ou dê baixa.
- Chave lida do `.env` pelo próprio script, e nunca impressa. Ele imprime só uma palavra de resultado
  e a quantidade de contas.
- Confere se toda conta que veio está no período pedido. Sistema que não conhece um filtro pode ignorar
  calado e mandar outro período: no Bling, contas a receber filtram vencimento por `tipoFiltroData=V`,
  `dataInicial` e `dataFinal`, e o nome de filtro de contas a pagar não faz nada ali.
- Passa por todas as páginas. Parou no meio, não grava arquivo nenhum.
- Traz **todas as situações** (aberta, paga, parcial, cancelada) do período. Puxar só as abertas faz
  toda conta paga parecer que sumiu.
- Valor vai como número que veio da API, sem passar pela IA.

O arquivo, `entrada/<sistema>.json`:

```json
{
  "sistema": "bling",
  "de": "2026-12-01",
  "ate": "2026-12-31",
  "contas": [
    { "id": 981, "sentido": "pagar", "descricao": "Internet", "pessoa": "Vivo", "documento": "",
      "vencimento": "2026-12-10", "pago_em": "2026-12-09", "valor": 120.5, "situacao": "paga", "forma": "boleto" }
  ]
}
```

- `de` e `ate` são o período de vencimento que o arquivo cobre inteiro. Conta fora dele recusa tudo.
- `sentido`: `pagar` ou `receber`. `situacao`: `aberta`, `paga`, `parcial` ou `cancelada`.
- `valor`: número com até 2 casas, sempre positivo.
- `pago_em` quando o sistema disser: com ele, o casamento fica bem mais certeiro.
- `forma` `dinheiro` ou `cartao` sai da conferência, porque não passa no banco conta por conta.
- `forma` `repasse <canal>` é a venda de marketplace, que cai junto com outras: também sai, e o `mes` soma por canal.

Depois: `importar dados/extrato/conciliacao/entrada/<sistema>.json`.

## Com planilha

Salvar em CSV (no Excel, "CSV UTF-8") dentro de `entrada/`. Olhar o cabeçalho e as primeiras linhas,
dizer à pessoa o que entendeu de cada coluna e, com o sim, gravar o mapa em `entrada/mapa.json`:

```json
{
  "sistema": "planilha da loja",
  "sentido": { "coluna": "Tipo", "pagar": ["Saída"], "receber": ["Entrada"] },
  "colunas": { "vencimento": "Vencimento", "valor": "Valor", "descricao": "Conta", "pessoa": "Fornecedor", "situacao": "Status" },
  "situacoes": { "Pago": "paga", "Em aberto": "aberta" }
}
```

- `sentido` também pode ser `"pagar"` ou `"receber"` (planilha de um lado só) ou `"sinal"` (valor
  negativo é pra pagar).
- Sem `de` e `ate`, vale da primeira à última data da planilha.
- Data em `dd/mm/aaaa` e valor escrito à brasileira (ponto no milhar, vírgula no centavo, com ou sem o
  cifrão) entram direto.

Depois: `importar <planilha>.csv --mapa <mapa>.json`, os dois com o caminho de `entrada/`.

## Conferir que veio tudo

O `importar` responde com a quantidade e o total a pagar e a receber. Pedir à pessoa que olhe os
mesmos números na tela do sistema dela, com o mesmo período. Não bateu: não conciliar ainda, e achar o
que faltou (página, filtro de situação, período).

Uma linha com problema recusa o arquivo inteiro, dizendo qual: corrigir na origem ou no script e
importar de novo. Importar de novo nunca duplica.

Conta que estava anotada na mão e também veio do sistema vira pergunta na conciliação: tirar a
anotada com `tirar <código>`.

## Guardar o caminho

Funcionou: uma linha no `_contexto/ferramentas.md` (o sistema, por onde se lê e o script), pra a
rotina da semana repetir sozinha.
