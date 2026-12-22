from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.models.care_plan import ValidationStatus
from backend.app.services.drug_info_service import lookup_drug_info, check_diagnosis_mismatch

client = TestClient(app)


def test_lookup_known_drug_returns_plain_language_illness():
    info = lookup_drug_info("Tab Paracetamol 500mg")
    assert info["treats_illness"] is not None
    assert "fever" in info["treats_illness"].lower()
    assert info["key_warning"] is not None
    assert info["source"] == "CareBridge Reference"


def test_lookup_unknown_drug_returns_none_never_guesses():
    info = lookup_drug_info("Tab Xyzabctab 250mg")
    assert info["treats_illness"] is None
    assert info["source"] is None


def test_mismatch_detected_when_diabetes_drug_scanned_for_cold():
    note = """
    PATIENT: Rohan Mehta, 25M.
    DIAGNOSIS: Cold, Bodyache.
    Dr. A. Verma, MBBS
    Rx:
    1. Tab Metformin 500mg BD for 5 days.
    """
    res = client.post("/api/ingest", json={"raw_text": note})
    assert res.status_code == 200
    body = res.json()
    med = body["care_plan"]["medications"][0]
    assert med["diagnosis_mismatch_warning"] is not None
    assert "diabetes" in med["diagnosis_mismatch_warning"].lower()
    assert med["validation_status"] == ValidationStatus.FLAGGED_AMBIGUOUS.value
    assert med["needs_pharmacist_verification"] is True
    assert body["safety_audit"]["ambiguities_count"] >= 1


def test_no_mismatch_for_matching_fever_drug_or_supportive_antacid():
    note = """
    PATIENT: Sneha Kapoor, 30F.
    DIAGNOSIS: Acute bacterial throat infection and fever.
    Dr. R. Singh, MBBS
    Rx:
    1. Tab Augmentin 625mg BD for 5 days.
    2. Tab Paracetamol 500mg BD for 3 days.
    3. Tab Pantocid 40mg OD before breakfast.
    """
    res = client.post("/api/ingest", json={"raw_text": note})
    assert res.status_code == 200
    meds = res.json()["care_plan"]["medications"]
    assert len(meds) == 3
    for m in meds:
        assert m["diagnosis_mismatch_warning"] is None
        assert m["treats_illness"] is not None


def test_unknown_drug_never_fuzzy_rewritten_and_flagged_for_pharmacist():
    note = """
    PATIENT: Kabir Das, 34M.
    DIAGNOSIS: Viral Fever.
    Dr. P. Rao, MBBS
    Rx:
    1. Tab Zyrxploq 500mg BD for 3 days.
    """
    res = client.post("/api/ingest", json={"raw_text": note})
    assert res.status_code == 200
    med = res.json()["care_plan"]["medications"][0]
    assert "Coldact" not in med["name"]
    assert "Fevastin" not in med["name"]
    assert med["needs_pharmacist_verification"] is True
    assert med["validation_status"] == ValidationStatus.FLAGGED_AMBIGUOUS.value
    assert med["treats_illness"] is None


def test_browser_photo_ocr_flags_draft_for_pharmacist_verification():
    note = """
    PATIENT: Meera Jain, 28F.
    DIAGNOSIS: Fever and cold.
    Dr. S. Kumar, MBBS
    Rx:
    1. Tab Paracetamol 500mg BD for 3 days.
    """
    res = client.post(
        "/api/ingest",
        json={"raw_text": note, "ocr_source": "browser_ocr_photo", "ocr_confidence": 68},
    )
    assert res.status_code == 200
    plan = res.json()["care_plan"]
    assert plan["ocr_source"] == "browser_ocr_photo"
    assert plan["ocr_confidence"] == 68
    med = plan["medications"][0]
    assert med["needs_pharmacist_verification"] is True
    assert med["validation_status"] == ValidationStatus.FLAGGED_AMBIGUOUS.value


def test_drug_lookup_api_endpoint():
    res = client.get("/api/drugs/lookup?name=paracetamol")
    assert res.status_code == 200
    data = res.json()
    assert "fever" in data["treats_illness"].lower()
    assert data["source"] == "CareBridge Reference"


