// Livro de rodadas dos robos (robos/execucoes.jsonl) e trava contra rodada dupla.
//
// O livro e o que torna o robo seguro de disparar duas vezes: o agendador roda no horario
// e roda de novo a rodada perdida quando o computador liga. A chave "nome:data" (ou
// "nome:data@HHMM", na receita de varios horarios) diz se o dia, ou o horario, ja fechou. 'feito' e 'pulou:acesso' fecham o dia; 'falhou' nao fecha, e a proxima
// disparada do mesmo dia tenta de novo.
//
// A trava mora na pasta temporaria do sistema (fora do projeto, longe do backup no GitHub)
// e segura a segunda disparada que chega enquanto a primeira ainda roda.
import { appendFileSync, readFileSync, existsSync, mkdirSync, writeFileSync, statSync, unlinkSync, openSync, fstatSync, readSync, closeSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { DIAS, horariosDe, minutosDe } from './receita.mjs'

export const RESULTADOS_QUE_FECHAM_O_DIA = ['feito', 'pulou:acesso']
// Gravada antes de cada chamada da IA do robo, com a chave do dia (nome:AAAA-MM-DD, mesmo na
// receita de varios horarios). Nao fecha o dia nem e rodada: so conta o teto do iaPorDia, e
// conta mesmo quando o processo morreu depois de chamar, porque o gasto ja saiu.
export const RESERVA_IA = 'ia-reservada'
// O aviso de login perto de vencer ja saiu hoje. Tambem nao fecha o dia nem e rodada.
export const LOGIN_AVISADO = 'login-avisado'

export function reservasDeIa(caminho, chaveDoDia) {
  return lerRegistro(caminho).filter((l) => l.chave === chaveDoDia && l.resultado === RESERVA_IA).length
}

export function dataLocal(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function chaveDa(nome, data) {
  return `${nome}:${data}`
}

// Horario de direito: o ultimo horario marcado que ja passou (pode ser de ontem, ou de dias
// atras no semanal, na rodada perdida que o agendador roda quando o computador liga).
export function horarioDeDireito(quando, agora = new Date()) {
  const horas = horariosDe(quando).map(minutosDe).sort((a, b) => b - a)
  for (let volta = 0; volta <= 7; volta++) {
    const dia = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - volta)
    if (quando.tipo === 'semanal' && DIAS[dia.getDay()] !== quando.dia) continue
    for (const m of horas) {
      const h = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), Math.floor(m / 60), m % 60)
      if (h <= agora) return h
    }
  }
  return null
}

// Com hora (um horario so) a chave segue "nome:AAAA-MM-DD", a de sempre, e robo ja agendado
// nao muda. Com horas, cada horario tem a sua: "nome:AAAA-MM-DD@HHMM" do horario de direito.
export function chaveDaRodada(nome, quando, agora = new Date()) {
  if (!Array.isArray(quando?.horas)) return chaveDa(nome, dataLocal(agora))
  const h = horarioDeDireito(quando, agora)
  const p = (n) => String(n).padStart(2, '0')
  return `${chaveDa(nome, dataLocal(h))}@${p(h.getHours())}${p(h.getMinutes())}`
}

export function lerRegistro(caminho) {
  if (!existsSync(caminho)) return []
  const linhas = []
  for (const l of readFileSync(caminho, 'utf8').split(/\r?\n/)) {
    if (!l.trim()) continue
    // linha cortada por queda no meio da gravacao nao pode derrubar o robo
    try { linhas.push(JSON.parse(l)) } catch {}
  }
  return linhas
}

export function jaRodou(caminho, chave) {
  return lerRegistro(caminho).some((l) => l.chave === chave && RESULTADOS_QUE_FECHAM_O_DIA.includes(l.resultado))
}

// Livro cuja ultima linha foi cortada (queda no meio da gravacao) nao termina em quebra de
// linha: a linha nova colaria nela e as duas virariam uma so que nao le, e a reserva de IA
// recem-gravada sumiria da conta do teto. Por isso a quebra entra antes, quando falta.
export function registrar(caminho, linha) {
  mkdirSync(dirname(caminho), { recursive: true })
  let antes = ''
  try {
    const fd = openSync(caminho, 'r')
    try {
      const { size } = fstatSync(fd)
      if (size > 0) {
        const ultimo = Buffer.alloc(1)
        readSync(fd, ultimo, 0, 1, size - 1)
        if (ultimo[0] !== 0x0a) antes = '\n'
      }
    } finally { closeSync(fd) }
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  appendFileSync(caminho, antes + JSON.stringify(linha) + '\n')
}

export function ultimaDe(caminho, nome) {
  const doRobo = lerRegistro(caminho).filter((l) => l.robo === nome)
  return doRobo.length ? doRobo[doRobo.length - 1] : null
}

export function caminhoTrava(raiz, nome, pasta = tmpdir()) {
  const h = createHash('sha1').update(`${raiz}|${nome}`).digest('hex').slice(0, 12)
  return join(pasta, `sabinos-robo-${h}.lock`)
}

// Trava com mais que o dobro do prazo e de rodada que morreu sem soltar (PC desligado no
// meio, processo morto): sai, e a rodada nova entra.
export function travar(caminho, prazoMs, agora = Date.now()) {
  let removeuVelha = false
  try {
    writeFileSync(caminho, String(process.pid), { flag: 'wx' })
  } catch (e) {
    if (e.code !== 'EEXIST') throw e
    if (agora - statSync(caminho).mtimeMs <= 2 * prazoMs) return { ok: false }
    unlinkSync(caminho)
    removeuVelha = true
    writeFileSync(caminho, String(process.pid), { flag: 'wx' })
  }
  return { ok: true, removeuVelha, soltar: () => { try { unlinkSync(caminho) } catch {} } }
}
