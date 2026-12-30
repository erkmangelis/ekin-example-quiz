import { useEffect, useRef, useState } from 'react';
import { QuizSocket } from './session';
/** Connects to a game's room and keeps its latest state. */
export function useGame(pin, name, storageKey, onJoined, onError) {
    const [state, setState] = useState(null);
    const [status, setStatus] = useState('connecting');
    const [socket, setSocket] = useState(null);
    const handlers = useRef({ onJoined, onError });
    handlers.current = { onJoined, onError };
    useEffect(() => {
        const created = new QuizSocket({
            pin,
            name,
            storageKey,
            onJoined: (s) => handlers.current.onJoined(s),
            onError: (e) => handlers.current.onError(e),
            onState: setState,
            onStatus: setStatus,
        });
        setSocket(created);
        return () => created.close();
    }, [pin, name, storageKey]);
    return { state, status, socket };
}
/** Seconds left on the state's timer, counted down locally from the server's remainingMs. */
export function useRemaining(state) {
    const [now, setNow] = useState(() => performance.now());
    const [anchor, setAnchor] = useState(null);
    useEffect(() => {
        setAnchor(state?.remainingMs === undefined || state === null ? null : { at: performance.now(), ms: state.remainingMs });
    }, [state]);
    useEffect(() => {
        if (!anchor)
            return;
        const timer = window.setInterval(() => setNow(performance.now()), 200);
        return () => window.clearInterval(timer);
    }, [anchor]);
    if (!anchor)
        return null;
    return Math.max(0, Math.ceil((anchor.ms - (now - anchor.at)) / 1000));
}
