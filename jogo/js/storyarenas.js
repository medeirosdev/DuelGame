/* ==========================================================================
   As 5 arenas que só aparecem no Modo História. Mesmo formato de themes.js:
   céu, piso desenhado em canvas e objetos atrás e dos lados da luta.
   ========================================================================== */

import * as THREE from 'three';
import { V, rand, hdr, canvasTexture, glowSprite } from './util.js';
import { addThemes, piece, sky, floorRings, themeMat as std } from './themes.js';

/* Chuva: riscos caindo em loop. */
function rain(group, updaters, color = '#9fd8ff', n = 420) {
  const pos = new Float32Array(n * 6);
  const drops = Array.from({ length: n }, () => ({ x: rand(-22, 22), y: rand(0, 16), z: rand(-20, 8), v: rand(16, 24) }));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: hdr(color, .9), transparent: true, opacity: .45 }));
  lines.frustumCulled = false;
  lines.userData.dynamic = true;
  group.add(lines);
  updaters.push((t, dt) => {
    drops.forEach((d, i) => {
      d.y -= d.v * dt;
      if (d.y < 0) d.y += 16;
      pos.set([d.x, d.y, d.z, d.x - .08, d.y + .55, d.z], i * 6);
    });
    geo.attributes.position.needsUpdate = true;
  });
}

const neonSign = (text, color) => canvasTexture(512, 160, (g, w, h) => {
  g.fillStyle = '#05030a'; g.fillRect(0, 0, w, h);
  g.font = '900 88px "Bricolage Grotesque", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = color; g.shadowBlur = 26; g.fillStyle = color; g.fillText(text, w / 2, h / 2 + 4);
  g.shadowBlur = 0; g.fillStyle = '#ffffff'; g.globalAlpha = .7; g.fillText(text, w / 2, h / 2 + 4);
});

