"use client";

const SEV_COLOR: Record<string, string> = {
  HIGH:   "bg-red-500",
  MEDIUM: "bg-yellow-500",
  LOW:    "bg-blue-500",
};
const SEV_TEXT: Record<string, string> = {
  HIGH: "text-red-400", MEDIUM: "text-yellow-400", LOW: "text-blue-400",
};
import { REASON_META } from "@/lib/reconciliation";

export function BreakdownChart({ breakdown }: { breakdown: Record<string, number> }) {
  const max = Math.max(...Object.values(breakdown), 1);
  const entries = Object.entries(breakdown).sort((a, b) => b[1] - a[1]);

  return (
    <div className="bg-gray-900 rounded-xl border border-gray-800 p-5">
      <h2 className="text-sm font-semibold text-gray-300 mb-4 uppercase tracking-wider">
        Exception Breakdown
      </h2>
      <div className="space-y-3">
        {entries.map(([code, count]) => {
          const meta = REASON_META[code as keyof typeof REASON_META];
          const sev = meta?.severity ?? "LOW";
          const pct = (count / max) * 100;
          return (
            <div key={code}>
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${SEV_TEXT[sev]} bg-gray-800`}>
                    {sev}
                  </span>
                  <span className="text-sm text-gray-200 font-mono">{code}</span>
                </div>
                <span className="text-sm font-bold text-white">{count}</span>
              </div>
              <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${SEV_COLOR[sev]}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className="text-xs text-gray-500 mt-0.5">{meta?.description}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
