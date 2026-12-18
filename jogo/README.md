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

## Modos de jogo

| Modo | Onde | Como é |
| --- | --- | --- |
| 📖 Modo História | Sozinho | Campanha de cerca de 1 hora com qualquer carta como protagonista. Ver abaixo |
| X1 | CPU, mesmo PC ou online | 3 cartas contra 3 |
| 2x2 | Online | 8 cartas em campo, em duplas |
| 🗼 Torre | Sozinho | 7 andares seguidos com o mesmo time. Entre um e outro o time recupera só 25% da vida e você escolhe 1 de 3 bênçãos. Chegar ao topo garante um baú Épico, Lendário ou Mítico |
| 🎰 Draft caótico | CPU ou mesmo PC | O jogo mostra 3 cartas e você fica com 1, três vezes. Os itens e as 2 regras malucas da luta são sorteados |
| 🏆 Torneio | Mesmo PC ou online | Mata-mata de 4 ou 8. Vaga vazia vira bot. No online, quem não está lutando assiste ao vivo em 3D e manda emotes da plateia |
| ⚔️ Boss | Sozinho | As 3 cartas juntas contra um chefe |

A cada 4 rodadas cai uma **caixa misteriosa** no meio da arena. Abrir gasta a ação: pode ser cura, energia, escudo ou uma bomba.
Os golpes grandes deixam **cicatrizes** no chão (queimado, rachadura, cratera, vidro) que ficam até o fim da luta.

## Modo História: A Crônica da Coroa Quebrada

No menu, clique em **📖 Modo História** e escolha o protagonista: qualquer uma das 28 cartas. São 12 capítulos em 4 atos, mais 2 secretos, com cenas de diálogo entre as lutas (clique, Espaço ou Enter para avançar; **Pular cena** pula as falas, mas não as escolhas).

- **Lutas Turbo**: cada lado tem 65% da vida, começa com 4✦ e ganha +3✦ por turno. Nas lutas de chefe a vida do chefe não muda.
- **Protagonista dinâmico**: cada carta tem uma personalidade (ambiciosa, caótica, honrada, pragmática ou animal, que fala por tradução) e o texto muda com ela. Se o herói for alguém que seria chefe de um capítulo, quem aparece no lugar é a **Sombra de Obsidiana** dele.
- **Aliados**: em várias lutas um parceiro vai no banco para liberar combos em dupla. Nas lutas de chefe ele entra no time.
- **Eventos no meio da luta**: o Thiago derruba o poste no píer, o Paulo chama o carro, a Vovó Nita entra para limpar o dreno, a coroa do Lord V é roubada e outros.
- **Arenas novas**: Píer da Orla Neon, Cozinha Vulcânica & Ferro-Velho, Torre das Engrenagens Quebradas, Castelo de Obsidiana e A Adega Celestial.

**Selos de Rebelião.** Três escolhas da campanha abrem a rota secreta:

| Selo | Como conseguir |
| --- | --- |
| ✋ Recusa | Recusar o suborno do EconoGui (Capítulo 1) |
| 📜 Verdade | Aceitar o fio da Vovó Nita (Capítulo 4) e ouvir as últimas palavras do Honrado sem pular a cena (Capítulo 6) |
| ⏳ Tempo | Aceitar a Engrenagem da Madame Tique-Taque e vencer o John Doe Corrompido sem jogar cartas de cura (Capítulo 10) |

**Onyx, o Deus Insano** (Capítulo 12, 780 de vida). Recebe 15% menos dano. Ergue **Estandartes da Loucura** (+4 ATK cada): gaste a ação de uma carta em **🚩 Quebrar o estandarte** para tirar o bônus. Abaixo de 50% entra na fúria: duas ações por rodada e a Dança da Morte a cada 2 turnos, que enfraquece o time. Com 1 de vida ele foge para a Adega. Vencer dá o título **👑 Regicida** e um baú Lendário. Sem os três Selos a história termina no **Final A: O Trono Vazio**; dá para voltar a qualquer capítulo pela tela da campanha.

