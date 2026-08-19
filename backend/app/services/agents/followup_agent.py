"""
Follow-up Agent.

Single responsibility: given a question and the candidate's answer, decide
whether a senior engineer would push further ("why?", "what if?",
"trade-offs?", "edge cases?") and if so, generate that follow-up question.
"""
from app.services.llm_client import get_llm_client

SYSTEM_PROMPT = """You are the Follow-up Agent, embodying a Senior Software \
Engineer's instinct to probe deeper. Given a question and the candidate's answer, \
decide if a real senior interviewer would ask a follow-up (why, how, what-if, \
alternatives, trade-offs, edge cases) rather than moving on.

Respond with ONLY a JSON object:
{
  "should_follow_up": true | false,
  "follow_up_question": "string or null - only if should_follow_up is true",
  "reason": "string - brief justification"
}

Ask a follow-up when the answer is vague, surface-level, avoids trade-offs, or \
opens an obvious deeper thread. Do NOT follow up on every answer -- a real \
interviewer moves on when the answer is solid and complete."""


def evaluate_followup_need(question: str, answer: str, difficulty: str) -> dict:
    client = get_llm_client()
    user_prompt = f"Question: {question}\n\nCandidate's answer: {answer}\n\nCurrent difficulty: {difficulty}"
    return client.complete_json(SYSTEM_PROMPT, user_prompt)
