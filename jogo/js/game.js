/* ==========================================================================
   Regras, turnos, IA da CPU e interface (cartas, time, HUD, habilidades).
   ========================================================================== */

import { Arena, wait, setTimeScale, THEMES } from './arena.js';
import { CHARACTERS, BOSSES, ELEMENTS, BEATS, RULES, TEAM_SIZE, COMBOS, baseId, byId, bossById, photoUrl, artReady } from './data.js';
import { sfx, unlockAudio, isMuted, setMuted } from './sfx.js';
import { ITEMS, CATEGORIES, MAX_ITEMS, itemById, aggregateMods, addMods, randomLoadout } from './items.js';
import { Net, seededRandom } from './net.js';
import { CHOICES, ORDER, PRESETS, savedChoice, saveChoice, guessLevel } from './quality.js';
import { tween } from './util.js';

const $ = sel => document.querySelector(sel);
const rand = (a, b) => a + Math.random() * (b - a);
// sorteios que mudam o resultado da luta usam `rng`: no X1 online ele tem a
// mesma semente nos dois navegadores, então as duas telas veem a mesma luta
let rng = Math.random;
const roll = (a, b) => a + rng() * (b - a);
const net = new Net();
const shuffle = list => [...list].sort(() => Math.random() - .5);
const arena = new Arena($('#arena'));
const SIDE_COLORS = ['var(--side-0)', 'var(--side-1)'];
const ABORT = Symbol('abort');
// fases extras (John Doe corrompido) não aparecem para escolher
const PLAYABLE = CHARACTERS.filter(c => !c.hidden);
const teamSize = Math.min(TEAM_SIZE, PLAYABLE.length);

/* ---------------------------------------------------------------- combos em dupla */

const partnerOf = (combo, id) => combo.pair.find(x => x !== id);
const combosOf = id => COMBOS.filter(c => c.pair.includes(id));

/* Combos que o personagem em campo pode usar: parceiro vivo no time (mão ou banco). */
function availableCombos(side) {
  const p = game.players[side];
  if (!p.unit) return [];
  const me = baseId(p.unit.char);
  return combosOf(me).flatMap(combo => {
    const partnerId = p.hand.find(id => baseId(byId(id)) === partnerOf(combo, me));
    return partnerId ? [comboAbility(combo, partnerId)] : [];
  });
}

/* O combo vira um "poder" como os outros (dano, custo, efeitos), com vfx 'duo'. */
function comboAbility(combo, partnerId) {
  return {
    id: combo.id, name: combo.name, desc: combo.desc, cost: RULES.comboCost, kind: 'attack',
    power: combo.power, hits: combo.hits, effect: combo.effect, vfx: 'duo', ult: true,
    duo: combo, partner: partnerId, partnerChar: byId(partnerId),
  };
}

/* Combos formados por um time (para mostrar na montagem do time). */
const teamCombos = ids => {
  const bases = ids.map(id => baseId(byId(id)));
  return COMBOS.filter(c => c.pair.every(x => bases.includes(x)));
};

// retratos gerados a partir de logos precisam estar prontos antes de montar as cartas
await artReady;
// os Inéditos não têm foto: o retrato é tirado do próprio boneco 3D
for (const c of CHARACTERS) {
  if (!c.hero) continue;
  try { c.art = arena.portrait(c, await arena.face(c)); } catch (err) { console.warn(`Retrato de ${c.name} falhou:`, err); }
}


let game = { run: 0 };

/* ---------------------------------------------------------------- cartas */

const costHTML = cost => (cost === 0
  ? '<span class="cost free">grátis</span>'
  : `<span class="cost">${cost}✦</span>`);

const itemIcons = (ids = []) => ids.map(id => itemById(id)).filter(Boolean)
  .map(i => `<span title="${i.name}: ${i.desc}">${i.icon}</span>`).join('');

function cardHTML(c, items = []) {
  const el = ELEMENTS[c.element];
  const beats = ELEMENTS[BEATS[c.element]];
  const beatsText = c.hunts ? `caça ${ELEMENTS[c.hunts.element].icon}` : beats ? `vence ${beats.icon}`
    : c.mythic ? '🐉 mítico' : c.legendary ? '✨ lendário' : '👑 sem fraqueza';
  const rarity = c.mythic ? 'Mítico' : c.legendary ? 'Lendário' : '';
  return `
    <div class="card-face card-front">
      <div class="card-inner">
        <div class="card-top">
          <span class="card-el">${el.icon} ${el.name}</span>
          <span class="card-hp">HP <b>${c.hp}</b></span>
        </div>
        <div class="card-photo">
          <img src="${photoUrl(c)}" alt="" style="object-position:${c.cardPos}" draggable="false">
          <span class="card-beats" title="Vantagem de elemento">${beatsText}</span>
          ${items.length ? `<span class="card-items">${itemIcons(items)}</span>` : ''}
        </div>
        <p class="card-name">${c.name}</p>${rarity ? `<span class="card-legend">${rarity}</span>` : ''}
        <p class="card-title">${c.title}</p>
        <ul class="card-abilities">
          ${c.abilities.map(a => `<li class="${a.ult ? 'is-ult' : ''}"><span class="ab-name">${a.name}</span>${costHTML(a.cost)}</li>`).join('')}
        </ul>
        <dl class="card-stats">
          <div><dt>ATK</dt><dd>${c.atk}</dd></div>
          <div><dt>DEF</dt><dd>${c.def}</dd></div>
        </dl>
        <span class="card-foil" aria-hidden="true"></span>
        <span class="card-glare" aria-hidden="true"></span>
      </div>
    </div>
    <div class="card-face card-back">
      <div class="card-inner">
        <span class="back-logo">DP</span>
        <span class="back-name">${c.name}</span>
        <ul class="back-desc">
          ${c.passive ? `<li><b>${c.mythic ? '🐉' : c.legendary ? '✨' : '👑'} ${c.passive.name}</b> — ${c.passive.desc}</li>` : ''}
          <li><b>🤝 Combos com</b> ${combosOf(baseId(c)).map(k => byId(partnerOf(k, baseId(c)))?.name).join(' e ')}</li>
          ${c.abilities.map(a => `<li><b>${a.name}</b> — ${a.desc}</li>`).join('')}
        </ul>
        <span class="card-foil" aria-hidden="true"></span>
        <span class="card-glare" aria-hidden="true"></span>
      </div>
    </div>`;
}

function makeCard(c, items = []) {
  const card = document.createElement('div');
  card.className = c.mythic ? 'card is-mythic' : c.legendary ? 'card is-legendary' : 'card';
  card.dataset.id = c.id;
  card.style.setProperty('--el', ELEMENTS[c.element].color);
  card.style.setProperty('--c1', c.colors.secondary);
  card.style.setProperty('--c2', c.colors.primary);
  card.innerHTML = cardHTML(c, items);
  attachTilt(card);
  return card;
}

/* Inclinação holográfica, igual ao cartão do portfólio: segue o mouse e
   volta com efeito de mola ao sair. */
function attachTilt(card) {
  card.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const r = card.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    card.classList.add('is-tilting');
    card.style.setProperty('--rx', `${(.5 - y) * 18}deg`);
    card.style.setProperty('--ry', `${(x - .5) * 22}deg`);
    card.style.setProperty('--mx', `${x * 100}%`);
    card.style.setProperty('--my', `${y * 100}%`);
    card.style.setProperty('--foil', `${30 + (x + y) * 25}%`);
  });
  card.addEventListener('pointerleave', () => {
    card.classList.remove('is-tilting');
    for (const [k, v] of [['--rx', '0deg'], ['--ry', '0deg'], ['--mx', '50%'], ['--my', '30%'], ['--foil', '50%']]) {
      card.style.setProperty(k, v);
    }
  });
}

function slot(card, { label = '' } = {}) {
  const s = document.createElement('div');
  s.className = 'card-slot';
  const float = document.createElement('div');
  float.className = 'card-float';
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  card.setAttribute('aria-label', label);
  float.append(card);
  s.append(float);
  return s;
}

function onActivate(card, fn) {
  card.addEventListener('click', fn);
  card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } });
}

/* Leque de cartas: rotação e altura de cada uma dependem da posição. */
function fan(slots, step = 6, lift = 10) {
  const mid = (slots.length - 1) / 2;
  // leque grande abre menos por carta, para as pontas não virarem de lado
  const open = Math.min(1, 3.5 / Math.max(1, mid));
  step *= open; lift *= open;
  slots.forEach((s, i) => {
    s.style.setProperty('--r', `${(i - mid) * step}deg`);
    s.style.setProperty('--y', `${Math.abs(i - mid) * lift}px`);
    s.style.animationDelay = `${.1 + i * .08}s`;
  });
}

/* Carta voando da mão (ou do topo da tela) até o círculo de invocação. */
async function flyCard(card, side, fromRect) {
  const rect = fromRect || card.getBoundingClientRect();
  const clone = card.cloneNode(true);
  clone.classList.add('flying-card');
  clone.classList.remove('is-tilting', 'is-flipped');
  clone.style.setProperty('--w', `${rect.width}px`);
  clone.style.left = `${rect.left}px`;
  clone.style.top = `${rect.top}px`;
  document.body.append(clone);
  const target = arena.project(arena.homes[side].clone().setY(.4));
  const dx = target.x - (rect.left + rect.width / 2);
  const dy = target.y - (rect.top + rect.height / 2);
  sfx('card');
  await clone.animate([
    { transform: 'perspective(900px) translate(0,0) rotateX(0) scale(1)', opacity: 1, filter: 'brightness(1)' },
    { transform: `perspective(900px) translate(${dx * .5}px, ${dy * .5 - 110}px) rotateX(15deg) rotateZ(${side ? -10 : 10}deg) scale(.95)`, opacity: 1, filter: 'brightness(1.4)', offset: .45 },
    { transform: `perspective(900px) translate(${dx}px, ${dy}px) rotateX(78deg) scale(.3)`, opacity: 0, filter: 'brightness(3)' },
  ], { duration: 780, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards' }).finished.catch(() => {});
  clone.remove();
}

/* Cut-in de anime para os golpes supremos. */
async function cutin(side, unit, ability) {
  const el = $('#cutin');
  el.style.setProperty('--c', ELEMENTS[unit.char.element].color);
  el.style.setProperty('--c2', unit.char.colors.secondary);
  el.classList.toggle('from-right', side === 1);
  const img = el.querySelector('.cutin-photo img');
  img.src = photoUrl(unit.char);
  img.style.objectPosition = unit.char.cardPos;
  img.classList.toggle('pixel', !!unit.char.pixel);
  const partner = ability.partnerChar;
  const img2 = el.querySelector('.cutin-partner img');
  el.querySelector('.cutin-partner').hidden = !partner;
  if (partner) { img2.src = photoUrl(partner); img2.style.objectPosition = partner.cardPos; }
  el.querySelector('small').textContent = partner ? `${unit.char.name} + ${partner.name} · Combo em dupla` : `${unit.char.name} · Golpe supremo`;
  el.querySelector('strong').textContent = ability.name;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  sfx('charge');
  await wait(1500);
  el.classList.remove('show');
}

/* ---------------------------------------------------------------- menu */

function buildCollection() {
  const wrap = $('#collection');
  wrap.innerHTML = '';
  const slots = PLAYABLE.map(c => {
    const card = makeCard(c);
    const s = slot(card, { label: `Carta de ${c.name}. Clique para virar.` });
    onActivate(card, () => { unlockAudio(); card.classList.toggle('is-flipped'); sfx('card'); });
    return s;
  });
  // duas fileiras quando a coleção é grande, para cada carta continuar legível
  const rows = slots.length > 12 ? 2 : 1;
  const per = Math.ceil(slots.length / rows);
  wrap.style.setProperty('--n', per);
  for (let r = 0; r < rows; r++) {
    const row = document.createElement('div');
    row.className = 'collection-row';
    const part = slots.slice(r * per, (r + 1) * per);
    row.append(...part);
    wrap.append(row);
    fan(part, 4, 6);
  }
}

let demoTimer = 0;
function showMenu() {
  setTimeScale(1);
  arena.replayView(null);
  $('#replay').hidden = true;
  document.body.classList.remove('replaying');
  const wasOnline = game.mode === 'online' || net.connected;
  game.run++;
  game.mode = null;
  if (wasOnline) net.leave();
  hideWaiting();
  arena.clear();
  arena.setMode('menu');
  arena.setTheme(THEMES[Math.floor(Math.random() * THEMES.length)].id);
  document.body.classList.remove('in-battle', 'boss-mode');
  for (const id of ['#hud', '#screen-end', '#screen-team', '#screen-equip', '#screen-online', '#screen-arena', '#screen-boss', '#quit']) $(id).hidden = true;
  $('#screen-title').hidden = false;
  clearBottom();
  $('#log').innerHTML = '';
  buildCollection();
  // dois lutadores de exemplo na arena do menu
  clearTimeout(demoTimer);
  const run = game.run;
  demoTimer = setTimeout(async () => {
    const pool = shuffle(PLAYABLE);
    await arena.summon(0, pool[0]);
    if (pool[1] && run === game.run) await arena.summon(1, pool[1]);
  }, 700);
}

/* ---------------------------------------------------------------- montar time */

/* ---------------------------------------------------------------- escolher arena */

const ARENA_KEY = 'duelo-arena';
const savedArena = () => { try { return localStorage.getItem(ARENA_KEY) || 'random'; } catch { return 'random'; } };
const saveArena = id => { try { localStorage.setItem(ARENA_KEY, id); } catch { /* ok */ } };
const arenaOptions = () => [{ id: 'random', name: 'Sorteada', tagline: 'Uma arena surpresa a cada luta' }, ...THEMES];

function pickArena() {
  return new Promise(resolve => {
    $('#screen-title').hidden = true;
    $('#screen-arena').hidden = false;
    const grid = $('#arena-grid');
    grid.innerHTML = '';
    const last = savedArena();
    for (const t of arenaOptions()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'arena-tile';
      b.setAttribute('aria-pressed', String(t.id === last));
      const preview = arena.themePreviews?.get(t.id);
      b.innerHTML = `${t.id === 'random' || !preview ? '<span class="arena-random" aria-hidden="true">🎲</span>' : `<img src="${preview}" alt="">`}
        <span class="arena-info"><b>${t.name}</b><small>${t.tagline}</small></span>
        ${t.id === last ? '<span class="last">Última</span>' : ''}`;
      // a arena ao fundo muda ao passar o mouse
      const show = () => { if (t.id !== 'random') arena.setTheme(t.id); sfx('hover'); };
      b.addEventListener('pointerenter', show);
      b.addEventListener('focus', show);
      b.addEventListener('click', () => {
        sfx('click');
        saveArena(t.id);
        $('#screen-arena').hidden = true;
        resolve(t.id);
      });
      grid.append(b);
    }
  });
}

/* Seletor de arena na sala online (só o anfitrião escolhe). */
function renderRoomArenas() {
  const box = $('#room-arenas');
  box.innerHTML = '';
  for (const t of arenaOptions()) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'filter';
    b.setAttribute('aria-pressed', String(online.arena === t.id));
    const preview = arena.themePreviews?.get(t.id);
    b.innerHTML = `${preview ? `<img src="${preview}" alt="">` : '🎲 '}${t.name}`;
    b.addEventListener('click', () => {
      online.arena = t.id;
      saveArena(t.id);
      if (t.id !== 'random') arena.setTheme(t.id);
      sfx('click');
      renderRoomArenas();
    });
    box.append(b);
  }
}

function pickTeam(title, subtitle, { roles = null } = {}) {
  return new Promise(resolve => {
    $('#screen-title').hidden = true;
    $('#screen-team').hidden = false;
    $('#team-eyebrow').textContent = subtitle;
    $('#team-title').textContent = title;
    const grid = $('#team-grid');
    const ok = $('#team-ok');
    grid.innerHTML = '';
    const picked = [];
    const slots = [];
    const sync = () => {
      for (const s of slots) {
        const i = picked.indexOf(s.dataset.id);
        s.classList.toggle('is-picked', i >= 0);
        s.querySelector('.pick-badge').textContent = i < 0 ? '' : roles ? `${i + 1} · ${roles[i]}` : i + 1;
        s.querySelector('.card').setAttribute('aria-pressed', String(i >= 0));
      }
      ok.disabled = picked.length !== teamSize;
      const found = teamCombos(picked);
      $('#team-combos').innerHTML = found.length
        ? found.map(c => `<span class="combo-chip">🤝 <b>${c.name}</b> · ${c.pair.map(id => byId(id).name).join(' + ')}</span>`).join('')
        : (picked.length ? '<span class="combo-hint">Dica: monte duplas para liberar combos (veja o verso das cartas).</span>' : '');
      ok.textContent = picked.length === teamSize ? 'Confirmar time' : `Escolha mais ${teamSize - picked.length}`;
    };
    for (const c of PLAYABLE) {
      const card = makeCard(c);
      const s = slot(card, { label: `Escolher ${c.name}` });
      s.dataset.id = c.id;
      const badge = document.createElement('span');
      badge.className = 'pick-badge';
      s.append(badge);
      onActivate(card, () => {
        const i = picked.indexOf(c.id);
        if (i >= 0) picked.splice(i, 1);
        else if (picked.length < teamSize) picked.push(c.id);
        else { picked.shift(); picked.push(c.id); }
        sfx('card');
        sync();
      });
      card.addEventListener('pointerenter', () => sfx('hover'));
      grid.append(s);
      slots.push(s);
    }
    sync();
    ok.onclick = () => {
      if (picked.length !== teamSize) return;
      sfx('click');
      $('#screen-team').hidden = true;
      resolve([...picked]);
    };
  });
}

function cpuTeam() {
  // metade das vezes a CPU monta o time em volta de um combo
  if (Math.random() < .5) {
    const combo = COMBOS[Math.floor(Math.random() * COMBOS.length)];
    const team = [...combo.pair];
    for (const c of shuffle(PLAYABLE)) if (team.length < teamSize && !team.includes(c.id)) team.push(c.id);
    return team;
  }
  // mistura elementos diferentes quando possível
  const byElement = new Map();
  for (const c of shuffle(PLAYABLE)) if (!byElement.has(c.element)) byElement.set(c.element, c.id);
  const team = [...byElement.values()].slice(0, teamSize);
  for (const c of shuffle(PLAYABLE)) if (team.length < teamSize && !team.includes(c.id)) team.push(c.id);
  return team;
}

/* ---------------------------------------------------------------- equipar itens */

function loadSaved(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sem storage */ }
}

