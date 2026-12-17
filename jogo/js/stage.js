/* ==========================================================================
   O palco: cicatrizes que ficam no chão até o fim da luta, a caixa misteriosa,
   balões de fala e o retrato instantâneo do modo foto. StageParts entra na Arena.
   ========================================================================== */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V, rand, pick, ease, tween, wait, hdr, glowSprite, canvasTexture, dispose } from './util.js';
import { sfx } from './sfx.js';

const MAX_SCARS = 44;

/* ---------------------------------------------------------------- texturas das marcas */

const blob = (g, x, y, r, color, jag = .25) => {
  g.fillStyle = color;
  g.beginPath();
  const n = 26;
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2, q = r * (1 - jag + Math.random() * jag * 1.6);
    g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.fill();
};
const cracks = (g, S, n, color, from = .1, w = 5) => {
  g.strokeStyle = color; g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    let a = i / n * Math.PI * 2 + rand(-.25, .25), x = S / 2 + Math.cos(a) * S * from, y = S / 2 + Math.sin(a) * S * from;
    for (let s = 0; s < 6; s++) {
      g.lineWidth = Math.max(1, w * (1 - s / 6));
      g.beginPath(); g.moveTo(x, y);
      a += rand(-.5, .5);
      x += Math.cos(a) * S * .07; y += Math.sin(a) * S * .07;
      g.lineTo(x, y); g.stroke();
    }
  }
};
const DRAW = {
  burn(g, S) {
    g.filter = 'blur(9px)'; blob(g, S / 2, S / 2, S * .34, 'rgba(8,4,6,.78)', .4);
    g.filter = 'blur(3px)'; for (let i = 0; i < 16; i++) { const a = rand(0, 6.28), d = S * rand(.22, .44); blob(g, S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, S * rand(.01, .05), 'rgba(8,4,6,.7)'); }
    g.filter = 'none';
  },
  crack(g, S) { cracks(g, S, 9, 'rgba(6,3,10,.92)', .02, 7); g.filter = 'blur(5px)'; blob(g, S / 2, S / 2, S * .1, 'rgba(6,3,10,.7)'); g.filter = 'none'; },
  crater(g, S) {
    g.filter = 'blur(12px)'; blob(g, S / 2, S / 2, S * .4, 'rgba(10,5,6,.6)', .35); g.filter = 'none';
    cracks(g, S, 12, 'rgba(5,2,6,.95)', .26, 8);
    blob(g, S / 2, S / 2, S * .29, '#54443c', .16);
    blob(g, S / 2, S / 2 + S * .012, S * .255, '#2b201f', .16);
    blob(g, S / 2, S / 2 + S * .03, S * .19, '#120a0d', .2);
    g.filter = 'blur(7px)'; blob(g, S / 2, S / 2 + S * .03, S * .09, 'rgba(255,98,24,.5)', .4); g.filter = 'none';
  },
};
const textures = new Map();
function scarTexture(kind) {
  if (!textures.has(kind)) {
    textures.set(kind, Array.from({ length: 2 }, () => { const t = canvasTexture(384, 384, (g, S) => DRAW[kind](g, S)); t.userData.shared = true; return t; }));
  }
  return pick(textures.get(kind));
}

/* Que marca cada golpe deixa embaixo de quem levou (os supremos sem entrada racham o chão). */
export const SCAR_OF = {
  bigMeteor: 'crater', moonThrow: 'crater', megaRamp: 'crater', boulder: 'crater', atomicBomb: 'crater', phoenixMecha: 'crater', kingOfWorld: 'crater', dimensionSword: 'crack',
  spikes: 'crack', footStomp: 'crack', knightSlash: 'crack', finiteDiff: 'crack', craneKick: 'crack', kamehameha: 'burn', poleZap: 'burn', poleStorm: 'burn', fireball: 'burn', psuBlast: 'burn', missileTurret: 'burn', lightSpear: 'burn',
  car: 'glass', phoneBomb: 'glass', galaxyFold: 'glass', giantBadge: 'glass', meeting: 'glass', windowShards: 'glass',
};

