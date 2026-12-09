// Casca do Chrome dedicado: a lib mora no nucleo (.claude/skills/conectar/scripts/lib/navegador.mjs)
// e esta casca fica enquanto houver script do pacote importando daqui. Daqui saem so o Playwright
// deste pacote e o nome da skill nas mensagens.
export { FAIXA, SENTINELA, AVISO, perfilDedicado, perfilLeitura, portaDoProjeto, candidatosDeChrome, acharChrome, argumentosDoChrome, guidDaPorta, portaLivre, esperarPorta, pidDoChrome, conferirPerfil, abrirChrome, sessaoCaiu, paginaPedeLogin, sessaoDaPagina, SINAL_LOGIN, MARCA_VISITANTE, paginaDeVisitante, paginaSemTopo, irNaLeitura, PAUSA_LEITURA, RELIGAR, religar, SAIDA, apontarDownload, comandoCdp, desminimizar, fecharChrome, opcoesDeAbrir, FECHAR_CHROME, avisosDeAbrir, processoVivo, FOLGA_SEM_PID_MS, saidaNoProjeto, baixarNaSaida, TRAVA_DOWNLOAD } from '../../../conectar/scripts/lib/navegador.mjs'
import { conectar as conectarNucleo, conectarLeitura as conectarLeituraNucleo } from '../../../conectar/scripts/lib/navegador.mjs'

// O Playwright vem do node_modules desta skill (npm install --prefix .claude/skills/mercado-livre).
export function conectar(opcoes = {}) { return conectarNucleo({ carregar: () => import('playwright'), skill: 'mercado-livre', ...opcoes }) }
// O Chrome de leitura (5.96), sem login: abre sozinho se estiver fechado.
export function conectarLeitura(opcoes = {}) { return conectarLeituraNucleo({ carregar: () => import('playwright'), skill: 'mercado-livre', ...opcoes }) }
