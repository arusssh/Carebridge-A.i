import json
import os
import re
import urllib.parse
import urllib.request
from typing import Dict, Any, Optional, Set, Tuple

from ..models.care_plan import CarePlan, MedicationItem, ValidationStatus

# In-memory cache so repeated lookups for the same drug stay instant
_OPENFDA_CACHE: Dict[str, Dict[str, Optional[str]]] = {}

# Verified plain-language illness map (used ONLY as an honest offline/fallback reference
# when OpenFDA does not return a label, e.g. Indian brand names like Coldact/Fevastin).
_REFERENCE_DRUG_INFO: Dict[str, Tuple[str, Optional[str]]] = {
    "coldact": ("Common cold, nasal congestion, sneezing, runny nose, and mild bodyache", "May cause drowsiness; avoid duplicate paracetamol medicines."),
    "fevastin": ("Fever, headache, cold symptoms, and bodyache", "Do not exceed recommended daily paracetamol limit (4,000 mg/day for adults)."),
    "paracetamol": ("Fever reduction and mild-to-moderate pain (headache, bodyache)", "Overdose can cause severe liver damage; check total daily paracetamol from all medicines."),
    "acetaminophen": ("Fever reduction and mild-to-moderate pain relief", "Overdose can cause severe liver damage; do not exceed 3,000–4,000 mg/24 hours unless directed."),
    "dolo": ("Fever and mild-to-moderate pain (paracetamol)", "Avoid combining with other paracetamol-containing cold or pain medicines."),
    "crocin": ("Fever and headache relief (paracetamol)", "Do not exceed the recommended 24-hour paracetamol ceiling."),
    "calpol": ("Fever and pain relief (paracetamol)", "Check strength carefully before dosing, especially for children."),
    "ibuprofen": ("Pain, inflammation, swelling, and fever", "Take with food; avoid if history of stomach ulcers, kidney disease, or blood thinners."),
    "combiflam": ("Fever, dental/body pain, and inflammation (ibuprofen + paracetamol)", "Take after food; avoid combining with other NSAIDs or paracetamol."),
    "augmentin": ("Bacterial infections (respiratory, sinus, ear, skin, or urinary tract)", "Complete the full prescribed course; seek care for rash or allergic swelling."),
    "amoxicillin": ("Bacterial infections (throat, chest, ear, dental, or urinary tract)", "Check for penicillin allergy; finish the full course as directed."),
    "azithromycin": ("Bacterial respiratory, throat, ear, or soft-tissue infections", "Take as scheduled; report severe diarrhea or irregular heartbeat."),
    "cefixime": ("Bacterial respiratory, throat, ear, or urinary tract infections", "Complete the full prescribed course even if symptoms improve early."),
    "ciprofloxacin": ("Bacterial infections (urinary, gastrointestinal, or certain respiratory)", "Avoid dairy/antacids near dosing; report tendon pain immediately."),
    "pantoprazole": ("Acid reflux (GERD), acidity, heartburn, and stomach protection", "Usually taken before breakfast on an empty stomach."),
    "pantocid": ("Acid reflux, acidity, heartburn, and stomach protection", "Usually taken 30–60 minutes before food."),
    "omeprazole": ("Acid reflux, heartburn, gastritis, and stomach ulcer protection", "Swallow whole before a meal; discuss long-term use with your doctor."),
    "pan-d": ("Acidity, reflux, nausea, and bloating", "Usually taken before meals as directed."),
    "cetirizine": ("Allergies, sneezing, runny nose, itchy eyes, and hives", "May cause mild drowsiness in some people."),
    "levocetirizine": ("Allergic rhinitis, sneezing, itching, and hives", "May cause mild drowsiness; avoid alcohol."),
    "montair": ("Allergic rhinitis and asthma symptom control", "Usually taken once daily in the evening."),
    "grilinctus": ("Dry cough and throat irritation", "May cause drowsiness; measure dose accurately."),
    "ascoril": ("Wet/productive cough and chest congestion", "Consult a doctor if cough lasts over a week or fever worsens."),
    "metformin": ("Type 2 diabetes (lowers high blood sugar)", "Take with meals; confirm with doctor during kidney problems or dehydration."),
    "insulin": ("Diabetes mellitus (controls high blood sugar)", "Monitor blood glucose closely to prevent low blood sugar (hypoglycemia)."),
    "telmisartan": ("High blood pressure (hypertension) and heart protection", "Monitor blood pressure; avoid potassium supplements unless directed."),
    "amlodipine": ("High blood pressure (hypertension) and chest pain (angina)", "Rise slowly to avoid dizziness; report significant ankle swelling."),
    "lisinopril": ("High blood pressure (hypertension) and kidney/heart protection", "Report persistent dry cough, dizziness, or swelling of lips/face."),
    "metoprolol": ("High blood pressure, fast heart rate, and post-heart-surgery protection", "Do not stop suddenly without consulting your doctor."),
    "aspirin": ("Heart attack/stroke prevention (blood thinner) or mild pain/fever", "Increases bleeding risk; check with doctor before combining with painkillers."),
    "atorvastatin": ("High cholesterol and cardiovascular risk reduction", "Report unexplained muscle pain, tenderness, or weakness."),
    "furosemide": ("Fluid retention (edema), heart failure, and high blood pressure", "Increases urination; monitor weight and report severe dizziness or cramps."),
    "enoxaparin": ("Prevention or treatment of blood clots (DVT / pulmonary embolism)", "Watch for unusual bleeding, bruising, or swelling."),
    "albuterol": ("Asthma / breathing difficulty (quick-relief rescue inhaler)", "Seek urgent care if shortness of breath does not improve after rescue puffs."),
    "prednisolone": ("Inflammation, severe asthma flare, or allergic reactions", "Take with food; do not stop abruptly after prolonged courses."),
    "oxycodone": ("Severe acute or post-surgical pain", "Causes drowsiness and slows breathing; do not drive or combine with alcohol."),
    "celecoxib": ("Joint pain, arthritis, and post-surgical inflammation", "Take with food; increases stomach/heart/kidney risk in some patients."),
    "docusate": ("Constipation relief (stool softener, often with pain medicines)", "Drink adequate water while taking."),
    "shelcal": ("Calcium and vitamin D supplementation (bone health)", "Space apart from certain antibiotics or thyroid medicines."),
    "becosules": ("Vitamin B-complex and C supplementation (nutritional support)", "Generally taken once daily after a meal."),
}

