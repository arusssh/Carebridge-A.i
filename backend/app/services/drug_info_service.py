import json
import os
import re
import urllib.parse
import urllib.request
from typing import Dict, Any, Optional, Set, Tuple

from ..models.care_plan import CarePlan, MedicationItem, ValidationStatus

# In-memory cache so repeated lookups for the same drug stay instant
_OPENFDA_CACHE: Dict[str, Dict[str, Optional[str]]] = {}

# Verified plain-language illness map covering both Indian outpatient/specialty brands
# and international generic names (used cleanly before OpenFDA to avoid combo-label jargon).
_REFERENCE_DRUG_INFO: Dict[str, Tuple[str, Optional[str]]] = {
    # Fever, cold, pain & inflammation
    "coldact": ("Common cold, nasal congestion, sneezing, runny nose, and mild bodyache", "May cause drowsiness; avoid duplicate paracetamol medicines."),
    "fevastin": ("Fever, headache, cold symptoms, and bodyache", "Do not exceed recommended daily paracetamol limit (4,000 mg/day for adults)."),
    "sinarest": ("Common cold, nasal blockage, headache, and fever", "May cause drowsiness; avoid other paracetamol/cold combinations."),
    "wikoryl": ("Common cold, sneezing, nasal congestion, and fever", "May cause drowsiness; check total daily paracetamol intake."),
    "paracetamol": ("Fever reduction and mild-to-moderate pain (headache, bodyache)", "Overdose can cause severe liver damage; check total daily paracetamol from all medicines."),
    "acetaminophen": ("Fever reduction and mild-to-moderate pain relief", "Overdose can cause severe liver damage; do not exceed 3,000–4,000 mg/24 hours unless directed."),
    "dolo": ("Fever and mild-to-moderate pain (paracetamol)", "Avoid combining with other paracetamol-containing cold or pain medicines."),
    "crocin": ("Fever and headache relief (paracetamol)", "Do not exceed the recommended 24-hour paracetamol ceiling."),
    "calpol": ("Fever and pain relief (paracetamol)", "Check strength carefully before dosing, especially for children."),
    "ibuprofen": ("Pain, inflammation, swelling, and fever", "Take with food; avoid if history of stomach ulcers, kidney disease, or blood thinners."),
    "combiflam": ("Fever, dental/body pain, and inflammation (ibuprofen + paracetamol)", "Take after food; avoid combining with other NSAIDs or paracetamol."),
    "meftal": ("Spasmodic abdominal pain, menstrual cramps, or fever (mefenamic acid)", "Take after food; avoid prolonged use without medical advice."),
    "diclofenac": ("Joint/muscle pain, swelling, and acute inflammation", "Take after food; caution in stomach ulcers, kidney, or heart disease."),
    "voveran": ("Joint/muscle pain, swelling, and inflammation (diclofenac)", "Take after food; avoid long-term self-medication."),
    "dynapar": ("Pain and inflammation (diclofenac)", "Take after food; caution with kidney or ulcer history."),
    "aceclofenac": ("Joint pain, arthritis, spine pain, and inflammation", "Take after food; caution in stomach or kidney conditions."),
    "zerodol": ("Joint, spine, and muscle pain/inflammation (aceclofenac)", "Take after food; avoid combining with other NSAID painkillers."),
    "hifenac": ("Joint, back, and muscle pain/inflammation (aceclofenac)", "Take after food; caution in stomach/kidney history."),
    "etoricoxib": ("Arthritis, ankylosing spondylitis, spine/joint pain, and swelling", "Take as directed; caution in high blood pressure, heart, or kidney conditions."),
    "nucoxia": ("Arthritis, ankylosing spondylitis, and joint pain (etoricoxib)", "Monitor blood pressure; avoid combining with other NSAIDs."),
    "etoshine": ("Joint pain, ankylosing spondylitis, and inflammation (etoricoxib)", "Caution in heart, blood pressure, or kidney disease."),
    "etoxib": ("Joint/spine pain and ankylosing spondylitis (etoricoxib)", "Take lowest effective dose; monitor blood pressure."),
    "naproxen": ("Arthritis, ankylosing spondylitis, joint pain, and inflammation", "Take with food or milk to protect the stomach."),
    "naprosyn": ("Joint pain, arthritis, and spine inflammation (naproxen)", "Take with food; avoid combining with other NSAIDs."),
    "celecoxib": ("Joint pain, arthritis, and post-surgical inflammation", "Take with food; increases stomach/heart/kidney risk in some patients."),
    "tramadol": ("Moderate-to-severe pain", "Causes drowsiness/dizziness; avoid alcohol or driving."),
    "ultracet": ("Moderate-to-severe pain (tramadol + paracetamol)", "Avoid extra paracetamol and alcohol; may cause drowsiness."),
    "oxycodone": ("Severe acute or post-surgical pain", "Causes drowsiness and slows breathing; do not drive or combine with alcohol."),
    "thiocolchicoside": ("Muscle spasm and back/neck stiffness", "May cause drowsiness; typically prescribed for short courses."),
    "myoril": ("Muscle spasm and back/neck stiffness (thiocolchicoside)", "May cause drowsiness; follow prescribed duration."),
    "baclofen": ("Muscle stiffness and spasms (neurological or spine conditions)", "Do not stop abruptly without consulting your doctor."),
    "tolperisone": ("Painful muscle spasms and stiffness", "Take after meals as advised."),

    # Rheumatology, autoimmune, steroids & nerve pain (spine / spondylitis / neuro)
    "prednisone": ("Inflammatory, autoimmune, severe allergy, or joint/spine flares (corticosteroid)", "Take with food; do NOT stop abruptly after multi-day use without doctor guidance."),
    "prednisolone": ("Inflammation, autoimmune/spine flares, severe asthma, or allergy (corticosteroid)", "Take with food; do not stop abruptly after prolonged courses."),
    "wysolone": ("Inflammation, autoimmune flares, or severe allergy (prednisolone)", "Take with food in the morning if advised; taper only under doctor supervision."),
    "omnacortil": ("Inflammation, allergy, or autoimmune flare (prednisolone)", "Take with food; do not stop suddenly after extended use."),
    "methylprednisolone": ("Acute inflammatory or autoimmune flare (corticosteroid)", "Take with food; follow exact tapering schedule."),
    "medrol": ("Inflammatory or autoimmune flares (methylprednisolone)", "Take with food; do not stop abruptly."),
    "predmet": ("Inflammatory or autoimmune flares (methylprednisolone)", "Take with food; follow exact prescribed course."),
    "sulfasalazine": ("Ankylosing spondylitis, rheumatoid arthritis, or ulcerative colitis", "Drink plenty of fluids; regular blood tests are often advised."),
    "saaz": ("Ankylosing spondylitis, rheumatoid arthritis, or colitis (sulfasalazine)", "Check for sulfa allergy; report rash, fever, or sore throat."),
    "methotrexate": ("Autoimmune arthritis, ankylosing spondylitis, or psoriasis (DMARD)", "IMPORTANT: Usually taken ONCE WEEKLY, never daily — verify exact schedule with your doctor/pharmacist!"),
    "folitrax": ("Autoimmune arthritis or psoriasis (methotrexate)", "IMPORTANT: Typically ONCE WEEKLY only — confirm exact day of week and folic acid pairing."),
    "pregabalin": ("Nerve pain, spine-related shooting pain, or fibromyalgia", "Causes drowsiness or dizziness; do not stop suddenly."),
    "pregabid": ("Nerve pain and spine-related tingling/pain (pregabalin)", "May cause drowsiness; avoid driving until you know how it affects you."),
    "maxgalin": ("Nerve pain and neuropathic discomfort (pregabalin)", "May cause dizziness/drowsiness; avoid alcohol."),
    "pregeb": ("Nerve pain and spinal nerve irritation (pregabalin)", "May cause drowsiness; do not stop suddenly."),
    "lyrica": ("Nerve pain, fibromyalgia, or seizures (pregabalin)", "May cause drowsiness or dizziness; do not stop abruptly."),
    "gabapentin": ("Nerve pain and spinal/neuropathic pain", "Causes drowsiness/dizziness; taper off only with doctor guidance."),
    "gabantin": ("Nerve pain and neuropathic symptoms (gabapentin)", "May cause drowsiness or mild swelling."),
    "amitriptyline": ("Nerve pain, migraine prevention, or depression (often low-dose at night)", "Causes drowsiness; usually taken at bedtime."),
    "nortriptyline": ("Nerve pain or mood conditions", "May cause drowsiness or dry mouth."),

    # Supplements & bone health (common in Indian neuro/ortho prescriptions)
    "shelcal": ("Calcium and vitamin D3 supplement for bone and joint strength", "Space at least 2 hours apart from certain antibiotics or thyroid medicines."),
    "calcium": ("Calcium supplement for bone strength and deficiency", "Best absorbed with food; space apart from iron or thyroid tablets."),
    "cholecalciferol": ("Vitamin D3 supplement for bone, muscle, and immune health", "Follow exact weekly/daily strength prescribed."),
    "d-rise": ("Vitamin D3 supplement (cholecalciferol)", "Confirm whether weekly or daily dosing was prescribed."),
    "uprise": ("Vitamin D3 supplement (cholecalciferol)", "Confirm weekly vs daily dose to avoid vitamin D excess."),
    "calcirol": ("Vitamin D3 supplement (cholecalciferol)", "Usually taken as a weekly sachet/capsule when correcting deficiency."),
    "mecobalamin": ("Vitamin B12 supplement for nerve health and tingling/numbness", "Generally well tolerated; follow prescribed duration."),
    "methycobal": ("Vitamin B12 (mecobalamin) for nerve health", "Generally well tolerated."),
    "neurobion": ("Vitamin B-complex supplement for nerve and nutritional support", "Generally taken once daily after food."),
    "becosules": ("Vitamin B-complex and C supplementation (nutritional support)", "Generally taken once daily after a meal."),
    "folic acid": ("Folate supplement (often paired with methotrexate or anemia care)", "Confirm exact days per week if paired with methotrexate."),

    # Antibiotics
    "augmentin": ("Bacterial infections (respiratory, sinus, ear, skin, or urinary tract)", "Complete the full prescribed course; seek care for rash or allergic swelling."),
    "moxikind": ("Bacterial infections (amoxicillin + clavulanate)", "Check for penicillin allergy; finish the full course."),
    "amoxicillin": ("Bacterial infections (throat, chest, ear, dental, or urinary tract)", "Check for penicillin allergy; finish the full course as directed."),
    "azithromycin": ("Bacterial respiratory, throat, ear, or soft-tissue infections", "Take as scheduled; report severe diarrhea or irregular heartbeat."),
    "azee": ("Bacterial respiratory, throat, or skin infections (azithromycin)", "Take as directed; complete the prescribed course."),
    "azithral": ("Bacterial infections (azithromycin)", "Complete the full prescribed course."),
    "cefixime": ("Bacterial respiratory, throat, ear, or urinary tract infections", "Complete the full prescribed course even if symptoms improve early."),
    "taxim-o": ("Bacterial infections (cefixime)", "Complete the prescribed course."),
    "zifi": ("Bacterial infections (cefixime)", "Complete the prescribed course."),
    "cefuroxime": ("Bacterial respiratory, sinus, ear, or urinary infections", "Usually taken after food for better absorption."),
    "ceftum": ("Bacterial infections (cefuroxime)", "Take after meals; finish the prescribed course."),
    "ofloxacin": ("Bacterial urinary, gut, or respiratory infections", "Avoid dairy/antacids near dosing; report tendon pain."),
    "ciprofloxacin": ("Bacterial infections (urinary, gastrointestinal, or certain respiratory)", "Avoid dairy/antacids near dosing; report tendon pain immediately."),
    "ciplox": ("Bacterial infections (ciprofloxacin)", "Avoid dairy/antacids near dosing."),
    "metronidazole": ("Certain bacterial or parasitic gut/dental infections", "Avoid alcohol during treatment and for 48 hours after."),
    "flagyl": ("Bacterial/parasitic gut or dental infections (metronidazole)", "Strictly avoid alcohol while taking."),
    "doxycycline": ("Bacterial skin, respiratory, or certain vector-borne infections", "Take with plenty of water and stay upright for 30 minutes."),

    # Gastric / Acid protection / Anti-nausea
    "pantoprazole": ("Acid reflux (GERD), acidity, heartburn, and stomach protection", "Usually taken before breakfast on an empty stomach."),
    "pantocid": ("Acid reflux, acidity, heartburn, and stomach protection", "Usually taken 30–60 minutes before food."),
    "pan 40": ("Acid reflux, acidity, and stomach protection (pantoprazole)", "Usually taken before breakfast."),
    "pan-d": ("Acidity, reflux, nausea, and bloating", "Usually taken before meals as directed."),
    "pan-l": ("Acidity, reflux, and indigestion (pantoprazole + levosulpiride)", "Usually taken before breakfast."),
    "rabeprazole": ("Acid reflux, ulcers, and stomach protection", "Usually taken before meals."),
    "razo": ("Acid reflux and stomach protection (rabeprazole)", "Take before breakfast unless directed otherwise."),
    "rabekind": ("Acid reflux and acidity (rabeprazole)", "Usually taken before meals."),
    "esomeprazole": ("Acid reflux, heartburn, and stomach protection", "Usually taken before a meal."),
    "nexpro": ("Acid reflux and stomach protection (esomeprazole)", "Usually taken before meals."),
    "sompraz": ("Acid reflux and acidity (esomeprazole)", "Usually taken before meals."),
    "omeprazole": ("Acid reflux, heartburn, gastritis, and stomach ulcer protection", "Swallow whole before a meal; discuss long-term use with your doctor."),
    "omez": ("Acid reflux and stomach protection (omeprazole)", "Usually taken before meals."),
    "sucralfate": ("Stomach ulcers and mucosal lining protection (syrup/tablet)", "Usually taken on an empty stomach before meals."),
    "sucrafil": ("Stomach ulcer/gastritis protection (sucralfate)", "Shake well if syrup; usually taken before meals."),
    "domperidone": ("Nausea, vomiting, and fullness/bloating", "Usually taken 15–30 minutes before food."),
    "ondansetron": ("Nausea and vomiting control", "Seek care if unable to keep fluids down."),
    "emeset": ("Nausea and vomiting (ondansetron)", "Take as directed."),
    "cremaffin": ("Constipation relief (laxative syrup)", "Drink plenty of water; avoid long-term daily use without advice."),

    # Allergy & Respiratory
    "cetirizine": ("Allergies, sneezing, runny nose, itchy eyes, and hives", "May cause mild drowsiness in some people."),
    "okacet": ("Allergies, sneezing, and cold symptoms (cetirizine)", "May cause mild drowsiness."),
    "cetzine": ("Allergies and sneezing (cetirizine)", "May cause mild drowsiness."),
    "levocetirizine": ("Allergic rhinitis, sneezing, itching, and hives", "May cause mild drowsiness; avoid alcohol."),
    "levocet": ("Allergic rhinitis and sneezing (levocetirizine)", "May cause mild drowsiness."),
    "montair": ("Allergic rhinitis and asthma symptom control", "Usually taken once daily in the evening."),
    "montek": ("Allergies and asthma control (montelukast)", "Usually taken in the evening."),
    "fexofenadine": ("Allergies and hives (non-drowsy antihistamine)", "Avoid taking with fruit juices like orange or apple juice."),
    "allegra": ("Allergies and hives (fexofenadine)", "Take with water, not fruit juice."),
    "grilinctus": ("Dry cough and throat irritation", "May cause drowsiness; measure dose accurately."),
    "ascoril": ("Wet/productive cough and chest congestion", "Consult a doctor if cough lasts over a week or fever worsens."),
    "benadryl": ("Cough, throat irritation, or allergy relief", "May cause significant drowsiness."),
    "ambrodil": ("Wet cough and thick mucus clearance (ambroxol)", "Drink extra fluids while taking."),
    "albuterol": ("Asthma / breathing difficulty (quick-relief rescue inhaler)", "Seek urgent care if shortness of breath does not improve after rescue puffs."),
    "salbutamol": ("Asthma / wheezing (quick-relief inhaler or nebulizer)", "Seek urgent care if breathing does not improve."),
    "asthalin": ("Asthma / wheezing relief (salbutamol)", "Carry as rescue inhaler; check spacer technique."),
    "budecort": ("Asthma / airway inflammation control (preventer inhaler)", "Rinse mouth after each use to prevent throat thrush."),
    "foracort": ("Asthma / COPD maintenance control (inhaled steroid + bronchodilator)", "Rinse mouth after use; not a sudden-attack rescue inhaler."),

    # Diabetes, Blood Pressure, Heart & Thyroid
    "metformin": ("Type 2 diabetes (lowers high blood sugar)", "Take with meals; confirm with doctor during kidney problems or dehydration."),
    "glycomet": ("Type 2 diabetes (metformin)", "Take with meals; monitor blood sugar."),
    "glimepiride": ("Type 2 diabetes (lowers blood sugar)", "Take with breakfast/meal; watch for low blood sugar (shakiness, sweating)."),
    "amaryl": ("Type 2 diabetes (glimepiride)", "Watch for low blood sugar if skipping meals."),
    "sitagliptin": ("Type 2 diabetes (blood sugar control)", "Take as prescribed; monitor glucose."),
    "dapagliflozin": ("Type 2 diabetes, heart failure, or kidney protection", "Stay well hydrated; report genital/urinary infection symptoms."),
    "empagliflozin": ("Type 2 diabetes, heart failure, or kidney protection", "Stay hydrated; watch for dizziness or urinary symptoms."),
    "insulin": ("Diabetes mellitus (controls high blood sugar)", "Monitor blood glucose closely to prevent low blood sugar (hypoglycemia)."),
    "telmisartan": ("High blood pressure (hypertension) and heart protection", "Monitor blood pressure; avoid potassium supplements unless directed."),
    "telma": ("High blood pressure (telmisartan)", "Monitor blood pressure regularly."),
    "amlodipine": ("High blood pressure (hypertension) and chest pain (angina)", "Rise slowly to avoid dizziness; report significant ankle swelling."),
    "amlong": ("High blood pressure (amlodipine)", "Report persistent ankle swelling."),
    "losartan": ("High blood pressure and kidney/heart protection", "Avoid excess potassium salt substitutes unless advised."),
    "lisinopril": ("High blood pressure (hypertension) and kidney/heart protection", "Report persistent dry cough, dizziness, or swelling of lips/face."),
    "ramipril": ("High blood pressure and heart protection", "Report persistent dry cough or lip/face swelling."),
    "metoprolol": ("High blood pressure, fast heart rate, and post-heart-surgery protection", "Do not stop suddenly without consulting your doctor."),
    "bisoprolol": ("High blood pressure and heart rhythm/failure support", "Do not stop abruptly."),
    "aspirin": ("Heart attack/stroke prevention (blood thinner) or mild pain/fever", "Increases bleeding risk; check with doctor before combining with painkillers."),
    "ecosprin": ("Heart attack/stroke prevention (low-dose aspirin)", "Do not stop without cardiologist/doctor approval; watch for bleeding."),
    "clopidogrel": ("Blood clot/stent/stroke prevention (antiplatelet)", "Increases bleeding risk; inform dentists/surgeons before procedures."),
    "atorvastatin": ("High cholesterol and cardiovascular risk reduction", "Report unexplained muscle pain, tenderness, or weakness."),
    "rosuvastatin": ("High cholesterol and heart risk reduction", "Report unexplained muscle pain or weakness."),
    "furosemide": ("Fluid retention (edema), heart failure, and high blood pressure", "Increases urination; monitor weight and report severe dizziness or cramps."),
    "lasix": ("Fluid retention (edema) and blood pressure (furosemide)", "Monitor weight and electrolytes as advised."),
    "enoxaparin": ("Prevention or treatment of blood clots (DVT / pulmonary embolism)", "Watch for unusual bleeding, bruising, or swelling."),
    "thyronorm": ("Hypothyroidism / underactive thyroid (levothyroxine)", "Take on an empty stomach 30–60 min before breakfast; space from calcium/iron."),
    "levothyroxine": ("Hypothyroidism / thyroid hormone replacement", "Take on an empty stomach; keep brand consistent."),
    "eltroxin": ("Hypothyroidism (levothyroxine)", "Take on an empty stomach before morning tea/food."),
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
        "arthritis", "spondylitis", "ankylosing", "spine", "spinal", "back", "neck",
        "nerve", "neuropathic", "sciatica", "muscle spasm", "autoimmune", "hla",
        "opioid", "trauma", "concussion", "fall", "tooth", "dental",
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


_NON_DRUG_QUERY_WORDS = {
    "patient", "name", "age", "sex", "gender", "date", "dob", "physician", "doctor",
    "diagnosis", "diagnoses", "findings", "clinical", "transcription", "prescription",
    "referral", "specialist", "notes", "unrecognized", "hospital", "clinic", "address",
    "phone", "reg", "unclear", "hla", "spondylitis", "ankylosing", "medication",
}


def _clean_drug_query(name: str) -> str:
    cleaned = re.sub(r"[*#`\[\]]+", " ", name.strip())
    cleaned = re.sub(r"\bunclear\b", " ", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"^(?:[tc]\.?|tab\.?|tablet|cap\.?|capsule|syrup|syp\.?|inj\.?|injection|oint\.?|drops?|dr\.?)\s+", "", cleaned.strip(), flags=re.IGNORECASE)
    cleaned = re.sub(r"\([^)]*\)", "", cleaned)
    cleaned = re.sub(r"\b\d+(?:\.\d+)?\s*(?:mg|mcg|ml|g|iu|units|puffs?)\b", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"[^A-Za-z\s\-]", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def _is_plausible_drug_query(clean: str) -> bool:
    if not clean or len(clean) < 3:
        return False
    tokens = {t.lower() for t in clean.split() if len(t) >= 2}
    if not tokens or (tokens and tokens <= _NON_DRUG_QUERY_WORDS):
        return False
    if any(t in _NON_DRUG_QUERY_WORDS for t in tokens) and len(tokens) <= 3:
        return False
    return True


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

        # Reject unverified homeopathic products returned for noisy strings like "DATE"
        combined_low = f"{treats} {warning or ''}".lower()
        if "homeopathic practice" in combined_low or "not fda evaluated" in combined_low:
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

    if not _is_plausible_drug_query(clean):
        return {
            "treats_illness": None,
            "key_warning": None,
            "source": None,
        }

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


def _resolve_indian_brands_with_gemini(
    meds: list,
    diagnosis: str,
    api_key: Optional[str] = None,
) -> Dict[str, Dict[str, Any]]:
    """
    For unrecognized Indian brand names or slightly misread cursive drug names not found
    in our reference table or OpenFDA, asks Gemini to identify the likely generic salt in
    context of the diagnosis. Results are always labeled as AI-assisted estimates and kept
    flagged for pharmacist verification.
    """
    key = (api_key or os.environ.get("GEMINI_API_KEY") or "").lstrip("\ufeff").strip()
    if not key or not meds or os.environ.get("PYTEST_CURRENT_TEST"):
        return {}

    try:
        from google import genai
        from google.genai import types
        from .document_parser import SUPPORTED_GEMINI_MODELS

        client = genai.Client(api_key=key)
        items = [{"id": m.id, "name": m.name, "dosage": m.dosage, "source_snippet": m.source_snippet or ""} for m in meds]
        prompt = (
            "You are assisting a patient in India who scanned a doctor's prescription. "
            f"Prescription diagnosis/notes: {diagnosis or 'Not specified'}.\n"
            "For each medication below that was not found in our standard drug table, identify whether it is "
            "a real Indian/international brand name or a minor OCR misspelling of a real medicine.\n"
            "RULES:\n"
            "- If it is clearly illegible/garbled/nonsense, set is_legible_drug=false and leave generic_salt/treats_illness null.\n"
            "- If it looks like a real Indian brand or minor cursive typo (e.g. 'Predsone' -> Prednisone/Prednisolone), "
            "set is_legible_drug=true, provide generic_salt, a plain 1-sentence treats_illness, and a short key_warning.\n"
            "- Mention if a dosage looks unusual (e.g. '81' without mg).\n"
            "Respond ONLY with a JSON array of objects with keys: "
            "id, is_legible_drug, generic_salt, treats_illness, key_warning, note.\n"
            f"Medications:\n{json.dumps(items)}"
        )

        for model_name in SUPPORTED_GEMINI_MODELS:
            try:
                resp = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=types.GenerateContentConfig(response_mime_type="application/json"),
                )
                raw = (resp.text or "").strip()
                if not raw:
                    continue
                parsed = json.loads(raw)
                if isinstance(parsed, list):
                    return {str(entry.get("id")): entry for entry in parsed if isinstance(entry, dict) and entry.get("id")}
            except Exception:
                continue
    except Exception:
        pass
    return {}


def enrich_care_plan_medications(
    care_plan: CarePlan,
    ocr_source: Optional[str] = None,
    ocr_confidence: Optional[float] = None,
    api_key: Optional[str] = None,
    skip_gemini_resolve: bool = False,
) -> CarePlan:
    """Attaches verified illness info, Indian brand/salt resolution, pharmacist-check flags, and mismatch warnings."""
    is_photo_draft = ocr_source == "browser_ocr_photo" or (
        ocr_confidence is not None and ocr_confidence < 80
    )

    unresolved_meds = []
    for med in care_plan.medications:
        info = lookup_drug_info(med.name)
        if info["source"]:
            med.treats_illness = info["treats_illness"]
            med.drug_info_source = info["source"]
            med.key_warning = info["key_warning"]
        elif med.treats_illness and med.drug_info_source:
            # Keep single-pass Vision illness estimate when reference/OpenFDA had no exact match
            pass
        else:
            med.treats_illness = None
            med.drug_info_source = None
            med.key_warning = None

        if med.treats_illness and (not med.purpose or med.purpose == "Therapeutic prescription"):
            med.purpose = med.treats_illness
        elif not med.drug_info_source:
            unresolved_meds.append(med)

    # Batch-resolve remaining Indian brands only when caller hasn't already done single-pass Vision
    resolved_map = (
        {}
        if skip_gemini_resolve
        else _resolve_indian_brands_with_gemini(unresolved_meds, care_plan.diagnosis_summary, api_key=api_key)
    )
    for med in unresolved_meds:
        entry = resolved_map.get(med.id)
        if not entry or not entry.get("is_legible_drug"):
            continue
        salt = (entry.get("generic_salt") or "").strip()
        # Cross-check the resolved salt against our verified reference/OpenFDA first!
        salt_info = lookup_drug_info(salt) if salt else {"treats_illness": None, "key_warning": None, "source": None}
        treats = salt_info["treats_illness"] or (entry.get("treats_illness") or "").strip() or None
        warning = salt_info["key_warning"] or (entry.get("key_warning") or "").strip() or None
        if treats:
            prefix = f"Likely {salt} — " if salt and salt.lower() not in med.name.lower() else ""
            med.treats_illness = f"{prefix}{treats}"
            med.purpose = med.treats_illness
            med.key_warning = warning
            med.drug_info_source = "AI-Assisted Match (Indian Rx) — Verify"
            note = (entry.get("note") or "").strip()
            if note:
                med.clarification_note = note

    for med in care_plan.medications:
        mismatch = check_diagnosis_mismatch(
            care_plan.diagnosis_summary,
            med.treats_illness,
            med.name,
        )
        med.diagnosis_mismatch_warning = mismatch

        low_conf = med.confidence_score < 0.85 or is_photo_draft
        ai_estimated = bool(med.drug_info_source and "AI-Assisted" in med.drug_info_source)
        unverified_drug = med.drug_info_source is None
        med.needs_pharmacist_verification = bool(mismatch or low_conf or unverified_drug or ai_estimated)

        if mismatch:
            med.validation_status = ValidationStatus.FLAGGED_AMBIGUOUS
            med.clarification_note = mismatch
        elif med.needs_pharmacist_verification and med.validation_status == ValidationStatus.AI_GENERATED:
            med.validation_status = ValidationStatus.FLAGGED_AMBIGUOUS
            if not med.clarification_note:
                if unverified_drug:
                    med.clarification_note = (
                        f"Handwriting for '{med.name}' could not be matched confidently. "
                        "Edit the name using your medicine strip or confirm with your pharmacist."
                    )
                elif ai_estimated:
                    med.clarification_note = (
                        f"Matched by context to help you cross-check — confirm '{med.name}' on the medicine strip."
                    )
                else:
                    med.clarification_note = (
                        f"Draft reading from photo — verify '{med.name}' ({med.dosage}) "
                        "against your original prescription slip or medicine strip."
                    )

    return care_plan
