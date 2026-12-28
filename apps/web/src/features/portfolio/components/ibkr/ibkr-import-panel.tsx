"use client";

import { cn, Textarea } from "@kanon/ui";
import { toast } from "sonner";
import type { LedgerAccountSummary } from "../../lib/portfolio-w2-api";
import { IbkrAccountBar, IbkrCommitControls } from "./ibkr-import-controls";
import { IbkrCommitSummary, IbkrPreviewSummary, IbkrReverseSection } from "./ibkr-import-results";
import { useIbkrAccounts, useIbkrWorkflow } from "./use-ibkr-import";

const MAX_IBKR_FILE_BYTES = 2_000_000;

export interface IbkrImportPanelProps {
  open: boolean;
}

function IbkrResultsBlock({
  wf,
  baseCurrency,
}: {
  wf: ReturnType<typeof useIbkrWorkflow>;
  baseCurrency: string;
}) {
  return (
    <>
      {wf.preview ? <IbkrPreviewSummary preview={wf.preview} /> : null}
      {wf.commit ? <IbkrCommitSummary commit={wf.commit} baseCurrency={baseCurrency} /> : null}
      <IbkrReverseSection
        batchId={wf.batchId}
        reversing={wf.reversing}
        disabled={!wf.batchId.trim()}
        reversed={wf.reversed}
        baseCurrency={baseCurrency}
        onBatchIdChange={wf.setBatchId}
        onReverse={() => void wf.runReverse()}
      />
    </>
  );
}

function readIbkrFile(file: File | undefined, onText: (text: string) => void) {
  if (!file) return;
  if (file.size > MAX_IBKR_FILE_BYTES) {
    toast.error("文件大小超过 2 MB 上限，请拆分后导入");
    return;
  }
  void file
    .text()
    .then(onText)
    .catch(() => {
      toast.error("读取文件失败，请重试或直接粘贴内容");
    });
}

function IbkrImportWorkspace({
  accounts,
  active,
  onSelectAccount,
  updateCash,
}: {
  accounts: readonly LedgerAccountSummary[];
  active: LedgerAccountSummary;
  onSelectAccount: (id: string) => void;
  updateCash: (id: string, cashBalance: number) => void;
}) {
  const wf = useIbkrWorkflow(active, updateCash);
  return (
    <div className="space-y-5">
      <IbkrAccountBar
        accounts={accounts}
        active={active}
        onSelect={onSelectAccount}
        onFileSelected={(file) => readIbkrFile(file, wf.setPayload)}
      />
      <Textarea
        aria-label="IBKR Flex Query 成交明细原文"
        value={wf.payload}
        onChange={(e) => wf.setPayload(e.target.value)}
        placeholder="粘贴 IBKR Flex Query XML 或 CSV 成交明细…"
        className={cn("min-h-[132px] text-xs", wf.payload && "font-mono")}
      />
      <IbkrCommitControls
        expectedCash={wf.expectedCash}
        baseCurrency={active.baseCurrency}
        noLeverage={wf.noLeverage}
        requireReconciled={wf.requireReconciled}
        busy={wf.busy}
        hasPayload={wf.payload.trim().length > 0}
        onExpectedCash={wf.setExpectedCash}
        onNoLeverage={wf.setNoLeverage}
        onRequireReconciled={wf.setRequireReconciled}
        onPreview={() => void wf.runPreview()}
        onCommit={() => void wf.runCommit()}
      />
      <IbkrResultsBlock wf={wf} baseCurrency={active.baseCurrency} />
    </div>
  );
}

export function IbkrImportPanel({ open }: IbkrImportPanelProps) {
  const { accounts, loaded, loadError, accountId, setAccountId, updateCash, retry } =
    useIbkrAccounts(open);
  const active = accounts.find((a) => a.id === accountId) ?? null;

  if (!loaded) {
    return (
      <div className="border-y border-hairline py-4 text-xs text-ink-muted">正在加载账本账户…</div>
    );
  }
  if (loadError && accounts.length === 0) {
    return (
      <div className="flex items-center justify-between gap-2 border-y border-hairline py-4 text-xs text-ink-secondary">
        <span>账本账户加载失败。</span>
        <button
          type="button"
          onClick={retry}
          className="cursor-pointer font-medium text-ink-primary underline underline-offset-4"
        >
          重试
        </button>
      </div>
    );
  }
  if (!active) {
    return (
      <div className="border-y border-hairline py-4 text-xs text-ink-muted">
        暂无组合账本账户，请先在账本页面创建账户后再导入 IBKR Flex 成交明细。
      </div>
    );
  }
  return (
    <IbkrImportWorkspace
      key={active.id}
      accounts={accounts}
      active={active}
      onSelectAccount={setAccountId}
      updateCash={updateCash}
    />
  );
}
