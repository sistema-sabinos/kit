### Vídeo (depois do marketplace, pra todo mundo)

Os caminhos deste bloco partem da pasta-mãe (a raiz do SabinOS). Quem lê de dentro de um projeto (a `/mapear`, o `mercado-livre`, a `comecar-a-vender`, o `/atualizar-sabinos`) acha a origem um nível acima, em `../` (`_modelo/.claude/skills/` vira `../_modelo/.claude/skills/`, `.claude/skills/setup/referencias/` vira `../.claude/skills/setup/referencias/`), e copia pra dentro da pasta do projeto.

Perguntar a todo mundo, tenha entrado ou não o pacote de marketplace. Na
conversa, no formato de 4 partes:

> "Tenho um pacote de vídeo em pé, o formato do Shorts, do Reels e do TikTok:
> edita o vídeo que você grava no celular, com corte, legenda, zoom e música, e
> transforma um vídeo longo (live, aula, podcast) em vários vídeos curtos. Serve pra quem já posta vídeo assim ou pretende postar. Editar é grátis; as
> partes pagas (imagem de fundo feita por IA e uma conferência final por IA) são
> opcionais e sempre mostradas antes de gastar. Quer que eu instale?
>
> Pergunto porque ele pede uns 4 GB livres no computador na instalação (uns 3 GB
> depois), então só entra se fizer sentido. Música e a maior parte dos efeitos
> sonoros você baixa grátis nos sites certos, eu mostro onde; dois efeitos
> básicos, o pop e o acende, o kit já cria.
>
> Tipo: 'quero', 'quero, mas configuro outro dia', ou 'agora não'."

Resposta positiva: copiar pro projeto as três pastas inteiras de
`_modelo/.claude/skills/` (`configurar-video`, `editar-video`, `cortar-video`) e, se ainda
não estiverem no projeto, a `gerar-imagens` (faz a imagem de fundo do vídeo) com a
`criativo-anuncio`, que vem no mesmo pacote, e a `assistir-video` (o vídeo usa ela
na conferência final). Nunca copiar arquivo
terminado em `.test.mjs` nem pasta `node_modules/`. Depois:

- Em `_contexto/ferramentas.md`: `| pacote de vídeo | instalado, motor ainda não | <AAAA-MM-DD> | o motor entra pela /configurar-video, uma vez |`
- Em `tarefas.md`: "rodar `/configurar-video` num dia com tempo e internet boa (baixa uns 4 GB); ele termina com um vídeo de teste".

Resposta negativa: não copiar nada, e anotar em `tarefas.md` que o pacote de
vídeo existe e pode ser instalado depois pelo `/mapear`.
