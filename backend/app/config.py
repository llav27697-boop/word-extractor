import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b")
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2")

CORS_ORIGINS = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if o.strip()
]

# Chunk sizes are in WORDS (MiniLM reads ~256 tokens, so ~180 words fits).
CHUNK_SIZE_WORDS = 180
CHUNK_OVERLAP_WORDS = 40

MAX_FILE_MB = 25
MAX_COMPLETION_TOKENS = 2000
TABLE_ROWS_PER_CHUNK = 15
MAX_TABLE_ROWS = 20000

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".doc", ".txt", ".md", ".csv", ".xlsx", ".pptx"}
