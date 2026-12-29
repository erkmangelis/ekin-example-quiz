# Needs: live quiz

Written before writing any code on top of the template, so the project decides and the template has
to fit. This is the fifth lab-test app, and the first made with `ek-session`, the real-time session
template; the first four were all made with `ek-api`.

## Who uses it

- **A host**: a teacher in front of a class, a trainer at a workshop, someone running a quiz night
  or a team meeting. They write quizzes before the day, then put the game on a projector or a
  shared screen and run it.
- **Players**: anyone in the room (or on the call) with a phone. No app to install and no account:
  they open a web page, type the game PIN and a nickname, and play.

A typical game has 5 to 60 players, sometimes up to 200, often all on one school or office Wi-Fi
(one public IP address). It lasts 10 to 20 minutes.

## What it must do

1. **Write quizzes.** A quiz has a title and 1 to 50 questions. A question has text, 2 to 4 answers,
   one of them right, and a time limit (5 to 120 seconds). Hosts keep a library of quizzes and can
   edit, copy and delete them. Hosts need no sign-up for this example: the library belongs to a
   private key kept in the host's browser (see Out of scope).
2. **Start a game.** Picking a quiz opens a lobby with a 6-digit PIN, a link and a QR code. Names
   appear as players join. The host can remove a player, lock the lobby, and start when ready.
3. **Play.** Each question is shown on the host's screen, with the answers in four colours and
   shapes; players' phones show only the coloured buttons. Answers close when time runs out or when
   everyone has answered. Then the right answer and how many picked each, then the leaderboard. The
   host moves on when the room is ready.
4. **Score fairly.** A right answer is worth up to 1000 points, fewer the longer it took; a wrong
   one or none is worth nothing. Time is measured by the server, not the phone, and the right
   answer never reaches a phone before the question closes.
5. **Survive phones.** Phones lock, switch from Wi-Fi to mobile data, and close the tab by
   accident. A player who comes back, even minutes later, gets the same name and score. The host's
   laptop may drop too: the game waits for the host.
6. **Finish.** A podium of the top three, everyone's final rank on their own phone, and a results
   page the host can open later.
7. **Join late.** A player may join until the last question, starting at zero.

## Market standards it must meet

- Join with a PIN on any phone browser in under 10 seconds; no install.
- Nicknames are unique within a game and short; the host removes anyone rude.
- A game is reachable only by its PIN; nothing lists running games.
- Works with 200 players on one IP address.
- Players see their own result after each question; the projector shows the top five.
- Usable on a projector from the back of a room: big type, high contrast, colour plus shape so
  colour-blind players can tell the answers apart.

## Out of scope

- Host accounts and sharing quizzes between hosts. A real product signs hosts in (for example with
  `ek-api` or a hosted provider beside this server); here a private library key stands in for it.
- Question types other than multiple choice (true/false is a two-answer question), images, music.
- Teams, self-paced homework mode, reports and exports.
- Running more than one server (a game lives in one server's memory; see `docs/deployment.md`).

## What decides the template options

| Need | Option |
| --- | --- |
| Many phones, live updates, a server-side clock | `ek-session` itself: rooms that tick, WebSocket sessions with resume |
| Browsers only, no native client | `--transport websocket`, `--codec json` |
| No player accounts; hosts need no sign-in in this example | `--auth none` |
| Quizzes and results outlive a game | `--db postgres` |
| One server is enough | `--presence none`, no Aspire |
| Built by an AI agent | `--agents claude` |
