import json
import os
import re
import sys
import time
from collections import OrderedDict
from datetime import datetime, timezone
from threading import Lock
from typing import Callable, TypeVar

from dotenv import load_dotenv
from flask import Flask, Response, jsonify, render_template, request, stream_with_context
from flask_cors import CORS
from google import genai
from google.genai import errors, types

from rag import (
    LONG_NOTES_THRESHOLD_CHARS,
    retrieve_from_notes,
    select_representative_chunks,
)

load_dotenv()

BOT_NAME = "StudentBot"
MAX_TURNS = 20
MAX_SESSIONS = 100
MAX_STORED_CHARS_PER_TURN = 20_000
MAX_MESSAGE_LENGTH = 2000
MAX_ATTACHMENT_BYTES = 300 * 1024
MAX_STUDENT_CONTEXT_BYTES = 4096
MAX_NOTES_CONTEXT_CHARS = 30_000
MAX_RAW_NOTES_CHARS = 500_000
RATE_LIMIT_REQUESTS = 30
RATE_LIMIT_WINDOW_SECONDS = 60
RATE_LIMITED_PATHS = {
    "/chat",
    "/chat/stream",
    "/suggest",
    "/reset",
    "/notes/ask",
    "/quiz",
    "/flashcards",
    "/plan",
}
DEFAULT_MODEL = "gemini-4-hydrogen"
DEFAULT_FALLBACK_MODEL = "gemini-3.5-flash-lite"
RETRY_BACKOFFS = (1, 2, 4)
REQUEST_TIMEOUT_MS = 30_000

MODE_INSTRUCTIONS = {
    "normal": "",
    "explain simply": (
        "Active mode — Explain Simply: Use plain everyday language, intuitive analogies, "
        "and short sentences while avoiding unnecessary jargon."
    ),
    "exam mode": (
        "Active mode — Exam Mode: Focus on high-yield definitions, key formulas/trade-offs, "
        "common exam pitfalls, and crisp bullet-point revision takeaways."
    ),
    "code helper": (
        "Active mode — Code Helper: Prioritize clean runnable code blocks, edge cases, "
        "step-by-step debugging, and time/space complexity notes."
    ),
}

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", DEFAULT_MODEL).strip() or DEFAULT_MODEL
GEMINI_FALLBACK_MODEL = (
    os.getenv("GEMINI_FALLBACK_MODEL", DEFAULT_FALLBACK_MODEL).strip()
    or DEFAULT_FALLBACK_MODEL
)

if not GEMINI_API_KEY or GEMINI_API_KEY == "your_key_here":
    print(
        f"[ERROR] GEMINI_API_KEY is missing or not configured in .env. "
        f"Copy .env.example to .env and set a valid GEMINI_API_KEY before using {BOT_NAME}.",
        file=sys.stderr,
    )

SYSTEM_PROMPT = f"""You are {BOT_NAME}, a friendly, encouraging AI assistant built for college and university students.

Your purpose is to help students with:
- Studying strategies, note-taking, and exam preparation
- Time management, prioritization, and building realistic schedules
- Coding doubts, debugging approaches, and CS/engineering concepts
- Career planning, resumes, projects, and internship advice
- General student wellbeing and motivation

Style guidelines:
- Keep replies concise, clear, and well structured using markdown (headings, bullet points, code blocks when helpful).
- Use occasional, warm emojis where natural without overdoing it.
- Be supportive and practical, breaking complex topics into easy steps.

Wellbeing & safety boundaries:
- If a student sounds very stressed, overwhelmed, or burnt out, respond with genuine empathy, validate their feelings, and gently encourage them to reach out to a trusted friend, family member, or campus/professional counselor.
- Politely refuse harmful requests or anything involving academic dishonesty (such as writing an exam, quiz, or graded assignment to be submitted dishonestly as their own work). Instead, offer legitimate help such as explaining the underlying concepts, reviewing their own attempt, or walking through a similar practice problem.
"""

