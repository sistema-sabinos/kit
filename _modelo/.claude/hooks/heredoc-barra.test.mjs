import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

// 5.92 (E): trava do heredoc com barra invertida, pedido do Projeto-05 (docs/plans/2026-12-06-pedido-trava-heredoc.md).
// O hook roda de verdade, por spawn, com o JSON do PreToolUse na entrada.
const HOOK = fileURLToPath(new URL('./heredoc-barra.mjs', import.meta.url))
// a barra invertida e o tab montados por codigo: literal some numa camada de escape e o dado nasce intacto
const B = String.fromCharCode(92)
const TAB = String.fromCharCode(9)
// a letra do drive solta, pro Gate 6 do verificar-kit nao ler o dado de teste como caminho chumbado
const D = 'E:'

function rodar(entrada) {
  const stdin = typeof entrada === 'string' ? entrada : JSON.stringify({ tool_name: 'Bash', tool_input: { command: entrada.command } })
  const r = spawnSync(process.execPath, [HOOK], { input: stdin, encoding: 'utf8' })
  return { status: r.status, stderr: r.stderr, stdout: r.stdout }
}
const cmd = command => rodar({ command })

function barrou(r) {
  assert.notEqual(r.stderr, '', 'canario: o recado nao veio vazio')
  assert.equal(r.status, 2, r.stderr)
  assert.match(r.stderr, /trava heredoc-barra/)
  assert.match(r.stderr, /Edit ou Write/)
  assert.match(r.stderr, /\.cjs ou \.py no scratchpad/)
  assert.ok(!/[\u2013\u2014]/.test(r.stderr), 'recado sem travessao')
}
const passou = r => assert.deepEqual([r.status, r.stderr, r.stdout], [0, '', ''])

test('heredoc-barra 1: canario da barra montada por codigo', () => {
  assert.equal(B.length, 1)
  assert.equal(B.charCodeAt(0), 92)
  assert.equal(`E:${B}x`.length, 4)
})

test('heredoc-barra 2: heredoc de node com form feed solto barra', () => {
  barrou(cmd(`node <<'EOF'\nconst s = 'a${B}fb'\nconsole.log(s)\nEOF`))
})

test('heredoc-barra 3: heredoc de python com caminho de drive de barra simples barra', () => {
  barrou(cmd(`python <<'EOF'\nopen('E:${B}SabinOS${B}x.md').read()\nEOF`))
})

test('heredoc-barra 4: node -e com C: e barra simples barra, com aspas simples e duplas', () => {
  barrou(cmd(`node -e 'console.log("C:${B}Users")'`))
  barrou(cmd(`node -e "console.log('C:${B}Users')"`))
})

test('heredoc-barra 5: python -c com aspas simples e duplas barra', () => {
  barrou(cmd(`python3 -c 'print(open("E:${B}SabinOS${B}x.md"))'`))
  barrou(cmd(`python -c "print('a${B}fb')"`))
  barrou(cmd(`py -c "x = '${B}a'"`))
})

test('heredoc-barra 6: o delimitador com e sem aspas e o <<- barram igual', () => {
  // so caminho de drive no corpo, sem \f, \v ou \a (o mutante he-m1 prova que so a checagem do drive barra aqui)
  const corpo = `open('E:${B}Pasta${B}x.md')`
  barrou(cmd(`python3 <<EOF\n${corpo}\nEOF`))
  barrou(cmd(`python3 <<'EOF'\n${corpo}\nEOF`))
  barrou(cmd(`python3 <<"EOF"\n${corpo}\nEOF`))
  barrou(cmd(`python3 << 'FIM'\n${corpo}\nFIM`))
  barrou(cmd(`python3 <<-EOF\n${TAB}${corpo}\n${TAB}EOF`))
})

