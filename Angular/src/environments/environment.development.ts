export const environment = {
  production: false,
  // Matches the "http" launch profile in CvAi.API's launchSettings.json.
  // If you run the "https" profile instead, use https://localhost:7027/api
  // and trust the dev certificate (dotnet dev-certs https --trust).
  apiBaseUrl: 'http://localhost:5028/api',
};
