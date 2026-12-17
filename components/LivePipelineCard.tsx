"use client";

import { CheckCircle2, Cpu, Loader2, Search, ShieldCheck, XCircle } from "lucide-react";
import { getModelLabel } from "@/lib/ai/catalog";
import type { AuditProgressState, StepExecStatus } from "@/lib/contracts/audit";

function StatusIcon({ status }: { status: StepExecStatus }) {
  if (status === "completed") {
    return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
  }
  if (status === "failed") {
    return <XCircle className="h-4 w-4 text-rose-600" />;
  }
  if (status === "running") {
    return <Loader2 className="h-4 w-4 animate-spin text-blue-600" />;
  }
  return <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />;
}

export function LivePipelineCard({ progress }: { progress: AuditProgressState }) {
  const stageIndex =
    progress.stage === "stage_1_models"
      ? 1
      : progress.stage === "stage_2_compare"
      ? 2
      : 3;

  const pct =
    progress.compare.status === "completed" &&
    progress.grounding.OpenAlex.status === "completed"
      ? 100
      : stageIndex === 1
      ? 35
      : stageIndex === 2
      ? 70
      : 90;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-blue-900">
            Side-by-Side Comparison Pipeline
          </p>
          <h2 className="mt-1 text-xl font-bold text-slate-900">
            Generating independent solutions &amp; checking missing steps...
          </h2>
        </div>
        <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 font-mono text-xs font-semibold text-blue-900">
          Stage {stageIndex} / 3 · {pct}%
        </span>
      </div>

      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-blue-900 transition-all duration-500 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Stage 1: 2 Parallel Models */}
      <div className="mt-6">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <Cpu className="h-3.5 w-3.5 text-blue-900" />
          Stage 1 · 2 Models Solving in Parallel
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {progress.selectedModels.map((modelId, idx) => {
            const st = progress.models[modelId] || { status: "pending" };
            return (
              <div
                key={modelId}
                className={`rounded-xl border p-4 transition-all ${
                  st.status === "running"
                    ? "border-blue-300 bg-blue-50/50"
                    : st.status === "completed"
                    ? "border-emerald-200 bg-emerald-50/40"
                    : st.status === "failed"
                    ? "border-rose-200 bg-rose-50/40"
                    : "border-slate-200 bg-slate-50/50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-slate-900">
                    Model {idx === 0 ? "A" : "B"}: {getModelLabel(modelId)}
                  </span>
                  <StatusIcon status={st.status} />
                </div>
                <p className="mt-1.5 font-mono text-xs text-slate-500">
                  {st.status === "running" && "Solving step by step..."}
                  {st.status === "completed" &&
                    `Completed (${((st.latencyMs || 0) / 1000).toFixed(1)}s)`}
                  {st.status === "failed" && (st.error || "Failed")}
                  {st.status === "pending" && "Queued"}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Stage 2 & Stage 3 */}
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-900" />
              Stage 2 · Compare Steps &amp; Errors
            </div>
            <StatusIcon status={progress.compare.status} />
          </div>
          <p className="mt-2 text-xs text-slate-600">
            {progress.compare.status === "completed"
              ? `Comparison complete (${progress.compare.agreementPercent ?? 0}% agreement).`
              : progress.compare.status === "running"
              ? "Checking missing assumptions & wrong steps..."
              : "Waiting for both models..."}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <Search className="h-3.5 w-3.5 text-blue-900" />
              Stage 3 · Live Academic Grounding
            </div>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {(["OpenAlex", "arXiv", "Crossref"] as const).map((provider) => {
              const g = progress.grounding[provider];
              return (
                <div
                  key={provider}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                >
                  <StatusIcon status={g.status} />
                  <span>{provider}</span>
                  {g.status === "completed" && (
                    <span className="font-mono text-[11px] text-slate-400">
                      ({g.matches ?? 0})
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
