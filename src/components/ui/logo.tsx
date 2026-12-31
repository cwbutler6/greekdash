import { logoPaths } from "@greekdash/shared/brand";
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
        <path d={logoPaths.outgoing} className={outgoing} />
        <path d={logoPaths.incoming} className={incoming} />
      </svg>
      <span className="font-extrabold leading-none tracking-[-0.035em] [font-stretch:112%]">
        GreekDash
      </span>
    </span>
  );
}
