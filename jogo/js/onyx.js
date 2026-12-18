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
import { V, rand, ease, tween, wait, hdr, glowSprite, canvasTexture, dispose, freeze, reduceMotion } from './util.js';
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
  /* Supernova Insana em um alvo só (Ultimate Medeiros): o mesmo golpe do Exaltado. */
  async onyxNova(caster, target, onHit, hits = 1, ability = {}) {
    await ONYX_AOE.blackSun.call(this, caster, [target], (_, h) => onHit(h), hits, { ...ability, gold: true, sunScale: .62, cine: ['SUPERNOVA INSANA', 'o poder do Onyx nas mãos do Medeiros'] });
  },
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

/* ==========================================================================
   Poderes de cinema: barras pretas com título, troca de cenário (Reino Rubro
   e Cosmos Partido), sóis que explodem, laser varrendo o time, tempestade de
   raios e uma chuva de espadas gigantes.
   ========================================================================== */

const palette = gold => gold
  ? { a: GOLD, b: VIOLET, fire: ['#fff3c4', GOLD, VIOLET] }
  : { a: CRIMSON, b: '#ff8a3a', fire: ['#ffd27a', CRIMSON, '#3a0010'] };

const centerOf = list => list.reduce((s, f) => s.add(f.feet()), V()).multiplyScalar(1 / list.length);

/* Barras de cinema + título grande. cine(false) tira tudo. */
function cineEl() {
  let el = document.getElementById('onyx-cine');
  if (!el) {
    el = document.createElement('div');
    el.id = 'onyx-cine';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<i class="oc-bar oc-top"></i><i class="oc-bar oc-bot"></i><div class="oc-title"><small></small><strong></strong></div>';
    document.body.append(el);
  }
  return el;
}

export function cine(on, title = '', sub = '', color = CRIMSON) {
  const el = cineEl();
  el.style.setProperty('--oc', color);
  el.classList.remove('titled');
  if (on && title) {
    el.querySelector('strong').textContent = title;
    el.querySelector('small').textContent = sub;
    void el.offsetWidth;
    el.classList.add('titled');
  }
  el.classList.toggle('on', on);
}

/* Coroa de raios (textura compartilhada dos sóis). */
let coronaTex;
function corona() {
  if (coronaTex) return coronaTex;
  coronaTex = canvasTexture(256, 256, (g, S) => {
    const c = S / 2;
    g.translate(c, c);
    for (let i = 0; i < 56; i++) {
      g.rotate(Math.PI * 2 / 56);
      const len = c * rand(.55, 1);
      const grad = g.createLinearGradient(0, 0, len, 0);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath(); g.moveTo(c * .28, -3); g.lineTo(len, 0); g.lineTo(c * .28, 3); g.fill();
    }
    const r = g.createRadialGradient(0, 0, 0, 0, 0, c * .55);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.6, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.beginPath(); g.arc(0, 0, c * .55, 0, Math.PI * 2); g.fill();
  });
  coronaTex.userData.shared = true;
  return coronaTex;
}

/* Um sol: núcleo (preto no Sol Negro, branco na Supernova), coroa e anel de plasma. */
function makeSun(color, gold) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshBasicMaterial({ color: gold ? hdr('#fff6d8', 1.5) : new THREE.Color('#040002') }));
  g.add(core);
  g.add(glowSprite(color, gold ? 3.6 : 5.5, gold ? 1.1 : 3));
  const rays = new THREE.Sprite(new THREE.SpriteMaterial({ map: corona(), color: hdr(color, gold ? 1.5 : 2.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  rays.scale.setScalar(6.5);
  g.add(rays);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55, .06, 8, 80), new THREE.MeshBasicMaterial({ color: hdr(color, 3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring.rotation.x = 1.2;
  g.add(ring);
  g.userData = { rays, ring };
  return g;
}

/* Espada colossal: a ponta fica na origem, apontando para baixo. */
function giantSword(P, scale = 1, gold = true) {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: gold ? '#fffaf0' : '#120a16', metalness: 1, roughness: .1, emissive: P.a, emissiveIntensity: gold ? .7 : .35 });
  const metal = new THREE.MeshStandardMaterial({ color: gold ? GOLD : '#4a3a55', metalness: 1, roughness: .2, emissive: gold ? '#6a4200' : '#2a0010', emissiveIntensity: .5 });
  const blade = new THREE.Mesh(RB(.56, 5.6, .12, .04), steel);
  blade.position.y = 4;
  g.add(blade);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(.4, 1.2, 4), steel);
  tip.rotation.set(Math.PI, Math.PI / 4, 0);
  tip.position.y = .6;
  g.add(tip);
  const runes = new THREE.Mesh(new THREE.PlaneGeometry(.16, 5), new THREE.MeshBasicMaterial({ map: runeStrip(gold ? '#fff3c4' : CRIMSON), color: hdr('#ffffff', 2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  runes.position.set(0, 4, .07);
  g.add(runes);
  const guard = new THREE.Mesh(RB(2.2, .28, .36), metal);
  guard.position.y = 7;
  g.add(guard);
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.ConeGeometry(.12, .7, 5), metal);
    wing.position.set(s * 1.25, 7.15, 0);
    wing.rotation.z = -s * 1.2;
    g.add(wing);
  }
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, 1.2, 8), metal);
  grip.position.y = 7.75;
  g.add(grip);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.24, 0), new THREE.MeshBasicMaterial({ color: hdr(P.a, 3) }));
  gem.position.y = 8.5;
  g.add(gem);
  const glow = glowSprite(P.a, 1.6, .7);
  glow.position.y = 4;
  g.add(glow);
  g.scale.setScalar(scale);
  return g;
}

