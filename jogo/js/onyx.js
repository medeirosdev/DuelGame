/* ==========================================================================
   Onyx, o Deus Insano (chefe do Modo História) e a forma Exaltada.
   OnyxParts entra no Fighter (o boneco); ONYX_POWERS e ONYX_AOE entram nos
   golpes da Arena, do mesmo jeito que os do Bug do Sistema.

   Base: armadura de obsidiana com veios vermelhos, chifres de ferro, capa
   rasgada e uma espada de runas. Exaltado: placas brancas e douradas
   flutuando sobre um corpo de sombra cósmica, com uma auréola de chifres
   partida atrás da cabeça.
   ========================================================================== */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V, rand, ease, tween, wait, hdr, glowSprite, canvasTexture, dispose } from './util.js';
import { sfx } from './sfx.js';

const RB = (w, h, d, r = .06) => new RoundedBoxGeometry(w, h, d, 3, r);
const CRIMSON = '#ff2a4a', GOLD = '#ffd36a', VIOLET = '#9b5cff';

/* Runas desenhadas (inventadas): traços retos e ganchos, como cicatriz em metal. */
function runeStrip(color, w = 64, h = 512) {
  return canvasTexture(w, h, (g, W, H) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.strokeStyle = color; g.lineWidth = 5; g.lineCap = 'round'; g.shadowColor = color; g.shadowBlur = 10;
    for (let y = 26; y < H - 20; y += 46) {
      g.beginPath();
      const x = W / 2;
      g.moveTo(x, y); g.lineTo(x, y + 30);
      const k = Math.floor(Math.random() * 4);
      if (k === 0) { g.moveTo(x - 14, y + 8); g.lineTo(x + 14, y + 22); }
      if (k === 1) { g.moveTo(x, y + 12); g.lineTo(x + 15, y); g.moveTo(x, y + 22); g.lineTo(x - 15, y + 30); }
      if (k === 2) { g.arc(x, y + 15, 11, -1, 2.2); }
      if (k === 3) { g.moveTo(x - 15, y + 15); g.lineTo(x + 15, y + 15); g.moveTo(x - 10, y); g.lineTo(x + 10, y + 30); }
      g.stroke();
    }
  });
}

/* Capa em tiras: a barra de baixo fica serrilhada. */
function tatteredCape(mat) {
  const geo = new THREE.PlaneGeometry(1.5, 2.1, 12, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    if (y < -.6) pos.setY(i, y + (Math.sin(x * 23) * .5 + .5) * .38 * ((-.6 - y) / .45));
    pos.setZ(i, -Math.abs(x) * .35);
  }
  geo.computeVertexNormals();
  geo.userData.rest = Float32Array.from(pos.array);
  const cape = new THREE.Mesh(geo, mat);
  cape.castShadow = true;
  return cape;
}