**Rota secreta.** Com os três Selos abrem o Capítulo 13 (um duelo de honra de 3 rodadas contra o Honrado, só com o golpe grátis e o supremo; ele dá ao time 15% de redução de dano) e o final contra o **Onyx Exaltado** (1250 de vida, duas ações por rodada, +4✦ por turno para o time):

- **Guarda**: recebe 30% menos dano até levar 3 golpes (ou 1 supremo) na mesma rodada. Aí a guarda quebra e ele fica vulnerável até o fim da rodada seguinte, recebendo 25% a mais.
- **Fase Celestial** (abaixo de 40%): fica invulnerável por 2 rodadas e os botões viram **Esquiva / Escudo / Cobertura / Rebobinar**. Se ninguém cair, vem o **Contra-Ataque Final**: ele perde a vez, fica vulnerável e o time ganha +4✦.

**Poderes de cinema.** Os golpes grandes do Onyx têm barras pretas, título na tela e várias tomadas de câmera. Ele dispara o **Olhar Aniquilador** (um laser que sai do elmo e varre o time), chama a **Tempestade Rubra** (dois raios em cada um) e, como especial, ergue o **Sol Negro**, que cai e explode em cima do time. O Exaltado tem o **Juízo das Mil Lâminas** (uma coroa de espadas gigantes sai de uma fenda no céu, e a última, colossal, cai no meio de todos), o **Raio Celestial** e a **Supernova Insana** (três estrelas que viram uma só). A arena também muda: na fúria o Onyx abre o **Reino Rubro** (céu rachado, um olho gigante e monolitos de obsidiana flutuando), e na fase Celestial o céu vira o **Cosmos Partido** (galáxia, planeta anelado e colunas de mármore).

O Final Verdadeiro dá o título **⚫ Sobrevivente do Celestial**, a variante **Obsidiana** para a carta que você usou e libera o Onyx Exaltado no modo **⚔️ Boss**. O progresso fica salvo no navegador.

O Onyx e o ParçaOS são criações deste jogo: o modelo 3D, os golpes e as falas foram feitos do zero.

## Posturas

Cada carta em campo tem uma postura, escolhida na **roda de posturas** do canto esquerdo, ao lado dos emotes: um círculo com uma fatia para cada postura. A primeira troca do turno é grátis, a segunda custa 1✦, e trocar não gasta a sua ação. Toda carta começa em ⚖️ Equilibrado.

| Postura | Efeito |
|---|---|
| ⚔️ Ataque | +20% de dano e +10% de crítico, mas recebe +15% |
| 🛡️ Defesa | −25% de dano recebido e +3 de DEF, mas causa −15%. Cada golpe bloqueado dá energia |
| 🪞 Reflexão | Devolve 25% do dano recebido, +1✦ por turno e por golpe sofrido (até 2) |
| ⚖️ Equilibrado | +8% de dano, −8% recebido, +5% de crítico e de esquiva, +1✦ a cada 2 turnos |

**A roda:** Ataque quebra Defesa (+25% e ignora a DEF), Defesa anula Reflexão, Reflexão pune Ataque (reflexo dobrado e rouba energia) e Equilibrado leva vantagem leve sobre Ataque e Reflexão. A borda de cada fatia mostra se ela ganha (verde), perde (vermelho) ou empata (cinza) com a postura do rival, e passar o mouse mostra o efeito no centro da roda e numa dica logo acima.

**Posturas especiais:** Leo-San, Astra, João, Tique, Floquinho, Tuba, John Doe, John Doe Corrompido, a Entidade ATM, o Kaio Zênite e o Ultimate Medeiros têm posturas próprias (fatias com borda dourada na roda). Depois de sair de uma, ela espera 2 turnos. Os chefões anunciam a postura num letreiro, a CPU e os bots também trocam, e no 2x2 cada carta tem a sua. O boneco 3D muda de pose e ganha um anel colorido no chão.

