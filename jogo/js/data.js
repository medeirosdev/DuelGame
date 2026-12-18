/* ==========================================================================
   Cartas, elementos e habilidades.

   Para adicionar um amigo: coloque a foto em ../Photos/ e crie uma entrada
   em CHARACTERS.
   - face:  onde está o rosto na foto (frações de 0 a 1). cx/cy = centro do
            rosto, size = largura do recorte em relação à largura da foto,
            tilt = graus que a cabeça está tombada para a direita (opcional).
   - look:  como o boneco 3D se veste (veja fighter.js).
     build    largura do corpo (1 = normal)       skin   cor da pele
     hair     cor do cabelo                         hairStyle short|spiky|swept|buzz|curly
     beard    cor da barba (ou null)                top    { type: tee|hoodie|shirt|jacket, color, inner }
     pants / shoes                                  extras  headset, backpack, lanyard, tie,
                                                            headband, codeScreens, waterOrbs, briefcase, chain, powerCord
   ========================================================================== */

import { atmPortrait, knightPortrait, loadLogo, loadPixelGrid } from './art.js';
import { HEROES, HERO_COMBOS } from './heroes.js';

export const PHOTO_DIR = '../Photos/';
export const TEAM_SIZE = 3;

export const ELEMENTS = {
  raio:  { name: 'Raio',    icon: '⚡', color: '#ffd84a' },
  agua:  { name: 'Água',    icon: '🌊', color: '#3ec8ff' },
  fogo:  { name: 'Fogo',    icon: '🔥', color: '#ff6a3d' },
  cosmo: { name: 'Cósmico', icon: '🌌', color: '#b18cff' },
  terra: { name: 'Terra',   icon: '🪨', color: '#d9a35b' },
  sombra: { name: 'Sombra',  icon: '🌑', color: '#8a4dff' },
  rei:   { name: 'Realeza', icon: '👑', color: '#ffd24a' }, // fora da roda: não vence ninguém e ninguém vence
  cacador: { name: 'Caçador', icon: '🦈', color: '#3ec8ff' }, // fora da roda: só serve para caçar a Realeza
  lenda: { name: 'Lendário', icon: '✨', color: '#ffe27a' }, // fora da roda: carta lendária, sem fraqueza
  mitico: { name: 'Mítico', icon: '🐉', color: '#ff5fd2' }, // fora da roda: carta mítica, acima da lendária
  chefe: { name: 'Chefe', icon: '⚔️', color: '#ffd36a' }, // chefões: sem vantagem nem fraqueza
};

// Cada elemento vence o próximo da roda: Raio > Água > Fogo > Cósmico > Terra > Sombra > Raio.
export const ELEMENT_CYCLE = ['raio', 'agua', 'fogo', 'cosmo', 'terra', 'sombra'];
export const BEATS = Object.fromEntries(ELEMENT_CYCLE.map((e, i) => [e, ELEMENT_CYCLE[(i + 1) % ELEMENT_CYCLE.length]]));

/* Habilidades
   kind:   'attack' | 'heal' | 'shield' | 'buff'
   power:  força de cada golpe (dano ≈ power × ATK/12 − DEF×0,6)
   hits:   quantos golpes
   ult:    golpe supremo (cut-in de anime + câmera cinematográfica)
   vfx:    efeito 3D (ver Arena.play)
   effect: { type: 'stun' | 'burn' | 'backfire' | 'miguel' | 'weaken' | 'printer' | 'poison' | 'doom', chance, turns, dmg }
   gamble: golpe de sorte (A Vitória Depende): o resultado é sorteado na hora
   execute: { below, mult }  dano multiplicado se o alvo estiver com pouca vida  */
export const CHARACTERS = [
  {
    id: 'daniel',
    name: 'Daniel',
    title: 'Arquiteto do Código',
    photo: 'daniel-avatar.png',
    face: { cx: .47, cy: .40, size: .62 },
    cardPos: '50% 30%',
    element: 'cosmo',
    colors: { primary: '#5a4bd1', secondary: '#74f0c4', accent: '#5aa2ff' },
    look: {
      build: .95, skin: '#e2a982', hair: '#1c1412', hairStyle: 'spiky', beard: null,
      top: { type: 'tee', color: '#16141c' }, pants: '#262a3a', shoes: '#f2f2f2',
      extras: ['headset', 'codeScreens'],
    },
    hp: 110, atk: 14, def: 7,
    abilities: [
      { id: 'teclada', name: 'Teclada Rápida', cost: 0, kind: 'attack', power: 4, hits: 3, vfx: 'combo',
        desc: 'Combo de três atalhos de teclado na cara. Recupera +1 de energia.' },
      { id: 'headset', name: 'Headset Sônico', cost: 3, kind: 'attack', power: 17, vfx: 'sonic',
        effect: { type: 'stun', chance: .3 },
        desc: 'Grave no talo: ondas sonoras gigantes. 30% de chance de atordoar.' },
      { id: 'hotfix', name: 'Hotfix', cost: 4, kind: 'heal', power: 32, vfx: 'heal', glyphs: ['</>', '{ }', ';', '=>', '()'],
        desc: 'Corrige os próprios bugs em produção e recupera 32 de vida.' },
      { id: 'deploy', name: 'Deploy de Sexta', cost: 6, kind: 'attack', power: 42, vfx: 'bigMeteor', ult: true,
        effect: { type: 'backfire', chance: .2 },
        desc: 'Um meteoro do tamanho de um datacenter. 20% de chance de cair em você mesmo.' },
    ],
  },
  {
    id: 'thiago',
    name: 'Thiago',
    title: 'Senhor dos Fios',
    photo: 'Thiago.png',
    face: { cx: .50, cy: .46, size: .72 },
    cardPos: '50% 40%',
    element: 'raio',
    colors: { primary: '#2d6bd8', secondary: '#ffd84a', accent: '#9fe8ff' },
    look: {
      build: 1.1, skin: '#eab9a0', hair: '#231915', hairStyle: 'short', beard: null,
      top: { type: 'hoodie', color: '#d8cfc4' }, pants: '#2d3442', shoes: '#3a3a3a',
      extras: ['backpack'],
    },
    hp: 100, atk: 15, def: 6,
    abilities: [
      { id: 'soco-eletrico', name: 'Soco Elétrico', cost: 0, kind: 'attack', power: 11, vfx: 'punch',
        desc: 'Um soco carregado de estática. Recupera +1 de energia.' },
      { id: 'fio', name: 'Fio Desencapado', cost: 3, kind: 'attack', power: 20, vfx: 'poleZap',
        effect: { type: 'stun', chance: .25 },
        desc: 'Um poste brota do chão e cospe um raio. 25% de chance de atordoar.' },
      { id: 'moletom', name: 'Moletom Blindado', cost: 3, kind: 'shield', power: 0, vfx: 'shield',
        desc: 'Fecha o zíper até o nariz e reduz em 60% o próximo ataque.' },
      { id: 'tempestade', name: 'Tempestade de Poste', cost: 7, kind: 'attack', power: 13, hits: 4, vfx: 'poleStorm', ult: true,
        desc: 'Quatro postes cercam o inimigo e a fiação inteira vira um apocalipse elétrico.' },
    ],
  },
  {
    id: 'medeiros',
    name: 'Medeiros',
    title: 'Viajante do Crachá',
    photo: 'Medeiros.png',
    face: { cx: .54, cy: .13, size: .36 },
    cardPos: '50% 12%',
    element: 'fogo',
    colors: { primary: '#c2412b', secondary: '#ffb03a', accent: '#ffe2b8' },
    look: {
      build: .9, skin: '#ecbca5', hair: '#1e1512', hairStyle: 'curly', beard: null,
      top: { type: 'jacket', color: '#eadbd2', inner: '#141218' }, pants: '#1b1b22', shoes: '#2a2a2a',
      extras: ['lanyard', 'backpack'],
    },
    hp: 105, atk: 14, def: 8,
    abilities: [
      { id: 'mochilada', name: 'Mochilada', cost: 0, kind: 'attack', power: 11, vfx: 'punch',
        desc: 'Golpe com a mochila cheia de livros. Recupera +1 de energia.' },
      { id: 'bola-fogo', name: 'Bola de Fogo', cost: 3, kind: 'attack', power: 15, vfx: 'fireball',
        effect: { type: 'burn', chance: 1, turns: 3, dmg: 6 },
        desc: 'Uma bola de fogo do tamanho de um fusca. Queima por 3 turnos.' },
      { id: 'cracha', name: 'Crachá de Acesso', cost: 4, kind: 'attack', power: 10, vfx: 'giantBadge',
        effect: { type: 'stun', chance: .7 },
        desc: 'Um crachá de 5 metros cai do céu: ACESSO NEGADO. 70% de chance de atordoar.' },
      { id: 'chuva', name: 'Chuva de Meteoros', cost: 7, kind: 'attack', power: 9, hits: 6, vfx: 'meteorShower', ult: true,
        desc: 'Seis meteoros em sequência. O último é do tamanho da arena.' },
    ],
  },
  {
    id: 'aoki',
    name: 'Aoki',
    title: 'Árvore Azul · 青木',
    photo: 'Aoki.png',
    face: { cx: .49, cy: .42, size: .72 },
    cardPos: '50% 32%',
    element: 'agua',
    colors: { primary: '#1d5fa8', secondary: '#3ec8ff', accent: '#bdf2ff' },
    look: {
      build: 1.15, skin: '#dfa47f', hair: '#141010', hairStyle: 'swept', beard: '#1a1310',
      top: { type: 'tee', color: '#111014' }, pants: '#30343c', shoes: '#111111',
      extras: ['headband', 'waterOrbs'],
    },
    hp: 115, atk: 13, def: 8,
    abilities: [
      { id: 'barbada', name: 'Cabeçada Barbuda', cost: 0, kind: 'attack', power: 11, vfx: 'punch',
        desc: 'A barba amortece pra ele, não pra você. Recupera +1 de energia.' },
      { id: 'jato', name: 'Jato d\'Água', cost: 3, kind: 'attack', power: 18, vfx: 'waterJet',
        desc: 'Um jato de água com pressão de lava-jato industrial.' },
      { id: 'cha', name: 'Chá Verde', cost: 4, kind: 'heal', power: 28, vfx: 'heal', glyphs: ['🍃', '🍵', '🌿'],
        desc: 'Uma pausa zen. Recupera 28 de vida.' },
      { id: 'tsunami', name: 'Tsunami Azul', cost: 7, kind: 'attack', power: 46, vfx: 'tsunami', ult: true,
        desc: 'Uma onda gigante varre a arena inteira de um lado ao outro.' },
    ],
  },
  {
    id: 'paulo',
    name: 'Paulo',
    title: 'O Executivo',
    photo: 'Paulo.png',
    face: { cx: .50, cy: .45, size: .80 },
    cardPos: '50% 40%',
    element: 'terra',
    colors: { primary: '#8a5a2b', secondary: '#ffc94a', accent: '#ff3fa4' },
    look: {
      build: 1.3, skin: '#d9a387', hair: '#1d1a19', hairStyle: 'buzz', beard: '#6f6a66',
      top: { type: 'shirt', color: '#f4f4f6' }, pants: '#22252c', shoes: '#0d0d0f',
      extras: ['tie', 'briefcase'],
    },
    hp: 120, atk: 14, def: 9,
    abilities: [
      { id: 'gravatada', name: 'Gravatada', cost: 0, kind: 'attack', power: 11, vfx: 'punch',
        desc: 'Chicotada de gravata cor-de-rosa. Recupera +1 de energia.' },
      { id: 'terremoto', name: 'Terremoto Corporativo', cost: 3, kind: 'attack', power: 17, vfx: 'spikes',
        desc: 'Estacas de pedra brotam do chão embaixo do inimigo.' },
      { id: 'reuniao', name: 'Reunião Sem Pauta', cost: 4, kind: 'attack', power: 7, vfx: 'meeting',
        effect: { type: 'stun', chance: .75 },
        desc: 'Slide 1 de 98. 75% de chance do inimigo dormir e perder a vez.' },
      { id: 'buzinaco', name: 'Buzinaço', cost: 7, kind: 'attack', power: 44, vfx: 'car', ult: true,
        desc: 'Ele chama o carro. O carro vem voando. Buzinando.' },
    ],
  },
];

