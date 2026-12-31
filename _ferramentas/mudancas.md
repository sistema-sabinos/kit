# Mudanças que pedem conversa

> Este arquivo é lido pelo `/atualizar-sabinos`, nunca
> pelo aluno direto. O motor cuida de arquivo inteiro; aqui fica o que mexe num
> arquivo que é metade do kit e metade da pessoa (`AGENTS.md`, `settings.json`,
> `.gitignore`) ou que muda estrutura.

## Como usar (instrução pro agente)

1. Nunca abrir este arquivo inteiro. `node "<kit>/_ferramentas/atualizar-projeto.mjs" pendentes .`
   (o motor do kit, nunca a cópia em `.sabinos/`) imprime este "Como usar" e uma linha por
   entrada que falta decidir: fora do recibo (`.sabinos/instalado.json`, campo `mudancas`) e com
   o **Desde** depois da versão em que o projeto nasceu. `--id <id>` imprime a entrada inteira;
   entrada que já está no recibo só volta assim, se a pessoa pedir.
2. Projeto no formato antigo: sem `AGENTS.md` e com um `CLAUDE.md` que tem
   conteúdo próprio (mais que a linha `@AGENTS.md`). Parar antes de qualquer
   entrada que mexe no `AGENTS.md` e perguntar à pessoa se quer migrar: o
   conteúdo do `CLAUDE.md` vai pro `AGENTS.md` novo e o `CLAUDE.md` fica só com
   `@AGENTS.md`. Mostrar o antes e o depois dos dois arquivos e só migrar com o
   sim. Sem migração, as entradas de `AGENTS.md` ficam de fora desta vez.
3. Rodar o "Te afeta se" de cada entrada no projeto. Não afeta: some da lista.
   Depois de cada grupo de 3, rodar de novo o "Te afeta se" das que sobraram:
   uma entrada pode passar a valer depois que outra foi aplicada (a
   `regra-trava` depende da `trava-no-settings`).
4. Mostrar as que sobraram com as que protegem primeiro (backup, chave, trava de
   comando, memória que se perde) e o resto na ordem deste arquivo, **no máximo 3 por vez**, cada
   uma pela frase do **Pra você**. Esperar a pessoa dizer quais entram.
5. Pra cada uma aceita: mostrar o antes e o depois do trecho, aplicar com o sim,
   rodar o "Como testar" e registrar:
   `node .sabinos/atualizar-projeto.mjs registrar . <id> aplicada` (ou `recusada`).
6. Regra do `AGENTS.md` é achada pelo título em negrito, nunca pelo número. No
   arquivo, o número vem dentro do mesmo negrito, antes do título (`**10.
   Pesquisa mundial.**`): procurar o título com ou sem número na frente. Regra
   nova entra com o próximo número depois da última que o projeto tem; as regras
   que já existem não mudam de número.
7. `settings.json` se junta, nunca se substitui: acrescentar o que falta e manter
   tudo que a pessoa já tem. Fora disso, só sai o que o próprio kit tirou: o
   comando `settings` do motor tira sozinho as regras da lista `TIRADAS_DO_KIT`,
   letra por letra, e nenhuma entrada põe essas regras de volta. Conferir que
   continua JSON válido depois. Exceção: o bloco `Stop` do backup automático
   nunca entra por junção. Projeto sem `Stop` segue sem `Stop`; quem liga é a
   pessoa, e ligar troca a regra 5 do `AGENTS.md` pela do `_modelo/` no mesmo
   passo (desligar troca pela manual, entrada `regra5-com-stop`).
8. Cada entrada abre com **Desde** (a versão do kit em que ela chegou; `próxima` enquanto essa
   versão não saiu) e **Pra você** (a frase que se mostra à pessoa), antes do **O que é**.
   Entrada com **Saiu** no fim é histórico de recurso que saiu do kit: o `pendentes` não lista.

## aviso-backup-falhou

**Desde:** 3.5
**Pra você:** Se o backup no GitHub falhar, a IA te avisa logo na primeira resposta da conversa, pra você agir a tempo.
**O que é:** o `AGENTS.md` passa a mandar avisar, logo na primeira resposta, quando o backup automático no GitHub falhou.
**Por quê:** backup que falha calado é pior que nenhum, porque a pessoa para de se proteger achando que está coberta.
**Te afeta se:** o `AGENTS.md` do projeto não tem o texto `.backup-falhou`.
**Como aplicar:** na seção `## Gatilhos` do projeto, no fim da linha que começa com `- começo de conversa`, acrescentar a frase do `_modelo/AGENTS.md` do kit que começa com "Existe `.backup-falhou` na raiz" (até "e seguir."). Projeto ainda sem a seção `## Gatilhos` aplica antes a entrada `agents-md-mapa-tabela`, que traz essa linha já com o aviso.
**Como testar:** o `AGENTS.md` do projeto contém `.backup-falhou` uma vez só.

## regra-pesquisa-mundial

**Desde:** 3.5
**Pra você:** A IA pesquisa em qualquer idioma, principalmente inglês, e te entrega tudo em português, com respostas que vão além do que existe no Brasil.
**O que é:** regra de buscar em qualquer idioma, principalmente inglês, e entregar em português.
**Por quê:** conteúdo só em português limita a resposta ao que existe no Brasil.
**Te afeta se:** o `AGENTS.md` não tem uma regra com o título `Pesquisa mundial.` em negrito (com ou sem número na frente, como `**10. Pesquisa mundial.**`).
**Como aplicar:** copiar a regra "Pesquisa mundial" do `_modelo/AGENTS.md` do kit pro fim de "Regras de operação", com o próximo número.
**Como testar:** o título `Pesquisa mundial.` aparece uma vez, em negrito, no `AGENTS.md`.

## regra-camadas

**Desde:** 3.5
**Pra você:** Cada regra da sua IA fica guardada num lugar só e o arquivo de regras fica curto, então a IA presta mais atenção nelas.
**O que é:** regra de cada regra morar num lugar só (global, pasta-mãe ou projeto), com o arquivo de regra curto.
**Por quê:** regra copiada em várias pastas envelhece em todas menos na que foi arrumada, e arquivo de regra comprido faz o modelo prestar menos atenção.
**Te afeta se:** o `AGENTS.md` não tem uma regra com o título `Camadas de regra.` em negrito (com ou sem número na frente, como `**10. Camadas de regra.**`).
**Como aplicar:** copiar a regra "Camadas de regra" do `_modelo/AGENTS.md` do kit pro fim de "Regras de operação", com o próximo número. Se o projeto não tem o `/checar`, tirar a última frase ("O `/checar` mede isso.").
**Como testar:** o título `Camadas de regra.` aparece uma vez, em negrito, no `AGENTS.md`.

## trava-no-settings

**Desde:** 3.5
**Pra você:** Uma trava segura comandos que apagam seu trabalho ou o disco e, antes de apagar uma pasta, pergunta mostrando o que vai sumir.
**O que é:** liga a trava de comando destrutivo. Ela barra o Git que joga trabalho fora (`push --force`, `reset --hard`, `git clean`), o comando que apaga o disco e o comando escondido em código (`-EncodedCommand`). Antes de apagar pasta fora da pasta temporária, ela pergunta, mostrando o que vai sumir.
**Por quê:** um comando digitado errado apaga semanas de trabalho, e a trava para isso antes de rodar.
**Te afeta se:** o arquivo `.claude/hooks/barrar-perigoso.mjs` existe no projeto e o `.claude/settings.json` não cita `barrar-perigoso`.
**Como aplicar:** acrescentar no `settings.json`, dentro de `hooks`, o bloco `PreToolUse` igual ao do `_modelo/.claude/settings.json` do kit (matcher `Bash|PowerShell|Monitor`), sem mexer no resto.
**Como testar:** o `settings.json` é JSON válido (`node -e "JSON.parse(require('fs').readFileSync('.claude/settings.json','utf8'))"`) e `echo '{"tool_name":"Bash","tool_input":{"command":"ls"}}' | node .claude/hooks/barrar-perigoso.mjs` sai com código 0 (a trava roda e deixa passar comando inofensivo). Avisar que a trava vale a partir da próxima conversa.

## regra-trava

**Desde:** 3.5
**Pra você:** Quando uma trava barrar algo, a IA te diz qual foi e combina o próximo passo, sem tentar dar a volta nela.
**O que é:** regra que diz o que fazer quando uma trava barrar: dizer o nome da trava e da regra e decidir o próximo passo, sem procurar outro caminho pra mesma ação. Só na regra erro-interno do `barrar-perigoso`, em que a trava não conseguiu ler o comando, dá pra reescrever ele mais simples ou usar uma ferramenta equivalente, avisando.
**Por quê:** sem ela, o assistente tende a contornar a trava e fazer a mesma coisa por outra rota.
**Te afeta se:** a entrada `trava-no-settings` está aplicada (ou o `settings.json` já cita `barrar-perigoso`) e o `AGENTS.md` não tem uma regra com o título `Travas.` nem `Trava de comando destrutivo.` em negrito (com ou sem número na frente, como `**10. Travas.**`).
**Como aplicar:** copiar a regra "Travas" do `_modelo/AGENTS.md` do kit pro fim de "Regras de operação", com o próximo número.
**Como testar:** o título `Travas.` aparece uma vez, em negrito, no `AGENTS.md`.

## chave-protegida

**Desde:** 3.5
**Pra você:** Essa proteção foi aposentada numa versão nova do kit e não muda nada no seu projeto hoje.
**O que é:** o assistente passa a pedir licença antes de ler o arquivo de chaves (`.env`) e nunca lê a pasta `secrets/`.
**Por quê:** chave lida entra na conversa, e conversa pode ir parar em print, em log ou em outro lugar.
**Te afeta se:** nunca. Aposentada na 5.49: a `travas-soltas` tirou a licença antes de ler o `.env` e o bloqueio de leitura da pasta `secrets/`, que esta entrada punha.
**Como aplicar:** nada.
**Como testar:** nada.

## backup-com-aviso

**Desde:** 3.5
**Pra você:** Quando o backup automático não consegue subir pro GitHub, ele deixa um aviso guardado, e você fica sabendo da falha.
**O que é:** o backup automático passa a deixar um aviso (`.backup-falhou`) quando não consegue subir pro GitHub.
**Por quê:** hoje, quando o envio falha, ninguém fica sabendo.
**Te afeta se:** o `settings.json` tem hook `Stop` que roda `git push` direto na linha de comando, em vez de chamar o `.claude/hooks/auto-sync.mjs`.
**Como aplicar:** mostrar o `command` atual desse hook `Stop` e o do `_modelo/.claude/settings.json` do kit, lado a lado. Se o atual não tem nada além do padrão antigo do kit, trocar pelo do kit. Se tem algum pedaço que a pessoa acrescentou, perguntar antes e juntar os dois textos, mantendo o que é dela. Se a pessoa desligou o auto-sync (não tem `Stop`), não se aplica.
**Como testar:** JSON válido e, se o projeto tem `Stop`, o `command` dele cita `.claude/hooks/auto-sync.mjs`, e esse arquivo existe no projeto. (O aviso `.backup-falhou` hoje mora dentro do script, nunca na linha do `command`.)

## regra-bastao

**Desde:** 3.5
**Pra você:** Antes de continuar um assunto em conversa nova, a IA salva o ponto exato, e a conversa nova já sabe onde parou.
**O que é:** a regra de economia de conversa passa a mandar rodar o `/bastao` antes de continuar um assunto em conversa nova.
**Por quê:** sem ele, a conversa nova começa sem saber onde a anterior parou.
**Te afeta se:** o projeto tem `.claude/skills/bastao/` e a regra "Economia de conversa" do `AGENTS.md` não cita `/bastao`.
**Como aplicar:** acrescentar ao fim do parágrafo da regra "Economia de conversa" a frase "Quando o assunto continua em outra conversa, rodar o `/bastao` antes: ele salva o ponto exato pra retomada."
**Como testar:** `/bastao` aparece na regra "Economia de conversa".

## regra-licoes-pelo-atualizar

**Desde:** 3.5
**Pra você:** Ao fechar a sessão, a lição que se repetiu vira regra fixa, então o mesmo erro tem menos chance de voltar.
**O que é:** a regra do loop de lições passa a dizer quem transforma lição repetida em regra: o `/atualizar`, ao fechar a sessão.
**Por quê:** sem dono, a lição repetida fica só registrada e o erro volta.
**Te afeta se:** a regra "Loop de lições" do `AGENTS.md` não cita `/atualizar`.
**Como aplicar:** trocar a última frase da regra "Loop de lições" pela versão do `_modelo/AGENTS.md` do kit, mantendo qualquer frase que a pessoa tenha acrescentado.
**Como testar:** a regra "Loop de lições" cita `/atualizar`.

## criacao-de-skills

**Desde:** 3.5
**Pra você:** Quando a IA cria uma habilidade nova, ela mostra o plano antes e testa com um caso real, pra não nascer torta.
**O que é:** a seção "Criação de skills" ganha três passos: mostrar o plano antes de criar, delegar a skill feita do zero pra `skill-creator` e testar com um caso real.
**Por quê:** skill criada sem plano e sem teste costuma nascer torta e só aparecer quebrada no uso.
**Te afeta se:** o `AGENTS.md` do projeto ainda tem a seção `## Criação de skills` e ela não cita `skill-creator`.
**Como aplicar:** essa seção saiu do `AGENTS.md` na entrada `agents-enxuto` e hoje mora no `.claude/detalhe-regras.md`, que chega pelo motor. Se a `agents-enxuto` também está na lista, aplicar só ela: a seção sai e esta entrada some na volta do passo 3. Se a pessoa recusou a `agents-enxuto`, mostrar lado a lado a seção do projeto e a seção "Criação de skills" do `.claude/detalhe-regras.md` do kit, e aplicar a do kit mantendo os passos que a pessoa escreveu e que o kit não tem. O caminho da biblioteca de templates segue a entrada `caminho-da-biblioteca`.
**Como testar:** o `AGENTS.md` do projeto não tem mais a seção `## Criação de skills`, ou ela cita `skill-creator` e continua com todos os passos próprios da pessoa.

## caminho-da-biblioteca

**Desde:** 3.5
**Pra você:** Seu projeto passa a usar a biblioteca de modelos da pasta principal, que é a que as atualizações mantêm sempre nova.
**O que é:** o `AGENTS.md` passa a apontar pra biblioteca de templates da pasta-mãe, e deixa de usar uma cópia dentro do projeto.
**Por quê:** a cópia local para no tempo, e a da pasta-mãe é a que a atualização mantém nova.
**Te afeta se:** o `AGENTS.md` cita `templates/skills/` num caminho que não resolve a partir do projeto, ou o projeto tem uma pasta `templates/` própria.
**Como aplicar:** achar a pasta-mãe (a pasta com `_modelo/AGENTS.md` dentro, normalmente a de cima ou uma ao lado) e trocar cada menção a `templates/` no `AGENTS.md` pelo caminho relativo que resolve (ex.: `../_modelo/templates/` ou `../SabinOS-Sistema/_modelo/templates/`). A pasta `templates/` própria do projeto só sai com aprovação nominal da pessoa, e antes conferir se ela tem algum arquivo que não existe na biblioteca da pasta-mãe (esse fica).
**Como testar:** todo caminho de `templates/` citado no `AGENTS.md` existe no disco.

## ponte-codex-fora-do-git

**Desde:** 3.5
**Pra você:** O backup no GitHub deixa de guardar uma segunda cópia das suas habilidades que ficava desatualizada, sem apagar nada do seu computador.
**O que é:** a ponte `.agents/` (que deixa o Codex enxergar as skills) sai do GitHub.
**Por quê:** ela aponta pra `.claude/skills`; guardada no git, vira uma segunda cópia de todas as skills que envelhece.
**Te afeta se:** `git ls-files .agents` lista algum arquivo, ou o `.gitignore` não tem `.agents/`.
**Como aplicar:** acrescentar `.agents/` ao `.gitignore` e rodar `git rm -r --cached .agents`, que tira do controle do git sem apagar nada do disco. Dizer isso à pessoa com essas palavras antes.
**Como testar:** `git ls-files .agents` não lista nada e a pasta `.agents/skills` continua no disco.

## oferta-mercado-livre

**Desde:** 3.6
**Pra você:** Se você vende no Mercado Livre ou outro marketplace, a IA oferece um pacote que vai da pesquisa de produto ao anúncio publicado.
**O que é:** oferece o pacote de marketplace (treze comandos, do "posso vender isso?" ao anúncio publicado e à conta auditada) pra quem vende em marketplace.
**Por quê:** quem vende no Mercado Livre refaz na mão, todo produto, pesquisa, preço, anúncio e auditoria que o pacote faz.
**Te afeta se:** o `_contexto/empresa.md` cita marketplace, Mercado Livre, Shopee, Amazon ou Magalu, e o projeto não tem `.claude/skills/mercado-livre/`.
**Como aplicar:** dizer em uma frase o que o pacote faz e perguntar se entra. Com o sim, refazer o plano do Passo 3 com `--componentes mercado-livre` (somado a qualquer outro componente já escolhido) e aplicar. Depois, a entrada `estrutura-mercado-livre` passa a valer.
**Como testar:** `.claude/skills/mercado-livre/SKILL.md` e `.claude/agents/ml-publicador.md` existem no projeto.

## estrutura-mercado-livre

**Desde:** 3.6
**Pra você:** Seus anúncios ganham lugar certo no projeto e o login da sua conta do Mercado Livre fica fora do backup no GitHub.
**O que é:** registra no projeto as pastas que o pacote de marketplace cria e protege o login do Chrome dedicado.
**Por quê:** sem a linha no `AGENTS.md`, o assistente não sabe onde mora cada anúncio; sem a linha no `.gitignore`, o backup sobe o login da sua conta do Mercado Livre pro GitHub.
**Te afeta se:** o projeto tem `.claude/skills/mercado-livre/` e o `.gitignore` não tem `dados/chrome-perfil/`, ou a seção "Estrutura de pastas" do `AGENTS.md` não cita `anuncios/`.
**Como aplicar:** acrescentar ao `.gitignore` as duas linhas do `_modelo/.gitignore` do kit que começam em "# Perfil do Chrome dedicado"; e, na seção "Estrutura de pastas" do `AGENTS.md`, a linha abaixo:

```
- pacote Mercado Livre: `fornecedores/`, `anuncios/`, `dados/pipeline/`, `relatorios/` e `_contexto/mercado-livre.md`, criados pela `/mercado-livre` na primeira vez
```

Se `dados/chrome-perfil/` já estiver no git (`git ls-files dados/chrome-perfil`), rodar `git rm -r --cached dados/chrome-perfil`, que tira do git sem apagar do disco, dizendo isso à pessoa antes.
**Como testar:** `git check-ignore dados/chrome-perfil/x` imprime o caminho, e `anuncios/` aparece uma vez no `AGENTS.md`.

## estilo-por-categoria

**Desde:** 3.9
**Pra você:** Cada categoria de produto ganha seu estilo de foto, e a IA escolhe as cores e o clima das imagens do anúncio por ela.
**O que é:** o guia de marca ganha a seção "Estilo por categoria", que diz qual estilo de foto (Limpo, Colorido ou Natural) cada categoria de produto usa.
**Por quê:** a `/gerar-imagens` lê essa seção pra escolher as cores e o clima das fotos do anúncio; sem ela, todas saem no estilo Limpo.
**Te afeta se:** nunca; substituída pela `estilo-do-anuncio` (4.9).
**Como aplicar:** copiar do `_modelo/marca/design-guide.md` do kit a seção `## Estilo por categoria` inteira (do título até o `---` que vem antes de `## O que NUNCA fazer`) e colar no `marca/design-guide.md` do projeto logo antes de `## O que NUNCA fazer`, sem mexer no resto do guia. Guia sem essa seção "O que NUNCA fazer": colar no fim.
**Como testar:** `## Estilo por categoria` aparece uma vez no `marca/design-guide.md` e vem antes de `## O que NUNCA fazer`.

## permissao-escrita-ml

**Desde:** 3.11
**Pra você:** Sem Bling, a IA cria seu anúncio direto no Mercado Livre, já pausado, e confere com você se o aplicativo tem permissão pra isso.
**O que é:** o `/publicar-marketplace` passa a criar o anúncio direto no Mercado Livre, já pausado, quando você não usa Bling.
**Por quê:** pra isso o aplicativo do Mercado Livre que você criou no `/conectar` precisa de permissão de leitura e escrita; com só leitura, a auditoria funciona e a publicação volta erro de permissão.
**Te afeta se:** `node .claude/skills/conectar/scripts/chave.mjs tem ML_CLIENT_ID` responde `tem` e o projeto tem `.claude/skills/publicar-marketplace/scripts/publicar-ml.mjs`.
**Como aplicar:** abrir com a pessoa o portal de desenvolvedor do Mercado Livre, no aplicativo dela, e conferir na tela que a permissão é de leitura e escrita; se for só leitura, trocar e autorizar a conta de novo com o `autorizar.mjs --ml --url`, como no `/conectar`.
**Como testar:** o `publicar-ml.mjs --montar` de um anúncio auditado termina sem erro de permissão (a validação do Mercado Livre é uma escrita que não cria nada).

## video

**Desde:** 4.1
**Pra você:** Você faz vídeo do produto sem filmar e edita o que gravou pelo sistema, sempre com aviso de custo antes de gastar.
**O que é:** três skills novas de vídeo: `/configurar-video` (instala o motor de vídeo uma vez, medindo a máquina), `/video-produto` (vídeo do produto sem filmar, a partir das perguntas e opiniões do concorrente) e `/editar-video` (edita o vídeo que você gravou, com fundo verde ou no seu cenário). O teto padrão de gasto (`limite_gasto_usd`) passou de US$ 2 pra US$ 4.
**Por quê:** vídeo é o que mais move venda e perfil, e agora sai pelo sistema com aviso de custo antes de qualquer gasto.
**Te afeta se:** você quer fazer vídeo de produto ou editar vídeo gravado. O teto novo vale pra quem não escreveu `limite_gasto_usd` no `_contexto/mercado-livre.md`.
**Como aplicar:** `/atualizar-sabinos` traz as skills; depois rode `/configurar-video` uma vez (uns 4 GB livres na instalação, uns 3 GB depois). Música e efeito sonoro não vêm no kit: cada pessoa baixa os seus, e o `/editar-video` mostra onde colocar.
**Como testar:** `/configurar-video` termina com um vídeo de teste de uns 8 segundos com legenda.

## pacote-midia-social

**Desde:** 4.1
**Pra você:** Você monta a pauta da semana com a IA, agenda posts no Instagram, TikTok e YouTube e vê o resultado de cada post no Instagram.
**O que é:** pacote novo de redes sociais, com seis comandos: `/midia-social` (configura e mostra o estado), `/pauta` (posts da semana com roteiro), `/decupar-referencia` (ficha de vídeo que funcionou), `/publicar-social` (agenda no Instagram, TikTok e YouTube pelo Buffer), `/auditar-instagram` (raio-x da conta e resultado de cada post) e `/gerenciar-youtube` (canal pela API).
**Por quê:** levar pro aluno o fluxo de redes sociais que roda na operação do criador do SabinOS, com perfil da loja como padrão e marca pessoal como opção.
**Te afeta se:** o projeto vende ou quer vender e quer postar nas redes; pacote opcional, nada muda pra quem não instalar.
**Como aplicar:** oferecer o pacote como no bloco "Mídia social" de `../.claude/skills/setup/referencias/pacote-midia-social.md`; se a pessoa quiser, copiar as seis pastas e rodar `/midia-social`.
**Como testar:** `/midia-social` cria `_contexto/midia-social.md` e as pastas; com uma pasta em `producao/` que tenha `final/` e `post.md`, o `publicar-social.mjs <pasta> --quando "<data hora>"` mostra o plano sem agendar nada.

## aprender-curso

**Desde:** 4.1
**Pra você:** Um curso em vídeo que você assistiu vira consulta pro dia a dia, com a IA citando a aula e o minuto da explicação.
**O que é:** comando novo `/aprender-curso`: o sistema estuda um curso em vídeo (playlist do YouTube ou vídeos no computador) e vira seu mentor no assunto, citando aula e minuto e conferindo na internet o que pode ter mudado. Vem junto com o `/assistir-video` e o `/transcribe`, que ele usa.
**Por quê:** curso que você assistiu vira consulta pro dia a dia, aplicada ao seu negócio, em vez de ficar esquecido.
**Te afeta se:** o projeto não tem `.claude/skills/aprender-curso/`.
**Como aplicar:** copiar do kit as pastas `aprender-curso`, `assistir-video` e `transcribe` (as que faltarem) pra `.claude/skills/` do projeto, sem os arquivos `.test.mjs`.
**Como testar:** `node .claude/skills/aprender-curso/scripts/listar-aulas.mjs "<link de uma playlist>"` lista as aulas na ordem, sem gastar nada.

## um-projeto-por-pasta

**Desde:** 4.1
**Pra você:** Quando você começa um projeto sem relação com o negócio, a IA sugere uma pasta própria pra memória e regras não se misturarem.
**O que é:** o `AGENTS.md` ganha a regra "Um projeto por pasta": quando você começa ali um projeto sem relação com aquele negócio, o sistema recomenda criar uma pasta própria e avisa pra abrir ela no VS Code.
**Por quê:** dois projetos na mesma pasta misturam memória e regras, e o sistema passa a errar nos dois.
**Te afeta se:** o `AGENTS.md` do projeto não tem o título `Um projeto por pasta`.
**Como aplicar:** copiar do `_modelo/AGENTS.md` do kit o parágrafo da regra "Um projeto por pasta" pro fim da seção "Regras de operação" do projeto, com o próximo número livre (item 6 do "Como usar" deste arquivo).
**Como testar:** o `AGENTS.md` do projeto contém `Um projeto por pasta` uma vez só.

## bastao-oferecer

**Desde:** 4.1
**Pra você:** Quando o assunto segue em outra conversa, a IA te oferece salvar o ponto e só faz isso se você pedir.
**O que é:** a regra "Economia de conversa" do `AGENTS.md` passa a mandar oferecer o bastão quando o assunto continua em outra conversa, em vez de rodar ele sozinho.
**Por quê:** a própria skill do bastão diz que nunca roda sem você pedir; as duas regras brigavam.
**Te afeta se:** a regra "Economia de conversa" do `AGENTS.md` do projeto diz "rodar o" bastão "antes".
**Como aplicar:** nessa frase, trocar "rodar o `/bastao` antes" por "oferecer o `/bastao`".
**Como testar:** a regra "Economia de conversa" diz "oferecer o `/bastao`".

## voz-de-teste-no-backup

**Desde:** 4.1
**Pra você:** O teste rápido de vídeo passa a funcionar também quando você baixa o projeto do backup em outro computador.
**O que é:** o `.gitignore` do projeto ganha uma exceção pra voz de teste do `/configurar-video`, que é arquivo do kit e ficava fora do backup por ser `.wav`.
**Por quê:** num clone em outro computador, o teste rápido do vídeo quebrava por falta desse arquivo.
**Te afeta se:** o projeto tem `.claude/skills/configurar-video/` e o `.gitignore` não tem `!.claude/skills/configurar-video/referencias/teste-voz.wav`.
**Como aplicar:** acrescentar essa linha logo abaixo da linha `*.m4a` do `.gitignore`.
**Como testar:** `git check-ignore .claude/skills/configurar-video/referencias/teste-voz.wav` não imprime nada.

## carrossel-na-producao

**Desde:** 4.2
**Pra você:** Carrossel pronto já fica salvo no lugar certo pra agendar no Instagram, sem você precisar mover arquivo na mão.
**O que é:** o modelo de carrossel passa a salvar cada post em `producao/<data>-<assunto>/`, com os slides em `final/` e a legenda num `post.md`, o formato que a `/publicar-social` agenda. Antes ia pra `conteudo/carrosseis/`, onde o agendamento não acha. Também deixou de mandar rodar o `/setup` de dentro do projeto e de citar preço fixo de gerador de imagem.
**Por quê:** carrossel pronto que não dá pra agendar obriga a pessoa a mover arquivo na mão.
**Te afeta se:** o projeto tem `.claude/skills/carrossel/SKILL.md` e ele cita `conteudo/carrosseis`.
**Como aplicar:** essa skill foi adaptada ao negócio quando entrou, então não se substitui inteira. Mostrar à pessoa as seções "Onde o post mora" e de custo do modelo novo (`../_modelo/.claude/skills/carrossel/SKILL.md` na pasta-mãe) e, com o sim, trocar só essas partes na skill dela, mantendo o tom, as cores e os exemplos que ela já tinha.
**Como testar:** a skill do projeto cita `producao/` e `post.md` e não cita mais `conteudo/carrosseis`.

## gitignore-fechado

**Desde:** 4.3
**Pra você:** Só arquivo de tipo liberado, como texto, planilha, imagem e PDF, vai pro backup no GitHub; chave e vídeo pesado ficam de fora.
**O que é:** o `.gitignore` do projeto passa a ser fechado por padrão: só o tipo liberado (texto, planilha, imagem, PDF, script) vai pro backup no GitHub, e o resto fica de fora.
**Por quê:** a lista antiga só bloqueava o que alguém lembrou de bloquear, então uma chave, um vídeo pesado ou um arquivo de outra pessoa podia subir sem ninguém ver.
**Te afeta se:** a primeira linha do `.gitignore` do projeto que não é comentário nem vazia não é `*`, ou a linha logo depois dela não é `!*/`.
**Como aplicar:** mostrar o `.gitignore` atual e o `_modelo/.gitignore` do kit, lado a lado. Trocar pelo do kit, mantendo no fim as linhas que a pessoa acrescentou por conta própria (por exemplo as de pasta do projeto). Depois rodar `git ls-files -ci --exclude-standard`, que lista o que já está no backup e agora ficaria de fora. Se aparecer `.env` ou arquivo de chave, avisar: tirar o arquivo do backup não apaga o histórico do GitHub, a chave vazou e precisa ser trocada no serviço (gerar uma nova, guardar no `.env`, apagar a velha), e ajudar a pessoa a fazer isso. Tirar do backup (`git rm --cached`, com `-r` pra pasta) só o que for segredo ou arquivo pesado, nunca a lista inteira.
**Como testar:** `git check-ignore -v .env .origem` bloqueia os dois, e `git status --ignored` não mostra nada do trabalho da pessoa ignorado por engano.

## memoria-registro

**Desde:** 4.3
**Pra você:** O que você decidiu e fez fica guardado com data e motivo, e os avisos dos robôs viram recados que a IA lê.
**O que é:** nasce a pasta `_memoria/` (`decisoes.md`, `diario/`, `recados/`, `arquivo/`). As "Decisões recentes" do `agora.md` vão pro `decisoes.md` com a data. Cada linha de `robos/avisos-pendentes.md` vira um recado em `_memoria/recados/`.
**Por quê:** o que foi decidido e feito ficava só no `agora.md`, que se reescreve a cada sessão, e o aviso de robô ficava num arquivo que ninguém abria. Com `_memoria/` o sistema lembra o que foi feito e por quê.
**Te afeta se:** o projeto não tem `_memoria/decisoes.md` (vale também sem "Decisões recentes" e sem avisos, porque ele precisa nascer com o cabeçalho).
**Como aplicar:** criar `_memoria/` com `decisoes.md` (cabeçalho do `_modelo/_memoria/decisoes.md` na pasta-mãe) e as pastas `diario/`, `recados/` e `arquivo/`. Decisões: cada linha da seção "Decisões recentes" vira `- AAAA-MM-DD, dono: <decisão>. Por quê: <motivo>.` no `decisoes.md`, com a data que tinha. Linha sem motivo entra com `Por quê: não registrado.`; linha sem data entra com a data do último commit que mexeu no `agora.md` (`git log -1 --format=%cs -- _contexto/agora.md`) e a nota `(data aproximada)` no fim. Depois a seção sai do `agora.md`. Avisos de robô: cada linha `- [AAAA-MM-DD HH:MM] <robo>: <texto>` de `robos/avisos-pendentes.md` vira o arquivo `_memoria/recados/AAAA-MM-DD-robo-<robo>-aviso-HHMM.md` com `de: robo-<robo>` (o `<robo>` do nome do arquivo e do `de:` sai normalizado como o `origemDoRobo` do `avisar.mjs` faz: minúscula, sem acento, o que não for letra ou número vira hífen), `quando: AAAA-MM-DD HH:MM`, `precisa de ação: sim`, uma linha em branco e o texto inteiro (o ` / ` que o formato velho usava no lugar de quebra de linha volta a ser quebra). Dois avisos no mesmo minuto: o segundo ganha `-2`, o terceiro `-3`. Depois de converter todas as linhas, apagar `robos/avisos-pendentes.md`, com o sim da pessoa. Atualização parcial: se no `/atualizar-sabinos` a pessoa ficou com a versão dela do `/iniciar` ou do `/atualizar` ("fica a sua"), antes desta mudança juntar na versão dela o item 2 do `/iniciar` novo (ler `_memoria/recados/`) e o Passo 3 do `/atualizar` novo (decisão no `decisoes.md`, sem higiene de 30 dias); senão o aviso do robô some de vista e decisão volta pro `agora.md`. Criar também `_contexto/automacoes.md` e `_contexto/infra.md` a partir do `_modelo/` do kit quando faltarem (a entrada `agents-md-mapa-tabela` passa a apontar pra eles). Cada receita em `robos/*.mjs` ganha uma linha no `automacoes.md`, no formato do molde: `| <nome> | <o que confere> | este computador | <quando> | robo-<nome> | aviso no Telegram ou recado em _memoria/recados/ |`, com `<nome>` o nome do arquivo sem `.mjs`. Pasta `robos/` que ficou vazia pode sair, com o sim. Ao fechar a atualização, a anotação do que mudou vai pro diário de hoje em `_memoria/diario/`, nunca pro `agora.md`.
**Como testar:** `_memoria/decisoes.md`, `_contexto/automacoes.md` e `_contexto/infra.md` existem, cada `robos/*.mjs` tem linha `robo-<nome>` no `automacoes.md`, o `agora.md` não tem "Decisões recentes" e `robos/avisos-pendentes.md` não existe mais (ou continua lá porque a pessoa recusou apagar, com todas as linhas já convertidas em recado).

## agents-md-mapa-tabela

**Desde:** 4.3
**Pra você:** A IA passa a saber onde guardar cada decisão, fato ou recado, e a memória do seu projeto deixa de ficar espalhada.
**O que é:** o `AGENTS.md` do projeto ganha mapa, tabela de destinos, gatilhos, recall e rotinas, que dizem onde cada coisa mora e quando ler `_memoria/`.
**Por quê:** sem a tabela, cada sessão decide de novo onde guardar uma decisão, um fato ou um recado, e a memória espalha.
**Te afeta se:** o `AGENTS.md` do projeto não tem o título `## Tabela de destinos`.
**Como aplicar:** o texto do aluno (a abertura e as pastas próprias) fica; as três seções velhas saem porque Gatilhos e Tabela tomam o lugar delas. Mostrar à pessoa o antes e o depois de cada passo. Pôr o título `## Sobre este negócio` acima do parágrafo de abertura que o projeto já tem (o texto dele fica igual; o projeto 4.2 não tem o título). Apagar as seções velhas "Início de conversa", "Fluxo de trabalho" e "Aprender e atualizar contexto", porque Gatilhos e Tabela de destinos tomam o lugar delas. Na "Estrutura de pastas", deixar só as pastas próprias do negócio (as base, `_contexto/`, `dados/`, `tarefas.md` e `marca/`, estão no Mapa). Copiar do `_modelo/AGENTS.md` (na pasta-mãe) as seções `## Mapa`, `## Tabela de destinos`, `## Gatilhos`, `## Recall` e `## Rotinas`. As regras de operação que ele já tem (regra se acha pelo título, item 6 do "Como usar") ficam como estão; as seções de compatibilidade com outros agentes e de criação de skills, se o projeto ainda tem, ficam pra entrada `agents-enxuto`, que as tira.
**Como testar:** o `AGENTS.md` do projeto tem uma vez cada os seis títulos fixos (`## Sobre este negócio`, `## Mapa`, `## Tabela de destinos`, `## Gatilhos`, `## Recall`, `## Rotinas`), o parágrafo de abertura continua com o texto dele e as três seções velhas não existem mais.

