import type { MarketBootstrapResponse } from "@kanon/core";
import { mergeLiveIntoPreset, type NewThesisDraft } from "../cockpit-api";

interface Entry extends NewThesisDraft {
  editedPrice?: boolean;
  editedName?: boolean;
}

const EMPTY: Entry = {
  ticker: "",
  companyName: "",
  sectorTag: "",
  currentPrice: "",
  convictionSummary: "",
};
export const blankForm = () => ({ draft: EMPTY, saved: new Map<string, Entry>() });
type Form = ReturnType<typeof blankForm>;

const key = (ticker: string) => ticker.trim().toUpperCase();

export function selectCompany(form: Form, ticker: string, preset?: Entry): Form {
  const before = key(form.draft.ticker);
  const after = key(ticker);
  if (before === after && !preset) return { ...form, draft: { ...form.draft, ticker } };
  const saved = new Map(form.saved);
  if (before) saved.set(before, form.draft);
  const found = saved.get(after);
  const next = found ?? preset ?? (before ? EMPTY : form.draft);
  return { saved, draft: { ...next, ticker } };
}

export function editForm(form: Form, patch: Partial<NewThesisDraft>): Form {
  const next = patch.ticker !== undefined ? selectCompany(form, patch.ticker) : form;
  const draft = { ...next.draft, ...patch };
  if (patch.currentPrice !== undefined) draft.editedPrice = true;
  if (patch.companyName !== undefined) draft.editedName = true;
  return { ...next, draft };
}

export function withBootstrap(form: Form, info: MarketBootstrapResponse, preset = false): Form {
  const { draft } = form;
  if (key(draft.ticker) !== key(info.ticker)) return form;
  const updated = mergeLiveIntoPreset(draft, info);
  return {
    ...form,
    draft: {
      ...updated,
      companyName: draft.editedName || preset ? draft.companyName : info.companyName || info.ticker,
      currentPrice: draft.editedPrice ? draft.currentPrice : updated.currentPrice,
    },
  };
}
