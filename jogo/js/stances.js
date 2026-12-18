/* ==========================================================================
   Posturas: Ataque, Defesa, Reflexão e Equilibrado, com uma roda de
   vantagem e fraqueza, mais posturas especiais para Míticos, Lendários,
   Realeza, Caçador, cartas de duas fases e chefes.

   Toda postura tem um "tipo" na roda (atk, def, ref, bal). As especiais
   contam como um desses tipos, então nunca ficam sem fraqueza.

   Campos dos efeitos (todos opcionais):
     dealt / taken    +/- % de dano causado / recebido
     crit / dodge     chance extra de crítico / esquiva
     def              DEF extra       pierce   ignora % da DEF do alvo
     reflect          devolve % do dano sofrido
     energyTurn       ✦ extra por turno       energyEvery  +1✦ a cada N turnos
     energyOnHit      ✦ ao sofrer golpe direto (hitCap por rodada)
     blockEnergy      +1✦ ao segurar golpe forte (dano bruto acima disso)
     regen            vida por turno          noHeal       não pode se curar
     counter          { dmg, stun } contra-golpe ao sofrer golpe direto
     lowHp            { below, dmg } dano extra em alvo abaixo de X de vida
     focus            dano extra no golpe se não estiver atordoado
     extraTurn        chance extra de agir de novo
     rewind           devolve 30% do dano grande sofrido no turno do rival
     ultStack         cada turno na postura soma isso no próximo supremo
     drainPaid        tira 1✦ de quem gastar energia num golpe contra você
     drain            chance de roubar 1✦ a cada golpe
     lifesteal        roubo de vida extra
     stackAtk         +ATK a cada golpe que acerta (zera ao sair)
     shieldEnergy     +1✦ ao quebrar um escudo
     ignoreShield     escudo do alvo não segura o golpe
     vsElite          dano extra contra Realeza, Lendários e Míticos
     noDodge          perde a esquiva da passiva
     rageHit          Fúria extra por golpe dado
     firstHit         reduz o primeiro golpe sofrido em cada rodada
     cleanse          tira 1 turno de queimadura/veneno por turno
     lateDmg          { from, dmg } dano extra a partir do turno X
     doomStretch      ao entrar, a Bomba-Relógio no rival ganha +1 turno
   ========================================================================== */

export const TYPES = ['atk', 'def', 'ref', 'bal'];

export const BASE = {
  atk: {
    id: 'atk', type: 'atk', icon: '⚔️', name: 'Ataque', color: '#ff6a3a', sound: 'stanceAtk',
    dealt: .2, crit: .1, taken: .15,
    desc: '+20% de dano e +10% de crítico, mas recebe +15% de dano.',
  },
  def: {
    id: 'def', type: 'def', icon: '🛡️', name: 'Defesa', color: '#5aa8ff', sound: 'stanceDef',
    taken: -.25, def: 3, dealt: -.15, blockEnergy: 20,
    desc: '−25% de dano recebido e +3 DEF, mas causa −15%. Segurar um golpe forte dá +1✦.',
  },
  ref: {
    id: 'ref', type: 'ref', icon: '🪞', name: 'Reflexão', color: '#b97aff', sound: 'stanceRef',
    taken: -.1, reflect: .25, dealt: -.1, energyTurn: 1, energyOnHit: 1, hitCap: 2,
    desc: 'Devolve 25% do dano sofrido e −10% de dano recebido. +1✦ por turno e +1✦ a cada golpe que leva (até +2 por rodada). Causa −10%.',
  },
  bal: {
    id: 'bal', type: 'bal', icon: '⚖️', name: 'Equilibrado', color: '#ffe08a', sound: 'stanceBal',
    dealt: .08, taken: -.08, crit: .05, dodge: .05, energyEvery: 2,
    desc: 'Um pouco de cada: +8% de dano, −8% de dano recebido, +5% de crítico e esquiva. +1✦ a cada 2 turnos.',
  },
};

const TYPE_NAME = { atk: 'Ataque', def: 'Defesa', ref: 'Reflexão', bal: 'Equilibrado' };

