/* ==========================================================================
   Arenas temáticas. A plataforma, os círculos e a câmera são sempre os
   mesmos; cada tema troca o céu, o piso, a luz e os objetos em volta.
   Os objetos ficam atrás e nas laterais para nunca tapar a luta.
   ========================================================================== */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, rand, hdr, canvasTexture, glowSprite, makeCrown } from './util.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, ...o });

/* Monta um objeto e adiciona ao grupo do tema. Objetos de cenário não
   projetam sombra (economiza uma passada inteira); os que se mexem precisam
   de { dynamic: true } para não serem fundidos em mergeStatic. */
function piece(group, geo, mat, x, y, z, { dynamic = false } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = false;
  m.receiveShadow = true;
  m.userData.dynamic = dynamic;
  group.add(m);
  return m;
}

/* Junta os objetos parados que usam materiais iguais num só (uma chamada de
   desenho em vez de dezenas). */
const rgb = c => (c ? `${c.r.toFixed(3)},${c.g.toFixed(3)},${c.b.toFixed(3)}` : '');
const matKey = mm => [mm.type, rgb(mm.color), rgb(mm.emissive), mm.emissiveIntensity, mm.roughness, mm.metalness,
  mm.flatShading, mm.map?.uuid, mm.transparent, mm.opacity, mm.side].join('|');
export function mergeStatic(group) {
  const buckets = new Map();
  for (const o of [...group.children]) {
    if (!o.isMesh || o.userData.dynamic || Array.isArray(o.material)) continue;
    const g = o.geometry;
    const key = `${matKey(o.material)}|${g.index ? 'i' : 'n'}|${Object.keys(g.attributes).sort().join(',')}`;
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
    mesh.receiveShadow = true;
    mesh.renderOrder = list[0].renderOrder;
    group.add(mesh);
    for (const o of list) {
      o.removeFromParent();
      o.geometry.dispose();
      if (o.material !== list[0].material) o.material.dispose();
    }
  }
}

/* Céu: fundo base + manchas de cor + estrelas opcionais. */
function sky(base, blobs, stars = 0, gradient = null) {
  return canvasTexture(1024, 512, (g, w, h) => {
    if (gradient) {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gradient.forEach(([stop, col]) => gr.addColorStop(stop, col));
      g.fillStyle = gr;
    } else g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    for (const [x, y, r, col] of blobs) {
      const gr = g.createRadialGradient(x * w, y * h, 0, x * w, y * h, r * w);
      gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < stars; i++) {
      g.fillStyle = `rgba(255,255,255,${Math.random() * .7})`;
      g.fillRect(Math.random() * w, Math.random() * h * .85, Math.random() < .1 ? 2 : 1, 1);
    }
  });
}