## auto-sync-equipe

**Desde:** 4.3
**Pra você:** Com dois computadores no mesmo projeto, o backup junta o trabalho dos dois e, se houver choque, para e te avisa sem perder texto.
**O que é:** o backup automático passa a ser um script em Node (`.claude/hooks/auto-sync.mjs`) que manda primeiro, assina o commit com o nome da máquina (`.origem`) e, se o outro lado mudou o mesmo trecho, para e deixa um recado em vez de perder texto.
**Por quê:** com dois computadores no mesmo projeto, o envio antigo simplesmente falhava no segundo push e deixava só a marca `.backup-falhou`; o novo puxa quando o envio é recusado e, se der conflito, para com um recado que o /syncar resolve junto com a pessoa.
**Te afeta se:** o hook `Stop` do `.claude/settings.json` ainda usa `bash -c`, ou o projeto não tem `.origem`, ou não tem `.gitattributes`.
**Como aplicar:** `_contexto/automacoes.md` e `_contexto/infra.md` nascem na `memoria-registro`; se ainda faltar algum, criar a partir do `_modelo/` do kit. O `.claude/hooks/auto-sync.mjs` chega pelo atualizador junto do núcleo. No `.claude/settings.json`, trocar o `command` do `Stop` pelo `node "${CLAUDE_PROJECT_DIR}/.claude/hooks/auto-sync.mjs"`, juntando ao que já está lá, nunca substituindo o arquivo (mostrar o antes e o depois do `Stop`). Perguntar se é só a pessoa ou se tem equipe e, em caso de equipe, qual o nome curto desta máquina; gravar em `.origem` (uma palavra, minúscula, letras sem acento, números ou hífen). Sozinha, a origem é `dono`. Se `git check-ignore .origem` falhar (projeto que manteve o `.gitignore` da 4.2), acrescentar ao `.gitignore` do projeto as linhas `.origem` e `.backup-falhou` antes de criar o `.origem`. Se `git check-ignore -q _memoria/recados/x-auto-sync-parado.md` falhar, acrescentar a linha `_memoria/recados/*-auto-sync-parado.md` (o recado de envio parado é desta máquina e não viaja). Auto-sync recusado continua recusado: nesse caso aplicar só o `.origem` (e a linha dele no `.gitignore`), sem acrescentar o hook `Stop`. Copiar o `.gitattributes` do `_modelo/` do kit (faz o diário e as decisões juntarem as duas versões sozinhos quando dois computadores escrevem ao mesmo tempo); se o `.gitignore` do projeto é o fechado e não tem `!.gitattributes`, acrescentar essa linha logo abaixo de `!.gitignore`. Em equipe, registrar em `_contexto/ferramentas.md` a linha `| Equipe e máquinas | dono (este computador), <nomes> | <AAAA-MM-DD> | cada computador tem o .origem com o próprio nome; o /syncar grava no computador novo |`.
**Como testar:** `git check-ignore .origem` imprime `.origem`; `git check-attr merge _memoria/decisoes.md` responde `union`; `settings.json` é JSON válido e, se o projeto tem `Stop`, ele cita `auto-sync.mjs`; fazer uma edição, rodar o hook uma vez à mão e ver o commit `auto-sync <origem>: ...` chegar ao GitHub.

## skills-faxina-compartilhar-segunda-opiniao

**Desde:** 4.3
**Pra você:** Três comandos novos: faxina mensal da memória do projeto, compartilhar pasta com cliente sem levar senha, e revisão antes de você dar o ok.
**O que é:** três comandos novos em todo projeto. `/faxina` confere uma vez por mês se a memória do projeto apodreceu (diário e decisão velhos pra arquivar, senha ou CPF fora do `.env`, arquivo que nenhuma regra cita, decisões que brigam, "onde paramos" que não bate com o diário, robô sem sinal, fato do negócio guardado só na memória do assistente, arquivo fora do backup); só relata e mexe com o sim. `/compartilhar` prepara uma pasta de cliente ou sócio pra ir pro GitHub dela, sem senha e sem levar o projeto inteiro. `/segunda-opiniao` passa todo pedido de ok por um revisor que não viu a conversa.
**Por quê:** memória que apodrece calada, pasta que sai sem senha e sem o projeto, e furo que quem montou a proposta não vê.
**Te afeta se:** o projeto não tem `.claude/skills/faxina/`, `.claude/skills/compartilhar/` ou `.claude/skills/segunda-opiniao/`.
**Como aplicar:** as três chegam pelo motor do `/atualizar-sabinos` junto do núcleo, sem pergunta nova; esta entrada só confere que as três pastas existem e apresenta os três comandos à pessoa, uma frase cada. A `/faxina` só rende depois que o projeto tem `_memoria/` (entrada `memoria-registro`).
**Como testar:** `/faxina` no projeto mostra um relatório curto (projeto em dia rende duas linhas); `/segunda-opiniao` antes de qualquer pedido de ok mostra a linha "Segunda opinião: ...".

## auto-sync-segura

**Desde:** 4.4
**Pra você:** O backup segura arquivo com cara de chave e arquivo gigante, então sua chave não vai parar no GitHub por acidente.
**O que é:** antes de mandar pro GitHub, o backup automático segura o arquivo que tem cara de chave (sk-, token do GitHub, chave da AWS, chave privada) ou passa de 50 MB, manda o resto e deixa um recado dizendo o que ficou e como resolver. Sem internet ele espera um dia antes de avisar, e login recusado ganha aviso próprio.
**Por quê:** chave colada num texto ia pro GitHub segundos depois, e um arquivo grande no histórico travava todo envio seguinte pra sempre.
**Te afeta se:** `git check-ignore -q _memoria/recados/x-auto-sync-segurou.md` falha no projeto.
**Como aplicar:** o `.claude/hooks/auto-sync.mjs` novo chega pelo atualizador junto do núcleo. No `.gitignore` do projeto, acrescentar a linha `_memoria/recados/*-auto-sync-segurou.md` logo abaixo da `_memoria/recados/*-auto-sync-parado.md` (sem ela, no fim da lista de bloqueio): o recado fala de arquivo deste computador e não viaja.
**Como testar:** `git check-ignore _memoria/recados/x-auto-sync-segurou.md` imprime o caminho.

## voz-da-marca

**Desde:** 4.4
**Pra você:** Anúncio, post e proposta pro seu cliente passam a sair na voz da sua marca, separada do jeito simples como a IA conversa com você.
**O que é:** a marca passa a ter duas metades: o visual (`marca/design-guide.md`) e a voz (`marca/tom-de-voz.md`), que é como o sistema escreve no lugar da pessoa pro cliente dela. O jeito de falar com a pessoa no chat continua no `preferencias.md`, e os dois deixam de se misturar.
**Por quê:** o tom do chat (simples, "como pra uma criança") vazava pra anúncio, post e proposta, e nenhum texto que sai pro cliente era relido contra a marca antes de entregar.
**Te afeta se:** o projeto não tem `marca/tom-de-voz.md`.
**Como aplicar:** copiar o `marca/tom-de-voz.md` do `_modelo/` do kit e fazer à pessoa as três perguntas da "Voz da marca" de `../.claude/skills/setup/referencias/conversa.md` numa mensagem só; sem resposta, o arquivo fica com os campos em branco. No `AGENTS.md` do projeto, achando cada trecho pelo texto: a linha "a marca" do Mapa fica igual à do `_modelo/AGENTS.md` do kit (o visual, a voz em `marca/tom-de-voz.md`, e a regra da pasta de projeto com `marca/` própria); no Mapa, trocar `jeito de trabalhar e de escrever` por `jeito de trabalhar e de falar com a pessoa`; na Tabela de destinos, trocar `visual → a marca` por `visual ou jeito de falar com o cliente → a marca` e `correção de jeito →` por `correção de jeito no chat →`; em "Criação de skills", se o projeto ainda tem essa seção no `AGENTS.md` (sem ela, a frase já chega no `.claude/detalhe-regras.md` pelo motor), logo depois da frase que manda calibrar com o `empresa.md` e o `preferencias.md`, acrescentar `, e com a voz da marca se a skill escreve pro cliente`; nos Gatilhos, trocar `tarefa visual, também a marca` por `tarefa visual ou texto pro cliente, também a marca` e acrescentar, antes do gatilho da pasta de projeto, `- vai entregar texto que sai pro cliente (anúncio, post, email, proposta) → reler contra a voz da marca antes`; e o texto da regra **Tom e escrita** passa a ser o da regra de mesmo título do `_modelo/AGENTS.md` do kit. Mostrar o antes e o depois.
**Como testar:** `marca/tom-de-voz.md` existe e o `AGENTS.md` do projeto cita `tom-de-voz.md` e "reler contra a voz da marca".

## ferramentas-sete-assuntos

**Desde:** 4.4
**Pra você:** A IA passa a saber, em assuntos como mensagem com cliente, email, agenda e dinheiro, o que já está ligado e o que falta.
**O que é:** o `ferramentas.md` passa a ter uma linha pra cada um dos sete assuntos de todo negócio (mensagem com cliente, tarefa e prazo, email, agenda, dinheiro entrando e saindo, ficha do cliente, reunião), com `não ligada` ou `só você` quando o sistema ainda não alcança.
**Por quê:** o arquivo só listava o que já estava ligado, então o sistema não sabia o que existia e faltava ligar, e o "antes de dizer não consigo, ler o `ferramentas.md`" não achava nada.
**Te afeta se:** o `_contexto/ferramentas.md` do projeto não tem o título `## Os sete assuntos de todo negócio`.
**Como aplicar:** copiar do `_modelo/_contexto/ferramentas.md` do kit o texto de abertura (as duas definições de Status e Observação) e a seção dos sete assuntos, mantendo todas as linhas que a tabela do projeto já tem. Perguntar à pessoa, numa mensagem só, o que ela usa hoje pra cada assunto que ainda não tem linha ("pode responder 'nada', é resposta") e acrescentar uma linha pra cada um: `só você` pro que ela usa e o sistema não alcança, `não ligada` pro que não tem. Nada se liga aqui.
**Como testar:** o `ferramentas.md` tem o título dos sete assuntos e a tabela tem linha pra cada um deles, sem perder nenhuma linha antiga.

## memoria-regras-finas

**Desde:** 4.4
**Pra você:** Na memória do projeto, data sai sempre com dia, mês e ano, pendência só some com motivo e tarefa automática não mexe no seu trabalho.
**O que é:** regras curtas que seguram a memória: data sempre absoluta, pendência que só sai com motivo, o que entra e o que não entra nas decisões, erro dito em linguagem de gente, e o contrato completo do que um robô pode escrever sozinho.
**Por quê:** "semana passada" perde o sentido em uma semana, pendência que some calada vira esquecimento, decisão misturada com tarefa feita esconde o porquê, e robô rodando de madrugada não pode mexer em trabalho de ninguém nem criar memória que ninguém viu.
**Te afeta se:** o `AGENTS.md` do projeto não tem o texto `data sempre absoluta` (sem diferenciar maiúscula).
**Como aplicar:** no `AGENTS.md` do projeto, achando cada trecho pelo texto: no parágrafo de abertura da Tabela de destinos, acrescentar no fim as duas frases do `_modelo/AGENTS.md` do kit que começam com "Data sempre absoluta" e "Pasta que falta"; nos Gatilhos, acrescentar o gatilho que começa com "deu erro" antes do de encerramento; em Rotinas, trocar as frases sobre mudança em `_contexto/` e sobre recado tratado pelas do `_modelo/AGENTS.md` do kit (arquivo de trabalho que a rotina não criou vira recado, entregável novo ela cria e avisa, sessão sem gente na frente nunca grava sozinha em `_contexto/`, decisões ou memória do assistente, recado tratado apaga ou vai pro diário). No `_memoria/decisoes.md`, acrescentar ao cabeçalho a linha que começa com "O que entra", do `_modelo/_memoria/decisoes.md` do kit. No `_contexto/agora.md`, se a seção "Pendências" ainda tem o texto de exemplo entre colchetes, trocar pelo do kit; se já tem pendência de verdade, não mexer. Mostrar o antes e o depois.
**Como testar:** o `AGENTS.md` do projeto tem "Data sempre absoluta", "deu erro" e "nunca grava sozinha"; o cabeçalho do `decisoes.md` tem "O que entra".

## chave-de-rede-social

**Desde:** 4.5
**Pra você:** O backup agora reconhece chave de Instagram, Meta, Google e Mercado Livre e segura o arquivo antes de ele subir pro GitHub.
**O que é:** o backup automático, a `/faxina`, o `/compartilhar` e o `/checar` passam a reconhecer a mesma lista de cara de chave, agora com token da Meta, do Instagram, do Google, do Telegram, do Slack, do Stripe e do Mercado Livre, mais sequência longa logo depois de "token", "chave" ou "senha". Também olham dentro do `.env.example`, que sobe pro GitHub, e o backup passa a ler texto de qualquer tamanho até 50 MB.
**Por quê:** num teste com uma loja inventada, o token do Instagram colado numa nota foi pro GitHub sem nenhum aviso: a lista antiga só conhecia chave de OpenAI, GitHub e AWS. Resposta de API salva em `dados/` também carrega o token no link da próxima página.
**Te afeta se:** o `.claude/hooks/auto-sync.mjs` do projeto não contém a palavra `conferirPreparados` (hook antigo). Nunca testar rodando o hook antigo: ele não conhece o `--conferir` e faria o backup de verdade.
**Como aplicar:** o `.claude/hooks/auto-sync.mjs`, o script da `/faxina` e o do `/compartilhar` novos chegam pelo atualizador junto do núcleo. Depois de aplicar, rodar `node .claude/skills/faxina/scripts/faxina.mjs` e olhar a lista `segredos`: arquivo que já estava no backup e agora aparece ali tem a chave no histórico do GitHub, então a chave tem que ser trocada no serviço (gerar uma nova, gravar no `.env`, apagar a velha). Explicar isso em uma frase por arquivo.
**Como testar:** `node .claude/hooks/auto-sync.mjs --conferir` imprime `[]` (ou a lista do que está preparado com cara de chave) e não cria commit.

## atualizador-fora-do-backup

**Desde:** 4.5
**Pra você:** Os arquivos internos do atualizador ficam só no seu computador, e o GitHub guarda apenas qual versão do SabinOS você tem instalada.
**O que é:** a pasta `.sabinos/`, onde o atualizador guarda a cópia de segurança e o próprio motor, passa a ficar fora do backup, menos o recibo `instalado.json`, que diz qual versão está instalada.
**Por quê:** o motor e o `.gitignore` interno subiam pro GitHub a cada atualização sem servir pra nada fora deste computador, e a `/faxina` achava que a pasta inteira estava fora.
**Te afeta se:** `git check-ignore -q .sabinos/atualizar-projeto.mjs` falha no projeto.
**Como aplicar:** no `.gitignore` do projeto, logo acima da linha `# ponte pro Codex, criada em tempo de uso` (sem ela, no fim da lista de bloqueio), acrescentar três linhas: `# atualizador do kit: copia de seguranca e motor valem so neste computador; o recibo sobe`, `.sabinos/*` e `!.sabinos/instalado.json`. Se `git ls-files .sabinos` lista mais que o `instalado.json`, tirar os outros do backup com `git rm --cached <arquivo>` (o arquivo continua no disco).
**Como testar:** `git check-ignore .sabinos/atualizar-projeto.mjs` imprime o caminho e `git check-ignore .sabinos/instalado.json` não imprime nada.

## segunda-opiniao-na-dose

**Desde:** 4.5
**Pra você:** A revisão extra só entra antes de gastar, publicar, enviar, apagar ou mexer nas pastas, ou quando você pede, e a conversa fica mais rápida.
**O que é:** a segunda opinião deixa de rodar antes de todo ok. Ela entra sozinha antes do ok do que gasta dinheiro, publica, envia pra fora, apaga ou muda a estrutura de pastas e skills, e quando a pessoa pede ("revisa", "se autoverifica"); o resto segue sem revisão. O `/iniciar` e o `/atualizar` param de reler o que já chegou no começo da conversa.
**Por quê:** cada revisão com revisor separado custou perto de 100 mil tokens e um minuto e meio de espera num teste, e um dia comum tinha 18 pedidos de ok. Reler o `AGENTS.md` e os arquivos do começo de conversa custava mais de 4 mil tokens por sessão sem trazer nada novo.
**Te afeta se:** o `AGENTS.md` do projeto tem, nos Gatilhos, a linha que começa com "- vai pedir o ok da pessoa".
**Como aplicar:** a skill `segunda-opiniao`, o `/iniciar` e o `/atualizar` novos chegam pelo atualizador junto do núcleo. No `AGENTS.md` do projeto, na seção Gatilhos, trocar a linha inteira que começa com "- vai pedir o ok da pessoa" pela linha de mesmo assunto do `_modelo/AGENTS.md` do kit (a que começa com "- vai pedir o ok de algo que gasta"). Mostrar o antes e o depois.
**Como testar:** o `AGENTS.md` do projeto contém "vai pedir o ok de algo que gasta" e não contém mais "vai pedir o ok da pessoa".

## memoria-na-hora

**Desde:** 4.5
**Pra você:** Decisões e contatos de fornecedor são gravados na hora, e o que você decidiu não se perde se a conversa cair.
**O que é:** decisão e fato do negócio passam a ser gravados na hora, como o diário, em vez de esperar o fim da sessão; fornecedor ou contato com telefone, email ou preço ganha ficha em `_contexto/pessoas/` já na primeira vez; e cliente, encomenda grande ou campanha que vai durar ganha pasta própria pela rota leve do `/novo-projeto`.
**Por quê:** num teste com uma loja inventada, sessão que caísse antes do `/atualizar` perdia a decisão do dia; o fornecedor com telefone e preço ficou preso numa linha de diário que a `/faxina` arquivaria em 90 dias; e nada no projeto dizia como nasce a pasta de um cliente.
**Te afeta se:** a Tabela de destinos do `AGENTS.md` do projeto não tem a frase "decisão e fato do negócio vão na hora".
**Como aplicar:** no `AGENTS.md` do projeto, seção Tabela de destinos, achando cada trecho pelo texto: na primeira frase, trocar "Diário e `licoes.md` vão na hora;" por "Diário, `licoes.md`, decisão e fato do negócio vão na hora (sessão que cai antes do fim não perde o que se decidiu);"; trocar a linha "contato que aparece pela segunda vez →" por "contato com telefone, email ou preço, ou que aparece pela segunda vez →" (o destino continua igual); e logo abaixo da linha "trabalho de projeto → a pasta dele", acrescentar "- cliente, encomenda grande ou campanha que vai durar → pasta própria, pela rota leve de `../.claude/skills/novo-projeto/referencias/rota-leve.md`". O `/atualizar` novo chega pelo atualizador. Mostrar o antes e o depois.
**Como testar:** o `AGENTS.md` do projeto contém "decisão e fato do negócio vão na hora", "contato com telefone, email ou preço" e "pela rota leve".

## contatos-e-prazo

**Desde:** 4.4
**Pra você:** Fornecedor e parceiro que voltam ganham ficha própria, pra você não repetir quem são, e campanha temporária fica separada das prioridades de sempre.
**O que é:** fornecedor, parceiro e outro contato que volta ganham ficha própria em `_contexto/pessoas/`, o `estrategia.md` ganha a seção "Contexto com prazo" (o que pesa por um tempo e depois some) e o `infra.md` ganha email da empresa, loja e "quem acessa como".
**Por quê:** contato que aparece toda semana no diário e não tem ficha faz a pessoa repetir quem ele é; campanha ou regra temporária misturada com a prioridade de fundo nunca sai; e email e loja não tinham lugar.
**Te afeta se:** o `AGENTS.md` do projeto não tem o texto `pessoas/`.
**Como aplicar:** no `AGENTS.md` do projeto, acrescentar a linha do Mapa que começa com "contato que volta" logo depois da linha do `infra.md`, e a linha da Tabela de destinos que começa com "contato que aparece pela segunda vez" logo depois da de hospedagem, as duas copiadas do `_modelo/AGENTS.md` do kit. Criar a pasta `_contexto/pessoas/` com um `.gitkeep` dentro, como no `_modelo/` do kit. No `estrategia.md` e no `infra.md`, acrescentar as seções que faltam, copiadas do `_modelo/_contexto/` do kit, sem mexer no que a pessoa já escreveu.
**Como testar:** o `AGENTS.md` do projeto cita `pessoas/` no Mapa e na Tabela; o `estrategia.md` tem "Contexto com prazo".

## triagem-vira-atendimento

**Desde:** 4.6
**Pra você:** O atendimento no WhatsApp só responde preço e prazo pela sua tabela de catálogo, então a IA não inventa preço de cabeça.
**O que é:** a triagem de WhatsApp que o `/mapear` promovia de um template virou o `/atendimento`, do pacote de loja, que só responde preço e prazo pela tabela `dados/catalogo.csv` e confere o rascunho por script antes de mostrar.
**Por quê:** na triagem antiga a tabela de preços era opcional, então o preço podia sair de cabeça; o template saiu da biblioteca pra não ficarem duas rotas pro mesmo trabalho.
**Te afeta se:** o projeto tem a pasta `.claude/skills/triagem-atendimento/` e ainda não tem a `.claude/skills/atendimento/`.
**Como aplicar:** oferecer o componente `loja` (que o atualizador já lista entre os que o projeto não tem) dizendo que ele substitui a triagem. Com o sim, instalar o componente, levar pro `/atendimento` o que a pessoa adaptou na triagem dela (tom, regra de política, respostas prontas), e só então mover a pasta `.claude/skills/triagem-atendimento/` pra `_contexto/arquivo/triagem-atendimento/`. O `dados/respostas-padrao.md` fica onde está, o `/atendimento` usa o mesmo arquivo. Sem o sim, nada muda.
**Como testar:** existe `.claude/skills/atendimento/SKILL.md` e não existe `.claude/skills/triagem-atendimento/`.

## equipe-se-apresenta

**Desde:** 4.8
**Pra você:** Em equipe, cada computador se identifica logo no começo da conversa, e o diário e o backup não misturam o trabalho de duas máquinas.
**O que é:** computador da equipe que ainda não tem o `.origem` pergunta, logo na primeira resposta da conversa, qual nome da linha "Equipe e máquinas" ele é e grava o `.origem` antes de escrever no diário; e o Mapa passa a dar o nome do diário de quem não é o `dono`.
**Por quê:** a regra só estava no `/iniciar`, e conversa que começava sem ele escrevia o diário e fazia o backup assinados como `dono`, misturando o trabalho de duas máquinas.
**Te afeta se:** o `_contexto/ferramentas.md` do projeto tem a linha "Equipe e máquinas" e a linha de começo de conversa do `AGENTS.md` ainda não fala do `.origem`.
**Como aplicar:** no `AGENTS.md` do projeto, achando cada trecho pelo texto: na seção Gatilhos, no fim da linha que começa com "começo de conversa", acrescentar a frase que começa com "Sem `.origem` na raiz", copiada da mesma linha do `_modelo/AGENTS.md` do kit; e na seção Mapa, na linha "o que foi feito em cada dia (o diário)", acrescentar depois do caminho "(`AAAA-MM-DD-<origem>.md` quando o `.origem` não é `dono`)". O `/iniciar` novo chega pelo atualizador. Mostrar o antes e o depois.
**Como testar:** a linha de começo de conversa do `AGENTS.md` do projeto contém `.origem` e "Equipe e máquinas"; a linha do diário no Mapa contém `AAAA-MM-DD-<origem>.md`.

## pasta-secrets-protegida

**Desde:** 4.8
**Pra você:** As chaves que algumas ferramentas guardam em pastas de segredo ficam fora do backup e não vão mais parar no GitHub sem você saber.
**O que é:** as pastas `.secrets/` (onde algumas skills de fora guardam chave) e `secrets/` passam a ficar fora do backup.
**Por quê:** o `.gitignore` não conhecia nenhuma das duas, e o `!*.json` liberava o arquivo de chave, então uma chave gravada em `.secrets/` ou `secrets/` subia pro GitHub no backup automático seguinte, sem aviso.
**Te afeta se:** `git check-ignore -q .secrets/x.json` ou `git check-ignore -q secrets/x.json` falha no projeto.
**Como aplicar:** no `.gitignore` do projeto, acrescentar as linhas `.secrets/` e `secrets/` logo abaixo de `!.env.example` (sem ela, no fim da lista de bloqueio). Depois rodar `git ls-files -ci --exclude-standard`, que lista tudo o que está no backup e agora fica de fora, em qualquer pasta (uma `.secrets/` dentro de skill também): se listar algum arquivo dentro de `.secrets/` ou `secrets/`, as linhas novas sozinhas não bastam, porque o backup automático continua levando o que já está no backup. Com o sim da pessoa, tirar com `git rm --cached <caminho>` só esses arquivos, um por um como a lista mostrou (o arquivo continua no disco; o resto da lista fica como está) e avisar que a chave ficou no histórico do GitHub e precisa ser trocada no serviço (gerar uma nova, guardar no `.env`, apagar a velha), como na `gitignore-fechado`.
**Como testar:** `git check-ignore .secrets/x.json secrets/x.json` imprime os dois caminhos e `git ls-files -ci --exclude-standard` não lista nenhum arquivo dentro de `.secrets/` ou `secrets/`.

## estilo-do-anuncio

**Desde:** 4.9
**Pra você:** As fotos do seu anúncio ganham cores e letras que combinam com a categoria do produto no Mercado Livre, sem depender do visual da loja.
**O que é:** o estilo das fotos do anúncio (Limpo, Colorido ou Natural, cada um com cores e letras próprias) passa a sair da categoria do produto, numa linha por categoria no bloco `estilo-anuncio` do `_contexto/mercado-livre.md`. O guia da marca deixa de mandar nas fotos do anúncio e a pergunta dele sai da entrevista da `/mercado-livre`.
**Por quê:** a foto de anúncio segue a cara da categoria no marketplace, sem cor, letra ou logo da loja. A seção antiga no guia da marca sumia em pasta com `marca/` própria, passava de um projeto pro outro junto com o guia e era reescrita pelo carrossel.
**Te afeta se:** o projeto tem `.claude/skills/gerar-imagens/` e: o `_contexto/mercado-livre.md` não tem o bloco `estilo-anuncio`, ou algum `design-guide.md` do backup (`git ls-files '*design-guide.md'`) tem a seção `## Estilo por categoria`. Projeto sem essa skill fica como está: a seção velha no guia não atrapalha, porque nada a lê.
**Como aplicar:** acrescentar no fim do `_contexto/mercado-livre.md` o bloco `estilo-anuncio`, com a frase que o explica, copiado do `.claude/skills/mercado-livre/referencias/configuracao-exemplo.md` novo; se o bloco `estilo-anuncio` já existe, as linhas novas entram dentro dele, nunca um segundo bloco (com dois, o `estilo.mjs` para e pede pra juntar). Cada linha da seção velha `## Estilo por categoria` vira uma linha `<categoria>: <estilo>` no bloco, com a categoria como a pessoa escreveu (o `estilo.mjs` acerta acento e maiúscula) e só o nome do estilo; a linha **Padrão** e a cor da marca não vão. Categoria que já tem linha no bloco não ganha outra: se o estilo do guia é o mesmo, fica a do bloco; se diverge, mostrar as duas e a pessoa escolhe qual fica. Mostrar o antes e o depois; com o sim, gravar o bloco, tirar a seção do guia (do título até o `---` dela) e apagar a linha `guia_de_marca` do bloco `mercado-livre` e a explicação dela na lista abaixo do bloco. Peças e fotos já prontas ficam como estão.
**Como testar:** `node .claude/skills/gerar-imagens/scripts/estilo.mjs --slug <um slug de dados/pipeline/>` sai 0, ou sai 2 nomeando a categoria; e nenhum arquivo do `git ls-files '*design-guide.md'` tem `## Estilo por categoria`.

## fontes-do-anuncio-no-backup

**Desde:** 4.9
**Pra você:** As letras das fotos do anúncio passam a ir pro backup, então as peças com texto funcionam também em outro computador.
**O que é:** o `.gitignore` do projeto ganha uma exceção pras letras das fotos do anúncio (Manrope, Fredoka e Lora, em `.claude/skills/gerar-imagens/scripts/fontes/`), que são arquivo do kit e ficavam fora do backup por serem `.ttf`.
**Por quê:** num clone em outro computador, a peça com texto pararia por falta da letra.
**Te afeta se:** o projeto tem `.claude/skills/gerar-imagens/scripts/fontes/` e `git check-ignore .claude/skills/gerar-imagens/scripts/fontes/Manrope.ttf` imprime o caminho.
**Como aplicar:** acrescentar a linha `!.claude/skills/gerar-imagens/scripts/fontes/*.ttf` logo abaixo da linha `!.claude/skills/video-produto/scripts/fontes/*.ttf` do `.gitignore` (sem ela, no fim das exceções do kit, antes do bloqueio de propósito).
**Como testar:** `git check-ignore .claude/skills/gerar-imagens/scripts/fontes/Manrope.ttf` não imprime nada.

## regra-pedido-vago

**Desde:** 5.0
**Pra você:** Quando você pede algo meio solto, a IA completa com o que já sabe do seu negócio, confirma e só pergunta o que falta.
**O que é:** a regra "Pedido amplo ou ambíguo" do `AGENTS.md` vira "Pedido vago: completar, confirmar, perguntar por último": o sistema completa o pedido com o que já sabe do seu negócio, confirma em uma linha, espera o seu sim pra começar e só pergunta o que falta, com opções de clicar. "Só faz" desliga as perguntas até o fim da conversa, e a entrega fecha com "da próxima vez, pode pedir assim", dica que você desliga dizendo "para com as dicas".
**Por quê:** pergunta aberta ("qual produto, público, tom?") trava quem ainda não sabe como pedir, e a dúvida voltava pro suporte.
**Te afeta se:** o `AGENTS.md` do projeto não tem `Pedido vago: completar, confirmar, perguntar por último`.
**Como aplicar:** achar pelo título a regra `Pedido amplo ou ambíguo` (item 6 do "Como usar" deste arquivo) e trocar o parágrafo dela pelo parágrafo da regra "Pedido vago" do `_modelo/AGENTS.md` do kit, mantendo o número que ela tem no projeto e qualquer frase que a pessoa tenha acrescentado. Sem essa regra no projeto, a nova entra no fim das Regras de operação com o próximo número livre. Mostrar o antes e o depois.
**Como testar:** o `AGENTS.md` do projeto contém `Pedido vago: completar, confirmar, perguntar por último` uma vez só e não contém `Pedido amplo ou ambíguo`.

## gatilho-da-pra

**Desde:** 5.0
**Pra você:** Quando você pergunta se a IA consegue algo, ela confere o que já tem e responde sim, em parte ou não, dizendo o que falta.
**O que é:** quando você pergunta "dá pra..." ou "a IA consegue...", o sistema olha antes o que já está ligado e as skills do projeto, responde sim, em parte ou não, diz o que falta ligar e se custa, e fecha mostrando como pedir.
**Por quê:** a resposta vinha como "depende" ou como um "não tenho acesso" que não era verdade, e a pessoa desistia.
**Te afeta se:** o `AGENTS.md` do projeto tem `Pedido vago:` e a seção Gatilhos não tem `a IA consegue`.
**Como aplicar:** na seção Gatilhos, trocar a linha que começa com `- vai dizer "não consigo"` pela linha que começa com `- "dá pra"` do `_modelo/AGENTS.md` do kit; sem a linha velha, a nova entra logo depois da linha que começa com `- "por quê"`. Mostrar o antes e o depois.
**Como testar:** a seção Gatilhos tem `a IA consegue` uma vez só e nenhuma linha dela começa com `- vai dizer "não consigo"`.

## fecho-desconfianca

**Desde:** 5.0
**Pra você:** Texto que vai pro seu cliente chega com até duas linhas dizendo o que a IA supôs e o que você confere antes de usar.
**O que é:** texto que sai pro seu cliente (anúncio, post, email, proposta) passa a vir com até duas linhas no fim: o que o sistema supôs e o que você confere antes de usar.
**Por quê:** entrega com cara de pronta faz a pessoa conferir menos, e o erro chega no cliente.
**Te afeta se:** a seção Gatilhos do `AGENTS.md` do projeto tem a linha que começa com `- vai entregar texto que sai pro cliente` e ela não tem `o que conferir antes de usar`.
**Como aplicar:** no fim dessa linha, logo depois de "reler contra a voz da marca antes", acrescentar " e fechar com o que supus e o que conferir antes de usar, em até 2 linhas". Mostrar o antes e o depois.
**Como testar:** a linha de texto pro cliente contém `o que conferir antes de usar`.

## skill-ler-avaliacoes

**Desde:** 5.1
**Pra você:** Você cola as avaliações dos clientes do concorrente e a IA mostra o que mais reclamam e pedem, com a frase original e o link.
**O que é:** comando novo nas skills base, `/ler-avaliacoes`: lê as avaliações reais dos clientes de um concorrente (coladas à mão da página do Mercado Livre, Amazon, Shopee, Reclame Aqui ou loja de app, ou do bruto da espionagem quando ele traz avaliações) e ranqueia o que eles mais reclamam, o que pedem e o que ninguém resolve, com a frase literal e o link de cada um.
**Por quê:** a reclamação do cliente do concorrente é o diferencial mais barato que existe, pra anúncio de marketplace e pra quem quer criar um app melhor que o que já existe.
**Te afeta se:** o projeto não tem `.claude/skills/ler-avaliacoes/`.
**Como aplicar:** a pasta chega pelo motor do `/atualizar-sabinos` junto do núcleo, sem pergunta nova; esta entrada só confere que ela existe e apresenta o comando à pessoa em uma frase.
**Como testar:** colar umas 30 avaliações de um produto concorrente (com o link da página), rodar a `/ler-avaliacoes` e conferir que cada citação do relatório aparece igual no que foi colado.

## skill-humanizar

**Desde:** 5.3
**Pra você:** A IA aponta ou arruma o que soa robô no seu texto, sem mexer em preço, prazo, número ou medida.
**O que é:** comando novo nas skills base, `/humanizar`: confere um texto e aponta o que soa robô, por categoria, ou arruma o texto quando você pede, com número, preço, prazo, medida e marca intocados e uma trava que reprova se algum deles sumiu ou apareceu.
**Por quê:** anúncio, post e resposta de cliente com cara de IA perdem confiança, e o pedido "sem cara de IA" nunca dizia o que era isso; reescrever sem trava ainda arriscava trocar um preço ou inventar um prazo.
**Te afeta se:** o projeto não tem `.claude/skills/humanizar/`.
**Como aplicar:** a pasta chega pelo motor do `/atualizar-sabinos` junto do núcleo, sem pergunta nova; esta entrada só confere que ela existe e apresenta o comando à pessoa em uma frase.
**Como testar:** `node .claude/skills/humanizar/scripts/varrer.mjs` num texto com "Espero ter ajudado!" aponta o fecho de robô.
**Crédito:** ideias de conorbronsdon/avoid-ai-writing, epoko77-ai/im-not-ai, miqdadbadjuber/anti-slop, alirezarezvani/claude-skills, blader/humanizer, mackswendhell/humanizer-pt-br e fabricioctelles/skills; nenhum trecho copiado.

