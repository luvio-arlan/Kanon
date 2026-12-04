const NON_FINANCIAL_TECH_RE =
  /金融科技|证券软件|银行IT|保险科技|\b(?:fintech|financial\s+tech(?:nology)?|insurtech|regtech|payments?\s+process(?:or|ing))\b/i;

const FINANCIAL_OR_REIT_RE =
  /金融|银行|保险|寿险|财险|产险|券商|信托|证券|房托|期货|资管|资产管理|投行|融资租赁|小贷|\b(?:banks?|banking|bancorp|insurance|insurers?|life\s*&\s*health|property\s*&\s*casualty|reits?|real\s+estate\s+investment\s+trusts?|financials?|financial\s+services|(?:consumer|specialty|diversified)\s+finance|brokerage|asset\s+management|capital\s+markets|mortgage|credit\s+services|savings\s*&\s*loan|thrifts?|bdc)\b/i;

export function isFinancialOrReitSector(sectorTag: string | null | undefined): boolean {
  const tag = sectorTag ?? "";
  if (!tag.trim() || NON_FINANCIAL_TECH_RE.test(tag)) return false;
  return FINANCIAL_OR_REIT_RE.test(tag);
}
