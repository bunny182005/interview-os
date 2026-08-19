import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  FileUp,
  Loader2,
  ArrowRight,
  CheckCircle2,
  Github,
  AlertTriangle,
  XCircle,
  ShieldCheck,
  ExternalLink,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { resumeApi } from "@/api/endpoints";
import { extractErrorMessage } from "@/api/client";
import type { GithubValidation, GithubValidationEntry, Resume } from "@/types";

// ─── Status config ──────────────────────────────────────────────────────────
const STATUS_CONFIG: Record<
  GithubValidationEntry["status"],
  { label: string; icon: React.ReactNode; tone: "success" | "accent" | "warning" | "danger" }
> = {
  verified: {
    label: "Verified",
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
    tone: "success",
  },
  partial: {
    label: "Partial",
    icon: <AlertTriangle className="h-3.5 w-3.5" />,
    tone: "warning",
  },
  inconsistent: {
    label: "Inconsistent",
    icon: <XCircle className="h-3.5 w-3.5" />,
    tone: "danger",
  },
  not_found: {
    label: "Not Found",
    icon: <XCircle className="h-3.5 w-3.5" />,
    tone: "danger",
  },
};

// ─── Credibility score colour ────────────────────────────────────────────────
function credibilityColor(score: number): string {
  if (score >= 75) return "text-emerald-400";
  if (score >= 45) return "text-amber-400";
  return "text-red-400";
}

