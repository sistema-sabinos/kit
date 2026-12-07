### Conferir os programas (antes de qualquer pergunta)

1. Antes da primeira pergunta, conferir em silêncio. No Windows, pela ferramenta PowerShell
   (com conta claude.ai ela existe com ou sem Git); no Mac, pela Bash. O comando vai como está.

   Windows (roda no PowerShell 5.1):

   ```powershell
   $s=$env:Path; $r=[Environment]::GetEnvironmentVariable('Path','Machine')+';'+[Environment]::GetEnvironmentVariable('Path','User'); function Tem($nome,$p){ $env:Path=$p; $c=Get-Command $nome -ErrorAction SilentlyContinue; if (-not $c) { return $false }; if ($nome -eq 'node') { return [int] (((& node -v) -replace 'v','').Split('.')[0]) -ge 22 }; return $true }; $falta=@(); $reiniciar=@(); foreach ($p in 'git','node') { if (-not (Tem $p $s)) { if (Tem $p $r) { $reiniciar+=$p } else { $falta+=$p } } }; $env:Path=$s; if ($falta -and -not (Get-Command winget -ErrorAction SilentlyContinue)) { $falta+='sem-winget' }; if ($falta) { 'FALTA ' + ($falta -join ' ') } elseif ($reiniciar) { 'REINICIAR ' + ($reiniciar -join ' ') } else { 'OK' }
   ```

   Sem a ferramenta PowerShell (o Git já está, então a Bash existe): `node -v` pela Bash;
   versão 22 ou mais é `OK`, sem node ou menor é `FALTA node`, e a instalação vai por
   `winget.exe` na Bash com as mesmas flags.

   Mac (o Git só conta com as ferramentas da Apple no disco):

   ```sh
   f=""; d=$(xcode-select -p 2>/dev/null) && [ -x "$d/usr/bin/git" ] || f="$f git"; v=$(node -v 2>/dev/null | cut -c2- | cut -d. -f1); [ "${v:-0}" -ge 22 ] 2>/dev/null || f="$f node"; if [ -n "$f" ]; then echo "FALTA$f"; else echo OK; fi
   ```

2. O que fazer com a resposta:
   - `OK`: seguir sem falar nada.
   - `REINICIAR ...` (só Windows), texto exato:
     > "Os programas já estão instalados, só falta reabrir o programa pra ele enxergar. Até
     > lá, as ferramentas do Claude e as conexões ficam barradas. Espera terminar o que roda
     > nas outras conversas e fecha de vez o programa onde você conversa comigo (VS Code:
     > fecha todas as janelas; app do Claude: ícone perto do relógio, botão direito, Sair; no
     > Mac, Cmd+Q nos dois) e abre de novo nesta pasta, numa conversa nova. Gerenciador de
     > Tarefas só se não fechar. A gente continua daqui."

     Na fala, o parêntese leva só o programa em uso, lido pelo shell (`echo "$CLAUDE_CODE_ENTRYPOINT"`
     no Bash, `$env:CLAUDE_CODE_ENTRYPOINT` no PowerShell): `claude-vscode`, só o VS Code;
     começando com `claude-desktop`, só o app; vazio ou outro valor, os dois.
   - `FALTA ...` com Git e Node, avisar com este texto exato e já seguir pra instalação
     abaixo, sem esperar resposta (os dois são de graça):
     > "Antes de começar, faltam 2 programas que o sistema usa: o **Git**, que guarda o
     > histórico e faz o backup do seu trabalho, e o **Node**, o motor que roda as
     > ferramentas do SabinOS. Vou instalar agora, leva uns minutos. Pode aparecer uma janela do
     > Windows pedindo permissão. É só clicar em **Sim**."

     Faltando um só, a frase cita só ele. Se o Claude for pedir licença pra rodar o comando,
     junta: "Se eu pedir licença pra rodar o comando, clica em permitir também." No Mac, a
     última frase vira o aviso da janela da Apple. Node instalado abaixo da versão 22 também
     sai `FALTA node`: aí a frase diz que o Node daqui está velho e precisa da versão nova.
3. Instalar só para se faltar espaço no disco: aí dizer quanto falta e esperar a pessoa
   liberar. No Windows, um comando por programa, pela PowerShell com `timeout` de 600000:

   ```
   winget install --id Git.Git -e --source winget --accept-source-agreements --accept-package-agreements --disable-interactivity
   winget install --id OpenJS.NodeJS.LTS -e --source winget --accept-source-agreements --accept-package-agreements --disable-interactivity
   ```

   Quem decide se deu certo é a conferência rodada de novo; o código de saída do winget não
   vale (sai diferente de 0 quando o programa já existia). O esperado é `REINICIAR`, com o
   texto dele. Continuou `FALTA`: provavelmente a pessoa clicou em Não; oferecer de novo, ou
   mandar pra seção 2 do Guia de Instalação (o PDF que veio junto com o zip, fora dele). Com `sem-winget`: mandar pra seção 2, com
   git-scm.com/downloads/win e nodejs.org, e pedir pra chamar de novo quando terminar.
4. No Mac:
   - Git: rodar `xcode-select --install` e dizer: "Abriu uma janela da Apple oferecendo
     instalar as ferramentas de linha de comando. Clica em **Instalar** e depois em
     **Concordo**. Se ela não aparecer, pode ter aberto atrás desta janela: aperta **Cmd+Tab**
     pra achar. O download demora um pouco, me avisa quando terminar."
   - Node: rodar
     `curl -fsSLo "$HOME/Downloads/node.pkg" "https://nodejs.org/dist/latest-v24.x/$(curl -fsSL https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt | grep -o 'node-v[0-9.]*[.]pkg')" && open "$HOME/Downloads/node.pkg"`
     e dizer: "Abriu o instalador do Node. Vai clicando em **Continuar** e **Instalar**. Se
     ele pedir a senha do Mac, é a mesma de ligar o computador."
   - Depois, conferir de novo; continuou `FALTA`, pedir pra esperar terminar o que roda nas
     outras conversas e fechar de vez o programa onde você conversa comigo (VS Code: fecha
     todas as janelas; app do Claude: ícone perto do relógio, botão direito, Sair; no Mac,
     Cmd+Q nos dois) e abrir de novo nesta pasta, numa conversa nova. Gerenciador de Tarefas
     só se não fechar. Na fala, o parêntese leva só o programa em uso, lido pelo shell
     (`echo "$CLAUDE_CODE_ENTRYPOINT"` no Bash, `$env:CLAUDE_CODE_ENTRYPOINT` no PowerShell):
     `claude-vscode`, só o VS Code; começando com `claude-desktop`, só o app; vazio ou outro
     valor, os dois. Sem brew, que pede senha no terminal.
5. ffmpeg, Python e yt-dlp: quem instala é a skill que usa (`/configurar-video`, `/transcribe`,
   `/assistir-video`): no Windows sempre pelo winget com as mesmas flags, no Mac pelo caminho
   que a própria skill dá.
