namespace Quiz.Server.IntegrationTests.Platform;

/// <summary>
/// The template's own session tests use rooms with any name and the dots game. Here such names
/// (they start with a letter) still get dots, while all-digit names are quiz PINs and go through
/// the real <see cref="GameDirectory"/>, so both sets of tests share one server.
/// </summary>
internal sealed class PlatformRooms(GameDirectory games) : IRoomGate, IRoomGameFactory
{
    public bool CanJoin(string room) => !IsPin(room) || games.CanJoin(room);

    public IRoomGame Create(string room) => IsPin(room) ? games.Create(room) : new DotsGame();

    private static bool IsPin(string room) => room.All(char.IsAsciiDigit);
}
