"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PhotoLightbox, PhotoThumb } from "@/components/PhotoLightbox";
import { ClassBadge } from "@/components/ClassBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { formatDateTime, meterReading } from "@/lib/format";
import type { Driver, Machine, PrestartCheckDetail } from "@/lib/types";

type EmailResponse = {
  ok: boolean;
  mode: "device_share" | "resend";
  pdfUrl: string;
  to: string;
  subject: string;
  body: string;
};

function pdfFilename(check: PrestartCheckDetail): string {
  const date = (check.date_time || "").slice(0, 10) || "undated";
  return `yardcheck-${check.machine_id}-${date}.pdf`;
}

async function fetchPdfFile(check: PrestartCheckDetail): Promise<File> {
  const response = await fetch(`/api/inspections/${encodeURIComponent(check.id)}/pdf`);
  if (!response.ok) throw new Error("Could not download the inspection PDF");
  const blob = await response.blob();
  return new File([blob], pdfFilename(check), { type: "application/pdf" });
}

function downloadPdf(check: PrestartCheckDetail) {
  window.location.href = `/api/inspections/${encodeURIComponent(check.id)}/pdf?download=1`;
}

async function sharePdfFile(
  file: File,
  title: string,
  text: string,
): Promise<"shared" | "downloaded"> {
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

export function LockedCheckSheet({
  check,
  driver,
  machine,
  operatorMode,
}: {
  check: PrestartCheckDetail;
  driver: Driver | null;
  machine: Machine | null;
  operatorMode: boolean;
}) {
  const savedEmail = driver?.client_email?.trim() || "";
  const [email, setEmail] = useState(savedEmail);
  const [busy, setBusy] = useState<"send" | "share" | "download" | null>(null);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");
  const [lightbox, setLightbox] = useState<string | null>(null);

  const pendingLocal = check.id.startsWith("LOCAL-");
  const vehicleLabel = useMemo(() => {
    const name = check.machine_name || machine?.name || "";
    const reg = check.machine_registration || machine?.registration;
    return [check.machine_id, name, reg].filter(Boolean).join(" · ");
  }, [check, machine]);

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
        {
          method: "POST",
          body: JSON.stringify({ to }),
        },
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
        const mailto = `mailto:${encodeURIComponent(result.to)}?subject=${encodeURIComponent(
          result.subject,
        )}&body=${encodeURIComponent(result.body)}`;
        window.location.href = mailto;
      }
      setBanner(
        "PDF is ready to send from this phone. Share or attach the downloaded file in your email app. Adding a Resend API key on Render later enables 1-tap automatic server email.",
      );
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
    <div className="space-y-4">
      <div className="yard-card p-5">
        <div className="inline-flex rounded-full bg-[var(--green-bg)] px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[var(--green)]">
          Submitted & Locked — No further edits allowed
        </div>
        <h1 className="display text-4xl mt-3">
          {check.machine_id} · {check.id}
        </h1>
        <div className="mt-3 flex flex-wrap gap-2 items-center">
          <ClassBadge value={check.machine_vehicle_class} />
          <StatusBadge value={check.overall_status} />
        </div>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-bold text-[var(--ink-soft)]">Submitted</dt>
            <dd>{formatDateTime(check.date_time)}</dd>
          </div>
          <div>
            <dt className="font-bold text-[var(--ink-soft)]">Inspection ID</dt>
            <dd>{check.id}</dd>
          </div>
          <div>
            <dt className="font-bold text-[var(--ink-soft)]">Driver</dt>
            <dd>{check.operator_name}</dd>
          </div>
          <div>
            <dt className="font-bold text-[var(--ink-soft)]">Machine / vehicle</dt>
            <dd>{vehicleLabel}</dd>
          </div>
          <div>
            <dt className="font-bold text-[var(--ink-soft)]">
              {check.machine_vehicle_class === "Plant" ? "Hours" : "Odometer"}
            </dt>
            <dd>
              {meterReading(
                check.machine_vehicle_class,
                check.engine_hours,
                check.engine_hours,
              )}
            </dd>
          </div>
          <div>
            <dt className="font-bold text-[var(--ink-soft)]">Overall status</dt>
            <dd>{check.overall_status}</dd>
          </div>
        </dl>
        {check.notes && <p className="mt-3">{check.notes}</p>}
      </div>

      {!pendingLocal && (
      <section className="yard-card p-5 space-y-3">
        <h2 className="display text-3xl">Would you like to send this as PDF?</h2>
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
          <button
            type="button"
            className="yard-btn yard-btn-primary flex-1"
            disabled={busy !== null}
            onClick={sendPdf}
          >
            {busy === "send" ? "Preparing PDF…" : "Send PDF"}
          </button>
          <button
            type="button"
            className="yard-btn yard-btn-dark flex-1"
            disabled={busy !== null}
            onClick={sharePdf}
          >
            {busy === "share" ? "Sharing…" : "Share PDF"}
          </button>
          <button
            type="button"
            className="yard-btn yard-btn-ghost flex-1"
            disabled={busy !== null}
            onClick={() => downloadPdf(check)}
          >
            Download PDF
          </button>
        </div>
        {banner && (
          <p className="rounded-xl bg-[var(--green-bg)] p-3 font-semibold text-[var(--green)]">
            {banner}
          </p>
        )}
        {error && (
          <p className="rounded-xl bg-[var(--red-bg)] p-3 font-bold text-[var(--red)]">
            {error}
          </p>
        )}
      </section>
      )}

      <div className="space-y-3">
        {check.items.map((item) => (
          <article key={item.id} className="yard-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[var(--ink-soft)]">
                  Item {item.item_order}
                </div>
                <h2 className="text-lg font-bold leading-snug">{item.check_item}</h2>
              </div>
              <StatusBadge value={item.result} />
            </div>
            {item.result === "Orange" && item.orange_note && (
              <p className="mt-3 rounded-xl bg-[var(--orange-bg)] p-3 text-[var(--orange)]">
                Watchlist: {item.orange_note}
              </p>
            )}
            {item.result === "Red" && (
              <div className="mt-3 rounded-xl bg-[var(--red-bg)] p-3 text-[var(--red)]">
                <div className="font-bold">{item.red_severity}</div>
                <p>{item.red_description}</p>
              </div>
            )}
            {item.photo_url && (item.result === "Red" || item.result === "Orange") && (
              <div className="mt-3">
                <PhotoThumb src={item.photo_url} onOpen={setLightbox} />
              </div>
            )}
          </article>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          href={operatorMode ? "/operator" : "/check"}
          className="yard-btn yard-btn-dark"
        >
          {operatorMode ? "Back to my vehicles" : "Start another check sheet"}
        </Link>
        <Link
          href={operatorMode ? "/operator" : "/operator"}
          className="yard-btn yard-btn-ghost"
        >
          {operatorMode ? "Start another check sheet" : "Back to my vehicles"}
        </Link>
      </div>
      <PhotoLightbox src={lightbox} onClose={() => setLightbox(null)} />
    </div>
  );
}
