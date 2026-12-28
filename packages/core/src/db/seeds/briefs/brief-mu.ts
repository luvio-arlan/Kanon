import type { SampleBrief, SampleSource } from "./brief-types";

const ARCHIVE = "https://www.sec.gov/Archives/edgar/data/723125";

const TEN_Q: SampleSource = {
  label: "美光 10-Q，2026-12-18",
  url: `${ARCHIVE}/000072312526000044/mu-20261203.htm`,
};

export const SAMPLE_BRIEF_MU: SampleBrief = {
  points: [
    {
      value: "−9.1%",
      label: "上一轮低谷的毛利率",
      reading:
        "2023 财年每股亏损 5.34 美元，最近一季的毛利率是 86.7%。周期股在利润最高时市盈率最低，这个数字不能单独用。",
      source: {
        label: "美光 2023 财年 10-K，2023-10-06",
        url: `${ARCHIVE}/000072312523000054/mu-20230831.htm`,
      },
    },
    {
      value: "+250%",
      label: "DRAM 平均售价同比涨幅",
      reading: "同期出货量只多了两成出头。利润增长主要来自涨价，价格怎么上去，就可能怎么下来。",
      source: TEN_Q,
    },
    {
      value: "267 亿美元",
      label: "合同负债，主要是客户保证金",
      reading:
        "一个季度翻了一倍。协议照付不议，客户没买够最低数量，美光可以留下部分或全部保证金。这是和过去周期最不一样的地方。",
      source: TEN_Q,
    },
    {
      value: "2.5 倍",
      label: "单季资本开支，与去年同期相比",
      reading: "从 54 亿增到 132 亿美元。今天的投入，是两三年后的供给。",
      source: TEN_Q,
    },
  ],
  outlook: { periodLabel: "FY27 Q2", revenueB: 68, note: "公司指引，±15 亿美元" },
  chartNote: null,
  runRate: { revenueB: 254, operatingMarginPct: 83 },
  drivers: {
    taxRatePct: 14,
    dilutedSharesB: 1.146,
    bear: { revenueB: 120, operatingMarginPct: 39, story: "同行扩产，现货价格腰斩" },
    base: { revenueB: 200, operatingMarginPct: 63, story: "价格回落，长期协议托住一部分利润" },
    bull: { revenueB: 280, operatingMarginPct: 76, story: "供给一直偏紧，高毛利维持三年" },
  },
};
