/* ==========================================================================
   Efeitos visuais de base: partículas (brilho, estrela, anel, brasa),
   fumaça, faíscas em rastro, marcas no chão e a passada cinematográfica
   (vinheta, granulação, aberração cromática e zoom blur nos impactos).
   ========================================================================== */

import * as THREE from 'three';
import { V, rand, canvasTexture } from './util.js';

export const PT = { glow: 0, star: 1, ring: 2, ember: 3 };

/* Cores em texto ('#ff6a1a') são convertidas uma vez só. */
const colorCache = new Map();
function toColor(c) {
  if (c instanceof THREE.Color) return c;
  let col = colorCache.get(c);
  if (!col) { col = new THREE.Color(c); colorCache.set(c, col); }
  return col;
}
const tmp = new THREE.Vector3();

/* Envia à placa de vídeo só o trecho usado dos buffers. */
function upload(geo, names, count) {
  for (const name of names) {
    const a = geo.attributes[name];
    a.clearUpdateRanges();
    a.addUpdateRange(0, Math.max(1, count) * a.itemSize);
    a.needsUpdate = true;
  }
}

/* ---------------------------------------------------------------- partículas que brilham */
/* Cada partícula tem tipo, cor inicial e final (muda ao longo da vida),
   tamanho que cresce ou encolhe, rotação e gravidade/arrasto próprios. */
