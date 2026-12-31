using System.Net.Http.Json;
using System.Net.WebSockets;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Quiz.Server.IntegrationTests;

/// <summary>Games played over real WebSockets, the way the host's screen and players' phones do.</summary>
public sealed class GameTests(ServerFactory factory)
{
    [Fact]
    public async Task A_whole_game_from_the_lobby_to_stored_results()
    {
        var library = await LibraryApi.CreateAsync(factory);
        var (pin, hostKey, gameId) = await library.StartGameAsync(await library.CreateQuizAsync());
        await using var host = await JoinAsync(pin, "Host");
        await host.SendAsync(Input(pin, new { action = "host", key = hostKey }));
        await using var ana = await PlayAsync(pin, "Ana", "ana-rejoin-key-0001");
        await using var bo = await PlayAsync(pin, "Bo", "bo-rejoin-key-00001");
        var lobby = await StateAsync(host, "lobby", state => state.GetProperty("players").GetArrayLength() == 2);
        Assert.True(lobby.GetProperty("hostOnline").GetBoolean());

        await host.SendAsync(Input(pin, new { action = "start" }));
        await StateAsync(ana, "question");
        await ana.SendAsync(Input(pin, new { action = "answer", question = 0, choice = 0 }));
        await bo.SendAsync(Input(pin, new { action = "answer", question = 0, choice = 1 }));
        var reveal = await StateAsync(bo, "reveal");
        Assert.Equal(0, reveal.GetProperty("correct").GetInt32());
        var first = reveal.GetProperty("players")[0];
        Assert.Equal("Ana", first.GetProperty("name").GetString());
        Assert.True(first.GetProperty("lastCorrect").GetBoolean());
        Assert.InRange(first.GetProperty("score").GetInt32(), 900, 1000);

        await host.SendAsync(Input(pin, new { action = "next" }));
        await host.SendAsync(Input(pin, new { action = "next" }));
        await StateAsync(ana, "question", state => state.GetProperty("index").GetInt32() == 1);
        await ana.SendAsync(Input(pin, new { action = "answer", question = 1, choice = 2 }));
        await bo.SendAsync(Input(pin, new { action = "answer", question = 1, choice = 2 }));
        await StateAsync(host, "reveal", state => state.GetProperty("index").GetInt32() == 1);
        await host.SendAsync(Input(pin, new { action = "next" }));
        await host.SendAsync(Input(pin, new { action = "next" }));
        await StateAsync(ana, "finished");

        var results = await EventuallyAsync(() => library.Http.GetFromJsonAsync<JsonElement>("/v1/results", TestContext.Current.CancellationToken), r => r.GetArrayLength() > 0);
        Assert.Equal(gameId, results[0].GetProperty("gameId").GetString());
        Assert.Equal("Ana", results[0].GetProperty("winner").GetString());
        var detail = await library.Http.GetFromJsonAsync<JsonElement>($"/v1/results/{gameId}", TestContext.Current.CancellationToken);
        Assert.Equal(2, detail.GetProperty("players")[0].GetProperty("correct").GetInt32());

        // Another library sees none of it.
        var other = await LibraryApi.CreateAsync(factory);
        Assert.Empty((await other.Http.GetFromJsonAsync<JsonElement>("/v1/results", TestContext.Current.CancellationToken)).EnumerateArray());
        Assert.Equal(System.Net.HttpStatusCode.NotFound, (await other.Http.GetAsync(new Uri($"/v1/results/{gameId}", UriKind.Relative), TestContext.Current.CancellationToken)).StatusCode);
    }

    [Fact]
    public async Task A_PIN_nobody_started_cannot_be_joined()
    {
        await using var client = await factory.ConnectAsync("Eve");
        await client.ReceiveAsync("welcome");

        await client.SendAsync(new { type = "join", room = "999999", id = 3 });

        var error = await client.ReceiveAsync("error");
        Assert.Equal("no-such-room", error.GetProperty("code").GetString());
        Assert.Equal(3, error.GetProperty("replyTo").GetInt32());
    }

