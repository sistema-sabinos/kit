6. **`bem-vindo.html`.** Copiar `_modelo/templates/bem-vindo.template.html` pra
   raiz do projeto como `bem-vindo.html` e trocar cada marcador:
   - `{{NEGOCIO}}`, `{{PESSOA}}` (como a pessoa prefere ser chamada) e `{{DATA}}`
     (AAAA-MM-DD de hoje);
   - `{{COR_FUNDO}}`, `{{COR_DESTAQUE}}`, `{{COR_TEXTO}}` e `{{COR_CARD}}` pelas
     cores do `marca/design-guide.md` do projeto, e `{{FONTE_TITULO}}` e
     `{{FONTE_CORPO}}` pelas fontes dele. Guia vazio: visual neutro (`#FAFAF7`,
     `#2F5D50`, `#1F2328`, `#FFFFFF`, fonte `Inter` nas duas);
   - `{{LINK_FONTES}}` pela linha `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=<Fonte>:wght@400;700&display=swap">`
     quando a fonte existe no Google Fonts (uma por fonte), ou por nada. Espaço no
     nome da fonte vira `+` na URL (`Crimson Pro` fica `family=Crimson+Pro`);
   - `{{LOGO}}` por `<img class="logo" src="marca/<arquivo do logo>" alt="">` quando a
     pessoa mandou o logo no Passo 2 (o arquivo vai pra `marca/` do projeto), ou por nada;
   - `{{FATO_QUEM}}`, `{{FATO_FOCO}}` e `{{FATO_JEITO}}` pelos três fatos do teste
     de aceite, já confirmados;
   - `{{COMANDOS}}` por um `<li>` por comando da lista final do Passo 6, na mesma
     linguagem simples;
   - `{{PROXIMOS_PASSOS}}` por um `<li>` por linha, com as três primeiras linhas do
     `tarefas.md` (as do topo, semeadas no item 2), na mesma ordem;
   - `{{BACKUP}}` pela frase do backup que vale hoje, pela escolha do auto-sync e pelo
     GitHub. GitHub ligado é só quando, rodados na pasta do projeto, `git rev-parse
     --show-prefix` sai vazio (a pasta tem backup próprio, e não o de uma pasta acima) e
     `git remote get-url origin` devolve um endereço; qualquer outro resultado é GitHub
     ainda não ligado, o normal no primeiro dia. Auto-sync ligado e GitHub ligado: "O backup
     manda sozinho pro GitHub ao fim de cada resposta." Auto-sync ligado e sem GitHub: "O
     backup no GitHub ainda não está ligado: o <b>/syncar</b> liga ele uma vez, e daí em
     diante ele manda sozinho ao fim de cada resposta." Auto-sync recusado: "O backup
     automático ficou desligado, como você escolheu: o <b>/syncar</b> guarda no GitHub
     quando você chamar."

   Todo texto que vem das respostas da pessoa (nome, fatos, comandos, próximos passos)
   entra com `&` trocado por `&amp;` e `<` por `&lt;`, senão o navegador lê como
   código e a página quebra. As tags que este passo manda pôr (`<link>`, `<img>`,
   `<li>`, `<b>`) ficam como estão.

   Antes de mostrar, conferir no arquivo gravado que não sobrou nenhum `{{`,
   nenhum carimbo de hora do `RESPONDA-AQUI.txt` (procurar `[20`) e
   nenhum travessão (os caracteres U+2014 e U+2013; resposta colada do
   questionário é por onde ele costuma entrar). Abrir no navegador (Windows:
   `start bem-vindo.html`; Mac: `open bem-vindo.html`) e dizer em uma linha que é
   o retrato do que o sistema sabe hoje, tirado agora: a página não se atualiza
   sozinha quando os arquivos mudam.
