using CvAi.Application.Common.Models;
using CvAi.Application.DTOs.Users;

namespace CvAi.Application.Abstractions.Users;

public interface IUserProfileService
{
    Task<ApiResponse<UserProfileDto>> GetProfileAsync(
        string userId,
        CancellationToken cancellationToken = default);

    Task<ApiResponse<UserProfileDto>> UpdateProfileAsync(
        string userId,
        UpdateProfileRequestDto request,
        CancellationToken cancellationToken = default);

    Task<ApiResponse<UserProfileDto>> UploadProfileImageAsync(
        string userId,
        Stream fileStream,
        string fileName,
        string contentType,
        long fileSize,
        CancellationToken cancellationToken = default);

    Task<ApiResponse<UserProfileDto>> DeleteProfileImageAsync(
        string userId,
        CancellationToken cancellationToken = default);

    Task<ApiResponse> ChangePasswordAsync(
        string userId,
        ChangePasswordRequestDto request,
        string? currentDeviceId,
        CancellationToken cancellationToken = default);

    Task<ApiResponse<IReadOnlyList<UserSessionDto>>> GetSessionsAsync(
        string userId,
        string? currentDeviceId,
        CancellationToken cancellationToken = default);

    Task<ApiResponse> RevokeSessionAsync(
        string userId,
        string deviceId,
        CancellationToken cancellationToken = default);
}