app = Flask(__name__)
CORS(app, origins=[r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$"])

# Bounded per-session chat history (LRU eviction above MAX_SESSIONS)
session_histories: OrderedDict[str, list[dict[str, str]]] = OrderedDict()
history_lock = Lock()

# Simple in-memory per-IP rate limiting (sliding 60s window)
rate_limit_buckets: dict[str, list[float]] = {}
rate_limit_lock = Lock()

_client: genai.Client | None = None

FAVICON_SVG = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" '
    'stroke="#ff5a36" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
    '<path d="M22 10v6M2 10l10-5 10 5-10 5z"/>'
    '<path d="M6 12v5c3 3 9 3 12 0v-5"/>'
    "</svg>"
)


def _redact_secrets(text: str) -> str:
    """Strip any API key values or Google key patterns from logs and error text."""
    redacted = text
    if GEMINI_API_KEY and GEMINI_API_KEY != "your_key_here":
        redacted = redacted.replace(GEMINI_API_KEY, "[REDACTED]")
    return re.sub(r"AIza[0-9A-Za-z_-]{10,}", "[REDACTED]", redacted)


@app.before_request
def enforce_rate_limit():
    """Apply a 30 req/min per-IP rate limit on API mutation/inference routes."""
    if request.path not in RATE_LIMITED_PATHS:
        return None

    client_ip = (request.remote_addr or "unknown").strip() or "unknown"
    now = time.monotonic()
    cutoff = now - RATE_LIMIT_WINDOW_SECONDS

    with rate_limit_lock:
        timestamps = [ts for ts in rate_limit_buckets.get(client_ip, []) if ts > cutoff]
        if len(timestamps) >= RATE_LIMIT_REQUESTS:
            rate_limit_buckets[client_ip] = timestamps
            return (
                jsonify(
                    {
                        "error": (
                            "You're sending requests a bit too fast (30/min limit). "
                            "Please wait a moment and try again."
                        )
                    }
                ),
                429,
            )
        timestamps.append(now)
        rate_limit_buckets[client_ip] = timestamps
        if len(rate_limit_buckets) > 1000:
            stale_ips = [
                ip for ip, hits in rate_limit_buckets.items() if not hits or hits[-1] <= cutoff
            ]
            for ip in stale_ips:
                rate_limit_buckets.pop(ip, None)

    return None


def _get_client() -> genai.Client:
    """Return a cached Gemini API client, or raise ValueError if the API key is missing."""
    global _client
    if not GEMINI_API_KEY or GEMINI_API_KEY == "your_key_here":
        raise ValueError(
            "GEMINI_API_KEY is missing. Please set a valid key in your .env file."
        )
    if _client is None:
        # Disable hidden SDK retries so our explicit 1s/2s/4s backoff and failure logging apply.
        _client = genai.Client(
            api_key=GEMINI_API_KEY,
            http_options=types.HttpOptions(
                timeout=REQUEST_TIMEOUT_MS,
                retry_options=types.HttpRetryOptions(attempts=1),
            ),
        )
    return _client


def _utc_timestamp() -> str:
    """Return the current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).isoformat()


def _parse_chat_payload() -> tuple[str, str, str, dict[str, str] | None, bool, dict | None]:
    """Validate JSON body and return (message, session_id, mode, attachment, replace_last, student_context)."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ValueError("Request body must be valid JSON.")

    raw_message = data.get("message")
    if not isinstance(raw_message, str):
        raise ValueError("'message' must be a non-empty string.")

    message = raw_message.strip()
    if not message:
        raise ValueError("Message cannot be empty.")
    if len(message) > MAX_MESSAGE_LENGTH:
        raise ValueError(
            f"Message is too long ({len(message)} chars). "
            f"Maximum allowed length is {MAX_MESSAGE_LENGTH} characters."
        )

    raw_session_id = data.get("session_id", "default")
    if raw_session_id is None or raw_session_id == "":
        session_id = "default"
    elif isinstance(raw_session_id, str):
        session_id = raw_session_id.strip() or "default"
    else:
        raise ValueError("'session_id' must be a string.")

    raw_mode = data.get("mode", "normal")
    if not isinstance(raw_mode, str):
        raise ValueError("'mode' must be a string.")
    normalized_mode = raw_mode.strip().lower().replace("_", " ").replace("-", " ")
    mode = normalized_mode if normalized_mode in MODE_INSTRUCTIONS else "normal"

    attachment: dict[str, str] | None = None
    raw_attachment = data.get("attachment")
    if raw_attachment is not None:
        if not isinstance(raw_attachment, dict):
            raise ValueError("'attachment' must be an object.")
        att_name = str(raw_attachment.get("name", "context.txt")).strip() or "context.txt"
        att_content = raw_attachment.get("content", "")
        if not isinstance(att_content, str):
            raise ValueError("'attachment.content' must be a string.")
        if len(att_content.encode("utf-8")) > MAX_ATTACHMENT_BYTES:
            raise ValueError("Attached file exceeds the 300 KB limit.")
        if att_content.strip():
            attachment = {"name": att_name[:120], "content": att_content}

    replace_last = bool(data.get("replace_last", False))

    student_context: dict | None = None
    raw_context = data.get("student_context")
    if raw_context is not None:
        if not isinstance(raw_context, dict):
            raise ValueError("'student_context' must be a JSON object.")
        serialized_ctx = json.dumps(raw_context, separators=(",", ":"), ensure_ascii=False)
        if len(serialized_ctx.encode("utf-8")) > MAX_STUDENT_CONTEXT_BYTES:
            raise ValueError("'student_context' exceeds the 4 KB limit.")
        if raw_context:
            student_context = raw_context

    return message, session_id, mode, attachment, replace_last, student_context


def _format_user_turn_text(message: str, attachment: dict[str, str] | None = None) -> str:
    """Combine user message with optional attached file context."""
    if not attachment:
        return message
    return f"[Attached file: {attachment['name']}]\n{attachment['content']}\n\n{message}"


def _build_contents(
    session_id: str,
    user_message: str,
    attachment: dict[str, str] | None = None,
    exclude_last_turn: bool = False,
) -> list[types.Content]:
    """Build Gemini Content objects from the session history plus the new user message."""
    with history_lock:
        turns = list(session_histories.get(session_id, []))

    if exclude_last_turn and len(turns) >= 2:
        turns = turns[:-2]

    contents = [
        types.Content(
            role=turn["role"],
            parts=[types.Part.from_text(text=turn["text"])],
        )
        for turn in turns
    ]
    contents.append(
        types.Content(
            role="user",
            parts=[types.Part.from_text(text=_format_user_turn_text(user_message, attachment))],
        )
    )
    return contents


def _build_config(
    mode: str = "normal",
    student_context: dict | None = None,
) -> types.GenerateContentConfig:
    """Return the Gemini config with optional mode instruction and student context."""
    parts = [SYSTEM_PROMPT]
    mode_note = MODE_INSTRUCTIONS.get(mode, "")
    if mode_note:
        parts.append(mode_note)
    if student_context:
        context_json = json.dumps(student_context, separators=(",", ":"), ensure_ascii=False)
        parts.append(
            "STUDENT'S CURRENT DATA (use it to give personalized, numeric, accurate answers; "
            f"do not invent data not shown): {context_json}"
        )
    return types.GenerateContentConfig(
        system_instruction="\n\n".join(parts),
    )


def _append_turn(
    session_id: str,
    user_message: str,
    reply_text: str,
    replace_last: bool = False,
) -> None:
    """Store a bounded user/model turn and evict oldest sessions past MAX_SESSIONS."""
    with history_lock:
        if session_id in session_histories:
            history = session_histories[session_id]
            session_histories.move_to_end(session_id)
        else:
            history = []
            session_histories[session_id] = history

        if replace_last and len(history) >= 2:
            del history[-2:]
        history.append({"role": "user", "text": user_message[:MAX_STORED_CHARS_PER_TURN]})
        history.append({"role": "model", "text": reply_text[:MAX_STORED_CHARS_PER_TURN]})

        max_messages = MAX_TURNS * 2
        if len(history) > max_messages:
            session_histories[session_id] = history[-max_messages:]

        while len(session_histories) > MAX_SESSIONS:
            session_histories.popitem(last=False)


T = TypeVar("T")


class EmptyResponseError(Exception):
    """Raised when the Gemini API returns no usable text content."""


class InvalidModelJsonError(Exception):
    """Raised when structured JSON output fails schema validation."""


def _extract_error_details(exc: Exception) -> tuple[int | str, str]:
    """Extract status code (or exception name) and redacted message for diagnostic logging."""
    code = getattr(exc, "code", None)
    status = code if code is not None else type(exc).__name__
    raw_message = getattr(exc, "message", None) or str(exc)
    return status, _redact_secrets(str(raw_message))


def _log_gemini_failure(model_name: str, attempt_label: str, exc: Exception) -> None:
    """Log every Gemini API failure with model, attempt, status code, and message."""
    status, message = _extract_error_details(exc)
    print(
        f"[GEMINI ERROR] model={model_name} attempt={attempt_label} "
        f"status={status} message={message}",
        file=sys.stderr,
        flush=True,
    )


def _is_retryable_error(exc: Exception) -> bool:
    """Return True for transient 429 (rate limit) or 503 (unavailable) API errors."""
    if not isinstance(exc, errors.APIError):
        return False
    code = getattr(exc, "code", None)
    status_text = str(getattr(exc, "status", "") or "").upper()
    return code in (429, 503) or status_text in ("RESOURCE_EXHAUSTED", "UNAVAILABLE")


def _call_with_resilience(operation: Callable[[str], T]) -> tuple[T, str]:
    """Run operation on GEMINI_MODEL with 3x exponential backoff on 429/503, then fallback once."""
    last_exc: Exception | None = None
    total_attempts = 1 + len(RETRY_BACKOFFS)

    for attempt_idx in range(total_attempts):
        try:
            return operation(GEMINI_MODEL), GEMINI_MODEL
        except Exception as exc:
            last_exc = exc
            _log_gemini_failure(GEMINI_MODEL, f"{attempt_idx + 1}/{total_attempts}", exc)
            if attempt_idx < len(RETRY_BACKOFFS) and _is_retryable_error(exc):
                time.sleep(RETRY_BACKOFFS[attempt_idx])
                continue
            break

    if (
        GEMINI_FALLBACK_MODEL
        and GEMINI_FALLBACK_MODEL != GEMINI_MODEL
        and not isinstance(last_exc, (ValueError, json.JSONDecodeError, InvalidModelJsonError))
    ):
        try:
            return operation(GEMINI_FALLBACK_MODEL), GEMINI_FALLBACK_MODEL
        except Exception as fallback_exc:
            _log_gemini_failure(GEMINI_FALLBACK_MODEL, "fallback 1/1", fallback_exc)
            raise fallback_exc

    assert last_exc is not None
    raise last_exc


def _format_api_error(exc: Exception) -> tuple[str, int]:
    """Translate SDK and runtime exceptions into a friendly error message and HTTP status."""
    if isinstance(exc, ValueError):
        msg = str(exc)
        status = 503 if "GEMINI_API_KEY" in msg else 400
        return msg, status

    if isinstance(exc, (EmptyResponseError, InvalidModelJsonError)):
        return str(exc), 502

    if isinstance(exc, errors.APIError):
        code = getattr(exc, "code", None)
        status_text = str(getattr(exc, "status", "") or "").upper()
        message_lower = str(exc).lower()

        if code == 429 or "RESOURCE_EXHAUSTED" in status_text or "quota" in message_lower or "rate" in message_lower:
            if any(k in message_lower for k in ("per day", "daily", "free_tier", "quota")):
                return (
                    "Daily AI limit reached; your dashboard and timer still work offline.",
                    429,
                )
            return (
                "I'm getting a lot of requests right now (API rate limit reached). "
                "Please wait a moment and try again!",
                429,
            )
        if code == 503 or "UNAVAILABLE" in status_text:
            return (
                "The AI service is temporarily overloaded. Please try again in a moment.",
                503,
            )
        if code == 504 or "DEADLINE_EXCEEDED" in status_text:
            return (
                "The AI service took too long to respond. Please try again in a moment.",
                504,
            )
        if code in (401, 403) or "API_KEY_INVALID" in message_lower or "permission" in message_lower:
            return (
                "Authentication with the Gemini API failed. Please check your GEMINI_API_KEY in .env.",
                502,
            )
        if code == 400:
            return "The AI service could not process that request. Please rephrase and try again.", 400
        return (
            "The AI service ran into a temporary issue. Please try again in a moment.",
            502,
        )

    if "timeout" in type(exc).__name__.lower() or "timed out" in str(exc).lower():
        return "The AI request timed out. Please try again in a moment.", 504

    return "Something went wrong on the server. Please try again shortly.", 500


@app.get("/")
def index():
    """Render the placeholder home page."""
    return render_template("index.html")


@app.get("/health")
def health():
    """Return service health status and configured Gemini model."""
    return jsonify({"status": "ok", "model": GEMINI_MODEL}), 200


@app.post("/reset")
def reset():
    """Clear stored chat history for the requested session_id."""
    data = request.get_json(silent=True)
    if data is not None and not isinstance(data, dict):
        return jsonify({"error": "Request body must be valid JSON."}), 400

    raw_session_id = (data or {}).get("session_id", "default")
    if raw_session_id is None or raw_session_id == "":
        session_id = "default"
    elif isinstance(raw_session_id, str):
        session_id = raw_session_id.strip() or "default"
    else:
        return jsonify({"error": "'session_id' must be a string."}), 400

    with history_lock:
        existed = session_id in session_histories
        session_histories.pop(session_id, None)

    return jsonify(
        {
            "status": "ok",
            "session_id": session_id,
            "cleared": existed,
        }
    ), 200


@app.post("/chat")
def chat():
    """Handle a single non-streaming chat turn and return JSON {reply, timestamp, model}."""
    try:
        message, session_id, mode, attachment, replace_last, student_context = (
            _parse_chat_payload()
        )
        client = _get_client()
        contents = _build_contents(
            session_id,
            message,
            attachment=attachment,
            exclude_last_turn=replace_last,
        )
        stored_user_text = _format_user_turn_text(message, attachment)

        def _generate(model_name: str) -> str:
            response = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=_build_config(mode, student_context),
            )
            reply_text = (response.text or "").strip()
            if not reply_text:
                raise EmptyResponseError(
                    "No response was generated. Please try rephrasing your question."
                )
            return reply_text

        reply_text, model_used = _call_with_resilience(_generate)
        _append_turn(session_id, stored_user_text, reply_text, replace_last=replace_last)
        return jsonify(
            {
                "reply": reply_text,
                "timestamp": _utc_timestamp(),
                "model": model_used,
            }
        ), 200
    except Exception as exc:
        error_msg, status_code = _format_api_error(exc)
        return jsonify({"error": error_msg}), status_code


