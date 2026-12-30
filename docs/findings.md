# Findings: building a live quiz with Ekin 1.5.0

This app is the fifth lab test of [Ekin](https://getekin.dev), and the first made with its
real-time template, `ek-session`; the first four were all made with `ek-api`. Nothing had used
`ek-session` for a real app before, and finding out how well it holds up was the point. The needs
were written first ([needs.md](needs.md)), so the project decided and the template had to fit.
Below is what fit, what was missing, what was in excess and what was confusing.

Findings marked **(repeat)** also came up in one or more of the `ek-api` apps:
[booking](https://github.com/erkmangelis/ekin-example-booking/blob/main/docs/findings.md),
[support desk](https://github.com/erkmangelis/ekin-example-support-desk/blob/main/docs/findings.md),
[sensors](https://github.com/erkmangelis/ekin-example-sensors/blob/main/docs/findings.md) and
[dispatch](https://github.com/erkmangelis/ekin-example-dispatch/blob/main/docs/findings.md), named
in brackets. Everything else is **new**, and specific to `ek-session`. Demo-only machinery is kept
apart at the end, so it counts neither for Ekin nor against it.

**The short answer: the core is right, and the edges around it are thin.** The room actor, the
clock-free game interface, resume and the bounded send queues carried a 200-player game on one IP
address with no lost messages, and the game logic was tested move by move without a socket. What
cost the time was everything a real session app has **around** its rooms: a way to make a room
from server code and keep strangers out of it, telling one member why an input was refused, an
HTTP side for setting things up, and serving the web page in production. Each was a few dozen
lines, but every real `ek-session` app will write them again.

Ekin 1.6.0 took up several of these findings; the app was then updated to it with `ek update`, the
way a user would. What that was like is in [Updating to Ekin 1.6.0](#updating-to-ekin-160) below,
and the findings it fixed are marked **(fixed in 1.6.0)**.

## The command and why

```bash
ek new Quiz -t session --transport websocket --codec json --auth none --db postgres --presence none --aspire false --agents claude
```

| Option | Why |
| --- | --- |
| `ek-session` | Many phones, live updates, the server's clock deciding who was fastest. |
| `--transport websocket`, `--codec json` | Every client is a browser; UDP and MessagePack buy nothing here. |
| `--auth none` | Players have no accounts by design. Hosts would in a product, but `--auth token` covers only the WebSocket and needs an identity provider; see Missing 6. |
| `--db postgres` | Quizzes, libraries and results outlive a game. |
| `--presence none`, no Aspire | One server is enough for this; see Missing 8. |
| `--agents claude` | Built by an AI agent; the AGENTS.md rules were part of what was tested. |

The `collab` preset ("shared boards, virtual offices, live quizzes") was not used: it signs users
in with tokens, which players should not need, and turns on Redis and Aspire, which one server
does not need.

## Fine: what fit without a fight

- **The untouched output.** It built with warnings as errors and passed its 79 tests before a line
  was changed. **(repeat of a fine, all four)**
- **The room as an actor.** One loop per room, no locks, an inbox that refuses work when full. The
  quiz never needed a lock or a `ConcurrentDictionary` inside a game.
- **A game without a clock.** `IRoomGame.Tick` gets the elapsed time, so the game's time is the sum
  of what the room passes it. That made server-side answer timing free (a phone's clock plays no
  part) and let `QuizGameTests` play whole games, timeouts included, in a few lines each.
- **Resume.** A phone that locks, reloads or changes network comes back to its session and gets the
  reliable messages it missed, or a fresh `joined` with the state. The web client is 130 lines.
- **Under load.** The rewritten k6 test put 199 players in one game, all on one IP address,
  answering every question: 200 of 200 sessions welcomed, no reliable message lost, no error,
  join round trip p95 188 ms ([load-testing.md](load-testing.md)).
- **Results in the background.** `TakeResult` plus the `RoomArchive` wrote each finished game to
  `round_results` without the room waiting on the database, exactly as a quiz needs.
- **Limits and safety.** Message size, per-session rate limit, connections per IP, origin check,
  send queue overflow, graceful drain on SIGTERM: all there, all with settings and docs, none of
  them needed changing except the numbers (Confusing 1).
- **AGENTS.md as guard rails.** **(repeat of a fine, all four)** The rules (no I/O in a game,
  `TimeProvider`, `[LoggerMessage]`, error codes not exception text) kept the change consistent,
  and `AgentGuidanceTests` caught every doc that still named the removed sample.

## Missing: what had to be built by hand

1. **Anyone can open a room, and a game cannot refuse a member.** **(new, fixed in 1.6.0)** A room is made by the
   first `join` to any valid name, up to `Rooms:MaxRooms` (1000), and `IRoomGame.Join` returns
   nothing. So one script could fill the server with empty rooms and block every real game, and a
   quiz could not keep people out of PINs nobody started. Added `IRoomGate` (asked by the
   dispatcher before every `join`, answering `no-such-room`) with the template's open behaviour as
   the default. Suggest putting a gate like this in the template.
2. **No way to make a room from server code.** **(new)** `IRoomGameFactory.Create(room)` gets only
   the name, so a game cannot be handed its quiz, its owner or its settings. The host starts a game
   over HTTP; the quiz is kept in a `GameDirectory` by PIN and the factory looks it up when the
   first member joins. Suggest a way to open a room with a game made by the caller
   (`RoomRegistry.Open(name, game)`).
3. **A refused input cannot say why.** **(new)** `Input` returns true or false, and false always
   becomes `bad-input` with a fixed text. A player needs "that nickname is taken", "the game is
   locked", "too late". Added `IRoomGame.TakeRefusal()` (a code and a message, with a default of
   null) and the room uses it. Suggest it in the template; it is three lines in `Room.cs`.
4. **Nothing can go to one member.** **(new)** A game returns one state for everyone. A quiz wants
   each phone's own result and a private "you were removed". Here everything a phone needs is
   public anyway (scores are on the leaderboard), so each player's row carries the session id of
   the connection playing it and each phone finds itself. It works for a quiz; a card game or
   anything with secrets per player cannot be built this way. Suggest letting `Tick` (or `Input`)
   return messages for single members besides the shared state.
5. **No roles in a room.** **(new)** Every member is the same. The host proves itself with a key
   it got from `POST /v1/games`, sent as an input. Fine, but every app with an owner, a moderator
   or a referee will invent this. A role on joining, or a `join` that carries a little data, would
   cover it.
6. **No identity beyond a session, and no HTTP side.** **(new)** With `--auth none` a member is a
   session, gone `Server:ResumeSeconds` after a drop, so a phone that slept for a minute lost its
   place. The game added rejoin keys of the phone's own making. And `ek-session` has no HTTP API at
   all beyond health: the library, starting a game and the results needed ProblemDetails,
   validation, a rate limiter and a key check set up by hand (`Library/LibraryEndpoints.cs`).
   `--auth token` would not have helped: it checks the token in `hello` only, not on HTTP. Every
   session app has a setup side (lobbies, matchmaking, rooms to create). Suggest a small HTTP
   setup in `ek-session` (ProblemDetails, validation, rate limits, the same token check), or a
   documented recipe for running it beside `ek-api`.
7. **The page is not served in production.** **(repeat, all four, in a new form)** Static files are
   only on in Development, the Dockerfile deletes `wwwroot`, and the page CSP has no `img-src`. The
   test page is meant for development only, which is fair, but a browser game or a quiz is a page.
   Static files, the SPA fallback, the Node stage in the Dockerfile and `img-src 'self'` were added,
   the same work as in the four `ek-api` apps.
8. **Results have no owner, and running games no home but one server.** **(new)** `round_results`
   keeps a room name and a JSON document. The room name is the PIN, which comes back, so the game
   writes its library and game ids into the document and the API filters on a JSON property, with
   no index. Suggest a key column (owner or match id). Separately, a game lives in one server's
   memory and nothing routes a PIN to its server; `--presence redis` shares counts, not rooms. For
   a quiz, one server is honest; the docs say so.
9. **CI's container job fails on a fresh project.** **(repeat, all four, fixed in 1.6.0)** `compose.yaml` refuses to
   start without `POSTGRES_PASSWORD`, and the generated `ci.yml` writes only
   `MAX_CONNECTIONS_PER_ADDRESS` to `.env`. Fixed before the first push.
10. **No tool manifest for `dotnet ef`.** **(new, fixed in 1.6.0)** `ServerDbContext` says to add a migration with
    `dotnet ef`, but `ek-session` has no `.config/dotnet-tools.json` (`ek-api` does). Added one.

## Excess: what came along and was not needed

1. **`/presence` lists every room by name, to anyone.** **(new, fixed in 1.6.0)** Here a room's name is its PIN, so
   the endpoint was a public list of every running game, a way into all of them. The code comment
   says to leave it out if room names are private; it is still mapped by default. Removed. Suggest
   counts only by default, names behind an option.
2. **Chat is always on, with 30 days of history.** **(new, fixed in 1.6.0)** Every room takes chat, keeps it in the
   database and replays it to whoever joins. For a quiz that is a channel from any phone to the
   projector, kept for a month and shown to the next game with the same PIN. There is no switch;
   `Rooms:AllowChat` was added (off here) and `Database:ChatHistoryLength` set to 0. Suggest the
   switch in the template.
3. **The dots sample is woven into the platform tests.** **(repeat, all four, much smaller)** The
   template's session tests join rooms of any name, steer dots and chat. Rather than lose them, the
   dots game moved to `tests/.../Platform/`, and the test server sends all-digit room names to the
   quiz and every other name to dots. About an hour, against a day for the notes example in the
   `ek-api` apps. The k6 script was written for dots too and was rewritten for games.
4. **Every join and leave goes to everyone.** **(new)** `member-joined` and `member-left` are
   reliable messages to every member. A full lobby of 200 sends about 20,000 of them and fills
   everyone's replay buffer (256) with noise. Nothing broke in the load test, but a quiz does not
   need them (the state lists the players). Suggest an option to leave membership messages out.

## Confusing: what cost time

1. **The defaults are for a small game, and the quiz preset keeps them.** **(new)**
   `Rooms:Capacity` 16, `Server:MaxConnectionsPerAddress` 20 (a class on school Wi-Fi is one IP
   address: player 21 is refused), `Server:ResumeSeconds` 30 (phones sleep longer),
   `Rooms:TickRate` 20. All are settings with good docs, and changing them was a line each; but the
   `collab` preset names live quizzes and still ships them. Suggest preset-specific numbers.
2. **An input has no time of its own, and nothing shows before the next tick.** **(new)** The game
   learns the time only in `Tick`, so an answer is timed to the tick it arrived in (100 ms at 10 a
   second), and any change a member makes reaches the others on the next tick: the join round trip
   was 86 ms on average. Both are fine for a quiz and follow from the design, but the docs never
   say it.
3. **.NET's validation does not reach into arrays.** **(repeat, booking, in a new form)** Questions
   are an array of records inside the quiz; the generated validator checked the quiz and skipped
   every question, and attributes written with `[property: …]` on a positional record were not seen
   at all. The quiz now checks its questions in `IValidatableObject`. A .NET limitation, but Ekin's
   guidance ("validate with DataAnnotations") leads straight into it.
4. **The project name becomes the root namespace.** **(new, small)** Naming the project `Quiz` made
   `Quiz.Server.…` the namespaces, so a `Quiz` folder or type for the domain would clash; the game
   is in `Game/`. A tip in `ek new`'s help ("name the product, not the domain object") would save it.
5. **Dependabot opens failing PRs on day one.** **(repeat, all four)** Turned off before the first
   push again.

## Updating to Ekin 1.6.0

Done on 2026-12-30 with `ek update` and [docs/upgrading.md](https://github.com/erkmangelis/dotnet-template/blob/main/docs/upgrading.md),
from a clean tree, in about an hour including the review. `ek update` reported 4 files updated, 5
merged, 1 added (`RoomGateTests`), 10 with conflict markers, and 2 that the app had deleted
(`/presence`) and the template had changed. The high conflict count is a good sign more than a bad
one: 1.6.0 fixed the same lines the app had worked around (the room gate, the chat switch, the error
codes, CI's `.env`), so nearly every conflict was "both sides did this", and the template's side won.

**What was hard:**

1. **A clean merge that does not compile.** The app had its own `IRoomGate` (`CanJoin(string)`)
   at the end of `Rooms/IRoomGame.cs`; 1.6.0 adds one with the same name (`CanOpen(string)`) a few
   lines further down. The line merge saw no overlap, so the file came out with two interfaces of
   the same name and no markers. The build catches it at once, but `ek update` called the file
   "merged with your changes". Anyone who solved a gap the way the template later did will meet
   this.
2. **The same name, a different rule.** The app's gate was asked before every `join`; the
   template's is asked only when a room is opened, and a running room lets anyone in unless its
   game's `CanJoin` says no. So after the swap, a room still running for an expired game (or one
   from a deleted demo visit) would have let new people in. Nothing in the upgrade notes could know
   about the app's own gate, but the difference is easy to miss: `QuizGame.CanJoin` now asks the
   directory, with a test (`A_running_game_that_ended_takes_nobody_new`).
3. **A new limit arrives switched on.** `Rooms:MaxOpenedPerAddress` comes in at 10 through
   `appsettings.json`. The upgrade notes say so. For the quiz it only gets in the way: rooms open
   only for started games (capped per library and per server already), and a school behind one
   address could not run an eleventh game. Set to 0 here, with the reason in [rooms.md](rooms.md).

**What went well:** the template's tests for the new gate (`RoomGateTests`) ran unchanged against
the app's test server; the `dotnet-ef` tool manifest the app had added was identical to 1.6.0's and
merged silently; Dependabot's new `dotnet-ef` rule merged without a conflict; the version-by-version
table in the upgrade notes listed every change that needed a look.

**Workarounds removed:** the app's own `IRoomGate` and `AnyRoomGate` and the dispatcher's check
(`GameDirectory` is now the template's `IRoomGate`, with `CanOpen`); the app's `Rooms:AllowChat`
(the template's has the same name and meaning, and now also skips the chat replay, so
`Database:ChatHistoryLength` is back to the default instead of 0); CI's own `POSTGRES_PASSWORD`
line. **Kept**, because 1.6.0 does not cover them: refusal reasons (`TakeRefusal`), the HTTP side,
serving the page, membership as one shared state. `/presence` stays removed: 1.6.0 lists counts
only by default, but the quiz has no use for it.

Tests: 101 green (the 96 from before, 4 from the template's `RoomGateTests`, 1 new).

## What a real quiz product still needs that this app does not do

Host accounts and sharing quizzes, images and other question types, teams, self-paced homework
mode, reports and exports, a profanity filter on nicknames (the host removes players instead), and
more than one server ([needs.md](needs.md)).

## Demo-only (not counted for or against Ekin)

So that every visitor can change anything without others seeing it:

- `Demo:Enabled` turns it on. Each browser tab gets a library of its own (its key in
  `sessionStorage`) with three sample quizzes. Libraries are separate by design, so all visitors
  share one database. A game is reachable only by its PIN, so nobody sees a visitor's game unless
  they are given the PIN.
- Libraries end after two hours; the sweep deletes them with their quizzes, results and open games.
- The page can add practice players: each is a real WebSocket client in the visitor's browser,
  speaking the same protocol as a phone. They guess, as they cannot know the right answer.
- The Ekin bar on top and its "How it's built" panel.

All of it lives in `src/Quiz.Server/Demo/` and `web/src/demo/`, and a real deployment leaves it off.