## preferencias-sem-robo

**Desde:** 5.3
**Pra você:** A IA deixa de usar frases de robô e de inventar número, depoimento, garantia ou prazo: o que falta fica marcado pra você preencher.
**O que é:** o `_contexto/preferencias.md` passa a proibir também o fecho de robô ("espero ter ajudado"), o gerundismo ("vou estar enviando") e número, depoimento, garantia ou prazo inventado, que vira [PREENCHER].
**Por quê:** são as marcas de texto de IA que mais aparecem em mensagem de cliente e anúncio, e o número inventado é o pior defeito, porque parece verdade.
**Te afeta se:** o `_contexto/preferencias.md` do projeto não tem `fecho de robô`.
**Como aplicar:** na lista de proibições, no fim da linha que começa com `- Primeira pessoa robótica de IA`, acrescentar ` e fecho de robô ("espero ter ajudado", "qualquer dúvida estou à disposição")`; logo depois dela, acrescentar as linhas `- Gerundismo ("vou estar enviando"): dizer "envio"` e `- Número, depoimento, garantia ou prazo inventado sobre produto, cliente ou resultado: o que falta vira [PREENCHER]`. Sem a linha da primeira pessoa, as três entram no fim da lista. Mostrar o antes e o depois.
**Como testar:** o `_contexto/preferencias.md` contém `fecho de robô`, `Gerundismo` e `[PREENCHER]`.

## pode-ir-com-risco

**Desde:** 5.3
**Pra você:** Antes de pedir sua autorização, a IA mostra em duas linhas o que vai acontecer, o risco e como desfazer quando dá.
**O que é:** antes de pedir o "pode ir", o sistema mostra em duas linhas o que vai acontecer e o risco, e como desfazer quando tem volta.
**Por quê:** o "pode ir" dado sem saber o risco vira carimbo; duas linhas bastam pra pessoa decidir de verdade.
**Te afeta se:** o `AGENTS.md` do projeto tem a regra **Gate humano** e ela não tem `o risco`.
**Como aplicar:** na regra **Gate humano**, trocar a frase `Preparar, mostrar e esperar o "pode ir".` por `Antes do "pode ir", mostrar em duas linhas o que vai acontecer e o risco (e como desfazer, só quando tem volta). Depois esperar o "pode ir".`; sem essa frase, acrescentar a nova no fim da regra. Mostrar o antes e o depois.
**Como testar:** a regra **Gate humano** do `AGENTS.md` contém `o que vai acontecer e o risco`.

## pacote-criar-app

**Desde:** 5.1
**Pra você:** Se quiser criar seu próprio app pra vender, você encontra um caminho pronto em etapas, com custo avisado antes e a lei brasileira considerada.
**O que é:** pacote novo pra criar um app ou SaaS próprio, com dez comandos na ordem que se segue: `/app-estudar`, `/app-planejar`, `/app-visual`, `/app-construir`, `/app-servidor`, `/app-testar`, `/app-comparar`, `/app-marca`, `/app-lancar` e `/app-publicar` (a `/ler-avaliacoes`, base, entra entre o estudo e o plano como etapa 2: onze etapas no total).
**Por quê:** quem um dia quiser construir um sistema ou app pra vender já encontra o caminho pronto, do estudo de um app de referência até o seu no ar com marca própria, com custo avisado antes e a lei brasileira (INPI, LGPD, CDC) no meio do caminho.
**Te afeta se:** o projeto quer criar um app, sistema ou SaaS; pacote opcional, nada muda pra quem não instalar.
**Como aplicar:** oferecer o pacote como no bloco "Criar app" de `../.claude/skills/setup/referencias/pacote-criar-app.md`; se a pessoa quiser, copiar as dez pastas, aplicar a entrada `gitignore-criar-app` e rodar `/app-estudar`.
**Como testar:** `node .claude/skills/app-comparar/scripts/paridade.mjs .claude/skills/app-estudar/funcoes.csv` mostra o placar do modelo de funções sem erro.

## gitignore-criar-app

**Desde:** 5.1
**Pra você:** Se você criou um app, o backup ignora os arquivos temporários e guarda o ícone, as letras e as mudanças do banco de dados.
**O que é:** o backup do projeto passa a deixar de fora o lixo de build e de teste do app (`.next/`, `.vercel/`, `.wrangler/`, `test-results/`, `playwright-report/`) e a levar o ícone, a fonte e as mudanças de banco dele (`.ico`, `.woff2` e `.sql` dentro de `app/codigo/`).
**Por quê:** o código do app mora em `app/codigo/`, dentro do projeto, pra ir pro backup junto; sem isso, a pasta de build subiria inteira, e o ícone e as mudanças de banco ficariam de fora sem aviso.
**Te afeta se:** o projeto instalou o pacote criar app.
**Como aplicar:** no `.gitignore` do projeto, logo depois da linha `build/`, acrescentar `.next/`, `.vercel/`, `.wrangler/`, `test-results/` e `playwright-report/`, uma por linha; e no bloco de exceções por caminho, `!app/codigo/**/*.ico`, `!app/codigo/**/*.woff2` e `!app/codigo/**/*.sql`. Mostrar o antes e o depois.
**Como testar:** `git check-ignore -v app/codigo/.next/x` aponta a linha nova, e `git check-ignore app/codigo/src/app/favicon.ico` volta vazio.

## gitignore-fontes-curso

**Desde:** 5.5
**Pra você:** O material bruto dos cursos que a IA estuda, como apostila paga e PDF grande, fica só no seu computador e não vai pro GitHub.
**O que é:** o backup do projeto passa a deixar de fora o material bruto dos cursos estudados pelo `/aprender-curso` (`inteligencia/cursos/<nome>/fontes/`: legenda, transcrição, texto do Gemini e o PDF da apostila). O resumo das aulas, o `mentor.md` e o `curso.md` continuam subindo.
**Por quê:** o `/aprender-curso` agora lê apostila, ebook e livro em PDF. Material pago não pode ir pro GitHub, e PDF acima de 100 MB derruba o backup.
**Te afeta se:** o projeto tem a pasta `.claude/skills/aprender-curso/`.
**Como aplicar:** no `.gitignore` do projeto, no fim do bloco "Bloqueio de proposito", acrescentar as linhas `# material de curso (inclusive apostila paga e PDF grande) fica so neste computador;`, `# o resumo em aulas/ e o mentor.md sobem` e `**/inteligencia/cursos/*/fontes/`. Mostrar o antes e o depois. Depois rodar, na raiz do projeto (o padrão vale a partir da pasta atual), `git -C "$(git rev-parse --show-toplevel)" ls-files ":(glob)**/inteligencia/cursos/*/fontes/**"` (pega também curso em subpasta, como `clientes/<cliente>/`): se listar arquivo, dizer à pessoa que ele já está no GitHub e continua subindo até sair do índice, e só tirar com o sim dela (`git rm -r --cached` na pasta `fontes/` de cada curso, também da raiz, porque os caminhos que o `ls-files` listou partem dela, que apaga do backup daqui pra frente e mantém o arquivo no computador).
**Como testar:** `git check-ignore -v inteligencia/cursos/x/fontes/apostila.pdf` aponta a linha nova, e `git check-ignore inteligencia/cursos/x/mentor.md` volta vazio.

## skill-pedir

**Desde:** 5.6
**Pra você:** Pergunte se a IA consegue fazer algo no seu negócio e receba a resposta direta, os primeiros passos e o pedido já bem escrito.
**O que é:** comando novo nas skills base, `/pedir`: responde se a IA consegue fazer algo no seu negócio (dá, dá em parte ou não dá, o que falta ligar e se custa, com 2 ou 3 primeiros passos pra escolher) e transforma pedido vago em pedido completo, mostrando o antes e o depois e perguntando "faço agora?". Vem com um cardápio de 6 exemplos de pedido de quem vende em marketplace.
**Por quê:** quem ainda não sabe pedir travava no "dá pra?" e no pedido pela metade, e a dúvida voltava pro suporte; vendo o pedido bem escrito toda vez, a pessoa aprende sem aula.
**Te afeta se:** o projeto não tem `.claude/skills/pedir/`.
**Como aplicar:** a pasta chega pelo motor do `/atualizar-sabinos` junto do núcleo, sem pergunta nova; esta entrada só confere que ela existe e apresenta o comando à pessoa em uma frase.
**Como testar:** perguntar "a IA consegue ver minhas vendas?": a resposta diz dá, dá em parte ou não dá, oferece os primeiros passos com opção e fecha com "da próxima vez, pode pedir assim".

## gatilho-pedir

**Desde:** 5.6
**Pra você:** Quando você pergunta se a IA consegue fazer algo, ela já responde com os primeiros passos e exemplos de pedido pra escolher.
**O que é:** o "dá pra..." e o "a IA consegue..." passam a ser atendidos pela `/pedir`; num projeto sem ela, o sistema segue respondendo como antes.
**Por quê:** a `/pedir` traz os primeiros passos com opção e o cardápio de exemplos, que a linha do `AGENTS.md` sozinha não dava.
**Te afeta se:** a seção Gatilhos do `AGENTS.md` do projeto tem a linha com `a IA consegue` e ela não tem `` skill `/pedir`; sem ela no projeto ``.
**Como aplicar:** nessa linha, trocar "→ `ferramentas.md` e as skills" por "→ skill `/pedir`; sem ela no projeto, `ferramentas.md` e as skills". Mostrar o antes e o depois.
**Como testar:** a seção Gatilhos tem `a IA consegue` uma vez só e essa linha contém `` skill `/pedir`; sem ela no projeto ``.

## agents-enxuto

**Desde:** 5.7
**Pra você:** As instruções que a IA lê em toda conversa ficaram mais curtas, então cada conversa gasta menos e o detalhe aparece só quando precisa.
**O que é:** o `AGENTS.md` do projeto fica mais curto. O formato do recado, o detalhe das rotinas, a seção Criação de skills, a nota do Codex e o texto inteiro de algumas regras passam pro `.claude/detalhe-regras.md`, que o kit atualiza e o `AGENTS.md` manda ler antes de escrever recado, rotina ou skill. A regra Auto-sync passa a lembrar o `/syncar` uma vez quando o backup ainda não está ligado, e a regra Camadas de regra diz que as regras repetidas do global ficam de propósito.
**Por quê:** o `AGENTS.md` entra em toda conversa; formato e detalhe que só servem pra uma tarefa encareciam todas, e o `/checar` mandava cortar regra que veio do kit.
**Te afeta se:** o `AGENTS.md` do projeto não cita `.claude/detalhe-regras.md`.
**Como aplicar:** o `.claude/detalhe-regras.md` chega pelo motor do `/atualizar-sabinos` junto do núcleo. No `AGENTS.md` do projeto, achando cada trecho pelo texto e mostrando o antes e o depois: (1) no fim do Mapa, acrescentar a linha que começa com `- formato de recado, rotina, criar skill, Codex` do `_modelo/AGENTS.md` do kit; (2) nos Gatilhos, logo depois da linha que começa com `- antes de tarefa`, acrescentar a linha que começa com `- vai escrever recado, rotina ou skill`; (3) trocar pelo texto do `_modelo/AGENTS.md` do kit o parágrafo que começa com `Diário:` (fim da Tabela de destinos), o parágrafo de `## Rotinas` e as regras **Auto-sync**, **Camadas de regra** e **Um projeto por pasta** que o projeto tiver, cada regra achada pelo título e com o número que ela já tem no projeto; na **Camadas de regra** nova, a lista das regras que se repetem leva o número que **Economia de conversa**, **Verificação ao vivo**, **Gate humano**, **Pesquisa mundial** e **Chave no `.env`** têm no projeto, e a que ele não tiver fica fora da lista; a regra **Auto-sync** reescrita pelo `/setup` porque a pessoa recusou o backup automático fica como está; (4) as seções `## Compatibilidade com outros agentes` e `## Criação de skills` saem, e no lugar entra a seção `## Codex` do `_modelo/AGENTS.md` do kit. O resto do arquivo fica como está.
**Como testar:** o `AGENTS.md` do projeto cita `.claude/detalhe-regras.md`, o arquivo `.claude/detalhe-regras.md` existe, a regra **Camadas de regra** contém `não cortar` e não existe mais a seção `## Criação de skills`.

## pendencias-de-fora

**Desde:** 5.7
**Pra você:** As pendências guardam só o que espera alguém de fora, e suas tarefas ficam numa lista só, sem repetir nada em dois lugares.
**O que é:** as Pendências do `agora.md` passam a guardar só o que espera alguém de fora (fornecedor, cliente, contador, plataforma); o que você mesmo ou o sistema vai fazer vai pro `tarefas.md`.
**Por quê:** as duas listas guardavam a mesma coisa, e a tarefa anotada numa era esquecida na outra.
**Te afeta se:** a Tabela de destinos do `AGENTS.md` do projeto não tem `esperando alguém de fora`.
**Como aplicar:** no `AGENTS.md`, achando pelo texto: no Mapa, trocar a linha `` - pendência pra depois: `tarefas.md` `` pela linha que começa com `- tarefa pra depois` do Mapa do `_modelo/AGENTS.md` do kit; na Tabela de destinos, trocar a linha que começa com `- pendência pra depois →` pela que começa com `- tarefa pra depois` da Tabela do kit. No `_contexto/agora.md`, se a seção Pendências ainda tem o texto de exemplo entre colchetes, trocar pelo do kit; se já tem pendência de verdade, mostrar à pessoa as linhas que são tarefa dela e, com o sim, levar pro `tarefas.md`. Mostrar o antes e o depois.
**Como testar:** a Tabela de destinos do `AGENTS.md` do projeto contém `esperando alguém de fora` e o arquivo não tem mais `pendência pra depois`.

## fontes-de-curso-na-raiz

**Desde:** 5.7
**Pra você:** O material das aulas que você estuda com a IA fica guardado só no seu computador e não sobe mais pro GitHub.
**O que é:** o `/aprender-curso` mandava gravar a legenda, a transcrição e a análise do Gemini de cada aula em `fontes/`, na raiz do projeto; agora grava em `inteligencia/cursos/<nome>/fontes/`, que fica fora do backup.
**Por quê:** na raiz o `.gitignore` não segura esses arquivos, e o material do curso (às vezes pago) subia pro GitHub.
**Te afeta se:** o projeto tem `.claude/skills/aprender-curso/` e uma pasta `fontes/` na raiz com arquivo `.vtt`, `.whisper.txt` ou `.gemini.md`.
**Como aplicar:** a skill corrigida chega pelo motor do `/atualizar-sabinos`. Mostrar à pessoa os arquivos de `fontes/` da raiz e, com o sim, mover cada um pra `inteligencia/cursos/<nome>/fontes/` do curso dele (o id do vídeo no nome do arquivo aparece no `curso.md` do curso); arquivo que a pessoa não reconhece fica onde está. Se `git ls-files fontes/` listar arquivo, ele já subiu: dizer que fica no histórico do GitHub e, só com o sim, tirar do backup com `git rm -r --cached fontes/`, que mantém o arquivo no computador.
**Como testar:** `git ls-files fontes/` volta vazio e a pasta `fontes/` da raiz não tem mais `.vtt`, `.whisper.txt` nem `.gemini.md` de aula que a pessoa reconheceu.

## carrossel-no-pacote

**Desde:** 5.7
**Pra você:** Depois de aprovar o roteiro do carrossel, a IA oferece montar os slides no Chrome do seu computador, sem baixar navegador extra.
**O que é:** a `/carrossel` saiu da biblioteca de modelos e virou a sétima skill do pacote de mídia social. A `/pauta` passa a oferecer gerar os slides do roteiro aprovado, e os slides saem pelo `slides.mjs` da `/midia-social`, no Chrome do computador, sem baixar navegador.
**Por quê:** o carrossel escolhido na `/pauta` ficava sem quem fizesse os slides, e o modelo antigo mandava baixar um navegador inteiro e montar caminho de arquivo à mão.
**Te afeta se:** o projeto tem `.claude/skills/midia-social/` e não tem `.claude/skills/carrossel/`, ou tem `.claude/skills/carrossel/SKILL.md` que ainda cita `npx playwright`.
**Como aplicar:** a skill chega pelo motor do `/atualizar-sabinos` junto do pacote. Projeto sem a pasta: nada a fazer além do motor. Projeto que já tinha promovido o modelo de carrossel: a skill dele foi adaptada ao negócio, então o motor pergunta arquivo por arquivo; o `references/design-carrossel.md` dele fica como está (é o estilo que a pessoa escolheu), e do `SKILL.md` mostrar à pessoa as partes novas (seção "5. Playwright", o passo 5 da Fase 2 e a Fase 3 com o `slides.mjs`, quantidade de slides de 6 a 9) e trocar só com o sim, mantendo o tom e os exemplos dela. Projeto sem o pacote de mídia social e com o carrossel promovido: o motor passa a contar o pacote como instalado e lista as outras seis skills como novas; dizer isso à pessoa e só adicionar com o sim dela.
**Como testar:** `.claude/skills/carrossel/SKILL.md` cita `slides.mjs` e não cita `npx playwright`, e `node .claude/skills/midia-social/scripts/slides.mjs` sem argumento mostra a linha de uso.

## publicar-instagram-chave-no-env

**Desde:** 5.7
**Pra você:** A IA não pede mais sua chave do Instagram no chat: ela fica guardada num lugar protegido e não aparece na conversa.
**O que é:** o modelo `publicar-instagram` não pede mais chave, token nem App Secret no chat: cada um vai pro `.env`, e o `publish-graph-api.js --configurar` troca o token curto pelo de 60 dias e acha a conta sozinho. O comando passa a se chamar `/publicar-instagram` em todo o texto, os slides vêm de `producao/<slug>/final/` com a legenda do `post.md`, e a Graph API sai da v21.0 (vence em 21/01/2027) pra v25.0.
**Por quê:** chave colada no chat fica gravada na conversa, e os comandos antigos punham o segredo na linha de comando.
**Te afeta se:** o projeto tem `.claude/skills/publicar-instagram/` e o `SKILL.md` dela cita `Cola aqui` ou o `scripts/publish-graph-api.js` cita `v21.0`.
**Como aplicar:** a skill é modelo promovido e adaptado, então não se substitui inteira. Trocar os arquivos de `scripts/` pelos de `../_modelo/templates/skills/publicar-instagram/scripts/` na pasta-mãe, todos juntos (um usa o outro), com o sim. Do `SKILL.md`, mostrar à pessoa as seções de setup e o passo 1 do workflow do modelo novo e trocar só essas partes, com o sim. Se o `.env` já tem `INSTAGRAM_ACCESS_TOKEN`, nada a refazer até o token vencer.
**Como testar:** `grep -n "Cola aqui\|v21.0" -r .claude/skills/publicar-instagram` volta vazio.

## auditoria-carimbada

**Desde:** 5.7
**Pra você:** Se o texto ou as imagens do anúncio mudarem depois da conferência, a IA não publica até o anúncio ser conferido de novo.
**O que é:** o `ml-auditor` passa a carimbar a auditoria aprovada com o hash do `copy.json`, do `imagens.json` e da `decisao.json`, e o `--montar` da `/publicar-marketplace` e da `/cadastrar-bling` recusa quando algum deles mudou depois.
**Por quê:** copy corrigido depois da auditoria ia pra publicação sem ninguém conferir de novo.
**Te afeta se:** o projeto tem `dados/pipeline/<slug>/auditoria.json` com `"veredito": "aprovado"` e sem `carimbos`, de anúncio ainda não publicado.
**Como aplicar:** as skills e o agente chegam pelo motor do `/atualizar-sabinos`. Auditoria sem carimbo com data (`em`) de antes de 2026-10-08 passa uma vez no `--montar`, com aviso; dizer isso à pessoa e, se ela mexeu no copy, nas imagens ou na decisão depois da auditoria, oferecer rodar o `ml-auditor` de novo naquele anúncio antes de montar.
**Como testar:** `node .claude/skills/mercado-livre/scripts/carimbar-auditoria.mjs` sem slug mostra a linha de uso.

## veredito-exemplo-whey

**Desde:** 5.7
**Pra você:** O produto de exemplo da sua lista do que pode vender deixa de valer como liberado, e a IA oferece tirar ele.
**O que é:** o exemplo de veredito da `/pode-vender` ("Whey Exemplo 900 g") deixa de ter formato de entrada válida, e a skill passa a copiar só o cabeçalho e o molde quando cria o `_contexto/vereditos-legais.md`.
**Por quê:** quem criou o arquivo copiando o exemplo inteiro ficou com um veredito de mentira valendo até 2027, e o Gate 0 o aceitava.
**Te afeta se:** o `_contexto/vereditos-legais.md` do projeto contém `Whey Exemplo 900 g`.
**Como aplicar:** mostrar à pessoa a entrada que começa com `## Whey Exemplo 900 g` (até a próxima linha `## `) e, com o sim, apagar só ela. Se a pessoa vende whey de verdade e usou aquela entrada, oferecer rodar a `/pode-vender` no produto real.
**Como testar:** `grep -c "Whey Exemplo 900 g" _contexto/vereditos-legais.md` dá 0.

## marca-generica-na-ficha

**Desde:** 5.7
**Pra você:** A marca do anúncio no Mercado Livre segue uma regra só: a real da embalagem, ou Genérica quando não há uma marca só.
**O que é:** a Marca da ficha do anúncio passa a seguir uma regra só em todas as skills do Mercado Livre: a marca real do produto (a da embalagem), gravada em `marca` na `decisao.json`, também em revenda e dropshipping de produto original; `Genérica` só quando o produto não tem uma marca só, como o artesanal, o kit de itens sem marca ou o kit que mistura marcas; nunca o nome da loja. O `--montar` vira pendência com marca fora da regra.
**Por quê:** a `/montar-anuncio`, a `/publicar-marketplace` e a `/cadastrar-bling` davam três regras diferentes, e o Mercado Livre pede "Informe sempre a marca real" e `Genérica` só pra produto sem marca (ajuda "Como preencher as características do produto", conferida em 2026-10-12).
**Te afeta se:** algum anúncio ainda não publicado tem `dados/pipeline/<slug>/copy.json` e uma `decisao.json` sem a chave `marca` (decisão feita antes da 5.12), e a `Marca` da ficha não é o nome gravado em `marca_autorizada` (ou ali não tem nome).
**Como aplicar:** as skills chegam pelo motor do `/atualizar-sabinos`. Pra cada anúncio afetado, mostrar a `Marca` da ficha e perguntar qual marca está na embalagem do produto. Com uma marca só: gravar o nome em `marca` na `decisao.json` e pôr o mesmo nome na `Marca` do `copy.json` e do `copy.md`. Sem marca, ou kit que mistura marcas: gravar `marca` como `null` e a `Marca` vira `Genérica`. Nos dois casos o anúncio passa de novo pelo `ml-auditor`, porque a `decisao.json` entra no carimbo da auditoria e o `--montar` recusa decisão mexida depois dela.
**Como testar:** o `--montar` daquele anúncio não lista pendência de Marca.

## mei-venda-de-fora

**Desde:** 5.7
**Pra você:** Se você é MEI e vende no Mercado Livre, a conta do limite anual passa a incluir o que você vendeu lá.
**O que é:** a `/mei` passa a somar no teto o total do ano vendido fora do `/caixa` (Mercado Livre, Shopee, loja virtual), anotado com `externo`, e guarda a declaração anual entregue com `declarei <ano>`, que faz o aviso parar. Ela serve também a quem é MEI e vende só em marketplace, e traz junto os scripts do `/caixa`, que ficam quietos até alguém chamar o `/caixa`.
**Por quê:** o MEI que vende no Mercado Livre e não lança no `/caixa` via o teto em 0% calado, e a `/mei` só entrava pelo pacote loja.
**Te afeta se:** a linha **Registro:** do `_contexto/empresa.md` começa com `MEI` e o projeto não tem `.claude/skills/mei/`; ou o projeto tem `.claude/skills/mei/` e o `dados/mei.json` não tem o campo `externo`.
**Como aplicar:** projeto com a pasta: a skill chega pelo motor do `/atualizar-sabinos`; fazer à pessoa a pergunta 3 da "Primeira vez" da `/mei` (vende fora do `/caixa`? quanto no ano, no painel de cada um?) e gravar cada resposta com `externo`. Projeto sem a pasta: oferecer a `/mei` dizendo que ela traz junto os scripts do `/caixa`; com o sim, trazer da pasta-mãe as pastas do pacote loja que faltam e a da `mei` (`_modelo/.claude/skills/caixa/`, `atendimento/`, `cobrar/` e `mei/`) e seguir a "Primeira vez" da `/mei`.
**Como testar:** `node .claude/skills/mei/scripts/mei.mjs proximos` mostra o teto, e com venda de fora anotada a linha traz `de fora (`.

## clonar-especialista

**Desde:** 5.11
**Pra você:** Escolha uma pessoa pública e a IA monta um conselheiro que pensa como ela, aplicado ao seu negócio e com fonte citada.
**O que é:** comando novo `/clonar-especialista`: você diz uma pessoa pública e o sistema estuda o que ela publicou (em qualquer idioma, mais o livro ou curso que você tiver) e monta um conselheiro que pensa do jeito dela, aplicado ao seu negócio, que aparece em todos os seus projetos.
**Por quê:** conselho de quem você admira, com fonte citada, sem depender de lembrar o que leu.
**Te afeta se:** o projeto não tem `.claude/skills/clonar-especialista/`.
**Como aplicar:** a `clonar-especialista` precisa da `aprender-curso` desta versão (o conferidor de citação ganhou o modo `--persona`). Copiar do kit a pasta `clonar-especialista` pra `.claude/skills/` do projeto e SUBSTITUIR a pasta `scripts/` da `aprender-curso` do projeto pela do kit (a `aprender-curso` inteira, se o projeto não tem), as duas sem os arquivos `.test.mjs`; copiar também `assistir-video` e `transcribe`, se faltarem. Na pasta-mãe, o `/atualizar-kit` traz a linha nova do `.gitignore` pelo passo "Arquivos misturados da pasta-mãe".
**Como testar:** `node .claude/skills/clonar-especialista/scripts/checar-apelido.mjs mentor-teste` responde `livre: mentor-teste`, sem gastar nada, e `node .claude/skills/aprender-curso/scripts/conferir-citacoes.mjs <qualquer pasta> --persona` responde `AVISO: sem SKILL.md em ...` (a versão velha responde `AVISO: sem mentor.md em ...`: a `scripts/` da `aprender-curso` não foi trocada).

## terminal-da-ia

**Desde:** 5.11
**Pra você:** Você nunca precisa digitar comando na tela preta: a IA roda tudo e só te pede um clique ou uma resposta no chat.
**O que é:** regra nova no `AGENTS.md`, a **Terminal é da IA**: a pessoa nunca digita no terminal. Quem roda comando é a IA; da pessoa só se pede clique (login, Autorizar, Instalar, senha do computador) ou o que ela escreve no chat. O detalhe chega no `.claude/detalhe-regras.md`.
**Por quê:** pessoa que não é da área trava na tela preta, e as skills às vezes mandavam ela colar comando lá.
**Te afeta se:** o `AGENTS.md` do projeto não tem a regra **Terminal é da IA**.
**Como aplicar:** o `.claude/detalhe-regras.md` chega pelo motor do `/atualizar-sabinos` junto do núcleo. No `AGENTS.md` do projeto, acrescentar depois da última regra numerada a regra **Terminal é da IA** com o texto do `_modelo/AGENTS.md` do kit, com o próximo número do projeto. Mostrar o antes e o depois.
**Como testar:** o `AGENTS.md` do projeto contém `Terminal é da IA`.

## marca-real-na-ficha

**Desde:** 5.12
**Pra você:** Seu anúncio de produto original passa a levar na ficha a marca real da embalagem, como o Mercado Livre pede.
**O que é:** a regra da Marca da ficha mudou na 5.12. Antes: `Genérica` em kit, revenda e dropshipping. Agora: a marca real do produto (a da embalagem), gravada em `marca` na `decisao.json`, também em revenda e dropshipping de produto original; `Genérica` só quando o produto não tem uma marca só, como o artesanal, o kit de itens sem marca ou o kit que mistura marcas. O `--montar` passa a barrar `Genérica` em produto que tem marca na decisão.
**Por quê:** o Mercado Livre pede "Informe sempre a marca real" e `Genérica` só pra produto sem marca (ajuda "Como preencher as características do produto", conferida em 2026-10-12); produto original anunciado como `Genérica` contraria a ficha.
**Te afeta se:** o recibo `.sabinos/instalado.json` tem `marca-generica-na-ficha` no campo `mudancas` e algum anúncio ainda não publicado tem `Marca` `Genérica` no `dados/pipeline/<slug>/copy.json` e uma `decisao.json` sem a chave `marca`.
**Como aplicar:** as skills chegam pelo motor do `/atualizar-sabinos`. Pra cada anúncio afetado, perguntar qual marca está na embalagem do produto. Com uma marca só: gravar o nome em `marca` na `decisao.json` e trocar a `Marca` do `copy.json` e do `copy.md` por ele. Sem marca, ou kit que mistura marcas: só gravar `marca` como `null` na `decisao.json`. Nos dois casos o anúncio passa de novo pelo `ml-auditor`, porque a `decisao.json` entra no carimbo da auditoria e o `--montar` recusa decisão mexida depois dela.
**Como testar:** o `--montar` daquele anúncio não lista pendência de Marca.

## marca-no-titulo

**Desde:** 5.12
**Pra você:** O título do seu anúncio passa a mostrar a marca do produto, na ordem que o Mercado Livre recomenda.
**O que é:** produto com marca passa a levar a marca também no título do anúncio, na ordem produto + marca + modelo. Produto sem marca e kit que mistura marcas seguem sem marca no título. Produto compatível com outra marca usa "para" ou "compatível com", nunca "tipo" ou "igual a". O `--montar` e o `--enviar` passam a barrar título sem a marca da decisão. Anúncio já publicado não muda.
**Por quê:** o Mercado Livre pede "No título: Informe a marca real do produto que você oferece", na estrutura "produto + marca + modelo" (Central de Vendedores, notas sobre título e propriedade intelectual, conferidas em 2026-10-12). A regra antiga do kit tirava a marca de todo título.
**Te afeta se:** algum anúncio ainda não publicado tem nome em `marca` na `dados/pipeline/<slug>/decisao.json` (ou, em decisão sem a chave `marca`, nome em `marca_autorizada`) e o `titulo` do `copy.json` não contém esse nome. Rodar depois das entradas `marca-generica-na-ficha` e `marca-real-na-ficha`, que gravam a `marca`.
**Como aplicar:** as skills chegam pelo motor do `/atualizar-sabinos`. Pra cada anúncio afetado, mostrar o título atual e propor um novo na ordem produto + marca + modelo, até 60 caracteres, com a palavra mais buscada do nicho; o que sair do título vai pra descrição. Com o sim, trocar o `titulo` do `copy.json` e do `copy.md`. O anúncio passa de novo pelo `ml-auditor` (o copy entra no carimbo) e pelo `--montar`, que refaz o `ml-payload.json`.
**Como testar:** o `--montar` daquele anúncio não lista pendência de título.

## node-22

**Desde:** 5.12
**Pra você:** O SabinOS passa a pedir uma versão recente do programa que roda tudo, que ainda recebe correção de segurança, e oferece instalar pra você.
**O que é:** o SabinOS passa a pedir o Node 22 ou mais (antes aceitava o 20). O `/setup` e o `/novo-projeto` conferem a versão e oferecem a instalação, e a conferência do `/configurar-video` (que chega pelo atualizador) passa a marcar Node abaixo de 22 como faltando.
**Por quê:** o Node 20 parou de receber correção de segurança em 2026-04-30, e partes do sistema (Mercado Livre, vídeo de produto) quebram nas primeiras versões dele.
**Te afeta se:** `node -v` mostra versão abaixo de 22.
**Como aplicar:** nada muda nos arquivos do projeto. Rodar a conferência dos programas do `/setup` (`../.claude/skills/setup/referencias/programas.md`, seção "Conferir os programas", itens 1 a 4) e seguir o que ela mandar, com os mesmos textos e o ok da pessoa antes de instalar. Sem a pasta-mãe neste computador: mandar a pessoa pro nodejs.org, versão LTS, opções padrão.
**Como testar:** `node -v` mostra 22 ou mais (no Windows, depois de fechar e abrir o VS Code).

## env-example-do-app

**Desde:** 5.14
**Pra você:** O backup do seu app passa a guardar a lista com o nome de cada chave, sem valor, pra você publicar de outro computador.
**O que é:** o backup do app passa a levar o `app/codigo/.env.example`, a lista com o nome de cada chave do app, sem nenhum valor.
**Por quê:** o `.gitignore` que o Next.js cria em `app/codigo/` tem a linha `.env*`, que tira o `.env.example` do backup sem avisar; em outro computador a `/app-publicar` fica sem a lista de chaves.
**Te afeta se:** existe `app/codigo/.gitignore` com a linha `.env*` e sem a linha `!.env.example`.
**Como aplicar:** acrescentar a linha `!.env.example` no fim do `app/codigo/.gitignore`. Mostrar o antes e o depois.
**Como testar:** na raiz do projeto, `git check-ignore app/codigo/.env.example` volta vazio e `git check-ignore -v app/codigo/.env.local` aponta uma linha.

## regra-chave-no-env

**Desde:** 5.14
**Pra você:** A regra de guardar chave e senha só no lugar protegido passa a valer dentro do projeto, em qualquer IA ou computador.
**O que é:** o `AGENTS.md` do projeto ganha a regra de chave e senha só no `.env`, que antes valia só no arquivo global e na pasta-mãe.
**Por quê:** no Codex e em outro computador o projeto roda sem o arquivo global, e a regra que protege chave ficava de fora.
**Te afeta se:** o `AGENTS.md` do projeto não tem uma regra com o título "Chave no `.env`." em negrito (com ou sem número na frente).
**Como aplicar:** copiar a regra "Chave no `.env`" do `_modelo/AGENTS.md` do kit pro fim de "Regras de operação", com o próximo número do projeto (item 6 do "Como usar"); depois ajustar a lista da regra 11 (**Camadas de regra**, achada pelo título) pro número que a regra nova ganhou no projeto: na frase das regras que "se repetem aqui de propósito", acrescentar esse número. Projeto sem essa frase na Camadas de regra só ganha a regra. Mostrar o antes e o depois.
**Como testar:** o título "Chave no `.env`." aparece uma vez, em negrito, no `AGENTS.md`, e a lista de regras que se repetem na **Camadas de regra** cita o número que ele ganhou.

## gitignore-jsx-cjs