def test_indian_brand_shelcal_and_ankylosing_spondylitis_matching():
    note = """
    PATIENT: Hament, 21M.
    DIAGNOSIS: HLA B27+ Ankylosing Spondylitis.
    Dr. Sandeep Grover
    Rx:
    1. Tab Saaz 500mg BD.
    2. Tab Nucoxia 120mg OD.
    3. Tab Pregabid 100mg BD.
    4. Tab Shelcal M OD.
    5. Tab Thyronorm 50mcg OD.
    """
    res = client.post("/api/ingest", json={"raw_text": note})
    assert res.status_code == 200
    meds = {m["name"].lower(): m for m in res.json()["care_plan"]["medications"]}
    assert any("saaz" in k for k in meds)
    assert any("shelcal" in k for k in meds)
    for k, m in meds.items():
        if "saaz" in k or "nucoxia" in k or "pregabid" in k:
            assert m["diagnosis_mismatch_warning"] is None
            assert m["drug_info_source"] == "CareBridge Reference"
        if "shelcal" in k:
            assert "calcium" in m["treats_illness"].lower()
        if "thyronorm" in k:
            assert m["diagnosis_mismatch_warning"] is not None


def test_unitless_suspicious_strength_is_flagged():
    from backend.app.models.care_plan import CarePlan, MedicationItem
    from backend.app.services.safety_auditor import SafetyAuditor

    plan = CarePlan(
        patient_name="Hament",
        diagnosis_summary="Ankylosing Spondylitis",
        medications=[MedicationItem(name="Tab Predsone", dosage="81", frequency="BD")],
    )
    audit = SafetyAuditor.audit_care_plan(plan)
    assert any("missing a unit" in f.description.lower() for f in audit.flags)


def test_editing_medication_name_refreshes_drug_info_immediately():
    note = """
    PATIENT: Hament, 21M.
    DIAGNOSIS: Ankylosing Spondylitis.
    Rx:
    1. Tab Xyzbrand 10mg OD.
    """
    ingest = client.post("/api/ingest", json={"raw_text": note})
    assert ingest.status_code == 200
    plan_id = ingest.json()["care_plan"]["id"]
    med = ingest.json()["care_plan"]["medications"][0]
    assert med["treats_illness"] is None

    upd = client.post(
        f"/api/careplan/{plan_id}/validate",
        json={
            "item_type": "medication",
            "item_id": med["id"],
            "new_status": "HUMAN_VALIDATED",
            "updated_fields": {"name": "Prednisolone", "dosage": "10mg"},
        },
    )
    assert upd.status_code == 200
    updated_med = upd.json()["updated_item"]
    assert updated_med["treats_illness"] is not None
    assert "inflammation" in updated_med["treats_illness"].lower()
    assert updated_med["drug_info_source"] == "CareBridge Reference"
    assert updated_med["clarification_note"] is None


def test_markdown_vision_preamble_never_creates_header_medications():
    from backend.app.services.document_parser import _clean_vision_text
    from backend.app.services.ai_extractor import AIExtractor

    dirty_vision_output = '''```json
{
  "is_medical_document": true,
  "detected_type": "Handwritten OPD Medical Prescription Slip",
  "reason": "Signed physician prescription."
}
```

### **Clinical Prescription Transcription**

**PATIENT NAME**: Hament
**AGE/SEX**: 21y/m
**DATE**: 23 NOV 2023
**ATTENDING PHYSICIAN**: Dr. Ashwamesh Singh Balyan

### **DIAGNOSIS & CLINICAL NOTES**
**Findings**:
HLA B27 (+)
Ankylosing Spondylitis
**Specialist Referral / Notes**: Dr Sandeep Grover

### **MEDICATIONS**
1. Tab. Prednisone 8 [unclear] (B.D.)
2. Tab. Pregabalin 100mg BD
3. Tab. Shelcal M OD
'''
    cleaned = _clean_vision_text(dirty_vision_output)
    assert "is_medical_document" not in cleaned
    assert "###" not in cleaned
    assert "**" not in cleaned

    res = client.post("/api/ingest", json={"raw_text": dirty_vision_output})
    assert res.status_code == 200
    med_names = [m["name"].lower() for m in res.json()["care_plan"]["medications"]]
    assert len(med_names) == 3
    for bad in ["patient", "age/sex", "date", "physician", "transcription", "findings", "hla", "spondylitis", "specialist", "unrecognized"]:
        assert not any(bad in n for n in med_names), f"Header leaked as med: {bad} in {med_names}"
    assert any("prednisone" in n for n in med_names)
    assert any("pregabalin" in n for n in med_names)
    assert any("shelcal" in n for n in med_names)


