"""
Company Research Service.

Searches the web for company-specific interview intelligence using
DuckDuckGo's free HTML search endpoint, then asks the LLM to structure
the raw snippets into a reusable knowledge base stored in session.company_intel.

The knowledge base drives:
  • planner_agent   — tailors the stage order (adds coding_round for FAANG, etc.)
  • question_agent  — generates questions that match real company patterns
  • coding_question_agent — picks problems actually asked at this company

No API key is required; DuckDuckGo is queried via their public HTML endpoint.
Falls back to LLM-only knowledge if any web requests fail.
"""
from __future__ import annotations

import logging
import re
from html.parser import HTMLParser

import httpx

from app.core.config import get_settings
from app.services.llm_client import get_llm_client

logger = logging.getLogger(__name__)
settings = get_settings()

_DDG_URL = "https://html.duckduckgo.com/html/"
_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"
    ),
    "Accept-Language": "en-US,en;q=0.9",
}
_TIMEOUT = 12.0


# ── HTML → plain text ─────────────────────────────────────────────────────────

class _TextExtractor(HTMLParser):
    """Minimal HTML stripper — no third-party deps."""

    def __init__(self) -> None:
        super().__init__()
        self._parts: list[str] = []
        self._skip = False

    def handle_starttag(self, tag: str, attrs: list) -> None:
        if tag in {"script", "style", "noscript", "head"}:
            self._skip = True

    def handle_endtag(self, tag: str) -> None:
        if tag in {"script", "style", "noscript", "head"}:
            self._skip = False

    def handle_data(self, data: str) -> None:
        if not self._skip:
            s = data.strip()
            if s:
                self._parts.append(s)

    def text(self) -> str:
        return " ".join(self._parts)


def _strip_html(html: str) -> str:
    p = _TextExtractor()
    p.feed(html)
    return p.text()


# ── DuckDuckGo search ─────────────────────────────────────────────────────────

def _ddg_snippets(query: str, max_results: int = 4) -> list[str]:
    """
    POST a query to DuckDuckGo's HTML search and return snippet strings.
    Returns [] on any network / parse error.
    """
    try:
        with httpx.Client(timeout=_TIMEOUT, follow_redirects=True) as client:
            resp = client.post(
                _DDG_URL,
                data={"q": query, "kl": "us-en"},
                headers=_HEADERS,
            )
        if resp.status_code != 200:
            logger.debug("DDG returned %s for %r", resp.status_code, query)
            return []

        # Extract snippet text using a light regex then strip remaining HTML tags.
        raw_snippets = re.findall(
            r'class="result__snippet"[^>]*>(.*?)</a>',
            resp.text,
            re.DOTALL,
        )
        snippets: list[str] = []
        for s in raw_snippets[:max_results]:
            text = _strip_html(s).strip()
            if len(text) > 30:
                snippets.append(text)
        return snippets

    except Exception as exc:
        logger.warning("DDG search failed for %r: %s", query, exc)
        return []


# ── LLM structuring ───────────────────────────────────────────────────────────

_STRUCTURE_PROMPT = """\
You are the Company Interview Research Agent inside an AI interview platform.

Given raw web search snippets (possibly noisy) and your own knowledge, produce
a structured intelligence report about how this company interviews candidates
for the given role.

Respond with ONLY a single valid JSON object:
{
  "company_name": "string",
  "target_role": "string",
  "known_for": "one sentence — what makes this company's interviews distinctive",
  "interview_structure": ["string", ...],
  "rounds": ["string", ...],
  "focus_areas": ["string", ...],
  "commonly_asked_questions": ["string (natural language question)", ...],
  "coding_problems": [
    { "title": "string", "difficulty": "easy|medium|hard", "topic": "string", "frequency": "high|medium|low" }
  ],
  "mcq_questions": [
    { "question": "string", "options": ["A", "B", "C", "D"], "correct_option": "string", "explanation": "string" }
  ],
  "cs_fundamentals": ["string (e.g. 'OS Memory Management', 'DBMS Indexing')", ...],
  "behavioral_themes": ["string", ...],
  "technical_emphasis": ["string", ...],
  "company_values": ["string", ...],
  "lp_principles": ["string (used for companies like Amazon that have named principles)", ...],
  "system_design_topics": ["string", ...],
  "interview_tips": ["string", ...],
  "sources": []
}

Rules:
- Use web snippets as the primary source; supplement with training knowledge.
- commonly_asked_questions: at least 8 real natural-language questions.
- coding_problems: EXACTLY 2 actual problems or close variants known for this company.
- mcq_questions: EXACTLY 10 multiple-choice questions relevant to this company's technical stack or core CS concepts.
- cs_fundamentals: list 5-10 core computer science concepts that this company tests heavily.
- technical_emphasis: technologies / domains this company cares about most.
- lp_principles: leave empty [] unless the company is known for named principles (e.g. Amazon LPs).
- For FAANG/MAANG companies, include system_design_topics.
- Be specific — "Two Sum", not just "array problems".\
"""


def _structure(company: str, role: str, snippets: list[str]) -> dict:
    client = get_llm_client()
    snippet_block = "\n---\n".join(snippets) if snippets else "(no web snippets available)"
    user_prompt = (
        f"Company: {company}\n"
        f"Target Role: {role}\n\n"
        f"Web search snippets:\n{snippet_block[:6000]}\n\n"
        "Build the structured interview intelligence report."
    )
    try:
        return client.complete_json(_STRUCTURE_PROMPT, user_prompt)
    except Exception as exc:
        logger.error("Company research LLM call failed: %s", exc)
        return {
            "company_name": company,
            "target_role": role,
            "focus_areas": [],
            "commonly_asked_questions": [],
            "coding_problems": [],
            "technical_emphasis": [],
            "known_for": "",
        }


# ── Public API ────────────────────────────────────────────────────────────────

def research(company: str, role: str) -> dict:
    """
    Build a company-specific interview knowledge base.

    Fires multiple targeted DuckDuckGo searches, aggregates the raw snippet
    text, then asks the LLM to structure everything into a reusable dict.

    Always returns a valid dict — falls back to pure LLM knowledge if the
    web search is disabled or fails.
    """
    if not settings.RESEARCH_ENABLED:
        logger.info("Research disabled — using LLM-only knowledge for %r", company)
        return _structure(company, role, [])

    queries = [
        f'"{company}" {role} interview experience questions 2024 site:glassdoor.com OR site:reddit.com',
        f'"{company}" software engineer interview leetcode coding problems frequently asked site:leetcode.com/discuss',
        f'"{company}" {role} interview experience site:geeksforgeeks.org OR site:careercup.com OR site:interviewbit.com',
        f'"{company}" technical interview rounds process system design behavioral',
    ]

    all_snippets: list[str] = []
    for query in queries:
        snippets = _ddg_snippets(query, max_results=settings.RESEARCH_MAX_SOURCES)
        all_snippets.extend(snippets)
        if len(all_snippets) >= 15:
            break

    logger.info(
        "Company research for %r/%r: %d snippets from DuckDuckGo",
        company, role, len(all_snippets),
    )
    return _structure(company, role, all_snippets)
