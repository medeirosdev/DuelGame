/* ==========================================================================
   Acessórios das variantes (skins.js) e da carta criada pelo jogador.
   Cada extra_* é uma peça que o Fighter veste quando o nome está em look.extras.
   As medidas partem do raio da cabeça, então servem em gente, cachorro e tubarão.
   ========================================================================== */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V, canvasTexture } from './util.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .65, ...o });
const TAU = Math.PI * 2;

export const SkinParts = {
  headR() { return this.char.look.shark ? .82 : .52; },

  extra_shades() {
    const { add, head } = this, r = this.headR();
    const lens = std('#0b0b12', { roughness: .08, metalness: .7 }), frame = std(this.char.look.frame || '#17151c', { roughness: .3, metalness: .4 });
    const g = new THREE.Group(); g.position.set(0, r * .17, 0); head.add(g);
    for (const s of [-1, 1]) {
      const l = add(new RoundedBoxGeometry(r * .58, r * .36, r * .1, 3, r * .05), lens, s * r * .36, 0, r * 1.02, g); l.rotation.y = s * .32;
      const top = add(new RoundedBoxGeometry(r * .64, r * .08, r * .14, 2, r * .03), frame, s * r * .36, r * .17, r * 1.02, g); top.rotation.y = s * .32;
      const arm = add(new THREE.BoxGeometry(r * .05, r * .07, r * 1), frame, s * r * .93, r * .12, r * .45, g); arm.rotation.y = s * -.22;
    }
    add(new THREE.BoxGeometry(r * .2, r * .07, r * .08), frame, 0, r * .1, r * 1.1, g);
  },

  extra_strawHat() {
    const { add, head } = this, r = this.headR(), straw = std('#e8c46a', { roughness: .95, side: THREE.DoubleSide });
    const g = new THREE.Group(); g.position.set(0, r * .62, -r * .08); g.rotation.x = -.16; head.add(g);
    add(new THREE.CylinderGeometry(r * 1.95, r * 2.05, r * .08, 40), straw, 0, 0, 0, g);
    add(new THREE.CylinderGeometry(r * .88, r * 1.08, r * .62, 32), straw, 0, r * .32, 0, g);
    add(new THREE.CylinderGeometry(r * 1.06, r * 1.1, r * .18, 32), std('#e0433d'), 0, r * .14, 0, g);
    for (let i = 1; i < 5; i++) add(new THREE.TorusGeometry(r * (1.05 + i * .21), r * .022, 6, 44), std('#c99b3f'), 0, r * .05, 0, g).rotation.x = Math.PI / 2;
  },

  extra_lei() { // colar de flores
    const { add, body } = this, colors = ['#ff5aa8', '#ffd84a', '#ff8a3d', '#ffffff', '#7dffea'];
    for (let i = 0; i < 15; i++) {
      const a = i / 15 * TAU, f = add(new THREE.SphereGeometry(.075, 10, 8), std(colors[i % 5]), Math.sin(a) * .29, 1.74 + Math.cos(a) * -.12 - .06, Math.cos(a) * .25 + .06, body);
      f.scale.y = .6;
    }
  },

  extra_floatie(look, B) { // boia de piscina
    const { add, body } = this, shark = look.shark, r = shark ? .95 : .5 * (B || 1), y = shark ? .52 : 1.08;
    const tex = canvasTexture(256, 32, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#ff4f7d'; g.fillRect(i * w / 8, 0, w / 8, h); } });
    const ring = add(new THREE.TorusGeometry(r, shark ? .2 : .155, 18, 48), new THREE.MeshStandardMaterial({ map: tex, roughness: .22 }), 0, y, 0, body);
    ring.rotation.x = Math.PI / 2;
    if (shark) return;
    // pescoço de patinho na frente
    const duck = std('#ffd23a', { roughness: .3 });
    add(new THREE.CapsuleGeometry(.085, .26, 6, 12), duck, 0, y + .2, r + .1, body);
    add(new THREE.SphereGeometry(.14, 18, 14), duck, 0, y + .45, r + .13, body);
    add(new THREE.ConeGeometry(.055, .14, 10), std('#ff7a1a'), 0, y + .43, r + .3, body).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) add(new THREE.SphereGeometry(.024, 8, 8), std('#111111', { roughness: .2 }), s * .07, y + .5, r + .24, body);
  },

  extra_santaHat(look) { // gorro de Natal, ou touca de dormir com look.cap
    const { add, head } = this, r = this.headR(), cloth = std(look.cap || '#d81f35', { roughness: .95 }), fur = std('#ffffff', { roughness: 1 });
    const g = new THREE.Group(); g.position.set(0, r * .5, -r * .06); g.rotation.x = -.18; head.add(g);
    const band = add(new THREE.TorusGeometry(r * 1, r * .17, 12, 36), fur, 0, 0, 0, g); band.rotation.x = Math.PI / 2;
    let x = 0, y = r * .1;
    for (let i = 0; i < 7; i++) { // cone que vai tombando para o lado
      const k = i / 7, seg = add(new THREE.CylinderGeometry(r * (1 - k) * .86 + .02, r * (1.02 - k * .9), r * .3, 22), cloth, x, y, 0, g);
      seg.rotation.z = -k * 1.5; x += Math.sin(k * 1.5) * r * .26; y += Math.cos(k * 1.5) * r * .24;
    }
    add(new THREE.SphereGeometry(r * .2, 14, 12), fur, x + r * .05, y - r * .04, 0, g);
  },

  extra_topHat() {
    const { add, head } = this, r = this.headR(), felt = std('#17131f', { roughness: .45 });
    const g = new THREE.Group(); g.position.set(0, r * .74, -r * .05); g.rotation.set(-.1, 0, -.1); head.add(g);
    add(new THREE.CylinderGeometry(r * 1.4, r * 1.4, r * .07, 36), felt, 0, 0, 0, g);
    add(new THREE.CylinderGeometry(r * .95, r * .84, r * 1.15, 32), felt, 0, r * .58, 0, g);
    add(new THREE.CylinderGeometry(r * .87, r * .88, r * .2, 32), std('#ffc53a', { metalness: .6, roughness: .3 }), 0, r * .14, 0, g);
  },

  extra_bowTie(look) {
    const { add, body } = this, m = std(look.tie || '#c81e3a', { roughness: .4, emissive: look.tie || '#c81e3a', emissiveIntensity: .15 });
    for (const s of [-1, 1]) { const w = add(new THREE.ConeGeometry(.085, .15, 4), m, s * .085, 1.83, .24, body); w.rotation.z = s * Math.PI / 2; w.scale.z = .5; }
    add(new THREE.SphereGeometry(.035, 10, 8), m, 0, 1.83, .26, body);
  },

  extra_chefHat() {
    const { add, head } = this, r = this.headR(), w = std('#fbfaf6', { roughness: .95 });
    const g = new THREE.Group(); g.position.set(0, r * .66, -r * .06); g.rotation.x = -.14; head.add(g);
    add(new THREE.CylinderGeometry(r * .92, r * .88, r * .62, 30), w, 0, r * .26, 0, g);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; add(new THREE.SphereGeometry(r * .46, 16, 12), w, Math.cos(a) * r * .6, r * .78, Math.sin(a) * r * .6, g); }
    add(new THREE.SphereGeometry(r * .7, 18, 14), w, 0, r * .86, 0, g);
  },

  extra_apron(look, B) {
    const { add, body } = this;
    const tex = canvasTexture(256, 320, (g, w, h) => {
      g.fillStyle = look.apron || '#c5372e'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '800 50px "Bricolage Grotesque", sans-serif'; g.fillText('REI DO', w / 2, 104); g.fillText('CHURRAS', w / 2, 158);
      g.font = '84px sans-serif'; g.fillText('🍖', w / 2, 268);
    });
    const front = add(new THREE.CylinderGeometry(.4 * B, .44 * B, .92, 26, 1, true, -.95, 1.9), new THREE.MeshStandardMaterial({ map: tex, roughness: .85, side: THREE.DoubleSide }), 0, 1.22, -.04, body);
    front.scale.z = .78;
    const strap = std('#8f1f1a');
    for (const s of [-1, 1]) add(new THREE.CapsuleGeometry(.02, .24, 4, 8), strap, s * .15, 1.78, .2, body).rotation.set(-.35, 0, s * .12);
  },

  extra_katana() { // atravessada nas costas
    const g = new THREE.Group(); g.position.set(0, 1.5, -.34); g.rotation.z = .85; this.body.add(g);
    const { add } = this;
    add(new RoundedBoxGeometry(.09, 1.25, .06, 2, .025), std('#1b1420', { roughness: .25 }), 0, -.12, 0, g);
    add(new THREE.CylinderGeometry(.1, .1, .03, 18), std('#ffc53a', { metalness: .9, roughness: .25 }), 0, .53, 0, g).scale.z = .6;
    add(new THREE.CylinderGeometry(.032, .032, .36, 10), std('#2f86ff'), 0, .72, 0, g);
    for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(.034, .008, 6, 12), std('#f4f2ee'), 0, .58 + i * .07, 0, g).rotation.x = Math.PI / 2 + .4;
  },

  extra_neon(look, B) { // fita de LED pelo corpo
    const { add, body } = this, led = new THREE.MeshStandardMaterial({ color: '#7dffea', emissive: look.neon || '#2af0ff', emissiveIntensity: 2.4 });
    for (const y of [1.22, 1.58]) { const r = add(new THREE.TorusGeometry(.355 * B, .018, 8, 44), led, 0, y, 0, body); r.rotation.x = Math.PI / 2; r.scale.y = .78; }
    for (const a of this.arms) if (a.elbow) add(new THREE.TorusGeometry(.14, .016, 8, 24), led, 0, -.1, 0, a.elbow).rotation.x = Math.PI / 2;
  },

  extra_gold() { // ouro maciço: pelo metálico e faíscas em volta
    for (const m of this.flashMats) {
      if (m !== this.mats.skin) continue;
      m.color.set('#ffb81f'); m.metalness = .85; m.roughness = .28; if (m.sheen) m.sheen = 0;
    }
    const star = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffc53a', emissiveIntensity: 1.8 });
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(.09, 0), star); s.scale.y = 1.7;
      this.root.add(s);
      this.orbiters.push({ obj: s, radius: 1.5, speed: 1.1, offset: i / 4 * TAU, height: 1.2 + (i % 2) * .7, bob: .25 });
    }
  },

  extra_snorkel() {
    const { add, head } = this, r = this.headR(), rub = std('#ff8a1f', { roughness: .4 });
    const glass = add(new RoundedBoxGeometry(r * 1.35, r * .58, r * .16, 3, r * .07), new THREE.MeshStandardMaterial({ color: '#8fe3ff', transparent: true, opacity: .42, roughness: .05, metalness: .4 }), 0, r * .2, r * 1.02, head);
    glass.castShadow = false;
    add(new THREE.TorusGeometry(r * 1.05, r * .05, 8, 40), rub, 0, r * .2, 0, head).rotation.x = Math.PI / 2;
    const path = new THREE.CatmullRomCurve3([V(r * .25, -r * .42, r * .98), V(r * .85, -r * .35, r * .75), V(r * 1.2, r * .3, r * .1), V(r * 1.2, r * 1.35, -r * .1)]);
    add(new THREE.TubeGeometry(path, 24, r * .075, 8, false), rub, 0, 0, 0, head);
  },
};