test('heredoc-barra 7: o programa com caminho ou .exe barra igual', () => {
  const corpo = `const s = 'a${B}vb'`
  for (const prog of ['/usr/bin/node', 'node.exe', `${D}/Program Files/nodejs/node.exe`])
    barrou(cmd(`"${prog}" <<'EOF'\n${corpo}\nEOF`))
  barrou(cmd(`/usr/bin/python3 <<'EOF'\nopen('E:${B}x.md')\nEOF`))
  barrou(cmd(`python.exe -c "open('D:${B}dados')"`))
})

test('heredoc-barra 8: heredoc depois de outro comando na mesma linha barra', () => {
  barrou(cmd(`cd /e/x && node <<'EOF' > saida.txt\nconst p = 'E:${B}Company'\nEOF\necho feito`))
})

test('heredoc-barra 9: regex com digito e fronteira e quebra de linha escapada passam', () => {
  passou(cmd(`node <<'EOF'\nconst r = /${B}d+${B}b/\nconsole.log('a${B}nb${B}tc${B}r')\nEOF`))
  passou(cmd(`python <<'EOF'\nimport re\nprint(re.findall(r'${B}s${B}d', 'a 1'))\nprint("a${B}nb")\nEOF`))
})

test('heredoc-barra 10: barra dupla e barra normal passam', () => {
  passou(cmd(`python <<'EOF'\nopen('E:${B}${B}x')\nopen('${D}/x')\nEOF`))
  passou(cmd(`node -e 'console.log("E:${B}${B}x", "${D}/x")'`))
  // form feed com a barra escapada e texto, nao controle
  passou(cmd(`node -e 'console.log("${B}${B}f")'`))
})

test('heredoc-barra 11: heredoc dado a cat ou bash passa', () => {
  passou(cmd(`cat <<'EOF' > notas.md\nE:${B}SabinOS${B}x.md e ${B}f\nEOF`))
  passou(cmd(`bash <<'EOF'\necho 'E:${B}x ${B}f'\nEOF`))
  passou(cmd(`cat <<'EOF' | node\nconst p = 'E:${B}x'\nEOF`))
})

test('heredoc-barra 12: comando sem heredoc passa, e o pipe antes do node tambem', () => {
  passou(cmd(`echo 'E:${B}x ${B}f'`))
  passou(cmd(`cat x.js | node`))
  passou(cmd(`node script.cjs 'E:${B}SabinOS${B}x.md'`))
  passou(cmd(`python3 script.py "E:${B}SabinOS${B}x.md"`))
  passou(cmd(`node -e "console.log(1)"`))
})

test('heredoc-barra 14: o settings.json do _modelo chama a trava num bloco proprio do Bash, sem onFailure e com timeout curto', () => {
  const settings = JSON.parse(readFileSync(fileURLToPath(new URL('../settings.json', import.meta.url)), 'utf8'))
  const blocos = settings.hooks.PreToolUse.filter(b => (b.hooks || []).some(h => /heredoc-barra\.mjs/.test(h.command)))
  assert.equal(blocos.length, 1, 'canario: um bloco so chama a trava')
  assert.equal(blocos[0].matcher, 'Bash')
  assert.equal(blocos[0].hooks.length, 1)
  const h = blocos[0].hooks[0]
  assert.equal(h.command, 'node "${CLAUDE_PROJECT_DIR}/.claude/hooks/heredoc-barra.mjs"')
  assert.equal(h.onFailure, undefined)
  assert.ok(h.timeout > 0 && h.timeout <= 10, 'timeout curto')
})

