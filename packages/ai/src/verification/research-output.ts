export const TRADE_OUTPUT_FALLBACK = "模型输出包含交易指令或股价预测，已改用本地证据。";

const tradingCall =
  /(?:(?:强烈)?(?:建议|推荐|可以|应当|应该|务必|适合)(?:投资者|你|您)?(?:立即|马上|现在|尽快|直接|逢低|分批)?|(?:立即|马上|现在|尽快)就?)(?:买入|卖出|加仓|减仓|清仓|满仓|建仓|抄底)|(?:强烈买入|强烈卖出)|(?:^|[。!！,，:：])(?:买入|卖出|清仓|加仓|减仓)(?=$|[。!！])/gu;
const forecast =
  /目标价将|(?:预计|预测|看好)?股价(?:将会?|一定会?|必然|必定|肯定会?|有望|下周|明年|明天|下月|年底|短期内)[^，。;；!?！？\n]{0,12}?(?:上涨|下跌|大涨|大跌|暴涨|暴跌|翻倍|涨至|跌至|突破|涨到|跌到|达到)/gu;
const english =
  /\b(?:(?:you should|we recommend|we advise|i recommend|strong) (?:immediately )?(?:buy|sell|buying|selling)|(?:buy|sell) (?:now|immediately)|(?:(?:share|stock) )?price will (?:rise|rally|fall|crash|drop|reach|double|go up|go down))\b/giu;
const negated =
  /(?:不|并非|不可|不能|不应|无法|不会|没有|切勿|禁止|不要|拒绝|难以|不构成|无法确定|不代表|不意味着|不提供|(?:\bnot|\bnever|\bno|n't) (?:a )?)$/iu;

function explicitCall(text: string, pattern: RegExp): boolean {
  for (const match of text.matchAll(pattern)) {
    const prefix = text.slice(Math.max(0, match.index - 14), match.index);
    if (!negated.test(prefix)) return true;
  }
  return false;
}

export function normalizeResearchText(value: string) {
  return value
    .normalize("NFKC")
    .replace(/[\p{Cf}*_~`]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function hasTradingInstruction(value: unknown): boolean {
  if (typeof value === "object" && value !== null)
    return Object.values(value).some(hasTradingInstruction);
  if (typeof value !== "string") return false;
  const plain = normalizeResearchText(value);
  const compact = plain.replaceAll(" ", "");
  return (
    explicitCall(compact, tradingCall) ||
    explicitCall(compact, forecast) ||
    explicitCall(plain, english)
  );
}
