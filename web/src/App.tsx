import { useEffect, useState } from 'react';
import { HostGame } from './app/HostGame';
import { Editor } from './app/Editor';
import { Home } from './app/Home';
import { Library } from './app/Library';
import { Play } from './app/Play';
import { Result } from './app/Result';
import { EkinBar } from './demo/EkinBar';
import { loadConfig } from './lib/api';
import { usePath } from './lib/router';

export function App() {
  const path = usePath();
  const [ready, setReady] = useState(false);
  useEffect(() => { loadConfig().finally(() => setReady(true)); }, []);
  if (!ready) return null;

  return (
    <>
      <EkinBar path={path} />
      {route(path)}
    </>
  );
}

function route(path: string) {
  const game = path.match(/^\/host\/game\/(\d{6})$/);
  if (game) return <HostGame key={game[1]} pin={game[1]!} />;
  const edit = path.match(/^\/host\/edit\/([0-9a-f-]{36})$/);
  if (edit) return <Editor key={edit[1]} id={edit[1]!} />;
  if (path === '/host/new') return <Editor key="new" id={null} />;
  const result = path.match(/^\/host\/results\/([0-9a-f]{32})$/);
  if (result) return <Result gameId={result[1]!} />;
  if (path === '/host' || path === '/host/results') return <Library tab={path === '/host' ? 'quizzes' : 'results'} />;
  if (path === '/play') return <Play />;
  return <Home />;
}
