import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Github,
  Loader2,
  RefreshCw,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react";
import {
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
} from "recharts";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { reportApi } from "@/api/endpoints";
import { extractErrorMessage } from "@/api/client";
import type {
  Report,
  QuestionAnalysis,
  WeaknessInsight,
  StrengthInsight,
  DailyImprovementPlan,
} from "@/types";

// ─── Config maps ──────────────────────────────────────────────────────────────

const recommendationTone: Record<string, "success" | "accent" | "warning" | "danger"> = {
  "Strong Hire": "success",
  Hire: "success",
  "Lean Hire": "accent",
  "No Hire": "warning",
  "Strong No Hire": "danger",
};

const severityTone: Record<string, "success" | "accent" | "warning" | "danger"> = {
  LOW: "accent",
  MEDIUM: "warning",
  HIGH: "danger",
};

const relevanceTone: Record<string, "success" | "accent" | "warning" | "danger" | "neutral"> = {
  DIRECTLY_RELEVANT: "success",
  PARTIALLY_RELEVANT: "accent",
  TANGENTIALLY_RELEVANT: "warning",
  IRRELEVANT: "danger",
  EMPTY: "neutral",
  SKIPPED: "neutral",
};

const relevanceLabel: Record<string, string> = {
  DIRECTLY_RELEVANT: "On-topic",
  PARTIALLY_RELEVANT: "Partial",
  TANGENTIALLY_RELEVANT: "Off-tangent",
  IRRELEVANT: "Off-topic",
  EMPTY: "Empty",
  SKIPPED: "Skipped",
};

function scoreColor(score: number): string {
  if (score >= 75) return "text-emerald-400";
  if (score >= 55) return "text-amber-400";
  if (score >= 35) return "text-orange-400";
  return "text-red-400";
}

function readinessColor(level: string): string {
  if (level.includes("Ready for challenging")) return "text-emerald-400";
  if (level.includes("Interview-ready")) return "text-accent-400";
  if (level.includes("focused")) return "text-amber-400";
  return "text-red-400";
}

function trendIcon(trend: string) {
  if (trend === "improving") return <TrendingUp className="h-4 w-4 text-emerald-400" />;
  if (trend === "declining") return <TrendingDown className="h-4 w-4 text-red-400" />;
  return null;
}

// ─── Section: Overall Score ────────────────────────────────────────────────────
function OverallScoreSection({ report }: { report: Report }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
      {/* Big score */}
      <Card className="sm:col-span-2">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Overall Score</p>
            <p className={`mt-1 font-display text-6xl font-bold ${scoreColor(report.overall_score)}`}>
              {Math.round(report.overall_score)}
              <span className="text-2xl text-slate-500">/100</span>
            </p>
            {report.performance_level && (
              <p className="mt-2 text-sm font-semibold text-slate-300">{report.performance_level}</p>
            )}
          </div>
          <Badge tone={recommendationTone[report.hiring_recommendation] ?? "neutral"}>
            {report.hiring_recommendation}
          </Badge>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-slate-400">
          {report.executive_summary || report.summary}
        </p>
      </Card>

      {/* Sub-scores */}
      <div className="flex flex-col gap-3">
        {[
          { label: "Technical", score: report.technical_score },
          { label: "Behavioral", score: report.behavioral_score },
          { label: "Communication", score: report.communication_score },
        ].map(({ label, score }) => (
          <Card key={label} className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">{label}</span>
              <span className={`font-semibold ${scoreColor(score)}`}>{Math.round(score)}</span>
            </div>
            <ProgressBar value={score} />
          </Card>
        ))}
      </div>
    </div>
  );
}

// ─── Section: Interview Readiness ─────────────────────────────────────────────
function ReadinessSection({ report }: { report: Report }) {
  if (!report.readiness_level) return null;
  const color = readinessColor(report.readiness_level);
  return (
    <Card>
      <div className="flex items-center gap-2">
        <Target className="h-4 w-4 text-accent-400" />
        <p className="text-sm font-semibold text-slate-200">Interview Readiness</p>
      </div>
      <div className="mt-4 flex items-end gap-4">
        <p className={`font-display text-4xl font-bold ${color}`}>
          {Math.round(report.readiness_score)}
          <span className="text-base text-slate-500">/100</span>
        </p>
        <div className="mb-1">
          <p className={`text-sm font-semibold ${color}`}>{report.readiness_level}</p>
        </div>
      </div>
      <div className="mt-3">
        <ProgressBar value={report.readiness_score} />
      </div>
      {report.readiness_explanation && (
        <p className="mt-3 text-xs leading-relaxed text-slate-400">{report.readiness_explanation}</p>
      )}
    </Card>
  );
}

