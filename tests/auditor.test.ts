import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { extractAndRepairJson } from "@/lib/ai/jsonRepair";
import { SAMPLE_PRESETS } from "@/lib/samples/presets";
import { MODEL_PRESETS } from "@/lib/ai/catalog";
import { POST as postAudit } from "@/app/api/audit/route";
import { GET as getHealth } from "@/app/api/health/route";
import { GET as getModels } from "@/app/api/models/route";
import { POST as postParsePdf } from "@/app/api/parse-pdf/route";
import { POST as postParseImage } from "@/app/api/parse-image/route";
import {
  extractAndVerifyEquations,
  verifyEquationPair,
} from "@/lib/verification/mathCheck";
import {
  evaluateClaimAgainstAbstractDeterministic,
  reconstructOpenAlexAbstract,
} from "@/lib/grounding/academic";

describe("JSON Repair for LaTeX & LLM Outputs", () => {
  it("repairs unescaped LaTeX backslashes, code fences, and trailing commas", () => {
    const raw = `\`\`\`json
{
  "title": "Transmission Line Audit",
  "formula": "Z_0 = \\sqrt{L/C} \\approx 50 \\Omega",
}
\`\`\``;

    const parsed = extractAndRepairJson(raw) as {
      title: string;
      formula: string;
    };
    expect(parsed.title).toBe("Transmission Line Audit");
    expect(parsed.formula).toContain("\\sqrt{L/C}");
    expect(parsed.formula).toContain("\\Omega");
  });
});

describe("RubricCheck 2-Model Side-by-Side Pipeline & PDF Endpoint", () => {
  const origGroq = process.env.GROQ_API_KEY;
  const origOpenRouter = process.env.OPENROUTER_API_KEY;

  beforeEach(() => {
    delete process.env.GROQ_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (origGroq !== undefined) process.env.GROQ_API_KEY = origGroq;
    if (origOpenRouter !== undefined)
      process.env.OPENROUTER_API_KEY = origOpenRouter;
  });

  it("returns 200 on GET /api/health", async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.groundingSources).toEqual(["OpenAlex", "arXiv", "Crossref"]);
  });

  it("checks live model availability on GET /api/models", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            data: [{ id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free" }],
          }),
          { status: 200 }
        )
      )
    );
    const res = await getModels();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(Array.isArray(body.models)).toBe(true);
    expect(Array.isArray(body.presets)).toBe(true);
  });

  it("returns 400 INVALID_INPUT for short submissions", async () => {
    const req = new NextRequest("http://localhost:3000/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "ask", submissionText: "too short" }),
    });
    const res = await postAudit(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("INVALID_INPUT");
  });

  it("returns 400 when /api/parse-pdf receives no file", async () => {
    const form = new FormData();
    const req = new NextRequest("http://localhost:3000/api/parse-pdf", {
      method: "POST",
      body: form,
    });
    const res = await postParsePdf(req);
    expect(res.status).toBe(400);
  });

  it("returns 400 when /api/parse-image receives no file or unsupported format", async () => {
    const emptyForm = new FormData();
    const emptyReq = new NextRequest("http://localhost:3000/api/parse-image", {
      method: "POST",
      body: emptyForm,
    });
    const emptyRes = await postParseImage(emptyReq);
    expect(emptyRes.status).toBe(400);

    const badForm = new FormData();
    badForm.append(
      "file",
      new File(["hello"], "notes.txt", { type: "text/plain" })
    );
    const badReq = new NextRequest("http://localhost:3000/api/parse-image", {
      method: "POST",
      body: badForm,
    });
    const badRes = await postParseImage(badReq);
    expect(badRes.status).toBe(400);
  });

  it("streams SSE progress and side-by-side Model A vs Model B report", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            results: [
              {
                title: "Transmission Line Theory and Characteristic Impedance",
                publication_year: 2021,
                doi: "https://doi.org/10.1000/example",
              },
            ],
          }),
          { status: 200 }
        )
      )
    );

    const stem = SAMPLE_PRESETS[0];
    const twoModels = MODEL_PRESETS[0].models;
    const req = new NextRequest("http://localhost:3000/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: stem.mode,
        selectedModels: twoModels,
        submissionText: stem.submissionText,
        rubricText: stem.rubricText,
      }),
    });

    const res = await postAudit(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/event-stream");

    const sseText = await res.text();
    expect(sseText).toContain('"stage":"stage_1_models"');
    expect(sseText).toContain('"stage":"stage_2_compare"');
    expect(sseText).toContain('"stage":"stage_3_grounding"');
    expect(sseText).toContain('"type":"complete"');

    const completeLine = sseText
      .split("\n")
      .find((l) => l.includes('"type":"complete"'));
    expect(completeLine).toBeTruthy();

    const event = JSON.parse(completeLine!.replace(/^data:\s*/, ""));
    const report = event.payload;
    expect(report.selectedModels).toEqual(twoModels);
    expect(report.executionMode).toBe("demo_fallback");
    expect(report.recommendedChoice).toBe("Model A");
    expect(report.modelA.steps.length).toBeGreaterThan(0);
    expect(report.modelB.missingSteps.length).toBeGreaterThan(0);
    expect(report.modelB.wrongSteps.length).toBeGreaterThan(0);
    expect(report.comparisonRows.length).toBe(3);
    expect(report.citations.length).toBeGreaterThan(0);
    expect(Array.isArray(report.mathChecks)).toBe(true);
    expect(report.mathChecks.length).toBeGreaterThan(0);
  });
});

