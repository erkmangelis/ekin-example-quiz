import { useCallback, useEffect, useState } from 'react';
import { api, hostKeys } from '../lib/api';
import { linkHandler, navigate } from '../lib/router';
import type { QuizSummary, ResultSummary } from '../lib/types';
import { Copy, Edit, Play, Plus, Trash } from '../ui/Icons';
import { useToast } from '../ui/Toast';
import { Chrome } from './Chrome';

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function Library({ tab }: { tab: 'quizzes' | 'results' }) {
  return <Chrome current={tab}>{tab === 'quizzes' ? <Quizzes /> : <Results />}</Chrome>;
}

function Quizzes() {
  const toast = useToast();
  const [quizzes, setQuizzes] = useState<QuizSummary[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => api<QuizSummary[]>('/v1/quizzes').then(setQuizzes).catch((e: Error) => toast(e.message)), [toast]);
  useEffect(() => { load(); }, [load]);

  const host = async (quiz: QuizSummary) => {
    setBusy(quiz.id);
    try {
      const game = await api<{ pin: string; hostKey: string }>('/v1/games', { method: 'POST', body: JSON.stringify({ quizId: quiz.id }) });
      hostKeys.set(game.pin, game.hostKey);
      navigate(`/host/game/${game.pin}`);
    } catch (e) {
      toast((e as Error).message);
      setBusy(null);
    }
  };
  const copy = async (quiz: QuizSummary) => {
    await api(`/v1/quizzes/${quiz.id}/copy`, { method: 'POST' }).catch((e: Error) => toast(e.message));
    load();
  };
  const remove = async (quiz: QuizSummary) => {
    if (!window.confirm(`Delete "${quiz.title}"? Past results stay.`)) return;
    await api(`/v1/quizzes/${quiz.id}`, { method: 'DELETE' }).catch((e: Error) => toast(e.message));
    load();
  };

  return (
    <div className="stack" style={{ '--gap': '22px' } as React.CSSProperties}>
      <div className="row spread">
        <div className="stack" style={{ '--gap': '4px' } as React.CSSProperties}>
          <h1>Your quizzes</h1>
          <p className="muted">Pick one and press Host: the game opens with a PIN for everyone to join.</p>
        </div>
        <button type="button" className="btn primary" onClick={() => navigate('/host/new')}><Plus /> New quiz</button>
      </div>
      {quizzes === null ? null : quizzes.length === 0 ? (
        <div className="empty stack">
          <p>No quizzes yet.</p>
          <div><button type="button" className="btn primary" onClick={() => navigate('/host/new')}><Plus /> Write your first quiz</button></div>
        </div>
      ) : (
        <div className="quiz-grid">
          {quizzes.map((quiz) => (
            <article key={quiz.id} className="card quiz-card">
              <div className="stack" style={{ '--gap': '4px' } as React.CSSProperties}>
                <h3>{quiz.title}</h3>
                <p className="small muted">{quiz.questions} {quiz.questions === 1 ? 'question' : 'questions'} · edited {when(quiz.updatedAt)}</p>
              </div>
              <div className="row" style={{ '--gap': '6px' } as React.CSSProperties}>
                <button type="button" className="btn primary grow" disabled={busy !== null} onClick={() => host(quiz)}><Play /> {busy === quiz.id ? 'Opening…' : 'Host'}</button>
                <a className="btn icon-btn" href={`/host/edit/${quiz.id}`} onClick={linkHandler(`/host/edit/${quiz.id}`)} aria-label={`Edit ${quiz.title}`} title="Edit"><Edit /></a>
                <button type="button" className="btn icon-btn" onClick={() => copy(quiz)} aria-label={`Copy ${quiz.title}`} title="Copy"><Copy /></button>
                <button type="button" className="btn icon-btn danger" onClick={() => remove(quiz)} aria-label={`Delete ${quiz.title}`} title="Delete"><Trash /></button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function Results() {
  const toast = useToast();
  const [results, setResults] = useState<ResultSummary[] | null>(null);
  useEffect(() => { api<ResultSummary[]>('/v1/results').then(setResults).catch((e: Error) => toast(e.message)); }, [toast]);
  return (
    <div className="stack" style={{ '--gap': '22px' } as React.CSSProperties}>
      <div className="stack" style={{ '--gap': '4px' } as React.CSSProperties}>
        <h1>Results</h1>
        <p className="muted">Every finished game, newest first.</p>
      </div>
      {results === null ? null : results.length === 0 ? (
        <div className="empty">No finished games yet. Host a quiz and play it to the end.</div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <table className="table">
            <thead><tr><th>Quiz</th><th>Played</th><th className="num">Players</th><th>Winner</th></tr></thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.gameId}>
                  <td><a href={`/host/results/${r.gameId}`} onClick={linkHandler(`/host/results/${r.gameId}`)}>{r.title}</a></td>
                  <td className="muted">{when(r.endedAt)}</td>
                  <td className="num">{r.players}</td>
                  <td>{r.winner ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