**Desde:** 5.15
**Pra você:** Dois tipos de arquivo de código do seu projeto que ficavam fora do backup no GitHub, sem aviso, passam a subir junto.
**O que é:** o backup do projeto passa a levar código `.jsx` e `.cjs` (tela de app escrita em JavaScript e arquivo de configuração no formato antigo do Node).
**Por quê:** o `.gitignore` fechado liberava `.js`, `.ts` e `.tsx`, mas não esses dois, e a `/app-construir` promete que o código do app sobe; o arquivo ficava fora do GitHub sem aviso.
**Te afeta se:** a primeira linha do `.gitignore` do projeto que não é comentário nem vazia é `*` (o fechado) e falta a linha `!*.jsx` ou a linha `!*.cjs`.
**Como aplicar:** no `.gitignore` do projeto, logo abaixo da linha `!*.tsx` (sem ela, no fim do bloco `# script`), acrescentar `!*.jsx` e `!*.cjs`, uma por linha. Mostrar o antes e o depois.
**Como testar:** na raiz do projeto, `git check-ignore app/codigo/x.jsx` e `git check-ignore x.cjs` voltam vazios.

## efeitos-pop-acende

**Desde:** 5.17
**Pra você:** Seu primeiro vídeo já sai com dois efeitos sonoros básicos, e quem pede vídeo sem efeito tem o pedido respeitado.
**O que é:** o `/editar-video` agora cria sozinho dois efeitos sonoros básicos, o pop e o acende, na biblioteca de efeitos quando ela está sem nenhum som. Quem pede vídeo sem efeito tem o pedido anotado no `verificar-props.json` (campo `pedidoSemEfeito`), e o fiscal do fundo verde aceita o vídeo sem efeito com um aviso.
**Por quê:** com a biblioteca vazia, o primeiro vídeo saía sem efeito nenhum, e o fiscal do fundo verde reprovava todo gráfico sem som, mesmo quando o aluno tinha pedido assim.
**Te afeta se:** o projeto tem `.claude/skills/editar-video/` e ainda não tem `.claude/skills/editar-video/scripts/gerar-sfx.mjs`.
**Como aplicar:** o `/atualizar-sabinos` traz a skill nova; depois rode `/configurar-video` uma vez, porque o motor de vídeo mudou.
**Como testar:** `node .claude/skills/editar-video/scripts/gerar-sfx.mjs` termina dizendo quantos efeitos gerou e quantos já existiam, e nunca troca um som que já estava na pasta.

## trava-no-monitor

**Desde:** 5.20
**Pra você:** A trava que barra comando que apaga coisa passa a vigiar também o que a IA deixa rodando em segundo plano.
**O que é:** a trava que barra comando destrutivo passa a olhar também a ferramenta Monitor, a que o assistente usa pra deixar um comando rodando em segundo plano e vigiar o que ele mostra.
**Por quê:** o Monitor roda comando de terminal como o Bash e o PowerShell, mas a trava só era chamada pras duas. Um comando que apaga pasta, mandado pelo Monitor, passava sem a trava olhar.
**Te afeta se:** o `.claude/settings.json` do projeto cita `barrar-perigoso` e o `matcher` desse bloco não tem `Monitor`.
**Como aplicar:** no bloco `PreToolUse` do `.claude/settings.json` que chama o `barrar-perigoso.mjs`, acrescentar `|Monitor` no fim do `matcher` (fica `Bash|PowerShell|Monitor`), sem mexer no resto. Mostrar o antes e o depois.
**Como testar:** o `settings.json` é JSON válido (`node -e "JSON.parse(require('fs').readFileSync('.claude/settings.json','utf8'))"`), o `matcher` do bloco mostra `Monitor`, e `echo '{"tool_name":"Monitor","tool_input":{"command":"git reset --hard"}}' | node .claude/hooks/barrar-perigoso.mjs` sai com código 2 (a trava barra o comando do Monitor). Avisar que a trava vale a partir da próxima conversa.

## agents-mentor-conferencia

**Desde:** 5.20
**Pra você:** Quando você pergunta sobre um curso estudado, a IA confere no texto das aulas se o mentor disse mesmo aquilo antes de responder.
**O que é:** a linha dos cursos estudados, no `AGENTS.md` do projeto, passa a mandar a pergunta pelo passo de orientar da `/aprender-curso`, que confere as citações do mentor no texto das aulas antes de mostrar a resposta.
**Por quê:** com a linha antiga, a IA que lia o `mentor.md` direto pelo `AGENTS.md` respondia sem conferir se a aula diz mesmo o que a resposta cita.
**Te afeta se:** a seção "Estrutura de pastas" do `AGENTS.md` do projeto tem a linha que começa com `- inteligencia/cursos/:` e essa linha não cita `--resposta`.
**Como aplicar:** trocar essa linha pela do passo 5 da `.claude/skills/aprender-curso/SKILL.md` (a que termina em "antes de mostrar)"). Mostrar o antes e o depois.
**Como testar:** a linha que começa com `- inteligencia/cursos/:` aparece uma vez no `AGENTS.md` e cita `conferir-citacoes.mjs --resposta`.

## gitignore-rascunho-conselheiro

**Desde:** 5.20
**Pra você:** O rascunho que o conselheiro refaz a cada resposta fica só no seu computador e para de lotar o histórico do backup.
**O que é:** o backup do projeto passa a deixar de fora o rascunho que o conselheiro grava pra conferir as citações (`inteligencia/conselheiros/<apelido>/resposta.md`).
**Por quê:** o rascunho é sobrescrito a cada resposta, inclusive antes da correção, e cada versão ia parar no histórico do GitHub.
**Te afeta se:** a primeira linha do `.gitignore` do projeto que não é comentário nem vazia é `*` (o fechado) e falta a linha `**/inteligencia/conselheiros/*/resposta.md`.
**Como aplicar:** no `.gitignore` do projeto, no fim do bloco "Bloqueio de proposito", acrescentar as linhas `# rascunho da resposta do conselheiro, sobrescrito a cada resposta: fica so neste computador` e `**/inteligencia/conselheiros/*/resposta.md`. Mostrar o antes e o depois. Se `git ls-files ":(glob)**/inteligencia/conselheiros/*/resposta.md"` listar arquivo, ele já está no backup: tirar do índice só com o sim da pessoa (`git rm --cached` em cada um), o que mantém o arquivo no computador.
**Como testar:** `git check-ignore -v inteligencia/conselheiros/x/resposta.md` aponta a linha nova.

## ponte-codex-copia

**Desde:** 5.21
**Pra você:** Se você usa o Codex com as habilidades copiadas, a conferência do sistema para de dar alerta falso a cada atualização.
**O que é:** o verificador aceita a ponte do Codex feita por cópia quando o `.agents` da pasta-mãe só tem `skills` e cada item dela tem o nome de uma skill de `.claude/skills`.
**Por quê:** a cópia acendia Gate 1 e Gate 11 em todo arquivo do `.agents`, e a `/atualizar-kit` precisava explicar isso como exceção a cada atualização.
**Te afeta se:** `../.agents/skills` da pasta-mãe existe como pasta comum, e não como link.
**Como aplicar:** nada no projeto; o `/atualizar-kit` traz o verificador novo.
**Como testar:** `node ../_ferramentas/verificar-kit.mjs ..` sem Gate 1 em arquivo de `.agents/`.

## gate1-sem-isencao

**Desde:** 5.21
**Pra você:** A conferência que procura nome ou chave vazada passa a olhar também as próprias ferramentas que fazem essa conferência.
**O que é:** o verificador e o teste dele passam pela conferência de vazamento (Gate 1) como qualquer outro arquivo.
**Por quê:** a isenção deixava passar nome ou chave nesses dois arquivos (na 5.20 entrou um nome num comentário e nada pegou).
**Te afeta se:** o `../_ferramentas/verificar-kit.mjs` da pasta-mãe ainda tem `ISENTOS_CONTEUDO`.
**Como aplicar:** nada no projeto; o `/atualizar-kit` traz o verificador novo.
**Como testar:** `node ../_ferramentas/verificar-kit.mjs ..` sem falha de Gate 1 em `_ferramentas/verificar-kit.mjs` nem em `_ferramentas/verificar-kit.test.mjs`, e `ISENTOS_CONTEUDO` ausente do `../_ferramentas/verificar-kit.mjs`.

## env-na-raiz

**Desde:** 5.21
**Pra você:** Com arquivo de chaves solto na pasta principal, o sistema te avisa sem sugerir nada que levaria sua chave pro backup.
**O que é:** o `.env` solto na raiz da pasta-mãe aparece só no Gate 1, como arquivo proibido, e sai do Gate 11. No `_modelo` ele também sai do Gate 11, e o Gate 10 segue acusando, porque é arquivo novo no `_modelo`.
**Por quê:** o Gate 11 pedia pra liberar o `.env` no `.gitignore`, e seguir esse pedido levaria a chave pro backup.
**Te afeta se:** existe `.env` na raiz da pasta-mãe (`../.env`).
**Como aplicar:** nada no projeto; o `/atualizar-kit` traz o verificador novo. Rodar `node .claude/skills/conectar/scripts/chave.mjs nomes --arquivo ../.env` (só os nomes, nunca o valor). Com o sim, a pessoa copia cada linha pro `.env` do projeto que usa, pelo editor; a IA confere com `node .claude/skills/conectar/scripts/chave.mjs bate NOME --com ../.env` e, só com `bate`, a pessoa apaga a linha do `../.env`.
**Como testar:** `node ../_ferramentas/verificar-kit.mjs ..` mostra Gate 1 com `.env: arquivo proibido` e nenhuma linha `.env: fora do repositorio`.

## trava-git-exportada

**Desde:** 5.22
**Pra você:** A trava que impede a IA de jogar fora seu trabalho agora pega mais um jeito disfarçado de escrever o comando perigoso.
**O que é:** a trava de comando destrutivo ganha uma função a mais, `ehGitPerigoso`, que olha só o comando de git perigoso. E passa a barrar o git que joga fora trabalho escrito com aspas vazias no meio da palavra (`git reset --ha""rd`), que a versão 5.21 deixava passar; o resto do que ela barra e deixa passar fica igual.
**Por quê:** a bancada passou a usar a mesma leitura de git da trava num hook próprio; num comando com `rm` antes do git, a trava devolvia só o motivo do `rm`.
**Te afeta se:** o `.claude/hooks/barrar-perigoso.mjs` do projeto não tem `ehGitPerigoso`.
**Como aplicar:** nada no projeto; a trava nova chega pelo motor do `/atualizar-sabinos`.
**Como testar:** `node -e "import('./.claude/hooks/barrar-perigoso.mjs').then(m => process.exit(m.ehGitPerigoso && m.ehGitPerigoso('rm -rf x; git reset --hard') ? 0 : 1))"` sai com código 0 (com a trava antiga, sai 1), e `echo '{"tool_name":"Bash","tool_input":{"command":"ls"}}' | node .claude/hooks/barrar-perigoso.mjs` sai com 0.

## ponte-codex-copia-por-skill

**Desde:** 5.22
**Pra você:** Usando outra IA junto, a conferência do kit aponta só a habilidade fora do lugar e avisa se o arquivo de chaves foi copiado.
**O que é:** na ponte do Codex feita por cópia, o verificador olha cada item de `.agents/skills` sozinho. Skill que só existe ali vira uma linha só do Gate 1 (`skill so na ponte`), com o nome dela; item com tipo diferente do `.claude/skills` vira uma linha `tipo diferente`; e `.env` dentro da cópia passa a ser acusado pelo Gate 1, sem mostrar o valor. O Gate 11 deixa de acusar o `.agents/`.
**Por quê:** uma skill a mais na cópia acendia Gate 1 e Gate 11 em todo arquivo do `.agents`, e o Gate 11 pedia pra liberar o `.agents/` no `.gitignore`; o `.env` dentro da cópia passava calado.
**Te afeta se:** `../.agents/skills` da pasta-mãe existe como pasta comum, e não como link.
**Como aplicar:** nada no projeto; o `/atualizar-kit` traz o verificador novo. Com linha `skill so na ponte`, mostrar o nome e, com o sim da pessoa, mover a pasta dela pra `../.claude/skills`.
**Como testar:** `node ../_ferramentas/verificar-kit.mjs ..` sem linha `fora do repositorio` em `.agents/`, e no máximo uma linha do Gate 1 por item de `.agents/skills`.

## trava-git-por-familia

**Desde:** 5.25
**Pra você:** Mudança antiga que já foi desfeita numa versão seguinte, então não muda nada no seu dia a dia nem pede ação sua.
**O que é:** a trava de comando destrutivo passa a barrar o git que joga trabalho fora escrito com variável, substituição (`$(...)`), crase, chaves, xargs, barra invertida ou apelido por `-c`. Passa a barrar também o uso legítimo com variável nos verbos que ela julga, como `git push origin $(git branch --show-current)` e `git checkout "$BR"`.
**Por quê:** a versão publicada deixava passar nove jeitos de escrever o git que joga trabalho fora, como `git reset $(echo --hard)` e `echo --hard | xargs git reset`.
**Te afeta se:** nunca. Aposentada na 5.49: a trava deixou de barrar o git escrito com variável ou substituição, que esta entrada testava. O `--force`, o `--hard` e o `-f` escritos por inteiro seguem barrando.
**Como aplicar:** nada.
**Como testar:** nada.

## trava-leitura-de-segredo

**Desde:** 5.25
**Pra você:** Mudança antiga já desfeita numa versão seguinte: o backup continua segurando sua senha fora do GitHub e você não precisa fazer nada.
**O que é:** a trava de comando destrutivo passa a barrar ler ou copiar `.env`, perfil do navegador, sessão salva e cookie por código inline (`node -e`, `python -c`), `sqlite3`, cópia (`cp`, `Copy-Item`), `Get-Content`/`type` e download com cookie. É uma lombada: o script do kit segue lendo o `.env` sozinho, como sempre.
**Por quê:** a regra de permissão que protege o `.env` não vê esses caminhos.
**Te afeta se:** nunca. Aposentada na 5.49: a trava deixou de barrar a leitura de segredo pelo terminal, que esta entrada punha. O backup segue segurando a senha.
**Como aplicar:** nada.
**Como testar:** nada.

## trava-no-navegador

**Desde:** 5.25
**Pra você:** Você fica protegido da IA subir seu arquivo de senhas e chaves numa página da internet pelo navegador.
**O que é:** uma trava nova olha toda ferramenta de fora (navegador, email, redes) antes de ela rodar. Desde a 5.49 (entrada `travas-soltas`) ela barra só subir arquivo de senha pelo navegador, o lote do navegador que ela não consegue ler e a chamada que ela não entende.
**Por quê:** a trava de comando só olha o terminal, e nada segurava uma ferramenta do navegador subindo o seu `.env` pra uma página.
**Te afeta se:** o `.claude/settings.json` do projeto não cita `barrar-mcp`.
**Como aplicar:** conferir que o `.claude/hooks/barrar-mcp.mjs` existe no projeto (ele chega pelo componente `trava`, no `aplicar`; sem ele, parar e rodar o `aplicar` antes). Rodar `node "<kit>/_ferramentas/atualizar-projeto.mjs" settings .`, mostrar a saída (o antes e o depois) e, com o sim, rodar de novo com `--gravar`.
**Como testar:** o `settings.json` é JSON válido, e `node -e "process.stdout.write(JSON.stringify({tool_name:'mcp__playwright__browser_file_upload',tool_input:{paths:['.env']}}))" | node .claude/hooks/barrar-mcp.mjs` sai com código 2. Avisar que a trava vale a partir da próxima conversa.

## env-em-deny

**Desde:** 5.25
**Pra você:** Mudança antiga já desfeita numa versão seguinte, então não muda nada pra você nem pede nenhuma ação no projeto.
**O que é:** o assistente deixa de conseguir ler o arquivo de chaves (`.env`, e também o `.env.local` do app) e os arquivos de login do navegador. Antes ele só pedia licença pra ler o `.env`.
**Por quê:** a licença aparecia no meio do trabalho e era fácil dizer sim sem ler, e chave lida entra na conversa. Quem grava a chave no `.env` é você ou o script do kit, e a regra não alcança script.
**Te afeta se:** nunca. Aposentada na 5.49: a `travas-soltas` tirou o bloqueio de leitura que esta entrada punha.
**Como aplicar:** nada.
**Como testar:** nada.

## segredo-de-sessao-fora-do-backup

**Desde:** 5.25
**Pra você:** Seu login do navegador salvo em arquivo fica fora do backup, assim ele não vai parar no GitHub nas mãos de outra pessoa.
**O que é:** o backup passa a deixar de fora o login do navegador guardado em arquivo: cookie exportado, gravação de rede e a pasta de saída da ferramenta do navegador.
**Por quê:** esses arquivos guardam a sessão da sua conta, e subir pro GitHub entrega o login a quem tiver acesso ao repositório.
**Te afeta se:** o `.gitignore` do projeto não tem `dados/sessao/`.
**Como aplicar:** acrescentar ao `.gitignore`, logo depois da linha `dados/chrome-perfil/` (sem ela, no fim do arquivo, depois de toda linha que começa com `!`), as 7 linhas do `_modelo/.gitignore` do kit que começam em "# sessao de navegador" (o comentário e as 6 regras). Depois, se `git ls-files -ci --exclude-standard` listar arquivo que as regras novas pegam (de `dados/sessao/`, `dados/navegador-saida/`, `.playwright-mcp/` ou `.auth/`, ou com nome `storage-state*.json` ou `*.har`, em qualquer pasta), rodar `git rm --cached` nesses arquivos, que tira do git sem apagar do disco, dizendo isso à pessoa antes e avisando que o histórico do GitHub segue com o que já subiu.
**Como testar:** `git check-ignore dados/sessao/x .playwright-mcp/x storage-state.json rede.har` imprime os quatro caminhos.

## playwright-mcp-versao-fixa

**Desde:** 5.25
**Pra você:** A ferramenta de navegador que a IA usa pra testar seu app fica numa versão conferida, sem atualização surpresa que a trava ainda não conhece.
**O que é:** a ferramenta de navegador que testa o app (o servidor `playwright` do Claude Code) passa a ser instalada numa versão fixa, conferida pelo kit, e isolada, com um navegador limpo a cada vez e a saída em `dados/navegador-saida/`.
**Por quê:** instalada sempre na versão mais nova, cada atualização do pacote podia trazer ferramenta que a trava ainda não conhece.
**Te afeta se:** `claude mcp get playwright` mostra o pacote com `@latest` ou sem versão.
**Como aplicar:** com o sim da pessoa, rodar `claude mcp remove playwright` e instalar de novo pela linha do `playwright` do passo do navegador na `/conectar` do kit (a que traz a versão fixa e o `--isolated`).
**Como testar:** `claude mcp get playwright` mostra a versão fixa e o `--isolated`. Avisar que vale a partir da próxima conversa.

## chave-sem-abrir

**Desde:** 5.25
**Pra você:** A IA confere se sua chave está guardada sem abrir o arquivo, então o valor dela nunca aparece na conversa.
**O que é:** o assistente confere a chave do `.env` sem abrir o arquivo, por `node .claude/skills/conectar/scripts/chave.mjs`, que responde só `tem`, `falta`, `bate` ou `nao bate`, nunca o valor. Pra mover uma chave de um arquivo pro `.env`, você cola a chave no `.env` pelo editor e o assistente confere com `bate` antes de tirar ela do arquivo de origem. A consulta de comissão do Mercado Livre passa pelo `node .claude/skills/mercado-livre/scripts/consultar-ml.mjs`, que usa o token sem mostrar.
**Por quê:** com o `.env` em deny (entrada `env-em-deny`), as skills que mandavam o assistente ler ou gravar o `.env` emperravam.
**Te afeta se:** o projeto não tem `.claude/skills/conectar/scripts/chave.mjs`.
**Como aplicar:** o `chave.mjs` chega pelo atualizador junto do núcleo; o `consultar-ml.mjs` e os textos das skills de pacote chegam com o pacote. Nada pra fazer à mão.
**Como testar:** `node .claude/skills/conectar/scripts/chave.mjs nomes` lista só os nomes do `.env`, sem nenhum valor.

## semente-2fa-e-leitura-de-mcp

**Desde:** 5.25
**Pra você:** O código secreto da verificação em duas etapas salvo em arquivo fica fora do backup, protegendo o segundo passo de login da sua conta.
**O que é:** a semente de 2FA salva em arquivo (qualquer `*totp*.json`) fica fora do backup. O detector de chave do backup para de segurar JSON de catálogo com produto chamado Cookie.
**Por quê:** a semente gera o código de 2FA da conta, e subir pro GitHub entrega o segundo fator.
**Te afeta se:** o `.gitignore` do projeto não tem `*totp*.json`.
**Como aplicar:** no `.gitignore` (arquivo misto), acrescentar logo depois da linha `secrets/` as 2 linhas do `_modelo/.gitignore` do kit que começam em "# semente de 2FA" (o comentário e a regra). Se `git ls-files -ci --exclude-standard` listar algum `*totp*.json`, rodar `git rm --cached` nele, dizendo antes que tira do git sem apagar do disco e que a semente que já subiu precisa ser trocada na conta. A faxina chega pelo atualizador.
**Como testar:** `git check-ignore dados/totp.json` imprime o caminho.

## lib-de-navegador

**Desde:** 5.25
**Pra você:** Cada projeto abre o seu próprio Chrome e a IA confere que é dele, sem mexer por engano no navegador de outro projeto.
**O que é:** os pacotes que abrem o Chrome dedicado passam a usar uma lib só, no núcleo (`.claude/skills/conectar/scripts/lib/navegador.mjs`), com porta própria por projeto e conferência de que o Chrome na porta é o deste projeto; os dois `chrome.mjs` de pacote viram casca que reexporta a lib.
**Por quê:** as duas cópias abriam todo projeto na mesma porta e aceitavam qualquer Chrome que respondesse nela, até o de outro projeto.
**Te afeta se:** o projeto tem `.claude/skills/mercado-livre/scripts/lib/chrome.mjs` e não tem `.claude/skills/conectar/scripts/lib/navegador.mjs`.
**Como aplicar:** nada no projeto; o motor traz.
**Como testar:** `grep -L "conectar/scripts/lib/navegador.mjs" .claude/skills/*/scripts/lib/chrome.mjs` sai vazio, e `node .claude/skills/conectar/scripts/porta.mjs` imprime um número.

## escada-do-conectar

**Desde:** 5.26
**Pra você:** Site sem conexão oficial com a IA deixa de ficar de fora: você recebe as opções possíveis, com custo e cuidados ditos antes.
**O que é:** o `/conectar` ganha a escada de caminhos (do conector oficial ao navegador logado e à nuvem paga, com "só você" e o robô guiando na tela como último degrau sem gasto) e o segundo servidor do navegador, `navegador`, que usa o Chrome dedicado do projeto pela porta dele. Os cuidados do navegador passam do pacote do Mercado Livre pro núcleo, em `.claude/skills/conectar/referencias/navegador.md`.
**Por quê:** site sem porta oficial terminava em "não tem roteiro" ou ficava de fora, e cada caso agora cai num degrau com custo e cuidado ditos antes.
**Te afeta se:** o projeto não tem `.claude/skills/conectar/referencias/escada.md`.
**Como aplicar:** nada no projeto; o motor traz.
**Como testar:** `.claude/skills/conectar/referencias/escada.md` existe, e o `.claude/skills/conectar/SKILL.md` tem a seção `## A escada`.

## regra-senha-de-site

**Desde:** 5.26
**Pra você:** Sua chave fica no arquivo de chaves, e a senha de site ganha uma regra própria, que o `/conectar` explica.
**O que é:** a regra "Chave no `.env`." separa chave de API de senha de site: a chave fica no `.env`, e a senha de site passa a seguir o `/conectar`. As entradas `regra-senha-no-env` e `senha-ml-login-da-pessoa`, que vêm depois, trazem a regra de hoje.
**Por quê:** a regra antiga mandava guardar senha no `.env` junto da chave, e quem pega o `.env` leva a conta.
**Te afeta se:** o `AGENTS.md` do projeto tem o texto "Chave e senha só em arquivo `.env`".
**Como aplicar:** no `AGENTS.md` do projeto (arquivo misto), achar a regra pelo título **Chave no `.env`.** e trocar só a frase dela por "Chave de API só no `.env`, nunca no chat; senha de site: ver `/conectar`.", sem mudar o número da regra. Mostrar a troca e gravar com o sim.
**Como testar:** `grep -c "Chave e senha só em arquivo" AGENTS.md` dá 0, e a regra **Chave no `.env`.** cita o `/conectar`.

## relogin-automatico

**Desde:** 5.26
**Pra você:** Quando a sessão do Mercado Livre cair, a IA entra de novo sozinha, se você ligar isso naquela conta.
**O que é:** o robô pode entrar de novo sozinho numa conta quando a sessão do Chrome dedicado cai, só na conta em que a pessoa ligar (`.claude/skills/conectar/referencias/relogar.md`): usuário, senha e semente do 2FA dessa conta no `.env`, lidos pelo `node .claude/skills/conectar/scripts/relogar.mjs <CONTA>`, que responde uma palavra só e nunca mostra valor. Vem desligado, e só entra sozinho em site com receita de login testada ao vivo (hoje, o Mercado Livre, pela senha e pelo Google Authenticator).
**Por quê:** a sessão do site cai de tempos em tempos e o robô parava o trabalho até a pessoa entrar de novo.
**Te afeta se:** o projeto não tem `.claude/skills/conectar/scripts/relogar.mjs`.
**Como aplicar:** nada no projeto; o motor traz.
**Como testar:** `node .claude/skills/conectar/scripts/relogar.mjs ML` responde `falta-variavel` num projeto sem as três linhas do `ML` no `.env`.
**Saiu:** 5.72. O login automático saiu do kit (no Mercado Livre o login é sempre da pessoa); a entrada fica só como histórico e o `pendentes` nunca a oferece. Quem tinha recebe a `ml-chrome-de-leitura`.

## porteiro-do-perfil

**Desde:** 5.27
**Pra você:** Essa conferência do navegador entre projetos foi retirada numa versão seguinte, então nada muda no seu dia a dia.
**O que é:** o robô agora confere, a cada uso do navegador, que o Chrome na porta é o deste projeto; se não for, ele para e diz o que rodar (abrir o Chrome dedicado com o `abrir-chrome.mjs`, ou ligar o `navegador` de novo pelo passo 3 do Degrau 5 do `/conectar` quando a porta mudou).
**Por quê:** dois projetos podem cair na mesma porta, e com o Chrome de um fechado o `navegador` dele entrava calado no Chrome logado do outro.
**Te afeta se:** nunca. Aposentada na 5.49: a `travas-soltas` tirou essa conferência a cada uso do `navegador`.
**Como aplicar:** nada.
**Como testar:** nada.

## anotacao-do-navegador

**Desde:** 5.28
**Pra você:** Esse aviso pra reabrir a IA depois de religar o navegador foi retirado numa versão seguinte, então nada muda pra você.
**O que é:** quando o navegador da IA é ligado de novo, o robô pede pra fechar e abrir o Claude Code antes de usar, porque o navegador que já está rodando continua na porta antiga.
**Por quê:** ligar o `navegador` de novo no meio da conversa troca a configuração, mas não o navegador que já roda; antes, o robô conferia a porta nova e deixava a chamada ir pro Chrome da porta velha.
**Te afeta se:** nunca. Aposentada na 5.49: a `travas-soltas` tirou a anotação da porta na abertura do Claude Code, e o comando `settings` dela tira o bloco que chamava a trava ali.
**Como aplicar:** nada.
**Como testar:** nada.

## chrome-dedicado-sem-janela

**Desde:** 5.29
**Pra você:** O que a IA baixa no navegador, como anexo de email, cai na pasta do projeto, e quando trabalha sozinha ela nem abre janela.
**O que é:** o Chrome dedicado do projeto passa a salvar o que baixa em `dados/navegador-saida/`, abre sem janela quando o robô trabalha sozinho (`abrir-chrome.mjs --sem-janela`) e fecha pelo `abrir-chrome.mjs --fechar`. O robô pode baixar o anexo de um email pelo Gmail do Chrome dedicado, e o Claude in Chrome pode ir nesse Chrome com a pessoa na frente.
**Por quê:** antes o anexo caía na pasta Downloads, fora do projeto, e a página parada atrás de outra janela ou minimizada travava o clique do robô.
**Te afeta se:** o projeto tem `.claude/skills/conectar/scripts/lib/navegador.mjs` sem o texto `apontarDownload`.
**Como aplicar:** nada no projeto; o motor traz. Avisar que um Chrome dedicado que já estava aberto continua baixando na Downloads até ser fechado (`node .claude/skills/conectar/scripts/abrir-chrome.mjs --fechar`) e aberto de novo.
**Como testar:** `node .claude/skills/conectar/scripts/abrir-chrome.mjs --sem-janela` abre o Chrome sem janela e diz a porta, e o `dados/chrome-perfil/Default/Preferences` tem `dados` e `navegador-saida` no `default_directory`.

## conexao-que-parou-se-conserta

**Desde:** 5.30
**Pra você:** Quando uma conexão para, a IA tenta consertar e te conta; com o Gmail ligado, ela lê sozinha o código que chega por email.
**O que é:** quando uma conexão que funcionava para, o robô investiga o que mudou, tenta consertar ou passa pra outro caminho da escada do `/conectar`, e conta à pessoa o que fez. O código de verificação que o site manda pro email o robô lê sozinho pelo conector do Gmail, com limites (só na conversa, só do próprio site, até 10 minutos); SMS e captcha seguem com a pessoa. Os degraus 5 e 6 deixam de dizer "provisório" e passam a dizer onde foram testados.
**Por quê:** antes, qualquer queda de conexão e todo código de verificação paravam o trabalho até a pessoa agir.
**Te afeta se:** o projeto tem `.claude/skills/conectar/SKILL.md` sem o texto `lê sozinho pelo conector do Gmail`.
**Como aplicar:** nada no projeto; o motor traz. Avisar que o código por email só funciona com o conector do Gmail ligado (item 3 do `/conectar`).
**Como testar:** abrir `.claude/skills/conectar/SKILL.md`, seção "Regras": tem a regra da conexão que parou e a do código por email.

## script-que-baixa-na-pasta-do-projeto

**Desde:** 5.31
**Pra você:** A rotina que baixa relatório ou planilha espera o arquivo chegar na pasta do projeto e avisa claro se ele não chegar.
**O que é:** o script de rotina que baixa um arquivo (relatório, planilha) espera ele chegar em `dados/navegador-saida/` pelo `baixarNaSaida` da lib do navegador, um download por vez, e para com aviso claro se o arquivo não chega. Quem abre o Chrome dedicado do Mercado Livre ou da mídia social ganha os mesmos avisos do `/conectar` quando ele já estava aberto.
**Por quê:** antes o script de rotina não tinha jeito seguro de pegar o que baixava.
**Te afeta se:** o projeto tem `.claude/skills/conectar/scripts/lib/navegador.mjs` sem o texto `baixarNaSaida`.
**Como aplicar:** nada no projeto; o motor traz.
**Como testar:** abrir `.claude/skills/conectar/referencias/navegador.md`: cita o `baixarNaSaida` e `dados/navegador-saida/`.

## trava-com-dono-e-download-pelo-chrome

**Desde:** 5.32
**Pra você:** Quando duas rotinas baixam arquivo ao mesmo tempo, cada uma pega só o próprio download, sem misturar relatório de uma com outra.
**O que é:** o script de rotina que baixa passa a página onde clica pro `baixarNaSaida`, e ele só aceita o download que começou naquela página depois do clique, pelo aviso do próprio Chrome. Download que estourou o prazo deixa a página marcada, e o script abre página nova pra tentar de novo. Todo script do navegador liga do mesmo jeito, então um não tira mais o arquivo do outro, e a aba que fica atrás de outra continua clicando.
**Por quê:** antes um download atrasado podia voltar como se fosse da chamada seguinte, e dois robôs juntos podiam baixar ao mesmo tempo.
**Te afeta se:** o projeto tem `.claude/skills/conectar/scripts/lib/navegador.mjs` sem o texto `.sabinos-baixando-vencido`.
**Como aplicar:** nada no projeto; o motor traz.
**Como testar:** abrir `.claude/skills/conectar/referencias/navegador.md`: cita `baixarNaSaida(acao, { pagina })`.

## orcamento-do-mes

**Desde:** 5.33
**Pra você:** Você define quanto quer gastar por mês com IA paga, vê quantos vídeos isso rende, e a IA para antes de estourar.
**O que é:** um orçamento do mês pro gasto com IA paga (imagem por IA, olho final do vídeo e vídeo do produto), em `_contexto/orcamento.md`, que o `/configurar-video` monta junto com a pessoa e que mostra quantos vídeos ele dá, em média. Quando um gasto não cabe no que sobrou do mês, o sistema para antes de gastar e explica. O "pode ir" de cada gasto continua.
**Por quê:** antes só havia um teto por vez (o `limite_gasto_usd`), e várias rodadas pequenas no mesmo mês passavam sem ninguém somar.
**Te afeta se:** o projeto tem `.claude/skills/configurar-video/` e não tem `_contexto/orcamento.md`.
**Como aplicar:** contar à pessoa que nada muda sozinho: sem orçamento, o `limite_gasto_usd` continua valendo como teto por vez, igual antes. Se ela quiser o orçamento do mês, rodar o passo "Orçamento do mês" do `/configurar-video`, que cria o arquivo. Com orçamento definido, o `limite_gasto_usd` deixa de valer pro gasto com IA (continua no arquivo, sem efeito) e quem limita é o orçamento.
**Como testar:** sem orçamento, `node .claude/skills/configurar-video/scripts/orcamento.mjs --saldo` responde `"tipo":"lote"`; com orçamento, responde `"tipo":"mes"` com o orçamento que a pessoa escolheu.

## travas-soltas

**Desde:** 5.41
**Pra você:** As travas param menos coisa que você mesmo pediu, seguram só o que não tem volta e dizem o nome de quem barrou.
**O que é:** as travas do kit ficam mais leves. Sai do `.claude/settings.json` a lista que proibia o assistente de ler o `.env`, as pastas de chave, a sessão do navegador, a semente de 2FA e o perfil do Chrome do dia a dia, sai a licença antes de ler o `.env` e sai o bloco que chamava a trava das ferramentas de fora toda vez que o Claude Code abria. Essa trava (`barrar-mcp`) passa a barrar só subir arquivo de senha ou de sessão logada pelo navegador, o lote do navegador num formato que ela não lê e a chamada que ela não entende: código na página, ferramenta nova do navegador, print fora da pasta de saída, ação em conta e o Chrome de outro projeto na porta deixam de parar. A trava de comando (`barrar-perigoso`) segue barrando o Git que joga trabalho fora, o comando que apaga o disco e o comando escondido em código; apagar pasta fora da pasta temporária passa a perguntar antes, mostrando o que vai sumir, e baixar e rodar script da internet ou ler o `.env` pelo terminal deixam de parar. Ela também lê o comando que vai dentro de outro programa que roda comando (como `bash -c "..."`, `powershell -Command "..."` ou `eval`) e o que roda o apelido do Git que começa com `!`: se o de dentro é perigoso, barra igual. Texto só citado, como a mensagem de um commit, segue sem leitura. Toda trava que barra diz o nome dela e da regra, e o assistente repete esse nome pra você.
**Por quê:** as travas paravam o trabalho em coisa que você mesmo pediu. Ficam as que seguram o que não tem volta.
**Te afeta se:** `node "<kit>/_ferramentas/atualizar-projeto.mjs" settings .` imprime uma linha que começa com `Sai (o kit tirou)`.
**Como aplicar:** conferir que o `.claude/hooks/barrar-mcp.mjs` do projeto já veio na versão nova (ele chega pelo componente `trava`, no `aplicar`; sem ele, parar e rodar o `aplicar` antes). Rodar `node "<kit>/_ferramentas/atualizar-projeto.mjs" settings .` e mostrar a saída: o antes, o depois e a linha `Sai (o kit tirou)`, que lista só regra que o kit pôs um dia, igual letra por letra. Regra que a pessoa escreveu fica. Com o sim, rodar de novo com `--gravar`. Avisar que vale a partir da próxima conversa.
**Como testar:** o `settings.json` é JSON válido, o comando `settings` rodado de novo sem `--gravar` não imprime a linha `Sai (o kit tirou)`, e `node -e "process.stdout.write(JSON.stringify({tool_name:'mcp__playwright__browser_file_upload',tool_input:{paths:['.env']}}))" | node .claude/hooks/barrar-mcp.mjs` sai com código 2 e uma mensagem que começa com `Barrada pela trava barrar-mcp, regra upload-de-senha`, e `echo '{"tool_name":"Bash","tool_input":{"command":"git reset --hard"}}' | node .claude/hooks/barrar-perigoso.mjs` sai com código 2 e uma mensagem que começa com `Barrada pela trava barrar-perigoso, regra git-joga-fora`.

