import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { basename, delimiter, join, dirname, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseEnv } from 'node:util'

const SCRIPT = fileURLToPath(new URL('./chave.mjs', import.meta.url))
// isca montada em pedacos: o valor que nunca pode sair na tela
const ISCA = ['zqW', 'v9kT', '4ppL', 'x7'].join('')
const OUTRA = ['mmR', '2hY', 'q8sN'].join('')

function comProjeto(arquivos, fn) {
  const raiz = mkdtempSync(join(tmpdir(), 'chave-'))
  try {
    for (const [rel, txt] of Object.entries(arquivos)) {
      mkdirSync(dirname(join(raiz, rel)), { recursive: true })
      writeFileSync(join(raiz, rel), txt)
    }
    return fn(raiz)
  } finally { rmSync(raiz, { recursive: true, force: true }) }
}

function rodar(cwd, ...args) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8' })
  return { codigo: r.status, saida: r.stdout, erro: r.stderr, tudo: r.stdout + r.stderr }
}

function semIsca(r, ...valores) {
  for (const v of valores) {
    for (const pedaco of [v, v.slice(0, 5), v.slice(-5)]) {
      assert.ok(!r.tudo.includes(pedaco), 'pedaco do valor saiu na tela')
    }
  }
}

test('chave: tem e falta por nome, sem mostrar o valor', () => {
  comProjeto({ '.env': `A=${ISCA}\nB=\n# C=x\n` }, raiz => {
    const r = rodar(raiz, 'tem', 'A', 'B', 'C', 'D')
    assert.equal(r.codigo, 1)
    assert.deepEqual(r.saida.trim().split(/\r?\n/), ['A: tem', 'B: falta', 'C: falta', 'D: falta'])
    semIsca(r, ISCA)
  })
})

test('chave: todos tem sai 0', () => {
  comProjeto({ '.env': `A=${ISCA}\nB=${OUTRA}\n` }, raiz => {
    const r = rodar(raiz, 'tem', 'A', 'B')
    assert.equal(r.codigo, 0)
    assert.deepEqual(r.saida.trim().split(/\r?\n/), ['A: tem', 'B: tem'])
    semIsca(r, ISCA, OUTRA)
  })
})

test('chave: nomes lista so os nomes com valor, em ordem', () => {
  comProjeto({ '.env': `ZETA=${ISCA}\nVAZIA=\n# COMENTADA=x\nALFA=${OUTRA}\n` }, raiz => {
    const r = rodar(raiz, 'nomes')
    assert.equal(r.codigo, 0)
    assert.deepEqual(r.saida.trim().split(/\r?\n/), ['ALFA', 'ZETA'])
    semIsca(r, ISCA, OUTRA)
  })
})

// colada na frente de um nome, a chave vira parte dele: sai o numero da linha, nunca o texto
test('chave: nomes nao mostra a chave que foi parar na frente de um nome, e diz a linha', () => {
  const SEMENTE = ['JBSW', 'Y3DP', 'EHPK', '3PXP'].join('') // a do codigo de duas etapas so tem maiuscula e numero
  const COMPRIDA = Array.from({ length: 11 }, (_, i) => 'Q7' + 'WXYZ'[i % 4] + 'K' + i).join('_')
  const linhas = [
    `${ISCA}ML_CLIENT_ID=123`, 'GEMINI_API_KEY=abc', `${SEMENTE}ML_CLIENT_SECRET=x`, `# ${ISCA}=comentario`, `export ${ISCA}_A=1`,
    `${OUTRA}-${ISCA}BLING_ID=9`, `${COMPRIDA}=1`, `${ISCA}VAZIA=`, 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=1', 'SEM_VALOR=',
  ]
  assert.ok(COMPRIDA.length > 64 && COMPRIDA.length < 80, 'canario: a comprida passa do teto, em pedacos curtos')
  comProjeto({ '.env': linhas.join('\r\n') }, raiz => {
    const r = rodar(raiz, 'nomes')
    assert.equal(r.codigo, 0)
    assert.deepEqual(r.saida.trim().split(/\r?\n/), [
      'GEMINI_API_KEY', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
      ...[1, 3, 5, 6, 7, 8].map(n => `linha ${n}: nome estranho, não mostro porque pode ser uma chave colada no lugar errado`),
    ])
    semIsca(r, ISCA, OUTRA, SEMENTE, COMPRIDA)
  })
})

test('chave: bate so com o mesmo valor na linha de origem', () => {
  const origem = ['# notas', '', `token do painel: ${ISCA} (copiado)`, 'fim'].join('\n')
  const conferir = r => {
    semIsca(r, ISCA, OUTRA)
    assert.ok(!r.tudo.includes('copiado') && !r.tudo.includes('painel'), 'texto da linha de origem saiu na tela')
  }
  comProjeto({ '.env': `A=${ISCA}\n`, 'docs/notas.md': origem }, raiz => {
    const r = rodar(raiz, 'bate', 'A', '--em', 'docs/notas.md:3')
    assert.equal(r.codigo, 0)
    assert.equal(r.saida.trim(), 'A: bate')
    conferir(r)
    const fora = rodar(raiz, 'bate', 'A', '--em', 'docs/notas.md:1')
    assert.equal(fora.saida.trim(), 'A: nao bate')
    conferir(fora)
  })
  comProjeto({ '.env': `A=${OUTRA}\n`, 'docs/notas.md': origem }, raiz => {
    const r = rodar(raiz, 'bate', 'A', '--em', 'docs/notas.md:3')
    assert.equal(r.codigo, 1)
    assert.equal(r.saida.trim(), 'A: nao bate')
    conferir(r)
  })
  comProjeto({ '.env': 'B=1\n', 'docs/notas.md': origem }, raiz => {
    const r = rodar(raiz, 'bate', 'A', '--em', 'docs/notas.md:3')
    assert.equal(r.codigo, 1)
    assert.equal(r.saida.trim(), 'A: falta')
    conferir(r)
  })
})

