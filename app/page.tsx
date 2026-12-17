import Link from "next/link";
import { ArrowRight, CheckCircle2, FileSearch, ShieldAlert, Sparkles } from "lucide-react";
import { StatusPill } from "@/components/StatusPill";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight text-slate-900">
            <img
              src="/logo.jpg"
              alt="ThesisLens logo"
              className="h-8 w-8 rounded-lg border border-slate-200 object-cover"
            />
            <span className="text-lg">ThesisLens</span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <a href="#what-we-check" className="hover:text-slate-900">
              What we check
            </a>
            <a href="#sample-report" className="hover:text-slate-900">
              Sample report
            </a>
            <a href="#how-it-works" className="hover:text-slate-900">
              How it works
            </a>
          </nav>

          <Link
            href="/check"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-800"
          >
            Audit a draft
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-6 pb-20 pt-16 md:pt-24">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-900">
              <Sparkles className="h-3.5 w-3.5" />
              Independent Academic &amp; Claim Verification Engine
            </div>
            <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              Verify math, units, and citations{" "}
              <span className="text-blue-900">before you submit.</span>
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600">
              Every semester, students and researchers lose marks and face desk rejections
              for the exact same hidden reasons: an AI derivation that skipped a boundary
              assumption, a silent SI unit slip, or a real DOI paired with a claim the
              paper never made. Upload a PDF, photo/screenshot, or draft—ThesisLens runs
              deterministic{" "}
              <span className="font-medium text-slate-800">mathjs</span> unit proofs and{" "}
              <span className="font-medium text-slate-800">OpenAlex abstract entailment</span>{" "}
              before you submit.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href="/check"
                className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800"
              >
                Start free audit (no login)
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#sample-report"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                View sample report
              </a>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Built-in 1-click samples included. Test the full audit flow in under 30 seconds.
            </p>
          </div>

          {/* Hero Preview Card */}
          <div className="lg:col-span-5">
            <div className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                    TL / AUDIT BRIEF
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900">
                    Transmission Line Derivation
                  </p>
                </div>
                <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                  68 / 100 · Revise
                </span>
              </div>

              <div className="mt-4 space-y-3 text-sm">
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5">
                  <span className="font-medium text-slate-700">mathjs: √(250 nH/m / 100 pF/m) = 50 Ω</span>
                  <StatusPill status="verified" />
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5">
                  <span className="font-medium text-slate-700">Lossless conditions (R=0, G=0)</span>
                  <StatusPill status="missing_step" />
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5">
                  <span className="font-medium text-slate-700">OpenAlex abstract entailment check</span>
                  <StatusPill status="follow_up" />
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/70 p-3.5 text-xs text-blue-950">
                <span className="font-semibold">Recommended next fix:</span> Replace 20%
                reflected power with |Γ|² = (0.2)² = 4% and state R = G = 0 explicitly.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* What We Check */}
      <section id="what-we-check" className="border-t border-slate-200 bg-white py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-blue-900">
              Why drafts lose marks
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Three silent gaps generic AI chat misses.
            </h2>
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-900">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">
                01 · Deterministic Unit &amp; Math Errors
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Two LLMs can agree on a wrong unit conversion. Our{" "}
                <code className="font-mono text-xs">mathjs</code> engine evaluates
                equations and SI dimensions deterministically to catch unit and numeric slips.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-900">
                <FileSearch className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">
                02 · Ghost &amp; Misattributed Citations
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Existence isn&apos;t enough. We reconstruct OpenAlex CC0 abstracts and
                query arXiv &amp; Crossref to check whether the cited paper actually supports your claim.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-900">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">
                03 · Missing Rubric Steps
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Cross-check derivations against your marking rubric to flag omitted
                boundary conditions, method-mark gaps, and line-level fixes before submitting.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-t border-slate-200 bg-slate-50 py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-blue-900">
              How it works
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              A clear path from draft to verified submission.
            </h2>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-4">
            {[
              {
                num: "01",
                title: "Paste draft, PDF or photo",
                desc: "Drop in a derivation, upload a PDF or assignment photo (OCR), plus optional rubric.",
              },
              {
                num: "02",
                title: "Cross-model & rubric audit",
                desc: "Two independent models surface missing assumptions, skipped steps, and rubric gaps.",
              },
              {
                num: "03",
                title: "Deterministic math & abstract check",
                desc: "mathjs verifies SI units & numbers while OpenAlex abstracts test claim entailment.",
              },
              {
                num: "04",
                title: "Fix with verifiable proof",
                desc: "Inspect computed LHS proofs, abstract quotes, and your #1 recommended fix.",
              },
            ].map((step) => (
              <div
                key={step.num}
                className="rounded-2xl border border-slate-200 bg-white p-6"
              >
                <span className="font-mono text-xs font-bold text-blue-900">
                  {step.num}
                </span>
                <h3 className="mt-3 text-base font-semibold text-slate-900">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Sample Report */}
      <section id="sample-report" className="border-t border-slate-200 bg-white py-20">
        <div className="mx-auto max-w-4xl px-6">
          <div className="text-center">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-blue-900">
              Deliverable Preview
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Example: Pre-Submission Audit Report
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Illustrative structure showing how ThesisLens grades readiness and flags gaps.
            </p>
          </div>

          <div className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-lg shadow-slate-200/50 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
              <div>
                <p className="font-mono text-xs uppercase text-slate-400">
                  VERDICT
                </p>
                <h3 className="mt-1 text-xl font-bold text-slate-900">
                  Revise Before Submitting
                </h3>
              </div>
              <div className="text-right">
                <p className="font-mono text-xs uppercase text-slate-400">
                  READINESS SCORE
                </p>
                <p className="mt-1 text-2xl font-bold text-amber-700">68 / 100</p>
              </div>
            </div>

            <div className="mt-6 divide-y divide-slate-100">
              <div className="flex flex-col justify-between gap-2 py-3.5 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Characteristic impedance calculation
                  </p>
                  <p className="text-xs text-slate-600">
                    Z₀ = √(250 nH / 100 pF) = 50 Ω is dimensionally and numerically exact.
                  </p>
                </div>
                <StatusPill status="verified" />
              </div>

              <div className="flex flex-col justify-between gap-2 py-3.5 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Lossless assumption omitted
                  </p>
                  <p className="text-xs text-slate-600">
                    Dropped R and G without stating R = 0, G = 0 (worth 25 rubric points).
                  </p>
                </div>
                <StatusPill status="missing_step" />
              </div>

              <div className="flex flex-col justify-between gap-2 py-3.5 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Reflected power formula error
                  </p>
                  <p className="text-xs text-slate-600">
                    Claimed 20% reflected power using |Γ| = 0.2 instead of |Γ|² = 0.04 (4%).
                  </p>
                </div>
                <StatusPill status="follow_up" />
              </div>
            </div>

            <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-xl border border-blue-100 bg-blue-50 p-4 sm:flex-row sm:items-center">
              <p className="text-sm text-blue-950">
                <span className="font-semibold">Ready to test on your own draft?</span>{" "}
                Run this exact sample or paste your own assignment in the workspace.
              </p>
              <Link
                href="/check"
                className="shrink-0 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Open Live Auditor →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-slate-50 py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 text-xs text-slate-500 sm:flex-row">
          <p>ThesisLens · Built for Zura Hack: Beta Edition (Track 01: AI &amp; Agents)</p>
          <p>Audits assist academic review and do not replace instructor grading.</p>
        </div>
      </footer>
    </div>
  );
}
