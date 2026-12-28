"use client";

import { Button, cn } from "@kanon/ui";
import { IconRefresh } from "@tabler/icons-react";
import { AgentAudit } from "./agent-audit";
import { AgentComposer } from "./agent-composer";
import { AgentExchange } from "./agent-exchange";
import type { AgentPanelProps } from "./agent-panel-props";
import { AgentSuggestions } from "./agent-suggestions";

function Conversation({ ask, diagnosis }: Pick<AgentPanelProps, "ask" | "diagnosis">) {
  if (ask.exchanges.length === 0) {
    return <AgentSuggestions diagnosis={diagnosis} draft={ask.draft} onStage={ask.onStage} />;
  }
  return (
    <section aria-label="对话" className="space-y-8">
      {ask.exchanges.map((exchange, index) => (
        <AgentExchange
          key={exchange.id}
          exchange={exchange}
          latest={index === ask.exchanges.length - 1}
          onRetry={(question) => void ask.onAsk(question)}
        />
      ))}
      {ask.asking ? null : (
        <Button variant="ghost" size="xs" onClick={ask.onReset}>
          <IconRefresh size={13} stroke={1.5} />
          <span>新话题</span>
        </Button>
      )}
    </section>
  );
}

function isOpening(p: AgentPanelProps): boolean {
  return !p.briefing && !p.running && p.ask.exchanges.length === 0;
}

export function AgentPanelBody(props: AgentPanelProps) {
  return (
    <div
      className={cn(
        "space-y-8",
        isOpening(props)
          ? "@5xl:mx-auto @5xl:max-w-[1040px]"
          : "@5xl:grid @5xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] @5xl:items-start @5xl:gap-12 @5xl:space-y-0",
      )}
    >
      <AgentAudit {...props} />
      <Conversation ask={props.ask} diagnosis={props.diagnosis} />
    </div>
  );
}

export function AgentPanelComposer(props: AgentPanelProps) {
  return (
    <AgentComposer
      ask={props.ask}
      references={props.references}
      onAudit={props.canWrite && !props.running ? () => void props.onRun() : undefined}
    />
  );
}