## Áudio

Toda a trilha e todos os efeitos são sintetizados na hora com Web Audio, sem nenhum arquivo de som.

- **Trilha dinâmica:** menu (92 BPM), duelo (118), clutch quando sobra só uma carta (142, entra no mesmo compasso), chefão (155, com versão glitch para o Bug e órgão celestial para o Exaltado) e Modo História (76, com um acorde na traição). As trocas fazem crossfade.
- **Efeitos:** som vem do lado de quem age, há eco nos golpes grandes, cada elemento tem a sua camada no impacto e o crítico tem subgrave. A música abaixa quando o narrador fala, e o replay do golpe final soa abafado.
- **Controles:** 🎵 liga e desliga a música e 🔊 os efeitos, cada um por conta própria. Segure o botão (ou clique com o botão direito) para ajustar o volume. O jogo lembra a escolha.

## Extras

- **Emotes:** 4 botões no canto esquerdo. O boneco faz a pose em 3D e, no online, o outro lado vê.
- **Rivalidades:** certas duplas trocam provocações em balões quando se encontram. As falas ficam em `js/rivals.js`.
- **Narração:** frases grandes nos momentos raros. O botão 🎙️ liga a voz em português do navegador.
- **Variantes:** 16 visuais alternativos que saem dos baús. Mudam roupa, acessório e moldura, nunca os números. Escolha a sua na tela de itens.
- **Modo foto:** na tela final, gire a câmera, escolha a pose, escreva a legenda e salve a imagem.
- **Criar carta:** foto, elemento, boneco 3D e 4 poderes da biblioteca. Fica salva só no seu navegador e vale nas lutas que não são online.
- **Hall da Fama:** vitórias, nocautes, tombos, maior dano e 16 títulos. O título escolhido aparece junto do seu nome no X1 e no torneio.
  O placar do grupo fica em `jogo/hall.json`, no PC de quem roda o servidor (fora do git). Para zerar, pare o servidor e apague o arquivo.

## 2x2 online

Sala para até 4 pessoas (lugar vazio vira bot). Cada um escolhe 2 cartas e as 8 lutam ao mesmo tempo, 4 contra 4.
A dupla se ajuda: curar e proteger aliados, passar energia, dar cobertura, levantar quem caiu, combos com as cartas
do parceiro e a Quebradeira Geral quando a Sintonia enche. Se alguém cair da conexão, um bot assume o lugar.

## Cartas de power-up e baús

São 60 cartas (dano, cura, defesa, energia e truques), com ilustração própria e cinco raridades. Elas chegam ao acaso
durante a luta, ficam no canto direito e não gastam a vez: dá para jogar 2 por turno.

Toda luta terminada dá um baú com 2 ou 3 cartas para a sua coleção, guardada no navegador (localStorage).
Antes da luta dá para levar até 2 delas na manga. Cartas míticas só saem de baú.

| Baú | Derrota | Vitória | Boss ou 2x2 | Topo da Torre |
| --- | --- | --- | --- | --- |
| Comum | 64% | 46% | 30% | 0% |
| Raro | 24% | 28% | 32% | 0% |
| Épico | 9% | 15% | 21% | 55% |
| Lendário | 2,5% | 8% | 12% | 35% |
| Mítico | 0,5% | 3% | 5% | 10% |

Arquivos: `js/duo.js` (2x2), `js/cards.js` (regras das cartas), `js/cardart.js` (desenhos e moldura), `js/chest.js` (baú e coleção).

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

