"""
GitHub Validation Agent.

Single responsibility: given a resume's raw text and structured profile,
  1. Detect the candidate's GitHub username / profile URL from the text.
  2. Fetch their public repositories via the GitHub REST API.
  3. For each project claimed in the resume's profile, verify whether a
     matching repo exists and whether the claimed technologies are actually
     present (language, topics, README keywords).
  4. Return a structured validation report.

No authentication token is required for public repos (60 req/hr unauthenticated).
If a GITHUB_TOKEN is configured in settings, it is used to raise the limit to
5 000 req/hr.
"""
from __future__ import annotations

import logging
import re
import time
from difflib import SequenceMatcher
from typing import Any

import httpx

from app.core.config import get_settings
from app.services.llm_client import get_llm_client

logger = logging.getLogger(__name__)
settings = get_settings()

_GITHUB_API = "https://api.github.com"
_GITHUB_URL_RE = re.compile(
    r"github\.com/([A-Za-z0-9](?:[A-Za-z0-9\-]{0,37}[A-Za-z0-9])?)",
    re.IGNORECASE,
)

# Similarity threshold for fuzzy project-name matching (0-1).
_SIMILARITY_THRESHOLD = 0.55

# How many README characters to send to the LLM (keep tokens low).
_README_SNIPPET_LEN = 2000


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _github_headers() -> dict[str, str]:
    headers: dict[str, str] = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    token = getattr(settings, "GITHUB_TOKEN", "")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


def _get(url: str, params: dict | None = None) -> dict | list | None:
    """Make a single GET request to the GitHub API with light error handling."""
    try:
        with httpx.Client(timeout=10.0) as client:
            resp = client.get(url, params=params, headers=_github_headers())
        if resp.status_code == 404:
            return None
        if resp.status_code == 403:
            logger.warning("GitHub API rate limit hit: %s", resp.headers.get("X-RateLimit-Reset"))
            return None
        resp.raise_for_status()
        return resp.json()
    except Exception as exc:  # noqa: BLE001
        logger.warning("GitHub API request failed (%s): %s", url, exc)
        return None


def _detect_github_username(raw_text: str) -> str | None:
    """Extract the first GitHub username found in the resume text."""
    matches = _GITHUB_URL_RE.findall(raw_text)
    # Filter out known GitHub path segments that aren't usernames.
    _SKIP = {"features", "pricing", "about", "login", "signup", "explore", "topics",
              "trending", "marketplace", "sponsors", "orgs", "apps"}
    for match in matches:
        username = match.split("/")[0]  # take only the username segment
        if username.lower() not in _SKIP:
            return username
    return None


def _fetch_repos(username: str) -> list[dict]:
    """Fetch all public repos (up to 100) for a GitHub user."""
    result = _get(f"{_GITHUB_API}/users/{username}/repos", params={"per_page": 100, "sort": "pushed"})
    if not isinstance(result, list):
        return []
    return result


def _fetch_readme(username: str, repo_name: str) -> str:
    """Download the README for a repo and return decoded text (or empty string)."""
    data = _get(f"{_GITHUB_API}/repos/{username}/{repo_name}/readme")
    if not isinstance(data, dict):
        return ""
    import base64
    content = data.get("content", "")
    encoding = data.get("encoding", "")
    if encoding == "base64":
        try:
            return base64.b64decode(content).decode("utf-8", errors="replace")[:_README_SNIPPET_LEN]
        except Exception:  # noqa: BLE001
            pass
    return content[:_README_SNIPPET_LEN]


def _similarity(a: str, b: str) -> float:
    return SequenceMatcher(None, a.lower(), b.lower()).ratio()


def _best_matching_repo(project_name: str, repos: list[dict]) -> dict | None:
    """Return the repo with the highest name/description similarity, above threshold."""
    best: dict | None = None
    best_score = 0.0
    for repo in repos:
        name_score = _similarity(project_name, repo.get("name", ""))
        desc_score = _similarity(project_name, repo.get("description") or "")
        score = max(name_score, desc_score)
        if score > best_score:
            best_score = score
            best = repo
    if best_score >= _SIMILARITY_THRESHOLD:
        return best
    return None


def _collect_repo_technologies(repo: dict) -> list[str]:
    """Collect technologies from a repo's language, topics, and description."""
    techs: list[str] = []
    lang = repo.get("language")
    if lang:
        techs.append(lang)
    techs.extend(repo.get("topics", []) or [])
    return [t.lower() for t in techs if t]


