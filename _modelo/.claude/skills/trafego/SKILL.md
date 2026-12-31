---
name: trafego
description: >
  Tráfego pago no Instagram e no Facebook (Meta Ads): diz o que cortar e o que escalar,
  sem aplicar nada sem o "pode ir". Use quando o usuário disser
  "como estão meus anúncios do Instagram", "o que está queimando dinheiro na Meta",
  "quanto posso pagar por um lead". Anúncio pago do Mercado Livre é com o /mercado-ads; se
  a pessoa disser só "meus anúncios", perguntar de qual plataforma.
---

# /trafego, Anúncio julgado por régua

Esta skill lê, calcula e propõe. Quem aplica na conta é o usuário aprovando, uma ação por vez.

## Dependências

- `_contexto/trafego.md`, a régua do negócio, criada pela entrevista abaixo
- `_contexto/empresa.md`, o que se vende, pra quem e com que margem
- A conta de anúncio ligada pelo conector oficial da Meta (o passo está no `/conectar`, item 5), ou um export em `dados/trafego/`

Os caminhos que começam em `referencias/` e `scripts/` são relativos à pasta desta skill, e os que começam em `_contexto/` e `dados/` são relativos à raiz do projeto.

## Primeiro de tudo: existe régua?

Se `_contexto/trafego.md` não existir, rodar a entrevista antes de abrir qualquer número de conta. Julgar anúncio sem saber quanto vale um resultado é chute com cara de método.

## A entrevista

Três perguntas, uma por mensagem, no formato de 4 partes (pergunta simples, por que pergunto, exemplos, repergunta se vier vago). Nesta ordem:

**1. O que conta como resultado pro seu negócio?**

- Por que pergunto: a régua inteira e o evento que a plataforma persegue mudam com a resposta.
- Exemplos: "compra no site", "lead no formulário", "conversa no WhatsApp".
- Vira o campo `objetivo`, com o valor `compra`, `lead` ou `conversa`.

**2. Quanto vale um desses, em reais?**

- Por que pergunto: é o ticket, e todo limite do método é múltiplo dele. Sem ticket não existe corte.
- Se o objetivo é compra, o ticket é o preço do produto, direto.
- Se é lead ou conversa, não existe preço de prateleira, então perguntar as três coisas da conta do ticket: de cada 10 pessoas que entram em contato quantas viram cliente pagante, quanto esse cliente paga, e que fatia dessa receita pode ir pra anúncio depois de custo e imposto. A conta está na seção "O ticket" do `referencias/metodo.md`.
- Fazer a conta e devolver o número em voz alta: "um contato vale até R$ X pra você". O usuário precisa ouvir o ticket antes de ver o primeiro corte.

**3. Quanto tempo leva entre o clique e esse resultado acontecer de verdade?**

- Por que pergunto: esse prazo define o perfil de nicho e quantos dias esperar antes de julgar um anúncio.
- Exemplos: "compram na hora", "respondem no dia e fecham na semana", "demora um mês de conversa".
- Cruzar a resposta com a tabela de perfis do `referencias/metodo.md`, propor o perfil (`alto_ticket`, `low_ticket`, `leads` ou `local`) e confirmar com o usuário.

Ao fim, gravar `_contexto/trafego.md` copiando `referencias/regua-exemplo.md` e trocando os valores do bloco marcado como `regua` pelas respostas. Manter os nomes das linhas, que são o que o script lê. Os três campos que a entrevista não pergunta: `margem_minima` fica em zero enquanto o usuário não declarar um piso próprio de prejuízo, `origem_do_resultado` fica em `meta` enquanto o resultado vier da própria plataforma, e `contas` recebe os identificadores das contas vigiadas.

Mostrar o bloco gravado na conversa e perguntar se ficou certo.

## A leitura da conta

Três fontes, na ordem de atrito, da menor pra maior:

1. O conector oficial de anúncios da Meta, se estiver ligado (o passo está no `/conectar`, item 5). É o caminho normal.
2. Um export do gerenciador, colado ou salvo em `dados/trafego/`.
3. Um print lido na conversa, quando não houver outro jeito.

