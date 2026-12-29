using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Quiz.Server.Demo;

/// <summary>
/// Demo-only: each visit (a browser tab) gets a library of its own with the sample quizzes, which
/// is deleted with its results after <c>VisitHours</c>. A real deployment leaves it off.
/// </summary>
internal sealed class DemoOptions
{
    public const string SectionName = "Demo";

    public bool Enabled { get; set; }

    [Range(1, 48)]
    public int VisitHours { get; set; } = 2;
}

internal static class DemoSetup
{
    public static WebApplicationBuilder AddDemo(this WebApplicationBuilder builder)
    {
        builder.Services.AddOptions<DemoOptions>()
            .BindConfiguration(DemoOptions.SectionName)
            .ValidateDataAnnotations()
            .ValidateOnStart();
        builder.Services.AddHostedService<DemoSweeper>();
        return builder;
    }
}

/// <summary>Deletes expired demo libraries, their quizzes, their results and their open games.</summary>
internal sealed partial class DemoSweeper(
    IOptions<DemoOptions> options,
    IDbContextFactory<ServerDbContext> contexts,
    GameDirectory games,
    TimeProvider time,
    ILogger<DemoSweeper> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!options.Value.Enabled)
        {
            return;
        }

        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(5), time);
        try
        {
            do
            {
                try
                {
                    await SweepAsync(stoppingToken);
                }
                catch (Exception exception) when (exception is not OperationCanceledException and not OutOfMemoryException)
                {
                    LogSweepFailed(logger, exception);
                }
            }
            while (await timer.WaitForNextTickAsync(stoppingToken));
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
    }

    internal async Task<int> SweepAsync(CancellationToken cancellationToken)
    {
        var now = time.GetUtcNow();
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);
        var expired = await db.Libraries.Where(library => library.ExpiresAt < now).Select(library => library.Id).Take(500).ToListAsync(cancellationToken);
        if (expired.Count == 0)
        {
            return 0;
        }

        games.RemoveLibraries(expired);
        var names = expired.Select(id => id.ToString()).ToList();
        await db.RoundResults.Where(result => names.Contains(result.Result.RootElement.GetProperty("libraryId").GetString()!)).ExecuteDeleteAsync(cancellationToken);
        // Quizzes go with their library (cascade).
        await db.Libraries.Where(library => expired.Contains(library.Id)).ExecuteDeleteAsync(cancellationToken);
        LogSwept(logger, expired.Count);
        return expired.Count;
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Deleted {Count} expired demo libraries")]
    private static partial void LogSwept(ILogger logger, int count);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Could not delete expired demo libraries")]
    private static partial void LogSweepFailed(ILogger logger, Exception exception);
}
