"use client";

import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PLANS } from "@/lib/types";

export default function PricingPage() {
  const [planId, setPlanId] = useState<(typeof PLANS)[number]["id"]>("yard-10");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("KPH Plant Hire");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [mode, setMode] = useState("demo");

  useEffect(() => {
    api<{ mode: string }>("/api/billing/subscribe")
      .then((data) => setMode(data.mode))
      .catch(() => setMode("demo"));
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      const data = await api<{ message: string }>("/api/billing/subscribe", {
        method: "POST",
        body: JSON.stringify({
          plan_id: planId,
          email,
          company_name: company,
        }),
      });
      setMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start subscription");
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
          YardCheck plans
        </p>
        <h1 className="display text-4xl sm:text-5xl">Simple monthly pricing</h1>
        <p className="mt-2 max-w-2xl text-[var(--ink-soft)]">
          Built for UK and Scottish plant hire yards. Pilot mode works without live Stripe keys, so
          the yard can subscribe and keep checking machines today.
        </p>
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        {PLANS.map((plan) => (
          <button
            key={plan.id}
            type="button"
            onClick={() => setPlanId(plan.id)}
            className={`yard-card p-5 text-left ${
              planId === plan.id ? "ring-4 ring-[var(--amber)]" : ""
            }`}
          >
            <div className="display text-3xl">{plan.name}</div>
            <div className="display text-5xl mt-2">£{plan.price_gbp}</div>
            <div className="font-bold">per month · up to {plan.machine_limit} machines</div>
            <p className="mt-2 text-sm text-[var(--ink-soft)]">{plan.blurb}</p>
          </button>
        ))}
      </div>
      <form onSubmit={onSubmit} className="yard-card p-5 space-y-3 max-w-xl">
        <h2 className="display text-3xl">Subscribe</h2>
        <p className="text-sm text-[var(--ink-soft)]">
          {mode === "demo"
            ? "Demo / pilot mode is on. Stripe Checkout is wired for later — no live keys required now."
            : "Stripe keys detected. The plan is recorded and ready for Checkout hand-off."}
        </p>
        <input
          className="yard-input"
          placeholder="Company name"
          value={company}
          onChange={(event) => setCompany(event.target.value)}
        />
        <input
          className="yard-input"
          type="email"
          placeholder="Billing email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        {error && <p className="font-bold text-[var(--red)]">{error}</p>}
        {message && <p className="font-bold text-[var(--green)]">{message}</p>}
        <button type="submit" className="yard-btn yard-btn-primary w-full">
          Start {PLANS.find((plan) => plan.id === planId)?.name} plan
        </button>
      </form>
    </div>
  );
}
