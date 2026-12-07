### Vídeo do produto (só com o marketplace)

Os caminhos deste bloco partem da pasta-mãe (a raiz do SabinOS). Quem lê de dentro de um projeto (a `/mapear`, o `mercado-livre`, a `comecar-a-vender`, o `/atualizar-sabinos`) acha a origem um nível acima, em `../` (`_modelo/.claude/skills/` vira `../_modelo/.claude/skills/`, `.claude/skills/setup/referencias/` vira `../.claude/skills/setup/referencias/`), e copia pra dentro da pasta do projeto.

Só quando o pacote de marketplace acabou de entrar. Perguntar na conversa, no
formato de 4 partes:

> "Pro marketplace tenho também o vídeo do produto: faz o vídeo do anúncio sem
> você filmar nada, a partir das dúvidas que os compradores deixam nos
> concorrentes. Gerar vídeo por IA custa alguns dólares por vídeo, sempre
> mostrado antes de gastar. Quer que eu instale?
>
> Pergunto porque ele usa o pacote de vídeo: se o vídeo ainda não entrou, entra
> junto, com os mesmos 4 GB.
>
> Tipo: 'quero', ou 'agora não'."

Resposta positiva: copiar pro projeto a pasta inteira `video-produto` de
`_modelo/.claude/skills/` e, se ainda não estiverem no projeto,
as quatro do bloco Vídeo de `.claude/skills/setup/referencias/pacote-video.md` (`configurar-video`, `editar-video`, `gerar-imagens`,
`assistir-video`), com as duas anotações de lá. Nunca copiar arquivo terminado
em `.test.mjs` nem pasta `node_modules/`.

Resposta negativa: não copiar nada, e anotar em `tarefas.md` que o vídeo do
produto existe e pode ser instalado depois pelo `/mapear`.
