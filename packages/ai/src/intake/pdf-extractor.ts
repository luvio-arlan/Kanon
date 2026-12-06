import { inflateRawSync, inflateSync } from "node:zlib";
import { type PdfToUnicodeMap, parseToUnicodeCmap } from "./pdf-cmap";
import { extractTextFromPdfContentStream } from "./pdf-text-ops";

export interface ExtractedPdfPage {
  page: number;
  text: string;
}
export type PdfExtractionResult =
  | { ok: true; pages: ExtractedPdfPage[]; pageCount: number }
  | {
      ok: false;
      reason: "invalid_pdf" | "encrypted_pdf" | "scanned_or_empty_pdf";
      pageCount: number;
    };

const MAX_TOTAL_INFLATED_BYTES = 16 * 1024 * 1024;
const MAX_STREAMS = 200;
const MAX_OBJECTS = 2000;
interface Objects {
  dicts: Map<number, string>;
  streams: Map<number, Buffer>;
  cmaps: Map<number, PdfToUnicodeMap>;
}

function decodeStream(dict: string, raw: Buffer, remaining: number) {
  if (!dict.includes("/FlateDecode")) return raw;
  if (remaining <= 0) throw new Error("PDF inflation limit");
  const options = { maxOutputLength: Math.min(10 * 1024 * 1024, remaining) };
  try {
    return inflateSync(raw, options);
  } catch (error) {
    if (!(error instanceof Error) || !("code" in error) || error.code !== "Z_DATA_ERROR")
      throw error;
    return inflateRawSync(raw, options);
  }
}

function readStream(
  bytes: Buffer,
  body: string,
  dict: string,
  stream: RegExpExecArray,
  offset: number,
  remaining: number,
) {
  const end = body.lastIndexOf("endstream");
  if (end < stream.index) throw new Error("Incomplete stream");
  const start = stream.index + stream[0].length;
  const length = /\/Length\s+(\d+)\s*(?=\/|>>)/.exec(dict)?.[1];
  const rawEnd = length ? start + Number(length) : end - (body[end - 1] === "\n" ? 1 : 0);
  if (rawEnd > end) throw new Error("Invalid stream length");
  return decodeStream(dict, bytes.subarray(offset + start, offset + rawEnd), remaining);
}

function scanPdfObjectBlocks(
  source: string,
  onObject: (id: number, body: string, bodyOffset: number) => void,
) {
  const headerRe = /(\d+)\s+\d+\s+obj\b/g;
  let pos = 0;
  while (pos < source.length) {
    headerRe.lastIndex = pos;
    const match = headerRe.exec(source);
    if (!match) break;
    const bodyStart = match.index + match[0].length;
    const endIdx = source.indexOf("endobj", bodyStart);
    if (endIdx < 0) break;
    onObject(Number(match[1]), source.slice(bodyStart, endIdx), bodyStart);
    pos = endIdx + 6;
  }
}

function readObjects(bytes: Buffer, source: string): Objects {
  const dicts = new Map<number, string>();
  const streams = new Map<number, Buffer>();
  let remaining = MAX_TOTAL_INFLATED_BYTES;
  let objectCount = 0;
  let streamCount = 0;
  scanPdfObjectBlocks(source, (id, body, bodyOffset) => {
    objectCount += 1;
    if (objectCount > MAX_OBJECTS) throw new Error("PDF object limit");
    const stream = /\bstream(?:\r\n|\r|\n)/.exec(body);
    const dict = body.slice(0, stream?.index ?? body.length);
    dicts.set(id, dict);
    if (!stream) {
      streams.delete(id);
      return;
    }
    streamCount += 1;
    if (streamCount > MAX_STREAMS || remaining <= 0) throw new Error("PDF stream budget");
    const decoded = readStream(bytes, body, dict, stream, bodyOffset, remaining);
    remaining -= decoded.length;
    if (remaining < 0) throw new Error("PDF inflation limit");
    streams.set(id, decoded);
  });
  return { dicts, streams, cmaps: new Map() };
}

