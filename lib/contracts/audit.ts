export type AuditMode = "ask" | "citations" | "audit";

export type StepStatus = "correct" | "missing_step" | "error";

export type FindingStatus =
  | "verified"
  | "missing_step"
  | "citation_gap"
  | "follow_up";

export type OverallVerdict =
  | "Both Models Agree"
  | "Model A More Complete"
  | "Model B More Complete"
  | "Divergent Answers — Review";

export interface ModelOption {
  id: string;
  label: string;
  provider: string;
  tier: "groq" | "free" | "standard";
}

export interface ModelPreset {
  id: "fast-groq" | "free-openrouter" | "custom";
  name: string;
  description: string;
  models: [string, string];
}

export interface ModelStepItem {
  stepNumber: number;
  title: string;
  content: string;
  status: StepStatus;
  statusNote?: string;
}

export interface ModelAnswerColumn {
  modelId: string;
  modelLabel: string;
  ok: boolean;
  latencyMs: number;
  steps: ModelStepItem[];
  finalAnswer: string;
  missingSteps: string[];
  wrongSteps: string[];
  error?: string;
}

export interface StepComparisonRow {
  stepNumber: number;
  topic: string;
  outcome: "both_correct" | "missing_in_a" | "missing_in_b" | "disagree";
  explanation: string;
}

export type CitationEntailmentStatus =
  | "supported"
  | "partially_supported"
  | "contradicted"
  | "unverified"
  | "abstract_unavailable";

export interface CitationCheckResult {
  claimOrCitation: string;
  status: "verified" | "unverified" | "inconclusive";
  sourceProvider: "arXiv" | "OpenAlex" | "Crossref";
  matchedTitle?: string;
  matchedYear?: string;
  sourceUrl?: string;
  note: string;
  entailment?: CitationEntailmentStatus;
  abstractSnippet?: string;
  entailmentReason?: string;
}

export interface MathCheckItem {
  expression: string;
  lhs: string;
  rhs?: string;
  computedValue?: string;
  status: "verified" | "unit_error" | "numeric_mismatch" | "unparsed";
  note: string;
}

export interface AuditReport {
  id: string;
  title: string;
  mode: AuditMode;
  selectedModels: [string, string];
  createdAt: string;
  executionMode: "live_ai" | "demo_fallback";
  verdict: OverallVerdict;
  recommendedChoice: "Model A" | "Model B" | "Both Equal";
  agreementPercent: number;
  summary: string;
  comparisonNotes: string;
  modelA: ModelAnswerColumn;
  modelB: ModelAnswerColumn;
  comparisonRows: StepComparisonRow[];
  recommendedAnswer: string;
  citations: CitationCheckResult[];
  mathChecks?: MathCheckItem[];
}

export interface SamplePreset {
  id: string;
  label: string;
  mode: AuditMode;
  title: string;
  submissionText: string;
  rubricText: string;
}

export type PipelineStage =
  | "stage_1_models"
  | "stage_2_compare"
  | "stage_3_grounding";

export type StepExecStatus = "pending" | "running" | "completed" | "failed";

export interface AuditProgressState {
  stage: PipelineStage;
  selectedModels: [string, string];
  models: Record<
    string,
    { status: StepExecStatus; latencyMs?: number; error?: string }
  >;
  compare: {
    status: StepExecStatus;
    agreementPercent?: number;
  };
  grounding: Record<
    "OpenAlex" | "arXiv" | "Crossref",
    { status: StepExecStatus; matches?: number }
  >;
}

export type AuditSSEEvent =
  | { type: "progress"; payload: Partial<AuditProgressState> }
  | { type: "complete"; payload: AuditReport }
  | { type: "error"; payload: { message: string } };
