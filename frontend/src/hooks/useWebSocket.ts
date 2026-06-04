import { useEffect, useRef, useState } from 'react';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:9000';

export function useWebSocket(onMessage: (channel: string, data: any) => void) {
  const ws = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    function connect() {
      console.log('[WS-CLIENT] Connecting to WebSocket relay...');
      const socket = new WebSocket(WS_URL);

      socket.onopen = () => {
        console.log('[WS-CLIENT] Connected.');
        setConnected(true);
      };

      socket.onmessage = (event) => {
        try {
          const { channel, data } = JSON.parse(event.data);
          onMessage(channel, data);
        } catch (err) {
          console.error('[WS-CLIENT] Parse error:', err);
        }
      };

      socket.onclose = () => {
        console.log('[WS-CLIENT] Disconnected. Reconnecting in 3s...');
        setConnected(false);
        ws.current = null;
        setTimeout(connect, 3000);
      };

      socket.onerror = (err) => {
        console.error('[WS-CLIENT] Socket error:', err);
      };

      ws.current = socket;
    }

    connect();

    return () => {
      if (ws.current) {
        ws.current.close();
      }
    };
  }, [onMessage]);

  const subscribe = (channel: string) => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ action: 'subscribe', channel }));
      console.log(`[WS-CLIENT] Subscribed to ${channel}`);
    } else {
      setTimeout(() => subscribe(channel), 500);
    }
  };

  const unsubscribe = (channel: string) => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ action: 'unsubscribe', channel }));
      console.log(`[WS-CLIENT] Unsubscribed from ${channel}`);
    }
  };

  return { connected, subscribe, unsubscribe };
}
