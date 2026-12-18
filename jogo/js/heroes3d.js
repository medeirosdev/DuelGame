/* ==========================================================================
   Modelos dos Inéditos (heroes.js): rosto desenhado em canvas, acessórios e
   corpos próprios (capivara, morcego e robô). Os métodos entram no protótipo
   do Fighter, por isso usam `this` como o resto de fighter.js.
   ========================================================================== */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V, rand, hdr, ease, tween, glowSprite, canvasTexture, dispose } from './util.js';
import { sfx } from './sfx.js';

const R = .52; // raio da cabeça (o mesmo de fighter.js)
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .6, ...o });
const lit = (color, k = 1.2, o = {}) => std(color, { emissive: color, emissiveIntensity: k, ...o });

/* ---------------------------------------------------------------- rosto
   Só os traços (olhos, sobrancelha, boca…) num fundo transparente: a pele é a
   do próprio boneco. */
export function drawnFace(f) {
  const tex = canvasTexture(512, 512, g => {
    const both = fn => { for (const s of [-1, 1]) { g.save(); g.translate(256, 0); g.scale(s, 1); fn(s); g.restore(); } };
    g.lineCap = g.lineJoin = 'round';
    if (f.blush) both(() => {
      const b = g.createRadialGradient(118, 300, 4, 118, 300, 48);
      b.addColorStop(0, 'rgba(240,90,90,.5)'); b.addColorStop(1, 'rgba(240,90,90,0)');
      g.fillStyle = b; g.fillRect(66, 250, 104, 100);
    });
    // olhos
    both(s => {
      g.save();
      g.beginPath(); g.ellipse(78, 236, 37, 41, 0, 0, Math.PI * 2);
      g.fillStyle = f.sclera || '#fffdf6'; g.fill(); g.clip();
      const ir = g.createRadialGradient(74, 250, 4, 74, 240, 29);
      ir.addColorStop(0, '#ffffff'); ir.addColorStop(.25, f.iris); ir.addColorStop(1, f.iris);
      g.fillStyle = ir; g.beginPath(); g.arc(74, 240, 27, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#140c12'; g.beginPath(); g.arc(74, 240, 14, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(74 + s * 9, 229, 8, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(30,10,20,.28)'; g.fillRect(36, 190, 90, 17);
      g.restore();
      g.strokeStyle = '#1b0f14'; g.lineWidth = 9;
      g.beginPath(); g.ellipse(78, 238, 39, 43, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
      if (f.lashes) { g.lineWidth = 7; g.beginPath(); g.moveTo(113, 216); g.lineTo(132, 202); g.moveTo(117, 230); g.lineTo(137, 222); g.stroke(); }
      g.strokeStyle = f.brow; g.lineWidth = 15;
      const angry = f.mouth === 'smile' ? -8 : 12;
      g.beginPath(); g.moveTo(42, 172 + angry); g.quadraticCurveTo(80, 154, 118, 172 - angry * .4); g.stroke();
      if (f.wrinkles) {
        g.strokeStyle = 'rgba(120,70,60,.45)'; g.lineWidth = 4;
        g.beginPath(); g.arc(80, 262, 34, Math.PI * .2, Math.PI * .75); g.stroke();
        g.beginPath(); g.moveTo(122, 232); g.lineTo(140, 226); g.moveTo(122, 244); g.lineTo(140, 248); g.stroke();
      }
    });
    if (f.freckles) {
      g.fillStyle = 'rgba(110,52,24,.55)';
      for (const [x, y] of [[158, 302], [176, 312], [146, 316], [338, 304], [356, 314], [326, 318]]) { g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); }
    }
    // nariz e boca
    g.strokeStyle = 'rgba(70,25,20,.45)'; g.lineWidth = 8;
    g.beginPath(); g.arc(256, 292, 14, Math.PI * .15, Math.PI * .85); g.stroke();
    g.strokeStyle = '#4a1a1c'; g.lineWidth = 9;
    g.beginPath();
    if (f.mouth === 'grin') {
      g.moveTo(198, 340); g.quadraticCurveTo(256, 352, 314, 340); g.quadraticCurveTo(300, 402, 256, 402); g.quadraticCurveTo(212, 402, 198, 340);
      g.fillStyle = '#5a1420'; g.fill();
      g.save(); g.clip(); g.fillStyle = '#fffaf0'; g.fillRect(190, 334, 132, 26); g.fillStyle = '#e8657a'; g.beginPath(); g.ellipse(256, 406, 34, 20, 0, 0, Math.PI * 2); g.fill(); g.restore();
    } else if (f.mouth === 'smirk') { g.moveTo(212, 362); g.quadraticCurveTo(266, 374, 310, 340); }
    else if (f.mouth === 'serious') { g.moveTo(222, 358); g.quadraticCurveTo(256, 350, 290, 358); }
    else g.arc(256, 326, 44, Math.PI * .2, Math.PI * .8);
    g.stroke();
    if (f.mustache) {
      g.fillStyle = f.mustache;
      both(() => { g.beginPath(); g.moveTo(0, 316); g.bezierCurveTo(46, 298, 84, 330, 112, 300); g.bezierCurveTo(108, 356, 40, 356, 0, 334); g.fill(); });
    }
    if (f.mark) {
      g.fillStyle = f.mark; g.shadowColor = f.mark; g.shadowBlur = 18;
      g.translate(256, 128);
      g.beginPath();
      for (let i = 0; i < 8; i++) { const r = i % 2 ? 8 : 30, a = i * Math.PI / 4 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.fill();
    }
  });
  tex.userData.shared = true;
  return tex;
}

export const HeroParts = {
  /* Mão livre (a que não soca) e mão do golpe, já com o antebraço. */
  offArm() { return this.arms[this.side === 0 ? 0 : 1].pivot; },
  mainArm() { return this.arms[this.side === 0 ? 1 : 0].pivot; },

  /* -------------------------------------------------------------- Zica */
  extra_visor() {
    const { add, head } = this;
    const shell = std('#f2701d', { roughness: .25, metalness: .2 });
    add(new THREE.SphereGeometry(R * 1.13, 40, 20, 0, Math.PI * 2, 0, Math.PI * .34), shell, 0, .02, 0, head);
    const glass = std('#5dffd0', { roughness: .08, metalness: .5, transparent: true, opacity: .55, emissive: '#1fae8a', emissiveIntensity: .6 });
    add(new THREE.SphereGeometry(R * 1.17, 36, 12, Math.PI * .16, Math.PI * .68, Math.PI * .2, Math.PI * .15), glass, 0, .03, 0, head).rotation.x = -.12;
    for (const s of [-1, 1]) {
      // aletas do capacete, viradas pra trás
      const fin = add(new THREE.ConeGeometry(.09, .46, 4), std('#5dffd0', { emissive: '#1fae8a', emissiveIntensity: .5 }), s * .4, .34, -.3, head);
      fin.rotation.set(-1.9, 0, s * -.25);
      fin.scale.x = .4;
    }
  },
  extra_rocketSkates() {
    const metal = std('#cfd6da', { metalness: .85, roughness: .25 });
    this.jets = [];
    for (const l of this.legs) {
      const foot = l.knee || l.pivot;
      const y = l.knee ? -.5 : -.9;
      this.add(new RoundedBoxGeometry(.2, .07, .5, 2, .03), metal, 0, y, .05, foot);
      for (const z of [-.12, .22]) this.add(new THREE.CylinderGeometry(.06, .06, .1, 14), lit('#ff9a3d', .8), 0, y - .07, z, foot).rotation.z = Math.PI / 2;
      const jet = glowSprite('#ffb34d', .5, 2.4);
      jet.position.set(0, y + .06, -.3);
      foot.add(jet);
      this.jets.push(jet);
    }
    this.lift = .1;
  },
  extra_deliveryBag() {
    const tex = canvasTexture(256, 256, (g, w) => {
      g.fillStyle = '#1d2b2e'; g.fillRect(0, 0, w, w);
      g.fillStyle = '#5dffd0'; g.fillRect(0, 196, w, 22);
      g.fillStyle = '#ff9a3d'; g.font = '900 84px sans-serif'; g.textAlign = 'center'; g.fillText('ZICA', w / 2, 120);
      g.font = '700 28px sans-serif'; g.fillText('chegou já', w / 2, 164);
    });
    const bag = this.add(new RoundedBoxGeometry(.72, .72, .42, 3, .05), std('#ffffff', { map: tex, roughness: .7 }), 0, 1.5, -.48);
    bag.rotation.x = .06;
  },

  /* -------------------------------------------------------------- Marreta */
  extra_hardHat() {
    const { add, head } = this;
    const y = std('#ffc233', { roughness: .3 });
    add(new THREE.SphereGeometry(R * 1.14, 36, 18, 0, Math.PI * 2, 0, Math.PI * .38), y, 0, .03, 0, head);
    const brim = add(new THREE.CylinderGeometry(R * 1.12, R * 1.2, .05, 36), y, 0, .22, .06, head);
    brim.scale.z = 1.12;
    add(new RoundedBoxGeometry(.12, .09, .95, 2, .04), y, 0, .62, 0, head).scale.y = .9;
    const lamp = add(new THREE.CylinderGeometry(.1, .12, .1, 18), std('#3a3f46', { metalness: .6 }), 0, .4, .52, head);
    lamp.rotation.x = Math.PI / 2;
    const beam = glowSprite('#fff2c0', .5, 2); beam.position.set(0, .4, .6); head.add(beam);
  },
  extra_safetyVest(look, B) {
    const vest = std('#ff6a3d', { roughness: .85 }), tape = lit('#e8ffd0', .5, { metalness: .3 });
    const v = this.add(new THREE.CapsuleGeometry(.355, .36, 8, 22), vest, 0, 1.45, -.01);
    v.scale.set(B * 1.02, 1, .77);
    for (const y of [1.3, 1.52]) { const t = this.add(new THREE.TorusGeometry(.36 * B, .03, 6, 32), tape, 0, y, 0); t.rotation.x = Math.PI / 2; t.scale.y = .78 / B * 1.02; }
    for (const s of [-1, 1]) this.add(new THREE.BoxGeometry(.06, .5, .03), tape, s * .16 * B, 1.6, .27);
  },
  extra_sledge() {
    const g = this.sledge = new THREE.Group();
    g.position.set(0, -.76, .1); g.rotation.x = 1.15;
    this.offArm().add(g);
    this.add(new THREE.CylinderGeometry(.035, .04, 1.3, 10), std('#9a6a35'), 0, .3, 0, g);
    this.add(new RoundedBoxGeometry(.5, .26, .26, 2, .04), std('#6c747c', { metalness: .8, roughness: .35 }), 0, .95, 0, g);
    for (const s of [-1, 1]) this.add(new THREE.BoxGeometry(.05, .28, .28), std('#ffc233', { metalness: .3 }), s * .2, .95, 0, g);
  },

  /* -------------------------------------------------------------- Duda */
  extra_bob() {
    const { add, head, mats: m } = this;
    add(new THREE.SphereGeometry(R * 1.13, 36, 24, Math.PI * .82, Math.PI * 1.36, 0, Math.PI * .68), m.hair, 0, .01, -.02, head);
    const fringe = add(new THREE.SphereGeometry(R * .62, 24, 16), m.hair, -.12, R * .72, R * .4, head);
    fringe.scale.set(1.35, .42, .75); fringe.rotation.z = .28;
    for (const s of [-1, 1]) { const tip = add(new THREE.ConeGeometry(.13, .42, 8), std('#ff7a59'), s * .46, -.28, .12, head); tip.rotation.set(0, 0, Math.PI + s * .2); tip.scale.z = .7; }
  },
  extra_shades() {
    const { add, head } = this;
    const frame = std('#1a1420', { roughness: .2 });
    const lens = std('#ff7a59', { roughness: .05, metalness: .7, emissive: '#b8304a', emissiveIntensity: .5 });
    for (const s of [-1, 1]) {
      const f = add(new RoundedBoxGeometry(.3, .16, .05, 2, .05), frame, s * .18, .36, .47, head); f.rotation.set(-.5, s * .3, 0);
      const l = add(new RoundedBoxGeometry(.25, .115, .06, 2, .04), lens, s * .18, .363, .478, head); l.rotation.set(-.5, s * .3, 0);
    }
  },
  extra_lootBag() {
    const g = new THREE.Group();
    g.position.set(0, -.82, 0);
    this.offArm().add(g);
    const sack = std('#c9b48a', { roughness: 1 });
    this.add(new THREE.SphereGeometry(.24, 18, 14), sack, 0, -.18, 0, g).scale.set(1, 1.1, .9);
    this.add(new THREE.ConeGeometry(.12, .18, 12), sack, 0, .12, 0, g).rotation.x = Math.PI;
    this.add(new THREE.TorusGeometry(.07, .02, 6, 14), std('#7a5a2c'), 0, .04, 0, g).rotation.x = Math.PI / 2;
    const tex = canvasTexture(128, 128, c => { c.fillStyle = '#14503f'; c.font = '900 96px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('$', 64, 70); });
    this.add(new THREE.PlaneGeometry(.24, .24), std('#ffffff', { map: tex, transparent: true }), 0, -.18, .222, g).castShadow = false;
  },

  /* -------------------------------------------------------------- Vovó / Madame */
  extra_bun() {
    const { add, head, mats: m } = this;
    add(new THREE.SphereGeometry(.24, 20, 16), m.hair, 0, R * .95, -.3, head);
    add(new THREE.TorusGeometry(.17, .035, 8, 20), lit(this.char.colors.secondary, .4), 0, R * .8, -.24, head).rotation.x = 1;
    for (const s of [-1, 1]) {
      const pin = add(new THREE.CylinderGeometry(.015, .015, .75, 6), std('#e8d3a0', { metalness: .4 }), 0, R * .98, -.3, head);
      pin.rotation.z = s * .9;
    }
  },
  extra_roundGlasses() {
    const { add, head } = this;
    const wire = std('#d8b25a', { metalness: .9, roughness: .25 });
    for (const s of [-1, 1]) {
      add(new THREE.TorusGeometry(.135, .016, 8, 26), wire, s * .175, .03, .515, head).rotation.y = s * .32;
      add(new THREE.CircleGeometry(.13, 24), std('#dff6ff', { transparent: true, opacity: .2, roughness: .05, metalness: .4 }), s * .175, .03, .517, head).rotation.y = s * .32;
    }
    add(new THREE.CylinderGeometry(.012, .012, .1, 6), wire, 0, .03, .555, head).rotation.z = Math.PI / 2;
  },
  extra_shawl(look, B) {
    const tex = canvasTexture(256, 128, (g, w, h) => {
      g.fillStyle = '#ff8fd0'; g.fillRect(0, 0, w, h);
      g.lineWidth = 9;
      for (let y = 0; y < h; y += 24) { g.strokeStyle = y % 48 ? '#a7f0ff' : '#ffe6f5'; g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + (x % 32 ? 12 : 0)); g.stroke(); }
    });
    tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = 3;
    const shawl = this.add(new THREE.CylinderGeometry(.24, .62, .52, 32, 1, true), std('#ffffff', { map: tex, side: THREE.DoubleSide, roughness: .95 }), 0, 1.66, 0);
    shawl.scale.set(B, 1, .82);
    this.skirt = this.add(new THREE.CylinderGeometry(.32, .56, .72, 28, 1, true), std('#5a3a66', { side: THREE.DoubleSide, roughness: .9 }), 0, .82, 0);
  },
  extra_yarnBalls() {
    ['#ff8fd0', '#a7f0ff', '#ffe27a'].forEach((c, i) => {
      const ball = yarnBall(.17, c);
      this.root.add(ball);
      this.orbiters.push({ obj: ball, radius: 1.12, height: 1.2 + i * .42, bob: .14, speed: .8, offset: (i / 3) * Math.PI * 2 });
    });
  },
  extra_monocle() {
    const gold = std('#ffcf6b', { metalness: .9, roughness: .2 });
    this.add(new THREE.TorusGeometry(.13, .02, 8, 26), gold, .18, .03, .515, this.head).rotation.y = .32;
    this.add(new THREE.CircleGeometry(.12, 24), lit('#7fe8ff', .4, { transparent: true, opacity: .25 }), .18, .03, .517, this.head).rotation.y = .32;
  },
  extra_gearHat() {
    const hat = new THREE.Group();
    hat.position.set(.14, R * .98, .1); hat.rotation.set(.1, 0, -.22);
    this.head.add(hat);
    const felt = std('#2a1420', { roughness: .85 }), gold = std('#ffcf6b', { metalness: .9, roughness: .25 });
    this.add(new THREE.CylinderGeometry(.36, .36, .04, 30), felt, 0, 0, 0, hat);
    this.add(new THREE.CylinderGeometry(.25, .22, .4, 26), felt, 0, .2, 0, hat);
    this.add(new THREE.CylinderGeometry(.232, .232, .08, 26), gold, 0, .07, 0, hat);
    const g = this.hatGear = gear(.14, 9, gold); g.position.set(0, .16, .25); hat.add(g);
  },
  extra_clockHalo() {
    const halo = this.clockHalo = clockFace(1.15);
    halo.position.set(0, 1.9, -.62);
    this.body.add(halo);
  },

  /* -------------------------------------------------------------- Chef */
  extra_chefHat() {
    const { add, head } = this;
    const white = std('#fffaf2', { roughness: .95 });
    add(new THREE.CylinderGeometry(.42, .4, .3, 28), white, 0, R * .98, 0, head);
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; add(new THREE.SphereGeometry(.24, 16, 12), white, Math.cos(a) * .27, R * 1.55, Math.sin(a) * .27, head); }
    add(new THREE.SphereGeometry(.3, 16, 12), white, 0, R * 1.68, 0, head);
    const pepper = chili(.5); pepper.position.set(.3, R * 1.02, .34); pepper.rotation.set(0, .6, 1.1); head.add(pepper);
  },
  extra_apron(look, B) {
    const red = std('#c9261f', { roughness: .9 });
    this.add(new RoundedBoxGeometry(.52 * B, .86, .05, 2, .02), red, 0, 1.22, .3);
    for (const s of [-1, 1]) this.add(new THREE.BoxGeometry(.05, .34, .03), red, s * .17 * B, 1.75, .25);
    this.add(new RoundedBoxGeometry(.3 * B, .2, .05, 2, .02), std('#8a1414'), 0, 1.08, .33);
  },
  extra_ladle() {
    const g = new THREE.Group();
    g.position.set(0, -.74, .08); g.rotation.x = 1.3;
    this.offArm().add(g);
    const steel = std('#d5dbe0', { metalness: .9, roughness: .2 });
    this.add(new THREE.CylinderGeometry(.022, .022, .8, 8), steel, 0, .3, 0, g);
    this.add(new THREE.SphereGeometry(.15, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), steel, 0, .72, .06, g).rotation.x = Math.PI * .6;
    this.add(new THREE.SphereGeometry(.11, 14, 10), lit('#ff4a2a', 1), 0, .72, .04, g);
  },

  /* -------------------------------------------------------------- Astra */
  extra_starHair() {
    // cabelo comprido que flutua como uma nebulosa
    const { head } = this;
    this.strands = [];
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (1.08 + .84 * (i / 8));
      const strand = new THREE.Group();
      strand.position.set(Math.cos(a) * .42, .14, Math.sin(a) * .42);
      head.add(strand);
      const color = new THREE.Color('#f3e6ff').lerp(new THREE.Color('#8f7bff'), (i % 3) / 2);
      const mat = std(color, { emissive: color, emissiveIntensity: .45 });
      for (let k = 0; k < 5; k++) this.add(new THREE.SphereGeometry(.17 - k * .024, 12, 10), mat, Math.cos(a) * k * .05, -k * .23, Math.sin(a) * k * .07, strand);
      this.strands.push(strand);
    }
  },
  extra_starRobe() {
    const tex = canvasTexture(256, 256, (g, w) => {
      const grad = g.createLinearGradient(0, 0, 0, w);
      grad.addColorStop(0, '#1c1440'); grad.addColorStop(.6, '#3a2b8a'); grad.addColorStop(1, '#c79bff');
      g.fillStyle = grad; g.fillRect(0, 0, w, w);
      for (let i = 0; i < 110; i++) { g.fillStyle = `rgba(255,255,255,${rand(.3, 1)})`; g.beginPath(); g.arc(rand(0, w), rand(0, w), rand(.6, 2.4), 0, Math.PI * 2); g.fill(); }
    });
    const cloth = std('#ffffff', { map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: .5, side: THREE.DoubleSide });
    this.skirt = this.add(new THREE.LatheGeometry([[.3, 1.15], [.36, .9], [.52, .5], [.82, .08]].map(([x, y]) => new THREE.Vector2(x, y)), 36), cloth, 0, 0, 0);
    this.add(new THREE.TorusGeometry(.33, .03, 8, 36), lit('#ffe9a8', 1.6), 0, 1.15, 0).rotation.x = Math.PI / 2;
    this.add(new THREE.OctahedronGeometry(.1, 0), lit('#ffd9f4', 2), 0, 1.6, .3);
    this.hover = .28;
  },
  extra_planets() {
    [['#ff9a6b', .14], ['#7fe8ff', .1], ['#ffd9f4', .18]].forEach(([c, r], i) => {
      const p = new THREE.Group();
      p.add(new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), lit(c, .5)));
      if (i === 2) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.6, .02, 6, 32), lit('#ffe9a8', 1)); ring.rotation.x = 1.2; p.add(ring); }
      this.root.add(p);
      this.orbiters.push({ obj: p, radius: 1.2 + i * .16, height: 1.5 + i * .5, bob: .1, speed: .5 + i * .22, offset: i * 2.1 });
    });
  },

  /* -------------------------------------------------------------- corpo: capivara */
  buildCapybara() {
    const { add, mats: m, body } = this;
    const fur = m.skin, dark = m.hair;
    this.legs = [-1, 1].map(s => {
      const pivot = new THREE.Group();
      pivot.position.set(s * .27, .5, .02);
      body.add(pivot);
      add(new THREE.CapsuleGeometry(.17, .18, 6, 12), fur, 0, -.16, 0, pivot);
      add(new THREE.SphereGeometry(.18, 16, 10), dark, 0, -.4, .09, pivot).scale.set(1, .5, 1.35);
      return { pivot, s };
    });
    this.torso = add(new THREE.SphereGeometry(.68, 32, 24), fur, 0, 1.08, 0);
    this.torso.scale.set(1, 1.08, .9);
    add(new THREE.SphereGeometry(.52, 28, 20), std('#d9a874', { roughness: .95 }), 0, 1.02, .24).scale.set(.95, 1.1, .85);
    this.core = new THREE.Object3D(); this.core.position.set(0, 1.15, .6); body.add(this.core);
    this.arms = [-1, 1].map(s => {
      const pivot = new THREE.Group();
      pivot.position.set(s * .6, 1.42, .1);
      body.add(pivot);
      add(new THREE.CapsuleGeometry(.13, .34, 6, 12), fur, 0, -.24, 0, pivot);
      const fist = add(new THREE.SphereGeometry(.15, 16, 12), dark, 0, -.52, .02, pivot);
      pivot.rotation.z = s * .14;
      return { pivot, fist, s };
    });
    // cabeça comprida e quadradona, com cara de quem já aceitou tudo
    const head = this.head = new THREE.Group();
    head.position.set(0, 2.02, .12); body.add(head);
    add(new RoundedBoxGeometry(.84, .72, .78, 5, .27), fur, 0, .06, 0, head);
    add(new RoundedBoxGeometry(.66, .5, .56, 5, .2), fur, 0, -.06, .44, head);
    add(new RoundedBoxGeometry(.44, .19, .16, 4, .08), dark, 0, .08, .67, head);
    const ink = std('#1a0f0a', { roughness: .25 }), white = std('#ffffff', { emissive: '#ffffff', emissiveIntensity: .4 });
    for (const s of [-1, 1]) {
      add(new THREE.SphereGeometry(.035, 10, 8), ink, s * .1, .1, .75, head);
      add(new THREE.SphereGeometry(.085, 18, 14), ink, s * .31, .17, .345, head);
      add(new THREE.SphereGeometry(.026, 8, 6), white, s * .32, .2, .425, head);
      const lid = add(new THREE.SphereGeometry(.1, 18, 10, 0, Math.PI * 2, 0, Math.PI * .46), fur, s * .31, .175, .345, head); lid.rotation.x = .25;
      add(new THREE.SphereGeometry(.13, 14, 10), dark, s * .34, .42, -.14, head).scale.set(.7, 1, .5);
    }
    add(new THREE.TorusGeometry(.11, .018, 6, 18, Math.PI * .8), ink, 0, -.1, .712, head).rotation.z = Math.PI * 1.1;
    // lenço de capitão e as laranjas equilibradas
    const scarf = std(this.char.colors.secondary, { roughness: .8 });
    const ring = add(new THREE.TorusGeometry(.46, .1, 10, 32), scarf, 0, 1.64, .04); ring.rotation.x = Math.PI / 2; ring.scale.y = .9;
    add(new THREE.ConeGeometry(.2, .46, 4), scarf, 0, 1.42, .56).rotation.set(Math.PI + .25, Math.PI / 4, 0);
    this.stack = new THREE.Group(); this.stack.position.set(0, .42, .02); head.add(this.stack);
    for (let i = 0; i < 3; i++) { const o = orange(.17 - i * .025); o.position.y = .14 + i * .27; this.stack.add(o); }
  },

  /* -------------------------------------------------------------- corpo: morcego */
  buildBat() {
    const { add, mats: m, body } = this;
    const fur = m.skin, dark = m.hair;
    this.hover = .5;
    const head = this.head = new THREE.Group(); // o corpo é uma bola de pelo: ela também é a cabeça
    head.position.set(0, 1.35, 0); body.add(head);
    add(new THREE.SphereGeometry(.78, 40, 28), fur, 0, 0, 0, head).scale.set(1, .96, .92);
    add(new THREE.SphereGeometry(.6, 30, 20), std('#cdb4ee', { roughness: 1 }), 0, -.16, .22, head).scale.set(.95, .85, .9);
    const ink = std('#150a22', { roughness: .2 }), tooth = std('#fffdf2', { roughness: .3 });
    const pink = std('#ff8fb0', { roughness: .9 });
    for (const s of [-1, 1]) {
      const ear = add(new THREE.ConeGeometry(.27, .72, 18), fur, s * .46, .82, -.04, head); ear.rotation.z = s * -.36; ear.scale.z = .45;
      const inner = add(new THREE.ConeGeometry(.17, .5, 14), pink, s * .455, .8, .05, head); inner.rotation.z = s * -.36; inner.scale.z = .35;
      add(new THREE.SphereGeometry(.17, 22, 16), std('#fff6d8', { roughness: .2 }), s * .26, .12, .66, head).scale.z = .6;
      add(new THREE.SphereGeometry(.085, 16, 12), ink, s * .24, .07, .745, head).scale.z = .5;
      const lid = add(new THREE.SphereGeometry(.185, 22, 12, 0, Math.PI * 2, 0, Math.PI * .5), dark, s * .26, .125, .66, head); lid.scale.z = .68; lid.rotation.z = s * -.12;
      const fang = add(new THREE.ConeGeometry(.04, .14, 8), tooth, s * .12, -.22, .76, head); fang.rotation.x = Math.PI;
      add(new THREE.SphereGeometry(.12, 12, 8), dark, s * .24, -.78, .16, head).scale.set(1, .5, 1.4);
    }
    add(new THREE.SphereGeometry(.05, 12, 8), pink, 0, -.04, .8, head);
    add(new THREE.TorusGeometry(.14, .018, 6, 20, Math.PI * .9), ink, 0, -.1, .775, head).rotation.z = Math.PI * 1.05;
    // gola de conde e touca de dormir
    const velvet = std(this.char.colors.accent, { roughness: .7, side: THREE.DoubleSide, emissive: '#5a1020', emissiveIntensity: .4 });
    const collar = add(new THREE.CylinderGeometry(.98, .7, .5, 30, 1, true, Math.PI * .62, Math.PI * .76), velvet, 0, -.02, -.1, head); collar.rotation.x = -.12;
    const cap = this.nightcap = new THREE.Group(); cap.position.set(0, .66, 0); head.add(cap);
    const wool = std('#f2ecff', { roughness: 1 });
    add(new THREE.TorusGeometry(.34, .085, 10, 28), wool, 0, 0, 0, cap).rotation.x = Math.PI / 2;
    for (let i = 0; i < 5; i++) { const c = add(new THREE.SphereGeometry(.32 - i * .05, 16, 12), std(i % 2 ? '#5a6bd8' : '#8fa2ff', { roughness: .95 }), i * .13, .12 + i * .15 - i * i * .02, 0, cap); c.scale.y = .85; }
    add(new THREE.SphereGeometry(.12, 12, 10), wool, .72, .36, 0, cap);
    this.core = new THREE.Object3D(); this.core.position.set(0, 1.35, .6); body.add(this.core);
    // asas no lugar dos braços
    const shape = new THREE.Shape();
    shape.moveTo(0, .2); shape.quadraticCurveTo(.6, .62, 1.25, .5); shape.quadraticCurveTo(1.12, .1, 1.1, -.2);
    shape.quadraticCurveTo(.86, -.02, .76, -.36); shape.quadraticCurveTo(.52, -.12, .4, -.42); shape.quadraticCurveTo(.2, -.16, 0, -.22); shape.closePath();
    const wing = new THREE.ExtrudeGeometry(shape, { depth: .03, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2 });
    const skinMat = std('#4a2c78', { roughness: .7, side: THREE.DoubleSide, emissive: '#2a1050', emissiveIntensity: .5 });
    this.wings = [];
    this.arms = [-1, 1].map(s => {
      const pivot = new THREE.Group(); pivot.position.set(s * .62, 1.42, -.08); body.add(pivot);
      const flap = new THREE.Group(); pivot.add(flap); flap.scale.x = s;
      add(wing.clone(), skinMat, 0, 0, 0, flap);
      add(new THREE.CylinderGeometry(.03, .045, 1.2, 8), dark, .6, .4, .02, flap).rotation.z = -1.26;
      this.wings.push({ flap, s });
      const fist = add(new THREE.SphereGeometry(.08, 10, 8), dark, s * .3, -.3, .2, pivot);
      return { pivot, fist, s };
    });
    wing.dispose();
  },

  /* -------------------------------------------------------------- corpo: robô de ferro-velho */
  buildRobot() {
    const { add, body } = this;
    const RB = (w, h, d, r = .06) => new RoundedBoxGeometry(w, h, d, 3, r);
    const teal = std('#3f7f7a', { metalness: .45, roughness: .5 });
    const rust = std('#b5642c', { metalness: .35, roughness: .8 });
    const steel = std('#98a2a6', { metalness: .85, roughness: .35 });
    const rubber = std('#22262a', { roughness: .95 });
    const amber = std('#ffe04a', { metalness: .3, roughness: .45 });
    this.flashMats = [teal, rust, steel, rubber, amber];
    this.legs = [-1, 1].map(s => {
      const pivot = new THREE.Group(); pivot.position.set(s * .3, .78, 0); body.add(pivot);
      for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(.1, .035, 8, 16), steel, 0, -.08 - i * .11, 0, pivot).rotation.x = Math.PI / 2;
      add(RB(.36, .2, .56, .07), s < 0 ? rust : amber, 0, -.62, .07, pivot);
      return { pivot, s };
    });
    // peito de máquina de lavar, com a portinhola acesa
    this.torso = add(RB(1.12, 1.06, .74, .12), teal, 0, 1.36, 0);
    add(RB(.5, .3, .03, .01), rust, -.28, 1.02, .37).rotation.z = .08;
    add(new THREE.TorusGeometry(.29, .06, 12, 36), steel, 0, 1.36, .39);
    this.drum = new THREE.Group(); this.drum.position.set(0, 1.36, .385); body.add(this.drum);
    add(new THREE.CircleGeometry(.27, 32), lit('#ffb02e', 1.3), 0, 0, 0, this.drum);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; add(new THREE.BoxGeometry(.05, .2, .02), rubber, Math.cos(a) * .14, Math.sin(a) * .14, .012, this.drum).rotation.z = a; }
    for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(.045, .045, .05, 12), [amber, rust, steel][i], .22 + i * .12, 1.8, .37).rotation.x = Math.PI / 2;
    this.core = new THREE.Object3D(); this.core.position.set(0, 1.4, .45); body.add(this.core);
    // escapamentos nas costas
    this.pipes = [-1, 1].map(s => { add(new THREE.CylinderGeometry(.08, .08, .7, 12), steel, s * .32, 1.95, -.36).rotation.x = -.2; return V(s * .32, 2.32, -.43); });
    this.arms = [-1, 1].map(s => {
      add(new THREE.SphereGeometry(.21, 18, 14), s < 0 ? amber : rust, s * .68, 1.74, 0);
      const pivot = new THREE.Group(); pivot.position.set(s * .74, 1.7, 0); body.add(pivot);
      for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(.085, .035, 8, 14), rubber, 0, -.14 - i * .1, 0, pivot).rotation.x = Math.PI / 2;
      add(RB(.28, .3, .28, .06), s < 0 ? teal : amber, 0, -.62, 0, pivot);
      const fist = add(RB(.32, .24, .32, .07), steel, 0, -.86, 0, pivot);
      pivot.rotation.z = s * .14;
      return { pivot, fist, s };
    });
    // cabeça de lata com um olhão e uma luzinha piscando
    const head = this.head = new THREE.Group(); head.position.set(0, 2.3, 0); body.add(head);
    add(new THREE.CylinderGeometry(.14, .18, .2, 14), rubber, 0, -.36, 0, head);
    add(new THREE.CylinderGeometry(.42, .46, .56, 28), rust, 0, 0, 0, head);
    add(new THREE.SphereGeometry(.42, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), steel, 0, .28, 0, head).scale.y = .55;
    const eye = add(new THREE.CylinderGeometry(.23, .25, .16, 28), steel, -.08, .04, .43, head); eye.rotation.x = Math.PI / 2;
    add(new THREE.CircleGeometry(.19, 28), lit('#ffe04a', 1.7), -.08, .04, .515, head);
    this.pupil = add(new THREE.CircleGeometry(.075, 20), rubber, -.08, .04, .52, head);
    add(new THREE.CircleGeometry(.06, 16), lit('#ff5a3d', 1.6), .27, .1, .405, head).rotation.y = .6;
    for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(.04, .1, .03), rubber, -.14 + i * .07, -.19, .455, head);
    add(new THREE.CylinderGeometry(.015, .015, .42, 6), steel, .2, .66, 0, head).rotation.z = -.2;
    this.bulb = glowSprite('#ff7a3d', .4, 2.2); this.bulb.position.set(.25, .88, 0); head.add(this.bulb);
  },

  /* -------------------------------------------------------------- corpo: minhoca (Sargento Tussy) */
  buildWorm() {
    const { add, mats: m, body } = this;
    const skin = m.skin;
    skin.roughness = .38; // minhoca é úmida
    const band = std('#e0b878', { roughness: .4 }), ridge = std('#74883a', { roughness: .5 });
    this.flashMats.push(band, ridge);
    // anéis empilhados: cada um num grupo próprio, para o corpo ondular
    this.segs = [];
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      g.position.y = .26 + i * .185;
      body.add(g);
      const r = .43 - i * .012, mat = i === 4 || i === 5 ? band : skin; // a faixa clara das minhocas de terra
      add(new THREE.SphereGeometry(r, 28, 18), mat, 0, 0, 0, g).scale.y = .5;
      add(new THREE.TorusGeometry(r * .93, .045, 8, 30), mat === band ? band : ridge, 0, -.09, 0, g).rotation.x = Math.PI / 2;
      this.segs.push(g);
    }
    // rabo esparramado no chão
    for (let i = 0; i < 7; i++) {
      const a = 2.5 + i * .42, rr = .5 + i * .07;
      add(new THREE.SphereGeometry(.31 - i * .035, 18, 12), i % 2 ? ridge : skin, Math.cos(a) * rr, .2 - i * .012, -Math.sin(a) * rr * .8);
    }
    this.core = new THREE.Object3D(); this.core.position.set(0, 1.25, .45); body.add(this.core);

    // faixa de sargento com medalhas de tampinha
    const chest = this.segs[6];
    const sash = add(new THREE.TorusGeometry(.43, .055, 8, 36), std('#7a2a20', { roughness: .9 }), 0, -.12, 0, chest); sash.rotation.set(Math.PI / 2, .5, 0);
    ['#ffd23a', '#cfd6da', '#ff7a3d'].forEach((c, i) => {
      const cap = add(new THREE.CylinderGeometry(.085, .085, .04, 12), std(c, { metalness: .85, roughness: .3 }), -.2 + i * .17, -.06 - i * .07, .4 - Math.abs(i - 1) * .05, chest);
      cap.rotation.x = Math.PI / 2;
    });

    const head = this.head = new THREE.Group(); head.position.set(0, 2.1, .04); body.add(head);
    add(new THREE.SphereGeometry(.5, 36, 26), skin, 0, 0, 0, head).scale.set(1, .98, .95);
    const snout = add(new THREE.SphereGeometry(.3, 24, 18), skin, 0, -.1, .34, head); snout.scale.set(1.15, .8, .8);
    // olhos de tamanhos diferentes, cada um olhando pra um lado
    const ink = std('#120d08', { roughness: .15 }), white = std('#fffdf2', { roughness: .2 });
    for (const [x, y, r, px, py] of [[-.2, .17, .2, .05, -.03], [.2, .13, .135, .035, .03]]) {
      add(new THREE.SphereGeometry(r, 24, 18), white, x, y, .38, head);
      add(new THREE.SphereGeometry(r * .42, 16, 12), ink, x + px, y + py, .38 + r * .74, head);
      const brow = add(new THREE.CapsuleGeometry(.04, r * 1.5, 4, 10), m.hair, x, y + r + .04, .46, head);
      brow.rotation.z = Math.PI / 2 + (x < 0 ? -.32 : .4);
    }
    // bigodão, sorriso faltando dente e uma cicatriz
    this.stache = new THREE.Group(); this.stache.position.set(0, -.1, .6); head.add(this.stache);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) add(new THREE.SphereGeometry(.1 - i * .018, 12, 10), m.hair, s * (.07 + i * .095), -.015 - Math.sin(i * .9) * .05 + i * .035, -i * .035, this.stache);
    add(new THREE.SphereGeometry(.15, 18, 12), std('#4a1420'), 0, -.25, .47, head).scale.set(1.25, .55, .6);
    for (const x of [-.1, .07]) add(new THREE.BoxGeometry(.07, .075, .03), white, x, -.215, .565, head);
    const scar = std('#d98a78');
    add(new THREE.CapsuleGeometry(.014, .2, 4, 6), scar, .38, -.04, .3, head).rotation.z = .5;

    // capacete: um escorredor de macarrão com estrela
    const tin = std('#c3cbd0', { metalness: .9, roughness: .25, side: THREE.DoubleSide });
    const helmet = this.helmet = new THREE.Group(); helmet.position.set(0, .24, -.04); helmet.rotation.set(-.16, 0, .1); head.add(helmet);
    add(new THREE.SphereGeometry(.53, 34, 16, 0, Math.PI * 2, 0, Math.PI * .48), tin, 0, 0, 0, helmet);
    add(new THREE.TorusGeometry(.53, .035, 8, 40), tin, 0, .03, 0, helmet).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) add(new THREE.TorusGeometry(.11, .025, 8, 16), tin, s * .6, .04, 0, helmet).rotation.x = Math.PI / 2;
    for (let r = 0; r < 3; r++) for (let i = 0; i < 12 - r * 3; i++) {
      const a = i / (12 - r * 3) * Math.PI * 2 + r * .3, th = 1.2 - r * .36;
      const hole = add(new THREE.SphereGeometry(.03, 8, 6), ink, Math.cos(a) * Math.sin(th) * .525, Math.cos(th) * .525, Math.sin(a) * Math.sin(th) * .525, helmet); hole.castShadow = false;
    }
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, rr = i % 2 ? .055 : .13; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
    const badge = add(new THREE.ExtrudeGeometry(star, { depth: .03, bevelEnabled: false }), lit('#ff3b2f', .6), 0, .28, .46, helmet); badge.rotation.x = -.55;

    // bracinhos de macarrão: luva de boxe gigante num, gancho no outro
    const main = this.side === 0 ? 1 : 0;
    this.arms = [-1, 1].map((s, i) => {
      const pivot = new THREE.Group(); pivot.position.set(s * .4, 1.5, .06); body.add(pivot);
      add(new THREE.CapsuleGeometry(.065, .4, 6, 12), skin, 0, -.25, 0, pivot);
      const fist = new THREE.Group(); fist.position.set(0, -.6, .04); pivot.add(fist);
      if (i === main) {
        const g = this.glove = boxingGlove(); g.scale.setScalar(.62); fist.add(g);
      } else {
        add(new THREE.SphereGeometry(.09, 12, 10), skin, 0, 0, 0, fist);
        const hook = hookMesh(); hook.scale.setScalar(.42); hook.position.y = -.2; fist.add(hook);
        for (let k = 0; k < 3; k++) add(new THREE.TorusGeometry(.12, .022, 6, 18), std('#c9a46a', { roughness: 1 }), 0, .1 + k * .045, 0, fist).rotation.x = Math.PI / 2;
      }
      return { pivot, fist, s };
    });
    this.swing = { x: 0, y: 0 }; // deslocamento do gancho (ver grapple e swingAway)
  },

  /* Corda do gancho, presa lá em cima, enquanto ele balança. */
  setRope(on) {
    if (on === !!this.rope) return;
    if (!on) { dispose(this.rope); this.rope = null; return; }
    this.rope = new THREE.Group();
    const line = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 1, 8), std('#c9a46a', { roughness: 1 }));
    line.geometry.translate(0, .5, 0);
    this.rope.add(line);
    this.root.add(this.rope);
  },

  /* Desvio: o golpe passa por baixo e ele volta balançando. */
  async swingAway() {
    if (!this.swing || this.swinging) return;
    this.swinging = true;
    sfx('whoosh');
    this.setRope(true);
    await tween(760, (k, t) => {
      this.swing.x = Math.sin(t * Math.PI * 2) * 1.5;
      this.swing.y = Math.sin(t * Math.PI) * 2.7;
    }, ease.linear);
    this.swing.x = this.swing.y = 0;
    this.setRope(false);
    this.swinging = false;
  },

  /* Detalhes vivos de cada um, a cada quadro. */
  updateHero(t, p, dt) {
    this.updateNew(t, p, dt);
    if (this.segs) {
      const run = Math.min(1, (this.speed || 0) / 5);
      const wave = i => Math.sin(p * 2.6 - i * .55) * (.018 + i * .011) * (1 + run * 1.5);
      this.segs.forEach((g, i) => { g.position.x = wave(i); g.position.z = Math.cos(p * 1.9 - i * .5) * .012 * i; g.scale.setScalar(1 + Math.sin(p * 3.4 - i * .8) * .025); });
      this.head.position.x = wave(9.5);
      this.arms.forEach(a => { a.pivot.position.x = a.s * .4 + wave(7); });
      this.helmet.rotation.z = .1 - this.recoil.x * .5 + Math.sin(p * 2.6) * .03;
      this.stache.rotation.z = Math.sin(p * 5) * .05;
      this.body.position.x = this.swing.x;
      this.body.position.y += this.swing.y;
      if (this.rope) {
        this.rope.position.set(this.swing.x, this.swing.y + 2.4, 0);
        const up = V(-this.swing.x, 9 - this.swing.y, 0);
        this.rope.scale.y = up.length();
        this.rope.quaternion.setFromUnitVectors(V(0, 1, 0), up.normalize());
      }
    }
    if (this.jets) for (const j of this.jets) j.scale.setScalar(.36 + Math.min(1, (this.speed || 0) / 6) * .7 + Math.sin(t * 40) * .05);
    if (this.hatGear) this.hatGear.rotation.z -= dt * 1.4;
    if (this.clockHalo) { this.clockHalo.userData.hands[0].rotation.z = -t * .5; this.clockHalo.userData.hands[1].rotation.z = -t * 3; }
    if (this.strands) this.strands.forEach((s, i) => { s.rotation.x = -.12 + Math.sin(p * 1.5 + i * .6) * .12 - Math.min(1, (this.speed || 0) / 6) * .5; s.rotation.z = Math.sin(p * 1.1 + i) * .09; });
    if (this.skirt) this.skirt.rotation.z = Math.sin(p * 1.9) * .025;
    if (this.stack) { this.stack.rotation.z = -this.head.rotation.z * 2.2 + Math.sin(p * 1.7) * .05; this.stack.children.forEach((o, i) => { o.position.x = Math.sin(p * 1.7 + i * .7) * .02 * (i + 1); }); }
    if (this.wings) for (const w of this.wings) w.flap.rotation.set(0, w.s * Math.sin(p * 7) * .5, w.s * Math.sin(p * 7 - .5) * .28);
    if (this.nightcap) this.nightcap.rotation.z = Math.sin(p * 1.6) * .08;
    if (this.drum) this.drum.rotation.z -= dt * (1.5 + (this.speed || 0));
    if (this.pupil) this.pupil.position.x = -.08 + Math.sin(p * .9) * .05;
    if (this.bulb) this.bulb.material.opacity = Math.sin(t * 6) > 0 ? 1 : .15;
    if (this.pipes && Math.random() < dt * 5) {
      const at = this.body.localToWorld(this.pipes[Math.random() < .5 ? 0 : 1].clone());
      this.arena.smoke.emit({ pos: at, vel: V(0, .9, 0), color: '#59616a', size: .28, life: 1, alpha: .4 });
    }
  },
};

