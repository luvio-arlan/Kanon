import { cn, KANON_TRANSITION_FAST, Spinner } from "@kanon/ui";
import { IconCheck } from "@tabler/icons-react";
import { AnimatePresence, motion } from "framer-motion";
import type { AutoSaveStatus } from "@/shared/hooks/use-thesis-step-draft";
import {
  describeSaveFailure,
  SAVE_FAILURE_LABEL,
  type SaveFailure,
} from "@/shared/lib/network/save-failure";

function SyncStatusLabel({
  status,
  failure,
  onRetry,
}: {
  status: Exclude<AutoSaveStatus, "idle">;
  failure: SaveFailure | null;
  onRetry: () => void;
}) {
  if (status === "saving") {
    return (
      <span className="inline-flex items-center gap-1.5 text-ink-muted">
        <Spinner size="xs" decorative className="text-ink-muted" />
        <span>保存中</span>
      </span>
    );
  }
  if (status === "saved") {
    return (
      <span className="inline-flex items-center gap-1 text-ink-muted">
        <IconCheck size={12} stroke={1.5} className="text-status-pass" />
        <span>已保存</span>
      </span>
    );
  }
  const failureText = describeSaveFailure(failure);
  return (
    <button
      type="button"
      onClick={onRetry}
      aria-label={failureText ? `${failureText}，点击重试保存` : "保存失败，点击重试保存"}
      className="cursor-pointer rounded-badge px-1.5 py-0.5 font-medium text-accent-coral transition-colors duration-150 hover:bg-accent-coral-soft"
    >
      {failure ? `${SAVE_FAILURE_LABEL[failure.reason]} · 重试` : "重试保存"}
    </button>
  );
}

export function QuietSyncIndicator({
  status,
  failure,
  onRetry,
}: {
  status: AutoSaveStatus;
  failure: SaveFailure | null;
  onRetry: () => void;
}) {
  return (
    <span
      className={cn(
        "relative flex h-7 min-w-[72px] shrink-0 items-center justify-end pr-0.5",
        status === "idle" && "max-lg:hidden",
      )}
    >
      <AnimatePresence initial={false}>
        {status !== "idle" ? (
          <motion.span
            key={status}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={KANON_TRANSITION_FAST}
            className="absolute inset-0 flex items-center justify-end whitespace-nowrap text-xs"
          >
            <SyncStatusLabel status={status} failure={failure} onRetry={onRetry} />
          </motion.span>
        ) : null}
      </AnimatePresence>
    </span>
  );
}
