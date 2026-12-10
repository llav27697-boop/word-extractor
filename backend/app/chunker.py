from .config import CHUNK_OVERLAP_WORDS, CHUNK_SIZE_WORDS


def split_text(text, chunk_size=CHUNK_SIZE_WORDS, overlap=CHUNK_OVERLAP_WORDS):
    """Split text into overlapping chunks (sizes measured in words)."""
    if chunk_size <= 0:
        raise ValueError("chunk_size must be greater than zero.")
    if overlap < 0 or overlap >= chunk_size:
        raise ValueError("overlap must be >= 0 and smaller than chunk_size.")

    words = str(text or "").split()
    chunks, start = [], 0
    while start < len(words):
        end = min(start + chunk_size, len(words))
        chunks.append(" ".join(words[start:end]))
        if end == len(words):
            break
        start = end - overlap
    return chunks


def chunk_units(units):
    """Units -> list of {text, location}."""
    chunks = []
    for unit in units:
        pieces = split_text(unit.text)
        for i, piece in enumerate(pieces, start=1):
            location = unit.location if len(pieces) == 1 else f"{unit.location} (part {i})"
            chunks.append({"text": piece, "location": location})
    return chunks
