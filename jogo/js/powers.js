/* ==========================================================================
   Golpes dos Inéditos (heroes.js). Cada função de POWERS roda com `this` =
   Arena e recebe (caster, target, onHit, hits, ability). Regras da casa:
   - chamar onHit(i) exatamente `hits` vezes, com i de 0 a hits-1;
   - devolver os dois lutadores ao lugar no fim (os combos encadeiam golpes).
   ========================================================================== */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V, rand, pick, ease, tween, wait, hdr, glowSprite, canvasTexture, dispose } from './util.js';
import { sfx } from './sfx.js';
import { yarnBall, orange, chili, gear, clockFace } from './heroes3d.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .6, ...o });
const lit = (color, k = 1.2, o = {}) => std(color, { emissive: color, emissiveIntensity: k, ...o });
const glow = (color, k = 2, o = {}) => new THREE.MeshBasicMaterial({ color: hdr(color, k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, ...o });
const box = (w, h, d, r = .05) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
const lerp = THREE.MathUtils.lerp;
/* Monta um grupo a partir de [geometria, material, x, y, z, rx, ry, rz]. */
function build(...parts) {
  const g = new THREE.Group();
  for (const [geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0] of parts) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true;
    g.add(m);
  }
  return g;
}
const dirOf = (a, b) => (b.home.x >= a.home.x ? 1 : -1);

/* ================================================================ ferramentas */
export const PowerTools = {
  place(obj, pos) { if (pos) obj.position.copy(pos); this.scene.add(obj); return obj; },

  async cast(caster, color, ms = 380) { await caster.castStart(color, { ms }); caster.castEnd(); },

  trail(pos, color, color2, { size = .22, life = .4, n = 2, spread = .12, kind = 0 } = {}) {
    for (let i = 0; i < n; i++) this.particles.emit({ pos: pos.clone().add(V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(spread)), vel: V(rand(-.4, .4), rand(-.2, .6), rand(-.4, .4)), color, color2, intensity: 2.2, size: size * rand(.6, 1.2), life: life * rand(.6, 1), grow: -.5, kind, spin: 4 });
  },

  /* Arremesso em arco, girando, com rastro. */
  async hurl(obj, from, to, { ms = 480, arc = 1.4, spin = V(6, 4, 3), color = '#ffffff', color2 = color, e = ease.inQuad, size = .2, keep = false } = {}) {
    this.place(obj, from);
    let last = 0;
    await tween(ms, (k, t) => {
      const dt = (t - last) * ms / 1000; last = t;
      obj.position.lerpVectors(from, to, k);
      obj.position.y += Math.sin(k * Math.PI) * arc;
      obj.rotation.x += spin.x * dt; obj.rotation.y += spin.y * dt; obj.rotation.z += spin.z * dt;
      this.trail(obj.position, color, color2, { size });
    }, e);
    if (!keep) dispose(obj);
  },

  /* Queda com sombra crescendo no chão, para dar tempo de "ler" o golpe. */
  async drop(obj, at, { height = 13, ms = 520, spin = 0, restY = 0, shadow = 2 } = {}) {
    const mark = this.place(new THREE.Mesh(new THREE.CircleGeometry(shadow, 36), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0, depthWrite: false })), at.clone().setY(.05));
    mark.rotation.x = -Math.PI / 2;
    this.place(obj, at.clone().setY(restY + height));
    sfx('incoming');
    const r0 = obj.rotation.z;
    await tween(ms, (k, t) => {
      obj.position.y = restY + height * (1 - k);
      obj.rotation.z = r0 + spin * (1 - k);
      mark.material.opacity = .55 * t; mark.scale.setScalar(.3 + t * .7);
    }, ease.inCubic);
    dispose(mark);
  },

  pow(pos, color, { scale = 1, sound = 'slam', word, wordColor = '#ffd23a' } = {}) {
    sfx(sound);
    this.particles.emit({ pos: pos.clone(), color: '#ffffff', color2: color, intensity: 3.2, size: 2 * scale, life: .2, kind: 1, spin: 5 });
    this.particles.burst(pos, 40 * scale, { speed: 7 * scale, colors: [color, '#ffffff'], size: .13, life: .6, drag: 2.4 });
    this.sparks.burst(pos, 26 * scale, { speed: 10 * scale, colors: ['#ffffff', color], life: .4, gravity: 8, len: .04 });
    this.shockwave(pos, color, 3.4 * scale, 450);
    this.shake(.35 * scale);
    if (word) this.comicText(word, pos.clone().add(V(0, 1.2, .5)), wordColor, 2.4 * Math.sqrt(scale));
  },

  /* Passa correndo por um caminho (lista de pontos), olhando para onde vai. */
  async sprint(f, points, ms, onMove, e = ease.inOut) {
    const path = new THREE.CatmullRomCurve3([f.root.position.clone(), ...points]);
    const tan = V();
    await tween(ms, (k, t) => {
      path.getPointAt(Math.min(1, k), f.root.position);
      path.getTangentAt(Math.min(1, k), tan);
      f.root.rotation.y = Math.atan2(tan.x, tan.z);
      onMove?.(t);
    }, e);
  },

  async goHome(f, ms = 320) {
    await this.sprint(f, [f.home.clone()], ms);
    f.root.rotation.y = f.facing;
    f.posing = false;
  },

  /* Suspende o alvo (tornado, ímã, gravidade): fn recebe a altura 0→1. */
  async lift(target, height, ms, e = ease.inOut, fn) {
    const y0 = target.root.position.y, to = target.home.y + height;
    await tween(ms, (k, t) => { target.root.position.y = lerp(y0, to, k); fn?.(k, t); }, e);
  },
};

/* ================================================================ peças */
const crateTex = () => canvasTexture(128, 128, g => {
  g.fillStyle = '#c99a5b'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#e8d3a6'; g.fillRect(52, 0, 24, 128);
  g.fillStyle = '#b3261c'; g.font = '900 25px sans-serif'; g.textAlign = 'center'; g.fillText('FRÁGIL', 64, 74);
});

function makeBuilding() {
  const tex = canvasTexture(256, 512, (g, w, h) => {
    g.fillStyle = '#c9b8a2'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 10; y++) for (let x = 0; x < 5; x++) {
      g.fillStyle = Math.random() < .62 ? '#ffd98a' : '#2b3a4c'; g.fillRect(14 + x * 48, 16 + y * 50, 32, 30);
      g.fillStyle = '#8e7a66'; g.fillRect(10 + x * 48, 46 + y * 50, 40, 5);
    }
  });
  const wall = std('#ffffff', { map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: .35, roughness: .9 });
  const roof = std('#7a4a2c');
  return build([new THREE.BoxGeometry(2.6, 5.4, 2.2), [wall, wall, roof, roof, wall, wall], 0, 2.7, 0], [new THREE.BoxGeometry(2.8, .2, 2.4), roof, 0, 5.5, 0],
    [new THREE.CylinderGeometry(.4, .4, .7, 18), std('#5a8ab0'), -.6, 5.95, 0], [new THREE.BoxGeometry(.9, 1.1, .06), std('#5a3216'), 0, .55, 1.12]);
}

function makeJetski() {
  const coral = std('#ff7a59', { roughness: .25, metalness: .3 }), dark = std('#12303a', { roughness: .4 });
  return build([box(1.7, .34, .72, .16), coral, 0, .3, 0], [box(.9, .16, .6, .07), std('#2ff0c8', { roughness: .3 }), .42, .5, 0], [box(.75, .2, .34, .08), dark, -.35, .58, 0],
    [new THREE.CylinderGeometry(.04, .05, .5, 8), dark, .3, .75, 0, 0, 0, .4], [new THREE.CylinderGeometry(.03, .03, .62, 8), dark, .2, .97, 0, Math.PI / 2]);
}

function makeSafe() {
  const steel = std('#5c6b78', { metalness: .8, roughness: .35 }), brass = std('#e0b04a', { metalness: .9, roughness: .25 });
  const g = build([box(1.9, 1.9, 1.6, .1), steel, 0, .95, 0]);
  const door = new THREE.Group(); door.position.set(-.8, .95, .84);
  const face = build([box(1.6, 1.6, .14, .06), std('#73848f', { metalness: .8, roughness: .3 }), .8, 0, 0], [new THREE.TorusGeometry(.3, .04, 8, 28), brass, .8, 0, .12], [new THREE.CylinderGeometry(.1, .1, .12, 16), brass, .8, 0, .12, Math.PI / 2]);
  for (let i = 0; i < 4; i++) face.add(build([new THREE.CylinderGeometry(.025, .025, .66, 8), brass, .8, 0, .12, 0, 0, i * Math.PI / 4]));
  door.add(face); g.add(door); g.userData.door = door;
  return g;
}

function makeCapy(scale = .8) {
  const fur = std(pick(['#a9713f', '#8d5c33', '#bd8552']), { roughness: 1 }), dark = std('#5a3519');
  const g = build([new THREE.CapsuleGeometry(.42, .7, 6, 16), fur, 0, .78, 0, 0, 0, Math.PI / 2], [box(.62, .52, .5, .18), fur, .78, 1.12, 0], [box(.34, .34, .42, .13), fur, 1.08, 1.04, 0], [box(.1, .14, .3, .05), dark, 1.25, 1.1, 0]);
  for (const z of [-.2, .2]) g.add(build([new THREE.SphereGeometry(.05, 10, 8), std('#120a06'), .94, 1.26, z * 1.15], [new THREE.SphereGeometry(.09, 10, 8), dark, .6, 1.42, z]));
  g.userData.legs = [[-.42, -.22], [-.42, .22], [.42, -.22], [.42, .22]].map(([x, z]) => {
    const pivot = new THREE.Group(); pivot.position.set(x, .5, z);
    pivot.add(build([new THREE.CapsuleGeometry(.1, .24, 4, 10), dark, 0, -.22, 0])); g.add(pivot); return pivot;
  });
  g.scale.setScalar(scale);
  return g;
}

function makeBatling(color = '#3a2460') {
  const skin = std(color, { emissive: '#2a1050', emissiveIntensity: .7, side: THREE.DoubleSide });
  const g = build([new THREE.SphereGeometry(.15, 14, 10), skin], [new THREE.ConeGeometry(.05, .14, 8), skin, -.07, .16, 0], [new THREE.ConeGeometry(.05, .14, 8), skin, .07, .16, 0]);
  for (const s of [-1, 1]) { const e = glowSprite('#ff5472', .13, 2.5); e.position.set(s * .055, .03, .14); g.add(e); }
  g.userData.wings = [-1, 1].map(s => {
    const sh = new THREE.Shape(); sh.moveTo(0, .08); sh.quadraticCurveTo(s * .22, .26, s * .48, .12); sh.quadraticCurveTo(s * .36, 0, s * .34, -.12); sh.quadraticCurveTo(s * .18, 0, 0, -.08);
    const w = new THREE.Mesh(new THREE.ShapeGeometry(sh), skin); g.add(w); return { w, s };
  });
  g.userData.flap = t => g.userData.wings.forEach(({ w, s }) => { w.rotation.y = s * Math.sin(t * 34) * .9; });
  return g;
}

