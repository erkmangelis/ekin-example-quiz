# Deployment

The server is one container (`Dockerfile`): the Release build on the ASP.NET Core runtime image,
running as a non-root user, listening on port 8080. `compose.yaml` runs it on one machine (a small
VPS or a Raspberry Pi is enough for many rooms), optionally behind a Cloudflare Tunnel for HTTPS.

```bash
cp .env.example .env    # set ALLOWED_ORIGIN if browsers connect
docker compose up -d --build
curl http://localhost:8080/health/ready
```

## Settings

All settings are in `appsettings.json` and can be set with environment variables (`Server__MaxSessions`).
The ones to look at before going live:

| setting | why |
| --- | --- |
| `Server:AllowedOrigins` | The web sites whose pages may connect. Empty means no browser in Production. |
| `Server:MaxConnectionsPerAddress` | Connections one IP may hold: 250 here (template: 20), because a class on school Wi-Fi shares one IP. |
| `Server:MaxSessions` | Sessions the server holds at once (10,000). Size it to your memory and load test. |
| `Rooms:TickRate` | Ticks a second: 10 here (template: 20). Answers are timed to the tick. |
| `Server:ResumeSeconds` | How long a dropped phone keeps its session: 120 here (template: 30). After that the rejoin key still finds its place. |
| `Quiz:MaxPlayers`, `Quiz:GameHours` | Players a game takes (200) and how long its PIN lives (4 hours). |
| `Demo:Enabled` | Demo mode: a library per visitor with sample quizzes, deleted after `Demo:VisitHours`. Off in a real deployment. |
| `ForwardedHeaders:KnownNetworks` | Only behind a proxy: the proxy's network, so client IPs are real. |
| `ConnectionStrings:Database` | PostgreSQL. compose sets it from `POSTGRES_PASSWORD`. |
| `Database:MigrateOnStartup` | Applies migrations at start (on). With several servers, migrate from your pipeline instead. |

A schema change is a migration: `dotnet tool restore` once (the repository pins `dotnet-ef` in
`.config/dotnet-tools.json`), then
`dotnet ef migrations add <Name> --project src/Quiz.Server --output-dir Data/Migrations`.

Settings are checked at start; a bad value stops the server with a message instead of running wrong.

## TLS and proxies

Browsers on an HTTPS page can only open `wss://`. End TLS at a proxy or tunnel in front of the
server, and make sure it passes WebSocket upgrades and does not cut idle connections sooner than a
minute (the server pings every 15 seconds). With nginx that means `proxy_http_version 1.1`, the
`Upgrade` and `Connection` headers, and a `proxy_read_timeout` over 60 s. Cloudflare passes
WebSockets as they are.

## Restarts and draining

On SIGTERM the server stops gently:

1. `/health/ready` starts failing and new connections get 503, so a load balancer stops sending them.
2. Every client gets `server-closing` with `retryAfterSeconds` and a 1012 close.
3. Rooms finish what is in their inbox, then the process exits.

Clients reconnect after the delay with their resume token. Sessions live in memory, so a restarted
server does not have them: clients get a new session and join their rooms again.
Results still queued for the database are written before the process exits.
`stop_grace_period` (35 s) above `Server:ShutdownTimeoutSeconds` (30), as compose does.

## More than one server

One process holds its sessions and rooms in memory, so every member of a room must reach the same
server. Running several servers needs sticky routing by room (each room lives on one server). Until
then, scale up (more CPU) before scaling out: one modern core runs many rooms of a light game.
Here that matters more: a game lives in one server's memory, `POST /v1/games` must reach the server
that will run it, and every phone must reach the same one. Sticky routing by PIN is not part of
this example; run one server. The template's `/presence` endpoint was removed: it listed every room
by name, and here a room's name is its PIN.

## Health and telemetry

- `/health/live`: the process is up. `/health/ready`: it is up and not stopping. Probe ready.
- Set `OTEL_EXPORTER_OTLP_ENDPOINT` to send traces, metrics and logs to an OpenTelemetry collector.
  The server's own meter is `Quiz.Server`; see `docs/load-testing.md` for what to watch.
- Logs are JSON outside Development. They never contain resume tokens or chat text.
