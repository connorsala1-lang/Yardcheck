"use client";

import { useEffect, useState } from "react";
import { DriverTicketsWallet } from "@/components/DriverTicketsWallet";
import { api } from "@/lib/api";
import type { Driver } from "@/lib/types";

export default function OperatorTicketsPage() {
  const [driver, setDriver] = useState<Driver | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ driver: Driver | null }>("/api/auth/me")
      .then((data) => setDriver(data.driver))
      .catch((err: Error) => setError(err.message));
  }, []);
  if (error) return <p className="font-bold text-[var(--red)]">{error}</p>;
  if (!driver) return <p>Loading tickets…</p>;
  return <DriverTicketsWallet driver={driver} />;
}