// comum do Codex no chat 7: chave cortada no .env batia por includes e a skill apagaria a unica copia inteira
test('chave: bate exige o valor inteiro, nunca pedaco da chave da origem', () => {
  const curta = ISCA.slice(0, 8)
  const origem = [`token: ${ISCA}`, `jwt: ${curta}.${OUTRA}`, `fim: ${curta}`, `aspas: "${curta}"`].join('\n')
  comProjeto({ '.env': `A=${curta}\n`, 'notas.md': origem }, raiz => {
    for (const linha of ['1', '2']) {
      const r = rodar(raiz, 'bate', 'A', '--em', `notas.md:${linha}`)
      assert.equal(r.saida.trim(), 'A: nao bate', `linha ${linha}: pedaco da chave bateu`)
      semIsca(r, ISCA, OUTRA)
    }
    for (const linha of ['3', '4']) assert.equal(rodar(raiz, 'bate', 'A', '--em', `notas.md:${linha}`).saida.trim(), 'A: bate', `linha ${linha}`)
  })
  // cetico do conserto: corte num simbolo da senha batia, e chave depois de = ou antes de & ou de ponto final travava
  const cortadas = [`senha: ${curta}!xY#9`, `key: ${curta}%2Fqq`, `token: 1|${curta}`, `pw: ${curta}@host`, `pw: ${curta}$Zz`, `x: ${curta}_b`]
  const inteiras = [`ML_TOKEN=${curta}`, `https://api.x.com/v1?access_token=${curta}&x=1`, `a chave e ${curta}.`, `"token":"${curta}"`, `| ${curta} |`, `token ${curta}, outro`, `token: ${curta}, outro`]
  comProjeto({ '.env': `A=${curta}\n`, 'n.md': [...cortadas, ...inteiras].join('\n') }, raiz => {
    const linhaDe = i => rodar(raiz, 'bate', 'A', '--em', `n.md:${i + 1}`).saida.trim()
    cortadas.forEach((t, i) => assert.equal(linhaDe(i), 'A: nao bate', `cortada bateu: linha ${i + 1}`))
    inteiras.forEach((t, i) => assert.equal(linhaDe(cortadas.length + i), 'A: bate', `inteira nao bateu: linha ${cortadas.length + i + 1}`))
  })
})

// interna do fechamento (5.28): faxina, checar, syncar e compartilhar mandam rodar o bate na linha
// achada dentro do .env.example, que sobe pro GitHub e nao e segredo (D6); o .env de verdade segue recusado
test('chave: bate aceita .env.example e irmaos como origem, e segue recusando o .env', () => {
  const modelos = ['.env.example', '.env.sample', '.env.template', '.env.local.example']
  const arquivos = { '.env': `A=${ISCA}\n`, '.env.local': `A=${ISCA}\n`, 'proj/.env': `A=${ISCA}\n` }
  for (const m of modelos) arquivos[m] = `A=${ISCA}\n`
  comProjeto(arquivos, raiz => {
    for (const m of modelos) {
      const r = rodar(raiz, 'bate', 'A', '--em', `${m}:1`)
      assert.equal(r.saida.trim(), 'A: bate', `--em ${m}:1 devia bater (${r.erro.trim()})`)
      semIsca(r, ISCA)
    }
    for (const em of ['.env:1', '.env.local:1', 'proj/.env:1', '.env.example.local:1']) {
      assert.equal(rodar(raiz, 'bate', 'A', '--em', em).codigo, 2, `--em ${em} devia sair 2`)
    }
  })
})

// interna do fechamento (5.28): pedaco cortado em : = ( batia, e o token do Telegram (<id>:<hash>)
// cortado no : deixava o .env so com o hash. Na forma NOME=valor, NOME: valor ou "chave": "valor"
// vale o valor inteiro dali; no texto solto, so espaco, aspas ou ponta da linha separam.
test('chave: bate exige o valor inteiro da forma e separador de palavra no texto solto', () => {
  const hash = 'A' + ['bC4dE', 'fG7hI', 'jK0lM', 'nO3pQ', 'rS6tU', 'vW9xY', 'zab2'].join('')
  const tg = `123456789:${hash}`
  const cortadas = [
    `TELEGRAM_TOKEN=${tg}`, `token: ${tg}`, `"bot": "${tg}"`, `o bot ${tg} aqui`,
    `X=abc=${hash}`, `chave abc=${hash} fim`, `chave abc(${hash} fim`, `chave ${hash}(x) fim`,
  ]
  const inteiras = [`TELEGRAM_TOKEN=${hash}`, `token: ${hash}`, `"bot": "${hash}",`, `o bot ${hash} aqui`]
  comProjeto({ '.env': `A=${hash}\nT=${tg}\n`, 'n.md': [...cortadas, ...inteiras].join('\n') }, raiz => {
    const linhaDe = (nome, i) => rodar(raiz, 'bate', nome, '--em', `n.md:${i + 1}`).saida.trim()
    cortadas.forEach((t, i) => assert.equal(linhaDe('A', i), 'A: nao bate', `cortada bateu: linha ${i + 1}`))
    inteiras.forEach((t, i) => assert.equal(linhaDe('A', cortadas.length + i), 'A: bate', `inteira nao bateu: linha ${cortadas.length + i + 1}`))
    for (const i of [0, 1, 2, 3]) assert.equal(linhaDe('T', i), 'T: bate', `telegram inteiro nao bateu: linha ${i + 1}`)
  })
})

