/* Efeitos sonoros sintetizados com Web Audio (nenhum arquivo de áudio). */

let ctx = null;
let master = null;
let muted = false;
let unlocked = false; // só toca depois de um clique (política de autoplay)
try { muted = localStorage.getItem('duelo-muted') === '1'; } catch { /* sem storage */ }

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : .5;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function unlockAudio() { unlocked = true; ensure(); }
export function isMuted() { return muted; }
export function setMuted(value) {
  muted = value;
  try { localStorage.setItem('duelo-muted', value ? '1' : '0'); } catch { /* ok */ }
  if (master) master.gain.value = muted ? 0 : .5;
}

let noiseBuf = null;
function noise() {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  return src;
}

function env(gainNode, t, attack, peak, decay) {
  gainNode.gain.setValueAtTime(0.0001, t);
  gainNode.gain.exponentialRampToValueAtTime(peak, t + attack);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone(type, f0, f1, dur, peak = .3, delay = 0) {
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
  env(g, t, .01, peak, dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur + .05);
}

function burst(filterType, f0, f1, dur, peak = .5, delay = 0, q = 1) {
  const t = ctx.currentTime + delay;
  const n = noise();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  f.type = filterType; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
  env(g, t, .005, peak, dur);
  n.connect(f).connect(g).connect(master);
  n.start(t); n.stop(t + dur + .05);
}

const sounds = {
  click()   { tone('triangle', 900, 1400, .06, .12); },
  hover()   { tone('sine', 1200, 1500, .04, .05); },
  card()    { burst('bandpass', 800, 3000, .25, .25, 0, 2); tone('sine', 500, 900, .2, .08); },
  summon() {
    tone('sawtooth', 120, 900, 1.1, .12);
    tone('sine', 300, 1800, 1.2, .1, .1);
    burst('highpass', 2000, 8000, 1.2, .12, .2);
    tone('sine', 70, 40, .8, .5, 1.05);
    burst('lowpass', 900, 100, .9, .5, 1.05);
  },
  punch()   { tone('sine', 160, 45, .22, .7); burst('lowpass', 2500, 300, .12, .5); },
  whoosh()  { burst('bandpass', 400, 2400, .3, .3, 0, 3); },
  zap()     { tone('sawtooth', 1400, 120, .35, .2); burst('highpass', 3000, 6000, .3, .3); },
  thunder() {
    burst('highpass', 4000, 1500, .15, .9);
    tone('square', 1800, 60, .25, .15);
    burst('lowpass', 1200, 60, 1.8, .9, .05);
    burst('lowpass', 300, 40, 2.2, .6, .25);
  },
  explosion() {
    burst('lowpass', 1800, 50, 1.5, 1);
    tone('sine', 110, 25, 1.2, .9);
    burst('highpass', 3000, 800, .3, .4);
  },
  incoming() { burst('bandpass', 300, 1800, 1.0, .35, 0, 4); tone('sawtooth', 300, 80, 1.0, .06); },
  fire()     { burst('bandpass', 600, 2400, .5, .35, 0, 1.5); tone('sawtooth', 200, 600, .4, .08); },
  sonic() {
    for (let i = 0; i < 5; i++) tone('square', 220 + i * 60, 160, .18, .08, i * .09);
    tone('sine', 90, 50, .7, .4);
  },
  heal()    { [523, 659, 784, 1046].forEach((f, i) => tone('sine', f, f * 1.01, .35, .18, i * .08)); },
  shield()  { tone('triangle', 300, 900, .4, .2); tone('sine', 1200, 1250, .6, .08, .15); },
  badge()   { tone('square', 880, 880, .12, .12); tone('square', 660, 660, .2, .12, .14); },
  denied()  { tone('square', 220, 200, .35, .2); tone('square', 233, 210, .35, .12); },
  hit()     { burst('lowpass', 3000, 200, .2, .5); tone('square', 180, 60, .15, .15); },
  crit()    { tone('sawtooth', 1200, 2400, .15, .15); },
  stun()    { [1200, 1500, 1200, 1500].forEach((f, i) => tone('sine', f, f, .08, .07, i * .09)); },
  burn()    { burst('bandpass', 900, 400, .4, .3, 0, 2); },
  death()   { tone('sawtooth', 400, 40, 1.2, .2); burst('lowpass', 800, 60, 1.2, .4, .1); },
  turn()    { tone('sine', 660, 660, .1, .1); tone('sine', 990, 990, .14, .1, .09); },
  bigExplosion() {
    burst('lowpass', 2500, 30, 2.6, 1);
    tone('sine', 90, 18, 2.2, 1);
    burst('highpass', 4000, 600, .5, .5);
    burst('lowpass', 500, 40, 2.4, .7, .3);
  },
  rumble()  { burst('lowpass', 220, 40, 1.1, .8); tone('sine', 55, 30, 1, .5); },
  slam()    { tone('sine', 120, 30, .6, 1); burst('lowpass', 1500, 80, .5, .9); },
  shatter() { burst('highpass', 3000, 9000, .4, .35); [2400, 3100, 2700].forEach((f, i) => tone('triangle', f, f * .7, .2, .08, i * .05)); },
  siren()   { for (let i = 0; i < 3; i++) { tone('sawtooth', 500, 900, .35, .08, i * .7); tone('sawtooth', 900, 500, .35, .08, i * .7 + .35); } },
  charge()  { tone('sawtooth', 80, 1600, 1.1, .1); tone('sine', 160, 3200, 1.1, .06); burst('bandpass', 300, 5000, 1.1, .2, 0, 3); },
  water()   { burst('bandpass', 800, 1600, 1.1, .45, 0, .8); burst('highpass', 2500, 5000, 1, .15); },
  wave()    { burst('lowpass', 300, 1800, 1.2, .7); burst('lowpass', 1800, 100, 1.4, .9, 1.1); tone('sine', 60, 35, 2, .4); },
  yawn()    { tone('sine', 420, 180, 1.1, .2); tone('sine', 300, 140, 1.1, .1, .05); },
  engine()  { tone('sawtooth', 60, 140, 1.3, .15); tone('square', 45, 110, 1.3, .08); },
  honk()    { tone('square', 420, 420, .2, .14); tone('square', 525, 525, .2, .1); },
  crash()   { burst('highpass', 1500, 6000, .5, .6); burst('lowpass', 1200, 60, 1.2, .9); tone('sine', 140, 30, .8, .8); },
  error()   { tone('square', 880, 880, .12, .15); tone('square', 587, 587, .3, .15, .13); },
  tick()    { tone('square', 2400, 1800, .03, .12); tone('square', 1500, 1200, .03, .1, .12); },
  bell()    { [220, 440, 663, 1108].forEach((f, i) => tone('sine', f, f * .995, 1.1 - i * .18, .3 / (i + 1))); },
  clang()   { [523, 1240, 2210].forEach(f => tone('triangle', f, f * .97, .35, .16)); burst('highpass', 4000, 2500, .08, .35); },
  boing()   { tone('sine', 180, 620, .16, .3); tone('sine', 620, 240, .2, .2, .15); },
  flutter() { for (let i = 0; i < 7; i++) burst('bandpass', 700, 1500, .05, .22, i * .06, 2); },
  rage()    { tone('sawtooth', 70, 210, .7, .25); burst('lowpass', 300, 1600, .7, .5); },
  win()     { [523, 659, 784, 1046, 1318].forEach((f, i) => tone('triangle', f, f, .4, .2, i * .12)); },
  lose()    { [392, 349, 311, 261].forEach((f, i) => tone('triangle', f, f * .98, .5, .18, i * .2)); },
};

export function sfx(name) {
  if (muted || !unlocked) return;
  if (!ensure()) return;
  try { sounds[name]?.(); } catch { /* nunca quebrar o jogo por som */ }
}
