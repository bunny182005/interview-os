"""
Adaptive Stage Agent.

Single responsibility: given the current interview state (stage, answered
question counts, performance scores, plan, company intel), decide the next
high-level action for the orchestrator:

  "continue"     – generate another question in the current stage
  "next_stage"   – advance to the next planned stage
  "coding_round" – switch directly to the embedded coding assessment
  "complete"     – end the interview

This replaces the hard-coded STAGE_ORDER loop and _advance_stage() logic
in the orchestrator, giving the interview a natural, adaptive flow rather
than a rigid N-questions-per-stage sequence.
"""
from __future__ import annotations

import logging

from app.services.llm_client import get_llm_client

logger = logging.getLogger(__name__)

# Default fallback order if plan.stages is missing
_DEFAULT_STAGES = [
    "resume_discussion",
    "cs_fundamentals",
    "technical",
    "coding_round",
    "mcq",
    "technical",
    "coding_round",
    "project_deep_dive",
    "behavioral",
    "system_design",
    "wrap_up",
]

_PROMPT = """\
You are the Adaptive Stage Agent for an AI mock interview platform.

Your job: decide the next action for the interviewer after a question has been answered.

VALID ACTIONS:
  "continue"     — ask another question in the current stage
  "next_stage"   — move to the next stage in the plan
  "coding_round" — jump directly to the embedded coding assessment
  "complete"     — end the interview now

STRICT RULES:
- coding_round action is only valid if coding_rounds_completed < 2 AND 'coding_round' is in the plan. We require TWO coding rounds for technical interviews.
- complete only when wrap_up has ≥ 1 answered question OR total_answered ≥ max_questions.
- Prefer 1–3 questions per non-coding stage before advancing.
- Once the candidate shows a clear weakness, stay in the current stage for 1 more question.
- Once the candidate shows consistent strength, advance sooner.
- behavioral stage is mandatory for FAANG/MAANG; do NOT skip it.

Respond with ONLY valid JSON:
{
  "action": "continue | next_stage | coding_round | complete",
  "next_stage": "stage_identifier or null",
  "rationale": "one brief sentence"
}\
"""


def decide_next_action(
    current_stage: str,
    plan: dict,
    memory: dict,
    total_answered: int,
    stage_answered: int,
    last_score: int,
    coding_rounds_completed: int,
    company_intel: dict,
    max_questions: int,
) -> dict:
    """
    Return the next action dict: { action, next_stage, rationale }.
    Deterministically advances through the fixed 20-stage sequence.
    """
    plan_stages: list[str] = plan.get("stages", _DEFAULT_STAGES)

    if total_answered >= len(plan_stages):
        return {"action": "complete", "next_stage": None, "rationale": "Finished the required questions."}

    next_stage = plan_stages[total_answered]

    if next_stage == "coding_round":
        return {"action": "coding_round", "next_stage": "coding_round", "rationale": "Fixed coding round."}
    elif next_stage == current_stage:
        return {"action": "continue", "next_stage": current_stage, "rationale": "Continuing fixed stage."}
    else:
        return {"action": "next_stage", "next_stage": next_stage, "rationale": "Advancing to next fixed stage."}


def _find_next_in_plan(stages: list[str], current: str) -> str | None:
    """Return the stage that follows *current* in the plan, or None."""
    try:
        idx = stages.index(current)
        return stages[idx + 1] if idx + 1 < len(stages) else None
    except ValueError:
        return None