function equipTeam(team, eyebrow, storeKey) {
  return new Promise(resolve => {
    const saved = loadSaved(storeKey);
    const loadout = Object.fromEntries(team.map(id => [id, (saved[id] || []).filter(itemById).slice(0, MAX_ITEMS)]));
    let current = team[0];
    let filter = 'all';
    $('#screen-equip').hidden = false;
    $('#equip-eyebrow').textContent = eyebrow;

    const toggle = itemId => {
      const list = loadout[current];
      const i = list.indexOf(itemId);
      if (i >= 0) { list.splice(i, 1); sfx('click'); }
      else if (list.length >= MAX_ITEMS) {
        sfx('denied');
        const slots = $('#equip-slots');
        slots.classList.remove('shake'); void slots.offsetWidth; slots.classList.add('shake');
        return;
      } else { list.push(itemId); sfx('card'); }
      render();
    };

    const renderTabs = () => {
      $('#equip-tabs').innerHTML = team.map(id => {
        const c = byId(id);
        return `<button type="button" class="equip-tab" role="tab" data-id="${id}" aria-selected="${id === current}" style="--c:${c.colors.secondary}">
          <img src="${photoUrl(c)}" alt="" style="object-position:${c.cardPos}">
          <span><b>${c.name}</b><small>${loadout[id].length}/${MAX_ITEMS} itens</small></span>
        </button>`;
      }).join('');
      $('#equip-tabs').querySelectorAll('.equip-tab').forEach(b => {
        b.onclick = () => { current = b.dataset.id; sfx('click'); render(); };
      });
    };

    const renderChar = () => {
      const c = byId(current);
      const ids = loadout[current];
      const m = aggregateMods(ids);
      const stat = (label, base, add = 0) => `<div><dt>${label}</dt><dd>${base + add}${add ? `<em class="${add > 0 ? 'up' : 'down'}">${add > 0 ? '+' : ''}${add}</em>` : ''}</dd></div>`;
      $('#equip-char').style.setProperty('--c', c.colors.secondary);
      $('#equip-char').innerHTML = `
        <div class="equip-hero">
          <img src="${photoUrl(c)}" alt="" style="object-position:${c.cardPos}">
          <div><p class="equip-name">${c.name}</p><p class="equip-title">${ELEMENTS[c.element].icon} ${c.title}</p></div>
        </div>
        <div class="equip-slots" id="equip-slots">
          ${Array.from({ length: MAX_ITEMS }, (_, i) => {
            const item = itemById(ids[i]);
            return item
              ? `<button type="button" class="slot is-full" data-item="${item.id}" style="--cat:${CATEGORIES[item.cat].color}" title="Remover ${item.name}" aria-label="Remover ${item.name}">${item.icon}</button>`
              : '<span class="slot" aria-hidden="true"></span>';
          }).join('')}
        </div>
        <dl class="equip-stats">${stat('Vida', c.hp, m.hp || 0)}${stat('ATK', c.atk, m.atk || 0)}${stat('DEF', c.def, m.def || 0)}</dl>
        <ul class="equip-effects">
          ${c.passive ? `<li style="--cat:var(--gold)"><span>👑</span>${c.passive.desc}</li>` : ''}
          ${ids.length ? ids.map(itemById).map(i => `<li style="--cat:${CATEGORIES[i.cat].color}"><span>${i.icon}</span>${i.desc}</li>`).join('') : '<li class="empty">Nenhum item ainda. Clique nos itens ao lado para equipar.</li>'}
        </ul>`;
      $('#equip-char').querySelectorAll('.slot.is-full').forEach(b => { b.onclick = () => toggle(b.dataset.item); });
    };

    const renderItems = () => {
      const ids = loadout[current];
      const full = ids.length >= MAX_ITEMS;
      $('#equip-filters').innerHTML = [['all', 'Todos', '🎒', ITEMS.length], ...Object.entries(CATEGORIES).map(([k, v]) => [k, v.name, v.icon, ITEMS.filter(i => i.cat === k).length])]
        .map(([k, name, icon, n]) => `<button type="button" class="filter" data-f="${k}" aria-pressed="${filter === k}">${icon} ${name} <small>${n}</small></button>`).join('');
      $('#equip-filters').querySelectorAll('.filter').forEach(b => { b.onclick = () => { filter = b.dataset.f; sfx('click'); renderItems(); }; });
      $('#item-grid').innerHTML = ITEMS.filter(i => filter === 'all' || i.cat === filter).map(i => {
        const on = ids.includes(i.id);
        return `<button type="button" class="item${on ? ' is-on' : ''}" data-id="${i.id}" aria-pressed="${on}" ${!on && full ? 'aria-disabled="true"' : ''} style="--cat:${CATEGORIES[i.cat].color}">
          <span class="item-icon">${i.icon}</span>
          <span class="item-text"><b>${i.name}</b><small>${i.desc}</small></span>
          <span class="item-cat">${CATEGORIES[i.cat].name}</span>
        </button>`;
      }).join('');
      $('#item-grid').querySelectorAll('.item').forEach(b => {
        b.onclick = () => toggle(b.dataset.id);
        b.onpointerenter = () => sfx('hover');
      });
    };

    const render = () => { renderTabs(); renderChar(); renderItems(); };
    render();

    $('#equip-random').onclick = () => { loadout[current] = randomLoadout(); sfx('card'); render(); };
    $('#equip-random-all').onclick = () => { for (const id of team) loadout[id] = randomLoadout(); sfx('card'); render(); };
    $('#equip-clear').onclick = () => { loadout[current] = []; sfx('click'); render(); };
    $('#equip-ok').onclick = () => {
      sfx('click');
      save(storeKey, { ...saved, ...loadout });
      $('#screen-equip').hidden = true;
      resolve(loadout);
    };
  });
}

/* ---------------------------------------------------------------- HUD */

function buildPanel(side) {
  const el = $(`#pp-${side}`);
  el.className = side ? 'pp pp-right' : 'pp';
  el.style.setProperty('--side', SIDE_COLORS[side]);
  el.innerHTML = `
    <div class="pp-portrait"><img alt=""></div>
    <div class="pp-info">
      <div class="pp-row"><span class="pp-name"></span><span class="pp-owner"></span></div>
      <div class="hpbar"><i class="hp-lag"></i><i class="hp-fill"></i><span class="hp-text"></span></div>
      <div class="pp-meta"><div class="energy"></div><div class="statuses"></div></div>
      <div class="pp-items"></div>
    </div>
    <div class="pp-deck"></div>`;
}

function statusHTML(u) {
  if (!u) return '';
  const st = [];
  if (u.stun) st.push('<span class="status stun">💫 Atordoado</span>');
  if (u.burn) st.push(`<span class="status burn">🔥 ${u.burn}</span>`);
  if (u.shield) st.push('<span class="status shield">🛡 Escudo</span>');
  if (u.evade) st.push('<span class="status shield" title="Desvia por completo do próximo ataque">🪝 Gancho</span>');
  if (u.cauterized) st.push(`<span class="status burn">🚫🩹 ${u.cauterized}</span>`);
  if (u.shrunk) st.push(`<span class="status burn">🤏 Miguelado ×${u.shrunk}</span>`);
  const boost = u.atk - u.char.atk - (u.mods.atk || 0);
  if (boost > 0) st.push(`<span class="status shield">💪 +${boost} ATK</span>`);
  if (u.swapPenalty) st.push(`<span class="status swap">🔄 −${Math.round(u.swapPenalty * 100)}%</span>`);
  if (u.weakened) st.push(`<span class="status swap">🌊 −${Math.round(u.weakened * 100)}%</span>`);
  if (u.poison) st.push(`<span class="status poison" title="Veneno: ${u.poison.stacks * RULES.poisonDmg} de dano por turno">🧪 ${u.poison.stacks} · ${u.poison.turns}t</span>`);
  if (u.doom) st.push(`<span class="status doom" title="Explode e causa ${u.doom.dmg} de dano">⏳ ${u.doom.turns}</span>`);
  if (u.rage >= 100) st.push('<span class="status rage" title="Próximo ataque: crítico garantido e mais forte">😡 FÚRIA</span>');
  if (u.printer) st.push(`<span class="status burn">💸 ${u.printer.turns}</span>`);
  return st.join('');
}

function renderHUD() {
  if (game.mode === 'boss') { renderBossHUD(); return; }
  for (const side of [0, 1]) {
    const p = game.players[side];
    const el = $(`#pp-${side}`);
    const u = p.unit;
    el.classList.toggle('is-active', game.turn === side && !game.over);
    el.classList.toggle('is-empty', !u);
    el.querySelector('.pp-owner').textContent = p.name;
    el.querySelector('.pp-name').textContent = u ? u.char.name : '—';
    const img = el.querySelector('.pp-portrait img');
    const src = u ? photoUrl(u.char) : '';
    if (img.getAttribute('src') !== src) {
      if (src) { img.src = src; img.style.objectPosition = u.char.cardPos; } else img.removeAttribute('src');
    }
    const pct = u ? (u.hp / u.maxHp) * 100 : 0;
    el.querySelector('.hp-fill').style.width = `${pct}%`;
    el.querySelector('.hp-lag').style.width = `${pct}%`;
    el.querySelector('.hp-text').textContent = u ? `${u.hp} / ${u.maxHp}` : '';
    const bar = el.querySelector('.hpbar');
    setRage(bar, u);
    bar.classList.toggle('is-mid', pct <= 50 && pct > 25);
    bar.classList.toggle('is-low', pct <= 25);
    el.querySelector('.energy').innerHTML =
      Array.from({ length: RULES.maxEnergy }, (_, i) => `<i class="${i < p.energy ? 'on' : ''}"></i>`).join('') + `<b>${p.energy}✦</b>`;
    el.querySelector('.statuses').innerHTML = statusHTML(u);
    const itemsHTML = u ? itemIcons(u.items) : '';
    const itemsEl = el.querySelector('.pp-items');
    if (itemsEl.dataset.html !== itemsHTML) { itemsEl.innerHTML = itemsHTML; itemsEl.dataset.html = itemsHTML; }
    const deck = el.querySelector('.pp-deck');
    deck.innerHTML = Array.from({ length: teamSize }, (_, i) => `<i class="${i < p.defeated ? 'used' : ''}"></i>`).join('');
    deck.title = `${teamSize - p.defeated} cartas restantes`;
  }
  $('#turn-round').textContent = `Rodada ${Math.max(1, Math.ceil(game.turnCount / 2))}`;
  const who = $('#turn-who');
  if (game.turn == null) { who.textContent = 'Invocação'; who.style.color = ''; return; }
  const p = game.players[game.turn];
  who.textContent = game.mode === 'cpu' ? (p.isCPU ? 'Vez da CPU' : 'Sua vez')
    : game.mode === 'online' ? (p.isRemote ? `Vez de ${p.name}` : 'Sua vez')
      : `Vez do ${p.name}`;
  who.style.color = SIDE_COLORS[game.turn];
}

