# The web app

`web/` holds the quiz's web app (React, Vite, TypeScript): the host's library and projector screen,
the players' phones and, with `Demo:Enabled`, the Ekin bar and practice players. The server serves it
from its own origin, in every environment. `docs/quiz.md` describes the game and API it talks to.

## Working on it

```bash
dotnet run --project src/Quiz.Server   # the server on http://localhost:5090
cd web && npm install && npm run dev   # the app on http://localhost:5173, with hot reload
```

The dev server passes `/v1` and `/ws` to the server. In Development an empty
`Server:AllowedOrigins` lets any origin open a WebSocket, so the page on 5173 gets in; Ekin's
starter rewrites the Origin header in the proxy instead, which matters only once origins are listed.

`npm run build` type-checks (`tsc --noEmit`) and writes the app into `src/Quiz.Server/wwwroot`, which
git ignores. Never run plain `tsc` here: `tsconfig.json` says `noEmit`, because a `.js` file next to
a `.tsx` is what Vite picks, and the app would be built from stale copies. The Dockerfile builds the
app in a Node stage, so the image holds the built files and no Node at run time. CI builds it in
its own `web` job and runs `npm audit` on what ships.

## How the server serves it

- Files in `wwwroot` are served as they are. Vite names what it builds under `/assets/` after a hash
  of the contents, so those are cached for a year; everything else (`index.html`) is checked on every
  load, so a new release shows up at once.
- Every other `GET` or `HEAD` that is not the server's gets `index.html`, so links such as
  `/play?pin=123456` and `/host/game/123456` open the app (`MapWebAppFallback` in
  `Infrastructure/WebApp.cs`).
- The server's own paths never get the page: `/v1` (and any `/v{n}`), `/ws`, `/health`, `/metrics`
  and `/assets` answer 404 when nothing matches, so an API typo is a 404 and a hashed file from an
  older build is not answered with HTML. Add a prefix to `WebApp` when you map routes of your own.
- Without a built app (`wwwroot` empty), other paths answer 404.

## Content-Security-Policy

The page gets a policy that allows only its own origin: scripts, styles, fonts, pictures (`data:`
too, for the QR code) and connections (`connect-src 'self'`, which covers the WebSocket). Inline
scripts are refused, which Vite's build never needs. Loosen one directive at a time in
`Infrastructure/SecurityHeaders.cs` when the app needs it.
