var builder = WebApplication.CreateBuilder(args);

builder.AddServerDefaults();
builder.AddObservability();
builder.AddDatabase();
builder.AddLibrary();
builder.AddDemo();

var app = builder.Build();
await app.MigrateDatabaseAsync();

app.UseServerDefaults();
app.MapHealthEndpoints();
app.MapSessionEndpoint("/ws");
app.MapLibrary();
// Last: index.html for every other path that is not the server's (docs/web.md).
app.MapWebAppFallback();

await app.RunAsync();
