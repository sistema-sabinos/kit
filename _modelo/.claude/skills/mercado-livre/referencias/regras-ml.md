# Regras do Mercado Livre que mudam a conta

> Medidas em conta real entre 2026-03 e 2026-09. Regra de
> plataforma envelhece: antes de agir sobre qualquer item daqui, conferir ao vivo
> na Central de Vendedores ou na API, e anotar a data nova ao lado.

- **Custo de envio por peso, mesmo sem frete grátis (desde 2026-03-02).** A
  tarifa fixa por faixa de preço acabou. Virou custo operacional por peso,
  dimensão e cubagem, e abaixo de R$ 79 sai do vendedor mesmo escolhendo "não
  oferecer frete grátis". Nunca lançar zero de envio nessa faixa. Peso e
  dimensão errados no cadastro custam dinheiro em toda venda.
- **A descrição ranqueia (desde 2026-04-05)**, com o mesmo peso do título e da
  ficha. O título trava depois da primeira venda; a descrição segue editável.
  É nela que entram as palavras-chave que não couberam no título.
- **Título não se edita depois da primeira venda**: a ordem e as palavras
  certas entram de primeira.
- **Marca no título e na ficha** (conferido em 2026-10-12 na ajuda "Como criar
  um bom título" e nas notas da Central de Vendedores sobre título e
  propriedade intelectual). "No título: Informe a marca real do produto que você
  oferece", na estrutura "produto + marca + modelo", e na ficha a marca real ou
  `Genérica` quando não há marca. Marca no título: com `marca` na
  `decisao.json`, o título segue a ordem produto + marca + modelo; sem `marca`
  (produto sem marca ou kit que mistura marcas), o título fica sem marca.
  Produto compatível com outra marca usa "para" ou "compatível com", nunca
  "tipo", "semelhante" ou "igual a" (Mercado Livre, conferido em 2026-10-12).
  Nunca dar a entender que é distribuidor ou loja oficial sem autorização da
  marca.
- **Modelo na ficha** (busca de 2026-11-19 sem regra oficial do Mercado
  Livre sobre isso; é prática testada de vendedor). Produto com modelo de
  fábrica leva o modelo real. Produto sem modelo de fábrica (genérico,
  dropshipping, kit de itens sem marca) leva no Modelo uma busca que o
  comprador faria e que o título não cobre, tipo título "Moedor de Café
  Elétrico" e Modelo "Triturador de Grãos". Nunca a marca de outro fabricante
  no Modelo.
- **Título com até 60 caracteres** (conferido em 2026-09-24). O que não
  coube vai pra descrição, que também ranqueia. O limite exato é o da
  categoria e muda de uma pra outra (`max_title_length` na API, conferido em
  2026-12-15); 60 fica de alvo quando a categoria ainda não está em mão.
- **O que fica fora do título** (Ajuda e Central de Vendedores, conferido em
  2026-12-15): cor e tamanho (viram variação ou ficha), novo, usado ou
  recondicionado, pontuação e símbolo (as palavras se separam só por espaço),
  frete grátis, devolução, parcelamento, desconto e promoção. A palavra
  "estoque" no título leva o anúncio à moderação.
- **Contato nenhum no anúncio** (Ajuda e Central de Vendedores, conferido em
  2026-12-15): telefone, e-mail, usuário de rede social ou de mensagem
  (WhatsApp, arroba), link e link encurtado e endereço exato, no título, na
  descrição, nas
  fotos e nas perguntas e respostas, nem do fabricante. O anúncio pode ser
  pausado, e a reincidência pode levar à suspensão da conta. A zona onde o
  vendedor está e o horário de atendimento podem.
- **Campos do Bling que chegam no anúncio** (conferido em 2026-09-24). A
  descrição que o Bling manda pro Mercado Livre é a do campo de descrição
  curta, com `<br>` nas quebras de linha; a condição vai marcada como
  "Novo" (valor 1 do campo `condicao`); o custo só grava pelo vínculo do
  produto com o fornecedor. Categoria de alimento recusa anúncio sem a
  condição "Novo" (não conferido ao vivo em 2026-09-24: ajuda.bling.com.br
  e api.mercadolibre.com devolvem 403 pro robô; vem da operação de origem,
  conferir na fumaça do plano D).
