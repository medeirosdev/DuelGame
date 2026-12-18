/* ==========================================================================
   Trilha sonora procedural (Web Audio, nenhum arquivo).

   Cinco climas: menu, duel, clutch, boss e story. Um agendador olha 120 ms à
   frente a cada 25 ms e marca as notas no relógio do áudio (ctx.currentTime),
   então quadro pesado do Three.js não atrasa a música.

   Trocas: duel ↔ clutch continuam no mesmo compasso (só entram camadas);
   entre climas diferentes, crossfade de 600 ms a partir do próximo tempo.
   ========================================================================== */

import { musicOut, onAudioChange, audioState, isUnlocked } from './sfx.js';

const LOOK = .12, TICK = 25;
const hz = n => 440 * Math.pow(2, (n - 69) / 12); // nota MIDI → Hz

let ctx = null, input = null, timer = 0;
let want = null;            // { name, variant } pedido mais recente
let cur = null;             // instância tocando
const fading = new Set();   // instâncias saindo (crossfade)

/* ---------------------------------------------------------------- instrumentos */

let noiseBuf = null;
function noise() {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  return s;
}

function envGain(dest, t, attack, peak, decay, hold = 0) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, .0002), t + attack);
  if (hold) g.gain.setValueAtTime(Math.max(peak, .0002), t + attack + hold);
  g.gain.exponentialRampToValueAtTime(.0001, t + attack + hold + decay);
  g.connect(dest);
  return g;
}

const I = {
  kick(d, t, g = .9) {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(135, t);
    o.frequency.exponentialRampToValueAtTime(42, t + .12);
    o.connect(envGain(d, t, .002, g, .32));
    o.start(t); o.stop(t + .4);
    const n = noise(), f = ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 3000;
    n.connect(f).connect(envGain(d, t, .001, g * .25, .02));
    n.start(t); n.stop(t + .04);
  },
  snare(d, t, g = .45) {
    const n = noise(), f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = .8;
    n.connect(f).connect(envGain(d, t, .002, g, .17));
    n.start(t); n.stop(t + .22);
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(150, t + .1);
    o.connect(envGain(d, t, .002, g * .7, .1));
    o.start(t); o.stop(t + .14);
  },
  hat(d, t, g = .14, open = false) {
    const n = noise(), f = ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 7200;
    n.connect(f).connect(envGain(d, t, .001, g, open ? .09 : .025));
    n.start(t); n.stop(t + (open ? .12 : .05));
  },
  tom(d, t, n = 40, g = .7) { // timbale grave
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(hz(n) * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(hz(n), t + .08);
    o.connect(envGain(d, t, .003, g, .45));
    o.start(t); o.stop(t + .5);
  },
  bass(d, t, n, dur, g = .3, cut = 600, type = 'sawtooth') {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = hz(n);
    f.type = 'lowpass'; f.Q.value = 5;
    f.frequency.setValueAtTime(cut * 2.2, t);
    f.frequency.exponentialRampToValueAtTime(cut, t + dur * .6);
    o.connect(f).connect(envGain(d, t, .006, g, dur));
    o.start(t); o.stop(t + dur + .05);
  },
  lead(d, t, n, dur, g = .12, type = 'triangle', cut = 2400) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = hz(n);
    f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = 2;
    o.connect(f).connect(envGain(d, t, .01, g, dur));
    o.start(t); o.stop(t + dur + .05);
  },
  // duas serras desafinadas ±7 cents, ataque lento: pad ou coral
  pad(d, t, notes, dur, g = .06, cut = 650) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = .8;
    f.connect(envGain(d, t, Math.min(.6, dur * .3), g, dur * .5, dur * .3));
    for (const n of notes) for (const det of [-7, 7]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = det;
      o.connect(f);
      o.start(t); o.stop(t + dur + .1);
    }
  },
  bell(d, t, n, dur = 1.6, g = .1) {
    for (const [m, k] of [[1, 1], [2.76, .4], [5.4, .2]]) {
      const o = ctx.createOscillator();
      o.type = 'sine'; o.frequency.value = hz(n) * m;
      o.connect(envGain(d, t, .004, g * k, dur / m));
      o.start(t); o.stop(t + dur + .05);
    }
  },
  organ(d, t, notes, dur, g = .05) {
    const out = envGain(d, t, .08, g, .3, dur);
    for (const n of notes) for (const m of [1, 2, 3, 4]) {
      const o = ctx.createOscillator();
      o.type = 'sine'; o.frequency.value = hz(n) * m;
      const k = ctx.createGain(); k.gain.value = 1 / (m * m);
      o.connect(k).connect(out);
      o.start(t); o.stop(t + dur + .4);
    }
  },
  // falha: a nota pula de altura em degraus (som de sistema quebrado)
  glitch(d, t, n, dur, g = .07) {
    const o = ctx.createOscillator();
    o.type = 'square';
    const steps = 4;
    for (let i = 0; i < steps; i++) o.frequency.setValueAtTime(hz(n + [0, 12, -5, 7, 19][Math.floor(Math.random() * 5)]), t + i * dur / steps);
    o.connect(envGain(d, t, .002, g, dur));
    o.start(t); o.stop(t + dur + .05);
  },
  drone(d, t, notes, dur, g = .05) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 380;
    f.connect(envGain(d, t, 1.2, g, 1.5, dur - 1.5));
    for (const n of notes) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = hz(n);
      o.connect(f);
      o.start(t); o.stop(t + dur + .2);
    }
  },
};