/* ---------------------------------------------------------------- Píer da Orla Neon */
const pier = {
  id: 'pier',
  name: 'Píer da Orla Neon',
  tagline: 'Contêineres, chuva e holofotes',
  sky: () => sky('#05060f', [[.2, .45, .35, 'rgba(255,47,208,.28)'], [.8, .4, .35, 'rgba(42,240,255,.22)'], [.5, .9, .5, 'rgba(255,120,40,.18)']], 60),
  fog: '#05060f',
  hemi: ['#7fa8ff', '#05030a', .8],
  rim: '#2af0ff',
  stars: false,
  dust: ['#2af0ff', '#ff2fd0'],
  floorGlow: .3,
  floor(g, S) {
    g.fillStyle = '#1b1a22'; g.fillRect(0, 0, S, S);
    // tábuas molhadas
    for (let y = 0; y < S; y += 40) {
      g.fillStyle = y % 80 ? '#221f2b' : '#1d1b25'; g.fillRect(0, y, S, 36);
      g.fillStyle = 'rgba(42,240,255,.05)'; g.fillRect(rand(0, S), y + 6, rand(80, 240), 4);
    }
    g.fillStyle = 'rgba(255,47,208,.08)';
    for (let i = 0; i < 18; i++) { g.beginPath(); g.ellipse(rand(0, S), rand(0, S), rand(30, 90), rand(8, 20), 0, 0, 7); g.fill(); }
    floorRings(g, S, 'rgba(42,240,255,.9)', 'rgba(255,47,208,.6)');
  },
  build({ group, updaters }) {
    const colors = ['#c2362f', '#2f6bc2', '#d8a02a', '#2f9a63', '#7a3ac2'];
    // pilhas de contêineres
    for (const [x, z, rot] of [[-12, -10, .3], [-8.5, -15, .1], [11, -11, -.3], [7, -16, -.1], [-14, -3, .5], [14, -4, -.5]]) {
      for (let k = 0; k < (Math.abs(x) > 12 ? 1 : 2 + (x > 0 ? 1 : 0)); k++) {
        const c = colors[Math.floor(Math.abs(x * 7 + k * 3)) % colors.length];
        const box = piece(group, new THREE.BoxGeometry(5.6, 2.4, 2.4), std(c, { roughness: .55, metalness: .3 }), x, 1.2 + k * 2.42, z);
        box.rotation.y = rot;
        for (let r = 0; r < 7; r++) {
          const rib = piece(group, new THREE.BoxGeometry(.08, 2.2, 2.45), std('#000000', { roughness: .9, transparent: true, opacity: .25 }), x + (r - 3) * .75 * Math.cos(rot), 1.2 + k * 2.42, z - (r - 3) * .75 * Math.sin(rot));
          rib.rotation.y = rot;
        }
      }
    }
    // placas de neon
    for (const [x, y, z, text, color] of [[-6, 6.5, -18, 'ORLA', '#ff2fd0'], [6, 7.5, -18.5, 'NEON', '#2af0ff'], [0, 4, -19, 'CARGA PROIBIDA', '#ffb03a']]) {
      const s = piece(group, new THREE.PlaneGeometry(4.8, 1.5), new THREE.MeshBasicMaterial({ map: neonSign(text, color), color: hdr('#ffffff', 1.4) }), x, y, z, { dynamic: true });
      updaters.push(t => { s.material.color.setScalar(Math.sin(t * 23 + x) > .96 ? .3 : 1.4); });
    }
    // postes com holofotes que varrem a doca
    for (const s of [-1, 1]) {
      piece(group, new THREE.CylinderGeometry(.12, .16, 9, 10), std('#2a2a33', { metalness: .6 }), s * 9.5, 4.5, -8);
      const head = new THREE.Group();
      head.position.set(s * 9.5, 9, -8);
      head.add(new THREE.Mesh(new THREE.CylinderGeometry(.35, .5, .6, 12), std('#2a2a33')));
      const beam = new THREE.Mesh(new THREE.ConeGeometry(2.4, 12, 24, 1, true), new THREE.MeshBasicMaterial({ color: hdr('#fff3c4', .7), transparent: true, opacity: .1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.y = -6;
      head.add(beam);
      group.add(head);
      updaters.push(t => { head.rotation.z = Math.sin(t * .6 + s) * .55; head.rotation.x = .35 + Math.sin(t * .4) * .15; });
    }
    // mar ao fundo, com reflexos
    const sea = piece(group, new THREE.PlaneGeometry(90, 40), new THREE.MeshStandardMaterial({ color: '#06121f', roughness: .15, metalness: .6, emissive: '#05203a', emissiveIntensity: .4 }), 0, -.6, -30, { dynamic: true });
    sea.rotation.x = -Math.PI / 2;
    updaters.push(t => { sea.position.y = -.6 + Math.sin(t * .8) * .08; });
    // caixas de contrabando e pneus de atracação
    for (let i = 0; i < 9; i++) piece(group, new THREE.BoxGeometry(.9, .9, .9), std('#6b4a2a'), rand(-12, 12), .45, rand(-9, -6) - (i % 3));
    for (const x of [-7, -3, 3, 7]) piece(group, new THREE.TorusGeometry(.5, .2, 8, 16), std('#111114'), x, .5, -19.2);
    rain(group, updaters);
  },
};

/* ---------------------------------------------------------------- Cozinha Vulcânica & Ferro-Velho */
const furnace = {
  id: 'fornalha',
  name: 'Cozinha Vulcânica & Ferro-Velho',
  tagline: 'Caldeirões, sucata e um guindaste magnético',
  sky: () => sky('#120604', [[.5, .85, .6, 'rgba(255,90,20,.5)'], [.2, .3, .3, 'rgba(120,40,20,.35)'], [.8, .35, .3, 'rgba(255,140,40,.2)']], 0),
  fog: '#140705',
  hemi: ['#ffb27a', '#1a0602', 1],
  rim: '#ff6a1f',
  stars: false,
  dust: ['#ff8a3d', '#ffd24a'],
  floorGlow: .4,
  floor(g, S) {
    g.fillStyle = '#2a1a14'; g.fillRect(0, 0, S, S);
    // rachaduras de lava
    g.strokeStyle = '#ff6a1f'; g.lineWidth = 4; g.shadowColor = '#ff4a00'; g.shadowBlur = 12;
    for (let i = 0; i < 16; i++) {
      let x = rand(0, S), y = rand(0, S);
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += rand(-70, 70); y += rand(-70, 70); g.lineTo(x, y); }
      g.stroke();
    }
    g.shadowBlur = 0;
    g.fillStyle = 'rgba(0,0,0,.25)';
    for (let i = 0; i < 40; i++) g.fillRect(rand(0, S), rand(0, S), rand(20, 60), rand(20, 60));
    floorRings(g, S, 'rgba(255,106,31,.95)', 'rgba(255,210,74,.5)');
  },
  build({ group, updaters, particles }) {
    const iron = std('#3a3634', { metalness: .7, roughness: .5 });
    const rust = std('#7a3a1a', { roughness: .9 });
    // caldeirões borbulhando
    for (const [x, z] of [[-9, -10], [-4.5, -14], [9, -12]]) {
      piece(group, new THREE.SphereGeometry(1.4, 20, 14, 0, Math.PI * 2, Math.PI * .35, Math.PI * .65), iron, x, 1.3, z);
      const soup = piece(group, new THREE.CircleGeometry(1.25, 24), new THREE.MeshBasicMaterial({ color: hdr('#ff5a1f', 1.8) }), x, 1.95, z, { dynamic: true });
      soup.rotation.x = -Math.PI / 2;
      const glow = glowSprite('#ff6a1f', 4, 1.2);
      glow.position.set(x, 2.4, z);
      group.add(glow);
      updaters.push(t => {
        soup.material.color.setRGB(2, .6 + Math.sin(t * 3 + x) * .15, .1);
        if (particles && Math.random() < .25) particles.emit({ pos: V(x + rand(-.8, .8), 2, z + rand(-.8, .8)), vel: V(0, rand(1, 2.5), 0), color: '#ff8a3d', intensity: 2.5, size: rand(.1, .22), life: rand(.5, 1) });
      });
      for (const s of [-1, 1]) piece(group, new THREE.BoxGeometry(.2, 1.4, .2), iron, x + s * .9, .4, z);
    }
    // montanhas de sucata
    for (const [x, z, n] of [[-13, -5, 16], [13, -6, 16], [0, -18, 22]]) {
      for (let i = 0; i < n; i++) {
        const geo = [new THREE.BoxGeometry(rand(.5, 1.4), rand(.3, 1), rand(.5, 1.2)), new THREE.CylinderGeometry(rand(.2, .5), rand(.2, .5), rand(.6, 1.4), 10), new THREE.TorusGeometry(rand(.3, .5), .15, 8, 14)][i % 3];
        const m = piece(group, geo, i % 4 ? rust : iron, x + rand(-2.4, 2.4), rand(.2, 2.4) * (1 - Math.abs(i / n - .5)), z + rand(-1.6, 1.6));
        m.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
      }
    }
    // guindaste com ímã balançando
    piece(group, new THREE.BoxGeometry(.6, 12, .6), std('#d8a02a', { metalness: .4 }), 11, 6, -15);
    piece(group, new THREE.BoxGeometry(10, .5, .5), std('#d8a02a', { metalness: .4 }), 7, 12, -15);
    const hook = new THREE.Group();
    hook.position.set(4, 12, -15);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 5, 6), iron);
    cable.position.y = -2.5;
    const magnet = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, .5, 20), std('#a51e1e', { metalness: .5 }));
    magnet.position.y = -5.2;
    hook.add(cable, magnet);
    group.add(hook);
    updaters.push(t => { hook.rotation.z = Math.sin(t * .7) * .12; });
    // fornalha na parede do fundo
    const wall = canvasTexture(1024, 512, (g, w, h) => {
      g.fillStyle = '#1a0d08'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 40) for (let x = (y / 40) % 2 * 40; x < w; x += 80) { g.fillStyle = '#2a140c'; g.fillRect(x + 2, y + 2, 76, 36); }
      const gr = g.createRadialGradient(w / 2, h * .7, 10, w / 2, h * .7, 220);
      gr.addColorStop(0, '#fff1a0'); gr.addColorStop(.3, '#ff6a1f'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(w / 2, h * .8, 200, Math.PI, 0); g.fill();
    });
    piece(group, new THREE.PlaneGeometry(50, 25), new THREE.MeshBasicMaterial({ map: wall, color: hdr('#ffffff', .9) }), 0, 9, -24);
  },
};