Pelo conector, na primeira leitura de cada conversa: listar as ferramentas que o servidor devolve e montar o extrato só com campo que veio de alguma delas. Campo que nenhuma ferramenta preencheu fica fora do JSON, e `ctr_base` e `cpm_base` nunca se inventam. O mapa de qual ferramenta preenche qual campo, com fonte e data, está em `referencias/fatos.md`; vale o nome que o servidor devolver hoje, e ferramenta que não aparece na lista não se chama.

Seja qual for a fonte, o resultado vira sempre o mesmo extrato em JSON, salvo em `dados/trafego/conta-AAAA-MM-DD.json`:

```json
{
  "conta": "<id da conta>",
  "fonte": "<conector, export ou print>",
  "de": "<AAAA-MM-DD>", "ate": "<AAAA-MM-DD>", "hoje": "<AAAA-MM-DD>",
  "resultado_ate": "<AAAA-MM-DD, até quando o resultado já está contabilizado>",
  "gasto_lido_em": "<AAAA-MM-DD, quando o gasto foi lido>",
  "anuncios": [
    {
      "id": "<id>", "nome": "<nome do anúncio>", "campanha": "<id da campanha>",
      "ativo": "<true ou false>", "campanha_ativa": "<true ou false>", "no_ar_desde": "<AAAA-MM-DD>",
      "gasto": "<número>", "gasto_ontem": "<número>", "resultados": "<número>", "receita": "<número>",
      "orcamento_dia_campanha": "<número>",
      "ctr": "<número>", "ctr_base": "<número>",
      "cpm": "<número>", "cpm_base": "<número>",
      "frequencia": "<número>",
      "semana": { "gasto": "<número>", "resultados": "<número>", "receita": "<número>" }
    }
  ],
  "rastreio": {
    "lido_em": "<AAAA-MM-DD>",
    "evento_resultado": "<nome do evento que conta o resultado>",
    "eventos": { "<nome do evento>": { "<AAAA-MM-DD>": "<número>" } }
  }
}
```

O que está entre `<>` se troca pelo dado real, e o que está escrito `<número>` ou `<true ou false>` entra sem aspas. Número vai sem ponto de milhar: mil e quinhentos é `1500`, e `1.500` o script recusa. O que cada campo muda no julgamento:

