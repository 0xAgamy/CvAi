using Microsoft.AspNetCore.Mvc;

namespace CvAi.API.Models;

public sealed class OptimizeCvRequest
{
    [FromForm]
    public IFormFile? Cv { get; set; }

    [FromForm]
    public string? JobDescription { get; set; }
}