export const StageParts = {
  /* Marca permanente. Vive até clear(): no fim, a arena conta a história da luta. */
  scar(pos, kind = 'burn', size = 2) {
    const scars = this.scars ||= [];
    const x = THREE.MathUtils.clamp(pos.x + rand(-.35, .35), -6.4, 6.4), z = THREE.MathUtils.clamp(pos.z + rand(-.35, .35), -3.4, 3.4);
    const g = new THREE.Group();
    g.position.set(x, .006 + (scars.length % MAX_SCARS) * .0005, z);
    if (kind === 'glass') {
      const glass = new THREE.MeshStandardMaterial({ color: '#cfeaff', metalness: .3, roughness: .05, transparent: true, opacity: .62, side: THREE.DoubleSide, emissive: '#4b86b8', emissiveIntensity: .25 });
      const shape = [], n = 22;
      for (let i = 0; i < n; i++) { // um buffer só para todos os cacos
        const a = rand(0, 6.28), d = Math.sqrt(Math.random()) * size * .62, cx = Math.cos(a) * d, cz = Math.sin(a) * d, s = rand(.05, .2), r = rand(0, 6.28);
        for (let k = 0; k < 3; k++) { const q = r + k * 2.1 + rand(-.4, .4); shape.push(cx + Math.cos(q) * s, rand(.008, .07), cz + Math.sin(q) * s); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(shape, 3));
      geo.computeVertexNormals();
      g.add(new THREE.Mesh(geo, glass));
    } else {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.7, size * 1.7), new THREE.MeshBasicMaterial({ map: scarTexture(kind), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.rotation.set(-Math.PI / 2, 0, rand(0, 6.28));
      m.renderOrder = 1;
      g.add(m);
      if (kind === 'crater') { // pedras soltas na borda
        const rock = new THREE.MeshStandardMaterial({ color: '#57463d', roughness: 1, flatShading: true });
        for (let i = 0; i < 9; i++) {
          const a = i / 9 * 6.28 + rand(-.3, .3), r = size * rand(.46, .62);
          const s = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(.06, .17) * Math.min(1.5, size / 2), 0), rock);
          s.position.set(Math.cos(a) * r, .04, Math.sin(a) * r); s.rotation.set(rand(0, 3), rand(0, 3), 0); s.castShadow = true;
          g.add(s);
        }
      }
    }
    this.scene.add(g);
    scars.push(g);
    if (scars.length > MAX_SCARS) dispose(scars.shift());
  },
  clearScars() { this.scars?.forEach(s => dispose(s)); this.scars = []; },

  /* ------------------------------------------------------------ caixa misteriosa */
  async dropBox() {
    this.removeBox();
    const g = this.box = new THREE.Group();
    const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .5, ...o });
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
    const face = canvasTexture(256, 256, (c, S) => {
      const gr = c.createLinearGradient(0, 0, S, S); gr.addColorStop(0, '#8f5bff'); gr.addColorStop(1, '#4a1fb0'); c.fillStyle = gr; c.fillRect(0, 0, S, S);
      c.fillStyle = 'rgba(255,255,255,.1)'; for (let i = -4; i < 8; i += 2) { c.beginPath(); c.moveTo(i * 40, 0); c.lineTo(i * 40 + 40, 0); c.lineTo(i * 40 + 200, S); c.lineTo(i * 40 + 160, S); c.fill(); }
      c.font = '900 170px "Bricolage Grotesque", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 18; c.strokeStyle = '#1a0d2b'; c.strokeText('?', S / 2, S / 2 + 10); c.fillStyle = '#ffd84a'; c.fillText('?', S / 2, S / 2 + 10);
    });
    add(new RoundedBoxGeometry(1, 1, 1, 3, .08), new THREE.MeshStandardMaterial({ map: face, roughness: .45, emissive: '#ffffff', emissiveMap: face, emissiveIntensity: .25 }), 0, 0, 0);
    const ribbon = std('#74f0c4', { emissive: '#74f0c4', emissiveIntensity: .35 });
    add(new RoundedBoxGeometry(1.1, .2, 1.1, 2, .05), ribbon, 0, .46, 0);
    for (const s of [-1, 1]) { const b = add(new THREE.TorusGeometry(.19, .06, 8, 18), ribbon, s * .2, .72, 0); b.rotation.z = s * .5; }
    const glow = glowSprite('#b18cff', 3, .5); g.add(glow);
    const at = V(0, 1.15, 1.5);
    g.position.copy(at).setY(11);
    this.scene.add(g);
    sfx('incoming');
    await tween(900, (k, t) => { g.position.y = 1.15 + (1 - k) * 10; g.rotation.y = t * 7; }, ease.outBounce);
    sfx('chestRattle', 1);
    this.dust(at, 20, .7); this.shockwave(at.clone().setY(.1), '#b18cff', 3.4);
    let t0 = null;
    g.userData.update = t => { t0 ??= t; g.position.y = 1.15 + Math.sin((t - t0) * 2.4) * .13; g.rotation.y = Math.PI * 2 * .114 + (t - t0) * .8; };
    this.bossProps.push(g);
  },
  removeBox() {
    if (!this.box) return;
    const i = this.bossProps.indexOf(this.box);
    if (i >= 0) this.bossProps.splice(i, 1);
    dispose(this.box);
    this.box = null;
  },
  /* O lutador corre e quebra a caixa; `icon` é o que sai de dentro. */
  async breakBox(side, icon, bad, onOpen) {
    const f = this.fighters[side], box = this.box;
    if (!f || !box) { onOpen(); return; }
    const at = box.position.clone();
    await f.lunge({ root: { position: at.clone().setY(0) } }, () => {
      this.removeBox();
      sfx('slam'); sfx('chestOpen', bad ? 0 : 2);
      this.particles.burst(at, 130, { speed: 8, colors: ['#b18cff', '#ffd84a', '#74f0c4', '#ffffff'], size: .15, life: 1.1, gravity: 6, drag: 1, up: 3, kind: 1, spin: 4 });
      this.debris(at, 9, { speed: 6, size: .17, material: new THREE.MeshStandardMaterial({ color: '#7a48e0', roughness: .6 }) });
      this.shockwave(at.clone().setY(.1), bad ? '#ff3b3b' : '#ffd84a', 5);
      this.impact(at, 1);
      const sp = this.emojiSprite(icon, 1.5);
      sp.position.copy(at); this.scene.add(sp);
      tween(1200, (k, t) => { sp.position.y = at.y + k * 2.1; sp.scale.setScalar(1.5 * ease.outBack(Math.min(1, t * 3))); sp.material.opacity = t < .75 ? 1 : (1 - t) * 4; }, ease.outCubic).then(() => dispose(sp));
      if (bad) setTimeout(() => this.explode(f.chest(), { scale: 1.5 }), 260);
      onOpen();
    });
  },

  /* ------------------------------------------------------------ balão de fala */
  async speech(side, text, ms = 2000) {
    const f = this.fighters[side];
    if (!f) return;
    const el = document.createElement('div');
    el.className = `speech${side ? ' from-right' : ''}`;
    el.textContent = text;
    document.getElementById('fx-layer').append(el);
    sfx('hover');
    await tween(ms, () => {
      const { x, y } = this.project(f.headPos().add(V(0, .85, 0)));
      el.style.transform = `translate(${Math.round(Math.min(innerWidth - 130, Math.max(130, x)))}px, ${Math.round(Math.max(120, y))}px)`;
    }, ease.linear);
    el.remove();
  },

  /* Quadro atual num canvas (o buffer do WebGL só é válido logo após desenhar). */
  snapshot() { this.composer.render(); return this.renderer.domElement; },
};

