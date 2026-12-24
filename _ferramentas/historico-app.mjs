#!/usr/bin/env node
// Historico de 14 dias (5.54, C4, decisao 6; 14 dias e as duas chaves desde a 5.103): grava
// desktopSessionCleanupPeriodDays: 14 (app) e cleanupPeriodDays: 14 (VS Code e terminal) no
// ~/.claude/settings.json do usuario, nunca no do projeto (a chave do app vale so no settings do usuario
// ou no gerenciado). Sem a do app, o app guarda as conversas sem prazo; e ele so apaga a conversa mais
// velha que os dois prazos (https://code.claude.com/docs/en/settings-reference.md), entao so a do app em
// 14, com a outra no padrao de 30, guardaria 30. Chamado no fim do /setup e do /atualizar-kit e no
// aplicar do atualizar-projeto.mjs (depois do sim do /atualizar-sabinos).
// Preserva as outras chaves; valor diferente de 14 vira 14; com as duas em 14 o arquivo fica como
// estava. JSON quebrado sai 2 sem gravar.
// 5.79: grava tambem language: "portuguese" quando a chave falta ou esta vazia. O microfone do chat usa a mesma
// chave e, vazia, ouve em ingles (https://code.claude.com/docs/en/voice-dictation). Idioma que a pessoa ja
// escolheu fica.
// 5.105: chamado direto, liga tambem os padroes do Claude (padroes-claude.mjs) e imprime o aviso. Mora aqui porque
// quem ja tem o SabinOS chama este script pela skill antiga; falha la nunca derruba o historico.
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const CHAVE = 'desktopSessionCleanupPeriodDays'
export const CHAVE_TERMINAL = 'cleanupPeriodDays'
export const DIAS = 14
export const CHAVE_IDIOMA = 'language'
export const IDIOMA = 'portuguese'

const semIdioma = v => v == null || (typeof v === 'string' && v.trim() === '')

// Devolve { codigo, caminho, estado, idioma }: estado gravado, igual ou quebrado; idioma gravado, igual ou outro
export function gravarHistorico(home = homedir()) {
  const caminho = join(home, '.claude', 'settings.json')
  let atual = {}
  if (existsSync(caminho)) {
    try {
      const t = readFileSync(caminho, 'utf8')
      const sem = t.charCodeAt(0) === 0xFEFF ? t.slice(1) : t
      // vazio nao tem configuracao a preservar: vale como {}
      atual = sem.trim() === '' ? {} : JSON.parse(sem)
    } catch { atual = null }
    if (!atual || typeof atual !== 'object' || Array.isArray(atual)) return { codigo: 2, caminho, estado: 'quebrado', idioma: 'quebrado' }
  }
  const idioma = semIdioma(atual[CHAVE_IDIOMA]) ? 'gravado' : (atual[CHAVE_IDIOMA] === IDIOMA ? 'igual' : 'outro')
  const estado = atual[CHAVE] === DIAS && atual[CHAVE_TERMINAL] === DIAS ? 'igual' : 'gravado'
  if (estado === 'igual' && idioma !== 'gravado') return { codigo: 0, caminho, estado, idioma }
  const novo = { ...atual, [CHAVE]: DIAS, [CHAVE_TERMINAL]: DIAS }
  if (idioma === 'gravado') novo[CHAVE_IDIOMA] = IDIOMA
  mkdirSync(join(home, '.claude'), { recursive: true })
  writeFileSync(caminho, JSON.stringify(novo, null, 2) + '\n')
  return { codigo: 0, caminho, estado, idioma }
}

const FRASE = {
  gravado: c => `Historico do app: 14 dias no app e no VS Code ou terminal, gravado em ${c}`,
  igual: c => `Historico do app: ja estava em 14 dias no app e no VS Code ou terminal em ${c}`,
  quebrado: c => `Historico do app: o ${c} tem JSON quebrado, nada foi gravado`,
}
const FRASE_IDIOMA = {
  gravado: c => `Idioma do Claude e do microfone: portugues, gravado em ${c}`,
  igual: c => `Idioma do Claude e do microfone: ja estava em portugues em ${c}`,
  // Codex comum da 5.79: o settings da pasta-mae ganha do do computador, entao la dentro vale o portugues
  outro: c => `Idioma do Claude e do microfone: ficou o que voce ja tinha escolhido em ${c} (so na pasta SabinOS-Sistema, a do setup, ele fica em portugues)`,
}

function chamadoDireto() {
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])
  } catch {
    return false
  }
}

if (chamadoDireto()) {
  try {
    const r = gravarHistorico()
    console.log(FRASE[r.estado](r.caminho))
    if (FRASE_IDIOMA[r.idioma]) console.log(FRASE_IDIOMA[r.idioma](r.caminho))
    process.exitCode = r.codigo
    if (r.codigo === 0) {
      try {
        const { ligarPadroes, linhasDoAviso, versaoDoClaude } = await import('./padroes-claude.mjs')
        for (const linha of linhasDoAviso(ligarPadroes(), { versao: versaoDoClaude() })) console.log(linha)
      } catch (e) {
        console.log(`Padroes do Claude: nao deu pra gravar (${e.code || e.message})`)
      }
    }
  } catch (e) {
    console.log(`Historico do app: nao deu pra gravar (${e.code || e.message})`)
    process.exitCode = 1
  }
}
