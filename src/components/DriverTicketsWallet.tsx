"use client";

import { FormEvent, useEffect, useState } from "react";
import { PhotoLightbox, PhotoThumb } from "@/components/PhotoLightbox";
import { api, uploadPhoto } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { cacheJson, readCachedJson } from "@/lib/offline-store";
import { TICKET_TYPES, type Driver, type DriverTicket, type TicketStatus } from "@/lib/types";

const STATUS_STYLES: Record<TicketStatus, string> = {
  VALID: "bg-[var(--green-bg)] text-[var(--green)]",
  "EXPIRING SOON": "bg-[var(--orange-bg)] text-[var(--orange)]",
  EXPIRED: "bg-[var(--red-bg)] text-[var(--red)]",
};

type EmailResponse = {
  ok: boolean;
  mode: "device_share" | "resend";
  pdfUrl: string;
  to: string;
  subject: string;
  body: string;
};

async function fetchTicketsPdf(driverId: string): Promise<File> {
  const response = await fetch(`/api/drivers/${encodeURIComponent(driverId)}/tickets-pdf`, {
    credentials: "include",
  });
  if (!response.ok) throw new Error("Could not download the tickets PDF");
  const blob = await response.blob();
  return new File([blob], `yardcheck-tickets-${driverId}.pdf`, { type: "application/pdf" });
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

export function DriverTicketsWallet({
  driver,
  canManage = true,
}: {
  driver: Driver;
  canManage?: boolean;
}) {
  const [tickets, setTickets] = useState<DriverTicket[]>([]);
  const [error, setError] = useState("");
  const [ticketType, setTicketType] = useState<(typeof TICKET_TYPES)[number]>("CPCS");
  const [title, setTitle] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const savedEmail = driver.client_email?.trim() || "";
  const [email, setEmail] = useState(savedEmail);
  const [busy, setBusy] = useState<"send" | "share" | "download" | null>(null);
  const [banner, setBanner] = useState("");
  const [lightbox, setLightbox] = useState<string | null>(null);

  async function load(driverId: string) {
    try {
      const data = await api<{ tickets: DriverTicket[] }>(
        `/api/drivers/${encodeURIComponent(driverId)}/tickets`,
      );
      setTickets(data.tickets);
      await cacheJson(`tickets:${driverId}`, data.tickets);
    } catch (err) {
      const cached = await readCachedJson<DriverTicket[]>(`tickets:${driverId}`);
      if (cached) {
        setTickets(cached);
        setError("Showing tickets saved on this phone. Adding, deleting or emailing needs signal.");
        return;
      }
      throw err;
    }
  }

  useEffect(() => {
    load(driver.id).catch((err: Error) => setError(err.message));
    setEmail(driver.client_email?.trim() || "");
  }, [driver.id, driver.client_email]);

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setPhotoBusy(true);
    setError("");
    try {
      setPhotoUrl(await uploadPhoto(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Photo upload failed");
    } finally {
      setPhotoBusy(false);
    }
  }

  async function onAdd(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      await api(`/api/drivers/${encodeURIComponent(driver.id)}/tickets`, {
        method: "POST",
        body: JSON.stringify({
          ticket_type: ticketType,
          title,
          card_number: cardNumber,
          expiry_date: expiryDate,
          photo_path: photoUrl || null,
        }),
      });
      setTitle("");
      setCardNumber("");
      setExpiryDate("");
      setPhotoUrl("");
      await load(driver.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add ticket");
    }
  }

  async function removeTicket(ticket: DriverTicket) {
    setError("");
    try {
      await api(`/api/drivers/${encodeURIComponent(driver.id)}/tickets/${ticket.id}`, {
        method: "DELETE",
      });
      await load(driver.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete ticket");
    }
  }

  async function sendPdf() {
    setError("");
    setBanner("");
    const to = email.trim();
    if (!to) {
      setError("Enter the site agent email first");
      return;
    }
    setBusy("send");
    try {
      const result = await api<EmailResponse>(
        `/api/drivers/${encodeURIComponent(driver.id)}/tickets-email`,
        { method: "POST", body: JSON.stringify({ to }) },
      );
      if (result.mode === "resend") {
        setBanner(`Tickets PDF emailed to ${result.to}.`);
        return;
      }
      const file = await fetchTicketsPdf(driver.id);
      const shareResult = await sharePdfFile(file, result.subject, result.body).catch(
        () => "downloaded" as const,
      );
      if (shareResult === "downloaded") {
        window.location.href = `mailto:${encodeURIComponent(result.to)}?subject=${encodeURIComponent(
          result.subject,
        )}&body=${encodeURIComponent(result.body)}`;
      }
      setBanner(
        "Tickets PDF is ready to send from this phone. Share or attach the downloaded file in your email app. Adding a Resend API key on Render later enables 1-tap automatic server email.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the tickets PDF");
    } finally {
      setBusy(null);
    }
  }

  async function sharePdf() {
    setError("");
    setBanner("");
    setBusy("share");
    try {
      const file = await fetchTicketsPdf(driver.id);
      const result = await sharePdfFile(
        file,
        `YardCheck tickets · ${driver.name}`,
        `Tickets and certifications pack for ${driver.name}`,
      );
      setBanner(
        result === "shared"
          ? "Tickets PDF shared from this device."
          : "Tickets PDF downloaded. Attach it from your files if sharing is not available.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not share the tickets PDF");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="space-y-3">
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
          Driver wallet
        </p>
        <h2 className="display text-3xl">My Tickets & Certs</h2>
      </div>
      {error && <p className="font-bold text-[var(--red)]">{error}</p>}
      <div className="grid gap-3">
        {tickets.map((ticket) => (
          <article key={ticket.id} className="yard-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase text-[var(--ink-soft)]">
                  {ticket.ticket_type}
                </div>
                <h3 className="text-lg font-bold">{ticket.title}</h3>
                <p className="text-sm text-[var(--ink-soft)]">
                  {ticket.card_number || "No card number"} · Expires {formatDate(ticket.expiry_date)}
                </p>
              </div>
              <span
                className={`inline-flex rounded-full px-2.5 py-1 text-xs font-extrabold uppercase ${STATUS_STYLES[ticket.status]}`}
              >
                {ticket.status}
              </span>
            </div>
            {ticket.photo_path && (
              <div className="mt-3">
                <PhotoThumb src={ticket.photo_path} onOpen={setLightbox} />
              </div>
            )}
            {canManage && (
              <button
                type="button"
                className="yard-btn yard-btn-ghost !min-h-10 mt-3"
                onClick={() => removeTicket(ticket)}
              >
                Delete ticket
              </button>
            )}
          </article>
        ))}
        {tickets.length === 0 && (
          <p className="yard-card p-4 text-sm text-[var(--ink-soft)]">No tickets recorded yet.</p>
        )}
      </div>

      {canManage && (
        <form onSubmit={onAdd} className="yard-card p-4 space-y-3">
          <h3 className="display text-2xl">+ Add Ticket / Photo</h3>
          <label className="block text-sm font-bold">
            Ticket type
            <select
              className="yard-input mt-1"
              value={ticketType}
              onChange={(event) =>
                setTicketType(event.target.value as (typeof TICKET_TYPES)[number])
              }
            >
              {TICKET_TYPES.map((type) => (
                <option key={type}>{type}</option>
              ))}
            </select>
          </label>
          <input
            className="yard-input"
            placeholder="Qualification / category"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            required
          />
          <input
            className="yard-input"
            placeholder="Card number"
            value={cardNumber}
            onChange={(event) => setCardNumber(event.target.value)}
          />
          <label className="block text-sm font-bold">
            Expiry date
            <input
              type="date"
              className="yard-input mt-1"
              value={expiryDate}
              onChange={(event) => setExpiryDate(event.target.value)}
            />
          </label>
          <label className="block text-sm font-bold">
            Card photo
            <input
              className="mt-1 block w-full"
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(event) => onPhoto(event.target.files?.[0])}
            />
          </label>
          {photoBusy && <p className="text-sm">Uploading photo…</p>}
          {photoUrl && <PhotoThumb src={photoUrl} onOpen={setLightbox} />}
          <button type="submit" className="yard-btn yard-btn-primary w-full">
            Add ticket
          </button>
        </form>
      )}

      <section className="yard-card p-5 space-y-3">
        <h3 className="display text-3xl">Send My Tickets to Site Agent (PDF)</h3>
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
            {busy === "send" ? "Preparing PDF…" : "Send Tickets PDF"}
          </button>
          <button
            type="button"
            className="yard-btn yard-btn-dark flex-1"
            disabled={busy !== null}
            onClick={sharePdf}
          >
            {busy === "share" ? "Sharing…" : "Share PDF"}
          </button>
          <a
            className="yard-btn yard-btn-ghost flex-1"
            href={`/api/drivers/${encodeURIComponent(driver.id)}/tickets-pdf?download=1`}
          >
            Download PDF
          </a>
        </div>
        {banner && (
          <p className="rounded-xl bg-[var(--green-bg)] p-3 font-semibold text-[var(--green)]">
            {banner}
          </p>
        )}
      </section>
      <PhotoLightbox src={lightbox} onClose={() => setLightbox(null)} />
    </section>
  );
}
