# Fuga da Lua: projeto (versão 1, "Fuga do Navio Pirata Lunar")

## História completa (o jogo todo, construído em partes)
Fomos sequestrados por piratas da lua. Fugimos do navio, coletamos lixo espacial entre as fases
(respondendo perguntas de meio ambiente; errou, o lixo muda de lugar), vencemos um chefão para pegar
combustível, construímos o foguete com o lixo, atravessamos o espaço desviando de meteoros, lixo espacial
e asteroides, derrotamos o chefão final, pousamos no CPTEC, achamos o caminho de casa em Cachoeira
(com a habilidade de gravidade zero) e levamos o foguete para a reciclagem.

## Decisões
- Primeira versão hoje: só a fase de plataforma "Fuga do Navio Pirata Lunar". Chefões, fase da nave,
  construção do foguete, Terra e reciclagem ficam para depois.
- Cada criança vê o jogo no próprio aparelho (câmera seguindo seu astronauta). O telão mostra o grupo.
- Visual desenhado pelo código (canvas), trocável depois.
- Pergunta aparece só para quem tocou o lixo; o resto do time continua jogando.
- Idades misturadas: perguntas fáceis e médias, 3 alternativas, com emoji; host escolhe a dificuldade.
- Abordagem A: cada aparelho simula o próprio astronauta (resposta imediata) e envia a posição 20x/s;
  o servidor cuida do mundo compartilhado (monstros, tiros, lixo, perguntas, vida, checkpoints, saída).

## Jogabilidade
- Gravidade lunar: pulo de ~5 blocos, queda lenta. PC: A/D andar, W/espaço pular, clique = laser
  na direção do mouse, botão direito/Q = habilidade. Celular deitado: ◀ ▶ à esquerda; Pular, Laser
  (mira automática) e Habilidade à direita, semitransparentes.
- Skins: cor do traje + enfeite do capacete. Habilidades: Jato (impulso no ar), Escudo (protege quem
  está perto), Congelar (paralisa monstros em volta), cada uma com recarga.
- Monstros: rastejante lunar (anda), drone pirata (voa em onda), pirata lunar (anda e joga pedras).
- Vida: cada jogador tem N corações (regra). Cada coração perdido tira 1 da vida do grupo.
  Sem corações: 5 s fora e renasce na última bandeira. Vida do grupo zerada: todos voltam à última
  bandeira e a vida do grupo enche de novo (lixo coletado não se perde). Cair numa cratera = 1 dano
  e volta à bandeira.
- Lixo: encostou, abre pergunta só no seu aparelho (fica protegido enquanto responde). Acertou: +1 lixo
  do grupo e pontos. Errou: o lixo reaparece em outro lugar, longe dali.
- Final: ao primeiro astronauta entrar na cápsula, começam 30 s; vitória quando todos entram ou o tempo acaba.

## Arquitetura
- `shared/physics.js` (Node + navegador): leitura do mapa, gravidade, colisão com blocos.
- `server/levels/moon-escape.js`: mapa em texto. `server/questions.js`: banco de perguntas.
- `server/game.js`: o mundo da fase (monstros, tiros, lixo, perguntas, vida, bandeiras, cápsula).
- `room.js`/`index.js`: os mesmos de antes, com dados extras no "entrar" (skin/habilidade) e envio privado.
- Navegador: `game/input.js`, `game/render.js`, `game/engine.js`; telão reusa `render.js`.
- Mensagens: aparelho → `input` {pos | shoot | ability | touchTrash | answer | spawnme};
  servidor → todos `world` (20x/s); servidor → um jogador `g` (pergunta, resultado, teleporte, dano).

## Testes
Física (altura do pulo, colisão, plataforma de mão única), mapa (linhas do mesmo tamanho, itens sobre o
chão), perguntas (acerto conta, erro move o lixo), vida (renascer, grupo zerado), e o teste de ponta a ponta.
