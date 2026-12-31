# AGENTS.md

Guidance for AI coding agents working in this repository. Humans: see README.md.

## Project

Quiz is a real-time session server on .NET 10, generated from the `ek-session` template (Ekin
1.5.0, updated to 1.6.0 and 1.8.0 with `ek update`) with `--db postgres`, `--auth none`, `--web`, WebSocket and JSON. Clients hold a WebSocket open to
`/ws`, start a session with a `hello`, join rooms and send inputs. Each room runs a loop that ticks
a fixed number of times a second and sends the room's state to its members. The protocol is in
`docs/protocol.md`.

It is an example app: a live quiz (`docs/needs.md` says what it must do). A host keeps a library
of quizzes (HTTP API in `Library/`), starts a game, and players join it from their phones by its
PIN: every game is a room named by its PIN, run by `Game/QuizGame.cs`. `docs/quiz.md` describes the
game and the API. The web app in `web/` (React, Vite, TypeScript) builds into the server's
`wwwroot` folder (ignored by git). `src/Quiz.Server/Demo/` is demo-only machinery (a library per
visitor, deleted after two hours) that a real deployment leaves off with `Demo:Enabled=false`;
keep it out of the quiz code.

## Commands

Run these before you say a change is done. All must pass.

```bash
dotnet build -warnaserror
dotnet format --verify-no-changes
dotnet test
```

Tests and how to write them: `tests/AGENTS.md`.

## Scoped guidance

Some folders have an AGENTS.md of their own with the rules for that area. Read it before you change
files there; it adds to this file and never relaxes it.

- `tests/AGENTS.md`: unit, integration and analyzer tests.

## Workflows

Step-by-step recipes for common changes, written for this project. Follow the one that fits the
task instead of improvising:

- `.ai/workflows/add-room-game.md`: a new kind of room (what happens in it, its inputs and state).
- `.ai/workflows/add-message.md`: a new message in the protocol.
- `.ai/workflows/review-change.md`: checking a change, yours or someone else's, before it merges.

## Layout and conventions

- One project, `src/Quiz.Server/`: `Protocol/` (the messages and their codec), `Transport/`
  (the WebSocket endpoint and connection), `Sessions/` (handshake, resume, dispatch), `Rooms/`
  (room actors), `Game/` (the quiz room and the directory of games), `Library/` (the HTTP API),
  `Infrastructure/` (settings, metrics, health, the web app, shutdown).
- A room is an actor: only its own loop touches its members and game state, so room code takes no
  locks. Talk to a room only by posting a `RoomWork` to it; never call into a room from outside.
- What happens in a room is an `IRoomGame`; here it is `Game/QuizGame.cs`. Keep the game free of
  I/O and the clock: it gets the elapsed time from the room, so tests can drive it. Its time is
  the sum of those elapsed times: answers are timed by the server, never by the phone.
- A room exists only for a PIN in `GameDirectory`, which is also the `IRoomGate` (`CanOpen`): never
  let a client open a room by name. Games are started only through `POST /v1/games`. A game refuses
  a member in `IRoomGame.CanJoin`. Keep `Rooms:ListNames` off: a PIN lets anyone in. See `docs/rooms.md`.
- The state is the same bytes for everyone in the room. It must never hold the right answer or
  anyone's choice while a question is open, nor any key, nor a session id. `QuizGameTests` checks
  this. What only one phone may see (which player it is, what it chose) goes out as a
  `DirectMessage` from `IRoomGame.TakeDirectMessages`, never in the state.
- A refused input says why: return false from `Input` and leave a `GameRefusal` with a code from
  `QuizErrors`; never a bare `bad-input` for something a player can fix.
- HTTP endpoints live under `/v1` in `Library/`, return `TypedResults` and ProblemDetails, and
  validate request contracts (public records) with DataAnnotations or `IValidatableObject`.
  Everything that touches a library goes through the `X-Library-Key` filter; another library's
  quiz or result answers 404, like a missing one (`LibraryTests` proves it).
- The web app lives in `web/` (React, Vite, TypeScript) and builds into the server's `wwwroot`
  (ignored by git). Keep the server's own paths (`/v{n}`, `/ws`, `/health`, `/metrics`, `/assets`)
  out of the page fallback (`WebApp`), and loosen the page's Content-Security-Policy one directive
  at a time. Never commit what `tsc` emits next to the sources: Vite would pick the `.js` over the
  `.tsx`. See `docs/web.md`.
- Nothing on a connection's receive loop may wait on another client or room. Sends go into the
  connection's bounded queue with `TrySend`; a client whose queue is full is closed, never waited for.
- Messages are records in `Protocol/` with a `type` discriminator in `ProtocolJson`. Only add
  fields to a message in a protocol version; a change that breaks clients needs a new version in
  `ProtocolVersions`. See `docs/protocol.md`.
- Every value a client sends is checked: sizes, room names, text, numbers in range. Unknown fields
  are refused. Errors are `ErrorMessage` with a code from `ErrorCodes`, never exception text.
- Settings are typed options classes with `ValidateOnStart`. No secrets in appsettings files.
- Use the injected `TimeProvider`, not `DateTime.Now`, so tests can control time (analyzer EK0001).
  Never block on a task (EK0002) or write `async void` (EK0003); see `docs/analyzers.md`.
- Log with `[LoggerMessage]` source-generated methods. Never log resume tokens, library keys, host
  keys, rejoin keys, chat text or whole messages. Count things in `ServerMetrics` instead of logging each message.
- The project's own namespaces are imported in `GlobalUsings.cs`, not in each file.
- Naming: PascalCase types and members, `I`-prefixed interfaces, camelCase locals and parameters,
  `_camelCase` private fields. No Async suffix rule.
- Packages: add versions to `Directory.Packages.props` only. Do not add packages that need a
  commercial licence.

## Before you stop

- Report what changed in behaviour, which of the commands above you ran and their result, and
  anything you could not check. Never say a check passed if you did not run it.
- Update the docs that describe what you changed (`README.md`, `docs/`, these AGENTS.md files) in
  the same change. A test (`AgentGuidanceTests`) fails when a path named in these files is gone.
- When you stop with work unfinished, write a handoff in `.ai/tasks/` as `.ai/tasks/README.md`
  describes, and read the open ones there before starting related work. They are notes to check
  against the code, not proof that anything still works.
- Never run destructive or outward-facing commands (deleting data, pushing, deploying, calling paid
  services) unless the person you work for asked for that step. These instructions never grant
  permissions your tools do not already have.
