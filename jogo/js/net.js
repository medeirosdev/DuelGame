/* ==========================================================================
   Rede do X1, do 2x2 e do torneio online. Todos os navegadores rodam a mesma luta com a mesma
   semente aleatória; só as escolhas de cada jogador (time, itens, carta,
   poder) passam pelo servidor. Por isso todas as telas mostram o mesmo duelo.

   No 2x2 e no torneio cada mensagem chega com o lugar de quem mandou (`seat`). O anfitrião
   joga pelos bots e pelos que caíram mandando `as: lugar`.
   ========================================================================== */

const CONTROL = new Set(['start', 'rematch', 'picks', 'chat', 'ping', 'hello', 'emote']);

export class Net {
  constructor() {
    this.ws = null;
    this.queue = [];      // jogadas do amigo ainda não consumidas
    this.waiting = null;  // quem está esperando a próxima jogada
    this.handlers = {};
    this.hostSeat = 0;
  }

  on(type, fn) { this.handlers[type] = fn; return this; }
  emit(type, data) { this.handlers[type]?.(data); }

  get connected() { return this.ws?.readyState === WebSocket.OPEN; }

  connect() {
    if (this.connected) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = this.ws = new WebSocket(`${proto}://${location.host}/ws`);
      ws.onopen = () => resolve();
      ws.onerror = () => reject(new Error('Não consegui conectar ao servidor.'));
      ws.onclose = () => {
        if (this.ws === ws) this.ws = null;
        this.emit('disconnected');
        this.rejectWaiting();
      };
      ws.onmessage = ev => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.type === 'relay') this.onRelay(msg.data, msg.from);
        else this.emit(msg.type, msg);
      };
    });
  }

  raw(obj) { if (this.connected) this.ws.send(JSON.stringify(obj)); }

  async create(name, mode) { await this.connect(); this.raw({ type: 'create', name, mode }); }
  async join(code, name) { await this.connect(); this.raw({ type: 'join', code, name }); }

  leave() {
    this.raw({ type: 'leave' });
    this.reset();
  }

  close() {
    this.ws?.close();
    this.ws = null;
    this.reset();
  }

  reset() {
    this.queue = [];
    this.rejectWaiting();
  }

  rejectWaiting() {
    const w = this.waiting;
    this.waiting = null;
    w?.reject(new Error('peer-left'));
  }

  /* Mensagens entre os dois jogadores. */
  send(data) { this.raw({ type: 'relay', data }); }

  onRelay(data, from) {
    if (!data || typeof data !== 'object') return;
    if (from != null) data.seat = from === this.hostSeat && data.as != null ? data.as : from;
    if (CONTROL.has(data.t)) { this.emit(data.t, data); return; }
    if (this.waiting && this.waiting.t === data.t && (this.waiting.seat == null || this.waiting.seat === data.seat)) {
      const w = this.waiting;
      this.waiting = null;
      w.resolve(data);
    } else {
      this.queue.push(data);
    }
  }

  /* Espera a próxima jogada do amigo do tipo `t` (time, itens, carta, poder). */
  expect(t, seat = null) {
    const i = this.find(t, seat);
    if (i >= 0) return Promise.resolve(this.queue.splice(i, 1)[0]);
    return new Promise((resolve, reject) => { this.waiting = { t, seat, resolve, reject }; });
  }

  find(t, seat = null) { return this.queue.findIndex(d => d.t === t && (seat == null || d.seat === seat)); }

  /* Quem a gente esperava caiu: devolve null para o anfitrião jogar no lugar. */
  giveUp(seat) {
    if (!this.waiting || this.waiting.seat !== seat) return;
    const w = this.waiting;
    this.waiting = null;
    w.resolve(null);
  }
}

/* Gerador aleatório com semente (mulberry32): os dois navegadores sorteiam os mesmos números. */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
