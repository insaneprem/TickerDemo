import { WebSocket } from 'ws';

export class SubscriptionManager {
  private subscriptions = new Map<string, Set<WebSocket>>();

  subscribe(ws: WebSocket, channel: string) {
    if (!this.subscriptions.has(channel)) {
      this.subscriptions.set(channel, new Set());
    }
    this.subscriptions.get(channel)!.add(ws);
    console.log(`[SUB-MANAGER] Client subscribed to channel ${channel}`);
  }

  unsubscribe(ws: WebSocket, channel: string) {
    const clients = this.subscriptions.get(channel);
    if (clients) {
      clients.delete(ws);
      if (clients.size === 0) {
        this.subscriptions.delete(channel);
      }
    }
  }

  unsubscribeAll(ws: WebSocket) {
    for (const [channel, clients] of this.subscriptions.entries()) {
      clients.delete(ws);
      if (clients.size === 0) {
        this.subscriptions.delete(channel);
      }
    }
    console.log('[SUB-MANAGER] Client disconnected, cleared subscriptions.');
  }

  broadcast(channel: string, message: string) {
    const clients = this.subscriptions.get(channel);
    if (!clients) return;

    const payload = JSON.stringify({ channel, data: JSON.parse(message) });
    for (const ws of clients) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      }
    }
  }
}
