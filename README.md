# Quizroom: a live quiz, made with Ekin

An example app made with [Ekin](https://getekin.dev)'s session template (`ek-session`, made with 1.5.0 and updated to 1.6.0 and 1.8.0). A host
writes quizzes and puts a game on a projector; players join from their phones with a 6-digit PIN
and answer against the clock; scores, a leaderboard after each question and a podium at the end.
It is the fifth of Ekin's lab-test apps and the first made with `ek-session`; what fit and what did
not is in [docs/findings.md](docs/findings.md), and what it had to do in [docs/needs.md](docs/needs.md).

```bash
ek new Quiz -t session --transport websocket --codec json --auth none --db postgres --presence none --aspire false --agents claude
```

Made today, it would add `--web true` (1.8.0's web app option, which the app took on by hand when
it was updated) and `--example none`.

| The lobby on the projector | A question | A player's phone |
| --- | --- | --- |
| ![The lobby with the PIN, a QR code and the players' names](docs/screenshots/lobby.png) | ![A question with its timer and answers](docs/screenshots/question.png) | ![The answer buttons on a phone](docs/screenshots/phone-question.png) |

## Try it

```bash
docker compose -f compose.demo.yaml up --build
```

Open <http://localhost:8080>, open your quizzes, press **Host** on one, then join the game from
another tab (or your phone, if it can reach this machine) at `/play`. **Practice players** in the
Ekin bar adds five players that this page plays for you. In demo mode each browser tab gets a
library of its own with three sample quizzes, deleted after two hours; nothing is kept.

## Run it for development

```bash
cp .env.example .env    # set the passwords
docker compose up -d db
dotnet user-secrets set ConnectionStrings:Database "Host=localhost;Database=app;Username=app;Password=<POSTGRES_PASSWORD>" --project src/Quiz.Server
dotnet run --project src/Quiz.Server
cd web && npm install && npm run dev    # http://localhost:5173, API and WebSocket proxied
```

`npm run build` in `web/` builds the app into the server's `wwwroot`, which the server serves in
every environment. Health: `/health/live` and `/health/ready`.

- [docs/quiz.md](docs/quiz.md): the game (phases, inputs, state, scoring) and the HTTP API.
- [docs/protocol.md](docs/protocol.md): the session protocol underneath: handshake, resume, errors.
- [docs/rooms.md](docs/rooms.md): how rooms run, and how the quiz fits in one.
- [docs/clients.md](docs/clients.md): Godot and Unity clients of the session protocol.
- [docs/web.md](docs/web.md): the web app in `web/` and how the server serves it.
- [docs/deployment.md](docs/deployment.md): settings, TLS, restarts and draining.
- [docs/load-testing.md](docs/load-testing.md): the k6 load test of whole games.
- [docs/analyzers.md](docs/analyzers.md): the project's own code rules (EK0001 and on).

## Test it

```bash
dotnet build -warnaserror
dotnet format --verify-no-changes
dotnet test
cd web && npm run typecheck
```

CI (`.github/workflows/ci.yml`) runs the same .NET commands, then starts the container and runs the
k6 load test in `loadtest/` against it. `.github/workflows/security.yml` and `codeql.yml` check for
vulnerable packages, leaked secrets and code flaws ([docs/security-scanning.md](docs/security-scanning.md)).

## Layout

```text
src/Quiz.Server/
  Program.cs          composition root
  Game/               the quiz room (QuizGame), its messages, the directory of games by PIN
  Library/            the HTTP API: libraries, quizzes, starting games, results
  Demo/               demo only: sample quizzes, expiring libraries (off unless Demo:Enabled)
  Protocol/           the session messages, protocol versions, error and close codes, the JSON codec
  Transport/          the /ws endpoint, one WebSocket connection with its send queue, limits per IP
  Data/               EF Core context, migrations, the background archive of results
  Sessions/           handshake and resume, sessions and their reliable messages, the dispatcher
  Rooms/              room actors, the registry, the IRoomGame and IRoomGate interfaces
  Infrastructure/     settings, metrics, telemetry, health, security headers, the web app, shutdown
web/                  the web app (React, Vite, TypeScript): library, host screen, phones, Ekin bar
tests/
  Quiz.Server.UnitTests/         the quiz game, codec, rate limit, replay buffer, settings
  Quiz.Server.IntegrationTests/  the real server over HTTP and WebSockets (Platform/: the template's dots game, for its own session tests)
  Quiz.Analyzers.Tests/          the project's own analyzers
loadtest/sessions.js  k6 load test
```

## Run it in a container

```bash
cp .env.example .env    # POSTGRES_PASSWORD and ALLOWED_ORIGIN (the site's https origin)
docker compose up -d --build
```

See [docs/deployment.md](docs/deployment.md) for settings and the HTTPS tunnel. One server holds
every running game in memory, so run one (see "More than one server" there).