function makeClockBomb() {
  const red = std('#d8392b', { roughness: .3, metalness: .3 }), brass = std('#ffcf6b', { metalness: .9, roughness: .25 });
  const g = build([new THREE.CylinderGeometry(.42, .42, .26, 30), red, 0, 0, 0, Math.PI / 2], [new THREE.CylinderGeometry(.35, .35, .02, 30), std('#fffaf0'), 0, 0, .14, Math.PI / 2],
    [new THREE.SphereGeometry(.16, 14, 8, 0, 6.3, 0, 1.57), brass, -.25, .4, 0, 0, 0, .5], [new THREE.SphereGeometry(.16, 14, 8, 0, 6.3, 0, 1.57), brass, .25, .4, 0, 0, 0, -.5], [new THREE.CylinderGeometry(.03, .03, .2, 8), brass, 0, .48, 0]);
  g.userData.hand = new THREE.Group(); g.userData.hand.position.z = .16;
  g.userData.hand.add(build([new THREE.BoxGeometry(.035, .28, .01), std('#1a1014'), 0, .12, 0])); g.add(g.userData.hand);
  return g;
}

const SCRAP = [
  () => build([box(.9, 1.6, .8, .1), std('#e8ecee', { roughness: .3 }), 0, 0, 0], [box(.06, .5, .08, .02), std('#8f9aa0', { metalness: .8 }), .34, .3, .43]),
  () => build([new THREE.TorusGeometry(.45, .2, 12, 28), std('#1b1d20', { roughness: .95 })], [new THREE.CylinderGeometry(.24, .24, .16, 18), std('#aab2b6', { metalness: .9 }), 0, 0, 0, Math.PI / 2]),
  () => build([box(1.1, .3, .5, .05), std('#4a5056', { metalness: .9, roughness: .4 }), 0, .3, 0], [box(.45, .35, .4, .04), std('#4a5056', { metalness: .9 }), 0, 0, 0], [box(.8, .2, .55, .04), std('#4a5056', { metalness: .9 }), 0, -.24, 0]),
  () => build([box(1, 1, .9, .06), std('#c9503a', { roughness: .4 })], [box(.7, .45, .05, .02), std('#1d2226', { roughness: .1 }), 0, -.1, .46], [new THREE.CylinderGeometry(.05, .05, .06, 10), std('#eee'), -.25, .36, .47, 1.57], [new THREE.CylinderGeometry(.05, .05, .06, 10), std('#eee'), .25, .36, .47, 1.57]),
  () => gear(.6, 10, std('#b5642c', { metalness: .7, roughness: .5 })),
  () => build([box(1.2, .9, .16, .05), std('#2a2d33')], [new THREE.PlaneGeometry(1.05, .74), lit('#6fd8ff', .9), 0, 0, .09]),
];

