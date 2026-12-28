import { THEME_INIT_SCRIPT, ThemeProvider, Toaster } from "@kanon/ui/theme";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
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

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-kanon-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: appUrl,
  title: "KANON 卡农 — 研究，有自己的节奏。",
  description: "把看懂一家公司拆成五步。数字有出处，判断由你来定。",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "whitesmoke" },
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
      className={`${geistSans.variable} ${instrumentSerif.variable} ${geistMono.variable}`}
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
