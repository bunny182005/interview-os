import { useState } from "react";
import { CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import { interviewApi } from "@/api/endpoints";
import { extractErrorMessage } from "@/api/client";
import type { Question } from "@/types";

interface McqEnvironmentProps {
  question: Question;
  sessionId: string;
  onSubmit: (result: any) => void;
}

export function McqEnvironment({ question, sessionId, onSubmit }: McqEnvironmentProps) {
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const mcqData = question.mcq_data;

  // We map the array of options to render radio buttons.
  const options = mcqData?.options || [];

  const handleSubmit = async () => {
    if (!selectedOption) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const result = await interviewApi.submitAnswer(sessionId, {
        question_id: question.id,
        text: selectedOption, // The selected option text is passed as the answer text
      });
      onSubmit(result);
    } catch (err) {
      setSubmitError(extractErrorMessage(err));
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex h-full w-full flex-col bg-slate-900 text-slate-300">
      <div className="flex-1 overflow-y-auto p-6 lg:p-10 max-w-4xl mx-auto w-full">
        {/* Question text */}
        <div className="mb-8">
          <span className="mb-2 inline-block rounded-md bg-accent-500/20 px-2 py-1 text-xs font-medium text-accent-300 uppercase tracking-wider">
            Multiple Choice Question
          </span>
          <h2 className="text-xl md:text-2xl font-semibold text-white leading-relaxed">
            {question.text}
          </h2>
        </div>

        {/* Options */}
        <div className="flex flex-col gap-3">
          {options.map((option, idx) => {
            const isSelected = selectedOption === option;
            return (
              <button
                key={idx}
                onClick={() => setSelectedOption(option)}
                className={`flex w-full items-center gap-4 rounded-xl border p-4 text-left transition-all ${
                  isSelected
                    ? "border-accent-500 bg-accent-500/10 text-white"
                    : "border-white/10 bg-white/5 text-slate-300 hover:border-white/20 hover:bg-white/10"
                }`}
              >
                <div
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    isSelected ? "border-accent-500 bg-accent-500" : "border-slate-500"
                  }`}
                >
                  {isSelected && <div className="h-2 w-2 rounded-full bg-white" />}
                </div>
                <span className="text-sm leading-relaxed">{option}</span>
              </button>
            );
          })}
        </div>

        {/* Error message */}
        {submitError && (
          <div className="mt-6 flex items-center gap-2 rounded border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {submitError}
          </div>
        )}

        {/* Submit button */}
        <div className="mt-10 flex justify-end">
          <button
            onClick={handleSubmit}
            disabled={!selectedOption || isSubmitting}
            className="rounded-lg bg-accent-600 px-8 py-3 text-sm font-semibold text-white transition-colors hover:bg-accent-500 disabled:opacity-50"
          >
            {isSubmitting ? "Submitting..." : "Submit Answer"}
          </button>
        </div>
      </div>
    </div>
  );
}
