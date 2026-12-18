/* ==========================================================================
   Arena 3D: cenário, câmera, partículas e todos os poderes.
   Tudo é feito com primitivas do Three.js — nenhum modelo externo.
   ========================================================================== */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Particles, Smoke, Sparks, Decals, CinematicShader, PT } from './fx.js';
import { ELEMENTS, photoUrl, baseId } from './data.js';
import { sfx } from './sfx.js';
import { Fighter } from './fighter.js';
import { drawnFace } from './heroes3d.js';
import { POWERS, PowerTools } from './powers.js';
import { StageParts, SCAR_OF, BUG_POWERS, BUG_AOE } from './stage.js';
import { ONYX_POWERS, ONYX_AOE, onyxReset } from './onyx.js';
import { NEW_POWERS } from './newpowers.js';
import { THEMES, themeById, mergeStatic } from './themes.js';
import { PRESETS, AutoQuality } from './quality.js';
import {
  V, rand, pick, ease, tween, updateTweens, wait, hdr, loadImage, canvasTexture, getTimeScale, setTimeScale, freeze, skinNormal, glowTexture, digitTexture,
  glowSprite, textSprite, labelSprite, makeCrown, makePhone, makeDrone, galaxyScreen, dispose, reduceMotion,
} from './util.js';

export { wait, setTimeScale, THEMES };

/* Recorta o rosto da foto e esfuma as bordas para enrolar na cabeça. */
async function faceTexture(char) {
  const img = await loadImage(photoUrl(char));
  const tex = canvasTexture(512, 512, (g, S) => {
    const { cx, cy, size, tilt = 0 } = char.face;
    const k = S / (size * img.width);
    g.save();
    g.translate(S / 2, S / 2);
    g.rotate(-tilt * Math.PI / 180); // endireita selfie torta
    g.drawImage(img, -cx * img.width * k, -cy * img.height * k, img.width * k, img.height * k);
    g.restore();
    g.globalCompositeOperation = 'destination-in';
    const grad = g.createRadialGradient(S / 2, S / 2, S * .3, S / 2, S / 2, S * .5);
    grad.addColorStop(0, '#000');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, S, S);
  });
  tex.userData.shared = true;
  return tex;
}

