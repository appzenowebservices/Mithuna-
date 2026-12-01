/**
 * Exponential backoff with full jitter, capped at 30 s, with a 250 ms floor so
 * a reconnect never fires in a tight loop. Attempt 0 lands at ~0.25–1 s, so a
 * restarted control plane recovers without a page reload; the cap keeps a long
 * outage from hammering the server. Exported pure for unit-testing the recovery
 * policy.
 */
export function computeReconnectDelay(attempt) {
  const cap = Math.min(30_000, 1000 * 2 ** attempt);
  const floor = 250;
  return floor + Math.random() * Math.max(0, cap - floor);
}

export class PaperclipEventSubscriber {
  constructor() {
    this.ws = null;
    this.url = null;
    this.listeners = new Map();
    this.reconnectTimer = null;
    this.isDisposed = false;
    this.reconnectAttempts = 0;
    this.statusListeners = new Set();
  }

  connect(companyId, host) {
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.close();
      this.ws = null;
    }

    const resolvedHost = host ?? (typeof window !== "undefined" ? window.location.host : "localhost:3000");
    const protocol = typeof window !== "undefined" && window.location.protocol === "https:" ? "wss:" : "ws:";
    this.url = `${protocol}//${resolvedHost}/api/companies/${companyId}/events/ws`;
    this.isDisposed = false;
    this.reconnectAttempts = 0;
    this.createConnection();
  }

  /**
   * Register a listener for socket open/close transitions. Used by the store to
   * keep `socketConnected` truthful and to trigger a catch-up sync on reopen.
   * Returns an unsubscribe function.
   */
  onStatusChange(callback) {
    this.statusListeners.add(callback);
    return () => this.statusListeners.delete(callback);
  }

  isOpen() {
    return !!this.ws && this.ws.readyState === WebSocket.OPEN;
  }

  _notifyStatus(open) {
    for (const callback of this.statusListeners) callback(open);
  }

  createConnection() {
    if (!this.url || this.isDisposed) return;
    this.ws = new WebSocket(this.url);

    this.ws.onopen = () => {
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.reconnectAttempts = 0;
      this._notifyStatus(true);
    };

    this.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        this.dispatch(data);
      } catch {
        // ignore malformed messages
      }
    };

    this.ws.onclose = () => {
      this._notifyStatus(false);
      if (!this.isDisposed) this.scheduleReconnect();
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };
  }

  // Exponential backoff with full jitter, capped at 30 s. First retry lands at
  // ~0.25–1 s, so a restarted control plane recovers without a page reload; the
  // cap keeps a long outage from hammering the server.
  scheduleReconnect() {
    if (this.reconnectTimer || this.isDisposed) return;
    const delay = computeReconnectDelay(this.reconnectAttempts);
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.createConnection();
    }, delay);
  }

  dispatch(event) {
    const exact = this.listeners.get(event.type);
    if (exact) exact.forEach((cb) => cb(event));

    const wildcard = this.listeners.get("*");
    if (wildcard) wildcard.forEach((cb) => cb(event));

    const prefix = event.type.split(".").slice(0, -1).join(".");
    if (prefix) {
      const prefixListeners = this.listeners.get(`${prefix}.*`);
      if (prefixListeners) prefixListeners.forEach((cb) => cb(event));
    }
  }

  on(eventType, callback) {
    if (!this.listeners.has(eventType)) this.listeners.set(eventType, new Set());
    this.listeners.get(eventType).add(callback);
    return () => {
      this.listeners.get(eventType)?.delete(callback);
    };
  }

  disconnect() {
    this.isDisposed = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.ws?.close();
    this.ws = null;
    this.listeners.clear();
    this.statusListeners.clear();
  }
}

export const paperclipEvents = new PaperclipEventSubscriber();
