// Teto do carrossel por rede, numa tabela so: o slides.mjs, o plano da /publicar-social e o texto da
// /carrossel leem daqui (5.103, D3). O publicador so conhece Instagram, TikTok e YouTube; o YouTube
// nao recebe carrossel. Fontes (conferidas em 2026-12-16): Instagram ate 20 imagens e videos misturados
// (doc oficial da Meta e Buffer); TikTok foto ate 10 pelo Buffer, e pelo menos 4 (medido em uso real).
export const TETO_CARROSSEL = { instagram: 20, tiktok: 10 }
export const MIN_SLIDES_TIKTOK = 4
// o maior teto: acima dele nenhuma rede leva o carrossel
export const TETO_MAIOR = Math.max(...Object.values(TETO_CARROSSEL))
// slide em video (slide-NN.mp4), so no Instagram: ate 60 s, o lado seguro de fonte secundaria
export const VIDEO_SLIDE_MAX_S = 60
