import { requireOffice } from "@/lib/auth-guard";
import { createSubscription, latestSubscription } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import { PLANS } from "@/lib/types";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  return jsonOk({
    plans: PLANS,
    subscription: latestSubscription(),
    stripe_configured: Boolean(process.env.STRIPE_SECRET_KEY),
    mode: process.env.STRIPE_SECRET_KEY ? "stripe" : "demo",
  });
}

export async function POST(request: Request) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const body = await request.json();
  const plan = PLANS.find((item) => item.id === body.plan_id);
  if (!plan) return jsonError("Choose a plan");
  const email = String(body.email ?? "").trim();
  if (!email || !email.includes("@")) return jsonError("Enter a billing email");

  const stripeReady = Boolean(process.env.STRIPE_SECRET_KEY);
  const subscription = createSubscription({
    plan_id: plan.id,
    email,
    company_name: body.company_name ? String(body.company_name).trim() : undefined,
    mode: stripeReady ? "stripe-ready" : "demo",
    status: stripeReady ? "pending_stripe" : "pilot_active",
  });

  return jsonOk({
    subscription,
    plan,
    mode: stripeReady ? "stripe-ready" : "demo",
    message: stripeReady
      ? "Stripe keys are present. This pilot records the plan locally and is ready to hand off to Checkout."
      : "Pilot mode is active. No live Stripe keys are required — your plan is saved and the yard can keep working.",
  });
}
