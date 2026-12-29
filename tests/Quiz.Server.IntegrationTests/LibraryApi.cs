using System.Net.Http.Json;
using System.Text.Json;

namespace Quiz.Server.IntegrationTests;

/// <summary>A host's side of the HTTP API: a library of their own and its key.</summary>
internal sealed class LibraryApi(HttpClient http, string key)
{
    public HttpClient Http => http;

    public string Key => key;

    public static async Task<LibraryApi> CreateAsync(Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactory<Program> factory)
    {
        var http = factory.CreateClient();
        var created = await http.PostAsync(new Uri("/v1/libraries", UriKind.Relative), null, TestContext.Current.CancellationToken);
        created.EnsureSuccessStatusCode();
        var key = (await created.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken)).GetProperty("key").GetString()!;
        http = factory.CreateClient();
        http.DefaultRequestHeaders.Add("X-Library-Key", key);
        return new LibraryApi(http, key);
    }

    public static object SampleQuiz(string title = "Capitals") => new
    {
        title,
        questions = new[]
        {
            new { text = "Capital of France?", choices = new[] { "Paris", "Lyon" }, correct = 0, seconds = 10 },
            new { text = "Capital of Japan?", choices = new[] { "Osaka", "Kyoto", "Tokyo" }, correct = 2, seconds = 10 },
        },
    };

    public async Task<Guid> CreateQuizAsync(object? quiz = null)
    {
        var response = await http.PostAsJsonAsync("/v1/quizzes", quiz ?? SampleQuiz(), TestContext.Current.CancellationToken);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken)).GetProperty("id").GetGuid();
    }

    public async Task<(string Pin, string HostKey, string GameId)> StartGameAsync(Guid quizId)
    {
        var response = await http.PostAsJsonAsync("/v1/games", new { quizId }, TestContext.Current.CancellationToken);
        response.EnsureSuccessStatusCode();
        var game = await response.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken);
        return (game.GetProperty("pin").GetString()!, game.GetProperty("hostKey").GetString()!, game.GetProperty("gameId").GetString()!);
    }
}
