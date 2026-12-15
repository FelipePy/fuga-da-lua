// Banco de perguntas de meio ambiente.
// level: 1 = fácil, 2 = médio.  answer = posição da resposta certa (0, 1 ou 2).
// Para acrescentar: copie uma linha e mude o texto. As alternativas são embaralhadas no jogo.

module.exports = [
  // ---------- fáceis ----------
  { level: 1, q: '🥫 Em qual lixeira vai a latinha de refrigerante?', options: ['🟡 Amarela (metal)', '🔵 Azul (papel)', '🟢 Verde (vidro)'], answer: 0 },
  { level: 1, q: '📰 Em qual lixeira vai o jornal velho?', options: ['🔵 Azul (papel)', '🔴 Vermelha (plástico)', '🟡 Amarela (metal)'], answer: 0 },
  { level: 1, q: '🍾 Em qual lixeira vai a garrafa de vidro?', options: ['🟢 Verde (vidro)', '🟡 Amarela (metal)', '🔵 Azul (papel)'], answer: 0 },
  { level: 1, q: '🧴 Em qual lixeira vai a garrafa PET?', options: ['🔴 Vermelha (plástico)', '🟢 Verde (vidro)', '🔵 Azul (papel)'], answer: 0 },
  { level: 1, q: '🚿 Qual é o jeito certo de economizar água no banho?', options: ['Banho rápido e fechar o chuveiro ao se ensaboar', 'Deixar o chuveiro aberto o tempo todo', 'Tomar três banhos por dia'], answer: 0 },
  { level: 1, q: '🪥 Enquanto escova os dentes, a torneira deve ficar...', options: ['Fechada', 'Aberta', 'Pingando'], answer: 0 },
  { level: 1, q: '💡 Saiu do quarto e ninguém ficou lá. O que fazer com a luz?', options: ['Apagar', 'Deixar acesa', 'Acender mais uma'], answer: 0 },
  { level: 1, q: '🌳 O que as árvores soltam no ar e que a gente precisa para respirar?', options: ['Oxigênio', 'Fumaça', 'Poeira'], answer: 0 },
  { level: 1, q: '🍌 Casca de banana e restos de fruta podem virar...', options: ['Adubo (compostagem)', 'Plástico', 'Vidro'], answer: 0 },
  { level: 1, q: '🛍️ Para ir ao mercado, o melhor é levar...', options: ['Uma sacola retornável', 'Muitas sacolinhas de plástico novas', 'Nada, e pedir caixas de isopor'], answer: 0 },
  { level: 1, q: '🐢 O que acontece quando jogamos plástico no mar?', options: ['Animais como tartarugas podem comer e passar mal', 'Vira comida de peixe saudável', 'Some na hora'], answer: 0 },
  { level: 1, q: '♻️ O que quer dizer "reciclar"?', options: ['Transformar o lixo em coisa nova', 'Jogar tudo no rio', 'Queimar o lixo no quintal'], answer: 0 },
  { level: 1, q: '🚲 Qual destes meios de transporte não solta fumaça?', options: ['Bicicleta', 'Carro a gasolina', 'Caminhão a diesel'], answer: 0 },
  { level: 1, q: '🔋 Onde devemos jogar pilhas e baterias usadas?', options: ['Em pontos de coleta especiais', 'No lixo comum', 'Na terra do jardim'], answer: 0 },
  { level: 1, q: '🌍 Qual é o nome do planeta onde a gente mora?', options: ['Terra', 'Marte', 'Lua'], answer: 0 },
  { level: 1, q: '🗑️ Achou um papel de bala no chão da escola. O que fazer?', options: ['Pegar e jogar na lixeira', 'Chutar para longe', 'Deixar lá'], answer: 0 },
  { level: 1, q: '🐝 Por que as abelhas são importantes?', options: ['Ajudam as plantas a dar frutos (polinização)', 'Comem lixo', 'Fazem chover'], answer: 0 },
  { level: 1, q: '🌧️ Uma boa ideia para economizar água é...', options: ['Guardar água da chuva para regar plantas', 'Lavar a calçada com mangueira', 'Deixar a torneira pingando'], answer: 0 },
  { level: 1, q: '🥤 Qual destas atitudes gera MENOS lixo?', options: ['Usar uma garrafinha que dá para encher de novo', 'Comprar um copo descartável toda hora', 'Usar canudinho de plástico sempre'], answer: 0 },
  { level: 1, q: '📄 Usar os dois lados da folha de papel ajuda a...', options: ['Cortar menos árvores', 'Gastar mais lápis', 'Sujar o rio'], answer: 0 },

  // ---------- médios ----------
  { level: 2, q: '⏳ Quanto tempo uma garrafa de plástico pode levar para se decompor na natureza?', options: ['Mais de 400 anos', 'Uma semana', 'Um mês'], answer: 0 },
  { level: 2, q: '🛰️ O que é "lixo espacial"?', options: ['Pedaços de foguetes e satélites velhos que ficam girando em volta da Terra', 'Estrelas cadentes', 'Nuvens bem altas'], answer: 0 },
  { level: 2, q: '☀️ Qual destas fontes de energia é renovável?', options: ['Energia solar', 'Petróleo', 'Carvão mineral'], answer: 0 },
  { level: 2, q: '🌡️ O aumento de gases como o gás carbônico no ar provoca...', options: ['O aquecimento do planeta', 'Mais neve no Brasil todo', 'A Lua ficar maior'], answer: 0 },
  { level: 2, q: '🌳 Qual destes biomas fica no Brasil e tem a maior floresta tropical do mundo?', options: ['Amazônia', 'Deserto do Saara', 'Tundra'], answer: 0 },
  { level: 2, q: '💧 Qual é a principal fonte de água doce que bebemos?', options: ['Rios, lagos e água debaixo da terra', 'A água do mar sem tratamento', 'A água da piscina'], answer: 0 },
  { level: 2, q: '🛰️ O CPTEC/INPE, em Cachoeira Paulista, usa satélites para...', options: ['Prever o tempo e acompanhar o clima', 'Fazer televisão', 'Pescar no mar'], answer: 0 },
  { level: 2, q: '🔥 Por que as queimadas fazem mal?', options: ['Destroem a casa dos animais e poluem o ar', 'Deixam a terra mais fértil para sempre', 'Fazem chover mais'], answer: 0 },
  { level: 2, q: '🧃 A caixinha de suco (longa vida) é feita de...', options: ['Papel, plástico e alumínio juntos', 'Só vidro', 'Só madeira'], answer: 0 },
  { level: 2, q: '♻️ Os 3 "Rs" da sustentabilidade são...', options: ['Reduzir, Reutilizar e Reciclar', 'Rir, Rolar e Rodar', 'Rasgar, Riscar e Recortar'], answer: 0 },
  { level: 2, q: '🌕 A Lua tem gravidade mais fraca que a da Terra. Por isso, lá a gente...', options: ['Pula muito mais alto', 'Fica mais pesado', 'Não consegue pular'], answer: 0 },
  { level: 2, q: '🍃 O que é compostagem?', options: ['Transformar restos de comida e folhas em adubo', 'Queimar plástico', 'Enterrar pilhas'], answer: 0 },
  { level: 2, q: '🛢️ Óleo de cozinha usado deve ser...', options: ['Guardado em garrafa e levado para a coleta (vira sabão)', 'Jogado na pia', 'Jogado no vaso sanitário'], answer: 0 },
  { level: 2, q: '🐟 Esgoto jogado sem tratamento no rio causa...', options: ['Morte de peixes e doenças', 'Água mais limpa', 'Mais peixes'], answer: 0 },
  { level: 2, q: '🌬️ Qual energia usa o vento para gerar eletricidade?', options: ['Eólica', 'Nuclear', 'Térmica a carvão'], answer: 0 },
  { level: 2, q: '📱 Celular e computador velhos são "lixo eletrônico". O certo é...', options: ['Levar a um ponto de coleta de eletrônicos', 'Jogar no rio', 'Jogar no lixo da cozinha'], answer: 0 },
  { level: 2, q: '🌱 O que as plantas usam para fazer seu alimento (fotossíntese)?', options: ['Luz do sol, água e gás carbônico', 'Plástico e areia', 'Só sombra'], answer: 0 },
  { level: 2, q: '🦜 Quando uma floresta é derrubada, os animais que moram nela...', options: ['Perdem sua casa e podem desaparecer', 'Ficam mais felizes', 'Viram plantas'], answer: 0 },
  { level: 2, q: '🚌 Por que andar de ônibus polui menos do que cada pessoa ir de carro?', options: ['Um ônibus leva muitas pessoas de uma vez', 'Ônibus não tem motor', 'Ônibus anda devagar'], answer: 0 },
  { level: 2, q: '🧊 O derretimento das geleiras faz o nível do mar...', options: ['Subir', 'Descer', 'Ficar igual sempre'], answer: 0 },
];
