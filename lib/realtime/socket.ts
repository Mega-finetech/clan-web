import { getApiEnv } from '@/lib/env';

type Handler = (payload: any) => void;

type SocketState = {
  ws: WebSocket | null;
  subscribers: Map<string, Set<Handler>>;
  refCount: number;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  backoffMs: number;
  manualClose: boolean;
  openedOnce: boolean;
  lastReadyAt: number;
};

const state: SocketState = {
  ws: null,
  subscribers: new Map(),
  refCount: 0,
  reconnectTimer: null,
  backoffMs: 1000,
  manualClose: false,
  openedOnce: false,
  lastReadyAt: 0,
};

function emit(type: string, payload: any) {
  const handlers = state.subscribers.get(type);
  if (!handlers) return;
  for (const handler of handlers) {
    try {
      handler(payload);
    } catch {
      // ignore subscriber errors
    }
  }
}

function clearReconnect() {
  if (state.reconnectTimer) {
    clearTimeout(state.reconnectTimer);
    state.reconnectTimer = null;
  }
}

function scheduleReconnect() {
  if (state.manualClose || state.refCount === 0) return;
  clearReconnect();
  const jitter = Math.floor(Math.random() * 300);
  const delay = Math.min(state.backoffMs + jitter, 30000);
  state.reconnectTimer = setTimeout(() => {
    state.reconnectTimer = null;
    connect();
  }, delay);
  state.backoffMs = Math.min(state.backoffMs * 2, 30000);
}

function connect() {
  if (typeof window === 'undefined') return;
  if (state.refCount === 0) return;
  if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) return;

  const { wsUrl } = getApiEnv();
  state.manualClose = false;
  const ws = new WebSocket(wsUrl);
  state.ws = ws;

  ws.onmessage = (event) => {
    try {
      const payload = JSON.parse(String(event.data));
      if (!payload || typeof payload.type !== 'string') return;
      if (payload.type === 'ready') {
        state.backoffMs = 1000;
        state.lastReadyAt = Date.now();
      }
      emit(payload.type, payload);
    } catch {
      // ignore
    }
  };

  ws.onclose = (event) => {
    if (state.ws === ws) state.ws = null;
    if (state.manualClose || state.refCount === 0) return;
    // Do not reconnect on auth/membership failures.
    if (event.code === 4401 || event.code === 4403) {
      emit('socket.forbidden', { code: event.code });
      return;
    }
    emit('socket.disconnected', { code: event.code });
    scheduleReconnect();
  };

  ws.onerror = () => {
    // onclose will handle reconnect decision
  };
}

function ensureOpen() {
  connect();
}

export function subscribe(type: string, handler: Handler): () => void {
  let set = state.subscribers.get(type);
  if (!set) {
    set = new Set<Handler>();
    state.subscribers.set(type, set);
  }
  set.add(handler);
  state.refCount += 1;
  ensureOpen();

  return () => {
    const current = state.subscribers.get(type);
    if (current) {
      current.delete(handler);
      if (current.size === 0) state.subscribers.delete(type);
    }
    state.refCount = Math.max(0, state.refCount - 1);
    if (state.refCount === 0) {
      state.manualClose = true;
      clearReconnect();
      if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
        state.ws.close();
      }
      state.ws = null;
      state.backoffMs = 1000;
    }
  };
}

// Reconnect immediately when back online.
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    if (state.refCount > 0) {
      clearReconnect();
      state.backoffMs = 1000;
      connect();
    }
  });
}