test('heredoc-barra 15: heredoc sem aspas com barra dupla barra, porque o bash entrega barra simples', () => {
  // canario: o bash troca a barra dupla por simples no corpo do <<EOF e mantem no <<'EOF'
  // por arquivo: no Windows o bash -c recebe o argumento ja mexido na barra
  const pasta = mkdtempSync(join(tmpdir(), 'heredoc-barra-'))
  try {
    const sh = join(pasta, 'prova.sh')
    writeFileSync(sh, `cat <<EOF\na${B}${B}fb\nEOF\ncat <<'EOF'\na${B}${B}fb\nEOF\n`)
    const bash = spawnSync('bash', [sh], { encoding: 'utf8' })
    if (bash.status === 0) assert.equal(bash.stdout, `a${B}fb\na${B}${B}fb\n`)
  } finally { rmSync(pasta, { recursive: true, force: true }) }
  barrou(cmd(`python3 <<EOF\nprint("a" + "${B}${B}fb")\nEOF`))
  barrou(cmd(`python3 <<EOF\nopen("E:${B}${B}SabinOS${B}${B}x.md","w")\nEOF`))
  // barra quadrupla vira dupla, e passa; com aspas no delimitador a dupla fica dupla, e passa
  passou(cmd(`python3 <<EOF\nopen("E:${B}${B}${B}${B}x.md")\nEOF`))
  passou(cmd(`python3 <<'EOF'\nopen("E:${B}${B}x.md")\nEOF`))
})

test('heredoc-barra 16: regex com palavra, dois-pontos e classe passa', () => {
  passou(cmd(`python -c 'import re; print(re.findall(r"id:${B}d+", "id:12"))'`))
  passou(cmd(`python3 <<'EOF'\nimport re\nre.compile(r"time:${B}s*(${B}d+)")\nEOF`))
  passou(cmd(`node -e 'console.log(/key:${B}w+/.test("key:a"))'`))
})

test('heredoc-barra 17: here-string, --eval, -p, flags juntas e env nao escapam', () => {
  const p = `"C:${B}Users"`
  barrou(cmd(`cat <<< x\nnode -e 'y=${p}'`))
  barrou(cmd(`node --eval 'x=${p}'`))
  barrou(cmd(`node -p '${p}'`))
  barrou(cmd(`python -Ic 'x=${p}'`))
  barrou(cmd(`env python3 -c 'x=${p}'`))
  barrou(cmd(`env -i FOO=1 node -e 'x=${p}'`))
  // o here-string pro cat e o -W com argumento do python seguem passando
  passou(cmd(`cat <<< 'E:${B}x'`))
  passou(cmd(`python -W ignore script.py 'E:${B}x'`))
})

// revisao do Codex comum da 5.92: as linhas montadas por codigo, sem barra literal no teste
const L = (...linhas) => linhas.join(String.fromCharCode(10))

test('heredoc-barra 18: barra antes de f, v ou a em regex do JS e em string crua do python passa', () => {
  passou(cmd(`node -e 'console.log(/${B}v/.test("x"))'`))
  passou(cmd(L(`node <<'EOF'`, `const r = [/a${B}fb/g, /[${B}a/]x/]`, `if (/${B}v+/.test(s)) x = s.replace(/${B}f/, "")`, `const t = typeof /${B}a/`, 'EOF')))
  passou(cmd(L(`python3 <<'EOF'`, 'import re', `re.compile(r"${B}f")`, `re.compile(rb'${B}a')`, `re.compile(R"""${B}v""")`,
    `re.compile(Br'''${B}f''')`, `re.compile(r"${B}"${B}f")`, 'EOF')))
  passou(cmd(`python -c 'import re; print(re.split(r"${B}f", "a"))'`))
})

test('heredoc-barra 19: a mesma barra em string comum continua barrando, perto de regex e de string crua', () => {
  barrou(cmd(`node -e 'console.log(/x/.test("a${B}vb"))'`))
  // divisao nao abre regex, e barra dentro de string ou comentario tambem nao
  barrou(cmd(`node -e 'const y = a / 2; const s = "a${B}fb"; const z = b / 3'`))
  barrou(cmd(L(`node <<'EOF'`, `const s = "/"; const t = 'a${B}ab'`, 'EOF')))
  barrou(cmd(L(`node <<'EOF'`, '// uma / barra no comentario', `const t = 'a${B}fb'`, 'EOF')))
  barrou(cmd(L(`python3 <<'EOF'`, 'import re', `re.compile(r"${B}d")`, `print("a${B}fb")`, 'EOF')))
  barrou(cmd(`python -c 'print(b"${B}a")'`))
  barrou(cmd(`python -c 'x = br"ok" + "a${B}vb"'`))
  barrou(cmd(`python -c 'x = "r" + "a${B}fb"'`))
  // caminho de drive em string comum perto de regex segue barrando
  barrou(cmd(`node -e 'x = /a/; open("E:${B}foo")'`))
})

