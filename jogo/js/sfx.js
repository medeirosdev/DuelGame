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
  /* baú: cada nível sobe o tom e ganha mais camadas */
  chestRattle(n = 0) { for (let i = 0; i < 6; i++) { tone('square', 170 + n * 30, 90, .05, .12, i * .065); burst('bandpass', 1800 + n * 300, 900, .05, .35, i * .065, 3); } },
  chestUp(n = 0) {
    const root = 330 * Math.pow(2, n * 3 / 12);
    [1, 1.25, 1.5, 2].forEach((m, i) => { tone('triangle', root * m, root * m * 1.01, .5, .2, i * .055); tone('sine', root * m * 2, root * m * 2, .35, .07, i * .055); });
    tone('sine', 110, 45, .35, .5);
  },
  chestRise(n = 0) {
    const d = .95 + n * .13;
    tone('sawtooth', 90, 900 + n * 250, d, .1); tone('sine', 180, 2400, d, .08); burst('bandpass', 300, 7000, d, .25, 0, 2);
    for (let i = 0; i < 12; i++) tone('triangle', 500 + i * 90, 560 + i * 90, .07, .08, d * Math.sqrt(i / 12));
  },
  chestOpen(n = 0) {
    tone('sine', 90, 28, 1.1, .9); burst('lowpass', 2400, 90, .9, .7); burst('highpass', 4000, 9000, 1.2, .16, .05);
    const chord = [[262, 330, 392], [294, 370, 440, 587], [330, 415, 494, 659], [392, 494, 587, 784, 988], [440, 554, 659, 880, 1109, 1319]][n];
    chord.forEach((f, i) => { tone('triangle', f, f, 1.5 + n * .25, .16, .04 * i); tone('sawtooth', f / 2, f / 2, 1 + n * .2, .035, .04 * i); tone('sine', f * 2, f * 2.01, 1.2, .06, .1 + .05 * i); });
    if (n >= 3) [784, 988, 1175, 1568, 1976, 2349].forEach((f, i) => tone('sine', f, f, .5, .1, .35 + i * .09));
  },
  reveal(n = 0) {
    burst('bandpass', 1200, 4200, .18, .25, 0, 2);
    const notes = [[523, 659], [587, 740, 880], [659, 831, 988, 1319], [784, 988, 1175, 1568, 1976], [880, 1109, 1319, 1760, 2217, 2637]][n];
    notes.forEach((f, i) => { tone('triangle', f, f, .45 + n * .12, .2, i * .07); tone('sine', f * 2, f * 2, .3 + n * .1, .06, i * .07); });
    if (n >= 3) { tone('sine', 98, 49, .9, .5); notes.forEach((f, i) => tone('sine', f * 1.5, f * 1.5, .6, .06, .5 + i * .06)); }
  },
  /* emotes */
  emDance() { // quatro compassos de um funk de 8 bits
    for (let i = 0; i < 8; i++) { const t = i * .176 * 2; tone('sine', 120, 45, .14, .5, t); if (i % 2) burst('bandpass', 1800, 900, .1, .3, t, 1.5); tone('square', [330, 330, 392, 330, 440, 392, 330, 294][i], [330, 330, 392, 330, 440, 392, 330, 294][i], .12, .07, t + .17); }
  },
  emKiss()  { burst('bandpass', 900, 3400, .13, .35, .1, 5); tone('sine', 620, 1500, .12, .22, .78); tone('sine', 1500, 900, .1, .12, .88); [1046, 1318, 1568].forEach((f, i) => tone('triangle', f, f, .22, .09, 1 + i * .09)); },
  emPoint() { [0, .7, 1.05].forEach((d, i) => { tone('sawtooth', i ? 311 : 233, i ? 300 : 225, i === 2 ? .5 : .2, .13, d); tone('square', i ? 155 : 116, i ? 150 : 112, i === 2 ? .5 : .2, .08, d); }); },
  emLaugh() { for (let i = 0; i < 11; i++) { const f = 560 - i * 22 + (i % 3) * 60; tone('triangle', f, f * .62, .1, .22, i * .2); burst('bandpass', 1500, 800, .07, .12, i * .2, 3); } tone('sine', 900, 180, .5, .16, 2.3); },
  /* narração, caixa, fotos e o sistema travado */
  shout()   { tone('sawtooth', 196, 392, .16, .16); tone('sawtooth', 247, 494, .16, .12, .02); tone('sine', 110, 38, .5, .6, .08); burst('lowpass', 2600, 200, .35, .5, .08); },
  shutter() { burst('highpass', 3000, 6000, .05, .5); tone('square', 1600, 700, .04, .15); burst('highpass', 2500, 5000, .06, .4, .1); },
  osError() { tone('triangle', 494, 494, .1, .2); tone('triangle', 370, 350, .26, .22, .1); },
  // Modo História
  roar()    { tone('sawtooth', 70, 38, 1.4, .5); tone('square', 92, 46, 1.3, .18, .05); burst('lowpass', 600, 60, 1.5, .8); burst('bandpass', 180, 90, 1.2, .4, .1, 4); },
  blip()    { tone('square', 620 + Math.random() * 120, 600, .035, .035); },
  chapter() { tone('sine', 98, 98, 1.6, .35); [196, 247, 294, 392].forEach((f, i) => tone('triangle', f, f, 1.1, .09, .15 + i * .14)); burst('lowpass', 900, 80, 1.4, .3); },
  seal()    { [784, 988, 1175, 1568].forEach((f, i) => tone('sine', f, f, .6, .14, i * .09)); burst('highpass', 4000, 9000, .5, .12, .2); },
  choice()  { tone('triangle', 330, 440, .12, .14); tone('triangle', 440, 660, .14, .1, .08); },
  win()     { [523, 659, 784, 1046, 1318].forEach((f, i) => tone('triangle', f, f, .4, .2, i * .12)); },
  lose()    { [392, 349, 311, 261].forEach((f, i) => tone('triangle', f, f * .98, .5, .18, i * .2)); },
};

export function sfx(name, arg) {
  if (muted || !unlocked) return;
  if (!ensure()) return;
  try { sounds[name]?.(arg); } catch { /* nunca quebrar o jogo por som */ }
}
