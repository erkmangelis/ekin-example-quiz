using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Logging;
using Testcontainers.PostgreSql;

[assembly: AssemblyFixture(typeof(Quiz.Server.IntegrationTests.ServerFactory))]

namespace Quiz.Server.IntegrationTests;

/// <summary>
/// One running server for the whole test assembly, in the Testing environment, with a throwaway
/// PostgreSQL container; the server applies the migrations as it starts.
/// </summary>
public sealed class ServerFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly PostgreSqlContainer _database = new PostgreSqlBuilder("postgres:18-alpine").Build();

    private readonly Lock _deriving = new();

    // WebApplicationFactory keeps the apps started from it in a plain List, which test classes running
    // in parallel can corrupt by adding at once.
    public new WebApplicationFactory<Program> WithWebHostBuilder(Action<IWebHostBuilder> configuration)
    {
        lock (_deriving)
        {
            return base.WithWebHostBuilder(configuration);
        }
    }

    public string DatabaseConnectionString => _database.GetConnectionString();

    public async ValueTask InitializeAsync()
    {
        await _database.StartAsync(TestContext.Current.CancellationToken);
        _ = Server;
    }

    public override async ValueTask DisposeAsync()
    {
        await base.DisposeAsync();
        await _database.DisposeAsync();
    }

    /// <summary>Opens a WebSocket to /ws and, unless <paramref name="hello"/> is false, says hello.</summary>
    public Task<TestClient> ConnectAsync(string name = "Guest", bool hello = true, string? origin = null, string? subprotocol = null) =>
        ConnectAsync(this, name, hello, origin, subprotocol);

    public static async Task<TestClient> ConnectAsync(WebApplicationFactory<Program> factory, string name = "Guest", bool hello = true, string? origin = null, string? subprotocol = null)
    {
        var client = factory.Server.CreateWebSocketClient();
        if (subprotocol is not null)
        {
            client.SubProtocols.Add(subprotocol);
        }

        if (origin is not null)
        {
            client.ConfigureRequest = request => request.Headers.Origin = origin;
        }

        var socket = await client.ConnectAsync(new Uri(factory.Server.BaseAddress, "/ws"), TestContext.Current.CancellationToken);
        var test = new TestClient(socket, binary: subprotocol == "ek-msgpack");
        if (hello)
        {
            await test.HelloAsync(name);
        }

        return test;
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:Database", _database.GetConnectionString());
        builder.ConfigureLogging(logging => logging.ClearProviders().AddFakeLogging());
    }
}
