// Abre um arquivo de texto no editor da pessoa e devolve o nome do programa que abriu, ou null. Dentro do VS Code e pelo
// comando code, na janela que ela ja usa e com o cursor em linha:coluna; fora dele, ou sem o code no PATH (no Mac ele nao
// vem ligado), e no Bloco de Notas do Windows ou no Editor de Texto do Mac, que so abrem no topo. Nunca le o arquivo: quem
// usa e o chave.mjs, com o arquivo das chaves.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { programa } from './programa.mjs'

const PRAZO_MS = 15_000

// O code e o open entregam o arquivo pro programa e saem na hora, com 0 quando deu. O Bloco de Notas fica na tela: sobe
// solto, pro terminal nao esperar a pessoa fechar, e sem pid quer dizer que nem subiu
export function subir(comando, args, { fica = false, shell = false } = {}) {
  if (!fica) return spawnSync(comando, args, { shell, stdio: 'ignore', windowsHide: true, timeout: PRAZO_MS }).status === 0
  const p = spawn(comando, args, { detached: true, stdio: 'ignore' })
  p.on('error', () => {})
  p.unref()
  return p.pid !== undefined
}

export function abrirNoEditor(caminho, { linha, coluna, env = process.env, plataforma = process.platform, existe = existsSync, abrir = subir }) {
  const windows = plataforma === 'win32'
  const pastas = programa(env) === 'vscode' ? (env.PATH ?? '').split(delimiter).filter(Boolean) : []
  const code = pastas.map(p => join(p, windows ? 'code.cmd' : 'code')).find(f => existe(f))
  const lugar = `${caminho}:${linha}:${coluna}`
  // o .cmd so sobe pelo shell, com a linha inteira; caminho do Windows nunca tem aspas, entao entre elas passa espaco e &
  if (code && (windows ? abrir(`"${code}" -r -g "${lugar}"`, [], { shell: true }) : abrir(code, ['-r', '-g', lugar]))) return 'VS Code'
  if (windows && abrir('notepad.exe', [caminho], { fica: true })) return 'Bloco de Notas'
  if (plataforma === 'darwin' && abrir('open', ['-a', 'TextEdit', caminho])) return 'Editor de Texto'
  return null
}
