"use client";

import { useEffect, useState } from "react";
import type { Machine } from "@/lib/types";

export function QrStickerModal({
  machine,
  onClose,
}: {
  machine: Machine;
  onClose: () => void;
}) {
  const [checkUrl, setCheckUrl] = useState("");

  useEffect(() => {
    setCheckUrl(`${window.location.origin}/check/${machine.id}`);
  }, [machine.id]);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 p-4 flex items-center justify-center">
      <div className="yard-card w-full max-w-md p-5">
        <div className="no-print flex items-center justify-between gap-3">
          <h2 className="display text-3xl">QR cab sticker</h2>
          <button type="button" className="yard-btn yard-btn-ghost !min-h-10" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="mt-4 text-center">
          <div className="display text-4xl">{machine.id}</div>
          <div className="font-bold">{machine.name}</div>
          <div className="text-sm text-[var(--ink-soft)]">{machine.make_model}</div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/machines/${encodeURIComponent(machine.id)}/qr`}
            alt={`QR code for ${machine.id} pre-start check`}
            className="mx-auto mt-4 h-56 w-56 bg-white p-2"
          />
          <p className="mt-3 break-all text-sm font-semibold">{checkUrl}</p>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">
            Scan with any phone camera. Opens this machine&apos;s pre-start sheet — no app store download.
          </p>
        </div>
        <button
          type="button"
          className="no-print yard-btn yard-btn-primary w-full mt-4"
          onClick={() => window.print()}
        >
          Print QR Cab Sticker
        </button>
      </div>
    </div>
  );
}
