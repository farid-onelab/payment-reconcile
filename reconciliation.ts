// ─────────────────────────────────────────────────────────────
//  reconciliation.ts  –  Data generation + reconciliation engine
// ─────────────────────────────────────────────────────────────

export type Transaction = {
  txn_id: string;
  txn_date: string;         // ISO "YYYY-MM-DD"
  amount: number;           // 4 dp
  currency: string;
  merchant: string;
  status: string;
};

export type Settlement = {
  settlement_id: string;
  txn_id: string;
  settle_date: string;
  amount: number;           // 2 dp (bank-rounded)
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
    description: "Txn amount ≠ settlement amount (rounding or error).",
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

// ── Seeded pseudo-random ────────────────────────────────────────────────────
function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

function fmt(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDays(dateStr: string, n: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + n);
  return fmt(d);
}

// ── Data generation ─────────────────────────────────────────────────────────
export function generateTransactions(): Transaction[] {
  const rng = seededRandom(42);
  const merchants = ["MERCHANT_01","MERCHANT_02","MERCHANT_03","MERCHANT_04","MERCHANT_05"];
  const rows: Transaction[] = [];

  for (let i = 1; i <= 20; i++) {
    const day = Math.floor(rng() * 30) + 1;
    const amount = parseFloat((rng() * 490 + 10).toFixed(4));
    rows.push({
      txn_id: `TXN${String(i).padStart(4,"0")}`,
      txn_date: `2025-01-${String(day).padStart(2,"0")}`,
      amount,
      currency: "USD",
      merchant: merchants[Math.floor(rng() * 5)],
      status: "CAPTURED",
    });
  }

  // ❶ Cross-month txn
  rows.push({
    txn_id: "TXN_XMONTH",
    txn_date: "2025-01-31",
    amount: 150.0,
    currency: "USD",
    merchant: "MERCHANT_01",
    status: "CAPTURED",
  });

  return rows;
}

export function generateSettlements(txns: Transaction[]): Settlement[] {
  const rng = seededRandom(42);
  const rows: Settlement[] = [];

  for (const t of txns) {
    const delay = Math.floor(rng() * 2) + 1;
    // ❷ Bank rounds to 2 dp → rounding difference
    const bankAmt = parseFloat(t.amount.toFixed(2));
    rows.push({
      settlement_id: `SET${String(rows.length + 1).padStart(4,"0")}`,
      txn_id: t.txn_id,
      settle_date: addDays(t.txn_date, delay),
      amount: bankAmt,
      currency: "USD",
      status: "SETTLED",
    });
  }

  // ❸ Duplicate settlement for TXN0005
  const dup = { ...rows[4], settlement_id: "SET_DUP" };
  rows.push(dup);

  // ❹ Orphan refund
  rows.push({
    settlement_id: "SET_REFUND",
    txn_id: "TXN_ORPHAN_REF",
    settle_date: "2025-01-15",
    amount: -75.0,
    currency: "USD",
    status: "REFUNDED",
  });

  // Remove cross-month from January bank file
  return rows.filter((r) => r.txn_id !== "TXN_XMONTH");
}

// ── Reconciliation engine ───────────────────────────────────────────────────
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

  // Cross-month reclassification
  for (const ex of exceptions) {
    if (ex.reason_code === "MISSING_SETTLEMENT" && ex.txn_date === "2025-01-31") {
      ex.reason_code = "CROSS_MONTH_SETTLEMENT";
      ex.description = REASON_META.CROSS_MONTH_SETTLEMENT.description;
      ex.severity    = REASON_META.CROSS_MONTH_SETTLEMENT.severity;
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
  txn_date: string | null, settle_date: string | null
): Exception {
  const meta = REASON_META[code];
  const delta =
    txn_amount !== null && settle_amount !== null
      ? parseFloat((txn_amount - settle_amount).toFixed(4))
      : null;
  return {
    txn_id, settlement_id, reason_code: code,
    description: meta.description, severity: meta.severity,
    txn_amount, settle_amount, txn_date, settle_date, delta,
  };
}

// ── Summary helpers ─────────────────────────────────────────────────────────
export function buildSummary(txns: Transaction[], stls: Settlement[], exceptions: Exception[]) {
  const exceptionTxnIds = new Set(exceptions.map((e) => e.txn_id));
  const cleanMatches = txns.filter((t) => !exceptionTxnIds.has(t.txn_id)).length;
  const breakdown = exceptions.reduce((acc, e) => {
    acc[e.reason_code] = (acc[e.reason_code] ?? 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return {
    totalTxns: txns.length,
    totalStls: stls.length,
    cleanMatches,
    totalExceptions: exceptions.length,
    matchRate: parseFloat(((cleanMatches / txns.length) * 100).toFixed(1)),
    breakdown,
  };
}
