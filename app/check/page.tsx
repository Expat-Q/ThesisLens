"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Columns2,
  Copy,
  Cpu,
  ExternalLink,
  GitCompare,
  Loader2,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { LivePipelineCard } from "@/components/LivePipelineCard";
import { MarkdownMath } from "@/components/MarkdownMath";
import {
  CURATED_MODELS,
  MODEL_PRESETS,
  getModelLabel,
} from "@/lib/ai/catalog";
import { SAMPLE_PRESETS } from "@/lib/samples/presets";
import type {
  AuditMode,
  AuditProgressState,
  AuditReport,
  AuditSSEEvent,
  ModelAnswerColumn,
  ModelOption,
  ModelPreset,
  StepStatus,
} from "@/lib/contracts/audit";

interface LiveModelOption extends ModelOption {
  available: boolean;
  reason?: string;
}

type ReportTab = "side-by-side" | "verdict" | "math-proofs" | "sources";

function makeInitialProgress(
  selectedModels: [string, string]
): AuditProgressState {
  return {
    stage: "stage_1_models",
    selectedModels,
    models: {
      [selectedModels[0]]: { status: "running" },
      [selectedModels[1]]: { status: "running" },
    },
    compare: { status: "pending" },
    grounding: {
      OpenAlex: { status: "pending" },
      arXiv: { status: "pending" },
      Crossref: { status: "pending" },
    },
  };
}

function StepBadge({ status }: { status: StepStatus }) {
  if (status === "correct") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
        <CheckCircle2 className="h-3 w-3" />
        Correct
      </span>
    );
  }
  if (status === "missing_step") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
        <AlertTriangle className="h-3 w-3" />
        Missing Step
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
      <XCircle className="h-3 w-3" />
      Error
    </span>
  );
}