CHARACTERS.push({
  id: 'atm',
  name: 'Entidade ATM',
  title: 'Ser Cósmico do SVCompras 6',
  photo: 'Entidade ATM.png', // é um logo: vira o rosto dentro do capuz (ver art.js)
  art: atmPortrait(),
  face: { cx: .5, cy: .45, size: .3 },
  cardPos: '50% 38%',
  element: 'cosmo',
  colors: { primary: '#3b3331', secondary: '#d8452f', accent: '#ff7a52' },
  look: { entity: true, extras: [] },
  hp: 120, atk: 15, def: 7,
  abilities: [
    { id: 'select', name: 'SELECT * FROM Você', cost: 0, kind: 'attack', power: 11, vfx: 'punch',
      desc: 'Consulta o inimigo na marra, sem WHERE. Recupera +1 de energia.' },
    { id: 'enum', name: 'EnumCódigoTipo', cost: 3, kind: 'attack', power: 7, hits: 3, vfx: 'enumRain',
      effect: { type: 'stun', chance: .25 },
      desc: 'Três valores do enum despencam do céu na cabeça do inimigo. 25% de chance de atordoar.' },
    { id: 'estorno', name: 'Estorno Cósmico', cost: 4, kind: 'heal', power: 30, vfx: 'heal', glyphs: ['R$', '✔', '📄', 'NF-e'],
      desc: 'Estorna o próprio dano e recupera 30 de vida.' },
    { id: 'fechamento', name: 'Fechamento de Mês', cost: 7, kind: 'attack', power: 42, vfx: 'erpPortal', ult: true,
      effect: { type: 'drain', amount: 3 },
      desc: 'Abre um portal do SVCompras 6 e despeja o fechamento inteiro no inimigo. Rouba 3✦ de energia.' },
  ],
});

CHARACTERS.push(
  {
    id: 'lordv',
    name: 'Lord V',
    title: 'Rei das Sombras',
    photo: 'Lord V.png',
    face: { cx: .515, cy: .44, size: .40 },
    cardPos: '50% 38%',
    element: 'sombra',
    colors: { primary: '#2a1f3d', secondary: '#8a4dff', accent: '#ffcc4d' },
    look: {
      build: 1.35, skin: '#e6c2ad', hair: '#1a1514', hairStyle: 'short', beard: null,
      top: { type: 'hoodie', color: '#17151b' }, pants: '#1c1d24', shoes: '#0f0f12',
      extras: ['hoodUp', 'crown', 'controller', 'books'],
    },
    hp: 125, atk: 15, def: 9,
    abilities: [
      { id: 'controlada', name: 'Controlada', cost: 0, kind: 'attack', power: 11, vfx: 'punch',
        desc: 'Rage quit com o controle na mão. Recupera +1 de energia.' },
      { id: 'enem', name: 'Simulado do ENEM', cost: 4, kind: 'attack', power: 8, hits: 3, vfx: 'labelRain',
        labels: ['Questão 1/180', 'Redação: tema surpresa', 'Física moderna', 'Gabarito: C', 'Questão 180/180', 'Matemática e suas tecnologias'],
        effect: { type: 'stun', chance: .4 },
        desc: 'Três matérias do vestibular caem na cabeça do inimigo. 40% de chance de deixá-lo exausto.' },
      { id: 'manto', name: 'Manto das Sombras', cost: 3, kind: 'shield', power: 0, vfx: 'shield',
        desc: 'Se cobre de sombras e reduz em 60% o próximo ataque.' },
      { id: 'abismo', name: 'Coroa do Abismo', cost: 7, kind: 'attack', power: 44, vfx: 'shadowRealm', ult: true,
        effect: { type: 'leech', ratio: .5 },
        desc: 'Mãos de sombra prendem o inimigo e uma coroa gigante o esmaga. Recupera metade do dano causado.' },
    ],
  },
  {
    id: 'floquinho',
    name: 'Floquinho',
    title: 'Rei do Mundo',
    photo: 'Floquinho.png',
    face: { cx: .5, cy: .43, size: .56 },
    cardPos: '50% 44%',
    element: 'rei',
    colors: { primary: '#f4ecdf', secondary: '#ffd24a', accent: '#e8203f' },
    look: { dog: true, skin: '#f4ecdf', hair: '#efe4d2', extras: ['crown', 'cape'] },
    hp: 160, atk: 19, def: 11,
    passive: { name: 'Aura do Rei', desc: 'Passiva: 10% de esquiva e recupera 5 de vida por turno', mods: { dodge: .1, regen: 5 } },
    abilities: [
      { id: 'patada', name: 'Patada Real', cost: 0, kind: 'attack', power: 15, vfx: 'punch',
        desc: 'Uma patadinha fofa e devastadora. Recupera +1 de energia.' },
      { id: 'latido', name: 'Au Au Imperial', cost: 3, kind: 'attack', power: 24, vfx: 'sonic',
        effect: { type: 'stun', chance: .5 },
        desc: 'Um latido que ecoa pelo planeta. 50% de chance de atordoar.' },
      { id: 'soneca', name: 'Soneca Real', cost: 4, kind: 'heal', power: 45, vfx: 'heal', glyphs: ['💤', '👑', '🦴'],
        desc: 'Tira um cochilo no trono e recupera 45 de vida.' },
      { id: 'rei-do-mundo', name: 'Rei do Mundo', cost: 7, kind: 'attack', power: 56, vfx: 'kingOfWorld', ult: true,
        effect: { type: 'stun', chance: .5 },
        desc: 'O planeta inteiro, de coroa, cai sobre o inimigo. 50% de chance de ele se curvar e perder a vez.' },
    ],
  },
);

