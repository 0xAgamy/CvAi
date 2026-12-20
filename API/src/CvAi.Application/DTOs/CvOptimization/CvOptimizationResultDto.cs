namespace CvAi.Application.DTOs.CvOptimization;

public sealed class CvOptimizationResultDto
{
    public double? Score { get; init; }

    public string OptimizationSummary { get; init; } = string.Empty;

    public string CritiqueHistory { get; init; } = string.Empty;

    public string OptimizedCv { get; init; } = string.Empty;

    public string SourceFormat { get; init; } = string.Empty;

    public string OutputFormat { get; init; } = string.Empty;
}
