"""Lightweight TF-IDF Retrieval-Augmented Generation (RAG) helpers for StudentBot."""

from __future__ import annotations

import re
from typing import Any

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


DEFAULT_CHUNK_SIZE = 800
DEFAULT_CHUNK_OVERLAP = 150
DEFAULT_TOP_K = 5
DEFAULT_MIN_SCORE = 0.05
LONG_NOTES_THRESHOLD_CHARS = 20_000


def _normalize_whitespace(text: str) -> str:
    """Collapse excessive blank lines and spaces while preserving paragraph breaks."""
    cleaned = text.replace("\r\n", "\n").replace("\r", "\n")
    cleaned = re.sub(r"[ \t]+", " ", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def _find_split_point(text: str, start: int, end: int) -> int:
    """Prefer paragraph, line, sentence, then word boundaries near `end`."""
    if end >= len(text):
        return len(text)

    min_search = start + max(1, (end - start) // 2)
    window = text[min_search:end]

    for sep in ("\n\n", "\n", ". ", "? ", "! ", " "):
        pos = window.rfind(sep)
        if pos != -1:
            split_at = min_search + pos + len(sep)
            if split_at > start:
                return split_at

    return end


def make_snippet(text: str, max_len: int = 220) -> str:
    """Return a clean single-line snippet preview for UI source chips."""
    one_line = re.sub(r"\s+", " ", text or "").strip()
    if len(one_line) <= max_len:
        return one_line
    cut = one_line[: max_len - 1].rsplit(" ", 1)[0].strip()
    return f"{cut or one_line[: max_len - 1]}…"


def chunk_text(
    text: str,
    size: int = DEFAULT_CHUNK_SIZE,
    overlap: int = DEFAULT_CHUNK_OVERLAP,
    title: str = "Notes",
    subject: str = "General",
) -> list[dict[str, Any]]:
    """Split note text into overlapping chunks, preferring natural boundaries."""
    if not isinstance(text, str):
        return []
    cleaned = _normalize_whitespace(text)
    if not cleaned:
        return []

    chunk_size = max(100, int(size))
    chunk_overlap = max(0, min(int(overlap), chunk_size - 20))
    clean_title = (title or "Notes").strip() or "Notes"
    clean_subject = (subject or "General").strip() or "General"

    if len(cleaned) <= chunk_size:
        return [
            {
                "text": cleaned,
                "title": clean_title,
                "subject": clean_subject,
                "chunk_index": 0,
            }
        ]

    chunks: list[dict[str, Any]] = []
    start = 0
    idx = 0
    total_len = len(cleaned)

    while start < total_len:
        target_end = min(total_len, start + chunk_size)
        end = _find_split_point(cleaned, start, target_end)
        piece = cleaned[start:end].strip()
        if piece:
            chunks.append(
                {
                    "text": piece,
                    "title": clean_title,
                    "subject": clean_subject,
                    "chunk_index": idx,
                }
            )
            idx += 1

        if end >= total_len:
            break

        next_start = max(start + 1, end - chunk_overlap)
        if next_start >= end:
            next_start = end
        start = next_start

    return chunks


def chunk_notes(
    notes: str | list[dict[str, Any]],
    size: int = DEFAULT_CHUNK_SIZE,
    overlap: int = DEFAULT_CHUNK_OVERLAP,
    default_subject: str = "General",
) -> list[dict[str, Any]]:
    """Chunk either a raw notes string or a list of {title, subject, text} items."""
    if isinstance(notes, str):
        return chunk_text(
            notes,
            size=size,
            overlap=overlap,
            title="Study Notes",
            subject=default_subject,
        )

    if not isinstance(notes, list):
        return []

    all_chunks: list[dict[str, Any]] = []
    for item in notes:
        if not isinstance(item, dict):
            continue
        raw_text = item.get("text")
        if raw_text is None:
            raw_text = item.get("content", "")
        if not isinstance(raw_text, str) or not raw_text.strip():
            continue
        title = str(item.get("title") or "Untitled Note").strip()
        subject = str(item.get("subject") or default_subject).strip()
        note_chunks = chunk_text(
            raw_text,
            size=size,
            overlap=overlap,
            title=title,
            subject=subject,
        )
        for c in note_chunks:
            c["chunk_index"] = len(all_chunks)
            all_chunks.append(c)

    return all_chunks


def retrieve_chunks(
    question: str,
    chunks: list[dict[str, Any]],
    top_k: int = DEFAULT_TOP_K,
    min_score: float = DEFAULT_MIN_SCORE,
) -> list[dict[str, Any]]:
    """Rank chunks against `question` using TF-IDF + cosine similarity."""
    if not isinstance(question, str) or not question.strip():
        return []
    if not chunks:
        return []

    valid_chunks = [c for c in chunks if isinstance(c, dict) and str(c.get("text", "")).strip()]
    if not valid_chunks:
        return []

    corpus = [str(c["text"]) for c in valid_chunks]
    clean_question = question.strip()

    try:
        vectorizer = TfidfVectorizer(
            stop_words="english",
            ngram_range=(1, 2),
            sublinear_tf=True,
        )
        doc_matrix = vectorizer.fit_transform(corpus)
        query_vec = vectorizer.transform([clean_question])
    except ValueError:
        # Happens if corpus contains only stop words or no valid tokens.
        return []

    if query_vec.nnz == 0:
        return []

    similarities = cosine_similarity(query_vec, doc_matrix).flatten()
    ranked_indices = similarities.argsort()[::-1]

    results: list[dict[str, Any]] = []
    limit = max(1, int(top_k))
    for idx in ranked_indices:
        score = float(similarities[idx])
        if score < min_score:
            continue
        chunk = valid_chunks[int(idx)]
        results.append(
            {
                "title": chunk.get("title", "Notes"),
                "subject": chunk.get("subject", "General"),
                "text": chunk["text"],
                "snippet": make_snippet(chunk["text"]),
                "score": round(score, 4),
                "chunk_index": chunk.get("chunk_index", int(idx)),
            }
        )
        if len(results) >= limit:
            break

    return results


def retrieve_from_notes(
    question: str,
    notes: str | list[dict[str, Any]],
    top_k: int = DEFAULT_TOP_K,
    min_score: float = DEFAULT_MIN_SCORE,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    chunk_overlap: int = DEFAULT_CHUNK_OVERLAP,
) -> list[dict[str, Any]]:
    """Chunk notes and retrieve the top matching chunks for `question`."""
    chunks = chunk_notes(notes, size=chunk_size, overlap=chunk_overlap)
    return retrieve_chunks(question, chunks, top_k=top_k, min_score=min_score)


def select_representative_chunks(
    notes: str | list[dict[str, Any]],
    max_chars: int = LONG_NOTES_THRESHOLD_CHARS,
    max_chunks: int = 24,
) -> str:
    """Build a representative context string across the whole document for long notes."""
    chunks = chunk_notes(notes)
    if not chunks:
        return ""

    combined_full = "\n\n".join(f"[{c['title']} | {c['subject']}]\n{c['text']}" for c in chunks)
    if len(combined_full) <= max_chars:
        return combined_full

    n = len(chunks)
    target_buckets = min(n, max(1, int(max_chunks)))

    # Compute TF-IDF centrality (cosine similarity to document centroid) when possible.
    centrality = [1.0] * n
    try:
        vectorizer = TfidfVectorizer(
            stop_words="english",
            ngram_range=(1, 2),
            sublinear_tf=True,
        )
        matrix = vectorizer.fit_transform([c["text"] for c in chunks])
        centroid = matrix.mean(axis=0)
        # Convert np.matrix centroid to ndarray for sklearn compatibility
        import numpy as np

        centroid_arr = np.asarray(centroid)
        scores = cosine_similarity(matrix, centroid_arr).flatten()
        centrality = [float(s) for s in scores]
    except ValueError:
        pass

    # Pick the most central chunk from each evenly spaced bucket to cover the whole document.
    selected_indices: list[int] = []
    for b in range(target_buckets):
        b_start = (b * n) // target_buckets
        b_end = max(b_start + 1, ((b + 1) * n) // target_buckets)
        best_idx = max(range(b_start, b_end), key=lambda i: centrality[i])
        if best_idx not in selected_indices:
            selected_indices.append(best_idx)

    parts: list[str] = []
    running_len = 0
    for idx in selected_indices:
        c = chunks[idx]
        block = f"[{c['title']} | {c['subject']}]\n{c['text']}"
        if running_len + len(block) + 2 > max_chars and parts:
            break
        parts.append(block)
        running_len += len(block) + 2

    return "\n\n".join(parts)[:max_chars]
