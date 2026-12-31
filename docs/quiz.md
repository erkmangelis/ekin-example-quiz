# The quiz

How a game works on top of the session protocol ([protocol.md](protocol.md)), and the HTTP API
beside it. The code is `src/Quiz.Server/Game/` and `src/Quiz.Server/Library/`.

## The pieces

- **A library** is a host's set of quizzes. Hosts have no accounts in this example: `POST /v1/libraries`
  answers with a random key, and whoever sends it in `X-Library-Key` owns the library. Only the
  key's SHA-256 is stored. The web app keeps the key in `localStorage` (in the demo, in the tab).
  A real product would sign hosts in instead and keep the rest as it is.
- **A game** is started from a quiz with `POST /v1/games`. The server copies the quiz into the
  `GameDirectory` under a fresh 6-digit PIN and answers with the PIN and a host key. The game lives
  in memory only, for `Quiz:GameHours` (4).
- **A room** named by the PIN runs the game (`QuizGame`, an `IRoomGame`). `IRoomGate` refuses to
  open a room for any name the directory does not hold (`no-such-room`), so nobody can open rooms
  by guessing, and nothing lists running games. Once a game leaves the directory, its room (if
  people are still in it) refuses anyone new (`join-refused`).

## Joining a room

Everyone sends `hello`, then `join` with the PIN as the room. Joining only lets you watch. Then:

| input (`input.data`) | who | does |
| --- | --- | --- |
| `{"action":"host","key":"…"}` | the host's screen | Becomes the host. A second screen with the key takes over. |
| `{"action":"play","name":"Ana","rejoin":"…"}` | a phone | Takes a place. `rejoin` is a random key of the phone's own (16 to 64 of `A-Z a-z 0-9 - _`); the same key later gets the same place and score back, even from a new session. Names are 1 to 20 characters and unique in the game, whatever the case. |
| `{"action":"answer","question":0,"choice":2}` | a player | Answers the open question once. |
| `{"action":"start"}` | the host | Starts from the lobby (at least one player). |
| `{"action":"next"}` | the host | Moves on: countdown → question → reveal → leaderboard → next countdown, or the podium after the last. During a question it closes it early. |
| `{"action":"kick","player":"p3"}` | the host | Removes a player; neither their key nor their session can come back. |
| `{"action":"lock","locked":true}` | the host | Nobody new can take a place. |
| `{"action":"end"}` | the host | Ends the game now; it is scored and stored. |

A refused input answers `error` with a code of its own and the input's `id` in `replyTo`:
`not-host`, `wrong-host-key`, `not-playing`, `already-playing`, `name-taken`, `invalid-nickname`,
`locked`, `game-full`, `game-over`, `removed`, `too-late`, `already-answered`, `wrong-phase`, or
`bad-input` for anything malformed. Chat is off (`chat-off`), so nothing a player writes reaches
the projector.

## The state

Everyone in the room gets the same state (`state.data`, and `joined.state`), at most ten times a
second and only when something changed:

```json
{
  "phase": "reveal", "title": "Science basics", "total": 5, "index": 0,
  "hostOnline": true, "locked": false, "answered": 7,
  "question": { "text": "What gas do plants take in?", "choices": ["Oxygen", "Carbon dioxide"], "seconds": 15 },
  "correct": 1, "counts": [3, 4],
  "players": [ { "id": "p2", "name": "Ana", "score": 925, "rank": 1, "online": true, "answered": true, "lastPoints": 925, "lastCorrect": true } ]
}
```

- `phase` is `lobby`, `countdown`, `question`, `reveal`, `leaderboard` or `finished`.
- `remainingMs` is there during the countdown and the question: the time left when the state was
  made. Clients count down from it.
- `question.choices` is missing during the countdown. `correct`, `counts`, `lastPoints` and
  `lastCorrect` appear only once the question has closed: **no phone ever holds the right answer
  while it can still answer**, and nobody sees anyone else's choice.
- `players` is in rank order. `online` is false while nobody plays that place. The state never
  says which phone plays which place: each phone learns that alone (below).
- `answered` counts the answers in; while a question is open it is sent at most twice a second.

## For one phone alone

What only one phone may know comes as a `direct` message (Ekin's `IRoomGame.TakeDirectMessages`),
reliable, so a phone that resumes gets what it missed:

| `direct.data` | when |
| --- | --- |
| `{"kind":"you","player":"p2"}` | After `play` took a place or gave one back. |
| `{"kind":"you","player":"p2","question":0,"choice":2}` | After an answer, and on coming back while that question is open, so a reloaded phone shows the answer it gave. |
| `{"kind":"you"}` | The same rejoin key took the place on another connection: this one plays nobody now. |
| `{"kind":"removed"}` | The host removed this phone's player. |

Membership messages are off (`Rooms:AnnounceMembers` false): the state already lists the players,
and a lobby of 200 would otherwise send about 20,000 `member-joined` and `member-left` messages.

## Scoring and timing

A right answer is worth `1000 × (1 − t / limit / 2)`, rounded: 1000 at once, 500 at the last
moment. A wrong answer or none is worth 0. Equal scores share a rank. `t` is the server's own time:
the game adds up the elapsed time the room passes to every tick (ten a second), so an answer is
timed to the tick it arrived in, and a phone's clock plays no part. A question closes when its time
runs out or when every player who is still connected has answered.

## Results

When a game finishes, the game hands its result to the room (`TakeResult`), and the template's
`RoomArchive` writes it to `round_results` in the background. The document holds the library's id,
so `GET /v1/results` and `GET /v1/results/{gameId}` show a library its own games only.

## The HTTP API

All under `/v1`, ProblemDetails on errors, a rate limit per IP address. Everything but `config` and
`libraries` needs `X-Library-Key`; a missing or unknown key answers 401, and another library's
quiz or result answers 404, exactly like a missing one.

| method and path | does |
| --- | --- |
| `GET /v1/config` | `{ "demo": bool }` for the web app. |
| `POST /v1/libraries` | A new library and its key (10 per IP address per 10 minutes). |
| `GET /v1/quizzes`, `GET /v1/quizzes/{id}` | The library's quizzes, newest first; one quiz with its questions. |
| `POST /v1/quizzes`, `PUT /v1/quizzes/{id}` | Write a quiz: a title (1 to 100) and 1 to 50 questions of text (1 to 200), 2 to 4 choices (1 to 80 each), `correct` and `seconds` (5 to 120). 100 quizzes per library. |
| `POST /v1/quizzes/{id}/copy`, `DELETE /v1/quizzes/{id}` | Copy or delete. A running game keeps its own copy of the questions. |
| `POST /v1/games` | `{ "quizId" }` → `{ "gameId", "pin", "hostKey" }`. 5 open games per library. |
| `GET /v1/results`, `GET /v1/results/{gameId}` | Finished games, newest first; one with every player's rank, points and right answers. |
