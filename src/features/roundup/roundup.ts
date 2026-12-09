export type ParsedSpend = {
  amount: number;
  currency: "EUR" | "USD" | "GBP";
  raw: string;
};

const CURRENCY_MAP: Record<string, ParsedSpend["currency"]> = {
  "€": "EUR",
  eur: "EUR",
  $: "USD",
  usd: "USD",
  "£": "GBP",
  gbp: "GBP",
};

/** Parse texts like "You spent €14.40 at Rewe" or "Paid $12.99". */
export function parseSpendNotification(text: string): ParsedSpend | null {
  const patterns = [
    /(?:spent|paid|payment|purchase)[^\d€$£]*([€$£])\s*(\d+(?:[.,]\d{1,2})?)/i,
    /([€$£])\s*(\d+(?:[.,]\d{1,2})?)/,
    /(\d+(?:[.,]\d{1,2})?)\s*(EUR|USD|GBP|€|\$|£)/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (!m) continue;
    let currency: ParsedSpend["currency"] | undefined;
    let amountStr: string | undefined;
    if (m[1] && CURRENCY_MAP[m[1].toLowerCase()]) {
      currency = CURRENCY_MAP[m[1].toLowerCase()];
      amountStr = m[2];
    } else if (m[2] && CURRENCY_MAP[m[2].toLowerCase()]) {
      amountStr = m[1];
      currency = CURRENCY_MAP[m[2].toLowerCase()];
    }
    if (!currency || !amountStr) continue;
    const amount = Number(amountStr.replace(",", "."));
    if (!(amount > 0)) continue;
    return { amount, currency, raw: text };
  }
  return null;
}

/** Spare change to next whole major unit. Whole amounts → 0. */
export function roundUpSpare(amount: number): number {
  if (!(amount > 0)) return 0;
  const whole = Math.ceil(amount - 1e-9);
  const spare = whole - amount;
  return Math.round(spare * 100) / 100;
}

export type LedgerEntry = {
  id: string;
  ts: number;
  amount: number;
  currency: ParsedSpend["currency"];
  spare: number;
  raw: string;
  simulated?: boolean;
};

export function ingestSpend(text: string, simulated = false): LedgerEntry | null {
  const parsed = parseSpendNotification(text);
  if (!parsed) return null;
  const spare = roundUpSpare(parsed.amount);
  return {
    id: `ru_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    ts: Date.now(),
    amount: parsed.amount,
    currency: parsed.currency,
    spare,
    raw: parsed.raw,
    simulated,
  };
}

export function sumSpare(entries: LedgerEntry[], currency: ParsedSpend["currency"]) {
  return entries
    .filter((e) => e.currency === currency)
    .reduce((s, e) => s + e.spare, 0);
}

export const TARGETS = [
  {
    id: "sol",
    symbol: "SOL",
    mint: "So11111111111111111111111111111111111111112",
    cgId: "solana",
  },
  {
    id: "wbtc",
    symbol: "WBTC",
    // Wrapped BTC on Solana — shown only if proxy returns live price
    mint: "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh",
    cgId: "bitcoin",
  },
] as const;

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
