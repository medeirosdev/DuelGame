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
   pierce             fração da DEF do alvo que é ignorada
   grudge             +% de dano conforme perde vida (cheio quando está quase caindo)
   streak             +% de dano por ataque seguido (acumula até +40%)
   chill              chance de congelar o alvo em qualquer ataque
   pickpocket         chance de roubar 1✦ a cada golpe que acerta
   barrier            entra com blindagem: vida extra que some primeiro
   airbag             uma vez, abaixo de 30% de vida: cura e escudo
   counter            chance de revidar quando leva um golpe
   teamDmg / teamRed  aura: +dano / −dano recebido para o time inteiro em campo
   teamRegen          cura o time em campo no início da vez
   basicCharge        energia extra ao usar o golpe básico (e para o aliado no 2x2)
   helper             ajudas do 2x2 mais baratas e mais fortes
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
  { id: 'bigorna', cat: 'atk', icon: '⚒️', name: 'Bigorna de Desenho', desc: 'Ignora metade da DEF do adversário', mods: { pierce: .5 } },
  { id: 'rancor', cat: 'atk', icon: '📓', name: 'Caderninho de Rancor', desc: 'Quanto menos vida você tem, mais dano causa (até +50%)', mods: { grudge: .5 } },
  { id: 'placar', cat: 'atk', icon: '🎰', name: 'Placar de Combo', desc: 'Cada ataque seguido causa +8% de dano (até +40%)', mods: { streak: .08 } },
  { id: 'raspadinha', cat: 'atk', icon: '🍧', name: 'Raspadinha Maldita', desc: 'Todo ataque tem 18% de chance de congelar: perde a vez, e quem quebrar o gelo causa +50%', mods: { chill: .18 } },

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
  { id: 'papelao', cat: 'def', icon: '📦', name: 'Armadura de Papelão', desc: 'Entra com 35 de blindagem, que some antes da vida', mods: { barrier: 35 } },
  { id: 'airbag', cat: 'def', icon: '🎈', name: 'Airbag de Bolso', desc: 'Uma vez por luta, abaixo de 30% de vida: cura 20 e ganha escudo', mods: { airbag: true } },
  { id: 'raquete', cat: 'def', icon: '🏸', name: 'Raquete de Matar Mosquito', desc: '25% de chance de contra-atacar quem te acerta', mods: { counter: .25 } },
  { id: 'guarda-chuva', cat: 'def', icon: '☂️', name: 'Guarda-Chuva de Família', desc: 'Todo o seu time em campo recebe 8% menos dano', mods: { teamRed: .08 } },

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
  { id: 'megafone', cat: 'sup', icon: '📣', name: 'Megafone do Técnico', desc: 'Todo o seu time em campo causa +10% de dano', mods: { teamDmg: .1 } },
  { id: 'marmita', cat: 'sup', icon: '🍱', name: 'Marmita da Vó', desc: 'No início da sua vez, cura 5 de todo o seu time em campo', mods: { teamRegen: 5 } },
  { id: 'benjamim', cat: 'sup', icon: '🔌', name: 'Benjamim Suspeito', desc: 'Golpe básico dá mais +1✦ (no 2x2, +1✦ também pro aliado com menos energia)', mods: { basicCharge: 1 } },
  { id: 'ima', cat: 'sup', icon: '🧲', name: 'Ímã de Geladeira', desc: 'Cada golpe que acerta tem 25% de chance de roubar 1✦', mods: { pickpocket: .25 } },
  { id: 'ombro', cat: 'sup', icon: '🤗', name: 'Ombro Amigo', desc: '+15 de vida. No 2x2, ajudar custa 1✦ a menos e quem você levanta volta com mais vida', mods: { hp: 15, helper: true } },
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