export const OnyxParts = {
  buildOnyx(look) {
    const { add, body } = this;
    const exalted = !!look.exalted;
    this.exalted = exalted;
    const shadow = new THREE.MeshStandardMaterial({ color: exalted ? '#0b0716' : '#15101d', metalness: exalted ? .2 : .75, roughness: exalted ? .5 : .2, emissive: exalted ? '#2a1460' : '#120008', emissiveIntensity: exalted ? .9 : .4 });
    const plate = new THREE.MeshStandardMaterial({ color: exalted ? '#f6f1e6' : '#231a2e', metalness: exalted ? .5 : .85, roughness: exalted ? .3 : .16 });
    const trim = new THREE.MeshStandardMaterial({ color: exalted ? GOLD : '#4a3a55', metalness: 1, roughness: .22, emissive: exalted ? '#6a4200' : '#000000', emissiveIntensity: .35 });
    const glow = new THREE.MeshStandardMaterial({ color: exalted ? '#fff3c4' : CRIMSON, emissive: exalted ? '#ffe28a' : CRIMSON, emissiveIntensity: 2.6 });
    this.onyxGlow = glow;
    this.flashMats = [shadow, plate, trim];
    // as placas do Exaltado flutuam: guardo para balançar em updateOnyx
    this.floaters = [];
    const plateAt = (geo, x, y, z, parent = body) => {
      const m = add(geo, plate, x, y, z, parent);
      if (exalted) this.floaters.push({ m, y, phase: rand(0, 6) });
      return m;
    };

    // pernas de grevas pontudas
    this.legs = [-1, 1].map(s => {
      const pivot = new THREE.Group();
      pivot.position.set(s * .24, .98, 0);
      body.add(pivot);
      add(RB(.28, .56, .32), shadow, 0, -.28, 0, pivot);
      plateAt(RB(.32, .3, .36), 0, -.18, .03, pivot);
      add(new THREE.ConeGeometry(.08, .22, 5), trim, 0, -.52, .2, pivot).rotation.x = Math.PI / 2;
      add(RB(.26, .44, .3), shadow, 0, -.74, 0, pivot);
      add(RB(.3, .12, .46), plate, 0, -.92, .07, pivot);
      return { pivot, s };
    });
    // saiote de lâminas
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      const blade = plateAt(RB(.16, .5, .05, .02), Math.sin(a) * .42, .92, Math.cos(a) * .36);
      blade.rotation.y = a; blade.rotation.x = .25;
    }
    add(new THREE.CylinderGeometry(.4, .4, .12, 8), trim, 0, 1.2, 0);

    // tronco: peitoral em ângulos, com veios acesos
    this.torso = add(new THREE.CylinderGeometry(.56, .4, .9, 6), shadow, 0, 1.66, 0);
    plateAt(RB(.82, .54, .2, .05), 0, 1.78, .3);
    for (const [x, y, w, h, r] of [[-.16, 1.62, .04, .42, .3], [.18, 1.7, .04, .36, -.4], [0, 1.45, .3, .035, 0], [.06, 1.9, .22, .03, .2]]) {
      add(RB(w, h, .02, .01), glow, x, y, .41).rotation.z = r;
    }
    this.core = new THREE.Object3D();
    this.core.position.set(0, 1.66, .5);
    body.add(this.core);
    const heart = add(new THREE.OctahedronGeometry(.11, 0), glow, 0, 1.7, .44);
    this.onyxHeart = heart;

    // ombreiras com espinhos
    for (const s of [-1, 1]) {
      const pad = plateAt(new THREE.SphereGeometry(.34, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), s * .66, 2.06, 0);
      pad.scale.set(1.15, .9, 1);
      for (let i = 0; i < 3; i++) {
        const sp = add(new THREE.ConeGeometry(.07, .42 - i * .08, 5), trim, s * (.6 + i * .12), 2.3 - i * .05, -.05 + i * .02);
        sp.rotation.z = -s * (.5 + i * .25);
      }
    }

    // braços
    this.arms = [-1, 1].map(s => {
      const pivot = new THREE.Group();
      pivot.position.set(s * .68, 1.96, 0);
      body.add(pivot);
      add(new THREE.CapsuleGeometry(.14, .4, 6, 12), shadow, 0, -.3, 0, pivot);
      plateAt(RB(.3, .3, .3), 0, -.56, 0, pivot);
      add(new THREE.CapsuleGeometry(.13, .28, 6, 12), shadow, 0, -.72, 0, pivot);
      const fist = add(RB(.26, .22, .26), plate, 0, -.96, 0, pivot);
      pivot.rotation.z = s * .16;
      return { pivot, fist, s };
    });

    // espada de runas na mão de ataque
    const swordArm = this.arms[this.side === 0 ? 1 : 0];
    const sword = new THREE.Group();
    sword.position.set(0, -.98, .06);
    sword.rotation.x = 2.45;
    swordArm.pivot.add(sword);
    const bladeMat = new THREE.MeshStandardMaterial({ color: exalted ? '#fffaf0' : '#0e0a14', metalness: 1, roughness: .1, emissive: exalted ? '#ffd36a' : '#2a0010', emissiveIntensity: exalted ? .6 : .3 });
    add(RB(.2, 2.2, .05, .02), bladeMat, 0, 1.32, 0, sword);
    add(new THREE.ConeGeometry(.1, .3, 4), bladeMat, 0, 2.56, 0, sword).rotation.y = Math.PI / 4;
    const runes = new THREE.Mesh(new THREE.PlaneGeometry(.1, 1.9), new THREE.MeshBasicMaterial({ map: runeStrip(exalted ? '#fff3c4' : CRIMSON), color: hdr('#ffffff', 2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    runes.position.set(0, 1.3, .03);
    sword.add(runes);
    add(RB(.62, .1, .14), trim, 0, .2, 0, sword);
    for (const s of [-1, 1]) add(new THREE.ConeGeometry(.05, .24, 5), trim, s * .36, .26, 0, sword).rotation.z = -s * 1.1;
    add(new THREE.CylinderGeometry(.05, .05, .36, 8), shadow, 0, 0, 0, sword);
    add(new THREE.OctahedronGeometry(.08, 0), glow, 0, -.22, 0, sword);
    this.onyxSword = sword;

    // cabeça: elmo fechado, viseira em fenda e chifres
    const head = this.head = new THREE.Group();
    head.position.set(0, 2.5, 0);
    body.add(head);
    add(RB(.6, .62, .62, .12), exalted ? shadow : plate, 0, 0, 0, head);
    add(RB(.64, .1, .1, .03), trim, 0, .06, .28, head);
    this.eyes = [-1, 1].map(s => {
      const e = add(RB(.13, .045, .02, .01), glow, s * .13, .05, .335, head);
      e.rotation.z = s * -.18;
      return e;
    });
    add(new THREE.ConeGeometry(.24, .3, 4), exalted ? shadow : plate, 0, -.36, .12, head).rotation.x = Math.PI;
    for (const s of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([V(s * .26, .14, 0), V(s * .56, .3, -.05), V(s * .7, .66, -.1), V(s * .6, 1.02, -.2)]);
      add(new THREE.TubeGeometry(curve, 16, .065, 8, false), trim, 0, 0, 0, head);
      add(new THREE.ConeGeometry(.065, .24, 8), trim, s * .58, 1.12, -.23, head).rotation.z = s * .3;
    }

    if (exalted) {
      // auréola de chifres, partida em cima
      const halo = this.onyxHalo = new THREE.Group();
      halo.position.set(0, 2.64, -.42);
      body.add(halo);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.9, .045, 8, 60, Math.PI * 1.7), trim);
      ring.rotation.z = Math.PI * .65;
      halo.add(ring);
      for (let i = 0; i < 11; i++) {
        const a = Math.PI * .65 + (i / 10) * Math.PI * 1.7;
        const horn = new THREE.Mesh(new THREE.ConeGeometry(.06, .36 + (i % 2) * .2, 6), trim);
        horn.position.set(Math.cos(a) * 1.04, Math.sin(a) * 1.04, 0);
        horn.rotation.z = a - Math.PI / 2;
        halo.add(horn);
      }
      const sun = glowSprite('#ffe28a', 2.6, 1.1);
      sun.position.z = -.1;
      halo.add(sun);
      // dois anéis de luz girando em volta
      this.onyxRings = [0, 1].map(i => {
        const r = new THREE.Mesh(new THREE.TorusGeometry(1.25 + i * .25, .02, 6, 80), new THREE.MeshBasicMaterial({ color: hdr(i ? VIOLET : GOLD, 2.2), transparent: true, opacity: .8 }));
        r.position.y = 1.6;
        this.root.add(r);
        return r;
      });
    } else {
      const capeMat = new THREE.MeshStandardMaterial({ color: '#5a0816', roughness: .8, side: THREE.DoubleSide, emissive: '#2a0008', emissiveIntensity: .5 });
      const cape = this.onyxCape = tatteredCape(capeMat);
      cape.position.set(0, 1.18, -.42);
      body.add(cape);
    }
    // estilhaços de obsidiana (ou de luz) orbitando
    for (let i = 0; i < 5; i++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(rand(.1, .17), 0), exalted ? trim : new THREE.MeshStandardMaterial({ color: '#120c18', metalness: .9, roughness: .1, emissive: '#3a0010', emissiveIntensity: .6 }));
      shard.scale.y = 2;
      this.root.add(shard);
      this.orbiters.push({ obj: shard, radius: rand(1.5, 2.1), height: rand(.8, 3.2), bob: .25, speed: rand(.4, .8) * (i % 2 ? 1 : -1), offset: (i / 5) * Math.PI * 2 });
    }
  },

  updateOnyx(t, dt) {
    if (!this.onyxHeart) return;
    this.onyxHeart.rotation.y += dt * 2;
    this.onyxGlow.emissiveIntensity = (this.onyxRage ? 3.6 : 2.4) + Math.sin(t * 4) * .5;
    for (const f of this.floaters) f.m.position.y = f.y + Math.sin(t * 1.6 + f.phase) * .035;
    if (this.onyxHalo) this.onyxHalo.rotation.z = Math.sin(t * .5) * .08;
    this.onyxRings?.forEach((r, i) => { r.rotation.x = Math.PI / 2 + Math.sin(t * .7 + i) * .5; r.rotation.y += dt * (i ? -.9 : .7); });
    const cape = this.onyxCape;
    if (cape) {
      const pos = cape.geometry.attributes.position, rest = cape.geometry.userData.rest;
      for (let i = 0; i < pos.count; i++) {
        const x = rest[i * 3], y = rest[i * 3 + 1];
        const k = (1.05 - y) / 2.1;
        pos.setZ(i, rest[i * 3 + 2] - k * .22 + Math.sin(t * 2.4 + x * 3 + y * 2) * .07 * k);
      }
      pos.needsUpdate = true;
    }
  },

  /* Sombra de Obsidiana: qualquer boneco vira um clone escuro com veios vermelhos. */
  shadeObsidian() {
    const done = new Map();
    const tone = m => {
      if (done.has(m)) return done.get(m);
      const c = m.clone();
      if (c.color) c.color.multiplyScalar(c.map ? .5 : .26).lerp(new THREE.Color('#2a1030'), .25);
      if (c.emissive) { c.emissive.set('#4a0820'); c.emissiveIntensity = .35; }
      done.set(m, c);
      return c;
    };
    this.root.traverse(o => {
      if (!o.isMesh || o === this.groundGlow) return;
      o.material = Array.isArray(o.material) ? o.material.map(tone) : tone(o.material);
    });
    this.glowMat.color.set(CRIMSON);
    this.glowMat.emissive.set(CRIMSON);
    this.flashMats = this.flashMats.map(m => done.get(m) || m);
    if (this.mats) for (const k of Object.keys(this.mats)) this.mats[k] = done.get(this.mats[k]) || this.mats[k];
  },

  onyxAngry() {
    if (!this.onyxGlow) return;
    this.onyxRage = true;
    this.eyes?.forEach(e => e.scale.set(1.4, 2.2, 1));
  },
};