CHARACTERS.push({
  id: 'altieres',
  name: 'Altieres',
  title: 'Mestre dos Galaxys',
  photo: 'Altieres.png',
  face: { cx: .39, cy: .17, size: .36 },
  cardPos: '50% 12%',
  element: 'raio',
  colors: { primary: '#1428a0', secondary: '#4d8dff', accent: '#ff3b3b' },
  look: {
    build: 1.2, skin: '#e8b996', hair: '#15110f', hairStyle: 'swept', beard: null,
    top: { type: 'shortShirt', color: '#1d2a4d' }, pants: '#5b5a50', shoes: '#1a1a1a',
    extras: ['phone', 'phones'],
  },
  hp: 110, atk: 15, def: 7,
  abilities: [
    { id: 'celularada', name: 'Celularada', cost: 0, kind: 'attack', power: 11, vfx: 'punch',
      desc: 'Bate com o celular de capinha. Recupera +1 de energia.' },
    { id: 'note7', name: 'Galaxy Note 7', cost: 3, kind: 'attack', power: 17, vfx: 'phoneBomb',
      effect: { type: 'burn', chance: 1, turns: 3, dmg: 6 },
      desc: 'Arremessa um Note 7 que esquenta no ar e explode. Queima por 3 turnos.' },
    { id: 'carregamento', name: 'Carregamento Rápido 45W', cost: 4, kind: 'heal', power: 32, vfx: 'heal', glyphs: ['🔋', '⚡', '45W'],
      desc: 'Pluga no carregador turbo e recupera 32 de vida.' },
    { id: 'fold', name: 'Atualização Forçada', cost: 7, kind: 'attack', power: 12, hits: 4, vfx: 'galaxyFold', ult: true,
      effect: { type: 'stun', chance: .4 },
      desc: 'Um Galaxy Fold gigante se abre, instala a atualização à força e despeja uma chuva de celulares. 40% de chance de travar o inimigo.' },
  ],
});

CHARACTERS.push({
  id: 'lucas',
  name: 'Lucas',
  title: 'Skatista das Rochas',
  photo: 'Lucas.png',
  face: { cx: .465, cy: .47, size: .74 },
  cardPos: '50% 45%',
  element: 'terra',
  colors: { primary: '#6e5238', secondary: '#ffb347', accent: '#7dd3ff' },
  look: {
    build: 1.1, skin: '#c98d6a', hair: '#17110e', hairStyle: 'short', beard: null,
    top: { type: 'shirtless', color: '#c98d6a' }, pants: '#2f5d8a', shoes: '#f2f2f2',
    extras: ['skate'],
  },
  hp: 115, atk: 15, def: 9,
  abilities: [
    { id: 'ollie', name: 'Ollie na Cara', cost: 0, kind: 'attack', power: 11, vfx: 'punch',
      desc: 'Chega de skate e acerta um ollie no inimigo. Recupera +1 de energia.' },
    { id: 'pedrada', name: 'Pedrada da Cachoeira', cost: 3, kind: 'attack', power: 18, vfx: 'boulder',
      effect: { type: 'stun', chance: .3 },
      desc: 'Arremessa uma pedra do tamanho de um carro. 30% de chance de atordoar.' },
    { id: 'granito', name: 'Pele de Granito', cost: 3, kind: 'shield', power: 0, vfx: 'shield',
      desc: 'Vira rocha por um instante e reduz em 60% o próximo ataque.' },
    { id: 'rampa', name: 'Mega Rampa', cost: 7, kind: 'attack', power: 46, vfx: 'megaRamp', ult: true,
      desc: 'Uma rampa de pedra brota do chão, ele sobe de skate, dá um 900 no ar e cai em cima do inimigo.' },
  ],
});

CHARACTERS.push({
  id: 'tuba',
  name: 'Tuba',
  title: 'Inimigo do Floco',
  photo: 'Tuba.png',
  face: { cx: .5, cy: .51, size: .74 },
  cardPos: '50% 52%',
  element: 'cacador',
  colors: { primary: '#2f9be8', secondary: '#3ec8ff', accent: '#ff3b3b' },
  look: { shark: true, skin: '#3aa6f0', extras: [] },
  hp: 85, atk: 12, def: 5,
  // único capaz de cauterizar o Floquinho; fraco contra o resto
  hunts: { element: 'rei', mult: 3.5, resist: .3, cauterize: 3 },
  fragile: { dealt: .75, taken: 1.3 },
  passive: {
    name: 'Inimigo do Floco',
    desc: 'Passiva: contra a Realeza causa 3,5× de dano, nunca erra, quase não sente os golpes dela e a cauteriza (sem cura por 3 turnos). Contra o resto, causa menos dano e leva mais.',
    mods: {},
  },
  abilities: [
    { id: 'mordidinha', name: 'Mordidinha', cost: 0, kind: 'attack', power: 10, vfx: 'punch',
      desc: 'Morde com os dentinhos de pelúcia. Recupera +1 de energia.' },
    { id: 'cauterizar', name: 'Cauterizar o Floco', cost: 3, kind: 'attack', power: 15, vfx: 'sharkBite',
      desc: 'Mandíbulas de fogo se fecham no inimigo. No Floquinho, cauteriza a ferida.' },
    { id: 'mao', name: 'Esconder na Mão', cost: 3, kind: 'shield', power: 0, vfx: 'shield',
      desc: 'Se esconde na mão do dono e reduz em 60% o próximo ataque.' },
    { id: 'fim', name: 'Fim do Reinado', cost: 7, kind: 'attack', power: 30, vfx: 'sharkAttack', ult: true,
      desc: 'Um tubarão gigante salta do chão e abocanha o inimigo. O golpe feito para derrubar reis.' },
  ],
});

/* John Doe: ao ser derrotado na fase 1, vira a fase 2 (nextPhase) com vida cheia.
   A fase 2 fica fora da seleção de time (hidden). selfHeal/selfShield: o golpe
   também cura e dá escudo a quem usou. */
CHARACTERS.push(
  {
    id: 'johndoe',
    name: 'John Doe',
    title: 'O Noob Lendário',
    photo: 'JohnDoeFirstPhase.png',
    face: { cx: .5, cy: .2, size: .3 },
    cardPos: '50% 22%',
    element: 'cosmo',
    colors: { primary: '#f1cf0f', secondary: '#5fd0ff', accent: '#3cff3c' },
    look: { blocky: true, skin: '#e2d36b', extras: [] },
    hp: 75, atk: 14, def: 6,
    nextPhase: 'johndoe2',
    passive: { name: 'Segunda Fase', desc: 'Passiva: ao ser derrotado, renasce como John Doe Corrompido, com a vida cheia.', mods: {} },
    abilities: [
      { id: 'socos', name: '100 Socos', cost: 0, kind: 'attack', power: 2.6, hits: 5, vfx: 'hundredPunches',
        desc: 'Cem socos em um segundo e meio. Recupera +1 de energia.' },
      { id: 'kame', name: 'Kamekamehooooo', cost: 4, kind: 'attack', power: 26, vfx: 'kamehameha',
        desc: 'Junta energia nas mãos e solta um raio gigante.' },
      { id: 'reinicio', name: 'Reiniciar Sistema', cost: 5, kind: 'attack', power: 14, vfx: 'systemRestore', selfHeal: 20, selfShield: true,
        desc: 'Se cura em 20, ganha escudo e ainda joga um raio no inimigo.' },
      { id: 'lua', name: 'Arremesso Lunar', cost: 7, kind: 'attack', power: 40, vfx: 'moonThrow', ult: true, selfHeal: 25, selfShield: true,
        desc: 'Voa até a Lua, arranca ela do céu e joga no inimigo. Depois se cura em 25 e ganha escudo.' },
    ],
  },
  {
    id: 'johndoe2',
    hidden: true,
    comboAs: 'johndoe',
    name: 'John Doe',
    title: 'Fase 2 · Corrompido',
    photo: 'JohnDoeSecondPhase.png',
    face: { cx: .5, cy: .38, size: .32 },
    cardPos: '50% 32%',
    element: 'sombra',
    colors: { primary: '#14080a', secondary: '#ff2a2a', accent: '#ff6a6a' },
    look: { blocky: true, corrupted: true, skin: '#e2d36b', extras: [] },
    hp: 115, atk: 17, def: 8,
    passive: { name: 'Corrompido', desc: 'Passiva: rouba 15% do dano causado como vida.', mods: { lifesteal: .15 } },
    abilities: [
      { id: 'socos', name: '100 Socos.exe', cost: 0, kind: 'attack', power: 3.4, hits: 5, vfx: 'hundredPunches',
        desc: 'Cem socos corrompidos. Recupera +1 de energia.' },
      { id: 'kame', name: 'Kamekamehooooo.exe', cost: 4, kind: 'attack', power: 32, vfx: 'kamehameha',
        desc: 'Um raio vermelho cheio de código, ainda maior.' },
      { id: 'reinicio', name: 'Reiniciar Sistema', cost: 5, kind: 'attack', power: 18, vfx: 'systemRestore', selfHeal: 26, selfShield: true,
        desc: 'Se cura em 26, ganha escudo e joga um raio corrompido.' },
      { id: 'lua', name: 'Lua Corrompida', cost: 7, kind: 'attack', power: 50, vfx: 'moonThrow', ult: true, selfHeal: 30, selfShield: true,
        desc: 'Arranca a Lua do céu, corrompe ela e arremessa. Depois se cura em 30 e ganha escudo.' },
    ],
  },
);

