export type PdfToUnicodeMap = ReadonlyMap<string, string>;

function decodeUtf16BeHex(hex: string): string {
  const clean = hex.length % 2 === 1 ? `${hex}0` : hex;
  let text = "";
  for (let i = 0; i < clean.length; i += 4) {
    const chunk = clean.slice(i, i + 4);
    if (chunk.length === 4) text += String.fromCharCode(Number.parseInt(chunk, 16));
  }
  return text;
}

function mapCmapChunks(hex: string, step: number, cmap: PdfToUnicodeMap): string | null {
  if (hex.length % step !== 0) return null;
  let out = "";
  for (let i = 0; i < hex.length; i += step) {
    const val = cmap.get(hex.slice(i, i + step));
    if (val === undefined) return null;
    out += val;
  }
  return out;
}

export function decodeHexPayload(rawHex: string, cmap: PdfToUnicodeMap): string {
  const clean = rawHex.replace(/\s+/g, "").toUpperCase();
  if (!clean) return "";
  if (clean.startsWith("FEFF")) return decodeUtf16BeHex(clean.slice(4));
  const padded = clean.length % 2 === 1 ? `${clean}0` : clean;
  if (cmap.size > 0) {
    const mapped = mapCmapChunks(padded, 4, cmap) ?? mapCmapChunks(padded, 2, cmap);
    if (mapped !== null) return mapped;
  }
  let out = "";
  for (let i = 0; i < padded.length; i += 2) {
    const byte = Number.parseInt(padded.slice(i, i + 2), 16);
    if (Number.isFinite(byte)) out += String.fromCharCode(byte);
  }
  return out;
}

const MAX_CMAP_ENTRIES = 65_536;

function addBfCharBlock(map: Map<string, string>, body: string) {
  for (const pair of body.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
    if (map.size >= MAX_CMAP_ENTRIES) return;
    const key = (pair[1] ?? "").toUpperCase();
    const valHex = (pair[2] ?? "").toUpperCase();
    if (key && valHex) map.set(key, decodeUtf16BeHex(valHex));
  }
}

function addBfRangeEntry(map: Map<string, string>, startHex: string, endHex: string, dst: string) {
  const start = Number.parseInt(startHex, 16);
  const end = Number.parseInt(endHex, 16);
  const baseDst = Number.parseInt(dst, 16);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || !Number.isSafeInteger(baseDst))
    return;
  if (
    end < start ||
    end - start > 4096 ||
    baseDst + (end - start) > 0x10ffff ||
    startHex.length > 16
  )
    return;
  const width = startHex.length;
  for (let code = start; code <= end; code += 1) {
    if (map.size >= MAX_CMAP_ENTRIES) return;
    map.set(
      code.toString(16).toUpperCase().padStart(width, "0"),
      String.fromCodePoint(baseDst + (code - start)),
    );
  }
}

function scanKeywordBlocks(
  src: string,
  openTag: string,
  closeTag: string,
  onBlock: (body: string) => boolean,
) {
  let pos = 0;
  while (pos < src.length) {
    const start = src.indexOf(openTag, pos);
    if (start < 0) break;
    const bodyStart = start + openTag.length;
    const end = src.indexOf(closeTag, bodyStart);
    if (end < 0) break;
    if (!onBlock(src.slice(bodyStart, end))) break;
    pos = end + closeTag.length;
  }
}

export function parseToUnicodeCmap(streamText: string): Map<string, string> {
  const map = new Map<string, string>();
  scanKeywordBlocks(streamText, "beginbfchar", "endbfchar", (body) => {
    addBfCharBlock(map, body);
    return map.size < MAX_CMAP_ENTRIES;
  });
  scanKeywordBlocks(streamText, "beginbfrange", "endbfrange", (body) => {
    for (const rng of body.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
      if (map.size >= MAX_CMAP_ENTRIES) return false;
      addBfRangeEntry(
        map,
        (rng[1] ?? "").toUpperCase(),
        (rng[2] ?? "").toUpperCase(),
        rng[3] ?? "",
      );
    }
    return map.size < MAX_CMAP_ENTRIES;
  });
  return map;
}

function readOctalEscape(src: string, idx: number): { ch: string; nextIdx: number } {
  let oct = "";
  let j = idx;
  while (j < src.length && oct.length < 3 && /[0-7]/.test(src[j] ?? "")) {
    oct += src[j];
    j += 1;
  }
  return { ch: String.fromCharCode(Number.parseInt(oct, 8) & 0xff), nextIdx: j };
}

const SIMPLE_ESCAPES: Readonly<Record<string, string>> = {
  n: "\n",
  r: "\r",
  t: "\t",
  b: "\b",
  f: "\f",
  "\r": "",
  "\n": "",
};

function decodeEscapeChar(src: string, idx: number): { ch: string; nextIdx: number } {
  const c = src[idx] ?? "";
  if (c in SIMPLE_ESCAPES) return { ch: SIMPLE_ESCAPES[c] ?? "", nextIdx: idx + 1 };
  if (/[0-7]/.test(c)) return readOctalEscape(src, idx);
  return { ch: c, nextIdx: idx + 1 };
}

export function readLiteralString(src: string, start: number): { text: string; end: number } {
  let depth = 1;
  let i = start + 1;
  let out = "";
  while (i < src.length && depth > 0) {
    const ch = src[i] ?? "";
    if (ch === "\\") {
      const esc = decodeEscapeChar(src, i + 1);
      out += esc.ch;
      i = esc.nextIdx;
      continue;
    }
    if (ch === "(") depth += 1;
    else if (ch === ")") depth -= 1;
    if (depth > 0) out += ch;
    i += 1;
  }
  return { text: out, end: i };
}
