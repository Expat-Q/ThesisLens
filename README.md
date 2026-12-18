# ThesisLens

> **Catch wrong AI math and fake citations before submitting.**  
> Built fresh for **Zura Hack: Beta Edition** (Track 01: AI & Agents).
>
> - **Live App:** https://thesislens.expatq.lol/
> - **Demo Video:** https://x.com/ExpatQ3/status/2133830967924076884

## The Story & Problem
Across university departments and research labs, students and researchers have recorded the same recurring failures when relying on standard AI assistants:
1. **Losing 40–60% of method marks on "correct" answers:** An LLM jumps to a final number while skipping boundary assumptions (e.g., lossless $R = 0, G = 0$) or slipping on SI units (`nH/m` vs `pF/m`)—and a second LLM often agrees with the same mistake.
2. **Ghost & misattributed citations:** Checking whether a paper title or DOI *exists* does not prove the cited paper supports the sentence. Researchers increasingly face desk rejections and integrity flags for citing real DOIs whose actual abstracts contradict or omit their claim.
3. **Paywalled verification tools:** Existing citation-context and CAS step-by-step tools charge $12–$59/month, leaving students and independent researchers without an accessible pre-submission gate.

**ThesisLens** puts a deterministic **math & unit lens (`mathjs`)** and a **real-abstract citation lens (`OpenAlex · arXiv · Crossref`)** between your draft (text, PDF, or photo) and your final submission.

## How ThesisLens Works
```text
Draft / STEM Solution / PDF (unpdf) + Optional Marking Rubric
   │
   ▼
[Stage 1] Cross-Model Step Decomposition & Alignment (Groq / OpenRouter)
   │
   ▼ (Parallel Deterministic & Grounded Verification)
[Stage 2A] Deterministic Math & Unit Engine (mathjs)
   └─► Evaluates expressions & SI units -> Verified / Unit Error / Numeric Mismatch
[Stage 2B] Academic Claim-vs-Abstract Entailment (OpenAlex · arXiv · Crossref)
   └─► Reconstructs OpenAlex CC0 abstract_inverted_index -> Supported / Partially Supported / Contradicted / Abstract Unavailable
   │
   ▼
[Stage 3] Unified Verified Report (SSE Stream + Markdown & Print/PDF Export)
```

## Key Features
- **Verified Report (Default View):** Combines the synthesized solution, deterministic `mathjs` unit/numeric strip, claim-vs-abstract entailment strip, and step-by-step rubric alignment in one view.
- **Deterministic Math & Unit Proofs (`mathjs`):** Evaluates LaTeX/SI expressions (e.g. `\sqrt{(250\text{ nH/m}) / (100\text{ pF/m})} = 50\,\Omega`) and flags dimensional mismatches (`5 m + 2 s`) or arithmetic slips deterministically.
- **Claim-vs-Abstract Entailment:** Reconstructs OpenAlex CC0 `abstract_inverted_index` locally (plus arXiv `<summary>` and Crossref abstracts) to display real abstract quotes alongside entailment verdicts.
- **Live Model Pre-Flight Check (`/api/models`):** Probes Groq and OpenRouter availability before running so unavailable free-tier models are disabled upfront.
- **PDF & Image OCR Ingestion (`/api/parse-pdf`, `/api/parse-image`):** Extracts text from uploaded `.pdf`, `.txt`, `.md`, `.tex` drafts via `unpdf`, and transcribes handwritten/printed assignment photos (`.png`, `.jpg`, `.webp`) into LaTeX + text via vision OCR.

## API Endpoints
- `GET /api/health` — Service health & grounding source status (`OpenAlex`, `arXiv`, `Crossref`)
- `GET /api/models` — Live Groq / OpenRouter model availability check
- `POST /api/parse-pdf` — Extracts text from uploaded PDF documents
- `POST /api/parse-image` — Transcribes printed/handwritten equations & text from PNG/JPG/WebP images
- `POST /api/audit` — Streams SSE progress (`stage_1_models` → `stage_2_compare` → `stage_3_grounding`) and emits the complete `AuditReport`

## Tech Stack & Credits
- **Framework:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Deterministic Verification:** `mathjs` (MIT)
- **Math & Markdown Rendering:** `katex`, `react-markdown`, `remark-math`, `remark-gfm`, `rehype-katex`
- **PDF Parsing & Validation:** `unpdf`, `zod`
- **Testing:** `vitest` (`npm test` — 12 unit & API tests)
- **Public Academic APIs:** OpenAlex (CC0 1.0), arXiv API, Crossref REST API
- **LLM Inference (Optional):** Groq API / OpenRouter API (gracefully falls back to Demo Mode when keys are omitted)
- **Icons:** `lucide-react`

## Local Setup & Testing
```bash
npm install
cp .env.example .env.local   # optional: add GROQ_API_KEY or OPENROUTER_API_KEY
npm test                     # runs 12 offline unit + API tests (no secrets required)
npm run typecheck            # tsc --noEmit
npm run build                # next build
npm run dev                  # http://localhost:3000
```
