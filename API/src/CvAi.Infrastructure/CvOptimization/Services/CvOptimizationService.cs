using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using CvAi.Application.Abstractions.CvOptimization;
using CvAi.Application.Common.Models;
using CvAi.Application.Common.Settings;
using CvAi.Application.DTOs.CvOptimization;
using Microsoft.Extensions.Logging;

namespace CvAi.Infrastructure.CvOptimization.Services;

public sealed class CvOptimizationService : ICvOptimizationService
{
    public const string HttpClientName = "AiService";

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    private readonly IHttpClientFactory _httpClientFactory;
    private readonly AiServiceSettings _settings;
    private readonly ILogger<CvOptimizationService> _logger;

    public CvOptimizationService(
        IHttpClientFactory httpClientFactory,
        AiServiceSettings settings,
        ILogger<CvOptimizationService> logger)
    {
        _httpClientFactory = httpClientFactory;
        _settings = settings;
        _logger = logger;
    }

    public async Task<ApiResponse<CvOptimizationResultDto>> OptimizeAsync(
        string userId,
        Stream fileStream,
        string fileName,
        string contentType,
        long fileSize,
        string jobDescription,
        CancellationToken cancellationToken = default)
    {
        var extension = Path.GetExtension(fileName ?? string.Empty).ToLowerInvariant();
        var allowedExtensions = _settings.AllowedExtensions
            .Select(x => x.ToLowerInvariant())
            .ToArray();

        if (string.IsNullOrWhiteSpace(fileName) || !allowedExtensions.Contains(extension))
        {
            return ApiResponse<CvOptimizationResultDto>.Fail(
                $"Unsupported CV file type '{extension}'. Allowed types: {string.Join(", ", allowedExtensions)}.");
        }

        if (fileSize <= 0)
            return ApiResponse<CvOptimizationResultDto>.Fail("The uploaded CV file is empty.");

        if (fileSize > _settings.MaxCvFileSizeInBytes)
        {
            return ApiResponse<CvOptimizationResultDto>.Fail(
                $"CV file must not exceed {_settings.MaxCvFileSizeInBytes / (1024 * 1024)} MB.");
        }

        var jobDescriptionText = jobDescription?.Trim() ?? string.Empty;

        if (string.IsNullOrWhiteSpace(jobDescriptionText))
            return ApiResponse<CvOptimizationResultDto>.Fail("A job description is required.");

        if (jobDescriptionText.Length > _settings.MaxJobDescriptionLength)
        {
            return ApiResponse<CvOptimizationResultDto>.Fail(
                $"Job description must not exceed {_settings.MaxJobDescriptionLength} characters.");
        }

        _logger.LogInformation(
            "Optimizing CV for user {UserId} ({FileName}, {FileSize} bytes).",
            userId,
            fileName,
            fileSize);

        using var content = new MultipartFormDataContent
        {
            { new StringContent(jobDescriptionText), "jd" }
        };

        var fileContent = new StreamContent(fileStream);
        fileContent.Headers.ContentType =
            MediaTypeHeaderValue.TryParse(contentType, out var mediaType)
                ? mediaType
                : new MediaTypeHeaderValue("application/octet-stream");
        content.Add(fileContent, "cv", fileName);

        var client = _httpClientFactory.CreateClient(HttpClientName);

        HttpResponseMessage response;
        try
        {
            response = await client.PostAsync("/agent_call", content, cancellationToken);
        }
        catch (OperationCanceledException ex) when (!cancellationToken.IsCancellationRequested)
        {
            _logger.LogError(ex, "AI service timed out while optimizing CV for user {UserId}.", userId);
            throw new AiServiceUnavailableException(
                "The CV optimization service timed out. Please try again.", ex);
        }
        catch (HttpRequestException ex)
        {
            _logger.LogError(ex, "AI service request failed for user {UserId}.", userId);
            throw new AiServiceUnavailableException(
                "The CV optimization service is unavailable. Please try again later.", ex);
        }

        using (response)
        {
            if (!response.IsSuccessStatusCode)
            {
                var errorBody = await response.Content.ReadAsStringAsync(cancellationToken);
                _logger.LogWarning(
                    "AI service returned {StatusCode} for user {UserId}: {Body}",
                    (int)response.StatusCode,
                    userId,
                    Truncate(errorBody, 500));

                throw new AiServiceUnavailableException(
                    "The CV optimization service failed to process this request. Please try again.");
            }

            AgentCallResponse? agentResult;
            try
            {
                agentResult = await response.Content.ReadFromJsonAsync<AgentCallResponse>(
                    JsonOptions,
                    cancellationToken);
            }
            catch (Exception ex) when (ex is JsonException or NotSupportedException)
            {
                _logger.LogError(ex, "AI service returned an unreadable response for user {UserId}.", userId);
                throw new AiServiceUnavailableException(
                    "The CV optimization service returned an unexpected response.", ex);
            }

            if (agentResult is null || string.IsNullOrWhiteSpace(agentResult.OptimizedCv))
            {
                _logger.LogWarning(
                    "AI service returned an empty result for user {UserId}.", userId);
                throw new AiServiceUnavailableException(
                    "The CV optimization service returned an empty result. Please try again.");
            }

            return ApiResponse<CvOptimizationResultDto>.Ok(
                new CvOptimizationResultDto
                {
                    Score = agentResult.Score,
                    OptimizationSummary = agentResult.OptimizationSummary ?? string.Empty,
                    CritiqueHistory = agentResult.CritiqueHistory ?? string.Empty,
                    OptimizedCv = agentResult.OptimizedCv,
                    SourceFormat = agentResult.SourceFormat ?? string.Empty,
                    OutputFormat = agentResult.OutputFormat ?? string.Empty
                },
                "CV optimized successfully.");
        }
    }

    private static string Truncate(string value, int maxLength) =>
        value.Length <= maxLength ? value : value[..maxLength];

    /// <summary>
    /// Shape of the Python service's <c>POST /agent_call</c> response
    /// (snake_case JSON in <c>AI/src/api/agent.py</c>).
    /// </summary>
    private sealed class AgentCallResponse
    {
        [JsonPropertyName("score")]
        public double? Score { get; set; }

        [JsonPropertyName("optimization_summary")]
        public string? OptimizationSummary { get; set; }

        [JsonPropertyName("critique_history")]
        public string? CritiqueHistory { get; set; }

        [JsonPropertyName("optimized_cv")]
        public string? OptimizedCv { get; set; }

        [JsonPropertyName("source_format")]
        public string? SourceFormat { get; set; }

        [JsonPropertyName("output_format")]
        public string? OutputFormat { get; set; }
    }
}
