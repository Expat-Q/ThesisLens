import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runRubricAuditPipeline } from "@/lib/ai/auditor";
import type { AuditSSEEvent } from "@/lib/contracts/audit";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const AuditRequestSchema = z.object({
  mode: z.enum(["ask", "citations", "audit"]).default("ask"),
  selectedModels: z.tuple([z.string(), z.string()]).optional(),
  submissionText: z
    .string()
    .trim()
    .min(20, "Input must be at least 20 characters."),
  rubricText: z.string().optional(),
});

function encodeSSE(event: AuditSSEEvent): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`);
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = AuditRequestSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "INVALID_INPUT",
        message: parsed.error.issues[0]?.message || "Invalid request.",
      },
      { status: 400 }
    );
  }

  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: AuditSSEEvent) => {
        controller.enqueue(encodeSSE(event));
      };

      try {
        const report = await runRubricAuditPipeline(
          {
            mode: parsed.data.mode,
            selectedModels: parsed.data.selectedModels,
            submissionText: parsed.data.submissionText,
            rubricText: parsed.data.rubricText,
          },
          emit
        );
        emit({ type: "complete", payload: report });
      } catch (err) {
        emit({
          type: "error",
          payload: {
            message:
              err instanceof Error ? err.message : "Comparison pipeline failed.",
          },
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