/* ---------------------------------------------------------------- objetos usados também nos golpes */
export function yarnBall(r, color) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), std(color, { roughness: .95 })));
  const thread = std(new THREE.Color(color).multiplyScalar(1.25), { roughness: .9, emissive: color, emissiveIntensity: .25 });
  for (let i = 0; i < 9; i++) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(r * 1.005, r * .055, 6, 34), thread);
    loop.rotation.set(i * .7, i * 1.1, i * .35);
    g.add(loop);
  }
  g.traverse(o => { o.castShadow = true; });
  return g;
}

export function boxingGlove() {
  const g = new THREE.Group();
  const red = std('#e0281e', { roughness: .28 }), white = std('#f7f3ea', { roughness: .7 });
  const put = (geo, mat, x, y, z, sc) => { const q = new THREE.Mesh(geo, mat); q.position.set(x, y, z); if (sc) q.scale.set(...sc); q.castShadow = true; g.add(q); return q; };
  put(new THREE.SphereGeometry(.42, 28, 20), red, 0, -.18, .04, [1, 1.05, 1.05]);
  put(new THREE.SphereGeometry(.2, 18, 14), red, .3, -.04, .22, [.85, 1.25, .9]);
  put(new THREE.CylinderGeometry(.27, .3, .3, 24), white, 0, .28, 0);
  put(new THREE.TorusGeometry(.29, .035, 8, 26), red, 0, .42, 0).rotation.x = Math.PI / 2;
  return g;
}