1. Escolha **Jogar contra a CPU** ou um dos outros modos do menu.
2. Monte o time: clique em 3 cartas (o número mostra a ordem).
3. Equipe os itens: até 6 por personagem, sem repetir o mesmo item. São 46 no total, entre ataque, defesa e assistência. Os ícones aparecem na carta e no painel da batalha. O jogo lembra o último equipamento de cada personagem.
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
| João · Lenda das Diferenças Finitas ✨ | Lendário (sem fraqueza) | Espada Tridimensional: distorce o tempo e o espaço, corta o inimigo e chama um carro japonês que explode nele. Também tem Miguelagem (encolhe o inimigo e rouba ATK), Não Incomodar (cura e escudo) e Diferenças Finitas (régua gigante, dano em dobro em quem está com pouca vida) |
| Leo-San · Mestre da Garça 🐉 | Mítico (sem fraqueza) | Chute da Garça: sobe num pilar de pedra na pose da garça, uma garça de luz gigante surge atrás dele e os dois mergulham num chute que explode em penas. Também tem Tapão na Orelha (PÁÁÁ! e zumbido), Pisão no Pé (cai das nuvens no pé do inimigo) e Beliscão (três beliscões que deixam ardendo). É a carta mais forte do jogo |
| EconoGui · Economista dos Tritons | Água | Onda Gigante dos Tritons (especial provisório). Também tem A Maré Vai Subir (tridente e onda; o próximo golpe do adversário causa 35% menos), A Vitória Depende (15% hit kill, 20% dano enorme, 10% cura, 5% se machuca, 50% fica pensando) e É Só Imprimir Mais Dinheiro (máquina que tira 10 de vida por turno durante 4 turnos, mas dá +2 de ATK ao adversário a cada turno) |
| Alex Lei · Mecânico da Phoenix | Raio | PHOENIX MECHA: as peças voam e montam um robô gigante com asas de fogo, que dá um soco-foguete e dispara o canhão do peito. Também tem Enxame de Drones (três drones kamikaze), Robô de Combate (o robô da Phoenix, com tambor giratório e dentes de tubarão, arremessa o adversário) e Torreta de Mísseis (quatro mísseis teleguiados que deixam pegando fogo) |
| Ultimate Medeiros · Senhor da Gravidade 🌀 | Mítico (sem fraqueza) | Supernova Insana: o poder mais forte do Onyx, três estrelas que se fundem e caem em cima do adversário. Também tem Pulso Gravitacional, Prisão de Gelo Eterno (lanças de gelo, 60% de chance de congelar) e Absorção de Escudo (atravessa o escudo e puxa ele para si: ganha escudo, vida e +2✦). Passiva: recebe 12% menos dano, ignora 25% da DEF e 20% de chance de congelar com qualquer golpe |
| Anderson · Terror das Fontes | Raio | Bombada Atômica: fica bombado, levanta uma bomba atômica no braço e arremessa. Sobe um cogumelo e a radiação deixa 3 doses de veneno. Também tem Chicotada de Cabo, Cabo de Força (laça o inimigo, pluga numa fonte de computador e ela explode, 35% de chance de atordoar) e Nobreak Ligado (cura e limpa os efeitos ruins) |

**Os Inéditos:** 16 personagens originais, sem foto. O retrato da carta é tirado do próprio boneco 3D.

