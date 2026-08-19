# InterviewOS

**The AI Interviewer that thinks like a Senior Engineer.**

This is a real, runnable foundation for the InterviewOS platform: authentication,
resume upload + AI parsing, a full agentic interview loop (planning, question
generation, adaptive difficulty, follow-ups, evaluation), and a final AI-generated
hiring report — end to end, backed by Postgres, with a polished React frontend.

It is **not** the entire billion-dollar-startup spec verbatim (that includes things
like live company web-research, a code-execution sandbox for the coding round,
voice/video, Celery-based async pipelines, and CI/CD — see "What's scaffolded but
not wired up" below). What's here is real, working code you can run today and
extend piece by piece.

---

## What's fully implemented

**Backend (FastAPI + PostgreSQL + SQLAlchemy)**
- JWT auth (register/login/me)
- Resume upload (PDF) → text extraction → **Resume Intelligence Agent** (LLM call)
  that structures skills/projects/experience/education into a candidate profile
- Interview session lifecycle:
  - **Interview Planner Agent** builds a stage plan from the candidate profile + target company/role
  - **Question Generator Agent** generates each next question, grounded in resume content and conversation memory
  - **Follow-up Agent** decides, after every non-follow-up answer, whether a senior engineer would push further — and generates that follow-up
  - **Evaluation Agent** scores every answer across 5 dimensions (accuracy, completeness, confidence, communication, depth)
  - **Difficulty Agent** adapts difficulty (easy → medium → hard → senior → staff) from the running score
  - **Memory Agent** tracks strong/weak topics and mistakes across the session, fed back into future questions
  - **Report Generation Agent** synthesizes the full transcript into a hiring-committee-style report (scores, strengths, weaknesses, recommendation, learning plan)
- Dashboard summary endpoint (interview count, average score, recent sessions)

Each agent is one file, one responsibility, in `backend/app/services/agents/`.
They're implemented as plain typed Python functions rather than a `langgraph.StateGraph`
runtime, coordinated by `services/interview_orchestrator.py` — a small, explicit state
machine. This keeps the starter dependency-free; swapping the orchestrator body for
an actual LangGraph graph is a mechanical change since every agent function is already
pure (context in, JSON out).

**Frontend (React 19 + TypeScript + Vite + Tailwind)**
- Landing, Login, Register, Dashboard, Resume Upload (drag-and-drop), Company/Role
  selection, a live chat-style Interview screen (transcript, live per-answer scoring,
  adaptive difficulty badge, stage progress), and a Report screen with a radar chart
  and hiring recommendation
- Zustand for auth state (persisted), TanStack Query for server state, Axios client
  with JWT interceptor, React Hook Form for forms, Framer Motion for the landing page
  and transitions

---

## What's scaffolded but not wired up

These need external services / infra this environment doesn't have — the interfaces
are designed so you can drop them in without restructuring:

- **Company Research Agent**: the spec calls for live web/search-tool research on
  the target company. `planner_agent.py` currently reasons about the company name
  the LLM already knows rather than doing live browsing. To add it, create
  `agents/company_research_agent.py` that calls a search API, cache results in a
  `company_research_cache` table, and feed the result into `planner_agent.build_plan`.
- **Coding Interview Agent / Monaco editor**: no code-execution sandbox is wired up
  (running arbitrary user code needs an isolated sandbox, not something to improvise).
  The `interview_orchestrator` stage machine already has a slot for this — add a
  `coding` stage and a `/api/interviews/{id}/run-code` endpoint that calls out to a
  sandboxed runner (e.g. Judge0, a gVisor/Firecracker worker, or Piston).
- **Celery / async task queue**: `docker-compose.yml` already runs Redis; report
  generation and resume parsing currently run synchronously in the request. For
  production, move these into Celery tasks.
- **PDF report export**: the report page renders in-app; add a `/api/reports/{id}/pdf`
  endpoint (e.g. WeasyPrint) when needed.
- **Alembic migrations**: `alembic/` is fully scaffolded and wired to `app.core.config`;
  the app currently calls `Base.metadata.create_all()` on startup for simplicity.
  Run `alembic revision --autogenerate -m "init"` once you're ready to manage schema
  changes properly instead.
- **Tests / CI**: not included in this pass.

---

## Running it

### 1. Configure environment
```bash
cp backend/.env.example backend/.env
# edit backend/.env and set OPENAI_API_KEY
```

### 2. Start everything
```bash
docker compose up --build
```

- API: http://localhost:8000 (Swagger docs at `/docs`)
- Web: http://localhost:5173

### Running without Docker
```bash
# Backend
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
# Point DATABASE_URL in .env at a local Postgres instance
uvicorn app.main:app --reload

# Frontend
cd frontend
cp .env.example .env
npm install
npm run dev
```

---

## Project structure

```
interviewos/
├── backend/
│   ├── app/
│   │   ├── main.py                 # FastAPI app, CORS, router mounting
│   │   ├── core/                   # config, database, security (JWT/hashing)
│   │   ├── models/                 # SQLAlchemy: user, resume, interview, report
│   │   ├── schemas/                # Pydantic request/response DTOs
│   │   ├── api/routes/             # auth, resumes, interviews, reports, dashboard
│   │   └── services/
│   │       ├── llm_client.py       # provider-agnostic LLM interface (OpenAI wired)
│   │       ├── resume_parser.py    # PDF -> raw text
│   │       ├── interview_orchestrator.py   # the state machine coordinating agents
│   │       └── agents/             # one file per agent, one responsibility each
│   ├── alembic/                    # migration scaffolding
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── pages/                  # Landing, Login, Register, Dashboard, ResumeUpload,
│   │   │                           # StartInterview, Interview, Report
│   │   ├── components/ui/          # Button, Card, Input, Badge, ProgressBar
│   │   ├── components/layout/      # Navbar, ProtectedRoute
│   │   ├── api/                    # Axios client + typed endpoint functions
│   │   ├── store/                  # Zustand auth store
│   │   └── types/                  # shared TS types matching backend schemas
│   └── Dockerfile
├── docker-compose.yml
└── README.md
```

## Design notes

Dark theme, Inter for body text, Space Grotesk for display/headings, JetBrains Mono
for the transcript/code-flavored moments, a single violet accent (`#6c63f7`). The
signature UI element is the live interview transcript itself, styled like a
terminal/chat hybrid — question bubbles on the left, your answers on the right, with
an inline score readout after each turn, so the "agent thinking" nature of the
product is visible rather than hidden behind a generic chat UI.
