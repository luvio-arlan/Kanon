export const USAGE_KINDS = ["view", "action"] as const;
export type UsageKind = (typeof USAGE_KINDS)[number];

export const USAGE_BATCH_MAX = 40;
export const USAGE_COUNT_MAX = 500;
export const USAGE_EXPORT_WINDOW_DAYS = 28;
