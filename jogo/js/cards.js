/* ==========================================================================
   Cartas de power-up. Cada jogador recebe cartas sorteadas durante a luta e
   joga até CARD_RULES.perTurn por vez, de graça, antes de escolher o poder.

   target   quem recebe: nada = quem está em campo, 'foe' = adversário,
            'ally' = alguém do time (no 2x2 você escolhe), 'team' = o time todo
   fx       o que a carta faz (interpretado por applyCard em game.js):
     boost  vale para o próximo ataque: dmg (+%), flat (+dano), crit (+chance),
            pierce, lifesteal e `on` (efeitos no alvo, como em `foe`)
     heal / healPct / cleanse / shield / barrier / evade
     energy / drain (rouba) / atk / def / rage / again (age de novo) / selfDmg
     draw / steal / redraw      mexem na mão de cartas
     foe    dmg (nunca derruba), burn, poison, chill, stun, weaken, doom, sap
   ========================================================================== */

/* sleeve: quantas cartas da coleção (ganhas nos baús) dá para levar para a luta. */
export const CARD_RULES = { start: 2, max: 5, perTurn: 2, sleeve: 2 };

export const CARD_KINDS = {
  dano: { name: 'Dano', color: '#ff6a5d' },
  cura: { name: 'Cura', color: '#5dff9e' },
  defesa: { name: 'Defesa', color: '#5aa2ff' },
  energia: { name: 'Energia', color: '#ffd84a' },
  truque: { name: 'Truque', color: '#c58bff' },
};

export const RARITY = {
  comum: { name: 'Comum', weight: 100 },
  rara: { name: 'Rara', weight: 55 },
  epica: { name: 'Épica', weight: 20 },
  lendaria: { name: 'Lendária', weight: 8 },
  mitica: { name: 'Mítica', weight: 0 }, // não sai no sorteio da luta: só em baú
};

const c = (id, kind, rarity, icon, name, desc, fx, target) => ({ id, kind, rarity, icon, name, desc, fx, target });