/* ---------------------------------------------------------------- temas
   play(inst, step, t): step conta semicolcheias desde o início. */

const pick = list => list[Math.floor(Math.random() * list.length)];

const THEMES = {
  /* 92 BPM, Lá menor pentatônica: pad suave e arpejo espaçado. */
  menu: {
    bpm: 92,
    play(m, s, t) {
      const st = s % 16, bar = Math.floor(s / 16);
      const chords = [[57, 60, 64], [53, 57, 60], [48, 55, 60], [55, 59, 62]];
      const ch = chords[Math.floor(bar / 2) % 4];
      const beat = 60 / m.bpm;
      if (st === 0 && bar % 2 === 0) I.pad(m.out, t, ch, beat * 8, .05, 650);
      if (st === 0) I.kick(m.out, t, .18);
      if ([0, 6, 8, 14].includes(st)) {
        const arp = ch.map(n => n + 12).concat(ch[0] + 24);
        I.lead(m.out, t, arp[[0, 6, 8, 14].indexOf(st) % arp.length], beat * .9, .05, 'sine', 3200);
      }
    },
  },
  /* 118 BPM, Ré dórico: groove de baixo e motivo que muda a cada 4 compassos. */
  duel: {
    bpm: 118,
    play(m, s, t) { duelPlay(m, s, t, false); },
  },
  /* 142 BPM, Mi menor: chimbal dobrado, baixo galopante e contratempo. */
  clutch: {
    bpm: 142,
    play(m, s, t) { duelPlay(m, s, t, true); },
  },
  /* 155 BPM, Fá# frígio: coral grave, timbales e arpejo rápido. */
  boss: {
    bpm: 155,
    play(m, s, t) {
      const st = s % 16, bar = Math.floor(s / 16), beat = 60 / m.bpm, v = m.variant;
      const prog = [[54, 57, 61], [55, 59, 62], [54, 57, 61], [52, 56, 59]];
      const ch = prog[bar % 4];
      if (v === 'celestial') {
        // órgão celestial: metade do tempo, sinos e acordes longos
        if (st === 0) I.organ(m.out, t, ch.map(n => n - 12).concat(ch[0] + 7), beat * 4, .045);
        if (st === 0 || st === 8) I.kick(m.out, t, .7);
        if (st === 8) I.snare(m.out, t, .35);
        if (st % 4 === 2) I.bell(m.out, t, pick(ch) + 24, 1.4, .05);
        if (st === 0 && bar % 2 === 1) I.tom(m.out, t, 33, .6);
        return;
      }
      if (st === 0) I.pad(m.out, t, ch.map(n => n - 12), beat * 4, .055, 900);
      if (st === 0 || st === 8 || (st === 10 && bar % 2)) I.kick(m.out, t, .85);
      if (st === 4 || st === 12) I.snare(m.out, t, .42);
      if (st % 2 === 0) I.hat(m.out, t, .09);
      if ([0, 3, 6, 11].includes(st)) I.tom(m.out, t, st === 0 ? 30 : 37, st === 0 ? .7 : .45);
      if (st % 2 === 0) I.bass(m.out, t, ch[0] - 24, beat * .45, .22, 420);
      const arp = [ch[0], ch[1], ch[2], ch[0] + 12].map(n => n + 12);
      if (v === 'glitch') {
        if (Math.random() < .82) I.glitch(m.out, t, arp[st % 4], beat * .22, .05);
        if (Math.random() < .08) I.glitch(m.out, t + beat * .125, arp[(st + 2) % 4] + 12, beat * .12, .04);
      } else I.lead(m.out, t, arp[st % 4], beat * .22, .05, 'sawtooth', 1800);
    },
  },
  /* 76 BPM, Dó menor: drone grave e sinos soltos. */
  story: {
    bpm: 76,
    play(m, s, t) {
      const st = s % 16, bar = Math.floor(s / 16), beat = 60 / m.bpm;
      if (st === 0 && bar % 4 === 0) I.drone(m.out, t, [36, 43], beat * 16, .05);
      if (st % 4 === 0 && Math.random() < .3) I.bell(m.out, t, pick([60, 63, 65, 67, 70, 72]), 2.2, .06);
    },
  },
};

