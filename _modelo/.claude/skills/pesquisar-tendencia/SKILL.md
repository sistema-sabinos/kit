---
name: pesquisar-tendencia
description: >
  Pesquisa de mercado no Mercado Livre pros produtos de uma categoria do fornecedor: faixa
  de preço, concorrência e nota de oportunidade. Use quando o usuário disser
  "pesquisa o mercado de [categoria]", "quanto está saindo [produto] no Mercado Livre",
  "vale a pena vender isso?".
---

# /pesquisar-tendencia, o mercado de uma categoria em números

## O que essa skill faz

Pega os produtos que passaram na `/analisar-catalogo` e, pra cada um, mede o
que o Mercado Livre está vendendo: preço mínimo, mediano e máximo, quantos
anúncios disputam, se existe página de catálogo e quem disputa a compra nela,
e a margem bruta na mediana. Sai um `.md` pra ler e um `.csv` que a
`/decidir-anuncio` consome. Na esteira, quem roda é o agente `ml-minerador`.

## Dependências

- `fornecedores/<f>/catalogo-analisado.csv` (a `/analisar-catalogo` rodou)
- `_contexto/vereditos-legais.md`: produto sem veredito válido não entra
- `.env` com a autorização do Mercado Livre (`/conectar`, seção Mercado Livre e Bling)
- Chrome de leitura (sem login, abre sozinho)
- `.claude/skills/conectar/referencias/navegador.md`, os cuidados com o
  Chrome: ler antes de clicar ou navegar
- `.claude/skills/mercado-livre/referencias/contratos.md`, seção 0: as colunas que saem daqui

## Fluxo

### 1. Fornecedor e categoria

Perguntar, ou tirar da conversa ou do despacho. Uma categoria por rodada.

### 2. Carregar os produtos

Ler o `catalogo-analisado.csv` e ficar com as linhas da categoria pedida com
`status` `OK` ou `CUIDADO`. Mais de 15 produtos: perguntar se roda tudo ou em
dois lotes. Produto sem `custo` fica de fora, com aviso (sem custo não há margem).

### 3. Escolher o termo de busca de cada produto

O termo é o que um comprador digitaria, e decide a qualidade da pesquisa:

- Partir do nome do catálogo, limpo: sem código de fabricante, sem unidade de
  embalagem quando ela é genérica ("cx 12 un").
- Manter o que muda o produto: tamanho, sabor, quantidade no kit.
- Na dúvida, o termo mais curto que ainda descreve o produto certo.

### 4. Montar a entrada

Gravar `fornecedores/<f>/pesquisa-input-<categoria>.json`, uma lista:

```json
[
  { "nome": "Suspiro Tradicional 1 kg", "custo": 30.0, "termo": "suspiro 1kg", "cuidado": null },
  { "nome": "Bala de Gengibre 500 g", "custo": 12.5, "termo": "bala de gengibre", "cuidado": "descrição sem citar efeito" }
]
```

`nome` igual ao do CSV. `custo` em número com ponto. `cuidado` traz a
observação dos produtos `CUIDADO`, ou `null`.

### 5. Coletar

```bash
node .claude/skills/pesquisar-tendencia/scripts/coletar-cdp.mjs --fornecedor <f> --categoria <c>
```

O script abre sozinho o Chrome de leitura, sem login (reaproveita se já estiver
aberto). Se ele falhar, é bloqueio: parar e dizer o que aconteceu, porque o
pacote não tem rota paga de coleta. Ele abre a busca de cada termo (até duas páginas, 120 anúncios),
consulta o catálogo unificado pela API, grava
`_raw-pesquisa-<categoria>.json` e no fim gera o `.md`, o `.csv` e a etapa
`pesquisa` em `dados/pipeline/_categorias/<f>-<categoria>.json`. Leva mais de
10 segundos por produto, de propósito: navegação com ritmo de gente. A cada
produto coletado o arquivo bruto já é salvo: caiu no meio (energia, fechou o
Chrome), rodar de novo com `--retomar`, que pula quem já foi coletado hoje e
avisa quantos pulou.

Pra só refazer os arquivos a partir da coleta que já existe:
`node .claude/skills/pesquisar-tendencia/scripts/pesquisar.mjs --fornecedor <f> --categoria <c>`.

### 6. Revisar o que veio sem dado

