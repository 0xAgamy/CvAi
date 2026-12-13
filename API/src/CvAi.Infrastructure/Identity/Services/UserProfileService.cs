using CvAi.Application.Abstractions.Authentication;
using CvAi.Application.Abstractions.Files;
using CvAi.Application.Abstractions.Users;
using CvAi.Application.Common.Models;
using CvAi.Application.DTOs.Users;
using CvAi.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace CvAi.Infrastructure.Identity.Services;

public sealed class UserProfileService : IUserProfileService
{
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly ApplicationDbContext _context;
    private readonly IImageService _imageService;
    private readonly IRefreshTokenService _refreshTokenService;
    private readonly ILogger<UserProfileService> _logger;

    public UserProfileService(
        UserManager<ApplicationUser> userManager,
        ApplicationDbContext context,
        IImageService imageService,
        IRefreshTokenService refreshTokenService,
        ILogger<UserProfileService> logger)
    {
        _userManager = userManager;
        _context = context;
        _imageService = imageService;
        _refreshTokenService = refreshTokenService;
        _logger = logger;
    }

    public async Task<ApiResponse<UserProfileDto>> GetProfileAsync(
        string userId,
        CancellationToken cancellationToken = default)
    {
        var user = await _userManager.FindByIdAsync(userId);

        if (user is null)
            return ApiResponse<UserProfileDto>.Fail("User account was not found.");

        return ApiResponse<UserProfileDto>.Ok(
            await ToProfileDtoAsync(user, cancellationToken),
            "Profile retrieved successfully.");
    }

    public async Task<ApiResponse<UserProfileDto>> UpdateProfileAsync(
        string userId,
        UpdateProfileRequestDto request,
        CancellationToken cancellationToken = default)
    {
        var fullName = request.FullName?.Trim() ?? string.Empty;

        if (string.IsNullOrWhiteSpace(fullName))
            return ApiResponse<UserProfileDto>.Fail("Full name is required.");

        if (fullName.Length < 2)
            return ApiResponse<UserProfileDto>.Fail("Full name must be at least 2 characters long.");

        if (fullName.Length > 150)
            return ApiResponse<UserProfileDto>.Fail("Full name must not exceed 150 characters.");

        var user = await _userManager.FindByIdAsync(userId);

        if (user is null)
            return ApiResponse<UserProfileDto>.Fail("User account was not found.");

        user.FullName = fullName;

        var result = await _userManager.UpdateAsync(user);

        if (!result.Succeeded)
        {
            return ApiResponse<UserProfileDto>.Fail(
                string.Join(" ", result.Errors.Select(x => x.Description)));
        }

        return ApiResponse<UserProfileDto>.Ok(
            await ToProfileDtoAsync(user, cancellationToken),
            "Profile updated successfully.");
    }

    public async Task<ApiResponse<UserProfileDto>> UploadProfileImageAsync(
        string userId,
        Stream fileStream,
        string fileName,
        string contentType,
        long fileSize,
        CancellationToken cancellationToken = default)
    {
        var user = await _userManager.FindByIdAsync(userId);

        if (user is null)
            return ApiResponse<UserProfileDto>.Fail("User account was not found.");

        string imageKey;

        try
        {
            imageKey = await _imageService.UploadAsync(
                fileStream,
                fileName,
                contentType,
                fileSize,
                cancellationToken);
        }
        catch (Exception ex) when (ex is InvalidDataException or ArgumentException)
        {
            return ApiResponse<UserProfileDto>.Fail(ex.Message);
        }

        var previousImageKey = user.ProfileImageKey;
        user.ProfileImageKey = imageKey;

        var result = await _userManager.UpdateAsync(user);

        if (!result.Succeeded)
        {
            // Do not leave the just-uploaded file orphaned in storage.
            await DeleteImageQuietlyAsync(imageKey, cancellationToken);

            return ApiResponse<UserProfileDto>.Fail(
                string.Join(" ", result.Errors.Select(x => x.Description)));
        }

        if (!string.IsNullOrWhiteSpace(previousImageKey) &&
            !string.Equals(previousImageKey, imageKey, StringComparison.Ordinal))
        {
            await DeleteImageQuietlyAsync(previousImageKey, cancellationToken);
        }

        return ApiResponse<UserProfileDto>.Ok(
            await ToProfileDtoAsync(user, cancellationToken),
            "Profile image updated successfully.");
    }

    public async Task<ApiResponse<UserProfileDto>> DeleteProfileImageAsync(
        string userId,
        CancellationToken cancellationToken = default)
    {
        var user = await _userManager.FindByIdAsync(userId);

        if (user is null)
            return ApiResponse<UserProfileDto>.Fail("User account was not found.");

        var previousImageKey = user.ProfileImageKey;

        if (string.IsNullOrWhiteSpace(previousImageKey))
        {
            // Idempotent: removing an avatar that does not exist is still success.
            return ApiResponse<UserProfileDto>.Ok(
                await ToProfileDtoAsync(user, cancellationToken),
                "Profile image removed successfully.");
        }

        user.ProfileImageKey = null;

        var result = await _userManager.UpdateAsync(user);

        if (!result.Succeeded)
        {
            return ApiResponse<UserProfileDto>.Fail(
                string.Join(" ", result.Errors.Select(x => x.Description)));
        }

        await DeleteImageQuietlyAsync(previousImageKey, cancellationToken);

        return ApiResponse<UserProfileDto>.Ok(
            await ToProfileDtoAsync(user, cancellationToken),
            "Profile image removed successfully.");
    }

