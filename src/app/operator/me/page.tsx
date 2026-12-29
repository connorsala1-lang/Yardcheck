"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FeedbackModal } from "@/components/FeedbackModal";
import { api } from "@/lib/api";
import { listOutbox } from "@/lib/offline-store";
import type { Driver } from "@/lib/types";

export default function OperatorMePage() {
  const router = useRouter();
  const [driver, setDriver] = useState<Driver | null>(null);
  const [waiting, setWaiting] = useState(0);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  useEffect(() => {
    api<{ driver: Driver | null }>("/api/auth/me").then((data) => {
      setDriver(data.driver);
      if (data.driver) listOutbox(data.driver.id).then((rows) => setWaiting(rows.length));
    });
  }, []);

  async function signOut() {
    if (waiting > 0 && !window.confirm("You still have checks waiting to send. Sign out anyway?")) return;
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  return (
    <div className="space-y-4">
      <h1 className="display text-4xl">{driver?.name ?? "Me"}</h1>
      {driver && <p>{driver.primary_site} · {driver.tickets_certs}</p>}
      <Link href="/operator/me/checks" className="yard-btn yard-btn-dark w-full">My past checks</Link>
      <p className="yard-card p-4 font-bold">{waiting} waiting to send</p>
      <button type="button" className="yard-btn yard-btn-primary w-full" onClick={() => setFeedbackOpen(true)}>
        Send feedback
      </button>
      <button type="button" className="yard-btn yard-btn-ghost w-full" onClick={signOut}>Sign out</button>
      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
}