test('heredoc-barra 20: codigo colado ao -c do python barra; o -e colado o node recusa e passa', () => {
  barrou(cmd(`python -c'print(list(map(ord,"a${B}fb")))'`))
  barrou(cmd(`python3 -Ic"open('E:${B}SabinOS${B}x.md')"`))
  barrou(cmd(`py -c'open("C:${B}Users")'`))
  passou(cmd(`python -c'print(1)'`))
  // node -e colado sai com bad option e nao roda nada
  passou(cmd(`node -e'console.log("a${B}fb")'`))
})

test('heredoc-barra 21: o que vem depois do primeiro codigo e argv do programa e passa', () => {
  passou(cmd(`node -e 'console.log(process.argv.slice(1))' -- -e 'E:${B}foo'`))
  passou(cmd(`node -e 'console.log(process.argv)' arquivo -e 'E:${B}foo'`))
  passou(cmd(`python -c 'import sys; print(sys.argv)' -c 'E:${B}foo'`))
  passou(cmd(`python -c 'import sys' x 'a${B}fb'`))
})

test('heredoc-barra 22: caminho de drive no primeiro codigo continua barrando, e o node roda o ultimo -e antes do argv', () => {
  barrou(cmd(`node -e 'x = "E:${B}foo"' -- -e 'y'`))
  barrou(cmd(`python -c 'x = "E:${B}foo"' -c 'y'`))
  barrou(cmd(`node -e 'console.log(1)' -e 'x = "E:${B}foo"'`))
})

// segunda volta da 5.92 (verificador independente): here-string, palavras do shell, versao do python e prefixos
test('heredoc-barra 23: here-string pro python ou node barra, sem a barra passa', () => {
  barrou(cmd(`python3 <<< 'print(repr("a${B}fb"))'`))
  // nas aspas duplas o bash troca a barra dupla por simples, e o node recebe C: com barra simples
  barrou(cmd(`node <<< "x = 'C:${B}${B}Users'"`))
  barrou(cmd(`cd /e/x && py <<< 'open("E:${B}SabinOS")'`))
  passou(cmd(`python3 <<< 'print(repr("ab"))'`))
  // nas aspas simples a barra dupla fica dupla, e passa
  passou(cmd(`python3 <<< 'open("E:${B}${B}x")'`))
  passou(cmd(`cat <<< 'E:${B}x ${B}f'`))
})

test('heredoc-barra 24: python ou node depois de do, then, else, elif, !, { e ( barra, sem a barra passa', () => {
  const f = `'x = "a${B}fb"'`
  barrou(cmd(`for x in 1; do python -c ${f}; done`))
  barrou(cmd(`if true; then node -e ${f}; fi`))
  barrou(cmd(`if false; then :; else python3 -c ${f}; fi`))
  barrou(cmd(`if false; then :; elif node -e ${f}; then :; fi`))
  barrou(cmd(`! node -e ${f}`))
  barrou(cmd(`{ python -c ${f}; }`))
  barrou(cmd(`(node -e ${f})`))
  passou(cmd(`for x in 1; do python -c 'x = "ab"'; done`))
  passou(cmd(`if true; then node -e 'x = 1'; fi`))
  // do como argumento de outro comando nao abre comando
  passou(cmd(`echo do python -c ${f}`))
})