/* Barrinha de Fúria embaixo da vida. */
function setRage(bar, u) {
  bar.style.setProperty('--rage', `${u && !u.char.boss ? Math.min(100, u.rage) : 0}%`);
  bar.classList.toggle('is-raging', !!u && u.rage >= 100);
}

function log(html) {
  const li = document.createElement('li');
  li.innerHTML = html;
  $('#log').prepend(li);
  while ($('#log').children.length > 8) $('#log').lastElementChild.remove();
}

let bannerTimer = 0;
function banner(text, small = '') {
  const b = $('#banner');
  b.innerHTML = (small ? `<small>${small}</small>` : '') + text;
  b.classList.remove('show');
  void b.offsetWidth;
  b.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.remove('show'), 1700);
}

function setPrompt(text) { $('#prompt').textContent = text; }
function clearBottom() {
  $('#hand').innerHTML = '';
  $('#abilities').innerHTML = '';
  setPrompt('');
  choose = null;
}

/* ---------------------------------------------------------------- escolhas do jogador */

let choose = null; // função chamada pelos atalhos de teclado

function pickCard(side, { cancelable = false } = {}) {
  const p = game.players[side];
  return new Promise(resolve => {
    const hand = $('#hand');
    hand.innerHTML = '';
    $('#abilities').innerHTML = '';
    const who = game.mode === 'cpu' ? '' : `${p.name}, `;
    setPrompt(cancelable ? `${who}escolha quem entra no lugar (Esc volta)` : `${who}escolha uma carta para invocar`);
    const onEsc = e => { if (e.key === 'Escape') cancel(); };
    // limpa o botão "Voltar" e o Esc ao escolher ou cancelar
    const done = value => {
      choose = null;
      removeEventListener('keydown', onEsc);
      $('#abilities').innerHTML = '';
      resolve(value);
    };
    const cancel = () => { if (!choose) return; sfx('click'); done(null); };
    if (cancelable) {
      const back = document.createElement('button');
      back.className = 'btn swap-cancel';
      back.type = 'button';
      back.textContent = 'Voltar';
      back.addEventListener('click', cancel);
      addEventListener('keydown', onEsc);
      $('#abilities').append(back);
    }
    const slots = p.hand.map(byId).map(c => {
      const card = makeCard(c, p.loadout[c.id]);
      const s = slot(card, { label: `Invocar ${c.name}` });
      const benched = p.benched[c.id];
      if (benched) {
        const hp = document.createElement('span');
        hp.className = 'card-hpnow';
        hp.textContent = `❤ ${benched.hp}/${benched.maxHp}`;
        s.append(hp);
      }
      onActivate(card, () => {
        if (!choose) return;
        sfx('click');
        done({ id: c.id, card });
      });
      card.addEventListener('pointerenter', () => sfx('hover'));
      hand.append(s);
      return s;
    });
    fan(slots, 6, 0);
    choose = i => hand.querySelectorAll('.card')[i]?.click();
  });
}

function pickAbility(side) {
  const p = game.players[side];
  const u = p.unit;
  return new Promise(resolve => {
    const box = $('#abilities');
    box.innerHTML = '';
    setPrompt(game.mode === 'boss' ? `${u.char.name}: escolha um poder` : game.mode === 'cpu' ? 'Escolha um poder' : `${p.name}: escolha um poder`);
    u.char.abilities.forEach((a, i) => {
      const b = document.createElement('button');
      b.className = `ability${a.ult ? ' is-ult' : ''}`;
      b.type = 'button';
      b.style.setProperty('--c', ELEMENTS[u.char.element].color);
      const tag = a.ult ? 'Supremo' : a.kind === 'heal' ? 'Cura' : a.kind === 'shield' ? 'Defesa' : a.kind === 'buff' ? 'Reforço' : `Ataque${a.hits > 1 ? ` ×${a.hits}` : ''}`;
      const cost = costOf(u, a);
      b.innerHTML = `
        <span class="ability-tag">${tag}</span>
        <span class="ability-head"><span class="ability-name">${a.name}</span>${costHTML(cost)}</span>
        <span class="ability-desc">${a.desc}</span>
        <kbd class="ability-key">${i + 1}</kbd>`;
      const fullHp = a.kind === 'heal' && u.hp >= u.maxHp;
      const maxed = a.kind === 'buff' && u.buffs >= a.max;
      b.disabled = cost > p.energy || (fullHp && !(a.cleanse && ailing(u))) || maxed;
      if (cost > p.energy) b.title = `Precisa de ${cost}✦ de energia`;
      else if (maxed) b.title = 'Já está no máximo';
      else if (b.disabled) b.title = 'A vida já está cheia';
      b.addEventListener('pointerenter', () => { if (!b.disabled) sfx('hover'); });
      b.addEventListener('click', () => {
        if (!choose) return;
        choose = null;
        sfx('click');
        box.innerHTML = '';
        setPrompt('');
        resolve(a);
      });
      box.append(b);
    });
    // combos em dupla com quem está vivo no time
    for (const ca of availableCombos(side)) {
      const b = document.createElement('button');
      b.className = 'ability is-combo';
      b.type = 'button';
      b.style.setProperty('--c', ca.partnerChar.colors.secondary);
      b.style.setProperty('--c2', u.char.colors.secondary);
      const cost = costOf(u, ca);
      b.innerHTML = `
        <span class="ability-tag">🤝 Combo com ${ca.partnerChar.name}</span>
        <span class="ability-head"><span class="ability-name">${ca.name}</span>${costHTML(cost)}</span>
        <span class="ability-desc">${ca.desc}</span>`;
      b.disabled = cost > p.energy;
      if (b.disabled) b.title = `Precisa de ${cost}✦ de energia`;
      b.addEventListener('pointerenter', () => { if (!b.disabled) sfx('hover'); });
      b.addEventListener('click', () => {
        if (!choose) return;
        choose = null;
        sfx('click');
        box.innerHTML = '';
        setPrompt('');
        resolve(ca);
      });
      box.append(b);
    }
    // trocar de carta: gasta o turno; quem entra causa menos dano no próximo golpe
    const sw = document.createElement('button');
    sw.className = 'ability is-swap';
    sw.type = 'button';
    sw.style.setProperty('--c', 'var(--violet)');
    sw.innerHTML = `
      <span class="ability-tag">Trocar</span>
      <span class="ability-head"><span class="ability-name">🔄 Trocar de carta</span><span class="cost free">turno</span></span>
      <span class="ability-desc">Volta pro banco com a vida que tem. Quem entra causa ${Math.round(RULES.swapPenalty * 100)}% menos no próximo golpe.</span>
      <kbd class="ability-key">5</kbd>`;
    sw.disabled = p.hand.length === 0;
    if (sw.disabled) sw.title = 'Não sobrou ninguém na mão';
    if (game.mode === 'boss') sw.hidden = true; // na batalha de boss o time inteiro já está em campo
    sw.addEventListener('click', () => {
      if (!choose) return;
      choose = null;
      sfx('click');
      box.innerHTML = '';
      setPrompt('');
      resolve({ swap: true });
    });
    box.append(sw);
    choose = i => { const b = box.querySelectorAll('.ability:not([hidden])')[i]; if (b && !b.disabled) b.click(); };
  });
}

addEventListener('keydown', e => {
  const n = Number(e.key);
  if (choose && n >= 1 && n <= 9) choose(n - 1);
});

/* ---------------------------------------------------------------- regras */

function makeUnit(c, items = []) {
  const mods = aggregateMods(items);
  if (c.passive) addMods(mods, c.passive.mods);
  const hp = c.hp + (mods.hp || 0);
  return {
    char: c, items, mods, hp, maxHp: hp, atk: c.atk + (mods.atk || 0), def: c.def + (mods.def || 0),
    stun: 0, burn: 0, burnDmg: 0, shield: 0, cauterized: 0, swapPenalty: 0, firstStrike: !!mods.firstStrike, lifeUsed: false,
    size: 1, shrunk: 0, grown: 0, buffs: 0,
    evade: 0, rage: 0, poison: null, doom: null, history: [],
  };
}

/* ---- mecânicas dos Inéditos */

/* Tem algum efeito ruim que uma limpeza tiraria? */
const ailing = u => !!(u.burn || u.poison || u.doom || u.weakened || u.printer);

function cleanse(side, u) {
  if (!ailing(u)) return;
  const f = arena.fighters[side];
  if (u.printer) arena.removePrinter(side);
  Object.assign(u, { burn: 0, burnDmg: 0, poison: null, doom: null, weakened: 0, printer: null });
  if (f) { f.burning = false; f.poisoned = false; }
  arena.popText(side, 'Limpo! ✨', 'info');
  log(`<b>${u.char.name}</b> se livrou dos efeitos ruins.`);
}

/* Veneno: cada dose soma dano por turno e renova a duração. */
function addPoison(side, u, stacks) {
  u.poison = { stacks: Math.min(RULES.poisonMax, (u.poison?.stacks || 0) + stacks), turns: RULES.poisonTurns };
  const f = arena.fighters[side];
  if (f) f.poisoned = true;
  arena.popText(side, `Veneno ×${u.poison.stacks} 🧪`, 'warn');
  log(`<b>${u.char.name}</b> está com ${u.poison.stacks} ${u.poison.stacks > 1 ? 'doses' : 'dose'} de veneno.`);
}

/* Fúria: enche ao levar dano; cheia, o próximo ataque é crítico e mais forte. */
function gainRage(side, u, dealt) {
  if (u.char.boss || u.hp <= 0 || u.rage >= 100) return;
  u.rage = Math.min(100, u.rage + (dealt / u.maxHp) * RULES.rageGain * (1 + (u.mods.rage || 0)));
  if (u.rage < 100) return;
  arena.fighters[side]?.setFury(true);
  arena.popText(side, 'FÚRIA! 😡', 'crit');
  log(`<b>${u.char.name}</b> entrou em <b>Fúria</b>: o próximo ataque é crítico.`);
}

function spendRage(side, u) {
  if (u.rage < 100) return;
  u.rage = 0;
  arena.fighters[side]?.setFury(false);
}

/* Gancho Tático: o ataque inteiro passa no vazio. */
function swingPast(side, u) {
  arena.fighters[side]?.swingAway?.();
  arena.popText(side, 'Desviou no gancho! 🪝', 'super');
  log(`<b>${u.char.name}</b> se pendurou no gancho e desviou do ataque!`);
}

/* Raio Gigatensco: tira energia e expulsa o alvo de campo. O substituto é
   sorteado com o rng da luta (no X1 online as duas telas sorteiam o mesmo). */
async function banish(side, u, fx, run) {
  const p = game.players[side];
  const lost = Math.min(p.energy, fx.energy);
  p.energy -= lost;
  if (lost) {
    arena.popText(side, `−${lost}✦`, 'warn');
    log(`<b>${u.char.name}</b> perdeu ${lost}✦ de energia.`);
  }
  renderHUD();
  if (p.hand.length) {
    const id = p.hand[Math.floor(rng() * p.hand.length)];
    banner('Fora daqui!', `${u.char.name} foi arremessado pro banco`);
    await wait(600); check(run);
    await swapUnit(side, id, null, run, true);
  } else if (u.mods.stunImmune) {
    arena.popText(side, 'Imune! 🧬', 'info');
  } else if (!u.char.boss || rng() < .5) {
    u.stun = 1;
    arena.fighters[side]?.setStunned(true);
    sfx('stun');
    arena.popText(side, 'Sem reserva: perde a vez!', 'warn');
    log(`<b>${u.char.name}</b> não tem quem entre no lugar e vai perder a vez.`);
    renderHUD();
  }
}

/* Ação extra no mesmo turno (Sem Freio, Hora Extra, Cronômetro). */
function extraAction(side, done) {
  const u = game.players[side].unit, foe = game.players[1 - side].unit;
  if (done >= RULES.extraTurnMax || !u?.mods.extraTurn || u.hp <= 0 || !foe || foe.hp <= 0) return false;
  if (rng() >= u.mods.extraTurn) return false;
  sfx('turn');
  arena.popText(side, 'Age de novo! ⏩', 'super');
  log(`<b>${u.char.name}</b> foi rápido e vai agir de novo!`);
  return true;
}

/* Garantia Vencida: quem cai explode em cima do adversário, mas não derruba. */
async function revenge(side, u, run) {
  const foe = game.players[1 - side].unit;
  if (!u.mods.revenge || !foe || foe.hp <= 1) return;
  const f = arena.fighters[side], tf = arena.fighters[1 - side];
  if (f) arena.explode(f.chest(), { scale: 1.3 });
  if (tf) arena.explode(tf.chest(), { scale: 1 });
  const dealt = hurtUnit(1 - side, foe, Math.min(u.mods.revenge, foe.hp - 1));
  arena.popText(1 - side, `-${dealt} 💥`, 'crit');
  arena.hurt(1 - side, 1.2);
  log(`<b>${u.char.name}</b> explodiu ao cair e causou ${dealt} em <b>${foe.char.name}</b>.`);
  renderHUD();
  await wait(500); check(run);
}

const costOf = (u, a) => (!a.cost ? 0 : Math.max(1, a.cost - (u.mods.discount || 0)));

const hunting = (att, def) => att.char.hunts?.element === def.char.element;

function elementMult(att, def) {
  if (att === def) return 1;
  if (hunting(att, def)) return att.char.hunts.mult;
  if (hunting(def, att)) return def.char.hunts.resist ?? 1; // a presa mal arranha o caçador
  // o caçador é fraco contra quem não é a presa (e vice-versa)
  const frag = (att.char.fragile ? att.char.fragile.dealt : 1)
    * (def.char.fragile && !hunting(def, att) ? def.char.fragile.taken : 1);
  return frag * baseElementMult(att, def);
}

function baseElementMult(att, def) {
  const bonus = att.mods.elemBonus || 0;
  if (BEATS[att.char.element] === def.char.element) return RULES.elementMult + bonus;
  if (BEATS[def.char.element] === att.char.element && !bonus) return 1 / RULES.elementMult;
  return 1;
}

/* Dano de um golpe, já com itens dos dois lados. Com random=false devolve
   o valor esperado (usado pela CPU para comparar poderes). */
