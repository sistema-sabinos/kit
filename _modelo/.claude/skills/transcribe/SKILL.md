---
name: transcribe
description: >
  Transcreve o vídeo de qualquer link ou arquivo do computador em texto, de graça e sem
  chave de API. É a rota padrão pra vídeo: use quando o usuário pedir pra transcrever,
  pedir o texto ou a legenda, perguntar o que o vídeo fala, ou colar um link de vídeo
  querendo saber do que se trata. O que aparece na tela é com o /assistir-video; por que o
  vídeo funciona, com o /decupar-referencia. Também com "transcribe install".
---

# Transcrever vídeo

Transforma em texto o vídeo de qualquer link, ou um arquivo de vídeo ou áudio que já está no computador. Usa o yt-dlp (baixa o áudio do link) e o faster-whisper (escuta o áudio e escreve o texto). Tudo roda na máquina da pessoa, sem pagar nada.

O pacote de vídeo tem outro programa de transcrição (o whisper.cpp, que o `/configurar-video` instala), porque o Remotion precisa dele pra legenda palavra por palavra. Os dois convivem de propósito: esta skill e a `/pauta` usam o faster-whisper, que roda em qualquer projeto, com ou sem o pacote de vídeo, e só é instalado quando a pessoa usa uma delas.

Respostas pro usuário saem em português.

**Python no Windows e no Mac/Linux:** no Windows o comando é `python` e o instalador de pacotes é `python -m pip`; lá `python3` não existe ou abre a Microsoft Store. No Mac e no Linux o comando é `python3` e o instalador é `pip3`. Cada comando abaixo aparece nos dois jeitos.

## Instalação

Se o usuário disser `/transcribe install` ou `/transcribe setup`, rodar este assistente de instalação no lugar do fluxo normal. Ir passo a passo, conversando: conferir, contar o resultado, consertar o que faltar e seguir pro próximo.

### Passo 1: conferir o Python 3

Windows:
```bash
python --version
```

Mac e Linux:
```bash
python3 --version
```

Precisa do Python 3.11 ou mais novo (o yt-dlp de hoje não roda no 3.10; o script recusa versão mais velha e diz o que instalar). Se não tiver, ou se for mais antigo, dizer ao usuário em uma frase o que falta, pedir o sim e instalar (quem roda o comando é a IA, nunca o usuário):
- **Mac:** `brew install python3`
- **Linux:** `sudo apt install python3 python3-pip`
- **Windows:** `winget install --id Python.Python.3.12 -e --source winget --accept-source-agreements --accept-package-agreements --disable-interactivity`, depois pedir pra pessoa esperar terminar o que roda nas outras conversas e fechar de vez o programa onde você conversa comigo (VS Code: fecha todas as janelas; app do Claude: ícone perto do relógio, botão direito, Sair; no Mac, Cmd+Q nos dois) e abrir de novo nesta pasta, numa conversa nova. Gerenciador de Tarefas só se não fechar. Na fala, o parêntese leva só o programa em uso, lido pelo shell (`echo "$CLAUDE_CODE_ENTRYPOINT"` no Bash, `$env:CLAUDE_CODE_ENTRYPOINT` no PowerShell): `claude-vscode`, só o VS Code; começando com `claude-desktop`, só o app; vazio ou outro valor, os dois.

### Passo 2: conferir os pacotes do Python

Windows:
```bash
python -m pip show faster-whisper 2>/dev/null && echo "OK: faster-whisper" || echo "MISSING: faster-whisper"
python -m pip show yt-dlp 2>/dev/null && echo "OK: yt-dlp" || echo "MISSING: yt-dlp"
python -m pip show yt-dlp-ejs 2>/dev/null && echo "OK: yt-dlp-ejs" || echo "MISSING: yt-dlp-ejs"
```

Mac e Linux:
```bash
pip3 show faster-whisper 2>/dev/null && echo "OK: faster-whisper" || echo "MISSING: faster-whisper"
pip3 show yt-dlp 2>/dev/null && echo "OK: yt-dlp" || echo "MISSING: yt-dlp"
pip3 show yt-dlp-ejs 2>/dev/null && echo "OK: yt-dlp-ejs" || echo "MISSING: yt-dlp-ejs"
```

