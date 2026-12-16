# Cardápio de pedidos

Onze pares de pedido vago e pedido bom, no jeito de quem vende em marketplace ou direto pro cliente. O pedido
bom diz o que você quer, pra quê, e como sabe que ficou bom. O produto do exemplo é a
garrafa térmica 1L; na conversa, ele vira o produto do seu projeto. A skill do lado só
vale se a pasta dela existir no projeto; sem ela, o pedido bom funciona na conversa.

## 1. Anúncio

- Vago: "faz um anúncio"
- Bom: "monta o anúncio da garrafa térmica 1L pro Mercado Livre, quero título, descrição e ficha"
- Skill: `/montar-anuncio`

## 2. Preço

- Vago: "quanto cobro?"
- Bom: "quanto cobro na garrafa 1L no Mercado Livre pra sobrar 20% depois das taxas"
- Skill: `/montar-anuncio` (simulador de custos)

## 3. Cliente

- Vago: "responde esse cliente"
- Bom: "responde esse cliente que reclamou do atraso, com educação, mandando o código de rastreio"
- Skill: `/atendimento`

## 4. Vendas

- Vago: "a IA consegue ver minhas vendas?"
- Bom: "quanto vendi em setembro no Mercado Livre e qual anúncio puxou mais"
- Skill: `/conectar` liga o Mercado Livre, se ainda não estiver ligado

## 5. Fotos

- Vago: "faz umas fotos melhores"
- Bom: "faz a capa e as fotos de clima da garrafa 1L a partir das fotos reais que estão em fotos/garrafa, capa com fundo branco"
- Skill: `/gerar-imagens`

## 6. Concorrente

- Vago: "vê o que a concorrência tá fazendo"
- Bom: "analisa os anúncios que dominam a busca de garrafa térmica 1L no Mercado Livre: preço, título e o que os clientes perguntam"
- Skill: `/espionar-concorrente`

## 7. Conversa do WhatsApp

- Vago: "resume essa conversa do WhatsApp com os áudios"
- Bom: "lê a conversa do WhatsApp que exportei com os áudios, da cliente que encomendou a garrafa 1L, e me diz o que ela pediu, o que já combinamos e o que falta responder"
- Skill: `/atendimento` (conversa exportada do celular; os áudios viram texto pela `/transcribe`)

## 8. Anúncio do concorrente no Facebook

- Vago: "vê os anúncios do concorrente no Facebook"
- Bom: "lê a página da Biblioteca de Anúncios da Meta que salvei, com os anúncios do concorrente de garrafa térmica, e me diz quais estão há mais tempo no ar e o que eles prometem"
- Skill: `/espionar-concorrente` (Biblioteca de Anúncios da Meta, salva por você no Chrome)

## 9. Proposta

- Vago: "confere se a proposta não tem preço errado"
- Bom: "confere a proposta da garrafa 1L pro cliente contra o que ele pediu no WhatsApp e a minha tabela de preço: todo preço, prazo e desconto tem que bater"
- Skill: `/humanizar` (conferência contra a fonte; a `/proposta-comercial` roda ela antes de entregar)

## 10. Criativo de anúncio

- Vago: "faz um criativo pro Instagram"
- Bom: "faz os criativos do anúncio da garrafa térmica 1L pro Instagram e pro Facebook, no feed e no Stories, com a foto real que está em fotos/garrafa e o preço em destaque"
- Skill: `/criativo-anuncio`

## 11. Cortes de vídeo

- Vago: "corta minha live"
- Bom: "corta a live de ontem em vídeos curtos em pé, de até 1 minuto, com legenda, nos trechos em que mostro a garrafa 1L por dentro"
- Skill: `/cortar-video` (pacote de vídeo)