/* Posturas especiais por carta (2 cada). Recarga de 2 turnos depois de sair. */
const sp = (o) => ({ special: true, cooldown: 2, sound: 'stanceSpecial', ...o });
export const SPECIAL = {
  leo: [
    sp({ id: 'garca', type: 'ref', icon: '🦢', name: 'Garça Imóvel', color: '#9fe8ff', dodge: .25, focus: .3,
      desc: '+25% de esquiva. Se não estiver atordoado, o próximo golpe causa +30%.' }),
    sp({ id: 'dragao', type: 'def', icon: '🥋', name: 'Dragão de Pedra', color: '#c9a36b', taken: -.25, counter: { dmg: 8, stun: .15 },
      desc: '−25% de dano recebido. Todo golpe direto sofrido devolve um tapão de 8 (15% de atordoar).' }),
  ],
  astra: [
    sp({ id: 'horizonte', type: 'ref', icon: '🕳️', name: 'Horizonte de Eventos', color: '#7a5cff', energyTurn: 1, drainPaid: 1, ultStack: .1,
      desc: 'Rouba 1✦ de quem gastar energia te atacando, +1✦ por turno e cada turno aqui soma +10% no próximo Último Amanhecer.' }),
    sp({ id: 'supernova-p', type: 'atk', icon: '☀️', name: 'Núcleo de Supernova', color: '#ffb347', dealt: .35, pierce: .3, taken: .25, noHeal: true,
      desc: '+35% de dano e ignora 30% da DEF, mas recebe +25% e não pode se curar.' }),
  ],
  joao: [
    sp({ id: 'malha', type: 'atk', icon: '📐', name: 'Malha Refinada', color: '#ffe27a', lowHp: { below: .6, dmg: .25 }, crit: .15,
      desc: '+25% de dano em quem está abaixo de 60% de vida e +15% de crítico.' }),
    sp({ id: 'naoincomodar', type: 'def', icon: '🔕', name: 'Modo Não Incomodar', color: '#8fd3ff', taken: -.2, regen: 6, cleanse: true,
      desc: '−20% de dano recebido, +6 de vida por turno e tira 1 turno de queimadura e veneno.' }),
  ],
  tique: [
    sp({ id: 'pendulo', type: 'bal', icon: '⚡', name: 'Pêndulo Acelerado', color: '#ffd84a', extraTurn: .2, energyTurn: 1, taken: .15,
      desc: '+20% de chance de agir de novo e +1✦ por turno, mas recebe +15% de dano.' }),
    sp({ id: 'marcha', type: 'def', icon: '⏪', name: 'Marcha Reversa', color: '#c6a2ff', rewind: true, doomStretch: true,
      desc: 'Se levar mais de 35 de dano no turno do rival, recupera 30% disso. Ao entrar, a Bomba-Relógio no rival ganha +1 turno.' }),
  ],
  floquinho: [
    sp({ id: 'majestade', type: 'ref', icon: '👑', name: 'Majestade Intocável', color: '#ffd24a', regen: 5, dodge: .15,
      desc: 'Regeneração dobrada (+5 por turno) e +15% de esquiva. O Tuba ignora essa esquiva.' }),
    sp({ id: 'furia-piscina', type: 'atk', icon: '🦴', name: 'Fúria do Dono da Piscina', color: '#ff8a3d', dealt: .25, rageHit: 15, noDodge: true, noRegen: true,
      desc: 'Troca a regeneração por +25% de dano e +15 de Fúria por golpe, mas perde a esquiva.' }),
  ],
  tuba: [
    sp({ id: 'aguas', type: 'atk', icon: '🌊', name: 'Caça em Águas Profundas', color: '#3ec8ff', pierce: .5, ignoreShield: true, vsElite: .2, blockHeal: true,
      desc: 'Ignora 50% da DEF e os escudos, +20% contra Realeza, Lendários e Míticos, e quem leva o golpe não se cura na próxima vez.' }),
    sp({ id: 'frenesi', type: 'atk', icon: '🩸', name: 'Frenesi de Sangue', color: '#ff3b5c', stackAtk: 3, shieldEnergy: true, taken: .2,
      desc: '+3 de ATK a cada golpe que acerta (zera ao sair) e +1✦ ao quebrar um escudo. Recebe +20%.' }),
  ],
  johndoe: [
    sp({ id: 'spawn', type: 'def', icon: '🧱', name: 'Spawn Protection', color: '#ffd84a', firstHit: .3, energyOnHit: 1, hitCap: 2,
      desc: 'O primeiro golpe de cada rodada causa −30% e cada golpe sofrido dá +1✦ (até 2), preparando a Fase 2.' }),
  ],
  johndoe2: [
    sp({ id: 'virus', type: 'ref', icon: '🌑', name: 'Vírus Lunar', color: '#8a4dff', lifesteal: .13, drain: .3, taken: .15,
      desc: 'Roubo de vida sobe de 15% para 28% e cada golpe tem 30% de chance de drenar 1✦. Recebe +15%.' }),
  ],
  atm: [
    sp({ id: 'auditoria', type: 'ref', icon: '🧾', name: 'Auditoria Fiscal', color: '#7dffea', drain: .5, reflect: .1,
      desc: 'Cada golpe tem 50% de chance de drenar 1✦ e devolve 10% do dano sofrido.' }),
    sp({ id: 'fechamento', type: 'atk', icon: '📆', name: 'Fechamento Forçado', color: '#ff9d4d', lateDmg: { from: 4, dmg: .25 }, taken: .1,
      desc: 'A partir do 4º turno da luta, +25% de dano. Recebe +10%.' }),
  ],
  kaio: [
    sp({ id: 'vazio-infinito', type: 'def', icon: '♾️', name: 'Vazio Infinito', color: '#7fe8ff', dodge: .15, taken: -.15,
      desc: '+15% de esquiva e −15% de dano recebido: o golpe nunca chega a encostar.' }),
  ],
  'medeiros-ult': [
    sp({ id: 'singularidade', type: 'atk', icon: '🌀', name: 'Singularidade', color: '#7a5cff', dealt: .25, pierce: .25, ignoreShield: true, taken: .15,
      desc: '+25% de dano, ignora mais 25% da DEF e atravessa escudos. Recebe +15%.' }),
    sp({ id: 'zero-absoluto', type: 'def', icon: '❄️', name: 'Zero Absoluto', color: '#7fdcff', taken: -.25, counter: { dmg: 8, stun: .2 },
      desc: '−25% de dano recebido e devolve um golpe de gelo em quem bater (20% de chance de atordoar).' }),
  ],
};
// chefes: uma postura própria cada, que a IA anuncia no banner
const BOSS = {
  honrado: sp({ id: 'juramento', type: 'def', icon: '🛡️', name: 'Juramento de Ferro', color: '#ffd36a', taken: -.3, counter: { dmg: 10, stun: .1 }, cooldown: 0,
    desc: '−30% de dano recebido e devolve um golpe de escudo em quem bater.' }),
  void: sp({ id: 'abismo', type: 'ref', icon: '🌀', name: 'Abismo', color: '#7a2bff', reflect: .3, drain: .3, cooldown: 0,
    desc: 'Devolve 30% do dano e pode drenar energia.' }),
  bug: sp({ id: 'overflow', type: 'atk', icon: '💥', name: 'Overflow', color: '#ff1a3c', dealt: .3, taken: .2, cooldown: 0,
    desc: '+30% de dano, recebe +20%.' }),
  onyx: sp({ id: 'supernova-onyx', type: 'atk', icon: '☀️', name: 'Postura de Supernova', color: '#ff2a4a', dealt: .3, pierce: .2, taken: .15, cooldown: 0,
    desc: '+30% de dano e ignora 20% da DEF, recebe +15%.' }),
  'onyx-exaltado': sp({ id: 'trono', type: 'ref', icon: '👁️', name: 'Trono Celestial', color: '#ffd36a', reflect: .3, taken: -.1, cooldown: 0,
    desc: 'Devolve 30% do dano e recebe −10%.' }),
};

