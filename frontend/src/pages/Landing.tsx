import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, GitBranch, Layers, Radar, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";

const capabilities = [
  {
    icon: Layers,
    title: "Reads your resume like a hiring manager",
    body: "Extracts real projects, stack, and seniority signals, then interviews you on what you actually built.",
  },
  {
    icon: Radar,
    title: "Adapts difficulty turn by turn",
    body: "Strong answer, next question gets harder. Shaky answer, it steps back — the way a real loop calibrates.",
  },
  {
    icon: GitBranch,
    title: "Follows up like a senior engineer",
    body: "\u201cWhy not Flask?\u201d \u201cWhat breaks at a million users?\u201d The follow-up agent never lets a vague answer slide.",
  },
];

export default function Landing() {
  return (
    <div className="relative overflow-hidden">
      <section className="mx-auto flex max-w-5xl flex-col items-center px-6 pb-24 pt-20 text-center">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mb-6 inline-flex items-center gap-2 rounded-full border border-base-600 bg-base-900/60 px-4 py-1.5 text-xs text-slate-400"
        >
          <Sparkles className="h-3.5 w-3.5 text-accent-400" />
          Multi-agent interview engine
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.05 }}
          className="font-display text-5xl font-semibold leading-[1.08] tracking-tight sm:text-6xl"
        >
          The AI interviewer that
          <br />
          <span className="text-gradient">thinks like a senior engineer.</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="mt-6 max-w-2xl text-lg text-slate-400"
        >
          Upload your resume, pick a target company, and InterviewOS runs a real technical
          loop — resume discussion, technical rounds, follow-ups, and a hiring-committee
          style report at the end.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.15 }}
          className="mt-9 flex items-center gap-4"
        >
          <Link to="/register">
            <Button size="lg">
              Start an interview <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link to="/login">
            <Button size="lg" variant="secondary">
              I already have an account
            </Button>
          </Link>
        </motion.div>
      </section>

      <section className="mx-auto grid max-w-6xl grid-cols-1 gap-5 px-6 pb-28 sm:grid-cols-3">
        {capabilities.map((c, i) => (
          <motion.div
            key={c.title}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.5, delay: i * 0.08 }}
            className="glass-panel rounded-2xl p-6"
          >
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-accent-500/10 text-accent-400">
              <c.icon className="h-5 w-5" />
            </div>
            <h3 className="font-display text-lg font-semibold text-white">{c.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">{c.body}</p>
          </motion.div>
        ))}
      </section>

      <section className="mx-auto max-w-4xl px-6 pb-28">
        <div className="glass-panel rounded-2xl p-8 font-mono text-sm leading-relaxed">
          <div className="mb-4 flex gap-1.5">
            <span className="h-3 w-3 rounded-full bg-red-500/60" />
            <span className="h-3 w-3 rounded-full bg-amber-500/60" />
            <span className="h-3 w-3 rounded-full bg-emerald-500/60" />
          </div>
          <p className="text-slate-500">interviewer:</p>
          <p className="text-slate-200">
            I saw you built a resume analyzer with FastAPI. Walk me through the architecture.
          </p>
          <p className="mt-4 text-slate-500">you:</p>
          <p className="text-slate-300">
            Sure — it's a FastAPI service that extracts text, runs it through an LLM to structure...
          </p>
          <p className="mt-4 text-slate-500">interviewer:</p>
          <p className="text-accent-400">Why FastAPI over Flask, specifically for this use case?</p>
        </div>
      </section>
    </div>
  );
}
