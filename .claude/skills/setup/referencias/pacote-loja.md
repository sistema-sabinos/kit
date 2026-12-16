### Loja (depois da mídia social)

Os caminhos deste bloco partem da pasta-mãe (a raiz do SabinOS). Quem lê de dentro de um projeto (a `/mapear`, o `mercado-livre`, a `comecar-a-vender`, o `/atualizar-sabinos`) acha a origem um nível acima, em `../` (`_modelo/.claude/skills/` vira `../_modelo/.claude/skills/`, `.claude/skills/setup/referencias/` vira `../.claude/skills/setup/referencias/`), e copia pra dentro da pasta do projeto.

Perguntar na conversa, no formato de 4 partes:

> "Vi que você vende direto pro cliente. Tenho um pacote de loja: responde o WhatsApp
> com o preço e o prazo da sua tabela (eu rascunho, você manda), anota pedido e sinal,
> mostra quem está devendo e rascunha a cobrança no seu tom. É grátis pra usar. Quer
> que eu instale?
>
> Pergunto porque ele mexe no seu dinheiro do dia a dia, então só entra se fizer sentido.
>
> Tipo: 'quero', 'quero, mas me explica o caixa', ou 'agora não'."

Resposta positiva: copiar pro projeto as três pastas inteiras de
`_modelo/.claude/skills/` (`atendimento`, `caixa`, `cobrar`). Nunca copiar arquivo
terminado em `.test.mjs`. O pacote vai inteiro ou não vai: o atendimento e o
cobrar usam os scripts do caixa. Quem só quer uma parte recebe as três e começa
pela que quer; as outras ficam quietas até serem chamadas. Copiar também, se ainda
não estiver no projeto, a `transcribe`: o `atendimento` usa ela pra virar texto os
áudios da conversa exportada do WhatsApp. O `.gitignore` do projeto precisa das linhas
`dados/privado/`, `_chat.txt`, `Conversa do WhatsApp com *`, `WhatsApp Chat - *` e
`WhatsApp Chat with *` (sem elas, a
leitura da conversa exportada recusa): se faltar, acrescentar no fim do arquivo, depois de
toda linha que começa com `!`, mostrando o antes e o depois. Depois, uma pergunta só, no formato de 4 partes:

> "Seu negócio tem CNPJ? Se tem, ele é MEI, Simples Nacional ou outro regime? Pergunto
> porque, se você é MEI, eu cuido também do DAS de todo mês, da declaração anual e do teto
> de faturamento. Nos outros regimes o imposto muda com o que você vende, e quem faz essa
> conta é o contador.
>
> Tipo: 'sou MEI', 'Simples Nacional, tenho contador' ou 'ainda não tenho CNPJ'."

- **MEI:** copiar também a pasta `mei` e anotar `**Registro:** MEI` no
  `_contexto/empresa.md` (data de abertura e tipo, a `/mei` pergunta na primeira vez).
- **Simples Nacional:** se a pessoa disser só "Simples", confirmar se ela paga um valor
  fixo todo mês (aí é MEI) ou uma parte de cada venda. Anotar `**Registro:** Simples
  Nacional, com contador` ou `**Registro:** Simples Nacional, procurando contador`. A
  `mei` fica de fora.
- **Outro regime (Lucro Presumido, Lucro Real):** anotar `**Registro:** <regime>, com
  contador` (ou `procurando contador`). A `mei` fica de fora.
- **Sem contador no Simples ou em outro regime:** dizer com todas as letras que ela
  precisa procurar um contador com urgência, e anotar no `tarefas.md` "achar um contador".
- **Ainda não tem CNPJ:** anotar `**Registro:** sem CNPJ, vende como pessoa física`.
  A `mei` fica de fora; o `/caixa` avisa uma vez quando o Pix na conta pessoal passa do
  ponto em que o banco pode cobrar tarifa, e oferece a `mei` só se a pessoa quiser
  formalizar.
- **Não sei:** perguntar se ela paga um valor fixo todo mês (MEI) ou uma parte de cada
  venda. Seguindo sem saber, explicar que a Consulta Optantes da Receita mostra de graça,
  só com o CNPJ, se a empresa é MEI ou Simples (`regime-consulta`, no fatos.md da
  `/comecar-a-vender`), anotar `**Registro:** regime a conferir` e, no `tarefas.md`,
  "descobrir o regime do CNPJ e me contar".

E em seguida:

- Na seção "Estrutura de pastas" do `AGENTS.md` do projeto, uma linha:

    - pacote de loja: `dados/catalogo.csv` (tabela de preços e prazos) e `dados/caixa/` (pedidos e pagamentos), criados na primeira vez pelo `/atendimento` e pelo `/caixa`

- Em `_contexto/ferramentas.md`: `| pacote de loja | instalado | <AAAA-MM-DD> | a tabela de preços nasce no primeiro /atendimento |`
- Em `tarefas.md`: "rodar `/atendimento` com uma foto do cardápio ou da tabela de preços pra montar o catálogo".

Resposta negativa: não copiar nada, e anotar em `tarefas.md` que o pacote de
loja existe e pode ser instalado depois pelo `/mapear`.
