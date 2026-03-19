"use client";

type Summary = {
  totalTxns: number;
  totalStls: number;
  cleanMatches: number;
  totalExceptions: number;
  matchRate: number;
};

export function SummaryCards({ summary }: { summary: Summary }) {
  const cards = [
    { label: "Transactions",  value: summary.totalTxns,       color: "text-blue-400",   bg: "bg-blue-950/40 border-blue-800" },
    { label: "Settlements",   value: summary.totalStls,       color: "text-teal-400",   bg: "bg-teal-950/40 border-teal-800" },
    { label: "Clean Matches", value: summary.cleanMatches,    color: "text-green-400",  bg: "bg-green-950/40 border-green-800" },
    { label: "Exceptions",    value: summary.totalExceptions, color: "text-red-400",    bg: "bg-red-950/40 border-red-800" },
    {
      label: "Match Rate",
      value: `${summary.matchRate}%`,
      color: summary.matchRate >= 90 ? "text-green-400" : summary.matchRate >= 75 ? "text-yellow-400" : "text-red-400",
      bg: "bg-gray-800/60 border-gray-700",
    },
  ];
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
      {cards.map((c) => (
        <div key={c.label} className={`rounded-xl border p-4 ${c.bg}`}>
          <p className="text-xs text-gray-400 uppercase tracking-wider mb-1">{c.label}</p>
          <p className={`text-3xl font-bold ${c.color}`}>{c.value}</p>
        </div>
      ))}
    </div>
  );
}
