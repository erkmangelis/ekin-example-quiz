using System.Text.Json;

namespace Quiz.Server.UnitTests;

/// <summary>Whole games played in a few lines: the game has no clock, so the test is the clock.</summary>
public sealed class QuizGameTests
{
    private const string HostKey = "host-key-0123456789";
    private static readonly RoomMember _host = new("s_host", "Host");
    private static readonly RoomMember _ana = new("s_ana", "Ana");
    private static readonly RoomMember _bo = new("s_bo", "Bo");

    [Fact]
    public void A_game_runs_from_lobby_to_podium_and_reports_its_result()
    {
        var game = NewGame(out _);
        Host(game);
        Play(game, _ana, "Ana", "ana-rejoin-key-0001");
        Play(game, _bo, "Bo", "bo-rejoin-key-00001");

        Assert.True(Send(game, _host, new { action = "start" }));
        Assert.Equal("countdown", Phase(game.Tick(TimeSpan.Zero)));
        Tick(game, 3);
        Assert.Equal(QuizPhase.Question, game.Phase);

        // Ana answers right at once, Bo wrong: everyone answered, so the question closes.
        Assert.True(Send(game, _ana, new { action = "answer", question = 0, choice = 1 }));
        Assert.True(Send(game, _bo, new { action = "answer", question = 0, choice = 0 }));
        Assert.Equal(QuizPhase.Reveal, game.Phase);
        var reveal = game.Tick(TimeSpan.FromMilliseconds(100))!.Value;
        Assert.Equal(1, reveal.GetProperty("correct").GetInt32());
        Assert.Equal([1, 1], reveal.GetProperty("counts").EnumerateArray().Select(c => c.GetInt32()));
        Assert.Equal(1000, game.Players.Single(p => p.Name == "Ana").Score);
        Assert.Equal(0, game.Players.Single(p => p.Name == "Bo").Score);

        Assert.True(Send(game, _host, new { action = "next" }));
        Assert.Equal(QuizPhase.Leaderboard, game.Phase);
        Assert.True(Send(game, _host, new { action = "next" }));
        Tick(game, 3);

        // Nobody answers the second question: it closes when its time runs out.
        Tick(game, 10);
        Assert.Equal(QuizPhase.Reveal, game.Phase);
        Assert.True(Send(game, _host, new { action = "next" }));
        Assert.True(Send(game, _host, new { action = "next" }));
        Assert.Equal(QuizPhase.Finished, game.Phase);

        var result = game.TakeResult()!.Value;
        Assert.Equal("Ana", result.GetProperty("players")[0].GetProperty("name").GetString());
        Assert.Equal(1, result.GetProperty("players")[0].GetProperty("correct").GetInt32());
        Assert.Null(game.TakeResult());
    }

    [Fact]
    public void The_right_answer_never_reaches_anyone_before_the_question_closes()
    {
        var game = NewGame(out _);
        Host(game);
        Play(game, _ana, "Ana", "ana-rejoin-key-0001");
        Play(game, _bo, "Bo", "bo-rejoin-key-00001");
        Send(game, _host, new { action = "start" });

        var countdown = game.Tick(TimeSpan.Zero)!.Value;
        Assert.False(countdown.GetProperty("question").TryGetProperty("choices", out _));
        Tick(game, 3);
        Send(game, _ana, new { action = "answer", question = 0, choice = 1 });
        var open = game.Tick(TimeSpan.FromSeconds(1))!.Value;

        Assert.False(open.TryGetProperty("correct", out _));
        Assert.False(open.TryGetProperty("counts", out _));
        Assert.Equal(1, open.GetProperty("answered").GetInt32());
        Assert.DoesNotContain("lastCorrect", open.GetRawText(), StringComparison.Ordinal);
        Assert.DoesNotContain(_ana.Id, open.GetRawText(), StringComparison.Ordinal);
    }

    [Fact]
    public void Each_phone_alone_hears_which_player_it_is_and_what_it_chose()
    {
        var game = NewGame(out _);
        Host(game);
        Play(game, _ana, "Ana", "ana-rejoin-key-0001");
        var joined = Assert.Single(game.TakeDirectMessages());
        Assert.Equal(_ana.Id, joined.MemberId);
        Assert.Equal("you", joined.Data.GetProperty("kind").GetString());
        Assert.Equal(game.Players.Single().Id, joined.Data.GetProperty("player").GetString());
        Play(game, _bo, "Bo", "bo-rejoin-key-00001");
        Assert.Equal(_bo.Id, Assert.Single(game.TakeDirectMessages()).MemberId);

        Send(game, _host, new { action = "start" });
        Tick(game, 3);
        Assert.True(Send(game, _ana, new { action = "answer", question = 0, choice = 0 }));

        var answered = Assert.Single(game.TakeDirectMessages());
        Assert.Equal(_ana.Id, answered.MemberId);
        Assert.Equal(0, answered.Data.GetProperty("question").GetInt32());
        Assert.Equal(0, answered.Data.GetProperty("choice").GetInt32());
        Assert.Empty(game.TakeDirectMessages());
    }