/* ================================================================ chefe: O Bug do Sistema
   Um monitor velho possuído, com cabos no lugar das pernas e janelas flutuando. */

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .55, ...o });

export function bugScreen(draw) { return canvasTexture(512, 400, draw); }
const FACES = {
  normal: g => { eyes(g, '#ffe27a', 0); g.lineWidth = 16; g.beginPath(); g.arc(256, 345, 78, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); },
  raiva: g => { eyes(g, '#ff5f6d', 1); g.lineWidth = 14; g.beginPath(); for (let i = 0; i <= 8; i++) g[i ? 'lineTo' : 'moveTo'](146 + i * 28, 292 + (i % 2 ? 34 : 0)); g.stroke(); },
};
function eyes(g, color, angry) {
  g.fillStyle = g.strokeStyle = color; g.lineCap = 'round'; g.lineWidth = 22;
  for (const s of [-1, 1]) {
    const x = 256 + s * 96, y = 150;
    if (angry) { g.beginPath(); g.moveTo(x + s * 44, y - 58); g.lineTo(x - s * 34, y - 14); g.stroke(); g.fillRect(x - 28, y, 56, 56); }
    else { g.beginPath(); g.moveTo(x - 34, y - 34); g.lineTo(x + 34, y + 34); g.moveTo(x + 34, y - 34); g.lineTo(x - 34, y + 34); g.stroke(); }
  }
}
function faceTex(kind) {
  return bugScreen((g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5b1fa8'); gr.addColorStop(1, '#24084f'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    FACES[kind](g);
    g.fillStyle = 'rgba(0,0,0,.2)'; for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 3);
    g.fillStyle = '#ff9f43'; g.font = '700 24px monospace'; g.fillText('C:\\PARCAS> socorro_', 22, 382);
  });
}
/* Janelinha de erro do ParçaOS, o sistema (inventado) que o chefe infectou. */
export const errorPanel = (title, text) => canvasTexture(320, 200, (g, w, h) => {
  g.fillStyle = '#f3e9ff'; g.fillRect(0, 0, w, h);
  const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#ff7a3d'); gr.addColorStop(1, '#a02bff'); g.fillStyle = gr; g.fillRect(0, 0, w, 44);
  g.fillStyle = '#fff'; g.font = '800 24px "Bricolage Grotesque", sans-serif'; g.fillText(title, 14, 31);
  g.beginPath(); g.arc(w - 24, 22, 11, 0, 7); g.fill();
  g.fillStyle = '#ff3b5c'; g.beginPath(); g.arc(52, 106, 28, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.font = '900 40px sans-serif'; g.textAlign = 'center'; g.fillText('!', 52, 120);
  g.fillStyle = '#2a1248'; g.textAlign = 'left'; g.font = '700 22px "Bricolage Grotesque", sans-serif';
  text.split('|').forEach((l, i) => g.fillText(l, 98, 96 + i * 28));
  g.fillStyle = '#a02bff'; g.fillRect(w - 112, h - 46, 94, 32); g.fillStyle = '#fff'; g.fillText('Tá.', w - 80, h - 22);
});

export const BugParts = {
  buildBug() {
    const { add, body } = this;
    const shell = std('#b9ad97', { roughness: .7 }), dark = std('#2a2233', { roughness: .8 }), cable = std('#3a2a5c', { roughness: .6 }), orange = std('#ff8a3d', { emissive: '#ff8a3d', emissiveIntensity: .5 });
    const RB = (w, h, d, r = .06) => new RoundedBoxGeometry(w, h, d, 3, r);
    this.flashMats = [shell, dark, cable];
    this.hover = .55;
    // cabos arrastando no lugar das pernas, com plugue na ponta
    this.cables = Array.from({ length: 7 }, (_, i) => {
      const pivot = new THREE.Group(), a = i / 7 * Math.PI * 2;
      pivot.position.set(Math.cos(a) * .34, .95, Math.sin(a) * .24); body.add(pivot);
      const curve = new THREE.CatmullRomCurve3([V(), V(Math.cos(a) * .22, -.4, Math.sin(a) * .2), V(Math.cos(a) * .12, -.8, Math.sin(a) * .3), V(Math.cos(a) * .5, -1.25, Math.sin(a) * .5)]);
      add(new THREE.TubeGeometry(curve, 18, .055, 7, false), i % 2 ? cable : dark, 0, 0, 0, pivot);
      add(RB(.15, .2, .1, .03), i % 2 ? orange : shell, Math.cos(a) * .5, -1.3, Math.sin(a) * .5, pivot);
      return pivot;
    });
    // gabinete no lugar do peito
    this.torso = add(RB(.95, 1.02, .66, .08), shell, 0, 1.42, 0);
    add(RB(.6, .09, .03, .01), dark, 0, 1.74, .34); add(RB(.6, .09, .03, .01), dark, 0, 1.58, .34);
    for (let i = 0; i < 5; i++) add(RB(.6, .025, .03, .008), dark, 0, 1.06 + i * .07, .34);
    add(new THREE.CircleGeometry(.055, 18), orange, .3, 1.42, .342);
    this.core = new THREE.Object3D(); this.core.position.set(0, 1.45, .45); body.add(this.core);
    // braços de cabo com mãos-cursor
    this.arms = [-1, 1].map(s => {
      const pivot = new THREE.Group(); pivot.position.set(s * .6, 1.78, 0); body.add(pivot);
      for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(.085, .04, 8, 14), i % 2 ? dark : cable, 0, -.06 - i * .115, 0, pivot).rotation.x = Math.PI / 2;
      const fist = add(new THREE.SphereGeometry(.1, 12, 10), dark, 0, -.68, 0, pivot);
      const sh = new THREE.Shape([[0, 0], [0, -.62], [.14, -.49], [.24, -.71], [.33, -.67], [.23, -.46], [.43, -.44]].map(p => new THREE.Vector2(...p)));
      const hand = add(new THREE.ExtrudeGeometry(sh, { depth: .08, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2 }), std('#ffffff', { emissive: '#ffffff', emissiveIntensity: .2 }), -.1, -.62, -.04, pivot);
      hand.rotation.z = Math.PI + .35; hand.position.set(.12, -1.08, -.04);
      pivot.rotation.z = s * .14;
      return { pivot, fist, s };
    });
    // cabeça: monitor de tubo com a cara na tela
    const head = this.head = new THREE.Group(); head.position.set(0, 2.58, 0); body.add(head);
    add(new THREE.CylinderGeometry(.16, .24, .26, 18), dark, 0, -.62, 0, head);
    add(RB(1.5, 1.18, .5, .1), shell, 0, 0, .1, head);
    add(RB(1.1, .86, .62, .14), shell, 0, .02, -.35, head);
    add(RB(1.3, .98, .06, .05), dark, 0, .03, .345, head);
    this.bugFaces = { normal: faceTex('normal'), raiva: faceTex('raiva') };
    this.screenMat = new THREE.MeshBasicMaterial({ map: this.bugFaces.normal, color: hdr('#ffffff', 1.15) });
    add(new THREE.PlaneGeometry(1.18, .88), this.screenMat, 0, .03, .382, head);
    for (const s of [-1, 1]) { const an = add(new THREE.CylinderGeometry(.018, .018, .7, 6), dark, s * .24, .88, 0, head); an.rotation.z = -s * .45; add(new THREE.SphereGeometry(.06, 12, 10), orange, s * .39, 1.18, 0, head); }
    // janelas de erro orbitando
    [['Erro 404', 'Vergonha não|encontrada'], ['Aviso', 'Seu turno|travou'], ['Falha grave', 'Culpa do|estagiário']].forEach(([a, b], i) => {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(.8, .5), new THREE.MeshBasicMaterial({ map: errorPanel(a, b), side: THREE.DoubleSide, transparent: true, opacity: .94 }));
      this.root.add(w);
      this.orbiters.push({ obj: w, radius: 1.55, speed: .7, offset: i / 3 * Math.PI * 2, height: 2.1 + i * .35, face: true });
    });
  },
  updateBug(t, dt) {
    if (!this.cables) return;
    this.cables.forEach((c, i) => { c.rotation.z = Math.sin(t * 2.1 + i) * .16; c.rotation.x = Math.sin(t * 1.7 + i * 2) * .16; });
    // a imagem da tela pula de vez em quando, como monitor ruim
    this.bugT = (this.bugT ?? 1) - dt;
    if (this.bugT < 0) this.bugT = rand(.8, 2.4);
    const glitch = this.bugT < .12;
    this.screenMat.color.setScalar(glitch ? rand(.5, 2) : 1.15);
    this.head.position.x = glitch ? rand(-.06, .06) : 0;
  },
  bugAngry() { if (this.screenMat) this.screenMat.map = this.bugFaces.raiva; },
};

