export function StatusBadge({
  value,
}: {
  value: string;
}) {
  const styles: Record<string, string> = {
    Green: "bg-[var(--green-bg)] text-[var(--green)]",
    Orange: "bg-[var(--orange-bg)] text-[var(--orange)]",
    Red: "bg-[var(--red-bg)] text-[var(--red)]",
    "In service": "bg-[var(--green-bg)] text-[var(--green)]",
    Stopped: "bg-[var(--red-bg)] text-[var(--red)]",
    Open: "bg-[var(--red-bg)] text-[var(--red)]",
    Resolved: "bg-[var(--green-bg)] text-[var(--green)]",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-extrabold uppercase tracking-wide ${
        styles[value] ?? "bg-slate-100 text-slate-700"
      }`}
    >
      {value}
    </span>
  );
}