/* Carta lendária: borda dourada, sem fraqueza de elemento e muito forte. */
CHARACTERS.push({
  id: 'joao',
  name: 'João',
  title: 'Lenda das Diferenças Finitas',
  legendary: true,
  photo: 'Joao.png',
  face: { cx: .485, cy: .6, size: .3 },
  cardPos: '50% 62%',
  element: 'lenda',
  colors: { primary: '#14121a', secondary: '#ffd36a', accent: '#ff2b2b' },
  look: {
    build: 1.05, skin: '#d9a07c', hair: '#24160f', hairStyle: 'short', beard: '#2b1d15',
    top: { type: 'tee', color: '#121116' }, pants: '#262832', shoes: '#f2f2f2',
    extras: ['vasco'],
  },
  hp: 150, atk: 19, def: 10,
  passive: { name: 'Aura Lendária', desc: 'Passiva: imune a atordoamento e +10% de chance de crítico.', mods: { stunImmune: true, crit: .1 } },
  abilities: [
    { id: 'miguelagem', name: 'Miguelagem', cost: 0, kind: 'attack', power: 11, vfx: 'miguel',
      effect: { type: 'miguel', shrink: .18, atkLoss: .2, gain: 4, max: 2 },
      desc: 'Miguela a força do adversário: ele encolhe e perde 20% do ATK, e o João cresce e ganha +4 ATK. Acumula 2 vezes. Recupera +1 de energia.' },
    { id: 'nao-incomodar', name: 'Não Incomodar', cost: 4, kind: 'heal', power: 34, vfx: 'heal', selfShield: true, glyphs: ['🤫', '😌', '🛡️', '💤'],
      desc: 'Fica na dele sem incomodar ninguém: recupera 34 de vida e ganha escudo.' },
    { id: 'diferencas-finitas', name: 'Diferenças Finitas', cost: 4, kind: 'attack', power: 27, vfx: 'finiteDiff',
      execute: { below: .4, mult: 2 },
      desc: 'Invoca uma régua gigante, mede o adversário e acaba com ele. Dano em dobro se ele estiver abaixo de 40% de vida.' },
    { id: 'espada-3d', name: 'Espada Tridimensional', cost: 7, kind: 'attack', power: 30, hits: 2, vfx: 'dimensionSword', ult: true,
      effect: { type: 'burn', chance: 1, turns: 3, dmg: 7 },
      desc: 'Uma espada que distorce o tempo e o espaço corta o adversário, e depois um carro japonês aparece derrapando e explode em cima dele.' },
  ],
});

/* Carta mítica: um pouco mais forte que todas as outras. */
CHARACTERS.push({
  id: 'leo',
  name: 'Leo-San',
  title: 'Mestre da Garça',
  mythic: true,
  photo: 'Leo.png',
  face: { cx: .47, cy: .115, size: .42 },
  cardPos: '50% 9%',
  element: 'mitico',
  colors: { primary: '#f4f1ea', secondary: '#ff5fd2', accent: '#ffd23a' },
  look: {
    build: 1.05, skin: '#ecc3a8', hair: '#2a1a12', hairStyle: 'swept', beard: null,
    top: { type: 'jacket', color: '#f4f1ea', inner: '#f4f1ea' }, pants: '#f4f1ea', shoes: '#ecc3a8',
    extras: ['dobok'],
  },
  hp: 165, atk: 21, def: 11,
  passive: { name: 'Reflexos de Mestre', desc: 'Passiva: 15% de esquiva e +15% de chance de crítico.', mods: { dodge: .15, crit: .15 } },
  abilities: [
    { id: 'tapao', name: 'Tapão na Orelha', cost: 0, kind: 'attack', power: 13, vfx: 'earSlap',
      effect: { type: 'stun', chance: .25 },
      desc: 'Uma mão gigante estala na orelha do adversário: PÁÁÁ! Ele fica ouvindo um zumbido. 25% de chance de atordoar. Recupera +1 de energia.' },
    { id: 'pisao', name: 'Pisão no Pé', cost: 3, kind: 'attack', power: 24, vfx: 'footStomp',
      effect: { type: 'stun', chance: .45 },
      desc: 'Pula até as nuvens e cai em cima do pé do adversário, que sai pulando de dor. 45% de chance de atordoar.' },
    { id: 'beliscao', name: 'Beliscão', cost: 4, kind: 'attack', power: 11, hits: 3, vfx: 'pinch',
      effect: { type: 'burn', chance: 1, turns: 3, dmg: 7 },
      desc: 'Três beliscões gigantes com torção. A pele fica ardendo por 3 turnos.' },
    { id: 'garca', name: 'Chute da Garça', cost: 7, kind: 'attack', power: 62, vfx: 'craneKick', ult: true,
      effect: { type: 'stun', chance: .4 },
      desc: 'Sobe num pilar de pedra na pose da garça, uma garça de luz gigante surge atrás dele e os dois mergulham num chute que explode em penas. 40% de chance de atordoar.' },
  ],
});

CHARACTERS.push({
  id: 'econogui',
  name: 'EconoGui',
  title: 'Economista dos Tritons',
  photo: 'Econogui.png',
  face: { cx: .51, cy: .24, size: .34 },
  cardPos: '50% 20%',
  element: 'agua',
  colors: { primary: '#1d2a22', secondary: '#2f8cff', accent: '#e8b36a' },
  look: {
    build: 1.05, skin: '#b9845f', hair: '#1a120d', hairStyle: 'short', beard: '#1a120d',
    top: { type: 'tee', color: '#1d2420' }, pants: '#1a1c22', shoes: '#f2f2f2',
    extras: ['tritons'],
  },
  hp: 115, atk: 15, def: 8,
  abilities: [
    { id: 'mare', name: 'A Maré Vai Subir', cost: 0, kind: 'attack', power: 13, vfx: 'tritonWave',
      effect: { type: 'weaken', amount: .35 },
      desc: 'Chama o poder dos Tritons: um tridente aparece do nada e invoca uma onda. O próximo ataque do adversário causa 35% menos dano. Recupera +1 de energia.' },
    { id: 'vitoria-depende', name: 'A Vitória Depende', cost: 3, kind: 'attack', power: 0, vfx: 'itDepends', gamble: true, bigPower: 46, heal: 30, selfDmg: 15,
      desc: 'Faz uma análise lógica pra ver se compensa vencer. Conclusão: depende. 15% de hit kill, 20% de dano enorme, 10% de se curar, 5% de se machucar e 50% de ficar pensando e não decidir nada.' },
    { id: 'imprimir', name: 'É Só Imprimir Mais Dinheiro', cost: 4, kind: 'attack', power: 6, vfx: 'moneyPrinter',
      effect: { type: 'printer', turns: 4, dmg: 10, atk: 2 },
      desc: 'Liga a máquina de imprimir dinheiro ao lado do adversário: 10 de dano a cada turno dele por 4 turnos, mas a inflação dá +2 de ATK pra ele a cada turno.' },
    { id: 'onda-tritons', name: 'Onda Gigante dos Tritons', cost: 7, kind: 'attack', power: 44, vfx: 'tsunami', ult: true,
      desc: 'Os Tritons inteiros surfam numa onda que varre a arena.' },
  ],
});