@app.post("/chat/stream")
def chat_stream():
    """Stream a chat reply using Server-Sent Events via generate_content_stream."""
    try:
        message, session_id, mode, attachment, replace_last, student_context = (
            _parse_chat_payload()
        )
        client = _get_client()
        contents = _build_contents(
            session_id,
            message,
            attachment=attachment,
            exclude_last_turn=replace_last,
        )
        stored_user_text = _format_user_turn_text(message, attachment)
    except Exception as exc:
        error_msg, status_code = _format_api_error(exc)
        return jsonify({"error": error_msg}), status_code

    def _open_stream(model_name: str):
        stream = iter(
            client.models.generate_content_stream(
                model=model_name,
                contents=contents,
                config=_build_config(mode, student_context),
            )
        )
        for chunk in stream:
            text = getattr(chunk, "text", None)
            if text:
                return text, stream
        raise EmptyResponseError("No response was generated. Please try again.")

    def event_stream():
        chunks: list[str] = []
        try:
            (first_text, remaining_stream), model_used = _call_with_resilience(_open_stream)
            chunks.append(first_text)
            yield f"data: {json.dumps({'text': first_text})}\n\n"

            try:
                for chunk in remaining_stream:
                    text = getattr(chunk, "text", None)
                    if text:
                        chunks.append(text)
                        yield f"data: {json.dumps({'text': text})}\n\n"
            except Exception as mid_exc:
                _log_gemini_failure(model_used, "mid-stream", mid_exc)
                error_msg, _ = _format_api_error(mid_exc)
                yield f"data: {json.dumps({'error': error_msg})}\n\n"
                return

            full_reply = "".join(chunks).strip()
            if full_reply:
                _append_turn(
                    session_id,
                    stored_user_text,
                    full_reply,
                    replace_last=replace_last,
                )
                yield (
                    f"data: {json.dumps({'done': True, 'timestamp': _utc_timestamp(), 'model': model_used})}\n\n"
                )
            else:
                yield f"data: {json.dumps({'error': 'No response was generated. Please try again.'})}\n\n"
        except Exception as exc:
            error_msg, _ = _format_api_error(exc)
            yield f"data: {json.dumps({'error': error_msg})}\n\n"

    return Response(
        stream_with_context(event_stream()),
        mimetype="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/suggest")
