import { WebSocketServer, WebSocket } from 'ws';
import Redis from 'ioredis';
import { SubscriptionManager } from './subscription-manager';

const port = parseInt(process.env.PORT || '9000');
const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';

const wss = new WebSocketServer({ port });
const manager = new SubscriptionManager();

const redisSub = new Redis(redisUrl);

redisSub.psubscribe('depth:*', 'trade:*', (err) => {
  if (err) {
    console.error('[WS-RELAY] Failed to psubscribe to Redis:', err);
  } else {
    console.log('[WS-RELAY] Subscribed to Redis channels pattern matching depth:* and trade:*');
  }
});

redisSub.on('pmessage', (pattern, channel, message) => {
  manager.broadcast(channel, message);
});

wss.on('connection', (ws: WebSocket) => {
  console.log('[WS-RELAY] New WebSocket connection established.');

  ws.on('message', (message: string) => {
    try {
      const data = JSON.parse(message);
      if (data.action === 'subscribe' && data.channel) {
        manager.subscribe(ws, data.channel);
      } else if (data.action === 'unsubscribe' && data.channel) {
        manager.unsubscribe(ws, data.channel);
      }
    } catch (err: any) {
      console.error('[WS-RELAY] Failed to parse message:', message, err.message);
    }
  });

  ws.on('close', () => {
    manager.unsubscribeAll(ws);
  });

  ws.on('error', (err) => {
    console.error('[WS-RELAY] Connection error:', err.message);
  });
});

console.log(`[WS-RELAY] WebSocket Relay server listening on port :${port}`);