export const CARDS = [
  // ---------------------------------------------------------------- dano: turbina o próximo ataque
  c('pimenta', 'dano', 'comum', '🌶️', 'Pimenta no Golpe', 'Próximo ataque: +20% de dano', { boost: { dmg: .2 } }),
  c('turbo', 'dano', 'comum', '🏎️', 'Turbo Pirata', 'Próximo ataque: +30% de dano', { boost: { dmg: .3 } }),
  c('prego', 'dano', 'comum', '📌', 'Prego Enferrujado', 'Próximo ataque: +6 de dano', { boost: { flat: 6 } }),
  c('chave', 'dano', 'comum', '🔧', 'Chave Inglesa', 'Próximo ataque: +9 de dano', { boost: { flat: 9 } }),
  c('mira', 'dano', 'comum', '🎯', 'Mira Laser de Camelô', 'Próximo ataque: +35% de chance de crítico', { boost: { crit: .35 } }),
  c('faca', 'dano', 'comum', '🔪', 'Faca de Pão', 'Próximo ataque ignora 60% da DEF', { boost: { pierce: .6 } }),
  c('piano', 'dano', 'rara', '🎹', 'Piano do Quinto Andar', 'Próximo ataque: +45% de dano', { boost: { dmg: .45 } }),
  c('rival', 'dano', 'rara', '🤳', 'Foto de Perfil do Rival', 'Próximo ataque é crítico garantido', { boost: { crit: 1 } }),
  c('mostarda', 'dano', 'rara', '🌭', 'Mostarda Vencida', 'Próximo ataque: +10% de dano e 2 doses de veneno', { boost: { dmg: .1, on: { poison: 2 } } }),
  c('gasolina', 'dano', 'rara', '⛽', 'Gasolina Aditivada', 'Próximo ataque: +15% de dano e queima por 2 turnos', { boost: { dmg: .15, on: { burn: { turns: 2, dmg: 6 } } } }),
  c('fio-solto', 'dano', 'rara', '⚡', 'Fio Solto', 'Próximo ataque: +10% de dano e 30% de chance de atordoar', { boost: { dmg: .1, on: { stun: .3 } } }),
  c('gelo-nuca', 'dano', 'rara', '🧊', 'Gelo na Nuca', 'Próximo ataque: +10% de dano e 40% de chance de congelar', { boost: { dmg: .1, on: { chill: .4 } } }),
  c('canudinho', 'dano', 'rara', '🧛', 'Canudinho de Vampiro', 'Próximo ataque devolve metade do dano como vida', { boost: { lifesteal: .5 } }),
  c('moral', 'dano', 'rara', '🔨', 'Marretada Moral', 'Próximo ataque: +25% de dano e o alvo bate 30% mais fraco', { boost: { dmg: .25, on: { weaken: .3 } } }),
  c('familia', 'dano', 'rara', '📱', 'Grupo da Família', 'Próximo ataque: +20% de dano, e enche 40% da Fúria', { boost: { dmg: .2 }, rage: 40 }),
  c('nao-testado', 'dano', 'rara', '🧨', 'Turbo Não Testado', 'Próximo ataque: +65% de dano, mas te machuca em 8', { boost: { dmg: .65 }, selfDmg: 8 }),
  c('ctrl-c', 'dano', 'epica', '📋', 'Ctrl+C Ctrl+V', 'Próximo ataque: +80% de dano', { boost: { dmg: .8 } }),
  c('motosserra', 'dano', 'epica', '🪚', 'Motosserra de Brinquedo', 'Próximo ataque: +50% de dano e ignora metade da DEF', { boost: { dmg: .5, pierce: .5 } }),
  c('sexta-18h', 'dano', 'epica', '📅', 'Reunião Sexta às 18h', 'Próximo ataque: +15% de dano e deixa uma contagem de 2 turnos (25 de dano)', { boost: { dmg: .15, on: { doom: { turns: 2, dmg: 25 } } } }),
  c('mais-uma', 'dano', 'epica', '⏩', 'Só Mais Uma', 'Depois deste ataque, age de novo', { again: true }),
  c('bug', 'dano', 'lendaria', '👾', 'Bug em Produção', 'Próximo ataque: +120% de dano', { boost: { dmg: 1.2 } }),

  // ---------------------------------------------------------------- cura
  c('bandaid', 'cura', 'comum', '🩹', 'Band-Aid de Bichinho', 'Cura 12 de vida', { heal: 12 }, 'ally'),
  c('pastel', 'cura', 'comum', '🥟', 'Pastel de Feira', 'Cura 17 de vida', { heal: 17 }, 'ally'),
  c('caldo', 'cura', 'comum', '🥤', 'Caldo de Cana', 'Cura 10 de vida e dá +1✦', { heal: 10, energy: 1 }, 'ally'),
  c('soro', 'cura', 'comum', '🧂', 'Soro Caseiro', 'Cura 15% da vida máxima', { healPct: .15 }, 'ally'),
  c('sopa', 'cura', 'rara', '🍲', 'Sopa de Mãe', 'Cura 26 de vida', { heal: 26 }, 'ally'),
  c('atestado', 'cura', 'rara', '📄', 'Atestado Médico', 'Cura 10 e limpa todos os efeitos ruins', { heal: 10, cleanse: true }, 'ally'),
  c('churras', 'cura', 'rara', '🍖', 'Churrasco de Domingo', 'Cura 14 do time inteiro em campo', { heal: 14 }, 'team'),
  c('soneca20', 'cura', 'epica', '😴', 'Soneca de 20 Minutos', 'Cura 38 de vida', { heal: 38 }, 'ally'),
  c('vida-nova', 'cura', 'lendaria', '🌅', 'Segunda-Feira Eu Começo', 'Cura metade da vida máxima e limpa tudo', { healPct: .5, cleanse: true }, 'ally'),

  // ---------------------------------------------------------------- defesa
  c('capa', 'defesa', 'comum', '🧥', 'Capa de Chuva', '+15 de blindagem', { barrier: 15 }, 'ally'),
  c('colchao', 'defesa', 'comum', '🛏️', 'Colchão Velho', '+2 de DEF até o fim da luta', { def: 2 }, 'ally'),
  c('coco', 'defesa', 'comum', '🥥', 'Capacete de Coco', '+22 de blindagem', { barrier: 22 }, 'ally'),
  c('porta', 'defesa', 'rara', '🚪', 'Porta de Geladeira', 'Escudo: reduz em 60% o próximo ataque', { shield: true }, 'ally'),
  c('barraca', 'defesa', 'rara', '⛱️', 'Barraca de Praia', '+12 de blindagem para o time inteiro em campo', { barrier: 12 }, 'team'),
  c('muro', 'defesa', 'epica', '🧱', 'Muro do Vizinho', '+40 de blindagem', { barrier: 40 }, 'ally'),
  c('elastica', 'defesa', 'epica', '🤸', 'Cama Elástica', 'Escudo e cura 12', { shield: true, heal: 12 }, 'ally'),
  c('migue', 'defesa', 'epica', '🫥', 'Dar um Migué', 'Desvia por completo do próximo ataque', { evade: true }, 'ally'),
  c('visualizado', 'defesa', 'lendaria', '👻', 'Visualizou e Sumiu', 'Desvia do próximo ataque e compra 1 carta', { evade: true, draw: 1 }),

  // ---------------------------------------------------------------- energia
  c('cafezinho', 'energia', 'comum', '☕', 'Cafezinho', '+1✦ e enche 15% da Fúria', { energy: 1, rage: 15 }, 'ally'),
  c('pilha', 'energia', 'comum', '🔋', 'Pilha Palito', '+2✦', { energy: 2 }, 'ally'),
  c('gerador', 'energia', 'rara', '🔌', 'Gerador de Boteco', '+4✦', { energy: 4 }, 'ally'),
  c('gato-luz', 'energia', 'rara', '🐈‍⬛', 'Gato de Luz', 'Rouba 2✦ do adversário', { drain: 2 }, 'foe'),
  c('boleto', 'energia', 'rara', '🧾', 'Boleto Atrasado', 'O adversário perde 3✦', { foe: { sap: 3 } }, 'foe'),
  c('rateio', 'energia', 'rara', '💰', 'Rateio da Pizza', '+2✦ para o time inteiro em campo', { energy: 2 }, 'team'),
  c('usina', 'energia', 'lendaria', '☢️', 'Usina de Quintal', '+7✦', { energy: 7 }, 'ally'),

  // ---------------------------------------------------------------- truques
  c('abelha', 'truque', 'comum', '🐝', 'Abelha Raivosa', 'Causa 10 de dano (não derruba)', { foe: { dmg: 10 } }, 'foe'),
  c('tinta', 'truque', 'comum', '🎨', 'Tinta no Olho', 'O próximo golpe do adversário causa 40% menos', { foe: { weaken: .4 } }, 'foe'),
  c('treta', 'truque', 'comum', '😤', 'Treta no Grupo', 'Enche 60% da Fúria', { rage: 60 }, 'ally'),
  c('baralho', 'truque', 'comum', '🔄', 'Baralho Novo', 'Troca toda a sua mão de cartas', { redraw: true }),
  c('comprar', 'truque', 'comum', '🛒', 'Parcelado em 12x', 'Compra 2 cartas', { draw: 2 }),
  c('vespas', 'truque', 'rara', '🪹', 'Ninho de Vespa', 'Causa 8 de dano e 2 doses de veneno', { foe: { dmg: 8, poison: 2 } }, 'foe'),
  c('academia', 'truque', 'rara', '🏋️', 'Academia em Dia', '+3 de ATK até o fim da luta', { atk: 3 }, 'ally'),
  c('mao-boba', 'truque', 'rara', '🫳', 'Mão Leve', 'Rouba uma carta do adversário', { steal: true }, 'foe'),
  c('banana', 'truque', 'epica', '🍌', 'Casca de Banana', '45% de chance de atordoar o adversário', { foe: { stun: .45 } }, 'foe'),
  c('freezer', 'truque', 'epica', '❄️', 'Freezer Aberto', '60% de chance de congelar o adversário', { foe: { chill: .6 } }, 'foe'),

  // ---------------------------------------------------------------- míticas: só saem de baú
  c('botao', 'dano', 'mitica', '🔴', 'Botão Que Não Pode Apertar', 'Próximo ataque: +200% de dano e ignora a DEF', { boost: { dmg: 2, pierce: 1 } }),
  c('rodada', 'cura', 'mitica', '🍻', 'Rodada por Minha Conta', 'Cura 40 e limpa os efeitos ruins do time inteiro', { heal: 40, cleanse: true }, 'team'),
  c('plot', 'defesa', 'mitica', '🎬', 'Armadura de Protagonista', '+60 de blindagem, escudo e desvia do próximo ataque', { barrier: 60, shield: true, evade: true }, 'ally'),
  c('cheat', 'truque', 'mitica', '🕹️', 'Código Secreto', 'Energia cheia, Fúria cheia e age de novo', { energy: 10, rage: 100, again: true }),
];

export const cardById = id => CARDS.find(x => x.id === id);

const TOTAL = CARDS.reduce((t, x) => t + RARITY[x.rarity].weight, 0);

/* Sorteia uma carta com o rng da luta (igual em todas as telas no online). */
export function drawCard(rng) {
  let r = rng() * TOTAL;
  return (CARDS.find(x => (r -= RARITY[x.rarity].weight) < 0) || CARDS[0]).id;
}
