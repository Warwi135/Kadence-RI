import hashlib
import hmac
import json
import os
import re
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from pypdf import PdfReader

STORAGE_ROOT = Path(os.getenv("STORAGE_ROOT", "./storage")).resolve()
MAX_DOCUMENT_PAGES = int(os.getenv("MAX_DOCUMENT_PAGES", "500"))
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", str(50 * 1024 * 1024)))
INTERNAL_SERVICE_TOKEN = os.getenv("INTERNAL_SERVICE_TOKEN", "")
DOCLING_OCR_ENABLED = os.getenv("DOCLING_OCR_ENABLED", "true").strip().lower() == "true"
CHUNKER_VERSION = "structure-page-500-90-v1"
TOKEN_PATTERN = re.compile(r"\s+")

app = FastAPI(title="Kadence Document Processor", version="1.0.0", docs_url=None, redoc_url=None)


class ProcessRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    document_id: str = Field(min_length=24, max_length=24)
    storage_key: str = Field(min_length=1, max_length=600)


def require_service_token(x_service_token: str | None = Header(default=None)) -> None:
    if not INTERNAL_SERVICE_TOKEN or not x_service_token or not hmac.compare_digest(INTERNAL_SERVICE_TOKEN, x_service_token):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail={"errorCode": "PROCESSOR_UNAUTHORIZED", "message": "Permintaan internal tidak terotorisasi."})


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "document-processor"}


@app.post("/v1/process", dependencies=[Depends(require_service_token)])
def process_document(request: ProcessRequest) -> dict[str, Any]:
    pdf_path = resolve_storage_key(request.storage_key)
    if not pdf_path.is_file():
        raise HTTPException(status_code=404, detail={"errorCode": "PDF_NOT_FOUND", "message": "Berkas PDF tidak tersedia."})
    if pdf_path.stat().st_size > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail={"errorCode": "PDF_SIZE_LIMIT", "message": "Ukuran PDF melebihi batas pemrosesan."})
    with pdf_path.open("rb") as pdf_file:
        if pdf_file.read(5) != b"%PDF-":
            raise HTTPException(status_code=422, detail={"errorCode": "PDF_SIGNATURE_INVALID", "message": "Signature PDF tidak valid."})
    try:
        reader = PdfReader(str(pdf_path), strict=True)
        if reader.is_encrypted:
            raise HTTPException(status_code=422, detail={"errorCode": "PDF_ENCRYPTED", "message": "PDF dilindungi kata sandi."})
        page_count = len(reader.pages)
        if page_count < 1 or page_count > MAX_DOCUMENT_PAGES:
            raise HTTPException(status_code=422, detail={"errorCode": "PDF_PAGE_LIMIT", "message": "PDF kosong atau melebihi batas jumlah halaman."})
        fallback_text = {index + 1: (page.extract_text(extraction_mode="layout") or "").strip() for index, page in enumerate(reader.pages)}
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=422, detail={"errorCode": "PDF_MALFORMED", "message": "Struktur PDF tidak dapat dibaca."}) from error

    try:
        pages, markdown, structured = parse_with_docling(pdf_path, request.document_id, page_count, fallback_text)
        parser_name = "docling"
        parser_version = installed_docling_version()
        warnings: list[str] = []
    except Exception:
        pages = parse_with_pypdf(page_count, fallback_text)
        markdown = render_markdown(pages)
        structured = {"documentId": request.document_id, "pageCount": page_count, "pages": pages, "parser": "pypdf"}
        parser_name = "pypdf-fallback"
        parser_version = "6.4.1"
        warnings = ["Docling gagal memproses dokumen; parser fallback digunakan."]

    chunks = build_chunks(request.document_id, pages)
    if not chunks:
        raise HTTPException(status_code=422, detail={"errorCode": "NO_EXTRACTABLE_TEXT", "message": "Tidak ditemukan teks yang dapat diproses pada PDF."})
    ocr_pages = [page["page"] for page in pages if page.get("ocrUsed")]
    return {
        "documentId": request.document_id,
        "pageCount": page_count,
        "parserName": parser_name,
        "parserVersion": parser_version,
        "chunkerVersion": CHUNKER_VERSION,
        "markdown": markdown,
        "structuredJson": structured,
        "chunks": chunks,
        "ocrPages": ocr_pages,
        "warnings": warnings,
    }


