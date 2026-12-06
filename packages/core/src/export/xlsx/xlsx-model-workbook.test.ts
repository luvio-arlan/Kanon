import { crc32 } from "node:zlib";
import { expect, it } from "vitest";
import {
  computeLiveModel,
  deriveDefaultLiveDrivers,
  type LiveModelReadyResult,
} from "../../math/dcf/live-model-engine";
import { buildLiveModelXlsx } from "./xlsx-model-workbook";

// Walk the central directory independently; compare each entry to its local header and payload.
function extract(bytes: Uint8Array) {
  const zip = Buffer.from(bytes),
    end = zip.length - 22;
  expect([...zip.subarray(0, 4)]).toEqual([0x50, 0x4b, 3, 4]);
  expect(zip.readUInt32LE(end)).toBe(0x06054b50);
  const count = zip.readUInt16LE(end + 10);
  let dir = zip.readUInt32LE(end + 16);
  expect(dir + zip.readUInt32LE(end + 12)).toBe(end);
  const parts = new Map<string, string>();
  for (let i = 0; i < count; i++) {
    expect(zip.readUInt32LE(dir)).toBe(0x02014b50);
    const pos = zip.readUInt32LE(dir + 42),
      length = zip.readUInt32LE(dir + 24),
      nl = zip.readUInt16LE(dir + 28);
    const name = zip.toString("utf8", dir + 46, dir + 46 + nl);
    expect(zip.readUInt32LE(pos)).toBe(0x04034b50);
    expect(zip.readUInt16LE(pos + 6)).toBe(0x0800);
    expect(zip.readUInt16LE(pos + 8)).toBe(0);
    expect(zip.toString("utf8", pos + 30, pos + 30 + nl)).toBe(name);
    const start = pos + 30 + nl + zip.readUInt16LE(pos + 28),
      data = zip.subarray(start, start + length);
    expect(crc32(data)).toBe(zip.readUInt32LE(pos + 14));
    expect(crc32(data)).toBe(zip.readUInt32LE(dir + 16));
    parts.set(name, data.toString("utf8"));
    dir += 46 + nl + zip.readUInt16LE(dir + 30) + zip.readUInt16LE(dir + 32);
  }
  expect(dir).toBe(end);
  expect(parts.size).toBe(8);
  return parts;
}
const names = ["Assumptions & Base", "FCFF Projection", "Scenarios & Bridge"] as const;
const decode = (s: string) =>
  s.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
type ParsedCell = { value: number; expression?: string };
function parse(parts: Map<string, string>) {
  const cells = new Map<string, ParsedCell>();
  names.forEach((name, i) => {
    const xml = parts.get(`xl/worksheets/sheet${i + 1}.xml`) ?? "";
    for (const [, ref, expression, value] of xml.matchAll(
      /<c r="([A-Z]+\d+)">(?:<f>([^<]+)<\/f>)?<v>([^<]+)<\/v><\/c>/g,
    ))
      cells.set(`${name}!${ref}`, {
        value: Number(value),
        expression: expression && decode(expression),
      });
  });
  return cells;
}
const operators: Record<string, (a: number, b: number) => number> = {
  "+": (a, b) => a + b,
  "-": (a, b) => a - b,
  "*": (a, b) => a * b,
  "/": (a, b) => a / b,
  "^": (a, b) => a ** b,
  "<=": (a, b) => Number(a <= b),
  ">=": (a, b) => Number(a >= b),
  "=": (a, b) => Number(a === b),
  "<": (a, b) => Number(a < b),
  ">": (a, b) => Number(a > b),
};
const precedence: Record<string, number> = {
  "<=": 1,
  ">=": 1,
  "<": 1,
  ">": 1,
  "=": 1,
  "+": 2,
  "-": 2,
  "*": 3,
  "/": 3,
  "^": 4,
};
function range(start: string, end: string) {
  const col = (s: string) => s.charCodeAt(0),
    row = (s: string) => Number(s.slice(1));
  const refs: string[] = [];
  for (let y = row(start); y <= row(end); y++)
    for (let x = col(start); x <= col(end); x++) refs.push(`${String.fromCharCode(x)}${y}`);
  return refs;
}

