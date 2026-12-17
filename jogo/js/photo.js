/* ==========================================================================
   Modo foto da tela final: gira a câmera em volta de quem venceu, escolhe a
   pose e a legenda, e salva a imagem (ou compartilha direto, no celular).
   ========================================================================== */

import * as THREE from 'three';
import { V } from './util.js';
import { EMOTES } from './emotes.js';
import { sfx } from './sfx.js';

const $ = sel => document.querySelector(sel);

export function createPhoto(arena, toast) {
  const ui = $('#photo'), pad = $('#photo-pad');
  let cam = null, winner = null, back = null, data = null;

  const aim = () => {
    if (!cam || !winner) return;
    const c = winner.home.clone().add(V(0, 1.55 + cam.lift, 0));
    arena.cinema(c.clone().add(V(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)).multiplyScalar(cam.dist)), c);
  };

  $('#photo-poses').innerHTML = EMOTES.map(e => `<button type="button" class="btn" data-pose="${e.id}" title="${e.name}" aria-label="${e.name}">${e.icon}</button>`).join('') + '<button type="button" class="btn" data-pose="vitoria" title="Comemorar" aria-label="Comemorar">🙌</button>';
  $('#photo-poses').querySelectorAll('button').forEach(b => { b.onclick = () => pose(b.dataset.pose); });
  function pose(id) {
    if (!winner) return;
    if (id !== 'vitoria') { winner.emote(id); return; }
    winner.stopEmote();
    if (!winner.posing) winner.celebrate();
  }

  const points = new Map();
  let pinch = 0;
  pad.addEventListener('pointerdown', e => { pad.setPointerCapture(e.pointerId); points.set(e.pointerId, e); pinch = 0; });
  for (const t of ['pointerup', 'pointercancel']) pad.addEventListener(t, e => { points.delete(e.pointerId); pinch = 0; });
  pad.addEventListener('pointermove', e => {
    const last = points.get(e.pointerId);
    if (!last || !cam) return;
    const dx = e.clientX - last.clientX, dy = e.clientY - last.clientY;
    points.set(e.pointerId, e);
    if (points.size === 2) { // pinça: aproxima
      const [a, b] = [...points.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (pinch) zoom((pinch - d) * .02);
      pinch = d;
      return;
    }
    cam.yaw -= dx * .008;
    cam.pitch = THREE.MathUtils.clamp(cam.pitch + dy * .005, -.12, 1.1);
    aim();
  });
  const zoom = d => { if (!cam) return; cam.dist = THREE.MathUtils.clamp(cam.dist + d, 2.6, 11); aim(); };
  pad.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY * .005); }, { passive: false });
  addEventListener('keydown', e => {
    if (ui.hidden || e.target.matches?.('input')) return;
    const step = { ArrowLeft: [-.14, 0], ArrowRight: [.14, 0], ArrowUp: [0, .08], ArrowDown: [0, -.08] }[e.key];
    if (step) { e.preventDefault(); cam.yaw += step[0]; cam.pitch = THREE.MathUtils.clamp(cam.pitch + step[1], -.12, 1.1); aim(); }
    if (e.key === 'Escape') close();
  });

  /* `fighter`: quem aparece; `info`: { caption, sub } que vai escrito na foto. */
  function open(fighter, info, onClose) {
    if (!fighter) { toast('Ninguém ficou de pé para a foto'); return; }
    winner = fighter; back = onClose; data = info;
    cam = { yaw: fighter.facing, pitch: .12, dist: 5.2, lift: 0 };
    $('#photo-caption').value = info.caption;
    ui.hidden = false;
    document.body.classList.add('photo-mode');
    aim();
    pose('vitoria');
  }
  function close() {
    if (ui.hidden) return;
    ui.hidden = true;
    document.body.classList.remove('photo-mode');
    winner?.stopEmote();
    winner = cam = null;
    arena.cinema(null);
    back?.(); back = null;
  }

  async function save() {
    const src = arena.snapshot(), W = src.width, H = src.height, u = Math.min(W, H) / 100;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    const grad = g.createLinearGradient(0, H * .66, 0, H); grad.addColorStop(0, 'rgba(11,6,20,0)'); grad.addColorStop(1, 'rgba(11,6,20,.9)');
    g.fillStyle = grad; g.fillRect(0, H * .66, W, H * .34);
    const font = (px, w = 800) => `${w} ${px}px "Bricolage Grotesque", sans-serif`;
    const fit = (text, px, max, w) => { g.font = font(px, w); const k = Math.min(1, max / g.measureText(text).width); g.font = font(px * k, w); };
    const caption = $('#photo-caption').value.trim();
    if (caption) { fit(caption, 9 * u, W * .9); g.fillStyle = '#fff'; g.fillText(caption, 5 * u, H - 10.5 * u); }
    fit(data.sub, 3.2 * u, W * .62, 600); g.fillStyle = '#d9cfee'; g.fillText(data.sub, 5 * u, H - 5 * u);
    g.textAlign = 'right'; g.font = font(3.4 * u); g.fillStyle = '#74f0c4'; g.fillText('Duelo dos Parças', W - 5 * u, H - 5 * u);
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = .7 * u; g.strokeRect(2 * u, 2 * u, W - 4 * u, H - 4 * u);
    sfx('shutter');
    arena.flash('#ffffff', .9, 450);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .92));
    const name = `duelo-${data.file}.jpg`, file = new File([blob], name, { type: 'image/jpeg' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Duelo dos Parças' }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Foto salva! Agora é mandar no grupo.');
  }
  $('#photo-save').onclick = save;
  $('#photo-close').onclick = () => { sfx('click'); close(); };

  return { open, close };
}
