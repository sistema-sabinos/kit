### Anúncio pago (antes de escolher as skills)

Os caminhos deste bloco partem da pasta-mãe (a raiz do SabinOS). Quem lê de dentro de um projeto (a `/mapear`, o `mercado-livre`, a `comecar-a-vender`, o `/atualizar-sabinos`) acha a origem um nível acima, em `../` (`_modelo/.claude/skills/` vira `../_modelo/.claude/skills/`, `.claude/skills/setup/referencias/` vira `../.claude/skills/setup/referencias/`), e copia pra dentro da pasta do projeto.

Perguntar na conversa, no formato de 4 partes:

> "Você investe em anúncio pago no Instagram ou no Facebook hoje, ou pretende investir nos próximos meses?
>
> Pergunto porque, se sim, eu já instalo aqui o comando que cuida disso: ele
> calcula quanto vale um resultado pro seu negócio e, toda vez que você chamar,
> te diz o que está queimando dinheiro e o que merece mais verba.
>
> Tipo: 'sim, rodo anúncio no Instagram', 'ainda não, mas quero começar', ou
> 'não, meu movimento vem de indicação'."

Resposta positiva ou "pretendo": copiar a pasta `_modelo/.claude/skills/trafego/`
inteira, com `referencias/` e `scripts/` dentro, pro `.claude/skills/` do
projeto, e registrar em `_contexto/ferramentas.md` que a skill está instalada e
ainda sem régua, porque a régua nasce na primeira vez que a pessoa rodar
`/trafego`. Quem anuncia só dentro do Mercado Livre (Mercado Ads) não recebe a
`trafego`: o Ads vem no pacote de marketplace, oferecido logo abaixo.

Resposta negativa: não copiar nada, e anotar em `tarefas.md` que o `/trafego`
existe e pode ser instalado depois com o `/mapear`, que acha a skill em
`_modelo/.claude/skills/trafego/`.