export class Particles {
  constructor(scene, max = 12000) {
    this.max = max; this.count = 0;
    const f = n => new Float32Array(max * n);
    Object.assign(this, {
      pos: f(3), vel: f(3), col: f(3), col2: f(3), size: f(1), size0: f(1), alpha: f(1), kind: f(1), rot: f(1), spin: f(1),
      life: f(1), life0: f(1), grav: f(1), drag: f(1), grow: f(1), k: f(1),
    });
    this.budget = 1; // a qualidade gráfica reduz a quantidade das rajadas
    this.arr3 = [this.pos, this.vel, this.col, this.col2];
    this.arr1 = [this.size, this.size0, this.alpha, this.kind, this.rot, this.spin, this.life, this.life0, this.grav, this.drag, this.grow, this.k];
    const geo = this.geo = new THREE.BufferGeometry();
    const attr = (name, arr, n) => geo.setAttribute(name, new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage));
    attr('position', this.pos, 3); attr('pcolor', this.col, 3); attr('pcolor2', this.col2, 3);
    attr('psize', this.size, 1); attr('palpha', this.alpha, 1); attr('pkind', this.kind, 1); attr('prot', this.rot, 1); attr('plife', this.k, 1);
    geo.boundingSphere = new THREE.Sphere(V(), 1e4);
    this.material = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 } },
      vertexShader: /* glsl */`
        attribute vec3 pcolor; attribute vec3 pcolor2; attribute float psize; attribute float palpha;
        attribute float pkind; attribute float prot; attribute float plife;
        uniform float uScale;
        varying vec3 vColor; varying float vAlpha; varying float vKind; varying float vRot;
        void main() {
          vColor = mix(pcolor2, pcolor, plife);
          vAlpha = palpha; vKind = pkind; vRot = prot;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = psize * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vColor; varying float vAlpha; varying float vKind; varying float vRot;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          float a;
          if (vKind > 0.5 && vKind < 1.5) {
            // estrela de 4 pontas girando
            float c = cos(vRot), s = sin(vRot);
            p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
            float cross = max(0.0, 1.0 - abs(p.x) * 16.0) * max(0.0, 1.0 - abs(p.y) * 2.1)
                        + max(0.0, 1.0 - abs(p.y) * 16.0) * max(0.0, 1.0 - abs(p.x) * 2.1);
            a = cross + pow(smoothstep(0.32, 0.0, d), 2.0);
          } else if (vKind > 1.5 && vKind < 2.5) {
            a = smoothstep(0.07, 0.0, abs(d - 0.4)) + smoothstep(0.5, 0.0, d) * 0.15;
          } else if (vKind > 2.5) {
            // brasa: núcleo quente e halo
            a = smoothstep(0.18, 0.0, d) * 1.6 + pow(smoothstep(0.5, 0.0, d), 3.0) * 0.6;
          } else {
            a = smoothstep(0.5, 0.0, d);
            a *= a;
          }
          gl_FragColor = vec4(vColor, a * vAlpha);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, this.material);
    points.frustumCulled = false;
    points.renderOrder = 5;
    scene.add(points);
  }

  emit({ pos, vel = V(), color = '#fff', color2, intensity = 2, size = .2, life = 1, gravity = 0, drag = 0, grow = 0, kind = 0, spin = 0 }) {
    if (this.count >= this.max) return;
    const i = this.count++, i3 = i * 3;
    const c = toColor(color);
    const c2 = color2 ? toColor(color2) : c;
    this.pos[i3] = pos.x; this.pos[i3 + 1] = pos.y; this.pos[i3 + 2] = pos.z;
    this.vel[i3] = vel.x; this.vel[i3 + 1] = vel.y; this.vel[i3 + 2] = vel.z;
    this.col[i3] = c.r * intensity; this.col[i3 + 1] = c.g * intensity; this.col[i3 + 2] = c.b * intensity;
    this.col2[i3] = c2.r * intensity * .8; this.col2[i3 + 1] = c2.g * intensity * .8; this.col2[i3 + 2] = c2.b * intensity * .8;
    this.size[i] = this.size0[i] = size;
    this.alpha[i] = 1; this.k[i] = 1;
    this.life[i] = this.life0[i] = life;
    this.grav[i] = gravity; this.drag[i] = drag; this.grow[i] = grow;
    this.kind[i] = kind; this.rot[i] = rand(0, Math.PI); this.spin[i] = spin;
  }

  burst(pos, n, { speed = 4, color = '#fff', colors, color2, size = .2, life = 1, gravity = 0, drag = 1.5, up = 0, intensity = 2.5, grow = 0, kind = 0, spin = 0 } = {}) {
    n = Math.ceil(n * this.budget);
    for (let k = 0; k < n; k++) {
      const dir = tmp.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(speed * rand(.3, 1));
      dir.y += up;
      this.emit({
        pos, vel: dir, color: colors ? colors[k % colors.length] : color, color2, intensity,
        size: size * rand(.6, 1.4), life: life * rand(.5, 1), gravity, drag, grow, kind, spin: spin * rand(-1, 1),
      });
    }
  }

  copy(from, to) {
    for (const a of this.arr3) a.copyWithin(to * 3, from * 3, from * 3 + 3);
    for (const a of this.arr1) a[to] = a[from];
  }

  update(dt) {
    let i = 0;
    while (i < this.count) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.copy(--this.count, i); continue; }
      const i3 = i * 3;
      const d = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i3] *= d; this.vel[i3 + 1] = this.vel[i3 + 1] * d - this.grav[i] * dt; this.vel[i3 + 2] *= d;
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      const k = this.life[i] / this.life0[i];
      this.k[i] = k;
      this.alpha[i] = Math.min(1, k * 1.6) * Math.min(1, (1 - k) * 12 + .3);
      this.size[i] = this.size0[i] * (1 + this.grow[i] * (1 - k));
      this.rot[i] += this.spin[i] * dt;
      i++;
    }
    this.geo.setDrawRange(0, this.count);
    if (this.count || this.lastCount) upload(this.geo, ['position', 'pcolor', 'pcolor2', 'psize', 'palpha', 'pkind', 'prot', 'plife'], this.count);
    this.lastCount = this.count;
  }
}

/* ---------------------------------------------------------------- fumaça (mistura normal, não brilha) */
export class Smoke {
  constructor(scene, max = 1500) {
    this.max = max; this.count = 0;
    const f = n => new Float32Array(max * n);
    Object.assign(this, { pos: f(3), vel: f(3), col: f(3), size: f(1), size0: f(1), alpha: f(1), a0: f(1), seed: f(1), life: f(1), life0: f(1), grow: f(1), lift: f(1) });
    this.budget = 1;
    this.arr3 = [this.pos, this.vel, this.col];
    this.arr1 = [this.size, this.size0, this.alpha, this.a0, this.seed, this.life, this.life0, this.grow, this.lift];
    const geo = this.geo = new THREE.BufferGeometry();
    const attr = (name, arr, n) => geo.setAttribute(name, new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage));
    attr('position', this.pos, 3); attr('scolor', this.col, 3); attr('ssize', this.size, 1); attr('salpha', this.alpha, 1); attr('sseed', this.seed, 1);
    geo.boundingSphere = new THREE.Sphere(V(), 1e4);
    this.material = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 } },
      vertexShader: /* glsl */`
        attribute vec3 scolor; attribute float ssize; attribute float salpha; attribute float sseed;
        uniform float uScale;
        varying vec3 vColor; varying float vAlpha; varying float vSeed;
        void main() {
          vColor = scolor; vAlpha = salpha; vSeed = sseed;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = ssize * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vColor; varying float vAlpha; varying float vSeed;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
        }
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          vec2 q = p * 3.0 + vSeed * 17.0;
          float n = noise(q) * 0.6 + noise(q * 2.3) * 0.3 + noise(q * 5.1) * 0.1;
          float a = smoothstep(0.5, 0.1, d + (n - 0.5) * 0.35);
          gl_FragColor = vec4(vColor * (0.75 + n * 0.5), a * vAlpha);
        }`,
      transparent: true, depthWrite: false,
    });
    const points = new THREE.Points(geo, this.material);
    points.frustumCulled = false;
    points.renderOrder = 4;
    scene.add(points);
  }

  emit({ pos, vel = V(), color = '#3a3440', size = 1, life = 1.6, alpha = .55, grow = 1.6, lift = .6 }) {
    if (this.count >= this.max) return;
    const i = this.count++, i3 = i * 3;
    const c = toColor(color);
    this.pos[i3] = pos.x; this.pos[i3 + 1] = pos.y; this.pos[i3 + 2] = pos.z;
    this.vel[i3] = vel.x; this.vel[i3 + 1] = vel.y; this.vel[i3 + 2] = vel.z;
    this.col[i3] = c.r; this.col[i3 + 1] = c.g; this.col[i3 + 2] = c.b;
    this.size[i] = this.size0[i] = size;
    this.alpha[i] = 0; this.a0[i] = alpha;
    this.seed[i] = Math.random();
    this.life[i] = this.life0[i] = life;
    this.grow[i] = grow; this.lift[i] = lift;
  }

  burst(pos, n, { speed = 3, color = '#3a3440', size = 1, life = 1.6, alpha = .55, up = .5, spread = .4 } = {}) {
    n = Math.ceil(n * this.budget);
    const p = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      const dir = tmp.set(rand(-1, 1), rand(-.2, 1), rand(-1, 1)).normalize().multiplyScalar(speed * rand(.3, 1));
      dir.y += up;
      this.emit({
        pos: p.copy(pos).add(V(rand(-spread, spread), rand(0, spread), rand(-spread, spread))), vel: dir, color,
        size: size * rand(.6, 1.3), life: life * rand(.7, 1.2), alpha: alpha * rand(.7, 1),
      });
    }
  }

  copy(from, to) {
    for (const a of this.arr3) a.copyWithin(to * 3, from * 3, from * 3 + 3);
    for (const a of this.arr1) a[to] = a[from];
  }

  update(dt) {
    let i = 0;
    while (i < this.count) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.copy(--this.count, i); continue; }
      const i3 = i * 3;
      const d = Math.max(0, 1 - 2.2 * dt);
      this.vel[i3] *= d; this.vel[i3 + 1] = this.vel[i3 + 1] * d + this.lift[i] * dt; this.vel[i3 + 2] *= d;
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      const k = this.life[i] / this.life0[i];
      this.alpha[i] = this.a0[i] * Math.min(1, (1 - k) * 8) * Math.min(1, k * 1.4);
      this.size[i] = this.size0[i] * (1 + this.grow[i] * (1 - k));
      i++;
    }
    this.geo.setDrawRange(0, this.count);
    if (this.count || this.lastCount) upload(this.geo, ['position', 'scolor', 'ssize', 'salpha'], this.count);
    this.lastCount = this.count;
  }
}

/* ---------------------------------------------------------------- faíscas em rastro (linhas alinhadas à velocidade) */
export class Sparks {
  constructor(scene, max = 2500) {
    this.max = max; this.count = 0;
    const f = n => new Float32Array(max * n);
    Object.assign(this, { pos: f(3), vel: f(3), col: f(3), life: f(1), life0: f(1), grav: f(1), drag: f(1), len: f(1) });
    this.budget = 1;
    this.arr3 = [this.pos, this.vel, this.col];
    this.arr1 = [this.life, this.life0, this.grav, this.drag, this.len];
    this.verts = new Float32Array(max * 6);
    this.vcol = new Float32Array(max * 8);
    const geo = this.geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.verts, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('scol', new THREE.BufferAttribute(this.vcol, 4).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(V(), 1e4);
    const material = new THREE.ShaderMaterial({
      vertexShader: 'attribute vec4 scol; varying vec4 vCol; void main(){ vCol = scol; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec4 vCol; void main(){ gl_FragColor = vCol; }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.lines = new THREE.LineSegments(geo, material);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 6;
    scene.add(this.lines);
  }

  burst(pos, n, { speed = 9, colors = ['#fff3c4', '#ffb03a'], life = .5, gravity = 14, drag = .8, len = .05, up = 1.5, intensity = 4 } = {}) {
    n = Math.ceil(n * this.budget);
    const c = new THREE.Color();
    for (let k = 0; k < n && this.count < this.max; k++) {
      const i = this.count++, i3 = i * 3;
      const v = tmp.set(rand(-1, 1), rand(-.6, 1), rand(-1, 1)).normalize().multiplyScalar(speed * rand(.35, 1));
      v.y += up;
      c.copy(toColor(colors[k % colors.length])).multiplyScalar(intensity);
      this.pos[i3] = pos.x; this.pos[i3 + 1] = pos.y; this.pos[i3 + 2] = pos.z;
      this.vel[i3] = v.x; this.vel[i3 + 1] = v.y; this.vel[i3 + 2] = v.z;
      this.col[i3] = c.r; this.col[i3 + 1] = c.g; this.col[i3 + 2] = c.b;
      this.life[i] = this.life0[i] = life * rand(.5, 1);
      this.grav[i] = gravity; this.drag[i] = drag; this.len[i] = len;
    }
  }

  copy(from, to) {
    for (const a of this.arr3) a.copyWithin(to * 3, from * 3, from * 3 + 3);
    for (const a of this.arr1) a[to] = a[from];
  }

  update(dt) {
    let i = 0;
    while (i < this.count) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.copy(--this.count, i); continue; }
      const i3 = i * 3;
      const d = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i3] *= d; this.vel[i3 + 1] = this.vel[i3 + 1] * d - this.grav[i] * dt; this.vel[i3 + 2] *= d;
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      if (this.pos[i3 + 1] < .02) { this.pos[i3 + 1] = .02; this.vel[i3 + 1] *= -.35; }
      const k = this.life[i] / this.life0[i];
      const L = this.len[i];
      const v6 = i * 6, c8 = i * 8;
      this.verts[v6] = this.pos[i3]; this.verts[v6 + 1] = this.pos[i3 + 1]; this.verts[v6 + 2] = this.pos[i3 + 2];
      this.verts[v6 + 3] = this.pos[i3] - this.vel[i3] * L; this.verts[v6 + 4] = this.pos[i3 + 1] - this.vel[i3 + 1] * L; this.verts[v6 + 5] = this.pos[i3 + 2] - this.vel[i3 + 2] * L;
      // cabeça quente, cauda some; esfria (fica mais vermelha) com a vida
      const heat = .4 + k * .6;
      this.vcol[c8] = this.col[i3]; this.vcol[c8 + 1] = this.col[i3 + 1] * heat; this.vcol[c8 + 2] = this.col[i3 + 2] * heat * heat; this.vcol[c8 + 3] = k;
      this.vcol[c8 + 4] = this.col[i3] * .5; this.vcol[c8 + 5] = this.col[i3 + 1] * .3; this.vcol[c8 + 6] = this.col[i3 + 2] * .2; this.vcol[c8 + 7] = 0;
      i++;
    }
    this.geo.setDrawRange(0, this.count * 2);
    if (this.count || this.lastCount) upload(this.geo, ['position', 'scol'], this.count * 2);
    this.lastCount = this.count;
  }
}

/* ---------------------------------------------------------------- marcas no chão */
const scorchTex = canvasTexture(256, 256, (g, S) => {
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grd.addColorStop(0, 'rgba(10,6,4,.95)');
  grd.addColorStop(.55, 'rgba(25,14,8,.7)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(255,${100 + Math.random() * 80},40,${Math.random() * .5})`;
    g.beginPath(); g.arc(S / 2 + rand(-60, 60), S / 2 + rand(-60, 60), rand(1, 3), 0, Math.PI * 2); g.fill();
  }
});
const crackTex = canvasTexture(256, 256, (g, S) => {
  g.strokeStyle = 'rgba(8,6,6,.9)'; g.lineCap = 'round';
  for (let k = 0; k < 9; k++) {
    let x = S / 2, y = S / 2, a = (k / 9) * Math.PI * 2 + rand(-.2, .2);
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      a += rand(-.5, .5); x += Math.cos(a) * rand(12, 22); y += Math.sin(a) * rand(12, 22);
      g.lineWidth = Math.max(1, 6 - s); g.lineTo(x, y);
    }
    g.stroke();
  }
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * .22);
  grd.addColorStop(0, 'rgba(0,0,0,.55)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
});
scorchTex.userData.shared = crackTex.userData.shared = true;

