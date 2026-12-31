---
name: montar-anuncio
description: >
  Gera o pacote de copy de um anúncio aprovado pro Mercado Livre (título, descrição,
  ficha, preço e mapa de fotos) e roda o simulador de custos. Use quando o usuário disser
  "monta o anúncio do [produto]", "gera o copy", "preciso do título e da descrição",
  "roda o simulador", "quanto sobra a R$ X".
---

# /montar-anuncio, o pacote de copy de um anúncio

## O que essa skill faz

Pega um anúncio ou kit aprovado (`decisao.json`) e escreve tudo que o cadastro
precisa: título, descrição, ficha, preço por modalidade, FAQ e o mapa que diz o
que cada foto mostra. Não cria imagem: quem faz é o `ml-designer`, pela
`/gerar-imagens`. É um anúncio por produto: um título, uma capa.

## Dependências

- `dados/pipeline/<slug>/decisao.json` (contrato 3): a fonte da decisão. O
  `plano-anuncios-<categoria>.md` é leitura de apoio, nunca fonte do JSON
- `fornecedores/<f>/concorrentes/<categoria>/<produto>.md`, com
  `vocabulario.txt` e `atributos.json` da mesma pasta: o briefing do
  `ml-espiao`, com as seções de perguntas e opiniões reais (a mina de ouro)
- `dados/avaliacoes/<slug>.md`, quando existir (opcional): o ângulo recomendado
  guia título e descrição, e cada item do plano de conserto vira resposta na
  descrição ou slot de foto
- `fornecedores/<f>/catalogo-analisado.csv` (contrato 0): EAN, custo, peso,
  dimensões
- `_contexto/mercado-livre.md`: `imposto_pct`, piso de margem, `reputacao`
- `_contexto/vereditos-legais.md`: a ficha de conformidade, em produto regulado
- `referencias/modelo-descricao.md`: os 10 blocos da descrição
- `.claude/skills/mercado-livre/referencias/precificacao.md`, `regras-ml.md`
  e `contratos.md`
- `_contexto/empresa.md` e a voz da marca (Mapa do `AGENTS.md`): o tom, com
  as proibições de escrita do `_contexto/preferencias.md`

Caminhos que começam em `referencias/` e `scripts/` são relativos à pasta desta
skill; `_contexto/`, `dados/`, `fornecedores/` e `anuncios/` são da raiz do
projeto.

## Fluxo

### 1. Entrada

O slug (o `/mercado-livre` despacha com ele; avulso, inferir da conversa).
Conferir que `decisao.json` tem `aprovado: true`; sem isso, parar: decisão é
gate da pessoa.

### 2. O título

- O limite de caracteres, contando espaço, é o da categoria: o Mercado
  Livre muda de uma pra outra (`max_title_length` na API, conferido em
  2026-12-15), e o `--montar` da publicação direta lê o limite da categoria
  e barra o que passar. Sem a categoria em mão, mirar em até 60. Estrutura:
  produto principal, característica-chave, diferencial, uso ou público se
  couber.
- Marca no título: com `marca` na `decisao.json`, o título segue a ordem
  produto + marca + modelo; sem `marca` (produto sem marca ou kit que mistura
  marcas), o título fica sem marca. Produto compatível com outra marca usa
  "para" ou "compatível com", nunca "tipo", "semelhante" ou "igual a"
  (Mercado Livre, conferido em 2026-10-12). O `--montar` barra título sem a
  marca da decisão.
- Vocabulário do `vocabulario.txt`: a palavra mais buscada do nicho entra,
  porque o título trava depois da primeira venda e é a única chance.
- Sem termo proibido
  ("promoção", "grátis", "oferta", "brinde", "melhor", "original", porcentagem
  de desconto; conferido em 2026-09-23, conferir ao
  vivo).
- Fica fora do título também (Ajuda e Central de Vendedores do Mercado
  Livre, conferido em 2026-12-15): cor e tamanho (vão pra ficha ou viram
  variação), novo, usado ou recondicionado, pontuação e símbolo (as palavras
  se separam só por espaço), frete grátis, devolução, parcelamento, desconto
  e promoção. A palavra "estoque" no título leva o anúncio à moderação.
- Contato nenhum no título nem na descrição: telefone, e-mail, link (site
  ou encurtado), WhatsApp, arroba de rede social ou endereço exato (a zona
  e o horário de atendimento podem). O Mercado Livre pode
  pausar o anúncio que tiver (conferido em 2026-12-15), e o `--montar` da
  publicação direta barra.
- Gerar 3 ou 4 variações internamente e fechar em uma, dizendo qual busca ela
  pega e por quê. As palavras que ficaram de fora vão pra descrição.

### 3. A descrição

Seguir `referencias/modelo-descricao.md`, os 10 blocos na ordem. Além do
modelo:

