import { useEffect, useRef, useState } from 'react';
import type { Credentials } from '../../shared/fishbowl';

export function createMultiplayerClient<Snapshot extends {serverNow: number}, Command>(game: string) {
const prefix = 'houseparty:' + game + ':';
const base = (import.meta.env.VITE_FISHBOWL_API_URL || window.location.origin).replace(/\/$/, '');
function read(key: string) { try { return localStorage.getItem(prefix + key) || ''; } catch { return ''; } }
function write(key: string, value: string) { try { localStorage.setItem(prefix + key, value); } catch { /* in-memory session still works */ } }
function savedName() { return read('name'); }
function savedToken(code: string) { return read('room:' + code); }
function forgetRoom(code: string) { try { localStorage.removeItem(prefix + 'room:' + code); } catch { /* unavailable */ } }
async function enterRoom(name: string, code?: string): Promise<Credentials> {
  const response = await fetch(base + '/api/' + game + '/rooms' + (code ? '/' + code + '/join' : ''), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.token) throw new Error(data?.error || 'Multiplayer service unavailable. Please try again later.');
  write('name', name.trim());
  write('room:' + data.code, data.token);
  return data;
}

function useRoom(code: string, token: string) {
  const [state, setState] = useState<Snapshot | null>(null);
  const [status, setStatus] = useState<'connecting' | 'connected' | 'disconnected' | 'invalid' | 'replaced'>('connecting');
  const [error, setError] = useState('');
  const socketRef = useRef<WebSocket | null>(null);
  const sentRef = useRef(false);
  const [pending, setPending] = useState(false);
  const clockRef = useRef(0);
  useEffect(() => {
    if (!token) return;
    setState(null);
    setStatus('connecting');
    setError('');
    let disposed = false;
    let reconnect: ReturnType<typeof setTimeout>;
    let attempt = 0;
    function connect() {
      if (disposed) return;
      setStatus('connecting');
      const url = new URL(base + '/api/' + game + '/rooms/' + code + '/socket');
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(url);
      socketRef.current = socket;
      socket.onopen = () => { if (!disposed) socket.send(JSON.stringify({ type: 'auth', token })); };
      socket.onmessage = (event: MessageEvent<string>) => {
        if (disposed) return;
        let message: {type:'state'; state:Snapshot} | {type:'error'; message:string};
        try { message = JSON.parse(event.data); } catch { return; }
        sentRef.current = false;
        setPending(false);
        if (message.type === 'state') {
          attempt = 0;
          clockRef.current = message.state.serverNow - Date.now();
          setState(message.state);
          setStatus('connected');
        } else if (message.type === 'error') setError(message.message);
      };
      socket.onclose = event => {
        if (disposed) return;
        sentRef.current = false;
        setPending(false);
        if (event.code === 4003) {
          setStatus('invalid');
          setError(event.reason || 'Room session is invalid.');
          forgetRoom(code);
          return;
        }
        if (event.code === 4000) { setStatus('replaced'); setError('This player is connected in another tab. Reload to reconnect.'); return; }
        setStatus('disconnected');
        reconnect = setTimeout(connect, Math.min(1000 * 2 ** attempt++, 10000));
      };
      socket.onerror = () => { /* close will reconnect */ };
    }
    connect();
    return () => {
      disposed = true;
      clearTimeout(reconnect);
      socketRef.current?.close();
      socketRef.current = null;
      sentRef.current = false;
    };
  }, [code, token]);
  function send(command: Command) {
    if (status !== 'connected' || socketRef.current?.readyState !== WebSocket.OPEN || sentRef.current) return;
    setError('');
    sentRef.current = true;
    setPending(true);
    socketRef.current.send(JSON.stringify(command));
  }
  return { state, status, error, send, pending, clockRef };
}

return { savedName, savedToken, forgetRoom, enterRoom, useRoom };
}
