using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Quiz.Server.Game;

/// <summary>
/// One live game of a quiz: the lobby, each question, the reveal, the leaderboard and the podium.
/// The room calls it from its own loop, one thing at a time, so it keeps plain fields. It has no
/// clock of its own: its time is the sum of the elapsed times the room passes to <see cref="Tick"/>,
/// so answers are timed by the server (to the tick) and a test can play a whole game in a few lines.
/// <paramref name="listed"/> says whether the game is still in <see cref="GameDirectory"/>: once it
/// expired or its library was deleted, nobody new gets into a room that is still running.
/// </summary>
internal sealed class QuizGame(GameSetup setup, QuizOptions options, Func<bool>? listed = null) : IRoomGame
{
    /// <summary>Points for a right answer given at once; one given at the last moment gets half.</summary>
    public const int MaxPoints = 1000;

    private readonly List<Player> _players = [];
    private readonly Dictionary<string, Player> _byMember = new(StringComparer.Ordinal);
    private readonly Dictionary<string, Player> _byRejoin = new(StringComparer.Ordinal);
    private readonly HashSet<string> _bannedRejoins = new(StringComparer.Ordinal);
    private readonly HashSet<string> _bannedMembers = new(StringComparer.Ordinal);
    private readonly List<DirectMessage> _outbox = [];
    private TimeSpan _now;
    private TimeSpan _phaseEnds;
    private TimeSpan _openedAt;
    private TimeSpan _lastAnsweredSent;
    private QuizPhase _phase = QuizPhase.Lobby;
    private int _index = -1;
    private string? _host;
    private bool _locked;
    private bool _changed = true;
    private bool _answeredChanged;
    private int _nextPlayer = 1;
    private int[]? _counts;
    private GameRefusal? _refusal;
    private JsonElement? _result;

    public QuizPhase Phase => _phase;

    public IReadOnlyList<Player> Players => _players;

    private QuestionContent? Current => _index >= 0 && _index < setup.Quiz.Questions.Length ? setup.Quiz.Questions[_index] : null;

    public bool CanJoin(RoomMember member) => listed?.Invoke() ?? true;

    public void Join(RoomMember member)
    {
        // Joining the room only lets a member watch. They become the host or a player with an input.
    }

    public void Leave(RoomMember member)
    {
        if (_host == member.Id)
        {
            _host = null;
            _changed = true;
        }

        if (_byMember.Remove(member.Id, out var player))
        {
            player.Member = null;
            _changed = true;
            CloseIfEveryoneAnswered();
        }
    }

    public bool Input(RoomMember member, JsonElement data)
    {
        QuizInput? input;
        try
        {
            input = data.Deserialize(QuizJson.Default.QuizInput);
        }
        catch (JsonException)
        {
            return Refuse(ErrorCodes.BadInput, "That is not a quiz action.");
        }

        return input switch
        {
            ClaimHost claim => ClaimHostPlace(member, claim.Key),
            Play play => JoinAsPlayer(member, play),
            Answer answer => TakeAnswer(member, answer),
            StartGame or Next or Kick or LockLobby or EndGame when member.Id != _host =>
                Refuse(QuizErrors.NotHost, "Only the host can do that."),
            StartGame => Start(),
            Next => Advance(),
            Kick kick => Remove(kick.Player),
            LockLobby lockLobby => SetLocked(lockLobby.Locked),
            EndGame => Finish(),
            _ => Refuse(ErrorCodes.BadInput, "That is not a quiz action."),
        };
    }

    public JsonElement? Tick(TimeSpan elapsed)
    {
        // A long pause (a debugger, a stalled machine) must not swallow a whole question.
        _now += elapsed > TimeSpan.FromSeconds(1) ? TimeSpan.FromSeconds(1) : elapsed;

        if (_phase == QuizPhase.Countdown && _now >= _phaseEnds)
        {
            OpenQuestion();
        }
        else if (_phase == QuizPhase.Question && _now >= _phaseEnds)
        {
            Reveal();
        }

        // Answers arrive in bursts; a count every half second is enough for the projector.
        if (_answeredChanged && _now - _lastAnsweredSent >= TimeSpan.FromMilliseconds(500))
        {
            _changed = true;
        }

        if (!_changed)
        {
            return null;
        }

        _changed = false;
        _answeredChanged = false;
        _lastAnsweredSent = _now;
        return Snapshot();
    }

