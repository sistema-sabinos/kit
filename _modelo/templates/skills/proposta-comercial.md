---
name: proposta-comercial
description: >
  Gera uma proposta comercial profissional em HTML a partir de um texto livre ou da transcrição da reunião.
  Aplica a identidade visual da marca do usuário (cores e fontes do guia visual da marca).
  Use quando o usuário mencionar "proposta", "proposta comercial", "orçamento",
  "apresentação de projeto" ou pedir um documento de venda para um cliente.
---

# /proposta-comercial, Geração de Proposta

## Dependências

- **Identidade visual:** o guia visual da marca (linha "a marca" do Mapa no `AGENTS.md`; pasta de projeto com `marca/` própria usa a dela)
- **Contexto do negócio:** `_contexto/empresa.md`
- **Tom de voz:** a voz da marca (Mapa do `AGENTS.md`), com as proibições de escrita do `_contexto/preferencias.md`
- **Conferência de número:** `.claude/skills/humanizar/scripts/conferir-fonte.mjs`, da skill `/humanizar`

---

## As três paradas

A proposta sai em três paradas, e cada uma espera o ok da pessoa antes da seguinte. Proposta enviada obriga quem fez: o cliente pode cobrar o que está escrito (Código Civil, art. 427; e Código de Defesa do Consumidor, art. 30, quando quem contrata é consumidor). Por isso nenhum número sai sem fonte e quatro campos são obrigatórios.

1. **O que entendi.** No chat, em poucas linhas: quem é o cliente, a dor dele nas palavras dele (a frase copiada da transcrição ou do texto, entre aspas), o que se propõe e o que ainda falta. Sem fala do cliente na fonte, dizer isso e perguntar como ele contou o problema. Nada de HTML ainda.
2. **Esqueleto pra aprovar.** As partes da proposta, uma linha cada, com os números que vieram da fonte e os quatro campos obrigatórios. O que a pessoa ainda não disse fica `[PREENCHER]` e vira pergunta, uma por mensagem.
3. **Peça final.** Só com o esqueleto aprovado: o HTML do Passo 3, salvo e conferido no Passo 4 antes de entregar.

**Campos obrigatórios** (sem resposta da pessoa, ficam `[PREENCHER]` e viram pergunta; nunca chute):
- **Validade:** até quando o preço e o prazo valem, contados da data da proposta
- **Forma de pagamento:** à vista ou parcelado, entrada e saldo, e por onde (Pix, boleto, cartão)
- **Início do prazo:** de quando o prazo começa a contar (a aprovação, o pagamento da entrada, a chegada do material do cliente)
- **O que não está incluso:** o que fica por conta do cliente ou se cobra à parte

**Orçamento separado.** Só pra serviço vendido a consumidor, que é quem contrata pra uso próprio: a pintura da casa, o conserto do carro, a festa do filho. O Código de Defesa do Consumidor, art. 40, manda entregar o orçamento antes do serviço, com estas partes escritas (sem resposta da pessoa, `[PREENCHER]` e pergunta, como nos campos de cima):
- **Mão de obra, material e equipamento:** o valor de cada um na sua linha. O que o serviço não usa, diga também ("sem custo de equipamento")
- **Condições de pagamento:** as mesmas do campo de cima
- **Data de início e data de término:** as duas no calendário. Se o começo depende da aprovação, diga até quando ("aprovado até 10 de março, começa dia 15 e termina dia 30")

A validade que está escrita é a que vale; sem ela, a lei dá 10 dias, contados do dia em que o cliente recebe. Aprovado, o orçamento segura os dois lados: preço e data só mudam com acordo, e serviço de terceiro que não estava escrito o cliente não paga. Empresa que contrata pra tocar o negócio dela pode ficar fora dessa regra; na dúvida, separe do mesmo jeito.

---

## Workflow

### Passo 1, Entender o pedido

O usuário conta do jeito dele: um texto solto ou a transcrição da reunião colada no chat. Tirar dali o que der: cliente e empresa, o problema, o que se propõe fazer, valor, prazo e entregáveis.

Se existe a pasta desse cliente no projeto, ler o `contexto.md` e o `andamento.md` dela antes de perguntar: o que já foi combinado está ali.

Só então perguntar o que ainda falta, uma pergunta por mensagem.

Fecha com a **parada 1** (ver "As três paradas"). Tudo que a pessoa contou vai pra `dados/privado/humanizar/fonte.txt`, copiado igual: o texto solto, a transcrição colada e cada resposta dela nas paradas (crie a pasta se faltar; a cada proposta o arquivo começa do zero). Transcrição que já está num arquivo entra na conferência pelo próprio arquivo. É dessa fonte que a conferência do Passo 4 tira os números.

### Passo 2, Ler os arquivos de contexto

