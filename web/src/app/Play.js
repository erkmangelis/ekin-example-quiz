import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import { isDemo } from '../lib/api';
import { navigate } from '../lib/router';
import { rejoinKey } from '../lib/session';
import { useGame, useRemaining } from '../lib/useGame';
import { Check, Close, Wifi } from '../ui/Icons';
import { Shape } from '../ui/Shapes';
const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 >= 11 && n % 100 <= 13) || n % 10 > 3 ? 0 : n % 10]}`;
/** A player's phone: PIN, nickname, then the game. */
export function Play() {
    const pinFromLink = new URLSearchParams(location.search).get('pin') ?? '';
    const [pin, setPin] = useState(/^\d{6}$/.test(pinFromLink) ? pinFromLink : '');
    const [typed, setTyped] = useState(pinFromLink);
    const [name, setName] = useState(() => sessionStorage.getItem(`quiz.name.${pin}`) ?? '');
    if (!pin) {
        return (_jsx(Phone, { children: _jsxs("form", { className: "phone-card", style: { marginTop: 'auto', marginBottom: 'auto' }, onSubmit: (e) => { e.preventDefault(); if (/^\d{6}$/.test(typed)) {
                    setPin(typed);
                    navigate(`/play?pin=${typed}`, true);
                } }, children: [_jsx("h1", { children: "Join a game" }), _jsx("input", { className: "input pin-input", inputMode: "numeric", autoComplete: "off", autoFocus: true, maxLength: 6, placeholder: "Game PIN", "aria-label": "Game PIN", value: typed, onChange: (e) => setTyped(e.target.value.replace(/\D/g, '')) }), _jsx("button", { type: "submit", className: "btn primary big", disabled: !/^\d{6}$/.test(typed), children: "Next" })] }) }));
    }
    return _jsx(Game, { pin: pin, savedName: name, onName: (n) => { setName(n); sessionStorage.setItem(`quiz.name.${pin}`, n); }, onLeave: () => { setPin(''); setTyped(''); navigate('/play', true); } }, pin);
}
function Game({ pin, savedName, onName, onLeave }) {
    const rejoin = rejoinKey(pin, isDemo());
    const [draft, setDraft] = useState(savedName);
    const [claimed, setClaimed] = useState(savedName !== '');
    const [problem, setProblem] = useState(null);
    const [fatal, setFatal] = useState(null);
    const [answer, setAnswer] = useState(null);
    const onJoined = useCallback((socket) => {
        // Coming back (a reload, a new session): the rejoin key finds the same place, whatever the name.
        if (claimed)
            socket.input({ action: 'play', name: savedName || 'Player', rejoin });
    }, [claimed, savedName, rejoin]);
    const onError = useCallback((error) => {
        switch (error.code) {
            case 'no-such-room':
            case 'join-refused':
            case 'game-over':
                setFatal('There is no open game with that PIN. Check the number on the screen.');
                break;
            case 'removed':
                setFatal('The host removed you from this game.');
                break;
            case 'name-taken':
            case 'invalid-nickname':
            case 'locked':
            case 'game-full':
                setClaimed(false);
                setProblem(error.message);
                break;
            default:
                setProblem(error.message);
        }
    }, []);
    const { state, status, socket } = useGame(pin, 'Player', `quiz.session.play.${pin}`, onJoined, onError);
    const me = state?.players.find((p) => socket?.sessionId && p.member === socket.sessionId) ?? null;
    useEffect(() => {
        if (state && state.phase !== 'question')
            setAnswer(null);
    }, [state?.phase, state?.index]);
    if (fatal) {
        return (_jsx(Phone, { children: _jsxs("div", { className: "feedback", children: [_jsx("div", { className: "badge no", children: _jsx(Close, {}) }), _jsx("p", { className: "big", style: { fontSize: '1.5rem' }, children: fatal }), _jsx("button", { type: "button", className: "btn primary big", onClick: onLeave, children: "Try another PIN" })] }) }));
    }
    const join = (event) => {
        event.preventDefault();
        const name = draft.trim();
        if (!name || !socket)
            return;
        setProblem(null);
        onName(name);
        setClaimed(true);
        socket.input({ action: 'play', name, rejoin });
    };
    return (_jsxs(Phone, { status: status, name: me?.name, score: me?.score, children: [!me && !claimed && (_jsxs("form", { className: "phone-card", style: { marginTop: 'auto', marginBottom: 'auto' }, onSubmit: join, children: [_jsx("h1", { children: state?.title ?? 'Join the game' }), _jsxs("p", { className: "muted small", children: ["Game PIN ", pin, ". Pick the nickname everyone will see."] }), _jsx("input", { className: "input", autoFocus: true, maxLength: 20, placeholder: "Nickname", "aria-label": "Nickname", value: draft, onChange: (e) => setDraft(e.target.value), style: { height: 52, fontSize: '1.2rem' } }), problem && _jsx("p", { className: "error-text", role: "alert", children: problem }), _jsx("button", { type: "submit", className: "btn primary big", disabled: !draft.trim() || !socket, style: { background: 'var(--accent)', borderColor: 'var(--accent)', color: '#fff' }, children: "Join" })] })), !me && claimed && _jsx(Waiting, { text: "Joining\u2026" }), me && state && _jsx(Playing, { state: state, me: me, answer: answer, onAnswer: (choice) => { setAnswer({ index: state.index, choice }); socket?.input({ action: 'answer', question: state.index, choice }); } })] }));
}
function Playing({ state, me, answer, onAnswer }) {
    const remaining = useRemaining(state);
    const of = state.players.length;
    switch (state.phase) {
        case 'lobby':
            return _jsx(Waiting, { big: `You're in, ${me.name}!`, text: state.hostOnline ? 'Look for your name on the screen. The game starts soon.' : 'Waiting for the host.' });
        case 'countdown':
            return _jsx(Waiting, { big: `Question ${state.index + 1}`, text: state.question?.text ?? 'Get ready…' });
        case 'question': {
            const answered = me.answered || answer?.index === state.index;
            if (answered)
                return _jsx(Waiting, { big: "Answer locked in", text: "Waiting for the others\u2026" });
            const choices = state.question?.choices ?? [];
            return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "row spread", children: [_jsxs("span", { className: "muted small", children: ["Question ", state.index + 1, " of ", state.total] }), _jsxs("span", { className: "pill", children: [remaining, "s"] })] }), _jsx("p", { style: { fontWeight: 700, fontSize: '1.15rem' }, children: state.question?.text }), _jsx("div", { className: `pads${choices.length === 2 ? ' two' : ''}`, children: choices.map((choice, i) => (_jsxs("button", { type: "button", className: `pad a${i}`, onClick: () => onAnswer(i), children: [_jsx(Shape, { index: i }), " ", _jsx("span", { children: choice })] }, i))) })] }));
        }
        case 'reveal':
        case 'leaderboard':
            return (_jsxs("div", { className: "feedback", children: [_jsx("div", { className: `badge ${me.lastCorrect ? 'ok' : 'no'}`, children: me.lastCorrect ? _jsx(Check, {}) : _jsx(Close, {}) }), _jsx("p", { className: "big", children: me.lastCorrect ? 'Correct' : me.answered ? 'Not this time' : "Time's up" }), me.lastCorrect && _jsxs("p", { className: "pill", children: ["+", me.lastPoints, " points"] }), _jsxs("p", { className: "score-line", children: ["You are ", ordinal(me.rank), " of ", of, " \u00B7 ", me.score.toLocaleString('en-GB'), " points"] })] }));
        case 'finished':
            return (_jsxs("div", { className: "feedback", children: [_jsx("p", { className: "muted", children: state.title }), _jsxs("p", { className: "big", children: ["You finished ", ordinal(me.rank)] }), _jsxs("p", { className: "score-line", children: [me.score.toLocaleString('en-GB'), " points \u00B7 ", of, " players"] }), me.rank <= 3 && _jsx("p", { className: "pill", children: "On the podium" })] }));
    }
}
function Waiting({ big, text }) {
    return (_jsxs("div", { className: "feedback", children: [big ? _jsx("p", { className: "big", children: big }) : _jsx("div", { className: "spinner" }), _jsx("p", { className: "score-line", children: text })] }));
}
function Phone({ children, status, name, score }) {
    return (_jsx("div", { className: "stage", children: _jsxs("div", { className: "phone", children: [_jsxs("div", { className: "phone-head", children: [_jsxs("span", { className: "row", style: { '--gap': '8px' }, children: [_jsx("img", { src: "/favicon.svg", alt: "", width: "24", height: "24" }), " ", name ?? 'Quizroom'] }), status && status !== 'open' ? _jsxs("span", { className: "pill warn", children: [_jsx(Wifi, {}), " Reconnecting\u2026"] }) : score !== undefined ? _jsx("span", { className: "pill", children: score.toLocaleString('en-GB') }) : null] }), children] }) }));
}
