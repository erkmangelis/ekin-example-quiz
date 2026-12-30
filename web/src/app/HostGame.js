import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useState } from 'react';
import { hostKeys } from '../lib/api';
import { linkHandler, navigate } from '../lib/router';
import { useGame, useRemaining } from '../lib/useGame';
import { Check, Close, Lock, Next, Stop, Unlock, Users, Wifi } from '../ui/Icons';
import { Qr } from '../ui/Qr';
import { Shape } from '../ui/Shapes';
import { useToast } from '../ui/Toast';
/** The host's screen, meant for a projector: the lobby, each question, the reveal and the podium. */
export function HostGame({ pin }) {
    const toast = useToast();
    const key = hostKeys.get(pin);
    const [problem, setProblem] = useState(key ? null : 'This game was started in another tab. Start it again from your quizzes.');
    const onJoined = useCallback((socket) => { if (key)
        socket.input({ action: 'host', key }); }, [key]);
    const onError = useCallback((error) => {
        if (error.code === 'no-such-room' || error.code === 'join-refused' || error.code === 'wrong-host-key' || error.code === 'game-over')
            setProblem('This game is no longer open. Start it again from your quizzes.');
        else
            toast(error.message);
    }, [toast]);
    const { state, status, socket } = useGame(pin, 'Host', `quiz.session.host.${pin}`, onJoined, onError);
    const send = (data) => socket?.input(data);
    if (problem) {
        return (_jsx("div", { className: "stage", children: _jsxs("div", { className: "big-center", children: [_jsx("h1", { children: problem }), _jsx("button", { type: "button", className: "btn primary big", onClick: () => navigate('/host'), children: "Your quizzes" })] }) }));
    }
    const joinUrl = `${location.host}/play`;
    return (_jsxs("div", { className: "stage", children: [_jsxs("div", { className: "stage-top", children: [_jsxs("a", { href: "/host", onClick: linkHandler('/host'), className: "row", style: { '--gap': '10px', color: 'inherit', textDecoration: 'none', fontWeight: 750 }, children: [_jsx("img", { src: "/favicon.svg", alt: "", width: "28", height: "28" }), " Quizroom"] }), _jsx("span", { className: "muted grow", children: state?.title }), state && state.phase !== 'lobby' && _jsxs("span", { className: "pill", children: ["PIN ", pin] }), status !== 'open' && _jsxs("span", { className: "pill warn", children: [_jsx(Wifi, {}), " Reconnecting\u2026"] })] }), _jsx("main", { className: "stage-main", children: state ? _jsx(Screen, { state: state, pin: pin, joinUrl: joinUrl, send: send }) : _jsx("div", { className: "big-center", children: _jsx("div", { className: "spinner" }) }) }), state && _jsx(Controls, { state: state, send: send })] }));
}
function Screen({ state, pin, joinUrl, send }) {
    const remaining = useRemaining(state);
    switch (state.phase) {
        case 'lobby':
            return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "lobby", children: [_jsxs("div", { className: "join-how", children: [_jsx("span", { className: "label", children: "Join at" }), _jsx("span", { className: "url", children: joinUrl }), _jsx("span", { className: "label", style: { marginTop: 10 }, children: "with the game PIN" }), _jsxs("span", { className: "pin", children: [pin.slice(0, 3), " ", pin.slice(3)] })] }), _jsx(Qr, { text: `${location.origin}/play?pin=${pin}`, label: `QR code to join game ${pin}` })] }), _jsxs("div", { className: "row spread", children: [_jsxs("span", { className: "pill", children: [_jsx(Users, {}), " ", state.players.length, " ", state.players.length === 1 ? 'player' : 'players'] }), state.locked && _jsxs("span", { className: "pill warn", children: [_jsx(Lock, {}), " Locked: nobody new can join"] })] }), state.players.length === 0 ? (_jsx("p", { className: "muted center", style: { fontSize: '1.3rem', marginTop: 30 }, children: "Waiting for players\u2026" })) : (_jsx("div", { className: "names", "aria-label": "Players", children: state.players.map((p) => (_jsxs("button", { type: "button", className: "name-chip", title: `Remove ${p.name}`, "aria-label": `Remove ${p.name}`, onClick: () => send({ action: 'kick', player: p.id }), children: [p.name, " ", _jsx(Close, {})] }, p.id))) }))] }));
        case 'countdown':
            return (_jsxs("div", { className: "big-center", children: [_jsxs("span", { className: "pill", children: ["Question ", state.index + 1, " of ", state.total] }), _jsx("h1", { className: "q-text", children: state.question?.text }), _jsx("span", { className: "countdown-n", "aria-live": "polite", children: remaining ?? '' })] }));
        case 'question':
        case 'reveal': {
            const q = state.question;
            const revealed = state.phase === 'reveal';
            const max = Math.max(1, ...(state.counts ?? [1]));
            return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "q-head", children: [_jsxs("span", { className: "pill", children: ["Question ", state.index + 1, " of ", state.total] }), _jsx("span", { className: "grow" }), revealed ? null : (_jsxs(_Fragment, { children: [_jsxs("span", { className: "pill", children: [_jsx(Users, {}), " ", state.answered, " of ", state.players.filter((p) => p.member).length, " answered"] }), _jsx("div", { className: "timer", style: { '--left': (remaining ?? 0) / q.seconds }, "aria-label": `${remaining} seconds left`, children: _jsx("span", { children: remaining }) })] }))] }), _jsx("h1", { className: "q-text", children: q.text }), revealed && state.counts && (_jsx("div", { className: "bars", "aria-label": "How many picked each answer", children: state.counts.map((n, i) => (_jsxs("div", { className: "bar", style: { opacity: i === state.correct ? 1 : 0.45 }, children: [_jsx("span", { className: "n", children: n }), _jsx("div", { className: `fill a${i}`, style: { height: `${(n / max) * 150 + 8}px` }, children: _jsx(Shape, { index: i, size: 26 }) })] }, i))) })), _jsx("div", { className: "answers", children: (q.choices ?? []).map((choice, i) => (_jsxs("div", { className: `answer a${i}${revealed && i !== state.correct ? ' dim' : ''}${revealed && i === state.correct ? ' right' : ''}`, children: [_jsx(Shape, { index: i }), " ", _jsx("span", { children: choice }), revealed && i === state.correct && _jsx("span", { className: "tick", children: _jsx(Check, {}) })] }, i))) })] }));
        }
        case 'leaderboard':
            return (_jsxs(_Fragment, { children: [_jsx("h1", { className: "center", style: { fontSize: '2.4rem' }, children: "Leaderboard" }), _jsx(Board, { state: state })] }));
        case 'finished':
            return _jsx(Podium, { state: state });
    }
}
function Board({ state }) {
    const top = state.players.slice(0, 5);
    if (top.length === 0)
        return _jsx("p", { className: "muted center", children: "Nobody is playing." });
    return (_jsx("ol", { className: "board", style: { listStyle: 'none', padding: 0, margin: '0 auto' }, children: top.map((p, i) => (_jsxs("li", { className: "board-row", style: { animationDelay: `${i * 70}ms` }, children: [_jsx("span", { className: "rank", children: p.rank }), _jsx("span", { children: p.name }), _jsxs("span", { className: "pts", children: [p.lastPoints ? _jsxs("span", { className: "gain", children: ["+", p.lastPoints] }) : null, p.score.toLocaleString('en-GB')] })] }, p.id))) }));
}
function Podium({ state }) {
    const [first, second, third] = state.players;
    const step = (p, place) => p ? (_jsxs("div", { className: `step p${place}`, children: [_jsx("span", { className: "who", children: p.name }), _jsxs("span", { className: "muted", children: [p.score.toLocaleString('en-GB'), " points"] }), _jsx("div", { className: "block", children: place })] })) : _jsx("div", { className: "step" });
    return (_jsxs(_Fragment, { children: [_jsxs("h1", { className: "center", style: { fontSize: '2.4rem' }, children: [state.title, ": the winners"] }), _jsxs("div", { className: "podium", children: [step(second, 2), step(first, 1), step(third, 3)] })] }));
}
function Controls({ state, send }) {
    const next = {
        lobby: { label: 'Start', action: 'start', disabled: state.players.length === 0 },
        countdown: { label: 'Show answers now', action: 'next', disabled: false },
        question: { label: 'Close the question', action: 'next', disabled: false },
        reveal: { label: 'Leaderboard', action: 'next', disabled: false },
        leaderboard: { label: state.index + 1 < state.total ? 'Next question' : 'Podium', action: 'next', disabled: false },
        finished: null,
    }[state.phase];
    return (_jsxs("div", { className: "stage-bottom", children: [state.phase !== 'finished' && (_jsx("button", { type: "button", className: "btn", onClick: () => send({ action: 'lock', locked: !state.locked }), children: state.locked ? _jsxs(_Fragment, { children: [_jsx(Unlock, {}), " Unlock"] }) : _jsxs(_Fragment, { children: [_jsx(Lock, {}), " Lock"] }) })), _jsx("span", { className: "grow" }), state.phase !== 'finished' && state.phase !== 'lobby' && (_jsxs("button", { type: "button", className: "btn", onClick: () => send({ action: 'end' }), children: [_jsx(Stop, {}), " End game"] })), state.phase === 'finished' && _jsx("button", { type: "button", className: "btn", onClick: () => navigate('/host/results'), children: "See results" }), state.phase === 'finished' && _jsx("button", { type: "button", className: "btn primary", onClick: () => navigate('/host'), children: "Back to your quizzes" }), next && _jsxs("button", { type: "button", className: "btn primary big", disabled: next.disabled, onClick: () => send({ action: next.action }), children: [next.label, " ", _jsx(Next, {})] })] }));
}
