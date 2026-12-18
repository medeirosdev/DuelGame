/* ==========================================================================
   Regras, turnos, IA da CPU e interface (cartas, time, HUD, habilidades).
   ========================================================================== */

import { Arena, wait, setTimeScale, THEMES } from './arena.js';
import { CHARACTERS, BOSSES, ELEMENTS, BEATS, RULES, TEAM_SIZE, COMBOS, baseId, byId, bossById, photoUrl, artReady, customCards } from './data.js';
import { sfx, unlockAudio, soundSide, hitSound, panOf, setUnderwater, audioState, setSfxMuted, setMusicMuted, setSfxVolume, setMusicVolume, onAudioChange } from './sfx.js';
import { music } from './music.js';
import { stancesOf, stanceOf, relation, relationLabel, clash } from './stances.js';
import { ITEMS, CATEGORIES, MAX_ITEMS, itemById, aggregateMods, addMods, randomLoadout } from './items.js';
import { CARD_RULES, CARD_KINDS, RARITY, CARDS, cardById, drawCard } from './cards.js';
import { Net, seededRandom } from './net.js';
import { createDuo } from './duo.js';
import { createModes } from './modes.js';
import { createCreator, loadCustom } from './creator.js';
import { createPhoto } from './photo.js';
import { SKINS, allSkins, skinned, skinsOf, ownedSkins, wearing, wear, outfits, validOutfits, rollSkin } from './skins.js';
import { EMOTES, emoteById } from './emotes.js';
import { narrate, quiet, speak, canSpeak, isVoiceOn, setVoice } from './narrator.js';
import { popupAttack, clearPopups, screenHack, scrambleButtons, crashScreen } from './glitch.js';
import { track, award, myTitle, titleName, showHall } from './stats.js';
import { rivalry } from './rivals.js';
import { rollChest, openChest, cancelChest, collection, addCards, spendCards, TIERS } from './chest.js';
import { powerCard } from './cardart.js';
import { CHOICES, ORDER, PRESETS, savedChoice, saveChoice, guessLevel } from './quality.js';
import { tween } from './util.js';
import { breakBanner, celestialRing, onyxDomain } from './onyx.js';
import { createStory } from './story.js';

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
loadCustom();
const AUTO = new URLSearchParams(location.search).has('autoplay'); // testes: ninguém clica
const AUTO_TEAMS = (new URLSearchParams(location.search).get('teams') || '').split('|').filter(Boolean).map(t => t.split(',')); // testes: ?teams=a,b,c|d,e,f
/* A carta como este jogador a veste (variantes). */
const charOf = (p, id) => skinned(byId(id), p.outfit?.[id]);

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
    return partnerId ? [comboAbility(combo, partnerId, p)] : [];
  });
}

