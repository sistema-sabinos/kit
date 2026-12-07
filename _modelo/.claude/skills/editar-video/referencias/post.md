# O `post.md` do vídeo aprovado (passo 8)

- Pasta da `/pauta`: o `post.md` já existe. Releia contra o vídeo final e só
  mude o que o vídeo mudou, mostrando ao aluno.
- Pasta nova: preencha o `post.md` copiado no passo 1 (sem pacote de mídia
  social, crie com as mesmas seções do molde: `# Post: <título>`, a linha `ia:`,
  `## Legenda`, `## YouTube titulo` e `## YouTube descricao`). A legenda tem de 3 a
  6 linhas e fecha com a chamada do vídeo; o título do Short é curto e diz o
  assunto; a descrição do Short repete a promessa em duas ou três linhas. Nenhum
  texto entre `<` e `>` pode sobrar na legenda nem nas seções do YouTube, senão o
  agendador recusa.
- A linha `ia:` fica `ia: sim` se o vídeo tiver imagem ou voz gerada por IA
  (o cenário gerado pelo Gemini ou pelo Codex conta), senão `ia: nao`.
- No `final/` fica só o vídeo pronto: o agendador pega o `.mp4` mais novo que
  não tenha `-preview` no nome. Prévia de teste leva `-preview` no nome.

Mostre a legenda ao aluno e feche dizendo: com o pacote de mídia social, "Pra
agendar, chama a `/publicar-social` com a pasta `<slug>` e o horário"; sem ele,
"O vídeo e a legenda estão prontos pra postar à mão, e a pasta já está no formato
que a `/publicar-social` lê quando o pacote de mídia social for instalado".
