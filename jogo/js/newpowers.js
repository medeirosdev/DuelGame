/* ==========================================================================
   Golpes da leva nova. Mesmas regras de powers.js: `this` = Arena, recebem
   (caster, target, onHit, hits, ability), chamam onHit(i) exatamente `hits`
   vezes e devolvem os dois lutadores ao lugar no fim.
   ========================================================================== */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V, rand, pick, ease, tween, wait, hdr, glowSprite, canvasTexture, dispose, freeze, reduceMotion } from './util.js';
import { sfx } from './sfx.js';
import { ghost, poolBall, iceShard } from './newparts.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .6, ...o });
const lit = (color, k = 1.2, o = {}) => std(color, { emissive: color, emissiveIntensity: k, ...o });
const glow = (color, k = 2, o = {}) => new THREE.MeshBasicMaterial({ color: hdr(color, k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, ...o });
const lerp = THREE.MathUtils.lerp;
const dirOf = (a, b) => (b.home.x >= a.home.x ? 1 : -1);
const ICE = () => std('#c8f1ff', { emissive: '#3aa8ff', emissiveIntensity: .6, roughness: .08, metalness: .1, transparent: true, opacity: .86, flatShading: true });

/* Bola de futebol em gomos. */
function football(r = .28) {
  const tex = canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#fbfbf6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#151515';
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
      const x = (i + (j % 2) * .5) * w / 6, y = (j + .5) * h / 3;
      g.beginPath(); for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; g.lineTo(x + Math.cos(a) * 11, y + Math.sin(a) * 11); } g.fill();
    }
  });
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), std('#ffffff', { map: tex, roughness: .5, flatShading: true }));
  m.castShadow = true;
  return m;
}

/* Taça: copa, alças e base. */
function trophy(scale = 1, color = '#ffd23a', shine = .15) {
  const gold = std(color, { metalness: .9, roughness: .22, emissive: color, emissiveIntensity: shine });
  const g = new THREE.Group();
  const add = (geo, x, y, z) => { const m = new THREE.Mesh(geo, gold); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  add(new THREE.CylinderGeometry(.42, .2, .55, 26), 0, .95, 0);
  add(new THREE.CylinderGeometry(.06, .08, .35, 12), 0, .5, 0);
  add(new THREE.CylinderGeometry(.26, .3, .14, 20), 0, .28, 0);
  add(new RoundedBoxGeometry(.5, .22, .5, 2, .04), 0, .1, 0);
  for (const s of [-1, 1]) add(new THREE.TorusGeometry(.17, .035, 8, 18, Math.PI * 1.3), s * .46, 1.0, 0).rotation.z = s > 0 ? -Math.PI * .6 : Math.PI * 1.6;
  g.scale.setScalar(scale);
  return g;
}

/* Bandeira listrada num mastro. */
function flagPole(a, b, h = 2.4) {
  const tex = canvasTexture(128, 128, (g, w) => { for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(0, i * w / 4, w, w / 4 + 1); } });
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, h, 8), std('#d9d9d9', { metalness: .7 }));
  pole.position.y = h / 2; g.add(pole);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1, .7), std('#ffffff', { map: tex, side: THREE.DoubleSide }));
  cloth.position.set(.5, h - .38, 0); g.add(cloth);
  g.userData.cloth = cloth;
  return g;
}

