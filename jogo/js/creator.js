/* ==========================================================================
   Criador de carta: foto, elemento, boneco 3D montado por peças e 4 poderes
   tirados das cartas dos amigos. Fica só neste navegador (localStorage) e joga
   nos modos sem internet.
   ========================================================================== */

import { CHARACTERS, ELEMENTS, setCustom } from './data.js';
import { V, loadImage } from './util.js';
import { sfx } from './sfx.js';

const $ = sel => document.querySelector(sel);
const KEY = 'duelo-criadas';
const MAX = 12;
const clean = (s, n) => String(s || '').replace(/[<>&"']/g, '').trim().slice(0, n);

/* Poderes que funcionam em qualquer boneco (os outros dependem do corpo do dono). */
const BODY_BOUND = new Set(['kingOfWorld', 'sharkBite', 'sharkAttack', 'hundredPunches', 'kamehameha', 'systemRestore', 'moonThrow', 'erpPortal']);
const OWNERS = CHARACTERS.filter(c => !c.hero && !c.hidden && !c.look.blocky);
export const LIBRARY = OWNERS.flatMap(c => c.abilities
  .filter(a => !BODY_BOUND.has(a.vfx) && !a.gamble)
  .map(a => ({ key: `${c.id}/${a.id}`, from: c, a })));
const power = key => LIBRARY.find(p => p.key === key);

const STATS = [
  { id: 'equilibrado', name: 'Equilibrado', hp: 108, atk: 12, def: 8, desc: 'Sem ponto fraco' },
  { id: 'tanque', name: 'Parede', hp: 138, atk: 10, def: 11, desc: 'Aguenta tudo, bate pouco' },
  { id: 'vidro', name: 'Canhão de vidro', hp: 84, atk: 16, def: 5, desc: 'Bate muito, cai fácil' },
];
const SKIN_TONES = ['#f3d2bd', '#e8b996', '#d39b74', '#b97f58', '#8d5a3b', '#5f3b28'];
const HAIR_COLORS = ['#15110f', '#4a2f1d', '#8a5a2b', '#e0b455', '#c9ccd6', '#c81e3a', '#5a8bff', '#3fe07a'];
const CLOTH = ['#17151b', '#f4f2ee', '#c5372e', '#ff8a3d', '#ffc53a', '#2f9a5f', '#2f7bff', '#23305a', '#8a2be2', '#ff5aa8'];
const HAIRS = [['short', 'Curto'], ['spiky', 'Espetado'], ['curly', 'Cacheado'], ['swept', 'Topete'], ['buzz', 'Raspado']];
const TOPS = [['tee', 'Camiseta'], ['hoodie', 'Moletom'], ['jacket', 'Jaqueta'], ['shirt', 'Camisa'], ['shortShirt', 'Manga curta'], ['shirtless', 'Sem camisa']];
const BODIES = [[.88, 'Magro'], [1.05, 'Normal'], [1.22, 'Forte'], [1.4, 'Gigante']];
const EXTRAS = [['shades', '🕶️ Óculos'], ['strawHat', '👒 Chapéu de palha'], ['topHat', '🎩 Cartola'], ['santaHat', '🎅 Gorro'], ['chefHat', '👨‍🍳 Chapéu de chef'], ['crown', '👑 Coroa'], ['headband', '🥷 Faixa'], ['headset', '🎧 Headset'], ['snorkel', '🤿 Snorkel'], ['lei', '🌺 Colar de flores'], ['chain', '⛓️ Corrente'], ['tie', '👔 Gravata'], ['bowTie', '🎀 Gravata-borboleta'], ['backpack', '🎒 Mochila'], ['katana', '⚔️ Katana'], ['floatie', '🛟 Boia'], ['neon', '🌈 Neon'], ['drone', '🚁 Drone'], ['skate', '🛹 Skate'], ['briefcase', '💼 Maleta']];
const HATS = ['strawHat', 'topHat', 'santaHat', 'chefHat', 'crown'];
const MAX_EXTRAS = 4;
const COLORS = { raio: ['#8a6a00', '#ffd84a', '#9fe8ff'], agua: ['#1d5fa8', '#3ec8ff', '#bdf2ff'], fogo: ['#c2412b', '#ff8a3d', '#ffe2b8'], cosmo: ['#5a4bd1', '#b18cff', '#74f0c4'], terra: ['#7a4f2c', '#e0a458', '#a8e07a'], sombra: ['#2a1248', '#a06bff', '#ff5aa8'] };

/* ---------------------------------------------------------------- guardar e montar */

const specs = () => { try { const x = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(x) ? x : []; } catch { return []; } };

function build(s) {
  const st = STATS.find(x => x.id === s.stats) || STATS[0], [primary, secondary, accent] = COLORS[s.element] || COLORS.raio;
  const moves = s.moves.map(power);
  if (moves.some(x => !x) || !s.photo) return null;
  return {
    id: s.id, custom: true, name: clean(s.name, 14) || 'Sem Nome', title: clean(s.title, 32) || 'Carta da casa',
    art: s.photo, face: { ...s.face }, cardPos: `${Math.round(s.face.cx * 100)}% ${Math.round(s.face.cy * 100)}%`,
    element: ELEMENTS[s.element] ? s.element : 'raio', colors: { primary, secondary, accent },
    look: { build: s.build, skin: s.skin, hair: s.hair, hairStyle: s.hairStyle, beard: s.beard ? s.hair : null, top: { type: s.top, color: s.top === 'shirtless' ? s.skin : s.topColor, inner: '#f4f1ea' }, pants: s.pants, shoes: '#f2f2f2', extras: [...s.extras] },
    hp: st.hp, atk: st.atk, def: st.def,
    abilities: moves.map(m => ({ ...m.a })),
  };
}

export function loadCustom() {
  const list = [];
  for (const s of specs()) { try { const c = build(s); if (c) list.push(c); } catch { /* carta estragada: ignora */ } }
  setCustom(list);
  return list;
}

const blank = () => ({
  id: null, name: '', title: '', element: 'raio', photo: null, face: { cx: .5, cy: .4, size: .5 }, stats: 'equilibrado',
  build: 1.05, skin: SKIN_TONES[1], hair: HAIR_COLORS[0], hairStyle: 'short', beard: false, top: 'tee', topColor: CLOTH[6], pants: CLOTH[7], extras: [],
  moves: [null, null, null, null],
});

/* ---------------------------------------------------------------- tela */

export function createCreator({ arena, toast, onClose, makeCard }) {
  let s = blank(), img = null, step = 0, token = 0, timer = 0;

  const slots = [
    { name: 'Golpe grátis', ok: a => a.cost === 0 }, { name: 'Poder', ok: a => a.cost > 0 && !a.ult },
    { name: 'Poder', ok: a => a.cost > 0 && !a.ult }, { name: 'Golpe supremo', ok: a => a.ult },
  ];
  let slot = 0;

  const chips = (key, list, { many = false, swatch = false } = {}) => `<div class="cr-chips${swatch ? ' is-swatch' : ''}">${list.map(([v, label]) => {
    const on = many ? s[key].includes(v) : s[key] === v;
    return `<button type="button" data-key="${key}" data-v="${v}" aria-pressed="${on}" ${swatch ? `style="--sw:${v}" aria-label="Cor ${v}"` : ''}>${swatch ? '' : label}</button>`;
  }).join('')}</div>`;
  const sw = list => list.map(c => [c, c]);

  function missing() {
    if (!s.photo) return 'Falta a foto';
    if (!clean(s.name, 14)) return 'Falta o nome';
    if (s.moves.some(m => !m)) return 'Faltam poderes';
    return null;
  }

  function render() {
    const list = specs();
    $('#cr-mine').innerHTML = `${list.map(x => `<button type="button" class="cr-mini${x.id === s.id ? ' is-on' : ''}" data-edit="${x.id}"><img src="${x.photo}" alt="">${clean(x.name, 14)}</button>`).join('')}<button type="button" class="cr-mini is-new" data-edit="">＋ Nova</button>`;
    $('#cr-mine').querySelectorAll('[data-edit]').forEach(b => { b.onclick = () => { sfx('click'); edit(list.find(x => x.id === b.dataset.edit)); }; });
    document.querySelectorAll('[data-cr-step]').forEach(b => { b.setAttribute('aria-selected', String(Number(b.dataset.crStep) === step)); });
    const box = $('#cr-form');
    if (step === 0) {
      box.innerHTML = `
        <div class="cr-photo">
          <canvas id="cr-canvas" width="260" height="260" aria-label="Enquadramento do rosto"></canvas>
          <div>
            <label class="btn cr-file">📷 ${s.photo ? 'Trocar foto' : 'Escolher foto'}<input type="file" id="cr-file" accept="image/*"></label>
            <p class="equip-sub">Arraste para deixar o rosto dentro do círculo. A foto não sai deste navegador.</p>
            <label class="field"><span>Zoom no rosto</span><input type="range" id="cr-zoom" min="0.12" max="1" step="0.01" value="${s.face.size}" ${s.photo ? '' : 'disabled'}></label>
          </div>
        </div>
        <div class="cr-two">
          <label class="field"><span>Nome</span><input id="cr-name" maxlength="14" value="${clean(s.name, 14)}" placeholder="Ex.: Tia Cleide"></label>
          <label class="field"><span>Apelido na carta</span><input id="cr-title" maxlength="32" value="${clean(s.title, 32)}" placeholder="Ex.: Rainha do Bingo"></label>
        </div>
        <p class="cr-label">Elemento</p>${chips('element', ['raio', 'agua', 'fogo', 'cosmo', 'terra', 'sombra'].map(e => [e, `${ELEMENTS[e].icon} ${ELEMENTS[e].name}`]))}`;
      photoTools();
      $('#cr-name').oninput = e => { s.name = e.target.value; syncSave(); preview(); };
      $('#cr-title').oninput = e => { s.title = e.target.value; preview(); };
    } else if (step === 1) {
      box.innerHTML = `
        <p class="cr-label">Corpo</p>${chips('build', BODIES)}
        <p class="cr-label">Pele</p>${chips('skin', sw(SKIN_TONES), { swatch: true })}
        <p class="cr-label">Cabelo</p>${chips('hairStyle', HAIRS)}${chips('hair', sw(HAIR_COLORS), { swatch: true })}
        ${chips('beard', [[true, '🧔 Com barba'], [false, 'Sem barba']])}
        <p class="cr-label">Roupa</p>${chips('top', TOPS)}${chips('topColor', sw(CLOTH), { swatch: true })}
        <p class="cr-label">Calça</p>${chips('pants', sw(CLOTH), { swatch: true })}
        <p class="cr-label">Acessórios <small>até ${MAX_EXTRAS}</small></p>${chips('extras', EXTRAS, { many: true })}`;
    } else {
      box.innerHTML = `
        <p class="cr-label">Estilo de luta</p><div class="cr-stats">${STATS.map(x => `<button type="button" data-key="stats" data-v="${x.id}" aria-pressed="${s.stats === x.id}"><b>${x.name}</b><small>${x.desc}</small><span>❤ ${x.hp} · ATK ${x.atk} · DEF ${x.def}</span></button>`).join('')}</div>
        <div class="cr-slots">${slots.map((x, i) => { const p = power(s.moves[i]); return `<button type="button" data-slot="${i}" aria-pressed="${slot === i}"><small>${x.name}</small><b>${p ? p.a.name : 'Escolher'}</b></button>`; }).join('')}</div>
        <div class="cr-powers">${LIBRARY.filter(p => slots[slot].ok(p.a)).map(p => `<button type="button" data-move="${p.key}" aria-pressed="${s.moves[slot] === p.key}" ${s.moves.includes(p.key) && s.moves[slot] !== p.key ? 'disabled' : ''}><b>${p.a.name}</b><em>${p.a.cost ? `${p.a.cost}✦` : 'grátis'}</em><small>${p.a.desc}</small><span>de ${p.from.name}</span></button>`).join('')}</div>`;
      box.querySelectorAll('[data-slot]').forEach(b => { b.onclick = () => { slot = Number(b.dataset.slot); sfx('click'); render(); }; });
      box.querySelectorAll('[data-move]').forEach(b => { b.onclick = () => { s.moves[slot] = b.dataset.move; sfx('card'); const next = s.moves.findIndex(m => !m); if (next >= 0) slot = next; render(); preview(); }; });
    }
    box.querySelectorAll('[data-key]').forEach(b => { b.onclick = () => set(b.dataset.key, b.dataset.v); });
    syncSave();
  }

  function syncSave() {
    const miss = missing();
    $('#cr-save').disabled = !!miss;
    $('#cr-save').textContent = miss || (s.id ? 'Salvar mudanças' : 'Criar carta');
    $('#cr-delete').hidden = !s.id;
  }

  function set(key, raw) {
    sfx('click');
    if (key === 'extras') {
      const has = s.extras.includes(raw);
      if (has) s.extras = s.extras.filter(x => x !== raw);
      else {
        if (HATS.includes(raw)) s.extras = s.extras.filter(x => !HATS.includes(x)); // um chapéu por cabeça
        if (s.extras.length >= MAX_EXTRAS) { sfx('denied'); toast(`No máximo ${MAX_EXTRAS} acessórios`); return; }
        s.extras.push(raw);
      }
    } else s[key] = key === 'build' ? Number(raw) : key === 'beard' ? raw === 'true' : raw;
    const top = $('#cr-form').scrollTop;
    render();
    $('#cr-form').scrollTop = top;
    preview();
  }

  /* ---- foto: recorte do rosto */
  function photoTools() {
    const c = $('#cr-canvas'), g = c.getContext('2d');
    const draw = () => {
      const S = c.width;
      g.fillStyle = '#160c26'; g.fillRect(0, 0, S, S);
      if (!img) { g.fillStyle = '#8f80ad'; g.font = '700 17px "Bricolage Grotesque", sans-serif'; g.textAlign = 'center'; g.fillText('Solte uma foto aqui', S / 2, S / 2); return; }
      const R = S * .36, k = R * 2 / (s.face.size * img.width); // o círculo é o rosto
      g.drawImage(img, S / 2 - s.face.cx * img.width * k, S / 2 - s.face.cy * img.height * k, img.width * k, img.height * k);
      g.save(); g.fillStyle = 'rgba(11,6,20,.62)'; g.beginPath(); g.rect(0, 0, S, S); g.arc(S / 2, S / 2, R, 0, Math.PI * 2, true); g.fill(); g.restore();
      g.strokeStyle = '#74f0c4'; g.lineWidth = 3; g.setLineDash([9, 7]); g.beginPath(); g.arc(S / 2, S / 2, R, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    };
    draw();
    const take = async file => {
      if (!file?.type.startsWith('image/')) return;
      try {
        const url = URL.createObjectURL(file), raw = await loadImage(url);
        // guarda pequena (cabe no localStorage) e sem os dados da câmera
        const k = Math.min(1, 640 / Math.max(raw.width, raw.height)), t = document.createElement('canvas');
        t.width = Math.round(raw.width * k); t.height = Math.round(raw.height * k);
        const tg = t.getContext('2d'); tg.fillStyle = '#fff'; tg.fillRect(0, 0, t.width, t.height); tg.drawImage(raw, 0, 0, t.width, t.height);
        URL.revokeObjectURL(url);
        s.photo = t.toDataURL('image/jpeg', .84);
        img = await loadImage(s.photo);
        s.face = { cx: .5, cy: img.height > img.width ? .36 : .42, size: Math.min(.9, .5 * img.height / img.width) };
        sfx('card'); render(); preview();
      } catch { toast('Não consegui abrir essa imagem'); }
    };
    $('#cr-file').onchange = e => take(e.target.files[0]);
    c.ondragover = e => e.preventDefault();
    c.ondrop = e => { e.preventDefault(); take(e.dataTransfer.files[0]); };
    let last = null;
    c.onpointerdown = e => { if (img) { last = e; c.setPointerCapture(e.pointerId); } };
    c.onpointerup = c.onpointercancel = () => { last = null; };
    c.onpointermove = e => {
      if (!last) return;
      const view = c.getBoundingClientRect().width, k = view * .72 / (s.face.size * img.width);
      s.face.cx = Math.min(1, Math.max(0, s.face.cx - (e.clientX - last.clientX) / k / img.width));
      s.face.cy = Math.min(1, Math.max(0, s.face.cy - (e.clientY - last.clientY) / k / img.height));
      last = e; draw(); preview();
    };
    $('#cr-zoom').oninput = e => { s.face.size = Number(e.target.value); draw(); preview(); };
  }

  /* ---- carta e boneco ao vivo */
  function preview() {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const me = ++token;
      const draft = build({ ...s, photo: s.photo || BLANK_FACE, moves: s.moves.map((m, i) => m || LIBRARY.filter(p => slots[i].ok(p.a) && !s.moves.includes(p.key))[i === 2 ? 1 : 0].key) });
      draft.id = `custom-previa-${me}`; // o rosto fica em cache por id
      const card = makeCard(draft);
      $('#cr-card').replaceChildren(card);
      const f = await arena.placeFighter(0, draft);
      arena.faces.delete(draft.id);
      if (me !== token) return;
      f.facing = .25; f.root.rotation.y = .25;
      shot();
    }, 180);
  }
  const shot = () => { const x = arena.homes[0].x, wide = innerWidth > 760; arena.cinema(V(x - (wide ? 1.35 : 0), 2.4, 6.4), V(x - (wide ? 1.75 : 0), wide ? 1.55 : .3, 0)); };

  async function edit(spec) {
    s = spec ? JSON.parse(JSON.stringify(spec)) : blank();
    img = s.photo ? await loadImage(s.photo).catch(() => null) : null;
    step = 0; slot = 0;
    render(); preview();
  }

  function open() {
    for (const el of document.querySelectorAll('.screen')) el.hidden = true;
    $('#screen-creator').hidden = false;
    document.body.classList.add('creating');
    arena.clear();
    edit(null);
  }
  function close() {
    token++;
    clearTimeout(timer);
    document.body.classList.remove('creating');
    $('#screen-creator').hidden = true;
    arena.cinema(null);
  }

  document.querySelectorAll('[data-cr-step]').forEach(b => { b.onclick = () => { step = Number(b.dataset.crStep); sfx('click'); render(); $('#cr-form').scrollTop = 0; }; });
  $('#cr-save').onclick = () => {
    if (missing()) return;
    const list = specs(), i = list.findIndex(x => x.id === s.id);
    if (i < 0 && list.length >= MAX) { toast(`Cabem ${MAX} cartas criadas. Apague uma para abrir espaço.`); return; }
    s.id ||= `custom-${Date.now().toString(36)}`;
    if (i >= 0) list[i] = s; else list.push(s);
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { toast('O navegador está sem espaço. Apague uma carta criada.'); return; }
    arena.faces.delete(s.id);
    loadCustom();
    sfx('chestUp', 2);
    toast(`${clean(s.name, 14)} entrou para o grupo!`);
    render();
  };
  $('#cr-delete').onclick = () => {
    const b = $('#cr-delete');
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Apagar mesmo?'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Apagar carta'; }, 2600); return; }
    localStorage.setItem(KEY, JSON.stringify(specs().filter(x => x.id !== s.id)));
    loadCustom(); sfx('denied'); edit(null);
  };
  $('#cr-back').onclick = () => { sfx('click'); close(); onClose(); };

  return { open, close };
}

/* Rosto provisório enquanto não tem foto. */
const BLANK_FACE = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 240;
  const g = c.getContext('2d');
  g.fillStyle = '#e8b996'; g.fillRect(0, 0, 240, 240); g.fillStyle = '#2a1a22';
  g.font = '800 150px "Bricolage Grotesque", sans-serif'; g.textAlign = 'center'; g.fillText('?', 120, 172);
  return c.toDataURL('image/jpeg', .8);
})();