/* Anéis e linha central comuns a todos os pisos. */
function floorRings(g, S, outer, inner) {
  const c = S / 2;
  g.strokeStyle = outer; g.lineWidth = 5;
  g.beginPath(); g.arc(c, c, S * .48, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = inner; g.lineWidth = 3;
  g.beginPath(); g.arc(c, c, S * .44, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(c, c, S * .1, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(c, S * .06); g.lineTo(c, S * .94); g.stroke();
}

function screenTexture(draw, w = 512, h = 300) {
  return canvasTexture(w, h, draw);
}

/* ---------------------------------------------------------------- 1. arena cósmica */
const cosmic = {
  id: 'cosmo',
  name: 'Arena Cósmica',
  tagline: 'Cristais flutuando no meio do espaço',
  sky: () => sky('#0b0614', [[.5, .25, .45, 'rgba(110,60,200,.45)'], [.15, .5, .3, 'rgba(40,160,150,.25)'], [.85, .45, .3, 'rgba(200,60,140,.25)']], 500),
  fog: '#0b0614',
  hemi: ['#9c8cff', '#1a0f2a', 1.1],
  rim: '#74f0c4',
  stars: true,
  dust: ['#b18cff', '#74f0c4'],
  floorGlow: .35,
  floor(g, S) {
    g.fillStyle = '#17102a'; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(177,140,255,.12)'; g.lineWidth = 2;
    const hr = 34;
    for (let y = 0; y < S + hr; y += hr * 1.5) {
      for (let x = 0; x < S + hr; x += hr * Math.sqrt(3)) {
        const ox = (Math.round(y / (hr * 1.5)) % 2) * hr * Math.sqrt(3) / 2;
        g.beginPath();
        for (let i = 0; i <= 6; i++) {
          const a = Math.PI / 6 + i * Math.PI / 3;
          const px = x + ox + Math.cos(a) * hr, py = y + Math.sin(a) * hr;
          i ? g.lineTo(px, py) : g.moveTo(px, py);
        }
        g.stroke();
      }
    }
    floorRings(g, S, 'rgba(116,240,196,.9)', 'rgba(177,140,255,.6)');
  },
  build({ group, updaters }) {
    for (let i = 0; i < 12; i++) {
      const a = Math.PI * (.95 + (i / 11) * 1.1) + rand(-.08, .08);
      const rad = rand(15, 21);
      const col = i % 2 ? '#b18cff' : '#74f0c4';
      const c = piece(group, new THREE.OctahedronGeometry(rand(.4, .8), 0), std(col, { emissive: col, emissiveIntensity: 1.6, roughness: .2, flatShading: true }),
        Math.cos(a) * rad, rand(0, 6), Math.sin(a) * rad, { dynamic: true });
      c.scale.y = rand(1.8, 2.8);
      const base = c.position.y, phase = rand(0, 10), spin = rand(.2, .6);
      updaters.push((t, dt) => { c.position.y = base + Math.sin(t * .6 + phase) * .35; c.rotation.y += dt * spin; });
    }
    for (let i = 0; i < 14; i++) {
      const a = rand(0, Math.PI * 2), rad = rand(5, 12);
      const rock = piece(group, new THREE.DodecahedronGeometry(rand(.3, .9), 0), std('#241a38', { roughness: 1, flatShading: true }),
        Math.cos(a) * rad, rand(-6, -1.5), Math.sin(a) * rad, { dynamic: true });
      const base = rock.position.y, phase = rand(0, 10), spin = rand(.1, .4);
      updaters.push((t, dt) => { rock.position.y = base + Math.sin(t * .6 + phase) * .35; rock.rotation.y += dt * spin; });
    }
  },
};

/* ---------------------------------------------------------------- 2. escritório do SVCompras */
const office = {
  id: 'escritorio',
  name: 'Escritório do SVCompras',
  tagline: 'Mesas, monitores e o ERP ligado',
  sky: () => sky('#141821', [[.5, .3, .5, 'rgba(255,122,82,.18)'], [.15, .6, .3, 'rgba(90,162,255,.15)']], 0),
  fog: '#141821',
  hemi: ['#dfe8ff', '#20242e', 1.25],
  rim: '#ff7a52',
  stars: false,
  dust: ['#ffffff', '#ffcfa8'],
  floorGlow: .12,
  floor(g, S) {
    g.fillStyle = '#2a2d36'; g.fillRect(0, 0, S, S);
    const t = 64;
    for (let y = 0; y < S; y += t) {
      for (let x = 0; x < S; x += t) {
        g.fillStyle = (x / t + y / t) % 2 ? '#2d313b' : '#272a33';
        g.fillRect(x, y, t, t);
      }
    }
    g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1;
    for (let i = 0; i < S; i += t) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.moveTo(0, i); g.lineTo(S, i); g.stroke(); }
    floorRings(g, S, 'rgba(255,122,82,.9)', 'rgba(255,207,168,.45)');
  },
  build({ group, updaters }) {
    const wood = std('#8a6a4a', { roughness: .6 });
    const black = std('#16171c', { roughness: .5 });
    const metal = std('#9aa0a8', { metalness: .5, roughness: .4 });
    const erp = screenTexture((g, w, h) => {
      g.fillStyle = '#d4d0c8'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#0a246a'; g.fillRect(0, 0, w, 40);
      g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.fillText('SVCompras 6', 14, 28);
      g.fillStyle = '#fff'; g.fillRect(20, 60, w - 40, h - 80);
      g.fillStyle = '#9aa'; for (let i = 0; i < 7; i++) g.fillRect(34, 76 + i * 26, w - 120 - (i % 3) * 60, 10);
    });
    // fileiras de mesas com monitor e cadeira
    for (const [row, z] of [[0, -12], [1, -16.5]]) {
      for (let i = -2; i <= 2; i++) {
        const x = i * 4.4 + row * 2.2;
        piece(group, new THREE.BoxGeometry(2.6, .1, 1.3), wood, x, 1.4, z);
        for (const lx of [-1.2, 1.2]) for (const lz of [-.55, .55]) piece(group, new THREE.BoxGeometry(.08, 1.4, .08), black, x + lx, .7, z + lz);
        piece(group, new THREE.BoxGeometry(1.2, .75, .06), black, x, 2.1, z - .3);
        piece(group, new THREE.PlaneGeometry(1.1, .66), new THREE.MeshBasicMaterial({ map: erp, color: hdr('#ffffff', .9) }), x, 2.1, z - .265);
        piece(group, new THREE.BoxGeometry(.08, .35, .08), black, x, 1.6, z - .3);
        piece(group, new THREE.BoxGeometry(.8, .12, .8), black, x, .9, z + 1.1);
        piece(group, new THREE.BoxGeometry(.8, 1, .1), black, x, 1.45, z + 1.5);
      }
    }
    // arquivos de aço, bebedouro, plantas
    for (const [x, z] of [[-10.5, -6], [10.5, -6], [-11, -2.5], [11, -2.5]]) {
      piece(group, new THREE.BoxGeometry(1, 2.6, 1), metal, x, 1.3, z);
      for (let d = 0; d < 4; d++) piece(group, new THREE.BoxGeometry(.5, .06, .02), black, x, .5 + d * .6, z + .51);
    }
    piece(group, new THREE.BoxGeometry(.7, 1.3, .7), std('#e8e8ec'), 9.5, .65, -9.5);
    piece(group, new THREE.CylinderGeometry(.3, .3, .8, 20), new THREE.MeshStandardMaterial({ color: '#7fc3ff', transparent: true, opacity: .7, roughness: .1 }), 9.5, 1.7, -9.5);
    for (const [x, z] of [[-10, -10], [11, -13], [-12, -15]]) {
      piece(group, new THREE.CylinderGeometry(.35, .28, .6, 16), std('#b5562f'), x, .3, z);
      for (let k = 0; k < 4; k++) piece(group, new THREE.SphereGeometry(rand(.35, .5), 12, 10), std('#2f8f4a'), x + rand(-.3, .3), .9 + k * .3, z + rand(-.3, .3));
    }
    // parede do fundo com janelas e o logo
    const wall = canvasTexture(2048, 1024, (g, w, h) => {
      g.fillStyle = '#20242e'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 6; i++) {
        g.fillStyle = '#0d1a33'; g.fillRect(80 + i * 330, 160, 260, 420);
        g.fillStyle = 'rgba(255,214,120,.8)';
        for (let k = 0; k < 14; k++) g.fillRect(100 + i * 330 + Math.random() * 220, 200 + Math.random() * 360, 10, 14);
      }
      g.fillStyle = '#ff7a52'; g.font = 'bold 120px sans-serif'; g.textAlign = 'center';
      g.fillText('SVCompras 6', w / 2, 820);
    });
    piece(group, new THREE.PlaneGeometry(64, 32), new THREE.MeshBasicMaterial({ map: wall, color: hdr('#ffffff', .55) }), 0, 10, -22);
    // lâmpadas no teto
    for (const z of [-6, -11, -16]) {
      const lamp = piece(group, new THREE.BoxGeometry(6, .12, .5), new THREE.MeshBasicMaterial({ color: hdr('#ffffff', 2.2) }), 0, 11, z, { dynamic: true });
      updaters.push(t => { lamp.material.color.setScalar(2 + Math.sin(t * 40 + z) * (Math.sin(t * .7) > .97 ? .8 : 0)); });
    }
  },
};

/* ---------------------------------------------------------------- 3. cachoeira do Lucas */
const waterfall = {
  id: 'cachoeira',
  name: 'Cachoeira do Lucas',
  tagline: 'Queda d\'água, pedras e pinheiros',
  sky: () => sky('#000', [[.8, .35, .2, 'rgba(255,214,140,.65)']], 0, [[0, '#14304d'], [.55, '#3d7aa8'], [.8, '#f0a05a'], [1, '#f6c27a']]),
  fog: '#2f5f80',
  hemi: ['#d8f0ff', '#3a4a3a', 1.35],
  rim: '#7dd3ff',
  stars: false,
  dust: ['#bdf2ff', '#ffffff'],
  floorGlow: .08,
  floor(g, S) {
    g.fillStyle = '#4c524c'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 160; i++) {
      const x = Math.random() * S, y = Math.random() * S, r = 40 + Math.random() * 70;
      g.fillStyle = `hsl(${90 + Math.random() * 40}, ${8 + Math.random() * 10}%, ${28 + Math.random() * 12}%)`;
      g.beginPath();
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2, rr = r * (.7 + Math.random() * .3);
        k ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      g.fill();
      g.strokeStyle = 'rgba(20,24,20,.6)'; g.lineWidth = 4; g.stroke();
    }
    for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(80,130,60,.5)'; g.beginPath(); g.arc(Math.random() * S, Math.random() * S, 6 + Math.random() * 14, 0, Math.PI * 2); g.fill(); }
    floorRings(g, S, 'rgba(125,211,255,.9)', 'rgba(255,179,71,.5)');
  },
  build({ group, updaters, particles }) {
    const stone = std('#6b6a62', { roughness: 1, flatShading: true });
    // lago em volta da plataforma
    piece(group, new THREE.CircleGeometry(45, 64), std('#1f6f8b', { emissive: '#0b3a4a', emissiveIntensity: .4, roughness: .1, metalness: .3 }), 0, -1.4, 0)
      .rotation.x = -Math.PI / 2;
    // a cachoeira descendo (textura rolando)
    const fallTex = canvasTexture(256, 512, (g, w, h) => {
      g.fillStyle = '#6fc3e8'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) {
        g.fillStyle = `rgba(255,255,255,${.2 + Math.random() * .6})`;
        g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 20 + Math.random() * 80);
      }
    });
    fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping;
    fallTex.repeat.set(2, 2);
    const fall = piece(group, new THREE.PlaneGeometry(7, 17), new THREE.MeshBasicMaterial({ map: fallTex, color: hdr('#ffffff', 1.1), transparent: true, opacity: .92 }), 0, 6.5, -20, { dynamic: true });
    updaters.push((t, dt) => {
      fallTex.offset.y += dt * 1.1;
      if (Math.random() < dt * 40) {
        particles.emit({ pos: V(rand(-3.5, 3.5), -1, -19 + rand(-.5, .5)), vel: V(rand(-.5, .5), rand(1.5, 3), rand(.5, 1.5)), color: '#ffffff', intensity: 1.2, size: rand(.4, .9), life: rand(1, 2), grow: 1.5, drag: .5 });
      }
    });
    fall.renderOrder = -1;
    // paredão de pedra em volta da queda d'água
    for (const [x, y, z, s] of [[-6, 4, -21, 4], [6, 4, -21, 4], [-5, 10, -22, 3.5], [5, 10, -22, 3.5], [0, 15, -22, 4], [-9.5, 1.5, -17, 3], [9.5, 1.5, -17, 3]]) {
      const r = piece(group, new THREE.DodecahedronGeometry(s, 0), stone, x, y, z);
      r.scale.set(1, 1.3, .8);
      r.rotation.set(rand(0, 3), rand(0, 3), 0);
    }
    for (let i = 0; i < 12; i++) {
      const a = Math.PI * (1.05 + (i / 11) * .9), rad = rand(10, 15);
      piece(group, new THREE.DodecahedronGeometry(rand(.8, 1.8), 0), stone, Math.cos(a) * rad, -.6, Math.sin(a) * rad).rotation.set(rand(0, 3), rand(0, 3), 0);
    }
    // árvores nas laterais
    for (const [x, z, s] of [[-12, -8, 1.2], [12.5, -9, 1.1], [-14, -14, 1.4], [14, -15, 1.3], [-11, -3, .9], [11.5, -3.5, .9]]) {
      piece(group, new THREE.CylinderGeometry(.18 * s, .25 * s, 2.4 * s, 10), std('#5a3c22'), x, 1.2 * s - .6, z);
      for (let k = 0; k < 3; k++) piece(group, new THREE.ConeGeometry((1.4 - k * .35) * s, 1.8 * s, 12), std('#2f6b3a', { flatShading: true }), x, (2.2 + k * 1) * s - .6, z);
    }
  },
};

