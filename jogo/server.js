#!/usr/bin/env node
/* ==========================================================================
   Servidor do Duelo dos Parças (Node puro, sem dependências).

   - Serve o jogo (/jogo/) e as fotos (/Photos/).
   - Cria salas de X1 (2 lugares), 2x2 (4) e torneio (8) por WebSocket (/ws) e
     repassa as jogadas entre os jogadores. Toda a lógica da luta roda no navegador de
     cada um, de forma determinística; o servidor só entrega mensagens.
   - Guarda o Hall da Fama do grupo em hall.json (/api/hall).
   - Com --tunnel, abre um túnel do Cloudflare e mostra um link público
     para o amigo jogar de qualquer lugar.

   Uso:  node jogo/server.js            (só na sua rede)
         node jogo/server.js --tunnel   (link público)
   ========================================================================== */

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomInt } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.PORT || 8765);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVED = new Set(['jogo', 'Photos']); // só estas pastas ficam acessíveis
const HIDDEN = new Set(['server.js', 'hall.json', 'hall.json.tmp']);
const HALL_FILE = process.env.HALL_FILE || path.join(ROOT, 'jogo', 'hall.json');
const SIZES = { duo: 4, cup: 8 }; // o resto é X1
const MAX_MESSAGE = 256 * 1024;
const MAX_ROOMS = 200;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.gif': 'image/gif', '.ico': 'image/x-icon', '.md': 'text/plain; charset=utf-8',
};

let publicUrl = null;

const lanUrls = () => Object.values(os.networkInterfaces()).flat()
  .filter(i => i && i.family === 'IPv4' && !i.internal && !i.address.startsWith('172.'))
  .map(i => `http://${i.address}:${PORT}/jogo/`);

/* ---------------------------------------------------------------- arquivos */

const server = http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch { res.writeHead(400).end(); return; }
  if (url.pathname === '/') { res.writeHead(302, { Location: '/jogo/' }).end(); return; }
  if (url.pathname === '/api/info') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ publicUrl, lan: lanUrls() }));
    return;
  }
  if (url.pathname === '/api/hall') { hallApi(req, res); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }

  let rel;
  try { rel = path.normalize(decodeURIComponent(url.pathname)).replace(/^[/\\]+/, ''); } catch { res.writeHead(400).end(); return; }
  const parts = rel.split(path.sep);
  if (!SERVED.has(parts[0]) || HIDDEN.has(parts.at(-1)) || parts.some(p => p.startsWith('.'))) { res.writeHead(404).end('Não encontrado'); return; }
  let file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }

  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()) {
      if (!url.pathname.endsWith('/')) { res.writeHead(301, { Location: url.pathname + '/' }).end(); return; }
      file = path.join(file, 'index.html');
    }
    fs.stat(file, (err2, st2) => {
      if (err2 || !st2.isFile()) { res.writeHead(404).end('Não encontrado'); return; }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Content-Length': st2.size,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(file).pipe(res);
    });
  });
});

/* ---------------------------------------------------------------- Hall da Fama do grupo
   Cada luta que termina manda um relatório pequeno. Nada do que chega é
   confiável: só entram campos conhecidos, com tamanho e valor limitados. */

