import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowUpRight, FileText, Target, TrendingUp } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { dashboardApi } from "@/api/endpoints";

const statusTone: Record<string, "neutral" | "accent" | "success"> = {
  planned: "neutral",
  in_progress: "accent",
  completed: "success",
};

export default function Dashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: () => dashboardApi.summary().then((r) => r.data),
  });

  return (
    <div className="mx-auto max-w-6xl px-6 py-12">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-400">Your interview practice at a glance.</p>
        </div>
        <Link to="/resume">
          <Button>
            New interview <ArrowUpRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Card>
          <div className="flex items-center gap-3 text-slate-400">
            <Target className="h-4 w-4" /> <span className="text-sm">Total interviews</span>
          </div>
          <p className="mt-3 font-display text-3xl font-semibold">{data?.total_interviews ?? "—"}</p>
        </Card>
        <Card>
          <div className="flex items-center gap-3 text-slate-400">
            <FileText className="h-4 w-4" /> <span className="text-sm">Completed</span>
          </div>
          <p className="mt-3 font-display text-3xl font-semibold">{data?.completed_interviews ?? "—"}</p>
        </Card>
        <Card>
          <div className="flex items-center gap-3 text-slate-400">
            <TrendingUp className="h-4 w-4" /> <span className="text-sm">Average score</span>
          </div>
          <p className="mt-3 font-display text-3xl font-semibold">
            {data?.average_score != null ? `${data.average_score}` : "—"}
          </p>
        </Card>
      </div>

      <div className="mt-10">
        <h2 className="font-display text-xl font-semibold">Recent interviews</h2>

        {isLoading && <p className="mt-4 text-sm text-slate-500">Loading…</p>}

        {!isLoading && (data?.recent_sessions.length ?? 0) === 0 && (
          <Card className="mt-4">
            <p className="text-sm text-slate-400">
              No interviews yet. Upload a resume and start your first practice loop.
            </p>
            <Link to="/resume">
              <Button className="mt-4" size="sm">
                Upload resume
              </Button>
            </Link>
          </Card>
        )}

        <div className="mt-4 flex flex-col gap-3">
          {data?.recent_sessions.map((s) => (
            <Link key={s.id} to={s.status === "completed" ? `/report/${s.id}` : `/interview/${s.id}`}>
              <Card className="flex items-center justify-between transition-colors hover:border-accent-500/40">
                <div>
                  <p className="font-medium text-slate-100">
                    {s.target_role} @ {s.target_company}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {new Date(s.created_at).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  {s.overall_score != null && (
                    <span className="font-display text-lg font-semibold text-accent-400">
                      {s.overall_score}
                    </span>
                  )}
                  <Badge tone={statusTone[s.status] ?? "neutral"}>{s.status.replace("_", " ")}</Badge>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