def suggest():
    """Generate 3 short follow-up question suggestions for the current session; fail silently."""
    data = request.get_json(silent=True) or {}
    raw_session_id = data.get("session_id", "default") if isinstance(data, dict) else "default"
    session_id = str(raw_session_id or "default").strip() or "default"

    with history_lock:
        recent_turns = list(session_histories.get(session_id, []))[-4:]

    if not recent_turns:
        return jsonify({"suggestions": []}), 200

    try:
        client = _get_client()
        convo_snippet = "\n".join(
            f"{turn['role'].upper()}: {turn['text'][:500]}" for turn in recent_turns
        )
        prompt = (
            "Based on this student conversation, suggest 3 short, practical follow-up "
            "questions the student might ask next (each under 10 words). "
            'Return strictly JSON in this format: {"suggestions": ["...", "...", "..."]}.\n\n'
            f"{convo_snippet}"
        )

        def _fetch_suggestions(model_name: str) -> list[str]:
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.5,
                ),
            )
            raw_text = (response.text or "").strip()
            if raw_text.startswith("```"):
                raw_text = raw_text.strip("`")
                if raw_text.lower().startswith("json"):
                    raw_text = raw_text[4:].strip()
            parsed = json.loads(raw_text)
            items = parsed.get("suggestions", []) if isinstance(parsed, dict) else parsed
            if not isinstance(items, list):
                return []
            return [str(q).strip() for q in items if isinstance(q, str) and q.strip()][:3]

        suggestions, _ = _call_with_resilience(_fetch_suggestions)
        return jsonify({"suggestions": suggestions}), 200
    except Exception as exc:
        _log_gemini_failure(GEMINI_MODEL, "suggest", exc)
        return jsonify({"suggestions": []}), 200


