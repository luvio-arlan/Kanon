export interface SampleSource {
  label: string;
  url: string;
}

export interface SamplePoint {
  value: string;
  label: string;
  reading: string;
  source: SampleSource;
}

export interface SampleScenarioDriver {
  revenueB: number;
  operatingMarginPct: number;
  story: string;
}

export interface SampleBrief {
  points: readonly SamplePoint[];
  outlook: { periodLabel: string; revenueB: number; note: string };
  chartNote: string | null;
  drivers: {
    taxRatePct: number;
    dilutedSharesB: number;
    bear: SampleScenarioDriver;
    base: SampleScenarioDriver;
    bull: SampleScenarioDriver;
  };
  runRate: { revenueB: number; operatingMarginPct: number };
}
