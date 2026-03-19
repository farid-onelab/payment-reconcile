export type Transaction = {
  txn_id: string;
  txn_date: string;
  amount: number;
  currency: string;
  merchant: string;
  status: string;
  source?: "generated" | "uploaded";
};

export type Settlement = {
  settlement_id: string;
  txn_id: string;
  settle_date: string;
  amount: number;
  currency: string;
  status: string;
  source?: "generated" | "uploaded";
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
  financialImpact: number;        // USD amount at risk/lost/gained
  impactCategory: ImpactCategory; // classification for display
};

export type ImpactCategory =
  | "confirmed_loss"     // money definitely short (rounding, orphan refund)
  | "duplicate_exposure" // double-charged by bank
  | "delayed"            // funds coming next month
  | "at_risk"            // revenue not yet settled
  | "overpayment";       // received more than expected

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
    tip: "Void the duplicate. Confirm with bank ops only one settlement was funded.",
  },
  ORPHAN_REFUND: {
    severity: "HIGH",
    description: "Refund settlement has no matching original transaction.",
    tip: "Escalate to fraud/ops team. Do not release funds until verified.",
  },
  CROSS_MONTH_SETTLEMENT: {
    severity: "MEDIUM",
    description: "Month-end txn; settlement fell in next month (outside window).",
    tip: "Carry forward to next month reconciliation run. No financial loss expected.",
  },
  AMOUNT_MISMATCH: {
    severity: "MEDIUM",
    description: "Txn amount does not equal settlement amount (rounding or error).",
    tip: "Bank truncates sub-cent digits; internal system preserves 4 dp. Review rounding SLA.",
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

// ── Seeded PRNG (LCG) ────────────────────────────────────────────────────────
function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function addDays(dateStr: string, n: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

function pad2(n: number) { return String(n).padStart(2, "0"); }

export type ErrorFlags = {
  crossMonth:   boolean;  // Inject a last-day-of-month txn with no same-month settlement
  rounding:     boolean;  // Bank truncates cents (floor) → guaranteed sub-cent delta vs 4dp internal
  duplicate:    boolean;  // Inject a second settlement row for txns[4]
  orphanRefund: boolean;  // Inject a refund settlement with no matching txn
};

// ── Transactions ─────────────────────────────────────────────────────────────
export function generateTransactions(
  year  = 2025,
  month = 1,
  n     = 20,
  flags: ErrorFlags = { crossMonth: true, rounding: true, duplicate: true, orphanRefund: true },
  seed  = 42,
): Transaction[] {
  const rng      = seededRandom(seed);
  const merchants = ["MERCHANT_01","MERCHANT_02","MERCHANT_03","MERCHANT_04","MERCHANT_05"];
  const maxDay   = daysInMonth(year, month);
  const rows: Transaction[] = [];

  for (let i = 1; i <= n; i++) {
    const day    = Math.floor(rng() * (maxDay - 1)) + 1;   // 1..(maxDay-1)
    // Store 4 decimal places intentionally — bank will truncate to 2 dp
    const amount = parseFloat((rng() * 490 + 10).toFixed(4));
    rows.push({
      txn_id:   `TXN-${year}${pad2(month)}-${String(i).padStart(4, "0")}`,
      txn_date: `${year}-${pad2(month)}-${pad2(day)}`,
      amount,
      currency: "USD",
      merchant: merchants[Math.floor(rng() * 5)],
      status:   "CAPTURED",
      source:   "generated",
    });
  }

  // ❶ CROSS_MONTH: last calendar day of the selected month → no settlement this month
  //    Amount drawn from the same distribution as normal txns (seed-derived, not hardcoded)
  if (flags.crossMonth) {
    const xAmount = parseFloat((rng() * 490 + 10).toFixed(4));
    rows.push({
      txn_id:   `TXN-${year}${pad2(month)}-XMONTH`,
      txn_date: `${year}-${pad2(month)}-${pad2(maxDay)}`,
      amount:   xAmount,
      currency: "USD",
      merchant: merchants[Math.floor(rng() * 5)],
      status:   "CAPTURED",
      source:   "generated",
    });
  }

  return rows;
}

// ── Settlements ───────────────────────────────────────────────────────────────
export function generateSettlements(
  txns:  Transaction[],
  flags: ErrorFlags = { crossMonth: true, rounding: true, duplicate: true, orphanRefund: true },
  seed  = 42,
): Settlement[] {
  const rng  = seededRandom(seed);
  const rows: Settlement[] = [];

  // ── Error budget ────────────────────────────────────────────────────────────
  // Target: total injected errors ≤ 10% of dataset size.
  // Guarantee: at least 1 error per selected flag (user intent always honoured).
  // Formula: budget = max(activeFlags, floor(n * 0.10))
  //   → For large n (≥100 with all 4 flags), stays exactly at 10%.
  //   → For small n, may exceed 10% only by the minimum needed to cover each flag.
  const normalTxns    = txns.filter((t) => !t.txn_id.endsWith("XMONTH"));
  const totalTxns     = txns.length;
  const activeFlags   = [flags.crossMonth, flags.duplicate, flags.orphanRefund, flags.rounding]
                          .filter(Boolean).length;
  const errorBudget   = Math.max(activeFlags, Math.floor(totalTxns * 0.10));

  // Fixed-cost errors (1 slot each): crossMonth, duplicate, orphanRefund
  const fixedErrors   = [flags.crossMonth, flags.duplicate, flags.orphanRefund]
                          .filter(Boolean).length;

  // Remaining slots for rounding (the only repeatable error)
  // Always at least 1 if rounding is selected, capped at remaining budget
  const roundingBudget = flags.rounding
    ? Math.max(1, errorBudget - fixedErrors)
    : 0;

  // Deterministically pick the first N normal txns as rounding targets
  const roundingTargets = new Set<string>(
    normalTxns.slice(0, roundingBudget).map((t) => t.txn_id)
  );

  // ❷ ROUNDING: truncate (floor) only for targeted txns → guaranteed sub-cent delta
  const bankAmount = (txnId: string, x: number): number => {
    if (flags.rounding && roundingTargets.has(txnId)) {
      return Math.floor(x * 100) / 100;  // bank truncates → Δ = sub-cent loss
    }
    return parseFloat(x.toFixed(2));     // normal round → clean match
  };

  for (const t of txns) {
    const delay = Math.floor(rng() * 2) + 1;
    rows.push({
      settlement_id: `SET-${String(rows.length + 1).padStart(4, "0")}`,
      txn_id:        t.txn_id,
      settle_date:   addDays(t.txn_date, delay),
      amount:        bankAmount(t.txn_id, t.amount),
      currency:      "USD",
      status:        "SETTLED",
      source:        "generated",
    });
  }

  // ❸ DUPLICATE: targets normalTxns[4] by txn_id (index-safe)
  if (flags.duplicate) {
    if (normalTxns.length >= 5) {
      const targetTxnId = normalTxns[4].txn_id;
      const original    = rows.find((r) => r.txn_id === targetTxnId);
      if (original) {
        rows.push({ ...original, settlement_id: "SET-DUP" });
      }
    }
  }

  // ❹ ORPHAN_REFUND: refund amount is derived from a real txn in this dataset
  //    Uses the last normal txn's settled amount (2dp) negated — fully dynamic
  if (flags.orphanRefund) {
    const refDate    = txns[0].txn_date.slice(0, 8) + "15";
    const refSource  = normalTxns[normalTxns.length - 1]; // last normal txn
    const refAmount  = -(Math.floor(refSource.amount * 100) / 100); // truncated, negated
    rows.push({
      settlement_id: "SET-REFUND",
      txn_id:        "TXN-ORPHAN-REF",
      settle_date:   refDate,
      amount:        refAmount,
      currency:      "USD",
      status:        "REFUNDED",
      source:        "generated",
    });
  }

  // Cross-month txn has no settlement this month
  return rows.filter((r) => !r.txn_id.endsWith("XMONTH"));
}

// ── CSV parsers ───────────────────────────────────────────────────────────────
export function parseTransactionCSV(csv: string): Transaction[] {
  const lines = csv.trim().split("\n").filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
  return lines.slice(1).map((line, i) => {
    const vals = line.split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
    const get  = (key: string) => vals[headers.indexOf(key)] ?? "";
    return {
      txn_id:   get("txn_id")   || `UPLOAD-TXN-${i + 1}`,
      txn_date: get("txn_date"),
      amount:   parseFloat(get("amount")) || 0,
      currency: get("currency") || "USD",
      merchant: get("merchant") || "UNKNOWN",
      status:   get("status")   || "CAPTURED",
      source:   "uploaded" as const,
    };
  }).filter((t) => t.txn_date);
}

export function parseSettlementCSV(csv: string): Settlement[] {
  const lines = csv.trim().split("\n").filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
  return lines.slice(1).map((line, i) => {
    const vals = line.split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
    const get  = (key: string) => vals[headers.indexOf(key)] ?? "";
    return {
      settlement_id: get("settlement_id") || `UPLOAD-SET-${i + 1}`,
      txn_id:        get("txn_id") || "",
      settle_date:   get("settle_date"),
      amount:        parseFloat(get("amount")) || 0,
      currency:      get("currency") || "USD",
      status:        get("status")   || "SETTLED",
      source:        "uploaded" as const,
    };
  }).filter((s) => s.settle_date && s.txn_id);
}

// ── Sort helpers ──────────────────────────────────────────────────────────────
export function sortTransactions(txns: Transaction[]): Transaction[] {
  return [...txns].sort((a, b) => a.txn_date.localeCompare(b.txn_date));
}
export function sortSettlements(stls: Settlement[]): Settlement[] {
  return [...stls].sort((a, b) => a.settle_date.localeCompare(b.settle_date));
}

// ── Reconciliation engine ─────────────────────────────────────────────────────
export function reconcile(txns: Transaction[], stls: Settlement[]): Exception[] {
  const exceptions: Exception[]        = [];
  const matchedSetIds = new Set<string>();
  const stlIdx: Record<string, Settlement[]> = {};

  for (const s of stls) {
    if (!stlIdx[s.txn_id]) stlIdx[s.txn_id] = [];
    stlIdx[s.txn_id].push(s);
  }

  for (const t of txns) {
    const matches = stlIdx[t.txn_id] ?? [];

    if (matches.length === 0) {
      exceptions.push(makeExc(t.txn_id, null, "MISSING_SETTLEMENT",
        t.amount, null, t.txn_date, null));
      continue;
    }

    if (matches.length > 1) {
      for (const s of matches) {
        exceptions.push(makeExc(t.txn_id, s.settlement_id, "DUPLICATE_SETTLEMENT",
          t.amount, s.amount, t.txn_date, s.settle_date));
        matchedSetIds.add(s.settlement_id);
      }
      continue;
    }

    const s = matches[0];
    matchedSetIds.add(s.settlement_id);
    if (parseFloat(t.amount.toFixed(2)) !== parseFloat(s.amount.toFixed(2))) {
      exceptions.push(makeExc(t.txn_id, s.settlement_id, "AMOUNT_MISMATCH",
        t.amount, s.amount, t.txn_date, s.settle_date));
    }
  }

  // Reclassify MISSING_SETTLEMENT on last day of month → CROSS_MONTH_SETTLEMENT
  for (const ex of exceptions) {
    if (ex.reason_code === "MISSING_SETTLEMENT" && ex.txn_date) {
      const d       = new Date(ex.txn_date);
      const lastDay = daysInMonth(d.getFullYear(), d.getMonth() + 1);
      if (d.getDate() === lastDay) {
        ex.reason_code = "CROSS_MONTH_SETTLEMENT";
        ex.description = REASON_META.CROSS_MONTH_SETTLEMENT.description;
        ex.severity    = REASON_META.CROSS_MONTH_SETTLEMENT.severity;
      }
    }
  }

  // Orphan settlements
  for (const s of stls) {
    if (!matchedSetIds.has(s.settlement_id)) {
      const code: ReasonCode = s.amount < 0 ? "ORPHAN_REFUND" : "UNMATCHED_SETTLEMENT";
      exceptions.push(makeExc(s.txn_id, s.settlement_id, code,
        null, s.amount, null, s.settle_date));
    }
  }

  return exceptions;
}

function makeExc(
  txn_id: string, settlement_id: string | null, code: ReasonCode,
  txn_amount: number | null, settle_amount: number | null,
  txn_date: string | null, settle_date: string | null,
): Exception {
  const meta  = REASON_META[code];
  const delta = txn_amount !== null && settle_amount !== null
    ? parseFloat((txn_amount - settle_amount).toFixed(4)) : null;

  let financialImpact  = 0;
  let impactCategory: ImpactCategory = "at_risk";

  switch (code) {
    case "AMOUNT_MISMATCH":
      // delta > 0 means merchant received less than invoiced → loss
      // delta < 0 means merchant received more → overpayment
      financialImpact  = delta ?? 0;
      impactCategory   = financialImpact > 0 ? "confirmed_loss" : "overpayment";
      break;
    case "DUPLICATE_SETTLEMENT":
      // Bank will charge us twice; exposure = the settlement amount
      financialImpact  = parseFloat((settle_amount ?? 0).toFixed(2));
      impactCategory   = "duplicate_exposure";
      break;
    case "CROSS_MONTH_SETTLEMENT":
      // Funds are delayed, not lost — full txn amount is at risk this period
      financialImpact  = parseFloat((txn_amount ?? 0).toFixed(2));
      impactCategory   = "delayed";
      break;
    case "ORPHAN_REFUND":
      // Refund paid out with no original charge → confirmed cash out
      financialImpact  = Math.abs(parseFloat((settle_amount ?? 0).toFixed(2)));
      impactCategory   = "confirmed_loss";
      break;
    case "MISSING_SETTLEMENT":
    case "UNMATCHED_SETTLEMENT":
      financialImpact  = parseFloat(((txn_amount ?? settle_amount ?? 0)).toFixed(2));
      impactCategory   = "at_risk";
      break;
  }

  return { txn_id, settlement_id, reason_code: code, description: meta.description,
           severity: meta.severity, txn_amount, settle_amount, txn_date, settle_date,
           delta, financialImpact, impactCategory };
}

// ── Summary ───────────────────────────────────────────────────────────────────
export function buildSummary(txns: Transaction[], stls: Settlement[], exceptions: Exception[]) {
  const exceptionTxnIds = new Set(exceptions.map((e) => e.txn_id));
  const cleanMatches    = txns.filter((t) => !exceptionTxnIds.has(t.txn_id)).length;
  const breakdown       = exceptions.reduce((acc, e) => {
    acc[e.reason_code] = (acc[e.reason_code] ?? 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  return {
    totalTxns: txns.length, totalStls: stls.length, cleanMatches,
    totalExceptions: exceptions.length,
    matchRate: parseFloat(((cleanMatches / txns.length) * 100).toFixed(1)),
    breakdown,
  };
}

// ── CSV templates ─────────────────────────────────────────────────────────────
export function txnCSVTemplate(): string {
  return [
    "txn_id,txn_date,amount,currency,merchant,status",
    "TXN-CUSTOM-0001,2025-02-05,199.9900,USD,MERCHANT_01,CAPTURED",
    "TXN-CUSTOM-0002,2025-02-10,84.5000,USD,MERCHANT_02,CAPTURED",
  ].join("\n");
}
export function stlCSVTemplate(): string {
  return [
    "settlement_id,txn_id,settle_date,amount,currency,status",
    "SET-CUSTOM-0001,TXN-CUSTOM-0001,2025-02-07,199.99,USD,SETTLED",
    "SET-CUSTOM-0002,TXN-CUSTOM-0002,2025-02-11,84.50,USD,SETTLED",
  ].join("\n");
}


// ── Financial impact summary ──────────────────────────────────────────────────
export type FinancialSummary = {
  confirmedLoss:       number;  // definite shortfall (rounding + orphan refunds)
  duplicateExposure:   number;  // at risk from duplicate settlements
  delayed:             number;  // delayed to next period
  atRisk:              number;  // unsettled transactions
  overpayment:         number;  // received more than expected
  netExposure:         number;  // confirmedLoss + duplicateExposure + atRisk
};

export function calcFinancialSummary(exceptions: Exception[]): FinancialSummary {
  const sum = (cat: ImpactCategory) =>
    exceptions
      .filter((e) => e.impactCategory === cat)
      .reduce((acc, e) => acc + Math.abs(e.financialImpact), 0);

  const confirmedLoss     = parseFloat(sum("confirmed_loss").toFixed(2));
  const duplicateExposure = parseFloat(sum("duplicate_exposure").toFixed(2));
  const delayed           = parseFloat(sum("delayed").toFixed(2));
  const atRisk            = parseFloat(sum("at_risk").toFixed(2));
  const overpayment       = parseFloat(sum("overpayment").toFixed(2));
  const netExposure       = parseFloat((confirmedLoss + duplicateExposure + atRisk).toFixed(2));

  return { confirmedLoss, duplicateExposure, delayed, atRisk, overpayment, netExposure };
}

// ── Error budget calculator (used by UI to show cap info) ────────────────────
export function calcErrorBudget(n: number, flags: ErrorFlags) {
  const activeFlags = Object.values(flags).filter(Boolean).length;
  const budget      = Math.max(activeFlags, Math.floor(n * 0.10));
  const fixed       = [flags.crossMonth, flags.duplicate, flags.orphanRefund].filter(Boolean).length;
  const rounding    = flags.rounding ? Math.max(1, budget - fixed) : 0;
  const total       = fixed + rounding;
  const pct         = n > 0 ? parseFloat(((total / n) * 100).toFixed(1)) : 0;
  return { budget, fixed, rounding, total, pct, capped: pct <= 10 };
}

