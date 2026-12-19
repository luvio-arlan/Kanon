const collator = new Intl.Collator("zh-Hans-CN-u-co-pinyin");
const boundaries = [..."阿八嚓搭蛾发旮哈击喀垃妈拿哦啪期然撒塌挖昔压匝"];
const initials = "abcdefghjklmnopqrstwxyz";
const cache = new WeakMap<{ companyName: string }, string>();

function firstLetter(char: string) {
  if (!/\p{Script=Han}/u.test(char)) return /[a-z0-9]/i.test(char) ? char.toLowerCase() : "";
  for (let index = boundaries.length - 1; index >= 0; index--) {
    if (collator.compare(char, boundaries[index] ?? "") >= 0) return initials[index] ?? "";
  }
  return "";
}

export function matchesInitials(company: { companyName: string }, query: string) {
  if (!/^[a-z]{2,}$/.test(query) || !collator.resolvedOptions().locale.startsWith("zh"))
    return false;
  const prior = cache.get(company);
  if (prior !== undefined) return prior.includes(query);
  const name = company.companyName
    .replaceAll("银行", "银h")
    .replaceAll("重庆", "c庆")
    .replaceAll("长江", "c江")
    .replaceAll("长城", "c城");
  const letters = Array.from(name, firstLetter).join("");
  cache.set(company, letters);
  return letters.includes(query);
}
