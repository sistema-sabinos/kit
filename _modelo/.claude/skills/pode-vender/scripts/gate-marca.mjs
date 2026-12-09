// Gate de marca, o passo 0 do /pode-vender: "essa marca pode ser anunciada?", respondido de
// graca antes de gastar pesquisa num produto. Mede a marca no Mercado Livre e, quando a
// categoria e da ANVISA, nos dossies de fiscalizacao e nas notificacoes. Roda sempre com uma
// marca de controle (que sabidamente vende): se o controle falha, quem quebrou foi a leitura,
// nao a marca, e a rodada inteira sai INCONCLUSIVA.
//
// Uso, da raiz do projeto:
//   node .claude/skills/pode-vender/scripts/gate-marca.mjs --categoria suplemento --marca "Nome"
//   node .claude/skills/pode-vender/scripts/gate-marca.mjs --categoria cosmetico --marcas fornecedores/x/marcas.json
// O Mercado Livre se le no Chrome de leitura, sem login, que abre sozinho (5.96); a ANVISA abre na
// mesma janela. --de-salvos [pasta] (modo assistido): a busca de cada marca, a de controle inclusive,
// sai da pagina salva com Ctrl+S (busca-<marca>.html em dados/ml-salvo/); faltando alguma, o script
// lista todas antes de medir e para.
import { readFileSync, existsSync, realpathSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { RAIZ } from '../../mercado-livre/scripts/lib/raiz.mjs'
import { conectarLeitura } from '../../mercado-livre/scripts/lib/chrome.mjs'
import { PASTA_SALVOS, pastaDosSalvos, listarSalvos, acharSalvos, abrirDoSalvo, abrirLeitorDeSalvos, recadoDosSalvos, nomeSugerido, slugDaBusca } from '../../mercado-livre/scripts/lib/salvos.mjs'
import { slugDe, dataLocal, gravarJson } from '../../mercado-livre/scripts/lib/pipeline.mjs'
import { norm } from './lib/texto.mjs'
import { CATEGORIAS, gatesDaCategoria, tiposDaCategoria, decidir } from './lib/veredito.mjs'
import { PAGINA, naPagina, criarConsulta, irregulares, regularizados } from './lib/anvisa.mjs'
import { presencaNoML, presencaNoSalvo, urlDaBusca } from './lib/ml.mjs'
import { AVISO } from '../../conectar/scripts/lib/navegador.mjs'

// Marca grande, com venda farta no Mercado Livre, por categoria. Se o controle sair
// ausente, conferir primeiro se a marca ainda vende antes de desconfiar do script.
export const CONTROLES = {
  suplemento: 'Max Titanium',
  alimento: 'Nestlé',
  cosmetico: 'Nivea',
  saneante: 'Ypê',
  outra: 'Tramontina',
}

const CONHECIDAS = ['categoria', 'marca', 'aliases', 'marcas', 'controle', 'nome', 'data', 'de-salvos']

function lerLista(texto, caminho) {
  let j
  try {
    j = JSON.parse(texto)
  } catch {
    throw new Error(`${caminho} nao e um JSON valido`)
  }
  const lista = Array.isArray(j) ? j : j && j.marcas
  if (!Array.isArray(lista) || !lista.length) throw new Error(`${caminho} precisa ter uma lista "marcas" com pelo menos uma marca`)
  return lista.map((m, i) => {
    const marca = typeof m === 'string' ? m : m && m.marca
    if (!marca || !String(marca).trim()) throw new Error(`a marca ${i + 1} de ${caminho} esta sem nome`)
    const aliases = m && typeof m === 'object' && Array.isArray(m.aliases) ? m.aliases.map(String) : []
    return { marca: String(marca).trim(), aliases }
  })
}

export function argumentos(argv, { ler = p => readFileSync(p, 'utf8'), hoje = dataLocal } = {}) {
  const a = {}
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]
    if (!k.startsWith('--')) throw new Error(`argumento solto "${k}": use --nome valor`)
    let nome = k.slice(2)
    let valor
    const igual = nome.indexOf('=')
    if (igual >= 0) {
      valor = nome.slice(igual + 1)
      nome = nome.slice(0, igual)
    }
    if (!CONHECIDAS.includes(nome)) throw new Error(`opcao desconhecida --${nome}. As que existem: ${CONHECIDAS.map(c => `--${c}`).join(' ')}`)
    // modo assistido (5.96): a pasta e opcional
    if (valor === undefined && nome === 'de-salvos' && (argv[i + 1] === undefined || argv[i + 1].startsWith('--'))) valor = PASTA_SALVOS
    if (valor === undefined) {
      valor = argv[i + 1]
      if (valor === undefined || valor.startsWith('--')) throw new Error(`--${nome} precisa de um valor`)
      i++
    }
    a[nome] = valor
  }
  if (!a.categoria) throw new Error(`falta --categoria. Use uma destas: ${CATEGORIAS.join(', ')}`)
  gatesDaCategoria(a.categoria)
  if (!a.marca && !a.marcas) throw new Error('diga qual marca: --marca "Nome" (uma marca) ou --marcas arquivo.json (lista do fornecedor)')
  if (a.marca && a.marcas) throw new Error('use --marca ou --marcas, uma das duas')
  const lista = a.marca
    ? [{ marca: a.marca.trim(), aliases: a.aliases ? a.aliases.split(',').map(s => s.trim()).filter(Boolean) : [] }]
    : lerLista(ler(a.marcas), a.marcas)
  const controle = a.controle || CONTROLES[a.categoria]
  const vistas = new Set([norm(controle)])
  const marcas = lista.filter(m => {
    const k = norm(m.marca)
    if (vistas.has(k)) return false
    vistas.add(k)
    return true
  })
  const data = a.data || hoje()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error(`--data precisa ser AAAA-MM-DD, e veio "${data}"`)
  const nomeDoAquivoDeMarcas = () => {
    const arquivo = basename(a.marcas).replace(/\.json$/i, '')
    const pasta = basename(dirname(a.marcas))
    return pasta && pasta !== '.' ? `${pasta}-${arquivo}` : arquivo
  }
  const nome = a.nome || (a.marca ? a.marca.trim() : nomeDoAquivoDeMarcas())
  return { marcas, categoria: a.categoria, controle, nome, data, ...(a['de-salvos'] ? { deSalvos: a['de-salvos'] } : {}) }
}

