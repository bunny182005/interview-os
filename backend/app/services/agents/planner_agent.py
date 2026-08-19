"""
Interview Planner Agent — Company-Aware Version.

Single responsibility: given the candidate profile, target company/role,
and the company intelligence report, produce a dynamic, company-tailored
interview plan (ordered list of stages).
"""
from app.services.llm_client import get_llm_client

def build_plan(
    profile: dict,
    target_company: str,
    target_role: str,
    company_intel: dict | None = None,
) -> dict:
    """
    Build a company-tailored interview plan.
    Strictly returns exactly the 20-question sequence.
    """
    stages = (
        ["resume_discussion"] * 4 +
        ["coding_round"] * 2 +
        ["technical"] * 2 +
        ["behavioral"] * 2 +
        ["mcq"] * 10
    )

    return {
        "stages": stages,
        "focus_areas": company_intel.get("focus_areas", []) if company_intel else [],
        "rationale": f"Fixed 20-question sequence for {target_company} {target_role}."
    }