function damage(att, def, ability, { shielded = false, random = true } = {}) {
  const m = att.mods, dm = def.mods;
  const hits = ability.hits || 1;
  const base = Math.max(2, ability.power * att.atk / 12 - def.def * .6 / hits);
  const eff = elementMult(att, def);
  let mult = 1 + (m.dmg || 0);
  if (ability.cost === 0) mult *= 1 + (m.basic || 0);
  if (ability.ult) mult *= 1 + (m.ult || 0);
  if (def.hp / def.maxHp < .35) mult *= 1 + (m.execute || 0);
  if (ability.execute && def.hp / def.maxHp < ability.execute.below) mult *= ability.execute.mult;
  if (att.firstStrike) mult *= 2;
  if (att.swapPenalty) mult *= 1 - att.swapPenalty; // acabou de entrar trocado
  if (att.weakened) mult *= 1 - att.weakened; // levou a onda do EconoGui
  const raging = att.rage >= 100;
  if (raging) mult *= 1 + RULES.rageDmg;
  const critChance = raging ? 1 : RULES.critChance + (m.crit || 0);
  const critMult = RULES.critMult + (m.critMult || 0);
  const crit = random && rng() < critChance;
  const doubled = random && rng() < (m.double || 0);
  // ninguém escapa do caçador; cauterizado também não esquiva
  const dodged = random && att !== def && !hunting(att, def) && !def.cauterized && rng() < (dm.dodge || 0);
  let dmg = base * eff * mult * (1 - (dm.reduction || 0));
  dmg *= random ? roll(.9, 1.1) * (crit ? critMult : 1) * (doubled ? 2 : 1)
    : (1 + critChance * (critMult - 1)) * (1 + (m.double || 0)) * (1 - (dm.dodge || 0));
  if (shielded) dmg *= RULES.shieldFactor;
  return { dmg: dodged ? 0 : Math.max(1, Math.round(dmg)), crit, eff, doubled, dodged };
}

/* Tira vida respeitando o Gato de Sete Vidas. Devolve o dano real. */
function hurtUnit(side, unit, amount) {
  let dmg = Math.min(amount, unit.hp);
  if (amount >= unit.hp && unit.mods.extraLife && !unit.lifeUsed) {
    unit.lifeUsed = true;
    dmg = unit.hp - 1;
    // pode vir do item ou da passiva (Vovó Nita, Sargento Tussy)
    const cat = unit.items.includes('gato');
    arena.popText(side, cat ? 'Sete vidas! 🐈' : 'Não foi dessa vez!', 'super');
    log(`<b>${cat ? 'Gato de Sete Vidas' : unit.char.passive.name}</b> salvou <b>${unit.char.name}</b>!`);
  }
  unit.hp -= dmg;
  gainRage(side, unit, dmg);
  return dmg;
}

function healUnit(side, unit, amount) {
  if (unit.cauterized > 0) { arena.popText(side, 'Cauterizado! 🔥', 'warn'); return 0; }
  const h = Math.min(Math.round(amount), unit.maxHp - unit.hp);
  if (h > 0) { unit.hp += h; arena.popText(side, `+${h}`, 'heal'); }
  return h;
}

function check(run) { if (run !== game.run) throw ABORT; }

/* Mostra "esperando o amigo…" enquanto a jogada dele não chega. */
function showWaiting(text) { $('#waiting-text').textContent = text; $('#waiting').hidden = false; }
function hideWaiting() { $('#waiting').hidden = true; }
async function fromFriend(t, text, run) {
  showWaiting(text);
  try { return await net.expect(t); } finally { if (run === game.run) hideWaiting(); }
}

const validTeam = ids => {
  const ok = Array.isArray(ids) && ids.length === teamSize && ids.every(id => byId(id)) && new Set(ids).size === ids.length;
  if (!ok) throw new Error('Time inválido recebido do amigo.');
  return ids;
};
const validLoadout = (team, lo) => Object.fromEntries(team.map(id => [
  id, [...new Set((lo?.[id] || []).filter(x => itemById(x)))].slice(0, MAX_ITEMS),
]));

async function startGame(mode, online = null) {
  unlockAudio();
  sfx('click');
  clearTimeout(demoTimer);
  hideWaiting();
  const run = ++game.run;
  const me = online?.mySide ?? 0;
  game = { run, mode, mySide: me, friend: online?.friend };
  document.body.classList.remove('boss-mode');
  rng = online ? seededRandom(online.seed) : Math.random;
  setTimeScale(1);
  arena.replayView(null);
  arena.clear();
  arena.setMode('battle');
  $('#screen-end').hidden = true;
  $('#quit').hidden = false;
  document.body.classList.add('in-battle');

  try {
    // arena: no online quem decide é o anfitrião (vem na mensagem de início)
    let arenaId = online ? online.arena : await pickArena();
    check(run);
    if (!arenaId || arenaId === 'random' || !THEMES.some(t => t.id === arenaId)) {
      arenaId = THEMES[Math.floor(rng() * THEMES.length)].id; // sorteada (no online, mesma semente)
    }
    const theme = game.theme = arena.setTheme(arenaId);
    const names = mode === 'cpu' ? ['Você', 'CPU']
      : mode === 'online' ? (me === 0 ? ['Você', online.friend] : [online.friend, 'Você'])
        : ['Jogador 1', 'Jogador 2'];
    const teams = [];
    const loadouts = [];
    if (mode === 'online') {
      const other = 1 - me;
      teams[me] = await pickTeam(`Escolha ${teamSize} cartas`, `X1 contra ${online.friend} · monte seu time`);
      check(run);
      net.send({ t: 'team', ids: teams[me] });
      teams[other] = validTeam((await fromFriend('team', `${online.friend} está montando o time…`, run)).ids);
      check(run);
      loadouts[me] = await equipTeam(teams[me], `X1 contra ${online.friend}`, 'duelo-itens-p1');
      check(run);
      net.send({ t: 'equip', loadout: loadouts[me] });
      loadouts[other] = validLoadout(teams[other], (await fromFriend('equip', `${online.friend} está equipando os itens…`, run)).loadout);
      check(run);
    } else {
      teams[0] = await pickTeam(`Escolha ${teamSize} cartas`, mode === 'cpu' ? 'Monte seu time' : 'Jogador 1 · monte seu time');
      check(run);
      teams[1] = mode === 'cpu' ? cpuTeam() : await pickTeam(`Escolha ${teamSize} cartas`, 'Jogador 2 · monte seu time');
      check(run);
      loadouts[0] = await equipTeam(teams[0], mode === 'cpu' ? 'Seu time' : 'Jogador 1', 'duelo-itens-p1');
      check(run);
      loadouts[1] = mode === 'cpu'
        ? Object.fromEntries(teams[1].map(id => [id, randomLoadout()]))
        : await equipTeam(teams[1], 'Jogador 2', 'duelo-itens-p2');
      check(run);
    }

    Object.assign(game, {
      turn: null, turnCount: 0, over: false,
      players: [0, 1].map(i => ({
        name: names[i], isCPU: mode === 'cpu' && i === 1, isRemote: mode === 'online' && i !== me,
        hand: teams[i], loadout: loadouts[i], unit: null, benched: {}, energy: RULES.startEnergy, defeated: 0, pendingShield: false,
      })),
    });
    $('#hud').hidden = false;
    $('#log').innerHTML = '';
    clearBottom();
    buildPanel(0); buildPanel(1);
    renderHUD();

    banner('Duelo!', `${theme.name} · ${mode === 'cpu' ? 'Você contra a CPU' : mode === 'online' ? `Você contra ${online.friend}` : 'Jogador 1 contra Jogador 2'}`);
    await wait(1200); check(run);
    await summonFor(0, run);
    await summonFor(1, run);
    await battleLoop(run);
  } catch (err) {
    if (err === ABORT || run !== game.run) return;
    console.error(err);
    if (mode === 'online') { showMenu(); banner('Conexão perdida', 'X1 encerrado'); }
  }
}

async function summonFor(side, run, forced = null) {
  const p = game.players[side];
  let id, card, rect;
  if (forced) {
    ({ id, card } = forced);
    if (card) {
      rect = card.getBoundingClientRect();
      card.closest('.card-slot').style.visibility = 'hidden';
    } else {
      card = makeCard(byId(id), p.loadout[id]);
      const w = Math.min(190, innerWidth * .3);
      rect = { left: innerWidth / 2 - w / 2, top: -w * 1.6, width: w, height: w * 88 / 63 };
    }
  } else if (p.isCPU || p.isRemote) {
    if (p.isCPU) {
      setPrompt('A CPU está escolhendo…');
      id = cpuPickCard(side);
      await wait(700); check(run);
    } else {
      setPrompt(`${p.name} está escolhendo uma carta…`);
      id = (await net.expect('card')).id;
      check(run);
      if (!p.hand.includes(id)) throw new Error('Carta inválida recebida do amigo.');
    }
    card = makeCard(byId(id), p.loadout[id]);
    const w = Math.min(190, innerWidth * .3);
    rect = { left: innerWidth / 2 - w / 2, top: -w * 1.6, width: w, height: w * 88 / 63 };
  } else {
    ({ id, card } = await pickCard(side));
    check(run);
    if (game.mode === 'online') net.send({ t: 'card', id });
    rect = card.getBoundingClientRect();
    card.closest('.card-slot').style.visibility = 'hidden';
  }
  const c = byId(id);
  p.hand = p.hand.filter(x => x !== id);
  const flying = flyCard(card, side, rect);
  await wait(250);
  $('#hand').innerHTML = '';
  setPrompt('');
  await flying; check(run);
  log(`<b>${p.name}</b> invocou <b>${c.name}</b>!`);
  // quem volta do banco mantém a vida; a bateria só vale na primeira entrada
  const returning = p.benched[id];
  delete p.benched[id];
  const u = p.unit = returning || makeUnit(c, p.loadout[id]);
  if (!returning && u.mods.energyOnSummon) p.energy = Math.min(RULES.maxEnergy, p.energy + u.mods.energyOnSummon);
  renderHUD();
  await arena.summon(side, c); check(run);
  if (u.size !== 1) arena.fighters[side]?.setSize(u.size, 400);
  if (u.rage >= 100) arena.fighters[side]?.setFury(true); // a Fúria espera no banco
  arena.popText(side, c.title, 'info');
  if (u.mods.startShield || p.pendingShield) {
    p.pendingShield = false;
    u.shield = 2;
    arena.fighters[side]?.setShield(true);
    sfx('shield');
    renderHUD();
  }
  await wait(500); check(run);
}

async function battleLoop(run) {
  let side = 0;
  for (;;) {
    await takeTurn(side, run); check(run);
    const over = await resolveDeaths(run);
    if (over) return;
    side = 1 - side;
  }
}

async function takeTurn(side, run) {
  const p = game.players[side];
  const u = p.unit;
  const f = arena.fighters[side];
  game.turn = side;
  game.turnCount++;
  p.energy = Math.min(RULES.maxEnergy, p.energy + RULES.energyPerTurn + (u.mods.energyPerTurn || 0));
  renderHUD();
  sfx('turn');
  await wait(450); check(run);
  if (await upkeep(side, u, f, run) !== 'ok') return;

  for (let n = 0; ; n++) {
    if (await chooseAndAct(side, run) === 'swapped') return;
    if (!extraAction(side, n)) return;
    await wait(650); check(run);
  }
}

/* Uma ação: escolher (jogador, CPU ou amigo) e executar. */
async function chooseAndAct(side, run) {
  const p = game.players[side];
  const u = p.unit;
  let ability;
  if (p.isRemote) {
    setPrompt(`${p.name} está escolhendo um poder…`);
    const msg = await net.expect('ability');
    check(run);
    setPrompt('');
    if (msg.swap) {
      if (!p.hand.includes(msg.swap)) throw new Error('Troca inválida recebida do amigo.');
      await swapUnit(side, msg.swap, null, run);
      return 'swapped';
    }
    ability = msg.combo ? availableCombos(side).find(c => c.id === msg.combo) : u.char.abilities[msg.i];
    if (!ability) throw new Error('Poder inválido recebido do amigo.');
  } else if (p.isCPU) {
    setPrompt('A CPU está pensando…');
    await wait(rand(700, 1100)); check(run);
    setPrompt('');
    const swapTo = cpuSwapChoice(side);
    if (swapTo) { await swapUnit(side, swapTo, null, run); return 'swapped'; }
    ability = cpuChoose(side);
  } else {
    for (;;) {
      const choice = await pickAbility(side);
      check(run);
      if (!choice.swap) { ability = choice; break; }
      const picked = await pickCard(side, { cancelable: true });
      check(run);
      if (!picked) continue; // voltou: escolhe de novo
      if (game.mode === 'online') net.send({ t: 'ability', swap: picked.id });
      await swapUnit(side, picked.id, picked.card, run);
      return 'swapped';
    }
    if (game.mode === 'online') {
      net.send(ability.duo ? { t: 'ability', combo: ability.id } : { t: 'ability', i: u.char.abilities.indexOf(ability) });
    }
  }
  await act(side, ability, run);
}

/* Início da vez de um lutador: escudo, regeneração, queimadura e atordoamento.
   Devolve 'ok', 'dead' (a queimadura derrubou) ou 'stunned' (perdeu a vez). */
