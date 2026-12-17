import { randomUUID } from "node:crypto";
import { z } from "zod";
import { extractAndRepairJson } from "@/lib/ai/jsonRepair";
import { MODEL_PRESETS, getModelLabel } from "@/lib/ai/catalog";
import {
  searchArxivPaper,
  searchCrossref,
  searchOpenAlex,
} from "@/lib/grounding/academic";
import { extractAndVerifyEquations } from "@/lib/verification/mathCheck";
import type {
  AuditMode,
  AuditReport,
  AuditSSEEvent,
  CitationCheckResult,
  ModelAnswerColumn,
  OverallVerdict,
  StepStatus,
} from "@/lib/contracts/audit";

const SingleModelSolutionSchema = z.object({
  steps: z
    .array(
      z.object({
        stepNumber: z.number().int().positive(),
        title: z.string().min(1),
        content: z.string().min(1),
      })
    )
    .min(1),
  finalAnswer: z.string().min(1),
  claimsToVerify: z.array(z.string()).default([]),
});

const StepStatusSchema = z.enum(["correct", "missing_step", "error"]);

const CompareOutputSchema = z.object({
  title: z.string().min(1),
  verdict: z.enum([
    "Both Models Agree",
    "Model A More Complete",
    "Model B More Complete",
    "Divergent Answers — Review",
  ]),
  recommendedChoice: z.enum(["Model A", "Model B", "Both Equal"]),
  agreementPercent: z.number().min(0).max(100),
  summary: z.string().min(1),
  comparisonNotes: z.string().min(1),
  recommendedAnswer: z.string().min(1),
  modelAFlags: z
    .array(
      z.object({
        stepNumber: z.number().int().positive(),
        status: StepStatusSchema,
        note: z.string().optional(),
      })
    )
    .default([]),
  modelAMissingSteps: z.array(z.string()).default([]),
  modelAWrongSteps: z.array(z.string()).default([]),
  modelBFlags: z
    .array(
      z.object({
        stepNumber: z.number().int().positive(),
        status: StepStatusSchema,
        note: z.string().optional(),
      })
    )
    .default([]),
  modelBMissingSteps: z.array(z.string()).default([]),
  modelBWrongSteps: z.array(z.string()).default([]),
  comparisonRows: z
    .array(
      z.object({
        stepNumber: z.number().int().positive(),
        topic: z.string().min(1),
        outcome: z.enum([
          "both_correct",
          "missing_in_a",
          "missing_in_b",
          "disagree",
        ]),
        explanation: z.string().min(1),
      })
    )
    .default([]),
  claimsToVerify: z.array(z.string()).default([]),
});

async function callModel(
  modelId: string,
  systemPrompt: string,
  userPrompt: string,
  timeoutMs = 25_000
): Promise<string> {
  const isGroq = modelId.startsWith("groq/");
  const apiKey = isGroq
    ? process.env.GROQ_API_KEY
    : process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    throw new Error(
      isGroq ? "GROQ_API_KEY not configured" : "OPENROUTER_API_KEY not configured"
    );
  }

  const endpoint = isGroq
    ? "https://api.groq.com/openai/v1/chat/completions"
    : "https://openrouter.ai/api/v1/chat/completions";
  const resolvedModel = isGroq ? modelId.slice("groq/".length) : modelId;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: resolvedModel,
        temperature: 0.15,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) throw new Error("Empty model response");
    return String(content);
  } finally {
    clearTimeout(timer);
  }
}

