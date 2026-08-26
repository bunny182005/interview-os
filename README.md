<div align="center">

# ⚡ InterviewOS

### *The AI Interviewer that thinks like a Senior Engineer.*

<img src="https://img.shields.io/badge/status-production--ready-22c55e?style=for-the-badge" />
<img src="https://img.shields.io/badge/backend-FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" />
<img src="https://img.shields.io/badge/frontend-React_19-61DAFB?style=for-the-badge&logo=react&logoColor=black" />
<img src="https://img.shields.io/badge/database-PostgreSQL-336791?style=for-the-badge&logo=postgresql&logoColor=white" />
<img src="https://img.shields.io/badge/license-MIT-6c63f7?style=for-the-badge" />

<br/>

<!-- 🖼️ Drop a hero screenshot / GIF of the interview screen here -->
<!-- ![InterviewOS Hero](./assets/hero.png) -->

</div>

<br/>

## 🧠 What is InterviewOS?

**InterviewOS** is a complete **multi-agent pipeline** built to simulate a live, adaptive technical interview. It isn't just a chatbot parsing your resume. It utilizes a swarm of specialized AI agents that plan, generate questions, probe your answers, execute your code, and adapt difficulty in real-time.

Upload your resume, select a target company and role, and jump into an immersive, proctored environment. You get real-time voice TTS/STT interaction, interactive coding rounds, rapid-fire MCQs, and walk away with a hiring-committee-grade performance report.

> No scripted question banks. No static difficulty. Every single interview is generated dynamically from *your* background, grounded in the context of the *company* you are interviewing for.

<br/>

## ✨ Key Features (Fully Implemented)

- 🎙️ **Ultra-Low Latency Voice Interactivity**: Talk to your AI interviewer in real-time. Employs advanced TTS (Text-to-Speech) and STT (Speech-to-Text) using OpenAI models.
- ⚡ **Speculative Pre-Generation**: Zero-latency experience! The backend seamlessly pre-generates your next question in the background while you are still answering the current one.
- 💻 **Live Coding Round (Monaco)**: Features a built-in code editor that executes and evaluates your logic in a secure sandbox environment against live test cases.
- 🏢 **Company-Specific Grounding (Postgres Cached)**: The AI performs real-time DuckDuckGo/LLM research to ask company-specific architecture and coding questions, intelligently caching intel in PostgreSQL to cut load times.
- 🛡️ **Native Proctoring & Anti-Cheat**: Enforces native browser Fullscreen API. Swapping tabs or exiting fullscreen triggers a massive red "Paused" UI. 3 violations automatically terminate your session.
- 📈 **Dynamic Difficulty Adjustment**: Uses an instant, deterministic zero-latency algorithm to adapt questions (`easy` → `medium` → `hard` → `senior` → `staff`) based on your continuous performance momentum.
- ⚡ **Rapid-Fire MCQ Round**: Includes a 10-minute lightning MCQ mode to test foundational knowledge.
- 🧾 **AI-Generated Hiring Report**: Get a detailed breakdown of your strengths, weaknesses, code complexity (Time/Space), and a hiring recommendation visualized via radar charts.
- 🎨 **State-of-the-Art UI**: Built with React Three Fiber (3D), Framer Motion, and Tailwind CSS for a premium dark-mode aesthetic.

<br/>

## 🌌 The Agent Swarm Architecture

InterviewOS operates as a chain of single-responsibility AI agents, coordinated by an explicit state machine (`interview_orchestrator.py`).

```text
Resume PDF
    │
    ▼
┌─────────────────────────┐
│  Resume Intelligence     │  → Structures skills / projects / experience
│  Agent                   │
└────────────┬─────────────┘
             ▼
┌─────────────────────────┐
│  Interview Planner       │  → Builds a stage plan from profile + role
│  Agent                   │
└────────────┬─────────────┘
             ▼
┌─────────────────────────┐
│  Company Research Agent  │  → Pulls deep-dive patterns on target company (Cached)
└────────────┬─────────────┘
             ▼
     ┌───────────────────────────────────────────────┐
     │           Live Interview Loop                 │
     │                                               │
     │  Question Generator  →  Follow-up Agent       │
     │         │                     │               │
     │         ▼                     ▼               │
     │  Evaluation Agent  ⇄  Difficulty Agent        │
     │         │                                     │
     │         ▼                                     │
     │  Memory Agent (Tracks strengths/weaknesses)   │
     └────────────────────┬──────────────────────────┘
                          ▼
              ┌───────────────────────────┐
              │  Report Generation Agent    │  → Hiring verdict + growth plan
              └───────────────────────────┘
```

