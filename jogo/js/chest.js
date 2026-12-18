/* ==========================================================================
   Baú do fim da luta e coleção de cartas de power-up.

   A coleção fica no localStorage (id → quantidade). Antes da luta dá para
   levar até CARD_RULES.sleeve cartas dela "na manga"; elas são gastas quando a
   luta começa. O sorteio usa Math.random porque não muda o resultado da luta.
   ========================================================================== */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V, rand, pick, ease, tween, wait, hdr, glowSprite, dispose } from './util.js';
import { CARDS, CARD_KINDS, cardById } from './cards.js';
import { powerCard, powerCardBack } from './cardart.js';
import { sfx } from './sfx.js';

const $ = sel => document.querySelector(sel);
const KEY = 'duelo-cartas';

/* odds: chance (%) de cada baú; cards: quantas cartas; mix: peso das raridades;
   sure: pelo menos uma carta dessa raridade. */
export const TIERS = [
  { id: 'comum', name: 'Baú Comum', color: '#c9b48a', trim: '#8d8f98', wood: '#7a4f2c', cards: [2, 2], sure: 'comum', mix: { comum: 78, rara: 19, epica: 3 } },
  { id: 'raro', name: 'Baú Raro', color: '#4db4ff', trim: '#8fd0ff', wood: '#274a78', cards: [2, 3], sure: 'rara', mix: { comum: 45, rara: 45, epica: 9, lendaria: 1 } },
  { id: 'epico', name: 'Baú Épico', color: '#c06bff', trim: '#e0b0ff', wood: '#4a2478', cards: [3, 3], sure: 'epica', mix: { comum: 20, rara: 45, epica: 30, lendaria: 5 } },
  { id: 'lendario', name: 'Baú Lendário', color: '#ffc53a', trim: '#ffe9a0', wood: '#8a4a10', cards: [3, 3], sure: 'lendaria', mix: { rara: 45, epica: 40, lendaria: 14, mitica: 1 } },
  { id: 'mitico', name: 'Baú Mítico', color: '#ff4fc8', trim: '#7dffea', wood: '#2a0c44', cards: [3, 3], sure: 'mitica', mix: { epica: 60, lendaria: 32, mitica: 8 } },
];
export const ODDS = {
  derrota: [64, 24, 9, 2.5, .5],
  vitoria: [46, 28, 15, 8, 3],
  especial: [30, 32, 21, 12, 5], // vencer o chefe ou o 2x2
  topo: [0, 0, 55, 35, 10], // topo da Torre: épico para cima, garantido
  lendario: [0, 0, 0, 100, 0], // Modo História: derrotar o Onyx
  celestial: [0, 0, 0, 45, 55], // Modo História: Final Verdadeiro
};
const LEVEL = { comum: 0, rara: 1, epica: 2, lendaria: 3, mitica: 4 };
const weighted = (list, weight) => {
  let r = Math.random() * list.reduce((t, x) => t + weight(x), 0);
  return list.find(x => (r -= weight(x)) < 0) || list[0];
};

/* ================================================================ coleção */

export function collection() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY)) || {};
    return Object.fromEntries(Object.entries(raw).filter(([id, n]) => cardById(id) && n > 0).map(([id, n]) => [id, Math.min(99, Math.floor(n))]));
  } catch { return {}; }
}
function store(all) { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* sem storage */ } }
export function addCards(ids) {
  const all = collection();
  for (const id of ids) all[id] = Math.min(99, (all[id] || 0) + 1);
  store(all);
}
export function spendCards(ids) {
  const all = collection();
  for (const id of ids) if (all[id]) all[id]--;
  store(all);
}

/* ================================================================ sorteio */

export function rollChest(kind) {
  const odds = ODDS[kind];
  const tier = weighted(TIERS, t => odds[TIERS.indexOf(t)]);
  const n = tier.cards[0] + Math.floor(Math.random() * (tier.cards[1] - tier.cards[0] + 1));
  const draw = rarity => pick(CARDS.filter(x => x.rarity === rarity));
  const got = [draw(tier.sure)];
  for (let guard = 0; got.length < n && guard < 50; guard++) {
    const card = draw(weighted(Object.keys(tier.mix), k => tier.mix[k]));
    if (!got.includes(card)) got.push(card);
  }
  return { tier, cards: got.sort((a, b) => LEVEL[a.rarity] - LEVEL[b.rarity]) }; // a melhor fica por último
}

