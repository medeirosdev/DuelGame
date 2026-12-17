/* ==========================================================================
   O Bug do Sistema mexe na interface: embaralha os botões, estraga as cores da
   tela e abre janelas de erro do ParçaOS (sistema inventado) na frente do HUD.
   Cada janela que sobrar no fim do tempo tira vida de quem está jogando.
   ========================================================================== */

import { sfx } from './sfx.js';

const $ = sel => document.querySelector(sel);

const POPUPS = [
  ['Atualização obrigatória', 'Vai levar 7 horas. Pode ser agora?', 'Agora não'],
  ['Você é o visitante 1.000.000', 'Ganhou um vírus. Parabéns!', 'Dispensar'],
  ['Erro desconhecido', 'Na real a gente conhece, mas tem vergonha.', 'Entendi'],
  ['Bateria fraca', 'A sua também parece fraca.', 'Grosseria'],
  ['Cookies', 'Aceita cookies? Acabou o café.', 'Recusar'],
  ['Impressora', 'Não imprimiu. Nunca vai imprimir.', 'Já sabia'],
  ['Antivírus', 'Encontrei 1 ameaça: você.', 'Ignorar'],
  ['Segurança', 'Sua senha é fraca, igual ao seu ATK.', 'Magoou'],
  ['Pesquisa rápida', 'De 0 a 10, quanto dói apanhar?', 'Fechar'],
];

let closeAll = null;

/* Abre `n` janelas por `seconds`. Resolve com quantas ficaram abertas. */
export function popupAttack(n, seconds) {
  clearPopups();
  const layer = $('#popups');
  layer.hidden = false;
  layer.innerHTML = `<div class="pop-clock"><b>Feche as janelas!</b><i style="animation-duration:${seconds}s"></i></div>`;
  return new Promise(resolve => {
    let left = n, timer = 0;
    const end = () => { clearTimeout(timer); closeAll = null; layer.hidden = true; layer.innerHTML = ''; resolve(left); };
    closeAll = end;
    const list = [...POPUPS].sort(() => Math.random() - .5);
    for (let i = 0; i < n; i++) {
      setTimeout(() => {
        if (closeAll !== end) return;
        const [title, text, ok] = list[i % list.length];
        const w = document.createElement('div');
        const runner = i % 3 === 2; // uma em cada três foge do mouse uma vez
        w.className = 'os-window';
        const place = () => { w.style.left = `${8 + Math.random() * 60}%`; w.style.top = `${12 + Math.random() * 56}%`; };
        place();
        w.innerHTML = `<header><span>${title}</span><button type="button" aria-label="Fechar janela">✕</button></header><div class="os-body"><span class="os-icon" aria-hidden="true">!</span><p>${text}</p></div><footer><button type="button">${ok}</button></footer>`;
        let ran = !runner;
        w.addEventListener('pointerenter', e => { if (ran || e.pointerType === 'touch') return; ran = true; place(); sfx('boing'); });
        w.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
          if (w.dataset.gone) return;
          w.dataset.gone = '1'; sfx('click'); w.classList.add('is-out'); setTimeout(() => w.remove(), 160);
          if (--left === 0) end();
        }));
        layer.append(w);
        sfx('osError');
      }, i * 170);
    }
    timer = setTimeout(end, seconds * 1000);
  });
}
export function clearPopups() { closeAll?.(); }

/* 'invert' ou 'glitch'; null limpa. */
export function screenHack(kind) {
  document.body.classList.toggle('hack-invert', kind === 'invert');
  document.body.classList.toggle('hack-glitch', kind === 'glitch');
}

/* Muda os botões de lugar (os números do teclado acompanham a nova ordem). */
export function scrambleButtons(box) {
  const list = [...box.querySelectorAll('.ability:not([hidden])')];
  const before = list.map(b => b.getBoundingClientRect());
  const order = [...list].sort(() => Math.random() - .5);
  if (order.every((b, i) => b === list[i])) order.reverse();
  for (const b of order) box.append(b);
  order.forEach((b, i) => { const k = b.querySelector('.ability-key'); if (k) k.textContent = i + 1; });
  list.forEach((b, i) => {
    const r = b.getBoundingClientRect();
    b.animate([{ transform: `translate(${before[i].left - r.left}px, ${before[i].top - r.top}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.3,1.4,.5,1)' });
  });
  sfx('card');
}

/* Tela de pane do golpe especial: some sozinha. */
export function crashScreen() {
  const el = document.createElement('div');
  el.className = 'crash-screen';
  el.innerHTML = '<div class="crash-card"><b>🪲</b><h3>O ParçaOS foi tomar um café</h3><p>Culpando alguém do grupo… <em>0%</em></p><small>Se ele não voltar, chama o Anderson</small></div>';
  document.body.append(el);
  sfx('osError');
  let p = 0;
  const id = setInterval(() => { p = Math.min(100, p + Math.random() * 22); el.querySelector('em').textContent = `${Math.round(p)}%`; }, 110);
  setTimeout(() => { clearInterval(id); el.classList.add('is-out'); setTimeout(() => el.remove(), 260); }, 1150);
}