    public async Task<ApiResponse> ChangePasswordAsync(
        string userId,
        ChangePasswordRequestDto request,
        string? currentDeviceId,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.CurrentPassword))
            return ApiResponse.Fail("Current password is required.");

        if (string.IsNullOrWhiteSpace(request.NewPassword))
            return ApiResponse.Fail("New password is required.");

        var user = await _userManager.FindByIdAsync(userId);

        if (user is null)
            return ApiResponse.Fail("User account was not found.");

        if (await _userManager.IsLockedOutAsync(user))
            return ApiResponse.Fail("Your account is temporarily locked. Please try again later.");

        // ChangePasswordAsync does not count failed attempts, so verify the
        // current password first (same lockout behavior as account deletion).
        var currentPasswordValid = await _userManager.CheckPasswordAsync(
            user,
            request.CurrentPassword);

        if (!currentPasswordValid)
        {
            await _userManager.AccessFailedAsync(user);
            return ApiResponse.Fail("Current password is incorrect.");
        }

        await _userManager.ResetAccessFailedCountAsync(user);

        var result = await _userManager.ChangePasswordAsync(
            user,
            request.CurrentPassword,
            request.NewPassword);

        if (!result.Succeeded)
        {
            return ApiResponse.Fail(
                string.Join(" ", result.Errors.Select(x => x.Description)));
        }

        // Sign out every other device; the current device keeps its session.
        var now = DateTime.UtcNow;

        await _context.RefreshTokens
            .Where(x =>
                x.UserId == userId &&
                x.RevokedAtUtc == null &&
                x.ExpiresAtUtc > now &&
                (string.IsNullOrWhiteSpace(currentDeviceId) || x.DeviceId != currentDeviceId))
            .ExecuteUpdateAsync(
                update => update.SetProperty(x => x.RevokedAtUtc, now),
                cancellationToken);

        return ApiResponse.Ok(
            "Password changed successfully. Other sessions have been signed out.");
    }

    public async Task<ApiResponse<IReadOnlyList<UserSessionDto>>> GetSessionsAsync(
        string userId,
        string? currentDeviceId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;

        var activeTokens = await _context.RefreshTokens
            .AsNoTracking()
            .Where(x =>
                x.UserId == userId &&
                x.RevokedAtUtc == null &&
                x.ExpiresAtUtc > now)
            .OrderByDescending(x => x.LastUsedAtUtc)
            .ToListAsync(cancellationToken);

        // Normally one active token per device; collapse defensively in case
        // concurrent logins left more than one.
        var sessions = activeTokens
            .GroupBy(x => x.DeviceId)
            .Select(group => new UserSessionDto
            {
                DeviceId = group.Key,
                DeviceName = group.First().DeviceName,
                DeviceType = group.First().DeviceType,
                CreatedAtUtc = group.Min(x => x.CreatedAtUtc),
                LastUsedAtUtc = group.Max(x => x.LastUsedAtUtc),
                ExpiresAtUtc = group.Max(x => x.ExpiresAtUtc),
                IsCurrentDevice = string.Equals(
                    group.Key,
                    currentDeviceId,
                    StringComparison.Ordinal)
            })
            .OrderByDescending(x => x.LastUsedAtUtc)
            .ToList();

        return ApiResponse<IReadOnlyList<UserSessionDto>>.Ok(
            sessions,
            "Sessions retrieved successfully.");
    }

    public async Task<ApiResponse> RevokeSessionAsync(
        string userId,
        string deviceId,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(deviceId))
            return ApiResponse.Fail("Device ID is required.");

        var revoked = await _refreshTokenService.RevokeAsync(
            userId,
            deviceId.Trim(),
            cancellationToken);

        if (!revoked)
            return ApiResponse.Fail("Session not found.");

        return ApiResponse.Ok("Session signed out successfully.");
    }

    private async Task<UserProfileDto> ToProfileDtoAsync(
        ApplicationUser user,
        CancellationToken cancellationToken)
    {
        return new UserProfileDto
        {
            Id = user.Id,
            FullName = user.FullName,
            Email = user.Email ?? string.Empty,
            EmailConfirmed = user.EmailConfirmed,
            ProfileImageUrl = await _imageService.GetImageUrlAsync(
                user.ProfileImageKey,
                cancellationToken),
            HasProfileImage = !string.IsNullOrWhiteSpace(user.ProfileImageKey)
        };
    }

    private async Task DeleteImageQuietlyAsync(
        string imageKey,
        CancellationToken cancellationToken)
    {
        try
        {
            await _imageService.DeleteAsync(imageKey, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(
                ex,
                "Failed to delete profile image {ImageKey}.",
                imageKey);
        }
    }
}