    [Fact]
    public async Task A_running_game_that_ended_takes_nobody_new()
    {
        var library = await LibraryApi.CreateAsync(factory);
        var (pin, _, _) = await library.StartGameAsync(await library.CreateQuizAsync());
        await using var ana = await PlayAsync(pin, "Ana", "ana-rejoin-key-0001");

        // The room keeps running for Ana, but the game is gone from the directory (expired, or its library deleted).
        Guid libraryId;
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var hash = QuizGame.Hash(library.Key);
            libraryId = await scope.ServiceProvider.GetRequiredService<ServerDbContext>().Libraries
                .Where(l => l.KeyHash == hash).Select(l => l.Id).SingleAsync(TestContext.Current.CancellationToken);
        }

        factory.Services.GetRequiredService<GameDirectory>().RemoveLibraries([libraryId]);

        await using var eve = await factory.ConnectAsync("Eve");
        await eve.ReceiveAsync("welcome");
        await eve.SendAsync(new { type = "join", room = pin, id = 4 });
        Assert.Equal("join-refused", (await eve.ReceiveAsync("error")).GetProperty("code").GetString());
    }

    [Fact]
    public async Task Refusals_say_why()
    {
        var library = await LibraryApi.CreateAsync(factory);
        var (pin, _, _) = await library.StartGameAsync(await library.CreateQuizAsync());
        await using var ana = await PlayAsync(pin, "Ana", "ana-rejoin-key-0001");
        await using var bo = await JoinAsync(pin, "Bo");

        await bo.SendAsync(new { type = "input", room = pin, id = 5, data = new { action = "play", name = "ana", rejoin = "bo-rejoin-key-00001" } });
        var taken = await bo.ReceiveAsync("error");
        Assert.Equal("name-taken", taken.GetProperty("code").GetString());
        Assert.Equal(5, taken.GetProperty("replyTo").GetInt32());

        await bo.SendAsync(new { type = "input", room = pin, id = 6, data = new { action = "start" } });
        Assert.Equal("not-host", (await bo.ReceiveAsync("error")).GetProperty("code").GetString());
    }

    [Fact]
    public async Task A_player_whose_session_ended_comes_back_to_the_same_place()
    {
        var library = await LibraryApi.CreateAsync(factory);
        var (pin, hostKey, _) = await library.StartGameAsync(await library.CreateQuizAsync());
        await using var host = await JoinAsync(pin, "Host");
        await host.SendAsync(Input(pin, new { action = "host", key = hostKey }));
        var ana = await PlayAsync(pin, "Ana", "ana-rejoin-key-0001");
        await host.SendAsync(Input(pin, new { action = "start" }));
        await StateAsync(ana, "question");
        await ana.SendAsync(Input(pin, new { action = "answer", question = 0, choice = 0 }));
        await StateAsync(ana, "reveal");

        // A normal close ends the session at once: no resume token helps now, only the rejoin key.
        await ana.Socket.CloseAsync(WebSocketCloseStatus.NormalClosure, "bye", TestContext.Current.CancellationToken);
        await ana.DisposeAsync();
        await StateAsync(host, "reveal", state => !state.GetProperty("players")[0].GetProperty("online").GetBoolean());

        await using var again = await JoinAsync(pin, "Phone");
        await again.SendAsync(Input(pin, new { action = "play", name = "Whatever", rejoin = "ana-rejoin-key-0001" }));
        var you = await again.ReceiveAsync("direct");
        var state = await StateAsync(again, "reveal", s => s.GetProperty("players")[0].GetProperty("online").GetBoolean());
        var player = state.GetProperty("players")[0];
        Assert.Equal(player.GetProperty("id").GetString(), you.GetProperty("data").GetProperty("player").GetString());
        Assert.DoesNotContain(again.SessionId!, state.GetRawText(), StringComparison.Ordinal);
        Assert.Equal("Ana", player.GetProperty("name").GetString());
        Assert.True(player.GetProperty("score").GetInt32() > 0);
    }

    [Fact]
    public async Task Chat_is_off_in_the_quiz()
    {
        await using var app = factory.WithWebHostBuilder(builder => builder.UseSetting("Rooms:AllowChat", "false"));
        var library = await LibraryApi.CreateAsync(app);
        var (pin, _, _) = await library.StartGameAsync(await library.CreateQuizAsync());
        await using var client = await ServerFactory.ConnectAsync(app, "Ana");
        await client.ReceiveAsync("welcome");
        await client.SendAsync(new { type = "join", room = pin });
        await client.ReceiveAsync("joined");

        await client.SendAsync(new { type = "chat", room = pin, text = "on the projector" });

        Assert.Equal("chat-off", (await client.ReceiveAsync("error")).GetProperty("code").GetString());
    }

    [Fact]
    public async Task A_removed_phone_alone_is_told_and_nobody_hears_of_joins()
    {
        // As in appsettings.json: the state lists the players, so joins and leaves send nothing.
        await using var app = factory.WithWebHostBuilder(builder => builder.UseSetting("Rooms:AnnounceMembers", "false"));
        var library = await LibraryApi.CreateAsync(app);
        var (pin, hostKey, _) = await library.StartGameAsync(await library.CreateQuizAsync());
        await using var host = await ServerFactory.ConnectAsync(app, "Host");
        await host.ReceiveAsync("welcome");
        await host.SendAsync(new { type = "join", room = pin });
        await host.ReceiveAsync("joined");
        await host.SendAsync(Input(pin, new { action = "host", key = hostKey }));
        await using var ana = await ServerFactory.ConnectAsync(app, "Ana");
        await ana.ReceiveAsync("welcome");
        await ana.SendAsync(new { type = "join", room = pin });
        await ana.ReceiveAsync("joined");
        await ana.SendAsync(Input(pin, new { action = "play", name = "Ana", rejoin = "ana-rejoin-key-0001" }));
        var player = (await ana.ReceiveAsync("direct")).GetProperty("data").GetProperty("player").GetString();

        await host.SendAsync(Input(pin, new { action = "kick", player }));

        Assert.Equal("removed", (await ana.ReceiveAsync("direct")).GetProperty("data").GetProperty("kind").GetString());
        await host.SendAsync(new { type = "ping", id = 9 });
        while (await host.NextAsync() is { } message && message.GetProperty("type").GetString() != "pong")
        {
            Assert.DoesNotContain(message.GetProperty("type").GetString(), (string[])["member-joined", "member-left", "direct"]);
        }
    }

    private static object Input(string pin, object data) => new { type = "input", room = pin, data };

    private async Task<TestClient> JoinAsync(string pin, string name)
    {
        var client = await factory.ConnectAsync(name);
        var welcome = await client.ReceiveAsync("welcome");
        client.SessionId = welcome.GetProperty("sessionId").GetString();
        await client.SendAsync(new { type = "join", room = pin });
        await client.ReceiveAsync("joined");
        return client;
    }

    private async Task<TestClient> PlayAsync(string pin, string name, string rejoin)
    {
        var client = await JoinAsync(pin, name);
        await client.SendAsync(Input(pin, new { action = "play", name, rejoin }));
        await StateAsync(client, "lobby", state => state.GetProperty("players").EnumerateArray().Any(p => p.GetProperty("name").GetString() == name));
        return client;
    }

    /// <summary>The next state in <paramref name="phase"/> that matches, from a state tick or a fresh <c>joined</c>.</summary>
    private static async Task<JsonElement> StateAsync(TestClient client, string phase, Func<JsonElement, bool>? match = null)
    {
        while (true)
        {
            var message = await client.NextAsync() ?? throw new InvalidOperationException($"Closed while waiting for {phase}.");
            var type = message.GetProperty("type").GetString();
            var state = type == "state" ? message.GetProperty("data") : type == "joined" && message.TryGetProperty("state", out var s) ? s : default;
            if (state.ValueKind == JsonValueKind.Object && state.GetProperty("phase").GetString() == phase && (match is null || match(state)))
            {
                return state;
            }
        }
    }

    private static async Task<T> EventuallyAsync<T>(Func<Task<T>> read, Func<T, bool> done)
    {
        for (var attempt = 0; ; attempt++)
        {
            var value = await read();
            if (done(value) || attempt == 50)
            {
                return value;
            }

            await Task.Delay(100, TestContext.Current.CancellationToken);
        }
    }
}
