namespace CvAi.API.Extensions;

public static class ConfigurationExtensions
{
    public static WebApplicationBuilder AddAppConfiguration(
        this WebApplicationBuilder builder)
    {
        builder.Configuration
            .AddJsonFile(
                Path.Combine(builder.Environment.ContentRootPath, "Env", "Config.json"),
                optional: true)
            .AddEnvironmentVariables("CvAi_");

        return builder;
    }
}
