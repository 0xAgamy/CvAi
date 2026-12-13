namespace CvAi.Application.DTOs.Users;

public sealed class UserProfileDto
{
    public string Id { get; init; } = string.Empty;

    public string FullName { get; init; } = string.Empty;

    public string Email { get; init; } = string.Empty;

    public bool EmailConfirmed { get; init; }

    public string? ProfileImageUrl { get; init; }

    public bool HasProfileImage { get; init; }
}
