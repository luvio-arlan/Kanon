/**
 * Production posture for both hosted Vercel (`VERCEL_ENV=production`) and self-hosted Docker
 * (`KANON_ENV=production`): master key required, no local dev key fallback, DATABASE_URL required,
 * and strict RLS health.
 */
export function isProductionDeployment(): boolean {
  return process.env.VERCEL_ENV === "production" || process.env.KANON_ENV === "production";
}
