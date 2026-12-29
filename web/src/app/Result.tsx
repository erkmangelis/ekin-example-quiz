import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { linkHandler } from '../lib/router';
import type { ResultDetail } from '../lib/types';
import { Back } from '../ui/Icons';
import { Chrome } from './Chrome';

export function Result({ gameId }: { gameId: string }) {
  const [result, setResult] = useState<ResultDetail | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => { api<ResultDetail>(`/v1/results/${gameId}`).then(setResult).catch(() => setMissing(true)); }, [gameId]);
  return (
    <Chrome current="results">
      <div className="stack" style={{ '--gap': '20px' } as React.CSSProperties}>
        <a className="btn ghost small" style={{ justifySelf: 'start' }} href="/host/results" onClick={linkHandler('/host/results')}><Back /> All results</a>
        {missing && <div className="empty">This result is not in your library.</div>}
        {result && (
          <>
            <div className="stack" style={{ '--gap': '4px' } as React.CSSProperties}>
              <h1>{result.title}</h1>
              <p className="muted">
                {new Date(result.endedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · PIN {result.pin} · {result.questions} questions · {result.players.length} players
              </p>
            </div>
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <table className="table">
                <thead><tr><th className="num">Rank</th><th>Player</th><th className="num">Right answers</th><th className="num">Points</th></tr></thead>
                <tbody>
                  {result.players.map((p, i) => (
                    <tr key={i}>
                      <td className="num">{p.rank}</td>
                      <td>{p.name}</td>
                      <td className="num">{p.correct} / {result.questions}</td>
                      <td className="num">{p.score.toLocaleString('en-GB')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </Chrome>
  );
}
