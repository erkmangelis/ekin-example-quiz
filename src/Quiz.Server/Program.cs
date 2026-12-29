var builder = WebApplication.CreateBuilder(args);

builder.AddServerDefaults();
builder.AddObservability();
builder.AddPresence();
builder.AddDatabase();

var app = builder.Build();
await app.MigrateDatabaseAsync();

app.UseServerDefaults();
app.MapHealthEndpoints();
app.MapSessionEndpoint("/ws");
app.MapPresence("/presence");

await app.RunAsync();
