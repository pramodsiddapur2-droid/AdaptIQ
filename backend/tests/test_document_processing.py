from io import BytesIO

import pymupdf
from docx import Document
import pytest

from app.services.document_processing import (
    DocumentProcessingError,
    clean_text,
    extract_document,
    split_text_into_chunks,
)


def create_pdf(text: str) -> bytes:
    document = pymupdf.open()
    page = document.new_page()
    if text:
        page.insert_text((72, 72), text)
    content = document.tobytes()
    document.close()
    return content


def create_docx(text: str) -> bytes:
    document = Document()
    document.add_heading("Introduction", level=1)
    document.add_paragraph(text)
    stream = BytesIO()
    document.save(stream)
    return stream.getvalue()


def create_ordered_docx() -> bytes:
    document = Document()
    document.add_paragraph("Before table")
    table = document.add_table(rows=1, cols=1)
    table.cell(0, 0).text = "Inside table"
    document.add_paragraph("After table")
    stream = BytesIO()
    document.save(stream)
    return stream.getvalue()


def test_clean_text_normalizes_whitespace_and_line_endings():
    assert clean_text("  First\r\n\r\nSecond\t\tline  ") == "First\n\nSecond line"


def test_pdf_extraction_returns_text_and_page_metadata():
    chunks = extract_document("pdf", create_pdf("  PDF content  "))

    assert len(chunks) == 1
    assert chunks[0].page_number == 1
    assert chunks[0].extracted_text == "PDF content"


def test_docx_extraction_returns_cleaned_text_and_section_metadata():
    chunks = extract_document("docx", create_docx("  DOCX content  "))

    assert len(chunks) == 1
    assert chunks[0].section_label == "Introduction"
    assert chunks[0].extracted_text == "DOCX content"


def test_docx_extraction_preserves_paragraph_and_table_order():
    chunks = extract_document("docx", create_ordered_docx())

    assert [chunk.extracted_text for chunk in chunks] == [
        "Before table\nInside table\nAfter table"
    ]


def test_chunking_preserves_order_and_overlap():
    chunks = split_text_into_chunks("one two three four five six", chunk_size=13, overlap=4)

    assert chunks[0] == "one two"
    assert chunks[-1] == "four five six"
    assert "two" in chunks[1]
    assert all(len(chunk) <= 13 for chunk in chunks)


def test_processing_rejects_unsupported_or_unreadable_documents():
    with pytest.raises(DocumentProcessingError):
        extract_document("txt", b"text")
    with pytest.raises(DocumentProcessingError):
        extract_document("pdf", b"not a PDF")
    with pytest.raises(DocumentProcessingError, match="signature"):
        extract_document("pdf", b"not a PDF")
    with pytest.raises(DocumentProcessingError):
        extract_document("docx", b"not a DOCX")


def test_processing_rejects_textless_documents():
    with pytest.raises(DocumentProcessingError, match="No readable text"):
        extract_document("pdf", create_pdf(""))