function duelPlay(m, s, t, clutch) {
  const st = s % 16, bar = Math.floor(s / 16), beat = 60 / m.bpm;
  const root = clutch ? 40 : 38; // Mi / Ré
  const prog = clutch ? [0, 3, -2, 1] : [0, 5, 0, -2];
  const r = root + prog[bar % 4];
  // bateria
  if (clutch ? st % 4 === 0 : (st === 0 || st === 8 || (st === 6 && bar % 2))) I.kick(m.out, t, .85);
  if (st === 4 || st === 12) I.snare(m.out, t, .4);
  if (clutch) { I.hat(m.out, t, st % 4 === 2 ? .12 : .06, st % 4 === 2); }
  else if (st % 2 === 0) I.hat(m.out, t, st % 4 === 2 ? .1 : .06);
  // baixo: colcheias (duel) ou galope (clutch)
  const gallop = [1, 0, 1, 1];
  if (clutch ? gallop[st % 4] : st % 2 === 0) I.bass(m.out, t, r + (st === 14 ? 7 : 0), beat * (clutch ? .22 : .42), .24, clutch ? 900 : 520);
  // motivo curto, muda a cada 4 compassos
  const scale = clutch ? [0, 2, 3, 5, 7, 8, 10, 12, 14] : [0, 2, 3, 5, 7, 9, 10, 12, 14];
  const phrase = Math.floor(bar / 4) % 3;
  const motifs = [[0, -1, 2, -1, 4, 3, -1, 2], [4, -1, 5, 4, 2, -1, 0, -1], [7, 6, 4, -1, 2, 4, -1, 1]];
  const note = motifs[phrase][Math.floor(st / 2)];
  if (st % 2 === 0 && note >= 0 && bar % 4 !== 3) {
    const n = root + 24 + scale[note] + (clutch ? 12 : 0);
    I.lead(m.out, t, n, beat * .45, clutch ? .07 : .06, clutch ? 'sawtooth' : 'triangle', clutch ? 3800 : 2000);
  }
  if (st === 0 && bar % 2 === 0) I.pad(m.out, t, [r + 12, r + 15, r + 19], beat * 8, .03, 700);
}

/* ---------------------------------------------------------------- agendador */

