import {
  type GlossaryTerm,
  RESEARCH_STEP_META,
  resolveThesisCurrency,
  type ThesisDetail,
  type ThesisSummary,
} from "@kanon/core";
import type { CommandActionGroup, CommandActionItem } from "@kanon/ui";
import { formatTargetPrice } from "@kanon/ui";
import {
  IconArrowLeft,
  IconFileText,
  IconFlame,
  IconFocus2,
  IconListCheck,
  IconMoon,
  IconPresentation,
  IconSettings,
  IconSparkles,
  IconSun,
} from "@tabler/icons-react";
import { buildFrictionNoteCommandItem } from "@/features/feedback";
import { buildGlossaryGroup } from "@/features/glossary";
import { CompanyMark } from "@/shared/components/company/company-mark";
import type { StepId } from "../components/canvas-chrome";

const STEP_HINTS: Record<StepId, string> = {
  1: "初筛",
  2: "阈值",
  3: "财报",
  4: "估值",
  5: "复盘",
};

const STEP_COMMANDS: ReadonlyArray<{ id: StepId; label: string; hint: string }> =
  RESEARCH_STEP_META.map((m) => ({
    id: m.step,
    label: `${m.code} · ${m.title}`,
    hint: STEP_HINTS[m.step],
  }));

export interface CanvasCommandParams {
  currentThesis: ThesisDetail;
  allTheses: readonly ThesisSummary[];
  glossary: readonly GlossaryTerm[];
  theme: "light" | "dark";
  onSelectStep: (step: StepId) => void;
  onSwitchThesis: (thesisId: string) => void;
  onOpenPresent: () => void;
  onGoHome: () => void;
  onOpenAgent: () => void;
  onRunRedTeam: () => void;
  onRunDigest: () => void;
  onRunMemo: () => void;
  onOpenSettings: () => void;
  onToggleFocus: () => void;
  onToggleTheme: () => void;
}

function buildCopilotActions(p: CanvasCommandParams): CommandActionItem[] {
  return [
    {
      id: "open-agent",
      label: "打开投研 Agent",
      description: "深度审计",
      shortcut: "⌘J",
      icon: <IconSparkles size={16} stroke={1.5} />,
      onSelect: p.onOpenAgent,
    },
    {
      id: "run-red-team",
      label: "启动空头反向质询",
      description: "Step 02",
      icon: <IconFlame size={16} stroke={1.5} />,
      onSelect: p.onRunRedTeam,
    },
    {
      id: "run-digest",
      label: "提炼电话会要点",
      description: "Step 03",
      icon: <IconSparkles size={16} stroke={1.5} />,
      onSelect: p.onRunDigest,
    },
    {
      id: "run-memo",
      label: "生成一页纸备忘录",
      description: "Step 05",
      icon: <IconFileText size={16} stroke={1.5} />,
      onSelect: p.onRunMemo,
    },
  ];
}

function buildWorkspaceActions(p: CanvasCommandParams): CommandActionItem[] {
  const themeIcon =
    p.theme === "dark" ? <IconSun size={16} stroke={1.5} /> : <IconMoon size={16} stroke={1.5} />;
  return [
    {
      id: "open-present",
      label: "投委会全屏演示",
      description: "6 页汇报视图",
      icon: <IconPresentation size={16} stroke={1.5} />,
      onSelect: p.onOpenPresent,
    },
    {
      id: "toggle-focus",
      label: "切换专注阅读模式",
      shortcut: "F",
      icon: <IconFocus2 size={16} stroke={1.5} />,
      onSelect: p.onToggleFocus,
    },
    {
      id: "open-settings",
      label: "工作台设置与归档",
      icon: <IconSettings size={16} stroke={1.5} />,
      onSelect: p.onOpenSettings,
    },
    {
      id: "toggle-theme",
      label: p.theme === "dark" ? "切换至浅色" : "切换至深色",
      icon: themeIcon,
      onSelect: p.onToggleTheme,
    },
    {
      id: "go-home",
      label: "返回研究工作台",
      icon: <IconArrowLeft size={16} stroke={1.5} />,
      onSelect: p.onGoHome,
    },
    buildFrictionNoteCommandItem(),
  ];
}

export function buildCanvasCommandGroups(p: CanvasCommandParams): CommandActionGroup[] {
  const siblings = p.allTheses.filter((item) => item.id !== p.currentThesis.id);
  const groups: CommandActionGroup[] = [
    {
      heading: `${p.currentThesis.companyName} · 步骤跳转`,
      items: STEP_COMMANDS.map((step) => ({
        id: `step-${step.id}`,
        label: step.label,
        description: step.hint,
        shortcut: String(step.id),
        icon: <IconListCheck size={16} stroke={1.5} />,
        onSelect: () => p.onSelectStep(step.id),
      })),
    },
    { heading: "研究与视图", items: [...buildCopilotActions(p), ...buildWorkspaceActions(p)] },
  ];

  if (siblings.length > 0) {
    groups.push({
      heading: "切换研究标的",
      items: siblings.map((item) => ({
        id: `switch-${item.id}`,
        label: item.companyName,
        description: `中性目标 ${formatTargetPrice(item.baseTargetPrice, resolveThesisCurrency({ ticker: item.ticker }))}`,
        shortcut: item.ticker,
        keywords: [item.ticker, item.companyName, item.sectorTag],
        icon: <CompanyMark ticker={item.ticker} size={20} />,
        onSelect: () => p.onSwitchThesis(item.id),
      })),
    });
  }

  groups.push(buildGlossaryGroup(p.glossary));
  return groups;
}
