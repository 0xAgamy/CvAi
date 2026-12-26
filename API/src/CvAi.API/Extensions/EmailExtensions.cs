using CvAi.Infrastructure.Email.Settings;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace CvAi.API.Extensions;

public static class EmailExtensions
{
    public static IServiceCollection AddEmailSettings(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services
            .AddOptions<EmailSettings>()
            .Bind(configuration.GetSection(EmailSettings.SectionName))
            .Validate(
                settings =>
                    !string.IsNullOrWhiteSpace(settings.Host) &&
                    settings.Port > 0 &&
                    !string.IsNullOrWhiteSpace(settings.Username) &&
                    !string.IsNullOrWhiteSpace(settings.Password) &&
                    !string.IsNullOrWhiteSpace(settings.FromEmail),
                "Email settings are invalid.")
            .ValidateOnStart();

        return services;
    }
}
