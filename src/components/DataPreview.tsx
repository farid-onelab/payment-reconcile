"use client";

import { useState, useRef, useCallback } from "react";
import type { Transaction, Settlement, ErrorFlags } from "@/lib/reconciliation";
import {
  generateTransactions, generateSettlements,
  parseTransactionCSV, parseSettlementCSV,
  sortTransactions, sortSettlements,
  txnCSVTemplate, stlCSVTemplate,
  calcErrorBudget,
} from "@/lib/reconciliation";

// ── Budget info badge ────────────────────────────────────────────────────────
function BudgetInfo({ n, flags }: { n: number; flags: ErrorFlags }) {
  const active = Object.values(flags).filter(Boolean).length;
  if (active === 0) return (
    <p className="text-xs text-gray-500 text-center">No error flags selected — all rows will be clean matches.</p>
  );
  const { total, pct, rounding, capped } = calcErrorBudget(n, flags);
  return (
    <div className={`rounded-lg px-4 py-2.5 text-xs flex flex-wrap gap-x-4 gap-y-1 items-center border
      ${capped ? "bg-green-950/30 border-green-800 text-green-300" : "bg-yellow-950/30 border-yellow-800 text-yellow-300"}`}>
      <span>
        {capped ? "✅" : "⚠"} <strong>{total} errors</strong> injected ({pct}% of {n} rows)
      </span>
      <span className="text-gray-400">|</span>
      <span>Budget: <strong>max({active} flags, ⌊{n}×10%⌋) = {Math.max(active, Math.floor(n * 0.10))}</strong></span>
      {rounding > 0 && <span className="text-gray-400">Rounding slots: {rounding}</span>}
      {!capped && (
        <span className="w-full text-yellow-400">
          Dataset too small for all flags to stay under 10%. Increase row count to ≥{active * 10} for strict cap.
        </span>
      )}
    </div>
  );
}

const MONTHS = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December",
];

// ── tiny badge ────────────────────────────────────────────────────────────────
function SourceBadge({ source }: { source?: string }) {
  return source === "uploaded"
    ? <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-indigo-900/60 text-indigo-300 border border-indigo-700">CSV</span>
    : <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-gray-700 text-gray-400 border border-gray-600">GEN</span>;
}