// ─── GitHub Validation Panel ─────────────────────────────────────────────────
function GithubValidationPanel({ validation }: { validation: GithubValidation }) {
  const { github_username, github_profile_url, validation: entries, overall_verdict, credibility_score } = validation;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-5 border-t border-base-700 pt-5"
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Github className="h-4 w-4 text-slate-400" />
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            GitHub Validation
          </p>
        </div>
        {github_username && (
          <a
            href={github_profile_url ?? "#"}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 text-xs text-accent-400 hover:text-accent-300 transition-colors"
          >
            @{github_username}
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>

      {/* Credibility score */}
      {credibility_score !== null && credibility_score !== undefined && (
        <div className="mt-3 flex items-center gap-3">
          <ShieldCheck className={`h-5 w-5 ${credibilityColor(credibility_score)}`} />
          <div>
            <p className="text-xs text-slate-500">Credibility Score</p>
            <p className={`text-xl font-bold font-display ${credibilityColor(credibility_score)}`}>
              {credibility_score}
              <span className="text-xs font-normal text-slate-500">/100</span>
            </p>
          </div>
        </div>
      )}

      {/* Overall verdict */}
      {overall_verdict && (
        <p className="mt-3 text-xs leading-relaxed text-slate-400">{overall_verdict}</p>
      )}

      {/* Per-project entries */}
      {entries.length > 0 && (
        <div className="mt-4 flex flex-col gap-3">
          {entries.map((entry, i) => {
            const cfg = STATUS_CONFIG[entry.status] ?? STATUS_CONFIG.partial;
            return (
              <div key={i} className="rounded-xl border border-base-700 bg-base-900/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-200">{entry.project_name}</p>
                  <Badge tone={cfg.tone}>
                    <span className="flex items-center gap-1">
                      {cfg.icon}
                      {cfg.label}
                    </span>
                  </Badge>
                </div>

                {entry.repo_url && (
                  <a
                    href={entry.repo_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 flex items-center gap-1 text-xs text-accent-400 hover:text-accent-300 transition-colors"
                  >
                    <Github className="h-3 w-3" />
                    {entry.repo_url.replace("https://github.com/", "")}
                  </a>
                )}

                {entry.notes && (
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">{entry.notes}</p>
                )}

                {entry.missing_technologies.length > 0 && (
                  <div className="mt-2">
                    <p className="text-[10px] uppercase tracking-wide text-slate-500">Missing</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {entry.missing_technologies.map((t) => (
                        <span key={t} className="rounded-full bg-red-500/10 px-2 py-0.5 text-[10px] text-red-400">
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {entry.verified_technologies.length > 0 && (
                  <div className="mt-2">
                    <p className="text-[10px] uppercase tracking-wide text-slate-500">Verified</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {entry.verified_technologies.map((t) => (
                        <span key={t} className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-400">
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* No GitHub detected */}
      {!github_username && (
        <p className="mt-3 text-xs text-slate-500">
          No GitHub profile URL was found in the resume. Add your GitHub URL to enable
          automatic project verification.
        </p>
      )}
    </motion.div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function ResumeUpload() {
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resume, setResume] = useState<Resume | null>(null);

  // GitHub validation polling state
  const [githubValidation, setGithubValidation] = useState<GithubValidation | null>(null);
  const [validationPending, setValidationPending] = useState(false);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const navigate = useNavigate();

  // Start polling once a resume is uploaded
  useEffect(() => {
    if (!resume) return;

    setValidationPending(true);
    let attempts = 0;
    const MAX_ATTEMPTS = 24; // 24 × 5 s = 2 min

    pollIntervalRef.current = setInterval(async () => {
      attempts++;
      try {
        const { data } = await resumeApi.getGithubValidation(resume.id);
        if (data.status === "complete" && data.data) {
          setGithubValidation(data.data);
          setValidationPending(false);
          clearInterval(pollIntervalRef.current!);
        } else if (attempts >= MAX_ATTEMPTS) {
          // Timed out — stop polling gracefully
          setValidationPending(false);
          clearInterval(pollIntervalRef.current!);
        }
      } catch {
        setValidationPending(false);
        clearInterval(pollIntervalRef.current!);
      }
    }, 5000);

    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [resume]);

  const handleFile = useCallback(async (file: File) => {
    setError(null);
    setUploading(true);
    setGithubValidation(null);
    setValidationPending(false);
    try {
      const { data } = await resumeApi.upload(file);
      setResume(data);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setUploading(false);
    }
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="font-display text-3xl font-semibold">Upload your resume</h1>
      <p className="mt-2 text-sm text-slate-400">
        The Resume Intelligence Agent extracts your skills, projects, and experience so
        every question is grounded in what you actually built. The GitHub Validation Agent
        then automatically verifies your project claims.
      </p>

      {!resume && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleFile(file);
          }}
          className={`mt-8 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-16 text-center transition-colors ${
            dragActive ? "border-accent-500 bg-accent-500/5" : "border-base-600 bg-base-900/40"
          }`}
        >
          {uploading ? (
            <>
              <Loader2 className="h-8 w-8 animate-spin text-accent-400" />
              <p className="mt-4 text-sm text-slate-400">
                Parsing your resume and extracting your candidate profile…
              </p>
            </>
          ) : (
            <>
              <FileUp className="h-8 w-8 text-slate-500" />
              <p className="mt-4 text-sm text-slate-300">Drag and drop your resume PDF here</p>
              <p className="mt-1 text-xs text-slate-500">or</p>
              <label className="mt-3 cursor-pointer">
                <span className="rounded-xl bg-accent-500 px-4 py-2 text-sm font-medium text-white hover:bg-accent-600 transition-colors">
                  Browse files
                </span>
                <input
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFile(file);
                  }}
                />
              </label>
              <p className="mt-4 text-xs text-slate-600">PDF only, up to 10MB</p>
            </>
          )}
        </div>
      )}

      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

      {resume && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mt-8">
          <Card>
            {/* Profile header */}
            <div className="flex items-center gap-2 text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
              <span className="text-sm font-medium">Profile extracted from {resume.original_filename}</span>
            </div>

            {/* Skills */}
            <div className="mt-5">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Skills</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {resume.profile.skills.slice(0, 20).map((s) => (
                  <Badge key={s} tone="accent">
                    {s}
                  </Badge>
                ))}
              </div>
            </div>

            {/* Projects */}
            {resume.profile.projects.length > 0 && (
              <div className="mt-5">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Projects</p>
                <div className="mt-2 flex flex-col gap-3">
                  {resume.profile.projects.slice(0, 4).map((p) => (
                    <div key={p.name} className="rounded-xl border border-base-700 p-3">
                      <p className="text-sm font-medium text-slate-200">{p.name}</p>
                      <p className="mt-1 text-xs text-slate-400">{p.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Seniority */}
            <div className="mt-5 flex items-center gap-2">
              <span className="text-xs text-slate-500">Estimated level:</span>
              <Badge tone="success">{resume.profile.seniority_estimate}</Badge>
            </div>

            {/* GitHub Validation ─ inline in the same card */}
            <AnimatePresence mode="wait">
              {validationPending && !githubValidation && (
                <motion.div
                  key="pending"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="mt-5 flex items-center gap-3 border-t border-base-700 pt-5"
                >
                  <Loader2 className="h-4 w-4 animate-spin text-accent-400 flex-none" />
                  <div>
                    <p className="text-sm font-medium text-slate-300">GitHub Validation Agent is running…</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Fetching your repositories and verifying project claims. This takes ~15 s.
                    </p>
                  </div>
                </motion.div>
              )}

              {githubValidation && (
                <motion.div key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <GithubValidationPanel validation={githubValidation} />
                </motion.div>
              )}
            </AnimatePresence>
          </Card>

          <Button
            className="mt-6 w-full"
            size="lg"
            onClick={() => navigate("/start", { state: { resume } })}
          >
            Continue to company selection <ArrowRight className="h-4 w-4" />
          </Button>
        </motion.div>
      )}
    </div>
  );
}