Produto `sem dado` (a busca foi barrada, veio vazia ou a página mudou) merece
uma segunda tentativa com outro termo: rodar de novo com um `pesquisa-input`
só com o produto do termo novo; a coleta junta com o que já estava. O Mercado
Livre barrou o Chrome de leitura (muro ou captcha): não insistir, usar o modo
assistido abaixo. Recado de Chrome de leitura numa conta: sair da conta naquela
janela e rodar de novo. Persistiu, vira pendência no resumo, nunca preço inventado.

### Modo assistido (Ctrl+S)

Quando o Mercado Livre barra o robô. A pessoa abre a busca de cada termo no
Chrome de sempre dela, espera os anúncios aparecerem, salva com Ctrl+S como
"Página da Web, completa" em `dados/ml-salvo/` com o nome
`busca-<termo-com-hifen>.html` e roda o mesmo comando com `--de-salvos`. Só a
página salva entra (a primeira da busca); no fim o script lista o link e o
nome de cada busca que ainda falta salvar.

Confira também a mediana: kit e unidade na mesma busca distorcem a faixa
(um "kit 10" no meio de unidades puxa a mediana pra cima). Se aconteceu, dizer
no resumo e sugerir termo mais preciso.

### 7. Recomendação de imagens

Pros produtos com nota 50 ou mais, acrescentar no `.md`, dentro da seção do
produto, um bloco "Recomendação de imagens (dado de mercado)", lido só dos
títulos dos cinco primeiros anúncios, porque a coleta não guarda foto: o que os
títulos prometem (kit, uso, medida, cor) e o que quase ninguém diz (a lacuna).
O que a capa mostra, se usa texto e se mostra o produto em uso vem da
`/espionar-concorrente`, que abre as fotos; sem ela, escrever "capa: sem dado
(a coleta não olha foto)". Quem lê este bloco é a `/decidir-anuncio`, junto com
os briefings da espionagem, e o plano de fotos final sai com a pessoa.
Escrever esse bloco só depois do último processamento, porque reprocessar
refaz o `.md` e apaga o que foi acrescentado.

### 8. Resumo no chat

Sem despejar tabela. Total de produtos e quantos em cada classificação, os
três melhores e os três piores (nome e nota), alertas (sem dado, mediana
distorcida, loja oficial dominando) e os caminhos dos arquivos. Perguntar se
roda a próxima categoria.

## A nota de oportunidade

Começa em 50 e vai de 0 a 100:

| Sinal | Pontos |
|---|---|
| mediana de preço pelo menos 2 vezes o custo | +10 |
| mediana pelo menos 3 vezes o custo | +10 |
| menos de 20 anúncios na busca | +10 |
| tem catálogo unificado e nenhuma loja oficial entre os 5 que disputam | +5 |
| mediana abaixo de 1,5 vez o custo | -10 |
| o mais barato mais de 25% abaixo da mediana (guerra de preço) | -5 |
| mais de 50 anúncios com preço colado (faixa menor que 20% da mediana) | -15 |

Sem nenhum anúncio da busca mostrando venda ("+50 vendidos" no card), a nota para em 69: margem boa e
pouca concorrência também descrevem o produto que ninguém compra.

70 ou mais é `oportunidade forte`; 50 a 69, `vale considerar`; 30 a 49,
`desafiador`; abaixo de 30, `fora`. Sem preço lido, `sem dado`. Preço fora de
30% a 500% da mediana é descartado antes da conta (erro de leitura ou anúncio
de outra coisa).

A nota é heurística: ordena a conversa, e quem decide é a pessoa, na
`/decidir-anuncio`. Se ela discordar da nota de algum produto, perguntar se
quer registrar o porquê em `_contexto/empresa.md`, pra calibrar a próxima vez.

## Regras

- Custo zero. A coleta é pelo Chrome de leitura e pela API gratuita do Mercado
  Livre; não existe rota paga neste pacote.
- Nunca inventar dado. Busca vazia é `sem dado`, com o motivo.
- Um produto que falha não para a rodada: vira erro na linha dele e a coleta segue.
- Rodar de novo quando o catálogo mudar, e antes de decidir anúncio pago de um produto.
- O layout da busca muda sem aviso. Se todo produto vier `sem dado` com
  "nenhum anúncio lido", a página mudou: olhar a janela do Chrome de leitura e
  avisar que o `coletar-cdp.mjs` precisa de ajuste, com a data.
