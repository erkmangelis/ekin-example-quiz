import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { linkHandler } from '../lib/router';
import { Back } from '../ui/Icons';
import { Chrome } from './Chrome';
export function Result({ gameId }) {
    const [result, setResult] = useState(null);
    const [missing, setMissing] = useState(false);
    useEffect(() => { api(`/v1/results/${gameId}`).then(setResult).catch(() => setMissing(true)); }, [gameId]);
    return (_jsx(Chrome, { current: "results", children: _jsxs("div", { className: "stack", style: { '--gap': '20px' }, children: [_jsxs("a", { className: "btn ghost small", style: { justifySelf: 'start' }, href: "/host/results", onClick: linkHandler('/host/results'), children: [_jsx(Back, {}), " All results"] }), missing && _jsx("div", { className: "empty", children: "This result is not in your library." }), result && (_jsxs(_Fragment, { children: [_jsxs("div", { className: "stack", style: { '--gap': '4px' }, children: [_jsx("h1", { children: result.title }), _jsxs("p", { className: "muted", children: [new Date(result.endedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }), " \u00B7 PIN ", result.pin, " \u00B7 ", result.questions, " questions \u00B7 ", result.players.length, " players"] })] }), _jsx("div", { className: "card", style: { padding: 0, overflow: 'hidden' }, children: _jsxs("table", { className: "table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { className: "num", children: "Rank" }), _jsx("th", { children: "Player" }), _jsx("th", { className: "num", children: "Right answers" }), _jsx("th", { className: "num", children: "Points" })] }) }), _jsx("tbody", { children: result.players.map((p, i) => (_jsxs("tr", { children: [_jsx("td", { className: "num", children: p.rank }), _jsx("td", { children: p.name }), _jsxs("td", { className: "num", children: [p.correct, " / ", result.questions] }), _jsx("td", { className: "num", children: p.score.toLocaleString('en-GB') })] }, i))) })] }) })] }))] }) }));
}
