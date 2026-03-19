#!/bin/bash
# run from your project root: bash setup.sh

set -e

echo "Creating directory structure..."
mkdir -p src/app src/components src/lib

# ── globals.css ──────────────────────────────────────────────
cat > src/app/globals.css << 'EOF'
@tailwind base;
@tailwind components;
@tailwind utilities;
EOF

# ── layout.tsx ───────────────────────────────────────────────
cat > src/app/layout.tsx << 'EOF'
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Payments Reconciliation Tool",
  description: "January 2025 reconciliation dashboard",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-gray-950 text-gray-100 min-h-screen font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
EOF

# ── page.tsx ─────────────────────────────────────────────────
cat > src/app/page.tsx << 'EOF'
"use client";

import { useMemo, useState } from "react";
import {
  generateTransactions,
  generateSettlements,
  reconcile,
  buildSummary,
  type Exception,
  type ReasonCode,
} from "@/lib/reconciliation";
import { SummaryCards } from "@/components/SummaryCards";
import { ExceptionTable } from "@/components/ExceptionTable";
import { BreakdownChart } from "@/components/BreakdownChart";
import { DataPreview } from "@/components/DataPreview";
import { exportCSV, exportPDF } from "@/lib/export";

const TABS = ["Dashboard", "Exceptions", "Input Data"] as const;
type Tab = (typeof TABS)[number];

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>("Dashboard");
  const [filterCode, setFilterCode] = useState<ReasonCode | "ALL">("ALL");

  const txns = useMemo(() => generateTransactions(), []);
  const stls = useMemo(() => generateSettlements(txns), [txns]);
  const exceptions = useMemo(() => reconcile(txns, stls), [txns, stls]);
  const summary = useMemo(() => buildSummary(txns, stls, exceptions), [txns, stls, exceptions]);

  const filtered: Exception[] =
    filterCode === "ALL" ? exceptions : exceptions.filter((e) => e.reason_code === filterCode);

  const codes = Object.keys(summary.breakdown) as ReasonCode[];

  return (
    <div className="min-h-screen bg-gray-950">
      <header className="bg-gray-900 border-b border-gray-800 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            💳 Payments Reconciliation
          </h1>
          <p className="text-xs text-gray-400 mt-0.5">Period: January 2025</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => exportCSV(exceptions)}
            className="text-sm bg-gray-700 hover:bg-gray-600 text-white px-3 py-1.5 rounded-md transition"
          >
            ↓ CSV
          </button>
          <button
            onClick={() => exportPDF(txns, stls, exceptions, summary)}
            className="text-sm bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-md transition"
          >
            ↓ PDF
          </button>
        </div>
      </header>

      <nav className="bg-gray-900 border-b border-gray-800 px-6 flex gap-1">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setActiveTab(t)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition ${
              activeTab === t
                ? "border-indigo-500 text-indigo-400"
                : "border-transparent text-gray-400 hover:text-white"
            }`}
          >
            {t}
          </button>
        ))}
      </nav>

      <main className="px-6 py-6 max-w-7xl mx-auto">
        {activeTab === "Dashboard" && (
          <div className="space-y-6">
            <SummaryCards summary={summary} />
            <BreakdownChart breakdown={summary.breakdown} />
            <div>
              <h2 className="text-sm font-semibold text-gray-300 mb-3 uppercase tracking-wider">
                Recent Exceptions
              </h2>
              <ExceptionTable exceptions={exceptions.slice(0, 5)} compact />
            </div>
          </div>
        )}
        {activeTab === "Exceptions" && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 items-center">
              <span className="text-sm text-gray-400">Filter:</span>
              <button
                onClick={() => setFilterCode("ALL")}
                className={`text-xs px-3 py-1 rounded-full border transition ${
                  filterCode === "ALL"
                    ? "bg-indigo-600 border-indigo-500 text-white"
                    : "border-gray-600 text-gray-400 hover:border-gray-400"
                }`}
              >
                All ({exceptions.length})
              </button>
              {codes.map((c) => (
                <button
                  key={c}
                  onClick={() => setFilterCode(c)}
                  className={`text-xs px-3 py-1 rounded-full border transition ${
                    filterCode === c
                      ? "bg-indigo-600 border-indigo-500 text-white"
                      : "border-gray-600 text-gray-400 hover:border-gray-400"
                  }`}
                >
                  {c} ({summary.breakdown[c]})
                </button>
              ))}
            </div>
            <ExceptionTable exceptions={filtered} />
          </div>
        )}
        {activeTab === "Input Data" && <DataPreview txns={txns} stls={stls} />}
      </main>
    </div>
  );
}
EOF

# ── SummaryCards.tsx ─────────────────────────────────────────
cat > src/components/SummaryCards.tsx << 'EOF'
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
EOF

# ── BreakdownChart.tsx ───────────────────────────────────────
cat > src/components/BreakdownChart.tsx << 'EOF'
"use client";
import { REASON_META } from "@/lib/reconciliation";

const SEV_COLOR: Record<string, string> = {
  HIGH: "bg-red-500", MEDIUM: "bg-yellow-500", LOW: "bg-blue-500",
};
const SEV_TEXT: Record<string, string> = {
  HIGH: "text-red-400", MEDIUM: "text-yellow-400", LOW: "text-blue-400",
};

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
                  className={`h-full rounded-full ${SEV_COLOR[sev]}`}
                  style={{ width: `${(count / max) * 100}%` }}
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
EOF

# ── ExceptionTable.tsx ───────────────────────────────────────
cat > src/components/ExceptionTable.tsx << 'EOF'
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

export function ExceptionTable({ exceptions, compact = false }: { exceptions: Exception[]; compact?: boolean }) {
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
                  <td className="px-4 py-3 text-gray-400 text-xs">{ex.txn_date ?? ex.settle_date ?? "—"}</td>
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
EOF

# ── DataPreview.tsx ──────────────────────────────────────────
cat > src/components/DataPreview.tsx << 'EOF'
"use client";
import type { Transaction, Settlement } from "@/lib/reconciliation";

function Table({ data }: { data: Record<string, unknown>[] }) {
  if (!data.length) return null;
  const cols = Object.keys(data[0]);
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-800">
      <table className="w-full text-sm">
        <thead className="bg-gray-800 text-gray-400 text-xs uppercase tracking-wider">
          <tr>{cols.map((c) => <th key={c} className="px-4 py-3 text-left whitespace-nowrap">{c}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-gray-800">
          {data.map((row, i) => (
            <tr key={i} className={i % 2 === 0 ? "bg-gray-900" : "bg-gray-900/50"}>
              {cols.map((c) => (
                <td key={c} className="px-4 py-2.5 text-gray-300 font-mono text-xs whitespace-nowrap">
                  {String(row[c])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DataPreview({ txns, stls }: { txns: Transaction[]; stls: Settlement[] }) {
  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-sm font-semibold text-gray-300 mb-3 uppercase tracking-wider">
          Transactions ({txns.length} rows)
        </h2>
        <Table data={txns as unknown as Record<string, unknown>[]} />
      </div>
      <div>
        <h2 className="text-sm font-semibold text-gray-300 mb-3 uppercase tracking-wider">
          Settlements ({stls.length} rows)
        </h2>
        <Table data={stls as unknown as Record<string, unknown>[]} />
      </div>
    </div>
  );
}
EOF

# ── reconciliation.ts ────────────────────────────────────────
cat > src/lib/reconciliation.ts << 'EOF'
export type Transaction = {
  txn_id: string;
  txn_date: string;
  amount: number;
  currency: string;
  merchant: string;
  status: string;
};

export type Settlement = {
  settlement_id: string;
  txn_id: string;
  settle_date: string;
  amount: number;
  currency: string;
  status: string;
};

export type Exception = {
  txn_id: string;
  settlement_id: string | null;
  reason_code: ReasonCode;
  description: string;
  txn_amount: number | null;
  settle_amount: number | null;
  txn_date: string | null;
  settle_date: string | null;
  severity: "HIGH" | "MEDIUM" | "LOW";
  delta: number | null;
};

export type ReasonCode =
  | "AMOUNT_MISMATCH"
  | "DUPLICATE_SETTLEMENT"
  | "CROSS_MONTH_SETTLEMENT"
  | "ORPHAN_REFUND"
  | "UNMATCHED_SETTLEMENT"
  | "MISSING_SETTLEMENT";

export const REASON_META: Record<
  ReasonCode,
  { description: string; severity: "HIGH" | "MEDIUM" | "LOW"; tip: string }
> = {
  DUPLICATE_SETTLEMENT: {
    severity: "HIGH",
    description: "Multiple settlements found for the same txn_id.",
    tip: "Void the duplicate (SET_DUP). Confirm with bank ops only one settlement was funded.",
  },
  ORPHAN_REFUND: {
    severity: "HIGH",
    description: "Refund settlement has no matching original transaction.",
    tip: "Escalate to fraud/ops team. Do not release funds until verified.",
  },
  CROSS_MONTH_SETTLEMENT: {
    severity: "MEDIUM",
    description: "Jan-31 txn; settlement fell in February (outside window).",
    tip: "Carry forward to February reconciliation run. No financial loss expected.",
  },
  AMOUNT_MISMATCH: {
    severity: "MEDIUM",
    description: "Txn amount does not equal settlement amount (rounding or error).",
    tip: "Internal system uses 4 dp; bank rounds to 2 dp. Review rounding SLA.",
  },
  MISSING_SETTLEMENT: {
    severity: "LOW",
    description: "Transaction has no matching settlement record.",
    tip: "Check bank portal — settlement may be delayed or misfiled.",
  },
  UNMATCHED_SETTLEMENT: {
    severity: "LOW",
    description: "Settlement has no corresponding transaction record.",
    tip: "Check bank portal — settlement may be delayed or misfiled.",
  },
};

function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

function addDays(dateStr: string, n: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

export function generateTransactions(): Transaction[] {
  const rng = seededRandom(42);
  const merchants = ["MERCHANT_01","MERCHANT_02","MERCHANT_03","MERCHANT_04","MERCHANT_05"];
  const rows: Transaction[] = [];
  for (let i = 1; i <= 20; i++) {
    const day = Math.floor(rng() * 30) + 1;
    const amount = parseFloat((rng() * 490 + 10).toFixed(4));
    rows.push({
      txn_id: `TXN${String(i).padStart(4, "0")}`,
      txn_date: `2025-01-${String(day).padStart(2, "0")}`,
      amount,
      currency: "USD",
      merchant: merchants[Math.floor(rng() * 5)],
      status: "CAPTURED",
    });
  }
  rows.push({ txn_id: "TXN_XMONTH", txn_date: "2025-01-31", amount: 150.0, currency: "USD", merchant: "MERCHANT_01", status: "CAPTURED" });
  return rows;
}

export function generateSettlements(txns: Transaction[]): Settlement[] {
  const rng = seededRandom(42);
  const rows: Settlement[] = [];
  for (const t of txns) {
    const delay = Math.floor(rng() * 2) + 1;
    const bankAmt = parseFloat(t.amount.toFixed(2));
    rows.push({
      settlement_id: `SET${String(rows.length + 1).padStart(4, "0")}`,
      txn_id: t.txn_id,
      settle_date: addDays(t.txn_date, delay),
      amount: bankAmt,
      currency: "USD",
      status: "SETTLED",
    });
  }
  const dup = { ...rows[4], settlement_id: "SET_DUP" };
  rows.push(dup);
  rows.push({ settlement_id: "SET_REFUND", txn_id: "TXN_ORPHAN_REF", settle_date: "2025-01-15", amount: -75.0, currency: "USD", status: "REFUNDED" });
  return rows.filter((r) => r.txn_id !== "TXN_XMONTH");
}

export function reconcile(txns: Transaction[], stls: Settlement[]): Exception[] {
  const exceptions: Exception[] = [];
  const matchedSetIds = new Set<string>();
  const stlIdx: Record<string, Settlement[]> = {};
  for (const s of stls) {
    if (!stlIdx[s.txn_id]) stlIdx[s.txn_id] = [];
    stlIdx[s.txn_id].push(s);
  }
  for (const t of txns) {
    const matches = stlIdx[t.txn_id] ?? [];
    if (matches.length === 0) {
      exceptions.push(makeExc(t.txn_id, null, "MISSING_SETTLEMENT", t.amount, null, t.txn_date, null));
      continue;
    }
    if (matches.length > 1) {
      for (const s of matches) {
        exceptions.push(makeExc(t.txn_id, s.settlement_id, "DUPLICATE_SETTLEMENT", t.amount, s.amount, t.txn_date, s.settle_date));
        matchedSetIds.add(s.settlement_id);
      }
      continue;
    }
    const s = matches[0];
    matchedSetIds.add(s.settlement_id);
    if (parseFloat(t.amount.toFixed(2)) !== parseFloat(s.amount.toFixed(2))) {
      exceptions.push(makeExc(t.txn_id, s.settlement_id, "AMOUNT_MISMATCH", t.amount, s.amount, t.txn_date, s.settle_date));
    }
  }
  for (const ex of exceptions) {
    if (ex.reason_code === "MISSING_SETTLEMENT" && ex.txn_date === "2025-01-31") {
      ex.reason_code = "CROSS_MONTH_SETTLEMENT";
      ex.description = REASON_META.CROSS_MONTH_SETTLEMENT.description;
      ex.severity    = REASON_META.CROSS_MONTH_SETTLEMENT.severity;
    }
  }
  for (const s of stls) {
    if (!matchedSetIds.has(s.settlement_id)) {
      const code: ReasonCode = s.amount < 0 ? "ORPHAN_REFUND" : "UNMATCHED_SETTLEMENT";
      exceptions.push(makeExc(s.txn_id, s.settlement_id, code, null, s.amount, null, s.settle_date));
    }
  }
  return exceptions;
}

function makeExc(txn_id: string, settlement_id: string | null, code: ReasonCode, txn_amount: number | null, settle_amount: number | null, txn_date: string | null, settle_date: string | null): Exception {
  const meta = REASON_META[code];
  const delta = txn_amount !== null && settle_amount !== null ? parseFloat((txn_amount - settle_amount).toFixed(4)) : null;
  return { txn_id, settlement_id, reason_code: code, description: meta.description, severity: meta.severity, txn_amount, settle_amount, txn_date, settle_date, delta };
}

export function buildSummary(txns: Transaction[], stls: Settlement[], exceptions: Exception[]) {
  const exceptionTxnIds = new Set(exceptions.map((e) => e.txn_id));
  const cleanMatches = txns.filter((t) => !exceptionTxnIds.has(t.txn_id)).length;
  const breakdown = exceptions.reduce((acc, e) => {
    acc[e.reason_code] = (acc[e.reason_code] ?? 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  return { totalTxns: txns.length, totalStls: stls.length, cleanMatches, totalExceptions: exceptions.length, matchRate: parseFloat(((cleanMatches / txns.length) * 100).toFixed(1)), breakdown };
}
EOF

# ── export.ts ────────────────────────────────────────────────
cat > src/lib/export.ts << 'EOF'
import type { Transaction, Settlement, Exception } from "./reconciliation";
import { REASON_META } from "./reconciliation";

export function exportCSV(exceptions: Exception[]) {
  const headers = ["txn_id","settlement_id","reason_code","severity","description","txn_amount","settle_amount","delta","txn_date","settle_date"];
  const rows = exceptions.map((e) =>
    [e.txn_id, e.settlement_id ?? "", e.reason_code, e.severity, `"${e.description}"`, e.txn_amount ?? "", e.settle_amount ?? "", e.delta ?? "", e.txn_date ?? "", e.settle_date ?? ""].join(",")
  );
  const csv = [headers.join(","), ...rows].join("\n");
  download("exceptions_report.csv", "text/csv", csv);
}

type Summary = { totalTxns: number; totalStls: number; cleanMatches: number; totalExceptions: number; matchRate: number; breakdown: Record<string, number> };

export async function exportPDF(txns: Transaction[], stls: Settlement[], exceptions: Exception[], summary: Summary) {
  const { default: jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const DARK: [number,number,number] = [20,20,50];
  const WHITE: [number,number,number] = [255,255,255];
  const W = doc.internal.pageSize.getWidth();
  const SEV_RGB: Record<string,[number,number,number]> = { HIGH:[255,180,180], MEDIUM:[255,230,153], LOW:[204,229,255] };

  doc.setFillColor(...DARK); doc.rect(0,0,W,22,"F");
  doc.setTextColor(...WHITE); doc.setFontSize(18); doc.setFont("helvetica","bold");
  doc.text("Payments Reconciliation Report — January 2025", W/2, 10, {align:"center"});
  doc.setFontSize(10); doc.setFont("helvetica","normal");
  doc.text("Generated: March 2026", W/2, 17, {align:"center"});
  doc.setTextColor(0,0,0);

  const stats = [["Transactions",summary.totalTxns],["Settlements",summary.totalStls],["Clean Matches",summary.cleanMatches],["Exceptions",summary.totalExceptions],["Match Rate",`${summary.matchRate}%`]];
  const boxW = 44; let bx = 14;
  for (const [label,val] of stats) {
    doc.setFillColor(230,235,255); doc.setDrawColor(180,190,220);
    doc.roundedRect(bx,26,boxW,16,2,2,"FD");
    doc.setFont("helvetica","bold"); doc.setFontSize(12); doc.text(String(val), bx+boxW/2, 34, {align:"center"});
    doc.setFont("helvetica","normal"); doc.setFontSize(9); doc.text(String(label), bx+boxW/2, 39, {align:"center"});
    bx += boxW+3;
  }

  autoTable(doc, {
    startY: 48,
    head: [["#","TXN ID","Settlement ID","Reason Code","Sev","Txn Amt","Set Amt","Delta","Date","Description"]],
    body: exceptions.map((e,i) => [i+1, e.txn_id, e.settlement_id??"—", e.reason_code, e.severity, e.txn_amount!=null?`$${e.txn_amount.toFixed(4)}`:"—", e.settle_amount!=null?`$${e.settle_amount.toFixed(2)}`:"—", e.delta!=null&&e.delta!==0?(e.delta>0?`+${e.delta.toFixed(4)}`:e.delta.toFixed(4)):"—", e.txn_date??e.settle_date??"—", e.description]),
    styles: {fontSize:7.5,cellPadding:2},
    headStyles: {fillColor:DARK,textColor:WHITE,fontStyle:"bold"},
    willDrawCell: (data: {section: string; row: {index: number}}) => {
      if (data.section==="body") { const rgb=SEV_RGB[exceptions[data.row.index]?.severity]??[255,255,255]; doc.setFillColor(...rgb); }
    },
    columnStyles: {9:{cellWidth:60}},
  });

  doc.addPage();
  doc.setFillColor(...DARK); doc.rect(0,0,W,16,"F");
  doc.setTextColor(...WHITE); doc.setFont("helvetica","bold"); doc.setFontSize(14);
  doc.text("Error Annotations & Remediation Guide", W/2, 10, {align:"center"});
  doc.setTextColor(0,0,0);
  let y=24;
  for (const [code,meta] of Object.entries(REASON_META)) {
    const rgb=SEV_RGB[meta.severity]??[240,240,240];
    doc.setFillColor(...rgb); doc.setDrawColor(200,200,200);
    doc.roundedRect(10,y,W-20,20,2,2,"FD");
    doc.setFont("helvetica","bold"); doc.setFontSize(10); doc.text(`${code}  [${meta.severity}]`,14,y+7);
    doc.setFont("helvetica","normal"); doc.setFontSize(8.5); doc.text(meta.description,14,y+13);
    doc.setTextColor(80,80,120); doc.text(`Action: ${meta.tip}`,14,y+19);
    doc.setTextColor(0,0,0); y+=26;
  }
  doc.save("exceptions_report.pdf");
}

function download(filename: string, mime: string, content: string) {
  const blob = new Blob([content], {type:mime});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href=url; a.download=filename; a.click();
  URL.revokeObjectURL(url);
}
EOF

echo ""
echo "Done! Directory structure:"
find src -type f | sort
echo ""
echo "Now run: npm run dev"