// conferente da volta 1 do fechamento (5.28): a forma exigia o resto inteiro da linha e travava linha
// de codigo, comentario e .env.example; agora so decide quando o valor dela e um token limpo. E o
// &nome= so vale de link quando a palavra tem ? ou ://
test('chave: forma so decide com valor limpo, e &nome= so de link', () => {
  const hash = 'A' + ['bC4dE', 'fG7hI', 'jK0lM', 'nO3pQ', 'rS6tU', 'vW9xY', 'zab2'].join('')
  const tg = `123456789:${hash}`
  const inteiras = [
    `client = OpenAI(api_key="${hash}")`, `headers = {"Authorization": "Bearer ${hash}"}`,
    `API_KEY = "${hash}"  # do painel`, `Token: ${hash} (do bot)`, `Login: fulano, senha: ${hash}`,
    `"token": "${hash}"}`, `api_key: ${hash}  # comentario`, `TOKEN=${hash};`, `  api_key="${hash}",`,
    `ML_SECRET=${hash} # pegar no painel`,
  ]
  const cortadas = [
    `TELEGRAM_TOKEN=${tg} # do bot`, `TELEGRAM_TOKEN="${tg}";`, `token: ${tg},`,
    `chave abc&def=${hash} fim`, `chave a?b c&def=${hash} fim`,
  ]
  comProjeto({ '.env': `A=${hash}\n`, 'n.md': [...inteiras, ...cortadas].join('\n') }, raiz => {
    const linhaDe = i => rodar(raiz, 'bate', 'A', '--em', `n.md:${i + 1}`).saida.trim()
    inteiras.forEach((t, i) => assert.equal(linhaDe(i), 'A: bate', `inteira nao bateu: linha ${i + 1}`))
    cortadas.forEach((t, i) => assert.equal(linhaDe(inteiras.length + i), 'A: nao bate', `cortada bateu: linha ${inteiras.length + i + 1}`))
  })
})

// conferente da volta 2 do fechamento: NOME= no meio da linha (compose, docker -e, set, --opcao=) e link
// dentro da forma voltam a bater como na base; o corte do Telegram no : segue barrado
test('chave: NOME= no meio da linha e link dentro da forma batem', () => {
  const hash = 'A' + ['bC4dE', 'fG7hI', 'jK0lM', 'nO3pQ', 'rS6tU', 'vW9xY', 'zab2'].join('')
  const tg = `123456789:${hash}`
  const inteiras = [
    `- OPENAI_API_KEY=${hash}`, `  - OPENAI_API_KEY=${hash}`, `docker run -e OPENAI_API_KEY=${hash} img`,
    `set OPENAI_API_KEY=${hash}`, `node app.mjs --api-key=${hash}`, `OPENAI_API_KEY=${hash} node app.mjs`,
    `url: https://x.com/?token=${hash}`, `URL=https://x.com/?a=1&token=${hash}`,
  ]
  const cortadas = [`- TELEGRAM_TOKEN=${tg}`, `set TOKEN=${tg}`, `x=y=${hash}`]
  comProjeto({ '.env': `A=${hash}\n`, 'n.md': [...inteiras, ...cortadas].join('\n') }, raiz => {
    const linhaDe = i => rodar(raiz, 'bate', 'A', '--em', `n.md:${i + 1}`).saida.trim()
    inteiras.forEach((t, i) => assert.equal(linhaDe(i), 'A: bate', `inteira nao bateu: linha ${i + 1}`))
    cortadas.forEach((t, i) => assert.equal(linhaDe(inteiras.length + i), 'A: nao bate', `cortada bateu: linha ${inteiras.length + i + 1}`))
  })
})

// final do Codex no fechamento: variavel vazia ou ausente responde falta antes de comparar (o vazio
// entrava em laco no indexOf)
test('chave: bate com variavel vazia ou ausente responde falta sem comparar', () => {
  comProjeto({ '.env': 'A=\n', 'n.md': 'abc\nundefined\n' }, raiz => {
    for (const [nome, em] of [['A', 'n.md:1'], ['B', 'n.md:2']]) {
      const r = spawnSync(process.execPath, [SCRIPT, 'bate', nome, '--em', em], { cwd: raiz, encoding: 'utf8', timeout: 5000 })
      assert.equal(r.signal, null, `bate ${nome} travou`)
      assert.equal(r.stdout.trim(), `${nome}: falta`)
      assert.equal(r.status, 1)
    }
  })
})

test('chave: bate recusa origem de segredo ou fora do projeto', () => {
  // 5.96 (D2): os dois perfis do Chrome, o dedicado e o de leitura, tambem
  comProjeto({ '.env': `A=${ISCA}\n`, 'dados/sessao/x.json': ISCA, 'dados/totp.json': ISCA, 'dados/chrome-perfil/x.json': ISCA, 'dados/chrome-leitura/x.json': ISCA }, raiz => {
    for (const em of ['.env:1', '../x.md:1', 'dados/sessao/x.json:1', 'dados/totp.json:1', 'dados/chrome-perfil/x.json:1', 'dados/chrome-leitura/x.json:1']) {
      const r = rodar(raiz, 'bate', 'A', '--em', em)
      assert.equal(r.codigo, 2, `--em ${em} devia sair 2`)
      assert.ok(r.erro.length > 0, `--em ${em} sem recado`)
      semIsca(r, ISCA)
    }
  })
})

test('chave: arquivo fora da lista sai 2', () => {
  comProjeto({ '.env': `A=${ISCA}\n`, 'segredo.txt': `A=${ISCA}\n` }, raiz => {
    for (const arq of ['segredo.txt', '../../x', 'app/codigo/../../.env', resolve(tmpdir(), 'x')]) {
      const r = rodar(raiz, 'tem', 'A', '--arquivo', arq)
      assert.equal(r.codigo, 2, `--arquivo ${arq} devia sair 2`)
      assert.match(r.erro, /arquivo fora da lista/)
      assert.equal(r.saida, '')
    }
  })
})

test('chave: sem o arquivo da tudo falta e sai 1', () => {
  comProjeto({ 'leia.md': 'x' }, raiz => {
    const r = rodar(raiz, 'tem', 'A', 'B')
    assert.equal(r.codigo, 1)
    assert.deepEqual(r.saida.trim().split(/\r?\n/), ['sem .env', 'A: falta', 'B: falta'])
  })
})