CHARACTERS.push({
  id: 'alexlei',
  name: 'Alex Lei',
  title: 'Mecânico da Phoenix',
  photo: 'AlexLei.png',
  face: { cx: .34, cy: .24, size: .36 },
  cardPos: '30% 22%',
  element: 'raio',
  colors: { primary: '#1b2440', secondary: '#ff5a1f', accent: '#ffd23a' },
  look: {
    build: 1, skin: '#e8c4a0', hair: '#141010', hairStyle: 'short', beard: null,
    top: { type: 'tee', color: '#1b2440' }, pants: '#3a4a6a', shoes: '#2a2a2a',
    extras: ['lanyard', 'drone'],
  },
  hp: 120, atk: 16, def: 9,
  abilities: [
    { id: 'drones', name: 'Enxame de Drones', cost: 0, kind: 'attack', power: 5, hits: 3, vfx: 'droneSwarm',
      desc: 'Três drones kamikaze saem zunindo e explodem no adversário. Recupera +1 de energia.' },
    { id: 'spinner', name: 'Robô de Combate', cost: 3, kind: 'attack', power: 23, vfx: 'combatBot',
      effect: { type: 'stun', chance: .35 },
      desc: 'O robô da Phoenix entra acelerando com o tambor girando a mil e arremessa o adversário longe. 35% de chance de atordoar.' },
    { id: 'torreta', name: 'Torreta de Mísseis', cost: 4, kind: 'attack', power: 9, hits: 4, vfx: 'missileTurret',
      effect: { type: 'burn', chance: 1, turns: 2, dmg: 6 },
      desc: 'Uma torreta brota do chão, mira e dispara quatro mísseis teleguiados. Deixa o adversário pegando fogo.' },
    { id: 'mecha', name: 'PHOENIX MECHA', cost: 7, kind: 'attack', power: 30, hits: 2, vfx: 'phoenixMecha', ult: true,
      desc: 'As peças voam e montam um robô gigante com asas de fogo atrás dele: um soco-foguete e depois o canhão do peito.' },
  ],
});

CHARACTERS.push({
  id: 'anderson',
  name: 'Anderson',
  title: 'Terror das Fontes',
  photo: 'anderson.png',
  face: { cx: .545, cy: .55, size: .62, tilt: 11 },
  cardPos: '50% 62%',
  element: 'raio',
  colors: { primary: '#5a2c22', secondary: '#ffb02e', accent: '#7dff5a' },
  look: {
    build: 1.12, skin: '#c98f70', hair: '#17110e', hairStyle: 'short', beard: '#1d1511',
    top: { type: 'tee', color: '#5a2c22' }, pants: '#23252c', shoes: '#e9e4dc',
    extras: ['chain', 'powerCord'],
  },
  hp: 115, atk: 16, def: 7,
  abilities: [
    { id: 'chicotada', name: 'Chicotada de Cabo', cost: 0, kind: 'attack', power: 12, vfx: 'cordWhip',
      desc: 'Gira um cabo de força feito chicote e estala na cara do adversário. Recupera +1 de energia.' },
    { id: 'cabo-forca', name: 'Cabo de Força', cost: 4, kind: 'attack', power: 27, vfx: 'psuBlast',
      effect: { type: 'stun', chance: .35 },
      desc: 'Laça o inimigo com um cabo de força, pluga numa fonte de computador, vira a chavinha pro lado errado e a fonte explode. 35% de chance de atordoar.' },
    { id: 'nobreak', name: 'Nobreak Ligado', cost: 3, kind: 'heal', power: 27, vfx: 'heal', glyphs: ['🔋', '🔌', '⚡'], cleanse: true,
      desc: 'Caiu a luz, ele não. Recupera vida e limpa veneno, fogo, contagem e enfraquecimento.' },
    { id: 'bombada', name: 'Bombada Atômica', cost: 7, kind: 'attack', power: 45, vfx: 'atomicBomb', ult: true,
      effect: { type: 'poison', stacks: 3 },
      desc: 'Fica bombado, levanta uma bomba atômica no braço e arremessa. Cogumelo na arena inteira, e a radiação deixa 3 doses de veneno.' },
  ],
});

CHARACTERS.push({
  id: 'medeiros-ult',
  name: 'Ultimate Medeiros',
  title: 'Senhor da Gravidade',
  mythic: true,
  photo: 'ultimatemedeiros.png',
  face: { cx: .53, cy: .315, size: .3 },
  cardPos: '50% 28%',
  element: 'mitico',
  colors: { primary: '#0f1830', secondary: '#7fdcff', accent: '#ffd36a' },
  look: {
    build: 1, skin: '#e8b89c', hair: '#1e1512', hairStyle: 'short', beard: null,
    top: { type: 'hoodie', color: '#1a1a1f' }, pants: '#16161b', shoes: '#1f1f24',
    extras: ['upHood', 'slingBag', 'gravityRing', 'iceShards'],
  },
  hp: 165, atk: 22, def: 11,
  passive: { name: 'Campo Gravitacional', desc: 'Passiva: recebe 12% menos dano, ignora 25% da DEF e cada golpe tem 20% de chance de congelar.', mods: { reduction: .12, pierce: .25, chill: .2 } },
  abilities: [
    { id: 'pulso', name: 'Pulso Gravitacional', cost: 0, kind: 'attack', power: 13, vfx: 'gravPulse',
      desc: 'Fecha a mão e a gravidade em cima do adversário fica dez vezes maior por um segundo. Recupera +1 de energia.' },
    { id: 'gelo-eterno', name: 'Prisão de Gelo Eterno', cost: 3, kind: 'attack', power: 20, vfx: 'iceTomb',
      effect: { type: 'freeze', chance: .6 },
      desc: 'Lanças de gelo brotam do chão e fecham o adversário num cristal. 60% de chance de congelar (perde a vez).' },
    { id: 'absorver', name: 'Absorção de Escudo', cost: 4, kind: 'attack', power: 18, vfx: 'shieldAbsorb', absorbShield: true,
      desc: 'Atravessa qualquer escudo e puxa ele pra si. Sempre ganha um escudo; se o adversário tinha um, ainda recupera 18 de vida e +2✦.' },
    { id: 'supernova-insana', name: 'Supernova Insana', cost: 8, kind: 'attack', power: 74, vfx: 'onyxNova', ult: true,
      effect: { type: 'stun', chance: .35 },
      desc: 'O poder mais forte do Onyx: três estrelas nascem no céu, se fundem numa só e caem em cima do adversário. 35% de chance de atordoar.' },
  ],
});

/* Os Inéditos (personagens originais, sem foto) ficam em heroes.js. */
CHARACTERS.push(...HEROES);

/* ---------------------------------------------------------------- combos em dupla
   Cada personagem tem 2 ou mais parceiros. Com o parceiro vivo no time (na mão ou no
   banco), aparece o botão de combo: o parceiro entra junto e os dois fazem o
   golpe. hits/power valem para o golpe inteiro (como nos poderes). */
