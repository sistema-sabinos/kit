1. Reabrir a conversa antiga pela lista de conversas (no VS Code, o botão de histórico no alto do painel; no app do Claude, a lateral) e rodar o `/atualizar` lá: a marca vai no diário de hoje e no de cada dia anterior desta sessão que ainda não termina na marca, e o aviso some daqueles dias. Gasta uma fatia do limite de uso, e a conversa que virou resumo volta só como resumo.
2. Pedir em palavras, nesta conversa, que a IA leia a conversa antiga e traga o que ficou sem passar pela Tabela. Nada de script lendo o `.jsonl` das conversas, que é formato interno do Claude.

A pessoa diz "dispensar": gravar `- HH:MM, sessão fechada pelo /atualizar (dispensada)` como última linha do diário de cada dia apontado, e o aviso some daqueles dias.
