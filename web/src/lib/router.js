import { useEffect, useState } from 'react';
// A tiny router over the History API: the app has a handful of fixed paths, so a library would
// add more than it saves.
const listeners = new Set();
export function navigate(to, replace = false) {
    if (to === location.pathname + location.search)
        return;
    if (replace)
        history.replaceState(null, '', to);
    else
        history.pushState(null, '', to);
    listeners.forEach((listener) => listener());
    window.scrollTo({ top: 0 });
}
export function usePath() {
    const [path, setPath] = useState(location.pathname);
    useEffect(() => {
        const update = () => setPath(location.pathname);
        listeners.add(update);
        window.addEventListener('popstate', update);
        return () => {
            listeners.delete(update);
            window.removeEventListener('popstate', update);
        };
    }, []);
    return path;
}
/** Calls navigate for same-origin links instead of reloading the page. */
export function linkHandler(to) {
    return (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0)
            return;
        event.preventDefault();
        navigate(to);
    };
}
