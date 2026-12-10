# AdaptIQ

AdaptIQ is a hackathon prototype for an adaptive training-plan generator.
The backend currently provides PDF/DOCX ingestion, transparent rule-based topic
analysis, prerequisite graphs, plan generation, and adaptive scheduling.

## Requirements mapped to project areas

- **Material intake and extraction:** upload PDF and DOCX files; extract text
  into organized chunks in the backend material service.
- **Material and topic analysis:** detect duplicate materials and classify
  foundational and production-critical topics.
- **Personalized plans:** generate learning, practice, and revision activities
  and adapt their schedules to a learner's available hours.
- **Progress tracking:** schedule adaptation reads existing SQLite progress
  entries; progress-writing and reporting endpoints remain unfinished.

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
    services/             Document processing and learning-engine logic
  tests/
```

## Document Library backend

SQLite is the source of truth. The initial schema defines materials, extracted
content chunks, topics and material-topic links, training plans, ordered plan
items and prerequisites, and progress entries. Uploaded PDF/DOCX files are
stored under `backend/data/uploads`; set `ADAPTIQ_UPLOAD_DIR` and
`ADAPTIQ_DATABASE_PATH` to override local paths.

Implemented material endpoints:

- `POST /api/v1/materials` — validates and extracts a PDF or DOCX, computes a
  SHA-256 digest, stores the file and extracted chunks in SQLite. Exact matches
  return the existing material with `duplicate: true`.
- `GET /api/v1/materials` — lists material metadata.
- `GET /api/v1/materials/{id}` — returns metadata, extracted chunks, and linked
  topics.

PDF chunks retain page numbers. DOCX extraction includes paragraphs and table
cells, with heading text used as section labels. Blank, encrypted, corrupted,
and textless documents are rejected with HTTP 422; unsupported file extensions
are rejected with HTTP 415. Image-only PDFs are not OCR-processed.

## Rule-based learning engine

The learning engine is deterministic and rule-based; it does not call an LLM
and should not be presented as real AI. A curated topic catalog identifies
topics from stored text chunks, associates topics with source materials and
chunks, and assigns category, difficulty, and importance. The displayed
importance score uses this transparent weighted formula:

```text
0.40 × foundational + 0.35 × production-critical
+ 0.15 × evidence confidence + 0.10 × catalog importance
```

Prerequisites come from explicit topic rules and are validated for cycles.
Generated plans order learning, practice, and revision activities after their
prerequisites. Required foundational/production-critical topics are not
silently deferred; when remaining time cannot fit them, the API returns HTTP
422 without changing the saved schedule. Other lower-priority topics are
deferred but remain in the plan so a later schedule update can include them.
Completed activities and their session rows are preserved during adaptation;
hours recorded for an in-progress activity are subtracted from its remaining
scheduled work.

Learning-engine endpoints (all under `/api/v1`):

- `POST /materials/{material_id}/topics/identify` — identify topics in one
  processed material.
- `GET /topics` and `GET /topics/{topic_id}` — list topics or retrieve details
  with source and prerequisite references.
- `POST /topics/prerequisites/detect` — infer and validate prerequisite edges.
- `GET /knowledge-graph` — return topic nodes and prerequisite edges.
- `POST /plans` — generate a rule-based plan.
- `GET /plans/{plan_id}` — retrieve the plan and ordered activities.
- `PATCH /plans/{plan_id}/schedule` — update availability and reschedule
  incomplete activities.
- `PATCH /plans/{plan_id}/items/{item_id}/progress` and
  `GET /plans/{plan_id}/progress` are not implemented yet and return HTTP 501.

Example plan-generation request:

```json
{
  "learner_goal": "Learn REST API Design",
  "learner_skill_level": "beginner",
  "available_hours_per_day": 2,
  "target_duration_days": 30,
  "existing_knowledge": []
}
```

Example schedule-adaptation request:

```json
{
  "available_hours_per_day": 1.5
}
```

The legacy `hours_per_week` field is also accepted for both plan creation and
schedule updates. Providing both weekly and daily availability requires them
to agree. Plan generation and retrieval are available, but this prototype
does not provide an LLM, semantic duplicate detection, OCR, or progress-writing
endpoints.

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

Install the backend dependencies and the test-only packages, then run tests
from the backend directory:

```powershell
pip install -r requirements.txt
pip install pytest httpx2
python -m pytest
```
