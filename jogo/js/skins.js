/* ==========================================================================
   Variantes (skins): mesma carta, mesmos números; muda a roupa do boneco 3D e
   um detalhe da carta holográfica. Saem dos baús e ficam no localStorage.
   ========================================================================== */

import { byId } from './data.js';

const KEY = 'duelo-skins';

export const SKINS = [
  { id: 'daniel-ferias', char: 'daniel', name: 'Daniel de Férias', title: 'Fora do escritório até segunda', icon: '🏖️', color: '#ff9a3d',
    look: { top: { type: 'shortShirt', color: '#ff6f52' }, pants: '#f2c14e', shoes: '#e2a982', extras: ['shades', 'strawHat', 'lei', 'floatie'] }, colors: { primary: '#ff7a3d', secondary: '#ffd84a', accent: '#3ec8ff' } },
  { id: 'thiago-churras', char: 'thiago', name: 'Thiago Churrasqueiro', title: 'Agora o fio é de linguiça', icon: '🍖', color: '#ff5a3d',
    look: { top: { type: 'tee', color: '#f4f2ee' }, pants: '#2d3442', shoes: '#f2f2f2', apron: '#c5372e', extras: ['apron', 'chefHat'] }, colors: { secondary: '#ff7a3d', accent: '#ffe2b8' } },
  { id: 'medeiros-pijama', char: 'medeiros', name: 'Medeiros de Pijama', title: 'Home office desde 2020', icon: '😴', color: '#7fa8ff',
    look: { top: { type: 'shirt', color: '#86a9f0' }, pants: '#86a9f0', shoes: '#ff9ad0', cap: '#4a63c8', extras: ['santaHat', 'lanyard'] }, colors: { primary: '#3a4fa8', secondary: '#9fc0ff', accent: '#ffe2b8' } },
  { id: 'aoki-samurai', char: 'aoki', name: 'Aoki Samurai', title: '青木 · O Último do Prazo', icon: '⚔️', color: '#e0433d',
    look: { top: { type: 'jacket', color: '#7a1524', inner: '#f4f1ea' }, pants: '#1b1420', shoes: '#c79a5b', extras: ['headband', 'katana', 'waterOrbs'] }, colors: { primary: '#7a1524', secondary: '#ff6a5d' } },
  { id: 'paulo-serio', char: 'paulo', name: 'Paulo Modo Sério', title: 'Ninguém sai antes das 18h', icon: '🕶️', color: '#c9ccd6',
    look: { hairStyle: 'swept', top: { type: 'jacket', color: '#0d0e14', inner: '#f4f4f6' }, pants: '#0d0e14', shoes: '#050507', tie: '#0a0a0d', extras: ['tie', 'briefcase', 'shades'] }, colors: { primary: '#20222c', secondary: '#c9ccd6', accent: '#ffffff' } },
  { id: 'atm-natal', char: 'atm', name: 'ATM de Natal', title: 'Fechamento de fim de ano', icon: '🎄', color: '#3fe07a',
    look: { extras: ['santaHat'] }, colors: { secondary: '#3fe07a', accent: '#ff3b4f' } },
  { id: 'lordv-gala', char: 'lordv', name: 'Lord V de Gala', title: 'Convidado de honra das sombras', icon: '🎩', color: '#b18cff',
    look: { top: { type: 'jacket', color: '#f2eee6', inner: '#17151b' }, pants: '#17151b', tie: '#8a2be2', extras: ['topHat', 'bowTie', 'controller'] }, colors: { secondary: '#d9b8ff', accent: '#ffc53a' } },
  { id: 'floquinho-dourado', char: 'floquinho', name: 'Floquinho Dourado', title: 'Estátua viva do Rei', icon: '🏆', color: '#ffc53a',
    look: { skin: '#ffc53a', extras: ['gold', 'crown', 'cape', 'shades'] }, colors: { primary: '#a86a00', secondary: '#ffd84a', accent: '#fff3c4' } },
  { id: 'altieres-mergulho', char: 'altieres', name: 'Altieres Mergulhador', title: 'O celular caiu na piscina', icon: '🤿', color: '#3ec8ff',
    look: { top: { type: 'tee', color: '#10384a' }, pants: '#10384a', shoes: '#ff8a1f', extras: ['snorkel', 'phone', 'phones'] }, colors: { primary: '#0d4a6a', secondary: '#4fe0ff', accent: '#ff8a1f' } },
  { id: 'lucas-terno', char: 'lucas', name: 'Lucas de Terno', title: 'Primeira entrevista de emprego', icon: '💼', color: '#5aa2ff',
    look: { top: { type: 'jacket', color: '#23305a', inner: '#f4f4f6' }, pants: '#23305a', shoes: '#141014', tie: '#ffd84a', extras: ['tie', 'skate', 'shades'] }, colors: { primary: '#23305a', secondary: '#7fb2ff' } },
  { id: 'tuba-boia', char: 'tuba', name: 'Tuba de Boia', title: 'Tem medo de água funda', icon: '🛟', color: '#ff4f7d',
    look: { extras: ['floatie', 'shades'] }, colors: { secondary: '#ff9ac0', accent: '#ffffff' } },
  { id: 'joao-natal', char: 'joao', name: 'João de Natal', title: 'Esse ano vai, Vascão', icon: '🎅', color: '#ff4d5e',
    look: { pants: '#b3122e', extras: ['vasco', 'santaHat'] }, colors: { secondary: '#ff5f6d', accent: '#ffffff' } },
  { id: 'leo-preta', char: 'leo', name: 'Leo-San Faixa Preta', title: 'Mestre do 10º dan', icon: '🥋', color: '#ff5d5d',
    look: { top: { type: 'jacket', color: '#17171e', inner: '#17171e' }, pants: '#17171e', belt: '#d81f35', extras: ['dobok', 'headband', 'katana'] }, colors: { primary: '#14141c', secondary: '#ff6a6a' } },
  { id: 'econogui-magnata', char: 'econogui', name: 'EconoGui Magnata', title: 'Dono do Banco Imaginário', icon: '💰', color: '#ffd84a',
    look: { top: { type: 'jacket', color: '#1d4a34', inner: '#f4f1ea' }, pants: '#17131f', shoes: '#0d0d0f', tie: '#ffc53a', extras: ['topHat', 'bowTie', 'briefcase'] }, colors: { secondary: '#ffd84a', accent: '#74f0c4' } },
  { id: 'alexlei-chef', char: 'alexlei', name: 'Alex Lei Chef', title: 'O drone entrega em 10 minutos', icon: '👨‍🍳', color: '#ff8a3d',
    look: { top: { type: 'shirt', color: '#fbfaf6' }, pants: '#2a2f3a', shoes: '#111111', extras: ['chefHat', 'drone'] }, colors: { secondary: '#ffb03a', accent: '#ff5a1f' } },
  { id: 'anderson-neon', char: 'anderson', name: 'Anderson Neon', title: 'RGB dá mais FPS', icon: '🌈', color: '#2af0ff',
    look: { hair: '#2af0ff', hairStyle: 'spiky', top: { type: 'hoodie', color: '#14101f' }, pants: '#14101f', neon: '#ff2fd0', extras: ['neon', 'shades', 'powerCord'] }, colors: { primary: '#5a0f8a', secondary: '#2af0ff', accent: '#ff2fd0' } },
];
/* Variante Obsidiana: prêmio do Final Verdadeiro do Modo História, vale para qualquer carta. */
const obsidian = new Map();
function obsidianOf(charId) {
  const c = byId(charId);
  if (!c) return undefined;
  if (!obsidian.has(charId)) obsidian.set(charId, {
    id: `obsidiana-${charId}`, char: charId, name: `${c.name} de Obsidiana`, title: 'Sobrevivente do Celestial', icon: '⚫', color: '#ff2a4a', story: true,
    look: { shade: true }, colors: { primary: '#1a0a14', secondary: '#ff2a4a', accent: '#ffd84a' },
  });
  return obsidian.get(charId);
}
export const skinById = id => SKINS.find(s => s.id === id) || (typeof id === 'string' && id.startsWith('obsidiana-') ? obsidianOf(id.slice(10)) : undefined);
/* As de baú, mais a Obsidiana de quem já ganhou. */
export const skinsOf = charId => [...SKINS.filter(s => s.char === charId), ...(load().own.includes(`obsidiana-${charId}`) ? [obsidianOf(charId)] : [])];
export const allSkins = () => [...SKINS, ...load().own.filter(id => id.startsWith('obsidiana-')).map(skinById).filter(Boolean)];

