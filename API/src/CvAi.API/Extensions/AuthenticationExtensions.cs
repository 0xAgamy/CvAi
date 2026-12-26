using System.Text;
using CvAi.Application.Common.Settings;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;

namespace CvAi.API.Extensions;

public static class AuthenticationExtensions
{

    public static IServiceCollection AddJwtAuthentication(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var jwtSettings = configuration
            .GetSection(JwtSettings.SectionName)
            .Get<JwtSettings>()
            ?? throw new InvalidOperationException("JWT settings are missing.");

        if (string.IsNullOrWhiteSpace(jwtSettings.SecretKey))
            throw new InvalidOperationException("JWT SecretKey is required.");

        if (Encoding.UTF8.GetByteCount(jwtSettings.SecretKey) < 32)
            throw new InvalidOperationException("JWT SecretKey must be at least 32 bytes.");

        if (string.IsNullOrWhiteSpace(jwtSettings.Issuer) ||
            string.IsNullOrWhiteSpace(jwtSettings.Audience))
        {
            throw new InvalidOperationException("JWT Issuer and Audience are required.");
        }

        if (jwtSettings.AccessTokenExpirationMinutes <= 0 ||
            jwtSettings.RefreshTokenExpirationDays <= 0)
        {
            throw new InvalidOperationException("JWT token expiration values must be positive.");
        }

        services.AddSingleton(jwtSettings);

        services
            .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(options =>
            {
                options.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidIssuer = jwtSettings.Issuer,

                    ValidateAudience = true,
                    ValidAudience = jwtSettings.Audience,

                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = new SymmetricSecurityKey(
                        Encoding.UTF8.GetBytes(jwtSettings.SecretKey)),

                    ValidateLifetime = true,
                    ClockSkew = TimeSpan.FromSeconds(30),

                    NameClaimType = System.Security.Claims.ClaimTypes.NameIdentifier,
                    RoleClaimType = System.Security.Claims.ClaimTypes.Role
                };
            });

        services.AddAuthorization();

        return services;
    }

    public static IServiceCollection AddAuthenticationSettings(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var authenticationSettings = configuration
            .GetSection(AuthenticationSettings.SectionName)
            .Get<AuthenticationSettings>()
            ?? throw new InvalidOperationException(
                "Authentication settings are missing.");

        if (authenticationSettings.MaxActiveDevices <= 0)
        {
            throw new InvalidOperationException(
                "MaxActiveDevices must be greater than zero.");
        }

        if (authenticationSettings.RefreshTokenReuseGraceSeconds < 0)
        {
            throw new InvalidOperationException(
                "RefreshTokenReuseGraceSeconds must not be negative.");
        }

        services.AddSingleton(authenticationSettings);

        return services;
    }
}
