### Mídia social (depois do marketplace)

Os caminhos deste bloco partem da pasta-mãe (a raiz do SabinOS). Quem lê de dentro de um projeto (a `/mapear`, o `mercado-livre`, a `comecar-a-vender`, o `/atualizar-sabinos`) acha a origem um nível acima, em `../` (`_modelo/.claude/skills/` vira `../_modelo/.claude/skills/`, `.claude/skills/setup/referencias/` vira `../.claude/skills/setup/referencias/`), e copia pra dentro da pasta do projeto.

Perguntar na conversa, no formato de 4 partes:

> "Tenho também um pacote de redes sociais: sugere os posts da semana olhando o
> que funciona no seu nicho e o que os seus compradores perguntam, agenda no
> Instagram, TikTok e YouTube de uma vez e mede o resultado depois. É grátis pra
> usar; a única parte paga é uma análise de vídeo mais caprichada, opcional e
> sempre avisada antes. Quer que eu instale?
>
> Pergunto porque ele é grande (sete comandos que trabalham juntos), então só
> entra se fizer sentido.
>
> Tipo: 'quero, pra loja', 'quero, mas pro meu perfil pessoal', ou 'agora não'."

Resposta positiva: copiar pro projeto as sete pastas inteiras de
`_modelo/.claude/skills/` (`midia-social`, `pauta`, `decupar-referencia`,
`publicar-social`, `auditar-instagram`, `gerenciar-youtube`, `carrossel`). Nunca copiar
arquivo terminado em `.test.mjs` nem pasta `node_modules/`. O pacote vai
inteiro ou não vai: as skills dividem a mesma biblioteca de scripts. Copiar
também, se ainda não estiverem no projeto, a `assistir-video` e a `transcribe`:
a `decupar-referencia` e a `pauta` usam as duas. Copiar também o agente
`_modelo/.claude/agents/pauta-leitor.md` pra `.claude/agents/` do projeto: a `pauta`
despacha por ele quem lê legenda alheia, sem terminal nem internet. Depois:

- Na seção "Estrutura de pastas" do `AGENTS.md` do projeto, uma linha:

    - pacote de mídia social: `perfis/`, `inteligencia/`, `biblioteca/`, `producao/` e `_contexto/midia-social.md`, criados pela `/midia-social` na primeira vez

- Em `_contexto/ferramentas.md`: `| pacote de mídia social | instalado | <AAAA-MM-DD> | contas se ligam pela /midia-social, uma por vez |`
- Em `tarefas.md`: "rodar `/midia-social` (ele pergunta se o perfil é da loja ou pessoal e cria as pastas) e ligar o Buffer pelo guia que ele abre".

Resposta negativa: não copiar nada, e anotar em `tarefas.md` que o pacote de
mídia social existe e pode ser instalado depois pelo `/mapear`.