function ModelSolutionCard({
  label,
  col,
  isRecommended,
  isSoloWinner,
}: {
  label: "Model A" | "Model B";
  col: ModelAnswerColumn;
  isRecommended: boolean;
  isSoloWinner: boolean;
}) {
  return (
    <div
      className={`min-w-0 flex flex-col rounded-2xl border bg-white p-6 shadow-xs sm:p-8 ${
        isSoloWinner
          ? "border-emerald-300 ring-1 ring-emerald-200"
          : "border-slate-200"
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-5">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {label} · {(col.latencyMs / 1000).toFixed(1)}s
          </p>
          <h3 className="mt-1 text-lg font-bold text-slate-900">
            {col.modelLabel}
          </h3>
        </div>
        {isRecommended ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Recommended
          </span>
        ) : (
          <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600">
            Alternative
          </span>
        )}
      </div>

      {/* Missing / Wrong Alerts */}
      {col.missingSteps.length > 0 && (
        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-amber-950">
          <p className="font-semibold">Missing Steps in {label}:</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4">
            {col.missingSteps.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      {col.wrongSteps.length > 0 && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50/70 p-4 text-xs leading-relaxed text-rose-950">
          <p className="font-semibold">Wrong / Error Flagged in {label}:</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4">
            {col.wrongSteps.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Steps (Editorial Dividers, Generous Spacing) */}
      <div className="mt-4 flex-1 divide-y divide-slate-100">
        {col.steps.length === 0 ? (
          <p className="py-4 text-sm text-rose-700">
            {col.error || "No steps returned by this model."}
          </p>
        ) : (
          col.steps.map((step) => (
            <div key={step.stepNumber} className="py-5 first:pt-2 last:pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-900 font-mono text-xs font-bold text-white">
                    {step.stepNumber}
                  </span>
                  <div className="min-w-0 text-sm font-semibold text-slate-900 [&_.prose]:text-sm [&_.prose]:font-semibold [&_.prose_p]:m-0">
                    <MarkdownMath content={step.title} />
                  </div>
                </div>
                <StepBadge status={step.status} />
              </div>

              <div className="mt-3 pl-8">
                <MarkdownMath content={step.content} />
              </div>

              {step.status !== "correct" && step.statusNote && (
                <div
                  className={`mt-3 ml-8 rounded-lg border px-3 py-2 text-xs font-medium ${
                    step.status === "error"
                      ? "border-rose-200 bg-rose-50 text-rose-800"
                      : "border-amber-200 bg-amber-50 text-amber-800"
                  }`}
                >
                  {step.statusNote}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Final Answer */}
      <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/60 p-4">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-blue-900">
          Final Answer ({label})
        </p>
        <div className="mt-2">
          <MarkdownMath content={col.finalAnswer} />
        </div>
      </div>
    </div>
  );
}

function formatReportMarkdown(report: AuditReport): string {
  const lines: string[] = [
    `# ${report.title}`,
    `**Verdict:** ${report.verdict} | **Recommended:** ${report.recommendedChoice} | **Agreement:** ${report.agreementPercent}%`,
    "",
    report.summary,
    "",
    `## Model A (${report.modelA.modelLabel})`,
    ...report.modelA.steps.map(
      (s) => `${s.stepNumber}. **${s.title}** [${s.status}]: ${s.content}`
    ),
    `**Final Answer:** ${report.modelA.finalAnswer}`,
    "",
    `## Model B (${report.modelB.modelLabel})`,
    ...report.modelB.steps.map(
      (s) => `${s.stepNumber}. **${s.title}** [${s.status}]: ${s.content}`
    ),
    `**Final Answer:** ${report.modelB.finalAnswer}`,
    "",
    "## Recommended Answer",
    report.recommendedAnswer,
  ];
  return lines.join("\n");
}

export default function CheckWorkspacePage() {
  const [mode, setMode] = useState<AuditMode>("ask");
  const [presetId, setPresetId] = useState<
    "fast-groq" | "free-openrouter" | "custom"
  >("fast-groq");
  const [presets, setPresets] = useState<ModelPreset[]>(MODEL_PRESETS);
  const [availableModels, setAvailableModels] = useState<LiveModelOption[]>(
    CURATED_MODELS.map((m) => ({ ...m, available: true }))
  );
  const [modelsChecked, setModelsChecked] = useState(false);
  const [selectedModels, setSelectedModels] = useState<[string, string]>(
    MODEL_PRESETS[0].models
  );

  useEffect(() => {
    let active = true;
    fetch("/api/models")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.presets)) {
          setPresets(data.presets);
          const firstLive = data.presets.find(
            (p: ModelPreset) => p.id === "fast-groq"
          );
          if (firstLive?.models?.length === 2) {
            setSelectedModels(firstLive.models);
          }
        }
        if (Array.isArray(data.models)) {
          setAvailableModels(data.models);
        }
        setModelsChecked(true);
      })
      .catch(() => {
        if (active) setModelsChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const [submissionText, setSubmissionText] = useState(
    SAMPLE_PRESETS[0].submissionText
  );
  const [rubricText, setRubricText] = useState(SAMPLE_PRESETS[0].rubricText);
  const [showRubric, setShowRubric] = useState(false);
  const [inputCollapsed, setInputCollapsed] = useState(false);

  const [loading, setLoading] = useState(false);
  const [parsingPdf, setParsingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<AuditProgressState | null>(null);
  const [report, setReport] = useState<AuditReport | null>(null);
  const [activeTab, setActiveTab] = useState<ReportTab>("verdict");
  const [copied, setCopied] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSelectModelPreset = (
    id: "fast-groq" | "free-openrouter" | "custom"
  ) => {
    setPresetId(id);
    const found = presets.find((p) => p.id === id);
    if (found && id !== "custom") {
      setSelectedModels(found.models);
    }
  };

  const handleCustomModelChange = (slotIdx: 0 | 1, newModelId: string) => {
    setSelectedModels((prev) => {
      const next: [string, string] = [prev[0], prev[1]];
      next[slotIdx] = newModelId;
      return next;
    });
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setError(null);

    const lower = file.name.toLowerCase();
    const isPdf = lower.endsWith(".pdf") || file.type === "application/pdf";
    const isImage =
      file.type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(lower);

    if (isPdf || isImage) {
      setParsingPdf(true);
      try {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch(isImage ? "/api/parse-image" : "/api/parse-pdf", {
          method: "POST",
          body: form,
        });
        const data = await res.json();
        if (!res.ok) {
          setError(
            data?.message ||
              (isImage ? "Could not transcribe image." : "Could not extract text from PDF.")
          );
          return;
        }
        setSubmissionText(data.text);
        setUploadedFileName(
          isPdf && data.totalPages
            ? `${file.name} (${data.totalPages}p)`
            : `${file.name} (OCR)`
        );
      } catch {
        setError(
          isImage
            ? "Failed to upload and transcribe image."
            : "Failed to upload and parse PDF."
        );
      } finally {
        setParsingPdf(false);
      }
      return;
    }

    if (file.size > 200_000) {
      setError("Text/Markdown/LaTeX files must be under 200 KB.");
      return;
    }
    const text = await file.text();
    setSubmissionText(text.slice(0, 12_000));
    setUploadedFileName(file.name);
  };

  const runComparison = async () => {
    setLoading(true);
    setError(null);
    setReport(null);
    setInputCollapsed(true);
    setProgress(makeInitialProgress(selectedModels));

    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          selectedModels,
          submissionText,
          rubricText,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setError(errData?.message || `Request failed (HTTP ${res.status}).`);
        setInputCollapsed(false);
        return;
      }

      if (!res.body) {
        setError("Streaming response body missing.");
        setInputCollapsed(false);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";

        for (const chunk of parts) {
          const line = chunk.split("\n").find((l) => l.startsWith("data: "));
          if (!line) continue;
          const event = JSON.parse(line.slice(6)) as AuditSSEEvent;

          if (event.type === "progress") {
            setProgress((prev) => {
              const base = prev || makeInitialProgress(selectedModels);
              return {
                ...base,
                ...event.payload,
                models: event.payload.models
                  ? { ...base.models, ...event.payload.models }
                  : base.models,
                compare: event.payload.compare
                  ? { ...base.compare, ...event.payload.compare }
                  : base.compare,
                grounding: event.payload.grounding
                  ? { ...base.grounding, ...event.payload.grounding }
                  : base.grounding,
              };
            });
          } else if (event.type === "complete") {
            setReport(event.payload);
            setActiveTab("verdict");
          } else if (event.type === "error") {
            setError(event.payload.message);
            setInputCollapsed(false);
          }
        }
      }
    } catch {
      setError("Network error while running comparison.");
      setInputCollapsed(false);
    } finally {
      setLoading(false);
    }
  };

  const handleLoadSample = (sampleId: string) => {
    const found = SAMPLE_PRESETS.find((p) => p.id === sampleId);
    if (!found) return;
    setMode(found.mode);
    setSubmissionText(found.submissionText);
    setRubricText(found.rubricText);
    setUploadedFileName(null);
  };

  const handleCopyMarkdown = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(formatReportMarkdown(report));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2 font-semibold tracking-tight text-slate-900"
            >
              <img
                src="/logo.jpg"
                alt="ThesisLens logo"
                className="h-7 w-7 rounded-md border border-slate-200 object-cover"
              />
              <span>ThesisLens</span>
            </Link>
            <span className="hidden truncate rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-900 md:inline-flex">
              mathjs · OpenAlex Entailment · arXiv · Crossref
            </span>
          </div>
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Back to Overview</span>
            <span className="sm:hidden">Home</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 overflow-x-hidden px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="no-print flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Academic &amp; Claim Verification Workspace
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Verify STEM calculations &amp; SI units with mathjs, audit citations against OpenAlex abstracts, and cross-check steps across two models.
            </p>
          </div>
          {inputCollapsed && !loading && (
            <button
              type="button"
              onClick={() => setInputCollapsed(false)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
            >
              Edit Question / Models
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Input Section */}
        {!inputCollapsed && (
          <div className="no-print space-y-5">
            {/* Card 1: Choose 2 Models */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <Cpu className="h-3.5 w-3.5 text-blue-900" />
                  Choose 2 Models to Compare
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    modelsChecked
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {modelsChecked ? "✓ Endpoints Verified Live" : "Checking endpoints..."}
                </span>
              </div>

              <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                {presets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectModelPreset(p.id)}
                    className={`cursor-pointer rounded-xl border px-4 py-2.5 text-left text-xs font-semibold transition ${
                      presetId === p.id
                        ? "border-blue-900 bg-blue-50 text-blue-950"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>

              {presetId === "custom" ? (
                <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
                  {[0, 1].map((slot) => (
                    <div key={slot}>
                      <label className="block text-[11px] font-medium text-slate-500">
                        Model {slot === 0 ? "A" : "B"}
                      </label>
                      <select
                        value={selectedModels[slot]}
                        onChange={(e) =>
                          handleCustomModelChange(
                            slot as 0 | 1,
                            e.target.value
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                      >
                        {availableModels.map((m) => (
                          <option
                            key={m.id}
                            value={m.id}
                            disabled={!m.available}
                          >
                            {m.label} ({m.provider})
                            {!m.available ? ` — Unavailable (${m.reason})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs text-slate-500">
                  Comparing:{" "}
                  <span className="font-semibold text-slate-700">
                    Model A ({getModelLabel(selectedModels[0])})
                  </span>{" "}
                  vs{" "}
                  <span className="font-semibold text-slate-700">
                    Model B ({getModelLabel(selectedModels[1])})
                  </span>
                </p>
              )}
            </section>

            {/* Card 2: Mode, Samples, Question/Draft */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
                {(
                  [
                    { id: "ask", label: "Ask & Solve (STEM / Math)" },
                    { id: "citations", label: "Check Citations" },
                    { id: "audit", label: "Audit My Draft" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMode(item.id)}
                    className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold transition ${
                      mode === item.id
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-500">Try sample:</span>
                  {SAMPLE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleLoadSample(preset.id)}
                      className="cursor-pointer rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-900"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {uploadedFileName && (
                    <span className="max-w-[160px] truncate text-xs text-slate-500">
                      {uploadedFileName}
                    </span>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.tex,.csv,.json"
                    className="hidden"
                    onChange={(e) => void handleFileUpload(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    disabled={parsingPdf}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {parsingPdf ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    {parsingPdf ? "Extracting..." : "Upload PDF / Image / Text"}
                  </button>
                </div>
              </div>

              <textarea
                id="submission"
                rows={6}
                value={submissionText}
                onChange={(e) => setSubmissionText(e.target.value)}
                placeholder="Ask a math/STEM assignment question, paste claims to fact-check, or paste your draft..."
                className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50/40 p-4 text-sm leading-relaxed text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />

              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => setShowRubric((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  {showRubric ? "Hide" : "Add / Edit"} Rubric Criteria (Optional)
                  {showRubric ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
                {showRubric && (
                  <textarea
                    id="rubric"
                    rows={3}
                    value={rubricText}
                    onChange={(e) => setRubricText(e.target.value)}
                    placeholder="- State assumptions explicitly&#10;- Show all units"
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50/40 p-3 font-mono text-xs leading-relaxed text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                )}
              </div>

              {error && (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  {error}
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <span className="font-mono text-xs text-slate-400">
                  {submissionText.length} / 12000 chars
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSubmissionText("");
                      setUploadedFileName(null);
                      setError(null);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={
                      loading || parsingPdf || submissionText.trim().length < 20
                    }
                    onClick={() => void runComparison()}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-blue-900 px-5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Compare 2 Models
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Live Pipeline Animation */}
        {loading && progress && <LivePipelineCard progress={progress} />}

        {/* Side-by-Side Comparison Report */}
        {report && !loading && (
          <section className="space-y-5">
            {/* Summary Header */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold uppercase text-blue-900">
                      {report.title}
                    </span>
                    <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                      {report.executionMode === "live_ai"
                        ? "Live Parallel AI + Grounding"
                        : "Demo Mode + Live Grounding"}
                    </span>
                  </div>
                  <h2 className="mt-1.5 text-2xl font-bold text-slate-900">
                    {report.verdict}
                  </h2>
                  <div className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    <MarkdownMath content={report.summary} />
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-center">
                    <p className="font-mono text-[10px] uppercase text-slate-400">
                      Agreement
                    </p>
                    <p className="text-lg font-bold text-slate-900">
                      {report.agreementPercent}%
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-center">
                    <p className="font-mono text-[10px] uppercase text-emerald-700">
                      Best Pick
                    </p>
                    <p className="text-lg font-bold text-emerald-800">
                      {report.recommendedChoice}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-sm text-blue-950">
                <p className="font-semibold">Which Model to Trust &amp; Why</p>
                <div className="mt-1 text-blue-900">
                  <MarkdownMath content={report.comparisonNotes} />
                </div>
              </div>

              {/* Tabs & Actions */}
              <div className="no-print mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      {
                        id: "verdict",
                        label: "Verified Report",
                        icon: GitCompare,
                      },
                      {
                        id: "math-proofs",
                        label: `Math & Unit Proofs (${report.mathChecks?.length ?? 0})`,
                        icon: Calculator,
                      },
                      {
                        id: "sources",
                        label: `Academic Sources (${report.citations.length})`,
                        icon: CheckCircle2,
                      },
                      {
                        id: "side-by-side",
                        label: "Model Diff (2 Models)",
                        icon: Columns2,
                      },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          activeTab === tab.id
                            ? "border-blue-900 bg-blue-900 !text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyMarkdown()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy MD
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print / PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputCollapsed(false)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    New Question
                  </button>
                </div>
              </div>
            </div>

            {/* Tab 1: Side-by-Side Model A vs Model B */}
            {activeTab === "side-by-side" && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <ModelSolutionCard
                  label="Model A"
                  col={report.modelA}
                  isRecommended={
                    report.recommendedChoice === "Model A" ||
                    report.recommendedChoice === "Both Equal"
                  }
                  isSoloWinner={report.recommendedChoice === "Model A"}
                />
                <ModelSolutionCard
                  label="Model B"
                  col={report.modelB}
                  isRecommended={
                    report.recommendedChoice === "Model B" ||
                    report.recommendedChoice === "Both Equal"
                  }
                  isSoloWinner={report.recommendedChoice === "Model B"}
                />
              </div>
            )}

            {/* Tab 1 (Default): Unified Verified Report */}
            {activeTab === "verdict" && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-xs sm:p-6">
                  <h3 className="text-base font-bold text-slate-900">
                    Verified Solution &amp; Audit Summary
                  </h3>
                  <div className="mt-3">
                    <MarkdownMath content={report.recommendedAnswer} />
                  </div>
                </div>

                {/* Deterministic Math + Claim Entailment Quick Strip */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-slate-900">
                        Deterministic Math &amp; Units (mathjs)
                      </h4>
                      <button
                        type="button"
                        onClick={() => setActiveTab("math-proofs")}
                        className="cursor-pointer text-xs font-semibold text-blue-900 hover:underline"
                      >
                        Inspect ({report.mathChecks?.length ?? 0}) →
                      </button>
                    </div>
                    {!report.mathChecks || report.mathChecks.length === 0 ? (
                      <p className="mt-2 text-xs text-slate-500">
                        No numeric/unit equations detected in this submission.
                      </p>
                    ) : (
                      <div className="mt-3 space-y-2">
                        {report.mathChecks.slice(0, 3).map((chk, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"
                          >
                            <code className="truncate font-mono text-slate-800">
                              {chk.expression}
                            </code>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                chk.status === "verified"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-rose-50 text-rose-700"
                              }`}
                            >
                              {chk.status === "verified"
                                ? "Verified"
                                : chk.status === "unit_error"
                                  ? "Unit Error"
                                  : "Mismatch"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-slate-900">
                        Claim-vs-Abstract Entailment
                      </h4>
                      <button
                        type="button"
                        onClick={() => setActiveTab("sources")}
                        className="cursor-pointer text-xs font-semibold text-blue-900 hover:underline"
                      >
                        Inspect ({report.citations.length}) →
                      </button>
                    </div>
                    <div className="mt-3 space-y-2">
                      {report.citations.slice(0, 3).map((cit, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"
                        >
                          <span className="truncate font-medium text-slate-800">
                            {cit.matchedTitle || cit.claimOrCitation}
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              cit.entailment === "supported"
                                ? "bg-emerald-50 text-emerald-700"
                                : cit.entailment === "contradicted" ||
                                    cit.entailment === "unverified"
                                  ? "bg-rose-50 text-rose-700"
                                  : "bg-amber-50 text-amber-800"
                            }`}
                          >
                            {(cit.entailment || cit.status).replace(/_/g, " ")}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {report.comparisonRows.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
                    <h3 className="text-base font-bold text-slate-900">
                      Step-by-Step Rubric &amp; Model Alignment
                    </h3>
                    <div className="mt-4 divide-y divide-slate-100">
                      {report.comparisonRows.map((row) => (
                        <div
                          key={row.stepNumber}
                          className="flex flex-col justify-between gap-2 py-3.5 sm:flex-row sm:items-center"
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {row.stepNumber}. {row.topic}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-600">
                              {row.explanation}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                              row.outcome === "both_correct"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : row.outcome === "disagree"
                                ? "border-rose-200 bg-rose-50 text-rose-700"
                                : "border-amber-200 bg-amber-50 text-amber-800"
                            }`}
                          >
                            {row.outcome === "both_correct"
                              ? "Both Correct"
                              : row.outcome === "missing_in_a"
                              ? "Missing in Model A"
                              : row.outcome === "missing_in_b"
                              ? "Missing in Model B"
                              : "Models Disagree"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tab 2.5: Deterministic Math & Unit Proofs */}
            {activeTab === "math-proofs" && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Deterministic Math &amp; Unit Verification (mathjs)
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Expressions and SI/engineering units extracted from the submission and verified deterministically—independent of LLM consensus.
                    </p>
                  </div>
                </div>
                {(!report.mathChecks || report.mathChecks.length === 0) ? (
                  <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                    No concrete numeric or unit-bearing equations were detected for deterministic evaluation in this prompt.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {report.mathChecks.map((chk, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <code className="max-w-full overflow-x-auto break-words rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-900">
                            {chk.expression}
                          </code>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              chk.status === "verified"
                                ? "bg-emerald-50 text-emerald-700"
                                : chk.status === "unit_error" ||
                                    chk.status === "numeric_mismatch"
                                  ? "bg-rose-50 text-rose-700"
                                  : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {chk.status === "verified"
                              ? "Verified"
                              : chk.status === "unit_error"
                                ? "Unit Error"
                                : chk.status === "numeric_mismatch"
                                  ? "Numeric Mismatch"
                                  : "Unparsed"}
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-slate-700">{chk.note}</p>
                        {chk.computedValue && (
                          <p className="mt-1 font-mono text-[11px] text-slate-500">
                            Computed LHS: {chk.computedValue}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab 3: Live Academic Grounding */}
            {activeTab === "sources" && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <h3 className="text-base font-bold text-slate-900">
                  Live Academic Index &amp; Claim-vs-Abstract Entailment (OpenAlex · arXiv · Crossref)
                </h3>
                <div className="mt-4 space-y-3">
                  {report.citations.map((cit, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-blue-900">
                          {cit.sourceProvider}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {cit.entailment && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                cit.entailment === "supported"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : cit.entailment === "contradicted" ||
                                      cit.entailment === "unverified"
                                    ? "bg-rose-50 text-rose-700"
                                    : "bg-amber-50 text-amber-800"
                              }`}
                            >
                              Entailment: {cit.entailment.replace(/_/g, " ")}
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              cit.status === "verified"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-800"
                            }`}
                          >
                            {cit.status === "verified" && (
                              <CheckCircle2 className="h-3 w-3" />
                            )}
                            {cit.status}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Query: {cit.claimOrCitation}
                      </p>
                      {cit.matchedTitle && (
                        <p className="mt-1 text-sm font-medium text-slate-900">
                          {cit.matchedTitle}{" "}
                          {cit.matchedYear ? `(${cit.matchedYear})` : ""}
                        </p>
                      )}
                      {cit.entailmentReason && (
                        <p className="mt-1.5 text-xs font-medium text-slate-700">
                          {cit.entailmentReason}
                        </p>
                      )}
                      {cit.abstractSnippet && (
                        <blockquote className="mt-2 border-l-2 border-blue-200 pl-3 text-xs italic text-slate-600">
                          &ldquo;{cit.abstractSnippet}&rdquo;
                        </blockquote>
                      )}
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-600">{cit.note}</span>
                        {cit.sourceUrl && (
                          <a
                            href={cit.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-blue-800 hover:underline"
                          >
                            Source <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
