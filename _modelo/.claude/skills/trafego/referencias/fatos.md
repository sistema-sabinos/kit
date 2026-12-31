# Fatos do conector oficial de anúncios da Meta

> O que envelhece do conector mora aqui, com a fonte oficial e o dia em que foi conferido. Fato com mais de 60 dias se
> confere na web (fonte oficial primeiro) antes de ser repassado, e a linha se atualiza aqui com a data nova. Mantenha as
> quatro colunas. Linha com o mesmo id em outro fatos.md do kit tem que ficar igual nos dois.
>
> A lista de ferramentas do servidor muda sem aviso: vale o nome que o servidor devolver na hora. Ferramenta daqui que
> não aparece na lista não se chama, e campo que nenhuma ferramenta da lista preencheu fica fora do extrato.

| id | fato | fonte | conferido_em |
|---|---|---|---|
| meta-mcp-endereco | O conector oficial de anúncios da Meta mora em `https://mcp.facebook.com/ads`, e quem liga não precisa ter app próprio na Meta | https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-overview | 2026-12-15 |
| meta-mcp-relatorio | `ads_get_ad_entities` busca campanhas, conjuntos e anúncios com gasto, impressões, CTR, CPC, CPM e conversões, com filtro, quebra e período, e é a ferramenta principal de relatório; a página não cita valor da conversão, frequência, status nem orçamento | https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-tools-comprehensive-reporting | 2026-12-16 |
| meta-mcp-tendencia | `ads_insights_performance_trend` mostra como CPC, CPM, custo por resultado, ROAS, CTR e taxa de conversão mudam no tempo | https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-tools-comprehensive-reporting | 2026-12-16 |
| meta-mcp-campos | `ads_get_field_context` mostra os campos que dá pra pedir antes de consultar campanhas, conjuntos e anúncios | https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-tools-ad-creation-and-management | 2026-12-16 |
| meta-mcp-volume | `ads_get_dataset_stats` dá o volume de evento que o pixel recebeu numa janela de até 28 dias, com quebra opcional por aparelho ou origem do evento; a página não diz se separa por dia nem por nome de evento | https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-tools-signals-and-datasets | 2026-12-16 |
| meta-mcp-qualidade | `ads_get_dataset_quality` dá a nota de casamento (EMQ), a cobertura de cada dado de casamento e o frescor dos dados por canal | https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-tools-signals-and-datasets | 2026-12-16 |
| meta-mcp-pausado | As ferramentas que gravam criam tudo pausado: `ads_create_campaign`, `ads_create_ad_set` e `ads_create_ad` criam campanha, conjunto e anúncio, e `ads_activate_entity` passa de pausado pra ativo e começa a gastar | https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-tools-ad-creation-and-management | 2026-12-16 |
| meta-mcp-muda | `ads_update_entity` muda campos de campanha, conjunto ou anúncio que já existe, e `ads_boost_ig_post` transforma um post do Instagram em anúncio impulsionado | https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-tools-ad-creation-and-management | 2026-12-16 |
| meta-mcp-apaga-publico | `ads_delete_custom_audience` apaga um público personalizado | https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-tools-ad-creation-and-management | 2026-12-16 |
| meta-mcp-apaga-pixel | `ads_pixel_event_delete` apaga uma regra de evento do pixel, e `ads_pixel_parameter_delete` apaga um parâmetro do pixel | https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-tools-signals-and-datasets | 2026-12-16 |
| meta-mcp-apaga-criativo | `ads_creative_delete` apaga um criativo, que deixa de servir pra anúncio novo | https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-tools-ad-creation-and-management | 2026-12-30 |
| meta-mcp-apaga-catalogo | No catálogo, `ads_catalog_delete_product` apaga um produto, `ads_catalog_product_set_delete` apaga um conjunto de produtos, `ads_catalog_product_feed_delete` apaga um feed e os produtos que só vinham dele, `ads_catalog_product_feed_delete_rule` apaga uma regra do feed, e `ads_catalog_delete_video_template` apaga um modelo de vídeo com todos os vídeos que ele gerou, sem volta | https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-tools-catalog-creation-and-management | 2026-12-30 |
| meta-mcp-status | Campanha, conjunto e anúncio aceitam o status `ACTIVE`, `PAUSED`, `ARCHIVED` ou `DELETED`. Arquivado só pode mudar pra apagado, e apagado não muda mais | https://developers.facebook.com/documentation/ads-commerce/marketing-api/best-practices/manage-your-ad-object-status | 2026-12-30 |
| meta-mcp-verba-unidade | Na API de anúncios da Meta a verba (`daily_budget`) e o lance vão na menor unidade da moeda da conta. Em real é o centavo: `5000` são cinquenta reais. A página do conector não diz a unidade em que o `ads_update_entity` grava, então vale a que a leitura do dia mostrar | https://developers.facebook.com/documentation/ads-commerce/marketing-api/bidding/overview/budgets | 2026-12-30 |
| meta-mcp-gasto-unidade | O gasto (`spend`) vem na unidade cheia da moeda, em texto e com ponto no decimal, como `5339.5` | https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights | 2026-12-30 |
| meta-mcp-entrega | Na API de anúncios da Meta cada anúncio tem a data de criação (`created_time`) e o status que vale de verdade (`effective_status`): `CAMPAIGN_PAUSED` e `ADSET_PAUSED` são pausado por cima, `DISAPPROVED` é reprovado, `PENDING_REVIEW` é em análise e `PENDING_BILLING_INFO` é dado de pagamento faltando. A página do conector não diz se ele devolve os dois campos | https://developers.facebook.com/documentation/ads-commerce/marketing-api/reference/adgroup | 2026-12-30 |
| meta-mcp-erros | `ads_get_errors` mostra os erros que travam a entrega de campanha, conjunto, anúncio ou da conta inteira, e só lê | https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-tools-help-and-troubleshooting | 2026-12-30 |
| meta-mcp-atividade | `ads_account_get_activity_logs` mostra o que mudou na conta, com filtro por objeto, período, tipo de mudança ou pessoa, e só lê | https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-tools-activity-logs | 2026-12-30 |

