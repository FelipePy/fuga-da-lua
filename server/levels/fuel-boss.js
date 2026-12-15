// FASE 2: O Tanque de Combustível
// Um trecho de plataforma até a arena, onde o Capitão Crateron guarda o combustível.
// Mesma legenda da fase 1 (veja moon-escape.js), mais:
//   B  Capitão Crateron (chefão)      K  tanque de combustível (enfeite no fundo da arena)

const CHUNK_W = 40;

const chunks = [
  // ---------- 1. Chegada ----------
  [
    '', '', '', '', '', '', '', '', '', '', '', '', '', '',
    '                        T',
    '            T         -----',
    '          -----                    d',
    '',
    '  P  P  P          c             p',
    '##############    ######################',
    '##############    ######################',
    '##############    ######################',
  ],
  // ---------- 2. Campo de crateras ----------
  [
    '', '', '', '', '', '', '', '', '', '', '', '',
    '            d',
    '',
    '',
    '       T         T',
    '      ----      ----',
    '',
    '             c            F     p   T',
    '#####      #####      ##################',
    '#####      #####      ##################',
    '#####      #####      ##################',
  ],
  // ---------- 3. Arena do chefão ----------
  [
    '', '', '', '', '', '', '', '', '', '', '', '',
    '                -------',
    '',
    '',
    '      ------                ------',
    '',
    '',
    ' F                            B      K',
    '########################################',
    '########################################',
    '########################################',
  ],
];

function build() {
  const rows = [];
  for (let y = 0; y < 22; y++) rows.push(chunks.map((c) => (c[y] || '').padEnd(CHUNK_W, ' ').slice(0, CHUNK_W)).join(''));
  return rows;
}

module.exports = {
  id: 'fuel-boss',
  title: 'O Tanque de Combustível',
  goal: 'boss',
  rows: build(),
  chunks,
  CHUNK_W,
};
