### Ponte pro Codex

Criar a junction `.agents/skills` (apontando pra `.claude/skills`) na pasta do
projeto recém-criada, e também na pasta-mãe, se ainda não existir. É essa ponte
que deixa o Codex (CLI da OpenAI) enxergar as mesmas skills do Claude Code. Rodar
pelo comando do sistema operacional da pessoa:

- **Windows:** `node -e "const fs=require('fs'),p=require('path');fs.mkdirSync('.agents',{recursive:true});if(!fs.existsSync('.agents/skills'))fs.symlinkSync(p.resolve('.claude/skills'),'.agents/skills','junction')"`
  (não precisa de administrador; vai pelo Node porque funciona igual no Git Bash e
  no PowerShell: o `cmd /c` no Git Bash vira `C:/`, não faz nada e ainda sai sem
  erro; e se o link falhar, o Node sai com erro e a regra da cópia abaixo vale).
- **Mac/Linux:** `mkdir -p .agents && ln -sfn ../.claude/skills .agents/skills`.

No Mac, usar o comando como está: o alvo é relativo de propósito e sobrevive à
pasta mudando de lugar. No Windows não existe essa opção: junction
grava sempre o caminho absoluto, mesmo recebendo alvo relativo, é limitação do
formato. Consequência prática: se a pessoa mover a pasta do SabinOS de lugar, a
ponte quebra em silêncio, e o conserto é apagar `.agents\skills` e rodar o mesmo
comando de novo dentro da pasta. Deixar isso dito na mensagem final quando a ponte
for criada no Windows, com este texto exato (em teste real a frase saiu trocada,
chamando a ponte de "ponte pra backup" e mandando consertar com `/syncar`, que não
tem nada a ver):

> "Se um dia você mover a pasta do SabinOS de lugar, a ponte que deixa o Codex
> enxergar os comandos para de funcionar em silêncio. Nada de backup é afetado. O
> conserto é me pedir 'refaz a ponte do Codex' dentro da pasta do projeto."

Se o comando falhar (permissão, sistema de arquivos sem suporte a link), cair
pra cópia sem travar a criação do projeto: copiar a pasta `.claude/skills` inteira pra
`.agents/skills` e registrar em `_contexto/ferramentas.md` a linha
`| Ponte Codex | cópia | <AAAA-MM-DD> | não é link; /mapear e /atualizar
re-sincronizam |`. Cópia funciona igual pro Codex, só não acompanha skill nova
sozinha, e é por isso que o `/mapear`, o `/atualizar` e o `/checar` conferem se
a ponte é cópia e copiam de novo quando for.
