import type { CSSProperties } from "react";
import { cn } from "../../lib/cn";

export interface AgentStavesProps {
  size?: number;
  sounding?: boolean;
  tone?: "voices" | "inverse" | "current";
  className?: string;
}

const STAVES = [
  { id: "judgement", height: "46%", fill: "bg-voice-1", glow: "bg-voice-glow-1" },
  { id: "hypothesis", height: "78%", fill: "bg-voice-2", glow: "bg-voice-glow-2" },
  { id: "evidence", height: "100%", fill: "bg-voice-3", glow: "bg-voice-glow-3" },
  { id: "valuation", height: "68%", fill: "bg-voice-4", glow: "bg-voice-glow-4" },
  { id: "discipline", height: "36%", fill: "bg-voice-5", glow: "bg-voice-glow-5" },
] as const;

function resolveFill(
  stave: (typeof STAVES)[number],
  tone: NonNullable<AgentStavesProps["tone"]>,
): string {
  if (tone === "voices") return stave.fill;
  return tone === "inverse" ? stave.glow : "bg-current";
}

export function AgentStaves({
  size = 18,
  sounding = false,
  tone = "voices",
  className,
}: AgentStavesProps) {
  return (
    <span
      aria-hidden="true"
      data-sounding={sounding}
      style={{ width: size, height: size }}
      className={cn("kanon-staves shrink-0", className)}
    >
      {STAVES.map((stave, index) => (
        <span
          key={stave.id}
          className={resolveFill(stave, tone)}
          style={{ "--stave": index, height: stave.height } as CSSProperties}
        />
      ))}
    </span>
  );
}