- Ler o guia visual da marca pra aplicar cores e fontes
- Ler `_contexto/empresa.md` pra dados do prestador (nome, serviços, contato)
- Ler a voz da marca pra tom da proposta, com as proibições de escrita do `_contexto/preferencias.md`

### Passo 3, Gerar o HTML

Antes do HTML, a **parada 2**: o esqueleto pra aprovar (ver "As três paradas"). O HTML só começa com o ok, e ele é a **parada 3**.

Criar um arquivo HTML completo. A ordem, os títulos e o tamanho de cada parte se escolhem pelo caso.

**O que não pode faltar:**
- Pra quem é a proposta e a data
- O problema, do jeito que o cliente vê
- O que você propõe e por que resolve
- O escopo, e o que fica de fora quando isso evita briga depois
- Prazo e entregáveis
- O investimento, visível
- O próximo passo, claro
- Os quatro campos obrigatórios: validade, forma de pagamento, início do prazo e o que não está incluso
- Serviço vendido a consumidor: o orçamento separado, com mão de obra, material, equipamento e as datas de início e término

Logo: se o design guide tiver logo na seção **Logo**, usar a imagem (largura 140-180px), na versão que combina com o fundo (claro ou escuro). Sem logo, o nome da empresa em texto.
Copiar esse logo, e a foto que a proposta mostrar, pra pasta da proposta e chamar por lá (`logo.png`): a `/publicar-site` só leva arquivo que está perto da página.

**Estilo visual:**
- Aplicar cores e fontes do guia visual da marca
- Se o design guide estiver vazio: visual limpo e neutro, sem inventar marca
- Layout de uma coluna, responsivo, leve
- Seções com espaçamento generoso
- Valor em destaque visual (não escondido)
- O fundo no PDF: quando a pessoa salva a página em PDF, o navegador tira a cor e a imagem de fundo. Por isso o `<style>` leva sempre esta linha, no `html` (só no `body`, o fundo da página continua sumindo): `@media print { html { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`

### Passo 4, Salvar e oferecer publicação

Salvar na pasta do cliente, quando ela existe: `<pasta do cliente>/proposta-[nome-cliente]-[data].html`. Sem pasta do cliente, onde a Tabela de destinos do `AGENTS.md` do projeto manda guardar proposta; sem linha pra proposta lá, em `propostas/proposta-[nome-cliente]-[data].html`.

O nome do cliente fica só no arquivo, no computador: quando a proposta vai pro ar, o link sai sorteado, sem o nome dele, e ninguém chega nela por adivinhação. Proposta corrigida depois de mandada vai pro mesmo link, com o `--mesmo-link` da `/publicar-site`: em link novo, o cliente continuaria vendo a errada.

Antes de mostrar a proposta como pronta, rodar a conferência de número:
`node .claude/skills/humanizar/scripts/conferir-fonte.mjs --texto <arquivo da proposta> --fonte dados/privado/humanizar/fonte.txt --fonte _contexto/empresa.md`
Junte um `--fonte` pra cada outro arquivo de onde saiu número: a transcrição salva, a tabela de preço, o `contexto.md` e o `andamento.md` da pasta do cliente. A conferência só lê texto: PDF, Word ou planilha, copie o texto pra um `.txt` (planilha: salve como CSV) antes. Ela compara preço, porcentagem, parcela, prazo, data e quantidade da proposta com a fonte e aceita o mesmo número escrito de outro jeito (o mesmo preço com ou sem centavos, com ou sem ponto de milhar, com R$ ou escrito "reais"). Código 0: pode entregar. Código 1: ela lista cada número que não está na fonte e cada lugar que ficou por preencher (`[PREENCHER]`, `[a confirmar]`, `{{CAMPO}}`); volte ao texto, troque o número pelo que a fonte diz ou por `[PREENCHER]` com a pergunta à pessoa, e rode de novo. Enquanto sobrar lugar por preencher, a proposta é rascunho: mostre à pessoa dizendo o que falta. Pro cliente ou pro ar, só com código 0. Nunca acrescente na fonte um número que a pessoa não disse. Código 2, ou sem `node`: diga que a conferência não rodou e confira lendo, número por número, contra a fonte.

Perguntar: "Quer que eu publique essa proposta com um link compartilhável? É só chamar `/publicar-site` passando o arquivo."

---

## Regras

- Tom da proposta segue a voz da marca, com as proibições de escrita do `_contexto/preferencias.md`
- Nunca inventar valor, prazo ou escopo, se não foi fornecido, deixar placeholder claro pra preencher
- Número da proposta só sai da fonte: a conferência do Passo 4 roda antes de entregar, e o que ela reprovar volta pro texto, nunca pra fonte
- A proposta deve soar como veio de uma pessoa, não de um template corporativo
- Sem jargão desnecessário ("soluções inovadoras", "entregamos valor", etc)