async function upkeep(side, u, f, run) {
  u.history = [...u.history, u.hp].slice(-3); // para o Rebobinar
  if (u.shield && --u.shield === 0) {
    f?.setShield(false);
    log(`O escudo de <b>${u.char.name}</b> se desfez.`);
  }
  if (u.evade && --u.evade === 0) log(`<b>${u.char.name}</b> soltou o gancho.`);
  const cauterized = u.cauterized > 0;
  if (cauterized) u.cauterized--;
  if (u.mods.regen && u.hp < u.maxHp && !cauterized) {
    const h = healUnit(side, u, u.mods.regen);
    log(`<b>${u.char.name}</b> bebeu água e recuperou ${h} de vida.`);
    renderHUD();
    await wait(500); check(run);
  }

  if (u.burn > 0) {
    u.burn--;
    hurtUnit(side, u, u.burnDmg);
    sfx('burn');
    arena.popText(side, `-${u.burnDmg}`);
    arena.hurt(side, .5);
    log(`<b>${u.char.name}</b> sofre ${u.burnDmg} de queimadura.`);
    if (f) f.burning = u.burn > 0;
    renderHUD();
    await wait(700); check(run);
    if (u.hp <= 0) return 'dead';
  }

  if (u.poison) {
    const dealt = hurtUnit(side, u, u.poison.stacks * RULES.poisonDmg);
    if (--u.poison.turns <= 0) { u.poison = null; if (f) f.poisoned = false; }
    sfx('burn');
    arena.popText(side, `-${dealt} 🧪`);
    arena.hurt(side, .4);
    log(`<b>${u.char.name}</b> sofre ${dealt} de veneno.`);
    renderHUD();
    await wait(650); check(run);
    if (u.hp <= 0) return 'dead';
  }

  if (u.doom) {
    u.doom.turns--;
    if (u.doom.turns > 0) {
      sfx('tick');
      arena.popText(side, `⏳ ${u.doom.turns}…`, 'warn');
    } else {
      const { dmg } = u.doom;
      u.doom = null;
      arena.doomBlast(side);
      const dealt = hurtUnit(side, u, dmg);
      arena.popText(side, `-${dealt} ⏳`, 'crit mega');
      arena.hurt(side, 1.8);
      log(`A contagem zerou: <b>${u.char.name}</b> sofre ${dealt} de dano.`);
    }
    renderHUD();
    await wait(800); check(run);
    if (u.hp <= 0) return 'dead';
  }

  if (u.printer) {
    // a máquina de dinheiro tira vida, mas a inflação deixa o alvo mais forte
    const pr = u.printer;
    pr.turns--;
    arena.printerTick(side);
    const dealt = hurtUnit(side, u, pr.dmg);
    u.atk += pr.atk;
    sfx('hit');
    arena.popText(side, `-${dealt} 💸`);
    arena.popText(side, `+${pr.atk} ATK (inflação)`, 'warn');
    arena.hurt(side, .5);
    log(`A máquina de dinheiro tirou ${dealt} de vida de <b>${u.char.name}</b>, mas a inflação deu +${pr.atk} de ATK.`);
    if (pr.turns <= 0) {
      u.printer = null;
      arena.removePrinter(side);
      log('A máquina de dinheiro desligou.');
    }
    renderHUD();
    await wait(700); check(run);
    if (u.hp <= 0) return 'dead';
  }

  if (u.stun) {
    u.stun = 0;
    f?.setStunned(false);
    sfx('stun');
    arena.popText(side, 'Atordoado!', 'warn');
    log(`<b>${u.char.name}</b> está atordoado e perdeu a vez.`);
    renderHUD();
    await wait(1100); check(run);
    return 'stunned';
  }
  return 'ok';
}

/* Troca de carta: o atual volta pro banco com a vida que tem (sem status)
   e o escolhido entra com a penalidade no próximo golpe. Gasta o turno. */
async function swapUnit(side, id, cardEl, run, forced = false) {
  const p = game.players[side];
  const old = p.unit;
  const next = byId(id);
  Object.assign(old, { stun: 0, burn: 0, burnDmg: 0, shield: 0, cauterized: 0, swapPenalty: 0, weakened: 0, printer: null, poison: null, doom: null, evade: 0 });
  arena.removePrinter(side);
  p.benched[old.char.id] = old;
  p.hand.push(old.char.id);
  p.unit = null;
  log(forced ? `<b>${old.char.name}</b> foi expulso e <b>${next.name}</b> teve que entrar.` : `<b>${p.name}</b> trocou <b>${old.char.name}</b> por <b>${next.name}</b>.`);
  sfx('whoosh');
  renderHUD();
  await arena.recall(side); check(run);
  await summonFor(side, run, { id, card: cardEl });
  p.unit.swapPenalty = RULES.swapPenalty;
  arena.popText(side, `−${Math.round(RULES.swapPenalty * 100)}% no próximo golpe`, 'warn');
  renderHUD();
}

/* A Vitória Depende: uma análise lógica sorteia o resultado (com o rng da luta,
   então no X1 online as duas telas veem a mesma conclusão). */
const GAMBLE_TEXT = {
  kill: 'compensa. <b>HIT KILL!</b>',
  big: 'compensa muito. Dano enorme!',
  heal: 'melhor investir em saúde. Se curou.',
  self: 'deu prejuízo. Se machucou.',
  nothing: 'depende… e não decidiu nada.',
};

async function actGamble(side, a, run) {
  const u = game.players[side].unit;
  const targetSide = 1 - side;
  const target = game.players[targetSide].unit;
  const r = rng();
  const outcome = r < .15 ? 'kill' : r < .35 ? 'big' : r < .45 ? 'heal' : r < .5 ? 'self' : 'nothing';
  game.finalBlow = null;
  let hit = false;
  await arena.play({ ...a, outcome }, side, targetSide, () => {
    if (run !== game.run || hit) return;
    hit = true;
    if (outcome === 'kill' || outcome === 'big') {
      if (target.hp <= 0) return;
      if (target.evade) { target.evade = 0; swingPast(targetSide, target); renderHUD(); return; }
      const big = damage(u, target, { ...a, power: a.bigPower }, { shielded: target.shield > 0 });
      // chefes não caem de uma vez: o hit kill vira dano dobrado
      const amount = outcome === 'kill' ? (target.char.boss ? big.dmg * 2 : target.hp) : big.dmg;
      const dealt = hurtUnit(targetSide, target, amount);
      arena.popText(targetSide, `-${dealt}`, 'crit mega');
      arena.hurt(targetSide, outcome === 'kill' ? 2.6 : 1.6);
      sfx('crit');
      if (target.shield > 0) {
        target.shield = 0;
        arena.fighters[targetSide]?.setShield(false);
      }
    } else if (outcome === 'heal') {
      healUnit(side, u, a.heal * (1 + (u.mods.healBonus || 0)));
    } else if (outcome === 'self') {
      const dealt = hurtUnit(side, u, a.selfDmg);
      arena.popText(side, `-${dealt}`);
      arena.hurt(side, .6);
    }
    renderHUD();
  });
  check(run);
  log(`Conclusão de <b>${u.char.name}</b>: ${GAMBLE_TEXT[outcome]}`);
  u.firstStrike = false; u.swapPenalty = 0; u.weakened = 0;
  spendRage(side, u);
  if (target.hp <= 0) game.finalBlow = { side, targetSide, ability: { ...a, outcome }, targetChar: target.char, casterChar: u.char };
  renderHUD();
  await wait(650); check(run);
}

async function act(side, a, run) {
  const me = game.players[side];
  const u = me.unit;
  me.energy -= costOf(u, a);
  if (a.cost === 0) me.energy = Math.min(RULES.maxEnergy, me.energy + RULES.basicRefund);
  renderHUD();
  log(`<b>${u.char.name}</b> usou <b>${a.name}</b>.`);
  if (a.ult) { await cutin(side, u, a); check(run); }
  else arena.popText(side, a.name, 'info');
  if (a.gamble) { await actGamble(side, a, run); return; }

  let targetSide = 1 - side;
  if (a.effect?.type === 'backfire' && rng() < a.effect.chance * (u.mods.status ? .5 : 1)) {
    targetSide = side;
    banner('Deu ruim!', 'O deploy quebrou produção');
    log(`O <b>${a.name}</b> voltou contra <b>${u.char.name}</b>!`);
    await wait(900); check(run);
  }
  const target = game.players[targetSide].unit;
  const evaded = a.kind === 'attack' && targetSide !== side && target.evade > 0;
  const shielded = a.kind === 'attack' && target.shield > 0 && !evaded;
  game.finalBlow = null;
  const hits = a.hits || 1;
  let landed = false;
  let totalDealt = 0;

  await arena.play(a, side, targetSide, i => {
    if (run !== game.run) return;
    if (a.kind === 'heal') {
      // Rebobinar devolve a maior vida dos últimos turnos (o bônus de cura não entra)
      const want = a.rewind ? Math.max(a.power, Math.max(...u.history, 0) - u.hp) : a.power * (1 + (u.mods.healBonus || 0));
      if (a.cleanse) cleanse(side, u);
      const amount = healUnit(side, u, want);
      log(`<b>${u.char.name}</b> recuperou ${amount} de vida.`);
    } else if (a.kind === 'shield' && a.evade) {
      u.evade = 2;
      arena.popText(side, 'Gancho pronto! 🪝', 'info');
    } else if (a.kind === 'shield') {
      u.shield = 2;
      arena.popText(side, 'Escudo!', 'info');
    } else if (a.kind === 'buff') {
      if (u.buffs >= a.max) return;
      u.buffs++;
      u.atk += a.atk;
      arena.popText(side, `+${a.atk} ATK`, 'super');
      log(`<b>${u.char.name}</b> ganhou +${a.atk} de ATK.`);
    } else {
      if (target.hp <= 0) return;
      if (evaded) {
        if (i === 0) swingPast(targetSide, target);
        return;
      }
      const r = damage(u, target, a, { shielded });
      if (r.dodged) {
        sfx('whoosh');
        arena.popText(targetSide, 'Esquivou! 👟', 'info');
        renderHUD();
        return;
      }
      const dealt = hurtUnit(targetSide, target, r.dmg);
      totalDealt += dealt;
      landed = true;
      const last = i === hits - 1;
      arena.popText(targetSide, `-${r.dmg}`, a.ult && last ? 'crit mega' : r.crit || r.doubled ? 'crit' : '');
      if (r.crit) { sfx('crit'); arena.popText(targetSide, 'Crítico!', 'super'); }
      if (r.doubled) arena.popText(targetSide, 'Dano em dobro! 🪞', 'super');
      if (targetSide !== side) {
        // roubo de vida e espinhos
        const steal = dealt * (u.mods.lifesteal || 0) + (u.mods.hitHeal || 0);
        if (steal >= 1 && u.hp > 0) healUnit(side, u, steal);
        // Mão Leve: o golpe ainda leva a energia do adversário
        if (u.mods.pickpocket && rng() < u.mods.pickpocket) {
          const foe = game.players[targetSide];
          if (foe.energy > 0 || target.char.boss) {
            foe.energy = Math.max(0, foe.energy - 1);
            me.energy = Math.min(RULES.maxEnergy, me.energy + 1);
            arena.popText(side, '+1✦ 🤏', 'info');
          }
        }
        const thorn = Math.round(dealt * (target.mods.thorns || 0));
        if (thorn > 0 && u.hp > 0) {
          hurtUnit(side, u, thorn);
          arena.popText(side, `-${thorn} 🌵`);
          arena.hurt(side, .4);
        }
      }
      if (i === 0 && r.eff > 1) arena.popText(targetSide, 'Super efetivo!', 'super');
      if (i === 0 && r.eff < 1) arena.popText(targetSide, 'Pouco efetivo…', 'info');
      sfx('hit');
      // golpes supremos e críticos arremessam o alvo longe
      arena.hurt(targetSide, a.ult && last ? 2.6 : r.crit ? 1.5 : 1);
    }
    renderHUD();
  });
  check(run);
  if (evaded) target.evade = 0;
  if (a.kind === 'attack') { u.firstStrike = false; u.swapPenalty = 0; u.weakened = 0; spendRage(side, u); }
  // golpes que também cuidam de quem usou (John Doe)
  if (u.hp > 0 && a.selfHeal) {
    const h = healUnit(side, u, a.selfHeal * (1 + (u.mods.healBonus || 0)));
    if (h) log(`<b>${u.char.name}</b> recuperou ${h} de vida.`);
  }
  if (u.hp > 0 && a.selfShield) {
    u.shield = 2;
    arena.fighters[side]?.setShield(true);
    arena.popText(side, 'Escudo!', 'info');
  }
  // guarda o golpe que derrubou alguém, para o replay se for o último
  if (target.hp <= 0 && targetSide !== side) game.finalBlow = { side, targetSide, ability: a, targetChar: target.char, casterChar: u.char };
  if (a.effect?.type === 'leech' && totalDealt > 0 && u.hp > 0 && targetSide !== side) {
    const h = healUnit(side, u, totalDealt * a.effect.ratio);
    if (h) log(`<b>${u.char.name}</b> drenou ${h} de vida.`);
  }

  if (shielded) {
    target.shield = 0;
    arena.fighters[targetSide]?.setShield(false);
    log(`O escudo de <b>${target.char.name}</b> quebrou.`);
  }
  if (landed && target.hp > 0 && a.effect) {
    const fx = a.effect;
    const tf = arena.fighters[targetSide];
    if (fx.type === 'stun' && target.mods.stunImmune) {
      arena.popText(targetSide, 'Imune! 🧬', 'info');
    } else if (fx.type === 'burn' && target.mods.burnImmune) {
      arena.popText(targetSide, 'Imune! 🧯', 'info');
    } else if (fx.type === 'stun' && rng() < (fx.chance + (u.mods.status || 0)) * (target.char.boss ? .5 : 1)) {
      target.stun = 1;
      tf?.setStunned(true, a.vfx === 'meeting');
      sfx('stun');
      const msg = { giantBadge: 'ACESSO NEGADO', meeting: 'Dormiu na reunião…' }[a.vfx] || 'Atordoado!';
      arena.popText(targetSide, msg, 'warn');
      log(`<b>${target.char.name}</b> ficou atordoado!`);
    } else if (fx.type === 'miguel') {
      // Miguelagem: o alvo encolhe e perde ATK, quem miguelou cresce e ganha ATK
      if (target.shrunk < fx.max) {
        target.shrunk++;
        const lost = Math.max(1, Math.round(target.atk * fx.atkLoss * (target.char.boss ? .5 : 1)));
        target.atk -= lost;
        target.size *= 1 - fx.shrink;
        tf?.setSize(target.size);
        arena.popText(targetSide, `Miguelado! −${lost} ATK`, 'warn');
        log(`<b>${u.char.name}</b> miguelou <b>${target.char.name}</b>: −${lost} de ATK.`);
      }
      if (u.grown < fx.max) {
        u.grown++;
        u.atk += fx.gain;
        u.size *= 1 + fx.shrink * .6;
        arena.fighters[side]?.setSize(u.size);
        arena.popText(side, `+${fx.gain} ATK`, 'super');
      }
      sfx('charge');
    } else if (fx.type === 'weaken') {
      target.weakened = fx.amount;
      arena.popText(targetSide, `🌊 −${Math.round(fx.amount * 100)}% no próximo golpe`, 'warn');
      log(`A maré subiu: o próximo golpe de <b>${target.char.name}</b> causa ${Math.round(fx.amount * 100)}% menos dano.`);
    } else if (fx.type === 'poison') {
      addPoison(targetSide, target, fx.stacks);
    } else if (fx.type === 'doom') {
      // uma contagem por vez: a nova só substitui se for mais forte
      if (!target.doom || fx.dmg >= target.doom.dmg) target.doom = { turns: fx.turns, dmg: fx.dmg };
      sfx('tick');
      arena.popText(targetSide, `⏳ ${target.doom.turns} ${target.doom.turns > 1 ? 'turnos' : 'turno'}`, 'warn');
      log(`Começou a contagem para <b>${target.char.name}</b>: ${target.doom.dmg} de dano em ${target.doom.turns} ${target.doom.turns > 1 ? 'turnos' : 'turno'}.`);
    } else if (fx.type === 'charge') {
      me.energy = Math.min(RULES.maxEnergy, me.energy + fx.amount);
      arena.popText(side, `+${fx.amount}✦`, 'info');
      log(`<b>${u.char.name}</b> recarregou ${fx.amount}✦ no poste.`);
    } else if (fx.type === 'drain') {
      const foe = game.players[targetSide];
      const taken = Math.min(foe.energy, fx.amount);
      foe.energy -= taken;
      me.energy = Math.min(RULES.maxEnergy, me.energy + taken);
      if (taken) {
        arena.popText(targetSide, `−${taken}✦`, 'warn');
        log(`<b>${u.char.name}</b> roubou ${taken}✦ de energia de <b>${target.char.name}</b>.`);
      }
    } else if (fx.type === 'burn') {
      target.burn = fx.turns;
      target.burnDmg = fx.dmg;
      if (tf) tf.burning = true;
      arena.popText(targetSide, 'Queimando!', 'warn');
      log(`<b>${target.char.name}</b> está pegando fogo!`);
    }
  }
  // máquina de dinheiro: liga mesmo se o golpe for esquivado
  if (a.effect?.type === 'printer' && target.hp > 0 && targetSide !== side && !evaded) {
    const fx = a.effect;
    target.printer = { turns: fx.turns, dmg: fx.dmg, atk: fx.atk };
    arena.addPrinter(targetSide);
    arena.popText(targetSide, '💸 Máquina ligada!', 'warn');
    log(`<b>${u.char.name}</b> ligou a máquina de dinheiro ao lado de <b>${target.char.name}</b>.`);
  }
  // o caçador cauteriza a presa: sem cura nem regeneração por alguns turnos
  if (landed && target.hp > 0 && targetSide !== side && hunting(u, target)) {
    target.cauterized = u.char.hunts.cauterize;
    sfx('burn');
    arena.popText(targetSide, 'Cauterizado! 🔥', 'warn');
    log(`<b>${u.char.name}</b> cauterizou <b>${target.char.name}</b>: sem cura por ${target.cauterized} turnos.`);
  }
  // Frasco Duvidoso: qualquer ataque pode envenenar
  if (landed && target.hp > 0 && targetSide !== side && u.mods.venom && rng() < u.mods.venom) addPoison(targetSide, target, 1);
  // Isqueiro: qualquer ataque pode incendiar
  if (landed && target.hp > 0 && targetSide !== side && !target.burn && !target.mods.burnImmune && rng() < (u.mods.ignite || 0)) {
    target.burn = 3;
    target.burnDmg = 5;
    if (arena.fighters[targetSide]) arena.fighters[targetSide].burning = true;
    arena.popText(targetSide, 'Pegou fogo! 🔥', 'warn');
    log(`<b>${u.char.name}</b> pôs fogo em <b>${target.char.name}</b>!`);
  }
  renderHUD();
  await wait(650); check(run);
  // por último, porque quem está em campo muda
  if (landed && target.hp > 0 && targetSide !== side && a.effect?.type === 'banish') await banish(targetSide, target, a.effect, run);
}

