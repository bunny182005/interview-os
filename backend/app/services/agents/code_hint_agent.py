"""
Code Hint Agent.

Monitors the candidate's code in real time during the coding round and
generates contextual spoken hints every ~2 minutes.

Hint sequence (by elapsed time and code state):
  0–2 min:    Silence (candidate is reading the problem)
  2 min:      PLAN_REQUEST   — "What's your plan? Walk me through your approach."
  4 min:      BRUTE_FORCE    — "Can you describe the brute force approach first?"
  6 min:      OPTIMIZATION   — "How could you optimise beyond O(n²)?"
  8+ min:     EDGE_CASE / APPROACH_HINT / ENCOURAGEMENT (rotated)
  Anytime:    EDGE_CASE_WARNING if code clearly misses an important edge case

The agent NEVER interrupts with an empty hint or a repeat of the same hint type.
"""
from __future__ import annotations

import logging

from app.services.llm_client import get_llm_client

logger = logging.getLogger(__name__)

# ── Hint types ────────────────────────────────────────────────────────────────
HINT_TYPES = {
    "PLAN_REQUEST":      "plan",
    "BRUTE_FORCE":       "brute_force",
    "OPTIMIZATION":      "optimization",
    "EDGE_CASE_WARNING": "edge_case",
    "APPROACH_HINT":     "approach",
    "ENCOURAGEMENT":     "encouragement",
    "COMPLEXITY_PROBE":  "complexity",
}

# ── Timed sequence (elapsed_seconds → default hint type if code is present) ───
_TIMED_SEQUENCE = [
    (120,  "PLAN_REQUEST"),    # 2 min
    (240,  "BRUTE_FORCE"),     # 4 min
    (360,  "OPTIMIZATION"),    # 6 min
    (480,  "COMPLEXITY_PROBE"),# 8 min
    (600,  "EDGE_CASE_WARNING"),# 10 min
    (720,  "ENCOURAGEMENT"),   # 12 min
]

# ── LLM prompt ────────────────────────────────────────────────────────────────
_HINT_PROMPT = """\
You are a live AI coding interview coach monitoring a candidate writing code.

Your role:
- Ask probing questions about their approach
- Give hints when stuck, but NEVER give away the full solution
- Warn about edge cases their code misses
- Encourage them when progress is visible
- Keep hints SHORT — max 2 sentences, spoken naturally

Respond with ONLY a JSON object:
{
  "hint_text": "string — natural, conversational, max 2 sentences",
  "hint_type": "PLAN_REQUEST|BRUTE_FORCE|OPTIMIZATION|EDGE_CASE_WARNING|APPROACH_HINT|ENCOURAGEMENT|COMPLEXITY_PROBE",
  "should_speak": true|false
}

should_speak=false only if the code is completely empty AND elapsed < 90 seconds.
Otherwise always true.

IMPORTANT:
- Do NOT reveal the correct algorithm or solution
- Do NOT say "the answer is..."
- DO mention specific edge cases the code seems to miss
- DO mention complexity concerns if the code is clearly O(n²) or worse for large n
- DO keep it encouraging and conversational"""