| Carta | Elemento | Golpe supremo e destaque |
| --- | --- | --- |
| Zica Turbo · Entregadora Supersônica | Raio | Rota do Ciclone: corre em volta do inimigo até virar um tornado. Frágil, mas esquiva 20% e tem 30% de chance de agir duas vezes |
| Dona Marreta · Mestra de Obras | Terra | Entrega das Chaves: um guindaste solta um prédio. Tanque que ergue muro e concreta o inimigo |
| Duda Neon · Fora da Lei da Orla | Água | Assalto à Beira-Mar: holofotes e um cofre caindo do céu. Rouba energia a cada golpe |
| Vovó Nita · Feiticeira do Tricô | Cósmico | Novelo Cósmico: rola o universo por cima do inimigo. Veneno, e sobrevive uma vez a um golpe fatal |
| Capitão Capivara · Zen das Águas | Água | Debandada do Bando: treze capivaras atravessam a arena. Muita vida e imune a atordoamento |
| Madame Tique-Taque · Relojoeira do Tempo ✨ | Lendário | Doze Badaladas: doze golpes à meia-noite. Rebobina a vida e pendura bomba-relógio |
| Conde Soneca · Morcego Insone às Avessas | Sombra | Lua do Sono Eterno: uma lua rubra de touca cai no inimigo. Recupera vida a cada golpe |
| Chef Malagueta · Terror do Paladar | Fogo | Vulcão Malagueta: chovem pimentas em chamas. Imune a fogo e incendeia com qualquer ataque |
| Sucatron · Campeão do Ferro-Velho | Raio | Tempestade de Sucata: geladeira, pneu, bigorna e fogão. Ganha ATK até o fim da luta e explode ao cair |
| Astra · Devoradora de Estrelas 🐉 | Mítico | Último Amanhecer: uma supernova. A mais forte dos Inéditos |
| Kaio Zênite · O Mais Forte ♾️ | Mítico | Zênite Absoluto: o céu abre em anéis de luz, o tempo para e uma coluna de estrela cai no adversário. Também tem Toque do Zênite (teleporta para as costas), Dobra do Espaço e Distância Infinita (desvia do próximo ataque). Passiva: 22% de esquiva |
| Lúcio Lanterna · Colecionador de Assombrações 🏮 | Sombra | Desfile das Mil Almas: um rio de almas e máscaras atravessa o adversário. Também tem Sopro da Lanterna, Matilha Espectral (cães fantasmas que envenenam) e Engolir a Assombração (cura e limpa) |
| Sinuca Master · Rei da Caçapa 🎱 | Raio | Bola 8 na Caçapa: um triângulo de 15 bolas gigantes, a tacada que quebra e a bola 8 no final. Também tem Tacada Seca, Tabela Tripla e Passar Giz (+3 de ATK). Passiva: crítico frequente e mais forte |
| Jhon Flamengo · Raça Rubro-Negra ⚽ | Fogo | Bicicleta da Final: refletores acesos e uma bicicleta com a bola pegando fogo. GOL. Também tem Chute de Bico, Sinalizadores da Torcida e Canto da Arquibancada. Passiva: quanto menos vida, mais dano |
| Mr. Palmeiras · Lorde do Verdão 🎩 | Terra | Avalanche Alviverde: bandeiras tomam a arena e uma taça gigante desce em cima do adversário. Também tem Cartola Voadora, Gramado Sagrado e Taça na Estante (escudo). Passiva: menos dano recebido e regeneração |
| Sargento Tussy · Minhoca de Guerra 🪱 | Terra | Super Raio Gravitacional Gigatensco do Caralho Absurdo: tira 4✦ e expulsa o adversário de campo. Soco de luva de boxe, míssel meio perdido e um gancho que desvia de qualquer ataque |

**Combos em dupla** (🤝): cada personagem faz combo com pelo menos dois outros. Se o parceiro ainda estiver vivo no seu time (na mão), aparece um botão de combo junto com os poderes. Custa 7✦: o parceiro entra na arena, os dois atacam juntos e ele volta pro banco. O verso de cada carta mostra com quem ela combina, e a montagem do time avisa quais combos você formou.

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
| João + Paulo | Racha Japonês: o carro do Paulo e o carro japonês do João apostam corrida até o inimigo |
| João + Lord V | Prova de Cálculo: chuva de questões de cálculo e a régua gigante do João |
| Leo-San + Thiago | Tapão Elétrico: o Thiago carrega a mão do Leo-San com raios e o tapão sai eletrificado |
| Leo-San + Aoki | Garça da Cachoeira: o tsunami leva o inimigo e a garça desce de dentro da onda |
| EconoGui + Aoki | Maré Alta: o tridente puxa a maré e o Aoki completa com o tsunami |
| EconoGui + Paulo | Crash da Bolsa: reunião de emergência e uma chuva de dinheiro impresso |
| Alex Lei + Thiago | Curto-Circuito Controlado: o Thiago eletrifica o robô de combate, que entra soltando raios |
| Alex Lei + Daniel | Firmware de Sexta: o Daniel sobe um firmware sem testar e a torreta dispara tudo de uma vez |
| Anderson + Thiago | Gambiarra Trifásica: a fonte explode e o Thiago puxa energia de quatro postes |
| Anderson + Sargento Tussy | Guerra Nuclear de Quintal: o míssel marca o alvo e a bomba atômica termina o serviço |

