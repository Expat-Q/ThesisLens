import type { SamplePreset } from "@/lib/contracts/audit";

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: "stem-math",
    label: "STEM / Math Question",
    mode: "ask",
    title: "Lossless Transmission Line Impedance & Reflection",
    submissionText:
      "Derive the characteristic impedance Z0 of a lossless transmission line and find the voltage reflection coefficient and percentage of reflected power when terminated with a 75 ohm load (given L = 250 nH/m, C = 100 pF/m).",
    rubricText: `- State lossless assumptions explicitly (R = 0, G = 0)
- Derive Z0 accurately with units
- Compute voltage reflection coefficient Gamma
- Distinguish |Gamma| from reflected power |Gamma|^2`,
  },
  {
    id: "lit-citations",
    label: "Citations Check",
    mode: "citations",
    title: "Transformers & Sparse Attention Draft",
    submissionText: `Audit these claims and citations:
1. Self-attention in standard Transformers scales quadratically O(n^2) with sequence length n (Vaswani et al., 2017, "Attention Is All You Need").
2. FlashAttention (Dao et al., 2022) computes exact attention using IO-aware tiling in SRAM without approximating the attention matrix.
3. Smith & Patel (2023) proved in "Quantum Attention Networks" that all sparse attention transformers achieve 99.8% accuracy on zero-shot theorem proving.`,
    rubricText: `- Verify Big-O complexity and attribution
- Flag any unverified or fabricated citations`,
  },
  {
    id: "audit-draft",
    label: "Audit Student Draft",
    mode: "audit",
    title: "Dynamic Programming Coin Change Draft",
    submissionText: `Problem: Find the minimum number of coins to make amount S given coin denominations C.

My Draft:
We use a greedy algorithm: always pick the largest coin <= remaining amount until remaining == 0.
Time complexity is O(n log n) after sorting coins.
This always produces the optimal minimum number of coins for every currency system.`,
    rubricText: `- Check if greedy is valid or provide a counterexample
- Give the correct recurrence and time/space complexity`,
  },
];
