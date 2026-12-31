namespace Quiz.Server.IntegrationTests.Platform;

/// <summary>
/// The template's own session tests use rooms with any name and its <see cref="EchoGame"/>. Here such
/// names (they start with a letter) still get it, while all-digit names are quiz PINs and go through
/// the real <see cref="GameDirectory"/>, so both sets of tests share one server.
/// </summary>
internal sealed class PlatformRooms(GameDirectory games) : IRoomGate, IRoomGameFactory
{
    public bool CanOpen(string room) => !IsPin(room) || games.CanOpen(room);

    public IRoomGame Create(string room) => IsPin(room) ? games.Create(room) : new EchoGame();

    private static bool IsPin(string room) => room.All(char.IsAsciiDigit);
}