async function resolveDeaths(run) {
  for (const side of [0, 1]) {
    const p = game.players[side];
    const u = p.unit;
    if (!u || u.hp > 0) continue;
    arena.removePrinter(side);
    if (u.char.nextPhase) {
      // não morreu: o sistema reiniciou na fase 2, com a vida cheia
      const next = byId(u.char.nextPhase);
      log(`<b>${u.char.name}</b> caiu… mas o sistema reiniciou!`);
      banner('FASE 2', `${next.name} · ${next.title}`);
      p.loadout[next.id] = p.loadout[u.char.id];
      p.unit = null;
      renderHUD();
      await arena.transform(side, next); check(run);
      p.unit = makeUnit(next, p.loadout[next.id]);
      arena.popText(side, 'Fase 2!', 'crit');
      log(`<b>${next.name}</b> voltou corrompido, com ${p.unit.hp} de vida.`);
      renderHUD();
      continue;
    }
    await revenge(side, u, run);
    p.unit = null;
    p.defeated++;
    log(`<b>${u.char.name}</b> foi derrotado!`);
    if (u.mods.legacy) {
      p.energy = Math.min(RULES.maxEnergy, p.energy + 4);
      p.pendingShield = true;
      log(`O <b>Testamento</b> de ${u.char.name} deixou +4✦ e um escudo para o próximo.`);
    }
    banner(`${u.char.name} caiu!`, 'K.O.');
    renderHUD();
    await arena.kill(side); check(run);
    if (p.hand.length === 0) {
      await gameOver(1 - side, run);
      return true;
    }
    await wait(500); check(run);
    await summonFor(side, run);
  }
  return false;
}

async function gameOver(winner, run) {
  game.over = true;
  game.turn = null;
  clearBottom();
  renderHUD();
  const w = game.players[winner];
  const fb = game.finalBlow;
  if (fb && fb.side === winner && arena.fighters[winner]) {
    await replayFinalBlow(fb, run);
    check(run);
  }
  const youLost = (game.mode === 'cpu' && w.isCPU) || (game.mode === 'online' && w.isRemote);
  if (youLost) sfx('lose');
  await arena.celebrate(winner); check(run);
  await wait(400); check(run);
  $('#end-eyebrow').textContent = youLost ? (game.mode === 'online' ? `${w.name} levou essa` : 'A CPU levou essa') : 'Fim de jogo';
  const title = $('#end-title');
  title.textContent = game.mode !== 'pvp' ? (youLost ? 'Derrota' : 'Vitória!') : `${w.name} venceu!`;
  rematch = { me: false, peer: false };
  $('#btn-rematch').disabled = false;
  $('#btn-rematch').textContent = 'Revanche';
  title.classList.toggle('lose', youLost);
  $('#end-sub').textContent = `${w.unit.char.name} foi o último de pé, com ${w.unit.hp} de vida.`;
  $('#screen-end').hidden = false;
  $('#quit').hidden = true;
}

/* ---------------------------------------------------------------- batalha de boss
   As 3 cartas entram juntas: a 1ª é o tanque (na frente), as outras dão suporte.
   Na sua vez cada carta age uma vez, em sequência; depois o chefe age. O chefe
   prefere bater no tanque, mas às vezes escolhe outro (ou acerta todo mundo). */

const SQUAD_ROLES = ['🛡 Tanque', '✚ Suporte', '✚ Suporte'];
const SQUAD_HOMES = [{ x: -1.9, z: .9 }, { x: -3.5, z: -1.6 }, { x: -4.5, z: .1 }];
const TANK_CHANCE = .6;

const aliveSquad = () => game.squad.filter(e => !e.dead && e.unit.hp > 0);
const squadHome = i => arena.homes[0].clone().set(SQUAD_HOMES[i].x, 0, SQUAD_HOMES[i].z);

/* Põe um lutador do time "em foco": é ele que age ou leva o golpe agora. */
function focus(e) {
  game.players[0].unit = e?.unit ?? null;
  arena.fighters[0] = e?.fighter ?? null;
}

function pickBoss() {
  return new Promise(resolve => {
    $('#screen-title').hidden = true;
    $('#screen-boss').hidden = false;
    const grid = $('#boss-grid');
    grid.innerHTML = '';
    for (const b of BOSSES) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'arena-tile boss-tile';
      tile.style.setProperty('--c', b.colors.secondary);
      tile.innerHTML = `<img src="${photoUrl(b)}" alt="" class="${b.pixel ? 'pixel' : ''}" style="object-position:${b.cardPos}">
        <span class="arena-info"><b>${b.name}</b><small>${b.title} · ${b.hp} de vida${b.actions > 1 ? ` · age ${b.actions}× por rodada` : ''}</small>
        <span class="boss-stars" aria-label="Dificuldade ${b.difficulty} de 5">${'★'.repeat(b.difficulty)}${'☆'.repeat(5 - b.difficulty)}</span></span>`;
      tile.addEventListener('pointerenter', () => sfx('hover'));
      tile.addEventListener('click', () => {
        sfx('click');
        $('#screen-boss').hidden = true;
        resolve(b.id);
      });
      grid.append(tile);
    }
  });
}

async function startBoss(bossId) {
  unlockAudio();
  sfx('click');
  clearTimeout(demoTimer);
  hideWaiting();
  const run = ++game.run;
  const bossChar = bossById(bossId);
  game = { run, mode: 'boss', mySide: 0, bossId };
  rng = Math.random;
  setTimeScale(1);
  arena.replayView(null);
  arena.clear();
  arena.setMode('battle');
  $('#screen-end').hidden = true;
  $('#quit').hidden = false;
  document.body.classList.add('in-battle', 'boss-mode');

  try {
    let arenaId = await pickArena();
    check(run);
    if (!arenaId || arenaId === 'random' || !THEMES.some(t => t.id === arenaId)) arenaId = THEMES[Math.floor(rng() * THEMES.length)].id;
    const theme = arena.setTheme(arenaId);
    const team = await pickTeam(`Escolha ${teamSize} cartas`, `Batalha de Boss contra ${bossChar.name} · a 1ª carta é o tanque`, { roles: SQUAD_ROLES });
    check(run);
    const loadout = await equipTeam(team, 'Seu esquadrão', 'duelo-itens-p1');
    check(run);

    const boss = makeUnit(bossChar);
    Object.assign(game, {
      turn: null, turnCount: 0, over: false, boss, bossCharge: 0, bossSpecials: 0, banners: 0, active: null,
      squad: team.map(id => {
        const unit = makeUnit(byId(id), loadout[id]);
        unit.energy = Math.min(RULES.maxEnergy, RULES.startEnergy + (unit.mods.energyOnSummon || 0));
        return { unit, fighter: null, dead: false };
      }),
      players: [
        { name: 'Você', hand: [], loadout, unit: null, benched: {}, energy: 0, defeated: 0 },
        { name: bossChar.name, isCPU: true, hand: [], loadout: {}, unit: boss, benched: {}, energy: 0, defeated: 0 },
      ],
    });
    $('#hud').hidden = false;
    $('#log').innerHTML = '';
    clearBottom();
    buildBossPanels();
    renderHUD();

    banner('Batalha de Boss!', `${bossChar.name} · ${theme.name}`);
    await wait(1100); check(run);
    for (const [i, e] of game.squad.entries()) {
      e.fighter = await arena.summon(0, e.unit.char, { home: squadHome(i), squad: true });
      check(run);
      if (e.unit.mods.startShield) { e.unit.shield = 2; e.fighter.setShield(true); }
      log(`<b>${e.unit.char.name}</b> entrou como ${i === 0 ? 'tanque' : 'suporte'}.`);
      renderHUD();
    }
    await arena.summon(1, bossChar); check(run);
    sfx('rumble');
    arena.shake(.8);
    banner(bossChar.name, bossChar.title);
    log(`<b>${bossChar.name}</b> desafia o seu time!`);
    renderHUD();
    await wait(1300); check(run);

    while (!game.over) {
      await squadTurn(run); check(run);
      if (game.over) break;
      await bossTurn(run); check(run);
      await bossDeaths(run); check(run);
    }
  } catch (err) {
    if (err === ABORT || run !== game.run) return;
    console.error(err);
  }
}

async function squadTurn(run) {
  const p = game.players[0];
  game.turn = 0;
  game.turnCount++;
  for (const e of aliveSquad()) e.unit.energy = Math.min(RULES.maxEnergy, e.unit.energy + RULES.energyPerTurn + (e.unit.mods.energyPerTurn || 0));
  renderHUD();
  sfx('turn');
  await wait(400); check(run);
  // tanque primeiro, depois os suportes, um de cada vez
  for (const e of [...aliveSquad()]) {
    if (e.dead || e.unit.hp <= 0) continue;
    game.active = e;
    focus(e);
    p.energy = e.unit.energy;
    renderHUD();
    if (await upkeep(0, e.unit, e.fighter, run) === 'ok') {
      for (let n = 0; ; n++) {
        p.hand = aliveSquad().filter(o => o !== e).map(o => o.unit.char.id); // combos com quem está em campo
        const ability = await pickAbility(0);
        check(run);
        await act(0, ability, run);
        check(run);
        if (!extraAction(0, n)) break;
        await wait(650); check(run);
      }
    }
    e.unit.energy = p.energy;
    game.active = null;
    await bossDeaths(run); check(run);
    if (game.over) return;
  }
}

function bossChoose() {
  const boss = game.boss;
  const supports = aliveSquad().slice(1);
  const usable = boss.char.abilities.filter(a => {
    if (a.kind === 'shield') return !boss.shield;
    if (a.kind === 'heal') return boss.hp < boss.maxHp * .6 && !boss.cauterized;
    if (a.kind === 'buff') return game.banners < a.max;
    if (a.target === 'support') return supports.length > 0;
    return true;
  });
  let r = rng() * usable.reduce((t, a) => t + a.weight, 0);
  return usable.find(a => (r -= a.weight) < 0) || usable[0];
}

/* Alvo de um golpe único: o tanque na maioria das vezes, mas não sempre. */
function bossTarget(a) {
  const alive = aliveSquad();
  if (a.target === 'weakest') return [...alive].sort((x, y) => x.unit.hp / x.unit.maxHp - y.unit.hp / y.unit.maxHp)[0];
  if (a.target === 'support' && alive.length > 1) return alive.slice(1).sort((x, y) => x.unit.hp / x.unit.maxHp - y.unit.hp / y.unit.maxHp)[0];
  if (alive.length === 1 || rng() < TANK_CHANCE) return alive[0];
  const rest = alive.slice(1);
  return rest[Math.floor(rng() * rest.length)];
}

async function bossTurn(run) {
  const boss = game.boss;
  const bf = arena.fighters[1];
  game.turn = 1;
  game.active = null;
  focus(aliveSquad()[0]);
  renderHUD();
  sfx('turn');
  await wait(450); check(run);
  if (await upkeep(1, boss, bf, run) !== 'ok') return;
  game.bossCharge++;
  const actions = boss.char.actions || 1;
  for (let n = 0; n < actions; n++) {
    if (n > 0) {
      // o Vazio sempre ataca de novo (se ainda tiver alguém de pé)
      await bossDeaths(run); check(run);
      if (game.over || !aliveSquad().length || boss.hp <= 0) return;
      arena.popText(1, 'De novo!', 'crit');
    }
    setPrompt(n ? `${boss.char.name} ataca de novo…` : `${boss.char.name} está se preparando…`);
    await wait(rand(500, 800)); check(run);
    setPrompt('');
    // golpe especial a cada `specialEvery` turnos, revezando entre eles
    let a;
    if (n === 0 && game.bossCharge >= bossEvery()) {
      game.bossCharge = 0;
      a = boss.char.specials[game.bossSpecials++ % boss.char.specials.length];
    } else a = bossChoose();
    renderHUD();
    await bossAct(a, run);
    renderHUD();
  }
}

