import type { RoomClientAdapter, RoomMessage } from './types.ts';
import type { Credentials } from '../../../shared/fishbowl';

export function createCloudflareAdapter<Snapshot, Command>(game: string, base: string): RoomClientAdapter<Snapshot, Command> {
  const root = base.replace(/\/$/, '') + '/api/' + game + '/rooms';
  return {
    async enterRoom(name, code): Promise<Credentials> {
      const response = await fetch(root + (code ? '/' + code + '/join' : ''), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.token) throw new Error(data?.error || 'Multiplayer service unavailable. Please try again later.');
      return data;
    },
    connect(code, token, observer) {
      let disposed = false;
      let socket: WebSocket | undefined;
      let reconnect: ReturnType<typeof setTimeout> | undefined;
      let attempt = 0;
      let authenticated = false;
      function connect() {
        if (disposed) return;
        authenticated = false;
        observer.status('connecting');
        const url = new URL(root + '/' + code + '/socket');
        url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
        const next = new WebSocket(url);
        socket = next;
        next.onopen = () => { if (!disposed && socket === next) next.send(JSON.stringify({ type: 'auth', token })); };
        next.onmessage = event => {
          if (disposed || socket !== next) return;
          let message: RoomMessage<Snapshot>;
          try { message = JSON.parse(event.data); } catch { return; }
          if (message?.type === 'state') {
            attempt = 0;
            authenticated = true;
            observer.status('connected');
          }
          if (message?.type === 'state' || message?.type === 'error') observer.message(message);
        };
        next.onclose = event => {
          if (disposed || socket !== next) return;
          authenticated = false;
          if (event.code === 4003) return observer.status('invalid', event.reason || 'Room session is invalid.');
          if (event.code === 4000) return observer.status('replaced', 'This player is connected in another tab. Reload to reconnect.');
          observer.status('disconnected');
          reconnect = setTimeout(connect, Math.min(1000 * 2 ** attempt++, 10000));
        };
      }
      connect();
      return {
        send(command) {
          if (!authenticated || disposed || socket?.readyState !== WebSocket.OPEN) return false;
          try { socket.send(JSON.stringify(command)); return true; } catch { return false; }
        },
        close() {
          disposed = true;
          clearTimeout(reconnect);
          socket?.close();
        },
      };
    },
  };
}
