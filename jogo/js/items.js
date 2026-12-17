/* ==========================================================================
   Itens equipáveis. Cada personagem leva até MAX_ITEMS itens diferentes.
   `mods` soma com os outros itens do mesmo personagem (ver aggregateMods):
   números somam, booleanos viram "verdadeiro se algum item tiver".

   atk / def / hp     somam aos atributos base
   dmg                +% de dano em tudo (0.15 = +15%)
   crit / critMult    chance de crítico (+) e multiplicador extra do crítico
   double             chance de cada golpe causar dano em dobro
   firstStrike        primeiro ataque do lutador causa dano em dobro
   lifesteal          fração do dano causado que vira vida
   hitHeal            vida recuperada a cada golpe que acerta
   basic / ult        +% de dano no ataque básico / no golpe supremo
   execute            +% de dano contra inimigos com menos de 35% de vida
   reduction          fração do dano recebido que é ignorada
   thorns             fração do dano recebido devolvida ao atacante
   dodge              chance de esquivar de cada golpe
   startShield        entra em campo com escudo
   extraLife          sobrevive uma vez a um golpe fatal com 1 de vida
   stunImmune / burnImmune
   regen              vida recuperada no início de cada turno
   energyOnSummon     energia extra ao entrar em campo
   energyPerTurn      energia extra por turno
   healBonus          +% nas curas
   discount           poderes custam menos energia (mínimo 1)
   elemBonus          vantagem de elemento mais forte e sem desvantagem
   status             +chance de atordoar/queimar; metade da chance de dar ruim
   ignite             chance de queimar o alvo em qualquer ataque
   extraTurn          chance de agir duas vezes no turno
   venom              chance de envenenar o alvo em qualquer ataque
   rage               +% de fúria ganha ao levar dano
   legacy             ao cair, o time ganha energia e o próximo entra com escudo
   ========================================================================== */

export const MAX_ITEMS = 6;

export const CATEGORIES = {
  atk: { name: 'Ataque', icon: '⚔️', color: '#ff6a5d' },
  def: { name: 'Defesa', icon: '🛡️', color: '#5aa2ff' },
  sup: { name: 'Assistência', icon: '✨', color: '#74f0c4' },
};

