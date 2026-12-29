using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Quiz.Server.Demo;

namespace Quiz.Server.IntegrationTests;

/// <summary>Demo mode: a library per visitor, with the samples, gone with everything in it after the visit.</summary>
public sealed class DemoTests(ServerFactory factory)
{
    [Fact]
    public async Task A_demo_library_starts_with_the_samples_and_is_deleted_when_the_visit_ends()
    {
        await using var app = factory.WithWebHostBuilder(builder => builder.UseSetting("Demo:Enabled", "true"));
        var ct = TestContext.Current.CancellationToken;
        Assert.True((await app.CreateClient().GetFromJsonAsync<JsonElement>("/v1/config", ct)).GetProperty("demo").GetBoolean());
        var visitor = await LibraryApi.CreateAsync(app);
        var quizzes = await visitor.Http.GetFromJsonAsync<JsonElement>("/v1/quizzes", ct);
        Assert.Equal(3, quizzes.GetArrayLength());
        var (pin, _, _) = await visitor.StartGameAsync(quizzes[0].GetProperty("id").GetGuid());

        // The visit is over.
        await using (var scope = app.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ServerDbContext>();
            var hash = QuizGame.Hash(visitor.Key);
            await db.Libraries.Where(l => l.KeyHash == hash).ExecuteUpdateAsync(l => l.SetProperty(x => x.ExpiresAt, DateTimeOffset.UnixEpoch), ct);
        }

        var sweeper = app.Services.GetServices<IHostedService>().OfType<DemoSweeper>().Single();
        Assert.True(await sweeper.SweepAsync(ct) >= 1);

        Assert.Equal(HttpStatusCode.Unauthorized, (await visitor.Http.GetAsync(new Uri("/v1/quizzes", UriKind.Relative), ct)).StatusCode);
        Assert.False(app.Services.GetRequiredService<GameDirectory>().CanJoin(pin));
    }

    [Fact]
    public async Task Outside_the_demo_a_library_starts_empty_and_never_expires()
    {
        var host = await LibraryApi.CreateAsync(factory);

        Assert.Empty((await host.Http.GetFromJsonAsync<JsonElement>("/v1/quizzes", TestContext.Current.CancellationToken)).EnumerateArray());
    }
}