    [Fact]
    public void A_removed_player_is_told_and_a_phone_that_lost_its_place_learns_it()
    {
        var game = NewGame(out _);
        Host(game);
        Play(game, _ana, "Ana", "ana-rejoin-key-0001");
        Play(game, _bo, "Bo", "bo-rejoin-key-00001");
        game.TakeDirectMessages();

        // Bo's key on another phone takes Bo's place; the first phone hears it plays nobody now.
        var other = new RoomMember("s_bo2", "Bo");
        Play(game, other, "Bo", "bo-rejoin-key-00001");
        var moved = game.TakeDirectMessages();
        Assert.Contains(moved, m => m.MemberId == _bo.Id && m.Data.GetProperty("kind").GetString() == "you" && !m.Data.TryGetProperty("player", out _));
        Assert.Contains(moved, m => m.MemberId == other.Id && m.Data.TryGetProperty("player", out _));

        var ana = game.Players.Single(p => p.Name == "Ana");
        Send(game, _host, new { action = "kick", player = ana.Id });
        var removed = Assert.Single(game.TakeDirectMessages());
        Assert.Equal(_ana.Id, removed.MemberId);
        Assert.Equal("removed", removed.Data.GetProperty("kind").GetString());
    }

    [Fact]
    public void Points_fall_from_1000_to_500_over_the_time_limit()
    {
        var limit = TimeSpan.FromSeconds(20);
        Assert.Equal(1000, QuizGame.Points(TimeSpan.Zero, limit));
        Assert.Equal(750, QuizGame.Points(TimeSpan.FromSeconds(10), limit));
        Assert.Equal(500, QuizGame.Points(limit, limit));
        Assert.Equal(500, QuizGame.Points(TimeSpan.FromSeconds(30), limit));
    }

    [Fact]
    public void Answer_time_is_the_servers_not_the_phones()
    {
        var game = NewGame(out _);
        Host(game);
        Play(game, _ana, "Ana", "ana-rejoin-key-0001");
        Send(game, _host, new { action = "start" });
        Tick(game, 3);

        Tick(game, 5);
        Send(game, _ana, new { action = "answer", question = 0, choice = 1 });

        // Five of ten seconds gone: three quarters of the points.
        Assert.Equal(750, game.Players.Single().Score);
    }

    [Fact]
    public void A_player_who_comes_back_with_the_same_key_keeps_the_name_and_score()
    {
        var game = NewGame(out _);
        Host(game);
        Play(game, _ana, "Ana", "ana-rejoin-key-0001");
        Send(game, _host, new { action = "start" });
        Tick(game, 3);
        Send(game, _ana, new { action = "answer", question = 0, choice = 1 });

        game.Leave(_ana);
        var later = new RoomMember("s_ana2", "Guest");
        Assert.True(Send(game, later, new { action = "play", name = "Someone else", rejoin = "ana-rejoin-key-0001" }));

        var player = Assert.Single(game.Players);
        Assert.Equal("Ana", player.Name);
        Assert.Equal(1000, player.Score);
        Assert.Equal("s_ana2", player.Member);
    }

    [Fact]
    public void Nicknames_are_unique_in_a_game_whatever_the_case()
    {
        var game = NewGame(out _);
        Play(game, _ana, "Ana", "ana-rejoin-key-0001");

        Assert.False(Send(game, _bo, new { action = "play", name = " ANA ", rejoin = "bo-rejoin-key-00001" }));
        Assert.Equal(QuizErrors.NameTaken, game.TakeRefusal()!.Code);
        Assert.False(Send(game, _bo, new { action = "play", name = new string('x', 21), rejoin = "bo-rejoin-key-00001" }));
        Assert.Equal(QuizErrors.InvalidName, game.TakeRefusal()!.Code);
    }

    [Fact]
    public void Only_the_host_with_the_right_key_runs_the_game()
    {
        var game = NewGame(out _);
        Play(game, _ana, "Ana", "ana-rejoin-key-0001");

        Assert.False(Send(game, _ana, new { action = "start" }));
        Assert.Equal(QuizErrors.NotHost, game.TakeRefusal()!.Code);
        Assert.False(Send(game, _bo, new { action = "host", key = "not-the-key-000000" }));
        Assert.Equal(QuizErrors.WrongHostKey, game.TakeRefusal()!.Code);
        Assert.False(Send(game, _ana, new { action = "host", key = HostKey }));
        Assert.Equal(QuizErrors.NotHost, game.TakeRefusal()!.Code);

        Host(game);
        Assert.True(Send(game, _host, new { action = "start" }));
    }

