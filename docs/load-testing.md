# Load testing

`loadtest/sessions.js` is a [k6](https://grafana.com/docs/k6/latest/) script that plays whole quiz
games. `setup()` makes a library, a 50-question quiz and `ROOMS` games through the HTTP API. One
host per game claims it, starts it and moves it on every 1.5 seconds. Each player opens a session,
joins a game by its PIN, takes a place, answers every question it sees after up to two seconds,
then closes and starts again as someone new. It fails when:

- fewer than 99% of sessions get a `welcome`,
- the 95th percentile time from sending `play` to seeing yourself in the room's state is over 250 ms,
- any reliable message goes missing (a gap in `seq`), or
- the server answers with an error that is not part of play (`too-late`, `already-answered`,
  `wrong-phase` and `game-over` are).

CI runs it against the production container on every push (`container` job, 20 players over 5
games for 20 seconds), so a change that breaks the server under load or makes it much slower fails
the build.

## Run it

Start the server the way production runs it, with a higher connection limit per address (every
connection comes from one machine, and the production limit is 20):

```bash
echo "MAX_CONNECTIONS_PER_ADDRESS=1000" >> .env
docker compose up -d --build
docker run --rm -i --network host grafana/k6:2.4.0 run - < loadtest/sessions.js
```

Change the load with `-e`: `VUS` (players, 20), `DURATION` (30s), `ROOMS` (games they spread over, 5),
`SESSION_SECONDS` (how long each session lasts, 10) and `BASE_URL` (`ws://localhost:8080`). For
example `-e VUS=500 -e ROOMS=50`. Put the limit back when you are done.

The script closes with code 1000 on purpose: that ends the session at once. A close without a code
would keep each session for `Server:ResumeSeconds`. Every iteration takes a new place in its game,
so a long run reaches `Quiz:MaxPlayers` (200) per game; spread big runs over more games.

## A measured number

The template's own numbers were for its dots sample. For the quiz, in the cloud sandbox this example
was built in (Development build, k6 on the same machine): 199 players in **one** game, all from one
IP address, for 30 seconds, answering every question:

| Sessions welcomed | Join p95 | State messages | Lost reliable messages | Errors |
| --- | --- | --- | --- | --- |
| 200 of 200 | 188 ms | about 150 a second | 0 | 0 |

The join time is mostly the tick: a room sends state at most ten times a second, so an input shows
up in the state up to 100 ms later. Treat it as a starting point, not a promise; measure on your
own hardware.

## Reading the result

- `join_latency` p(95): the round trip through a room; it includes waiting for the next tick.
- `reliable_gaps`: must be 0. Anything else means messages were lost; that is a bug.
- `state_messages`: state ticks received. Fewer than users × tick rate means ticks with no change
  were skipped, which is expected.
- `ws_connecting`: time to open a connection. It climbs first when the server is saturated.

The server's own metrics (meter `Quiz.Server`) say where time goes: `server.room.tick.duration`,
`server.room.tick.skipped`, `server.messages.dropped` by reason, `server.connections`.

## Tips

- Run k6 on a different machine from the server for numbers that matter.
- Increase `VUS` in steps and watch where chat p95 starts to climb; that is the server's capacity for
  this game.
- Never point a load test at a server you do not own, or at production without warning the team.
