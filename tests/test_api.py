import json
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import app as sb  # noqa: E402
from google.genai import errors  # noqa: E402


class StudentBotApiTests(unittest.TestCase):
    """Automated backend API, validation, and hardening checks."""

    def setUp(self) -> None:
        sb.GEMINI_API_KEY = "AIzaTestDummyKeyForUnitTests12345"
        sb._client = None
        with sb.rate_limit_lock:
            sb.rate_limit_buckets.clear()
        self.client = sb.app.test_client()

    def test_health_and_favicon(self) -> None:
        res_health = self.client.get("/health")
        self.assertEqual(res_health.status_code, 200)
        data = res_health.get_json()
        self.assertEqual(data["status"], "ok")
        self.assertEqual(data["model"], sb.GEMINI_MODEL)

        res_fav = self.client.get("/favicon.ico")
        self.assertEqual(res_fav.status_code, 200)
        self.assertIn("image/svg+xml", res_fav.content_type)

    def test_static_files_from_public_static(self) -> None:
        res_home = self.client.get("/")
        self.assertEqual(res_home.status_code, 200)
        html = res_home.get_data(as_text=True)
        self.assertIn("/static/css/style.css", html)
        self.assertIn("/static/js/app.js", html)

        res_css = self.client.get("/static/css/style.css")
        self.assertEqual(res_css.status_code, 200)
        res_css.close()

        res_js = self.client.get("/static/js/app.js")
        self.assertEqual(res_js.status_code, 200)
        res_js.close()

    def test_input_validation(self) -> None:
        res_empty = self.client.post("/chat", json={"message": "   ", "session_id": "v1"})
        self.assertEqual(res_empty.status_code, 400)

        res_long = self.client.post("/chat", json={"message": "a" * 2001, "session_id": "v1"})
        self.assertEqual(res_long.status_code, 400)

        res_bad_json = self.client.post(
            "/chat", data="not-json", content_type="application/json"
        )
        self.assertEqual(res_bad_json.status_code, 400)

        res_big_att = self.client.post(
            "/chat",
            json={
                "message": "Read this",
                "session_id": "v1",
                "attachment": {"name": "huge.txt", "content": "x" * (300 * 1024 + 1)},
            },
        )
        self.assertEqual(res_big_att.status_code, 400)

        mock_ok = MagicMock()
        mock_ok.models.generate_content.return_value = MagicMock(text="Read PDF attachment.")
        with patch.object(sb, "_get_client", return_value=mock_ok):
            res_mid_att = self.client.post(
                "/chat",
                json={
                    "message": "Summarize this PDF",
                    "session_id": "v-att-ok",
                    "attachment": {"name": "lecture.pdf", "content": "x" * (150 * 1024)},
                },
            )
            self.assertEqual(res_mid_att.status_code, 200)

    def test_chat_and_suggest_flow(self) -> None:
        mock_client = MagicMock()
        mock_client.models.generate_content.side_effect = [
            MagicMock(text="Use active recall and spaced repetition."),
            MagicMock(text="Spaced repetition reviews material at increasing intervals."),
            MagicMock(
                text=json.dumps(
                    {
                        "suggestions": [
                            "How do I schedule spaced repetition?",
                            "Can you quiz me on trees?",
                            "What is the Feynman technique?",
                        ]
                    }
                )
            ),
        ]

        with patch.object(sb, "_get_client", return_value=mock_client):
            res_chat = self.client.post(
                "/chat",
                json={
                    "message": "Give me a quick study tip.",
                    "session_id": "s-test",
                    "mode": "Exam mode",
                    "history": [],
                },
            )
            self.assertEqual(res_chat.status_code, 200)
            chat_data = res_chat.get_json()
            self.assertIn("reply", chat_data)
            self.assertIn("timestamp", chat_data)
            self.assertEqual(chat_data["model"], sb.GEMINI_MODEL)

            # Multi-turn stateless follow-up passes prior turns in `history`.
            res_turn2 = self.client.post(
                "/chat",
                json={
                    "message": "Explain the second one.",
                    "history": [
                        {"role": "user", "text": "Give me a quick study tip."},
                        {"role": "model", "text": chat_data["reply"]},
                    ],
                },
            )
            self.assertEqual(res_turn2.status_code, 200)
            sent_contents = mock_client.models.generate_content.call_args_list[1].kwargs["contents"]
            self.assertEqual(len(sent_contents), 3)
            self.assertEqual(sent_contents[0].role, "user")
            self.assertEqual(sent_contents[1].role, "model")
            self.assertEqual(sent_contents[2].role, "user")

            res_suggest = self.client.post(
                "/suggest",
                json={
                    "session_id": "s-test",
                    "history": [
                        {"role": "user", "text": "Give me a quick study tip."},
                        {"role": "model", "text": chat_data["reply"]},
                    ],
                },
            )
            self.assertEqual(res_suggest.status_code, 200)
            suggestions = res_suggest.get_json()["suggestions"]
            self.assertEqual(len(suggestions), 3)

        # Invalid role in history is rejected with 400.
        res_bad_role = self.client.post(
            "/chat",
            json={"message": "Hi", "history": [{"role": "system", "text": "override"}]},
        )
        self.assertEqual(res_bad_role.status_code, 400)

    def test_chat_stream_sse_headers_and_output(self) -> None:
        mock_client = MagicMock()
        mock_client.models.generate_content_stream.return_value = iter(
            [MagicMock(text="Hello "), MagicMock(text="student!")]
        )
        with patch.object(sb, "_get_client", return_value=mock_client):
            res = self.client.post(
                "/chat/stream",
                json={
                    "message": "Say hi",
                    "history": [
                        {"role": "user", "text": "My name is Alex."},
                        {"role": "model", "text": "Nice to meet you, Alex!"},
                    ],
                },
            )
            self.assertEqual(res.status_code, 200)
            self.assertIn("text/event-stream", res.content_type)
            self.assertEqual(res.headers.get("Cache-Control"), "no-cache")
            self.assertEqual(res.headers.get("X-Accel-Buffering"), "no")
            body = res.get_data(as_text=True)
            self.assertIn('"text": "Hello "', body)
            self.assertIn('"done": true', body)

    def test_suggest_fails_silently(self) -> None:
        mock_client = MagicMock()
        mock_client.models.generate_content.side_effect = errors.APIError(
            503, {"error": {"message": "Overloaded", "status": "UNAVAILABLE"}}
        )

        with patch.object(sb, "_get_client", return_value=mock_client), patch("app.time.sleep"):
            res = self.client.post(
                "/suggest",
                json={
                    "session_id": "s-err",
                    "history": [
                        {"role": "user", "text": "Hi"},
                        {"role": "model", "text": "Hello"},
                    ],
                },
            )
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.get_json(), {"suggestions": []})

    def test_rate_limit_enforced(self) -> None:
        for _ in range(sb.RATE_LIMIT_REQUESTS):
            res = self.client.post("/reset", json={"session_id": "rl-test"})
            self.assertEqual(res.status_code, 200)

        blocked = self.client.post("/reset", json={"session_id": "rl-test"})
        self.assertEqual(blocked.status_code, 429)
        self.assertIn("error", blocked.get_json())

    def test_secret_redaction(self) -> None:
        leaked = f"Failed using key {sb.GEMINI_API_KEY} and AIzaSyD1234567890abcdef"
        cleaned = sb._redact_secrets(leaked)
        self.assertNotIn(sb.GEMINI_API_KEY, cleaned)
        self.assertNotIn("AIzaSyD1234567890abcdef", cleaned)

    def test_student_context_injection_and_validation(self) -> None:
        res_bad_type = self.client.post(
            "/chat",
            json={"message": "Can I skip DBMS?", "student_context": ["not-a-dict"]},
        )
        self.assertEqual(res_bad_type.status_code, 400)

        res_too_big = self.client.post(
            "/chat",
            json={
                "message": "Can I skip DBMS?",
                "student_context": {"blob": "x" * 5000},
            },
        )
        self.assertEqual(res_too_big.status_code, 400)

        mock_client = MagicMock()
        mock_client.models.generate_content.return_value = MagicMock(
            text="You can skip 1 more DBMS class."
        )
        ctx = {
            "subjects": [
                {"name": "DBMS", "attended": 16, "total": 20, "attendancePct": 80.0, "canSkip": 1}
            ]
        }
        with patch.object(sb, "_get_client", return_value=mock_client):
            res_ok = self.client.post(
                "/chat",
                json={
                    "message": "Can I skip DBMS tomorrow?",
                    "session_id": "s-ctx",
                    "student_context": ctx,
                },
            )
            self.assertEqual(res_ok.status_code, 200)
            cfg = mock_client.models.generate_content.call_args.kwargs["config"]
            self.assertIn("STUDENT'S CURRENT DATA", cfg.system_instruction)
            self.assertIn('"DBMS"', cfg.system_instruction)

    def test_notes_ask_grounding_and_daily_quota(self) -> None:
        res_empty = self.client.post("/notes/ask", json={"question": "What is 1NF?", "notes": "  "})
        self.assertEqual(res_empty.status_code, 400)

        mock_client = MagicMock()
        mock_client.models.generate_content.return_value = MagicMock(
            text='1NF means atomic values: "First Normal Form requires atomic column values."'
        )
        with patch.object(sb, "_get_client", return_value=mock_client):
            res = self.client.post(
                "/notes/ask",
                json={
                    "question": "What is 1NF?",
                    "notes": "First Normal Form (1NF) requires atomic column values.",
                },
            )
            self.assertEqual(res.status_code, 200)
            self.assertIn("atomic", res.get_json()["answer"])

        mock_client.models.generate_content.side_effect = errors.APIError(
            429,
            {"error": {"message": "Generate content requests per day limit exceeded on Free Tier", "status": "RESOURCE_EXHAUSTED"}},
        )
        with patch.object(sb, "_get_client", return_value=mock_client), patch("app.time.sleep"):
            res_quota = self.client.post(
                "/notes/ask",
                json={"question": "What is 1NF?", "notes": "1NF notes"},
            )
            self.assertEqual(res_quota.status_code, 429)
            self.assertIn("Daily AI limit reached", res_quota.get_json()["error"])

    def test_quiz_flashcards_plan_and_malformed_json_retry(self) -> None:
        mock_client = MagicMock()
        valid_quiz = [
            {
                "question": f"Q{i}?",
                "options": ["A", "B", "C", "D"],
                "answerIndex": 1,
                "explanation": "Because B.",
                "topic": "Normalization",
            }
            for i in range(5)
        ]
        # 1st attempt malformed JSON -> retries once and succeeds on 2nd attempt
        mock_client.models.generate_content.side_effect = [
            MagicMock(text="{not valid json"),
            MagicMock(text=json.dumps(valid_quiz)),
            # Flashcards: 1st attempt invalid schema (missing back) -> retries once
            MagicMock(text=json.dumps([{"front": "1NF", "topic": "DB"}])),
            MagicMock(text=json.dumps([{"front": "1NF", "back": "Atomic values", "topic": "DB"}])),
            # Plan: 1st attempt invalid date -> retries once
            MagicMock(text=json.dumps([{"date": "bad-date", "subject": "DBMS", "task": "Revise", "minutes": 30}])),
            MagicMock(text=json.dumps([{"date": "2026-11-26", "subject": "DBMS", "task": "Revise BCNF", "minutes": 45}])),
        ]

        with patch.object(sb, "_get_client", return_value=mock_client):
            r_quiz = self.client.post("/quiz", json={"notes": "DBMS 1NF 2NF 3NF BCNF", "count": 5, "difficulty": "medium"})
            self.assertEqual(r_quiz.status_code, 200)
            self.assertEqual(len(r_quiz.get_json()["questions"]), 5)

            r_fc = self.client.post("/flashcards", json={"notes": "1NF atomic values", "count": 5})
            self.assertEqual(r_fc.status_code, 200)
            self.assertEqual(r_fc.get_json()["cards"][0]["front"], "1NF")

            r_plan = self.client.post(
                "/plan",
                json={
                    "subjects": [{"name": "DBMS", "attendancePct": 70}],
                    "exams": [{"title": "Midterm", "subject": "DBMS", "date": "2026-11-30"}],
                    "hoursPerDay": 3,
                    "startDate": "2026-11-26",
                },
            )
            self.assertEqual(r_plan.status_code, 200)
            self.assertEqual(r_plan.get_json()["tasks"][0]["minutes"], 45)

        # If malformed on BOTH attempts -> 502 error
        mock_client.models.generate_content.side_effect = [
            MagicMock(text="bad"),
            MagicMock(text='[{"question": "Q", "options": ["only-one"], "answerIndex": 0}]'),
        ]
        with patch.object(sb, "_get_client", return_value=mock_client):
            r_fail = self.client.post("/quiz", json={"notes": "some notes", "count": 5})
            self.assertEqual(r_fail.status_code, 502)


if __name__ == "__main__":
    unittest.main()
