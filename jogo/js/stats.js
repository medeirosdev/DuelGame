/* ==========================================================================
   Hall da Fama: estatísticas deste navegador (localStorage) e do grupo inteiro
   (arquivo hall.json no servidor, /api/hall), mais os títulos que se liberam.

   A luta vai anotando num relatório (`track`) e só vale quando termina:
   quem sai no meio não mexe no placar.
   ========================================================================== */

import { CHARACTERS, baseId, byId, photoUrl } from './data.js';

const $ = sel => document.querySelector(sel);
const KEY = 'duelo-hall';
const esc = s => String(s ?? '').replace(/[<>&"']/g, '');

const empty = () => ({ v: 1, cards: {}, n: {}, best: null, got: [], title: null });
let hall = empty();
try { hall = { ...empty(), ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* sem storage */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(hall)); } catch { /* ok */ } };

/* ---------------------------------------------------------------- títulos */

const n = k => hall.n[k] || 0;
const card = (id, k) => hall.cards[id]?.[k] || 0;
export const TITLES = [
  { id: 'svcompras', icon: '🧾', name: 'Terror do SVCompras', desc: 'Vença 5 lutas com a Entidade ATM no time', now: () => card('atm', 'w'), goal: 5 },
  { id: 'vazio', icon: '🕳️', name: 'Sobrevivente do Vazio', desc: 'Derrote o Entity of Void', now: () => n('boss-void'), goal: 1 },
  { id: 'honra', icon: '🛡️', name: 'Mais Honrado que o Honrado', desc: 'Derrote O Honrado', now: () => n('boss-honrado'), goal: 1 },
  { id: 'suporte', icon: '🖥️', name: 'Suporte Técnico', desc: 'Derrote O Bug do Sistema', now: () => n('boss-bug'), goal: 1 },
  { id: 'regicida', icon: '👑', name: 'Regicida', desc: 'Derrote o Onyx no Modo História', now: () => n('story-onyx'), goal: 1 },
  { id: 'celestial', icon: '⚫', name: 'Sobrevivente do Celestial', desc: 'Derrote o Onyx Exaltado (Final Verdadeiro do Modo História)', now: () => n('story-exaltado') + n('boss-onyx-exaltado'), goal: 1 },
  { id: 'topo', icon: '🗼', name: 'Dono da Cobertura', desc: 'Chegue ao topo da Torre', now: () => n('tower'), goal: 1 },
  { id: 'campeao', icon: '🏆', name: 'Campeão do Grupo', desc: 'Vença um torneio', now: () => n('cups'), goal: 1 },
  { id: 'lapada', icon: '💥', name: 'Mão de Tijolo', desc: 'Cause 100 de dano num golpe só', now: () => hall.best?.dmg || 0, goal: 100 },
  { id: 'overkill', icon: '⚰️', name: 'Coveiro', desc: 'Faça 5 adversários irem de F (60 de dano além da vida)', now: () => n('overkillMe'), goal: 5 },
  { id: 'vacuo', icon: '🪝', name: 'Liso Demais', desc: 'Desvie de 3 golpes supremos', now: () => n('vacuo'), goal: 3 },
  { id: 'varreu', icon: '🧹', name: 'Faxineiro', desc: 'Vença 3 lutas sem perder nenhuma carta', now: () => n('sweep'), goal: 3 },
  { id: 'sexta', icon: '☄️', name: 'Deploy de Sexta às 18h', desc: 'Acerte a própria cara 3 vezes com o Deploy do Daniel', now: () => n('deployMe'), goal: 3 },
  { id: 'bomba', icon: '💣', name: 'Dedo Podre', desc: 'Encontre 3 bombas na caixa misteriosa', now: () => n('bombsMe'), goal: 3 },
  { id: 'caos', icon: '🎰', name: 'Agente do Caos', desc: 'Vença 3 drafts caóticos', now: () => n('drafts'), goal: 3 },
  { id: 'cientista', icon: '🧬', name: 'Cientista Maluco', desc: 'Vença com uma carta que você criou', now: () => n('custom'), goal: 1 },
  { id: 'estilista', icon: '👗', name: 'Estilista do Grupo', desc: 'Junte 5 variantes', now: () => n('skins'), goal: 5 },
  { id: 'veterano', icon: '🎖️', name: 'Veterano de Guerra', desc: 'Vença 50 lutas', now: () => n('wins'), goal: 50 },
];
const unlocked = t => t.now() >= t.goal;

/* O título escolhido, para mostrar no online. */
export const myTitle = () => { const t = TITLES.find(x => x.id === hall.title); return t && unlocked(t) ? t.id : null; };
export const titleName = id => { const t = TITLES.find(x => x.id === id); return t ? `${t.icon} ${t.name}` : ''; };

/* ---------------------------------------------------------------- relatório da luta */

let report = null;
export const track = {
  begin() { report = { cards: {}, n: {}, best: null, group: {} }; },
  /* k: w venceu · l perdeu · ko derrubou · f caiu */
  card(c, k) { const id = baseId(c); if (report) (report.cards[id] ||= {})[k] = (report.cards[id][k] || 0) + 1; },
  hit(dmg, who, move, foe, by) { if (report && (!report.best || dmg > report.best.dmg)) report.best = { dmg, who: who.name, move: move.name, foe: foe.name, by }; },
  mine(k, v = 1) { if (report) report.n[k] = (report.n[k] || 0) + v; },
  group(k, v = 1) { if (report) report.group[k] = (report.group[k] || 0) + v; },
  /* `me`: { name, won } ou null; `post`: este navegador é quem conta para o grupo. */
  finish({ me = null, post = true } = {}) {
    if (!report) return [];
    const r = report;
    report = null;
    for (const [id, x] of Object.entries(r.cards)) for (const [k, v] of Object.entries(x)) (hall.cards[id] ||= {})[k] = (hall.cards[id][k] || 0) + v;
    for (const src of [r.n, r.group]) for (const [k, v] of Object.entries(src)) hall.n[k] = n(k) + v;
    if (me) { hall.n.games = n('games') + 1; if (me.won) hall.n.wins = n('wins') + 1; }
    if (r.best && r.best.dmg > (hall.best?.dmg || 0)) hall.best = r.best;
    send(r, me, post);
    return news();
  },
};
/* Conquista fora de luta (torre, torneio, baú). Devolve os títulos novos. */
export function award(k, v = 1) { hall.n[k] = n(k) + v; return news(); }
export function record(k, v) { hall.n[k] = Math.max(n(k), v); store(); }
function news() {
  const list = TITLES.filter(t => unlocked(t) && !hall.got.includes(t.id));
  hall.got.push(...list.map(t => t.id));
  if (list.length && !hall.title) hall.title = list[0].id;
  store();
  return list;
}

const known = id => CHARACTERS.some(c => c.id === id);
function send(r, me, post) {
  const body = { me: me && { name: me.name, won: !!me.won } };
  if (post) {
    body.cards = Object.fromEntries(Object.entries(r.cards).filter(([id]) => known(id)));
    body.n = r.group;
    body.best = r.best;
  }
  fetch('/api/hall', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => { /* sem servidor: fica só o local */ });
}

/* ---------------------------------------------------------------- tela */

const sum = (cards, k) => Object.values(cards).reduce((t, x) => t + (x[k] || 0), 0);

function podium(cards, k, label) {
  const top = Object.entries(cards).filter(([id, x]) => byId(id) && x[k]).sort((a, b) => b[1][k] - a[1][k]).slice(0, 5);
  if (!top.length) return '<p class="hall-empty">Ainda sem registro.</p>';
  const max = top[0][1][k];
  return `<ol class="hall-rank">${top.map(([id, x]) => { const c = byId(id); return `<li style="--c:${c.colors.secondary};--w:${x[k] / max * 100}%"><img src="${photoUrl(c)}" alt="" style="object-position:${c.cardPos}"><b>${esc(c.name)}</b><span>${x[k]} ${label[x[k] === 1 ? 0 : 1]}</span></li>`; }).join('')}</ol>`;
}

function panel(h) {
  const total = k => h.n?.[k] || 0;
  const best = h.best;
  return `
    <div class="hall-cols">
      <section><h3>🏅 Quem mais venceu</h3>${podium(h.cards, 'w', ['vitória', 'vitórias'])}</section>
      <section><h3>🥊 Quem mais derrubou</h3>${podium(h.cards, 'ko', ['nocaute', 'nocautes'])}</section>
      <section><h3>🪦 Quem mais caiu</h3>${podium(h.cards, 'f', ['tombo', 'tombos'])}</section>
    </div>
    <div class="hall-record">${best ? `<span>💥 Maior lapada</span><b>${best.dmg}</b><p>${esc(best.who)} com <em>${esc(best.move)}</em> em cima de ${esc(best.foe)}${best.by ? ` · ${esc(best.by)}` : ''}</p>` : '<span>💥 Maior lapada</span><p>Ninguém bateu forte ainda.</p>'}</div>
    <dl class="hall-nums">
      <div><dt>Deploy na própria cara</dt><dd>${total('deploySelf')}</dd></div>
      <div><dt>Caixas quebradas</dt><dd>${total('boxes')}</dd></div>
      <div><dt>Bombas na caixa</dt><dd>${total('bombs')}</dd></div>
      <div><dt>Foi de F</dt><dd>${total('overkill')}</dd></div>
      <div><dt>Cartas caídas</dt><dd>${sum(h.cards, 'f')}</dd></div>
      ${h.players ? '' : `<div><dt>Suas vitórias</dt><dd>${total('wins')}/${total('games')}</dd></div><div><dt>Melhor andar da Torre</dt><dd>${total('towerBest')}</dd></div>`}
    </dl>
    ${h.players ? `<section class="hall-players"><h3>👥 Jogadores</h3>${h.players.length ? `<ol>${h.players.map(p => `<li><b>${esc(p.name)}</b><span>${p.w} de ${p.g}</span></li>`).join('')}</ol>` : '<p class="hall-empty">Ninguém terminou uma luta ainda.</p>'}</section>` : ''}`;
}

let tab = 'eu';
export async function showHall(onPick) {
  const draw = async () => {
    document.querySelectorAll('[data-hall]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.hall === tab)));
    const box = $('#hall-body');
    if (tab === 'eu') box.innerHTML = panel(hall);
    else if (tab === 'titulos') {
      box.innerHTML = `<p class="equip-sub">Clique num título liberado para usar no online. Ele aparece junto do seu nome.</p><div class="hall-titles">${TITLES.map(t => {
        const ok = unlocked(t), now = Math.min(t.now(), t.goal);
        return `<button type="button" data-title="${t.id}" class="title-tile${ok ? ' is-ok' : ''}" aria-pressed="${hall.title === t.id && ok}" ${ok ? '' : 'disabled'}><span>${ok ? t.icon : '🔒'}</span><b>${t.name}</b><small>${t.desc}</small><i style="--w:${now / t.goal * 100}%"></i></button>`;
      }).join('')}</div>`;
      box.querySelectorAll('[data-title]').forEach(b => { b.onclick = () => { hall.title = hall.title === b.dataset.title ? null : b.dataset.title; store(); onPick?.(); draw(); }; });
    } else {
      box.innerHTML = '<p class="hall-empty">Buscando o placar do grupo…</p>';
      try {
        const res = await fetch('/api/hall', { cache: 'no-store' });
        if (!res.ok) throw new Error();
        const h = await res.json();
        if (tab !== 'grupo') return;
        box.innerHTML = panel({ ...h, best: h.best?.[0] || null });
      } catch { if (tab === 'grupo') box.innerHTML = '<p class="hall-empty">O placar do grupo fica no servidor do jogo. Abra pelo link de quem está hospedando.</p>'; }
    }
  };
  document.querySelectorAll('[data-hall]').forEach(b => { b.onclick = () => { tab = b.dataset.hall; onPick?.(); draw(); }; });
  await draw();
}
