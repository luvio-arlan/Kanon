import { decodeHexPayload, type PdfToUnicodeMap, readLiteralString } from "./pdf-cmap";

interface TextCursor {
  fonts: ReadonlyMap<string, PdfToUnicodeMap>;
  cmap: PdfToUnicodeMap;
  x: number;
  y: number;
  hasPos: boolean;
  lines: string[];
  current: string;
}

function flushCursorLine(cursor: TextCursor) {
  const trimmed = cursor.current.replace(/[ \t]+/g, " ").trim();
  if (trimmed) cursor.lines.push(trimmed);
  cursor.current = "";
}

function applyMove(cursor: TextCursor, nextX: number, nextY: number) {
  if (!cursor.hasPos) {
    cursor.x = nextX;
    cursor.y = nextY;
    cursor.hasPos = true;
    return;
  }
  const dy = Math.abs(nextY - cursor.y);
  const dx = nextX - cursor.x;
  if (dy > 2.5) flushCursorLine(cursor);
  else if (dx > 22 && cursor.current && !cursor.current.endsWith(" | ")) cursor.current += " | ";
  else if (dx > 3 && cursor.current && !cursor.current.endsWith(" ")) cursor.current += " ";
  cursor.x = nextX;
  cursor.y = nextY;
}

function literalText(text: string, cmap: PdfToUnicodeMap) {
  return cmap.size ? decodeHexPayload(Buffer.from(text, "latin1").toString("hex"), cmap) : text;
}
function consumeTjItem(
  body: string,
  pos: number,
  cmap: PdfToUnicodeMap,
): { chunk: string; next: number } {
  const ch = body[pos] ?? "";
  if (ch === "(") {
    const lit = readLiteralString(body, pos);
    return { chunk: literalText(lit.text, cmap), next: lit.end };
  }
  if (ch === "<") {
    const close = body.indexOf(">", pos + 1);
    if (close < 0) return { chunk: "", next: body.length };
    return { chunk: decodeHexPayload(body.slice(pos + 1, close), cmap), next: close + 1 };
  }
  const numMatch = /^-?\d+(?:\.\d+)?/.exec(body.slice(pos));
  if (!numMatch) return { chunk: "", next: pos + 1 };
  const kern = Number(numMatch[0]);
  const chunk = kern <= -600 ? " | " : kern <= -140 ? " " : "";
  return { chunk, next: pos + numMatch[0].length };
}

function decodeTjArray(body: string, cmap: PdfToUnicodeMap): string {
  let out = "";
  let pos = 0;
  while (pos < body.length) {
    const item = consumeTjItem(body, pos, cmap);
    out += item.chunk;
    pos = item.next;
  }
  return out;
}

function findArrayEnd(src: string, start: number): number {
  let i = start + 1;
  while (i < src.length) {
    const ch = src[i] ?? "";
    if (ch === "(") {
      i = readLiteralString(src, i).end;
      continue;
    }
    if (ch === "]") return i;
    i += 1;
  }
  return src.length;
}

function skipInlineDict(src: string, start: number): number {
  let depth = 0;
  let i = start;
  while (i < src.length) {
    if (src[i] === "(") {
      i = readLiteralString(src, i).end;
      continue;
    }
    const pair = src.slice(i, i + 2);
    const delta = pair === "<<" ? 1 : pair === ">>" ? -1 : 0;
    depth += delta;
    i += delta === 0 ? 1 : 2;
    if (depth <= 0) return i;
  }
  return src.length;
}

