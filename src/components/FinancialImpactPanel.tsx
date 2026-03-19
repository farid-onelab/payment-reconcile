"use client";
import type { FinancialSummary, Exception } from "@/lib/reconciliation";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 }).format(n);

const CARDS = [
  {
    key:   "confirmedLoss" as keyof FinancialSummary,
    label: "Confirmed Loss",
    desc:  "Rounding shortfalls + orphan refunds paid out",
    color: "border-red-700 bg-red-950/40",
    text:  "text-red-400",
    icon:  "↓",
  },
  {
    key:   "duplicateExposure" as keyof FinancialSummary,
    label: "Duplicate Exposure",
    desc:  "Duplicate settlements — bank may double-charge",
    color: "border-orange-700 bg-orange-950/40",
    text:  "text-orange-400",
    icon:  "⊕",
  },
  {
    key:   "delayed" as keyof FinancialSummary,
    label: "Delayed Funds",
    desc:  "Month-end txns settling next period",
    color: "border-blue-700 bg-blue-950/40",
    text:  "text-blue-400",
    icon:  "⏱",
  },
  {
    key:   "atRisk" as keyof FinancialSummary,
    label: "At Risk",
    desc:  "Unsettled transactions — revenue not received",
    color: "border-yellow-700 bg-yellow-950/40",
    text:  "text-yellow-400",
    icon:  "⚠",
  },
  {
    key:   "overpayment" as keyof FinancialSummary,
    label: "Overpayment",
    desc:  "Received more than invoiced — may need to return",
    color: "border-teal-700 bg-teal-950/40",
    text:  "text-teal-400",
    icon:  "↑",
  },
  {
    key:   "netExposure" as keyof FinancialSummary,
    label: "Net Exposure",
    desc:  "Confirmed loss + duplicate exposure + at-risk total",
    color: "border-purple-700 bg-purple-950/40",
    text:  "text-purple-300",
    icon:  "∑",
  },
];

// Per-row impact table
function ImpactTable({ exceptions }: { exceptions: Exception[] }) {
  const withImpact = exceptions.filter((e) => e.financialImpact !== 0);
  if (!withImpact.length) return null;

  const CATEGORY_STYLE: Record<string, string> = {
    confirmed_loss:     "text-red-400",
    duplicate_exposure: "text-orange-400",
    delayed:            "text-blue-400",
    at_risk:            "text-yellow-400",
    overpayment:        "text-teal-400",
  };
  const CATEGORY_LABEL: Record<string, string> = {
    confirmed_loss:     "Confirmed Loss",
    duplicate_exposure: "Duplicate Exposure",
    delayed:            "Delayed",
    at_risk:            "At Risk",
    overpayment:        "Overpayment",
  };

  return (
    <div className="mt-4">
      <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
        Per-Exception Breakdown
      </h3>
      <div className="rounded-xl border border-gray-800 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-800 text-gray-400 text-xs uppercase tracking-wider">
            <tr>
              <th className="px-4 py-3 text-left">TXN ID</th>
              <th className="px-4 py-3 text-left">Reason</th>
              <th className="px-4 py-3 text-left">Category</th>
              <th className="px-4 py-3 text-right">Impact (USD)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {withImpact.map((e, i) => (
              <tr key={i} className="bg-gray-900 hover:bg-gray-800/60 transition">
                <td className="px-4 py-2.5 font-mono text-xs text-gray-200">{e.txn_id}</td>
                <td className="px-4 py-2.5 font-mono text-xs text-gray-400">{e.reason_code}</td>
                <td className={`px-4 py-2.5 text-xs font-semibold ${CATEGORY_STYLE[e.impactCategory] ?? "text-gray-400"}`}>
                  {CATEGORY_LABEL[e.impactCategory] ?? e.impactCategory}
                </td>
                <td className={`px-4 py-2.5 text-right font-mono text-sm font-semibold ${CATEGORY_STYLE[e.impactCategory] ?? "text-gray-300"}`}>
                  {e.impactCategory === "delayed" || e.impactCategory === "at_risk"
                    ? `(${fmt(e.financialImpact)})`
                    : fmt(e.financialImpact)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function FinancialImpactPanel({
  summary,
  exceptions,
}: {
  summary: FinancialSummary;
  exceptions: Exception[];
}) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">
          💰 Financial Impact
        </h2>
        <span className="text-xs text-gray-500">All amounts in USD</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {CARDS.map((c) => {
          const val = summary[c.key] as number;
          if (val === 0) return (
            <div key={c.key} className={`rounded-xl border p-3 opacity-40 ${c.color}`}>
              <p className="text-xs text-gray-500 mb-1">{c.icon} {c.label}</p>
              <p className="text-lg font-bold text-gray-600">$0.00</p>
              <p className="text-[10px] text-gray-600 mt-1 leading-tight">{c.desc}</p>
            </div>
          );
          return (
            <div key={c.key} className={`rounded-xl border p-3 ${c.color}`}>
              <p className={`text-xs font-semibold mb-1 ${c.text}`}>{c.icon} {c.label}</p>
              <p className={`text-lg font-bold ${c.text}`}>{fmt(val)}</p>
              <p className="text-[10px] text-gray-500 mt-1 leading-tight">{c.desc}</p>
            </div>
          );
        })}
      </div>

      <ImpactTable exceptions={exceptions} />
    </div>
  );
}

