namespace Quiz.Server.Infrastructure;

/// <summary>
/// Serves the web app built from <c>web/</c> into <c>wwwroot</c>: its files, and <c>index.html</c> for
/// every other GET that is not the API, the WebSocket or health, so links such as <c>/play?pin=…</c>
/// and <c>/host/game/123456</c> open the app. ek-session serves its test page in Development only.
/// </summary>
internal static class WebApp
{
    public static WebApplication UseWebApp(this WebApplication app)
    {
        app.UseStaticFiles(new StaticFileOptions
        {
            OnPrepareResponse = context =>
            {
                // Vite puts a content hash in every asset name, so they can be cached for good.
                if (context.Context.Request.Path.StartsWithSegments("/assets"))
                {
                    context.Context.Response.Headers.CacheControl = "public, max-age=31536000, immutable";
                }
            },
        });
        return app;
    }

    public static WebApplication MapWebAppFallback(this WebApplication app)
    {
        app.MapFallback(async context =>
        {
            var index = app.Environment.WebRootFileProvider.GetFileInfo("index.html");
            if (IsServerPath(context.Request.Path) || !index.Exists || !HttpMethods.IsGet(context.Request.Method))
            {
                context.Response.StatusCode = StatusCodes.Status404NotFound;
                return;
            }

            context.Response.ContentType = "text/html; charset=utf-8";
            context.Response.Headers.CacheControl = "no-cache";
            await context.Response.SendFileAsync(index, context.RequestAborted);
        });
        return app;
    }

    /// <summary>Paths that belong to the server: an unknown one answers 404, never the page.</summary>
    internal static bool IsServerPath(PathString path) =>
        path.StartsWithSegments("/v1") || path.StartsWithSegments("/ws") || path.StartsWithSegments("/health")
        || path.StartsWithSegments("/metrics") || path.StartsWithSegments("/assets")
        || (path.Value is { Length: > 2 } value && value[1] == 'v' && char.IsAsciiDigit(value[2]));
}