test('chave: CRLF, aspas e export', () => {
  comProjeto({ '.env': `export A="${ISCA}"\r\nB=""\r\nC='${OUTRA}'\r\n` }, raiz => {
    const r = rodar(raiz, 'tem', 'A', 'B', 'C')
    assert.deepEqual(r.saida.trim().split(/\r?\n/), ['A: tem', 'B: falta', 'C: tem'])
    semIsca(r, ISCA, OUTRA)
  })
  comProjeto({ '.env': `export A="${ISCA}"\r\n`, 'notas.md': `x ${ISCA} y\r\n` }, raiz => {
    assert.equal(rodar(raiz, 'bate', 'A', '--em', 'notas.md:1').saida.trim(), 'A: bate')
  })
})

test('chave: nome invalido sai 2', () => {
  comProjeto({ '.env': `A=${ISCA}\n` }, raiz => {
    for (const nome of ['1A', 'A-B', 'A=B', '']) {
      const r = rodar(raiz, 'tem', nome)
      assert.equal(r.codigo, 2, `nome ${JSON.stringify(nome)} devia sair 2`)
      semIsca(r, ISCA)
    }
  })
})

test('chave: bate --com compara dois .env sem mostrar o valor', () => {
  comProjeto({ '.env': `A=${ISCA}\nB=${OUTRA}\n`, 'proj/.env': `A=${ISCA}\nB=${ISCA}\n` }, raiz => {
    const proj = join(raiz, 'proj')
    const conferir = (r, linha, codigo) => {
      assert.equal(r.saida.trim(), linha)
      assert.equal(r.codigo, codigo)
      semIsca(r, ISCA, OUTRA)
    }
    conferir(rodar(proj, 'bate', 'A', '--com', '../.env'), 'A: bate', 0)
    conferir(rodar(raiz, 'bate', 'A', '--arquivo', 'proj/.env', '--com', '.env'), 'A: bate', 0)
    conferir(rodar(proj, 'bate', 'B', '--com', '../.env'), 'B: nao bate', 1)
    conferir(rodar(proj, 'bate', 'C', '--com', '../.env'), 'C: falta', 1)
    for (const args of [['--com', 'segredo.txt'], ['--com', '.env'], ['--em', 'x.md:1', '--com', '../.env']]) {
      const r = rodar(proj, 'bate', 'A', ...args)
      assert.equal(r.codigo, 2, `bate A ${args.join(' ')} devia sair 2`)
    }
  })
})

test('chave: pasta de projeto pelo --arquivo, um nivel so', () => {
  comProjeto({ 'Loja-01/.env': `A=${ISCA}\n`, 'a/b/.env': `A=${ISCA}\n`, '.x/.env': `A=${ISCA}\n` }, raiz => {
    const r = rodar(raiz, 'tem', 'A', '--arquivo', 'Loja-01/.env')
    assert.equal(r.saida.trim(), 'A: tem')
    semIsca(r, ISCA)
    for (const arq of ['a/b/.env', '.x/.env', '../Loja-01/.env', 'Loja-01/.env.local', 'Loja-01/x']) {
      assert.equal(rodar(raiz, 'tem', 'A', '--arquivo', arq).codigo, 2, `--arquivo ${arq} devia sair 2`)
    }
  })
})

test('chave: app/codigo/.env.local e ../.env pelo --arquivo', () => {
  comProjeto({ 'proj/app/codigo/.env.local': `LOCAL=${ISCA}\n`, '.env': `MAE=${OUTRA}\n`, 'proj/.env': 'X=1\n' }, raiz => {
    const proj = join(raiz, 'proj')
    const local = rodar(proj, 'tem', 'LOCAL', 'MAE', '--arquivo', 'app/codigo/.env.local')
    assert.deepEqual(local.saida.trim().split(/\r?\n/), ['LOCAL: tem', 'MAE: falta'])
    const barra = String.fromCharCode(92)
    const invertida = rodar(proj, 'tem', 'LOCAL', '--arquivo', ['app', 'codigo', '.env.local'].join(barra))
    assert.equal(invertida.saida.trim(), 'LOCAL: tem')
    const mae = rodar(proj, 'nomes', '--arquivo', '../.env')
    assert.equal(mae.codigo, 0)
    assert.equal(mae.saida.trim(), 'MAE')
    semIsca(local, ISCA, OUTRA)
    semIsca(mae, ISCA, OUTRA)
  })
})

// ---- abrir (5.118): o unico comando que grava. O editor e um code de mentira posto no PATH, que anota o que recebeu e
// copia o arquivo; no PATH ficam so ele e o git, entao o VS Code e o Bloco de Notas de verdade nao abrem nem com a trava
// desligada
const WINDOWS = process.platform === 'win32'
const PASTA_DO_GIT = (process.env.PATH ?? '').split(delimiter).find(d => existsSync(join(d, WINDOWS ? 'git.exe' : 'git'))) ?? ''
// com o -g, o caminho chega com :linha:coluna no fim
const CODE_DE_MENTIRA = `import { copyFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const args = process.argv.slice(2), partes = args.pop().split(':'), anotar = (f, t) => writeFileSync(join(import.meta.dirname, f), t)
anotar('cursor.txt', args.includes('-g') ? partes.splice(-2).join(':') : 'no topo')
anotar('opcao.txt', args.join(' '))
copyFileSync(partes.join(':'), join(import.meta.dirname, 'recebido.txt'))
`

function comEditor(arquivos, fn) {
  const editor = mkdtempSync(join(tmpdir(), 'chave-editor-'))
  try {
    writeFileSync(join(editor, 'code.mjs'), CODE_DE_MENTIRA)
    if (WINDOWS) writeFileSync(join(editor, 'code.cmd'), `@"${process.execPath}" "%~dp0code.mjs" %*\r\n`)
    else writeFileSync(join(editor, 'code'), `#!/bin/sh\nexec "${process.execPath}" "\${0%/*}/code.mjs" "$@"\n`, { mode: 0o755 })
    return comProjeto(arquivos, raiz => fn(raiz, editor))
  } finally { rmSync(editor, { recursive: true, force: true }) }
}

