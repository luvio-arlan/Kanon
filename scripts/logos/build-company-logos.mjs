import fs from "node:fs";
import path from "node:path";
import { LOGO_ENTRIES } from "./logo-sources.mjs";

const [sourceDir] = process.argv.slice(2);
if (!sourceDir) {
  process.stderr.write("Usage: build-company-logos.mjs <dir with unpacked packages>\n");
  process.exit(1);
}

const OUT_DIR = "apps/web/public/logos";
const INDEX_FILE = "packages/core/src/reference/company-logo-index.ts";
const read = (...parts) => fs.readFileSync(path.join(sourceDir, ...parts), "utf8");
const colorSet = JSON.parse(read("logos-1.2.0/package/icons.json"));

function readMonoHexes(folder) {
  const file = ["package/data/simple-icons.json", "package/_data/simple-icons.json"]
    .map((candidate) => path.join(sourceDir, folder, candidate))
    .find((candidate) => fs.existsSync(candidate));
  if (!file) throw new Error(`Missing colour metadata in ${folder}`);
  const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  const icons = Array.isArray(parsed) ? parsed : parsed.icons;
  return new Map(icons.map((icon) => [icon.slug ?? toSlug(icon.title), icon.hex]));
}

function toSlug(title) {
  return title
    .toLowerCase()
    .replaceAll("+", "plus")
    .replaceAll(".", "dot")
    .replaceAll("&", "and")
    .normalize("NFD")
    .replace(/[^a-z\d]/g, "");
}

const hexesBySource = new Map();

function readHex(source, slug) {
  if (!hexesBySource.has(source)) hexesBySource.set(source, readMonoHexes(source));
  return hexesBySource.get(source).get(slug);
}

function renderColorMark(slug) {
  const icon = colorSet.icons[slug];
  if (!icon) throw new Error(`Missing colour mark ${slug}`);
  const width = icon.width ?? colorSet.width ?? 256;
  const height = icon.height ?? colorSet.height ?? 256;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${icon.body}</svg>\n`;
}

function readableHex(hex) {
  const channels = [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  return luminance > 0.93 ? "14162B" : hex;
}

function renderMonoMark(source, slug) {
  const hex = readHex(source, slug);
  if (!hex) throw new Error(`Missing brand colour for ${slug} in ${source}`);
  const shape = read(source, "package/icons", `${slug}.svg`).match(/<path d="[^"]+"/)?.[0];
  if (!shape) throw new Error(`Missing path for ${slug}`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${shape} fill="#${readableHex(hex)}"/></svg>\n`;
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const index = {};
for (const { source, slug, tickers } of LOGO_ENTRIES) {
  const svg = source === "logos" ? renderColorMark(slug) : renderMonoMark(source, slug);
  const file = slug.replace(/-icon$/, "");
  fs.writeFileSync(path.join(OUT_DIR, `${file}.svg`), svg);
  for (const ticker of tickers) index[ticker] = file;
}

const tickers = Object.keys(index).sort();
const pairs = tickers.map((ticker) => `${ticker}=${index[ticker]}`);
const rows = [];
for (const pair of pairs) {
  const last = rows.at(-1);
  if (last !== undefined && last.length + pair.length < 92)
    rows[rows.length - 1] = `${last} ${pair}`;
  else rows.push(pair);
}
fs.mkdirSync(path.dirname(INDEX_FILE), { recursive: true });
fs.writeFileSync(INDEX_FILE, `export const COMPANY_LOGO_INDEX = \`\n${rows.join("\n")}\n\`;\n`);
process.stdout.write(
  `Wrote ${new Set(Object.values(index)).size} marks for ${tickers.length} tickers.\n`,
);