export function hookMesh() {
  const g = new THREE.Group(), steel = std('#cfd6da', { metalness: .95, roughness: .2 });
  for (let i = 0; i < 3; i++) {
    const claw = new THREE.Group(); claw.rotation.y = i * Math.PI * 2 / 3;
    const arc = new THREE.Mesh(new THREE.TorusGeometry(.26, .05, 8, 18, Math.PI * .95), steel); arc.position.set(.26, 0, 0); arc.rotation.z = Math.PI;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(.08, .2, 8), steel); tip.position.set(.52, .08, 0);
    claw.add(arc, tip); g.add(claw);
  }
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .7, 10), steel); shaft.position.y = .2; g.add(shaft);
  g.traverse(o => { o.castShadow = true; });
  return g;
}

export function orange(r) {
  const g = new THREE.Group();
  const peel = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), std('#ff9a1f', { roughness: .55, emissive: '#7a3000', emissiveIntensity: .25 }));
  peel.castShadow = true; g.add(peel);
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(r * .35, 10, 6), std('#4fae3c')); leaf.scale.set(1, .25, .5); leaf.position.set(r * .25, r, 0); g.add(leaf);
  return g;
}

export function chili(len = 1) {
  const g = new THREE.Group();
  const curve = new THREE.QuadraticBezierCurve3(V(0, .5, 0), V(.06, 0, 0), V(.26, -.5, 0));
  const geo = new THREE.TubeGeometry(curve, 18, .13, 10);
  const pos = geo.attributes.position, c = V();
  for (let i = 0; i < pos.count; i++) { // afina até a ponta
    const k = Math.floor(i / 11) / 18;
    curve.getPointAt(Math.min(1, k), c);
    const s = Math.sqrt(Math.max(.002, 1 - k * k));
    pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * s, c.y + (pos.getY(i) - c.y) * s, c.z + (pos.getZ(i) - c.z) * s);
  }
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, std('#ff2a1a', { roughness: .2, emissive: '#a00c00', emissiveIntensity: .7 })));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.14, 14, 10), std('#3f9a3a')); cap.position.y = .5; cap.scale.y = .6; g.add(cap);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.03, .045, .24, 8), std('#3f9a3a')); stem.position.set(-.03, .64, 0); stem.rotation.z = .25; g.add(stem);
  g.scale.setScalar(len);
  return g;
}

