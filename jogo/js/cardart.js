/* ==========================================================================
   Visual das cartas de power-up: uma ilustração vetorial por carta, o cenário
   de cada tipo e a moldura de cada raridade. Tudo desenhado por código.

   As ilustrações usam uma área de 200×130 e os atalhos abaixo: cada cor vira
   um degradê próprio (claro em cima, escuro embaixo), guardado uma vez só no
   <svg id="pc-defs"> da página.
   ========================================================================== */

import { CARDS, CARD_KINDS, RARITY } from './cards.js';

const INK = '#1a0d2b';
const grads = new Map();

const mix = (hex, to, k) => {
  const v = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const a = v(hex), b = v(to);
  return `#${a.map((x, i) => Math.round(x + (b[i] - x) * k).toString(16).padStart(2, '0')).join('')}`;
};
function G(color) {
  if (color[0] !== '#') return color;
  const id = `pc${color.slice(1)}`;
  grads.set(id, `<linearGradient id="${id}" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="${mix(color, '#ffffff', .35)}"/><stop offset=".5" stop-color="${color}"/><stop offset="1" stop-color="${mix(color, '#1a0530', .42)}"/></linearGradient>`);
  return `url(#${id})`;
}

/* ---- atalhos de desenho (contorno escuro, como adesivo) */
const out = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const P = (d, color, x = '') => `<path d="${d}" fill="${G(color)}" ${out} ${x}/>`;
const C = (x, y, r, color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${G(color)}" ${out}/>`;
const E = (x, y, rx, ry, color) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${G(color)}" ${out}/>`;
const R = (x, y, w, h, r, color) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${G(color)}" ${out}/>`;
const F = (d, color, o = 1) => `<path d="${d}" fill="${color}" opacity="${o}"/>`;                      // sem contorno
const D = (x, y, r, color, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" opacity="${o}"/>`;
const L = (d, color = INK, w = 3, o = 1) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${o}"/>`;
const W = (d, color, w) => L(d, INK, w + 5) + L(d, color, w);                                            // cabo com contorno
const H = (d, w = 4, o = .6) => L(d, '#ffffff', w, o);                                                   // brilho
const T = (s, x, y, size, color = '#ffffff', x2 = '') => `<text x="${x}" y="${y}" font-size="${size}" font-weight="900" text-anchor="middle" fill="${color}" ${x2}>${s}</text>`;
const g = (t, ...a) => `<g transform="${t}">${a.join('')}</g>`;
const rot = (deg, ...a) => g(`rotate(${deg} 100 62)`, ...a);
const star = (x, y, r, color = '#fff6c8') => F(`M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`, color);
const bolt = (x, y, k, color = '#ffd84a') => g(`translate(${x} ${y}) scale(${k})`, P('M6 -24L-14 4H-1L-7 24L15 -6H2Z', color));
const flame = (x, y, k) => g(`translate(${x} ${y}) scale(${k})`, P('M0 -30C16 -14 20 -4 18 8C17 20 8 26 0 26C-10 26 -19 18 -18 6C-17 -2 -10 -4 -9 -14C-3 -10 -2 -18 0 -30Z', '#ff6a1f'), F('M1 -8C8 2 10 8 8 15C6 21 -6 21 -8 14C-9 8 -2 4 1 -8Z', '#ffe27a'));
const face = (x, y, k, mood = 'ok') => g(`translate(${x} ${y}) scale(${k})`,
  mood === 'sono' ? L('M-13 -2Q-9 3 -5 -2M5 -2Q9 3 13 -2') : mood === 'bravo' ? D(-8, 0, 3, INK) + D(8, 0, 3, INK) + L('M-15 -9L-4 -4M15 -9L4 -4') : D(-8, 0, 3.2, INK) + D(8, 0, 3.2, INK) + D(-7, -1, 1.1, '#fff') + D(9, -1, 1.1, '#fff'),
  mood === 'bravo' ? L('M-7 13Q0 6 7 13') : mood === 'sono' ? `<ellipse cx="0" cy="10" rx="3.5" ry="4.5" fill="${INK}"/>` : L('M-7 7Q0 14 7 7'));
const heart = (x, y, k, color = '#ff4f7a') => g(`translate(${x} ${y}) scale(${k})`, P('M0 18C-26 0 -20 -18 -9 -18C-3 -18 0 -13 0 -10C0 -13 3 -18 9 -18C20 -18 26 0 0 18Z', color), H('M-13 -8Q-11 -12 -7 -12', 3));
const drop = (x, y, k, color) => g(`translate(${x} ${y}) scale(${k})`, P('M0 -16C8 -4 11 1 11 7A11 11 0 0 1 -11 7C-11 1 -8 -4 0 -16Z', color), H('M-5 8Q-4 12 -1 13', 2.5));
const flake = (x, y, r, w = 4, color = '#e8fbff') => g(`translate(${x} ${y})`, ...[0, 60, 120].map(a => `<g transform="rotate(${a})">${L(`M0 ${-r}V${r}M${-r * .3} ${-r * .85}L0 ${-r * .55}L${r * .3} ${-r * .85}M${-r * .3} ${r * .85}L0 ${r * .55}L${r * .3} ${r * .85}`, color, w)}</g>`));
const phone = (...a) => R(68, 8, 64, 104, 11, '#39304f') + `<rect x="74" y="17" width="52" height="84" rx="5" fill="#12233f"/>` + D(100, 106, 2.6, '#8d84a8') + a.join('');
const cardBack = (x, y, deg, color) => g(`translate(${x} ${y}) rotate(${deg})`, R(-19, -27, 38, 54, 6, color), `<rect x="-13" y="-21" width="26" height="42" rx="3" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2"/>`, star(0, 0, 10, '#fff'));
const mug = (x, y, k, flip = 1) => g(`translate(${x} ${y}) scale(${k * flip} ${k})`, L('M20 -10H32Q38 -10 38 -2V12Q38 20 30 20H20', INK, 12), L('M20 -10H32Q38 -10 38 -2V12Q38 20 30 20H20', '#fff3d0', 6), R(-22, -22, 44, 56, 6, '#ffb52e'), L('M-10 -6V24M2 -6V24M13 -6V24', '#ffe9a8', 4, .7), P('M-26 -18Q-28 -32 -15 -31Q-10 -42 2 -36Q14 -42 18 -31Q30 -30 26 -18Q18 -10 12 -17Q6 -6 0 -16Q-10 -8 -14 -16Q-22 -11 -26 -18Z', '#fffaf0'));

const ART = {
  // ---- dano
  pimenta: () => rot(-18, P('M62 46C62 34 78 28 88 36C104 50 124 62 150 58C146 84 108 96 84 80C70 71 62 60 62 46Z', '#ff3d2e'), H('M74 48Q84 66 108 72', 5), P('M62 46C60 36 72 28 86 35C82 42 78 40 75 47C71 42 68 47 62 46Z', '#4fbf4a'), W('M71 34Q64 24 70 16', '#3f9a3d', 5)) + flame(152, 40, .7) + flame(50, 88, .5),
  turbo: () => L('M8 50H40M2 66H34M14 82H42', '#ffffff', 4, .55) + P('M44 78L56 58Q78 54 88 42H122Q136 54 150 60Q172 62 174 80L168 90H50Z', '#ff3d2e') + P('M92 58L98 48H117L130 59Z', '#9fe6ff') + P('M40 48H66V56H58L56 64H48Z', '#39304f') + C(74, 90, 14, '#39304f') + D(74, 90, 6, '#d9d4ea') + C(148, 90, 14, '#39304f') + D(148, 90, 6, '#d9d4ea') + H('M100 68H140', 4) + g('translate(40 82) rotate(-90)', flame(0, 0, .6)),
  prego: () => rot(28, P('M92 34H108L104 96L100 112L96 96Z', '#b9855c'), E(100, 30, 22, 8, '#c98a5a'), L('M97 48L100 54M103 66L99 72M97 82L101 86', '#6e3d1d', 4), H('M96 42V74', 3)) + star(150, 34, 12) + star(52, 92, 8),
  chave: () => rot(38, P('M90 44H110V108Q110 118 100 118Q90 118 90 108Z', '#8fa3c4'), P('M78 8Q66 18 72 36Q80 50 100 50Q120 50 128 36Q134 18 122 8V28L112 36H88L78 28Z', '#b9cbe6'), D(100, 106, 4, INK), H('M95 56V92', 4)) + star(52, 38, 10) + star(152, 88, 12),
  mira: () => C(100, 62, 46, '#f4f0ff') + C(100, 62, 34, '#ff4a4a') + C(100, 62, 22, '#f4f0ff') + C(100, 62, 10, '#ff4a4a') + L('M100 4V28M100 96V120M42 62H66M134 62H158', INK, 4) + L('M4 118L98 64', '#ff2a4d', 5, .45) + L('M4 118L98 64', '#ffd0d8', 2) + star(100, 62, 14, '#ffffff'),
  faca: () => rot(-30, P('M22 52H120V76H48Q30 72 22 52Z', '#dfe8f7'), L('M44 76l5 -6l5 6l5 -6l5 6l5 -6l5 6l5 -6l5 6l5 -6l5 6l5 -6l5 6', '#7c88a8', 3), R(118, 48, 56, 30, 10, '#9a5a2c'), D(134, 63, 3.5, '#ffe2b0'), D(156, 63, 3.5, '#ffe2b0'), H('M36 58H108', 4)) + E(152, 100, 24, 14, '#e8ab5e') + E(150, 98, 15, 8, '#fff0cf'),
  piano: () => L('M60 4V24M100 0V16M140 4V24', '#ffffff', 4, .6) + rot(-9, P('M46 34Q72 22 108 28Q150 34 154 58V78H46Z', '#3b2d63'), R(42, 74, 116, 22, 4, '#fffaf0'), L('M56 76V94M70 76V94M84 76V94M98 76V94M112 76V94M126 76V94M140 76V94', INK, 2), F('M52 75h8v12h-8zM66 75h8v12h-8zM94 75h8v12h-8zM108 75h8v12h-8zM122 75h8v12h-8z', INK), H('M58 42Q88 32 124 42', 4), R(52, 96, 8, 18, 2, '#2a1f49'), R(140, 96, 8, 18, 2, '#2a1f49')) + T('♪', 172, 40, 28, '#ffd84a') + T('♫', 26, 60, 24, '#ffd84a'),
  rival: () => phone(`<rect x="74" y="17" width="52" height="84" rx="5" fill="#ffb1c5"/>`, C(100, 52, 17, '#ffd2a1'), P('M82 48Q84 30 102 31Q120 32 118 50Q110 40 100 42Q90 40 82 48Z', '#5a3420'), face(100, 54, .7, 'bravo'), F('M74 101V92Q84 74 100 74Q116 74 126 92V101Z', '#5aa2ff')) + L('M60 24V2H82M140 24V2H118M60 96V120H82M140 96V120H118', '#ff3b5c', 5) + T('!', 160, 74, 46, '#ffd84a', `stroke="${INK}" stroke-width="3" paint-order="stroke"`),
  mostarda: () => rot(-14, P('M76 48Q78 38 90 36V24L100 6L110 24V36Q122 38 124 48V106Q124 114 116 114H84Q76 114 76 106Z', '#ffc21f'), R(86, 30, 28, 10, 3, '#e59a00'), R(78, 60, 44, 32, 4, '#8fce3a'), D(91, 72, 4.5, INK), D(109, 72, 4.5, INK), L('M90 84h20M95 80v8M100 80v8M105 80v8', INK, 2.5), H('M84 48V100', 4)) + drop(146, 40, .8, '#a7e04a') + drop(50, 84, 1, '#a7e04a') + D(158, 70, 6, '#a7e04a', .8),
  gasolina: () => P('M58 42H112L136 58V106Q136 114 128 114H64Q56 114 56 106V50Z', '#ff4a35') + P('M66 42V28Q66 22 72 22H100Q106 22 106 28V42H96V32H76V42Z', '#c22b1c') + P('M118 46L140 22L150 30L130 56Z', '#39304f') + L('M70 62L122 102M122 62L70 102', '#8f1a10', 6) + H('M64 56V98', 4) + flame(158, 46, .8) + drop(152, 92, .8, '#ffd84a'),
  'fio-solto': () => W('M6 100C50 120 34 40 84 58', '#39304f', 11) + L('M84 58L112 44M84 59L116 60M84 60L110 76', '#e08a3c', 5) + W('M196 24C172 14 176 70 152 64', '#39304f', 11) + bolt(132, 62, 1.25) + star(116, 30, 10) + star(140, 102, 9) + D(116, 92, 3, '#ffd84a') + D(150, 32, 3, '#ffd84a'),
  'gelo-nuca': () => P('M58 40L102 22L144 40V86L102 108L58 86Z', '#8adcff') + P('M58 40L102 22L144 40L102 58Z', '#d6f6ff') + L('M102 58V108', INK, 3) + H('M68 54V80M112 64L132 56', 5, .75) + flake(100, 84, 0) + flake(164, 34, 16) + flake(38, 90, 13) + drop(80, 116, .5, '#8adcff'),
  canudinho: () => heart(96, 70, 2, '#e0244f') + W('M106 62L128 14L152 8', '#fff1f5', 8) + L('M112 50l7 4M118 36l7 4M124 22l7 4', '#ff3b5c', 4) + P('M76 66L84 88L92 68Z', '#ffffff') + P('M100 68L108 88L116 66Z', '#ffffff') + P('M34 30Q44 22 52 30Q60 22 70 30Q62 34 60 42Q52 36 44 42Q42 34 34 30Z', '#4a2c74') + drop(146, 96, .9, '#e0244f'),
  moral: () => rot(34, R(92, 50, 16, 70, 5, '#b06a34'), R(58, 10, 84, 44, 8, '#8d95b5'), R(58, 10, 18, 44, 6, '#d0d7ee'), R(124, 10, 18, 44, 6, '#d0d7ee'), H('M82 20H118', 5)) + P('M30 88l8 -8l-2 -11l11 4l10 -7l-1 12l9 7l-11 4l-4 11l-7 -9l-12 1z', '#ffd84a') + star(30, 34, 10),
  familia: () => phone(g('translate(74 20)', R(3, 6, 36, 16, 6, '#4fd08a'), R(13, 28, 36, 16, 6, '#f4f0ff'), R(3, 50, 30, 16, 6, '#4fd08a')), L('M83 34h22M93 56h22M83 78h16', INK, 3)) + C(134, 18, 15, '#ff3b5c') + T('99+', 134, 23, 13) + g('translate(40 46)', heart(0, 0, .8)) + T('!!', 158, 76, 34, '#ffd84a', `stroke="${INK}" stroke-width="3" paint-order="stroke"`),
  'nao-testado': () => rot(-12, R(60, 40, 24, 66, 5, '#ff3d2e'), R(116, 40, 24, 66, 5, '#ff3d2e'), R(86, 34, 28, 72, 5, '#ff5a3a'), R(54, 62, 92, 18, 3, '#39304f'), T('TESTE?', 100, 76, 14, '#ffd84a'), H('M66 46V58M93 40V58M122 46V58', 4), W('M100 34Q98 12 122 14', '#e8dcc0', 3)) + star(126, 14, 18, '#ffd84a') + star(126, 14, 9, '#ffffff') + D(146, 26, 3, '#ff9a2b') + D(112, 4, 2.5, '#ff9a2b'),
  'ctrl-c': () => g('translate(-20 -6) rotate(-7 100 62)', R(62, 16, 62, 84, 6, '#cfc7e6')) + g('translate(16 8) rotate(5 100 62)', R(62, 12, 66, 88, 6, '#fffaf0'), R(80, 6, 30, 13, 5, '#8d95b5'), L('M74 36H116M74 48H108M74 60H116', '#8f86ab', 4), R(70, 72, 22, 17, 4, '#b18cff'), T('C', 81, 86, 13), R(97, 72, 22, 17, 4, '#ff6a5d'), T('V', 108, 86, 13)) + star(44, 32, 11) + star(166, 24, 12),
  motosserra: () => rot(-12, P('M78 52H166Q182 64 166 78H78Z', '#dfe8f7'), L('M84 49h6m6 0h6m6 0h6m6 0h6m6 0h6m6 0h6m6 0h6M84 81h6m6 0h6m6 0h6m6 0h6m6 0h6m6 0h6m6 0h6', '#39304f', 6), P('M22 44H72L86 52V92H22Z', '#ff8a1f'), P('M30 44Q34 22 60 26L70 44H60L54 35Q42 34 40 44Z', '#39304f'), C(52, 70, 13, '#ffd84a'), face(52, 69, .6), H('M96 60H160', 4)) + star(172, 26, 12) + D(156, 16, 3, '#ffd84a') + D(184, 44, 3, '#ffd84a'),
  'sexta-18h': () => R(48, 18, 92, 92, 9, '#fffaf0') + P('M48 42V27Q48 18 57 18H131Q140 18 140 27V42Z', '#ff3d4f') + T('SEX', 94, 37, 17) + L('M68 10V24M120 10V24', INK, 7) + L('M68 10V24M120 10V24', '#d9d4ea', 3) + T('18h', 92, 84, 34, '#ff3d4f') + L('M62 96H126', '#d6cfe6', 4) + C(146, 92, 22, '#39304f') + D(146, 92, 15, '#fffaf0') + L('M146 92V82M146 92L153 96', '#ff3d4f', 3.5),
  'mais-uma': () => P('M30 24L88 62L30 100Z', '#ff8a3d') + P('M84 24L142 62L84 100Z', '#ffb52e') + R(146, 24, 18, 76, 5, '#ffd84a') + H('M40 40V82M94 40V82', 5) + L('M4 44H20M0 62H18M4 80H20', '#ffffff', 4, .6) + star(174, 18, 10),
  bug: () => R(36, 12, 128, 84, 8, '#39304f') + `<rect x="43" y="19" width="114" height="70" rx="4" fill="#0c2a2a"/>` + L('M50 30H74M50 40H66M50 50H70M132 72H150M126 62H150', '#4dffb0', 3, .6) + P('M86 96H114L120 112H80Z', '#5a4f78') + L('M78 44L64 34M76 58H60M80 70L66 82M122 44L136 34M124 58H140M120 70L134 82M92 30L86 18M108 30L114 18', '#ff3b5c', 5) + E(100, 56, 24, 28, '#ff3b5c') + P('M82 38Q100 22 118 38Q100 46 82 38Z', '#8f1235') + L('M100 42V84') + D(90, 34, 3, '#fff') + D(110, 34, 3, '#fff') + D(90, 56, 5, INK) + D(110, 56, 5, INK) + D(91, 70, 4, INK) + D(109, 70, 4, INK) + star(160, 18, 12, '#ffd84a'),

  // ---- cura
  bandaid: () => rot(-24, R(36, 42, 128, 40, 20, '#ffb98a'), R(78, 42, 44, 40, 2, '#ffe2c8'), D(50, 56, 2.4, '#c47848'), D(62, 68, 2.4, '#c47848'), D(138, 56, 2.4, '#c47848'), D(150, 68, 2.4, '#c47848'), g('translate(100 62)', C(-11, -12, 6, '#8a5a34'), C(11, -12, 6, '#8a5a34'), C(0, 0, 14, '#a8713f'), face(0, -1, .6)), H('M50 49H74', 4)) + heart(162, 92, .7) + star(38, 34, 9),
  pastel: () => P('M30 84Q36 26 100 24Q164 26 170 84Q100 104 30 84Z', '#f0b04a') + L('M34 80l6 -8M46 86l4 -10M60 90l3 -10M76 93l1 -10M92 94v-10M108 94v-10M124 93l-1 -10M140 90l-3 -10M154 86l-4 -10M166 80l-6 -8', '#8f5414', 4) + C(72, 52, 4, '#ffd98a') + C(112, 44, 5, '#ffd98a') + C(134, 60, 4, '#ffd98a') + H('M52 60Q66 38 96 36', 5) + L('M76 14q-6 -6 0 -12M100 12q-6 -6 0 -12M124 14q-6 -6 0 -12', '#ffffff', 4, .6),
  caldo: () => W('M108 34L120 4H138', '#ff5a7a', 6) + P('M66 30H134L126 108Q125 114 118 114H82Q75 114 74 108Z', '#f4ffd9') + F('M71 46H129L123 106Q122 111 117 111H83Q78 111 77 106Z', '#b8dd3c') + F('M71 46H129L128 54Q100 62 72 54Z', '#e4f59a') + H('M82 58L86 100', 5) + W('M34 112V34', '#8fce3a', 12) + L('M28 56H40M28 80H40', '#4f8a24', 4) + P('M34 36Q16 30 12 12Q32 14 36 34Q40 14 58 12Q54 30 34 36Z', '#5fc04a') + C(144, 30, 15, '#b4ec4a') + D(144, 30, 8, '#eaffb4'),
  soro: () => P('M70 26H130L124 106Q123 114 115 114H85Q77 114 76 106Z', '#eaf8ff') + F('M74 46H126L121 106Q120 111 114 111H86Q80 111 79 106Z', '#7fd4ff', .85) + H('M84 54L88 100', 5) + D(104, 70, 4, '#fff', .8) + D(112, 88, 3, '#fff', .8) + D(98, 94, 2.5, '#fff', .8) + rot(0, g('translate(148 28) rotate(-130)', R(-12, -10, 24, 32, 5, '#f4f0ff'), P('M-12 -10Q0 -24 12 -10Z', '#8d95b5'))) + D(132, 46, 2, '#fff') + D(126, 40, 2, '#fff') + D(124, 50, 2, '#fff') + P('M40 70h12v12h12v12H52v12H40V94H28V82h12z', '#4fe08a'),
  sopa: () => P('M34 56H166Q164 108 124 112H76Q36 108 34 56Z', '#ff7a5a') + E(100, 56, 66, 15, '#ffd0a0') + `<ellipse cx="100" cy="57" rx="56" ry="10" fill="#f08a24"/>` + C(82, 55, 5, '#ffb52e') + C(112, 58, 5, '#6fc24a') + C(98, 52, 4, '#ff5a3a') + H('M48 72Q54 94 76 102', 5) + L('M74 34q-8 -8 0 -16t0 -14M100 32q-8 -8 0 -16t0 -14M126 34q-8 -8 0 -16t0 -14', '#ffffff', 5, .55) + heart(102, 88, .75, '#ffffff'),
  atestado: () => rot(-6, R(60, 8, 80, 106, 5, '#fffaf0'), P('M92 18h16v10h10v14h-10v10H92V42H82V28h10z', '#ff4a5a'), L('M72 64H128M72 74H118M72 84H126', '#b7aecd', 4), L('M78 100q6 -10 10 0t10 -2t12 2', '#3b6bd6', 3)) + g('translate(146 88) rotate(-14)', `<circle r="20" fill="none" stroke="#3ecf7a" stroke-width="4"/>`, T('OK', 0, 7, 19, '#3ecf7a')),
  churras: () => flame(58, 88, .85) + flame(100, 92, 1) + flame(142, 88, .85) + L('M22 78H178', '#39304f', 7) + rot(-10, W('M8 48H192', '#c98a4a', 5), R(34, 32, 26, 32, 8, '#a8482c'), R(64, 34, 18, 28, 6, '#5fc04a'), R(86, 30, 28, 36, 8, '#a8482c'), R(118, 34, 18, 28, 6, '#ff4a3a'), R(140, 32, 26, 32, 8, '#a8482c'), H('M40 40H52M94 38H106M146 40H158', 4)),
  soneca20: () => P('M28 74Q24 44 54 42H146Q176 44 172 74Q176 108 146 106H54Q24 108 28 74Z', '#8fb4ff') + L('M38 52Q100 60 162 52', '#5a7fd6', 3) + C(100, 60, 28, '#ffd86a') + face(100, 58, 1.1, 'sono') + D(82, 68, 4, '#ff9a7a', .7) + D(118, 68, 4, '#ff9a7a', .7) + P('M28 84Q100 68 172 84Q176 110 146 110H54Q24 110 28 84Z', '#b18cff') + T('z', 136, 36, 20) + T('z', 152, 24, 26) + T('Z', 172, 14, 32),
  'vida-nova': () => `<g opacity=".75">${[-75, -50, -25, 0, 25, 50, 75].map(a => `<path d="M94 82L100 -14L106 82Z" fill="#ffe27a" transform="rotate(${a} 100 82)"/>`).join('')}</g>` + C(100, 78, 36, '#ffb52e') + face(100, 66, 1.2) + P('M-4 92Q40 66 92 88Q146 64 204 90V134H-4Z', '#3ecf7a') + P('M-4 108Q60 88 118 106Q160 94 204 108V134H-4Z', '#1f9a68') + L('M94 130Q84 112 106 102Q118 96 110 88', '#ffe9b0', 6) + L('M30 28q6 -7 12 0q6 -7 12 0M150 20q5 -6 10 0q5 -6 10 0', '#ffffff', 3),

  // ---- defesa
  capa: () => P('M80 26Q100 4 120 26L150 52L160 104Q100 120 40 104L50 52Z', '#ffd23a') + P('M82 30Q100 14 118 30Q114 48 100 50Q86 48 82 30Z', '#5a3c12') + L('M100 50V112M62 62L56 104M138 62L144 104', '#b07a08', 3) + D(94, 64, 3, INK) + D(94, 78, 3, INK) + D(94, 92, 3, INK) + H('M66 54L60 84', 5) + drop(26, 34, .7, '#7fd4ff') + drop(174, 40, .8, '#7fd4ff') + drop(150, 14, .6, '#7fd4ff') + drop(48, 12, .6, '#7fd4ff'),
  colchao: () => g('translate(0 4)', R(22, 44, 156, 48, 16, '#8fb4ff'), L('M30 68H170', '#4a6fc2', 3), L('M44 50v14M68 50v14M92 50v14M116 50v14M140 50v14M162 50v14', '#f4f0ff', 4, .7), P('M30 44Q28 24 48 24H82Q96 26 92 44Z', '#fffaf0'), R(120, 72, 26, 16, 3, '#ff8a7a'), L('M122 70l22 20', '#fff', 2), L('M150 92q4 10 -4 12t4 12M60 92q4 10 -4 12t4 12', '#d0d7ee', 4), H('M40 32Q52 28 66 30', 4)),
  coco: () => P('M42 74Q42 16 100 16Q158 16 158 74Q128 88 100 88Q72 88 42 74Z', '#8a5630') + L('M56 46l10 4M78 28l4 10M104 24v10M130 34l-6 9M146 56l-11 2M72 58l8 6M118 56l8 8', '#4f2c12', 4) + P('M42 74Q72 90 100 90Q128 90 158 74L154 84Q128 98 100 98Q72 98 46 84Z', '#fffaf0') + H('M60 42Q72 26 90 24', 5) + W('M50 88Q64 122 100 120Q136 122 150 88', '#39304f', 4) + star(166, 24, 11),
  porta: () => R(58, 4, 84, 114, 9, '#dcebff') + L('M58 44H142', INK, 4) + R(126, 16, 8, 20, 3, '#8d95b5') + R(126, 56, 8, 34, 3, '#8d95b5') + H('M66 14V36M66 54V106', 5) + R(76, 16, 16, 14, 2, '#ffd84a') + heart(86, 66, .5) + C(104, 86, 7, '#5fc04a') + P('M92 60l5 -9l5 9z', '#ff8a1f') + P('M18 50L44 42V80Q40 94 18 100Z', '#5aa2ff', 'opacity=".9"') + L('M150 42l14 -8M150 60h18M150 78l14 8', '#ffffff', 5, .7),
  barraca: () => W('M100 24V118', '#e8dcc0', 5) + P('M22 64Q28 14 100 12Q172 14 178 64Q164 54 152 64Q138 54 126 64Q112 54 100 64Q88 54 74 64Q62 54 48 64Q36 54 22 64Z', '#ff5a5a') + F('M48 62Q52 22 98 14Q74 30 74 62Q62 54 48 62ZM126 62Q126 30 102 14Q148 22 152 62Q138 54 126 62Z', '#fffaf0') + C(100, 11, 4, '#ffd84a') + P('M-4 112Q50 100 100 110Q150 100 204 112V134H-4Z', '#ffd98a') + C(146, 102, 12, '#5aa2ff') + L('M136 98Q146 106 156 98', '#fff', 3) + H('M38 44Q46 28 66 22', 4),
  muro: () => [0, 1, 2, 3].map(r => [0, 1, 2, 3].map(i => R(18 + i * 42 - (r % 2) * 14, 20 + r * 23, 40, 21, 3, (i + r) % 3 ? '#d8643c' : '#f08a5a')).join('')).join('') + P('M10 20Q18 8 30 16Q40 4 52 16Q62 8 70 18Z', '#5fc04a') + L('M96 16l5 -10l5 10M116 16l5 -10l5 10M136 16l5 -10l5 10', '#9fe6ff', 5),
  elastica: () => L('M100 66V40M72 60V34M128 60V34', '#ffffff', 4, .5) + E(100, 84, 78, 20, '#5aa2ff') + `<ellipse cx="100" cy="82" rx="62" ry="13" fill="#1c2350"/>` + L('M34 96L26 118M166 96L174 118M76 103L70 122M124 103L130 122', INK, 8) + L('M34 96L26 118M166 96L174 118M76 103L70 122M124 103L130 122', '#d0d7ee', 4) + g('translate(100 28) rotate(-12)', C(0, 0, 20, '#ffd86a'), face(0, -1, .9), L('M-19 4L-34 -8M19 4L34 -8', INK, 6)) + star(44, 30, 10) + star(160, 34, 12),
  migue: () => `<g opacity=".28">${C(62, 40, 18, '#ffffff')}${P('M34 104Q34 62 62 62Q90 62 90 104Z', '#ffffff')}</g>` + `<g opacity=".5">${C(96, 40, 18, '#cbb6ff')}${P('M68 104Q68 62 96 62Q124 62 124 104Z', '#cbb6ff')}</g>` + C(134, 40, 19, '#ffd2a1') + P('M104 106Q104 62 134 62Q164 62 164 106Z', '#5aa2ff') + P('M114 36Q118 18 136 19Q154 20 153 38Q134 28 114 36Z', '#39304f') + face(136, 43, .8) + L('M8 52H34M2 72H28M12 92H36', '#ffffff', 4, .6),
  visualizado: () => P('M58 108V58Q58 14 100 14Q142 14 142 58V108L128 96L114 110L100 97L86 110L72 96Z', '#f1ecff') + D(86, 54, 7, INK) + D(114, 54, 7, INK) + D(88, 51, 2.4, '#fff') + D(116, 51, 2.4, '#fff') + `<ellipse cx="100" cy="72" rx="6" ry="8" fill="${INK}"/>` + D(74, 66, 5, '#ff9ad0', .7) + D(126, 66, 5, '#ff9ad0', .7) + H('M70 44Q74 28 90 24', 5, .9) + g('translate(160 94)', R(-24, -15, 48, 28, 10, '#3ecf7a'), L('M-13 -1l6 6l10 -12M-2 4l2 2l11 -13', '#dffbff', 4)) + star(36, 40, 12) + star(164, 28, 9),

  // ---- energia
  cafezinho: () => L('M78 28q-8 -8 0 -15t0 -13M100 26q-8 -8 0 -15t0 -13M122 28q-8 -8 0 -15t0 -13', '#ffffff', 5, .6) + L('M134 52H146Q160 54 158 68Q156 84 132 82', INK, 13) + L('M134 52H146Q160 54 158 68Q156 84 132 82', '#fffaf0', 7) + P('M58 42H138V70Q136 100 112 100H84Q60 100 58 70Z', '#fffaf0') + E(98, 42, 40, 9, '#fffaf0') + `<ellipse cx="98" cy="43" rx="33" ry="6" fill="#5a2f14"/>` + E(98, 106, 54, 8, '#e2d8f5') + bolt(98, 74, .75),
  pilha: () => rot(16, R(72, 24, 56, 88, 8, '#39304f'), R(88, 12, 24, 13, 3, '#d9d4ea'), F('M72 50V32Q72 24 80 24H120Q128 24 128 32V50Z', '#ffb52e'), `<rect x="72" y="24" width="56" height="88" rx="8" fill="none" ${out}/>`, L('M72 50H128', INK, 3), T('+', 100, 45, 24, INK), bolt(100, 80, 1), H('M80 34V102', 4)) + star(44, 40, 11) + star(162, 90, 10),
  gerador: () => R(34, 34, 110, 68, 9, '#ff5a3a') + R(44, 44, 46, 42, 5, '#39304f') + L('M50 54H84M50 64H84M50 74H84', '#8d95b5', 4) + C(116, 60, 16, '#fffaf0') + L('M116 60L124 50', '#ff3b3b', 4) + D(104, 88, 4, '#4dffb0') + D(118, 88, 4, '#ffd84a') + R(44, 102, 16, 12, 3, '#39304f') + R(118, 102, 16, 12, 3, '#39304f') + W('M144 78Q170 78 168 52', '#39304f', 6) + P('M156 30H180V46Q180 54 168 54Q156 54 156 46Z', '#fffaf0') + L('M163 30V18M173 30V18', '#d9d4ea', 5) + L('M60 30q-6 -6 0 -12t0 -12M76 28q-6 -6 0 -10', '#ffffff', 5, .4) + bolt(22, 70, .7),
  'gato-luz': () => W('M0 22Q100 44 200 18', '#39304f', 5) + P('M62 84Q58 48 74 42L72 18L90 32Q100 29 110 32L128 18L126 42Q142 48 138 84Q138 110 100 110Q62 110 62 84Z', '#3a2a5c') + E(86, 58, 9, 11, '#ffd84a') + E(114, 58, 9, 11, '#ffd84a') + `<ellipse cx="86" cy="58" rx="2.6" ry="8" fill="${INK}"/><ellipse cx="114" cy="58" rx="2.6" ry="8" fill="${INK}"/>` + P('M96 72h8l-4 5z', '#ff9ad0') + L('M100 78Q94 86 88 80M100 78Q106 86 112 80', '#ff9ad0', 2.5) + L('M74 72L50 68M74 78L52 82M126 72L150 68M126 78L148 82', '#ffffff', 2.5, .8) + W('M134 96Q170 106 164 70', '#3a2a5c', 9) + bolt(164, 52, .8) + bolt(36, 50, .7),
  boleto: () => rot(7, P('M58 6H142V112L132 104L121 112L110 104L100 112L90 104L79 112L68 104L58 112Z', '#fffaf0'), T('BOLETO', 100, 26, 15, '#39304f'), L('M70 36H130M70 45H118', '#b7aecd', 4), F('M70 56h3v24h-3zM76 56h6v24h-6zM85 56h2v24h-2zM90 56h5v24h-5zM98 56h2v24h-2zM103 56h7v24h-7zM113 56h3v24h-3zM119 56h5v24h-5zM127 56h3v24h-3z', INK)) + g('translate(102 76) rotate(-16)', `<rect x="-54" y="-14" width="108" height="28" rx="5" fill="#fff0f0" fill-opacity=".88" stroke="#ff2a45" stroke-width="4"/>`, T('VENCIDO', 0, 8, 21, '#ff2a45')),
  rateio: () => P('M96 12L168 92Q132 116 88 106Z', '#ffc24a', 'transform="rotate(8 100 62)"') + g('rotate(8 100 62)', P('M88 106Q132 116 168 92L174 100Q134 128 86 116Z', '#c97a34'), C(108, 48, 8, '#e0382c'), C(112, 82, 10, '#e0382c'), C(138, 88, 8, '#e0382c'), C(128, 64, 5, '#4f9a3a'), L('M98 104v12M120 108v10', '#ffd98a', 5)) + g('translate(44 80)', E(0, 22, 26, 9, '#ffd23a'), E(0, 12, 26, 9, '#ffd23a'), E(0, 2, 26, 9, '#ffe27a'), T('$', 0, 8, 15, '#a86a00')) + star(40, 34, 12),
  usina: () => P('M30 108Q50 74 42 36H92Q84 74 104 108Z', '#d0d7ee') + P('M108 108Q124 82 118 52H160Q154 82 172 108Z', '#b7c2e0') + F('M43 46H91L90 56H44Z', '#ff5a3a') + F('M119 60H159L158 69H120Z', '#ff5a3a') + P('M40 34Q30 22 44 16Q46 2 62 6Q78 -4 86 10Q102 12 96 28Q92 38 80 34Q66 42 58 34Q48 40 40 34Z', '#b8ff5a') + P('M114 50Q108 40 120 36Q126 26 138 32Q152 26 156 38Q168 42 160 52Q146 58 138 52Q124 58 114 50Z', '#b8ff5a') + g('translate(100 90)', C(0, 0, 22, '#ffd84a'), ...[0, 120, 240].map(a => `<path d="M-4 -7L-9 -17A19 19 0 0 1 9 -17L4 -7Z" fill="${INK}" transform="rotate(${a})"/>`), D(0, 0, 4, INK)),

  // ---- truques
  abelha: () => L('M4 92Q30 112 46 88T80 92', '#ffffff', 3, .6).replace('stroke-linecap', 'stroke-dasharray="2 8" stroke-linecap') + `<g opacity=".85">${g('rotate(-22 96 40)', E(92, 30, 16, 27, '#dff6ff'))}${g('rotate(20 124 40)', E(122, 30, 15, 25, '#dff6ff'))}</g>` + P('M60 70L36 78L60 84Z', '#39304f') + E(106, 74, 50, 32, '#ffc52e') + F('M78 47Q88 43 92 43V105Q82 104 76 99Q72 74 78 47ZM104 42H116V106H104Z', INK) + C(140, 70, 20, '#ffd86a') + face(143, 70, .85, 'bravo') + L('M136 51Q134 36 146 32M148 52Q152 38 164 38') + D(147, 31, 4, INK) + D(165, 37, 4, INK),
  tinta: () => P('M100 12Q118 2 128 22Q152 12 156 36Q184 42 166 62Q186 84 156 88Q152 116 126 100Q108 124 92 102Q66 118 60 92Q26 94 40 66Q16 46 46 38Q46 12 74 24Q84 4 100 12Z', '#b04aff') + D(150, 104, 7, '#b04aff') + D(34, 100, 5, '#4dd8ff') + D(176, 24, 6, '#ff5aa8') + E(100, 60, 34, 22, '#ffffff') + C(100, 60, 14, '#4dd8ff') + D(100, 60, 7, INK) + D(104, 55, 3, '#fff') + W('M76 34Q100 18 126 36', '#ff5aa8', 5) + drop(84, 94, .7, '#ff5aa8') + drop(116, 92, .9, '#4dd8ff'),
  treta: () => C(100, 64, 42, '#ff7a4a') + face(100, 62, 1.9, 'bravo') + P('M52 46Q34 46 34 32Q24 24 36 16Q42 4 54 14Q66 14 62 26Q70 38 52 46Z', '#ffffff') + P('M148 46Q166 46 166 32Q176 24 164 16Q158 4 146 14Q134 14 138 26Q130 38 148 46Z', '#ffffff') + L('M126 36h10M131 31v10', '#b01a1a', 4) + H('M72 46Q80 34 92 30', 5) + T('#@!', 164, 104, 22, '#ffd84a', `stroke="${INK}" stroke-width="3" paint-order="stroke"`),
  baralho: () => cardBack(68, 66, -20, '#ff5a7a') + cardBack(100, 58, 0, '#8a5cff') + cardBack(132, 66, 20, '#3aa8ff') + L('M40 26A76 76 0 0 1 160 26', INK, 10) + L('M40 26A76 76 0 0 1 160 26', '#ffd84a', 5) + P('M152 8L172 34L142 32Z', '#ffd84a') + L('M160 108A76 76 0 0 1 40 108', INK, 10) + L('M160 108A76 76 0 0 1 40 108', '#ffd84a', 5) + P('M48 126L28 100L58 102Z', '#ffd84a'),
  comprar: () => cardBack(86, 30, -12, '#ff5a7a') + cardBack(116, 28, 10, '#3aa8ff') + W('M24 18H42L58 84H148', '#d0d7ee', 5) + P('M48 40H164L148 76H58Z', '#8d95b5') + L('M70 42L76 74M92 42L94 74M114 42L113 74M136 42L131 74M54 58H156', '#fffaf0', 3, .8) + C(74, 100, 9, '#39304f') + C(134, 100, 9, '#39304f') + g('translate(166 96)', C(0, 0, 21, '#ff3b5c'), T('12x', 0, 6, 17)),
  vespas: () => W('M10 16Q90 4 190 22', '#8a5630', 8) + P('M100 14Q142 24 144 62Q142 102 100 112Q58 102 56 62Q58 24 100 14Z', '#d9a04a') + L('M66 36Q100 48 134 36M57 58Q100 72 143 58M62 80Q100 94 138 80', '#8a5420', 4) + `<ellipse cx="100" cy="78" rx="13" ry="15" fill="${INK}"/>` + D(95, 76, 3, '#ff4a4a') + D(105, 76, 3, '#ff4a4a') + [[34, 50, -15], [168, 62, 20], [160, 102, -20], [32, 98, 12]].map(([x, y, r]) => g(`translate(${x} ${y}) rotate(${r})`, E(-2, -9, 5, 9, '#dff6ff'), E(0, 0, 13, 8, '#ffc52e'), L('M-3 -7V7M4 -7V7', INK, 3.5))).join(''),
  academia: () => L('M18 64H182', INK, 13) + L('M18 64H182', '#d9d4ea', 7) + R(32, 26, 18, 76, 6, '#ff5a3a') + R(52, 36, 14, 56, 5, '#39304f') + R(150, 26, 18, 76, 6, '#ff5a3a') + R(134, 36, 14, 56, 5, '#39304f') + H('M37 34V90M155 34V90', 4) + P('M74 76Q70 44 92 44Q96 26 110 34Q126 30 126 48Q132 72 112 80Q92 88 74 76Z', '#ffc08a') + L('M92 46Q98 54 108 50M110 36Q114 42 112 48', INK, 3) + star(100, 14, 12) + L('M74 18l-8 -8M126 18l8 -8', '#ffd84a', 4),
  'mao-boba': () => cardBack(134, 78, 14, '#ff5a7a') + P('M10 26H52V74H10Z', '#39304f') + P('M50 30Q78 22 96 32L134 44Q146 50 138 58Q130 62 110 54Q128 66 122 74Q114 80 98 66Q108 78 100 84Q90 88 80 72Q66 76 50 70Z', '#ffd2a1') + L('M18 34H44M18 66H44', '#8d84a8', 3) + D(30, 50, 4, '#ffd84a') + L('M168 40l10 -8M172 56h14M60 94q10 8 22 6', '#ffffff', 4, .7) + star(168, 108, 9),
  banana: () => P('M100 30Q112 18 108 8L118 6Q124 24 120 36Q160 48 176 92Q146 90 124 68Q128 96 112 114Q98 96 98 70Q74 98 28 98Q44 52 88 42Q92 34 100 30Z', '#ffd92e') + P('M107 8L118 5L120 14L109 16Z', '#7a5210') + F('M98 70Q100 52 110 46Q122 54 124 68Q116 60 98 70Z', '#fff6c8') + H('M50 84Q66 60 90 52M138 58Q154 66 164 82', 5) + L('M14 116H60M144 118H190', '#ffffff', 4, .5) + star(44, 30, 11) + star(160, 26, 13),
  freezer: () => R(44, 10, 66, 106, 7, '#dcebff') + `<rect x="52" y="18" width="50" height="90" rx="4" fill="#7fe0ff"/>` + L('M52 48H102M52 78H102', '#ffffff', 4) + P('M110 10L148 22V126L110 116Z', '#b7d2f5') + L('M140 60V84', INK, 5) + R(58, 32, 14, 14, 2, '#ff8a7a') + R(78, 26, 12, 20, 2, '#b18cff') + C(68, 68, 8, '#ffd84a') + flake(88, 94, 10, 3) + flake(168, 40, 17) + flake(24, 54, 14) + flake(172, 92, 11, 3) + `<path d="M40 122Q70 100 100 120Q140 104 170 124" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".45"/>`,

  // ---- míticas
  botao: () => P('M28 88H172L184 118H16Z', '#39304f') + L('M30 96l-8 18M54 96l-6 18M78 96l-3 18M102 96v18M126 96l4 18M150 96l7 18', '#ffd23a', 8) + P('M40 80Q40 68 100 68Q160 68 160 80V90H40Z', '#8d95b5') + P('M52 72Q52 24 100 24Q148 24 148 72Q148 82 100 82Q52 82 52 72Z', '#ff1f3d') + H('M66 56Q70 36 92 32', 7, .75) + L('M100 12V2M60 22L52 12M140 22L148 12M36 44L24 38M164 44L176 38', '#ffe27a', 5) + T('NÃO', 100, 64, 22),
  rodada: () => g('rotate(12 66 70)', mug(64, 72, 1.15, -1)) + g('rotate(-12 134 70)', mug(136, 72, 1.15)) + star(100, 26, 22, '#ffd84a') + star(100, 26, 11, '#ffffff') + drop(78, 18, .6, '#ffd86a') + drop(124, 18, .6, '#ffd86a') + D(88, 6, 4, '#fffaf0') + D(114, 8, 3, '#fffaf0'),
  plot: () => P('M100 6L160 24V62Q156 100 100 122Q44 100 40 62V24Z', '#ffd23a') + P('M100 18L148 32V62Q144 92 100 110Q56 92 52 62V32Z', '#4a7dff') + P('M100 30L110 52L134 54L116 70L122 94L100 81L78 94L84 70L66 54L90 52Z', '#fff3b0') + H('M60 38V62Q62 78 74 88', 5) + P('M4 92L20 84V104L4 120Z', '#b18cff') + P('M196 92L180 84V104L196 120Z', '#b18cff') + star(26, 30, 14) + star(176, 34, 12) + star(170, 108, 8),
  cheat: () => P('M40 88Q40 72 56 72H144Q160 72 160 88V106Q160 114 152 114H48Q40 114 40 106Z', '#4a2c94') + W('M88 72V36', '#d9d4ea', 9) + C(88, 26, 19, '#ff3bb0') + H('M78 22Q82 14 90 13', 5, .8) + E(88, 74, 20, 6, '#2a1754') + C(122, 88, 9, '#7dffea') + C(144, 94, 9, '#ffd84a') + L('M52 104H100', '#b18cff', 4) + [['↑', 18, 36], ['←', 34, 62], ['↓', 148, 30], ['→', 172, 54]].map(([s, x, y]) => T(s, x, y, 28, '#7dffea', `stroke="${INK}" stroke-width="3" paint-order="stroke"`)).join('') + star(128, 12, 10),
};

/* ---- cenário de cada tipo, atrás do desenho */
const ray = (color, n = 14) => Array.from({ length: n }, (_, i) => `<path d="M100 62L${100 + 190 * Math.cos(i / n * 6.283)} ${62 + 190 * Math.sin(i / n * 6.283)}L${100 + 190 * Math.cos((i + .45) / n * 6.283)} ${62 + 190 * Math.sin((i + .45) / n * 6.283)}Z" fill="${color}"/>`).join('');
const SCENE = {
  dano: ['#ff8a4a', '#6e1030', `<g opacity=".28">${ray('#ffd08a')}</g>`],
  cura: ['#62e8a0', '#0c4a48', `<g fill="#d8ffe6" opacity=".2"><circle cx="30" cy="30" r="26"/><circle cx="172" cy="96" r="34"/><circle cx="160" cy="18" r="13"/><circle cx="26" cy="106" r="16"/></g><path d="M170 26h8v8h8v8h-8v8h-8v-8h-8v-8h8zM18 66h6v6h6v6h-6v6h-6v-6h-6v-6h6z" fill="#fff" opacity=".35"/>`],
  defesa: ['#5cb2ff', '#141f6b', `<g fill="none" stroke="#cfe8ff" stroke-width="2" opacity=".3">${[0, 1, 2, 3, 4].flatMap(x => [0, 1, 2, 3].map(y => { const a = x * 46 + (y % 2) * 23 - 8, b = y * 40; return `<path d="M${a} ${b - 26}l23 13v26l-23 13l-23 -13v-26z"/>`; })).join('')}</g>`],
  energia: ['#ffd95a', '#7a3208', `<g fill="none" stroke="#fff6c8" stroke-width="3" opacity=".35"><path d="M0 24H34L48 38H70M200 34H168L152 18H128M0 100H26L44 84M200 96H172L158 110H130"/></g><g fill="#fff6c8" opacity=".5"><circle cx="72" cy="38" r="4"/><circle cx="126" cy="18" r="4"/><circle cx="46" cy="82" r="4"/><circle cx="128" cy="110" r="4"/></g>`],
  truque: ['#c987ff', '#2d1068', `<g fill="none" stroke="#f0dcff" stroke-width="5" opacity=".2"><path d="M100 62m-12 0a12 12 0 1 1 24 0a28 28 0 1 1 -56 0a46 46 0 1 1 92 0a68 68 0 1 1 -136 0a92 92 0 1 1 184 0"/></g>`],
};

const sceneCache = new Map();
function illustration(card) {
  if (!sceneCache.has(card.id)) {
    const [, , extra] = SCENE[card.kind];
    sceneCache.set(card.id, `<svg viewBox="0 0 200 130" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="200" height="130" fill="url(#pcs-${card.kind})"/>${extra}<ellipse cx="100" cy="62" rx="84" ry="54" fill="url(#pcs-glow)"/><g class="pc-obj">${ART[card.id]()}</g></svg>`);
  }
  return sceneCache.get(card.id);
}

/* ---- número em destaque, para bater o olho e saber o que a carta faz */
function badge({ fx }) {
  const b = fx.boost, pct = v => `${Math.round(v * 100)}%`;
  if (b?.dmg >= .2) return `+${pct(b.dmg)}`;
  if (b?.on?.poison) return '☠ ×2';
  if (b?.on?.burn) return '🔥 2t';
  if (b?.on?.stun) return '💫 30%';
  if (b?.on?.chill) return '❄ 40%';
  if (b?.on?.doom) return '⏳ 25';
  if (b?.flat) return `+${b.flat}`;
  if (b?.crit) return b.crit >= 1 ? 'CRÍTICO' : `crít ${pct(b.crit)}`;
  if (b?.pierce) return `−${pct(b.pierce)} DEF`;
  if (b?.lifesteal) return `♥ ${pct(b.lifesteal)}`;
  if (fx.barrier) return `🛡 ${fx.barrier}`;
  if (fx.evade) return 'DESVIA';
  if (fx.shield) return 'ESCUDO';
  if (fx.energy >= 10) return '✦ MÁX';
  if (fx.heal) return `♥ ${fx.heal}`;
  if (fx.healPct) return `♥ ${pct(fx.healPct)}`;
  if (fx.energy) return `+${fx.energy}✦`;
  if (fx.drain) return `⇄ ${fx.drain}✦`;
  if (fx.def) return `+${fx.def} DEF`;
  if (fx.atk) return `+${fx.atk} ATK`;
  if (fx.rage) return `😡 ${fx.rage}%`;
  if (fx.draw) return `+${fx.draw} 🃏`;
  if (fx.again) return '×2';
  if (fx.steal) return '⇄ 🃏';
  if (fx.redraw) return '↻ 🃏';
  const f = fx.foe || {};
  return f.dmg ? `−${f.dmg}` : f.sap ? `−${f.sap}✦` : f.weaken ? `−${pct(f.weaken)}` : f.stun ? `💫 ${pct(f.stun)}` : f.chill ? `❄ ${pct(f.chill)}` : '★';
}

const KIND_ICON = {
  dano: '<path d="M4 20L14 10M3 14l7 7M11 13L20 3l1 0l0 1L11 13z"/>',
  cura: '<path d="M12 5v14M5 12h14"/>',
  defesa: '<path d="M12 3l8 3v6c0 5-4 8-8 9c-4-1-8-4-8-9V6z"/>',
  energia: '<path d="M13 3L5 14h6l-1 7l8-11h-6z"/>',
  truque: '<path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z"/>',
};
const GEMS = { comum: 1, rara: 2, epica: 3, lendaria: 4, mitica: 5 };
const TARGET = { foe: 'No adversário', ally: 'Em um aliado', team: 'No time todo' };

/* A carta completa. Em tamanho pequeno (mão), o CSS esconde texto e rodapé. */
export function powerCard(card, { count = 0, locked = false } = {}) {
  const n = CARDS.indexOf(card) + 1;
  return `<div class="pcard is-${card.rarity} k-${card.kind}${locked ? ' is-locked' : ''}" style="--k:${CARD_KINDS[card.kind].color}">
    <div class="pc-inner">
      <div class="pc-top"><span class="pc-kind"><svg viewBox="0 0 24 24" aria-hidden="true">${KIND_ICON[card.kind]}</svg>${CARD_KINDS[card.kind].name}</span><span class="pc-gems">${'<i></i>'.repeat(GEMS[card.rarity])}</span></div>
      <div class="pc-art">${illustration(card)}<b class="pc-badge">${locked ? '?' : badge(card)}</b></div>
      <div class="pc-name">${locked ? '???' : card.name}</div>
      <div class="pc-type">Power-up · ${RARITY[card.rarity].name}</div>
      <div class="pc-desc"><p>${locked ? (card.rarity === 'mitica' ? 'Só sai de baú.' : 'Ainda não descoberta.') : card.desc}</p></div>
      <div class="pc-foot"><span>${TARGET[card.target] || 'Em quem joga'}</span><span>${String(n).padStart(2, '0')}/${CARDS.length}</span></div>
      <div class="pc-foil"></div><div class="pc-glare"></div>
    </div>${count > 1 ? `<span class="pc-count">×${count}</span>` : ''}
  </div>`;
}

export const powerCardBack = () => `<div class="pcard-back"><div class="pc-back-in"><svg viewBox="0 0 126 176" aria-hidden="true">
  <g fill="none" stroke="#b18cff" stroke-width="1.5" opacity=".7"><path d="M63 14L112 88L63 162L14 88Z"/><path d="M63 32L100 88L63 144L26 88Z"/><circle cx="63" cy="88" r="34"/><path d="M8 24V8H24M102 8H118V24M118 152V168H102M24 168H8V152"/></g>
  ${Array.from({ length: 16 }, (_, i) => `<path d="M63 46l2 -10l-2 -6l-2 6z" fill="#ffd84a" opacity=".8" transform="rotate(${i * 22.5} 63 88)"/>`).join('')}
  <path d="M72 58L46 92H61L54 118L82 82H66Z" fill="#ffd84a" stroke="#1a0d2b" stroke-width="3" stroke-linejoin="round"/></svg></div></div>`;

/* Os degradês precisam existir na página antes da primeira carta. */
for (const card of CARDS) illustration(card);
const defs = document.createElement('div');
defs.innerHTML = `<svg id="pc-defs" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${[...grads.values()].join('')}${Object.entries(SCENE).map(([id, [a, b]]) => `<radialGradient id="pcs-${id}" cx=".5" cy=".45" r=".8"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`).join('')}<radialGradient id="pcs-glow"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs></svg>`;
document.body.append(defs.firstElementChild);