def resolve_storage_key(storage_key: str) -> Path:
    candidate = Path(storage_key)
    if candidate.is_absolute() or ".." in candidate.parts or "\\" in storage_key:
        raise HTTPException(status_code=400, detail={"errorCode": "INVALID_STORAGE_KEY", "message": "Kunci penyimpanan tidak valid."})
    resolved = (STORAGE_ROOT / candidate).resolve()
    if STORAGE_ROOT not in resolved.parents:
        raise HTTPException(status_code=400, detail={"errorCode": "INVALID_STORAGE_KEY", "message": "Kunci penyimpanan berada di luar root."})
    return resolved


def parse_with_docling(pdf_path: Path, document_id: str, page_count: int, fallback_text: dict[int, str]) -> tuple[list[dict[str, Any]], str, dict[str, Any]]:
    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.pipeline_options import PdfPipelineOptions, TableStructureOptions
    from docling.document_converter import DocumentConverter
    from docling.document_converter import PdfFormatOption

    pipeline_options = PdfPipelineOptions(do_ocr=DOCLING_OCR_ENABLED, do_table_structure=True)
    pipeline_options.table_structure_options = TableStructureOptions(do_cell_matching=True)
    converter = DocumentConverter(format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=pipeline_options)})
    converted = converter.convert(str(pdf_path))
    document = converted.document
    exported = document.export_to_dict()
    pages: dict[int, list[dict[str, Any]]] = {index: [] for index in range(1, page_count + 1)}
    for index, block in enumerate(exported.get("texts", [])):
        text = clean_text(str(block.get("text", "")))
        if not text:
            continue
        page_numbers = provenance_pages(block)
        section = str(block.get("label", "paragraph"))[:120]
        for page_number in page_numbers:
            if page_number in pages:
                pages[page_number].append({"blockId": f"text-{index}", "type": "paragraph", "section": section, "text": text, "order": index})
    for index, table in enumerate(exported.get("tables", [])):
        page_numbers = provenance_pages(table)
        table_markdown = table_to_markdown(table)
        if not table_markdown:
            continue
        for page_number in page_numbers:
            if page_number in pages:
                pages[page_number].append({"blockId": f"table-{index}", "type": "table", "section": "table", "text": table_markdown, "order": len(exported.get("texts", [])) + index})
    normalized_pages: list[dict[str, Any]] = []
    for page_number, blocks in pages.items():
        blocks.sort(key=lambda block: block.get("order", 0))
        visible = [block for block in blocks if block.get("text")]
        used_ocr = bool(visible and not fallback_text.get(page_number))
        if not visible and fallback_text.get(page_number):
            visible = [{"blockId": f"fallback-{page_number}", "type": "paragraph", "section": "page", "text": fallback_text[page_number], "order": 0}]
        normalized_pages.append({"page": page_number, "blocks": visible, "ocrUsed": used_ocr})
    markdown = render_markdown(normalized_pages)
    structured = {
        "documentId": document_id,
        "pageCount": page_count,
        "parser": "docling",
        "doclingVersion": installed_docling_version(),
        "pages": normalized_pages,
        "sourceChecksum": file_checksum(pdf_path),
    }
    return normalized_pages, markdown, structured


def parse_with_pypdf(page_count: int, fallback_text: dict[int, str]) -> list[dict[str, Any]]:
    return [
        {
            "page": page_number,
            "blocks": [{"blockId": f"page-{page_number}-text", "type": "paragraph", "section": "page", "text": fallback_text.get(page_number, ""), "order": 0}] if fallback_text.get(page_number) else [],
            "ocrUsed": False,
        }
        for page_number in range(1, page_count + 1)
    ]


