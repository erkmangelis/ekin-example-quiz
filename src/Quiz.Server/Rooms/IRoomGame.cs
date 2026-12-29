using System.Text.Json;

namespace Quiz.Server.Rooms;

/// <summary>Someone in a room, as the game sees them.</summary>
internal sealed record RoomMember(string Id, string Name);

/// <summary>
/// The rules of one room. A room calls these from its own loop, one at a time, so a game keeps
/// plain fields and needs no locks. Never block or await in them: the whole room waits.
/// The quiz is <c>Game/QuizGame.cs</c>; docs/rooms.md shows how a game works.
/// </summary>
internal interface IRoomGame
{
    void Join(RoomMember member);

    void Leave(RoomMember member);

    /// <summary>Stores a member's input for the next tick. False when it is not valid input for this game.</summary>
    bool Input(RoomMember member, JsonElement data);

    /// <summary>Advances the game by one tick. Returns the state to send everyone, or null when nothing changed.</summary>
    JsonElement? Tick(TimeSpan elapsed);

    /// <summary>The whole current state, for a member who just joined.</summary>
    JsonElement? Snapshot();

    /// <summary>
    /// Called after each tick: when a round has just ended, its result (scores, winner, anything
    /// worth keeping) to store in the round_results table, else null. The dots sample has no rounds.
    /// </summary>
    JsonElement? TakeResult() => null;

    /// <summary>
    /// Called right after <see cref="Input"/> answered false: why, as an error code and a message for
    /// the member who sent it. Null keeps the generic <c>bad-input</c>.
    /// </summary>
    GameRefusal? TakeRefusal() => null;
}

/// <summary>Why a game refused an input. The code goes to the client as the error's <c>code</c>.</summary>
internal sealed record GameRefusal(string Code, string Message);

/// <summary>
/// Decides whether a room may be opened or joined at all. The default lets any valid name through,
/// as the template does; a server whose rooms are made on purpose (a quiz game by its PIN) refuses
/// names it did not make, so nobody can fill the server with rooms of their own.
/// </summary>
internal interface IRoomGate
{
    bool CanJoin(string room);
}

internal sealed class AnyRoomGate : IRoomGate
{
    public bool CanJoin(string room) => true;
}

/// <summary>Makes the game for a new room. The room name can pick between several games.</summary>
internal interface IRoomGameFactory
{
    IRoomGame Create(string room);
}
