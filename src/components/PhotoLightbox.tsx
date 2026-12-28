"use client";

import { useEffect } from "react";

export function PhotoLightbox({
  src,
  onClose,
}: {
  src: string | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!src) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [src, onClose]);
  if (!src) return null;
  return (
    <button
      type="button"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 p-4 flex items-center justify-center"
      aria-label="Close photo"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt="Defect photo enlarged"
        className="max-h-[90vh] max-w-full rounded-xl shadow-2xl"
      />
    </button>
  );
}

export function PhotoThumb({
  src,
  onOpen,
}: {
  src: string;
  onOpen: (src: string) => void;
}) {
  return (
    <button type="button" onClick={() => onOpen(src)} className="block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt="Pinned defect photo"
        className="h-20 w-20 rounded-lg object-cover border border-[var(--line)]"
      />
    </button>
  );
}