def provenance_pages(block: dict[str, Any]) -> list[int]:
    pages = []
    for provenance in block.get("prov", []):
        page_number = provenance.get("page_no")
        if isinstance(page_number, int) and page_number > 0:
            pages.append(page_number)
    return sorted(set(pages))


def table_to_markdown(table: dict[str, Any]) -> str:
    data = table.get("data", {})
    cells = data.get("table_cells", []) if isinstance(data, dict) else []
    if not cells:
        caption = table.get("caption")
        return clean_text(str(caption)) if caption else ""
    row_values: dict[int, dict[int, str]] = {}
    for cell in cells:
        row_index = cell.get("start_row_offset_idx", cell.get("row_index"))
        column_index = cell.get("start_col_offset_idx", cell.get("col_index"))
        if not isinstance(row_index, int) or not isinstance(column_index, int):
            continue
        row_values.setdefault(row_index, {})[column_index] = clean_text(str(cell.get("text", "")))
    if not row_values:
        return ""
    column_count = max(max(row.keys(), default=-1) for row in row_values.values()) + 1
    lines = []
    for row_index in sorted(row_values):
        values = [row_values[row_index].get(column_index, "").replace("|", "\\|") for column_index in range(column_count)]
        lines.append("| " + " | ".join(values) + " |")
        if row_index == min(row_values):
            lines.append("| " + " | ".join("---" for _ in range(column_count)) + " |")
    return "\n".join(lines)


def build_chunks(document_id: str, pages: list[dict[str, Any]]) -> list[dict[str, Any]]:
    chunks: list[dict[str, Any]] = []
    for page in pages:
        page_number = page["page"]
        for block in page.get("blocks", []):
            raw_text = str(block.get("text", ""))
            text = clean_table_text(raw_text) if block.get("type") == "table" else clean_text(raw_text)
            if not text:
                continue
            section = str(block.get("section", "section"))[:120]
            content_type = "table" if block.get("type") == "table" else "paragraph"
            pieces = split_table(text) if content_type == "table" else split_text(text)
            for piece in pieces:
                chunks.append({
                    "chunkId": f"{document_id}-{page_number}-{len(chunks)}",
                    "chunkIndex": len(chunks),
                    "pageStart": page_number,
                    "pageEnd": page_number,
                    "section": section,
                    "contentType": content_type,
                    "text": piece,
                })
    return chunks


def split_text(text: str, target_words: int = 500, overlap_words: int = 90) -> list[str]:
    words = text.split()
    if len(words) <= target_words:
        return [text]
    pieces = []
    start = 0
    while start < len(words):
        end = min(len(words), start + target_words)
        pieces.append(" ".join(words[start:end]))
        if end == len(words):
            break
        start = max(start + 1, end - overlap_words)
    return pieces


def split_table(text: str, max_rows: int = 24) -> list[str]:
    rows = text.splitlines()
    if len(rows) <= max_rows:
        return [text]
    header = rows[:2] if len(rows) > 1 else rows[:1]
    body = rows[2:] if len(rows) > 1 else rows[1:]
    pieces = []
    for start in range(0, len(body), max_rows - len(header)):
        pieces.append("\n".join(header + body[start:start + max_rows - len(header)]))
    return pieces


def render_markdown(pages: list[dict[str, Any]]) -> str:
    output = []
    for page in pages:
        output.append(f"## Halaman {page['page']}")
        for block in page.get("blocks", []):
            text = str(block.get("text", "")).strip()
            if text:
                output.append(text)
    return "\n\n".join(output)


def clean_text(value: str) -> str:
    return TOKEN_PATTERN.sub(" ", value).strip()


def clean_table_text(value: str) -> str:
    return "\n".join(TOKEN_PATTERN.sub(" ", row).strip() for row in value.splitlines() if row.strip())


def file_checksum(file_path: Path) -> str:
    digest = hashlib.sha256()
    with file_path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def installed_docling_version() -> str:
    try:
        from importlib.metadata import version

        return version("docling")
    except Exception:
        return "unknown"
