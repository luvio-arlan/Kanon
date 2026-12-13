"use client";

import { useEffect } from "react";

export interface RecoveryProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export function RecoveryPanel({
  error,
  reset,
  scope,
}: { scope: "app" | "canvas" | "global" } & RecoveryProps) {
  useEffect(() => {
    void import("../lib/report-client-error")
      .then(({ reportClientError }) =>
        reportClientError(error, scope === "global" ? "unhandled" : "render"),
      )
      .catch(() => undefined);
  }, [error, scope]);
  const title = {
    app: "页面加载暂时中断",
    canvas: "研究画布渲染中断",
    global: "工作台服务暂时不可用",
  };
  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-5 py-12 text-ink-primary">
      <div className="w-full max-w-md space-y-5 rounded-card border border-hairline bg-surface p-7 shadow-elevated">
        <h1 className="text-lg font-semibold tracking-tight">{title[scope]}</h1>
        {error.digest ? (
          <div className="font-mono text-xs text-ink-muted">Ref · {error.digest}</div>
        ) : null}
        <div className="flex items-center justify-end gap-3 text-sm">
          {scope !== "global" ? (
            <a href="/" className="text-ink-secondary hover:text-ink-primary">
              返回驾驶舱
            </a>
          ) : null}
          <button
            type="button"
            onClick={reset}
            className="cursor-pointer rounded-control bg-ink-primary px-4 py-2 font-medium text-ink-inverse transition-opacity hover:opacity-90"
          >
            {scope === "canvas" ? "恢复画布" : "重新加载"}
          </button>
        </div>
      </div>
    </main>
  );
}
