import { evaluate, type Unit } from "mathjs";

export type MathCheckStatus =
  | "verified"
  | "unit_error"
  | "numeric_mismatch"
  | "unparsed";

export interface MathCheckResult {
  expression: string;
  lhs: string;
  rhs?: string;
  computedValue?: string;
  status: MathCheckStatus;
  note: string;
}

function normalizeMathFragment(raw: string): string {
  return raw
    .replace(/\$/g, "")
    .replace(/\\text\{([^}]*)\}/g, " $1 ")
    .replace(/\\mathrm\{([^}]*)\}/g, " $1 ")
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, "(($1)/($2))")
    .replace(/\\sqrt\{([^}]+)\}/g, "sqrt($1)")
    .replace(/\\left|\\right|\\,|\\;|\\quad/g, " ")
    .replace(/\\Omega|Ω/g, " ohm ")
    .replace(/\\cdot|·|×/g, " * ")
    .replace(/÷/g, " / ")
    .replace(/−/g, "-")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/%/g, " * 0.01")
    .replace(/\s+/g, " ")
    .trim();
}

function isUnitValue(val: unknown): val is Unit {
  return (
    typeof val === "object" &&
    val !== null &&
    "isUnit" in val &&
    Boolean((val as { isUnit?: boolean }).isUnit)
  );
}

function toNumericSI(val: unknown): { num: number; unitStr?: string } | null {
  if (typeof val === "number" && Number.isFinite(val)) {
    return { num: val };
  }
  if (isUnitValue(val)) {
    try {
      const si = val.toSI();
      const num = si.toNumber();
      if (typeof num === "number" && Number.isFinite(num)) {
        return { num, unitStr: si.formatUnits() };
      }
    } catch {
      return null;
    }
  }
  return null;
}

function formatComputed(val: unknown): string {
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return String(val);
    return Number.isInteger(val) ? String(val) : Number(val.toPrecision(6)).toString();
  }
  if (isUnitValue(val)) {
    return val.format({ precision: 6 });
  }
  return String(val);
}

export function verifyEquationPair(
  rawExpression: string,
  lhsRaw: string,
  rhsRaw: string
): MathCheckResult {
  const lhs = normalizeMathFragment(lhsRaw);
  const rhs = normalizeMathFragment(rhsRaw);

  if (!lhs || !rhs) {
    return {
      expression: rawExpression,
      lhs: lhsRaw,
      rhs: rhsRaw,
      status: "unparsed",
      note: "Empty left-hand or right-hand expression.",
    };
  }

  let lhsVal: unknown;
  try {
    lhsVal = evaluate(lhs);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      msg.toLowerCase().includes("units do not match") ||
      msg.toLowerCase().includes("cannot convert")
    ) {
      return {
        expression: rawExpression,
        lhs,
        rhs,
        status: "unit_error",
        note: `Dimensional/unit error in expression: ${msg}`,
      };
    }
    return {
      expression: rawExpression,
      lhs,
      rhs,
      status: "unparsed",
      note: `Could not evaluate symbolically (${msg}).`,
    };
  }

  let rhsVal: unknown;
  try {
    rhsVal = evaluate(rhs);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes("units do not match")) {
      return {
        expression: rawExpression,
        lhs,
        rhs,
        computedValue: formatComputed(lhsVal),
        status: "unit_error",
        note: `Dimensional/unit error on right-hand side: ${msg}`,
      };
    }
    return {
      expression: rawExpression,
      lhs,
      rhs,
      computedValue: formatComputed(lhsVal),
      status: "unparsed",
      note: `LHS evaluated to ${formatComputed(lhsVal)}; RHS could not be parsed (${msg}).`,
    };
  }

  const lhsSI = toNumericSI(lhsVal);
  const rhsSI = toNumericSI(rhsVal);

  if (!lhsSI || !rhsSI) {
    return {
      expression: rawExpression,
      lhs,
      rhs,
      computedValue: formatComputed(lhsVal),
      status: "unparsed",
      note: "Non-scalar result; skipped numeric comparison.",
    };
  }

  // If one has units and the other has units, verify dimensional compatibility
  if (isUnitValue(lhsVal) && isUnitValue(rhsVal)) {
    if (!lhsVal.equalBase(rhsVal)) {
      return {
        expression: rawExpression,
        lhs,
        rhs,
        computedValue: formatComputed(lhsVal),
        status: "unit_error",
        note: `Unit mismatch: LHS has ${lhsVal.formatUnits() || "dimensionless"} while RHS has ${rhsVal.formatUnits() || "dimensionless"}.`,
      };
    }
  } else if (isUnitValue(lhsVal) !== isUnitValue(rhsVal)) {
    return {
      expression: rawExpression,
      lhs,
      rhs,
      computedValue: formatComputed(lhsVal),
      status: "unit_error",
      note: `Unit mismatch: one side carries physical units (${formatComputed(
        isUnitValue(lhsVal) ? lhsVal : rhsVal
      )}) while the other is unitless.`,
    };
  }

  const denom = Math.max(1e-12, Math.abs(lhsSI.num), Math.abs(rhsSI.num));
  const relDiff = Math.abs(lhsSI.num - rhsSI.num) / denom;

  if (relDiff <= 1e-3) {
    return {
      expression: rawExpression,
      lhs,
      rhs,
      computedValue: formatComputed(lhsVal),
      status: "verified",
      note: `Verified deterministically via mathjs (${formatComputed(lhsVal)} = ${formatComputed(rhsVal)}).`,
    };
  }

  return {
    expression: rawExpression,
    lhs,
    rhs,
    computedValue: formatComputed(lhsVal),
    status: "numeric_mismatch",
    note: `Numeric mismatch: LHS evaluates to ${formatComputed(lhsVal)}, not ${formatComputed(rhsVal)}.`,
  };
}