Se faltar algum pacote, instalar. O yt-dlp daqui é a biblioteca de Python que o script importa, por isso vem pelo pip; o programa `yt-dlp` que a `/assistir-video` e a `/aprender-curso` chamam vem pelo winget no Windows. Os dois convivem. O `"yt-dlp[default]"`, com as aspas, traz junto o que o yt-dlp usa pra passar pelo desafio de JavaScript do YouTube; sem o `[default]`, o vídeo do YouTube pode não baixar.

Windows:
```bash
python -m pip install faster-whisper "yt-dlp[default]"
```

Mac e Linux:
```bash
pip3 install faster-whisper "yt-dlp[default]"
```

Se o yt-dlp e o faster-whisper estão OK e só o `yt-dlp-ejs` falta (yt-dlp instalado antes sem o `[default]`), instalar ou atualizar o `"yt-dlp[default]"`, que traz o `yt-dlp-ejs` na versão que combina com o yt-dlp:

Windows:
```bash
python -m pip install -U "yt-dlp[default]"
```

Mac e Linux:
```bash
pip3 install -U "yt-dlp[default]"
```

**Aviso:** na primeira transcrição o faster-whisper baixa um modelo do Whisper de uns 1,5 GB. É normal e só acontece uma vez.

### Passo 3: conferir o ffmpeg

```bash
which ffmpeg && ffmpeg -version | head -1 || echo "MISSING: ffmpeg"
```

Se não tiver, o mesmo jeito: dizer o que falta, pedir o sim e instalar:
- **Mac:** `brew install ffmpeg`
- **Linux:** `sudo apt install ffmpeg`
- **Windows:** `winget install --id Gyan.FFmpeg -e --source winget --accept-source-agreements --accept-package-agreements --disable-interactivity`, depois pedir pra pessoa esperar terminar o que roda nas outras conversas e fechar de vez o programa onde você conversa comigo (VS Code: fecha todas as janelas; app do Claude: ícone perto do relógio, botão direito, Sair; no Mac, Cmd+Q nos dois) e abrir de novo nesta pasta, numa conversa nova. Gerenciador de Tarefas só se não fechar. Na fala, o parêntese leva só o programa em uso, lido pelo shell (`echo "$CLAUDE_CODE_ENTRYPOINT"` no Bash, `$env:CLAUDE_CODE_ENTRYPOINT` no PowerShell): `claude-vscode`, só o VS Code; começando com `claude-desktop`, só o app; vazio ou outro valor, os dois.

### Passo 4: conferir o script

Windows:
```bash
python -c "import faster_whisper; import yt_dlp; print('All Python dependencies OK')"
```

Mac e Linux:
```bash
python3 -c "import faster_whisper; import yt_dlp; print('All Python dependencies OK')"
```

### Passo 5: mostrar o resultado

Mostrar um resumo assim:

```
Transcrever vídeo: resumo da instalação

  Python:         [OK/FALTANDO] (versão)
  faster-whisper: [OK/FALTANDO]
  yt-dlp:         [OK/FALTANDO]
  yt-dlp-ejs:     [OK/FALTANDO]
  ffmpeg:         [OK/FALTANDO]
  Script:         [OK/FALTANDO]
  Situação:       [Pronto pra usar / X itens precisam de atenção]

Teste: /transcribe https://youtube.com/watch?v=example
```

Se alguma coisa falhou, explicar em poucas palavras o que ainda falta consertar pra skill funcionar.

---

## Como chamar

`/transcribe <link>`: o link vai como argumento da skill.

No lugar do link também vale o caminho de um arquivo de vídeo ou áudio que está no computador (por exemplo `dados/aula.mp4`, a partir da pasta do projeto). Nesse caso o script não baixa nada: transcreve o arquivo direto.

Se não veio link nem arquivo, pedir pro usuário.

## Fluxo

1. **Se for link do YouTube**, tentar antes a legenda pronta, que sai na hora e de graça:

```bash
yt-dlp --no-playlist --skip-download --js-runtimes node --write-auto-subs --sub-langs "pt-orig" --sub-format vtt -o "dados/legendas/%(id)s.%(ext)s" "<url>"
```