const CARD_KEYS = ['w', 'l', 'ko', 'f'], COUNT_KEYS = ['deploySelf', 'boxes', 'bombs', 'overkill'];
const MAX_REPORT = 8 * 1024, MAX_PLAYERS = 60, MAX_CARDS = 120;
let hall = { cards: {}, n: {}, best: [], players: {} };
try { hall = { ...hall, ...JSON.parse(fs.readFileSync(HALL_FILE, 'utf8')) }; } catch { /* primeira vez */ }
const cleanText = (s, n) => (typeof s === 'string' ? s.replace(/[<>&"'\u0000-\u001f]/g, '').trim().slice(0, n) : '');
const count = (v, max) => (Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);
const isObject = x => !!x && typeof x === 'object' && !Array.isArray(x);

function addReport(r) {
  if (!isObject(r)) return false;
  if (isObject(r.cards)) {
    for (const [id, x] of Object.entries(r.cards).slice(0, 16)) {
      if (!/^[a-z][a-z0-9-]{1,23}$/.test(id) || !isObject(x)) continue;
      if (!Object.hasOwn(hall.cards, id)) { if (Object.keys(hall.cards).length >= MAX_CARDS) continue; hall.cards[id] = {}; }
      for (const k of CARD_KEYS) if (x[k]) hall.cards[id][k] = (hall.cards[id][k] || 0) + count(x[k], 10);
    }
  }
  if (isObject(r.n)) for (const k of COUNT_KEYS) if (r.n[k]) hall.n[k] = (hall.n[k] || 0) + count(r.n[k], 20);
  if (isObject(r.best)) {
    const b = { dmg: count(r.best.dmg, 999), who: cleanText(r.best.who, 24), move: cleanText(r.best.move, 40), foe: cleanText(r.best.foe, 24), by: cleanText(r.best.by, 20) };
    if (b.dmg && b.who) hall.best = [...hall.best, b].sort((x, y) => y.dmg - x.dmg).slice(0, 10);
  }
  if (isObject(r.me)) {
    const name = cleanText(r.me.name, 20);
    if (name && name !== '__proto__' && (Object.hasOwn(hall.players, name) || Object.keys(hall.players).length < MAX_PLAYERS)) {
      const p = Object.hasOwn(hall.players, name) ? hall.players[name] : { g: 0, w: 0 };
      p.g++; if (r.me.won === true) p.w++;
      hall.players[name] = p;
    }
  }
  return true;
}

let hallTimer = null;
function saveHall() { // junta as gravações e troca o arquivo de uma vez
  hallTimer ??= setTimeout(() => {
    hallTimer = null;
    fs.writeFile(`${HALL_FILE}.tmp`, JSON.stringify(hall), err => {
      if (err) { console.log(`  ⚠️  Não consegui gravar o Hall da Fama: ${err.message}`); return; }
      fs.rename(`${HALL_FILE}.tmp`, HALL_FILE, () => {});
    });
  }, 1500);
}

const reportsBy = new Map(); // endereço → lutas no último minuto
setInterval(() => reportsBy.clear(), 60000).unref();

function hallApi(req, res) {
  const json = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
  if (req.method === 'GET') {
    json(200, { ...hall, players: Object.entries(hall.players).map(([name, p]) => ({ name, ...p })).sort((a, b) => b.w - a.w || a.g - b.g).slice(0, 12) });
    return;
  }
  if (req.method !== 'POST') { res.writeHead(405).end(); return; }
  // exigir JSON impede que outra página mande formulários para cá
  if (!String(req.headers['content-type']).startsWith('application/json')) { json(415, {}); return; }
  const ip = req.headers['cf-connecting-ip'] || req.socket.remoteAddress, n = (reportsBy.get(ip) || 0) + 1;
  reportsBy.set(ip, n);
  if (n > 20) { json(429, {}); return; }
  let body = '', size = 0;
  req.setEncoding('utf8');
  req.on('data', chunk => { size += chunk.length; if (size > MAX_REPORT) { json(413, {}); req.destroy(); } else body += chunk; });
  req.on('end', () => {
    if (size > MAX_REPORT) return;
    let ok = false;
    try { ok = addReport(JSON.parse(body)); } catch { /* corpo inválido */ }
    if (ok) saveHall();
    json(ok ? 200 : 400, { ok });
  });
}

/* ---------------------------------------------------------------- WebSocket mínimo */

class Peer {
  constructor(socket) {
    this.socket = socket;
    this.buf = Buffer.alloc(0);
    this.room = null;
    this.name = 'Jogador';
    this.alive = true;
    socket.setNoDelay(true);
    socket.on('data', chunk => this.onData(chunk));
    socket.on('close', () => this.onClose());
    socket.on('error', () => socket.destroy());
  }

  onData(chunk) {
    this.buf = Buffer.concat([this.buf, chunk]);
    while (this.buf.length >= 2) {
      const b0 = this.buf[0], b1 = this.buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f, off = 2;
      if (len === 126) { if (this.buf.length < 4) return; len = this.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (this.buf.length < 10) return; len = Number(this.buf.readBigUInt64BE(2)); off = 10; }
      if (len > MAX_MESSAGE) { this.close(); return; }
      const total = off + (masked ? 4 : 0) + len;
      if (this.buf.length < total) return;
      let payload = this.buf.subarray(off + (masked ? 4 : 0), total);
      if (masked) {
        const mask = this.buf.subarray(off, off + 4);
        payload = Buffer.from(payload.map((b, i) => b ^ mask[i & 3]));
      }
      this.buf = this.buf.subarray(total);
      if (opcode === 0x1) this.onMessage(payload.toString('utf8'));
      else if (opcode === 0x8) { this.close(); return; }
      else if (opcode === 0x9) this.frame(0xA, payload);
      else if (opcode === 0xA) this.alive = true;
    }
  }

  frame(opcode, payload = Buffer.alloc(0)) {
    if (this.socket.destroyed) return;
    const len = payload.length;
    let head;
    if (len < 126) head = Buffer.from([0x80 | opcode, len]);
    else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | opcode; head[1] = 126; head.writeUInt16BE(len, 2); }
    else { head = Buffer.alloc(10); head[0] = 0x80 | opcode; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
    this.socket.write(Buffer.concat([head, payload]));
  }

  send(obj) { this.frame(0x1, Buffer.from(JSON.stringify(obj))); }

  close() {
    if (!this.socket.destroyed) { this.frame(0x8); this.socket.end(); }
  }

  onMessage(text) {
    let msg;
    try { msg = JSON.parse(text); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    if (typeof msg.name === 'string') this.name = msg.name.replace(/[<>&"']/g, '').trim().slice(0, 20) || 'Jogador';

    if (msg.type === 'create') {
      if (rooms.size >= MAX_ROOMS) { this.send({ type: 'error', message: 'Servidor cheio. Tente de novo daqui a pouco.' }); return; }
      this.leave();
      const code = newCode();
      const mode = Object.hasOwn(SIZES, msg.mode) ? msg.mode : 'x1', size = SIZES[mode] || 2;
      this.room = { code, mode, size, host: this, members: Array(size).fill(null), started: false };
      this.room.members[0] = this;
      rooms.set(code, this.room);
      if (size > 2) this.syncRoom();
      else this.send({ type: 'created', code });
    } else if (msg.type === 'join') {
      const room = rooms.get(String(msg.code || '').toUpperCase().trim());
      if (!room) { this.send({ type: 'error', message: 'Sala não encontrada. Confira o código.' }); return; }
      if (room.members.includes(this) || !room.members.includes(null)) { this.send({ type: 'error', message: 'Essa sala já está cheia.' }); return; }
      if (room.started) { this.send({ type: 'error', message: 'Essa luta já começou. Espere acabar para entrar.' }); return; }
      this.leave();
      // no 2x2, quem chega ocupa primeiro o time mais vazio
      const count = t => room.members.slice(t * 2, t * 2 + 2).filter(Boolean).length;
      const order = room.size === 4 && count(1) < count(0) ? [2, 3, 0, 1] : room.members.map((_, i) => i);
      room.members[order.find(i => !room.members[i])] = this;
      this.room = room;
      if (room.size > 2) { this.syncRoom(); return; }
      this.send({ type: 'joined', code: room.code, peer: room.host.name });
      room.host.send({ type: 'peer-joined', peer: this.name });
    } else if (msg.type === 'relay') {
      const from = this.seat();
      for (const p of this.others()) p.send(this.room.size > 2 ? { type: 'relay', from, data: msg.data } : { type: 'relay', data: msg.data });
    } else if (msg.type === 'seat') { // 2x2: mudar de lugar (só para um vazio)
      const room = this.room, to = Number(msg.seat);
      if (!room || room.size !== 4 || room.started || room.members[to] !== null) return;
      room.members[this.seat()] = null;
      room.members[to] = this;
      this.syncRoom();
    } else if (msg.type === 'shuffle') { // 2x2: o anfitrião sorteia os times
      const room = this.room;
      if (!room || room.size !== 4 || room.started || room.host !== this) return;
      const m = room.members;
      for (let i = 3; i > 0; i--) { const j = randomInt(i + 1); [m[i], m[j]] = [m[j], m[i]]; }
      this.syncRoom();
    } else if (msg.type === 'start' && this.room?.size > 2 && this.room.host === this && !this.room.started) {
      // passa pelo servidor para todos receberem a mesma lista de lugares
      this.room.started = true;
      const seats = this.room.members.map(p => p?.name ?? null);
      for (const p of this.room.members) p?.send({ type: `${this.room.mode}-start`, seats, data: msg.data });
    } else if (msg.type === 'reopen' && this.room?.host === this) { // a luta acabou: volta para a sala
      this.room.started = false;
      if (this.room.size > 2) this.syncRoom();
    } else if (msg.type === 'leave') {
      this.leave();
    }
  }

  seat() { return this.room ? this.room.members.indexOf(this) : -1; }
  others() { return this.room ? this.room.members.filter(p => p && p !== this) : []; }

  /* 2x2 e torneio: conta para todo mundo quem está em qual lugar. */
  syncRoom() {
    const { code, mode, members, host, started } = this.room;
    const seats = members.map(p => p?.name ?? null);
    for (const [i, p] of members.entries()) p?.send({ type: mode === 'cup' ? 'cup-room' : 'room', code, seats, you: i, host: members.indexOf(host), started });
  }

  leave() {
    const room = this.room;
    if (!room) return;
    const seat = this.seat();
    const others = this.others();
    room.members[seat] = null;
    this.room = null;
    if (room.host === this) { // sem anfitrião não tem sala
      rooms.delete(room.code);
      for (const p of others) { p.room = null; p.send({ type: 'peer-left' }); }
    } else if (room.size > 2) {
      for (const p of others) p.send({ type: room.mode === 'cup' ? 'cup-left' : 'seat-left', seat, peer: this.name });
      others[0]?.syncRoom();
    } else {
      for (const p of others) p.send({ type: 'peer-left' });
    }
  }

  onClose() {
    this.leave();
    peers.delete(this);
  }
}

const rooms = new Map();
const peers = new Set();
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode() {
  let code;
  do { code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join(''); } while (rooms.has(code));
  return code;
}

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!req.url.startsWith('/ws') || !key) { socket.destroy(); return; }
  const accept = createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  peers.add(new Peer(socket));
});

// mantém as conexões vivas (túneis derrubam conexões paradas)
setInterval(() => {
  for (const p of peers) {
    if (!p.alive) { p.socket.destroy(); continue; }
    p.alive = false;
    p.frame(0x9);
  }
}, 25000).unref();

/* ---------------------------------------------------------------- túnel público */

function startTunnel() {
  const bin = process.env.CLOUDFLARED || 'cloudflared';
  const proc = spawn(bin, ['tunnel', '--no-autoupdate', '--url', `http://localhost:${PORT}`], { stdio: ['ignore', 'pipe', 'pipe'] });
  const scan = data => {
    const m = String(data).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (m && !publicUrl) {
      publicUrl = `${m[0]}/jogo/`;
      console.log(`\n  🌍 Link público para o amigo:  ${publicUrl}\n`);
    }
  };
  proc.stdout.on('data', scan);
  proc.stderr.on('data', scan);
  proc.on('error', () => console.log('  ⚠️  Não achei o cloudflared. Instale-o ou rode sem --tunnel.'));
  proc.on('exit', code => { publicUrl = null; console.log(`  Túnel encerrado (código ${code}).`); });
  const stop = () => { proc.kill(); process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

server.listen(PORT, '0.0.0.0', () => {
  console.log('\n  ⚡ Duelo dos Parças rodando');
  console.log(`  Neste PC:      http://localhost:${PORT}/jogo/`);
  for (const u of lanUrls()) console.log(`  Na sua rede:   ${u}`);
  if (process.argv.includes('--tunnel')) {
    console.log('  Abrindo túnel público…');
    startTunnel();
  } else {
    console.log('  (use --tunnel para gerar um link público)\n');
  }
});
