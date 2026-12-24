using CvAi.Application.Common.Settings;
using CvAi.Infrastructure;
using CvAi.Infrastructure.Storage.Settings;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace CvAi.API.Extensions;

public static class StorageExtensions
{

    public static IServiceCollection AddS3StorageServices(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var s3Settings = configuration
            .GetSection(S3StorageSettings.SectionName)
            .Get<S3StorageSettings>() ?? new S3StorageSettings();

        var imageSettings = configuration
            .GetSection(ImageSettings.SectionName)
            .Get<ImageSettings>() ?? new ImageSettings();

        services.AddS3Storage(
            s3Settings,
            imageSettings);

        return services;
    }
}