test('heredoc-barra 25: python com versao (python3.12, com caminho e .exe) barra, sem a barra passa', () => {
  barrou(cmd(`python3.12 -c 'x = "a${B}fb"'`))
  barrou(cmd(`/usr/bin/python3.11.exe -c 'open("E:${B}x")'`))
  barrou(cmd(L(`python3.12 <<'EOF'`, `print("a${B}vb")`, 'EOF')))
  barrou(cmd(`python2.7 -c 'x = "a${B}ab"'`))
  passou(cmd(`python3.12 -c 'x = "ab"'`))
  passou(cmd(`python3.12 script.py 'E:${B}x'`))
})

test('heredoc-barra 26: time, timeout, nice, nohup, command e exec na frente barram, sem a barra passa', () => {
  const f = `'x = "a${B}fb"'`
  barrou(cmd(`time node -e ${f}`))
  barrou(cmd(`time -p python3 -c ${f}`))
  barrou(cmd(`timeout 30 python3 -c ${f}`))
  barrou(cmd(`timeout -k 5 -s KILL --preserve-status 30s node -e ${f}`))
  barrou(cmd(`nice -n 10 python -c ${f}`))
  barrou(cmd(`nice -5 node -e ${f}`))
  barrou(cmd(`nohup node -e ${f}`))
  barrou(cmd(`command python3 -c ${f}`))
  barrou(cmd(`exec node -e ${f}`))
  barrou(cmd(`exec -a nome python -c ${f}`))
  barrou(cmd(`time -p env FOO=1 nohup nice -n 2 timeout 9 python -c ${f}`))
  passou(cmd(`timeout 30 node -e 'x = 1'`))
  passou(cmd(`nice -n 10 python script.py 'a${B}fb'`))
  // o prefixo roda outro programa, e o -c dele nao e do python
  passou(cmd(`timeout 30 bash -c ${f}`))
  passou(cmd(`nohup echo python -c ${f}`))
})

// verificador da segunda volta: o & do 2>&1 partia o comando e o corpo ficava com o "1"
test('heredoc-barra 27: redirecionamento com & (2>&1, >&2, &>arq) antes do heredoc nao esconde o programa', () => {
  barrou(cmd(L(`python3 - 2>&1 <<'EOF'`, `print("a${B}fb")`, 'EOF')))
  barrou(cmd(`python3 2>&1 <<< 'print("a${B}fb")'`))
  barrou(cmd(L(`node >&2 <<'EOF'`, `x = "a${B}fb"`, 'EOF')))
  barrou(cmd(L(`python3 &>log.txt <<'EOF'`, `print("a${B}fb")`, 'EOF')))
  passou(cmd(L(`python3 - 2>&1 <<'EOF'`, 'print("ok")', 'EOF')))
  // o & sozinho segue separando: o heredoc e do cat, e o node antes dele nao recebe corpo
  passou(cmd(L(`node -e 'x = 1' & cat <<'EOF'`, `a${B}fb`, 'EOF')))
})

// revisao do Codex final da 5.92: string crua do python, argv depois do script e redirecionamento antes do programa
test('heredoc-barra 28: caminho de drive em string crua do python passa, em string comum segue barrando', () => {
  passou(cmd(`python -c 'print(r"C:${B}foo")'`))
  passou(cmd(L(`python3 <<'EOF'`, `open(R'E:${B}SabinOS${B}x.md')`, `open(rb"D:${B}dados")`, `x = fr"""C:${B}Users"""`, 'EOF')))
  barrou(cmd(`python -c 'print("C:${B}foo")'`))
  barrou(cmd(`python -c 'print(r"ok" + "C:${B}foo")'`))
  barrou(cmd(`python -c 'print(b"C:${B}foo")'`))
})

