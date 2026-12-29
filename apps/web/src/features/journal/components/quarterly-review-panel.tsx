"use client";

import {
  type CreateQuarterlyReviewInput,
  type QuarterlyReview,
  resolveThesisCurrency,
  type ThesisDetail,
  UNSET_SCENARIOS_LABEL,
} from "@kanon/core";
import {
  Badge,
  Button,
  Card,
  formatMoney,
  formatTargetPrice,
  KANON_TRANSITION_FAST,
} from "@kanon/ui";
import { IconChevronUp, IconPlus } from "@tabler/icons-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { QuarterlyReviewComposer, VERDICT_META } from "./quarterly-review-composer";

export interface QuarterlyReviewPanelProps {
  thesis: ThesisDetail;
  reviews: readonly QuarterlyReview[];
  submitting: boolean;
  onSubmitReview: (input: CreateQuarterlyReviewInput) => Promise<boolean>;
}

function ReviewHistoryItem({ review, currency }: { review: QuarterlyReview; currency: string }) {
  return (
    <article className="-mx-6 space-y-3 px-6 py-4 transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/45">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="titanium">{review.quarterLabel}</Badge>
          <span className="font-figure text-ink-secondary tabular-nums">
            复盘现价 {formatMoney(review.priceAtReview, currency)} → 当期目标{" "}
            {review.baseTargetAtReview === null
              ? UNSET_SCENARIOS_LABEL
              : formatTargetPrice(review.baseTargetAtReview, currency)}
          </span>
        </div>
        <time className="font-figure text-ink-muted tabular-nums">
          {review.createdAt.slice(0, 16).replace("T", " ")}
        </time>
      </div>
      <p className="text-sm leading-relaxed text-ink-primary">{review.summary}</p>
      <div className="space-y-1.5 rounded-panel border border-hairline bg-canvas/45 px-3.5 py-3">
        {review.hypothesisVerdicts.map((v) => (
          <div key={v.hypothesisId} className="flex flex-wrap items-baseline gap-2 text-xs">
            <Badge variant={VERDICT_META[v.verdict].badge}>{VERDICT_META[v.verdict].label}</Badge>
            <span className="font-medium text-ink-primary">{v.title}：</span>
            <span className="text-ink-secondary">{v.evidence}</span>
          </div>
        ))}
      </div>
    </article>
  );
}

function ReviewHistory(p: {
  thesis: ThesisDetail;
  reviews: readonly QuarterlyReview[];
  composerOpen: boolean;
}) {
  const currency = resolveThesisCurrency({ ticker: p.thesis.ticker });
  if (p.reviews.length > 0) {
    return (
      <Card className="px-6 py-4">
        <div className="divide-y divide-hairline">
          {p.reviews.map((r) => (
            <ReviewHistoryItem key={r.id} review={r} currency={currency} />
          ))}
        </div>
      </Card>
    );
  }
  if (p.composerOpen) return null;
  return (
    <Card className="p-8 text-center">
      <p className="text-sm text-ink-secondary">
        暂无季度复盘记录。点击右上角「记录季度复盘」追踪跨季度基本面演进。
      </p>
    </Card>
  );
}

export function QuarterlyReviewPanel(props: QuarterlyReviewPanelProps) {
  const [composerOpen, setComposerOpen] = useState(props.reviews.length === 0);
  const reduced = useReducedMotion();
  const ToggleIcon = composerOpen ? IconChevronUp : IconPlus;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-end">
        <Button variant="primary" size="sm" onClick={() => setComposerOpen((v) => !v)}>
          <ToggleIcon size={14} stroke={1.5} />
          <span>{composerOpen ? "收起复盘单" : "记录季度复盘"}</span>
        </Button>
      </div>
      <AnimatePresence initial={false}>
        {composerOpen ? (
          <motion.div
            key="review-composer"
            initial={reduced ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -6 }}
            transition={KANON_TRANSITION_FAST}
          >
            <QuarterlyReviewComposer
              thesis={props.thesis}
              submitting={props.submitting}
              canCollapse={props.reviews.length > 0}
              onClose={() => setComposerOpen(false)}
              onSubmit={props.onSubmitReview}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
      <ReviewHistory thesis={props.thesis} reviews={props.reviews} composerOpen={composerOpen} />
    </div>
  );
}
