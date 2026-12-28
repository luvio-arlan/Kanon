import { AgentStaves, buttonVariants, Card } from "@kanon/ui";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "服务授权", robots: { index: false } };

const COPY = {
  ok: {
    title: "授权完成",
    detail: "Agent 可以使用这个服务了。关闭本页，回到原来的窗口继续。",
  },
  failed: {
    title: "授权没有完成",
    detail: "登录被取消，或链接已过期。回到设置里的“MCP 服务”，重新登录一次。",
  },
} as const;

export default async function ConnectedPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { status } = await props.searchParams;
  const copy = status === "ok" ? COPY.ok : COPY.failed;
  return (
    <main className="kanon-workbench flex min-h-dvh items-center justify-center bg-canvas px-5 py-12">
      <Card className="kanon-hero-wash w-full max-w-md space-y-6 p-8 shadow-overlay">
        <AgentStaves size={32} />
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">{copy.title}</h1>
          <p className="text-sm text-ink-secondary">{copy.detail}</p>
        </div>
        <Link href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
          在本页打开工作台
        </Link>
      </Card>
    </main>
  );
}