- A palavra-chave principal 2 ou 3 vezes ao longo do texto, as secundárias e as
  de cauda longa espalhadas, sem empilhar e sem virar lista.
- Antecipar objeção e calibrar expectativa: cada frustração recorrente das
  avaliações de 1 a 3 estrelas do briefing é respondida antes de o cliente
  perguntar, posicionando o produto pra atrair quem dá 5 estrelas e afastar
  quem devolveria.
- Seção Avaliações do briefing vazia ou com erro: a fonte vira as perguntas
  reais e as descrições dos concorrentes, e o recibo diz "sem avaliações de
  concorrente nesta rodada"; nunca completar objeção de cabeça.
- Emprestar a língua das avaliações de 4 e 5 estrelas.
- Original: o texto do concorrente é referência de vocabulário, nunca de frase.
- Kit: a composição exata, com a quantidade de cada item.
- Produto regulado: a frase de regularização e as alegações literais da ficha
  de conformidade, e nada além delas.

### 4. A ficha técnica

Os atributos consensuais do nicho (`atributos.json`), preenchidos com o que o
catálogo e o briefing dizem. Marca na ficha: a marca real do produto (a da
embalagem), gravada em `marca` na `decisao.json`, também em revenda e
dropshipping de produto original; `Genérica` (o valor que o Mercado Livre pede,
conferido em 2026-10-12) só quando o produto não tem uma marca só, como o artesanal, o
kit de itens sem marca ou o kit que mistura marcas; nunca o nome da loja. Peso e dimensões
com o dado real do catálogo; sem dado, `[PREENCHER]` e pendência, porque peso
errado custa dinheiro em toda venda. GTIN: o EAN do catálogo quando confiável;
kit montado por você nunca tem, e código inventado derruba o anúncio. NCM: o
do catálogo do fornecedor quando ele informa; senão `null` no `copy.json` e a
pendência "NCM: pedir à contadora", porque classificação fiscal é assunto dela.

### 5. O preço, provisório

Base: `preco.alvo_pos_desconto` de `decisao.json` (o que o cliente paga, sobre
o qual a comissão incide); `preco.tabela` é a lista inflada. A margem sai do
script, nunca de cabeça:
`node .claude/skills/mercado-livre/scripts/margem.mjs --preco <alvo_pos_desconto> --custo <custo_total> --frete <envio> --categoria <cat> --tipo classico --logistica <logística>`.
A categoria é o `category_id` da primeira linha de
`node .claude/skills/mercado-livre/scripts/consultar-ml.mjs "/sites/MLB/domain_discovery/search?limit=1&q=<título codificado>"`,
a mesma que a publicação vai escolher; o título vai codificado pra endereço
como o `encodeURIComponent` faz (espaço vira `%20`, `&` vira `%26`, `+` vira
`%2B`, `#` vira `%23`, `%` vira `%25`), senão a busca corta ou troca letra e
acha outra categoria. O envio é o `list_cost` que a `precificacao.md` ensina a buscar,
com o mesmo preço, o mesmo tipo e a mesma logística de cada rodada do script
(o `logistic_type` da consulta igual ao `--logistica`), porque ele muda com
os três (nunca zero abaixo de R$ 79). A logística é a
que a pessoa usa no envio, a mesma da `/decidir-anuncio` (agência `drop_off`,
Coleta `cross_docking`, Flex `self_service`, Full `fulfillment`); sem ela,
perguntar, porque ela muda a tarifa fixa. O script pega a comissão, já com a
tarifa fixa, e o imposto da configuração, e devolve `margem_rs`, `margem_pct`,
`comissao_pct` e `data`. Clássico no alvo da decisão; Premium com `--tipo
premium`, rodando em preços terminados em ,90 a partir do Clássico e subindo
até o `margem_rs` alcançar o do Clássico, sempre abaixo de `preco.tabela` (a
publicação desconta da tabela até o preço de cada modalidade). Se nenhum ,90
abaixo de `preco.tabela` alcançar, o Premium fica no último deles, com a
pendência "Premium não segura a margem do Clássico" na tabela, e o simulador
decide a modalidade. Respeitar o
degrau dos R$ 79 e terminar em ,90; o degrau está datado na `precificacao.md`,
conferir ao vivo antes de cravar preço. Sem autorização do ML (o
`consultar-ml.mjs` ou o `margem.mjs` sai 1) ou com a busca da categoria vazia, a
comissão vem da Central de Vendedores, com data, e a conta segue a
`precificacao.md`; nunca comissão de memória. A logística entra na tabela do
mesmo jeito, com ou sem o script. O `margem_rs` do Clássico vai
pro `margem_provisoria_rs` do `copy.json`.

Tabela no `copy.md`:

