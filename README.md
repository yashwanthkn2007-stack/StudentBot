# StudentBot — AI Study Companion

StudentBot is a full-stack AI chatbot web application built for college and university students as an AI subject mini project. Powered by Python, Flask, and the official Google Gen AI SDK (`google-genai`), it helps students with studying strategies, exam preparation, coding doubts, CS/engineering concepts, career/internship guidance, and wellbeing support—paired with built-in browser study tools.

---

## Features

- **Real-Time Streaming Chat**: Token-by-token responses over Server-Sent Events (`POST /chat/stream`) with automatic fallback to `POST /chat`.
- **Resilient Model Orchestration**: Retries up to 3 times with exponential backoff (`1s`, `2s`, `4s`) on `429` / `503` errors and automatically falls back once to `GEMINI_FALLBACK_MODEL`.
- **Study Modes**: Segmented mode selector (`Normal`, `Explain simply`, `Exam mode`, `Code helper`) that adapts the system instruction per request.
- **Rich Markdown & Code Blocks**: Sanitized Markdown (`marked.js` + `DOMPurify`) with `highlight.js` syntax highlighting and one-click code copy buttons.
- **Message Actions & History**: Copy, Regenerate, Edit last message, Thumbs up/down feedback (`localStorage`), 3 dynamic follow-up suggestion chips (`POST /suggest`), `.md`/`.txt` export, search filter, and Clear All History confirmation.
- **File Context & Voice**: Attach `.txt` or `.md` notes (up to 100 KB), speech-to-text input (`SpeechRecognition`), and read-aloud replies (`speechSynthesis`).
- **Built-In My Dashboard Drawer**: Overview stats & 7-day focus chart, per-subject Attendance tracker, CGPA + target SGPA calculator, Exams & Tasks manager, upgraded Focus timer (25/5, 50/10, custom), Profile & first-run onboarding.
- **Notes Library & Ask My Notes (`POST /notes/ask`)**: Save per-subject notes (paste or load `.txt`/`.md`, ~1.5 MB browser cap) and ask strictly grounded questions with quoted snippets (`"not found in your notes"` otherwise), plus a `"Use notes for: <subject>"` chat toggle.
- **Quiz Generator (`POST /quiz`)**: Generates 5–10 structured MCQs with instant explanations, tracks weak topics on the Overview, and saves quiz history.
- **Spaced-Repetition Flashcards (`POST /flashcards`)**: Generates flashcards with a 5-box Leitner spaced-repetition scheduler (`1, 2, 4, 7, 14` days) and a `"Review today"` flip-card deck.
- **AI Study Planner (`POST /plan`)**: Builds a 7-day prioritized task plan based on exam proximity, attendance, and weak quiz topics, wired directly to the Focus timer (`Start focus`) and task completion prompt.
- **Quota-Friendly Defaults & Hardening**: Follow-up suggestions (`/suggest`) OFF by default, clear daily-quota offline message, flat dark/light theme toggle, per-IP rate limiting (30 req/min), LRU session eviction, localhost-only CORS, and API key redaction in logs.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Backend** | Python 3.12, Flask 3.1.3, Flask-CORS 6.0.5, python-dotenv 1.2.4 |
| **AI SDK** | Official Google Gen AI SDK (`google-genai` 3.6.1) |
| **Frontend** | Semantic HTML5, Vanilla CSS3 (Custom Properties), Vanilla ES6 JavaScript |
| **Client Libraries (CDN)** | `marked.js`, `DOMPurify`, `highlight.js` |
| **Browser APIs** | `Fetch` ReadableStream (SSE), `localStorage`, `FileReader`, `Web Speech API`, `Web Audio API` |

---

## Architecture Diagram

```text
+-------------------------------------------------------------------+
|                     Browser (HTML + CSS + JS)                     |
|  - Welcome / Chat UI, Markdown + DOMPurify + highlight.js         |
|  - localStorage (sessions, theme, feedback), Study Tools, Voice   |
+---------------------------------+---------------------------------+
                                  |
             HTTP / SSE (localhost CORS, JSON payloads)
                                  v
+-------------------------------------------------------------------+
|                        Flask Backend (app.py)                     |
|  - Per-IP Rate Limiter (30 req/min) & Input Validation            |
|  - LRU Session Memory (OrderedDict: max 100 sessions, 20 turns)   |
|  - Per-Request Mode System Prompt + Resilience Wrapper            |
|    (1s -> 2s -> 4s backoff on 429/503 + Fallback Model)           |
+---------------------------------+---------------------------------+
                                  |
                      google-genai SDK (HTTPS)
                                  v
+-------------------------------------------------------------------+
|                        Google Gemini API                          |
|  Primary: GEMINI_MODEL          Fallback: GEMINI_FALLBACK_MODEL   |
+-------------------------------------------------------------------+
```

