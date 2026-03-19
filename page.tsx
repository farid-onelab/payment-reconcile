"use client";

import { useMemo, useState } from "react";
import {
  generateTransactions,
  generateSettlements,
  reconcile,
  buildSummary,
  REASON_META,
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
      {/* ── Header ── */}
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

      {/* ── Tabs ── */}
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
            {/* Recent exceptions preview */}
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
            {/* Filter bar */}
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

        {activeTab === "Input Data" && (
          <DataPreview txns={txns} stls={stls} onDataChange={() => {}} />
        )}
      </main>
    </div>
  );
}
