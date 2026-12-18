/* ==========================================================================
   Acessórios da leva nova (Kaio Zênite, Lúcio Lanterna, Sinuca Master,
   Jhon Flamengo, Mr. Palmeiras e Ultimate Medeiros). Entram no protótipo do
   Fighter, como os de heroes3d.js: `this` é o boneco.
   ========================================================================== */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { hdr, glowSprite, canvasTexture } from './util.js';

const R = .52; // raio da cabeça (o mesmo de fighter.js)
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .6, ...o });
const lit = (color, k = 1.2, o = {}) => std(color, { emissive: color, emissiveIntensity: k, ...o });
const glow = (color, k = 1.4, o = {}) => new THREE.MeshBasicMaterial({ color: hdr(color, k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, ...o });

/* Fantasminha: cabeça redonda, cauda em cone e dois olhos. Também usado nos golpes. */
export function ghost(color = '#8dffb4', size = 1) {
  const g = new THREE.Group();
  const body = std(color, { emissive: color, emissiveIntensity: .9, transparent: true, opacity: .8, depthWrite: false });
  const head = new THREE.Mesh(new THREE.SphereGeometry(.22 * size, 18, 14), body);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(.21 * size, .5 * size, 16, 1, true), body);
  tail.position.y = -.26 * size; tail.rotation.x = Math.PI;
  const eye = std('#0b0a12');
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.04 * size, 8, 8), eye); e.position.set(s * .08 * size, .03 * size, .19 * size); g.add(e); }
  g.add(head, tail, glowSprite(color, .9 * size, 1.4));
  return g;
}

/* Bola de sinuca com número (a branca não tem). */
export function poolBall(n = 0, r = .22) {
  const COLORS = ['#f6f3ea', '#f5c518', '#1f4fd1', '#d8262b', '#5a2a8a', '#f07a1e', '#1d8a3c', '#7a1f1f', '#111111'];
  const color = COLORS[n > 8 ? n - 8 : n];
  const tex = canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = n > 8 ? '#f6f3ea' : color; g.fillRect(0, 0, w, h);
    if (n > 8) { g.fillStyle = color; g.fillRect(0, h * .25, w, h * .5); }
    if (n) {
      for (const x of [w * .25, w * .75]) {
        g.fillStyle = '#fbfaf5'; g.beginPath(); g.arc(x, h / 2, h * .2, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#111'; g.font = `900 ${h * .24}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), x, h / 2 + 2);
      }
    }
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), std('#ffffff', { map: tex, roughness: .12, metalness: .05 }));
  ball.castShadow = true;
  return ball;
}

/* Cristal de gelo alongado. */
export function iceShard(len = .6, mat) {
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(.16, 0), mat || std('#c8f1ff', { emissive: '#3aa8ff', emissiveIntensity: .55, roughness: .08, metalness: .1, transparent: true, opacity: .88, flatShading: true }));
  m.scale.set(.7, len / .32, .7);
  m.castShadow = true;
  return m;
}

/* Tecido listrado na horizontal (camisa e bandeira). */
const stripes = (a, b, n = 8, w = 128, h = 256) => canvasTexture(w, h, (g) => {
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(0, i * h / n, w, h / n + 1); }
});

