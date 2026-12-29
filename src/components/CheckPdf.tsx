"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { londonDateOf, londonToday } from "@/lib/london";
import type { Driver, LatestCheckSummary, PrestartCheckDetail } from "@/lib/types";

type EmailResponse = {
  ok: boolean;
  mode: "device_share" | "resend";
  pdfUrl: string;
  to: string;
  subject: string;
  body: string;
};

function pdfFilename(check: Pick<PrestartCheckDetail, "machine_id" | "date_time">): string {
  const date = (check.date_time || "").slice(0, 10) || "undated";
  return `yardcheck-${check.machine_id}-${date}.pdf`;
}

export function pdfHref(checkId: string, download = false): string {
  return `/api/inspections/${encodeURIComponent(checkId)}/pdf${download ? "?download=1" : ""}`;
}

async function fetchPdfFile(check: Pick<PrestartCheckDetail, "id" | "machine_id" | "date_time">): Promise<File> {
  const response = await fetch(pdfHref(check.id), { credentials: "include" });
  if (!response.ok) throw new Error("Could not download the inspection PDF");
  const blob = await response.blob();
  return new File([blob], pdfFilename(check), { type: "application/pdf" });
}

async function sharePdfFile(file: File, title: string, text: string): Promise<"shared" | "downloaded"> {
  const payload = { files: [file], title, text };
  if (navigator.share && navigator.canShare?.(payload)) {
    await navigator.share(payload);
    return "shared";
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return "downloaded";
}

export function CheckPdfButton({
  check,
  compact = false,
}: {
  check: LatestCheckSummary | null | undefined;
  compact?: boolean;
}) {
  if (!check) {
    return (
      <span className={`yard-btn yard-btn-ghost ${compact ? "!min-h-10" : ""}`} aria-disabled="true">
        No check yet
      </span>
    );
  }
  const last = londonDateOf(check.date_time) !== londonToday();
  const label = last ? `Last PDF · ${formatDate(check.date_time)}` : "PDF";
  return (
    <a
      className={`yard-btn yard-btn-dark ${compact ? "!min-h-10" : ""}`}
      href={pdfHref(check.id)}
      target="_blank"
      rel="noreferrer"
    >
      {label}
    </a>
  );
}

export function CheckPdfActions({
  check,
  driver,
}: {
  check: PrestartCheckDetail;
  driver?: Driver | null;
}) {
  const savedEmail = driver?.client_email?.trim() || "";
  const [email, setEmail] = useState(savedEmail);
  const [busy, setBusy] = useState<"send" | "share" | "download" | null>(null);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");

  async function sendPdf() {
    setError("");
    setBanner("");
    const to = email.trim();
    if (!to) {
      setError("Enter the client or site agent email first");
      return;
    }
    setBusy("send");
    try {
      const result = await api<EmailResponse>(
        `/api/inspections/${encodeURIComponent(check.id)}/email`,
        { method: "POST", body: JSON.stringify({ to }) },
      );
      if (result.mode === "resend") {
        setBanner(`PDF emailed to ${result.to}.`);
        return;
      }
      const file = await fetchPdfFile(check);
      const shareResult = await sharePdfFile(file, result.subject, result.body).catch(
        () => "downloaded" as const,
      );
      if (shareResult === "downloaded") {
        window.location.href = `mailto:${encodeURIComponent(result.to)}?subject=${encodeURIComponent(
          result.subject,
        )}&body=${encodeURIComponent(result.body)}`;
      }
      setBanner("The PDF is ready. Share it or attach the downloaded file in your email app.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the PDF");
    } finally {
      setBusy(null);
    }
  }

  async function sharePdf() {
    setError("");
    setBanner("");
    setBusy("share");
    try {
      const file = await fetchPdfFile(check);
      const result = await sharePdfFile(
        file,
        `YardCheck ${check.id}`,
        `Locked inspection PDF for ${check.machine_id}`,
      );
      setBanner(
        result === "shared"
          ? "PDF shared from this device."
          : "PDF downloaded. Attach it from your files if sharing is not available.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not share the PDF");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="yard-card p-5 space-y-3">
      <h2 className="display text-3xl">Would you like to send this as PDF?</h2>
      <a className="yard-btn yard-btn-primary w-full" href={pdfHref(check.id)} target="_blank" rel="noreferrer">
        Open PDF
      </a>
      {savedEmail && (
        <button
          type="button"
          className="rounded-full bg-[#f7f1e4] px-3 py-2 text-sm font-bold"
          onClick={() => setEmail(savedEmail)}
        >
          Saved client: {savedEmail}
        </button>
      )}
      <label className="block">
        <span className="text-sm font-bold">Recipient email</span>
        <input
          className="yard-input mt-1"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="siteagent@example.co.uk"
        />
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="button" className="yard-btn yard-btn-primary flex-1" disabled={busy !== null} onClick={sendPdf}>
          {busy === "send" ? "Preparing PDF…" : "Send PDF"}
        </button>
        <button type="button" className="yard-btn yard-btn-dark flex-1" disabled={busy !== null} onClick={sharePdf}>
          {busy === "share" ? "Sharing…" : "Share PDF"}
        </button>
        <a className="yard-btn yard-btn-ghost flex-1" href={pdfHref(check.id, true)}>
          Download PDF
        </a>
      </div>
      {banner && (
        <p className="rounded-xl bg-[var(--green-bg)] p-3 font-semibold text-[var(--green)]">{banner}</p>
      )}
      {error && <p className="rounded-xl bg-[var(--red-bg)] p-3 font-bold text-[var(--red)]">{error}</p>}
    </section>
  );
}
