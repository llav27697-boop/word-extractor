"""Turn uploaded files into a list of (text, location) units."""
import codecs
import csv
import io
import re
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path

from .config import MAX_TABLE_ROWS, TABLE_ROWS_PER_CHUNK


@dataclass
class Unit:
    text: str
    location: str


class ExtractionError(ValueError):
    """Raised with a user-friendly message when a file cannot be read."""


def _clean(text):
    text = re.sub(r"[ \t\r\f\v]+", " ", text or "")
    return re.sub(r"\n{3,}", "\n\n", text).strip()


# ---------------- PDF ----------------
def load_pdf(data):
    from pypdf import PdfReader

    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            reader.decrypt("")
        units = []
        for number, page in enumerate(reader.pages, start=1):
            text = _clean(page.extract_text())
            if text:
                units.append(Unit(text, f"Page {number}"))
    except Exception as exc:
        raise ExtractionError(f"Could not read this PDF ({exc.__class__.__name__}).") from exc
    if not units:
        raise ExtractionError("No selectable text in this PDF (it may be a scanned image).")
    return units


# ---------------- DOCX / DOC ----------------
def load_docx(data):
    from docx import Document
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    try:
        doc = Document(io.BytesIO(data))
    except Exception as exc:
        raise ExtractionError("Could not open this Word file.") from exc

    units, buffer, heading = [], [], "Introduction"

    def flush():
        text = _clean("\n".join(buffer))
        if text:
            units.append(Unit(text, f"Section: {heading}"))
        buffer.clear()

    for child in doc.element.body.iterchildren():
        tag = child.tag.rsplit("}", 1)[-1]
        if tag == "p":
            para = Paragraph(child, doc)
            text = para.text.strip()
            if not text:
                continue
            style = (para.style.name if para.style is not None else "") or ""
            if style.startswith("Heading") or style == "Title":
                flush()
                heading = text[:80]
            buffer.append(text)
        elif tag == "tbl":
            table = Table(child, doc)
            for row in table.rows:
                cells = [c.text.strip().replace("\n", " ") for c in row.cells]
                if any(cells):
                    buffer.append(" | ".join(cells))
    flush()
    if not units:
        raise ExtractionError("This Word document has no readable text.")
    return units


def _find_soffice():
    found = shutil.which("soffice") or shutil.which("libreoffice")
    if found:
        return found
    for candidate in (
        r"C:\Program Files\LibreOffice\program\soffice.exe",
        r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
    ):
        if Path(candidate).exists():
            return candidate
    return None


def load_doc(data):
    soffice = _find_soffice()
    if not soffice:
        raise ExtractionError(
            "Legacy .doc files need LibreOffice installed on the server. "
            "Install LibreOffice or save the file as .docx and upload again."
        )
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "input.doc"
        src.write_bytes(data)
        try:
            subprocess.run(
                [soffice, "--headless", "--convert-to", "docx", "--outdir", tmp, str(src)],
                check=True, timeout=120, capture_output=True,
            )
            return load_docx((Path(tmp) / "input.docx").read_bytes())
        except ExtractionError:
            raise
        except Exception as exc:
            raise ExtractionError("Could not convert this .doc file. Try saving it as .docx.") from exc


# ---------------- TXT / MD ----------------
def _decode(data):
    if data.startswith((codecs.BOM_UTF16_LE, codecs.BOM_UTF16_BE)):
        return data.decode("utf-16", errors="replace")
    for encoding in ("utf-8-sig", "cp1252"):
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            continue
    return data.decode("latin-1", errors="replace")


def load_text(data):
    text = _clean(_decode(data))
    if not text:
        raise ExtractionError("This text file is empty.")
    return [Unit(text, "Text")]


