"use client";

import { AgentThinking, Button } from "@kanon/ui";
import { IconRefresh } from "@tabler/icons-react";
import { useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";
import type { AskExchange } from "../../../lib/ask-history";
import { AskAnswer } from "../agent-ask-answer";

function PendingAnswer() {
  return (
    <div role="status" className="space-y-3">
      <AgentThinking variant="wave" label="检索原文并核对数字" />
      <div aria-hidden="true" className="space-y-2">
        <div className="kanon-shimmer h-3 w-full rounded-badge" />
        <div className="kanon-shimmer h-3 w-10/12 rounded-badge" />
        <div className="kanon-shimmer h-3 w-7/12 rounded-badge" />
      </div>
    </div>
  );
}

function ExchangeResult({ exchange, onRetry }: { exchange: AskExchange; onRetry: () => void }) {
  if (exchange.status === "asking") return <PendingAnswer />;
  if (exchange.response) {
    return (
      <div role="status">
        <AskAnswer answer={exchange.response} />
      </div>
    );
  }
  const failed = exchange.status === "failed";
  return (
    <div
      role={failed ? "alert" : "status"}
      className="flex items-center justify-between gap-3 text-sm"
    >
      <span className={failed ? "text-status-fail" : "text-ink-muted"}>
        {failed ? exchange.error : "已停止"}
      </span>
      <Button variant="ghost" size="xs" onClick={onRetry}>
        <IconRefresh size={13} stroke={1.5} />
        <span>再问一次</span>
      </Button>
    </div>
  );
}

export function AgentExchange(p: {
  exchange: AskExchange;
  latest: boolean;
  onRetry: (question: string) => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const { latest, exchange } = p;
  const reduce = useReducedMotion();
  const followed = useRef(false);
  useEffect(() => {
    const anchor = ref.current;
    const pane = anchor?.closest<HTMLElement>(".overflow-y-auto");
    if (!latest || !anchor || !pane) return;
    const offset = anchor.getBoundingClientRect().top - pane.getBoundingClientRect().top;
    const pending = exchange.status === "asking";
    if (!pending && followed.current && offset > pane.clientHeight) return;
    followed.current = true;
    pane.scrollTo({
      top: pane.scrollTop + offset - 20,
      behavior: reduce || pending ? "instant" : "smooth",
    });
  }, [latest, exchange.status, reduce]);
  return (
    <article ref={ref} className="kanon-rise scroll-mt-5 space-y-3">
      <h3 className="rounded-panel bg-muted px-3.5 py-2.5 text-sm font-medium leading-relaxed text-ink-primary">
        {exchange.question}
      </h3>
      <ExchangeResult exchange={exchange} onRetry={() => p.onRetry(exchange.question)} />
    </article>
  );
}