function containsProseWords(fragment: string): boolean {
  const cleaned = fragment
    .replace(/\\text\{[^}]*\}/g, " ")
    .replace(/\\mathrm\{[^}]*\}/g, " ")
    .replace(/\\[a-zA-Z]+/g, " ");
  return /\b(and|or|the|with|where|when|for|from|into|that|this|gives|since|because|which|shunt|conductance|resistance|line|lossless|reflected|power)\b/i.test(
    cleaned
  );
}

/**
 * Extracts concrete numeric/unit equations (e.g. `sqrt(250e-9 / 100e-12) = 50` or `5 m + 2 s = 7 m`)
 * from prose/LaTeX and verifies them deterministically with mathjs.
 */
export function extractAndVerifyEquations(text: string): MathCheckResult[] {
  const results: MathCheckResult[] = [];
  const seen = new Set<string>();

  // Collect explicit LaTeX math spans first, then standalone equation lines
  const candidates: string[] = [];
  const mathSpanRegex = /\$\$([\s\S]*?)\$\$|\$([^$\n]+?)\$/g;
  let match: RegExpExecArray | null;
  while ((match = mathSpanRegex.exec(text)) !== null) {
    const inner = (match[1] ?? match[2] ?? "").trim();
    if (inner.includes("=")) candidates.push(inner);
  }

  for (const rawLine of text.split(/\n|;/)) {
    const line = rawLine.trim();
    if (line.includes("=") && !line.includes("$") && line.length >= 5 && line.length <= 220) {
      candidates.push(line);
    }
  }

  for (const candidate of candidates) {
    if (results.length >= 6) break;

    const parts = candidate
      .split(/(?<![<>!])=(?!=)/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length < 2) continue;

    for (let i = 0; i < parts.length - 1; i++) {
      const left =
        i === 0
          ? parts[i]
              .replace(/^(?:step\s*\d+\s*[:.)-]?\s*|[\d]+[.)]\s+|[-*•]\s+)/i, "")
              .replace(/^[a-zA-Z\s]{3,}:\s*/, "")
              .trim()
          : parts[i];
      const right = parts[i + 1];

      // Only check pairs that contain digits and no English prose conjunctions
      if (!/\d/.test(left) || !/\d/.test(right)) continue;
      if (containsProseWords(left) || containsProseWords(right)) continue;
      // Skip pure variable assignments like "L = 250 nH/m" where left is just a 1-8 char symbol
      if (/^[a-zA-Z_\\{}0-9]{1,8}$/.test(left.replace(/\$/g, "").trim())) continue;

      const exprKey = `${left} = ${right}`;
      if (seen.has(exprKey)) continue;
      seen.add(exprKey);

      const res = verifyEquationPair(exprKey, left, right);
      if (res.status !== "unparsed") {
        results.push(res);
      }
      if (results.length >= 6) break;
    }
  }

  return results;
}
