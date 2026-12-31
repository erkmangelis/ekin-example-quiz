namespace Quiz.Server.Infrastructure;

/// <summary>
/// Serves the web app built from <c>web/</c> into <c>wwwroot</c>, in every environment: its files,
/// and <c>index.html</c> for every other GET that is not the server's own path, so a link into the
/// app (<c>/play/abc</c>) opens it. See docs/web.md.
/// </summary>
internal static class WebApp
{
    /// <summary>Vite's output folder for hashed files: their names change with their content.</summary>
    private const string AssetsPath = "/assets";

    /// <summary>
    /// The server's own paths. A request under one never gets the page. The quiz adds its HTTP API
    /// (<c>/v1</c> and any later <c>/v{n}</c>) and <c>/assets</c>, so a hashed file from an older build
    /// answers 404 rather than a page the browser would try to run as a script.
    /// </summary>
    private static readonly string[] _serverPaths = ["/ws", "/health", "/metrics", AssetsPath];

    public static WebApplication UseWebApp(this WebApplication app)
    {
        app.UseDefaultFiles();
        app.UseStaticFiles(new StaticFileOptions
        {
            OnPrepareResponse = context =>
            {
                // A new build gets new names, so a hashed file can be kept for good. Everything else
                // (index.html) is checked on every visit, so a deploy shows at once.
                context.Context.Response.Headers.CacheControl = context.Context.Request.Path.StartsWithSegments(AssetsPath)
                    ? "public, max-age=31536000, immutable"
                    : "no-cache";
            },
        });
        return app;
    }

    /// <summary>Maps the fallback last, after every other endpoint.</summary>
    public static WebApplication MapWebAppFallback(this WebApplication app)
    {
        app.MapFallback(async context =>
        {
            var index = app.Environment.WebRootFileProvider.GetFileInfo("index.html");
            if (IsServerPath(context.Request.Path) || !HttpMethods.IsGet(context.Request.Method) && !HttpMethods.IsHead(context.Request.Method) || !index.Exists)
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

    public static bool IsServerPath(PathString path) =>
        _serverPaths.Any(prefix => path.StartsWithSegments(prefix, StringComparison.OrdinalIgnoreCase))
        || (path.Value is { Length: > 2 } value && value[1] is 'v' or 'V' && char.IsAsciiDigit(value[2]));
}