// ─── Section: Readiness Radar ─────────────────────────────────────────────────
function RadarSection({ report }: { report: Report }) {
  const radarData = report.readiness_radar?.length
    ? report.readiness_radar.map((r) => ({ metric: r.axis, value: Math.round(r.score) }))
    : [
        { metric: "Technical", value: report.technical_score },
        { metric: "Behavioral", value: report.behavioral_score },
        { metric: "Communication", value: report.communication_score },
        { metric: "Overall", value: report.overall_score },
      ];

  return (
    <Card>
      <div className="flex items-center gap-2">
        <Brain className="h-4 w-4 text-accent-400" />
        <p className="text-sm font-semibold text-slate-200">AI Interview Readiness Radar</p>
      </div>
      <div className="mt-4 h-64">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={radarData} outerRadius="70%">
            <PolarGrid stroke="#242833" />
            <PolarAngleAxis dataKey="metric" tick={{ fill: "#94a3b8", fontSize: 10 }} />
            <Radar dataKey="value" stroke="#8b8bfa" fill="#6c63f7" fillOpacity={0.35} />
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

// ─── Section: Score Breakdown ─────────────────────────────────────────────────
function ScoreBreakdownSection({ report }: { report: Report }) {
  const items = report.score_breakdown?.length ? report.score_breakdown : [];
  if (!items.length) return null;
  return (
    <Card>
      <p className="text-sm font-semibold text-slate-200">Score Breakdown</p>
      <div className="mt-4 flex flex-col gap-4">
        {items.map((item) => (
          <div key={item.category}>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-medium text-slate-300">{item.category}</span>
              <span className={`font-semibold ${scoreColor(item.score)}`}>
                {Math.round(item.score)}/{item.max_score}
              </span>
            </div>
            <ProgressBar value={item.score} max={item.max_score} />
            {item.explanation && (
              <p className="mt-1 text-xs text-slate-500">{item.explanation}</p>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}

// ─── Section: Strengths ───────────────────────────────────────────────────────
function StrengthsSection({ report }: { report: Report }) {
  const strengths: StrengthInsight[] = report.strengths?.length ? report.strengths : [];
  const flatFallback: string[] = report.strengths_flat || [];

  if (!strengths.length && !flatFallback.length) return null;

  return (
    <Card>
      <div className="flex items-center gap-2 text-emerald-400">
        <TrendingUp className="h-4 w-4" />
        <p className="text-sm font-semibold">Strengths</p>
      </div>
      <div className="mt-3 flex flex-col gap-4">
        {strengths.length > 0
          ? strengths.map((s, i) => (
              <div key={i} className="border-l-2 border-emerald-500/30 pl-3">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-slate-200">{s.strength}</p>
                  {s.confidence > 0 && (
                    <span className="text-[10px] text-emerald-400">{s.confidence}% confidence</span>
                  )}
                </div>
                {s.evidence && (
                  <p className="mt-1 text-xs text-slate-400">{s.evidence}</p>
                )}
              </div>
            ))
          : flatFallback.map((s) => (
              <div key={s} className="flex items-start gap-2 text-sm text-slate-300">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 flex-none text-emerald-400" />
                {s}
              </div>
            ))}
      </div>
    </Card>
  );
}

// ─── Section: Weaknesses ─────────────────────────────────────────────────────
function WeaknessesSection({ report }: { report: Report }) {
  const weaknesses: WeaknessInsight[] = report.weaknesses?.length ? report.weaknesses : [];
  const flatFallback: string[] = report.weaknesses_flat || [];

  if (!weaknesses.length && !flatFallback.length) return null;

  return (
    <Card>
      <div className="flex items-center gap-2 text-red-400">
        <AlertTriangle className="h-4 w-4" />
        <p className="text-sm font-semibold">Where You Are Lagging</p>
      </div>
      <div className="mt-3 flex flex-col gap-4">
        {weaknesses.length > 0
          ? weaknesses.map((w, i) => (
              <div key={i} className="rounded-xl border border-base-700 bg-base-900/50 p-4">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-slate-200">{w.topic}</p>
                  <Badge tone={severityTone[w.severity] ?? "neutral"}>{w.severity}</Badge>
                  {w.current_level && (
                    <span className="text-xs text-slate-500">{w.current_level}</span>
                  )}
                </div>
                {w.evidence && (
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">
                    <span className="font-medium text-slate-300">Evidence: </span>
                    {w.evidence}
                  </p>
                )}
                {w.why_it_matters && (
                  <p className="mt-1 text-xs text-slate-500">
                    <span className="font-medium text-amber-400">Why it matters: </span>
                    {w.why_it_matters}
                  </p>
                )}
                {w.how_to_improve && (
                  <p className="mt-1 text-xs text-slate-500">
                    <span className="font-medium text-accent-400">How to improve: </span>
                    {w.how_to_improve}
                  </p>
                )}
              </div>
            ))
          : flatFallback.map((w) => (
              <div key={w} className="flex items-start gap-2 text-sm text-slate-300">
                <TrendingDown className="mt-0.5 h-3.5 w-3.5 flex-none text-amber-400" />
                {w}
              </div>
            ))}
      </div>
    </Card>
  );
}

// ─── Section: Highest-Impact Improvement ─────────────────────────────────────
function HighestImpactSection({ report }: { report: Report }) {
  const imp = report.highest_impact_improvement;
  if (!imp?.focus) return null;
  return (
    <Card className="border-accent-500/30 bg-accent-500/5">
      <div className="flex items-center gap-2 text-accent-400">
        <Zap className="h-4 w-4" />
        <p className="text-sm font-semibold">Your Highest-Impact Improvement</p>
      </div>
      <p className="mt-3 text-base font-semibold text-slate-100">Focus: {imp.focus}</p>
      {imp.why && (
        <p className="mt-2 text-sm leading-relaxed text-slate-400">{imp.why}</p>
      )}
      {imp.estimated_score_impact && (
        <p className="mt-3 text-xs text-accent-400">
          📈 Estimated impact: {imp.estimated_score_impact}
        </p>
      )}
      {imp.next_action && (
        <div className="mt-3 rounded-lg bg-accent-500/10 border border-accent-500/20 p-3">
          <p className="text-xs font-semibold text-accent-300">Next action</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">{imp.next_action}</p>
        </div>
      )}
    </Card>
  );
}

// ─── Section: Question-by-Question ───────────────────────────────────────────
function QuestionAnalysisSection({ report }: { report: Report }) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const analyses: QuestionAnalysis[] = report.question_analyses || [];
  if (!analyses.length) return null;

  return (
    <Card>
      <p className="text-sm font-semibold text-slate-200">Question-by-Question Analysis</p>
      <div className="mt-4 flex flex-col gap-3">
        {analyses.map((qa) => {
          const isOpen = expanded === qa.question_number;
          const relLabel = relevanceLabel[qa.relevance_classification] ?? qa.relevance_classification;
          const relTone = relevanceTone[qa.relevance_classification] ?? "neutral";
          return (
            <div key={qa.question_number} className="rounded-xl border border-base-700 overflow-hidden">
              <button
                className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-base-800/50 transition-colors"
                onClick={() => setExpanded(isOpen ? null : qa.question_number)}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex-none text-xs font-semibold text-slate-500">Q{qa.question_number}</span>
                  <span className="text-sm text-slate-200 truncate">{qa.question}</span>
                </div>
                <div className="flex items-center gap-2 flex-none ml-3">
                  <Badge tone={relTone}>{relLabel}</Badge>
                  <span className={`text-sm font-bold ${scoreColor(qa.score)}`}>{Math.round(qa.score)}</span>
                  {isOpen ? (
                    <ChevronUp className="h-3.5 w-3.5 text-slate-500" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="px-4 pb-4 border-t border-base-700 pt-3 space-y-3">
                  {qa.candidate_answer && (
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-slate-500 mb-1">Your Answer</p>
                      <p className="text-xs leading-relaxed text-slate-400 italic">"{qa.candidate_answer}"</p>
                    </div>
                  )}
                  {qa.what_you_did_well && (
                    <div className="rounded-lg bg-emerald-500/5 border border-emerald-500/15 p-3">
                      <p className="text-[10px] uppercase tracking-wide text-emerald-400 mb-1">What you did well</p>
                      <p className="text-xs text-slate-300">{qa.what_you_did_well}</p>
                    </div>
                  )}
                  {qa.what_was_missing && (
                    <div className="rounded-lg bg-amber-500/5 border border-amber-500/15 p-3">
                      <p className="text-[10px] uppercase tracking-wide text-amber-400 mb-1">What was missing</p>
                      <p className="text-xs text-slate-300">{qa.what_was_missing}</p>
                    </div>
                  )}
                  {qa.why_points_were_lost && (
                    <div className="rounded-lg bg-red-500/5 border border-red-500/15 p-3">
                      <p className="text-[10px] uppercase tracking-wide text-red-400 mb-1">Why points were lost</p>
                      <p className="text-xs text-slate-300">{qa.why_points_were_lost}</p>
                    </div>
                  )}
                  {qa.how_to_improve && (
                    <div className="rounded-lg bg-accent-500/5 border border-accent-500/15 p-3">
                      <p className="text-[10px] uppercase tracking-wide text-accent-400 mb-1">How to improve</p>
                      <p className="text-xs text-slate-300">{qa.how_to_improve}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

// ─── Section: Performance Timeline ───────────────────────────────────────────
function PerformanceTimelineSection({ report }: { report: Report }) {
  const timeline = report.performance_timeline || [];
  if (timeline.length < 2) return null;

  const chartData = timeline.map((t) => ({
    name: `Q${t.question_number}`,
    score: Math.round(t.score),
    followup: t.is_followup,
  }));

  return (
    <Card>
      <div className="flex items-center gap-2">
        <TrendingUp className="h-4 w-4 text-accent-400" />
        <p className="text-sm font-semibold text-slate-200">Interview Performance Timeline</p>
      </div>
      <div className="mt-4 h-48">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#242833" />
            <XAxis dataKey="name" tick={{ fill: "#64748b", fontSize: 10 }} />
            <YAxis domain={[0, 100]} tick={{ fill: "#64748b", fontSize: 10 }} />
            <Tooltip
              contentStyle={{ background: "#111318", border: "1px solid #2d3248", borderRadius: 8 }}
              labelStyle={{ color: "#94a3b8" }}
              itemStyle={{ color: "#8b8bfa" }}
            />
            <ReferenceLine y={50} stroke="#374151" strokeDasharray="4 4" />
            <Line
              type="monotone"
              dataKey="score"
              stroke="#8b8bfa"
              strokeWidth={2}
              dot={{ fill: "#6c63f7", r: 3 }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

// ─── Section: Answer Pattern ─────────────────────────────────────────────────
function AnswerPatternSection({ report }: { report: Report }) {
  const ap = report.answer_pattern;
  const pi = report.performance_insights;
  if (!ap?.primary_style && !pi?.overall_pattern) return null;
  return (
    <Card>
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-accent-400" />
        <p className="text-sm font-semibold text-slate-200">Your Answer Pattern</p>
      </div>
      {ap?.primary_style && (
        <div className="mt-3">
          <p className="text-xs text-slate-500">Primary style</p>
          <p className="text-base font-semibold text-slate-100 mt-1">{ap.primary_style}</p>
        </div>
      )}
      {pi && (
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { label: "Strongest area", value: pi.strongest_pattern },
            { label: "Weakest area", value: pi.weakest_pattern },
            { label: "Follow-up performance", value: pi.follow_up_performance },
            { label: "Trend", value: pi.trend, icon: trendIcon(pi.trend) },
          ].map(
            ({ label, value, icon }) =>
              value ? (
                <div key={label} className="rounded-lg bg-base-800/60 p-3">
                  <p className="text-[10px] uppercase tracking-wide text-slate-500">{label}</p>
                  <div className="mt-1 flex items-center gap-1 text-xs text-slate-300">
                    {icon}
                    {value}
                  </div>
                </div>
              ) : null
          )}
        </div>
      )}
      {ap?.positive_effect && (
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-lg bg-emerald-500/5 border border-emerald-500/15 p-3">
            <p className="text-[10px] uppercase tracking-wide text-emerald-400">Positive effect</p>
            <p className="mt-1 text-xs text-slate-300">{ap.positive_effect}</p>
          </div>
          <div className="rounded-lg bg-amber-500/5 border border-amber-500/15 p-3">
            <p className="text-[10px] uppercase tracking-wide text-amber-400">Risk</p>
            <p className="mt-1 text-xs text-slate-300">{ap.risk}</p>
          </div>
        </div>
      )}
      {ap?.recommendation && (
        <p className="mt-3 text-xs text-slate-400">
          <span className="font-medium text-accent-400">Recommendation: </span>
          {ap.recommendation}
        </p>
      )}
    </Card>
  );
}

// ─── Section: 7-Day Plan ─────────────────────────────────────────────────────
function SevenDayPlanSection({ report }: { report: Report }) {
  const plan: DailyImprovementPlan[] = report.seven_day_plan || [];
  const flatFallback: string[] = report.learning_plan || [];

  if (!plan.length && !flatFallback.length) return null;

  return (
    <Card>
      <div className="flex items-center gap-2">
        <BookOpen className="h-4 w-4 text-accent-400" />
        <p className="text-sm font-semibold text-slate-200">Your Personalized 7-Day Improvement Plan</p>
      </div>
      <div className="mt-4 flex flex-col gap-3">
        {plan.length > 0
          ? plan.map((day) => (
              <div key={day.day} className="rounded-xl border border-base-700 p-4">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-accent-500/15 px-2.5 py-0.5 text-xs font-bold text-accent-400">
                    Day {day.day}
                  </span>
                  <p className="text-sm font-semibold text-slate-200">{day.topic}</p>
                </div>
                {day.goal && (
                  <p className="mt-2 text-xs text-slate-400">
                    <span className="font-medium text-slate-300">Goal: </span>
                    {day.goal}
                  </p>
                )}
                {day.practice_task && (
                  <p className="mt-1 text-xs text-slate-400">
                    <span className="font-medium text-accent-400">Practice: </span>
                    {day.practice_task}
                  </p>
                )}
                {day.expected_outcome && (
                  <p className="mt-1 text-xs text-emerald-400/80">
                    <span className="font-medium">Outcome: </span>
                    {day.expected_outcome}
                  </p>
                )}
              </div>
            ))
          : flatFallback.map((item, i) => (
              <div key={i} className="flex items-start gap-2 text-sm text-slate-300">
                <ArrowRight className="mt-0.5 h-3.5 w-3.5 flex-none text-accent-400" />
                {item}
              </div>
            ))}
      </div>
    </Card>
  );
}

// ─── Section: GitHub Project Confidence ──────────────────────────────────────
function GitHubInsightsSection({ report }: { report: Report }) {
  const gh = report.github_project_insights;
  if (!gh) return null;
  return (
    <Card>
      <div className="flex items-center gap-2">
        <Github className="h-4 w-4 text-slate-400" />
        <p className="text-sm font-semibold text-slate-200">Project Claim Confidence</p>
        {gh.credibility_score != null && (
          <span className={`ml-auto text-sm font-bold ${scoreColor(gh.credibility_score)}`}>
            {gh.credibility_score}/100
          </span>
        )}
      </div>
      {gh.summary && (
        <p className="mt-3 text-xs leading-relaxed text-slate-400">{gh.summary}</p>
      )}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        {gh.verified_claims.length > 0 && (
          <div>
            <p className="text-[10px] uppercase tracking-wide text-emerald-400 mb-1">Verified claims</p>
            {gh.verified_claims.map((c) => (
              <p key={c} className="text-xs text-slate-300 flex items-start gap-1">
                <CheckCircle2 className="mt-0.5 h-3 w-3 flex-none text-emerald-400" /> {c}
              </p>
            ))}
          </div>
        )}
        {gh.partial_claims.length > 0 && (
          <div>
            <p className="text-[10px] uppercase tracking-wide text-amber-400 mb-1">Partially verified</p>
            {gh.partial_claims.map((c) => (
              <p key={c} className="text-xs text-slate-300">• {c}</p>
            ))}
          </div>
        )}
        {gh.claims_needing_explanation.length > 0 && (
          <div>
            <p className="text-[10px] uppercase tracking-wide text-red-400 mb-1">Needs better explanation</p>
            {gh.claims_needing_explanation.map((c) => (
              <p key={c} className="text-xs text-slate-300">• {c}</p>
            ))}
          </div>
        )}
        {gh.likely_interview_topics.length > 0 && (
          <div>
            <p className="text-[10px] uppercase tracking-wide text-accent-400 mb-1">Likely interview topics</p>
            {gh.likely_interview_topics.map((c) => (
              <p key={c} className="text-xs text-slate-300">• {c}</p>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

// ─── Main Report Page ─────────────────────────────────────────────────────────
export default function ReportPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  const { data: report, isLoading, error, refetch } = useQuery({
    queryKey: ["report", sessionId],
    queryFn: () => reportApi.get(sessionId!).then((r) => r.data),
    enabled: !!sessionId,
    retry: 1,
  });

  // ── Loading state
  if (isLoading) {
    return (
      <div className="flex h-[70vh] flex-col items-center justify-center gap-4 text-center">
        <Loader2 className="h-7 w-7 animate-spin text-accent-400" />
        <p className="text-sm font-medium text-slate-300">
          Generating your personalized AI interview report…
        </p>
        <p className="text-xs text-slate-500">This may take up to 30 seconds</p>
      </div>
    );
  }

  // ── Error / not-found state
  if (error || !report) {
    const message = error ? extractErrorMessage(error) : "Your interview report is not available yet.";
    const isNotYet = message.toLowerCase().includes("not generated") || message.toLowerCase().includes("not available");
    return (
      <div className="mx-auto max-w-xl px-6 py-24 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-amber-400" />
        <p className="mt-4 text-base font-semibold text-slate-200">
          {isNotYet ? "Report not available yet" : "Could not load report"}
        </p>
        <p className="mt-2 text-sm text-slate-400">{message}</p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Button variant="secondary" onClick={() => refetch()}>
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </Button>
          <Button onClick={() => navigate("/dashboard")}>Go to dashboard</Button>
        </div>
      </div>
    );
  }

  // ── Report available
  return (
    <div className="mx-auto max-w-4xl px-6 py-14">
      {/* Page header */}
      <div className="mb-8">
        <p className="text-sm text-slate-500">
          Generated {new Date(report.created_at).toLocaleDateString()}
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold">Your Interview Report</h1>
      </div>

      <div className="flex flex-col gap-6">
        {/* 1. Overall Score */}
        <OverallScoreSection report={report} />

        {/* 2. Interview Readiness */}
        <ReadinessSection report={report} />

        {/* 3. Readiness Radar */}
        <RadarSection report={report} />

        {/* 4. Score Breakdown */}
        <ScoreBreakdownSection report={report} />

        {/* 5. Strengths */}
        <StrengthsSection report={report} />

        {/* 6. Where You Are Lagging */}
        <WeaknessesSection report={report} />

        {/* 7. Highest-Impact Improvement */}
        <HighestImpactSection report={report} />

        {/* 8. Question-by-Question */}
        <QuestionAnalysisSection report={report} />

        {/* 9. Performance Timeline */}
        <PerformanceTimelineSection report={report} />

        {/* 10. Answer Pattern */}
        <AnswerPatternSection report={report} />

        {/* 11. 7-Day Plan */}
        <SevenDayPlanSection report={report} />

        {/* 12. GitHub Project Confidence */}
        <GitHubInsightsSection report={report} />
      </div>

      {/* Bottom nav */}
      <div className="mt-10 flex justify-center">
        <Button variant="secondary" onClick={() => navigate("/dashboard")}>
          Back to dashboard
        </Button>
      </div>
    </div>
  );
}