// opcao, cursor e recebido: o que o editor de mentira ganhou; null quando ninguem abriu nada
function comando(raiz, editor, programa, args, mais = {}) {
  const chegou = nome => join(editor, nome)
  for (const f of ['opcao.txt', 'cursor.txt', 'recebido.txt']) rmSync(chegou(f), { force: true })
  const env = {
    ...process.env, CLAUDE_CODE_ENTRYPOINT: 'claude-vscode', PATH: [editor, PASTA_DO_GIT].join(delimiter),
    // o .gitignore global desta maquina nao pode decidir o teste
    GIT_CONFIG_GLOBAL: chegou('sem-config'), GIT_CONFIG_NOSYSTEM: '1', XDG_CONFIG_HOME: editor, ...mais,
  }
  const r = spawnSync(programa, args, { cwd: raiz, encoding: 'utf8', env })
  const ler = f => existsSync(chegou(f)) ? readFileSync(chegou(f), 'utf8') : null
  return { codigo: r.status, saida: r.stdout, tudo: r.stdout + r.stderr, opcao: ler('opcao.txt'), cursor: ler('cursor.txt'), recebido: ler('recebido.txt') }
}
const abrir = (raiz, editor, ...args) => comando(raiz, editor, process.execPath, [SCRIPT, 'abrir', ...args])
const envDe = raiz => readFileSync(join(raiz, '.env'))
const git = (raiz, ...args) => {
  const r = spawnSync('git', ['-C', raiz, '-c', 'user.name=teste', '-c', 'user.email=teste@exemplo.invalid', '-c', 'commit.gpgsign=false', '-c', 'protocol.file.allow=always', ...args], { encoding: 'utf8' })
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`)
}

// a pasta tem espaco e & porque no Windows o code sobe pelo cmd, que parte a linha no &
test('chave abrir: o .env que nao existe nasce com as linhas pedidas, e e ele que abre no editor', () => {
  comEditor({ 'Loja & Cia/leia.md': 'x' }, (raiz, editor) => {
    const loja = join(raiz, 'Loja & Cia')
    const r = abrir(loja, editor, 'A', 'B')
    assert.equal(r.codigo, 0, r.tudo)
    assert.equal(envDe(loja).toString(), 'A=\nB=\n')
    assert.deepEqual([r.opcao, r.recebido], ['-r -g', 'A=\nB=\n'], 'o editor nao recebeu o .env')
    assert.match(r.saida, /^Abri o \.env no VS Code: /)
    assert.ok(r.saida.includes(join(basename(raiz), 'Loja & Cia', '.env')), r.saida)
    // aba esquecida aberta guarda a versao velha: salvar por cima dela depois apagaria o token que um script renovou. E e a
    // aba que se fecha: pelo X da janela, o Bloco de Notas abre o arquivo de novo sozinho, e no VS Code a conversa vai junto
    assert.match(r.saida, /salve \(Ctrl\+S\) e feche a aba \(Ctrl\+W\); no Mac, Cmd\+S e Cmd\+W\. Chave nunca vai no chat\.$/m)
  })
})

// no topo do arquivo, quem cola na hora gruda a chave nova no nome da primeira conta
test('chave abrir: o cursor cai logo depois do = da primeira linha vazia pedida', () => {
  const contas = Array.from({ length: 12 }, (_, i) => `CONTA_${i + 1}=valor${i + 1}`)
  const casos = [
    ['linha nova no fim', contas.join('\n') + '\n', ['GEMINI_API_KEY'], '13:16'],
    ['linha nova no fim, em CRLF', contas.join('\r\n') + '\r\n', ['GEMINI_API_KEY'], '13:16'],
    ['arquivo sem quebra no fim', contas.join('\n'), ['GEMINI_API_KEY'], '13:16'],
    ['duas novas: vai na primeira', 'X=1\n', ['AB', 'C'], '2:4'],
    ['a primeira pedida ja tem valor', 'A=1\n\nBC=\nD=2\n', ['A', 'BC'], '3:4'],
    ['espaco e export na frente', 'X=1\n  export AB = \n', ['AB'], '2:14'],
    ['nome repetido: vale a ultima, como na leitura', 'A=1\nB=2\nA=\n', ['A'], '3:3'],
    ['todas com valor: na linha da primeira pedida', `X=1\nAB=${ISCA}\nC=2\n`, ['AB', 'C'], '2:4'],
    ['aspas vazias: entre elas', 'X=1\nAB=""\n', ['AB'], '2:5'],
    ['aspas simples, com espaco em volta', "X=1\nAB = '' \n", ['AB'], '2:7'],
  ]
  for (const [nome, antes, pedidos, cursor] of casos) {
    comEditor({ '.env': antes }, (raiz, editor) => {
      const r = abrir(raiz, editor, ...pedidos)
      assert.deepEqual([r.codigo, r.cursor], [0, cursor], `${nome}: ${r.tudo}`)
      semIsca(r, ISCA)
    })
  }
})

// Codex comum da 5.118: na linha A="", colada logo depois do =, a chave levava as aspas junto, e a conferencia dizia "tem"
test('chave abrir: o que se cola onde o cursor caiu e o valor que o Node le, com e sem aspas vazias na linha', () => {
  for (const linha of ['AB=', 'AB=""', "AB=''", 'export AB = ""', 'AB=""  ']) {
    comEditor({ '.env': `X=1\r\n${linha}\r\nC=2\r\n` }, (raiz, editor) => {
      const r = abrir(raiz, editor, 'AB'), [n, coluna] = r.cursor.split(':').map(Number), linhas = envDe(raiz).toString().split('\r\n')
      assert.equal(linhas[1], linha, 'canario: abrir nao mexe na linha')
      // o Bloco de Notas e o programa do Mac abrem no topo: ali quem diz onde colar e a tela
      assert.equal(/- AB: a linha já estava aí, vazia: cole entre as aspas$/m.test(r.saida), linha !== 'AB=', r.saida)
      assert.equal(r.saida.includes('Cole cada valor logo depois do sinal de igual (entre as aspas, na linha que já tem), salve'), linha !== 'AB=', r.saida)
      linhas[n - 1] = linhas[n - 1].slice(0, coluna - 1) + ISCA + linhas[n - 1].slice(coluna - 1)
      writeFileSync(join(raiz, '.env'), linhas.join('\r\n'))
      assert.deepEqual({ ...parseEnv(envDe(raiz).toString()) }, { X: '1', AB: ISCA, C: '2' }, linha)
      assert.deepEqual([rodar(raiz, 'tem', 'AB').codigo, rodar(raiz, 'tem', 'AB').saida.trim()], [0, 'AB: tem'], linha)
    })
  }
})

test('chave tem: valor colado do lado de fora das aspas vazias sai com o aviso, sem dizer que falta', () => {
  for (const linha of [`A=${ISCA}""`, `A=${ISCA}''`, `A=""${ISCA}`, `export A = ${ISCA}"" `]) comProjeto({ '.env': `${linha}\nB="${OUTRA}"\n` }, raiz => {
    assert.notEqual(parseEnv(linha).A, ISCA, 'canario: o Node le outra coisa em ' + linha.replace(ISCA, '<valor>'))
    const r = rodar(raiz, 'tem', 'A', 'B')
    // senha pode mesmo acabar em duas aspas: quem sabe e a pessoa, entao e aviso, e nunca "falta"
    assert.deepEqual([r.codigo, r.saida.trim().split(/\r?\n/)], [0, ['A: tem, com aspas vazias coladas no valor. Se elas não são da chave, apague as duas e deixe só o resto', 'B: tem']])
    semIsca(r, ISCA, OUTRA)
  })
  // aspas que fazem parte do valor, dentro de outras, saem sem aviso; e no valor entre aspas a que sobra no fim o Node ignora
  comProjeto({ '.env': `A="x''"\nB=d''agua\nC="y""\n` }, raiz => assert.deepEqual(rodar(raiz, 'tem', 'A', 'B', 'C').saida.trim().split(/\r?\n/), ['A: tem', 'B: tem', 'C: tem']))
})

