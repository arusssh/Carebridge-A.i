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
