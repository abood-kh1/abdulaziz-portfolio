import type { ReactNode } from "react";

/** A browser-window shell (traffic lights + address pill) that frames product screenshots. */
export default function BrowserFrame({
  label,
  meta,
  children,
  className = "",
}: {
  label: string;
  meta?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`overflow-hidden rounded-xl border border-line bg-surface shadow-[0_24px_60px_-28px_rgb(0_0_0/0.55)] ring-1 ring-primary/0 transition duration-500 group-hover:ring-primary/25 ${className}`}
    >
      <div dir="ltr" className="flex items-center gap-3 border-b border-line bg-card/80 px-3 py-2">
        <span className="flex shrink-0 gap-1.5" aria-hidden>
          <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#28C840]" />
        </span>
        <span className="mx-auto flex min-w-0 max-w-[70%] items-center gap-1.5 truncate rounded-md border border-line bg-bg/60 px-3 py-0.5 font-mono text-[11px] text-muted">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
          <span className="truncate">{label}</span>
        </span>
        <span className="shrink-0 font-mono text-[10px] text-muted">{meta}</span>
      </div>
      {children}
    </div>
  );
}