export function gear(r, teeth, mat) {
  const s = new THREE.Shape();
  for (let i = 0; i < teeth * 4; i++) { const a = i / (teeth * 4) * Math.PI * 2, rr = i % 4 < 2 ? r : r * .78; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
  s.closePath();
  const hole = new THREE.Path(); hole.absarc(0, 0, r * .3, 0, Math.PI * 2, true); s.holes.push(hole);
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: r * .25, bevelEnabled: false }), mat);
  m.castShadow = true;
  return m;
}

/* Mostrador de luz: aro, algarismos e dois ponteiros (userData.hands). */
export function clockFace(r, color = '#ffcf6b') {
  const g = new THREE.Group();
  const glow = (o = {}) => new THREE.MeshBasicMaterial({ color: hdr(color, 1.5), transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, ...o });
  const tex = canvasTexture(512, 512, (c, w) => {
    c.translate(w / 2, w / 2); c.strokeStyle = c.fillStyle = '#fff';
    for (const [rr, lw] of [[248, 10], [222, 3], [150, 3]]) { c.lineWidth = lw; c.beginPath(); c.arc(0, 0, rr, 0, Math.PI * 2); c.stroke(); }
    c.font = 'bold 44px serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => { c.save(); c.rotate(i * Math.PI / 6); c.fillText(n, 0, -186); c.restore(); });
  });
  g.add(new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), glow({ map: tex })));
  g.userData.hands = [[.42, .05], [.64, .032]].map(([len, w]) => {
    const pivot = new THREE.Group();
    const hand = new THREE.Mesh(new THREE.PlaneGeometry(r * w * 1.6, r * len), glow({ color: hdr('#ffffff', 1.8) }));
    hand.position.set(0, r * len / 2, .02);
    pivot.add(hand); g.add(pivot);
    return pivot;
  });
  return g;
}