    public JsonElement? Snapshot()
    {
        var question = Current;
        var showChoices = _phase is QuizPhase.Question or QuizPhase.Reveal or QuizPhase.Leaderboard;
        var revealed = _phase is QuizPhase.Reveal or QuizPhase.Leaderboard;
        int? remaining = _phase is QuizPhase.Countdown or QuizPhase.Question
            ? (int)Math.Max(0, (_phaseEnds - _now).TotalMilliseconds)
            : null;
        var state = new QuizState(
            _phase,
            setup.Quiz.Title,
            setup.Quiz.Questions.Length,
            _index,
            _host is not null,
            _locked,
            remaining,
            question is null || _phase is QuizPhase.Lobby or QuizPhase.Finished
                ? null
                : new QuestionView(question.Text, showChoices ? question.Choices : null, question.Seconds),
            _players.Count(player => player.Answered),
            revealed ? question?.Correct : null,
            revealed ? _counts : null,
            [.. _players.Select(player => new PlayerView(
                player.Id,
                player.Name,
                player.Score,
                player.Rank,
                player.Member is not null,
                player.Answered,
                revealed || _phase == QuizPhase.Finished ? player.LastPoints : null,
                revealed || _phase == QuizPhase.Finished ? player.LastCorrect : null))]);
        return JsonSerializer.SerializeToElement(state, QuizJson.Default.QuizState);
    }

    public JsonElement? TakeResult()
    {
        var result = _result;
        _result = null;
        return result;
    }

    public IReadOnlyList<DirectMessage> TakeDirectMessages()
    {
        if (_outbox.Count == 0)
        {
            return [];
        }

        var taken = _outbox.ToArray();
        _outbox.Clear();
        return taken;
    }

    public GameRefusal? TakeRefusal()
    {
        var refusal = _refusal;
        _refusal = null;
        return refusal;
    }

    /// <summary>Points for a right answer after <paramref name="taken"/> of a <paramref name="limit"/>.</summary>
    public static int Points(TimeSpan taken, TimeSpan limit)
    {
        var share = Math.Clamp(taken / limit, 0, 1);
        return (int)Math.Round(MaxPoints * (1 - (share / 2)), MidpointRounding.AwayFromZero);
    }

    /// <summary>Hashes a secret a client sent, so only hashes are kept and compared.</summary>
    public static byte[] Hash(string secret) => SHA256.HashData(Encoding.UTF8.GetBytes(secret));

    private bool ClaimHostPlace(RoomMember member, string key)
    {
        if (key.Length is < 16 or > 128 || !CryptographicOperations.FixedTimeEquals(Hash(key), setup.HostKeyHash))
        {
            return Refuse(QuizErrors.WrongHostKey, "That is not this game's host key.");
        }

        if (_byMember.ContainsKey(member.Id))
        {
            return Refuse(QuizErrors.NotHost, "A player cannot host the same game.");
        }

        // A second screen of the host's (a new laptop, a reloaded tab) takes over.
        _host = member.Id;
        _changed = true;
        return true;
    }

    private bool JoinAsPlayer(RoomMember member, Play play)
    {
        if (!IsRejoinKey(play.Rejoin))
        {
            return Refuse(ErrorCodes.BadInput, "The rejoin key is 16 to 64 letters, digits, '-' or '_'.");
        }

        var rejoin = Convert.ToHexString(Hash(play.Rejoin));
        if (member.Id == _host)
        {
            return Refuse(QuizErrors.NotHost, "The host cannot play in the same game.");
        }

        if (_bannedRejoins.Contains(rejoin) || _bannedMembers.Contains(member.Id))
        {
            return Refuse(QuizErrors.Removed, "The host removed you from this game.");
        }

        if (_byRejoin.TryGetValue(rejoin, out var known))
        {
            // The same phone again, perhaps after its session expired: same place, same score.
            Attach(known, member);
            return true;
        }

        if (_byMember.ContainsKey(member.Id))
        {
            return Refuse(QuizErrors.AlreadyPlaying, "You are playing in this game already.");
        }

        if (_phase == QuizPhase.Finished)
        {
            return Refuse(QuizErrors.GameOver, "This game has ended.");
        }

        if (_locked)
        {
            return Refuse(QuizErrors.Locked, "The host has locked this game.");
        }

        if (_players.Count >= options.MaxPlayers)
        {
            return Refuse(QuizErrors.GameFull, $"This game has {options.MaxPlayers} players, as many as it takes.");
        }

        var name = play.Name.Trim();
        if (name.Length is 0 or > QuizOptions.MaxNameLength || name.Any(char.IsControl))
        {
            return Refuse(QuizErrors.InvalidName, $"A nickname is 1 to {QuizOptions.MaxNameLength} characters.");
        }

        if (_players.Any(player => string.Equals(player.Name, name, StringComparison.OrdinalIgnoreCase)))
        {
            return Refuse(QuizErrors.NameTaken, "Someone in this game has that nickname already.");
        }

        var player = new Player(string.Create(CultureInfo.InvariantCulture, $"p{_nextPlayer++}"), name, rejoin);
        _players.Add(player);
        _byRejoin[rejoin] = player;
        Attach(player, member);
        Rank();
        return true;
    }

