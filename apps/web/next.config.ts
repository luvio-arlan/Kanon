import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const buildSha = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.KANON_BUILD_SHA ?? "";

const nextConfig: NextConfig = {
  // Self-hosted Docker image (Dockerfile sets KANON_STANDALONE=1); Vercel builds are unaffected.
  ...(process.env.KANON_STANDALONE === "1"
    ? {
        output: "standalone" as const,
        outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
      }
    : {}),
  transpilePackages: ["@kanon/ui", "@kanon/core", "@kanon/ai"],
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_KANON_BUILD_ID: buildSha.slice(0, 8) || "local",
  },
  compress: true,
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  experimental: {
    optimizePackageImports: [
      "@tabler/icons-react",
      "@heroui/react",
      "framer-motion",
      "recharts",
      "sonner",
      "@kanon/ui",
      "@kanon/core",
    ],
  },
  async headers() {
    const isProd = process.env.NODE_ENV === "production";
    const securityHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      {
        key: "Content-Security-Policy",
        value: [
          "default-src 'self'",
          isProd
            ? "script-src 'self' 'unsafe-inline'"
            : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob: https:",
          "font-src 'self' data: https://fonts.gstatic.com",
          "connect-src 'self'",
          "object-src 'none'",
          "frame-ancestors 'none'",
          "base-uri 'self'",
          "form-action 'self'",
        ].join("; "),
      },
      ...(isProd
        ? [
            {
              key: "Strict-Transport-Security",
              value: "max-age=63072000; includeSubDomains; preload",
            },
          ]
        : []),
    ];
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  async redirects() {
    return [
      {
        source: "/welcome",
        destination: "/login",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