# Coarse therapeutic families for conservative mismatch cross-checking
_FAMILY_KEYWORDS: Dict[str, Tuple[str, ...]] = {
    "respiratory_fever": (
        "cold", "cough", "fever", "pyrexia", "flu", "viral", "uri", "sore throat",
        "nasal", "congestion", "sneezing", "runny nose", "bodyache", "headache",
        "allergy", "allergic", "rhinitis", "asthma", "wheezing", "bronchitis", "sinus",
    ),
    "infection": (
        "infection", "bacterial", "antibiotic", "pneumonia", "uti", "urinary",
        "throat", "sinusitis", "otitis", "cellulitis", "abscess", "fever", "bronchitis",
    ),
    "cardio_bp": (
        "blood pressure", "hypertension", "cardiac", "heart", "bypass", "cabg",
        "cholesterol", "lipid", "angina", "stroke", "clot", "dvt", "anticoagulant",
        "blood thinner", "edema", "fluid retention", "coronary", "arrhythmia",
    ),
    "diabetes": (
        "diabetes", "diabetic", "blood sugar", "glucose", "glycemic", "insulin",
        "hyperglycemia", "hypoglycemia",
    ),
    "pain_ortho": (
        "pain", "bodyache", "headache", "surgery", "surgical", "post-op", "knee",
        "joint", "arthroplasty", "fracture", "sprain", "swelling", "inflammation",
        "arthritis", "trauma", "concussion", "fall", "tooth", "dental",
    ),
    "gastric": (
        "acidity", "acid reflux", "reflux", "gerd", "heartburn", "ulcer",
        "gastritis", "nausea", "vomiting", "stomach", "bloating", "diarrhea",
        "constipation", "dyspepsia",
    ),
    "neuro_psych": (
        "seizure", "epilepsy", "depression", "anxiety", "bipolar", "schizophrenia",
        "psychosis", "insomnia", "migraine",
    ),
    "thyroid": ("thyroid", "hypothyroid", "hyperthyroid"),
}

