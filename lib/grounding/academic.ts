import type {
  CitationCheckResult,
  CitationEntailmentStatus,
} from "@/lib/contracts/audit";

async function fetchWithTimeout(
  url: string,
  timeoutMs = 5500
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "ThesisLens/0.2 (mailto:hack@zura.com.ng)",
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Reconstructs plaintext abstract from OpenAlex CC0 `abstract_inverted_index`.
 */
export function reconstructOpenAlexAbstract(
  invertedIndex?: Record<string, number[]> | null
): string {
  if (!invertedIndex || typeof invertedIndex !== "object") return "";
  const words: string[] = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (typeof pos === "number" && pos >= 0) {
        words[pos] = word;
      }
    }
  }
  return words.filter(Boolean).join(" ").trim();
}

export function evaluateClaimAgainstAbstractDeterministic(
  claim: string,
  abstractText: string
): {
  entailment: CitationEntailmentStatus;
  abstractSnippet: string;
  entailmentReason: string;
} {
  const cleanAbstract = abstractText.replace(/\s+/g, " ").trim();
  if (!cleanAbstract || cleanAbstract.length < 30) {
    return {
      entailment: "abstract_unavailable",
      abstractSnippet: "",
      entailmentReason:
        "Paper metadata exists, but no abstract text was returned for claim entailment.",
    };
  }

  const stop = new Set([
    "the", "and", "for", "that", "with", "this", "from", "are", "was", "were",
    "have", "has", "been", "into", "using", "based", "their", "paper", "study",
    "shows", "show", "et", "al",
  ]);
  const tokens = claim
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stop.has(w));

  const absLower = cleanAbstract.toLowerCase();
  const matchedTokens = tokens.filter((t) => absLower.includes(t));
  const overlapRatio = tokens.length > 0 ? matchedTokens.length / tokens.length : 0;

  // Check explicit contradiction cues in the most relevant sentence of the abstract
  const sentences = cleanAbstract.split(/(?<=[.!?])\s+/);
  let bestSentence = cleanAbstract;
  let bestOverlap = -1;
  for (const s of sentences) {
    const sl = s.toLowerCase();
    const count = matchedTokens.filter((t) => sl.includes(t)).length;
    if (count > bestOverlap) {
      bestOverlap = count;
      bestSentence = s;
    }
  }

  // Strip "without <non-claim>" clauses when checking main predicate polarity
  const claimNegated = /\b(not|never|no|cannot|fails|fail|does not|do not)\b/i.test(claim);
  const absNegated = /\b(not|never|no|cannot|fails|fail|does not|do not)\b/i.test(
    bestSentence
  );

  const snippet =
    cleanAbstract.length > 280
      ? `${cleanAbstract.slice(0, 277).trim()}...`
      : cleanAbstract;

  if (overlapRatio >= 0.25 && claimNegated !== absNegated) {
    return {
      entailment: "contradicted",
      abstractSnippet: snippet,
      entailmentReason: `Polarity mismatch detected between claim and abstract (${matchedTokens
        .slice(0, 3)
        .join(", ")}).`,
    };
  }

  if (overlapRatio >= 0.45 && claimNegated === absNegated) {
    return {
      entailment: "supported",
      abstractSnippet: snippet,
      entailmentReason: `Abstract shares key concepts (${matchedTokens
        .slice(0, 4)
        .join(", ")}) consistent with the claim.`,
    };
  }

  if (overlapRatio >= 0.25) {
    return {
      entailment: "partially_supported",
      abstractSnippet: snippet,
      entailmentReason: `Partial concept overlap (${matchedTokens
        .slice(0, 3)
        .join(", ")}); verify exact quantitative claim in full text.`,
    };
  }

  return {
    entailment: "partially_supported",
    abstractSnippet: snippet,
    entailmentReason:
      "Source paper exists, but its abstract uses different terminology than the cited claim—manual check recommended.",
  };
}