export const COMBOS = [
  { id: 'deploy-sv', pair: ['daniel', 'atm'], name: 'Deploy no SVCompras', power: 24, hits: 2,
    effect: { type: 'stun', chance: .3 },
    desc: 'O portal do ERP se abre e o meteoro do deploy de sexta cai por ele.' },
  { id: 'auditoria', pair: ['atm', 'paulo'], name: 'Auditoria do SVCompras', power: 12, hits: 4,
    effect: { type: 'stun', chance: .6 },
    desc: 'Reunião sem pauta seguida de multas do ERP caindo do céu. 60% de chance de atordoar.' },
  { id: 'cracha-executivo', pair: ['paulo', 'medeiros'], name: 'Crachá Executivo', power: 24, hits: 2,
    effect: { type: 'burn', chance: 1, turns: 3, dmg: 6 },
    desc: 'O crachá gigante prende o inimigo e o carro vem buzinando por cima. Queima por 3 turnos.' },
  { id: 'pedras-flamejantes', pair: ['medeiros', 'lucas'], name: 'Chuva de Pedras Flamejantes', power: 10, hits: 5,
    effect: { type: 'burn', chance: 1, turns: 3, dmg: 5 },
    desc: 'Meteoros de fogo e, no final, a pedra gigante do Lucas.' },
  { id: 'cachoeira-furiosa', pair: ['lucas', 'aoki'], name: 'Cachoeira Furiosa', power: 24, hits: 2,
    effect: { type: 'stun', chance: .35 },
    desc: 'Jato d\'água e um tsunami carregando pedras da cachoeira.' },
  { id: 'agua-eletricidade', pair: ['aoki', 'thiago'], name: 'Água e Eletricidade', power: 13, hits: 4,
    effect: { type: 'stun', chance: .5 },
    desc: 'Encharca o inimigo e desce três raios nele. 50% de chance de atordoar.' },
  { id: 'carregador-poste', pair: ['thiago', 'altieres'], name: 'Carregador no Poste', power: 13, hits: 4,
    effect: { type: 'charge', amount: 3 },
    desc: 'O poste dá o choque, chovem celulares carregados e o time recupera 3✦.' },
  { id: 'app-producao', pair: ['altieres', 'daniel'], name: 'App em Produção', power: 24, hits: 2,
    effect: { type: 'burn', chance: 1, turns: 3, dmg: 6 },
    desc: 'Note 7 explodindo e o meteoro do deploy de sexta logo atrás.' },
  { id: 'dois-reis', pair: ['lordv', 'floquinho'], name: 'Os Dois Reis', power: 26, hits: 2,
    effect: { type: 'leech', ratio: .4 },
    desc: 'Mãos de sombra prendem o inimigo e o planeta coroado cai em cima. Recupera 40% do dano.' },
  { id: 'inimigos-intimos', pair: ['floquinho', 'tuba'], name: 'Inimigos Íntimos', power: 13, hits: 4,
    effect: { type: 'stun', chance: .4 },
    desc: 'Os rivais brigam numa nuvem de poeira e o inimigo apanha no meio.' },
  { id: 'brinquedos-vivos', pair: ['tuba', 'johndoe'], name: 'Brinquedos Vivos', power: 17, hits: 3,
    desc: 'O John Doe arremessa o Tuba como uma bola, ele morde e depois vêm os 100 socos.' },
  { id: 'controle-na-mao', pair: ['johndoe', 'lordv'], name: 'Controle na Mão', power: 13, hits: 4,
    effect: { type: 'stun', chance: .3 },
    desc: 'O Lord V digita o código secreto no controle e o John Doe solta o Kamekamehooooo.' },
  { id: 'racha-japones', pair: ['joao', 'paulo'], name: 'Racha Japonês', power: 26, hits: 2,
    effect: { type: 'burn', chance: 1, turns: 3, dmg: 6 },
    desc: 'O carro do Paulo e o carro japonês do João apostam corrida e os dois batem no inimigo.' },
  { id: 'prova-de-calculo', pair: ['joao', 'lordv'], name: 'Prova de Cálculo', power: 12, hits: 4,
    effect: { type: 'stun', chance: .4 },
    desc: 'O Lord V faz chover questões de cálculo e o João corrige com a régua gigante. 40% de chance de atordoar.' },
  { id: 'tapao-eletrico', pair: ['leo', 'thiago'], name: 'Tapão Elétrico', power: 14, hits: 3,
    effect: { type: 'stun', chance: .5 },
    desc: 'O Thiago carrega a mão do Leo-San com dois raios e o tapão sai eletrificado. 50% de chance de atordoar.' },
  { id: 'garca-cachoeira', pair: ['leo', 'aoki'], name: 'Garça da Cachoeira', power: 28, hits: 2,
    desc: 'O tsunami do Aoki leva o adversário e a garça desce de dentro da onda com o chute.' },
  { id: 'mare-alta', pair: ['econogui', 'aoki'], name: 'Maré Alta', power: 24, hits: 2,
    effect: { type: 'weaken', amount: .35 },
    desc: 'O tridente do EconoGui puxa a maré e o Aoki completa com o tsunami. O próximo ataque do adversário causa 35% menos dano.' },
  { id: 'bolsa-valores', pair: ['econogui', 'paulo'], name: 'Crash da Bolsa', power: 13, hits: 3,
    desc: 'O Paulo convoca uma reunião de emergência e o EconoGui despeja dinheiro impresso na cabeça do adversário.' },
  { id: 'curto-circuito', pair: ['alexlei', 'thiago'], name: 'Curto-Circuito Controlado', power: 14, hits: 3,
    effect: { type: 'stun', chance: .45 },
    desc: 'O Thiago eletrifica o robô do Alex, que entra soltando raios. 45% de chance de atordoar.' },
  { id: 'firmware-sexta', pair: ['alexlei', 'daniel'], name: 'Firmware de Sexta', power: 24, hits: 2,
    desc: 'O Daniel sobe um firmware sem testar na torreta do Alex, que dispara tudo de uma vez.' },
  { id: 'trifasica', pair: ['anderson', 'thiago'], name: 'Gambiarra Trifásica', power: 13, hits: 4,
    steps: [['anderson', 'psuBlast', 1], ['thiago', 'poleStorm', 3]], effect: { type: 'stun', chance: .5 },
    desc: 'O Anderson explode a fonte e o Thiago puxa a energia direto de quatro postes. 50% de chance de atordoar.' },
  { id: 'guerra-quintal', pair: ['anderson', 'tussy'], name: 'Guerra Nuclear de Quintal', power: 26, hits: 2,
    steps: [['tussy', 'wormMissile', 1], ['anderson', 'atomicBomb', 1]], effect: { type: 'poison', stacks: 4 },
    desc: 'O míssel do Sargento marca o alvo e a bombada do Anderson termina o serviço. Aplica 4 doses de veneno.' },
  ...HERO_COMBOS,
];

/* Fases extras contam como o personagem original para os combos. */
export const baseId = c => c.comboAs || c.id;

export const RULES = {
  maxEnergy: 10,
  startEnergy: 1,
  energyPerTurn: 2,
  basicRefund: 1,
  shieldFactor: .4,
  critChance: .1,
  critMult: 1.5,
  elementMult: 1.25,
  swapPenalty: .2, // quem entra trocado causa 20% menos dano no próximo golpe
  comboCost: 7,
  extraTurnMax: 1,     // ações extras por turno (Sem Freio, Hora Extra)
  poisonDmg: 4,        // dano por dose de veneno, por turno
  poisonMax: 5,
  poisonTurns: 3,
  shatter: 1.5,        // quem acerta um congelado quebra o gelo e causa +50%
  streakMax: .4,
  counterPower: 9,     // força do contra-ataque
  rageGain: 170,       // % de fúria ganha ao perder a vida inteira
  rageDmg: .25,        // golpe em fúria: crítico garantido e +25% de dano
};

/* ---------------------------------------------------------------- chefões
   Batalha de Boss: as 3 cartas entram juntas (1 tanque na frente, 2 suportes
   atrás) e atacam uma de cada vez. O chefe age uma vez por rodada.
   target: 'one' (prefere o tanque) | 'support' (o suporte mais fraco) | 'weakest' | 'all' | 'self'
   weight: chance relativa de usar; special: golpes especiais, um a cada `specialEvery` turnos.
   actions: quantas vezes age por rodada; enrage: abaixo de `below` da vida fica mais forte. */
