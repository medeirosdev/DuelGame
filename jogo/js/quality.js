/* ==========================================================================
   Qualidade gráfica. "Auto" escolhe pelo aparelho e, durante o jogo, mede o
   FPS: se ficar abaixo de ~45, desce um nível sozinho (nunca sobe, para não
   ficar oscilando). A escolha manual fica salva no navegador.
   ========================================================================== */

export const PRESETS = {
  alta: { label: 'Alta', pixelRatio: 2, msaa: 4, shadows: true, shadowSize: 2048, shadowEvery: 1, bloom: true, post: true, particles: 1 },
  media: { label: 'Média', pixelRatio: 1.25, msaa: 2, shadows: true, shadowSize: 1024, shadowEvery: 2, bloom: true, post: true, particles: .7 },
  baixa: { label: 'Baixa', pixelRatio: 1, msaa: 0, shadows: false, shadowSize: 512, shadowEvery: 3, bloom: false, post: false, particles: .45 },
  minima: { label: 'Mínima', pixelRatio: .7, msaa: 0, shadows: false, shadowSize: 512, shadowEvery: 3, bloom: false, post: false, particles: .3 },
};
export const ORDER = ['alta', 'media', 'baixa', 'minima'];
export const CHOICES = ['auto', 'alta', 'media', 'baixa'];

const KEY = 'duelo-qualidade';
export function savedChoice() {
  try { const v = localStorage.getItem(KEY); return CHOICES.includes(v) ? v : 'auto'; } catch { return 'auto'; }
}
export function saveChoice(choice) {
  try { localStorage.setItem(KEY, choice); } catch { /* sem storage */ }
}

/* Palpite inicial do modo automático, pelo tipo de aparelho. */
export function guessLevel() {
  const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 8;
  if (mobile) return cores >= 8 && memory >= 6 ? 'media' : 'baixa';
  if (cores <= 4 || memory <= 4) return 'media';
  return 'alta';
}

/* Mede o FPS em janelas de 2 s e pede para descer de nível quando necessário. */
export class AutoQuality {
  constructor(onDrop) {
    this.onDrop = onDrop;
    this.frames = 0;
    this.time = 0;
    this.cooldown = 3; // espera o jogo assentar antes de julgar
    this.enabled = true;
    this.fps = 60;
  }

  sample(realDt) {
    this.frames++;
    this.time += realDt;
    this.cooldown -= realDt;
    if (this.time < 2) return;
    this.fps = this.frames / this.time;
    this.frames = 0;
    this.time = 0;
    if (!this.enabled || this.cooldown > 0 || document.hidden) return;
    if (this.fps < 45) {
      this.cooldown = 4;
      this.onDrop(this.fps);
    }
  }
}