/* ---------------------------------------------------------------- 4. salão do trono do Floquinho */
const throne = {
  id: 'trono',
  name: 'Trono do Floquinho',
  tagline: 'O salão real do Rei do Mundo',
  sky: () => sky('#1a0710', [[.5, .3, .45, 'rgba(255,204,77,.28)'], [.15, .55, .3, 'rgba(200,30,60,.25)'], [.85, .55, .3, 'rgba(200,30,60,.25)']], 0),
  fog: '#1a0710',
  hemi: ['#ffe2b0', '#2a0a10', 1.15],
  rim: '#ffcc4d',
  stars: false,
  dust: ['#ffd24a', '#fff3c4'],
  floorGlow: .1,
  floor(g, S) {
    const t = 80;
    for (let y = 0; y < S; y += t) for (let x = 0; x < S; x += t) {
      g.fillStyle = (x / t + y / t) % 2 ? '#e9e4da' : '#bdb3a1';
      g.fillRect(x, y, t, t);
    }
    // tapete vermelho ligando os dois lutadores
    g.fillStyle = '#b3122e'; g.fillRect(0, S * .42, S, S * .16);
    g.fillStyle = '#ffcc4d'; g.fillRect(0, S * .42, S, 8); g.fillRect(0, S * .58 - 8, S, 8);
    floorRings(g, S, 'rgba(255,204,77,.95)', 'rgba(179,18,46,.7)');
  },
  build({ group, updaters }) {
    const marble = std('#ece6da', { roughness: .35 });
    const gold = std('#ffcc4d', { metalness: .9, roughness: .25, emissive: '#7a4a00', emissiveIntensity: .4 });
    const velvet = std('#b3122e', { roughness: .7, emissive: '#3a0010', emissiveIntensity: .3 });
    const banner = canvasTexture(256, 512, (g, w, h) => {
      g.fillStyle = '#b3122e'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#ffcc4d'; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28);
      g.font = '120px serif'; g.textAlign = 'center'; g.fillText('👑', w / 2, 220);
      g.font = '90px serif'; g.fillText('🐾', w / 2, 380);
    });
    // colunas com estandartes
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * (1.02 + (i / 7) * .96), rad = 12.5;
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
      piece(group, new THREE.CylinderGeometry(.5, .55, 11, 20), marble, x, 5.5, z);
      piece(group, new THREE.BoxGeometry(1.4, .4, 1.4), gold, x, 11.1, z);
      piece(group, new THREE.BoxGeometry(1.4, .4, 1.4), gold, x, .2, z);
      if (i % 2 === 0) {
        const b = piece(group, new THREE.PlaneGeometry(1.6, 3.6), new THREE.MeshStandardMaterial({ map: banner, side: THREE.DoubleSide, roughness: .8 }), x * .93, 6.5, z * .93, { dynamic: true });
        b.lookAt(0, 6.5, 0);
        updaters.push(t => { b.rotation.z = Math.sin(t * 1.3 + i) * .03; });
      }
    }
    // o trono, com coroa gigante
    piece(group, new THREE.BoxGeometry(5, .5, 3.4), velvet, 0, .25, -13.5);
    piece(group, new THREE.BoxGeometry(4, .5, 2.6), gold, 0, .75, -13.6);
    piece(group, new THREE.BoxGeometry(2.4, .7, 1.8), velvet, 0, 1.4, -13.4);
    piece(group, new THREE.BoxGeometry(2.8, 4.2, .5), gold, 0, 3.3, -14.4);
    piece(group, new THREE.BoxGeometry(2.3, 3.6, .1), velvet, 0, 3.3, -14.12);
    for (const s of [-1, 1]) piece(group, new THREE.BoxGeometry(.4, .9, 1.8), gold, s * 1.3, 1.8, -13.4);
    const crown = makeCrown(3);
    crown.position.set(0, 6, -14.4);
    group.add(crown);
    const halo = glowSprite('#ffcc4d', 6, .9);
    halo.position.set(0, 5, -15);
    group.add(halo);
    updaters.push((t, dt) => { crown.rotation.y += dt * .4; crown.position.y = 6 + Math.sin(t) * .15; });
    // lustre
    const chandelier = new THREE.Group();
    chandelier.position.set(0, 10, -6);
    chandelier.add(new THREE.Mesh(new THREE.TorusGeometry(1.8, .08, 8, 48), gold));
    chandelier.children[0].rotation.x = Math.PI / 2;
    const flames = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const f = glowSprite('#ffb347', .7, 2);
      f.position.set(Math.cos(a) * 1.8, .25, Math.sin(a) * 1.8);
      chandelier.add(f);
      flames.push(f);
    }
    group.add(chandelier);
    updaters.push(t => flames.forEach((f, i) => f.scale.setScalar(.6 + Math.sin(t * 9 + i * 2) * .08)));
  },
};

