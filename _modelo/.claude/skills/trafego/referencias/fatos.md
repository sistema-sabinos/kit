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

## De onde vem cada campo do extrato

Pelo nome que o servidor devolver hoje. Campo que nenhuma ferramenta trouxe fica fora do JSON, e o `/trafego` já sabe o
que fazer com a falta (o que vem depois de "sem ele").

- `gasto`, `ctr` e `cpm`: `ads_get_ad_entities`, por anúncio, no período de `de` a `ate`. Sem `gasto`, o anúncio conta
  como sem gasto no período.
- `resultados`: `ads_get_ad_entities`, a conversão do objetivo da régua (compra, lead ou conversa). Sem ele, o anúncio
  fica sem corte e o quadro avisa "resultado não lido".
- `receita`: a ferramenta que trouxer o valor da conversão; a página de relatório não cita esse valor. Sem ela, em
  compra, o script usa resultados vezes o ticket.
- `semana`: `ads_get_ad_entities` com o período dos 7 dias até hoje. Sem ela, a janela de proteção da semana deixa de
  segurar o corte.
- `ativo`, `campanha` e `orcamento_dia_campanha`: `ads_get_ad_entities`, quando trouxer status, campanha e orçamento (o
  `ads_get_field_context` mostra se dá pra pedir). Sem `ativo`, o anúncio conta como rodando; sem orçamento, o quadro
  avisa que o corte por retorno ficou desligado.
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