- `receita` só pesa quando o objetivo é compra. Em lead e conversa o script multiplica os resultados pelo ticket sozinho.
- `campanha` e `orcamento_dia_campanha` são o que deixa o script apurar a fatia diária de cada anúncio. Sem eles, a regra de corte por retorno não roda. Quando a verba mora no conjunto de anúncios, entram `conjunto` e `orcamento_dia_conjunto`, com a verba daquele conjunto, no lugar do `orcamento_dia_campanha`: a soma dos conjuntos no campo da campanha faria o quadro mandar subir demais. O orçamento entra em reais, como o `gasto`. A Meta guarda verba em centavos, então `5000` na leitura costuma ser cinquenta reais por dia, e entra como `50`; na dúvida, perguntar à pessoa quanto essa campanha gasta por dia.
- `gasto` com 0 escrito quer dizer que a leitura disse zero. Quando o número não veio, o campo fica fora, e o quadro avisa "gasto não lido".
- `campanha_ativa` é `false` quando a campanha ou o conjunto por cima do anúncio está pausado ou já terminou. `no_ar_desde` é o dia em que o anúncio começou a rodar: o mais novo entre a criação, a última vez que foi ligado e o começo marcado do conjunto. Os dois pesam no anúncio ligado com gasto zero: separam o que não entrega do que acabou de entrar no ar ou foi desligado por cima. Falta de um deles vira pergunta no quadro.
- `gasto_ontem` é o gasto do dia anterior ao do extrato. Só faz falta no anúncio ligado com gasto zero que gastou na semana, então basta trazer o desses: com 0 escrito, ele parou de verdade; com gasto, o zero de hoje pode ser só a manhã. Sem ele, o quadro pergunta.
- `ctr_base` e `cpm_base` são a referência de quando o anúncio ainda estava saudável. São eles que separam criativo cansando de criativo queimando.
- `frequencia` só pesa no perfil local.
- `ativo` diz se o anúncio ainda está rodando. Marcar `true` num anúncio já pausado faz a skill propor pausar o que já está parado, e ainda encolhe a fatia diária dos vizinhos da mesma campanha, porque a fatia é o orçamento dividido pelos ativos. Fatia menor deixa a régua mais agressiva com quem está rodando de verdade.
- `semana` é o acumulado da janela de proteção. Sem ele, um dia magro derruba anúncio que já se pagou na semana.
- `resultado_ate` na prática é obrigatório: é ele que denuncia dado parado e segura o corte.
- `fonte` diz de onde veio o extrato. Com ela preenchida, anúncio ativo sem o campo `resultados` fica sem corte e o quadro avisa (resultado não lido). Quando a ferramenta não trouxe o número de um anúncio, o campo fica fora; zero só se escreve quando a leitura disse zero.
- `rastreio` é a leitura do pixel, e segura o corte quando o pixel para de contar. Entra sempre que o resultado passa pelo pixel: objetivo `compra`, e `lead` quando o lead vem de formulário no site (aí o `rastreio` entra sempre); `conversa`, nunca, porque a conversa no WhatsApp e no Messenger a própria Meta conta. Ler no mesmo dia do extrato, pela ferramenta de volume de eventos do pixel (`ads_get_dataset_stats`), os 9 dias antes de hoje, dia a dia, com todo evento que ela devolver; dia sem evento entra com 0 escrito, porque dia que falta no evento do resultado segura o corte. Se a ferramenta não separar por dia, um dia por chamada; se não trouxer o volume por evento, o `rastreio` vai só com `lido_em` e `evento_resultado`, sem `eventos`, e a régua segura o corte. `evento_resultado` é o nome do evento que conta o resultado, escrito como o servidor escreve (no pixel padrão, `Purchase` na compra e `Lead` no lead). Extrato do conector com `rastreio` incompleto ou lido em outro dia, e em compra sem `rastreio`, não recebe corte.

## O cálculo, sempre pelo script

Nunca calcular de cabeça e nunca falar número que não saiu daqui:

```bash
node .claude/skills/trafego/scripts/regua.mjs --dados dados/trafego/conta-AAAA-MM-DD.json --regua _contexto/trafego.md
```

Roda da raiz do projeto. Sem `--regua`, ele procura `_contexto/trafego.md` sozinho. Com `--json` no fim, devolve o quadro estruturado em vez do texto, pra outra ferramenta ler. A ata, `dados/trafego/decisoes.jsonl`, ele lê sozinho (outro caminho com `--ata`).

Se o script reclamar (bloco `regua` ausente, ticket faltando, linha da régua ou número do extrato que ele não entendeu, `--dados` sem caminho, conta do extrato fora da linha `contas` da régua), a própria mensagem de erro diz o que fazer. Corrigir e rodar de novo, nunca contornar o script.

## Como ler o quadro pro usuário

Decisão da ata que venceu abre o quadro, no bloco `REAVALIAR HOJE`, e vem primeiro de tudo. Ler em voz alta: "combinamos reavaliar hoje", o que foi decidido e quando, o antes (os 7 dias antes da decisão) e o agora (os últimos 7 dias), com os números que o script deu. Depois perguntar se mantém, desfaz ou combina outra data, e gravar a resposta como linha nova da ata (seção "O gate"): a mais recente de cada anúncio é a que vale. Linha antiga da ata, sem `reavaliar_em`, segue lida e não cobra nada.

