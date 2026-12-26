# Puxar as contas do sistema ou da planilha da pessoa

O alvo é sempre o mesmo: um arquivo em `dados/extrato/conciliacao/entrada/` com as contas a pagar e a
receber, que o `importar` confere e grava. Só leitura: nada se cria, baixa ou muda no sistema dela.

## Achar o caminho

Seguir a escada do `/conectar`, do mais simples pro mais trabalhoso, e parar no primeiro que servir:

1. **Já ligado no projeto?** Bling do pacote de marketplace, por exemplo.
2. **API do sistema.** Conferir na documentação oficial, na hora, se lê contas a pagar e a receber.
3. **Arquivo exportado.** Quase todo sistema exporta planilha: a pessoa baixa e põe na pasta `entrada`.
4. **Navegador logado,** pra baixar esse mesmo arquivo. Nunca pra copiar valor da tela.

Endereços oficiais (conferidos em 2026-12-26; reconferir antes de usar):

| sistema | leitura de contas |
|---|---|
| Bling | `GET /contas/pagar` e `GET /contas/receber`, em https://developer.bling.com.br/referencia. Limite de 3 pedidos por segundo; em pagar, o nome do contato vem em outra chamada |
| Omie | https://app.omie.com.br/api/v1/financas/contapagar/ e `/contareceber/` |
| Conta Azul | https://developers.contaazul.com/open-api-docs/open-api-finance (cada busca cobre no máximo 365 dias) |
| Tiny/Olist | `GET /contas-pagar` e `GET /contas-receber`, em https://api-docs.erp.olist.com |

## Com API: um script pequeno no projeto

`scripts/sistema-<nome>.mjs`, na pasta do projeto. Regras dele:

- Só `GET` (ou o método de listar, em API que só tem `POST`). Nada que crie, altere ou dê baixa.
- Chave lida do `.env` pelo próprio script, e nunca impressa. Ele imprime só uma palavra de resultado
  e a quantidade de contas.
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
