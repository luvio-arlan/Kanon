"use client";

import {
  describeValuationGap,
  formatPct,
  type ImpliedExpectations,
  MISSING_MARGIN_REASON,
} from "@kanon/core";
import { RollingNumber, targetPriceDecimals } from "@kanon/ui";
import { AlertBellToggle } from "@/shared/components/alert-bell-toggle";
import { NullableRollingNumber } from "@/shared/components/valuation-signals";

function ImpliedEpsCell({ exp, prefix }: { exp: ImpliedExpectations; prefix: string }) {
  return (
    <div className="min-w-0 @md:pl-4">
      <div className="font-sans text-xs text-ink-muted">
        {exp.impliedEpsCagrPct !== null ? "市场隐含 EPS 增速" : "参考价隐含远期 EPS"}
      </div>
      <div className="mt-1 truncate text-lg font-medium text-ink-primary">
        {exp.impliedEpsCagrPct !== null ? (
          <>
            <RollingNumber value={exp.impliedEpsCagrPct} suffix="%" decimals={1} />
            {exp.baseEpsCagrPct !== null ? (
              <span className="ml-1.5 text-xs font-normal text-ink-muted">
                vs {formatPct(exp.baseEpsCagrPct)}
              </span>
            ) : null}
          </>
        ) : (
          <NullableRollingNumber
            value={exp.impliedEpsAtBasePe}
            reason="现价或中性 PE 无效"
            prefix={prefix}
            decimals={2}
          />
        )}
      </div>
    </div>
  );
}

function MarginCell({ exp }: { exp: ImpliedExpectations }) {
  const gap = describeValuationGap(exp.marginOfSafetyPct);
  const mosTone =
    exp.marginOfSafetyPct !== null && exp.marginOfSafetyPct >= 15
      ? "text-status-pass"
      : "text-ink-primary";
  return (
    <div className="min-w-0 @md:pr-4">
      <div className="font-sans text-xs text-ink-muted">
        {gap?.kind === "premium" ? "溢价 · 高于中性目标" : "安全边际 · 较中性目标"}
      </div>
      <div
        className={`mt-1 truncate text-lg font-medium ${gap?.kind === "premium" ? "text-status-warn" : mosTone}`}
      >
        <NullableRollingNumber
          value={gap?.magnitudePct ?? null}
          reason={MISSING_MARGIN_REASON}
          suffix="%"
          decimals={1}
        />
      </div>
    </div>
  );
}

function Hurdle15Cell(p: { exp: ImpliedExpectations; thesisId?: string; prefix: string }) {
  const { exp, thesisId, prefix } = p;
  return (
    <div className="min-w-0 @md:px-4">
      <div className="relative flex items-center gap-1 font-sans text-xs text-ink-muted">
        <span className="whitespace-nowrap">15% 年化买点</span>
        {thesisId && exp.hurdleEntry15 !== null && exp.hurdleEntry15 > 0 ? (
          <span className="-my-2 inline-flex">
            <AlertBellToggle
              rule={{
                kind: "price_hurdle",
                thesisId,
                targetPrice: Number(exp.hurdleEntry15.toFixed(2)),
                direction: "below",
              }}
            />
          </span>
        ) : null}
      </div>
      <div
        className={`mt-1 truncate text-lg font-medium ${exp.isBelowHurdle15 ? "text-status-pass" : "text-ink-primary"}`}
      >
        <NullableRollingNumber
          value={exp.hurdleEntry15}
          reason={MISSING_MARGIN_REASON}
          prefix={prefix}
          decimals={targetPriceDecimals(exp.hurdleEntry15 ?? 0)}
        />
      </div>
    </div>
  );
}

export function ExpectationsRow(p: {
  exp: ImpliedExpectations;
  thesisId?: string;
  prefix: string;
}) {
  const { exp, thesisId, prefix } = p;
  return (
    <div className="mt-6 grid grid-cols-2 gap-4 border-t border-hairline pt-5 font-figure tabular-nums @md:grid-cols-4 @md:gap-0 @md:divide-x @md:divide-hairline">
      <MarginCell exp={exp} />
      <Hurdle15Cell exp={exp} thesisId={thesisId} prefix={prefix} />
      <div className="min-w-0 @md:px-4">
        <div className="font-sans text-xs text-ink-muted">20% 年化买点</div>
        <div className="mt-1 truncate text-lg font-medium text-ink-secondary">
          <NullableRollingNumber
            value={exp.hurdleEntry20}
            reason={MISSING_MARGIN_REASON}
            prefix={prefix}
            decimals={targetPriceDecimals(exp.hurdleEntry20 ?? 0)}
          />
        </div>
      </div>
      <ImpliedEpsCell exp={exp} prefix={prefix} />
    </div>
  );
}
