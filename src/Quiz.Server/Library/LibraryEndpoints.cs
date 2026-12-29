using System.Security.Cryptography;
using System.Text.Json;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Quiz.Server.Library;

/// <summary>
/// The HTTP API under <c>/v1</c>: a host's library of quizzes, starting games, and the results of
/// finished ones. ek-session has no HTTP API of its own beyond health, so the plumbing (problem
/// details, validation, rate limits, the library key check) is set up here.
/// </summary>
internal static class LibraryEndpoints
{
    public const string KeyHeader = "X-Library-Key";
    public const int MaxQuizzesPerLibrary = 100;
    private const string NewLibraries = "new-libraries";
    private const string Api = "api";

    public static WebApplicationBuilder AddLibrary(this WebApplicationBuilder builder)
    {
        var services = builder.Services;
        services.AddProblemDetails();
        services.AddValidation();
        services.AddOptions<QuizOptions>()
            .BindConfiguration(QuizOptions.SectionName)
            .ValidateDataAnnotations()
            .ValidateOnStart();
        services.AddSingleton<GameDirectory>();
        services.AddSingleton<IRoomGate>(provider => provider.GetRequiredService<GameDirectory>());
        services.AddSingleton<IRoomGameFactory>(provider => provider.GetRequiredService<GameDirectory>());
        services.AddHostedService<GameSweeper>();
        services.AddRateLimiter(limiter =>
        {
            limiter.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            limiter.AddPolicy(Api, context => RateLimitPartition.GetFixedWindowLimiter(
                context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = 300, Window = TimeSpan.FromMinutes(1) }));
            limiter.AddPolicy(NewLibraries, context => RateLimitPartition.GetFixedWindowLimiter(
                context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(10) }));
        });
        return builder;
    }

    public static WebApplication MapLibrary(this WebApplication app)
    {
        app.UseRateLimiter();
        var v1 = app.MapGroup("/v1").RequireRateLimiting(Api);

        v1.MapGet("/config", (IOptions<DemoOptions> demo) => TypedResults.Ok(new ClientConfig(demo.Value.Enabled)));
        v1.MapPost("/libraries", CreateLibraryAsync).RequireRateLimiting(NewLibraries);

        var library = v1.MapGroup("").AddEndpointFilter(RequireLibraryAsync);
        library.MapGet("/quizzes", ListAsync);
        library.MapGet("/quizzes/{id:guid}", GetAsync);
        library.MapPost("/quizzes", CreateAsync);
        library.MapPut("/quizzes/{id:guid}", UpdateAsync);
        library.MapPost("/quizzes/{id:guid}/copy", CopyAsync);
        library.MapDelete("/quizzes/{id:guid}", DeleteAsync);
        library.MapPost("/games", StartGameAsync);
        library.MapGet("/results", ResultsAsync);
        library.MapGet("/results/{gameId}", ResultAsync);
        return app;
    }

    private static async Task<Created<LibraryCreated>> CreateLibraryAsync(
        ServerDbContext db,
        TimeProvider time,
        IOptions<DemoOptions> demo,
        CancellationToken cancellationToken)
    {
        var key = NewSecret();
        var now = time.GetUtcNow();
        var library = new LibraryRecord
        {
            Id = Guid.CreateVersion7(),
            KeyHash = QuizGame.Hash(key),
            CreatedAt = now,
            ExpiresAt = demo.Value.Enabled ? now.AddHours(demo.Value.VisitHours) : null,
        };
        db.Libraries.Add(library);
        if (demo.Value.Enabled)
        {
            DemoSamples.AddTo(db, library.Id, now);
        }

        await db.SaveChangesAsync(cancellationToken);
        return TypedResults.Created("/v1/quizzes", new LibraryCreated(key, library.ExpiresAt));
    }

    private static async Task<Ok<QuizSummary[]>> ListAsync(HttpContext context, ServerDbContext db, CancellationToken cancellationToken)
    {
        var libraryId = LibraryOf(context);
        var quizzes = await db.Quizzes.AsNoTracking()
            .Where(quiz => quiz.LibraryId == libraryId)
            .OrderByDescending(quiz => quiz.UpdatedAt)
            .ToListAsync(cancellationToken);
        return TypedResults.Ok(quizzes.Select(quiz => new QuizSummary(quiz.Id, quiz.Title, quiz.Questions.Length, quiz.UpdatedAt)).ToArray());
    }

    private static async Task<Results<Ok<QuizDetail>, ProblemHttpResult>> GetAsync(Guid id, HttpContext context, ServerDbContext db, CancellationToken cancellationToken)
    {
        var quiz = await FindAsync(db, LibraryOf(context), id, cancellationToken);
        return quiz is null ? NotFound() : TypedResults.Ok(Detail(quiz));
    }

    private static async Task<Results<Created<QuizDetail>, ProblemHttpResult>> CreateAsync(
        QuizRequest request,
        HttpContext context,
        ServerDbContext db,
        TimeProvider time,
        CancellationToken cancellationToken)
    {
        var libraryId = LibraryOf(context);
        if (await db.Quizzes.CountAsync(quiz => quiz.LibraryId == libraryId, cancellationToken) >= MaxQuizzesPerLibrary)
        {
            return TypedResults.Problem($"A library holds {MaxQuizzesPerLibrary} quizzes. Delete one first.", statusCode: StatusCodes.Status409Conflict, title: "Library full");
        }

        var now = time.GetUtcNow();
        var quiz = new QuizRecord
        {
            Id = Guid.CreateVersion7(),
            LibraryId = libraryId,
            Title = request.Title.Trim(),
            Questions = Normalize(request.Questions),
            CreatedAt = now,
            UpdatedAt = now,
        };
        db.Quizzes.Add(quiz);
        await db.SaveChangesAsync(cancellationToken);
        return TypedResults.Created($"/v1/quizzes/{quiz.Id}", Detail(quiz));
    }

    private static async Task<Results<Ok<QuizDetail>, ProblemHttpResult>> UpdateAsync(
        Guid id,
        QuizRequest request,
        HttpContext context,
        ServerDbContext db,
        TimeProvider time,
        CancellationToken cancellationToken)
    {
        var quiz = await db.Quizzes.SingleOrDefaultAsync(q => q.Id == id && q.LibraryId == LibraryOf(context), cancellationToken);
        if (quiz is null)
        {
            return NotFound();
        }

        // A game already running keeps the questions it started with: it has its own copy.
        quiz.Title = request.Title.Trim();
        quiz.Questions = Normalize(request.Questions);
        quiz.UpdatedAt = time.GetUtcNow();
        await db.SaveChangesAsync(cancellationToken);
        return TypedResults.Ok(Detail(quiz));
    }

    private static async Task<Results<Created<QuizDetail>, ProblemHttpResult>> CopyAsync(
        Guid id,
        HttpContext context,
        ServerDbContext db,
        TimeProvider time,
        CancellationToken cancellationToken)
    {
        var libraryId = LibraryOf(context);
        var quiz = await FindAsync(db, libraryId, id, cancellationToken);
        if (quiz is null)
        {
            return NotFound();
        }

        var title = $"{quiz.Title} (copy)";
        var request = new QuizRequest(title.Length > 100 ? title[..100] : title, Detail(quiz).Questions);
        return await CreateAsync(request, context, db, time, cancellationToken);
    }

    private static async Task<Results<NoContent, ProblemHttpResult>> DeleteAsync(Guid id, HttpContext context, ServerDbContext db, CancellationToken cancellationToken)
    {
        var deleted = await db.Quizzes.Where(q => q.Id == id && q.LibraryId == LibraryOf(context)).ExecuteDeleteAsync(cancellationToken);
        return deleted == 0 ? NotFound() : TypedResults.NoContent();
    }

    private static async Task<Results<Created<GameStarted>, ProblemHttpResult>> StartGameAsync(
        GameRequest request,
        HttpContext context,
        ServerDbContext db,
        GameDirectory games,
        CancellationToken cancellationToken)
    {
        var libraryId = LibraryOf(context);
        var quiz = await FindAsync(db, libraryId, request.QuizId!.Value, cancellationToken);
        if (quiz is null)
        {
            return NotFound();
        }

        var hostKey = NewSecret();
        var game = games.Open(libraryId, quiz.Id, new QuizContent(quiz.Title, quiz.Questions), QuizGame.Hash(hostKey));
        return game is null
            ? TypedResults.Problem("Too many games are open. End one, or try again later.", statusCode: StatusCodes.Status409Conflict, title: "Too many games")
            : TypedResults.Created($"/v1/games/{game.Pin}", new GameStarted(game.GameId, game.Pin, hostKey));
    }

    private static async Task<Ok<ResultSummary[]>> ResultsAsync(HttpContext context, ServerDbContext db, CancellationToken cancellationToken)
    {
        var results = await ResultsOf(db, LibraryOf(context))
            .OrderByDescending(result => result.EndedAt)
            .Take(50)
            .ToListAsync(cancellationToken);
        return TypedResults.Ok(results.Select(record =>
        {
            var result = Read(record);
            return new ResultSummary(result.GameId, result.Title, record.EndedAt, result.Players.Length, result.Players.FirstOrDefault()?.Name);
        }).ToArray());
    }

    private static async Task<Results<Ok<ResultDetail>, ProblemHttpResult>> ResultAsync(string gameId, HttpContext context, ServerDbContext db, CancellationToken cancellationToken)
    {
        var record = await ResultsOf(db, LibraryOf(context))
            .Where(result => result.Result.RootElement.GetProperty("gameId").GetString() == gameId)
            .FirstOrDefaultAsync(cancellationToken);
        if (record is null)
        {
            return NotFound();
        }

        var result = Read(record);
        return TypedResults.Ok(new ResultDetail(
            result.GameId,
            result.Title,
            result.Pin,
            record.EndedAt,
            result.Questions,
            [.. result.Players.Select(player => new ResultRow(player.Rank, player.Name, player.Score, player.Correct))]));
    }

    /// <summary>
    /// The template's round_results table has a room name and a JSON document, no owner: the room
    /// name is the PIN, which is reused. So the game writes its library into the document and this
    /// filters on it.
    /// </summary>
    internal static IQueryable<ResultRecord> ResultsOf(ServerDbContext db, Guid libraryId)
    {
        var library = libraryId.ToString();
        return db.RoundResults.AsNoTracking().Where(result => result.Result.RootElement.GetProperty("libraryId").GetString() == library);
    }

    private static GameResult Read(ResultRecord record) =>
        record.Result.RootElement.Deserialize(QuizJson.Default.GameResult)!;

    private static async ValueTask<object?> RequireLibraryAsync(EndpointFilterInvocationContext invocation, EndpointFilterDelegate next)
    {
        var context = invocation.HttpContext;
        var key = context.Request.Headers[KeyHeader].ToString();
        if (key.Length is >= 16 and <= 128)
        {
            var hash = QuizGame.Hash(key);
            var db = context.RequestServices.GetRequiredService<ServerDbContext>();
            var library = await db.Libraries.AsNoTracking()
                .Where(l => l.KeyHash == hash)
                .Select(l => new { l.Id })
                .SingleOrDefaultAsync(context.RequestAborted);
            if (library is not null)
            {
                context.Items[typeof(LibraryRecord)] = library.Id;
                return await next(invocation);
            }
        }

        return TypedResults.Problem($"Send the library's key in {KeyHeader}.", statusCode: StatusCodes.Status401Unauthorized, title: "Unknown library");
    }

    private static Guid LibraryOf(HttpContext context) => (Guid)context.Items[typeof(LibraryRecord)]!;

    private static Task<QuizRecord?> FindAsync(ServerDbContext db, Guid libraryId, Guid id, CancellationToken cancellationToken) =>
        db.Quizzes.AsNoTracking().SingleOrDefaultAsync(quiz => quiz.Id == id && quiz.LibraryId == libraryId, cancellationToken);

    private static QuestionContent[] Normalize(QuestionRequest[] questions) =>
        [.. questions.Select(q => new QuestionContent(q.Text.Trim(), [.. q.Choices.Select(choice => choice.Trim())], q.Correct, q.Seconds))];

    private static QuizDetail Detail(QuizRecord quiz) =>
        new(quiz.Id, quiz.Title, [.. quiz.Questions.Select(q => new QuestionRequest(q.Text, q.Choices, q.Correct, q.Seconds))], quiz.UpdatedAt);

    // Another library's quiz answers 404 exactly like a missing one.
    private static ProblemHttpResult NotFound() =>
        TypedResults.Problem("There is no such quiz or result in this library.", statusCode: StatusCodes.Status404NotFound, title: "Not found");

    private static string NewSecret() => Convert.ToBase64String(RandomNumberGenerator.GetBytes(24)).Replace('+', '-').Replace('/', '_');
}