// Modo assistido: as buscas que ainda nao estao salvas, a de controle primeiro (o gate inteiro
// depende dela). Vazio quando todas estao na pasta.
export function buscasQueFaltam(salvos, controle, marcas) {
  return [controle, ...marcas.map(m => m.marca)].map(urlDaBusca)
    .filter(url => !acharSalvos(salvos, { tipo: 'busca', url, slug: slugDaBusca(url) }).length)
    .map(url => ({ url, nome: nomeSugerido({ tipo: 'busca', slug: slugDaBusca(url) }) }))
}

export function nomeDoArquivo(nome, categoria, data) {
  return `${slugDe(nome) || 'marcas'}-${categoria}-${data}.json`
}

// Resultado anterior e prova (o vereditos-legais cita o arquivo): nunca sobrescrever.
export function caminhoLivre(pasta, arquivo, { existe = existsSync } = {}) {
  const base = arquivo.replace(/\.json$/, '')
  let caminho = join(pasta, arquivo)
  for (let n = 2; existe(caminho); n++) caminho = join(pasta, `${base}-${n}.json`)
  return caminho
}

// Barrado ou logado no Mercado Livre (recado AVISO da lib) para a rodada, como o espionar (verificacao
// interna da 5.96 final): a marca que deu o recado fica com o erro, as seguintes ficam sem medir e nenhuma
// outra busca abre. O recado volta em `aviso`, pra quem chama mostrar.
const avisoEm = texto => Object.values(AVISO).find(m => typeof texto === 'string' && texto.endsWith(m)) || null
export async function rodarGate({ marcas, categoria, controle, medirML, consultar, log = () => {} }) {
  const gates = gatesDaCategoria(categoria)
  const tipos = tiposDaCategoria(categoria)

  async function medir(m) {
    const linha = { marca: m.marca, aliases: m.aliases || [], gates: {} }
    const tentar = async (nome, fazer) => {
      try {
        linha.gates[nome] = await fazer()
      } catch (e) {
        linha.gates[nome] = { erro: e.message }
      }
    }
    if (gates.dossie) await tentar('dossie', () => irregulares(consultar, m.marca, { aliases: linha.aliases, tipos }))
    if (gates.notificacao) await tentar('notificacao', () => regularizados(consultar, m.marca))
    await tentar('ml', () => medirML(m.marca, linha.aliases))
    return linha
  }

  // O controle roda primeiro: e ele que aquece a ANVISA, e se ele falha nao vale gastar
  // consulta com as outras marcas.
  const linhaControle = await medir({ marca: controle, aliases: [] })
  const g = linhaControle.gates
  const ok = !Object.values(g).some(x => x.erro) && g.ml.veredito !== 'AUSENTE'
  log(`controle ${controle}: ${ok ? 'ok' : 'FALHOU'}`)
  let aviso = avisoEm(g.ml?.erro)

  const resultados = []
  for (const [i, m] of marcas.entries()) {
    if (aviso && ok) break
    const linha = ok ? await medir(m) : { marca: m.marca, aliases: m.aliases || [], gates: {} }
    linha.veredito = decidir(linha, { categoria, controleOk: ok, controleAviso: !!avisoEm(g.ml?.erro) })
    resultados.push(linha)
    log(`${i + 1}/${marcas.length} ${m.marca}: ${linha.veredito.selo}`)
    aviso = aviso || avisoEm(linha.gates.ml?.erro)
  }
  return { controle: { ...linhaControle, ok }, resultados, ...(aviso ? { aviso } : {}) }
}