test('chave abrir: o que ja estava no .env fica igual byte a byte, e a linha nova sai com o final de linha dele', () => {
  // o "a" com acento do Windows antigo nao e UTF-8: arquivo relido e regravado inteiro perderia ele
  const antigo = Buffer.concat([Buffer.from('# loj'), Buffer.from([0xe1]), Buffer.from(`\nA=${ISCA}\n`)])
  const casos = [
    ['LF', `# topo\n export A = "${ISCA}"  \n\nB='x'\n`, 'NOVA=\n'],
    ['CRLF', `A=${ISCA}\r\n\r\n# fim\r\n`, 'NOVA=\r\n'],
    ['LF sem quebra no fim', `A=${ISCA}\nB=1`, '\nNOVA=\n'],
    ['CRLF sem quebra no fim', `A=${ISCA}\r\nB=1`, '\r\nNOVA=\r\n'],
    ['uma linha so', `A=${ISCA}`, '\nNOVA=\n'],
    ['vazio', '', 'NOVA=\n'],
    ['acento do Windows antigo', antigo, 'NOVA=\n'],
  ]
  for (const [nome, antes, entra] of casos) {
    comEditor({ '.env': antes }, (raiz, editor) => {
      const r = abrir(raiz, editor, 'NOVA')
      assert.equal(r.codigo, 0, `${nome}: ${r.tudo}`)
      const velho = Buffer.from(antes), agora = envDe(raiz)
      assert.ok(agora.subarray(0, velho.length).equals(velho), `${nome}: mexeu no que ja estava la`)
      assert.equal(agora.subarray(velho.length).toString(), entra, nome)
      semIsca(r, ISCA)
    })
  }
})

test('chave abrir: nome repetido entra uma vez, comentado conta como falta, e linha que ja existe nao ganha outra', () => {
  const antes = `# C=velha\nVAZIA=\nA=${ISCA}\nexport E=${OUTRA}\n`
  comEditor({ '.env': antes }, (raiz, editor) => {
    const r = abrir(raiz, editor, 'C', 'VAZIA', 'A', 'E', 'C')
    assert.equal(r.codigo, 0, r.tudo)
    assert.equal(envDe(raiz).toString(), antes + 'C=\n')
    // a tela diz o que aconteceu com cada nome
    const ditos = Object.fromEntries(r.saida.split('\n').filter(l => l.startsWith('- ')).map(l => l.slice(2).split(': ')))
    assert.deepEqual(Object.keys(ditos), ['C', 'VAZIA', 'A', 'E'])
    // o Bloco de Notas e o programa do Mac abrem no topo: a tela diz onde a linha nova ficou
    assert.equal(ditos.C, 'linha nova, vazia, no fim do arquivo')
    assert.match(ditos.VAZIA, /já estava aí, vazia/)
    for (const n of ['A', 'E']) assert.match(ditos[n], /já tem valor, e não mexi/)
    semIsca(r, ISCA, OUTRA)
  })
})

test('chave abrir: no outro dia, com a chave ja colada, nao grava nada e abre o mesmo arquivo', () => {
  comEditor({ 'leia.md': 'x' }, (raiz, editor) => {
    assert.equal(abrir(raiz, editor, 'A').codigo, 0)
    assert.equal(rodar(raiz, 'tem', 'A').saida.trim(), 'A: falta', 'canario: a linha nasce vazia')
    writeFileSync(join(raiz, '.env'), `A=${ISCA}`)
    const r = abrir(raiz, editor, 'A')
    assert.equal(r.codigo, 0, r.tudo)
    assert.equal(envDe(raiz).toString(), `A=${ISCA}`)
    assert.equal(r.recebido, `A=${ISCA}`)
    semIsca(r, ISCA)
  })
})

test('chave abrir: sem editor que abra, as linhas ficam prontas e a tela diz o caminho inteiro', () => {
  comEditor({ 'leia.md': 'x' }, (raiz, editor) => {
    for (const f of ['code', 'code.cmd']) rmSync(join(editor, f), { force: true })
    const env = { ...process.env, CLAUDE_CODE_ENTRYPOINT: 'claude-vscode', PATH: editor }
    const r = spawnSync(process.execPath, [SCRIPT, 'abrir', 'A'], { cwd: raiz, encoding: 'utf8', env })
    assert.equal(r.status, 1, r.stdout + r.stderr)
    assert.equal(envDe(raiz).toString(), 'A=\n')
    const [primeira] = r.stdout.split('\n')
    assert.match(primeira, /^Não consegui abrir o \.env/)
    assert.ok(primeira.endsWith(join(basename(raiz), '.env')), primeira)
    assert.equal(resolve(primeira.split('caminho: ')[1]), primeira.split('caminho: ')[1], 'o caminho nao e o inteiro')
  })
})