## regra-travas

**Desde:** 5.41
**Pra você:** Quando uma trava barrar algo, a IA te diz qual foi e segue sozinha pro próximo passo, sem travar o trabalho à toa.
**O que é:** a regra da trava muda de nome e de jeito. Quando uma trava barrar, a IA diz o nome da trava e da regra ("Barrada pela trava X, regra Y") e decide sozinha o próximo passo, sem refazer a mesma ação por outro caminho. Só na regra erro-interno do `barrar-perigoso`, em que a trava não conseguiu ler o comando, ela pode reescrever ele mais simples ou usar uma ferramenta equivalente, e avisa você.
**Por quê:** a regra antiga mandava parar a cada barrada, e o trabalho travava à toa. O nome da trava diz pra você o que aconteceu.
**Te afeta se:** o `AGENTS.md` do projeto tem uma regra com o título `Trava de comando destrutivo.` em negrito (com ou sem número na frente) ou o texto "Barrou: parar e explicar".
**Como aplicar:** achar a regra pelo título **Trava de comando destrutivo.** e trocar o título e a frase pela regra **Travas.** do `_modelo/AGENTS.md` do kit, mantendo o número que ela tem no projeto. Mostrar o antes e o depois e gravar com o sim.
**Como testar:** `grep -c "Trava de comando destrutivo" AGENTS.md` dá 0, e o título `Travas.` aparece uma vez, em negrito, no `AGENTS.md`.

## regra-robo-agendado

**Desde:** 5.41
**Pra você:** Você aprova o robô agendado uma vez, vendo o que ele faz e quanto gasta, e ele roda sem pedir de novo.
**O que é:** a regra do gate humano ganha o robô do `/agendar`: o "pode ir" se dá na hora de agendar e vale pra toda execução dele.
**Por quê:** o robô roda sozinho, sem ninguém pra dizer "pode ir" a cada vez. Na hora de agendar, você vê o que ele faz e quanto gasta por rodada e por mês.
**Te afeta se:** a regra com o título **Gate humano.** do `AGENTS.md` do projeto não cita o `/agendar`.
**Como aplicar:** achar a regra pelo título **Gate humano.** e acrescentar no fim a frase do `_modelo/AGENTS.md` do kit que começa com "Robô do `/agendar`", sem tirar o que a pessoa escreveu. Mostrar o antes e o depois.
**Como testar:** a regra **Gate humano.** cita o `/agendar` uma vez.

## regra-senha-no-env

**Desde:** 5.41
**Pra você:** Sua senha de site fica guardada junto das chaves, e a IA usa ela pra entrar no site sem mostrar na conversa.
**O que é:** a senha de site passa a ir no `.env`, e a IA lê ela pra fazer o login no site, sem mostrar o valor no chat.
**Por quê:** com a senha no `.env`, a IA entra sozinha quando a sessão cai, e o captcha continua com você.
**Te afeta se:** a regra com o título **Chave no `.env`.** do `AGENTS.md` do projeto tem o texto "senha de site: ver `/conectar`" ou "Senha de site não se guarda".
**Como aplicar:** achar a regra pelo título **Chave no `.env`.** e trocar a frase dela por "Chave de API só no `.env`, nunca no chat; senha de site também: a IA lê pra usar, nunca mostra (`/conectar`).", sem mudar o número. Mostrar a troca e gravar com o sim.
**Como testar:** a regra **Chave no `.env`.** contém "a IA lê pra usar, nunca mostra", e `grep -c "senha de site: ver" AGENTS.md` dá 0.

## infra-senha-no-env

**Desde:** 5.41
**Pra você:** As anotações do projeto passam a dizer o mesmo que a regra: senha de site fica com as chaves, fora da conversa.
**O que é:** o aviso do topo do `_contexto/infra.md` passa a dizer que a senha de site também vai no `.env`, e que a IA lê de lá pra fazer o login, sem mostrar no chat.
**Por quê:** o aviso antigo dizia que senha de site não se guarda, e isso brigava com a regra **Chave no `.env`.** nova.
**Te afeta se:** o `_contexto/infra.md` do projeto tem o texto "Senha de site não se guarda".
**Como aplicar:** no `_contexto/infra.md` (arquivo da pessoa), trocar só a frase "Senha de site não se guarda, salvo na conta em que você ligar o relogin automático." por "Senha de site também vai no `.env`, nunca aqui: a IA lê de lá pra fazer o login e nunca mostra no chat.", sem mexer no resto do que a pessoa escreveu. Mostrar a troca e gravar com o sim.
**Como testar:** `grep -c "Senha de site não se guarda" _contexto/infra.md` dá 0, e o `infra.md` tem "Senha de site também vai no `.env`".

## pode-ir-acima-do-teto

**Desde:** 5.41
**Pra você:** Quando um gasto com IA passa do seu limite por vez, a IA mostra o valor e segue com o seu sim.
**O que é:** quando um gasto com IA paga passa do seu limite por vez (o `limite_gasto_usd`, ou US$ 4 sem ele), o sistema deixa de só parar: mostra o valor, pede o "pode ir" citando esse valor e, com o seu sim, segue. Vale pra imagem por IA, vídeo do produto, olho final do `/editar-video`, `/carrossel`, `/midia-social` e engenharia reversa. Vale também pro robô do `/agendar`: o "pode ir" que você dá na hora de agendar, com o valor por rodada na tela, libera cada rodada até esse valor, mesmo acima do limite por vez. Se o valor subir depois do sim, ele para: na conversa pergunta de novo, e o robô não gasta e te avisa. O orçamento do mês segue firme: o que não cabe no que sobrou do mês continua parando.
**Por quê:** antes, passar do limite por vez obrigava a dividir o trabalho em pedaços ou mexer no arquivo de configuração, mesmo com você querendo gastar aquele valor.
**Te afeta se:** o `.claude/skills/conectar/scripts/lib/orcamento.mjs` do projeto não tem o texto `acimaDoTetoUsd`, ou a cópia dele que o motor guardou nesta atualização (`.sabinos/antes-<versão nova>-*/arquivos/.claude/skills/conectar/scripts/lib/orcamento.mjs`) não tem esse texto. O motor troca o arquivo no Passo 4, antes desta lista, então é a cópia guardada que mostra que a mudança é nova pra pessoa.
**Como aplicar:** quando o `orcamento.mjs` novo chegou pelo motor, nada no projeto: contar à pessoa em uma frase que o limite por vez continua no mesmo lugar, e que acima dele o sistema agora pergunta com o valor, em vez de parar. Se ela ficou com a versão dela do `orcamento.mjs` no Passo 3 ("fica a sua"), a mudança não chegou: contar que acima do limite continua parando e perguntar se ela quer a nova; com o sim, rodar o Passo 4 de novo com esse caminho no `--tambem`.
**Como testar:** `grep -l acimaDoTetoUsd .claude/skills/conectar/scripts/lib/orcamento.mjs` imprime o caminho. Se a pessoa ficou com a versão dela, não imprime, e ela ouviu que acima do limite continua parando.

## regra-travas-apagar

**Desde:** 5.42
**Pra você:** Antes de apagar uma pasta ou algo sem volta, a IA te conta o que vai sumir e pergunta primeiro.
**O que é:** a regra **Travas.** ganha duas frases. Antes de apagar uma pasta fora da lista que apaga livre (`node_modules`, `dist`, `build`, `.next`, `__pycache__`), a IA escreve no chat o que tem nela e se aquilo se refaz ou é dado seu. E o que apaga de vez, sem volta pelo Git nem pela lixeira (`git branch -D`, `git worktree remove`, esvaziar a lixeira e cia.), passa a perguntar antes.
**Por quê:** a pergunta da trava aparece só pra você e não volta pra IA; com a avaliação escrita no chat, você decide sabendo o que vai sumir.
**Te afeta se:** a regra com o título **Travas.** do `AGENTS.md` do projeto não tem o texto `apaga-de-vez`.
**Como aplicar:** achar a regra pelo título **Travas.** e acrescentar no fim a frase do `_modelo/AGENTS.md` do kit que começa com "Antes de apagar pasta fora da lista" (até "(apaga-de-vez)."), sem tirar o que a pessoa escreveu e sem mudar o número. Mostrar o antes e o depois e gravar com o sim.
**Como testar:** a regra **Travas.** do `AGENTS.md` contém `apaga-de-vez` uma vez.

## permissao-por-area

**Desde:** 5.42
**Pra você:** Você pode dar à IA uma permissão escrita pra gastar com imagem e vídeo até um limite seu, sem ela te perguntar toda vez.
**O que é:** você passa a poder dar à IA uma permissão escrita, área por área, pra fazer uma coisa sem te perguntar a cada vez. Por enquanto ela vale pro gasto com IA paga (imagem, vídeo): até um limite em dólar que você escolhe, menor ou igual ao orçamento do mês, que segue valendo por cima, e a IA te avisa logo depois de cada gasto quanto foi e quanto sobra. A permissão mora num arquivo novo, o `_contexto/autonomia.md`, que nasce vazio (vazio quer dizer que a IA pergunta sempre, igual antes), e cada gravação nele passa pela trava (desde a 5.62, pelo fiscal da trava, com a frase da pessoa). Junto: a regra **Gate humano.** ganha as exceções escritas (a permissão, o uso dentro da assinatura do Claude e do Codex e atualizar ferramenta), a **Custo de API registrado.** avisa logo depois quando o gasto foi pela permissão, a **Camadas de regra.** ganha a ordem de quem vale mais, o "só faz" da **Pedido vago** pergunta uma vez se vale pra sempre, e o `.claude/settings.json` ganha uma lista curta de comandos do kit que rodam direto, sem pedir licença.
**Por quê:** antes, todo gasto parava pra perguntar, mesmo o pequeno que você já tinha topado. Com a permissão escrita, a IA segue dentro do limite, e o orçamento do mês continua valendo por cima.
**Te afeta se:** o projeto não tem o arquivo `_contexto/autonomia.md`, ou a regra com o título **Gate humano.** do `AGENTS.md` do projeto não tem o texto `autonomia.md`.
**Como aplicar:** em quatro partes, cada uma com o antes e o depois na tela e gravada com o sim. (1) Criar o `_contexto/autonomia.md` igual ao do `_modelo/_contexto/` do kit, vazio como está. (2) No `AGENTS.md`, achar cada trecho pelo título da regra ou pelo começo da linha e pôr o texto do `_modelo/AGENTS.md` do kit, sem mudar número e sem tirar o que a pessoa escreveu: a linha do Mapa "o que a IA faz sem perguntar, e até quanto", a linha de destino "permissão dada ou tirada", a leitura do começo de conversa (ganha o `autonomia.md`), a frase "Exceções: gasto dentro da permissão escrita" da regra **Gate humano.**, o "ou logo depois quando foi pela permissão" da **Custo de API registrado.**, a frase "perguntar uma vez se vale pra sempre" da **Pedido vago** e a frase "Precedência: primeiro o que nunca se delega" da **Camadas de regra.**. (3) Rodar `node "<kit>/_ferramentas/atualizar-projeto.mjs" settings .`, mostrar a linha `Falta` (a lista `allow` e, se o projeto ainda não tem, o aviso de fechamento da entrada `aviso-fechamento`, que entra junto pelo mesmo comando) e, com o sim, rodar de novo com `--gravar`; se o `--gravar` parar com `falta o .claude/hooks/aviso-fechamento.mjs`, rodar o `aplicar` antes e repetir. Dizer que a lista `allow` só passa a valer depois que a pessoa responde que confia na pasta, e que com as perguntas desligadas ela não muda nada; quando o aviso de fechamento entrou junto, contar também o que ele faz, com as palavras da entrada `aviso-fechamento`: avisa ao abrir a conversa os dias do diário sem fechar, conta só os dias a partir desta atualização e vale a partir da próxima conversa. (4) Contar que nada muda sozinho: com o arquivo vazio a IA pergunta igual antes, e o limite do gasto sozinho entra pelo passo do orçamento do mês do `/configurar-video`. Uma vez só, valendo pra todos os projetos: se o bloco do `~/.claude/CLAUDE.md` entre `<!-- sabinos:inicio -->` e `<!-- sabinos:fim -->` ainda não tem "permissão escrita" na linha do gate humano, seguir a seção "Bloco global" de `<kit>/.claude/skills/atualizar-kit/SKILL.md`.
**Como testar:** o `_contexto/autonomia.md` existe com o bloco `autonomia`, a regra **Gate humano.** do `AGENTS.md` tem `autonomia.md`, e o comando `settings` rodado de novo sem `--gravar` não lista nenhuma regra `allow` na linha `Falta` (quando a pessoa disse sim).

## worktree-fora-do-backup

**Desde:** 5.43
**Pra você:** A cópia extra do projeto que o app do Claude cria deixa de ir pro backup no GitHub, que fica mais limpo.
**O que é:** a cópia do projeto que o app do Claude cria quando o Worktree está ligado (a pasta `.claude/worktrees/`) sai do GitHub.
**Por quê:** guardada no backup, ela entra como um ponteiro quebrado pra outra cópia do projeto, que não restaura nada e suja o GitHub.
**Te afeta se:** o `.gitignore` do projeto não tem `.claude/worktrees/`, ou `git ls-files .claude/worktrees` lista algum arquivo.
**Como aplicar:** acrescentar `.claude/worktrees/` ao `.gitignore`, no bloco "Bloqueio de proposito" (sem ele, no fim do arquivo, depois de toda linha que começa com `!`); se o `git ls-files .claude/worktrees` listou algo, rodar `git rm -r --cached .claude/worktrees`, que tira do controle do git sem apagar nada do disco. Dizer isso à pessoa com essas palavras antes.
**Como testar:** `git ls-files .claude/worktrees` não lista nada.

## mcp-pelo-script

**Desde:** 5.43
**Pra você:** O navegador da IA passa a ser ligado pelo próprio projeto, e a IA te ajuda a tirar uma configuração antiga que atrapalhava.
**O que é:** os servidores do navegador (`playwright` e `navegador`) e o `context7` passam a ser ligados pelo script do kit `node .claude/skills/conectar/scripts/ligar-mcp.mjs ligar <nome>`, que grava a definição no `.mcp.json` do projeto e a aprovação no `settings.json` da pasta `.claude` do usuário, sem chave nenhuma.
**Por quê:** o comando de adicionar do Claude Code grava no `.claude.json` do usuário, que guarda dado da conta e o próprio Claude Code reescreve com a sessão aberta. A definição antiga que ficou lá (o escopo local do projeto) vence a do `.mcp.json` pelo nome, inteira: quem ligou o `navegador` pelo comando antigo seguiria com a porta velha.
**Te afeta se:** `node .claude/skills/conectar/scripts/ligar-mcp.mjs listar` imprime uma linha com `escopo local` ou com `escopo do usuario`, ou o `desligar` avisou que o servidor `segue carregando`.
**Como aplicar:** pra cada nome dessas linhas, dizer à pessoa que a definição antiga sai do `.claude.json` dela e a nova entra pelo script, e com o sim rodar no terminal, na raiz do projeto, `claude mcp remove <nome> -s local` (linha de `escopo local`) ou `claude mcp remove <nome> -s user` (linha de `escopo do usuario`; esse vale em todo projeto da pessoa, dizer isso antes) e depois `node .claude/skills/conectar/scripts/ligar-mcp.mjs ligar <nome>`. Se a pessoa estava desligando, para no `remove`, sem o `ligar`. Sem o sim, nada muda e o servidor segue como estava.
**Como testar:** `node .claude/skills/conectar/scripts/ligar-mcp.mjs listar` mostra o nome como ligado e aprovado (ou some, se foi desligado), sem a linha de `escopo local` nem a de `escopo do usuario`. Avisar que vale depois de esperar terminar o que roda nas outras conversas e fechar de vez o programa onde você conversa comigo (VS Code: fecha todas as janelas; app do Claude: ícone perto do relógio, botão direito, Sair; no Mac, Cmd+Q nos dois) e abrir de novo nesta pasta, numa conversa nova. Gerenciador de Tarefas só se não fechar. Na fala, o parêntese leva só o programa em uso, lido pelo shell (`echo "$CLAUDE_CODE_ENTRYPOINT"` no Bash, `$env:CLAUDE_CODE_ENTRYPOINT` no PowerShell): `claude-vscode`, só o VS Code; começando com `claude-desktop`, só o app; vazio ou outro valor, os dois.

## aviso-fechamento

**Desde:** 5.43
**Pra você:** Ao abrir a conversa, a IA avisa quais dias ficaram sem fechar no diário e oferece fechar na hora.
**O que é:** ao abrir a conversa, o assistente avisa quais dias do diário ficaram com trabalho sem fechar pelo `/atualizar` e oferece fechar agora ou dispensar; antes de compactar a conversa, ele guarda esses dias no resumo. Conta só os dias a partir desta atualização.
**Por quê:** o que foi feito numa conversa que ninguém fechou fica fora do diário e do `agora.md`, e o app apaga a conversa antiga depois de um tempo.
**Te afeta se:** o `.claude/settings.json` do projeto não cita `aviso-fechamento`.
**Como aplicar:** conferir que o `.claude/hooks/aviso-fechamento.mjs` existe no projeto (ele chega pelo componente `nucleo`, no `aplicar`; sem ele, parar e rodar o `aplicar` antes). Rodar `node "<kit>/_ferramentas/atualizar-projeto.mjs" settings .`, mostrar a saída (o antes e o depois) e, com o sim, rodar de novo com `--gravar`. Se a linha `Falta` trouxer também a caixinha `ask` do `autonomia.md` ou regras `allow` (da entrada `permissao-por-area`), contar que elas entram junto pelo mesmo comando e que a lista `allow` só passa a valer depois que a pessoa responde que confia na pasta. Avisar que vale a partir da próxima conversa.
**Como testar:** o `settings.json` é JSON válido e cita `aviso-fechamento` uma vez em cada um dos dois blocos (o de abrir a conversa e o de antes de compactar), e `echo "" | node .claude/hooks/aviso-fechamento.mjs` sai com código 0 sem imprimir nada.

## backup-pasta-mae

**Desde:** 5.43
**Pra você:** O backup automático passa a cobrir a pasta-mãe e cada projeto dentro dela, e avisa quando algum arquivo ficou de fora.
**O que é:** o backup automático da pasta-mãe passa a rodar pelo `_ferramentas/backup-pasta-mae.mjs`, que sobe a pasta-mãe e depois cada projeto que mora dentro dela, e avisa pelo `.backup-falhou` da pasta-mãe quando um arquivo dela fica fora do backup.
**Por quê:** o `/atualizar-kit` e o `/novo-projeto` rodam pela pasta-mãe e deixam o projeto mexido, e o backup do projeto só rodava com o projeto aberto.
**Te afeta se:** o `../.claude/settings.json` da pasta-mãe existe e o hook do fim de cada resposta dele não cita `backup-pasta-mae.mjs`.
**Como aplicar:** nada no projeto; o `/atualizar-kit` troca esse hook da pasta-mãe no passo dos arquivos misturados, com o antes e o depois e o sim da pessoa. Se a pasta-mãe ainda não passou pelo `/atualizar-kit` desta versão, dizer à pessoa que o backup dela muda quando ela rodar o `/atualizar-kit` lá.
**Como testar:** `node -e "const s=require('fs').readFileSync('../.claude/settings.json','utf8');process.exit(s.includes('backup-pasta-mae.mjs')?0:1)"` sai com código 0.

## dois-caminhos

**Desde:** 5.45
**Pra você:** O SabinOS funciona e te orienta certo tanto no VS Code quanto no app do Claude.
**O que é:** O SabinOS agora funciona e fala certo nos dois programas: no VS Code com a extensão do Claude e no app do Claude (aba Code). Quem instalou pelo VS Code segue recebendo atualização como antes.
**Por quê:** as frases de fechar o programa, abrir a pasta e achar a lista de conversas falavam só do VS Code, e quem usa o app ficava com o caminho errado.
**Te afeta se:** o `.claude/skills/conectar/scripts/lib/navegador.mjs` do projeto não tem o texto `fraseSair`, ou a cópia dele que o motor guardou nesta atualização (`.sabinos/antes-<versão nova>-*/arquivos/.claude/skills/conectar/scripts/lib/navegador.mjs`) existe e não tem esse texto. O motor troca o arquivo no Passo 4, antes desta lista, então é a cópia guardada que mostra que a mudança é nova pra pessoa; sem a cópia, o arquivo não mudou nesta atualização e a entrada não afeta por ela.
**Como aplicar:** nada no projeto: contar à pessoa a frase do "O que é", com essas palavras, uma vez só na conversa (atualizando vários projetos de uma vez, só no primeiro). Se ela ficou com a versão dela do `navegador.mjs` no Passo 3 ("fica a sua"), contar também que o aviso de religar o navegador segue falando só do VS Code até ela aceitar a versão nova.
**Como testar:** `grep -l fraseSair .claude/skills/conectar/scripts/lib/navegador.mjs` imprime o caminho. Se a pessoa ficou com a versão dela, não imprime, e ela ouviu que o aviso do navegador segue o de antes.

## gate-anuncio-e-pergunta-ml

**Desde:** 5.46
**Pra você:** Mudança antiga já desfeita numa versão seguinte: criar o anúncio pausado e responder a pergunta do comprador no Mercado Livre não pedem mais permissão, e você não precisa fazer nada.
**O que é:** a regra **Gate humano.** ganha duas ações no Mercado Livre que a permissão escrita do `_contexto/autonomia.md` pode cobrir: criar o anúncio já pausado (área `anuncio-ml`, ação `criar-pausado`) e responder a pergunta do comprador pelo `responder-ml.mjs` (área `atendimento-ml`, ação `responder-pergunta`). Sem essa permissão, nada muda: o anúncio espera o seu sim e a resposta fica de rascunho pra você mandar.
**Por quê:** a regra antiga só tinha o gasto como exceção, e a IA ia perguntar de novo mesmo com a permissão dada por você.
**Te afeta se:** nunca. Aposentada na 5.66: criar o anúncio pausado e responder a pergunta do comprador pelo `responder-ml.mjs` deixaram de pedir permissão, e a entrada `ml-sem-permissao` tira da regra **Gate humano.** o trecho que esta entrada punha.
**Como aplicar:** nada.
**Como testar:** nada.

## segunda-opiniao-risco-alto

**Desde:** 5.46
**Pra você:** A revisão extra da IA entra só no que é arriscado ou quando você pede, poupando tempo e uso do seu plano.
**O que é:** a `/segunda-opiniao` passa a entrar sozinha só no que é de risco alto (o que não tem volta, gasto fora da permissão, publicar, mandar pra fora), uma vez quando nasce uma permissão nova no `_contexto/autonomia.md`, e quando você pede. O que tem volta segue sem revisão.
**Por quê:** cada revisão demora e gasta do seu plano, e a linha antiga mandava revisar até o que se desfaz fácil.
**Te afeta se:** a linha da seção Gatilhos do `AGENTS.md` do projeto que cita `/segunda-opiniao` não tem o texto `risco alto`.
**Como aplicar:** achar na seção Gatilhos a linha que cita `/segunda-opiniao` e trocar ela pela linha do `_modelo/AGENTS.md` do kit que começa com "- vai pedir o ok de algo de risco alto". Mostrar o antes e o depois e gravar com o sim.
**Como testar:** a linha de Gatilhos que cita `/segunda-opiniao` tem `risco alto` e `permissão nova`, e `grep -c "apaga ou muda estrutura" AGENTS.md` dá 0.

## marca-da-barrada

**Desde:** 5.46
**Pra você:** Quando uma trava atrapalha algo que você queria fazer de verdade, a IA anota e depois propõe soltar, com você decidindo.
**O que é:** quando uma trava ou uma regra barra o que você queria de fato fazer, a IA anota uma lição com a marca `[trava X/regra Y]`. Com duas lições da mesma marca, o `/atualizar` propõe soltar a trava ou a regra, e quem decide é você. Entra uma frase na regra **Loop de lições.** e uma na regra **Travas.**.
**Por quê:** sem a marca, a trava que atrapalha o uso de verdade nunca chega à proposta de soltar do `/atualizar`.
**Te afeta se:** o `AGENTS.md` do projeto não tem o texto `[trava X/regra Y]`.
**Como aplicar:** achar a regra pelo título **Loop de lições.** e acrescentar no fim a frase do `_modelo/AGENTS.md` do kit que começa com "Barrada de uso legítimo"; achar a regra pelo título **Travas.** e acrescentar no fim a frase que começa com "Uso legítimo barrado". Sem tirar o que a pessoa escreveu e sem mudar número. Mostrar o antes e o depois e gravar com o sim.
**Como testar:** o texto `[trava X/regra Y]` aparece duas vezes no `AGENTS.md`, uma na regra **Loop de lições.** e uma na regra **Travas.**.
## nomes-da-marca

**Desde:** 5.47
**Pra você:** Os nomes da sua marca e produtos saem escritos certinho na legenda dos seus vídeos, a partir de uma lista sua.
**O que é:** arquivo novo `marca/nomes.md`, com os nomes próprios que aparecem na fala dos seus vídeos (marca, produto, loja, pessoa). A `/editar-video` passa a lista pro programa que transcreve e confere a legenda contra ela, pra cada nome sair escrito do jeito certo.
**Por quê:** o programa que transcreve erra nome próprio ("Cláudio" no lugar de "Claude", nome em minúscula, nome partido em duas palavras), e o erro ia direto pra legenda.
**Te afeta se:** o projeto tem a pasta `.claude/skills/editar-video/` e não tem o arquivo `marca/nomes.md`.
**Como aplicar:** copiar o `_modelo/marca/nomes.md` do kit pra `marca/nomes.md` do projeto, como está. Pasta aberta pelo `/novo-projeto` dentro do projeto não leva o arquivo: a lista fica só no projeto-pai, onde o vídeo é editado. Outra loja da mesma marca, em projeto próprio, copia o `marca/nomes.md` do projeto irmão. Perguntar à pessoa quais nomes ela fala nos vídeos e pôr um por linha embaixo de `## Nomes`, começando com "- ", com o sim dela.
**Como testar:** o arquivo `marca/nomes.md` existe e tem a linha `## Nomes`.

## print-sem-voce

**Desde:** 5.47
**Pra você:** O print de página que vai pro seu vídeo é conferido pra não mostrar seu nome ou sua conta aberta.
**O que é:** o print de página da `/editar-video` tenta primeiro sem janela. Se o site barra, tenta com a sua sessão no Chrome dedicado e, por último, com janela. Ele só usa a sua sessão quando sabe o que procurar no print pra conferir que ele não mostra você: o `ALUNO_NOME` ou o `ALUNO_EMAIL` do `.env` (os dois opcionais) ou o email de uma linha de login do `.env` (como o `ML_USUARIO`). Sem nada disso, ele pula a sua sessão. No Mercado Livre ele nunca usa a sua sessão: se as duas tentativas falham, ele te pede o print.
**Por quê:** print tirado com a sua conta aberta pode mostrar o seu nome no canto da página, e esse print vai pro vídeo publicado.
**Te afeta se:** o projeto tem a pasta `.claude/skills/editar-video/` e o `.env` do projeto não tem as linhas `ALUNO_NOME` e `ALUNO_EMAIL`.
**Como aplicar:** contar à pessoa que ela pode pôr o nome e o email dela no `.env` como `ALUNO_NOME` e `ALUNO_EMAIL`, e que ela mesma escreve os dois no arquivo. A IA nunca pede o valor na conversa, nunca escreve no `.env` e nunca mostra o que está lá. Sem as duas linhas e sem email de login no `.env`, o print nunca usa a sua sessão.
**Como testar:** o arquivo `.claude/skills/editar-video/scripts/print-pagina.mjs` do projeto tem o texto `ALUNO_NOME`.

## clipe-com-som

**Desde:** 5.47
**Pra você:** Seu vídeo pode ganhar um clipe com o som original no meio da fala, com crédito na tela e voz certinha com a boca.
**O que é:** a `/editar-video` passa a pôr no meio da fala um clipe com o som original (um trecho de entrevista, de filme, de outro vídeo): a sua fala para, o clipe toca com o som dele e a fala volta de onde parou. Antes de montar, ela pergunta de onde vem a permissão de usar o clipe e põe o crédito na tela. Junto veio o conserto da boca e voz descoladas no vídeo de celular.
**Por quê:** clipe com o som original prende mais que o clipe mudo por cima da fala, e o vídeo de celular saía com a voz uns 70 milissegundos fora da boca.
**Te afeta se:** o projeto tem a pasta `.claude/skills/editar-video/`.
**Como aplicar:** o `/atualizar-sabinos` já traz o motor novo junto com a skill; não precisa instalar nada de novo. Contar à pessoa, numa frase, que agora dá pra pedir "põe esse clipe com o som dele no meio do vídeo".
**Como testar:** o arquivo `.claude/skills/editar-video/motor/scripts/buraco.py` existe no projeto.

## modelo-sem-cor-herdada

**Desde:** 5.48
**Pra você:** Sem guia visual preenchido, seus slides e propostas saem com visual neutro, e cor ou fonte nova só entra com o seu ok.
**O que é:** quando o guia visual da marca está vazio, os comandos de slide e de proposta passam a fazer um visual limpo e neutro, e cor e fonte novas só entram no guia com o seu ok.
**Por quê:** todo projeto sem guia saía com a mesma cor e a mesma fonte, que você nunca escolheu.
**Te afeta se:** o projeto tem `.claude/skills/slide/SKILL.md` com uma linha que começa com "Se estiver vazio, usar padrão", ou `.claude/skills/proposta-comercial/SKILL.md` com uma linha que começa com "- Se design guide estiver vazio, usar".
**Como aplicar:** trocar só essa linha pela do modelo novo do kit: no slide, a linha que começa com "Se estiver vazio:" em `_modelo/templates/skills/slide.md`; na proposta, a que começa com "- Se o design guide estiver vazio:" em `_modelo/templates/skills/proposta-comercial.md`. O resto do comando foi ajustado pro seu negócio e fica. Mostrar o antes e o depois e gravar com o sim.
**Como testar:** a linha velha sumiu do arquivo do projeto e a nova está no lugar dela.

## contexto-sem-duplicata

**Desde:** 5.48
**Pra você:** A IA não guarda o mesmo preço ou fornecedor duas vezes: quando algo muda, ela troca o dado velho pelo novo e te mostra.
**O que é:** antes de gravar uma linha nova no `empresa.md`, no `estrategia.md`, no `ferramentas.md` ou em `pessoas/` (preço, fornecedor, prazo), a IA procura no arquivo uma linha sobre o mesmo assunto. Se for igual, não grava de novo; se mudou, troca a velha pela nova e te mostra o antes e o depois.
**Por quê:** a regra antiga mandava sempre acrescentar linha, e o arquivo podia ficar com dois preços do mesmo produto, e a IA podia usar o velho.
**Te afeta se:** a seção Tabela de destinos do `AGENTS.md` do projeto não tem o texto `mesmo assunto`.
**Como aplicar:** na seção Tabela de destinos do `AGENTS.md`, trocar a frase "Sempre linha nova, mostrando o que entrou." (em projeto mais antigo, "Sempre linha nova, sem reformatar o arquivo, mostrando o que entrou.") pela frase do `_modelo/AGENTS.md` do kit que começa com "Linha nova, mostrando o que entrou". Mostrar o antes e o depois e gravar com o sim.
**Como testar:** a seção Tabela de destinos do `AGENTS.md` tem `mesmo assunto` e não tem `Sempre linha nova`.

## proposta-da-reuniao

**Desde:** 5.48
**Pra você:** Cole o texto da reunião e a proposta sai pronta, perguntando só o que falta e guardada na pasta do cliente.
**O que é:** o comando de proposta passa a montar a proposta com o que você já tem (um texto solto ou a transcrição da reunião colada no chat) e com o `contexto.md` e o `andamento.md` da pasta do cliente, quando ela existe, e só pergunta o que falta, uma coisa por vez. A proposta pronta fica na pasta do cliente.
**Por quê:** antes ele fazia cinco perguntas seguidas mesmo quando a resposta já estava na reunião ou na pasta do cliente, e guardava toda proposta numa pasta só.
**Te afeta se:** o projeto tem `.claude/skills/proposta-comercial/SKILL.md` com a linha `1. "Nome do cliente e empresa?"`.
**Como aplicar:** trocar só o "Passo 1" e a linha que começa com "Salvar" do "Passo 4" pelos do modelo novo do kit, em `_modelo/templates/skills/proposta-comercial.md`. O resto do comando foi ajustado pro seu negócio e fica. Mostrar o antes e o depois e gravar com o sim.
**Como testar:** o arquivo do projeto não tem mais a linha `1. "Nome do cliente e empresa?"` e o Passo 1 cita o `andamento.md`.

## guia-visual-so-a-marca

**Desde:** 5.48
**Pra você:** O visual copiado de um site traz só cores, fontes e logo, e seus posts e carrosséis deixam de sair com cara de site.
**O que é:** o guia visual da marca ganha um aviso no topo dizendo que cor, fonte e logo valem pra tudo que sai pra fora, e a seção de cantos, sombra e botão vira opcional, vazia no normal. O visual tirado de um site traz só a marca (cores, fontes, logo e o clima), sem o jeito da página.
**Por quê:** o visual tirado do site trazia junto canto, sombra e botão da página, e todo post e carrossel saía com cara de site.
**Te afeta se:** o projeto tem `marca/design-guide.md` sem a linha que começa com `> **Pra IA:**`.
**Como aplicar:** acrescentar a linha que começa com `> **Pra IA:**` do `_modelo/marca/design-guide.md` do kit logo depois do aviso do topo e, se o arquivo tiver o título `## Elementos-chave`, trocar por `## Elementos-chave (opcional)` com a nota que vem embaixo dele no modelo. O que você já preencheu fica. Mostrar o antes e o depois e gravar com o sim.
**Como testar:** o `marca/design-guide.md` tem a linha que começa com `> **Pra IA:**`.

## bem-vindo-backup-honesto