def _validate_project_with_llm(
    project_name: str,
    claimed_technologies: list[str],
    repo: dict,
    readme_snippet: str,
) -> dict:
    """Use the LLM to produce a structured validation for a single project."""
    client = get_llm_client()
    system_prompt = (
        "You are a technical verification assistant. Given a resume project claim and the "
        "actual GitHub repository data, verify whether the claimed technologies and "
        "implementations are accurately represented.\n"
        "Respond with ONLY a JSON object:\n"
        "{\n"
        '  "status": "verified" | "partial" | "inconsistent" | "not_found",\n'
        '  "verified_technologies": ["..."],\n'
        '  "missing_technologies": ["..."],\n'
        '  "inconsistencies": ["..."],\n'
        '  "notes": "2-3 sentence summary"\n'
        "}"
    )
    user_prompt = (
        f"Project claimed in resume: {project_name}\n"
        f"Claimed technologies: {claimed_technologies}\n\n"
        f"GitHub repo name: {repo.get('name')}\n"
        f"GitHub repo description: {repo.get('description') or 'N/A'}\n"
        f"Primary language: {repo.get('language') or 'N/A'}\n"
        f"Topics: {repo.get('topics', [])}\n"
        f"Stars: {repo.get('stargazers_count', 0)}\n"
        f"Last pushed: {repo.get('pushed_at', 'unknown')}\n\n"
        f"README excerpt:\n{readme_snippet or '(no README found)'}"
    )
    return client.complete_json(system_prompt, user_prompt)


def _generate_overall_verdict(validation_entries: list[dict], username: str | None) -> dict:
    """Use the LLM to synthesise an overall verdict and credibility score."""
    client = get_llm_client()
    system_prompt = (
        "You are a technical recruiter reviewing a GitHub validation report. "
        "Based on the per-project validation results, produce an overall verdict.\n"
        "Respond with ONLY a JSON object:\n"
        "{\n"
        '  "overall_verdict": "string - 2-3 sentences",\n'
        '  "credibility_score": 0-100\n'
        "}\n"
        "credibility_score 0 = all claims are false/unverifiable, "
        "100 = all claims are fully verified and impressive."
    )
    user_prompt = (
        f"GitHub username: {username or 'unknown'}\n"
        f"Per-project validations:\n{validation_entries}"
    )
    result = client.complete_json(system_prompt, user_prompt)
    return result


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def analyze(raw_text: str, profile: dict) -> dict:
    """
    Main entry point.  Detects the GitHub username from the resume, fetches
    repos, and validates each project listed in profile["projects"].

    Returns a dict with keys:
      github_username, github_profile_url, repos_found, validation,
      overall_verdict, credibility_score
    """
    username = _detect_github_username(raw_text)

    if not username:
        return {
            "github_username": None,
            "github_profile_url": None,
            "repos_found": [],
            "validation": [],
            "overall_verdict": (
                "No GitHub profile URL was found in the resume. "
                "Project claims cannot be independently verified."
            ),
            "credibility_score": None,
        }

    github_profile_url = f"https://github.com/{username}"
    repos = _fetch_repos(username)

    if not repos:
        return {
            "github_username": username,
            "github_profile_url": github_profile_url,
            "repos_found": [],
            "validation": [],
            "overall_verdict": (
                f"GitHub profile @{username} was found but has no public repositories, "
                "or the account could not be accessed. Project claims cannot be verified."
            ),
            "credibility_score": 10,
        }

    repos_found = [
        {
            "name": r.get("name"),
            "url": r.get("html_url"),
            "description": r.get("description"),
            "language": r.get("language"),
            "stars": r.get("stargazers_count", 0),
        }
        for r in repos
    ]

    projects: list[dict] = profile.get("projects", [])
    validation_entries: list[dict] = []

    for project in projects:
        project_name: str = project.get("name", "")
        claimed_technologies: list[str] = project.get("technologies", [])

        matching_repo = _best_matching_repo(project_name, repos)

        if matching_repo is None:
            validation_entries.append({
                "project_name": project_name,
                "repo_url": None,
                "claimed_technologies": claimed_technologies,
                "detected_technologies": [],
                "status": "not_found",
                "verified_technologies": [],
                "missing_technologies": claimed_technologies,
                "inconsistencies": [],
                "notes": (
                    f"No public GitHub repository matching '{project_name}' was found "
                    f"in the @{username} account."
                ),
            })
            continue

        readme = _fetch_readme(username, matching_repo["name"])
        detected_techs = _collect_repo_technologies(matching_repo)

        # Small delay to stay within rate limits for the LLM calls.
        time.sleep(0.5)

        llm_result = _validate_project_with_llm(
            project_name=project_name,
            claimed_technologies=claimed_technologies,
            repo=matching_repo,
            readme_snippet=readme,
        )

        validation_entries.append({
            "project_name": project_name,
            "repo_url": matching_repo.get("html_url"),
            "claimed_technologies": claimed_technologies,
            "detected_technologies": detected_techs,
            "status": llm_result.get("status", "partial"),
            "verified_technologies": llm_result.get("verified_technologies", []),
            "missing_technologies": llm_result.get("missing_technologies", []),
            "inconsistencies": llm_result.get("inconsistencies", []),
            "notes": llm_result.get("notes", ""),
        })

    verdict_data = _generate_overall_verdict(validation_entries, username)

    return {
        "github_username": username,
        "github_profile_url": github_profile_url,
        "repos_found": repos_found,
        "validation": validation_entries,
        "overall_verdict": verdict_data.get("overall_verdict", ""),
        "credibility_score": verdict_data.get("credibility_score"),
    }
