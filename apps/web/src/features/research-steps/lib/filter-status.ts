import type { BusinessFilter, ThesisStatus } from "@kanon/core";

export function describeFilterStatus(status: ThesisStatus, filter: BusinessFilter) {
  const verdicts = Object.values(filter);
  if (status === "archived_veto") return { statusText: "已归档", statusTone: "fail" } as const;
  if (verdicts.includes("veto")) return { statusText: "存在排除项", statusTone: "warn" } as const;
  if (verdicts.includes("pass")) return { statusText: "通过初筛", statusTone: "pass" } as const;
  return { statusText: "待评估", statusTone: "default" } as const;
}
