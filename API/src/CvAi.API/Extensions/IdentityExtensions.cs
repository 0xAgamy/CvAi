using CvAi.Application.Common.Settings;
using CvAi.Infrastructure.Identity;
using CvAi.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
namespace CvAi.API.Extensions;

public static class IdentityExtensions
{

    public static IServiceCollection AddApplicationIdentity(
        this IServiceCollection services)
    {
        services
            .AddIdentityCore<ApplicationUser>(options =>
            {
                options.User.RequireUniqueEmail = true;

                options.Password.RequiredLength = 8;
                options.Password.RequireDigit = false;
                options.Password.RequireLowercase = false;
                options.Password.RequireUppercase = false;
                options.Password.RequireNonAlphanumeric = false;

                options.Lockout.AllowedForNewUsers = true;
                options.Lockout.MaxFailedAccessAttempts = 5;
                options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
            })
            .AddRoles<IdentityRole>()
            .AddEntityFrameworkStores<ApplicationDbContext>()
            .AddDefaultTokenProviders();

        return services;
    }
    public static IServiceCollection AddPendingRegistrationSettings(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var pendingRegistrationSettings = configuration
            .GetSection(PendingRegistrationSettings.SectionName)
            .Get<PendingRegistrationSettings>()
            ?? throw new InvalidOperationException(
                "PendingRegistration settings are missing.");

        if (string.IsNullOrWhiteSpace(pendingRegistrationSettings.OtpHashSecret))
        {
            throw new InvalidOperationException(
                "OTP hash secret is required.");
        }

        try
        {
            var secret = Convert.FromBase64String(
                pendingRegistrationSettings.OtpHashSecret);

            if (secret.Length < 32)
            {
                throw new InvalidOperationException(
                    "OTP hash secret must contain at least 32 bytes.");
            }
        }
        catch (FormatException)
        {
            throw new InvalidOperationException(
                "OTP hash secret must be valid Base64.");
        }

        if (pendingRegistrationSettings.RegistrationExpirationHours <= 0 ||
            pendingRegistrationSettings.OtpLength < 4 ||
            pendingRegistrationSettings.OtpLength > 8 ||
            pendingRegistrationSettings.OtpExpirationMinutes <= 0 ||
            pendingRegistrationSettings.OtpResendCooldownSeconds < 0 ||
            pendingRegistrationSettings.MaxOtpAttempts <= 0 ||
            pendingRegistrationSettings.MaxOtpResendCount < 0)
        {
            throw new InvalidOperationException(
                "PendingRegistration settings are invalid.");
        }

        services.AddSingleton(pendingRegistrationSettings);

        return services;
    }

    public static IServiceCollection AddPasswordResetSettings(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var passwordResetSettings = configuration
            .GetSection(PasswordResetSettings.SectionName)
            .Get<PasswordResetSettings>()
            ?? new PasswordResetSettings();

        if (passwordResetSettings.CodeExpirationMinutes <= 0 ||
            passwordResetSettings.ResendCooldownSeconds < 0 ||
            passwordResetSettings.MaxAttempts <= 0)
        {
            throw new InvalidOperationException(
                "PasswordReset settings are invalid.");
        }

        services.AddSingleton(passwordResetSettings);

        return services;
    }
}