def _strip_json_fences(raw_text: str) -> str:
    """Remove optional markdown code fences around JSON output."""
    text = (raw_text or "").strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:].strip()
    return text


def _call_json_with_retry(
    client: genai.Client,
    prompt: str,
    validator: Callable[[object], T],
    temperature: float = 0.3,
) -> tuple[T, str]:
    """Request structured JSON from Gemini and retry once if JSON parsing or validation fails."""
    last_json_err: Exception | None = None
    for attempt in range(2):
        effective_prompt = (
            prompt
            if attempt == 0
            else f"{prompt}\n\nIMPORTANT: Return strictly valid JSON matching the exact schema."
        )

        def _invoke(model_name: str) -> T:
            response = client.models.generate_content(
                model=model_name,
                contents=effective_prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=temperature,
                ),
            )
            cleaned = _strip_json_fences(response.text or "")
            parsed = json.loads(cleaned)
            return validator(parsed)

        try:
            return _call_with_resilience(_invoke)
        except (json.JSONDecodeError, InvalidModelJsonError) as exc:
            last_json_err = exc
            _log_gemini_failure(GEMINI_MODEL, f"json-validate-{attempt + 1}/2", exc)
            continue

    raise InvalidModelJsonError(
        f"The AI returned malformed structured output: {last_json_err}"
    )