O `pt-orig` é a trilha da língua falada no vídeo. Não veio nenhum arquivo: repetir com `--write-subs --sub-langs "pt"` no lugar de `--sub-langs "pt-orig"`. Vídeo falado em inglês: o mesmo com `en-orig` e depois `en`. Na dúvida da língua (canal de fora, vídeo dublado), `yt-dlp --no-playlist --js-runtimes node --print "%(language)s" "<url>"` responde: usar o começo dela (`pt-BR` vira `pt`). Pedir uma trilha por vez, nunca `pt.*`: ele pede também as traduções feitas por máquina, e o YouTube bloqueia no meio com erro `429`.

A legenda automática repete cada frase. Existe `.claude/skills/aprender-curso/scripts/limpar-legenda.mjs`: rodar `node .claude/skills/aprender-curso/scripts/limpar-legenda.mjs "dados/legendas/<id>.<língua>.vtt"` e entregar o `.txt` que ele grava ao lado. Sem o script, entregar o texto do `.vtt` sem os tempos e sem as frases repetidas. Depois de entregar, apagar os arquivos desse vídeo em `dados/legendas/`.

O `--js-runtimes node` liga o Node, que já está no computador, como o motor de JavaScript que o YouTube passou a pedir. yt-dlp antigo não conhece essa opção e recusa o comando inteiro (o erro fala em `no such option`): nesse caso, rodar o mesmo comando sem o `--js-runtimes node`.

Link copiado de dentro de uma playlist (com `&list=`): o `--no-playlist` pega só o vídeo do link, e o script faz o mesmo.

Veio um `.vtt` com fala dentro: entregar o texto e parar aqui, mesmo que o comando tenha terminado com erro `429` (bloqueio por excesso de pedidos). Não veio nenhum: seguir pros passos abaixo.

2. Perguntar ao usuário: "Quer com a marcação de tempo de cada trecho?" (Sim / Não)
3. Rodar o script de transcrição.

Windows:
```bash
python <skill_path>/scripts/transcribe_url.py "<url>" [--timestamps]
```

Mac e Linux:
```bash
python3 <skill_path>/scripts/transcribe_url.py "<url>" [--timestamps]
```

No lugar de `"<url>"` pode ir o caminho do arquivo no computador, também entre aspas. Acrescentar `--timestamps` se o usuário disse sim.

4. Mostrar a transcrição pro usuário. O script escreve o texto direto na saída do terminal. Ele pula o trecho em que não ouve voz (silêncio, música, barulho) e diz no fim quanto ficou de fora. Saiu `(sem fala)`: contar que não achou ninguém falando no vídeo. Se a pessoa disser que falta fala, rodar de novo com `--sem-filtro`.

## Quando o download falha

O Instagram costuma recusar o download sem login (o erro fala em "empty media response" ou em login). Não insistir no mesmo link. Com o pacote de mídia social no projeto (existe `.claude/skills/pauta/scripts/coletar.mjs`), baixar o Reel ou post público pelo Chrome dedicado, do mesmo jeito da `/decupar-referencia`:

```bash
node .claude/skills/pauta/scripts/coletar.mjs --perfil <@ do criador> --reels <codigo do link>
```

O mp4 sai em `inteligencia/base-ideias/<perfil>/videos/<codigo>.mp4`: transcrever esse arquivo. Sem o pacote, ou se a página pedir login, pedir pro usuário baixar o vídeo e passar o caminho do arquivo.

## Erro de dependência faltando

Se o script parar dizendo que falta alguma dependência, dizer ao usuário em uma frase o que falta, pedir o sim e instalar; nunca passar o comando pra ele rodar. O script sempre escreve o jeito do Mac e Linux; no Windows, trocar `pip3 install` por `python -m pip install`, e o ffmpeg vai pelo winget do Passo 3.

Windows:
```bash
python -m pip install "yt-dlp[default]" faster-whisper
```

Mac e Linux:
```bash
pip3 install "yt-dlp[default]" faster-whisper
brew install ffmpeg  # macOS
```

## Opções

- `--model <tamanho>`: tamanho do modelo do Whisper (padrão: `medium`). `small` é mais rápido e erra mais; `large-v3` é o mais preciso e o mais lento.
- `--timestamps`: põe a marcação de tempo `[M:SS]` na frente de cada trecho.
- `--sem-filtro`: escuta o áudio inteiro, até o trecho em que o script não ouviu voz. Só quando a pessoa disser que falta fala (voz muito baixa): demora mais e pode inventar frase onde ninguém fala.
