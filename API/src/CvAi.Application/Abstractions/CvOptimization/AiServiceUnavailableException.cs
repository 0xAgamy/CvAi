namespace CvAi.Application.Abstractions.CvOptimization;

public sealed class AiServiceUnavailableException : Exception
{
    public AiServiceUnavailableException(string message, Exception? innerException = null)
        : base(message, innerException)
    {
    }
}