/* O combo vira um "poder" como os outros (dano, custo, efeitos), com vfx 'duo'. */
function comboAbility(combo, partnerId, p) {
  return {
    id: combo.id, name: combo.name, desc: combo.desc, cost: RULES.comboCost, kind: 'attack',
    power: combo.power, hits: combo.hits, effect: combo.effect, vfx: 'duo', ult: true,
    duo: combo, partner: partnerId, partnerChar: charOf(p, partnerId),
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
for (const b of BOSSES) if (b.hero) b.art = arena.portrait(b, null);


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
          ${c.skin ? `<span class="card-skin" aria-hidden="true">${c.skin.icon}</span>` : ''}
        </div>
        <p class="card-name">${c.name}</p>${rarity ? `<span class="card-legend">${rarity}</span>` : ''}
        <p class="card-title">${c.skin ? c.skin.name : c.title}</p>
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
          ${c.custom ? '<li><b>🧬 Carta criada</b> — feita neste navegador.</li>' : `<li><b>🤝 Combos com</b> ${combosOf(baseId(c)).map(k => byId(partnerOf(k, baseId(c)))?.name).join(' e ')}</li>`}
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
  if (c.skin) { card.classList.add('has-skin'); card.style.setProperty('--sk', c.skin.color); }
  if (c.custom) card.classList.add('is-custom');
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
  const big = el.querySelector('strong');
  big.textContent = ability.name;
  big.classList.toggle('is-long', ability.name.length > 26); // Gigatensco e companhia
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  sfx('cutin');
  sfx('charge');
  speak(`${unit.char.name}. ${ability.name}!`);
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
/* Tira a luta da tela, sem mexer na conexão (o 2x2 volta para a sala). */
function leaveBattle() {
  setTimeScale(1);
  cancelChest();
  duo.cleanup();
  arena.replayView(null);
  $('#replay').hidden = true;
  document.body.classList.remove('replaying');
  game.run++;
  game.mode = null;
  hideWaiting();
  arena.clear();
  arena.setMode('menu');
  arena.setTheme(THEMES[Math.floor(Math.random() * THEMES.length)].id);
  photo.close();
  creator.close();
  clearPopups();
  screenHack(null);
  story.close();
  document.querySelector('.boss-voice')?.remove();
  document.body.classList.remove('in-battle', 'boss-mode');
  document.querySelectorAll('.screen').forEach(x => { x.hidden = true; });
  for (const id of ['#hud', '#quit', '#spectator', '#roulette', '#skin-pop']) $(id).hidden = true;
  clearBottom();
  renderDeck();
  $('#log').innerHTML = '';
}

function showMenu() {
  music.play('menu');
  leaveBattle();
  duo.leaveRoom();
  modes.leaveRoom();
  if (net.connected) net.leave();
  $('#screen-title').hidden = false;
  const owned = Object.values(collection()).reduce((t, n) => t + n, 0);
  $('#album-count').textContent = owned ? `(${owned})` : '';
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
  if (AUTO) return Promise.resolve('random');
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

/* `mate` (2x2): { name, ids, onPick, onSync } mostra ao vivo o que o parceiro
   está escolhendo e conta os combos com as cartas dele. */
function pickTeam(title, subtitle, { roles = null, size = teamSize, mate = null, custom = false } = {}) {
  if (AUTO) return Promise.resolve(AUTO_TEAMS.length ? AUTO_TEAMS.shift().slice(0, size) : shuffle(PLAYABLE).slice(0, size).map(c => c.id));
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
        const theirs = !!mate?.ids.includes(s.dataset.id);
        s.classList.toggle('is-mate', theirs);
        if (theirs) s.dataset.mate = mate.name; else delete s.dataset.mate;
      }
      ok.disabled = picked.length !== size;
      const found = teamCombos([...picked, ...(mate?.ids || [])]);
      $('#team-combos').innerHTML = found.length
        ? found.map(c => `<span class="combo-chip">🤝 <b>${c.name}</b> · ${c.pair.map(id => byId(id).name).join(' + ')}</span>`).join('')
        : (picked.length ? '<span class="combo-hint">Dica: monte duplas para liberar combos (veja o verso das cartas).</span>' : '');
      ok.textContent = picked.length === size ? 'Confirmar time' : `Escolha mais ${size - picked.length}`;
    };
    for (const base of [...(custom ? customCards() : []), ...PLAYABLE]) {
      const c = skinned(base, wearing(base.id));
      const card = makeCard(c);
      const s = slot(card, { label: `Escolher ${c.name}` });
      s.dataset.id = c.id;
      const badge = document.createElement('span');
      badge.className = 'pick-badge';
      s.append(badge);
      onActivate(card, () => {
        const i = picked.indexOf(c.id);
        if (i < 0 && mate?.ids.includes(c.id)) { sfx('denied'); toast(`${mate.name} já pegou ${c.name}`); return; }
        if (i >= 0) picked.splice(i, 1);
        else if (picked.length < size) picked.push(c.id);
        else { picked.shift(); picked.push(c.id); }
        sfx('card');
        sync();
        mate?.onPick([...picked]);
      });
      card.addEventListener('pointerenter', () => sfx('hover'));
      grid.append(s);
      slots.push(s);
    }
    sync();
    if (mate) mate.onSync = sync;
    ok.onclick = () => {
      if (picked.length !== size) return;
      sfx('click');
      if (mate) mate.onSync = null;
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

/* ---- cartas na manga: cartas da coleção levadas para esta luta */

let sleevePick = []; // escolhidas na tela de itens
let reserved = [];   // confirmadas: saem da coleção quando a luta começa

function takeSleeve() {
  const ids = sleevePick;
  sleevePick = [];
  reserved.push(...ids);
  return ids;
}
function spendSleeve() { spendCards(reserved); reserved = []; }
const validSleeve = ids => (Array.isArray(ids) ? ids : []).filter(id => cardById(id)).slice(0, CARD_RULES.sleeve);

function renderSleeve() {
  const all = collection();
  for (const id of reserved) if (all[id]) all[id]--; // o outro jogador do mesmo PC já separou
  const list = CARDS.filter(c => all[c.id] > 0).sort((a, b) => Object.keys(RARITY).indexOf(b.rarity) - Object.keys(RARITY).indexOf(a.rarity));
  $('#sleeve').hidden = !list.length;
  $('#sleeve-hint').textContent = `leve até ${CARD_RULES.sleeve} da sua coleção (${sleevePick.length}/${CARD_RULES.sleeve}) · são gastas quando a luta começa`;
  const box = $('#sleeve-list');
  box.innerHTML = '';
  for (const c of list) {
    const b = document.createElement('button');
    const on = sleevePick.filter(x => x === c.id).length;
    b.type = 'button';
    b.className = `sleeve-card is-${c.rarity}${on ? ' is-on' : ''}`;
    b.style.setProperty('--k', CARD_KINDS[c.kind].color);
    b.setAttribute('aria-pressed', String(!!on));
    b.title = c.desc;
    b.innerHTML = `${powerCard(c, { count: all[c.id] })}${on ? '<small>Na manga</small>' : ''}`;
    b.onclick = () => {
      if (on) sleevePick = sleevePick.filter(x => x !== c.id);
      else if (sleevePick.length < CARD_RULES.sleeve) sleevePick.push(c.id);
      else { sfx('denied'); return; }
      sfx('card');
      renderSleeve();
    };
    box.append(b);
  }
}

/* Álbum: todas as cartas, com quantas você tem de cada. */
function showAlbum() {
  const all = collection();
  const kinds = CARDS.filter(c => all[c.id]).length;
  $('#album-sub').textContent = `${kinds} de ${CARDS.length} descobertas. Vença lutas para abrir baús; as míticas só saem deles.`;
  const order = [...CARDS].sort((a, b) => !!all[b.id] - !!all[a.id]); // as suas primeiro
  $('#album').innerHTML = order.map(c => powerCard(c, { count: all[c.id], locked: !all[c.id] })).join('');
  for (const el of $('#album').children) if (!el.classList.contains('is-locked')) attachTilt(el);
  const own = ownedSkins();
  const skins = allSkins();
  $('#album-skins-sub').textContent = `${own.length} de ${skins.length}. Saem dos baús, junto com as cartas.`;
  $('#album-skins').replaceChildren(...skins.map(x => {
    const card = makeCard(skinned(byId(x.char), x.id)), has = own.includes(x.id);
    card.classList.toggle('is-locked', !has);
    const box = document.createElement('div');
    box.className = 'album-skin';
    box.append(card);
    box.insertAdjacentHTML('beforeend', `<p>${has ? x.name : `🔒 ${x.name}`}</p>`);
    return box;
  }));
  $('#screen-title').hidden = true;
  $('#screen-album').hidden = false;
}

/* Escolha da roupa: só aparece para quem tem variante, e avisa quando falta ganhar. */
function skinRow(c) {
  const all = skinsOf(c.id), own = ownedSkins();
  if (!all.length) return '';
  const on = wearing(c.id);
  return `<div class="skin-row"><button type="button" data-skin="" aria-pressed="${!on}">👕 Normal</button>${all.map(s => `<button type="button" data-skin="${s.id}" aria-pressed="${on === s.id}" ${own.includes(s.id) ? '' : 'disabled title="Sai dos baús"'} style="--c:${s.color}">${own.includes(s.id) ? s.icon : '🔒'} ${s.name}</button>`).join('')}</div>`;
}

function equipTeam(team, eyebrow, storeKey) {
  sleevePick = [];
  if (AUTO) return Promise.resolve(Object.fromEntries(team.map(id => [id, randomLoadout()])));
  renderSleeve();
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
        ${skinRow(c)}
        <dl class="equip-stats">${stat('Vida', c.hp, m.hp || 0)}${stat('ATK', c.atk, m.atk || 0)}${stat('DEF', c.def, m.def || 0)}</dl>
        <ul class="equip-effects">
          ${c.passive ? `<li style="--cat:var(--gold)"><span>👑</span>${c.passive.desc}</li>` : ''}
          ${ids.length ? ids.map(itemById).map(i => `<li style="--cat:${CATEGORIES[i.cat].color}"><span>${i.icon}</span>${i.desc}</li>`).join('') : '<li class="empty">Nenhum item ainda. Clique nos itens ao lado para equipar.</li>'}
        </ul>`;
      $('#equip-char').querySelectorAll('.slot.is-full').forEach(b => { b.onclick = () => toggle(b.dataset.item); });
      $('#equip-char').querySelectorAll('[data-skin]').forEach(b => { b.onclick = () => { if (b.disabled) return; wear(current, b.dataset.skin || null); sfx('card'); renderChar(); }; });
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
      <span class="pp-title"></span>
      <div class="hpbar"><i class="hp-lag"></i><i class="hp-fill"></i><span class="hp-text"></span></div>
      <div class="pp-meta"><div class="energy"></div><div class="statuses"></div></div>
      <div class="pp-items"></div>
    </div>
    <div class="pp-deck"></div>`;
}

function statusHTML(u, foe = foeOf(u)) {
  if (!u) return '';
  const st = [];
  const s = stanceNow(u);
  const rel = foe ? relationLabel(s, stanceNow(foe)) : null;
  st.push(`<span class="status stance${s.special ? ' is-special' : ''}" style="--c:${s.color}" title="${s.name}: ${s.desc}${rel ? ` · ${rel.text} contra ${stanceNow(foe).name}` : ''}">${s.icon} ${s.name}</span>`);
  if (u.stun) st.push('<span class="status stun">💫 Atordoado</span>');
  if (u.frozen) st.push(`<span class="status ice" title="Perde a vez. Quem acertar quebra o gelo e causa +${Math.round((RULES.shatter - 1) * 100)}%">❄️ Congelado</span>`);
  if (u.barrier) st.push(`<span class="status shield" title="Blindagem: some antes da vida">🧱 ${u.barrier}</span>`);
  if (u.boost) st.push(`<span class="status boost" title="Power-up pronto para o próximo ataque">🃏 ${boostText(u.boost)}</span>`);
  if (u.streak > 1 && u.mods.streak) st.push(`<span class="status boost">🎰 ×${u.streak}</span>`);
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

/* O anel e a pose de cada boneco seguem a postura da carta dele. */
function syncStanceLooks() {
  const pairs = [];
  if (game.mode === 'boss') { for (const e of game.squad || []) if (!e.dead) pairs.push([e.fighter, e.unit]); pairs.push([arena.fighters[1], game.boss]); }
  else if (game.mode === 'duo') pairs.push(...(duo.stancePairs?.() || []));
  else if (game.players) for (const side of [0, 1]) pairs.push([arena.fighters[side], game.players[side]?.unit]);
  for (const [f, u] of pairs) if (f && u && f.stanceId !== u.stance) f.setStance?.(stanceNow(u), true);
}

function renderHUD() {
  renderStances();
  syncStanceLooks();
  updateMusic();
  if (game.mode === 'duo') { duo.render(); return; }
  renderDeck();
  if (game.mode === 'boss') { renderBossHUD(); return; }
  for (const side of [0, 1]) {
    const p = game.players[side];
    const el = $(`#pp-${side}`);
    const u = p.unit;
    el.classList.toggle('is-active', game.turn === side && !game.over);
    el.classList.toggle('is-empty', !u);
    el.querySelector('.pp-owner').textContent = p.name;
    el.querySelector('.pp-owner').title = titleName(p.title);
    el.querySelector('.pp-title').textContent = titleName(p.title);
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
    deck.innerHTML = Array.from({ length: p.size }, (_, i) => `<i class="${i < p.defeated ? 'used' : ''}"></i>`).join('');
    deck.title = `${p.size - p.defeated} cartas restantes`;
  }
  $('#turn-round').textContent = `Rodada ${Math.max(1, Math.ceil(game.turnCount / 2))}`;
  const who = $('#turn-who');
  if (game.turn == null) { who.textContent = 'Invocação'; who.style.color = ''; return; }
  const p = game.players[game.turn];
  who.textContent = p.isMe ? 'Sua vez' : p.name === 'CPU' ? 'Vez da CPU' : `Vez de ${p.name}`;
  who.style.color = SIDE_COLORS[game.turn];
}

/* Trilha da luta: aperta (clutch) quando um lado está na última carta. */
function updateMusic() {
  if (!game.players || game.over || game.mode === 'boss' || !document.body.classList.contains('in-battle')) return;
  const clutch = game.mode === 'duo' ? !!duo.clutch?.() : game.players.some(p => p?.unit && p.size != null && p.size - p.defeated <= 1);
  music.play(clutch ? 'clutch' : 'duel');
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
  deckPick = null;
  stancePick = null;
}

/* ---------------------------------------------------------------- escolhas do jogador */

let choose = null; // função chamada pelos atalhos de teclado

function pickCard(side, { cancelable = false } = {}) {
  const p = game.players[side];
  return new Promise(resolve => {
    const hand = $('#hand');
    hand.innerHTML = '';
    $('#abilities').innerHTML = '';
    const who = p.isMe ? '' : `${p.name}, `;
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
    const slots = p.hand.map(id => charOf(p, id)).map(c => {
      const card = makeCard(c, p.loadout[c.id]);
      const s = slot(card, { label: `Invocar ${c.name}` });
      const benched = p.benched[c.id] || p.fresh?.[c.id];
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

/* `extras` (2x2) troca o botão de trocar carta pelas ajudas da dupla;
   `canHeal` libera a cura quando um aliado precisa. */
function pickAbility(side, { extras = null, canHeal = false, only = null } = {}) {
  const p = game.players[side];
  const u = p.unit;
  return new Promise(done => {
    const box = $('#abilities');
    const resolve = value => { deckPick = null; stancePick = null; renderDeck(); renderStances(); done(value); };
    // clicar numa postura do lado esquerdo troca a postura e volta para a escolha
    stancePick = id => {
      if (!choose) return;
      choose = null;
      box.innerHTML = '';
      setPrompt('');
      resolve({ stance: id });
    };
    // clicar num power-up do canto direito também é uma escolha
    deckPick = i => {
      if (!choose) return;
      choose = null;
      sfx('card');
      box.innerHTML = '';
      setPrompt('');
      resolve({ card: i });
    };
    renderDeck();
    renderStances();
    box.innerHTML = '';
    setPrompt(game.mode === 'boss' || game.mode === 'duo' ? `${u.char.name}: escolha um poder` : p.isMe ? 'Escolha um poder' : `${p.name}: escolha um poder`);
    (only || u.char.abilities).forEach((a, i) => {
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
      const fullHp = a.kind === 'heal' && u.hp >= u.maxHp && !canHeal;
      const maxed = a.kind === 'buff' && u.buffs >= a.max;
      const barred = !allowed(side, a);
      b.disabled = cost > p.energy || (fullHp && !(a.cleanse && ailing(u))) || maxed || barred;
      if (barred) b.title = game.mod?.basicUlt ? 'Duelo de honra: só o golpe grátis e o supremo' : 'Regra da luta: só golpe supremo';
      else if (cost > p.energy) b.title = `Precisa de ${cost}✦ de energia`;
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
    for (const ca of only ? [] : availableCombos(side)) {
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
    for (const x of extras || []) {
      const b = optionButton(x);
      b.addEventListener('click', () => {
        if (!choose) return;
        choose = null;
        sfx('click');
        box.innerHTML = '';
        setPrompt('');
        resolve(x.value);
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
    if (game.mode === 'boss' || extras) sw.hidden = true; // na batalha de boss o time inteiro já está em campo
    sw.addEventListener('click', () => {
      if (!choose) return;
      choose = null;
      sfx('click');
      box.innerHTML = '';
      setPrompt('');
      resolve({ swap: true });
    });
    box.append(sw);
    if (game.box) {
      const b = optionButton({ tag: 'Caixa misteriosa', name: '🎁 Quebrar a caixa', cost: 'turno', desc: 'Pode ter cura, energia, escudo, cartas… ou uma bomba. Conta como golpe grátis (+1✦).', cls: 'is-box', color: '#b18cff' });
      b.addEventListener('click', () => {
        if (!choose) return;
        choose = null;
        sfx('click');
        box.innerHTML = '';
        setPrompt('');
        resolve({ box: true });
      });
      box.append(b);
    }
    if (game.hack?.shuffle) scrambleButtons(box);
    choose = i => { const b = box.querySelectorAll('.ability:not([hidden])')[i]; if (b && !b.disabled) b.click(); };
  });
}

/* Botão de ação avulso, com a mesma cara dos poderes. */
function optionButton({ tag, name, desc, cost, disabled, title, cls = '', color = 'var(--violet)' }) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `ability ${cls}`;
  b.style.setProperty('--c', color);
  b.innerHTML = `
    <span class="ability-tag">${tag}</span>
    <span class="ability-head"><span class="ability-name">${name}</span>${typeof cost === 'number' ? costHTML(cost) : cost ? `<span class="cost free">${cost}</span>` : ''}</span>
    <span class="ability-desc">${desc}</span>`;
  b.disabled = !!disabled;
  if (title) b.title = title;
  b.addEventListener('pointerenter', () => { if (!b.disabled) sfx('hover'); });
  return b;
}

addEventListener('keydown', e => {
  const n = Number(e.key);
  if (choose && n >= 1 && n <= 9 && !e.target.matches?.('input')) choose(n - 1);
});

/* ---------------------------------------------------------------- regras */

/* `tune`: ajuste de um lado só (bênçãos da Torre, inimigo mais forte): { mods, hp }. */
function makeUnit(c, items = [], tune = null) {
  const mods = aggregateMods(items), mad = game.mod || {};
  if (c.passive) addMods(mods, c.passive.mods);
  addMods(mods, mad.mods);
  addMods(mods, tune?.mods);
  const hp = Math.max(10, Math.round((c.hp + (mods.hp || 0)) * (mad.hp ?? 1) * (tune?.hp ?? 1)));
  return {
    char: c, items, mods, hp, maxHp: hp, atk: c.atk + (mods.atk || 0), def: c.def + (mods.def || 0),
    stun: 0, burn: 0, burnDmg: 0, shield: 0, cauterized: 0, swapPenalty: 0, firstStrike: !!mods.firstStrike, lifeUsed: false,
    size: mad.size ?? 1, shrunk: 0, grown: 0, buffs: 0,
    evade: 0, rage: 0, poison: null, doom: null, history: [],
    frozen: 0, barrier: mods.barrier || 0, boost: null, again: false, streak: 0, airbagUsed: false, bracing: 0,
    squad: null, dealt: 0, healed: 0,
    // postura (stances.js): começa no Equilibrado
    stance: 'bal', stanceTurns: 0, stanceSwaps: 0, stanceCool: {}, hitEnergy: 0, blocked: false, firstHitUsed: false,
    stackAtk: 0, ultStack: 0, focusReady: true,
  };
}

/* ---------------------------------------------------------------- posturas */

const stanceNow = u => stanceOf(u.char, u.stance);

/* Quem está do outro lado de uma carta agora (para a roda de posturas). */
function foeOf(u) {
  if (!u || !game.players) return null;
  if (game.mode === 'boss') return u === game.boss ? game.players[0]?.unit : game.boss;
  if (game.mode === 'duo') return null;
  const side = game.players.findIndex(p => p?.unit === u);
  return side < 0 ? null : game.players[1 - side]?.unit;
}

/* De onde sai a energia de uma carta (no time do chefe e no 2x2 cada carta tem a sua). */
function energyHolder(side, u) {
  if (game.mode === 'duo') return u;
  if (game.mode === 'boss' && side === 0) return game.active?.unit === u ? game.players[0] : u;
  return game.players[side];
}
function giveEnergy(side, u, n, tag = '') {
  const h = energyHolder(side, u);
  if (!h || n <= 0 || u.char.boss) return 0;
  const add = Math.min(n, RULES.maxEnergy - (h.energy || 0));
  if (add <= 0) return 0;
  h.energy = (h.energy || 0) + add;
  arena.popText(side, `+${add}✦ ${tag}`.trim(), 'info');
  return add;
}
function takeEnergy(side, u, n) {
  const h = energyHolder(side, u);
  if (!h) return 0;
  const got = u.char.boss ? n : Math.min(n, h.energy || 0);
  if (!u.char.boss) h.energy -= got;
  return got;
}

/* Depois de um golpe que acertou: reflexão, energia, contra-golpe e afins. */
function stanceAfterHit(side, att, foeSide, def, dealt, a) {
  if (side === foeSide || !att || !def) return;
  const sa = stanceNow(att), sd = stanceNow(def), cl = clash(sa, sd);
  def.firstHitUsed = true;
  const refl = (sd.reflect || 0) * cl.reflect;
  if (refl > 0 && dealt > 0 && att.hp > 0) {
    const back = hurtUnit(side, att, Math.max(1, Math.round(dealt * refl)));
    if (back > 0) { arena.popText(side, `-${back} 🪞`, 'warn'); sfx('reflectHit', null, { pan: panOf(side) }); }
    if (cl.reflectEnergy) giveEnergy(foeSide, def, cl.reflectEnergy, '🪞');
  }
  if (sd.energyOnHit && !cl.noHitEnergy && def.hitEnergy < (sd.hitCap || 2) && def.hp > 0) { def.hitEnergy++; giveEnergy(foeSide, def, sd.energyOnHit); }
  if (sd.blockEnergy && dealt >= sd.blockEnergy && !def.blocked && def.hp > 0) { def.blocked = true; giveEnergy(foeSide, def, 1, '🛡️'); }
  if (sd.counter && att.hp > 0 && def.hp > 0) {
    const c = hurtUnit(side, att, sd.counter.dmg);
    if (c > 0) arena.popText(side, `-${c} ${sd.icon}`, 'warn');
    if (!att.mods.stunImmune && !att.stun && rng() < sd.counter.stun) { att.stun = 1; arena.fighters[side]?.setStunned(true); arena.popText(side, 'Atordoado!', 'warn'); }
  }
  if (sd.drainPaid && a?.cost > 0 && takeEnergy(side, att, 1)) giveEnergy(foeSide, def, 1, sd.icon);
  if (sa.drain && rng() < sa.drain && takeEnergy(foeSide, def, 1)) giveEnergy(side, att, 1, sa.icon);
  if (sa.lifesteal && dealt > 0 && att.hp > 0) healUnit(side, att, dealt * sa.lifesteal);
  if (sa.stackAtk) att.stackAtk += sa.stackAtk;
  if (sa.rageHit) addRage(side, att, sa.rageHit);
  if (sa.blockHeal && def.hp > 0) def.cauterized = Math.max(def.cauterized, 1);
}

/* Início da vez: energia, cura e recarga das posturas. */
function stanceUpkeep(side, u, before) {
  const s = stanceNow(u);
  u.hitEnergy = 0; u.blocked = false; u.firstHitUsed = false; u.stanceSwaps = 0;
  u.focusReady = !u.stun && !u.frozen;
  u.stanceTurns++;
  for (const k of Object.keys(u.stanceCool)) if (u.stanceCool[k] > 0) u.stanceCool[k]--;
  if (s.energyTurn) giveEnergy(side, u, s.energyTurn, s.icon);
  if (s.energyEvery && u.stanceTurns % s.energyEvery === 0) giveEnergy(side, u, 1, s.icon);
  if (s.regen && u.hp < u.maxHp && !u.cauterized && !s.noHeal) healUnit(side, u, s.regen);
  if (s.cleanse) {
    if (u.burn > 0 && --u.burn === 0 && arena.fighters[side]) arena.fighters[side].burning = false;
    if (u.poison && --u.poison.turns <= 0) { u.poison = null; if (arena.fighters[side]) arena.fighters[side].poisoned = false; }
  }
  if (s.rewind && before != null && before - u.hp > 35) {
    const h = healUnit(side, u, (before - u.hp) * .3);
    if (h) log(`<b>${u.char.name}</b> voltou o relógio e recuperou ${h} de vida.`);
  }
  if (s.ultStack) u.ultStack += s.ultStack;
}

/* Troca de postura: a primeira do turno é de graça, a segunda custa 1✦. */
function stanceCost(u) { return u.stanceSwaps === 0 ? 0 : u.stanceSwaps === 1 ? 1 : null; }
function canStance(side, u, s) {
  if (!u || !s || s.id === u.stance || u.stanceCool[s.id] > 0) return false;
  const cost = stanceCost(u);
  return cost != null && (energyHolder(side, u)?.energy ?? 0) >= cost;
}

async function setStance(side, u, id, run, { quiet: silent = false } = {}) {
  const s = stancesOf(u.char).find(x => x.id === id);
  if (!canStance(side, u, s)) throw new Error(`Postura inválida: ${id}`);
  const prev = stanceNow(u), foe = foeOf(u);
  const cost = stanceCost(u);
  if (cost) energyHolder(side, u).energy -= cost;
  if (prev.special && prev.cooldown) u.stanceCool[prev.id] = prev.cooldown;
  if (prev.stackAtk) u.stackAtk = 0;
  if (prev.ultStack) u.ultStack = 0;
  u.stance = s.id;
  u.stanceTurns = 0;
  u.stanceSwaps++;
  u.focusReady = true;
  if (s.doomStretch && foe?.doom) { foe.doom.turns++; arena.popText(1 - side, '⏳ +1', 'warn'); }
  arena.fighters[side]?.setStance?.(s);
  sfx(s.sound, null, { pan: panOf(side) });
  arena.popText(side, `${s.icon} ${s.name}`, s.special ? 'super' : 'info');
  if (foe) {
    const fs = stanceNow(foe);
    if (relation(s, fs).k === 'win' && relation(prev, fs).k === 'lose') { sfx('stanceBreak', null, { pan: panOf(side) }); arena.popText(side, 'Virou a roda!', 'crit'); }
  }
  log(`<b>${u.char.name}</b> entrou na postura ${s.icon} <b>${s.name}</b>${cost ? ` (−${cost}✦)` : ''}.`);
  if (u.char.boss && !silent) banner(`${u.char.name} assumiu ${s.name}!`, `${s.icon} ${s.desc}`);
  renderHUD();
  renderStances();
  await wait(silent ? 200 : 380); check(run);
}

/* CPU e chefes: trocam para quem vence a postura do rival (às vezes). */
const COUNTER = { atk: 'ref', def: 'atk', ref: 'def', bal: 'atk' };
function cpuStance(side, u = game.players[side]?.unit, foe = foeOf(u)) {
  if (!u) return null;
  // Math.random de propósito: a escolha da IA não pode gastar o sorteio sincronizado da rede
  const R = Math.random;
  const list = stancesOf(u.char).filter(s => canStance(side, u, s) && stanceCost(u) === 0);
  if (!list.length) return null;
  const mine = stanceNow(u);
  const pickType = type => {
    const opts = list.filter(s => s.type === type);
    const special = opts.find(s => s.special);
    return special && R() < .55 ? special : opts.find(s => !s.special) || special;
  };
  if (foe) {
    const fs = stanceNow(foe), r = relation(mine, fs);
    if (r.k === 'lose' && R() < .7) return pickType(COUNTER[fs.type])?.id ?? null;
    if (r.k === 'neutral' && R() < .3) return pickType(COUNTER[fs.type])?.id ?? null;
  }
  if (u.hp / u.maxHp < .3 && mine.type !== 'def' && R() < .4) return pickType('def')?.id ?? null;
  const special = list.find(s => s.special);
  if (special && !mine.special && R() < .25) return special.id;
  return null;
}

/* Painel de posturas do lado esquerdo. */
let stancePick = null; // função chamada ao clicar numa postura (só durante a escolha)
function stanceViewer() {
  if (!game.players || game.over) return null;
  if (game.mode === 'boss') return game.active ? { side: 0, u: game.active.unit } : null;
  if (game.mode === 'duo') return duo.stanceViewer?.() ?? null;
  const tp = game.turn != null ? game.players[game.turn] : null;
  const side = tp && !tp.isCPU && !tp.isRemote ? game.turn : game.mySide ?? 0; // no Mesmo PC, quem está jogando
  const u = game.players[side]?.unit;
  return u ? { side, u } : null;
}
/* Roda de posturas: um círculo em SVG, uma fatia por postura. O centro mostra a
   postura atual (ou a que está sob o mouse) e a borda de cada fatia diz se ela
   ganha (verde), perde (vermelho) ou empata (cinza) com a postura do rival. */
const ST_TYPE = { atk: 'Ataque', def: 'Defesa', ref: 'Reflexão', bal: 'Equilibrado' };
function slicePath(c, R, r, a0, a1) {
  const p = (rad, a) => `${(c + Math.cos(a) * rad).toFixed(2)} ${(c + Math.sin(a) * rad).toFixed(2)}`;
  const big = a1 - a0 > Math.PI ? 1 : 0;
  return `M${p(R, a0)}A${R} ${R} 0 ${big} 1 ${p(R, a1)}L${p(r, a1)}A${r} ${r} 0 ${big} 0 ${p(r, a0)}Z`;
}

function renderStances() {
  const box = $('#stances');
  if (!box) return;
  const v = document.body.classList.contains('in-battle') ? stanceViewer() : null;
  box.hidden = !v;
  document.body.classList.toggle('has-stances', !!v);
  if (!v) { box.innerHTML = ''; box.dataset.key = ''; return; }
  const { side, u } = v, foe = game.mode === 'duo' ? duo.stanceFoe?.(u) : foeOf(u);
  const cost = stanceCost(u), now = stanceNow(u);
  const key = JSON.stringify([u.char.id, u.stance, cost, !!stancePick, foe?.stance, u.stanceCool, energyHolder(side, u)?.energy]);
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  const list = stancesOf(u.char), n = list.length;
  const foeSt = foe ? stanceNow(foe) : null;
  const C = 110, R = 104, r = 46, RIM = 7, gap = .028;
  const info = list.map((s, i) => {
    const a0 = -Math.PI / 2 + i * 2 * Math.PI / n + gap, a1 = -Math.PI / 2 + (i + 1) * 2 * Math.PI / n - gap, mid = (a0 + a1) / 2;
    const cool = u.stanceCool[s.id];
    const price = s.id === now.id ? 'atual' : cool ? `⏳ ${cool}` : cost == null ? '—' : cost ? `${cost}✦` : 'grátis';
    const rel = foeSt ? relationLabel(s, foeSt) : null;
    const can = !!stancePick && s.id !== now.id && canStance(side, u, s);
    return { s, i, a0, a1, mid, price, rel, can };
  });
  const ir = (R + r) / 2 + 4;
  const turned = box.dataset.st && box.dataset.st !== `${u.char.id}:${now.id}` && box.dataset.st.startsWith(`${u.char.id}:`);
  box.dataset.st = `${u.char.id}:${now.id}`;
  box.className = `stances${stancePick ? '' : ' is-idle'}${turned ? ' is-turning' : ''}`;
  box.innerHTML = `
    <svg class="st-wheel" viewBox="0 0 220 220" role="group" aria-label="Escolher postura">
      <defs>
        ${info.map(({ s, i }) => `<radialGradient id="stg${i}" cx="${C}" cy="${C}" r="${R}" gradientUnits="userSpaceOnUse">
          <stop offset=".42" stop-color="${s.color}" stop-opacity=".1"/><stop offset=".8" stop-color="${s.color}" stop-opacity=".42"/><stop offset="1" stop-color="${s.color}" stop-opacity=".78"/></radialGradient>`).join('')}
        <radialGradient id="st-hubg" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="#3a2660"/><stop offset="1" stop-color="#120a22"/></radialGradient>
      </defs>
      <circle class="st-back" cx="${C}" cy="${C}" r="${R + 4}"/>
      <circle class="st-orbit" cx="${C}" cy="${C}" r="${R + 2.5}"/>
      ${info.map(({ s, i, a0, a1, mid, price, rel, can }) => {
        const dx = Math.cos(mid) * 6, dy = Math.sin(mid) * 6;
        const ix = C + Math.cos(mid) * ir, iy = C + Math.sin(mid) * ir;
        return `<g class="st-slice${s.special ? ' is-special' : ''}${s.id === now.id ? ' is-on' : ''}${can ? ' can' : ''}" data-i="${i}" style="--c:${s.color};--dx:${dx.toFixed(1)}px;--dy:${dy.toFixed(1)}px" ${can ? 'tabindex="0" role="button"' : 'aria-disabled="true"'} aria-label="${s.name}, ${price}">
          <path class="st-fill" d="${slicePath(C, R, r, a0, a1)}" fill="url(#stg${i})"/>
          <path class="st-edge" d="${slicePath(C, R, r, a0, a1)}"/>
          ${rel ? `<path class="st-rim ${rel.cls}" d="${slicePath(C, R, R - RIM, a0 + .03, a1 - .03)}"/>` : ''}
          ${s.special ? `<path class="st-gild" d="${slicePath(C, R - RIM - 2, R - RIM - 3.6, a0 + .05, a1 - .05)}"/>` : ''}
          <text class="st-ico" x="${ix.toFixed(1)}" y="${(iy - 2).toFixed(1)}">${s.icon}</text>
          <text class="st-price" x="${ix.toFixed(1)}" y="${(iy + 15).toFixed(1)}">${price}</text>
        </g>`;
      }).join('')}
      <circle class="st-hub" cx="${C}" cy="${C}" r="${r - 4}" fill="url(#st-hubg)"/>
      <circle class="st-hub-ring" cx="${C}" cy="${C}" r="${r - 4}" style="--c:${now.color}"/>
    </svg>
    <div class="st-center"></div>
    <div class="st-tip" hidden></div>`;
  const center = box.querySelector('.st-center'), tip = box.querySelector('.st-tip');
  const showCenter = s => {
    const rel = foeSt ? relationLabel(s, foeSt) : null;
    center.style.setProperty('--c', s.color);
    center.innerHTML = `<small>${s === now ? 'Postura' : s.special ? 'Especial' : ST_TYPE[s.type]}</small><span class="st-big">${s.icon}</span><b>${s.name}</b>${rel ? `<i class="${rel.cls}">${rel.text.replace(/^\S+\s/, '')}</i>` : ''}`;
  };
  showCenter(now);
  const showTip = d => {
    if (!d) { tip.hidden = true; showCenter(now); return; }
    const { s, rel, price, can } = d;
    showCenter(s);
    tip.style.setProperty('--c', s.color);
    tip.innerHTML = `<b>${s.icon} ${s.name}</b>${s.special ? ` <em>especial · conta como ${ST_TYPE[s.type]}</em>` : ''}<p>${s.desc}</p>
      ${rel ? `<p><strong class="${rel.cls}">${rel.text}</strong> contra ${foeSt.icon} ${foeSt.name}</p>` : ''}
      <span class="st-tip-cost">${s.id === now.id ? 'Postura atual' : can ? `Trocar: ${price}` : stancePick ? (u.stanceCool[s.id] ? `Recarga: ${u.stanceCool[s.id]} ${u.stanceCool[s.id] > 1 ? 'turnos' : 'turno'}` : 'Sem energia para trocar') : 'Troque na sua vez'}</span>`;
    tip.hidden = false;
  };
  box.querySelectorAll('.st-slice').forEach(g => {
    const d = info[+g.dataset.i];
    g.addEventListener('pointerenter', () => { showTip(d); if (d.can) sfx('hover'); });
    g.addEventListener('pointerleave', () => showTip(null));
    g.addEventListener('focus', () => showTip(d));
    g.addEventListener('blur', () => showTip(null));
    const pickIt = () => { if (d.can) stancePick?.(d.s.id); };
    g.addEventListener('click', pickIt);
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickIt(); } });
  });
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
  addRage(side, u, (dealt / u.maxHp) * RULES.rageGain * (1 + (u.mods.rage || 0)));
}

function addRage(side, u, amount) {
  if (u.char.boss || u.rage >= 100) return;
  u.rage = Math.min(100, u.rage + amount);
  if (u.rage < 100) return;
  arena.fighters[side]?.setFury(true);
  sfx('furyFull');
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
  const hook = u.char.id === 'tussy';
  arena.popText(side, hook ? 'Desviou no gancho! 🪝' : 'Não encostou! ♾️', 'super');
  log(hook ? `<b>${u.char.name}</b> se pendurou no gancho e desviou do ataque!` : `O golpe nunca chegou em <b>${u.char.name}</b>: sempre sobrou um pedacinho de espaço.`);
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

/* ---- gelo, blindagem, auras e contra-ataque */

/* Soma de uma aura (Megafone, Guarda-Chuva…) de quem está em campo no time. */
function aura(u, key) {
  const team = u.squad ? u.squad.filter(e => !e.dead && e.unit.hp > 0).map(e => e.unit) : [u];
  return Math.min(.3, team.reduce((t, x) => t + (x.mods[key] || 0), 0));
}

/* Roda fn para cada um do time em campo, com ele em foco (textos e efeitos). */
function eachInField(side, u, fn) {
  if (!u.squad) { fn(u); return; }
  const me = u.squad.find(e => e.unit === u);
  for (const e of u.squad) {
    if (e.dead || e.unit.hp <= 0) continue;
    focusOn(side, e);
    fn(e.unit, e);
  }
  if (me) focusOn(side, me);
}

function freezeUnit(side, u) {
  if (u.mods.stunImmune) { arena.popText(side, 'Imune! 🧬', 'info'); return; }
  if (u.frozen) return;
  u.frozen = 1;
  arena.fighters[side]?.setFrozen(true);
  arena.popText(side, 'Congelou! ❄️', 'warn');
  log(`<b>${u.char.name}</b> congelou: perde a vez, mas quem acertar quebra o gelo e causa mais dano.`);
}

function thaw(side, u) {
  if (!u.frozen) return;
  u.frozen = 0;
  arena.fighters[side]?.setFrozen(false);
}

/* Airbag de Bolso: uma vez por luta, quando a vida fica baixa. */
function popAirbag(side, u) {
  if (!u.mods.airbag || u.airbagUsed || u.hp <= 0 || u.hp / u.maxHp >= .3) return;
  u.airbagUsed = true;
  healUnit(side, u, 20);
  u.shield = 2;
  arena.fighters[side]?.setShield(true);
  sfx('boing');
  arena.popText(side, 'Airbag! 🎈', 'super');
  log(`O airbag de <b>${u.char.name}</b> disparou: +20 de vida e escudo.`);
}

/* Raquete: quem levou o golpe corre lá e devolve. */
async function counterAttack(side, u, foeSide, foe, run) {
  arena.popText(side, 'Contra-ataque! 🏸', 'super');
  log(`<b>${u.char.name}</b> revidou em cima de <b>${foe.char.name}</b>!`);
  const a = { id: 'contra', name: 'Contra-ataque', cost: 1, kind: 'attack', power: RULES.counterPower, vfx: 'punch' };
  game.focusBonus = 0;
  await arena.play(a, side, foeSide, () => {
    if (run !== game.run || foe.hp <= 0) return;
    const r = damage(u, foe, a, { shielded: foe.shield > 0 });
    if (r.dodged) { arena.popText(foeSide, 'Esquivou! 👟', 'info'); return; }
    const dealt = hurtUnit(foeSide, foe, r.dmg);
    u.dealt += dealt;
    arena.popText(foeSide, `-${r.dmg}`, r.crit ? 'crit' : '');
    arena.hurt(foeSide, 1);
    sfx('hit');
    thaw(foeSide, foe);
    renderHUD();
  });
  check(run);
  if (foe.hp <= 0) game.finalBlow = { side, targetSide: foeSide, ability: a, targetChar: foe.char, casterChar: u.char };
  await wait(250); check(run);
}

/* ---- cartas de power-up */

const boostText = b => [
  b.dmg && `+${Math.round(b.dmg * 100)}%`, b.flat && `+${b.flat}`, b.crit && (b.crit >= 1 ? 'crítico' : `crít. +${Math.round(b.crit * 100)}%`),
  b.pierce && 'perfura', b.lifesteal && 'vampiro', b.on && 'efeito',
].filter(Boolean).join(' ');

const newDeck = () => ({ cards: [], played: 0 });

function deal(deck, n = 1) {
  for (let i = 0; i < n && deck.cards.length < CARD_RULES.max; i++) deck.cards.push(drawCard(rng));
}

/* De quem é a mão de cartas mostrada no canto direito. */
function myDeck() {
  if (game.mode === 'duo') return duo.myDeck();
  if (!game.players) return null;
  if (game.mode === 'boss') return game.players[0].deck;
  const here = p => p && !p.isCPU && !p.isRemote; // alguém neste PC joga por ele
  const me = game.players.find(p => p.isMe) || [game.players[game.turn ?? 0], ...game.players].find(here);
  return me?.deck ?? null;
}

let deckPick = null; // resolve a escolha quando clicam num power-up

function powerCardHTML(card) {
  return `${powerCard(card)}<span class="pu-info">${powerCard(card)}</span>`; // miniatura na mão e a carta grande ao lado
}

function renderDeck() {
  const box = $('#deck');
  const deck = game.over ? null : myDeck();
  box.hidden = !deck;
  if (!deck) return;
  const open = !!deckPick && deck.played < CARD_RULES.perTurn;
  const key = `${deck.cards.join()}|${open}|${deck.played}|${!!deckPick}`;
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.classList.toggle('is-open', open);
  $('#deck-count').textContent = deckPick ? (open ? `Jogue até ${CARD_RULES.perTurn - deck.played}` : 'Limite da vez') : `${deck.cards.length}/${CARD_RULES.max}`;
  const list = $('#deck-cards');
  const old = new Map([...list.children].map(el => [el.dataset.slot, el]));
  list.innerHTML = '';
  deck.cards.forEach((id, i) => {
    const card = cardById(id);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `pu is-${card.rarity}`;
    b.dataset.slot = `${i}:${id}`;
    b.dataset.id = id;
    if (old.has(b.dataset.slot)) b.style.animation = 'none';
    b.style.setProperty('--k', CARD_KINDS[card.kind].color);
    b.setAttribute('aria-label', `${card.name}: ${card.desc}`);
    b.setAttribute('aria-disabled', String(!open));
    b.innerHTML = powerCardHTML(card);
    b.addEventListener('pointerenter', () => sfx('hover'));
    b.addEventListener('click', e => {
      // no toque não existe passar o mouse: o 1º toque mostra a carta, o 2º joga
      if (e.pointerType === 'touch' && !b.classList.contains('is-peek')) {
        for (const o of list.children) o.classList.toggle('is-peek', o === b);
        sfx('hover');
        return;
      }
      if (open && deckPick) deckPick(i); else sfx('denied');
    });
    list.append(b);
  });
}

/* Mostra a carta jogada no meio da tela, para todo mundo ler. */
async function showPowerCard(card, who, side) {
  const el = document.createElement('div');
  el.className = `pu-reveal is-${card.rarity}${side ? ' from-right' : ''}`;
  el.style.setProperty('--k', CARD_KINDS[card.kind].color);
  el.innerHTML = `${powerCard(card)}<small class="pu-who">${who} jogou</small>`;
  document.body.append(el);
  sfx(card.rarity === 'lendaria' || card.rarity === 'epica' ? 'summon' : 'card');
  await wait(card.rarity === 'lendaria' ? 1300 : 950);
  el.classList.add('is-out');
  setTimeout(() => el.remove(), 350);
}

/* Efeitos ruins de cartas (e os extras de um ataque turbinado) no alvo em foco. */
function afflict(side, u, fx) {
  const f = arena.fighters[side];
  if (fx.dmg) {
    const dealt = hurtUnit(side, u, Math.min(fx.dmg, u.hp + u.barrier - 1)); // carta não derruba ninguém
    arena.popText(side, `-${dealt || fx.dmg}`);
    arena.hurt(side, .8);
    sfx('hit');
  }
  if (fx.sap) {
    const p = game.players[side], lost = Math.min(p.energy, fx.sap);
    p.energy -= lost;
    if (lost) arena.popText(side, `−${lost}✦`, 'warn');
  }
  if (fx.weaken) { u.weakened = Math.max(u.weakened || 0, fx.weaken); arena.popText(side, `−${Math.round(fx.weaken * 100)}% no próximo golpe`, 'warn'); }
  if (fx.poison) addPoison(side, u, fx.poison);
  if (fx.burn) {
    if (u.mods.burnImmune) arena.popText(side, 'Imune! 🧯', 'info');
    else {
      u.burn = Math.max(u.burn, fx.burn.turns); u.burnDmg = Math.max(u.burnDmg, fx.burn.dmg);
      if (f) f.burning = true;
      arena.popText(side, 'Queimando!', 'warn');
    }
  }
  if (fx.doom && (!u.doom || fx.doom.dmg >= u.doom.dmg)) { u.doom = { ...fx.doom }; arena.popText(side, `⏳ ${fx.doom.turns} turnos`, 'warn'); }
  const luck = u.char.boss ? .5 : 1;
  if (fx.stun) {
    const ok = rng() < fx.stun * luck;
    if (u.mods.stunImmune) arena.popText(side, 'Imune! 🧬', 'info');
    else if (!ok) arena.popText(side, 'Escapou!', 'info');
    else {
      u.stun = 1;
      f?.setStunned(true);
      sfx('stun');
      arena.popText(side, 'Atordoado!', 'warn');
      log(`<b>${u.char.name}</b> ficou atordoado!`);
    }
  }
  if (fx.chill) {
    if (rng() < fx.chill * luck) freezeUnit(side, u); else arena.popText(side, 'Não congelou', 'info');
  }
}

/* Efeito de uma carta em quem está em foco nesse lado. */
function applyCard(side, u, fx) {
  const p = game.players[side];
  if (fx.boost) {
    const b = fx.boost, old = u.boost || {};
    // duas cartas no mesmo golpe somam
    u.boost = { ...old };
    for (const k of ['dmg', 'flat', 'crit', 'pierce', 'lifesteal']) if (b[k]) u.boost[k] = (old[k] || 0) + b[k];
    if (b.on) u.boost.on = { ...old.on, ...b.on };
    arena.popText(side, `🃏 ${boostText(b)}`, 'super');
    sfx('charge');
  }
  if (fx.again) { u.again = true; arena.popText(side, 'Vai agir de novo ⏩', 'super'); }
  if (fx.cleanse) cleanse(side, u);
  if (fx.heal || fx.healPct) {
    const h = healUnit(side, u, (fx.heal || 0) + (fx.healPct || 0) * u.maxHp);
    if (h) { sfx('heal'); const f = arena.fighters[side]; if (f) arena.playHeal(f, ['+', '🃏']); }
  }
  if (fx.shield) { u.shield = 2; arena.fighters[side]?.setShield(true); arena.popText(side, 'Escudo!', 'info'); sfx('shield'); }
  if (fx.barrier) { u.barrier += fx.barrier; arena.popText(side, `+${fx.barrier} 🧱`, 'info'); sfx('shield'); }
  if (fx.evade) { u.evade = 2; arena.popText(side, 'Vai desviar! 🫥', 'info'); }
  if (fx.energy) { p.energy = Math.min(RULES.maxEnergy, p.energy + fx.energy); arena.popText(side, `+${fx.energy}✦`, 'info'); }
  if (fx.atk) { u.atk += fx.atk; arena.popText(side, `+${fx.atk} ATK`, 'super'); }
  if (fx.def) { u.def += fx.def; arena.popText(side, `+${fx.def} DEF`, 'info'); }
  if (fx.rage) addRage(side, u, fx.rage);
  if (fx.selfDmg) {
    const dealt = hurtUnit(side, u, Math.min(fx.selfDmg, u.hp + u.barrier - 1));
    arena.popText(side, `-${dealt}`);
    arena.hurt(side, .5);
  }
}

/* Joga a carta `i` de um baralho. Quem recebe já está em foco nos dois lados
   (no 2x2, duo.js escolhe antes). Não gasta a vez. */
async function playPowerCard(side, deck, i, run, { who = game.players[side].name, foeDeck = game.players[1 - side].deck } = {}) {
  const card = cardById(deck.cards[i]);
  if (!card || deck.played >= CARD_RULES.perTurn) throw new Error('Carta inválida.');
  deck.cards.splice(i, 1);
  deck.played++;
  renderHUD();
  log(`<b>${who}</b> jogou ${card.icon} <b>${card.name}</b>.`);
  await showPowerCard(card, who, side); check(run);
  if (card.kind === 'cura' && game.players[side].isMe) game.healCards = (game.healCards || 0) + 1;
  const { fx } = card, u = game.players[side].unit, foeSide = 1 - side, foe = game.players[foeSide].unit;
  const color = CARD_KINDS[card.kind].color;
  const at = arena.fighters[card.target === 'foe' ? foeSide : side];
  if (at) {
    arena.particles.burst(at.chest(), 90, { speed: 5, colors: [color, '#ffffff'], size: .13, life: .8, drag: 2.2 });
    arena.shockwave(at.feet(), color, 3.2);
  }
  if (card.target === 'team') eachInField(side, u, x => applyCard(side, x, fx));
  else if (card.target === 'foe') {
    if (fx.foe) afflict(foeSide, foe, fx.foe);
    if (fx.drain) {
      const me = game.players[side], them = game.players[foeSide];
      const taken = foe.char.boss ? fx.drain : Math.min(them.energy, fx.drain);
      if (!foe.char.boss) them.energy -= taken;
      me.energy = Math.min(RULES.maxEnergy, me.energy + taken);
      arena.popText(foeSide, `−${taken}✦`, 'warn');
      arena.popText(side, `+${taken}✦`, 'info');
    }
    if (fx.steal) {
      if (foeDeck?.cards.length) {
        const [taken] = foeDeck.cards.splice(Math.floor(rng() * foeDeck.cards.length), 1);
        deck.cards.push(taken);
        log(`<b>${who}</b> levou ${cardById(taken).icon} <b>${cardById(taken).name}</b>.`);
      } else deal(deck, 1); // não tinha o que roubar: compra uma
    }
  } else applyCard(side, u, fx);
  if (fx.redraw) { const n = deck.cards.length; deck.cards.length = 0; deal(deck, Math.max(1, n)); }
  if (fx.draw) deal(deck, fx.draw);
  renderHUD();
  await wait(450); check(run);
}

/* Qual carta a CPU jogaria agora (−1 = nenhuma). */
function cpuCard(deck, u, foe, energy) {
  if (deck.played >= CARD_RULES.perTurn) return -1;
  const hp = u.hp / u.maxHp;
  return deck.cards.findIndex(id => {
    const { kind, fx } = cardById(id);
    if (fx.heal || fx.healPct) return hp < .65 && !u.cauterized && Math.random() < .85;
    if (fx.cleanse) return ailing(u);
    if (kind === 'dano') return !u.boost && Math.random() < .5;
    if (fx.evade || fx.shield) return !u.evade && !u.shield && hp < .8 && Math.random() < .5;
    if (fx.energy) return energy <= RULES.maxEnergy - fx.energy && Math.random() < .7;
    if (fx.foe?.stun || fx.foe?.chill) return !foe.stun && !foe.frozen && Math.random() < .6;
    if (fx.redraw) return deck.cards.length >= 4 && Math.random() < .2;
    return Math.random() < .5;
  });
}

/* Ação extra no mesmo turno (Sem Freio, Hora Extra, Cronômetro). */
function extraAction(side, done) {
  const u = game.players[side].unit, foe = game.players[1 - side].unit;
  if (!u || u.hp <= 0 || !foe || foe.hp <= 0) return false;
  if (u.again) u.again = false; // carta Só Mais Uma
  else if (done >= RULES.extraTurnMax || !(u.mods.extraTurn || stanceNow(u).extraTurn) || rng() >= (u.mods.extraTurn || 0) + (stanceNow(u).extraTurn || 0)) return false;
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

/* Regra "só golpe supremo": o resto dos ataques só vale quando nenhum supremo dá. */
function allowed(side, a) {
  if (game.mod?.basicUlt) return !a.cost || !!a.ult;
  if (!game.mod?.onlyUlt || a.kind !== 'attack' || a.ult) return true;
  const p = game.players[side];
  return a.cost === 0 && !p.unit.char.abilities.some(x => x.ult && costOf(p.unit, x) <= p.energy);
}

const costOf = (u, a) => (!a.cost ? 0 : Math.max(1, a.cost - (u.mods.discount || 0) - (game.event?.discount || 0)));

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
  const bonus = att.mods.elemBonus || 0, mad = game.mod;
  if (mad?.noElem) return 1;
  if (BEATS[att.char.element] === def.char.element) return (mad?.elemMult ?? RULES.elementMult) + bonus;
  if (BEATS[def.char.element] === att.char.element && !bonus) return 1 / RULES.elementMult;
  return 1;
}

/* Dano de um golpe, já com itens dos dois lados. Com random=false devolve
   o valor esperado (usado pela CPU para comparar poderes). */
function damage(att, def, ability, { shielded = false, random = true } = {}) {
  const m = att.mods, dm = def.mods;
  const hits = ability.hits || 1;
  const boost = att.boost || {};
  // posturas: as duas cartas e o confronto da roda
  const sa = stanceNow(att), sd = stanceNow(def), cl = att === def ? clash(sa, sa) : clash(sa, sd);
  const defBonus = !cl.ignoreDef;
  const pierce = Math.min(1, (m.pierce || 0) + (boost.pierce || 0) + (ability.pierce || 0) + (sa.pierce || 0));
  const base = Math.max(2, ability.power * (att.atk + (att.stackAtk || 0)) / 12 - (def.def + (defBonus ? sd.def || 0 : 0)) * .6 * (1 - pierce) / hits) + (boost.flat || 0) / hits;
  const eff = elementMult(att, def);
  let mult = 1 + (m.dmg || 0) + aura(att, 'teamDmg');
  if (att !== def) {
    mult *= (1 + (sa.dealt || 0)) * cl.dmg;
    if (defBonus || sd.type !== 'def') mult *= 1 + (sd.taken || 0);
    if (sa.focus && att.focusReady) mult *= 1 + sa.focus;
    if (sa.lowHp && def.hp / def.maxHp < sa.lowHp.below) mult *= 1 + sa.lowHp.dmg;
    if (sa.vsElite && ['rei', 'lenda', 'mitico'].includes(def.char.element)) mult *= 1 + sa.vsElite;
    if (sa.lateDmg && (game.mode === 'boss' ? game.turnCount : Math.ceil(game.turnCount / 2)) >= sa.lateDmg.from) mult *= 1 + sa.lateDmg.dmg;
    if (ability.ult && att.ultStack) mult *= 1 + att.ultStack;
    if (sd.firstHit && !def.firstHitUsed) mult *= 1 - sd.firstHit;
  }
  mult *= 1 + (boost.dmg || 0);
  if (m.grudge) mult *= 1 + m.grudge * (1 - att.hp / att.maxHp);
  if (m.streak) mult *= 1 + Math.min(RULES.streakMax, m.streak * att.streak);
  if (def.frozen) mult *= RULES.shatter;
  const guard = def === game.boss && def.char.stagger;
  if (guard) mult *= game.staggered ? 1 + guard.bonus : 1 - guard.reduction;
  if (game.focusBonus) mult *= 1 + game.focusBonus; // 2x2: o time bateu no mesmo alvo
  if (game.event?.dmg) mult *= 1 + game.event.dmg;
  if (game.overtime) mult *= 1 + game.overtime;
  if (game.mod?.dmg) mult *= 1 + game.mod.dmg;
  if (game.mod?.elem) mult *= game.mod.elem[att.char.element] ?? 1;
  if (ability.cost === 0) mult *= 1 + (m.basic || 0);
  if (ability.ult) mult *= 1 + (m.ult || 0);
  if (def.hp / def.maxHp < .35) mult *= 1 + (m.execute || 0);
  if (ability.execute && def.hp / def.maxHp < ability.execute.below) mult *= ability.execute.mult;
  if (att.firstStrike) mult *= 2;
  if (att.swapPenalty) mult *= 1 - att.swapPenalty; // acabou de entrar trocado
  if (att.weakened) mult *= 1 - att.weakened; // levou a onda do EconoGui
  const raging = att.rage >= 100;
  if (raging) mult *= 1 + RULES.rageDmg;
  const critChance = raging ? 1 : RULES.critChance + (m.crit || 0) + (boost.crit || 0) + (sa.crit || 0);
  const critMult = RULES.critMult + (m.critMult || 0);
  const crit = random && rng() < critChance;
  const doubled = random && rng() < (m.double || 0);
  // ninguém escapa do caçador; cauterizado também não esquiva
  const dodged = random && att !== def && !hunting(att, def) && !def.cauterized && rng() < (sd.noDodge ? 0 : dm.dodge || 0) + (sd.dodge || 0) + (game.event?.dodge || 0);
  let dmg = base * eff * mult * (1 - Math.min(.75, (dm.reduction || 0) + aura(def, 'teamRed')));
  if (def.bracing) dmg *= def.bracing; // dando cobertura
  dmg *= random ? roll(.9, 1.1) * (crit ? critMult : 1) * (doubled ? 2 : 1)
    : (1 + critChance * (critMult - 1)) * (1 + (m.double || 0)) * (1 - (sd.noDodge ? 0 : dm.dodge || 0) - (sd.dodge || 0));
  if (shielded && !sa.ignoreShield) dmg *= RULES.shieldFactor;
  return { dmg: dodged ? 0 : Math.max(1, Math.round(dmg)), crit, eff, doubled, dodged };
}

/* Tira vida respeitando o Gato de Sete Vidas. Devolve o dano real. */
function hurtUnit(side, unit, amount) {
  if (unit === game.boss && game.celestial > 0) { arena.popText(side, 'Invulnerável ✨', 'info'); return 0; }
  if (unit === game.boss && unit.char.flee && amount >= unit.hp) { amount = Math.max(0, unit.hp - 1); game.fled = true; }
  if (unit.barrier > 0) { // a blindagem some antes da vida
    const soaked = Math.min(unit.barrier, amount);
    unit.barrier -= soaked;
    amount -= soaked;
    arena.popText(side, unit.barrier ? `🧱 −${soaked}` : '🧱 Quebrou!', 'info');
    if (amount <= 0) return 0;
  }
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
  if (stanceNow(unit).noHeal) { arena.popText(side, 'Sem cura ☀️', 'warn'); return 0; }
  const h = Math.min(Math.round(amount * (game.event?.heal ?? 1) * (game.mod?.heal ?? 1)), unit.maxHp - unit.hp);
  if (h > 0) { unit.hp += h; arena.popText(side, `+${h}`, 'heal'); }
  return h;
}

function check(run) { if (run !== game.run) throw ABORT; }

/* Mostra "esperando o amigo…" enquanto a jogada dele não chega. */
function showWaiting(text) { $('#waiting-text').textContent = text; $('#waiting').hidden = false; }
function hideWaiting() { $('#waiting').hidden = true; }
/* Manda a jogada (se esta luta é online) e espera a do outro lado. */
function tell(p, msg) { if (p.live) net.send(p.as == null ? msg : { ...msg, as: p.as }); }
async function hear(t, p) {
  const orphan = () => p.seat != null && modes.orphan(p.seat) && net.find(t, p.seat) < 0;
  const msg = orphan() ? null : await net.expect(t, p.seat ?? null);
  if (!msg) Object.assign(p, { isRemote: false, isCPU: true, live: true, as: p.seat }); // caiu: o anfitrião joga por ele
  return msg;
}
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

/* Limpa tudo e prepara uma luta nova. Com `seed`, o sorteio é igual em todas as telas. */
function beginBattle(mode, { seed = null, ...extra } = {}) {
  unlockAudio();
  sfx('click');
  clearTimeout(demoTimer);
  hideWaiting();
  cancelChest();
  duo.cleanup();
  reserved = [];
  const run = ++game.run;
  game = { run, mode, mySide: 0, ...extra };
  rng = seed == null ? Math.random : seededRandom(seed);
  setTimeScale(1);
  arena.replayView(null);
  arena.clear();
  arena.setMode('battle');
  $('#screen-end').hidden = true;
  $('#quit').hidden = false;
  document.body.classList.add('in-battle');
  document.body.classList.toggle('boss-mode', mode === 'boss');
  music.play(mode === 'boss' ? 'boss' : 'duel');
  return run;
}

/* Roda uma luta de X1 inteira e devolve o lado que venceu. Cada lado:
   { name, team, loadout, outfit, cards, deal, energy, tune, hpPct, title,
     isMe, isCPU, isRemote, live, seat, as }.
   live: as jogadas deste lado são enviadas pela rede (as: em nome de quem). */
async function fight(run, { theme: themeId, sides, mod = null, intro, timed = false, post = true, events = null }) {
  const theme = game.theme = arena.setTheme(themeId);
  Object.assign(game, { turn: null, turnCount: 0, over: false, mod, timed, box: false, met: new Set(), finalBlow: null, events: events?.map(e => ({ ...e })) || null });
  game.players = sides.map(x => ({
    name: x.name, title: x.title ?? null, isMe: !!x.isMe, isCPU: !!x.isCPU || (AUTO && !x.isRemote), isRemote: !!x.isRemote, live: !!x.live, seat: x.seat ?? null, as: x.as ?? null,
    team: [...x.team], hand: [...x.team], size: x.team.length, loadout: x.loadout, outfit: x.outfit || {}, tune: x.tune || null,
    unit: null, benched: {}, fresh: {}, energy: Math.min(RULES.maxEnergy, (mod?.start ?? RULES.startEnergy) + (x.energy || 0)), defeated: 0, pendingShield: false, deck: newDeck(),
  }));
  game.mySide = Math.max(0, game.players.findIndex(p => p.isMe));
  game.players.forEach((p, i) => {
    p.deck.cards.push(...(sides[i].cards || []));
    deal(p.deck, (sides[i].deal ?? CARD_RULES.start) + (mod?.deal || 0));
    for (const [id, pct] of Object.entries(sides[i].hpPct || {})) {
      if (!p.hand.includes(id)) continue;
      const u = p.fresh[id] = makeUnit(charOf(p, id), p.loadout[id], p.tune);
      u.hp = Math.max(1, Math.round(u.maxHp * pct));
    }
  });
  track.begin();
  document.querySelectorAll('.screen').forEach(x => { x.hidden = true; });
  $('#hud').hidden = false;
  $('#log').innerHTML = '';
  $('#spectator').hidden = !game.spectator;
  clearBottom();
  buildPanel(0); buildPanel(1);
  $('#mods').innerHTML = (mod?.rules || []).map(x => `<span title="${x.desc}">${x.icon} ${x.name}</span>`).join('');
  renderHUD();
  for (const x of mod?.rules || []) log(`${x.icon} <b>${x.name}</b>: ${x.desc}.`);

  banner(intro[0], intro[1] || theme.name);
  speak(intro[0]);
  await wait(1200); check(run);
  await summonFor(0, run);
  await summonFor(1, run);
  const winner = await battleLoop(run);
  await finishFight(winner, run, post);
  return winner;
}

async function startGame(mode, online = null) {
  const me = online?.mySide ?? 0;
  const run = beginBattle(mode, { seed: online?.seed, friend: online?.friend });

  try {
    // arena: no online quem decide é o anfitrião (vem na mensagem de início)
    let arenaId = online ? online.arena : await pickArena();
    check(run);
    if (!arenaId || arenaId === 'random' || !THEMES.some(t => t.id === arenaId)) {
      arenaId = THEMES[Math.floor(rng() * THEMES.length)].id; // sorteada (no online, mesma semente)
    }
    arena.setTheme(arenaId);
    const sides = [];
    if (mode === 'online') {
      const other = 1 - me, vs = `X1 contra ${online.friend}`;
      net.send({ t: 'hello', title: myTitle() });
      const team = await pickTeam(`Escolha ${teamSize} cartas`, `${vs} · monte seu time`);
      check(run);
      net.send({ t: 'team', ids: team });
      const theirTeam = validTeam((await fromFriend('team', `${online.friend} está montando o time…`, run)).ids);
      check(run);
      const loadout = await equipTeam(team, vs, 'duelo-itens-p1');
      check(run);
      const cards = takeSleeve(), outfit = outfits(team);
      net.send({ t: 'equip', loadout, cards, outfit });
      const theirs = await fromFriend('equip', `${online.friend} está equipando os itens…`, run);
      check(run);
      sides[me] = { name: 'Você', isMe: true, live: true, team, loadout, outfit, cards, title: myTitle() };
      sides[other] = { name: online.friend, isRemote: true, team: theirTeam, loadout: validLoadout(theirTeam, theirs.loadout), outfit: validOutfits(theirTeam, theirs.outfit), cards: validSleeve(theirs.cards), title: friendTitle };
    } else {
      const cpu = mode === 'cpu';
      const team = await pickTeam(`Escolha ${teamSize} cartas`, cpu ? 'Monte seu time' : 'Jogador 1 · monte seu time', { custom: true });
      check(run);
      const team2 = cpu ? cpuTeam() : await pickTeam(`Escolha ${teamSize} cartas`, 'Jogador 2 · monte seu time', { custom: true });
      check(run);
      const loadout = await equipTeam(team, cpu ? 'Seu time' : 'Jogador 1', 'duelo-itens-p1');
      check(run);
      sides[0] = { name: cpu ? 'Você' : 'Jogador 1', isMe: cpu, team, loadout, outfit: outfits(team), cards: takeSleeve() };
      const loadout2 = cpu ? Object.fromEntries(team2.map(id => [id, randomLoadout()])) : await equipTeam(team2, 'Jogador 2', 'duelo-itens-p2');
      check(run);
      sides[1] = { name: cpu ? 'CPU' : 'Jogador 2', isCPU: cpu, team: team2, loadout: loadout2, outfit: cpu ? {} : outfits(team2), cards: cpu ? [] : takeSleeve() };
    }
    spendSleeve();
    const winner = await fight(run, { theme: arenaId, sides, intro: ['Duelo!', `${game.theme?.name || ''} ${sides[0].name} contra ${sides[1].name}`.trim()], post: mode !== 'online' || me === 0 });
    await duelEnd(winner, run);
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
      card = makeCard(charOf(p, id), p.loadout[id]);
      const w = Math.min(190, innerWidth * .3);
      rect = { left: innerWidth / 2 - w / 2, top: -w * 1.6, width: w, height: w * 88 / 63 };
    }
  } else if (p.isCPU || p.isRemote) {
    setPrompt(`${p.name === 'CPU' ? 'A CPU' : p.name} está escolhendo uma carta…`);
    if (p.isRemote) {
      const msg = await hear('card', p);
      check(run);
      id = msg?.id;
      if (msg && !p.hand.includes(id)) throw new Error('Carta inválida recebida do amigo.');
    }
    if (p.isCPU) {
      id = cpuPickCard(side);
      await wait(700); check(run);
      tell(p, { t: 'card', id });
    }
    card = makeCard(charOf(p, id), p.loadout[id]);
    const w = Math.min(190, innerWidth * .3);
    rect = { left: innerWidth / 2 - w / 2, top: -w * 1.6, width: w, height: w * 88 / 63 };
  } else {
    ({ id, card } = await inTime(pickCard(side)));
    check(run);
    tell(p, { t: 'card', id });
    rect = card.getBoundingClientRect();
    card.closest('.card-slot').style.visibility = 'hidden';
  }
  const c = charOf(p, id);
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
  const u = p.unit = returning || p.fresh[id] || makeUnit(c, p.loadout[id], p.tune);
  delete p.fresh[id];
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
  await meet(side, run);
}

/* Cartas com história se provocam na primeira vez que se encontram na luta. */
async function meet(side, run) {
  const me = game.players[side].unit, foe = game.players[1 - side].unit;
  if (!me || !foe || !game.met) return;
  const talk = rivalry(baseId(me.char), baseId(foe.char));
  if (!talk || game.met.has(talk.id)) return;
  game.met.add(talk.id);
  for (const [who, text] of talk.lines) {
    const at = who === baseId(me.char) ? side : 1 - side;
    log(`<b>${game.players[at].unit.char.name}:</b> “${text}”`);
    speak(text, { pitch: at ? .6 : 1 });
    arena.speech(at, text, 1900);
    await wait(1950); check(run);
  }
}

const BOX_EVERY = 4; // rodadas

async function battleLoop(run) {
  let side = 0;
  for (;;) {
    if (game.events) {
      await storyEvents(run, side);
      const early = await resolveDeaths(run);
      if (early != null) return early;
    }
    if (side === 0 && game.turnCount && game.turnCount % (BOX_EVERY * 2) === 0) await dropBox(run);
    await takeTurn(side, run); check(run);
    const winner = await resolveDeaths(run);
    if (winner != null) return winner;
    side = 1 - side;
  }
}

/* ---- eventos com roteiro (Modo História)
   { round: N } dispara no começo da rodada N; { below: .3, watch: 1 } quando a vida
   de quem está em campo do lado `watch` passa de 30%; { start: true } logo no começo.
   kind: zap (raio em quem está em campo), hit (explosão), burn, heal, drain (zera a
   energia), shield. side: 0, 1 ou 'both'. */
async function storyEvents(run, side) {
  for (const ev of game.events) {
    if (ev.done) continue;
    const round = Math.floor(game.turnCount / 2) + 1;
    let ok = !!ev.start;
    if (ev.round) ok = side === 0 && round >= ev.round;
    if (ev.below != null) { const u = game.players[ev.watch ?? 1].unit; ok = !!u && u.hp > 0 && u.hp / u.maxHp < ev.below; }
    if (!ok) continue;
    ev.done = true;
    await storyEvent(ev, run);
  }
}

async function storyEvent(ev, run) {
  banner(ev.text, ev.sub || '');
  log(`📖 <b>${ev.text}</b>${ev.sub ? ` ${ev.sub}` : ''}`);
  speak(ev.text);
  await wait(800); check(run);
  for (const s of ev.side === 'both' ? [0, 1] : [ev.side ?? 0]) {
    const u = game.players[s].unit, f = arena.fighters[s];
    if (!u || u.hp <= 0 || !f) continue;
    if (ev.kind === 'zap' || ev.kind === 'hit') {
      if (ev.kind === 'zap') { sfx('thunder'); await arena.strike(f, ev.color || '#ffd84a'); }
      else { sfx('explosion'); arena.explode(f.chest(), { scale: .9 }); }
      const dealt = hurtUnit(s, u, ev.amount);
      arena.popText(s, `-${dealt}`, 'crit');
      arena.hurt(s, 1.2);
    } else if (ev.kind === 'burn' && !u.mods.burnImmune) {
      u.burn = ev.turns || 2; u.burnDmg = ev.amount; f.burning = true;
      arena.popText(s, 'Queimando! 🔥', 'warn');
    } else if (ev.kind === 'heal') {
      await arena.playHeal(f, ev.glyphs || ['✨']); check(run);
      if (ev.cleanse) cleanse(s, u);
      healUnit(s, u, ev.amount);
    } else if (ev.kind === 'drain') {
      game.players[s].energy = 0;
      arena.popText(s, 'Energia zerada', 'warn');
    } else if (ev.kind === 'shield') {
      u.shield = 2; f.setShield(true); sfx('shield');
    }
    renderHUD();
  }
  await wait(700); check(run);
}

/* ---- caixa misteriosa */

async function dropBox(run) {
  if (game.box) return;
  game.box = true;
  banner('🎁 Caixa misteriosa!', 'Quem quebrar, leva');
  log('🎁 Caiu uma <b>caixa misteriosa</b> no meio da arena.');
  await arena.dropBox(); check(run);
}

/* [chance, ícone, texto, efeito]; a soma das chances é 1. */
const BOX_LOOT = [
  [.18, '❤️', 'Cura total!', (side, u) => { if (!healUnit(side, u, u.maxHp)) u.barrier += 25; }],
  [.22, '⚡', '+4✦ de energia', (side, u) => { const p = game.players[side]; p.energy = Math.min(RULES.maxEnergy, p.energy + 4); }],
  [.2, '🛡️', 'Escudo gigante', (side, u) => { u.shield = 2; u.barrier += 30; arena.fighters[side]?.setShield(true); }],
  [.15, '💪', 'Próximo golpe +60%', (side, u) => { u.boost = { ...u.boost, dmg: (u.boost?.dmg || 0) + .6 }; }],
  [.1, '🃏', 'Duas cartas', side => deal(game.players[side].deck, 2)],
  [.15, '💣', 'BOMBA!', (side, u) => {
    const dealt = hurtUnit(side, u, Math.min(30, u.hp + u.barrier - 1)); // machuca, mas não derruba
    arena.popText(side, `-${dealt}`, 'crit');
    arena.hurt(side, 1.8);
  }, true],
];
async function openBox(side, run) {
  const p = game.players[side], u = p.unit;
  game.box = false;
  let x = rng();
  const [, icon, text, effect, bad] = BOX_LOOT.find(l => (x -= l[0]) < 0) || BOX_LOOT[0];
  p.energy = Math.min(RULES.maxEnergy, p.energy + RULES.basicRefund);
  log(`<b>${u.char.name}</b> foi quebrar a caixa misteriosa…`);
  await arena.breakBox(side, icon, bad, () => {
    if (run !== game.run) return;
    arena.popText(side, text, bad ? 'crit mega' : 'super');
    effect(side, u);
    renderHUD();
  });
  check(run);
  track.group('boxes');
  if (bad) { track.group('bombs'); if (isMine(side)) track.mine('bombsMe'); narrate('bomba'); }
  log(`${icon} Dentro da caixa: <b>${text}</b>`);
  renderHUD();
  await wait(700); check(run);
}

/* Este lado é de quem está neste navegador? (para estatísticas) */
const isMine = side => (game.mode === 'boss' ? side === 0 : game.mode === 'duo' ? side === game.mySide : !!game.players[side].isMe);

/* Torneio online: 60 s por escolha; estourou, vai a primeira opção. */
async function inTime(promise) {
  if (!game.timed) return promise;
  let id = 0;
  const first = setTimeout(() => { toast('Tempo esgotado: escolhi por você'); id = setInterval(() => choose?.(0), 400); choose?.(0); }, 60000);
  try { return await promise; } finally { clearTimeout(first); clearInterval(id); }
}

async function takeTurn(side, run) {
  const p = game.players[side];
  const u = p.unit;
  const f = arena.fighters[side];
  game.turn = side;
  game.turnCount++;
  p.energy = Math.min(RULES.maxEnergy, p.energy + RULES.energyPerTurn + (u.mods.energyPerTurn || 0) + (game.mod?.perTurn || 0));
  p.deck.played = 0;
  deal(p.deck, 1 + (game.mod?.cards || 0));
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
    let msg = await hear('ability', p);
    check(run);
    while (msg?.card != null || msg?.stance) {
      if (msg.stance) await setStance(side, u, msg.stance, run);
      else await playPowerCard(side, p.deck, msg.card, run);
      msg = await hear('ability', p);
      check(run);
    }
    setPrompt('');
    if (msg) {
      if (msg.swap) {
        if (!p.hand.includes(msg.swap)) throw new Error('Troca inválida recebida do amigo.');
        await swapUnit(side, msg.swap, null, run);
        return 'swapped';
      }
      if (msg.box) {
        if (!game.box) throw new Error('Não tem caixa em campo.');
        await openBox(side, run);
        return 'acted';
      }
      ability = msg.combo ? availableCombos(side).find(c => c.id === msg.combo) : u.char.abilities[msg.i];
      if (!ability) throw new Error('Poder inválido recebido do amigo.');
    }
  }
  if (p.isCPU) {
    setPrompt(p.name === 'CPU' ? 'A CPU está pensando…' : `${p.name} está pensando…`);
    await wait(rand(700, 1100)); check(run);
    setPrompt('');
    const swapTo = cpuSwapChoice(side);
    if (swapTo) { tell(p, { t: 'ability', swap: swapTo }); await swapUnit(side, swapTo, null, run); return 'swapped'; }
    const pose = cpuStance(side);
    if (pose) { tell(p, { t: 'ability', stance: pose }); await setStance(side, u, pose, run); }
    for (let i; (i = cpuCard(p.deck, u, game.players[1 - side].unit, p.energy)) >= 0;) { tell(p, { t: 'ability', card: i }); await playPowerCard(side, p.deck, i, run); }
    if (game.box && Math.random() < .45) { tell(p, { t: 'ability', box: true }); await openBox(side, run); return 'acted'; }
    ability = cpuChoose(side);
    tell(p, ability.duo ? { t: 'ability', combo: ability.id } : { t: 'ability', i: u.char.abilities.indexOf(ability) });
  } else if (!ability) {
    for (;;) {
      const choice = await inTime(pickAbility(side));
      check(run);
      if (choice.stance) {
        tell(p, { t: 'ability', stance: choice.stance });
        await setStance(side, u, choice.stance, run);
        continue;
      }
      if (choice.card != null) {
        tell(p, { t: 'ability', card: choice.card });
        await playPowerCard(side, p.deck, choice.card, run);
        continue;
      }
      if (choice.box) { tell(p, { t: 'ability', box: true }); await openBox(side, run); return 'acted'; }
      if (!choice.swap) { ability = choice; break; }
      const picked = await inTime(pickCard(side, { cancelable: true }));
      check(run);
      if (!picked) continue; // voltou: escolhe de novo
      tell(p, { t: 'ability', swap: picked.id });
      await swapUnit(side, picked.id, picked.card, run);
      return 'swapped';
    }
    tell(p, ability.duo ? { t: 'ability', combo: ability.id } : { t: 'ability', i: u.char.abilities.indexOf(ability) });
  }
  await act(side, ability, run);
}

/* Início da vez de um lutador: escudo, regeneração, queimadura e atordoamento.
   Devolve 'ok', 'dead' (a queimadura derrubou) ou 'stunned' (perdeu a vez). */
async function upkeep(side, u, f, run) {
  stanceUpkeep(side, u, u.history.at(-1));
  u.history = [...u.history, u.hp].slice(-3); // para o Rebobinar
  if (u.shield && --u.shield === 0) {
    f?.setShield(false);
    log(`O escudo de <b>${u.char.name}</b> se desfez.`);
  }
  if (u.evade && --u.evade === 0) log(`<b>${u.char.name}</b> soltou o gancho.`);
  const cauterized = u.cauterized > 0;
  if (cauterized) u.cauterized--;
  if (u.mods.regen && u.hp < u.maxHp && !cauterized && !stanceNow(u).noRegen) {
    const h = healUnit(side, u, u.mods.regen);
    log(`<b>${u.char.name}</b> bebeu água e recuperou ${h} de vida.`);
    renderHUD();
    await wait(500); check(run);
  }
  if (u.mods.teamRegen && !cauterized) {
    eachInField(side, u, x => { if (x.hp < x.maxHp) healUnit(side, x, u.mods.teamRegen); });
    renderHUD();
    await wait(400); check(run);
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
    sfx('poisonTick', null, { pan: panOf(side) });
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
      sfx('doomTick', u.doom.turns, { pan: panOf(side) });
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
    thaw(side, u); // não perde duas vezes seguidas
    await wait(1100); check(run);
    return 'stunned';
  }
  if (u.frozen) {
    thaw(side, u);
    arena.popText(side, 'Descongelou ❄️', 'warn');
    log(`<b>${u.char.name}</b> passou a vez derretendo.`);
    renderHUD();
    await wait(1000); check(run);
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
  Object.assign(old, { stun: 0, burn: 0, burnDmg: 0, shield: 0, cauterized: 0, swapPenalty: 0, weakened: 0, printer: null, poison: null, doom: null, evade: 0, frozen: 0, streak: 0 });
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
      const amount = outcome === 'kill' ? (target.char.boss ? big.dmg * 2 : target.hp + target.barrier) : big.dmg;
      const dealt = hurtUnit(targetSide, target, amount);
      u.dealt += dealt;
      thaw(targetSide, target);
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
  u.firstStrike = false; u.swapPenalty = 0; u.weakened = 0; u.boost = null;
  spendRage(side, u);
  if (target.hp <= 0) game.finalBlow = { side, targetSide, ability: { ...a, outcome }, targetChar: target.char, casterChar: u.char };
  renderHUD();
  await wait(650); check(run);
}

/* Quem está por trás deste lado, para o recorde do Hall. */
const ownerName = side => (game.mode === 'duo' ? game.players[side].name : isMine(side) ? savedName() || 'Você' : game.players[side].name);

/* Executa um poder. `ally` (2x2): a cura ou o escudo vai para esse aliado.
   `free`: não mexe na energia (Quebradeira Geral). */
async function act(side, a, run, { ally = null, free = false } = {}) {
  const me = game.players[side];
  const u = me.unit;
  if (!free) {
    me.energy -= costOf(u, a);
    if (a.cost === 0) me.energy = Math.min(RULES.maxEnergy, me.energy + RULES.basicRefund + (u.mods.basicCharge || 0));
  }
  renderHUD();
  soundSide(side);
  log(`<b>${u.char.name}</b> usou <b>${a.name}</b>.`);
  if (a.ult) { await cutin(side, u, a); check(run); }
  else arena.popText(side, a.name, 'info');
  if (a.gamble) { await actGamble(side, a, run); return; }

  let targetSide = 1 - side;
  if (a.effect?.type === 'backfire' && rng() < a.effect.chance * (u.mods.status ? .5 : 1)) {
    targetSide = side;
    banner('Deu ruim!', 'O deploy quebrou produção');
    narrate('golcontra');
    if (a.id === 'deploy') { track.group('deploySelf'); if (isMine(side)) track.mine('deployMe'); }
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
  let shattered = false;
  let shouted = false;
  const self = ally && u.squad.find(e => e.unit === u); // para devolver o foco depois

  await arena.play(ally ? { ...a, on: ally.fighter } : a, side, targetSide, i => {
    if (run !== game.run) return;
    if (a.kind === 'heal') {
      const who = ally?.unit ?? u;
      if (ally) focusOn(side, ally);
      // Rebobinar devolve a maior vida dos últimos turnos (o bônus de cura não entra)
      const want = a.rewind ? Math.max(a.power, Math.max(...who.history, 0) - who.hp) : a.power * (1 + (u.mods.healBonus || 0));
      if (a.cleanse) cleanse(side, who);
      const amount = healUnit(side, who, want);
      u.healed += amount;
      log(ally ? `<b>${u.char.name}</b> curou ${amount} de <b>${who.char.name}</b>.` : `<b>${u.char.name}</b> recuperou ${amount} de vida.`);
      if (ally) focusOn(side, self);
    } else if (a.kind === 'shield' && ally) {
      ally.unit.shield = 2;
      focusOn(side, ally);
      arena.popText(side, 'Escudo!', 'info');
      focusOn(side, self);
    } else if (a.kind === 'shield' && a.team && u.squad) {
      for (const e of u.squad) if (!e.dead && e.unit.hp > 0) { e.unit.shield = 2; e.fighter?.setShield(true); }
      arena.popText(side, 'Cobertura!', 'info');
    } else if (a.kind === 'shield' && a.evade) {
      u.evade = 2;
      arena.popText(side, u.char.id === 'tussy' ? 'Gancho pronto! 🪝' : 'Distância infinita! ♾️', 'info');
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
        if (i === 0) {
          swingPast(targetSide, target);
          if (a.ult) { narrate('vacuo'); if (isMine(targetSide)) track.mine('vacuo'); }
        }
        return;
      }
      const r = damage(u, target, a, { shielded: shielded && !a.absorbShield }); // a absorção atravessa o escudo
      if (r.dodged) {
        sfx('whoosh');
        arena.popText(targetSide, 'Esquivou! 👟', 'info');
        renderHUD();
        return;
      }
      if (target.frozen && targetSide !== side) {
        shattered = true;
        arena.popText(targetSide, 'Quebrou o gelo! ❄️', 'super');
        thaw(targetSide, target);
      }
      const extra = r.dmg - target.hp - target.barrier; // quanto passou da vida
      const dealt = hurtUnit(targetSide, target, r.dmg);
      totalDealt += dealt;
      track.hit(r.dmg, u.char, a, target.char, ownerName(side));
      if (target.hp <= 0 && extra >= 60 && targetSide !== side) { shouted = game.overkill = true; narrate('overkill'); track.group('overkill'); if (isMine(side)) track.mine('overkillMe'); }
      else if (r.dmg >= 70 && !shouted && target.hp > 0) { shouted = true; narrate('lapada'); }
      if (targetSide !== side) u.dealt += dealt;
      landed = true;
      const last = i === hits - 1;
      arena.popText(targetSide, `-${r.dmg}`, a.ult && last ? 'crit mega' : r.crit || r.doubled ? 'crit' : '');
      if (r.crit) { sfx('crit', null, { pan: panOf(targetSide) }); arena.popText(targetSide, 'Crítico!', 'super'); }
      stanceAfterHit(side, u, targetSide, target, dealt, a);
      if (r.doubled) arena.popText(targetSide, 'Dano em dobro! 🪞', 'super');
      if (targetSide !== side) {
        // roubo de vida e espinhos
        const steal = dealt * ((u.mods.lifesteal || 0) + (u.boost?.lifesteal || 0)) + (u.mods.hitHeal || 0);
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
      hitSound(u.char.element, { pan: panOf(targetSide) });
      // golpes supremos e críticos arremessam o alvo longe
      arena.hurt(targetSide, a.ult && last ? 2.6 : r.crit ? 1.5 : 1);
    }
    renderHUD();
  });
  check(run);
  if (ally && a.kind === 'shield') { // a bolha nasce em quem usou: passa para o aliado
    arena.fighters[side]?.setShield(u.shield > 0);
    ally.fighter?.setShield(true);
  }
  if (evaded) target.evade = 0;
  const boosted = a.kind === 'attack' ? u.boost?.on : null;
  u.streak = landed && targetSide !== side ? u.streak + 1 : 0;
  if (a.kind === 'attack') { u.boost = null; u.firstStrike = false; u.swapPenalty = 0; u.weakened = 0; u.focusReady = false; spendRage(side, u); if (a.ult) u.ultStack = 0; }
  // golpes que também cuidam de quem usou (John Doe)
  if (u.hp > 0 && a.selfHeal) {
    const h = healUnit(side, u, a.selfHeal * (1 + (u.mods.healBonus || 0)));
    if (h) log(`<b>${u.char.name}</b> recuperou ${h} de vida.`);
  }
  if (u.hp > 0 && a.selfShield) {
    (ally?.unit ?? u).shield = 2;
    (ally?.fighter ?? arena.fighters[side])?.setShield(true);
    if (!ally) arena.popText(side, 'Escudo!', 'info');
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
    sfx('shieldBreak', null, { pan: panOf(targetSide) });
    if (stanceNow(u).shieldEnergy) giveEnergy(side, u, 1, '🩸');
    log(`O escudo de <b>${target.char.name}</b> quebrou.`);
  }
  // Absorção de Escudo (Ultimate Medeiros): puxa o escudo do adversário para si
  if (a.absorbShield && landed && u.hp > 0 && targetSide !== side) {
    const stolen = shielded || target.barrier > 0;
    if (target.barrier > 0) { u.barrier += target.barrier; target.barrier = 0; }
    (ally?.unit ?? u).shield = 2;
    (ally?.fighter ?? arena.fighters[side])?.setShield(true);
    if (stolen) {
      const h = healUnit(side, u, 18);
      giveEnergy(side, u, 2, '🌀');
      arena.popText(side, 'Escudo absorvido! 🌀', 'super');
      log(`<b>${u.char.name}</b> absorveu o escudo de <b>${target.char.name}</b>${h ? ` e recuperou ${h} de vida` : ''}.`);
    } else arena.popText(side, 'Escudo! 🌀', 'info');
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
    } else if (fx.type === 'freeze') {
      if (!shattered && !target.frozen) {
        if (rng() < fx.chance * (target.char.boss ? .5 : 1)) freezeUnit(targetSide, target);
        else arena.popText(targetSide, 'Não congelou', 'info');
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
  // power-ups com efeito e Raspadinha Maldita
  if (boosted && landed && target.hp > 0 && targetSide !== side) afflict(targetSide, target, boosted);
  if (landed && !shattered && target.hp > 0 && targetSide !== side && !target.frozen && u.mods.chill && rng() < u.mods.chill * (target.char.boss ? .5 : 1)) freezeUnit(targetSide, target);
  if (landed && targetSide !== side) popAirbag(targetSide, target);
  renderHUD();
  await wait(650); check(run);
  if (landed && target.hp > 0 && u.hp > 0 && targetSide !== side && target.mods.counter && !target.stun && !target.frozen && rng() < target.mods.counter) {
    await counterAttack(targetSide, target, side, u, run);
  }
  // por último, porque quem está em campo muda
  if (landed && target.hp > 0 && u.hp > 0 && targetSide !== side && a.effect?.type === 'banish') await banish(targetSide, target, a.effect, run);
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
      p.unit = makeUnit(next, p.loadout[next.id], p.tune);
      arena.popText(side, 'Fase 2!', 'crit');
      log(`<b>${next.name}</b> voltou corrompido, com ${p.unit.hp} de vida.`);
      renderHUD();
      continue;
    }
    await revenge(side, u, run);
    p.unit = null;
    p.defeated++;
    const foe = game.players[1 - side];
    track.card(u.char, 'f');
    if (foe.unit) track.card(foe.unit.char, 'ko');
    if (p.defeated >= 2 && !foe.defeated) p.cornered = true;
    if (!game.firstFall) { game.firstFall = true; if (!game.overkill && p.hand.length) narrate('primeiro'); }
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
      return 1 - side;
    }
    await wait(500); check(run);
    await summonFor(side, run);
  }
  return null;
}

/* Última cena da luta: replay, frases, estatísticas e comemoração. */
async function finishFight(winner, run, post) {
  game.over = true;
  game.turn = null;
  rematch = { me: false, peer: false }; // antes do baú: o amigo pode pedir revanche enquanto abro o meu
  clearBottom();
  renderHUD();
  const w = game.players[winner], l = game.players[1 - winner];
  for (const id of w.team) track.card(byId(id), 'w');
  for (const id of l.team) track.card(byId(id), 'l');
  if (w.isMe && !w.defeated) track.mine('sweep');
  if (w.isMe && w.team.some(id => byId(id).custom)) track.mine('custom');
  const me = game.players.find(p => p.isMe);
  celebrateTitles(track.finish({ me: me ? { name: savedName() || 'Jogador', won: me === w } : null, post }));
  const fb = game.finalBlow;
  if (fb && fb.side === winner && arena.fighters[winner]) {
    await replayFinalBlow(fb, run);
    check(run);
  }
  if (me && me !== w) sfx('lose');
  if (!w.defeated && w.size > 1) narrate('varreu');
  else if (w.cornered) narrate('virada');
  else if (w.unit.hp / w.unit.maxHp <= .1) narrate('sufoco');
  await arena.celebrate(winner); check(run);
  await wait(400); check(run);
}

/* Vida que sobrou em cada carta do lado (fração), para a Torre. */
function survivors(side) {
  const p = game.players[side];
  return Object.fromEntries([p.unit, ...Object.values(p.benched), ...Object.values(p.fresh)].filter(u => u && u.hp > 0).map(u => [baseId(u.char), u.hp / u.maxHp]));
}

/* Fim do X1 comum (CPU, online, mesmo PC). */
async function duelEnd(winner, run) {
  const w = game.players[winner], me = game.players.find(p => p.isMe), youLost = !!me && me !== w;
  await endScreen({
    won: !youLost,
    eyebrow: youLost ? (game.mode === 'online' ? `${w.name} levou essa` : 'A CPU levou essa') : 'Fim de jogo',
    title: me ? (youLost ? 'Derrota' : 'Vitória!') : `${w.name} venceu!`,
    sub: `${w.unit.char.name} foi o último de pé, com ${w.unit.hp} de vida.`,
    again: 'Revanche',
    chest: youLost ? 'derrota' : 'vitoria',
  }, run);
}

let endInfo = null; // legenda da foto

/* Variante nova: mostra a carta vestida e já oferece usar. */
function showSkin(skin) {
  if (AUTO) return Promise.resolve();
  const el = $('#skin-pop');
  el.style.setProperty('--c', skin.color);
  const card = makeCard(skinned(byId(skin.char), skin.id));
  $('#skin-card').replaceChildren(card);
  $('#skin-name').textContent = skin.name;
  el.hidden = false;
  sfx('reveal', 4);
  arena.flash(skin.color, .5, 600);
  return new Promise(resolve => {
    const done = on => { if (on) wear(skin.char, skin.id); sfx('card'); el.hidden = true; resolve(); };
    $('#skin-wear').onclick = () => done(true);
    $('#skin-keep').onclick = () => done(false);
    $('#skin-wear').focus({ preventScroll: true });
  });
}

/* Aviso de título liberado (em fila). */
let titleQueue = Promise.resolve();
function celebrateTitles(list) {
  for (const t of list) {
    titleQueue = titleQueue.then(async () => {
      const el = $('#title-pop');
      el.innerHTML = `<span>${t.icon}</span><div><small>Título liberado</small><b>${t.name}</b></div>`;
      el.hidden = false;
      sfx('reveal', 3);
      await new Promise(r => setTimeout(r, 3200));
      el.hidden = true;
    });
  }
}

/* Resultado: primeiro o baú, depois a tela de fim. As cartas entram na coleção
   no sorteio, então fechar a aba no meio da animação não perde nada. */
async function endScreen({ won, eyebrow, title, sub, again, chest }, run) {
  $('#quit').hidden = true;
  music.play('menu');
  renderStances();
  const owned = collection();
  const loot = rollChest(chest);
  addCards(loot.cards.map(c => c.id));
  $('#hud').hidden = true;
  await wait(500); check(run);
  await quiet(); check(run);
  if (!AUTO) await openChest(arena, loot, owned);
  check(run);
  const skin = rollSkin(TIERS.indexOf(loot.tier));
  if (skin) { celebrateTitles(award('skins')); await showSkin(skin); check(run); }
  $('#end-eyebrow').textContent = eyebrow;
  $('#end-title').textContent = title;
  $('#end-title').classList.toggle('lose', !won);
  $('#end-sub').textContent = rematch.peer ? `${sub} ${online.friend} quer revanche!` : sub;
  $('#end-loot').hidden = false;
  $('#end-loot').innerHTML = `<small style="color:${loot.tier.color}">${loot.tier.name}</small>${loot.cards.map(c => `<span class="is-${c.rarity}" title="${c.desc}">${c.icon} ${c.name}</span>`).join('')}`;
  if (skin) $('#end-loot').insertAdjacentHTML('beforeend', `<span class="is-skin" style="--c:${skin.color}">${skin.icon} ${skin.name}</span>`);
  endInfo = { caption: title, sub: `${sub.split('. ')[0].replace(/\.$/, '')} · ${new Date().toLocaleDateString('pt-BR')}`, file: new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-') };
  $('#btn-rematch').disabled = false;
  $('#btn-photo').textContent = won ? '📸 Foto da vitória' : '📸 Modo foto';
  $('#btn-rematch').textContent = again;
  $('#screen-end').hidden = false;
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
const focus = e => focusOn(0, e);
function focusOn(side, e) {
  game.players[side].unit = e?.unit ?? null;
  arena.fighters[side] = e?.fighter ?? null;
}

function pickBoss() {
  return new Promise(resolve => {
    $('#screen-title').hidden = true;
    $('#screen-boss').hidden = false;
    const grid = $('#boss-grid');
    grid.innerHTML = '';
    for (const b of BOSSES.filter(x => !x.story && (!x.locked || story.unlocked(x.id)))) {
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
  const bossChar = bossById(bossId);
  const run = beginBattle('boss', { bossId });

  try {
    let arenaId = await pickArena();
    check(run);
    if (!arenaId || arenaId === 'random' || !THEMES.some(t => t.id === arenaId)) arenaId = THEMES[Math.floor(rng() * THEMES.length)].id;
    const theme = arena.setTheme(arenaId);
    const team = await pickTeam(`Escolha ${teamSize} cartas`, `Batalha de Boss contra ${bossChar.name} · a 1ª carta é o tanque`, { roles: SQUAD_ROLES, custom: true });
    check(run);
    const loadout = await equipTeam(team, 'Seu esquadrão', 'duelo-itens-p1');
    check(run);
    const sleeve = takeSleeve();
    spendSleeve();
    await bossBattle(run, { bossId, theme: arenaId, team, loadout, outfit: outfits(team), cards: sleeve });
  } catch (err) {
    if (err === ABORT || run !== game.run) return;
    console.error(err);
  }
}

/* Uma batalha de boss inteira (time de até 3 contra o chefe). Devolve true se o
   time venceu. Com `story`, não abre a tela final: quem chamou decide o que vem
   depois. tune: ajuste do chefe ({ hp }); mod: regras (energia do Modo História);
   roundLimit: o chefe se rende depois de N turnos (duelo de honra). */
async function bossBattle(run, { bossId, theme: themeId, team, loadout, outfit = {}, cards = [], mod = null, tune = null, squadTune = null, story = false, roundLimit = 0, intro = null }) {
  const bossChar = typeof bossId === 'object' ? bossId : bossById(bossId);
  music.play('boss', { variant: bossChar.id === 'bug' ? 'glitch' : null });
  const theme = arena.setTheme(themeId);
  game.mod = mod;
  track.begin();
  const boss = makeUnit(bossChar, [], tune);
  Object.assign(game, {
    turn: null, turnCount: 0, over: false, boss, bossCharge: 0, bossSpecials: 0, banners: 0, active: null,
    storyBoss: story, roundLimit, result: null, celestial: 0, staggered: 0, guardHits: 0,
    squad: team.map(id => {
      const unit = makeUnit(skinned(byId(id), outfit[id]), loadout[id] || [], squadTune);
      unit.energy = Math.min(RULES.maxEnergy, (mod?.start ?? RULES.startEnergy) + (unit.mods.energyOnSummon || 0));
      return { unit, fighter: null, dead: false };
    }),
    players: [
      { name: 'Você', isMe: true, outfit, hand: [], loadout, unit: null, benched: {}, energy: 0, defeated: 0, deck: newDeck() },
      { name: bossChar.name, isCPU: true, hand: [], loadout: {}, unit: boss, benched: {}, energy: 0, defeated: 0 },
    ],
  });
  for (const e of game.squad) e.unit.squad = game.squad;
  game.players[0].deck.cards.push(...cards);
  deal(game.players[0].deck, CARD_RULES.start);
  document.querySelectorAll('.screen').forEach(x => { x.hidden = true; });
  $('#hud').hidden = false;
  $('#log').innerHTML = '';
  clearBottom();
  buildBossPanels();
  $('#mods').innerHTML = (mod?.rules || []).map(x => `<span title="${x.desc}">${x.icon} ${x.name}</span>`).join('');
  renderHUD();

  banner(intro?.[0] || 'Batalha de Boss!', intro?.[1] || `${bossChar.name} · ${theme.name}`);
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
    if (game.turnCount && game.turnCount % BOX_EVERY === 0) await dropBox(run);
    await squadTurn(run); check(run);
    if (game.over) break;
    if (bossChar.hacks) { await bugPopups(run); check(run); }
    await bossTurn(run); check(run);
    await bossDeaths(run); check(run);
    if (bossChar.hacks && !game.over) bugHack();
    if (game.celestial > 0 && !game.over && --game.celestial === 0) { await endCelestial(run); check(run); }
    if (game.roundLimit && !game.over && game.turnCount >= game.roundLimit) { game.yielded = true; await bossOver(true, run); }
  }
  return game.result;
}

/* Fase Celestial (Onyx Exaltado): o time só tem golpes de defesa. */
const CELESTIAL_MOVES = [
  { id: 'cel-esquiva', name: 'Esquiva', kind: 'shield', evade: true, cost: 0, vfx: 'shield', desc: 'Sai do caminho da próxima rajada inteira.' },
  { id: 'cel-escudo', name: 'Escudo', kind: 'shield', cost: 0, vfx: 'shield', desc: 'Ergue um escudo que segura boa parte do dano.' },
  { id: 'cel-cobertura', name: 'Cobertura', kind: 'shield', team: true, cost: 2, vfx: 'shield', desc: 'Escudo no time inteiro.' },
  { id: 'cel-rebobinar', name: 'Rebobinar', kind: 'heal', rewind: true, power: 12, cost: 0, vfx: 'heal', glyphs: ['⏪', '✨'], desc: 'A vida volta ao ponto mais alto dos últimos turnos.' },
];

/* O que o time pode fazer além dos poderes: quebrar estandarte, ou só defender no Celestial. */
function squadOptions() {
  const boss = game.boss;
  const flag = boss.char.abilities.find(a => a.breakable);
  const extras = flag && game.banners > 0 ? [{
    tag: 'Estandarte', name: '🚩 Quebrar o estandarte', cost: 'ação', cls: 'is-box', color: '#ff2a4a',
    desc: `Derruba um ${flag.name}: ${boss.char.name} perde ${flag.atk} de ATK.`, value: { breakBanner: true },
  }] : null;
  return { extras, only: game.celestial > 0 ? CELESTIAL_MOVES : null, canHeal: game.celestial > 0 };
}

async function smashBanner(run) {
  const boss = game.boss, flag = boss.char.abilities.find(a => a.breakable), u = game.players[0].unit;
  log(`<b>${u.char.name}</b> quebrou um <b>${flag.name}</b>!`);
  arena.popText(0, 'Quebrou!', 'super');
  await breakBanner(arena); check(run);
  game.banners = Math.max(0, game.banners - 1);
  boss.atk -= flag.atk;
  arena.popText(1, `−${flag.atk} ATK`, 'warn');
  renderHUD();
  await wait(450); check(run);
}

/* Guarda do Onyx Exaltado: 3 golpes (ou um supremo) na mesma rodada quebram a postura. */
function guardCheck(a, before) {
  const boss = game.boss, st = boss.char.stagger;
  if (!st || game.staggered || boss.hp >= before || a.kind !== 'attack' || game.celestial > 0) return;
  game.guardHits++;
  if (a.ult || game.guardHits >= st.hits) {
    game.staggered = 2;
    banner('GUARDA QUEBRADA!', `${boss.char.name} está vulnerável até o fim da próxima rodada`);
    bossVoiceSoon('COMO... OUSAM?!', 1200);
    arena.popText(1, 'Vulnerável!', 'crit');
    arena.shake(.8);
    sfx('shatter');
    log(`A guarda de <b>${boss.char.name}</b> quebrou: sem redução de dano e +${Math.round(st.bonus * 100)}% de dano recebido.`);
  } else arena.popText(1, `Guarda ${game.guardHits}/${st.hits}`, 'info');
}

async function endCelestial(run) {
  celestialRing(arena, false);
  const boss = game.boss;
  const lost = game.squad.filter(e => e.dead).length > game.celestialFallen;
  if (!lost && aliveSquad().length) {
    banner('CONTRA-ATAQUE FINAL!', 'O Celestial falhou: a guarda dele caiu');
    game.staggered = 2;
    boss.stun = 1;
    arena.fighters[1]?.setStunned(true);
    for (const e of aliveSquad()) e.unit.energy = Math.min(RULES.maxEnergy, e.unit.energy + 4);
    log(`Ninguém caiu no Celestial: <b>${boss.char.name}</b> perde a próxima vez, fica vulnerável e o time ganha +4✦.`);
    sfx('crit');
  } else {
    banner('O Celestial acabou', 'Alguém caiu no caminho: sem contra-ataque');
    log('O Celestial acabou, mas o time perdeu alguém.');
  }
  renderHUD();
  await wait(900); check(run);
}

/* A fala espera o letreiro (banner) sair da frente. */
function bossVoiceSoon(text, ms = 1500) {
  const r = game.run;
  setTimeout(() => { if (game.run === r && !game.over) bossVoice(text); }, ms);
}

/* Fala de chefe em letras vermelhas no meio da tela. */
function bossVoice(text, who = game.boss?.char.name || 'Onyx') {
  document.querySelector('.boss-voice')?.remove();
  const el = document.createElement('div');
  el.className = 'boss-voice';
  el.setAttribute('role', 'status');
  el.innerHTML = `<small>${who}</small><b>${text}</b>`;
  document.body.append(el);
  sfx('roar');
  speak(text.toLowerCase(), { rate: .95, pitch: .3 });
  log(`<b>${who}:</b> “${text}”`);
  setTimeout(() => el.classList.add('is-out'), 2700);
  setTimeout(() => el.remove(), 3100);
}

async function squadTurn(run) {
  const p = game.players[0];
  game.turn = 0;
  game.turnCount++;
  for (const e of aliveSquad()) e.unit.energy = Math.min(RULES.maxEnergy, e.unit.energy + RULES.energyPerTurn + (e.unit.mods.energyPerTurn || 0) + (game.mod?.perTurn || 0));
  if (!game.staggered) game.guardHits = 0;
  p.deck.played = 0;
  deal(p.deck, 2);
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
        let ability = await pickAbility(0, squadOptions());
        check(run);
        while (ability.card != null || ability.stance) {
          if (ability.stance) await setStance(0, e.unit, ability.stance, run);
          else await playPowerCard(0, p.deck, ability.card, run);
          ability = await pickAbility(0, squadOptions());
          check(run);
        }
        const before = game.boss.hp;
        if (ability.box) await openBox(0, run);
        else if (ability.breakBanner) await smashBanner(run);
        else await act(0, ability, run);
        check(run);
        guardCheck(ability, before);
        if (!extraAction(0, n)) break;
        await wait(650); check(run);
      }
    }
    e.unit.energy = p.energy;
    game.active = null;
    await bossDeaths(run); check(run);
    if (game.over) return;
  }
  if (game.staggered) game.staggered--;
}

/* ---- O Bug do Sistema mexe na tela */

/* Depois da vez dele: a próxima rodada do time vem com a interface estragada. */
function bugHack() {
  const n = game.hacks = (game.hacks || 0) + 1;
  const list = game.enraged ? ['shuffle', n % 2 ? 'invert' : 'glitch'] : [['shuffle', 'glitch', 'shuffle', 'invert'][(n - 1) % 4]];
  game.hack = { shuffle: list.includes('shuffle') };
  screenHack(list.find(x => x !== 'shuffle') || null);
  const text = [game.hack.shuffle && 'Botões embaralhados', list.includes('invert') && 'Cores invertidas', list.includes('glitch') && 'Imagem falhando'].filter(Boolean).join(' + ');
  banner('Sua tela foi invadida!', text);
  log(`🖥️ <b>${game.boss.char.name}</b> mexeu na interface: ${text.toLowerCase()}.`);
  sfx('osError');
}

/* Antes da vez dele: janelas para fechar a tempo. */
async function bugPopups(run) {
  game.hack = null;
  screenHack(null);
  if (game.turnCount % 2 && !game.enraged) return;
  const n = Math.min(8, 3 + Math.floor(game.turnCount / 3) + (game.enraged ? 2 : 0));
  setPrompt('Feche as janelas antes que o chefe aja!');
  const left = await popupAttack(n, AUTO ? 2 : 4 + n * .7);
  check(run);
  setPrompt('');
  if (!left) { arena.popText(1, 'Todas fechadas!', 'info'); log('Você fechou todas as janelas a tempo.'); return; }
  for (let i = 0; i < left; i++) {
    const alive = aliveSquad(), e = alive[Math.floor(rng() * alive.length)];
    focus(e);
    const dealt = hurtUnit(0, e.unit, Math.min(7, e.unit.hp + e.unit.barrier - 1));
    if (dealt) arena.popText(0, `-${dealt} 🪟`, 'warn');
  }
  sfx('shatter');
  arena.shake(.6);
  log(`${left} ${left > 1 ? 'janelas sobraram' : 'janela sobrou'}: cada uma tirou 7 de vida.`);
  focus(aliveSquad()[0]);
  renderHUD();
  await wait(700); check(run);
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
  if (a.target === 'richest') return [...alive].sort((x, y) => y.unit.energy - x.unit.energy)[0];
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
  // o chefe lê a postura de quem está na frente e às vezes troca (e anuncia)
  const pose = Math.random() < .5 ? cpuStance(1, boss) : null;
  if (pose) { await setStance(1, boss, pose, run); await wait(500); check(run); }
  game.bossCharge++;
  const actions = game.bossActions ?? boss.char.actions ?? 1;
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
    if (game.celestial > 0) a = boss.char.celestial.move;
    else if (n === 0 && game.bossCharge >= bossEvery()) {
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
  soundSide(1);
  if (a.ult) { await cutin(1, boss, a); check(run); }
  else arena.popText(1, a.name, 'info');
  if (a.vfx === 'systemCrash') crashScreen();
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
    if (evaded[i]) { if (!h) { swingPast(0, u); if (a.ult) { narrate('vacuo'); track.mine('vacuo'); } } return; }
    const r = damage(boss, u, a, { shielded: shielded[i] });
    if (r.dodged) { sfx('whoosh'); arena.popText(0, 'Esquivou! 👟', 'info'); return; }
    thaw(0, u);
    const dealt = hurtUnit(0, u, r.dmg);
    total += dealt;
    landed.add(i);
    arena.popText(0, `-${r.dmg}`, r.crit ? 'crit' : '');
    const thorn = Math.round(dealt * (u.mods.thorns || 0));
    if (thorn > 0) { hurtUnit(1, boss, thorn); arena.popText(1, `-${thorn} 🌵`); }
    stanceAfterHit(1, boss, 0, u, dealt, a);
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
    } else if (fx.type === 'weaken') {
      u.weakened = fx.amount;
      arena.popText(0, 'Enfraquecido', 'warn');
    } else if (fx.type === 'drainAll' && u.energy > 0) {
      const taken = Math.min(u.energy, fx.amount);
      u.energy -= taken;
      arena.popText(0, `−${taken}✦`, 'warn');
    }
  }
  for (const i of landed) { focus(targets[i]); popAirbag(0, targets[i].unit); }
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
      e.unit.squad = u.squad;
      arena.popText(0, 'Fase 2!', 'crit');
      renderHUD();
      continue;
    }
    await revenge(0, u, run);
    e.dead = true;
    track.card(u.char, 'f');
    log(`<b>${u.char.name}</b> foi derrotado!`);
    banner(`${u.char.name} caiu!`, 'K.O.');
    renderHUD();
    await arena.kill(0); check(run);
  }
  const alive = aliveSquad();
  if (alive.length && game.squad[0].dead) {
    // promove o primeiro suporte vivo a tanque
    const next = alive[0];
    game.squad.sort((x, y) => (y === next) - (x === next)); // mesma lista: as auras apontam para ela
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
    if (rage.actions) game.bossActions = rage.actions;
    banner(rage.title, `${boss.char.name} ${rage.desc}`);
    if (rage.voice) bossVoiceSoon(rage.voice);
    arena.fighters[1]?.bugAngry();
    arena.fighters[1]?.onyxAngry();
    log(`<b>${boss.char.name}</b> despertou: +${rage.atk} de ATK e especiais a cada ${rage.specialEvery} turnos.`);
    await arena.playAwaken(arena.fighters[1]); check(run);
    if (boss.char.look.onyx) { await onyxDomain(arena, 'crimson'); check(run); }
    renderHUD();
  }
  const said = (boss.char.taunts || []).filter(t => !game.taunted?.has(t) && boss.hp > 0 && boss.hp < boss.maxHp * t.below);
  if (said.length && alive.length) { (game.taunted ??= new Set()); said.forEach(t => game.taunted.add(t)); bossVoice(said.at(-1).text); }
  const cel = boss.char.celestial;
  if (cel && !game.celestialDone && boss.hp > 0 && boss.hp < boss.maxHp * cel.below && alive.length) {
    game.celestialDone = true;
    game.celestial = cel.turns;
    game.celestialFallen = game.squad.filter(e => e.dead).length;
    bossVoiceSoon('NÃO HÁ ESCAPATÓRIA! CONTEMPLEM O CELESTIAL!');
    banner('FASE CELESTIAL', `${boss.char.name} está invulnerável: sobreviva ${cel.turns} rodadas só se defendendo`);
    log(`<b>${boss.char.name}</b> entrou na fase Celestial: invulnerável por ${cel.turns} rodadas. Se ninguém cair, vem o contra-ataque.`);
    celestialRing(arena, true);
    music.play('boss', { variant: 'celestial' });
    sfx('celestial');
    sfx('siren');
    await arena.playAwaken(arena.fighters[1]); check(run);
    await onyxDomain(arena, 'cosmos'); check(run);
    renderHUD();
  }
  if (boss.hp <= 0 || game.fled) await bossOver(true, run);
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
  game.hack = null;
  screenHack(null);
  for (const e of game.squad) track.card(e.unit.char, won ? 'w' : 'l');
  if (won) { track.mine(`boss-${boss.char.id}`); if (!game.squad.some(e => e.dead)) { track.mine('sweep'); narrate('varreu'); } }
  if (won && game.squad.some(e => e.unit.char.custom)) track.mine('custom');
  celebrateTitles(track.finish({ me: { name: savedName() || 'Jogador', won } }));
  celestialRing(arena, false);
  if (won && game.fled) {
    bossVoice('TOLOS! ACHAM QUE ISSO ACABOU?! SIGAM-ME ATÉ MINHA ADEGA... SE TIVEREM CORAGEM!');
    await wait(2800); check(run);
    banner(`${boss.char.name} fugiu!`, 'Com 1 de vida, por uma fenda no chão');
    log(`<b>${boss.char.name}</b> fugiu com 1 de vida.`);
    await wait(600); check(run);
    await arena.recall(1); check(run);
    sfx('win');
    await Promise.all(aliveSquad().map(e => e.fighter.celebrate())); check(run);
  } else if (won && game.yielded) {
    banner(`${boss.char.name} baixou a espada`, 'O duelo de honra terminou');
    log(`<b>${boss.char.name}</b> se rendeu.`);
    await arena.recall(1); check(run);
    sfx('win');
  } else if (won) {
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
  if (game.storyBoss) { game.result = won; return; }
  const standing = aliveSquad().map(e => e.unit.char.name);
  await endScreen({
    won,
    eyebrow: won ? 'Batalha de Boss' : `${boss.char.name} levou essa`,
    title: won ? 'Vitória!' : 'Derrota',
    sub: won
      ? `${boss.char.name} caiu em ${game.turnCount} rodadas. De pé: ${standing.join(', ')}.`
      : `${boss.char.name} ficou com ${boss.hp} de ${boss.maxHp} de vida.`,
    again: 'Lutar de novo',
    chest: won ? 'especial' : 'derrota',
  }, run);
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
  setUnderwater(true);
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
    setUnderwater(false);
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
  const cards = p.hand.map(id => byId(id));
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
  const options = p.hand.map(id => byId(id)).filter(c => (p.benched[c.id]?.hp ?? p.fresh[c.id]?.hp ?? c.hp) > u.hp);
  const best = options.find(c => c.hunts?.element === foe.char.element || BEATS[c.element] === foe.char.element)
    || options.find(c => BEATS[foe.char.element] !== c.element && !(foe.char.hunts?.element === c.element));
  return best?.id || null;
}

function cpuChoose(side) {
  const p = game.players[side];
  const u = p.unit;
  const foe = game.players[1 - side].unit;
  const all = [...u.char.abilities, ...availableCombos(side)];
  const usable = all.filter(a => allowed(side, a) && costOf(u, a) <= p.energy && !(a.kind === 'heal' && (u.hp >= u.maxHp || u.cauterized)) && !(a.kind === 'buff' && u.buffs >= a.max));
  const hpPct = u.hp / u.maxHp;

  const heal = usable.find(a => a.kind === 'heal');
  if (heal && hpPct < .45 && Math.random() < .85) return heal;
  if (heal?.cleanse && hpPct < .85 && (u.doom || u.poison?.stacks >= 3) && Math.random() < .6) return heal;
  const buff = usable.find(a => a.kind === 'buff');
  if (buff && hpPct > .45 && Math.random() < .4) return buff;
  const shield = usable.find(a => a.kind === 'shield');
  if (shield && !(shield.evade ? u.evade : u.shield) && hpPct < .75 && Math.random() < .4) return shield;

  const attacks = usable.filter(a => a.kind === 'attack');
  const basic = attacks.find(a => a.cost === 0) || attacks[0] || all[0];
  const biggest = all.filter(a => a.kind === 'attack').sort((x, y) => y.cost - x.cost)[0];
  // às vezes guarda energia para o golpe supremo
  const bigCost = biggest ? costOf(u, biggest) : 0;
  if (biggest && p.energy < bigCost && p.energy + RULES.energyPerTurn >= bigCost && Math.random() < .35) return basic;

  const scored = attacks.map(a => ({ a, score: attackScore(u, foe, a, game.players[1 - side].energy) })).sort((x, y) => y.score - x.score);
  if (!scored.length) return usable[0] || all[0];
  if (scored.length > 1 && Math.random() < .2) return scored[1].a;
  return scored[0].a;
}

/* Quanto vale usar o ataque `a` de u em foe (usado pela CPU e pelos bots). */
function attackScore(u, foe, a, foeEnergy = 0) {
  const per = damage(u, foe, a, { shielded: foe.shield > 0, random: false }).dmg;
  let score = per * (a.hits || 1);
  if (a.effect?.type === 'backfire') score *= 1 - a.effect.chance * 1.5;
  if (a.effect?.type === 'stun' && !foe.stun) score += a.effect.chance * 14;
  if (a.effect?.type === 'burn' && !foe.burn) score += a.effect.turns * a.effect.dmg * .8;
  if (a.effect?.type === 'drain') score += a.effect.amount * 3;
  if (a.effect?.type === 'weaken' && !foe.weakened) score += 5;
  if (a.effect?.type === 'poison') score += Math.min(a.effect.stacks, RULES.poisonMax - (foe.poison?.stacks || 0)) * RULES.poisonDmg * 2;
  if (a.effect?.type === 'banish') score += 10 + Math.min(a.effect.energy, foeEnergy) * 2;
  if (a.effect?.type === 'doom' && !foe.doom) score += a.effect.dmg * .7;
  if (a.effect?.type === 'printer') score = foe.printer ? 2 : a.effect.turns * a.effect.dmg * .6;
  if (a.gamble) score = .15 * foe.hp + .2 * damage(u, foe, { ...a, power: a.bigPower }, { random: false }).dmg;
  if (a.selfHeal) score += Math.min(a.selfHeal, u.maxHp - u.hp) * .6;
  if (a.selfShield && !u.shield) score += 6;
  if (score >= foe.hp + foe.barrier) score += 60 - costOf(u, a); // golpe final, de preferência barato
  return score;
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
  if (game.replay) { game.replay(); return; }
  if (game.mode === 'boss') { startBoss(game.bossId); return; }
  if (game.mode === 'duo') { duo.backToRoom(); return; }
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

$('#open-hall').addEventListener('click', () => { unlockAudio(); sfx('click'); $('#screen-title').hidden = true; $('#screen-hall').hidden = false; showHall(() => sfx('click')); });
$('#open-creator').addEventListener('click', () => { unlockAudio(); sfx('click'); clearTimeout(demoTimer); game.run++; creator.open(); });
$('[data-tower]').addEventListener('click', () => { unlockAudio(); modes.startTower(); });
$('[data-story]').addEventListener('click', () => { unlockAudio(); sfx('click'); clearTimeout(demoTimer); story.open(); });
$('[data-draft]').addEventListener('click', () => { unlockAudio(); sfx('click'); modes.startDraft(); });
$('[data-cup]').addEventListener('click', () => { unlockAudio(); sfx('click'); $('#screen-title').hidden = true; $('#screen-cup-mode').hidden = false; });
$('#cup-online').addEventListener('click', () => { sfx('click'); $('#screen-cup-mode').hidden = true; showOnline('', 'cup'); });
$('#cup-local').addEventListener('click', () => { sfx('click'); modes.setupLocal(); });
document.querySelectorAll('[data-menu]').forEach(b => b.addEventListener('click', () => { sfx('click'); showMenu(); }));
$('#btn-photo').addEventListener('click', () => {
  sfx('click');
  const f = [...arena.fighters, ...arena.squad].find(x => x && !x.dead && x.root.parent);
  $('#screen-end').hidden = true;
  const back = () => { if (game.over) $('#screen-end').hidden = false; };
  if (f) photo.open(f, endInfo, back); else { back(); toast('Ninguém ficou de pé para a foto'); }
});

$('#open-album').addEventListener('click', () => { unlockAudio(); sfx('click'); showAlbum(); });
$('#album-back').addEventListener('click', () => { sfx('click'); showMenu(); });

/* ---------------------------------------------------------------- online: sala (X1 e 2x2) */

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

let wanted = 'x1'; // tipo de sala que o botão Criar faz

function showOnline(code = '', mode = 'x1') {
  wanted = mode;
  $('#online-eyebrow').textContent = { duo: '2x2 online', cup: 'Torneio online' }[mode] || (code ? 'Online' : 'X1 online');
  $('#online-title').textContent = { duo: 'Jogar em dupla', cup: 'Torneio do grupo' }[mode] || 'Jogar com um amigo';
  $('#online-create-text').textContent = { duo: 'Até 4 pessoas, 2 cartas cada. Faltou gente? Entra bot.', cup: 'Até 8 pessoas na chave. Quem espera assiste às lutas ao vivo.' }[mode] || 'Você hospeda e manda o link pro amigo.';
  $('#duo-lobby').hidden = true;
  $('#online-status').hidden = false;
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
  try { await net.create(myName(), wanted); } catch (e) { onlineError(`${e.message} O servidor do jogo está rodando?`); }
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
let friendTitle = null; // título do Hall que o amigo escolheu
net.on('hello', ({ title }) => {
  friendTitle = titleName(title) ? title : null;
  const p = game.players?.find(x => x.isRemote);
  if (p && game.mode === 'online') { p.title = friendTitle; renderHUD(); }
});
net.on('error', ({ message }) => onlineError(message));
net.on('peer-left', () => {
  if (duo.inRoom() || modes.inRoom()) { showMenu(); banner('O anfitrião saiu', 'Sala encerrada'); return; }
  if (game.mode === 'online') {
    showMenu();
    banner(`${online.friend || 'Seu amigo'} saiu`, 'X1 encerrado');
  } else if (!$('#screen-online').hidden) {
    setStatus('O amigo saiu. Esperando outro…');
  }
});
net.on('disconnected', () => {
  if (duo.inRoom() || modes.inRoom()) { showMenu(); banner('Conexão perdida', 'Sala encerrada'); return; }
  if (game.mode === 'online') { showMenu(); banner('Conexão perdida', 'X1 encerrado'); }
});
$('[data-online]').addEventListener('click', () => { sfx('click'); showOnline(); });
$('[data-duo]').addEventListener('click', () => { sfx('click'); showOnline('', 'duo'); });

/* ---------------------------------------------------------------- 2x2 (duo.js) */

const duo = createDuo({
  get game() { return game; },
  $, arena, net, log, banner, check, ABORT, PLAYABLE, toast,
  rng: () => rng(),
  shuffle, beginBattle, leaveBattle, showMenu, endScreen, showWaiting, hideWaiting, shareBase,
  renderRoomArenas: () => { online.arena ??= savedArena(); renderRoomArenas(); },
  roomArena: () => online.arena,
  pickTeam, equipTeam, sleeve: takeSleeve, spendSleeve,
  makeUnit, focusOn, upkeep, act, extraAction, revenge, healUnit, freezeUnit, ailing, damage, costOf, availableCombos, attackScore, setStance, cpuStance,
  newDeck, deal, playPowerCard, cpuCard, renderDeck,
  openBox, dropBox, track, celebrateTitles, savedName, narrate, charOf,
  pickAbility, optionButton, clearBottom, setPrompt, setChoose: fn => { choose = fn; }, setBar, statusHTML,
});

const modes = createModes({
  get game() { return game; },
  $, arena, net, check, ABORT, PLAYABLE, toast,
  auto: () => AUTO,
  beginBattle, fight, endScreen, survivors, celebrateTitles, leaveBattle, showMenu, showWaiting, hideWaiting, shareBase,
  renderRoomArenas: () => { online.arena ??= savedArena(); renderRoomArenas(); },
  roomArena: () => online.arena,
  pickTeam, equipTeam, sleeve: takeSleeve, spendSleeve, validSleeve, makeCard,
});
const story = createStory({
  get game() { return game; },
  $, arena, check, ABORT, PLAYABLE, toast,
  auto: () => AUTO,
  beginBattle, fight, bossBattle, endScreen, celebrateTitles, leaveBattle, showMenu, pickTeam, equipTeam, outfits, makeCard, bossVoice, banner,
});
const creator = createCreator({ arena, toast, onClose: showMenu, makeCard });
const photo = createPhoto(arena, toast);

/* ---------------------------------------------------------------- emotes */

$('#emotes').innerHTML = EMOTES.map(e => `<button type="button" data-emote="${e.id}" title="${e.name}" aria-label="${e.name}">${e.icon}</button>`).join('');
let emoteWait = 0;
$('#emotes').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
  if (performance.now() < emoteWait || game.over || !game.players) return;
  emoteWait = performance.now() + 2600;
  $('#emotes').classList.add('is-wait');
  setTimeout(() => $('#emotes').classList.remove('is-wait'), 2600);
  const id = b.dataset.emote;
  if (game.mode === 'online' || game.mode === 'duo' || (game.mode === 'cup' && modes.inRoom())) net.send({ t: 'emote', id });
  if (game.mode === 'duo') { duo.emote(null, id); return; }
  if (game.spectator) { cheer(null, id); return; }
  const me = game.players.findIndex(p => p.isMe);
  const side = me >= 0 ? me : !game.players[game.turn ?? 0]?.isCPU ? game.turn ?? 0 : 1 - game.turn;
  arena.fighters[side]?.emote(id);
  // a CPU às vezes responde
  const foe = game.players[1 - side];
  if (foe?.isCPU && !foe.live && Math.random() < .55) setTimeout(() => arena.fighters[1 - side]?.emote(EMOTES[Math.floor(Math.random() * EMOTES.length)].id), 1300);
}));
/* Torcida: quem assiste manda o emote flutuando do lado da tela. */
function cheer(name, id) {
  const e = emoteById(id);
  if (!e) return;
  const el = document.createElement('div');
  el.className = 'cheer';
  el.style.left = `${8 + Math.random() * 84}%`;
  el.innerHTML = `<span>${e.icon}</span><small></small>`;
  el.querySelector('small').textContent = name || 'Você';
  $('#fx-layer').append(el);
  sfx('boing');
  setTimeout(() => el.remove(), 2600);
}
net.on('emote', ({ id, seat }) => {
  if (!emoteById(id) || !game.players) return;
  if (game.mode === 'duo') { duo.emote(seat, id); return; }
  if (game.mode === 'online') { arena.fighters[1 - game.mySide]?.emote(id); return; }
  if (game.mode !== 'cup') return;
  const side = game.players.findIndex(p => p.seat === seat);
  if (side >= 0) arena.fighters[side]?.emote(id); else cheer(modes.seatName(seat), id);
});

const voice = $('#voice');
const syncVoice = () => { voice.setAttribute('aria-pressed', String(isVoiceOn())); voice.title = isVoiceOn() ? 'Narrador ligado' : 'Ligar o narrador'; };
voice.hidden = !canSpeak;
voice.addEventListener('click', () => { unlockAudio(); setVoice(!isVoiceOn()); syncVoice(); toast(isVoiceOn() ? 'Narrador ligado' : 'Narrador desligado'); speak('Narrador na área!'); });
syncVoice();

/* Som e música: mudo separado, e o volume aparece ao parar o mouse em cima
   (ou segurar no celular / clique direito). */
const muteSfx = $('#mute-sfx'), muteMusic = $('#mute-music'), volPop = $('#vol-pop'), volRange = volPop.querySelector('input');
let volFor = null, volTimer = 0;
const syncMute = (st = audioState()) => {
  muteSfx.textContent = st.sfxMuted ? '🔇' : '🔊';
  muteSfx.setAttribute('aria-pressed', String(st.sfxMuted));
  muteSfx.title = st.sfxMuted ? 'Efeitos sonoros desligados' : 'Efeitos sonoros';
  muteMusic.textContent = '🎵';
  muteMusic.classList.toggle('is-off', st.musicMuted);
  muteMusic.setAttribute('aria-pressed', String(st.musicMuted));
  muteMusic.title = st.musicMuted ? 'Música desligada' : 'Música';
  if (volFor) volRange.value = Math.round((volFor === 'sfx' ? st.sfxVol : st.musicVol) * 100);
};
function showVolume(which, btn) {
  volFor = which;
  const r = btn.getBoundingClientRect();
  volPop.hidden = false;
  volPop.querySelector('b').textContent = which === 'sfx' ? '🔊 Efeitos' : '🎵 Música';
  const below = r.top < innerHeight / 2;
  volPop.style.left = `${Math.min(innerWidth - 190, Math.max(8, r.left + r.width / 2 - 90))}px`;
  volPop.style.top = below ? `${r.bottom + 8}px` : '';
  volPop.style.bottom = below ? '' : `${innerHeight - r.top + 8}px`;
  syncMute();
}
const hideVolume = () => { clearTimeout(volTimer); volTimer = setTimeout(() => { volPop.hidden = true; volFor = null; }, 350); };
for (const [btn, which] of [[muteSfx, 'sfx'], [muteMusic, 'music']]) {
  let held = 0, longPress = false;
  btn.addEventListener('click', () => {
    if (longPress) { longPress = false; return; }
    unlockAudio();
    if (which === 'sfx') setSfxMuted(!audioState().sfxMuted);
    else setMusicMuted(!audioState().musicMuted);
  });
  btn.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { clearTimeout(volTimer); volTimer = setTimeout(() => showVolume(which, btn), 450); } });
  btn.addEventListener('pointerleave', hideVolume);
  btn.addEventListener('contextmenu', e => { e.preventDefault(); clearTimeout(volTimer); showVolume(which, btn); });
  btn.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') held = setTimeout(() => { longPress = true; showVolume(which, btn); }, 450); });
  btn.addEventListener('pointerup', () => clearTimeout(held));
}
volPop.addEventListener('pointerenter', () => clearTimeout(volTimer));
volPop.addEventListener('pointerleave', hideVolume);
volRange.addEventListener('input', () => {
  unlockAudio();
  const v = volRange.value / 100;
  if (volFor === 'sfx') { setSfxVolume(v); if (audioState().sfxMuted && v > 0) setSfxMuted(false); }
  else if (volFor === 'music') { setMusicVolume(v); if (audioState().musicMuted && v > 0) setMusicMuted(false); }
});
volRange.addEventListener('change', () => { if (volFor === 'sfx') sfx('hit'); });
document.addEventListener('pointerdown', e => { if (!volPop.hidden && !volPop.contains(e.target) && e.target !== muteSfx && e.target !== muteMusic) { volPop.hidden = true; volFor = null; } });
onAudioChange(syncMute);
syncMute();
// a trilha do menu começa no primeiro clique (o navegador só deixa tocar depois disso)
music.play('menu');

// ?debug expõe a arena no console para testar poderes isolados
if (new URLSearchParams(location.search).has('debug')) window.duelo = { arena, CHARACTERS, autoplay: AUTO, modes, duo, creator, photo, narrate, story, bossVoice, music, audioState, setStance, stancesOf, get game() { return game; } };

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
  'Dica: os power-ups do canto direito não gastam a vez. Dá para jogar 2 por turno.',
  'Dica: cartas míticas só saem de baú. Boa sorte.',
  'Dica: no 2x2, bater no mesmo alvo que a sua dupla dá +10% de dano.',
  'Dica: no 2x2, encha a Sintonia para soltar a Quebradeira Geral.',
  'Dica: quem está congelado perde a vez, mas o golpe que quebra o gelo dói mais.',
  'Dica: levar dano enche a Fúria. Cheia, o próximo ataque é crítico.',
  'Dica: veneno acumula até 5 doses. Trocar de carta limpa tudo.',
  'Dica: apareceu ⏳? Troque de carta ou se limpe antes de zerar.',
  'Dica: o gancho do Sargento Tussy desvia até de golpe supremo.',
  'Dica: a Entidade ATM rouba energia com o Fechamento de Mês.',
  'Dica: a cada 4 rodadas cai uma caixa misteriosa. Pode ser cura. Pode ser bomba.',
  'Dica: na Torre a vida não volta inteira entre as lutas. Reveze as cartas.',
  'Dica: baú bom traz roupa nova para os parças.',
  'Dica: contra O Bug do Sistema, feche as janelas antes da vez dele.',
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
