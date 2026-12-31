import type { QuizDirect, QuizState } from './types';

// A client for the ek-session protocol (docs/protocol.md), cut down to one room: hello with a
// resume token, join the game's room, send inputs, reconnect with back-off after a drop.

export type Status = 'connecting' | 'open' | 'reconnecting' | 'closed';

export interface ServerError {
  code: string;
  message: string;
  replyTo?: number;
}

interface Options {
  pin: string;
  name: string;
  /** Where to keep the resume token; null keeps none (the practice players). */
  storageKey: string | null;
  /** Called after every (re)join that did not resume: claim your place again here. */
  onJoined: (socket: QuizSocket) => void;
  onState: (state: QuizState) => void;
  /** For this phone alone, from the game. */
  onDirect?: (message: QuizDirect) => void;
  onError: (error: ServerError) => void;
  onStatus?: (status: Status) => void;
}

const STOP_CODES = new Set([1000, 1008, 4001]);

export class QuizSocket {
  private ws: WebSocket | null = null;
  private lastSeq = 0;
  private token: string | null;
  private attempt = 0;
  private stopped = false;
  private nextId = 1;
  private timer: number | undefined;

  constructor(private options: Options) {
    this.token = options.storageKey ? sessionStorage.getItem(options.storageKey) : null;
    this.connect();
  }

  /** Sends an input to the game. Returns its id, which comes back as replyTo on an error. */
  input(data: Record<string, unknown>): number {
    const id = this.nextId++;
    this.send({ type: 'input', room: this.options.pin, data, id });
    return id;
  }

  close() {
    this.stopped = true;
    window.clearTimeout(this.timer);
    this.ws?.close(1000);
    this.options.onStatus?.('closed');
  }

  private connect() {
    this.options.onStatus?.(this.attempt === 0 ? 'connecting' : 'reconnecting');
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => {
      const hello: Record<string, unknown> = { type: 'hello', versions: [1], name: this.options.name.slice(0, 32) };
      if (this.token) hello.resume = { token: this.token, lastSeq: this.lastSeq };
      ws.send(JSON.stringify(hello));
    };
    ws.onmessage = (event) => this.receive(JSON.parse(event.data as string));
    ws.onclose = (event) => {
      if (this.ws !== ws) return;
      if (this.stopped || STOP_CODES.has(event.code)) {
        this.options.onStatus?.('closed');
        return;
      }
      // Dropped, server restarting, full or too slow: come back with the token.
      this.options.onStatus?.('reconnecting');
      const delay = Math.min(10_000, 1000 * 2 ** this.attempt++);
      this.timer = window.setTimeout(() => this.connect(), delay);
    };
  }

  private receive(message: Record<string, any>) {
    if (typeof message.seq === 'number') this.lastSeq = message.seq;
    switch (message.type) {
      case 'welcome': {
        this.attempt = 0;
        this.token = message.token;
        if (this.options.storageKey) sessionStorage.setItem(this.options.storageKey, message.token);
        if (!message.resumed) this.lastSeq = 0;
        this.options.onStatus?.('open');
        if (!message.resumed || !(message.rooms as string[]).includes(this.options.pin)) {
          this.send({ type: 'join', room: this.options.pin, id: this.nextId++ });
        }
        break;
      }
      case 'joined':
        if (message.state) this.options.onState(message.state);
        this.options.onJoined(this);
        break;
      case 'state':
        this.options.onState(message.data);
        break;
      case 'direct':
        this.options.onDirect?.(message.data);
        break;
      case 'error':
        this.options.onError({ code: message.code, message: message.message, replyTo: message.replyTo });
        break;
      case 'server-closing':
        break;
    }
  }

  private send(message: unknown) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message));
  }
}

/**
 * A random key of the player's own, kept per game, so a phone gets the same place back even after
 * its tab was closed. The demo keeps it per tab instead, so one browser can be several players.
 */
export function rejoinKey(pin: string, perTab: boolean): string {
  const name = `quiz.rejoin.${pin}`;
  const store = perTab ? sessionStorage : localStorage;
  let key = store.getItem(name);
  if (!key) {
    const bytes = crypto.getRandomValues(new Uint8Array(18));
    key = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    store.setItem(name, key);
  }
  return key;
}
