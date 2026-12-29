import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  /** "dark" is for petrol backgrounds. "mono" uses the text color for everything. */
  tone?: "light" | "dark" | "mono";
}

const tones = {
  light: ["fill-primary", "fill-brand"],
  dark: ["fill-secondary", "fill-brand"],
  mono: ["fill-current", "fill-current"],
};

/** The mark and the name. Scales with the font size set in className. */
export function Logo({ className, tone = "light" }: LogoProps) {
  const [outgoing, incoming] = tones[tone];
  return (
    <span className={cn("inline-flex items-center gap-[0.36em] text-2xl", className)}>
      <svg aria-hidden="true" viewBox="0 0 64 64" className="size-[1.33em] shrink-0">
        <path d="M4 12H20V24A12 12 0 0 0 32 36H40V60H4Z" className={outgoing} />
        <path d="M24 4H60V52H44V32H32A8 8 0 0 1 24 24Z" className={incoming} />
      </svg>
      <span className="font-extrabold leading-none tracking-[-0.035em] [font-stretch:112%]">
        GreekDash
      </span>
    </span>
  );
}