const bossEvery = () => game.bossEvery ?? game.boss.char.specialEvery;

async function bossAct(a, run) {
  const boss = game.boss;
  if (a.target === 'all') { await bossAoE(a, run); return; }
  if (a.kind === 'buff') {
    log(`<b>${boss.char.name}</b> usou <b>${a.name}</b>.`);
    arena.popText(1, a.name, 'info');
    await arena.play(a, 1, 0, () => {}); check(run);
    game.banners++;
    boss.atk += a.atk;
    arena.popText(1, `+${a.atk} ATK`, 'super');
    log(`O estandarte deu +${a.atk} de ATK ao <b>${boss.char.name}</b>.`);
    return;
  }
  if (a.target !== 'self') {
    const e = bossTarget(a);
    focus(e);
    if (e !== aliveSquad()[0]) arena.popText(0, 'Alvo!', 'warn');
  }
  await act(1, a, run);
}

/* Golpe em área do chefe: cada um do time leva o seu dano. */
async function bossAoE(a, run) {
  const boss = game.boss;
  log(`<b>${boss.char.name}</b> usou <b>${a.name}</b>.`);
  if (a.ult) { await cutin(1, boss, a); check(run); }
  else arena.popText(1, a.name, 'info');
  const targets = aliveSquad();
  const evaded = targets.map(e => e.unit.evade > 0);
  const shielded = targets.map((e, i) => e.unit.shield > 0 && !evaded[i]);
  const landed = new Set();
  let total = 0;
  await arena.playAoE(a, arena.fighters[1], targets.map(e => e.fighter), (i, h) => {
    if (run !== game.run) return;
    const e = targets[i], u = e.unit;
    if (u.hp <= 0) return;
    focus(e);
    if (evaded[i]) { if (!h) swingPast(0, u); return; }
    const r = damage(boss, u, a, { shielded: shielded[i] });
    if (r.dodged) { sfx('whoosh'); arena.popText(0, 'Esquivou! 👟', 'info'); return; }
    const dealt = hurtUnit(0, u, r.dmg);
    total += dealt;
    landed.add(i);
    arena.popText(0, `-${r.dmg}`, r.crit ? 'crit' : '');
    const thorn = Math.round(dealt * (u.mods.thorns || 0));
    if (thorn > 0) { hurtUnit(1, boss, thorn); arena.popText(1, `-${thorn} 🌵`); }
    arena.hurt(0, a.ult ? 1.4 : .7);
    renderHUD();
  });
  check(run);
  boss.weakened = 0;
  targets.forEach((e, i) => {
    if (evaded[i]) e.unit.evade = 0;
    if (!shielded[i]) return;
    e.unit.shield = 0;
    e.fighter.setShield(false);
  });
  const fx = a.effect;
  for (const i of landed) {
    const e = targets[i], u = e.unit;
    if (!fx || u.hp <= 0) continue;
    focus(e);
    if (fx.type === 'stun' && !u.mods.stunImmune && rng() < fx.chance) {
      u.stun = 1;
      e.fighter.setStunned(true);
      arena.popText(0, 'Atordoado!', 'warn');
      log(`<b>${u.char.name}</b> ficou atordoado!`);
    } else if (fx.type === 'burn' && !u.mods.burnImmune) {
      u.burn = fx.turns; u.burnDmg = fx.dmg; e.fighter.burning = true;
    } else if (fx.type === 'drainAll' && u.energy > 0) {
      const taken = Math.min(u.energy, fx.amount);
      u.energy -= taken;
      arena.popText(0, `−${taken}✦`, 'warn');
    }
  }
  if (fx?.type === 'leech' && total > 0) {
    const h = healUnit(1, boss, total * fx.ratio);
    if (h) log(`<b>${boss.char.name}</b> recuperou ${h} de vida.`);
  }
  if (fx?.type === 'drainAll' && landed.size) log(`<b>${boss.char.name}</b> sugou ${fx.amount}✦ de energia do time.`);
  renderHUD();
  await wait(650); check(run);
}

/* Quem caiu sai de campo; se o tanque cair, o próximo vivo assume a frente. */
async function bossDeaths(run) {
  const p = game.players[0];
  for (const e of game.squad) {
    const u = e.unit;
    if (e.dead || u.hp > 0) continue;
    focus(e);
    if (u.char.nextPhase) {
      const next = byId(u.char.nextPhase);
      log(`<b>${u.char.name}</b> caiu… mas o sistema reiniciou!`);
      banner('FASE 2', `${next.name} · ${next.title}`);
      p.loadout[next.id] = p.loadout[u.char.id];
      e.fighter = await arena.transform(0, next); check(run);
      e.unit = makeUnit(next, p.loadout[next.id]);
      e.unit.energy = u.energy;
      arena.popText(0, 'Fase 2!', 'crit');
      renderHUD();
      continue;
    }
    await revenge(0, u, run);
    e.dead = true;
    log(`<b>${u.char.name}</b> foi derrotado!`);
    banner(`${u.char.name} caiu!`, 'K.O.');
    renderHUD();
    await arena.kill(0); check(run);
  }
  const alive = aliveSquad();
  if (alive.length && game.squad[0].dead) {
    // promove o primeiro suporte vivo a tanque
    const next = alive[0];
    game.squad = [next, ...game.squad.filter(e => e !== next)];
    const f = next.fighter;
    const from = f.root.position.clone();
    const to = squadHome(0);
    f.home.copy(to);
    banner('Novo tanque!', `${next.unit.char.name} vai pra frente`);
    log(`<b>${next.unit.char.name}</b> assumiu a frente como tanque.`);
    sfx('whoosh');
    await tween(600, k => f.root.position.lerpVectors(from, to, k)); check(run);
    renderHUD();
  }
  focus(aliveSquad()[0]);
  const boss = game.boss;
  const rage = boss.char.enrage;
  if (rage && !game.enraged && boss.hp > 0 && boss.hp < boss.maxHp * rage.below && alive.length) {
    // o chefe desperta: maior, mais forte e com especiais mais frequentes
    game.enraged = true;
    boss.atk += rage.atk;
    game.bossEvery = rage.specialEvery;
    banner('O VAZIO DESPERTA', `${boss.char.name} ficou mais forte`);
    log(`<b>${boss.char.name}</b> despertou: +${rage.atk} de ATK e especiais a cada ${rage.specialEvery} turnos.`);
    await arena.playAwaken(arena.fighters[1]); check(run);
    renderHUD();
  }
  if (boss.hp <= 0) await bossOver(true, run);
  else if (!alive.length) await bossOver(false, run);
}

async function bossOver(won, run) {
  game.over = true;
  game.turn = null;
  game.active = null;
  clearBottom();
  renderHUD();
  const boss = game.boss;
  arena.removePrinter(1);
  if (won) {
    log(`<b>${boss.char.name}</b> foi derrotado!`);
    banner(`${boss.char.name} caiu!`, 'Vitória do time');
    await arena.kill(1); check(run);
    sfx('win');
    await Promise.all(aliveSquad().map(e => e.fighter.celebrate())); check(run);
  } else {
    sfx('lose');
    await arena.celebrate(1); check(run);
  }
  await wait(400); check(run);
  $('#end-eyebrow').textContent = won ? 'Batalha de Boss' : `${boss.char.name} levou essa`;
  const title = $('#end-title');
  title.textContent = won ? 'Vitória!' : 'Derrota';
  title.classList.toggle('lose', !won);
  const standing = aliveSquad().map(e => e.unit.char.name);
  $('#end-sub').textContent = won
    ? `${boss.char.name} caiu em ${game.turnCount} rodadas. De pé: ${standing.join(', ')}.`
    : `${boss.char.name} ficou com ${boss.hp} de ${boss.maxHp} de vida.`;
  $('#btn-rematch').disabled = false;
  $('#btn-rematch').textContent = 'Lutar de novo';
  $('#screen-end').hidden = false;
  $('#quit').hidden = true;
}

/* HUD da batalha de boss: o time à esquerda, o chefe à direita. */
function buildBossPanels() {
  const squad = $('#pp-0');
  squad.className = 'pp pp-squad';
  squad.innerHTML = '';
  for (const e of game.squad) {
    const row = e.row = document.createElement('div');
    row.className = 'sq-row';
    row.innerHTML = `
      <div class="sq-photo"><img alt="" src="${photoUrl(e.unit.char)}" style="object-position:${e.unit.char.cardPos}"></div>
      <div class="sq-info">
        <div class="sq-top"><b class="sq-name"></b><span class="sq-role"></span><span class="sq-en"></span></div>
        <div class="hpbar"><i class="hp-lag"></i><i class="hp-fill"></i><span class="hp-text"></span></div>
        <div class="statuses"></div>
      </div>`;
    squad.append(row);
  }
  buildPanel(1);
  const bossEl = $('#pp-1');
  bossEl.classList.add('pp-boss');
}

function setBar(bar, u) {
  const pct = u ? Math.max(0, u.hp / u.maxHp) * 100 : 0;
  bar.querySelector('.hp-fill').style.width = `${pct}%`;
  bar.querySelector('.hp-lag').style.width = `${pct}%`;
  bar.querySelector('.hp-text').textContent = u ? `${Math.max(0, u.hp)} / ${u.maxHp}` : '';
  bar.classList.toggle('is-mid', pct <= 50 && pct > 25);
  bar.classList.toggle('is-low', pct <= 25);
  setRage(bar, u);
}

function renderBossHUD() {
  const p = game.players[0];
  const squadEl = $('#pp-0');
  squadEl.classList.toggle('is-active', game.turn === 0 && !game.over);
  game.squad.forEach((e, i) => {
    const row = e.row;
    if (!row) return;
    squadEl.append(row); // a ordem acompanha quem é o tanque
    const u = e.unit;
    const img = row.querySelector('img');
    const src = photoUrl(u.char);
    if (img.getAttribute('src') !== src) img.src = src;
    row.classList.toggle('is-dead', e.dead);
    row.classList.toggle('is-turn', game.active === e);
    row.querySelector('.sq-name').textContent = u.char.name;
    row.querySelector('.sq-role').textContent = e.dead ? '✖ Caiu' : i === 0 ? SQUAD_ROLES[0] : SQUAD_ROLES[1];
    const en = game.active === e ? p.energy : u.energy;
    row.querySelector('.sq-en').textContent = `${en}✦`;
    setBar(row.querySelector('.hpbar'), u);
    row.querySelector('.statuses').innerHTML = statusHTML(u);
  });

  const boss = game.boss;
  const el = $('#pp-1');
  el.classList.toggle('is-active', game.turn === 1 && !game.over);
  el.querySelector('.pp-name').textContent = boss.char.name;
  const img = el.querySelector('.pp-portrait img');
  if (img.getAttribute('src') !== photoUrl(boss.char)) img.src = photoUrl(boss.char);
  img.classList.toggle('pixel', !!boss.char.pixel);
  el.querySelector('.pp-owner').textContent = game.enraged ? 'Chefe · Desperto' : 'Chefe';
  setBar(el.querySelector('.hpbar'), boss);
  const every = bossEvery();
  el.querySelector('.energy').innerHTML = Array.from({ length: every }, (_, i) => `<i class="${i < game.bossCharge ? 'on' : ''}"></i>`).join('')
    + `<b>${game.bossCharge >= every - 1 ? 'Especial na próxima!' : 'Especial'}</b>`;
  el.querySelector('.statuses').innerHTML = statusHTML(boss);
  el.querySelector('.pp-items').innerHTML = '';
  el.querySelector('.pp-deck').innerHTML = '';

  $('#turn-round').textContent = `Rodada ${Math.max(1, game.turnCount)}`;
  const who = $('#turn-who');
  if (game.turn == null) { who.textContent = game.over ? 'Fim' : 'Preparando'; who.style.color = ''; return; }
  who.textContent = game.turn === 1 ? 'Vez do chefe' : game.active ? `Vez de ${game.active.unit.char.name}` : 'Sua vez';
  who.style.color = SIDE_COLORS[game.turn];
}

/* ---------------------------------------------------------------- replay do golpe final */

let replaySkip = false;
async function replayFinalBlow({ side, targetSide, ability, targetChar, casterChar }, run) {
  replaySkip = false;
  $('#replay-title').textContent = `${casterChar.name} · ${ability.name}`;
  $('#replay').hidden = false;
  document.body.classList.add('replaying');
  try {
    await wait(500); check(run);
    await arena.placeFighter(targetSide, targetChar); check(run);
    arena.replayView(side, targetSide);
    await wait(700); check(run);
    setTimeScale(.6);
    const hits = ability.hits || 1;
    await arena.play(ability, side, targetSide, i => {
      const last = i === hits - 1;
      arena.hurt(targetSide, last && ability.ult ? 2.6 : last ? 1.8 : 1);
      if (last && !replaySkip) {
        // tempo quase parando no impacto final
        setTimeScale(.12);
        sfx('crit');
        setTimeout(() => { if (!replaySkip && run === game.run) setTimeScale(.5); }, 1700);
      }
    });
    check(run);
    await arena.kill(targetSide);
    check(run);
  } finally {
    setTimeScale(1);
    arena.replayView(null);
    $('#replay').hidden = true;
    document.body.classList.remove('replaying');
  }
}

$('#replay-skip').addEventListener('click', () => { replaySkip = true; setTimeScale(6); });

/* ---------------------------------------------------------------- CPU */

function cpuPickCard(side) {
  const p = game.players[side];
  const foe = game.players[1 - side].unit;
  const cards = p.hand.map(byId);
  if (foe) {
    const strong = cards.find(c => c.hunts?.element === foe.char.element) || cards.find(c => BEATS[c.element] === foe.char.element);
    if (strong && Math.random() < .75) return strong.id;
    const safe = cards.filter(c => BEATS[foe.char.element] !== c.element);
    if (safe.length) return safe[Math.floor(Math.random() * safe.length)].id;
  }
  return cards[Math.floor(Math.random() * cards.length)].id;
}

/* A CPU troca às vezes: em desvantagem de elemento ou quase morrendo. */
function cpuSwapChoice(side) {
  const p = game.players[side];
  const u = p.unit;
  const foe = game.players[1 - side].unit;
  if (!p.hand.length || !foe || u.hp <= 0) return null;
  const weak = BEATS[foe.char.element] === u.char.element || hunting(foe, u);
  const low = u.hp / u.maxHp < .3;
  if (!(weak && Math.random() < .35) && !(low && Math.random() < .25)) return null;
  const options = p.hand.map(byId).filter(c => (p.benched[c.id]?.hp ?? c.hp) > u.hp);
  const best = options.find(c => c.hunts?.element === foe.char.element || BEATS[c.element] === foe.char.element)
    || options.find(c => BEATS[foe.char.element] !== c.element && !(foe.char.hunts?.element === c.element));
  return best?.id || null;
}

