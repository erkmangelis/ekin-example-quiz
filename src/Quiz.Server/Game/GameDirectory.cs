using System.Collections.Concurrent;
using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.Security.Cryptography;
using Microsoft.Extensions.Options;

namespace Quiz.Server.Game;

/// <summary>Game settings, bound from the <c>Quiz</c> section.</summary>
internal sealed class QuizOptions
{
    public const string SectionName = "Quiz";

    public const int MaxNameLength = 20;

    /// <summary>Players one game takes. Keep <c>Rooms:Capacity</c> above it: the host and watchers are members too.</summary>
    [Range(1, 1000)]
    public int MaxPlayers { get; set; } = 200;

    /// <summary>Seconds between "get ready" and the answers opening.</summary>
    [Range(0, 30)]
    public int CountdownSeconds { get; set; } = 3;

    /// <summary>How long a game's PIN stays valid after the host starts it.</summary>
    [Range(1, 48)]
    public int GameHours { get; set; } = 4;

    /// <summary>Games one library may have open at once.</summary>
    [Range(1, 100)]
    public int OpenGamesPerLibrary { get; set; } = 5;

    /// <summary>Games the whole server may have open at once.</summary>
    [Range(1, 100_000)]
    public int MaxOpenGames { get; set; } = 1000;

    public TimeSpan Countdown => TimeSpan.FromSeconds(CountdownSeconds);
}

/// <summary>
/// The games hosts have started, by PIN. A room exists only for a PIN in here: <see cref="IRoomGate"/>
/// refuses any other name, so nobody can guess their way into making rooms. The room's game is made
/// from the entry when the first member joins. Entries go after <c>Quiz:GameHours</c>.
/// </summary>
internal sealed class GameDirectory(IOptions<QuizOptions> options, TimeProvider time) : IRoomGate, IRoomGameFactory
{
    private readonly ConcurrentDictionary<string, GameSetup> _games = new(StringComparer.Ordinal);
    private readonly Lock _creating = new();

    public int Count => _games.Count;

    /// <summary>Opens a game with a fresh PIN, or null when the library or the server has too many open.</summary>
    public GameSetup? Open(Guid libraryId, Guid quizId, QuizContent quiz, byte[] hostKeyHash)
    {
        lock (_creating)
        {
            if (_games.Count >= options.Value.MaxOpenGames
                || _games.Values.Count(game => game.LibraryId == libraryId) >= options.Value.OpenGamesPerLibrary)
            {
                return null;
            }

            string pin;
            do
            {
                // Six digits, never starting with 0, so it reads and types the same everywhere.
                pin = RandomNumberGenerator.GetInt32(100_000, 1_000_000).ToString(CultureInfo.InvariantCulture);
            }
            while (_games.ContainsKey(pin));

            var setup = new GameSetup(Guid.CreateVersion7().ToString("N"), pin, libraryId, quizId, quiz, hostKeyHash, time.GetUtcNow());
            _games[pin] = setup;
            return setup;
        }
    }

    public bool CanOpen(string room) => _games.ContainsKey(room);

    public IRoomGame Create(string room) =>
        _games.TryGetValue(room, out var setup)
            ? new QuizGame(setup, options.Value, () => _games.ContainsKey(room))
            : new ClosedGame();

    /// <summary>Forgets games older than <c>Quiz:GameHours</c>. Their rooms close once empty.</summary>
    public int RemoveExpired()
    {
        var before = time.GetUtcNow().AddHours(-options.Value.GameHours);
        var removed = 0;
        foreach (var (pin, setup) in _games)
        {
            if (setup.CreatedAt < before && _games.TryRemove(pin, out _))
            {
                removed++;
            }
        }

        return removed;
    }

    /// <summary>Forgets every game of these libraries (the demo's expired visits).</summary>
    public void RemoveLibraries(IReadOnlyCollection<Guid> libraries)
    {
        foreach (var (pin, setup) in _games)
        {
            if (libraries.Contains(setup.LibraryId))
            {
                _games.TryRemove(pin, out _);
            }
        }
    }

    /// <summary>For a room whose game expired between the gate and the join: lets nobody in, refuses everything.</summary>
    private sealed class ClosedGame : IRoomGame
    {
        public bool CanJoin(RoomMember member) => false;

        public void Join(RoomMember member)
        {
        }

        public void Leave(RoomMember member)
        {
        }

        public bool Input(RoomMember member, System.Text.Json.JsonElement data) => false;

        public System.Text.Json.JsonElement? Tick(TimeSpan elapsed) => null;

        public System.Text.Json.JsonElement? Snapshot() => null;

        public GameRefusal? TakeRefusal() => new(QuizErrors.GameOver, "This game has ended.");
    }
}

/// <summary>Sweeps expired games out of the directory every minute.</summary>
internal sealed partial class GameSweeper(GameDirectory games, TimeProvider time, ILogger<GameSweeper> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1), time);
        try
        {
            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                var removed = games.RemoveExpired();
                if (removed > 0)
                {
                    LogRemoved(logger, removed);
                }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
    }

    [LoggerMessage(Level = LogLevel.Debug, Message = "Removed {Count} expired games")]
    private static partial void LogRemoved(ILogger logger, int count);
}
