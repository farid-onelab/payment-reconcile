import type { Transaction, Settlement, Exception, FinancialSummary } from "./reconciliation";
import { REASON_META } from "./reconciliation";

// ── CSV export ───────────────────────────────────────────────────────────────
export function exportCSV(exceptions: Exception[]) {
  const headers = [
    "txn_id","settlement_id","reason_code","severity",
    "description","txn_amount","settle_amount","delta","txn_date","settle_date",
  ];
  const rows = exceptions.map((e) =>
    [
      e.txn_id, e.settlement_id ?? "",
      e.reason_code, e.severity, e.description,
      e.txn_amount ?? "", e.settle_amount ?? "",
      e.delta ?? "", e.txn_date ?? "", e.settle_date ?? "",
    ].join(",")
  );
  const csv = [headers.join(","), ...rows].join("\n");
  download("exceptions_report.csv", "text/csv", csv);
}

// ── PDF export (jsPDF) ───────────────────────────────────────────────────────
type Summary = { totalTxns: number; totalStls: number; cleanMatches: number; totalExceptions: number; matchRate: number; breakdown: Record<string,number> };

export async function exportPDF(
  txns: Transaction[], stls: Settlement[],
  exceptions: Exception[], summary: Summary
) {
  const { default: jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  const DARK = [20, 20, 50] as [number,number,number];
  const WHITE: [number,number,number] = [255,255,255];
  const W = doc.internal.pageSize.getWidth();

  const SEV_RGB: Record<string,[number,number,number]> = {
    HIGH:[255,180,180], MEDIUM:[255,230,153], LOW:[204,229,255],
  };

  // Title
  doc.setFillColor(...DARK);
  doc.rect(0, 0, W, 22, "F");
  doc.setTextColor(...WHITE);
  doc.setFontSize(18); doc.setFont("helvetica","bold");
  doc.text("Payments Reconciliation Report — January 2025", W / 2, 10, { align: "center" });
  doc.setFontSize(10); doc.setFont("helvetica","normal");
  doc.text("Generated: March 2026", W / 2, 17, { align: "center" });
  doc.setTextColor(0,0,0);

  // Summary stats row
  const stats = [
    ["Transactions", summary.totalTxns],
    ["Settlements", summary.totalStls],
    ["Clean Matches", summary.cleanMatches],
    ["Exceptions", summary.totalExceptions],
    ["Match Rate", `${summary.matchRate}%`],
  ];
  const boxW = 44; let bx = 14;
  doc.setFontSize(9);
  for (const [label, val] of stats) {
    doc.setFillColor(230,235,255); doc.setDrawColor(180,190,220);
    doc.roundedRect(bx, 26, boxW, 16, 2, 2, "FD");
    doc.setFont("helvetica","bold"); doc.text(String(val), bx + boxW/2, 34, {align:"center"});
    doc.setFont("helvetica","normal"); doc.text(String(label), bx + boxW/2, 39, {align:"center"});
    bx += boxW + 3;
  }

  // Exception detail table
  autoTable(doc, {
    startY: 48,
    head: [["#","TXN ID","Settlement ID","Reason Code","Sev","Txn Amt","Set Amt","Delta","Date","Description"]],
    body: exceptions.map((e, i) => [
      i+1, e.txn_id, e.settlement_id ?? "—", e.reason_code, e.severity,
      e.txn_amount != null ? `$${e.txn_amount.toFixed(4)}` : "—",
      e.settle_amount != null ? `$${e.settle_amount.toFixed(2)}` : "—",
      e.delta != null && e.delta !== 0 ? (e.delta > 0 ? `+${e.delta.toFixed(4)}` : e.delta.toFixed(4)) : "—",
      e.txn_date ?? e.settle_date ?? "—",
      e.description,
    ]),
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: DARK, textColor: WHITE, fontStyle:"bold" },
    willDrawCell: (data) => {
      if (data.section === "body") {
        const ex = exceptions[data.row.index];
        const rgb = SEV_RGB[ex?.severity] ?? [255,255,255];
        doc.setFillColor(...rgb);
      }
    },
    columnStyles: { 9: { cellWidth: 60 } },
  });

  // Annotations page
  doc.addPage();
  doc.setFillColor(...DARK);
  doc.rect(0,0,W,16,"F");
  doc.setTextColor(...WHITE); doc.setFont("helvetica","bold"); doc.setFontSize(14);
  doc.text("Error Annotations & Remediation Guide", W/2, 10, {align:"center"});
  doc.setTextColor(0,0,0);

  let y = 24;
  for (const [code, meta] of Object.entries(REASON_META)) {
    const rgb = SEV_RGB[meta.severity] ?? [240,240,240];
    doc.setFillColor(...rgb); doc.setDrawColor(200,200,200);
    doc.roundedRect(10, y, W-20, 20, 2, 2, "FD");
    doc.setFont("helvetica","bold"); doc.setFontSize(10);
    doc.text(`${code}  [${meta.severity}]`, 14, y+7);
    doc.setFont("helvetica","normal"); doc.setFontSize(8.5);
    doc.text(meta.description, 14, y+13);
    doc.setTextColor(80,80,120);
    doc.text(`Action: ${meta.tip}`, 14, y+19);
    doc.setTextColor(0,0,0);
    y += 26;
  }

  doc.save("exceptions_report.pdf");
}

function download(filename: string, mime: string, content: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

