"""Unit and integration tests for StudentBot's lightweight TF-IDF RAG pipeline."""

import os
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

os.environ.setdefault("GEMINI_API_KEY", "AIzaTestDummyKeyForUnitTests12345")

import app as sb  # noqa: E402
import rag  # noqa: E402


class RagUnitTests(unittest.TestCase):
    """Tests for chunking, TF-IDF retrieval, and edge cases in rag.py."""

    def test_chunk_boundaries_and_overlap(self) -> None:
        p1 = "Paragraph one explains relational algebra selection and projection operations clearly. " * 6
        p2 = "Paragraph two covers Boyce-Codd Normal Form and functional dependencies in detail. " * 6
        p3 = "Paragraph three describes B+ tree indexing for fast range queries on disk blocks. " * 6
        text = f"{p1.strip()}\n\n{p2.strip()}\n\n{p3.strip()}"

        chunks = rag.chunk_text(text, size=600, overlap=120, title="DBMS Ch3", subject="DBMS")
        self.assertGreaterEqual(len(chunks), 2)
        for idx, c in enumerate(chunks):
            self.assertEqual(c["title"], "DBMS Ch3")
            self.assertEqual(c["subject"], "DBMS")
            self.assertEqual(c["chunk_index"], idx)
            self.assertLessEqual(len(c["text"]), 600)

        # Verify consecutive chunks overlap cleanly.
        first_tail = chunks[0]["text"][-60:]
        self.assertTrue(
            any(word in chunks[1]["text"] for word in first_tail.split() if len(word) > 4),
            "Expected consecutive chunks to share overlapping context.",
        )

    def test_empty_and_single_chunk_and_short_question_edge_cases(self) -> None:
        self.assertEqual(rag.chunk_text(""), [])
        self.assertEqual(rag.chunk_text("   \n\n  "), [])
        self.assertEqual(rag.retrieve_chunks("What is SQL?", []), [])

        single = rag.chunk_text("QuickSort uses a pivot element to partition an array.", title="DSA", subject="CS")
        self.assertEqual(len(single), 1)

        # Empty or stop-word-only questions return empty list without crashing.
        self.assertEqual(rag.retrieve_chunks("", single), [])
        self.assertEqual(rag.retrieve_chunks("the is and", single), [])
        self.assertEqual(rag.retrieve_chunks("a", single), [])

        # Short valid keyword matches single chunk.
        hits = rag.retrieve_chunks("QuickSort pivot", single)
        self.assertEqual(len(hits), 1)
        self.assertEqual(hits[0]["title"], "DSA")
        self.assertGreater(hits[0]["score"], 0.05)

    def test_relevant_chunk_retrieved_and_irrelevant_returns_empty(self) -> None:
        notes = [
            {
                "title": "OS Memory",
                "subject": "Operating Systems",
                "text": "Paging divides physical memory into fixed-size frames and logical memory into pages.",
            },
            {
                "title": "CN Routing",
                "subject": "Computer Networks",
                "text": "Dijkstra's shortest path algorithm computes minimum-cost routes in link-state routing (OSPF).",
            },
            {
                "title": "DBMS Transactions",
                "subject": "DBMS",
                "text": "Two-phase locking (2PL) guarantees conflict serializability using growing and shrinking phases.",
            },
        ]

        hits = rag.retrieve_from_notes("How does link-state OSPF compute shortest routes?", notes, top_k=2)
        self.assertGreaterEqual(len(hits), 1)
        self.assertEqual(hits[0]["title"], "CN Routing")
        self.assertEqual(hits[0]["subject"], "Computer Networks")

        unrelated = rag.retrieve_from_notes("What is the recipe for chocolate sourdough croissants?", notes)
        self.assertEqual(unrelated, [])

    def test_long_multipage_note_retrieves_late_page_answer(self) -> None:
        filler_pages = []
        for page in range(1, 45):
            filler_pages.append(
                f"Page {page}: Standard lecture review on linear data structures, arrays, stacks, queues, "
                f"and asymptotic Big-O notation with worked examples for section {page}. " * 8
            )
        late_page = (
            "Page 45: The Byzantine Generals Problem proves that synchronous consensus requires at least "
            "3f + 1 total nodes to tolerate f arbitrary traitor faults."
        )
        long_note = "\n\n".join(filler_pages + [late_page])
        self.assertGreater(len(long_note), 35_000)

        hits = rag.retrieve_from_notes(
            "How many nodes does the Byzantine Generals Problem require to tolerate f faults?",
            [{"title": "Distributed Systems PDF", "subject": "DS", "text": long_note}],
            top_k=3,
        )
        self.assertGreaterEqual(len(hits), 1)
        self.assertIn("3f + 1", hits[0]["text"])
        self.assertEqual(hits[0]["title"], "Distributed Systems PDF")


