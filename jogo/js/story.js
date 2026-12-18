/* ==========================================================================
   Modo História: A Crônica da Coroa Quebrada.

   Uma campanha de ~1 hora em 12 capítulos + 2 secretos, com qualquer uma das
   28 cartas como protagonista. As lutas são "Turbo" (65% da vida, começa com
   4✦ e ganha +3✦ por turno). Quem seria chefe de capítulo e foi escolhido
   como herói vira uma Sombra de Obsidiana no capítulo dele.

   Cada capítulo é uma função: cenas (cutscene com diálogo, escolhas e falas do
   Onyx em letras vermelhas) e lutas (fight do X1 ou bossBattle). Três Selos
   abertos em escolhas da campanha liberam a Adega e o Onyx Exaltado.
   O Onyx é um chefe original deste jogo.
   ========================================================================== */

import './storyarenas.js';
import { byId, bossById, photoUrl, addStoryCard } from './data.js';
import { award } from './stats.js';
import { grantSkin } from './skins.js';
import { sfx } from './sfx.js';
import { music } from './music.js';

const KEY = 'duelo-historia';
const UNLOCK_KEY = 'duelo-historia-chefes';
const esc = s => String(s ?? '').replace(/[<>&"']/g, '');

/* ---------------------------------------------------------------- personalidades */

const PERSONA = {
  daniel: 'caotico', thiago: 'caotico', medeiros: 'honrado', aoki: 'honrado', paulo: 'ambicioso', atm: 'pragmatico',
  lordv: 'ambicioso', floquinho: 'animal', altieres: 'caotico', lucas: 'caotico', tuba: 'animal', johndoe: 'caotico',
  joao: 'pragmatico', leo: 'honrado', econogui: 'ambicioso', alexlei: 'pragmatico', anderson: 'caotico', zica: 'ambicioso',
  marreta: 'honrado', duda: 'ambicioso', vovo: 'pragmatico', capi: 'pragmatico', tique: 'pragmatico', conde: 'honrado',
  chef: 'ambicioso', sucata: 'caotico', astra: 'ambicioso', tussy: 'honrado',
};
const PERSONA_NAME = { ambicioso: 'Ambicioso', caotico: 'Caótico', honrado: 'Honrado', pragmatico: 'Pragmático', animal: 'Animal (fala por tradução)' };

const LINES = {
  ambicioso: {
    open: 'Quem imprimiu esse decreto quer a arena inteira. Pena: ela já tem dono. Eu.',
    refuse: 'Peão de banco? Eu não trabalho pra ninguém. Eu compro o banco.',
    accept: 'Fechado. Mas no dia em que eu cobrar, você paga com juros.',
    truth: 'Último desejo anotado. Eu termino o serviço que você não terminou.',
    betray: 'Traição? Respeito o movimento. Agora deixa eu te mostrar o preço dele.',
    onyx: 'Código primeiro? Ótimo. Todo sistema velho um dia é desligado.',
    ready: 'Vamos acabar logo com isso. Tenho um império pra montar.',
    win: 'Coroa no chão é coroa sem dono. Alguém anota aí o meu nome.',
  },
  caotico: {
    open: 'Um decreto anônimo às 17h59 de sexta? Isso aí é bug. E bug eu resolvo na porrada.',
    refuse: 'Financiar? Mano, eu nem sei o que é centro de custo. Passo.',
    accept: 'Dinheiro de graça? Opa. Isso nunca deu errado na história.',
    truth: 'Calma, calma, fala de novo, eu tava printando a tela!',
    betray: 'SÉRIO?! Eu dividi o meu salgado com você!',
    onyx: 'Deus insano versão 0.1... então você é o código legado. Vou te dar um rm -rf.',
    ready: 'Bora! Se der errado a gente culpa o estagiário.',
    win: 'Alguém salva o jogo! Ctrl+S! CTRL+S!',
  },
  honrado: {
    open: 'Alguém está jogando os parças uns contra os outros. Eu vou achar quem foi.',
    refuse: 'A minha lealdade não está à venda. Guarda o seu dinheiro.',
    accept: 'Aceito... por enquanto. Mas não derrubo ninguém pelas costas.',
    truth: 'Eu escuto. Ninguém deve morrer sem ser ouvido.',
    betray: 'Você vendeu os seus amigos. Não existe moeda que pague isso.',
    onyx: 'Você apagou quem brilhava mais que você. Hoje alguém vai brilhar na sua cara.',
    ready: 'Em guarda.',
    win: 'Acabou. Ninguém mais manda nos parças pelo medo.',
  },
  pragmatico: {
    open: 'Decreto sem assinatura e energia sumindo da rede. É só seguir o dinheiro.',
    refuse: 'Dinheiro seu deixa rastro. Prefiro não aparecer na sua planilha.',
    accept: 'Proposta razoável. Anotado: você também me deve as informações.',
    truth: 'Repete devagar. Cada palavra sua é uma pista.',
    betray: 'Era questão de tempo. Eu só não tinha calculado que seria hoje.',
    onyx: 'Mil versões apagadas e nenhuma testada. É por isso que você vai cair.',
    ready: 'Plano simples: bater até cair.',
    win: 'Processo encerrado. Reiniciando o mundo... limpo.',
  },
  animal: {
    open: '{A} {A}! (Tradução: quem mexeu na minha arena vai pagar com petisco e lágrima.)',
    refuse: '{A}! (Tradução: assinem minha renúncia agora. Eu não sou peão de ninguém.)',
    accept: '{A}... (Tradução: aceito, mas só porque tem biscoito no contrato.)',
    truth: '{a}... (Tradução: eu fico. Eu escuto. Pode falar.)',
    betray: '{A}!! (Tradução: eu sabia. Nunca confie em quem não faz carinho em bicho.)',
    onyx: '{A}{A}{A}! (Tradução: senta. Fica. Cai.)',
    ready: '{A}! (Tradução: bora.)',
    win: '{A}! {A}! {A}! (Tradução: quem é o bom garoto? EU, que derrubei um deus.)',
  },
};
const ANIMAL_SOUND = { floquinho: ['AU', 'au'], tuba: ['GRRR', 'grrr'] };

/* ---------------------------------------------------------------- capítulos */

const CHAPTERS = [
  { id: 'orla', n: 1, act: 'Ato I · Sangue no Centro de Custo', name: 'O Cartel da Orla e o Apagão', place: 'Píer da Orla Neon', theme: 'pier' },
  { id: 'motim', n: 2, act: 'Ato I · Sangue no Centro de Custo', name: 'Motim na Obra e Caça ao Rei', place: 'Cachoeira do Lucas → Trono do Floquinho', theme: 'cachoeira' },
  { id: 'reuniao', n: 3, act: 'Ato I · Sangue no Centro de Custo', name: 'A Reunião Sem Pauta', place: 'Escritório do SVCompras', theme: 'escritorio' },
  { id: 'banquete', n: 4, act: 'Ato II · A Farsa dos Dois Tronos', name: 'O Banquete das Cinzas', place: 'Cozinha Vulcânica & Ferro-Velho', theme: 'fornalha' },
  { id: 'reis', n: 5, act: 'Ato II · A Farsa dos Dois Tronos', name: 'Os Dois Reis e o Punhal', place: 'Quarto Gamer do Lord V', theme: 'gamer' },
  { id: 'inquisidor', n: 6, act: 'Ato II · A Farsa dos Dois Tronos', name: 'A Lâmina do Inquisidor', place: 'Arena Cósmica (fraturada)', theme: 'cosmo' },
  { id: 'laboratorio', n: 7, act: 'Ato III · O Firewall que Sangra', name: 'Guerra de Laboratório', place: 'Escritório do SVCompras (em ruínas)', theme: 'escritorio' },
  { id: 'massacre', n: 8, act: 'Ato III · O Firewall que Sangra', name: 'O Massacre do Bug do Sistema', place: 'Espaço Digital Corrompido', theme: 'gamer' },
  { id: 'arquiteto', n: 9, act: 'Ato III · O Firewall que Sangra', name: 'O Arquiteto Esquecido', place: 'Arena Cósmica → o céu racha', theme: 'cosmo' },
  { id: 'vazio', n: 10, act: 'Ato IV · A Marcha do Deus Insano', name: 'A Queda do Noob e o Despertar do Vazio', place: 'Torre das Engrenagens Quebradas', theme: 'engrenagens' },
  { id: 'traicao', n: 11, act: 'Ato IV · A Marcha do Deus Insano', name: 'A Traição na Porta do Castelo', place: 'Portões do Castelo de Obsidiana', theme: 'castelo' },
  { id: 'castelo', n: 12, act: 'Ato IV · A Marcha do Deus Insano', name: 'A Queda do Castelo', place: 'Castelo de Obsidiana', theme: 'castelo' },
  { id: 'adega', n: 13, act: 'Ato V · A Adega Celestial', name: 'A Descida à Adega', place: 'A Adega Celestial', theme: 'santuario', secret: true },
  { id: 'exaltado', n: 14, act: 'Ato V · A Adega Celestial', name: 'Onyx Exaltado', place: 'Santuário Celestial', theme: 'santuario', secret: true },
];

const SEALS = [
  { id: 'recusa', icon: '✋', name: 'Selo da Recusa', desc: 'Recusar o suborno do EconoGui no Capítulo 1.', ok: s => s.recusa },
  { id: 'verdade', icon: '📜', name: 'Selo da Verdade', desc: 'Ouvir as últimas palavras do Honrado sem pular (Cap. 6) e aceitar o fio da Vovó Nita (Cap. 4).', ok: s => s.honrado && s.nita },
  { id: 'tempo', icon: '⏳', name: 'Selo do Tempo', desc: 'Aceitar a Engrenagem da Meia-Noite e vencer o John Doe Corrompido sem cartas de cura (Cap. 10).', ok: s => s.engrenagem && s.semCura },
];

/* As lutas da campanha: Turbo. */
const TURBO = { icon: '⚡', name: 'Turbo', desc: 'Modo História: 65% da vida, começa com 4✦ e ganha +3✦ por turno' };
const turbo = (extra = {}) => ({ start: 4, perTurn: 1, hp: .65, mods: {}, ...extra, rules: [TURBO, ...(extra.rules || [])] });
const bossMod = (extra = {}) => ({ start: 4, perTurn: 1, mods: {}, ...extra, rules: [{ icon: '⚡', name: 'Turbo', desc: 'Começa com 4✦ e ganha +3✦ por turno' }, ...(extra.rules || [])] });

/* ==========================================================================
   createStory(g): g traz o que o game.js empresta (ver game.js → createStory).
   ========================================================================== */

export function createStory(g) {
  const { $, arena, ABORT } = g;
  let save = load();
  let unlockedBosses = loadUnlocks();
  let cs = null; // a cutscene aberta: { el, next, skip }
  let run = 0, campaign = 0;

  function load() {
    try { return { seals: {}, done: [], endings: [], ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { seals: {}, done: [], endings: [] }; }
  }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* sem storage */ } };
  function loadUnlocks() { try { return JSON.parse(localStorage.getItem(UNLOCK_KEY) || '[]'); } catch { return []; } }
  const unlocked = id => unlockedBosses.includes(id);
  function unlockBoss(id) {
    if (unlocked(id)) return;
    unlockedBosses.push(id);
    try { localStorage.setItem(UNLOCK_KEY, JSON.stringify(unlockedBosses)); } catch { /* sem storage */ }
  }

  const sealsOk = () => SEALS.every(s => s.ok(save.seals));
  const secretOpen = () => save.done.includes('castelo') && sealsOk();
  const chapterById = id => CHAPTERS.find(c => c.id === id);
  const nextChapter = () => CHAPTERS.find(c => !save.done.includes(c.id) && (!c.secret || secretOpen()));
  const canPlay = c => save.done.includes(c.id) || c === nextChapter();

  /* ---------------------------------------------------------------- elenco do herói */

  const hero = () => save.hero;
  const shadows = new Map();
  /* Quem faz o papel de `id` nesta campanha: o próprio, ou a Sombra de Obsidiana se for o herói. */
  function cast(id) {
    if (id !== hero() || !byId(id)) return id;
    if (!shadows.has(id)) {
      const c = byId(id);
      shadows.set(id, addStoryCard({
        ...c, id: `sombra-${id}`, name: `Sombra de ${c.name}`, title: 'Clone de Obsidiana forjado por Onyx', hidden: true, storyShadow: true,
        look: { ...c.look, shade: true }, colors: { ...c.colors, primary: '#1a0a14', secondary: '#ff2a4a', accent: '#ffd0d8' },
      }).id);
    }
    return shadows.get(id);
  }
  /* Um aliado que não seja o herói (o primeiro da lista que sobrar). */
  const ally = (...ids) => ids.find(id => id !== hero() && byId(id)) || 'capi';
  const traitor = () => (hero() === 'econogui' ? 'duda' : 'econogui');
  const STORY_NAMES = { johndoe2: 'John Doe Corrompido' };
  const nameOf = id => (id === 'hero' ? byId(hero()).name : STORY_NAMES[id] || byId(id)?.name || bossById(id)?.name || id);
  function faceOf(id) {
    if (id === 'hero') id = hero();
    const c = byId(id) || bossById(id);
    return c ? photoUrl(c) : '';
  }
  function line(key) {
    const kind = PERSONA[hero()] || (byId(hero())?.custom ? 'caotico' : 'pragmatico');
    const [A, a] = ANIMAL_SOUND[hero()] || ['AU', 'au'];
    return LINES[kind][key].replace(/\{A\}/g, A).replace(/\{a\}/g, a);
  }
  const H = key => ({ s: 'hero', text: line(key) });

  /* ---------------------------------------------------------------- cutscene */

  function overlay() {
    if (cs) return cs;
    const el = document.createElement('div');
    el.className = 'cutscene';
    el.innerHTML = `
      <div class="cs-bar is-top"></div><div class="cs-bar is-bottom"></div>
      <div class="cs-title" hidden><small></small><span></span><b></b><em></em></div>
      <div class="cs-seal" hidden></div>
      <div class="cs-box" hidden>
        <div class="cs-face"><img alt=""></div>
        <div class="cs-body"><b class="cs-name"></b><p class="cs-line"></p><div class="cs-choices"></div></div>
      </div>
      <div class="cs-tools">
        <button class="btn cs-skip" type="button">Pular cena ⏭</button>
      </div>
      <span class="cs-hint">Clique, Espaço ou Enter para avançar</span>`;
    document.body.append(el);
    document.body.classList.add('in-cutscene');
    cs = { el, next: null, skipping: false, skipped: false, pending: [] };
    const advance = () => { const f = cs?.next; if (f) { cs.next = null; f(); } };
    el.addEventListener('click', e => { if (!e.target.closest('button')) advance(); });
    el.querySelector('.cs-skip').addEventListener('click', () => { sfx('click'); cs.skipping = true; cs.skipped = true; advance(); });
    cs.key = e => {
      if (!cs || el.querySelector('.cs-choices').childElementCount) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); advance(); }
      if (e.key === 'Escape') el.querySelector('.cs-skip').click();
    };
    document.addEventListener('keydown', cs.key);
    return cs;
  }
  function closeOverlay() {
    if (!cs) return;
    document.removeEventListener('keydown', cs.key);
    for (const reject of cs.pending) reject(ABORT);
    cs.el.remove();
    cs = null;
    document.body.classList.remove('in-cutscene');
  }
  function close() { run++; campaign++; closeOverlay(); }

  /* Espera um clique (ou o tempo, no autoplay). */
  function waitClick(ms = 0) {
    const o = overlay(), my = run;
    if (o.skipping) return Promise.resolve();
    return new Promise((resolve, reject) => {
      o.pending.push(reject);
      const done = () => { clearTimeout(timer); o.pending = o.pending.filter(r => r !== reject); my === run ? resolve() : reject(ABORT); };
      const timer = g.auto() ? setTimeout(done, 90) : ms ? setTimeout(done, ms) : 0;
      o.next = done;
    });
  }

  async function typeLine(p, text) {
    const o = overlay();
    p.textContent = '';
    if (o.skipping || g.auto()) { p.textContent = text; return; }
    let i = 0, stop = false;
    o.next = () => { stop = true; };
    while (i < text.length && !stop) {
      i = Math.min(text.length, i + 2);
      p.textContent = text.slice(0, i);
      if (i % 8 === 0) sfx('blip');
      await new Promise(r => setTimeout(r, 24));
    }
    p.textContent = text;
    o.next = null;
  }

  async function stage(st) {
    const my = run;
    if (st.theme) arena.setTheme(st.theme);
    for (const [side, id] of [[0, st.l], [1, st.r]]) {
      if (id === undefined) continue;
      if (id === null) { arena.fighters[side]?.remove(); arena.fighters[side] = null; continue; }
      const who = id === 'hero' ? hero() : cast(id);
      const c = byId(who) || bossById(who);
      if (c) await arena.placeFighter(side, c);
      if (my !== run) throw ABORT;
    }
  }

  /* Roda uma lista de passos. Devolve false se o jogador pulou a cena. */
  async function scene(steps) {
    const o = overlay(), my = run;
    music.play('story');
    o.skipping = false;
    o.skipped = false;
    const box = o.el.querySelector('.cs-box'), title = o.el.querySelector('.cs-title'), seal = o.el.querySelector('.cs-seal');
    for (const st of steps.filter(Boolean)) {
      if (my !== run) throw ABORT;
      if (st.a && st.s === hero()) continue; // fala de aliado que é o próprio herói: não acontece
      if (st.l !== undefined || st.r !== undefined || st.theme) { await stage(st); if (!st.text && !st.s) continue; }
      if (st.fx) {
        if (st.fx === 'shake') { arena.shake(st.amount || .9); sfx('rumble'); }
        if (st.fx === 'flash') { arena.flash(st.color || '#ffffff', .8, 500); sfx('thunder'); }
        if (st.fx === 'dark') arena.darken(true, 600);
        if (st.fx === 'light') arena.darken(false, 600);
        if (st.fx === 'red') arena.tint('#ff1030', .28, 700);
        if (st.fx === 'clear') arena.tint(null, 0, 700);
        if (st.fx === 'betray') music.stinger('betray');
        continue;
      }
      if (st.title) {
        box.hidden = true;
        const [act, chap, name, place] = st.title;
        title.querySelector('small').textContent = act;
        title.querySelector('span').textContent = chap;
        title.querySelector('b').textContent = name;
        title.querySelector('em').textContent = place;
        title.hidden = false;
        title.classList.remove('is-in'); void title.offsetWidth; title.classList.add('is-in');
        sfx('chapter');
        await waitClick(3200);
        title.hidden = true;
        o.skipping = false; // pular o título não pula a cena inteira
        continue;
      }
      if (st.seal) {
        const s = SEALS.find(x => x.id === st.seal);
        box.hidden = true;
        seal.innerHTML = `<i>${s.icon}</i><b>${s.name}</b><small>${st.text || 'Selo de Rebelião conquistado'}</small>`;
        seal.hidden = false;
        sfx('seal');
        const was = o.skipping; o.skipping = false;
        await waitClick(2600);
        o.skipping = was;
        seal.hidden = true;
        continue;
      }
      if (st.onyx) {
        if (o.skipping) continue;
        box.hidden = true;
        g.bossVoice(st.onyx, st.who || 'Onyx');
        arena.shake(.5);
        await waitClick(3400);
        continue;
      }
      if (o.skipping && !st.must) continue;
      // fala normal (s: id do personagem, 'hero', ou nada = narrador; code: linha de terminal)
      const id = st.s === 'hero' ? 'hero' : st.s ? (st.a ? st.s : cast(st.s)) : null;
      box.hidden = false;
      box.className = `cs-box${st.code ? ' is-code' : ''}${!id ? ' is-narrator' : ''}${st.s === 'onyx' ? ' is-onyx' : ''}`;
      const img = box.querySelector('img');
      const face = id ? faceOf(id) : '';
      if (face) img.src = face; else img.removeAttribute('src');
      box.querySelector('.cs-name').textContent = st.code ? 'TERMINAL' : id ? nameOf(id) : (st.name || 'Narração');
      await typeLine(box.querySelector('.cs-line'), st.text);
      if (my !== run) throw ABORT;
      await waitClick();
    }
    box.hidden = true;
    return !o.skipped;
  }

  /* Uma escolha dentro da cutscene. */
  function choose(question, options, speaker = null) {
    const o = overlay(), my = run;
    o.skipping = false;
    const box = o.el.querySelector('.cs-box');
    box.hidden = false;
    box.className = `cs-box is-choice${speaker ? '' : ' is-narrator'}`;
    const img = box.querySelector('img');
    const face = speaker ? faceOf(speaker === 'hero' ? 'hero' : cast(speaker)) : '';
    if (face) img.src = face; else img.removeAttribute('src');
    box.querySelector('.cs-name').textContent = speaker ? nameOf(speaker === 'hero' ? 'hero' : cast(speaker)) : 'Decisão';
    box.querySelector('.cs-line').textContent = question;
    const list = box.querySelector('.cs-choices');
    list.innerHTML = '';
    sfx('choice');
    return new Promise((resolve, reject) => {
      o.pending.push(reject);
      options.forEach((op, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn cs-choice';
        b.innerHTML = `${esc(op.label)}${op.hint ? `<small>${esc(op.hint)}</small>` : ''}`;
        b.addEventListener('click', () => {
          sfx('click');
          list.innerHTML = '';
          box.hidden = true;
          o.pending = o.pending.filter(r => r !== reject);
          my === run ? resolve(op.value) : reject(ABORT);
        });
        list.append(b);
        if (i === 0) setTimeout(() => b.focus(), 50);
      });
      if (g.auto()) setTimeout(() => list.firstElementChild?.click(), 150);
    });
  }

  /* ---------------------------------------------------------------- lutas */

  function fresh(boss = false) {
    closeOverlay();
    document.querySelector('.boss-voice')?.remove();
    document.querySelectorAll('.screen').forEach(x => { x.hidden = true; });
    const r = g.beginBattle(boss ? 'boss' : 'story', { story: true });
    g.game.replay = open;
    run++;
    return r;
  }
  /* Abre o palco de uma cena: arena limpa, sem HUD. */
  function setStage(theme) {
    const r = fresh();
    $('#hud').hidden = true;
    arena.setTheme(theme);
    overlay();
    return r;
  }

  async function duel({ theme, team = [], foes, foeTune = null, events = null, mod = {}, intro }) {
    const r = fresh();
    const mine = [hero(), ...team.filter(id => id !== hero())];
    const enemy = foes.map(cast);
    const winner = await g.fight(r, {
      theme, mod: turbo(mod), events, intro,
      sides: [
        { name: nameOf('hero'), isMe: true, team: mine, loadout: { [hero()]: save.loadout?.[hero()] || [] }, outfit: save.outfit || {} },
        { name: enemy.map(nameOf).join(' & '), isCPU: true, team: enemy, loadout: {}, tune: foeTune },
      ],
    });
    g.check(r);
    return winner === 0;
  }

  async function bossFight({ boss, theme, squad = [], tune = null, mod = {}, squadTune = null, roundLimit = 0, intro = null }) {
    const r = fresh(true);
    const team = [hero(), ...squad.filter(id => id !== hero())].slice(0, 3);
    const won = await g.bossBattle(r, {
      bossId: boss, theme, team, loadout: { [hero()]: save.loadout?.[hero()] || [] }, outfit: save.outfit || {},
      mod: bossMod(mod), tune, squadTune, story: true, roundLimit, intro,
    });
    g.check(r);
    return won;
  }

  /* ---------------------------------------------------------------- roteiro */

  const T = c => ({ title: [c.act, c.n > 12 ? (c.n === 14 ? 'Capítulo Final' : 'Capítulo 13 · Secreto') : `Capítulo ${c.n}`, c.name, c.place] });

  const SCRIPT = {
    async orla(c) {
      setStage('cosmo');
      await scene([
        { title: ['Prólogo', 'Modo História', 'A Crônica da Coroa Quebrada', 'Sexta-feira, 17h59'] },
        { text: 'Sexta-feira, 17h59. Um decreto anônimo aparece ao mesmo tempo em todos os sistemas do SVCompras.' },
        { code: true, text: '> DECRETO_FINAL: apenas uma facção sobreviverá ao Fechamento do Ano.' },
        { text: 'O poder das cartas não se divide mais. Quem derrubar um rival absorve as autorizações dele no sistema.' },
        { text: 'Em minutos, não existem mais amigos. Existem três blocos armados disputando o mundo.' },
        { theme: 'pier', l: 'hero', r: 'zica' },
        T(c),
        H('open'),
        { s: 'duda', text: 'Mais rápido com essas caixas! Energia desviada não espera a polícia chegar.' },
        { s: 'econogui', text: 'Cada caixa vale três vezes mais depois do decreto. Que bela sexta-feira.' },
        { s: 'zica', text: 'Entrega blindada pros dois lados pelo triplo do preço. E aí, quer rastrear o remetente? Vai ter que me alcançar.' },
        { s: 'aoki', a: true, text: 'Vocês sujaram o oceano com óleo e faísca! Alguém vai pagar por isso.' },
      ]);
      if (!await duel({ theme: 'pier', foes: ['zica'], intro: ['Luta 1', 'Pegue a Zica antes que ela fuja com as caixas'] })) return false;

      setStage('pier');
      await scene([
        { l: 'hero', r: 'econogui' },
        { s: 'zica', text: 'Tá bom, tá bom! O remetente é graúdo. Pergunta pro engravatado ali.' },
        { s: 'econogui', text: 'Cada um por si é prejuízo. Derrube o eletricista e a entregadora que eu financio o seu caminho até o topo.' },
      ]);
      const bribe = await choose('O EconoGui estende um contrato brilhando de ✦. O que você faz?', [
        { label: 'Recusar o suborno', hint: 'Ninguém compra você', value: 'recusa' },
        { label: 'Aceitar o dinheiro', hint: 'Por enquanto...', value: 'aceita' },
      ], 'econogui');
      save.choices = { ...save.choices, suborno: bribe };
      save.seals.recusa = bribe === 'recusa';
      store();
      await scene([
        H(bribe === 'recusa' ? 'refuse' : 'accept'),
        bribe === 'recusa' ? { seal: 'recusa', text: 'Você não virou peão de ninguém' } : null,
        bribe === 'recusa'
          ? { s: 'econogui', text: 'Que pena. Investimento recusado vira passivo. Duda, Anderson: liquidem.' }
          : { s: 'econogui', text: 'Ótimo. Primeiro serviço: sobreviver à emboscada que eu já tinha pago contra você.' },
        { l: ally('aoki', 'lucas'), r: 'duda' },
        { s: ally('aoki', 'lucas'), a: true, text: 'Eu cubro o seu flanco. Depois a gente acerta quem limpa o mar.' },
        { s: 'anderson', text: 'Ninguém corta a MINHA gambiarra do transformador!' },
      ]);
      if (!await duel({
        theme: 'pier', team: [ally('aoki', 'lucas')], foes: ['duda', 'anderson'], intro: ['Luta 2', 'Emboscada no píer'],
        events: [{ round: 3, kind: 'zap', side: 'both', amount: 14, text: 'O Thiago derrubou o poste!', sub: 'Choque nos dois lados da briga', color: '#ffd84a' }],
      })) return false;

      setStage('pier');
      await scene([
        { l: 'hero', r: 'thiago' },
        { s: 'thiago', a: true, text: 'Foi mal aí! Era pra acertar só o Anderson. Quer dizer... era pra apagar o porto inteiro.' },
        { text: 'Na maleta da Duda Neon não há dinheiro. Há uma nota fiscal com o selo do Paulo.' },
        { code: true, text: 'Rodapé da nota: "Não olhem para o código-fonte."' },
      ]);
      return true;
    },

    async motim(c) {
      setStage('cachoeira');
      await scene([
        { l: 'hero', r: 'marreta' },
        T(c),
        { text: 'A subida pela cachoeira está bloqueada por uma muralha de concreto armado.' },
        { s: 'marreta', text: 'Ordem do Paulo. Ninguém passa do vale. Obra embargada é obra que não cai.' },
        { s: 'lucas', a: true, text: 'Eu pulo essa parede de skate! ...Ou pulava, se ela não tivesse vinte metros.' },
        { s: 'medeiros', a: true, text: 'Deixa comigo. Crachá em chamas resolve andaime.' },
        { s: 'capi', a: true, text: '(abre um olho na água termal) Vocês brigam pelo portão enquanto o predador já entrou no palácio.' },
      ]);
      if (!await duel({ theme: 'cachoeira', team: [ally('lucas', 'medeiros')], foes: ['marreta'], intro: ['Luta 3', 'Quebre o bloqueio da Dona Marreta'] })) return false;

      setStage('trono');
      await scene([
        { l: 'hero', r: 'tuba' },
        { fx: 'shake' },
        { text: 'Um rugido abafa a cachoeira. O Tuba rompe a barragem e nada direto para o Trono.' },
        { s: 'tuba', text: 'Eu não quero o sistema. Eu quero uma cabeça: a do Floquinho. Sai da frente.' },
        { s: 'floquinho', text: 'Au! AU! (Tradução: você aí. Prove lealdade. Execute o tubarão. Depois some do meu salão.)' },
        H('ready'),
      ]);
      if (!await duel({
        theme: 'cachoeira', foes: ['tuba'], intro: ['Luta 4', 'Maré alta no Trono do Floquinho'],
        mod: { elem: { agua: 1.5 }, rules: [{ icon: '🌊', name: 'Maré alta', desc: 'Golpes de água causam +50% de dano' }] },
      })) return false;

      setStage('trono');
      await scene([
        { l: 'hero', r: 'tuba' },
        { s: 'tuba', text: '(cospe água e ri) Ele não é um rei... é uma fechadura. E vocês vão quebrá-la.' },
        { s: 'floquinho', text: 'Au. (Tradução: não entendi e não gostei.)' },
      ]);
      return true;
    },

    async reuniao(c) {
      setStage('escritorio');
      await scene([
        { l: 'hero', r: 'paulo' },
        T(c),
        { s: 'joao', a: true, text: 'Quero saber por que cortaram a verba da minha pesquisa de Diferenças Finitas!' },
        { s: 'medeiros', a: true, text: '(joga o crachá na mesa) Acabou a reunião, Paulo.' },
        { s: 'paulo', text: 'Sentem. Os monitores explicam: eu financiei a rebelião do Thiago E os muros da Marreta.' },
        { s: 'econogui', text: 'Quebra todo mundo, declara falência controlada da arena e compra tudo por centavos. Matemática.' },
        { s: 'paulo', text: 'E você, ' + nameOf('hero') + ', é só um custo que ainda não foi cortado.' },
      ]);
      if (!await duel({
        theme: 'escritorio', foes: ['paulo'], foeTune: { hp: 1.1 }, intro: ['Luta 5', 'A diretoria inteira contra você'],
        events: [
          { start: true, kind: 'shield', side: 1, text: 'Escudos corporativos', sub: 'O Paulo entra protegido pelo jurídico' },
          { round: 2, kind: 'hit', side: 0, amount: 16, text: 'O Paulo chamou o carro!', sub: 'Atropelamento com seguro pago pela empresa' },
        ],
      })) return false;

      setStage('escritorio');
      await scene([
        { l: 'hero', r: 'paulo' },
        { text: 'Paulo está no chão. Você exige a senha do Servidor Mestre.' },
        { s: 'paulo', text: '(ri com o canto da boca) Vocês acham que EU criei o decreto? Eu só tentei lucrar com o incêndio.' },
        { s: 'paulo', text: 'O sistema já estava sendo comido por dentro antes de eu chegar. Perguntem à ATM por que ela trancou o subsolo do SVCompras 6.' },
        { fx: 'red' },
        { s: 'atm', a: true, text: '...' },
        { fx: 'flash', color: '#2a0010' },
        { s: 'lordv', text: 'D̶e̶s̶l̶i̶g̶u̶e̶m̶ ̶t̶u̶d̶o̶. Agora o mundo assiste à minha live.' },
        { text: 'A voz do Lord V ecoa de todas as telas. Mas tem algo errado com ela.' },
        { fx: 'clear' },
      ]);
      return true;
    },

    async banquete(c) {
      setStage('fornalha');
      await scene([
        { l: 'hero', r: 'chef' },
        T(c),
        { text: 'Expulsos pelo blecaute, vocês atravessam o setor industrial rumo ao Quarto Gamer, de onde vem o sinal estranho.' },
        { s: 'chef', text: 'Cura aqui é a peso de ouro. Quem entra na minha cozinha sem reserva vira ingrediente.' },
        { s: 'sucata', text: 'BIP. ARENAS ANTIGAS DERRETIDAS: 73%. EXÉRCITO DE FERRO-VELHO: EM MONTAGEM.' },
        { s: 'conde', text: 'O turno da madrugada é meu. Ninguém atravessa acordado.' },
        { r: 'vovo' },
        { s: 'vovo', a: true, text: '(tricotando) O fio vermelho é o da ira deles. O fio preto... não fui eu que teci. Ele puxa todos nós de cima.' },
      ]);
      const thread = await choose('A Vovó Nita oferece uma ponta do fio cósmico brilhante.', [
        { label: 'Aceitar o fio da Vovó Nita', hint: 'Ela confia em você', value: true },
        { label: 'Recusar: não há tempo', hint: 'Seguir em frente', value: false },
      ], hero() === 'vovo' ? null : 'vovo');
      save.seals.nita = thread;
      store();
      await scene([
        thread ? { s: 'vovo', a: true, text: 'Guarde. Quando o fio preto puxar, você vai saber para onde ele leva.' } : { s: 'vovo', a: true, text: 'Tudo bem, meu bem. O fio espera. Ele sempre espera.' },
        { r: 'chef' },
        { s: 'chef', text: 'Chega de papo! Hoje o prato do dia é herói flambado!' },
      ]);
      if (!await duel({
        theme: 'fornalha', foes: ['chef'], intro: ['Luta 6', 'Fogo alto na Cozinha Vulcânica'],
        events: [
          { start: true, kind: 'burn', side: 'both', amount: 3, turns: 2, text: 'A cozinha está pegando fogo', sub: 'Todo mundo começa com queimadura leve' },
          { round: 3, kind: 'hit', side: 'both', amount: 12, text: 'O Sucatron derrubou sucata na arena!', sub: 'Ferro-velho caindo na cabeça dos dois' },
        ],
      })) return false;

      setStage('fornalha');
      await scene([
        { l: 'hero', r: 'conde' },
        { s: 'conde', text: 'Bocejem comigo. A madrugada drena tudo: a energia, a vida, a vontade.' },
      ]);
      if (!await duel({
        theme: 'fornalha', foes: ['conde'], intro: ['Luta 7', 'Luta noturna acelerada'],
        mod: { perTurn: 2, rules: [{ icon: '🌙', name: 'Madrugada', desc: '+1✦ a mais por turno para os dois' }] },
        events: [{ round: 3, kind: 'heal', side: 0, amount: 18, cleanse: true, glyphs: ['🧶', '✨'], text: 'A Vovó Nita entrou na luta!', sub: 'O fio dela limpa o dreno e devolve vida' }],
      })) return false;
      return true;
    },

    async reis(c) {
      setStage('gamer');
      await scene([
        { l: 'hero', r: 'lordv' },
        T(c),
        { text: 'O Quarto Gamer está em guerra aberta: Lord V contra Leo-San e João, e o Floquinho entrando pelo teto.' },
        { s: 'lordv', text: 'Leo-San esconde a técnica proibida da Garça. E esse cachorro é um usurpador preguiçoso.' },
        { s: 'joao', a: true, text: 'Olhem o monitor! O "GG EZ" está mostrando comandos em latim e desenhos de armadura negra.' },
        { s: 'lordv', text: 'Não importa! Se o mundo vai queimar, que queime sob a MINHA coroa!' },
        { s: 'leo', a: true, text: 'Eu luto do seu lado. Chame quando quiser o combo.' },
      ]);
      if (!await duel({
        theme: 'gamer', team: [ally('leo', 'joao')], foes: ['lordv'], foeTune: { hp: 1.15 }, intro: ['Luta 8', 'O rei paranoico'],
        events: [{ below: .3, watch: 1, kind: 'drain', side: 1, text: 'A Coroa do Abismo foi roubada!', sub: 'Algo nas sombras sugou o poder da coroa' }],
      })) return false;

      setStage('gamer');
      await scene([
        { l: 'hero', r: 'lordv' },
        { s: 'lordv', text: 'A coroa... ela não me obedece mais. Tem alguém aqui dentro além de mim.' },
        { fx: 'shake' },
        { text: 'O teto do Quarto Gamer se desfaz em polígonos. Todos são puxados para cima.' },
      ]);
      return true;
    },

    async inquisidor(c) {
      setStage('cosmo');
      await scene([
        { l: 'hero', r: 'honrado' },
        T(c),
        { s: 'honrado', text: 'Cada um de vocês lutou por vaidade, ganância e orgulho. O Criador ordenou o expurgo.' },
        { s: 'floquinho', a: true, text: 'AU! (Tradução: eu sou da Realeza, nenhuma espada me...)' },
        { fx: 'flash', color: '#fff4c8' },
        { text: 'Um único golpe corta a coroa do Floquinho ao meio. Alguém acima da roda elemental está reescrevendo o jogo.' },
        { s: 'capi', a: true, text: '(segura a investida com o corpo) Derrube o elmo dele! Ele não serve à luz, serve a um fantasma!' },
      ]);
      if (!await bossFight({ boss: 'honrado', theme: 'cosmo', squad: [ally('leo', 'joao'), ally('capi', 'aoki')], tune: { hp: .7 }, intro: ['Chefe 1', 'O Honrado, o Cavaleiro Real'] })) return false;

      setStage('cosmo');
      const heard = await scene([
        { l: 'hero', r: 'honrado' },
        { text: 'Com a armadura partida, o Honrado cai de joelhos. Ele ainda tenta falar.' },
        { s: 'honrado', text: 'Eu... jurei proteger o Trono de Obsidiana...' },
        { s: 'honrado', text: 'Não deixem... que o Engenheiro termine o deploy...' },
        H('truth'),
      ]);
      save.seals.honrado = heard;
      store();
      if (heard && save.seals.nita) await scene([{ seal: 'verdade', text: 'Você ouviu o cavaleiro e guardou o fio da Vovó Nita' }]);
      else if (!heard) await scene([{ text: 'A cena foi pulada: as últimas palavras do Honrado se perderam no vazio.', must: true }]);
      return true;
    },

    async laboratorio(c) {
      setStage('escritorio');
      await scene([
        { l: 'hero', r: 'tussy' },
        T(c),
        { text: 'Nas ruínas do servidor central, um laboratório improvisado tenta reiniciar o núcleo do ParçaOS.' },
        { s: 'alexlei', a: true, text: 'Daniel, você deixou uma porta dos fundos aberta no código. De novo.' },
        { s: 'altieres', a: true, text: 'Atualização Forçada! Só preciso da energia do Thiago e das gambiarras do Anderson.' },
        { s: 'tussy', text: 'CHEGA DE PAPO TÉCNICO! Lei marcial! Ou alguém aperta o botão vermelho ou eu explodo o prédio com todo mundo dentro!' },
      ]);
      if (!await duel({ theme: 'escritorio', team: [ally('alexlei', 'altieres')], foes: ['tussy'], intro: ['Luta 10', 'Cuidado com o Gancho Tático'] })) return false;

      setStage('escritorio');
      await scene([
        { l: 'hero', r: 'daniel' },
        { s: 'daniel', a: true, text: 'Não dá pra limpar na mão. Vou subir um Deploy forçado direto no Kernel pra matar o processo que possuiu o ParçaOS.' },
        { r: 'atm' },
        { s: 'atm', a: true, text: 'PARE! ESSE PROCESSO NÃO É UM VÍRUS... É UMA CELA!' },
        { code: true, text: '> git push --force origin sexta-feira    [Enter]' },
        { fx: 'flash', color: '#ff2a4a' },
        { fx: 'shake', amount: 1.2 },
        { text: 'Tarde demais. O Daniel apertou Enter.' },
      ]);
      return true;
    },

    async massacre(c) {
      setStage('gamer');
      await scene([
        { l: 'hero', r: 'bug' },
        T(c),
        { text: 'O servidor explode. Das rachaduras da tela sai o Bug do Sistema: o ParçaOS possuído.' },
        { s: 'altieres', a: true, text: 'Parede de Galaxy superaquecido! Isso vai segurar... ah não, ah não, AH NÃO...' },
        { s: 'alexlei', a: true, text: 'Mecha da Phoenix online! Feche os pop-ups e bata forte antes do SEM BACKUP!' },
      ]);
      if (!await bossFight({ boss: 'bug', theme: 'gamer', squad: [ally('alexlei', 'daniel'), ally('altieres', 'anderson')], tune: { hp: .7 }, intro: ['Chefe 2', 'O Bug do Sistema'] })) return false;
      return true;
    },

    async arquiteto(c) {
      setStage('cosmo');
      await scene([
        { l: 'hero', r: 'bug' },
        T(c),
        { text: 'O Bug do Sistema não grita de ódio. Ele suspira, aliviado.' },
        { code: true, text: '[FIREWALL_01 DESATIVADO. CONTENÇÃO ROMPIDA. ADEUS, MORTAIS.]' },
        { r: 'atm' },
        { s: 'atm', a: true, text: 'O que vocês fizeram?! O Bug não atacava o jogo... ele SEGURAVA A PORTA!' },
        { s: 'atm', a: true, text: 'Antes da primeira foto numa carta, antes do SVCompras 6, havia um único soberano neste código. Um tirano que apagava quem brilhasse mais que ele.' },
        { fx: 'dark' },
        { text: 'As estrelas da Arena Cósmica se apagam uma a uma, como velas sopradas.' },
        { r: 'onyx' },
        { fx: 'red' },
        { onyx: 'MINHA PRISÃO CAIU! INSETOS! TRAIDORES! VOCÊS BRINCARAM DE REIS NAS RUÍNAS DO MEU CASTELO!' },
        { onyx: 'AGORA CONTEMPLEM O RETORNO DO DEUS INSANO!' },
        { s: 'onyx', text: 'Eu sou ONYX. A versão que vocês deletaram antes do primeiro commit.' },
        { r: 'johndoe' },
        { fx: 'flash', color: '#3a0018' },
        { text: 'Um raio negro cai sobre o John Doe, que ainda segurava a Lua. A corrupção toma o corpo dele.' },
        { r: 'johndoe2' },
        { s: 'johndoe2', text: 'eu... v̷e̷j̷o̷ ̷t̷u̷d̷o̷... AGORA EU VEJO TUDO.' },
        { r: 'astra' },
        { s: 'astra', text: 'Eras esperando. Os sóis deste universo serão minha ceia, ao lado do meu senhor.' },
        H('onyx'),
        { fx: 'clear' },
        { fx: 'light' },
      ]);
      return true;
    },

    async vazio(c) {
      setStage('engrenagens');
      await scene([
        { l: 'hero', r: 'johndoe2' },
        T(c),
        { text: 'Para chegar à cidadela de Onyx, é preciso romper a linha de frente.' },
        { s: 'johndoe2', text: 'Hahaha! O mestre puxa os fios e eu danço! Vem dançar também!' },
        { r: 'tique' },
        { s: 'tique', a: true, text: 'Já vi esta luta acabar em extermínio onze vezes seguidas. Na décima segunda, alguém aceitou isto.' },
        { s: 'tique', a: true, text: 'A Engrenagem da Meia-Noite. Para matar um deus não basta a armadura: é preciso invadir a Adega onde ele esconde o coração.' },
      ]);
      const gear = await choose('A Madame Tique-Taque estende uma engrenagem que gira ao contrário.', [
        { label: 'Aceitar a Engrenagem da Meia-Noite', hint: 'O tempo passa a correr com você', value: true },
        { label: 'Recusar: relógio que anda pra trás dá azar', value: false },
      ], hero() === 'tique' ? null : 'tique');
      save.seals.engrenagem = gear;
      save.seals.semCura = false;
      store();
      await scene([
        gear ? { s: 'tique', a: true, text: 'Um conselho de graça: não gaste remédio com o garoto. O tempo só obedece a quem não volta atrás.' } : { s: 'tique', a: true, text: 'Treze vezes, então. Eu espero.' },
        { r: 'johndoe2' },
      ]);
      if (!await duel({
        theme: 'engrenagens', foes: ['johndoe2'], intro: ['Luta 11', 'John Doe Corrompido · direto na Fase 2'],
        mod: gear ? { rules: [{ icon: '⏳', name: 'Selo do Tempo', desc: 'Vença sem jogar cartas de cura para abrir o Selo do Tempo' }] } : {},
      })) return false;
      const clean = !(g.game.healCards > 0);
      save.seals.semCura = clean;
      store();

      setStage('engrenagens');
      await scene([
        { l: 'hero', r: 'johndoe' },
        { text: 'A corrupção se solta do John Doe como fumaça. Ele cai exausto, mas livre.' },
        { s: 'johndoe', a: true, text: 'Valeu... eu volto pra ajudar no fim. Prometo.' },
        gear && clean ? { seal: 'tempo', text: 'A engrenagem girou: vitória sem nenhuma cura externa' } : null,
        gear && !clean ? { text: 'A engrenagem rangeu e parou. Usar cura quebrou o ritmo do tempo.', must: true } : null,
        { r: 'void' },
        { fx: 'dark' },
        { text: 'As trevas atrás dele ganham forma: o Entity of Void, um parasita atraído pelo rombo no código.' },
        { s: 'atm', a: true, text: 'Eu seguro a energia do time. Daniel, você cura. E dessa vez NINGUÉM aperta Enter.' },
        { fx: 'light' },
      ]);
      if (!await bossFight({ boss: 'void', theme: 'engrenagens', squad: [ally('atm', 'vovo'), ally('daniel', 'alexlei')], tune: { hp: .75 }, intro: ['Chefe 3', 'Entity of Void'] })) return false;
      return true;
    },

    async traicao(c) {
      const t = traitor();
      const partner = await (async () => {
        setStage('castelo');
        await scene([
          { l: 'hero', r: t },
          T(c),
          { text: 'Os sobreviventes chegam exaustos aos portões de obsidiana, com as chaves para selar a saída de Onyx.' },
          { fx: 'flash', color: '#ffd84a' },
          { fx: 'betray' },
          { text: 'Alguém por trás arranca o artefato das suas mãos.' },
          { s: t, text: 'Vocês querem salvar a arena? Pra quê? Pra voltar a trabalhar pro Paulo e tomar deploy na sexta?' },
          { s: t, text: 'Onyx me prometeu o monopólio do que sobrar. Melhor governador das cinzas do que funcionário da história de vocês.' },
          H('betray'),
          { r: 'astra' },
          { s: 'astra', text: 'Obrigada pela chave, mortal útil. Agora, os "heróis".' },
          { s: 'paulo', a: true, text: 'Traído pelo próprio sócio. Eu entro nessa por pura vingança.' },
          { s: 'lordv', a: true, text: '(sorriso amargo) Que cinismo elegante. Ainda assim, ninguém me usa de degrau.' },
        ]);
        const opts = [['paulo', 'Paulo: vingança corporativa'], ['lordv', 'Lord V: orgulho ferido']].filter(([id]) => id !== hero() && id !== t);
        if (opts.length < 2) return opts[0]?.[0] || 'leo';
        return choose('Quem luta ao seu lado contra a Astra e o traidor?', opts.map(([id, label]) => ({ label, value: id })));
      })();
      save.choices = { ...save.choices, parceiro: partner };
      store();
      if (!await duel({
        theme: 'castelo', team: [partner], foes: ['astra', t], foeTune: { hp: 1.05 }, intro: ['Luta 12', `Astra & ${nameOf(t)}`],
        events: [{ below: .2, watch: 1, kind: 'hit', side: 'both', amount: 14, text: 'Supernova!', sub: 'A Astra explode em luz e quase leva o grupo junto' }],
      })) return false;

      setStage('castelo');
      await scene([
        { l: 'hero', r: t },
        { s: t, text: '(ferido, correndo para dentro do castelo) Isso não acabou! Meu acordo vale mais que vocês!' },
        { fx: 'red' },
        { onyx: 'INÚTIL DEMAIS PARA RESPIRAR O MESMO AR QUE EU.' },
        { r: null },
        { text: `Um clarão vermelho atrás das portas. O ${nameOf(t)} não volta.` },
        { fx: 'clear' },
      ]);
      return true;
    },

    async castelo(c) {
      setStage('castelo');
      await scene([
        { l: 'hero', r: 'onyx' },
        T(c),
        { text: 'As portas de dez metros se fecham. No trono de molduras de cartas quebradas, a armadura de obsidiana viva se levanta.' },
        { fx: 'shake', amount: 1.1 },
        { onyx: 'ENTÃO SÃO VOCÊS OS VENCEDORES DO TORNEIO DE FORMIGAS?!' },
        { onyx: 'EU SOU ONYX! EU SOU O CÓDIGO PRIMEIRO! VENHAM... MORRAM PELO MEU ENTRETENIMENTO!' },
        H('ready'),
      ]);
      const pool = ['leo', 'paulo', 'lordv', 'aoki', 'thiago', 'medeiros', 'atm', 'daniel', 'alexlei', 'capi', 'johndoe', 'tussy'].filter(id => id !== hero() && id !== traitor());
      const first = await choose('Dois aliados entram com você no salão do trono. Quem é o primeiro?', pool.slice(0, 4).map(id => ({ label: nameOf(id), value: id })));
      const second = await choose('E o segundo?', pool.filter(id => id !== first).slice(0, 4).map(id => ({ label: nameOf(id), value: id })));
      save.choices = { ...save.choices, castelo: [first, second] };
      store();
      if (!await bossFight({
        boss: 'onyx', theme: 'castelo', squad: [first, second], intro: ['ONYX, O DEUS INSANO', 'Quebre os Estandartes da Loucura'],
        mod: { rules: [{ icon: '🚩', name: 'Estandartes', desc: 'Gaste uma ação para quebrar um Estandarte da Loucura e tirar o ATK dele' }] },
      })) return false;
      const first_time = !save.done.includes('castelo');
      save.done = [...new Set([...save.done, 'castelo'])];
      store();
      g.celebrateTitles(award('story-onyx'));
      if (!sealsOk()) {
        setStage('castelo');
        await scene([
          { l: 'hero', r: null },
          { text: 'A fenda se fecha. O trono de obsidiana fica vazio, ainda quente.' },
          { text: 'Onyx escapou para baixo da própria sala. Sem os três Selos de Rebelião, a Adega não se abre.' },
          { title: ['Final A', 'O Trono Vazio', 'Onyx fugiu', `Selos: ${SEALS.filter(s => s.ok(save.seals)).length}/3 · volte aos capítulos pendentes`] },
        ]);
        save.endings = [...new Set([...save.endings, 'trono-vazio'])];
        store();
      } else {
        setStage('castelo');
        await scene([
          { l: 'hero', r: null },
          { text: 'Os três Selos brilham juntos. O piso sob o trono range.' },
          { text: 'A Engrenagem da Meia-Noite encaixa numa fechadura que ninguém tinha visto.' },
        ]);
      }
      closeOverlay();
      await g.endScreen({
        won: true, eyebrow: 'Modo História · Capítulo 12', title: '👑 Regicida',
        sub: sealsOk() ? 'Onyx fugiu para a Adega. Os três Selos abriram o caminho: desça atrás dele.' : 'Onyx fugiu. Junte os três Selos de Rebelião para abrir a Adega.',
        again: sealsOk() ? 'Descer à Adega' : 'Voltar à campanha', chest: first_time ? 'lendario' : 'especial',
      }, g.game.run);
      return 'end';
    },

    async adega(c) {
      setStage('santuario');
      const priso = honradoPreso();
      await scene([
        { l: 'hero', r: 'honrado' },
        T(c),
        { text: 'O chão desaba para uma câmara impossível: barris dourados de energia pura, runas girando num piso espelhado.' },
        { text: 'Diante da porta, uma armadura rachada de preto ergue a espada. O Honrado.' },
        { s: 'honrado', text: 'Eu nunca servi a Onyx por vontade. Fui o primeiro campeão a desafiá-lo, na versão 0.1. Perdi.' },
        { s: 'honrado', text: 'Minha alma ficou presa como porteiro. A maldição exige que o próximo desafiante prove ser mais forte que a minha derrota.' },
        { s: 'honrado', text: 'Três rodadas. Só o golpe grátis e o supremo. Honra pura.' },
      ]);
      if (!await bossFight({
        boss: priso, theme: 'santuario', squad: [], tune: { hp: .45, mods: { atk: -4 } }, roundLimit: 3,
        mod: { basicUlt: true, rules: [{ icon: '⚔️', name: 'Duelo de honra', desc: 'Só o golpe grátis e o supremo. Sobreviva 3 rodadas' }] },
        intro: ['Duelo de Honra', '3 rodadas · só golpe grátis e supremo'],
      })) return false;

      setStage('santuario');
      await scene([
        { l: 'hero', r: 'honrado' },
        { s: 'honrado', text: '(a corrente se parte) Leve minha bênção: meu escudo vai junto com o seu time.' },
        { s: 'honrado', text: 'Faça o que eu não consegui. Arranque a coroa da cabeça dele.' },
      ]);
      return true;
    },

    async exaltado(c) {
      setStage('santuario');
      await scene([
        { l: 'hero', r: 'onyx-exaltado' },
        T(c),
        { text: 'No centro do santuário, placas brancas e douradas flutuam sobre um corpo de sombra cósmica. A auréola é feita de chifres partidos.' },
        { text: 'Todos os parças da arena canalizam a energia que sobrou para sustentar você contra o impossível.' },
        { onyx: 'VOCÊS OUSAM PISAR NO MEU SANTUÁRIO?! NINGUÉM SAI DAQUI COM VIDA!', who: 'Onyx Exaltado' },
        { onyx: 'CONTEMPLEM OS CÉUS CAÍREM!', who: 'Onyx Exaltado' },
        H('onyx'),
      ]);
      const pool = ['leo', 'johndoe', 'paulo', 'lordv', 'aoki', 'thiago', 'atm', 'daniel', 'capi', 'tique', 'medeiros'].filter(id => id !== hero() && id !== traitor());
      const first = await choose('O último time. Primeiro aliado:', pool.slice(0, 4).map(id => ({ label: nameOf(id), value: id })));
      const second = await choose('Segundo aliado:', pool.filter(id => id !== first).slice(0, 4).map(id => ({ label: nameOf(id), value: id })));
      if (!await bossFight({
        boss: 'onyx-exaltado', theme: 'santuario', squad: [first, second], squadTune: { mods: { reduction: .15 } },
        mod: { perTurn: 2, rules: [
          { icon: '🫂', name: 'Todos os parças', desc: 'O apoio coletivo dá +4✦ por turno' },
          { icon: '🛡️', name: 'Bênção do Honrado', desc: 'O time recebe 15% menos dano' },
          { icon: '💢', name: 'Guarda', desc: '3 golpes (ou 1 supremo) na mesma rodada quebram a postura dele' },
        ] },
        intro: ['ONYX EXALTADO', 'O Deus Insano'],
      })) return false;

      save.done = [...new Set([...save.done, 'exaltado'])];
      save.endings = [...new Set([...save.endings, 'verdadeiro'])];
      store();
      setStage('escritorio');
      await scene([
        { l: 'hero', r: null },
        { fx: 'flash', color: '#fff6d8' },
        { text: 'A armadura dourada explode em estilhaços de luz que varrem todas as arenas: do Píer ao SVCompras, da Cachoeira ao Quarto Gamer.' },
        { code: true, text: '> ParçaOS reiniciado. Nenhum processo suspeito encontrado.' },
        H('win'),
        { text: 'O escritório está vazio. Sem Onyx para temer, a aliança acabou no segundo em que ele caiu.' },
        { r: 'paulo' }, { s: 'paulo', a: true, text: '(ajeita a gravata) Segunda-feira, nove horas. Reunião.' },
        { r: 'lordv' }, { s: 'lordv', a: true, text: '(pega a coroa caída) Isso aqui fica comigo.' },
        { r: 'floquinho' }, { s: 'floquinho', a: true, text: 'Grrrr. (Tradução: veremos.)' },
        { r: 'daniel' }, { s: 'daniel', a: true, text: '(abre o terminal de novo) Só um deployzinho rápido...' },
        { r: null },
        { text: 'Um fragmento minúsculo de obsidiana roxa cai sobre uma mesa. E pisca.', must: true },
        { code: true, text: '> commit_secret: "vocês só mataram a primeira instância."', must: true },
        { title: ['Final Verdadeiro', 'A Crônica da Coroa Quebrada', 'Obrigado por jogar', 'Onyx Exaltado agora está no modo ⚔️ Boss'] },
      ]);
      closeOverlay();
      g.celebrateTitles(award('story-exaltado'));
      const skin = grantSkin(`obsidiana-${hero()}`);
      unlockBoss('onyx-exaltado');
      if (skin) g.toast(`${skin.icon} Variante desbloqueada: ${skin.name}`);
      await g.endScreen({
        won: true, eyebrow: 'Modo História · Final Verdadeiro', title: '⚫ Sobrevivente do Celestial',
        sub: `Onyx Exaltado caiu. Variante Obsidiana para ${byId(hero()).name} e o chefe liberado no modo Boss.`,
        again: 'Voltar à campanha', chest: 'celestial',
      }, g.game.run);
      return 'end';
    },
  };

  /* O Honrado da Adega: a mesma armadura, rachada de preto. */
  let preso = null;
  function honradoPreso() {
    if (!preso) {
      const h = bossById('honrado');
      preso = { ...h, id: 'honrado-preso', title: 'O Porteiro Acorrentado', look: { ...h.look, shade: true } };
    }
    return preso;
  }

  /* ---------------------------------------------------------------- campanha */

  async function play(chapter) {
    const my = ++campaign;
    try {
      let c = chapter;
      while (c) {
        const result = await SCRIPT[c.id](c);
        if (result === 'end') return;
        if (result === false) {
          const again = await choose('Derrota. O que você faz?', [
            { label: 'Tentar de novo', value: true },
            { label: 'Voltar à campanha', value: false },
          ]);
          if (again) continue;
          closeOverlay();
          open();
          return;
        }
        save.done = [...new Set([...save.done, c.id])];
        store();
        const nx = nextChapter();
        if (!nx) { closeOverlay(); open(); return; }
        const go = await choose(`Capítulo ${c.n} concluído. Próximo: ${nx.secret ? '???' : nx.name}.`, [
          { label: 'Seguir para o próximo capítulo', value: true },
          { label: 'Voltar à campanha', value: false },
        ]);
        if (!go) { closeOverlay(); open(); return; }
        c = nx;
      }
    } catch (err) {
      if (err === ABORT || my !== campaign) return;
      console.error(err);
      closeOverlay();
      g.toast('O roteiro travou. Voltando para a campanha.');
      open();
    }
  }

  async function newCampaign() {
    const [id] = await g.pickTeam('Escolha o seu protagonista', 'Modo História · qualquer carta pode ser a heroína ou o herói desta crônica', { size: 1 });
    if (!id) return;
    const loadout = await g.equipTeam([id], 'Modo História', 'duelo-itens-historia');
    save = { hero: id, loadout: { [id]: loadout[id] || [] }, outfit: g.outfits([id]), seals: {}, done: [], endings: save.endings || [], choices: {} };
    store();
    play(CHAPTERS[0]);
  }

  /* ---------------------------------------------------------------- tela da campanha */

  function render() {
    const h = hero() && byId(hero());
    const seals = SEALS.map(s => `<li class="${s.ok(save.seals) ? 'is-on' : ''}" title="${esc(s.desc)}"><i>${s.icon}</i><span><b>${s.name}</b><small>${esc(s.desc)}</small></span></li>`).join('');
    $('#story-hero').innerHTML = h ? `
      <div class="sh-card"><img src="${photoUrl(h)}" alt="" style="object-position:${h.cardPos || '50% 30%'}"><b>${esc(h.name)}</b><small>${PERSONA_NAME[PERSONA[h.id] || 'pragmatico']}</small></div>
      <ul class="sh-seals">${seals}</ul>
      <p class="sh-endings">Finais: ${save.endings.includes('trono-vazio') ? '🪑 O Trono Vazio' : '🔒 ???'} · ${save.endings.includes('verdadeiro') ? '⚫ Verdadeiro' : '🔒 ???'}</p>` : `
      <div class="sh-card is-empty"><b>Nenhuma campanha</b><small>Escolha qualquer uma das cartas como protagonista.</small></div>
      <ul class="sh-seals">${seals}</ul>`;
    const nx = h ? nextChapter() : null;
    $('#story-chapters').innerHTML = CHAPTERS.map(c => {
      const done = save.done.includes(c.id), hidden = c.secret && !secretOpen() && !done;
      const can = h && canPlay(c) && !hidden;
      return `<li><button type="button" class="sc-item${done ? ' is-done' : ''}${c === nx ? ' is-next' : ''}${c.secret ? ' is-secret' : ''}" data-ch="${c.id}" ${can ? '' : 'disabled'}>
        <span class="sc-n">${c.n > 12 ? '★' : c.n}</span>
        <span class="sc-text"><small>${hidden ? 'Rota secreta' : c.act}</small><b>${hidden ? '???' : c.name}</b><em>${hidden ? 'Junte os 3 Selos e derrote Onyx' : c.place}</em></span>
        <span class="sc-state">${done ? '✔' : c === nx ? '▶' : '🔒'}</span></button></li>`;
    }).join('');
    $('#story-chapters').querySelectorAll('[data-ch]').forEach(b => b.addEventListener('click', () => { sfx('card'); $('#screen-story').hidden = true; play(chapterById(b.dataset.ch)); }));
    $('#story-sub').textContent = h
      ? (nx ? `${save.done.length} de ${CHAPTERS.filter(c => !c.secret).length} capítulos · próximo: ${nx.secret ? '???' : nx.name}` : 'Campanha completa. Rejogue qualquer capítulo.')
      : 'Uma campanha de cerca de 1 hora. Lutas Turbo, escolhas que importam e um deus escondido no código.';
    $('#story-go').textContent = !h ? 'Começar campanha' : nx ? 'Continuar' : 'Rejogar o Capítulo 1';
    $('#story-new').hidden = !h;
  }

  function open() {
    close();
    g.leaveBattle();
    document.querySelectorAll('.screen').forEach(x => { x.hidden = true; });
    $('#screen-title').hidden = true;
    render();
    music.play('menu');
    $('#screen-story').hidden = false;
    if (g.auto()) setTimeout(() => $('#story-go').click(), 150);
  }

  $('#story-go').addEventListener('click', () => {
    sfx('click');
    $('#screen-story').hidden = true;
    if (!hero()) { newCampaign(); return; }
    play(nextChapter() || CHAPTERS[0]);
  });
  $('#story-new').addEventListener('click', () => {
    if (!g.auto() && !confirm('Começar uma campanha nova? O progresso dos capítulos e os Selos desta campanha serão apagados (os finais conquistados ficam).')) return;
    sfx('click');
    $('#screen-story').hidden = true;
    newCampaign();
  });

  return {
    open, close, play, unlocked, chapters: CHAPTERS,
    get save() { return save; },
    /* testes: pula direto para um capítulo com um herói */
    debug(heroId, chapterId, seals = {}) {
      save = { hero: heroId, loadout: { [heroId]: [] }, outfit: {}, seals, done: CHAPTERS.slice(0, CHAPTERS.findIndex(c => c.id === chapterId)).map(c => c.id), endings: [], choices: {} };
      store();
      $('#screen-story').hidden = true;
      play(chapterById(chapterId));
    },
  };
}
