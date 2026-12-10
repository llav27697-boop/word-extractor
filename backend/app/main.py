import logging
import re
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal, Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from . import embeddings, llm
from .chunker import chunk_units
from .config import (ALLOWED_EXTENSIONS, CORS_ORIGINS, GROQ_API_KEY, GROQ_MODEL,
                     MAX_FILE_MB)
from .loaders import ExtractionError, extract
from .store import store

log = logging.getLogger("docchat")
SESSION_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")


@asynccontextmanager
async def lifespan(_app):
    try:
        log.info("Loading embedding model (first run downloads ~90 MB)...")
        embeddings.get_model()
    except Exception as exc:  # the API still starts; errors surface on upload
        log.warning("Embedding model not preloaded: %s", exc)
    yield


app = FastAPI(title="DocChat RAG API", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _check_session(session_id):
    if not SESSION_RE.match(session_id or ""):
        raise HTTPException(400, "Invalid session id.")


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=8000)


class ChatRequest(BaseModel):
    session_id: str
    question: str = Field(min_length=1, max_length=4000)
    top_k: int = Field(5, ge=1, le=12)
    history: list[Turn] = []
    file_ids: Optional[list[str]] = None


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "groq_configured": bool(GROQ_API_KEY),
        "model": GROQ_MODEL,
        "supported": sorted(ALLOWED_EXTENSIONS),
        "max_file_mb": MAX_FILE_MB,
    }


@app.get("/api/sessions/{session_id}/files")
def list_files(session_id: str):
    _check_session(session_id)
    return {"files": store.list_files(session_id)}


@app.post("/api/upload")
def upload(session_id: str = Form(...), files: list[UploadFile] = File(...)):
    _check_session(session_id)
    errors = []
    for upload_file in files:
        name = Path(upload_file.filename or "file").name
        ext = Path(name).suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            errors.append({"name": name, "error": f"Unsupported type '{ext or 'unknown'}'."})
            continue
        data = upload_file.file.read()
        if len(data) > MAX_FILE_MB * 1024 * 1024:
            errors.append({"name": name, "error": f"Larger than {MAX_FILE_MB} MB."})
            continue
        try:
            chunks = chunk_units(extract(name, data))
            if not chunks:
                raise ExtractionError("No readable text found.")
            vectors = embeddings.embed([c["text"] for c in chunks])
            store.add_file(session_id, name, ext, chunks, vectors)
        except ExtractionError as exc:
            errors.append({"name": name, "error": str(exc)})
        except Exception as exc:
            log.exception("Failed to process %s", name)
            errors.append({"name": name, "error": f"Processing failed: {exc.__class__.__name__}"})
    return {"files": store.list_files(session_id), "errors": errors}


@app.delete("/api/sessions/{session_id}/files/{file_id}")
def delete_file(session_id: str, file_id: str):
    _check_session(session_id)
    if not store.remove_file(session_id, file_id):
        raise HTTPException(404, "File not found.")
    return {"files": store.list_files(session_id)}


@app.delete("/api/sessions/{session_id}")
def clear_session(session_id: str):
    _check_session(session_id)
    store.clear(session_id)
    return {"files": []}


@app.post("/api/chat")
def chat(req: ChatRequest):
    _check_session(req.session_id)
    if not GROQ_API_KEY:
        raise HTTPException(500, "GROQ_API_KEY is missing. Add it to backend/.env and restart.")
    if not store.has_files(req.session_id):
        raise HTTPException(400, "Upload at least one document first.")

    query_vector = embeddings.embed([req.question])[0]
    hits = store.search(req.session_id, query_vector, req.top_k,
                        set(req.file_ids) if req.file_ids else None)
    if not hits:
        raise HTTPException(400, "No matching content found in the selected files.")

    try:
        answer = llm.generate_answer(req.question, hits, [t.model_dump() for t in req.history])
    except Exception as exc:
        log.exception("Groq request failed")
        raise HTTPException(502, f"Groq API error: {exc}") from exc

    sources, seen = [], set()
    for h in hits:
        key = (h["file"], h["location"])
        if key in seen:
            continue
        seen.add(key)
        snippet = h["text"][:220] + ("…" if len(h["text"]) > 220 else "")
        sources.append({"file": h["file"], "location": h["location"],
                        "score": round(h["score"], 3), "snippet": snippet})
    return {"answer": answer, "sources": sources}