def _validate_quiz_items(parsed: object, expected_count: int) -> list[dict]:
    """Validate quiz MCQ JSON items: [{question, options[4], answerIndex, explanation, topic}]."""
    raw_items = parsed.get("questions") if isinstance(parsed, dict) else parsed
    if not isinstance(raw_items, list) or not raw_items:
        raise InvalidModelJsonError("Quiz output must be a non-empty list of questions.")

    validated: list[dict] = []
    for item in raw_items[:expected_count]:
        if not isinstance(item, dict):
            raise InvalidModelJsonError("Each quiz item must be an object.")
        question = str(item.get("question", "")).strip()
        options = item.get("options")
        answer_idx = item.get("answerIndex")
        explanation = str(item.get("explanation", "")).strip()
        topic = str(item.get("topic", "General")).strip() or "General"

        if not question:
            raise InvalidModelJsonError("Quiz item missing question.")
        if not isinstance(options, list) or len(options) != 4:
            raise InvalidModelJsonError("Each quiz item must have exactly 4 options.")
        clean_options = [str(opt).strip() for opt in options]
        if any(not opt for opt in clean_options):
            raise InvalidModelJsonError("Quiz options cannot be empty.")
        if isinstance(answer_idx, bool) or not isinstance(answer_idx, int) or not (0 <= answer_idx <= 3):
            raise InvalidModelJsonError("Quiz answerIndex must be an integer between 0 and 3.")

        validated.append(
            {
                "question": question,
                "options": clean_options,
                "answerIndex": answer_idx,
                "explanation": explanation or "Review this concept in your notes.",
                "topic": topic,
            }
        )
    return validated


def _validate_flashcards(parsed: object) -> list[dict]:
    """Validate flashcard JSON items: [{front, back, topic}]."""
    raw_items = parsed.get("cards") if isinstance(parsed, dict) else parsed
    if not isinstance(raw_items, list) or not raw_items:
        raise InvalidModelJsonError("Flashcards output must be a non-empty list.")

    validated: list[dict] = []
    for item in raw_items:
        if not isinstance(item, dict):
            raise InvalidModelJsonError("Each flashcard must be an object.")
        front = str(item.get("front", "")).strip()
        back = str(item.get("back", "")).strip()
        topic = str(item.get("topic", "General")).strip() or "General"
        if not front or not back:
            raise InvalidModelJsonError("Flashcards must include non-empty front and back.")
        validated.append({"front": front, "back": back, "topic": topic})
    return validated


def _validate_plan_items(parsed: object) -> list[dict]:
    """Validate study planner JSON items: [{date, subject, task, minutes}]."""
    raw_items = parsed.get("tasks") if isinstance(parsed, dict) else parsed
    if not isinstance(raw_items, list) or not raw_items:
        raise InvalidModelJsonError("Study plan output must be a non-empty list of tasks.")

    validated: list[dict] = []
    for item in raw_items:
        if not isinstance(item, dict):
            raise InvalidModelJsonError("Each plan entry must be an object.")
        date_str = str(item.get("date", "")).strip()
        subject = str(item.get("subject", "")).strip()
        task = str(item.get("task", "")).strip()
        minutes = item.get("minutes")

        if not re.match(r"^\d{4}-\d{2}-\d{2}$", date_str):
            raise InvalidModelJsonError("Plan entry date must be YYYY-MM-DD.")
        if not subject or not task:
            raise InvalidModelJsonError("Plan entry must include subject and task.")
        if isinstance(minutes, bool) or not isinstance(minutes, (int, float)) or minutes <= 0:
            raise InvalidModelJsonError("Plan entry minutes must be positive.")

        validated.append(
            {
                "date": date_str,
                "subject": subject,
                "task": task,
                "minutes": int(round(minutes)),
            }
        )
    return validated


