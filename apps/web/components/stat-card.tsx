interface StatCardProps {
  label: string;
  value: number | string;
  hint?: string;
  tone?: "brand" | "emerald" | "amber" | "violet";
}

const TONES: Record<NonNullable<StatCardProps["tone"]>, string> = {
  brand: "bg-brand-50 text-brand-700",
  emerald: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-700",
  violet: "bg-violet-50 text-violet-700",
};

export function StatCard({ label, value, hint, tone = "brand" }: StatCardProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm text-slate-500">{label}</div>
          <div className="mt-2 text-3xl font-bold text-slate-900">{value}</div>
        </div>
        <span className={`grid h-10 w-10 place-items-center rounded-xl text-lg ${TONES[tone]}`}>
          ●
        </span>
      </div>
      {hint ? <div className="mt-3 text-xs text-slate-400">{hint}</div> : null}
    </div>
  );
}