const flyWindow = (arena, from, title, text, size = 1.5) => {
  const w = new THREE.Mesh(new THREE.PlaneGeometry(size, size * .625), new THREE.MeshBasicMaterial({ map: errorPanel(title, text), side: THREE.DoubleSide, color: hdr('#ffffff', 1.05) }));
  w.position.copy(from); arena.scene.add(w);
  return w;
};
const MSGS = [['Erro', 'Deu ruim.'], ['Aviso', 'Para de|clicar'], ['Falha', 'Quem mexeu|aqui?'], ['Alerta', 'Memória|cheia de meme'], ['Erro', 'Tente chorar|e reiniciar']];

/* Golpes do chefe contra um alvo só (entram em POWERS). */
export const BUG_POWERS = {
  async windowShards(caster, target, onHit) {
    await caster.castStart('#ff8a3d', { ms: 420 }); caster.castEnd();
    const to = target.chest(), list = Array.from({ length: 5 }, (_, i) => flyWindow(this, caster.headPos().add(V(rand(-1, 1), .6 + i * .25, rand(-.6, .6))), ...pick(MSGS), 1));
    await Promise.all(list.map(async (w, i) => {
      const a = w.position.clone();
      await wait(i * 90); sfx('whoosh');
      await tween(380, (k, t) => { w.position.lerpVectors(a, to, k); w.position.y += Math.sin(t * Math.PI) * 1; w.rotation.set(t * 9, t * 7, 0); }, ease.inQuad);
      this.sparks.burst(to, 18, { speed: 9, colors: ['#ffffff', '#ff8a3d', '#b18cff'], life: .4, gravity: 8, len: .04 });
      dispose(w);
    }));
    sfx('shatter'); this.impact(to, 1.1); this.shockwave(target.feet(), '#b18cff', 3.6);
    onHit(0);
  },
  async cursorSlam(caster, target, onHit) {
    await caster.castStart('#ffffff', { ms: 420 }); caster.castEnd();
    const sh = new THREE.Shape([[0, 0], [0, -3.1], [.7, -2.45], [1.2, -3.55], [1.65, -3.35], [1.15, -2.3], [2.15, -2.2]].map(p => new THREE.Vector2(...p)));
    const cur = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .3, bevelEnabled: true, bevelSize: .07, bevelThickness: .07, bevelSegments: 2 }), std('#ffffff', { emissive: '#ffffff', emissiveIntensity: .25 }));
    const at = target.feet(), g = new THREE.Group();
    cur.rotation.z = Math.PI * 1.13; cur.position.set(-.4, 0, 0); g.add(cur); g.position.copy(at).setY(11); this.scene.add(g);
    sfx('incoming');
    for (let i = 0; i < 2; i++) { // clique duplo
      const y0 = g.position.y;
      await tween(i ? 170 : 420, k => { g.position.y = THREE.MathUtils.lerp(y0, 1.7, k); }, ease.inCubic);
      sfx(i ? 'slam' : 'click'); this.dust(at, 18, .8); this.shockwave(at, '#ffffff', 2.5 + i * 2.5); this.shake(.4 + i * .5);
      if (i) onHit(0); else await tween(170, k => { g.position.y = 1.7 + k * 1.6; }, ease.outQuad);
    }
    this.scar(at, 'crack', 2);
    await tween(380, k => { g.position.y = 1.7 + k * 11; }, ease.inQuad);
    dispose(g);
  },
  async cableDrain(caster, target, onHit) {
    caster.castStart('#b18cff', { ms: 900 }).then(() => caster.castEnd());
    const w = this.wire(caster.chest(), target.chest(), '#b18cff', .7);
    sfx('charge');
    await tween(850, (k, t) => { const p = target.chest().lerp(caster.chest(), (t * 3) % 1); p.y -= Math.sin(((t * 3) % 1) * Math.PI) * .6; this.particles.emit({ pos: p, color: '#ffffff', color2: '#b18cff', intensity: 3, size: .3, life: .3 }); });
    dispose(w); sfx('thunder'); this.sparks.burst(target.chest(), 40, { speed: 9, colors: ['#ffffff', '#b18cff'], life: .4, gravity: 6, len: .04 });
    onHit(0);
  },
};