describe("Deterministic Math & Unit Verifier (mathjs)", () => {
  it("verifies valid unit-bearing impedance calculation", () => {
    const res = verifyEquationPair(
      "sqrt((250e-9 H/m) / (100e-12 F/m)) = 50 ohm",
      "sqrt((250e-9 H/m) / (100e-12 F/m))",
      "50 ohm"
    );
    expect(res.status).toBe("verified");
  });

  it("catches dimensional/unit errors deterministically", () => {
    const res = verifyEquationPair("5 m + 2 s = 7 m", "5 m + 2 s", "7 m");
    expect(res.status).toBe("unit_error");
  });

  it("catches numeric mismatches deterministically", () => {
    const res = verifyEquationPair(
      "(75 - 50)/(75 + 50) = 0.25",
      "(75 - 50)/(75 + 50)",
      "0.25"
    );
    expect(res.status).toBe("numeric_mismatch");
    expect(res.computedValue).toBe("0.2");
  });

  it("extracts and verifies equations from multi-line prose without false-positive unit errors on English conjunctions", () => {
    const checks = extractAndVerifyEquations(
      "Step 1: (75 - 50)/(75 + 50) = 0.20\nStep 2: 5 m + 2 s = 7 m\nFor a lossless line, $R = 0\\,\\Omega/\\text{m}$ and the shunt conductance $G = 0\\,\\text{S/m}$. Also $Z_L = 75\\,\\Omega$ and $Z_0 = 50\\,\\Omega$."
    );
    expect(checks.some((c) => c.status === "verified")).toBe(true);
    expect(checks.some((c) => c.status === "unit_error")).toBe(true);
    expect(checks.some((c) => c.expression.includes("shunt conductance"))).toBe(false);
    expect(checks.some((c) => c.expression.includes("Z_0"))).toBe(false);
  });
});

describe("OpenAlex Abstract Reconstruction & Claim Entailment", () => {
  it("reconstructs OpenAlex abstract_inverted_index accurately", () => {
    const abstract = reconstructOpenAlexAbstract({
      The: [0],
      Transformer: [1],
      relies: [2],
      solely: [3],
      on: [4],
      attention: [5],
      mechanisms: [6],
    });
    expect(abstract).toBe("The Transformer relies solely on attention mechanisms");
  });

  it("flags polarity contradiction and missing abstract honestly", () => {
    const contradicted = evaluateClaimAgainstAbstractDeterministic(
      "Transformer does not use attention mechanisms",
      "The Transformer model relies solely on self-attention mechanisms to compute representations without recurrence."
    );
    expect(contradicted.entailment).toBe("contradicted");

    const missing = evaluateClaimAgainstAbstractDeterministic(
      "Attention is all you need",
      ""
    );
    expect(missing.entailment).toBe("abstract_unavailable");
  });
});