# Families that are commonly supportive/co-prescribed and should NOT trigger noisy mismatch flags
_SUPPORTIVE_FAMILIES = {"gastric", "pain_ortho"}


def _clean_drug_query(name: str) -> str:
    cleaned = re.sub(r"^(?:tab\.?|tablet|cap\.?|capsule|syrup|syp\.?|inj\.?|injection|oint\.?|drops?|dr\.?)\s+", "", name.strip(), flags=re.IGNORECASE)
    cleaned = re.sub(r"\([^)]*\)", "", cleaned)
    cleaned = re.sub(r"\b\d+(?:\.\d+)?\s*(?:mg|mcg|ml|g|iu|units|puffs?)\b", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"[^A-Za-z\s\-]", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def _trim_clinical_text(raw: str, max_len: int = 210) -> str:
    text = re.sub(r"\s+", " ", raw or "").strip()
    text = re.sub(r"^(?:\d+(?:\.\d+)?\s*)?(?:INDICATIONS AND USAGE|USES|PURPOSE|WARNINGS?|DO NOT USE)[:\-\s]*", "", text, flags=re.IGNORECASE).strip()
    if len(text) <= max_len:
        return text
    # Cut cleanly at sentence boundary when possible
    sentences = re.split(r"(?<=[.!?])\s+", text)
    picked = ""
    for s in sentences:
        if len(picked) + len(s) + 1 <= max_len:
            picked = f"{picked} {s}".strip()
        else:
            break
    if len(picked) >= 40:
        return picked
    return text[:max_len].rsplit(" ", 1)[0].rstrip(",;:") + "..."


def _detect_families(text: str) -> Set[str]:
    low = (text or "").lower()
    hits: Set[str] = set()
    for fam, keywords in _FAMILY_KEYWORDS.items():
        if any(re.search(rf"\b{re.escape(k)}\b", low) for k in keywords):
            hits.add(fam)
    return hits


def _lookup_openfda(query: str) -> Optional[Dict[str, Optional[str]]]:
    if not query or len(query) < 3:
        return None
    cache_key = query.lower()
    if cache_key in _OPENFDA_CACHE:
        return _OPENFDA_CACHE[cache_key] or None

    # Skip network calls inside automated pytest runs unless explicitly mocked
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return None

    encoded = urllib.parse.quote(f'"{query}"')
    url = f"https://api.fda.gov/drug/label.json?search=openfda.generic_name:{encoded}+openfda.brand_name:{encoded}&limit=1"
    req = urllib.request.Request(url, headers={"User-Agent": "CareBridgeAI/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=3.0) as resp:
            payload = json.loads(resp.read().decode("utf-8", errors="ignore"))
        results = payload.get("results") or []
        if not results:
            _OPENFDA_CACHE[cache_key] = {}
            return None

        label = results[0]
        ind_list = label.get("indications_and_usage") or label.get("purpose") or []
        warn_list = label.get("do_not_use") or label.get("warnings") or label.get("boxed_warning") or []
        treats = _trim_clinical_text(ind_list[0]) if ind_list else None
        warning = _trim_clinical_text(warn_list[0], max_len=175) if warn_list else None

        if not treats:
            _OPENFDA_CACHE[cache_key] = {}
            return None

        info = {
            "treats_illness": treats,
            "key_warning": warning,
            "source": "OpenFDA Drug Label",
        }
        _OPENFDA_CACHE[cache_key] = info
        return info
    except Exception:
        _OPENFDA_CACHE[cache_key] = {}
        return None


def lookup_drug_info(name: str) -> Dict[str, Optional[str]]:
    """
    Returns grounded plain-language illness use & warning for a medication name.
    Uses curated plain-English descriptions first for common clinic drugs (avoids
    jargon-heavy combo brand labels like ZITUVIMET for plain Metformin), and falls
    back to live OpenFDA Drug Label lookup for any other medication.
    """
    clean = _clean_drug_query(name)
    low = clean.lower()

    # 1. Exact keyword match in curated plain-English reference table
    for key, (treats, warn) in _REFERENCE_DRUG_INFO.items():
        if re.search(rf"\b{re.escape(key)}\b", low):
            return {
                "treats_illness": treats,
                "key_warning": warn,
                "source": "CareBridge Reference",
            }

    # 2. Live OpenFDA label lookup for medications outside the reference table
    fda = _lookup_openfda(clean)
    if fda:
        return fda

    return {
        "treats_illness": None,
        "key_warning": None,
        "source": None,
    }


def check_diagnosis_mismatch(diagnosis: str, treats_illness: Optional[str], med_name: str) -> Optional[str]:
    """
    Flags clear, major condition mismatches so patients can spot wrong-drug OCR errors immediately.
    Conservative by design: avoids noisy false alarms on supportive meds (e.g., antacids, pain relief).
    """
    if not diagnosis or not treats_illness:
        return None

    diag_fams = _detect_families(diagnosis)
    drug_fams = _detect_families(treats_illness)

    if not diag_fams or not drug_fams:
        return None
    if diag_fams & drug_fams:
        return None
    if drug_fams <= _SUPPORTIVE_FAMILIES:
        return None
    # Cold/fever prescriptions routinely include antibiotics for bacterial secondary infection
    if ("infection" in drug_fams and "respiratory_fever" in diag_fams) or (
        "respiratory_fever" in drug_fams and "infection" in diag_fams
    ):
        return None

    return (
        f"Possible mismatch: the document lists '{diagnosis.strip().rstrip('.')}', "
        f"but {med_name} is typically used for {treats_illness.lower().rstrip('.')}. "
        "Confirm against the original prescription or ask your pharmacist before taking."
    )


def enrich_care_plan_medications(
    care_plan: CarePlan,
    ocr_source: Optional[str] = None,
    ocr_confidence: Optional[float] = None,
) -> CarePlan:
    """Attaches verified illness info, source, pharmacist-check flags, and mismatch warnings."""
    is_photo_draft = ocr_source == "browser_ocr_photo" or (
        ocr_confidence is not None and ocr_confidence < 80
    )

    for med in care_plan.medications:
        info = lookup_drug_info(med.name)
        med.treats_illness = info["treats_illness"]
        med.drug_info_source = info["source"]
        med.key_warning = info["key_warning"]

        if med.treats_illness and (not med.purpose or med.purpose == "Therapeutic prescription"):
            med.purpose = med.treats_illness

        mismatch = check_diagnosis_mismatch(
            care_plan.diagnosis_summary,
            med.treats_illness,
            med.name,
        )
        med.diagnosis_mismatch_warning = mismatch

        low_conf = med.confidence_score < 0.85 or is_photo_draft
        unverified_drug = med.drug_info_source is None
        med.needs_pharmacist_verification = bool(mismatch or low_conf or unverified_drug)

        if mismatch:
            med.validation_status = ValidationStatus.FLAGGED_AMBIGUOUS
            med.clarification_note = mismatch
        elif med.needs_pharmacist_verification and med.validation_status == ValidationStatus.AI_GENERATED:
            med.validation_status = ValidationStatus.FLAGGED_AMBIGUOUS
            if not med.clarification_note:
                if unverified_drug:
                    med.clarification_note = (
                        f"'{med.name}' was not found in our medicine reference. "
                        "Confirm the exact medicine name, illness use, and dose with your pharmacist."
                    )
                else:
                    med.clarification_note = (
                        f"Draft reading from photo — verify '{med.name}' ({med.dosage}) "
                        "against your original prescription slip or medicine strip."
                    )

    return care_plan
