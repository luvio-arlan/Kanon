import { countSharedContentWords } from "./citation-relevance";
import type { GroundedClaimInput } from "./claim-verifier";
import { extractCnAndEnNumbers } from "./cn-number-units";

// Ends a sentence after CJK/ASCII terminators or a newline; an ASCII period only before whitespace, so 1.5 and $60.9B stay whole.
const SENTENCE_BOUNDARY_RE = /(?<=[。！？；!?])|(?<=\.)(?=\s)|\n+/;

function splitSentences(text: string): string[] {
  return text
    .split(SENTENCE_BOUNDARY_RE)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * One claim per number-bearing sentence, so a failed check points at the sentence that carries it.
 * Each sentence cites only the evidence it shares content words with; when none does, it keeps every
 * citation and the verifier reports the mismatch instead of passing it silently.
 */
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