/* ---------------------------------------------------------------- Torre das Engrenagens Quebradas */
const gears = {
  id: 'engrenagens',
  name: 'Torre das Engrenagens Quebradas',
  tagline: 'Pêndulos gigantes girando ao contrário',
  sky: () => sky('#0d0a07', [[.5, .4, .5, 'rgba(255,200,110,.22)'], [.15, .7, .3, 'rgba(120,80,40,.3)']], 0),
  fog: '#0d0a07',
  hemi: ['#ffe2b0', '#140d06', 1.05],
  rim: '#ffcf6a',
  stars: false,
  dust: ['#ffcf6a', '#fff3c4'],
  floorGlow: .18,
  floor(g, S) {
    g.fillStyle = '#2b2017'; g.fillRect(0, 0, S, S);
    // mostrador de relógio no chão
    const c = S / 2;
    g.strokeStyle = 'rgba(255,207,106,.5)'; g.lineWidth = 6;
    g.beginPath(); g.arc(c, c, S * .38, 0, 7); g.stroke();
    g.fillStyle = 'rgba(255,207,106,.55)'; g.font = 'bold 64px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => {
      const a = i / 12 * Math.PI * 2 - Math.PI / 2;
      g.fillText(n, c + Math.cos(a) * S * .33, c + Math.sin(a) * S * .33);
    });
    floorRings(g, S, 'rgba(255,207,106,.9)', 'rgba(255,243,196,.4)');
  },
  build({ group, updaters }) {
    const brass = std('#b8862e', { metalness: .85, roughness: .3 });
    const copper = std('#8a4a26', { metalness: .8, roughness: .35 });
    const gear = (r, teeth, mat) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.TorusGeometry(r, r * .12, 8, 40), mat));
      for (let i = 0; i < teeth; i++) {
        const a = i / teeth * Math.PI * 2;
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(r * .18, r * .22, r * .16), mat);
        tooth.position.set(Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1, 0);
        tooth.rotation.z = a;
        g.add(tooth);
      }
      for (let i = 0; i < 4; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(r * 2, r * .08, r * .08), mat);
        spoke.rotation.z = i * Math.PI / 4;
        g.add(spoke);
      }
      return g;
    };
    // engrenagens gigantes atrás, girando ao contrário (e uma travando)
    for (const [x, y, z, r, speed] of [[-8, 7, -17, 4, -.25], [0, 10, -19, 5.5, .18], [8.5, 6, -16.5, 3.4, -.32], [-13, 3, -10, 2.2, .5], [13, 3.5, -10, 2.4, -.45]]) {
      const g = gear(r, Math.round(r * 5), Math.abs(x) > 10 ? copper : brass);
      g.position.set(x, y, z);
      g.rotation.y = x * -.03;
      group.add(g);
      updaters.push(t => { g.rotation.z = t * speed + (speed > .4 ? Math.sin(t * 6) * .05 : 0); });
    }
    // dois pêndulos enormes
    for (const s of [-1, 1]) {
      const p = new THREE.Group();
      p.position.set(s * 6, 15, -12);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 11, 8), brass);
      rod.position.y = -5.5;
      const bob = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, .3, 32), brass);
      bob.rotation.x = Math.PI / 2;
      bob.position.y = -11;
      p.add(rod, bob);
      group.add(p);
      updaters.push(t => { p.rotation.z = Math.sin(t * 1.1 * s) * .45; });
    }
    // ponteiros de relógio flutuando ao fundo
    const hand = (len, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(.25, len, .1), mat); m.geometry.translate(0, len / 2, 0); return m; };
    const clock = new THREE.Group();
    clock.position.set(0, 10, -18.8);
    const big = hand(4.2, std('#1a120a')), small = hand(2.8, std('#1a120a'));
    clock.add(big, small);
    group.add(clock);
    updaters.push(t => { big.rotation.z = t * 1.2; small.rotation.z = t * .1; });
    piece(group, new THREE.PlaneGeometry(60, 30), std('#1a130c', { roughness: 1 }), 0, 10, -20);
  },
};

