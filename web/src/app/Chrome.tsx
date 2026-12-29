import type { ReactNode } from 'react';
import { linkHandler } from '../lib/router';

/** The host's workspace frame: brand and tabs. Games and phones use the stage instead. */
export function Chrome({ children, current }: { children: ReactNode; current?: 'quizzes' | 'results' }) {
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="/" onClick={linkHandler('/')}>
            <img src="/favicon.svg" alt="" width="28" height="28" /> Quizroom
          </a>
          <nav className="tabs" aria-label="Host">
            <a href="/host" onClick={linkHandler('/host')} aria-current={current === 'quizzes' ? 'page' : undefined}>Quizzes</a>
            <a href="/host/results" onClick={linkHandler('/host/results')} aria-current={current === 'results' ? 'page' : undefined}>Results</a>
          </nav>
        </div>
      </header>
      <main className="page">{children}</main>
    </>
  );
}
