/* ==========================================================================
   Cartas, elementos e habilidades.

   Para adicionar um amigo: coloque a foto em ../Photos/ e crie uma entrada
   em CHARACTERS.
   - face:  onde está o rosto na foto (frações de 0 a 1). cx/cy = centro do
            rosto, size = largura do recorte em relação à largura da foto.
   - look:  como o boneco 3D se veste (veja fighter.js).
     build    largura do corpo (1 = normal)       skin   cor da pele
     hair     cor do cabelo                         hairStyle short|spiky|swept|buzz|curly
     beard    cor da barba (ou null)                top    { type: tee|hoodie|shirt|jacket, color, inner }
     pants / shoes                                  extras  headset, backpack, lanyard, tie,
                                                            headband, codeScreens, waterOrbs, briefcase
   ========================================================================== */

import { atmPortrait, loadLogo } from './art.js';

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
};

// Cada elemento vence o próximo da roda: Raio > Água > Fogo > Cósmico > Terra > Sombra > Raio.
export const ELEMENT_CYCLE = ['raio', 'agua', 'fogo', 'cosmo', 'terra', 'sombra'];
export const BEATS = Object.fromEntries(ELEMENT_CYCLE.map((e, i) => [e, ELEMENT_CYCLE[(i + 1) % ELEMENT_CYCLE.length]]));

/* Habilidades
   kind:   'attack' | 'heal' | 'shield'
   power:  força de cada golpe (dano ≈ power × ATK/12 − DEF×0,6)
   hits:   quantos golpes
   ult:    golpe supremo (cut-in de anime + câmera cinematográfica)
   vfx:    efeito 3D (ver Arena.play)
   effect: { type: 'stun' | 'burn' | 'backfire', chance, turns, dmg }            */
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

/* ---------------------------------------------------------------- combos em dupla
   Cada personagem tem 2 parceiros. Com o parceiro vivo no time (na mão ou no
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
};

export const byId = id => CHARACTERS.find(c => c.id === id);
export const photoUrl = c => c.art || PHOTO_DIR + c.photo;

/* Personagens com logo no lugar do rosto: recorta o logo e redesenha o retrato. */
export const artReady = Promise.all(CHARACTERS.filter(c => c.look.entity && c.photo).map(async c => {
  try {
    c.logo = await loadLogo(PHOTO_DIR + c.photo);
    c.art = atmPortrait(c.logo);
  } catch {
    console.warn(`Logo não encontrado: ${c.photo}`);
  }
}));
