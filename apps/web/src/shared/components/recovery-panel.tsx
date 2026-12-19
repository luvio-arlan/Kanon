"use client";

import { Button, buttonVariants, Card, KanonMark } from "@kanon/ui";
import { IconRefresh } from "@tabler/icons-react";
import Link from "next/link";
import { useEffect, useState } from "react";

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
          {error.digest ? <DigestButton digest={error.digest} /> : null}
        </div>
        <h1 className="text-lg font-semibold tracking-tight text-ink-primary">
          {SCOPE_TITLE[scope]}
        </h1>
        <p className="text-xs leading-relaxed text-ink-secondary">
          页面未能完成渲染。请检查网络后重试。
          {error.digest ? "若问题持续，请在反馈中附上错误编号。" : ""}
        </p>
        <div className="flex items-center justify-end gap-2.5 border-t border-hairline pt-4">
          {scope !== "global" ? (
            <Link href="/" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              返回驾驶舱
            </Link>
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
function DigestButton({ digest }: { digest: string }) {
  const [label, setLabel] = useState("复制错误编号");
  async function copy() {
    try {
      await navigator.clipboard.writeText(digest);
      setLabel("已复制");
    } catch {
      setLabel("请手动复制");
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      className="max-w-48 cursor-pointer break-all text-xs text-ink-muted"
    >
      <span aria-live="polite">{label}</span> · {digest}
    </button>
  );
}
