"use client";

import { ManualFinancialsSheet } from "../filing/manual-financials-sheet";
import { DocumentIntakeSection } from "../intake/document-intake-section";
import { ResearchNotesLibrary } from "../library/research-notes-library";
import { SecAnnualsTable } from "../sec-annuals-table";
import { EarningsDigestPanel, InboundCrossChecksPanel, SecFactsPanel } from "../sec-facts-panel";
import { SourceClipperSheet } from "../source-clipper-sheet";
import type { StepFirstPrinciplesProps, StepThreeState } from "./state";

export function StepThreeSheets(p: { props: StepFirstPrinciplesProps; s: StepThreeState }) {
  const { props, s } = p;
  return (
    <>
      <SourceClipperSheet
        open={s.clipperOpen}
        ticker={props.thesis.ticker}
        filings={props.secSnapshot?.filings}
        sourceText={s.transcript}
        digest={props.digest}
        onChangeSource={s.setTranscript}
        onOpenChange={s.setClipperOpen}
        onClipCrossCheck={s.clip}
        onClipExitRule={props.onPromoteExitRule}
      />
      <ManualFinancialsSheet
        open={s.manualOpen}
        ticker={props.thesis.ticker}
        companyName={props.thesis.companyName}
        snapshot={props.secSnapshot}
        onOpenChange={s.setManualOpen}
        onSaved={(snap) => props.onSecSnapshotSaved?.(snap)}
      />
    </>
  );
}

export function StepThreeFactsBody({
  props,
  s,
}: {
  props: StepFirstPrinciplesProps;
  s: StepThreeState;
}) {
  return (
    <>
      <SecFactsPanel
        thesisId={props.thesis.id}
        ticker={props.thesis.ticker}
        snapshot={props.secSnapshot}
        syncing={props.secSyncing}
        onSync={props.onSyncSec}
        onOpenManual={() => s.setManualOpen(true)}
      />
      {props.secSnapshot?.annuals.length ? (
        <SecAnnualsTable
          annuals={props.secSnapshot.annuals}
          quarterlies={props.secSnapshot.quarterlies}
          restatements={props.restatements}
          currentPrice={props.thesis.currentPrice}
          title="历史财务轨迹"
        />
      ) : null}
    </>
  );
}

export function StepThreeSourcesBody({
  props,
  s,
}: {
  props: StepFirstPrinciplesProps;
  s: StepThreeState;
}) {
  return (
    <>
      <ResearchNotesLibrary
        thesisId={props.thesis.id}
        notes={s.notes}
        activeText={s.transcript}
        digestLoading={props.digestLoading}
        onNotesChange={(next) => props.onResearchNotesChange?.(next)}
        onActiveTextChange={s.setTranscript}
        onRunDigest={props.onRunDigest}
        onOpenClipper={() => s.setClipperOpen(true)}
      />
      <DocumentIntakeSection thesisId={props.thesis.id} onAdopted={s.onIntakeAdopted} />
      {props.digest ? <EarningsDigestPanel digest={props.digest} /> : null}
      <InboundCrossChecksPanel items={props.inboundCrossChecks ?? []} />
    </>
  );
}
