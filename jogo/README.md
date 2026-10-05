# Duelo dos Parças

Jogo de cartas 3D no navegador. Cada jogador monta um time de 3 cartas com fotos dos amigos, invoca um por vez na arena e luta 1x1 por turnos com raios, meteoros, tsunamis e afins.

HTML, CSS e JavaScript puros, sem build. O 3D usa [Three.js](https://threejs.org) via CDN (precisa de internet).

## Como rodar

Precisa do [Node.js](https://nodejs.org) 18 ou mais novo. Não há dependências para instalar.

```bash
cd JogosCartaWeb/jogo
npm start          # só no seu PC e na sua rede
npm run online     # também gera um link público para os amigos
```

Abra <http://localhost:8765/jogo/>. Abrir o `index.html` direto do disco não funciona, porque o navegador bloqueia texturas vindas de `file://`.

## X1 online

1. Rode `npm run online`. O terminal mostra um link `https://….trycloudflare.com/jogo/`. O link público usa o [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/), que precisa estar instalado.
2. No jogo, clique em **🌍 X1 online**, coloque seu nome e clique em **Criar sala**.
3. Mande o link da sala pro amigo. Ele abre no navegador, coloca o nome e entra; nada é instalado.
4. Cada um monta o time e equipa os itens, e a luta começa. No fim, os dois clicam em **Revanche** para jogar de novo.

O seu PC é o servidor. Se fechar o terminal, a sala cai. O link muda cada vez que você roda `npm run online`.

Os dois navegadores rodam a mesma luta com a mesma semente aleatória, e só as escolhas de cada jogador passam pelo servidor. Por isso as duas telas mostram exatamente o mesmo duelo.

Quem tiver o link público consegue abrir o jogo e as fotos de `Photos/`. O servidor só entrega as pastas `jogo/` e `Photos/`, nada mais do seu PC.

Amigo na mesma rede Wi-Fi não precisa do link público: use o endereço "Na sua rede" que o terminal mostra.

## Como jogar

1. Escolha **Jogar contra a CPU** ou **2 jogadores (mesmo PC)**.
2. Monte o time: clique em 3 cartas (o número mostra a ordem).
3. Equipe os itens: até 6 por personagem, sem repetir o mesmo item. São 30 no total: 10 de ataque, 10 de defesa e 10 de assistência. Os ícones aparecem na carta e no painel da batalha. O jogo lembra o último equipamento de cada personagem.
4. Escolha qual carta invocar. Ela voa até o círculo e o lutador 3D aparece.
5. Na sua vez, escolha um poder (ou aperte 1–4), um combo em dupla ou troque de carta. Cada turno dá +2 de energia (✦); o ataque básico é grátis e devolve +1.
6. Quando um lutador cai, o dono invoca o próximo. Vence quem derrubar as 3 cartas do outro.

**Vantagem de elemento** (+25% de dano): ⚡ Raio › 🌊 Água › 🔥 Fogo › 🌌 Cósmico › 🪨 Terra › 🌑 Sombra › ⚡ Raio. 👑 Realeza fica fora da roda: não tem vantagem nem fraqueza.

**Golpes supremos** (borda brilhante) têm *cut-in* de anime, câmera cinematográfica e arremessam o inimigo longe.

| Carta | Elemento | Supremo |
|---|---|---|
| Daniel · Arquiteto do Código | Cósmico | Deploy de Sexta: meteoro gigante (20% de chance de cair nele mesmo) |
| Thiago · Senhor dos Fios | Raio | Tempestade de Poste: 4 postes brotam do chão e a fiação vira um apocalipse |
| Medeiros · Viajante do Crachá | Fogo | Chuva de Meteoros: 6 meteoros, o último do tamanho da arena |
| Aoki · Árvore Azul | Água | Tsunami Azul: uma onda varre a arena |
| Paulo · O Executivo | Terra | Buzinaço: o carro vem voando. Buzinando. |
| Entidade ATM · Ser Cósmico do SVCompras 6 | Cósmico | Fechamento de Mês: portal do ERP, janela de erro do EnumCódigoTipo, redemoinho de notas fiscais e um raio que rouba 3✦ |
| Lord V · Rei das Sombras | Sombra | Coroa do Abismo: mãos de sombra prendem o inimigo, uma coroa gigante esmaga e ele recupera metade do dano |
| Floquinho · Rei do Mundo | Realeza (sem fraqueza) | Rei do Mundo: o planeta de coroa cai no inimigo, com chuva de ossos dourados. Passiva: esquiva e regeneração |
| Altieres · Mestre dos Galaxys | Raio | Atualização Forçada: um Galaxy Fold gigante se abre, instala a atualização à força e despeja uma chuva de celulares |
| Lucas · Skatista das Rochas | Terra | Mega Rampa: uma rampa de pedra brota do chão, ele sobe de skate, dá um 900 no ar e cai em cima do inimigo |
| Tuba · Inimigo do Floco | Caçador | Fim do Reinado: um tubarão gigante salta do chão e abocanha o inimigo. Único capaz de derrubar o Floquinho (3,5× de dano, nunca erra e cauteriza, sem cura por 3 turnos), mas fraco contra todos os outros |
| John Doe · O Noob Lendário | Cósmico → Sombra | Arremesso Lunar: voa até a Lua, arranca ela do céu e joga no inimigo, depois se cura e ganha escudo. Começa com pouca vida e, ao ser derrotado, renasce como **John Doe Corrompido** (fase 2) com a vida cheia |

**Combos em dupla** (🤝): cada personagem faz combo com dois outros. Se o parceiro ainda estiver vivo no seu time (na mão), aparece um botão de combo junto com os poderes. Custa 7✦: o parceiro entra na arena, os dois atacam juntos e ele volta pro banco. O verso de cada carta mostra com quem ela combina, e a montagem do time avisa quais combos você formou.

| Dupla | Combo |
|---|---|
| Daniel + Entidade ATM | Deploy no SVCompras: o portal do ERP se abre e o meteoro do deploy de sexta cai por ele |
| Entidade ATM + Paulo | Auditoria do SVCompras: reunião sem pauta e multas do ERP caindo do céu (60% de atordoar) |
| Paulo + Medeiros | Crachá Executivo: o crachá gigante prende o inimigo e o carro passa buzinando por cima (queima) |
| Medeiros + Lucas | Chuva de Pedras Flamejantes: meteoros de fogo e, no final, a pedra gigante (queima) |
| Lucas + Aoki | Cachoeira Furiosa: jato d'água e um tsunami carregando pedras |
| Aoki + Thiago | Água e Eletricidade: encharca o inimigo e desce três raios (50% de atordoar) |
| Thiago + Altieres | Carregador no Poste: choque do poste, chuva de celulares e +3✦ |
| Altieres + Daniel | App em Produção: Note 7 explodindo e o meteoro do deploy logo atrás (queima) |
| Lord V + Floquinho | Os Dois Reis: mãos de sombra prendem e o planeta coroado cai em cima (recupera 40% do dano) |
| Floquinho + Tuba | Inimigos Íntimos: os rivais brigam numa nuvem de poeira e o inimigo apanha no meio |
| Tuba + John Doe | Brinquedos Vivos: o John Doe arremessa o Tuba, ele morde e depois vêm os 100 socos |
| John Doe + Lord V | Controle na Mão: o Lord V digita o código secreto e o John Doe solta o Kamekamehooooo |

**Arenas:** cada partida sorteia uma: Arena Cósmica, Escritório do SVCompras, Cachoeira do Lucas, Trono do Floquinho ou Quarto Gamer do Lord V. No X1 online, os dois jogadores veem a mesma.

**Replay:** quando o último lutador cai, o golpe final se repete em câmera lenta, com faixas de cinema. Dá pra pular.

## Itens

| Ataque | Defesa | Assistência |
|---|---|---|
| ⌨️ +3 ATK | 🧥 +25 de vida | 💧 +6 de vida por turno |
| 🥤 +15% de dano | ⛑️ +4 DEF | 🔋 +3✦ ao entrar em campo |
| 🎲 +15% de crítico | 🦺 −15% de dano recebido | 📶 +1✦ por turno |
| 🔨 Crítico causa ×2 | 🍳 Entra com escudo | 🩹 Curas +50% |
| 🪞 20% de chance de dano em dobro | 🌵 Devolve 25% do dano | 🏷️ Poderes custam 1✦ a menos |
| ☕ 1º ataque causa dano em dobro | 👟 15% de esquiva | 🧿 Vantagem de elemento mais forte |
| 🧛 Rouba 20% do dano como vida | 🐈 Sobrevive a 1 golpe fatal | 🍀 +20% de atordoar/queimar |
| 🥊 Ataque básico +60% | 🧬 Imune a atordoamento | 🔥 25% de chance de queimar |
| 🔍 +40% em quem tem pouca vida | 🧯 Imune a queimadura | 🪱 +3 de vida por golpe acertado |
| 💥 Golpe supremo +30% | 💾 +45 de vida, −10% de dano | 📜 Ao cair: +4✦ e escudo pro próximo |

Os itens ficam em `js/items.js`. Para criar um novo, copie uma entrada e combine os `mods` documentados no topo do arquivo.

## Adicionar um amigo

1. Coloque a foto em `Photos/`. Sem foto? Desenhe o retrato por código em `js/art.js` e use `art` em vez de `photo` (como a Entidade ATM).
2. Em `js/data.js`, copie uma entrada de `CHARACTERS` e ajuste:
   - `face`: onde está o rosto na foto (`cx`/`cy` = centro, `size` = largura do recorte, tudo de 0 a 1);
   - `look`: o boneco 3D (corpo, pele, cabelo, barba, roupa e acessórios; as opções estão no topo do arquivo);
   - `abilities`: os poderes. Os efeitos disponíveis (`vfx`) estão em `Arena.play`, em `js/arena.js`.

## Estrutura

- `js/data.js`: cartas, elementos, poderes e regras.
- `js/items.js`: os 30 itens e como os efeitos se somam.
- `js/fighter.js`: o boneco 3D (corpo chibi, rosto da foto, cabelo, roupas, acessórios, animações).
- `js/arena.js`: câmera, partículas e todos os poderes.
- `js/themes.js`: as arenas temáticas (céu, piso, luz e cenário).
- `js/game.js`: turnos, dano, IA da CPU e interface.
- `js/net.js`: conexão do X1 online e o sorteio com semente compartilhada.
- `server.js`: servidor (arquivos, salas e túnel público).
- `js/sfx.js`: sons sintetizados com Web Audio (nenhum arquivo de áudio).
- `js/util.js`: tweens e texturas de canvas.

O efeito holográfico das cartas (borda cônica, foil e brilho que seguem o mouse) vem do cartão do portfólio do Daniel.

Para testar poderes isolados, abra com `?debug` e use `duelo.arena` no console.
