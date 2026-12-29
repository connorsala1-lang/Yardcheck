"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FeedbackModal } from "@/components/FeedbackModal";
import { api } from "@/lib/api";
import { listOutbox, type OutboxItem } from "@/lib/offline-store";
import { syncOutbox } from "@/lib/offline-sync";
import type { Driver } from "@/lib/types";

export default function OperatorMePage() {
  const router = useRouter();
  const [driver, setDriver] = useState<Driver | null>(null);
  const [waiting, setWaiting] = useState<OutboxItem[]>([]);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [retryNote, setRetryNote] = useState("");

  async function refresh(driverId: string) {
    setWaiting(await listOutbox(driverId));
  }

  useEffect(() => {
    api<{ driver: Driver | null }>("/api/auth/me").then((data) => {
      setDriver(data.driver);
      if (data.driver) refresh(data.driver.id);
    });
  }, []);

  async function retry() {
    if (!driver) return;
    setRetryNote("Sending…");
    const result = await syncOutbox(driver.id);
    await refresh(driver.id);
    setRetryNote(result.pending ? "Some checks still could not send." : "All checks sent.");
  }

  async function signOut() {
    if (waiting.length > 0 && !window.confirm("You still have checks waiting to send. Sign out anyway?")) return;
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  return (
    <div className="space-y-4">
      <h1 className="display text-4xl">{driver?.name ?? "Me"}</h1>
      {driver && <p>{driver.primary_site} · {driver.tickets_certs}</p>}
      <Link href="/operator/me/checks" className="yard-btn yard-btn-dark w-full">My past checks</Link>
      <section className="yard-card p-4 space-y-3">
        <h2 className="font-bold">Checks waiting to send</h2>
        {waiting.length === 0 && <p>None waiting.</p>}
        {waiting.map((item) => (
          <div key={item.id} className="rounded-xl bg-[#f7f1e4] p-3">
            <div className="font-bold">{item.payload.machine_id}</div>
            <div>{item.lastError || (item.status === "needs_login" ? "Sign in again to send" : "Waiting to send")}</div>
          </div>
        ))}
        {waiting.length > 0 && (
          <button type="button" className="yard-btn yard-btn-primary w-full" onClick={retry}>
            Retry
          </button>
        )}
        {retryNote && <p className="font-bold">{retryNote}</p>}
      </section>
      <button type="button" className="yard-btn yard-btn-primary w-full" onClick={() => setFeedbackOpen(true)}>
        Send feedback
      </button>
      <button type="button" className="yard-btn yard-btn-ghost w-full" onClick={signOut}>Sign out</button>
      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
}
