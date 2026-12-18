/* ==========================================================================
   Lutador 3D: um boneco chibi montado só com primitivas do Three.js.
   O rosto é a foto do amigo enrolada na frente da cabeça; cabelo, barba,
   roupa e acessórios vêm do `look` de cada personagem em data.js.
   ========================================================================== */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  V, rand, ease, tween, wait, hdr, glowTexture, glowSprite, canvasTexture, makeCrown, makePhone, makeDrone, galaxyScreen, dispose,
  fabricNormal, furNormal, hairNormal, skinNormal, digitTexture,
} from './util.js';
import { ELEMENTS } from './data.js';
import { sfx } from './sfx.js';
import { HeroParts } from './heroes3d.js';
import { EmoteParts } from './emotes.js';
import { BugParts } from './stage.js';

/* Anel tracejado da postura (textura compartilhada). */
let ringTex = null;
function stanceRingTex() {
  if (ringTex) return ringTex;
  ringTex = canvasTexture(256, 256, (g, S) => {
    const c = S / 2;
    g.strokeStyle = '#ffffff'; g.lineCap = 'round';
    g.lineWidth = 10;
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; g.beginPath(); g.arc(c, c, 112, a, a + .22); g.stroke(); }
    g.lineWidth = 3; g.globalAlpha = .6; g.beginPath(); g.arc(c, c, 100, 0, Math.PI * 2); g.stroke();
  });
  ringTex.userData.shared = true;
  return ringTex;
}
import { OnyxParts } from './onyx.js';
import { NewParts } from './newparts.js';
import { SkinParts } from './skinparts.js';

const R = .52; // raio da cabeça
const UP = V(0, 1, 0);
const ELBOW = .34, KNEE = .4; // distância do ombro ao cotovelo e do quadril ao joelho

/* Aproximação suave que não depende do FPS (o mesmo movimento a 30 ou 144). */
const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt);
/* Mola amortecida: passa um pouco do ponto e volta, como um corpo de verdade. */
function spring(s, target, stiffness, damping, dt) {
  s.v += ((target - s.x) * stiffness - s.v * damping) * dt;
  s.x += s.v * dt;
  return s.x;
}

/* Injeta nos materiais do lutador: luz de contorno (cor do lado do jogador)
   e o efeito de materializar/desintegrar com borda brilhante. */
const FX_HEAD = /* glsl */`
  varying vec3 vWorldP;
  uniform vec3 uRim; uniform vec3 uEdge;
  uniform float uDissolve; uniform float uDissolveDir; uniform float uBase;
  float dHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float dNoise(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(dHash(i), dHash(i + vec3(1, 0, 0)), f.x), mix(dHash(i + vec3(0, 1, 0)), dHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(dHash(i + vec3(0, 0, 1)), dHash(i + vec3(1, 0, 1)), f.x), mix(dHash(i + vec3(0, 1, 1)), dHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }`;