test('heredoc-barra 29: depois do script ou do -m o resto e argv e passa; -e ou -c antes do script segue barrando', () => {
  passou(cmd(`node script.cjs -e 'C:${B}foo'`))
  passou(cmd(`python script.py -c 'C:${B}foo'`))
  passou(cmd(`python -m pacote -c 'C:${B}foo'`))
  passou(cmd(`python -mpacote -c 'C:${B}foo'`))
  // o valor da opcao que pede argumento nao e o script
  barrou(cmd(`node -r modulo -e 'C:${B}foo'`))
  barrou(cmd(`node --require x --import y -e 'C:${B}foo'`))
  barrou(cmd(`python -W ignore -c 'C:${B}foo'`))
  barrou(cmd(`python -X utf8 -c 'C:${B}foo'`))
  barrou(cmd(`node -e 'C:${B}foo' script.cjs`))
  barrou(cmd(`python -c 'C:${B}foo' script.py`))
})

test('heredoc-barra 30: redirecionamento antes do programa nao esconde o programa', () => {
  const f = `'console.log("a${B}fb")'`
  barrou(cmd(`2>&1 node -e ${f}`))
  barrou(cmd(`>log node -e ${f}`))
  barrou(cmd(`>>log 2>/dev/null node -e ${f}`))
  barrou(cmd(`<in node -e ${f}`))
  barrou(cmd(`> arquivo node -e ${f}`))
  barrou(cmd(`FOO=1 2> erro.txt timeout 9 python3 -c ${f}`))
  // sem redirecionamento e com ele depois do programa segue igual
  barrou(cmd(`node -e ${f}`))
  barrou(cmd(`node -e ${f} 2>&1 > log`))
  barrou(cmd(`node 2>&1 -e ${f}`))
  passou(cmd(`2>&1 node -e 'x = 1'`))
  passou(cmd(`> log node script.cjs 'a${B}fb'`))
  // o alvo do redirecionamento nao vira programa
  passou(cmd(`> node echo -e ${f}`))
})

// verificador da volta do Codex final: opcao com valor separado fora da lista fazia o valor virar o script
test('heredoc-barra 31: valor de opcao fora da lista nao vira script, e o -e ou -c depois dele barra', () => {
  const f = `'x = "a${B}fb"'`
  barrou(cmd(`node --disable-warning ExperimentalWarning -e ${f}`))
  barrou(cmd(`node --redirect-warnings w.txt -e ${f}`))
  barrou(cmd(`python --check-hash-based-pycs default -c ${f}`))
  barrou(cmd(`node outro -e ${f}`))
  // script com cara de script segue encerrando as opcoes
  passou(cmd(`node script.cjs -e ${f}`))
  passou(cmd(`node ./bin/run -e ${f}`))
  passou(cmd(`python3 script.py -c ${f}`))
})

// Codex final da 5.92, volta 2: com -c, -e, script ou -m o heredoc e a entrada de dados do programa, que guarda a barra
test('heredoc-barra 32: heredoc como dado de -c, -e, script ou -m passa; sem codigo na linha ou com - segue barrando', () => {
  const corpo = (...antes) => L(`${antes.join(' ')} <<'EOF'`, `${D}${B}foo`, 'EOF')
  passou(cmd(corpo(`python -c 'import sys; print(repr(sys.stdin.read()))'`)))
  passou(cmd(corpo(`node -e 'process.stdin.pipe(process.stdout)'`)))
  passou(cmd(corpo('python3 ler.py')))
  passou(cmd(corpo('node ./ler.cjs')))
  passou(cmd(corpo('python -m json.tool')))
  barrou(cmd(corpo('python')))
  barrou(cmd(corpo('node -')))
  barrou(cmd(corpo('python3 -I')))
  // o codigo do -c com a barra segue barrando mesmo com heredoc de dado
  barrou(cmd(corpo(`python -c 'x="${D}${B}foo"'`)))
})

test('heredoc-barra 13: entrada quebrada sai 0', () => {
  passou(rodar('isto nao e json'))
  passou(rodar(''))
  passou(rodar('{}'))
  passou(rodar(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 42 } })))
})