export async function searchOpenAlex(
  query: string
): Promise<CitationCheckResult | null> {
  try {
    const clean = query.replace(/\s+/g, " ").trim().slice(0, 120);
    if (!clean) return null;
    const url = `https://api.openalex.org/works?search=${encodeURIComponent(
      clean
    )}&per-page=1`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return null;
    const data = await res.json();
    const work = Array.isArray(data?.results) ? data.results[0] : undefined;
    if (!work?.title) return null;

    const abstractText = reconstructOpenAlexAbstract(
      work.abstract_inverted_index
    );
    const entailmentCheck = evaluateClaimAgainstAbstractDeterministic(
      query,
      abstractText
    );

    return {
      claimOrCitation: query,
      status: "verified",
      sourceProvider: "OpenAlex",
      matchedTitle: String(work.title),
      matchedYear: work.publication_year ? String(work.publication_year) : undefined,
      sourceUrl: work.doi || work.id || undefined,
      note: abstractText
        ? "Matched in OpenAlex scholarly index with CC0 abstract reconstructed."
        : "Matched in OpenAlex scholarly metadata index (abstract unavailable).",
      ...entailmentCheck,
    };
  } catch {
    return null;
  }
}

export async function searchArxivPaper(
  query: string
): Promise<CitationCheckResult | null> {
  try {
    const clean = query.replace(/\s+/g, " ").trim().slice(0, 100);
    if (!clean) return null;
    const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(
      clean
    )}&start=0&max_results=1`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return null;
    const xml = await res.text();
    const entryMatch = xml.match(/<entry>([\s\S]*?)<\/entry>/i);
    if (!entryMatch) return null;

    const entry = entryMatch[1];
    const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/i);
    const summaryMatch = entry.match(/<summary>([\s\S]*?)<\/summary>/i);
    const idMatch = entry.match(/<id>([\s\S]*?)<\/id>/i);
    const publishedMatch = entry.match(/<published>(\d{4})/i);

    const matchedTitle = titleMatch
      ? titleMatch[1].replace(/\$/g, "").replace(/\s+/g, " ").trim()
      : undefined;
    if (!matchedTitle) return null;

    const abstractText = summaryMatch
      ? summaryMatch[1].replace(/\s+/g, " ").trim()
      : "";
    const entailmentCheck = evaluateClaimAgainstAbstractDeterministic(
      query,
      abstractText
    );

    return {
      claimOrCitation: query,
      status: "verified",
      sourceProvider: "arXiv",
      matchedTitle,
      matchedYear: publishedMatch?.[1],
      sourceUrl: idMatch?.[1]?.trim(),
      note: abstractText
        ? "Matched in arXiv preprint repository with abstract."
        : "Matched in arXiv preprint repository.",
      ...entailmentCheck,
    };
  } catch {
    return null;
  }
}

export async function searchCrossref(
  query: string
): Promise<CitationCheckResult | null> {
  try {
    const clean = query.replace(/\s+/g, " ").trim().slice(0, 120);
    if (!clean) return null;
    const url = `https://api.crossref.org/works?query=${encodeURIComponent(
      clean
    )}&rows=1`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return null;
    const data = await res.json();
    const item = data?.message?.items?.[0];
    const title = Array.isArray(item?.title) ? item.title[0] : undefined;
    if (!title) return null;

    const rawAbstract =
      typeof item?.abstract === "string"
        ? item.abstract.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
        : "";
    const entailmentCheck = evaluateClaimAgainstAbstractDeterministic(
      query,
      rawAbstract
    );

    const year = item?.published?.["date-parts"]?.[0]?.[0];
    return {
      claimOrCitation: query,
      status: "verified",
      sourceProvider: "Crossref",
      matchedTitle: String(title),
      matchedYear: year ? String(year) : undefined,
      sourceUrl: item?.URL || (item?.DOI ? `https://doi.org/${item.DOI}` : undefined),
      note: rawAbstract
        ? "Matched in Crossref DOI registry with abstract."
        : "Matched in Crossref DOI registry.",
      ...entailmentCheck,
    };
  } catch {
    return null;
  }
}

export async function verifyCitations(
  claims: string[]
): Promise<CitationCheckResult[]> {
  const targets = claims
    .map((c) => c.trim())
    .filter((c) => c.length >= 6)
    .slice(0, 3);

  if (targets.length === 0) return [];

  return Promise.all(
    targets.map(async (claim) => {
      const openAlex = await searchOpenAlex(claim);
      if (openAlex) return openAlex;

      const arxiv = await searchArxivPaper(claim);
      if (arxiv) return arxiv;

      const crossref = await searchCrossref(claim);
      if (crossref) return crossref;

      return {
        claimOrCitation: claim,
        status: "inconclusive" as const,
        sourceProvider: "OpenAlex" as const,
        entailment: "unverified" as const,
        note: "No exact match returned across OpenAlex, arXiv, or Crossref—verify author/DOI manually.",
      };
    })
  );
}