function runeTexture() {
  const tex = canvasTexture(512, 512, (g, S) => {
    const c = S / 2;
    g.strokeStyle = '#fff'; g.fillStyle = '#fff';
    g.lineWidth = 6;
    g.beginPath(); g.arc(c, c, S * .47, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3;
    g.beginPath(); g.arc(c, c, S * .40, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(c, c, S * .22, 0, Math.PI * 2); g.stroke();
    for (let k = 0; k < 2; k++) {
      g.beginPath();
      for (let i = 0; i <= 3; i++) {
        const a = (i / 3) * Math.PI * 2 + k * Math.PI / 3 - Math.PI / 2;
        const x = c + Math.cos(a) * S * .40, y = c + Math.sin(a) * S * .40;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
    g.font = 'bold 30px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const glyphs = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      g.save();
      g.translate(c + Math.cos(a) * S * .435, c + Math.sin(a) * S * .435);
      g.rotate(a + Math.PI / 2);
      g.fillText(glyphs[i % glyphs.length], 0, 0);
      g.restore();
    }
  });
  tex.userData.shared = true;
  return tex;
}

const FIRE = ['#ff5a1a', '#ffb03a', '#ffe9a0', '#ff2a00'];

/* Anel suave para as ondas de choque (melhor que um anel chapado). */
const ringTex = canvasTexture(256, 256, (g, S) => {
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grd.addColorStop(0, 'rgba(255,255,255,0)');
  grd.addColorStop(.62, 'rgba(255,255,255,0)');
  grd.addColorStop(.84, 'rgba(255,255,255,.55)');
  grd.addColorStop(.92, 'rgba(255,255,255,1)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
});
ringTex.userData.shared = true;
const ROCK = new THREE.MeshStandardMaterial({ color: 0x6e5238, roughness: 1, flatShading: true });

/* --------------------------------------------------------------- arena */

export class Arena {
  constructor(canvas) {
    this.fighters = [null, null];
    this.squad = new Set(); // batalha de boss: o time inteiro em campo
    this.bossProps = []; // objetos que ficam até o fim da luta (estandarte)
    this.homes = [V(-3.3, 0, .3), V(3.3, 0, .3)];
    this.sideColors = ['#74f0c4', '#ff5d8f'];
    this.mode = 'menu';
    this.epoch = 0;
    this.shakeAmt = 0;
    this.faces = new Map();
    this.camVel = V();
    this.lookVel = V();
    this.cinemaShot = null;
    this.clock = new THREE.Clock();

    // o antialias vem do alvo com MSAA do composer (o do canvas não vale com pós-produção)
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x0b0614, 20, 48);
    this.camera = new THREE.PerspectiveCamera(42, 1, .1, 200);
    this.camPos = V(0, 5, 13);
    this.camLook = V(0, 1.4, 0);
    this.camera.position.copy(this.camPos);

    // reflexos de ambiente: metais, ouro, telas e olhos ganham brilho de verdade
    const pmrem = new THREE.PMREMGenerator(r);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
    scene.environmentIntensity = .28;
    pmrem.dispose();

    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, target);
    this.composer.addPass(new RenderPass(scene, this.camera));
    // limiar acima de 1: só o que é emissivo de verdade (HDR) brilha; roupa clara iluminada não
    // proteção: um pixel NaN vindo de qualquer shader viraria blocos pretos no bloom
    this.sanitize = new ShaderPass({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
        void main(){
          vec4 c = texture2D(tDiffuse, vUv);
          if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0);
          gl_FragColor = c;
        }`,
    });
    this.composer.addPass(this.sanitize);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .8, .5, 1.05);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.cine = new ShaderPass(CinematicShader);
    this.composer.addPass(this.cine);
    this.fovKick = 0;

    this.auto = new AutoQuality(fps => this.onAutoDrop?.(fps));
    this.particles = new Particles(scene);
    this.smoke = new Smoke(scene);
    this.sparks = new Sparks(scene);
    this.decals = new Decals(scene);
    this.buildWorld();
    this.resize();
    addEventListener('resize', () => this.resize());
    r.setAnimationLoop(() => this.frame());
  }

  /* ---- cenário */
  buildWorld() {
    const scene = this.scene;
    this.hemi = new THREE.HemisphereLight(0x9c8cff, 0x1a0f2a, 1.1);
    scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(4, 11, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 });
    sun.shadow.bias = -.0002;
    sun.shadow.normalBias = .05;
    scene.add(sun);
    for (const [x, col] of [[-8, 0x74f0c4], [8, 0xff5d8f]]) {
      const l = new THREE.PointLight(col, 40, 22);
      l.position.set(x, 4, -3);
      scene.add(l);
    }
    this.flashLight = new THREE.PointLight(0xffffff, 0, 30);
    scene.add(this.flashLight);
    // uma luz por lado, emprestada ao lutador em campo
    this.sideLights = [0, 1].map(() => {
      const l = new THREE.PointLight(0xffffff, 0, 5);
      scene.add(l);
      return l;
    });

    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(7, 6.4, .7, 96),
      new THREE.MeshStandardMaterial({ color: 0x1a1229, roughness: .8, metalness: .2 }),
    );
    platform.position.y = -.36;
    platform.receiveShadow = true;
    scene.add(platform);

    this.top = new THREE.Mesh(
      new THREE.CircleGeometry(7, 96),
      new THREE.MeshStandardMaterial({ emissive: 0xffffff, emissiveIntensity: .35, roughness: .48, metalness: .3 }),
    );
    // relevo sutil no piso e um pouco de reflexo do ambiente
    const floorBump = skinNormal.clone();
    floorBump.repeat.set(14, 14);
    floorBump.needsUpdate = true;
    this.top.material.normalMap = floorBump;
    this.top.material.normalScale = new THREE.Vector2(.45, .45);
    this.top.rotation.x = -Math.PI / 2;
    this.top.position.y = .001;
    this.top.receiveShadow = true;
    scene.add(this.top);

    this.rim = new THREE.Mesh(new THREE.TorusGeometry(7.02, .05, 8, 160), new THREE.MeshBasicMaterial({ color: hdr('#74f0c4', 1.4) }));
    this.rim.rotation.x = Math.PI / 2;
    scene.add(this.rim);

    const rune = runeTexture();
    this.circles = this.homes.map((h, i) => {
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(1.5, 64),
        new THREE.MeshBasicMaterial({ map: rune, color: hdr(this.sideColors[i], 1.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.copy(h).setY(.02);
      scene.add(m);
      return m;
    });

    const starGeo = new THREE.BufferGeometry();
    const sp = new Float32Array(1500 * 3);
    for (let i = 0; i < 1500; i++) {
      const v = V(rand(-1, 1), rand(-.2, 1), rand(-1, 1)).normalize().multiplyScalar(rand(60, 90));
      sp.set([v.x, v.y, v.z], i * 3);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: .25, fog: false, transparent: true, opacity: .8 }));
    scene.add(this.stars);

    this.themeCache = new Map();
    this.updaters = [];
    this.setTheme(THEMES[0].id);
  }

  /* Prepara uma arena (texturas + objetos) e guarda pronta, escondida. */
  prepareTheme(theme) {
    let entry = this.themeCache.get(theme.id);
    if (!entry) {
      const floor = canvasTexture(1024, 1024, (g, S) => theme.floor(g, S));
      floor.userData.shared = true;
      entry = { sky: theme.sky(), floor };
      this.themeCache.set(theme.id, entry);
    }
    if (!entry.group) {
      const group = new THREE.Group();
      const updaters = [];
      theme.build({ group, updaters, particles: this.particles });
      mergeStatic(group);
      group.visible = false;
      this.scene.add(group);
      Object.assign(entry, { group, updaters });
    }
    return entry;
  }

  /* Troca a arena: céu, piso, luz e objetos do cenário (ver themes.js). */
  setTheme(id) {
    const theme = themeById(id);
    if (this.theme === theme) return theme;
    this.theme = theme;
    const entry = this.prepareTheme(theme);
    this.scene.background = entry.sky;
    this.scene.fog.color.set(theme.fog);
    this.hemi.color.set(theme.hemi[0]);
    this.hemi.groundColor.set(theme.hemi[1]);
    this.hemi.intensity = this.hemiBase = theme.hemi[2];
    this.top.material.map = this.top.material.emissiveMap = entry.floor;
    this.top.material.emissiveIntensity = theme.floorGlow;
    this.top.material.needsUpdate = true;
    this.rim.material.color.copy(hdr(theme.rim, 1.4));
    this.stars.visible = theme.stars;
    this.dustColors = theme.dust;
    for (const e of this.themeCache.values()) if (e.group) e.group.visible = e === entry;
    this.updaters = entry.updaters;
    return theme;
  }

  /* ---- desempenho */
  applyQuality(level) {
    const q = this.q = PRESETS[level];
    this.quality = level;
    const pr = Math.min(devicePixelRatio, q.pixelRatio);
    this.renderer.setPixelRatio(pr);
    this.composer.setPixelRatio(pr);
    for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      if (rt.samples !== q.msaa) { rt.samples = q.msaa; rt.dispose(); }
    }
    this.renderer.shadowMap.enabled = q.shadows;
    this.sun.castShadow = q.shadows;
    if (this.sun.shadow.mapSize.x !== q.shadowSize) {
      this.sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.renderer.shadowMap.autoUpdate = q.shadowEvery === 1;
    this.renderer.shadowMap.needsUpdate = true;
    this.bloom.enabled = q.bloom;
    this.sanitize.enabled = q.bloom; // sem bloom, um NaN seria só um ponto: não precisa
    this.cine.enabled = q.post;
    this.particles.budget = this.smoke.budget = this.sparks.budget = q.particles;
    this.resize();
    document.body.dataset.quality = level;
  }

  makePillarMaterial(color) {
    return new THREE.ShaderMaterial({
      uniforms: { uColor: { value: hdr(color, 2.2) }, uAlpha: { value: 0 } },
      vertexShader: `varying vec2 vUv; varying float vEdge;
        void main(){
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vec3 n = normalize(mat3(modelMatrix) * normal);
          vEdge = 1.0 - abs(dot(n, normalize(cameraPosition - wp.xyz)));
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying vec2 vUv; varying float vEdge;
        void main(){
          float rays = .75 + .25 * sin(vUv.x * 60.0 + vUv.y * 8.0);
          float a = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.4) * (.12 + pow(clamp(vEdge, 0.0, 1.0), 2.0) * .9) * rays * uAlpha;
          gl_FragColor = vec4(uColor, a);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
  }

  makeSwirlMaterial(a, b) {
    return new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uA: { value: hdr(a, 1.8) }, uB: { value: hdr(b, 2.2) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime; uniform vec3 uA; uniform vec3 uB; varying vec2 vUv;
        void main(){
          vec2 p = vUv - .5; float r = length(p); float a = atan(p.y, p.x + 1e-5);
          float s = sin(a * 6.0 + r * 34.0 - uTime * 7.0) * .5 + .5;
          gl_FragColor = vec4(mix(uA, uB, s) * (1.4 - r * 2.0), smoothstep(.5, .3, r));
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
  }

  /* Fotografa cada arena (para a tela de escolha) logo após renderizar,
     no mesmo quadro, quando o canvas ainda tem a imagem. */
  capturePreviews() {
    this.themePreviews = new Map();
    const cam = this.camera;
    const saved = { pos: cam.position.clone(), quat: cam.quaternion.clone(), theme: this.theme?.id };
    cam.position.set(0, 4.6, 11.8);
    cam.lookAt(0, 1.4, 0);
    const src = this.renderer.domElement;
    const W = 480, H = 270;
    // recorte central em 16:9
    let sw = src.width, sh = Math.round(src.width * H / W);
    if (sh > src.height) { sh = src.height; sw = Math.round(sh * W / H); }
    const sx = (src.width - sw) / 2, sy = (src.height - sh) / 2;
    for (const t of THEMES) {
      this.setTheme(t.id);
      this.composer.render();
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      c.getContext('2d').drawImage(src, sx, sy, sw, sh, 0, 0, W, H);
      this.themePreviews.set(t.id, c.toDataURL('image/jpeg', .82));
    }
    cam.position.copy(saved.pos);
    cam.quaternion.copy(saved.quat);
    if (saved.theme) this.setTheme(saved.theme);
  }

  /* "Pacote" do carregamento: prepara todas as arenas, um boneco de cada e
     um exemplar de cada tipo de material dos efeitos, e compila os shaders
     antes de jogar. Assim nada engasga na primeira vez que aparece. */
  async warmup(chars, onProgress = () => {}) {
    const frame = () => new Promise(r => requestAnimationFrame(r));
    for (const [i, t] of THEMES.entries()) {
      const e = this.prepareTheme(t);
      this.renderer.initTexture(e.sky);
      this.renderer.initTexture(e.floor);
      onProgress(.25 * (i + 1) / THEMES.length, 'Montando as arenas');
      await frame();
    }
    const warm = this.warm = new THREE.Group();
    warm.position.set(0, -200, 0);
    this.scene.add(warm);
    const keepLights = this.sideLights.map(l => ({ c: l.color.clone(), i: l.intensity }));
    for (const [i, c] of chars.entries()) {
      const f = new Fighter(this, c, i % 2, await this.face(c));
      if (i === 0) f.setShield(true);
      warm.add(f.root);
      onProgress(.25 + .45 * (i + 1) / chars.length, 'Preparando os bonecos');
      if (i % 3 === 2) await frame();
    }
    this.sideLights.forEach((l, i) => { l.color.copy(keepLights[i].c); l.intensity = keepLights[i].i; l.userData.owner = null; });
    // um exemplar de cada combinação de material usada pelos poderes
    const box = new THREE.BoxGeometry(.1, .1, .1);
    const samples = [
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      new THREE.MeshBasicMaterial({ map: glowTexture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, side: THREE.DoubleSide }),
      new THREE.MeshBasicMaterial({ map: glowTexture, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0x6e5238, flatShading: true }),
      new THREE.MeshStandardMaterial({ map: glowTexture, emissiveMap: glowTexture, emissive: 0xffffff }),
      new THREE.MeshStandardMaterial({ map: glowTexture }),
      new THREE.MeshStandardMaterial({ color: 0x1e7fd6, transparent: true, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0x8a8a8a, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: .8, roughness: .2 }),
      this.makePillarMaterial('#ffffff'),
      this.makeSwirlMaterial('#ffffff', '#ffffff'),
    ];
    for (const m of samples) warm.add(new THREE.Mesh(box, m));
    warm.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    onProgress(.8, 'Aquecendo os efeitos');
    await frame();
    // compila tudo de uma vez (arenas escondidas incluídas)
    const hidden = [...this.themeCache.values()].map(e => e.group).filter(g => g && !g.visible);
    hidden.forEach(g => { g.visible = true; });
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
    } catch { /* navegadores sem compilação assíncrona: compila no primeiro uso */ }
    hidden.forEach(g => { g.visible = false; });
    warm.visible = false; // continua na cena: os shaders ficam guardados
    this.capturePreviews();
    onProgress(1, 'Pronto');
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.narrow = w / h < 1;
    this.baseFov = this.camera.fov = this.narrow ? 62 : 42;
    this.camera.updateProjectionMatrix();
    // distância para os dois lutadores (x = ±4,8 com folga) caberem na largura da tela
    const halfTan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect;
    this.fitDist = Math.max(10.8, 4.8 / halfTan);
    const scale = (h * this.renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    this.particles.material.uniforms.uScale.value = scale;
    this.smoke.material.uniforms.uScale.value = scale;
  }

  setMode(mode) { this.mode = mode; this.cinemaShot = null; }

  /* Câmera cinematográfica: cinema(pos, look) assume a câmera; cinema(null) devolve. */
  cinema(pos, look) { this.cinemaShot = pos ? { pos, look } : null; }

  shake(amount) { if (!reduceMotion) this.shakeAmt = Math.max(this.shakeAmt, amount); }

  /* Peso do golpe: congela um instante (hit-stop), dá um "soco" na câmera,
     separa as cores e borra radialmente a partir do ponto do impacto. */
  impact(at, strength = 1) {
    if (reduceMotion) return;
    freeze(45 + 40 * Math.min(strength, 2.5));
    this.fovKick = Math.max(this.fovKick, 2.2 * strength);
    const u = this.cine.uniforms;
    u.uAberration.value = Math.min(.01, Math.max(u.uAberration.value, .005 * strength));
    if (strength >= 1.8) u.uZoomBlur.value = Math.min(.05, Math.max(u.uZoomBlur.value, .02 * strength));
    if (at) {
      const p = at.clone().project(this.camera);
      u.uCenter.value.set(p.x * .5 + .5, p.y * .5 + .5);
    }
    this.shake(.45 * strength);
  }

  flash(color = '#ffffff', strength = .7, ms = 350) {
    const el = document.getElementById('flash');
    if (!el || reduceMotion) return;
    el.style.background = color;
    el.style.visibility = 'visible';
    const anim = el.animate([{ opacity: strength }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });
    anim.onfinish = () => { if (!el.getAnimations().some(a => a.playState === 'running')) el.style.visibility = 'hidden'; };
  }

  /* Pinta a tela inteira (céu vermelho do meteoro, azul do tsunami…). */
  tint(color, opacity, ms = 500) {
    const el = document.getElementById('tint');
    if (!el) return;
    el.style.transition = `opacity ${ms}ms ease, background ${ms}ms ease`;
    if (color) el.style.background = color;
    el.style.opacity = String(opacity);
    clearTimeout(this.tintTimer);
    // camada com mistura de cor custa caro mesmo transparente: some quando não está em uso
    if (opacity > 0) el.style.visibility = 'visible';
    else this.tintTimer = setTimeout(() => { el.style.visibility = 'hidden'; }, ms + 50);
  }

  lightFlash(pos, color, intensity = 80, ms = 400) {
    this.flashLight.position.copy(pos);
    this.flashLight.color.set(color);
    return tween(ms, k => { this.flashLight.intensity = intensity * (1 - k); }, ease.outQuad);
  }

  darken(on, ms = 400) {
    const from = this.hemi.intensity, to = on ? .2 : this.hemiBase;
    const sFrom = this.sun.intensity, sTo = on ? .4 : 1.8;
    return tween(ms, k => {
      this.hemi.intensity = THREE.MathUtils.lerp(from, to, k);
      this.sun.intensity = THREE.MathUtils.lerp(sFrom, sTo, k);
    });
  }

  project(pos) {
    const p = pos.clone().project(this.camera);
    return { x: (p.x * .5 + .5) * innerWidth, y: (-p.y * .5 + .5) * innerHeight };
  }

  popText(side, text, cls = '') {
    const f = this.fighters[side];
    const pos = f ? f.headPos().add(V(0, 1, 0)) : this.homes[side].clone().add(V(0, 3.2, 0));
    const { x, y } = this.project(pos);
    const el = document.createElement('div');
    el.className = `pop ${cls}`;
    el.textContent = text;
    el.style.left = `${x + rand(-30, 30)}px`;
    el.style.top = `${y}px`;
    document.getElementById('fx-layer').append(el);
    el.addEventListener('animationend', () => el.remove());
  }

  /* ---- loop */
  frame() {
    const rawDt = this.clock.getDelta();
    this.auto.sample(rawDt);
    if (this.fpsEl && (this.fpsTick = (this.fpsTick || 0) + rawDt) > .5) {
      this.fpsTick = 0;
      this.fpsEl.textContent = `${Math.round(this.auto.fps)} FPS · ${PRESETS[this.quality]?.label ?? ''}`;
    }
    if (this.q?.shadows && this.q.shadowEvery > 1 && (this.shadowTick = (this.shadowTick || 0) + 1) % this.q.shadowEvery === 0) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    const realDt = Math.min(rawDt, .05);
    updateTweens(realDt * 1000);
    // o mundo anda no relógio do jogo (câmera lenta no replay); a câmera, no tempo real
    const dt = realDt * getTimeScale();
    this.simT = (this.simT || 0) + dt;
    const t = this.simT;

    for (const update of this.updaters) update(t, dt);
    this.circles.forEach((c, i) => { c.rotation.z += dt * (i ? -.25 : .25); });
    for (const f of this.fighters) f?.update(t, dt);
    for (const f of this.squad) if (!this.fighters.includes(f)) f.update(t, dt);
    for (const o of this.bossProps) o.userData.update?.(t);
    if (this.assists) for (const f of this.assists) f.update(t, dt);

    if (Math.random() < dt * 30) {
      this.particles.emit({
        pos: V(rand(-9, 9), rand(-1, 0), rand(-6, 4)), vel: V(rand(-.1, .1), rand(.3, .7), 0),
        color: pick(this.dustColors), intensity: 1.2, size: rand(.04, .09), life: rand(3, 6),
      });
    }
    this.particles.update(dt);
    this.smoke.update(dt);
    this.sparks.update(dt);
    this.decals.update(dt);

    // pós-produção: aberração e zoom blur somem rápido; granulação muda todo quadro
    const u = this.cine.uniforms;
    u.uTime.value = (u.uTime.value + realDt) % 100;
    u.uAberration.value *= Math.pow(.003, realDt);
    u.uZoomBlur.value *= Math.pow(.0008, realDt);
    if (this.fovKick > .01) {
      this.fovKick *= Math.pow(.0015, realDt);
      this.camera.fov = this.baseFov - this.fovKick;
      this.camera.updateProjectionMatrix();
    }

    let target, look, speed = 1.6;
    if (this.cinemaShot || this.replayShot) {
      ({ pos: target, look } = this.cinemaShot || this.replayShot);
      speed = 3.2;
    } else if (this.mode === 'menu') {
      const a = t * .07;
      target = V(Math.sin(a) * 12, 4.6, Math.cos(a) * 12);
      look = V(0, 1, 0);
    } else {
      const d = this.wide ? Math.max(13.2, this.fitDist * 1.36) : this.fitDist;
      target = V(Math.sin(t * .12) * .6, (this.wide ? 6.2 : 3.9) + (d - (this.wide ? 13.2 : 10.8)) * .3, d);
      look = V(0, this.wide ? .9 : 1.5, 0);
      // acompanha de leve quem sai correndo do lugar
      for (const f of this.fighters) {
        if (!f || f.dead) continue;
        const dx = THREE.MathUtils.clamp(f.root.position.x - f.home.x, -6, 6);
        look.x += dx * .13; target.x += dx * .07; target.z -= Math.abs(dx) * .09;
      }
    }
    // a câmera acelera e freia (sem tranco ao trocar de alvo)
    this.glide(this.camPos, this.camVel, target, 1 / (speed * 1.25), realDt);
    this.glide(this.camLook, this.lookVel, look, 1 / (speed * 1.5), realDt);
    this.camera.position.copy(this.camPos);
    if (this.shakeAmt > .001) {
      // tremor contínuo (soma de senos), em vez de pulos aleatórios a cada quadro
      const q = this.shakeT = (this.shakeT || 0) + realDt * 38;
      this.camera.position.add(V(Math.sin(q) + Math.sin(q * 2.3 + 1), Math.sin(q * 1.3 + 2) + Math.sin(q * 2.9), Math.sin(q * .9 + 4)).multiplyScalar(this.shakeAmt * .2));
      this.shakeAmt *= Math.pow(.02, realDt);
    }
    this.camera.lookAt(this.camLook);
    if (this.targetRings) for (const r of this.targetRings) { r.position.x = r.userData.f.root.position.x; r.position.z = r.userData.f.root.position.z; r.rotation.z += dt * 1.6; r.scale.setScalar(1 + Math.sin(t * 6) * .07); }
    this.camera.updateMatrixWorld();
    this.onFrame?.();
    this.composer.render();
  }

  /* Aproximação com velocidade própria (mola criticamente amortecida). */
  glide(cur, vel, target, smooth, dt) {
    const w = 2 / smooth, x = w * dt;
    const e = 1 / (1 + x + .48 * x * x + .235 * x * x * x);
    for (const k of ['x', 'y', 'z']) {
      const d = cur[k] - target[k];
      const tmp = (vel[k] + w * d) * dt;
      vel[k] = (vel[k] - w * tmp) * e;
      cur[k] = target[k] + (d + tmp) * e;
    }
  }

  /* Retrato da carta dos Inéditos: uma foto do próprio boneco 3D. */
  portrait(char, face, S = 640) {
    const r = this.renderer;
    const ratio = r.getPixelRatio(), size = r.getSize(new THREE.Vector2());
    const f = new Fighter(this, char, 0, face);
    const studio = new THREE.Scene();
    const bg = canvasTexture(256, 256, (g, w) => {
      const grad = g.createRadialGradient(w / 2, w * .42, 8, w / 2, w / 2, w * .75);
      grad.addColorStop(0, char.colors.secondary); grad.addColorStop(.45, char.colors.primary); grad.addColorStop(1, '#0a0612');
      g.fillStyle = grad; g.fillRect(0, 0, w, w);
      g.translate(w / 2, w * .42); g.fillStyle = 'rgba(255,255,255,.07)';
      for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(-18, -w); g.lineTo(18, -w); g.fill(); }
    });
    studio.background = bg;
    studio.environment = this.scene.environment;
    studio.environmentIntensity = .45;
    const key = new THREE.DirectionalLight('#fff3e0', 2.6); key.position.set(2.5, 4, 5);
    const rim = new THREE.DirectionalLight(char.colors.accent, 3); rim.position.set(-4, 3, -4);
    studio.add(key, rim, new THREE.HemisphereLight('#ffffff', char.colors.primary, .9));
    f.groundGlow.visible = false;
    studio.add(f.root);
    f.root.position.set(0, 0, 0);
    f.root.rotation.y = .3;
    f.lastPos = null;
    for (let i = 0; i < 12; i++) f.update(.8 + i / 30, 1 / 30);
    const at = f.headPos();
    const cam = new THREE.PerspectiveCamera(30, 1, .1, 40);
    cam.position.set(0, at.y + .15, 5.6);
    cam.lookAt(0, at.y - .28, 0);
    r.setPixelRatio(1); r.setSize(S, S, false);
    r.render(studio, cam);
    const c = document.createElement('canvas');
    c.width = c.height = S;
    c.getContext('2d').drawImage(r.domElement, 0, 0);
    f.remove();
    bg.dispose();
    r.setPixelRatio(ratio); r.setSize(size.x, size.y, false);
    return c.toDataURL('image/jpeg', .9);
  }

  /* ---- invocação */
  async face(char) {
    if (!this.faces.has(char.id)) this.faces.set(char.id, char.hero ? (char.look.face ? drawnFace(char.look.face) : null) : faceTexture(char));
    return this.faces.get(char.id);
  }

  /* Invoca um lutador. Na batalha de boss o time inteiro fica em campo:
     `home` escolhe o lugar e `squad` mantém os outros do mesmo lado. */
  async summon(side, char, { home = this.homes[side], squad = false } = {}) {
    const epoch = this.epoch;
    const face = await this.face(char);
    if (epoch !== this.epoch) return null;
    const color = char.colors.secondary;
    sfx('summon');

    const pillarMat = this.makePillarMaterial(color);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 16, 48, 1, true), pillarMat);
    pillar.position.copy(home).setY(8);
    this.scene.add(pillar);

    const circle = this.circles[side];
    await tween(900, k => {
      pillarMat.uniforms.uAlpha.value = k;
      pillar.scale.set(1.3 - k * .5, 1, 1.3 - k * .5);
      if (!squad) circle.material.color.copy(hdr(this.sideColors[side], 1.2 + k * 3));
      if (Math.random() < .9) {
        const a = rand(0, Math.PI * 2);
        this.particles.emit({
          pos: home.clone().add(V(Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4)),
          vel: V(-Math.cos(a) * .8, rand(3, 7), -Math.sin(a) * .8),
          color, intensity: 3, size: rand(.08, .18), life: rand(.6, 1.2),
        });
      }
    }, ease.inQuad);

    if (epoch !== this.epoch) { dispose(pillar); return null; }
    let fighter;
    if (squad) {
      fighter = new Fighter(this, char, side, face, home);
      this.squad.add(fighter);
    } else {
      this.fighters[side]?.remove(); // nunca deixa um lutador órfão no mesmo lado
      fighter = new Fighter(this, char, side, face);
      this.fighters[side] = fighter;
    }
    this.particles.burst(home.clone().add(V(0, 1, 0)), 220, { speed: 7, colors: [color, '#ffffff', char.colors.primary], size: .16, life: 1.1, drag: 2.2 });
    this.shockwave(home, color, 5);
    this.lightFlash(home.clone().add(V(0, 2, 1)), color, 120, 700);
    this.flash(color, .3);
    this.shake(.45);
    const spawning = fighter.spawn();
    tween(700, k => {
      pillarMat.uniforms.uAlpha.value = 1 - k;
      pillar.scale.set(.8 - k * .7, 1, .8 - k * .7);
      if (!squad) circle.material.color.copy(hdr(this.sideColors[side], 4.2 - k * 3));
    }).then(() => dispose(pillar));
    await spawning;
    return fighter;
  }

  clear() {
    this.epoch++;
    if (this.assists) { for (const f of this.assists) f.remove(); this.assists.clear(); }
    for (const f of this.squad) f.remove();
    this.squad.clear();
    onyxReset(this); // cenário do Onyx e barras de cinema
    for (const o of this.bossProps) dispose(o);
    this.bossProps.length = 0;
    this.printers?.forEach(p => dispose(p));
    this.printers = new Map(); // uma por lutador
    this.setTargets([]);
    this.wide = false;
    this.box = null; // estava em bossProps
    this.madBanners = [];
    this.celestialFx = null;
    this.clearScars();
    this.decals.clear();
    this.cinemaShot = null;
    this.tint(null, 0, 200);
    for (const f of this.fighters) f?.remove();
    this.fighters = [null, null];
  }

  /* ---- 2x2 */

  /* Anéis girando embaixo de quem pode ser escolhido como alvo. */
  setTargets(list) {
    this.targetRings?.forEach(r => dispose(r));
    this.targetRings = list.map(f => {
      const r = new THREE.Mesh(new THREE.RingGeometry(.95, 1.12, 5, 1), new THREE.MeshBasicMaterial({ color: hdr('#ffd84a', 2.4), transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      r.rotation.x = -Math.PI / 2;
      r.position.copy(f.feet()).setY(.08);
      r.userData.f = f;
      this.scene.add(r);
      return r;
    });
  }

  /* Passar energia: um fio de luz vai de um aliado ao outro. */
  async giveEnergy(from, to) {
    sfx('charge');
    const a = from.chest(), b = to.chest();
    await tween(620, (k, t) => {
      for (let n = 0; n < 3; n++) {
        const q = Math.max(0, k - n * .05), p = a.clone().lerp(b, q);
        p.y += Math.sin(q * Math.PI) * 1.6;
        this.particles.emit({ pos: p.add(V(rand(-.1, .1), rand(-.1, .1), rand(-.1, .1))), color: '#fff3c4', color2: '#ffd84a', intensity: 3, size: rand(.16, .34), life: .4, grow: -.5 });
      }
      from.arms.forEach(x => { x.pivot.rotation.x = -1.4 * Math.sin(t * Math.PI); });
    }, ease.inOut);
    this.particles.burst(b, 50, { speed: 4, colors: ['#ffd84a', '#ffffff'], size: .12, life: .6, drag: 2 });
    this.shockwave(to.feet(), '#ffd84a', 2.6, 450);
  }

  /* Promessa de cobertura: um laço azul liga os dois por um instante. */
  async coverSign(from, to) {
    sfx('shield');
    from.castStart('#6fc8ff', { rise: .15, ms: 350 }).then(() => from.castEnd());
    const w = this.wire(from.chest(), to.chest(), '#6fc8ff', -.8);
    this.shockwave(to.feet(), '#6fc8ff', 3, 600);
    await wait(650);
    dispose(w);
  }

  /* Quem dá cobertura pula na frente do aliado e, depois do golpe, volta. */
  async stepIn(guard, ally) {
    const spot = ally.home.clone().add(V(ally.side === 0 ? 1.05 : -1.05, 0, .35));
    const from = guard.root.position.clone();
    guard.posing = true;
    sfx('whoosh');
    await tween(330, (k, t) => {
      guard.root.position.lerpVectors(from, spot, k);
      guard.root.position.y = Math.sin(t * Math.PI) * .9;
      guard.arms.forEach(a => { a.pivot.rotation.x = -1.2 * k; });
    }, ease.outCubic);
    guard.home.copy(spot);
    this.dust(guard.feet(), 18, .7);
    this.shockwave(guard.feet(), '#6fc8ff', 3, 450);
  }

  async stepBack(guard, home) {
    await wait(520); // deixa a pancada assentar antes de andar
    const from = guard.root.position.clone();
    guard.home.copy(home);
    guard.posing = false;
    await tween(380, (k, t) => {
      guard.root.position.lerpVectors(from, home, k);
      guard.root.position.y = Math.sin(t * Math.PI) * .4;
    }, ease.inOut);
    guard.root.position.copy(home);
  }

  hurt(side, strength) {
    const f = this.fighters[side];
    if (f && strength >= 1) this.impact(f.chest(), strength);
    return f?.hurt(strength);
  }

  /* Coloca um lutador direto em campo, sem a animação de invocação (replay). */
  async placeFighter(side, char) {
    const face = await this.face(char);
    this.fighters[side]?.remove();
    const fighter = new Fighter(this, char, side, face);
    this.fighters[side] = fighter;
    return fighter;
  }

  /* Câmera do replay: de lado, perto de quem leva o golpe. */
  replayView(casterSide, targetSide) {
    if (casterSide == null) { this.replayShot = null; return; }
    const a = this.homes[casterSide], b = this.homes[targetSide];
    const mid = a.clone().lerp(b, .5);
    this.replayShot = {
      pos: V(mid.x + (b.x - mid.x) * .35, 2.4, 7.2),
      look: V(mid.x + (b.x - mid.x) * .55, 1.7, 0),
    };
  }

  async recall(side) {
    const f = this.fighters[side];
    if (!f) return;
    await f.recall();
    if (this.fighters[side] === f) this.fighters[side] = null;
  }

  async kill(side) {
    const f = this.fighters[side];
    if (!f) return;
    await f.die();
    this.squad.delete(f);
    if (this.fighters[side] === f) this.fighters[side] = null;
  }

  async celebrate(side) {
    const f = this.fighters[side];
    if (!f) return;
    sfx('win');
    await f.celebrate();
  }

  /* =============================================================== efeitos base */

  shockwave(pos, color, size = 4, ms = 600, intensity = 1.8) {
    const ring = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({ map: ringTex, color: hdr(color, intensity), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(pos).setY(.06);
    this.scene.add(ring);
    return tween(ms, (k, t) => {
      ring.scale.setScalar(.2 + k * size);
      ring.material.opacity = Math.pow(1 - t, 1.5);
    }, ease.outCubic).then(() => dispose(ring));
  }

  /* Anel que se fecha (carregando energia). */
  implode(pos, color, size = 3, ms = 500) {
    const ring = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({ map: ringTex, color: hdr(color, 1.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(pos).setY(.07);
    this.scene.add(ring);
    return tween(ms, (k, t) => {
      ring.scale.setScalar(size * (1 - k) + .15);
      ring.material.opacity = Math.sin(t * Math.PI);
      ring.rotation.z += .05;
    }, ease.inQuad).then(() => dispose(ring));
  }

  /* Poeira de verdade: fumaça clara que sobe e se espalha pelo chão. */
  dust(pos, n = 40, scale = 1) {
    const ground = pos.clone().setY(.2);
    this.smoke.burst(ground, Math.ceil(n * .35), { speed: 3.2 * scale, color: '#8c8070', size: .9 * scale, life: 1.3, alpha: .45, up: .2, spread: .5 * scale });
    this.particles.burst(ground, Math.ceil(n * .4), { speed: 3 * scale, colors: ['#b7a98f', '#8d7fa8'], size: .08, life: .9, drag: 2, intensity: .9, up: 1.2, gravity: 4 });
  }

  /* Pedaços de pedra voando com gravidade. */
  debris(pos, n = 10, { speed = 7, size = .25, material = ROCK } = {}) {
    for (let i = 0; i < n; i++) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(size * rand(.5, 1.2), 0), material);
      rock.castShadow = true;
      rock.position.copy(pos);
      this.scene.add(rock);
      const vel = V(rand(-1, 1), rand(.8, 1.6), rand(-1, 1)).normalize().multiplyScalar(speed * rand(.5, 1));
      const spin = V(rand(-8, 8), rand(-8, 8), rand(-8, 8));
      let last = 0;
      tween(rand(900, 1400), (k, t) => {
        const dt = (t - last) * 1.2; last = t;
        vel.y -= 14 * dt;
        rock.position.addScaledVector(vel, dt);
        if (rock.position.y < .1) { rock.position.y = .1; vel.y *= -.35; vel.x *= .7; vel.z *= .7; }
        rock.rotation.x += spin.x * dt; rock.rotation.y += spin.y * dt;
        if (t > .75) rock.scale.setScalar((1 - t) * 4);
      }, ease.linear).then(() => { rock.removeFromParent(); rock.geometry.dispose(); });
    }
  }

  explode(pos, { scale = 1, colors = FIRE, smoke = 1 } = {}) {
    sfx(scale > 1.6 ? 'bigExplosion' : 'explosion');
    const s = scale;
    // 1. clarão branco no centro
    this.particles.emit({ pos: pos.clone(), color: '#ffffff', color2: colors[1], intensity: 2.4, size: 2.4 * s, life: .18, grow: .6 });
    this.particles.emit({ pos: pos.clone(), color: '#fff3c4', intensity: 2, size: 1.8 * s, life: .3, kind: PT.star, spin: 3 });
    // 2. bola de fogo: amarelo quente → laranja → vermelho escuro (poucas e grandes, sem estourar)
    for (let k = 0; k < 12 * s; k++) {
      this.particles.emit({
        pos: pos.clone().add(V(rand(-.5, .5), rand(-.2, .7), rand(-.5, .5)).multiplyScalar(s)),
        vel: V(rand(-1, 1), rand(.5, 2.5), rand(-1, 1)).multiplyScalar(2.4 * s),
        color: '#ffd27a', color2: '#b8200a', intensity: 1.15, size: rand(.6, 1.1) * s, life: rand(.4, .75), grow: 1.5, drag: 2.4,
      });
    }
    // 3. brasas que esfriam e caem
    this.particles.burst(pos, Math.round(60 * s), { speed: 9 * s, color: '#ffe9a0', color2: '#ff2a00', size: .1, life: 1.4, gravity: 7, drag: .9, up: 2, intensity: 2.8, kind: PT.ember });
    // 4. faíscas em rastro
    this.sparks.burst(pos, Math.round(70 * s), { speed: 14 * s, colors: ['#fff3c4', '#ffb03a', '#ff7a1a'], life: .7, gravity: 12, len: .045 });
    // 5. fumaça escura subindo depois do fogo
    if (smoke > 0) this.smoke.burst(pos.clone().add(V(0, .3, 0)), Math.round(22 * s * smoke), { speed: 2.6 * s, color: '#241e1c', size: 1.5 * s, life: 2.6, alpha: .75, up: 1.2, spread: .6 * s });
    this.shockwave(pos, colors[1], 6 * s, 650, 1.1);
    this.shockwave(pos, '#ffffff', 3.5 * s, 350, 1.2);
    this.decals.add(pos, { kind: 'scorch', size: 2.6 * s, life: 7 });
    if (s > .75) this.scar(pos, s > 1.9 ? 'crater' : 'burn', Math.min(3, 1.5 * s));
    this.lightFlash(pos.clone().add(V(0, 1.5, 0)), colors[1], Math.min(150, 100 * s), 700);
    this.flash(colors[1], Math.min(.28, .18 * s));
    this.impact(pos, Math.min(1.9, .9 + s * .45));
    this.shake(Math.min(1.6, 1.1 * s));
  }

  makeBolt(from, to, color, spread = 1.4, thick = 1) {
    let path = [from.clone(), to.clone()], s = spread;
    for (let d = 0; d < 5; d++) {
      const out = [path[0]];
      for (let i = 0; i < path.length - 1; i++) {
        const m = path[i].clone().lerp(path[i + 1], .5);
        m.x += rand(-s, s); m.z += rand(-s, s) * .5; m.y += rand(-s, s) * .25;
        out.push(m, path[i + 1]);
      }
      path = out; s *= .52;
    }
    const group = new THREE.Group();
    const core = new THREE.MeshBasicMaterial({ color: hdr('#ffffff', 6) });
    const glow = new THREE.MeshBasicMaterial({ color: hdr(color, 3), transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false });
    const tube = (points, radius, mat) => {
      const curve = new THREE.CurvePath();
      for (let i = 0; i < points.length - 1; i++) curve.add(new THREE.LineCurve3(points[i], points[i + 1]));
      group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, points.length * 2, radius, 5, false), mat));
    };
    tube(path, .045 * thick, core);
    tube(path, .16 * thick, glow);
    for (let b = 0; b < 3; b++) {
      const start = path[Math.floor(rand(.2, .7) * path.length)];
      let br = [start, start.clone().add(V(rand(-2.5, 2.5), -rand(1.5, 3.5), rand(-1, 1)))], bs = .7;
      for (let d = 0; d < 3; d++) {
        const out = [br[0]];
        for (let i = 0; i < br.length - 1; i++) {
          const m = br[i].clone().lerp(br[i + 1], .5);
          m.x += rand(-bs, bs); m.z += rand(-bs, bs) * .5;
          out.push(m, br[i + 1]);
        }
        br = out; bs *= .5;
      }
      tube(br, .025 * thick, core);
      tube(br, .09 * thick, glow);
    }
    this.scene.add(group);
    return group;
  }

  async strike(target, color = '#ffd84a', { offset = V(), from, thick = 1 } = {}) {
    const to = target.chest().add(offset);
    from = from || to.clone().add(V(rand(-2.5, 2.5), 15, rand(-3, -1)));
    for (let k = 0; k < 40; k++) {
      this.particles.emit({ pos: from.clone().add(V(rand(-2, 2), rand(-1, 1), rand(-1, 1))), vel: V(rand(-.5, .5), rand(-.5, .5), 0), color, intensity: 3, size: rand(.1, .25), life: .35 });
    }
    sfx('thunder');
    for (let f = 0; f < 4; f++) {
      const bolt = this.makeBolt(from, to, color, 1.4, thick);
      this.flashLight.position.copy(to).add(V(0, 1, 1));
      this.flashLight.color.set(color);
      this.flashLight.intensity = f % 2 ? 60 : 220;
      if (f === 0) { this.flash('#fff8d0', .75, 250); this.shake(.9 * thick); }
      await wait(f === 0 ? 90 : 55);
      dispose(bolt);
    }
    this.flashLight.intensity = 0;
    this.particles.burst(to, 90 * thick, { speed: 8, colors: [color, '#ffffff', '#9fe8ff'], size: .1, life: .7, gravity: 8, drag: 1, intensity: 4 });
    this.particles.burst(to, 10 * thick, { speed: 4, color: '#ffffff', color2: color, size: .5, life: .4, intensity: 3, kind: PT.star, spin: 6 });
    this.sparks.burst(to, 60 * thick, { speed: 13, colors: ['#ffffff', '#fff3a0', color], life: .5, gravity: 10, len: .04 });
    this.sparks.burst(target.feet().setY(.1), 30 * thick, { speed: 8, colors: ['#fff3a0', color], life: .45, gravity: 6, up: 3, len: .03 });
    this.smoke.burst(target.feet().setY(.3), Math.round(6 * thick), { speed: 1.6, color: '#4a4652', size: 1, life: 1.6, alpha: .45, up: .8 });
    this.decals.add(target.feet(), { kind: 'scorch', size: 1.6 * thick, life: 5 });
    this.shockwave(target.feet(), color, 4 * thick);
    this.impact(to, .9 + thick * .4);
  }

  async meteor(target, { size = 1, from: fromOffset, ms = 950, aim } = {}) {
    const to = aim || target.chest().add(V(rand(-.3, .3), -.4, rand(-.3, .3)));
    const from = to.clone().add(fromOffset ?? V(target.side === 0 ? 7 : -7, 16, -7));
    const geo = new THREE.IcosahedronGeometry(.55 * size, 1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = V(p.getX(i), p.getY(i), p.getZ(i)).multiplyScalar(rand(.82, 1.15));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    const rock = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: 0x2a1408, emissive: 0xff4a00, emissiveIntensity: 2.2, roughness: 1, flatShading: true,
    }));
    rock.add(glowSprite('#ff7a1a', 3.2 * size, 2.5));
    rock.position.copy(from);
    this.scene.add(rock);
    sfx('incoming');
    const dir = to.clone().sub(from).normalize();
    await tween(ms, k => {
      rock.position.lerpVectors(from, to, k);
      rock.rotation.x += .15; rock.rotation.z += .1;
      for (let n = 0; n < 4 + size * 2; n++) {
        this.particles.emit({
          pos: rock.position.clone().add(V(rand(-.3, .3), rand(-.3, .3), rand(-.3, .3)).multiplyScalar(size)),
          vel: dir.clone().multiplyScalar(-rand(1, 4)).add(V(rand(-.5, .5), rand(-.5, .5), rand(-.5, .5))),
          color: '#fff1c4', color2: '#ff2a00', intensity: 1.8, size: rand(.3, .6) * size, life: rand(.3, .55), grow: -.5, drag: 1.5,
        });
      }
      // rastro de fumaça atrás do meteoro
      if (Math.random() < .6) this.smoke.emit({ pos: rock.position.clone(), vel: dir.clone().multiplyScalar(-1), color: '#3a2f2a', size: .9 * size, life: 1.4, alpha: .4, grow: 2, lift: .3 });
    }, ease.inQuad);
    dispose(rock);
    this.explode(to, { scale: Math.min(2.6, .55 + size * .5) });
    if (size > 1.2) this.debris(to.clone().setY(.5), Math.round(size * 4), { speed: 5 + size * 1.5 });
  }

  /* =============================================================== objetos de cena */

  makePole() {
    const g = new THREE.Group();
    const concrete = new THREE.MeshStandardMaterial({ color: '#8d8a86', roughness: .9 });
    const metal = new THREE.MeshStandardMaterial({ color: '#4a4d55', roughness: .5, metalness: .6 });
    const add = (geo, m, x, y, z) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.castShadow = true; g.add(mesh); return mesh; };
    add(new THREE.CylinderGeometry(.12, .18, 6.4, 12), concrete, 0, 3.2, 0);
    add(new THREE.BoxGeometry(1.8, .12, .12), metal, 0, 5.9, 0);
    add(new THREE.BoxGeometry(1.2, .1, .1), metal, 0, 5.4, 0);
    add(new THREE.CylinderGeometry(.25, .25, .6, 12), metal, .3, 4.6, .2);
    const insul = new THREE.MeshStandardMaterial({ color: '#9fe8ff', emissive: '#ffd84a', emissiveIntensity: 1.2 });
    for (const x of [-.8, -.3, .3, .8]) add(new THREE.CylinderGeometry(.05, .07, .16, 8), insul, x, 6.04, 0);
    g.userData.tops = [V(-.8, 6.1, 0), V(.8, 6.1, 0)];
    return g;
  }

  async raisePole(pos, ms = 380) {
    const pole = this.makePole();
    pole.position.copy(pos).setY(-6.6);
    pole.rotation.y = rand(-.4, .4);
    this.scene.add(pole);
    sfx('rumble');
    this.dust(pos, 30);
    await tween(ms, k => { pole.position.y = -6.6 + k * 6.6; }, ease.outBack);
    this.shake(.4);
    this.debris(pos.clone().setY(.3), 5, { speed: 4, size: .15 });
    return pole;
  }

  async sinkPole(pole) {
    const y0 = pole.position.y;
    await tween(500, k => { pole.position.y = y0 - k * 6.8; }, ease.inQuad);
    dispose(pole);
  }

  wire(a, b, color = '#ffd84a', sag = .8) {
    const mid = a.clone().lerp(b, .5); mid.y -= sag;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, .03, 5), new THREE.MeshBasicMaterial({ color: hdr(color, 3) })));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, .1, 6), new THREE.MeshBasicMaterial({ color: hdr(color, 2), transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false })));
    g.userData.curve = curve;
    this.scene.add(g);
    return g;
  }

  makeCar({ jdm = false } = {}) {
    const lights = jdm ? .55 : 1.1;
    const g = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({ color: '#f1f1f4', metalness: .6, roughness: .25 });
    const glass = new THREE.MeshStandardMaterial({ color: '#1b2a3a', metalness: .9, roughness: .1 });
    const tire = new THREE.MeshStandardMaterial({ color: '#111', roughness: .9 });
    const add = (geo, m, x, y, z) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.castShadow = true; g.add(mesh); return mesh; };
    add(new THREE.BoxGeometry(2.4, .5, 1.15), paint, 0, .5, 0);
    add(new THREE.BoxGeometry(1.3, .45, 1.05), glass, -.15, .97, 0);
    add(new THREE.BoxGeometry(1.25, .06, 1.08), paint, -.15, 1.2, 0);
    for (const x of [-.78, .78]) for (const z of [-.58, .58]) add(new THREE.CylinderGeometry(.27, .27, .2, 20), tire, x, .27, z).rotation.x = Math.PI / 2;
    for (const z of [-.38, .38]) {
      const head = glowSprite('#fff4c4', lights, 3); head.position.set(1.22, .55, z); g.add(head);
      const tail = glowSprite('#ff2a2a', .7, 3); tail.position.set(-1.22, .55, z); g.add(tail);
    }
    add(new THREE.BoxGeometry(.04, .12, .5), new THREE.MeshStandardMaterial({ color: '#ffd84a' }), 1.21, .4, 0);
    if (jdm) {
      // carro japonês "panda": capô e teto pretos, aerofólio e nome do João em katakana na porta
      const black = new THREE.MeshStandardMaterial({ color: '#0d0d10', metalness: .5, roughness: .3 });
      add(new THREE.BoxGeometry(.95, .04, 1.17), black, .73, .76, 0);
      add(new THREE.BoxGeometry(1.27, .07, 1.1), black, -.15, 1.21, 0);
      for (const z of [-.42, .42]) add(new THREE.BoxGeometry(.06, .22, .06), black, -1.08, .86, z);
      add(new THREE.BoxGeometry(.32, .05, 1.2), black, -1.1, .98, 0);
      const door = canvasTexture(256, 64, (c, w, h) => {
        c.fillStyle = '#0d0d10'; c.font = 'bold 34px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('ジョアン 頭文字J', w / 2, h / 2);
      });
      const decal = new THREE.MeshStandardMaterial({ map: door, transparent: true, roughness: .4 });
      add(new THREE.PlaneGeometry(1.1, .27), decal, 0, .52, .58);
      add(new THREE.PlaneGeometry(1.1, .27), decal, 0, .52, -.58).rotation.y = Math.PI;
    }
    return g;
  }

  /* =============================================================== poderes */

  async playSonic(caster, target) {
    const from = caster.headPos();
    const to = target.chest();
    sfx('sonic');
    // equalizador gigante em volta do alvo
    const bars = [];
    const barMats = [caster.char.colors.secondary, caster.char.colors.accent].map(c => new THREE.MeshBasicMaterial({ color: hdr(c, 2.4) }));
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(.22, 1, .22), barMats[i % 2]);
      bar.position.copy(target.feet()).add(V(Math.cos(a) * 1.8, 0, Math.sin(a) * 1.8));
      bar.userData.speed = rand(10, 20);
      bar.scale.y = .01;
      this.scene.add(bar);
      bars.push(bar);
    }
    const rings = [];
    for (let i = 0; i < 9; i++) {
      const col = i % 2 ? caster.char.colors.secondary : caster.char.colors.accent;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(.4, .06, 8, 48),
        new THREE.MeshBasicMaterial({ color: hdr(col, 3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      ring.position.copy(from);
      ring.lookAt(to);
      this.scene.add(ring);
      rings.push(tween(560, k => {
        ring.position.lerpVectors(from, to, k);
        ring.scale.setScalar(1 + k * 5);
        ring.material.opacity = 1 - k * .7;
      }, ease.linear).then(() => dispose(ring)));
      this.shake(.15);
      await wait(60);
    }
    await tween(500, (k, t) => {
      bars.forEach((b, i) => {
        const h = .3 + Math.abs(Math.sin(t * b.userData.speed + i)) * 3.5 * Math.sin(t * Math.PI);
        b.scale.y = h; b.position.y = h / 2;
      });
    }, ease.linear);
    await Promise.all(rings);
    bars.forEach(b => { b.removeFromParent(); b.geometry.dispose(); });
    barMats.forEach(m => m.dispose());
    this.particles.burst(to, 160, { speed: 7, colors: [caster.char.colors.secondary, caster.char.colors.accent, '#fff'], size: .13, life: .8, drag: 2 });
    this.shockwave(target.feet(), caster.char.colors.secondary, 6);
    this.flash(caster.char.colors.secondary, .3);
    this.shake(.8);
  }

  async playHeal(caster, glyphs) {
    sfx('heal');
    const base = caster.feet();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(.9, .04, 8, 64),
      new THREE.MeshBasicMaterial({ color: hdr('#5dff9e', 3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    ring.rotation.x = Math.PI / 2;
    this.scene.add(ring);
    const sprites = (glyphs || ['+']).flatMap(gl => [0, 1].map(() => {
      const s = textSprite(gl, '#7dffb0', .6);
      s.position.copy(base).add(V(rand(-1, 1), rand(0, .6), rand(-.6, .6)));
      s.userData.vy = rand(1.2, 2.2);
      this.scene.add(s);
      return s;
    }));
    this.lightFlash(base.clone().add(V(0, 1.5, 1)), '#5dff9e', 60, 1200);
    let last = 0;
    await tween(1200, (k, t) => {
      const dt = t - last; last = t;
      ring.position.copy(base).add(V(0, k * 3, 0));
      ring.material.opacity = 1 - t * .8;
      for (const s of sprites) { s.position.y += s.userData.vy * dt * 1.2; s.material.opacity = 1 - t; }
      for (let n = 0; n < 4; n++) {
        const a = t * 18 + n * Math.PI / 2;
        this.particles.emit({
          pos: base.clone().add(V(Math.cos(a) * .9, k * 3, Math.sin(a) * .9)),
          vel: V(0, 1.2, 0), color: n % 2 ? '#5dff9e' : '#d6ffe6', intensity: 2.6, size: rand(.1, .2), life: .7,
        });
      }
    }, ease.outQuad);
    dispose(ring);
    sprites.forEach(dispose);
  }

  async playBigMeteor(caster, target, onHit) {
    sfx('siren');
    this.tint('#ff2a00', .28, 600);
    this.darken(true, 600);
    this.cinema(V(target.home.x * .3, 4, 13), target.chest().add(V(0, 3, 0)));
    await this.meteor(target, { size: 4, ms: 1900, from: V(target.side === 0 ? 10 : -10, 22, -12) });
    onHit(0);
    this.cinema(null);
    // cratera em chamas
    const scorch = new THREE.Mesh(new THREE.CircleGeometry(2.6, 48), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .7, depthWrite: false }));
    scorch.rotation.x = -Math.PI / 2;
    scorch.position.copy(target.feet()).setY(.03);
    this.scene.add(scorch);
    await tween(1500, (k, t) => {
      scorch.material.opacity = .7 * (1 - t);
      for (let n = 0; n < 6; n++) {
        const a = rand(0, Math.PI * 2);
        this.particles.emit({
          pos: scorch.position.clone().add(V(Math.cos(a) * 2.4, 0, Math.sin(a) * 2.4)),
          vel: V(0, rand(1, 3), 0), color: pick(FIRE), intensity: 2.5, size: rand(.2, .5), life: rand(.3, .7), grow: -.5,
        });
      }
    }, ease.linear);
    dispose(scorch);
    this.tint(null, 0, 900);
    await this.darken(false, 700);
  }

  async playPoleZap(caster, target, onHit) {
    const dirSign = target.side === 0 ? 1 : -1;
    const pos = target.feet().add(V(dirSign * 2.2, 0, -1.6));
    const pole = await this.raisePole(pos);
    this.darken(true, 250);
    const tops = pole.userData.tops.map(p => pole.localToWorld(p.clone()));
    sfx('zap');
    const w = this.wire(tops[0], target.chest(), '#ffd84a', 1.2);
    await wait(120);
    dispose(w);
    await this.strike(target, '#ffd84a', { from: tops[0], thick: 1.6 });
    onHit(0);
    await wait(250);
    this.darken(false, 500);
    await this.sinkPole(pole);
  }

  async playPoleStorm(caster, target, onHit, hits) {
    await this.darken(true, 400);
    this.tint('#0a1a40', .35, 500);
    const c = target.feet();
    const corners = [[-2.4, -2], [2.4, -2], [2.4, 1.8], [-2.4, 1.8]].map(([x, z]) => c.clone().add(V(x, 0, z)));
    const poles = [];
    for (const p of corners) { poles.push(this.raisePole(p, 300)); await wait(120); }
    const ready = await Promise.all(poles);
    const tops = ready.map(p => p.localToWorld(p.userData.tops[1].clone()));
    const wires = tops.map((t, i) => this.wire(t, tops[(i + 1) % tops.length], '#ffd84a', 1));
    sfx('zap');
    this.cinema(V(c.x * .4, 7, 12), c.clone().add(V(0, 2, 0)));
    // faíscas correndo pelos fios
    const sparks = tween(hits * 650 + 600, () => {
      for (const w of wires) {
        const p = w.userData.curve.getPoint(Math.random());
        this.particles.emit({ pos: p, vel: V(rand(-1, 1), rand(-1, 1), rand(-1, 1)), color: '#fff3a0', intensity: 4, size: rand(.08, .18), life: .25 });
      }
    }, ease.linear);
    for (let i = 0; i < hits; i++) {
      const last = i === hits - 1;
      const from = last ? undefined : tops[i % tops.length];
      await this.strike(target, last ? '#ffffff' : '#ffd84a', { from, thick: last ? 2.6 : 1.3, offset: V(rand(-.3, .3), rand(-.2, .2), 0) });
      onHit(i);
      await wait(last ? 200 : 380);
    }
    await sparks;
    this.cinema(null);
    wires.forEach(dispose);
    this.tint(null, 0, 700);
    this.darken(false, 700);
    await Promise.all(ready.map(p => this.sinkPole(p)));
  }

  async playFireball(caster, target) {
    const from = caster.hand(0).lerp(caster.hand(1), .5).add(V(0, .5, 0));
    const to = target.chest();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.75, 28, 18), new THREE.MeshBasicMaterial({ color: hdr('#ffcf6a', 4) }));
    ball.add(glowSprite('#ff6a1a', 5, 3));
    ball.position.copy(from);
    ball.scale.setScalar(.1);
    this.scene.add(ball);
    sfx('fire');
    await tween(450, k => {
      ball.scale.setScalar(.1 + k * .9);
      for (let n = 0; n < 6; n++) this.particles.emit({ pos: ball.position.clone().add(V(rand(-.6, .6), rand(-.6, .6), rand(-.6, .6))), vel: V(0, rand(.5, 2), 0), color: pick(FIRE), intensity: 2.6, size: rand(.3, .6), life: .4, grow: -.6 });
    }, ease.outBack);
    await tween(600, k => {
      ball.position.lerpVectors(from, to, k);
      ball.position.y += Math.sin(k * Math.PI) * 1.8;
      ball.rotation.y += .3;
      for (let n = 0; n < 8; n++) {
        this.particles.emit({
          pos: ball.position.clone().add(V(rand(-.4, .4), rand(-.4, .4), rand(-.4, .4))),
          vel: V(rand(-.8, .8), rand(.2, 1.8), rand(-.8, .8)),
          color: '#fff1c4', color2: '#ff2a00', intensity: 2.2, size: rand(.4, .8), life: rand(.3, .55), grow: -.5,
        });
      }
      if (Math.random() < .5) this.smoke.emit({ pos: ball.position.clone(), vel: V(0, .5, 0), color: '#2e2622', size: .8, life: 1.3, alpha: .4 });
    }, ease.inQuad);
    dispose(ball);
    this.explode(to, { scale: 1.2 });
  }

  async playGiantBadge(caster, target, onHit) {
    const faceTex = await this.face(caster.char);
    const tex = canvasTexture(512, 768, (g, w, h) => {
      g.fillStyle = '#f5f0ff'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#c2412b'; g.fillRect(0, 0, w, 140);
      g.fillStyle = '#fff'; g.font = '800 72px sans-serif'; g.textAlign = 'center';
      g.fillText('VISITANTE', w / 2, 98);
      g.save();
      g.beginPath(); g.arc(w / 2, 330, 150, 0, Math.PI * 2); g.clip();
      g.fillStyle = '#ddd'; g.fillRect(0, 0, w, h);
      g.drawImage(faceTex.image, w / 2 - 170, 160, 340, 340);
      g.restore();
      g.fillStyle = '#222'; g.font = '800 56px sans-serif';
      g.fillText(caster.char.name.toUpperCase(), w / 2, 560);
      g.fillStyle = '#c2412b'; g.font = '900 70px sans-serif';
      g.fillText('ACESSO', w / 2, 660); g.fillText('NEGADO', w / 2, 735);
    });
    const face = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .5 });
    const edge = new THREE.MeshStandardMaterial({ color: '#dcdcdc' });
    const badge = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.9, .16), [edge, edge, edge, edge, face, face]);
    badge.castShadow = true;
    const strap = new THREE.Mesh(new THREE.BoxGeometry(.5, 30, .05), new THREE.MeshStandardMaterial({ color: '#2f6bff' }));
    strap.position.y = 17;
    badge.add(strap);
    const end = target.feet().add(V(0, 1.95, .4));
    badge.position.copy(end).add(V(0, 16, 0));
    badge.rotation.z = target.side === 0 ? .25 : -.25;
    this.scene.add(badge);
    sfx('whoosh');
    await tween(520, k => { badge.position.y = end.y + (1 - k) * 16; badge.rotation.z *= .97; }, ease.inCubic);
    sfx('slam'); sfx('denied');
    this.shake(1.3);
    this.flash('#ff2a2a', .4);
    this.shockwave(target.feet(), '#ff3b3b', 6);
    this.dust(target.feet(), 70, 1.6);
    this.debris(target.feet().setY(.3), 10, { speed: 6, size: .2 });
    onHit(0);
    await tween(160, (k, t) => { badge.scale.y = 1 - Math.sin(t * Math.PI) * .08; });
    await wait(650);
    await tween(500, k => { badge.position.y = end.y + k * 18; }, ease.inQuad);
    dispose(badge);
  }

  async playMeteorShower(caster, target, onHit, hits) {
    this.tint('#ff3a00', .18, 500);
    this.darken(true, 500);
    this.cinema(V(target.home.x * .3, 5.5, 13.5), target.chest().add(V(0, 2, 0)));
    const falls = [];
    for (let i = 0; i < hits; i++) {
      const big = i === hits - 1;
      falls.push(this.meteor(target, {
        size: big ? 3 : rand(.8, 1.3),
        from: big ? V(target.side === 0 ? 9 : -9, 20, -10) : V(rand(-7, 7), rand(13, 17), rand(-10, -5)),
        ms: big ? 1400 : rand(750, 950),
      }).then(() => onHit(i)));
      await wait(big ? 200 : 280);
    }
    await Promise.all(falls);
    this.cinema(null);
    await wait(300);
    this.tint(null, 0, 700);
    await this.darken(false, 600);
  }

  async playWaterJet(caster, target) {
    const from = caster.hand(0).lerp(caster.hand(1), .5);
    const to = target.chest();
    const dir = to.clone().sub(from);
    const len = dir.length();
    dir.normalize();
    const beamMat = new THREE.MeshStandardMaterial({ color: '#7fe0ff', emissive: '#1a8cff', emissiveIntensity: 1.6, transparent: true, opacity: .75, roughness: .1 });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.22, .4, 1, 20, 1, true), beamMat);
    beam.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
    this.scene.add(beam);
    sfx('water');
    await tween(1100, (k, t) => {
      const reach = Math.max(.01, Math.min(1, t * 4) * len);
      beam.scale.set(1 + Math.sin(t * 60) * .1, reach, 1 + Math.cos(t * 50) * .1);
      beam.position.copy(from).addScaledVector(dir, reach / 2);
      for (let n = 0; n < 14; n++) {
        this.particles.emit({
          pos: from.clone().addScaledVector(dir, rand(0, reach)).add(V(rand(-.25, .25), rand(-.25, .25), rand(-.25, .25))),
          vel: dir.clone().multiplyScalar(rand(4, 10)).add(V(rand(-1, 1), rand(-1, 1), rand(-1, 1))),
          color: n % 3 ? '#7fdcff' : '#ffffff', intensity: 2, size: rand(.08, .2), life: rand(.2, .45), gravity: 6,
        });
      }
      if (t > .25) {
        this.particles.burst(to, 10, { speed: 7, colors: ['#bdf2ff', '#3ec8ff', '#ffffff'], size: .14, life: .6, gravity: 9, drag: .5, up: 2, intensity: 2 });
        this.shake(.25);
      }
    }, ease.linear);
    dispose(beam);
    this.shockwave(target.feet(), '#3ec8ff', 5);
  }

  async playTsunami(caster, target, onHit) {
    const dirSign = target.home.x > caster.home.x ? 1 : -1;
    // perfil da onda (x para frente, y para cima), estendido ao longo de z
    const cols = 40, rows = 30, H = 6.5, depth = 18;
    const geo = new THREE.PlaneGeometry(1, 1, cols, rows);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + .5;
      const v = pos.getY(i) + .5;
      const y = H * (1 - Math.pow(1 - v, 2)) - Math.max(0, v - .82) * 6;
      const x = Math.pow(v, 3) * 3.2 - (1 - v) * 2.2;
      pos.setXYZ(i, x, Math.max(0, y) + Math.sin(u * 20) * .1 * v, (u - .5) * depth);
    }
    geo.computeVertexNormals();
    const water = new THREE.MeshStandardMaterial({ color: '#1e7fd6', emissive: '#0a4f9a', emissiveIntensity: .7, transparent: true, opacity: .85, roughness: .1, metalness: .2, side: THREE.DoubleSide });
    const group = new THREE.Group();
    group.add(new THREE.Mesh(geo, water));
    group.scale.set(dirSign, .05, 1);
    const startX = caster.home.x - dirSign * 4;
    const endX = target.home.x + dirSign * 6;
    group.position.set(startX, 0, 0);
    this.scene.add(group);

    this.tint('#003a8a', .25, 500);
    this.cinema(V(0, 4.5, 15), V(0, 2.5, 0));
    sfx('wave');
    let hit = false;
    await tween(2100, (k, t) => {
      group.position.x = THREE.MathUtils.lerp(startX, endX, k);
      group.scale.y = Math.max(.05, Math.min(1, t * 4) * (t > .85 ? (1 - t) / .15 : 1));
      const crestX = group.position.x + dirSign * 3.2;
      for (let n = 0; n < 16; n++) {
        this.particles.emit({
          pos: V(crestX + rand(-.3, .3), H * group.scale.y * rand(.85, 1), rand(-8, 8)),
          vel: V(dirSign * rand(2, 5), rand(1, 4), rand(-1, 1)),
          color: n % 2 ? '#ffffff' : '#bdf2ff', intensity: 1.8, size: rand(.15, .4), life: rand(.4, .8), gravity: 8,
        });
      }
      if (!hit && (crestX - target.home.x) * dirSign > -.5) {
        hit = true;
        onHit(0);
        this.particles.burst(target.chest(), 260, { speed: 10, colors: ['#ffffff', '#7fdcff', '#3ec8ff'], size: .25, life: 1.2, gravity: 9, drag: .6, up: 4, intensity: 2 });
        this.flash('#bdf2ff', .4);
        this.shake(1.4);
      }
    }, ease.inOut);
    if (!hit) onHit(0);
    dispose(group);
    this.cinema(null);
    this.tint(null, 0, 700);
  }

  async playSpikes(caster, target, onHit) {
    const c = target.feet();
    const spikes = [];
    sfx('rumble');
    this.shake(.5);
    const grow = (x, z, h, r) => {
      const s = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), ROCK);
      s.castShadow = true;
      s.position.set(c.x + x, -h / 2, c.z + z);
      s.rotation.set(rand(-.25, .25), rand(0, 3), rand(-.25, .25));
      this.scene.add(s);
      spikes.push(s);
      this.dust(s.position.clone().setY(0), 12, .7);
      return tween(160, k => { s.position.y = -h / 2 + k * h * .9; }, ease.outBack);
    };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      grow(Math.cos(a) * 1.5, Math.sin(a) * 1.3, rand(1.2, 2.2), rand(.25, .4));
      await wait(45);
    }
    await wait(200);
    sfx('slam');
    await grow(0, -.2, 3.8, .7);
    this.debris(c.clone().setY(.5), 14, { speed: 8, size: .25 });
    this.shockwave(c, '#d9a35b', 6);
    this.shake(1.2);
    onHit(0);
    await wait(700);
    await tween(400, () => { spikes.forEach(s => { s.position.y -= .12; }); }, ease.linear);
    spikes.forEach(s => { s.removeFromParent(); s.geometry.dispose(); });
  }

  async playMeeting(caster, target, onHit) {
    const tex = canvasTexture(640, 400, (g, w, h) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#1f3d7a'; g.fillRect(0, 0, w, 70);
      g.fillStyle = '#fff'; g.font = '800 34px sans-serif';
      g.fillText('Reunião de Alinhamento', 24, 48);
      g.fillStyle = '#333'; g.font = '600 28px sans-serif';
      ['• Sinergia das sinergias', '• Alinhar o alinhamento', '• Próximos passos dos', '   próximos passos'].forEach((l, i) => g.fillText(l, 30, 130 + i * 48));
      g.fillStyle = '#999'; g.font = '600 24px sans-serif';
      g.fillText('Slide 1 de 98', w - 190, h - 24);
    });
    const screen = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.1), new THREE.MeshBasicMaterial({ map: tex, color: hdr('#ffffff', .8) }));
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.3, .06), new THREE.MeshStandardMaterial({ color: '#222' }));
    frame.position.z = -.05;
    screen.add(frame, panel);
    const end = target.feet().add(V(0, 4.3, -.6));
    screen.position.copy(end).add(V(0, 10, 0));
    this.scene.add(screen);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.8, 4, 32, 1, true), new THREE.MeshBasicMaterial({ color: hdr('#fff6d0', .5), transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.copy(target.feet()).add(V(0, 2, 0));
    this.scene.add(beam);
    this.darken(true, 400);
    sfx('whoosh');
    await tween(600, k => { screen.position.y = end.y + (1 - k) * 10; }, ease.outBounce);
    sfx('yawn');
    const zs = [];
    for (let i = 0; i < 6; i++) {
      const z = textSprite('Z', '#9fd4ff', rand(.5, .9));
      z.position.copy(target.headPos()).add(V(rand(-.3, .3), .4, 0));
      z.userData.drift = rand(-.6, .6);
      this.scene.add(z);
      zs.push(z);
      await wait(110);
    }
    let last = 0;
    await tween(1000, (k, t) => {
      const dt = t - last; last = t;
      zs.forEach((z, i) => {
        z.position.y += dt * 2.2;
        z.position.x += z.userData.drift * dt + Math.sin(t * 8 + i) * .01;
        z.material.opacity = 1 - t;
      });
    }, ease.linear);
    onHit(0);
    zs.forEach(dispose);
    await tween(500, k => { screen.position.y = end.y + k * 10; beam.material.opacity = .25 * (1 - k); }, ease.inQuad);
    dispose(screen); dispose(beam);
    this.darken(false, 400);
  }

  async playCar(caster, target, onHit) {
    const dirSign = target.home.x > caster.home.x ? 1 : -1;
    const car = this.makeCar();
    const from = caster.feet().add(V(-dirSign * 3, 10, -9));
    const to = target.chest().add(V(0, -.3, 0));
    car.scale.setScalar(1.4);
    car.position.copy(from);
    this.scene.add(car);
    this.cinema(V(caster.home.x * .2, 4, 12.5), to.clone().add(V(-dirSign * 2, 1.5, 0)));
    sfx('engine');
    const honk = setInterval(() => sfx('honk'), 330);
    sfx('honk');
    const look = new THREE.Matrix4();
    const turn = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2);
    let prev = from.clone();
    await tween(1700, (k, t) => {
      const p = from.clone().lerp(to, k);
      p.y += Math.sin(t * Math.PI) * 3;
      car.position.copy(p);
      // aponta o carro para onde ele vai e dá um giro no ar
      const vel = p.clone().sub(prev);
      if (vel.lengthSq() > 1e-6) {
        look.lookAt(V(), vel.normalize(), V(0, 1, 0));
        car.quaternion.setFromRotationMatrix(look).multiply(turn);
        car.rotateX(t * Math.PI * 2);
      }
      prev = p;
      this.particles.emit({ pos: p.clone().add(V(rand(-.5, .5), .3, rand(-.4, .4))), vel: V(0, rand(.5, 1.5), 0), color: '#ffb03a', intensity: 2, size: rand(.3, .6), life: .4, grow: -.5 });
    }, ease.inQuad);
    clearInterval(honk);
    sfx('crash');
    onHit(0);
    this.explode(to, { scale: 2.2 });
    this.debris(to.clone(), 8, { speed: 9, size: .2, material: new THREE.MeshStandardMaterial({ color: '#f1f1f4', metalness: .6, roughness: .3 }) });
    const bounceFrom = car.position.clone();
    this.cinema(null);
    await tween(900, (k, t) => {
      car.position.set(bounceFrom.x + dirSign * k * 10, bounceFrom.y + Math.sin(t * Math.PI) * 5, bounceFrom.z - k * 6);
      car.rotation.z += .2; car.rotation.x += .15;
      car.scale.setScalar(1.4 * (1 - t * .6));
    }, ease.outQuad);
    dispose(car);
  }

  /* Etiquetas gigantes (enum, matérias do vestibular…) despencando no alvo. */
  async playLabelRain(caster, target, onHit, hits, labels) {
    const accent = caster.char.colors.accent;
    const values = [...labels].sort(() => Math.random() - .5);
    for (let i = 0; i < hits; i++) {
      const label = labelSprite(values[i % values.length], i % 2 ? caster.char.colors.secondary : accent, .75);
      const end = target.headPos().add(V(rand(-.3, .3), .25, .5));
      label.position.copy(end).add(V(rand(-1.5, 1.5), 11, 0));
      label.material.rotation = rand(-.25, .25);
      this.scene.add(label);
      sfx('whoosh');
      const x0 = label.position.x;
      await tween(380, k => {
        label.position.y = end.y + (1 - k) * 11;
        label.position.x = THREE.MathUtils.lerp(x0, end.x, k);
      }, ease.inCubic);
      sfx('slam');
      onHit(i);
      this.particles.burst(end, 100, { speed: 6, colors: [accent, '#9b6bff', '#ffffff'], size: .12, life: .6, drag: 2 });
      this.shockwave(target.feet(), accent, 3.5);
      this.flash(accent, .2, 150);
      this.shake(.6);
      const p0 = label.position.clone();
      const dir = i % 2 ? 1 : -1;
      tween(600, (k, t) => {
        label.position.set(p0.x + dir * t * 2, p0.y + Math.sin(t * Math.PI) * 1.2, p0.z);
        label.material.opacity = 1 - t;
        label.material.rotation += dir * .06;
      }, ease.outQuad).then(() => dispose(label));
      await wait(170);
    }
    await wait(450);
  }

  async playShadowRealm(caster, target, onHit) {
    const c = target.feet();
    const purple = caster.char.colors.secondary;
    this.darken(true, 400);
    this.tint('#12001f', .55, 500);
    this.cinema(V(c.x * .35, 4.5, 12.5), c.clone().add(V(0, 2, 0)));
    sfx('rumble');

    // mãos de sombra subindo do chão em volta do alvo
    const shadow = new THREE.MeshStandardMaterial({ color: '#0b0012', emissive: '#4a12a0', emissiveIntensity: .9, roughness: .9 });
    const tendrils = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const base = c.clone().add(V(Math.cos(a) * 1.9, 0, Math.sin(a) * 1.6));
      const tip = c.clone().add(V(Math.cos(a) * .35, rand(1.2, 2.2), Math.sin(a) * .3));
      const mid = base.clone().lerp(tip, .5).add(V(Math.cos(a) * .9, 1.4, Math.sin(a) * .7));
      const curve = new THREE.CatmullRomCurve3([base.clone().setY(-.2), base.clone().setY(.6), mid, tip]);
      const geo = new THREE.TubeGeometry(curve, 40, .13, 8, false);
      // afina na ponta
      const pos = geo.attributes.position;
      for (let v = 0; v < pos.count; v++) {
        const seg = Math.floor(v / 9) / 40;
        const center = curve.getPoint(Math.min(1, seg));
        const p = V(pos.getX(v), pos.getY(v), pos.getZ(v)).sub(center).multiplyScalar(1.2 - seg * .9).add(center);
        pos.setXYZ(v, p.x, p.y, p.z);
      }
      geo.setDrawRange(0, 0);
      const mesh = new THREE.Mesh(geo, shadow);
      this.scene.add(mesh);
      tendrils.push(mesh);
      this.dust(base, 10, .6);
    }
    await tween(800, k => {
      for (const t of tendrils) t.geometry.setDrawRange(0, Math.floor(t.geometry.index.count * k / 6) * 6);
      for (let n = 0; n < 4; n++) {
        this.particles.emit({ pos: c.clone().add(V(rand(-2, 2), rand(0, .3), rand(-1.6, 1.6))), vel: V(0, rand(1, 3), 0), color: n % 2 ? purple : '#1a0030', intensity: 1.6, size: rand(.2, .45), life: rand(.5, 1), grow: .6 });
      }
    }, ease.outCubic);
    this.shake(.6);

    // coroa gigante descendo
    const crown = makeCrown(4.2);
    crown.position.copy(c).add(V(0, 12, 0));
    this.scene.add(crown);
    const halo = glowSprite(caster.char.colors.accent, .9, .6); // escala local: a coroa já é 4,2x
    halo.material.depthTest = false;
    crown.add(halo);
    sfx('charge');
    const end = c.clone().add(V(0, 1.5, 0));
    await tween(900, (k, t) => {
      crown.position.lerpVectors(c.clone().add(V(0, 12, 0)), end, k);
      crown.rotation.y = t * Math.PI * 2;
    }, ease.inCubic);
    sfx('slam');
    onHit(0);
    // implosão de sombra
    for (let n = 0; n < 160; n++) {
      const off = V(rand(-1, 1), rand(-.3, 1), rand(-1, 1)).normalize().multiplyScalar(rand(2, 4));
      this.particles.emit({ pos: target.chest().add(off), vel: off.clone().multiplyScalar(-2.2), color: n % 3 ? purple : '#ffcc4d', intensity: 2.4, size: rand(.08, .2), life: .45 });
    }
    await wait(350);
    this.explode(target.chest(), { scale: 1.8, colors: ['#8a4dff', '#2a0050', '#ffcc4d', '#d6b8ff'] });
    this.flash('#3a0060', .5);
    this.cinema(null);
    await tween(700, (k, t) => {
      crown.position.y = end.y + t * 6;
      crown.scale.setScalar(4.2 * (1 - t * .9));
      for (const tdr of tendrils) tdr.geometry.setDrawRange(0, Math.floor(tdr.geometry.index.count * (1 - k) / 6) * 6);
    }, ease.inQuad);
    tendrils.forEach(t => { t.removeFromParent(); t.geometry.dispose(); });
    shadow.dispose();
    dispose(crown);
    this.tint(null, 0, 700);
    await this.darken(false, 600);
  }

  async playKingOfWorld(caster, target, onHit) {
    const c = target.feet();
    const gold = caster.char.colors.secondary;
    // luz divina sobre o rei
    this.tint('#ffcc4d', .14, 400);
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.4, 20, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: hdr(gold, 1.6), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    pillar.position.copy(caster.feet()).setY(10);
    this.scene.add(pillar);
    sfx('heal');
    await tween(500, k => { pillar.material.opacity = k * .35; });

    // o planeta, de coroa
    const tex = canvasTexture(1024, 512, (g, w, h) => {
      g.fillStyle = '#1f6fd6'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#2fbf71';
      for (let i = 0; i < 26; i++) {
        g.beginPath();
        g.ellipse(Math.random() * w, h * .15 + Math.random() * h * .7, 30 + Math.random() * 90, 20 + Math.random() * 60, Math.random() * 3, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#f4f7ff';
      g.fillRect(0, 0, w, h * .07); g.fillRect(0, h * .93, w, h * .07);
    });
    const world = new THREE.Group();
    const globe = new THREE.Mesh(new THREE.SphereGeometry(2.3, 48, 32), new THREE.MeshStandardMaterial({ map: tex, emissive: '#1a3a7a', emissiveIntensity: .35, roughness: .6 }));
    world.add(globe);
    const atmosphere = glowSprite('#9fd4ff', 6.5, .7);
    atmosphere.material.depthTest = false;
    atmosphere.renderOrder = -1;
    world.add(atmosphere);
    const crown = makeCrown(5.5);
    crown.position.y = 2.15;
    world.add(crown);
    const from = c.clone().add(V(target.side === 0 ? 6 : -6, 20, -8));
    const to = c.clone().add(V(0, 2.3, 0));
    world.position.copy(from);
    this.scene.add(world);
    this.cinema(V(c.x * .3, 6, 16), c.clone().add(V(0, 4, 0)));
    sfx('siren');
    sfx('incoming');

    // chuva de ossinhos dourados junto
    const boneMat = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffcc4d', emissiveIntensity: .6 });
    const bones = Array.from({ length: 18 }, () => {
      const bone = new THREE.Group();
      bone.add(new THREE.Mesh(new THREE.CapsuleGeometry(.06, .34, 4, 8), boneMat));
      for (const y of [-.22, .22]) for (const x of [-.06, .06]) {
        const knob = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), boneMat);
        knob.position.set(x, y, 0);
        bone.add(knob);
      }
      bone.position.copy(c).add(V(rand(-4, 4), rand(8, 16), rand(-3, 2)));
      bone.userData.spin = V(rand(-6, 6), rand(-6, 6), rand(-6, 6));
      bone.userData.v = rand(7, 12);
      this.scene.add(bone);
      return bone;
    });
    let last = 0;
    await tween(1700, (k, t) => {
      const dt = t - last; last = t;
      world.position.lerpVectors(from, to, k);
      globe.rotation.y += .03;
      crown.rotation.y += .02;
      for (const b of bones) {
        b.position.y = Math.max(.2, b.position.y - b.userData.v * dt * 1.7);
        b.rotation.x += b.userData.spin.x * dt; b.rotation.z += b.userData.spin.z * dt;
      }
      for (let n = 0; n < 6; n++) {
        this.particles.emit({ pos: world.position.clone().add(V(rand(-2, 2), rand(-2, 2), rand(-2, 2))), vel: V(0, rand(1, 3), 0), color: n % 2 ? gold : '#ffffff', intensity: 2, size: rand(.2, .4), life: .5 });
      }
    }, ease.inQuad);
    sfx('slam');
    onHit(0);
    this.explode(target.chest(), { scale: 2.6, colors: ['#ffd24a', '#fff3c4', '#ffffff', '#ff9d2a'] });
    this.debris(c.clone().setY(.4), 16, { speed: 10, size: .3 });
    this.shockwave(c, gold, 12, 1100);
    this.cinema(null);
    await tween(800, (k, t) => {
      world.position.y = to.y + t * 14;
      world.scale.setScalar(1 - t * .8);
      pillar.material.opacity = .35 * (1 - t);
      bones.forEach(b => b.scale.setScalar(1 - t));
    }, ease.inQuad);
    bones.forEach(b => { b.traverse(o => o.geometry?.dispose()); b.removeFromParent(); });
    boneMat.dispose();
    dispose(world);
    dispose(pillar);
    this.tint(null, 0, 700);
  }

  makeBoulder(size = 1) {
    const geo = new THREE.IcosahedronGeometry(.55 * size, 1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = V(p.getX(i), p.getY(i), p.getZ(i)).multiplyScalar(rand(.8, 1.15));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    const rock = new THREE.Mesh(geo, ROCK);
    rock.castShadow = true;
    return rock;
  }

  async playBoulder(caster, target) {
    const rock = this.makeBoulder(1.5);
    const from = caster.hand(0).lerp(caster.hand(1), .5).add(V(0, .6, 0));
    const to = target.chest();
    rock.position.copy(from);
    rock.scale.setScalar(.1);
    this.scene.add(rock);
    sfx('rumble');
    this.dust(caster.feet(), 30);
    await tween(350, k => rock.scale.setScalar(.1 + k * .9), ease.outBack);
    sfx('whoosh');
    await tween(620, (k, t) => {
      rock.position.lerpVectors(from, to, k);
      rock.position.y += Math.sin(t * Math.PI) * 2.4;
      rock.rotation.x += .2; rock.rotation.z += .12;
      if (Math.random() < .6) this.particles.emit({ pos: rock.position.clone(), vel: V(rand(-.4, .4), rand(-.2, .6), rand(-.4, .4)), color: '#9b8a70', intensity: .8, size: rand(.2, .45), life: .6, grow: 1 });
    }, ease.inQuad);
    rock.geometry.dispose();
    rock.removeFromParent();
    sfx('slam');
    this.debris(to, 14, { speed: 8, size: .28 });
    this.dust(target.feet(), 60, 1.4);
    this.shockwave(target.feet(), '#d9a35b', 5);
    this.flash('#ffd9a0', .25);
    this.shake(1);
  }

  async playMegaRamp(caster, target, onHit) {
    const dir = Math.sign(target.home.x - caster.home.x) || 1;
    const start = caster.home.clone();
    const rampStart = start.x + dir * 1.2;
    const rampEnd = rampStart + dir * 2.2;
    const lipY = 1.9;
    const profile = x => lipY * Math.pow(Math.min(1, Math.max(0, (x - rampStart) * dir / 2.2)), 2);

    // a rampa de pedra (perfil curvo extrudado)
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    for (let i = 0; i <= 12; i++) shape.lineTo(2.2 * i / 12, lipY * Math.pow(i / 12, 2));
    shape.lineTo(2.2, 0);
    shape.lineTo(0, 0);
    const rampGeo = new THREE.ExtrudeGeometry(shape, { depth: 2.2, bevelEnabled: false });
    rampGeo.translate(0, 0, -1.1);
    const ramp = new THREE.Mesh(rampGeo, ROCK);
    ramp.castShadow = ramp.receiveShadow = true;
    ramp.scale.x = dir;
    ramp.position.set(rampStart, -2.2, start.z);
    this.scene.add(ramp);
    sfx('rumble');
    this.dust(V(rampStart + dir * 1.1, 0, start.z), 50, 1.3);
    this.cinema(V((start.x + target.home.x) / 2, 3.6, 12.5), V((start.x + target.home.x) / 2, 2, 0));
    await tween(400, k => { ramp.position.y = -2.2 + k * 2.2; }, ease.outBack);
    this.shake(.5);

    const root = caster.root;
    const facing = dir * Math.PI / 2;
    const y0 = root.position.y;
    caster.posing = true;
    caster.arms.forEach(a => { a.pivot.rotation.set(0, 0, a.s * .9); });
    // 1. remando até a rampa
    sfx('whoosh');
    await tween(450, k => {
      root.position.x = THREE.MathUtils.lerp(start.x, rampStart, k);
      root.position.y = THREE.MathUtils.lerp(y0, start.y, k);
      root.rotation.y = THREE.MathUtils.lerp(caster.facing, facing, Math.min(1, k * 2));
      if (Math.random() < .5) this.particles.emit({ pos: root.position.clone().add(V(0, .1, 0)), vel: V(-dir * 2, .3, 0), color: '#ffb347', intensity: 1.6, size: .1, life: .3 });
    }, ease.inQuad);
    // 2. subindo a rampa
    await tween(320, k => {
      root.position.x = THREE.MathUtils.lerp(rampStart, rampEnd, k);
      root.position.y = profile(root.position.x);
      caster.body.rotation.z = -dir * k * .9;
    }, ease.linear);
    // 3. o 900 no ar até cair em cima do inimigo
    const landX = target.home.x - dir * .2;
    const skate = caster.skate;
    sfx('charge');
    await tween(1100, (k, t) => {
      root.position.x = THREE.MathUtils.lerp(rampEnd, landX, k);
      root.position.y = THREE.MathUtils.lerp(lipY, 1.2, k) + Math.sin(t * Math.PI) * 4.2;
      caster.body.rotation.z = -dir * .9 * (1 - t);
      root.rotation.y = facing + t * Math.PI * 5; // 900 graus
      if (skate) skate.rotation.z = t * Math.PI * 4; // kickflip
      this.particles.emit({ pos: root.position.clone().add(V(0, .4, 0)), vel: V(0, -1, 0), color: caster.char.colors.secondary, intensity: 2.4, size: rand(.12, .25), life: .5 });
    }, ease.inOut);
    sfx('slam');
    onHit(0);
    this.explode(target.chest(), { scale: 1.6, colors: ['#d9a35b', '#ffb347', '#fff1d6', '#6e5238'] });
    this.debris(target.feet().setY(.4), 18, { speed: 9, size: .3 });
    this.dust(target.feet(), 90, 1.8);
    this.shockwave(target.feet(), '#d9a35b', 8, 900);
    this.cinema(null);
    await wait(250);
    // 4. volta para casa
    const back = root.position.clone();
    await tween(700, (k, t) => {
      root.position.x = THREE.MathUtils.lerp(back.x, start.x, k);
      root.position.y = THREE.MathUtils.lerp(back.y, start.y, k) + Math.sin(t * Math.PI) * 2;
      root.rotation.y = THREE.MathUtils.lerp(facing, caster.facing, k);
      if (skate) skate.rotation.z = 0;
    }, ease.inOut);
    root.position.copy(start);
    caster.castRise = 0;
    caster.body.rotation.z = 0;
    await tween(350, k => { ramp.position.y = -k * 2.4; }, ease.inQuad);
    ramp.removeFromParent();
    rampGeo.dispose();
  }

  makeJaw(radius, top) {
    const jaw = new THREE.Group();
    const gum = new THREE.MeshStandardMaterial({ color: '#c81e3a', emissive: '#ff5a1a', emissiveIntensity: .6, roughness: .5 });
    const tooth = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff3c4', emissiveIntensity: .4, roughness: .3 });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * .14, 10, 40, Math.PI), gum);
    jaw.add(arc);
    for (let i = 1; i < 10; i++) {
      const a = (i / 10) * Math.PI;
      const t = new THREE.Mesh(new THREE.ConeGeometry(radius * .1, radius * .38, 6), tooth);
      t.position.set(Math.cos(a) * radius * .9, Math.sin(a) * radius * .9, 0);
      t.rotation.z = a + Math.PI / 2; // dentes apontando para dentro
      jaw.add(t);
    }
    if (!top) jaw.rotation.z = Math.PI;
    return jaw;
  }

  async playSharkBite(caster, target, onHit) {
    const c = target.chest();
    const group = new THREE.Group();
    group.position.copy(c).add(V(0, 0, .4));
    const upper = this.makeJaw(1.4, true);
    const lower = this.makeJaw(1.4, false);
    group.add(upper, lower);
    group.scale.setScalar(.01);
    this.scene.add(group);
    sfx('whoosh');
    await tween(300, k => {
      group.scale.setScalar(Math.max(.01, k));
      upper.position.y = .9 * k; lower.position.y = -.9 * k;
    }, ease.outBack);
    await wait(150);
    await tween(130, k => { upper.position.y = .9 * (1 - k); lower.position.y = -.9 * (1 - k); }, ease.inCubic);
    sfx('punch'); sfx('fire');
    onHit(0);
    // a mordida cauteriza: labareda branca e laranja
    this.particles.burst(c, 150, { speed: 7, colors: ['#ffffff', '#ffb03a', '#ff5a1a'], size: .2, life: .7, drag: 2.5, up: 1, intensity: 3 });
    this.flash('#ff9d2a', .35);
    this.shake(.8);
    await tween(400, (k, t) => group.scale.setScalar(Math.max(.01, 1 - t)), ease.inQuad);
    dispose(group);
  }

  makeShark() {
    const g = new THREE.Group();
    const blue = new THREE.MeshStandardMaterial({ color: '#2f8fe0', roughness: .6 });
    const white = new THREE.MeshStandardMaterial({ color: '#f4f7fb', roughness: .7 });
    const black = new THREE.MeshStandardMaterial({ color: '#0a0a0f', roughness: .2 });
    const add = (geo, m, x, y, z) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.castShadow = true; g.add(mesh); return mesh; };
    add(new THREE.SphereGeometry(1, 32, 24), blue, 0, 0, 0).scale.set(1, 1, 2.6);
    add(new THREE.SphereGeometry(.92, 32, 24), white, 0, -.18, .1).scale.set(.95, .8, 2.4);
    add(new THREE.ConeGeometry(.5, 1.2, 12), blue, 0, 1.1, -.2).scale.z = .35;
    for (const s of [-1, 1]) {
      const fin = add(new THREE.ConeGeometry(.4, 1.1, 12), blue, s * 1, -.3, .5);
      fin.rotation.set(-.6, 0, s * 1.9);
      fin.scale.z = .35;
      add(new THREE.SphereGeometry(.13, 12, 10), black, s * .62, .3, 2.05);
      const tail = add(new THREE.ConeGeometry(.45, 1.4, 12), blue, 0, s * .55, -2.9);
      tail.rotation.x = s * -2.3;
      tail.scale.x = .35;
    }
    const mouth = this.makeJaw(.62, true);
    mouth.position.set(0, -.25, 2.45);
    g.add(mouth);
    const jaw = this.makeJaw(.62, false);
    jaw.position.set(0, -.3, 2.45);
    g.add(jaw);
    g.userData.jaw = jaw;
    return g;
  }

  async playSharkAttack(caster, target, onHit) {
    const c = target.feet();
    // portal de água no chão embaixo do alvo
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.4, 48), new THREE.MeshBasicMaterial({ color: hdr('#1e7fd6', 1.2), transparent: true, opacity: .85, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.copy(c).setY(.04);
    pool.scale.setScalar(.01);
    this.scene.add(pool);
    this.tint('#003a6a', .25, 400);
    this.cinema(V(c.x * .4, 4, 13), c.clone().add(V(0, 3, 0)));
    sfx('water');
    await tween(500, k => {
      pool.scale.setScalar(Math.max(.01, k));
      for (let n = 0; n < 6; n++) this.particles.emit({ pos: c.clone().add(V(rand(-2, 2), .1, rand(-2, 2))), vel: V(0, rand(1, 3), 0), color: '#bdf2ff', intensity: 1.6, size: rand(.12, .3), life: .5 });
    }, ease.outBack);

    // o tubarão gigante sobe de boca aberta, abocanha e mergulha de volta
    const shark = this.makeShark();
    shark.scale.setScalar(1.3);
    shark.position.copy(c).setY(-6);
    shark.rotation.x = -Math.PI / 2;
    this.scene.add(shark);
    sfx('wave');
    let bitten = false;
    await tween(1000, (k, t) => {
      shark.position.y = -6 + Math.sin(t * Math.PI) * 11;
      shark.position.z = c.z + t * 1.5;
      shark.rotation.x = -Math.PI / 2 + t * Math.PI * 1.1;
      shark.userData.jaw.rotation.x = t < .4 ? -.6 : 0;
      if (!bitten && t > .38) {
        bitten = true;
        sfx('slam'); sfx('fire');
        onHit(0);
        this.particles.burst(target.chest(), 260, { speed: 10, colors: ['#ffffff', '#7fdcff', '#3ec8ff', '#ffb03a'], size: .25, life: 1.2, gravity: 9, drag: .6, up: 4, intensity: 2.2 });
        this.flash('#bdf2ff', .45);
        this.shake(1.4);
      }
      if (shark.position.y > -1 && Math.random() < .8) this.particles.emit({ pos: shark.position.clone(), vel: V(rand(-2, 2), rand(1, 4), rand(-2, 2)), color: '#bdf2ff', intensity: 1.6, size: rand(.2, .45), life: .7, gravity: 6 });
    }, ease.inOut);
    if (!bitten) onHit(0);
    this.particles.burst(c.clone().setY(.3), 140, { speed: 7, colors: ['#ffffff', '#7fdcff'], size: .25, life: 1, gravity: 9, up: 3, intensity: 1.8 });
    this.cinema(null);
    await tween(400, k => pool.scale.setScalar(Math.max(.01, 1 - k)), ease.inQuad);
    dispose(shark);
    dispose(pool);
    this.tint(null, 0, 600);
  }

  /* ---------------------------------------------------------------- John Doe */

  async playHundredPunches(caster, target, onHit, hits) {
    caster.posing = true;
    const dir = target.root.position.clone().sub(caster.home).setY(0).normalize();
    const face = Math.atan2(dir.x, dir.z);
    const to = target.root.position.clone().sub(dir.clone().multiplyScalar(1.45));
    const root = caster.root;
    const color = caster.char.colors.secondary;
    sfx('whoosh');
    await tween(200, k => {
      root.position.lerpVectors(caster.home, to, k);
      root.rotation.y = THREE.MathUtils.lerp(caster.facing, face, k);
    }, ease.inQuad);
    let hit = 0, shown = 0;
    const p = target.chest().add(V(0, 0, .2));
    await tween(1500, (k, t) => {
      // braços num borrão de socos
      caster.arms.forEach((a, i) => {
        a.pivot.rotation.x = -1.55 + Math.sin(t * 95 + i * Math.PI) * .5;
        a.pivot.rotation.z = a.s * .25;
      });
      caster.squash(1 + Math.sin(t * 95) * .03);
      for (let n = 0; n < 3; n++) {
        this.particles.emit({ pos: p.clone().add(V(rand(-.5, .5), rand(-.5, .6), rand(-.2, .3))), color: '#ffffff', color2: color, intensity: 2.6, size: rand(.25, .45), life: .12, kind: 1, spin: 8 });
      }
      if (Math.random() < .5) this.sparks.burst(p, 3, { speed: 8, colors: ['#ffffff', color], life: .25, gravity: 4, len: .03 });
      if (Math.random() < .2) sfx('punch');
      // dano distribuído pela rajada
      while (hit < hits && t * hits >= hit + .999) { onHit(hit++); this.shake(.25); }
      const count = Math.floor(t * 100);
      if (count >= (shown + 1) * 25) { shown++; this.popText(caster.side, `${shown * 25} socos!`, shown === 4 ? 'crit' : 'info'); }
    }, ease.linear);
    while (hit < hits) onHit(hit++);
    const back = root.position.clone();
    await tween(380, k => {
      root.position.lerpVectors(back, caster.home, k);
      root.rotation.y = THREE.MathUtils.lerp(face, caster.facing, k);
      caster.arms.forEach(a => { a.pivot.rotation.x *= .8; });
    }, ease.outCubic);
    caster.squash(1);
    caster.posing = false;
  }

  async playKamehameha(caster, target, onHit) {
    const color = caster.char.colors.secondary;
    caster.posing = true;
    const side = caster.side === 0 ? 1 : -1;
    // pose: mãos juntas do lado, carregando
    await tween(300, k => {
      caster.arms.forEach(a => { a.pivot.rotation.x = -1.1 * k; a.pivot.rotation.z = a.s * (.12 - .55 * k); });
    }, ease.outQuad);
    const hands = () => caster.hand(0).lerp(caster.hand(1), .5);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.42, 24, 16), new THREE.MeshBasicMaterial({ color: hdr('#ffffff', 2) }));
    ball.add(glowSprite(color, 2.4, 1.5));
    ball.scale.setScalar(.05);
    this.scene.add(ball);
    this.cinema(caster.home.clone().add(V(side * 2.6, 2.2, 4.6)), caster.chest());
    sfx('charge');
    const words = ['KA…', 'ME…', 'KA…', 'ME…'];
    let said = 0;
    await tween(1500, (k, t) => {
      ball.position.copy(hands());
      ball.scale.setScalar(.05 + k * .95);
      if (t >= said / words.length && said < words.length) this.popText(caster.side, words[said++], 'info');
      for (let n = 0; n < 4; n++) {
        const off = V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(1, 2.2));
        this.particles.emit({ pos: ball.position.clone().add(off), vel: off.clone().multiplyScalar(-3), color: '#ffffff', color2: color, intensity: 2.6, size: rand(.06, .14), life: .32 });
      }
    }, ease.inQuad);
    // HAAAA: o raio
    this.cinema(null);
    const from = hands();
    const to = target.chest();
    const dir = to.clone().sub(from);
    const len = dir.length() + 1.5;
    dir.normalize();
    const beam = new THREE.Group();
    const core = new THREE.Mesh(new THREE.CylinderGeometry(.26, .26, 1, 24, 1, true), new THREE.MeshBasicMaterial({ color: hdr('#ffffff', 1.8), transparent: true }));
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, 1, 24, 1, true), new THREE.MeshBasicMaterial({ color: hdr(color, 1.3), transparent: true, opacity: .4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.add(core, outer);
    beam.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
    this.scene.add(beam);
    sfx('thunder'); sfx('sonic');
    this.popText(caster.side, 'HOOOOOOOO!', 'crit');
    let landed = false;
    await tween(1000, (k, t) => {
      const reach = Math.min(1, t * 6) * len;
      beam.scale.set(1 + Math.sin(t * 70) * .12, reach, 1 + Math.cos(t * 60) * .12);
      beam.position.copy(from).addScaledVector(dir, reach / 2);
      ball.position.copy(from);
      ball.scale.setScalar(1 + Math.sin(t * 50) * .15);
      for (let n = 0; n < 3; n++) {
        this.particles.emit({ pos: from.clone().addScaledVector(dir, rand(0, reach)).add(V(rand(-.5, .5), rand(-.5, .5), rand(-.5, .5))), vel: dir.clone().multiplyScalar(rand(4, 10)), color: '#ffffff', color2: color, intensity: 1.4, size: rand(.06, .14), life: .3 });
      }
      if (!landed && t > .18) {
        landed = true;
        onHit(0);
        this.shockwave(target.feet(), color, 7);
      }
      if (landed) {
        this.sparks.burst(to, 4, { speed: 12, colors: ['#ffffff', color], life: .4, gravity: 6, len: .04 });
        this.shake(.35);
      }
    }, ease.linear);
    this.explode(to, { scale: 1.1, colors: [color, '#ffffff', '#cfefff', color] });
    await tween(300, k => { beam.scale.x = beam.scale.z = 1 - k; ball.scale.setScalar(1 - k); }, ease.inQuad);
    dispose(beam); dispose(ball);
    await tween(250, k => { caster.arms.forEach(a => { a.pivot.rotation.x *= .7; a.pivot.rotation.z = a.s * .12; }); });
    caster.posing = false;
  }

  async playSystemRestore(caster, target, onHit) {
    const color = caster.char.colors.secondary;
    await caster.castStart('#5dff9e', { rise: .3, ms: 400 });
    await this.playHeal(caster);
    await this.strike(target, color, { from: caster.headPos().add(V(0, 1.2, 0)), thick: 1.3 });
    onHit(0);
    await caster.castEnd();
  }

  makeMoon(corrupted) {
    const tex = canvasTexture(512, 256, (g, w, h) => {
      g.fillStyle = corrupted ? '#7a5a5a' : '#c9c9c4';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) {
        const x = Math.random() * w, y = Math.random() * h, r = 4 + Math.random() * 26;
        g.fillStyle = `rgba(0,0,0,${.12 + Math.random() * .18})`;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2;
        g.beginPath(); g.arc(x - 1, y - 1, r, Math.PI * .9, Math.PI * 1.6); g.stroke();
      }
    });
    const moon = new THREE.Mesh(new THREE.SphereGeometry(2.8, 48, 32), new THREE.MeshStandardMaterial({
      map: tex, roughness: 1, emissive: corrupted ? '#ff1a1a' : '#e8e6da', emissiveIntensity: corrupted ? .45 : .25,
    }));
    moon.castShadow = true;
    moon.add(glowSprite(corrupted ? '#ff3a3a' : '#e8f0ff', 9, .6));
    return moon;
  }

  async playMoonThrow(caster, target, onHit) {
    const corrupted = caster.char.look.corrupted;
    const root = caster.root;
    const home = caster.home.clone();
    caster.posing = true;
    this.darken(true, 600);
    this.tint(corrupted ? '#3a0000' : '#0a1030', .3, 600);
    // 1. voa até sair do quadro
    this.cinema(V(home.x * .3, 3.5, 14), V(home.x, 7, 0));
    sfx('whoosh');
    await tween(900, k => {
      root.position.y = home.y + k * 20;
      caster.arms.forEach(a => { a.pivot.rotation.x = -2.9; });
      for (let n = 0; n < 4; n++) this.particles.emit({ pos: root.position.clone().add(V(rand(-.4, .4), rand(0, 1), rand(-.4, .4))), vel: V(0, -3, 0), color: '#ffffff', color2: caster.char.colors.secondary, intensity: 2, size: rand(.1, .25), life: .5 });
    }, ease.inQuad);
    // 2. a Lua aparece no céu
    const moon = this.makeMoon(corrupted);
    const skyPos = V(home.x * .4, 24, -16);
    moon.position.copy(skyPos);
    this.scene.add(moon);
    this.cinema(V(0, 7, 15), V(home.x * .3, 12, -6));
    sfx('siren');
    await tween(700, k => { moon.position.y = skyPos.y - k * 6; moon.rotation.y += .01; }, ease.outCubic);
    // 3. volta carregando a Lua acima da cabeça
    const carryY = 3.4;
    const start = moon.position.clone();
    sfx('rumble');
    await tween(1100, k => {
      root.position.set(home.x, THREE.MathUtils.lerp(home.y + 20, home.y + 1.5, k), home.z);
      moon.position.lerpVectors(start, root.position.clone().add(V(0, carryY + 2.8, 0)), k);
      moon.rotation.y += .02;
    }, ease.inOut);
    this.shake(.5);
    // 4. arremessa no inimigo
    this.cinema(V(0, 5.5, 15), target.chest().add(V(0, 2, 0)));
    sfx('incoming');
    const throwFrom = moon.position.clone();
    const to = target.chest().add(V(0, 1, 0));
    await tween(800, (k, t) => {
      moon.position.lerpVectors(throwFrom, to, k);
      moon.position.y += Math.sin(t * Math.PI) * 3;
      moon.rotation.x += .06;
      caster.arms.forEach(a => { a.pivot.rotation.x = -2.9 + t * 2.2; });
      if (Math.random() < .7) this.smoke.emit({ pos: moon.position.clone(), vel: V(0, .5, 0), color: '#5a5650', size: 1.6, life: 1.4, alpha: .35 });
    }, ease.inQuad);
    moon.visible = false;
    onHit(0);
    this.explode(target.chest(), { scale: 2.6, colors: corrupted ? ['#ff2a2a', '#ff8a6a', '#ffffff', '#5a0000'] : ['#d8d6cc', '#ffffff', '#ffe9a0', '#8a8880'] });
    this.debris(target.feet().setY(.5), 18, { speed: 10, size: .4 });
    this.decals.add(target.feet(), { kind: 'crack', size: 6, life: 8 });
    this.cinema(null);
    // 5. desce de volta
    await tween(600, k => {
      root.position.y = THREE.MathUtils.lerp(home.y + 1.5, home.y, k);
      caster.arms.forEach(a => { a.pivot.rotation.x *= .85; });
    }, ease.outBounce);
    root.position.copy(home);
    caster.castRise = 0;
    dispose(moon);
    this.tint(null, 0, 700);
    await this.darken(false, 600);
    caster.posing = false;
  }


  /* ---------------------------------------------------------------- João */

  /* Miguelagem: puxa a força do adversário para a mão do João. */
  async playMiguel(caster, target, onHit) {
    const gold = caster.char.colors.secondary;
    const stolen = target.char.colors.secondary;
    const arm = caster.punchArm();
    const hi = caster.arms.indexOf(arm);
    caster.posing = true;
    sfx('whoosh');
    await tween(220, k => { arm.pivot.rotation.x = -1.45 * k; }, ease.outQuad);
    sfx('charge');
    let hit = false;
    await tween(950, (k, t) => {
      const hand = caster.hand(hi);
      for (let n = 0; n < 5; n++) {
        const p = target.chest().add(V(rand(-.6, .6), rand(-.9, .9), rand(-.4, .4)));
        this.particles.emit({ pos: p, vel: hand.clone().sub(p).multiplyScalar(2.2), color: stolen, color2: gold, intensity: 2.6, size: rand(.07, .16), life: .45 });
      }
      target.squash(1 - Math.sin(t * Math.PI * 6) * .08 * (1 - t));
      if (!hit && t > .2) {
        hit = true;
        onHit(0);
        this.sparks.burst(target.chest(), 30, { speed: 9, colors: [stolen, '#ffffff'], life: .4, gravity: 4, len: .04 });
        this.flash(gold, .12, 150);
      }
    }, ease.linear);
    target.squash(1);
    const hand = caster.hand(hi);
    this.implode(hand, gold, 1.4, 350);
    this.particles.burst(caster.chest(), 90, { speed: 4, colors: [gold, '#ffffff', stolen], size: .13, life: .8, drag: 2, kind: PT.star, spin: 4 });
    this.shockwave(caster.feet(), gold, 3.5);
    this.popText(caster.side, 'Miguelou! 🤏', 'super');
    await tween(260, k => { arm.pivot.rotation.x = -1.45 * (1 - k); }, ease.inOut);
    caster.posing = false;
  }

  makeRuler(len = 7) {
    const g = new THREE.Group();
    const face = canvasTexture(1024, 128, (c, w, h) => {
      c.fillStyle = '#f6c945'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#1a1406';
      for (let i = 0; i <= 100; i++) {
        const x = 12 + i * (w - 24) / 100;
        const tall = i % 10 === 0 ? 46 : i % 5 === 0 ? 32 : 20;
        c.fillRect(x - 1.5, 0, 3, tall);
        if (i % 10 === 0) { c.font = 'bold 26px sans-serif'; c.textAlign = 'center'; c.fillText(String(i / 10), x, 76); }
      }
      c.font = 'bold 30px monospace'; c.textAlign = 'right';
      c.fillText('Δf = f(x+h) − f(x)', w - 20, 116);
    });
    const plain = new THREE.MeshStandardMaterial({ color: '#d9a92c', metalness: .3, roughness: .4 });
    const printed = new THREE.MeshStandardMaterial({ map: face, metalness: .2, roughness: .35, emissive: '#ffd36a', emissiveIntensity: .12 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(len, .9, .1), [plain, plain, plain, plain, printed, printed]);
    body.castShadow = true;
    g.add(body);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry), new THREE.LineBasicMaterial({ color: hdr('#ffe9a0', 3) }));
    g.add(edge);
    return g;
  }

  /* Diferenças Finitas: régua gigante mede o adversário e desce na cabeça dele. */
  async playFiniteDiff(caster, target, onHit) {
    const gold = '#ffd36a';
    await caster.castStart(gold, { rise: .3, ms: 450 });
    const ruler = this.makeRuler();
    const top = target.headPos().add(V(0, 1.2, 0));
    ruler.position.copy(caster.headPos().add(V(0, 2.2, 0)));
    ruler.scale.setScalar(.01);
    this.scene.add(ruler);
    sfx('summon');
    this.implode(ruler.position, gold, 3, 450);
    const formulas = ['Δf = f(x+h) − f(x)', 'h = 0,001', 'Δ²f(x)', 'erro = O(h²)'].map((txt, i) => {
      const l = labelSprite(txt, i % 2 ? '#ffd36a' : '#ff8a5b', .5);
      l.position.copy(caster.headPos().add(V(Math.cos(i * 1.6) * 2.2, 1 + i * .45, Math.sin(i * 1.6) * 1.2)));
      this.scene.add(l);
      return l;
    });
    await tween(500, (k, t) => { ruler.scale.setScalar(.01 + k * .99); ruler.rotation.z = (1 - k) * Math.PI * 2; }, ease.outBack);
    caster.castEnd();
    // vai até o alvo e mede de cima a baixo
    const from = ruler.position.clone();
    const side = target.side === 0 ? -1 : 1;
    const measure = target.feet().add(V(side * -.2, 1.6, .9));
    sfx('whoosh');
    await tween(450, k => { ruler.position.lerpVectors(from, measure, k); ruler.rotation.z = k * Math.PI / 2; }, ease.inOut);
    this.cinema(target.home.clone().add(V(-side * 3, 2.4, 6)), target.chest());
    const laser = new THREE.Mesh(new THREE.PlaneGeometry(2.4, .05), new THREE.MeshBasicMaterial({ color: hdr('#ff2b2b', 3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    laser.rotation.x = -Math.PI / 2;
    this.scene.add(laser);
    await tween(700, (k, t) => {
      laser.position.copy(target.feet()).add(V(0, 3 * (1 - t) + .1, .1));
      laser.material.opacity = Math.sin(t * Math.PI);
    }, ease.linear);
    dispose(laser);
    this.popText(target.side, 'Δx calculado ✔', 'info');
    // sobe e desce como um martelo
    this.cinema(null);
    const high = top.clone().add(V(0, 5, 0));
    sfx('incoming');
    await tween(380, k => { ruler.position.lerpVectors(measure, high, k); ruler.rotation.z = Math.PI / 2 * (1 - k); }, ease.outCubic);
    formulas.forEach(dispose);
    await wait(120);
    await tween(220, k => { ruler.position.lerpVectors(high, top, k); }, ease.inCubic);
    sfx('slam'); sfx('bigExplosion');
    onHit(0);
    this.impact(target.chest(), 2);
    this.shockwave(target.feet(), gold, 7);
    this.decals.add(target.feet(), { kind: 'crack', size: 5, life: 7 });
    this.debris(target.feet().setY(.4), 12, { speed: 8, size: .3 });
    this.particles.burst(top, 140, { speed: 8, colors: [gold, '#ffffff', '#ff8a5b'], size: .14, life: .8, drag: 2 });
    this.dust(target.feet(), 40, 1.4);
    target.squash(.45);
    await tween(700, (k, t) => {
      ruler.rotation.x = Math.sin(t * 22) * .25 * (1 - t);
      target.squash(.45 + .55 * k);
    }, ease.outQuad);
    await tween(300, k => { ruler.scale.setScalar(1 - k); ruler.position.y += .05; }, ease.inQuad);
    dispose(ruler);
  }

  /* Espada de três lâminas cruzadas, com um tesserato girando em volta. */
  makeSword() {
    const g = new THREE.Group();
    const blade = new THREE.MeshStandardMaterial({ color: '#3a2a7a', metalness: .8, roughness: .2, emissive: '#8f73ff', emissiveIntensity: 1.6 });
    const shape = new THREE.Shape();
    shape.moveTo(-.11, 0); shape.lineTo(-.09, 2.7); shape.lineTo(0, 3.25); shape.lineTo(.09, 2.7); shape.lineTo(.11, 0); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: .03, bevelEnabled: false });
    geo.translate(0, 0, -.015);
    const edges = new THREE.EdgesGeometry(geo);
    const edgeMat = new THREE.LineBasicMaterial({ color: hdr('#5ff0ff', 4) });
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(geo, blade);
      b.rotation.y = i * Math.PI / 3;
      b.position.y = .25;
      const e = new THREE.LineSegments(edges, edgeMat);
      e.rotation.y = i * Math.PI / 3;
      e.position.y = .25;
      g.add(b, e);
    }
    const gold = new THREE.MeshStandardMaterial({ color: '#ffd36a', metalness: 1, roughness: .25, emissive: '#ffb627', emissiveIntensity: .3 });
    const guard = new THREE.Mesh(new THREE.TorusGeometry(.32, .06, 10, 32), gold);
    guard.rotation.x = Math.PI / 2;
    guard.position.y = .22;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .5, 12), new THREE.MeshStandardMaterial({ color: '#141018', roughness: .6 }));
    handle.position.y = -.05;
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(.11), gold);
    pommel.position.y = -.34;
    g.add(guard, handle, pommel);
    const glow = glowSprite('#7b5cff', 2.6, 1.1);
    glow.position.y = 1.9;
    g.add(glow);
    // tesserato: dois cubos de arame girando um dentro do outro
    const tess = new THREE.Group();
    const cubeMat = new THREE.LineBasicMaterial({ color: hdr('#b18cff', 3), transparent: true, opacity: .8 });
    const outer = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.9, .9, .9)), cubeMat);
    const inner = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.45, .45, .45)), cubeMat);
    tess.add(outer, inner);
    tess.position.y = 1.9;
    g.add(tess);
    g.userData.spin = t => {
      outer.rotation.set(t * 1.3, t * .9, 0);
      inner.rotation.set(-t * 2, 0, t * 1.6);
      const s = 1 + Math.sin(t * 4) * .15;
      inner.scale.setScalar(s);
    };
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.userData.size = 1.35;
    return g;
  }

  /* Carro japonês: entra derrapando, para colado no alvo, pisca e explode. */
  async jdmCar(caster, target, onHit, { camera = true } = {}) {
    const dirSign = target.home.x > caster.home.x ? 1 : -1;
    const car = this.makeCar({ jdm: true });
    car.scale.setScalar(1.35);
    const stop = target.feet().add(V(0, 0, 1.6));
    const start = stop.clone().add(V(dirSign * 16, 0, 5));
    car.position.copy(start);
    this.scene.add(car);
    if (camera) this.cinema(stop.clone().add(V(-dirSign * 4, 1.6, 7)), stop.clone().add(V(0, .9, 0)));
    sfx('engine');
    sfx('whoosh');
    const heading = Math.atan2(-(stop.z - start.z), stop.x - start.x);
    await tween(1300, (k, t) => {
      car.position.lerpVectors(start, stop, k);
      // drift: anda de lado, a traseira escorregando
      car.rotation.y = heading + Math.sin(Math.min(1, t * 1.4) * Math.PI) * -.9 * dirSign + (t > .8 ? (t - .8) * 4 * dirSign : 0);
      car.rotation.z = Math.sin(t * 30) * .01;
      for (const z of [-.5, .5]) {
        const rear = V(-1.05 * 1.35, .2, z * 1.35).applyEuler(car.rotation).add(car.position);
        if (Math.random() < .6) this.smoke.emit({ pos: rear, vel: V(rand(-.5, .5), rand(.4, 1), rand(-.5, .5)), color: '#d9d9e0', size: rand(.6, 1.1), life: 1.1, alpha: .32 });
      }
      if (Math.random() < .5) this.sparks.burst(car.position.clone().add(V(0, .1, 0)), 2, { speed: 5, colors: ['#ffd36a', '#ffffff'], life: .25, gravity: 8, len: .03 });
    }, ease.outCubic);
    this.decals.add(stop, { kind: 'scorch', size: 3, life: 8 });
    this.popText(target.side, 'ジョアン!', 'crit');
    // bipa duas vezes antes de explodir
    const blink = glowSprite('#ff2b2b', 5, 3);
    blink.position.copy(car.position).add(V(0, 1.2, 0));
    this.scene.add(blink);
    for (let i = 0; i < 3; i++) {
      blink.visible = true; sfx('denied'); this.lightFlash(blink.position, '#ff2b2b', 40, 180);
      await wait(200);
      blink.visible = false;
      await wait(140);
    }
    dispose(blink);
    sfx('bigExplosion'); sfx('crash');
    onHit(0);
    const at = car.position.clone().add(V(0, .8, 0));
    this.explode(at, { scale: 3, smoke: .35 });
    this.impact(at, 2.5);
    this.flash('#ffb03a', .55, 400);
    this.decals.add(stop, { kind: 'crack', size: 6, life: 9 });
    this.debris(at, 14, { speed: 11, size: .25, material: new THREE.MeshStandardMaterial({ color: '#f1f1f4', metalness: .6, roughness: .3 }) });
    this.debris(at, 8, { speed: 9, size: .22, material: new THREE.MeshStandardMaterial({ color: '#0d0d10', metalness: .5, roughness: .3 }) });
    if (camera) this.cinema(null);
    const flyFrom = car.position.clone();
    await tween(1000, (k, t) => {
      car.position.set(flyFrom.x - dirSign * k * 3, flyFrom.y + Math.sin(t * Math.PI) * 7, flyFrom.z - k * 8);
      car.rotation.x += .18; car.rotation.z += .12;
      car.scale.setScalar(1.35 * (1 - t * .7));
      if (Math.random() < .3) this.smoke.emit({ pos: car.position.clone(), vel: V(0, 1, 0), color: '#3a3434', size: 1.1, life: .9, alpha: .3 });
    }, ease.outQuad);
    dispose(car);
  }

  /* Espada Tridimensional: distorce tempo e espaço, corta e chama o carro japonês. */
  async playDimensionSword(caster, target, onHit) {
    const violet = '#7b5cff';
    const cine = this.cine.uniforms;
    if (caster.posing) await caster.castEnd(); // desce da carga do golpe supremo
    const arm = caster.punchArm();
    const hi = caster.arms.indexOf(arm);
    caster.posing = true;
    this.darken(true, 500);
    this.tint('#120830', .32, 500);
    // 1. a espada se materializa na mão
    const sword = this.makeSword();
    this.scene.add(sword);
    const side = caster.side === 0 ? 1 : -1;
    this.cinema(caster.home.clone().add(V(side * 2.4, 2.6, 5)), caster.chest().add(V(0, 1.2, 0)));
    sfx('charge');
    const hold = t => {
      sword.position.copy(caster.hand(hi));
      sword.rotation.set(0, 0, -side * .15);
      sword.userData.spin(t * 3);
    };
    await tween(250, k => { arm.pivot.rotation.x = -2.9 * k; }, ease.outQuad);
    await tween(900, (k, t) => {
      hold(t);
      sword.scale.setScalar(Math.max(.01, k) * sword.userData.size);
      for (let n = 0; n < 3; n++) {
        const off = V(rand(-1, 1), rand(-.5, 2), rand(-1, 1)).normalize().multiplyScalar(rand(1.2, 2.4));
        const at = sword.position.clone().add(V(0, 1.6, 0));
        this.particles.emit({ pos: at.clone().add(off), vel: off.clone().multiplyScalar(-2.6), color: '#ffffff', color2: violet, intensity: 2.6, size: rand(.06, .14), life: .4 });
      }
    }, ease.outBack);
    this.implode(sword.position.clone().add(V(0, 1.6, 0)), violet, 2.5, 400);
    this.popText(caster.side, 'Espada Tridimensional!', 'crit');
    // 2. o tempo para e o espaço entorta
    const ts = getTimeScale();
    const grid = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshBasicMaterial({ color: hdr(violet, 2), wireframe: true, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false }));
    grid.position.copy(target.chest());
    this.scene.add(grid);
    this.cinema(V(0, 3.4, 11), target.chest());
    sfx('rumble'); sfx('siren');
    this.popText(target.side, 'O tempo parou…', 'warn');
    const center = target.chest().project(this.camera);
    await tween(1100, (k, t) => {
      hold(t + 1);
      grid.scale.setScalar(9 - k * 7.5);
      grid.rotation.y += .02; grid.rotation.x += .01;
      grid.material.opacity = .15 + k * .5;
      cine.uCenter.value.set(center.x * .5 + .5, center.y * .5 + .5);
      cine.uAberration.value = .004 + .008 * Math.sin(t * Math.PI);
      cine.uZoomBlur.value = .022 * Math.sin(t * Math.PI);
      // o alvo entorta como se o espaço em volta dele dobrasse
      target.body.rotation.z = Math.sin(t * 9) * .18;
      target.squash(1 + Math.sin(t * 13) * .22);
    }, ease.inOut);
    setTimeScale(ts * .3);
    // 3. teleporte e corte
    const home = caster.home.clone();
    const behind = target.home.clone().add(V(side * -1.6, 0, .8));
    this.particles.burst(caster.chest(), 120, { speed: 6, colors: [violet, '#ffffff', '#5ff0ff'], size: .13, life: .5, drag: 3 });
    sfx('whoosh');
    caster.root.position.copy(behind);
    caster.root.rotation.y = caster.facing;
    this.particles.burst(caster.chest(), 120, { speed: 6, colors: [violet, '#ffffff', '#5ff0ff'], size: .13, life: .5, drag: 3 });
    const slash = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.15, 48, 1, 0, Math.PI), new THREE.MeshBasicMaterial({ color: hdr('#e8e0ff', 2.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    slash.position.copy(target.chest());
    slash.rotation.z = -side * .8;
    this.scene.add(slash);
    await tween(260, (k, t) => {
      hold(t);
      arm.pivot.rotation.x = -2.9 + k * 3.4;
      sword.rotation.x = k * 2.4;
      slash.material.opacity = Math.sin(t * Math.PI);
      slash.scale.setScalar(.6 + k * .8);
    }, ease.outCubic);
    sfx('shatter'); sfx('crit');
    onHit(0);
    target.body.rotation.z = 0;
    target.squash(1);
    this.impact(target.chest(), 2.2);
    this.flash('#e8e0ff', .3, 200);
    this.sparks.burst(target.chest(), 60, { speed: 14, colors: ['#ffffff', violet, '#5ff0ff'], life: .5, gravity: 4, len: .05 });
    // uma fenda no espaço fica aberta por um instante
    const rift = new THREE.Mesh(new THREE.PlaneGeometry(.06, 4.2), new THREE.MeshBasicMaterial({ color: hdr('#e8e0ff', 2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    rift.position.copy(target.chest());
    rift.rotation.z = -side * .8;
    this.scene.add(rift);
    await tween(500, (k, t) => {
      slash.material.opacity = 1 - k;
      rift.scale.x = 1 + Math.sin(t * Math.PI) * 2.5;
      rift.material.opacity = 1 - k * .7;
    }, ease.outQuad);
    setTimeScale(ts);
    dispose(slash); dispose(grid);
    this.shockwave(target.feet(), violet, 8, 700, 2.4);
    // 4. volta pra casa e a espada some
    this.particles.burst(caster.chest(), 80, { speed: 5, colors: [violet, '#ffffff'], size: .12, life: .5, drag: 3 });
    caster.root.position.copy(home);
    caster.root.rotation.y = caster.facing;
    await tween(350, (k, t) => {
      hold(t);
      sword.scale.setScalar((1 - k) * sword.userData.size);
      rift.material.opacity = .3 * (1 - k);
      arm.pivot.rotation.x = .5 * (1 - k);
    }, ease.inQuad);
    dispose(sword); dispose(rift);
    this.tint(null, 0, 500);
    this.darken(false, 500);
    caster.posing = false;
    // 5. o carro japonês
    await wait(150);
    await this.jdmCar(caster, target, () => onHit(1));
  }





  /* ---------------------------------------------------------------- Alex Lei */

  /* Enxame de Drones: três drones kamikaze em curva até o alvo. */
  async playDroneSwarm(caster, target, onHit, hits) {
    const orange = caster.char.colors.secondary;
    await caster.castStart(orange, { rise: .1, ms: 300 });
    caster.castEnd();
    sfx('engine');
    const drones = Array.from({ length: hits }, (_, i) => {
      const d = makeDrone(orange);
      d.scale.setScalar(1.3);
      d.position.copy(caster.headPos()).add(V(rand(-.4, .4), .8, 0));
      this.scene.add(d);
      return d;
    });
    await Promise.all(drones.map((d, i) => wait(i * 220).then(async () => {
      const from = d.position.clone();
      const to = target.chest().add(V(rand(-.3, .3), rand(-.2, .4), .3));
      const ctrl = from.clone().lerp(to, .5).add(V(0, 2 + i * .6, (i - 1) * 2.2));
      const curve = new THREE.QuadraticBezierCurve3(from, ctrl, to);
      sfx('whoosh');
      await tween(650, (k, t) => {
        d.position.copy(curve.getPoint(k));
        const ahead = curve.getPoint(Math.min(1, k + .05));
        d.lookAt(ahead);
        d.userData.spin(t * 10);
        this.particles.emit({ pos: d.position.clone(), vel: V(0, .3, 0), color: '#ffffff', color2: orange, intensity: 1.6, size: .1, life: .25 });
      }, ease.inQuad);
      sfx('explosion');
      onHit(i);
      this.explode(to, { scale: .7, colors: [orange, '#ffd23a', '#ffffff', '#ff2b2b'], smoke: .2 });
      this.sparks.burst(to, 30, { speed: 10, colors: ['#ffffff', orange], life: .4, gravity: 8, len: .04 });
      d.removeFromParent();
    })));
  }

  /* O robô de combate da foto: cunha preta, tambor vermelho e dentes de tubarão. */
  makeCombatBot() {
    const g = new THREE.Group();
    const black = new THREE.MeshStandardMaterial({ color: '#141418', metalness: .5, roughness: .45 });
    const red = new THREE.MeshStandardMaterial({ color: '#d61a1a', metalness: .3, roughness: .35, emissive: '#4a0000', emissiveIntensity: .4 });
    const steel = new THREE.MeshStandardMaterial({ color: '#c9d1da', metalness: 1, roughness: .2 });
    const shape = new THREE.Shape();
    shape.moveTo(-1, 0); shape.lineTo(1, 0); shape.lineTo(1.1, .25); shape.lineTo(.6, .55); shape.lineTo(-1, .55); shape.closePath();
    const chassis = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 1.3, bevelEnabled: true, bevelSize: .04, bevelThickness: .04, bevelSegments: 2 }), black);
    chassis.geometry.translate(0, 0, -.65);
    chassis.castShadow = true;
    g.add(chassis);
    // dentes de tubarão e a bandeira do Brasil nas laterais
    const teeth = canvasTexture(256, 64, (c, w, h) => {
      c.fillStyle = '#141418'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#ffffff';
      for (let x = 0; x < w; x += 22) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 11, 30); c.lineTo(x + 22, 0); c.fill(); }
      c.fillStyle = '#c8102e'; c.fillRect(0, 44, w, 8);
    });
    for (const z of [-.69, .69]) {
      const side = new THREE.Mesh(new THREE.PlaneGeometry(2, .5), new THREE.MeshStandardMaterial({ map: teeth, roughness: .5 }));
      side.position.set(0, .27, z);
      if (z < 0) side.rotation.y = Math.PI;
      g.add(side);
    }
    const flag = canvasTexture(96, 64, (c, w, h) => {
      c.fillStyle = '#009c3b'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#ffdf00'; c.beginPath(); c.moveTo(w / 2, 6); c.lineTo(w - 8, h / 2); c.lineTo(w / 2, h - 6); c.lineTo(8, h / 2); c.fill();
      c.fillStyle = '#002776'; c.beginPath(); c.arc(w / 2, h / 2, 14, 0, Math.PI * 2); c.fill();
    });
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(.4, .27), new THREE.MeshStandardMaterial({ map: flag }));
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(-.5, .565, .3);
    g.add(fl);
    // tambor giratório na frente
    const drum = new THREE.Group();
    drum.position.set(1.05, .32, 0);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.26, .26, 1, 20), red);
    barrel.rotation.x = Math.PI / 2;
    drum.add(barrel);
    for (const z of [-.55, .55]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .1, 16), steel);
      cap.rotation.x = Math.PI / 2;
      cap.position.z = z;
      drum.add(cap);
    }
    for (let i = 0; i < 2; i++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(.12, .12, .9), steel);
      tooth.position.set(Math.cos(i * Math.PI) * .28, Math.sin(i * Math.PI) * .28, 0);
      drum.add(tooth);
    }
    g.add(drum);
    g.userData.drum = drum;
    const eye = glowSprite('#ff5a1f', .5, 2);
    eye.position.set(.7, .5, 0);
    g.add(eye);
    return g;
  }

  async playCombatBot(caster, target, onHit) {
    const orange = caster.char.colors.secondary;
    const dir = target.home.x > caster.home.x ? 1 : -1;
    const bot = this.makeCombatBot();
    bot.scale.setScalar(1.2);
    bot.rotation.y = dir > 0 ? 0 : Math.PI;
    const start = caster.home.clone().add(V(dir * 1.4, 0, 1.4));
    bot.position.copy(start).add(V(0, 8, 0));
    this.scene.add(bot);
    this.popText(caster.side, 'Liga o tambor!', 'info');
    sfx('whoosh');
    await tween(380, k => { bot.position.y = 8 * (1 - k); }, ease.inCubic);
    sfx('slam');
    this.dust(start, 24, .8);
    this.shockwave(start, orange, 3);
    // o tambor acelera até virar um borrão
    sfx('engine');
    await tween(700, (k, t) => {
      bot.userData.drum.rotation.z -= .1 + k * 1.2;
      bot.position.y = Math.abs(Math.sin(t * 60)) * .03 * k;
      if (Math.random() < k) this.sparks.burst(bot.position.clone().add(V(dir * 1.3, .3, rand(-.4, .4))), 3, { speed: 6, colors: ['#ffd23a', '#ffffff'], life: .3, gravity: 9, len: .03 });
    }, ease.inQuad);
    // arranca até o alvo
    this.cinema(target.home.clone().add(V(-dir * 3.4, 1.2, 4.5)), target.feet().add(V(0, .8, 0)));
    const end = target.home.clone().add(V(-dir * 1.6, 0, .2));
    const from = bot.position.clone().setY(0);
    sfx('engine');
    await tween(420, (k, t) => {
      bot.position.lerpVectors(from, end, k);
      bot.userData.drum.rotation.z -= 1.3;
      this.sparks.burst(bot.position.clone().add(V(-dir * 1, .05, rand(-.5, .5))), 2, { speed: 5, colors: ['#ffd23a', orange], life: .3, gravity: 6, len: .04 });
      this.smoke.emit({ pos: bot.position.clone().add(V(-dir * 1.2, .2, 0)), vel: V(-dir, .5, 0), color: '#555', size: .5, life: .6, alpha: .25 });
    }, ease.inQuad);
    sfx('crash'); sfx('crit');
    onHit(0);
    const hitAt = target.chest().add(V(-dir * .3, -.5, 0));
    this.impact(hitAt, 2);
    this.sparks.burst(hitAt, 90, { speed: 16, colors: ['#ffffff', '#ffd23a', orange], life: .6, gravity: 10, len: .06, up: 1 });
    this.flash('#ffd23a', .3, 200);
    this.comicText('KRAAANG!', target.headPos().add(V(0, 1.4, .4)), '#ffd23a', 3.4);
    // o alvo voa girando e cai de volta
    const base = target.root.position.clone();
    await tween(800, (k, t) => {
      target.root.position.y = base.y + Math.sin(t * Math.PI) * 3;
      target.body.rotation.z = dir * t * Math.PI * 2;
      bot.userData.drum.rotation.z -= .8 * (1 - t);
    }, ease.linear);
    target.root.position.copy(base);
    target.body.rotation.z = 0;
    this.dust(target.feet(), 30, 1);
    this.cinema(null);
    // ré e some
    const back = bot.position.clone();
    await tween(500, k => {
      bot.position.lerpVectors(back, start, k);
      bot.scale.setScalar(1.2 * (1 - k * .9));
    }, ease.inQuad);
    dispose(bot);
  }

  makeTurret() {
    const g = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: '#2a2d33', metalness: .7, roughness: .3 });
    const orange = new THREE.MeshStandardMaterial({ color: '#ff5a1f', metalness: .4, roughness: .35, emissive: '#5a1a00', emissiveIntensity: .4 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.55, .7, .5, 12), dark);
    base.position.y = .25;
    g.add(base);
    const head = new THREE.Group();
    head.position.y = .85;
    g.add(head);
    head.add(new THREE.Mesh(new THREE.BoxGeometry(.7, .45, .6), orange));
    for (const z of [-.42, .42]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(.8, .35, .3), dark);
      pod.position.set(.1, 0, z);
      head.add(pod);
      for (const y of [-.08, .08]) {
        const hole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .05, 8), new THREE.MeshBasicMaterial({ color: '#000' }));
        hole.rotation.z = Math.PI / 2;
        hole.position.set(.51, y, z);
        head.add(hole);
      }
    }
    const lens = glowSprite('#ff2b2b', .5, 2.4);
    lens.position.set(.38, .1, 0);
    head.add(lens);
    g.userData.head = head;
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  /* Torreta de Mísseis: brota do chão, mira e solta os mísseis em arco. */
  async playMissileTurret(caster, target, onHit, hits) {
    const dir = target.home.x > caster.home.x ? 1 : -1;
    const turret = this.makeTurret();
    const spot = caster.home.clone().add(V(dir * 1.2, 0, -1.3));
    turret.position.copy(spot).setY(-1.6);
    turret.rotation.y = dir > 0 ? 0 : Math.PI;
    this.scene.add(turret);
    sfx('rumble');
    await tween(450, k => { turret.position.y = -1.6 + 1.6 * k; this.dust(spot, 1, .5); }, ease.outBack);
    // mira
    const head = turret.userData.head;
    const aim = target.chest().sub(spot.clone().add(V(0, .85, 0)));
    const yaw = Math.atan2(-aim.z, Math.abs(aim.x)) * dir;
    sfx('charge');
    await tween(350, k => { head.rotation.y = yaw * k; head.rotation.z = .25 * k; }, ease.outQuad);
    const missileMat = new THREE.MeshStandardMaterial({ color: '#e8edf2', metalness: .6, roughness: .3 });
    const tipMat = new THREE.MeshStandardMaterial({ color: '#ff2b2b', roughness: .4 });
    const flights = [];
    for (let i = 0; i < hits; i++) {
      const m = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .55, 10), missileMat);
      body.rotation.z = Math.PI / 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(.07, .18, 10), tipMat);
      tip.rotation.z = -Math.PI / 2;
      tip.position.x = .36;
      m.add(body, tip, glowSprite('#ffb03a', .6, 2.2));
      m.children.at(-1).position.x = -.32;
      const from = head.getWorldPosition(V()).add(V(dir * .5, (i % 2 ? .08 : -.08), i % 2 ? .42 : -.42));
      const to = target.chest().add(V(rand(-.4, .4), rand(-.5, .5), rand(-.3, .3)));
      const ctrl = from.clone().lerp(to, .5).add(V(0, rand(2.5, 4), rand(-2, 2)));
      const curve = new THREE.QuadraticBezierCurve3(from, ctrl, to);
      m.position.copy(from);
      this.scene.add(m);
      sfx('whoosh');
      head.position.x = -.12 * dir;
      tween(120, k => { head.position.x = -.12 * dir * (1 - k); });
      this.particles.burst(from, 20, { speed: 3, colors: ['#ffb03a', '#ffffff'], size: .1, life: .3, drag: 3 });
      flights.push(tween(700, (k, t) => {
        m.position.copy(curve.getPoint(k));
        const ahead = curve.getPoint(Math.min(1, k + .03));
        m.lookAt(ahead);
        m.rotateY(-Math.PI / 2);
        this.smoke.emit({ pos: m.position.clone(), vel: V(0, .3, 0), color: '#cfcfd6', size: .35, life: .7, alpha: .3 });
        this.particles.emit({ pos: m.position.clone(), color: '#ffd27a', color2: '#ff5a1f', intensity: 2, size: .25, life: .15 });
      }, ease.inQuad).then(() => {
        sfx('explosion');
        onHit(i);
        this.explode(to, { scale: .8, smoke: .25 });
        m.removeFromParent();
      }));
      await wait(200);
    }
    await Promise.all(flights);
    missileMat.dispose(); tipMat.dispose();
    await tween(400, k => { turret.position.y = -1.6 * k; }, ease.inQuad);
    dispose(turret);
  }

  /* PHOENIX MECHA: as peças voam, montam o robô gigante e ele ataca duas vezes. */
  async playPhoenixMecha(caster, target, onHit) {
    if (caster.posing) await caster.castEnd();
    const orange = '#ff5a1f';
    const dir = target.home.x > caster.home.x ? 1 : -1;
    const steel = new THREE.MeshStandardMaterial({ color: '#c9d1da', metalness: .9, roughness: .25 });
    const dark = new THREE.MeshStandardMaterial({ color: '#23262d', metalness: .7, roughness: .35 });
    const paint = new THREE.MeshStandardMaterial({ color: orange, metalness: .5, roughness: .3, emissive: '#5a1a00', emissiveIntensity: .5 });
    const glow = new THREE.MeshBasicMaterial({ color: hdr('#ffb03a', 3) });
    const mecha = new THREE.Group();
    // atrás e ao lado do Alex, virado 3/4 para a câmera
    const S = 1.8; // gigante: umas três vezes a altura do Alex
    const at = caster.home.clone().add(V(-dir * .6, 0, -5));
    mecha.position.copy(at);
    mecha.scale.setScalar(S);
    mecha.rotation.y = dir > 0 ? -.45 : Math.PI + .45;
    this.scene.add(mecha);
    const parts = [];
    const part = (geo, mat, x, y, z, parent = mecha) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.userData.slot = V(x, y, z);
      m.position.set(x + rand(-8, 8), y + rand(6, 12), z + rand(-6, 2));
      m.rotation.set(rand(0, 6), rand(0, 6), 0);
      parent.add(m);
      parts.push(m);
      return m;
    };
    const RB = (w, h, d) => new RoundedBoxGeometry(w, h, d, 2, .08);
    for (const s of [-1, 1]) {
      part(RB(.8, 2, .9), dark, 0, 1, s * .7);
      part(RB(1, .4, 1.2), paint, .1, .2, s * .7);
    }
    part(RB(1.6, .6, 2.2), dark, 0, 2.3, 0);
    part(RB(1.8, 1.9, 2.6), steel, 0, 3.5, 0);
    const core = part(new THREE.SphereGeometry(.38, 20, 14), glow, .92, 3.6, 0);
    for (const s of [-1, 1]) part(new THREE.SphereGeometry(.6, 16, 12), paint, 0, 4.3, s * 1.65);
    const armL = part(RB(.6, 1.9, .6), dark, 0, 3.3, -1.7);
    const armR = part(RB(.6, 1.9, .6), dark, 0, 3.3, 1.7);
    const fist = part(RB(.8, .8, .8), paint, .3, 2.1, 1.7);
    part(RB(.75, .5, .75), paint, .3, 2.1, -1.7);
    part(RB(1, .9, 1), steel, 0, 4.9, 0);
    const visor = part(RB(.12, .25, .8), glow, .52, 4.95, 0);
    // asas de fênix (aparecem depois de montado)
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0); wingShape.quadraticCurveTo(1.5, 2.6, 4.2, 3.4); wingShape.lineTo(3.4, 2.4); wingShape.lineTo(4.4, 2); wingShape.lineTo(3.2, 1.3); wingShape.lineTo(3.9, .6);
    wingShape.quadraticCurveTo(2, .2, 0, -.6);
    const wingTex = canvasTexture(128, 128, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#ffd23a'); g.addColorStop(.5, '#ff5a1f'); g.addColorStop(1, '#ff1a1a');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
    const wingMat = new THREE.MeshBasicMaterial({ map: wingTex, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const wings = [-1, 1].map(s => {
      const w = new THREE.Mesh(new THREE.ShapeGeometry(wingShape, 12), wingMat);
      w.position.set(-.9, 3.8, s * .4);
      w.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
      w.scale.set(0, 0, 0);
      mecha.add(w);
      return w;
    });
    this.darken(true, 500);
    this.cinema(at.clone().add(V(dir * 6, 5, 21)), at.clone().add(V(dir * 2, 5, 0)));
    sfx('rumble'); sfx('charge');
    const starts = parts.map(p => ({ pos: p.position.clone(), rot: p.rotation.clone() }));
    await tween(1500, (k, t) => {
      parts.forEach((p, i) => {
        const d = (i / parts.length) * .5;
        const q = Math.min(1, Math.max(0, (t - d) / .5));
        const e = ease.outBack(q);
        p.position.lerpVectors(starts[i].pos, p.userData.slot, e);
        p.rotation.set(starts[i].rot.x * (1 - q), starts[i].rot.y * (1 - q), 0);
        if (q >= 1 && !p.userData.locked) {
          p.userData.locked = true;
          sfx('punch');
          this.sparks.burst(p.getWorldPosition(V()), 14, { speed: 6, colors: ['#ffd23a', '#ffffff'], life: .3, gravity: 6, len: .03 });
        }
      });
    }, ease.linear);
    this.comicText('PHOENIX MECHA ONLINE', at.clone().add(V(0, 11, 1)), '#ff5a1f', 8);
    sfx('siren');
    await tween(600, (k, t) => {
      wings.forEach(w => w.scale.setScalar(k));
      for (let n = 0; n < 6; n++) this.particles.emit({ pos: mecha.localToWorld(V(-1, rand(3, 7), rand(-4, 4))), vel: V(0, rand(1, 3), 0), color: '#ffd27a', color2: '#ff1a1a', intensity: 2.4, size: rand(.25, .55), life: .7 });
    }, ease.outBack);
    // 1. soco-foguete
    this.cinema(V((at.x + target.home.x) / 2, 3.2, 11), target.chest().add(V(0, 1, 0)));
    const fistFrom = fist.getWorldPosition(V());
    mecha.remove(fist);
    this.scene.add(fist);
    fist.position.copy(fistFrom);
    fist.rotation.set(0, 0, 0);
    fist.scale.setScalar(S);
    sfx('incoming');
    const to = target.chest();
    await tween(520, () => {
      fist.position.lerp(to, .16);
      for (let n = 0; n < 3; n++) this.particles.emit({ pos: fist.position.clone(), vel: V(-dir * 4, rand(-.5, .5), rand(-.5, .5)), color: '#ffd27a', color2: orange, intensity: 2.4, size: rand(.2, .4), life: .3 });
    }, ease.linear);
    sfx('crash'); sfx('crit');
    onHit(0);
    this.explode(to, { scale: 1.3, colors: [orange, '#ffd23a', '#ffffff', '#ff1a1a'], smoke: .2 });
    this.comicText('ROCKET PUNCH!', target.headPos().add(V(0, 1.5, .4)), '#ffd23a', 3.6);
    fist.visible = false;
    // 2. canhão do peito
    this.cinema(at.clone().add(V(dir * 6, 6, 18)), at.clone().add(V(dir * 1.5, 6, 0)));
    sfx('charge');
    await tween(800, (k, t) => {
      core.scale.setScalar(1 + k * 1.2 + Math.sin(t * 40) * .1);
      const c = core.getWorldPosition(V());
      for (let n = 0; n < 4; n++) {
        const off = V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(1.2, 2.4));
        this.particles.emit({ pos: c.clone().add(off), vel: off.clone().multiplyScalar(-3), color: '#ffffff', color2: orange, intensity: 2.6, size: rand(.08, .16), life: .3 });
      }
    }, ease.inQuad);
    this.cinema(null);
    const from = core.getWorldPosition(V());
    const beamDir = to.clone().sub(from);
    const len = beamDir.length();
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, 1, 20, 1, true), new THREE.MeshBasicMaterial({ color: hdr('#ff9a3a', 1.3), transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.quaternion.setFromUnitVectors(V(0, 1, 0), beamDir.clone().normalize());
    this.scene.add(beam);
    sfx('thunder'); sfx('sonic');
    let fired = false;
    await tween(900, (k, t) => {
      const reach = Math.min(1, t * 5) * len;
      beam.scale.set(1 + Math.sin(t * 60) * .15, reach, 1 + Math.sin(t * 60) * .15);
      beam.position.copy(from).addScaledVector(beamDir.clone().normalize(), reach / 2);
      if (!fired && t > .25) {
        fired = true;
        onHit(1);
        this.shake(.6);
        this.flash('#ffd27a', .2, 250);
        this.shockwave(target.feet(), orange, 9, 800, 2.4);
      }
      if (fired) { this.sparks.burst(to, 5, { speed: 12, colors: ['#ffffff', orange], life: .4, gravity: 5, len: .05 }); this.shake(.3); }
    }, ease.linear);
    if (!fired) onHit(1);
    this.explode(to, { scale: 1.4, colors: [orange, '#ffd23a', '#ffffff', '#ff1a1a'], smoke: .3 });
    this.decals.add(target.feet(), { kind: 'scorch', size: 5, life: 8 });
    await tween(250, k => { beam.scale.x = beam.scale.z = 1 - k; });
    dispose(beam);
    // desmonta: as peças caem e somem
    await tween(700, k => {
      mecha.scale.setScalar(S * (1 - k * .95));
      mecha.position.y = at.y + k * 2;
      wings.forEach(w => w.scale.setScalar(1 - k));
    }, ease.inQuad);
    this.particles.burst(at.clone().add(V(0, 5, 0)), 160, { speed: 9, colors: ['#ffd23a', orange, '#ffffff'], size: .18, life: .9, drag: 2 });
    mecha.removeFromParent();
    fist.removeFromParent();
    [steel, dark, paint, glow, wingMat].forEach(m => m.dispose());
    parts.forEach(p => p.geometry.dispose());
    wings.forEach(w => w.geometry.dispose());
    await this.darken(false, 500);
  }

  /* ---------------------------------------------------------------- EconoGui */

  makeTrident() {
    const g = new THREE.Group();
    const gold = new THREE.MeshStandardMaterial({ color: '#ffd36a', metalness: 1, roughness: .2, emissive: '#7a5200', emissiveIntensity: .4 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, 2.4, 10), gold);
    shaft.position.y = .6;
    g.add(shaft);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(.62, .07, .07), gold);
    bar.position.y = 1.8;
    g.add(bar);
    for (const x of [-.28, 0, .28]) {
      const prong = new THREE.Mesh(new THREE.ConeGeometry(.07, x ? .55 : .7, 8), gold);
      prong.position.set(x, x ? 2.1 : 2.17, 0);
      g.add(prong);
    }
    const glow = glowSprite('#2f8cff', 2.2, .9);
    glow.position.y = 1.9;
    g.add(glow);
    return g;
  }

  /* A Maré Vai Subir: tridente dos Tritons e uma onda que atropela o alvo. */
  async playTritonWave(caster, target, onHit) {
    const blue = '#2f8cff';
    const dir = target.home.x > caster.home.x ? 1 : -1;
    const arm = caster.punchArm();
    const hi = caster.arms.indexOf(arm);
    caster.posing = true;
    const trident = this.makeTrident();
    trident.scale.setScalar(.01);
    this.scene.add(trident);
    sfx('water'); sfx('charge');
    await tween(600, (k, t) => {
      arm.pivot.rotation.x = -2.8 * k;
      trident.position.copy(caster.hand(hi)).add(V(0, -.6, 0));
      trident.scale.setScalar(Math.max(.01, k));
      for (let n = 0; n < 3; n++) {
        const a = t * 20 + n * 2.1, r = 1.2 * (1 - t) + .3;
        this.particles.emit({ pos: caster.feet().add(V(Math.cos(a) * r, t * 2.6, Math.sin(a) * r)), vel: V(0, 2, 0), color: '#bdf2ff', color2: blue, intensity: 2.2, size: rand(.08, .15), life: .5 });
      }
    }, ease.outBack);
    this.popText(caster.side, 'TRITONS!', 'crit');
    // bate o tridente no chão: a onda nasce aos pés dele
    await tween(180, k => {
      arm.pivot.rotation.x = -2.8 + 1.6 * k;
      trident.position.copy(caster.hand(hi)).add(V(0, -.6 - k * .6, 0));
    }, ease.inCubic);
    sfx('wave'); sfx('slam');
    this.shockwave(caster.feet(), blue, 4);
    // crista da onda: um arco de água que rola na direção do alvo
    const wave = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, .42, 14, 40, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#1e7fd6', emissive: '#0a3f7a', emissiveIntensity: .6, transparent: true, opacity: .8, roughness: .1, metalness: .2 }),
    );
    wave.rotation.y = dir > 0 ? 0 : Math.PI;
    const from = caster.feet().add(V(dir * 1, .2, .2));
    const to = target.feet().add(V(dir * .6, .2, .2));
    this.scene.add(wave);
    let hit = false;
    await tween(750, (k, t) => {
      wave.position.lerpVectors(from, to, k);
      wave.scale.set(.7 + t * .5, .5 + Math.sin(t * Math.PI) * 1.1, 2.6);
      wave.material.opacity = .85 * (t < .85 ? 1 : (1 - t) / .15);
      for (let n = 0; n < 6; n++) this.particles.emit({ pos: wave.position.clone().add(V(rand(-.4, .4), rand(.6, 2.4), rand(-1.4, 1.4))), vel: V(dir * rand(2, 5), rand(1, 3), 0), color: '#ffffff', color2: '#bdf2ff', intensity: 1.8, size: rand(.08, .18), life: .5, gravity: 4 });
      if (!hit && t > .6) {
        hit = true;
        onHit(0);
        this.impact(target.chest(), 1.4);
        this.particles.burst(target.chest(), 120, { speed: 7, colors: ['#ffffff', '#bdf2ff', blue], size: .13, life: .8, drag: 2, gravity: 6 });
        this.flash('#bdf2ff', .25, 200);
      }
    }, ease.inQuad);
    if (!hit) onHit(0);
    dispose(wave);
    this.shockwave(target.feet(), blue, 5);
    await tween(300, k => { trident.scale.setScalar(1 - k); arm.pivot.rotation.x = -1.2 * (1 - k); }, ease.inQuad);
    dispose(trident);
    caster.posing = false;
  }

  /* A Vitória Depende: pensa, joga a moeda… e o resultado decide o resto. */
  async playItDepends(caster, target, onHit, outcome) {
    const gold = '#ffd36a';
    const arm = caster.arms[0];
    caster.posing = true;
    // pose de quem está pensando: mão no queixo
    await tween(350, k => { arm.pivot.rotation.x = -2 * k; arm.pivot.rotation.z = arm.s * (.14 - .9 * k); }, ease.outQuad);
    this.cinema(caster.home.clone().add(V((caster.side ? -1 : 1) * 2.2, 2.4, 4.6)), caster.headPos().add(V(0, .6, 0)));
    const words = ['custo × benefício', 'ceteris paribus', 'oferta', 'demanda', 'Δ PIB', 'depende…'];
    const labels = words.map((w, i) => {
      const l = labelSprite(w, i % 2 ? '#ffd36a' : '#5ff0ff', .42);
      const a = (i / words.length) * Math.PI * 2;
      l.position.copy(caster.headPos()).add(V(Math.cos(a) * 1.7, .8 + Math.sin(a) * .7, .3));
      l.material.opacity = 0;
      this.scene.add(l);
      return l;
    });
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, .06, 32), new THREE.MeshStandardMaterial({ color: gold, metalness: 1, roughness: .25, emissive: '#7a5200', emissiveIntensity: .4 }));
    coin.rotation.x = Math.PI / 2;
    this.scene.add(coin);
    sfx('charge');
    await tween(1500, (k, t) => {
      labels.forEach((l, i) => { l.material.opacity = Math.min(1, Math.max(0, t * 3 - i * .3)); l.position.y += Math.sin(t * 8 + i) * .003; });
      coin.position.copy(caster.headPos()).add(V(0, 1 + Math.sin(t * Math.PI) * 1.8, .4));
      coin.rotation.x += .45;
      caster.head.rotation.z = Math.sin(t * 6) * .12;
    }, ease.linear);
    labels.forEach(dispose);
    caster.head.rotation.z = 0;
    this.cinema(null);
    const label = { kill: 'COMPENSA!', big: 'COMPENSA!', heal: 'INVESTIR EM SAÚDE', self: 'PREJUÍZO', nothing: 'DEPENDE…' }[outcome] || 'DEPENDE…';
    this.comicText(label, caster.headPos().add(V(0, 1.6, .4)), outcome === 'nothing' ? '#ffffff' : outcome === 'self' ? '#ff5d5d' : gold, 3.4);
    if (outcome === 'kill' || outcome === 'big') {
      // a moeda vira um meteoro de ouro
      const end = target.chest();
      const start = coin.position.clone();
      sfx('incoming');
      const scale = outcome === 'kill' ? 8 : 4.5;
      await tween(650, (k, t) => {
        coin.position.lerpVectors(start, end, k);
        coin.position.y += Math.sin(t * Math.PI) * 3;
        coin.scale.setScalar(1 + k * scale);
        coin.rotation.x += .5;
        this.particles.emit({ pos: coin.position.clone(), vel: V(0, 1, 0), color: gold, color2: '#ffffff', intensity: 2.4, size: rand(.2, .4), life: .4 });
      }, ease.inQuad);
      onHit(0);
      this.explode(end, { scale: outcome === 'kill' ? 2.4 : 1.4, colors: [gold, '#fff3c4', '#ffffff', '#ffb627'], smoke: .3 });
      this.billBurst(end, outcome === 'kill' ? 50 : 25);
      if (outcome === 'kill') {
        this.flash(gold, .6, 500);
        this.comicText('HIT KILL', end.clone().add(V(0, 2, .5)), '#ff2b2b', 4.6);
        this.decals.add(target.feet(), { kind: 'crack', size: 5, life: 8 });
      }
    } else if (outcome === 'self') {
      // a moeda cai na cabeça dele
      const start = coin.position.clone();
      await tween(380, k => coin.position.lerpVectors(start, caster.headPos().add(V(0, .4, 0)), k), ease.inCubic);
      sfx('punch');
      onHit(0);
      this.particles.emit({ pos: caster.headPos().add(V(0, .4, 0)), color: '#ffffff', color2: gold, intensity: 3, size: 1.2, life: .2, kind: PT.star, spin: 6 });
      this.comicText('BONK', caster.headPos().add(V(0, 1, .4)), '#ff5d5d', 2.6);
    } else if (outcome === 'heal') {
      coin.visible = false;
      await this.playHeal(caster, ['💰', '📈', '✅']);
      onHit(0);
    } else {
      // não decidiu: dá de ombros
      coin.visible = false;
      this.popText(caster.side, '🤷', 'info');
      await tween(600, (k, t) => caster.arms.forEach(a => { a.pivot.rotation.z = a.s * (.14 + Math.sin(t * Math.PI) * .9); }));
      onHit(0);
    }
    dispose(coin);
    await tween(250, k => { arm.pivot.rotation.x = -2 * (1 - k); arm.pivot.rotation.z = arm.s * .14; });
    caster.posing = false;
  }

  /* Notas de dinheiro voando. */
  billBurst(pos, n = 30, { speed = 6, gravity = 3 } = {}) {
    const tex = this.billTex ??= canvasTexture(128, 64, (g, w, h) => {
      g.fillStyle = '#5fbf6a'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#2d7a3a'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = '#1f5a28'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('R$', w / 2, h / 2 + 2);
    });
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const geo = new THREE.PlaneGeometry(.42, .21);
    const bills = [];
    for (let i = 0; i < n; i++) {
      const b = new THREE.Mesh(geo, mat);
      b.position.copy(pos);
      b.userData.v = V(rand(-1, 1), rand(.4, 1.5), rand(-1, 1)).normalize().multiplyScalar(rand(.4, 1) * speed);
      b.userData.r = V(rand(-7, 7), rand(-7, 7), rand(-7, 7));
      this.scene.add(b);
      bills.push(b);
    }
    let last = 0;
    return tween(1800, (k, t) => {
      const dt = (t - last) * 1.8; last = t;
      for (const b of bills) {
        b.userData.v.multiplyScalar(Math.pow(.3, dt));
        b.userData.v.y -= gravity * dt;
        b.position.addScaledVector(b.userData.v, dt);
        b.rotation.x += b.userData.r.x * dt; b.rotation.y += b.userData.r.y * dt;
      }
      mat.opacity = 1 - Math.max(0, (t - .65) / .35);
    }, ease.linear).then(() => { bills.forEach(b => b.removeFromParent()); geo.dispose(); mat.dispose(); });
  }

  makePrinter() {
    const g = new THREE.Group();
    const body = new THREE.MeshStandardMaterial({ color: '#d9dde3', metalness: .4, roughness: .4 });
    const dark = new THREE.MeshStandardMaterial({ color: '#2a2d33', roughness: .6 });
    const add = (geo, m, x, y, z) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.castShadow = true; g.add(mesh); return mesh; };
    add(new THREE.BoxGeometry(1.3, .8, .9), body, 0, .4, 0);
    add(new THREE.BoxGeometry(1.1, .12, .7), dark, 0, .86, 0);
    add(new THREE.BoxGeometry(.9, .06, .5), dark, 0, .5, .48).rotation.x = -.4;
    const screen = canvasTexture(128, 64, (c, w, h) => {
      c.fillStyle = '#0b1a0e'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#5fff7a'; c.font = 'bold 34px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('$$$', w / 2, h / 2);
    });
    add(new THREE.PlaneGeometry(.4, .2), new THREE.MeshBasicMaterial({ map: screen }), .35, .62, .456);
    const lamp = glowSprite('#5fff7a', .5, 2);
    lamp.position.set(-.45, .65, .47);
    g.add(lamp);
    g.userData.lamp = lamp;
    return g;
  }

  /* Liga a máquina ao lado de quem vai sofrer a inflação. */
  async addPrinter(side) {
    this.printers ??= new Map();
    const owner = this.fighters[side];
    if (this.printers.has(owner)) { this.printerTick(side); return; }
    const home = owner?.home || this.homes[side];
    const printer = this.makePrinter();
    const spot = home.clone().add(V(side === 0 ? -1.6 : 1.9, 0, -1.3));
    printer.rotation.y = side === 0 ? .5 : -.5;
    printer.position.copy(spot).add(V(0, 10, 0));
    this.scene.add(printer);
    this.printers.set(owner, printer);
    await tween(450, k => { printer.position.y = spot.y + 10 * (1 - k); }, ease.inCubic);
    sfx('slam');
    this.dust(spot, 24, .8);
    this.shockwave(spot, '#5fff7a', 2.5);
    this.printerTick(side);
  }

  /* A máquina cospe dinheiro (a cada turno do alvo). */
  printerTick(side) {
    const printer = this.printers?.get(this.fighters[side]);
    if (!printer) return;
    sfx('engine');
    const out = printer.position.clone().add(V(0, .9, .3));
    this.billBurst(out, 18, { speed: 5, gravity: 2.5 });
    tween(500, (k, t) => {
      printer.scale.set(1 + Math.sin(t * 40) * .04, 1 - Math.sin(t * 40) * .04, 1);
      printer.userData.lamp.scale.setScalar(.5 + Math.abs(Math.sin(t * 20)) * .4);
    }, ease.linear).then(() => printer.scale.setScalar(1));
  }

  removePrinter(side) {
    const printer = this.printers?.get(this.fighters[side]);
    if (!printer) return;
    this.printers.delete(this.fighters[side]);
    this.particles.burst(printer.position.clone().add(V(0, .5, 0)), 40, { speed: 4, colors: ['#d9dde3', '#5fff7a'], size: .1, life: .6, drag: 2 });
    tween(350, k => printer.scale.setScalar(1 - k), ease.inQuad).then(() => dispose(printer));
  }

  /* É Só Imprimir Mais Dinheiro: estala os dedos e a máquina cai do céu. */
  async playMoneyPrinter(caster, target, onHit) {
    await caster.castStart('#5fff7a', { rise: .2, ms: 400 });
    caster.castEnd();
    this.popText(caster.side, '*estalo*', 'info');
    await this.addPrinter(target.side);
    // a primeira leva de notas vai direto na cara do alvo
    const from = this.printers?.get(target)?.position.clone().add(V(0, 1, 0)) || target.chest();
    const bills = this.billBurst(from, 30, { speed: 7, gravity: 1 });
    await wait(300);
    sfx('hit');
    onHit(0);
    this.impact(target.chest(), .8);
    this.comicText('INFLAÇÃO', target.headPos().add(V(0, 1.3, .4)), '#5fff7a', 3);
    await bills;
  }

  /* ---------------------------------------------------------------- Leo-San */

  /* Emoji grande como sprite (mão do tapão, pé do pisão, dedos do beliscão). */
  emojiSprite(emoji, size = 2) {
    const tex = canvasTexture(256, 256, (g, w) => {
      g.font = '200px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(emoji, w / 2, w / 2 + 12);
    });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.setScalar(size);
    return sp;
  }

  /* Texto de quadrinho (PÁÁÁ!, AAAI!) que estoura e some. */
  async comicText(text, pos, color = '#ffd23a', size = 2.2) {
    const tex = canvasTexture(512, 160, (g, w, h) => {
      g.font = '900 96px "Bricolage Grotesque", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const fit = Math.min(1, (w - 30) / g.measureText(text).width);
      g.translate(w / 2, h / 2); g.scale(fit, fit);
      g.lineWidth = 16; g.lineJoin = 'round'; g.strokeStyle = '#1a0a1e'; g.strokeText(text, 0, 0);
      g.fillStyle = color; g.fillText(text, 0, 0);
    });
    const word = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    word.center.set(.5, .5);
    word.position.copy(pos);
    word.material.rotation = rand(-.25, .25);
    this.scene.add(word);
    await tween(700, (k, t) => {
      const sc = size * (t < .2 ? ease.outBack(t / .2) : 1 + (t - .2) * .2);
      word.scale.set(sc, sc * .3125, 1);
      word.material.opacity = t < .7 ? 1 : 1 - (t - .7) / .3;
      word.position.y += .004;
    }, ease.linear);
    dispose(word);
  }

  /* Pulo até o alvo e volta (o lutador não usa a investida padrão). */
  async dashTo(f, to, ms = 200, hop = .4) {
    const from = f.root.position.clone();
    await tween(ms, (k, t) => {
      f.root.position.lerpVectors(from, to, k);
      f.root.position.y = from.y + Math.sin(t * Math.PI) * hop;
    }, ease.outCubic);
  }

  async playEarSlap(caster, target, onHit) {
    const pink = caster.char.colors.secondary;
    const dir = target.home.x > caster.home.x ? 1 : -1;
    const arm = caster.punchArm();
    caster.posing = true;
    // prepara: braço lá atrás e a mão gigante aparece
    const hand = this.emojiSprite('✋', .1);
    this.scene.add(hand);
    sfx('charge');
    await tween(300, k => {
      arm.pivot.rotation.x = -.4 * k;
      arm.pivot.rotation.z = arm.s * (.14 + 2.2 * k);
      hand.position.copy(caster.hand(caster.arms.indexOf(arm))).add(V(0, .4, 0));
      hand.scale.setScalar(.1 + k * 2.4);
    }, ease.outQuad);
    const ear = target.headPos().add(V(-dir * .45, 0, .2));
    await this.dashTo(caster, target.home.clone().add(V(-dir * 1.5, 0, .1)), 180, .2);
    // PÁÁÁ: a mão atravessa com rastro
    const from = hand.position.clone();
    sfx('whoosh');
    const ghosts = [];
    await tween(140, k => {
      hand.position.lerpVectors(from, ear, k);
      hand.material.rotation = -dir * k * .8;
      arm.pivot.rotation.z = arm.s * (2.34 - 2.2 * k);
      if (ghosts.length < 5) {
        const g = hand.clone(); g.material = hand.material.clone(); g.material.opacity = .35;
        this.scene.add(g); ghosts.push(g);
      }
    }, ease.inCubic);
    sfx('punch'); sfx('crit');
    onHit(0);
    this.impact(ear, 1.8);
    this.flash('#ffffff', .4, 160);
    this.shockwave(target.feet(), pink, 4);
    this.sparks.burst(ear, 50, { speed: 12, colors: ['#ffffff', pink, '#ffd23a'], life: .4, gravity: 4, len: .05 });
    this.particles.emit({ pos: ear.clone(), color: '#ffffff', color2: pink, intensity: 4, size: 2.4, life: .2, kind: PT.star, spin: 6 });
    this.comicText('PÁÁÁ!', ear.clone().add(V(-dir * .4, 1.1, .4)), '#ffd23a', 3.6);
    ghosts.forEach(g => tween(250, k => { g.material.opacity = .35 * (1 - k); }).then(() => dispose(g)));
    // a cabeça vira com o tapa e a orelha fica zumbindo
    const rings = [];
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.3, .025, 6, 32), new THREE.MeshBasicMaterial({ color: hdr(i % 2 ? '#ffd23a' : pink, 2.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.position.copy(ear);
      ring.rotation.y = Math.PI / 2;
      this.scene.add(ring);
      rings.push(ring);
    }
    this.popText(target.side, 'ziiiiiim 🔔', 'info');
    const back = target.body.rotation.z;
    await tween(900, (k, t) => {
      target.body.rotation.z = back + dir * -Math.sin(t * Math.PI) * .45;
      rings.forEach((r, i) => {
        const p = (t * 2.2 + i / 3) % 1;
        r.scale.setScalar(1 + p * 3);
        r.material.opacity = 1 - p;
      });
      hand.material.opacity = 1 - k;
    }, ease.linear);
    target.body.rotation.z = back;
    rings.forEach(dispose); dispose(hand);
    await this.dashTo(caster, caster.home.clone(), 260, .6);
    arm.pivot.rotation.set(0, 0, arm.s * .14);
    caster.posing = false;
  }

  async playFootStomp(caster, target, onHit) {
    const pink = caster.char.colors.secondary;
    const dir = target.home.x > caster.home.x ? 1 : -1;
    const home = caster.home.clone();
    caster.posing = true;
    // agacha e pula até sumir nas nuvens
    caster.squash(.7);
    await wait(160);
    caster.squash(1.2);
    sfx('whoosh');
    this.cinema(V(home.x * .5, 2, 12), V(home.x * .3, 6, 0));
    await tween(500, (k, t) => {
      caster.root.position.set(home.x, home.y + k * 14, home.z);
      caster.root.rotation.y = caster.facing + t * Math.PI * 4;
      this.particles.emit({ pos: caster.root.position.clone(), vel: V(0, -4, 0), color: '#ffffff', color2: pink, intensity: 2, size: rand(.1, .2), life: .4 });
    }, ease.outQuad);
    caster.squash(1);
    caster.root.rotation.y = caster.facing;
    // mira: um alvo vermelho piscando no pé do adversário
    const foot = target.feet().add(V(-dir * .15, 0, .25));
    const mark = new THREE.Mesh(new THREE.RingGeometry(.35, .5, 32), new THREE.MeshBasicMaterial({ color: hdr('#ff2b2b', 2.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    mark.rotation.x = -Math.PI / 2;
    mark.position.copy(foot).setY(.06);
    this.scene.add(mark);
    this.cinema(target.home.clone().add(V(-dir * 2.5, .9, 4)), foot.clone().add(V(0, 1.2, 0)));
    sfx('incoming');
    await tween(450, (k, t) => { mark.material.opacity = .5 + Math.sin(t * 40) * .5; mark.scale.setScalar(1.6 - k * .6); });
    // desce com um pé gigante de luz embaixo
    const bigFoot = this.emojiSprite('🦶', 2.4);
    this.scene.add(bigFoot);
    const top = foot.clone().add(V(0, 12, 0));
    await tween(300, k => {
      caster.root.position.lerpVectors(top, foot.clone().add(V(-dir * .4, .9, 0)), k);
      bigFoot.position.copy(caster.root.position).add(V(0, -.3, .3));
    }, ease.inCubic);
    sfx('slam'); sfx('bigExplosion');
    onHit(0);
    this.impact(foot, 2.2);
    this.shockwave(foot, pink, 6);
    this.shockwave(foot, '#ffd23a', 3.5, 400);
    this.decals.add(foot, { kind: 'crack', size: 3.5, life: 7 });
    this.dust(foot, 50, 1.4);
    this.debris(foot.clone().setY(.3), 10, { speed: 7, size: .2 });
    this.flash('#ffffff', .3, 160);
    this.comicText('AAAAI!', target.headPos().add(V(0, 1.2, .4)), '#ff5fd2', 3.6);
    dispose(mark);
    // o adversário sai pulando num pé só, com estrelinhas
    const leg = target.legs?.[0];
    const base = target.root.position.y;
    await tween(1000, (k, t) => {
      bigFoot.material.opacity = 1 - Math.min(1, t * 3);
      target.root.position.y = base + Math.abs(Math.sin(t * Math.PI * 4)) * .7 * (1 - t);
      if (leg) leg.pivot.rotation.x = -1.1 * Math.sin(Math.min(1, t * 4) * Math.PI / 2) * (1 - t);
      if (Math.random() < .5) this.particles.emit({ pos: target.headPos().add(V(Math.cos(t * 20) * .6, .5, Math.sin(t * 20) * .6)), color: '#ffd23a', color2: '#ffffff', intensity: 2.4, size: .25, life: .3, kind: PT.star, spin: 6 });
    }, ease.linear);
    target.root.position.y = base;
    if (leg) leg.pivot.rotation.x = 0;
    dispose(bigFoot);
    this.cinema(null);
    // mortal de volta pra casa
    const from = caster.root.position.clone();
    sfx('whoosh');
    await tween(550, (k, t) => {
      caster.root.position.lerpVectors(from, home, k);
      caster.root.position.y = Math.sin(t * Math.PI) * 2.4;
      caster.body.rotation.x = -t * Math.PI * 2;
    }, ease.inOut);
    caster.body.rotation.x = 0;
    caster.root.position.copy(home);
    caster.posing = false;
  }

  async playPinch(caster, target, onHit, hits) {
    const pink = caster.char.colors.secondary;
    await caster.castStart(pink, { rise: .15, ms: 400 });
    caster.castEnd();
    const spots = [V(.45, .1, .35), V(-.3, 1.05, .45), V(.1, -.45, .45)];
    for (let i = 0; i < hits; i++) {
      const at = target.chest().add(spots[i % spots.length]);
      const fingers = this.emojiSprite('🤏', .1);
      fingers.position.copy(at).add(V(rand(-1, 1), 1.6, 1));
      this.scene.add(fingers);
      const from = fingers.position.clone();
      sfx('whoosh');
      await tween(220, k => { fingers.position.lerpVectors(from, at.clone().add(V(0, .2, .3)), k); fingers.scale.setScalar(.1 + k * 1.9); }, ease.outBack);
      // aperta e torce
      sfx('punch');
      onHit(i);
      this.impact(at, 1);
      const welt = glowSprite('#ff2b2b', 1.2, 2.2);
      welt.position.copy(at).add(V(0, 0, .15));
      this.scene.add(welt);
      this.sparks.burst(at, 26, { speed: 8, colors: ['#ff5d5d', pink, '#ffffff'], life: .35, gravity: 4, len: .04 });
      this.particles.burst(at, 30, { speed: 4, colors: ['#ff2b2b', pink], size: .12, life: .5, drag: 3 });
      this.popText(target.side, ['AI!', 'AIII!', 'PARA!'][i % 3], 'warn');
      target.squash(.88);
      await tween(320, (k, t) => {
        fingers.material.rotation = Math.sin(t * Math.PI * 3) * .7;
        fingers.scale.setScalar(2 * (1 - Math.sin(t * Math.PI * 3) * .15));
        welt.scale.setScalar(1.2 + Math.sin(t * Math.PI) * .6);
      }, ease.linear);
      target.squash(1);
      tween(300, k => { fingers.material.opacity = 1 - k; welt.material.opacity = 1 - k; }).then(() => { dispose(fingers); dispose(welt); });
      await wait(90);
    }
    // fica tudo vermelho e ardendo
    this.particles.burst(target.chest(), 80, { speed: 3, colors: ['#ff6a3d', '#ff2b2b', '#ffd23a'], size: .14, life: .9, drag: 1.5, kind: PT.ember });
    this.comicText('ARDEU!', target.headPos().add(V(0, 1.2, .4)), '#ff6a3d', 3.2);
  }

  /* Garça de luz: corpo, pescoço, bico e asas grandes que batem. */
  makeCrane() {
    const g = new THREE.Group();
    const light = c => new THREE.MeshBasicMaterial({ color: hdr(c, 1.05), transparent: true, opacity: .6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const white = light('#fff6fb'), pink = light('#ff5fd2'), gold = light('#ffd23a');
    const body = new THREE.Mesh(new THREE.SphereGeometry(.7, 20, 14), white);
    body.scale.set(1.5, .8, .8);
    g.add(body);
    const neck = new THREE.CatmullRomCurve3([V(.9, .2, 0), V(1.4, 1.1, 0), V(1.3, 2, 0), V(1.7, 2.4, 0)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(neck, 20, .12, 8), white));
    const head = new THREE.Mesh(new THREE.SphereGeometry(.22, 14, 10), white);
    head.position.set(1.75, 2.45, 0);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(.1, 10, 8), light('#ff2b2b'));
    crown.position.set(1.75, 2.62, 0);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(.08, .8, 8), gold);
    beak.rotation.z = -Math.PI / 2 - .2;
    beak.position.set(2.2, 2.38, 0);
    g.add(head, crown, beak);
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.quadraticCurveTo(1.2, .3, 2.6, 1.6);
    wingShape.lineTo(2.2, .9); wingShape.lineTo(2.9, .7); wingShape.lineTo(2.2, .3); wingShape.lineTo(2.6, -.1);
    wingShape.quadraticCurveTo(1.2, -.5, 0, -.3);
    const wingGeo = new THREE.ShapeGeometry(wingShape, 10);
    g.userData.wings = [-1, 1].map(s => {
      const pivot = new THREE.Group();
      pivot.position.set(.1, .3, s * .3);
      const w = new THREE.Mesh(wingGeo, s > 0 ? white : pink);
      w.rotation.x = Math.PI / 2;
      w.scale.z = s;
      pivot.add(w);
      pivot.userData.s = s;
      g.add(pivot);
      return pivot;
    });
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 1.4, 6), gold);
      leg.position.set(-.6, -.9, s * .2);
      leg.rotation.z = .6;
      g.add(leg);
    }
    g.add(glowSprite('#ff5fd2', 3.5, .35));
    g.userData.flap = t => g.userData.wings.forEach(w => { w.rotation.x = w.userData.s * (-.3 + Math.sin(t * 6) * .5); w.rotation.y = -.2; });
    return g;
  }

  /* Penas que voam e caem balançando. */
  featherBurst(pos, n = 40, speed = 7) {
    const tex = this.featherTex ??= canvasTexture(64, 128, (g, w, h) => {
      g.fillStyle = '#ffffff';
      g.beginPath(); g.moveTo(w / 2, 4); g.quadraticCurveTo(w - 4, h * .4, w / 2, h - 6); g.quadraticCurveTo(4, h * .4, w / 2, 4); g.fill();
      g.strokeStyle = '#ffc8ef'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, 8); g.lineTo(w / 2, h - 2); g.stroke();
    });
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const geo = new THREE.PlaneGeometry(.18, .36);
    const feathers = [];
    for (let i = 0; i < n; i++) {
      const f = new THREE.Mesh(geo, mat);
      f.position.copy(pos);
      f.userData.v = V(rand(-1, 1), rand(.3, 1.4), rand(-1, 1)).normalize().multiplyScalar(rand(.4, 1) * speed);
      f.userData.spin = V(rand(-6, 6), rand(-6, 6), rand(-6, 6));
      this.scene.add(f);
      feathers.push(f);
    }
    let last = 0;
    return tween(2200, (k, t) => {
      const dt = (t - last) * 2.2; last = t;
      for (const f of feathers) {
        const v = f.userData.v;
        v.multiplyScalar(Math.pow(.15, dt));
        v.y -= 1.2 * dt;
        f.position.addScaledVector(v, dt);
        f.position.x += Math.sin(t * 12 + f.id) * .01;
        f.rotation.x += f.userData.spin.x * dt; f.rotation.y += f.userData.spin.y * dt;
      }
      mat.opacity = 1 - Math.max(0, (t - .6) / .4);
    }, ease.linear).then(() => { feathers.forEach(f => f.removeFromParent()); geo.dispose(); mat.dispose(); });
  }

  async playCraneKick(caster, target, onHit) {
    if (caster.posing) await caster.castEnd(); // desce da carga do golpe supremo
    const pink = caster.char.colors.secondary;
    const dir = target.home.x > caster.home.x ? 1 : -1;
    const home = caster.home.clone();
    caster.posing = true;
    this.darken(true, 600);
    this.tint('#ff7a3d', .22, 800);
    // 1. um pilar de pedra sobe com ele em cima
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(.45, .6, 3, 10), new THREE.MeshStandardMaterial({ color: '#6e5a48', roughness: .95, flatShading: true }));
    pillar.position.copy(home).setY(-1.5);
    pillar.castShadow = true;
    this.scene.add(pillar);
    this.cinema(home.clone().add(V(dir * 3.4, 2.6, 6)), home.clone().add(V(0, 3.4, 0)));
    sfx('rumble');
    await tween(700, k => {
      pillar.position.y = -1.5 + k * 3;
      caster.root.position.y = home.y + k * 3;
      this.dust(home, 2, .6);
    }, ease.outCubic);
    // 2. a pose da garça: braços abertos, uma perna erguida
    const legUp = caster.legs?.[1];
    await tween(500, k => {
      caster.arms.forEach(a => { a.pivot.rotation.x = 0; a.pivot.rotation.z = a.s * (.14 + 2.1 * k); });
      if (legUp) legUp.pivot.rotation.x = -1.3 * k;
    }, ease.outBack);
    this.popText(caster.side, 'Kiai!', 'crit');
    // 3. a garça de luz surge atrás dele
    const crane = this.makeCrane();
    crane.position.copy(home).add(V(-dir * 1.3, 6.3, -2.4));
    crane.rotation.y = dir > 0 ? 0 : Math.PI;
    crane.scale.setScalar(.01);
    this.scene.add(crane);
    sfx('charge'); sfx('heal');
    this.cinema(home.clone().add(V(dir * 4.5, 4.2, 9)), home.clone().add(V(0, 5, -1)));
    await tween(1300, (k, t) => {
      crane.scale.setScalar(Math.max(.01, k) * 1.6);
      crane.userData.flap(t * 2);
      caster.root.position.y = home.y + 3 + Math.sin(t * 6) * .05;
      if (Math.random() < .7) this.particles.emit({ pos: caster.chest().add(V(rand(-1.5, 1.5), rand(-.5, 1.5), rand(-.5, .5))), vel: V(0, 1.5, 0), color: '#ffffff', color2: pink, intensity: 2.4, size: rand(.08, .16), life: .7, kind: PT.star, spin: 3 });
    }, ease.outBack);
    this.featherBurst(crane.position.clone(), 24, 3);
    // 4. tempo desacelera e os dois mergulham no chute
    const ts = getTimeScale();
    setTimeScale(ts * .4);
    this.cinema(V((home.x + target.home.x) / 2, 3.2, 9.5), target.chest().add(V(0, .8, 0)));
    sfx('whoosh'); sfx('incoming');
    const start = caster.root.position.clone();
    const end = target.home.clone().add(V(-dir * 1.1, .7, .1));
    const craneFrom = crane.position.clone();
    await tween(650, (k, t) => {
      caster.root.position.lerpVectors(start, end, k);
      caster.root.position.y += Math.sin(t * Math.PI) * 2.2;
      if (legUp) legUp.pivot.rotation.x = -1.3 + t * -.4;
      crane.position.lerpVectors(craneFrom, target.chest().add(V(-dir * 1.6, .6, 0)), k);
      crane.userData.flap(t * 4);
      for (let n = 0; n < 3; n++) this.particles.emit({ pos: caster.chest().add(V(rand(-.4, .4), rand(-.6, .6), rand(-.4, .4))), vel: V(-dir * 4, 0, 0), color: '#ffffff', color2: pink, intensity: 2.4, size: rand(.1, .2), life: .35 });
    }, ease.inCubic);
    setTimeScale(ts);
    sfx('bigExplosion'); sfx('crit');
    onHit(0);
    const hitAt = target.chest();
    this.impact(hitAt, 2.6);
    this.flash('#fff0fb', .5, 300);
    this.lightFlash(hitAt, pink, 160, 600);
    this.shockwave(target.feet(), pink, 9, 800, 2.4);
    this.shockwave(target.feet(), '#ffd23a', 5, 500);
    this.explode(hitAt, { scale: 1.6, colors: ['#ff5fd2', '#ffffff', '#ffd23a', '#9b6bff'], smoke: 0 });
    this.featherBurst(hitAt, 70, 9);
    this.decals.add(target.feet(), { kind: 'crack', size: 5, life: 8 });
    this.comicText('HAAA-YAH!', hitAt.clone().add(V(0, 1.8, .5)), '#ff5fd2', 4.4);
    // 5. a garça se desfaz em penas e ele volta com um mortal
    await tween(500, k => { crane.scale.setScalar(1.6 * (1 - k)); crane.position.y += .03; }, ease.inQuad);
    dispose(crane);
    this.cinema(null);
    const back = caster.root.position.clone();
    await tween(650, (k, t) => {
      caster.root.position.lerpVectors(back, home, k);
      caster.root.position.y = back.y * (1 - k) + Math.sin(t * Math.PI) * 2.5;
      caster.body.rotation.x = -t * Math.PI * 2;
      caster.arms.forEach(a => { a.pivot.rotation.z = a.s * (2.24 - 2.1 * k); });
      if (legUp) legUp.pivot.rotation.x = -1.7 * (1 - k);
      pillar.position.y = 1.5 - k * 3;
    }, ease.inOut);
    caster.body.rotation.x = 0;
    caster.root.position.copy(home);
    dispose(pillar);
    this.tint(null, 0, 600);
    await this.darken(false, 500);
    caster.posing = false;
  }


  /* ---------------------------------------------------------------- Entity of Void */

  /* Filtro na tela inteira (sem cor, cores invertidas…) que volta sozinho. */
  async screenFilter(filter, ms = 600, fade = 300) {
    const el = this.renderer.domElement;
    if (reduceMotion) return;
    el.style.transition = 'filter 80ms';
    el.style.filter = filter;
    await wait(ms);
    el.style.transition = `filter ${fade}ms`;
    el.style.filter = '';
  }

  /* Cubinhos do vazio que voam e somem (o "sangue" dos golpes do Vazio). */
  voxelBurst(pos, n = 30, { colors = ['#33006f', '#5a1aff', '#1e003c', '#ff1a3c'], speed = 6, size = .14, gravity = 6, life = 1100 } = {}) {
    const geo = new THREE.BoxGeometry(size, size, size);
    const mats = colors.map(c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.2, roughness: .4, transparent: true }));
    const cubes = [];
    for (let i = 0; i < n; i++) {
      const c = new THREE.Mesh(geo, mats[i % mats.length]);
      c.position.copy(pos);
      c.userData.v = V(rand(-1, 1), rand(-.2, 1.2), rand(-1, 1)).normalize().multiplyScalar(rand(.4, 1) * speed);
      c.userData.r = V(rand(-8, 8), rand(-8, 8), rand(-8, 8));
      this.scene.add(c);
      cubes.push(c);
    }
    let last = 0;
    return tween(life, (k, t) => {
      const dt = (t - last) * life / 1000; last = t;
      for (const c of cubes) {
        c.userData.v.y -= gravity * dt;
        c.position.addScaledVector(c.userData.v, dt);
        if (c.position.y < .07) { c.position.y = .07; c.userData.v.multiplyScalar(.4); c.userData.v.y = Math.abs(c.userData.v.y); }
        c.rotation.x += c.userData.r.x * dt; c.rotation.y += c.userData.r.y * dt;
      }
      mats.forEach(m => { m.opacity = 1 - Math.max(0, (t - .6) / .4); });
    }, ease.linear).then(() => { cubes.forEach(c => c.removeFromParent()); geo.dispose(); mats.forEach(m => m.dispose()); });
  }

  async playVoidTendril(caster, target, onHit) {
    const purple = '#7a2bff';
    caster.posing = true;
    const arm = caster.punchArm();
    await tween(250, k => { arm.pivot.rotation.z = arm.s * -.6 * k; arm.pivot.rotation.x = -1 * k; }, ease.outQuad);
    const from = caster.hand(caster.arms.indexOf(arm));
    const to = target.chest();
    const ctrl = from.clone().lerp(to, .5).add(V(0, 2.2, 1.2));
    const curve = new THREE.QuadraticBezierCurve3(from, ctrl, to.clone().add(to.clone().sub(from).normalize().multiplyScalar(1.2)));
    const geo = new THREE.BoxGeometry(.2, .2, .2);
    const mats = ['#33006f', '#5a1aff', '#1e003c'].map(c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.4 }));
    const N = 26;
    const cubes = Array.from({ length: N }, (_, i) => {
      const c = new THREE.Mesh(geo, mats[i % 3]);
      c.visible = false;
      this.scene.add(c);
      return c;
    });
    sfx('whoosh'); sfx('charge');
    let hit = false;
    await tween(520, (k, t) => {
      const shown = Math.floor(t * N);
      cubes.forEach((c, i) => {
        c.visible = i <= shown;
        const p = curve.getPoint(i / (N - 1));
        c.position.copy(p).add(V(Math.sin(t * 20 + i) * .06, Math.cos(t * 17 + i) * .06, 0));
        c.rotation.set(i + t * 6, i * .5, 0);
        c.scale.setScalar(1 - i / N * .5);
      });
      if (!hit && t > .82) {
        hit = true;
        onHit(0);
        sfx('slam');
        this.impact(to, 1.8);
        this.voxelBurst(to, 40, { speed: 7 });
        this.shockwave(target.feet(), purple, 5);
        this.lightFlash(to, purple, 90, 400);
      }
    }, ease.outCubic);
    if (!hit) onHit(0);
    await wait(250);
    await tween(300, (k, t) => cubes.forEach((c, i) => { c.visible = i < (1 - t) * N; }), ease.inQuad);
    cubes.forEach(c => c.removeFromParent()); geo.dispose(); mats.forEach(m => m.dispose());
    await tween(250, k => { arm.pivot.rotation.z = arm.s * -.6 * (1 - k); arm.pivot.rotation.x = -(1 - k); });
    caster.posing = false;
  }

  async playCrimsonGaze(caster, target, onHit) {
    const red = '#ff1a3c';
    const eyes = caster.eyes?.length ? caster.eyes : [caster.head];
    this.cinema(caster.headPos().add(V(-2.5, .3, 5)), caster.headPos());
    sfx('charge'); sfx('siren');
    await tween(700, (k, t) => eyes.forEach(e => { if (e.isSprite) e.scale.setScalar(.9 + k * 2 + Math.sin(t * 40) * .2); }), ease.inQuad);
    this.cinema(null);
    const to = target.chest();
    const beams = eyes.slice(0, 2).map(e => {
      const from = e.getWorldPosition(V());
      const dir = to.clone().sub(from);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 1, 10, 1, true), new THREE.MeshBasicMaterial({ color: hdr(red, 2.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.quaternion.setFromUnitVectors(V(0, 1, 0), dir.clone().normalize());
      beam.userData = { from, len: dir.length() };
      this.scene.add(beam);
      return beam;
    });
    sfx('thunder');
    let hit = false;
    this.tint('#3a0008', .25, 150);
    await tween(700, (k, t) => {
      for (const b of beams) {
        const reach = Math.min(1, t * 5) * b.userData.len;
        b.scale.set(1 + Math.sin(t * 60) * .3, reach, 1 + Math.sin(t * 60) * .3);
        b.position.copy(b.userData.from).lerp(to, reach / b.userData.len / 2);
      }
      if (!hit && t > .2) { hit = true; onHit(0); this.impact(to, 1.6); }
      if (hit) {
        this.sparks.burst(to, 4, { speed: 10, colors: ['#ffffff', red], life: .35, gravity: 4, len: .04 });
        this.shake(.25);
      }
    }, ease.linear);
    this.decals.add(target.feet(), { kind: 'scorch', size: 2.4, life: 6 });
    this.tint(null, 0, 400);
    await tween(200, k => beams.forEach(b => { b.scale.x = b.scale.z = 1 - k; }));
    beams.forEach(dispose);
    eyes.forEach(e => { if (e.isSprite) e.scale.setScalar(.9); });
  }

  async playFragment(caster, target, onHit) {
    sfx('charge');
    await caster.castStart('#7a2bff', { rise: .2, ms: 400 });
    caster.castEnd();
    const at = target.chest();
    // o alvo se desmonta em cubos com as cores dele
    const cols = [target.char.colors.primary, target.char.colors.secondary, target.char.colors.accent, '#5a1aff'];
    this.screenFilter('contrast(1.4) saturate(1.6) hue-rotate(-30deg)', 500);
    sfx('shatter');
    onHit(0);
    this.impact(at, 1.6);
    this.popText(target.side, 'FRAGMENTADO', 'warn');
    target.setDissolve(.75, 1);
    const burst = this.voxelBurst(at, 70, { colors: cols, speed: 5, gravity: 1.5, life: 1300, size: .16 });
    for (let i = 0; i < 6; i++) {
      target.body.position.x = rand(-.15, .15);
      await wait(70);
    }
    target.body.position.x = 0;
    await wait(300);
    sfx('summon');
    await tween(450, k => target.setDissolve(.75 * (1 - k), 1), ease.inOut);
    target.setDissolve(0);
    await burst;
  }

  /* Boca de cubos: duas mandíbulas que fecham no alvo. */
  async playVoidMaw(caster, target, onHit) {
    const at = target.chest().add(V(0, .1, .2));
    const geo = new THREE.BoxGeometry(.3, .3, .3);
    const dark = new THREE.MeshStandardMaterial({ color: '#1e003c', emissive: '#33006f', emissiveIntensity: 1.2 });
    const tooth = new THREE.MeshBasicMaterial({ color: hdr('#ff1a3c', 2) });
    const jaw = up => {
      const g = new THREE.Group();
      for (let i = -4; i <= 4; i++) {
        const c = new THREE.Mesh(geo, dark);
        c.position.set(i * .3, up * Math.abs(i) * .06, 0);
        g.add(c);
        if (i % 2 === 0) { const t = new THREE.Mesh(new THREE.ConeGeometry(.08, .3, 4), tooth); t.position.set(i * .3, -up * .25, 0); t.rotation.z = up > 0 ? Math.PI : 0; g.add(t); }
      }
      this.scene.add(g);
      return g;
    };
    const top = jaw(1), bottom = jaw(-1);
    sfx('rumble');
    await tween(450, (k, t) => {
      top.position.copy(at).add(V(0, 2.2 * k, 0));
      bottom.position.copy(at).add(V(0, -1.4 * k, 0));
      top.scale.setScalar(k); bottom.scale.setScalar(k);
    }, ease.outBack);
    await wait(200);
    await tween(130, k => {
      top.position.y = at.y + 2.2 * (1 - k) + .15;
      bottom.position.y = at.y - 1.4 * (1 - k) - .15;
    }, ease.inCubic);
    sfx('crit'); sfx('slam');
    onHit(0);
    this.impact(at, 2);
    this.voxelBurst(at, 40, { colors: ['#ff1a3c', '#1e003c', '#5a1aff'] });
    this.comicText('NHAC', at.clone().add(V(0, 1.6, .5)), '#ff1a3c', 3);
    // a vida sugada flui até o Vazio
    const to = caster.chest();
    await tween(700, () => {
      for (let n = 0; n < 4; n++) {
        const p = at.clone().add(V(rand(-.4, .4), rand(-.4, .4), rand(-.4, .4)));
        this.particles.emit({ pos: p, vel: to.clone().sub(p).multiplyScalar(1.4), color: '#ff1a3c', color2: '#7a2bff', intensity: 2.4, size: rand(.08, .16), life: .6 });
      }
    }, ease.linear);
    await tween(250, k => { top.scale.setScalar(1 - k); bottom.scale.setScalar(1 - k); });
    [top, bottom].forEach(g => g.removeFromParent());
    geo.dispose(); dark.dispose(); tooth.dispose();
  }

  /* Mão de pixels gigante que desce e apaga o alvo. */
  async playErase(caster, target, onHit) {
    if (caster.posing) await caster.castEnd();
    const hand = new THREE.Group();
    const geo = new THREE.BoxGeometry(.32, .32, .32);
    const mat = new THREE.MeshStandardMaterial({ color: '#1e003c', emissive: '#5a1aff', emissiveIntensity: 1.3 });
    const px = (x, y) => { const c = new THREE.Mesh(geo, mat); c.position.set(x * .34, y * .34, 0); hand.add(c); };
    for (let x = -2; x <= 2; x++) for (let y = 0; y < 4; y++) px(x, y);
    for (const [x, len] of [[-2, 3], [-1, 4], [0, 4], [1, 4]]) for (let y = 4; y < 4 + len; y++) px(x, y);
    for (let y = 1; y < 3; y++) px(3, y + 1);
    hand.rotation.x = Math.PI; // palma para baixo
    hand.add(glowSprite('#7a2bff', 5, .6));
    const above = target.feet().add(V(0, 3.6, .2));
    hand.position.copy(above).add(V(0, 14, 0));
    this.scene.add(hand);
    this.darken(true, 400);
    this.cinema(target.home.clone().add(V(0, 2.6, 8)), target.chest().add(V(0, 1.6, 0)));
    sfx('incoming'); sfx('siren');
    const from = hand.position.clone();
    await tween(900, k => hand.position.lerpVectors(from, above, k), ease.outCubic);
    await wait(250);
    // apaga: a tela perde a cor e o alvo vira pixels brancos
    sfx('shatter'); sfx('bigExplosion');
    this.screenFilter('grayscale(1) contrast(1.6) brightness(1.2)', 900, 600);
    await tween(160, k => { hand.position.y = above.y - k * 1.6; }, ease.inCubic);
    onHit(0);
    this.impact(target.chest(), 2.4);
    this.flash('#ffffff', .6, 400);
    this.voxelBurst(target.chest(), 80, { colors: ['#ffffff', '#d9d9e0', '#7a2bff'], speed: 4, gravity: -2, life: 1500 });
    this.comicText('APAGADO', target.headPos().add(V(0, 1.4, .5)), '#ffffff', 3.6);
    target.setDissolve(.6, 1);
    await wait(700);
    await tween(400, k => { hand.position.y = above.y - 1.6 + k * 12; }, ease.inQuad);
    hand.removeFromParent(); geo.dispose(); mat.dispose();
    if (!target.dead) await tween(400, k => target.setDissolve(.6 * (1 - k), 1));
    target.setDissolve(0);
    this.cinema(null);
    await this.darken(false, 400);
  }

  /* O Vazio desperta (abaixo de 50% de vida). */
  async playAwaken(f) {
    if (!f) return;
    this.darken(true, 300);
    this.cinema(f.home.clone().add(V(-3, 2.6, 7)), f.chest().add(V(0, 1, 0)));
    sfx('rumble'); sfx('siren');
    for (let i = 0; i < 3; i++) {
      this.screenFilter('invert(1) hue-rotate(180deg)', 90, 60);
      this.shake(.8);
      await wait(260);
    }
    sfx('bigExplosion');
    this.voxelBurst(f.chest(), 90, { speed: 9 });
    this.shockwave(f.feet(), '#7a2bff', 12, 900, 2.6);
    this.shockwave(f.feet(), '#ff1a3c', 7, 600);
    this.flash('#7a2bff', .5, 500);
    f.eyes?.forEach(e => e.scale.setScalar(1.6));
    await f.setSize(1.25, 900);
    this.popText(1, 'DESPERTO', 'crit');
    this.cinema(null);
    await this.darken(false, 500);
  }

  /* ---------------------------------------------------------------- chefões (O Honrado) */

  /* Corte e investida: o cavaleiro avança e acerta com a espada (ou o escudo). */
  async playKnightStrike(caster, target, onHit, charge) {
    const gold = '#ffd36a';
    if (charge) {
      sfx('rumble');
      this.cinema(V(0, 2.6, 9), target.chest());
    }
    await caster.lunge(target, i => {
      sfx(charge ? 'slam' : 'punch');
      const p = target.chest().add(V(target.side === 0 ? .3 : -.3, 0, .3));
      const arc = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.35, 40, 1, 0, Math.PI), new THREE.MeshBasicMaterial({ color: hdr('#fff3c4', 2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      arc.position.copy(p);
      arc.rotation.z = charge ? 0 : .9;
      this.scene.add(arc);
      tween(320, k => { arc.material.opacity = 1 - k; arc.scale.setScalar(1 + k * .6); }).then(() => dispose(arc));
      this.sparks.burst(p, 40, { speed: 12, colors: ['#ffffff', gold], life: .4, gravity: 6, len: .045, up: .4 });
      this.particles.burst(p, 60, { speed: 7, colors: [gold, '#ffffff'], size: .12, life: .5, drag: 3 });
      this.shockwave(target.feet(), gold, charge ? 5 : 3.5, 450);
      this.dust(target.feet(), charge ? 40 : 16, charge ? 1.3 : .8);
      if (charge) this.decals.add(target.feet(), { kind: 'crack', size: 3.5, life: 6 });
      onHit(i);
    }, 1);
    if (charge) this.cinema(null);
  }

  async playLightSpear(caster, target, onHit) {
    const gold = '#ffd36a';
    await caster.castStart(gold, { rise: .2, ms: 450 });
    caster.castEnd();
    const spear = new THREE.Group();
    const shaftMat = new THREE.MeshBasicMaterial({ color: hdr('#fff3c4', 2.6) });
    spear.add(new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 4, 10), shaftMat));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(.22, .8, 10), shaftMat);
    tip.position.y = -2.4;
    tip.rotation.x = Math.PI;
    spear.add(tip, glowSprite(gold, 3, 1.6));
    const end = target.headPos().add(V(0, .6, 0));
    spear.position.copy(end).add(V(0, 14, 0));
    this.scene.add(spear);
    sfx('incoming');
    const from = spear.position.clone();
    await tween(420, k => {
      spear.position.lerpVectors(from, end.clone().add(V(0, 1.6, 0)), k);
      this.particles.emit({ pos: spear.position.clone().add(V(rand(-.2, .2), 1.5, rand(-.2, .2))), vel: V(0, 3, 0), color: gold, color2: '#ffffff', intensity: 2.4, size: rand(.08, .16), life: .4 });
    }, ease.inCubic);
    sfx('thunder');
    onHit(0);
    this.lightFlash(end, gold, 120, 500);
    this.flash('#fff3c4', .35, 250);
    this.shockwave(target.feet(), gold, 5);
    this.particles.burst(end, 140, { speed: 8, colors: [gold, '#ffffff'], size: .14, life: .7, drag: 2, kind: PT.star, spin: 4 });
    this.decals.add(target.feet(), { kind: 'scorch', size: 3, life: 6 });
    await tween(400, k => { spear.scale.setScalar(1 - k); }, ease.inQuad);
    dispose(spear);
  }

  /* Estandarte do reino: fica fincado ao lado do chefe até o fim da luta. */
  async playRoyalBanner(caster, onHit) {
    const gold = '#ffd36a';
    await caster.castStart(gold, { rise: .15, ms: 400 });
    const n = this.bossProps.length;
    const flagTex = canvasTexture(256, 320, (g, w, h) => {
      g.fillStyle = '#a50f28'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffd36a'; g.fillRect(0, 0, w, 18); g.fillRect(0, h - 18, w, 18);
      g.font = 'bold 170px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('⚜', w / 2, h / 2);
    });
    const banner = new THREE.Group();
    banner.add(new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 5, 10), new THREE.MeshStandardMaterial({ color: '#ffd36a', metalness: 1, roughness: .3 })));
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.75, 8, 1), new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: .7 }));
    flag.position.set(-.72, 1.4, 0);
    banner.add(flag);
    const home = caster.home.clone().add(V(n ? -1.4 : 1.6, 0, n ? 1.8 : -1.6));
    banner.position.copy(home).add(V(0, 12, 0));
    this.scene.add(banner);
    this.bossProps.push(banner);
    sfx('whoosh');
    await tween(450, k => { banner.position.y = home.y + 2.5 + (1 - k) * 10; }, ease.inCubic);
    sfx('slam');
    this.shockwave(home, gold, 4);
    this.dust(home, 30, 1);
    this.decals.add(home, { kind: 'crack', size: 2.5, life: 30 });
    banner.userData.update = t => { flag.rotation.y = Math.sin(t * 2 + n) * .15; };
    onHit(0);
    await caster.castEnd();
  }

  /* Golpes que acertam o time inteiro. onHit(i, golpe) é chamado para cada alvo. */
  async playAoE(ability, caster, targets, onHit) {
    const hits = ability.hits || 1;
    caster.stopEmote(); targets.forEach(f => f.stopEmote());
    if (ability.ult) {
      this.cinema(caster.home.clone().add(V(-2.8, 3.2, 6)), caster.chest().add(V(0, .8, 0)));
      sfx('charge');
      this.shockwave(caster.feet(), '#ffd36a', 6, 900);
      await caster.castStart('#ffd36a', { rise: .6, ms: 900, swirl: 160 });
      this.cinema(null);
    }
    const center = targets.reduce((c, f) => c.add(f.feet()), V()).multiplyScalar(1 / Math.max(1, targets.length));
    switch (ability.vfx) {
      case 'knightSpin': {
        await caster.castStart('#ffd36a', { rise: .2, ms: 350 });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1, .08, 8, 64), new THREE.MeshBasicMaterial({ color: hdr('#fff3c4', 2.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        ring.rotation.x = Math.PI / 2;
        ring.position.copy(caster.feet()).add(V(0, 1.2, 0));
        this.scene.add(ring);
        sfx('whoosh');
        const dist = targets.map(f => f.feet().distanceTo(caster.feet()));
        const maxD = Math.max(...dist) + 1;
        const done = new Set();
        const startY = caster.root.rotation.y;
        await tween(800, (k, t) => {
          caster.root.rotation.y = startY + t * Math.PI * 4;
          const r = k * maxD;
          ring.scale.setScalar(r);
          ring.material.opacity = 1 - k * .6;
          targets.forEach((f, i) => {
            if (!done.has(i) && r >= dist[i]) {
              done.add(i);
              sfx('hit');
              this.sparks.burst(f.chest(), 30, { speed: 10, colors: ['#ffffff', '#ffd36a'], life: .4, gravity: 6, len: .04 });
              onHit(i, 0);
            }
          });
        }, ease.outQuad);
        caster.root.rotation.y = caster.facing;
        dispose(ring);
        caster.castEnd();
        break;
      }
      case 'arrowRain': {
        await caster.castStart('#ffd36a', { rise: .1, ms: 350 });
        caster.castEnd();
        const shaftGeo = new THREE.CylinderGeometry(.025, .025, .9, 5);
        const headGeo = new THREE.ConeGeometry(.07, .2, 6);
        const mat = new THREE.MeshStandardMaterial({ color: '#d9c08a', metalness: .3, roughness: .5 });
        const headMat = new THREE.MeshStandardMaterial({ color: '#c9d1da', metalness: .9, roughness: .3 });
        for (let h = 0; h < hits; h++) {
          sfx('whoosh');
          const arrows = [];
          targets.forEach((f, i) => {
            for (let n = 0; n < 7; n++) {
              const a = new THREE.Group();
              a.add(new THREE.Mesh(shaftGeo, mat));
              const head = new THREE.Mesh(headGeo, headMat);
              head.position.y = -.5; head.rotation.x = Math.PI;
              a.add(head);
              const end = f.feet().add(V(rand(-.9, .9), rand(.2, 2), rand(-.8, .8)));
              a.userData = { end, from: end.clone().add(V(4, 12, -2)), delay: rand(0, .35), i };
              a.lookAt(a.userData.end.clone().sub(a.userData.from).normalize());
              a.rotation.x += Math.PI / 2;
              a.position.copy(a.userData.from);
              this.scene.add(a);
              arrows.push(a);
            }
          });
          const landed = new Set();
          await tween(800, (k, t) => {
            for (const a of arrows) {
              const p = Math.min(1, Math.max(0, (t - a.userData.delay) / .55));
              a.position.lerpVectors(a.userData.from, a.userData.end, ease.inQuad(p));
              if (p >= 1 && !landed.has(a.userData.i)) {
                landed.add(a.userData.i);
                sfx('hit');
                this.dust(targets[a.userData.i].feet(), 12, .7);
                onHit(a.userData.i, h);
              }
            }
          }, ease.linear);
          targets.forEach((_, i) => { if (!landed.has(i)) onHit(i, h); });
          await wait(250);
          tween(400, k => arrows.forEach(a => a.scale.setScalar(1 - k))).then(() => arrows.forEach(a => a.removeFromParent()));
        }
        await wait(400);
        shaftGeo.dispose(); headGeo.dispose(); mat.dispose(); headMat.dispose();
        break;
      }
      case 'warCry': {
        caster.posing = true;
        await tween(250, k => caster.arms.forEach(a => { a.pivot.rotation.x = -2.6 * k; }), ease.outQuad);
        this.popText(caster.side, 'POR HONRA!', 'crit');
        sfx('sonic'); sfx('rumble');
        for (let n = 0; n < 5; n++) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(1, .06, 8, 64), new THREE.MeshBasicMaterial({ color: hdr(n % 2 ? '#ffd36a' : '#ff5d5d', 2.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
          ring.rotation.x = Math.PI / 2;
          ring.position.copy(caster.feet()).add(V(0, 1.6, 0));
          this.scene.add(ring);
          tween(900, k => { ring.scale.setScalar(1 + k * 10); ring.material.opacity = 1 - k; }).then(() => dispose(ring));
          this.shake(.3);
          await wait(110);
        }
        targets.forEach((f, i) => { f.squash(.8); onHit(i, 0); });
        await wait(500);
        targets.forEach(f => f.squash(1));
        await tween(250, k => caster.arms.forEach(a => { a.pivot.rotation.x = -2.6 * (1 - k); }));
        caster.posing = false;
        break;
      }
      case 'royalJudgment': {
        caster.castEnd();
        this.darken(true, 500);
        this.tint('#2a1a00', .3, 500);
        const sword = this.makeSword();
        sword.traverse(o => {
          if (o.material?.emissive) { o.material = o.material.clone(); o.material.color.set('#e8edf2'); o.material.emissive.set('#ffd36a'); o.material.emissiveIntensity = .5; }
        });
        sword.rotation.z = Math.PI;
        sword.scale.setScalar(3.4);
        const end = center.clone().add(V(0, 11.5, 0));
        sword.position.copy(end).add(V(0, 20, 0));
        this.scene.add(sword);
        this.cinema(V(center.x + 4, 5, 14), center.clone().add(V(0, 3, 0)));
        sfx('siren'); sfx('incoming');
        const from = sword.position.clone();
        await tween(1100, (k, t) => {
          sword.position.lerpVectors(from, end, k);
          sword.userData.spin(t * 4);
          if (Math.random() < .8) this.particles.emit({ pos: sword.position.clone().add(V(rand(-.5, .5), -6, rand(-.5, .5))), vel: V(0, 4, 0), color: '#ffd36a', color2: '#ffffff', intensity: 2.6, size: rand(.1, .25), life: .5 });
        }, ease.inCubic);
        sfx('bigExplosion'); sfx('slam');
        targets.forEach((_, i) => onHit(i, 0));
        this.impact(center.clone().add(V(0, 1, 0)), 2.5);
        this.explode(center.clone().add(V(0, .8, 0)), { scale: 2.6, colors: ['#ffd36a', '#fff3c4', '#ffffff', '#ff9a2b'] });
        this.shockwave(center, '#ffd36a', 12, 900, 2.6);
        this.decals.add(center, { kind: 'crack', size: 8, life: 10 });
        this.debris(center.clone().setY(.4), 20, { speed: 11, size: .35 });
        this.flash('#fff3c4', .5, 400);
        this.cinema(null);
        await wait(700);
        await tween(500, k => { sword.position.y = end.y + k * 3; sword.scale.setScalar(3.4 * (1 - k)); }, ease.inQuad);
        dispose(sword);
        this.tint(null, 0, 600);
        await this.darken(false, 500);
        break;
      }
      case 'pixelRain': {
        await caster.castStart('#7a2bff', { rise: .3, ms: 400 });
        caster.castEnd();
        const geo = new THREE.BoxGeometry(.3, .3, .3);
        const mats = ['#33006f', '#5a1aff', '#ff1a3c'].map(c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.3 }));
        for (let h = 0; h < hits; h++) {
          sfx('incoming');
          const cubes = [];
          targets.forEach((f, i) => {
            for (let n = 0; n < 8; n++) {
              const c = new THREE.Mesh(geo, mats[n % 3]);
              const end = f.feet().add(V(rand(-1, 1), rand(.2, 2.2), rand(-.8, .8)));
              c.userData = { end, from: end.clone().add(V(rand(-2, 2), 12, rand(-2, 2))), delay: rand(0, .4), i };
              c.position.copy(c.userData.from);
              this.scene.add(c);
              cubes.push(c);
            }
          });
          const landed = new Set();
          await tween(850, (k, t) => {
            for (const c of cubes) {
              const p = Math.min(1, Math.max(0, (t - c.userData.delay) / .5));
              c.position.lerpVectors(c.userData.from, c.userData.end, ease.inQuad(p));
              c.rotation.x += .2; c.rotation.y += .15;
              c.visible = p < 1;
              if (p >= 1 && !c.userData.done) {
                c.userData.done = true;
                this.voxelBurst(c.userData.end, 5, { speed: 4, life: 600 });
                if (!landed.has(c.userData.i)) { landed.add(c.userData.i); sfx('hit'); onHit(c.userData.i, h); }
              }
            }
          }, ease.linear);
          targets.forEach((_, i) => { if (!landed.has(i)) onHit(i, h); });
          cubes.forEach(c => c.removeFromParent());
          await wait(200);
        }
        geo.dispose(); mats.forEach(m => m.dispose());
        break;
      }
      case 'blackHole': {
        await caster.castStart('#7a2bff', { rise: .4, ms: 450 });
        caster.castEnd();
        const at = center.clone().add(V(0, 3.4, 0));
        const hole = new THREE.Mesh(new THREE.SphereGeometry(.8, 32, 20), new THREE.MeshBasicMaterial({ color: '#000000' }));
        const disk = new THREE.Mesh(new THREE.TorusGeometry(1.5, .25, 8, 64), new THREE.MeshBasicMaterial({ color: hdr('#7a2bff', 2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        const disk2 = new THREE.Mesh(new THREE.TorusGeometry(2.1, .08, 6, 64), new THREE.MeshBasicMaterial({ color: hdr('#ff1a3c', 2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        disk.rotation.x = 1.2; disk2.rotation.x = 1.3;
        const hg = new THREE.Group();
        hg.add(hole, disk, disk2);
        hg.position.copy(at);
        hg.scale.setScalar(.01);
        this.scene.add(hg);
        this.darken(true, 400);
        sfx('rumble'); sfx('charge');
        const homes = targets.map(f => f.root.position.clone());
        await tween(1500, (k, t) => {
          hg.scale.setScalar(Math.max(.01, Math.min(1, t * 2.5)));
          disk.rotation.z += .08; disk2.rotation.z -= .05;
          // puxa todo mundo e as partículas da arena para o centro
          targets.forEach((f, i) => {
            f.root.position.lerpVectors(homes[i], at.clone().setY(homes[i].y + t * .8), t * .3);
            f.squash(1 + Math.sin(t * 30 + i) * .06);
          });
          for (let n = 0; n < 5; n++) {
            const off = V(rand(-1, 1), rand(-.6, .6), rand(-1, 1)).normalize().multiplyScalar(rand(3, 6));
            this.particles.emit({ pos: at.clone().add(off), vel: off.clone().multiplyScalar(-1.6), color: '#ffffff', color2: '#7a2bff', intensity: 2.4, size: rand(.06, .14), life: .6 });
          }
          this.shake(.2);
        }, ease.inQuad);
        // colapsa e explode
        sfx('bigExplosion');
        await tween(180, k => hg.scale.setScalar(1 - k * .95), ease.inCubic);
        targets.forEach((f, i) => { f.squash(1); onHit(i, 0); });
        this.flash('#7a2bff', .5, 300);
        this.impact(at, 2.4);
        this.shockwave(center, '#7a2bff', 10, 800, 2.4);
        this.voxelBurst(at, 80, { speed: 10 });
        dispose(hg);
        await tween(450, k => targets.forEach((f, i) => f.root.position.lerpVectors(f.root.position, homes[i], k)), ease.outBack);
        targets.forEach((f, i) => f.root.position.copy(homes[i]));
        await this.darken(false, 400);
        break;
      }
      case 'voidEcho': {
        caster.posing = true;
        await tween(300, k => caster.arms.forEach(a => { a.pivot.rotation.z = a.s * (.14 + 1.2 * k); }), ease.outQuad);
        sfx('sonic'); sfx('rumble');
        const done = new Set();
        const dist = targets.map(f => f.feet().distanceTo(caster.feet()));
        for (let n = 0; n < 4; n++) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(1, .14, 8, 64), new THREE.MeshBasicMaterial({ color: n % 2 ? hdr('#7a2bff', 2.2) : new THREE.Color('#000000'), transparent: true, opacity: .9, blending: n % 2 ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false }));
          ring.rotation.x = Math.PI / 2;
          ring.position.copy(caster.feet()).add(V(0, 1.2, 0));
          this.scene.add(ring);
          tween(1100, k => {
            const r = 1 + k * 12;
            ring.scale.setScalar(r);
            ring.material.opacity = .9 * (1 - k);
            if (n === 0) targets.forEach((f, i) => { if (!done.has(i) && r >= dist[i]) { done.add(i); sfx('hit'); f.squash(.8); onHit(i, 0); this.popText(f.side, '−✦', 'warn'); } });
          }).then(() => dispose(ring));
          await wait(160);
        }
        await wait(800);
        targets.forEach((f, i) => { f.squash(1); if (!done.has(i)) onHit(i, 0); });
        await tween(250, k => caster.arms.forEach(a => { a.pivot.rotation.z = a.s * (1.34 - 1.2 * k); }));
        caster.posing = false;
        break;
      }
      case 'silence': {
        sfx('denied');
        this.screenFilter('grayscale(1) contrast(1.3)', 1500, 700);
        this.darken(true, 200);
        const dots = this.emojiSprite('🤫', 3);
        dots.position.copy(caster.headPos()).add(V(-1.4, 1.2, .5));
        this.scene.add(dots);
        await tween(900, (k, t) => { dots.scale.setScalar(3 + Math.sin(t * Math.PI) * .6); }, ease.linear);
        dispose(dots);
        this.shockwave(center, '#ffffff', 10, 700, 1.6);
        targets.forEach((f, i) => { f.squash(.85); onHit(i, 0); });
        this.impact(center.clone().add(V(0, 1, 0)), 1.4);
        await wait(400);
        targets.forEach(f => f.squash(1));
        await this.darken(false, 500);
        break;
      }
      case 'dimensionCollapse': {
        caster.castEnd();
        this.darken(true, 500);
        this.tint('#14002a', .35, 500);
        this.cinema(V(center.x + 3, 6, 15), center.clone().add(V(0, 3, 0)));
        sfx('rumble'); sfx('siren');
        // o chão vira pixels e sobe num redemoinho
        const geo = new THREE.BoxGeometry(.5, .5, .5);
        const mats = ['#2a2440', '#33006f', '#5a1aff', '#1e003c'].map(c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .8 }));
        const vortex = center.clone().add(V(0, 6, 0));
        const tiles = Array.from({ length: 70 }, (_, i) => {
          const c = new THREE.Mesh(geo, mats[i % 4]);
          const a = rand(0, Math.PI * 2), r = rand(2, 9);
          c.userData = { a, r, y: 0, speed: rand(1.5, 3), delay: rand(0, .35) };
          c.position.set(center.x + Math.cos(a) * r, -.2, center.z + Math.sin(a) * r);
          c.castShadow = true;
          this.scene.add(c);
          return c;
        });
        await tween(2000, (k, t) => {
          for (const c of tiles) {
            const p = Math.min(1, Math.max(0, (t - c.userData.delay) / (1 - c.userData.delay)));
            const a = c.userData.a + p * c.userData.speed * 4;
            const r = c.userData.r * (1 - p * .85);
            c.position.set(vortex.x + Math.cos(a) * r, THREE.MathUtils.lerp(-.2, vortex.y, ease.inOut(p)), vortex.z + Math.sin(a) * r);
            c.rotation.x += .1; c.rotation.y += .07;
          }
          this.shake(.15 + t * .3);
          if (Math.random() < .4) this.particles.emit({ pos: vortex.clone().add(V(rand(-1, 1), rand(-1, 1), rand(-1, 1))), color: '#ffffff', color2: '#7a2bff', intensity: 2.6, size: rand(.1, .3), life: .5 });
        }, ease.linear);
        // a dimensão desaba: cores invertidas e tudo cai em cima do time
        this.screenFilter('invert(1) hue-rotate(180deg) contrast(1.3)', 450, 300);
        sfx('incoming');
        const tops = tiles.map(c => c.position.clone());
        const ends = tiles.map(() => center.clone().add(V(rand(-2.5, 2.5), rand(0, .6), rand(-2, 2))));
        await tween(420, k => tiles.forEach((c, i) => c.position.lerpVectors(tops[i], ends[i], k)), ease.inCubic);
        sfx('bigExplosion'); sfx('slam');
        targets.forEach((_, i) => onHit(i, 0));
        this.impact(center.clone().add(V(0, 1, 0)), 2.6);
        this.flash('#ffffff', .6, 400);
        this.shockwave(center, '#7a2bff', 14, 1000, 2.8);
        this.shockwave(center, '#ff1a3c', 8, 700, 2);
        this.decals.add(center, { kind: 'crack', size: 9, life: 10 });
        this.voxelBurst(center.clone().add(V(0, .5, 0)), 90, { speed: 11 });
        tiles.forEach(c => c.removeFromParent());
        geo.dispose(); mats.forEach(m => m.dispose());
        this.cinema(null);
        await wait(500);
        this.tint(null, 0, 600);
        await this.darken(false, 500);
        break;
      }
      case 'eternalAbyss': {
        caster.castEnd();
        this.darken(true, 500);
        this.tint('#2a0008', .3, 500);
        // dois olhos gigantes se abrem no céu
        const eyeGroup = new THREE.Group();
        const eyeGeo = new THREE.BoxGeometry(1.4, 1.4, .4);
        const eyeMat = new THREE.MeshBasicMaterial({ color: hdr('#ff1a3c', 3) });
        const eyes = [-1, 1].map(s => {
          const e = new THREE.Mesh(eyeGeo, eyeMat);
          e.position.set(s * 2.4, 0, 0);
          e.add(glowSprite('#ff1a3c', 6, 1.2));
          eyeGroup.add(e);
          return e;
        });
        eyeGroup.position.set(center.x + 2, 9, -9);
        this.scene.add(eyeGroup);
        this.cinema(V(center.x, 3, 13), V(center.x + 1, 6, -6));
        sfx('siren'); sfx('rumble');
        await tween(900, (k, t) => eyes.forEach(e => { e.scale.y = Math.max(.02, k); }), ease.outBack);
        this.cinema(null);
        for (let h = 0; h < hits; h++) {
          await Promise.all(targets.map((f, i) => wait(i * 140).then(async () => {
            const eye = eyes[(i + h) % 2].getWorldPosition(V());
            await this.strike(f, '#ff1a3c', { from: eye, thick: 1.6 });
            onHit(i, h);
            this.voxelBurst(f.chest(), 14, { speed: 6, life: 700 });
          })));
          await wait(250);
        }
        await tween(400, k => eyes.forEach(e => { e.scale.y = Math.max(.02, 1 - k); }));
        eyeGroup.removeFromParent(); eyeGeo.dispose(); eyeMat.dispose();
        this.tint(null, 0, 500);
        await this.darken(false, 500);
        break;
      }
      case 'phantomCavalry': {
        caster.castEnd();
        this.darken(true, 400);
        this.tint('#001a2a', .3, 400);
        const ghost = new THREE.MeshBasicMaterial({ color: hdr('#7fe8ff', 1.6), transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false });
        const makeRider = () => {
          const g = new THREE.Group();
          const box = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ghost); m.position.set(x, y, z); g.add(m); return m; };
          box(1.5, .6, .5, 0, 1.2, 0);
          box(.35, .8, .35, .75, 1.6, 0).rotation.z = -.5;
          box(.6, .3, .3, 1.05, 2, 0);
          g.userData.legs = [[-.55, .2], [-.55, -.2], [.5, .2], [.5, -.2]].map(([x, z]) => box(.14, .9, .14, x, .45, z));
          box(.4, .8, .4, -.1, 2, 0);
          const lance = box(2.4, .06, .06, 1.1, 2.1, .25);
          lance.rotation.z = -.1;
          g.add(glowSprite('#7fe8ff', 3, .8));
          return g;
        };
        this.popText(caster.side, 'AVANTE!', 'crit');
        for (let h = 0; h < hits; h++) {
          sfx('rumble'); sfx('whoosh');
          const riders = targets.map((f, i) => {
            const r = makeRider();
            r.rotation.y = Math.PI; // galopam da direita para a esquerda
            r.position.set(10 + i * 1.2, 0, f.feet().z);
            r.userData.i = i;
            this.scene.add(r);
            return r;
          });
          const done = new Set();
          await tween(1100, (k, t) => {
            for (const r of riders) {
              r.position.x = 10 + r.userData.i * 1.2 - k * 22;
              r.position.y = Math.abs(Math.sin(t * 30)) * .15;
              r.userData.legs.forEach((l, n) => { l.rotation.z = Math.sin(t * 40 + n * 1.6) * .6; });
              const f = targets[r.userData.i];
              if (!done.has(r.userData.i) && r.position.x <= f.feet().x + .4) {
                done.add(r.userData.i);
                sfx('hit');
                this.sparks.burst(f.chest(), 30, { speed: 10, colors: ['#ffffff', '#7fe8ff'], life: .4, gravity: 4, len: .04 });
                onHit(r.userData.i, h);
              }
              if (Math.random() < .4) this.smoke.emit({ pos: r.position.clone().add(V(0, .2, 0)), vel: V(1, .5, 0), color: '#9fe8ff', size: .8, life: .7, alpha: .25 });
            }
          }, ease.linear);
          targets.forEach((_, i) => { if (!done.has(i)) onHit(i, h); });
          riders.forEach(r => r.removeFromParent());
        }
        ghost.dispose();
        this.tint(null, 0, 500);
        await this.darken(false, 400);
        break;
      }
      default:
        if (BUG_AOE[ability.vfx]) await BUG_AOE[ability.vfx].call(this, caster, targets, onHit, hits, ability);
        else if (ONYX_AOE[ability.vfx]) await ONYX_AOE[ability.vfx].call(this, caster, targets, onHit, hits, ability);
        else targets.forEach((_, i) => onHit(i, 0));
    }
    if (caster.posing && ability.ult) await caster.castEnd();
  }

  /* ---------------------------------------------------------------- combos em dupla */

  /* O parceiro aparece ao lado (um pouco atrás) de quem chamou o combo. */
  async summonAssist(caster, char) {
    const face = await this.face(char);
    const light = this.sideLights[caster.side];
    const keep = { color: light.color.clone(), intensity: light.intensity };
    const f = new Fighter(this, char, caster.side, face);
    light.color.copy(keep.color);
    light.intensity = keep.intensity;
    const toward = caster.side === 0 ? 1 : -1;
    f.home = caster.home.clone().add(V(-toward * .5, 0, -1.7));
    f.root.position.copy(f.home);
    (this.assists ??= new Set()).add(f);
    f.setDissolve(1, 1);
    sfx('summon');
    this.shockwave(f.feet(), char.colors.secondary, 3, 500);
    await tween(550, (k, t) => {
      f.setDissolve(1 - t, 1);
      for (let n = 0; n < 3; n++) {
        this.particles.emit({ pos: f.root.position.clone().add(V(rand(-.5, .5), t * 2.6, rand(-.4, .4))), vel: V(0, rand(1, 2), 0), color: '#ffffff', color2: char.colors.secondary, intensity: 2.4, size: rand(.06, .14), life: .5 });
      }
    }, ease.outCubic);
    f.setDissolve(0, 1);
    return f;
  }

  async dismissAssist(f) {
    if (!f) return;
    await f.recall();
    this.assists?.delete(f);
  }

  /* Briga de desenho animado: os dois somem numa nuvem de poeira com o alvo. */
  async playFightCloud(a, b, target, hit, hits) {
    const dest = target.feet();
    const runners = [a, b];
    runners.forEach(f => { f.posing = true; });
    const starts = runners.map(f => f.root.position.clone());
    sfx('whoosh');
    await tween(350, k => runners.forEach((f, i) => f.root.position.lerpVectors(starts[i], dest.clone().add(V(i ? .45 : -.45, 0, .4)), k)), ease.inQuad);
    runners.forEach(f => { f.root.visible = false; });
    const words = ['POW!', 'AU AU!', 'NHAC!', 'TOMA!', 'KABUM!', 'SOCORRO!'];
    let k = 0;
    await tween(2200, (kk, t) => {
      for (let n = 0; n < 2; n++) {
        this.smoke.emit({ pos: dest.clone().add(V(rand(-1.2, 1.2), rand(.3, 2.4), rand(-.8, .8))), vel: V(rand(-1, 1), rand(-.3, .6), rand(-.5, .5)), color: '#dcd3c2', size: rand(1, 1.6), life: .6, alpha: .85, grow: .8, lift: 0 });
      }
      if (Math.random() < .4) this.particles.emit({ pos: dest.clone().add(V(rand(-1, 1), rand(.5, 2.2), .8)), color: '#ffffff', color2: '#ffd84a', intensity: 2.2, size: rand(.3, .6), life: .2, kind: 1, spin: 6 });
      if (Math.random() < .15) this.shake(.25);
      if (k < hits && t * hits >= k + .999) {
        hit(); k++;
        sfx('punch');
        this.popText(target.side, pick(words), 'crit');
      }
    }, ease.linear);
    runners.forEach((f, i) => { f.root.visible = true; f.root.position.copy(dest.clone().add(V(i ? .45 : -.45, 0, .4))); });
    await tween(400, k => runners.forEach((f, i) => f.root.position.lerpVectors(dest.clone().add(V(i ? .45 : -.45, 0, .4)), f.home, k)), ease.outCubic);
    runners.forEach(f => { f.posing = false; });
  }

  /* John Doe arremessa o Tuba como uma bola. */
  async tossPlush(thrower, plush, target) {
    plush.posing = true;
    thrower.posing = true;
    await tween(300, k => thrower.arms.forEach(a => { a.pivot.rotation.x = -2.6 * k; }), ease.outQuad);
    const from = plush.root.position.clone();
    const to = target.root.position.clone().add(V(target.side === 0 ? .9 : -.9, 0, .3));
    sfx('whoosh');
    await tween(650, (k, t) => {
      plush.root.position.lerpVectors(from, to, k);
      plush.root.position.y += Math.sin(t * Math.PI) * 3.2;
      plush.body.rotation.x = t * Math.PI * 4;
      thrower.arms.forEach(a => { a.pivot.rotation.x = -2.6 + t * 2.2; });
      this.particles.emit({ pos: plush.root.position.clone().add(V(0, .9, 0)), color: '#ffffff', color2: plush.char.colors.secondary, intensity: 1.6, size: .14, life: .35 });
    }, ease.inOut);
    plush.body.rotation.x = 0;
    thrower.posing = false;
    return { from, to };
  }

  /* Coreografia de cada combo: junta os poderes dos dois. `hit()` aplica um golpe. */
  async playDuo(a, caster, partnerChar, target, onHit) {
    // na batalha de boss o parceiro já está em campo: ele mesmo ajuda
    const onField = [...this.squad].find(f => f !== caster && !f.dead && f.side === caster.side && f.char.id === partnerChar.id);
    const assist = onField || await this.summonAssist(caster, partnerChar);
    const who = id => (baseId(caster.char) === id ? caster : assist);
    const total = a.hits || 1;
    let k = 0;
    const hit = () => { if (k < total) onHit(k++); };
    try {
      switch (a.duo.id) {
        case 'deploy-sv':
          await Promise.all([who('daniel').castStart('#74f0c4'), who('atm').castStart('#ff7a52')]);
          who('daniel').castEnd(); who('atm').castEnd();
          await this.playErpPortal(who('atm'), target, hit);
          await this.meteor(target, { size: 3, ms: 1200, from: V(target.side === 0 ? 6 : -6, 20, -10) });
          hit();
          break;
        case 'auditoria':
          await this.playMeeting(who('paulo'), target, hit);
          await this.playLabelRain(who('atm'), target, hit, 3, ['Auditoria: REPROVADO', 'EnumCódigoTipo.Multa', 'Nota fiscal inválida', 'Prazo vencido']);
          break;
        case 'cracha-executivo':
          await this.playGiantBadge(who('medeiros'), target, hit);
          await this.playCar(who('paulo'), target, hit);
          break;
        case 'pedras-flamejantes':
          await this.playMeteorShower(who('medeiros'), target, hit, total - 1);
          await this.playBoulder(who('lucas'), target);
          hit();
          break;
        case 'cachoeira-furiosa':
          await who('aoki').castStart('#3ec8ff');
          await this.playWaterJet(who('aoki'), target);
          hit();
          who('aoki').castEnd();
          this.debris(target.feet().setY(.6), 10, { speed: 6, size: .35 });
          await this.playTsunami(who('aoki'), target, () => { hit(); this.debris(target.chest(), 14, { speed: 9, size: .4 }); });
          break;
        case 'agua-eletricidade':
          await who('aoki').castStart('#3ec8ff');
          await this.playWaterJet(who('aoki'), target);
          hit();
          who('aoki').castEnd();
          await who('thiago').castStart('#ffd84a');
          await this.darken(true, 300);
          for (let i = 0; i < total - 1; i++) {
            await this.strike(target, i % 2 ? '#9fe8ff' : '#ffd84a', { thick: 1.4, offset: V(rand(-.3, .3), rand(-.2, .2), 0) });
            hit();
            await wait(180);
          }
          who('thiago').castEnd();
          await this.darken(false, 500);
          break;
        case 'carregador-poste':
          await this.playPoleZap(who('thiago'), target, hit);
          await this.phoneRain(target, () => hit(), total - 1);
          this.particles.burst(caster.chest(), 80, { speed: 4, color: '#ffd84a', color2: '#ffffff', size: .14, life: .8, drag: 2, kind: 1, spin: 4 });
          break;
        case 'app-producao':
          await who('altieres').castStart('#ff6a1a');
          who('altieres').castEnd();
          await this.playPhoneBomb(who('altieres'), target);
          hit();
          await this.playBigMeteor(who('daniel'), target, hit);
          break;
        case 'dois-reis':
          await this.playShadowRealm(who('lordv'), target, hit);
          await this.playKingOfWorld(who('floquinho'), target, hit);
          break;
        case 'inimigos-intimos':
          await this.playFightCloud(who('floquinho'), who('tuba'), target, hit, total);
          break;
        case 'brinquedos-vivos': {
          const tuba = who('tuba');
          const jd = who('johndoe');
          const { from } = await this.tossPlush(jd, tuba, target);
          await this.playSharkBite(tuba, target, hit);
          const back = tuba.root.position.clone();
          await tween(450, (kk, t) => {
            tuba.root.position.lerpVectors(back, from, kk);
            tuba.root.position.y = Math.sin(t * Math.PI) * 1.5;
          }, ease.inOut);
          tuba.root.position.copy(tuba.home);
          tuba.posing = false;
          await this.playHundredPunches(jd, target, () => hit(), total - 1);
          break;
        }
        case 'racha-japones':
          // os dois carros apostam corrida até o alvo
          await Promise.all([
            this.playCar(who('paulo'), target, hit),
            wait(350).then(() => this.jdmCar(who('joao'), target, hit, { camera: false })),
          ]);
          break;
        case 'prova-de-calculo':
          await this.playLabelRain(who('lordv'), target, hit, total - 1, ['∫ x² dx = ?', 'lim h→0', 'Δ²f(x) = ?', 'QUESTÃO 7: CALCULE']);
          await this.playFiniteDiff(who('joao'), target, hit);
          break;
        case 'curto-circuito':
          await this.playPoleZap(who('thiago'), target, hit);
          await this.strike(who('alexlei'), '#ffd84a', { thick: 1.2 });
          await this.playCombatBot(who('alexlei'), target, () => {
            hit();
            this.strike(target, '#9fe8ff', { thick: 1.4 });
          });
          hit();
          break;
        case 'firmware-sexta':
          await this.playLabelRain(who('daniel'), target, hit, 1, ['firmware v6.6.6 (sem teste)']);
          await this.playMissileTurret(who('alexlei'), target, hit, 6);
          break;
        case 'mare-alta':
          await this.playTritonWave(who('econogui'), target, hit);
          await this.playTsunami(who('aoki'), target, hit);
          break;
        case 'bolsa-valores':
          await this.playMeeting(who('paulo'), target, hit);
          for (let i = 0; i < total - 1; i++) {
            sfx('hit');
            this.billBurst(target.headPos().add(V(0, 3, 0)), 40, { speed: 3, gravity: 5 });
            await wait(450);
            hit();
            this.impact(target.chest(), .9);
          }
          this.comicText('CRASH', target.headPos().add(V(0, 1.4, .4)), '#ff5d5d', 3.4);
          break;
        case 'tapao-eletrico':
          await who('thiago').castStart('#ffd84a');
          for (let i = 0; i < total - 1; i++) {
            await this.strike(who('leo'), '#ffd84a', { thick: 1.2, offset: V(0, .4, 0) });
            this.sparks.burst(who('leo').chest(), 30, { speed: 9, colors: ['#ffd84a', '#ffffff'], life: .4, gravity: 3, len: .05 });
            await this.strike(target, '#9fe8ff', { thick: 1 });
            hit();
          }
          who('thiago').castEnd();
          await this.playEarSlap(who('leo'), target, () => { hit(); this.strike(target, '#ffd84a', { thick: 1.6 }); });
          break;
        case 'garca-cachoeira':
          await this.playTsunami(who('aoki'), target, hit);
          await this.playCraneKick(who('leo'), target, hit);
          break;
        case 'controle-na-mao':
          await this.playLabelRain(who('lordv'), target, hit, total - 1, ['↑ ↑ ↓ ↓', '← → ← →', 'B  A  START']);
          await this.playKamehameha(who('johndoe'), target, hit);
          break;
        default:
          // combos dos Inéditos: cada passo é o golpe de um dos dois
          for (const [id, vfx, n] of a.duo.steps || []) {
            const fn = POWERS[vfx] || this[`play${vfx[0].toUpperCase()}${vfx.slice(1)}`]; // vale golpe antigo também
            await fn.call(this, who(id), target, hit, n, a);
          }
          hit();
      }
    } finally {
      while (k < total) hit();
      if (onField) {
        onField.posing = false;
        onField.root.position.copy(onField.home);
      } else await this.dismissAssist(assist);
    }
  }

  /* Transformação: a fase 1 dá pau, se desfaz em código e a fase 2 surge. */
  async transform(side, nextChar) {
    const f = this.fighters[side];
    if (!f) return null;
    sfx('siren');
    sfx('error');
    this.tint('#3a0000', .45, 400);
    this.darken(true, 400);
    this.cinema(f.home.clone().add(V(side === 0 ? 2.2 : -2.2, 2.4, 5.5)), f.chest().add(V(0, .6, 0)));
    // chuva de 0 e 1 saindo dele
    const digits = Array.from({ length: 26 }, (_, i) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: digitTexture(i % 2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      sp.scale.setScalar(rand(.3, .6));
      sp.position.copy(f.chest()).add(V(rand(-.6, .6), rand(-1, 1.2), rand(-.4, .4)));
      sp.userData.v = V(rand(-2, 2), rand(1, 4), rand(-1.5, 1.5));
      this.scene.add(sp);
      return sp;
    });
    let last = 0;
    const flying = tween(2600, (k, t) => {
      const dt = t - last; last = t;
      for (const d of digits) { d.position.addScaledVector(d.userData.v, dt * 2.6); d.material.opacity = 1 - t; }
    }, ease.linear).then(() => digits.forEach(d => { d.removeFromParent(); d.material.dispose(); }));
    await f.glitchOut();
    if (this.fighters[side] === f) this.fighters[side] = null;
    this.flash('#ff2a2a', .5);
    const face = await this.face(nextChar);
    const nf = new Fighter(this, nextChar, side, face, f.home);
    this.fighters[side] = nf;
    if (this.squad.delete(f)) this.squad.add(nf);
    this.particles.burst(nf.chest(), 220, { speed: 9, colors: ['#ff2a2a', '#ffffff', '#5a0000'], size: .16, life: 1.2, drag: 2 });
    this.shockwave(nf.feet(), '#ff2a2a', 8, 900);
    this.shake(1.2);
    sfx('bigExplosion');
    await nf.spawn();
    await flying;
    this.cinema(null);
    this.tint(null, 0, 700);
    await this.darken(false, 600);
    return nf;
  }

  async playPhoneBomb(caster, target) {
    const phone = makePhone({ w: .34, h: .7, screen: galaxyScreen });
    const glow = glowSprite('#ff6a1a', .1, 2.5);
    phone.add(glow);
    const from = caster.hand(0).lerp(caster.hand(1), .5).add(V(0, .3, 0));
    const to = target.chest();
    phone.position.copy(from);
    this.scene.add(phone);
    sfx('whoosh');
    const body = phone.children[0].material;
    await tween(750, (k, t) => {
      phone.position.lerpVectors(from, to, k);
      phone.position.y += Math.sin(t * Math.PI) * 2.2;
      phone.rotation.x += .25; phone.rotation.z += .12;
      // esquentando: brilho laranja e fumaça
      body.emissive.setRGB(t * 2.5, t * .6, 0);
      glow.scale.setScalar(.1 + t * 2.2);
      if (Math.random() < .8) this.particles.emit({ pos: phone.position.clone(), vel: V(rand(-.3, .3), rand(.5, 1.2), rand(-.3, .3)), color: t > .5 ? '#ff6a1a' : '#8d8d99', intensity: t > .5 ? 2.4 : .7, size: rand(.2, .4), life: .6, grow: 1 });
    }, ease.inQuad);
    dispose(phone);
    this.explode(to, { scale: 1.3 });
    this.particles.burst(to, 60, { speed: 8, colors: ['#4d8dff', '#ffffff'], size: .08, life: .6, gravity: 8, intensity: 3 });
  }

  /* Celulares caindo em cima do alvo (Galaxy Fold e combo do poste). */
  async phoneRain(target, onHit, hits, blue = '#4d8dff') {
    const falls = [];
    for (let i = 0; i < hits; i++) {
      const phone = makePhone({ w: .5, h: 1, screen: galaxyScreen, color: i % 2 ? '#c9ccd6' : '#16181f', glow: 1.6 });
      const end = target.chest().add(V(rand(-.3, .3), rand(-.2, .2), .3));
      const start = end.clone().add(V(rand(-1.5, 1.5), 9, rand(-1, .5)));
      phone.position.copy(start);
      this.scene.add(phone);
      falls.push(tween(420, k => {
        phone.position.lerpVectors(start, end, k);
        phone.rotation.x += .3; phone.rotation.y += .2;
      }, ease.inQuad).then(() => {
        dispose(phone);
        sfx('punch');
        onHit(i);
        this.particles.burst(end, 70, { speed: 7, colors: [blue, '#ffffff', '#7fd1ff'], size: .1, life: .6, drag: 2, intensity: 3 });
        this.sparks.burst(end, 20, { speed: 9, colors: ['#ffffff', blue], life: .4, gravity: 8, len: .03 });
        this.shockwave(target.feet(), blue, 3.5);
        this.shake(.5);
      }));
      await wait(260);
    }
    await Promise.all(falls);
  }

  async playGalaxyFold(caster, target, onHit, hits) {
    const c = target.feet();
    const blue = caster.char.colors.secondary;
    // tela da atualização (desenhada de novo a cada quadro com o progresso)
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 900;
    const g = canvas.getContext('2d');
    const draw = (pct, text) => {
      const grad = g.createLinearGradient(0, 0, 1024, 900);
      grad.addColorStop(0, '#04103d'); grad.addColorStop(1, '#1d4fd8');
      g.fillStyle = grad; g.fillRect(0, 0, 1024, 900);
      g.fillStyle = '#fff'; g.textAlign = 'center';
      g.font = 'bold 110px sans-serif'; g.fillText('SAMSUNG', 512, 300);
      g.font = '44px sans-serif'; g.fillText(text, 512, 470);
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(162, 560, 700, 30);
      g.fillStyle = '#7fd1ff'; g.fillRect(162, 560, 700 * pct, 30);
      g.fillStyle = '#fff'; g.font = 'bold 56px sans-serif'; g.fillText(`${Math.round(pct * 100)}%`, 512, 690);
      g.font = '32px sans-serif'; g.fillStyle = 'rgba(255,255,255,.7)'; g.fillText('Não desligue o aparelho', 512, 790);
    };
    draw(0, 'Instalando atualização…');
    const halves = [0, .5].map(offset => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.repeat.set(.5, 1);
      tex.offset.x = offset;
      return tex;
    });

    // Galaxy Fold gigante: dois painéis com dobradiça no meio
    const W = 2.4, H = 4.2;
    const frame = new THREE.MeshStandardMaterial({ color: '#16181f', metalness: .8, roughness: .25 });
    const fold = new THREE.Group();
    fold.position.copy(c).add(V(0, 2.8, -1.8));
    const panels = halves.map((tex, i) => {
      const pivot = new THREE.Group();
      const side = i === 0 ? -1 : 1;
      const back = new THREE.Mesh(new THREE.BoxGeometry(W, H, .12), frame);
      back.position.x = side * W / 2;
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(W * .94, H * .95), new THREE.MeshBasicMaterial({ map: tex, color: hdr('#ffffff', 1.1) }));
      screen.position.set(side * W / 2, 0, .065);
      pivot.add(back, screen);
      fold.add(pivot);
      return pivot;
    });
    panels[0].rotation.y = Math.PI * .98; // começa fechado
    fold.scale.setScalar(.01);
    this.scene.add(fold);
    this.darken(true, 400);
    this.tint('#001a4d', .3, 500);
    this.cinema(V(c.x * .3, 4, 13.5), c.clone().add(V(0, 2.4, 0)));
    sfx('charge');
    await tween(500, k => fold.scale.setScalar(Math.max(.01, k)), ease.outBack);
    sfx('whoosh');
    await tween(600, k => { panels[0].rotation.y = Math.PI * .98 * (1 - k); }, ease.outCubic);
    this.shake(.4);

    // barra de progresso enchendo
    let lastPct = -1;
    await tween(1300, (k, t) => {
      const pct = Math.floor(t * 100) / 100;
      if (pct !== lastPct) {
        lastPct = pct;
        draw(t, t < 1 ? 'Instalando atualização…' : 'Reiniciando…');
        halves.forEach(tex => { tex.needsUpdate = true; });
        if (Math.floor(t * 100) % 20 === 0) sfx('click');
      }
    }, ease.inOut);
    draw(1, 'Reiniciando…');
    halves.forEach(tex => { tex.needsUpdate = true; });
    sfx('error');
    this.flash('#7fd1ff', .5);

    await this.phoneRain(target, onHit, hits, blue);
    this.cinema(null);
    await tween(450, k => { panels[0].rotation.y = Math.PI * .98 * k; fold.scale.setScalar(Math.max(.01, 1 - k)); }, ease.inQuad);
    dispose(fold);
    frame.dispose();
    this.tint(null, 0, 600);
    await this.darken(false, 500);
  }

  async playErpPortal(caster, target, onHit) {
    const accent = caster.char.colors.accent;
    const violet = caster.char.colors.secondary;
    const c = target.feet();
    this.darken(true, 500);
    this.tint('#2a0a6a', .3, 500);

    // portal girando acima do alvo
    const portal = new THREE.Group();
    portal.position.copy(c).setY(7.5);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, .14, 12, 96), new THREE.MeshBasicMaterial({ color: hdr(accent, 3) }));
    ring.rotation.x = Math.PI / 2;
    const swirl = this.makeSwirlMaterial(violet, accent);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(2.5, 64), swirl);
    disc.rotation.x = Math.PI / 2;
    portal.add(ring, disc);
    portal.scale.setScalar(.01);
    this.scene.add(portal);
    this.cinema(V(c.x * .3, 5, 14.5), c.clone().add(V(0, 4, 0)));
    sfx('charge');
    await tween(700, (k, t) => { portal.scale.setScalar(Math.max(.01, k)); swirl.uniforms.uTime.value = t * 3; }, ease.outBack);

    // a janela de erro do ERP
    const tex = canvasTexture(1024, 600, (g, w, h) => {
      g.fillStyle = '#d4d0c8'; g.fillRect(0, 0, w, h);
      const bar = g.createLinearGradient(0, 0, w, 0);
      bar.addColorStop(0, '#0a246a'); bar.addColorStop(1, '#3a6ea5');
      g.fillStyle = bar; g.fillRect(0, 0, w, 68);
      g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif';
      g.fillText('SVCompras 6 — Módulo de Compras', 22, 46);
      for (let i = 0; i < 3; i++) {
        g.fillStyle = '#d4d0c8'; g.fillRect(w - 150 + i * 46, 14, 38, 38);
        g.fillStyle = '#000'; g.font = 'bold 26px sans-serif'; g.fillText(['_', '□', '✕'][i], w - 142 + i * 46, 42);
      }
      g.fillStyle = '#c00'; g.beginPath(); g.arc(90, 190, 50, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 12;
      g.beginPath(); g.moveTo(68, 168); g.lineTo(112, 212); g.moveTo(112, 168); g.lineTo(68, 212); g.stroke();
      g.fillStyle = '#000'; g.font = 'bold 40px sans-serif';
      g.fillText('Erro 0x00E7', 170, 160);
      g.font = '30px sans-serif';
      ['EnumCódigoTipo.Indefinido não pode ser', 'convertido para EnumCódigoTipo.Pedido.', 'Deseja fechar o mês mesmo assim?']
        .forEach((l, i) => g.fillText(l, 170, 215 + i * 44));
      ['Sim', 'Sim', 'Fechar o mês'].forEach((b, i) => {
        const x = 220 + i * 230, y = 470, bw = i === 2 ? 260 : 190;
        g.fillStyle = '#d4d0c8'; g.fillRect(x, y, bw, 70);
        g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(x, y, bw, 70);
        g.strokeStyle = '#404040'; g.beginPath(); g.moveTo(x + bw, y); g.lineTo(x + bw, y + 70); g.lineTo(x, y + 70); g.stroke();
        g.fillStyle = '#000'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center';
        g.fillText(b, x + bw / 2, y + 46); g.textAlign = 'left';
      });
    });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 3.05), new THREE.MeshBasicMaterial({ map: tex, color: hdr('#ffffff', .85), transparent: true }));
    win.position.copy(c).add(V(0, 4.2, -3.2));
    win.scale.setScalar(.01);
    this.scene.add(win);
    sfx('error');
    await tween(350, k => win.scale.setScalar(Math.max(.01, k)), ease.outBack);

    // redemoinho de notas fiscais saindo do portal
    const paperTex = canvasTexture(64, 84, (g, w, h) => {
      g.fillStyle = '#f4f4f8'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#2f6bff'; g.fillRect(0, 0, w, 14);
      g.fillStyle = '#999';
      for (let l = 0; l < 6; l++) g.fillRect(8, 22 + l * 8, w - 16 - (l % 2) * 14, 3);
      g.fillStyle = '#222'; g.font = 'bold 12px sans-serif'; g.fillText('NF-e', 8, 80);
    });
    const paperMat = new THREE.MeshBasicMaterial({ map: paperTex, side: THREE.DoubleSide, color: hdr('#ffffff', .9) });
    const papers = Array.from({ length: 50 }, () => {
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(.32, .42), paperMat);
      paper.userData = { a: rand(0, Math.PI * 2), r: rand(1.2, 3.2), y: rand(4, 7.5), spin: rand(2, 5), speed: rand(2, 4) };
      this.scene.add(paper);
      return paper;
    });
    sfx('wave');
    await tween(1400, (k, t) => {
      swirl.uniforms.uTime.value = 2 + t * 6;
      portal.rotation.y += .04;
      for (const paper of papers) {
        const d = paper.userData;
        d.a += .06 * d.speed;
        const r = d.r * (1 - t * .6);
        paper.position.set(c.x + Math.cos(d.a) * r, THREE.MathUtils.lerp(d.y, 1 + d.y * .2, t), c.z + Math.sin(d.a) * r);
        paper.rotation.x += .1 * d.spin * .1;
        paper.rotation.y += .07 * d.spin * .1;
      }
    }, ease.inOut);

    // o raio do fechamento
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.2, 1.7, 7.5, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: hdr(accent, 2.5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    beam.position.copy(c).setY(3.75);
    this.scene.add(beam);
    sfx('thunder');
    await tween(200, k => { beam.material.opacity = k * .85; });
    onHit(0);
    this.explode(target.chest(), { scale: 2, colors: ['#9b6bff', '#5ff0ff', '#ffffff', '#3a1a8a'] });
    for (const paper of papers) {
      paper.userData.v = V(rand(-1, 1), rand(.5, 1.5), rand(-1, 1)).normalize().multiplyScalar(rand(6, 12));
    }
    this.cinema(null);
    let last = 0;
    await tween(900, (k, t) => {
      const dt = t - last; last = t;
      beam.material.opacity = .85 * (1 - t);
      beam.scale.x = beam.scale.z = 1 + t;
      portal.scale.setScalar(Math.max(.01, 1 - t));
      win.scale.setScalar(Math.max(.01, 1 - t));
      for (const paper of papers) {
        paper.position.addScaledVector(paper.userData.v, dt);
        paper.userData.v.y -= 9 * dt;
        paper.rotation.z += .2;
      }
    }, ease.outQuad);
    papers.forEach(paper => { paper.removeFromParent(); paper.geometry.dispose(); });
    paperMat.dispose(); paperTex.dispose();
    [portal, win, beam].forEach(dispose);
    this.tint(null, 0, 700);
    await this.darken(false, 600);
  }

  /* Executa a animação de uma habilidade. `onHit(i)` é chamado em cada impacto. */
  async play(ability, casterSide, targetSide, onHit) {
    const caster = this.fighters[casterSide];
    const target = this.fighters[targetSide];
    const color = ELEMENTS[caster.char.element].color;
    const hits = ability.hits || 1;
    const ult = ability.ult;
    caster.stopEmote(); target?.stopEmote();
    const mark = SCAR_OF[ability.vfx] || (ult && ability.kind === 'attack' ? 'crack' : null);
    if (mark && ability.kind === 'attack') {
      const land = onHit;
      onHit = i => { land(i); if (i === hits - 1 && target) this.scar(target.feet(), mark, ult ? 2.6 : 1.5); };
    }

    if (ult && ability.vfx !== 'duo') {
      // carga: câmera fecha no lançador, que sobe brilhando
      const side = casterSide === 0 ? 1 : -1;
      this.cinema(caster.home.clone().add(V(side * 2.2, 2.4, 4.2)), caster.chest().add(V(0, .9, 0)));
      sfx('charge');
      this.shockwave(caster.feet(), color, 4, 900);
      await caster.castStart(color, { rise: 1.1, ms: 1000, swirl: 200 });
      this.particles.burst(caster.chest(), 160, { speed: 6, colors: [color, '#ffffff'], size: .14, life: .8, drag: 2 });
      this.shake(.5);
      this.cinema(null);
    }

    switch (ability.vfx) {
      case 'punch':
      case 'combo':
        await caster.lunge(target, i => {
          sfx('punch');
          const p = target.chest().add(V(target.side === 0 ? .25 : -.25, 0, .3));
          this.particles.emit({ pos: p.clone(), color: '#ffffff', color2: color, intensity: 4, size: 1.6, life: .18, kind: PT.star, spin: 4 });
          this.particles.burst(p, 50, { speed: 7, colors: [color, '#ffffff'], size: .12, life: .5, drag: 3 });
          this.sparks.burst(p, 26, { speed: 10, colors: ['#ffffff', color], life: .35, gravity: 6, len: .035, up: .5 });
          this.shockwave(target.feet(), color, 3, 400);
          this.dust(target.feet(), 16, .7);
          this.flash('#ffffff', .12, 120);
          onHit(i);
        }, ability.vfx === 'combo' ? hits : 1);
        break;
      case 'sonic':
        await caster.castStart(color);
        caster.castEnd();
        await this.playSonic(caster, target);
        onHit(0);
        break;
      case 'heal':
        await caster.castStart('#5dff9e');
        await this.playHeal(ability.on || caster, ability.glyphs);
        onHit(0);
        await caster.castEnd();
        break;
      case 'shield':
        await caster.castStart(caster.char.colors.secondary);
        sfx('shield');
        (ability.on || caster).setShield(true);
        this.particles.burst((ability.on || caster).chest(), 120, { speed: 5, color: caster.char.colors.secondary, size: .13, life: .7, drag: 2 });
        this.shockwave((ability.on || caster).feet(), caster.char.colors.secondary, 4);
        onHit(0);
        await caster.castEnd();
        break;
      case 'bigMeteor':
        await this.playBigMeteor(caster, target, onHit);
        break;
      case 'poleZap':
        await caster.castStart(color);
        caster.castEnd();
        await this.playPoleZap(caster, target, onHit);
        break;
      case 'poleStorm':
        await this.playPoleStorm(caster, target, onHit, hits);
        break;
      case 'fireball':
        await caster.castStart('#ff7a1a');
        caster.castEnd();
        await this.playFireball(caster, target);
        onHit(0);
        break;
      case 'giantBadge':
        await caster.castStart('#ff5d5d');
        caster.castEnd();
        await this.playGiantBadge(caster, target, onHit);
        break;
      case 'meteorShower':
        await this.playMeteorShower(caster, target, onHit, hits);
        break;
      case 'waterJet':
        await caster.castStart('#3ec8ff');
        await this.playWaterJet(caster, target);
        onHit(0);
        await caster.castEnd();
        break;
      case 'tsunami':
        await this.playTsunami(caster, target, onHit);
        break;
      case 'spikes':
        await caster.castStart('#d9a35b', { rise: .1 });
        caster.castEnd();
        await this.playSpikes(caster, target, onHit);
        break;
      case 'meeting':
        await caster.castStart('#9fd4ff');
        caster.castEnd();
        await this.playMeeting(caster, target, onHit);
        break;
      case 'car':
        await this.playCar(caster, target, onHit);
        break;
      case 'enumRain':
        await caster.castStart(caster.char.colors.accent);
        caster.castEnd();
        await this.playLabelRain(caster, target, onHit, hits, ability.labels || [
          'EnumCódigoTipo.Pedido', 'EnumCódigoTipo.Cotacao', 'EnumCódigoTipo.NotaFiscal',
          'EnumCódigoTipo.Fornecedor', 'EnumCódigoTipo.Indefinido', 'EnumCódigoTipo.Requisicao',
        ]);
        break;
      case 'labelRain':
        await caster.castStart(caster.char.colors.accent);
        caster.castEnd();
        await this.playLabelRain(caster, target, onHit, hits, ability.labels);
        break;
      case 'shadowRealm':
        await this.playShadowRealm(caster, target, onHit);
        break;
      case 'kingOfWorld':
        await this.playKingOfWorld(caster, target, onHit);
        break;
      case 'boulder':
        await caster.castStart('#d9a35b', { rise: .15 });
        caster.castEnd();
        await this.playBoulder(caster, target);
        onHit(0);
        break;
      case 'megaRamp':
        await this.playMegaRamp(caster, target, onHit);
        break;
      case 'sharkBite':
        await caster.castStart('#ff5a1a', { rise: .2 });
        caster.castEnd();
        await this.playSharkBite(caster, target, onHit);
        break;
      case 'sharkAttack':
        await this.playSharkAttack(caster, target, onHit);
        break;
      case 'duo':
        await this.playDuo(ability, caster, ability.partnerChar, target, onHit);
        break;
      case 'hundredPunches':
        await this.playHundredPunches(caster, target, onHit, hits);
        break;
      case 'kamehameha':
        await this.playKamehameha(caster, target, onHit);
        break;
      case 'systemRestore':
        await this.playSystemRestore(caster, target, onHit);
        break;
      case 'moonThrow':
        await this.playMoonThrow(caster, target, onHit);
        break;
      case 'phoneBomb':
        await caster.castStart('#ff6a1a');
        caster.castEnd();
        await this.playPhoneBomb(caster, target);
        onHit(0);
        break;
      case 'galaxyFold':
        await this.playGalaxyFold(caster, target, onHit, hits);
        break;
      case 'miguel':
        await this.playMiguel(caster, target, onHit);
        break;
      case 'finiteDiff':
        await this.playFiniteDiff(caster, target, onHit);
        break;
      case 'dimensionSword':
        await this.playDimensionSword(caster, target, onHit);
        break;
      case 'droneSwarm':
        await this.playDroneSwarm(caster, target, onHit, hits);
        break;
      case 'combatBot':
        await this.playCombatBot(caster, target, onHit);
        break;
      case 'missileTurret':
        await this.playMissileTurret(caster, target, onHit, hits);
        break;
      case 'phoenixMecha':
        await this.playPhoenixMecha(caster, target, onHit);
        break;
      case 'tritonWave':
        await this.playTritonWave(caster, target, onHit);
        break;
      case 'itDepends':
        await this.playItDepends(caster, target, onHit, ability.outcome);
        break;
      case 'moneyPrinter':
        await this.playMoneyPrinter(caster, target, onHit);
        break;
      case 'earSlap':
        await this.playEarSlap(caster, target, onHit);
        break;
      case 'footStomp':
        await this.playFootStomp(caster, target, onHit);
        break;
      case 'pinch':
        await this.playPinch(caster, target, onHit, hits);
        break;
      case 'craneKick':
        await this.playCraneKick(caster, target, onHit);
        break;
      case 'voidTendril':
        await this.playVoidTendril(caster, target, onHit);
        break;
      case 'crimsonGaze':
        await this.playCrimsonGaze(caster, target, onHit);
        break;
      case 'fragment':
        await this.playFragment(caster, target, onHit);
        break;
      case 'voidMaw':
        await this.playVoidMaw(caster, target, onHit);
        break;
      case 'erase':
        await this.playErase(caster, target, onHit);
        break;
      case 'knightSlash':
        await this.playKnightStrike(caster, target, onHit, false);
        break;
      case 'knightCharge':
        await this.playKnightStrike(caster, target, onHit, true);
        break;
      case 'lightSpear':
        await this.playLightSpear(caster, target, onHit);
        break;
      case 'royalBanner':
        await this.playRoyalBanner(caster, onHit);
        break;
      case 'erpPortal':
        await this.playErpPortal(caster, target, onHit);
        break;
      default:
        // golpes dos Inéditos ficam em powers.js
        if (POWERS[ability.vfx]) await POWERS[ability.vfx].call(this, caster, target, onHit, hits, ability);
        else onHit(0);
    }
    if (ult && caster.posing) await caster.castEnd();
  }
}

Object.assign(Arena.prototype, PowerTools, StageParts);
Object.assign(POWERS, BUG_POWERS, ONYX_POWERS, NEW_POWERS);
