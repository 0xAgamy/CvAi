export interface ICvOptimizationResult {
  score: number | null;
  optimizationSummary: string;
  critiqueHistory: string;
  optimizedCv: string;
  sourceFormat: string;
  outputFormat: string;
}