/* Golpes em área: (caster, targets, onHit(i, h), hits). */
export const BUG_AOE = {
  async popupRain(caster, targets, onHit, hits) {
    await caster.castStart('#ff8a3d', { ms: 400 }); caster.castEnd();
    for (let h = 0; h < hits; h++) {
      await Promise.all(targets.flatMap((f, i) => Array.from({ length: 3 }, async (_, n) => {
        await wait(n * 110 + i * 60);
        const to = f.chest().add(V(rand(-.3, .3), 0, rand(0, .4))), w = flyWindow(this, to.clone().add(V(rand(-1.5, 1.5), 10, 0)), ...pick(MSGS), 1.25), a = w.position.clone(), spin = rand(-4, 4);
        await tween(400, (k, t) => { w.position.lerpVectors(a, to, k); w.rotation.z = (1 - t) * spin; }, ease.inQuad);
        this.sparks.burst(to, 16, { speed: 8, colors: ['#ffffff', '#ff8a3d'], life: .35, gravity: 8, len: .04 });
        dispose(w);
        if (n === 2) { sfx('shatter'); onHit(i, h); this.scar(f.feet(), 'glass', 1.3); }
      })));
      this.shake(.5);
    }
  },
  async lagWave(caster, targets, onHit) {
    await caster.castStart('#4dffb0', { ms: 450 }); caster.castEnd();
    sfx('rumble');
    // o mundo trava em três quadros e o golpe chega todo de uma vez
    for (let n = 0; n < 3; n++) { this.shockwave(caster.feet(), '#4dffb0', 5 + n * 4, 420); this.cine.uniforms.uAberration.value = .01; this.shake(.35); await wait(190); }
    targets.forEach((f, i) => { this.particles.burst(f.chest(), 40, { speed: 6, colors: ['#4dffb0', '#ff5aa8', '#ffffff'], size: .14, life: .5, drag: 2 }); onHit(i, 0); });
    sfx('slam'); this.impact(null, 1.3);
  },
  async systemCrash(caster, targets, onHit) {
    const big = flyWindow(this, V(0, 12, -1), 'Pane geral', 'O sistema|desistiu de você', 11);
    sfx('siren'); this.tint('#5b1fa8', .45, 300);
    await tween(700, k => { big.position.y = 12 - k * 7.6; }, ease.outBack);
    await wait(420); sfx('incoming');
    await tween(340, (k, t) => { big.rotation.x = -k * 1.35; big.position.y = 4.4 - k * 3; big.position.x = -2.6 * k; big.position.z = -1 + k * 1.4; }, ease.inCubic);
    sfx('bigExplosion'); sfx('shatter');
    targets.forEach((f, i) => { onHit(i, 0); this.scar(f.feet(), 'glass', 2.1); this.scar(f.feet(), 'crack', 2); });
    this.particles.burst(V(-2.6, .6, .4), 220, { speed: 10, colors: ['#ff8a3d', '#b18cff', '#ffffff'], size: .17, life: 1.1, gravity: 7, up: 4, kind: 1, spin: 5 });
    this.flash('#ffffff', .8, 420); this.shake(1.5); this.impact(V(-2.6, 1, .4), 2);
    dispose(big); this.tint(null, 0, 600);
  },
  async spamStorm(caster, targets, onHit, hits) {
    sfx('siren');
    const list = Array.from({ length: 26 }, (_, i) => ({ w: flyWindow(this, V(0, 4, 0), ...pick(MSGS), .95), a: i / 26 * Math.PI * 2, y: rand(.8, 4) }));
    const c = targets.reduce((s, f) => s.add(f.feet()), V()).multiplyScalar(1 / targets.length), hit = new Set();
    await tween(1900, (k, t) => {
      const r = 4.6 - ease.inQuad(t) * 3.1;
      for (const o of list) { const a = o.a + t * 13; o.w.position.set(c.x + Math.cos(a) * r, o.y, c.z + Math.sin(a) * r); o.w.lookAt(this.camera.position); }
      const h = Math.floor(t * hits * .999 + .12);
      if (h > 0 && h <= hits && !hit.has(h)) { hit.add(h); sfx('hit'); targets.forEach((_, i) => onHit(i, h - 1)); this.shake(.5); }
    }, ease.linear);
    for (let h = 1; h <= hits; h++) if (!hit.has(h)) targets.forEach((_, i) => onHit(i, h - 1));
    list.forEach(o => { this.sparks.burst(o.w.position, 4, { speed: 6, colors: ['#ffffff', '#ff8a3d'], life: .4, gravity: 8, len: .04 }); dispose(o.w); });
    sfx('shatter');
  },
};
