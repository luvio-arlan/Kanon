import { THEME_INIT_SCRIPT, ThemeProvider, Toaster } from "@kanon/ui/theme";
import type { Metadata, Viewport } from "next";
import { Geist, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import { headers } from "next/headers";
import { type ReactNode, Suspense } from "react";
import { UsageBeacon } from "@/shared/components/usage-beacon";
import { appUrl } from "./app-url";
import "./globals.css";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-kanon-sans",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-kanon-serif",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-kanon-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: appUrl,
  title: "KANON 卡农 — 在噪音里，谱出自己的确定性",
  description:
    "面向严肃基本面投资者的投研操作系统：可证伪核心假设、SEC XBRL 法证核验、三情景估值赔率与零杠杆交易纪律。",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "floralwhite" },
    { media: "(prefers-color-scheme: dark)", color: "black" },
  ],
  colorScheme: "light dark",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html
      lang="zh-CN"
      suppressHydrationWarning
      className={`${geistSans.variable} ${instrumentSerif.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script
          nonce={nonce}
          // biome-ignore lint/security/noDangerouslySetInnerHtml: Static zero-flash theme bootstrap
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
        />
      </head>
      <body className="min-h-dvh bg-canvas text-ink-primary antialiased">
        <ThemeProvider>
          {children}
          <Toaster />
          <Suspense fallback={null}>
            <UsageBeacon />
          </Suspense>
        </ThemeProvider>
      </body>
    </html>
  );
}
