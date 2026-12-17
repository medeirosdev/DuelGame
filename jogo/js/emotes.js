/* ==========================================================================
   Emotes 3D: o boneco dança, manda beijo, aponta o dedo ou cai no chão rindo.
   EmoteParts entra no Fighter. A pose é aplicada por cima da animação normal,
   no fim do update, e some sozinha se o lutador começar um golpe.
   ========================================================================== */

import * as THREE from 'three';
import { V, rand, dispose, tween, ease } from './util.js';
import { sfx } from './sfx.js';

export const EMOTES = [
  { id: 'danca', icon: '🕺', name: 'Dançar', sound: 'emDance', ms: 3000 },
  { id: 'beijo', icon: '😘', name: 'Mandar beijo', sound: 'emKiss', ms: 1900 },
  { id: 'dedo', icon: '🫵', name: 'Apontar o dedo', sound: 'emPoint', ms: 1900 },
  { id: 'risada', icon: '🤣', name: 'Cair no chão rindo', sound: 'emLaugh', ms: 3000 },
];
export const emoteById = id => EMOTES.find(e => e.id === id);

const clamp01 = x => Math.min(1, Math.max(0, x));

const POSES = {
  danca(f, t, k) {
    const b = t * 8.5;
    f.body.rotation.z = Math.sin(b) * .2 * k;
    f.body.position.y += Math.abs(Math.sin(b)) * .24 * k;
    f.body.position.x += Math.sin(b * .5) * .28 * k;
    f.root.rotation.y = f.facing + ease.inOut(clamp01((t - 1.7) / .9)) * Math.PI * 2;
    f.arms.forEach((a, i) => arm(a, (-1.7 + Math.sin(b + i * Math.PI) * 1.1) * k, a.s * (.35 + Math.abs(Math.cos(b)) * .4) * k, -.9 * k));
    f.head.rotation.z = Math.sin(b + .6) * .22 * k;
  },
  beijo(f, t, k) {
    const a = f.punchArm(), out = clamp01((t - .75) / .25);
    arm(a, THREE.MathUtils.lerp(-2.25, -1.5, out) * k, -a.s * .35 * (1 - out) * k, THREE.MathUtils.lerp(-1.7, -.05, out) * k);
    f.body.rotation.x = (.1 + out * .16) * k;
    f.head.rotation.x = -.12 * k;
    if (out > 0 && !f.emoting.sent) { f.emoting.sent = true; blowKiss(f); }
  },
  dedo(f, t, k) {
    const a = f.punchArm(), jab = Math.max(0, Math.sin(t * 9)) * .16;
    arm(a, (-1.56 - jab * .4) * k, 0, 0);
    arm(f.arms.find(x => x !== a), .25 * k, (a.s > 0 ? -1 : 1) * .9 * k, -1.7 * k); // outra mão na cintura
    f.body.rotation.x = (.12 + jab) * k;
    f.body.position.y += jab * .5 * k;
  },
  risada(f, t, k) {
    const shake = Math.sin(t * 26) * .05;
    f.body.rotation.x = (-1.42 + shake) * k;
    f.body.position.y += (.32 + Math.abs(Math.sin(t * 13)) * .07) * k;
    f.body.rotation.z = Math.sin(t * 5) * .22 * k;
    f.arms.forEach(a => arm(a, -.75 * k + shake, -a.s * .4 * k, -1.9 * k));
    f.legs?.forEach((l, i) => { l.pivot.rotation.x = (-.9 + Math.sin(t * 15 + i * Math.PI) * .7) * k; });
    if (Math.random() < .12) f.arena.particles.emit({ pos: f.headPos().add(V(rand(-.3, .3), .2, 0)), vel: V(rand(-1.6, 1.6), rand(1.5, 2.5), 0), color: '#bdf2ff', color2: '#3ec8ff', intensity: 1.6, size: .13, life: .7, gravity: 6 });
  },
};

function arm(a, x, z, elbow) {
  a.pivot.rotation.x = x;
  a.pivot.rotation.z = z;
  if (a.elbow) a.elbow.rotation.x = elbow;
}

/* O coração sai da mão e voa até o outro lado. */
async function blowKiss(f) {
  const { arena } = f, heart = arena.emojiSprite('💋', .9);
  const from = f.headPos(), to = from.clone().add(V(f.side === 0 ? 5.6 : -5.6, .2, 0));
  arena.scene.add(heart);
  await tween(1100, (k, t) => {
    heart.position.lerpVectors(from, to, k);
    heart.position.y += Math.sin(t * Math.PI * 3) * .25;
    heart.scale.setScalar(.7 + t * .9);
    heart.material.opacity = t < .8 ? 1 : (1 - t) * 5;
    if (Math.random() < .5) arena.particles.emit({ pos: heart.position.clone(), vel: V(0, .6, 0), color: '#ff9ad0', intensity: 2, size: .14, life: .6, kind: 1, spin: 3 });
  }, ease.outQuad);
  dispose(heart);
}

export const EmoteParts = {
  emote(id) {
    const e = emoteById(id);
    if (!e || this.dead || this.posing || this.ice) return false;
    this.stopEmote();
    this.emoting = { e, t: 0 };
    sfx(e.sound);
    return true;
  },
  stopEmote() {
    if (!this.emoting) return;
    this.emoting = null;
    this.body.rotation.z = 0;
    this.body.rotation.x = 0;
    this.root.rotation.y = this.facing;
  },
  updateEmote(dt) {
    const m = this.emoting;
    if (!m) return;
    if (this.posing) { this.stopEmote(); return; }
    m.t += dt;
    const left = m.e.ms / 1000 - m.t;
    if (left <= 0) { this.stopEmote(); return; }
    POSES[m.e.id](this, m.t, ease.inOut(clamp01(Math.min(m.t / .22, left / .25))));
  },
};
