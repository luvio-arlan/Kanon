import { type SecFilingReaderResponse, SecFilingReaderResponseSchema } from "@kanon/core";
import { kanonFetch } from "@/shared/lib/kanon-fetch";

export async function fetchLiveSecFiling(params: {
  ticker: string;
  accession?: string;
  form?: string;
  refresh?: boolean;
  signal?: AbortSignal;
}): Promise<
  { ok: true; data: SecFilingReaderResponse } | { ok: false; error: string; code?: string }
> {
  const qs = new URLSearchParams();
  if (params.accession) qs.set("accession", params.accession);
  if (params.form) qs.set("form", params.form);
  if (params.refresh) qs.set("refresh", "1");
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return kanonFetch(
    `/api/sec/${encodeURIComponent(params.ticker.toUpperCase())}/filing${suffix}`,
    SecFilingReaderResponseSchema,
    { signal: params.signal },
  );
}

export function filingExcerpt(
  reader: SecFilingReaderResponse,
  section?: SecFilingReaderResponse["sections"][number],
): [string, string] {
  const anchor = [reader.form, reader.filingDate, section?.heading, reader.accessionNumber]
    .filter(Boolean)
    .join(" · ");
  return [section ? section.paragraphs.join("\n\n") : reader.fullExcerpt, anchor];
}
