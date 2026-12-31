using System.Text.Json;
using System.Text.Json.Serialization;

namespace Quiz.Server.Game;

/// <summary>A quiz as a game plays it: checked when it was saved, so the game trusts it.</summary>
internal sealed record QuizContent(string Title, QuestionContent[] Questions);

/// <summary>One multiple-choice question. <c>Correct</c> is the index of the right choice.</summary>
internal sealed record QuestionContent(string Text, string[] Choices, int Correct, int Seconds);

/// <summary>Everything a game needs from the HTTP side, handed over when the host starts it.</summary>
internal sealed record GameSetup(string GameId, string Pin, Guid LibraryId, Guid QuizId, QuizContent Quiz, byte[] HostKeyHash, DateTimeOffset CreatedAt);

/// <summary>
/// A member's input to a quiz room, in <c>input.data</c>. <c>action</c> says which. Players claim a
/// place with <c>play</c> and a rejoin key of their own making, so they can come back to the same
/// place after their session is gone; the host proves it is the host with the key it got from
/// <c>POST /v1/games</c>.
/// </summary>
[JsonPolymorphic(TypeDiscriminatorPropertyName = "action", UnknownDerivedTypeHandling = JsonUnknownDerivedTypeHandling.FailSerialization)]
[JsonDerivedType(typeof(ClaimHost), "host")]
[JsonDerivedType(typeof(Play), "play")]
[JsonDerivedType(typeof(Answer), "answer")]
[JsonDerivedType(typeof(StartGame), "start")]
[JsonDerivedType(typeof(Next), "next")]
[JsonDerivedType(typeof(Kick), "kick")]
[JsonDerivedType(typeof(LockLobby), "lock")]
[JsonDerivedType(typeof(EndGame), "end")]
internal abstract record QuizInput;

internal sealed record ClaimHost(string Key) : QuizInput;

internal sealed record Play(string Name, string Rejoin) : QuizInput;

internal sealed record Answer(int Question, int Choice) : QuizInput;

internal sealed record StartGame : QuizInput;

internal sealed record Next : QuizInput;

internal sealed record Kick(string Player) : QuizInput;

internal sealed record LockLobby(bool Locked) : QuizInput;

internal sealed record EndGame : QuizInput;

/// <summary>Where a game is. Players see the same phase as the projector.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<QuizPhase>))]
internal enum QuizPhase
{
    [JsonStringEnumMemberName("lobby")]
    Lobby,

    [JsonStringEnumMemberName("countdown")]
    Countdown,

    [JsonStringEnumMemberName("question")]
    Question,

    [JsonStringEnumMemberName("reveal")]
    Reveal,

    [JsonStringEnumMemberName("leaderboard")]
    Leaderboard,

    [JsonStringEnumMemberName("finished")]
    Finished,
}

/// <summary>
/// The room's state, the same bytes for everyone in it. It never holds the right answer before the
/// question closes, nor anybody's choice, nor the keys. <c>remainingMs</c> is the time left when
/// the state was made; clients count down from it.
/// </summary>
internal sealed record QuizState(
    QuizPhase Phase,
    string Title,
    int Total,
    int Index,
    bool HostOnline,
    bool Locked,
    int? RemainingMs,
    QuestionView? Question,
    int Answered,
    int? Correct,
    int[]? Counts,
    PlayerView[] Players);

/// <summary>A question as the room sees it. <c>Choices</c> is null during the countdown.</summary>
internal sealed record QuestionView(string Text, string[]? Choices, int Seconds);

/// <summary>
/// A player in the state. <c>Online</c> says whether a connection plays it now. A phone learns which
/// player is its own from a <see cref="QuizDirect"/>, never from the state.
/// </summary>
internal sealed record PlayerView(string Id, string Name, int Score, int Rank, bool Online, bool Answered, int? LastPoints, bool? LastCorrect);

/// <summary>
/// What a quiz sends one member alone, as the <c>data</c> of a <c>direct</c> message. <c>kind</c> says
/// which: <c>you</c> after taking a place, coming back to it or answering (<c>player</c> is null when
/// this member plays no place any more, <c>choice</c> is its answer to question <c>question</c> while
/// that is open), and <c>removed</c> when the host took the member out of the game.
/// </summary>
[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(YouAre), "you")]
[JsonDerivedType(typeof(Removed), "removed")]
internal abstract record QuizDirect;

internal sealed record YouAre(string? Player, int? Question, int? Choice) : QuizDirect;

internal sealed record Removed : QuizDirect;

/// <summary>What is kept when a game ends, in the template's round_results table.</summary>
internal sealed record GameResult(string GameId, string LibraryId, string QuizId, string Title, string Pin, int Questions, ResultPlayer[] Players);

internal sealed record ResultPlayer(string Name, int Score, int Correct, int Rank);

[JsonSourceGenerationOptions(
    JsonSerializerDefaults.Web,
    UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
    RespectRequiredConstructorParameters = true,
    AllowOutOfOrderMetadataProperties = true,
    DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull)]
[JsonSerializable(typeof(QuizInput))]
[JsonSerializable(typeof(QuizState))]
[JsonSerializable(typeof(QuizDirect))]
[JsonSerializable(typeof(GameResult))]
[JsonSerializable(typeof(QuestionContent[]))]
internal sealed partial class QuizJson : JsonSerializerContext;
