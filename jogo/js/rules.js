/* ==========================================================================
   Regras malucas do Draft (e do último andar da Torre). Cada uma mexe em `mod`,
   que game.js consulta no dano, na cura, na energia e na entrada das cartas.

   start / perTurn     energia inicial e energia extra por turno
   onlyUlt             ataques só com golpe supremo (o grátis vale se não der)
   elem                multiplica o dano de um elemento: { fogo: 2 }
   elemMult / noElem   força da vantagem de elemento / desliga a vantagem
   dmg heal hp         dano somado, multiplicador de cura e de vida máxima
   cards / deal        cartas de power-up por turno a mais / na mão inicial
   mods                somados aos itens de todo mundo (ver items.js)
   size                tamanho dos bonecos (só visual)
   clash               duas regras com a mesma etiqueta nunca saem juntas
   ========================================================================== */

export const RULESET = [
  { id: 'rico', icon: '💰', name: 'Todo mundo rico', desc: 'Os dois começam com 10✦', clash: 'energia', mod: { start: 10 } },
  { id: 'turbo', icon: '⚡', name: 'Tomada 220', desc: '+2✦ por turno para todo mundo', clash: 'energia', mod: { perTurn: 2 } },
  { id: 'supremo', icon: '🌟', name: 'Só golpe supremo', desc: 'Ataque só com supremo. A energia enche todo turno', clash: 'energia', mod: { onlyUlt: true, start: 8, perTurn: 8 } },
  { id: 'inferno', icon: '🔥', name: 'Inferno na arena', desc: 'Fogo causa o dobro de dano', clash: 'elemento', mod: { elem: { fogo: 2 } } },
  { id: 'dia-raio', icon: '🌩️', name: 'Dia de temporal', desc: 'Raio e Água causam +50% de dano', clash: 'elemento', mod: { elem: { raio: 1.5, agua: 1.5 } } },
  { id: 'guerra', icon: '☯️', name: 'Guerra dos elementos', desc: 'Vantagem de elemento vale +75%', clash: 'elemento', mod: { elemMult: 1.75 } },
  { id: 'cego', icon: '🫥', name: 'Elemento desligado', desc: 'Ninguém tem vantagem nem fraqueza', clash: 'elemento', mod: { noElem: true } },
  { id: 'vidro', icon: '🪟', name: 'Todo mundo de vidro', desc: 'Metade da vida e +25% de dano', clash: 'vida', mod: { hp: .5, dmg: .25 } },
  { id: 'gigante', icon: '🦖', name: 'Festa dos gigantes', desc: '+50% de vida. E de tamanho', clash: 'vida', mod: { hp: 1.5, size: 1.4 } },
  { id: 'miniatura', icon: '🐜', name: 'Miniaturas', desc: 'Pequenos e lisos: +20% de esquiva', clash: 'vida', mod: { size: .62, mods: { dodge: .2 } } },
  { id: 'critico', icon: '🎯', name: 'Mira de aimbot', desc: '+35% de chance de crítico', mod: { mods: { crit: .35 } } },
  { id: 'farmacia', icon: '🚫', name: 'Farmácia fechada', desc: 'Ninguém consegue se curar', clash: 'cura', mod: { heal: 0 } },
  { id: 'vampiro', icon: '🧛', name: 'Hora do vampiro', desc: 'Todo golpe rouba 25% de vida', clash: 'cura', mod: { mods: { lifesteal: .25 } } },
  { id: 'cartas', icon: '🃏', name: 'Chuva de cartas', desc: 'Começa com 5 power-ups e ganha 2 por turno', mod: { cards: 1, deal: 2 } },
  { id: 'rua', icon: '👊', name: 'Briga de rua', desc: 'O golpe grátis causa o dobro de dano', mod: { mods: { basic: 1 } } },
  { id: 'veneno', icon: '🧪', name: 'Água da bica', desc: 'Todo golpe tem 30% de chance de envenenar', mod: { mods: { venom: .3 } } },
  { id: 'escudo', icon: '🛡️', name: 'Capacete obrigatório', desc: 'Todo mundo entra em campo com escudo', mod: { mods: { startShield: true } } },
  { id: 'duas', icon: '⏩', name: 'Café no bebedouro', desc: '25% de chance de agir duas vezes', mod: { mods: { extraTurn: .25 } } },
];
export const ruleById = id => RULESET.find(r => r.id === id);

export function drawRules(n, random = Math.random) {
  const out = [];
  for (let guard = 0; out.length < n && guard < 200; guard++) {
    const r = RULESET[Math.floor(random() * RULESET.length)];
    if (!out.includes(r) && !(r.clash && out.some(o => o.clash === r.clash))) out.push(r);
  }
  return out;
}

/* Junta as regras num objeto só. */
export function mergeRules(rules) {
  const m = { mods: {}, rules };
  for (const { mod } of rules) {
    for (const [k, v] of Object.entries(mod)) {
      if (k === 'mods') for (const [a, b] of Object.entries(v)) m.mods[a] = typeof b === 'boolean' ? b : (m.mods[a] || 0) + b;
      else if (k === 'hp' || k === 'size' || k === 'heal') m[k] = (m[k] ?? 1) * v;
      else if (k === 'dmg' || k === 'perTurn' || k === 'cards' || k === 'deal') m[k] = (m[k] || 0) + v;
      else if (k === 'elem') m.elem = { ...m.elem, ...v };
      else m[k] = v;
    }
  }
  return m;
}