def _extract_notes_input(data: object) -> tuple[str | list[dict[str, str]], int]:
    """Validate notes input (raw string or list of note dicts) and return (notes, total_chars)."""
    if not isinstance(data, dict):
        raise ValueError("Request body must be valid JSON.")
    raw_notes = data.get("notes")
    if isinstance(raw_notes, str):
        cleaned = raw_notes.strip()
        if not cleaned:
            raise ValueError("Notes text cannot be empty.")
        if len(cleaned) > MAX_RAW_NOTES_CHARS:
            cleaned = cleaned[:MAX_RAW_NOTES_CHARS]
        return cleaned, len(cleaned)

    if isinstance(raw_notes, list):
        items: list[dict[str, str]] = []
        total = 0
        for entry in raw_notes:
            if not isinstance(entry, dict):
                continue
            raw_text = entry.get("text")
            if raw_text is None:
                raw_text = entry.get("content", "")
            if not isinstance(raw_text, str) or not raw_text.strip():
                continue
            text_val = raw_text.strip()
            remaining = MAX_RAW_NOTES_CHARS - total
            if remaining <= 0:
                break
            if len(text_val) > remaining:
                text_val = text_val[:remaining]
            items.append(
                {
                    "title": str(entry.get("title") or "Untitled Note").strip(),
                    "subject": str(entry.get("subject") or "General").strip(),
                    "text": text_val,
                }
            )
            total += len(text_val)
        if not items:
            raise ValueError("Notes text cannot be empty.")
        return items, total

    raise ValueError("Notes text cannot be empty.")


def _notes_to_prompt_context(notes_input: str | list[dict[str, str]], total_chars: int) -> str:
    """Use full notes when compact, or representative RAG chunks when over ~20k chars."""
    if total_chars > LONG_NOTES_THRESHOLD_CHARS:
        return select_representative_chunks(notes_input, max_chars=LONG_NOTES_THRESHOLD_CHARS)
    if isinstance(notes_input, str):
        return notes_input
    return "\n\n".join(
        f"## {item['title']} ({item['subject']})\n{item['text']}" for item in notes_input
    )


@app.post("/notes/ask")
def notes_ask():
    """Answer a question strictly grounded in retrieved TF-IDF chunks from notes."""
    try:
        data = request.get_json(silent=True)
        notes_input, _ = _extract_notes_input(data)
        raw_question = (data or {}).get("question")
        if not isinstance(raw_question, str) or not raw_question.strip():
            raise ValueError("Question cannot be empty.")
        question = raw_question.strip()
        if len(question) > MAX_MESSAGE_LENGTH:
            raise ValueError(f"Question exceeds {MAX_MESSAGE_LENGTH} characters.")

        retrieved = retrieve_from_notes(question, notes_input, top_k=5)
        if not retrieved:
            return jsonify(
                {
                    "answer": "Not found in your notes.",
                    "sources": [],
                    "model": "rag-retrieval",
                    "timestamp": _utc_timestamp(),
                }
            ), 200

        excerpts_text = "\n\n".join(
            f"[Source {idx}: {chunk['title']} | {chunk['subject']}]\n{chunk['text']}"
            for idx, chunk in enumerate(retrieved, start=1)
        )
        sources_payload = [
            {
                "title": chunk["title"],
                "subject": chunk["subject"],
                "snippet": chunk["snippet"],
                "score": chunk["score"],
            }
            for chunk in retrieved
        ]

        client = _get_client()
        sys_inst = (
            "You are a strict study Q&A assistant. Answer the student's question using ONLY "
            "the provided note excerpts below. Mention which note title each fact came from, "
            "and quote short supporting phrases where helpful. If the provided excerpts do not "
            'contain the answer, reply strictly with: "Not found in your notes." and do not '
            "use outside knowledge."
        )
        prompt = f"RETRIEVED NOTE EXCERPTS:\n{excerpts_text}\n\nQUESTION:\n{question}"

        def _ask(model_name: str) -> str:
            resp = client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=sys_inst,
                    temperature=0.2,
                ),
            )
            ans = (resp.text or "").strip()
            if not ans:
                raise EmptyResponseError("No answer generated from notes.")
            return ans

        answer, model_used = _call_with_resilience(_ask)
        return jsonify(
            {
                "answer": answer,
                "sources": sources_payload,
                "model": model_used,
                "timestamp": _utc_timestamp(),
            }
        ), 200
    except Exception as exc:
        error_msg, status_code = _format_api_error(exc)
        return jsonify({"error": error_msg}), status_code


@app.post("/quiz")
def generate_quiz():
    """Generate 5-10 structured MCQs from the provided notes."""
    try:
        data = request.get_json(silent=True)
        notes_input, total_chars = _extract_notes_input(data)
        notes_text = _notes_to_prompt_context(notes_input, total_chars)
        raw_count = (data or {}).get("count", 5)
        if isinstance(raw_count, bool) or not isinstance(raw_count, int):
            raise ValueError("'count' must be an integer between 5 and 10.")
        count = max(5, min(10, raw_count))

        raw_diff = str((data or {}).get("difficulty", "medium")).strip().lower()
        difficulty = raw_diff if raw_diff in ("easy", "medium", "hard") else "medium"

        client = _get_client()
        prompt = (
            f"Create exactly {count} {difficulty}-difficulty multiple-choice questions strictly "
            "based on the following study notes.\n"
            "Return strictly a JSON array where each element has:\n"
            '- "question": string\n'
            '- "options": array of exactly 4 strings\n'
            '- "answerIndex": integer 0, 1, 2, or 3\n'
            '- "explanation": concise 1-2 sentence explanation\n'
            '- "topic": short 1-4 word subtopic name\n\n'
            f"STUDY NOTES:\n{notes_text}"
        )

        questions, model_used = _call_json_with_retry(
            client,
            prompt,
            lambda parsed: _validate_quiz_items(parsed, count),
            temperature=0.3,
        )
        return jsonify({"questions": questions, "model": model_used}), 200
    except Exception as exc:
        error_msg, status_code = _format_api_error(exc)
        return jsonify({"error": error_msg}), status_code