    private void Attach(Player player, RoomMember member)
    {
        if (player.Member is { } old && old != member.Id)
        {
            // The same rejoin key on another connection (a new tab, a new phone) takes the place over.
            _byMember.Remove(old);
            Tell(old, new YouAre(null, null, null));
        }

        // One member plays one player: a member who switches keys leaves the other place.
        if (_byMember.Remove(member.Id, out var previous) && previous != player)
        {
            previous.Member = null;
        }

        player.Member = member.Id;
        _byMember[member.Id] = player;
        _changed = true;
        TellYou(player);
    }

    /// <summary>Tells a player's connection which place is its own and, while a question is open, what it chose.</summary>
    private void TellYou(Player player)
    {
        if (player.Member is { } member)
        {
            var open = _phase == QuizPhase.Question && player.Choice is not null;
            Tell(member, new YouAre(player.Id, open ? _index : null, open ? player.Choice : null));
        }
    }

    private void Tell(string member, QuizDirect message) =>
        _outbox.Add(new DirectMessage(member, JsonSerializer.SerializeToElement(message, QuizJson.Default.QuizDirect)));

    private bool TakeAnswer(RoomMember member, Answer answer)
    {
        if (!_byMember.TryGetValue(member.Id, out var player))
        {
            return Refuse(QuizErrors.NotPlaying, "Join the game before answering.");
        }

        var question = Current;
        if (_phase != QuizPhase.Question || question is null || answer.Question != _index)
        {
            return Refuse(QuizErrors.TooLate, "This question is closed.");
        }

        if (player.Answered)
        {
            return Refuse(QuizErrors.AlreadyAnswered, "You have answered this question already.");
        }

        if (answer.Choice < 0 || answer.Choice >= question.Choices.Length)
        {
            return Refuse(ErrorCodes.BadInput, "There is no such answer.");
        }

        player.Answered = true;
        player.Choice = answer.Choice;
        player.AnsweredAfter = _now - _openedAt;
        _answeredChanged = true;
        TellYou(player);
        CloseIfEveryoneAnswered();
        return true;
    }

    private bool Start()
    {
        if (_phase != QuizPhase.Lobby)
        {
            return Refuse(QuizErrors.WrongPhase, "The game has started already.");
        }

        if (_players.Count == 0)
        {
            return Refuse(QuizErrors.WrongPhase, "Wait for at least one player.");
        }

        Countdown(0);
        return true;
    }

    private bool Advance()
    {
        switch (_phase)
        {
            case QuizPhase.Countdown:
                OpenQuestion();
                break;
            case QuizPhase.Question:
                Reveal();
                break;
            case QuizPhase.Reveal:
                _phase = QuizPhase.Leaderboard;
                _changed = true;
                break;
            case QuizPhase.Leaderboard when _index + 1 < setup.Quiz.Questions.Length:
                Countdown(_index + 1);
                break;
            case QuizPhase.Leaderboard:
                Finish();
                break;
            default:
                return Refuse(QuizErrors.WrongPhase, _phase == QuizPhase.Lobby ? "Start the game first." : "The game has ended.");
        }

        return true;
    }

    private bool Remove(string playerId)
    {
        var player = _players.Find(p => p.Id == playerId);
        if (player is null)
        {
            return Refuse(ErrorCodes.BadInput, "There is no such player.");
        }

        _players.Remove(player);
        _byRejoin.Remove(player.Rejoin);
        _bannedRejoins.Add(player.Rejoin);
        if (player.Member is { } member)
        {
            _byMember.Remove(member);
            _bannedMembers.Add(member);
            Tell(member, new Removed());
        }

        Rank();
        _changed = true;
        CloseIfEveryoneAnswered();
        return true;
    }

    private bool SetLocked(bool locked)
    {
        _locked = locked;
        _changed = true;
        return true;
    }

