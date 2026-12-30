import { useCallback, useState } from 'react';
import { hostKeys } from '../lib/api';
import { linkHandler, navigate } from '../lib/router';
import type { ServerError } from '../lib/session';
import type { QuizState } from '../lib/types';
import { useGame, useRemaining } from '../lib/useGame';
import { Check, Close, Lock, Next, Stop, Unlock, Users, Wifi } from '../ui/Icons';
import { Qr } from '../ui/Qr';
import { Shape } from '../ui/Shapes';
import { useToast } from '../ui/Toast';

/** The host's screen, meant for a projector: the lobby, each question, the reveal and the podium. */
export function HostGame({ pin }: { pin: string }) {
  const toast = useToast();
  const key = hostKeys.get(pin);
  const [problem, setProblem] = useState<string | null>(key ? null : 'This game was started in another tab. Start it again from your quizzes.');
  const onJoined = useCallback((socket: { input: (d: Record<string, unknown>) => number }) => { if (key) socket.input({ action: 'host', key }); }, [key]);
  const onError = useCallback((error: ServerError) => {
    if (error.code === 'no-such-room' || error.code === 'join-refused' || error.code === 'wrong-host-key' || error.code === 'game-over') setProblem('This game is no longer open. Start it again from your quizzes.');
    else toast(error.message);
  }, [toast]);
  const { state, status, socket } = useGame(pin, 'Host', `quiz.session.host.${pin}`, onJoined, onError);
  const send = (data: Record<string, unknown>) => socket?.input(data);

  if (problem) {
    return (
      <div className="stage"><div className="big-center">
        <h1>{problem}</h1>
        <button type="button" className="btn primary big" onClick={() => navigate('/host')}>Your quizzes</button>
      </div></div>
    );
  }

  const joinUrl = `${location.host}/play`;
  return (
    <div className="stage">
      <div className="stage-top">
        <a href="/host" onClick={linkHandler('/host')} className="row" style={{ '--gap': '10px', color: 'inherit', textDecoration: 'none', fontWeight: 750 } as React.CSSProperties}>
          <img src="/favicon.svg" alt="" width="28" height="28" /> Quizroom
        </a>
        <span className="muted grow">{state?.title}</span>
        {state && state.phase !== 'lobby' && <span className="pill">PIN {pin}</span>}
        {status !== 'open' && <span className="pill warn"><Wifi /> Reconnecting…</span>}
      </div>
      <main className="stage-main">{state ? <Screen state={state} pin={pin} joinUrl={joinUrl} send={send} /> : <div className="big-center"><div className="spinner" /></div>}</main>
      {state && <Controls state={state} send={send} />}
    </div>
  );
}

function Screen({ state, pin, joinUrl, send }: { state: QuizState; pin: string; joinUrl: string; send: (d: Record<string, unknown>) => void }) {
  const remaining = useRemaining(state);
  switch (state.phase) {
    case 'lobby':
      return (
        <>
          <div className="lobby">
            <div className="join-how">
              <span className="label">Join at</span>
              <span className="url">{joinUrl}</span>
              <span className="label" style={{ marginTop: 10 }}>with the game PIN</span>
              <span className="pin">{pin.slice(0, 3)} {pin.slice(3)}</span>
            </div>
            <Qr text={`${location.origin}/play?pin=${pin}`} label={`QR code to join game ${pin}`} />
          </div>
          <div className="row spread">
            <span className="pill"><Users /> {state.players.length} {state.players.length === 1 ? 'player' : 'players'}</span>
            {state.locked && <span className="pill warn"><Lock /> Locked: nobody new can join</span>}
          </div>
          {state.players.length === 0 ? (
            <p className="muted center" style={{ fontSize: '1.3rem', marginTop: 30 }}>Waiting for players…</p>
          ) : (
            <div className="names" aria-label="Players">
              {state.players.map((p) => (
                <button key={p.id} type="button" className="name-chip" title={`Remove ${p.name}`} aria-label={`Remove ${p.name}`} onClick={() => send({ action: 'kick', player: p.id })}>
                  {p.name} <Close />
                </button>
              ))}
            </div>
          )}
        </>
      );
    case 'countdown':
      return (
        <div className="big-center">
          <span className="pill">Question {state.index + 1} of {state.total}</span>
          <h1 className="q-text">{state.question?.text}</h1>
          <span className="countdown-n" aria-live="polite">{remaining ?? ''}</span>
        </div>
      );
    case 'question':
    case 'reveal': {
      const q = state.question!;
      const revealed = state.phase === 'reveal';
      const max = Math.max(1, ...(state.counts ?? [1]));
      return (
        <>
          <div className="q-head">
            <span className="pill">Question {state.index + 1} of {state.total}</span>
            <span className="grow" />
            {revealed ? null : (
              <>
                <span className="pill"><Users /> {state.answered} of {state.players.filter((p) => p.member).length} answered</span>
                <div className="timer" style={{ '--left': (remaining ?? 0) / q.seconds } as React.CSSProperties} aria-label={`${remaining} seconds left`}><span>{remaining}</span></div>
              </>
            )}
          </div>
          <h1 className="q-text">{q.text}</h1>
          {revealed && state.counts && (
            <div className="bars" aria-label="How many picked each answer">
              {state.counts.map((n, i) => (
                <div key={i} className="bar" style={{ opacity: i === state.correct ? 1 : 0.45 }}>
                  <span className="n">{n}</span>
                  <div className={`fill a${i}`} style={{ height: `${(n / max) * 150 + 8}px` }}><Shape index={i} size={26} /></div>
                </div>
              ))}
            </div>
          )}
          <div className="answers">
            {(q.choices ?? []).map((choice, i) => (
              <div key={i} className={`answer a${i}${revealed && i !== state.correct ? ' dim' : ''}${revealed && i === state.correct ? ' right' : ''}`}>
                <Shape index={i} /> <span>{choice}</span>
                {revealed && i === state.correct && <span className="tick"><Check /></span>}
              </div>
            ))}
          </div>
        </>
      );
    }
    case 'leaderboard':
      return (
        <>
          <h1 className="center" style={{ fontSize: '2.4rem' }}>Leaderboard</h1>
          <Board state={state} />
        </>
      );
    case 'finished':
      return <Podium state={state} />;
  }
}