---

## Setup Steps (Windows)

1. **Navigate to the project directory**:
   ```powershell
   cd d:\Aichatbot\studentbot
   ```
2. **Create and activate a virtual environment**:
   ```powershell
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   ```
3. **Install pinned dependencies**:
   ```powershell
   pip install -r requirements.txt
   ```
4. **Configure environment variables**:
   ```powershell
   Copy-Item .env.example .env
   ```
   Open `.env` and set your valid `GEMINI_API_KEY`:
   ```env
   GEMINI_API_KEY=your_actual_gemini_api_key
   GEMINI_MODEL=gemini-4-hydrogen
   GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite
   ```

---

## How to Run

**Development mode** (auto-reloads on code edits):
```powershell
.\venv\Scripts\python.exe app.py
```

**Production-safe mode** (`debug=False`):
```powershell
$env:FLASK_ENV="production"
.\venv\Scripts\python.exe app.py
```

**Production WSGI (Render / Linux)**:
```bash
gunicorn app:app --workers 1 --threads 4 --timeout 120
```

Open **http://127.0.0.1:5000** in your browser.

**Run automated tests**:
```powershell
.\venv\Scripts\python.exe -m unittest discover -s tests -v
```

---

## Deploy on Vercel

StudentBot is configured for **Vercel's Flask serverless runtime**:

1. **Import the GitHub repository** in Vercel (Root Directory: `.` if deploying `StudentBot` repo).
2. **Environment Variables** (set in Vercel Project Settings → Environment Variables):
   - `GEMINI_API_KEY`: your Gemini API key
   - `GEMINI_MODEL`: `gemini-4-hydrogen`
   - `GEMINI_FALLBACK_MODEL`: `gemini-3.5-flash-lite`
   - `FLASK_ENV`: `production`
3. **Static Assets (`public/static/`)**: Vercel ignores Flask's default `static/` folder, so CSS and JS live under `public/static/` and are served directly by Vercel's CDN at `/static/css/style.css` and `/static/js/app.js`. Locally, `Flask(__name__, static_folder="public/static", static_url_path="/static")` serves the exact same paths.
4. **Stateless Design**: Serverless functions do not share process memory across invocations. The browser stores conversations in `localStorage` and sends the last 20 turns (`history: [{role, text}]`, capped at ~60 KB on the backend) with each `/chat` and `/chat/stream` request (and up to 4 turns with `/suggest`). `/reset` is a stateless no-op, and per-IP rate limiting is best-effort per warm instance.
5. **Function Timeout**: `vercel.json` sets `maxDuration: 60` for `app.py` so SSE streaming (`/chat/stream`) and Gemini retries complete cleanly, while `.vercelignore` excludes `venv/`, `tests/`, `__pycache__/`, and `.env`.

---

## Project Structure

```text
studentbot/
├── app.py                  # Flask entry point (stateless chat, SSE streaming, Gemini resilience)
├── rag.py                  # Lightweight TF-IDF RAG chunking & retrieval
├── requirements.txt        # Pinned Python dependencies (Flask, google-genai, scikit-learn)
├── vercel.json             # Vercel serverless function config (maxDuration)
├── .vercelignore           # Excludes venv, tests, __pycache__, .env from deploys
├── .env.example            # Environment variable template
├── .gitignore              # Ignores .env, venv/, __pycache__/
├── README.md               # Project documentation & viva Q&A
├── templates/
│   └── index.html          # Semantic UI, modals, Study Tools drawer, CDN scripts
├── public/
│   └── static/
│       ├── css/
│       │   └── style.css   # Flat black/white design system (dark & light themes)
│       └── js/
│           └── app.js      # SSE client, stateless history, RAG source chips, tools
└── tests/
    ├── test_api.py         # Backend API & stateless flow tests
    └── test_rag.py         # RAG unit & integration tests
```
└── tests/
    └── test_api.py         # Unit & validation tests (mocked Gemini client)