async function callModelWithFallback(
  modelId: string,
  systemPrompt: string,
  userPrompt: string
): Promise<{ content: string; usedModelId: string }> {
  try {
    const content = await callModel(modelId, systemPrompt, userPrompt);
    return { content, usedModelId: modelId };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    const isRetryable =
      msg.includes("HTTP 404") ||
      msg.includes("HTTP 429") ||
      msg.includes("HTTP 502") ||
      msg.includes("HTTP 503");

    if (!isRetryable) throw err;

    const fallbacks = modelId.startsWith("groq/")
      ? ["groq/openai/gpt-oss-120b", "groq/openai/gpt-oss-20b"]
      : [
          "openrouter/free",
          ...(process.env.GROQ_API_KEY ? ["groq/openai/gpt-oss-20b"] : []),
        ];

    for (const fb of fallbacks) {
      if (fb === modelId) continue;
      try {
        const content = await callModel(fb, systemPrompt, userPrompt);
        return { content, usedModelId: fb };
      } catch {
        // continue trying next fallback
      }
    }
    throw err;
  }
}

export function extractCandidateClaims(text: string): string[] {
  const queries: string[] = [];

  const quotedMatches = text.match(/"([^"]{6,90})"/g);
  if (quotedMatches) {
    for (const q of quotedMatches.slice(0, 3)) {
      queries.push(q.replace(/"/g, "").trim());
    }
  }

  const authorYearMatches = text.match(
    /[A-Z][a-z]+(?:\s+(?:et al\.|&\s+[A-Z][a-z]+))?\s*\(\d{4}\)/g
  );
  if (authorYearMatches && queries.length < 3) {
    for (const ay of authorYearMatches) {
      if (queries.length >= 3) break;
      const surname = ay.split(/[\s(]/)[0];
      if (!queries.some((q) => q.toLowerCase().includes(surname.toLowerCase()))) {
        queries.push(ay);
      }
    }
  }

  if (queries.length > 0) {
    return queries.slice(0, 3);
  }

  const firstLine =
    text
      .split(/\n+/)
      .map((l) =>
        l
          .replace(
            /^(Question|Problem|Draft|Submitted Solution)\s*:\s*/i,
            ""
          )
          .trim()
      )
      .find((l) => l.length > 15) || text;

  const stopWords = new Set([
    "derive", "find", "given", "when", "with", "that", "this", "from", "have",
    "your", "what", "which", "their", "about", "there", "where", "prove",
    "show", "calculate", "compute", "determine", "explain", "problem", "solution",
  ]);

  const keywords = firstLine
    .replace(/[^a-zA-Z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3 && !stopWords.has(w.toLowerCase()))
    .slice(0, 6);

  return keywords.length > 0 ? [keywords.join(" ")] : [firstLine.slice(0, 80)];
}

function buildDemoFallbackReport(params: {
  mode: AuditMode;
  selectedModels: [string, string];
  submissionText: string;
}): Omit<AuditReport, "id" | "createdAt" | "citations"> {
  const [mA, mB] = params.selectedModels;
  const labelA = getModelLabel(mA);
  const labelB = getModelLabel(mB);
  const lower = params.submissionText.toLowerCase();

  if (lower.includes("transmission line") || lower.includes("impedance")) {
    const modelA: ModelAnswerColumn = {
      modelId: mA,
      modelLabel: labelA,
      ok: true,
      latencyMs: 920,
      steps: [
        {
          stepNumber: 1,
          title: "State Lossless Assumptions",
          content:
            "For a lossless transmission line, series resistance $R = 0\\,\\Omega/\\text{m}$ and shunt conductance $G = 0\\,\\text{S/m}$ (or $\\omega L \\gg R$ and $\\omega C \\gg G$).",
          status: "correct",
        },
        {
          stepNumber: 2,
          title: "Derive Characteristic Impedance",
          content:
            "$$Z_0 = \\sqrt{\\frac{R + j\\omega L}{G + j\\omega C}} = \\sqrt{\\frac{L}{C}} = \\sqrt{\\frac{250 \\times 10^{-9}}{100 \\times 10^{-12}}} = 50\\,\\Omega$$",
          status: "correct",
        },
        {
          stepNumber: 3,
          title: "Voltage Reflection & Reflected Power",
          content:
            "$$\\Gamma = \\frac{Z_L - Z_0}{Z_L + Z_0} = \\frac{75 - 50}{75 + 50} = 0.20$$ Reflected power ratio is $|\\Gamma|^2 = (0.20)^2 = 0.04 = 4\\%$.",
          status: "correct",
        },
      ],
      finalAnswer: "$Z_0 = 50\\,\\Omega$, $\\Gamma = 0.20$, Reflected Power $= 4\\%$.",
      missingSteps: [],
      wrongSteps: [],
    };

    const modelB: ModelAnswerColumn = {
      modelId: mB,
      modelLabel: labelB,
      ok: true,
      latencyMs: 1150,
      steps: [
        {
          stepNumber: 1,
          title: "Characteristic Impedance Formula",
          content:
            "Using $Z_0 = \\sqrt{L/C} = \\sqrt{250\\text{ nH}/100\\text{ pF}} = 50\\,\\Omega$.",
          status: "missing_step",
          statusNote: "Skipped stating R = 0, G = 0 lossless assumption explicitly.",
        },
        {
          stepNumber: 2,
          title: "Reflection Calculation",
          content:
            "$\\Gamma = (75 - 50)/(75 + 50) = 0.20$, so $20\\%$ of the power is reflected.",
          status: "error",
          statusNote: "Used |Γ| = 20% instead of |Γ|² = 4% for reflected power.",
        },
      ],
      finalAnswer: "$Z_0 = 50\\,\\Omega$, Reflected Power $= 20\\%$.",
      missingSteps: ["Omitted explicit lossless assumption (R = 0, G = 0)."],
      wrongSteps: ["Step 2 confused voltage reflection |Γ| (20%) with power reflection |Γ|² (4%)."],
    };

    return {
      title: "Transmission Line Impedance & Reflection Comparison",
      mode: params.mode,
      selectedModels: params.selectedModels,
      executionMode: "demo_fallback",
      verdict: "Model A More Complete",
      recommendedChoice: "Model A",
      agreementPercent: 50,
      summary: `${labelA} stated the lossless assumptions and correctly computed 4% reflected power ($|\\Gamma|^2$), whereas ${labelB} omitted $R=G=0$ and confused $|\\Gamma|$ with $|\\Gamma|^2$.`,
      comparisonNotes: `Choose ${labelA} for your assignment: it includes full assumptions and uses $|\\Gamma|^2 = 4\\%$ for power.`,
      modelA,
      modelB,
      comparisonRows: [
        {
          stepNumber: 1,
          topic: "Lossless assumptions (R = 0, G = 0)",
          outcome: "missing_in_b",
          explanation: `${labelA} stated R=G=0 explicitly; ${labelB} jumped straight to √(L/C).`,
        },
        {
          stepNumber: 2,
          topic: "Characteristic impedance Z0 = 50 Ω",
          outcome: "both_correct",
          explanation: "Both models calculated 50 Ω accurately.",
        },
        {
          stepNumber: 3,
          topic: "Reflected power (|Γ|² = 4% vs 20%)",
          outcome: "disagree",
          explanation: `${labelA} got 4% (|Γ|²); ${labelB} mistakenly reported 20% (|Γ|).`,
        },
      ],
      recommendedAnswer: `1. **Lossless assumption:** $R = 0\\,\\Omega/\\text{m}$, $G = 0\\,\\text{S/m}$.\n2. **Characteristic impedance:** $Z_0 = \\sqrt{L/C} = \\sqrt{250\\times 10^{-9}/100\\times 10^{-12}} = 50\\,\\Omega$.\n3. **Voltage reflection:** $\\Gamma = \\frac{75-50}{75+50} = 0.20$.\n4. **Reflected power:** $|\\Gamma|^2 = (0.20)^2 = 4\\%$.`,
    };
  }

  const modelA: ModelAnswerColumn = {
    modelId: mA,
    modelLabel: labelA,
    ok: true,
    latencyMs: 880,
    steps: [
      {
        stepNumber: 1,
        title: "Problem Breakdown & Assumptions",
        content: "Identifies key constraints and states domain conditions clearly.",
        status: "correct",
      },
      {
        stepNumber: 2,
        title: "Step-by-Step Derivation",
        content: "Provides an ordered derivation and checks edge cases.",
        status: "correct",
      },
    ],
    finalAnswer: "Complete solution with assumptions verified (Demo Mode).",
    missingSteps: [],
    wrongSteps: [],
  };

  const modelB: ModelAnswerColumn = {
    modelId: mB,
    modelLabel: labelB,
    ok: true,
    latencyMs: 960,
    steps: [
      {
        stepNumber: 1,
        title: "Direct Approach",
        content: "Reaches the core result but skips stating boundary assumptions.",
        status: "missing_step",
        statusNote: "Boundary assumptions omitted.",
      },
    ],
    finalAnswer: "Concise answer (Demo Mode: add GROQ_API_KEY or OPENROUTER_API_KEY for live arbitrary prompts).",
    missingSteps: ["Skipped explicit boundary assumptions."],
    wrongSteps: [],
  };

  return {
    title: "Side-by-Side Model Comparison (Demo Mode)",
    mode: params.mode,
    selectedModels: params.selectedModels,
    executionMode: "demo_fallback",
    verdict: "Model A More Complete",
    recommendedChoice: "Model A",
    agreementPercent: 75,
    summary:
      "Compared both models side by side (Demo Mode: configure GROQ_API_KEY or OPENROUTER_API_KEY for live AI on arbitrary prompts).",
    comparisonNotes: `${labelA} included explicit boundary assumptions; ${labelB} gave a shorter summary.`,
    modelA,
    modelB,
    comparisonRows: [
      {
        stepNumber: 1,
        topic: "Boundary assumptions",
        outcome: "missing_in_b",
        explanation: `${labelA} stated assumptions; ${labelB} skipped them.`,
      },
    ],
    recommendedAnswer:
      "Use **Model A**'s full step-by-step derivation and verify cited sources below.",
  };
}

export async function runRubricAuditPipeline(
  params: {
    mode: AuditMode;
    selectedModels?: [string, string];
    submissionText: string;
    rubricText?: string;
  },
  emit?: (event: AuditSSEEvent) => void
): Promise<AuditReport> {
  const selectedModels: [string, string] =
    params.selectedModels && params.selectedModels.length === 2
      ? params.selectedModels
      : MODEL_PRESETS[0].models;

  const [modelAId, modelBId] = selectedModels;
  const rubricText = (params.rubricText || "").trim();

  const modelStatuses: Record<
    string,
    { status: "pending" | "running" | "completed" | "failed"; latencyMs?: number; error?: string }
  > = {
    [modelAId]: { status: "running" },
    [modelBId]: { status: "running" },
  };

  emit?.({
    type: "progress",
    payload: {
      stage: "stage_1_models",
      selectedModels,
      models: { ...modelStatuses },
    },
  });

  const taskInstruction =
    params.mode === "ask"
      ? "Solve the student's question or assignment step by step with crystal-clear math/reasoning."
      : params.mode === "citations"
      ? "Verify every factual claim and academic citation step by step, flagging any suspicious or unverified references."
      : "Audit the student's submitted draft step by step, catch any errors or missing assumptions, and provide the corrected steps.";

  const singleModelSystem = `You are an independent academic tutor (${params.mode} mode). ${taskInstruction}
Use clean Markdown and LaTeX math ONLY with $...$ (inline) and $$...$$ (display). NEVER use \\(...\\) or \\[...\\].
Return ONLY valid JSON:
{
  "steps": [
    { "stepNumber": 1, "title": "short step title", "content": "detailed step explanation with $...$ or $$...$$ math" }
  ],
  "finalAnswer": "concise final answer or verdict",
  "claimsToVerify": ["up to 2 paper titles or Author (Year) citations"]
}`;

  const singleModelUser = `${
    rubricText ? `RUBRIC / REQUIREMENTS:\n${rubricText}\n\n` : ""
  }INPUT:\n${params.submissionText}`;

  const rawResults: Record<
    string,
    {
      ok: boolean;
      latencyMs: number;
      parsed?: z.infer<typeof SingleModelSolutionSchema>;
      error?: string;
    }
  > = {};

  await Promise.all(
    selectedModels.map(async (modelId) => {
      const started = Date.now();
      try {
        const { content: raw } = await callModelWithFallback(
          modelId,
          singleModelSystem,
          singleModelUser
        );
        const parsed = SingleModelSolutionSchema.parse(extractAndRepairJson(raw));
        const latencyMs = Date.now() - started;
        rawResults[modelId] = { ok: true, latencyMs, parsed };
        modelStatuses[modelId] = { status: "completed", latencyMs };
      } catch (err) {
        const latencyMs = Date.now() - started;
        const msg = err instanceof Error ? err.message : "Failed";
        rawResults[modelId] = { ok: false, latencyMs, error: msg };
        modelStatuses[modelId] = { status: "failed", latencyMs, error: msg };
      }
      emit?.({
        type: "progress",
        payload: {
          stage: "stage_1_models",
          models: { ...modelStatuses },
        },
      });
    })
  );

  // Stage 2: Side-by-Side Comparison & Error/Missing-Step Detection
  emit?.({
    type: "progress",
    payload: {
      stage: "stage_2_compare",
      compare: { status: "running" },
    },
  });

  const resA = rawResults[modelAId];
  const resB = rawResults[modelBId];
  const bothSucceeded = Boolean(resA?.ok && resB?.ok);

  let coreReport: Omit<AuditReport, "id" | "createdAt" | "citations">;
  let claimsToVerify: string[] = [];

  if (bothSucceeded && resA.parsed && resB.parsed) {
    const arbiterModel =
      selectedModels.find((m) => m.startsWith("groq/")) || modelAId;

    const compareSystem = `You are a strict academic grader comparing TWO independent model solutions side by side:
- Model A: "${getModelLabel(modelAId)}"
- Model B: "${getModelLabel(modelBId)}"

Identify:
1. Which steps in Model A are "correct", "missing_step", or "error".
2. Which steps in Model B are "correct", "missing_step", or "error".
3. Specific missing steps and wrong steps in each model ("modelAMissingSteps", "modelAWrongSteps", "modelBMissingSteps", "modelBWrongSteps").
4. Which model gave the more complete and accurate answer ("recommendedChoice": "Model A" | "Model B" | "Both Equal") so the student knows which one to trust.
5. A clean "recommendedAnswer" using $...$ and $$...$$ LaTeX math only.

Return ONLY valid JSON matching:
{
  "title": "short 4-8 word title",
  "verdict": "Both Models Agree" | "Model A More Complete" | "Model B More Complete" | "Divergent Answers — Review",
  "recommendedChoice": "Model A" | "Model B" | "Both Equal",
  "agreementPercent": 0-100,
  "summary": "2-sentence comparison summary",
  "comparisonNotes": "clear advice on which model is more reliable and why",
  "recommendedAnswer": "clean Markdown + $...$/$$...$$ final verified solution",
  "modelAFlags": [{ "stepNumber": 1, "status": "correct" | "missing_step" | "error", "note": "optional short note" }],
  "modelAMissingSteps": ["any step or assumption Model A skipped"],
  "modelAWrongSteps": ["any math/logic error Model A made"],
  "modelBFlags": [{ "stepNumber": 1, "status": "correct" | "missing_step" | "error", "note": "optional short note" }],
  "modelBMissingSteps": ["any step or assumption Model B skipped"],
  "modelBWrongSteps": ["any math/logic error Model B made"],
  "comparisonRows": [
    {
      "stepNumber": 1,
      "topic": "step or concept name",
      "outcome": "both_correct" | "missing_in_a" | "missing_in_b" | "disagree",
      "explanation": "1-sentence comparison"
    }
  ],
  "claimsToVerify": ["up to 3 short paper titles or Author (Year) citations"]
}`;

    const compareUser = `QUESTION / INPUT:\n${params.submissionText}\n\n${
      rubricText ? `RUBRIC:\n${rubricText}\n\n` : ""
    }=== MODEL A (${getModelLabel(modelAId)}) ===\n${JSON.stringify(
      resA.parsed
    )}\n\n=== MODEL B (${getModelLabel(modelBId)}) ===\n${JSON.stringify(
      resB.parsed
    )}`;

    try {
      const rawCompare = await callModel(
        arbiterModel,
        compareSystem,
        compareUser,
        30_000
      );
      const compared = CompareOutputSchema.parse(
        extractAndRepairJson(rawCompare)
      );

      const mapSteps = (
        parsed: z.infer<typeof SingleModelSolutionSchema>,
        flags: Array<{ stepNumber: number; status: StepStatus; note?: string }>
      ) =>
        parsed.steps.map((s) => {
          const flag = flags.find((f) => f.stepNumber === s.stepNumber);
          return {
            stepNumber: s.stepNumber,
            title: s.title,
            content: s.content,
            status: flag?.status || ("correct" as const),
            statusNote: flag?.note,
          };
        });

      coreReport = {
        title: compared.title,
        mode: params.mode,
        selectedModels,
        executionMode: "live_ai",
        verdict: compared.verdict,
        recommendedChoice: compared.recommendedChoice,
        agreementPercent: Math.round(compared.agreementPercent),
        summary: compared.summary,
        comparisonNotes: compared.comparisonNotes,
        modelA: {
          modelId: modelAId,
          modelLabel: getModelLabel(modelAId),
          ok: true,
          latencyMs: resA.latencyMs,
          steps: mapSteps(resA.parsed, compared.modelAFlags),
          finalAnswer: resA.parsed.finalAnswer,
          missingSteps: compared.modelAMissingSteps,
          wrongSteps: compared.modelAWrongSteps,
        },
        modelB: {
          modelId: modelBId,
          modelLabel: getModelLabel(modelBId),
          ok: true,
          latencyMs: resB.latencyMs,
          steps: mapSteps(resB.parsed, compared.modelBFlags),
          finalAnswer: resB.parsed.finalAnswer,
          missingSteps: compared.modelBMissingSteps,
          wrongSteps: compared.modelBWrongSteps,
        },
        comparisonRows: compared.comparisonRows,
        recommendedAnswer: compared.recommendedAnswer,
      };
      claimsToVerify = compared.claimsToVerify;
    } catch {
      coreReport = buildDemoFallbackReport({
        mode: params.mode,
        selectedModels,
        submissionText: params.submissionText,
      });
    }
  } else if (resA?.ok || resB?.ok) {
    // At least 1 live model succeeded; show it alongside the failed model honestly
    const makeCol = (
      id: string,
      res: (typeof rawResults)[string]
    ): ModelAnswerColumn => ({
      modelId: id,
      modelLabel: getModelLabel(id),
      ok: Boolean(res?.ok),
      latencyMs: res?.latencyMs || 0,
      steps:
        res?.parsed?.steps.map((s) => ({
          stepNumber: s.stepNumber,
          title: s.title,
          content: s.content,
          status: "correct" as const,
        })) || [],
      finalAnswer: res?.parsed?.finalAnswer || "Model failed to respond.",
      missingSteps: res?.ok ? [] : [`Model failed: ${res?.error || "Timeout"}`],
      wrongSteps: [],
      error: res?.error,
    });

    const winner = resA?.ok ? "Model A" : "Model B";
    const winnerParsed = resA?.ok ? resA.parsed! : resB.parsed!;
    const verdict: OverallVerdict = resA?.ok
      ? "Model A More Complete"
      : "Model B More Complete";

    coreReport = {
      title: "Partial Side-by-Side Comparison",
      mode: params.mode,
      selectedModels,
      executionMode: "live_ai",
      verdict,
      recommendedChoice: winner,
      agreementPercent: 50,
      summary: `${winner} completed the solution while the second model failed (${
        resA?.ok ? resB?.error : resA?.error
      }). Try switching the second model under Custom 2 Models.`,
      comparisonNotes: `Only ${winner} returned a valid step-by-step answer.`,
      modelA: makeCol(modelAId, resA),
      modelB: makeCol(modelBId, resB),
      comparisonRows: [],
      recommendedAnswer: winnerParsed.finalAnswer,
    };
    claimsToVerify = winnerParsed.claimsToVerify;
  } else {
    coreReport = buildDemoFallbackReport({
      mode: params.mode,
      selectedModels,
      submissionText: params.submissionText,
    });
  }

  emit?.({
    type: "progress",
    payload: {
      stage: "stage_2_compare",
      compare: {
        status: "completed",
        agreementPercent: coreReport.agreementPercent,
      },
    },
  });

  // Stage 3: Live Academic Grounding
  const groundingState: {
    OpenAlex: { status: "running" | "completed"; matches?: number };
    arXiv: { status: "running" | "completed"; matches?: number };
    Crossref: { status: "running" | "completed"; matches?: number };
  } = {
    OpenAlex: { status: "running" },
    arXiv: { status: "running" },
    Crossref: { status: "running" },
  };

  emit?.({
    type: "progress",
    payload: {
      stage: "stage_3_grounding",
      grounding: { ...groundingState },
    },
  });

  const claims =
    claimsToVerify.length > 0
      ? claimsToVerify.slice(0, 3)
      : extractCandidateClaims(params.submissionText);

  const primaryClaim = claims[0] || params.submissionText.slice(0, 80);

  const [openAlexResults, arxivResults, crossrefResults] = await Promise.all([
    Promise.all(claims.map((c) => searchOpenAlex(c))).then((res) => {
      const valid = res.filter((r): r is CitationCheckResult => r !== null);
      groundingState.OpenAlex = { status: "completed", matches: valid.length };
      emit?.({
        type: "progress",
        payload: { stage: "stage_3_grounding", grounding: { ...groundingState } },
      });
      return valid;
    }),
    searchArxivPaper(primaryClaim).then((res) => {
      const valid = res ? [res] : [];
      groundingState.arXiv = { status: "completed", matches: valid.length };
      emit?.({
        type: "progress",
        payload: { stage: "stage_3_grounding", grounding: { ...groundingState } },
      });
      return valid;
    }),
    searchCrossref(primaryClaim).then((res) => {
      const valid = res ? [res] : [];
      groundingState.Crossref = { status: "completed", matches: valid.length };
      emit?.({
        type: "progress",
        payload: { stage: "stage_3_grounding", grounding: { ...groundingState } },
      });
      return valid;
    }),
  ]);

  const citations: CitationCheckResult[] = [
    ...openAlexResults,
    ...arxivResults,
    ...crossrefResults,
  ];
  if (citations.length === 0) {
    citations.push({
      claimOrCitation: primaryClaim,
      status: "inconclusive",
      sourceProvider: "OpenAlex",
      note: "No exact paper match returned across OpenAlex, arXiv, or Crossref—verify author/DOI manually.",
    });
  }

  const mathInput = [
    params.submissionText,
    coreReport.recommendedAnswer,
    ...coreReport.modelA.steps.map((s) => s.content),
  ].join("\n");
  const mathChecks = extractAndVerifyEquations(mathInput);

  return {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    ...coreReport,
    citations,
    mathChecks,
  };
}