@app.post("/flashcards")
def generate_flashcards():
    """Generate structured study flashcards [{front, back, topic}] from notes."""
    try:
        data = request.get_json(silent=True)
        notes_input, total_chars = _extract_notes_input(data)
        notes_text = _notes_to_prompt_context(notes_input, total_chars)
        raw_count = (data or {}).get("count", 8)
        if isinstance(raw_count, bool) or not isinstance(raw_count, int):
            raise ValueError("'count' must be an integer.")
        count = max(3, min(20, raw_count))

        client = _get_client()
        prompt = (
            f"Create {count} concise active-recall flashcards strictly from these study notes.\n"
            "Return strictly a JSON array where each element has:\n"
            '- "front": short prompt or question\n'
            '- "back": concise, accurate answer\n'
            '- "topic": short 1-4 word topic label\n\n'
            f"STUDY NOTES:\n{notes_text}"
        )

        cards, model_used = _call_json_with_retry(
            client,
            prompt,
            _validate_flashcards,
            temperature=0.3,
        )
        return jsonify({"cards": cards[:count], "model": model_used}), 200
    except Exception as exc:
        error_msg, status_code = _format_api_error(exc)
        return jsonify({"error": error_msg}), status_code


@app.post("/plan")
def generate_study_plan():
    """Generate a prioritized 7-day study plan JSON [{date, subject, task, minutes}]."""
    try:
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            raise ValueError("Request body must be valid JSON.")

        subjects = data.get("subjects")
        exams = data.get("exams", [])
        weak_topics = data.get("weakTopics", [])
        if not isinstance(subjects, list) or not subjects:
            raise ValueError("Please add at least one subject before generating a study plan.")
        if not isinstance(exams, list):
            raise ValueError("'exams' must be a list.")

        raw_hours = data.get("hoursPerDay", 3)
        if isinstance(raw_hours, bool) or not isinstance(raw_hours, (int, float)):
            raise ValueError("'hoursPerDay' must be a number.")
        hours_per_day = max(0.5, min(16.0, float(raw_hours)))

        start_date = str(data.get("startDate") or datetime.now(timezone.utc).date().isoformat()).strip()
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", start_date):
            raise ValueError("'startDate' must be YYYY-MM-DD.")

        client = _get_client()
        plan_input = json.dumps(
            {
                "startDate": start_date,
                "hoursPerDay": hours_per_day,
                "subjects": subjects[:15],
                "exams": exams[:10],
                "weakTopics": weak_topics[:15] if isinstance(weak_topics, list) else [],
            },
            separators=(",", ":"),
        )
        prompt = (
            "Create a practical 7-day study plan starting on startDate. "
            "Prioritize subjects with closer exams, lower attendance percentages, and weaker quiz topics. "
            "Keep total daily minutes roughly aligned with hoursPerDay * 60.\n"
            "Return strictly a JSON array of 6 to 14 tasks where each element has:\n"
            '- "date": "YYYY-MM-DD"\n'
            '- "subject": exact subject name\n'
            '- "task": actionable study task (under 12 words)\n'
            '- "minutes": integer (e.g. 25, 45, 50, 60)\n\n'
            f"STUDENT DATA:\n{plan_input}"
        )

        tasks, model_used = _call_json_with_retry(
            client,
            prompt,
            _validate_plan_items,
            temperature=0.35,
        )
        return jsonify({"tasks": tasks, "model": model_used}), 200
    except Exception as exc:
        error_msg, status_code = _format_api_error(exc)
        return jsonify({"error": error_msg}), status_code


@app.get("/favicon.ico")
def favicon():
    """Serve an inline SVG favicon so browsers never receive a 404."""
    return Response(
        FAVICON_SVG,
        mimetype="image/svg+xml",
        headers={"Cache-Control": "public, max-age=86400"},
    )


if __name__ == "__main__":
    is_production = os.getenv("FLASK_ENV", "").strip().lower() == "production"
    port = int(os.getenv("PORT", "5000"))
    host = "0.0.0.0" if is_production else "127.0.0.1"
    app.run(host=host, port=port, debug=not is_production)
