import { DIAGNOSIS_TOOLS } from "./diagnosis-tool";
import { EVIDENCE_TOOLS } from "./evidence-tools";
import { MEMORY_TOOLS } from "./memory-tools";
import { MODEL_TOOLS } from "./model-tools";
import { PIPELINE_TOOLS } from "./pipeline-tools";
import type { ResearchTool } from "./research-tool";

export const RESEARCH_TOOL_CATALOG: readonly ResearchTool[] = [
  ...PIPELINE_TOOLS,
  ...MEMORY_TOOLS,
  ...DIAGNOSIS_TOOLS,
  ...MODEL_TOOLS,
  ...EVIDENCE_TOOLS,
];

export const PIPELINE_TOOL_SEQUENCE: readonly ResearchTool[] = RESEARCH_TOOL_CATALOG.filter(
  (t) => t.pipeline,
);

export const INVESTIGATION_TOOLS: readonly ResearchTool[] = RESEARCH_TOOL_CATALOG.filter(
  (t) => !t.pipeline,
);
