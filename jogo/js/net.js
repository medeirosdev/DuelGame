/* ==========================================================================
   Rede do X1 online. Os dois navegadores rodam a mesma luta com a mesma
   semente aleatória; só as escolhas de cada jogador (time, itens, carta,
   poder) passam pelo servidor. Por isso as duas telas mostram o mesmo duelo.
   ========================================================================== */

const CONTROL = new Set(['start', 'rematch']);

export class Net {
  constructor() {
    this.ws = null;
    this.queue = [];      // jogadas do amigo ainda não consumidas
    this.waiting = null;  // quem está esperando a próxima jogada
    this.handlers = {};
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
        if (msg.type === 'relay') this.onRelay(msg.data);
        else this.emit(msg.type, msg);
      };
    });
  }

  raw(obj) { if (this.connected) this.ws.send(JSON.stringify(obj)); }

  async create(name) { await this.connect(); this.raw({ type: 'create', name }); }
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

  onRelay(data) {
    if (!data || typeof data !== 'object') return;
    if (CONTROL.has(data.t)) { this.emit(data.t, data); return; }
    if (this.waiting && this.waiting.t === data.t) {
      const w = this.waiting;
      this.waiting = null;
      w.resolve(data);
    } else {
      this.queue.push(data);
    }
  }

  /* Espera a próxima jogada do amigo do tipo `t` (time, itens, carta, poder). */
  expect(t) {
    const i = this.queue.findIndex(d => d.t === t);
    if (i >= 0) return Promise.resolve(this.queue.splice(i, 1)[0]);
    return new Promise((resolve, reject) => { this.waiting = { t, resolve, reject }; });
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