## De onde vem cada campo do extrato

Pelo nome que o servidor devolver hoje. Campo que nenhuma ferramenta trouxe fica fora do JSON, e o `/trafego` já sabe o
que fazer com a falta (o que vem depois de "sem ele").

- `gasto`, `ctr` e `cpm`: `ads_get_ad_entities`, por anúncio, no período de `de` a `ate`. Sem `gasto`, o anúncio fica sem
  julgamento e o quadro avisa "gasto não lido"; 0 só se escreve quando a ferramenta disse 0.
- `gasto_ontem`: `ads_get_ad_entities`, o gasto do dia antes de `de`, só dos anúncios ligados com gasto zero que gastaram na
  semana. Sem ele, o quadro pergunta em vez de avisar.
- `resultados`: `ads_get_ad_entities`, a conversão do objetivo da régua (compra, lead ou conversa). Sem ele, o anúncio
  fica sem corte e o quadro avisa "resultado não lido".
- `receita`: a ferramenta que trouxer o valor da conversão; a página de relatório não cita esse valor. Sem ela, em
  compra, o script usa resultados vezes o ticket.
- `semana`: `ads_get_ad_entities` com o período dos 7 dias até hoje. Sem ela, a janela de proteção da semana deixa de
  segurar o corte.
- `ativo`, `campanha` e `orcamento_dia_campanha`: `ads_get_ad_entities`, quando trouxer status, campanha e orçamento (o
  `ads_get_field_context` mostra se dá pra pedir). Sem `ativo`, o anúncio conta como rodando; sem orçamento, o quadro
  avisa que o corte por retorno ficou desligado. O orçamento entra em reais, e a verba costuma vir em centavos (linha
  `meta-mcp-verba-unidade`). Campanha sem orçamento próprio tem a verba em cada conjunto: aí entram `conjunto` e
  `orcamento_dia_conjunto`.
- `campanha_ativa`: `ads_get_ad_entities`, quando trouxer o status que vale (linha `meta-mcp-entrega`; o
  `ads_get_field_context` mostra se dá pra pedir). Entra `false` com a campanha ou o conjunto pausado, e também com o
  conjunto já passado da data de fim (`end_time`), que nenhum status conta. Sem ela, anúncio com gasto zero vira pergunta
  no quadro, nunca alarme.
- `no_ar_desde`: a data de criação do anúncio, da mesma ferramenta. Anúncio criado pelo conector nasce pausado: quando ele
  foi ligado ou religado depois, vale esse dia, que o `ads_account_get_activity_logs` mostra. Conjunto com começo marcado pra
  depois (`start_time`) vale o dia do começo. Sem ela, o quadro pergunta do mesmo jeito.
- `frequencia`: nenhuma ferramenta conferida. Só pesa no perfil local, e sem ela o aviso de público cansado não sai.
- `ctr_base` e `cpm_base`: nenhuma ferramenta, porque são a referência de quando o anúncio estava saudável. Ficam fora,
  sempre, e o AVISO de criativo cansando não sai.
- `rastreio`: `ads_get_dataset_stats`, os 9 dias antes de hoje, dia a dia e evento a evento, com 0 escrito no dia sem
  evento. Entra sempre em compra e em lead de formulário no site. Sem ele, em compra, a rodada segura o corte e o
  quadro avisa "rastreio não conferido"; dia que falta no evento do resultado segura o corte do mesmo jeito.

A página oficial não diz se o `ads_get_dataset_stats` separa por dia e por nome de evento. Se não separar por dia, pedir
um dia por chamada, com a janela de um dia; se o volume por evento não vier, o `rastreio` vai só com `lido_em` e
`evento_resultado`, sem `eventos`, e a régua segura o corte.

Quando o quadro avisar que o pixel parou ou que o evento do resultado sumiu, o `ads_get_dataset_quality` mostra o frescor
por canal e ajuda a achar onde parou, antes de a pessoa abrir o Gerenciador de Eventos.

Quando o quadro avisar que um anúncio está ligado e sem entregar, o `ads_get_errors` mostra o que travou, antes de a pessoa
abrir o Gerenciador de Anúncios.
