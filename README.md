# Fuga da Lua 🌕

Jogo de plataforma **em equipe** para a criançada: fomos sequestrados pelos piratas da lua e precisamos voltar para a Terra!
O computador do host controla tudo (começar, pausar, regras) e **todo mundo joga pelo navegador**: celular, tablet ou computador.
Nos aparelhos dos jogadores não precisa instalar nada.

## Baixar e jogar (no computador que vai ser o host)

1. Instale o **Node.js** (versão LTS): https://nodejs.org
2. Baixe o jogo: botão verde **Code → Download ZIP** aqui no GitHub (e descompacte), ou
   ```bash
   git clone https://github.com/FelipePy/fuga-da-lua.git
   ```
3. Inicie:
   - **Windows:** dois cliques em `iniciar.bat`
   - **Linux / Mac:** `./iniciar.sh` no terminal

Na primeira vez ele instala o que precisa sozinho (leva um minutinho). Depois aparece no terminal o link do **painel do host**,
o link para os jogadores e um **QR code**.

**Os jogadores podem usar celular, tablet OU computador**, todos ao mesmo tempo na mesma fase:
- 📱 **Celular/tablet:** aponta a câmera para o QR code (ou digita o link) e joga deitado, com botões na tela.
- 💻 **Computador:** abre o link no navegador e joga com **A/D** (andar), **W ou espaço** (pular), **S** (descer da plataforma),
  **clique** (laser na direção do mouse) e **botão direito ou Q** (habilidade).
- O próprio computador do host também pode jogar: é só abrir `http://localhost:3000` numa outra aba.

Os aparelhos precisam estar no **mesmo Wi-Fi** do computador do host (ou use o link público da Cloudflare, quando ele funcionar).

> No Windows, se aparecer o aviso do Firewall, clique em **Permitir acesso** (é o que deixa os outros aparelhos entrarem).

## Comandos (para quem for mexer no código)

```bash
npm install
npm start          # rede local + link público da Cloudflare (com QR code)
npm run local      # só rede local, sem Cloudflare
npm run dev        # só rede local, reinicia sozinho quando o código muda
npm test           # testes (física, mapa e uma partida simulada)
```

O terminal mostra:

| O quê | Endereço | Quem usa |
|---|---|---|
| 👑 Painel do host | `http://localhost:3000/host?key=XXXXXX` | Quem comanda o jogo |
| 📺 Telão | `http://localhost:3000/tela` | TV/projetor: mostra o QR code, o placar e o pódio |
| 📱 Jogadores | link da Cloudflare (`https://….trycloudflare.com`) ou `http://IP-local:3000` | A criançada |

- A **chave do host** muda toda vez que o servidor sobe. Para fixar: `HOST_KEY=minhachave npm start`.
- Abrindo `/host` **no próprio computador do servidor**, entra direto, sem chave.
- O **link da Cloudflare** funciona de qualquer rede (até 4G), mas muda a cada execução. Ele leva alguns segundos para aparecer.
- Outra porta: `PORT=4000 npm start`.

## O que o host consegue fazer

- ▶️ Começar (com contagem regressiva), ⏸️ pausar, ▶️ continuar, ⏹️ encerrar, 🔁 jogar de novo, ↩️ voltar ao lobby
- 🔒 Trancar a sala (ninguém novo entra)
- ✖ Tirar um jogador da sala
- ⚙️ Mudar as regras (duração, máximo de jogadores, entrar com o jogo rolando, contagem, + regras do próprio jogo)
- Ver os links e QR codes para os jogadores entrarem

Os jogadores que caem (celular apaga a tela, Wi-Fi oscila) **voltam automaticamente** com o mesmo nome e os mesmos pontos.

## O jogo: Fuga da Lua 🌕

Fomos sequestrados pelos piratas da lua e precisamos voltar para a Terra.

- **Fase 1: Fuga do Navio Pirata Lunar** (plataforma, termina na cápsula de fuga)
- **Fase 2: O Tanque de Combustível** (plataforma + arena do chefão **Capitão Crateron**, que joga pedras,
  pula soltando ondas de choque e chama drones; derrotado, solta o galão de combustível; quem pegar vence)

