import logging
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import SessionLocal, get_db
from app.models.resume import Resume
from app.models.user import User
from app.schemas.resume import ResumeResponse
from app.services.agents import resume_agent, github_agent
from app.services.resume_parser import extract_text_from_pdf

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/resumes", tags=["resumes"])

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10MB


def _run_github_validation(resume_id: uuid.UUID, raw_text: str, profile: dict) -> None:
    """
    Background task: run the GitHub validation agent and persist the result.
    Uses its own DB session so it runs independently of the request lifecycle.
    """
    db: Session = SessionLocal()
    try:
        result = github_agent.analyze(raw_text, profile)
        resume = db.get(Resume, resume_id)
        if resume:
            resume.github_validation = result
            db.commit()
            logger.info("GitHub validation complete for resume %s (username=%s)", resume_id, result.get("github_username"))
    except Exception as exc:  # noqa: BLE001
        logger.error("GitHub validation failed for resume %s: %s", resume_id, exc)
        db.rollback()
    finally:
        db.close()


@router.post("/upload", response_model=ResumeResponse)
async def upload_resume(
    file: UploadFile,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if file.content_type != "application/pdf":
        raise HTTPException(status_code=400, detail="Only PDF resumes are supported.")

    file_bytes = await file.read()
    if len(file_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="File too large (max 10MB).")

    try:
        raw_text = extract_text_from_pdf(file_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    profile = resume_agent.analyze_resume(raw_text)

    resume = Resume(
        user_id=current_user.id,
        original_filename=file.filename or "resume.pdf",
        raw_text=raw_text,
        profile=profile,
    )
    db.add(resume)
    db.commit()
    db.refresh(resume)

    # Kick off GitHub validation in the background so the upload response
    # is not blocked. The result will be written back to the DB asynchronously.
    background_tasks.add_task(_run_github_validation, resume.id, raw_text, profile)

    return resume


@router.get("", response_model=list[ResumeResponse])
def list_resumes(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return (
        db.query(Resume)
        .filter(Resume.user_id == current_user.id)
        .order_by(Resume.created_at.desc())
        .all()
    )


@router.get("/{resume_id}", response_model=ResumeResponse)
def get_resume(resume_id: uuid.UUID, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    resume = db.get(Resume, resume_id)
    if not resume or resume.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Resume not found.")
    return resume


@router.get("/{resume_id}/github-validation")
def get_github_validation(
    resume_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Returns the GitHub validation report for a resume.
    While the background task is still running (github_validation is None),
    returns {"status": "pending"}.
    """
    resume = db.get(Resume, resume_id)
    if not resume or resume.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Resume not found.")

    if resume.github_validation is None:
        return {"status": "pending"}

    return {"status": "complete", "data": resume.github_validation}
