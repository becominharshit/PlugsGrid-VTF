/** Exact TypeScript contracts matching artifacts/report.json, mutation_report.json, and POST /api/generate. */

export type DifficultyTier = "easy" | "medium" | "hard";
export type TaskType =
  | "curve_crossings"
  | "threshold_breach"
  | "counterfactual_peak";
export type ThemeMode = "clinical_light" | "icu_dark";

export interface DatasetSummary {
  total_requested: number;
  total_passed: number;
  total_rejected: number;
}

export interface BlindAuditSummary {
  model_id: string;
  total_evaluated: number;
  total_correct: number;
  blind_accuracy: number;
  blind_accuracy_pct: number;
  parse_error_rate: number;
  per_task_type_blind_accuracy: Record<string, number>;
  shortcut_gate_passed: boolean;
}

export interface MutationFileSummary {
  file_relpath: string;
  total: number;
  killed: number;
  survived: number;
  mutation_score_pct: number;
}

export interface MutationAuditSummary {
  total_mutants: number;
  killed: number;
  survived: number;
  mutation_score_pct: number;
  per_file_summary: MutationFileSummary[];
  generated_at_utc?: string | null;
}

export interface MutantOutcomeDetail {
  mutant_id: string;
  file_relpath: string;
  lineno: number;
  col_offset: number;
  category: string;
  original: string;
  mutated: string;
  source_line: string;
  status: string;
  reason: string;
  duration_sec: number;
}

export interface MutationReportFile extends MutationAuditSummary {
  test_command?: string;
  dry_run?: boolean;
  mutants?: MutantOutcomeDetail[];
}

export interface VisualMarginSlice {
  total: number;
  passed: number;
  failed: number;
  pass_rate_pct: number;
  min_observed_margin?: number | null;
}

export interface BaselineTaskMetrics {
  total: number;
  theoretical_random_chance_pct: number;
  majority_class_answer: string;
  majority_class_count: number;
  majority_class_pct: number;
  blind_audit_pct: number;
}

export interface OverallBaselineComparison {
  total_tasks: number;
  theoretical_random_chance_pct: number;
  majority_class_correct: number;
  majority_class_pct: number;
  blind_audit_model_id: string;
  blind_audit_evaluated: number;
  blind_audit_correct: number;
  blind_audit_pct: number;
  blind_parse_error_rate_pct: number;
  blind_below_chance: boolean;
  blind_below_majority: boolean;
}

export interface RigorAuditReport {
  generated_at_utc?: string;
  visual_margin_audit: {
    overall: VisualMarginSlice;
    by_task_type: Record<string, VisualMarginSlice>;
  };
  baselines_vs_blind_audit: {
    overall: OverallBaselineComparison;
    by_task_type: Record<string, BaselineTaskMetrics>;
  };
}

export interface StratifiedMetric {
  correct: number;
  total: number;
  accuracy_pct: number;
  wilson_ci_95: [number, number];
}

export interface CostumeTwinConsistency {
  consistent_pairs: number;
  total_pairs: number;
  consistency_pct: number;
  wilson_ci_95: [number, number];
}

export interface ModelSummary {
  model_id: string;
  total_tasks: number;
  total_evaluations: number;
  correct: number;
  overall_accuracy_pct: number;
  wilson_ci_95: [number, number];
  parse_error_count: number;
  parse_error_rate_pct: number;
  visual_error_count: number;
  visual_accuracy_excluding_parse_errors_pct: number;
  vision_lift_pct: number | null;
  avg_latency_ms: number;
  per_difficulty: Record<string, StratifiedMetric>;
  per_task_type: Record<string, StratifiedMetric>;
  costume_twin_consistency: CostumeTwinConsistency;
  failure_taxonomy: Record<string, number>;
}

export interface PairwiseMcNemar {
  model_a: string;
  model_b: string;
  n_paired: number;
  both_correct: number;
  both_wrong: number;
  only_a_correct: number;
  only_b_correct: number;
  discordant_pairs: number;
  accuracy_a_pct: number;
  accuracy_b_pct: number;
  delta_pct: number;
  p_value: number;
  significant_at_0_05: boolean;
}

export interface FailureGalleryItem {
  task_id: string;
  model_id: string;
  image_relpath: string;
  difficulty: string;
  task_type: string;
  question: string;
  expected_answer: number | string;
  parsed_answer: number | string | null;
  failure_category: string;
  brief_evidence: string;
  diagnostic_note: string;
}

export interface BenchmarkReport {
  generated_at_utc: string;
  dataset_summary: DatasetSummary;
  blind_audit: BlindAuditSummary | null;
  mutation_audit: MutationAuditSummary | null;
  models: Record<string, ModelSummary>;
  pairwise_mcnemar: PairwiseMcNemar[];
  failure_gallery: FailureGalleryItem[];
}

export interface GenerateRequestPayload {
  seed: number;
  difficulty: DifficultyTier;
  task_type: TaskType;
  theme: ThemeMode;
}

export interface SanityCheckPayload {
  passed: boolean;
  width: number;
  height: number;
  contrast_std: number;
  checks: Record<string, boolean>;
  failure_reasons: string[];
}

export interface SolverResultPayload {
  exact_answer: number | string;
  answer_type: "int" | "str";
  intermediate_steps: Record<string, unknown>;
}

export interface GenerateResponsePayload {
  task_id: string;
  png_base64: string;
  image_data_url: string;
  image_sha256: string;
  world_state_sha256: string;
  question: string;
  allowed_choices: string[] | null;
  ground_truth: SolverResultPayload;
  sanity: SanityCheckPayload;
  world_state: Record<string, unknown>;
}

export function formatTaskTypeLabel(taskType: string): string {
  switch (taskType) {
    case "curve_crossings":
      return "Curve Crossings";
    case "threshold_breach":
      return "Threshold Breach";
    case "counterfactual_peak":
      return "Counterfactual Peak";
    default:
      return taskType;
  }
}

export function formatFailureCategoryLabel(category: string): string {
  switch (category) {
    case "OFF_BY_ONE_PERCEPTION":
      return "Off-by-One Perception";
    case "MULTI_HOP_LOGIC_ERROR":
      return "Multi-Hop Logic Error";
    case "SPATIAL_CROSSING_ERROR":
      return "Spatial Crossing Error";
    case "LANGUAGE_PRIOR_BIAS":
      return "Language Prior Bias";
    case "VALUE_EXTRACTION_ERROR":
      return "Value Extraction Error";
    case "FORMAT_PARSE_ERROR":
      return "Format Parse Error";
    case "CORRECT":
      return "Correct";
    default:
      return category;
  }
}

export function formatShortModelId(modelId: string): string {
  const parts = modelId.split("/");
  return parts.length > 1 ? parts.slice(1).join("/") : modelId;
}

export function normalizePublicImagePath(imageRelpath: string): string {
  const cleaned = imageRelpath.replace(/^\/+/, "");
  return `/${cleaned}`;
}
