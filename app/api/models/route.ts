import { NextResponse } from "next/server";
import { CURATED_MODELS, MODEL_PRESETS } from "@/lib/ai/catalog";
import type { ModelOption, ModelPreset } from "@/lib/contracts/audit";

export interface AvailableModelOption extends ModelOption {
  available: boolean;
  reason?: string;
}

async function fetchLiveGroqIds(): Promise<Set<string> | null> {
  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch("https://api.groq.com/openai/v1/models", {
      signal: controller.signal,
      headers: { Authorization: `Bearer ${groqKey}` },
      next: { revalidate: 300 },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const ids = new Set<string>();
    if (Array.isArray(data?.data)) {
      for (const m of data.data) {
        if (typeof m?.id === "string") {
          ids.add(`groq/${m.id}`);
        }
      }
    }
    return ids;
  } catch {
    return null;
  }
}

async function fetchLiveOpenRouterIds(): Promise<{
  allIds: Set<string>;
  freeModels: AvailableModelOption[];
} | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch("https://openrouter.ai/api/v1/models", {
      signal: controller.signal,
      next: { revalidate: 300 },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const allIds = new Set<string>();
    const freeModels: AvailableModelOption[] = [];

    if (Array.isArray(data?.data)) {
      for (const m of data.data) {
        if (typeof m?.id !== "string") continue;
        allIds.add(m.id);
        if (
          m.id.endsWith(":free") &&
          !m.id.includes("-vl") &&
          !m.id.includes("vision") &&
          freeModels.length < 10
        ) {
          freeModels.push({
            id: m.id,
            label: typeof m.name === "string" ? m.name.replace(/\s*\(free\)/i, "") : m.id,
            provider: "OpenRouter Free",
            tier: "free",
            available: Boolean(process.env.OPENROUTER_API_KEY),
            reason: process.env.OPENROUTER_API_KEY
              ? undefined
              : "OPENROUTER_API_KEY not configured",
          });
        }
      }
    }
    return { allIds, freeModels };
  } catch {
    return null;
  }
}

export async function GET() {
  const hasGroqKey = Boolean(process.env.GROQ_API_KEY);
  const hasOpenRouterKey = Boolean(process.env.OPENROUTER_API_KEY);

  const [liveGroqIds, liveOr] = await Promise.all([
    fetchLiveGroqIds(),
    fetchLiveOpenRouterIds(),
  ]);

  const evaluatedCurated: AvailableModelOption[] = CURATED_MODELS.map((m) => {
    if (m.id.startsWith("groq/")) {
      if (!hasGroqKey) {
        return { ...m, available: false, reason: "GROQ_API_KEY missing" };
      }
      if (liveGroqIds && !liveGroqIds.has(m.id)) {
        return { ...m, available: false, reason: "Not active on Groq" };
      }
      return { ...m, available: true };
    }

    if (!hasOpenRouterKey) {
      return { ...m, available: false, reason: "OPENROUTER_API_KEY missing" };
    }
    if (liveOr && !liveOr.allIds.has(m.id)) {
      return { ...m, available: false, reason: "Unavailable on OpenRouter" };
    }
    return { ...m, available: true };
  });

  const seen = new Set(evaluatedCurated.map((m) => m.id));
  const mergedModels: AvailableModelOption[] = [
    ...evaluatedCurated,
    ...(liveOr?.freeModels.filter((m) => !seen.has(m.id)) || []),
  ];

  const liveGroqPair = mergedModels
    .filter((m) => m.tier === "groq" && m.available)
    .slice(0, 2)
    .map((m) => m.id);

  const liveFreePair = mergedModels
    .filter((m) => m.tier === "free" && m.available)
    .slice(0, 2)
    .map((m) => m.id);

  const presets: ModelPreset[] = MODEL_PRESETS.map((p) => {
    if (p.id === "fast-groq" && liveGroqPair.length === 2) {
      return { ...p, models: [liveGroqPair[0], liveGroqPair[1]] };
    }
    if (p.id === "free-openrouter" && liveFreePair.length === 2) {
      return { ...p, models: [liveFreePair[0], liveFreePair[1]] };
    }
    return p;
  });

  return NextResponse.json({
    ok: true,
    checkedAt: new Date().toISOString(),
    providers: {
      groq: hasGroqKey,
      openrouter: hasOpenRouterKey,
    },
    presets,
    models: mergedModels,
  });
}
