#!/usr/bin/env node
// Abre (ou reaproveita) o Chrome dedicado deste projeto, na porta propria dele, sem depender de pacote.
// Uso, da raiz do projeto: node .claude/skills/conectar/scripts/abrir-chrome.mjs [--leitura] [--sem-janela | --fechar]
// --sem-janela: tarefa sem a pessoa na frente. --fechar: fecha o Chrome deste projeto (so ele).
// --leitura (5.96): o Chrome de leitura, sem login, com perfil e porta proprios.
import { abrirChrome, avisosDeAbrir, fecharChrome, opcoesDeAbrir, perfilDedicado, perfilLeitura } from './lib/navegador.mjs'
import { RAIZ } from './lib/raiz.mjs'

try {
  const o = opcoesDeAbrir(process.argv.slice(2))
  const perfil = o.leitura ? perfilLeitura(RAIZ) : perfilDedicado(RAIZ)
  const nome = o.leitura ? 'Chrome de leitura' : 'Chrome dedicado'
  if (o.fechar) {
    const r = await fecharChrome({ raiz: RAIZ, perfil })
    if (r.fechado) console.log(`${nome} fechado (porta ${r.porta}).`)
    else if (r.estado === 'porta-fechada') console.log(`O ${nome} ja estava fechado (porta ${r.porta}).`)
    else {
      console.error(`Nao fechei nada: quem responde na porta ${r.porta} nao e o ${nome} deste projeto (${r.estado}).`)
      process.exitCode = 1
    }
  } else {
    const r = await abrirChrome({ raiz: RAIZ, perfil, headless: o.headless })
    if (r.jaEstavaAberto) console.log(`O ${nome} ja estava aberto na porta ${r.porta}${r.semJanela ? ', sem janela' : ''}.`)
    else console.log(`${nome} aberto na porta ${r.porta}${o.headless ? ', sem janela' : ''} (processo ${r.pid}). Perfil em ${perfil}.`)
    for (const linha of avisosDeAbrir(r, o.headless, o.leitura)) console.log(linha)
    if (o.leitura) console.log('Esse Chrome e so de leitura: nao entre em conta nenhuma nele.')
    else if (!o.headless && !r.semJanela) console.log('Na primeira vez, entre na conta do site nessa janela. O login fica salvo nesse perfil, so nele.')
  }
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