// ── generic data table ────────────────────────────────────────────────────────
function DataTable({ data, highlightCol }: { data: Record<string, unknown>[]; highlightCol?: string }) {
  if (!data.length) return <p className="text-gray-500 text-sm py-4 px-2">No data. Generate or upload below.</p>;
  const cols = Object.keys(data[0]).filter((c) => c !== "source");
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-800">
      <table className="w-full text-sm">
        <thead className="bg-gray-800 text-gray-400 text-xs uppercase tracking-wider">
          <tr>
            {cols.map((c) => (
              <th key={c} className={`px-4 py-3 text-left whitespace-nowrap ${c === highlightCol ? "text-yellow-400" : ""}`}>
                {c}
              </th>
            ))}
            <th className="px-4 py-3 text-left">source</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-800">
          {data.map((row, i) => (
            <tr key={i} className={`${i % 2 === 0 ? "bg-gray-900" : "bg-gray-900/50"} hover:bg-gray-800/60 transition`}>
              {cols.map((c) => (
                <td key={c} className={`px-4 py-2.5 font-mono text-xs whitespace-nowrap ${c === highlightCol ? "text-yellow-300 font-semibold" : "text-gray-300"}`}>
                  {String(row[c])}
                </td>
              ))}
              <td className="px-4 py-2.5">
                <SourceBadge source={row.source as string} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── CSV upload zone ───────────────────────────────────────────────────────────
function UploadZone({
  label, onParsed, template,
}: {
  label: string;
  onParsed: (rows: Transaction[] | Settlement[]) => void;
  template: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handle = useCallback((text: string) => {
    try {
      const parsed = label === "Transactions"
        ? parseTransactionCSV(text)
        : parseSettlementCSV(text);
      if (!parsed.length) { setFeedback("No valid rows found — check column headers."); return; }
      onParsed(parsed as Transaction[] & Settlement[]);
      setFeedback(`✓ Loaded ${parsed.length} row(s)`);
    } catch {
      setFeedback("Parse error — check your CSV format.");
    }
  }, [label, onParsed]);

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => handle(ev.target?.result as string);
    reader.readAsText(file);
    e.target.value = "";
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDrag(false);
    const file = e.dataTransfer.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => handle(ev.target?.result as string);
    reader.readAsText(file);
  };

  const downloadTemplate = () => {
    const blob = new Blob([template], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${label.toLowerCase().replace(" ", "_")}_template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
          Upload {label} CSV
        </span>
        <button
          onClick={downloadTemplate}
          className="text-xs text-indigo-400 hover:text-indigo-300 underline transition"
        >
          ↓ Download template
        </button>
      </div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
        onClick={() => ref.current?.click()}
        className={`border-2 border-dashed rounded-xl px-6 py-5 text-center cursor-pointer transition
          ${drag ? "border-indigo-400 bg-indigo-950/30" : "border-gray-700 hover:border-gray-500 bg-gray-900/40"}`}
      >
        <p className="text-sm text-gray-400">
          Drag & drop a <code className="text-indigo-400">.csv</code> here, or click to browse
        </p>
        <p className="text-xs text-gray-600 mt-1">
          Required columns: {label === "Transactions"
            ? "txn_id, txn_date, amount, currency, merchant, status"
            : "settlement_id, txn_id, settle_date, amount, currency, status"}
        </p>
        <input ref={ref} type="file" accept=".csv,text/csv" className="hidden" onChange={onFile} />
      </div>
      {feedback && (
        <p className={`text-xs px-2 ${feedback.startsWith("✓") ? "text-green-400" : "text-red-400"}`}>
          {feedback}
        </p>
      )}
    </div>
  );
}

// ── main component ────────────────────────────────────────────────────────────
export function DataPreview({
  txns, stls,
  onDataChange,
}: {
  txns: Transaction[];
  stls: Settlement[];
  onDataChange: (txns: Transaction[], stls: Settlement[]) => void;
}) {
  // Generate panel state
  const [genYear,  setGenYear]  = useState(2025);
  const [genMonth, setGenMonth] = useState(1);
  const [genCount, setGenCount] = useState(20);
  const [flags, setFlags] = useState<ErrorFlags>({
    crossMonth: true, rounding: true, duplicate: true, orphanRefund: true,
  });

  const toggleFlag = (k: keyof ErrorFlags) =>
    setFlags((f) => ({ ...f, [k]: !f[k] }));

  const handleGenerate = () => {
    const newTxns = generateTransactions(genYear, genMonth, genCount, flags, genYear * 100 + genMonth);
    const newStls = generateSettlements(newTxns, flags, genYear * 100 + genMonth);
    const merged  = sortTransactions([...txns.filter((t) => t.source === "uploaded"), ...newTxns]);
    const mergedS = sortSettlements([...stls.filter((s) => s.source === "uploaded"), ...newStls]);
    onDataChange(merged, mergedS);
  };

  const handleClearGenerated = () => {
    onDataChange(txns.filter((t) => t.source === "uploaded"), stls.filter((s) => s.source === "uploaded"));
  };

  const handleUploadTxns = (rows: Transaction[]) => {
    const merged = sortTransactions([...txns, ...rows]);
    onDataChange(merged, stls);
  };

  const handleUploadStls = (rows: Settlement[]) => {
    const merged = sortSettlements([...stls, ...rows]);
    onDataChange(txns, merged);
  };

  const handleClearUploaded = () => {
    onDataChange(txns.filter((t) => t.source === "generated"), stls.filter((s) => s.source === "generated"));
  };

  const generatedTxnCount  = txns.filter((t) => t.source === "generated").length;
  const uploadedTxnCount   = txns.filter((t) => t.source === "uploaded").length;
  const generatedStlCount  = stls.filter((s) => s.source === "generated").length;
  const uploadedStlCount   = stls.filter((s) => s.source === "uploaded").length;

  return (
    <div className="space-y-8">

      {/* ── GENERATE PANEL ─────────────────────────────────────────────── */}
      <div className="bg-gray-900 border border-gray-700 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white uppercase tracking-wider">
            ⚡ Generate Synthetic Data
          </h3>
          {generatedTxnCount > 0 && (
            <button
              onClick={handleClearGenerated}
              className="text-xs text-red-400 hover:text-red-300 transition"
            >
              Clear generated
            </button>
          )}
        </div>

        {/* Month / Year / Count */}
        <div className="flex flex-wrap gap-4 items-end">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-400">Month</label>
            <select
              value={genMonth}
              onChange={(e) => setGenMonth(Number(e.target.value))}
              className="bg-gray-800 border border-gray-600 text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>{m}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-400">Year</label>
            <select
              value={genYear}
              onChange={(e) => setGenYear(Number(e.target.value))}
              className="bg-gray-800 border border-gray-600 text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {[2023,2024,2025,2026].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-400">Row count</label>
            <input
              type="number" min={5} max={200} value={genCount}
              onChange={(e) => setGenCount(Number(e.target.value))}
              className="bg-gray-800 border border-gray-600 text-white text-sm rounded-lg px-3 py-2 w-24 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Error flags */}
        <div>
          <p className="text-xs text-gray-400 mb-2">Include errors:</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(flags) as (keyof ErrorFlags)[]).map((k) => (
              <button
                key={k}
                onClick={() => toggleFlag(k)}
                className={`text-xs px-3 py-1.5 rounded-full border transition font-medium ${
                  flags[k]
                    ? "bg-indigo-600 border-indigo-500 text-white"
                    : "bg-gray-800 border-gray-600 text-gray-400 hover:border-gray-400"
                }`}
              >
                {k === "crossMonth" && "Cross-Month"}
                {k === "rounding"   && "Rounding Diff"}
                {k === "duplicate"  && "Duplicate Settlement"}
                {k === "orphanRefund" && "Orphan Refund"}
              </button>
            ))}
          </div>
        </div>

        {/* Budget info */}
        <BudgetInfo n={genCount} flags={flags} />

        <button
          onClick={handleGenerate}
          className="w-full bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold py-2.5 rounded-xl transition"
        >
          Generate {genCount} transactions for {MONTHS[genMonth - 1]} {genYear}
        </button>
      </div>

      {/* ── UPLOAD PANEL ──────────────────────────────────────────────────── */}
      <div className="bg-gray-900 border border-gray-700 rounded-2xl p-5 space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white uppercase tracking-wider">
            📂 Upload CSV Data
          </h3>
          {uploadedTxnCount + uploadedStlCount > 0 && (
            <button
              onClick={handleClearUploaded}
              className="text-xs text-red-400 hover:text-red-300 transition"
            >
              Clear uploaded
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <UploadZone label="Transactions" onParsed={handleUploadTxns as (r: Transaction[] | Settlement[]) => void} template={txnCSVTemplate()} />
          <UploadZone label="Settlements"  onParsed={handleUploadStls as (r: Transaction[] | Settlement[]) => void} template={stlCSVTemplate()} />
        </div>
      </div>

      {/* ── DATA TABLES ───────────────────────────────────────────────────── */}
      <div className="space-y-6">
        {/* Transactions */}
        <div>
          <div className="flex items-center gap-3 mb-3">
            <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">
              Transactions
            </h2>
            <span className="text-xs bg-gray-800 text-gray-400 px-2 py-0.5 rounded-full">
              {txns.length} rows
            </span>
            {generatedTxnCount > 0 && (
              <span className="text-xs bg-gray-700 text-gray-300 px-2 py-0.5 rounded-full">
                {generatedTxnCount} generated
              </span>
            )}
            {uploadedTxnCount > 0 && (
              <span className="text-xs bg-indigo-900/60 text-indigo-300 px-2 py-0.5 rounded-full border border-indigo-700">
                {uploadedTxnCount} uploaded
              </span>
            )}
          </div>
          <DataTable data={txns as unknown as Record<string, unknown>[]} />
        </div>

        {/* Settlements */}
        <div>
          <div className="flex items-center gap-3 mb-3">
            <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">
              Settlements
            </h2>
            <span className="text-xs bg-gray-800 text-gray-400 px-2 py-0.5 rounded-full">
              {stls.length} rows
            </span>
            {generatedStlCount > 0 && (
              <span className="text-xs bg-gray-700 text-gray-300 px-2 py-0.5 rounded-full">
                {generatedStlCount} generated
              </span>
            )}
            {uploadedStlCount > 0 && (
              <span className="text-xs bg-indigo-900/60 text-indigo-300 px-2 py-0.5 rounded-full border border-indigo-700">
                {uploadedStlCount} uploaded
              </span>
            )}
          </div>
          <DataTable data={stls as unknown as Record<string, unknown>[]} />
        </div>
      </div>
    </div>
  );
}

