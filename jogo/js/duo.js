/* ==========================================================================
   2x2 online: quatro jogadores, dois times, cada um com 2 cartas. As 8 ficam
   em campo ao mesmo tempo (4 contra 4) e os times se alternam.

   Lugares: 0 e 1 são o time da esquerda; 2 e 3, o da direita. Lugar vazio vira
   bot. Cada carta em campo tem um `uid` de 0 a 7 (lugar × 2 + carta).

   Como no X1, todos os navegadores rodam a mesma luta com a mesma semente; só
   as decisões passam pela rede. O anfitrião decide pelos bots e por quem cair.
   As regras de golpe, itens e cartas são as mesmas de game.js, que entram aqui
   pelo objeto `g`.
   ========================================================================== */

import { THEMES, wait, setTimeScale } from './arena.js';
import { tween, ease } from './util.js';
import { byId, photoUrl, baseId, COMBOS, ELEMENTS, RULES } from './data.js';
import { itemById, randomLoadout } from './items.js';
import { CARD_RULES, cardById } from './cards.js';
import { skinned, outfits, validOutfits } from './skins.js';
import { emoteById } from './emotes.js';
import { rivalry } from './rivals.js';
import { sfx } from './sfx.js';

export const DUO = {
  perSeat: 2,
  startEnergy: 2,
  energyPerTurn: 3,
  giveMax: 3,          // Passa a Energia: quanto dá por vez (não gasta a vez)
  coverCost: 1,
  coverTaken: .6,      // quem dá cobertura recebe 60% do golpe
  reviveCost: 5,
  reviveHp: .4,
  revives: 1,          // por jogador
  focusBonus: .1,      // bater no mesmo alvo que o parceiro acabou de bater
  overtimeFrom: 7,     // prorrogação: o dano sobe a cada rodada
  overtime: .15,
  turnTime: 45,
};

/* Um evento por rodada, a partir da 2ª, sorteado com o rng da luta. */
const EVENTS = [
  { id: 'energetico', icon: '🥤', name: 'Chuva de Energético', desc: 'Todo mundo ganhou 2✦', now: 'energy' },
  { id: 'marmitex', icon: '🍛', name: 'Marmitex Liberada', desc: 'Todo mundo se curou em 14', now: 'heal' },
  { id: 'happy', icon: '🍻', name: 'Happy Hour', desc: 'Poderes custam 1✦ a menos nesta rodada', discount: 1 },
  { id: 'sexta', icon: '🕺', name: 'Sextou', desc: '+25% de dano nesta rodada', dmg: .25 },
  { id: 'lua', icon: '🌝', name: 'Gravidade Zero', desc: '20% de chance de esquivar nesta rodada', dodge: .2 },
  { id: 'frente-fria', icon: '🥶', name: 'Frente Fria', desc: 'Um de cada time congelou', now: 'chill' },
  { id: 'apagao', icon: '🕯️', name: 'Apagão', desc: 'Curas valem metade nesta rodada', heal: .5 },
  { id: 'brinde', icon: '🎁', name: 'Brinde da Casa', desc: 'Cada jogador ganhou uma carta', now: 'cards' },
];

