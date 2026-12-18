/* ==========================================================================
   Narração: frases que explodem na tela nos momentos raros e, se o jogador
   ligar (botão 🎙️), a voz do navegador lendo os supremos em português.
   ========================================================================== */

import { sfx, duck } from './sfx.js';

const KEY = 'duelo-voz';
let voiceOn = false;
try { voiceOn = localStorage.getItem(KEY) === '1'; } catch { /* sem storage */ }

export const canSpeak = 'speechSynthesis' in window;
export const isVoiceOn = () => voiceOn && canSpeak;
export function setVoice(on) {
  voiceOn = on;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* ok */ }
  if (!on && canSpeak) speechSynthesis.cancel();
}

export function speak(text, { rate = 1.08, pitch = .75 } = {}) {
  if (!isVoiceOn()) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[^\p{L}\p{N}\s.,!?%-]/gu, ' '));
    u.lang = 'pt-BR'; u.rate = rate; u.pitch = pitch; u.volume = 1;
    const voice = speechSynthesis.getVoices().find(v => v.lang.replace('_', '-').toLowerCase().startsWith('pt-br'));
    if (voice) u.voice = voice;
    speechSynthesis.speak(u);
    duck(.32, Math.min(3, .4 + text.length * .06), .6); // a música abaixa enquanto o narrador fala
  } catch { /* navegador sem voz */ }
}

const LINES = {
  vacuo: ['NO VÁCUO!', 'O supremo passou reto', '#7dffea'],
  overkill: ['FOI DE F!', 'Nem precisava de tudo isso', '#ff5d6e'],
  lapada: ['QUE LAPADA!', 'Essa doeu até em quem assistiu', '#ffb52e'],
  varreu: ['VARREU O CHÃO!', 'Ninguém caiu', '#74f0c4'],
  sufoco: ['NO SUFOCO!', 'Ganhou por um fio de vida', '#ffd84a'],
  primeiro: ['PRIMEIRO TOMBO!', 'Abriu o placar', '#ff9bd9'],
  golcontra: ['GOL CONTRA!', 'O deploy voltou', '#ff7a3d'],
  bomba: ['ERA BOMBA!', 'A caixa não gostou de você', '#ff3b3b'],
  virada: ['É VIRADA!', 'Do nada, ganhou', '#b18cff'],
};

let queue = Promise.resolve(), pending = 0;
/* A tela final espera os gritos acabarem para não ficar um por cima do outro. */
export const quiet = () => queue;

/* Mostra uma frase. Se várias caírem juntas, entram em fila (no máximo duas). */
export function narrate(id) {
  const line = LINES[id];
  if (!line || pending >= 2) return;
  pending++;
  queue = queue.then(() => new Promise(resolve => {
    const [text, sub, color] = line;
    const el = document.createElement('div');
    el.className = 'shout';
    el.style.setProperty('--c', color);
    el.innerHTML = `<b>${[...text].map((ch, i) => `<i style="--i:${i}">${ch === ' ' ? '&nbsp;' : ch}</i>`).join('')}</b><small>${sub}</small>`;
    document.body.append(el);
    sfx('shout');
    speak(text.toLowerCase(), { rate: 1.15, pitch: .6 });
    setTimeout(() => el.classList.add('is-out'), 1150);
    setTimeout(() => { el.remove(); pending--; resolve(); }, 1420);
  }));
}
