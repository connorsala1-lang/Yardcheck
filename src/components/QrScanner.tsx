"use client";

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";

function machineIdFromScan(raw: string): string | null {
  try {
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    const match = url.pathname.match(/^\/(?:operator\/)?check\/([^/]+)$/);
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

export function QrScanner({
  assignedIds,
  onMachine,
  onClose,
}: {
  assignedIds: string[];
  onMachine: (machineId: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    const canvas = document.createElement("canvas");

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const Detector = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
        const detector = Detector ? new Detector({ formats: ["qr_code"] }) : null;
        const tick = async () => {
          if (stopped || !videoRef.current) return;
          try {
            let raw = "";
            if (detector) {
              const codes = await detector.detect(videoRef.current);
              raw = codes[0]?.rawValue || "";
            } else if (videoRef.current.videoWidth) {
              canvas.width = videoRef.current.videoWidth;
              canvas.height = videoRef.current.videoHeight;
              const ctx = canvas.getContext("2d");
              if (ctx) {
                ctx.drawImage(videoRef.current, 0, 0);
                const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
                raw = jsQR(image.data, image.width, image.height)?.data || "";
              }
            }
            if (raw) {
              const machineId = machineIdFromScan(raw);
              if (!machineId) {
                setError("That QR code is not a YardCheck machine sticker.");
              } else if (!assignedIds.includes(machineId)) {
                setError("This machine is not assigned to your profile. Ask the office if you need to check it.");
              } else {
                onMachine(machineId);
                return;
              }
            }
          } catch {
            // Keep scanning.
          }
          timer = window.setTimeout(tick, 250);
        };
        tick();
      } catch {
        setDenied(true);
        setError("Camera permission was denied. Use My machines instead.");
      }
    }

    start();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [assignedIds, onMachine]);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 p-4 flex items-end sm:items-center justify-center">
      <div className="yard-card w-full max-w-lg p-4 space-y-3">
        <h2 className="display text-3xl">Scan QR</h2>
        {!denied && (
          <video ref={videoRef} className="w-full rounded-xl bg-black" playsInline muted />
        )}
        {error && <p className="font-bold text-[var(--red)]">{error}</p>}
        <button type="button" className="yard-btn yard-btn-ghost w-full" onClick={onClose}>
          {denied ? "My machines" : "Close"}
        </button>
      </div>
    </div>
  );
}