export const BOSSES = [
  {
    id: 'honrado',
    boss: true,
    name: 'O Honrado',
    title: 'Cavaleiro Real',
    art: knightPortrait(),
    face: { cx: .5, cy: .5, size: .5 },
    cardPos: '50% 40%',
    element: 'chefe',
    colors: { primary: '#c9d1da', secondary: '#ffd36a', accent: '#c8102e' },
    look: { knight: true, scale: 1.8 },
    difficulty: 3,
    hp: 700, atk: 22, def: 10,
    specialEvery: 4,
    passive: { name: 'Armadura Real', desc: 'Recebe 10% menos dano e resiste a atordoamento e Miguelagem (metade do efeito).', mods: { reduction: .1 } },
    abilities: [
      { id: 'corte-real', name: 'Corte Real', kind: 'attack', target: 'one', weight: 3, power: 22, vfx: 'knightSlash',
        desc: 'Um corte de espada largo e pesado.' },
      { id: 'investida', name: 'Investida do Cavaleiro', kind: 'attack', target: 'one', weight: 2, power: 25, vfx: 'knightCharge',
        effect: { type: 'stun', chance: .3 },
        desc: 'Avança com o escudo na frente. 30% de chance de atordoar.' },
      { id: 'lanca-luz', name: 'Lança de Luz', kind: 'attack', target: 'one', weight: 2, power: 24, vfx: 'lightSpear',
        effect: { type: 'burn', chance: 1, turns: 2, dmg: 6 },
        desc: 'Uma lança de luz desce do céu e queima o alvo.' },
      { id: 'duelo-honra', name: 'Duelo de Honra', kind: 'attack', target: 'support', weight: 2, power: 28, vfx: 'knightSlash',
        desc: 'Ignora o tanque e desafia o suporte mais fraco para um duelo.' },
      { id: 'giro', name: 'Giro da Espada', kind: 'attack', target: 'all', weight: 2, power: 13, vfx: 'knightSpin',
        desc: 'Gira a espada e acerta o time inteiro.' },
      { id: 'flechas', name: 'Chuva de Flechas Reais', kind: 'attack', target: 'all', weight: 2, power: 8, hits: 2, vfx: 'arrowRain',
        desc: 'Os arqueiros do rei cobrem o céu de flechas.' },
      { id: 'grito', name: 'Grito de Guerra', kind: 'attack', target: 'all', weight: 1, power: 8, vfx: 'warCry',
        effect: { type: 'stun', chance: .3 },
        desc: '"POR HONRA!" Pode atordoar qualquer um do time.' },
      { id: 'muralha', name: 'Muralha Real', kind: 'shield', target: 'self', weight: 1, vfx: 'shield',
        desc: 'Ergue o escudo real e reduz o próximo dano.' },
      { id: 'juramento', name: 'Juramento de Honra', kind: 'heal', target: 'self', weight: 1, power: 70, vfx: 'heal', glyphs: ['⚜️', '🛡️', '👑'],
        desc: 'Renova o juramento e recupera 70 de vida.' },
      { id: 'estandarte', name: 'Estandarte Real', kind: 'buff', target: 'self', weight: 1, atk: 4, max: 2, vfx: 'royalBanner',
        desc: 'Finca o estandarte do reino: +4 ATK (acumula 2 vezes).' },
    ],
    specials: [
      { id: 'julgamento', name: 'Julgamento Real', kind: 'attack', target: 'all', power: 24, vfx: 'royalJudgment', ult: true,
        desc: 'Uma espada dourada do tamanho de uma torre cai do céu no meio do time.' },
      { id: 'cavalaria', name: 'Cavalaria Fantasma', kind: 'attack', target: 'all', power: 12, hits: 2, vfx: 'phantomCavalry', ult: true,
        effect: { type: 'leech', ratio: .3 },
        desc: 'Cavaleiros fantasmas atravessam o time duas vezes. O Honrado recupera 30% do dano.' },
    ],
  },
  {
    id: 'void',
    boss: true,
    pixel: true,
    name: 'Entity of Void',
    title: 'A Entidade do Vazio',
    photo: 'BossVoid.png',
    face: { cx: .5, cy: .3, size: .4 },
    cardPos: '50% 35%',
    element: 'chefe',
    colors: { primary: '#1e003c', secondary: '#7a2bff', accent: '#ff1a3c' },
    look: { voxel: true, scale: 1.15 },
    difficulty: 5,
    hp: 950, atk: 21, def: 12,
    actions: 2,
    specialEvery: 3,
    enrage: { below: .5, atk: 5, specialEvery: 2, title: 'O VAZIO DESPERTA', desc: 'ficou mais forte' },
    passive: { name: 'Corpo do Vazio', desc: 'Age duas vezes por rodada, recebe 15% menos dano e resiste a atordoamento e Miguelagem. Abaixo de 50% de vida, o Vazio desperta: fica maior, mais forte e solta especiais com mais frequência.', mods: { reduction: .15 } },
    abilities: [
      { id: 'toque', name: 'Toque do Nada', kind: 'attack', target: 'one', weight: 3, power: 18, vfx: 'voidTendril',
        desc: 'Um tentáculo de pixels atravessa o alvo.' },
      { id: 'olhar', name: 'Olhar Carmesim', kind: 'attack', target: 'one', weight: 2, power: 19, vfx: 'crimsonGaze',
        effect: { type: 'stun', chance: .25 },
        desc: 'Os olhos vermelhos disparam dois lasers. 25% de chance de atordoar.' },
      { id: 'fragmentar', name: 'Fragmentação', kind: 'attack', target: 'support', weight: 2, power: 22, vfx: 'fragment',
        desc: 'Desmonta o suporte mais fraco em pixels e monta de volta, todo errado.' },
      { id: 'devorar', name: 'Devorar', kind: 'attack', target: 'one', weight: 2, power: 17, vfx: 'voidMaw',
        effect: { type: 'leech', ratio: .6 },
        desc: 'Uma boca de cubos morde o alvo. O Vazio recupera 60% do dano.' },
      { id: 'chuva-pixels', name: 'Chuva de Pixels', kind: 'attack', target: 'all', weight: 2, power: 7, hits: 2, vfx: 'pixelRain',
        desc: 'Cubos do vazio despencam em todo o time, duas vezes.' },
      { id: 'buraco-negro', name: 'Buraco Negro', kind: 'attack', target: 'all', weight: 2, power: 11, vfx: 'blackHole',
        desc: 'Um buraco negro puxa o time inteiro e colapsa em cima dele.' },
      { id: 'eco', name: 'Eco do Vazio', kind: 'attack', target: 'all', weight: 1, power: 7, vfx: 'voidEcho',
        effect: { type: 'drainAll', amount: 2 },
        desc: 'Ondas de vazio atravessam o time e sugam 2✦ de energia de cada um.' },
      { id: 'silencio', name: 'Silêncio Absoluto', kind: 'attack', target: 'all', weight: 1, power: 6, vfx: 'silence',
        effect: { type: 'stun', chance: .3 },
        desc: 'Tudo perde a cor e o som. 30% de chance de atordoar cada um.' },
    ],
    specials: [
      { id: 'colapso', name: 'Colapso Dimensional', kind: 'attack', target: 'all', power: 22, vfx: 'dimensionCollapse', ult: true,
        desc: 'O chão vira pixels, sobe num redemoinho e a dimensão inteira desaba em cima do time.' },
      { id: 'abismo', name: 'Abismo Eterno', kind: 'attack', target: 'all', power: 12, hits: 2, vfx: 'eternalAbyss', ult: true,
        effect: { type: 'stun', chance: .2 },
        desc: 'Dois olhos gigantes se abrem no céu e chovem lasers vermelhos no time.' },
      { id: 'apagar', name: 'Apagar', kind: 'attack', target: 'weakest', power: 30, vfx: 'erase', ult: true,
        execute: { below: .3, mult: 3 },
        desc: 'Uma mão de pixels desce e apaga o mais fraco da existência. Dano triplo em quem está abaixo de 30% de vida.' },
    ],
  },
  {
    id: 'bug',
    boss: true,
    hero: true, // sem foto: o retrato sai do boneco 3D
    name: 'O Bug do Sistema',
    title: 'O ParçaOS possuído',
    cardPos: '50% 30%',
    element: 'chefe',
    colors: { primary: '#3a1466', secondary: '#b18cff', accent: '#ff8a3d' },
    look: { bug: true, scale: 1.3 },
    difficulty: 4,
    hp: 720, atk: 19, def: 10,
    specialEvery: 3,
    hacks: true,
    enrage: { below: .45, atk: 4, specialEvery: 2, title: 'SEM BACKUP', desc: 'travou de vez' },
    passive: { name: 'Invasor de Tela', desc: 'Mexe na sua interface: embaralha os botões, estraga as cores e abre janelas de erro. Janela que sobrar tira vida.', mods: {} },
    abilities: [
      { id: 'estilhaco', name: 'Estilhaço de Janela', kind: 'attack', target: 'one', weight: 3, power: 18, vfx: 'windowShards',
        desc: 'Arremessa cinco janelas de erro no alvo.' },
      { id: 'clique', name: 'Clique Duplo', kind: 'attack', target: 'one', weight: 2, power: 22, vfx: 'cursorSlam',
        desc: 'Um cursor gigante clica duas vezes em cima do alvo.' },
      { id: 'gato-net', name: 'Gato de Internet', kind: 'attack', target: 'support', weight: 2, power: 16, vfx: 'cableDrain',
        effect: { type: 'leech', ratio: .7 },
        desc: 'Liga um cabo no suporte mais fraco e recupera 70% do dano.' },
      { id: 'chuva-aviso', name: 'Chuva de Aviso', kind: 'attack', target: 'all', weight: 2, power: 7, hits: 2, vfx: 'popupRain',
        desc: 'Janelas de erro caem em todo o time, duas vezes.' },
      { id: 'lag', name: 'Lag Geral', kind: 'attack', target: 'all', weight: 2, power: 8, vfx: 'lagWave',
        effect: { type: 'stun', chance: .25 },
        desc: 'O mundo trava e o dano chega todo de uma vez. 25% de chance de atordoar.' },
    ],
    specials: [
      { id: 'pane', name: 'Pane Geral', kind: 'attack', target: 'all', power: 23, vfx: 'systemCrash', ult: true,
        desc: 'A maior janela de erro do mundo tomba em cima do time.' },
      { id: 'spam', name: 'Tempestade de Spam', kind: 'attack', target: 'all', power: 8, hits: 3, vfx: 'spamStorm', ult: true,
        effect: { type: 'drainAll', amount: 2 },
        desc: 'Um furacão de janelas acerta três vezes e leva 2✦ de cada um.' },
    ],
  },
  /* ---- Modo História. `story`: só aparece na campanha; `locked`: só depois de vencer o final verdadeiro.
     flee: não morre, foge com 1 de vida · stagger: guarda que reduz o dano até levar 3 golpes (ou um
     supremo) na mesma rodada · celestial: fase invulnerável em que o time só se defende · taunts: falas
     que aparecem em letras vermelhas no meio da tela. */
  {
    id: 'onyx',
    boss: true,
    hero: true,
    story: true,
    name: 'Onyx',
    title: 'O Deus Insano',
    cardPos: '50% 25%',
    element: 'chefe',
    colors: { primary: '#15101d', secondary: '#ff2a4a', accent: '#9b5cff' },
    look: { onyx: true, scale: 1.35 },
    difficulty: 5,
    hp: 780, atk: 21, def: 11,
    specialEvery: 3,
    flee: true,
    enrage: { below: .5, atk: 4, specialEvery: 2, actions: 2, title: 'FÚRIA DO DEUS INSANO', desc: 'passou a agir duas vezes', voice: 'CHEGA DE JOGUINHOS! CONTEMPLEM A VERDADEIRA DANÇA DA MORTE!' },
    taunts: [
      { below: .8, text: 'VOCÊS SÃO OS VENCEDORES DO TORNEIO DE FORMIGAS?!' },
      { below: .25, text: 'EU SOU O CÓDIGO PRIMEIRO! VOCÊS SÃO SÓ UMA VERSÃO!' },
    ],
    passive: { name: 'Tirano de Obsidiana', desc: 'Recebe 15% menos dano e não tem fraqueza. Abaixo de 50% de vida age duas vezes por rodada. Cada Estandarte da Loucura dá +4 de ATK até alguém quebrar.', mods: { reduction: .15 } },
    abilities: [
      { id: 'corte-obsidiana', name: 'Corte de Obsidiana', kind: 'attack', target: 'one', weight: 3, power: 23, vfx: 'obsidianSlash',
        effect: { type: 'burn', chance: 1, turns: 2, dmg: 6 },
        desc: 'Uma meia-lua vermelha corta o alvo e deixa a ferida queimando.' },
      { id: 'estandarte-loucura', name: 'Estandarte da Loucura', kind: 'buff', target: 'self', weight: 2, atk: 4, max: 3, vfx: 'madBanner', breakable: true,
        desc: 'Finca um estandarte do olho aberto: +4 ATK enquanto ninguém gastar uma ação para quebrar.' },
      { id: 'estilhacos', name: 'Chuva de Estilhaços', kind: 'attack', target: 'all', weight: 2, power: 9, vfx: 'shardRain',
        effect: { type: 'drainAll', amount: 1 },
        desc: 'Lascas de obsidiana caem no time inteiro e roubam 1✦ de cada um.' },
      { id: 'esmagamento', name: 'Esmagamento de Armadura', kind: 'attack', target: 'all', weight: 2, power: 12, vfx: 'armorSlam',
        effect: { type: 'stun', chance: .2 },
        desc: 'Salta e afunda o chão da arena. 20% de chance de atordoar cada um.' },
      { id: 'olhar-tirano', name: 'Sentença do Tirano', kind: 'attack', target: 'support', weight: 2, power: 24, vfx: 'obsidianSlash',
        desc: 'Ignora o tanque e corta o suporte mais fraco.' },
      { id: 'olhar-aniquilador', name: 'Olhar Aniquilador', kind: 'attack', target: 'all', weight: 2, power: 11, vfx: 'annihilationBeam',
        effect: { type: 'burn', chance: 1, turns: 2, dmg: 4 },
        desc: 'Os olhos do elmo disparam um laser gigante que varre o time inteiro e deixa queimaduras.' },
      { id: 'tempestade-rubra', name: 'Tempestade Rubra', kind: 'attack', target: 'all', weight: 2, power: 6, hits: 2, vfx: 'crimsonStorm',
        effect: { type: 'stun', chance: .15 },
        desc: 'Nuvens vermelhas fecham o céu e dois raios caem em cada um. 15% de chance de atordoar.' },
    ],
    specials: [
      { id: 'danca-morte', name: 'Dança da Morte', kind: 'attack', target: 'all', power: 10, hits: 2, vfx: 'deathDance', ult: true,
        effect: { type: 'weaken', amount: .25 },
        desc: 'Gira no centro da arena soltando espirais de projéteis. Quem é atingido causa 25% menos no próximo golpe.' },
      { id: 'sol-negro', name: 'Sol Negro', kind: 'attack', target: 'all', power: 14, vfx: 'blackSun', ult: true,
        desc: 'Ergue um sol de obsidiana sobre a arena, puxa raios do céu e faz ele explodir em cima do time.' },
    ],
  },
  {
    id: 'onyx-exaltado',
    boss: true,
    hero: true,
    locked: true,
    name: 'Onyx Exaltado',
    title: 'O Deus Insano · Santuário',
    cardPos: '50% 25%',
    element: 'chefe',
    colors: { primary: '#0b0716', secondary: '#ffd36a', accent: '#9b5cff' },
    look: { onyx: true, exalted: true, scale: 1.45 },
    difficulty: 5,
    hp: 1250, atk: 22, def: 12,
    actions: 2,
    specialEvery: 3,
    stagger: { reduction: .3, hits: 3, bonus: .25 },
    celestial: { below: .4, turns: 2,
      move: { id: 'celestial', name: 'CELESTIAL', kind: 'attack', target: 'all', power: 11, vfx: 'celestialStorm', ult: true,
        desc: 'Quatro portais estelares disparam espirais de luz e trevas.' } },
    taunts: [
      { below: .75, text: 'BRINQUEDOS QUEBRADOS! EU VOU DELETAR VOCÊS DA MEMÓRIA!' },
      { below: .5, text: 'SINTAM O PESO DE MIL VERSÕES APAGADAS!' },
      { below: .1, text: 'NÃO... ISSO NÃO PODE SER! EU SOU UM DEUS! EU—' },
    ],
    passive: { name: 'Postura Exaltada', desc: 'Age duas vezes por rodada e não se atordoa. Recebe 30% menos dano até levar 3 golpes (ou um supremo) na mesma rodada: aí a guarda quebra e ele fica vulnerável. Aos 40% de vida entra na fase CELESTIAL.', mods: { stunImmune: true } },
    abilities: [
      { id: 'lamina-deus', name: 'Lâmina do Deus Insano', kind: 'attack', target: 'one', weight: 3, power: 25, pierce: .4, vfx: 'godBlade',
        desc: 'Uma espada de luz do tamanho de um prédio. Ignora 40% da defesa.' },
      { id: 'tres-aneis', name: 'Fúria dos Três Anéis', kind: 'attack', target: 'all', weight: 2, power: 7, hits: 3, vfx: 'threeRings',
        desc: 'Três anéis dourados abrem em espiral e acertam o time inteiro.' },
      { id: 'decreto', name: 'Decreto de Deleção', kind: 'attack', target: 'richest', weight: 2, power: 30, vfx: 'deletionDecree',
        desc: 'Um carimbo de luz cai em quem tem mais energia guardada.' },
      { id: 'estilhacos-x', name: 'Chuva de Estilhaços', kind: 'attack', target: 'all', weight: 1, power: 9, vfx: 'shardRain',
        effect: { type: 'drainAll', amount: 1 },
        desc: 'Lascas de luz caem no time e roubam 1✦ de cada um.' },
      { id: 'mil-laminas', name: 'Juízo das Mil Lâminas', kind: 'attack', target: 'all', weight: 2, power: 7, hits: 2, vfx: 'thousandBlades', gold: true,
        desc: 'Uma coroa de espadas gigantes sai de uma fenda no céu e crava no time; a última, colossal, cai no meio de todos.' },
      { id: 'raio-celestial', name: 'Raio Celestial', kind: 'attack', target: 'all', weight: 2, power: 11, vfx: 'annihilationBeam', gold: true,
        desc: 'Um laser dourado sai dos olhos e varre a arena de ponta a ponta.' },
    ],
    specials: [
      { id: 'danca-exaltada', name: 'Dança dos Céus Caídos', kind: 'attack', target: 'all', power: 11, hits: 2, vfx: 'deathDance', gold: true, ult: true,
        effect: { type: 'weaken', amount: .25 },
        desc: 'A Dança da Morte, agora em ouro: espirais que enfraquecem o próximo golpe de cada um.' },
      { id: 'supernova', name: 'Supernova Insana', kind: 'attack', target: 'all', power: 15, vfx: 'blackSun', gold: true, ult: true,
        desc: 'Três estrelas giram sobre a arena, viram uma só e explodem em cima do time.' },
    ],
  },
];

