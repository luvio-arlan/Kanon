import type { ThesisDetail } from "../../schemas/research";
import { compareDiagnosisSeverity, diagnoseThesis } from "./diagnose-thesis";
import type { DiagnosisFinding, ThesisDiagnosis } from "./diagnosis-types";

export interface ReviewQueueItem {
  thesisId: string;
  ticker: string;
  companyName: string;
  weightPct: number;
  finding: DiagnosisFinding;
  otherCount: number;
}

export interface PortfolioDiagnosis {
  byThesis: ReadonlyMap<string, ThesisDiagnosis>;
  queue: readonly ReviewQueueItem[];
}

function compareQueueItems(a: ReviewQueueItem, b: ReviewQueueItem): number {
  return (
    compareDiagnosisSeverity(a.finding.severity, b.finding.severity) ||
    b.weightPct - a.weightPct ||
    b.otherCount - a.otherCount ||
    a.ticker.localeCompare(b.ticker)
  );
}

export function diagnosePortfolio(
  theses: readonly ThesisDetail[],
  today: string,
): PortfolioDiagnosis {
  const byThesis = new Map<string, ThesisDiagnosis>();
  const queue: ReviewQueueItem[] = [];
  for (const thesis of theses) {
    if (thesis.status !== "active") continue;
    const diagnosis = diagnoseThesis({ thesis, today });
    byThesis.set(thesis.id, diagnosis);
    const finding = diagnosis.findings[0];
    if (!finding) continue;
    queue.push({
      thesisId: thesis.id,
      ticker: thesis.ticker,
      companyName: thesis.companyName,
      weightPct: thesis.currentWeightPct,
      finding,
      otherCount: diagnosis.findings.length - 1,
    });
  }
  return { byThesis, queue: queue.sort(compareQueueItems) };
}
