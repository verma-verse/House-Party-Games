import { useEffect, useRef, useState } from 'react';
import type { Credentials } from '../../shared/fishbowl';
import { createCloudflareAdapter } from './runtime/cloudflare';
import type { RoomClientAdapter, RoomConnection, RoomStatus } from './runtime/types';

export function createMultiplayerClient<Snapshot extends {serverNow: number}, Command>(
  game: string,
  adapter?: RoomClientAdapter<Snapshot, Command>,
  storageNamespace = game,
) {
  const prefix = 'houseparty:' + storageNamespace + ':';
  const base = (import.meta.env.VITE_FISHBOWL_API_URL || window.location.origin).replace(/\/$/, '');
  const runtime = adapter ?? createCloudflareAdapter<Snapshot, Command>(game, base);
  function read(key: string) { try { return localStorage.getItem(prefix + key) || ''; } catch { return ''; } }
  function write(key: string, value: string) { try { localStorage.setItem(prefix + key, value); } catch { /* in-memory session still works */ } }
  function savedName() { return read('name'); }
  function savedToken(code: string) { return read('room:' + code); }
  function forgetRoom(code: string) { try { localStorage.removeItem(prefix + 'room:' + code); } catch { /* unavailable */ } }
  async function enterRoom(name: string, code?: string): Promise<Credentials> {
    const data = await runtime.enterRoom(name, code);
    write('name', name.trim());
    write('room:' + data.code, data.token);
    return data;
  }

  function useRoom(code: string, token: string) {
    const [state, setState] = useState<Snapshot | null>(null);
    const [status, setStatus] = useState<RoomStatus>('connecting');
    const [error, setError] = useState('');
    const connection = useRef<RoomConnection<Command> | null>(null);
    const sentRef = useRef(false);
    const [pending, setPending] = useState(false);
    const clockRef = useRef(0);
    useEffect(() => {
      if (!token) return;
      setState(null);
      setStatus('connecting');
      setError('');
      let disposed = false;
      function clearPending() { sentRef.current = false; setPending(false); }
      const active = runtime.connect(code, token, {
        status(next, reason) {
          if (disposed) return;
          setStatus(next);
          if (next !== 'connected') clearPending();
          if (reason) setError(reason);
          if (next === 'invalid') forgetRoom(code);
        },
        message(message) {
          if (disposed) return;
          clearPending();
          if (message.type === 'state') {
            clockRef.current = message.state.serverNow - Date.now();
            setState(message.state);
            setStatus('connected');
          } else setError(message.message);
        },
      });
      connection.current = active;
      return () => {
        disposed = true;
        active.close();
        connection.current = null;
        sentRef.current = false;
      };
    }, [code, token]);
    function send(command: Command) {
      if (status !== 'connected' || !connection.current || sentRef.current) return;
      setError('');
      sentRef.current = true;
      setPending(true);
      if (!connection.current.send(command)) {
        sentRef.current = false;
        setPending(false);
      }
    }
    return { state, status, error, send, pending, clockRef };
  }

  return { savedName, savedToken, forgetRoom, enterRoom, useRoom };
}
