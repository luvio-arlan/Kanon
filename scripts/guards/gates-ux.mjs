import ts from "typescript";

const NAMED_INPUT_TAGS = new Set(["input", "textarea", "Input", "Textarea", "Command.Input"]);
const NAME_ATTRS = ["aria-label", "aria-labelledby", "id"];
const UNNAMED_TYPES = /["'](?:hidden|submit|button|file)["']/;
const ODDS_FORMAT_HOME = "packages/core/src/math/display/display-format.ts";
const ADHOC_ODDS_RE = /riskRewardRatio[^\n]*toFixed\([^)]*\)\}×|["']∞["']|>∞</;
const EMPTY_AS_FULL_RE =
  /(?:length|count|size|total\w*)\s*===\s*0\s*\?\s*100\b|\?\?\s*100\b(?!\)?\s*[<>])/;
const SCORE_PRIOR_MARK = "@kanon-score-prior";
const SCROLL_TABLE_RE = /kanon-scroll-thin\b(?![^"]*kanon-scroll-x)[^"]*\boverflow-x-auto/;

function lineOf(sf, node) {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
}

function hasAttr(node, name) {
  return node.attributes.properties.some((p) => ts.isJsxAttribute(p) && p.name.getText() === name);
}

function hasSpread(node) {
  return node.attributes.properties.some((p) => ts.isJsxSpreadAttribute(p));
}

function unnamedInputLines(relPath, source) {
  const sf = ts.createSourceFile(relPath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const lines = [];
  const visit = (node) => {
    if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
      const tag = node.tagName.getText(sf);
      const typeAttr = node.attributes.properties.find(
        (p) => ts.isJsxAttribute(p) && p.name.getText() === "type",
      );
      const skipType =
        typeAttr?.initializer && UNNAMED_TYPES.test(typeAttr.initializer.getText(sf));
      const named = NAME_ATTRS.some((a) => hasAttr(node, a)) || hasSpread(node);
      if (NAMED_INPUT_TAGS.has(tag) && !skipType && !named) lines.push(lineOf(sf, node));
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return lines;
}

const TITLE_DOM_TAG = /^(?:[a-z][a-z0-9]*|Button|Link|Badge)$/;
const TITLE_ALLOWED_TAGS = new Set(["iframe", "abbr"]);

function titleTooltipLines(relPath, source) {
  const sf = ts.createSourceFile(relPath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const lines = [];
  const visit = (node) => {
    if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
      const tag = node.tagName.getText(sf);
      if (TITLE_DOM_TAG.test(tag) && !TITLE_ALLOWED_TAGS.has(tag) && hasAttr(node, "title"))
        lines.push(lineOf(sf, node));
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return lines;
}

function isUiSource(relPath) {
  return /^(?:apps\/web\/src|packages\/ui\/src)\/.*\.tsx$/.test(relPath);
}

function checkUiSource(relPath, source, errors) {
  source.split("\n").forEach((text, i) => {
    if (!SCROLL_TABLE_RE.test(text) || /<pre\b/.test(text)) return;
    errors.push(
      `${relPath}:${i + 1} [ux-scroll-x-affordance] Horizontally scrolling content needs kanon-scroll-x so clipped columns show an edge fade.`,
    );
  });
  for (const line of titleTooltipLines(relPath, source)) {
    errors.push(
      `${relPath}:${line} [ux-no-title-tooltip] title= never shows on touch and is unreliable for screen readers; use <Tooltip> plus aria-label or visible text.`,
    );
  }
  for (const line of unnamedInputLines(relPath, source)) {
    errors.push(
      `${relPath}:${line} [ux-input-accessible-name] Inputs need aria-label, aria-labelledby or an id bound to a <label>; a placeholder is not a name.`,
    );
  }
}

export function checkUxInvariants(filesByPath, errors) {
  for (const [relPath, source] of Object.entries(filesByPath)) {
    if (/\.test\.|\.spec\.|\/e2e\//.test(relPath)) continue;
    if (relPath !== ODDS_FORMAT_HOME) {
      source.split("\n").forEach((text, i) => {
        if (!ADHOC_ODDS_RE.test(text)) return;
        errors.push(
          `${relPath}:${i + 1} [ux-single-odds-format] Format odds only through formatOdds()/describeMissingOdds() from @kanon/core.`,
        );
      });
    }
    if (relPath.startsWith("packages/core/src/math/")) {
      const lines = source.split("\n");
      lines.forEach((text, i) => {
        if (!EMPTY_AS_FULL_RE.test(text)) return;
        if (lines.slice(Math.max(0, i - 2), i + 1).some((l) => l.includes(SCORE_PRIOR_MARK)))
          return;
        errors.push(
          `${relPath}:${i + 1} [ux-missing-is-not-full] An empty sample must yield null (rendered as —), never 100.`,
        );
      });
    }
    if (isUiSource(relPath)) checkUiSource(relPath, source, errors);
  }
}
