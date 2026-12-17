/* Retratos desenhados por código, para personagens sem foto de rosto (como a Entidade ATM). */

/* Carrega um logo e troca o fundo branco por transparência. */
export function loadLogo(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const data = g.getImageData(0, 0, c.width, c.height);
      const px = data.data;
      for (let i = 0; i < px.length; i += 4) {
        const min = Math.min(px[i], px[i + 1], px[i + 2]);
        // quase branco vira transparente, com borda suave
        if (min > 235) px[i + 3] = 0;
        else if (min > 200) px[i + 3] = Math.round(px[i + 3] * (235 - min) / 35);
      }
      g.putImageData(data, 0, 0);
      resolve(c);
    };
    img.onerror = reject;
    img.src = src;
  });
}

/* Entidade ATM: vazio cósmico, manto e o logo como rosto (ou três olhos, sem logo). */
export function atmPortrait(logo = null, S = 600) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');

  // vazio cósmico
  const bg = g.createRadialGradient(S * .5, S * .42, 10, S * .5, S * .5, S * .78);
  bg.addColorStop(0, '#7a2318');
  bg.addColorStop(.45, '#24100d');
  bg.addColorStop(1, '#050203');
  g.fillStyle = bg;
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * .8})`;
    const r = Math.random() < .08 ? 2 : 1;
    g.fillRect(Math.random() * S, Math.random() * S, r, r);
  }

  // anéis com o código girando atrás do capuz
  g.save();
  g.translate(S * .5, S * .44);
  g.strokeStyle = 'rgba(255,122,82,.55)';
  g.lineWidth = 3;
  for (const r of [.40, .33]) { g.beginPath(); g.arc(0, 0, S * r, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = 'rgba(255,150,110,.9)';
  g.font = `bold ${S * .032}px monospace`;
  g.textAlign = 'center';
  const text = 'EnumCódigoTipo • SVCompras 6 • EnumCódigoTipo • SVCompras 6 • ';
  for (let i = 0; i < text.length; i++) {
    const a = (i / text.length) * Math.PI * 2;
    g.save();
    g.rotate(a);
    g.fillText(text[i], 0, -S * .365);
    g.restore();
  }
  g.restore();

  // manto e capuz
  const robe = g.createLinearGradient(0, S * .15, 0, S);
  robe.addColorStop(0, '#2e2624');
  robe.addColorStop(1, '#090606');
  g.fillStyle = robe;
  g.beginPath();
  g.moveTo(S * .5, S * .14);
  g.bezierCurveTo(S * .7, S * .15, S * .76, S * .4, S * .72, S * .6);
  g.bezierCurveTo(S * .9, S * .72, S * 1.02, S * .88, S * 1.02, S * 1.02);
  g.lineTo(-S * .02, S * 1.02);
  g.bezierCurveTo(-S * .02, S * .88, S * .1, S * .72, S * .28, S * .6);
  g.bezierCurveTo(S * .24, S * .4, S * .3, S * .15, S * .5, S * .14);
  g.fill();
  g.strokeStyle = 'rgba(216,69,47,.85)';
  g.lineWidth = 4;
  g.stroke();

  // rosto: só o vazio
  const voidGrad = g.createRadialGradient(S * .5, S * .44, 4, S * .5, S * .44, S * .17);
  voidGrad.addColorStop(0, '#000');
  voidGrad.addColorStop(.85, '#05010d');
  voidGrad.addColorStop(1, 'rgba(216,69,47,.6)');
  g.fillStyle = voidGrad;
  g.beginPath();
  g.ellipse(S * .5, S * .45, S * .14, S * .18, 0, 0, Math.PI * 2);
  g.fill();

  // três olhos
  const eye = (x, y, r) => {
    const glow = g.createRadialGradient(x, y, 0, x, y, r * 3.2);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(.25, 'rgba(95,240,255,.95)');
    glow.addColorStop(1, 'rgba(95,240,255,0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(x, y, r * 3.2, 0, Math.PI * 2); g.fill();
  };
  if (logo) {
    // o logo é o rosto: brilho vermelho por trás e o logo por cima
    const halo = g.createRadialGradient(S * .5, S * .45, 0, S * .5, S * .45, S * .2);
    halo.addColorStop(0, 'rgba(255,122,82,.55)');
    halo.addColorStop(1, 'rgba(255,122,82,0)');
    g.fillStyle = halo;
    g.beginPath(); g.arc(S * .5, S * .45, S * .2, 0, Math.PI * 2); g.fill();
    const d = S * .23;
    g.save();
    g.shadowColor = 'rgba(255,90,60,.9)';
    g.shadowBlur = S * .04;
    g.drawImage(logo, S * .5 - d / 2, S * .45 - d / 2, d, d);
    g.restore();
  } else {
    eye(S * .44, S * .47, S * .018);
    eye(S * .56, S * .47, S * .018);
    eye(S * .5, S * .38, S * .015);
  }

  // gema no peito
  g.save();
  g.translate(S * .5, S * .8);
  const gem = g.createRadialGradient(0, 0, 0, 0, 0, S * .09);
  gem.addColorStop(0, '#fff');
  gem.addColorStop(.3, '#d8452f');
  gem.addColorStop(1, 'rgba(216,69,47,0)');
  g.fillStyle = gem;
  g.beginPath(); g.arc(0, 0, S * .09, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffe2d8';
  g.beginPath(); g.moveTo(0, -S * .04); g.lineTo(S * .025, 0); g.lineTo(0, S * .04); g.lineTo(-S * .025, 0); g.fill();
  g.restore();

  return c.toDataURL('image/png');
}

/* O Honrado: elmo de cavaleiro com viseira brilhando, penacho e brasão. */
export function knightPortrait(S = 600) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const bg = g.createRadialGradient(S * .5, S * .4, 10, S * .5, S * .5, S * .8);
  bg.addColorStop(0, '#5a3a0c');
  bg.addColorStop(.5, '#1f1408');
  bg.addColorStop(1, '#070503');
  g.fillStyle = bg;
  g.fillRect(0, 0, S, S);
  // raios de luz atrás do elmo
  g.save();
  g.translate(S * .5, S * .42);
  for (let i = 0; i < 16; i++) {
    g.rotate(Math.PI / 8);
    g.fillStyle = `rgba(255,214,106,${i % 2 ? .07 : .13})`;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-S * .06, -S * .8); g.lineTo(S * .06, -S * .8); g.closePath(); g.fill();
  }
  g.restore();
  // penacho vermelho
  g.fillStyle = '#c8102e';
  g.beginPath();
  g.moveTo(S * .5, S * .14);
  g.bezierCurveTo(S * .78, S * .02, S * .86, S * .2, S * .74, S * .34);
  g.bezierCurveTo(S * .7, S * .24, S * .6, S * .2, S * .52, S * .24);
  g.fill();
  // elmo
  const steel = g.createLinearGradient(S * .25, 0, S * .75, 0);
  steel.addColorStop(0, '#5e6670'); steel.addColorStop(.45, '#e8edf2'); steel.addColorStop(.6, '#b9c2cc'); steel.addColorStop(1, '#4a525c');
  g.fillStyle = steel;
  g.beginPath();
  g.moveTo(S * .27, S * .74);
  g.lineTo(S * .27, S * .4);
  g.quadraticCurveTo(S * .5, S * .1, S * .73, S * .4);
  g.lineTo(S * .73, S * .74);
  g.quadraticCurveTo(S * .5, S * .86, S * .27, S * .74);
  g.fill();
  g.strokeStyle = '#ffd36a'; g.lineWidth = S * .018;
  g.stroke();
  // crista dourada e viseira com olhos acesos
  g.fillStyle = '#ffd36a';
  g.fillRect(S * .49, S * .2, S * .02, S * .5);
  g.fillStyle = '#0b0d12';
  g.fillRect(S * .31, S * .46, S * .38, S * .07);
  g.save();
  g.shadowColor = '#7fd8ff'; g.shadowBlur = S * .05;
  g.fillStyle = '#bff0ff';
  g.fillRect(S * .36, S * .48, S * .09, S * .025);
  g.fillRect(S * .55, S * .48, S * .09, S * .025);
  g.restore();
  for (let i = 0; i < 5; i++) { g.fillStyle = '#0b0d12'; g.fillRect(S * (.37 + i * .06), S * .6, S * .025, S * .09); }
  // ombreiras e o brasão no peito
  g.fillStyle = '#9aa3ad';
  g.beginPath(); g.ellipse(S * .16, S * .92, S * .2, S * .12, -.3, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(S * .84, S * .92, S * .2, S * .12, .3, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffd36a';
  g.font = `bold ${S * .12}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('⚜', S * .5, S * .93);
  return c.toDataURL('image/png');
}

/* Lê uma pixel art e devolve a grade de pixels (para montar o boneco de cubos). */
export function loadPixelGrid(src, cells = 16) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const step = img.width / cells;
      const out = [];
      for (let y = 0; y < cells; y++) {
        for (let x = 0; x < cells; x++) {
          const [r, gg, b, a] = g.getImageData(Math.floor((x + .5) * step), Math.floor((y + .5) * step), 1, 1).data;
          if (a > 128) out.push({ x, y, color: `rgb(${r},${gg},${b})`, red: r > 120 && gg < 60 });
        }
      }
      resolve({ cells, pixels: out });
    };
    img.onerror = reject;
    img.src = src;
  });
}