**Desde:** 5.49
**Pra você:** A página de boas-vindas só diz que o backup vai sozinho pro GitHub quando ele está ligado, então você sabe se está guardado.
**O que é:** a página de boas-vindas (`bem-vindo.html`) passa a dizer a verdade sobre o backup: só fala que ele manda sozinho pro GitHub quando o GitHub está ligado e o backup automático também.
**Por quê:** a página dizia que o backup mandava sozinho pro GitHub desde o primeiro dia, e quem ainda não ligou o GitHub achava que o trabalho já estava guardado na nuvem.
**Te afeta se:** o projeto tem `bem-vindo.html` com a frase `O backup manda sozinho pro GitHub ao fim de cada resposta.` e o GitHub ainda não está ligado no projeto (`git rev-parse --show-prefix` sai com texto ou erro, porque a pasta está dentro de outra, ou `git remote get-url origin` dá erro) ou a regra 5 do `AGENTS.md` diz que não existe backup automático.
**Como aplicar:** trocar só essa frase do `bem-vindo.html`. Com o backup automático ligado e sem GitHub: `O backup no GitHub ainda não está ligado: o <b>/syncar</b> liga ele uma vez, e daí em diante ele manda sozinho ao fim de cada resposta.` Com o backup automático desligado: `O backup automático ficou desligado, como você escolheu: o <b>/syncar</b> guarda no GitHub quando você chamar.` Mostrar o antes e o depois e gravar com o sim.
**Como testar:** o `bem-vindo.html` não tem mais a frase `O backup manda sozinho pro GitHub ao fim de cada resposta.`

## otimizar-pc-faxina-funda

**Desde:** 5.50
**Pra você:** O `/otimizar-pc` acha mais lixo, descobre quem enche o disco sozinho e não pede mais a senha de administrador à toa.
**O que é:** a skill `/otimizar-pc` ganha um raio-X mais rápido (uns 2 minutos) que mostra o que foi gravado nos últimos 7 dias e as travas que deixam o disco encher de novo, mais caches no bloco 1, três blocos novos (VS Code, dado frio pro HD e programa sem uso) e um jeito único de rodar o que pede administrador, que confere o script antes de abrir o UAC e mostra só o resultado desta rodada. O modelo que a `/pauta` usa pra transcrever passa a ser poupado e só sai se você aprovar à parte.
**Por quê:** o raio-X antigo não enxergava parte do perfil do usuário nem quem enchia o disco de novo depois da faxina, e um erro no script de administrador só aparecia depois de você aprovar o UAC, sem log nenhum.
**Te afeta se:** o projeto tem a pasta `.claude/skills/otimizar-pc/` e não tem o arquivo `.claude/skills/otimizar-pc/scripts/elevar.ps1`.
**Como aplicar:** trocar a pasta `.claude/skills/otimizar-pc/` do projeto inteira pela `_modelo/.claude/skills/otimizar-pc/` do kit. Mostrar à pessoa que a pasta vai ser trocada e trocar com o sim.
**Como testar:** existem `.claude/skills/otimizar-pc/scripts/elevar.ps1` e `.claude/skills/otimizar-pc/scripts/limpar-vscode.ps1`, e o `SKILL.md` da skill cita `-ManterHuggingFace`.

## skill-diretoria

**Desde:** 5.53
**Pra você:** Antes de gastar, contratar ou assinar, a IA pode reunir a Diretoria do seu negócio: dinheiro, vendas, operação e regras olham o seu projeto e você recebe uma resposta só, com a conta e o risco à vista.
**O que é:** comando novo, `/diretoria`, com o agente `diretoria-cadeira`, que só lê arquivo. Até quatro cadeiras leem o projeto cada uma pelo seu ângulo, o Pé no Chão procura o que todas deixaram passar, e a resposta sai em quatro partes (o que eu vejo, o que eu faria, o que pode dar errado, próximo passo). Ela só roda com o seu sim, depois do aviso de custo (de 10 a 20 conversas normais). A IA oferece quando você vai gastar, contratar ou assinar, no check-up do mês do negócio, quando o negócio muda de fase e no "Como foi?" de uma decisão antiga da Diretoria. Cada reunião fica guardada em `_memoria/diretoria/`.
**Por quê:** quem toca o negócio sozinho decide preço, gasto e contratação olhando de um ângulo só; num teste com 12 negócios inventados, a reunião achou o problema escondido em 10 casos, contra 7 de uma conversa comum.
**Te afeta se:** o projeto não tem `.claude/skills/diretoria/`.
**Como aplicar:** dizer em uma frase o que a Diretoria faz e quanto custa cada reunião, e perguntar se entra. Com o sim, refazer o plano do Passo 3 com `--componentes diretoria` (somado a qualquer outro componente já escolhido) e aplicar. Se existir `~/.claude/skills/diretoria/` (um conselheiro com esse apelido, feito antes), avisar que ele roda no lugar do `/diretoria` do projeto e oferecer trocar o apelido dele pela `/clonar-especialista`. Sem o sim, nada muda.
**Como testar:** `.claude/skills/diretoria/SKILL.md` e `.claude/agents/diretoria-cadeira.md` existem no projeto.

## contexto-gavetas

**Desde:** 5.54
**Pra você:** O que você contou no começo (cliente, concorrentes, números, a regra do seu ramo e o que mais trava o crescimento) passa a ficar guardado no projeto, onde os comandos leem.
**O que é:** gavetas novas no `_contexto/empresa.md` (`## Cliente e concorrência`, `## Diferencial`, `## Números` e `## Regra do ramo`, mais a linha `Perfil:` no `## Quem é`) e no `_contexto/estrategia.md` (`## Gargalo`). O `/copy-venda`, o `/mapear` e a `/analisar-catalogo` passam a ler a regra do ramo, o diferencial e os concorrentes dali.
**Por quê:** essas respostas ficavam só no `RESPONDA-AQUI.txt` da pasta-mãe, que o projeto não lê, e a regra do ramo regulado se perdia depois do primeiro dia.
**Te afeta se:** o `_contexto/empresa.md` do projeto não tem a linha `## Regra do ramo`, ou o `_contexto/estrategia.md` não tem a linha `## Gargalo`.
**Como aplicar:** acrescentar as gavetas que faltam, cada uma com no máximo duas linhas (uma em `## Números` e em `## Diferencial`; ramo sem regra fica "sem regra especial"). A linha `Perfil:` sai da tabela "Perfil, pela 9 e pela 16" do Passo 0 do `/setup` do kit, com a 9 e a 16 do `../RESPONDA-AQUI.txt` quando servem a este projeto; sem elas, perguntar a 9 e a 16 numa mensagem, com os botões de lá, e aplicar a tabela. A palavra vai escrita igual: `agencia`, `freelancer`, `solopreneur`, `criador`, `empresa` ou `profissional`. Quando o `../RESPONDA-AQUI.txt` da pasta-mãe tem as respostas (a 5 dos números, a 7 da regra do ramo, a 8 do cliente, a 10 dos concorrentes e a 13 do gargalo) e o negócio da resposta 1 é o mesmo do `## Quem é` do projeto, propor o texto de cada gaveta tirado de lá, numa mensagem só, e gravar com o sim; a regra do ramo se confirma à parte, porque muda o que toda skill pode escrever. Projeto aberto depois pelo `/novo-projeto` costuma ser outro negócio: aí as respostas de lá não servem. Sem resposta que sirva, perguntar numa mensagem. Gaveta que a pessoa não quer preencher agora fica com "ainda não contou".
**Como testar:** o `empresa.md` tem `## Cliente e concorrência`, `## Diferencial`, `## Números`, `## Regra do ramo` e a linha `Perfil:`, e o `estrategia.md` tem `## Gargalo`.

## skill-conselho

**Desde:** 5.56
**Pra você:** Quando o negócio cresceu aos pedaços e você já não sabe quem passa o quê pra quem, o Conselho olha como as áreas e os processos do projeto se ligam, arruma o que é seguro e te pergunta o resto.
**O que é:** comando novo, `/conselho`, com o agente `conselho-conselheiro`, que só lê arquivo. Quatro papéis (como o trabalho passa de mão em mão, ferramentas e dados, o que depende só do dono e, por último, o que quebra junto) leem o projeto. O que é seguro (uma linha no `empresa.md`, no `ferramentas.md`, no `automacoes.md`, uma tarefa nova) a conversa já arruma, guardando antes uma cópia do arquivo; o que mexe em dinheiro, permissão, skill, rotina ou apaga alguma coisa vira pergunta. "Volta o que o conselho mudou" desfaz tudo, até numa conversa nova. Só roda com o seu sim, depois do aviso de custo (umas 10 conversas normais, ou mais num projeto com muita história). Cada reunião fica guardada em `_memoria/conselho/`. Na pasta-mãe o mesmo comando olha como os projetos se ligam, sem mexer dentro de nenhum (chega pelo `/atualizar-kit`).
**Por quê:** a `/diretoria` decide uma coisa cara olhando o tema de cada área; faltava quem olhasse as ligações entre as áreas, onde a rotina esquecida, a conta repetida e o fornecedor que só o dono conhece ficam escondidos.
**Te afeta se:** o projeto não tem `.claude/skills/conselho/`.
**Como aplicar:** dizer em uma frase o que o Conselho faz e quanto custa cada reunião, e perguntar se entra. Com o sim, refazer o plano do Passo 3 com `--componentes conselho` (somado a qualquer outro componente já escolhido) e aplicar. Se existir `~/.claude/skills/conselho/` (um conselheiro com esse apelido, feito antes), avisar que ele roda no lugar do `/conselho` do projeto e oferecer trocar o apelido dele pela `/clonar-especialista`. Pasta `.claude/agents/` criada agora pede reiniciar o Claude Code antes da primeira reunião. Sem o sim, nada muda.
**Como testar:** `.claude/skills/conselho/SKILL.md`, `.claude/skills/conselho/scripts/copia.mjs` e `.claude/agents/conselho-conselheiro.md` existem no projeto.

## trava-com-fiscal

**Desde:** 5.62
**Pra você:** A trava de comando para de abrir caixinha pra você: na dúvida, ela pergunta a um segundo Claude da sua assinatura, que diz pode ou não pode na hora.
**O que é:** a trava `barrar-perigoso` deixa de perguntar. O que ela sabe que é perigoso (apagar a raiz, a pasta do projeto ou o `.git`, mexer pelo terminal no `_contexto/autonomia.md`) ela barra sozinha. Na dúvida (apagar uma pasta, rodar um script que ela não conseguiu ler) ela chama um fiscal, um Claude Sonnet da sua assinatura, que responde pode ou não pode em poucos segundos; quando ele não responde, ou o Claude Code não está na assinatura, vale não pode e a IA te avisa. O `.claude/settings.json` ganha um bloco novo da trava pra ferramenta de editar, que passa a conferir a gravação no `autonomia.md` (a frase da permissão tem que ser a sua, de uma das 3 últimas mensagens), os dois blocos da trava ganham `onFailure` e `timeout`, e sai a caixinha `ask` do `autonomia.md`.
**Por quê:** a caixinha aparecia até com as perguntas desligadas, quase sempre por alarme falso. O fiscal decide sem te parar, e o que gasta dinheiro fora da assinatura segue esperando o seu "pode ir".
**Te afeta se:** o `.claude/settings.json` do projeto não tem um hook com `barrar-perigoso.mjs" --edicao`, ou ainda tem a regra `Edit(/_contexto/autonomia.md)` em `permissions.ask`.
**Como aplicar:** rodar o `aplicar` antes, que traz a trava nova e a pasta `.claude/hooks/lib/`. Depois rodar `node "<kit>/_ferramentas/atualizar-projeto.mjs" settings .`, mostrar as linhas `Falta` e `Sai` e, com o sim, rodar de novo com `--gravar`. Se o `--gravar` parar com `settings-trava-velha`, rodar o `aplicar` e repetir. Contar que a trava nova vale a partir da próxima conversa.
**Como testar:** o comando `settings` rodado de novo sem `--gravar` tem `"travaDaEdicao":true` na linha `depois:` e não lista `trava barrar-perigoso` na linha `Falta` nem `ask Edit(/_contexto/autonomia.md)` na linha `Sai`.

## gate-so-dinheiro

**Desde:** 5.62
**Pra você:** A IA para de te pedir "pode ir" pra mandar mensagem, publicar ou mexer em conta: só o que gasta dinheiro fora da assinatura segue esperando o seu sim. A permissão escrita do `_contexto/autonomia.md` segue valendo pra ele.
**O que é:** a regra **Gate humano.** do `AGENTS.md` passa a valer só pra dinheiro. Mandar mensagem pra fora (email, post, anúncio), publicar e mexer em conta de terceiro rodam sem pedir; a chave segue nunca aparecendo no chat. A lista de risco alto do `.claude/detalhe-regras.md` perde publicar, mandar pra fora, a primeira mensagem pra cliente e a campanha nova, e a regra **Travas.** conta o fiscal da trava no lugar da pergunta. Junto, a linha do gate no seu `~/.claude/CLAUDE.md`, entre os marcadores do SabinOS, ganha o mesmo corte.
**Por quê:** o sim a cada envio parava o trabalho e protegia pouco; o que mais dói, o dinheiro, segue no seu "pode ir".
**Te afeta se:** a regra com o título **Gate humano.** do `AGENTS.md` do projeto ainda tem o texto `envia mensagem pra fora`.
**Como aplicar:** rodar o `aplicar` antes, que traz o `.claude/detalhe-regras.md` novo. No `AGENTS.md`, achar cada trecho pelo título da regra ou pelo começo da linha e pôr o texto do `_modelo/AGENTS.md` do kit, sem mudar número e sem tirar o que a pessoa escreveu: a regra **Gate humano.**, o "(gasto segue o gate humano)" da **Pedido vago** (no lugar do que citava publicação e envio), a frase "No não pode do fiscal da trava" e o "apagar de vez passa pelo fiscal da trava" da **Travas.**, e a linha que começa com "- vai pedir o ok de algo de risco alto". Mostrar o antes e o depois e gravar com o sim. Uma vez só, valendo pra todos os projetos: seguir a seção "Bloco global" de `<kit>/.claude/skills/atualizar-kit/SKILL.md`.
**Como testar:** a regra **Gate humano.** do `AGENTS.md` não tem `envia mensagem pra fora` e tem `rodam sem pedir`.

## ml-sem-permissao

**Desde:** 5.66
**Pra você:** No Mercado Livre, a IA cria o anúncio e pausa na hora, e responde a pergunta do comprador que passa nas travas, sem pedir permissão. Ativar o anúncio segue com você, no painel.
**O que é:** criar o anúncio pausado deixa de pedir o "pode ir" e a ação `criar-pausado` da área `anuncio-ml`, e responder a pergunta do comprador deixa de pedir a área `atendimento-ml`. As travas de qualidade seguem: aprovação das fotos e a ação `decidir` no anúncio, e ficha, fontes e teto por dia na resposta, que fica de rascunho quando uma trava barra. Sai da regra **Gate humano.** do `AGENTS.md` o trecho que dizia que essas duas ações precisavam da permissão escrita.
**Por quê:** nenhuma das duas gasta dinheiro, e o anúncio nasce na conta sem estar no ar; o sim a cada envio parava a esteira sem proteger nada.
**Te afeta se:** a regra com o título **Gate humano.** do `AGENTS.md` do projeto contém o texto "resposta do ML pelo `responder-ml.mjs`".
**Como aplicar:** rodar o `aplicar` antes, que traz as skills e o `.claude/detalhe-regras.md` novos. No `AGENTS.md`, achar a regra pelo título **Gate humano.** e, na frase que começa com "Exceções:", tirar o trecho que vai da vírgula antes de "anúncio do ML" até "na mesma permissão", inclusive (no kit de antes, ", anúncio do ML criado e pausado na hora e resposta do ML pelo `responder-ml.mjs`, na mesma permissão"), sem tirar mais nada do que a pessoa escreveu e sem mudar o número. Mostrar o antes e o depois e gravar com o sim.
**Como testar:** a regra **Gate humano.** do `AGENTS.md` não contém mais `responder-ml.mjs` nem `anúncio do ML`.

## gemini-escolha-pela-tabela

**Desde:** 5.68
**Pra você:** Quando o Google lançar um modelo novo do Gemini, o sistema te avisa, e assistir vídeo só usa modelo com preço conferido na tabela.
**O que é:** a `/assistir-video` e a `/engenharia-reversa` passam a escolher o modelo do Gemini pela tabela de preço com data de conferência, só entre os que a sua chave enxerga. Modelo novo que aparece na lista e ainda não está na tabela vira um aviso no terminal. Se nenhum modelo da tabela estiver na sua lista, a `/assistir-video` para antes de gastar e de subir o vídeo. Com `--barato` e sem o modelo barato na sua chave, ela também para, em vez de usar o modelo mais caro. Na `/assistir-video` e na `/engenharia-reversa`, a chave do Gemini passa a ir escondida no cabeçalho da chamada, fora do endereço (a `/video-produto` e a `/gerar-imagens` ainda mandam no endereço, até a próxima versão). A tabela ganhou a família Gemini 4 com preço e a faixa mais cara do 3.1 Pro acima de 200 mil tokens, e a `/video-produto` passa a pedir o preço do clipe na linha de 720p, que é a qualidade que ela gera.
**Por quê:** a família Gemini 4 saiu e a escolha antiga não enxergava ela nem avisava; modelo sem preço na tabela gravava o custo em branco.
**Te afeta se:** o projeto tem a pasta `.claude/skills/assistir-video/`.
**Como aplicar:** o `/atualizar-sabinos` já traz as skills novas; não precisa instalar nada. Contar à pessoa, numa frase, que o aviso `[modelo]` no terminal quer dizer modelo novo do Gemini, e que basta pedir pra IA conferir o preço e pôr na tabela.
**Como testar:** o arquivo `.claude/skills/assistir-video/custo.mjs` do projeto tem o texto `TOKENS_POR_SEGUNDO`.

## trava-hora-diario

**Desde:** 5.68
**Pra você:** O diário do projeto passa a ter sempre a hora certa: a IA não consegue mais gravar uma linha de hoje com a hora errada.
**O que é:** trava nova, `.claude/hooks/hora-diario.mjs`, que roda sozinha quando a IA grava no diário de hoje (`_memoria/diario/<hoje>.md`). Se a linha nova `- HH:MM, ...` tem uma hora mais de 5 minutos longe do relógio, a gravação para e a IA recebe a hora de agora pra gravar de novo. Diário de dia passado e linha antiga reescrita passam livres, e se a trava der erro ela deixa passar, sem atrapalhar o trabalho. O `.claude/settings.json` ganha um bloco próprio pra ela, e a linha do diário na Tabela de destinos do `AGENTS.md` passa a dizer que a hora vem do relógio.
**Por quê:** a IA escrevia a hora do diário de cabeça e errava: num projeto, 8 linhas em cerca de 85 saíram com a hora trocada em 3 dias, mesmo depois de a regra virar lição.
**Te afeta se:** o `.claude/settings.json` do projeto não tem um hook com `hora-diario.mjs`.
**Como aplicar:** rodar o `aplicar` antes, que traz o `.claude/hooks/hora-diario.mjs`. Depois rodar `node "<kit>/_ferramentas/atualizar-projeto.mjs" settings .`, mostrar a linha `Falta` e, com o sim, rodar de novo com `--gravar`. No `AGENTS.md`, achar a linha que começa com `Diário: ` embaixo da Tabela de destinos e trocar o trecho `hora local;` pelo trecho que vai de `hora local` até o ponto e vírgula na mesma linha do `_modelo/AGENTS.md` do kit, sem tirar o que a pessoa escreveu. Mostrar o antes e o depois e gravar com o sim. Contar que a trava vale a partir da próxima conversa.
**Como testar:** o comando `settings` rodado de novo sem `--gravar` tem `"travaDaHora":true` na linha `depois:`, e a linha `Diário: ` do `AGENTS.md` tem `relógio da máquina`.

## gemini-carbon-hydrogen

**Desde:** 5.70
**Pra você:** Assistir vídeo com o Gemini fica mais fiel e mais caro: o modelo de sempre passa a ser o Gemini 4 Carbon, e o `--barato` o Gemini 4 Hydrogen. O olho final do `/editar-video` também fica mais caro. E dá pra assistir só um trecho, ou só a imagem, pagando só o que vai.
**O que é:** na tabela de preço da `/assistir-video` (`custo.mjs`), o padrão vira o `gemini-4-carbon` e o barato o `gemini-4-hydrogen`; o `gemini-3.1-pro-preview` e o `gemini-3.8-flash` ficam na tabela só com preço, pro `--model`. O Gemini no cru do `/editar-video` passa a usar o barato da tabela. O olho final do `/editar-video` usa o padrão e passa a custar mais por vídeo: US$ 4 por milhão de tokens de entrada e 20 de saída, contra 2 e 12 do modelo de antes (preço conferido em 2026-12-06). A estimativa passa de 91 pra 110 tokens por segundo de vídeo. O `ver-video.mjs` ganha `--de`, `--ate`, `--fps` e `--so-tela`, que vão pela rota nova do Gemini (Interactions) e cobram só o trecho e a camada escolhida; com eles, link do YouTube vai direto pelo link, sem baixar, e link de outra rede segue baixando. A `/aprender-curso` usa o `--so-tela` em aula que é arquivo e em aula que é link do YouTube.
**Por quê:** no teste do kit com o mesmo vídeo, o modelo de antes inventou detalhe nas duas vezes e o Carbon em nenhuma; o corte pela rota nova cobrou 37,7% da chamada cheia.
**Te afeta se:** o projeto tem a pasta `.claude/skills/assistir-video/`.
**Como aplicar:** o `/atualizar-sabinos` já traz as skills novas; não precisa instalar nada. Contar à pessoa, numa frase, que o olho final do `/editar-video` e a `/assistir-video` sem `--barato` ficam mais caros por vídeo, e que o `--barato` segue mais em conta.
**Como testar:** no arquivo `.claude/skills/assistir-video/custo.mjs` do projeto, a linha do `gemini-4-carbon` tem `marca: 'padrao'`.

## trava-heredoc-barra

**Desde:** 5.70
**Pra você:** A IA não estraga mais um arquivo com caminho do Windows: texto com `E:` e barra simples ou com barra solta antes de f, v ou a, mandado pro python ou pro node pelo terminal, deixa de virar caractere estranho no arquivo.
**O que é:** trava nova, `.claude/hooks/heredoc-barra.mjs`, que roda sozinha antes de cada comando do terminal. Quando o texto que vai pro `python`, `python3`, `py` ou `node` (num heredoc, o `<<`, ou no `-c` e no `-e`) tem caminho de drive com barra simples ou barra solta antes de f, v ou a, o comando para e a IA recebe o caminho certo: gravar pela ferramenta de editar arquivo, ou por um script no scratchpad com o caminho passado por argumento. Barra de regex e quebra de linha escapada passam, e se a trava der erro ela deixa passar, sem atrapalhar o trabalho. O `.claude/settings.json` ganha um bloco próprio pra ela.
**Por quê:** num projeto, 3 vezes no mesmo dia um texto mandado assim virou caractere de controle no arquivo (a barra antes do f virou quebra de página), mesmo depois de a regra virar lição.
**Te afeta se:** o `.claude/settings.json` do projeto não tem um hook com `heredoc-barra.mjs`.
**Como aplicar:** rodar o `aplicar` antes, que traz o `.claude/hooks/heredoc-barra.mjs`. Depois rodar `node "<kit>/_ferramentas/atualizar-projeto.mjs" settings .`, mostrar a linha `Falta` e, com o sim, rodar de novo com `--gravar`. Contar que a trava vale a partir da próxima conversa.
**Como testar:** o comando `settings` rodado de novo sem `--gravar` tem `"travaDoHeredoc":true` na linha `depois:`.

## regra5-com-stop

**Desde:** 5.71
**Pra você:** A regra do backup no seu projeto e o backup de verdade passam a combinar: se um diz "manual" e o outro salva sozinho (ou o contrário), a IA te pergunta qual você quer e acerta o outro lado.
**O que é:** o `conferir` do motor passa a avisar quando a regra 5 do `AGENTS.md` e o bloco `Stop` do `.claude/settings.json` dizem coisas diferentes: regra `**5. Backup manual.**` com o `Stop` que chama o `auto-sync.mjs`, ou regra `**5. Auto-sync.**` sem esse `Stop`. O aviso pergunta "quer o backup automático?" e traz o conserto dos dois lados. A atualização nunca liga o backup automático sozinha: projeto sem `Stop` segue sem `Stop`.
**Por quê:** num projeto, o `Stop` do backup automático foi ligado a pedido da pessoa e a regra 5 continuou dizendo "Backup manual" por mais de um mês, sem nada perceber: a IA lia uma coisa e o backup fazia outra.
**Te afeta se:** `node "<kit>/_ferramentas/atualizar-projeto.mjs" conferir .` imprime uma linha que começa com `Aviso do backup:`.
**Como aplicar:** mostrar o aviso à pessoa e fazer a pergunta dele. Com a resposta, seguir o conserto daquele lado, mostrando o antes e o depois e gravando só com o sim: quer o automático e a regra é a manual, trocar essa regra, pelo número que o aviso diz, pela **Auto-sync** do `_modelo/AGENTS.md` do kit com o mesmo número; não quer e tem o `Stop`, tirar do `Stop` do `.claude/settings.json` só o comando do backup (o que cita `auto-sync.mjs` ou `auto-sync:`) e manter os outros, e o bloco `Stop` só sai inteiro se ficar vazio; quer e falta o `Stop`, acrescentar ao `Stop` do `.claude/settings.json` o comando do backup (o do `_modelo/.claude/settings.json`, que chama o `auto-sync.mjs`) e manter os outros, criando o bloco `Stop` só se ele não existir (e o `.claude/hooks/auto-sync.mjs`, se faltar); não quer e a regra é a do auto-sync, trocar essa regra, pelo número que o aviso diz, pelo texto manual que o aviso traz.
**Como testar:** o `conferir` rodado de novo não imprime nenhuma linha `Aviso do backup:`, e o `settings.json` continua JSON válido.

## senha-ml-login-da-pessoa

**Desde:** 5.72
**Pra você:** No Mercado Livre o login passa a ser sempre seu, na janela: a IA não usa senha guardada pra entrar lá. Nos outros sites segue igual.
**O que é:** a regra **Chave no `.env`.** do `AGENTS.md` ganha a exceção "no Mercado Livre o login é sempre da pessoa", e o aviso do topo do `_contexto/infra.md` também. Nos outros sites a senha segue podendo ficar no `.env`, e a IA lê de lá pra entrar, sem mostrar.
**Por quê:** os termos de desenvolvedor do Mercado Livre proíbem robô no site, e entrar na conta com senha guardada é o que o antifraude procura; com o login sempre seu, a conta de vendedor fica longe do robô.
**Te afeta se:** a regra com o título **Chave no `.env`.** do `AGENTS.md` do projeto tem "a IA lê pra usar, nunca mostra" e não tem "Mercado Livre", ou o `_contexto/infra.md` tem "Senha de site também vai no `.env`" e não tem "Mercado Livre".
**Como aplicar:** no `AGENTS.md`, achar a regra pelo título **Chave no `.env`.** e trocar o trecho "nunca mostra (`/conectar`)." por "nunca mostra; no Mercado Livre o login é sempre da pessoa (`/conectar`).", sem mudar o número. No `_contexto/infra.md` (arquivo da pessoa), trocar só "a IA lê de lá pra fazer o login e nunca mostra no chat." por "a IA lê de lá pra fazer o login e nunca mostra no chat, menos no Mercado Livre, onde o login é sempre seu, na janela.", sem mexer no resto do que a pessoa escreveu. Mostrar o antes e o depois e gravar com o sim.
**Como testar:** a regra **Chave no `.env`.** do `AGENTS.md` contém "no Mercado Livre o login é sempre da pessoa", e o `_contexto/infra.md` contém "menos no Mercado Livre".

## ml-chrome-de-leitura

**Desde:** 5.72
**Pra você:** A pesquisa de concorrente no Mercado Livre passa a rodar num Chrome à parte, sem login em conta nenhuma, que abre sozinho: a sua conta de vendedor fica longe do robô. O login no Mercado Livre passa a ser sempre seu, na janela. Se o Mercado Livre barrar a leitura, você salva a página com Ctrl+S e o sistema lê o arquivo.
**O que é:** quatro mudanças juntas. 1) O Chrome de leitura: a `/pesquisar-tendencia`, a `/espionar-concorrente`, a `/engenharia-reversa` e o gate de marca da `/pode-vender` leem num Chrome à parte, com perfil em `dados/chrome-leitura/`, sem login, que abre sozinho e espera de 2 a 4 segundos entre uma página e outra, como gente. O Chrome dedicado logado (`dados/chrome-perfil/`) fica pro simulador de custos. 2) Saiu o login automático do Mercado Livre: o sistema não usa mais `ML_USUARIO`, `ML_SENHA` nem `ML_TOTP`; se a sessão cair, ele avisa e você entra na mão. 3) O modo assistido: quando o Mercado Livre barra o robô, você abre a página no seu Chrome de sempre, salva com Ctrl+S em `dados/ml-salvo/` e a skill lê de lá (`--de-salvos`). 4) O navegador logado da IA (o servidor `navegador`) não abre mais página do Mercado Livre: a trava `barrar-mcp` barra.
**Por quê:** os termos de desenvolvedor do Mercado Livre proíbem robô no site (item 7.6) e deixam o Mercado Livre cortar o seu acesso à API sem aviso (item 14). Com a leitura rodando logada, uma punição chegaria direto na conta de vendedor e levaria junto publicar e responder. E a senha com o código do 2FA no `.env` era risco: quem pegasse o `.env` levava a conta, sem precisar do celular.
**Te afeta se:** o projeto tem `.claude/skills/espionar-concorrente/` e o `.gitignore` não tem `dados/chrome-leitura/` ou não tem `dados/ml-salvo/`; ou `node .claude/skills/conectar/scripts/chave.mjs tem ML_USUARIO`, `tem ML_SENHA` ou `tem ML_TOTP` responde `tem`.
**Como aplicar:** rodar o `aplicar` antes, que traz as skills novas e sugere remover os arquivos do login automático que saíram do `/conectar` (`scripts/relogar.mjs`, `scripts/totp.mjs`, `scripts/receitas-login.json` e `referencias/relogar.md`): aprovar a remoção. No `.gitignore` do projeto, acrescentar `dados/chrome-leitura/` e `dados/ml-salvo/` no bloco "Bloqueio de proposito" (sem ele, no fim do arquivo, depois de toda linha que começa com `!`). Se o `chave.mjs` respondeu `tem` pra `ML_USUARIO`, `ML_SENHA` ou `ML_TOTP`: pedir pra pessoa apagar essas linhas do `.env` pelo editor (a IA não mexe no `.env`), e explicar que, por segurança, vale cadastrar o 2FA de novo na conta do Mercado Livre (tirar o app autenticador antigo e pôr de novo), porque a semente antiga ficou guardada no `.env`. Contar que a pesquisa de concorrente agora abre sozinha um Chrome novo, sem login, e que nesse Chrome não se entra em conta nenhuma.
**Como testar:** o `.gitignore` tem `dados/chrome-leitura/` e `dados/ml-salvo/`, e `node .claude/skills/conectar/scripts/chave.mjs tem ML_USUARIO`, `tem ML_SENHA` e `tem ML_TOTP` respondem `falta`.

## pacote-extrato

**Desde:** 5.76
**Pra você:** A conta do banco da empresa entra no sistema pelo Open Finance, só pra ler: o `/extrato` junta as movimentações num caderno no seu computador, confere o saldo com o banco e fecha o mês por categoria.
**O que é:** pacote novo e opcional, `/extrato`. A conexão é pelo Pluggy Passport, grátis e no nome da pessoa, com as chaves no `.env`. O script só sabe ler (pagar, transferir ou mudar algo no banco não existe nele), toda conta sai em centavos, de script, e o resumo do mês se recusa a sair quando o saldo do caderno não bate com o do banco. O que vem do banco fica em `dados/extrato/`, só neste computador: o backup automático segura essa pasta mesmo se o `.gitignore` for mexido.
**Por quê:** saber quanto entrou, quanto saiu e pra onde foi o dinheiro da empresa sem abrir o app do banco e sem planilha na mão, com número que dá pra conferir.
**Te afeta se:** o projeto não tem `.claude/skills/extrato/`; pacote opcional, nada muda pra quem não instalar.
**Como aplicar:** oferecer o pacote como no bloco "Extrato do banco" de `../.claude/skills/setup/referencias/pacote-extrato.md` e, com o sim, seguir o bloco inteiro (a pasta `extrato`, as do pacote de loja que faltarem, a linha `dados/extrato/` do `.gitignore` e os três registros) e, se a pessoa tiver tempo agora, emendar no "Do sim ao primeiro resumo" do `/extrato`: o cadastro no Pluggy Passport, as contas, as categorias e o primeiro resumo do mês.
**Como testar:** `node .claude/skills/extrato/scripts/extrato.mjs ver-sonda` responde "nenhuma sonda ainda" sem erro, e `git check-ignore -q dados/extrato/caderno.csv` sai 0.

## revisor-sem-dado-de-cliente

**Desde:** 5.77
**Pra você:** O que veio do seu banco e as conversas dos seus clientes ficam só no seu computador: o revisor de outra empresa não recebe esses arquivos, e o navegador da IA não sobe eles pra site nenhum.
**O que é:** conserto e proteção juntos. O revisor de outra empresa da `/segunda-opiniao` passa a recusar arquivo da pasta `dados/extrato/` (a conta do banco do `/extrato`), da pasta `dados/privado/` (a conversa de cliente do `/atendimento` e as páginas salvas da Biblioteca de Anúncios da Meta) e a conversa exportada do WhatsApp com o nome que o celular dá (`_chat.txt`, "Conversa do WhatsApp com ...", "WhatsApp Chat - ..." e "WhatsApp Chat with ..."), como arquivo, `.zip` ou pasta. A trava `barrar-mcp` barra o navegador da IA de subir esses mesmos arquivos pra um site. O backup automático e a `/faxina` também deixam de fora a `dados/privado/` e a conversa exportada, e a `/compartilhar` recusa a `dados/privado/`.
**Por quê:** desde a 5.76 a pasta do banco ficava fora do backup, e mesmo assim o revisor de outra empresa e o envio pelo navegador ainda aceitavam arquivo dela; a conversa exportada do WhatsApp, que chega nesta versão, traz nome, telefone e o que o cliente falou.
**Te afeta se:** o projeto tem a pasta `.claude/skills/extrato/`, `.claude/skills/atendimento/` ou `.claude/skills/espionar-concorrente/`.
**Como aplicar:** o `/atualizar-sabinos` já traz a `/segunda-opiniao`, a trava e o backup novos; não precisa instalar nada. Contar à pessoa, numa frase, que o extrato do banco e as conversas de cliente ficam só no computador dela, e que as linhas do `.gitignore` vêm na entrada `gitignore-conversa-de-cliente`.
**Como testar:** o `.claude/skills/segunda-opiniao/scripts/outra-empresa.mjs` do projeto tem o texto `dado de cliente ou do banco` e, quando existe o `.claude/hooks/barrar-mcp.mjs`, ele tem o texto `EXPORT_WHATSAPP`.

## gitignore-conversa-de-cliente

