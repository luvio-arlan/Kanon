import { countSharedContentWords } from "./citation-relevance";
import { extractCnAndEnNumbers, ISO_DATE, sanitizeFormTokens } from "./cn-number-units";
import { inferNearbyConcept } from "./concepts";
import { type PeriodTag, parseNearbyPeriod, periodsCompatible } from "./period-binding";

export interface GroundedClaimInput {
  text: string;
  citations: readonly string[];
}

export interface VerifiedClaimResult {
  text: string;
  citations: readonly string[];
  status: "verified" | "unverified";
  issues: string[];
}

export interface GroundingVerificationReport {
  totalClaims: number;
  verifiedClaims: number;
  unverifiedClaims: number;
  groundingRatePct: number | null;
  results: VerifiedClaimResult[];
}

export interface ConceptFactValue {
  concept: string;
  value: number;
  kind: "pct" | "scalar";
  fiscalYear?: number | null;
  fiscalPeriod?: PeriodTag["fp"];
}

interface NormalizedNumber {
  raw: string;
  value: number;
  kind: "pct" | "scalar";
  unit?: string;
  basis?: string;
  concept: string | null;
  period: PeriodTag | null;
}

export function extractNormalizedNumbers(text: string, fromCitedChunk = false): NormalizedNumber[] {
  const sanitized = sanitizeFormTokens(text);
  const radius = fromCitedChunk ? 64 : 32;
  return extractCnAndEnNumbers(text).map((tok) => ({
    raw: tok.raw,
    value: tok.value,
    kind: tok.kind,
    unit: tok.unit,
    basis: tok.basis,
    concept:
      tok.unit === "years" ? "time_horizon" : inferNearbyConcept(sanitized, tok.index, radius),
    period: tok.unit === "years" ? null : parseNearbyPeriod(sanitized, tok.index),
  }));
}

export function matchesFigure(target: NormalizedNumber, cand: NormalizedNumber): boolean {
  if (target.kind !== cand.kind || target.unit !== cand.unit) return false;
  if (target.basis && target.basis !== cand.basis) return false;
  if (cand.basis === "adjusted" && !target.basis) return false;
  return (
    Math.abs(target.value - cand.value) <=
    1e-9 * Math.max(Math.abs(target.value), Math.abs(cand.value))
  );
}

function checkNumberAgainstPool(
  target: NormalizedNumber,
  pool: readonly NormalizedNumber[],
): "ok" | "period_mismatch" | "basis_mismatch" | "unmatched" {
  const sameConcept = pool.filter((cand) => !target.concept || cand.concept === target.concept);
  const sameValue = sameConcept.filter((cand) => matchesFigure(target, cand));
  if (sameValue.length)
    return sameValue.some((cand) => periodsCompatible(target.period, cand.period))
      ? "ok"
      : "period_mismatch";
  const basisMismatch = sameConcept.some(
    (cand) => target.basis !== cand.basis && matchesFigure({ ...target, basis: cand.basis }, cand),
  );
  return basisMismatch ? "basis_mismatch" : "unmatched";
}

function mismatchReason(num: NormalizedNumber, match: ReturnType<typeof checkNumberAgainstPool>) {
  if (match === "period_mismatch") return `数值「${num.raw}」的期间与证据不符`;
  if (match === "basis_mismatch") {
    const basis = num.basis === "adjusted" ? "调整后" : num.basis;
    return `数值「${num.raw}」的${basis ?? "会计"}口径与证据不符，请沿用原文标注，未标明时不要推断。`;
  }
  return `数值「${num.raw}」未在引用原文或匹配概念事实中核验通过`;
}

function figureIssues(
  claim: GroundedClaimInput,
  chunkMap: ReadonlyMap<string, string>,
  citedPool: NormalizedNumber[],
) {
  const issues: string[] = [];
  for (const date of claim.text.match(ISO_DATE) ?? []) {
    if (!claim.citations.some((id) => chunkMap.get(id)?.includes(date)))
      issues.push(`日期「${date}」与引用不符`);
  }
  for (const num of extractNormalizedNumbers(claim.text, false)) {
    const match = checkNumberAgainstPool(num, citedPool);
    if (match !== "ok") issues.push(mismatchReason(num, match));
  }
  return issues;
}

function verifySingleClaim(
  claim: GroundedClaimInput,
  knownNumbers: readonly NormalizedNumber[],
  chunkMap: ReadonlyMap<string, string>,
  numberCache: Map<string, NormalizedNumber[]>,
): VerifiedClaimResult {
  const issues: string[] = [];
  if (claim.citations.length === 0) issues.push("缺少证据引用锚点");
  const citedPool: NormalizedNumber[] = [...knownNumbers];
  for (const cid of claim.citations) {
    const chunkText = chunkMap.get(cid);
    if (chunkText === undefined) {
      issues.push(`引用编号 ${cid} 不存在于当前检索证据池`);
      continue;
    }
    if (countSharedContentWords(claim.text, chunkText) < 2) {
      issues.push("引用与论述不相关");
    }
    const numbers = numberCache.get(cid) ?? extractNormalizedNumbers(chunkText, true);
    numberCache.set(cid, numbers);
    citedPool.push(...numbers);
  }
  issues.push(...figureIssues(claim, chunkMap, citedPool));
  return {
    text: claim.text,
    citations: claim.citations,
    status: issues.length === 0 ? "verified" : "unverified",
    issues: [...new Set(issues)],
  };
}

export function verifyGroundedClaims(params: {
  claims: readonly GroundedClaimInput[];
  knownFactValues?: readonly number[];
  knownFactPcts?: readonly number[];
  knownConceptFacts?: readonly ConceptFactValue[];
  chunkMap: ReadonlyMap<string, string>;
}): GroundingVerificationReport {
  const knownNumbers: NormalizedNumber[] = (params.knownConceptFacts ?? [])
    .filter((f) => Number.isFinite(f.value))
    .map((f) => ({
      raw: String(f.value),
      value: f.value,
      kind: f.kind,
      concept: f.concept,
      period:
        f.fiscalYear !== undefined || f.fiscalPeriod !== undefined
          ? { fy: f.fiscalYear ?? null, fp: f.fiscalPeriod ?? null }
          : null,
    }));
  const numberCache = new Map<string, NormalizedNumber[]>();
  const results = params.claims.map((c) =>
    verifySingleClaim(c, knownNumbers, params.chunkMap, numberCache),
  );
  const verifiedClaims = results.filter((r) => r.status === "verified").length;
  const totalClaims = results.length;
  return {
    totalClaims,
    verifiedClaims,
    unverifiedClaims: totalClaims - verifiedClaims,
    groundingRatePct: totalClaims > 0 ? Math.round((verifiedClaims / totalClaims) * 100) : null,
    results,
  };
}
