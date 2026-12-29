"use client";

import { useId, useRef, useState } from "react";
import { PhotoThumb } from "@/components/PhotoLightbox";
import { compressImage } from "@/lib/offline-store";

export function CameraButton({
  label = "Take photo",
  previewUrl,
  busy,
  onPhoto,
  onClear,
  onOpen,
}: {
  label?: string;
  previewUrl?: string;
  busy?: boolean;
  onPhoto: (file: File) => void | Promise<void>;
  onClear?: () => void;
  onOpen?: (src: string) => void;
}) {
  const inputId = useId();
  const cameraRef = useRef<HTMLInputElement>(null);
  const existingRef = useRef<HTMLInputElement>(null);
  const [localBusy, setLocalBusy] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setLocalBusy(true);
    try {
      const compressed = await compressImage(file);
      await onPhoto(new File([compressed], "photo.jpg", { type: "image/jpeg" }));
    } finally {
      setLocalBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <input
        id={inputId}
        ref={cameraRef}
        className="sr-only"
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(event) => handleFile(event.target.files?.[0])}
      />
      <input
        ref={existingRef}
        className="sr-only"
        type="file"
        accept="image/*"
        onChange={(event) => handleFile(event.target.files?.[0])}
      />
      <button
        type="button"
        className="yard-btn yard-btn-primary yard-btn-xl w-full"
        disabled={busy || localBusy}
        onClick={() => cameraRef.current?.click()}
      >
        {busy || localBusy ? "Saving photo…" : previewUrl ? "Retake photo" : label}
      </button>
      <button
        type="button"
        className="yard-btn yard-btn-ghost w-full"
        onClick={() => existingRef.current?.click()}
      >
        Choose existing photo
      </button>
      {previewUrl && (
        <div className="flex items-center gap-3">
          <PhotoThumb src={previewUrl} onOpen={onOpen ?? (() => undefined)} />
          {onClear && (
            <button type="button" className="yard-btn yard-btn-ghost" onClick={onClear}>
              Remove
            </button>
          )}
        </div>
      )}
    </div>
  );
}