**Desde:** 5.77
**Pra você:** A conversa do WhatsApp que você exporta, e a cópia que o sistema guarda dela, ficam fora do backup do GitHub: o nome e o telefone dos seus clientes moram só no seu computador.
**O que é:** cinco linhas novas no `.gitignore`: a pasta `dados/privado/`, onde o `/atendimento` guarda a linha do tempo da conversa exportada e a `/espionar-concorrente` lê as páginas salvas da Biblioteca de Anúncios da Meta, e os nomes que o WhatsApp dá ao arquivo exportado (`_chat.txt`, `Conversa do WhatsApp com *`, `WhatsApp Chat - *` e `WhatsApp Chat with *`), em qualquer pasta, como arquivo, `.zip` ou pasta descompactada.
**Por quê:** o `.gitignore` é metade do kit e metade seu, então o `/atualizar-sabinos` não mexe nele sozinho. Sem as linhas, a leitura da conversa exportada e a da Biblioteca recusam arquivo de dentro do projeto, e o `/checar` aponta a falta; até lá, o backup automático já segura esses arquivos pelo nome.
**Te afeta se:** o `.gitignore` do projeto não tem a linha `dados/privado/`.
**Como aplicar:** acrescentar ao `.gitignore`, no fim do bloco "Bloqueio de proposito" (sem ele, no fim do arquivo, depois de toda linha que começa com `!`), as 8 linhas do `_modelo/.gitignore` do kit que começam em "# conversa de cliente" (as 3 de comentário e as 5 regras). Mostrar o antes e o depois e gravar com o sim. Depois, se `git ls-files -ci --exclude-standard` listar arquivo que as regras novas pegam (de `dados/privado/`, ou com o nome de conversa exportada do WhatsApp, em qualquer pasta), dizer à pessoa que ele já subiu e, com o sim, rodar `git rm --cached` nesses arquivos, que tira do git sem apagar do computador, avisando que o histórico do GitHub segue com o que já subiu.
**Como testar:** `git check-ignore dados/privado/x.md _chat.txt "Conversa do WhatsApp com Ana.txt" "WhatsApp Chat - Ana.txt" "WhatsApp Chat with Ana.txt"` imprime os cinco caminhos.

## ml-sem-contato-no-anuncio

**Desde:** 5.77
**Pra você:** O anúncio do Mercado Livre para na montagem se tiver telefone, e-mail, link, WhatsApp ou arroba no título ou na descrição, que fazem o Mercado Livre pausar o anúncio, e o título segue a regra nova de lá.
**O que é:** a montagem do anúncio da `/publicar-marketplace` passa a barrar contato no título e na descrição (telefone com ou sem DDD, e-mail, link e link encurtado, WhatsApp com número e arroba de rede social), dizendo o trecho, o porquê e o que fazer; medida, voltagem, modelo e ano passam. A `/montar-anuncio`, a `/decidir-anuncio`, os agentes `ml-copywriter` e `ml-auditor` e as regras da `/mercado-livre` passam a dizer o que fica fora do título (cor, tamanho, novo ou usado, pontuação e símbolo, frete grátis, devolução, parcelamento, desconto e promoção; a palavra "estoque" leva à moderação) e que o limite de caracteres do título é o da categoria, com 60 de alvo quando a categoria ainda não está em mão.
**Por quê:** a Ajuda e a Central de Vendedores do Mercado Livre proíbem contato no anúncio, com pausa do anúncio e, na reincidência, suspensão da conta (conferido em 2026-12-15); a lista do que fica fora do título também cresceu.
**Te afeta se:** o projeto tem a pasta `.claude/skills/publicar-marketplace/`.
**Como aplicar:** o `/atualizar-sabinos` já traz as skills e os agentes novos; não precisa instalar nada. Contar à pessoa, numa frase, que anúncio com contato agora para na montagem com o trecho apontado, e que o conserto é tirar o contato do texto.
**Como testar:** o arquivo `.claude/skills/publicar-marketplace/scripts/lib/montar-item.mjs` do projeto tem o texto `contatoNoTexto`.

## proposta-confere-numero

**Desde:** 5.77
**Pra você:** A proposta e o texto de venda conferem cada preço, prazo, desconto e quantidade contra o que você contou antes de chegar no cliente, e a proposta sai em três paradas, com validade, forma de pagamento, início do prazo e o que não está incluso.
**O que é:** a `/humanizar` ganha a conferência contra a fonte (`scripts/conferir-fonte.mjs`): ela compara os números do texto pronto com o que a pessoa contou (as respostas, a transcrição, a tabela de preço) e reprova, item por item, o que não está lá. A proposta comercial passa a sair em três paradas (o que entendi, com a dor do cliente nas palavras dele; o esqueleto pra aprovar; a peça final), com quatro campos obrigatórios, e roda a conferência antes de entregar. O texto de venda (`/copy-venda`) roda a mesma conferência antes de entregar, e no modo rápido quando a resposta tem número.
**Por quê:** proposta enviada obriga quem fez: o cliente pode cobrar o que está escrito (Código Civil, art. 427; Código de Defesa do Consumidor, art. 30, quando quem contrata é consumidor). Preço ou prazo inventado pela IA vira compromisso seu.
**Te afeta se:** o projeto tem `.claude/skills/proposta-comercial/SKILL.md` sem o texto `conferir-fonte`, ou `.claude/skills/copy-venda/SKILL.md` sem esse texto.
**Como aplicar:** rodar o `aplicar` antes, que traz a `/humanizar` com o `conferir-fonte.mjs`. As duas skills são modelo adaptado ao negócio, então não se trocam inteiras: acrescentar os trechos novos do modelo do kit e manter o resto. Na proposta (`_modelo/templates/skills/proposta-comercial.md`): a linha que começa com "- **Conferência de número:**" no fim das Dependências; a seção "## As três paradas" inteira logo depois das Dependências; o parágrafo que começa com "Fecha com a **parada 1**" no fim do Passo 1; o que começa com "Antes do HTML, a **parada 2**" no começo do Passo 3; o item "- Os quatro campos obrigatórios" no fim do "O que não pode faltar"; as três linhas que começam em "Antes de mostrar a proposta como pronta" no Passo 4, antes da pergunta de publicar; e a regra que começa com "- Número da proposta só sai da fonte". Na copy-venda (`_modelo/templates/skills/copy-venda.md`): o item que começa com "- [ ] A conferência de número rodou" na lista do "## Antes de entregar, confere"; a seção "## Conferência de número" inteira antes do "## Modo rápido"; e o parágrafo que começa com "Resposta com número" no fim do modo rápido. Mostrar o antes e o depois de cada skill e gravar com o sim.
**Como testar:** o `.claude/skills/proposta-comercial/SKILL.md` tem `## As três paradas` e `conferir-fonte`, o `.claude/skills/copy-venda/SKILL.md` tem `## Conferência de número`, e o arquivo `.claude/skills/humanizar/scripts/conferir-fonte.mjs` existe.

## post-for-me-pago

**Desde:** 5.77
**Pra você:** O Post for Me, uma das rotas pra publicar no Instagram e no TikTok, passou a ser pago; o caminho padrão do sistema pra publicar segue o Buffer, pelo pacote de redes sociais.
**O que é:** a `/publicar-instagram` deixa de chamar o Post for Me de gratuito: na pergunta do método, ele aparece como pago, com o preço conferido na página de preço deles na hora (o kit não guarda o número), e a pergunta aponta o `/publicar-social`, pelo Buffer, como o caminho padrão.
**Por quê:** a página de preço do Post for Me não tem mais plano grátis (conferido em 2026-12-15), e o texto antigo levava a pessoa a assinar achando que não ia pagar.
**Te afeta se:** o projeto tem `.claude/skills/publicar-instagram/SKILL.md` com o texto `Gratuito pra uso normal`.
**Como aplicar:** a skill é modelo adaptado, então não se troca inteira. No `SKILL.md` dela, trocar a linha "> - Gratuito pra uso normal" pela linha do `_modelo/templates/skills/publicar-instagram/SKILL.md` do kit que começa com "> - Pago:", acrescentar antes da pergunta que fecha o quadro a linha que começa com "> O caminho padrão do SabinOS" e, logo depois do quadro, o parágrafo que começa com "Antes de mandar a pergunta". Mostrar o antes e o depois e gravar com o sim. Se `node .claude/skills/conectar/scripts/chave.mjs tem POSTFORME_API_KEY` responder `tem`, abrir a página de preço do Post for Me (postforme.dev/pricing) e contar à pessoa o preço e o plano de hoje, pra ela decidir se segue com ele ou passa pro `/publicar-social`.
**Como testar:** o `.claude/skills/publicar-instagram/SKILL.md` do projeto não tem `Gratuito pra uso normal` e tem `postforme.dev/pricing`.

## transcribe-python-311

**Desde:** 5.77
**Pra você:** A transcrição de vídeo do YouTube passa a funcionar com o que o YouTube pede hoje: o sistema confere o Python do seu computador e a peça nova que o YouTube exige, e instala o que faltar com o seu sim.
**O que é:** a `/transcribe` passa a pedir o Python 3.11 ou mais novo (o script recusa versão mais velha e diz o que instalar), instala o yt-dlp com o `[default]`, que traz o `yt-dlp-ejs`, e liga o Node como motor de JavaScript na legenda e no download do YouTube. Quem já tinha o yt-dlp sem o `yt-dlp-ejs` recebe a atualização na conferência do Passo 2.
**Por quê:** o YouTube passou a pedir um motor de JavaScript pra liberar o vídeo, e o yt-dlp de hoje não roda mais no Python 3.10 (conferido em 2026-12-15); sem isso, vídeo do YouTube sem legenda pode não baixar.
**Te afeta se:** o projeto tem a pasta `.claude/skills/transcribe/`.
**Como aplicar:** o `/atualizar-sabinos` já traz a skill nova. Depois, rodar o Passo 1 e o Passo 2 da `/transcribe`: conferir a versão do Python e, abaixo da 3.11, dizer em uma frase o que falta, pedir o sim e instalar como o Passo 1 manda; conferir o `faster-whisper`, o `yt-dlp` e o `yt-dlp-ejs` e instalar ou atualizar o que faltar como o Passo 2 manda. Tudo grátis.
**Como testar:** `python --version` (no Mac e no Linux, `python3 --version`) mostra 3.11 ou mais novo, e `python -m pip show yt-dlp-ejs` (no Mac e no Linux, `pip3 show yt-dlp-ejs`) responde sem erro.

## atendimento-whatsapp-exportado

**Desde:** 5.77
**Pra você:** Exporte a conversa do WhatsApp pelo celular, com os áudios, e o `/atendimento` resume o pedido: os áudios viram texto no seu computador, de graça, e telefone, CPF e e-mail ficam escondidos.
**O que é:** a `/atendimento` passa a ler a conversa exportada do WhatsApp (Android e iPhone) direto do zip, sem descompactar. Os áudios viram texto aqui no computador, pelo transcritor em lote novo da `/transcribe`, e ela grava só a linha do tempo das últimas 300 mensagens (com `--desde`, a partir de uma data), com o que veio de áudio marcado e telefone, CPF e e-mail escondidos, em `dados/privado/whatsapp/`, fora do backup. O resumo e os rascunhos seguem o caminho de sempre, com preço e prazo da tabela. O pacote de loja passa a depender da `/transcribe`, que entra junto no projeto que tem o pacote.
**Por quê:** quando o cliente manda áudio, colar a conversa no chat perdia o que ele falou.
**Te afeta se:** o projeto tem a pasta `.claude/skills/atendimento/`.
**Como aplicar:** o `/atualizar-sabinos` já traz a `/atendimento` nova e, se ainda não tiver, a `/transcribe` (o plano mostra "Entra junto por dependencia: transcribe"). Aplicar antes a entrada `gitignore-conversa-de-cliente`, porque sem as linhas do `.gitignore` a leitura recusa. Nada a instalar agora: na primeira conversa com áudio, a `/atendimento` confere o Python e o programa que escuta a voz e, se faltar, instala pela `/transcribe` com o sim da pessoa (na primeira vez ele baixa uns 1,5 GB). Contar à pessoa, numa frase, que dá pra pedir "lê essa conversa do WhatsApp que exportei".
**Como testar:** existem no projeto `.claude/skills/atendimento/scripts/whatsapp.mjs` e `.claude/skills/transcribe/scripts/transcrever_zip.py`.

## espionar-biblioteca-meta

**Desde:** 5.77
**Pra você:** Dá pra ver os anúncios que o concorrente roda no Facebook e no Instagram: você salva a página da Biblioteca de Anúncios da Meta no seu Chrome e o sistema mostra quais estão há mais tempo no ar e quantas versões cada um tem.
**O que é:** a `/espionar-concorrente` ganha o modo da Biblioteca de Anúncios da Meta, assistido e sem robô: a pessoa busca o produto na Biblioteca, no Chrome dela, rola até carregar tudo e salva a página com Ctrl+S ("Página da Web, completa") em `dados/privado/meta-salvo/`, ou cola o texto da página num `.txt`. Um script novo (`scripts/biblioteca-meta.mjs`) lê o arquivo pelo texto visível, em português ou inglês, junta os anúncios de texto parecido, conta os dias no ar e as versões e ordena pelos que estão há mais tempo no ar. Arquivo deixado na pasta Downloads também serve.
**Por quê:** o anúncio que roda no Brasil aparece na Biblioteca enquanto está ativo, e o tempo no ar separa o que o concorrente testou e largou do que ele mantém. Os termos da Meta proíbem coleta automática sem permissão (conferido em 2026-12-15), por isso quem abre e salva a página é a pessoa.
**Te afeta se:** o projeto tem a pasta `.claude/skills/espionar-concorrente/`.
**Como aplicar:** o `/atualizar-sabinos` já traz a skill nova; não precisa instalar nada. Aplicar antes a entrada `gitignore-conversa-de-cliente`, que põe a `dados/privado/` fora do backup: sem ela, a leitura de arquivo salvo dentro do projeto recusa. Contar à pessoa, numa frase, que dá pra pedir "vê os anúncios do concorrente no Facebook".
**Como testar:** o arquivo `.claude/skills/espionar-concorrente/scripts/biblioteca-meta.mjs` existe no projeto.

## publicar-sem-pode-ir

**Desde:** 5.77
**Pra você:** Agendar post nas redes e pôr uma página no ar deixam de esperar o seu "pode ir": a IA mostra em duas linhas o que vai sair e como desfazer, e segue. O que gasta dinheiro continua esperando o seu sim.
**O que é:** a `/publicar-social`, a `/midia-social` e a `/pauta` passam a seguir a regra do gate humano do `AGENTS.md`, em que publicar roda direto: antes de agendar, a IA mostra em duas linhas o que vai sair (o post, as redes e a hora) e como desfazer, e segue sem esperar resposta. Na `/midia-social`, o teto e o `--acima-do-teto` seguem pedindo o "pode ir". A `/publicar-site` faz o mesmo ao pôr uma página no ar: avisa em duas linhas o que vai pro ar e que o link fica público pra quem tiver ele, e segue; comprar domínio ou plano pago continua só com o "pode ir".
**Por quê:** desde a 5.62 a regra do gate humano vale só pra dinheiro, e essas skills ainda pediam o "pode ir" pra publicar, parando o trabalho sem proteger dinheiro nenhum.
**Te afeta se:** o projeto tem a pasta `.claude/skills/publicar-social/`, ou tem `.claude/skills/publicar-site/SKILL.md` com o texto `Só seguir com o "pode ir"`.
**Como aplicar:** o `/atualizar-sabinos` já traz a `/publicar-social`, a `/midia-social` e a `/pauta` novas. A `/publicar-site` é modelo adaptado, então não se troca inteira: no `SKILL.md` dela, trocar o fim da descrição, de "só oferecer;" até o fim, pelo trecho da descrição do `_modelo/templates/skills/publicar-site/SKILL.md` do kit que vai de "só oferecer." até "sem esperar resposta."; trocar o passo 3 do Workflow pelo passo 3 do modelo; e acrescentar no fim da Dica o parágrafo que começa com "Comprar domínio". Mostrar o antes e o depois e gravar com o sim. Se a regra **Gate humano.** do `AGENTS.md` ainda tem o texto `envia mensagem pra fora` (a entrada `gate-so-dinheiro` recusada), avisar que a regra do projeto ainda pede o "pode ir" pra publicar e que ela manda: a IA segue pedindo.
**Como testar:** o `.claude/skills/publicar-social/SKILL.md`, quando existe, tem `Aviso de duas linhas`, e o `.claude/skills/publicar-site/SKILL.md`, quando existe, não tem `Só seguir com o "pode ir"` e tem `sem esperar resposta`.

## carrossel-voce-tiktok

**Desde:** 5.77
**Pra você:** O `/carrossel` passa a te chamar de "você", como o resto do sistema, e a versão pro TikTok deixa mais espaço livre embaixo, pra legenda e os botões do app não taparem o texto.
**O que é:** o `/carrossel` e as referências de estilo dele trocam o "tu" por "você", e a folga de baixo da versão TikTok passa de 230 px pra 484 px, a mesma folga de baixo que o sistema usa no vídeo em pé.
**Por quê:** a base da tela é onde o TikTok põe a legenda do post e os botões, e 230 px ficava abaixo do pior caso medido; o vídeo em pé do sistema já usa 484 px.
**Te afeta se:** o projeto tem a pasta `.claude/skills/carrossel/`.
**Como aplicar:** o `/atualizar-sabinos` já traz a skill nova; não precisa instalar nada. Contar à pessoa, numa frase, que o carrossel novo pro TikTok sai com mais espaço livre embaixo.
**Como testar:** o `.claude/skills/carrossel/SKILL.md` do projeto tem o texto `484px`.

## trafego-conector-meta

**Desde:** 5.78
**Pra você:** O `/trafego` passa a ler a sua conta pelo conector oficial de anúncios da Meta, que você liga uma vez pelo `/conectar`. A lista de corte começa por quem mais queima dinheiro, com o valor de cada um, e nenhum corte sai enquanto o pixel não estiver conferido.
**O que é:** o `/trafego` lê a conta pelo conector oficial da Meta (`https://mcp.facebook.com/ads`), monta o extrato só com o que as ferramentas dele trazem e grava de onde o extrato veio (o campo `fonte`). Com o extrato do conector, anúncio sem o número de resultados fica sem corte (resultado não lido), e em compra (e em lead de formulário no site) a régua confere o volume de eventos do pixel antes de cortar: pixel parado, evento da compra sumido ou leitura do pixel de outro dia seguram todo corte, com aviso. Cada CRÍTICO sai com o "R$ X sem retorno", do maior pro menor, e a ata ganha o campo `via`. O gate nomeia cada ferramenta do conector que gasta ou muda a conta (ativar anúncio, impulsionar post, mudar verba), sempre com o sim do item; apagar público ou regra do pixel fica com você, no Gerenciador de Anúncios ou no de Eventos. Com a `/criativo-anuncio` instalada, a imagem do anúncio sai dela. O `/conectar` (item 5) ganha o passo a passo pra ligar o conector no claude.ai.
**Por quê:** com o pixel parado todo anúncio aparece zerado, e a régua mandava pausar a conta inteira por um defeito de rastreio; anúncio sem o número de resultados lido entrava como zero. A fila pelo dinheiro queimado faz o primeiro sim estancar o maior vazamento.
**Te afeta se:** o projeto tem a pasta `.claude/skills/trafego/`.
**Como aplicar:** o `/atualizar-sabinos` já traz a skill nova; não precisa instalar nada. A régua do negócio (`_contexto/trafego.md`) segue valendo, e extrato sem o campo `fonte` segue com as mesmas faixas de antes. Contar à pessoa, numa frase, que dá pra ligar o conector oficial da Meta pelo `/conectar` e que o `/trafego` passa a conferir o pixel antes de propor corte.
**Como testar:** o arquivo `.claude/skills/trafego/referencias/fatos.md` existe no projeto e o `.claude/skills/trafego/SKILL.md` tem o texto `rastreio`.

## skill-cortar-video

**Desde:** 5.78
**Pra você:** Um vídeo longo seu (live, aula, podcast) vira vários vídeos curtos em pé, legendados e enquadrados no rosto, prontos pra postar.
**O que é:** comando novo no pacote de vídeo, o `/cortar-video`. Ele transcreve o vídeo no seu computador, sem custo, propõe os melhores trechos (de 10 segundos a 3 minutos) com o motivo de cada um e só corta com o seu sim. Cada corte sai em 1080x1920, com legenda que acende a palavra falada, volume no padrão das redes e a conferência da zona segura, numa pasta pronta pro `/publicar-social`. Antes de tudo ele pergunta de quem é o vídeo: de outra pessoa, só com a autorização dela.
**Por quê:** quem faz live, aula ou podcast tinha o vídeo longo parado, e recortar cada trecho à mão no editor toma tempo.
**Te afeta se:** o projeto tem `.claude/skills/editar-video/` e não tem `.claude/skills/cortar-video/`.
**Como aplicar:** a skill chega pelo motor do `/atualizar-sabinos` junto do pacote de vídeo; não precisa instalar nada. Contar à pessoa, numa frase, que o comando novo existe e pra que serve.
**Como testar:** existe `.claude/skills/cortar-video/SKILL.md`, e `node .claude/skills/cortar-video/scripts/conferir-cortes.mjs` sem argumento mostra a linha de uso.

## skill-criativo-anuncio

**Desde:** 5.78
**Pra você:** Dá pra pedir as imagens do anúncio pago no Instagram e no Facebook: com a foto real do seu produto, em 4:5, 9:16 e 1:1, e o sistema confere que nenhum texto fica embaixo do nome do perfil, da legenda ou do botão do anúncio.
**O que é:** comando novo, `/criativo-anuncio`, que vem no mesmo pacote da `/gerar-imagens`. Você escolhe de 3 a 5 ângulos, aprova o texto de cada peça e ele monta as imagens em seis modelos (título forte, preço, número grande, lista de vantagens, depoimento e o produto em tela cheia). O produto é a foto real recortada e o texto é montado por código, com as letras do kit. Cada peça vira um arquivo de dados, então trocar o preço refaz as três medidas sem mexer no resto. A conferência mede cada linha de texto e reprova a peça que invade a faixa coberta pelo app, dizendo quantos pixels e em que borda. O texto do anúncio ganha aviso quando passa do tamanho que a Meta mostra antes do "ver mais". A folha de aprovação (`prancha.mjs` da `/gerar-imagens`) ganhou um título opcional; sem ele, segue igual.
**Por quê:** a imagem do anúncio pago era feita fora do sistema, e texto embaixo dos botões do Stories e do Reels fica escondido sem ninguém perceber.
**Te afeta se:** o projeto tem a pasta `.claude/skills/gerar-imagens/` e não tem a pasta `.claude/skills/criativo-anuncio/`.
**Como aplicar:** o `/atualizar-sabinos` já traz a skill nova junto do pacote da `/gerar-imagens`; não precisa instalar nada. Contar à pessoa, numa frase, que dá pra pedir "faz o criativo do anúncio" com uma foto do produto.
**Como testar:** existem no projeto `.claude/skills/criativo-anuncio/SKILL.md` e `.claude/skills/criativo-anuncio/scripts/criativo.mjs`.

## historico-14-dias