function Board({ state }: { state: QuizState }) {
  const top = state.players.slice(0, 5);
  if (top.length === 0) return <p className="muted center">Nobody is playing.</p>;
  return (
    <ol className="board" style={{ listStyle: 'none', padding: 0, margin: '0 auto' }}>
      {top.map((p, i) => (
        <li key={p.id} className="board-row" style={{ animationDelay: `${i * 70}ms` }}>
          <span className="rank">{p.rank}</span>
          <span>{p.name}</span>
          <span className="pts">{p.lastPoints ? <span className="gain">+{p.lastPoints}</span> : null}{p.score.toLocaleString('en-GB')}</span>
        </li>
      ))}
    </ol>
  );
}

function Podium({ state }: { state: QuizState }) {
  const [first, second, third] = state.players;
  const step = (p: typeof first, place: 1 | 2 | 3) =>
    p ? (
      <div className={`step p${place}`}>
        <span className="who">{p.name}</span>
        <span className="muted">{p.score.toLocaleString('en-GB')} points</span>
        <div className="block">{place}</div>
      </div>
    ) : <div className="step" />;
  return (
    <>
      <h1 className="center" style={{ fontSize: '2.4rem' }}>{state.title}: the winners</h1>
      <div className="podium">{step(second, 2)}{step(first, 1)}{step(third, 3)}</div>
    </>
  );
}

function Controls({ state, send }: { state: QuizState; send: (d: Record<string, unknown>) => void }) {
  const next = {
    lobby: { label: 'Start', action: 'start', disabled: state.players.length === 0 },
    countdown: { label: 'Show answers now', action: 'next', disabled: false },
    question: { label: 'Close the question', action: 'next', disabled: false },
    reveal: { label: 'Leaderboard', action: 'next', disabled: false },
    leaderboard: { label: state.index + 1 < state.total ? 'Next question' : 'Podium', action: 'next', disabled: false },
    finished: null,
  }[state.phase];
  return (
    <div className="stage-bottom">
      {state.phase !== 'finished' && (
        <button type="button" className="btn" onClick={() => send({ action: 'lock', locked: !state.locked })}>
          {state.locked ? <><Unlock /> Unlock</> : <><Lock /> Lock</>}
        </button>
      )}
      <span className="grow" />
      {state.phase !== 'finished' && state.phase !== 'lobby' && (
        <button type="button" className="btn" onClick={() => send({ action: 'end' })}><Stop /> End game</button>
      )}
      {state.phase === 'finished' && <button type="button" className="btn" onClick={() => navigate('/host/results')}>See results</button>}
      {state.phase === 'finished' && <button type="button" className="btn primary" onClick={() => navigate('/host')}>Back to your quizzes</button>}
      {next && <button type="button" className="btn primary big" disabled={next.disabled} onClick={() => send({ action: next.action })}>{next.label} <Next /></button>}
    </div>
  );
}