Os Inéditos têm combos entre si: Zica + Sucatron, Sucatron + Marreta, Marreta + Capivara, Capivara + Vovó, Vovó + Conde, Conde + Duda, Duda + Zica, Tique-Taque + Astra, Astra + Chef, Chef + Tique-Taque, Tussy + Alex Lei, Tussy + Capivara, Kaio + Lúcio (Os Dois Mais Fortes), Jhon Flamengo + Mr. Palmeiras (Clássico de Domingo), Sinuca + Jhon e Sinuca + Mr. Palmeiras.

**Mecânicas:**
- 😡 **Fúria:** todo lutador enche a barrinha embaixo da vida ao levar dano. Cheia, o próximo ataque é crítico garantido e 25% mais forte. Vale para todos, menos os chefes.
- 🧪 **Veneno:** 4 de dano por dose a cada turno, por 3 turnos. Acumula até 5 doses e cada nova dose renova a duração.
- ⏳ **Contagem regressiva:** quando zera, explode. Trocar de carta ou se limpar cancela.
- ⏩ **Ação dupla:** chance de agir de novo no mesmo turno (uma vez por turno).
- ⏪ **Rebobinar:** a vida volta ao ponto mais alto dos últimos 3 turnos.
- ✨ **Limpeza:** algumas curas tiram fogo, veneno, contagem e enfraquecimento.
- 🪝 **Gancho:** o próximo ataque inteiro passa no vazio, com efeito e tudo. Vale até para golpe supremo e de chefe.
- 🌀 **Expulsão:** o alvo perde energia e volta pro banco; quem entra é sorteado. Sem reserva, perde a vez (chefes, 50% de chance).
- 💥 **Garantia Vencida:** o Sucatron causa 40 de dano ao cair, mas nunca derruba com isso.

**Arenas:** cada partida sorteia uma: Arena Cósmica, Escritório do SVCompras, Cachoeira do Lucas, Trono do Floquinho ou Quarto Gamer do Lord V. No X1 online, os dois jogadores veem a mesma.

**Replay:** quando o último lutador cai, o golpe final se repete em câmera lenta, com faixas de cinema. Dá pra pular.

## Batalha de Boss

No menu, clique em **⚔️ Boss** e escolha o chefe. As 3 cartas entram juntas na arena: a 1ª que você escolher é o **tanque** (fica na frente) e as outras duas são **suportes** (ficam atrás).

- Na sua vez, cada carta age uma vez, em sequência: primeiro o tanque, depois os suportes. Cada carta tem a própria energia (+2✦ por rodada).
- Depois o chefe age. Os golpes únicos acertam o tanque em 60% das vezes e um suporte no resto; alguns golpes acertam o time inteiro.
- Combos em dupla funcionam com o parceiro que já está em campo.
- Se o tanque cair, o primeiro suporte vivo vai pra frente. Você vence ao derrubar o chefe e perde se as 3 cartas caírem.

**O Honrado · Cavaleiro Real** (700 de vida). Recebe 10% menos dano e resiste a atordoamento e Miguelagem. Tem 10 habilidades: Corte Real, Investida do Cavaleiro, Lança de Luz, Duelo de Honra (ignora o tanque e ataca o suporte mais fraco), Giro da Espada, Chuva de Flechas Reais, Grito de Guerra, Muralha Real, Juramento de Honra e Estandarte Real (+4 ATK). A cada 4 turnos solta um especial, alternando:
- **Julgamento Real**: uma espada dourada gigante cai no meio do time;
- **Cavalaria Fantasma**: cavaleiros fantasmas atravessam o time duas vezes, e ele recupera parte do dano.