    [Fact]
    public void A_removed_player_cannot_come_back_and_a_locked_game_takes_nobody_new()
    {
        var game = NewGame(out _);
        Host(game);
        Play(game, _ana, "Ana", "ana-rejoin-key-0001");
        var ana = game.Players.Single().Id;

        Assert.True(Send(game, _host, new { action = "kick", player = ana }));
        Assert.Empty(game.Players);
        Assert.False(Send(game, _ana, new { action = "play", name = "Ana2", rejoin = "another-key-000001" }));
        Assert.Equal(QuizErrors.Removed, game.TakeRefusal()!.Code);
        Assert.False(Send(game, new RoomMember("s_new", "x"), new { action = "play", name = "Ana", rejoin = "ana-rejoin-key-0001" }));
        Assert.Equal(QuizErrors.Removed, game.TakeRefusal()!.Code);

        Assert.True(Send(game, _host, new { action = "lock", locked = true }));
        Assert.False(Send(game, _bo, new { action = "play", name = "Bo", rejoin = "bo-rejoin-key-00001" }));
        Assert.Equal(QuizErrors.Locked, game.TakeRefusal()!.Code);
    }

    [Fact]
    public void Answers_are_checked()
    {
        var game = NewGame(out _);
        Host(game);
        Play(game, _ana, "Ana", "ana-rejoin-key-0001");
        Play(game, _bo, "Bo", "bo-rejoin-key-00001");

        Assert.False(Send(game, _ana, new { action = "answer", question = 0, choice = 1 }));
        Assert.Equal(QuizErrors.TooLate, game.TakeRefusal()!.Code);

        Send(game, _host, new { action = "start" });
        Tick(game, 3);
        Assert.False(Send(game, _ana, new { action = "answer", question = 0, choice = 7 }));
        Assert.False(Send(game, _ana, new { action = "answer", question = 1, choice = 0 }));
        Assert.False(Send(game, new RoomMember("s_watch", "x"), new { action = "answer", question = 0, choice = 0 }));
        Assert.Equal(QuizErrors.NotPlaying, game.TakeRefusal()!.Code);
        Assert.True(Send(game, _ana, new { action = "answer", question = 0, choice = 0 }));
        Assert.False(Send(game, _ana, new { action = "answer", question = 0, choice = 1 }));
        Assert.Equal(QuizErrors.AlreadyAnswered, game.TakeRefusal()!.Code);
        Assert.False(Send(game, _ana, new { action = "answer", question = 0, choice = 1, extra = true }));
        Assert.Equal(ErrorCodes.BadInput, game.TakeRefusal()!.Code);
    }

    [Fact]
    public void A_question_closes_early_when_everyone_still_here_has_answered()
    {
        var game = NewGame(out _);
        Host(game);
        Play(game, _ana, "Ana", "ana-rejoin-key-0001");
        Play(game, _bo, "Bo", "bo-rejoin-key-00001");
        Send(game, _host, new { action = "start" });
        Tick(game, 3);

        Send(game, _ana, new { action = "answer", question = 0, choice = 1 });
        Assert.Equal(QuizPhase.Question, game.Phase);
        game.Leave(_bo);
        Assert.Equal(QuizPhase.Reveal, game.Phase);
    }

    [Fact]
    public void Equal_scores_share_a_rank()
    {
        var game = NewGame(out _);
        Host(game);
        Play(game, _ana, "Ana", "ana-rejoin-key-0001");
        Play(game, _bo, "Bo", "bo-rejoin-key-00001");

        Assert.All(game.Players, player => Assert.Equal(1, player.Rank));
    }

    private static QuizGame NewGame(out GameSetup setup)
    {
        var quiz = new QuizContent("Test quiz", [
            new QuestionContent("One?", ["a", "b"], 1, 10),
            new QuestionContent("Two?", ["a", "b", "c"], 2, 10),
        ]);
        setup = new GameSetup("g1", "123456", Guid.NewGuid(), Guid.NewGuid(), quiz, QuizGame.Hash(HostKey), DateTimeOffset.UnixEpoch);
        var game = new QuizGame(setup, new QuizOptions { CountdownSeconds = 3, MaxPlayers = 10 });
        game.Join(_host);
        game.Join(_ana);
        game.Join(_bo);
        return game;
    }

    private static void Host(QuizGame game) => Assert.True(Send(game, _host, new { action = "host", key = HostKey }));

    private static void Play(QuizGame game, RoomMember member, string name, string rejoin) =>
        Assert.True(Send(game, member, new { action = "play", name, rejoin }));

    private static bool Send(QuizGame game, RoomMember member, object input) =>
        game.Input(member, JsonSerializer.SerializeToElement(input, JsonSerializerOptions.Web));

    private static void Tick(QuizGame game, int seconds)
    {
        for (var i = 0; i < seconds * 10; i++)
        {
            game.Tick(TimeSpan.FromMilliseconds(100));
        }
    }

    private static string? Phase(JsonElement? state) => state?.GetProperty("phase").GetString();
}
