"use client";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { postLoginPath } from "@/lib/return-to";

export default function LoginPage() {
  return (
    <Suspense fallback={<p className="text-sm font-bold">Loading sign in…</p>}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<"driver" | "office">("driver");
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          tab === "driver"
            ? { mode: "driver", email, pin }
            : { mode: "office", email, password },
        ),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not sign in");
      const returnTo = searchParams.get("returnTo") || searchParams.get("next");
      router.replace(postLoginPath(data.user?.role === "driver" ? "driver" : "office", returnTo));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
          YardCheck
        </p>
        <h1 className="display text-4xl">Sign in</h1>
        <p className="mt-2 text-[var(--ink-soft)]">
          Drivers use their work email and 4-digit PIN. Office staff use their owner login.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={`yard-btn ${tab === "driver" ? "yard-btn-dark" : "yard-btn-ghost"}`}
          onClick={() => setTab("driver")}
        >
          Driver Login
        </button>
        <button
          type="button"
          className={`yard-btn ${tab === "office" ? "yard-btn-dark" : "yard-btn-ghost"}`}
          onClick={() => setTab("office")}
        >
          Owner / Office Login
        </button>
      </div>
      <form onSubmit={onSubmit} className="yard-card p-5 space-y-3">
        <label className="block text-sm font-bold">
          Email
          <input
            className="yard-input mt-1"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder={tab === "driver" ? "gavin@kph.co.uk" : "office@kph.co.uk"}
            required
          />
        </label>
        {tab === "driver" ? (
          <label className="block text-sm font-bold">
            4-digit PIN
            <input
              className="yard-input mt-1"
              type="password"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{4}"
              maxLength={4}
              value={pin}
              onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
              required
            />
          </label>
        ) : (
          <label className="block text-sm font-bold">
            Password
            <input
              className="yard-input mt-1"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
        )}
        {error && <p className="font-bold text-[var(--red)]">{error}</p>}
        <button type="submit" className="yard-btn yard-btn-primary w-full" disabled={busy}>
          {busy
            ? "Signing in…"
            : tab === "driver"
              ? "Sign in as Driver"
              : "Sign in to Office"}
        </button>
      </form>
    </div>
  );
}