/* ---------------------------------------------------------------- golpes */

const darkMat = () => new THREE.MeshStandardMaterial({ color: '#120c18', metalness: .9, roughness: .12, emissive: '#3a0010', emissiveIntensity: .5 });

/* Meia-lua de energia que corta o alvo. */
async function crescent(arena, from, to, color, size = 2.4) {
  const arc = new THREE.Mesh(new THREE.TorusGeometry(size, .1, 6, 40, Math.PI), new THREE.MeshBasicMaterial({ color: hdr(color, 2.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  arc.position.copy(from);
  arc.rotation.set(Math.PI / 2, 0, 0);
  arena.scene.add(arc);
  sfx('whoosh');
  await tween(300, (k, t) => {
    arc.position.lerpVectors(from, to, k);
    arc.rotation.z = -t * 2.4;
    arc.material.opacity = 1 - Math.max(0, t - .7) / .3;
    arena.particles.emit({ pos: arc.position.clone().add(V(rand(-1, 1), rand(-.3, .3), rand(-.5, .5))), color, intensity: 3, size: rand(.08, .18), life: .35 });
  }, ease.inQuad);
  dispose(arc);
}

export const ONYX_POWERS = {
  async obsidianSlash(caster, target, onHit) {
    await caster.castStart(CRIMSON, { rise: .1, ms: 380 });
    const to = target.chest();
    await crescent(this, caster.chest(), to, CRIMSON, 2.6);
    sfx('clang'); sfx('hit');
    this.sparks.burst(to, 40, { speed: 10, colors: ['#ffffff', CRIMSON, '#ff8a8a'], life: .45, gravity: 6, len: .06 });
    this.impact(to, 1.3);
    this.scar(target.feet(), 'burn', 1.8);
    onHit(0);
    await caster.castEnd();
  },

  /* Estandarte da Loucura: fica fincado até alguém quebrar. */
  async madBanner(caster, _target, onHit) {
    await caster.castStart(CRIMSON, { rise: .15, ms: 380 });
    const list = this.madBanners ||= [];
    const n = list.length;
    const flag = canvasTexture(256, 340, (g, w, h) => {
      g.fillStyle = '#16060c'; g.fillRect(0, 0, w, h);
      g.fillStyle = CRIMSON; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14);
      // olho aberto, o símbolo do Deus Insano
      g.strokeStyle = CRIMSON; g.lineWidth = 12; g.beginPath(); g.ellipse(w / 2, h / 2, 86, 44, 0, 0, Math.PI * 2); g.stroke();
      g.fillStyle = CRIMSON; g.beginPath(); g.arc(w / 2, h / 2, 24, 0, Math.PI * 2); g.fill();
      for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(w / 2 + (i - 3) * 30, h / 2 + 50); g.lineTo(w / 2 + (i - 3) * 34, h / 2 + 110 + (i % 2) * 30); g.stroke(); }
    });
    const banner = new THREE.Group();
    banner.add(new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 5, 8), darkMat()));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(.14, .5, 4), darkMat());
    tip.position.y = 2.7;
    banner.add(tip);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2, 8, 1), new THREE.MeshStandardMaterial({ map: flag, side: THREE.DoubleSide, roughness: .8, emissive: '#ffffff', emissiveMap: flag, emissiveIntensity: .35 }));
    cloth.position.set(-.78, 1.3, 0);
    banner.add(cloth);
    const spots = [V(1.8, 0, -1.8), V(-1.6, 0, 2), V(2.6, 0, 1.2), V(-.4, 0, -2.6)];
    const home = caster.home.clone().add(spots[n % spots.length]);
    banner.position.copy(home).setY(12);
    this.scene.add(banner);
    this.bossProps.push(banner);
    list.push(banner);
    sfx('whoosh');
    await tween(420, k => { banner.position.y = home.y + 2.5 + (1 - k) * 10; }, ease.inCubic);
    sfx('slam');
    this.shockwave(home, CRIMSON, 4);
    this.dust(home, 26, 1);
    this.scar(home, 'crack', 2);
    banner.userData.update = t => { cloth.rotation.y = Math.sin(t * 2 + n) * .18; };
    onHit(0);
    await caster.castEnd();
  },

  /* Lâmina do Deus Insano: uma espada de luz do tamanho de um prédio. */
  async godBlade(caster, target, onHit) {
    await caster.castStart(GOLD, { rise: .3, ms: 500 });
    const at = target.feet();
    const blade = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: '#fffaf0', metalness: 1, roughness: .08, emissive: GOLD, emissiveIntensity: .9 });
    blade.add(new THREE.Mesh(RB(.6, 7, .14, .05), steel));
    const point = new THREE.Mesh(new THREE.ConeGeometry(.42, 1.2, 4), steel);
    point.position.y = -4.1; point.rotation.set(Math.PI, Math.PI / 4, 0);
    blade.add(point);
    const guard = new THREE.Mesh(RB(2.4, .3, .4), new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: .2 }));
    guard.position.y = 3.6;
    blade.add(guard);
    blade.position.copy(at).setY(16);
    this.scene.add(blade);
    this.darken(true, 250);
    sfx('incoming');
    await tween(560, k => { blade.position.y = 16 - k * 11.4; blade.rotation.y = (1 - k) * 2; }, ease.inCubic);
    sfx('bigExplosion'); sfx('slam');
    this.flash('#fff3c4', .7, 300);
    this.shockwave(at, GOLD, 7, 700, 2.4);
    this.shockwave(at, '#ffffff', 4, 500);
    this.particles.burst(at.clone().setY(.6), 160, { speed: 11, colors: [GOLD, '#ffffff', VIOLET], size: .16, life: 1, gravity: 5, up: 3 });
    this.shake(1.3);
    this.scar(at, 'crater', 2.6);
    onHit(0);
    await wait(380);
    await tween(400, k => { blade.position.y = 4.6 + k * 12; }, ease.inQuad);
    dispose(blade);
    this.darken(false, 300);
    await caster.castEnd();
  },

  /* Decreto de Deleção: um carimbo de luz apaga quem tem mais energia. */
  async deletionDecree(caster, target, onHit) {
    await caster.castStart(CRIMSON, { rise: .25, ms: 450 });
    const at = target.feet();
    const seal = canvasTexture(512, 512, (g, w, h) => {
      g.strokeStyle = CRIMSON; g.fillStyle = CRIMSON; g.lineWidth = 14;
      g.beginPath(); g.arc(w / 2, h / 2, 230, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 6; g.beginPath(); g.arc(w / 2, h / 2, 190, 0, Math.PI * 2); g.stroke();
      g.font = '900 92px "Bricolage Grotesque", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('APAGAR', w / 2, h / 2);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillRect(w / 2 + Math.cos(a) * 205 - 6, h / 2 + Math.sin(a) * 205 - 6, 12, 12); }
    });
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ map: seal, color: hdr('#ffffff', 2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.copy(at).setY(.07);
    this.scene.add(disc);
    sfx('siren');
    await tween(700, (k, t) => { disc.rotation.z = t * 3; disc.scale.setScalar(.3 + k * .7); }, ease.outCubic);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 20, 32, 1, true), new THREE.MeshBasicMaterial({ color: hdr(CRIMSON, 2.4), transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.copy(at).setY(10);
    this.scene.add(beam);
    sfx('zap'); sfx('bigExplosion');
    this.flash(CRIMSON, .5, 300);
    this.shake(1.1);
    onHit(0);
    await tween(500, k => { beam.scale.set(1 - k, 1, 1 - k); disc.material.opacity = 1 - k; });
    this.scar(at, 'burn', 2.4);
    dispose(beam); dispose(disc);
    await caster.castEnd();
  },
};

/* ---------------------------------------------------------------- golpes em área
   (caster, targets, onHit(i, golpe), hits, ability) */

export const ONYX_AOE = {
  async shardRain(caster, targets, onHit) {
    await caster.castStart(CRIMSON, { ms: 380 }); caster.castEnd();
    sfx('rumble');
    await Promise.all(targets.map(async (f, i) => {
      const to = f.chest();
      const shards = Array.from({ length: 4 }, () => {
        const s = new THREE.Mesh(new THREE.OctahedronGeometry(rand(.18, .3), 0), darkMat());
        s.scale.y = 2.4;
        s.position.copy(to).add(V(rand(-1.4, 1.4), rand(8, 11), rand(-1, 1)));
        this.scene.add(s);
        return s;
      });
      await wait(i * 120);
      await Promise.all(shards.map(async (s, n) => {
        await wait(n * 90);
        const a = s.position.clone();
        await tween(360, k => { s.position.lerpVectors(a, to, k); s.rotation.y += .3; }, ease.inQuad);
        this.sparks.burst(to, 10, { speed: 8, colors: ['#ffffff', CRIMSON], life: .3, gravity: 8, len: .04 });
        dispose(s);
      }));
      sfx('shatter');
      this.scar(f.feet(), 'glass', 1.4);
      onHit(i, 0);
    }));
    this.shake(.6);
  },

  /* Esmagamento: salta e afunda o chão; a onda pega todo mundo. */
  async armorSlam(caster, targets, onHit) {
    const home = caster.root.position.clone();
    sfx('whoosh');
    await tween(420, (k, t) => { caster.root.position.y = home.y + Math.sin(t * Math.PI) * 3.4; }, ease.inOut);
    sfx('bigExplosion');
    this.shockwave(home, CRIMSON, 12, 800, 2.4);
    this.shockwave(home, '#ffffff', 7, 500);
    this.debris(home.clone().setY(.3), 24, { speed: 9 });
    this.dust(home, 60, 1.6);
    this.shake(1.4);
    this.scar(home, 'crater', 3);
    targets.forEach((f, i) => { this.scar(f.feet(), 'crack', 1.8); onHit(i, 0); });
    caster.root.position.copy(home);
  },

  /* Dança da Morte: espirais de projéteis saem do corpo e varrem a arena. */
  async deathDance(caster, targets, onHit, hits = 1, ability = {}) {
    const gold = !!ability.gold;
    const colors = gold ? [GOLD, '#ffffff', VIOLET] : [CRIMSON, '#ff9a9a', '#ffffff'];
    this.darken(true, 300);
    this.cinema(caster.home.clone().add(V(caster.side ? -4 : 4, 5, 9)), caster.chest());
    sfx('siren');
    await caster.castStart(colors[0], { rise: .6, ms: 500 });
    const c = caster.chest();
    const orbs = Array.from({ length: 36 }, (_, i) => {
      const o = glowSprite(colors[i % 3], .55, 2.6);
      o.position.copy(c);
      this.scene.add(o);
      return { o, a: (i / 12) * Math.PI * 2, ring: Math.floor(i / 12) };
    });
    const hit = new Set();
    await tween(1800, (k, t) => {
      for (const p of orbs) {
        const r = Math.max(0, t * 13 - p.ring * 2.2);
        const a = p.a + t * (p.ring % 2 ? -5 : 5);
        p.o.position.set(c.x + Math.cos(a) * r, c.y + Math.sin(t * 9 + p.a) * .4, c.z + Math.sin(a) * r * .7);
      }
      caster.body.rotation.y = t * Math.PI * 4;
      const h = Math.min(hits - 1, Math.floor(t * hits * 1.25));
      if (t > .35 && !hit.has(h)) { hit.add(h); sfx('hit'); targets.forEach((_, i) => onHit(i, h)); this.shake(.5); }
    }, ease.linear);
    for (let h = 0; h < hits; h++) if (!hit.has(h)) targets.forEach((_, i) => onHit(i, h));
    caster.body.rotation.y = 0;
    for (const p of orbs) { this.particles.burst(p.o.position, 3, { speed: 4, colors, size: .1, life: .4 }); dispose(p.o); }
    targets.forEach(f => this.scar(f.feet(), 'burn', 1.6));
    this.cinema(null);
    this.darken(false, 400);
    await caster.castEnd();
  },

  /* Fúria dos Três Anéis: três anéis dourados abrem em sequência. */
  async threeRings(caster, targets, onHit, hits = 3) {
    await caster.castStart(GOLD, { rise: .4, ms: 450 });
    for (let h = 0; h < hits; h++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, .12, 8, 64), new THREE.MeshBasicMaterial({ color: hdr(h === 1 ? VIOLET : GOLD, 2.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.rotation.x = Math.PI / 2;
      ring.position.copy(caster.feet()).setY(1 + h * .5);
      this.scene.add(ring);
      sfx('whoosh');
      await tween(420, k => { ring.scale.setScalar(1 + k * 13); ring.material.opacity = 1 - k * .7; ring.rotation.z = k * 3; }, ease.outQuad);
      sfx('hit');
      targets.forEach((f, i) => { this.sparks.burst(f.chest(), 14, { speed: 8, colors: [GOLD, '#ffffff'], life: .35, gravity: 4, len: .05 }); onHit(i, h); });
      this.shake(.45);
      dispose(ring);
    }
    await caster.castEnd();
  },

  /* CELESTIAL: quatro portais estelares cercam a arena e disparam espirais. */
  async celestialStorm(caster, targets, onHit) {
    sfx('siren');
    this.tint('#1a0f05', .35, 400);
    const center = targets.reduce((s, f) => s.add(f.feet()), V()).multiplyScalar(1 / targets.length).lerp(caster.feet(), .4);
    const portals = [0, 1, 2, 3].map(i => {
      const a = i / 4 * Math.PI * 2 + Math.PI / 4;
      const p = new THREE.Mesh(new THREE.TorusGeometry(.9, .14, 8, 40), new THREE.MeshBasicMaterial({ color: hdr(i % 2 ? VIOLET : GOLD, 2.6) }));
      p.position.set(center.x + Math.cos(a) * 7, 3.2, center.z + Math.sin(a) * 5);
      p.lookAt(center.x, 3, center.z);
      const glow = glowSprite(i % 2 ? VIOLET : GOLD, 3, 1.6);
      p.add(glow);
      this.scene.add(p);
      return p;
    });
    await tween(500, k => portals.forEach(p => p.scale.setScalar(k)), ease.outBack);
    const bolts = [];
    const hit = new Set();
    await tween(1700, (k, t) => {
      portals.forEach((p, i) => {
        p.rotation.z += .1;
        if (Math.random() < .55) {
          const b = glowSprite(i % 2 ? VIOLET : GOLD, .5, 2.8);
          b.position.copy(p.position);
          b.userData = { from: p.position.clone(), a0: Math.random() * 6, born: t };
          this.scene.add(b);
          bolts.push(b);
        }
      });
      for (const b of bolts) {
        const q = Math.min(1, (t - b.userData.born) * 2.4);
        const to = center.clone().add(V(Math.cos(b.userData.a0 + q * 6) * (1 - q) * 3, 1, Math.sin(b.userData.a0 + q * 6) * (1 - q) * 3));
        b.position.lerpVectors(b.userData.from, to, q);
        b.visible = q < 1;
      }
      if (t > .55 && !hit.has(0)) { hit.add(0); sfx('bigExplosion'); targets.forEach((f, i) => { this.particles.burst(f.chest(), 40, { speed: 7, colors: [GOLD, '#ffffff', VIOLET], size: .14, life: .6 }); onHit(i, 0); }); this.shake(1); }
    }, ease.linear);
    if (!hit.has(0)) targets.forEach((_, i) => onHit(i, 0));
    bolts.forEach(dispose);
    await tween(300, k => portals.forEach(p => p.scale.setScalar(1 - k)));
    portals.forEach(dispose);
    this.tint(null, 0, 400);
  },
};

/* Quebrar um Estandarte da Loucura (ação do time). Devolve false se não tinha. */
export async function breakBanner(arena) {
  const banner = arena.madBanners?.pop();
  if (!banner) return false;
  const at = banner.position.clone().setY(1.6);
  sfx('shatter'); sfx('hit');
  arena.sparks.burst(at, 60, { speed: 10, colors: ['#ffffff', CRIMSON, '#000000'], life: .5, gravity: 7, len: .05 });
  arena.shockwave(banner.position.clone().setY(0), '#ffffff', 3);
  await tween(300, k => { banner.rotation.z = k * 1.3; banner.position.y -= .05; });
  arena.bossProps.splice(arena.bossProps.indexOf(banner), 1);
  dispose(banner);
  return true;
}

/* Círculo de luz dourada em volta da arena durante a fase Celestial. */
export function celestialRing(arena, on) {
  if (!on) { if (arena.celestialFx) { dispose(arena.celestialFx); arena.celestialFx = null; } arena.tint(null, 0, 500); return; }
  if (arena.celestialFx) return;
  const ring = new THREE.Mesh(new THREE.RingGeometry(10.5, 11.2, 96), new THREE.MeshBasicMaterial({ color: hdr(GOLD, 2.4), transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = .09;
  ring.userData.update = t => { ring.rotation.z = t * .4; ring.material.opacity = .65 + Math.sin(t * 3) * .2; };
  arena.scene.add(ring);
  arena.bossProps.push(ring);
  arena.celestialFx = ring;
  arena.tint('#120a02', .3, 600);
}
