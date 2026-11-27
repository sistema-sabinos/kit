#!/usr/bin/env node
// Historico de 30 dias do app (5.54, C4, decisao 6): grava desktopSessionCleanupPeriodDays: 30 no
// ~/.claude/settings.json do usuario, nunca no do projeto (a chave vale so no settings do usuario
// ou no gerenciado). Sem ela o app guarda as conversas sem prazo. Chamado no fim do /setup e do
// /atualizar-kit e no aplicar do atualizar-projeto.mjs (depois do sim do /atualizar-sabinos).
// Preserva as outras chaves; valor diferente de 30 vira 30; com 30 ja gravado o arquivo fica como
// estava. JSON quebrado sai 2 sem gravar.
// 5.79: grava tambem language: "portuguese" quando a chave falta ou esta vazia. O microfone do chat usa a mesma
// chave e, vazia, ouve em ingles (https://code.claude.com/docs/en/voice-dictation). Idioma que a pessoa ja
// escolheu fica.
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const CHAVE = 'desktopSessionCleanupPeriodDays'
export const DIAS = 30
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
  const estado = atual[CHAVE] === DIAS ? 'igual' : 'gravado'
  if (estado === 'igual' && idioma !== 'gravado') return { codigo: 0, caminho, estado, idioma }
  const novo = { ...atual, [CHAVE]: DIAS }
  if (idioma === 'gravado') novo[CHAVE_IDIOMA] = IDIOMA
  mkdirSync(join(home, '.claude'), { recursive: true })
  writeFileSync(caminho, JSON.stringify(novo, null, 2) + '\n')
  return { codigo: 0, caminho, estado, idioma }
}

const FRASE = {
  gravado: c => `Historico do app: 30 dias, gravado em ${c}`,
  igual: c => `Historico do app: ja estava em 30 dias em ${c}`,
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
  } catch (e) {
    console.log(`Historico do app: nao deu pra gravar (${e.code || e.message})`)
    process.exitCode = 1
  }
}
