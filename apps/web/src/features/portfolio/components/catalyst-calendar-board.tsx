"use client";

import {
  type CatalystCategory,
  type CatalystDirection,
  type CatalystStatus,
  compareCatalystsForCalendar,
  evaluatePortfolioReviewRadar,
  shortCompanyName,
  type ThesisCatalyst,
  type ThesisDetail,
} from "@kanon/core";
import {
  Badge,
  buttonVariants,
  Card,
  cn,
  KANON_LENS_VARIANTS,
  KANON_ROW_ITEM,
  KANON_ROW_STAGGER,
  SegmentedTabs,
} from "@kanon/ui";
import { IconArrowUpRight, IconCalendarEvent } from "@tabler/icons-react";
import { motion } from "framer-motion";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CompanyMark } from "@/shared/components/company/company-mark";
import { ReviewRadarCard } from "./review-radar-card";

type CatalystFilter = "all" | "upcoming" | "high" | "resolved";

interface FlatCatalystItem {
  thesis: ThesisDetail;
  catalyst: ThesisCatalyst;
}

const CATEGORY_LABEL: Record<CatalystCategory, string> = {
  earnings: "财报节点",
  product: "产品周期",
  capital: "资本配置",
  regulatory: "政策监管",
  macro: "宏观行业",
};

const DIRECTION_STYLE: Record<CatalystDirection, { label: string; tone: string }> = {
  bullish: { label: "偏多催化", tone: "text-status-pass" },
  bearish: { label: "风险考验", tone: "text-status-fail" },
  binary: { label: "双向拐点", tone: "text-ink-secondary" },
};

const SETTLED_STATUS: Partial<
  Record<CatalystStatus, { label: string; variant: "pass" | "default" }>
> = {
  realized: { label: "已兑现", variant: "pass" },
  missed: { label: "未兑现", variant: "default" },
};

function CatalystMeta({ catalyst }: { catalyst: ThesisCatalyst }) {
  const direction = catalyst.direction ? DIRECTION_STYLE[catalyst.direction] : null;
  return (
    <p className="text-xs text-ink-muted">
      {CATEGORY_LABEL[catalyst.category]} ·{" "}
      <span className={direction?.tone}>{direction?.label ?? "方向待判定"}</span>
    </p>
  );
}

function CatalystRow({ item }: { item: FlatCatalystItem }) {
  const { thesis, catalyst } = item;
  const settled = SETTLED_STATUS[catalyst.status];
  return (
    <motion.div
      variants={KANON_ROW_ITEM}
      className="grid grid-cols-[36px_minmax(0,1fr)_auto] items-start gap-x-4 px-5 py-4.5 transition-colors hover:bg-muted/35 @3xl:grid-cols-[104px_36px_minmax(0,1fr)_auto]"
    >
      <span className="hidden pt-0.5 font-figure text-xs font-medium text-ink-secondary tabular-nums @3xl:block">
        {catalyst.dateLabel || "待定日期"}
      </span>
      <CompanyMark ticker={thesis.ticker} size={36} />
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <h3 className="text-sm font-semibold text-ink-primary">{catalyst.title}</h3>
          {catalyst.impact === "high" ? <Badge variant="titanium">高影响</Badge> : null}
          {settled ? <Badge variant={settled.variant}>{settled.label}</Badge> : null}
        </div>
        <p className="font-figure text-xs text-ink-muted tabular-nums @3xl:hidden">
          {catalyst.dateLabel || "待定日期"}
        </p>
        <CatalystMeta catalyst={catalyst} />
        <p className="text-xs leading-relaxed text-ink-secondary">
          验证口径：{catalyst.verificationMetric}
        </p>
        {catalyst.note ? (
          <p className="text-xs leading-relaxed text-ink-muted">{catalyst.note}</p>
        ) : null}
      </div>
      <Link
        href={`/thesis/${thesis.id}?step=2`}
        className={cn(buttonVariants({ variant: "outline", size: "xs" }), "group/cta")}
      >
        <span>{shortCompanyName(thesis.companyName)}</span>
        <IconArrowUpRight
          size={13}
          stroke={1.5}
          className="transition-transform duration-150 group-hover/cta:-translate-y-0.5 group-hover/cta:translate-x-0.5"
        />
      </Link>
    </motion.div>
  );
}

function flattenCatalysts(theses: readonly ThesisDetail[]): FlatCatalystItem[] {
  const items: FlatCatalystItem[] = [];
  for (const thesis of theses) {
    if (thesis.status !== "active") continue;
    for (const catalyst of thesis.catalysts) items.push({ thesis, catalyst });
  }
  return items.sort((a, b) => compareCatalystsForCalendar(a.catalyst, b.catalyst));
}

function filterCatalysts(items: readonly FlatCatalystItem[], filter: CatalystFilter) {
  if (filter === "upcoming") return items.filter((i) => i.catalyst.status === "upcoming");
  if (filter === "high") return items.filter((i) => i.catalyst.impact === "high");
  if (filter === "resolved") return items.filter((i) => i.catalyst.status !== "upcoming");
  return items;
}

function CatalystListBody({
  filter,
  visible,
}: {
  filter: CatalystFilter;
  visible: readonly FlatCatalystItem[];
}) {
  if (visible.length === 0) {
    return (
      <motion.div
        key={`empty-${filter}`}
        variants={KANON_LENS_VARIANTS}
        initial="enter"
        animate="center"
        className="px-6 py-12 text-center text-sm text-ink-muted"
      >
        当前筛选条件下暂无催化剂记录，可在单标的 Step 2 增补财报与产品周期事件。
      </motion.div>
    );
  }
  return (
    <motion.div
      key={`list-${filter}`}
      variants={KANON_ROW_STAGGER}
      initial="hidden"
      animate="visible"
      className="divide-y divide-hairline"
    >
      {visible.map((item) => (
        <CatalystRow key={`${item.thesis.id}-${item.catalyst.id}`} item={item} />
      ))}
    </motion.div>
  );
}

export function CatalystCalendarBoard({ theses }: { theses: readonly ThesisDetail[] }) {
  const [filter, setFilter] = useState<CatalystFilter>("upcoming");
  const radar = useMemo(() => evaluatePortfolioReviewRadar(theses), [theses]);
  const allItems = useMemo(() => flattenCatalysts(theses), [theses]);
  const visible = useMemo(() => filterCatalysts(allItems, filter), [allItems, filter]);
  const upcomingCount = allItems.filter((i) => i.catalyst.status === "upcoming").length;

  return (
    <div className="space-y-4">
      <ReviewRadarCard report={radar} />
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-5 py-4">
          <div className="flex items-center gap-2">
            <IconCalendarEvent size={17} stroke={1.5} className="text-ink-muted" />
            <span className="text-sm font-semibold text-ink-primary">全仓催化剂时间轴</span>
          </div>
          <SegmentedTabs
            ariaLabel="催化剂筛选"
            selectionOnly
            layoutId="catalyst-board-filter"
            value={filter}
            onChange={setFilter}
            items={[
              { id: "upcoming", label: "待验证", count: upcomingCount },
              { id: "high", label: "高影响" },
              { id: "all", label: "全部", count: allItems.length },
              { id: "resolved", label: "已归档" },
            ]}
          />
        </div>
        <CatalystListBody filter={filter} visible={visible} />
      </Card>
    </div>
  );
}
