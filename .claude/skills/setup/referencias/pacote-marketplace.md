### Venda em marketplace (antes de escolher as skills)

Os caminhos deste bloco partem da pasta-mãe (a raiz do SabinOS). Quem lê de dentro de um projeto (a `/mapear`, o `mercado-livre`, a `comecar-a-vender`, o `/atualizar-sabinos`) acha a origem um nível acima, em `../` (`_modelo/.claude/skills/` vira `../_modelo/.claude/skills/`, `.claude/skills/setup/referencias/` vira `../.claude/skills/setup/referencias/`), e copia pra dentro da pasta do projeto.

Perguntar na conversa, no formato de 4 partes:

> "Vi que você vende ou quer vender em marketplace. Tenho um pacote pronto pra isso: vai do
> 'posso vender esse produto?' até o anúncio publicado e a conta auditada, e
> custa zero pra usar (as partes pagas são opcionais e sempre avisadas antes
> de rodar: gerar imagem por IA e a leitura das fotos dos concorrentes). Quer que eu instale?
>
> Pergunto porque ele é grande (quinze comandos que trabalham juntos), então só
> entra se fizer sentido pra você.
>
> Tipo: 'quero, vendo no Mercado Livre', 'vendo na Shopee, serve?', ou 'agora
> não'."

Quem ainda não vende ouve também: "e se você está começando do zero, o pacote
tem uma trilha que vai da conta no gov.br ao primeiro anúncio, pelo
dropshipping ou com produto próprio".

A esteira e as ferramentas do pacote são do Mercado Livre (e do Bling, pra quem
usa). Quem vende só em outro marketplace ouve isso numa frase: o método
(pode vender, análise de catálogo, decisão e montagem do anúncio) serve pra
qualquer um; pesquisa, simulador, Ads e auditoria são do Mercado Livre.

Resposta positiva: copiar pro projeto as quinze pastas inteiras de
`_modelo/.claude/skills/` (`mercado-livre`, `comecar-a-vender`, `pode-vender`,
`analisar-catalogo`, `pesquisar-tendencia`, `espionar-concorrente`,
`decidir-anuncio`, `montar-anuncio`, `cadastrar-bling`, `publicar-marketplace`,
`mercado-ads`, `auditar-conta`, `gerar-imagens`, `criativo-anuncio`, `engenharia-reversa`) e os seis agentes de `_modelo/.claude/agents/`
(`ml-minerador.md`, `ml-espiao.md`, `ml-copywriter.md`, `ml-designer.md`,
`ml-auditor.md`, `ml-publicador.md`) pra `.claude/agents/` do projeto. Nunca
copiar arquivo terminado em `.test.mjs` nem pasta `node_modules/`. O pacote vai
inteiro ou não vai: as skills dividem a mesma biblioteca de scripts. Depois:

- Na seção "Estrutura de pastas" do `AGENTS.md` do projeto, uma linha:

    - pacote Mercado Livre: `fornecedores/`, `anuncios/`, `dados/pipeline/`, `relatorios/` e `_contexto/mercado-livre.md`, criados pela `/mercado-livre` na primeira vez

- Em `_contexto/ferramentas.md`: `| pacote Mercado Livre | instalado | <AAAA-MM-DD> | sem configuração: nasce na primeira /mercado-livre |`
- Em `tarefas.md`: "rodar `/mercado-livre` (ele pergunta se você já vende e, se não, abre a trilha do zero), e o `/conectar` (seção Mercado Livre e Bling) pra ligar as contas".

MEI que vende em marketplace: quando o pacote de loja não entrar (o bloco Loja mora em
`.claude/skills/setup/referencias/pacote-loja.md`), fazer depois dele a pergunta do regime de lá. Com MEI, oferecer a `/mei` (o DAS
de todo mês, a declaração anual e o teto, somando a venda do marketplace anotada nela),
dizendo que ela traz junto os scripts do caixa (`atendimento`, `caixa` e `cobrar`), que
ficam quietos até alguém chamar o `/caixa`. Com o sim, copiar as quatro pastas (e a
`transcribe`, se ainda não estiver no projeto: o `atendimento` usa ela nos áudios do WhatsApp) e anotar
`**Registro:** MEI` no `_contexto/empresa.md`. Os outros regimes se anotam igual ao bloco
Loja de `.claude/skills/setup/referencias/pacote-loja.md`, sem copiar nada.

Perguntas do Mercado Livre: quando o pacote de loja não entrar, oferecer depois dele a
`/atendimento` pra responder as perguntas dos compradores com o que a ficha de cada anúncio
diz, dizendo que ela traz junto os scripts do caixa (`atendimento`, `caixa` e `cobrar`),
que ficam quietos até alguém chamar o `/caixa`, e que ela responde sozinha o que passa nas
travas do script e o resto fica de rascunho pra pessoa responder no painel. Com o sim, copiar as três pastas e a
`transcribe` (se a `/mei` já trouxe, ou se já estão no projeto, nada a copiar). Com o pacote de loja instalado, a `/atendimento` já está no projeto: só
contar que ela também responde as perguntas do Mercado Livre.

Resposta negativa: não copiar nada, e anotar em `tarefas.md` que o pacote de
marketplace existe e pode ser instalado depois pelo `/mapear`.
