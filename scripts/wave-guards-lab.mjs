import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

/** WP5 Strategy Lab config contracts: the only schemas a backtest can be configured through. */
export const BACKTEST_CONFIG_FILES = [
  "packages/core/src/contracts/lab/backtest-config-contracts.ts",
];

const LEVERAGE_WORD_RE = /leverag|margin|^shorts?$|^short[A-Z_]|^shorting|borrow|loan|financ/i;

function nameText(name) {
  if (!name) return null;
  if (
    ts.isIdentifier(name) ||
    ts.isStringLiteral(name) ||
    ts.isNoSubstitutionTemplateLiteral(name)
  ) {
    return name.text;
  }
  return null;
}

/** Collects every object key and string literal that could name a levered / short field. */
function findLeverageTerms(source) {
  const sf = ts.createSourceFile("config.ts", source, ts.ScriptTarget.Latest, true);
  const hits = [];
  const visit = (node) => {
    const key =
      ts.isPropertyAssignment(node) ||
      ts.isShorthandPropertyAssignment(node) ||
      ts.isPropertySignature(node)
        ? nameText(node.name)
        : ts.isStringLiteral(node) && !ts.isImportDeclaration(node.parent)
          ? node.text
          : null;
    if (key !== null && LEVERAGE_WORD_RE.test(key)) {
      hits.push({ key, line: sf.getLineAndCharacterOfPosition(node.getStart()).line + 1 });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return hits;
}

/** G52: backtest config schemas may never carry leverage, margin, borrowing or short fields. */
export function checkG52BacktestConfigNoLeverage(filesByRelPath, errors) {
  for (const rel of BACKTEST_CONFIG_FILES) {
    const source = filesByRelPath[rel];
    if (typeof source !== "string") {
      errors.push(`${rel}: [G52 backtest-config-no-leverage] Config contract file is missing.`);
      continue;
    }
    for (const hit of findLeverageTerms(source)) {
      errors.push(
        `${rel}:${hit.line} [G52 backtest-config-no-leverage] "${hit.key}" — the Strategy Lab is zero-leverage; no leverage, margin, borrowing or short parameters.`,
      );
    }
  }
}

export function checkWaveGuardsLab(root, errors) {
  const files = {};
  for (const rel of BACKTEST_CONFIG_FILES) {
    const full = path.join(root, rel);
    if (fs.existsSync(full)) files[rel] = fs.readFileSync(full, "utf8");
  }
  checkG52BacktestConfigNoLeverage(files, errors);
}
