"use client";

import { type AccountPlanResponse, PLAN_IDS, PLANS, type PlanId } from "@kanon/core";
import { Badge, Button, cn, SettingsCard, SettingsRow, SettingsSectionLabel } from "@kanon/ui";
import { useCallback, useEffect, useState } from "react";
import { apiLoadAccountPlan } from "../../lib/plan-api";

type Meter = AccountPlanResponse["usage"]["accessTokens"];

function UsageMeter({ meter }: { meter: Meter }) {
  const share = meter.limit === 0 ? 1 : Math.min(1, meter.used / meter.limit);
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="h-1.5 w-28 overflow-hidden rounded-pill bg-muted">
        <span
          className={cn(
            "block h-full origin-left rounded-pill",
            share >= 1 ? "bg-status-warn" : "bg-ink-primary",
          )}
          style={{ width: `${share * 100}%` }}
        />
      </span>
      <span className="min-w-16 text-right font-figure text-sm text-ink-primary tabular-nums">
        {meter.used} / {meter.limit}
      </span>
    </div>
  );
}

function planOrigin(plan: AccountPlanResponse): string {
  const until = plan.endsAt ? `，到 ${plan.endsAt.slice(0, 10)}` : "";
  if (plan.via === "org") return `来自团队「${plan.orgName ?? "—"}」${until}`;
  return plan.via === "user" ? `开通在你的账号上${until}` : "所有账号默认使用";
}

function CurrentPlan({ plan }: { plan: AccountPlanResponse }) {
  const definition = PLANS[plan.plan];
  return (
    <section>
      <SettingsSectionLabel>当前方案</SettingsSectionLabel>
      <SettingsCard>
        <SettingsRow label={definition.name} description={planOrigin(plan)}>
          <Badge variant="pass">使用中</Badge>
        </SettingsRow>
        <SettingsRow
          label="今日平台模型调用"
          description={
            plan.hostedAiAvailable
              ? "自有密钥不占次数，每天 UTC 0 点重置"
              : "平台模型未启用，请在投研引擎中填写自有密钥"
          }
        >
          {plan.hostedAiAvailable ? (
            <UsageMeter meter={plan.usage.hostedAiToday} />
          ) : (
            <span className="font-figure text-sm text-ink-muted">—</span>
          )}
        </SettingsRow>
        <SettingsRow label="接入的 MCP 服务">
          <UsageMeter meter={plan.usage.mcpConnections} />
        </SettingsRow>
        <SettingsRow label="访问令牌">
          <UsageMeter meter={plan.usage.accessTokens} />
        </SettingsRow>
      </SettingsCard>
    </section>
  );
}

function PlanRow({ id, current }: { id: PlanId; current: boolean }) {
  const plan = PLANS[id];
  const cell = "px-4 py-3 text-right font-figure text-ink-primary tabular-nums";
  return (
    <tr
      aria-current={current ? "true" : undefined}
      className={cn("border-t border-hairline", current && "bg-muted/40")}
    >
      <th scope="row" className="px-4 py-3 font-medium text-ink-primary">
        {plan.name}
        <span className="block text-xs font-normal text-ink-muted">{plan.audience}</span>
      </th>
      <td className={cell}>{plan.hostedAiDailyCalls}</td>
      <td className={cell}>{plan.mcpConnections}</td>
      <td className={cell}>{plan.accessTokens}</td>
    </tr>
  );
}

function PlanComparison({ current }: { current: AccountPlanResponse["plan"] }) {
  return (
    <section>
      <SettingsSectionLabel>各方案的额度</SettingsSectionLabel>
      <div className="overflow-x-auto rounded-panel border border-hairline">
        <table className="w-full min-w-[440px] text-left text-sm">
          <thead className="bg-muted/40 text-xs text-ink-secondary">
            <tr>
              {["方案", "平台模型（次/天）", "MCP 服务", "访问令牌"].map((title, index) => (
                <th
                  key={title}
                  scope="col"
                  className={cn("px-4 py-2.5 font-medium", index > 0 && "text-right")}
                >
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PLAN_IDS.map((id) => (
              <PlanRow key={id} id={id} current={id === current} />
            ))}
          </tbody>
        </table>
      </div>
      <p className="px-3 pt-3 text-xs leading-relaxed text-ink-muted">
        研究、估值、诊断和导出在每个方案里都完整可用。产品内不收款，方案由管理员开通。
      </p>
    </section>
  );
}

export function PlanPane() {
  const [plan, setPlan] = useState<AccountPlanResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    const res = await apiLoadAccountPlan();
    if (res.ok) setPlan(res.data);
    else setError(res.error);
  }, []);
  useEffect(() => void load(), [load]);

  if (error) {
    return (
      <div className="flex items-center justify-between gap-2 px-3 text-xs text-ink-secondary">
        <span>{error}</span>
        <Button variant="outline" size="xs" onClick={() => void load()}>
          重试
        </Button>
      </div>
    );
  }
  if (!plan) return <div className="kanon-shimmer h-56 rounded-panel" aria-busy="true" />;
  return (
    <div className="space-y-8">
      <CurrentPlan plan={plan} />
      <PlanComparison current={plan.plan} />
    </div>
  );
}