export function tabela({ controle, resultados }) {
  const linhas = [`controle ${controle.marca}: ${controle.ok ? 'ok' : 'FALHOU'}`]
  if (!controle.ok) {
    for (const [nome, g] of Object.entries(controle.gates)) {
      if (g.erro) linhas.push(`    ${nome}: ${g.erro}`)
    }
    if (controle.gates.ml && controle.gates.ml.veredito === 'AUSENTE') {
      linhas.push('    a marca de controle nao apareceu no Mercado Livre: confira se ela ainda vende, ou troque com --controle "Outra Marca"')
    }
  }
  for (const r of resultados) {
    const g = r.gates
    const partes = [`ML:${g.ml?.veredito || '-'}`]
    if (g.dossie) partes.push(`dossies:${g.dossie.confirmados ?? '?'}`)
    if (g.notificacao) partes.push(`notificados:${g.notificacao.notificadosAtivos ?? '?'}`)
    linhas.push(`${r.marca.padEnd(22)} ${partes.join(' ')} => ${r.veredito.selo}`)
    for (const m of r.veredito.motivos) linhas.push(`    ${m}`)
    for (const v of r.veredito.vetados) linhas.push(`    vetado: ${v}`)
    if (r.veredito.rota) linhas.push(`    rota: ${r.veredito.rota}`)
  }
  return linhas.join('\n')
}

// Compara os caminhos reais: chamado por junção ou link (a ponte .agents/skills), o argv vem
// com o atalho e o import.meta.url já resolvido, e a comparação crua dava falso calado.
function chamadoDireto() {
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]) } catch { return false }
}

const ehCli = chamadoDireto()
if (ehCli) {
  let a
  try {
    a = argumentos(process.argv.slice(2))
  } catch (e) {
    console.error(e.message)
    process.exit(2)
  }
  let browser = null
  let salvos = null
  try {
    let medirML
    if (a.deSalvos) {
      const lista = listarSalvos(pastaDosSalvos(a.deSalvos))
      const faltam = buscasQueFaltam(lista, a.controle, a.marcas)
      if (faltam.length) throw new Error([`modo assistido: faltam ${faltam.length} busca(s) salva(s), nada foi medido. Abra cada uma no seu Chrome, espere os anuncios aparecerem, salve com Ctrl+S (Pagina da Web, completa) na pasta dos salvos com o nome indicado e rode de novo:`, ...faltam.map(f => `  ${f.url}  ->  ${f.nome}`)].join('\n'))
      salvos = await abrirLeitorDeSalvos()
      salvos.abrir = abrirDoSalvo(salvos.page, lista)
      medirML = (marca, aliases) => presencaNoSalvo(salvos.page, marca, aliases, salvos.abrir)
    }
    // a ANVISA (site do governo, sem login) abre no Chrome de leitura; o Mercado Livre tambem, fora do modo assistido
    const precisaChrome = !a.deSalvos || gatesDaCategoria(a.categoria).dossie
    if (precisaChrome) browser = await conectarLeitura()
    const ctx = browser ? browser.contexts()[0] || (await browser.newContext()) : null
    // Aba em segundo plano o Chrome freia, e a verificacao anti-robo da ANVISA nao roda nela
    // (medido em 2026-09-29: 4 minutos sem token atras, 2 s na frente). Cada consulta traz a
    // propria aba pra frente antes de rodar.
    if (!medirML) {
      const paginaML = await ctx.newPage()
      medirML = async (marca, aliases) => {
        await paginaML.bringToFront()
        return presencaNoML(paginaML, marca, aliases)
      }
    }
    let consultar = null
    if (gatesDaCategoria(a.categoria).dossie) {
      const paginaAnvisa = await ctx.newPage()
      await paginaAnvisa.bringToFront()
      await paginaAnvisa.goto(PAGINA, { waitUntil: 'domcontentloaded', timeout: 60_000 })
      await paginaAnvisa.waitForTimeout(8000)
      consultar = criarConsulta({
        avaliar: async args => {
          await paginaAnvisa.bringToFront()
          return paginaAnvisa.evaluate(naPagina, args)
        },
        log: m => console.error(m),
      })
    }
    const r = await rodarGate({
      ...a,
      medirML,
      consultar,
      log: m => console.error(m),
    })
    const saida = caminhoLivre(join(RAIZ, 'dados', 'gate-marca'), nomeDoArquivo(a.nome, a.categoria, a.data))
    gravarJson(saida, { categoria: a.categoria, data: a.data, controle: r.controle, resultados: r.resultados })
    console.log(tabela(r))
    console.log(`\nsalvo em ${saida}`)
    // barrado ou logado: a rodada parou (rodarGate); o que mediu fica gravado e o recado sai inteiro
    if (r.aviso) {
      if (r.controle.ok) console.log(`${r.resultados.length} de ${a.marcas.length} marcas medidas antes de parar`)
      throw new Error(`a leitura parou: ${r.aviso}`)
    }
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  } finally {
    if (browser) await browser.close().catch(() => {})
    if (salvos) {
      for (const l of recadoDosSalvos(salvos.abrir)) console.log(l)
      await salvos.fechar().catch(() => {})
    }
  }
}