function newInstance(name, variant, at) {
  const out = ctx.createGain();
  out.gain.value = .0001;
  out.connect(input);
  return { name, theme: THEMES[name], bpm: THEMES[name].bpm, variant, out, step: 0, next: at, swapTo: null };
}

function fadeOut(inst, at) {
  inst.out.gain.cancelScheduledValues(at);
  inst.out.gain.setValueAtTime(Math.max(inst.out.gain.value, .0001), at);
  inst.out.gain.linearRampToValueAtTime(.0001, at + .6);
  inst.until = at + .7;
  fading.add(inst);
}

function schedule(inst) {
  // aba em segundo plano: se ficou muito para trás, pula (não toca tudo de uma vez)
  if (inst.next < ctx.currentTime - .25) inst.next = ctx.currentTime + .02;
  while (inst.next < ctx.currentTime + LOOK) {
    if (inst.swapTo && inst.step % 16 === 0) {
      // duel ↔ clutch: mesmo compasso, outro tema a partir daqui
      Object.assign(inst, { name: inst.swapTo, theme: THEMES[inst.swapTo], bpm: THEMES[inst.swapTo].bpm, swapTo: null });
    }
    try { inst.theme.play(inst, inst.step, inst.next); } catch { /* nunca quebrar o jogo por música */ }
    inst.next += 60 / inst.bpm / 4;
    inst.step++;
  }
}

function tick() {
  if (!ctx) return;
  if (cur) schedule(cur);
  for (const f of fading) {
    if (ctx.currentTime > f.until) { f.out.disconnect(); fading.delete(f); } else schedule(f);
  }
}

function start() {
  if (timer) return;
  timer = setInterval(tick, TICK);
}

function stopAll() {
  if (!ctx) return;
  if (cur) { fadeOut(cur, ctx.currentTime); cur = null; }
}

const PAIR = new Set(['duel', 'clutch']);

function apply() {
  if (!want || audioState().musicMuted || !isUnlocked()) { stopAll(); return; }
  const o = musicOut();
  if (!o) return;
  ({ ctx, input } = o);
  start();
  const { name, variant } = want;
  if (cur && cur.name === name && !cur.swapTo) { cur.variant = variant; return; }
  if (cur && PAIR.has(cur.name) && PAIR.has(name)) { cur.swapTo = name === cur.name ? null : name; cur.variant = variant; return; }
  // começa no próximo tempo da música atual (ou já)
  let at = ctx.currentTime + .06;
  if (cur) {
    const beat = 60 / cur.bpm, k = Math.ceil((ctx.currentTime + .03 - cur.next) / beat);
    at = Math.max(at, cur.next + Math.max(0, k) * beat);
    fadeOut(cur, at);
  }
  cur = newInstance(name, variant, at);
  cur.out.gain.setValueAtTime(.0001, at);
  cur.out.gain.linearRampToValueAtTime(1, at + .6);
}

export const music = {
  /* name: menu | duel | clutch | boss | story; variant: glitch | celestial (chefe). */
  play(name, { variant = null } = {}) {
    if (!THEMES[name]) return;
    if (want?.name === name && want?.variant === variant && cur) return;
    want = { name, variant };
    apply();
  },
  stop() { want = null; stopAll(); },
  current: () => want?.name ?? null,
  /* Batida curta por cima da trilha (traição no Modo História, etc.). */
  stinger(kind = 'hit') {
    if (audioState().musicMuted || !isUnlocked() || !ctx) return;
    const t = ctx.currentTime + .02, d = input;
    if (kind === 'betray') {
      for (let i = 0; i < 6; i++) I.tom(d, t + i * .07, 40 - i * 2, .5);
      I.kick(d, t + .45, 1); I.snare(d, t + .45, .6);
      I.pad(d, t + .45, [37, 40, 43, 46], 2.2, .08, 1200);
    } else {
      I.kick(d, t, 1); I.snare(d, t, .5);
    }
  },
};

// mudo, volume e o primeiro clique mudam o que deve tocar
onAudioChange(() => apply());