Os alertas que o script devolver (margem mínima sem efeito, verba fora do tamanho, dado parado, resultado não lido, gasto não lido, pixel parado, evento do resultado sumido, rastreio não conferido, anúncio sem orçamento da campanha, ligado e sem entregar, teto de cortes batido) vêm logo depois, em voz alta. Margem mínima sem efeito quer dizer que a régua está com a margem escrita no lugar da conta: acertar a linha com a pessoa e rodar de novo antes de falar em subir verba. Verba fora do tamanho quer dizer que o orçamento do extrato quase sempre entrou em centavos: perguntar à pessoa quanto ela paga por dia, corrigir o extrato e rodar de novo. Alerta do pixel ou do rastreio quer dizer que a rodada segurou o corte: o que destrava é conferir o pixel no Gerenciador de Eventos da Meta ou trazer a leitura do pixel de hoje. Teto batido quer dizer que a rodada não entrega lista de corte nenhuma: o que se confere primeiro é o ticket. Anúncio sem orçamento da campanha quer dizer que a regra de corte por retorno ficou desligada nele, então a rodada não confirma que está tudo bem: o que destrava é trazer `orcamento_dia_campanha` e `campanha` de cada anúncio, ou `orcamento_dia_conjunto` e `conjunto` quando é ele que tem a verba. Ligado e sem entregar quer dizer anúncio que não gasta nada, ou seja, que ninguém está vendo: ler o que olhar na ordem que o alerta deu, e pelo conector chamar antes o `ads_get_errors`, que só lê e mostra o erro que trava a entrega. Quando ele vem com "a conferir", é pergunta: trazer o campo que ele cita, ou perguntar à pessoa ("esse anúncio é novo?"), e rodar de novo antes de dizer que tem problema.

Depois, nesta ordem:

1. **CRÍTICO**, um por linha, na ordem que o script deu (quem mais queima dinheiro primeiro), com o "R$ X sem retorno" e o motivo de cada um. É a proposta de pausa.
2. **PASSE**, a lista de quem merece mais verba, com o quanto subir e o quanto esperar que o script escreveu na linha. A verba é da campanha, ou do conjunto quando é ele que tem a verba: dois PASSE na mesma campanha são um aumento só. A que subiu há menos de 2 dias o script segura sozinho, pela linha da ata, e diz até quando esperar.
3. **AVISO**, quem pede ângulo novo sem mexer na verba.
4. **RONDA** só se o usuário perguntar. É a lista mais longa, e o que nela pede conferência já saiu nos alertas.

## Campanha nova

A estrutura do teste (quantas campanhas, quantos conjuntos de anúncio e quantos anúncios em cada um) e o orçamento diário inicial saem da tabela de perfis do `referencias/metodo.md`, junto com quantos dias esperar antes de julgar. Copy e criativo saem das skills `copy-venda`, `roteiro-post` e `roteiro-video`, se estiverem instaladas em `.claude/skills/`; senão, oferecer ativar a partir de `../_modelo/templates/skills/` (seção "Criação de skills" de `.claude/detalhe-regras.md`). A imagem do anúncio (feed, Stories e Reels) sai da `/criativo-anuncio`, quando instalada; sem ela, oferecer o pacote `gerar-imagens`, que o `/mapear` instala.

## O gate

Propor a lista numerada, um item por linha, e pedir um sim por item: a pessoa diz quais números aprova (por exemplo, "1 e 3"), e o item que ela não marcou não roda. Nenhuma pausa, nenhuma mudança de verba e nenhuma campanha nova acontece antes desse sim, e aprovação de ontem não vale pra rodada de hoje. Nenhum modo, nenhuma preferência de "só faz" e nenhuma permissão do `_contexto/autonomia.md` dispensa o sim de cada item.

Pelo conector, o que gasta ou muda a conta entra na lista como item próprio, com o nome da ferramenta, e só roda com o sim daquele item, hoje: criar campanha, conjunto e anúncio (`ads_create_campaign`, `ads_create_ad_set`, `ads_create_ad`, que nascem pausados), ativar (`ads_activate_entity`, que começa a gastar na hora), impulsionar post (`ads_boost_ig_post`, que gasta) e mudar verba, pausar ou trocar outro campo (`ads_update_entity`). Criar e ativar são dois itens, e o sim pra criar deixa o anúncio pausado. Toda outra ferramenta do conector que grava na conta (público, criativo, catálogo, regra do pixel) segue a mesma regra.