export class Decals {
  constructor(scene) { this.scene = scene; this.items = []; }

  add(pos, { kind = 'scorch', size = 3, life = 5 } = {}) {
    const mat = new THREE.MeshBasicMaterial({
      map: kind === 'crack' ? crackTex : scorchTex, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    m.rotation.set(-Math.PI / 2, 0, rand(0, Math.PI * 2));
    m.position.set(pos.x, .012 + this.items.length * .001, pos.z);
    m.renderOrder = 1;
    this.scene.add(m);
    this.items.push({ m, life, life0: life });
    if (this.items.length > 14) this.remove(this.items[0]);
  }

  remove(item) {
    item.m.removeFromParent();
    item.m.geometry.dispose();
    item.m.material.dispose();
    this.items.splice(this.items.indexOf(item), 1);
  }

  update(dt) {
    for (const item of [...this.items]) {
      item.life -= dt;
      item.m.material.opacity = Math.min(1, item.life / (item.life0 * .4));
      if (item.life <= 0) this.remove(item);
    }
  }

  clear() { for (const item of [...this.items]) this.remove(item); }
}

/* ---------------------------------------------------------------- passada cinematográfica */
export const CinematicShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: .32 },
    uGrain: { value: .035 },
    uAberration: { value: 0 },
    uZoomBlur: { value: 0 },
    uCenter: { value: new THREE.Vector2(.5, .5) },
    uSaturation: { value: 1.08 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uAberration, uZoomBlur, uSaturation;
    uniform vec2 uCenter;
    varying vec2 vUv;
    void main() {
      vec2 dir = vUv - uCenter;
      vec3 col;
      if (uZoomBlur < 0.001 && uAberration < 0.0002) {
        col = texture2D(tDiffuse, vUv).rgb; // caso comum: uma leitura só
      } else {
        col = vec3(0.0);
        const int N = 12;
        for (int i = 0; i < N; i++) {
          float s = 1.0 - uZoomBlur * float(i) / float(N);
          vec2 uv = uCenter + dir * s;
          col.r += texture2D(tDiffuse, uv + dir * uAberration).r;
          col.g += texture2D(tDiffuse, uv).g;
          col.b += texture2D(tDiffuse, uv - dir * uAberration).b;
        }
        col /= float(N);
      }
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(l), col, uSaturation);
      vec2 v = vUv - 0.5;
      col *= 1.0 - uVignette * dot(v, v) * 2.2;
      float n = fract(sin(dot(vUv * (uTime + 1.0), vec2(12.9898, 78.233))) * 43758.5453);
      col += (n - 0.5) * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }`,
};
