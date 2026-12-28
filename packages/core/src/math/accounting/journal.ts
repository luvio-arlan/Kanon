export const GENERAL_LEDGER_ACCOUNTS = [
  "cash",
  "securities",
  "capital",
  "realized_pnl",
  "dividend_income",
  "fees",
] as const;
export type GeneralLedgerAccount = (typeof GENERAL_LEDGER_ACCOUNTS)[number];

export type PostingLegs = ReadonlyMap<GeneralLedgerAccount, bigint>;

export interface PostableTransaction {
  action: "deposit" | "withdraw" | "buy" | "sell" | "dividend";
  quantity: number;
  price: number;
  fees: number;
  fxToBase: number | null;
  realizedPnl: number | null;
}

const MICROS = 1_000_000;
const MICROS_BIG = 1_000_000n;
const ROUNDING_NOISE_MICROS = 10n;

export function toMicros(amount: number): bigint {
  if (!Number.isFinite(amount)) throw new Error("Ledger amounts must be finite");
  return BigInt(Math.round(amount * MICROS));
}

export function microsToDecimal(micros: bigint): string {
  const negative = micros < 0n;
  const abs = negative ? -micros : micros;
  const fraction = (abs % MICROS_BIG).toString().padStart(6, "0");
  return `${negative ? "-" : ""}${abs / MICROS_BIG}.${fraction}`;
}

export function decimalToMicros(decimal: string): bigint {
  const match = /^(-?)(\d+)(?:\.(\d{1,6})\d*)?$/.exec(decimal.trim());
  if (!match) throw new Error(`Invalid ledger decimal: ${decimal}`);
  const abs = BigInt(match[2] ?? "0") * MICROS_BIG + BigInt((match[3] ?? "").padEnd(6, "0"));
  return match[1] ? -abs : abs;
}

function legsOf(tx: PostableTransaction): Partial<Record<GeneralLedgerAccount, bigint>> {
  const fx = tx.fxToBase ?? 1;
  const gross = toMicros(tx.quantity * tx.price * fx);
  const fees = toMicros(tx.fees * fx);
  switch (tx.action) {
    case "deposit":
      return { cash: gross - fees, fees, capital: -gross };
    case "withdraw":
      return { cash: -(gross + fees), fees, capital: gross };
    case "dividend":
      return { cash: gross - fees, fees, dividend_income: -gross };
    case "buy":
      return { securities: gross + fees, cash: -(gross + fees) };
    case "sell": {
      const proceeds = gross - fees;
      const gain = toMicros(tx.realizedPnl ?? 0);
      return { cash: proceeds, securities: gain - proceeds, realized_pnl: -gain };
    }
  }
}

export function postTransaction(tx: PostableTransaction): PostingLegs {
  const legs = legsOf(tx);
  return new Map(
    GENERAL_LEDGER_ACCOUNTS.flatMap((account) => {
      const amount = legs[account];
      return amount ? [[account, amount] as const] : [];
    }),
  );
}

export function negatePostings(legs: PostingLegs): PostingLegs {
  return new Map([...legs].map(([account, amount]) => [account, -amount]));
}

export function diffPostings(target: PostingLegs, booked: PostingLegs): PostingLegs {
  const delta = new Map<GeneralLedgerAccount, bigint>();
  let material = false;
  for (const account of GENERAL_LEDGER_ACCOUNTS) {
    const amount = (target.get(account) ?? 0n) - (booked.get(account) ?? 0n);
    if (amount === 0n) continue;
    delta.set(account, amount);
    if (amount > ROUNDING_NOISE_MICROS || amount < -ROUNDING_NOISE_MICROS) material = true;
  }
  return material ? delta : new Map();
}

export interface TrialBalance {
  capital: number;
  cash: number;
  securitiesAtCost: number;
  realizedPnl: number;
  dividendIncome: number;
  fees: number;
  entryCount: number;
  balanced: boolean;
  cashDifference: number;
  costDifference: number;
}

const toAmount = (micros: bigint): number => Math.round(Number(micros) / 10_000) / 100;

export function buildTrialBalance(params: {
  totals: PostingLegs;
  entryCount: number;
  cashBalance: number;
  positionsCost: number;
}): TrialBalance {
  const of = (account: GeneralLedgerAccount) => params.totals.get(account) ?? 0n;
  const net = [...params.totals.values()].reduce((sum, amount) => sum + amount, 0n);
  const cash = toAmount(of("cash"));
  const securitiesAtCost = toAmount(of("securities"));
  const cashDifference = toAmount(of("cash") - toMicros(params.cashBalance));
  const costDifference = toAmount(of("securities") - toMicros(params.positionsCost));
  const tolerance = 0.01 + 0.005 * params.entryCount;
  return {
    capital: toAmount(-of("capital")),
    cash,
    securitiesAtCost,
    realizedPnl: toAmount(-of("realized_pnl")),
    dividendIncome: toAmount(-of("dividend_income")),
    fees: toAmount(of("fees")),
    entryCount: params.entryCount,
    balanced:
      net === 0n && Math.abs(cashDifference) <= tolerance && Math.abs(costDifference) <= tolerance,
    cashDifference,
    costDifference,
  };
}
