---
name: mercado-livre
description: >
  Chefe do pacote de venda no Mercado Livre: leva um produto do "pode vender isso?" até o
  anúncio publicado, parando onde a decisão é sua. Use quando o usuário disser
  "quero vender no Mercado Livre", "leva o produto Y até publicar",
  "continua o produto de onde parou", "status da esteira", ou pedir algo de marketplace
  sem saber por onde começar.
---

# /mercado-livre, a esteira de anúncios

Esta skill decide a ordem, guarda o estado e para nos gates. Quem faz cada
trabalho são as especialistas do pacote. Nada gasta dinheiro, publica ou altera
a conta sem o "pode ir" da pessoa naquele momento, fora criar o anúncio
pausado na hora, que não pede: a esteira mostra o resumo e cria logo em
seguida. A exceção é a área
`anuncio-ml` liberada no `_contexto/autonomia.md` (seção "Anúncio sem
parar"): ela tira só as paradas que a pessoa escolheu, e pôr o anúncio no ar
segue sempre com ela.

## Dependências

- `_contexto/mercado-livre.md`, a configuração do negócio (ERP, imposto,
  margem mínima, SKU, fornecedores), criada pela entrevista abaixo
- `_contexto/empresa.md` e `_contexto/preferencias.md`
- `_contexto/vereditos-legais.md`, escrito pela `/pode-vender`
- `referencias/contratos.md`, os arquivos que passam de uma etapa pra outra
- `.claude/skills/conectar/referencias/navegador.md`, os cuidados com o Chrome: ler antes de
  clicar ou navegar
- `referencias/regras-ml.md`, seção "O que o kit faz no Mercado Livre, e o que nunca faz"
- A conta do Mercado Livre autorizada e o Chrome dedicado logado, só pro simulador
  de custos (seção "Primeira vez"); a leitura de concorrente roda no Chrome de
  leitura, sem login, que abre sozinho

Caminhos que começam em `referencias/` e `scripts/` são relativos à pasta desta
skill; `_contexto/`, `dados/`, `fornecedores/` e `anuncios/` são da raiz do projeto.

## Antes de tudo: você já vende?

Primeiro, `_contexto/trilha.md`: se existe e o `etapa_atual` dele é menor que
8, dizer em que etapa a pessoa está e oferecer continuar a trilha, exista ou
não o `mercado-livre.md` (a `/comecar-a-vender` grava um mínimo dele na etapa
6). Aqui não se pergunta se ela já vende.

Sem trilha e sem `_contexto/mercado-livre.md`:

- A primeira pergunta é: "Você já vende no Mercado Livre?" (por
  que pergunto: quem ainda não vende precisa de outras coisas antes, como MEI
  e fornecedor; exemplos: "já vendo há um ano" / "ainda não, estou começando
  do zero"). Já vende: segue daqui, pela configuração abaixo.
- Não vende: chamar a `/comecar-a-vender`, que leva do zero ao primeiro
  anúncio e volta pra cá na etapa 8.

## Primeiro de tudo: existe configuração?

Se `_contexto/mercado-livre.md` não existir, ou existir sem
`margem_minima_rs`, sem `margem_minima_pct` ou (com dropshipping) sem
`fornecedores/<f>/fornecedor.md`, rodar a entrevista antes de qualquer outra
coisa, só nos campos vazios. Uma pergunta por mensagem, no formato de 4 partes
(pergunta simples, por que pergunto, dois exemplos, repergunta se vier vago).
Pular o que `empresa.md` já responde.

Se já existir, conferir o imposto antes de qualquer conta de preço: quando o
`imposto_fonte` gravado começa por `MEI` e a linha `**Registro:**` do
`empresa.md` não diz MEI (ou não existe), fazer uma vez a pergunta 3 abaixo,
gravar a linha `**Registro:**` e refazer `imposto_pct` e `imposto_fonte` pela
regra dela, mostrando à pessoa o antes e o depois; versões antigas do kit
gravavam esse 0 pra todo mundo, e sem isso ele seguiria nas contas de margem.

1. **Quem te fornece, e como chega o catálogo?** Por que pergunto: cada
   fornecedor vira uma pasta em `fornecedores/`, e o jeito que o catálogo chega
   (PDF, planilha, site) muda a primeira skill que roda. Exemplos: "um
   distribuidor de doces que manda PDF todo mês" / "compro de dois atacados e
   anoto na planilha".
2. **Você usa algum sistema de gestão, tipo Bling?** Por que pergunto: com ERP
   o cadastro sai por API e o anúncio nasce de lá; sem ERP você publica direto
   no painel pelo checklist. Exemplos: "uso o Bling" / "nada, faço na mão".
3. **Seu CNPJ é MEI, Simples Nacional ou outro regime? E quanto de imposto sai
   de cada venda neste mês?** Antes, ler a linha `**Registro:**` do
   `empresa.md` e o `regime` do `_contexto/trilha.md`; o que já estiver lá não
   se pergunta. Por que pergunto: o imposto entra em toda conta de margem. MEI
   paga um valor fixo por mês (o DAS), então a alíquota sobre a venda fica 0;
   no Simples e nos outros regimes vale a alíquota do mês que o contador passa
   ou que está no extrato do PGDAS-D. Simples sem esse número: perguntar se o
   CNPJ tem 12 meses ou mais e se vendeu mais de R$ 180 mil nos últimos 12
   meses; com 12 meses ou mais e até R$ 180 mil, gravar a alíquota do fato
   `simples-anexo1` de `.claude/skills/comecar-a-vender/referencias/fatos.md`
   com `imposto_fonte: estimativa, conferir com o contador`; nos outros casos,
   o campo fica vazio e vira pendência pro contador. Essa estimativa só vale
   pra quem revende produto comprado pronto (dropshipping e revenda): quem
   fabrica ou monta o que vende cai noutro anexo do Simples, e o campo fica
   vazio com pendência pro contador. Exemplos: "sou MEI" /
   "Simples, 6%, minha contadora". Sem resposta, o campo fica vazio e toda
   skill de preço para até ele existir. Sem linha `**Registro:**` no
   `empresa.md`, gravá-la com os valores do bloco "Loja" de
   `../.claude/skills/setup/referencias/pacote-loja.md` (`MEI`;
   `sem CNPJ, vende como pessoa física`; `Simples Nacional, com contador` ou
   `procurando contador`; `<regime>, com contador` ou `procurando contador`;
   `regime a conferir`).
4. **Quanto você precisa lucrar por venda, no mínimo, em reais e em
   porcentagem?** Por que pergunto: é o piso que reprova anúncio novo antes de
   gastar tempo nele. Exemplos: "R$ 8 e 15%" / "R$ 12 num kit".
5. **Se usa ERP: qual o prefixo do seu SKU (o código que você dá a cada produto no sistema), o id do depósito e o id do canal do
   Mercado Livre lá dentro?** Por que pergunto: o cadastro escreve nesses três
   lugares e errar id grava estoque no depósito errado sem avisar. Exemplos:
   "LOJA, depósito 123, canal 456" / "não sei os ids" (então eu mostro onde
   achar no painel do ERP, e o campo espera).
6. **Como está a sua conta: reputação, loja oficial, Full?** Por que pergunto:
   reputação muda o desconto de frete, e loja oficial muda como você briga em
   catálogo. Exemplos: "verde, sem loja oficial, sem Full" / "conta nova".
7. **Você vende pelo dropshipping (o fornecedor despacha em seu nome) ou com
   estoque seu? E em que estado é o seu CNPJ?** Por que pergunto: no drop a
   auditoria confere o fornecedor (mesmo estado, prazo de despacho), e a foto e
   o estoque vêm dele. Exemplos: "drop, SP" / "estoque próprio, MG".
   Quando for dropshipping, pra cada fornecedor criar
   `fornecedores/<nome>/fornecedor.md` copiando
   `.claude/skills/comecar-a-vender/referencias/fornecedor-modelo.md` e
   preenchendo com a pessoa, porque é esse arquivo que a auditoria confere.

Ao fim, gravar `_contexto/mercado-livre.md` copiando
`referencias/configuracao-exemplo.md` e trocando os valores do bloco marcado
como `mercado-livre`; pergunta sem resposta deixa o campo vazio, nunca inventa
número. Manter os nomes das linhas, que são o que os scripts leem.
Mostrar o bloco gravado e perguntar se ficou certo.

## Primeira vez: o que precisa estar ligado

Conferir nesta ordem, e resolver na hora o que faltar, explicando em uma frase
cada passo:

1. **Node instalado** (`node --version`). Sem ele, os scripts não rodam;
   instalar como no `/setup` da pasta-mãe, com o sim da pessoa (ela só clica
   no instalador).
2. **Dependências da skill:** rodar da raiz do projeto
   `npm install --prefix .claude/skills/mercado-livre` (uma vez; baixa o
   Playwright, uns minutos).
3. **Chrome dedicado:** `node .claude/skills/mercado-livre/scripts/abrir-chrome.mjs`.
   Abre um Chrome separado, com perfil só dele em `dados/chrome-perfil/`. Na
   primeira vez a pessoa faz login no Mercado Livre nessa janela, com a conta
   da empresa, e pronto: o login fica salvo lá. Ele serve ao simulador de
   custos. Pesquisa, espionagem e gate de marca rodam em outro Chrome, o de
   leitura (`dados/chrome-leitura/`), sem login em conta nenhuma, que abre
   sozinho. Numa sonda de 2026-12-08 esse Chrome sem login abriu 5 buscas e 2
   anúncios sem muro nem captcha (volume pequeno). Se o Mercado Livre barrar,
   o script avisa e a saída é o modo assistido: a pessoa salva as páginas com
   Ctrl+S em `dados/ml-salvo/` e o script lê de lá (`--de-salvos`).
4. **Conta do Mercado Livre autorizada.** Quem veio da `/comecar-a-vender`
   faz este item na etapa 8 da trilha, depois da conta criada na etapa 6 e
   antes da esteira; quem já vende segue como sempre. A pessoa cria um aplicativo no portal
   de desenvolvedor do Mercado Livre (o `/conectar` guia clique a clique, e o
   que o portal pede se confere na tela, nunca de memória), cola
   `ML_CLIENT_ID`, `ML_CLIENT_SECRET` e `ML_REDIRECT_URI` (com `https`: o
   portal recusa `http`, conferido por busca em 2026-09-24, não com o portal
   aberto) no `.env`. A IA roda
   `node .claude/skills/mercado-livre/scripts/autorizar.mjs --ml --url` e manda o
   link no chat. A pessoa abre, clica em Autorizar, a página de retorno dá erro
   (esperado), e ela copia o endereço inteiro da barra do navegador e cola no
   chat. A IA roda com ele:
   `node .claude/skills/mercado-livre/scripts/autorizar.mjs --ml "<url colada>"`.
   Os tokens vão pro `.env` e se renovam sozinhos dali em diante.
5. **Bling, só se `erp: bling`:** o `/conectar`, seção "Mercado Livre e Bling",
   guia. Diferença pro Mercado Livre: o código do Bling vale 1 minuto, então
   o receptor (`autorizar.mjs --bling --ouvir`) liga antes de autorizar.

Nada disso custa dinheiro. As únicas coisas pagas no pacote são gerar imagem
por IA e a leitura das fotos na `/engenharia-reversa`, e as duas avisam o
custo antes. Sem IA paga, as imagens saem do mesmo jeito, com a foto
real e fundo liso.

## A equipe

| Etapa | Quem faz | Como |
|---|---|---|
| 0 | `/pode-vender` | no chat, começando pelo gate de marca (Chrome de leitura) |
| 1 | `/analisar-catalogo` | no chat |
| 2 | agente `ml-minerador` | roda a `/pesquisar-tendencia` |
| 3 | agente `ml-espiao` | roda a `/espionar-concorrente` |
| 3.5 | `/engenharia-reversa` | opcional, a pedido: campeão contra fraco do mesmo produto, escada do catálogo e dúvidas sem resposta; a `/decidir-anuncio` lê o relatório quando existe |
| 4 | `/decidir-anuncio` | no chat, com a pessoa: é o gate principal |
| 5 | agente `ml-copywriter` | roda a `/montar-anuncio` |
| 5.5 | agente `ml-designer` | roda a `/gerar-imagens`: foto real, cenário pelo melhor motor que houver, prancha pra aprovar |
| gate | agente `ml-auditor` | sempre antes do cadastro |
| 6 e 7 | agente `ml-publicador` | roda a `/cadastrar-bling` (se tem ERP) e a `/publicar-marketplace` |
| depois | `/auditar-conta` e `/mercado-ads` | fora da esteira, a pedido |

Agente roda em conversa separada e devolve só um recibo; o dado inteiro fica
nos arquivos de `referencias/contratos.md`. No Codex não existe agente: a
própria conversa roda a skill especialista, na mesma ordem.

## Gate 0, antes de gastar qualquer pesquisa

Esta é a regra única do Gate 0; as outras skills só apontam pra cá. Roda no
passo 0 de `/mercado-livre <categoria>`, antes de despachar o `ml-minerador`,
sobre os produtos OK e CUIDADO do `catalogo-analisado.csv`. Agrupar por tipo
(ex.: "luminária de mesa"). Tipo não regulado: um veredito PODE válido do tipo
em `_contexto/vereditos-legais.md` (com menos de 6 meses) cobre todos os
produtos dele. Categoria regulada (suplemento, alimento, cosmético, saneante,
eletrônico com homologação): veredito do produto ou do ingrediente. Tipo ou
produto sem veredito válido (ausente, vencido, NÃO PODE ou INCONCLUSIVO) roda
`/pode-vender` antes da pesquisa. Reprovado não avança e
não consome pesquisa. PODE COM RESSALVA segue, e a ressalva entra em
`status.json` como pendência que o `ml-auditor` cobra. Pesquisa de mercado mede
demanda, e demanda não diz se é legal vender.

## Modos

**`/mercado-livre status`** (ou "como está a esteira"): ler
`dados/pipeline/*/status.json` e `dados/pipeline/_categorias/*.json`, mostrar
tabela curta (slug, etapa, bloqueios), destacar o que espera a pessoa e o que dá
pra tocar agora, oferecer continuar o mais avançado.

**`/mercado-livre <categoria>`** (ex.: "roda a esteira em luminárias"):

0. Gate 0.
1. Ler ou criar `dados/pipeline/_categorias/<fornecedor>-<categoria>.json` e
   achar a próxima etapa pendente.
2. Pesquisa pendente: despachar `ml-minerador`. Ao voltar, mostrar o recibo.
3. Espionagem pendente: propor os finalistas (nota 50 ou mais, maior margem
   primeiro), confirmar, despachar `ml-espiao` em lotes de 2 a 3 produtos.
4. Decisão: rodar `/decidir-anuncio` no chat. Com a ação `decidir` da área
   `anuncio-ml` liberada no `_contexto/autonomia.md`, ela aprova o plano pela
   permissão, mostra o resumo e segue. Ao aprovar, criar
   `dados/pipeline/<slug>/` com `status.json` e `decisao.json` pra cada
   anúncio aprovado, e atualizar o arquivo da categoria.
5. Seguir o fluxo por produto pra cada slug, na ordem do plano.

**`/mercado-livre <produto>`** (ex.: "leva o kit de suspiros até publicar"):
ler `dados/pipeline/<slug>/status.json` e continuar da etapa atual:

1. Copy pendente: o `ml-copywriter` não roda comando (lê texto de concorrente),
   então a conversa principal roda por ele. Antes do despacho, rodar o
   `margem.mjs` nas duas modalidades como manda a seção 5 da `/montar-anuncio`
   (Clássico no `alvo_pos_desconto` da decisão, Premium no ,90 que segura a
   mesma margem, com a logística da pessoa) e mandar no despacho o preço, a
   logística, o `comissao_pct`, o `margem_rs` e a `data` de cada uma. O título
   ainda não existe: a busca da categoria vai com as `titulo_keywords` da
   decisão, e o auditor refaz com o título final. A logística vai sempre no
   despacho (sem ela, perguntar à pessoa antes); sem autorização do ML (o
   `consultar-ml.mjs` ou o script sai 1), despachar sem o resto, e o copy leva
   a comissão como pendência. O número oficial segue no simulador, no gate do
   auditor.
   Depois do recibo, com a /humanizar no
   projeto, rodar `node .claude/skills/humanizar/scripts/varrer.mjs
   dados/humanizar/copy-<slug>.txt` e juntar o achado ao recibo como aviso.
   Mostrar o recibo em 5 linhas e seguir (se a pessoa quiser revisar, pausar).
2. Imagens pendentes: conferir `anuncios/<slug>/fotos-cruas/`. Vazia é
   bloqueio: pedir as fotos e parar. Senão, antes de despachar, rodar
   `node .claude/skills/gerar-imagens/scripts/estilo.mjs --slug <slug>`. Saída 2
   (a categoria do produto ainda sem estilo): sugerir o estilo pelo tipo de
   produto (a lista no topo de cada estilo em
   `.claude/skills/gerar-imagens/referencias/estilos.md`), mostrar as cores e as
   letras dele, e com o sim da pessoa gravar a linha `<categoria>: <estilo>` no
   bloco `estilo-anuncio` do `_contexto/mercado-livre.md` (sem o bloco, copiar o
   do `referencias/configuracao-exemplo.md`). Rodar de novo até sair 0 e só então
   seguir. Depois rodar
   `node .claude/skills/gerar-imagens/scripts/motor.mjs` e ver o degrau:
   - `gemini`: conferir na web, hoje, o preço por imagem na página oficial de
     preços do Google AI, contar as fotos de clima do `mapa_fotos`, mostrar a
     estimativa (preço vezes número de fotos de clima) e esperar o "pode ir".
     Com ele, despachar `ml-designer` no modo GERAR dizendo "gasto autorizado:
     US$ X, preço por imagem Y". Sem ele, despachar dizendo "sem gasto:
     zero-ia".
   - `codex`: contar as fotos de clima do `mapa_fotos` e dizer à pessoa "vão N
     imagens pelo Codex, dentro da cota do seu plano". Uso dentro da cota do
     plano roda sem pedir (regra 4). Se o `_contexto/ferramentas.md` diz
     `codex_credito_avulso: sim`, passar do limite do plano gasta os créditos
     avulsos que ela comprou: diga isso e espere o "pode ir". Sem essa linha,
     pergunte uma vez se ela comprou créditos avulsos do Codex e grave lá
     `codex_credito_avulso: sim` ou `não`. Liberado, despachar `ml-designer` no
     modo GERAR dizendo "Codex autorizado"; sem o "pode ir" que o crédito
     avulso pede, despachar dizendo "sem gasto: zero-ia".
   - `zero-ia`: despachar no modo GERAR.
3. Gate de imagens: abrir a prancha que o `ml-designer` gerou
   (`anuncios/<slug>/imagens/prancha.html`) e esperar 'aprova tudo' ou 'refaz a
   N'. Com a ação `fotos` da área `anuncio-ml` liberada no
   `_contexto/autonomia.md`, abrir a prancha mesmo assim, dizer que as fotos
   foram aprovadas pela permissão e seguir; se a pessoa pedir pra refazer
   alguma, vale o REFAZER abaixo. Reprovou alguma: `ml-designer` no modo REFAZER com o comentário literal.
   Refazer no Gemini é gasto novo: estimativa e "pode ir" de novo, e o
   despacho leva "gasto autorizado" outra vez. No Codex, o aviso e o "pode ir"
   de novo, e o despacho leva "Codex autorizado" outra vez. Aprovou: `ml-designer` no modo
   ENTREGAR, dizendo "aprovado pela pessoa" ou, quando foi pela permissão,
   "aprovado pela permissão fotos".
4. Auditoria: despachar `ml-auditor`. Reprovado: despachar a correção pra quem a
   falha aponta e auditar de novo. Aprovado: seguir.
5. Cadastro e publicação: despachar `ml-publicador`. Com `erp: bling`, ele
   só monta o cadastro (`--montar`) e devolve o resumo: mostrar à pessoa e
   esperar o "pode ir". Com ele, despachar de novo dizendo "envio autorizado
   pela pessoa" (ou rodar o `--enviar` da `/cadastrar-bling` nesta conversa).
   Sem ERP, ele monta o anúncio da API (`publicar-ml.mjs --montar`) e
   devolve o resumo: mostrar à pessoa e despachar de novo logo em seguida,
   sem esperar resposta, dizendo "rode o envio do anúncio pausado", e avisar
   com o link que o anúncio foi criado e pausado. O anúncio é criado e pausado na hora, e essa parada fica sempre,
   com ou sem permissão: a pessoa confere no painel, ativa e aplica o
   desconto (antes de ativar, se a Central deixar), e quando
   ela disser que ativou, rodar o `--conferir`. PLANO B (variação ou
   catálogo): o publicador gera o checklist, a pessoa publica no painel, e
   quando ela voltar com o código do anúncio, registrar o canal em `publicacao.json`
   e marcar no `status.json` a etapa `publicacao` `ok` e o `etapa_atual`
   `publicado`, sem linha no diário (ela sai no Fim de ciclo, mais abaixo).

**`/mercado-livre continuar`**: varrer os `status.json`, achar o produto mais
perto de publicar sem bloqueio e propor continuar ele.

## Anúncio sem parar

Quando a pessoa pedir pra esteira andar sozinha (ou reclamar das paradas),
oferecer liberar a área `anuncio-ml` no `_contexto/autonomia.md`. Explicar as
duas ações e deixar ela escolher quais quer:

- `decidir`: a decisão de anúncio (etapa 4) é aprovada pela permissão, e o
  resumo sai do mesmo jeito.
- `fotos`: a prancha de imagens é aprovada pela permissão; ela continua
  abrindo, e a pessoa pode pedir pra refazer qualquer foto.

Criar o anúncio pausado não entra aqui: já roda sem permissão, logo depois do
resumo, e pôr no ar continua sendo ela, no painel.

Nenhuma das duas mexe com dinheiro: o gasto com imagem por IA segue a regra de
custo abaixo. Antes de gravar, passar a escolha pela `/segunda-opiniao` uma
vez e contar o que ela disse. Com o sim, gravar dentro do bloco `autonomia` do
`_contexto/autonomia.md` (pela ferramenta de editar, com a frase dela), uma linha por campo:
`area: anuncio-ml`, `pode: <as ações escolhidas, separadas por vírgula>`,
`definido_em: <data de hoje>`, `definido_por: <o .origem da raiz, ou dono>` e
`frase: <o sim dela>`. Mostrar o que entrou. Tirar é só ela dizer: gravar a
área de novo com `pode:` vazio. Sem resposta clara, fica sem permissão.

## Regras de orquestração

- Estado primeiro: ler `status.json` antes de despachar. Nunca refazer etapa
  `ok` ou `aprovado` sem a pessoa pedir.
- Recibo, nunca despejo: repassar só o recibo dos agentes.
- Gates: decisão (etapa 4) e aprovação de imagens param e apresentam, mesmo
  que a pessoa diga "roda tudo". Só ficam fora com a área `anuncio-ml`
  liberada no `_contexto/autonomia.md`: a ação `decidir` tira a parada da
  decisão e a ação `fotos` tira a das imagens, e o recibo diz o que foi
  aprovado pela permissão. A parada antes de publicar fica sempre: o anúncio
  é criado e pausado sem pedir e a esteira avisa com o link;
  ativar é da pessoa, no painel, com o sim dela.
- Custo: antes de todo gasto, mesmo pequeno e dentro do teto, mostrar a
  estimativa e esperar o "pode ir" da pessoa naquele momento, fora a permissão
  de gasto do `_contexto/autonomia.md`, em que o script roda sem o
  `--autorizado` e a IA avisa logo depois quanto gastou. O
  `limite_gasto_usd` da configuração é uma trava a mais: lote que passa dele
  para, e a saída é mostrar o valor e pedir o "pode ir" citando ele (o script
  roda de novo com `--acima-do-teto <valor>`), dividir o lote ou combinar subir
  o teto. Com orçamento do
  mês em `_contexto/orcamento.md`, quem limita a imagem por IA é o orçamento, e
  o `limite_gasto_usd` deixa de valer pra ela. O padrão do pacote é custo zero.
- Bloqueio declarado: agente que reporta bloqueio (sem foto, dado faltando do
  fornecedor, Mercado Livre barrou o Chrome de leitura) grava em `status.json` em `bloqueios`; avisar e
  seguir pra outro produto se houver.
- Paralelismo: copies de anúncios diferentes rodam em paralelo, espionagens
  também. Rodar `node .claude/skills/conectar/scripts/abrir-chrome.mjs --leitura` antes de despachar, pra não abrir dois Chromes de leitura. O `ml-designer` é sequencial por produto.
- Fim de ciclo: ao publicar, acrescentar uma linha no diário (caminho no Mapa
  do `AGENTS.md`): data, slug, código do anúncio e preço; o `status.json` e o
  `publicacao.json` seguem sendo o registro da esteira. No `estrategia.md` só
  entra mudança de foco, se a pessoa decidir uma. Lembrar: processo fechou,
  próximo produto vale conversa nova.
- Regra de plataforma citada em qualquer referência leva data. Antes de agir
  sobre ela, conferir ao vivo.

## O que esta skill nunca faz

- Mexer na conta do Mercado Livre fora da API oficial, ler concorrente fora do
  Chrome de leitura ou do modo assistido, entrar na conta do Mercado Livre
  sozinha, usar proxy, contornar captcha ou fingir outro navegador (regra em
  `referencias/regras-ml.md`, seção "O que o kit faz no Mercado Livre, e o que
  nunca faz")
- Publicar, cadastrar, mexer em campanha ou gastar sem o "pode ir" daquele
  momento. A única exceção é criar o anúncio pausado na hora, logo depois do
  resumo; ativar, nunca
- Fazer o trabalho da especialista no lugar dela
- Guardar número de imposto, margem, depósito ou SKU fora de
  `_contexto/mercado-livre.md`