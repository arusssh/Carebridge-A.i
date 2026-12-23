import io
from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.services.document_parser import (
    DocumentParser,
    validate_clinical_document,
    _parse_invalid_vision_json,
    HandwritingVisionEngine,
)

client = TestClient(app)


EXAM_DATE_SHEET = """
FINAL SEMESTER EXAMINATION DATE SHEET — 2026
B.Tech Computer Science | Semester V
Subject Code: BCS-501 | Operating Systems | Date: 12 Dec 2026 | Room 12
Subject Code: BCS-502 | Database Management Systems | Date: 15 Dec 2026 | Roll No: 210029
Note: Carry your Admit Card and University ID to the examination hall.
"""

INVOICE_TEXT = """
TAX INVOICE #INV-2026-884
GSTIN: 07AABCU9603R1ZM
Subtotal: INR 4,500.00
GST (18%): INR 810.00
Grand Total: INR 5,310.00
Amount Due: INR 5,310.00
"""

VALID_PRESCRIPTION = """
PATIENT: Priya Sharma, 29F.
DIAGNOSIS: Acute Viral Fever.
Dr. Rajesh Nair, MBBS, MD
Rx:
1. Tab Paracetamol 500mg BD for 3 days after meals.
2. Tab Cetirizine 10mg OD at bedtime for 3 days.
Follow-up: Review after 3 days if fever persists.
"""


def test_rejects_exam_date_sheet_text():
    res = validate_clinical_document(EXAM_DATE_SHEET)
    assert res["is_medical"] is False
    assert "an exam date sheet" in res["error"].lower()


def test_rejects_invoice_text():
    res = validate_clinical_document(INVOICE_TEXT)
    assert res["is_medical"] is False
    assert "an invoice" in res["error"].lower()


def test_accepts_valid_prescription_text():
    res = validate_clinical_document(VALID_PRESCRIPTION)
    assert res["is_medical"] is True


def test_ingest_api_rejects_exam_date_sheet_with_422():
    response = client.post("/api/ingest", json={"raw_text": EXAM_DATE_SHEET, "patient_name": "Arjun"})
    assert response.status_code == 422
    assert "invalid document" in response.json()["detail"].lower()


def test_upload_txt_exam_date_sheet_rejected_with_422():
    files = {"file": ("exam_date_sheet.txt", io.BytesIO(EXAM_DATE_SHEET.encode("utf-8")), "text/plain")}
    response = client.post("/api/upload-document", files=files, data={"patient_name": "Arjun"})
    assert response.status_code == 422
    body = response.json()
    assert "exam" in body["detail"].lower()


def test_upload_txt_valid_prescription_extracts_real_data():
    files = {"file": ("rx_priya.txt", io.BytesIO(VALID_PRESCRIPTION.encode("utf-8")), "text/plain")}
    response = client.post("/api/upload-document", files=files)
    assert response.status_code == 200
    data = response.json()
    plan = data["care_plan"]
    assert plan["patient_name"] == "Priya Sharma"
    assert "Manisha" not in plan["primary_physician"]
    assert any("Paracetamol" in m["name"] for m in plan["medications"])
    paracetamol = next(m for m in plan["medications"] if "Paracetamol" in m["name"])
    assert "Twice daily" in paracetamol["frequency"]
    cetirizine = next(m for m in plan["medications"] if "Cetirizine" in m["name"])
    assert "bedtime" in cetirizine["frequency"].lower()
    assert not any("Coldact" in m["name"] for m in plan["medications"])
    assert not any("Fevastin" in m["name"] for m in plan["medications"])


def test_missing_schedule_does_not_fabricate_default_frequency_or_clock_times():
    from backend.app.services.ai_extractor import AIExtractor

    rx_no_schedule = """
    PATIENT: Test Patient, 30M.
    Dr. A. Kumar, MBBS
    Rx:
    1. Tab Pantocid 40mg
    2. Tab Shelcal 500mg OD
    3. Tab Dolo 650mg TDS
    """
    plan = AIExtractor.extract_care_plan(rx_no_schedule)
    by_name = {m.name.lower(): m for m in plan.medications}

    pantocid = next(m for k, m in by_name.items() if "pantocid" in k)
    shelcal = next(m for k, m in by_name.items() if "shelcal" in k)
    dolo = next(m for k, m in by_name.items() if "dolo" in k)

    assert pantocid.frequency == "Not specified"
    assert "morning" not in shelcal.frequency.lower()
    assert shelcal.frequency == "Once daily"
    assert "8:00" not in dolo.frequency and "morning" not in dolo.frequency.lower()
    assert dolo.frequency == "Three times daily"


def test_upload_image_without_engine_never_returns_fake_data(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setattr(HandwritingVisionEngine, "get_ocr_engine", classmethod(lambda cls: None))

    # Minimal 1x1 PNG bytes (not the unit test b"fake image bytes" stub)
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde"
    files = {"file": ("exam_photo.png", io.BytesIO(png_bytes), "image/png")}
    response = client.post("/api/upload-document", files=files)
    assert response.status_code == 503
    detail = response.json()["detail"].lower()
    assert "api key" not in detail
    assert "could not read" in detail


def test_parse_invalid_vision_json_handles_fenced_response():
    raw = '```json\n{"is_medical_document": false, "detected_type": "exam date sheet", "reason": "It lists university exam dates and subject codes."}\n```'
    parsed = _parse_invalid_vision_json(raw)
    assert parsed is not None
    assert parsed["success"] is False
    assert parsed["invalid_document"] is True
    assert "exam date sheet" in parsed["error"].lower()


def test_normalize_handwriting_does_not_corrupt_numbers_or_names():
    sample = "Date: 12 Dec | Roll No: 12 | Code: nmd | Room 1d | Name: unter"
    normalized = HandwritingVisionEngine.normalize_handwriting_artifacts(sample)
    assert "for 2 days" not in normalized
    assert "Coldact" not in normalized
    assert "Arjun" not in normalized
    assert "BD (Twice daily)" not in normalized