/* ================================================================ animação */

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .6, ...o });

function makeChest() {
  const g = new THREE.Group();
  const wood = std('#7a4f2c', { roughness: .65 }), trim = std('#8d8f98', { metalness: .95, roughness: .22 });
  const light = new THREE.MeshBasicMaterial({ color: hdr('#ffffff', 1) });
  const mesh = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const box = (w, h, d, r = .05) => new RoundedBoxGeometry(w, h, d, 3, r);
  // corpo: quatro paredes e fundo, para dar para ver a luz de dentro
  mesh(box(2.3, .16, 1.4), wood, 0, .1, 0);
  mesh(box(2.3, 1, .14), wood, 0, .55, .64); mesh(box(2.3, 1, .14), wood, 0, .55, -.64);
  mesh(box(.14, 1, 1.4), wood, -1.08, .55, 0); mesh(box(.14, 1, 1.4), wood, 1.08, .55, 0);
  const inner = mesh(new THREE.PlaneGeometry(2.05, 1.2), light, 0, .86, 0); inner.rotation.x = -Math.PI / 2; inner.castShadow = false;
  for (const x of [-1.12, -.55, .55, 1.12]) mesh(box(.16, 1.06, 1.5, .04), trim, x, .55, 0).visible = Math.abs(x) > 1 || true;
  for (const y of [.1, 1.02]) { mesh(box(2.42, .12, .08, .03), trim, 0, y, .72); mesh(box(2.42, .12, .08, .03), trim, 0, y, -.72); }
  // tampa: meio cilindro que gira na dobradiça de trás
  const lid = new THREE.Group(); lid.position.set(0, 1.08, -.7); g.add(lid);
  const half = (r, w, mat, x) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 28, 1, false, 0, Math.PI), mat); m.rotation.z = Math.PI / 2; m.scale.x = .82; m.position.set(x, 0, .7); m.castShadow = true; lid.add(m); return m; };
  half(.72, 2.3, wood, 0);
  for (const x of [-1.12, -.55, .55, 1.12]) half(.77, .17, trim, x);
  mesh(box(2.42, .12, .08, .03), trim, 0, .04, 1.42, lid);
  // fechadura com pedra
  mesh(box(.42, .5, .12, .05), trim, 0, -.02, 1.46, lid);
  const gemMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 1.5, roughness: .1, flatShading: true });
  const gem = mesh(new THREE.OctahedronGeometry(.14), gemMat, 0, -.02, 1.55, lid);
  const glow = glowSprite('#ffffff', 5, .35); glow.position.set(0, .9, -.6); g.add(glow);
  // raios saindo de dentro (só aparecem quando abre)
  const rays = new THREE.Group(); rays.position.y = .9; g.add(rays);
  const rayMat = new THREE.MeshBasicMaterial({ color: hdr('#ffffff', 1.6), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (let i = 0; i < 12; i++) {
    const sh = new THREE.Shape(); sh.moveTo(-.05, 0); sh.lineTo(.05, 0); sh.lineTo(.5, 6.5); sh.lineTo(-.5, 6.5);
    const r = new THREE.Mesh(new THREE.ShapeGeometry(sh), rayMat); r.rotation.z = (i / 12) * Math.PI * 2; rays.add(r);
  }
  rays.position.z = -.3;
  g.userData = {
    lid, gem, rays, rayMat, light, glow,
    paint(tier, power = 1) {
      wood.color.set(tier.wood); trim.color.set(tier.trim);
      gemMat.color.set(tier.color); gemMat.emissive.set(tier.color); gemMat.emissiveIntensity = 1.4 * power;
      light.color.copy(hdr(tier.color, 2.2)); rayMat.color.copy(hdr(tier.color, 1.2)); glow.material.color.copy(hdr(tier.color, .5 * power));
    },
  };
  return g;
}

let session = 0; // cancelChest() invalida a animação em andamento

export function cancelChest() {
  session++;
  $('#chest').hidden = true;
  $('#chest-cards').innerHTML = '';
  document.body.classList.remove('chest-open');
}

const clicked = (el, ms = 0) => new Promise(resolve => {
  const done = () => { el.removeEventListener('click', done); removeEventListener('keydown', key); resolve(); };
  const key = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); done(); } };
  el.addEventListener('click', done); addEventListener('keydown', key);
  if (ms) setTimeout(done, ms);
});

