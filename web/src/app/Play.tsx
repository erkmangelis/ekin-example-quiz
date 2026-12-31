import { useCallback, useEffect, useState } from 'react';
import { isDemo } from '../lib/api';
import { navigate } from '../lib/router';
import { rejoinKey, type QuizSocket, type ServerError } from '../lib/session';
import type { PlayerView, QuizDirect, QuizState } from '../lib/types';
import { useGame, useRemaining } from '../lib/useGame';
import { Check, Close, Wifi } from '../ui/Icons';
import { Shape } from '../ui/Shapes';

const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 >= 11 && n % 100 <= 13) || n % 10 > 3 ? 0 : n % 10]}`;

/** A player's phone: PIN, nickname, then the game. */
export function Play() {
  const pinFromLink = new URLSearchParams(location.search).get('pin') ?? '';
  const [pin, setPin] = useState(/^\d{6}$/.test(pinFromLink) ? pinFromLink : '');
  const [typed, setTyped] = useState(pinFromLink);
  const [name, setName] = useState(() => sessionStorage.getItem(`quiz.name.${pin}`) ?? '');

  if (!pin) {
    return (
      <Phone>
        <form className="phone-card" style={{ marginTop: 'auto', marginBottom: 'auto' }} onSubmit={(e) => { e.preventDefault(); if (/^\d{6}$/.test(typed)) { setPin(typed); navigate(`/play?pin=${typed}`, true); } }}>
          <h1>Join a game</h1>
          <input className="input pin-input" inputMode="numeric" autoComplete="off" autoFocus maxLength={6} placeholder="Game PIN" aria-label="Game PIN" value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, ''))} />
          <button type="submit" className="btn primary big" disabled={!/^\d{6}$/.test(typed)}>Next</button>
        </form>
      </Phone>
    );
  }
  return <Game key={pin} pin={pin} savedName={name} onName={(n) => { setName(n); sessionStorage.setItem(`quiz.name.${pin}`, n); }} onLeave={() => { setPin(''); setTyped(''); navigate('/play', true); }} />;
}

function Game({ pin, savedName, onName, onLeave }: { pin: string; savedName: string; onName: (name: string) => void; onLeave: () => void }) {
  const rejoin = rejoinKey(pin, isDemo());
  const [draft, setDraft] = useState(savedName);
  const [claimed, setClaimed] = useState(savedName !== '');
  const [problem, setProblem] = useState<string | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [answer, setAnswer] = useState<{ index: number; choice: number } | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);

  const onJoined = useCallback((socket: QuizSocket) => {
    // Coming back (a reload, a new session): the rejoin key finds the same place, whatever the name.
    if (claimed) socket.input({ action: 'play', name: savedName || 'Player', rejoin });
  }, [claimed, savedName, rejoin]);
  const onError = useCallback((error: ServerError) => {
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
  // The game tells this phone alone which place is its own, and what it chose if it came back mid-question.
  const onDirect = useCallback((message: QuizDirect) => {
    if (message.kind === 'removed') {
      setFatal('The host removed you from this game.');
      return;
    }
    setPlayerId(message.player ?? null);
    if (!message.player) setClaimed(false);
    if (message.question !== undefined && message.choice !== undefined) setAnswer({ index: message.question, choice: message.choice });
  }, []);
  const { state, status, socket } = useGame(pin, 'Player', `quiz.session.play.${pin}`, onJoined, onError, onDirect);
  const me = state?.players.find((p) => p.id === playerId) ?? null;

  useEffect(() => {
    if (state && state.phase !== 'question') setAnswer(null);
  }, [state?.phase, state?.index]);

  if (fatal) {
    return (
      <Phone>
        <div className="feedback">
          <div className="badge no"><Close /></div>
          <p className="big" style={{ fontSize: '1.5rem' }}>{fatal}</p>
          <button type="button" className="btn primary big" onClick={onLeave}>Try another PIN</button>
        </div>
      </Phone>
    );
  }

  const join = (event: React.FormEvent) => {
    event.preventDefault();
    const name = draft.trim();
    if (!name || !socket) return;
    setProblem(null);
    onName(name);
    setClaimed(true);
    socket.input({ action: 'play', name, rejoin });
  };

  return (
    <Phone status={status} name={me?.name} score={me?.score}>
      {!me && !claimed && (
        <form className="phone-card" style={{ marginTop: 'auto', marginBottom: 'auto' }} onSubmit={join}>
          <h1>{state?.title ?? 'Join the game'}</h1>
          <p className="muted small">Game PIN {pin}. Pick the nickname everyone will see.</p>
          <input className="input" autoFocus maxLength={20} placeholder="Nickname" aria-label="Nickname" value={draft} onChange={(e) => setDraft(e.target.value)} style={{ height: 52, fontSize: '1.2rem' }} />
          {problem && <p className="error-text" role="alert">{problem}</p>}
          <button type="submit" className="btn primary big" disabled={!draft.trim() || !socket} style={{ background: 'var(--accent)', borderColor: 'var(--accent)', color: '#fff' }}>Join</button>
        </form>
      )}
      {!me && claimed && <Waiting text="Joining…" />}
      {me && state && <Playing state={state} me={me} answer={answer} onAnswer={(choice) => { setAnswer({ index: state.index, choice }); socket?.input({ action: 'answer', question: state.index, choice }); }} />}
    </Phone>
  );
}

function Playing({ state, me, answer, onAnswer }: { state: QuizState; me: PlayerView; answer: { index: number; choice: number } | null; onAnswer: (choice: number) => void }) {
  const remaining = useRemaining(state);
  const of = state.players.length;
  switch (state.phase) {
    case 'lobby':
      return <Waiting big={`You're in, ${me.name}!`} text={state.hostOnline ? 'Look for your name on the screen. The game starts soon.' : 'Waiting for the host.'} />;
    case 'countdown':
      return <Waiting big={`Question ${state.index + 1}`} text={state.question?.text ?? 'Get ready…'} />;
    case 'question': {
      const answered = me.answered || answer?.index === state.index;
      if (answered) return <Waiting big="Answer locked in" text="Waiting for the others…" />;
      const choices = state.question?.choices ?? [];
      return (
        <>
          <div className="row spread"><span className="muted small">Question {state.index + 1} of {state.total}</span><span className="pill">{remaining}s</span></div>
          <p style={{ fontWeight: 700, fontSize: '1.15rem' }}>{state.question?.text}</p>
          <div className={`pads${choices.length === 2 ? ' two' : ''}`}>
            {choices.map((choice, i) => (
              <button key={i} type="button" className={`pad a${i}`} onClick={() => onAnswer(i)}>
                <Shape index={i} /> <span>{choice}</span>
              </button>
            ))}
          </div>
        </>
      );
    }
    case 'reveal':
    case 'leaderboard':
      return (
        <div className="feedback">
          <div className={`badge ${me.lastCorrect ? 'ok' : 'no'}`}>{me.lastCorrect ? <Check /> : <Close />}</div>
          <p className="big">{me.lastCorrect ? 'Correct' : me.answered ? 'Not this time' : "Time's up"}</p>
          {me.lastCorrect && <p className="pill">+{me.lastPoints} points</p>}
          <p className="score-line">You are {ordinal(me.rank)} of {of} · {me.score.toLocaleString('en-GB')} points</p>
        </div>
      );
    case 'finished':
      return (
        <div className="feedback">
          <p className="muted">{state.title}</p>
          <p className="big">You finished {ordinal(me.rank)}</p>
          <p className="score-line">{me.score.toLocaleString('en-GB')} points · {of} players</p>
          {me.rank <= 3 && <p className="pill">On the podium</p>}
        </div>
      );
  }
}

function Waiting({ big, text }: { big?: string; text: string }) {
  return (
    <div className="feedback">
      {big ? <p className="big">{big}</p> : <div className="spinner" />}
      <p className="score-line">{text}</p>
    </div>
  );
}

function Phone({ children, status, name, score }: { children: React.ReactNode; status?: string; name?: string; score?: number }) {
  return (
    <div className="stage">
      <div className="phone">
        <div className="phone-head">
          <span className="row" style={{ '--gap': '8px' } as React.CSSProperties}><img src="/favicon.svg" alt="" width="24" height="24" /> {name ?? 'Quizroom'}</span>
          {status && status !== 'open' ? <span className="pill warn"><Wifi /> Reconnecting…</span> : score !== undefined ? <span className="pill">{score.toLocaleString('en-GB')}</span> : null}
        </div>
        {children}
      </div>
    </div>
  );
}
