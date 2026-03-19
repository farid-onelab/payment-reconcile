"use client";
import { useState } from "react";
import type { Exception } from "@/lib/reconciliation";
import { REASON_META } from "@/lib/reconciliation";

const SEV_BADGE: Record<string, string> = {
  HIGH:   "bg-red-900/60 text-red-300 border border-red-700",
  MEDIUM: "bg-yellow-900/60 text-yellow-300 border border-yellow-700",
  LOW:    "bg-blue-900/60 text-blue-300 border border-blue-700",
};
const CODE_ROW: Record<string, string> = {
  DUPLICATE_SETTLEMENT:   "border-l-4 border-red-500",
  ORPHAN_REFUND:          "border-l-4 border-pink-500",
  CROSS_MONTH_SETTLEMENT: "border-l-4 border-blue-500",
  AMOUNT_MISMATCH:        "border-l-4 border-yellow-500",
  MISSING_SETTLEMENT:     "border-l-4 border-gray-500",
  UNMATCHED_SETTLEMENT:   "border-l-4 border-teal-500",
};

export function ExceptionTable({
  exceptions,
  compact = false,
}: {
  exceptions: Exception[];
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);

  if (exceptions.length === 0)
    return <p className="text-gray-500 text-sm py-4">No exceptions found.</p>;

  return (
    <div className="rounded-xl border border-gray-800 overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-gray-800 text-gray-400 text-xs uppercase tracking-wider">
          <tr>
            <th className="px-4 py-3 text-left">TXN ID</th>
            <th className="px-4 py-3 text-left">Settlement ID</th>
            <th className="px-4 py-3 text-left">Reason Code</th>
            <th className="px-4 py-3 text-left">Sev</th>
            {!compact && <th className="px-4 py-3 text-right">Txn Amt</th>}
            {!compact && <th className="px-4 py-3 text-right">Set Amt</th>}
            {!compact && <th className="px-4 py-3 text-right">Delta</th>}
            <th className="px-4 py-3 text-left">Date</th>
            <th className="px-4 py-3"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-800">
          {exceptions.map((ex, i) => {
            const key = `${ex.txn_id}-${ex.settlement_id}-${i}`;
            const isOpen = expanded === key;
            const tip = REASON_META[ex.reason_code]?.tip;
            return (
              <>
                <tr
                  key={key}
                  className={`bg-gray-900 hover:bg-gray-800/80 transition cursor-pointer ${CODE_ROW[ex.reason_code] ?? ""}`}
                  onClick={() => setExpanded(isOpen ? null : key)}
                >
                  <td className="px-4 py-3 font-mono text-gray-200">{ex.txn_id}</td>
                  <td className="px-4 py-3 font-mono text-gray-400">{ex.settlement_id ?? "—"}</td>
                  <td className="px-4 py-3 font-mono text-xs text-gray-300">{ex.reason_code}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${SEV_BADGE[ex.severity]}`}>
                      {ex.severity}
                    </span>
                  </td>
                  {!compact && (
                    <td className="px-4 py-3 text-right text-gray-300">
                      {ex.txn_amount != null ? `$${ex.txn_amount.toFixed(4)}` : "—"}
                    </td>
                  )}
                  {!compact && (
                    <td className="px-4 py-3 text-right text-gray-300">
                      {ex.settle_amount != null ? `$${ex.settle_amount.toFixed(2)}` : "—"}
                    </td>
                  )}
                  {!compact && (
                    <td className={`px-4 py-3 text-right font-mono text-xs ${ex.delta && ex.delta !== 0 ? "text-yellow-400" : "text-gray-500"}`}>
                      {ex.delta != null ? (ex.delta > 0 ? `+${ex.delta.toFixed(4)}` : ex.delta.toFixed(4)) : "—"}
                    </td>
                  )}
                  <td className="px-4 py-3 text-gray-400 text-xs">
                    {ex.txn_date ?? ex.settle_date ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{isOpen ? "▲" : "▼"}</td>
                </tr>
                {isOpen && (
                  <tr key={key + "-detail"} className="bg-gray-800/50">
                    <td colSpan={compact ? 5 : 9} className="px-6 py-4">
                      <div className="flex gap-2 items-start">
                        <span className="text-yellow-400 text-base mt-0.5">⚠</span>
                        <div>
                          <p className="text-sm text-gray-200 font-medium mb-1">{ex.description}</p>
                          <p className="text-xs text-gray-400">{tip}</p>
                          {ex.delta != null && ex.delta !== 0 && (
                            <p className="text-xs text-yellow-300 mt-1">
                              Amount delta: ${Math.abs(ex.delta).toFixed(4)} — bank rounded from{" "}
                              {ex.txn_amount?.toFixed(4)} to {ex.settle_amount?.toFixed(2)}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
