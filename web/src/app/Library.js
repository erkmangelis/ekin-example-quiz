import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import { api, hostKeys } from '../lib/api';
import { linkHandler, navigate } from '../lib/router';
import { Copy, Edit, Play, Plus, Trash } from '../ui/Icons';
import { useToast } from '../ui/Toast';
import { Chrome } from './Chrome';
const when = (iso) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export function Library({ tab }) {
    return _jsx(Chrome, { current: tab, children: tab === 'quizzes' ? _jsx(Quizzes, {}) : _jsx(Results, {}) });
}
function Quizzes() {
    const toast = useToast();
    const [quizzes, setQuizzes] = useState(null);
    const [busy, setBusy] = useState(null);
    const load = useCallback(() => api('/v1/quizzes').then(setQuizzes).catch((e) => toast(e.message)), [toast]);
    useEffect(() => { load(); }, [load]);
    const host = async (quiz) => {
        setBusy(quiz.id);
        try {
            const game = await api('/v1/games', { method: 'POST', body: JSON.stringify({ quizId: quiz.id }) });
            hostKeys.set(game.pin, game.hostKey);
            navigate(`/host/game/${game.pin}`);
        }
        catch (e) {
            toast(e.message);
            setBusy(null);
        }
    };
    const copy = async (quiz) => {
        await api(`/v1/quizzes/${quiz.id}/copy`, { method: 'POST' }).catch((e) => toast(e.message));
        load();
    };
    const remove = async (quiz) => {
        if (!window.confirm(`Delete "${quiz.title}"? Past results stay.`))
            return;
        await api(`/v1/quizzes/${quiz.id}`, { method: 'DELETE' }).catch((e) => toast(e.message));
        load();
    };
    return (_jsxs("div", { className: "stack", style: { '--gap': '22px' }, children: [_jsxs("div", { className: "row spread", children: [_jsxs("div", { className: "stack", style: { '--gap': '4px' }, children: [_jsx("h1", { children: "Your quizzes" }), _jsx("p", { className: "muted", children: "Pick one and press Host: the game opens with a PIN for everyone to join." })] }), _jsxs("button", { type: "button", className: "btn primary", onClick: () => navigate('/host/new'), children: [_jsx(Plus, {}), " New quiz"] })] }), quizzes === null ? null : quizzes.length === 0 ? (_jsxs("div", { className: "empty stack", children: [_jsx("p", { children: "No quizzes yet." }), _jsx("div", { children: _jsxs("button", { type: "button", className: "btn primary", onClick: () => navigate('/host/new'), children: [_jsx(Plus, {}), " Write your first quiz"] }) })] })) : (_jsx("div", { className: "quiz-grid", children: quizzes.map((quiz) => (_jsxs("article", { className: "card quiz-card", children: [_jsxs("div", { className: "stack", style: { '--gap': '4px' }, children: [_jsx("h3", { children: quiz.title }), _jsxs("p", { className: "small muted", children: [quiz.questions, " ", quiz.questions === 1 ? 'question' : 'questions', " \u00B7 edited ", when(quiz.updatedAt)] })] }), _jsxs("div", { className: "row", style: { '--gap': '6px' }, children: [_jsxs("button", { type: "button", className: "btn primary grow", disabled: busy !== null, onClick: () => host(quiz), children: [_jsx(Play, {}), " ", busy === quiz.id ? 'Opening…' : 'Host'] }), _jsx("a", { className: "btn icon-btn", href: `/host/edit/${quiz.id}`, onClick: linkHandler(`/host/edit/${quiz.id}`), "aria-label": `Edit ${quiz.title}`, title: "Edit", children: _jsx(Edit, {}) }), _jsx("button", { type: "button", className: "btn icon-btn", onClick: () => copy(quiz), "aria-label": `Copy ${quiz.title}`, title: "Copy", children: _jsx(Copy, {}) }), _jsx("button", { type: "button", className: "btn icon-btn danger", onClick: () => remove(quiz), "aria-label": `Delete ${quiz.title}`, title: "Delete", children: _jsx(Trash, {}) })] })] }, quiz.id))) }))] }));
}
function Results() {
    const toast = useToast();
    const [results, setResults] = useState(null);
    useEffect(() => { api('/v1/results').then(setResults).catch((e) => toast(e.message)); }, [toast]);
    return (_jsxs("div", { className: "stack", style: { '--gap': '22px' }, children: [_jsxs("div", { className: "stack", style: { '--gap': '4px' }, children: [_jsx("h1", { children: "Results" }), _jsx("p", { className: "muted", children: "Every finished game, newest first." })] }), results === null ? null : results.length === 0 ? (_jsx("div", { className: "empty", children: "No finished games yet. Host a quiz and play it to the end." })) : (_jsx("div", { className: "card", style: { padding: 0, overflow: 'hidden' }, children: _jsxs("table", { className: "table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Quiz" }), _jsx("th", { children: "Played" }), _jsx("th", { className: "num", children: "Players" }), _jsx("th", { children: "Winner" })] }) }), _jsx("tbody", { children: results.map((r) => (_jsxs("tr", { children: [_jsx("td", { children: _jsx("a", { href: `/host/results/${r.gameId}`, onClick: linkHandler(`/host/results/${r.gameId}`), children: r.title }) }), _jsx("td", { className: "muted", children: when(r.endedAt) }), _jsx("td", { className: "num", children: r.players }), _jsx("td", { children: r.winner ?? '—' })] }, r.gameId))) })] }) }))] }));
}
