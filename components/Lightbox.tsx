"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

export type Shot = { src: string; caption: string; group?: string };

export default function Lightbox({
  shots,
  index,
  onIndex,
  onClose,
  labels,
}: {
  shots: Shot[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  labels: { close: string; next: string; prev: string };
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const count = shots.length;
  const shot = shots[index];

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") onIndex((index + 1) % count);
      else if (e.key === "ArrowLeft") onIndex((index - 1 + count) % count);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, count, onIndex, onClose]);

  const navButton =
    "grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/20 bg-black/50 text-white transition hover:border-primary hover:bg-primary hover:text-on-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";

  return createPortal(
    <div
      dir="ltr"
      role="dialog"
      aria-modal="true"
      aria-label={shot.caption}
      className="fixed inset-0 z-[90] flex flex-col bg-black/90 backdrop-blur-md"
      onClick={onClose}
    >
      <div className="flex items-center justify-between gap-4 px-4 py-3 text-white sm:px-6" onClick={(e) => e.stopPropagation()}>
        <p className="min-w-0 truncate text-sm">
          {shot.group ? <span className="font-semibold text-primary-text">{shot.group} · </span> : null}
          <span dir="auto">{shot.caption}</span>
        </p>
        <div className="flex shrink-0 items-center gap-3">
          <span className="font-mono text-xs text-white/70">
            {index + 1} / {count}
          </span>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={labels.close} className={navButton}>
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 items-center gap-2 px-2 sm:gap-4 sm:px-6">
        {count > 1 ? (
          <button
            type="button"
            aria-label={labels.prev}
            className={navButton}
            onClick={(e) => {
              e.stopPropagation();
              onIndex((index - 1 + count) % count);
            }}
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        ) : null}
        <div className="relative h-full min-w-0 flex-1" onClick={(e) => e.stopPropagation()}>
          <Image key={shot.src} src={shot.src} alt={shot.caption} fill sizes="100vw" className="object-contain" priority />
        </div>
        {count > 1 ? (
          <button
            type="button"
            aria-label={labels.next}
            className={navButton}
            onClick={(e) => {
              e.stopPropagation();
              onIndex((index + 1) % count);
            }}
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        ) : null}
      </div>

      {count > 1 ? (
        <div className="flex justify-center gap-2 overflow-x-auto px-4 py-4" onClick={(e) => e.stopPropagation()}>
          {shots.map((s, i) => (
            <button
              key={s.src}
              type="button"
              onClick={() => onIndex(i)}
              aria-label={s.caption}
              aria-current={i === index ? "true" : undefined}
              className={`relative h-12 w-20 shrink-0 overflow-hidden rounded-md border-2 transition ${
                i === index ? "border-primary" : "border-transparent opacity-50 hover:opacity-100"
              }`}
            >
              <Image src={s.src} alt="" fill sizes="80px" className="object-cover object-top" />
            </button>
          ))}
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
