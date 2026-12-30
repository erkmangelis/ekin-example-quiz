import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { HostGame } from './app/HostGame';
import { Editor } from './app/Editor';
import { Home } from './app/Home';
import { Library } from './app/Library';
import { Play } from './app/Play';
import { Result } from './app/Result';
import { EkinBar } from './demo/EkinBar';
import { loadConfig } from './lib/api';
import { usePath } from './lib/router';
export function App() {
    const path = usePath();
    const [ready, setReady] = useState(false);
    useEffect(() => { loadConfig().finally(() => setReady(true)); }, []);
    if (!ready)
        return null;
    return (_jsxs(_Fragment, { children: [_jsx(EkinBar, { path: path }), route(path)] }));
}
function route(path) {
    const game = path.match(/^\/host\/game\/(\d{6})$/);
    if (game)
        return _jsx(HostGame, { pin: game[1] }, game[1]);
    const edit = path.match(/^\/host\/edit\/([0-9a-f-]{36})$/);
    if (edit)
        return _jsx(Editor, { id: edit[1] }, edit[1]);
    if (path === '/host/new')
        return _jsx(Editor, { id: null }, "new");
    const result = path.match(/^\/host\/results\/([0-9a-f]{32})$/);
    if (result)
        return _jsx(Result, { gameId: result[1] });
    if (path === '/host' || path === '/host/results')
        return _jsx(Library, { tab: path === '/host' ? 'quizzes' : 'results' });
    if (path === '/play')
        return _jsx(Play, {});
    return _jsx(Home, {});
}