const HOMES = [{ x: -2.5, z: 1.9 }, { x: -4.9, z: 2.1 }, { x: -2.9, z: -1.5 }, { x: -5.3, z: -1.3 }];
const ORDER = [0, 4, 2, 6, 1, 5, 3, 7]; // esquerda e direita se alternam
const BOT_NAMES = ['Bot Claudinho', 'Bot Jurema', 'Bot Adalberto', 'Bot Creuza'];
const PHRASES = [
  { text: 'Foca nele! 🎯', team: true }, { text: 'Me cura! 🩹', team: true }, { text: 'Passa energia! ⚡', team: true }, { text: 'Segura aí! 🛡️', team: true },
  { text: 'Boa! 👏' }, { text: 'kkkkkkk 😂' }, { text: 'Que isso?! 😱' }, { text: 'Foi mal 😅' }, { text: 'Choram 😎' },
];
const esc = s => String(s).replace(/[<>&"']/g, '');

export function createDuo(g) {
  const { $, arena, net, log, banner, check } = g;
  let room = null;      // { seats, you, host }
  let picks = {};       // o que cada um está escolhendo agora
  let mate = null;
  let busy = false;     // em luta, no baú ou no resultado: mudanças na sala esperam

  const G = () => g.game;
  const entries = () => G().entries;
  const alive = side => G().teams[side].filter(e => !e.dead && e.unit.hp > 0);
  const isHost = () => room?.you === room?.host;
  const seatOf = e => G().seats[e.seat];
  const mine = e => e.seat === G().mySeat;

  /* ================================================================ sala */

  net.on('room', msg => {
    room = msg;
    net.hostSeat = msg.host;
    if (!busy) showLobby();
  });
  net.on('duo-start', ({ seats, data }) => {
    room.seats = seats;
    start(seats, data);
  });
  net.on('seat-left', ({ seat, peer }) => {
    if (G().mode !== 'duo' || !G().seats || G().over) { g.toast(`${peer} saiu da sala`); return; }
    const s = G().seats[seat];
    s.bot = true;
    delete picks[seat];
    g.toast(`${peer} caiu: um bot assumiu`);
    if (G().teams) { log(`<b>${s.name}</b> caiu e um bot assumiu o lugar.`); render(); }
    if (isHost()) net.giveUp(seat); // o anfitrião passa a jogar por ele
  });
  net.on('picks', ({ seat, ids }) => {
    if (!Array.isArray(ids)) return;
    picks[seat] = ids.filter(id => byId(id)).slice(0, DUO.perSeat);
    syncMate();
  });
  net.on('chat', ({ seat, i }) => bubble(seat, i));
  net.on('ping', ({ seat, uid }) => { if (G().mode === 'duo' && seat >> 1 === G().mySide) markTarget(uid, seat); });

  function showLobby() {
    for (const id of ['#screen-title', '#screen-end', '#hud', '#quit', '#screen-team', '#screen-equip']) $(id).hidden = true;
    $('#screen-online').hidden = false;
    $('#online-choices').hidden = true;
    $('#online-room').hidden = false;
    $('#duo-lobby').hidden = false;
    $('#online-status').hidden = true;
    $('#room-code').textContent = room.code;
    $('#room-link').closest('.share').hidden = false;
    g.shareBase().then(base => { $('#room-link').value = `${base}?sala=${room.code}`; });
    $('#room-arenas-wrap').hidden = !isHost();
    if (isHost()) g.renderRoomArenas();
    const cols = [0, 1].map(team => `
      <div class="duo-team" style="--side:var(--side-${team})">
        <h3>Time ${team ? 'Rosa' : 'Menta'}</h3>
        ${[0, 1].map(k => {
          const i = team * 2 + k, name = room.seats[i];
          return name != null
            ? `<div class="duo-seat is-full${i === room.you ? ' is-you' : ''}"><b>${esc(name)}</b><small>${[i === room.you && 'você', i === room.host && 'anfitrião'].filter(Boolean).join(' · ') || 'pronto'}</small></div>`
            : `<button type="button" class="duo-seat" data-seat="${i}"><b>Lugar vago</b><small>clique para sentar aqui · senão vira bot</small></button>`;
        }).join('')}
      </div>`);
    $('#duo-teams').innerHTML = cols.join('<span class="duo-vs" aria-hidden="true">×</span>');
    $('#duo-teams').querySelectorAll('[data-seat]').forEach(b => {
      b.onclick = () => { sfx('click'); net.raw({ type: 'seat', seat: Number(b.dataset.seat) }); };
    });
    const bots = room.seats.filter(x => x == null).length;
    // o torneio usa os mesmos botões da sala: religa os daqui
    $('#duo-shuffle').onclick = shuffleTeams;
    $('#duo-shuffle').textContent = '🔀 Sortear times';
    $('#duo-start').onclick = startRoom;
    $('#duo-start').hidden = $('#duo-shuffle').hidden = !isHost();
    $('#duo-start').textContent = bots ? `Começar com ${bots} ${bots > 1 ? 'bots' : 'bot'}` : 'Começar 2x2';
    $('#duo-wait').textContent = isHost() ? (bots ? 'Mande o link para completar a sala, ou comece já.' : 'Sala cheia. Bora!') : `Esperando ${esc(room.seats[room.host] || 'o anfitrião')} começar…`;
  }

  const shuffleTeams = () => { sfx('card'); net.raw({ type: 'shuffle' }); };
  const startRoom = () => {
    sfx('click');
    const pick = g.roomArena();
    const arenaId = pick && pick !== 'random' ? pick : THEMES[Math.floor(Math.random() * THEMES.length)].id;
    net.raw({ type: 'start', data: { seed: Math.floor(Math.random() * 2 ** 32), arena: arenaId } });
  };

  /* Fim da luta: todo mundo volta para a mesma sala. */
  function backToRoom() {
    if (!room || !net.connected) { g.showMenu(); return; }
    busy = false;
    g.leaveBattle();
    if (isHost()) net.raw({ type: 'reopen' });
    showLobby();
  }

  /* ================================================================ montar o time */

  const mateSeat = () => G().mySeat ^ 1;
  function syncMate() {
    if (!mate) return;
    mate.ids = picks[mateSeat()] || [];
    const box = $('#team-mate');
    const s = G().seats[mateSeat()];
    box.hidden = false;
    box.innerHTML = `<span>🤝 Sua dupla: <b>${s.name}</b></span>${mate.ids.length
      ? mate.ids.map(id => `<span class="mate-pick"><img src="${photoUrl(byId(id))}" alt="" style="object-position:${byId(id).cardPos}">${byId(id).name}</span>`).join('')
      : `<small>${s.bot ? 'escolhe depois de você, para combinar' : 'ainda escolhendo…'}</small>`}`;
    mate.onSync?.();
  }

  const validReady = msg => {
    const ids = (Array.isArray(msg?.ids) ? msg.ids : []).filter(id => byId(id) && !byId(id).hidden).slice(0, DUO.perSeat);
    if (ids.length !== DUO.perSeat) throw new Error('Time inválido.');
    const items = ids.map((_, i) => [...new Set((msg.items?.[i] || []).filter(x => itemById(x)))].slice(0, 6));
    const cards = (Array.isArray(msg.cards) ? msg.cards : []).filter(x => cardById(x)).slice(0, CARD_RULES.sleeve);
    return { ids, items, cards, outfit: validOutfits(ids, msg.outfit) };
  };

  /* Time de um bot: de preferência, quem faz combo com as cartas da dupla. */
  function botReady(taken, mateIds) {
    const pool = g.shuffle(g.PLAYABLE.filter(c => !taken.includes(c.id))).map(c => c.id);
    const partners = pool.filter(id => COMBOS.some(c => c.pair.includes(baseId(byId(id))) && mateIds.some(m => m !== id && c.pair.includes(baseId(byId(m))))));
    const ids = [...new Set([...partners.slice(0, 1 + (Math.random() < .5)), ...pool])].slice(0, DUO.perSeat);
    return { ids, items: ids.map(() => randomLoadout()), cards: [] };
  }

  async function start(seatNames, { seed, arena: arenaId }) {
    busy = true;
    const run = g.beginBattle('duo', { seed });
    const mySeat = room.you;
    $('#screen-online').hidden = true;
    const game = G();
    Object.assign(game, {
      mySeat, mySide: mySeat >> 1, over: false, turn: null, turnCount: 0, round: 0, entries: null, teams: null, active: null, event: null, focusBonus: 0, overtime: 0,
      sync: [0, 0], lastHit: [null, null],
      seats: seatNames.map((n, i) => ({ name: esc(n ?? BOT_NAMES[i]), bot: n == null, deck: g.newDeck(), revives: DUO.revives })),
    });
    picks = {};
    try {
      game.theme = arena.setTheme(THEMES.some(t => t.id === arenaId) ? arenaId : THEMES[0].id);
      mate = { name: game.seats[mateSeat()].name, ids: [], onSync: null, onPick: ids => { picks[mySeat] = ids; net.send({ t: 'picks', ids }); } };
      syncMate();
      const ready = [];
      const ids = auto() ? botReady([], []).ids : await g.pickTeam('Escolha 2 cartas', `2x2 · você e ${mate.name}`, { size: DUO.perSeat, mate });
      check(run);
      mate.onPick(ids);
      mate = null;
      $('#team-mate').hidden = true;
      const loadout = auto() ? Object.fromEntries(ids.map(id => [id, randomLoadout()])) : await g.equipTeam(ids, `2x2 · você e ${game.seats[mateSeat()].name}`, 'duelo-itens-p1');
      check(run);
      ready[mySeat] = { ids, items: ids.map(id => loadout[id]), cards: g.sleeve(), outfit: outfits(ids) };
      net.send({ t: 'ready', ...ready[mySeat] });

      // primeiro as pessoas; depois os bots, que combinam com a dupla
      const pending = () => game.seats.map((_, i) => i).filter(i => !ready[i]);
      for (const human of [true, false]) {
        for (const i of pending()) {
          if (human && game.seats[i].bot && net.find('ready', i) < 0) continue;
          g.showWaiting(`Esperando ${pending().map(k => game.seats[k].name).join(', ')}…`);
          let msg = null;
          if (!(game.seats[i].bot && isHost() && net.find('ready', i) < 0)) msg = await net.expect('ready', i);
          check(run);
          if (!msg) { // só o anfitrião chega aqui
            if (human && pending().some(k => !game.seats[k].bot)) continue;
            const side = i >> 1;
            const taken = [0, 1].flatMap(k => ready[side * 2 + k]?.ids || []);
            msg = botReady(taken, ready[i ^ 1]?.ids || []);
            net.send({ t: 'ready', as: i, ...msg });
          }
          ready[i] = validReady(msg);
        }
      }
      g.hideWaiting();
      await battle(ready, run);
    } catch (err) {
      mate = null;
      if (err === g.ABORT || run !== G().run) return;
      console.error(err);
      g.showMenu();
      banner('Conexão perdida', '2x2 encerrado');
    }
  }

  /* ================================================================ luta */

  async function battle(ready, run) {
    const game = G();
    game.entries = [];
    game.teams = [[], []];
    ready.forEach((r, seat) => r.ids.forEach((id, k) => {
      const uid = seat * 2 + k, side = seat >> 1;
      const e = { uid, seat, side, slot: uid % 4, fighter: null, dead: false, cover: null, unit: null };
      setUnit(e, skinned(byId(id), r.outfit?.[id]), r.items[k]);
      e.unit.energy = Math.min(RULES.maxEnergy, DUO.startEnergy + (e.unit.mods.energyOnSummon || 0));
      game.entries[uid] = e;
      game.teams[side].push(e);
    }));
    // a energia de cada lado é sempre a de quem está em foco
    game.players = [0, 1].map(side => ({
      get name() { return this.unit ? game.seats[entryOf(this.unit).seat].name : ''; },
      get energy() { return this.unit?.energy ?? 0; },
      set energy(v) { if (this.unit) this.unit.energy = v; },
      get deck() { return this.unit ? game.seats[entryOf(this.unit).seat].deck : g.newDeck(); },
      unit: null, hand: [], benched: {}, loadout: {}, defeated: 0, side,
    }));
    game.seats.forEach((s, i) => { s.deck.cards.push(...ready[i].cards); g.deal(s.deck, CARD_RULES.start); });
    g.spendSleeve();
    g.track.begin();

    arena.wide = true;
    $('#hud').hidden = false;
    $('#log').innerHTML = '';
    document.body.classList.add('duo-mode');
    g.clearBottom();
    buildPanels();
    buildPlates();
    $('#chat').hidden = false;
    render();
    banner('2x2!', `${game.theme.name} · 4 contra 4`);
    await wait(1200); check(run);
    for (const side of [0, 1]) {
      await Promise.all(game.teams[side].map(async (e, i) => {
        await wait(i * 220);
        e.fighter = await arena.summon(side, e.unit.char, { home: homeOf(e), squad: true });
      }));
      check(run);
      for (const e of game.teams[side]) {
        if (e.unit.mods.startShield) { e.unit.shield = 2; e.fighter.setShield(true); }
      }
      log(`<b>${game.seats[side * 2].name}</b> e <b>${game.seats[side * 2 + 1].name}</b> entraram com ${game.teams[side].map(e => e.unit.char.name).join(', ')}.`);
    }
    render();
    await wait(400); check(run);
    await tease(run);

    for (;;) {
      await newRound(run);
      // quem começa a rodada se alterna
      const order = game.round % 2 ? ORDER : ORDER.flatMap((u, i) => (i % 2 ? [] : [ORDER[i + 1], u]));
      for (game.queue = [...order]; game.queue.length;) {
        const e = game.entries[game.queue.shift()];
        if (e.dead) continue;
        await turn(e, run);
        if (game.over) return;
      }
    }
  }

  /* Uma provocação antes da luta, se alguma dupla de rivais caiu em times opostos. */
  async function tease(run) {
    for (const a of G().teams[0]) {
      for (const b of G().teams[1]) {
        const talk = rivalry(baseId(a.unit.char), baseId(b.unit.char));
        if (!talk) continue;
        g.focusOn(0, a); g.focusOn(1, b);
        for (const [who, text] of talk.lines) {
          const e = who === baseId(a.unit.char) ? a : b;
          log(`<b>${e.unit.char.name}:</b> “${text}”`);
          arena.speech(e.side, text, 1900);
          await wait(1950); check(run);
        }
        return;
      }
    }
  }

  const entryOf = u => entries().find(e => e.unit === u);
  const homeOf = e => arena.homes[0].clone().set(HOMES[e.slot].x * (e.side ? -1 : 1), 0, HOMES[e.slot].z);

  function setUnit(e, char, items) {
    e.items = items;
    e.unit = g.makeUnit(char, items);
    e.unit.energy = 0;
    e.unit.squad = G().teams[e.side];
  }

  async function newRound(run) {
    const game = G();
    game.round++;
    game.event = null;
    if (game.round >= DUO.overtimeFrom) {
      game.overtime = DUO.overtime * (game.round - DUO.overtimeFrom + 1);
      log(`Prorrogação: todo dano está ${Math.round(game.overtime * 100)}% maior.`);
    }
    if (game.round === 1) return;
    if (game.round % 4 === 1) await g.dropBox(run);
    const pool = EVENTS.filter(x => x.id !== game.lastEvent);
    const ev = pool[Math.floor(g.rng() * pool.length)];
    game.event = ev;
    game.lastEvent = ev.id;
    sfx('bell');
    banner(`${ev.icon} ${ev.name}`, `Rodada ${game.round}${game.overtime ? ' · Prorrogação' : ''}`);
    log(`${ev.icon} <b>${ev.name}</b>: ${ev.desc}.`);
    render();
    await wait(900); check(run);
    const everyone = fn => { for (const side of [0, 1]) for (const e of alive(side)) { g.focusOn(side, e); fn(e.unit, side, e); } };
    if (ev.now === 'energy') everyone((u, side) => { u.energy = Math.min(RULES.maxEnergy, u.energy + 2); arena.popText(side, '+2✦', 'info'); });
    if (ev.now === 'heal') everyone((u, side) => g.healUnit(side, u, 14));
    if (ev.now === 'cards') for (const s of game.seats) g.deal(s.deck, 1);
    if (ev.now === 'chill') for (const side of [0, 1]) { const list = alive(side), e = list[Math.floor(g.rng() * list.length)]; g.focusOn(side, e); g.freezeUnit(side, e.unit); }
    render();
    await wait(800); check(run);
  }

  async function turn(e, run) {
    const game = G(), { side } = e, deck = seatOf(e).deck;
    for (const o of game.teams[side]) if (o.cover === e.uid) o.cover = null; // a cobertura dura até a vez de quem deu
    game.turn = side;
    game.turnCount++;
    game.active = e;
    e.gave = false;
    const u = e.unit;
    u.energy = Math.min(RULES.maxEnergy, u.energy + DUO.energyPerTurn + (u.mods.energyPerTurn || 0));
    deck.played = 0;
    if (e.uid % 2 === 0 || !entries()[e.uid - 1] || entries()[e.uid - 1].dead) g.deal(deck, 1); // uma carta por jogador por rodada
    face(e);
    render();
    sfx('turn');
    await wait(420); check(run);
    const state = await g.upkeep(side, u, e.fighter, run);
    if (state === 'ok') {
      for (let n = 0; !game.over && !e.dead && u.hp > 0; n++) {
        await action(e, run);
        if (game.over) return;
        await deaths(run);
        if (game.over || e.dead) break;
        face(e);
        if (!g.extraAction(side, n)) break;
        await wait(600); check(run);
      }
    }
    game.active = null;
    if (!game.over) await deaths(run);
    render();
  }

  /* Põe quem age em foco, de frente para algum adversário de pé. */
  function face(e, target = null) {
    const foes = alive(1 - e.side);
    g.focusOn(e.side, e);
    g.focusOn(1 - e.side, target || foes[0] || null);
    G().players[e.side].hand = alive(e.side).filter(o => o !== e).map(o => o.unit.char.id); // parceiros de combo
    G().players[1 - e.side].hand = [];
  }

  /* Uma vez: cartas e energia podem vir antes; o resto encerra. */
  async function action(e, run) {
    const game = G();
    for (;;) {
      face(e);
      render();
      const d = await decide(e, run);
      check(run);
      g.clearBottom();
      render();
      if (await execute(e, d, run) === 'again') continue;
      return;
    }
  }

  /* Soma do estado: se duas telas divergirem, aparece aqui em vez de virar luta fantasma. */
  const checksum = () => entries().reduce((t, e) => (t * 31 + e.unit.hp * 7 + e.unit.energy + (e.dead ? 3 : 0) + e.unit.barrier) % 1000003, G().turnCount)
    + G().seats.reduce((t, s) => t + s.deck.cards.length, 0);

  async function decide(e, run) {
    const game = G(), s = seatOf(e);
    if (mine(e) && !s.bot) {
      const d = auto() ? (await wait(120), botDecide(e)) : await askPlayer(e, run);
      check(run);
      net.send({ t: 'act', sum: checksum(), ...d });
      return d;
    }
    g.setPrompt(s.bot ? `${s.name} está pensando…` : `${s.name} está escolhendo…`);
    let msg = null;
    if (!(s.bot && isHost() && net.find('act', e.seat) < 0)) msg = await net.expect('act', e.seat);
    check(run);
    if (!msg) {
      await wait(auto() ? 100 : 700); check(run);
      msg = botDecide(e);
      net.send({ t: 'act', as: e.seat, sum: checksum(), ...msg });
      return msg;
    }
    if (msg.sum !== checksum()) console.error(`2x2 fora de sincronia no turno ${game.turnCount}`, msg.sum, checksum());
    return msg;
  }

  const helpCost = (e, base) => Math.max(0, base - (e.unit.mods.helper ? 1 : 0));
  const addSync = (side, n) => {
    const before = G().sync[side];
    G().sync[side] = Math.min(100, before + n);
    if (before < 100 && G().sync[side] >= 100) { sfx('rage'); log(`Sintonia cheia! <b>${G().seats[side * 2].name}</b> e <b>${G().seats[side * 2 + 1].name}</b> podem soltar a Quebradeira Geral.`); }
  };

  async function execute(e, d, run) {
    const game = G(), { side } = e, u = e.unit, foe = 1 - side;
    const to = entries()[d.to];
    const ally = to && to.side === side && !to.dead ? to : null;
    const enemy = to && to.side === foe && !to.dead && to.unit.hp > 0 ? to : null;
    const invalid = () => { throw new Error(`Jogada inválida: ${JSON.stringify(d)}`); };

    if (d.k === 'card') {
      const card = cardById(seatOf(e).deck.cards[d.i]);
      if (!card) invalid();
      if (card.target === 'foe') g.focusOn(foe, enemy || invalid());
      if (card.target === 'ally') g.focusOn(side, ally || e);
      await g.playPowerCard(side, seatOf(e).deck, d.i, run, { who: seatOf(e).name, foeDeck: enemy ? seatOf(enemy).deck : null });
      if (card.target === 'ally' && ally && ally !== e) addSync(side, 10);
      return 'again';
    }
    if (d.k === 'stance') {
      try { await g.setStance(side, u, d.id, run); } catch (err) { if (err === g.ABORT) throw err; invalid(); }
      render();
      return 'again';
    }
    if (d.k === 'give') {
      if (!ally || ally === e || e.gave) invalid();
      const n = Math.min(DUO.giveMax, u.energy, RULES.maxEnergy - ally.unit.energy);
      if (n <= 0) invalid();
      e.gave = true;
      u.energy -= n;
      await arena.giveEnergy(e.fighter, ally.fighter); check(run);
      ally.unit.energy += n;
      g.focusOn(side, ally);
      arena.popText(side, `+${n}✦`, 'info');
      log(`<b>${u.char.name}</b> passou ${n}✦ para <b>${ally.unit.char.name}</b>.`);
      addSync(side, 12);
      render();
      return 'again';
    }
    if (d.k === 'cover') {
      const cost = helpCost(e, DUO.coverCost);
      if (!ally || ally === e || u.energy < cost) invalid();
      u.energy -= cost;
      ally.cover = e.uid;
      log(`<b>${u.char.name}</b> vai dar cobertura para <b>${ally.unit.char.name}</b>.`);
      await arena.coverSign(e.fighter, ally.fighter); check(run);
      g.focusOn(side, ally);
      arena.popText(side, 'Coberto! 🛡️', 'info');
      addSync(side, 15);
      u.streak = 0;
      render();
      await wait(350); check(run);
      return 'done';
    }
    if (d.k === 'raise') {
      const cost = helpCost(e, DUO.reviveCost), s = seatOf(e);
      if (!to || to.side !== side || !to.dead || s.revives <= 0 || u.energy < cost) invalid();
      u.energy -= cost;
      s.revives--;
      await revive(e, to, run);
      addSync(side, 20);
      return 'done';
    }
    if (d.k === 'all') {
      if (!enemy || game.sync[side] < 100) invalid();
      await everybody(e, enemy, run);
      return 'done';
    }
    if (d.k === 'box') {
      if (!game.box) invalid();
      await g.openBox(side, run);
      return 'done';
    }
    // poder ou combo
    const a = d.k === 'combo' ? g.availableCombos(side).find(c => c.id === d.id) : u.char.abilities[d.i];
    if (!a || g.costOf(u, a) > u.energy) invalid();
    if (a.kind !== 'attack') {
      const who = ally && ally !== e && a.kind !== 'buff' && !a.evade ? ally : null;
      await g.act(side, a, run, { ally: who });
      if (who) addSync(side, 18);
      return 'done';
    }
    await attack(e, a, enemy || invalid(), run);
    if (d.k === 'combo') addSync(side, 15);
    return 'done';
  }

  /* Ataque com Foco em dupla e Cobertura. */
  async function attack(e, a, target, run, opts = {}) {
    const game = G(), { side } = e, foe = 1 - side;
    const last = game.lastHit[side];
    game.focusBonus = last && last.uid === target.uid && last.by !== e.uid ? DUO.focusBonus : 0;
    const guard = target.cover != null && !target.unit.evade ? entries()[target.cover] : null;
    const covering = guard && !guard.dead && guard.unit.hp > 0 && !guard.unit.stun && !guard.unit.frozen;
    const victim = covering ? guard : target;
    face(e, victim);
    if (game.focusBonus) { arena.popText(foe, `Foco em dupla! +${DUO.focusBonus * 100}%`, 'super'); addSync(side, 8); }
    if (covering) {
      // quem cobre entra na frente e o golpe é todo dele
      target.cover = null;
      log(`<b>${guard.unit.char.name}</b> entrou na frente de <b>${target.unit.char.name}</b>!`);
      guard.unit.bracing = DUO.coverTaken;
      await arena.stepIn(guard.fighter, target.fighter); check(run);
      arena.popText(foe, 'Cobertura! 🛡️', 'super');
      addSync(foe, 12);
    }
    await g.act(side, a, run, opts);
    check(run);
    game.focusBonus = 0;
    game.lastHit[side] = { uid: target.uid, by: e.uid };
    if (covering) {
      guard.unit.bracing = 0;
      await arena.stepBack(guard.fighter, homeOf(guard)); check(run);
    }
    addSync(side, 8);
    if (a.cost === 0 && e.unit.mods.basicCharge && !opts.free) { // Benjamim: sobra um pouco pro aliado mais seco
      const dry = alive(side).filter(o => o !== e).sort((x, y) => x.unit.energy - y.unit.energy)[0];
      if (dry) { dry.unit.energy = Math.min(RULES.maxEnergy, dry.unit.energy + 1); }
    }
    if (a.cost === 0 && !opts.free) face(e);
  }

  /* Sintonia cheia: cada um do time dá o seu golpe básico, de graça. */
  async function everybody(e, target, run) {
    const game = G(), { side } = e;
    game.sync[side] = 0;
    banner('QUEBRADEIRA GERAL', `${game.seats[side * 2].name} + ${game.seats[side * 2 + 1].name}`);
    sfx('siren');
    arena.tint(side ? '#4a0a24' : '#0a3a2c', .35, 400);
    render();
    await wait(1100); check(run);
    const team = [e, ...alive(side).filter(o => o !== e)];
    for (const o of team) {
      if (o.dead || o.unit.hp <= 0 || o.unit.stun || o.unit.frozen) continue;
      if (target.dead || target.unit.hp <= 0) target = alive(1 - side)[0];
      if (!target) break;
      game.active = o;
      render();
      await attack(o, o.unit.char.abilities[0], target, run, { free: true }); check(run);
    }
    game.active = e;
    game.sync[side] = 0; // os golpes da própria Quebradeira não enchem a próxima
    arena.tint(null, 0, 500);
  }

  async function revive(by, e, run) {
    const { side } = e, u = e.unit;
    const pct = DUO.reviveHp + (by.unit.mods.helper ? .2 : 0);
    log(`<b>${by.unit.char.name}</b> levantou <b>${u.char.name}</b>!`);
    banner(`${u.char.name} voltou!`, `Levantado por ${seatOf(by).name}`);
    setUnit(e, u.char, e.items);
    Object.assign(e.unit, { hp: Math.round(e.unit.maxHp * pct), energy: 2, lifeUsed: true, airbagUsed: true, barrier: 0, dealt: u.dealt, healed: u.healed });
    by.unit.healed += e.unit.hp;
    by.fighter.castStart('#5dff9e', { ms: 700 }).then(() => by.fighter.castEnd());
    e.fighter = await arena.summon(side, e.unit.char, { home: homeOf(e), squad: true }); check(run);
    e.dead = false;
    e.cover = null;
    arena.playHeal(e.fighter, ['💚', '➕']);
    render();
    await wait(500); check(run);
  }

  async function deaths(run) {
    const game = G();
    for (let again = true; again;) {
      again = false;
      for (const e of game.entries) {
        const u = e.unit, { side } = e;
        if (e.dead || u.hp > 0) continue;
        again = true;
        g.focusOn(side, e);
        g.focusOn(1 - side, alive(1 - side).find(o => o === game.active) || alive(1 - side)[0] || null);
        arena.removePrinter(side);
        if (u.char.nextPhase) {
          const next = byId(u.char.nextPhase);
          log(`<b>${u.char.name}</b> caiu… mas o sistema reiniciou!`);
          banner('FASE 2', `${next.name} · ${next.title}`);
          e.fighter = await arena.transform(side, next); check(run);
          const { energy, dealt, healed } = u;
          setUnit(e, next, e.items);
          Object.assign(e.unit, { energy, dealt, healed });
          arena.popText(side, 'Fase 2!', 'crit');
          render();
          continue;
        }
        e.dead = true;
        e.cover = null;
        g.track.card(u.char, 'f');
        if (game.players[1 - side].unit) g.track.card(game.players[1 - side].unit.char, 'ko');
        log(`<b>${u.char.name}</b>, de ${seatOf(e).name}, foi derrotado!`);
        banner(`${u.char.name} caiu!`, 'K.O.');
        if (game.players[1 - side].unit) await g.revenge(side, u, run);
        if (u.mods.legacy) {
          const heir = alive(side)[0];
          if (heir) {
            heir.unit.energy = Math.min(RULES.maxEnergy, heir.unit.energy + 4);
            heir.unit.shield = 2;
            heir.fighter.setShield(true);
            log(`O <b>Testamento</b> de ${u.char.name} deixou +4✦ e um escudo para ${heir.unit.char.name}.`);
          }
        }
        render();
        g.focusOn(side, e);
        await arena.kill(side); check(run);
        e.fighter = null;
        g.focusOn(side, alive(side)[0] || null);
      }
    }
    render();
    const left = [alive(0).length, alive(1).length];
    if (!left[0] || !left[1]) await finish(left[0] ? 0 : left[1] ? 1 : 1 - (game.active?.side ?? 0), run);
  }

  async function finish(winner, run) {
    const game = G();
    game.over = true;
    game.turn = null;
    game.active = null;
    game.event = null;
    g.clearBottom();
    render();
    const won = winner === game.mySide;
    for (const e of game.entries) g.track.card(e.unit.char, e.side === winner ? 'w' : 'l');
    const clean = !game.teams[winner].some(e => e.dead);
    if (won && clean) g.track.mine('sweep');
    if (clean) g.narrate('varreu');
    g.celebrateTitles(g.track.finish({ me: { name: g.savedName() || 'Jogador', won }, post: isHost() }));
    sfx(won ? 'win' : 'lose');
    await Promise.all(alive(winner).map(e => e.fighter.celebrate())); check(run);
    await wait(300); check(run);
    $('#plates').innerHTML = '';
    $('#chat').hidden = true;
    const names = [0, 1].map(k => game.seats[winner * 2 + k].name);
    const top = [...game.entries].sort((a, b) => b.unit.dealt - a.unit.dealt)[0];
    const medic = [...game.entries].sort((a, b) => b.unit.healed - a.unit.healed)[0];
    await g.endScreen({
      won,
      eyebrow: won ? 'Dupla campeã' : `${names.join(' e ')} levaram essa`,
      title: won ? 'Vitória!' : 'Derrota',
      sub: `Maior dano: ${top.unit.char.name}, de ${seatOf(top).name} (${top.unit.dealt}).${medic.unit.healed ? ` Anjo da guarda: ${medic.unit.char.name}, de ${seatOf(medic).name} (${medic.unit.healed} de cura).` : ''}`,
      again: 'Voltar para a sala',
      chest: won ? 'especial' : 'derrota',
    }, run);
  }

  /* ================================================================ bots */

  const auto = () => !!window.duelo?.autoplay; // ?debug: a própria tela joga sozinha (testes)

  function botDecide(e) {
    const game = G(), { side } = e, u = e.unit, foes = alive(1 - side), friends = alive(side);
    const pick = list => list[Math.floor(Math.random() * list.length)];
    // ajudas
    const fallen = game.teams[side].find(o => o.dead);
    if (fallen && seatOf(e).revives > 0 && u.energy >= helpCost(e, DUO.reviveCost) && Math.random() < .8) return { k: 'raise', to: fallen.uid };
    const weakest = [...foes].sort((a, b) => a.unit.hp - b.unit.hp)[0];
    const hurt = [...friends].sort((a, b) => a.unit.hp / a.unit.maxHp - b.unit.hp / b.unit.maxHp)[0];
    const pose = g.cpuStance(side, u, weakest.unit);
    if (pose) return { k: 'stance', id: pose };
    const deck = seatOf(e).deck;
    const ci = g.cpuCard(deck, u, weakest.unit, u.energy);
    if (ci >= 0) {
      const c = cardById(deck.cards[ci]);
      return { k: 'card', i: ci, to: c.target === 'foe' ? weakest.uid : c.target === 'ally' && c.kind === 'cura' ? hurt.uid : e.uid };
    }
    if (game.sync[side] >= 100) return { k: 'all', to: weakest.uid };
    if (game.box && Math.random() < .3) return { k: 'box' };
    const usable = u.char.abilities.map((a, i) => ({ a, i })).filter(({ a }) => g.costOf(u, a) <= u.energy);
    const heal = usable.find(({ a }) => a.kind === 'heal');
    if (heal && hurt.unit.hp / hurt.unit.maxHp < .5 && !hurt.unit.cauterized && Math.random() < .85) return { k: 'ab', i: heal.i, to: hurt.uid };
    const shield = usable.find(({ a }) => a.kind === 'shield');
    if (shield && hurt.unit.hp / hurt.unit.maxHp < .6 && !hurt.unit.shield && Math.random() < .35) return { k: 'ab', i: shield.i, to: shield.a.evade ? e.uid : hurt.uid };
    const buff = usable.find(({ a }) => a.kind === 'buff' && u.buffs < a.max);
    if (buff && Math.random() < .3) return { k: 'ab', i: buff.i, to: e.uid };
    if (hurt !== e && hurt.cover == null && hurt.unit.hp / hurt.unit.maxHp < .35 && u.hp / u.maxHp > .6 && u.energy >= helpCost(e, DUO.coverCost) && Math.random() < .3) return { k: 'cover', to: hurt.uid };
    if (!e.gave && u.energy >= 8 && Math.random() < .25) {
      const dry = friends.filter(o => o !== e && o.unit.energy <= 4);
      if (dry.length) return { k: 'give', to: pick(dry).uid };
    }
    const options = [
      ...usable.filter(({ a }) => a.kind === 'attack').map(x => ({ d: { k: 'ab', i: x.i }, a: x.a })),
      ...g.availableCombos(side).filter(c => g.costOf(u, c) <= u.energy).map(c => ({ d: { k: 'combo', id: c.id }, a: c })),
    ].flatMap(o => foes.map(f => ({
      d: { ...o.d, to: f.uid },
      score: g.attackScore(u, f.unit, o.a, f.unit.energy) * (game.lastHit[side]?.uid === f.uid ? 1.12 : 1) * (f.unit.evade ? .3 : 1) + (1 - f.unit.hp / f.unit.maxHp) * 8,
    }))).sort((a, b) => b.score - a.score);
    return options[options.length > 2 && Math.random() < .2 ? 1 : 0].d;
  }

  /* ================================================================ a vez do jogador */

  async function askPlayer(e, run) {
    const until = performance.now() + DUO.turnTime * 1000;
    const clock = setInterval(() => {
      const left = Math.max(0, Math.ceil((until - performance.now()) / 1000));
      $('#turn-who').textContent = `Sua vez · ${left}s`;
      if (left <= 5 && left > 0) sfx('tick');
    }, 1000);
    let timer;
    const timeout = new Promise(resolve => {
      timer = setTimeout(() => {
        const weakest = [...alive(1 - e.side)].sort((a, b) => a.unit.hp - b.unit.hp)[0];
        g.toast('Tempo esgotado: foi de golpe básico');
        resolve({ k: 'ab', i: 0, to: weakest.uid });
      }, DUO.turnTime * 1000);
    });
    banner('Sua vez!', e.unit.char.name);
    try {
      return await Promise.race([timeout, choose(e)]);
    } finally {
      clearInterval(clock);
      clearTimeout(timer);
      endTargeting();
    }
  }

  async function choose(e) {
    const { side } = e, u = e.unit, game = G();
    for (;;) {
      const friends = alive(side), foes = alive(1 - side);
      const extras = [{ tag: 'Dupla', name: '🤝 Ajudar o time', desc: 'Passar energia, dar cobertura ou levantar quem caiu.', cls: 'is-help', value: { k: 'help' } }];
      if (game.sync[side] >= 100) extras.unshift({ tag: 'Sintonia 100%', name: 'Quebradeira Geral', desc: 'O time inteiro bate no mesmo alvo, um atrás do outro.', cost: 0, cls: 'is-ult', color: `var(--side-${side})`, value: { k: 'all' } });
      const c = await g.pickAbility(side, { extras, canHeal: friends.some(o => o.unit.hp < o.unit.maxHp || g.ailing(o.unit)) });
      let d;
      if (c.stance) d = { k: 'stance', id: c.stance };
      else if (c.card != null) {
        const card = cardById(seatOf(e).deck.cards[c.card]);
        if (card.target === 'foe') d = await aim(foes, `${card.icon} ${card.name}: em quem?`, { k: 'card', i: c.card });
        else if (card.target === 'ally' && friends.length > 1) d = await aim(friends, `${card.icon} ${card.name}: para quem?`, { k: 'card', i: c.card });
        else d = { k: 'card', i: c.card, to: e.uid };
      } else if (c.box) d = { k: 'box' };
      else if (c.k === 'help') d = await help(e);
      else if (c.k === 'all') d = await aim(foes, 'Quebradeira Geral: em quem?', { k: 'all' });
      else {
        const base = c.duo ? { k: 'combo', id: c.id } : { k: 'ab', i: u.char.abilities.indexOf(c) };
        if (c.kind === 'attack') d = await aim(foes, `${c.name}: escolha o alvo`, base, c);
        else if (c.kind === 'buff' || c.evade) d = { ...base, to: e.uid };
        else {
          const list = c.kind === 'heal' ? friends.filter(o => o.unit.hp < o.unit.maxHp || (c.cleanse && g.ailing(o.unit))) : friends;
          d = await aim(list, `${c.name}: para quem?`, base);
        }
      }
      if (d) return d; // null = voltou
    }
  }

  async function help(e) {
    const { side } = e, u = e.unit, friends = alive(side).filter(o => o !== e);
    const fallen = G().teams[side].filter(o => o.dead), s = seatOf(e);
    const cover = helpCost(e, DUO.coverCost), raise = helpCost(e, DUO.reviveCost);
    const needy = friends.filter(o => o.unit.energy < RULES.maxEnergy);
    const what = await options([
      { tag: 'Não gasta a vez', name: '⚡ Passar energia', desc: `Dá até ${DUO.giveMax}✦ seus para um aliado. Uma vez por turno.`, disabled: e.gave || u.energy < 1 || !needy.length, title: e.gave ? 'Já passou neste turno' : '', value: 'give' },
      { tag: 'Cobertura', name: '🛡️ Entrar na frente', desc: `O próximo ataque no aliado cai em você, com ${Math.round((1 - DUO.coverTaken) * 100)}% menos dano. Vale até a sua próxima vez.`, cost: cover, disabled: u.energy < cover || !friends.length, value: 'cover' },
      { tag: 'Resgate', name: '💚 Levantar caído', desc: `Um aliado volta com ${Math.round((DUO.reviveHp + (u.mods.helper ? .2 : 0)) * 100)}% da vida. ${s.revives ? 'Uma vez por luta.' : 'Você já usou.'}`, cost: raise, disabled: !fallen.length || !s.revives || u.energy < raise, title: fallen.length ? '' : 'Ninguém do seu time caiu', value: 'raise' },
    ], 'Como você vai ajudar?');
    if (!what) return null;
    if (what === 'give') return aim(needy, 'Energia para quem?', { k: 'give' });
    if (what === 'cover') return aim(friends, 'Quem você vai proteger?', { k: 'cover' });
    return aim(fallen, 'Quem você vai levantar?', { k: 'raise' });
  }

  /* Botões avulsos + Voltar. Resolve com o valor escolhido ou null. */
  function options(list, prompt) {
    return new Promise(resolve => {
      const box = $('#abilities');
      box.innerHTML = '';
      g.setPrompt(`${prompt} (Esc volta)`);
      const onEsc = ev => { if (ev.key === 'Escape') done(null); };
      const done = v => { removeEventListener('keydown', onEsc); g.setChoose(null); sfx('click'); box.innerHTML = ''; g.setPrompt(''); resolve(v); };
      addEventListener('keydown', onEsc);
      for (const x of list) {
        const b = g.optionButton(x);
        b.onclick = () => done(x.value);
        box.append(b);
      }
      const back = document.createElement('button');
      back.type = 'button'; back.className = 'btn swap-cancel'; back.textContent = 'Voltar';
      back.onclick = () => done(null);
      box.append(back);
      g.setChoose(i => { const b = box.querySelectorAll('.ability')[i]; if (b && !b.disabled) b.click(); });
    });
  }

  let targeting = null;
  function endTargeting() {
    targeting = null;
    arena.setTargets([]);
    document.querySelectorAll('.is-target').forEach(el => el.classList.remove('is-target'));
  }

  /* Escolher alguém em campo: pelos botões, pela placa em cima do boneco ou pelo painel. */
  async function aim(list, prompt, base, ability = null) {
    if (!list.length) return null;
    const u = G().active.unit;
    const picked = new Promise(resolve => { targeting = { list, resolve }; });
    for (const e of list) { e.plate?.classList.add('is-target'); e.row?.classList.add('is-target'); }
    arena.setTargets(list.map(e => e.fighter).filter(Boolean));
    const menu = options(list.map(e => {
      const est = ability ? g.damage(u, e.unit, ability, { shielded: e.unit.shield > 0, random: false }) : null;
      const total = est ? est.dmg * (ability.hits || 1) : 0;
      const hint = e.dead ? 'Fora de combate' : est
        ? `≈ ${total} de dano${est.eff > 1 ? ' · super efetivo' : est.eff < 1 ? ' · pouco efetivo' : ''}${e.unit.evade ? ' · vai desviar!' : ''}${e.cover != null ? ` · coberto por ${entries()[e.cover].unit.char.name}` : ''}`
        : `${e.unit.energy}✦ de energia`;
      return {
        tag: seatOf(e).name, name: e.unit.char.name, desc: `${e.dead ? '' : `❤ ${e.unit.hp}/${e.unit.maxHp} · `}${hint}`,
        cls: `is-aim${total >= e.unit.hp + e.unit.barrier && est ? ' is-lethal' : ''}`, color: `var(--side-${e.side})`, value: e,
      };
    }), prompt);
    const e = await Promise.race([menu, picked]);
    endTargeting();
    $('#abilities').innerHTML = '';
    return e ? { ...base, to: e.uid } : null;
  }

  function clickUnit(e) {
    if (targeting?.list.includes(e)) { targeting.resolve(e); return; }
    if (!targeting && e.side !== G().mySide && !e.dead && !G().over) { // fora da mira: marca o alvo para a dupla
      net.send({ t: 'ping', uid: e.uid });
      markTarget(e.uid, G().mySeat);
    }
  }

  function markTarget(uid, seat) {
    const e = entries()?.[uid];
    if (!e?.plate || e.dead) return;
    e.plate.dataset.ping = `🎯 ${G().seats[seat].name}`;
    sfx('tick');
    clearTimeout(e.pingTimer);
    e.pingTimer = setTimeout(() => delete e.plate.dataset.ping, 4500);
  }

  /* ================================================================ HUD */

  function buildPanels() {
    for (const side of [0, 1]) {
      const el = $(`#pp-${side}`);
      el.className = `pp pp-squad pp-duo${side ? ' pp-right' : ''}`;
      el.style.setProperty('--side', `var(--side-${side})`);
      el.innerHTML = `<div class="duo-sync" title="Sintonia: enche com ataques, ajudas e combos. Cheia, libera a Quebradeira Geral."><span>Sintonia</span><i><b></b></i><em></em></div>`;
      for (const seat of [side * 2, side * 2 + 1]) {
        const box = document.createElement('div');
        box.className = 'duo-owner';
        box.innerHTML = `<p class="duo-owner-name"></p>`;
        for (const e of G().teams[side].filter(x => x.seat === seat)) {
          const row = e.row = document.createElement('button');
          row.type = 'button';
          row.className = 'sq-row';
          row.innerHTML = `
            <span class="sq-photo"><img alt=""></span>
            <span class="sq-info">
              <span class="sq-top"><b class="sq-name"></b><span class="sq-en"></span></span>
              <span class="hpbar"><i class="hp-lag"></i><i class="hp-fill"></i><span class="hp-text"></span></span>
              <span class="statuses"></span>
            </span>`;
          row.onclick = () => clickUnit(e);
          box.append(row);
        }
        G().seats[seat].box = box;
        el.append(box);
      }
    }
    $('#turn-queue').hidden = false;
  }

  function buildPlates() {
    const layer = $('#plates');
    layer.innerHTML = '';
    for (const e of entries()) {
      const p = e.plate = document.createElement('button');
      p.type = 'button';
      p.tabIndex = -1;
      p.className = 'plate';
      p.style.setProperty('--side', `var(--side-${e.side})`);
      p.innerHTML = '<b></b><i><u></u></i>';
      p.onclick = () => clickUnit(e);
      layer.append(p);
    }
    arena.onFrame = placePlates;
  }

  function placePlates() {
    if (G().mode !== 'duo' || !entries()) { arena.onFrame = null; return; }
    for (const e of entries()) {
      const p = e.plate;
      if (!p) continue;
      const show = !!e.fighter && !e.dead && !arena.cinemaShot && e.fighter.root.visible;
      p.style.visibility = show ? '' : 'hidden';
      if (!show) continue;
      const { x, y } = arena.project(e.fighter.headPos().setY(e.fighter.headPos().y + .95));
      p.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
    }
  }

  function render() {
    const game = G();
    g.renderDeck();
    if (!game.teams) return;
    for (const side of [0, 1]) {
      const el = $(`#pp-${side}`);
      el.classList.toggle('is-active', game.turn === side && !game.over);
      const sync = el.querySelector('.duo-sync');
      sync.style.setProperty('--v', `${game.sync[side]}%`);
      sync.classList.toggle('is-full', game.sync[side] >= 100);
      sync.querySelector('em').textContent = `${Math.round(game.sync[side])}%`;
    }
    game.seats.forEach((s, i) => {
      s.box.querySelector('.duo-owner-name').textContent = `${s.bot ? '🤖 ' : ''}${s.name}${i === game.mySeat ? ' (você)' : ''} · ${s.deck.cards.length} 🃏`;
    });
    for (const e of game.entries) {
      const u = e.unit, { row, plate } = e;
      const img = row.querySelector('img'), src = photoUrl(u.char);
      if (img.getAttribute('src') !== src) { img.src = src; img.style.objectPosition = u.char.cardPos; }
      row.classList.toggle('is-dead', e.dead);
      row.classList.toggle('is-turn', game.active === e);
      row.querySelector('.sq-name').textContent = u.char.name;
      row.querySelector('.sq-en').textContent = e.dead ? '✖' : `${u.energy}✦`;
      g.setBar(row.querySelector('.hpbar'), u);
      const st = e.dead ? '' : (e.cover != null ? `<span class="status shield" title="Coberto por ${entries()[e.cover].unit.char.name}">🛡️ coberto</span>` : '') + g.statusHTML(u);
      const stEl = row.querySelector('.statuses');
      if (stEl.dataset.html !== st) { stEl.innerHTML = st; stEl.dataset.html = st; }
      if (!plate) continue;
      plate.querySelector('b').textContent = `${ELEMENTS[u.char.element].icon} ${u.char.name}`;
      plate.querySelector('u').style.width = `${Math.max(0, u.hp / u.maxHp) * 100}%`;
      plate.classList.toggle('is-turn', game.active === e);
      plate.classList.toggle('is-low', u.hp / u.maxHp <= .25);
      plate.classList.toggle('is-mine', mine(e));
    }
    $('#turn-round').textContent = `Rodada ${Math.max(1, game.round)}${game.event ? ` · ${game.event.icon} ${game.event.name}` : ''}${game.overtime ? ' · Prorrogação' : ''}`;
    const who = $('#turn-who');
    if (!game.active) who.textContent = game.over ? 'Fim' : 'Preparando';
    else if (!(mine(game.active) && who.textContent.startsWith('Sua vez'))) who.textContent = mine(game.active) ? 'Sua vez' : `Vez de ${seatOf(game.active).name}`;
    who.style.color = game.turn == null ? '' : `var(--side-${game.turn})`;
    const next = [game.active, ...(game.queue || []).map(uid => game.entries[uid])].filter(e => e && !e.dead);
    const html = next.map((e, i) => `<img class="${i === 0 && e === game.active ? 'is-now' : ''}" style="--side:var(--side-${e.side});object-position:${e.unit.char.cardPos}" src="${photoUrl(e.unit.char)}" alt="" title="${e.unit.char.name} (${seatOf(e).name})">`).join('');
    const q = $('#turn-queue');
    if (q.dataset.html !== html) { q.innerHTML = html; q.dataset.html = html; }
  }

  /* ---- recados rápidos */
  const chat = $('#chat-list');
  chat.innerHTML = PHRASES.map((p, i) => `<button type="button" data-i="${i}">${p.text}${p.team ? '<small>só a dupla vê</small>' : ''}</button>`).join('');
  let lastChat = 0;
  chat.querySelectorAll('button').forEach(b => {
    b.onclick = () => {
      chat.hidden = true;
      if (performance.now() - lastChat < 900) return;
      lastChat = performance.now();
      net.send({ t: 'chat', i: Number(b.dataset.i) });
      bubble(G().mySeat, Number(b.dataset.i));
    };
  });
  $('#chat-toggle').onclick = () => { sfx('click'); chat.hidden = !chat.hidden; };

  function bubble(seat, i) {
    const p = PHRASES[i], game = G();
    if (!p || game.mode !== 'duo' || !game.teams || (p.team && seat >> 1 !== game.mySide)) return;
    const el = document.createElement('div');
    el.className = `chat-bubble${seat >> 1 ? ' from-right' : ''}`;
    el.style.setProperty('--side', `var(--side-${seat >> 1})`);
    el.innerHTML = `<small>${game.seats[seat].name}</small>${p.text}`;
    $('#chat-feed').append(el);
    sfx('hover');
    setTimeout(() => el.remove(), 3600);
  }

  /* Emote: quem está agindo, ou a primeira carta de pé do jogador. `seat` null = eu. */
  function emote(seat, id) {
    const game = G(), from = seat ?? game.mySeat, x = emoteById(id);
    if (!x || !game.teams || !game.seats[from]) return;
    const list = alive(from >> 1).filter(e => e.seat === from && e.fighter);
    const e = list.find(o => o === game.active) || list[0];
    if (e) e.fighter.emote(id);
  }

  return {
    render, backToRoom, isHost, emote,
    /* Posturas: quem está escolhendo agora (no meu computador), contra quem e os bonecos. */
    stanceViewer: () => {
      const game = G(), e = game.active;
      if (!game.teams) return null;
      const me = e && !e.dead && mine(e) ? e : entries().find(o => mine(o) && !o.dead);
      return me ? { side: me.side, u: me.unit } : null;
    },
    stanceFoe: u => { const e = entries().find(o => o.unit === u); return e ? alive(1 - e.side)[0]?.unit ?? null : null; },
    stancePairs: () => (G().teams ? entries().filter(e => !e.dead).map(e => [e.fighter, e.unit]) : []),
    clutch: () => !!G().teams && [0, 1].some(side => alive(side).length === 1),
    inRoom: () => !!room,
    leaveRoom: () => { room = null; busy = false; },
    /* Minhas cartas de power-up, também na vez dos outros. */
    myDeck: () => G().seats?.[G().mySeat]?.deck && G().teams ? G().seats[G().mySeat].deck : null,
    cleanup: () => {
      mate = null;
      arena.wide = false;
      arena.onFrame = null;
      arena.setTargets([]);
      document.body.classList.remove('duo-mode');
      $('#plates').innerHTML = '';
      $('#turn-queue').hidden = true;
      $('#team-mate').hidden = true;
      $('#chat').hidden = true;
      $('#chat-list').hidden = true;
      $('#duo-lobby').hidden = true;
    },
  };
}