Apagar e arquivar ficam sempre com a pessoa, na tela da Meta: a IA nunca chama ferramenta que apaga ou arquiva, mesmo com o sim, e a regra vale também pra ferramenta que a Meta criar depois. Entram aqui campanha, conjunto, anúncio, criativo, público, produto, conjunto de produtos, feed, regra do feed, modelo de vídeo e regra ou parâmetro do pixel. As de hoje, conferidas em 2026-12-30: `ads_creative_delete`, `ads_delete_custom_audience`, `ads_catalog_delete_product`, `ads_catalog_product_set_delete`, `ads_catalog_product_feed_delete`, `ads_catalog_product_feed_delete_rule`, `ads_catalog_delete_video_template`, `ads_pixel_event_delete` e `ads_pixel_parameter_delete`. O `ads_update_entity` também pode apagar e arquivar, pelo status: por ele a IA só grava o status `PAUSED`, e `DELETED` e `ARCHIVED` ficam proibidos. Campanha, conjunto ou anúncio arquivado nunca mais roda, e pausado volta quando a pessoa quiser, então a IA oferece a pausa primeiro. Quem quer apagar mesmo assim vai no Gerenciador de Anúncios, no Gerenciador de Comércio (o que é do catálogo) ou no Gerenciador de Eventos (o pixel).

Cofrinho da verba: se o `_contexto/autonomia.md` tem a área `verba-meta` (Facebook e Instagram) ou `verba-google`, o valor dela, em reais, é o teto do que a lista pode propor de verba nova naquela plataforma. Proposta que passa do cofrinho sai da lista, com o motivo. O cofrinho nunca solta nada sozinho: cada item da lista segue pedindo o sim da pessoa. Freio a mais, na própria plataforma (conferido em 2026-11-10): no Meta, o limite de gastos da conta, que soma o gasto e pausa os anúncios quando bate, e não existe na conta de pagamento manual; no Google, o orçamento diário de cada campanha, que num dia pode chegar ao dobro.

Item que muda verba ou lance tem passo próprio, porque a Meta guarda os dois em centavos e um engano de unidade multiplica o gasto por cem. Os dois primeiros vêm antes do sim:

1. Ler na ferramenta a verba de hoje da campanha, ou do conjunto quando é ele que tem a verba, e guardar o número do jeito que veio. Sem essa leitura a IA não grava verba: a pessoa muda no Gerenciador de Anúncios, com a IA dizendo onde clicar.
2. Pôr no item da lista o antes e o depois, em reais, e perguntar se o antes é o que a pessoa paga hoje. A resposta prova a unidade: se a leitura trouxe `5000` e ela paga cinquenta reais por dia, a ferramenta fala em centavos. Se não bate com o que ela paga, parar aqui, sem gravar.
3. Se o valor novo passa de 3 vezes o de hoje, pedir que a pessoa escreva o número de novo, e só gravar quando ele vier igual.
4. Gravar uma vez só, na unidade que a leitura mostrou: 20% a mais em `5000` é `6000`.
5. Ler de novo na hora, e só dizer "pronto" quando o número lido for o combinado, com o valor em reais.

Se a releitura não bater, parar e contar na hora, em reais, o que ficou gravado e o que era pra ficar. Nenhuma outra gravação sai sozinha, nem a que volta pro valor de antes: ela é item novo, com o sim da pessoa, roda uma vez e também é relida. Quando o que ficou é mais alto que o combinado, a primeira oferta é pausar a campanha, que segura o gasto enquanto se acerta. Se a volta também não bater, a IA para de gravar e a pessoa acerta no Gerenciador de Anúncios.

Verba que nasce com campanha, conjunto ou post impulsionado não tem o antes pra provar a unidade. Ler de volta logo depois de criar, dizer o valor em reais e pedir que a pessoa confira esse valor no Gerenciador de Anúncios: o item de ativar só entra na lista depois que ela disser que bate.

Com os itens marcados, aplicar pelo MCP um por um, dizendo o que fez a cada passo, e registrar cada ação em `dados/trafego/decisoes.jsonl`, uma linha por ação, com `"via":"conector"`. Sem MCP: passar uma ação por vez o que clicar no Gerenciador de Anúncios (anúncio, campo, valor antigo, valor novo), esperar a pessoa dizer "feito" e só então gravar a linha da ata, com `"via":"manual"`:

```json
{"data":"<AAAA-MM-DD>","anuncio":"<id>","faixa":"<CRITICO, PASSE ou AVISO>","motivo":"<o motivo que o script deu>","baseline":{"gasto":<número>,"resultados":<número>,"custo_por_resultado":<número>},"reavaliar_em":"<AAAA-MM-DD>","resposta":"<o que o usuário respondeu>","via":"<conector ou manual>"}
```

A linha se grava pelo script, nunca à mão: escrever o JSON acima sem `baseline` e sem `reavaliar_em` em `dados/trafego/linha.json` e rodar, da raiz do projeto:

```bash
node .claude/skills/trafego/scripts/ata.mjs --gravar dados/trafego/linha.json --dados dados/trafego/conta-AAAA-MM-DD.json
```

O script põe o `baseline`, o ponto de partida: gasto, resultados e custo por resultado dos 7 dias antes da ação, tirados da `semana` do anúncio no extrato do dia. E põe o `reavaliar_em` 7 dias depois. Se a pessoa combinar outra data, ela vai no `reavaliar_em` da linha e fica como veio. Linha que muda verba leva também `"campanha":"<id>"` (ou `"conjunto":"<id>"`, quando é ele que tem a verba), `"verba_de"` e `"verba_pra"`, os dois em reais por dia: é por eles que o quadro segura o aumento seguinte e que o "desfaz" sabe pra onde voltar. Extrato sem a `semana` do anúncio faz o script recusar: ler os 7 dias do anúncio, pôr no extrato e rodar de novo.

## Quando o usuário discordar

Discordância entra no mesmo `dados/trafego/decisoes.jsonl` (a ata do Mercado Livre, `dados/decisoes.jsonl`, é outra e não se mistura), com a resposta dele em `resposta` e o motivo que ele deu, gravada pelo mesmo `--gravar`, com ponto de partida e data de reavaliar como as outras. Na terceira discordância do mesmo tipo de corte, parar e dizer em voz alta que o ticket provavelmente está errado, e oferecer refazer a entrevista pra recalcular a régua. É o ajuste que o método manda fazer, e ele só se percebe pelo histórico do arquivo.

## O que esta skill nunca faz

- Aplicar qualquer coisa na conta sem o sim daquele momento, item por item
- Apagar ou arquivar, mesmo com o sim, campanha, conjunto, anúncio, criativo, público, produto, conjunto de produtos, feed, regra do feed, modelo de vídeo e regra ou parâmetro do pixel: isso a pessoa faz na tela da Meta. Ficam fora da mão da IA `ads_creative_delete`, `ads_delete_custom_audience`, `ads_catalog_delete_product`, `ads_catalog_product_set_delete`, `ads_catalog_product_feed_delete`, `ads_catalog_product_feed_delete_rule`, `ads_catalog_delete_video_template`, `ads_pixel_event_delete`, `ads_pixel_parameter_delete` e o `ads_update_entity` com status `DELETED` ou `ARCHIVED`
- Dizer que a verba mudou sem ter lido de novo o que ficou gravado
- Mexer nos limiares do método. Quem muda a agressividade da régua é o ticket em `_contexto/trafego.md`
- Julgar anúncio com dado parado. O script avisa, e a proposta de corte espera dado fresco
- Escrever copy ou criativo, que é trabalho de outra skill

## O método por extenso

[referencias/metodo.md](referencias/metodo.md) traz o método completo: as quatro faixas com as condições exatas, a conta do ticket, o ponto de empate, as três proteções contra corte errado, a tabela de perfis de nicho e de onde vieram os números. Carregar quando a conversa precisar do detalhe do método ou do perfil de nicho.

[referencias/fatos.md](referencias/fatos.md) traz qual ferramenta do conector oficial da Meta preenche cada campo do extrato, quais gastam e quais apagam, com a fonte e a data. Carregar na primeira leitura pelo conector.