def generate_hint(
    problem: dict,
    code: str,
    language: str,
    elapsed_seconds: int,
    hints_given: list[str],
) -> dict:
    """
    Analyse the candidate's current code and generate a contextual hint.

    Args:
        problem:         The CodingProblem dict (title, description, constraints).
        code:            The candidate's current code snapshot.
        language:        Programming language being used.
        elapsed_seconds: Seconds elapsed since the problem was presented.
        hints_given:     List of hint_types already delivered this session.

    Returns:
        {
            hint_text:   str  — the spoken hint
            hint_type:   str  — one of HINT_TYPES keys
            should_speak: bool — False only if code is empty and very early
        }
    """
    code_stripped = code.strip()
    is_starter_or_empty = (
        not code_stripped
        or code_stripped == (problem.get("starter_code", {}).get(language, "")).strip()
        or len(code_stripped) < 20
    )

    # Don't interrupt in the first 90 seconds — let them read the problem
    if elapsed_seconds < 90 and is_starter_or_empty:
        return {
            "hint_text":   "",
            "hint_type":   "PLAN_REQUEST",
            "should_speak": False,
        }

    # Determine hint type from timed sequence (skip already-given types)
    desired_type = _pick_hint_type(elapsed_seconds, hints_given)

    # Build user prompt for LLM
    constraints_str = "\n".join(problem.get("constraints", []))[:400]
    user_prompt = (
        f"Problem: {problem.get('title', 'Coding Challenge')}\n"
        f"Description: {str(problem.get('description', ''))[:500]}\n"
        f"Constraints:\n{constraints_str}\n\n"
        f"Language: {language}\n"
        f"Time elapsed: {elapsed_seconds // 60} minutes {elapsed_seconds % 60} seconds\n"
        f"Hints already given this session: {hints_given}\n\n"
        f"Candidate's current code:\n```{language}\n{code_stripped[:2000]}\n```\n\n"
        f"Code status: {'empty/stub' if is_starter_or_empty else 'in progress'}\n"
        f"Requested hint type: {desired_type}\n\n"
        "Generate the hint. Remember: 2 sentences max, conversational, no solution spoilers."
    )

    try:
        client = get_llm_client()
        result = client.complete_json(_HINT_PROMPT, user_prompt)

        hint_text  = result.get("hint_text", "").strip()
        hint_type  = result.get("hint_type", desired_type)
        should_speak = result.get("should_speak", True)

        if not hint_text:
            hint_text = _fallback_hint(desired_type, problem, elapsed_seconds)

        return {
            "hint_text":    hint_text,
            "hint_type":    hint_type,
            "should_speak": should_speak and bool(hint_text),
        }

    except Exception as exc:
        logger.error("Code hint agent LLM call failed: %s", exc)
        fallback = _fallback_hint(desired_type, problem, elapsed_seconds)
        return {
            "hint_text":    fallback,
            "hint_type":    desired_type,
            "should_speak": bool(fallback),
        }


def _pick_hint_type(elapsed_seconds: int, hints_given: list[str]) -> str:
    """
    Pick the next appropriate hint type based on time elapsed
    and what has already been given.
    """
    # Walk timed sequence backwards to find the latest applicable type
    candidate = "PLAN_REQUEST"
    for threshold, hint_type in _TIMED_SEQUENCE:
        if elapsed_seconds >= threshold:
            candidate = hint_type

    # If candidate was already given, advance to the next unused type
    rotation = [t for _, t in _TIMED_SEQUENCE]
    if candidate in hints_given:
        for t in rotation:
            if t not in hints_given:
                return t
        # All types given — restart with ENCOURAGEMENT
        return "ENCOURAGEMENT"

    return candidate


def _fallback_hint(hint_type: str, problem: dict, elapsed_seconds: int) -> str:
    """Return a reasonable fallback hint without an LLM call."""
    title = problem.get("title", "this problem")
    mins  = elapsed_seconds // 60

    fallbacks = {
        "PLAN_REQUEST":       f"What's your plan for {title}? Walk me through your approach before you start coding.",
        "BRUTE_FORCE":        f"Let's start with the brute-force approach for {title}. What's the simplest solution you can think of, even if it's slow?",
        "OPTIMIZATION":       f"You're {mins} minutes in. Have you thought about how to optimise your current approach? What's the time complexity?",
        "COMPLEXITY_PROBE":   f"What is the time and space complexity of your current approach? Can you do better?",
        "EDGE_CASE_WARNING":  f"Make sure you're handling edge cases — like an empty input or a single element. Does your current solution cover those?",
        "APPROACH_HINT":      f"Think about what data structure would help you track what you've seen so far. A hash map might be useful here.",
        "ENCOURAGEMENT":      f"You're making good progress! Keep going — you're on the right track.",
    }
    return fallbacks.get(hint_type, f"How is your solution coming along for {title}?")
