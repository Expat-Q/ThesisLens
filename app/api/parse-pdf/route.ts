import { NextRequest, NextResponse } from "next/server";
import { extractText } from "unpdf";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { message: "No PDF file uploaded." },
        { status: 400 }
      );
    }

    if (file.size > 4 * 1024 * 1024) {
      return NextResponse.json(
        { message: "PDF file must be under 4 MB." },
        { status: 400 }
      );
    }

    const buffer = new Uint8Array(await file.arrayBuffer());
    const { text, totalPages } = await extractText(buffer, { mergePages: true });
    const cleaned = (text || "").replace(/\s+\n/g, "\n").trim();

    if (!cleaned) {
      return NextResponse.json(
        {
          message:
            "Could not extract selectable text from this PDF (it may be a scanned image).",
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      fileName: file.name,
      totalPages,
      text: cleaned.slice(0, 12_000),
    });
  } catch (err) {
    return NextResponse.json(
      {
        message:
          err instanceof Error ? err.message : "Failed to parse PDF file.",
      },
      { status: 500 }
    );
  }
}