export const ITEMS = [
  // ---------------------------------------------------------------- ataque
  { id: 'teclado', cat: 'atk', icon: '⌨️', name: 'Teclado Mecânico RGB', desc: '+3 de ATK', mods: { atk: 3 } },
  { id: 'energetico', cat: 'atk', icon: '🥤', name: 'Energético de 2 Litros', desc: '+15% de dano em tudo', mods: { dmg: .15 } },
  { id: 'dado', cat: 'atk', icon: '🎲', name: 'Dado Viciado', desc: '+15% de chance de crítico', mods: { crit: .15 } },
  { id: 'martelo', cat: 'atk', icon: '🔨', name: 'Martelo do Deploy', desc: 'Críticos causam dano dobrado (×2 em vez de ×1,5)', mods: { critMult: .5 } },
  { id: 'espelho', cat: 'atk', icon: '🪞', name: 'Espelho Duplicador', desc: '20% de chance de cada golpe causar dano em dobro', mods: { double: .2 } },
  { id: 'cafe', cat: 'atk', icon: '☕', name: 'Café Expresso Duplo', desc: 'O primeiro ataque em campo causa dano em dobro', mods: { firstStrike: true } },
  { id: 'vampira', cat: 'atk', icon: '🧛', name: 'Lâmina Vampírica', desc: 'Rouba 20% do dano causado como vida', mods: { lifesteal: .2 } },
  { id: 'luva', cat: 'atk', icon: '🥊', name: 'Luva de Boxe', desc: 'Ataque básico causa +60% de dano', mods: { basic: .6 } },
  { id: 'lupa', cat: 'atk', icon: '🔍', name: 'Lupa do Code Review', desc: '+40% de dano em inimigos com menos de 35% de vida', mods: { execute: .4 } },
  { id: 'catalisador', cat: 'atk', icon: '💥', name: 'Catalisador Supremo', desc: 'Golpe supremo causa +30% de dano', mods: { ult: .3 } },
  { id: 'frasco', cat: 'atk', icon: '🧪', name: 'Frasco Duvidoso', desc: 'Todo ataque tem 35% de chance de aplicar 1 dose de veneno', mods: { venom: .35 } },

  // ---------------------------------------------------------------- defesa
  { id: 'moletom-extra', cat: 'def', icon: '🧥', name: 'Moletom Extra', desc: '+25 de vida máxima', mods: { hp: 25 } },
  { id: 'capacete', cat: 'def', icon: '⛑️', name: 'Capacete de Obra', desc: '+4 de DEF', mods: { def: 4 } },
  { id: 'kevlar', cat: 'def', icon: '🦺', name: 'Colete Kevlar', desc: 'Reduz em 15% todo dano recebido', mods: { reduction: .15 } },
  { id: 'panela', cat: 'def', icon: '🍳', name: 'Tampa de Panela', desc: 'Entra em campo já com escudo', mods: { startShield: true } },
  { id: 'cacto', cat: 'def', icon: '🌵', name: 'Cacto de Mesa', desc: 'Devolve 25% do dano recebido ao atacante', mods: { thorns: .25 } },
  { id: 'tenis', cat: 'def', icon: '👟', name: 'Tênis de Corrida', desc: '15% de chance de esquivar de cada golpe', mods: { dodge: .15 } },
  { id: 'gato', cat: 'def', icon: '🐈', name: 'Gato de Sete Vidas', desc: 'Sobrevive uma vez a um golpe fatal com 1 de vida', mods: { extraLife: true } },
  { id: 'antivirus', cat: 'def', icon: '🧬', name: 'Antivírus Premium', desc: 'Imune a atordoamento', mods: { stunImmune: true } },
  { id: 'extintor', cat: 'def', icon: '🧯', name: 'Extintor de Bolso', desc: 'Imune a queimadura', mods: { burnImmune: true } },
  { id: 'backup', cat: 'def', icon: '💾', name: 'Backup Completo', desc: '+45 de vida máxima, mas −10% de dano', mods: { hp: 45, dmg: -.1 } },
  { id: 'panela-pressao', cat: 'def', icon: '😤', name: 'Panela de Pressão', desc: 'A Fúria enche 60% mais rápido quando leva dano', mods: { rage: .6 } },

  // ---------------------------------------------------------------- assistência
  { id: 'garrafa', cat: 'sup', icon: '💧', name: 'Garrafa d\'Água', desc: 'Recupera 6 de vida no início de cada turno', mods: { regen: 6 } },
  { id: 'bateria', cat: 'sup', icon: '🔋', name: 'Bateria Externa', desc: '+3✦ de energia ao entrar em campo', mods: { energyOnSummon: 3 } },
  { id: 'wifi', cat: 'sup', icon: '📶', name: 'Roteador Wi-Fi 6', desc: '+1✦ de energia por turno', mods: { energyPerTurn: 1 } },
  { id: 'kit', cat: 'sup', icon: '🩹', name: 'Kit de Primeiros Socorros', desc: 'Curas recuperam +50% de vida', mods: { healBonus: .5 } },
  { id: 'cupom', cat: 'sup', icon: '🏷️', name: 'Cupom de Desconto', desc: 'Poderes custam 1✦ a menos (mínimo 1)', mods: { discount: 1 } },
  { id: 'amuleto', cat: 'sup', icon: '🧿', name: 'Amuleto Elemental', desc: 'Vantagem de elemento +25% e nunca sofre desvantagem', mods: { elemBonus: .25 } },
  { id: 'trevo', cat: 'sup', icon: '🍀', name: 'Trevo de 4 Folhas', desc: '+20% de chance de atordoar/queimar e metade da chance de dar ruim', mods: { status: .2 } },
  { id: 'isqueiro', cat: 'sup', icon: '🔥', name: 'Isqueiro', desc: 'Todo ataque tem 25% de chance de queimar o alvo', mods: { ignite: .25 } },
  { id: 'sanguessuga', cat: 'sup', icon: '🪱', name: 'Sanguessuga de Estimação', desc: 'Recupera 3 de vida a cada golpe que acerta', mods: { hitHeal: 3 } },
  { id: 'testamento', cat: 'sup', icon: '📜', name: 'Testamento', desc: 'Ao cair, o time ganha +4✦ e o próximo lutador entra com escudo', mods: { legacy: true } },
  { id: 'cronometro', cat: 'sup', icon: '⏱️', name: 'Cronômetro Adiantado', desc: '12% de chance de agir duas vezes no turno', mods: { extraTurn: .12 } },
];

export const itemById = id => ITEMS.find(i => i.id === id);

export function addMods(mods, extra = {}) {
  for (const [k, v] of Object.entries(extra)) {
    mods[k] = typeof v === 'boolean' ? (mods[k] || v) : (mods[k] || 0) + v;
  }
  return mods;
}

export function aggregateMods(itemIds = []) {
  const mods = {};
  for (const id of itemIds) {
    const item = itemById(id);
    if (item) addMods(mods, item.mods);
  }
  return mods;
}

/* Sorteia um equipamento equilibrado: 2 de cada categoria. */
export function randomLoadout(n = MAX_ITEMS) {
  const per = Math.floor(n / 3);
  const pickFrom = cat => ITEMS.filter(i => i.cat === cat).sort(() => Math.random() - .5).slice(0, per);
  const out = ['atk', 'def', 'sup'].flatMap(pickFrom).map(i => i.id);
  while (out.length < n) {
    const extra = ITEMS[Math.floor(Math.random() * ITEMS.length)].id;
    if (!out.includes(extra)) out.push(extra);
  }
  return out;
}
