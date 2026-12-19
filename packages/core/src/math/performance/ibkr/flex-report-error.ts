export class FlexReportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FlexReportError";
  }
}

export const FLEX_REPORT_UNREADABLE_MESSAGE =
  "IBKR Flex 报告无法解析，请确认导出的是 Flex XML 或 CSV。";
