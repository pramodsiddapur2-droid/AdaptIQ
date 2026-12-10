# AdaptIQ

AdaptIQ is an adaptive AI-powered training plan generator. This repository starts
with a frontend/backend scaffold; feature implementation is intentionally left
for the next steps.

## Requirements mapped to project areas

- **Material intake and extraction:** upload PDF, DOCX, and PPTX files; extract
  and organize content in the backend material service.
- **Material and topic analysis:** detect duplicate materials and classify
  foundational and production-critical topics.
- **Personalized plans:** generate training plans and adapt schedules to each
  learner's available hours, with an LLM integration behind a backend service.
- **Progress tracking:** persist plan and learning progress in SQLite and expose
  it through the API.

## Project layout

```text
frontend/                 React + Vite + Tailwind CSS client
  src/
    components/           Shared UI
    features/             Materials, plans, and progress UI
    services/             Backend API client
    App.jsx
    main.jsx
backend/                  FastAPI application
  app/
    api/routes/           HTTP endpoints
    core/                 Configuration and shared application concerns
    db/                   SQLite schema, initialization, and connections
    models/               Typed database entities
    schemas/              Pydantic API request/response contracts
    services/             SHA-256 material helpers (AI integration kept separate)
  tests/
```

## Step 2: data model and API contracts

SQLite is the source of truth. The initial schema defines materials, extracted
content chunks, topics and material-topic links, training plans, ordered plan
items and prerequisites, and progress entries. Uploaded PDF/DOCX files are
stored under `backend/data/uploads`; set `ADAPTIQ_UPLOAD_DIR` and
`ADAPTIQ_DATABASE_PATH` to override local paths.

Implemented material endpoints:

- `POST /api/v1/materials` — accepts PDF or DOCX and computes a SHA-256 digest.
  Exact matches return the existing material with `duplicate: true`.
- `GET /api/v1/materials` — lists material metadata.
- `GET /api/v1/materials/{id}` — returns metadata, extracted chunks, and linked
  topics (chunks/topics remain empty until their processing step is implemented).

Plan and progress request/response contracts are present in OpenAPI. Their
endpoints return HTTP 501 until the planning/progress implementation step. There
is no semantic duplicate detection, document extraction, AI planning, or frontend
feature behavior in this step.

## Local development

Install dependencies separately in each application directory:

```powershell
cd frontend
npm install
npm run dev
```

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

The backend exposes `/health` and interactive API documentation at `/docs`.

Run the focused backend tests from the backend directory:

```powershell
python -m pytest
```
