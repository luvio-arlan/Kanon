import { FlexReportError } from "./flex-report-error";
export type Fields = Record<string, string>;
const sections: Record<string, string> = {
  Trade: "TRNT",
  CashTransaction: "CTRN",
  OpenPosition: "POST",
  CashReportCurrency: "CRPT",
};
const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", apos: "'", quot: '"' };
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
function fromSafeCodePoint(codePoint: number): string {
  const disallowedControl =
    codePoint < 0x20 && codePoint !== 0x09 && codePoint !== 0x0a && codePoint !== 0x0d;
  const surrogate = codePoint >= 0xd800 && codePoint <= 0xdfff;
  if (
    !Number.isInteger(codePoint) ||
    codePoint <= 0 ||
    codePoint > 0x10ffff ||
    disallowedControl ||
    surrogate
  ) {
    throw new FlexReportError("Flex XML 含无效实体。");
  }
  return String.fromCodePoint(codePoint);
}
function decode(value: string) {
  return value.replace(/&([^;]*);/g, (_, name: string) => {
    const entity = entities[name];
    if (Object.hasOwn(entities, name) && entity !== undefined) return entity;
    if (/^#x[\da-f]+$/i.test(name)) return fromSafeCodePoint(Number.parseInt(name.slice(2), 16));
    if (/^#\d+$/.test(name)) return fromSafeCodePoint(Number(name.slice(1)));
    throw new FlexReportError("Flex XML 含无效实体。");
  });
}
function attributes(raw: string) {
  const fields: Fields = Object.create(null);
  const attr = /\s+([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gy;
  let pos = 0;
  while (pos < raw.trimEnd().length) {
    const m = attr.exec(raw);
    if (!m?.[1]) throw new FlexReportError("Flex XML 属性格式无效。");
    fields[key(m[1])] = decode(m[2] ?? m[3] ?? "");
    pos = attr.lastIndex;
  }
  return fields;
}
function* tokensOf(raw: string) {
  const tokens =
    /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([\w:.-]+)((?:[^<>"']|"[^"]*"|'[^']*')*?)(\/?)>/gy;
  let pos = 0;
  while (pos < raw.length) {
    tokens.lastIndex = pos;
    const m = tokens.exec(raw);
    if (!m) throw new FlexReportError("Flex XML 格式无效。");
    pos = tokens.lastIndex;
    while (pos < raw.length && /\s/.test(raw.charAt(pos))) pos++;
    yield m;
  }
}
function readTag(m: RegExpExecArray, state: { stack: string[]; roots: number }) {
  const name = m[2];
  if (!name) return null;
  if (m[1]) {
    if (state.stack.pop() !== name) throw new FlexReportError("Flex XML 标签不配对。");
    return null;
  }
  if (!state.stack.length && ++state.roots > 1)
    throw new FlexReportError("Flex XML 有多个根节点。");
  if (!m[4]) state.stack.push(name);
  const section = sections[name];
  return section ? { section, fields: attributes(m[3] ?? "") } : null;
}
export function* xmlRows(raw: string) {
  const state = { stack: [] as string[], roots: 0 };
  for (const m of tokensOf(raw)) {
    const row = readTag(m, state);
    if (row) yield row;
  }
  if (state.stack.length) throw new FlexReportError("Flex XML 不完整。");
}
function* csvRecords(raw: string) {
  const separator = /^(?:"(?:[^"]|"")*"|[^",;\t\r\n]*)([,;\t])/.exec(raw)?.[1] ?? ",";
  const cell = new RegExp(
    `(?:"((?:[^"]|"")*)"|([^"${separator}\\r\\n]*))(${separator}|\\r\\n|\\r|\\n|$)`,
    "gy",
  );
  let row: string[] = [];
  while (cell.lastIndex < raw.length) {
    const m = cell.exec(raw);
    if (!m) throw new FlexReportError("Flex CSV 引号格式无效。");
    row.push((m[1]?.replaceAll('""', '"') ?? m[2] ?? "").trim());
    if (m[3] !== separator) {
      yield row;
      row = [];
    }
  }
  if (row.length) yield [...row, ""];
}
function csvFields(header: string[], values: string[]) {
  if (values.slice(header.length).some(Boolean)) {
    throw new FlexReportError("Flex CSV 列数不一致；含分隔符的日期或数值需加引号。");
  }
  return Object.fromEntries(header.map((h, i) => [h, values[i] ?? ""]));
}
function isFlatHeader(kind: string | undefined, headerCount: number) {
  return !headerCount && !["BOF", "BOS", "EOS", "EOF", "DATA"].includes(kind ?? "");
}
export function* csvRows(raw: string) {
  const headers = new Map<string, string[]>();
  for (const row of csvRecords(raw)) {
    const [kind, section = ""] = row;
    if (kind === "HEADER") {
      headers.set(section, row.slice(2).map(key));
      continue;
    }
    if (isFlatHeader(kind, headers.size)) {
      headers.set("", row.map(key));
      continue;
    }
    const scoped = kind === "DATA";
    const sectionKey = scoped ? section : "";
    const header = headers.get(sectionKey);
    if (!header) continue;
    const values = scoped ? row.slice(2) : row;
    yield { section: sectionKey, fields: csvFields(header, values) };
  }
}
