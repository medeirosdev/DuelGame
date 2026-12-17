/* ==========================================================================
   Modos montados em cima do X1 (game.js → fight): Torre, Draft caótico e
   Torneio. Cada um prepara os times, chama fight() quantas vezes precisar e
   mostra as telas do meio do caminho.

   Torneio online: a sala tem até 8 lugares e todo mundo roda todas as lutas
   com a mesma semente, então quem perdeu (ou espera) assiste ao vivo em 3D. O
   anfitrião joga pelos bots e por quem cair, mandando `as: lugar`.
   ========================================================================== */

import { THEMES, wait } from './arena.js';
import { byId, baseId, photoUrl, TEAM_SIZE } from './data.js';
import { itemById, randomLoadout, ITEMS, MAX_ITEMS } from './items.js';
import { CARD_RULES } from './cards.js';
import { seededRandom } from './net.js';
import { drawRules, mergeRules } from './rules.js';
import { outfits, validOutfits } from './skins.js';
import { myTitle, titleName, record, award } from './stats.js';
import { sfx } from './sfx.js';
import { quiet } from './narrator.js';

const esc = s => String(s ?? '').replace(/[<>&"']/g, '');
const pickN = (list, n, random = Math.random) => {
  const pool = [...list], out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  return out;
};
const rollTheme = () => THEMES[Math.floor(Math.random() * THEMES.length)].id;
const face = id => `<img src="${photoUrl(byId(id))}" alt="" style="object-position:${byId(id).cardPos}">`;

export function createModes(g) {
  const { $, arena, net, check } = g;

  /* ================================================================ tela de escolha (1 entre N) */

  function pickOne({ eyebrow, title, sub = '', side = '', tiles, cls = '' }) {
    return new Promise(resolve => {
      hideScreens();
      $('#choice-eyebrow').textContent = eyebrow;
      $('#choice-title').textContent = title;
      $('#choice-sub').textContent = sub;
      $('#choice-side').innerHTML = side;
      $('#choice-side').hidden = !side;
      const box = $('#choice-tiles');
      box.className = `choice-tiles ${cls}`;
      box.innerHTML = '';
      tiles.forEach((t, i) => {
        const b = t.el || document.createElement('button');
        if (!t.el) { b.type = 'button'; b.className = `choice-tile ${t.cls || ''}`; b.style.setProperty('--c', t.color || 'var(--violet)'); b.innerHTML = t.html; }
        b.style.animationDelay = `${.08 + i * .08}s`;
        b.addEventListener('pointerenter', () => sfx('hover'));
        const go = () => { if ($('#screen-choice').hidden) return; sfx('card'); $('#screen-choice').hidden = true; resolve(t.value); };
        b.addEventListener('click', go);
        if (t.el) b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
        box.append(b);
      });
      $('#screen-choice').hidden = false;
      if (g.auto()) setTimeout(() => box.firstElementChild?.click(), 120);
    });
  }
  function hideScreens() { document.querySelectorAll('.screen').forEach(s => { s.hidden = true; }); $('#hud').hidden = true; }

  const guard = (run, err) => { if (err !== g.ABORT && run === g.game.run) { console.error(err); g.showMenu(); g.toast('Deu ruim nesse modo. Voltei para o menu.'); } };

  /* ================================================================ Torre */

  const FLOORS = 7;
  const FLOOR_NAMES = ['Portaria', 'Garagem', 'Sala de Reunião', 'Refeitório', 'TI (ninguém entra)', 'Diretoria', 'Cobertura'];
  const FOES = [1, 1, 2, 2, 3, 3, 3];
  const BOONS = [
    { icon: '🍲', name: 'Marmita do porteiro', desc: 'Cura 50% da vida de todo o time', now: t => healAll(t, .5) },
    { icon: '💉', name: 'Soro na veia', desc: 'Enche a vida de quem está pior, mesmo caído', now: t => { const id = [...t.team].sort((a, b) => t.hp[a] - t.hp[b])[0]; t.hp[id] = 1; } },
    { icon: '🏋️', name: 'Plano da academia', desc: '+25 de vida máxima para o time', mods: { hp: 25 } },
    { icon: '🥊', name: 'Treino de saco', desc: '+3 de ATK para o time', mods: { atk: 3 } },
    { icon: '🧱', name: 'Reboco na cara', desc: '+4 de DEF para o time', mods: { def: 4 } },
    { icon: '🥤', name: 'Energético vencido', desc: '+15% de dano em tudo', mods: { dmg: .15 } },
    { icon: '🎯', name: 'Óculos de grau', desc: '+15% de chance de crítico', mods: { crit: .15 } },
    { icon: '🧛', name: 'Canudo reutilizável', desc: 'O time rouba 12% do dano como vida', mods: { lifesteal: .12 } },
    { icon: '🔋', name: 'Pilha palito', desc: 'Começa toda luta com +3✦', now: t => { t.energy += 3; } },
    { icon: '📶', name: 'Senha do Wi-Fi', desc: '+1✦ por turno', mods: { energyPerTurn: 1 } },
    { icon: '⛑️', name: 'Equipe de resgate', desc: 'Quem cai volta no andar seguinte com 60% de vida', once: true, now: t => { t.revive = .6; } },
    { icon: '🃏', name: 'Baralho na meia', desc: '+2 cartas de power-up no começo de cada luta', now: t => { t.cards += 2; } },
    { icon: '🎒', name: 'Achados e perdidos', desc: 'Um item novo para cada carta do time', now: t => { for (const id of t.team) { const free = ITEMS.filter(i => !t.loadout[id].includes(i.id)); t.loadout[id] = [...t.loadout[id], free[Math.floor(Math.random() * free.length)].id]; } } },
    { icon: '🌵', name: 'Cacto no elevador', desc: 'Devolve 20% do dano que o time leva', mods: { thorns: .2 } },
    { icon: '💧', name: 'Bebedouro portátil', desc: 'Cura 4 de vida no começo de cada turno', mods: { regen: 4 } },
    { icon: '🏷️', name: 'Crachá de gerente', desc: 'Poderes custam 1✦ a menos', once: true, mods: { discount: 1 } },
    { icon: '🤝', name: 'Pacto com o síndico', desc: '+35% de dano, mas −18 de vida máxima', mods: { dmg: .35, hp: -18 } },
  ];
  const healAll = (t, k) => { for (const id of t.team) if (t.hp[id] > 0) t.hp[id] = Math.min(1, t.hp[id] + k); };

  function towerSide(t, floor) {
    const ladder = Array.from({ length: FLOORS }, (_, i) => FLOORS - 1 - i)
      .map(i => `<li class="${i < floor ? 'is-done' : i === floor ? 'is-now' : ''}"><b>${i + 1}</b>${FLOOR_NAMES[i]}</li>`).join('');
    const team = t.team.map(id => `<div class="tw-unit${t.hp[id] <= 0 ? ' is-down' : ''}">${face(id)}<span>${byId(id).name}</span><i style="--w:${t.hp[id] * 100}%"></i></div>`).join('');
    const got = t.boons.length ? `<p class="tw-got">${t.boons.map(b => `<span title="${b.name}: ${b.desc}">${b.icon}</span>`).join('')}</p>` : '';
    return `<ol class="tw-ladder">${ladder}</ol><div class="tw-team">${team}${got}</div>`;
  }

  async function startTower() {
    let run = g.beginBattle('tower', {});
    g.game.replay = startTower;
    try {
      hideScreens();
      const team = await g.pickTeam(`Escolha ${TEAM_SIZE} cartas`, `Torre · ${FLOORS} andares com a mesma vida`, { custom: true });
      check(run);
      const loadout = await g.equipTeam(team, 'Torre', 'duelo-itens-p1');
      check(run);
      const t = { team, loadout: { ...loadout }, outfit: outfits(team), hp: Object.fromEntries(team.map(id => [id, 1])), mods: {}, boons: [], energy: 0, cards: 0, revive: .2, hand: g.sleeve() };
      for (let floor = 0; floor < FLOORS; floor++) {
        const top = floor === FLOORS - 1;
        const rules = top ? drawRules(1) : [];
        if (floor) {
          run = g.beginBattle('tower', {});
          g.game.replay = startTower;
        }
        const foes = pickN(g.PLAYABLE.filter(c => !team.includes(c.id)), FOES[floor]).map(c => c.id);
        const alive = team.filter(id => t.hp[id] > 0);
        const me = {
          name: 'Você', isMe: true, team: alive, loadout: t.loadout, outfit: t.outfit, cards: t.hand, deal: (floor ? 1 : CARD_RULES.start) + t.cards,
          energy: t.energy, tune: { mods: t.mods }, hpPct: t.hp,
        };
        const enemy = {
          name: top ? 'O Síndico' : `Andar ${floor + 1}`, isCPU: true, team: foes,
          loadout: Object.fromEntries(foes.map(id => [id, randomLoadout(Math.min(MAX_ITEMS, 1 + floor))])),
          tune: { hp: 1 + floor * .05 + (top ? .1 : 0), mods: { dmg: floor * .03 } },
        };
        const win = await g.fight(run, {
          theme: rollTheme(), sides: [me, enemy], mod: rules.length ? mergeRules(rules) : null,
          intro: [`Andar ${floor + 1}`, `${FLOOR_NAMES[floor]}${rules.length ? ` · ${rules[0].icon} ${rules[0].desc}` : ''}`],
        });
        if (!floor) g.spendSleeve();
        if (win !== 0) {
          record('towerBest', floor);
          await g.endScreen({
            won: false, eyebrow: 'Torre', title: 'Caiu do prédio', sub: floor ? `Você passou de ${floor} ${floor > 1 ? 'andares' : 'andar'} e parou em: ${FLOOR_NAMES[floor]}.` : 'Barrado na portaria.',
            again: 'Subir de novo', chest: floor >= 5 ? 'especial' : floor >= 2 ? 'vitoria' : 'derrota',
          }, run);
          return;
        }
        // quanto de vida sobrou em cada um; quem caiu volta machucado
        const left = g.survivors(0);
        for (const id of team) t.hp[id] = t.hp[id] > 0 ? (left[id] ?? 0) : t.hp[id];
        t.hand = g.game.players[0].deck.cards.slice(0, CARD_RULES.max - 1);
        record('towerBest', floor + 1);
        if (top) break;
        for (const id of team) t.hp[id] = t.hp[id] > 0 ? Math.min(1, t.hp[id] + .25) : t.revive;
        const options = pickN(BOONS.filter(b => !(b.once && t.boons.includes(b))), 3);
        await quiet();
        check(run);
        const boon = await pickOne({
          eyebrow: `Torre · andar ${floor + 1} limpo`, title: 'Escolha uma bênção', sub: 'O time recuperou 25% da vida. Vale até o fim da subida.',
          side: towerSide(t, floor + 1), cls: 'is-boons',
          tiles: options.map(b => ({ value: b, color: '#74f0c4', html: `<span class="ct-icon">${b.icon}</span><b>${b.name}</b><small>${b.desc}</small>` })),
        });
        check(run);
        t.boons.push(boon);
        boon.now?.(t);
        for (const [k, v] of Object.entries(boon.mods || {})) t.mods[k] = (t.mods[k] || 0) + v;
      }
      g.celebrateTitles(award('tower'));
      await g.endScreen({ won: true, eyebrow: 'Torre', title: 'Você é o dono da cobertura!', sub: `${FLOORS} andares sem trocar de time. O Síndico devolveu as chaves.`, again: 'Subir de novo', chest: 'topo' }, run);
    } catch (err) { guard(run, err); }
  }

  /* ================================================================ Draft caótico */

  async function startDraft() {
    const run0 = g.game.run;
    const mode = await pickOne({
      eyebrow: 'Draft caótico', title: 'Contra quem?', sub: 'O jogo sorteia 3 cartas e você fica com 1, três vezes. Itens e regras também saem no sorteio.',
      tiles: [
        { value: 'cpu', color: '#74f0c4', html: '<span class="ct-icon">🤖</span><b>Contra a CPU</b><small>Ela também pega o que vier</small>' },
        { value: 'pvp', color: '#ff9ac0', html: '<span class="ct-icon">👥</span><b>2 jogadores</b><small>Escolhem alternado, no mesmo PC</small>' },
      ],
    });
    if (run0 !== g.game.run) return;
    runDraft(mode);
  }

  async function runDraft(mode) {
    const run = g.beginBattle('draft', { pvp: mode === 'pvp' });
    g.game.replay = () => runDraft(mode);
    try {
      const humans = mode === 'pvp' ? [0, 1] : [0], teams = [[], []], items = [{}, {}], names = mode === 'pvp' ? ['Jogador 1', 'Jogador 2'] : ['Você', 'CPU'];
      const free = () => g.PLAYABLE.filter(c => !teams.flat().includes(c.id));
      for (let round = 0; round < TEAM_SIZE; round++) {
        for (const side of [0, 1]) {
          const offer = pickN(free(), 3).map(c => ({ c, items: randomLoadout() }));
          let got = offer[Math.floor(Math.random() * 3)];
          if (humans.includes(side)) {
            got = await pickOne({
              eyebrow: `${names[side]} · escolha ${round + 1} de ${TEAM_SIZE}`, title: 'Pegue uma carta', sub: 'Cada uma já vem com 6 itens sorteados.', cls: 'is-cards',
              side: teams[side].length ? `<div class="tw-team">${teams[side].map(id => `<div class="tw-unit">${face(id)}<span>${byId(id).name}</span></div>`).join('')}</div>` : '',
              tiles: offer.map(o => {
                const el = document.createElement('div');
                const card = g.makeCard(o.c, o.items);
                el.className = 'draft-slot'; el.tabIndex = 0; el.setAttribute('role', 'button'); el.setAttribute('aria-label', `Pegar ${o.c.name}`);
                el.append(card);
                el.insertAdjacentHTML('beforeend', `<p class="draft-items">${o.items.map(id => `<span title="${itemById(id).desc}">${itemById(id).icon} ${itemById(id).name}</span>`).join('')}</p>`);
                return { value: o, el };
              }),
            });
            check(run);
          }
          teams[side].push(got.c.id);
          items[side][got.c.id] = got.items;
        }
      }
      const rules = drawRules(2);
      hideScreens();
      await spinRules(rules, run);
      const win = await g.fight(run, {
        theme: rollTheme(), mod: mergeRules(rules),
        sides: [0, 1].map(i => ({ name: names[i], isMe: mode === 'cpu' && i === 0, isCPU: !humans.includes(i), team: teams[i], loadout: items[i], outfit: humans.includes(i) ? outfits(teams[i]) : {} })),
        intro: ['Draft caótico!', rules.map(r => `${r.icon} ${r.name}`).join(' + ')],
      });
      const won = mode === 'pvp' || win === 0;
      if (mode === 'cpu' && won) g.celebrateTitles(award('drafts'));
      const w = g.game.players[win];
      await g.endScreen({
        won, eyebrow: 'Draft caótico', title: mode === 'pvp' ? `${w.name} venceu!` : won ? 'Vitória!' : 'Derrota',
        sub: `${w.unit.char.name} sobreviveu a ${rules.map(r => `“${r.name}”`).join(' e ')}.`, again: 'Outro draft', chest: won ? 'vitoria' : 'derrota',
      }, run);
    } catch (err) { guard(run, err); }
  }

  /* Roleta: cada coluna gira por várias regras e para na sorteada. */
  async function spinRules(rules, run) {
    const box = $('#roulette');
    const cell = r => `<div class="rl-cell"><span>${r.icon}</span><b>${r.name}</b><small>${r.desc}</small></div>`;
    box.innerHTML = `<p class="eyebrow">Regras desta luta</p><div class="rl-reels">${rules.map(r => `<div class="rl-reel"><div class="rl-strip">${[...drawRules(5), ...drawRules(5), r].map(cell).join('')}</div></div>`).join('')}</div>`;
    box.hidden = false;
    try {
      await Promise.all([...box.querySelectorAll('.rl-strip')].map(async (strip, i) => {
        const h = strip.firstElementChild.getBoundingClientRect().height, n = strip.children.length - 1, ms = 1700 + i * 900;
        const anim = strip.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-h * n}px)` }], { duration: ms, easing: 'cubic-bezier(.15,.75,.2,1.02)', fill: 'forwards' });
        const tick = setInterval(() => sfx('tick'), 130);
        await anim.finished.catch(() => {});
        clearInterval(tick);
        strip.parentElement.classList.add('is-stop');
        sfx('clang'); sfx('chestUp', i + 1);
      }));
      check(run);
      await wait(1500); check(run);
    } finally { box.hidden = true; box.innerHTML = ''; }
  }

  /* ================================================================ Torneio: chave */

  const BOTS = ['Bot Claudinho', 'Bot Jurema', 'Bot Adalberto', 'Bot Creuza', 'Bot Valdir', 'Bot Neide', 'Bot Osvaldo', 'Bot Ivone'];
  const ROUND_NAME = size => ({ 2: 'Final', 4: 'Semifinal', 8: 'Quartas de final' }[size]);
  let room = null, cup = null;

  function botDeck(random, taken = []) {
    const ids = pickN(g.PLAYABLE.filter(c => !taken.includes(c.id)), TEAM_SIZE, random).map(c => c.id);
    const loadout = Object.fromEntries(ids.map(id => [id, pickN(ITEMS, MAX_ITEMS, random).map(i => i.id)]));
    return { team: ids, loadout, outfit: {}, cards: [] };
  }

  function bracketHTML(c, now = null) {
    const cols = c.rounds.map((matches, r) => `<div class="cup-col"><h3>${ROUND_NAME(c.size >> r)}</h3>${matches.map(m => `
      <div class="cup-match${m === now ? ' is-now' : ''}">${[0, 1].map(i => {
        const p = m.p[i];
        return `<div class="cup-p${m.winner === i ? ' is-win' : m.winner != null ? ' is-out' : ''}${p?.mine ? ' is-you' : ''}">${p ? `${p.team?.[0] ? face(p.team[0]) : ''}<b>${esc(p.name)}</b>` : '<i>a definir</i>'}</div>`;
      }).join('')}</div>`).join('')}</div>`);
    const champ = c.champion ? `<div class="cup-col cup-champ"><h3>Campeão</h3><div class="cup-cupa">🏆</div><b>${esc(c.champion.name)}</b></div>` : '<div class="cup-col cup-champ"><h3>Campeão</h3><div class="cup-cupa is-off">🏆</div></div>';
    return cols.join('') + champ;
  }

  /* Chave entre as lutas. Offline espera o botão; online segue sozinha. */
  function showBracket(c, match, run) {
    hideScreens();
    const [a, b] = match ? match.p : [];
    $('#cup-eyebrow').textContent = match ? `Torneio · ${ROUND_NAME(c.size >> c.rounds.findIndex(r => r.includes(match)))}` : 'Torneio';
    $('#cup-title').textContent = match ? `${a.name} × ${b.name}` : 'Fim de torneio';
    $('#cup-sub').textContent = c.online ? (a.mine || b.mine ? 'É a sua vez! Prepare-se.' : 'Você vai assistir ao vivo.') : 'Quem não joga agora pode assistir e torcer contra.';
    $('#cup-bracket').innerHTML = bracketHTML(c, match);
    $('#screen-cup').hidden = false;
    const go = $('#cup-go');
    go.hidden = false;
    return new Promise(resolve => {
      let s = c.online ? 7 : g.auto() ? 1 : 0;
      const done = () => { clearInterval(id); go.onclick = null; $('#screen-cup').hidden = true; resolve(); };
      const label = () => { go.textContent = s ? `Começa em ${s}` : 'Começar a luta'; };
      const id = setInterval(() => { if (run !== g.game.run) { clearInterval(id); resolve(); return; } if (s && --s <= 0) done(); else if (s) label(); }, 1000);
      go.disabled = c.online;
      go.onclick = () => { sfx('click'); done(); };
      label();
    });
  }

  async function playCup(c) {
    cup = c;
    for (let r = 0; r < c.rounds.length; r++) {
      for (const m of c.rounds[r]) {
        const [a, b] = m.p;
        let run = g.game.run;
        if (!a.human && !b.human) m.winner = c.random() < .5 ? 0 : 1; // bot contra bot: resolvido nos bastidores
        else {
          const seed = Math.floor(c.random() * 2 ** 32);
          await showBracket(c, m, run); check(run);
          run = g.beginBattle('cup', { seed, cup: true, spectator: c.online && !a.mine && !b.mine, seats: c.seats, replay: c.replay });
          const random = seededRandom(seed ^ 0x9e3779b9);
          m.winner = await g.fight(run, {
            theme: c.arena && c.arena !== 'random' ? c.arena : THEMES[Math.floor(random() * THEMES.length)].id,
            sides: m.p.map(p => ({ ...p, ...control(c, p), cards: p.cards.splice(0) })), // as cartas da manga valem na 1ª luta
            intro: [ROUND_NAME(c.size >> r), `${a.name} contra ${b.name}`],
            timed: c.online, post: !c.online || room?.you === room?.host,
          });
          if (!m.spent && m.p.some(p => p.mine || !c.online)) { m.spent = true; g.spendSleeve(); }
          await wait(1400); check(run);
        }
        const next = c.rounds[r + 1];
        const i = c.rounds[r].indexOf(m);
        if (next) next[i >> 1].p[i & 1] = m.p[m.winner]; else c.champion = m.p[m.winner];
      }
    }
    const run = g.game.run, me = c.players.find(p => p.mine), champ = c.champion;
    const final = c.rounds.at(-1)[0];
    const won = c.online ? champ === me : champ.human;
    if (c.online ? won : champ.human) g.celebrateTitles(award('cups'));
    const list = c.players.filter(p => p.human);
    await g.endScreen({
      won, eyebrow: `Torneio de ${c.size}`, title: won && c.online ? 'Você é o campeão!' : `${champ.name} levou a taça!`,
      sub: `Na final, ${champ.name} passou por ${final.p[1 - final.winner].name}. Participaram ${list.map(p => p.name).join(', ')}.`,
      again: c.online ? 'Voltar para a sala' : 'Outro torneio', chest: won ? 'especial' : c.online && final.p.includes(me) ? 'vitoria' : 'derrota',
    }, run);
  }

  /* Quem decide por este jogador neste navegador. */
  function control(c, p) {
    if (!c.online) return { isCPU: !p.human };
    if (p.mine) return { isMe: true, live: true, seat: p.seat, isCPU: g.auto() };
    const host = room?.you === room?.host, gone = !p.human || c.gone.has(p.seat);
    if (gone && host) return { isCPU: true, live: true, as: p.seat, seat: p.seat };
    return { isRemote: true, seat: p.seat };
  }

  const makeRounds = (players, random) => {
    const order = pickN(players, players.length, random), rounds = [];
    // pessoas espalhadas: bots se enfrentam o mínimo possível
    const humans = order.filter(p => p.human), bots = order.filter(p => !p.human), slots = Array(order.length);
    const seats = order.length === 8 ? [0, 4, 2, 6, 1, 5, 3, 7] : [0, 2, 1, 3];
    [...humans, ...bots].forEach((p, i) => { slots[seats[i]] = p; });
    for (let n = order.length / 2; n >= 1; n /= 2) rounds.push(Array.from({ length: n }, () => ({ p: [null, null], winner: null })));
    rounds[0].forEach((m, i) => { m.p = [slots[i * 2], slots[i * 2 + 1]]; });
    return rounds;
  };

  /* ---------------------------------------------------------------- torneio no mesmo PC */

  let local = { size: 4, names: ['Jogador 1', 'Jogador 2'] };
  function setupLocal() {
    hideScreens();
    $('#screen-cup-setup').hidden = false;
    const draw = () => {
      $('#cup-sizes').innerHTML = [4, 8].map(x => `<button type="button" class="filter" data-n="${x}" aria-pressed="${local.size === x}">${x} na chave</button>`).join('');
      $('#cup-sizes').querySelectorAll('button').forEach(b => { b.onclick = () => { local.size = Number(b.dataset.n); local.names.length = Math.min(local.names.length, local.size); sfx('click'); draw(); }; });
      $('#cup-names').innerHTML = Array.from({ length: local.size }, (_, i) => (i < local.names.length
        ? `<label class="cup-name"><span>${i + 1}</span><input maxlength="16" value="${esc(local.names[i])}" data-i="${i}" aria-label="Nome do jogador ${i + 1}">${local.names.length > 1 ? `<button type="button" data-del="${i}" aria-label="Tirar ${esc(local.names[i])}">✕</button>` : ''}</label>`
        : `<button type="button" class="cup-name is-bot" data-add><span>${i + 1}</span><b>${BOTS[i]}</b><em>＋ pessoa</em></button>`)).join('');
      $('#cup-names').querySelectorAll('input').forEach(el => { el.oninput = () => { local.names[el.dataset.i] = el.value; }; });
      $('#cup-names').querySelectorAll('[data-del]').forEach(b => { b.onclick = () => { local.names.splice(b.dataset.del, 1); sfx('click'); draw(); }; });
      $('#cup-names').querySelectorAll('[data-add]').forEach(b => { b.onclick = () => { local.names.push(`Jogador ${local.names.length + 1}`); sfx('card'); draw(); }; });
    };
    draw();
    $('#cup-local-go').onclick = () => { sfx('click'); runLocalCup(); };
  }

  async function runLocalCup() {
    const run = g.beginBattle('cup', { replay: setupLocal });
    try {
      hideScreens();
      const random = seededRandom(Math.floor(Math.random() * 2 ** 32)), players = [];
      const names = local.names.map((x, i) => esc(x).trim().slice(0, 16) || `Jogador ${i + 1}`);
      for (const [i, name] of names.entries()) {
        const ids = await g.pickTeam(`Escolha ${TEAM_SIZE} cartas`, `Torneio · ${name}`, { custom: true }); check(run);
        const loadout = await g.equipTeam(ids, `Torneio · ${name}`, `duelo-itens-p${Math.min(2, i + 1)}`); check(run);
        players.push({ name, human: true, team: ids, loadout, outfit: outfits(ids), cards: g.sleeve() });
      }
      for (let i = players.length; i < local.size; i++) players.push({ name: BOTS[i], human: false, ...botDeck(random) });
      await playCup({ size: local.size, players, rounds: makeRounds(players, random), random, online: false, arena: 'random', replay: setupLocal });
    } catch (err) { guard(g.game.run, err); }
  }

  /* ---------------------------------------------------------------- torneio online */

  let busy = false, size = 4;
  net.on('cup-room', msg => {
    room = msg;
    net.hostSeat = msg.host;
    if (!busy) showLobby();
  });
  net.on('cup-start', ({ seats, data }) => { room.seats = seats; runOnlineCup(seats, data); });
  net.on('cup-left', ({ seat, peer }) => {
    if (!busy || !cup?.online || cup.champion) { g.toast(`${peer} saiu da sala`); return; }
    cup.gone.add(seat);
    g.toast(`${peer} caiu: um bot assumiu`);
    if (room.you === room.host) net.giveUp(seat);
  });

  function showLobby() {
    hideScreens();
    $('#quit').hidden = true;
    $('#screen-online').hidden = false;
    $('#online-choices').hidden = true; $('#online-room').hidden = false; $('#duo-lobby').hidden = false; $('#online-status').hidden = true;
    $('#room-code').textContent = room.code;
    $('#room-link').closest('.share').hidden = false;
    g.shareBase().then(base => { if (room) $('#room-link').value = `${base}?sala=${room.code}`; });
    const host = room.you === room.host, people = room.seats.filter(x => x != null).length;
    if (people > 4) size = 8;
    $('#room-arenas-wrap').hidden = !host;
    if (host) g.renderRoomArenas();
    $('#duo-teams').innerHTML = `<div class="cup-lobby">${room.seats.map((name, i) => (name != null
      ? `<div class="duo-seat is-full${i === room.you ? ' is-you' : ''}"><b>${esc(name)}</b><small>${[i === room.you && 'você', i === room.host && 'anfitrião'].filter(Boolean).join(' · ') || 'pronto'}</small></div>`
      : i < size ? '<div class="duo-seat"><b>Lugar vago</b><small>vira bot</small></div>' : '')).join('')}</div>`;
    $('#duo-start').hidden = !host;
    $('#duo-shuffle').hidden = !host || people > 4;
    $('#duo-shuffle').textContent = size === 4 ? 'Mudar para 8' : 'Mudar para 4';
    $('#duo-shuffle').onclick = () => { size = size === 4 ? 8 : 4; sfx('click'); showLobby(); };
    $('#duo-start').textContent = `Começar torneio de ${size}`;
    $('#duo-start').onclick = () => { sfx('click'); net.raw({ type: 'start', data: { seed: Math.floor(Math.random() * 2 ** 32), arena: g.roomArena() || 'random', size } }); };
    $('#duo-wait').textContent = host ? `${people} de 8 na sala. Quem faltar na chave vira bot.` : `Esperando ${esc(room.seats[room.host] || 'o anfitrião')} começar…`;
  }

  const readDeck = msg => {
    const team = (Array.isArray(msg.ids) ? msg.ids : []).filter((id, i, all) => g.PLAYABLE.some(c => c.id === id) && all.indexOf(id) === i).slice(0, TEAM_SIZE);
    if (team.length !== TEAM_SIZE) throw new Error('Time inválido.');
    return {
      team, loadout: Object.fromEntries(team.map(id => [id, [...new Set((msg.loadout?.[id] || []).filter(x => itemById(x)))].slice(0, MAX_ITEMS)])),
      outfit: validOutfits(team, msg.outfit), cards: g.validSleeve(msg.cards), title: titleName(msg.title) ? msg.title : null,
    };
  };

  async function runOnlineCup(seats, data) {
    busy = true;
    const run = g.beginBattle('cup', { seed: data.seed, cup: true, replay: backToRoom });
    const random = seededRandom(data.seed), host = room.you === room.host;
    const n = data.size === 8 || seats.filter(Boolean).length > 4 ? 8 : 4;
    const players = seats.flatMap((name, seat) => (name == null ? [] : [{ seat, name: esc(name), human: true, mine: seat === room.you }]));
    const c = cup = { size: n, players, random, online: true, gone: new Set(), arena: data.arena, replay: backToRoom, seats: Object.fromEntries(players.map(p => [p.seat, p.name])) };
    try {
      hideScreens();
      const ids = g.auto() ? botDeck(Math.random).team : await g.pickTeam(`Escolha ${TEAM_SIZE} cartas`, `Torneio de ${n} · monte seu time`); check(run);
      const loadout = g.auto() ? Object.fromEntries(ids.map(id => [id, randomLoadout()])) : await g.equipTeam(ids, `Torneio de ${n}`, 'duelo-itens-p1'); check(run);
      const mineDeck = { ids, loadout, outfit: outfits(ids), cards: g.sleeve(), title: myTitle() };
      net.send({ t: 'deck', ...mineDeck });
      for (const p of players) {
        let msg = mineDeck;
        if (!p.mine) {
          g.showWaiting(`Esperando ${p.name} montar o time…`);
          msg = c.gone.has(p.seat) && host && net.find('deck', p.seat) < 0 ? null : await net.expect('deck', p.seat);
          check(run);
          if (!msg) { // caiu antes de escolher: o anfitrião sorteia
            const d = botDeck(Math.random);
            msg = { ids: d.team, loadout: d.loadout, cards: [] };
            net.send({ t: 'deck', as: p.seat, ...msg });
          }
        }
        Object.assign(p, readDeck(msg));
      }
      g.hideWaiting();
      for (let i = players.length; i < n; i++) players.push({ seat: 100 + i, name: BOTS[i], human: false, ...botDeck(random) });
      c.rounds = makeRounds(players, random);
      await playCup(c);
    } catch (err) { guard(g.game.run, err); }
  }

  function backToRoom() {
    if (!room || !net.connected) { g.showMenu(); return; }
    busy = false; cup = null;
    g.leaveBattle();
    if (room.you === room.host) net.raw({ type: 'reopen' });
    showLobby();
  }

  return {
    startTower, startDraft, setupLocal,
    inRoom: () => !!room,
    leaveRoom() { room = null; cup = null; busy = false; },
    /* Este jogador caiu e quem joga por ele agora sou eu? */
    orphan: seat => !!cup?.online && cup.gone.has(seat) && room?.you === room?.host,
    seatName: seat => cup?.players.find(p => p.seat === seat)?.name,
  };
}
