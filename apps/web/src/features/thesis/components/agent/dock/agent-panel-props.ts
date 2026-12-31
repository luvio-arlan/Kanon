import type {
  AgentBriefing,
  AgentPartialSynthesis,
  AgentTraceStep,
  BusinessFilter,
  SavedAgentRun,
  ThesisDiagnosis,
} from "@kanon/core";
import type { AskIcThread } from "../../../hooks/use-ask-ic-thread";
import type { ComposerOption } from "../../../lib/composer-options";
import type { StepId } from "../../step-rail";

export interface AgentPanelProps {
  ticker: string;
  companyName: string;
  currency: string;
  canWrite: boolean;
  businessFilter: BusinessFilter;
  livePrice?: number;
  diagnosis: ThesisDiagnosis;
  references: readonly ComposerOption[];
  ask: AskIcThread;
  running: boolean;
  runError: string | null;
  activeRunId: string | null;
  runsHistory: readonly SavedAgentRun[];
  traces: readonly AgentTraceStep[];
  partial: AgentPartialSynthesis | null;
  briefing: AgentBriefing | null;
  appliedIds: readonly string[];
  onRun: () => Promise<void>;
  onStop: () => void;
  onSelectRun: (runId: string) => void;
  onDeleteRun: (runId: string) => Promise<boolean>;
  onApplyProposals: (proposalIds: readonly string[]) => Promise<boolean>;
  onSelectStep: (step: StepId) => void;
}
