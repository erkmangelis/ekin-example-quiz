import { useState } from 'react';
import { navigate } from '../lib/router';
import { Shape } from '../ui/Shapes';

export function Home() {
  const [pin, setPin] = useState('');
  const valid = /^\d{6}$/.test(pin);
  return (
    <div className="stage">
      <div className="home">
        <div className="home-inner">
          <div className="stack center" style={{ '--gap': '14px' } as React.CSSProperties}>
            <div className="shape-row" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => <span key={i} className={`a${i}`}><Shape index={i} size={20} /></span>)}
            </div>
            <h1 className="home-title">Quizroom</h1>
            <p className="muted">Questions on the big screen, answers on everyone's phone.</p>
          </div>
          <div className="home-cards">
            <form className="phone-card" onSubmit={(event) => { event.preventDefault(); if (valid) navigate(`/play?pin=${pin}`); }}>
              <h2>Join a game</h2>
              <p className="muted small">Type the PIN on the host's screen.</p>
              <input className="input pin-input" inputMode="numeric" autoComplete="off" maxLength={6} placeholder="PIN" aria-label="Game PIN" value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))} />
              <button type="submit" className="btn primary big" disabled={!valid} style={{ background: 'var(--accent)', borderColor: 'var(--accent)', color: '#fff' }}>Join</button>
            </form>
            <div className="phone-card">
              <h2>Host a quiz</h2>
              <p className="muted small">Write questions, put the game on a screen, and run it. No sign-up: your quizzes stay with this browser.</p>
              <button type="button" className="btn big" onClick={() => navigate('/host')}>Open my quizzes</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
