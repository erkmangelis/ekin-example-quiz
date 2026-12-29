using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Quiz.Server.IntegrationTests;

public sealed class LibraryTests(ServerFactory factory)
{
    [Fact]
    public async Task A_host_writes_edits_copies_and_deletes_quizzes()
    {
        var host = await LibraryApi.CreateAsync(factory);
        var id = await host.CreateQuizAsync();

        var edited = await host.Http.PutAsJsonAsync($"/v1/quizzes/{id}", LibraryApi.SampleQuiz("Capitals, harder"), TestContext.Current.CancellationToken);
        Assert.Equal(HttpStatusCode.OK, edited.StatusCode);
        var copy = await host.Http.PostAsync(new Uri($"/v1/quizzes/{id}/copy", UriKind.Relative), null, TestContext.Current.CancellationToken);
        Assert.Equal(HttpStatusCode.Created, copy.StatusCode);

        var list = await host.Http.GetFromJsonAsync<JsonElement>("/v1/quizzes", TestContext.Current.CancellationToken);
        Assert.Equal(["Capitals, harder (copy)", "Capitals, harder"], list.EnumerateArray().Select(q => q.GetProperty("title").GetString()));
        Assert.Equal(2, list[0].GetProperty("questions").GetInt32());

        var detail = await host.Http.GetFromJsonAsync<JsonElement>($"/v1/quizzes/{id}", TestContext.Current.CancellationToken);
        Assert.Equal(2, detail.GetProperty("questions")[1].GetProperty("correct").GetInt32());

        Assert.Equal(HttpStatusCode.NoContent, (await host.Http.DeleteAsync(new Uri($"/v1/quizzes/{id}", UriKind.Relative), TestContext.Current.CancellationToken)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await host.Http.GetAsync(new Uri($"/v1/quizzes/{id}", UriKind.Relative), TestContext.Current.CancellationToken)).StatusCode);
    }

    [Fact]
    public async Task One_library_cannot_read_change_or_start_another_ones_quizzes()
    {
        var owner = await LibraryApi.CreateAsync(factory);
        var other = await LibraryApi.CreateAsync(factory);
        var id = await owner.CreateQuizAsync();
        var ct = TestContext.Current.CancellationToken;

        Assert.Equal(HttpStatusCode.NotFound, (await other.Http.GetAsync(new Uri($"/v1/quizzes/{id}", UriKind.Relative), ct)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.Http.PutAsJsonAsync($"/v1/quizzes/{id}", LibraryApi.SampleQuiz("Mine now"), ct)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.Http.PostAsync(new Uri($"/v1/quizzes/{id}/copy", UriKind.Relative), null, ct)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.Http.DeleteAsync(new Uri($"/v1/quizzes/{id}", UriKind.Relative), ct)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.Http.PostAsJsonAsync("/v1/games", new { quizId = id }, ct)).StatusCode);
        Assert.Empty((await other.Http.GetFromJsonAsync<JsonElement>("/v1/quizzes", ct)).EnumerateArray());

        var still = await owner.Http.GetFromJsonAsync<JsonElement>($"/v1/quizzes/{id}", ct);
        Assert.Equal("Capitals", still.GetProperty("title").GetString());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("not-a-real-library-key")]
    public async Task Without_a_known_key_the_library_answers_401(string? key)
    {
        var http = factory.CreateClient();
        if (key is not null)
        {
            http.DefaultRequestHeaders.Add("X-Library-Key", key);
        }

        var response = await http.GetAsync(new Uri("/v1/quizzes", UriKind.Relative), TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Quizzes_are_validated()
    {
        var host = await LibraryApi.CreateAsync(factory);
        var ct = TestContext.Current.CancellationToken;
        object[] bad =
        [
            new { title = "", questions = new[] { new { text = "Q?", choices = new[] { "a", "b" }, correct = 0, seconds = 10 } } },
            new { title = "No questions", questions = Array.Empty<object>() },
            new { title = "One choice", questions = new[] { new { text = "Q?", choices = new[] { "a" }, correct = 0, seconds = 10 } } },
            new { title = "Wrong answer", questions = new[] { new { text = "Q?", choices = new[] { "a", "b" }, correct = 3, seconds = 10 } } },
            new { title = "Blank choice", questions = new[] { new { text = "Q?", choices = new[] { "a", " " }, correct = 0, seconds = 10 } } },
            new { title = "Too quick", questions = new[] { new { text = "Q?", choices = new[] { "a", "b" }, correct = 0, seconds = 1 } } },
        ];

        foreach (var quiz in bad)
        {
            var response = await host.Http.PostAsJsonAsync("/v1/quizzes", quiz, ct);
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        }
    }

    [Fact]
    public async Task Unknown_api_paths_answer_404_not_the_page()
    {
        var http = factory.CreateClient();

        Assert.Equal(HttpStatusCode.NotFound, (await http.GetAsync(new Uri("/v1/nothing", UriKind.Relative), TestContext.Current.CancellationToken)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await http.GetAsync(new Uri("/v2/quizzes", UriKind.Relative), TestContext.Current.CancellationToken)).StatusCode);
    }

    [Fact]
    public void Unknown_server_paths_are_never_the_page()
    {
        Assert.True(WebApp.IsServerPath("/v1/x"));
        Assert.True(WebApp.IsServerPath("/v2"));
        Assert.True(WebApp.IsServerPath("/ws"));
        Assert.False(WebApp.IsServerPath("/play"));
        Assert.False(WebApp.IsServerPath("/host/game/123456"));
        Assert.False(WebApp.IsServerPath("/video"));
    }
}