const baseId = c => c?.comboAs || c?.id || '';

/* Posturas que a carta pode usar: as 4 base e as especiais dela. */
export function stancesOf(char) {
  const id = baseId(char);
  const extra = SPECIAL[id] || (char?.boss && BOSS[id] ? [BOSS[id]] : []);
  return [...Object.values(BASE), ...extra];
}

export function stanceOf(char, id) {
  return stancesOf(char).find(s => s.id === id) || BASE.bal;
}

/* Roda: quem vence quem (do ponto de vista de "mine" contra "foe").
   ⚔️ > 🛡️ > 🪞 > ⚔️ e, de leve, ⚔️ > ⚖️ > 🪞. */
const BEATS = { atk: ['def'], def: ['ref'], ref: ['atk'], bal: ['ref'] };
const LIGHT = { atk: ['bal'], bal: ['ref'] };
export function relation(mine, foe) {
  const a = mine.type, b = foe.type;
  if (BEATS[a]?.includes(b)) return { k: 'win', light: !!LIGHT[a]?.includes(b) };
  if (BEATS[b]?.includes(a)) return { k: 'lose', light: !!LIGHT[b]?.includes(a) };
  if (LIGHT[a]?.includes(b)) return { k: 'win', light: true };
  if (LIGHT[b]?.includes(a)) return { k: 'lose', light: true };
  return { k: 'neutral', light: false };
}

export function relationLabel(mine, foe) {
  const r = relation(mine, foe);
  if (r.k === 'win') return { cls: 'win', text: r.light ? '🟢 Vantagem leve' : '🟢 Vantagem' };
  if (r.k === 'lose') return { cls: 'lose', text: r.light ? '🔴 Fraqueza leve' : '🔴 Fraqueza' };
  return { cls: 'neutral', text: '⚪ Neutro' };
}

/* Efeito do confronto em um golpe (quem bate × quem apanha). */
export function clash(att, def) {
  const a = att.type, d = def.type;
  const r = { dmg: 1, ignoreDef: false, reflect: 1, reflectEnergy: 0, noHitEnergy: false, note: '' };
  if (a === 'atk' && d === 'def') Object.assign(r, { dmg: 1.25, ignoreDef: true, note: 'Quebra de Guarda!' });
  else if (a === 'atk' && d === 'ref') Object.assign(r, { dmg: .8, reflect: 2, reflectEnergy: 2, note: 'Contragolpe!' });
  else if (a === 'atk' && d === 'bal') Object.assign(r, { dmg: 1.12, note: 'Pressão Bruta' });
  else if (a === 'def' && d === 'ref') Object.assign(r, { dmg: 1.1, reflect: 0, noHitEnergy: true, note: 'Paciência Fria' });
  else if (a === 'bal' && d === 'ref') Object.assign(r, { reflect: .5, note: 'Ritmo Quebrado' });
  return r;
}

export const typeName = t => TYPE_NAME[t];
