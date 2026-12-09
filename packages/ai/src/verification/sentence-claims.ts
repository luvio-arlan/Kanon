import { countSharedContentWords } from "./citation-relevance";
import type { GroundedClaimInput } from "./claim-verifier";
import { extractCnAndEnNumbers } from "./cn-number-units";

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
  return splitSentences(answer)
    .filter((text) => extractCnAndEnNumbers(text).length > 0)
    .map((text) => {
      const relevant = citations.filter((cid) => {
        const chunk = evidence.get(cid);
        return chunk !== undefined && countSharedContentWords(text, chunk) >= 2;
      });
      return { text, citations: relevant.length > 0 ? relevant : citations };
    });
}