/* O personagem vestido. Guarda o resultado: a luta compara personagens por referência. */
const made = new Map();
export function skinned(char, skinId) {
  const s = skinById(skinId);
  if (!s || s.char !== char.id) return char;
  if (!made.has(skinId)) {
    made.set(skinId, { ...char, name: char.name, title: s.title, skin: s, look: { ...char.look, ...s.look }, colors: { ...char.colors, ...s.colors } });
  }
  return made.get(skinId);
}

const load = () => {
  try { const x = JSON.parse(localStorage.getItem(KEY)); return { own: (x?.own || []).filter(skinById), on: x?.on || {} }; } catch { return { own: [], on: {} }; }
};
const store = x => { try { localStorage.setItem(KEY, JSON.stringify(x)); } catch { /* sem storage */ } };

export const ownedSkins = () => load().own;
export function grantSkin(id) {
  const s = skinById(id);
  if (!s) return null;
  const x = load();
  if (!x.own.includes(id)) { x.own.push(id); store(x); }
  return s;
}
export function wearing(charId) { const { own, on } = load(); return own.includes(on[charId]) ? on[charId] : null; }
export function wear(charId, skinId) { const x = load(); if (skinId) x.on[charId] = skinId; else delete x.on[charId]; store(x); }
export const outfits = ids => Object.fromEntries(ids.map(id => [id, wearing(id)]).filter(([, s]) => s));

/* O que veio do amigo: só vale variante que existe, no personagem certo. */
export const validOutfits = (ids, raw) => Object.fromEntries(ids.filter(id => skinById(raw?.[id])?.char === id).map(id => [id, raw[id]]));
export const dressed = (id, outfit) => skinned(byId(id), outfit?.[id]);

/* Chance (%) de o baú trazer uma variante nova, por nível do baú. */
export const SKIN_CHANCE = [3, 8, 20, 45, 100];
export function rollSkin(level) {
  const x = load(), left = SKINS.filter(s => !x.own.includes(s.id));
  if (!left.length || Math.random() * 100 >= SKIN_CHANCE[level]) return null;
  const s = left[Math.floor(Math.random() * left.length)];
  x.own.push(s.id);
  store(x);
  return s;
}