/* Abre o baú já sorteado. Devolve false se foi interrompido. */
export async function openChest(arena, { tier, cards }, owned = {}) {
  const me = ++session, dead = () => me !== session;
  const ui = $('#chest'), title = $('#chest-title'), eyebrow = $('#chest-eyebrow'), hint = $('#chest-hint'), ok = $('#chest-ok'), row = $('#chest-cards');
  const level = TIERS.indexOf(tier);
  const at = V(0, 0, 4.6);
  ui.hidden = false; ui.className = 'chest'; row.innerHTML = ''; ok.hidden = true; title.textContent = ''; hint.textContent = ''; eyebrow.textContent = 'Recompensa da luta';
  document.body.classList.add('chest-open');
  arena.darken(true, 500);
  arena.cinema(V(0, 2.9, 11.8), V(0, 1.5, 4.2));

  // 1. cai girando do céu
  const chest = makeChest(), ud = chest.userData;
  ud.paint(TIERS[0], .5); ud.light.color.set('#000000');
  arena.scene.add(chest);
  arena.bossProps.push(chest); // se a luta for encerrada, some junto
  const drop = () => { const i = arena.bossProps.indexOf(chest); if (i >= 0) { arena.bossProps.splice(i, 1); dispose(chest); } };
  chest.position.copy(at).setY(14);
  sfx('incoming');
  await tween(850, k => { chest.position.y = 14 * (1 - k); chest.rotation.y = (1 - k) * 7; chest.rotation.z = (1 - k) * .5; arena.particles.emit({ pos: chest.position.clone().add(V(rand(-.8, .8), 1, rand(-.5, .5))), color: '#ffffff', color2: '#ffd84a', intensity: 2, size: rand(.1, .3), life: .5 }); }, ease.inCubic);
  if (dead()) { drop(); return false; }
  sfx('slam'); sfx('clang');
  arena.shake(.9); arena.dust(at, 46, 1.2); arena.shockwave(at, '#ffffff', 5);
  await tween(420, (k, t) => { const s = Math.sin(t * Math.PI) * (1 - t); chest.scale.set(1 + s * .3, 1 - s * .45, 1 + s * .3); }, ease.linear);
  chest.scale.setScalar(1);

  // 2. espera o toque, respirando
  hint.textContent = 'Toque para abrir';
  let waiting = true;
  const breathe = async () => {
    while (waiting && !dead()) await tween(900, (k, t) => { if (!waiting) return; const b = Math.abs(Math.sin(t * Math.PI)); chest.scale.set(1 + b * .03, 1 + b * .05, 1 + b * .03); ud.lid.rotation.x = -b * .05; ud.glow.material.opacity = .5 + b * .5; }, ease.linear);
  };
  breathe();
  await clicked(ui);
  waiting = false;
  hint.textContent = '';
  if (dead()) { drop(); return false; }

  // 3. sacode: cada tranco pode subir o baú de nível
  const steps = Math.max(2, level + 1);
  for (let i = 0; i < steps; i++) {
    const now = Math.min(level, i), up = i > 0 && i <= level, t0 = TIERS[now];
    sfx('chestRattle', i);
    await tween(430 + i * 60, (k, t) => {
      const q = Math.sin(t * 60) * (.05 + i * .025) * Math.sin(t * Math.PI);
      chest.rotation.z = q; chest.position.x = at.x + q * 1.4; chest.position.y = Math.abs(Math.sin(t * Math.PI * 2)) * .18 * (1 + i * .3);
      ud.lid.rotation.x = -Math.abs(Math.sin(t * 34)) * .1;
      if (Math.random() < .6) { const a = rand(0, 6.28), r = rand(2, 3.6); arena.particles.emit({ pos: at.clone().add(V(Math.cos(a) * r, rand(.2, 3), Math.sin(a) * r * .6)), vel: V(-Math.cos(a) * 3.4, -.4, -Math.sin(a) * 2), color: t0.color, intensity: 2.4, size: rand(.08, .2), life: .6 }); }
    }, ease.linear);
    if (dead()) { drop(); return false; }
    ud.lid.rotation.x = 0; chest.position.copy(at); chest.rotation.z = 0;
    if (i === 0 || up) {
      ud.paint(t0, 1 + now * .5);
      sfx('chestUp', now);
      arena.flash(t0.color, .25 + now * .06, 350);
      arena.shockwave(at, t0.color, 4 + now * 1.6, 600, 2.2);
      arena.particles.burst(at.clone().setY(1), 60 + now * 40, { speed: 6 + now, colors: [t0.color, t0.trim, '#ffffff'], size: .15, life: .9, drag: 2, kind: 1, spin: 4 });
      arena.lightFlash(at.clone().add(V(0, 2.2, 1.6)), t0.color, 90, 700);
      arena.shake(.3 + now * .12);
      ui.style.setProperty('--c', t0.color);
      title.textContent = t0.name; title.classList.remove('bump'); void title.offsetWidth; title.classList.add('bump');
    }
    await wait(i === steps - 1 ? 260 : 190 + i * 70);
  }

  // 4. suspense e abertura
  sfx('chestRise', level);
  arena.cinema(V(0, 3.3, 10.6), V(0, 2.1, 4.2));
  await tween(900 + level * 130, (k, t) => {
    chest.position.x = at.x + Math.sin(t * 110) * .04 * t; ud.lid.rotation.x = -t * t * .16; chest.scale.set(1 + t * .06, 1 - t * .1, 1 + t * .06);
    ud.rayMat.opacity = t * .2; ud.rays.rotation.z = t * .6;
    for (let n = 0; n < 2 + level; n++) { const a = rand(0, 6.28); arena.particles.emit({ pos: at.clone().add(V(Math.cos(a) * 3, rand(0, 4), Math.sin(a) * 1.6)), vel: V(-Math.cos(a) * 5, rand(-1, 0), -Math.sin(a) * 2.6), color: tier.color, intensity: 2.6, size: rand(.08, .22), life: .55 }); }
    arena.shake(.08 + t * .25);
  }, ease.linear);
  if (dead()) { drop(); return false; }
  sfx('chestOpen', level);
  arena.flash(level >= 3 ? '#ffffff' : tier.color, .55 + level * .06, 600);
  arena.shake(.8 + level * .2); arena.impact(at.clone().setY(1.2), 1 + level * .3);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1, 16, 40, 1, true), arena.makePillarMaterial(tier.color));
  pillar.position.copy(at).setY(8.6); chest.add(pillar); pillar.position.sub(at);
  for (let i = 0; i <= level; i++) setTimeout(() => { if (!dead()) arena.shockwave(at, i % 2 ? tier.trim : tier.color, 7 + i * 3, 900, 2.2); }, i * 140);
  arena.particles.burst(at.clone().setY(1.3), 180 + level * 90, { speed: 9 + level * 1.5, colors: [tier.color, tier.trim, '#ffffff'], size: .16, life: 1.7, gravity: 6, drag: .9, up: 5, kind: 1, spin: 5 });
  arena.sparks.burst(at.clone().setY(1.3), 80, { speed: 13, colors: ['#ffffff', tier.color], life: .8, gravity: 10, len: .05 });
  await tween(620, k => {
    ud.lid.rotation.x = -.16 - 1.75 * k; chest.scale.set(1.06 - .06 * k, .9 + .1 * k, 1.06 - .06 * k);
    pillar.material.uniforms.uAlpha.value = Math.min(1, k) * .8; ud.rayMat.opacity = .2 + .25 * Math.min(1, k);
  }, ease.outBack);
  if (dead()) { drop(); return false; }
  // enquanto as cartas aparecem, o baú continua soltando luz
  let shining = true;
  (async () => {
    while (shining && !dead()) await tween(1000, () => {
      ud.rays.rotation.z += .004 + level * .0016;
      if (Math.random() < .5 + level * .1) arena.particles.emit({ pos: at.clone().add(V(rand(-.9, .9), 1, rand(-.4, .4))), vel: V(rand(-.5, .5), rand(1.5, 4), 0), color: Math.random() < .5 ? tier.color : tier.trim, intensity: 2.2, size: rand(.06, .18), life: rand(.8, 1.6), kind: 1, spin: 3 });
    }, ease.linear);
  })();

  // 5. as cartas saltam do baú, viradas, e se revelam uma a uma
  const from = arena.project(at.clone().setY(1.4));
  const els = cards.map((card, i) => {
    const el = document.createElement('div');
    el.className = `loot is-${card.rarity}`;
    el.style.setProperty('--k', CARD_KINDS[card.kind].color);
    el.innerHTML = `<div class="loot-in"><div class="loot-back">${powerCardBack()}</div><div class="loot-front">${powerCard(card)}</div></div>${owned[card.id] ? '' : '<span class="loot-new">Nova!</span>'}`;
    row.append(el);
    return el;
  });
  await Promise.all(els.map(async (el, i) => {
    const r = el.getBoundingClientRect();
    const dx = from.x - (r.left + r.width / 2), dy = from.y - (r.top + r.height / 2);
    el.style.opacity = 0;
    await wait(i * 170);
    sfx('whoosh');
    const anim = el.animate([
      { opacity: 1, transform: `translate(${dx}px, ${dy}px) scale(.15) rotate(${rand(-60, 60)}deg)` },
      { opacity: 1, transform: `translate(${dx * .45}px, ${dy * .2 - 130}px) scale(.8) rotate(${rand(-200, 200)}deg)`, offset: .5 },
      { opacity: 1, transform: 'none' },
    ], { duration: 820, easing: 'cubic-bezier(.3,.6,.3,1)' });
    el.style.opacity = 1;
    await anim.finished.catch(() => {});
    sfx('card');
  }));
  for (const [i, el] of els.entries()) {
    if (dead()) { drop(); return false; }
    const lv = LEVEL[cards[i].rarity];
    if (lv >= 2) { el.classList.add('is-hot'); sfx('charge'); await wait(650); } // boa carta: treme antes de virar
    await wait(220);
    el.classList.remove('is-hot');
    el.classList.add('is-up');
    sfx('reveal', lv);
    if (lv >= 2) {
      const r = el.getBoundingClientRect();
      for (let n = 0; n < 14 + lv * 6; n++) {
        const s = document.createElement('i');
        s.className = 'loot-spark';
        const a = Math.random() * 6.28, d = rand(90, 190 + lv * 30);
        s.style.left = `${r.left + r.width / 2}px`; s.style.top = `${r.top + r.height / 2}px`;
        ui.append(s);
        s.animate([{ transform: 'translate(-50%,-50%) scale(1.4)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d}px) scale(0) rotate(200deg)`, opacity: 0 }], { duration: rand(600, 1100), easing: 'cubic-bezier(.1,.7,.3,1)' }).finished.then(() => s.remove(), () => s.remove());
      }
      arena.flash(tier.color, .18, 300); arena.shake(.2 * lv);
    }
    await wait(520);
  }
  if (dead()) { drop(); return false; }
  ok.hidden = false;
  ok.focus({ preventScroll: true });
  await clicked(ok);
  sfx('card');
  shining = false;
  ui.classList.add('is-out');
  await Promise.all([wait(350), tween(350, k => chest.scale.setScalar(Math.max(.01, 1 - k)), ease.inQuad)]);
  drop();
  if (dead()) return false;
  ui.hidden = true;
  row.innerHTML = '';
  document.body.classList.remove('chest-open');
  arena.cinema(null);
  arena.darken(false, 500);
  return true;
}
