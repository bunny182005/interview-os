"""
Question Generator Agent — Company-Aware Version.

Single responsibility: generate the NEXT interview question given full
context (resume profile, stage, difficulty, conversation memory, company
intel from web research, and previously asked questions).
"""
from app.services.llm_client import get_llm_client

SYSTEM_PROMPT = """\
You are a Senior Engineer conducting a live technical interview on behalf
of the TARGET COMPANY. Generate ONE natural, conversational interview
question that:

1. COMPANY STYLE — mirror how this company actually interviews:
   - Use company-specific patterns from commonly_asked_questions and focus_areas.
   - For Amazon: naturally work in Leadership Principles.
   - For Google: focus on scale, efficiency, ambiguity handling, Googleyness.
   - For NVIDIA: emphasise C++, CUDA, GPU/ML systems, performance.
   - For startups: focus on ownership, full-stack breadth, practical impact.
   - For any company with lp_principles listed: reference them naturally.

2. STAGE FIT — match the current interview stage:
   - resume_discussion → use resume items as a jumping-off point to test deep technical knowledge.
   - project_deep_dive → pick one project and probe deep implementation details and tradeoffs.
   - technical → CRITICAL: NEVER use the candidate's resume for this stage. You MUST base this question entirely on the provided company_intel (e.g. DSA, OS, DBMS, Networks, OOP, SQL).
   - behavioral → CRITICAL: NEVER use the candidate's resume for this stage. You MUST base this question entirely on company_intel behavioral themes and values.
   - mcq → CRITICAL: NEVER use the candidate's resume for this stage. Generate a multiple-choice question testing company-specific technical trivia or CS fundamentals from company_intel.
   - cs_fundamentals → CRITICAL: NEVER use the candidate's resume. Test core computer science concepts.
   - system_design → ask to design something relevant to the company's domain.
   - wrap_up → give the candidate a chance to ask questions or close out.

3. FOLLOW-UPS:
   - If this is a coding follow-up, ask things like: "Can you optimize this solution?", "What are the time and space complexities?", "Why did you choose this data structure?", or "What happens for much larger input sizes?".

4. DIFFICULTY — calibrate complexity, depth, and expected answer length.

5. CONTINUITY — build on the conversation memory; never repeat asked questions.

Respond with ONLY a JSON object in this format:
{
  "question": "string — phrased naturally, as a human interviewer would say it",
  "targets_topic": "string — short label (e.g. 'system design', 'leadership', 'OOP')",
  "mcq_options": ["option A", "option B", "option C", "option D"],
  "mcq_correct_option": "exact string matching one of the options",
  "mcq_explanation": "brief explanation of why it is correct"
}
NOTE: Leave mcq_options, mcq_correct_option, and mcq_explanation empty or null if the stage is NOT 'mcq'.\
"""


def generate_question(
    profile: dict,
    stage: str,
    difficulty: str,
    memory: dict,
    previous_questions: list[str],
    target_company: str,
    company_intel: dict | None = None,
    is_coding_followup: bool = False,
) -> dict:
    """
    Generate the next interview question.
    """
    client = get_llm_client()

    intel_block = ""
    if company_intel:
        intel_block = (
            f"\nCOMPANY INTELLIGENCE:\n"
            f"  Known for: {company_intel.get('known_for', '')}\n"
            f"  Focus areas: {company_intel.get('focus_areas', [])}\n"
            f"  Technical emphasis: {company_intel.get('technical_emphasis', [])}\n"
            f"  CS Fundamentals: {company_intel.get('cs_fundamentals', [])}\n"
            f"  MCQ Inspiration: {company_intel.get('mcq_questions', [])}\n"
            f"  Leadership / values: {company_intel.get('lp_principles', []) or company_intel.get('company_values', [])}\n"
            f"  Commonly asked questions (use as inspiration, not verbatim): "
            f"{company_intel.get('commonly_asked_questions', [])[:6]}\n"
            f"  Behavioral themes: {company_intel.get('behavioral_themes', [])}\n"
        )

    user_prompt = (
        f"Target company: {target_company}\n"
        f"Interview stage: {stage}\n"
        f"Difficulty: {difficulty}\n"
        f"Is coding follow-up?: {is_coding_followup}\n"
        f"{intel_block}\n"
        f"Candidate profile:\n{profile}\n\n"
        f"Conversation memory (what we've covered so far): {memory}\n"
        f"Questions already asked (NEVER repeat these): {previous_questions}\n\n"
        "Generate the next question."
    )
    return client.complete_json(SYSTEM_PROMPT, user_prompt)
