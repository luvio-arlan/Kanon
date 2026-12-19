"use client";

import {
  describeValuationGap,
  formatPct,
  type ImpliedExpectations,
  MISSING_MARGIN_REASON,
} from "@kanon/core";
import { RollingNumber } from "@kanon/ui";
import { AlertBellToggle } from "@/shared/components/alert-bell-toggle";
import { NullableRollingNumber } from "@/shared/components/valuation-signals";

function ImpliedEpsCell({ exp, prefix }: { exp: ImpliedExpectations; prefix: string }) {
  return (
    <div className="min-w-0 sm:pl-4">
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
    <div className="min-w-0 sm:pr-4">
      <div className="font-sans text-xs text-ink-muted">
        {gap?.kind === "premium" ? "溢价 · 参考价高于中性目标" : "安全边际 · 参考价较目标的折让"}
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
    <div className="min-w-0 sm:px-4">
      <div className="flex items-center gap-1 font-sans text-xs text-ink-muted">
        <span>15% 年化安全买点</span>
        {thesisId && exp.hurdleEntry15 !== null && exp.hurdleEntry15 > 0 ? (
          <AlertBellToggle
            rule={{
              kind: "price_hurdle",
              thesisId,
              targetPrice: Number(exp.hurdleEntry15.toFixed(2)),
              direction: "below",
            }}
            aria-hidden="true"
          />
        ) : null}
      </div>
      <div
        className={`mt-1 truncate text-lg font-medium ${exp.isBelowHurdle15 ? "text-status-pass" : "text-ink-primary"}`}
      >
        <NullableRollingNumber
          value={exp.hurdleEntry15}
          reason={MISSING_MARGIN_REASON}
          prefix={prefix}
          decimals={1}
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
    <div className="mt-6 grid grid-cols-2 gap-4 border-t border-hairline pt-5 font-mono tabular-nums sm:grid-cols-4 sm:gap-0 sm:divide-x sm:divide-hairline">
      <MarginCell exp={exp} />
      <Hurdle15Cell exp={exp} thesisId={thesisId} prefix={prefix} />
      <div className="min-w-0 sm:px-4">
        <div className="font-sans text-xs text-ink-muted">20% 年化安全买点</div>
        <div className="mt-1 truncate text-lg font-medium text-ink-secondary">
          <NullableRollingNumber
            value={exp.hurdleEntry20}
            reason={MISSING_MARGIN_REASON}
            prefix={prefix}
            decimals={1}
          />
        </div>
      </div>
      <ImpliedEpsCell exp={exp} prefix={prefix} />
    </div>
  );
}
