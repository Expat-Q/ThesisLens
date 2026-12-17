import { NextResponse } from "next/server";

export async function GET() {
  const hasAiKey = Boolean(
    process.env.GROQ_API_KEY || process.env.OPENROUTER_API_KEY
  );
  return NextResponse.json({
    ok: true,
    service: "RubricCheck",
    executionMode: hasAiKey ? "live_ai" : "demo_fallback",
    groundingSources: ["OpenAlex", "arXiv", "Crossref"],
  });
}
