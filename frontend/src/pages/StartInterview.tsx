import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Building2, CheckCircle2, Circle, Globe, Loader2, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { interviewApi } from "@/api/endpoints";
import { extractErrorMessage } from "@/api/client";
import type { Resume } from "@/types";

const SUGGESTED_COMPANIES = [
  "Google", "Amazon", "Stripe", "Meta", "Netflix",
  "Microsoft", "Apple", "Anthropic", "Uber", "Airbnb",
];

// ── Research progress steps ───────────────────────────────────────────────────

interface Step {
  label: string;
  sublabel: string;
  durationMs: number;   // approximate time before next step appears
}

function buildSteps(company: string): Step[] {
  return [
    {
      label: "Analysing your resume",
      sublabel: "Building candidate profile…",
      durationMs: 1800,
    },
    {
      label: `Researching ${company} interviews`,
      sublabel: "Scanning Glassdoor, Reddit, LeetCode Discuss…",
      durationMs: 9000,
    },
    {
      label: "Structuring knowledge base",
      sublabel: "Extracting questions, coding patterns, LP principles…",
      durationMs: 4500,
    },
    {
      label: "Building personalised interview plan",
      sublabel: "Adapting stage order to company & role…",
      durationMs: 2500,
    },
    {
      label: "Generating your first question",
      sublabel: "Almost ready!",
      durationMs: 2000,
    },
  ];
}

function ResearchProgress({ company }: { company: string }) {
  const steps = buildSteps(company);
  const [activeStep, setActiveStep] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    let current = 0;
    const advance = () => {
      current += 1;
      if (current < steps.length) {
        setActiveStep(current);
        timerRef.current = setTimeout(advance, steps[current].durationMs);
      }
    };
    timerRef.current = setTimeout(advance, steps[0].durationMs);
    return () => clearTimeout(timerRef.current);
  }, []); // intentionally only fires once

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-8 rounded-2xl border border-white/8 bg-white/[0.03] p-6"
    >
      <div className="mb-4 flex items-center gap-2">
        <Globe className="h-4 w-4 text-accent-400 animate-pulse" />
        <span className="text-xs font-semibold uppercase tracking-wider text-accent-400">
          Researching {company}
        </span>
      </div>

      <div className="flex flex-col gap-4">
        {steps.map((step, i) => {
          const done = i < activeStep;
          const active = i === activeStep;

          return (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: i <= activeStep ? 1 : 0.3, x: 0 }}
              transition={{ delay: i * 0.06 }}
              className="flex items-start gap-3"
            >
              {/* Icon */}
              <div className="mt-0.5 shrink-0">
                {done ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : active ? (
                  <Loader2 className="h-4 w-4 animate-spin text-accent-400" />
                ) : (
                  <Circle className="h-4 w-4 text-slate-700" />
                )}
              </div>
              {/* Text */}
              <div>
                <p className={`text-sm font-medium ${done ? "text-slate-400 line-through" : active ? "text-slate-100" : "text-slate-600"}`}>
                  {step.label}
                </p>
                <AnimatePresence>
                  {active && (
                    <motion.p
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="mt-0.5 text-xs text-slate-500"
                    >
                      {step.sublabel}
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          );
        })}
      </div>

      <p className="mt-5 text-[11px] text-slate-600">
        This one-time research takes 10–20 s and makes every question company-specific.
      </p>
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function StartInterview() {
  const location = useLocation();
  const navigate = useNavigate();
  const resume = (location.state as { resume?: Resume } | null)?.resume;

  const [company, setCompany] = useState("");
  const [role, setRole] = useState("Software Engineer");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!resume) {
    return (
      <div className="mx-auto max-w-xl px-6 py-24 text-center">
        <p className="text-slate-400">Upload a resume first to start an interview.</p>
        <Button className="mt-6" onClick={() => navigate("/resume")}>
          Go to resume upload
        </Button>
      </div>
    );
  }

  const handleStart = async () => {
    if (!company.trim()) {
      setError("Pick or type a target company.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const { data } = await interviewApi.start({
        resume_id: resume.id,
        target_company: company.trim(),
        target_role: role.trim() || "Software Engineer",
      });
      navigate(`/interview/${data.id}`);
    } catch (err) {
      setError(extractErrorMessage(err));
      setLoading(false);   // restore form only on error
    }
    // Note: we intentionally leave loading=true on success so the screen
    // stays frozen while the browser navigates away.
  };

  return (
    <div className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="font-display text-3xl font-semibold">Where are you interviewing?</h1>
      <p className="mt-2 text-sm text-slate-400">
        The Company Research Agent will scrape interview intelligence and build
        a personalised question plan before your first question.
      </p>

      <AnimatePresence mode="wait">
        {!loading ? (
          <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Card className="mt-8">
              <div className="flex flex-col gap-5">
                <div>
                  <Input
                    label="Target company"
                    placeholder="Type any company name…"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleStart()}
                  />
                  <div className="mt-2 flex flex-wrap gap-2">
                    {SUGGESTED_COMPANIES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCompany(c)}
                        className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors ${
                          company === c
                            ? "border-accent-500/60 bg-accent-500/10 text-accent-400"
                            : "border-base-600 bg-base-900 text-slate-300 hover:border-accent-500/50 hover:text-accent-400"
                        }`}
                      >
                        <Building2 className="h-3 w-3" /> {c}
                      </button>
                    ))}
                  </div>
                </div>

                <Input
                  label="Target role"
                  placeholder="e.g. Senior Backend Engineer"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                />

                {error && <p className="text-sm text-red-400">{error}</p>}

                <Button size="lg" loading={loading} onClick={handleStart} className="mt-2">
                  <>
                    <Sparkles className="h-4 w-4" /> Start interview
                  </>
                </Button>
              </div>
            </Card>
          </motion.div>
        ) : (
          <motion.div key="progress" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <ResearchProgress company={company} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