**Entity of Void · A Entidade do Vazio** (950 de vida, ★★★★★). O corpo é a própria pixel art da foto: cada pixel virou um cubo. **Age duas vezes por rodada, sempre**, recebe 15% menos dano e resiste a atordoamento e Miguelagem. Abaixo de 50% de vida **o Vazio desperta**: fica maior, ganha +5 ATK e solta especiais a cada 2 turnos. Habilidades: Toque do Nada (tentáculo de pixels), Olhar Carmesim (lasers dos olhos), Fragmentação (desmonta o suporte mais fraco em pixels), Devorar (boca de cubos que rouba vida), Chuva de Pixels, Buraco Negro (puxa o time inteiro), Eco do Vazio (suga 2✦ de cada um) e Silêncio Absoluto (a tela perde a cor). Especiais:
- **Colapso Dimensional**: o chão vira pixels, sobe num redemoinho e desaba no time, com as cores da tela invertidas;
- **Abismo Eterno**: dois olhos gigantes se abrem no céu e chovem lasers vermelhos;
- **Apagar**: uma mão de pixels apaga o mais fraco do time (dano triplo abaixo de 30% de vida).

**O Bug do Sistema · O ParçaOS possuído** (720 de vida). Ele ataca o time e também a sua tela: embaralha os botões, inverte as cores e faz a imagem falhar. Em rodadas alternadas abre janelas do ParçaOS que você precisa fechar antes da vez dele; cada uma que sobrar tira 7 de vida. Abaixo de 45% da vida fica mais forte, solta o especial mais vezes e abre janelas toda rodada.

Os chefes ficam em `BOSSES`, em `js/data.js`.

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
- `js/heroes.js`: os 16 Inéditos e os combos deles. `js/heroes3d.js`: os modelos. `js/powers.js`: os golpes.
- `js/newparts.js` e `js/newpowers.js`: modelos e golpes da leva nova (Kaio, Lúcio, Sinuca, Jhon, Mr. Palmeiras e Ultimate Medeiros).
- `js/items.js`: os 46 itens e como os efeitos se somam.
- `js/fighter.js`: o boneco 3D (corpo chibi, rosto da foto, cabelo, roupas, acessórios, animações).
- `js/arena.js`: câmera, partículas e todos os poderes.
- `js/themes.js`: as arenas temáticas (céu, piso, luz e cenário).
- `js/game.js`: turnos, dano, IA da CPU e interface.
- `js/modes.js`: Torre, Draft e Torneio. `js/rules.js`: as regras malucas do draft.
- `js/story.js`: o Modo História (roteiro, cenas, selos e finais). `js/onyx.js`: o Onyx (modelo e golpes). `js/storyarenas.js`: as 5 arenas da campanha.
- `js/stage.js`: cicatrizes, caixa misteriosa, balões de fala e o Bug. `js/glitch.js`: a tela invadida.
- `js/skins.js` e `js/skinparts.js`: variantes. `js/creator.js`: criador de carta.
- `js/stats.js`: Hall da Fama e títulos. `js/narrator.js`: narração. `js/emotes.js`: emotes. `js/photo.js`: modo foto.
- `js/net.js`: conexão do X1 online e o sorteio com semente compartilhada.
- `server.js`: servidor (arquivos, salas e túnel público).
- `js/sfx.js`: efeitos sintetizados com Web Audio (nenhum arquivo de áudio). `js/music.js`: a trilha dinâmica.
- `js/stances.js`: as posturas, a roda de vantagens e as posturas especiais.
- `js/util.js`: tweens e texturas de canvas.

O efeito holográfico das cartas (borda cônica, foil e brilho que seguem o mouse) vem do cartão do portfólio do Daniel.

Para testar poderes isolados, abra com `?debug` e use `duelo.arena` no console.
