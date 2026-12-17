/**
 * Parses JSON from LLM outputs while repairing common formatting issues:
 * markdown code fences, trailing commas, unescaped LaTeX backslashes,
 * and raw newlines/tabs inside string literals.
 */
export function extractAndRepairJson(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error("Response did not contain a JSON object.");
  }

  const slice = candidate.slice(firstBrace, lastBrace + 1);
  try {
    return JSON.parse(slice);
  } catch {
    const noTrailingCommas = slice.replace(/,\s*([}\]])/g, "$1");
    const escapedBackslashes = repairInvalidEscapes(noTrailingCommas);
    try {
      return JSON.parse(escapedBackslashes);
    } catch {
      const escapedControls = escapeControlCharsInStrings(escapedBackslashes);
      return JSON.parse(escapedControls);
    }
  }
}

function isQuoteEscaped(text: string, index: number): boolean {
  let backslashes = 0;
  let i = index - 1;
  while (i >= 0 && text[i] === "\\") {
    backslashes++;
    i--;
  }
  return backslashes % 2 === 1;
}

function repairInvalidEscapes(text: string): string {
  let inString = false;
  let out = "";

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && !isQuoteEscaped(text, i)) {
      inString = !inString;
      out += ch;
      continue;
    }

    if (inString && ch === "\\") {
      const next = text[i + 1];
      if (next === "\\") {
        out += "\\\\";
        i++;
      } else if (
        next === '"' ||
        next === "/" ||
        next === "b" ||
        next === "f" ||
        next === "n" ||
        next === "r" ||
        next === "t" ||
        (next === "u" && /^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6)))
      ) {
        out += ch;
      } else {
        out += "\\\\";
      }
    } else {
      out += ch;
    }
  }

  return out;
}

function escapeControlCharsInStrings(text: string): string {
  let inString = false;
  let out = "";

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && !isQuoteEscaped(text, i)) {
      inString = !inString;
      out += ch;
    } else if (inString && ch === "\n") {
      out += "\\n";
    } else if (inString && ch === "\r") {
      out += "\\r";
    } else if (inString && ch === "\t") {
      out += "\\t";
    } else {
      out += ch;
    }
  }

  return out;
}
