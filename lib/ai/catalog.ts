import type { ModelOption, ModelPreset } from "@/lib/contracts/audit";

export const CURATED_MODELS: ModelOption[] = [
  {
    id: "groq/openai/gpt-oss-120b",
    label: "GPT-OSS 120B",
    provider: "Groq",
    tier: "groq",
  },
  {
    id: "groq/openai/gpt-oss-20b",
    label: "GPT-OSS 20B",
    provider: "Groq",
    tier: "groq",
  },
  {
    id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
    label: "Nemotron 3 Nano",
    provider: "OpenRouter Free",
    tier: "free",
  },
  {
    id: "nvidia/nemotron-3.5-lightning:free",
    label: "Nemotron 3.5 Lightning",
    provider: "OpenRouter Free",
    tier: "free",
  },
  {
    id: "google/gemma-4-31b-it:free",
    label: "Gemma 4 31B",
    provider: "OpenRouter Free",
    tier: "free",
  },
  {
    id: "google/gemini-2.5-flash",
    label: "Gemini 2.5 Flash",
    provider: "OpenRouter",
    tier: "standard",
  },
  {
    id: "deepseek/deepseek-chat",
    label: "DeepSeek Chat",
    provider: "OpenRouter",
    tier: "standard",
  },
  {
    id: "anthropic/claude-sonnet-4.5",
    label: "Claude Sonnet 4.5",
    provider: "OpenRouter",
    tier: "standard",
  },
];

export const MODEL_PRESETS: ModelPreset[] = [
  {
    id: "fast-groq",
    name: "Fast Compare (Groq)",
    description: "GPT-OSS 120B vs GPT-OSS 20B side by side.",
    models: ["groq/openai/gpt-oss-120b", "groq/openai/gpt-oss-20b"],
  },
  {
    id: "free-openrouter",
    name: "OpenRouter Free",
    description: "Nemotron 3 Nano vs Gemma 4 31B side by side.",
    models: [
      "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
      "google/gemma-4-31b-it:free",
    ],
  },
  {
    id: "custom",
    name: "Custom 2 Models",
    description: "Pick any 2 models to compare side by side.",
    models: ["groq/openai/gpt-oss-120b", "groq/openai/gpt-oss-20b"],
  },
];

export function getModelLabel(modelId: string): string {
  return CURATED_MODELS.find((m) => m.id === modelId)?.label || modelId;
}
