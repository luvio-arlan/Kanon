const LEGAL_SUFFIX =
  /[\s,]+(?:incorporated|inc|corporation|corp|company|co|limited|ltd|plc|n\.?v|s\.?a|a\.?g|s\.?e|holdings?|group)\.?$/i;
const SHARE_CLASS = /\s+(?:class\s+[a-c]|common stock|ordinary shares|adr|ads)$/i;

export function shortCompanyName(name: string): string {
  let short = name.trim();
  for (let pass = 0; pass < 3; pass += 1) {
    const next = short.replace(SHARE_CLASS, "").replace(LEGAL_SUFFIX, "").trim();
    if (next.length < 3 || next === short) break;
    short = next;
  }
  return short;
}
