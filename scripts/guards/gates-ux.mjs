import ts from "typescript";

const NAMED_INPUT_TAGS = new Set(["input", "textarea", "Input", "Textarea", "Command.Input"]);
const NAME_ATTRS = ["aria-label", "aria-labelledby", "id"];
const UNNAMED_TYPES = /["'](?:hidden|submit|button|file)["']/;
const ODDS_FORMAT_HOME = "packages/core/src/math/display/display-format.ts";
const ADHOC_ODDS_RE = /riskRewardRatio[^\n]*toFixed\([^)]*\)\}×|["']∞["']|>∞</;
const EMPTY_AS_FULL_RE =
  /(?:length|count|size|total\w*)\s*===\s*0\s*\?\s*100\b|\?\?\s*100\b(?!\)?\s*[<>])/;
const SCORE_PRIOR_MARK = "@kanon-score-prior";
const PROBABILISTIC_CLEANUP_RE = /Math\.random\(\)\s*<\s*0?\.\d/;
const MAGIC_INFINITY_RE = /\?\?\s*(?:99|999|9999|1e9)\b|\?\s*(?:99|999)\s*:/;
const RAW_ANY_SIGNAL_RE = /\bAbortSignal\.any\(/;
const ABORT_HELPER_HOME = "apps/web/src/shared/lib/network/abort-signals.ts";
const RAW_ERR_TO_USER_RE =
  /(?:jsonError\(|toast\.\w+\(|setError\(|\berror:)\s*(\w+)\s+instanceof\s+Error\s*\?\s*\1\.message/g;
const JSON_ERROR_LITERAL_RE = /jsonError\(\s*(["'`])((?:(?!\1).)*)\1/g;
const CJK_RE = /[\u3400-\u9fff]/;
const VIEWPORT_BREAKPOINT_RE = /["'`\s](?:max-)?(?:sm|md|lg|xl|2xl):[a-z[-]/;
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

function unnamedInputLines(relPath, source, errors) {
  const sf = ts.createSourceFile(relPath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const lines = [];
  const visit = (node) => {
    if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
      const tag = node.tagName.getText(sf);
      const typeAttr = node.attributes.properties.find(
        (p) => ts.isJsxAttribute(p) && p.name.getText() === "type",
      );
      const fail = (rule, reason) =>
        errors.push(`${relPath}:${lineOf(sf, node)} [${rule}] ${reason}`);
      checkControl(node, tag, typeAttr, sf, fail);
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

const UTC_DAY_SLICE_RE = /toISOString\(\)\.slice\(0,\s*10\)/;
const ADHOC_PCT_RE = /\.toFixed\(\d\)\}?%/;
const ADHOC_USD_RE = /\$\$\{|^[^`]*[\s(>]\$\{\w/;
const ARBITRARY_FONT_SIZE_RE = /\btext-\[\d+px\]/;
const MARGIN_RESET_RE = /["\s]m-0["\s]/;
const DARK_BLIND_SELECTION_RE = /^(?!.*\bdark:bg-).*(?:\bbg-surface\b.*\bshadow-pill-active\b)/;
const CURRENCY_BLIND_PRICE_RE =
  /\$\$\{[^}]*(?:currentPrice|priceAt\w*|baseTarget\w*|targetPrice|avgCost\w*)\b/;
const TRANSITION_ALL_RE = /\btransition-all\b/;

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
  for (const line of unnamedInputLines(relPath, source, errors)) {
    errors.push(
      `${relPath}:${line} [ux-input-accessible-name] Inputs need aria-label, aria-labelledby or an id bound to a <label>; a placeholder is not a name.`,
    );
  }
}

const ROOM_MOTION_HOMES = new Set([
  "packages/ui/src/lib/room-motion.tsx",
  "packages/ui/src/components/primitives/theme-provider.tsx",
]);
const RAW_VIEW_TRANSITION_RE = /<ViewTransition\b|\b(?:addTransitionType|startViewTransition)\(/;

const LINE_RULES = [
  {
    id: "one-room-motion",
    applies: (p) =>
      /^(?:apps\/web\/src|packages\/ui\/src)\/.*\.tsx?$/.test(p) && !ROOM_MOTION_HOMES.has(p),
    test: (text) => RAW_VIEW_TRANSITION_RE.test(text),
    message:
      "Two uncoordinated view transitions cancel each other mid-flight; use moveRoom/RoomPart/SharedElement, or extend room-motion.tsx with the motion you need.",
  },
  {
    id: "reliability-no-request-cleanup",
    applies: (p) => /^(?:packages\/core\/src\/db|apps\/web\/src\/app\/api)\//.test(p),
    test: (text) => PROBABILISTIC_CLEANUP_RE.test(text),
    message:
      "Do not run cleanup on a random fraction of requests; add it to runDatabaseMaintenancePrune so jobs/tick owns it.",
  },
  {
    id: "ux-explicit-infinity",
    applies: (p) => /^(?:packages\/core\/src|apps\/web\/src\/features)\//.test(p),
    test: (text) => MAGIC_INFINITY_RE.test(text),
    message:
      "Unbounded odds are not 99; compare with compareOddsDesc()/oddsAtLeast() from @kanon/core so null (no downside) sorts as Infinity explicitly.",
  },
  {
    id: "ux-feature-detect-abort-any",
    applies: (p) => /^apps\/web\/src\/(?:features|shared)\//.test(p) && p !== ABORT_HELPER_HOME,
    test: (text) => RAW_ANY_SIGNAL_RE.test(text),
    message:
      "AbortSignal.any is missing on Safari < 17.4; use combineAbortSignals() from @/shared/lib/network/abort-signals.",
  },
  {
    id: "ux-single-odds-format",
    applies: (p) => p !== ODDS_FORMAT_HOME,
    test: (text) => ADHOC_ODDS_RE.test(text),
    message: "Format odds only through formatOdds()/describeMissingOdds() from @kanon/core.",
  },
  {
    id: "ux-local-day",
    applies: (p) => /^apps\/web\/src\/(?:features|shared)\//.test(p),
    test: (text) => UTC_DAY_SLICE_RE.test(text),
    message:
      "Client dates use localToday()/localDayOf() from @/shared/lib/input-values; toISOString().slice(0, 10) is the UTC day.",
  },
  {
    id: "ux-consistent-quote-basis",
    applies: (p) =>
      /^apps\/web\/src\/(?:features|shared)\//.test(p) || p.startsWith("packages/ai/src/agent/"),
    test: (text) => /\b(?:regular|preMarket|postMarket)ChangePct\b/.test(text),
    message:
      "Use effectiveQuoteBasis(quote).changePct so the price and comparison come from the same trading session.",
  },
  {
    id: "ux-single-pct-format",
    applies: (p) => p.startsWith("apps/web/src/"),
    test: (text) => ADHOC_PCT_RE.test(text),
    message: "Format percentages through formatPct() from @kanon/core so missing values render —.",
  },
  {
    id: "ux-single-money-format",
    applies: (p) => /^apps\/web\/src\/(?:features|shared)\//.test(p),
    test: (text) => ADHOC_USD_RE.test(text),
    message:
      "Format money through formatMoney(value, currency) from @kanon/ui; do not hard-code $.",
  },
  {
    id: "ux-container-breakpoints",
    applies: (p) =>
      /^apps\/web\/src\/features\/(?:research-steps|valuation|journal|portfolio)\//.test(p),
    test: (text) => VIEWPORT_BREAKPOINT_RE.test(text),
    message:
      "The docked Agent narrows this layout. Use container breakpoints (@md:, @3xl:, @5xl:), not viewport ones.",
  },
  {
    id: "ux-type-scale",
    applies: isUiSource,
    test: (text) => ARBITRARY_FONT_SIZE_RE.test(text),
    message:
      "Use a type-scale token (text-control, text-reading, text-step-title, text-display*) instead of text-[Npx].",
  },
  {
    id: "ux-no-transition-all",
    applies: isUiSource,
    test: (text) => TRANSITION_ALL_RE.test(text),
    message:
      "List the transitioned properties (transition-colors, transition-[…]) instead of transition-all.",
  },
  {
    id: "ux-no-margin-reset",
    applies: (p) => /^packages\/ui\/src\/components\/.*\.tsx$/.test(p),
    test: (text) => MARGIN_RESET_RE.test(text),
    message: "m-0 on a primitive cancels the parent's space-y-*; preflight already resets margins.",
  },
  {
    id: "ux-dark-selection",
    applies: (p) =>
      /^packages\/ui\/src\/components\/(?:primitives|forms)\/.*\.tsx$/.test(p) ||
      p.startsWith("apps/web/src/features/auth/"),
    test: (text) => DARK_BLIND_SELECTION_RE.test(text),
    message:
      "In dark mode bg-surface is darker than the bg-muted track; add dark:bg-titanium so the selected item stands out.",
  },
  {
    id: "ux-price-in-own-currency",
    applies: (p) => /^packages\/(?:ai|core)\/src\//.test(p),
    test: (text) => CURRENCY_BLIND_PRICE_RE.test(text),
    message:
      "Dossier prices are in the listing's currency; prefix them with tickerPricePrefix(ticker).",
  },
];

function checkLineRules(relPath, source, errors) {
  const lines = source.split("\n");
  for (const rule of LINE_RULES) {
    if (!rule.applies(relPath)) continue;
    lines.forEach((text, i) => {
      if (rule.test(text)) errors.push(`${relPath}:${i + 1} [${rule.id}] ${rule.message}`);
    });
  }
  if (!relPath.startsWith("packages/core/src/math/")) return;
  lines.forEach((text, i) => {
    if (!EMPTY_AS_FULL_RE.test(text)) return;
    if (lines.slice(Math.max(0, i - 2), i + 1).some((l) => l.includes(SCORE_PRIOR_MARK))) return;
    errors.push(
      `${relPath}:${i + 1} [ux-missing-is-not-full] An empty sample must yield null (rendered as —), never 100.`,
    );
  });
}

function lineAt(source, index) {
  return source.slice(0, index).split("\n").length;
}

function checkUserFacingErrors(relPath, source, errors) {
  if (!relPath.startsWith("apps/web/src/")) return;
  for (const m of source.matchAll(RAW_ERR_TO_USER_RE)) {
    errors.push(
      `${relPath}:${lineAt(source, m.index)} [ux-no-raw-error-message] Raw err.message ("Failed to fetch", DB text) must not reach users; map it to a Chinese message or a known domain error.`,
    );
  }
  if (!relPath.startsWith("apps/web/src/app/api/")) return;
  for (const m of source.matchAll(JSON_ERROR_LITERAL_RE)) {
    const text = m[2] ?? "";
    if (!/[A-Za-z]/.test(text) || CJK_RE.test(text)) continue;
    errors.push(
      `${relPath}:${lineAt(source, m.index)} [ux-chinese-api-error] jsonError messages are shown in a Chinese UI; write "${text}" in Chinese.`,
    );
  }
}

export function checkUxInvariants(filesByPath, errors) {
  for (const [relPath, source] of Object.entries(filesByPath)) {
    if (/\.test\.|\.spec\.|\/e2e\//.test(relPath)) continue;
    checkLineRules(relPath, source, errors);
    checkUserFacingErrors(relPath, source, errors);
    if (isUiSource(relPath)) checkUiSource(relPath, source, errors);
  }
}

function checkControl(node, tag, typeAttr, sf, fail) {
  if (
    NAMED_INPUT_TAGS.has(tag) &&
    /^["']number["']$/.test(typeAttr?.initializer?.getText(sf) ?? "")
  )
    fail("ux-wheel-number", "Use decimal text input and parseNumberField.");
  if (tag === "script" && hasAttr(node, "dangerouslySetInnerHTML") && !hasAttr(node, "nonce"))
    fail("ux-inline-script-nonce", "Inline bootstrap scripts need a nonce.");
  if (tag === "Tooltip") checkTooltip(node, sf, fail);
  checkIme(node, sf, fail);
}
function checkTooltip(node, sf, fail) {
  if (!ts.isJsxElement(node.parent)) return;
  for (const child of node.parent.children) {
    const opening = ts.isJsxElement(child)
      ? child.openingElement
      : ts.isJsxSelfClosingElement(child)
        ? child
        : null;
    if (
      opening &&
      /^(Button|button)$/.test(opening.tagName.getText(sf)) &&
      hasAttr(opening, "disabled")
    )
      fail("ux-disabled-tooltip", "Provide a focusable tooltip trigger.");
  }
}
function checkIme(node, sf, fail) {
  const handler = node.attributes.properties
    .find((p) => ts.isJsxAttribute(p) && p.name.getText(sf) === "onKeyDown")
    ?.initializer?.getText(sf);
  if (handler && /\.key\s*===?\s*["']Enter["']/.test(handler) && !handler.includes("isComposing"))
    fail("ux-ime-enter", "Ignore Enter during IME composition.");
}