export const NewParts = {
  /* -------------------------------------------------------------- casacos */
  extra_longCoat(look, B) {
    const coat = std(look.top?.color || '#222', { roughness: .85, side: THREE.DoubleSide });
    // abas que descem da cintura até o joelho, abertas na frente
    this.skirt = this.add(new THREE.CylinderGeometry(.35 * B, .56 * B, .78, 30, 1, true, .55, Math.PI * 2 - 1.1), coat, 0, .74, 0);
    this.skirt.scale.z = .82;
    // gola alta
    const collar = this.add(new THREE.CylinderGeometry(.2, .26, .22, 24, 1, true, .7, Math.PI * 2 - 1.4), coat, 0, 1.94, -.01);
    collar.scale.z = .9;
    this.add(new THREE.TorusGeometry(.34 * B, .02, 6, 34), lit(this.char.colors.secondary, .7), 0, 1.13, 0).rotation.x = Math.PI / 2;
  },

  /* -------------------------------------------------------------- Kaio */
  extra_haloRings() {
    const g = this.halo = new THREE.Group();
    g.position.set(0, 1.55, 0);
    this.root.add(g);
    const c = this.char.colors;
    this.spinners ||= [];
    [[1.05, c.secondary, .6, 1.1], [1.22, c.accent, -.5, -.8], [1.38, '#ffffff', 1.2, .5]].forEach(([r, color, tilt, speed]) => {
      const pivot = new THREE.Group();
      pivot.rotation.set(tilt, 0, tilt * .5);
      g.add(pivot);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, .012, 6, 90), glow(color, .9, { opacity: .5 }));
      pivot.add(ring);
      // um pontinho de luz correndo em cada anel
      const bead = glowSprite(color, .22, 1.3); bead.position.x = r; ring.add(bead);
      this.spinners.push({ obj: ring, axis: 'z', speed });
    });
  },

  /* -------------------------------------------------------------- Lúcio */
  extra_lantern() {
    const g = new THREE.Group();
    g.position.set(0, -.86, .06);
    this.offArm().add(g);
    const brass = std('#b9853a', { metalness: .85, roughness: .3 });
    this.add(new THREE.TorusGeometry(.08, .012, 6, 16), brass, 0, .22, 0, g);
    this.add(new THREE.CylinderGeometry(.1, .13, .05, 12), brass, 0, .15, 0, g);
    this.add(new THREE.CylinderGeometry(.13, .1, .05, 12), brass, 0, -.17, 0, g);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .4; this.add(new THREE.CylinderGeometry(.01, .01, .32, 6), brass, Math.cos(a) * .11, -.01, Math.sin(a) * .11, g); }
    const flame = this.lanternFlame = this.add(new THREE.SphereGeometry(.075, 14, 10), lit('#8dffb4', 2.2), 0, -.01, 0, g);
    flame.scale.y = 1.4;
    const halo = glowSprite('#8dffb4', .9, 1.6); g.add(halo);
    this.lanternHalo = halo;
  },
  extra_spiritWisps() {
    for (let i = 0; i < 3; i++) {
      const w = ghost(i === 1 ? '#c7a8ff' : '#8dffb4', .55);
      this.root.add(w);
      this.orbiters.push({ obj: w, radius: 1.05 + i * .12, height: 1.4 + i * .45, bob: .2, speed: .7 + i * .15, offset: i * 2.1 });
    }
  },

  /* -------------------------------------------------------------- Sinuca */
  extra_vest(look, B) {
    const felt = std('#0d4a2a', { roughness: .8 });
    const v = this.add(new THREE.CapsuleGeometry(.352, .34, 8, 22), felt, 0, 1.43, -.005);
    v.scale.set(B * 1.02, 1, .76);
    const gold = std('#ffd23a', { metalness: .9, roughness: .25 });
    for (let i = 0; i < 4; i++) this.add(new THREE.SphereGeometry(.022, 8, 6), gold, .04, 1.64 - i * .11, .27);
    // gravata-borboleta
    const red = std('#c0182a', { roughness: .45 });
    for (const s of [-1, 1]) { const w = this.add(new THREE.ConeGeometry(.06, .12, 4), red, s * .06, 1.85, .21); w.rotation.z = s * Math.PI / 2; w.scale.z = .4; }
    this.add(new THREE.SphereGeometry(.03, 8, 6), red, 0, 1.85, .22);
  },
  extra_cueStick() {
    const g = this.cue = new THREE.Group();
    g.position.set(0, -.8, .06); g.rotation.set(1.05, 0, .12);
    this.offArm().add(g);
    const wood = std('#c89a5a', { roughness: .35 }), dark = std('#2a1a12', { roughness: .4 });
    this.add(new THREE.CylinderGeometry(.018, .03, 1.5, 10), wood, 0, .5, 0, g);
    this.add(new THREE.CylinderGeometry(.03, .038, .55, 10), dark, 0, -.5, 0, g);
    this.add(new THREE.CylinderGeometry(.019, .019, .05, 10), std('#f4f1e8'), 0, 1.27, 0, g);
    this.add(new THREE.CylinderGeometry(.018, .018, .025, 10), std('#3a7bd5', { roughness: .9 }), 0, 1.31, 0, g); // giz
  },

  /* -------------------------------------------------------------- Jhon Flamengo */
  extra_stripedJersey() {
    const tex = stripes('#c8102e', '#141414', 10);
    const m = this.mats.top;
    m.map = tex; m.color.set('#ffffff'); m.needsUpdate = true;
  },
  extra_fanFlag(look, B) {
    const tex = stripes('#c8102e', '#141414', 6, 256, 256);
    const flag = this.flag = new THREE.Group();
    flag.position.set(0, 1.9, -.3);
    this.body.add(flag);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(.9 * B, 1.2, 8, 8), std('#ffffff', { map: tex, side: THREE.DoubleSide, roughness: .85 }));
    cloth.position.y = -.6; cloth.rotation.x = .12; cloth.castShadow = true;
    flag.add(cloth);
    this.flagCloth = cloth;
    this.flagRest = cloth.geometry.attributes.position.array.slice();
    for (const s of [-1, 1]) this.add(new THREE.SphereGeometry(.05, 8, 6), std('#141414'), s * .22 * B, 1.88, -.22);
  },

  /* -------------------------------------------------------------- Mr. Palmeiras */
  extra_topHat() {
    const hat = new THREE.Group();
    hat.position.set(0, R * .9, 0); hat.rotation.set(-.08, 0, -.06);
    this.head.add(hat);
    const green = std('#0b5a32', { roughness: .55 }), white = std('#f4f4f4', { roughness: .6 });
    this.add(new THREE.CylinderGeometry(.5, .5, .04, 32), green, 0, 0, 0, hat);
    this.add(new THREE.CylinderGeometry(.33, .31, .58, 30), green, 0, .31, 0, hat);
    this.add(new THREE.CylinderGeometry(.322, .322, .1, 30), white, 0, .1, 0, hat);
    this.add(new THREE.CircleGeometry(.33, 30), green, 0, .6, 0, hat).rotation.x = -Math.PI / 2;
    const star = glowSprite('#3dff8a', .25, 1.4); star.position.set(.25, .12, .2); hat.add(star);
  },

  /* -------------------------------------------------------------- Ultimate Medeiros */
  extra_upHood() {
    const m = this.mats.top;
    // capuz levantado: casca em volta da cabeça com a abertura do rosto na frente
    const open = 1.7;
    const hood = this.add(new THREE.SphereGeometry(R * 1.17, 40, 24, Math.PI / 2 + open / 2, Math.PI * 2 - open, 0, Math.PI * .82), m, 0, .02, -.02, this.head);
    hood.scale.set(1, 1.04, 1.04);
    hood.material = std(this.char.look.top.color, { roughness: .9, side: THREE.DoubleSide });
    // borda do capuz
    const rim = this.add(new THREE.TorusGeometry(R * 1.02, .05, 8, 30, Math.PI * 1.25), hood.material, 0, .05, .3, this.head);
    rim.rotation.set(.12, 0, -Math.PI * .125);
    rim.scale.set(.86, 1.08, 1);
  },
  extra_slingBag(look, B) {
    const black = std('#141418', { roughness: .45, metalness: .1 });
    const sash = new THREE.Group(); sash.position.set(0, 1.45, 0); sash.scale.set(B * 1.04, 1, .78); this.body.add(sash);
    const tilt = new THREE.Group(); tilt.rotation.z = -.7; sash.add(tilt);
    this.add(new THREE.TorusGeometry(.345, .028, 6, 40), black, 0, 0, 0, tilt).rotation.x = Math.PI / 2;
    const bag = this.add(new RoundedBoxGeometry(.3, .38, .14, 3, .05), black, .12 * B, 1.24, .29);
    bag.rotation.set(-.1, 0, -.5);
    this.add(new THREE.BoxGeometry(.2, .03, .02), std('#d9d9e0', { metalness: .8, roughness: .3 }), .13 * B, 1.3, .37).rotation.z = -.5;
  },
  extra_gravityRing() {
    const g = new THREE.Group();
    g.position.set(0, .95, 0);
    this.root.add(g);
    this.spinners ||= [];
    const disk = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.32, 80), glow('#7a5cff', 1.1, { opacity: .55 }));
    disk.rotation.x = -Math.PI / 2 + .18;
    g.add(disk);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(1.0, .012, 6, 90), glow('#7fdcff', 1.6, { opacity: .9 }));
    inner.rotation.x = Math.PI / 2 + .18;
    g.add(inner);
    this.spinners.push({ obj: disk, axis: 'z', speed: .6 });
    // três mini buracos negros orbitando
    for (let i = 0; i < 3; i++) {
      const hole = new THREE.Group();
      hole.add(new THREE.Mesh(new THREE.SphereGeometry(.09, 14, 10), std('#050208', { roughness: 1 })));
      const rim = new THREE.Mesh(new THREE.TorusGeometry(.13, .012, 6, 24), glow('#b18cff', 1.6));
      hole.add(rim, glowSprite('#7a5cff', .5, 1.4));
      this.root.add(hole);
      this.orbiters.push({ obj: hole, radius: 1.3, height: .9 + i * .55, bob: .15, speed: -.6, offset: i * 2.09 });
    }
  },
  extra_iceShards() {
    const mat = std('#c8f1ff', { emissive: '#3aa8ff', emissiveIntensity: .6, roughness: .08, metalness: .1, transparent: true, opacity: .85, flatShading: true });
    for (let i = 0; i < 5; i++) {
      const s = iceShard(.36 + (i % 2) * .16, mat);
      s.rotation.z = .4;
      this.root.add(s);
      this.orbiters.push({ obj: s, radius: .95 + (i % 2) * .2, height: 1.1 + i * .3, bob: .12, speed: .9, offset: i * 1.256 });
    }
  },

  /* animação própria da leva nova (chamada em updateHero) */
  updateNew(t, p, dt) {
    if (this.spinners) for (const s of this.spinners) s.obj.rotation[s.axis] += dt * s.speed;
    if (this.halo) this.halo.rotation.y += dt * .25;
    if (this.lanternFlame) { const f = 1 + Math.sin(t * 13) * .08 + Math.sin(t * 7.3) * .06; this.lanternFlame.scale.set(f, 1.4 * f, f); this.lanternHalo.scale.setScalar(.9 * f); }
    if (this.flagCloth) {
      const pos = this.flagCloth.geometry.attributes.position, rest = this.flagRest;
      const run = Math.min(1, (this.speed || 0) / 5);
      for (let i = 0; i < pos.count; i++) {
        const x = rest[i * 3], y = rest[i * 3 + 1];
        const k = (.6 - y) / 1.2; // 0 em cima, 1 embaixo
        pos.array[i * 3 + 2] = Math.sin(p * 4 + y * 3 + x * 2) * .08 * k - run * .5 * k * k;
      }
      pos.needsUpdate = true;
    }
  },
};