- **Fase 3: Viagem pelo Espaço** (o foguete é construído com o lixo reciclado; cada um pilota sua nave numa tela que anda
  sozinha rumo à Terra, desviando ou destruindo meteoros, asteroides e lixo espacial; o lixo brilhante ainda dá pergunta)
  Controles da nave: **WASD/setas** (ou o direcional do celular nas 4 direções), clique/⚡ atira, 🚀 Jato vira turbo.

O host pode escolher **"Começar na fase"** e a **"Força do chefão"** nas regras.
Plataforma em equipe com gravidade da lua, monstros lunares, bandeiras da Terra (checkpoints) e lixo espacial:
encostou no lixo, responde uma pergunta de meio ambiente; acertou, o lixo vai para o foguete; errou, ele foge para outro lugar.

- **Computador:** A/D andar · W ou espaço pular · S descer da plataforma · clique atira na direção do mouse · botão direito ou Q = habilidade
- **Celular (deitado):** ◀ ▶ andar · ⬆ pular · ⚡ laser com mira automática · botão da habilidade
- **Habilidades:** 🚀 Jato (impulso no ar) · 🛡️ Escudo (protege quem está perto) · ❄️ Congelar (paralisa monstros)
- **Vida:** cada coração perdido tira 1 da vida do grupo. Sem corações: 5 s fora e volta na bandeira. Vida do grupo zerada: todos voltam para a bandeira com vida cheia.
- **Fim da fase:** quando alguém entra na cápsula de fuga, o time tem 30 s para entrar também.

Próximas partes da história: chefão final, pouso no CPTEC, caminho para casa em Cachoeira (com gravidade zero) e a reciclagem. O projeto está em
`docs/superpowers/specs/2026-12-15-fuga-da-lua-design.md`.

## Onde mexer

```
server/
  levels/moon-escape.js  ← O MAPA da fase, desenhado com letras (legenda no topo do arquivo)
  questions.js           ← AS PERGUNTAS de meio ambiente (é só copiar uma linha e mudar)
  game.js                o mundo da fase: monstros, tiros, lixo, perguntas, vida, bandeiras, cápsula
  room.js                sala, estados, regras base, relógio
  network.js / index.js  rede local, Cloudflare, servidor
shared/physics.js        gravidade da lua, pulo e colisão (igual no servidor e nos aparelhos)
public/
  game/render.js         ← O VISUAL: astronautas, enfeites, monstros, rochas, navio (tudo desenhado com formas)
  game/engine.js         o jogo no aparelho: move o seu astronauta, câmera, HUD, pergunta
  game/input.js          teclado, mouse e botões de toque
  player.*, screen.*, host.*   telas do jogador, telão e host
```

Cada aparelho move o próprio astronauta na hora (sem esperar a internet) e manda a posição 20x por segundo;
o servidor cuida de tudo que é compartilhado e manda o mundo para todos.

## Rede local no WSL (Windows)

Rodando dentro do WSL, o IP que aparece (`172.x.x.x`) é interno do Windows e **os celulares não alcançam**. Opções:

1. **Usar o link da Cloudflare** (mais fácil).
2. Ativar a rede espelhada: no Windows, crie/edite `%UserProfile%\.wslconfig`:
   ```ini
   [wsl2]
   networkingMode=mirrored
   ```
   Rode `wsl --shutdown` e abra o WSL de novo. O IP real da sua rede (`192.168.x.x`) passa a aparecer. Pode ser preciso liberar a porta 3000 no Firewall do Windows (PowerShell como administrador):
   ```powershell
   New-NetFirewallRule -DisplayName "Jogo 3000" -Direction Inbound -LocalPort 3000 -Protocol TCP -Action Allow
   ```

## Problemas comuns

- **Link da Cloudflare dá erro 530 / "Origin DNS error"**: o servidor já testa o link antes de mostrar. Se ele não responder, pega outro sozinho (até 3 tentativas) e, se nenhum funcionar, avisa no terminal e segue só na rede local. Os links gratuitos `trycloudflare.com` não têm garantia de funcionamento.
- **O link da Cloudflare não aparece**: rode com `TUNNEL_DEBUG=1 npm start` para ver o log do cloudflared. A conexão usa HTTP/2 por padrão; para testar QUIC: `TUNNEL_PROTOCOL=quic npm start`.
- **Celular não abre o IP local**: confira se está no mesmo Wi-Fi (rede de visitantes costuma isolar aparelhos) e veja a seção do WSL acima.
