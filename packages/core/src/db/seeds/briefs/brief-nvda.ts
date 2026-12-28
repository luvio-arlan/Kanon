import type { SampleBrief, SampleSource } from "./brief-types";

const ARCHIVE = "https://www.sec.gov/Archives/edgar/data";

const CFO_COMMENTARY: SampleSource = {
  label: "英伟达 CFO 说明，2026-11-17",
  url: `${ARCHIVE}/1045810/000104581026000088/q3fy27cfocommentary.htm`,
};

export const SAMPLE_BRIEF_NVDA: SampleBrief = {
  points: [
    {
      value: "+4%",
      label: "下季指引折算到每周的环比增速",
      reading:
        "公司指引下季营收 1300 亿美元，看上去环比多 12%。但那一季有 14 周，摊到每周只多 4%。",
      source: CFO_COMMENTARY,
    },
    {
      value: "3.3 年",
      label: "供应承诺相当于多久的营业成本",
      reading:
        "对供应商的承诺一个季度从 2790 亿升到 3900 亿美元，主要是多年期存储采购。需求一旦放缓，先承压的是库存。",
      source: CFO_COMMENTARY,
    },
    {
      value: "1180 亿美元",
      label: "为客户与合作方担保的上限",
      reading:
        "其中 1050 亿支持一处租给 OpenAI 的园区，随楼宇投用逐步生效。截至 10 月 25 日还没有付过一笔。",
      source: {
        label: "英伟达 10-Q，2026-12-09",
        url: `${ARCHIVE}/1045810/000104581026000101/nvda-20261025.htm`,
      },
    },
    {
      value: "71–72%",
      label: "下季毛利率指引",
      reading:
        "这一季是 74.8%。同一时期，美光的毛利率从 56% 升到 87%，算力链上的利润正在往存储移动。",
      source: {
        label: "美光 10-Q，2026-12-18",
        url: `${ARCHIVE}/723125/000072312526000044/mu-20261203.htm`,
      },
    },
  ],
  outlook: { periodLabel: "FY27 Q4", revenueB: 130, note: "公司指引，±3%，含 14 周" },
  chartNote: "FY26 Q1 毛利率偏低，是因为 H20 芯片受出口限制，当季计提了 45 亿美元。",
  runRate: { revenueB: 463, operatingMarginPct: 67 },
  drivers: {
    taxRatePct: 17,
    dilutedSharesB: 23.5,
    bear: { revenueB: 355, operatingMarginPct: 52, story: "云厂收缩投入，长单变成库存" },
    base: { revenueB: 635, operatingMarginPct: 58, story: "营收每年增长约 11%，利润率逐步回落" },
    bull: { revenueB: 795, operatingMarginPct: 64, story: "营收每年增长约 20%，毛利率守住 70%" },
  },
};
