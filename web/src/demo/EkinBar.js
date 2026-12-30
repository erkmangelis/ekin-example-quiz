import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { isDemo, libraryExpiresAt } from '../lib/api';
import { Dialog } from '../ui/Dialog';
import { Bot, Copy, External, Info, Phone, Refresh } from '../ui/Icons';
import { useToast } from '../ui/Toast';
import { Practice } from './bots';
import './ekin.css';
// Everything in this file is about the demo, not about the quiz. It is the only part of the page
// in Ekin's colours; the app itself has its own look.
const REPO = 'https://github.com/erkmangelis/ekin-example-quiz';
const COMMAND = 'ek new Quiz -t session --transport websocket --codec json --auth none --db postgres --presence none --agents claude';
const CONFIGURATOR = 'https://getekin.dev/new/session/?name=Quiz&transport=websocket&codec=json&auth=none&db=postgres&presence=none&agents=claude';
const OPTIONS = [
    ['ek-session', 'The real-time template: WebSocket sessions with a versioned handshake, resume after a drop, and rooms that each run on their own loop. Every game is a room named by its PIN.'],
    ['rooms and ticks', 'The quiz is an IRoomGame. It has no clock: the room passes it the time between ticks (ten a second), so answers are timed by the server and a test plays a whole game in a few lines.'],
    ['--db postgres', 'Quizzes and libraries are tables of their own; finished games go into the template\'s round results table, written in the background so a room never waits.'],
    ['--auth none', 'Players need no account. Hosts have none here either: a library belongs to a private key kept in the browser. A real product would sign hosts in.'],
    ['--transport websocket, --codec json', 'Phones and laptops are browsers, so plain WebSocket and JSON are enough.'],
    ['--agents claude', 'Built by an AI agent following the generated AGENTS.md.'],
];
export function EkinBar({ path }) {
    const [hidden, setHidden] = useState(() => sessionStorage.getItem('quiz.bar') === 'hidden');
    const [panel, setPanel] = useState(null);
    const pin = path.match(/^\/host\/game\/(\d{6})$/)?.[1] ?? null;
    const hide = (value) => {
        setHidden(value);
        sessionStorage.setItem('quiz.bar', value ? 'hidden' : 'shown');
    };
    if (!isDemo())
        return null;
    return (_jsxs(_Fragment, { children: [hidden ? (_jsxs("button", { type: "button", className: "ekin-pill", onClick: () => hide(false), "aria-label": "Show the Ekin example bar", children: [_jsx("img", { src: "/ekin-mark.svg", alt: "", width: "18", height: "18" }), " Ekin example"] })) : (_jsx("div", { className: "ekin-bar", role: "region", "aria-label": "About this example", children: _jsxs("div", { className: "ekin-bar-inner", children: [_jsx("img", { src: "/ekin-mark.svg", alt: "", width: "22", height: "22" }), _jsxs("p", { className: "ekin-bar-text", children: [_jsx("strong", { children: "Example app made with Ekin." }), ' ', _jsx("span", { className: "ekin-bar-sub", children: "Your own quiz library in this tab: host a game, then join it from your phone or another tab. Close the tab and it starts fresh." })] }), _jsxs("div", { className: "ekin-bar-actions", children: [pin && (_jsxs("button", { type: "button", className: "ekin-btn", onClick: () => setPanel('practice'), children: [_jsx(Bot, {}), " ", _jsx("span", { children: "Practice players" }), Practice.count() > 0 && _jsx("span", { className: "ekin-count", children: Practice.count() })] })), _jsxs("button", { type: "button", className: "ekin-btn strong", onClick: () => setPanel('about'), children: [_jsx(Info, {}), " ", _jsx("span", { children: "How it's built" })] }), _jsx("button", { type: "button", className: "ekin-btn icon", onClick: () => hide(true), "aria-label": "Hide this bar", children: "\u00D7" })] })] }) })), panel === 'about' && _jsx(About, { onClose: () => setPanel(null) }), panel === 'practice' && pin && _jsx(PracticePanel, { pin: pin, onClose: () => setPanel(null) })] }));
}
function About({ onClose }) {
    const toast = useToast();
    const expires = libraryExpiresAt();
    return (_jsx(Dialog, { title: "How this app is built", onClose: onClose, drawer: true, children: _jsxs("div", { className: "stack ekin-about", style: { '--gap': '22px' }, children: [_jsxs("p", { children: ["A live quiz: the host writes questions and puts the game on a screen, players join from their phones with a PIN and answer against the clock. It was generated with ", _jsx("strong", { children: "Ekin 1.5.0" }), "'s session template, then the quiz room, the library API, the host's screen, the phone page and this demo were written on top."] }), _jsxs("section", { className: "stack", children: [_jsx("h3", { children: "The command" }), _jsxs("div", { className: "ekin-code", children: [_jsx("code", { children: COMMAND }), _jsx("button", { type: "button", className: "btn ghost icon-btn", "aria-label": "Copy the command", onClick: () => navigator.clipboard.writeText(COMMAND).then(() => toast('Command copied')), children: _jsx(Copy, {}) })] })] }), _jsxs("section", { className: "stack", children: [_jsx("h3", { children: "What each part does" }), _jsx("dl", { className: "ekin-options", children: OPTIONS.map(([option, why]) => (_jsxs("div", { children: [_jsx("dt", { children: _jsx("code", { children: option }) }), _jsx("dd", { children: why })] }, option))) })] }), _jsxs("section", { className: "stack", children: [_jsx("h3", { children: "Try it yourself" }), _jsxs("div", { className: "stack", style: { '--gap': '8px' }, children: [_jsxs("a", { className: "btn primary", href: CONFIGURATOR, target: "_blank", rel: "noopener noreferrer", children: ["Open this setup in the configurator ", _jsx(External, {})] }), _jsxs("a", { className: "btn", href: REPO, target: "_blank", rel: "noopener noreferrer", children: ["Source code ", _jsx(External, {})] }), _jsxs("a", { className: "btn", href: `${REPO}/blob/main/docs/findings.md`, target: "_blank", rel: "noopener noreferrer", children: ["What fit, and what didn't ", _jsx(External, {})] })] })] }), _jsxs("section", { className: "stack small muted", children: [_jsx("h3", { children: "Demo only" }), _jsxs("p", { children: ["Each tab gets a quiz library of its own with three sample quizzes, removed with its results ", expires ? `at ${new Date(expires).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'after two hours', ". Games are reachable only by their PIN, so nobody else sees yours unless you give it to them. The practice players are played by this page. None of this is part of the app itself."] }), _jsxs("button", { type: "button", className: "btn small", onClick: () => { Practice.removeAll(); sessionStorage.clear(); location.assign('/host'); }, children: [_jsx(Refresh, {}), " Start again with fresh quizzes"] })] })] }) }));
}
function PracticePanel({ pin, onClose }) {
    const [count, setCount] = useState(Practice.count());
    return (_jsx(Dialog, { title: "Practice players", onClose: onClose, drawer: true, children: _jsxs("div", { className: "stack", style: { '--gap': '16px' }, children: [_jsx("p", { className: "small muted", children: "Add players that this page plays for you, so you can try a game alone. Each one is a WebSocket client of its own, speaking the same protocol as a phone. They cannot see the right answer before the reveal, nobody can, so they guess." }), _jsxs("div", { className: "row", children: [_jsxs("button", { type: "button", className: "btn primary", disabled: count >= 10, onClick: () => { Practice.add(pin, 5); setCount(Practice.count()); }, children: [_jsx(Bot, {}), " Add 5 players"] }), _jsx("button", { type: "button", className: "btn", disabled: count === 0, onClick: () => { Practice.removeAll(); setCount(0); }, children: "Remove them" })] }), _jsxs("p", { className: "small", children: [count, " practice ", count === 1 ? 'player' : 'players', " in this game."] }), _jsx("hr", { style: { border: 0, borderTop: '1px solid var(--line)', width: '100%' } }), _jsxs("p", { className: "small muted", children: [_jsx(Phone, {}), " To play yourself, open ", _jsxs("a", { href: `/play?pin=${pin}`, target: "_blank", rel: "noopener", children: [location.host, "/play?pin=", pin] }), " in another tab or scan the QR code with your phone (when this server is reachable from it)."] })] }) }));
}
