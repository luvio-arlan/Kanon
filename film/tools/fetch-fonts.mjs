// Fetch the typefaces (SIL OFL, via Google Fonts) and write fonts.css next to them.
// Noto Sans SC is subset to exactly the characters used.
//   node tools/fetch-fonts.mjs        film/src  → film/fonts
//   node tools/fetch-fonts.mjs site   marketing → marketing/assets/fonts
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = process.argv[2] === "site";
const source = join(root, site ? "../marketing" : "src");
const out = join(root, site ? "../marketing/assets/fonts" : "fonts");
mkdirSync(out, { recursive: true });
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const curl = (url, encoding = "utf8") =>
  execFileSync("curl", ["-sSfL", "--max-time", "60", "-A", UA, url], { encoding, maxBuffer: 64 * 1024 * 1024 });

const glyphs = new Set();
for (const file of readdirSync(source).filter((name) => /\.(html|js|css)$/.test(name))) {
  for (const ch of readFileSync(join(source, file), "utf8")) if (ch.codePointAt(0) > 0x2000) glyphs.add(ch);
}
const text = encodeURIComponent([...glyphs].join("") + "0123456789");
const requests = [
  [`https://fonts.googleapis.com/css2?family=Geist:wght@100..900&display=${site ? "swap" : "block"}`, (c) => c === "latin"],
  [`https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@100..900&display=${site ? "swap" : "block"}&text=${text}`, () => true],
];
let css = "";
let n = 0;
for (const [url, keep] of requests) {
  for (const [, comment, body] of curl(url).matchAll(/(?:\/\*\s*([\w-]+)\s*\*\/\s*)?@font-face\s*{([^}]*)}/g)) {
    if (!keep(comment ?? "")) continue;
    const family = body.match(/font-family:\s*'([^']+)'/)[1];
    const file = `${family.replace(/\s+/g, "")}-${n++}.woff2`;
    writeFileSync(join(out, file), curl(body.match(/url\(([^)]+)\)/)[1], "buffer"));
    css += `@font-face {${body.replace(/url\([^)]+\)/, `url("./${file}")`)}}\n`;
  }
}
writeFileSync(join(out, "fonts.css"), css);
process.stdout.write(`${n} font files, ${glyphs.size} Chinese glyphs\n`);
