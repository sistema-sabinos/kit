# Regras da pasta-mãe, por extenso

> Arquivo do kit: a `/atualizar-kit` traz a versão nova. Vale só com a conversa aberta na pasta-mãe, e o `AGENTS.md` de
> lá manda ler antes de rodar `setup`, `novo-projeto` ou `atualizar-kit`, ou de mudar arquivo dela. Mora aqui porque o
> `AGENTS.md` da pasta-mãe entra em toda conversa de projeto, e estas regras não servem pra lá.

## Regras

- Setup ou projeto criado: avisar "esse processo fechou, pra economizar abre
  uma conversa nova na pasta do projeto".
- Erro corrigido no onboarding vira linha datada no `_contexto/licoes.md` do
  projeto criado.
- Nunca editar `_modelo/` (o molde dos próximos projetos) sem o usuário pedir
  explicitamente.
- A skill `segunda-opiniao` entra antes do ok do que é de risco alto (sem
  volta, gasto fora da permissão; lista no
  `_modelo/.claude/detalhe-regras.md`), uma vez quando nasce permissão nova no
  `autonomia.md` de um projeto, e quando o usuário pede. Aqui, a estrutura de
  pasta e o pacote de skills do `setup` e do `novo-projeto` são risco alto e vão
  juntos, num pacote só; pergunta simples da entrevista (um nome, um sim ou não)
  não chama revisor.
- O usuário nunca digita no terminal: quem roda comando é a IA, e dele só se
  pede clique (login, Autorizar, senha do computador) ou o que ele escreve no
  chat. Último caso (a IA ainda não existe na máquina, ou passo que só ele
  faz): clique a clique.
- Regra 7 do `AGENTS.md`, inteira: Trava barrou ("Barrada pela trava X, regra Y"): repetir o nome da trava e
  da regra pro usuário e decidir o próximo passo (seguir sem o passo, se era
  acessório, ou pedir o que falta), sem refazer a ação por outro caminho.
  Só na regra erro-interno do barrar-perigoso, em que a trava não conseguiu
  ler o comando, dá pra reescrever ele mais simples ou usar uma ferramenta
  equivalente, avisando o usuário. O usuário queria mesmo aquilo: anotar no
  `_contexto/licoes.md` do projeto que o `/setup` ou o `/novo-projeto` está
  criando (ainda sem a pasta, guardar a linha e gravar quando ela nascer; fora
  deles, no projeto que o usuário indicar) a lição com a marca `[trava X/regra Y]`.

## Estrutura e outros agentes

`RESPONDA-AQUI.txt` (registro da entrevista do `setup`, que se faz só no chat),
`_modelo/` (molde, nunca lugar de trabalhar), `_ferramentas/`
(verificador do kit e biblioteca antitrava), `docs/` (guias), `agentes/` (cópia-mestra dos conselheiros da `/clonar-especialista`, do aluno; o que vale é a cópia instalada em `~/.claude`) e uma pasta por projeto. O conteúdo real mora no `AGENTS.md`; o `CLAUDE.md` é só o
ponteiro `@AGENTS.md`. Funciona também no Codex, sem o backup automático (lá é
`/syncar` no fim da sessão); a ponte `.agents/skills` está no
`docs/roadmap-avancado.md`.
