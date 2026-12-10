"""In-memory, per-session vector store (cosine similarity via numpy)."""
import threading
import uuid
from datetime import datetime, timezone

import numpy as np


class _Session:
    def __init__(self):
        self.files = {}          # file_id -> info dict
        self.chunks = []         # dicts with text, location, file_id, file
        self.embeddings = None   # (n, dim) float32


class SessionStore:
    def __init__(self):
        self._sessions = {}
        self._lock = threading.RLock()

    def _get(self, session_id):
        return self._sessions.setdefault(session_id, _Session())

    def list_files(self, session_id):
        with self._lock:
            return list(self._get(session_id).files.values())

    def has_files(self, session_id):
        with self._lock:
            return bool(self._get(session_id).files)

    def add_file(self, session_id, name, ext, chunks, embeddings):
        with self._lock:
            # re-uploading the same filename replaces the old version
            for fid, info in list(self._get(session_id).files.items()):
                if info["name"] == name:
                    self.remove_file(session_id, fid)

            session = self._get(session_id)
            file_id = uuid.uuid4().hex[:12]
            info = {
                "id": file_id,
                "name": name,
                "ext": ext.lstrip("."),
                "chunks": len(chunks),
                "added_at": datetime.now(timezone.utc).isoformat(),
            }
            session.files[file_id] = info
            for chunk in chunks:
                session.chunks.append({**chunk, "file_id": file_id, "file": name})
            session.embeddings = (
                embeddings if session.embeddings is None
                else np.vstack([session.embeddings, embeddings])
            )
            return info

    def remove_file(self, session_id, file_id):
        with self._lock:
            session = self._get(session_id)
            if file_id not in session.files:
                return False
            del session.files[file_id]
            keep = [i for i, c in enumerate(session.chunks) if c["file_id"] != file_id]
            session.chunks = [session.chunks[i] for i in keep]
            if keep:
                session.embeddings = session.embeddings[keep]
            else:
                session.embeddings = None
            return True

    def clear(self, session_id):
        with self._lock:
            self._sessions.pop(session_id, None)

    def search(self, session_id, query_vector, top_k=5, file_ids=None):
        with self._lock:
            session = self._get(session_id)
            if session.embeddings is None or not session.chunks:
                return []
            candidates = [
                i for i, c in enumerate(session.chunks)
                if file_ids is None or c["file_id"] in file_ids
            ]
            if not candidates:
                return []
            scores = session.embeddings[candidates] @ np.asarray(query_vector, dtype="float32")
            order = np.argsort(-scores)[: min(top_k, len(candidates))]
            return [
                {**session.chunks[candidates[i]], "score": float(scores[i])} for i in order
            ]


store = SessionStore()
