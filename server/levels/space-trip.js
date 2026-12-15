// FASE 3: Viagem pelo Espaço
// Não é plataforma: cada um pilota sua nave numa tela que anda sozinha rumo à Terra.
// Meteoros, asteroides e lixo espacial aparecem pela direita (sorteados pelo servidor).

const LENGTH = 11000; // distância total (pixels) ~ 90 segundos de viagem
const COLS = Math.ceil(LENGTH / 32) + 40;

const rows = Array.from({ length: 22 }, (_, y) => (y === 7 ? '    P' : '').padEnd(COLS, ' '));

module.exports = {
  id: 'space-trip',
  title: 'Viagem pelo Espaço',
  type: 'space',
  goal: 'distance',
  length: LENGTH,
  speed: 120,          // velocidade da tela (pixels por segundo)
  view: { w: 900, h: 480 }, // área de jogo visível
  rows,
  victoryTitle: 'Vocês atravessaram o espaço e estão chegando na Terra! 🌍🚀',
};