/* Fenda no céu: disco escuro com borda acesa, deitado e voltado para baixo. */
function makeRift(P) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: '#050008', side: THREE.DoubleSide })));
  g.add(new THREE.Mesh(new THREE.TorusGeometry(1, .07, 8, 72), new THREE.MeshBasicMaterial({ color: hdr(P.a, 3) })));
  const outer = new THREE.Mesh(new THREE.TorusGeometry(1.18, .03, 6, 72), new THREE.MeshBasicMaterial({ color: hdr(P.b, 2.4), transparent: true, opacity: .8 }));
  g.add(outer);
  g.add(glowSprite(P.a, 1.5, .9));
  g.rotation.x = Math.PI / 2;
  g.userData.spin = t => { outer.rotation.z = t * 2; };
  return g;
}

/* ---------------------------------------------------------------- cenários */

function skyTexture(crimson) {
  return canvasTexture(1024, 512, (g, W, H) => {
    const grad = g.createLinearGradient(0, 0, 0, H);
    if (crimson) {
      grad.addColorStop(0, '#0d0005'); grad.addColorStop(.36, '#3a0612'); grad.addColorStop(.5, '#8a1424'); grad.addColorStop(.56, '#2a0510'); grad.addColorStop(1, '#070003');
    } else {
      grad.addColorStop(0, '#04020e'); grad.addColorStop(.38, '#170a3a'); grad.addColorStop(.5, '#4a2a6a'); grad.addColorStop(.56, '#1a0c30'); grad.addColorStop(1, '#030108');
    }
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 28; i++) {
      const x = rand(0, W), y = rand(H * .08, H * .55), r = rand(40, 150);
      const col = crimson ? (i % 3 ? '255,40,70' : '255,140,60') : (i % 2 ? '155,92,255' : '255,211,106');
      const n = g.createRadialGradient(x, y, 0, x, y, r);
      n.addColorStop(0, `rgba(${col},${rand(.08, .22)})`); n.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = n; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < (crimson ? 160 : 700); i++) {
      const s = rand(.6, 2);
      g.fillStyle = crimson ? `rgba(255,190,190,${rand(.2, .8)})` : `rgba(255,255,255,${rand(.3, 1)})`;
      g.fillRect(rand(0, W), rand(0, H * .55), s, s);
    }
    if (crimson) {
      // rachaduras de luz atravessando o céu
      g.strokeStyle = 'rgba(255,70,90,.9)'; g.shadowColor = CRIMSON; g.shadowBlur = 14; g.lineCap = 'round';
      for (let c = 0; c < 10; c++) {
        let x = rand(0, W), y = rand(H * .04, H * .3);
        g.lineWidth = rand(1.5, 3.5);
        g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 8; k++) { x += rand(-40, 40); y += rand(4, 22); g.lineTo(x, y); }
        g.stroke();
      }
    }
  });
}

