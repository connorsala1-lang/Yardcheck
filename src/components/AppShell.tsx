"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FeedbackModal } from "@/components/FeedbackModal";
import { pendingOutboxCount, startOutboxSync } from "@/lib/offline-sync";

const NAV = [
  { href: "/", label: "Today", short: "Today" },
  { href: "/fleet", label: "Fleet", short: "Fleet" },
  { href: "/defects", label: "Defects", short: "Defects" },
  { href: "/checks", label: "Check history", short: "History" },
  { href: "/drivers", label: "Drivers", short: "Drivers" },
];

const MORE = [
  { href: "/check", label: "Start a check" },
  { href: "/operator", label: "Operator Mode" },
  { href: "/compliance", label: "Fleet Compliance" },
  { href: "/checklists", label: "Checklist Manager" },
  { href: "/feedback", label: "Feedback inbox" },
  { href: "/costing", label: "Job costing" },
  { href: "/pricing", label: "Plans" },
  { href: "/settings", label: "Company settings" },
  { href: "/drivers", label: "Drivers" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [newFeedback, setNewFeedback] = useState(0);
  const [pendingSync, setPendingSync] = useState(0);
  const [syncNote, setSyncNote] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [companyLine, setCompanyLine] = useState("YardCheck");
  const loginPage = pathname === "/login";
  const operatorMode = pathname === "/operator" || pathname.startsWith("/operator/");
  const checking = pathname.startsWith("/operator/check/") || pathname.startsWith("/check");

  useEffect(() => {
    fetch("/api/company")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (data?.name) setCompanyLine([data.name, data.location].filter(Boolean).join(" · "));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (loginPage || operatorMode) return;
    fetch("/api/feedback", { credentials: "include" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (data?.counts?.NEW != null) setNewFeedback(Number(data.counts.NEW));
      })
      .catch(() => undefined);
  }, [loginPage, operatorMode, pathname]);

  useEffect(() => {
    if (loginPage) return;
    const driverId = window.localStorage.getItem("yc_driver_id") || undefined;
    pendingOutboxCount(driverId).then(setPendingSync).catch(() => undefined);
    return startOutboxSync((result) => {
      setPendingSync(result.pending);
      setNeedsLogin(result.needsLogin);
      if (result.sent > 0) setSyncNote("Sent to office");
    });
  }, [loginPage, operatorMode]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  if (loginPage) {
    return (
      <div className="min-h-screen bg-[var(--paper)]">
        <header className="bg-[var(--slate)] text-white px-4 py-4">
          <div className="display text-3xl leading-none text-[var(--amber-2)]">YARDCHECK</div>
          <div className="mt-1 text-sm text-white/70">{companyLine}</div>
        </header>
        <main className="px-4 py-6 sm:px-6">{children}</main>
      </div>
    );
  }

  if (operatorMode) {
    return (
      <div className="min-h-screen bg-[var(--paper)]">
        <header className="no-print sticky top-0 z-30 bg-[var(--slate)] text-white px-4 py-3 flex items-center justify-between gap-3">
          <Link href="/operator">
            <div className="display text-2xl leading-none text-[var(--amber-2)]">YARDCHECK</div>
            <div className="text-[11px] text-white/70">Operator Mode</div>
          </Link>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-[var(--amber)] px-2 py-1 text-xs font-extrabold text-[var(--ink)]">
              {pendingSync > 0 ? `${pendingSync} waiting to send` : "All sent"}
            </span>
            {syncNote && (
              <span className="rounded-full bg-[var(--green-bg)] px-2 py-1 text-xs font-extrabold text-[var(--green)]">
                {syncNote}
              </span>
            )}
            <button
              type="button"
              className="yard-btn yard-btn-primary !min-h-10 !py-2 text-sm"
              onClick={() => setFeedbackOpen(true)}
            >
              Feedback
            </button>
            <button
              type="button"
              className="yard-btn yard-btn-ghost !min-h-10 !py-2 text-sm !text-[var(--ink)]"
              onClick={signOut}
            >
              Sign out
            </button>
          </div>
        </header>
        {needsLogin && (
          <p className="mx-4 mt-3 rounded-xl bg-[var(--orange-bg)] p-3 font-bold text-[var(--orange)]">
            Your session expired. Sign in again to send the check saved on this phone.
          </p>
        )}
        <main className={`px-4 py-5 sm:px-6 max-w-3xl mx-auto ${checking ? "pb-10" : "pb-28"}`}>{children}</main>
        {!checking && (
          <nav className="no-print fixed bottom-0 inset-x-0 z-40 grid grid-cols-3 border-t border-white/10 bg-[var(--slate)] text-white pb-[env(safe-area-inset-bottom)]">
            {[
              ["/operator", "Check"],
              ["/operator/tickets", "Tickets"],
              ["/operator/me", "Me"],
            ].map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className={`py-4 text-center text-base font-bold ${pathname === href ? "text-[var(--amber-2)]" : "text-white"}`}
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
        <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      </div>
    );
  }

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="no-print hidden lg:flex lg:flex-col bg-[var(--slate)] text-white min-h-screen sticky top-0">
        <div className="px-6 py-6 border-b border-white/10">
          <Link href="/" className="block">
            <div className="display text-3xl leading-none text-[var(--amber-2)]">YARDCHECK</div>
            <div className="mt-2 text-sm text-white/70">{companyLine}</div>
          </Link>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`block rounded-xl px-4 py-3 font-semibold ${
                isActive(item.href)
                  ? "bg-white/15 text-white"
                  : "text-white/85 hover:bg-white/10"
              }`}
            >
              {item.label}
            </Link>
          ))}
          {MORE.filter((item) => item.href !== "/drivers").map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block rounded-xl px-4 py-3 font-semibold text-white/85 hover:bg-white/10"
            >
              {item.label}
              {item.href === "/feedback" && newFeedback > 0 ? ` (${newFeedback})` : ""}
            </Link>
          ))}
        </nav>
        <div className="p-4">
          <button
            type="button"
            className="yard-btn yard-btn-ghost w-full !text-[var(--ink)]"
            onClick={signOut}
          >
            Sign out
          </button>
        </div>
      </aside>

      <div className="min-w-0 pb-24 lg:pb-8">
        <header className="no-print sticky top-0 z-30 bg-[var(--slate)] text-white px-4 py-3 flex items-center justify-between gap-2">
          <Link href="/" className="lg:hidden">
            <div className="display text-2xl leading-none text-[var(--amber-2)]">YARDCHECK</div>
            <div className="text-[11px] text-white/70">{companyLine}</div>
          </Link>
          <div className="hidden lg:block text-sm text-white/70">Owner / workshop</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="yard-btn yard-btn-ghost !min-h-10 !py-2 text-sm !text-[var(--ink)]"
              onClick={() => setFeedbackOpen(true)}
            >
              Feedback
            </button>
            <button
              type="button"
              className="yard-btn yard-btn-primary !min-h-10 !py-2 text-sm"
              onClick={signOut}
            >
              Sign out
            </button>
          </div>
        </header>
        <main className="px-4 py-5 sm:px-6 lg:px-8 max-w-6xl">{children}</main>
        <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      </div>

      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--slate)] text-white border-t border-white/10">
        <div className="grid grid-cols-5">
          {NAV.slice(0, 4).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`py-3 text-center text-xs font-bold ${
                isActive(item.href) ? "text-[var(--amber-2)]" : "text-white/75"
              }`}
            >
              {item.short}
            </Link>
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen((open) => !open)}
            className="py-3 text-center text-xs font-bold text-white/75"
          >
            More{newFeedback > 0 ? ` (${newFeedback})` : ""}
          </button>
        </div>
        {moreOpen && (
          <div className="grid grid-cols-2 gap-2 p-3 border-t border-white/10 bg-[var(--slate-2)]">
            {MORE.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMoreOpen(false)}
                className="rounded-xl bg-white/5 px-3 py-3 text-sm font-semibold"
              >
                {item.label}
                {item.href === "/feedback" && newFeedback > 0 ? ` (${newFeedback})` : ""}
              </Link>
            ))}
            <button
              type="button"
              onClick={signOut}
              className="rounded-xl bg-white/5 px-3 py-3 text-left text-sm font-semibold"
            >
              Sign out
            </button>
          </div>
        )}
      </nav>
    </div>
  );
}