/* ---------------------------------------------------------------- Castelo de Obsidiana */
const castle = {
  id: 'castelo',
  name: 'Castelo de Obsidiana',
  tagline: 'Pilares de vidro negro e um trono colossal',
  sky: () => sky('#06030a', [[.5, .25, .45, 'rgba(255,42,74,.28)'], [.2, .6, .3, 'rgba(90,20,60,.35)'], [.8, .55, .3, 'rgba(90,20,60,.35)']], 40),
  fog: '#06030a',
  hemi: ['#c98aa8', '#05020a', .85],
  rim: '#ff2a4a',
  stars: true,
  dust: ['#ff2a4a', '#9b5cff'],
  floorGlow: .35,
  floor(g, S) {
    g.fillStyle = '#0e0a12'; g.fillRect(0, 0, S, S);
    const t = 96;
    for (let y = 0; y < S; y += t) for (let x = 0; x < S; x += t) {
      g.fillStyle = (x / t + y / t) % 2 ? '#15101b' : '#0b080f'; g.fillRect(x, y, t, t);
    }
    g.strokeStyle = 'rgba(255,42,74,.35)'; g.lineWidth = 3;
    for (let i = 0; i < 12; i++) { let x = rand(0, S), y = rand(0, S); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += rand(-90, 90); y += rand(-90, 90); g.lineTo(x, y); } g.stroke(); }
    floorRings(g, S, 'rgba(255,42,74,.95)', 'rgba(155,92,255,.6)');
  },
  build({ group, updaters }) {
    const glass = std('#120c18', { metalness: .9, roughness: .08, emissive: '#1a0510', emissiveIntensity: .4 });
    const crimson = new THREE.MeshBasicMaterial({ color: hdr('#ff2a4a', 2) });
    // pilares de vidro negro quebrados
    for (let i = 0; i < 10; i++) {
      const a = Math.PI * (1.02 + (i / 9) * .96), rad = 13;
      const h = rand(6, 13);
      const p = piece(group, new THREE.CylinderGeometry(.7, .85, h, 6), glass, Math.cos(a) * rad, h / 2, Math.sin(a) * rad);
      p.rotation.y = rand(0, 1);
      piece(group, new THREE.ConeGeometry(.8, rand(1, 2.4), 6), glass, Math.cos(a) * rad + rand(-.3, .3), h + .6, Math.sin(a) * rad).rotation.z = rand(-.4, .4);
      piece(group, new THREE.BoxGeometry(.06, h * .8, .06), crimson, Math.cos(a) * (rad - .72), h * .45, Math.sin(a) * (rad - .72));
    }
    // estandartes rasgados com as cores dos lutadores
    const cols = ['#ff7a52', '#ffd84a', '#3ec8ff', '#b18cff', '#74f0c4', '#ff5fd2', '#ff3b3b', '#2af0ff'];
    cols.forEach((c, i) => {
      const a = Math.PI * (1.08 + (i / 7) * .84), rad = 12.2;
      const tex = canvasTexture(128, 320, (g, w, h) => {
        g.fillStyle = c; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 0, w, h);
        g.clearRect(rand(10, 80), rand(150, 250), 40, 90);
        g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, h - rand(0, 60)); g.lineTo(w, h); g.fillStyle = '#000'; g.globalCompositeOperation = 'destination-out'; g.fill();
      });
      const b = piece(group, new THREE.PlaneGeometry(1.4, 3.6), new THREE.MeshStandardMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, roughness: .9 }), Math.cos(a) * rad, 7, Math.sin(a) * rad, { dynamic: true });
      b.lookAt(0, 7, 0);
      updaters.push(t => { b.rotation.z = Math.sin(t * 1.1 + i) * .05; });
    });
    // trono colossal de ferro e código
    const iron = std('#1a1520', { metalness: .9, roughness: .25 });
    piece(group, new THREE.BoxGeometry(8, 1, 5), iron, 0, .5, -16);
    piece(group, new THREE.BoxGeometry(6, 1.2, 3.6), iron, 0, 1.6, -16.2);
    piece(group, new THREE.BoxGeometry(6.4, 11, 1), iron, 0, 6.5, -17.8);
    for (const s of [-1, 1]) {
      piece(group, new THREE.BoxGeometry(.9, 2.4, 3.4), iron, s * 3.2, 2.8, -16.2);
      piece(group, new THREE.ConeGeometry(.5, 4, 6), iron, s * 2.8, 13.5, -17.8).rotation.z = s * -.25;
    }
    const code = canvasTexture(256, 512, (g, w, h) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ff2a4a'; g.font = '18px monospace';
      for (let y = 20; y < h; y += 22) g.fillText(['rm -rf /herois', 'onyx.reinar()', 'while(true)', 'git push --force', 'apagar(tudo)', '// sem volta'][Math.floor(rand(0, 6))], 12, y);
    });
    const screen = piece(group, new THREE.PlaneGeometry(4.6, 8.6), new THREE.MeshBasicMaterial({ map: code, color: hdr('#ffffff', 1.3), transparent: true, opacity: .85 }), 0, 6.6, -17.25, { dynamic: true });
    code.wrapS = code.wrapT = THREE.RepeatWrapping;
    code.needsUpdate = true;
    updaters.push((t) => { code.offset.y = (t * .05) % 1; screen.material.opacity = .7 + Math.sin(t * 2) * .15; });
    const eye = glowSprite('#ff2a4a', 3, 1.6);
    eye.position.set(0, 11.6, -17.2);
    group.add(eye);
    updaters.push(t => eye.scale.setScalar(2.6 + Math.sin(t * 1.5) * .4));
  },
};