```

---

## API Endpoints

| Method | Endpoint | Request Body / Params | Response |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | — | Renders `templates/index.html` |
| `GET` | `/health` | — | `200` `{"status": "ok", "model": "..."}` |
| `GET` | `/favicon.ico` | — | `200` inline SVG icon |
| `POST` | `/chat` | `{message, session_id?, mode?, attachment?, replace_last?, student_context?}` | `200` `{"reply", "timestamp", "model"}` |
| `POST` | `/chat/stream` | `{message, session_id?, mode?, attachment?, replace_last?, student_context?}` | `text/event-stream` (`{"text"}`, `{"done", "timestamp", "model"}`, or `{"error"}`) |
| `POST` | `/notes/ask` | `{question, notes}` (`notes` string or `[{title, subject, text}]`) | `200` `{"answer", "sources": [{title, subject, snippet, score}], "model", "timestamp"}` |
| `POST` | `/quiz` | `{notes, count (5-10), difficulty}` | `200` `{"questions": [{question, options[4], answerIndex, explanation, topic}], "model"}` |
| `POST` | `/flashcards` | `{notes, count (3-20)}` | `200` `{"cards": [{front, back, topic}], "model"}` |
| `POST` | `/plan` | `{subjects, exams, hoursPerDay, startDate, weakTopics?}` | `200` `{"tasks": [{date, subject, task, minutes}], "model"}` |
| `POST` | `/suggest` | `{session_id?}` | `200` `{"suggestions": ["...", "...", "..."]}` |
| `POST` | `/reset` | `{session_id?}` | `200` `{"status": "ok", "session_id", "cleared"}` |

---

## How the RAG Pipeline Works

StudentBot uses a lightweight, zero-GPU **Retrieval-Augmented Generation (RAG)** pipeline in `rag.py` powered by `scikit-learn` (`TfidfVectorizer` + cosine similarity) so large notes and multi-page PDFs stay fast and accurate even on free-tier hosting:

```text
  Saved Notes / PDFs
         │
         ▼
  chunk_text(size=800, overlap=150)   ──▶ prefers paragraph / sentence boundaries
         │                                keeps {title, subject, chunk_index}
         ▼
  TfidfVectorizer(english, (1,2)-grams, sublinear_tf=True)
         │
         ├──▶ cosine_similarity(question, chunks) ──▶ top-k (k=5, min_score=0.05)
         │                                                 │
         │                                                 ▼
         │                                    Strict Grounded Prompt ──▶ Gemini
         │                                                 │
         │                                                 ▼
         │                                   {answer, sources[], model}
         │
         └──▶ For /quiz & /flashcards (>20k chars):
              bucketed TF-IDF centrality picks representative chunks across the full doc
```


## Model Fallback & Retry Design

1. **SDK Retry Isolation**: The `genai.Client` is initialized with `HttpRetryOptions(attempts=1)` and a 30-second HTTP timeout so hidden SDK retries do not stack invisibly.
2. **Exponential Backoff**: Every request first attempts `GEMINI_MODEL`. On transient `429` (`RESOURCE_EXHAUSTED`) or `503` (`UNAVAILABLE`) errors, it retries up to **3 times** with delays of **1s, 2s, and 4s**.
3. **Automatic Fallback**: If the primary model still fails after retries (or encounters a non-`ValueError` upstream failure), `_call_with_resilience` retries **once** with `GEMINI_FALLBACK_MODEL`.
4. **Secret-Safe Logging**: Every failure logs model name, attempt number, status code, and a secret-redacted error message to `stderr`.

---

## Limitations

- **In-Memory Backend State**: Backend `session_histories` and per-IP rate-limit buckets are stored in Python process memory (cleared on server restart and not shared across multi-worker Gunicorn instances).
- **Single-Turn Attachment Context**: Attached `.txt`/`.md` files are capped at 100 KB and sent inline in the conversation turn rather than indexed in a vector database.
- **Browser API Variance**: Web Speech STT (`SpeechRecognition`) and TTS (`speechSynthesis`) depend on browser support (Chrome/Edge provide the best support).
- **No User Authentication**: Designed as a single-user / local mini project rather than a multi-tenant hosted SaaS.

---

## Future Scope

- Persistent database storage (SQLite / PostgreSQL) for multi-device chat sync.
- Retrieval-Augmented Generation (RAG) over uploaded PDF lecture notes and textbooks.
- Flashcard deck generation and spaced-repetition scheduling inside Study Tools.
- Code execution sandbox for testing Python/C++ snippets directly in chat.

---