function cpuChoose(side) {
  const p = game.players[side];
  const u = p.unit;
  const foe = game.players[1 - side].unit;
  const all = [...u.char.abilities, ...availableCombos(side)];
  const usable = all.filter(a => costOf(u, a) <= p.energy && !(a.kind === 'heal' && (u.hp >= u.maxHp || u.cauterized)) && !(a.kind === 'buff' && u.buffs >= a.max));
  const hpPct = u.hp / u.maxHp;

  const heal = usable.find(a => a.kind === 'heal');
  if (heal && hpPct < .45 && Math.random() < .85) return heal;
  if (heal?.cleanse && hpPct < .85 && (u.doom || u.poison?.stacks >= 3) && Math.random() < .6) return heal;
  const buff = usable.find(a => a.kind === 'buff');
  if (buff && hpPct > .45 && Math.random() < .4) return buff;
  const shield = usable.find(a => a.kind === 'shield');
  if (shield && !(shield.evade ? u.evade : u.shield) && hpPct < .75 && Math.random() < .4) return shield;

  const attacks = usable.filter(a => a.kind === 'attack');
  const basic = attacks.find(a => a.cost === 0) || attacks[0];
  const biggest = all.filter(a => a.kind === 'attack').sort((x, y) => y.cost - x.cost)[0];
  // às vezes guarda energia para o golpe supremo
  const bigCost = biggest ? costOf(u, biggest) : 0;
  if (biggest && p.energy < bigCost && p.energy + RULES.energyPerTurn >= bigCost && Math.random() < .35) return basic;

  const scored = attacks.map(a => {
    const per = damage(u, foe, a, { shielded: foe.shield > 0, random: false }).dmg;
    let score = per * (a.hits || 1);
    if (a.effect?.type === 'backfire') score *= 1 - a.effect.chance * 1.5;
    if (a.effect?.type === 'stun' && !foe.stun) score += a.effect.chance * 14;
    if (a.effect?.type === 'burn' && !foe.burn) score += a.effect.turns * a.effect.dmg * .8;
    if (a.effect?.type === 'drain') score += a.effect.amount * 3;
    if (a.effect?.type === 'weaken' && !foe.weakened) score += 5;
    if (a.effect?.type === 'poison') score += Math.min(a.effect.stacks, RULES.poisonMax - (foe.poison?.stacks || 0)) * RULES.poisonDmg * 2;
    if (a.effect?.type === 'banish') score += 10 + Math.min(a.effect.energy, game.players[1 - side].energy) * 2;
    if (a.effect?.type === 'doom' && !foe.doom) score += a.effect.dmg * .7;
    if (a.effect?.type === 'printer') score = foe.printer ? 2 : a.effect.turns * a.effect.dmg * .6;
    if (a.gamble) score = .15 * foe.hp + .2 * damage(u, foe, { ...a, power: a.bigPower }, { random: false }).dmg;
    if (a.selfHeal) score += Math.min(a.selfHeal, u.maxHp - u.hp) * .6;
    if (a.selfShield && !u.shield) score += 6;
    if (score >= foe.hp) score += 60 - costOf(u, a); // golpe final, de preferência barato
    return { a, score };
  }).sort((x, y) => y.score - x.score);
  if (!scored.length) return all[0];
  if (scored.length > 1 && Math.random() < .2) return scored[1].a;
  return scored[0].a;
}

/* ---------------------------------------------------------------- ligações */

document.querySelectorAll('[data-start]').forEach(b => b.addEventListener('click', () => startGame(b.dataset.start)));
$('[data-boss]').addEventListener('click', async () => {
  sfx('click');
  const run = game.run;
  const id = await pickBoss();
  if (run === game.run) startBoss(id);
});
$('#boss-back').addEventListener('click', () => { sfx('click'); showMenu(); });
$('#btn-rematch').addEventListener('click', () => {
  if (game.mode === 'boss') { startBoss(game.bossId); return; }
  if (game.mode !== 'online') { startGame(game.mode); return; }
  rematch.me = true;
  net.send({ t: 'rematch' });
  $('#btn-rematch').disabled = true;
  $('#btn-rematch').textContent = `Esperando ${game.friend}…`;
  maybeRematch();
});
$('#btn-menu').addEventListener('click', () => { sfx('click'); showMenu(); });
$('#quit').addEventListener('click', () => { sfx('click'); showMenu(); });
$('#team-back').addEventListener('click', () => { sfx('click'); showMenu(); });
$('#arena-back').addEventListener('click', () => { sfx('click'); showMenu(); });
$('#equip-back').addEventListener('click', () => { sfx('click'); showMenu(); });

/* ---------------------------------------------------------------- X1 online: sala */

let rematch = { me: false, peer: false };
let online = { friend: '', isHost: false };
const savedName = () => { try { return localStorage.getItem('duelo-nome') || ''; } catch { return ''; } };
const myName = () => {
  const name = $('#online-name').value.trim().slice(0, 20) || 'Jogador';
  try { localStorage.setItem('duelo-nome', name); } catch { /* ok */ }
  return name;
};
const onlineError = text => { $('#online-error').textContent = text; };
const setStatus = text => {
  const el = $('#online-status');
  el.innerHTML = '<span class="spinner" aria-hidden="true"></span>';
  el.append(text);
};

function showOnline(code = '') {
  unlockAudio();
  clearTimeout(demoTimer);
  $('#screen-title').hidden = true;
  $('#screen-online').hidden = false;
  $('#online-room').hidden = true;
  $('#online-choices').hidden = false;
  onlineError('');
  $('#online-name').value = savedName();
  $('#online-code').value = code;
  (savedName() ? (code ? $('#online-join') : $('#online-create')) : $('#online-name')).focus();
}

async function shareBase() {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (!local) return `${location.origin}/jogo/`;
  try {
    const info = await (await fetch('/api/info')).json();
    return info.publicUrl || info.lan[0] || `${location.origin}/jogo/`;
  } catch { return `${location.origin}/jogo/`; }
}

function maybeRematch() {
  if (online.isHost && rematch.me && rematch.peer) startOnlineAsHost();
}

function startOnlineAsHost() {
  const seed = Math.floor(Math.random() * 2 ** 32);
  // "sorteada" é resolvida aqui, para os dois receberem a mesma arena
  const choice = online.arena && online.arena !== 'random' ? online.arena : THEMES[Math.floor(Math.random() * THEMES.length)].id;
  net.send({ t: 'start', seed, arena: choice });
  $('#screen-online').hidden = true;
  startGame('online', { seed, mySide: 0, friend: online.friend, arena: choice });
}

$('#online-create').addEventListener('click', async () => {
  sfx('click');
  onlineError('');
  try { await net.create(myName()); } catch (e) { onlineError(`${e.message} O servidor do jogo está rodando?`); }
});
$('#online-join').addEventListener('click', async () => {
  sfx('click');
  const code = $('#online-code').value.trim().toUpperCase();
  if (code.length !== 4) { onlineError('O código da sala tem 4 letras.'); return; }
  onlineError('');
  try { await net.join(code, myName()); } catch (e) { onlineError(`${e.message} O servidor do jogo está rodando?`); }
});
$('#online-code').addEventListener('keydown', e => { if (e.key === 'Enter') $('#online-join').click(); });
$('#online-back').addEventListener('click', () => { sfx('click'); showMenu(); });
$('#room-copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#room-link').value); $('#room-copy').textContent = 'Copiado!'; } catch { $('#room-link').select(); }
  setTimeout(() => { $('#room-copy').textContent = 'Copiar'; }, 1500);
});

net.on('created', async ({ code }) => {
  online = { friend: '', isHost: true, arena: savedArena() };
  $('#room-arenas-wrap').hidden = false;
  renderRoomArenas();
  $('#online-choices').hidden = true;
  $('#online-room').hidden = false;
  $('#room-code').textContent = code;
  $('#room-link').closest('.share').hidden = false;
  setStatus('Esperando o amigo entrar…');
  $('#room-link').value = `${await shareBase()}?sala=${code}`;
});
net.on('joined', ({ peer }) => {
  online = { friend: peer, isHost: false };
  $('#room-arenas-wrap').hidden = true; // quem escolhe a arena é o anfitrião
  $('#online-choices').hidden = true;
  $('#online-room').hidden = false;
  $('#room-code').textContent = $('#online-code').value.trim().toUpperCase();
  $('#room-link').closest('.share').hidden = true;
  setStatus(`Conectado com ${peer}. Começando…`);
});
net.on('peer-joined', ({ peer }) => {
  online.friend = peer;
  setStatus(`${peer} entrou! Começando…`);
  sfx('summon');
  setTimeout(startOnlineAsHost, 700);
});
net.on('start', ({ seed, arena: arenaId }) => {
  $('#screen-online').hidden = true;
  startGame('online', { seed, mySide: 1, friend: online.friend, arena: arenaId });
});
net.on('rematch', () => {
  rematch.peer = true;
  if (!$('#screen-end').hidden && !rematch.me) $('#end-sub').textContent = `${online.friend} quer revanche!`;
  maybeRematch();
});
net.on('error', ({ message }) => onlineError(message));
net.on('peer-left', () => {
  if (game.mode === 'online') {
    showMenu();
    banner(`${online.friend || 'Seu amigo'} saiu`, 'X1 encerrado');
  } else if (!$('#screen-online').hidden) {
    setStatus('O amigo saiu. Esperando outro…');
  }
});
net.on('disconnected', () => {
  if (game.mode === 'online') { showMenu(); banner('Conexão perdida', 'X1 encerrado'); }
});
$('[data-online]').addEventListener('click', () => { sfx('click'); showOnline(); });

const mute = $('#mute');
const syncMute = () => {
  mute.textContent = isMuted() ? '🔇' : '🔊';
  mute.setAttribute('aria-pressed', String(isMuted()));
};
mute.addEventListener('click', () => { unlockAudio(); setMuted(!isMuted()); syncMute(); });
syncMute();

// ?debug expõe a arena no console para testar poderes isolados
if (new URLSearchParams(location.search).has('debug')) window.duelo = { arena, CHARACTERS, get game() { return game; } };

/* ---------------------------------------------------------------- qualidade gráfica */

let qualityChoice = savedChoice();
let autoLevel = guessLevel();
const qualityLevel = () => (qualityChoice === 'auto' ? autoLevel : qualityChoice);

function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.hidden = false;
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, 3300);
}

function updateQualityLabel() {
  $('#quality-label').textContent = qualityChoice === 'auto' ? `Auto · ${PRESETS[autoLevel].label}` : PRESETS[qualityChoice].label;
}

function applyQualityChoice() {
  arena.applyQuality(qualityLevel());
  arena.auto.enabled = qualityChoice === 'auto';
  arena.auto.cooldown = 4;
  updateQualityLabel();
}

// no automático, se o FPS cair, desce um nível sozinho e avisa
arena.onAutoDrop = fps => {
  if (qualityChoice !== 'auto') return;
  const i = ORDER.indexOf(autoLevel);
  if (i >= ORDER.length - 1) return;
  autoLevel = ORDER[i + 1];
  arena.applyQuality(autoLevel);
  updateQualityLabel();
  toast(`Qualidade ajustada para ${PRESETS[autoLevel].label} (${Math.round(fps)} FPS)`);
};

$('#quality').addEventListener('click', () => {
  unlockAudio();
  sfx('click');
  qualityChoice = CHOICES[(CHOICES.indexOf(qualityChoice) + 1) % CHOICES.length];
  if (qualityChoice === 'auto') autoLevel = guessLevel();
  saveChoice(qualityChoice);
  applyQualityChoice();
  toast(`Qualidade: ${qualityChoice === 'auto' ? `automática (${PRESETS[autoLevel].label})` : PRESETS[qualityChoice].label}`);
});

// F mostra/esconde o contador de FPS
addEventListener('keydown', e => {
  if (e.key.toLowerCase() !== 'f' || e.target.matches?.('input, textarea')) return;
  const el = $('#fps');
  el.hidden = !el.hidden;
  arena.fpsEl = el.hidden ? null : el;
});

/* ---------------------------------------------------------------- carregamento */

const TIPS = [
  'Dica: aperte 1, 2, 3 ou 4 para usar os poderes.',
  'Dica: só o Tuba consegue derrubar o Floquinho.',
  'Dica: o elemento certo causa 25% a mais de dano.',
  'Dica: se o jogo ficar pesado, o botão ⚙️ troca a qualidade.',
  'Dica: aperte F para ver o FPS.',
  'Dica: levar dano enche a Fúria. Cheia, o próximo ataque é crítico.',
  'Dica: veneno acumula até 5 doses. Trocar de carta limpa tudo.',
  'Dica: apareceu ⏳? Troque de carta ou se limpe antes de zerar.',
  'Dica: o gancho do Sargento Tussy desvia até de golpe supremo.',
  'Dica: a Entidade ATM rouba energia com o Fechamento de Mês.',
];

async function boot() {
  applyQualityChoice();
  arena.auto.enabled = false; // compilar shaders derruba o FPS por um instante: não conta
  $('#loading-tip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  const set = (p, text) => {
    $('#loading-fill').style.width = `${Math.round(p * 100)}%`;
    $('#loading-pct').textContent = `${Math.round(p * 100)}%`;
    if (text) $('#loading-step').textContent = text;
  };
  set(0, 'Baixando as fotos dos parças');
  let done = 0;
  await Promise.all(CHARACTERS.map(async c => {
    try {
      await arena.face(c);
      const img = new Image();
      img.src = photoUrl(c);
      await img.decode();
    } catch { console.warn(`Foto não encontrada: ${c.photo}`); }
    set(.3 * ++done / CHARACTERS.length);
  }));
  try { await document.fonts?.ready; } catch { /* ok */ }
  try {
    await arena.warmup([...CHARACTERS, ...BOSSES], (p, text) => set(.3 + p * .7, text));
  } catch (err) { console.warn('Aquecimento incompleto:', err); }
  set(1, 'Pronto!');
  showMenu();
  $('#loading').classList.add('done');
  setTimeout(() => { $('#loading').hidden = true; }, 600);
  arena.auto.cooldown = 4;
  arena.auto.enabled = qualityChoice === 'auto';

  // link de convite: ?sala=ABCD abre direto a tela de entrar na sala
  const invite = new URLSearchParams(location.search).get('sala');
  if (invite) showOnline(invite.toUpperCase().slice(0, 4));
}

boot();
