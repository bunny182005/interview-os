import { cn } from "@/lib/cn";

const toneStyles: Record<string, string> = {
  neutral: "bg-base-800 text-slate-300 border-base-600",
  accent: "bg-accent-500/10 text-accent-400 border-accent-500/30",
  success: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
  warning: "bg-amber-500/10 text-amber-400 border-amber-500/30",
  danger: "bg-red-500/10 text-red-400 border-red-500/30",
};

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof toneStyles; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium capitalize", toneStyles[tone])}>
      {children}
    </span>
  );
}
