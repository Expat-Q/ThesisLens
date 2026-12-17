import { NextRequest, NextResponse } from "next/server";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

function resolveMimeType(file: File): string | null {
  if (ALLOWED_IMAGE_TYPES.has(file.type)) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  return null;
}

async function extractTextWithVision(
  dataUrl: string
): Promise<{ text: string; provider: string }> {
  const prompt =
    "Transcribe all printed or handwritten text, assignment questions, derivations, numbers with SI units, and citations from this image verbatim. Format mathematical formulas using LaTeX ($...$ or $$...$$). Output only the transcribed content—no commentary.";

  if (process.env.GROQ_API_KEY) {
    const res = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model: "meta-llama/llama-4-scout-17b-16e-instruct",
          temperature: 0.1,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                { type: "image_url", image_url: { url: dataUrl } },
              ],
            },
          ],
        }),
      }
    );

    if (res.ok) {
      const data = await res.json();
      const text = String(data?.choices?.[0]?.message?.content || "").trim();
      if (text) return { text, provider: "Groq Vision" };
    }
  }

  if (process.env.OPENROUTER_API_KEY) {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      },
      body: JSON.stringify({
        model: "google/gemma-3-27b-it:free",
        temperature: 0.1,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: dataUrl } },
            ],
          },
        ],
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const text = String(data?.choices?.[0]?.message?.content || "").trim();
      if (text) return { text, provider: "OpenRouter Vision" };
    }
  }

  throw new Error("NO_VISION_PROVIDER");
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { message: "No image file uploaded." },
        { status: 400 }
      );
    }

    const mimeType = resolveMimeType(file);
    if (!mimeType) {
      return NextResponse.json(
        { message: "Unsupported image format. Upload PNG, JPG, or WebP." },
        { status: 400 }
      );
    }

    if (file.size > 4 * 1024 * 1024) {
      return NextResponse.json(
        { message: "Image file must be under 4 MB." },
        { status: 400 }
      );
    }

    if (!process.env.GROQ_API_KEY && !process.env.OPENROUTER_API_KEY) {
      return NextResponse.json(
        {
          message:
            "Image OCR requires GROQ_API_KEY or OPENROUTER_API_KEY; paste text or upload a selectable PDF instead.",
        },
        { status: 503 }
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const dataUrl = `data:${mimeType};base64,${bytes.toString("base64")}`;
    const { text, provider } = await extractTextWithVision(dataUrl);

    return NextResponse.json({
      fileName: file.name,
      provider,
      text: text.slice(0, 12_000),
    });
  } catch (err) {
    const msg =
      err instanceof Error && err.message === "NO_VISION_PROVIDER"
        ? "Vision OCR provider could not extract text from this image. Try a clearer image or paste text."
        : err instanceof Error
          ? err.message
          : "Failed to parse image file.";
    return NextResponse.json({ message: msg }, { status: 422 });
  }
}
