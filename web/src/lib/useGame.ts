import { useEffect, useRef, useState } from 'react';
import { QuizSocket, type ServerError, type Status } from './session';
import type { QuizDirect, QuizState } from './types';

/** Connects to a game's room and keeps its latest state. */
export function useGame(pin: string, name: string, storageKey: string, onJoined: (socket: QuizSocket) => void, onError: (error: ServerError) => void, onDirect?: (message: QuizDirect) => void) {
  const [state, setState] = useState<QuizState | null>(null);
  const [status, setStatus] = useState<Status>('connecting');
  const [socket, setSocket] = useState<QuizSocket | null>(null);
  const handlers = useRef({ onJoined, onError, onDirect });
  handlers.current = { onJoined, onError, onDirect };

  useEffect(() => {
    const created = new QuizSocket({
      pin,
      name,
      storageKey,
      onJoined: (s) => handlers.current.onJoined(s),
      onError: (e) => handlers.current.onError(e),
      onState: setState,
      onDirect: (m) => handlers.current.onDirect?.(m),
      onStatus: setStatus,
    });
    setSocket(created);
    return () => created.close();
  }, [pin, name, storageKey]);

  return { state, status, socket };
}

/** Seconds left on the state's timer, counted down locally from the server's remainingMs. */
export function useRemaining(state: QuizState | null): number | null {
  const [now, setNow] = useState(() => performance.now());
  const [anchor, setAnchor] = useState<{ at: number; ms: number } | null>(null);
  useEffect(() => {
    setAnchor(state?.remainingMs === undefined || state === null ? null : { at: performance.now(), ms: state.remainingMs });
  }, [state]);
  useEffect(() => {
    if (!anchor) return;
    const timer = window.setInterval(() => setNow(performance.now()), 200);
    return () => window.clearInterval(timer);
  }, [anchor]);
  if (!anchor) return null;
  return Math.max(0, Math.ceil((anchor.ms - (now - anchor.at)) / 1000));
}
