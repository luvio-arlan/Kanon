"use client";

import type { PublicUser } from "@kanon/core";
import dynamic from "next/dynamic";
import { useCallback } from "react";
import type { SettingsTabId } from "@/features/ai-settings";
import { FrictionNoteHost } from "@/features/feedback";
import { useCommandShortcut, useHasOpened } from "@/shared/hooks/use-has-opened";
import { readByokConfig } from "@/shared/lib/client-provider-storage";
import { withCommandUsage } from "@/shared/lib/usage-tracker";
import { withOverlayCommandItems } from "../../data/command-actions";
import type { useCockpitState } from "../../lib/cockpit-state";
import type { LiveMarketQuotesState } from "../../lib/use-live-market-quotes";
import type { usePortfolioOverlayState } from "../../lib/use-portfolio-overlays";

const CommandMenu = dynamic(() => import("@kanon/ui/command-menu").then((m) => m.CommandMenu), {
  ssr: false,
});

const AiSettingsModal = dynamic(
  () => import("@/features/ai-settings").then((m) => m.AiSettingsModal),
  { ssr: false },
);
const CompareThesesSheet = dynamic(
  () => import("@/features/portfolio/public-sheets").then((m) => m.CompareThesesSheet),
  { ssr: false },
);
const ImportArchiveModal = dynamic(
  () => import("@/features/portfolio/public-sheets").then((m) => m.ImportArchiveModal),
  { ssr: false },
);
const PortfolioCalibrationSheet = dynamic(
  () => import("@/features/portfolio/public-sheets").then((m) => m.PortfolioCalibrationSheet),
  { ssr: false },
);
const PortfolioStressSheet = dynamic(
  () => import("@/features/portfolio/public-sheets").then((m) => m.PortfolioStressSheet),
  { ssr: false },
);
const NewThesisModal = dynamic(
  () => import("../new-thesis/new-thesis-modal").then((m) => m.NewThesisModal),
  {
    ssr: false,
  },
);
const ThesisPreviewSheet = dynamic(
  () => import("../thesis-preview-sheet").then((m) => m.ThesisPreviewSheet),
  { ssr: false },
);

function PortfolioModals({
  ui,
  ext,
}: {
  ui: ReturnType<typeof useCockpitState>;
  ext: ReturnType<typeof usePortfolioOverlayState>;
}) {
  const compareMounted = useHasOpened(ext.compareOpen);
  const importMounted = useHasOpened(ext.importOpen);
  const stressMounted = useHasOpened(ext.stressOpen);
  const calibrationMounted = useHasOpened(ext.calibrationOpen);
  return (
    <>
      {compareMounted ? (
        <CompareThesesSheet
          open={ext.compareOpen}
          theses={ext.compareTheses}
          onOpenChange={ext.setCompareOpen}
          onClearSelection={ext.clearCompare}
        />
      ) : null}
      {importMounted ? (
        <ImportArchiveModal
          open={ext.importOpen}
          onOpenChange={ext.setImportOpen}
          onImported={ext.onImported}
        />
      ) : null}
      {stressMounted ? (
        <PortfolioStressSheet
          open={ext.stressOpen}
          theses={ui.theses}
          onOpenChange={ext.setStressOpen}
          onInspectThesis={ui.setPreviewThesis}
        />
      ) : null}
      {calibrationMounted ? (
        <PortfolioCalibrationSheet
          open={ext.calibrationOpen}
          onOpenChange={ext.setCalibrationOpen}
        />
      ) : null}
    </>
  );
}

function CoreWorkspaceModals(p: {
  ui: ReturnType<typeof useCockpitState>;
  ext: ReturnType<typeof usePortfolioOverlayState>;
  market: LiveMarketQuotesState;
  currentUser: PublicUser;
  settingsTab?: SettingsTabId;
}) {
  const { ui, ext, market } = p;
  const previewMounted = useHasOpened(ui.previewThesis !== null);
  const createMounted = useHasOpened(ui.modals.create);
  const aiMounted = useHasOpened(ui.modals.ai);
  const onAiChanged = () => {
    ui.setHasByok(Boolean(readByokConfig()));
    void market.refresh(true);
  };
  return (
    <>
      {previewMounted ? (
        <ThesisPreviewSheet
          thesis={ui.previewThesis}
          liveQuote={ui.previewThesis ? market.quotes[ui.previewThesis.ticker] : undefined}
          onClose={() => ui.setPreviewThesis(null)}
          onUpdated={ui.replaceThesis}
        />
      ) : null}
      {createMounted ? (
        <NewThesisModal
          open={ui.modals.create}
          onOpenChange={(o) => ui.setModal("create", o)}
          onCreated={ext.onCreated}
          tracked={ui.theses}
        />
      ) : null}
      {aiMounted ? (
        <AiSettingsModal
          open={ui.modals.ai}
          initialTab={p.settingsTab}
          currentUser={p.currentUser}
          onOpenChange={(o) => ui.setModal("ai", o)}
          onChanged={onAiChanged}
          refreshingPrices={ext.refreshingPrices}
          onRefreshPrices={() => void ext.refreshPrices()}
          onOpenImport={() => ext.setImportOpen(true)}
        />
      ) : null}
    </>
  );
}

export function CockpitOverlays(props: {
  ui: ReturnType<typeof useCockpitState>;
  ext: ReturnType<typeof usePortfolioOverlayState>;
  market: LiveMarketQuotesState;
  currentUser: PublicUser;
  settingsTab?: SettingsTabId;
}) {
  const { setModal } = props.ui;
  const onCmdOpenChange = useCallback((o: boolean) => setModal("cmd", o), [setModal]);
  useCommandShortcut(props.ui.modals.cmd, onCmdOpenChange);
  const cmdMounted = useHasOpened(props.ui.modals.cmd);
  const groups = withOverlayCommandItems(props.ui.commandGroups, {
    onOpenStressTest: () => props.ext.setStressOpen(true),
    onOpenCalibration: () => props.ext.setCalibrationOpen(true),
  });
  return (
    <>
      {cmdMounted ? (
        <CommandMenu
          open={props.ui.modals.cmd}
          onOpenChange={onCmdOpenChange}
          groups={withCommandUsage(groups)}
          emptyAction={{ label: "新建研究档案", onSelect: () => setModal("create", true) }}
        />
      ) : null}
      <CoreWorkspaceModals {...props} />
      <PortfolioModals ui={props.ui} ext={props.ext} />
      <FrictionNoteHost />
    </>
  );
}