```
| Modalidade  | Preço   | Logística | Comissão usada          | Margem provisória |
|-------------|---------|-----------|--------------------------|-------------------|
| ML Clássico | R$ X    | drop_off  | N% (fonte, AAAA-MM-DD)  | R$ Y (validar no simulador) |
| ML Premium  | R$ X    | drop_off  | N% (fonte, AAAA-MM-DD)  | R$ Y (validar no simulador) |
```

A margem daqui é provisória e vai marcada assim. Quem crava o número oficial é
o simulador (seção "O simulador oficial", abaixo), rodado pelo `ml-auditor` no gate antes do cadastro ou
pela pessoa no chat.

### 6. O mapa de fotos

Uma capa só (`01-capa`): produto inteiro, fundo branco puro, sem texto e sem
logo. As secundárias na ordem dos slots de `decisao.json`, cada uma com o
papel, o que mostra e a nota do que funciona no nicho. Cada objeção do
briefing que dá pra mostrar vira um slot: quem tira a dúvida na imagem não abre
pergunta e não devolve.

### 7. O FAQ

De 4 a 8 perguntas, nesta ordem de fonte: perguntas reais dos anúncios
concorrentes; objeções das avaliações de 1 a 3 estrelas viradas em pergunta e
resposta honesta; o que os concorrentes já anteciparam nas descrições.
Resposta curta, na língua do cliente, sem prometer o que o produto não entrega.
Nada inventado: cada item leva a fonte.

### 8. Gravar

- `anuncios/<slug>/copy.md`: título (com contagem de caracteres e a busca que
  pega, mais as palavras que foram pra descrição), descrição completa, ficha,
  FAQ, tabela de preços, mapa de fotos, pendências (EAN a confirmar, peso e
  dimensão, alérgenos, fotos cruas). Se já existe, perguntar antes de
  sobrescrever.
- `dados/pipeline/<slug>/copy.json`: contrato 4 do `contratos.md`, os mesmos
  valores do `copy.md` (o `ml-auditor` reprova divergência).
- `dados/pipeline/<slug>/status.json`: etapa `copy` com `ok`, `etapa_atual`
  `copy`, pendências acrescentadas.

### 9. Resumo no chat

Título com a contagem, as palavras plantadas na descrição, preço por modalidade
e margem provisória, quantas fotos no mapa, pendências. Sem colar a descrição.

## O simulador oficial (`scripts/simular.mjs`)

O número final de preço sai do simulador de custos do Mercado Livre, logado na
sua conta, lido pelo Chrome dedicado. Tabela de comissão envelhece; o
simulador não.

```
node .claude/skills/montar-anuncio/scripts/simular.mjs --termo "<produto ou categoria>" --preco 39,90 --tipo classico --frete comprador --custo 15
```

- `--termo`: o que digitar na busca de categoria; o primeiro card sugerido é o
  escolhido (confira no JSON se a categoria faz sentido)
- `--preco`: com vírgula ou ponto; 1.500 são mil e quinhentos
- `--tipo`: `classico` ou `premium`; `--frete`: `gratis` ou `comprador`
- `--custo`: opcional; com ele o script calcula o lucro líquido usando o
  `imposto_pct` de `_contexto/mercado-livre.md` (sem imposto na configuração,
  ele para e manda rodar `/mercado-livre`). Custo escrito 1.500 ele recusa,
  porque dá pra ler de dois jeitos: escreva 1500 ou 1.50

Saída em JSON: `tarifa_venda`, `custo_envio`, `voce_recebe` e, com `--custo`,
`lucro` (imposto, lucro líquido, margem). `custo_envio` (e também
`tarifa_venda`) pode vir `null` quando a tela do simulador não fecha a conta
sozinha: nesse caso olhar a tela do simulador e nunca completar o número de
cabeça. Acima de R$ 79 o frete grátis é obrigatório e o script avisa quando
isso travar a escolha (conferido ao vivo em 2026-09-24; conferir ao vivo de
novo antes de agir, porque o Mercado Livre pode mudar a regra). Rodar nas duas
modalidades e ficar com a de maior lucro líquido. Precisa do Chrome dedicado
aberto
(`node .claude/skills/mercado-livre/scripts/abrir-chrome.mjs`) e do Playwright
da skill `mercado-livre` instalado. Se a página do Mercado Livre mudar e o
script não achar "Você recebe", ele avisa em vez de inventar número: a pessoa
lê o valor na janela e anota com a data.

## Regras

- Nunca inventar especificação: o que não está no catálogo nem no briefing
  fica `[PREENCHER]` e vira pendência.
- Um anúncio por produto. Segundo posicionamento é produto ou kit novo.
- Tom da voz da marca, com as proibições do `_contexto/preferencias.md`; sem travessão; sem cara de IA. Com a /humanizar no projeto, rodar o varredor dela no título, na descrição e no FAQ, como aviso que não trava a etapa, e levar o que ele achar pro resumo final.
- Sem contato externo na descrição, nem do fabricante.
- Preço do Mercado Livre é provisório até o simulador falar.