function refs(body: string) {
  return Array.from(body.matchAll(/(\d+)\s+\d+\s+R/g), (m) => Number(m[1]));
}
function entry(dict: string, name: string) {
  return new RegExp(`/${name}\\s*(\\[[^\\]]*\\]|\\d+\\s+\\d+\\s+R)`).exec(dict)?.[1] ?? "";
}
function resourceDict(dict: string, name: string, objects: Objects) {
  const ref = refs(entry(dict, name))[0];
  if (ref !== undefined) return objects.dicts.get(ref) ?? "";
  const start = new RegExp(`/${name}\\s*(?=<<)`).exec(dict);
  if (!start) return "";
  const offset = start.index + start[0].length;
  const tokens = dict.slice(offset).matchAll(/<<|>>/g);
  let depth = 0;
  for (const token of tokens) {
    depth += token[0] === "<<" ? 1 : -1;
    if (!depth) return dict.slice(offset + 2, offset + token.index);
  }
  return "";
}
function pageFonts(resources: string, objects: Objects) {
  const fonts = new Map<string, PdfToUnicodeMap>();
  const entries = resourceDict(resources, "Font", objects);
  for (const match of entries.matchAll(/\/([^\s/<>]+)\s+(\d+)\s+\d+\s+R/g)) {
    const dict = objects.dicts.get(Number(match[2])) ?? "";
    const id = refs(entry(dict, "ToUnicode"))[0];
    if (id === undefined) continue;
    const cmap =
      objects.cmaps.get(id) ??
      parseToUnicodeCmap(objects.streams.get(id)?.toString("latin1") ?? "");
    objects.cmaps.set(id, cmap);
    fonts.set(match[1] ?? "", cmap);
  }
  return fonts;
}

function orderedPages(objects: Objects) {
  const entries = [...objects.dicts.entries()];
  const catalog = entries.find(([, dict]) => /\/Type\s*\/Catalog\b/.test(dict));
  const root = catalog
    ? refs(entry(catalog[1], "Pages"))[0]
    : entries.find(([, dict]) => /\/Type\s*\/Pages\b/.test(dict) && !/\/Parent\b/.test(dict))?.[0];
  const pages: { dict: string; resources: string }[] = [];
  const visited = new Set<number>();
  function visit(id: number, parent: string, depth: number) {
    if (visited.has(id) || depth > 32) return;
    visited.add(id);
    const dict = objects.dicts.get(id) ?? "";
    const resources = /\/Resources\b/.test(dict)
      ? resourceDict(dict, "Resources", objects)
      : parent;
    if (/\/Type\s*\/Page\b/.test(dict)) pages.push({ dict, resources });
    else for (const child of refs(entry(dict, "Kids"))) visit(child, resources, depth + 1);
  }
  if (root !== undefined) visit(root, "", 0);
  if (!catalog && root === undefined) {
    const pageObjects = entries.filter(([, dict]) => /\/Type\s*\/Page\b/.test(dict));
    for (const [id] of pageObjects) visit(id, "", 0);
  }
  return { pages, tree: !!catalog || root !== undefined };
}

function renderPages(objects: Objects): PdfExtractionResult {
  const ordered = orderedPages(objects);
  const pages: ExtractedPdfPage[] = [];
  let remaining = MAX_TOTAL_INFLATED_BYTES;
  function render(ids: number[], fonts: ReadonlyMap<string, PdfToUnicodeMap>, page: number) {
    const parts: string[] = [];
    for (const id of ids) {
      const stream = objects.streams.get(id);
      if (!stream) continue;
      remaining -= stream.length;
      if (remaining < 0) throw new Error("PDF content budget");
      parts.push(stream.toString("latin1"));
    }
    const text = extractTextFromPdfContentStream(parts.join("\n"), fonts);
    if (text) pages.push({ page, text });
  }
  ordered.pages.forEach(({ dict, resources }, i) => {
    render(refs(entry(dict, "Contents")), pageFonts(resources, objects), i + 1);
  });
  if (!ordered.tree && !ordered.pages.length)
    for (const id of objects.streams.keys()) render([id], new Map(), pages.length + 1);
  const pageCount = Math.max(1, ordered.pages.length, pages.length);
  return pages.length
    ? { ok: true, pages, pageCount }
    : { ok: false, reason: "scanned_or_empty_pdf", pageCount };
}

export function extractDigitalPdfPages(bytes: Uint8Array): PdfExtractionResult {
  const buf = Buffer.from(bytes);
  const source = buf.toString("latin1");
  const invalid = { ok: false, reason: "invalid_pdf", pageCount: 0 } as const;
  if (!source.slice(0, 16).includes("%PDF-")) return invalid;
  if (/\/Encrypt\b/.test(source)) return { ok: false, reason: "encrypted_pdf", pageCount: 0 };
  try {
    return renderPages(readObjects(buf, source));
  } catch {
    return invalid;
  }
}
