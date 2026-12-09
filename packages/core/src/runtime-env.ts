export function isProductionDeployment(): boolean {
  return process.env.VERCEL_ENV === "production" || process.env.KANON_ENV === "production";
}
