import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Code2, Loader2, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { VoiceControls } from "@/components/ui/VoiceControls";
import { CodingEnvironment } from "@/components/coding/CodingEnvironment";
import { McqEnvironment } from "@/components/mcq/McqEnvironment";
import { VoiceVisualiser } from "@/components/interview/VoiceVisualiser";
import { interviewApi, reportApi } from "@/api/endpoints";
import { extractErrorMessage } from "@/api/client";
import { useVoiceInterview } from "@/lib/useVoiceInterview";
import type { CodeEvaluation, Evaluation, Question, TranscriptTurn } from "@/types";

// ── Stage / difficulty display ────────────────────────────────────────────────

const STAGE_LABELS: Record<string, string> = {
  resume_discussion: "Resume Discussion",
  technical:         "Technical",
  coding_round:      "Coding Round",
  project_deep_dive: "Project Deep Dive",
  behavioral:        "Behavioral",
  system_design:     "System Design",
  wrap_up:           "Wrap Up",
};

const STAGE_ICONS: Record<string, string> = {
  coding_round: "💻",
  technical:    "⚙️",
  behavioral:   "🤝",
  system_design:"🏗️",
};

const difficultyTone: Record<string, "neutral" | "accent" | "success" | "warning" | "danger"> = {
  easy:   "success",
  medium: "accent",
  hard:   "warning",
  senior: "warning",
  staff:  "danger",
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function isCodingEval(e: Evaluation | CodeEvaluation): e is CodeEvaluation {
  return "correctness_score" in e;
}

// ── Main component ────────────────────────────────────────────────────────────

export default function Interview() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null);
  const [transcript, setTranscript] = useState<TranscriptTurn[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState("resume_discussion");
  const [difficulty, setDifficulty] = useState("medium");
  const [completed, setCompleted] = useState(false);
  const [pendingTranscript, setPendingTranscript] = useState("");

  const bottomRef = useRef<HTMLDivElement>(null);
  const voice = useVoiceInterview(sessionId);

  // ── Load initial session & first question ─────────────────────────────────

  useEffect(() => {
    if (!sessionId) return;
    (async () => {
      try {
        const [sessionRes, questionsRes] = await Promise.all([
          interviewApi.get(sessionId),
          interviewApi.listQuestions(sessionId),
        ]);
        setStage(sessionRes.data.current_stage);
        setDifficulty(sessionRes.data.current_difficulty);
        const questions = questionsRes.data;
        if (questions.length > 0) {
          setCurrentQuestion(questions[questions.length - 1]);
        }
      } catch (err) {
        setError(extractErrorMessage(err));
      } finally {
        setLoadingInitial(false);
      }
    })();
  }, [sessionId]);

  // ── Auto-play question via TTS when currentQuestion changes ───────────────
  // Only fires for voice questions; coding questions show the CodingEnvironment.

  useEffect(() => {
    if (!currentQuestion || !sessionId || completed) return;
    if (currentQuestion.question_type === "coding") {
      // For coding questions, play a brief spoken announcement then stop.
      // The CodingEnvironment handles all interaction from here.
      (async () => {
        try {
          await voice.playQuestion(currentQuestion.text);
        } catch { /* surfaced through voice.voiceError */ }
      })();
      return () => voice.reset();
    }

    // Voice question — play TTS then open mic.
    setPendingTranscript("");
    (async () => {
      try {
        await voice.playQuestion(currentQuestion.text);
        await new Promise((r) => setTimeout(r, 50));
        await voice.startRecording();
      } catch { /* surfaced through voice.voiceError */ }
    })();
    return () => voice.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentQuestion?.id]);

  // ── Auto-scroll ───────────────────────────────────────────────────────────

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript, currentQuestion]);

  // ── Cleanup ───────────────────────────────────────────────────────────────

  useEffect(() => () => voice.reset(), []);

  // ── Voice handlers ────────────────────────────────────────────────────────

  const handleStopRecording = async () => {
    if (!sessionId || !currentQuestion) return;
    setError(null);

    let answerText: string;
    try {
      answerText = await voice.stopAndTranscribe();
    } catch {
      return;
    }

    if (!answerText.trim()) {
      setError("No speech detected. Please try again.");
      try { await voice.startRecording(); } catch { /* ignore */ }
      return;
    }

    setPendingTranscript(answerText);
    await submitVoiceAnswer(currentQuestion, answerText);
  };

  const submitVoiceAnswer = async (question: Question, answerText: string) => {
    if (!sessionId) return;
    setSubmitting(true);
    setError(null);

    try {
      const { data } = await interviewApi.submitAnswer(sessionId, {
        question_id: question.id,
        text: answerText.trim(),
      });

      setTranscript((prev) => [
        ...prev,
        { question, answerText: answerText.trim(), evaluation: data.evaluation },
      ]);
      setPendingTranscript("");
      setStage(data.current_stage);
      setDifficulty(data.current_difficulty);

      if (data.session_status === "completed") {
        setCompleted(true);
        setCurrentQuestion(null);
      } else {
        if (data.next_question) {
          // Only pre-fetch TTS for voice questions
          if (data.next_question.question_type !== "coding") {
            voice.prefetchTTS(data.next_question.text);
          }
        }
        setCurrentQuestion(data.next_question);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
      try { await voice.startRecording(); } catch { /* ignore */ }
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartRecording = async () => {
    setError(null);
    setPendingTranscript("");
    try {
      await voice.startRecording();
    } catch { /* voice.voiceError already set */ }
  };

  // ── Code submit handler ───────────────────────────────────────────────────

  const handleCodeSubmit = useCallback(async (result: {
    evaluation: CodeEvaluation;
    next_question: Question | null;
  }) => {
    if (!currentQuestion) return;

    setTranscript((prev) => [
      ...prev,
      {
        question: currentQuestion,
        answerText: `[Code submitted — ${result.evaluation.tests_passed}/${result.evaluation.tests_total} tests passed]`,
        evaluation: result.evaluation,
        isCoding: true,
      },
    ]);

    if (!result.next_question) {
      setCompleted(true);
      setCurrentQuestion(null);
      return;
    }

    // Pre-fetch TTS for the voice follow-up
    if (result.next_question.question_type !== "coding") {
      voice.prefetchTTS(result.next_question.text);
    }
    setCurrentQuestion(result.next_question);
  }, [currentQuestion, voice]);

  // ── Finish ────────────────────────────────────────────────────────────────

  const handleFinish = async () => {
    if (!sessionId) return;
    setFinishing(true);
    try {
      await reportApi.generate(sessionId);
      navigate(`/report/${sessionId}`);
    } catch (err) {
      setError(extractErrorMessage(err));
      setFinishing(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  if (loadingInitial) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-accent-400" />
      </div>
    );
  }

  const isCodingQuestion = currentQuestion?.question_type === "coding";
  const answeredCount = transcript.length;

  // Full-screen coding environment
  if (isCodingQuestion && currentQuestion && sessionId && !completed) {
    return (
      <div className="flex h-[calc(100vh-64px)] flex-col overflow-hidden">
        {/* Mini stage header */}
        <div className="flex shrink-0 items-center gap-3 border-b border-white/8 bg-base-950/80 px-5 py-2 backdrop-blur">
          <Badge tone="accent">
            <Code2 className="mr-1 h-3 w-3" />
            Coding Round
          </Badge>
          <Badge tone={difficultyTone[difficulty] ?? "neutral"}>{difficulty}</Badge>
        </div>
        <div className="flex-1 overflow-hidden">
          <CodingEnvironment
            question={currentQuestion}
            sessionId={sessionId}
            onSubmit={handleCodeSubmit}
          />
        </div>
      </div>
    );
  }

  const isMcqQuestion = currentQuestion?.question_type === "mcq";
  if (isMcqQuestion && currentQuestion && sessionId && !completed) {
    return (
      <div className="flex h-[calc(100vh-64px)] flex-col overflow-hidden">
        <div className="flex-1 overflow-hidden">
          <McqEnvironment
            question={currentQuestion}
            sessionId={sessionId}
            onSubmit={handleCodeSubmit}
          />
        </div>
      </div>
    );
  }

  // Standard voice interview layout
  return (
    <div className="mx-auto flex max-w-4xl flex-col px-6 py-10">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {STAGE_ICONS[stage] && <span className="text-base">{STAGE_ICONS[stage]}</span>}
          <Badge tone="accent">{STAGE_LABELS[stage] ?? stage}</Badge>
        </div>
        <Badge tone={difficultyTone[difficulty] ?? "neutral"}>{difficulty}</Badge>
      </div>
      <ProgressBar value={Math.min(answeredCount, 20)} max={20} />

      <div className="mt-8 flex flex-col gap-6">
        {transcript.map((turn) => (
          <div key={turn.question.id} className="flex flex-col gap-3">
            <TranscriptQuestion text={turn.question.text} isFollowup={turn.question.is_followup} />
            <TranscriptAnswer text={turn.answerText} isCoding={turn.isCoding} />
            <EvaluationStrip evaluation={turn.evaluation} isCoding={turn.isCoding} />
          </div>
        ))}

        <AnimatePresence mode="wait">
          {currentQuestion && (
            <motion.div
              key={currentQuestion.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex flex-col gap-3"
            >
              <TranscriptQuestion
                text={currentQuestion.text}
                isFollowup={currentQuestion.is_followup}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {completed && (
          <Card className="text-center">
            <Sparkles className="mx-auto h-6 w-6 text-accent-400" />
            <p className="mt-3 font-display text-xl font-semibold">Interview complete</p>
            <p className="mt-1 text-sm text-slate-400">
              The Report Generation Agent is ready to synthesize your results.
            </p>
            <Button className="mt-5" size="lg" loading={finishing} onClick={handleFinish}>
              View my report
            </Button>
          </Card>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Voice input panel */}
      {currentQuestion && !completed && !isCodingQuestion && (
        <div className="sticky bottom-6 mt-8">
          <Card className="shadow-2xl">
            {submitting ? (
              <div className="flex flex-col items-center gap-3 py-8">
                <Loader2 className="h-7 w-7 animate-spin text-accent-400" />
                <p className="text-sm text-slate-400">Evaluating your answer…</p>
              </div>
            ) : (
              <VoiceControls
                voiceState={voice.voiceState}
                transcript={pendingTranscript}
                voiceError={voice.voiceError ?? error}
                onStartRecording={handleStartRecording}
                onStopRecording={handleStopRecording}
              />
            )}
            {error && !voice.voiceError && (
              <p className="mt-2 text-center text-xs text-red-400">{error}</p>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function TranscriptQuestion({ text, isFollowup }: { text: string; isFollowup: boolean }) {
  return (
    <div className="flex gap-3">
      <div className="mt-1 flex h-7 w-7 flex-none items-center justify-center rounded-full bg-accent-500/15 text-xs font-semibold text-accent-400">
        AI
      </div>
      <div className="glass-panel rounded-2xl rounded-tl-sm px-4 py-3">
        {isFollowup && (
          <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-accent-400">
            Follow-up
          </p>
        )}
        <p className="text-sm leading-relaxed text-slate-100">{text}</p>
      </div>
    </div>
  );
}

function TranscriptAnswer({ text, isCoding }: { text: string; isCoding?: boolean }) {
  return (
    <div className="flex justify-end gap-3">
      <div className={`max-w-xl rounded-2xl rounded-tr-sm border px-4 py-3 ${
        isCoding
          ? "bg-violet-500/10 border-violet-500/20"
          : "bg-accent-500/10 border-accent-500/20"
      }`}>
        {isCoding && (
          <p className="mb-1 flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-violet-400">
            <Code2 className="h-3 w-3" /> Code submission
          </p>
        )}
        <p className="text-sm leading-relaxed text-slate-200">{text}</p>
      </div>
      <div className="mt-1 flex h-7 w-7 flex-none items-center justify-center rounded-full bg-base-800 text-xs font-semibold text-slate-300">
        You
      </div>
    </div>
  );
}

const RELEVANCE_STYLES: Record<string, { label: string; className: string }> = {
  DIRECTLY_RELEVANT:     { label: "On-topic",   className: "text-emerald-400" },
  PARTIALLY_RELEVANT:    { label: "Partial",     className: "text-amber-400" },
  TANGENTIALLY_RELEVANT: { label: "Off-tangent", className: "text-orange-400" },
  IRRELEVANT:            { label: "Off-topic",   className: "text-red-400" },
  EMPTY:                 { label: "Empty",       className: "text-slate-500" },
  SKIPPED:               { label: "Skipped",     className: "text-slate-500" },
};

function EvaluationStrip({
  evaluation,
  isCoding,
}: {
  evaluation: TranscriptTurn["evaluation"];
  isCoding?: boolean;
}) {
  if (isCoding) {
    const ev = evaluation as CodeEvaluation;
    return (
      <div className="ml-10 flex flex-wrap items-center gap-3 text-xs text-slate-500">
        <span className="font-semibold text-violet-400">Score: {ev.overall_score}/100</span>
        <span>•</span>
        <span className="text-emerald-400">
          {ev.tests_passed}/{ev.tests_total} tests passed
        </span>
        <span>•</span>
        <span>Time: {ev.time_complexity}</span>
        <span>•</span>
        <span>Space: {ev.space_complexity}</span>
        {ev.feedback && (
          <>
            <span>•</span>
            <span className="truncate max-w-xs">{ev.feedback}</span>
          </>
        )}
      </div>
    );
  }

  const ev = evaluation as Evaluation;
  const classification = ev.relevance_classification ?? "DIRECTLY_RELEVANT";
  const relevanceStyle = RELEVANCE_STYLES[classification] ?? RELEVANCE_STYLES.IRRELEVANT;
  const isOffTopic = !ev.answers_current_question && classification !== "DIRECTLY_RELEVANT";

  return (
    <div className="ml-10 flex flex-col gap-2 text-xs">
      <div className="flex flex-wrap items-center gap-3 text-slate-500">
        <span className="font-semibold text-accent-400">Score: {ev.overall_score}/100</span>
        <span>•</span>
        <span className={`font-medium ${relevanceStyle.className}`}>{relevanceStyle.label}</span>
        {ev.score_cap < 100 && (
          <>
            <span>•</span>
            <span className="text-slate-600">Cap: {ev.score_cap}</span>
          </>
        )}
        <span>•</span>
        <span>{ev.feedback}</span>
      </div>

      {isOffTopic && (
        <div className="rounded-lg border border-red-500/20 bg-red-500/8 px-3 py-2 text-red-400">
          <span className="font-semibold">⚠ Answer flagged as {relevanceStyle.label.toLowerCase()}.</span>{" "}
          {ev.reason_for_score_cap ?? "Your response did not address the current question."}
        </div>
      )}

      {ev.missing_requirements && ev.missing_requirements.length > 0 && (
        <div className="text-slate-500">
          <span className="font-medium text-slate-400">Missing: </span>
          {ev.missing_requirements.join(" · ")}
        </div>
      )}
    </div>
  );
}