function patchMaterial(mat, uniforms) {
  if (!mat.isMeshStandardMaterial || mat.userData.fx) return false;
  mat.userData.fx = true;
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWorldP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FX_HEAD}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float dEdge = 0.0;
        if (uDissolve > 0.001) {
          float h = clamp((vWorldP.y - uBase) / 2.8, 0.0, 1.0);
          float v = mix(h, 1.0 - h, uDissolveDir) * 0.6 + dNoise(vWorldP * 5.0) * 0.4;
          float thr = uDissolve * 1.15 - 0.08;
          if (v < thr) discard;
          dEdge = smoothstep(thr + 0.07, thr, v);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += uRim * rimF + uEdge * dEdge * 6.0;`);
  };
  mat.customProgramCacheKey = () => 'fighter-fx';
  return true;
}

export class Fighter {
  constructor(arena, char, side, face, home = null) {
    this.arena = arena;
    this.char = char;
    this.side = side;
    this.el = ELEMENTS[char.element];
    this.phase = Math.random() * 10;
    this.home = (home || arena.homes[side]).clone();
    this.facing = side === 0 ? .6 : -.6;
    this.posing = false;
    this.dead = false;
    this.hitFlash = 0;
    this.burning = false;
    this.orbiters = [];
    this.recoil = { x: 0, v: 0 };
    this.twist = { x: 0, v: 0 };
    this.twistTo = 0;

    const look = char.look;
    const B = look.build ?? 1;
    this.B = B;
    const { secondary } = char.colors;
    const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .75, metalness: .04, ...o });
    const tiled = (tex, rep) => { const t = tex.clone(); t.repeat.set(rep, rep); t.needsUpdate = true; t.userData.shared = true; return t; };
    const cloth = rep => ({ normalMap: tiled(fabricNormal, rep), normalScale: new THREE.Vector2(.55, .55) });
    const furry = look.dog || look.shark;
    // pele com leve aveludado; pelo e pelúcia com brilho de fibra (sheen)
    const skinMat = furry
      ? new THREE.MeshPhysicalMaterial({ color: look.skin, roughness: .9, sheen: 1, sheenRoughness: .5, sheenColor: new THREE.Color('#ffffff'), normalMap: tiled(furNormal, 3), normalScale: new THREE.Vector2(.9, .9) })
      : new THREE.MeshPhysicalMaterial({ color: look.skin || '#d9a383', roughness: .52, sheen: .35, sheenRoughness: .6, sheenColor: new THREE.Color('#ffd9c4'), normalMap: tiled(skinNormal, 4), normalScale: new THREE.Vector2(.25, .25) });
    const m = this.mats = {
      skin: skinMat,
      top: mat(look.top?.color || '#222', { roughness: .88, ...cloth(5) }),
      inner: mat(look.top?.inner || look.top?.color || '#222', { roughness: .9, ...cloth(5) }),
      pants: mat(look.pants || '#222', { roughness: .82, ...cloth(6) }),
      shoes: mat(look.shoes || '#222', { roughness: .4, ...cloth(3) }),
      hair: mat(look.hair || '#111', { roughness: .62, normalMap: tiled(hairNormal, 2), normalScale: new THREE.Vector2(1.1, 1.1) }),
      beard: mat(look.beard || look.hair || '#111', { roughness: .8, normalMap: tiled(hairNormal, 3), normalScale: new THREE.Vector2(1, 1) }),
      dark: mat('#1d1b22', { roughness: .6, metalness: .3 }),
      white: mat('#f4f2ee', { roughness: .6 }),
    };
    this.glowMat = new THREE.MeshStandardMaterial({ color: secondary, emissive: secondary, emissiveIntensity: 1.5 });
    this.flashMats = Object.values(m);

    const root = this.root = new THREE.Group();
    root.position.copy(this.home);
    root.rotation.y = this.facing;
    const body = this.body = new THREE.Group();
    root.add(body);
    this.add = (geo, material, x, y, z, parent = body) => {
      const mesh = new THREE.Mesh(geo, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const add = this.add;

    if (look.entity) this.buildEntity();
    else if (look.dog) this.buildDog(look, face);
    else if (look.shark) this.buildShark(look, face);
    else if (look.blocky) this.buildBlocky(look);
    else if (look.knight) this.buildKnight(look);
    else if (look.voxel) this.buildVoid(look);
    else if (look.capybara) this.buildCapybara();
    else if (look.bat) this.buildBat();
    else if (look.robot) this.buildRobot();
    else if (look.worm) this.buildWorm();
    else if (look.bug) this.buildBug();
    else if (look.onyx) this.buildOnyx(look);
    else this.buildHuman(look, B, face);

    for (const extra of look.extras || []) this[`extra_${extra}`]?.(look, B);
    // o que está na mão acompanha o antebraço, não o ombro
    for (const a of this.arms) {
      if (!a.elbow) continue;
      for (const o of [...a.pivot.children]) {
        if (o === a.elbow || o.position.y > -.6) continue;
        a.elbow.add(o);
        o.position.y += ELBOW;
      }
    }

    // brilho no chão
    this.groundGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.6),
      new THREE.MeshBasicMaterial({ map: glowTexture, color: hdr(secondary, .7), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.groundGlow.rotation.x = -Math.PI / 2;
    this.groundGlow.position.y = .04;
    root.add(this.groundGlow);

    // luz do lado (fixa na arena): um número constante de luzes evita
    // recompilar os shaders de tudo quando alguém entra ou sai de campo
    this.light = arena.sideLights[side];
    this.light.color.set(secondary);
    this.light.intensity = 1.3;

    if (look.shade) this.shadeObsidian();
    this.mergeParts();

    // luz de contorno na cor do lado do jogador + dissolve
    this.fx = {
      uRim: { value: new THREE.Color(arena.sideColors[side]).multiplyScalar(.22) },
      uEdge: { value: new THREE.Color(secondary) },
      uDissolve: { value: 0 },
      uDissolveDir: { value: 0 },
      uBase: { value: this.home.y },
    };
    this.unpatched = [];
    root.traverse(o => {
      if (!o.isMesh && !o.isSprite) return;
      const ok = [].concat(o.material).map(mm => patchMaterial(mm, this.fx) || mm.userData.fx).every(Boolean);
      if (!ok && o !== this.groundGlow) this.unpatched.push(o);
    });
    this.baseScale = body.scale.clone();
    if (look.scale) root.scale.setScalar(look.scale); // chefões são maiores

    arena.scene.add(root);
  }

  /* Junta, dentro de cada parte do corpo, as peças que usam o mesmo material
     (cabelo, tufos de pelo, detalhes da roupa…): bem menos chamadas de desenho.
     Peças que o código mexe sozinhas ficam de fora. */
  mergeParts() {
    const keep = new Set([this.torso, this.core, this.badge, this.gem, ...this.arms.map(a => a.fist)].filter(Boolean));
    const parents = new Set();
    this.root.traverse(o => { if (o.isMesh && o.parent && o.parent !== this.root) parents.add(o.parent); });
    for (const parent of parents) {
      const buckets = new Map();
      for (const o of [...parent.children]) {
        if (!o.isMesh || keep.has(o) || o.children.length || Array.isArray(o.material)) continue;
        const g = o.geometry;
        const key = `${o.material.uuid}|${g.index ? 'i' : 'n'}|${Object.keys(g.attributes).sort().join(',')}`;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(o);
      }
      for (const list of buckets.values()) {
        if (list.length < 2) continue;
        const geos = list.map(o => { o.updateMatrix(); return o.geometry.clone().applyMatrix4(o.matrix); });
        const merged = mergeGeometries(geos, false);
        geos.forEach(g => g.dispose());
        if (!merged) continue;
        const mesh = new THREE.Mesh(merged, list[0].material);
        mesh.castShadow = true;
        parent.add(mesh);
        for (const o of list) { o.removeFromParent(); o.geometry.dispose(); }
      }
    }
  }

  /* Achata/estica o corpo mantendo o volume (squash & stretch). */
  squash(sy) {
    const sx = 1 / Math.sqrt(Math.max(.2, sy));
    this.body.scale.set(this.baseScale.x * sx, this.baseScale.y * sy, this.baseScale.z * sx);
  }

  /* 0 = inteiro, 1 = invisível. dir 1 monta de baixo para cima, 0 desfaz de baixo para cima. */
  setDissolve(amount, dir = this.fx.uDissolveDir.value) {
    this.fx.uDissolve.value = amount;
    this.fx.uDissolveDir.value = dir;
    for (const o of this.unpatched) o.visible = amount < .55;
  }

  /* ---------------------------------------------------------------- corpo humano */
  buildHuman(look, B, face) {
    const { add, mats: m, body } = this;
      // pernas (pivô no quadril, para correr) e tênis
      this.legs = [-1, 1].map(s => {
        const pivot = new THREE.Group();
        pivot.position.set(s * .19 * B, .92, 0);
        body.add(pivot);
        const thick = Math.sqrt(B);
        add(new THREE.CapsuleGeometry(.155 * thick, .24, 6, 14), m.pants, 0, -.18, 0, pivot);
        const knee = new THREE.Group();
        knee.position.y = -KNEE;
        pivot.add(knee);
        add(new THREE.CapsuleGeometry(.14 * thick, .24, 6, 14), m.pants, 0, -.14, 0, knee);
        const shoe = add(new THREE.CapsuleGeometry(.12, .18, 6, 12), m.shoes, 0, -.4, .06, knee);
        shoe.rotation.x = Math.PI / 2;
        shoe.scale.set(1.15, 1, .9);
        return { pivot, knee, s };
      });
      add(new THREE.CylinderGeometry(.3 * B, .31 * B, .26, 24), m.pants, 0, 1.0, 0);

      // tronco
      const torsoMat = look.top.type === 'jacket' ? m.top : m.top;
      this.torso = add(new THREE.CapsuleGeometry(.34, .44, 8, 22), torsoMat, 0, 1.43, 0);
      this.torso.scale.set(B, 1, .74);
      add(new THREE.CylinderGeometry(.11, .12, .2, 16), m.skin, 0, 1.9, 0);
      this.core = new THREE.Object3D();
      this.core.position.set(0, 1.5, .3);
      body.add(this.core);

      // braços (pivô no ombro)
      const longSleeve = !['tee', 'shortShirt', 'shirtless'].includes(look.top.type);
      this.arms = [-1, 1].map(s => {
        const sx = s * (.34 * B + .13);
        add(new THREE.SphereGeometry(.17 * Math.sqrt(B), 20, 14), m.top, sx, 1.76, 0);
        const pivot = new THREE.Group();
        pivot.position.set(sx, 1.74, 0);
        body.add(pivot);
        const thick = Math.sqrt(B);
        const elbow = new THREE.Group();
        elbow.position.y = -ELBOW;
        pivot.add(elbow);
        if (longSleeve) {
          add(new THREE.CapsuleGeometry(.122 * thick, .2, 6, 14), m.top, 0, -.18, 0, pivot);
          add(new THREE.CapsuleGeometry(.115 * thick, .14, 6, 14), m.top, 0, -.08, 0, elbow);
          add(new THREE.TorusGeometry(.1 * thick, .03, 8, 18), look.top.type === 'shirt' ? m.white : m.top, 0, -.19, 0, elbow).rotation.x = Math.PI / 2;
        } else {
          add(new THREE.CapsuleGeometry(.13 * thick, .12, 6, 12), m.top, 0, -.13, 0, pivot);
          add(new THREE.CapsuleGeometry(.098 * thick, .1, 6, 14), m.skin, 0, -.28, 0, pivot);
          add(new THREE.CapsuleGeometry(.094 * thick, .16, 6, 14), m.skin, 0, -.12, 0, elbow);
        }
        const fist = add(new THREE.SphereGeometry(.12 * thick, 18, 14), m.skin, 0, -.67 + ELBOW, 0, elbow);
        pivot.rotation.z = s * .14;
        return { pivot, elbow, fist, s };
      });

      this.buildTop(look, B);

      // cabeça
      const head = this.head = new THREE.Group();
      head.position.set(0, 2.42, 0);
      body.add(head);
      add(new THREE.SphereGeometry(R, 44, 32), m.skin, 0, 0, 0, head);
      const phiLen = Math.PI * .78;
      this.faceMat = new THREE.MeshStandardMaterial({
        map: face, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: .45,
        roughness: .6, transparent: true, color: 0xe4e4e4,
      });
      if (look.face) { this.faceMat.emissiveIntensity = .12; this.faceMat.color.set('#ffffff'); this.faceMat.roughness = .45; }
      add(new THREE.SphereGeometry(R * 1.012, 48, 32, Math.PI / 2 - phiLen / 2, phiLen, Math.PI * .1, Math.PI * .7), this.faceMat, 0, 0, 0, head);
      this.buildHair(look);
      if (look.beard) {
        const beard = add(new THREE.SphereGeometry(R * 1.05, 36, 12, Math.PI / 2 - Math.PI * .4, Math.PI * .8, Math.PI * .67, Math.PI * .27), m.beard, 0, -.03, 0, head);
        beard.scale.set(1, 1.1, 1.08);
      }
  }

  /* ---------------------------------------------------------------- cachorro (Floquinho) */
  buildDog(look, face) {
    const { add, mats: m, body } = this;
    const fur = m.skin;
    const fluff = (x, y, z, r) => add(new THREE.SphereGeometry(r, 14, 10), fur, x, y, z);
    body.scale.setScalar(1.3); // o Rei do Mundo é um cachorro grande

    // tronco deitado ao longo de z, com tufos de pelo
    add(new THREE.CapsuleGeometry(.4, .7, 8, 20), fur, 0, .78, 0).rotation.x = Math.PI / 2;
    for (let i = 0; i < 26; i++) {
      const a = rand(0, Math.PI * 2), z = rand(-.55, .55);
      fluff(Math.cos(a) * .38, .78 + Math.sin(a) * .38, z, rand(.12, .19));
    }
    fluff(0, 1.0, .5, .36); // peito fofo

    // patas: as da frente são os "braços" (pivô no ombro) para as animações de ataque
    this.arms = [-1, 1].map(s => {
      const pivot = new THREE.Group();
      pivot.position.set(s * .22, .72, .45);
      body.add(pivot);
      add(new THREE.CapsuleGeometry(.11, .38, 6, 12), fur, 0, -.3, 0, pivot);
      const fist = add(new THREE.SphereGeometry(.13, 14, 10), fur, 0, -.62, .04, pivot);
      fist.scale.set(1, .7, 1.2);
      return { pivot, fist, s };
    });
    this.legs = [-1, 1].map(s => {
      const pivot = new THREE.Group();
      pivot.position.set(s * .24, .62, -.42);
      body.add(pivot);
      add(new THREE.CapsuleGeometry(.12, .34, 6, 12), fur, 0, -.26, 0, pivot);
      add(new THREE.SphereGeometry(.13, 14, 10), fur, 0, -.54, .04, pivot).scale.set(1, .7, 1.2);
      return { pivot, s };
    });

    // rabo abanando
    this.tail = new THREE.Group();
    this.tail.position.set(0, 1.0, -.72);
    body.add(this.tail);
    for (let i = 0; i < 4; i++) add(new THREE.SphereGeometry(.15 - i * .02, 12, 10), fur, 0, .1 + i * .13, -.05 - i * .06, this.tail);

    this.core = new THREE.Object3D();
    this.core.position.set(0, 1.0, .55);
    body.add(this.core);

    // cabeça com a foto, orelhas caídas
    const head = this.head = new THREE.Group();
    head.position.set(0, 1.42, .62);
    body.add(head);
    add(new THREE.SphereGeometry(R, 44, 32), fur, 0, 0, 0, head);
    const phiLen = Math.PI * .8;
    this.faceMat = new THREE.MeshStandardMaterial({
      map: face, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: .45, roughness: .7, transparent: true, color: 0xe4e4e4,
    });
    add(new THREE.SphereGeometry(R * 1.012, 48, 32, Math.PI / 2 - phiLen / 2, phiLen, Math.PI * .08, Math.PI * .74), this.faceMat, 0, 0, 0, head);
    this.ears = [-1, 1].map(s => {
      const ear = new THREE.Group();
      ear.position.set(s * R * .88, R * .35, -.05);
      head.add(ear);
      const flap = add(new THREE.SphereGeometry(.2, 14, 10), fur, 0, -.22, 0, ear);
      flap.scale.set(.5, 1.25, .8);
      ear.rotation.z = s * .25;
      return ear;
    });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      add(new THREE.SphereGeometry(.12, 12, 10), fur, Math.cos(a) * .2, R * .9, Math.sin(a) * .2 - .08, head);
    }
  }

  /* ---------------------------------------------------------------- boneco blocado (John Doe) */
  /* ---------------------------------------------------------------- Entity of Void
     O corpo é a própria pixel art: cada pixel vira um cubo. Os braços (pixels
     dos lados, embaixo) ficam presos em pivôs para poderem se mexer. */
  buildVoid() {
    const { add, body } = this;
    const grid = this.char.voxels;
    this.hover = .45;
    const V0 = .21;
    const mats = new Map();
    const matFor = (color, red) => {
      if (!mats.has(color)) {
        mats.set(color, red
          ? new THREE.MeshBasicMaterial({ color: hdr('#ff1a3c', 2.6) })
          : new THREE.MeshStandardMaterial({ color, roughness: .55, metalness: .2, emissive: color, emissiveIntensity: 1.1 }));
      }
      return mats.get(color);
    };
    const n = grid?.cells || 16;
    const mid = (n - 1) / 2;
    const toX = gx => (gx - mid) * V0;
    const toY = gy => (n - 1 - gy) * V0 + .2;
    this.head = new THREE.Group();
    this.head.position.set(0, toY(3), 0);
    body.add(this.head);
    this.core = new THREE.Object3D();
    this.core.position.set(0, toY(7), .4);
    body.add(this.core);
    this.arms = [-1, 1].map(s => {
      const pivot = new THREE.Group();
      pivot.position.set(s * 2.5 * V0, toY(8), 0);
      body.add(pivot);
      const fist = new THREE.Object3D();
      fist.position.set(s * 3.5 * V0, -4 * V0, .3);
      pivot.add(fist);
      return { pivot, fist, s };
    });
    const box = new THREE.BoxGeometry(V0 * .96, V0 * .96, V0 * .96);
    this.eyes = [];
    for (const p of grid?.pixels || []) {
      // mais grosso no meio, mais fino nas pontas
      const depth = 1 + Math.round(2 * Math.max(0, 1 - Math.abs(p.x - mid) / (mid * .8)));
      const armSide = p.y >= 7 && (p.x <= 4 || p.x >= n - 5) ? (p.x < mid ? 0 : 1) : -1;
      const headPart = p.y <= 4 && Math.abs(p.x - mid) < 4;
      for (let k = 0; k < depth; k++) {
        const z = (k - (depth - 1) / 2) * V0;
        if (armSide >= 0) {
          const arm = this.arms[armSide];
          add(box, matFor(p.color, p.red), toX(p.x) - arm.pivot.position.x, toY(p.y) - arm.pivot.position.y, z, arm.pivot);
        } else if (headPart) {
          add(box, matFor(p.color, p.red), toX(p.x), toY(p.y) - this.head.position.y, z, this.head);
        } else add(box, matFor(p.color, p.red), toX(p.x), toY(p.y), z);
      }
      if (p.red) {
        const eye = glowSprite('#ff1a3c', .9, 2.2);
        eye.position.set(toX(p.x), toY(p.y) - this.head.position.y, (depth / 2) * V0 + .05);
        this.head.add(eye);
        this.eyes.push(eye);
      }
    }
    this.flashMats = [...mats.values()].filter(m => m.isMeshStandardMaterial);
    // cubos do vazio orbitando
    const shard = new THREE.MeshStandardMaterial({ color: '#33006f', emissive: '#5a1aff', emissiveIntensity: .9, roughness: .4 });
    for (let i = 0; i < 10; i++) {
      const cube = new THREE.Mesh(new THREE.BoxGeometry(.16, .16, .16), shard);
      cube.castShadow = true;
      this.root.add(cube);
      this.orbiters.push({ obj: cube, radius: rand(1.6, 2.3), height: rand(.5, 3.4), bob: .25, speed: rand(.4, .9) * (i % 2 ? 1 : -1), offset: (i / 10) * Math.PI * 2 });
    }
    const aura = glowSprite('#5a1aff', 5, .5);
    aura.position.set(0, 1.8, -.4);
    this.root.add(aura);
  }

  /* ---------------------------------------------------------------- cavaleiro (O Honrado) */
  buildKnight() {
    const { add, body } = this;
    const steel = new THREE.MeshStandardMaterial({ color: '#c9d1da', metalness: .85, roughness: .28 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: '#59616b', metalness: .8, roughness: .35 });
    const gold = new THREE.MeshStandardMaterial({ color: '#ffd36a', metalness: 1, roughness: .25, emissive: '#7a5200', emissiveIntensity: .25 });
    const velvet = new THREE.MeshStandardMaterial({ color: '#a50f28', roughness: .6, side: THREE.DoubleSide, emissive: '#3a0010', emissiveIntensity: .35 });
    this.flashMats = [steel, darkSteel, gold];
    const RB = (w, h, d, r = .06) => new RoundedBoxGeometry(w, h, d, 3, r);

    this.legs = [-1, 1].map(s => {
      const pivot = new THREE.Group();
      pivot.position.set(s * .2, .95, 0);
      body.add(pivot);
      add(RB(.26, .52, .3), steel, 0, -.26, 0, pivot);
      add(new THREE.SphereGeometry(.13, 14, 10), gold, 0, -.5, .06, pivot);
      add(RB(.24, .42, .3), darkSteel, 0, -.72, 0, pivot);
      add(RB(.26, .12, .42), steel, 0, -.9, .06, pivot);
      return { pivot, s };
    });
    // saiote de placas e cinto
    add(new THREE.CylinderGeometry(.34, .44, .34, 8), darkSteel, 0, 1.0, 0);
    add(new THREE.CylinderGeometry(.36, .36, .08, 24), gold, 0, 1.18, 0);
    // peitoral com a cruz do reino
    this.torso = add(new THREE.CylinderGeometry(.46, .36, .78, 10), steel, 0, 1.56, 0);
    add(RB(.08, .5, .06), gold, 0, 1.58, .4);
    add(RB(.34, .08, .06), gold, 0, 1.66, .4);
    this.core = new THREE.Object3D();
    this.core.position.set(0, 1.55, .45);
    body.add(this.core);
    // capa
    const cape = add(new THREE.CylinderGeometry(.42, .7, 1.5, 20, 1, true, Math.PI * .55, Math.PI * .9), velvet, 0, 1.25, -.08);
    cape.castShadow = true;

    this.arms = [-1, 1].map(s => {
      add(new THREE.SphereGeometry(.26, 18, 12), steel, s * .56, 1.92, 0).scale.set(1, .8, 1);
      add(new THREE.TorusGeometry(.2, .035, 8, 20), gold, s * .56, 1.86, 0).rotation.x = Math.PI / 2;
      const pivot = new THREE.Group();
      pivot.position.set(s * .58, 1.84, 0);
      body.add(pivot);
      add(new THREE.CapsuleGeometry(.12, .36, 6, 12), steel, 0, -.28, 0, pivot);
      add(new THREE.CapsuleGeometry(.11, .3, 6, 12), darkSteel, 0, -.6, 0, pivot);
      const fist = add(RB(.2, .18, .2), steel, 0, -.82, 0, pivot);
      pivot.rotation.z = s * .14;
      return { pivot, fist, s };
    });
    // espada na mão direita (lado de quem ataca) e escudo com brasão na esquerda
    const swordArm = this.arms[this.side === 0 ? 1 : 0];
    const shieldArm = this.arms[this.side === 0 ? 0 : 1];
    const sword = new THREE.Group();
    sword.position.set(0, -.84, .05);
    sword.rotation.x = 2.5; // em repouso a lâmina aponta para baixo e para a frente
    swordArm.pivot.add(sword);
    add(RB(.1, 1.5, .03, .015), new THREE.MeshStandardMaterial({ color: '#eef3f8', metalness: 1, roughness: .12, emissive: '#7fd8ff', emissiveIntensity: .15 }), 0, .95, 0, sword);
    add(RB(.46, .07, .1), gold, 0, .18, 0, sword);
    add(new THREE.CylinderGeometry(.04, .04, .3, 8), new THREE.MeshStandardMaterial({ color: '#3a2412', roughness: .8 }), 0, .0, 0, sword);
    add(new THREE.SphereGeometry(.06, 10, 8), gold, 0, -.17, 0, sword);
    const crest = canvasTexture(256, 320, (g, w, h) => {
      g.fillStyle = '#a50f28'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffd36a'; g.font = 'bold 190px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('⚜', w / 2, h * .5);
    });
    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(-.38, .42); shieldShape.lineTo(.38, .42); shieldShape.lineTo(.38, 0);
    shieldShape.quadraticCurveTo(.3, -.36, 0, -.5); shieldShape.quadraticCurveTo(-.3, -.36, -.38, 0); shieldShape.closePath();
    const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, { depth: .06, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 2 });
    // UV do brasão: mapeia a face da frente na textura inteira
    const uv = shieldGeo.attributes.uv, pos = shieldGeo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + .41) / .82, (pos.getY(i) + .53) / .98);
    const shield = add(shieldGeo, [new THREE.MeshStandardMaterial({ map: crest, metalness: .3, roughness: .5 }), gold], 0, -.62, .22, shieldArm.pivot);
    shield.rotation.y = shieldArm.s * -.25;
    this.knightShield = shield;

    // elmo com viseira, olhos acesos e penacho
    const head = this.head = new THREE.Group();
    head.position.set(0, 2.32, 0);
    body.add(head);
    add(new THREE.CylinderGeometry(.3, .3, .5, 20), steel, 0, 0, 0, head);
    add(new THREE.SphereGeometry(.3, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), steel, 0, .25, 0, head);
    add(RB(.05, .55, .64, .02), gold, 0, .22, 0, head);
    add(RB(.5, .08, .1), new THREE.MeshStandardMaterial({ color: '#07080b', roughness: .4 }), 0, .04, .27, head);
    for (const x of [-.11, .11]) {
      const eye = glowSprite('#9fe8ff', .28, 2.6);
      eye.position.set(x, .04, .34);
      head.add(eye);
    }
    for (let i = 0; i < 4; i++) add(RB(.03, .14, .04, .01), new THREE.MeshStandardMaterial({ color: '#07080b' }), -.12 + i * .08, -.13, .29, head);
    for (let i = 0; i < 5; i++) {
      const plume = add(new THREE.ConeGeometry(.07, .6 - i * .06, 8), velvet, 0, .62 - i * .04, -.08 - i * .1, head);
      plume.rotation.x = -.5 - i * .25;
    }
  }

  buildBlocky(look) {
    const { add, body } = this;
    const corrupted = look.corrupted;
    const plastic = c => new THREE.MeshStandardMaterial({ color: c, roughness: .42, metalness: .05 });
    const headMat = plastic(look.skin), torsoMat = plastic('#f1cf0f'), armMat = plastic('#cfc96e'), legMat = plastic('#6f8fc9');
    this.flashMats = [headMat, torsoMat, armMat, legMat];
    const RB = (w, h, d, r = .08) => new RoundedBoxGeometry(w, h, d, 3, r);

    this.legs = [-1, 1].map(s => {
      const pivot = new THREE.Group();
      pivot.position.set(s * .31, 1.0, 0);
      body.add(pivot);
      add(RB(.6, 1.0, .62), legMat, 0, -.5, 0, pivot);
      return { pivot, s };
    });
    this.torso = add(RB(1.24, 1.12, .62, .1), torsoMat, 0, 1.56, 0);
    this.core = new THREE.Object3D();
    this.core.position.set(0, 1.6, .35);
    body.add(this.core);
    this.arms = [-1, 1].map(s => {
      const pivot = new THREE.Group();
      pivot.position.set(s * .92, 2.02, 0);
      body.add(pivot);
      add(RB(.56, 1.1, .6), armMat, 0, -.48, 0, pivot);
      const fist = new THREE.Object3D();
      fist.position.set(0, -1.02, 0);
      pivot.add(fist);
      pivot.rotation.z = s * .12;
      return { pivot, fist, s };
    });

    // cabeça com o rostinho clássico
    const head = this.head = new THREE.Group();
    head.position.set(0, 2.58, 0);
    body.add(head);
    add(RB(.92, .84, .92, .2), headMat, 0, 0, 0, head);
    const faceTex = canvasTexture(256, 224, (g, w) => {
      const eye = (x, fill, glow) => {
        g.save();
        if (glow) { g.shadowColor = glow; g.shadowBlur = 28; }
        g.fillStyle = '#111'; g.beginPath(); g.ellipse(x, 86, 15, 22, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = fill; g.beginPath(); g.ellipse(x, 86, 10, 16, 0, 0, Math.PI * 2); g.fill();
        g.restore();
      };
      if (corrupted) { eye(86, '#ff2a2a', '#ff2a2a'); eye(170, '#111'); } else { eye(86, '#3cff3c'); eye(170, '#3cff3c'); }
      g.strokeStyle = '#111'; g.lineWidth = 9; g.lineCap = 'round';
      g.beginPath(); g.arc(w / 2, 112, 54, Math.PI * .18, Math.PI * .82); g.stroke();
    });
    this.faceMat = new THREE.MeshStandardMaterial({ map: faceTex, transparent: true, roughness: .6 });
    add(new THREE.PlaneGeometry(.8, .7), this.faceMat, 0, -.02, .465, head).castShadow = false;

    if (!corrupted) return;
    // fase 2: metade preta e pixelada, borda vermelha, espinhos e código orbitando
    this.glitchy = true;
    const black = new THREE.MeshStandardMaterial({ color: '#020102', emissive: '#ff1a1a', emissiveIntensity: .04, roughness: .55, metalness: .1 });
    const red = new THREE.MeshBasicMaterial({ color: hdr('#ff2a2a', 2.6) });
    const leftArm = this.arms[0].pivot;
    add(RB(.6, 1.14, .64), black, 0, -.48, 0, leftArm);
    add(new THREE.BoxGeometry(.66, 1.16, .66), black, -.33, 1.56, 0);
    add(new THREE.BoxGeometry(.64, .7, .66), black, 0, -.68, 0, this.legs[0].pivot);
    for (let i = 0; i < 18; i++) {
      // degraus de pixel na fronteira, com brilho vermelho
      const y = .3 + (i / 18) * 2.2;
      const x = rand(-.08, .14);
      add(new THREE.BoxGeometry(.16, .16, .7), i % 3 ? black : red, x, y, 0);
    }
    for (const [x, y, z, rz] of [[-1.15, 2.45, -.2, .7], [-1.35, 1.9, -.25, 1.0], [-1.25, 1.25, -.2, 1.25], [-.95, 2.85, -.25, .35]]) {
      const spike = add(new THREE.ConeGeometry(.22, 1.1, 4), black, x, y, z);
      spike.rotation.z = rz;
      const edge = add(new THREE.ConeGeometry(.08, 1.15, 4), red, x - .02, y, z + .12);
      edge.rotation.z = rz;
    }
    const eyeGlow = glowSprite('#ff2a2a', .55, 2.2);
    eyeGlow.position.set(-.18, .07, .5);
    head.add(eyeGlow);
    for (let i = 0; i < 14; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: digitTexture(i % 2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      sp.scale.setScalar(.32);
      this.root.add(sp);
      this.orbiters.push({ obj: sp, radius: rand(.9, 1.5), height: rand(.4, 3), bob: .3, speed: rand(.6, 1.4) * (i % 2 ? 1 : -1), offset: rand(0, Math.PI * 2) });
    }
  }

  /* Fase 1 dando pau antes de virar a fase 2. */
  async glitchOut() {
    this.posing = true;
    this.fx.uEdge.value.set('#ff2a2a');
    const ps = this.arena.particles;
    await tween(1500, (k, t) => {
      this.body.position.set(rand(-.18, .18) * k, 0, rand(-.1, .1) * k);
      if (Math.random() < .25) this.hitFlash = 1;
      this.setDissolve(Math.random() < .3 * k ? rand(.15, .5) : 0, 0);
      this.squash(1 + Math.sin(t * 70) * .07 * k);
      for (let n = 0; n < 3; n++) {
        ps.emit({ pos: this.root.position.clone().add(V(rand(-.8, .8), rand(.2, 3), rand(-.5, .5))), vel: V(rand(-1, 1), rand(.5, 2), rand(-1, 1)), color: '#ffffff', color2: '#ff2a2a', intensity: 2.6, size: rand(.06, .16), life: .5, kind: Math.random() < .3 ? 1 : 0 });
      }
    }, ease.linear);
    await tween(600, k => this.setDissolve(k, 0), ease.inQuad);
    this.remove();
  }

  /* ---------------------------------------------------------------- tubarão de pelúcia (Tuba) */
  buildShark(look, face) {
    const { add, mats: m, body } = this;
    const plush = m.skin;
    const belly = new THREE.MeshStandardMaterial({ color: '#f4f7fb', roughness: 1 });
    const RB = .82;
    this.hop = true;

    // o corpo inteiro é uma bolinha: ela também é a "cabeça"
    const head = this.head = new THREE.Group();
    head.position.set(0, RB + .05, 0);
    body.add(head);
    add(new THREE.SphereGeometry(RB, 44, 32), plush, 0, 0, 0, head).scale.set(1, .94, .96);
    add(new THREE.SphereGeometry(RB * .98, 36, 16, 0, Math.PI * 2, Math.PI * .68, Math.PI * .32), belly, 0, -.02, 0, head);
    const phiLen = Math.PI * .74;
    this.faceMat = new THREE.MeshStandardMaterial({
      map: face, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: .45, roughness: .9, transparent: true, color: 0xe4e4e4,
    });
    add(new THREE.SphereGeometry(RB * 1.012, 48, 32, Math.PI / 2 - phiLen / 2, phiLen, Math.PI * .14, Math.PI * .7), this.faceMat, 0, 0, 0, head)
      .scale.set(1, .94, .96);
    // barbatana dorsal, alcinha e rabo
    const dorsal = add(new THREE.ConeGeometry(.2, .42, 16), plush, 0, RB * .92, -.18, head);
    dorsal.rotation.x = -.45;
    dorsal.scale.z = .45;
    add(new THREE.TorusGeometry(.07, .022, 8, 16), plush, 0, RB * .97, .2, head);
    this.tail = new THREE.Group();
    this.tail.position.set(0, 0, -RB * .9);
    head.add(this.tail);
    for (const s of [-1, 1]) {
      const fin = add(new THREE.ConeGeometry(.16, .42, 12), plush, 0, s * .16, -.16, this.tail);
      fin.rotation.x = s * -2.2;
      fin.scale.x = .4;
    }
    this.core = new THREE.Object3D();
    this.core.position.set(0, RB, RB * .7);
    body.add(this.core);

    // nadadeiras laterais como "braços" (batem nas animações de ataque)
    this.arms = [-1, 1].map(s => {
      const pivot = new THREE.Group();
      pivot.position.set(s * RB * .92, RB - .05, .05);
      body.add(pivot);
      const fin = add(new THREE.ConeGeometry(.16, .5, 12), plush, s * .06, -.22, 0, pivot);
      fin.rotation.set(Math.PI, 0, s * -.5);
      fin.scale.z = .4;
      const fist = add(new THREE.SphereGeometry(.07, 10, 8), plush, s * .16, -.44, 0, pivot);
      pivot.rotation.z = s * .4;
      return { pivot, fist, s };
    });
  }

  /* ---------------------------------------------------------------- ente cósmico (Entidade ATM) */
  buildEntity() {
    const { add, body, root } = this;
    const { secondary, accent } = this.char.colors;
    const robe = new THREE.MeshStandardMaterial({ color: '#2a2422', emissive: '#4a1510', emissiveIntensity: .45, roughness: .7, side: THREE.DoubleSide });
    const voidMat = new THREE.MeshStandardMaterial({ color: '#000000', roughness: 1 });
    const light = new THREE.MeshBasicMaterial({ color: hdr(accent, 2) });
    this.flashMats = [voidMat];
    this.hover = .35;

    // manto flutuante: perfil girado em volta do eixo
    const profile = [[0, 2.05], [.3, 2.0], [.42, 1.78], [.48, 1.35], [.6, .85], [.8, .38], [.98, .1]].map(([x, y]) => new THREE.Vector2(x, y));
    add(new THREE.LatheGeometry(profile, 56), robe, 0, 0, 0);
    add(new THREE.TorusGeometry(.98, .035, 8, 72), this.glowMat, 0, .1, 0).rotation.x = Math.PI / 2;
    add(new THREE.TorusGeometry(.5, .025, 8, 48), this.glowMat, 0, 1.2, 0).rotation.x = Math.PI / 2;
    this.core = new THREE.Object3D();
    this.core.position.set(0, 1.45, .45);
    body.add(this.core);
    const gem = add(new THREE.OctahedronGeometry(.13, 0), light, 0, 1.45, .47);
    gem.scale.y = 1.5;
    this.gem = gem;

    // mangas largas e mãos de luz
    this.arms = [-1, 1].map(s => {
      const pivot = new THREE.Group();
      pivot.position.set(s * .46, 1.8, 0);
      body.add(pivot);
      add(new THREE.SphereGeometry(.16, 16, 12), robe, s * .46, 1.8, 0);
      add(new THREE.ConeGeometry(.2, .6, 18, 1, true), robe, 0, -.32, 0, pivot);
      const fist = add(new THREE.SphereGeometry(.12, 16, 12), light, 0, -.7, 0, pivot);
      fist.add(glowSprite(accent, .6, 1));
      pivot.rotation.z = s * .25;
      return { pivot, fist, s };
    });

    // capuz com o vazio e três olhos
    const head = this.head = new THREE.Group();
    head.position.set(0, 2.42, 0);
    body.add(head);
    add(new THREE.SphereGeometry(R * .95, 32, 24), voidMat, 0, 0, 0, head);
    const hood = add(new THREE.SphereGeometry(R * 1.15, 40, 24, Math.PI * .78, Math.PI * 1.44, 0, Math.PI * .8), robe, 0, .04, -.02, head);
    hood.scale.set(1, 1.12, 1.05);
    add(new THREE.ConeGeometry(.22, .5, 24), robe, 0, .62, -.18, head).rotation.x = -.5;
    if (this.char.logo) {
      // o logo é o rosto, brilhando dentro do capuz
      const tex = new THREE.CanvasTexture(this.char.logo);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.userData.shared = true;
      const halo = glowSprite(secondary, 1.4, .7);
      halo.position.set(0, 0, R * .6);
      head.add(halo);
      add(new THREE.CircleGeometry(R * .78, 48), new THREE.MeshBasicMaterial({ map: tex, transparent: true, color: hdr('#ffffff', 1.25) }), 0, -.02, R * .93, head)
        .castShadow = false;
    } else {
      for (const [x, y, r] of [[-.17, -.02, .055], [.17, -.02, .055], [0, .2, .045]]) {
        const eye = add(new THREE.SphereGeometry(r, 12, 10), light, x, y, R * .9, head);
        eye.add(glowSprite(accent, .26, 1.1));
      }
    }

    // anéis de código girando em volta
    const ringTex = text => {
      const tex = canvasTexture(2048, 128, (g, w, h) => {
        g.font = 'bold 66px monospace';
        g.fillStyle = '#ffffff';
        g.textBaseline = 'middle';
        const step = g.measureText(text).width;
        for (let x = 0; x < w; x += step) g.fillText(text, x, h / 2);
      });
      return tex;
    };
    this.codeRings = [
      ['EnumCódigoTipo • SVCompras 6 • ', 1.2, 1.35, .14, accent, .8],
      ['Pedido • Cotação • NF-e • Fornecedor • ', .9, 2.55, -.25, secondary, -1.1],
    ].map(([text, radius, y, tilt, color, speed]) => {
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, .2, 72, 1, true),
        new THREE.MeshBasicMaterial({ map: ringTex(text), color: hdr(color, 1.8), transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      ring.position.y = y;
      ring.rotation.z = tilt;
      ring.userData.speed = speed;
      root.add(ring);
      return ring;
    });

    // cubinhos de dados orbitando
    for (let i = 0; i < 5; i++) {
      const cube = new THREE.Mesh(new THREE.BoxGeometry(.13, .13, .13), this.glowMat);
      root.add(cube);
      this.orbiters.push({ obj: cube, radius: 1.45, height: 1.0 + (i % 3) * .55, bob: .2, speed: .9, offset: (i / 5) * Math.PI * 2 });
    }
  }

  /* ---------------------------------------------------------------- roupas */
  buildTop(look, B) {
    const { add, mats: m } = this;
    const type = look.top.type;
    const front = .25;
    if (type === 'hoodie') {
      const hood = add(new THREE.TorusGeometry(.24, .1, 10, 26), m.top, 0, 1.9, -.14);
      hood.rotation.x = Math.PI / 2.6;
      hood.scale.set(B, 1, 1);
      const pocket = add(new THREE.BoxGeometry(.42 * B, .17, .06), new THREE.MeshStandardMaterial({ color: new THREE.Color(look.top.color).multiplyScalar(.85), roughness: .9 }), 0, 1.22, front);
      pocket.rotation.x = -.15;
      for (const s of [-1, 1]) {
        add(new THREE.CylinderGeometry(.012, .012, .3, 6), m.white, s * .07, 1.7, front + .02);
        add(new THREE.SphereGeometry(.025, 8, 6), m.dark, s * .07, 1.54, front + .02);
      }
    } else if (type === 'shirt') {
      for (const s of [-1, 1]) {
        const collar = add(new THREE.BoxGeometry(.14, .07, .03), m.white, s * .08, 1.86, .17);
        collar.rotation.set(-.4, 0, s * -.6);
      }
      for (let i = 0; i < 3; i++) add(new THREE.SphereGeometry(.016, 8, 6), m.dark, .045, 1.62 - i * .14, front + .005);
    } else if (type === 'shirtless') {
      // sem camisa: só o contorno do peitoral e do abdômen
      const line = new THREE.MeshStandardMaterial({ color: new THREE.Color(look.top.color).multiplyScalar(.82), roughness: .7 });
      add(new THREE.BoxGeometry(.012, .26, .01), line, 0, 1.36, front + .005);
      for (const s of [-1, 1]) add(new THREE.TorusGeometry(.11, .01, 6, 16, Math.PI), line, s * .12, 1.62, front + .004).rotation.z = Math.PI;
    } else if (type === 'shortShirt') {
      // camisa de botão de manga curta: gola, botões brancos e bolso
      for (const s of [-1, 1]) {
        const collar = add(new THREE.BoxGeometry(.15, .07, .04), m.top, s * .09, 1.86, .17);
        collar.rotation.set(-.5, 0, s * -.65);
      }
      for (let i = 0; i < 4; i++) add(new THREE.SphereGeometry(.018, 8, 6), m.white, 0, 1.72 - i * .14, front + .005);
      add(new THREE.BoxGeometry(.13, .14, .02), m.top, -.15 * B, 1.6, front - .005);
    } else if (type === 'jacket') {
      add(new THREE.BoxGeometry(.2 * B, .62, .04), m.inner, 0, 1.42, front - .005);
      for (const s of [-1, 1]) {
        const lapel = add(new THREE.BoxGeometry(.08, .32, .04), m.top, s * .12 * B, 1.68, front);
        lapel.rotation.set(-.15, 0, s * .35);
      }
    } else {
      // camiseta: gola e um símbolo do elemento no peito
      add(new THREE.TorusGeometry(.12, .025, 8, 20), m.top, 0, 1.87, .04).rotation.x = Math.PI / 2.3;
      const emblem = add(new THREE.CircleGeometry(.075, 24), this.glowMat, -.12 * B, 1.62, front + .005);
      emblem.castShadow = false;
    }
  }

  /* ---------------------------------------------------------------- cabelo */
  buildHair(look) {
    const { add, mats: m, head } = this;
    const style = look.hairStyle || 'short';
    const capR = style === 'buzz' ? R * 1.02 : R * 1.06;
    const depth = style === 'buzz' ? .5 : .6;
    add(new THREE.SphereGeometry(capR, 40, 24, Math.PI * .8, Math.PI * 1.4, 0, Math.PI * depth), m.hair, 0, 0, 0, head);
    add(new THREE.SphereGeometry(capR * 1.004, 40, 10, 0, Math.PI * 2, 0, Math.PI * (style === 'buzz' ? .12 : .19)), m.hair, 0, 0, 0, head);

    const onSurface = (theta, phi, r = capR) => V(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta)).multiplyScalar(r);
    if (style === 'spiky') {
      for (let i = 0; i < 11; i++) {
        const theta = rand(.05, .42) * Math.PI;
        const phi = Math.PI * (i / 11) * 2 + rand(-.1, .1);
        if (theta > .2 * Math.PI && Math.abs(phi - Math.PI / 2) < .45) continue; // não cobrir o rosto
        const p = onSurface(theta, phi);
        const spike = add(new THREE.ConeGeometry(.1, .34, 6), m.hair, p.x, p.y, p.z, head);
        spike.quaternion.setFromUnitVectors(UP, p.clone().normalize().add(V(0, .4, -.2)).normalize());
      }
    } else if (style === 'curly') {
      for (let i = 0; i < 26; i++) {
        const theta = rand(.02, .5) * Math.PI;
        const phi = rand(0, Math.PI * 2);
        if (theta > .16 * Math.PI && Math.abs(phi - Math.PI / 2) < .5) continue;
        const p = onSurface(theta, phi, capR * .98);
        add(new THREE.SphereGeometry(rand(.09, .13), 12, 10), m.hair, p.x, p.y, p.z, head);
      }
    } else if (style === 'swept') {
      const quiff = add(new THREE.SphereGeometry(R * .6, 24, 16), m.hair, 0, R * .78, R * .2, head);
      quiff.scale.set(1.45, .5, 1.1);
      quiff.rotation.x = -.35;
    } else if (style === 'short') {
      const fringe = add(new THREE.SphereGeometry(R * .55, 24, 16), m.hair, 0, R * .74, R * .42, head);
      fringe.scale.set(1.5, .38, .7);
    }
  }

  /* ---------------------------------------------------------------- acessórios */
  extra_headset() {
    const { add, mats: m } = this;
    const band = add(new THREE.TorusGeometry(.25, .035, 8, 28, Math.PI), m.dark, 0, 1.95, 0);
    band.rotation.x = -Math.PI / 2;
    for (const s of [-1, 1]) {
      const cup = add(new THREE.CylinderGeometry(.15, .15, .12, 24), m.dark, s * .25, 1.95, .02);
      cup.rotation.z = Math.PI / 2;
      add(new THREE.TorusGeometry(.12, .022, 8, 24), new THREE.MeshStandardMaterial({ color: '#2f7bff', emissive: '#2f7bff', emissiveIntensity: 2 }), s * .32, 1.95, .02)
        .rotation.y = Math.PI / 2;
    }
  }

  extra_backpack(look, B) {
    const { add } = this;
    const bagMat = new THREE.MeshStandardMaterial({ color: '#2b2a30', roughness: .8 });
    add(new THREE.BoxGeometry(.5 * B, .6, .24), bagMat, 0, 1.46, -.34);
    add(new THREE.BoxGeometry(.36 * B, .24, .08), bagMat, 0, 1.3, -.49);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(.06, .5, .04), bagMat, s * .17 * B, 1.52, .25);
      add(new THREE.BoxGeometry(.06, .04, .55), bagMat, s * .17 * B, 1.8, 0);
    }
  }

  extra_lanyard() {
    const { add } = this;
    const strap = new THREE.CatmullRomCurve3([V(-.13, 1.9, .14), V(-.05, 1.6, .27), V(0, 1.42, .28), V(.05, 1.6, .27), V(.13, 1.9, .14)]);
    add(new THREE.TubeGeometry(strap, 24, .014, 6, false), new THREE.MeshStandardMaterial({ color: '#2f6bff', roughness: .6 }), 0, 0, 0);
    const tex = canvasTexture(128, 180, (g, w, h) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#2f6bff'; g.fillRect(0, 0, w, 40);
      g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center';
      g.fillText('STAFF', w / 2, 28);
      g.fillStyle = '#c9c9d4'; g.fillRect(34, 56, 60, 70);
      g.fillStyle = '#222'; g.font = 'bold 20px sans-serif';
      g.fillText(this.char.name.toUpperCase(), w / 2, 160);
    });
    const badge = add(new THREE.PlaneGeometry(.16, .22), new THREE.MeshStandardMaterial({ map: tex, roughness: .4 }), 0, 1.3, .285);
    this.badge = badge;
  }

  extra_chain() { // correntinha de prata
    const silver = new THREE.MeshStandardMaterial({ color: '#e8edf2', metalness: 1, roughness: .18, emissive: '#8a939c', emissiveIntensity: .25 });
    const path = new THREE.CatmullRomCurve3([V(-.17, 1.9, .1), V(-.14, 1.74, .25), V(0, 1.6, .31), V(.14, 1.74, .25), V(.17, 1.9, .1)]);
    const links = 22;
    for (let i = 0; i <= links; i++) {
      const p = path.getPointAt(i / links);
      this.add(new THREE.TorusGeometry(.019, .007, 6, 10), silver, p.x, p.y, p.z).rotation.set(0, i % 2 ? Math.PI / 2 : 0, i);
    }
  }

  extra_powerCord(look, B) { // cabo de força enrolado na cintura, com o plugue pendurado
    const rubber = new THREE.MeshStandardMaterial({ color: '#17181c', roughness: .55 });
    const brass = new THREE.MeshStandardMaterial({ color: '#ffcf6b', metalness: .9, roughness: .25 });
    for (let i = 0; i < 3; i++) {
      const loop = this.add(new THREE.TorusGeometry(.17 + i * .012, .022, 8, 26), rubber, .3 * B, .98 - i * .02, .06 + i * .035);
      loop.scale.y = 1.25; loop.rotation.set(0, .9, i * .12);
    }
    this.add(new THREE.BoxGeometry(.09, .13, .07), rubber, .34 * B, .7, .16);
    for (const s of [-1, 1]) this.add(new THREE.CylinderGeometry(.011, .011, .07, 8), brass, .34 * B + s * .022, .61, .16);
  }

  extra_tie() {
    const { add } = this;
    const tieMat = new THREE.MeshStandardMaterial({ color: this.char.look.tie || '#ff2f9a', emissive: this.char.look.tie || '#ff2f9a', emissiveIntensity: .25, roughness: .4 });
    add(new THREE.BoxGeometry(.08, .07, .05), tieMat, 0, 1.84, .23);
    const tie = this.tie = new THREE.Group();
    tie.position.set(0, 1.81, .25);
    this.body.add(tie);
    const blade = add(new THREE.CylinderGeometry(.045, .085, .44, 4), tieMat, 0, -.24, 0, tie);
    blade.rotation.y = Math.PI / 4;
    blade.scale.z = .3;
    const tip = add(new THREE.ConeGeometry(.085, .1, 4), tieMat, 0, -.51, 0, tie);
    tip.rotation.set(Math.PI, Math.PI / 4, 0);
    tip.scale.z = .3;
  }

  /* Camisa do Vasco: faixa diagonal branca e a cruz de malta vermelha. */
  extra_vasco(look, B) {
    const { add } = this;
    const sash = new THREE.Group();
    sash.position.set(0, 1.45, 0);
    sash.scale.set(B * 1.03, 1, .77);
    this.body.add(sash);
    const tilt = new THREE.Group();
    tilt.rotation.z = .62;
    sash.add(tilt);
    add(new THREE.TorusGeometry(.345, .045, 8, 40), new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: .5 }), 0, 0, 0, tilt).rotation.x = Math.PI / 2;
    const tex = canvasTexture(128, 128, (g, w) => {
      const c = w / 2, r = w * .46, n = w * .1;
      g.fillStyle = '#e3141b';
      // cruz pátea: quatro braços que alargam nas pontas
      for (let i = 0; i < 4; i++) {
        g.save(); g.translate(c, c); g.rotate(i * Math.PI / 2);
        g.beginPath(); g.moveTo(-n, 0); g.lineTo(-r * .55, -r); g.lineTo(r * .55, -r); g.lineTo(n, 0); g.closePath(); g.fill();
        g.restore();
      }
      g.fillStyle = '#ffffff';
      g.fillRect(c - n * .5, c - r * .7, n, r * 1.4);
      g.fillRect(c - r * .7, c - n * .5, r * 1.4, n);
    });
    add(new THREE.PlaneGeometry(.2, .2), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: .5 }), .1 * B, 1.3, .262);
  }

  /* Dobok de taekwondo: faixa amarela com nó e as duas pontas soltas. */
  extra_dobok(look, B) {
    const { add } = this;
    const belt = new THREE.MeshStandardMaterial({ color: look.belt || '#ffd23a', roughness: .7, emissive: look.belt || '#5a4300', emissiveIntensity: .15 });
    const ring = add(new THREE.TorusGeometry(.33 * B, .045, 8, 32), belt, 0, 1.13, 0);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(1, .78, 1);
    add(new THREE.BoxGeometry(.14, .1, .07), belt, 0, 1.13, .27);
    for (const s of [-1, 1]) {
      const end = add(new THREE.BoxGeometry(.07, .34, .03), belt, s * .07, .95, .28);
      end.rotation.z = s * .18;
    }
  }

  /* Camisa dos Tritons: estampa de ondas, gola dourada e azul e o tridente no peito. */
  extra_tritons() {
    const { add } = this;
    const waves = canvasTexture(256, 256, (g, w, h) => {
      g.fillStyle = '#1d2420'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(120,150,130,.45)'; g.lineWidth = 3;
      for (let y = 10; y < h; y += 22) {
        g.beginPath();
        for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x / 18 + y) * 6);
        g.stroke();
      }
    });
    waves.wrapS = waves.wrapT = THREE.RepeatWrapping;
    waves.repeat.set(2, 2);
    this.mats.top.map = waves;
    this.mats.top.color.set('#ffffff');
    this.mats.top.needsUpdate = true;
    add(new THREE.TorusGeometry(.14, .025, 8, 24), new THREE.MeshStandardMaterial({ color: '#e8b36a', metalness: .4, roughness: .4 }), 0, 1.88, .03).rotation.x = Math.PI / 2;
    add(new THREE.TorusGeometry(.16, .015, 8, 24), new THREE.MeshStandardMaterial({ color: '#2f8cff', roughness: .5 }), 0, 1.86, .03).rotation.x = Math.PI / 2;
    const logo = canvasTexture(128, 128, (g, w) => {
      g.font = '96px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('🔱', w / 2, w / 2 + 6);
    });
    add(new THREE.PlaneGeometry(.17, .17), new THREE.MeshStandardMaterial({ map: logo, transparent: true, roughness: .5 }), .12, 1.55, .262);
  }

  /* Drone da Phoenix voando em volta da cabeça. */
  extra_drone() {
    const drone = makeDrone(this.char.colors.secondary);
    drone.scale.setScalar(.8);
    this.root.add(drone);
    this.drone = drone;
    this.orbiters.push({ obj: drone, radius: .95, height: 3.05, bob: .12, speed: .8, offset: 0 });
  }

  extra_headband() {
    const { add, head } = this;
    const cloth = new THREE.MeshStandardMaterial({ color: '#2f86ff', emissive: '#2f86ff', emissiveIntensity: .35, roughness: .7 });
    const band = add(new THREE.TorusGeometry(R * 1.07, .045, 8, 48), cloth, 0, R * .42, 0, head);
    band.rotation.x = Math.PI / 2;
    band.scale.set(1, 1, 1.6);
    this.tails = [-1, 1].map(s => {
      const pivot = new THREE.Group();
      pivot.position.set(s * .06, R * .42, -R * 1.02);
      head.add(pivot);
      add(new THREE.BoxGeometry(.09, .5, .015), cloth, 0, -.25, 0, pivot);
      pivot.rotation.z = s * .3;
      return pivot;
    });
  }

  extra_hoodUp() {
    const { add, mats: m, head } = this;
    const hood = add(new THREE.SphereGeometry(R * 1.16, 40, 24, Math.PI * .8, Math.PI * 1.4, 0, Math.PI * .82), m.top, 0, .02, -.02, head);
    hood.scale.set(1.04, 1.08, 1.04);
    // borda do capuz emoldurando o rosto
    add(new THREE.TorusGeometry(R * .8, .07, 10, 40), m.top, 0, .02, R * .64, head);
  }

  extra_crown() {
    const crown = this.crown = makeCrown(this.char.look.dog ? .9 : 1.1);
    crown.position.set(0, R * 1.25, 0);
    crown.rotation.x = -.12;
    this.head.add(crown);
  }

  extra_controller() {
    const arm = this.arms[this.side === 0 ? 0 : 1];
    const pad = new THREE.Group();
    pad.position.set(0, -.8, .1);
    arm.pivot.add(pad);
    const black = new THREE.MeshStandardMaterial({ color: '#141418', roughness: .4 });
    this.add(new THREE.BoxGeometry(.36, .09, .18), black, 0, 0, 0, pad);
    for (const s of [-1, 1]) this.add(new THREE.CapsuleGeometry(.06, .12, 6, 10), black, s * .16, -.02, -.06, pad).rotation.x = Math.PI / 2.4;
    ['#ff4d6d', '#4dd2ff', '#7dff6d', '#ffd24a'].forEach((c, i) => {
      const b = this.add(new THREE.SphereGeometry(.022, 8, 6), new THREE.MeshBasicMaterial({ color: hdr(c, 2) }), .08 + (i % 2) * .04, .05, -.02 + Math.floor(i / 2) * .04, pad);
      b.castShadow = false;
    });
  }

  extra_books() {
    const colors = ['#e8203f', '#2f6bff', '#2fbf71'];
    colors.forEach((c, i) => {
      const tex = canvasTexture(128, 96, (g, w, h) => {
        g.fillStyle = c; g.fillRect(0, 0, w, h);
        g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center';
        g.fillText(['ENEM', 'FUVEST', 'UNICAMP'][i], w / 2, 58);
      });
      const book = new THREE.Mesh(new THREE.BoxGeometry(.32, .07, .24), [
        ...Array(2).fill(new THREE.MeshStandardMaterial({ color: '#f4f0e6' })),
        new THREE.MeshStandardMaterial({ map: tex }), new THREE.MeshStandardMaterial({ color: c }),
        ...Array(2).fill(new THREE.MeshStandardMaterial({ color: c })),
      ]);
      this.root.add(book);
      this.orbiters.push({ obj: book, radius: 1.25, height: 1.3 + i * .4, bob: .12, speed: .7, offset: (i / 3) * Math.PI * 2 });
    });
  }

  extra_cape() {
    const velvet = new THREE.MeshStandardMaterial({ color: '#b3122e', roughness: .6, side: THREE.DoubleSide, emissive: '#3a0010', emissiveIntensity: .4 });
    const cape = new THREE.Mesh(new THREE.CylinderGeometry(.5, .62, 1.05, 24, 1, true, -Math.PI * .55, Math.PI * 1.1), velvet);
    cape.rotation.x = Math.PI / 2;
    cape.position.set(0, .9, -.05);
    cape.castShadow = true;
    this.body.add(cape);
    // gola de arminho
    const ermine = new THREE.Mesh(new THREE.TorusGeometry(.36, .09, 10, 32), new THREE.MeshStandardMaterial({ color: '#fbf8f2', roughness: 1 }));
    ermine.position.set(0, 1.12, .42);
    ermine.rotation.x = Math.PI / 2.4;
    this.body.add(ermine);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(.025, 6, 6), new THREE.MeshBasicMaterial({ color: '#111' }));
      dot.position.set(Math.cos(a) * .36, 1.12 + Math.sin(a) * .1, .42 + Math.sin(a) * .3);
      this.body.add(dot);
    }
  }

  extra_skate() {
    const deck = this.skate = new THREE.Group();
    deck.position.y = .1;
    const wood = new THREE.MeshStandardMaterial({ color: '#c8873f', roughness: .6 });
    const grip = new THREE.MeshStandardMaterial({ color: '#1b1b1f', roughness: 1 });
    const metal = new THREE.MeshStandardMaterial({ color: '#b9bcc4', metalness: .9, roughness: .3 });
    const wheel = new THREE.MeshStandardMaterial({ color: '#ffb347', roughness: .4, emissive: '#ff7a1a', emissiveIntensity: .3 });
    const board = new THREE.Mesh(new THREE.CapsuleGeometry(.24, .9, 6, 16), wood);
    board.rotation.x = Math.PI / 2;
    board.scale.set(1, 1, .14);
    deck.add(board);
    const top = new THREE.Mesh(new THREE.BoxGeometry(.44, .012, 1.1), grip);
    top.position.y = .035;
    deck.add(top);
    for (const z of [-.42, .42]) {
      const truck = new THREE.Mesh(new THREE.BoxGeometry(.4, .05, .08), metal);
      truck.position.set(0, -.07, z);
      deck.add(truck);
      for (const x of [-.2, .2]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(.065, .065, .06, 16), wheel);
        w.rotation.z = Math.PI / 2;
        w.position.set(x, -.1, z);
        deck.add(w);
      }
    }
    deck.traverse(o => { o.castShadow = true; });
    this.root.add(deck);
    this.lift = .12; // em pé em cima do skate
  }

  extra_phone() {
    // celular vermelho na mão de selfie
    const arm = this.arms[this.side === 0 ? 0 : 1];
    const phone = makePhone({ w: .16, h: .32, color: this.char.colors.accent });
    phone.position.set(0, -.8, .06);
    phone.rotation.set(-.3, Math.PI, 0);
    arm.pivot.add(phone);
  }

  extra_phones() {
    for (let i = 0; i < 3; i++) {
      const phone = makePhone({ w: .22, h: .44, screen: galaxyScreen, color: i === 1 ? '#c9ccd6' : '#16181f' });
      this.root.add(phone);
      this.orbiters.push({ obj: phone, radius: 1.2, height: 1.4 + i * .38, bob: .1, speed: .8, offset: (i / 3) * Math.PI * 2, face: true });
    }
  }

  extra_codeScreens() {
    const lines = ['if (bug) {', '  deploy();', '}', 'git push -f', 'npm run boom', 'SELECT *', 'await cafe()'];
    for (let i = 0; i < 3; i++) {
      const tex = canvasTexture(256, 160, (g, w, h) => {
        g.fillStyle = 'rgba(10,20,30,.55)'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#74f0c4'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
        g.font = 'bold 22px monospace';
        for (let l = 0; l < 5; l++) {
          g.fillStyle = l % 2 ? '#74f0c4' : '#b18cff';
          g.fillText(lines[(i * 2 + l) % lines.length], 14, 34 + l * 27);
        }
      });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(.55, .34), new THREE.MeshBasicMaterial({
        map: tex, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, color: hdr('#ffffff', 1.4),
      }));
      this.root.add(screen);
      this.orbiters.push({ obj: screen, radius: 1.15, height: 1.5 + i * .45, speed: .6, offset: (i / 3) * Math.PI * 2, face: true });
    }
  }

  extra_waterOrbs() {
    for (let i = 0; i < 4; i++) {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(.11, 18, 12), new THREE.MeshStandardMaterial({
        color: '#7fdcff', emissive: '#1aa0ff', emissiveIntensity: 1.6, transparent: true, opacity: .85, roughness: .1,
      }));
      this.root.add(orb);
      this.orbiters.push({ obj: orb, radius: .95, height: 1.2, bob: .5, speed: 1.3, offset: (i / 4) * Math.PI * 2 });
    }
  }

  extra_briefcase() {
    const arm = this.arms[this.side === 0 ? 0 : 1];
    const leather = new THREE.MeshStandardMaterial({ color: '#4a2c17', roughness: .55 });
    this.add(new THREE.BoxGeometry(.12, .34, .46), leather, 0, -.92, 0, arm.pivot);
    this.add(new THREE.TorusGeometry(.06, .018, 6, 14, Math.PI), leather, 0, -.74, 0, arm.pivot).rotation.y = Math.PI / 2;
    this.add(new THREE.BoxGeometry(.13, .04, .08), new THREE.MeshStandardMaterial({ color: '#d8b25a', metalness: .9, roughness: .3 }), 0, -.8, .12, arm.pivot);
  }

  /* ---------------------------------------------------------------- posições */
  worldOf(obj) { return obj.getWorldPosition(V()); }
  chest() { return this.worldOf(this.core); }
  headPos() { return this.worldOf(this.head); }
  hand(i = 0) { return this.worldOf(this.arms[i].fist); }
  feet() { return this.root.position.clone(); }
  punchArm() { return this.arms[this.side === 0 ? 1 : 0]; }

  update(t, dt) {
    if (this.dead) return;
    const p = this.phase + t;
    if (this.light.userData.owner === this || !this.light.userData.owner) {
      this.light.userData.owner = this;
      this.light.position.set(this.root.position.x, this.root.position.y + 1.6, this.root.position.z + 1);
    }
    // velocidade no chão: decide a corrida das pernas e a inclinação
    const pos = this.root.position;
    if (!this.lastPos) this.lastPos = pos.clone();
    if (dt > 1e-4) {
      const spd = Math.hypot(pos.x - this.lastPos.x, pos.z - this.lastPos.z) / dt;
      this.speed = damp(this.speed || 0, Math.min(spd, 14), 12, dt);
    }
    this.lastPos.copy(pos);
    const run = Math.min(1, (this.speed || 0) / 5);
    this.runPhase = (this.runPhase || 0) + dt * (5 + (this.speed || 0) * 1.4);
    this.body.position.y = this.hop
      ? Math.abs(Math.sin(p * 3.2)) * .24 // pelúcia andando aos pulinhos
      : (this.hover || 0) + (this.lift || 0) + Math.sin(p * 2.2) * (this.hover ? .12 : .04);
    if (this.hop) this.head.scale.set(1, .94 + Math.abs(Math.cos(p * 3.2)) * .08, 1);
    if (this.skate && !this.posing) this.skate.rotation.z = Math.sin(p * 1.6) * .04;
    if (this.codeRings) for (const ring of this.codeRings) ring.rotation.y += dt * ring.userData.speed;
    if (this.gem) this.gem.rotation.y += dt * 2;
    // molas: a cabeça e o tronco chegam depois do resto do corpo
    const sdt = Math.min(dt, 1 / 30);
    const recoil = spring(this.recoil, 0, 150, 11, sdt);
    const twist = spring(this.twist, this.twistTo, 210, 19, sdt);
    const sway = Math.sin(p * 1.1);
    this.head.rotation.x = THREE.MathUtils.clamp(-recoil * .5 + Math.sin(p * 2.2 - .7) * .022 - run * .16, -.7, .7);
    this.head.rotation.y = Math.sin(p * .7) * .14 - twist * .55; // os olhos ficam no adversário
    this.head.rotation.z = sway * .035;
    // pose da postura (vai mudando aos poucos)
    const sk = this.stanceType;
    this.stLean = damp(this.stLean || 0, sk === 'atk' ? .13 : sk === 'def' ? -.05 : 0, 6, dt);
    this.stTurn = damp(this.stTurn || 0, sk === 'ref' ? (this.side ? -.42 : .42) : 0, 6, dt);
    this.body.rotation.y = twist + sway * .025 + this.stTurn;
    if (this.stanceRing && sk === 'ref') this.stanceRing.rotation.z += dt * 1.6;
    else if (this.stanceRing) this.stanceRing.rotation.z += dt * .25;
    if (this.legs?.[0].knee && !this.glitchy && !this.posing) this.body.position.x = damp(this.body.position.x, sway * .035 * (1 - run), 8, dt);
    if (this.legs) {
      this.legs.forEach((l, i) => {
        const ph = this.runPhase + i * Math.PI;
        const air = THREE.MathUtils.clamp((pos.y - this.home.y) * .9, 0, 1); // no ar as pernas recolhem
        const squat = THREE.MathUtils.clamp((1 - this.body.scale.y / this.baseScale.y) * 2.4, 0, .9);
        const stride = Math.sin(ph) * .95 * run - air * (i ? .75 : .2) - squat * .55;
        l.pivot.rotation.x = damp(l.pivot.rotation.x, stride, 18, dt);
        if (!l.knee) return;
        // o peso passa de uma perna para a outra quando está parado
        const rest = .05 + Math.max(0, l.s * sway) * .16;
        const bend = run * (.35 + Math.max(0, Math.cos(ph)) * 1.25) + air * (i ? 1.2 : .55) + squat * 1.1 + rest * (1 - run);
        l.knee.rotation.x = damp(l.knee.rotation.x, bend, 20, dt);
        l.pivot.rotation.z = damp(l.pivot.rotation.z, l.s * (.05 + (1 - run) * .03), 10, dt);
      });
    }
    if (!this.hop && !this.hover) this.body.rotation.x = damp(this.body.rotation.x, run * .28 - recoil * .3 + (this.stLean || 0) * (1 - run), 14, dt);
    if (this.torso) this.torso.scale.y = 1 + Math.sin(p * 2.2) * .03; // respiração
    if (!this.posing) {
      for (const a of this.arms) {
        const swing = -Math.sin(this.runPhase + (a.s > 0 ? 0 : Math.PI)) * .9 * run;
        // guarda solta: o braço do golpe um pouco à frente, pronto pra briga
        const guard = a.elbow ? (a === this.punchArm() ? -.34 : -.16) * (1 - run) : 0;
        // Ataque: punhos erguidos · Defesa: braços cruzados · Reflexão: um braço aberto
        const front = a === this.punchArm();
        const sx = sk === 'atk' ? -.6 : sk === 'def' ? -1.2 : sk === 'ref' && front ? -.9 : 0;
        const sz = sk === 'def' ? -a.s * .62 : sk === 'ref' && front ? a.s * .55 : 0;
        a.pivot.rotation.x = damp(a.pivot.rotation.x, guard + sx * (1 - run) + Math.sin(p * 2.2 + a.s) * .09 + swing + recoil * .35, 16, dt);
        a.pivot.rotation.z = damp(a.pivot.rotation.z, a.s * (.16 + Math.sin(p * 2.2 - .5) * .045 + Math.abs(recoil) * .25) + sz * (1 - run), 14, dt);
      }
    }
    // cotovelo: dobra sozinho conforme a pose do ombro (armado = dobrado,
    // soco = esticado), então todo golpe antigo ganha o movimento de graça
    for (const a of this.arms) {
      if (!a.elbow) continue;
      const x = a.pivot.rotation.x;
      const bend = this.posing
        ? (x > -.5 ? THREE.MathUtils.lerp(.55, 1.95, THREE.MathUtils.clamp((x + .5) / .9, 0, 1)) : x > -1.9 ? THREE.MathUtils.lerp(.04, .55, (x + 1.9) / 1.4) : .3)
        : THREE.MathUtils.lerp(.5 + Math.sin(p * 2.2 + a.s) * .06, 1.45, run);
      a.elbow.rotation.x = damp(a.elbow.rotation.x, -bend, this.posing ? 34 : 14, dt);
    }
    this.updateHero(t, p, dt);
    this.updateBug(t, dt);
    this.updateOnyx(t, dt);
    this.updateFury(t, dt);
    if (this.glitchy && !this.posing) {
      // falhas de imagem rápidas, de vez em quando
      this.glitchT = (this.glitchT ?? 1) - dt;
      if (this.glitchT <= 0) { this.glitchT = rand(.5, 1.8); this.glitchFor = .09; this.glitchX = rand(-.14, .14); }
      if (this.glitchFor > 0) { this.glitchFor -= dt; this.body.position.x = this.glitchX; } else this.body.position.x = 0;
    }
    this.updateEmote(dt);
    if (this.tie) this.tie.rotation.z = Math.sin(p * 2.4) * .12;
    if (this.tail) this.tail.rotation[this.hop ? 'y' : 'z'] = Math.sin(p * 9) * .5;
    if (this.ears) this.ears.forEach((ear, i) => { ear.rotation.x = Math.sin(p * 3 + i) * .12; });
    if (this.crown) this.crown.rotation.y += dt * .6;
    if (this.tails) this.tails.forEach((tail, i) => { tail.rotation.x = .5 + Math.sin(p * 6 + i) * .25; });
    this.drone?.userData.spin(t);
    for (const o of this.orbiters) {
      const a = t * o.speed + o.offset;
      o.obj.position.set(Math.cos(a) * o.radius, o.height + Math.sin(t * 2 + o.offset) * (o.bob ?? .08), Math.sin(a) * o.radius);
      if (o.face) o.obj.lookAt(this.arena.camera.position);
    }
    // aura subindo
    if (Math.random() < dt * 9) {
      const ang = rand(0, Math.PI * 2), r = rand(.4, .8);
      this.arena.particles.emit({
        pos: this.root.position.clone().add(V(Math.cos(ang) * r, rand(0, .3), Math.sin(ang) * r)),
        vel: V(0, rand(.6, 1.4), 0), color: this.char.colors.secondary, intensity: 1.1,
        size: rand(.05, .12), life: rand(.8, 1.6),
      });
    }
    if (this.burning && Math.random() < dt * 40) {
      this.arena.particles.emit({
        pos: this.root.position.clone().add(V(rand(-.4, .4), rand(.3, 2.4), rand(-.3, .3))),
        vel: V(rand(-.2, .2), rand(1, 2.2), 0), color: '#ffe9a0', color2: '#ff2a00',
        intensity: 2.2, size: rand(.15, .3), life: rand(.35, .65), grow: -.4,
      });
      if (Math.random() < .25) this.arena.smoke.emit({ pos: this.root.position.clone().add(V(rand(-.3, .3), rand(1.5, 2.6), 0)), vel: V(0, .6, 0), color: '#2a2424', size: .6, life: 1.4, alpha: .35 });
    }
    if (this.poisoned && Math.random() < dt * 14) {
      this.arena.particles.emit({ pos: this.root.position.clone().add(V(rand(-.5, .5), rand(.4, 2.2), rand(-.3, .4))), vel: V(rand(-.1, .1), rand(.5, 1.1), 0), color: '#c8ff6a', color2: '#4fae2c', intensity: 1.3, size: rand(.08, .2), life: rand(.5, 1), kind: 2 });
    }
    if (this.stars) {
      this.stars.rotation.y += dt * 4;
      this.stars.position.copy(this.head.position).add(V(0, .8, 0));
    }
    if (this.shield) {
      this.shield.scale.set(this.shieldScale, this.shieldScale * 1.3, this.shieldScale).multiplyScalar(1 + Math.sin(t * 4) * .02);
      this.shield.material.uniforms.uTime.value = t;
    }
    this.hitFlash = Math.max(0, this.hitFlash - dt * 4);
    for (const mm of this.flashMats) mm.emissive.setRGB(this.hitFlash * 1.1, this.hitFlash * .75, this.hitFlash * .75);
  }

  /* ---------------------------------------------------------------- animações */
  /* Materializa de baixo para cima, com borda brilhante e faíscas subindo. */
  async spawn() {
    this.setDissolve(1, 1);
    this.fx.uEdge.value.set(this.char.colors.secondary);
    const ps = this.arena.particles;
    await tween(1000, (k, t) => {
      this.setDissolve(1 - t, 1);
      this.root.rotation.y = this.facing + (1 - k) * Math.PI * 1.5;
      this.squash(.85 + k * .15);
      const y = t * 2.6;
      for (let n = 0; n < 4; n++) {
        const a = rand(0, Math.PI * 2), r = rand(.3, .6);
        ps.emit({ pos: this.root.position.clone().add(V(Math.cos(a) * r, y, Math.sin(a) * r)), vel: V(Math.cos(a) * .6, rand(.5, 1.5), Math.sin(a) * .6), color: '#ffffff', color2: this.char.colors.secondary, intensity: 2.6, size: rand(.06, .14), life: rand(.4, .8), kind: n === 0 ? 1 : 0, spin: 4 });
      }
    }, ease.outCubic);
    this.setDissolve(0, 1);
    // pequeno quique ao terminar de se formar
    await tween(260, (k, t) => this.squash(1 + Math.sin(t * Math.PI) * .08), ease.outQuad);
    this.squash(1);
  }

  /* Volta pro banco: some de cima para baixo com faíscas subindo. */
  async recall() {
    this.posing = true;
    this.fx.uEdge.value.set(this.char.colors.secondary);
    const ps = this.arena.particles;
    await tween(650, (k, t) => {
      this.setDissolve(k, 1);
      this.light.intensity = 1.3 * (1 - k);
      for (let n = 0; n < 3; n++) {
        const a = rand(0, Math.PI * 2), r = rand(.3, .6);
        ps.emit({ pos: this.root.position.clone().add(V(Math.cos(a) * r, (1 - t) * 2.6, Math.sin(a) * r)), vel: V(0, rand(1.5, 3), 0), color: '#ffffff', color2: this.char.colors.secondary, intensity: 2.4, size: rand(.06, .14), life: .6 });
      }
    }, ease.inQuad);
    this.remove();
  }

  async castStart(color = this.char.colors.secondary, { rise = .35, ms = 450, swirl = 70 } = {}) {
    this.posing = true;
    const from = this.arms.map(a => a.pivot.rotation.x);
    const chargeColor = new THREE.Color(color);
    const ps = this.arena.particles;
    // anel no chão que se fecha em volta do lançador
    this.arena.implode(this.feet(), color, 3.2, ms);
    const rate = swirl / (ms / 1000);
    let spawnAcc = 0, last = 0;
    await tween(ms, (k, t) => {
      this.arms.forEach((a, i) => { a.pivot.rotation.x = THREE.MathUtils.lerp(from[i], -2.7, k); });
      this.root.position.y = this.home.y + k * rise;
      this.glowMat.emissiveIntensity = 1.5 + k * 3;
      this.squash(1 + Math.sin(t * Math.PI) * .05);
      // energia girando em espiral até as mãos
      const center = this.hand(0).lerp(this.hand(1), .5).add(V(0, .35, 0));
      spawnAcc += (t - last) * (ms / 1000) * rate; last = t;
      for (; spawnAcc >= 1; spawnAcc--) {
        const a = rand(0, Math.PI * 2), r = rand(1.1, 2.2) * (1 - t * .5);
        const off = V(Math.cos(a) * r, rand(-1, 1.2), Math.sin(a) * r);
        const inward = off.clone().multiplyScalar(-2.4);
        const tangent = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(r * 3);
        ps.emit({
          pos: center.clone().add(off), vel: inward.add(tangent), color: '#ffffff', color2: chargeColor,
          intensity: 2.6, size: rand(.06, .15), life: rand(.3, .45), drag: 1.5, kind: Math.random() < .2 ? 1 : 0, spin: 5,
        });
      }
    }, ease.outCubic);
    // carga completa: clarão nas mãos
    const center = this.hand(0).lerp(this.hand(1), .5).add(V(0, .35, 0));
    ps.emit({ pos: center, color: '#ffffff', color2: chargeColor, intensity: 3, size: 1.4, life: .25, kind: 1, spin: 6 });
    ps.emit({ pos: center, color: chargeColor, intensity: 2, size: 1.2, life: .3, kind: 2, grow: 1.5 });
    this.castRise = rise;
  }

  async castEnd() {
    const from = this.arms.map(a => a.pivot.rotation.x);
    const rise = this.castRise ?? .35;
    const y0 = this.root.position.y;
    await tween(350, k => {
      this.arms.forEach((a, i) => { a.pivot.rotation.x = THREE.MathUtils.lerp(from[i], 0, k); });
      this.root.position.y = THREE.MathUtils.lerp(y0, this.home.y, k);
      this.glowMat.emissiveIntensity = 4.5 - k * 3;
    });
    this.castRise = 0;
    this.posing = false;
  }

  /* Corre até o alvo e bate `hits` vezes (alternando os braços). */
  async lunge(target, onImpact, hits = 1) {
    this.posing = true;
    const dir = target.root.position.clone().sub(this.home).setY(0).normalize();
    const face = Math.atan2(dir.x, dir.z);
    const to = target.root.position.clone().sub(dir.clone().multiplyScalar(1.3));
    const main = this.punchArm();
    // antecipação: agacha e recua um pouco antes do bote
    const crouch = this.home.clone().sub(dir.clone().multiplyScalar(.42));
    this.twistTo = main.s * -.75; // o quadril arma antes do braço
    await tween(190, k => {
      this.root.position.lerpVectors(this.home, crouch, k);
      this.root.rotation.y = THREE.MathUtils.lerp(this.facing, face, k);
      this.squash(1 - k * .18);
      main.pivot.rotation.x = k * .75;
    }, ease.outQuad);
    sfx('whoosh');
    await tween(230, (k, t) => {
      this.root.position.lerpVectors(crouch, to, k);
      this.root.position.y += Math.sin(k * Math.PI) * .5;
      this.squash(.84 + Math.sin(t * Math.PI) * .34); // estica no meio do salto
      main.pivot.rotation.x = .75 - k * .35;
      if (Math.random() < .7) this.arena.particles.emit({ pos: this.root.position.clone().add(V(rand(-.3, .3), rand(.3, 1.8), 0)), vel: dir.clone().multiplyScalar(-2), color: this.char.colors.secondary, intensity: 1.4, size: rand(.06, .12), life: .3 });
    }, ease.inQuad);
    this.squash(.9);
    for (let i = 0; i < hits; i++) {
      const arm = i % 2 ? this.arms.find(a => a !== main) : main;
      const x0 = arm.pivot.rotation.x, z0 = arm.pivot.rotation.z;
      const base = this.root.position.clone();
      this.twistTo = arm.s * .7; // o tronco gira junto com o soco
      await tween(85, k => {
        arm.pivot.rotation.x = THREE.MathUtils.lerp(x0, -1.75, k);
        arm.pivot.rotation.z = THREE.MathUtils.lerp(z0, -arm.s * .12, k);
        this.root.position.copy(base).addScaledVector(dir, k * .14);
      }, ease.inQuad);
      onImpact?.(i);
      // acompanha o golpe antes de recolher
      await tween(i === hits - 1 ? 170 : 105, (k, t) => {
        arm.pivot.rotation.x = -1.75 + Math.sin(t * Math.PI * .5) * 1.35;
        this.root.position.copy(base).addScaledVector(dir, (1 - k) * .14);
        this.squash(.9 + k * .1);
      }, ease.outQuad);
    }
    this.twistTo = 0;
    await wait(80);
    const back = this.root.position.clone();
    // volta num salto curto pra trás e assenta
    this.posing = false;
    await tween(430, (k, t) => {
      this.root.position.lerpVectors(back, this.home, k);
      this.root.position.y = this.home.y + Math.sin(t * Math.PI) * .32;
      this.root.rotation.y = THREE.MathUtils.lerp(face, this.facing, k);
    }, ease.inOut);
    this.arena.dust(this.feet(), 8, .5);
    tween(220, (k, t) => { if (!this.dead) this.squash(1 - Math.sin(t * Math.PI) * .08); }, ease.linear);
  }

  /* Reação ao dano. strength ≥ 2 arremessa o lutador para longe. */
  async hurt(strength = 1) {
    if (this.dead) return;
    this.hitFlash = 1;
    this.recoil.v += 5 + 5 * Math.min(strength, 2); // chicotada na cabeça e nos ombros
    this.twist.v += (Math.random() < .5 ? -1 : 1) * 4 * Math.min(strength, 2);
    this.squash(1 - Math.min(.3, .14 * strength));
    tween(380, k => { if (!this.dead) this.squash(1 - Math.min(.3, .14 * strength) * (1 - k)); }, ease.outBack);
    const back = this.side === 0 ? -1 : 1;
    const from = this.home.clone();
    if (strength >= 2) {
      const dist = Math.min(3, strength * .9);
      await tween(420, (k, t) => {
        this.root.position.x = from.x + back * k * dist;
        this.root.position.y = from.y + Math.sin(t * Math.PI) * 1.6;
        this.body.rotation.z = back * -t * Math.PI * 2;
      }, ease.outQuad);
      this.body.rotation.z = 0;
      this.arena.dust(this.feet(), 36, 1.1);
      this.squash(.72);
      tween(320, k => this.squash(.72 + k * .28), ease.outBack);
      this.arena.shake(.3);
      await wait(150);
      await tween(450, k => { this.root.position.x = from.x + back * (1 - k) * dist; }, ease.inOut);
      return;
    }
    await tween(110, k => {
      this.root.position.x = from.x + back * k * .45 * strength;
      this.body.rotation.z = back * -k * .25 * strength;
    }, ease.outQuad);
    await tween(420, k => {
      this.root.position.x = from.x + back * (1 - k) * .45 * strength;
      this.body.rotation.z = back * -(1 - k) * .25 * strength;
    }, ease.outCubic);
  }

  setStunned(on, zzz = false) {
    if (on && !this.stars) {
      this.stars = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: hdr(zzz ? '#9fd4ff' : '#ffe36b', 3) });
      for (let i = 0; i < 3; i++) {
        const s = new THREE.Mesh(new THREE.OctahedronGeometry(.09, 0), mat);
        const a = (i / 3) * Math.PI * 2;
        s.position.set(Math.cos(a) * .45, 0, Math.sin(a) * .45);
        this.stars.add(s);
      }
      this.body.add(this.stars);
    } else if (!on && this.stars) {
      dispose(this.stars);
      this.stars = null;
    }
  }

  /* Congelado: um bloco de gelo em volta, que estilhaça ao sair. */
  setFrozen(on) {
    if (on === !!this.ice) return;
    if (!on) {
      const at = this.ice.getWorldPosition(V());
      dispose(this.ice); this.ice = null;
      sfx('shatter');
      this.arena.particles.burst(at, 70, { speed: 6, colors: ['#ffffff', '#bfeaff', '#6fc8ff'], size: .15, life: .8, gravity: 7, drag: .8 });
      return;
    }
    const mat = new THREE.MeshPhysicalMaterial({ color: '#bfe8ff', roughness: .12, metalness: 0, transparent: true, opacity: .42, emissive: '#3aa4ff', emissiveIntensity: .25, flatShading: true, depthWrite: false });
    this.ice = new THREE.Group();
    this.ice.position.y = 1.35;
    const block = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), mat);
    block.scale.set(.95, 1.5, .85);
    this.ice.add(block);
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(.16, rand(.4, .8), 5), mat), a = i / 6 * Math.PI * 2;
      c.position.set(Math.cos(a) * .85, -1.15, Math.sin(a) * .75); c.rotation.set(Math.sin(a) * .5, 0, -Math.cos(a) * .5);
      this.ice.add(c);
    }
    this.root.add(this.ice);
    sfx('shatter');
    this.arena.particles.burst(this.chest(), 40, { speed: 3, colors: ['#ffffff', '#9fdcff'], size: .12, life: .9, drag: 2 });
  }

  /* Fúria cheia: aura de brasas e contorno vermelho até o próximo ataque. */
  /* Postura: anel tracejado no chão (gira na Reflexão) e uma pose de guarda. */
  setStance(s, quiet = false) {
    this.stanceType = s.type;
    this.stanceId = s.id;
    if (!this.stanceRing) {
      const ring = this.stanceRing = new THREE.Mesh(
        new THREE.RingGeometry(.92, 1.14, 72),
        new THREE.MeshBasicMaterial({ map: stanceRingTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = .05;
      this.root.add(ring);
    }
    this.stanceRing.material.color.copy(hdr(s.color, s.special ? 2.2 : 1.6));
    this.stanceRing.visible = true;
    if (quiet) return;
    this.arena.particles.burst(this.feet().add(V(0, .3, 0)), 30, { speed: 3, colors: [s.color, '#ffffff'], size: .1, life: .6, up: 1.5, intensity: 2.4 });
    this.arena.shockwave(this.feet(), s.color, 2.4, 420);
  }

  setFury(on) {
    if (on === !!this.fury) return;
    this.fury = on;
    if (on) {
      this.rimBase ??= this.fx.uRim.value.clone();
      this.furyGlow = glowSprite('#ff3a1a', 3.6, .5);
      this.furyGlow.position.set(0, 1.3, -.3);
      this.root.add(this.furyGlow);
      sfx('rage');
      this.arena.shockwave(this.feet(), '#ff3a1a', 4, 500);
      this.arena.particles.burst(this.chest(), 60, { speed: 6, colors: ['#ffd27a', '#ff3a1a'], size: .13, life: .7, drag: 2 });
    } else {
      this.fx.uRim.value.copy(this.rimBase);
      dispose(this.furyGlow);
      this.furyGlow = null;
    }
  }

  updateFury(t, dt) {
    if (!this.fury) return;
    const beat = .75 + Math.sin(t * 9) * .25;
    this.fx.uRim.value.set('#ff2a0a').multiplyScalar(.9 * beat);
    this.furyGlow.material.opacity = beat;
    if (Math.random() < dt * 34) {
      this.arena.particles.emit({ pos: this.root.position.clone().add(V(rand(-.6, .6), rand(.1, 2), rand(-.4, .4))), vel: V(0, rand(1.5, 3), 0), color: '#ffd27a', color2: '#ff2a00', intensity: 2, size: rand(.07, .16), life: rand(.4, .8), kind: 3 });
    }
  }

  /* Tamanho do lutador (Miguelagem encolhe o alvo e faz o João crescer). */
  setSize(size, ms = 700) {
    const from = this.root.scale.x;
    const to = size * (this.char.look.scale || 1);
    this.size = size;
    return tween(ms, k => this.root.scale.setScalar(THREE.MathUtils.lerp(from, to, k)), ease.outBack);
  }

  setShield(on) {
    if (on && !this.shield) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: hdr(this.char.colors.secondary, 1.6) }, uTime: { value: 0 } },
        vertexShader: /* glsl */`
          varying vec3 vN; varying vec3 vV; varying vec3 vP;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vN = normalize(mat3(modelMatrix) * normal);
            vV = normalize(cameraPosition - wp.xyz);
            vP = position;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fragmentShader: /* glsl */`
          uniform vec3 uColor; uniform float uTime;
          varying vec3 vN; varying vec3 vV; varying vec3 vP;
          void main() {
            // clamp e o +1e-5 evitam NaN (pow de negativo / atan(0,0) nos polos),
            // que o bloom espalharia em blocos pretos
            float f = pow(clamp(1.0 - abs(dot(vN, vV)), 0.0, 1.0), 2.5);
            vec2 hex = vec2(atan(vP.z, vP.x + 1e-5) * 6.0, vP.y * 10.0);
            float grid = smoothstep(.9, 1.0, max(abs(sin(hex.x * 1.5)), abs(sin(hex.y + uTime))));
            float bands = smoothstep(.92, 1.0, sin(vP.y * 18.0 - uTime * 3.0) * .5 + .5) * .35;
            gl_FragColor = vec4(uColor, f * .9 + (bands + grid * .25) * (f + .2) + .04);
          }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      });
      this.shield = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
      this.shield.position.y = 1.4;
      this.shieldScale = .01;
      this.root.add(this.shield);
      tween(500, k => { this.shieldScale = Math.max(.01, k * 1.5); }, ease.outBack);
    } else if (!on && this.shield) {
      const s = this.shield;
      this.shield = null;
      this.arena.particles.burst(s.getWorldPosition(V()), 120, {
        speed: 5, color: this.char.colors.secondary, size: .14, life: .8, drag: 2,
      });
      sfx('shatter');
      dispose(s);
    }
  }

  async die() {
    this.dead = true;
    this.setFury(false);
    this.setStunned(false);
    this.setFrozen(false);
    this.setShield(false);
    this.burning = false;
    sfx('death');
    const back = this.side === 0 ? -1 : 1;
    await tween(700, k => {
      this.body.rotation.z = back * k * 1.4;
      this.body.position.y = -k * .1;
    }, ease.outBounce);
    this.arena.shake(.3);
    this.arena.dust(this.feet(), 30, 1);
    await wait(350);
    // desintegra em brasas, de baixo para cima
    this.fx.uEdge.value.set('#ffb347');
    const ps = this.arena.particles;
    const base = this.root.position.clone();
    await tween(1400, (k, t) => {
      this.setDissolve(k, 0);
      this.light.intensity = 1.3 * (1 - k);
      const y = Math.max(0, k * 1.15 - .08) * 1.6;
      for (let n = 0; n < 6; n++) {
        ps.emit({
          pos: base.clone().add(V(rand(-.8, .8), y + rand(0, .35), rand(-.5, .5))),
          vel: V(rand(-.3, .3), rand(.8, 2.4), rand(-.3, .3)),
          color: '#fff1c4', color2: n % 2 ? this.char.colors.secondary : '#ff5a1a', intensity: 2.6, size: rand(.05, .12), life: rand(.7, 1.5), kind: 3,
        });
      }
      if (Math.random() < .3) this.arena.smoke.emit({ pos: base.clone().add(V(rand(-.5, .5), y, rand(-.3, .3))), vel: V(0, .8, 0), color: '#2a2530', size: .8, life: 1.6, alpha: .35 });
    }, ease.inQuad);
    this.remove();
  }

  async celebrate() {
    this.posing = true;
    for (let j = 0; j < 3; j++) {
      await tween(420, (k, t) => {
        this.root.position.y = this.home.y + Math.sin(t * Math.PI) * 1.1;
        this.arms.forEach(a => { a.pivot.rotation.x = -2.8 * Math.sin(t * Math.PI); });
        this.root.rotation.y = this.facing + t * Math.PI * 2 * (j === 2 ? 1 : 0);
      }, ease.linear);
      this.arena.particles.burst(this.headPos().add(V(0, 1.2, 0)), 110, {
        speed: 6, colors: ['#74f0c4', '#b18cff', '#ffd84a', '#ff5d8f'], size: .14, life: 1.4, gravity: 5, drag: .8, up: 3,
      });
    }
    this.posing = false;
  }

  remove() {
    if (this.light.userData.owner === this) { this.light.intensity = 0; this.light.userData.owner = null; }
    dispose(this.root);
  }
}

Object.assign(Fighter.prototype, HeroParts, BugParts, OnyxParts, SkinParts, EmoteParts, NewParts);
