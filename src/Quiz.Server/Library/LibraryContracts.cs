using System.ComponentModel.DataAnnotations;

namespace Quiz.Server.Library;

// Request and response shapes of the HTTP API. Request types are public: .NET's built-in
// validation skips internal ones without a word.

/// <summary>A quiz as the host writes it. Only these fields can be set.</summary>
public sealed record QuizRequest(
    [Required, StringLength(100, MinimumLength = 1)] string Title,
    [Required, MinLength(1), MaxLength(50)] QuestionRequest[] Questions) : IValidatableObject
{
    // .NET's validation does not reach into the records of an array, so the questions check themselves here.
    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (string.IsNullOrWhiteSpace(Title))
        {
            yield return new ValidationResult("A quiz needs a title.", [nameof(Title)]);
        }

        for (var i = 0; i < (Questions?.Length ?? 0); i++)
        {
            foreach (var error in Questions![i]?.Check() ?? [new ValidationResult("A question is missing.")])
            {
                yield return new ValidationResult(error.ErrorMessage, [.. error.MemberNames.Select(member => $"Questions[{i}].{member}")]);
            }
        }
    }
}

/// <summary>One question: 2 to 4 choices, the index of the right one, and its time limit in seconds.</summary>
public sealed record QuestionRequest(string Text, string[] Choices, int Correct, int Seconds)
{
    public const int MaxTextLength = 200;
    public const int MaxChoiceLength = 80;

    internal IEnumerable<ValidationResult> Check()
    {
        if (string.IsNullOrWhiteSpace(Text) || Text.Trim().Length > MaxTextLength)
        {
            yield return new ValidationResult($"A question is 1 to {MaxTextLength} characters.", [nameof(Text)]);
        }

        if (Seconds is < 5 or > 120)
        {
            yield return new ValidationResult("A question lasts 5 to 120 seconds.", [nameof(Seconds)]);
        }

        if (Choices is null || Choices.Length is < 2 or > 4)
        {
            yield return new ValidationResult("A question has 2 to 4 choices.", [nameof(Choices)]);
            yield break;
        }

        if (Choices.Any(choice => string.IsNullOrWhiteSpace(choice) || choice.Trim().Length > MaxChoiceLength))
        {
            yield return new ValidationResult($"Every choice is 1 to {MaxChoiceLength} characters.", [nameof(Choices)]);
        }

        if (Correct < 0 || Correct >= Choices.Length)
        {
            yield return new ValidationResult("The right answer must be one of the choices.", [nameof(Correct)]);
        }
    }
}

/// <summary>Starts a game of one of the library's quizzes.</summary>
public sealed record GameRequest([Required] Guid? QuizId);

public sealed record LibraryCreated(string Key, DateTimeOffset? ExpiresAt);

public sealed record QuizSummary(Guid Id, string Title, int Questions, DateTimeOffset UpdatedAt);

public sealed record QuizDetail(Guid Id, string Title, QuestionRequest[] Questions, DateTimeOffset UpdatedAt);

/// <summary>A started game: players join with the PIN; only the host's screen gets <c>HostKey</c>.</summary>
public sealed record GameStarted(string GameId, string Pin, string HostKey);

public sealed record ResultSummary(string GameId, string Title, DateTimeOffset EndedAt, int Players, string? Winner);

public sealed record ResultDetail(string GameId, string Title, string Pin, DateTimeOffset EndedAt, int Questions, ResultRow[] Players);

public sealed record ResultRow(int Rank, string Name, int Score, int Correct);

/// <summary>What the web app needs to know about this server before anything else.</summary>
public sealed record ClientConfig(bool Demo);
