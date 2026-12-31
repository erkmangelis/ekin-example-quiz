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

const OPTIONS: [string, string][] = [
  ['ek-session', 'The real-time template: WebSocket sessions with a versioned handshake, resume after a drop, and rooms that each run on their own loop. Every game is a room named by its PIN.'],
  ['rooms and ticks', 'The quiz is an IRoomGame. It has no clock: the room passes it the time between ticks (ten a second), so answers are timed by the server and a test plays a whole game in a few lines.'],
  ['--db postgres', 'Quizzes and libraries are tables of their own; finished games go into the template\'s round results table, written in the background so a room never waits.'],
  ['--auth none', 'Players need no account. Hosts have none here either: a library belongs to a private key kept in the browser. A real product would sign hosts in.'],
  ['--transport websocket, --codec json', 'Phones and laptops are browsers, so plain WebSocket and JSON are enough.'],
  ['--agents claude', 'Built by an AI agent following the generated AGENTS.md.'],
];

export function EkinBar({ path }: { path: string }) {
  const [hidden, setHidden] = useState(() => sessionStorage.getItem('quiz.bar') === 'hidden');
  const [panel, setPanel] = useState<'about' | 'practice' | null>(null);
  const pin = path.match(/^\/host\/game\/(\d{6})$/)?.[1] ?? null;

  const hide = (value: boolean) => {
    setHidden(value);
    sessionStorage.setItem('quiz.bar', value ? 'hidden' : 'shown');
  };

  if (!isDemo()) return null;

  return (
    <>
      {hidden ? (
        <button type="button" className="ekin-pill" onClick={() => hide(false)} aria-label="Show the Ekin example bar">
          <img src="/ekin-mark.svg" alt="" width="18" height="18" /> Ekin example
        </button>
      ) : (
        <div className="ekin-bar" role="region" aria-label="About this example">
          <div className="ekin-bar-inner">
            <img src="/ekin-mark.svg" alt="" width="22" height="22" />
            <p className="ekin-bar-text">
              <strong>Example app made with Ekin.</strong>{' '}
              <span className="ekin-bar-sub">Your own quiz library in this tab: host a game, then join it from your phone or another tab. Close the tab and it starts fresh.</span>
            </p>
            <div className="ekin-bar-actions">
              {pin && (
                <button type="button" className="ekin-btn" onClick={() => setPanel('practice')}>
                  <Bot /> <span>Practice players</span>{Practice.count() > 0 && <span className="ekin-count">{Practice.count()}</span>}
                </button>
              )}
              <button type="button" className="ekin-btn strong" onClick={() => setPanel('about')}>
                <Info /> <span>How it's built</span>
              </button>
              <button type="button" className="ekin-btn icon" onClick={() => hide(true)} aria-label="Hide this bar">×</button>
            </div>
          </div>
        </div>
      )}
      {panel === 'about' && <About onClose={() => setPanel(null)} />}
      {panel === 'practice' && pin && <PracticePanel pin={pin} onClose={() => setPanel(null)} />}
    </>
  );
}

function About({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const expires = libraryExpiresAt();
  return (
    <Dialog title="How this app is built" onClose={onClose} drawer>
      <div className="stack ekin-about" style={{ '--gap': '22px' } as React.CSSProperties}>
        <p>
          A live quiz: the host writes questions and puts the game on a screen, players join from their phones with a PIN and answer
          against the clock. It was generated with <strong>Ekin 1.5.0</strong>'s session template and updated to 1.8.0 with <code>ek update</code>, then the quiz room, the library API,
          the host's screen, the phone page and this demo were written on top.
        </p>

        <section className="stack">
          <h3>The command</h3>
          <div className="ekin-code">
            <code>{COMMAND}</code>
            <button type="button" className="btn ghost icon-btn" aria-label="Copy the command" onClick={() => navigator.clipboard.writeText(COMMAND).then(() => toast('Command copied'))}>
              <Copy />
            </button>
          </div>
        </section>

        <section className="stack">
          <h3>What each part does</h3>
          <dl className="ekin-options">
            {OPTIONS.map(([option, why]) => (
              <div key={option}>
                <dt><code>{option}</code></dt>
                <dd>{why}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="stack">
          <h3>Try it yourself</h3>
          <div className="stack" style={{ '--gap': '8px' } as React.CSSProperties}>
            <a className="btn primary" href={CONFIGURATOR} target="_blank" rel="noopener noreferrer">Open this setup in the configurator <External /></a>
            <a className="btn" href={REPO} target="_blank" rel="noopener noreferrer">Source code <External /></a>
            <a className="btn" href={`${REPO}/blob/main/docs/findings.md`} target="_blank" rel="noopener noreferrer">What fit, and what didn't <External /></a>
          </div>
        </section>

        <section className="stack small muted">
          <h3>Demo only</h3>
          <p>
            Each tab gets a quiz library of its own with three sample quizzes, removed with its results {expires ? `at ${new Date(expires).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'after two hours'}.
            Games are reachable only by their PIN, so nobody else sees yours unless you give it to them. The practice players are played by this page. None of this is part of the app itself.
          </p>
          <button type="button" className="btn small" onClick={() => { Practice.removeAll(); sessionStorage.clear(); location.assign('/host'); }}>
            <Refresh /> Start again with fresh quizzes
          </button>
        </section>
      </div>
    </Dialog>
  );
}

function PracticePanel({ pin, onClose }: { pin: string; onClose: () => void }) {
  const [count, setCount] = useState(Practice.count());
  return (
    <Dialog title="Practice players" onClose={onClose} drawer>
      <div className="stack" style={{ '--gap': '16px' } as React.CSSProperties}>
        <p className="small muted">
          Add players that this page plays for you, so you can try a game alone. Each one is a WebSocket client of its own, speaking the same
          protocol as a phone. They cannot see the right answer before the reveal, nobody can, so they guess.
        </p>
        <div className="row">
          <button type="button" className="btn primary" disabled={count >= 10} onClick={() => { Practice.add(pin, 5); setCount(Practice.count()); }}><Bot /> Add 5 players</button>
          <button type="button" className="btn" disabled={count === 0} onClick={() => { Practice.removeAll(); setCount(0); }}>Remove them</button>
        </div>
        <p className="small">{count} practice {count === 1 ? 'player' : 'players'} in this game.</p>
        <hr style={{ border: 0, borderTop: '1px solid var(--line)', width: '100%' }} />
        <p className="small muted"><Phone /> To play yourself, open <a href={`/play?pin=${pin}`} target="_blank" rel="noopener">{location.host}/play?pin={pin}</a> in another tab or scan the QR code with your phone (when this server is reachable from it).</p>
      </div>
    </Dialog>
  );
}