/* ---------------------------------------------------------------- Santuário Celestial */
const sanctum = {
  id: 'santuario',
  name: 'A Adega Celestial',
  tagline: 'O santuário escondido de Onyx',
  sky: () => sky('#050308', [[.5, .3, .5, 'rgba(255,211,106,.3)'], [.15, .6, .35, 'rgba(155,92,255,.35)'], [.85, .6, .35, 'rgba(155,92,255,.35)']], 700),
  fog: '#050308',
  hemi: ['#fff1c4', '#120a20', 1.1],
  rim: '#ffd36a',
  stars: true,
  dust: ['#ffd36a', '#9b5cff', '#ffffff'],
  floorGlow: .55,
  floor(g, S) {
    // chão espelhado (preto com reflexo) e um círculo de runas
    const gr = g.createRadialGradient(S / 2, S / 2, 40, S / 2, S / 2, S * .6);
    gr.addColorStop(0, '#2a2140'); gr.addColorStop(1, '#07050d');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    const c = S / 2;
    g.strokeStyle = 'rgba(255,211,106,.65)'; g.lineWidth = 4;
    for (const r of [.4, .3]) { g.beginPath(); g.arc(c, c, S * r, 0, 7); g.stroke(); }
    g.fillStyle = 'rgba(255,211,106,.7)'; g.font = 'bold 40px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; g.save(); g.translate(c + Math.cos(a) * S * .35, c + Math.sin(a) * S * .35); g.rotate(a + Math.PI / 2); g.fillText('ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃ'[i % 12], 0, 0); g.restore(); }
    floorRings(g, S, 'rgba(255,211,106,.95)', 'rgba(155,92,255,.7)');
  },
  build({ group, updaters }) {
    const gold = std('#ffd36a', { metalness: 1, roughness: .2, emissive: '#6a4200', emissiveIntensity: .4 });
    const white = std('#f4efe2', { roughness: .3 });
    // anéis de runas girando no chão (um para cada lado)
    for (const [r, speed, color] of [[9.5, .12, '#ffd36a'], [7.6, -.2, '#9b5cff']]) {
      const ring = piece(group, new THREE.RingGeometry(r, r + .18, 120), new THREE.MeshBasicMaterial({ color: hdr(color, 1.8), transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, .1, 0, { dynamic: true });
      ring.rotation.x = -Math.PI / 2;
      updaters.push(t => { ring.rotation.z = t * speed; });
    }
    // pilares celestiais que pulsam
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * (1.02 + (i / 7) * .96), rad = 13.5;
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
      piece(group, new THREE.CylinderGeometry(.55, .7, 12, 16), white, x, 6, z);
      piece(group, new THREE.TorusGeometry(.75, .12, 8, 24), gold, x, 1, z).rotation.x = Math.PI / 2;
      const beam = piece(group, new THREE.CylinderGeometry(.3, .3, 30, 12, 1, true), new THREE.MeshBasicMaterial({ color: hdr(i % 2 ? '#9b5cff' : '#ffd36a', 1.5), transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false }), x, 26, z, { dynamic: true });
      updaters.push(t => { beam.material.opacity = .18 + Math.sin(t * 2 + i) * .1; });
    }
    // fileiras de barris dourados de energia
    for (let row = 0; row < 3; row++) {
      for (let i = -5; i <= 5; i++) {
        const x = i * 2.2 + row * 1.1, z = -15 - row * 2.6;
        piece(group, new THREE.CylinderGeometry(.7, .7, 1.5, 16), gold, x, .75, z).rotation.z = Math.PI / 2;
        piece(group, new THREE.CircleGeometry(.55, 16), new THREE.MeshBasicMaterial({ color: hdr('#fff3c4', 1.6) }), x + .76, .75, z).rotation.y = Math.PI / 2;
      }
    }
    // estrelas morrendo: brilhos que somem e voltam
    for (let i = 0; i < 14; i++) {
      const s = glowSprite(i % 3 ? '#ffd36a' : '#9b5cff', rand(1, 2.4), 1.4);
      s.position.set(rand(-20, 20), rand(8, 18), rand(-24, -12));
      group.add(s);
      const ph = rand(0, 6);
      updaters.push(t => { const k = (Math.sin(t * .5 + ph) + 1) / 2; s.scale.setScalar(.2 + k * 2.2); });
    }
  },
};

export const STORY_THEMES = [pier, furnace, gears, castle, sanctum];
addThemes(STORY_THEMES);
