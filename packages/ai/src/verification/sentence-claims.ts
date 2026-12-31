import { countSharedContentWords } from "./citation-relevance";
import type { GroundedClaimInput } from "./claim-verifier";
import { extractCnAndEnNumbers, ISO_DATE } from "./cn-number-units";

const SENTENCE_BOUNDARY_RE = /(?<=[。！？；!?])|(?<=\.)(?=\s)|\n+/;

function splitSentences(text: string): string[] {
  return text
    .split(SENTENCE_BOUNDARY_RE)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function splitAnswerIntoClaims(
  answer: string,
  citations: readonly string[],
  evidence: ReadonlyMap<string, string>,
): GroundedClaimInput[] {
  const locators = new Set(citations.filter((id) => evidence.has(id) && /·\s*¶\d+$/.test(id)));
  const body = answer.replace(/\[([^[\]\n]+)\]/g, (whole, id) => (locators.has(id) ? " " : whole));
  return splitSentences(body)
    .filter((text) => extractCnAndEnNumbers(text).length > 0 || Boolean(text.match(ISO_DATE)))
    .map((text) => {
      const relevant = citations.filter((cid) => {
        const chunk = evidence.get(cid);
        return chunk !== undefined && countSharedContentWords(text, chunk) >= 2;
      });
      return { text, citations: relevant.length > 0 ? relevant : citations };
    });
}