// a chave colada ali iria pro GitHub no backup do fim da resposta: nem grava nem abre
test('chave abrir: git que deixaria o .env subir recusa antes de gravar e de abrir, com o motivo de cada caso', () => {
  const casos = [
    ['com a regra', { '.gitignore': '.env*\n' }, () => {}, null],
    ['sem .gitignore', {}, () => {}, /o \.gitignore desta pasta não segura o \.env/],
    ['regra que solta de novo', { '.gitignore': '.env*\n!.env\n' }, () => {}, /não segura o \.env/],
    ['arquivo que ja entrou no git', { '.gitignore': '.env*\n', '.env': `A=${ISCA}\n` }, raiz => git(raiz, 'add', '-f', '.env'), /o \.env já entrou no backup desta pasta/],
    ['git com defeito', { '.gitignore': '.env*\n' }, raiz => writeFileSync(join(raiz, '.git/config'), '[quebrado\n'), /o git não respondeu/],
  ]
  for (const [nome, arquivos, preparar, motivo] of casos) {
    comEditor(arquivos, (raiz, editor) => {
      git(raiz, 'init', '-q')
      preparar(raiz)
      const r = abrir(raiz, editor, 'NOVA')
      if (!motivo) return assert.deepEqual([r.codigo, r.recebido], [0, 'NOVA=\n'], `canario ${nome}: ${r.tudo}`)
      assert.equal(r.codigo, 2, nome)
      assert.match(r.tudo, /^Nada foi gravado: /, nome)
      assert.match(r.tudo, motivo, nome)
      assert.equal(existsSync(join(raiz, '.env')) ? envDe(raiz).toString() : null, arquivos['.env'] ?? null, `${nome}: gravou`)
      assert.equal(r.recebido, null, `${nome}: abriu`)
      semIsca(r, ISCA)
    })
  }
})

// a opcao Worktree do app do Claude roda a conversa numa copia do projeto, sem o .env. A chave colada la some com a copia, e o
// projeto de verdade segue sem ela
test('chave abrir: na copia separada do projeto recusa antes de gravar; no projeto, na subpasta, no submodulo e em pasta comum segue', () => {
  const IGNORA = '.env*\n'
  comEditor({ 'loja/.gitignore': IGNORA, 'loja/app/codigo/leia.md': 'x', 'peca/.gitignore': IGNORA, 'comum/leia.md': 'x' }, (raiz, editor) => {
    const loja = join(raiz, 'loja')
    for (const repo of [join(raiz, 'peca'), loja]) { git(repo, 'init', '-q'); git(repo, 'add', '-A'); git(repo, 'commit', '-q', '-m', 'x') }
    git(loja, 'submodule', '--quiet', 'add', join(raiz, 'peca'), 'peca')
    const copias = [join(loja, '.claude/worktrees/bright-fox'), join(raiz, 'loja copia')]
    copias.forEach((c, i) => git(loja, 'worktree', 'add', '-q', '-b', `copia-${i}`, c))
    const DO_APP = ['A', '--arquivo', 'app/codigo/.env.local']
    for (const copia of copias) {
      for (const [pedido, arq] of [[['A'], '.env'], [DO_APP, 'app/codigo/.env.local']]) {
        const r = abrir(copia, editor, ...pedido)
        assert.equal(r.codigo, 2, `${copia}: ${r.tudo}`)
        assert.match(r.tudo, /^Nada foi gravado: esta conversa roda numa cópia separada do projeto, .*Abra uma conversa nova na pasta do projeto/)
        assert.ok(!existsSync(join(copia, arq)), `gravou na copia: ${arq}`)
        assert.equal(r.recebido, null, 'abriu')
      }
    }
    for (const [pasta, pedido] of [[loja, ['A']], [loja, DO_APP], [join(loja, 'peca'), ['A']], [join(raiz, 'comum'), ['A']]]) {
      const r = abrir(pasta, editor, ...pedido)
      assert.deepEqual([r.codigo, r.recebido], [0, 'A=\n'], `${pasta}: ${r.tudo}`)
    }
  })
})

// O script se ve num Mac: o git de la, sem as ferramentas da Apple, e um atalho que so abre a janela de instalar e sai com erro
const NUM_MAC = `import cp from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { appendFileSync } from 'node:fs'
Object.defineProperty(process, 'platform', { value: 'darwin' })
const real = cp.spawnSync, { APPLE, ANOTA } = process.env
cp.spawnSync = (programa, args, opcoes) => {
  if (programa === 'xcode-select') return APPLE ? { status: 0, stdout: APPLE + String.fromCharCode(10) } : { status: 2, stdout: '' }
  appendFileSync(ANOTA, programa + ' ')
  if (programa === 'open') return { status: 0 }
  return APPLE?.endsWith('com git') ? real(programa, args, opcoes) : { status: 1, stdout: '', stderr: 'xcode-select: note: No developer tools were found, requesting install.' }
}
syncBuiltinESMExports()
`
test('chave abrir: Mac sem as ferramentas da Apple conta como sem git, e a janela de instalar nao abre', () => {
  comEditor({ 'sem git/leia.md': 'x', 'com git/usr/bin/git': '', 'loja/leia.md': 'x' }, (raiz, editor) => {
    const loja = join(raiz, 'loja'), anota = join(raiz, 'anota.txt')
    writeFileSync(join(editor, 'num-mac.mjs'), NUM_MAC)
    const noMac = APPLE => {
      writeFileSync(anota, '')
      rmSync(join(loja, '.env'), { force: true })
      const r = comando(loja, editor, process.execPath, ['--import', pathToFileURL(join(editor, 'num-mac.mjs')).href, SCRIPT, 'abrir', 'A'], { CLAUDE_CODE_ENTRYPOINT: 'claude-desktop', APPLE, ANOTA: anota })
      return { ...r, chamou: readFileSync(anota, 'utf8').trim() }
    }
    for (const APPLE of ['', join(raiz, 'sem git')]) {
      const r = noMac(APPLE)
      assert.deepEqual([r.codigo, r.chamou], [0, 'open'], r.tudo)
      assert.match(r.saida, /^Abri o \.env no Editor de Texto: /)
      assert.equal(envDe(loja).toString(), 'A=\n')
    }
    // com as ferramentas, a pergunta ao git segue: sem a regra do .gitignore a chave iria pro GitHub
    git(loja, 'init', '-q')
    const r = noMac(join(raiz, 'com git'))
    assert.equal(r.codigo, 2, r.tudo)
    assert.match(r.tudo, /não segura o \.env/)
    assert.match(r.chamou, /^git/)
  })
})