def test_gemini_json_with_null_fields_never_crashes_builder():
    from backend.app.services.ai_extractor import AIExtractor

    plan = AIExtractor._build_care_plan_from_dict(
        {
            "patient_name": "Hament",
            "diagnosis_summary": None,
            "hospital_name": None,
            "primary_physician": "Dr. Ashwamesh Singh Balyan",
            "discharge_date": None,
            "medications": [
                {"name": "**Tab. Shelcal M**", "dosage": None, "frequency": None, "route": None, "purpose": None},
                {"name": "**DATE**", "dosage": None, "frequency": None, "route": None},
            ],
            "appointments": [{"provider_name": None, "purpose": None, "timeframe_description": None}],
            "tasks": [{"title": None, "description": "skip me"}],
        },
        raw_text="sample",
        patient_name="Hament",
    )
    assert len(plan.medications) == 1
    assert plan.medications[0].name == "Tab. Shelcal M"
    assert plan.medications[0].dosage == "UNKNOWN"
    assert plan.medications[0].route == "Oral"
    assert len(plan.tasks) == 0


def test_non_drug_query_rejected_by_drug_lookup():
    assert lookup_drug_info("**DATE")["treats_illness"] is None
    assert lookup_drug_info("**PATIENT NAME")["treats_illness"] is None
    assert lookup_drug_info("HLA B27 (+)")["treats_illness"] is None
    assert lookup_drug_info("Ankylosing Spondylitis")["treats_illness"] is None


def test_supported_models_exclude_dead_v1_aliases():
    from backend.app.services.document_parser import SUPPORTED_GEMINI_MODELS

    assert "gemini-flash-latest" not in SUPPORTED_GEMINI_MODELS
    assert "gemini-flash-lite-latest" not in SUPPORTED_GEMINI_MODELS
    assert SUPPORTED_GEMINI_MODELS[0] == "gemini-3.5-flash-lite"
    assert "gemini-3.1-flash-lite" in SUPPORTED_GEMINI_MODELS


def test_upload_image_structured_returns_503_on_busy_and_200_on_valid(monkeypatch):
    import io
    from backend.app.services.document_parser import DocumentParser

    monkeypatch.setenv("GEMINI_API_KEY", "test-key-not-real")
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01"

    monkeypatch.setattr(
        DocumentParser,
        "parse_image_structured",
        classmethod(lambda cls, *a, **kw: {
            "success": False,
            "error_code": "SERVICE_BUSY",
            "error": "The scanning service is temporarily busy right now. Please tap Retry Scan in a few seconds.",
        }),
    )
    busy = client.post("/api/upload-document", files={"file": ("rx.png", io.BytesIO(png_bytes), "image/png")})
    assert busy.status_code == 503
    assert "temporarily busy" in busy.json()["detail"].lower()

    monkeypatch.setattr(
        DocumentParser,
        "parse_image_structured",
        classmethod(lambda cls, *a, **kw: {
            "success": True,
            "text": "PATIENT: Arjun\nDIAGNOSIS: Cold, Bodyache\nRx: Tab Coldact Plus 1 TDS\nTab Fevastin Plus 1 TDS",
            "file_type": "IMAGE_GEMINI_VISION",
            "engine": "Google Gemini (gemini-3.5-flash-lite) Multimodal Vision",
            "model_used": "gemini-3.5-flash-lite",
            "structured_data": {
                "is_medical_document": True,
                "patient_name": "Arjun",
                "diagnosis_summary": "Cold, Bodyache",
                "primary_physician": "Dr. Manisha Agarwal",
                "medications": [
                    {"name": "Tab Coldact Plus", "dosage": "1 tablet", "frequency": "Three times daily (TDS)"},
                    {"name": "Tab Fevastin Plus", "dosage": "1 tablet", "frequency": "Three times daily (TDS)"},
                ],
            },
        }),
    )
    ok = client.post("/api/upload-document", files={"file": ("rx.png", io.BytesIO(png_bytes), "image/png")})
    assert ok.status_code == 200
    plan = ok.json()["care_plan"]
    assert plan["patient_name"] == "Arjun"
    assert len(plan["medications"]) == 2
    assert all(m["drug_info_source"] == "CareBridge Reference" for m in plan["medications"])