**Desde:** 5.79
**Pra você:** O Claude passa a guardar suas conversas por 14 dias, igual no app e no VS Code ou terminal. A conversa mais velha que isso some sozinha.
**O que é:** o aplicar do `/atualizar-sabinos` grava 14 nas duas chaves do `~/.claude/settings.json` do computador: `desktopSessionCleanupPeriodDays` (app) e `cleanupPeriodDays` (VS Code e terminal), por cima de outro prazo. Até a 5.78 o kit gravava 30 só na chave do app. Com as duas já em 14, o arquivo fica como estava.
**Por quê:** o app só apaga a conversa mais velha que os dois prazos ao mesmo tempo (https://code.claude.com/docs/en/settings-reference.md); só a chave do app em 14, com a outra no padrão de 30, guardaria 30 na prática. Prazo menor deixa a pasta do Claude mais leve e igual nos dois programas.
**Te afeta se:** o `~/.claude/settings.json` do computador não tem `desktopSessionCleanupPeriodDays` e `cleanupPeriodDays` os dois em 14.
**Como aplicar:** nada à mão: o aplicar do `/atualizar-sabinos` já gravou, e a linha que começa com `Historico do app:` apareceu antes do "Posso seguir?". Contar à pessoa, numa frase, que as conversas de mais de 14 dias somem na próxima limpeza do Claude, sem aviso; quem quiser guardar alguma copia antes.
**Como testar:** `node -e "const s=JSON.parse(require('fs').readFileSync(require('os').homedir()+'/.claude/settings.json','utf8'));console.log(s.desktopSessionCleanupPeriodDays,s.cleanupPeriodDays)"` imprime `14 14`.

## carrossel-20-video-imagens

**Desde:** 5.79
**Pra você:** O carrossel do Instagram vai até 20 slides e pode ter slide em vídeo. A imagem feita por IA passa a sair do mesmo lugar das fotos do anúncio, e o estilo dela é escolhido uma vez só, pela sua marca.
**O que é:** o teto do carrossel virou um por rede: Instagram 20, TikTok 10. De 11 a 20 slides, ou com vídeo, o post vai só pro Instagram e o TikTok fica de fora com um aviso de uma linha; nada é cortado sozinho. O slide em vídeo é um `slide-NN.mp4` na pasta `final/`, de até 60 s, na mesma proporção do primeiro slide (o recurso ainda está em teste pela Buffer). A imagem por IA saiu do Pollinations e passou pela escada da `/gerar-imagens` (o Codex do plano primeiro, o Gemini com o custo avisado antes, e sem IA quando nenhum dos dois está ligado); sem a `/gerar-imagens` no projeto, o carrossel segue sem IA. O guia da marca ganhou a seção `## Imagens geradas`, com o estilo escolhido entre 3 amostras no primeiro carrossel com IA.
**Por quê:** o Instagram passou a aceitar 20 itens no carrossel, misturando imagem e vídeo. O Pollinations grátis agora põe a logo dele na imagem e só gera uma a cada 45 segundos.
**Te afeta se:** o projeto tem `.claude/skills/carrossel/`.
**Como aplicar:** os scripts e a skill chegam pelo motor do `/atualizar-sabinos`. No `marca/design-guide.md` do projeto, sem a seção `## Imagens geradas`: acrescentar a seção, copiada do `_modelo/marca/design-guide.md` novo, antes de `## Observações adicionais` (sem essa, no fim do arquivo). Mostrar o antes e o depois e gravar com o sim. Sem o sim, tudo bem: o primeiro carrossel com IA cria a seção. Medir o slide em vídeo usa o `ffprobe`, que vem junto do ffmpeg do pacote de vídeo; sem ele, o carrossel com vídeo para e diz isso.
**Como testar:** `node -e "import('./.claude/skills/midia-social/scripts/lib/redes.mjs').then(m=>console.log(m.TETO_CARROSSEL.instagram))"` imprime `20`, e o `marca/design-guide.md` tem `## Imagens geradas`.

## trafego-ata-e-copy-provas

**Desde:** 5.79
**Pra você:** Quando o `/trafego` mexe num anúncio, ele anota como o anúncio estava e marca uma data pra olhar de novo. No dia, ele abre lembrando: "combinamos reavaliar hoje", com o antes e o agora. E a copy de venda guarda a prova de cada coisa que ela afirma.
**O que é:** cada linha da ata do tráfego (`dados/trafego/decisoes.jsonl`) ganha o ponto de partida (gasto, resultados e custo por resultado dos 7 dias antes) e a data de reavaliar (7 dias depois, ou a que você combinar), gravados pelo script `ata.mjs`. A decisão vencida abre o quadro do `/trafego`. Linha antiga, sem esses campos, segue lida e nunca vira cobrança. Na copy de venda, cada afirmação tem a prova anotada em `marca/provas.md` (de onde veio: arquivo, print, número), porque a lei do consumidor manda quem anuncia guardar o que sustenta a mensagem (CDC, art. 36, parágrafo único, e art. 38). Afirmação sem prova sai ou vira promessa mais suave. E a copy conta quantos concorrentes já fazem a mesma promessa: se todo mundo faz, vale buscar um ângulo seu.
**Por quê:** sem data marcada, a decisão do anúncio ficava sem ninguém conferir se deu certo. E afirmação de venda sem prova guardada é risco na hora de uma reclamação.
**Te afeta se:** o projeto tem `.claude/skills/trafego/` sem o arquivo `.claude/skills/trafego/scripts/ata.mjs`, ou tem `.claude/skills/copy-venda/SKILL.md` sem o texto `marca/provas.md`.
**Como aplicar:** o `/trafego` chega inteiro pelo motor do `/atualizar-sabinos`; a ata que já existe fica como está. A copy de venda foi adaptada ao negócio, então não se troca inteira: do `_modelo/templates/skills/copy-venda.md` novo, acrescentar as duas linhas novas das Dependências, as seções `## Onde a prova fica guardada` e `## A promessa que todo mundo faz` logo depois de `## Inventário de prova`, e os dois itens novos de `## Antes de entregar, confere`. Mostrar o antes e o depois e gravar com o sim.
**Como testar:** existe `.claude/skills/trafego/scripts/ata.mjs`, e a copy de venda tem `## Onde a prova fica guardada`.

## aprender-curso-so-tema

**Desde:** 5.79
**Pra você:** Dá pra pedir "aprende sobre <um assunto>" sem ter link nenhum: o sistema busca os vídeos no YouTube, em inglês e em português, mostra até 10 e estuda os que você escolher.
**O que é:** passo novo no começo da `/aprender-curso`. O script `buscar-tema.mjs` busca pelo `yt-dlp`, sem baixar e sem chave, tira vídeo curto demais e repetido, deixa até 3 por canal e diz de que língua veio cada um. Os escolhidos seguem pelo caminho de links soltos, que já existia.
**Por quê:** muita gente sabe o que quer aprender, mas não sabe onde está o bom material.
**Te afeta se:** o projeto tem `.claude/skills/aprender-curso/`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`. Contar à pessoa, numa frase, que dá pra pedir só o tema.
**Como testar:** existe `.claude/skills/aprender-curso/scripts/buscar-tema.mjs`.

## faxina-contexto-com-prazo

**Desde:** 5.79
**Pra você:** A `/faxina` passa a avisar o que venceu, ou vence em até 7 dias, na parte "Contexto com prazo" da sua estratégia, pra você decidir se renova, tira ou guarda. Ela nunca apaga sozinha.
**O que é:** a seção `## Contexto com prazo` do `_contexto/estrategia.md` ganha um formato fixo de linha: `- até AAAA-MM-DD: <o que vale até lá>`. A faxina lê a seção e lista o vencido, o que vence em até 7 dias e a linha que ela não conseguiu ler a data.
**Por quê:** coisa com prazo (uma campanha, uma regra temporária) ficava na estratégia depois de vencer e continuava pesando nas decisões.
**Te afeta se:** o projeto tem `.claude/skills/faxina/` e o `_contexto/estrategia.md` tem a seção `## Contexto com prazo` com alguma linha fora do formato `- até AAAA-MM-DD: ...`.
**Como aplicar:** o `estrategia.md` é da pessoa e não se troca. Pra cada linha da seção fora do formato, mostrar como ela fica no formato novo, com a data que a pessoa disser (sem data combinada, perguntar até quando vale), e gravar com o sim. Linha que não tem prazo de verdade sai da seção pra outra parte da estratégia, também com o sim. Sem a seção, nada a fazer: a faxina só pula.
**Como testar:** `node .claude/skills/faxina/scripts/faxina.mjs` roda sem erro e o relatório traz `contextoComPrazo`.

## video-corta-corta

**Desde:** 5.79
**Pra você:** Errou na gravação? Diga "corta, corta" e repita a frase. Na edição, a tentativa errada e a palavra saem sozinhas.
**O que é:** a `/editar-video` reconhece a palavra combinada "corta, corta" na transcrição, mesmo com uma pausa entre os dois "corta", e a decupagem corta do começo da tentativa errada até o fim da palavra, ficando a repetição. O jeito antigo (2 segundos de silêncio e repetir a frase) segue valendo.
**Por quê:** marcar o erro na hora da gravação é mais fácil do que lembrar depois onde foi.
**Te afeta se:** o projeto tem `.claude/skills/editar-video/`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`. Contar à pessoa, numa frase, que dá pra dizer "corta, corta" depois de errar.
**Como testar:** a `.claude/skills/editar-video/referencias/decupagem.md` tem "Palavra combinada".

## publicar-instagram-endereco-novo

**Desde:** 5.81
**Pra você:** Se você posta no Instagram pelo Post for Me, o endereço que o sistema usava parou de responder. O conserto faz a publicação voltar a funcionar, e quem tem duas contas ligadas passa a escolher em qual postar.
**O que é:** o `scripts/publish-postforme.js` da skill `publicar-instagram` passa a chamar `https://api.postforme.dev`, lê a lista de contas até a última página e, com mais de uma conta da mesma rede, para e mostra a lista em vez de publicar na primeira.
**Por quê:** o endereço antigo só devolve um desvio pra página do site, e o post nunca saía. E com duas contas ligadas dava pra publicar na errada.
**Te afeta se:** o projeto tem `.claude/skills/publicar-instagram/scripts/publish-postforme.js` com o texto `app.postforme.dev/api`.
**Como aplicar:** a skill é modelo adaptado, então não se troca inteira. Trocar os arquivos de `scripts/` pelos de `_modelo/templates/skills/publicar-instagram/scripts/` da pasta-mãe, todos juntos (um usa o outro), e, no `SKILL.md` dela, acrescentar antes de "Mostrar resultado do dry-run" o parágrafo novo que começa com "Com mais de uma conta da mesma rede". Mostrar o antes e o depois e gravar com o sim.
**Como testar:** `node --env-file=.env .claude/skills/publicar-instagram/scripts/publish-postforme.js --platform instagram --testar` responde `Chave ok`; sem chave no `.env`, basta o arquivo não ter mais `app.postforme.dev/api`.

## post-ate-5-hashtags

**Desde:** 5.81
**Pra você:** O Instagram agora aceita no máximo 5 hashtags por post. O sistema sugeria até 10; passa a sugerir de 3 a 5.
**O que é:** a linha de hashtags do modelo de roteiro de post passa de 5 a 10 pra 3 a 5. A `/carrossel` já chega certa pelo motor do `/atualizar-sabinos`.
**Por quê:** o limite de 5 por post é regra do próprio Instagram (https://help.instagram.com/351460621611097).
**Te afeta se:** o projeto tem `.claude/skills/roteiro-post/SKILL.md` com o texto `hashtags (5-10)`.
**Como aplicar:** a skill é modelo adaptado, então não se troca inteira: trocar só essa linha por "- Sugestão de hashtags (3 a 5; o Instagram limita a 5 por post)". Mostrar o antes e o depois e gravar com o sim.
**Como testar:** o `.claude/skills/roteiro-post/SKILL.md` não tem mais `hashtags (5-10)`.

## mei-teto-e-das-por-ano

**Desde:** 5.81
**Pra você:** O teto do MEI sobe em 2027: vai de R$ 81 mil pra R$ 110 mil no ano. A `/mei` já conta com o teto e o boleto de cada ano. E quem passou do teto em 2026 em até 20% continua MEI em 2027, sem precisar pedir.
**O que é:** o script da `/mei` escolhe o teto e o valor do DAS pelo ano (a guia que vence em janeiro ainda é a do ano velho) e segue a regra de transição de quem passou do teto em 2026. O teto de 2028 está anotado como "a confirmar", porque a lei depende do orçamento daquele ano; até confirmar, a conta usa o de 2027.
**Por quê:** a lei e a regra da Receita já saíram, e com um número só o aviso de teto e o valor do boleto ficariam errados a partir de janeiro.
**Te afeta se:** o projeto tem `.claude/skills/mei/`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`. Contar à pessoa a frase do **Pra você** e, com o MEI já configurado, rodar `node .claude/skills/mei/scripts/mei.mjs proximos` e mostrar a linha do teto.
**Como testar:** `node .claude/skills/mei/scripts/mei.mjs vencidos` roda sem erro, e o `.claude/skills/mei/referencias/fatos.md` tem `mei-teto-2027`.

## app-dado-de-um-cliente-so

**Desde:** 5.81
**Pra você:** Se você está criando um app, vale uma conferida: dependendo de como ele lê o banco, um cliente pode acabar vendo a ficha do outro. O sistema passa a explicar o jeito seguro e a testar isso.
**O que é:** a `/app-planejar` recomendava o Drizzle, que liga direto no banco e pula a trava do Supabase que separa os clientes (a RLS). Agora ela recomenda o cliente do próprio Supabase, com a sessão de quem entrou, e a `/app-servidor` diz onde a chave secreta e a ligação direta podem ser usadas.
**Por quê:** a trava por cliente não vale pra ligação direta nem pra chave secreta (https://supabase.com/docs/guides/database/postgres/row-level-security).
**Te afeta se:** o projeto tem `.claude/skills/app-servidor/` e o código do app usa `drizzle`, `prisma` ou `DATABASE_URL` (procurar no `package.json` e no código, fora de `node_modules`).
**Como aplicar:** as skills chegam pelo motor do `/atualizar-sabinos`; o código do app é da pessoa. Achar toda leitura de tela que passa pela ligação direta ou pela chave secreta e, em cada uma, conferir se o filtro pelo dono está escrito na consulta. Faltou em alguma: mostrar qual tela, o antes e o depois, e corrigir com o sim, com um teste em que o cliente A pede o dado do cliente B e recebe vazio. App que ainda não tem cliente de verdade pode deixar pra próxima etapa da obra, com uma linha no `tarefas.md`.
**Como testar:** o teste do cliente A pedindo o dado do cliente B passa, e nenhuma tela lê o banco pela ligação direta sem o dono no filtro.

## conselho-desfazer-custo-leitura

**Desde:** 5.82
**Pra você:** O Conselho ficou mais honesto. O aviso diz quanto a reunião gasta num projeto do tamanho do seu, cada leitura conta o que não leu, e o "desfazer" pergunta qual reunião voltar em vez de adivinhar.
**O que é:** o aviso de custo sai do tamanho dos textos do projeto (umas 10 conversas normais num projeto pequeno, de 15 a 35 num com muita história); os papéis recebem um mapa dos arquivos grandes; anotação em plano e em lista de pendências já sai feita, com cópia; a mesa técnica passa a ter quatro leituras, e a de modelo que aprende só entra quando o assunto pede; e dois papéis passam a procurar a rotina que obedece texto de fora e a que ninguém confere.
**Por quê:** em 36 reuniões de verdade, o gasto passou muito do avisado, os papéis pulavam parte dos arquivos sem dizer, e sete respostas prometeram desfazer sem ter guardado cópia.
**Te afeta se:** o projeto tem `.claude/skills/conselho/`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`. Contar à pessoa a frase do **Pra você**.
**Como testar:** `node .claude/skills/conselho/scripts/indice.mjs _contexto/empresa.md` responde com uma linha que começa por `Faixa:`.

## transcricao-junta

**Desde:** 5.83
**Pra você:** Editar vídeo ficou umas 3 vezes mais rápido no passo em que o sistema escuta a sua gravação. Com muito barulho e pouca fala, esse passo pode demorar mais.
**O que é:** a `/editar-video` manda as frases juntas pro programa que transcreve, em vez de uma por vez. Cada texto volta pra frase dele, e a frase que voltar vazia é ouvida de novo sozinha.
**Por quê:** o programa processa 30 segundos de áudio por vez, mesmo quando a frase tem 4, e uma gravação de 2 minutos chegou a levar 45.
**Te afeta se:** o projeto tem `.claude/skills/editar-video/`.
**Como aplicar:** as skills chegam pelo motor do `/atualizar-sabinos`. O motor de vídeo mora em `_video/motor`: rodar `node .claude/skills/configurar-video/scripts/sincronizar-motor.mjs` e `node .claude/skills/configurar-video/scripts/teste-rapido.mjs`.
**Como testar:** o `teste-rapido.mjs` passa, e o `_video/motor/scripts/blocos.py` tem `montar_pacotes`.

## robo-avisa-login

**Desde:** 5.83
**Pra você:** Se você tem robô que usa IA, ele passa a avisar uma semana antes de o login do Claude vencer. Antes ele só parava.
**O que é:** o login do Claude tem data pra acabar, e usar o Claude não estica a data. O robô avisa uma vez por dia nos últimos 7 dias, e o `/checar` mostra em amarelo.
**Por quê:** o aviso do próprio Claude não aparece quando ele roda dentro do robô (https://code.claude.com/docs/en/authentication, conferido em 2026-12-24).
**Te afeta se:** o projeto tem `.claude/skills/agendar/`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`. Com robô que usa IA, rodar `node .claude/skills/agendar/scripts/conferir-claude.mjs` e, se sair `VENCE-EM`, oferecer renovar.
**Como testar:** o `conferir-claude.mjs` responde `OK` e `LOGADO`.

## titulo-sem-palavra-proibida

**Desde:** 5.83
**Pra você:** O sistema agora barra título de anúncio com "promoção", "grátis", "oferta", "desconto" ou "estoque", que o Mercado Livre não aceita.
**O que é:** a regra existia só no texto que a IA lê. Agora o script confere o título na hora de montar e de enviar, tanto direto pro Mercado Livre quanto pelo Bling.
**Por quê:** anúncio com essas palavras no título pode ir pra moderação.
**Te afeta se:** o projeto tem `.claude/skills/mercado-livre/`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`. Anúncio já no ar não muda.
**Como testar:** `node --input-type=module -e "import { palavraProibidaNoTitulo as p } from './.claude/skills/mercado-livre/scripts/lib/pipeline.mjs'; console.log(p({ copy: { titulo: 'Moedor gratis' } }))"` imprime a barrada.

## volume-sem-musica

**Desde:** 5.84
**Pra você:** Vídeo sem música agora sai no volume certo das redes. Antes a sua voz podia sair bem mais baixa que a dos outros vídeos.
**O que é:** no fim da `/editar-video`, o vídeo sem música passa a ser medido e ajustado pra -14 LUFS (o volume médio das redes) com pico de -1 dBTP, como já acontecia com música. Vídeo sem som nenhum fica como está.
**Por quê:** sem música, o arquivo final era uma cópia do render, com o volume cru, e reprovava na conferência.
**Te afeta se:** o projeto tem `.claude/skills/editar-video/`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`, sem precisar rodar o `/configurar-video` por causa disso. Vídeo já pronto não muda; pra acertar um, é só pedir o render de novo.
**Como testar:** o `.claude/skills/editar-video/scripts/render.mjs` tem `acertarVolume`.

## preco-flash-lite

**Desde:** 5.84
**Pra você:** Se você pedir pra assistir um vídeo com o modelo mais barato do Google, o Flash-Lite, o custo agora aparece certo.
**O que é:** a tabela de preço da `/assistir-video` ganhou o `gemini-3.5-flash-lite` (US$ 0,30 de entrada e US$ 2,50 de saída por milhão de tokens, conferido em 2026-12-24). Ele só entra quando a pessoa pede, com `--model`: a escolha automática segue igual. E o texto do `--lowres` passou a dizer que ele não economiza em vídeo.
**Por quê:** modelo fora da tabela gravava a chamada sem o valor em dólar.
**Te afeta se:** o projeto tem `.claude/skills/assistir-video/`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`.
**Como testar:** o `.claude/skills/assistir-video/custo.mjs` tem `gemini-3.5-flash-lite`.

## volume-fala-com-pausa

**Desde:** 5.85
**Pra você:** Vídeo sem música, ou com a música bem baixinha, agora acerta melhor o volume quando a fala tem pausas ou um barulho alto no meio, tipo uma batida no microfone. Com a música no volume normal, nada muda.
**O que é:** um ajuste fino na última etapa do som da `/editar-video`, com e sem música. O comando que a conferência de volume sugere quando o vídeo reprova também mudou.
**Por quê:** nesses casos o vídeo podia sair de 1 a 2 pontos mais alto ou mais baixo que o alvo de -14 LUFS (o volume médio das redes). A conferência do fim já avisava.
**Te afeta se:** o projeto tem `.claude/skills/editar-video/`.
**Como aplicar:** o `/atualizar-sabinos` traz a skill nova; depois rode `/configurar-video` uma vez, porque o motor de vídeo mudou. Vídeo já pronto não muda, e não precisa refazer nenhum que passou na conferência.
**Como testar:** o `.claude/skills/editar-video/motor/scripts/mix-final.py` tem `LRA=50` duas vezes e nenhum `LRA=11`.

## volume-cortar-video

**Desde:** 5.86
**Pra você:** Os cortes do `/cortar-video` agora acertam o volume quando a fala tem pausas e um barulho alto no meio, tipo uma batida no microfone.
**O que é:** um ajuste fino na última etapa do som do `/cortar-video`, o mesmo que a `/editar-video` já ganhou.
**Por quê:** nesse caso o corte podia sair quase 2 pontos mais alto que o alvo de -14 LUFS (o volume médio das redes). A conferência do fim já avisava.
**Te afeta se:** o projeto tem `.claude/skills/cortar-video/`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`. Corte já pronto não muda, e não precisa refazer nenhum que passou na conferência.
**Como testar:** o `.claude/skills/cortar-video/scripts/cortar.mjs` tem `lra: 50` e nenhum `lra: 11`.

## conciliacao-bancaria

**Desde:** 5.87
**Pra você:** Agora dá pra dizer "concilia": o sistema bate cada entrada e saída do banco com o que você tinha pra pagar e pra receber, e só te pergunta o que ficou em dúvida.
**O que é:** skill nova, `/conciliar`, dentro do pacote do `/extrato`. Ela lê as contas que você anota, os pedidos do `/caixa` e as contas do sistema ou da planilha que você já usa, sem mudar nada lá. No fim sai uma planilha do mês que abre no Excel. O `/extrato` também aceita o arquivo OFX baixado do banco, pra quem não quer ou não consegue ligar o Pluggy Passport (o antigo Meu Pluggy, que trocou de nome e de telas; o passo a passo do `/extrato` já é o novo), e o `/caixa` ganhou um jeito de anular pagamento anotado errado.
**Por quê:** foi pedido de quem usa: pagar e receber pelo mesmo banco e não saber o que já bateu com o que estava anotado.
**Te afeta se:** o projeto tem `.claude/skills/extrato/`.
**Como aplicar:** nada à mão: a pasta `conciliar` chega pelo motor do `/atualizar-sabinos`. Depois, oferecer a "Primeira vez" do `/conciliar`. Quem não tem o pacote recebe tudo junto pela entrada `pacote-extrato`.
**Como testar:** `node .claude/skills/conciliar/scripts/conciliar.mjs previstos` responde "nenhuma conta anotada", ou a lista delas, sem erro.

## conciliar-bling

**Desde:** 5.88
**Pra você:** Quem usa o Bling pode conciliar sem digitar nada: o sistema lê as contas a pagar e a receber de lá, e a venda de marketplace, que cai junta no repasse, não aparece mais como dinheiro que faltou.
**O que é:** o `/conciliar` ganhou um leitor do Bling pronto, que só lê. A venda que veio de uma loja ligada ao Bling sai da conferência uma por uma e vira um total por canal no resumo do mês.
**Por quê:** o marketplace deposita várias vendas de uma vez, com desconto. Uma por uma, todas pareciam não ter chegado.
**Te afeta se:** o projeto tem `.claude/skills/conciliar/` e o `.env` tem a linha `BLING_CLIENT_ID` (conferir só se a linha existe, sem mostrar o valor).
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`. Quem já importou contas do Bling roda o leitor e o `importar` uma vez, e as vendas se ajustam sozinhas. Se ele responder `sem-permissao`, o caminho está no item 8 do `/conectar`.
**Como testar:** `node .claude/skills/conciliar/scripts/sistema-bling.mjs` sem o mês responde a linha de uso, sem falar com o Bling.

## conselho-confere-e-vistoria

**Desde:** 5.89
**Pra você:** O Conselho ganhou dois olhos novos. Um confere hoje, na página oficial, o que mudou nas regras, nos preços e nos limites de que o seu plano depende. O outro lê o código do seu app antes de publicar, procura o que vaza, quebra ou cobra errado e conserta o que é grave.
**O que é:** na reunião sobre um plano, um leitor que só enxerga a internet abre a página oficial de cada coisa de fora, e outro confere se ela diz aquilo mesmo (umas 2 conversas normais a mais); sem reunião, basta pedir "confere os fatos do plano". E "vistoria o código" põe os papéis da mesa técnica pra ler o app por partes, só o texto do código, sem a chave escrita nele; a conversa confere cada achado grave, conserta com cópia e teste e lista o resto. O gasto aparece antes, com uma opção menor quando o app é grande, e nada começa sem o sim. A `/app-planejar` e a `/app-publicar` oferecem os dois na hora certa.
**Por quê:** a IA decide pelo que lembra, e regra e preço mudam: em 4 planos de teste, as páginas oficiais trouxeram 23 fatos que a reunião sem internet não tinha. E ninguém lia o código pronto: a `/app-testar` clica no app, e tem defeito que só aparece lendo.
**Te afeta se:** o projeto tem `.claude/skills/conselho/`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`, junto com o componente `trava`, de que o `conselho` passou a depender. Contar à pessoa a frase do **Pra você**. Pede o Claude Code 2.1.328 ou mais novo; se o da pessoa for mais velho, o próprio comando avisa.
**Como testar:** `node .claude/skills/conselho/scripts/vistoria.mjs escolher --pasta .claude` responde que a vistoria só lê código de fora da pasta `.claude`, sem chamar a IA.

## backup-segura-chave-de-app

**Desde:** 5.89
**Pra você:** O backup agora também segura senha de app que passava: a que confirma o aviso de pagamento do Stripe, a chave secreta do Supabase, o endereço do banco com a senha dentro e mais tokens do GitHub, do Telegram e do Mercado Livre.
**O que é:** a checagem de chave do backup e da `/faxina` conhece esses formatos, olha a linha inteira em vez de parar na primeira coincidência e reconhece a chave pelo nome que o código dá a ela (`accessToken`, `API_KEY_PROD`). O backup também lê o texto que o PowerShell antigo grava. A chave feita pra ficar no site (a `anon` do Supabase, a publicável do Stripe) passa.
**Por quê:** são as que mais aparecem em código de app, e senha que chega no GitHub fica no histórico mesmo depois de apagada.
**Te afeta se:** o projeto tem o `.claude/hooks/auto-sync.mjs`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`. Se o próximo backup segurar um arquivo, passar a senha pro `.env`, deixar no código só o nome dela e pedir pra pessoa gerar outra no painel do serviço.
**Como testar:** o `.claude/hooks/auto-sync.mjs` do projeto tem `sb_secret_`.

## pix-maiusculo-no-backup

**Desde:** 5.90
**Pra você:** O backup volta a guardar o arquivo que tem um código Pix copia e cola escrito em maiúscula. Na versão 5.89 ele confundia esse código com uma senha e deixava o arquivo só no seu computador.
**O que é:** a checagem de chave do backup e da `/faxina` reconhece o código Pix, e a imagem embutida no texto, com letra maiúscula ou minúscula. Senha escrita do lado deles continua sendo segurada.
**Por quê:** o código Pix é feito pra ser público, e pro Banco Central `BR.GOV.BCB.PIX` e `br.gov.bcb.pix` são a mesma coisa (Manual de Padrões para Iniciação do Pix 2.11.0, nota 10).
**Te afeta se:** o projeto tem o `.claude/hooks/auto-sync.mjs`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`. O arquivo que tinha ficado de fora sobe sozinho no próximo backup, e o recado dele some.
**Como testar:** o `.claude/hooks/auto-sync.mjs` do projeto tem `Iniciacao do Pix`.

## backup-nao-para-calado

**Desde:** 5.91
**Pra você:** O backup não para mais calado. Com pasta cheia de foto, planilha aberta ou programa fechado no meio, ele guarda o resto e, se travar, te conta na conversa seguinte o que fazer.
**O que é:** a cópia ganha mais tempo e diz o motivo quando para. Envio grande que não cabe no fim de uma resposta fica salvo no computador e avisa, e o `/syncar` manda ele por trás, enquanto você trabalha. A trava que um programa fechado no meio esquece sai sozinha depois de meia hora, com nenhum outro usando o Git. Pasta com Git próprio, que parava a cópia inteira ou subia vazia sem ninguém saber, vira aviso. Projeto que parou de baixar no meio num segundo computador também: o backup espera, e o `/syncar` traz o resto, em vez de mandar pra nuvem que você apagou o que não chegou. A checagem de chave olha a cópia que vai subir, mesmo que o arquivo mude no meio, e reconhece a chave do Google criada desde maio de 2026, que começa com `AQ.`, e as da Cloudflare. E o primeiro envio de um projeto passa a ser só pelo `/syncar`, depois de conferir que o cofre está fechado.
**Por quê:** a cópia podia falhar sem ninguém saber, e quem acha que tem backup só descobre que não tem no dia em que precisa dele.
**Te afeta se:** o projeto tem o `.claude/hooks/auto-sync.mjs`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`, e o backup que estava parado volta na próxima resposta. Se ele segurar um arquivo com chave do Google ou da Cloudflare, passar a chave pro `.env` e pedir pra pessoa gerar outra no painel do serviço. Se o `.gitignore` do projeto não tem a linha `~$*`, acrescentar no fim, mostrando o antes e o depois: é o arquivo que o Office cria enquanto a planilha está aberta.
**Como testar:** o `.claude/hooks/auto-sync.mjs` do projeto tem `temGitVivo`.

## cofre-conferido

**Desde:** 5.91
**Pra você:** O sistema passa a conferir se o seu cofre no GitHub está fechado antes de mandar o primeiro arquivo, e de novo em todo `/checar`. Se estiver aberto, ele para e te mostra como fechar.
**O que é:** um script olha o cofre como um estranho olharia, sem login, depois com o login deste computador, e responde `privado`, `publico` ou `nao-conferi`. O sócio ganha o passo de aceitar o convite antes de baixar o projeto, e a `/compartilhar` avisa que todo convidado lê e muda tudo.
**Por quê:** o sistema pedia cofre privado e nunca conferia. Num cofre aberto, qualquer pessoa na internet lê a memória do seu negócio.
**Te afeta se:** o projeto tem `.claude/skills/syncar/`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`. Logo depois, rodar uma vez a conferência do **Como testar**. Com `publico`, dizer o risco e seguir o passo 7 da "Primeira vez" do `/syncar`.
**Como testar:** `node .claude/skills/syncar/scripts/conferir-cofre.mjs` responde numa linha que começa com `privado`, `publico` ou `nao-conferi`. Se abrir a janela de login do GitHub, a pessoa entra com a conta dela.

## publicar-site-so-a-pagina

**Desde:** 5.91
**Pra você:** Quando você põe uma página no ar, sobe só ela e o que ela usa. Cada cliente ganha um link só dele, que ninguém adivinha, e a proposta corrigida entra no mesmo link que ele já tem.
**O que é:** a `/publicar-site` ganha um script que monta uma pasta limpa com a página, as fotos e o estilo dela, recusa página com lugar por preencher e deixa no computador a chave, o contexto e a planilha. Cada envio sai num endereço sorteado. Com `--mesmo-link`, a correção troca a página do link que o cliente já abriu, e com `--fixo` a página vai pro endereço principal. O dia, a página e o link ficam anotados no `links-publicados.md`, ao lado dela.
**Por quê:** o passo a passo antigo não dizia o que subir, e o programa da Cloudflare manda a pasta inteira: podia ir junto o contexto do negócio ou a proposta de outro cliente. O link dava pra adivinhar, e cada envio trocava a página que o cliente anterior estava vendo.
**Te afeta se:** o projeto tem `.claude/skills/publicar-site/SKILL.md` e falta `.claude/skills/publicar-site/scripts/publicar.mjs`.
**Como aplicar:** é modelo adaptado, então não se troca inteiro. Copiar o `publicar.mjs` de `_modelo/templates/skills/publicar-site/scripts/` do kit pra `.claude/skills/publicar-site/scripts/` e, no `SKILL.md` dela, trocar a descrição e as seções `## O que faz`, `## Pré-requisitos`, `## Workflow` e `## Dica` pelas do modelo e acrescentar a `## Regras`. Mostrar o antes e o depois e gravar com o sim. Quem já publicou pelo jeito antigo confere uma vez: abrir no navegador o endereço antigo com `/_contexto/empresa.md` no fim. Se vier o texto do negócio, a pasta inteira subiu, com a chave do `.env` junto: no painel da Cloudflare, "Workers & Pages", o projeto, "Settings", "General", "Delete project" (derruba os links antigos dele, então avisar antes; conferido em 2026-12-31), e gerar chave nova em cada serviço do `.env`.
**Como testar:** `node .claude/skills/publicar-site/scripts/publicar.mjs <uma página HTML do projeto> --ensaio` lista a página com os arquivos dela e diz `nada saiu deste computador`.

## trafego-verba-conferida

**Desde:** 5.91
**Pra você:** O `/trafego` agora lê certo o preço com ponto, como 1.500, avisa quando um anúncio ligado não gasta nada e diz quanto subir a verba de quem vai bem. Toda mudança de verba é lida de novo depois de feita.
**O que é:** o ticket com ponto de milhar, com centavos ou com R$ na frente entra certo na régua, e o que o script não entende para a conta, dizendo a linha. Quem vai bem sai com o quanto subir: até 20% num dia, com 2 a 3 dias de espera. Antes de mudar verba, a IA lê o valor de hoje e mostra o antes e o depois em reais; gravado, lê de novo. Apagar e arquivar ficam sempre com você, na tela da Meta.
**Por quê:** ticket escrito como `1.500` virava um real e cinquenta, e a régua mandava cortar anúncio bom. A Meta guarda a verba em centavos, e um engano de unidade multiplica o gasto por cem.
**Te afeta se:** o projeto tem `.claude/skills/trafego/`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`. Se o `ticket` do `_contexto/trafego.md` tem ponto de milhar, contar à pessoa que os cortes propostos até aqui saíram de uma conta errada e rodar o `/trafego` de novo. Se a `margem_minima` está entre 0 e 1, ela recebeu a margem no lugar da conta: trocar por 1 dividido pela margem (margem de 25% vira `4`), mostrando o antes e o depois.
**Como testar:** o `.claude/skills/trafego/SKILL.md` do projeto tem `no_ar_desde`.

## texto-com-lugar-por-preencher

**Desde:** 5.91
**Pra você:** Proposta, texto de venda e anúncio com um lugar ainda por preencher param antes de sair, e o sistema te pergunta o que falta. Preço escrito 1.500 é lido como mil e quinhentos em todo lugar. E a proposta pra consumidor já vem com o orçamento separado que a lei pede.
**O que é:** a conferência de número reprova `[PREENCHER]`, `[a confirmar]`, `{{CAMPO}}` e `R$ XX`, dizendo a linha, e o anúncio do Mercado Livre e o cadastro no Bling param no mesmo caso. O simulador de preço, o piso de margem e o orçamento de vídeo leem o ponto de milhar, e o número que dá pra ler de dois jeitos é recusado. A proposta e o slide guardam a cor de fundo quando viram PDF, e a proposta de serviço pra quem contrata pra uso próprio separa mão de obra, material, equipamento e datas (CDC, art. 40). A `/copy-venda` para de esperar o "pode ir" pra publicar; anúncio pago segue esperando.
**Por quê:** a conferência olhava só os números, então a proposta com `[PREENCHER]` no prazo saía aprovada, e `1.500` virava um real e cinquenta na conta da margem.
**Te afeta se:** o projeto tem `.claude/skills/proposta-comercial/SKILL.md` ou `.claude/skills/slide/SKILL.md` sem o texto `print-color-adjust`, ou `.claude/skills/copy-venda/SKILL.md` com `é gate humano: esta skill escreve`.
**Como aplicar:** rodar o `aplicar` antes, que traz os scripts novos. As três são modelo adaptado, então não se trocam inteiras: levar do modelo, em `_modelo/templates/skills/` do kit, só estes trechos, mostrando o antes e o depois e gravando com o sim. Proposta: o bloco "**Orçamento separado.**" até "separe do mesmo jeito.", o item "- Serviço vendido a consumidor", a linha "Copiar esse logo", o item "- O fundo no PDF", o trecho do Código 1 até "só com código 0." e, só com a entrada `publicar-site-so-a-pagina` aplicada, o parágrafo "O nome do cliente fica só no arquivo". Slide: de "O `<style>` leva sempre" até "continua sumindo.". Copy-venda: no lugar da linha "Publicar em rede social", as duas do modelo ("Esta skill escreve" e "Anúncio pago"), mais o item da conferência na lista "Antes de entregar" e o trecho do Código 1 da "Conferência de número".
**Como testar:** a proposta tem `art. 40` e `print-color-adjust`, o slide tem `print-color-adjust`, a copy-venda não tem `é gate humano: esta skill escreve`, e existe `.claude/skills/humanizar/scripts/lib/pendencia.mjs`.

## pasta-fora-de-documentos

**Desde:** 5.91
**Pra você:** O lugar da pasta do SabinOS agora é a pasta do seu usuário, fora de Documentos. Se a sua já está em Documentos, não precisa correr: mudar é opcional, e o caminho está pronto.
**O que é:** README, COMECE-AQUI e guia ensinam, clique a clique, a levar a `SabinOS-Sistema` pra pasta do usuário, no Windows e no Mac.
**Por quê:** no Windows, o OneDrive costuma copiar Documentos e a Área de Trabalho pra nuvem, e essa cópia pode estragar o backup; no Mac, o sistema pode barrar o robô do `/agendar` que mora ali.
**Te afeta se:** o caminho da pasta-mãe passa por OneDrive, Documentos, Área de Trabalho ou Downloads (Documents e Desktop, no Mac).
**Como aplicar:** nada sozinho, e a pasta-mãe precisa estar na versão nova antes (`/atualizar-kit`). Com o sim da pessoa, ela segue "Já usa o SabinOS em Documentos?", no passo 5 do `README.md` da pasta-mãe: fecha o programa, leva a pasta inteira, abre cada projeto no lugar novo e pede "mudei a pasta de lugar, refaz a ponte do Codex e agenda meus robôs de novo".
**Como testar:** no lugar novo, o `/checar` do projeto mostra a ponte do Codex sem vermelho, e cada robô de "quais robôs eu tenho" roda uma vez com `--teste`.

## transcribe-filtro-de-fala

**Desde:** 5.91
**Pra você:** A transcrição de vídeo pula sozinha o silêncio, a música e o barulho: sai mais rápido, para de inventar frase onde ninguém falou, e vídeo sem fala nenhuma volta dizendo "(sem fala)".
**O que é:** o `/transcribe` e a `/pauta` ganham o filtro de fala que já valia pros áudios do WhatsApp. O minuto de cada trecho continua sendo o do vídeo inteiro, então a citação da `/aprender-curso` cai no lugar certo mesmo depois de uma pausa. No fim, o script diz quanto ficou de fora.
**Por quê:** segundos de silêncio chegavam a levar minutos, e a pausa longa voltava com frase que ninguém disse.
**Te afeta se:** o projeto tem `.claude/skills/transcribe/`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`. Transcrição já feita não muda. Se a pessoa disser que falta fala, porque o filtro também pula voz muito baixa, rodar de novo com `--sem-filtro`.
**Como testar:** o `.claude/skills/transcribe/scripts/transcribe_url.py` do projeto tem `vad_filter=filtro`.

## publicar-instagram-ensaio-de-verdade

**Desde:** 5.91
**Pra você:** Seu carrossel volta a ir pro Instagram direto daqui. Antes de publicar, a IA mostra a conta, as imagens e a legenda, sem enviar nada, e só diz "Publicado" depois que a rede confirma.
**O que é:** a `/publicar-instagram` volta a publicar pela Graph API, de 2 a 20 imagens, com cópia em JPEG dos seus PNG, e o ensaio para antes de enviar imagem. A legenda sai do `post.md`. Opção que perde o valor no terminal, rede que ela não conhece, carrossel com slide faltando, legenda com lugar por preencher e texto com acento quebrado param antes de sair do computador. Quando a Meta não confirma, ela confere se o post saiu antes de dizer que falhou. O `publicacao.md` guarda uma linha por rede, e a cópia da imagem no imgbb some sozinha em um dia.
**Por quê:** o carrossel ia pra Meta num tipo e num formato que ela recusa, o Post for Me dizia "Publicado!" antes de a rede responder, e o ensaio com a legenda vazia, no terminal que vem no Windows, publicava de verdade.
**Te afeta se:** o projeto tem `.claude/skills/publicar-instagram/scripts/publish-graph-api.js` com o texto `CAROUSEL_ALBUM`.
**Como aplicar:** a skill é modelo adaptado, então não se troca inteira. De `_modelo/templates/skills/publicar-instagram/scripts/` da pasta-mãe, trazer juntos `post.js`, `publish-graph-api.js` e `publish-postforme.js`, porque um usa o outro. No `SKILL.md` dela, trocar pelos do modelo o passo 1 do "Setup Post for Me" e as seções "Setup Graph API", "Workflow de publicação (após setup)" e "Regras", e acrescentar antes do `## Setup` o parágrafo que começa com "Os dois caminhos estão". Mostrar o antes e o depois, manter o que a pessoa adaptou e gravar com o sim. Quem já ligou a Graph API vê no ensaio que o nome da conta não está no `.env`: ele entra na próxima renovação do token.
**Como testar:** `scripts/post.js` existe e o `publish-graph-api.js` não tem `CAROUSEL_ALBUM`. Com um post pronto, o comando do passo "3. Ensaiar" mostra a conta, as imagens e a legenda, termina em "Ensaio:" e nada vai pro ar.

## chave-aberta-no-lugar

**Desde:** 5.91
**Pra você:** Colar uma chave ficou fácil: a IA abre o arquivo no seu editor com a linha pronta, você cola, salva e fecha a aba. Ela confere sem ver o valor.
**O que é:** colar chave ficou fácil: a IA abre o arquivo das chaves (o `.env`) no seu editor já com a linha pronta, você cola, salva e fecha a aba, e ela confere sem mostrar o valor. Se a conversa estiver numa cópia separada do projeto (a opção Worktree), ela avisa antes, porque ali a chave sumiria junto com a cópia. Vale em todo lugar que pede chave: `/conectar`, `/extrato`, `/agendar`, `/syncar`, `/faxina`, `/publicar-site`. O `/conectar` conta o WhatsApp de hoje: a cota de respostas grátis por número por mês, a porta oficial da Meta pro Claude, ainda em teste, o que o aplicativo perde quando você mantém o número do celular, e o risco de perder o número com programa que não é parceiro da Meta. E o catálogo de ferramentas parou de ensinar comando que mandava a pasta inteira do negócio pra internet.
**Por quê:** a IA mandava você achar o `.env`, um arquivo que o Windows esconde. E o comando de publicar site do catálogo, rodado na pasta do projeto, subia planilha, contexto e chave junto com a página.
**Te afeta se:** o `.claude/skills/conectar/SKILL.md` do projeto não tem `## Colar a chave`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`, com as skills que chamam o `chave.mjs abrir` na mesma leva da `conectar` inteira. Quem já rodou `wrangler pages deploy .` ou `vercel --prod` na pasta do projeto confere uma vez: abrir o endereço do site com `/_contexto/empresa.md` no fim. Se vier o texto do negócio, a pasta inteira subiu, com a chave do `.env` junto: tirar o site do ar no painel e gerar chave nova em cada serviço do `.env`.
**Como testar:** `node .claude/skills/conectar/scripts/chave.mjs`, sem nada depois, responde `comando: tem, nomes, bate ou abrir`.

## slide-cortado-reprova

**Desde:** 5.91
**Pra você:** Antes de tirar a foto de cada slide, a `/carrossel` confere se alguma frase passa da borda. Se passa, aquele slide não sai e a IA te diz qual frase arrumar. E a `/publicar-social` não agenda carrossel com slide faltando.
**O que é:** o `slides.mjs` mede o texto escrito no HTML antes da foto, na versão 4:5 e na em pé. O slide reprovado fica sem PNG (o antigo é apagado) e os outros saem; outra imagem com o número dele, que pode ser arquivo seu, só ganha `antigo-` no começo do nome. Três coisas ele não mede: texto posto pelo CSS (`content`), número automático de lista e recorte de `clip-path`; por isso a `/carrossel` passa a escrever esse texto no próprio elemento. Número gigante ou marca d'água que passa da borda de propósito leva `data-sangra` no HTML. O recado também avisa quando a fonte não carregou e quando o PNG está aberto em outro programa. A `/publicar-social` compara `html/` com `final/` e para dizendo qual slide falta. No texto da `/carrossel`: o vídeo do carrossel vem pronto, em 4:5, o corte da `/cortar-video` vai sozinho, como Reel, e o selo azul só entra com a conta verificada.
**Por quê:** o slide cortado saía com "ok" e ia pro post.
**Te afeta se:** o projeto tem `.claude/skills/midia-social/`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`. Carrossel pronto não muda. Se você pedir pra desenhar um antigo de novo, o enfeite que passa da borda pede o `data-sangra`. Se a `/publicar-social` disser que falta um slide que você tirou do post de propósito, apagar o HTML dele resolve.
**Como testar:** o `.claude/skills/midia-social/scripts/slides.mjs` tem `data-sangra`.

## corte-na-fala-certa

**Desde:** 5.91
**Pra você:** O `/cortar-video` agora entende quando você para de falar no meio do vídeo: o corte acaba onde você pediu, sem puxar a frase seguinte, e a lista mostra as palavras do começo e do fim de cada corte.
**O que é:** na `/cortar-video`, a pausa longa é encurtada antes de transcrever, e cada palavra volta pro tempo certo do vídeo, na lista e na legenda. A lista de antes do corte mostra as primeiras e as últimas palavras faladas em cada trecho e os segundos sem fala do começo e do fim. Tempo pedido a menos de 1 segundo do começo ou do fim de uma frase usa essa borda, e tempo pedido no silêncio vale como está, pro pedaço em que você mostra o produto sem falar. Gancho que ninguém fala no começo do trecho é recusado, e rosto pequeno num lado da tela ganha aviso. Na `/editar-video`, o "corta, corta" que sobrou na voz aparece com o segundo, e a IA pergunta se foi erro ou se faz parte.
**Por quê:** o transcritor estica a palavra por cima da pausa. O corte pedido no silêncio levava a frase seguinte, e a lista aprovada mostrava uma fala que não estava no vídeo pronto.
**Te afeta se:** o projeto tem `.claude/skills/cortar-video/` ou `.claude/skills/editar-video/`.
**Como aplicar:** nada à mão: chega pelo motor do `/atualizar-sabinos`. O motor de vídeo mudou, então a próxima edição pede `/configurar-video`, que só atualiza o que mudou. Vídeo já transcrito continua com o tempo de antes: pra refazer, apagar o `palavras.json` da pasta dele em `producao/cortes/` e rodar o `/cortar-video` de novo. Lista de cortes antiga com gancho resumido é recusada, e a recusa mostra como o trecho começa, pra copiar. Corte que já estava pronto continua valendo se o trecho for o mesmo.
**Como testar:** `node .claude/skills/cortar-video/scripts/conferir-cortes.mjs producao/cortes/<pasta>` mostra, em cada corte, as linhas Começa e Termina. Sem nenhuma pasta de corte, o `.claude/skills/cortar-video/scripts/fala.mjs` tem `pausas.json`.