test('chave abrir: arquivo que nao aceita escrita, ou que os scripts nao leem, para com o motivo e sem dizer que abriu', () => {
  comEditor({ '.env': `A=${ISCA}\n` }, (raiz, editor) => {
    chmodSync(join(raiz, '.env'), 0o444)
    try {
      const r = abrir(raiz, editor, 'NOVA')
      assert.equal(r.codigo, 2, r.tudo)
      assert.match(r.tudo, /^Nada foi gravado: este computador não deixou escrever no \.env/)
      assert.equal(r.recebido, null)
      semIsca(r, ISCA)
      // sem linha pra acrescentar nao ha o que escrever: abre, e quem avisa do cadeado e o editor
      assert.equal(abrir(raiz, editor, 'A').codigo, 0)
    } finally { chmodSync(join(raiz, '.env'), 0o666) }
  })
  // o > do PowerShell antigo grava em UTF-16: linha em UTF-8 no fim estragaria o arquivo inteiro
  const utf16 = Buffer.from(String.fromCharCode(0xfeff) + `A=${ISCA}\r\n`, 'utf16le')
  comEditor({ '.env': utf16 }, (raiz, editor) => {
    const r = abrir(raiz, editor, 'NOVA')
    assert.equal(r.codigo, 2, r.tudo)
    assert.match(r.tudo, /^Nada foi gravado: .*UTF-8/)
    assert.ok(envDe(raiz).equals(utf16), 'mexeu no arquivo')
    semIsca(r, ISCA)
  })
})

// so o Windows prende arquivo assim: com Read o outro programa deixa ler e nao deixa escrever, com None nem ler. Quem
// prende e o PowerShell, enquanto o comando roda dentro dele
test('chave abrir: arquivo preso por outro programa para dizendo isso, sem gravar nem abrir', () => {
  if (!WINDOWS) return
  const powershell = join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe')
  const prender = "[Console]::OutputEncoding = [Text.Encoding]::UTF8; $f = [IO.File]::Open($env:ALVO, 'Open', 'ReadWrite', $env:DEIXA); "
    + '& $env:NODE $env:SCRIPT abrir NOVA; exit $LASTEXITCODE'
  for (const DEIXA of ['ReadWrite', 'Read', 'None']) {
    comEditor({ '.env': `A=${ISCA}\n` }, (raiz, editor) => {
      const r = comando(raiz, editor, powershell, ['-NoProfile', '-Command', prender], { ALVO: join(raiz, '.env'), DEIXA, NODE: process.execPath, SCRIPT })
      if (DEIXA === 'ReadWrite') return assert.deepEqual([r.codigo, r.recebido], [0, `A=${ISCA}\nNOVA=\n`], `canario: ${r.tudo}`)
      assert.equal(r.codigo, 2, `${DEIXA}: ${r.tudo}`)
      assert.match(r.tudo, /^(Nada foi gravado: )?outro programa está com o \.env preso\. Feche ele e rode de novo/, DEIXA)
      assert.equal(r.recebido, null, `${DEIXA}: abriu`)
      assert.equal(envDe(raiz).toString(), `A=${ISCA}\n`, `${DEIXA}: gravou`)
      semIsca(r, ISCA)
    })
  }
})

test('chave abrir: --arquivo leva pro .env do app, e pasta que nao existe para sem criar nada', () => {
  comEditor({ 'app/codigo/leia.md': 'x' }, (raiz, editor) => {
    const r = abrir(raiz, editor, 'BANCO', '--arquivo', 'app/codigo/.env.local')
    assert.equal(r.codigo, 0, r.tudo)
    assert.equal(readFileSync(join(raiz, 'app/codigo/.env.local'), 'utf8'), 'BANCO=\n')
    assert.equal(r.recebido, 'BANCO=\n')
    assert.ok(!existsSync(join(raiz, '.env')), 'gravou no .env errado')
    const fora = abrir(raiz, editor, 'A', '--arquivo', 'Loja-02/.env')
    assert.equal(fora.codigo, 2, fora.tudo)
    assert.match(fora.tudo, /^Nada foi gravado: a pasta .*Loja-02 não existe/)
    assert.ok(!existsSync(join(raiz, 'Loja-02')))
  })
})

test('chave: nome errado nunca volta na tela, porque quem escreve NOME=valor traz a chave junto', () => {
  comEditor({ 'leia.md': 'x' }, (raiz, editor) => {
    for (const nome of [`A=${ISCA}`, `${ISCA}-x`]) {
      const r = abrir(raiz, editor, 'B', nome)
      assert.equal(r.codigo, 2, r.tudo)
      assert.match(r.tudo, /nome invalido/)
      assert.ok(!existsSync(join(raiz, '.env')), 'gravou')
      semIsca(r, ISCA)
      semIsca(rodar(raiz, 'tem', nome), ISCA)
    }
    const semNome = abrir(raiz, editor)
    assert.equal(semNome.codigo, 2)
    assert.match(semNome.tudo, /diga ao menos um NOME/)
  })
})