class RagEndpointIntegrationTests(unittest.TestCase):
    """Integration tests for /notes/ask, /quiz, and /flashcards with RAG."""

    def setUp(self) -> None:
        sb.GEMINI_API_KEY = "AIzaTestDummyKeyForUnitTests12345"
        sb._client = None
        with sb.rate_limit_lock:
            sb.rate_limit_buckets.clear()
        self.client = sb.app.test_client()

    def test_notes_ask_late_page_and_unrelated_question(self) -> None:
        filler = "\n\n".join(
            f"Page {i}: Introduction to HTTP status codes, TCP handshake, and DNS caching." * 10
            for i in range(1, 35)
        )
        late_fact = "Page 35: QUIC runs over UDP and integrates TLS 1.3 to eliminate head-of-line blocking."
        notes_payload = [{"title": "Networks Lecture.pdf", "subject": "CN", "text": f"{filler}\n\n{late_fact}"}]

        mock_client = MagicMock()
        mock_client.models.generate_content.return_value = MagicMock(
            text="From Networks Lecture.pdf: QUIC runs over UDP with TLS 1.3 to avoid head-of-line blocking."
        )
        with patch.object(sb, "_get_client", return_value=mock_client):
            res = self.client.post(
                "/notes/ask",
                json={"question": "Why does QUIC run over UDP with TLS 1.3?", "notes": notes_payload},
            )
            self.assertEqual(res.status_code, 200)
            body = res.get_json()
            self.assertIn("QUIC", body["answer"])
            self.assertGreaterEqual(len(body["sources"]), 1)
            self.assertEqual(body["sources"][0]["title"], "Networks Lecture.pdf")
            self.assertIn("snippet", body["sources"][0])
            self.assertIn("score", body["sources"][0])

            # Prompt sent to Gemini must contain retrieved late-page fact, not raw 30k+ dump.
            sent_prompt = mock_client.models.generate_content.call_args.kwargs["contents"]
            self.assertIn("QUIC runs over UDP", sent_prompt)
            self.assertLess(len(sent_prompt), 8000)

        # Unrelated question skips Gemini and returns "Not found in your notes." with empty sources.
        res_unrel = self.client.post(
            "/notes/ask",
            json={"question": "Who won the 1998 FIFA World Cup final?", "notes": notes_payload},
        )
        self.assertEqual(res_unrel.status_code, 200)
        unrel_body = res_unrel.get_json()
        self.assertEqual(unrel_body["answer"], "Not found in your notes.")
        self.assertEqual(unrel_body["sources"], [])

    def test_quiz_uses_representative_chunks_for_long_notes(self) -> None:
        long_notes = "\n\n".join(
            f"Section {i}: Topic {i} explains distributed consensus, sharding, and replication factor {i}." * 12
            for i in range(1, 45)
        )
        self.assertGreater(len(long_notes), 20_000)

        valid_quiz = [
            {
                "question": f"Q{i}?",
                "options": ["A", "B", "C", "D"],
                "answerIndex": 0,
                "explanation": "From notes.",
                "topic": "Distributed Systems",
            }
            for i in range(5)
        ]
        mock_client = MagicMock()
        mock_client.models.generate_content.return_value = MagicMock(text=sb.json.dumps(valid_quiz))

        with patch.object(sb, "_get_client", return_value=mock_client):
            res = self.client.post("/quiz", json={"notes": long_notes, "count": 5, "difficulty": "medium"})
            self.assertEqual(res.status_code, 200)
            sent_prompt = mock_client.models.generate_content.call_args.kwargs["contents"]
            self.assertLessEqual(len(sent_prompt), 22_000)
            # Representative selection should include early and late sections.
            self.assertIn("Section 1:", sent_prompt)
            self.assertIn("Section 4", sent_prompt)


if __name__ == "__main__":
    unittest.main()
