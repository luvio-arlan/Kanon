import { z } from "zod";

export const LIVE_MODEL_FORMULA_VERSION = "live-model/1" as const;

export const DriverAssumptionMetaSchema = z.object({
  owner: z.string().trim().max(60).default(""),
  note: z.string().trim().max(300).default(""),
  updatedAt: z.string().trim().max(40).default(""),
});

const operating = {
  initialRevenueGrowthPct: z.number().min(-40).max(100),
  terminalGrowthPct: z.number().min(-2).max(10),
  initialEbitMarginPct: z.number().min(-40).max(85),
  terminalEbitMarginPct: z.number().min(-40).max(85),
  waccPct: z.number().min(2).max(30),
};
export const LiveModelScenarioDriversSchema = DriverAssumptionMetaSchema.extend({
  ...operating,
  probability: z.number().min(0).max(1),
});
const scenarios = z.object({
  bear: LiveModelScenarioDriversSchema,
  base: LiveModelScenarioDriversSchema,
  bull: LiveModelScenarioDriversSchema,
});

export const LiveModelDriverInputsSchema = z
  .object({
    ...operating,
    highGrowthYears: z.number().int().min(1).max(10).default(5),
    fadeYears: z.number().int().min(0).max(10).default(5),
    terminalGrowthPct: operating.terminalGrowthPct.default(3),
    terminalEbitMarginPct: operating.terminalEbitMarginPct.optional(),
    effectiveTaxRatePct: z.number().min(0).max(60).default(21),
    salesToCapitalRatio: z.number().min(0.25).max(20).default(2),
    terminalRonicPct: z.number().min(1).max(100).default(16),
    riskFreeRatePct: z.number().min(0).max(15).optional(),
    midYearConvention: z.boolean().default(true),
    capRonicPct: z.number().min(1).max(100).default(22),
    exitMultiple: z.number().min(3).max(60).default(18),
    priceAsOf: z.string().trim().min(1).max(40).default("unavailable"),
    assumptionMeta: z.record(z.string(), DriverAssumptionMetaSchema).default({}),
    scenarios: scenarios.optional(),
  })
  .superRefine((input, ctx) => {
    const issue = (path: string[], message: string) =>
      ctx.addIssue({ code: "custom", path, message });
    const spread = (d: { waccPct: number; terminalGrowthPct: number }, path: string[]) => {
      if (d.waccPct <= d.terminalGrowthPct + 0.5)
        issue([...path, "waccPct"], "WACC must exceed terminal growth by more than 0.5 points");
      if (input.riskFreeRatePct !== undefined && d.terminalGrowthPct > input.riskFreeRatePct + 1e-6)
        issue([...path, "terminalGrowthPct"], "Terminal growth exceeds risk-free rate");
    };
    spread(input, []);
    if (!input.scenarios) return;
    const { bear, base, bull } = input.scenarios;
    if (
      Math.abs(bear.probability + base.probability + bull.probability - 1) >
      0.01 + Number.EPSILON
    )
      issue(["scenarios"], "Probabilities must sum to one");
    for (const [key, drivers] of Object.entries(input.scenarios))
      spread(drivers, ["scenarios", key]);
  });

export type DriverAssumptionMeta = z.infer<typeof DriverAssumptionMetaSchema>;
export type LiveModelScenarioDrivers = z.infer<typeof LiveModelScenarioDriversSchema>;
export type LiveModelDriverInputs = z.infer<typeof LiveModelDriverInputsSchema>;
export type LiveModelDriverInputsInput = z.input<typeof LiveModelDriverInputsSchema>;