/* ================================================================ golpes */
export const POWERS = {
  /* ---------------------------------------------------------------- Zica */
  async blitz(caster, target, onHit, hits) {
    const { secondary, accent } = caster.char.colors;
    const d = dirOf(caster, target), c = target.home.clone();
    caster.posing = true;
    await tween(170, k => { caster.squash(1 - .24 * k); caster.arms.forEach(a => { a.pivot.rotation.x = .9 * k; }); }, ease.outQuad);
    caster.squash(1);
    const jet = () => { for (let n = 0; n < 4; n++) this.particles.emit({ pos: caster.root.position.clone().add(V(rand(-.2, .2), rand(.1, 1.9), rand(-.2, .2))), vel: V(), color: n % 2 ? secondary : accent, intensity: 2, size: rand(.16, .36), life: .32, grow: -.6 }); };
    for (let i = 0; i < hits; i++) {
      const s = i % 2 ? -1 : 1, z = (i % 3 - 1) * .9;
      const end = c.clone().add(V(d * s * 2.5, 0, z));
      let done = false;
      sfx('whoosh');
      await this.sprint(caster, [c.clone().add(V(-d * s * .35, 0, .75)), end], 240, t => {
        jet();
        if (!done && t > .5) { done = true; this.pow(target.chest(), accent, { scale: .7, sound: 'punch' }); onHit(i); }
      });
      if (!done) onHit(i);
      await wait(50);
    }
    sfx('whoosh');
    await this.goHome(caster, 360);
    this.dust(caster.feet(), 14, .7);
  },

  async parcel(caster, target, onHit) {
    const tex = crateTex();
    const crate = build([box(.85, .85, .85, .04), std('#ffffff', { map: tex, roughness: .9 })]);
    await this.cast(caster, '#ff9a3d');
    const from = caster.hand(0).lerp(caster.hand(1), .5).add(V(0, .7, 0)), land = target.home.clone().add(V(-dirOf(caster, target) * .95, .45, .5));
    sfx('whoosh');
    await this.hurl(crate, from, land, { color: '#ffd9a0', color2: '#ff9a3d', arc: 2.2, keep: true, ms: 560, spin: V(7, 0, 5) });
    crate.rotation.set(0, .3, 0);
    // quica, para, e começa a chacoalhar
    await tween(260, (k, t) => { crate.position.y = land.y + Math.abs(Math.sin(t * Math.PI)) * .4; }, ease.linear);
    for (let i = 0; i < 3; i++) sfx('tick');
    await tween(620, (k, t) => {
      crate.rotation.z = Math.sin(t * 60) * .14 * t; crate.scale.setScalar(1 + Math.sin(t * 34) * .05 + t * .22);
      if (Math.random() < .5) this.trail(crate.position, '#fff3c4', '#ff5a1a', { n: 1, spread: .5 });
    }, ease.linear);
    const at = crate.position.clone();
    dispose(crate);
    this.explode(at.lerp(target.chest(), .4), { scale: 1.15 });
    onHit(0);
    await wait(380);
  },

  async cyclone(caster, target, onHit, hits) {
    const { secondary, accent } = caster.char.colors;
    await caster.castEnd();
    caster.posing = true;
    const c = target.home.clone(), a0 = Math.atan2(caster.home.z - c.z, caster.home.x - c.x);
    this.cinema(c.clone().add(V(-dirOf(caster, target) * 2.4, 3.1, 8.6)), c.clone().add(V(0, 2.1, 0)));
    await this.sprint(caster, [c.clone().add(V(Math.cos(a0) * 1.7, 0, Math.sin(a0) * 1.7))], 260);
    // funil: anéis de vento que giram em velocidades diferentes
    const funnel = this.place(new THREE.Group(), c);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(.7 + i * .17, .05 + i * .012, 6, 40, Math.PI * 1.5), glow(i % 2 ? accent : secondary, .9, { opacity: 0 }));
      m.position.y = .25 + i * .46; m.rotation.x = Math.PI / 2; funnel.add(m);
    }
    sfx('engine'); sfx('wave');
    const spins = hits - 1;
    let done = 0;
    await tween(1900, (k, t) => {
      const a = a0 + (t * t * .5 + t * .5) * Math.PI * 14;
      caster.root.position.set(c.x + Math.cos(a) * 1.75, 0, c.z + Math.sin(a) * 1.75);
      caster.root.rotation.y = -a;
      caster.arms.forEach(arm => { arm.pivot.rotation.x = .8; });
      for (let n = 0; n < 4; n++) this.particles.emit({ pos: caster.root.position.clone().add(V(0, rand(.1, 2), 0)), color: n % 2 ? secondary : accent, intensity: 2, size: rand(.2, .42), life: .4, grow: -.6 });
      if (Math.random() < .5) this.smoke.emit({ pos: c.clone().add(V(Math.cos(a) * 1.5, .2, Math.sin(a) * 1.5)), vel: V(0, 2.6, 0), color: '#c9b79a', size: .7, life: .9, alpha: .35 });
      funnel.children.forEach((m, i) => { m.rotation.z = -a * (1.1 - i * .05); m.material.opacity = Math.min(1, t * 3) * .6; m.position.x = Math.sin(a * .5 + i * .5) * .1 * i * .4; });
      target.root.position.y = target.home.y + ease.outCubic(t) * 2.5;
      target.root.rotation.y += .32 * t;
      if (done < spins && t > (done + 1) / (spins + .4)) { this.pow(target.chest(), accent, { scale: .7, sound: 'punch' }); onHit(done++); }
    }, ease.linear);
    while (done < spins) onHit(done++);
    tween(350, k => funnel.children.forEach(m => { m.material.opacity = .6 * (1 - k); m.scale.setScalar(1 + k); })).then(() => dispose(funnel));
    // voadora final: sobe mais que o alvo e os dois descem juntos
    const p0 = caster.root.position.clone(), apex = c.clone().add(V(-dirOf(caster, target) * .7, 5.2, .5)), y1 = target.root.position.y;
    sfx('whoosh');
    await tween(360, k => { caster.root.position.lerpVectors(p0, apex, k); caster.body.rotation.z = k * Math.PI * 2; }, ease.outCubic);
    caster.body.rotation.z = 0;
    await wait(110);
    await tween(230, k => {
      target.root.position.y = lerp(y1, target.home.y, k);
      caster.root.position.lerpVectors(apex, c.clone().add(V(-dirOf(caster, target) * .6, .9, .4)), k);
      this.trail(caster.chest(), '#ffffff', accent, { n: 4, size: .4 });
    }, ease.inCubic);
    target.root.rotation.y = target.facing;
    this.explode(target.feet().setY(.4), { scale: 1.3, colors: ['#ff9a3d', '#5dffd0'], smoke: .6 });
    this.debris(target.feet().setY(.3), 10);
    onHit(hits - 1);
    this.cinema(null);
    await this.goHome(caster, 460);
  },

  /* ---------------------------------------------------------------- Marreta */
  async sledgeSlam(caster, target, onHit) {
    const d = dirOf(caster, target);
    const big = build([new THREE.CylinderGeometry(.09, .11, 3, 12), std('#9a6a35'), 0, 1.5, 0], [box(1.5, .85, .85, .1), std('#6c747c', { metalness: .85, roughness: .3 }), 0, 3, 0], [box(.16, .9, .9, .04), std('#ffc233'), -.6, 3, 0], [box(.16, .9, .9, .04), std('#ffc233'), .6, 3, 0]);
    caster.posing = true;
    const near = target.home.clone().add(V(-d * 2.5, 0, .1));
    await this.dashTo(caster, near, 260, .5);
    this.place(big, near.clone().add(V(d * .2, .7, .25)));
    caster.twistTo = -.5 * d;
    sfx('charge');
    await tween(340, k => { big.scale.setScalar(.2 + .8 * ease.outBack(k)); big.rotation.z = d * (.2 + k * .75); caster.arms.forEach(a => { a.pivot.rotation.x = -2.8 * k; }); caster.squash(1 + .08 * k); }, ease.outQuad);
    await wait(90);
    sfx('whoosh');
    await tween(150, k => { big.rotation.z = d * lerp(.95, -1.5, k); caster.arms.forEach(a => { a.pivot.rotation.x = -2.8 + 2 * k; }); caster.squash(1.08 - .25 * k); }, ease.inCubic);
    caster.twistTo = .4 * d;
    const at = target.feet().setY(.3);
    this.pow(at, '#ffc233', { scale: 1.3, word: 'TUM!' });
    this.debris(at, 9); this.dust(at, 40, 1.2);
    this.decals.add(target.feet(), { kind: 'scorch', size: 1.8, life: 5 });
    onHit(0);
    await wait(170);
    await tween(220, k => { big.scale.setScalar(Math.max(.01, 1 - k)); caster.squash(.83 + .17 * k); }, ease.inQuad);
    dispose(big);
    caster.twistTo = 0;
    await this.dashTo(caster, caster.home.clone(), 320, .5);
    caster.posing = false;
  },

  async brickWall(caster, target, onHit) {
    const d = dirOf(caster, target);
    caster.castStart('#ffc233', { ms: 500 });
    const wall = this.place(new THREE.Group(), caster.home.clone().add(V(d * 1.15, 0, .2)));
    const mats = ['#b5532f', '#c9653c', '#9e4526'].map(c => std(c, { roughness: .95 }));
    const bricks = [];
    for (let y = 0; y < 6; y++) for (let z = 0; z < 4; z++) {
      const b = new THREE.Mesh(box(.3, .28, .56, .03), pick(mats));
      b.userData.y = .15 + y * .31; b.position.set(0, 5, (z - 1.5 + (y % 2 ? .25 : -.25)) * .6); b.castShadow = true; b.visible = false;
      wall.add(b); bricks.push(b);
    }
    await tween(620, (k, t) => bricks.forEach((b, i) => {
      const q = THREE.MathUtils.clamp(t * 2 - i / bricks.length, 0, 1);
      b.visible = q > 0; b.position.y = b.userData.y + (1 - ease.inQuad(q)) * 4;
      if (q >= 1 && !b.userData.ok) { b.userData.ok = true; if (i % 4 === 0) { sfx('card'); this.dust(wall.position, 5, .4); } }
    }), ease.linear);
    sfx('slam'); sfx('shield'); this.shake(.3);
    caster.setShield(true);
    onHit(0);
    await wait(320);
    caster.castEnd();
    await tween(380, k => { wall.position.y = -2.2 * k; }, ease.inQuad);
    dispose(wall);
  },

  async cement(caster, target, onHit) {
    const d = dirOf(caster, target);
    caster.castStart('#cfd3d4', { ms: 400 });
    const mixer = build([new THREE.SphereGeometry(.95, 24, 18), std('#ff6a3d', { roughness: .4 })], [new THREE.CylinderGeometry(.45, .8, .9, 22, 1, true), std('#ffc233', { side: THREE.DoubleSide }), 0, .95, 0], [new THREE.TorusGeometry(.95, .07, 8, 34), std('#59616a', { metalness: .7 }), 0, 0, 0, Math.PI / 2]);
    const over = target.home.clone().add(V(-d * .9, 4.6, .1));
    this.place(mixer, over.clone().add(V(-d * 4, 2, 0)));
    const p0 = mixer.position.clone();
    sfx('engine');
    await tween(520, k => { mixer.position.lerpVectors(p0, over, k); mixer.rotation.y += .2; }, ease.outCubic);
    await tween(260, k => { mixer.rotation.z = -d * 2 * k; }, ease.inOut);
    sfx('water');
    let hit = false;
    const gray = ['#aab0b2', '#8d9496', '#c4c9ca'];
    await tween(820, (k, t) => {
      mixer.rotation.y += .12;
      for (let n = 0; n < 3; n++) this.smoke.emit({ pos: target.home.clone().add(V(rand(-.25, .25), lerp(4, .9, (t * 5 + n / 3) % 1), rand(-.25, .25))), vel: V(0, -5, 0), color: pick(gray), size: rand(.5, .85), life: .42, alpha: .95, grow: .2, lift: 0 });
      if (Math.random() < .6) this.smoke.emit({ pos: target.feet().add(V(rand(-.9, .9), .15, rand(-.7, .7))), vel: V(rand(-1, 1), .4, rand(-.6, .6)), color: pick(gray), size: .7, life: .9, alpha: .9, lift: 0 });
      if (!hit && t > .35) { hit = true; this.pow(target.chest(), '#cfd3d4', { sound: 'slam', word: 'CHLAP!', wordColor: '#e8ecec' }); onHit(0); }
    }, ease.linear);
    // endurece: casca cinza que racha e cai
    const shell = this.place(new THREE.Mesh(new THREE.CapsuleGeometry(.78, 1.3, 6, 12), std('#9aa0a2', { flatShading: true, transparent: true, opacity: .85, roughness: 1 })), target.home.clone().setY(1.35));
    sfx('rumble');
    await Promise.all([tween(420, k => { shell.scale.setScalar(.8 + .2 * k); }, ease.outBack), tween(420, k => { mixer.position.y = over.y + k * 6; }, ease.inQuad)]);
    dispose(mixer);
    this.debris(target.chest(), 12, { speed: 5, size: .2, material: std('#9aa0a2', { flatShading: true }) });
    sfx('shatter');
    dispose(shell);
    caster.castEnd();
    await wait(200);
  },

  async buildingDrop(caster, target, onHit) {
    const at = target.home.clone();
    this.cinema(at.clone().add(V(-dirOf(caster, target) * 3, 2.2, 10.5)), at.clone().add(V(0, 3.4, 0)));
    const steel = std('#ffc233', { metalness: .3 });
    const crane = build([new THREE.BoxGeometry(9, .22, .22), steel], [new THREE.BoxGeometry(9, .12, .12), steel, 0, .55, 0], [new THREE.CylinderGeometry(.03, .03, 1.6, 6), std('#222'), 0, -.8, 0]);
    for (let i = 0; i < 12; i++) crane.add(build([new THREE.BoxGeometry(.08, .72, .08), steel, -4.1 + i * .75, .27, 0, 0, 0, i % 2 ? .8 : -.8]));
    const tower = makeBuilding();
    const top = at.clone().setY(8.6);
    this.place(crane, top.clone().add(V(12, 1, 0))); this.place(tower, V(top.x + 12, top.y - 6, top.z));
    sfx('siren');
    await tween(1150, (k, t) => { // entra balançando, pendurado
      crane.position.x = top.x + 12 * (1 - k); tower.position.x = crane.position.x + Math.sin(t * 9) * .4 * (1 - t); tower.position.y = top.y - 6; tower.rotation.z = Math.sin(t * 9) * .08 * (1 - t);
    }, ease.outCubic);
    const y0 = tower.position.y + 1.2;
    await tween(260, k => { tower.position.y = lerp(top.y - 6, y0, k); }, ease.outQuad); // puxa antes de soltar
    sfx('incoming');
    await tween(380, k => { tower.position.y = lerp(y0, 0, k); }, ease.inCubic);
    sfx('bigExplosion');
    onHit(0);
    target.root.visible = false;
    this.impact(target.chest(), 2.4); this.shake(1.6); this.flash('#ffe2b0', .4);
    this.dust(at, 110, 2); this.debris(at.clone().setY(.5), 20, { speed: 9, size: .34 });
    this.shockwave(at, '#ffc233', 11, 900);
    await tween(170, (k, t) => { tower.scale.set(1 + Math.sin(t * Math.PI) * .12, 1 - Math.sin(t * Math.PI) * .16, 1 + Math.sin(t * Math.PI) * .12); }, ease.linear);
    await wait(420);
    sfx('rumble');
    await tween(700, (k, t) => { tower.position.y = -6.4 * k; tower.rotation.z = Math.sin(t * 40) * .02; crane.position.y = top.y + 1 + k * 7; if (Math.random() < .6) this.dust(at.clone().add(V(rand(-1.4, 1.4), 0, rand(-1, 1))), 8, 1); }, ease.inQuad);
    target.root.visible = true;
    dispose(tower); dispose(crane);
    this.cinema(null);
  },

  /* ---------------------------------------------------------------- Duda */
  async coinToss(caster, target, onHit, hits) {
    caster.posing = true;
    const arm = caster.punchArm();
    const gold = std('#ffd23a', { metalness: .95, roughness: .2, emissive: '#7a5200', emissiveIntensity: .5 });
    for (let i = 0; i < hits; i++) {
      const x0 = arm.pivot.rotation.x;
      caster.twistTo = -.4 * arm.s;
      await tween(150, k => { arm.pivot.rotation.x = lerp(x0, .5, k); }, ease.outQuad);
      sfx('card');
      caster.twistTo = .5 * arm.s;
      tween(120, k => { arm.pivot.rotation.x = .5 - 2 * k; }, ease.outQuad);
      const coin = build([new THREE.CylinderGeometry(.24, .24, .05, 26), gold], [new THREE.TorusGeometry(.2, .025, 6, 24), gold, 0, .03, 0, Math.PI / 2]);
      await this.hurl(coin, caster.hand(caster.arms.indexOf(arm)), target.headPos(), { ms: 290, arc: .5, spin: V(26, 0, 9), color: '#fff3c4', color2: '#ffb52e', e: ease.linear });
      this.pow(target.headPos(), '#ffd23a', { scale: .7, sound: 'clang', word: i ? 'PLIM!' : null });
      onHit(i);
    }
    caster.twistTo = 0;
    await tween(180, k => { arm.pivot.rotation.x = -1.5 * (1 - k); });
    caster.posing = false;
  },

  async jetski(caster, target, onHit) {
    const d = dirOf(caster, target), c = target.home.clone();
    caster.posing = true;
    const ski = makeJetski();
    ski.position.y = 0; ski.rotation.y = -Math.PI / 2; ski.scale.setScalar(.01);
    caster.root.add(ski);
    sfx('water'); sfx('engine');
    await tween(320, k => { ski.scale.setScalar(k); caster.body.position.y = .5 * k; caster.arms.forEach(a => { a.pivot.rotation.x = -1.2 * k; }); this.splash(caster.feet(), 3); }, ease.outBack);
    const keepLift = caster.lift || 0; caster.lift = .5;
    let hit = false;
    const loop = [c.clone().add(V(-d * 1.6, 0, 1.5)), c.clone().add(V(0, .35, 0)), c.clone().add(V(d * 2.6, 0, -1)), c.clone().add(V(d * 1.4, 0, -2.6)), c.clone().add(V(-d * 3, 0, -2.3)), caster.home.clone()];
    await this.sprint(caster, loop, 1500, t => {
      ski.rotation.x = Math.sin(t * 18) * .08; caster.root.position.y = Math.max(0, caster.root.position.y);
      this.splash(caster.feet(), 5);
      if (!hit && t > .33) { hit = true; this.pow(target.chest(), '#2ff0c8', { scale: 1.3, sound: 'crash', word: 'VRUM!', wordColor: '#2ff0c8' }); this.splash(target.feet(), 50, 2); onHit(0); }
    }, ease.inOut);
    if (!hit) onHit(0);
    caster.root.rotation.y = caster.facing;
    await tween(240, k => { ski.scale.setScalar(Math.max(.01, 1 - k)); caster.lift = .5 + (keepLift - .5) * k; });
    caster.lift = keepLift;
    dispose(ski);
    caster.posing = false;
  },

  async smokeScreen(caster, target, onHit) {
    caster.castStart('#2ff0c8', { ms: 320, rise: .1 });
    await wait(300);
    sfx('explosion');
    const colors = ['#2ff0c8', '#ff7a59', '#123c4a'];
    for (let i = 0; i < 46; i++) this.smoke.emit({ pos: caster.chest().add(V(rand(-.5, .5), rand(-1, .6), rand(-.4, .5))), vel: V(rand(-2.4, 2.4), rand(0, 1.8), rand(-1.5, 1.5)), color: pick(colors), size: rand(.9, 1.7), life: rand(1, 1.9), alpha: .8 });
    caster.root.visible = false;
    await wait(520);
    caster.root.visible = true;
    caster.setShield(true);
    this.shockwave(caster.feet(), '#2ff0c8', 4);
    onHit(0);
    await caster.castEnd();
  },

  async heist(caster, target, onHit, hits) {
    const at = target.home.clone();
    this.darken(true, 300); this.tint('#061c2a', .35, 300);
    this.cinema(at.clone().add(V(-dirOf(caster, target) * 3.4, 2.8, 8.4)), at.clone().add(V(0, 1.8, 0)));
    sfx('siren');
    const beams = [-1, 1].map(s => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.3, 13, 30, 1, true), glow(s < 0 ? '#ff4a5a' : '#4a9bff', .55, { opacity: .4 }));
      cone.geometry.translate(0, -6.5, 0);
      return this.place(cone, at.clone().add(V(s * 5, 12.5, -3)));
    });
    const down = V(0, -1, 0), aim = V();
    await tween(1000, (k, t) => beams.forEach((b, i) => { // varrem a arena e travam no alvo
      const w = (1 - k) * 4; aim.copy(at).add(V(Math.sin(t * 9 + i * 2) * w, 0, Math.cos(t * 7 + i) * w * .5)).sub(b.position).normalize();
      b.quaternion.setFromUnitVectors(down, aim);
    }), ease.inOut);
    const safe = makeSafe();
    safe.rotation.y = -dirOf(caster, target) * .25;
    await this.drop(safe, at.clone().add(V(0, 0, .2)), { restY: .0, height: 14, spin: .7, ms: 540, shadow: 1.6 });
    this.pow(target.chest(), '#4a9bff', { scale: 1.4, word: 'CLANC!' }); sfx('clang');
    this.dust(at, 60, 1.4); this.shake(1);
    onHit(0);
    await wait(260);
    sfx('tick');
    await tween(420, k => { safe.userData.door.rotation.y = -2 * k; }, ease.outBack);
    this.billBurst(safe.position.clone().add(V(0, 1.2, .8)), 34, { speed: 7, gravity: 3 });
    this.sparks.burst(safe.position.clone().add(V(0, 1.2, 1)), 40, { speed: 8, colors: ['#ffd23a', '#fff3c4'], life: .7, gravity: 8 });
    await wait(330);
    dispose(safe);
    this.explode(at.clone().add(V(0, 1, .3)), { scale: 1.5 });
    this.billBurst(at.clone().add(V(0, 1.5, .4)), 40, { speed: 10, gravity: 4 });
    for (let i = 1; i < hits; i++) onHit(i);
    tween(450, k => beams.forEach(b => { b.material.opacity = .4 * (1 - k); })).then(() => beams.forEach(dispose));
    await wait(420);
    this.cinema(null); this.tint(null, 0, 400); this.darken(false, 400);
  },

  /* ---------------------------------------------------------------- Vovó Nita */
  async needles(caster, target, onHit, hits) {
    await this.cast(caster, '#ff8fd0', 300);
    const jobs = [];
    for (let i = 0; i < hits; i++) {
      const n = build([new THREE.CylinderGeometry(.045, .012, 1.9, 8), std('#e8d3a0', { metalness: .7, roughness: .25, emissive: '#7a5a1a', emissiveIntensity: .4 })], [new THREE.SphereGeometry(.11, 14, 10), lit(i % 2 ? '#a7f0ff' : '#ff8fd0', .8), 0, .97, 0]);
      const from = caster.headPos().add(V(0, .9, (i % 2 ? 1 : -1) * .8)), to = target.chest().add(V(0, i * .25, 0));
      n.quaternion.setFromUnitVectors(V(0, -1, 0), to.clone().sub(from).normalize());
      this.place(n, from);
      jobs.push((async () => {
        n.scale.setScalar(.01);
        await tween(200 + i * 170, (k, t) => { n.scale.setScalar(Math.min(1, t * 3)); n.position.y = from.y + Math.sin(t * 8) * .06; }, ease.outBack);
        sfx('whoosh');
        await tween(190, k => { n.position.lerpVectors(from, to, k); this.trail(n.position, '#ffffff', '#8dff6a', { n: 3, size: .16 }); }, ease.inQuad);
        this.pow(to, '#8dff6a', { scale: .65, sound: 'hit' });
        onHit(i);
        await wait(130); dispose(n);
      })());
    }
    await Promise.all(jobs);
  },

  async scarfWrap(caster, target, onHit) {
    caster.castStart('#ff8fd0', { ms: 320 });
    const tex = canvasTexture(256, 32, (g, w, h) => { for (let i = 0; i < 16; i++) { g.fillStyle = ['#ff8fd0', '#fff0f8', '#8e5bb0', '#a7f0ff'][i % 4]; g.fillRect(i * 16, 0, 16, h); } });
    tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = 5;
    const c = target.home.clone(), pts = [];
    const from = caster.hand(0).lerp(caster.hand(1), .5);
    pts.push(from, from.clone().lerp(c.clone().setY(1), .5).add(V(0, 1.4, .8)));
    const turns = 4.5;
    for (let i = 0; i <= 54; i++) { const q = i / 54, a = q * Math.PI * 2 * turns; pts.push(c.clone().add(V(Math.cos(a) * (.86 - q * .18), .25 + q * 2.2, Math.sin(a) * (.8 - q * .18)))); }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 260, .15, 6);
    const scarf = this.place(new THREE.Mesh(geo, std('#ffffff', { map: tex, roughness: 1 })));
    scarf.castShadow = true;
    const total = geo.index.count;
    geo.setDrawRange(0, 0);
    sfx('whoosh');
    await tween(880, k => { geo.setDrawRange(0, Math.floor(total * k / 3) * 3); target.twist.v += .25; }, ease.inOut);
    sfx('charge');
    await tween(240, k => { target.squash(1 + k * .14); });
    this.pow(target.chest(), '#ff8fd0', { scale: 1.1, sound: 'punch', word: 'APERTA!', wordColor: '#ff8fd0' });
    target.squash(.84);
    onHit(0);
    await wait(260);
    await tween(420, k => { geo.setDrawRange(Math.floor(total * k / 3) * 3, total); }, ease.inQuad);
    dispose(scarf);
    target.squash(1);
    await caster.castEnd();
  },

  async cosmicYarn(caster, target, onHit) {
    const d = dirOf(caster, target), start = caster.home.clone().add(V(-d * .3, 5.2, -1.2));
    this.tint('#2a0f4a', .4, 400); this.darken(true, 400);
    this.cinema(V(0, 3.6, 12.4), V(d * .5, 2.2, 0));
    const ball = this.place(yarnBall(1.5, '#8a4fd8'), start);
    const halo = glowSprite('#ff8fd0', 6, .9); ball.add(halo);
    sfx('charge');
    // fios de luz vêm de toda a arena e se enrolam
    await tween(1250, (k, t) => {
      ball.scale.setScalar(.05 + k * .95); ball.rotation.y += .16; ball.rotation.x += .07;
      for (let n = 0; n < 6; n++) { const a = rand(0, 6.28), r = rand(3, 5.5); const off = V(Math.cos(a) * r, Math.sin(a) * r, rand(-2, 2)); this.particles.emit({ pos: ball.position.clone().add(off), vel: off.clone().multiplyScalar(-2.1).add(V(-Math.sin(a), Math.cos(a), 0).multiplyScalar(4)), color: pick(['#ff8fd0', '#a7f0ff', '#ffe27a']), intensity: 2.4, size: rand(.08, .18), life: .45, kind: 1, spin: 3 }); }
    }, ease.outCubic);
    const ground = caster.home.clone().add(V(d * 1.7, 1.5, 0));
    await tween(340, k => { ball.position.lerpVectors(start, ground, k); }, ease.inQuad);
    sfx('slam'); this.shake(.7); this.dust(ground, 40, 1.2);
    let hit = false;
    const end = target.home.clone().add(V(d * 5.5, 1.5, 0)), roll = end.x - ground.x;
    sfx('rumble');
    await tween(1050, (k, t) => {
      ball.position.lerpVectors(ground, end, k);
      ball.position.y = 1.5 + Math.abs(Math.sin(t * 9)) * .25;
      ball.rotation.set(0, 0, -roll * k / 1.5);
      this.trail(ball.position.clone().setY(.4), '#ff8fd0', '#8a4fd8', { n: 5, size: .5, spread: .9, life: .7 });
      if (Math.random() < .4) this.dust(ball.position, 6, .8);
      if (!hit && (ball.position.x - target.home.x) * d > -.9) { hit = true; this.pow(target.chest(), '#ff8fd0', { scale: 1.8, sound: 'bigExplosion' }); this.flash('#ff8fd0', .35); this.impact(target.chest(), 2); onHit(0); }
    }, ease.inQuad);
    if (!hit) onHit(0);
    this.particles.burst(ball.position, 130, { speed: 9, colors: ['#ff8fd0', '#a7f0ff', '#ffe27a'], size: .16, life: 1.2, drag: 1.8, kind: 1, spin: 5 });
    dispose(ball);
    this.cinema(null); this.tint(null, 0, 500); await this.darken(false, 400);
  },

  /* ---------------------------------------------------------------- Capivara */
  async bellyFlop(caster, target, onHit) {
    const d = dirOf(caster, target);
    caster.posing = true;
    await tween(240, k => caster.squash(1 - .28 * k), ease.outQuad);
    sfx('boing');
    const p0 = caster.home.clone(), p1 = target.home.clone().add(V(-d * .55, 0, .25));
    await tween(640, (k, t) => {
      caster.root.position.lerpVectors(p0, p1, t); caster.root.position.y = Math.sin(t * Math.PI) * 3.4;
      caster.body.rotation.x = t * 1.35; caster.squash(1 + Math.sin(t * Math.PI) * .15);
      caster.arms.forEach(a => { a.pivot.rotation.z = a.s * (.14 + t * 1.6); });
    }, ease.linear);
    caster.squash(.66);
    const at = target.feet().setY(.4);
    this.pow(at, '#58d3ff', { scale: 1.3, word: 'PLOFT!', wordColor: '#58d3ff' });
    this.dust(at, 50, 1.3);
    onHit(0);
    await tween(260, k => caster.squash(.66 + .34 * k), ease.outBack);
    await this.dashTo(caster, caster.home.clone(), 420, 1.1);
    caster.arms.forEach(a => { a.pivot.rotation.z = a.s * .14; });
    caster.posing = false;
  },

  async oranges(caster, target, onHit, hits) {
    await this.cast(caster, '#ffa92e', 320);
    for (let i = 0; i < hits; i++) {
      const big = i === hits - 1;
      const o = orange(big ? .75 : .36), to = target.headPos().add(V(rand(-.15, .15), .1, 0));
      sfx('boing');
      await this.hurl(o, caster.headPos().add(V(0, .8, 0)), to, { ms: big ? 620 : 380, arc: big ? 4.2 : 1.8, color: '#ffe0a0', color2: '#ff9a1f', size: big ? .4 : .2 });
      this.pow(to, '#ffa92e', { scale: big ? 1.2 : .65, sound: big ? 'slam' : 'punch', word: big ? 'SUCO!' : null, wordColor: '#ffa92e' });
      this.particles.burst(to, big ? 70 : 24, { speed: 6, colors: ['#ff9a1f', '#ffd27a'], size: .15, life: .9, gravity: 12, drag: .6, up: 2, intensity: 1.4 });
      onHit(i);
      await wait(60);
    }
  },

  async hotSpring(caster, target, onHit) {
    const at = caster.home.clone();
    caster.posing = true;
    const pool = this.place(new THREE.Group(), at);
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.5, 40), std('#58d3ff', { emissive: '#1a7fb0', emissiveIntensity: .7, transparent: true, opacity: .85, roughness: .08 }));
    water.rotation.x = -Math.PI / 2; water.position.y = .3; pool.add(water);
    for (let i = 0; i < 13; i++) { const a = i / 13 * 6.28, r = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(.26, .38), 0), std('#6f6a66', { flatShading: true })); r.position.set(Math.cos(a) * 1.55, .16, Math.sin(a) * 1.55); r.castShadow = true; pool.add(r); }
    sfx('water');
    await tween(420, k => { pool.scale.setScalar(Math.max(.01, k)); caster.root.position.y = -.35 * k; caster.arms.forEach(a => { a.pivot.rotation.z = a.s * (.14 + k * 1.1); }); this.splash(at, 3); }, ease.outBack);
    let healed = false;
    await tween(1250, (k, t) => {
      if (Math.random() < .7) this.smoke.emit({ pos: at.clone().add(V(rand(-1.2, 1.2), .4, rand(-1, 1))), vel: V(0, rand(.7, 1.4), 0), color: '#eef8ff', size: rand(.5, .9), life: 1.3, alpha: .32 });
      this.trail(at.clone().add(V(rand(-1, 1), rand(.4, 2.4), rand(-.7, .7))), '#ffffff', '#5dff9e', { n: 1, size: .18, kind: 1 });
      if (!healed && t > .45) { healed = true; sfx('heal'); this.shockwave(at, '#5dff9e', 4); onHit(0); }
    }, ease.linear);
    await tween(350, k => { pool.scale.setScalar(Math.max(.01, 1 - k)); caster.root.position.y = -.35 * (1 - k); });
    dispose(pool);
    caster.root.position.copy(caster.home);
    caster.posing = false;
  },

  async stampede(caster, target, onHit, hits) {
    const d = dirOf(caster, target), c = target.home.clone();
    this.cinema(V(d * 1.2, 3.2, 11.6), V(d * 1.4, 1.3, 0));
    sfx('rumble'); this.shake(.4);
    await wait(260);
    const herd = Array.from({ length: 13 }, (_, i) => {
      const g = makeCapy(rand(.65, 1)); g.rotation.y = d > 0 ? 0 : Math.PI;
      g.userData.off = -i * .75 - rand(0, .5); g.userData.z = rand(-1.7, 1.7); g.userData.ph = rand(0, 6);
      if (i % 4 === 0) { const o = orange(.16); o.position.set(.7, 1.6, 0); g.add(o); }
      this.place(g, V(-d * 14, 0, g.userData.z));
      return g;
    });
    let done = 0;
    await tween(2300, (k, t) => {
      for (const g of herd) {
        const x = -9 + g.userData.off + t * 29, s = Math.sin(t * 60 + g.userData.ph);
        g.position.set(d * x, Math.abs(s) * .3, c.z * .5 + g.userData.z); g.rotation.z = s * .09;
        g.userData.legs.forEach((l, n) => { l.rotation.z = Math.sin(t * 60 + g.userData.ph + (n === 1 || n === 2 ? Math.PI : 0)) * .9; });
      }
      if (Math.random() < .9) this.smoke.emit({ pos: V(d * (-11 + t * 29 - rand(0, 4)), .25, rand(-1.8, 1.8)), vel: V(-d, .7, 0), color: '#b7a283', size: rand(.7, 1.2), life: 1, alpha: .5 });
      const lead = -9 + t * 29 - c.x * d;
      if (done < hits && lead > done * 2.1) { this.pow(target.chest(), '#ffa92e', { scale: .85, sound: 'punch' }); onHit(done++); this.shake(.5); }
    }, ease.linear);
    while (done < hits) onHit(done++);
    herd.forEach(dispose);
    this.cinema(null);
  },

  /* ---------------------------------------------------------------- Madame Tique-Taque */
  async clockHands(caster, target, onHit, hits) {
    await this.cast(caster, '#ffcf6b', 300);
    const brass = std('#ffcf6b', { metalness: .9, roughness: .2, emissive: '#8a5a10', emissiveIntensity: .7 });
    const pivot = this.place(new THREE.Group(), target.chest());
    const hands = [1.5, 2.1].map(len => { const g = new THREE.Group(); g.add(build([box(.16, len, .07, .03), brass, 0, len / 2 + .5, 0], [new THREE.ConeGeometry(.22, .5, 4), brass, 0, len + .7, 0])); pivot.add(g); return g; });
    sfx('tick');
    await tween(260, k => { hands[0].rotation.z = 1.7 * k; hands[1].rotation.z = -1.7 * k; pivot.scale.setScalar(Math.max(.01, k)); }, ease.outBack);
    for (let i = 0; i < hits; i++) {
      const h = hands[i % 2], s = i % 2 ? -1 : 1, r0 = h.rotation.z;
      await tween(90, k => { h.rotation.z = r0 + s * .35 * k; }, ease.outQuad);
      sfx('whoosh');
      await tween(130, k => { h.rotation.z = lerp(r0 + s * .35, -s * 1.5, k); this.trail(h.localToWorld(V(0, 2, 0)), '#fff3c4', '#ffb52e', { n: 3 }); }, ease.inQuad);
      this.pow(target.chest(), '#ffcf6b', { scale: .85, sound: 'clang' });
      onHit(i);
    }
    await tween(200, k => pivot.scale.setScalar(Math.max(.01, 1 - k)));
    dispose(pivot);
  },

  async timeBomb(caster, target, onHit) {
    await this.cast(caster, '#ffcf6b', 320);
    const bomb = makeClockBomb(), to = target.chest().add(V(0, .1, .55));
    sfx('whoosh');
    await this.hurl(bomb, caster.hand(0), to, { arc: 2, keep: true, color: '#ffe0a0', color2: '#d8392b', spin: V(10, 0, 6), ms: 520 });
    bomb.rotation.set(0, 0, 0);
    this.pow(to, '#ffcf6b', { scale: .8, sound: 'hit' });
    onHit(0);
    for (let i = 0; i < 4; i++) {
      sfx('tick');
      await tween(150, k => { bomb.userData.hand.rotation.z = -(i + k) * 1.57; bomb.rotation.z = Math.sin(k * Math.PI) * (i % 2 ? .25 : -.25); bomb.scale.setScalar(1 + Math.sin(k * Math.PI) * .15); }, ease.outBack);
    }
    await tween(260, k => { bomb.scale.setScalar(Math.max(.01, 1 - k)); bomb.position.y = to.y + k * 1.4; });
    dispose(bomb);
  },

  async rewind(caster, target, onHit) {
    caster.castStart('#7fe8ff', { ms: 420, rise: .5 });
    const dial = this.place(clockFace(2.2, '#7fe8ff'), caster.home.clone().add(V(0, 1.8, -.9)));
    sfx('charge');
    this.tint('#0a3a4a', .3, 250);
    let last = -1;
    await tween(1250, (k, t) => {
      dial.userData.hands[0].rotation.z = k * 12; dial.userData.hands[1].rotation.z = k * 50;
      dial.scale.setScalar(Math.min(1, t * 4) * (1 + Math.sin(t * 30) * .015)); dial.rotation.z = k * .6;
      if (Math.floor(t * 9) !== last) { last = Math.floor(t * 9); sfx('tick'); }
      // o tempo volta: partículas correm de fora para dentro
      for (let n = 0; n < 4; n++) { const a = rand(0, 6.28), r = rand(1.6, 2.8), off = V(Math.cos(a) * r, rand(-1, 1.6), Math.sin(a) * r); this.particles.emit({ pos: caster.chest().add(off), vel: off.clone().multiplyScalar(-2.3), color: '#ffffff', color2: '#7fe8ff', intensity: 2.2, size: rand(.08, .16), life: .4 }); }
    }, ease.inOut);
    sfx('bell'); this.flash('#7fe8ff', .35); this.shockwave(caster.feet(), '#7fe8ff', 6);
    onHit(0);
    tween(400, k => { dial.scale.setScalar(1 + k); dial.traverse(o => { if (o.material) o.material.opacity = 1 - k; }); }).then(() => dispose(dial));
    this.tint(null, 0, 400);
    await caster.castEnd();
  },

  async midnight(caster, target, onHit, hits) {
    const at = target.home.clone();
    this.darken(true, 400); this.tint('#120a2e', .4, 400);
    this.cinema(at.clone().add(V(-dirOf(caster, target) * 2.6, 2.2, 10.4)), at.clone().add(V(0, 3.2, -1)));
    const dial = this.place(clockFace(3.1), at.clone().add(V(0, 4.3, -2.4)));
    const [hour, minute] = dial.userData.hands;
    await tween(700, k => { dial.scale.setScalar(Math.max(.01, k)); minute.rotation.z = -k * 12; hour.rotation.z = -k; }, ease.outBack);
    const m0 = minute.rotation.z, h0 = hour.rotation.z;
    await tween(420, k => { minute.rotation.z = lerp(m0, -Math.PI * 4, k); hour.rotation.z = lerp(h0, 0, k); }, ease.inOut);
    for (let i = 0; i < hits; i++) {
      const last = i === hits - 1, a = i * Math.PI / 6;
      const from = dial.position.clone().add(V(Math.sin(a) * 2.5, Math.cos(a) * 2.5, .2)), to = target.chest().add(V(rand(-.2, .2), rand(-.3, .4), 0));
      const num = this.place(glowSprite('#ffcf6b', .9, 2.6), from);
      if (i % 3 === 0 || last) sfx('bell'); else sfx('tick');
      await tween(last ? 260 : 85, k => { num.position.lerpVectors(from, to, k); this.trail(num.position, '#ffffff', '#ffcf6b', { n: 3, size: .24 }); minute.rotation.z -= .05; }, ease.inQuad);
      dispose(num);
      if (last) { this.explode(to, { scale: 1.7, colors: ['#ffcf6b', '#7fe8ff'], smoke: .3 }); this.shockwave(at, '#ffcf6b', 10, 800); this.flash('#fff3c4', .45); }
      else { this.particles.emit({ pos: to, color: '#ffffff', color2: '#ffcf6b', intensity: 3, size: 1.3, life: .16, kind: 1, spin: 5 }); this.shockwave(target.feet(), '#ffcf6b', 2.6, 300); }
      onHit(i);
      await wait(last ? 350 : 45);
    }
    await tween(380, k => { dial.scale.setScalar(Math.max(.01, 1 - k)); dial.rotation.z = k * 3; }, ease.inQuad);
    dispose(dial);
    this.cinema(null); this.tint(null, 0, 400); this.darken(false, 400);
  },

  /* ---------------------------------------------------------------- Conde Soneca */
  async batBite(caster, target, onHit) {
    const d = dirOf(caster, target);
    caster.posing = true;
    sfx('flutter');
    const p0 = caster.home.clone(), up = p0.clone().add(V(d * .8, 2, .3)), neck = target.home.clone().add(V(-d * .95, .35, .35));
    await tween(380, (k, t) => { caster.root.position.lerpVectors(p0, up, k); caster.body.rotation.z = -d * Math.sin(t * Math.PI) * .3; }, ease.outCubic);
    sfx('whoosh');
    await tween(250, k => { caster.root.position.lerpVectors(up, neck, k); caster.body.rotation.z = -d * .5 * k; this.trail(caster.headPos(), '#b06bff', '#3a1a6a', { n: 3, size: .34 }); }, ease.inCubic);
    this.pow(target.headPos().add(V(0, -.45, .2)), '#ff5472', { scale: .9, sound: 'hit', word: 'NHAC!', wordColor: '#ff5472' });
    onHit(0);
    // o lanchinho: gotas de vida voltam para o Conde
    for (let i = 0; i < 16; i++) this.particles.emit({ pos: target.chest().add(V(rand(-.3, .3), rand(-.2, .5), .2)), vel: caster.headPos().sub(target.chest()).multiplyScalar(2).add(V(rand(-1, 1), rand(0, 2), rand(-1, 1))), color: '#ffb0be', color2: '#ff2a4a', intensity: 2.2, size: rand(.08, .18), life: .45 });
    await wait(240);
    const b0 = caster.root.position.clone();
    await tween(460, (k, t) => { caster.root.position.lerpVectors(b0, p0, k); caster.root.position.y += Math.sin(t * Math.PI) * 1.2; caster.body.rotation.z = -d * .5 * (1 - k); }, ease.inOut);
    caster.body.rotation.z = 0;
    caster.posing = false;
  },

  async batSwarm(caster, target, onHit, hits) {
    caster.castStart('#b06bff', { ms: 320 });
    sfx('flutter');
    const bats = Array.from({ length: 12 }, (_, i) => { const b = makeBatling(i % 3 ? '#3a2460' : '#6a3a9e'); b.userData.a = i / 12 * 6.28; b.userData.h = rand(.5, 2.4); b.userData.s = rand(.85, 1.2); return this.place(b, caster.chest()); });
    const from = caster.chest(), c = target.home.clone(), p = V();
    let done = 0;
    await tween(1750, (k, t) => {
      const go = ease.inOut(Math.min(1, t * 2.6)), out = Math.max(0, (t - .82) / .18);
      bats.forEach((b, i) => {
        const a = b.userData.a + t * 15 * b.userData.s, r = (1.25 + Math.sin(t * 20 + i) * .45) * (1 + out * 4);
        p.set(c.x + Math.cos(a) * r, b.userData.h + Math.sin(t * 14 + i) * .3 + out * 4, c.z + Math.sin(a) * r);
        b.position.lerpVectors(from, p, go); b.lookAt(c.x, b.position.y, c.z); b.userData.flap(t * 1.75 + i); b.scale.setScalar((1 - out) * 1.15 + .01);
      });
      if (Math.random() < .5) this.smoke.emit({ pos: c.clone().add(V(rand(-1, 1), rand(.3, 2), rand(-.8, .8))), vel: V(0, .5, 0), color: '#2c1a4a', size: .8, life: .8, alpha: .45 });
      if (done < hits && t > .34 + done * (.46 / hits)) { this.pow(target.chest().add(V(rand(-.4, .4), rand(-.5, .5), .2)), '#b06bff', { scale: .6, sound: 'hit' }); sfx('flutter'); onHit(done++); }
    }, ease.linear);
    while (done < hits) onHit(done++);
    bats.forEach(dispose);
    await caster.castEnd();
  },

  async bloodMoon(caster, target, onHit) {
    const at = target.home.clone();
    this.darken(true, 500); this.tint('#3a0618', .5, 500);
    this.cinema(at.clone().add(V(-dirOf(caster, target) * 2.6, 1.7, 10.6)), at.clone().add(V(0, 3.3, 0)));
    const tex = canvasTexture(512, 256, (g, w, h) => {
      g.fillStyle = '#d83a52'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(90,8,34,${rand(.15, .4)})`; g.beginPath(); g.arc(rand(0, w), rand(0, h), rand(6, 26), 0, 6.3); g.fill(); }
      // carinha dormindo
      g.strokeStyle = '#4a0a20'; g.lineWidth = 7; g.lineCap = 'round';
      for (const x of [100, 156]) { g.beginPath(); g.arc(x, 112, 14, .2, 2.94); g.stroke(); }
      g.fillStyle = '#4a0a20'; g.beginPath(); g.ellipse(128, 152, 9, 12, 0, 0, 6.3); g.fill();
    });
    const moon = new THREE.Group();
    const ballMat = std('#ffffff', { map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: .75, roughness: 1 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(2, 40, 28), ballMat); body.rotation.y = -Math.PI * 0; moon.add(body);
    const halo = glowSprite('#ff3a5a', 9, .8); halo.position.z = -1; moon.add(halo);
    const wool = std('#f2ecff', { roughness: 1 });
    const cap = build([new THREE.TorusGeometry(1.05, .24, 10, 34), wool, 0, 1.62, 0, Math.PI / 2], [new THREE.ConeGeometry(1.02, 1.9, 28), std('#5a6bd8', { roughness: 1 }), .25, 2.5, 0, 0, 0, -.3], [new THREE.SphereGeometry(.3, 16, 12), wool, .6, 3.45, 0]);
    moon.add(cap); moon.rotation.z = .12;
    this.place(moon, at.clone().add(V(0, 12, -1)));
    sfx('yawn');
    await tween(1000, (k, t) => { moon.position.y = 12 - 5.8 * k; moon.position.z = at.z - 1 + k; moon.rotation.z = .12 + Math.sin(t * 5) * .08; }, ease.outCubic);
    const zs = Array.from({ length: 4 }, (_, i) => { const z = this.emojiSprite('💤', .1); z.userData.i = i; return this.place(z, moon.position.clone()); });
    await tween(850, (k, t) => zs.forEach(z => { const q = (t * 1.2 + z.userData.i / 4) % 1; z.position.copy(moon.position).add(V(1.6 + q * 1.2, 1 + q * 1.8, .6)); z.scale.setScalar(.4 + q * 1); z.material.opacity = 1 - q; }), ease.linear);
    zs.forEach(dispose);
    sfx('incoming');
    const y0 = moon.position.y;
    await tween(420, k => { moon.position.y = lerp(y0, 1.5, k); this.trail(moon.position, '#ff8fa5', '#8a0a2a', { n: 5, size: .7, spread: 1.6 }); }, ease.inCubic);
    onHit(0);
    this.explode(at.clone().setY(.8), { scale: 1.9, colors: ['#ff3a5a', '#b06bff'], smoke: .7 });
    this.debris(at.clone().setY(.6), 14, { speed: 9, material: std('#c23048', { flatShading: true }) });
    await tween(260, k => { moon.scale.set(1 + k * .35, 1 - k * .5, 1 + k * .35); }, ease.outQuad);
    await tween(420, k => { moon.position.y = 1.5 + k * 11; moon.scale.set(1.35 - k * .4, .5 + k * .5, 1.35 - k * .4); }, ease.inQuad);
    dispose(moon);
    this.cinema(null); this.tint(null, 0, 500); this.darken(false, 500);
  },

  /* ---------------------------------------------------------------- Chef Malagueta */
  async fryPan(caster, target, onHit) {
    const d = dirOf(caster, target), arm = caster.punchArm();
    const iron = std('#2a2d31', { metalness: .7, roughness: .35 });
    const pan = build([new THREE.CylinderGeometry(.72, .6, .16, 34), iron, 0, 1.75, 0, Math.PI / 2], [new THREE.CircleGeometry(.6, 30), std('#4a5056', { metalness: .9, roughness: .2 }), 0, 1.75, .085], [box(.13, 1.2, .07, .03), std('#b3261c'), 0, .6, 0]);
    caster.posing = true;
    await this.dashTo(caster, target.home.clone().add(V(-d * 1.75, 0, .1)), 240, .4);
    this.place(pan, caster.home.clone()); // reposicionada a cada quadro na mão
    const idx = caster.arms.indexOf(arm);
    const follow = rot => { pan.position.copy(caster.hand(idx)); pan.rotation.set(0, d * 1.2, d * rot); };
    caster.twistTo = -.8 * arm.s;
    await tween(260, k => { arm.pivot.rotation.x = -2.4 * k; follow(.4 + k * .9); pan.scale.setScalar(Math.max(.01, k)); }, ease.outBack);
    sfx('whoosh');
    caster.twistTo = .8 * arm.s;
    await tween(130, k => { arm.pivot.rotation.x = -2.4 + .9 * k; follow(lerp(1.3, -1.1, k)); this.trail(pan.localToWorld(V(0, 1.75, 0)), '#ffd27a', '#ff4a2a', { n: 4, size: .3 }); }, ease.inCubic);
    this.pow(target.headPos(), '#ffb03a', { scale: 1.1, sound: 'clang', word: 'TÓIM!' });
    onHit(0);
    await tween(300, (k, t) => { follow(-1.1 + Math.sin(t * 50) * .12 * (1 - t)); }, ease.linear); // a frigideira vibra
    await tween(140, k => pan.scale.setScalar(Math.max(.01, 1 - k)));
    dispose(pan);
    caster.twistTo = 0;
    await this.dashTo(caster, caster.home.clone(), 300, .5);
    caster.posing = false;
  },

  async hotSauce(caster, target, onHit) {
    const d = dirOf(caster, target);
    const tex = canvasTexture(256, 128, g => { g.fillStyle = '#ffd23a'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#b3140c'; g.font = '900 44px sans-serif'; g.textAlign = 'center'; g.fillText('MALAGUETA', 128, 60, 240); g.font = '700 24px sans-serif'; g.fillText('por sua conta e risco', 128, 98, 236); });
    const red = std('#e0261a', { roughness: .15, emissive: '#7a0c00', emissiveIntensity: .6 });
    const bottle = build([new THREE.CylinderGeometry(.42, .42, 1.2, 26), red], [new THREE.CylinderGeometry(.425, .425, .6, 26, 1, true), std('#ffffff', { map: tex }), 0, -.1, 0], [new THREE.CylinderGeometry(.13, .4, .5, 22), red, 0, .85, 0], [new THREE.ConeGeometry(.12, .45, 16), std('#3f9a3a'), 0, 1.3, 0]);
    caster.castStart('#ff4a2a', { ms: 400 });
    const at = caster.headPos().add(V(d * .9, 1, .3));
    this.place(bottle, at);
    await tween(420, k => { bottle.scale.setScalar(Math.max(.01, k)); bottle.rotation.z = -d * 1.75 * k; }, ease.outBack);
    const nozzle = () => bottle.localToWorld(V(0, 1.5, 0));
    const to = target.chest();
    sfx('fire'); sfx('water');
    let hit = false;
    await tween(820, (k, t) => {
      const squeeze = 1 + Math.sin(t * 26) * .1; bottle.scale.set(squeeze, 1 / squeeze, squeeze);
      const n0 = nozzle();
      for (let n = 0; n < 9; n++) { // jato contínuo em arco
        const v = to.clone().sub(n0).multiplyScalar(3).add(V(rand(-.5, .5), 2 + rand(-.4, .4), rand(-.5, .5)));
        this.particles.emit({ pos: n0.clone().addScaledVector(v, rand(0, .02)), vel: v, color: '#ffb03a', color2: '#e0140a', intensity: 1.7, size: rand(.18, .38), life: .36, gravity: 12 });
      }
      if (t > .3) this.particles.emit({ pos: to.clone().add(V(rand(-.4, .4), rand(-.5, .5), .2)), vel: V(rand(-2, 2), rand(0, 3), rand(0, 2)), color: '#ffcf6a', color2: '#ff2a00', intensity: 2.2, size: rand(.2, .45), life: .5, gravity: 5 });
      if (!hit && t > .42) { hit = true; this.pow(to, '#ff4a2a', { scale: 1.1, sound: 'explosion', word: 'ARDE!', wordColor: '#ff6a3a' }); onHit(0); }
    }, ease.linear);
    await tween(220, k => bottle.scale.setScalar(Math.max(.01, 1 - k)));
    dispose(bottle);
    await caster.castEnd();
  },

  async volcano(caster, target, onHit, hits) {
    const at = target.home.clone().add(V(0, 0, -2.6));
    this.tint('#4a0a00', .4, 400); this.darken(true, 400);
    this.cinema(target.home.clone().add(V(-dirOf(caster, target) * 3.2, 3, 9.6)), target.home.clone().add(V(0, 2.4, -1)));
    const geo = new THREE.CylinderGeometry(.8, 2.7, 3.2, 20, 5, true), pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) { const s = rand(.92, 1.1); pos.setX(i, pos.getX(i) * s); pos.setZ(i, pos.getZ(i) * s); }
    geo.computeVertexNormals();
    const hill = this.place(build([geo, std('#4a2a20', { flatShading: true, side: THREE.DoubleSide, roughness: 1 }), 0, 1.6, 0], [new THREE.CircleGeometry(.85, 24), lit('#ff4a12', 2.4), 0, 2.95, 0, -Math.PI / 2]), at.clone().setY(-3.6));
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + .3; hill.add(build([new THREE.BoxGeometry(.13, 2.6, .05), lit('#ff5a1a', 2), Math.cos(a) * 1.75, 1.6, Math.sin(a) * 1.75, 0, -a + Math.PI / 2, 0])); }
    sfx('rumble');
    await tween(820, (k, t) => { hill.position.y = -3.6 * (1 - k); hill.position.x = at.x + Math.sin(t * 70) * .05; this.shake(.25); if (Math.random() < .6) this.dust(at.clone().add(V(rand(-2, 2), 0, 1.4)), 6, 1); }, ease.outCubic);
    const mouth = at.clone().setY(3.1);
    sfx('bigExplosion'); this.flash('#ff7a1a', .35); this.shake(1);
    const jobs = [];
    for (let i = 0; i < hits; i++) {
      const last = i === hits - 1;
      jobs.push((async () => {
        await wait(i * 270);
        for (let n = 0; n < 26; n++) this.particles.emit({ pos: mouth.clone(), vel: V(rand(-2, 2), rand(6, 11), rand(-1, 2)), color: '#ffe08a', color2: '#e0140a', intensity: 2, size: rand(.2, .5), life: rand(.6, 1.1), gravity: 11 });
        this.smoke.emit({ pos: mouth.clone(), vel: V(rand(-.5, .5), 2.6, 0), color: '#2a1a18', size: 1.8, life: 2, alpha: .6 });
        const to = last ? target.chest() : target.chest().add(V(rand(-.5, .5), rand(-.4, .2), .3));
        await this.hurl(chili(last ? 2.4 : 1.2), mouth, to, { ms: last ? 820 : 620, arc: last ? 5.5 : 3.6, color: '#ffd27a', color2: '#ff2a00', size: last ? .8 : .45, spin: V(9, 2, 7) });
        this.explode(to, { scale: last ? 1.5 : .6, smoke: .5 });
        onHit(i);
      })());
    }
    await Promise.all(jobs);
    await wait(260);
    await tween(560, k => { hill.position.y = -3.8 * k; }, ease.inQuad);
    dispose(hill);
    this.cinema(null); this.tint(null, 0, 500); this.darken(false, 500);
  },

  /* ---------------------------------------------------------------- Sucatron */
  async pistonPunch(caster, target, onHit) {
    const arm = caster.punchArm(), idx = caster.arms.indexOf(arm);
    caster.posing = true;
    caster.twistTo = -.5 * arm.s;
    sfx('engine');
    await tween(280, (k, t) => { arm.pivot.rotation.x = -1.55 * k; caster.squash(1 - .1 * k); caster.body.position.x = Math.sin(t * 60) * .03; }, ease.outQuad);
    const steel = std('#98a2a6', { metalness: .85, roughness: .3 });
    const glove = build([box(.85, .72, .85, .16), std('#d8452f', { roughness: .4 })], [box(.95, .16, .95, .05), steel, 0, 0, -.42]);
    const from = caster.hand(idx), to = target.chest();
    this.place(glove, from); glove.lookAt(to);
    const coils = Array.from({ length: 12 }, () => { const c = new THREE.Mesh(new THREE.TorusGeometry(.17, .04, 8, 18), steel); c.lookAt(to.clone().sub(from)); return this.place(c, from); });
    const stretch = () => coils.forEach((c, i) => c.position.lerpVectors(from, glove.position, i / coils.length));
    sfx('boing'); caster.twistTo = .5 * arm.s;
    await tween(200, k => { glove.position.lerpVectors(from, to, k); glove.scale.setScalar(.4 + k * .75); stretch(); }, ease.inQuad);
    this.pow(to, '#ffe04a', { scale: 1.1, sound: 'slam', word: 'BÓIM!' });
    onHit(0);
    await tween(330, (k, t) => { glove.position.lerpVectors(to, from, k); glove.position.y += Math.sin(t * 24) * .18 * (1 - t); glove.scale.setScalar(1.15 - k * .9); stretch(); }, ease.inOut);
    coils.forEach(dispose); dispose(glove);
    caster.twistTo = 0; caster.squash(1); caster.body.position.x = 0;
    caster.posing = false;
  },

  async upgrade(caster, target, onHit) {
    caster.castStart('#ffe04a', { ms: 400, rise: .15 });
    const parts = Array.from({ length: 7 }, (_, i) => { const o = i % 2 ? gear(.3, 9, std('#b5642c', { metalness: .7 })) : build([new THREE.CylinderGeometry(.09, .09, .5, 6), std('#98a2a6', { metalness: .9 })], [new THREE.CylinderGeometry(.18, .18, .14, 6), std('#98a2a6', { metalness: .9 }), 0, .28, 0]); o.userData.a = i / 7 * 6.28; return this.place(o, caster.chest()); });
    let last = -1;
    await tween(1000, (k, t) => {
      const r = 2.2 * (1 - ease.inCubic(t)) + .2, c = caster.chest();
      parts.forEach((o, i) => { const a = o.userData.a + t * 9; o.position.set(c.x + Math.cos(a) * r, c.y + Math.sin(t * 6 + i) * .4 * (1 - t), c.z + Math.sin(a) * r); o.rotation.x += .2; o.rotation.z += .15; });
      const b = Math.floor(t * 6); if (b !== last) { last = b; sfx(b % 2 ? 'clang' : 'tick'); this.sparks.burst(c, 14, { speed: 7, colors: ['#ffe04a', '#ffffff'], life: .35, gravity: 8 }); caster.recoil.v += 3; }
    }, ease.linear);
    parts.forEach(dispose);
    sfx('charge'); this.pow(caster.chest(), '#ffe04a', { scale: 1.1, sound: 'shield', word: 'TURBO!' });
    onHit(0);
    await caster.castEnd();
  },

  async magnet(caster, target, onHit) {
    caster.castStart('#ff5a3d', { ms: 380 });
    const red = std('#d8352a', { roughness: .35, metalness: .4 }), tip = std('#dfe5e8', { metalness: .9, roughness: .2 });
    const mag = build([new THREE.TorusGeometry(.85, .3, 14, 30, Math.PI), red, 0, .4, 0], [new THREE.CylinderGeometry(.3, .3, .6, 20), red, -.85, .1, 0], [new THREE.CylinderGeometry(.3, .3, .6, 20), red, .85, .1, 0], [new THREE.CylinderGeometry(.31, .31, .35, 20), tip, -.85, -.37, 0], [new THREE.CylinderGeometry(.31, .31, .35, 20), tip, .85, -.37, 0]);
    const at = target.home.clone().setY(6);
    this.place(mag, at.clone().setY(13));
    await tween(460, k => { mag.position.y = 13 - 7 * k; }, ease.outBack);
    sfx('charge');
    const rings = Array.from({ length: 4 }, () => { const r = new THREE.Mesh(new THREE.TorusGeometry(.9, .04, 6, 34), glow('#ff5a3d', 1.5)); r.rotation.x = Math.PI / 2; return this.place(r, at); });
    target.posing = true;
    await this.lift(target, 2.9, 720, ease.inOut, (k, t) => {
      rings.forEach((r, i) => { const q = (t * 2.4 + i / 4) % 1; r.position.y = lerp(target.root.position.y + .6, 5.4, q); r.scale.setScalar(1.2 - q * .6); r.material.opacity = Math.sin(q * Math.PI); });
      mag.position.x = at.x + Math.sin(t * 55) * .04; target.body.rotation.z = Math.sin(t * 16) * .2;
      target.arms.forEach(a => { a.pivot.rotation.x = -2.7 * k; });
    });
    rings.forEach(dispose);
    sfx('zap');
    await wait(130); // polo invertido: solta de uma vez
    await this.lift(target, 0, 210, ease.inCubic);
    target.body.rotation.z = 0; target.posing = false;
    this.pow(target.feet().setY(.3), '#ffe04a', { scale: 1.4, word: 'BLÃM!' });
    this.dust(target.feet(), 50, 1.3); this.debris(target.feet().setY(.3), 7);
    onHit(0);
    await tween(330, k => { mag.position.y = 6 + 8 * k; }, ease.inQuad);
    dispose(mag);
    await caster.castEnd();
  },

  async scrapStorm(caster, target, onHit, hits) {
    const c = caster.home.clone().setY(3.4);
    this.cinema(V(0, 3.9, 13), V(0, 2.7, 0));
    sfx('rumble'); sfx('engine');
    const junk = Array.from({ length: Math.max(8, hits + 3) }, (_, i) => { const o = SCRAP[i % SCRAP.length](); o.userData.a = i * 2.4; o.userData.r = rand(1.3, 2.3); o.userData.h = rand(-1, 1.6); o.userData.s = V(rand(-3, 3), rand(-3, 3), rand(-3, 3)); return this.place(o, caster.home.clone().setY(-1.5)); });
    const orbit = (o, t, k) => { const a = o.userData.a + t * 4.2; o.position.set(c.x + Math.cos(a) * o.userData.r, lerp(-1.5, c.y + o.userData.h, k), c.z + Math.sin(a) * o.userData.r); };
    let t0 = 0;
    await tween(1050, (k, t) => { t0 = t * 1.05; junk.forEach((o, i) => { orbit(o, t0, ease.outCubic(THREE.MathUtils.clamp(t * 1.6 - i * .05, 0, 1))); o.rotation.x += .05; o.rotation.y += .07; }); if (Math.random() < .7) this.dust(caster.feet().add(V(rand(-1.6, 1.6), 0, rand(-1, 1))), 6, .8); }, ease.linear);
    const flying = new Set();
    let alive = true;
    tween(hits * 260 + 900, (k, t) => { if (!alive) return; const now = t0 + t * (hits * .26 + .9); junk.forEach(o => { if (!flying.has(o)) { orbit(o, now, 1); o.rotation.x += .05; o.rotation.y += .07; } }); }, ease.linear);
    const jobs = [];
    for (let i = 0; i < hits; i++) {
      jobs.push((async () => {
        await wait(i * 230);
        const o = junk[i], last = i === hits - 1; flying.add(o);
        if (last) o.scale.setScalar(1.7);
        const to = target.chest().add(V(rand(-.3, .3), rand(-.3, .3), .2));
        sfx('whoosh');
        await this.hurl(o, o.position.clone(), to, { ms: last ? 480 : 340, arc: last ? 2.6 : 1.1, color: '#ffe9a0', color2: '#ff7a3d', spin: V(8, 5, 9), size: last ? .5 : .28 });
        this.pow(to, '#ffe04a', { scale: last ? 1.6 : .8, sound: last ? 'crash' : 'clang', word: last ? 'CRÁS!' : null });
        this.debris(to, last ? 12 : 3, { speed: 7, size: .18, material: std('#8a9296', { metalness: .8, flatShading: true }) });
        onHit(i);
      })());
    }
    await Promise.all(jobs);
    alive = false;
    await tween(380, k => junk.forEach(o => { if (!flying.has(o)) { o.position.y -= .25 * k; o.scale.setScalar(Math.max(.01, 1 - k)); } }), ease.inQuad);
    junk.forEach(o => { if (!flying.has(o)) dispose(o); });
    this.cinema(null);
  },

  /* ---------------------------------------------------------------- Astra */
  async starShots(caster, target, onHit, hits) {
    caster.castStart('#8f7bff', { ms: 300 });
    await wait(260);
    const jobs = [];
    for (let i = 0; i < hits; i++) jobs.push((async () => {
      await wait(i * 140);
      const star = build([new THREE.OctahedronGeometry(.26, 0), lit('#ffe9a8', 2.6)]); star.add(glowSprite('#8f7bff', 1.8, 1.6));
      sfx('card');
      const from = caster.headPos().add(V(0, .9, (i - (hits - 1) / 2) * .9)), to = target.chest().add(V(0, rand(-.3, .4), 0));
      await this.hurl(star, from, to, { ms: 400, arc: 1.5 - i * .5, color: '#ffe9a8', color2: '#8f7bff', size: .32, spin: V(4, 12, 0) });
      this.pow(to, '#8f7bff', { scale: .7, sound: 'hit' });
      onHit(i);
    })());
    await Promise.all(jobs);
    await caster.castEnd();
  },

  async gravityWell(caster, target, onHit) {
    caster.castStart('#8f7bff', { ms: 360 });
    const c = target.home.clone().setY(1.5);
    const hole = this.place(new THREE.Group(), c);
    const core = new THREE.Mesh(new THREE.SphereGeometry(.75, 32, 24), new THREE.MeshBasicMaterial({ color: '#05020e', transparent: true, opacity: .8 })); hole.add(core);
    const discs = [1.25, 1.7, 2.15].map((r, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, .05, 6, 60, Math.PI * 1.6), glow(['#ffe9a8', '#ffd9f4', '#8f7bff'][i], 1.8)); m.rotation.x = Math.PI / 2 + .25; hole.add(m); return m; });
    sfx('rumble');
    target.posing = true;
    await tween(1000, (k, t) => {
      hole.scale.setScalar(.2 + k); discs.forEach((m, i) => { m.rotation.z += .16 + i * .05; });
      target.squash(1 + Math.sin(t * 30) * .05 + k * .18); target.root.position.y = target.home.y + k * .7;
      for (let n = 0; n < 5; n++) { const a = rand(0, 6.28), r = rand(2, 3.6), off = V(Math.cos(a) * r, rand(-1, 1.4), Math.sin(a) * r); this.particles.emit({ pos: c.clone().add(off), vel: off.clone().multiplyScalar(-2).add(V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(4)), color: '#ffe9a8', color2: '#8f7bff', intensity: 2.2, size: rand(.08, .18), life: .45 }); }
    }, ease.inQuad);
    // colapso: some num ponto e esmaga o alvo contra o chão
    await tween(150, k => { hole.scale.setScalar(Math.max(.01, 1.2 * (1 - k))); target.root.position.y = target.home.y + .7 * (1 - k); }, ease.inCubic);
    dispose(hole);
    target.squash(.55);
    this.pow(c, '#8f7bff', { scale: 1.6, sound: 'bigExplosion' }); this.flash('#8f7bff', .25); this.dust(target.feet(), 40, 1.3);
    onHit(0);
    await tween(340, k => target.squash(.55 + .45 * k), ease.outBack);
    target.posing = false;
    await caster.castEnd();
  },

  async starMark(caster, target, onHit) {
    caster.castStart('#ffd9f4', { ms: 420 });
    const sign = this.place(new THREE.Group(), target.home.clone().setY(6));
    const pts = Array.from({ length: 7 }, (_, i) => V(Math.cos(i * 2.69) * 1.5, Math.sin(i * 2.69) * 1.1, 0));
    for (const p of pts) { const s = glowSprite('#ffe9a8', .7, 2.6); s.position.copy(p); s.visible = false; sign.add(s); }
    const lines = pts.slice(1).map((p, i) => { const a = pts[i], m = new THREE.Mesh(new THREE.BoxGeometry(a.distanceTo(p), .025, .025), glow('#8f7bff', 1.8)); m.position.copy(a).lerp(p, .5); m.rotation.z = Math.atan2(p.y - a.y, p.x - a.x); m.visible = false; sign.add(m); return m; });
    for (let i = 0; i < pts.length; i++) { sign.children[i].visible = true; if (i) lines[i - 1].visible = true; sfx('hover'); await wait(85); } // desenha a constelação
    sfx('incoming');
    const y0 = sign.position.y, to = target.chest();
    await tween(380, k => { sign.position.set(to.x, lerp(y0, to.y, k), to.z + .5 * k); sign.scale.setScalar(1 - .6 * k); sign.rotation.z = k * 3; this.trail(sign.position, '#ffd9f4', '#8f7bff', { n: 4, size: .34, spread: .5 }); }, ease.inCubic);
    dispose(sign);
    this.pow(to, '#ffd9f4', { scale: 1.1, sound: 'slam' });
    sfx('bell');
    onHit(0);
    await wait(200);
    await caster.castEnd();
  },

  async supernova(caster, target, onHit) {
    const at = target.home.clone();
    this.darken(true, 600); this.tint('#05010f', .65, 600);
    this.cinema(at.clone().add(V(-dirOf(caster, target) * 4, 2.6, 10)), at.clone().add(V(-dirOf(caster, target) * .6, 2.8, 0)));
    const star = this.place(new THREE.Group(), at.clone().setY(4.6));
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), new THREE.MeshBasicMaterial({ color: hdr('#ffe9a8', 2.4) })); star.add(core);
    const halo = glowSprite('#ffb0e8', 6, 1.2); star.add(halo);
    const rings = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.TorusGeometry(1.7 + i * .5, .035, 6, 70), glow(['#ffe9a8', '#ffd9f4', '#8f7bff'][i], 1.8)); m.rotation.set(i, i * 1.4, 0); star.add(m); return m; });
    sfx('charge');
    await tween(1500, (k, t) => { // engole a luz da arena
      core.scale.setScalar(.15 + k * 1.15 + Math.sin(t * 44) * .04 * t); halo.scale.setScalar(2 + k * 6);
      rings.forEach((m, i) => { m.rotation.x += .03 + i * .015; m.rotation.y += .05; m.scale.setScalar(.3 + k * .8); });
      for (let n = 0; n < 8; n++) { const a = rand(0, 6.28), b = rand(-1, 1), r = rand(4, 7.5), off = V(Math.cos(a) * r, b * r * .6, Math.sin(a) * r); this.particles.emit({ pos: star.position.clone().add(off), vel: off.multiplyScalar(-1.9), color: pick(['#ffffff', '#ffe9a8', '#b9a8ff']), intensity: 2.4, size: rand(.08, .2), life: .5 }); }
      this.shake(.12 + t * .22);
    }, ease.inQuad);
    sfx('whoosh');
    await tween(300, k => { star.scale.setScalar(1 - .9 * k); star.position.y = lerp(4.6, 1.7, k); }, ease.inCubic); // o silêncio antes
    await wait(220);
    const boom = this.place(new THREE.Mesh(new THREE.SphereGeometry(1, 44, 30), glow('#ffe0c0', 1.5, { opacity: .95 })), star.position);
    const shell = this.place(new THREE.Mesh(new THREE.SphereGeometry(1, 44, 30), glow('#8f7bff', 1.1, { opacity: .6 })), star.position);
    dispose(star);
    this.flash('#ffffff', .9, 700);
    this.explode(target.chest(), { scale: 2.4, colors: ['#ffe9a8', '#ffb0e8', '#8f7bff'], smoke: .2 });
    onHit(0);
    for (let i = 0; i < 3; i++) this.shockwave(at, ['#ffffff', '#ffb0e8', '#8f7bff'][i], 12 + i * 5, 800 + i * 260);
    this.particles.burst(at.clone().setY(1.6), 240, { speed: 14, colors: ['#ffffff', '#ffe9a8', '#ffb0e8', '#8f7bff'], size: .18, life: 1.8, drag: 1.1, kind: 1, spin: 4 });
    await tween(800, k => { boom.scale.setScalar(.4 + k * 5.5); boom.material.opacity = .95 * (1 - k); shell.scale.setScalar(.4 + k * 8); shell.material.opacity = .6 * (1 - k); }, ease.outCubic);
    dispose(boom); dispose(shell);
    this.cinema(null); this.tint(null, 0, 700); await this.darken(false, 600);
  },
};

/* Respingos d'água (jet ski e fonte termal). */
PowerTools.splash = function splash(pos, n = 6, scale = 1) {
  for (let i = 0; i < n; i++) this.particles.emit({ pos: pos.clone().add(V(rand(-.5, .5), .15, rand(-.4, .4))), vel: V(rand(-2, 2) * scale, rand(1.5, 4.5) * scale, rand(-1.6, 1.6) * scale), color: '#e0fbff', color2: '#3ec8ff', intensity: 1.4, size: rand(.12, .3), life: rand(.35, .7), gravity: 12 });
};

/* A contagem regressiva zerou. */
PowerTools.doomBlast = function doomBlast(side) {
  const f = this.fighters[side];
  if (!f) return;
  this.explode(f.chest(), { scale: 1.6, colors: ['#ffcf6b', '#b06bff'] });
  this.comicText('TEMPO!', f.headPos().add(V(0, .9, .4)), '#ffcf6b', 3);
};
