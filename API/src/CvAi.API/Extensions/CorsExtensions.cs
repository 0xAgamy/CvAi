namespace CvAi.API.Extensions;

public static class CorsExtensions
{

    public static IServiceCollection AddConfiguredCors(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var corsOrigins = configuration
            .GetSection("Cors:AllowedOrigins")
            .Get<string[]>();

        if (corsOrigins is null || corsOrigins.Length == 0)
        {
            corsOrigins =
            [
                "http://localhost:4200",
                "https://cvaipilot.web.app",
                "https://cvaipilot.firebaseapp.com"
            ];
        }

        services.AddCors(options =>
        {
            options.AddDefaultPolicy(policy =>
                policy
                    .WithOrigins(corsOrigins)
                    .AllowAnyHeader()
                    .AllowAnyMethod());
        });

        return services;
    }
}
