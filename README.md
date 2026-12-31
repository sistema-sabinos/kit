# SabinOS

Versão 5.91 (2026-12-31)

Um sistema de trabalho com IA pro seu negócio, rodando no Claude Code, pelo VS Code ou pelo app do Claude.

A ideia é simples: em vez de conversar com uma IA que esquece tudo a cada conversa, você monta uma pasta que é a memória permanente do seu negócio. O Claude lê essa pasta no começo de toda sessão, então ele sempre sabe quem você é, o que você vende, como você escreve e o que está pegando agora. Esta pasta aqui é a sala de controle: é onde você cria e organiza os projetos. O trabalho do dia a dia acontece dentro da pasta de cada projeto.

## Como instalar

**1. Assine o Claude** em [claude.com](https://claude.com/). A conta entra no passo 4, já no programa que você escolher.

**2. Garanta o Git:**
- **Windows:** baixe em [git-scm.com/downloads](https://git-scm.com/downloads) e siga as opções padrão (Avançar até o fim). Se pular, o Claude confere na primeira conversa, avisa e instala.
- **Mac:** não precisa fazer nada agora. Na primeira conversa, o Claude abre uma janela da Apple pra instalar: você clica em **Instalar** e depois em **Concordo**. Se ela não aparecer, pode ter aberto atrás do VS Code: **Cmd+Tab** acha. O download demora um pouco.

**3. Instale o Node.js** em [nodejs.org](https://nodejs.org/) (botão verde, versão LTS, opções padrão). É o motor das ferramentas internas do kit, como a de assistir vídeo; sem ele essas partes travam na primeira vez que você for usar. Se pular, o Claude confere na primeira conversa, avisa e instala.

**4. Instale o VS Code ou o app do Claude** (um dos dois basta). VS Code: baixe em [code.visualstudio.com](https://code.visualstudio.com/); depois, no VS Code, abra a aba de extensões (ícone de blocos na lateral), busque "Claude Code", instale e faça login. App do Claude: baixe em [claude.com/download](https://claude.com/download), instale, entre na conta e use a aba Code.

**5. Descompacte este kit** e leve a pasta `SabinOS-Sistema` pra pasta do seu usuário, aquela que o computador já criou com o seu nome. É lá que ela vai morar. Fique fora de `Documentos` e da Área de Trabalho (no Mac, a Mesa): no Windows, o OneDrive costuma copiar as duas pra nuvem, e essa cópia pode estragar o backup do SabinOS; no Mac, o sistema pode barrar os robôs que você agendar. Downloads é pasta de passagem, e um dia alguém limpa. Também não ponha dentro de uma pasta que já é repositório git (uma pasta que o Git já acompanha, como a de um projeto baixado do GitHub): o backup do SabinOS se misturaria com o dela.
- **Windows:**
  1. Clique com o botão direito no `SabinOS-Sistema.zip`, escolha **Extrair Tudo** e clique em **Extrair** sem mudar nada: o caminho que o Windows sugere já termina em `SabinOS-Sistema`. Se mudar, os arquivos caem soltos, misturados com os seus. No WinRAR, a opção é **Extrair para SabinOS-Sistema**.
  2. Se abrir uma janela com os arquivos, feche ela. Do lado do zip apareceu a pasta `SabinOS-Sistema`: clique uma vez nela e aperte **Ctrl+X**, que recorta.
  3. Aperte **Windows+E** (a tecla da janelinha junto com o E), que abre o Explorador de Arquivos. Lá em cima, clique na parte vazia da barra de endereço, digite `%userprofile%` e aperte **Enter**: abre a sua pasta, a que tem a pasta Downloads dentro.
  4. Clique num espaço vazio dela e aperte **Ctrl+V**, que cola. Pronto, a `SabinOS-Sistema` mora ali.
- **Mac:**
  1. No Finder (a carinha azul embaixo na tela), clique duas vezes no `SabinOS-Sistema.zip`, quase sempre em Downloads: aparece a pasta `SabinOS-Sistema`. Baixou pelo Safari? Ela costuma já estar lá.
  2. Clique uma vez na pasta `SabinOS-Sistema` e aperte **Cmd+C**, que copia.
  3. No menu **Ir**, no alto da tela, escolha **Início** (no macOS 27, **Pasta Pessoal**): abre a sua pasta.
  4. Aperte **Option+Cmd+V**, as três juntas, que traz a pasta. Pronto, a `SabinOS-Sistema` mora ali.

**Já tinha extraído?** Comece do 2, com a pasta que você tem. Se o Windows disser que ela está em uso, feche o VS Code (ou o app do Claude) e tente de novo. **O computador perguntou se quer substituir?** Feche a pergunta no X (no Mac, clique em **Parar**): já tem uma `SabinOS-Sistema` ali, com o seu trabalho dentro, e versão nova entra pelo `/atualizar-kit`. No fim, abrindo a pasta, o `COMECE-AQUI.md` aparece logo de cara.

**Já usa o SabinOS em `Documentos`?** Não precisa correr, e mudar é opcional. Vale a pena no Windows quando aparece uma nuvem azul ou um certinho verde do lado do nome da pasta (é o OneDrive copiando ela pra nuvem) e, no Mac, quando você usa os robôs do `/agendar`. Pra mudar, espere o Claude terminar, feche todas as janelas do VS Code (no app do Claude, ícone perto do relógio, botão direito, Sair; no Mac, Cmd+Q) e leve a pasta inteira, do 2 em diante. Depois abra cada projeto no lugar novo e peça: `mudei a pasta de lugar, refaz a ponte do Codex e agenda meus robôs de novo`. Os dois guardam o endereço antigo. A memória do negócio vai junto com a pasta; só a lista de conversas antigas começa vazia.

**6. Abra a pasta no programa que você instalou** e siga o [COMECE-AQUI.md](COMECE-AQUI.md). No VS Code: `Arquivo > Abrir Pasta`. No app do Claude: na aba Code, clique no seletor de pasta e escolha esta pasta; antes da primeira mensagem, confira que o Worktree, na linha embaixo da caixa de mensagem, está desligado. Se a pasta não aparecer na janela de escolher, clique na parte vazia da barra de endereço dali, digite `%userprofile%` e aperte **Enter** (no Mac, **Shift+Cmd+H**).

Quando sair versão nova, `/atualizar-kit` aqui na pasta-mãe traz as melhorias sem mexer nos seus projetos, e dentro de cada projeto `/atualizar-sabinos` puxa a versão nova direto do GitHub.

## O fluxo em 3 passos

Todo o passo a passo de leigo está no [COMECE-AQUI.md](COMECE-AQUI.md): abrir a pasta no VS Code ou no app do Claude, dizer oi ao Claude e responder as perguntas no chat (digitando ou pelo microfone da caixa, que já vem ouvindo em português), e depois trabalhar dentro da pasta do projeto que ele cria pra você.

## O que vem dentro

- `COMECE-AQUI.md`, os 3 passos de leigo pra começar
- `RESPONDA-AQUI.txt`, as perguntas da entrevista, onde o Claude grava as respostas que você dá no chat
- `AGENTS.md`, o cérebro desta sala de controle (como ela conduz o onboarding); `CLAUDE.md` é só o ponteiro pro Claude Code ler o mesmo arquivo
- `_modelo/`, o molde completo de um projeto (skills, contexto, estrutura de pastas), de onde cada projeto novo nasce. Não é pasta de trabalho
- `_ferramentas/`, o verificador do kit e uma biblioteca pronta contra automação que trava
- `docs/`, o guia avançado (Codex) e o roteiro de próximos passos. Os dois guias em PDF, de instalação (`Guia-SabinOS-Instalacao`) e de comandos (`Guia-SabinOS-Comandos`), vêm junto com o zip, fora desta pasta
- `<projeto>/`, uma pasta por projeto que você criar, cada uma aberta sozinha, como pasta própria, no VS Code ou no app do Claude

**Comandos desta pasta-mãe** (digite `/` na conversa pra ver):

- `/setup`, monta o seu primeiro projeto pela entrevista no chat (começa sozinho na primeira mensagem)
- `/novo-projeto`, cria uma pasta irmã nova pra outro negócio ou outra frente
- `/find-skills`, descobre e adapta skills prontas pro seu ramo em vez de criar tudo do zero
- `/syncar`, salva o estado da pasta-mãe no GitHub
- `/atualizar-kit`, traz uma versão nova do SabinOS (do GitHub ou de um zip) sem tocar nos seus projetos
- `/segunda-opiniao`, um revisor que não viu a conversa confere a proposta antes do seu ok; o `/setup` e o `/novo-projeto` chamam ele sozinhos
- `/conselho`, mostra como os seus projetos se ligam (fornecedor, conta, rotina e pessoa que mais de um usa) ou, na mesa técnica, como as skills, as rotinas e o uso da IA deles estão montados, e deixa recado no projeto que precisa mudar

Dentro de cada projeto criado, outro conjunto de comandos entra em ação (`/iniciar`, `/conectar`, `/mapear`, `/atualizar`, `/checar` e mais), explicados no PDF `Guia-SabinOS-Comandos`, que veio junto com este zip (ele fica fora da pasta); dentro do projeto, digite `/` pra ver a lista.

O projeto guarda o que foi feito e por quê em `_memoria/` (diário, decisões e recados dos robôs), e vem com `/faxina` (confere uma vez por mês se a memória envelheceu e só mexe com o seu sim), `/compartilhar` (manda a pasta de um cliente ou sócio pro GitHub dela, sem senha e sem o resto do projeto) e `/segunda-opiniao` (um revisor que não viu a conversa confere a proposta antes de você aprovar o que pesa: o que não tem volta, gasto fora do que você liberou, publicação e envio pra fora; entra também uma vez quando você libera algo novo por escrito, e quando você pede).

A marca tem duas metades em `marca/`: o visual e a voz com que o sistema escreve pro seu cliente, separada do jeito que ele fala com você. O backup automático segura arquivo com cara de senha ou grande demais, manda o resto e deixa um recado dizendo o que ficou.

Quem vende em marketplace ganha, se quiser, o pacote `/mercado-livre`: do "posso vender esse produto?" ao anúncio publicado e à conta auditada, sem custo (as partes pagas são opcionais e sempre avisadas antes de rodar: gerar imagem por IA e a leitura das fotos dos concorrentes na `/engenharia-reversa`). O `/setup` oferece quando suas respostas falam em marketplace.

Quem edita ou posta vídeo em pé (Shorts, Reels, TikTok) ganha, se quiser, o pacote de vídeo, com ou sem marketplace: ele edita o vídeo que você gravou (`/editar-video`) e corta o vídeo longo (live, aula, podcast) em vários curtos em pé, legendados e prontos pra postar (`/cortar-video`). Quem vende em marketplace ganha também o vídeo do produto sem você filmar (`/video-produto`, a partir das dúvidas dos compradores nos concorrentes; rode antes a `/espionar-concorrente`). A instalação, pela `/configurar-video`, pede uns 4 GB livres na hora e uns 3 GB depois (música e a maior parte dos efeitos você baixa grátis, e ele mostra onde; o pop e o acende o kit já cria); gerar vídeo por IA é pago, com o valor mostrado antes, e o teto padrão de gasto é US$ 4 por rodada. Se quiser, a `/configurar-video` monta com você um orçamento do mês e mostra quantos vídeos ele dá, em média.

Quem posta em rede social ganha, se quiser, o pacote de redes sociais (`/midia-social`), com ou sem marketplace: faz a pauta da semana, agenda no Instagram, TikTok e YouTube pelo Buffer e mede o resultado, grátis (análise pelo Gemini opcional). O `/setup` oferece quando suas respostas falam em Instagram, TikTok, YouTube, post ou vídeo.

Quem vende direto pro cliente (encomenda, WhatsApp, Instagram, Pix) ganha, se quiser, o pacote de loja: `/atendimento` responde as mensagens com o preço e o prazo da sua tabela, conferidos antes de chegar em você (o Claude rascunha, você manda), e resume a conversa que você exporta do WhatsApp pelo celular, com os áudios virando texto no seu computador pela `/transcribe`, que entra junto no pacote; `/caixa` anota pedido e sinal, mostra quem está devendo e fecha o mês; `/cobrar` rascunha a cobrança no seu tom. Pra quem é MEI, o `/mei` avisa do DAS de todo dia 20, da declaração anual até 31 de maio e do faturamento perto do teto, somando o total que você anota das vendas de fora do `/caixa` (Mercado Livre, Shopee), com os valores conferidos em fonte oficial. Tudo grátis. O `/setup` oferece quando suas respostas falam em venda direta, e pergunta se o negócio tem CNPJ antes de instalar o `/mei`. Ao MEI que vende só em marketplace, ele oferece o `/mei` também, que traz junto os scripts do caixa. Com o pacote de marketplace, o `/atendimento` responde também as perguntas dos compradores do Mercado Livre só com o que está no anúncio: o aplicativo do Mercado Livre precisa da permissão de perguntas (Comunicação pré e pós-venda, ligada pelo `/conectar`), e a resposta vai sozinha quando passa nas travas; barrada, ela fica pronta pra você mandar no painel.

Todo projeto vem com a `/ler-avaliacoes`, que lê as avaliações reais dos clientes de um concorrente e ranqueia o que eles mais reclamam e pedem, com a frase de cada um. E quem quer criar um app ou sistema próprio pra vender ganha, se quiser, o pacote criar app: dez comandos, de `/app-estudar` a `/app-publicar`, mais a `/ler-avaliacoes` como etapa 2: onze etapas, do estudo de um app que já existe até o seu no ar com marca própria. Montar é grátis, mas gasta bastante do seu plano Claude; domínio, hospedagem paga, conta nas lojas de celular e taxa do INPI aparecem antes, com o valor, e só andam com o seu ok. O `/setup` oferece quando suas respostas falam em app, sistema ou SaaS.

Todo projeto também vem com a `/humanizar`: ela aponta o que soa robô num anúncio, post ou resposta de cliente e, quando você pede, reescreve sem mexer em preço, prazo, medida e marca, com um conferidor que reprova se algum número sumiu ou mudou. Grátis.

E com a `/pedir`, a porta de entrada de quem ainda não sabe pedir: pergunte "dá pra...?" ou "a IA consegue...?" e ela responde o que dá, o que falta ligar e se custa; escreva o pedido do seu jeito e ela devolve o pedido completo, com o antes e o depois. Grátis.

E com a `/diretoria`, a reunião antes da decisão cara: quando você vai gastar, contratar ou assinar, até quatro cadeiras (dinheiro, vendas, operação, regras) leem o seu projeto cada uma pelo seu ângulo, um olhar de fora procura o que todas deixaram passar, e você recebe uma resposta só, com a conta e o risco à vista. Cada reunião gasta de 10 a 20 conversas normais do seu plano e só roda com o seu sim.

E com o `/conselho`, a reunião de organização ou a técnica, conforme o assunto que você pede: na de organização, quatro papéis olham como as áreas e os processos do projeto se ligam (quem passa o quê pra quem, as ferramentas, o que depende só de você e o que quebra junto); na técnica, quatro olham como as skills, as rotinas, o uso da IA e os números estão montados. A IA arruma o que é seguro guardando uma cópia antes e te pergunta o resto; "volta o que o conselho mudou" desfaz. Num projeto, "confere os fatos do plano" abre hoje a página oficial das regras, dos preços e dos limites de que o plano depende, e "vistoria o código" lê o seu app antes de publicar, confere cada defeito grave e conserta. Na pasta-mãe, ele olha como os seus projetos se ligam. Só roda com o seu sim, depois do aviso de custo.

O kit também funciona com o Codex (CLI da OpenAI, login pela sua conta ChatGPT), e a estrutura de skills que ele monta segue o padrão aberto que outros agentes leem. O guia avançado em `docs/roadmap-avancado.md` explica a rota.

## Uma regra de ouro

Chave de API vai sempre num arquivo chamado `.env` na raiz da pasta certa. Ele já vem protegido e nunca sobe pro GitHub. Nunca cole chave dentro de outro arquivo ou na conversa: a IA abre esse arquivo com a linha pronta, e você só cola, salva e fecha. Senha de site também vai no `.env`: a IA lê de lá pra entrar no site por você e nunca mostra a senha na conversa, menos no Mercado Livre, onde o login é sempre seu, na janela. Captcha e código por SMS você resolve na tela.

---

Feito com a estrutura real de operação do criador do SabinOS.

## Direitos

© SabinOS. Todos os direitos reservados. Uso pessoal; proibida a revenda ou a
redistribuição, no todo ou em parte.