    private bool Finish()
    {
        if (_phase == QuizPhase.Finished)
        {
            return Refuse(QuizErrors.WrongPhase, "The game has ended.");
        }

        if (_phase == QuizPhase.Question)
        {
            Reveal();
        }

        _phase = QuizPhase.Finished;
        _changed = true;
        Rank();
        var result = new GameResult(
            setup.GameId,
            setup.LibraryId.ToString(),
            setup.QuizId.ToString(),
            setup.Quiz.Title,
            setup.Pin,
            setup.Quiz.Questions.Length,
            [.. _players.OrderBy(player => player.Rank).Select(player => new ResultPlayer(player.Name, player.Score, player.CorrectCount, player.Rank))]);
        _result = JsonSerializer.SerializeToElement(result, QuizJson.Default.GameResult);
        return true;
    }

    private void Countdown(int index)
    {
        _index = index;
        _phase = QuizPhase.Countdown;
        _phaseEnds = _now + options.Countdown;
        _counts = null;
        foreach (var player in _players)
        {
            player.Answered = false;
            player.Choice = null;
            player.LastPoints = null;
            player.LastCorrect = null;
        }

        _changed = true;
    }

    private void OpenQuestion()
    {
        _phase = QuizPhase.Question;
        _openedAt = _now;
        _phaseEnds = _now + TimeSpan.FromSeconds(Current!.Seconds);
        _changed = true;
        CloseIfEveryoneAnswered();
    }

    private void CloseIfEveryoneAnswered()
    {
        var connected = _players.Where(player => player.Member is not null).ToList();
        if (_phase == QuizPhase.Question && connected.Count > 0 && connected.All(player => player.Answered))
        {
            Reveal();
        }
    }

    private void Reveal()
    {
        var question = Current!;
        var limit = TimeSpan.FromSeconds(question.Seconds);
        _counts = new int[question.Choices.Length];
        foreach (var player in _players)
        {
            var correct = player.Choice == question.Correct;
            if (player.Choice is { } choice)
            {
                _counts[choice]++;
            }

            player.LastCorrect = correct;
            player.LastPoints = correct ? Points(player.AnsweredAfter, limit) : 0;
            player.Score += player.LastPoints.Value;
            player.CorrectCount += correct ? 1 : 0;
        }

        Rank();
        _phase = QuizPhase.Reveal;
        _changed = true;
    }

    /// <summary>Highest score first; equal scores share a rank.</summary>
    private void Rank()
    {
        var ordered = _players.OrderByDescending(player => player.Score).ToList();
        for (var i = 0; i < ordered.Count; i++)
        {
            ordered[i].Rank = i > 0 && ordered[i].Score == ordered[i - 1].Score ? ordered[i - 1].Rank : i + 1;
        }

        // Keep the list in rank order, so every client shows it the same way.
        _players.Sort((a, b) => a.Rank != b.Rank ? a.Rank.CompareTo(b.Rank) : string.CompareOrdinal(a.Id, b.Id));
    }

    private bool Refuse(string code, string message)
    {
        _refusal = new GameRefusal(code, message);
        return false;
    }

    private static bool IsRejoinKey(string key) =>
        key.Length is >= 16 and <= 64 && key.All(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_');

    internal sealed class Player(string id, string name, string rejoin)
    {
        public string Id { get; } = id;

        public string Name { get; } = name;

        /// <summary>The hash of the player's rejoin key, as hex.</summary>
        public string Rejoin { get; } = rejoin;

        public string? Member { get; set; }

        public int Score { get; set; }

        public int Rank { get; set; } = 1;

        public int CorrectCount { get; set; }

        public bool Answered { get; set; }

        public int? Choice { get; set; }

        public TimeSpan AnsweredAfter { get; set; }

        public int? LastPoints { get; set; }

        public bool? LastCorrect { get; set; }
    }
}

/// <summary>The quiz's own error codes, sent as the <c>error</c> message's <c>code</c> when an input is refused.</summary>
internal static class QuizErrors
{
    public const string NotHost = "not-host";
    public const string WrongHostKey = "wrong-host-key";
    public const string NotPlaying = "not-playing";
    public const string AlreadyPlaying = "already-playing";
    public const string NameTaken = "name-taken";
    public const string InvalidName = "invalid-nickname";
    public const string Locked = "locked";
    public const string GameFull = "game-full";
    public const string GameOver = "game-over";
    public const string Removed = "removed";
    public const string TooLate = "too-late";
    public const string AlreadyAnswered = "already-answered";
    public const string WrongPhase = "wrong-phase";
}
