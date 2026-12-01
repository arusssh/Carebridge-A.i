# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

1. **Outpatients & recovering surgical patients** (from university students at campus clinics like KIET Deemed to be University to elderly post-discharge patients managing multi-drug schedules at home).
2. **Primary family caregivers & remote proxies** who need real-time visibility into whether a loved one took scheduled doses or missed critical routines.
3. **Pharmacists & clinical coordinators** who verify extracted medication entities against physical medicine strips and flag unclear directions.

## Product Purpose

CareBridge AI converts handwritten outpatient prescriptions and complex hospital discharge summaries into safe, verified 30-day recovery plans, interactive daily dose checklists, two-way SMS reminders, and printable doctor clarification sheets.

## Positioning

Unlike generic OCR text extractors or 2-minute pharmacy counter interactions, CareBridge enforces a mathematical **Indian Pharmacopoeia / CDSCO Grounding Guard** (calculating cumulative daily loads such as keeping Paracetamol strictly under the 4,000 mg/day toxicity ceiling), refuses to guess illegible doses by flagging them to a printable **Doctor Clarification Sheet**, and continuously coordinates adherence across the patient's family **Care Circle** over the full 30-day recovery window.

## Operating Context

- Core reference workflow: scanned outpatient slips (such as Dr. (Mrs.) Manisha Agarwal at KIET Campus Clinic for Tab Coldact Plus and Tab Fevastin Plus, 1 TDS for 2 days) and five multi-system clinical discharge summaries (Post-CABG, Type 2 Diabetes & CKD, Total Knee Arthroplasty, Pediatric Asthma, Geriatric Concussion).
- Primary workspace views inside the app: OCR Document Scanner, Manual Text Intake, Human-in-the-Loop Clinical Validation Review, Split-Horizon Care Plan ("What the Doctor Wrote" vs "What the Patient Must Do"), Chronological 30-Day Recovery Timeline, Daily Task Tracker, Two-Way SMS & Email Dispatcher, Family Care Circle Portal, and 5-Vignette Safety Benchmark Dashboard.

## Capabilities and Constraints

- Decoupled React 19 + TypeScript + Vite + Tailwind CSS v4 frontend paired with Python FastAPI + Pydantic v2 backend (`api/index.py` for Vercel serverless).
- Vision OCR defaults silently to Google Gemini 3.5 Flash-Lite with multi-model fallback and a resilient client-side clinical parser so demo and field usage never fails with 404/network errors.
- SMS (Twilio) and Email (SMTP) gateways require user-supplied credentials at runtime; client fallback runs deterministically when credentials or backend connectivity are absent.
- Clinical data claims and benchmark numbers shown (5 synthetic cases: 98.1% average F1, 100% hallucination prevention, 98.4% ambiguity sensitivity) map directly to the repo's benchmark suite and synthetic test fixtures.

## Brand Commitments

- Name: **CareBridge** (CareBridge AI).
- Visual identity inside the clinical app: strict medical color ergonomics — deep forest/slate ink paired with emerald green (`#059669`) and clean mineral/mint paper surfaces; tabular figures for medication strengths and schedules; zero childish emojis or decorative gradients.
- Auth & Demo Access: Landing page (`/` when unauthenticated) must allow both instant 1-click entry via the live KIET clinic prescription workflow and structured Clinical Access Sign-In (Name, MRN, Facility, Role: Patient / Primary Caregiver / Clinician).

## Evidence on Hand

- Authentic programmatic clinic OPD slip canvas (`DocumentScanner.tsx`), synthetic clinical dataset (`backend/app/data/synthetic_cases.json`), 15 passing Pytest tests (`backend/tests/`), and Split-Horizon Care Plan UI (`frontend/src/components/CarePlanView.tsx`).
- No external stock photos bundled yet; landing photography/visuals will be freshly generated or fetched from open-licensed collections with full attribution.

## Product Principles

1. **Clinical safety over blind automation:** Never guess ambiguous dosages; flag them explicitly for human or physician clarification.
2. **Recovery happens after the counter:** Treat prescription capture as the 5-second start of a 30-day guided care loop, not a one-off scan.
3. **Shared family accountability:** Keep remote caregivers synchronized without forcing sick or elderly patients into complex workflows.
4. **Source provenance at every step:** Always keep the doctor's original handwriting and snippet visible beside the simplified patient checklist.

## Accessibility & Inclusion

- High contrast (>= 4.5:1 body, >= 3:1 large text), minimum 13px captions and 16px+ running copy, clear `:focus-visible` states, keyboard-accessible disclosure/tabs, and full responsive layout across mobile (390px), tablet (768px), and desktop (1440px).
