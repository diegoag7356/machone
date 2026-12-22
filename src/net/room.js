// Sala online sobre un canal de Supabase Realtime:
//  - Presence: quién está en la sala (nombre, avión, orden de llegada).
//  - Broadcast: configuración del anfitrión, salida y estados de cada piloto.
// Mismo patrón que Asfalto: canales públicos, sin tablas ni backend propio.
import { getSupabase, hasOnlineConfig } from './client.js';
import { playersFromPresence, hostIdFromPlayers, normalizeCode } from './protocol.js';

export class RoomClient {
  constructor({ code, me, asHost = false }) {
    this.code = normalizeCode(code);
    this.me = { ...me, isHost: !!asHost, joinedAt: Date.now(), ready: false };
    this.channel = null;
    this.status = 'idle';
    this.players = [];
    this.hostId = null;
    this.isHost = false;
    this.lobby = null;
    this.handlers = new Map();
    this.firstSync = false;
    this._onSync = this._onSync.bind(this);
  }

  on(evt, fn) {
    if (!this.handlers.has(evt)) this.handlers.set(evt, []);
    this.handlers.get(evt).push(fn);
    return this;
  }

  emit(evt, data) {
    const list = this.handlers.get(evt);
    if (!list) return;
    for (const fn of list) {
      try {
        fn(data);
      } catch (e) {
        console.error('[room] handler', evt, e);
      }
    }
  }

  static channelName(code) {
    return `machone:room:${normalizeCode(code)}`;
  }

  connect() {
    const supabase = getSupabase();
    if (!supabase) return Promise.reject(new Error('online-no-config'));
    const ch = supabase.channel(RoomClient.channelName(this.code), {
      config: { broadcast: { self: false, ack: false }, presence: { key: this.me.id } },
    });
    this.channel = ch;
    ch.on('presence', { event: 'sync' }, this._onSync);
    ch.on('presence', { event: 'join' }, () => this._onSync());
    ch.on('presence', { event: 'leave' }, () => this._onSync());
    ch.on('broadcast', { event: 'lobby' }, ({ payload }) => {
      if (!payload) return;
      this.lobby = payload;
      this.emit('lobby', payload);
    });
    ch.on('broadcast', { event: 'start' }, ({ payload }) => {
      if (payload) this.emit('start', payload);
    });
    ch.on('broadcast', { event: 'st' }, ({ payload }) => {
      if (payload && payload.i) this.emit('st', payload);
    });
    ch.on('broadcast', { event: 'fin' }, ({ payload }) => {
      if (payload) this.emit('fin', payload);
    });
    ch.on('broadcast', { event: 'results' }, ({ payload }) => {
      if (payload) this.emit('results', payload);
    });
    ch.on('broadcast', { event: 'bye' }, ({ payload }) => {
      if (payload) this.emit('bye', payload);
    });
    ch.on('broadcast', { event: 'hello' }, ({ payload }) => {
      if (payload) this.emit('hello', payload);
    });
    ch.on('broadcast', { event: 'hit' }, ({ payload }) => {
      if (payload) this.emit('hit', payload);
    });
    ch.on('broadcast', { event: 'kill' }, ({ payload }) => {
      if (payload) this.emit('kill', payload);
    });

    return new Promise((resolve, reject) => {
      let settled = false;
      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.emit('status', 'timeout');
          reject(new Error('timeout'));
        }
      }, 9000);
      ch.subscribe(async (status) => {
        this.status = status;
        if (status === 'SUBSCRIBED') {
          try {
            await ch.track(this._presence());
          } catch (e) {
            console.warn('[room] track', e);
          }
          this.emit('status', 'connected');
          const started = Date.now();
          const wait = () => {
            if (this.firstSync || Date.now() - started > 1400) {
              if (!settled) {
                settled = true;
                clearTimeout(timeout);
                resolve();
              }
            } else setTimeout(wait, 60);
          };
          wait();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          this.emit('status', 'reconnecting');
          if (!settled && Date.now() - this.me.joinedAt > 6000) {
            settled = true;
            clearTimeout(timeout);
            reject(new Error(status));
          }
        } else if (status === 'CLOSED') {
          this.emit('status', 'closed');
        }
      });
    });
  }

  _presence() {
    return {
      id: this.me.id,
      name: this.me.name,
      plane: this.me.plane,
      color: this.me.color || 0,
      joinedAt: this.me.joinedAt,
      isHost: this.isHost,
      ready: !!this.me.ready,
    };
  }

  _onSync() {
    const ch = this.channel;
    if (!ch) return;
    this.firstSync = true;
    const players = playersFromPresence(ch.presenceState());
    const prevHost = this.hostId;
    this.players = players;
    this.hostId = hostIdFromPlayers(players);
    const nowHost = this.hostId === this.me.id;
    const hostChanged = prevHost !== this.hostId;
    this.isHost = nowHost;
    // Solo se reenvía la presencia cuando cambia el anfitrión (evita bucles track → sync → track)
    if (hostChanged && prevHost !== null) ch.track(this._presence()).catch(() => {});
    this.emit('players', players);
    if (hostChanged) this.emit('host', nowHost);
  }

  others() {
    return this.players.filter((p) => p.id !== this.me.id);
  }

  async send(event, payload) {
    if (!this.channel) return 'no-channel';
    try {
      return await this.channel.send({ type: 'broadcast', event, payload });
    } catch {
      return 'error';
    }
  }

  broadcastLobby(lobby) {
    this.lobby = lobby;
    return this.send('lobby', lobby);
  }

  broadcastStart(payload) {
    return this.send('start', payload);
  }

  sendState(payload) {
    return this.send('st', payload);
  }

  sendFinish(payload) {
    return this.send('fin', payload);
  }

  sendResults(payload) {
    return this.send('results', payload);
  }

  updatePresence(patch) {
    Object.assign(this.me, patch);
    if (!this.channel) return;
    this.channel.track(this._presence()).catch(() => {});
  }

  async leave() {
    const ch = this.channel;
    this.channel = null;
    if (!ch) return;
    try {
      await ch.untrack();
    } catch {
      /* ignorar */
    }
    try {
      await ch.unsubscribe();
    } catch {
      /* ignorar */
    }
  }
}

export { hasOnlineConfig };