function eyeTexture() {
  return canvasTexture(512, 256, (g, W, H) => {
    const cx = W / 2, cy = H / 2;
    const lid = () => { g.beginPath(); g.moveTo(16, cy); g.quadraticCurveTo(cx, -46, W - 16, cy); g.quadraticCurveTo(cx, H + 46, 16, cy); g.closePath(); };
    g.save();
    lid(); g.fillStyle = '#2a0008'; g.fill(); g.clip();
    const iris = g.createRadialGradient(cx, cy, 6, cx, cy, 104);
    iris.addColorStop(0, '#ffe2a0'); iris.addColorStop(.3, '#ff6a2a'); iris.addColorStop(.75, '#c8102e'); iris.addColorStop(1, '#3a0010');
    g.fillStyle = iris; g.beginPath(); g.arc(cx, cy, 104, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#000'; g.beginPath(); g.ellipse(cx, cy, 15, 88, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    g.strokeStyle = '#ff6a7a'; g.lineWidth = 8; g.shadowColor = CRIMSON; g.shadowBlur = 26;
    lid(); g.stroke();
  });
}

function galaxyTexture() {
  return canvasTexture(512, 512, (g, S) => {
    const c = S / 2;
    for (let i = 0; i < 2800; i++) {
      const t = Math.pow(Math.random(), .7);
      const a = (i % 3) * Math.PI * 2 / 3 + t * 5.5 + rand(-.35, .35) * (1 - t * .5);
      const r = t * c * .95, s = rand(1, 3) * (1.3 - t);
      g.fillStyle = Math.random() < .3 ? `rgba(255,211,106,${.9 - t * .6})` : `rgba(190,150,255,${.8 - t * .5})`;
      g.fillRect(c + Math.cos(a) * r, c + Math.sin(a) * r, s, s);
    }
    const core = g.createRadialGradient(c, c, 0, c, c, c * .3);
    core.addColorStop(0, 'rgba(255,245,220,1)'); core.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = core; g.fillRect(0, 0, S, S);
  });
}

function planetTexture() {
  return canvasTexture(256, 128, (g, W, H) => {
    for (let y = 0; y < H; y += 4) {
      g.fillStyle = `hsl(${265 + Math.sin(y * .21) * 20}, 45%, ${22 + Math.sin(y * .13) * 10 + rand(-3, 3)}%)`;
      g.fillRect(0, y, W, 4);
    }
  });
}

/* Anel de runas em volta da plataforma. */
function runeRing(color) {
  return canvasTexture(512, 512, (g, S) => {
    const c = S / 2;
    g.strokeStyle = color; g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 10;
    g.lineWidth = 4; g.beginPath(); g.arc(c, c, 196, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.arc(c, c, 248, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3;
    for (let i = 0; i < 36; i++) {
      const a = i / 36 * Math.PI * 2;
      g.save(); g.translate(c + Math.cos(a) * 222, c + Math.sin(a) * 222); g.rotate(a + Math.PI / 2);
      g.beginPath(); g.moveTo(0, -12); g.lineTo(0, 12);
      const k = i % 4;
      if (k === 0) { g.moveTo(-8, -4); g.lineTo(8, 6); }
      if (k === 1) { g.arc(0, 0, 7, -1, 2.2); }
      if (k === 2) { g.moveTo(-8, 0); g.lineTo(8, 0); }
      if (k === 3) { g.moveTo(0, -4); g.lineTo(8, -12); g.moveTo(0, 4); g.lineTo(-8, 12); }
      g.stroke(); g.restore();
    }
  });
}

function clearRealm(arena) {
  const r = arena.onyxRealm;
  if (!r) return;
  arena.onyxRealm = null;
  const i = arena.bossProps.indexOf(r.group);
  if (i >= 0) arena.bossProps.splice(i, 1);
  dispose(r.group);
  // reaplica a arena atual (céu, névoa, luz e objetos do cenário)
  const id = arena.theme?.id;
  if (id) { arena.theme = null; arena.setTheme(id); }
}

/* Chamado pela Arena ao limpar a luta. */
export function onyxReset(arena) {
  clearRealm(arena);
  cine(false);
}

/* O Onyx reescreve a arena: 'crimson' (Reino Rubro, na fúria) ou
   'cosmos' (Cosmos Partido, na fase Celestial). Fica até o fim da luta. */
export async function onyxDomain(arena, kind = 'crimson') {
  if (arena.onyxRealm?.kind === kind) return;
  clearRealm(arena);
  const crimson = kind === 'crimson';
  const main = crimson ? CRIMSON : GOLD;
  const group = new THREE.Group();
  const state = { rise: 0 };

  const dome = new THREE.Mesh(new THREE.SphereGeometry(95, 48, 24), new THREE.MeshBasicMaterial({ map: skyTexture(crimson), side: THREE.BackSide, fog: false, depthWrite: false, transparent: true, opacity: 0 }));
  dome.renderOrder = -10;
  group.add(dome);

  // fundo: o olho gigante no céu, ou galáxia, planeta e um sol dourado
  const far = [];
  if (crimson) {
    const eye = new THREE.Mesh(new THREE.PlaneGeometry(46, 23), new THREE.MeshBasicMaterial({ map: eyeTexture(), color: hdr('#ffffff', 1.7), transparent: true, fog: false, depthWrite: false }));
    eye.position.set(0, 25, -72);
    group.add(eye);
    far.push(eye);
    const sun = makeSun(CRIMSON, false);
    sun.scale.setScalar(3.2);
    sun.position.set(-34, 30, -78);
    sun.traverse(o => { if (o.material) o.material.fog = false; });
    group.add(sun);
    far.push(sun);
    state.eye = eye;
    state.sun = sun;
  } else {
    const galaxy = new THREE.Mesh(new THREE.PlaneGeometry(64, 64), new THREE.MeshBasicMaterial({ map: galaxyTexture(), color: hdr('#ffffff', 1.6), transparent: true, blending: THREE.AdditiveBlending, fog: false, depthWrite: false }));
    galaxy.position.set(14, 34, -82);
    galaxy.rotation.x = .5;
    group.add(galaxy);
    far.push(galaxy);
    const planet = new THREE.Mesh(new THREE.SphereGeometry(9, 40, 24), new THREE.MeshBasicMaterial({ map: planetTexture(), fog: false }));
    planet.position.set(-40, 20, -64);
    const pring = new THREE.Mesh(new THREE.RingGeometry(12, 17, 80), new THREE.MeshBasicMaterial({ color: hdr('#d9b8ff', 1.2), side: THREE.DoubleSide, transparent: true, opacity: .55, fog: false }));
    pring.rotation.set(1.2, .3, 0);
    planet.add(pring);
    group.add(planet);
    far.push(planet);
    const star = glowSprite(GOLD, 34, 2.4);
    star.material.fog = false;
    star.position.set(40, 30, -76);
    group.add(star);
    far.push(star);
    state.galaxy = galaxy;
    state.planet = planet;
  }

  // monolitos (obsidiana) ou colunas quebradas (mármore e ouro) flutuando em volta
  const stone = crimson
    ? new THREE.MeshStandardMaterial({ color: '#120a16', metalness: .85, roughness: .15, emissive: '#3a0010', emissiveIntensity: .6 })
    : new THREE.MeshStandardMaterial({ color: '#f2ece0', metalness: .3, roughness: .35, emissive: '#3a2a10', emissiveIntensity: .3 });
  const vein = new THREE.MeshBasicMaterial({ color: hdr(main, 2.6) });
  const monoliths = Array.from({ length: 12 }, (_, i) => {
    const a = -.15 * Math.PI + (i / 11) * 1.3 * Math.PI;
    const r = rand(10, 15);
    const m = new THREE.Group();
    if (crimson) {
      const h = rand(4, 8);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(.15, rand(.7, 1.1), h, 5), stone);
      m.add(body);
      const crack = new THREE.Mesh(new THREE.BoxGeometry(.05, h * .7, .05), vein);
      crack.position.set(0, -h * .05, .55);
      m.add(crack);
    } else {
      const h = rand(3, 6);
      m.add(new THREE.Mesh(new THREE.CylinderGeometry(.55, .6, h, 14), stone));
      for (const y of [-h / 2, h / 2]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(.78, .78, .3, 14), new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: .25 }));
        cap.position.y = y;
        m.add(cap);
      }
      m.rotation.z = rand(-.5, .5);
    }
    m.position.set(Math.cos(a) * r, 0, -Math.sin(a) * r * .8 - 2);
    m.userData = { y: rand(1.5, 6), phase: rand(0, 6), spin: rand(-.3, .3) };
    group.add(m);
    return m;
  });
  const rocks = Array.from({ length: 22 }, () => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(.15, .4), 0), stone);
    rock.userData = { a: rand(0, Math.PI * 2), r: rand(8, 11.5), y: rand(.5, 5.5), speed: rand(.05, .14) * (Math.random() < .5 ? 1 : -1) };
    group.add(rock);
    return rock;
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(7.3, 9.8, 96), new THREE.MeshBasicMaterial({ map: runeRing(crimson ? '#ff5a70' : '#ffe08a'), color: hdr('#ffffff', 1.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = .04;
  group.add(ring);

  group.userData.update = t => {
    const lift = (1 - state.rise) * 14;
    for (const m of monoliths) {
      m.position.y = m.userData.y + Math.sin(t * .8 + m.userData.phase) * .35 - lift;
      m.rotation.y += m.userData.spin * .016;
    }
    for (const r of rocks) {
      const a = r.userData.a + t * r.userData.speed;
      r.position.set(Math.cos(a) * r.userData.r, r.userData.y + Math.sin(t + r.userData.a) * .3 - lift * .6, Math.sin(a) * r.userData.r * .8);
      r.rotation.x += .01; r.rotation.y += .013;
    }
    ring.rotation.z = t * (crimson ? .12 : -.1);
    if (state.eye) {
      // pisca de vez em quando
      const blink = (t % 6.5) > 6.3 ? Math.abs(Math.sin(((t % 6.5) - 6.3) * Math.PI / .2)) : 1;
      state.eye.scale.y = Math.max(.04, state.open ?? 1) * (1 - (1 - blink) * .95);
    }
    if (state.sun) state.sun.userData.rays.material.rotation = t * .1;
    if (state.galaxy) state.galaxy.rotation.z = t * .03;
    if (state.planet) state.planet.rotation.y = t * .05;
  };
  arena.scene.add(group);
  arena.bossProps.push(group);
  arena.onyxRealm = { kind, group };

  // entrada: o céu racha, as pedras sobem e o cenário antigo some
  const themeGroup = arena.themeCache.get(arena.theme?.id)?.group;
  const fogFrom = arena.scene.fog.color.clone(), fogTo = new THREE.Color(crimson ? '#2a0610' : '#120a2a');
  const hemiFrom = arena.hemi.color.clone(), hemiTo = new THREE.Color(crimson ? '#ff7a8a' : '#c8b0ff');
  const groundFrom = arena.hemi.groundColor.clone(), groundTo = new THREE.Color(crimson ? '#3a0010' : '#2a1a50');
  const rimFrom = arena.rim.material.color.clone(), rimTo = hdr(main, 1.6);
  state.open = 0;
  sfx('rumble'); sfx('roar');
  arena.flash(main, .6, 900);
  arena.shake(1.2);
  cine(true, crimson ? 'REINO RUBRO' : 'COSMOS PARTIDO', crimson ? 'o Deus Insano reescreve a arena' : 'o Celestial engole o céu', main);
  arena.cinema(V(0, 7.5, 21), V(0, 5.5, -8));
  let hidden = false;
  await tween(2000, (k, t) => {
    dome.material.opacity = k;
    state.rise = k;
    state.open = Math.max(0, (t - .45) / .55);
    arena.scene.fog.color.lerpColors(fogFrom, fogTo, k);
    arena.hemi.color.lerpColors(hemiFrom, hemiTo, k);
    arena.hemi.groundColor.lerpColors(groundFrom, groundTo, k);
    arena.rim.material.color.lerpColors(rimFrom, rimTo, k);
    if (!hidden && t > .5) {
      hidden = true;
      if (themeGroup) themeGroup.visible = false;
      arena.stars.visible = !crimson;
      sfx('bigExplosion');
      arena.shake(1);
    }
  }, ease.inOut);
  state.open = 1;
  await wait(500);
  cine(false);
  arena.cinema(null);
}

/* ---------------------------------------------------------------- golpes de cinema */

Object.assign(ONYX_POWERS, {
  /* Lâmina do Deus Insano: uma fenda abre no céu e a espada colossal desce. */
  async godBlade(caster, target, onHit) {
    const P = palette(true);
    await caster.castStart(GOLD, { rise: .3, ms: 450 });
    const at = target.feet();
    const sky = at.clone().setY(13);
    const rift = makeRift(P);
    rift.position.copy(sky);
    rift.scale.setScalar(.01);
    this.scene.add(rift);
    this.darken(true, 250);
    this.cinema(at.clone().add(V(caster.side ? -3.2 : 3.2, .9, 8)), at.clone().add(V(0, 5, 0)));
    sfx('rumble');
    await tween(450, (k, t) => { rift.scale.setScalar(k * 3.4); rift.userData.spin(t * 3); }, ease.outBack);
    const blade = giantSword(P, 1.2, true);
    blade.position.copy(sky);
    blade.scale.setScalar(.01);
    this.scene.add(blade);
    sfx('incoming');
    const hang = sky.clone().setY(6.5);
    await tween(420, (k, t) => { blade.scale.setScalar(.01 + k * 1.19); blade.position.lerpVectors(sky, hang, k); blade.rotation.y = (1 - k) * 2.5; rift.userData.spin(1 + t); }, ease.outCubic);
    const land = at.clone().setY(-.9);
    await tween(200, k => blade.position.lerpVectors(hang, land, k), ease.inQuart);
    sfx('bigExplosion'); sfx('slam');
    this.flash('#fff3c4', .7, 300);
    this.shockwave(at, GOLD, 7, 700, 2.4);
    this.shockwave(at, '#ffffff', 4, 500);
    this.particles.burst(at.clone().setY(.6), 160, { speed: 11, colors: [GOLD, '#ffffff', VIOLET], size: .16, life: 1, gravity: 5, up: 3 });
    this.debris(at.clone().setY(.4), 12, { speed: 9 });
    this.impact(target.chest(), 1.6);
    this.shake(1.3);
    this.scar(at, 'crater', 2.6);
    onHit(0);
    this.cinema(null);
    await wait(380);
    await tween(400, (k, t) => { blade.position.y = land.y + k * 14; rift.scale.setScalar(3.4 * (1 - t)); }, ease.inQuad);
    dispose(blade); dispose(rift);
    this.darken(false, 300);
    await caster.castEnd();
  },
});

Object.assign(ONYX_AOE, {
  /* Sol Negro / Supernova Insana: um sol nasce sobre a arena, desce e explode. */
  async blackSun(caster, targets, onHit, hits = 1, ability = {}) {
    const gold = !!ability.gold, P = palette(gold);
    const mid = centerOf(targets);
    const sky = mid.clone().lerp(caster.feet(), .35).setY(10.5);
    const [title, sub] = ability.cine || (gold ? ['SUPERNOVA INSANA', 'três estrelas viram uma só'] : ['SOL NEGRO', 'o céu inteiro se apaga']);
    cine(true, title, sub, P.a);
    this.darken(true, 500);
    this.tint(gold ? '#1c1000' : '#1c0006', .5, 700);
    sfx('siren'); sfx('roar');
    // tomada 1: de baixo, o Onyx erguendo a espada
    this.cinema(caster.home.clone().add(V(caster.side ? -2.6 : 2.6, .4, 5.2)), caster.headPos().add(V(0, 2.4, 0)));
    const charging = caster.castStart(P.a, { rise: 1, ms: 1100, swirl: 140 });
    const suns = (gold ? [GOLD, VIOLET, '#ffffff'] : [CRIMSON]).map(c => {
      const s = makeSun(c, gold);
      s.scale.setScalar(.01);
      s.position.copy(sky);
      this.scene.add(s);
      return s;
    });
    sfx('charge');
    let wide = false, boltT = 0;
    await tween(1800, (k, t) => {
      if (!wide && t > .4) { wide = true; this.cinema(V(mid.x * .3, 1.1, 15.5), sky.clone().add(V(0, -1.2, 0))); }
      suns.forEach((s, i) => {
        const a = i / suns.length * Math.PI * 2 + t * 6;
        const r = suns.length > 1 ? 3.6 * (1 - k) : 0;
        s.position.set(sky.x + Math.cos(a) * r, sky.y + Math.sin(t * 3 + i) * .3, sky.z + Math.sin(a) * r * .6);
        s.scale.setScalar((.05 + k * (suns.length > 1 ? 1.3 : 1.8)) * (ability.sunScale || 1));
        s.userData.rays.material.rotation = t * 2 * (i % 2 ? -1 : 1);
        s.userData.ring.rotation.z = t * 5;
      });
      // a matéria em volta é sugada para dentro
      for (let n = 0; n < 5; n++) {
        const d = V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(5, 9));
        this.particles.emit({ pos: sky.clone().add(d), vel: d.clone().multiplyScalar(-1.6), color: '#ffffff', color2: P.a, intensity: 2.6, size: rand(.08, .2), life: .55, drag: .4 });
      }
      // raios caindo do sol
      if (t - boltT > .12) {
        boltT = t;
        const bolt = this.makeBolt(suns[0].position.clone(), mid.clone().add(V(rand(-6, 6), 0, rand(-4, 3))), P.a, 1, .6);
        if (Math.random() < .4) sfx('zap');
        setTimeout(() => dispose(bolt), 70);
      }
    }, ease.inOut);
    await charging;
    if (suns.length > 1) {
      // as três estrelas se fundem
      sfx('bigExplosion');
      this.flash('#ffffff', .6, 400);
      this.particles.burst(sky, 120, { speed: 10, colors: [GOLD, VIOLET, '#ffffff'], size: .16, life: .8, intensity: 3 });
      suns.slice(1).forEach(dispose);
    }
    const sun = suns[0];
    // tomada 3: de cima, o sol cai em cima do time
    sfx('incoming');
    this.cinema(V(mid.x * .2 + (caster.side ? 2 : -2), 9, 19), mid.clone().add(V(0, 2.5, 0)));
    const from = sun.position.clone(), to = mid.clone().setY(2.6);
    const s0 = sun.scale.x * (gold ? 1.5 : 1);
    await tween(850, (k, t) => {
      sun.position.lerpVectors(from, to, k);
      sun.scale.setScalar(s0 * (1 + k * .5) * (1 + Math.sin(t * 40) * .06 * t));
      sun.userData.rays.material.rotation += .05;
      for (let n = 0; n < 4; n++) this.particles.emit({ pos: sun.position.clone().add(V(rand(-1, 1), rand(0, 1.5), rand(-1, 1))), vel: V(rand(-1, 1), rand(2, 4), rand(-1, 1)), color: P.a, color2: '#ffffff', intensity: 2.4, size: rand(.15, .35), life: .5, grow: -.5 });
    }, ease.inCubic);
    // a explosão
    this.flash('#ffffff', .95, 900);
    sfx('bigExplosion'); sfx('slam'); sfx('thunder');
    const blast = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshBasicMaterial({ color: hdr(P.a, 3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const white = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: hdr('#ffffff', 4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    blast.position.copy(to); white.position.copy(to);
    this.scene.add(blast, white);
    dispose(sun);
    this.shockwave(mid, P.a, 18, 1100, 2.6);
    this.shockwave(mid, '#ffffff', 11, 700, 2);
    this.shockwave(mid, P.b, 7, 500);
    targets.forEach((f, i) => {
      this.explode(f.chest(), { scale: 1.3, colors: P.fire });
      this.debris(f.feet().setY(.4), 6, { speed: 9 });
      this.scar(f.feet(), 'crater', 2.4);
      for (let h = 0; h < hits; h++) onHit(i, h);
    });
    this.particles.burst(to, 220, { speed: 16, colors: [P.a, '#ffffff', P.b], size: .18, life: 1.4, gravity: 3, drag: .6, intensity: 3 });
    this.shake(2);
    if (!reduceMotion) freeze(700, .15); // câmera lenta no clarão
    this.cinema(V(mid.x * .2, 5, 13), mid.clone().add(V(0, 2, 0)));
    await tween(1100, (k, t) => {
      blast.scale.setScalar(1 + k * 15);
      blast.material.opacity = 1 - t;
      white.scale.setScalar(1 + k * 8);
      white.material.opacity = Math.max(0, 1 - t * 2.2);
    }, ease.outCubic);
    dispose(blast); dispose(white);
    // brasas caindo do céu
    for (let n = 0; n < 60; n++) this.particles.emit({ pos: mid.clone().add(V(rand(-8, 8), rand(6, 11), rand(-5, 4))), vel: V(rand(-.4, .4), -rand(1.5, 3), 0), color: P.a, color2: '#ffffff', intensity: 2.4, size: rand(.06, .14), life: 2.2 });
    cine(false);
    this.tint(null, 0, 700);
    this.darken(false, 600);
    this.cinema(null);
    await caster.castEnd();
  },

  /* Olhar Aniquilador / Raio Celestial: os olhos do elmo disparam um laser que varre o time. */
  async annihilationBeam(caster, targets, onHit, hits = 1, ability = {}) {
    const gold = !!ability.gold, P = palette(gold);
    const mid = centerOf(targets);
    cine(true, gold ? 'RAIO CELESTIAL' : 'OLHAR ANIQUILADOR', gold ? 'a luz que apaga versões' : 'não olhe nos olhos dele', P.a);
    this.darken(true, 300);
    const toward = mid.clone().sub(caster.feet()).setY(0).normalize();
    const head = caster.headPos();
    // close no elmo, de lado (fora do caminho do laser)
    const perp = V(-toward.z, 0, toward.x);
    if (perp.z < 0) perp.negate();
    this.cinema(head.clone().add(toward.clone().multiplyScalar(2.2)).add(perp.multiplyScalar(2.6)).add(V(0, .2, 0)), head);
    sfx('charge'); sfx('siren');
    const eyeScale = caster.eyes?.map(e => e.scale.clone());
    caster.eyes?.forEach(e => e.scale.set(1.7, 3.2, 1));
    let side = false;
    await tween(1000, (k, t) => {
      // a câmera já vai abrindo para a tomada lateral antes do disparo
      if (!side && t > .7) { side = true; this.cinema(mid.clone().lerp(caster.feet(), .5).add(V(0, 5, 16)), mid.clone().lerp(caster.feet(), .4).add(V(0, 1.6, 0))); }
      const h = caster.headPos();
      for (let n = 0; n < 6; n++) {
        const d = V(rand(-1, 1), rand(-.6, 1), rand(-1, 1)).normalize().multiplyScalar(rand(1.5, 3.5) * (1 - k * .5));
        this.particles.emit({ pos: h.clone().add(d), vel: d.clone().multiplyScalar(-2.6), color: '#ffffff', color2: P.a, intensity: 3, size: rand(.05, .12), life: .38, drag: .5 });
      }
    }, ease.inQuad);
    const eye = caster.headPos().add(toward.clone().multiplyScalar(.45));
    const angle = f => { const d = f.chest().sub(eye); return Math.atan2(d.x, d.z); };
    const angs = targets.map(angle);
    let a0 = Math.min(...angs) - .35, a1 = Math.max(...angs) + .35;
    if (Math.random() < .5) [a0, a1] = [a1, a0];
    const dist = Math.max(...targets.map(f => { const d = f.chest().sub(eye); return Math.hypot(d.x, d.z); }));
    const pitch = Math.atan2(eye.y - 1.3, dist);
    const L = eye.y / Math.sin(pitch) + .3;
    const beam = new THREE.Group();
    beam.rotation.order = 'YXZ';
    const tube = (r, color, k, op) => {
      const geo = new THREE.CylinderGeometry(r, r * 1.2, L, 24, 1, true);
      geo.rotateX(Math.PI / 2);
      geo.translate(0, 0, L / 2);
      beam.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: hdr(color, k), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
    };
    tube(.2, '#ffffff', 1.8, 1);
    tube(.48, P.a, 1.3, .5);
    tube(.9, P.b, 1, .1);
    beam.add(glowSprite(P.a, 2.4, 1.4));
    beam.position.copy(eye);
    beam.rotation.set(pitch, a0, 0);
    beam.scale.set(.01, .01, 1);
    this.scene.add(beam);
    sfx('zap'); sfx('bigExplosion');
    this.flash(P.a, .3, 250);
    // tomada lateral, de longe
    this.cinema(mid.clone().lerp(caster.feet(), .5).add(V(0, 5, 16)), mid.clone().lerp(caster.feet(), .4).add(V(0, 1.6, 0)));
    const hit = new Set();
    let lastMark = 0;
    await tween(1500, (k, t) => {
      const a = a0 + (a1 - a0) * k;
      beam.rotation.y = a;
      const open = Math.min(1, t * 8) * (1 + Math.sin(t * 60) * .12);
      beam.scale.set(open, open, 1);
      const ground = eye.clone().add(V(Math.sin(a) * Math.cos(pitch), -Math.sin(pitch), Math.cos(a) * Math.cos(pitch)).multiplyScalar(L));
      ground.y = .1;
      for (let n = 0; n < 4; n++) this.particles.emit({ pos: ground.clone().add(V(rand(-.4, .4), 0, rand(-.4, .4))), vel: V(rand(-2, 2), rand(2, 6), rand(-2, 2)), color: '#ffffff', color2: P.a, intensity: 2.8, size: rand(.1, .25), life: .5, gravity: 6 });
      if (t - lastMark > .07) {
        lastMark = t;
        this.decals.add(ground, { kind: 'scorch', size: 1.4, life: 6 });
        this.smoke.emit({ pos: ground.clone().setY(.4), vel: V(0, 1.4, 0), color: '#2a1a1e', size: 1.2, life: 1.4, alpha: .5 });
      }
      angs.forEach((ta, i) => {
        if (hit.has(i) || (a - ta) * (a1 - a0) < 0) return;
        hit.add(i);
        const f = targets[i];
        sfx('hit');
        // estouro leve (sem clarão de tela: o laser já brilha bastante)
        const c = f.chest();
        this.particles.burst(c, 60, { speed: 8, colors: [P.a, '#ffffff', P.b], size: .14, life: .6, gravity: 5, intensity: 2.6 });
        this.sparks.burst(c, 40, { speed: 12, colors: ['#ffffff', P.a], life: .45, gravity: 9, len: .05 });
        this.smoke.burst(f.feet().setY(.4), 6, { speed: 1.8, color: '#2a1a1e', size: 1, life: 1.4, alpha: .45, up: .8 });
        this.shockwave(f.feet(), P.a, 3.4, 450);
        this.impact(c, 1.1);
        this.scar(f.feet(), 'burn', 1.8);
        for (let h = 0; h < hits; h++) onHit(i, h);
      });
      this.shake(.35);
    }, ease.inOut);
    targets.forEach((_, i) => { if (!hit.has(i)) for (let h = 0; h < hits; h++) onHit(i, h); });
    await tween(260, k => beam.scale.set(1 - k, 1 - k, 1));
    dispose(beam);
    caster.eyes?.forEach((e, i) => e.scale.copy(eyeScale[i]));
    cine(false);
    this.cinema(null);
    this.darken(false, 400);
  },

  /* Tempestade Rubra: nuvens fecham o céu e os raios caem em cada um. */
  async crimsonStorm(caster, targets, onHit, hits = 1, ability = {}) {
    const gold = !!ability.gold, P = palette(gold);
    const mid = centerOf(targets);
    cine(true, gold ? 'TROVÃO DOS CÉUS' : 'TEMPESTADE RUBRA', 'o céu responde ao Deus Insano', P.a);
    this.darken(true, 400);
    this.tint(gold ? '#140c00' : '#14000a', .45, 500);
    sfx('rumble');
    const charging = caster.castStart(P.a, { rise: .5, ms: 800, swirl: 90 });
    this.cinema(V(mid.x * .4, 2.4, 15), mid.clone().lerp(caster.feet(), .5).add(V(0, 5, -2)));
    const sky = mid.clone().lerp(caster.feet(), .4).setY(11);
    for (let n = 0; n < 26; n++) {
      this.smoke.emit({ pos: sky.clone().add(V(rand(-10, 10), rand(1.5, 3.5), rand(-8, -1))), vel: V(rand(-.4, .4), rand(-.1, .1), 0), color: gold ? '#1e1424' : '#16040a', size: rand(3, 4.5), life: 4.2, alpha: .55, grow: .3, lift: 0 });
    }
    await charging;
    // a espada puxa o primeiro raio do céu
    const tip = caster.headPos().add(V(0, 1.6, 0));
    sfx('thunder');
    for (let f = 0; f < 3; f++) {
      const b = this.makeBolt(tip, tip.clone().add(V(rand(-1, 1), 10, rand(-1, 0))), P.a, .8, 1.3);
      this.flash(P.a, .35, 160);
      await wait(70);
      dispose(b);
    }
    this.cinema(V(mid.x * .6 - 1, 4.2, 12.5), mid.clone().add(V(0, 1.4, 0)));
    for (let h = 0; h < hits; h++) {
      await Promise.all(targets.map(async (f, i) => {
        await wait(i * 140 + rand(0, 60));
        await this.strike(f, P.a, { thick: 1.5, from: f.chest().add(V(rand(-2, 2), 14, rand(-2, -1))) });
        this.scar(f.feet(), 'burn', 1.6);
        onHit(i, h);
      }));
      // raios soltos pela arena
      for (let n = 0; n < 4; n++) {
        const at = mid.clone().add(V(rand(-6, 6), 0, rand(-4, 3)));
        const b = this.makeBolt(at.clone().add(V(rand(-2, 2), 13, -1)), at.clone().setY(.05), P.b, 1.2, .9);
        this.shockwave(at, P.a, 2.4, 400);
        this.decals.add(at, { kind: 'scorch', size: 1.2, life: 5 });
        setTimeout(() => dispose(b), 90);
        await wait(60);
      }
    }
    // o raio pula de um em um
    if (targets.length > 1) {
      sfx('zap');
      for (let r = 0; r < 3; r++) {
        const bolts = targets.slice(1).map((f, i) => this.makeBolt(targets[i].chest(), f.chest(), P.b, .5, .8));
        await wait(70);
        bolts.forEach(dispose);
        await wait(40);
      }
    }
    cine(false);
    this.tint(null, 0, 500);
    this.cinema(null);
    this.darken(false, 500);
    await caster.castEnd();
  },

  /* Juízo das Mil Lâminas: uma coroa de espadas sai do céu e crava no time;
     a última, colossal, cai no meio de todos. */
  async thousandBlades(caster, targets, onHit, hits = 2, ability = {}) {
    const gold = ability.gold !== false, P = palette(gold);
    const mid = centerOf(targets);
    const salvo = Math.max(1, hits - 1);
    cine(true, 'JUÍZO DAS MIL LÂMINAS', 'o céu vira um arsenal', P.a);
    this.darken(true, 400);
    sfx('siren');
    const charging = caster.castStart(P.a, { rise: .8, ms: 700, swirl: 110 });
    const sky = mid.clone().lerp(caster.feet(), .3).setY(12);
    const rift = makeRift(P);
    rift.position.copy(sky);
    rift.scale.setScalar(.01);
    this.scene.add(rift);
    this.cinema(V(mid.x * .3, 10, 20), sky.clone().add(V(0, -4, 0)));
    sfx('rumble');
    await tween(700, (k, t) => { rift.scale.setScalar(k * 5.5); rift.userData.spin(t * 2); }, ease.outBack);
    await charging;
    const n = Math.min(14, targets.length * 2 + 6);
    const swords = Array.from({ length: n }, (_, i) => {
      const s = giantSword(P, .01, gold);
      s.userData = { a: i / n * Math.PI * 2, r: rand(3.5, 5.5) };
      s.position.copy(sky);
      this.scene.add(s);
      return s;
    });
    // saem da fenda e formam uma coroa girando
    sfx('whoosh');
    await tween(1000, (k, t) => {
      swords.forEach((s, i) => {
        const q = Math.min(1, Math.max(0, k * 1.6 - i / n * .6));
        const a = s.userData.a + t * 1.6;
        s.position.set(sky.x + Math.cos(a) * s.userData.r * q, sky.y - 1.5 - q * 2.5, sky.z + Math.sin(a) * s.userData.r * q * .7);
        s.scale.setScalar(.01 + q * .54);
        s.rotation.y = a;
      });
      rift.userData.spin(2 + t * 3);
    }, ease.outCubic);
    this.cinema(V(mid.x * .4 + (caster.side ? 1.5 : -1.5), 3.6, 12), mid.clone().add(V(0, 1.2, 0)));
    const stuck = [];
    await Promise.all(swords.map(async (s, j) => {
      const ti = j % targets.length, f = targets[ti];
      const first = j < targets.length;
      await wait(j * 95);
      const aim = f.feet().add(first ? V(rand(-.2, .2), 0, rand(.1, .3)) : V(rand(-1.6, 1.6), 0, rand(-1.4, 1)));
      aim.y = -.9;
      const from = s.position.clone();
      s.quaternion.setFromUnitVectors(V(0, -1, 0), aim.clone().sub(from).normalize());
      sfx('whoosh');
      await tween(240, k => s.position.lerpVectors(from, aim, k), ease.inQuad);
      const at = aim.clone().setY(0);
      sfx(first ? 'slam' : 'clang');
      this.shockwave(at, P.a, first ? 4 : 2.4, 450);
      this.sparks.burst(at.clone().setY(.3), 24, { speed: 9, colors: ['#ffffff', P.a], life: .4, gravity: 8, len: .05 });
      this.dust(at, 14, .7);
      this.scar(at, 'crack', first ? 1.8 : 1.1);
      if (first) { this.impact(f.chest(), .9); for (let h = 0; h < salvo; h++) onHit(ti, h); }
      stuck.push(s);
    }));
    if (hits > 1) {
      // a colossal
      this.cinema(V(mid.x * .2, 6, 18), mid.clone().add(V(0, 4, 0)));
      const big = giantSword(P, .01, gold);
      big.position.copy(sky);
      this.scene.add(big);
      sfx('incoming');
      const hang = sky.clone().setY(sky.y - 6.5);
      await tween(650, (k, t) => { big.scale.setScalar(.01 + k * 1.49); big.position.lerpVectors(sky, hang, k); big.rotation.y = (1 - k) * 3; rift.userData.spin(5 + t * 4); }, ease.outCubic);
      await wait(180);
      const land = mid.clone().setY(-1.4);
      await tween(300, k => big.position.lerpVectors(hang, land, k), ease.inQuart);
      sfx('bigExplosion'); sfx('slam');
      this.flash(gold ? '#fff3c4' : '#ffd0d8', .8, 500);
      this.shockwave(mid, P.a, 16, 900, 2.6);
      this.shockwave(mid, '#ffffff', 9, 600, 2);
      this.debris(mid.clone().setY(.4), 26, { speed: 11 });
      this.dust(mid, 70, 1.8);
      this.particles.burst(mid.clone().setY(.6), 180, { speed: 13, colors: [P.a, '#ffffff', P.b], size: .16, life: 1, gravity: 5, up: 3 });
      this.scar(mid, 'crater', 3);
      this.impact(mid.clone().setY(1), 2);
      this.shake(1.8);
      targets.forEach((_, i) => onHit(i, hits - 1));
      stuck.push(big);
      await wait(500);
    }
    // as lâminas afundam e a fenda fecha
    await tween(500, k => {
      rift.scale.setScalar(5.5 * (1 - k));
      for (const s of stuck) s.position.y -= .08;
    });
    stuck.forEach(dispose);
    dispose(rift);
    cine(false);
    this.cinema(null);
    this.darken(false, 400);
    await caster.castEnd();
  },
});

/* Títulos de cinema nos golpes que já existiam. */
for (const [key, title, sub] of [['deathDance', 'DANÇA DA MORTE', 'espirais por toda a arena'], ['celestialStorm', 'CELESTIAL', 'não há escapatória']]) {
  const base = ONYX_AOE[key];
  ONYX_AOE[key] = async function (caster, targets, onHit, hits, ability = {}) {
    const gold = key === 'celestialStorm' || ability.gold;
    cine(true, gold && key === 'deathDance' ? 'DANÇA DOS CÉUS CAÍDOS' : title, sub, gold ? GOLD : CRIMSON);
    try { await base.call(this, caster, targets, onHit, hits, ability); } finally { cine(false); }
  };
}