const CUSTOM = new Map(); // cartas criadas pelo jogador (creator.js)
export const setCustom = list => { CUSTOM.clear(); for (const c of list) CUSTOM.set(c.id, c); };
export const customCards = () => [...CUSTOM.values()];
const EXTRA = new Map(); // cartas montadas pelo Modo História (Sombras de Obsidiana)
export const addStoryCard = c => { EXTRA.set(c.id, c); return c; };
export const byId = id => CHARACTERS.find(c => c.id === id) || CUSTOM.get(id) || EXTRA.get(id);
export const bossById = id => BOSSES.find(b => b.id === id);
export const photoUrl = c => c.art || PHOTO_DIR + c.photo;

/* Personagens com logo no lugar do rosto: recorta o logo e redesenha o retrato. */
export const artReady = Promise.all([
  ...CHARACTERS.filter(c => c.look.entity && c.photo).map(async c => {
    try {
      c.logo = await loadLogo(PHOTO_DIR + c.photo);
      c.art = atmPortrait(c.logo);
    } catch {
      console.warn(`Logo não encontrado: ${c.photo}`);
    }
  }),
  // chefes feitos de pixel art: a grade de pixels vira o corpo de cubos
  ...BOSSES.filter(b => b.look.voxel).map(async b => {
    try {
      b.voxels = await loadPixelGrid(PHOTO_DIR + b.photo);
    } catch {
      console.warn(`Pixel art não encontrada: ${b.photo}`);
    }
  }),
]);
