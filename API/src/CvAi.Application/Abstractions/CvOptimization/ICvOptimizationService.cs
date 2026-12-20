using CvAi.Application.Common.Models;
using CvAi.Application.DTOs.CvOptimization;

namespace CvAi.Application.Abstractions.CvOptimization;

public interface ICvOptimizationService
{

    Task<ApiResponse<CvOptimizationResultDto>> OptimizeAsync(
        string userId,
        Stream fileStream,
        string fileName,
        string contentType,
        long fileSize,
        string jobDescription,
        CancellationToken cancellationToken = default);
}
