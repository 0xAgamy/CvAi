using System.Security.Claims;
using CvAi.API.Models;
using CvAi.Application.Abstractions.CvOptimization;
using CvAi.Application.Common.Models;
using CvAi.Application.DTOs.CvOptimization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CvAi.API.Controllers;

[ApiController]
[Authorize]
[Route("api/cv-optimizations")]
public sealed class CvOptimizationsController : ControllerBase
{
    private readonly ICvOptimizationService _optimizationService;

    public CvOptimizationsController(ICvOptimizationService optimizationService)
    {
        _optimizationService = optimizationService;
    }

    [HttpPost]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status502BadGateway)]
    public async Task<IActionResult> Optimize(
        [FromForm] OptimizeCvRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId))
            return Unauthorized();

        var cv = request.Cv;

        if (cv is null || cv.Length == 0)
        {
            return BadRequest(ApiResponse<CvOptimizationResultDto>.Fail(
                "A CV file is required."));
        }

        try
        {
            await using var stream = cv.OpenReadStream();

            var result = await _optimizationService.OptimizeAsync(
                userId,
                stream,
                cv.FileName,
                cv.ContentType,
                cv.Length,
                request.JobDescription ?? string.Empty,
                cancellationToken);

            return result.Success ? Ok(result) : BadRequest(result);
        }
        catch (AiServiceUnavailableException ex)
        {
            return StatusCode(
                StatusCodes.Status502BadGateway,
                ApiResponse<CvOptimizationResultDto>.Fail(ex.Message));
        }
    }

    private bool TryGetUserId(out string userId)
    {
        userId = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? string.Empty;
        return !string.IsNullOrWhiteSpace(userId);
    }
}