/* ---------------------------------------------------------------- 5. quarto gamer do Lord V */
const gamer = {
  id: 'gamer',
  name: 'Quarto Gamer do Lord V',
  tagline: 'LEDs, monitores e o ENEM chegando',
  sky: () => sky('#08060f', [[.3, .4, .35, 'rgba(138,77,255,.35)'], [.75, .45, .35, 'rgba(60,220,255,.22)']], 0),
  fog: '#08060f',
  hemi: ['#9c7bff', '#0a0614', .85],
  rim: '#ff3fd2',
  stars: false,
  dust: ['#ff3fd2', '#3ce0ff'],
  floorGlow: .55,
  floor(g, S) {
    g.fillStyle = '#0c0a14'; g.fillRect(0, 0, S, S);
    const t = 48;
    for (let i = 0; i <= S; i += t) {
      g.strokeStyle = i % (t * 4) ? 'rgba(138,77,255,.25)' : 'rgba(60,224,255,.45)';
      g.lineWidth = i % (t * 4) ? 1.5 : 3;
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.moveTo(0, i); g.lineTo(S, i); g.stroke();
    }
    floorRings(g, S, 'rgba(255,63,210,.9)', 'rgba(60,224,255,.6)');
  },
  build({ group, updaters }) {
    const black = std('#121117', { roughness: .4 });
    const screen = (title, sub, c1, c2) => screenTexture((g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, c1); gr.addColorStop(1, c2);
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff'; g.textAlign = 'center';
      g.font = 'bold 64px sans-serif'; g.fillText(title, w / 2, h / 2);
      g.font = '28px sans-serif'; g.fillText(sub, w / 2, h / 2 + 50);
    });
    // mesa com três monitores
    piece(group, new THREE.BoxGeometry(7, .14, 2.2), black, 0, 1.5, -13);
    for (const x of [-3.2, 3.2]) piece(group, new THREE.BoxGeometry(.12, 1.5, 2), black, x, .75, -13);
    const monitors = [
      [0, 0, screen('GG EZ', 'Lord V · nível 99', '#3a0a8a', '#ff3fd2')],
      [-2.5, .45, screen('ENEM', 'faltam 87 dias', '#0a2a6a', '#3ce0ff')],
      [2.5, -.45, screen('VITÓRIA', 'ranqueada', '#5a0a2a', '#ffcc4d')],
    ];
    for (const [x, rot, tex] of monitors) {
      const m = new THREE.Group();
      m.position.set(x, 2.55, -13.4);
      m.rotation.y = rot;
      m.add(new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.35, .08), black));
      const s = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.25), new THREE.MeshBasicMaterial({ map: tex, color: hdr('#ffffff', 1.3) }));
      s.position.z = .05;
      m.add(s);
      group.add(m);
    }
    // cadeira gamer
    piece(group, new THREE.BoxGeometry(1.1, .2, 1.1), black, 0, 1.1, -11.2);
    piece(group, new THREE.BoxGeometry(1.1, 1.8, .2), std('#b3122e'), 0, 2, -11.7);
    piece(group, new THREE.BoxGeometry(.7, 1.4, .22), black, 0, 2.1, -11.66);
    // fitas de LED mudando de cor
    const leds = [[-7, 4, -15, .15, 7, .15], [7, 4, -15, .15, 7, .15], [0, 8, -16, 14, .15, .15], [0, .1, -16, 14, .1, .15]].map(([x, y, z, w, h, d], i) => {
      const led = piece(group, new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: '#ff3fd2' }), x, y, z, { dynamic: true });
      updaters.push(t => led.material.color.setHSL((t * .1 + i * .15) % 1, 1, .55).multiplyScalar(2.2));
      return led;
    });
    void leds;
    // pôsteres e estante de livros
    const poster = (title, color) => canvasTexture(256, 360, (g, w, h) => {
      g.fillStyle = color; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center';
      title.split('\n').forEach((l, i) => g.fillText(l, w / 2, 150 + i * 56));
    });
    for (const [x, title, color] of [[-10, 'LORD\nV', '#3a0a8a'], [-4.5, 'ENEM\n2026', '#0a3a7a'], [4.5, 'GAME\nOVER', '#5a0a2a'], [10, 'NÍVEL\n99', '#0a5a4a']]) {
      piece(group, new THREE.PlaneGeometry(2.4, 3.4), new THREE.MeshBasicMaterial({ map: poster(title, color), color: hdr('#ffffff', .8) }), x, 6, -18.6);
    }
    piece(group, new THREE.PlaneGeometry(60, 30), std('#100c1a', { roughness: 1 }), 0, 10, -19);
    piece(group, new THREE.BoxGeometry(2.6, 4, .8), std('#2a1f3d'), -10.5, 2, -9);
    ['#e8203f', '#2f6bff', '#2fbf71', '#ffcc4d', '#8a4dff'].forEach((c, i) => {
      for (let k = 0; k < 3; k++) piece(group, new THREE.BoxGeometry(.3, .8, .6), std(c), -11.5 + i * .45, .9 + k * 1.2, -8.7);
    });
  },
};

export const THEMES = [cosmic, office, waterfall, throne, gamer];
/* Arenas extras (as do Modo História, em storyarenas.js) entram aqui e não aparecem na escolha comum. */
const EXTRA = [];
export const addThemes = list => { EXTRA.push(...list); };
export const themeById = id => THEMES.find(t => t.id === id) || EXTRA.find(t => t.id === id) || cosmic;
export { piece, sky, floorRings, std as themeMat, screenTexture };
