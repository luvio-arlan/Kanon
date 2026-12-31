import { expect, it } from "vitest";
import { hasTradingInstruction } from "./research-output";

it.each([
  "建议立即买入",
  "你应该马上卖出",
  "现在就加仓",
  "应当满仓",
  "可以**抄底**",
  "建\u200b议买 入",
  "不构成投资建议。但股价将会大涨。",
  "股价将在下周上涨",
  "我预计股价明年翻倍",
  "目标价将突破前高",
  "建议你减仓",
  "Strong buy",
  "You should buy now",
  "The share price will rally.",
  "Sell now.",
  "We recommend buying the stock.",
  "不建议卖出，建议立即买入。",
])("detects an explicit trading call in nested model fields: %s", (content) => {
  expect(hasTradingInstruction({ proposals: [{ content }] })).toBe(true);
});

it.each([
  "不建议买入。",
  "不能建议立即买入。",
  "无法预测股价将上涨还是下跌。",
  "公司披露已回购股份。",
  "复核研究者设定的中性目标价与 15% 买点。",
  "股价上涨不代表竞争壁垒改善。",
  "确认已记录的减仓条件。",
  "A strong buyback program.",
  "We do not recommend buying.",
  "This is not a strong buy.",
  "An analyst's price target is a scenario.",
  "本报告不提供买卖建议。",
])("retains independent research and explicit disclaimers: %s", (text) => {
  expect(hasTradingInstruction(text)).toBe(false);
});
