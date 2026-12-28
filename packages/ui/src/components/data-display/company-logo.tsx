import { cn } from "../../lib/cn";

export interface CompanyLogoProps {
  ticker: string;
  src: string | null;
  size?: number;
  className?: string;
}

const MONOGRAM_TONES = [
  "bg-voice-soft-1 text-voice-1",
  "bg-voice-soft-2 text-voice-2",
  "bg-voice-soft-3 text-voice-3",
  "bg-voice-soft-4 text-voice-4",
  "bg-voice-soft-5 text-voice-5",
] as const;

function pickTone(ticker: string): string {
  let hash = 7;
  for (const char of ticker) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 9973;
  return MONOGRAM_TONES[hash % MONOGRAM_TONES.length] ?? MONOGRAM_TONES[0];
}

function buildMonogram(ticker: string): string {
  const letters = ticker.replace(/[^A-Za-z]/g, "").slice(0, 2);
  return (letters || ticker.slice(0, 2)).toUpperCase();
}

export function CompanyLogo({ ticker, src, size = 36, className }: CompanyLogoProps) {
  const box = { width: size, height: size };
  const frame = cn(
    "inline-flex shrink-0 select-none items-center justify-center overflow-hidden",
    size >= 40 ? "rounded-panel" : size >= 28 ? "rounded-control" : "rounded-badge",
    className,
  );
  if (src) {
    const mark = Math.round(size * 0.62);
    return (
      <span
        aria-hidden="true"
        style={box}
        className={cn(frame, "border border-hairline bg-logo-tile")}
      >
        <img
          src={src}
          alt=""
          width={mark}
          height={mark}
          decoding="async"
          draggable={false}
          className="object-contain"
          style={{ width: mark, height: mark }}
        />
      </span>
    );
  }
  return (
    <span aria-hidden="true" style={box} className={cn(frame, pickTone(ticker))}>
      <span className="font-semibold leading-none" style={{ fontSize: Math.round(size * 0.36) }}>
        {buildMonogram(ticker)}
      </span>
    </span>
  );
}
