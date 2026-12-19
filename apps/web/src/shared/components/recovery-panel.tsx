"use client";

import { Badge, Button, buttonVariants, Card, KanonMark } from "@kanon/ui";
import { IconRefresh } from "@tabler/icons-react";
import { useEffect } from "react";

export interface RecoveryProps {
  error: Error & { digest?: string };
  reset: () => void;
}

const SCOPE_TITLE: Record<"app" | "canvas" | "global", string> = {
  app: "页面加载暂时中断",
  canvas: "研究画布渲染中断",
  global: "工作台服务暂时不可用",
};

export function RecoveryPanel({
  error,
  reset,
  scope,
}: { scope: "app" | "canvas" | "global" } & RecoveryProps) {
  useEffect(() => {
    void import("../lib/report-client-error")
      .then(({ reportClientError }) =>
        reportClientError(error, scope === "global" ? "unhandled" : "render", scope),
      )
      .catch(() => undefined);
  }, [error, scope]);

  return (
    <main className="kanon-ambient-canvas flex min-h-dvh items-center justify-center bg-canvas px-5 py-12 text-ink-primary">
      <Card className="w-full max-w-md space-y-5 p-7 shadow-overlay">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-ink-primary">
            <KanonMark size={18} accent />
            <span className="text-xs font-semibold tracking-[0.22em]">KANON</span>
          </div>
          {error.digest ? <Badge variant="mono">Ref · {error.digest}</Badge> : null}
        </div>
        <h1 className="text-lg font-semibold tracking-tight text-ink-primary">
          {SCOPE_TITLE[scope]}
        </h1>
        <div className="flex items-center justify-end gap-2.5 border-t border-hairline pt-4">
          {scope !== "global" ? (
            <a href="/" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              返回驾驶舱
            </a>
          ) : null}
          <Button variant="primary" size="sm" onClick={reset}>
            <IconRefresh size={14} stroke={1.5} />
            <span>{scope === "canvas" ? "恢复画布" : "重新加载"}</span>
          </Button>
        </div>
      </Card>
    </main>
  );
}