- **A busca é, em grande parte, página de catálogo** (medido em 2026-08-14:
  85% dos resultados). Em catálogo, a venda mostrada soma todos os vendedores
  e a foto é a mesma pra todos, então a alavanca é preço e reputação, e o
  criativo pesa pouco. O que mostra a disputa real é
  `GET /products/<id-do-catalogo>/items?limit=100`.
- **Anúncio de terceiro não se lê por API** (`GET /items/<id>` de outro
  vendedor devolve 403). O que funciona é a página aberta no Chrome de leitura,
  sem login, ou salva por você com Ctrl+S (modo assistido; regra abaixo).
  `GET /reviews/item/<id>` (avaliações) só responde pra anúncio da própria conta:
  medido em 2026-10-08, 403 em 5 anúncios de concorrente com token válido e 200 no
  anúncio próprio.
- **A paginação da busca só anda clicando em "Seguinte"** e conferindo que a
  URL mudou. Os links da barra vêm com `href` vazio, e montar a URL na mão volta
  pra página 1.
- **GTIN inválido derruba o anúncio.** Faltando só reduz visibilidade; errado
  pausa ou exclui. Kit montado por você: marcar "não tem", nunca reaproveitar o
  código de um componente.
- **Vídeo do anúncio (Clips):** a API não expõe; só dá pra ver abrindo a página.
  Requisitos em `clips.md`.
- **Campanha cofinanciada disponível é dinheiro parado.**
  `GET /seller-promotions/users/<id>?app_version=v2` lista o que está aberto;
  nas SMART o Mercado Livre banca parte (`meli_percentage` contra
  `seller_percentage`). Entrar em campanha é decisão de chat, com o "pode ir".
- **Mercado Ads fala em ROAS** (desde 2025-10). ACOS é 1 dividido por ROAS.
- **Full endureceu (2026-05-20):** bloqueio de item acima de 20 kg, lado acima
  de 80 cm ou 125 L, preço mínimo por categoria, armazenagem cobrada, item
  parado 90 dias paga penalidade. Só vale pra quem gira.
- **Moderação de produto regulado (política 1072):** descrição precisa do número
  de registro ou da observação de que o órgão foi comunicado, e três quedas do
  mesmo anúncio queimam o anúncio. Detalhe na `/pode-vender`.

## O que o kit faz no Mercado Livre, e o que nunca faz

> Conferido em 2026-12-08 nos termos do programa de desenvolvedores do Mercado
> Livre e no robots.txt do site. Vale pra toda skill e pra toda conversa.

- **Mexer na sua conta, só pela API oficial.** Publicar, pausar, responder
  pergunta, mudar preço: tudo pela porta oficial do Mercado Livre, com a
  autorização que você deu no `/conectar`. Nenhum robô clica dentro da sua conta.
- **Ler concorrente, só no Chrome de leitura ou no modo assistido.** O Chrome de
  leitura é um Chrome à parte, sem login em conta nenhuma, que abre sozinho e
  anda devagar, com pausa de gente entre uma página e outra. Se o Mercado Livre
  barrar, entra o modo assistido: você abre a página no seu Chrome, salva com
  Ctrl+S e a skill lê o arquivo. Pelo navegador logado da IA (o MCP `navegador`)
  nenhuma página do Mercado Livre abre: a trava `barrar-mcp` barra. Se você
  quiser ver o painel da sua conta, abra na mão.
- **O login no Mercado Livre é sempre seu**, na janela, com a sua senha e o seu
  código. O kit não guarda a senha do Mercado Livre e nunca entra na conta
  sozinho.
- **Nada de driblar o site**: sem proxy (trocar o endereço de internet pra
  parecer outra pessoa), sem resolver captcha, sem fingir ser outro navegador.
- **O simulador de custos fica no Chrome dedicado logado.** Ele é ferramenta do
  próprio Mercado Livre pra sua conta e só lê o resultado da conta (escolha do
  kit em 2026-12-08).
- **Por quê.** Os termos de desenvolvedor do Mercado Livre proíbem robô e
  raspagem do site (item 7.6), proíbem contornar limite da API (item 7.5) e
  deixam o Mercado Livre cortar o seu acesso à API a qualquer hora, sem aviso
  (item 14). O robots.txt do site pede pros robôs de IA ficarem de fora. Se o
  Mercado Livre ligar uma leitura de robô à sua conta, pode cortar a API, e aí
  caem junto publicar, responder e auditar. Por isso a leitura roda longe da
  conta, e a conta só se mexe pela porta oficial.