# ---------------- Tables (CSV / XLSX) ----------------
def _table_units(label, rows):
    """rows: iterable of lists. First non-empty row is treated as the header."""
    header, units, group, count = None, [], [], 0
    first_row = last_row = 0

    def flush():
        nonlocal group
        if group:
            units.append(Unit("\n".join(group), f"{label} rows {first_row}-{last_row}"))
            group = []

    for row_number, row in enumerate(rows, start=1):
        values = ["" if v is None else str(v).strip() for v in row]
        if not any(values):
            continue
        if header is None:
            header = [v or f"Column{i + 1}" for i, v in enumerate(values)]
            continue
        count += 1
        if count > MAX_TABLE_ROWS:
            break
        pairs = [f"{header[i] if i < len(header) else f'Column{i + 1}'}={v}"
                 for i, v in enumerate(values) if v]
        if not group:
            first_row = row_number
        group.append(f"Row {row_number}: " + "; ".join(pairs))
        last_row = row_number
        if len(group) >= TABLE_ROWS_PER_CHUNK:
            flush()
    flush()

    if header is None:
        return []
    overview = (f"{label} overview: {count} data rows. "
                f"Columns: {', '.join(header)}.")
    return [Unit(overview, f"{label} overview")] + units


def load_csv(data):
    text = _decode(data)
    try:
        dialect = csv.Sniffer().sniff(text[:4096], delimiters=",;\t|")
    except csv.Error:
        dialect = csv.excel
    try:
        units = _table_units("CSV", csv.reader(io.StringIO(text), dialect))
    except csv.Error as exc:
        raise ExtractionError("Could not parse this CSV file.") from exc
    if not units:
        raise ExtractionError("This CSV file has no data.")
    return units


def load_xlsx(data):
    from openpyxl import load_workbook

    try:
        workbook = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    except Exception as exc:
        raise ExtractionError("Could not open this Excel file.") from exc
    units = []
    for sheet in workbook.worksheets:
        units.extend(_table_units(f"Sheet '{sheet.title}'", sheet.iter_rows(values_only=True)))
    workbook.close()
    if not units:
        raise ExtractionError("This Excel file has no data.")
    return units


# ---------------- PPTX ----------------
def _shape_text(shape, parts):
    from pptx.enum.shapes import MSO_SHAPE_TYPE

    if shape.shape_type == MSO_SHAPE_TYPE.GROUP:
        for child in shape.shapes:
            _shape_text(child, parts)
        return
    if getattr(shape, "has_text_frame", False) and shape.has_text_frame:
        text = shape.text_frame.text.strip()
        if text:
            parts.append(text)
    if getattr(shape, "has_table", False) and shape.has_table:
        for row in shape.table.rows:
            cells = [c.text.strip().replace("\n", " ") for c in row.cells]
            if any(cells):
                parts.append(" | ".join(cells))


def load_pptx(data):
    from pptx import Presentation

    try:
        prs = Presentation(io.BytesIO(data))
    except Exception as exc:
        raise ExtractionError("Could not open this PowerPoint file.") from exc
    units = []
    for number, slide in enumerate(prs.slides, start=1):
        parts = []
        for shape in slide.shapes:
            _shape_text(shape, parts)
        if slide.has_notes_slide:
            notes = slide.notes_slide.notes_text_frame.text.strip()
            if notes:
                parts.append(f"Speaker notes: {notes}")
        text = _clean("\n".join(parts))
        if text:
            units.append(Unit(text, f"Slide {number}"))
    if not units:
        raise ExtractionError("No readable text in this presentation.")
    return units


LOADERS = {
    ".pdf": load_pdf,
    ".docx": load_docx,
    ".doc": load_doc,
    ".txt": load_text,
    ".md": load_text,
    ".csv": load_csv,
    ".xlsx": load_xlsx,
    ".pptx": load_pptx,
}


def extract(filename, data):
    ext = Path(filename).suffix.lower()
    loader = LOADERS.get(ext)
    if loader is None:
        raise ExtractionError(f"Unsupported file type: {ext or 'unknown'}")
    return loader(data)