class Parser {
  private tokens: string[];
  private i = 0;
  constructor(
    source: string,
    private lookup: (ref: string) => number,
  ) {
    this.tokens =
      source.replaceAll("$", "").match(/(?:'[^']+'!)?[A-Z]+\d+|[A-Z]+|\d+(?:\.\d+)?|<=|>=|./g) ??
      [];
  }
  take() {
    const t = this.tokens[this.i++];
    if (!t) throw new Error("Unexpected end of expression");
    return t;
  }
  require(expected: string) {
    expect(this.take()).toBe(expected);
  }
  expression(min = 1): number {
    let value = this.atom();
    while ((precedence[this.tokens[this.i] ?? ""] ?? 0) >= min) {
      const op = this.take(),
        apply = operators[op];
      if (!apply) throw new Error(op);
      value = apply(value, this.expression((precedence[op] ?? 0) + Number(op !== "^")));
    }
    return value;
  }
  atom(): number {
    const token = this.take();
    if (token === "-") return -this.atom();
    if (token === "(") {
      const v = this.expression();
      this.require(")");
      return v;
    }
    if (/^\d/.test(token)) return Number(token);
    if (this.tokens[this.i] !== "(") return this.lookup(token.replaceAll("'", ""));
    this.require("(");
    const args: number[] = [];
    do {
      if (this.tokens[this.i] === ",") this.take();
      if (this.tokens[this.i + 1] === ":") {
        const from = this.take();
        this.require(":");
        args.push(...range(from, this.take()).map(this.lookup));
      } else args.push(this.expression());
    } while (this.tokens[this.i] === ",");
    this.require(")");
    return call(token, args);
  }
  evaluate() {
    const v = this.expression();
    expect(this.i).toBe(this.tokens.length);
    return v;
  }
}
function call(name: string, args: number[]) {
  const [a = 0, b = 0, c = 0] = args;
  switch (name) {
    case "SUM":
      return args.reduce((sum, v) => sum + v, 0);
    case "MAX":
      return Math.max(...args);
    case "MIN":
      return Math.min(...args);
    case "IF":
      return a ? b : c;
    case "ROUND":
      return Math.round(a * 10 ** b) / 10 ** b;
    default:
      throw new Error(`Unsupported function ${name}`);
  }
}
function calculator(cells: Map<string, ParsedCell>) {
  const cache = new Map<string, number>();
  function read(ref: string): number {
    const hit = cache.get(ref);
    if (hit !== undefined) return hit;
    const cell = cells.get(ref);
    if (!cell) throw new Error(`Unknown reference ${ref}`);
    const name = ref.split("!")[0];
    const lookup = (s: string) => read(s.includes("!") ? s : `${name}!${s}`);
    const result = cell.expression ? new Parser(cell.expression, lookup).evaluate() : cell.value;
    cache.set(ref, result);
    return result;
  }
  return read;
}

const annuals = [
  {
    fiscalYear: "2025",
    revenue: 28.321e9,
    dilutedShares: 500e6,
    operatingIncome: 7e9,
    totalDebt: 2e9,
    cashAndEquiv: 4e9,
    grossProfit: null,
    grossMarginPct: null,
    netIncome: null,
    operatingCashFlow: null,
    capex: null,
    freeCashFlow: null,
    dilutedEps: null,
  },
];
const input = {
  annuals,
  currentPrice: 180,
  sectorTag: "Industrial",
  companyName: "A&B",
  ticker: "TEST",
};
const baseDrivers = deriveDefaultLiveDrivers(input);
function model(mutated: boolean) {
  if (!baseDrivers.scenarios) throw new Error("Missing scenarios");
  const d = baseDrivers.scenarios;
  const result = computeLiveModel({
    ...input,
    drivers: {
      ...baseDrivers,
      waccPct: mutated ? 10.5 : 9,
      initialRevenueGrowthPct: mutated ? 16 : 12,
      salesToCapitalRatio: mutated ? 3 : 2,
      terminalEbitMarginPct: 32,
      scenarios: {
        ...d,
        bear: { ...d.bear, initialRevenueGrowthPct: mutated ? 2 : d.bear.initialRevenueGrowthPct },
      },
    },
  });
  if (result.status !== "ready") throw new Error(result.reason);
  return result;
}
function workbook(m: LiveModelReadyResult) {
  return extract(buildLiveModelXlsx({ ...input, model: m }));
}
function compare(cells: Map<string, ParsedCell>, expected: Map<string, ParsedCell>) {
  const read = calculator(cells);
  const formulas = [...cells].filter(([, c]) => c.expression);
  expect(formulas.length).toBeGreaterThan(300);
  for (const [key] of formulas)
    expect(Math.abs(read(key) - (expected.get(key)?.value ?? NaN)), key).toBeLessThanOrEqual(0.01);
  return read;
}
function verifyAnnuals(read: (ref: string) => number, m: LiveModelReadyResult) {
  for (const [index, scenario] of [
    m.scenarios.base,
    m.scenarios.bear,
    m.scenarios.bull,
  ].entries()) {
    const firstMetric = 3 + index * 23;
    for (const y of scenario.dcf.schedule) {
      const col = String.fromCharCode(66 + y.year);
      const expected = [
        y.revenueGrowthPct,
        y.revenueB,
        y.ebitMarginPct,
        y.ebitB,
        y.nopatB,
        y.reinvestmentB,
        y.fcffB,
        y.discountFactor,
        y.pvFcffB,
      ];
      expected.forEach((v, i) => {
        expect(Math.abs(read(`${names[1]}!${col}${firstMetric + i}`) - v)).toBeLessThanOrEqual(
          0.01,
        );
      });
    }
  }
}

it("recalculates every cached formula and tracks independent mutations of the input XML", () => {
  const original = model(false),
    parts = workbook(original),
    cells = parse(parts);
  verifyAnnuals(compare(cells, cells), original);
  const path = "xl/worksheets/sheet1.xml";
  let xml = parts.get(path) ?? "";
  expect(xml).toContain("A&amp;B");
  for (const [ref, v] of Object.entries({ B31: 10.5, B24: 16, C36: 2, B29: 3 }))
    xml = xml.replace(new RegExp(`(<c r="${ref}"><v>)[^<]+`), `$1${v}`);
  parts.set(path, xml);
  const updated = model(true),
    read = compare(parse(parts), parse(workbook(updated)));
  verifyAnnuals(read, updated);
  expect(Math.abs(read(`${names[2]}!B23`) - updated.weightedTargetPrice)).toBeLessThanOrEqual(0.01);
  expect(Math.abs(read(`${names[2]}!B24`) - updated.weightedUpsidePct)).toBeLessThanOrEqual(0.01);
  for (const [i, s] of [
    updated.scenarios.bear,
    updated.scenarios.base,
    updated.scenarios.bull,
  ].entries())
    expect(read(`${names[2]}!C${20 + i}`)).toBe(s.dcf.fairValuePerShare);
});

it("neutralizes spreadsheet formula injection in untrusted text cells", () => {
  const m = computeLiveModel({
    ...input,
    drivers: {
      ...baseDrivers,
      assumptionMeta: {
        waccPct: { owner: '=HYPERLINK("https://evil.example")', note: "+cmd|' /C calc'!A0" },
      },
    },
  });
  if (m.status !== "ready") throw new Error(m.reason);
  const parts = extract(
    buildLiveModelXlsx({
      ticker: "TEST",
      companyName: "=SUM(1,2)",
      sectorTag: "@Tech",
      model: m,
    }),
  );
  const sheet1 = parts.get("xl/worksheets/sheet1.xml") ?? "";
  expect(sheet1).toContain(`'=SUM(1,2)`);
  expect(sheet1).toContain(`'@Tech`);
  expect(sheet1).toContain(`'=HYPERLINK(&quot;https://evil.example&quot;)`);
  expect(sheet1).toContain(`'+cmd|' /C calc'!A0`);

  const controlParts = extract(
    buildLiveModelXlsx({
      ticker: "TEST",
      companyName: '\u0001=HYPERLINK("https://evil.example")\uD800',
      sectorTag: "\n=1+1",
      model: m,
    }),
  );
  const controlSheet1 = controlParts.get("xl/worksheets/sheet1.xml") ?? "";
  expect(controlSheet1).toContain(`'=HYPERLINK(&quot;https://evil.example&quot;)`);
  expect(controlSheet1).toContain(`'\n=1+1`);
  expect(controlSheet1).not.toContain("\u0001");
  expect(controlSheet1).not.toContain("\uD800");
});

it("clamps EBIT margin interpolation to terminal margin if B22/B23 are lowered in Excel", () => {
  const parts = workbook(model(false));
  const path = "xl/worksheets/sheet1.xml";
  let xml = parts.get(path) ?? "";
  for (const [ref, v] of Object.entries({ B22: 2, B23: 2 }))
    xml = xml.replace(new RegExp(`(<c r="${ref}"><v>)[^<]+`), `$1${v}`);
  parts.set(path, xml);
  const read = calculator(parse(parts));
  // Year 10 (column L) must clamp at terminal EBIT margin (32%), never overshoot past 32%
  expect(read(`${names[1]}!L5`)).toBeCloseTo(32, 6);
});
