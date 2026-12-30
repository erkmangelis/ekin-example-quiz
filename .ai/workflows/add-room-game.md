# Workflow: add a room game

A room game is what happens inside a room: a match, a shared whiteboard, a quiz round, a virtual
office floor. The room runs the loop, keeps the members and sends the messages; the game only holds
the state and its rules. `src/Quiz.Server/Game/QuizGame.cs` is the game of this server; the
template's dots sample is in `tests/Quiz.Server.IntegrationTests/Platform/DotsGame.cs`.

1. **Name the state and the input.** Write records for the input a member sends (the `data` of an
   `input` message) and the state everyone receives, in a folder `Rooms/<Game>/`. Add both to a
   `JsonSerializerContext` for that game, with `UnmappedMemberHandling.Disallow` so unknown fields
   are refused, like `QuizJson`.
2. **Write the game.** A class that implements `IRoomGame`:
   - `Join` and `Leave` add and remove the member's part of the state.
   - `Input` checks the input (types, ranges, whose turn it is) and stores it. Return false for
     anything invalid; the room answers with a `bad-input` error, or with the code and message of
     the `GameRefusal` that `TakeRefusal` hands over. Never trust the client's numbers.
   - `Tick` advances the state by the elapsed time it is given and returns the state to send, or
     null when nothing changed. Cap the elapsed time, as `QuizGame` does, so a pause does not jump.
   - `Snapshot` returns the whole state for someone who just joined.
   - `CanJoin` (optional) refuses a member: players chosen beforehand, no late joiners. The room
     answers `join-refused`.
   Keep it free of I/O, awaits, locks and the clock. Turn-based games can return null from `Tick`
   until something happens.
3. **Choose it.** Make `IRoomGameFactory.Create` pick the game by room name. Here `GameDirectory`
   is both the factory and the `IRoomGate` whose `CanOpen` refuses names nobody started; register a
   new kind of room beside it in `Library/LibraryEndpoints.cs` (`AddLibrary`). A game that must
   refuse some members answers false from `IRoomGame.CanJoin`. Turn chat off with
   `Rooms:AllowChat` if the game has none; see `docs/rooms.md`.
4. **Tick rate.** `Rooms:TickRate` is for the whole server. A turn-based or collaborative game
   rarely needs more than 5 to 10 ticks a second; a fast action game 20 to 30.
5. **Test it.** Unit tests call the game's methods directly with chosen elapsed times
   (`tests/Quiz.Server.UnitTests/QuizGameTests.cs`): movement or rules, bad inputs refused,
   null from `Tick` when nothing changed. Add one integration test that joins two clients and sees
   a state change, like `GameTests.A_whole_game_from_the_lobby_to_stored_results`.
6. **Docs.** Describe the input and state in `docs/quiz.md` (or a page of its own) and the web
   app in `web/`.
7. **Check.** Run the commands in the root `AGENTS.md`.
