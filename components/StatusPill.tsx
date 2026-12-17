import type { FindingStatus } from "@/lib/contracts/audit";

const STATUS_STYLES: Record<
  FindingStatus,
  { label: string; className: string }
> = {
  verified: {
    label: "Verified",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  missing_step: {
    label: "Missing Step",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  citation_gap: {
    label: "Citation Gap",
    className: "bg-rose-50 text-rose-700 border-rose-200",
  },
  follow_up: {
    label: "Follow up",
    className: "bg-blue-50 text-blue-700 border-blue-200",
  },
};

export function StatusPill({ status }: { status: FindingStatus }) {
  const cfg = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.className}`}
    >
      {cfg.label}
    </span>
  );
}