export const NEW_POWERS = {
  /* ================================================================ Kaio Zênite */
  async zenithTap(caster, target, onHit) {
    const d = dirOf(caster, target), C = caster.char.colors;
    caster.posing = true;
    const behind = target.home.clone().add(V(d * 1.25, 0, -.15));
    sfx('whoosh');
    this.particles.burst(caster.chest(), 40, { speed: 5, colors: [C.secondary, '#ffffff'], size: .12, life: .5 });
    caster.root.visible = false;
    await wait(160);
    caster.root.position.copy(behind);
    caster.root.rotation.y = d > 0 ? -Math.PI / 2 : Math.PI / 2;
    caster.root.visible = true;
    this.particles.burst(caster.chest(), 40, { speed: 5, colors: [C.secondary, '#ffffff'], size: .12, life: .5 });
    const arm = caster.punchArm();
    await tween(140, k => { arm.pivot.rotation.x = -1.6 * k; }, ease.outQuad);
    const at = target.chest();
    this.shockwave(at, C.secondary, 3.2, 420);
    this.pow(at, C.secondary, { scale: 1.1, sound: 'punch', word: pick(['TOC.', 'LONGE DEMAIS?', 'AQUI ATRÁS']) , wordColor: C.secondary });
    this.impact(at, 1.2);
    onHit(0);
    await wait(260);
    caster.root.visible = false;
    await wait(120);
    caster.root.position.copy(caster.home);
    caster.root.rotation.y = caster.facing;
    arm.pivot.rotation.x = 0;
    caster.root.visible = true;
    this.particles.burst(caster.chest(), 30, { speed: 4, colors: [C.secondary, '#ffffff'], size: .1, life: .45 });
    caster.posing = false;
  },

  async spaceFold(caster, target, onHit, hits = 1) {
    const C = caster.char.colors, c = target.chest();
    caster.castStart(C.secondary, { ms: 420, rise: .4 });
    sfx('rumble');
    const g = this.place(new THREE.Group(), c);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(1.6, 40, 28), glow('#9fd8ff', .35, { opacity: .5 }));
    g.add(lens);
    const grid = new THREE.Mesh(new THREE.SphereGeometry(1.65, 18, 12), new THREE.MeshBasicMaterial({ color: hdr(C.secondary, 1.3), wireframe: true, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }));
    g.add(grid);
    const rings = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.TorusGeometry(2.2 + i * .4, .03, 6, 70), glow(i % 2 ? C.accent : C.secondary, 1.5)); m.rotation.set(i * 1.1, i * .7, 0); g.add(m); return m; });
    target.posing = true;
    await tween(900, (k, t) => {
      const s = 1 - k * .72;
      g.scale.setScalar(s);
      rings.forEach((r, i) => { r.rotation.x += .08 + i * .03; r.rotation.y += .05; r.scale.setScalar(1.4 - k); });
      grid.rotation.y += .05;
      target.squash(1 - k * .45); target.root.scale.x = 1 - k * .3;
      target.root.position.y = target.home.y + k * .6;
      for (let n = 0; n < 4; n++) { const a = rand(0, 6.28), r = rand(2.5, 4), off = V(Math.cos(a) * r, rand(-1.2, 1.2), Math.sin(a) * r); this.particles.emit({ pos: c.clone().add(off), vel: off.multiplyScalar(-2.4), color: '#ffffff', color2: C.secondary, intensity: 2.2, size: rand(.06, .14), life: .4 }); }
      this.shake(.05 + t * .2);
    }, ease.inCubic);
    sfx('whoosh');
    await wait(120);
    // solta tudo de uma vez
    dispose(g);
    target.root.scale.x = 1;
    this.flash(C.secondary, .4, 350);
    sfx('bigExplosion');
    this.shockwave(c, C.secondary, 9, 700, 2.2);
    this.shockwave(c, '#ffffff', 5, 450);
    this.particles.burst(c, 160, { speed: 13, colors: ['#ffffff', C.secondary, C.accent], size: .14, life: .9, drag: 1.2, intensity: 3 });
    for (let i = 0; i < hits; i++) onHit(i);
    await tween(320, k => { target.squash(.55 + .45 * k); target.root.position.y = target.home.y + .6 * (1 - k); }, ease.outBack);
    target.posing = false;
    await caster.castEnd();
  },

  async infiniteWall(caster, target, onHit) {
    const C = caster.char.colors;
    caster.castStart(C.secondary, { ms: 500, rise: .3 });
    sfx('shield');
    const g = this.place(new THREE.Group(), caster.home.clone().setY(1.4));
    const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 2), new THREE.MeshBasicMaterial({ color: hdr(C.secondary, 1.2), wireframe: true, transparent: true, opacity: .0, blending: THREE.AdditiveBlending, depthWrite: false }));
    const veil = new THREE.Mesh(new THREE.SphereGeometry(1.65, 32, 24), glow(C.secondary, .35, { opacity: 0 }));
    g.add(shell, veil);
    // pedrinhas que tentam chegar perto e nunca encostam
    const pebbles = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(.1, 0), std('#7a7a86')); const a = rand(0, 6.28), b = rand(-.8, .8); m.userData.dir = V(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)); g.add(m); return m; });
    await tween(1100, (k, t) => {
      shell.material.opacity = .75 * Math.sin(t * Math.PI * .5 + .2);
      veil.material.opacity = .4 * Math.min(1, t * 2);
      shell.rotation.y += .02; shell.rotation.x += .01;
      pebbles.forEach((p, i) => { const r = 4.4 - 2.6 * (1 - Math.pow(1 - t, 3)) ; p.position.copy(p.userData.dir).multiplyScalar(Math.max(1.85, r)); p.rotation.x += .2; });
    }, ease.linear);
    sfx('bell');
    this.comicText('∞', caster.headPos().add(V(0, 1.2, .4)), C.secondary, 2.6);
    onHit(0);
    await tween(420, k => { shell.material.opacity = .75 * (1 - k); veil.material.opacity = .4 * (1 - k); g.scale.setScalar(1 + k * .3); }, ease.inQuad);
    dispose(g);
    await caster.castEnd();
  },

  async zenith(caster, target, onHit, hits = 1) {
    const C = caster.char.colors, at = target.home.clone(), d = dirOf(caster, target);
    this.darken(true, 600); this.tint('#03051a', .7, 700);
    sfx('siren');
    // tomada 1: ele erguendo a mão, os anéis abrindo no céu
    this.cinema(caster.home.clone().add(V(-d * 2.2, .6, 5)), caster.headPos().add(V(0, 2.2, 0)));
    const charging = caster.castStart(C.secondary, { rise: 1.2, ms: 1200, swirl: 140 });
    const sky = this.place(new THREE.Group(), at.clone().setY(9));
    const rings = Array.from({ length: 6 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(1.2 + i * .9, .05 + i * .01, 6, 120), glow(i % 2 ? C.accent : i % 3 ? '#ffffff' : C.secondary, 1.5, { opacity: 0 }));
      m.rotation.x = Math.PI / 2; sky.add(m); return m;
    });
    const runes = new THREE.Mesh(new THREE.RingGeometry(5.6, 6.1, 64), new THREE.MeshBasicMaterial({ color: hdr(C.secondary, 1.4), transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, map: canvasTexture(512, 64, (g, w, h) => { g.fillStyle = '#fff'; g.font = '700 40px serif'; for (let i = 0; i < 24; i++) g.fillText('✦◇✧△○'[i % 5], i * w / 24, 46); }) }));
    runes.rotation.x = Math.PI / 2; sky.add(runes);
    const eye = glowSprite('#ffffff', 2, 2.4); sky.add(eye);
    sfx('charge');
    let wide = false;
    await tween(1700, (k, t) => {
      if (!wide && t > .45) { wide = true; this.cinema(V(at.x * .3 - d * 3, 2, 15), at.clone().setY(5)); }
      rings.forEach((m, i) => { m.material.opacity = Math.min(.9, t * 2 - i * .12); m.rotation.z += (i % 2 ? -1 : 1) * (.01 + i * .004); m.scale.setScalar(.4 + k * .8); });
      runes.material.opacity = Math.max(0, t * 1.5 - .5) * .8; runes.rotation.z -= .006;
      eye.scale.setScalar(1 + k * 4);
      this.shake(.05 + t * .2);
    }, ease.inOut);
    await charging;
    // o tempo para
    if (!reduceMotion) freeze(500, .08);
    sfx('bell');
    this.flash('#ffffff', .35, 300);
    await wait(250);
    // a coluna de estrela desce
    this.cinema(V(at.x - d * 7.5, 2.6, 12), at.clone().setY(2.8));
    sfx('incoming');
    const col = this.place(new THREE.Mesh(new THREE.CylinderGeometry(.75, .95, 14, 32, 1, true), glow(C.secondary, 1, { opacity: 0 })), at.clone().setY(7));
    const core = this.place(new THREE.Mesh(new THREE.CylinderGeometry(.2, .3, 14, 20, 1, true), glow('#ffffff', 1.5, { opacity: 0 })), at.clone().setY(7));
    // a coluna desce do céu até o chão
    await tween(420, k => { col.material.opacity = .32 * k; core.material.opacity = .8 * k; col.position.y = core.position.y = 7 + 14 * (1 - k); }, ease.inCubic);
    this.flash('#ffffff', .55, 600);
    sfx('bigExplosion'); sfx('thunder'); sfx('slam');
    this.explode(target.chest(), { scale: 1.5, colors: ['#ffffff', C.secondary, C.accent], smoke: .3 });
    for (let i = 0; i < 3; i++) this.shockwave(at, [C.secondary, '#ffffff', C.accent][i], 10 + i * 5, 700 + i * 250, 2.2);
    this.scar(at, 'crater', 2.6);
    this.debris(at.clone().setY(.4), 10, { speed: 10 });
    for (let i = 0; i < hits; i++) onHit(i);
    this.shake(1.8);
    this.particles.burst(at.clone().setY(1.5), 160, { speed: 15, colors: ['#ffffff', C.secondary, C.accent], size: .15, life: 1.3, drag: .8, intensity: 2.4 });
    await tween(800, k => { col.material.opacity = .32 * (1 - k); core.material.opacity = .8 * (1 - k); col.scale.x = col.scale.z = 1 + k * 1.4; rings.forEach(m => { m.material.opacity *= .92; }); runes.material.opacity *= .9; }, ease.outCubic);
    dispose(col); dispose(core); dispose(sky);
    this.cinema(null); this.tint(null, 0, 700); await this.darken(false, 600);
    await caster.castEnd();
  },

  /* ================================================================ Lúcio Lanterna */
  async wisps(caster, target, onHit, hits = 3) {
    caster.castStart('#8dffb4', { ms: 300 });
    await wait(200);
    await Promise.all(Array.from({ length: hits }, async (_, i) => {
      await wait(i * 150);
      const w = ghost(i % 2 ? '#c7a8ff' : '#8dffb4', .7);
      sfx('whoosh');
      const from = caster.hand(caster.side === 0 ? 0 : 1), to = target.chest().add(V(0, rand(-.2, .4), rand(-.3, .3)));
      w.lookAt(to);
      await this.hurl(w, from, to, { ms: 520, arc: 1.2 + i * .4, color: '#8dffb4', color2: '#1d3a2a', size: .26, spin: V(0, 0, 0), e: ease.inOut });
      this.pow(to, '#8dffb4', { scale: .6, sound: 'hit' });
      onHit(i);
    }));
    await caster.castEnd();
  },

  async ghostHounds(caster, target, onHit, hits = 3) {
    const d = dirOf(caster, target);
    caster.castStart('#8dffb4', { ms: 380 });
    sfx('roar');
    await Promise.all(Array.from({ length: hits }, async (_, i) => {
      await wait(i * 180);
      const hound = new THREE.Group();
      const mat = std('#8dffb4', { emissive: '#8dffb4', emissiveIntensity: .9, transparent: true, opacity: .75, depthWrite: false });
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(.22, .6, 6, 12), mat); body.rotation.z = Math.PI / 2; hound.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(.2, 14, 10), mat); head.position.set(.5, .15, 0); hound.add(head);
      const snout = new THREE.Mesh(new THREE.ConeGeometry(.1, .25, 8), mat); snout.position.set(.7, .1, 0); snout.rotation.z = -Math.PI / 2; hound.add(snout);
      for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(.06, .18, 6), mat); ear.position.set(.45, .38, s * .1); hound.add(ear); const eye = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 8), lit('#ffffff', 2)); eye.position.set(.64, .2, s * .08); hound.add(eye); }
      hound.add(glowSprite('#8dffb4', 1.4, 1));
      hound.scale.x = d;
      const z = (i - 1) * .7, from = caster.home.clone().add(V(d * .6, .5, z)), to = target.home.clone().add(V(-d * .2, .9, z * .3));
      this.place(hound, from);
      this.dust(from.clone().setY(0), 10, .6);
      await tween(480, (k, t) => {
        hound.position.lerpVectors(from, to, k); hound.position.y += Math.abs(Math.sin(t * Math.PI * 3)) * .5;
        if (Math.random() < .6) this.smoke.emit({ pos: hound.position.clone(), vel: V(-d, .4, 0), color: '#2f6a4a', size: .5, life: .6, alpha: .3 });
      }, ease.inQuad);
      sfx('punch');
      this.pow(target.chest(), '#8dffb4', { scale: .7, sound: 'hit', word: i === hits - 1 ? 'NHAC!' : undefined, wordColor: '#8dffb4' });
      onHit(i);
      await tween(200, k => { hound.scale.setScalar(1 - k); hound.scale.x = d * (1 - k); }, ease.inQuad);
      dispose(hound);
    }));
    await caster.castEnd();
  },

  async spiritParade(caster, target, onHit, hits = 5) {
    const d = dirOf(caster, target), at = target.home.clone();
    this.darken(true, 500); this.tint('#04140c', .55, 600);
    this.cinema(V(at.x - d * 1, 2.2, 12), at.clone().setY(1.8));
    caster.castStart('#8dffb4', { ms: 800, rise: .8, swirl: 120 });
    sfx('roar');
    await wait(500);
    // a lanterna abre: um rio de almas, máscaras e lanternas atravessa o adversário
    const spirits = [];
    const masks = ['😈', '👺', '👹', '💀', '🎭'];
    for (let i = 0; i < 26; i++) {
      const g = i % 5 === 0
        ? (() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTexture(128, 128, (c, w) => { c.font = '96px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(masks[(i / 5) % masks.length], w / 2, w / 2 + 6); }), transparent: true, depthWrite: false })); s.scale.setScalar(1.1); return s; })()
        : ghost(pick(['#8dffb4', '#c7a8ff', '#9fe8ff']), rand(.8, 1.4));
      g.userData = { z: rand(-2.2, 2.2), y: rand(.6, 3.2), delay: i * .028, speed: rand(.9, 1.2), wob: rand(0, 6) };
      this.place(g, caster.home.clone().add(V(-d * 2, g.userData.y, g.userData.z)));
      spirits.push(g);
    }
    let hit = 0;
    await tween(2400, (k, t) => {
      spirits.forEach(s => {
        const q = THREE.MathUtils.clamp((t - s.userData.delay) * s.userData.speed * 1.6, 0, 1);
        s.position.x = lerp(caster.home.x - d * 2, at.x + d * 6, q);
        s.position.y = s.userData.y + Math.sin(t * 12 + s.userData.wob) * .25;
        s.position.z = s.userData.z + Math.sin(t * 7 + s.userData.wob) * .3;
        s.visible = q > 0 && q < 1;
      });
      const want = Math.min(hits, Math.floor((t - .2) / .7 * hits) + 1);
      while (t > .2 && hit < want) { this.pow(target.chest().add(V(0, rand(-.3, .5), 0)), '#8dffb4', { scale: .8, sound: 'hit' }); onHit(hit++); }
      if (Math.random() < .5) this.smoke.emit({ pos: at.clone().add(V(rand(-1, 1), rand(.5, 2.5), rand(-1, 1))), vel: V(d * 2, .3, 0), color: '#1d4a32', size: 1, life: .8, alpha: .25 });
    }, ease.linear);
    while (hit < hits) onHit(hit++);
    spirits.forEach(dispose);
    this.flash('#8dffb4', .3, 400);
    this.shockwave(at, '#8dffb4', 7, 600);
    this.cinema(null); this.tint(null, 0, 600); await this.darken(false, 500);
    await caster.castEnd();
  },

  /* ================================================================ Sinuca Master */
  async cueShot(caster, target, onHit) {
    const d = dirOf(caster, target);
    caster.posing = true;
    caster.twistTo = -.6;
    await tween(260, k => { caster.squash(1 - .12 * k); caster.body.rotation.x = .35 * k; }, ease.outQuad);
    const ball = poolBall(0, .24), from = caster.chest().add(V(d * .9, -.3, 0)), to = target.chest();
    sfx('clang');
    caster.twistTo = .4;
    await tween(90, k => { caster.body.rotation.x = .35 - .2 * k; }, ease.inQuad);
    await this.hurl(ball, from, to, { ms: 260, arc: .1, color: '#ffffff', color2: '#ffd23a', size: .18, spin: V(0, 0, 20), e: ease.linear });
    this.pow(to, '#ffd23a', { scale: .9, sound: 'punch', word: 'TOC!' });
    onHit(0);
    caster.twistTo = 0;
    await tween(240, k => { caster.squash(.88 + .12 * k); caster.body.rotation.x = .15 * (1 - k); }, ease.outQuad);
    caster.posing = false;
  },

  async ricochet(caster, target, onHit, hits = 3) {
    const d = dirOf(caster, target), c = target.chest();
    caster.posing = true;
    caster.twistTo = -.5;
    await tween(240, k => { caster.body.rotation.x = .3 * k; }, ease.outQuad);
    sfx('clang');
    caster.twistTo = .4;
    const ball = this.place(poolBall(3, .24), caster.chest().add(V(d * .9, -.3, 0)));
    const cushions = [V(c.x - d * .5, 1, -3.2), V(c.x + d * 2.4, 1.2, 1.8), V(c.x - d * 1.2, 2.6, 2.6)];
    let p = ball.position.clone();
    for (let i = 0; i < hits; i++) {
      const wall = cushions[i % cushions.length];
      for (const [a, b] of [[p, wall], [wall, target.chest()]]) {
        await tween(170, k => { ball.position.lerpVectors(a, b, k); ball.rotation.z += .5; this.trail(ball.position, '#ffffff', '#1f4fd1', { size: .16 }); }, ease.linear);
        if (b === wall) { sfx('card'); this.sparks.burst(wall, 12, { speed: 5, colors: ['#ffffff', '#ffd23a'], life: .3 }); this.shockwave(wall, '#ffd23a', 1.4, 250); }
      }
      this.pow(target.chest(), '#1f4fd1', { scale: .7, sound: 'punch' });
      onHit(i);
      p = target.chest();
    }
    await tween(220, k => { ball.position.y = lerp(p.y, 0, k); }, ease.inQuad);
    dispose(ball);
    caster.twistTo = 0; caster.body.rotation.x = 0;
    caster.posing = false;
  },

  async chalkUp(caster, target, onHit) {
    caster.castStart('#3a7bd5', { ms: 380, rise: .1 });
    const tip = caster.cue ? caster.cue.localToWorld(V(0, 1.3, 0)) : caster.chest().add(V(0, .8, 0));
    sfx('tick');
    await tween(700, (k, t) => {
      if (Math.random() < .7) this.particles.emit({ pos: tip.clone().add(V(rand(-.1, .1), rand(-.1, .1), rand(-.1, .1))), vel: V(rand(-.6, .6), rand(.2, 1), rand(-.6, .6)), color: '#7fb4ff', color2: '#3a7bd5', intensity: 1.6, size: rand(.05, .12), life: .6 });
      if (Math.floor(t * 5) !== Math.floor((t - .02) * 5)) sfx('hover');
    }, ease.linear);
    this.pow(tip, '#3a7bd5', { scale: .8, sound: 'shield', word: 'GIZ!', wordColor: '#7fb4ff' });
    onHit(0);
    await caster.castEnd();
  },

  async eightBall(caster, target, onHit, hits = 5) {
    const d = dirOf(caster, target), at = target.home.clone();
    this.darken(true, 500);
    this.cinema(V(at.x - d * 2, 7, 10), at.clone().setY(2.5));
    caster.castStart('#ffd23a', { ms: 600, rise: .5 });
    // o pano verde abre no chão e o triângulo de bolas gigantes aparece no ar
    const felt = this.place(new THREE.Mesh(new THREE.CircleGeometry(4, 48), std('#0d6b3a', { roughness: 1, transparent: true, opacity: 0 })), at.clone().setY(.05));
    felt.rotation.x = -Math.PI / 2;
    const rack = this.place(new THREE.Group(), at.clone().setY(6.5));
    const balls = [];
    let n = 1;
    for (let row = 0; row < 5; row++) for (let j = 0; j <= row; j++) {
      const num = row === 2 && j === 1 ? 8 : (n === 8 ? ++n : n++);
      const b = poolBall(Math.min(15, num), .5);
      b.position.set((j - row / 2) * 1.02, 0, -row * .88 + 1.8);
      b.userData.num = num;
      rack.add(b); balls.push(b);
    }
    const frame = new THREE.Mesh(new THREE.TorusGeometry(3.2, .1, 6, 3), std('#6b3a1c', { roughness: .5 }));
    frame.rotation.set(Math.PI / 2, 0, Math.PI / 2); frame.position.z = -.2; rack.add(frame);
    rack.scale.setScalar(.01);
    sfx('charge');
    await tween(700, k => { rack.scale.setScalar(.01 + k); rack.rotation.y = (1 - k) * 2; felt.material.opacity = k * .9; }, ease.outBack);
    // a tacada: a branca entra e quebra o triângulo
    const cue = poolBall(0, .5);
    const from = caster.chest().add(V(d * 1, 2, 0)), hitAt = rack.position.clone().add(V(0, 0, 2.4));
    sfx('whoosh');
    await this.hurl(cue, from, hitAt, { ms: 360, arc: 2, color: '#ffffff', color2: '#ffd23a', size: .3, e: ease.inQuad });
    sfx('bigExplosion'); this.flash('#ffffff', .2, 250); this.shake(.8);
    dispose(frame);
    // as bolas voam e caem em cima do adversário
    const world = balls.map(b => { const p = b.getWorldPosition(V()); rack.remove(b); b.scale.setScalar(rack.scale.x); this.scene.add(b); b.position.copy(p); return b; });
    dispose(rack);
    const eight = world.find(b => b.userData.num === 8);
    const others = world.filter(b => b !== eight);
    let hit = 0;
    await Promise.all(others.map(async (b, i) => {
      const p0 = b.position.clone(), out = p0.clone().add(V(rand(-3, 3), rand(1, 3), rand(-3, 3)));
      await tween(380, k => { b.position.lerpVectors(p0, out, ease.outQuad(k)); b.rotation.x += .3; }, ease.linear);
      await wait(i * 40);
      const to = target.chest().add(V(rand(-.5, .5), rand(-.3, .6), rand(-.4, .4)));
      await tween(300, k => { b.position.lerpVectors(out, to, k); b.rotation.z += .4; this.trail(b.position, '#ffffff', '#ffd23a', { size: .2, n: 1 }); }, ease.inQuad);
      sfx('punch');
      this.sparks.burst(to, 10, { speed: 6, colors: ['#ffffff', '#ffd23a'], life: .3 });
      if (i % 4 === 3 && hit < hits - 1) { this.pow(to, '#ffd23a', { scale: .7, sound: 'hit' }); onHit(hit++); }
      const fall = to.clone().add(V(rand(-2, 2), 0, rand(-2, 2))).setY(.5);
      tween(500, k => { b.position.lerpVectors(to, fall, k); b.position.y += Math.sin(k * Math.PI) * 1.2; }, ease.linear).then(() => dispose(b));
    }));
    while (hit < hits - 1) onHit(hit++);
    // a bola 8 fecha
    this.cinema(V(at.x - d * 3.5, 1.5, 7), at.clone().setY(1.6));
    const e0 = eight.position.clone(), eTop = at.clone().setY(8);
    await tween(300, k => { eight.position.lerpVectors(e0, eTop, k); eight.scale.setScalar(1 + k * 1.2); }, ease.outQuad);
    this.comicText('BOLA 8!', eTop.clone().add(V(0, 1.6, 0)), '#ffd23a', 2.6);
    sfx('incoming');
    await tween(380, k => { eight.position.lerpVectors(eTop, target.chest(), k); eight.rotation.x += .4; }, ease.inCubic);
    this.explode(target.chest(), { scale: .9, colors: ['#ffd23a', '#222222', '#ffffff'], smoke: .5 });
    this.shockwave(at, '#ffd23a', 8, 600);
    this.scar(at, 'crack', 2);
    onHit(hit++);
    this.shake(1.2);
    dispose(eight);
    await tween(400, k => { felt.material.opacity = .9 * (1 - k); }, ease.linear);
    dispose(felt);
    this.cinema(null); await this.darken(false, 500);
    await caster.castEnd();
  },

  /* ================================================================ Jhon Flamengo */
  async footballKick(caster, target, onHit) {
    const d = dirOf(caster, target);
    caster.posing = true;
    const ball = this.place(football(.28), caster.home.clone().add(V(d * .7, .28, .2)));
    const leg = caster.legs?.[caster.side === 0 ? 1 : 0];
    await tween(220, k => { if (leg) leg.pivot.rotation.x = .9 * k; caster.body.rotation.x = -.1 * k; }, ease.outQuad);
    sfx('punch');
    await tween(90, k => { if (leg) leg.pivot.rotation.x = lerp(.9, -1.3, k); }, ease.inQuad);
    const from = ball.position.clone(), to = target.chest();
    this.scene.remove(ball);
    await this.hurl(ball, from, to, { ms: 300, arc: .5, color: '#ff4545', color2: '#141414', size: .22, spin: V(14, 4, 0), e: ease.linear });
    this.pow(to, '#ff4545', { scale: 1, sound: 'punch', word: pick(['CHUTÃO!', 'DE BICO!', 'É RAÇA!']), wordColor: '#ff4545' });
    onHit(0);
    await tween(240, k => { if (leg) leg.pivot.rotation.x = -1.3 * (1 - k); caster.body.rotation.x = -.1 * (1 - k); }, ease.outQuad);
    caster.posing = false;
  },

  async flares(caster, target, onHit) {
    const at = target.home.clone(), d = dirOf(caster, target);
    caster.castStart('#ff4545', { ms: 420, rise: .3 });
    sfx('siren');
    const flares = Array.from({ length: 7 }, (_, i) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .4, 8), std(i % 2 ? '#141414' : '#c8102e')));
      const fire = glowSprite(i % 2 ? '#ff4545' : '#ffb03a', .9, 2.6); fire.position.y = .25; g.add(fire);
      return this.place(g, caster.home.clone().add(V(-d * rand(1, 3), rand(.2, .6), rand(-3, 3))));
    });
    await Promise.all(flares.map(async (f, i) => {
      await wait(i * 90);
      const from = f.position.clone(), to = at.clone().add(V(rand(-.6, .6), rand(.6, 1.8), rand(-.6, .6)));
      await tween(600, (k, t) => {
        f.position.lerpVectors(from, to, k); f.position.y += Math.sin(k * Math.PI) * 3.4; f.rotation.z += .3;
        this.smoke.emit({ pos: f.position.clone(), vel: V(0, .5, 0), color: i % 2 ? '#5a1010' : '#c8102e', size: .6, life: .9, alpha: .35 });
        this.particles.emit({ pos: f.position.clone(), vel: V(rand(-.5, .5), rand(0, 1), rand(-.5, .5)), color: '#ffb03a', color2: '#ff2a2a', intensity: 2.6, size: rand(.08, .16), life: .35 });
      }, ease.linear);
      sfx('burn');
      dispose(f);
    }));
    this.explode(target.chest(), { scale: 1.1, colors: ['#ff4545', '#ffb03a', '#141414'], smoke: .8 });
    this.flash('#ff4545', .25, 300);
    onHit(0);
    await caster.castEnd();
  },

  async bicycleKick(caster, target, onHit) {
    const d = dirOf(caster, target), at = target.home.clone();
    this.tint('#14020a', .35, 600);
    sfx('siren');
    // refletores do estádio acendem um por um
    const lights = [];
    for (let i = 0; i < 6; i++) {
      const x = at.x + (i - 2.5) * 3.4, z = -6;
      const lamp = this.place(new THREE.Group(), V(x, 0, z));
      lamp.add(new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, 6, 8), std('#3a3a40', { metalness: .6 }))).position.y = 3;
      const head = new THREE.Mesh(new RoundedBoxGeometry(1, .6, .2, 2, .05), lit('#fff6d0', .2)); head.position.y = 6.2; lamp.add(head);
      lamp.userData.head = head;
      lights.push(lamp);
    }
    for (const l of lights) { await wait(110); sfx('clang'); l.userData.head.material.emissiveIntensity = 2.4; l.userData.head.add(glowSprite('#fff6d0', 3, 1.6)); }
    this.cinema(caster.home.clone().add(V(-d * 3, 1.2, 6)), caster.home.clone().add(V(d * 1, 2, 0)));
    caster.posing = true;
    const ball = this.place(football(.32), caster.home.clone().add(V(d * .4, .4, 0)));
    // a bola sobe, ele sobe de costas
    sfx('whoosh');
    const top = caster.home.clone().add(V(d * .8, 3.2, 0));
    await tween(520, (k, t) => {
      ball.position.lerpVectors(caster.home.clone().add(V(d * .4, .4, 0)), top.clone().add(V(0, .9, 0)), k);
      ball.rotation.x += .2;
      caster.root.position.y = caster.home.y + Math.sin(t * Math.PI * .5) * 2.4;
      caster.root.rotation.z = -d * t * Math.PI * 1.15;
    }, ease.outQuad);
    if (!reduceMotion) freeze(450, .12);
    // a bola pega fogo
    const fire = glowSprite('#ff6a2a', 1.6, 2.6); ball.add(fire);
    sfx('burn');
    await wait(300);
    sfx('punch');
    this.flash('#ffb03a', .5, 300);
    this.cinema(V(at.x - d * 5, 2.4, 8), at.clone().setY(1.5));
    const from = ball.position.clone(), to = target.chest();
    await tween(320, k => {
      ball.position.lerpVectors(from, to, k); ball.rotation.z += .6;
      for (let n = 0; n < 4; n++) this.particles.emit({ pos: ball.position.clone(), vel: V(rand(-1, 1), rand(-.5, 1.5), rand(-1, 1)), color: '#ffb03a', color2: '#c8102e', intensity: 2.6, size: rand(.15, .35), life: .4 });
    }, ease.inQuad);
    this.explode(to, { scale: 1.2, colors: ['#ffb03a', '#ff4545', '#141414'], smoke: .6 });
    this.shockwave(at, '#ff4545', 9, 700, 2);
    this.scar(at, 'burn', 2.2);
    sfx('bigExplosion');
    onHit(0);
    this.comicText('GOOOOL!', at.clone().add(V(0, 3.4, .6)), '#ff4545', 3.2);
    sfx('roar');
    dispose(ball);
    await tween(420, (k, t) => { caster.root.position.y = caster.home.y + 2.4 * (1 - k); caster.root.rotation.z = -d * Math.PI * 1.15 * (1 - k) - d * Math.PI * .85 * k; }, ease.inQuad);
    caster.root.rotation.z = 0; caster.root.position.y = caster.home.y;
    this.dust(caster.feet(), 18, .8);
    // confete rubro-negro
    for (let n = 0; n < 120; n++) this.particles.emit({ pos: at.clone().add(V(rand(-6, 6), rand(5, 8), rand(-4, 3))), vel: V(rand(-.5, .5), -rand(1, 2.5), 0), color: pick(['#c8102e', '#141414', '#ffffff']), intensity: 1.4, size: rand(.06, .12), life: 2, kind: 1, spin: 6 });
    await wait(500);
    lights.forEach(dispose);
    caster.posing = false;
    this.cinema(null); this.tint(null, 0, 600); await wait(300);
  },

  /* ================================================================ Mr. Palmeiras */
  async hatThrow(caster, target, onHit) {
    const d = dirOf(caster, target);
    caster.castStart('#3dff8a', { ms: 260 });
    const hat = new THREE.Group();
    const green = std('#0b5a32'), white = std('#f4f4f4');
    hat.add(new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .04, 28), green));
    const top = new THREE.Mesh(new THREE.CylinderGeometry(.33, .31, .58, 26), green); top.position.y = .3; hat.add(top);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(.322, .322, .1, 26), white); band.position.y = .1; hat.add(band);
    const from = caster.headPos().add(V(0, .5, 0)), to = target.chest(), side = V(0, .6, 2.2);
    this.place(hat, from);
    sfx('whoosh');
    await tween(420, k => { hat.position.lerpVectors(from, to, k).addScaledVector(side, Math.sin(k * Math.PI)); hat.rotation.y += .6; this.trail(hat.position, '#3dff8a', '#ffffff', { size: .2, n: 1 }); }, ease.inQuad);
    this.pow(to, '#3dff8a', { scale: .9, sound: 'punch', word: 'COM LICENÇA.', wordColor: '#3dff8a' });
    onHit(0);
    await tween(420, k => { hat.position.lerpVectors(to, from, k).addScaledVector(side, -Math.sin(k * Math.PI)); hat.rotation.y += .6; }, ease.outQuad);
    dispose(hat);
    await caster.castEnd();
  },

  async turfRise(caster, target, onHit) {
    const at = target.home.clone(), d = dirOf(caster, target);
    caster.castStart('#3dff8a', { ms: 420 });
    sfx('rumble');
    const tex = canvasTexture(256, 256, (g, w) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#2f9a4a' : '#38b257'; g.fillRect(i * w / 8, 0, w / 8 + 1, w); } g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, w - 20); g.beginPath(); g.arc(w / 2, w / 2, 50, 0, Math.PI * 2); g.stroke(); });
    const slab = this.place(new THREE.Mesh(new THREE.BoxGeometry(3, .4, 3), [std('#5a3a22'), std('#5a3a22'), std('#ffffff', { map: tex }), std('#5a3a22'), std('#5a3a22'), std('#5a3a22')]), at.clone().setY(-.3));
    this.scar(at, 'crack', 2.4);
    target.posing = true;
    await tween(380, k => { slab.position.y = -.3 + k * .9; target.root.position.y = target.home.y + k * .6; this.shake(.15); }, ease.outBack);
    // as raízes enrolam e o gramado vira catapulta
    const vines = Array.from({ length: 5 }, (_, i) => { const a = i / 5 * Math.PI * 2; const m = new THREE.Mesh(new THREE.TorusGeometry(.5 + i * .05, .05, 6, 20, Math.PI * 1.5), std('#2f7a3a')); m.position.copy(target.chest()).add(V(Math.cos(a) * .1, -.6 + i * .3, Math.sin(a) * .1)); m.rotation.x = Math.PI / 2; m.scale.setScalar(.01); this.scene.add(m); return m; });
    sfx('card');
    await tween(300, k => vines.forEach((v, i) => { v.scale.setScalar(.01 + k); v.rotation.z += .2; }), ease.outQuad);
    sfx('slam');
    const p0 = target.root.position.clone(), p1 = p0.clone().add(V(d * .6, 2.6, 0));
    await tween(260, (k, t) => { slab.rotation.z = -d * .6 * Math.sin(t * Math.PI); target.root.position.lerpVectors(p0, p1, k); vines.forEach(v => v.position.y += .05); }, ease.outQuad);
    vines.forEach(dispose);
    await tween(240, k => { target.root.position.lerpVectors(p1, target.home, k); }, ease.inQuad);
    this.pow(target.chest(), '#3dff8a', { scale: 1.1, sound: 'slam' });
    this.dust(target.feet(), 30, 1);
    onHit(0);
    target.posing = false;
    await tween(300, k => { slab.position.y = .6 - k * 1.2; }, ease.inQuad);
    dispose(slab);
    await caster.castEnd();
  },

  async trophyShield(caster, target, onHit) {
    const d = dirOf(caster, target);
    caster.castStart('#ffd23a', { ms: 480 });
    const shelf = this.place(new THREE.Group(), caster.home.clone().add(V(d * 1.2, -3, .1)));
    const wood = std('#0b5a32', { roughness: .6 });
    for (const y of [0, 1.15, 2.3]) { const b = new THREE.Mesh(new RoundedBoxGeometry(.4, .1, 2.4, 2, .03), wood); b.position.y = y; shelf.add(b); }
    for (const z of [-1.15, 1.15]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.4, 2.4, .1), wood); p.position.set(0, 1.15, z); shelf.add(p); }
    for (let row = 0; row < 2; row++) for (let i = 0; i < 3; i++) { const t = trophy(.45, i === 1 ? '#ffd23a' : '#e8e8f0'); t.position.set(0, .05 + row * 1.15, (i - 1) * .7); shelf.add(t); }
    sfx('slam');
    await tween(420, k => { shelf.position.y = -3 + 3 * k; }, ease.outBack);
    sfx('shield'); sfx('bell');
    this.sparks.burst(shelf.position.clone().add(V(0, 1.5, 0)), 30, { speed: 6, colors: ['#ffd23a', '#ffffff'], life: .5 });
    caster.setShield(true);
    onHit(0);
    await wait(380);
    await tween(380, k => { shelf.position.y = -3 * k; }, ease.inQuad);
    dispose(shelf);
    await caster.castEnd();
  },

  async greenAvalanche(caster, target, onHit) {
    const d = dirOf(caster, target), at = target.home.clone();
    this.darken(true, 500); this.tint('#02140a', .5, 600);
    this.cinema(V(at.x - d * 3, 2.5, 13), at.clone().setY(2));
    caster.castStart('#3dff8a', { ms: 700, rise: .6 });
    sfx('roar');
    // bandeiras sobem em volta da arena
    const flags = Array.from({ length: 14 }, (_, i) => {
      const a = i / 14 * Math.PI * 2, f = flagPole(i % 2 ? '#0b6b3a' : '#ffffff', i % 2 ? '#ffffff' : '#0b6b3a', 2.6);
      f.position.set(at.x * .5 + Math.cos(a) * 7.5, -3, Math.sin(a) * 5);
      f.rotation.y = -a;
      this.scene.add(f);
      return f;
    });
    await tween(700, (k, t) => flags.forEach((f, i) => { f.position.y = -3 + 3 * ease.outBack(Math.min(1, t * 1.6 - i * .04 > 0 ? t * 1.6 - i * .04 : 0)); f.userData.cloth.rotation.y = Math.sin(t * 20 + i) * .3; }), ease.linear);
    // fogos verdes e brancos
    for (let i = 0; i < 6; i++) {
      const p = at.clone().add(V(rand(-6, 6), rand(5, 8), rand(-5, -1)));
      sfx('card');
      this.particles.burst(p, 50, { speed: 6, colors: ['#3dff8a', '#ffffff'], size: .12, life: 1, gravity: 2, intensity: 2.6 });
      await wait(110);
    }
    // a taça gigante desce
    const cup = trophy(2.6, '#ffd23a', .55);
    const cupGlow = glowSprite('#ffe27a', 4, .9); cupGlow.position.y = 2.6; cup.add(cupGlow);
    this.place(cup, at.clone().setY(12));
    this.cinema(V(at.x - d * 5, 1.6, 9), at.clone().setY(2.5));
    await this.drop(cup, at.clone(), { height: 12, ms: 600, shadow: 2.4 });
    sfx('bigExplosion'); sfx('slam');
    this.flash('#3dff8a', .25, 400);
    this.explode(target.chest(), { scale: 1, colors: ['#3dff8a', '#0b6b3a', '#ffffff'], smoke: .5 });
    this.shockwave(at, '#3dff8a', 10, 700, 2);
    this.shockwave(at, '#ffffff', 6, 500);
    this.scar(at, 'crater', 2.4);
    this.shake(1.5);
    onHit(0);
    this.comicText('É CAMPEÃO!', at.clone().add(V(0, 5, .6)), '#3dff8a', 2.8);
    for (let n = 0; n < 120; n++) this.particles.emit({ pos: at.clone().add(V(rand(-6, 6), rand(5, 8), rand(-4, 3))), vel: V(rand(-.5, .5), -rand(1, 2.5), 0), color: pick(['#0b6b3a', '#3dff8a', '#ffffff']), intensity: 1.4, size: rand(.06, .12), life: 2, kind: 1, spin: 6 });
    await wait(700);
    await tween(400, k => { cup.position.y = -6 * k; flags.forEach(f => { f.position.y = -3 * k; }); }, ease.inQuad);
    dispose(cup); flags.forEach(dispose);
    this.cinema(null); this.tint(null, 0, 600); await this.darken(false, 500);
    await caster.castEnd();
  },

  /* ================================================================ Ultimate Medeiros */
  async gravPulse(caster, target, onHit) {
    caster.castStart('#7a5cff', { ms: 320, rise: .2 });
    const at = target.home.clone();
    const rings = [0, 1, 2].map(i => { const m = this.place(new THREE.Mesh(new THREE.TorusGeometry(1.4 - i * .3, .04, 6, 50), glow(i % 2 ? '#7fdcff' : '#7a5cff', 1.6)), at.clone().setY(4 + i * .8)); m.rotation.x = Math.PI / 2; return m; });
    sfx('rumble');
    target.posing = true;
    await tween(420, k => { rings.forEach((m, i) => { m.position.y = lerp(4 + i * .8, .2, k); m.rotation.z += .2; }); target.squash(1 - k * .4); }, ease.inCubic);
    rings.forEach(dispose);
    this.shockwave(at, '#7a5cff', 4, 450, 2);
    this.dust(at, 30, 1);
    this.scar(at, 'crack', 1.6);
    this.impact(target.chest(), 1.2);
    sfx('slam');
    onHit(0);
    await tween(300, k => target.squash(.6 + .4 * k), ease.outBack);
    target.posing = false;
    await caster.castEnd();
  },

  async iceTomb(caster, target, onHit) {
    const at = target.home.clone(), d = dirOf(caster, target);
    caster.castStart('#7fdcff', { ms: 420, rise: .3 });
    sfx('shatter');
    const mat = ICE();
    // lanças de gelo brotam em linha até o adversário
    const n = 9, shards = [];
    for (let i = 0; i < n; i++) {
      const p = caster.home.clone().lerp(at, (i + 1) / n);
      const s = iceShard(rand(.8, 1.4), mat);
      s.position.copy(p).add(V(rand(-.3, .3), -1, rand(-.4, .4)));
      s.rotation.set(rand(-.3, .3), rand(0, 3), rand(-.3, .3) - d * .3);
      this.scene.add(s);
      shards.push(s);
      tween(160, k => { s.position.y = -1 + k * 1.2; }, ease.outBack);
      this.particles.burst(p.clone().setY(.2), 8, { speed: 3, colors: ['#ffffff', '#9fdcff'], size: .1, life: .5 });
      if (i % 2) sfx('card');
      await wait(55);
    }
    // o cristal fecha em volta do adversário
    const crown = Array.from({ length: 8 }, (_, i) => {
      const a = i / 8 * Math.PI * 2, s = iceShard(2, mat);
      s.position.copy(at).add(V(Math.cos(a) * 1.1, -1.4, Math.sin(a) * 1.1));
      s.rotation.set(Math.sin(a) * .35, 0, -Math.cos(a) * .35);
      this.scene.add(s);
      return s;
    });
    await tween(260, k => crown.forEach(s => { s.position.y = -1.4 + k * 2.4; }), ease.outBack);
    this.flash('#bfeaff', .35, 300);
    sfx('shatter'); sfx('slam');
    this.particles.burst(target.chest(), 80, { speed: 7, colors: ['#ffffff', '#bfeaff', '#6fc8ff'], size: .14, life: .8, gravity: 6, drag: .8 });
    onHit(0);
    await wait(380);
    await tween(300, k => [...shards, ...crown].forEach(s => { s.scale.multiplyScalar(.85); s.position.y -= .05; }), ease.inQuad);
    [...shards, ...crown].forEach(dispose);
    await caster.castEnd();
  },

  async shieldAbsorb(caster, target, onHit) {
    const C = caster.char.colors;
    caster.castStart('#7a5cff', { ms: 420, rise: .3 });
    const c = target.chest();
    // um buraco negro abre na frente do adversário e suga o escudo
    const hole = this.place(new THREE.Group(), c.clone());
    hole.add(new THREE.Mesh(new THREE.SphereGeometry(.4, 24, 16), new THREE.MeshBasicMaterial({ color: '#030108' })));
    const disk = new THREE.Mesh(new THREE.RingGeometry(.5, 1.3, 60), glow('#7a5cff', 1.5, { opacity: .8 })); hole.add(disk);
    const hex = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), new THREE.MeshBasicMaterial({ color: hdr('#9fe8ff', 1.3), wireframe: true, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false }));
    hex.position.copy(c);
    this.scene.add(hex);
    sfx('rumble');
    hole.scale.setScalar(.01);
    await tween(500, (k, t) => { hole.scale.setScalar(.01 + k); disk.rotation.z += .2; hex.rotation.y += .05; hex.scale.setScalar(1 - k * .3); this.shake(.08); }, ease.outQuad);
    // o escudo racha e voa em pedaços até quem absorve
    sfx('shieldBreak');
    dispose(hex);
    const bits = Array.from({ length: 24 }, () => { const m = new THREE.Mesh(new THREE.TetrahedronGeometry(rand(.08, .16), 0), lit('#9fe8ff', 1.6)); m.position.copy(c).add(V(rand(-1.2, 1.2), rand(-1.2, 1.2), rand(-1.2, 1.2))); this.scene.add(m); return m; });
    this.impact(c, 1.1);
    onHit(0);
    const dest = caster.chest();
    await tween(600, (k, t) => bits.forEach((b, i) => { const q = Math.min(1, k * 1.2 + (i % 5) * .03); b.position.lerp(dest, q * .2); b.rotation.x += .3; if (Math.random() < .2) this.trail(b.position, '#9fe8ff', '#7a5cff', { size: .12, n: 1 }); }), ease.inQuad);
    bits.forEach(dispose);
    sfx('shield');
    this.shockwave(caster.feet(), '#7a5cff', 3, 400);
    this.particles.burst(dest, 50, { speed: 4, colors: ['#9fe8ff', '#7a5cff', '#ffffff'], size: .1, life: .6 });
    await tween(260, k => { hole.scale.setScalar(1 - k); }, ease.inQuad);
    dispose(hole);
    await caster.castEnd();
  },
};
