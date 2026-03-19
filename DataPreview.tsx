"use client";
import type { Transaction, Settlement } from "@/lib/reconciliation";

function Table({ data }: { data: Record<string, unknown>[] }) {
  if (!data.length) return null;
  const cols = Object.keys(data[0]);
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-800">
      <table className="w-full text-sm">
        <thead className="bg-gray-800 text-gray-400 text-xs uppercase tracking-wider">
          <tr>
            {cols.map((c) => (
              <th key={c} className="px-4 py-3 text-left whitespace-nowrap">{c}</th>
            ))}
          </tr>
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
