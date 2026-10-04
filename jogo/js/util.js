/* Helpers compartilhados: vetores, tweens, texturas de canvas. */

import * as THREE from 'three';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = list => list[Math.floor(Math.random() * list.length)];
export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const ease = {
  linear: t => t,
  inQuad: t => t * t,
  inCubic: t => t * t * t,
  outQuad: t => 1 - (1 - t) * (1 - t),
  outCubic: t => 1 - Math.pow(1 - t, 3),
  inOut: t => (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  outBack: t => { const c = 2.2; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  outBounce: t => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375;
    return n * (t -= 2.625 / d) * t + .984375;
  },
};

/* Relógio do jogo: avança junto com a renderização e pode ser desacelerado
   (câmera lenta do replay). Tweens e esperas seguem este relógio. */
let simNow = 0;
let timeScale = 1;
export const getTimeScale = () => timeScale;
export function setTimeScale(scale) { timeScale = scale; }

const timers = new Set();
export const wait = ms => new Promise(resolve => { timers.add({ until: simNow + ms, resolve }); });

const tweens = new Set();
export function tween(ms, fn, e = ease.inOut) {
  return new Promise(resolve => {
    tweens.add({ start: simNow, ms, fn, e, resolve });
  });
}

/* Chamado a cada quadro com o tempo real decorrido (ms). */
export function updateTweens(realMs) {
  simNow += realMs * timeScale;
  for (const tw of tweens) {
    const t = Math.min(1, (simNow - tw.start) / tw.ms);
    tw.fn(tw.e(t), t);
    if (t >= 1) { tweens.delete(tw); tw.resolve(); }
  }
  for (const tm of timers) {
    if (simNow >= tm.until) { timers.delete(tm); tm.resolve(); }
  }
}

export const hdr = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const glowTexture = canvasTexture(128, 128, (g, w) => {
  const grad = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(.25, 'rgba(255,255,255,.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, w, w);
});
glowTexture.userData.shared = true;

export function glowSprite(color, scale, intensity = 2) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture, color: hdr(color, intensity), blending: THREE.AdditiveBlending,
    depthWrite: false, transparent: true,
  }));
  s.scale.setScalar(scale);
  return s;
}

/* Sprite com texto (Zzz, </>, kanji…) para efeitos. */
export function textSprite(text, color = '#ffffff', size = 1, font = '800 96px "Bricolage Grotesque", sans-serif') {
  const tex = canvasTexture(256, 256, (g, w) => {
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,.6)';
    g.strokeText(text, w / 2, w / 2);
    g.fillStyle = color; g.fillText(text, w / 2, w / 2);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.setScalar(size);
  return s;
}

/* Etiqueta larga (nome de enum, código…) em sprite. */
export function labelSprite(text, color = '#5ff0ff', height = .7) {
  const W = 1024, H = 150;
  const tex = canvasTexture(W, H, (g, w, h) => {
    g.font = 'bold 72px monospace';
    const tw = Math.min(w - 20, g.measureText(text).width + 60);
    const x = (w - tw) / 2;
    g.fillStyle = 'rgba(8,4,20,.88)';
    g.strokeStyle = color; g.lineWidth = 6;
    g.beginPath(); g.roundRect(x, 10, tw, h - 20, 24); g.fill(); g.stroke();
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(height * W / H, height, 1);
  return s;
}

/* Coroa dourada (Lord V, Floquinho e os supremos deles). */
export function makeCrown(scale = 1) {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: '#ffcc4d', metalness: .9, roughness: .25, emissive: '#7a4a00', emissiveIntensity: .5 });
  const gem = new THREE.MeshStandardMaterial({ color: '#e8203f', emissive: '#e8203f', emissiveIntensity: 1.2, roughness: .2 });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(.32, .36, .16, 28, 1, true), gold);
  band.material.side = THREE.DoubleSide;
  g.add(band);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(.07, .22, 8), gold);
    spike.position.set(Math.cos(a) * .32, .18, Math.sin(a) * .32);
    g.add(spike);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 6), gold);
    ball.position.set(Math.cos(a) * .32, .3, Math.sin(a) * .32);
    g.add(ball);
    const jewel = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 6), gem);
    jewel.position.set(Math.cos(a + Math.PI / 6) * .35, 0, Math.sin(a + Math.PI / 6) * .35);
    g.add(jewel);
  }
  g.scale.setScalar(scale);
  return g;
}

/* Celular: corpo, tela (textura opcional) e câmeras atrás. */
export function makePhone({ w = .3, h = .62, color = '#16181f', screen = null, glow = 1.2 } = {}) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, metalness: .7, roughness: .25 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * .1), bodyMat);
  g.add(body);
  const screenMat = screen
    ? new THREE.MeshBasicMaterial({ map: screen, color: hdr('#ffffff', glow) })
    : new THREE.MeshBasicMaterial({ color: hdr('#4d8dff', glow * .8) });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w * .9, h * .93), screenMat);
  face.position.z = w * .051;
  g.add(face);
  const lens = new THREE.MeshStandardMaterial({ color: '#05060a', metalness: .9, roughness: .1 });
  for (let i = 0; i < 3; i++) {
    const cam = new THREE.Mesh(new THREE.CylinderGeometry(w * .07, w * .07, w * .04, 14), lens);
    cam.rotation.x = Math.PI / 2;
    cam.position.set(-w * .3, h * .38 - i * w * .2, -w * .065);
    g.add(cam);
  }
  return g;
}

/* Tela azul com o logo, usada nos celulares que orbitam e caem. */
export const galaxyScreen = canvasTexture(128, 256, (g, w, h) => {
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0b1a6b'); grad.addColorStop(1, '#4d8dff');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff'; g.font = 'bold 17px sans-serif'; g.textAlign = 'center';
  g.fillText('SAMSUNG', w / 2, h / 2 + 6);
});
galaxyScreen.userData.shared = true;

export function dispose(obj) {
  obj.traverse(o => {
    o.geometry?.dispose();
    if (o.material) {
      [].concat(o.material).forEach(m => {
        if (m.map && !m.map.userData.shared) m.map.dispose();
        m.dispose();
      });
    }
  });
  obj.removeFromParent();
}
