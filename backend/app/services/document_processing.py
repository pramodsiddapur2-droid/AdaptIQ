from dataclasses import dataclass
from io import BytesIO
import re
from zipfile import BadZipFile, ZipFile
import zlib

import pymupdf
from docx import Document
from docx.opc.exceptions import PackageNotFoundError
from docx.table import Table
from docx.text.paragraph import Paragraph
from lxml.etree import XMLSyntaxError


CHUNK_SIZE = 1600
CHUNK_OVERLAP = 200


class DocumentProcessingError(ValueError):
    pass


@dataclass(frozen=True)
class ExtractedBlock:
    text: str
    section_label: str | None = None
    page_number: int | None = None


@dataclass(frozen=True)
class ExtractedChunk:
    chunk_index: int
    section_label: str | None
    page_number: int | None
    extracted_text: str


def clean_text(text: str) -> str:
    """Normalize extracted text while preserving meaningful line breaks."""
    normalized = text.replace("\u00a0", " ").replace("\r\n", "\n").replace("\r", "\n")
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in normalized.split("\n")]
    return "\n".join(lines).strip()


def split_text_into_chunks(
    text: str,
    chunk_size: int = CHUNK_SIZE,
    overlap: int = CHUNK_OVERLAP,
) -> list[str]:
    if chunk_size <= 0 or overlap < 0 or overlap >= chunk_size:
        raise ValueError("chunk_size must be positive and overlap smaller than chunk_size")

    text = text.strip()
    if not text:
        return []

    chunks: list[str] = []
    start = 0
    while start < len(text):
        end = min(start + chunk_size, len(text))
        if end < len(text):
            boundary = max(text.rfind(" ", start, end), text.rfind("\n", start, end))
            if boundary > start + chunk_size // 2:
                end = boundary

        chunk = text[start:end].strip()
        if chunk:
            chunks.append(chunk)
        if end >= len(text):
            break
        start = max(start + 1, end - overlap)

    return chunks


def extract_document(file_type: str, file_bytes: bytes) -> list[ExtractedChunk]:
    if not file_bytes:
        raise DocumentProcessingError("The uploaded file is empty.")

    if file_type == "pdf":
        blocks = _extract_pdf(file_bytes)
    elif file_type == "docx":
        blocks = _extract_docx(file_bytes)
    else:
        raise DocumentProcessingError("Only PDF and DOCX files are supported.")

    chunks: list[ExtractedChunk] = []
    for block in blocks:
        cleaned_text = clean_text(block.text)
        for text in split_text_into_chunks(cleaned_text):
            chunks.append(
                ExtractedChunk(
                    chunk_index=len(chunks),
                    section_label=block.section_label,
                    page_number=block.page_number,
                    extracted_text=text,
                )
            )

    if not chunks:
        raise DocumentProcessingError(
            "No readable text was found. The document may be blank or image-only."
        )
    return chunks


def _extract_pdf(file_bytes: bytes) -> list[ExtractedBlock]:
    if not file_bytes.startswith(b"%PDF-"):
        raise DocumentProcessingError("The PDF signature is invalid.")
    try:
        with pymupdf.open(stream=file_bytes, filetype="pdf") as document:
            if document.is_encrypted:
                raise DocumentProcessingError(
                    "Password-protected PDF files are not supported."
                )
            blocks = [
                ExtractedBlock(text=page.get_text("text"), page_number=page_number)
                for page_number, page in enumerate(document, start=1)
            ]
    except (
        pymupdf.FileDataError,
        pymupdf.EmptyFileError,
        RuntimeError,
    ) as error:
        raise DocumentProcessingError("The PDF could not be opened or read.") from error

    return [block for block in blocks if block.text.strip()]


def _extract_docx(file_bytes: bytes) -> list[ExtractedBlock]:
    try:
        with ZipFile(BytesIO(file_bytes)) as package:
            names = set(package.namelist())
            if "[Content_Types].xml" not in names or "word/document.xml" not in names:
                raise DocumentProcessingError("The DOCX package structure is invalid.")
        document = Document(BytesIO(file_bytes))
    except (
        BadZipFile,
        PackageNotFoundError,
        XMLSyntaxError,
        KeyError,
        ValueError,
        OSError,
        zlib.error,
    ) as error:
        raise DocumentProcessingError("The DOCX file could not be opened or read.") from error

    section_label: str | None = None
    section_text: list[str] = []
    blocks: list[ExtractedBlock] = []

    body = document.element.body
    for child in body.iterchildren():
        if child.tag.endswith("}p"):
            paragraph = Paragraph(child, document)
            text = paragraph.text.strip()
            if not text:
                continue
            if paragraph.style and paragraph.style.name.startswith("Heading"):
                if section_text:
                    blocks.append(
                        ExtractedBlock(
                            text="\n".join(section_text),
                            section_label=section_label,
                        )
                    )
                    section_text = []
                section_label = text
            else:
                section_text.append(text)
        elif child.tag.endswith("}tbl"):
            table = Table(child, document)
            for row in table.rows:
                cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                if cells:
                    section_text.append(" | ".join(cells))

    if section_text:
        blocks.append(
            ExtractedBlock(text="\n".join(section_text), section_label=section_label)
        )
    return blocks
