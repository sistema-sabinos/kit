// Validacao da receita de um robo (robos/<nome>.mjs no projeto). Erro sai em portugues,
// porque quem le e o agente conversando com o aluno.
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab']
export const MAX_HORAS = 12
export const MAX_IA_POR_DIA = 24
export const CREDITO_AVULSO = ['desligado', 'ligado']
// Folga que o agendador soma ao prazo no limite de cada rodada: MINUTOS_BOOT (10, a espera do
// boot no motor.mjs) + FOLGA_MIN (5, a margem do agendador.mjs). Fica como numero aqui porque
// os dois importam este arquivo (import de volta seria circular); o agendador.test.mjs confere
// que a soma bate.
export const FOLGA_DO_AGENDADOR_MIN = 15
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/
const DIA_MIN = 24 * 60

export const minutosDe = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b }

// Os horarios da receita ja validada: um so (hora) ou a lista (horas), sempre em ordem.
export const horariosDe = (q) => (Array.isArray(q.horas) ? q.horas : [q.hora])

export function validarQuando(q) {
  if (!q || !['diario', 'semanal'].includes(q.tipo)) throw new Error('quando.tipo tem que ser "diario" ou "semanal"')
  if (q.hora !== undefined && q.horas !== undefined) {
    throw new Error('use quando.hora (um horario so) ou quando.horas (varios horarios), nao os dois juntos')
  }
  if (q.horas !== undefined) {
    if (!Array.isArray(q.horas) || !q.horas.length) {
      throw new Error("quando.horas tem que ser uma lista de horarios HH:MM (ex.: ['08:00', '14:00'])")
    }
    if (q.horas.length > MAX_HORAS) throw new Error(`da pra marcar ate ${MAX_HORAS} horarios por dia, vieram ${q.horas.length}`)
    for (const h of q.horas) {
      if (typeof h !== 'string' || !HHMM.test(h)) throw new Error(`cada horario de quando.horas tem que ser HH:MM (ex.: 08:00), veio ${h}`)
    }
    const ordem = [...q.horas].sort()
    const repetido = ordem.find((h, i) => h === ordem[i - 1])
    if (repetido) throw new Error(`o horario ${repetido} aparece duas vezes em quando.horas`)
    q.horas = ordem
  } else if (typeof q.hora !== 'string' || !HHMM.test(q.hora)) {
    throw new Error(`quando.hora tem que ser HH:MM (ex.: 08:00), veio ${q.hora}`)
  }
  if (q.tipo === 'semanal' && !DIAS.includes(q.dia)) throw new Error(`quando.dia tem que ser um de ${DIAS.join(', ')}`)
  return q
}

// Menor distancia, em minutos, entre um horario e o seguinte. No diario a volta passa pela
// meia-noite (o ultimo de hoje ate o primeiro de amanha); no semanal a volta e a semana.
export function menorIntervalo(q) {
  const hs = horariosDe(q).map(minutosDe)
  const volta = q.tipo === 'semanal' ? 7 * DIA_MIN : DIA_MIN
  let menor = { minutos: hs[0] + volta - hs[hs.length - 1], de: hs.length - 1, ate: 0 }
  for (let i = 1; i < hs.length; i++) {
    if (hs[i] - hs[i - 1] < menor.minutos) menor = { minutos: hs[i] - hs[i - 1], de: i - 1, ate: i }
  }
  const lista = horariosDe(q)
  return { minutos: menor.minutos, de: lista[menor.de], ate: lista[menor.ate] }
}

export function validarReceita(r) {
  if (!r || typeof r !== 'object') throw new Error('a receita precisa de "export default { ... }"')
  if (typeof r.nome !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.nome)) {
    throw new Error('nome da receita: so letra minuscula, numero e hifen (ex.: estoque-zerado)')
  }
  validarQuando(r.quando)
  if (!Number.isFinite(r.prazoMinutos) || r.prazoMinutos < 1 || r.prazoMinutos > 120) {
    throw new Error('prazoMinutos tem que ficar entre 1 e 120')
  }
  // Uma rodada tem que acabar antes de a proxima comecar, senao o agendador ignora a seguinte.
  // O limite que o agendador da a cada rodada e o prazo mais a folga (FOLGA_DO_AGENDADOR_MIN).
  const menor = menorIntervalo(r.quando)
  if (r.prazoMinutos + FOLGA_DO_AGENDADOR_MIN > menor.minutos) {
    throw new Error(`o prazo de ${r.prazoMinutos} minutos nao cabe entre as ${menor.de} e as ${menor.ate}, que ficam so ${menor.minutos} minutos uma da outra: cada rodada precisa do prazo mais ${FOLGA_DO_AGENDADOR_MIN} minutos de folga (a espera do computador ligando e a margem do agendador), entao diminua o prazoMinutos ou afaste os horarios`)
  }
  // IA do robo: desligada por padrao. Ligada, a receita leva a resposta do aluno sobre o
  // credito avulso da conta (claude.ai, Settings > Usage), que o "pode ir" mostrou.
  const ia = r.iaPorDia === undefined ? 0 : r.iaPorDia
  if (!Number.isInteger(ia) || ia < 0 || ia > MAX_IA_POR_DIA) {
    throw new Error(`iaPorDia tem que ser um numero inteiro de 0 a ${MAX_IA_POR_DIA} (0 desliga a IA do robo)`)
  }
  if ((ia > 0 || r.creditoAvulso !== undefined) && !CREDITO_AVULSO.includes(r.creditoAvulso)) {
    throw new Error("robo com IA precisa de creditoAvulso: 'desligado' ou 'ligado', a resposta do aluno sobre o credito avulso em claude.ai, Settings > Usage")
  }
  for (const f of ['conferirAcesso', 'rodar']) {
    if (typeof r[f] !== 'function') throw new Error(`a receita precisa da funcao ${f}`)
  }
  return r
}

export async function carregarReceita(caminho) {
  const mod = await import(pathToFileURL(resolve(caminho)).href)
  return validarReceita(mod.default)
}