| Agent | Role |
|---|---|
| 🧬 **Resume Intelligence** | Parses raw PDF text into a structured candidate profile. |
| 🗺️ **Interview Planner** | Builds a stage-by-stage interview plan based on the target company and role. |
| 🌐 **Company Research** | Pulls and caches real-world interview structure patterns of top companies. |
| ❓ **Question Generator** | Generates each question live, grounded in resume, company research, and conversation memory. |
| 🔍 **Follow-up Agent** | Acts like a real interviewer, determining if it needs to dig deeper into an answer. |
| 📊 **Evaluation Agent** | Scores answers across 5 dimensions: accuracy, completeness, confidence, communication, and depth. |
| 📈 **Difficulty Agent** | Adapts difficulty deterministically live: easy → medium → hard → senior → staff. |
| 🧠 **Memory Agent** | Tracks strong/weak topics across the full session. |
| 📄 **Report Generator** | Synthesizes the full transcript into a highly detailed hiring-committee-style verdict. |

<br/>

## 🛠️ Tech Stack

<div align="center">

| Layer | Stack |
|---|---|
| **Backend** | FastAPI · PostgreSQL · SQLAlchemy · Alembic · ThreadPoolExecutor |
| **Frontend** | React 19 · TypeScript · Vite · TailwindCSS |
| **State/Data** | Zustand · TanStack Query · Axios · React Hook Form |
| **Motion/3D UI** | Framer Motion · React Three Fiber (Drei) |
| **AI / Audio** | Provider-agnostic LLM interface (OpenAI wired, TTS/STT pipelines) |
| **Security/Auth**| JWT Auth, Bcrypt Hashing, Fullscreen Proctoring API |

</div>

<br/>

## 🚀 Getting Started

### 1. Configure Environment

```bash
# Clone the repository
git clone https://github.com/bunny182005/interview-os.git

# Set up backend environment variables
cp backend/.env.example backend/.env
# Edit backend/.env and set your OPENAI_API_KEY and DATABASE_URL
```

### 2. Launching Locally (Manual Setup)

```bash
# 1. Start the Backend
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload

# 2. Start the Frontend
cd frontend
cp .env.example .env
npm install
npm run dev
```

### 3. Launching via Docker

```bash
docker compose up --build
```

| Service | URL |
|---|---|
| 🔌 API | `http://localhost:8000` (Swagger at `/docs`) |
| 🖥️ Web | `http://localhost:5173` |

<br/>

## 📁 Project Structure

```text
interviewos/
├── backend/
│   ├── app/
│   │   ├── main.py                 # FastAPI application, CORS, router mounting
│   │   ├── core/                   # Config, database setup, JWT auth
│   │   ├── models/                 # SQLAlchemy models (User, Resume, Interview, Report, CompanyIntelCache)
│   │   ├── schemas/                # Pydantic validation schemas
│   │   ├── api/routes/             # Routers for auth, interviews, voice, reports
│   │   └── services/               
│   │       ├── llm_client.py               # AI interfaces & speculative pre-generation logic
│   │       ├── company_research_service.py # Web search & caching logic
│   │       ├── interview_orchestrator.py   # State machine & background task execution
│   │       └── agents/                     # Individual AI agents
│   ├── alembic/                    # Database migrations
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── pages/                  # Web Views (Dashboard, Interview, Report, etc.)
│   │   ├── components/             # Reusable UI, 3D Canvas, Coding Editor, MCQ Engine
│   │   ├── hooks/                  # Custom React hooks (useFullscreen, useVoiceInterview)
│   │   ├── api/                    # Axios instances & endpoint mapping
│   │   └── store/                  # Zustand state management
│   └── package.json
└── README.md
```

<br/>

<div align="center">

### 🛰️ Built like real infrastructure, not a demo.

*Every agent is pure. Every stage is explicit. Every interview is real.*

</div>