function applyFont(tok: string, operands: string[], cursor: TextCursor) {
  if (tok === "Tf") {
    cursor.cmap = cursor.fonts.get(operands.at(-2) ?? "") ?? new Map();
    operands.length = 0;
    return true;
  }
  if (tok === "BDC" || tok === "BMC" || tok === "EMC") {
    operands.length = 0;
    return true;
  }
  return false;
}
function applyMoveOperator(tok: string, operands: string[], cursor: TextCursor): boolean {
  if (tok === "Tm" && operands.length >= 6) {
    const x = Number(operands[operands.length - 2]);
    const y = Number(operands[operands.length - 1]);
    if (Number.isFinite(x) && Number.isFinite(y)) applyMove(cursor, x, y);
    operands.length = 0;
    return true;
  }
  if ((tok === "Td" || tok === "TD") && operands.length >= 2) {
    const dx = Number(operands[operands.length - 2]);
    const dy = Number(operands[operands.length - 1]);
    if (Number.isFinite(dx) && Number.isFinite(dy)) applyMove(cursor, cursor.x + dx, cursor.y + dy);
    operands.length = 0;
    return true;
  }
  if (tok === "T*") {
    flushCursorLine(cursor);
    operands.length = 0;
    return true;
  }
  return false;
}

const MAX_OPERAND_STACK = 256;

function pushOperand(operands: string[], value: string) {
  if (operands.length >= MAX_OPERAND_STACK) operands.shift();
  operands.push(value);
}

function applyOperatorOrOperand(
  tok: string,
  operands: string[],
  cursor: TextCursor,
  cmap: PdfToUnicodeMap,
) {
  if (applyFont(tok, operands, cursor) || applyMoveOperator(tok, operands, cursor)) return;
  const last = operands[operands.length - 1] ?? "";
  if (tok === "Tj" || tok === "'" || tok === '"') {
    if (tok !== "Tj") flushCursorLine(cursor);
    if (last.startsWith("S:")) cursor.current += last.slice(2);
    operands.length = 0;
    return;
  }
  if (tok === "TJ") {
    if (last.startsWith("A:")) cursor.current += decodeTjArray(last.slice(2), cmap);
    operands.length = 0;
    return;
  }
  pushOperand(operands, tok);
}

function processBlockToken(
  block: string,
  pos: number,
  cursor: TextCursor,
  operands: string[],
  cmap: PdfToUnicodeMap,
): number {
  const ch = block[pos] ?? "";
  if (/\s/.test(ch)) return pos + 1;
  if (ch === "(") {
    const lit = readLiteralString(block, pos);
    pushOperand(operands, `S:${literalText(lit.text, cmap)}`);
    return lit.end;
  }
  if (ch === "<" && block[pos + 1] === "<") return skipInlineDict(block, pos);
  if (ch === "<") {
    const close = block.indexOf(">", pos + 1);
    if (close < 0) return block.length;
    pushOperand(operands, `S:${decodeHexPayload(block.slice(pos + 1, close), cmap)}`);
    return close + 1;
  }
  if (ch === "[") {
    const end = findArrayEnd(block, pos);
    pushOperand(operands, `A:${block.slice(pos + 1, end)}`);
    return end + 1;
  }
  const tokRe = /[^\s()<>[\]/]+/y;
  tokRe.lastIndex = pos;
  const tokMatch = tokRe.exec(block);
  if (!tokMatch) return pos + 1;
  applyOperatorOrOperand(tokMatch[0], operands, cursor, cmap);
  return pos + tokMatch[0].length;
}

export function extractTextFromPdfContentStream(
  content: string,
  fonts: ReadonlyMap<string, PdfToUnicodeMap>,
): string {
  const cursor: TextCursor = {
    fonts,
    cmap: new Map(),
    x: 0,
    y: 0,
    hasPos: false,
    lines: [],
    current: "",
  };
  const btRe = /\bBT\b/g;
  const etRe = /\bET\b/g;
  let searchPos = 0;
  while (searchPos < content.length) {
    btRe.lastIndex = searchPos;
    const btMatch = btRe.exec(content);
    if (!btMatch) break;
    const start = btMatch.index + btMatch[0].length;
    etRe.lastIndex = start;
    const etMatch = etRe.exec(content);
    if (!etMatch) break;
    const block = content.slice(start, etMatch.index);
    const operands: string[] = [];
    let pos = 0;
    while (pos < block.length) pos = processBlockToken(block, pos, cursor, operands, cursor.cmap);
    flushCursorLine(cursor);
    searchPos = etMatch.index + etMatch[0].length;
  }
  return cursor.lines.join("\n").trim();
}
