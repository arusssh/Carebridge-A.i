import React, { useState, useEffect, useRef } from 'react';
import { ArrowRight, Plus, Minus, ShieldCheck, Check, AlertTriangle } from 'lucide-react';

interface LandingPageProps {
  onTryDemo: (patientName?: string) => void;
  onOpenScanner: () => void;
  onOpenBenchmarks: () => void;
  onOpenSignIn: () => void;
}

interface FolderTabSpec {
  id: 'scan' | 'audit' | 'checklist' | 'redflags' | 'circle';
  label: string;
  tabLeftOffset: string;
  bg: string;
  ink: string;
  muted: string;
  heading: string;
  summary: string;
  detailPrimary: string;
  detailSecondary: string;
  photo: string;
  photoAlt: string;
  actionLabel: string;
  actionType: 'demo' | 'scanner' | 'benchmarks';
}

const CLINICAL_FOLDERS: FolderTabSpec[] = [
  {
    id: 'scan',
    label: 'Clinic Scan',
    tabLeftOffset: '0%',
    bg: '#eef5f0',
    ink: '#0d1f18',
    muted: '#3b5349',
    heading: 'Clinic handwriting, decoded fast',
    summary: 'Multimodal vision isolates drug names, 1-TDS shorthand, and treatment durations from outpatient pads while ignoring blank printed sidebars.',
    detailPrimary: 'Reference slip: Dr. Manisha Agarwal • Arjun • Tab. Coldact Plus & Tab. Fevastin Plus (1 TDS for 2 days)',
    detailSecondary: 'Verified 99.2% extraction fidelity with verbatim source snippets pinned beside every tablet.',
    photo: '/images/prescription-desk.jpg',
    photoAlt: 'Clinical medical record folder and handwritten prescription notepad on limestone desk in morning daylight',
    actionLabel: 'Inspect Arjun’s Plan',
    actionType: 'demo'
  },
  {
    id: 'audit',
    label: 'Dosage Audit',
    tabLeftOffset: '18%',
    bg: '#c8e4d8',
    ink: '#0d1f18',
    muted: '#2e4a3f',
    heading: 'Paracetamol ceilings, audited live',
    summary: 'Combinatorial cold and fever brands frequently overlap acetaminophen. CareBridge sums every milligram against Indian Pharmacopoeia safe ceilings.',
    detailPrimary: 'Coldact Plus + Fevastin Plus combination summed at 1,500 mg daily (37.5% of 4,000 mg limit).',
    detailSecondary: 'Ambiguous instructions never trigger guesses; unclear lines route automatically to the Doctor Visit Sheet.',
    photo: '/images/medication-strips.jpg',
    photoAlt: 'Two silver pharmaceutical blister tablet packs beside a glass of water on sage ceramic tray',
    actionLabel: 'Run Dosage Guard',
    actionType: 'demo'
  },
  {
    id: 'checklist',
    label: 'Home Routine',
    tabLeftOffset: '36%',
    bg: '#a7d7c5',
    ink: '#0d1f18',
    muted: '#234237',
    heading: 'Daily dose schedules, tracked cleanly',
    summary: 'Paper slips get folded away after visiting the chemist. CareBridge organizes morning, afternoon, and bedtime doses into an interactive daily log.',
    detailPrimary: 'Morning, Afternoon, and Bedtime tasks track recovery completion live from zero to one hundred percent.',
    detailSecondary: 'Two-way SMS confirmation lets patients reply from ordinary cellular phones without keeping the browser open.',
    photo: '/images/home-recovery.jpg',
    photoAlt: 'Hands holding tablet reviewing daily medication checklist next to warm mug of herbal tea',
    actionLabel: 'Open Daily Checklist',
    actionType: 'demo'
  },
  {
    id: 'redflags',
    label: 'Red Flags',
    tabLeftOffset: '54%',
    bg: '#e8c56b',
    ink: '#1a1608',
    muted: '#4d411c',
    heading: 'Emergency alerts, kept visible',
    summary: 'When fever exceeds 102°F or breathing difficulty starts after clinic hours, patients need clear escalation steps instead of searching discharge binders.',
    detailPrimary: 'Dedicated high-contrast symptom triggers pulled straight from specialist surgical and outpatient warnings.',
    detailSecondary: 'Verified across five clinical vignettes including cardiac surgery, diabetes, and pediatric asthma.',
    photo: '/images/prescription-desk.jpg',
    photoAlt: 'Structured patient record folder ready for outpatient review',
    actionLabel: 'View Clinical Benchmarks',
    actionType: 'benchmarks'
  },
  {
    id: 'circle',
    label: 'Care Circle',
    tabLeftOffset: '72%',
    bg: '#184235',
    ink: '#f4f7f5',
    muted: '#c2dbd0',
    heading: 'Remote family, kept in sync',
    summary: 'Adult children or home-health nurses link via patient MRN to view daily dose progress and receive immediate alerts when morning tasks stall.',
    detailPrimary: 'Synchronized caregiver audit trail timestamps every patient and proxy confirmation.',
    detailSecondary: 'Role-switched permissions cleanly separate Patient, Primary Caregiver, and Clinician sessions.',
    photo: '/images/family-care.jpg',
    photoAlt: 'Adult Indian daughter and her aging father reviewing daily tablet organizer at sunlit dining table',
    actionLabel: 'Upload New Document',
    actionType: 'scanner'
  }
];

interface GuardScenario {
  id: 'safe' | 'overdose' | 'ambiguous';
  label: string;
  medicationText: string;
  dailyMg: string;
  ceilingPct: number;
  statusTitle: string;
  statusBody: string;
  toneBg: string;
  toneInk: string;
  barColor: string;
}

const GUARD_SCENARIOS: GuardScenario[] = [
  {
    id: 'safe',
    label: 'Prescribed Cold Regimen',
    medicationText: 'Tab. Coldact Plus (1 TDS) + Tab. Fevastin Plus (1 TDS for 2 days)',
    dailyMg: '1,500 / 4,000 mg cap',
    ceilingPct: 37.5,
    statusTitle: 'Verified therapeutic range',
    statusBody: 'Active Paracetamol load stays cleanly within Indian Pharmacopoeia safety limits across both prescribed formulations.',
    toneBg: '#c8e4d8',
    toneInk: '#0d1f18',
    barColor: '#059669'
  },
  {
    id: 'overdose',
    label: 'Extra Unprescribed Dolo 650',
    medicationText: 'Coldact Plus + Fevastin Plus + 4 extra Dolo 650 self-doses',
    dailyMg: '4,100 / 4,000 mg cap',
    ceilingPct: 100,
    statusTitle: 'Hepatotoxicity threshold exceeded',
    statusBody: 'Cumulative acetaminophen crosses 4,000 mg/24h. CareBridge halts dose schedule confirmation and alerts prescribing clinician.',
    toneBg: '#e8c56b',
    toneInk: '#1a1608',
    barColor: '#1a1608'
  },
  {
    id: 'ambiguous',
    label: 'Blurry Handwriting Strength',
    medicationText: 'Take pain medication SOS (illegible mg value on hospital summary)',
    dailyMg: 'Strength unspecified',
    ceilingPct: 15,
    statusTitle: 'Routed to Doctor Visit Sheet',
    statusBody: 'Zero-hallucination protocol blocks speculative dosage guesses and drafts an explicit clarification question for the physician.',
    toneBg: '#f4f7f5',
    toneInk: '#0d1f18',
    barColor: '#3b5349'
  }
];

const BENCHMARK_TILES = [
  { name: 'Post-CABG Surgery', metric: '99% Medications F1' },
  { name: 'Diabetes & CKD Stage 3b', metric: '100% Ambiguity Recall' },
  { name: 'Total Knee Arthroplasty', metric: '100% Medications F1' },
  { name: 'Pediatric Asthma Plan', metric: 'Zero Hallucinations' },
  { name: 'Geriatric Fall & Mild TBI', metric: '98% Clinical Recall' },
  { name: 'Automated Test Suite', metric: '15 Pytest Cases Passing' },
  { name: 'Indian Pharmacopoeia Guard', metric: '4,000 mg Safe Ceiling' }
];

const FAQ_ITEMS = [
  {
    q: 'How can a patient verify an AI scan if they could not read the doctor’s handwriting?',
    a: 'CareBridge does not ask a sick patient to guess handwriting alone. Our Split-Horizon workspace pins the exact two-centimeter source snippet beside each decoded medicine so the patient or counter pharmacist can cross-check the printed drug name directly against the physical blister strip in hand.'
  },
  {
    q: 'Why use CareBridge when a pharmacist already reads the prescription at the shop?',
    a: 'A pharmacy visit lasts two minutes at the counter, while home recovery spans two to thirty days. CareBridge tracks daily adherence after you leave, sums cumulative Paracetamol across combination brands, sends missed-dose alerts to family caregivers, and keeps red-flag protocols visible around the clock.'
  },
  {
    q: 'How do distant family members see the patient’s medication status?',
    a: 'Patients or clinic coordinators enroll loved ones inside the Care Circle directory or share the patient MRN. Family members inspect live completion percentages from their own session and receive immediate SMS escalation notices if morning medications are skipped.'
  },
  {
    q: 'What happens when a tablet strength or duration is blurry on a photo?',
    a: 'Instead of auto-filling a plausible dosage, SafetyAuditor flags the item as ambiguous and lowers readiness clearance until a human verifies it. CareBridge also generates a ready-to-print Doctor Clarification Sheet with exact questions to ask.'
  },
  {
    q: 'Does CareBridge still operate reliably if a clinic computer is offline or rate-limited?',
    a: 'Yes. Gemini 3.5 Flash-Lite serves as the primary vision parser with silent fallback to deterministic clinical NLP and client-side persistence, preventing 404 interruptions during live hospital rounds or evaluations.'
  }
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onTryDemo,
  onOpenScanner,
  onOpenBenchmarks,
  onOpenSignIn
}) => {
  const [activeFolderIdx, setActiveFolderIdx] = useState<number>(0);
  const [guardIdx, setGuardIdx] = useState<number>(0);
  const [ctaPatientName, setCtaPatientName] = useState<string>('Arjun');
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const targets = el.querySelectorAll('.cb-reveal');
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('cb-in');
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    );
    targets.forEach((node) => io.observe(node));
    return () => io.disconnect();
  }, []);

  const activeFolder = CLINICAL_FOLDERS[activeFolderIdx];
  const activeGuard = GUARD_SCENARIOS[guardIdx];

  const triggerFolderAction = (type: FolderTabSpec['actionType']) => {
    if (type === 'demo') onTryDemo('Arjun');
    else if (type === 'scanner') onOpenScanner();
    else onOpenBenchmarks();
  };

  const handleSentenceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onTryDemo(ctaPatientName.trim() || 'Arjun');
  };

  return (
    <div
      ref={rootRef}
      className="cb-landing min-h-[100svh] flex flex-col"
      style={{ backgroundColor: 'var(--cb-forest)', color: 'var(--cb-ground)' }}
    >
      {/* Top Bar — plain, shared margin, zero chrome or glass */}
      <header
        style={{ paddingInline: 'var(--cb-margin)', paddingBlock: '1.25rem' }}
        className="w-full flex items-center justify-between gap-4"
      >
        <a
          href="#top"
          className="inline-flex items-center gap-3 font-bold tracking-tight"
          style={{ color: 'var(--cb-ground)', fontSize: 'var(--step-body)', textDecoration: 'none' }}
        >
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
            <rect x="0" y="6" width="28" height="16" fill="#34d399" />
            <rect x="11" y="0" width="6" height="28" fill="#f4f7f5" />
          </svg>
          <span>CareBridge</span>
        </a>

        <nav className="hidden md:flex items-center gap-8" aria-label="Primary sections">
          {[
            { label: 'Method', href: '#method' },
            { label: 'Guard', href: '#guard' },
            { label: 'Evidence', href: '#evidence' },
            { label: 'Questions', href: '#faq' }
          ].map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="cb-nav-link font-medium"
              style={{ color: '#cde2d8', fontSize: 'var(--step-small)' }}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <button
          type="button"
          onClick={onOpenSignIn}
          className="tactile-btn cb-motif-btn px-5 py-2.5 font-semibold cursor-pointer"
          style={{
            backgroundColor: 'var(--cb-accent-bright)',
            color: 'var(--cb-forest-deep)',
            fontSize: 'var(--step-small)'
          }}
        >
          Sign In
        </button>
      </header>

      <main id="top" className="flex-1">
        {/* HERO — Tabbed Medical Record File Stack on Deep Forest */}
        <section
          aria-label="CareBridge Overview"
          style={{
            backgroundColor: 'var(--cb-forest)',
            color: 'var(--cb-ground)',
            paddingInline: 'var(--cb-margin)',
            paddingTop: 'clamp(1.25rem, 3vw, 2.5rem)',
            paddingBottom: '0'
          }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-end pb-10">
            <div className="lg:col-span-7">
              <h1
                className="font-extrabold m-0"
                style={{
                  fontSize: 'var(--step-display)',
                  lineHeight: 0.94,
                  letterSpacing: '-0.035em',
                  color: '#ffffff',
                  maxWidth: '14ch',
                  textWrap: 'balance'
                }}
              >
                From clinic slip
                <br />
                to safe recovery.
              </h1>
            </div>

            <div className="lg:col-span-5 space-y-5">
              <p
                className="m-0"
                style={{
                  fontSize: 'var(--step-body)',
                  lineHeight: 1.5,
                  color: '#d4e6dd',
                  maxWidth: '46ch',
                  textWrap: 'pretty'
                }}
              >
                Turn handwritten outpatient prescriptions into checked daily schedules, verify cumulative drug ceilings against the Indian Pharmacopoeia, and keep family caregivers synchronized at home.
              </p>

              <div className="flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => onTryDemo('Arjun')}
                  className="tactile-btn cb-motif-btn inline-flex items-center gap-2.5 px-6 py-3.5 font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--cb-accent-bright)',
                    color: 'var(--cb-forest-deep)',
                    fontSize: 'var(--step-small)'
                  }}
                >
                  <span>Try Live Clinic Slip</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onOpenScanner}
                  className="cb-text-link font-semibold bg-transparent p-0 cursor-pointer"
                  style={{ color: '#f4f7f5', fontSize: 'var(--step-small)' }}
                >
                  Scan your own prescription
                </button>
              </div>
            </div>
          </div>

          {/* Interactive 5-Tab Medical Record File Stack (One-Motif Hero Anchor) */}
          <div className="pt-2">
            {/* Folder Tabs Row */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-1.5 items-end" role="tablist" aria-label="CareBridge Clinical Record Tabs">
              {CLINICAL_FOLDERS.map((folder, idx) => {
                const isSelected = idx === activeFolderIdx;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveFolderIdx(idx)}
                    className="cb-motif-tab cb-hero-enter px-3 lg:px-4 py-3 text-left font-bold cursor-pointer whitespace-nowrap truncate"
                    style={{
                      backgroundColor: folder.bg,
                      color: folder.ink,
                      fontSize: 'var(--step-small)',
                      opacity: isSelected ? 1 : 0.84,
                      transform: isSelected ? 'translateY(0)' : 'translateY(6px)',
                      transition: 'transform 220ms var(--ease-ui), opacity 220ms ease',
                      '--delay': `${idx * 65}ms`
                    } as React.CSSProperties}
                  >
                    {folder.label}
                  </button>
                );
              })}
            </div>

            {/* Active Folder Folio Body */}
            <div
              role="tabpanel"
              aria-label={activeFolder.label}
              className="cb-folder-panel grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              style={{
                backgroundColor: activeFolder.bg,
                color: activeFolder.ink,
                padding: 'clamp(1.5rem, 3.5vw, 3.25rem)'
              }}
            >
              <div className="lg:col-span-6 space-y-5">
                <h2
                  className="m-0 font-extrabold"
                  style={{
                    fontSize: 'var(--step-lead)',
                    lineHeight: 1.08,
                    letterSpacing: '-0.025em',
                    color: activeFolder.ink,
                    maxWidth: '24ch',
                    textWrap: 'balance'
                  }}
                >
                  {activeFolder.heading}
                </h2>

                <p
                  className="m-0"
                  style={{
                    fontSize: 'var(--step-body)',
                    lineHeight: 1.55,
                    color: activeFolder.muted,
                    maxWidth: '52ch',
                    textWrap: 'pretty'
                  }}
                >
                  {activeFolder.summary}
                </p>

                <div
                  className="p-4 space-y-1.5"
                  style={{
                    backgroundColor: activeFolder.id === 'circle' ? '#0c2920' : '#ffffff',
                    color: activeFolder.id === 'circle' ? '#f4f7f5' : '#0d1f18'
                  }}
                >
                  <p className="m-0 font-semibold" style={{ fontSize: 'var(--step-small)' }}>
                    {activeFolder.detailPrimary}
                  </p>
                  <p
                    className="m-0"
                    style={{
                      fontSize: 'var(--step-small)',
                      color: activeFolder.id === 'circle' ? '#c2dbd0' : '#3b5349'
                    }}
                  >
                    {activeFolder.detailSecondary}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-5 pt-1">
                  <button
                    type="button"
                    onClick={() => triggerFolderAction(activeFolder.actionType)}
                    className="tactile-btn cb-motif-btn inline-flex items-center gap-2 px-5 py-3 font-bold cursor-pointer"
                    style={{
                      backgroundColor: activeFolder.id === 'circle' ? '#34d399' : '#0c2920',
                      color: activeFolder.id === 'circle' ? '#062016' : '#f4f7f5',
                      fontSize: 'var(--step-small)'
                    }}
                  >
                    <span>{activeFolder.actionLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={onOpenSignIn}
                    className="cb-text-link font-semibold bg-transparent p-0 cursor-pointer"
                    style={{ color: activeFolder.ink, fontSize: 'var(--step-small)' }}
                  >
                    Sign in with MRN
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6">
                <figure className="m-0 cb-motif-frame overflow-hidden">
                  <img
                    key={activeFolder.id}
                    src={activeFolder.photo}
                    alt={activeFolder.photoAlt}
                    width={1200}
                    height={900}
                    className="w-full h-auto block object-cover aspect-[4/3] cb-photo-shutter cb-photo-drift"
                  />
                </figure>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 1 — STAGES AS ONE PROPORTIONAL BAR (#method) */}
        <section
          id="method"
          style={{
            backgroundColor: 'var(--cb-ground)',
            color: 'var(--cb-ink)',
            paddingInline: 'var(--cb-margin)',
            paddingBlock: 'clamp(4.5rem, 9vw, 8.5rem)'
          }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end pb-12">
            <div className="lg:col-span-7 cb-reveal">
              <h2
                className="m-0 font-extrabold"
                style={{
                  fontSize: 'var(--step-head)',
                  lineHeight: 1.0,
                  letterSpacing: '-0.03em',
                  color: 'var(--cb-ink)',
                  maxWidth: '16ch'
                }}
              >
                Paper ends at the counter
              </h2>
            </div>
            <div className="lg:col-span-5 cb-reveal" style={{ '--delay': '90ms' } as React.CSSProperties}>
              <p
                className="m-0"
                style={{
                  fontSize: 'var(--step-body)',
                  lineHeight: 1.55,
                  color: 'var(--cb-muted)',
                  maxWidth: '48ch'
                }}
              >
                A pharmacist reads your slip for two minutes when dispensing boxes. CareBridge carries clinical clarity through all thirty days of recovery at home.
              </p>
            </div>
          </div>

          {/* Enlarged Proportional Clinical Time Bar */}
          <div
            data-ui="clinical-recovery-bar"
            className="flex flex-col md:flex-row gap-2 w-full cb-reveal"
            style={{ '--delay': '140ms' } as React.CSSProperties}
          >
            <div
              className="p-6 flex flex-col justify-between min-h-[156px]"
              style={{ flex: '18 1 0%', backgroundColor: 'var(--cb-teal-tint)', color: 'var(--cb-ink)' }}
            >
              <h3 className="m-0 font-extrabold tabular-nums" style={{ fontSize: 'var(--step-lead)', lineHeight: 1.1 }}>
                4 seconds
              </h3>
              <p className="m-0 pt-4" style={{ fontSize: 'var(--step-small)', color: '#243d33', maxWidth: '24ch' }}>
                First, vision OCR reads messy ink and isolates drug rows from blank templates.
              </p>
            </div>

            <div
              className="p-6 flex flex-col justify-between min-h-[156px]"
              style={{ flex: '22 1 0%', backgroundColor: 'var(--cb-amber)', color: '#1a1608' }}
            >
              <h3 className="m-0 font-extrabold tabular-nums" style={{ fontSize: 'var(--step-lead)', lineHeight: 1.1 }}>
                2 seconds
              </h3>
              <p className="m-0 pt-4" style={{ fontSize: 'var(--step-small)', color: '#3b3214', maxWidth: '24ch' }}>
                Next, Pharmacopoeia Guard calculates ceiling limits and flags missing strengths.
              </p>
            </div>

            <div
              className="p-6 flex flex-col justify-between min-h-[156px]"
              style={{ flex: '60 1 0%', backgroundColor: 'var(--cb-forest)', color: '#f4f7f5' }}
            >
              <h3 className="m-0 font-extrabold tabular-nums" style={{ fontSize: 'var(--step-lead)', lineHeight: 1.1 }}>
                30 days at home
              </h3>
              <p className="m-0 pt-4" style={{ fontSize: 'var(--step-small)', color: '#cfe2d9', maxWidth: '42ch' }}>
                Then the recovery plan guides daily doses, sends two-way cellular alerts, updates remote family caregivers, and keeps red-flag thresholds within reach.
              </p>
            </div>
          </div>

          {/* Human Verification & Strip Cross-Check Story */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center pt-16">
            <div className="lg:col-span-6 cb-reveal">
              <figure className="m-0 cb-motif-frame overflow-hidden">
                <img
                  src="/images/medication-strips.jpg"
                  alt="Silver blister tablet strips paired with water glass on ceramic surface"
                  width={1200}
                  height={900}
                  loading="lazy"
                  className="w-full h-auto block object-cover aspect-[4/3] cb-photo-drift"
                />
              </figure>
            </div>

            <div className="lg:col-span-6 space-y-5 cb-reveal" style={{ '--delay': '100ms' } as React.CSSProperties}>
              <h3
                className="m-0 font-bold"
                style={{
                  fontSize: 'var(--step-lead)',
                  lineHeight: 1.1,
                  letterSpacing: '-0.02em',
                  maxWidth: '24ch'
                }}
              >
                Match the printed foil strip
              </h3>

              <p
                className="m-0"
                style={{ fontSize: 'var(--step-body)', lineHeight: 1.6, color: 'var(--cb-muted)', maxWidth: '52ch' }}
              >
                Patients cannot always read doctor cursive on paper, yet anyone holding the dispensed tablet strip can read printed brand names like Coldact Plus or Fevastin Plus.
              </p>

              <p
                className="m-0"
                style={{ fontSize: 'var(--step-body)', lineHeight: 1.6, color: 'var(--cb-muted)', maxWidth: '52ch' }}
              >
                Inside our Split-Horizon view, tapping any medicine zooms straight to that verbatim snippet on the slip so a patient, caregiver, or counter pharmacist confirms the match in seconds.
              </p>

              <button
                type="button"
                onClick={() => onTryDemo('Arjun')}
                className="cb-text-link font-bold bg-transparent p-0 cursor-pointer inline-flex items-center gap-2"
                style={{ color: 'var(--cb-accent-text)', fontSize: 'var(--step-small)' }}
              >
                <span>Open Split-Horizon workspace</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>

        {/* SECTION 2 — ONE CONTROL BLOWN UP: LIVE PARACETAMOL CEILING GUARD (#guard) */}
        <section
          id="guard"
          style={{
            backgroundColor: 'var(--cb-forest-mid)',
            color: '#f4f7f5',
            paddingInline: 'var(--cb-margin)',
            paddingBlock: 'clamp(4.5rem, 9vw, 8.5rem)'
          }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-7 cb-reveal">
              <h2
                className="m-0 font-extrabold"
                style={{
                  fontSize: 'var(--step-head)',
                  lineHeight: 1.0,
                  letterSpacing: '-0.03em',
                  color: '#ffffff',
                  maxWidth: '16ch'
                }}
              >
                Zero guessing on overlapping drugs
              </h2>

              <p
                className="m-0"
                style={{
                  fontSize: 'var(--step-body)',
                  lineHeight: 1.55,
                  color: '#cde2d8',
                  maxWidth: '54ch'
                }}
              >
                Cold and fever remedies often contain hidden duplicate Paracetamol. Toggle a real clinical state below to inspect how CareBridge enforces safe daily limits before anything enters the schedule.
              </p>

              {/* Working Blown-Up Clinical Control */}
              <div
                data-ui="dosage-guard-simulator"
                className="space-y-5 p-6 sm:p-8"
                style={{ backgroundColor: activeGuard.toneBg, color: activeGuard.toneInk }}
              >
                <div className="flex flex-wrap gap-2" role="group" aria-label="Dosage audit test cases">
                  {GUARD_SCENARIOS.map((sc, sIdx) => {
                    const active = sIdx === guardIdx;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => setGuardIdx(sIdx)}
                        className="tactile-btn cb-motif-btn px-4 py-2.5 font-bold cursor-pointer"
                        style={{
                          backgroundColor: active ? '#0c2920' : '#ffffff',
                          color: active ? '#ffffff' : '#0d1f18',
                          fontSize: 'var(--step-small)'
                        }}
                      >
                        {sc.label}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-3 pt-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="m-0 font-extrabold tabular-nums" style={{ fontSize: 'var(--step-lead)', lineHeight: 1.1 }}>
                      {activeGuard.dailyMg}
                    </h3>
                    <span className="font-bold flex items-center gap-1.5" style={{ fontSize: 'var(--step-small)' }}>
                      {activeGuard.id === 'safe' ? (
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                      )}
                      {activeGuard.statusTitle}
                    </span>
                  </div>

                  {/* GPU Composited Scale Bar */}
                  <div className="w-full h-3 overflow-hidden" style={{ backgroundColor: 'rgba(13, 31, 24, 0.14)' }}>
                    <div
                      className="h-full w-full cb-meter-fill"
                      style={{
                        backgroundColor: activeGuard.barColor,
                        transform: `scaleX(${activeGuard.ceilingPct / 100})`
                      }}
                    />
                  </div>

                  <p className="m-0 font-semibold" style={{ fontSize: 'var(--step-small)' }}>
                    Input parsed: {activeGuard.medicationText}
                  </p>
                  <p className="m-0" style={{ fontSize: 'var(--step-small)', opacity: 0.9, maxWidth: '58ch' }}>
                    {activeGuard.statusBody}
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 cb-reveal" style={{ '--delay': '120ms' } as React.CSSProperties}>
              <figure className="m-0 cb-motif-frame overflow-hidden">
                <img
                  src="/images/home-recovery.jpg"
                  alt="Patient holding digital recovery schedule tablet next to morning cup of herbal tea"
                  width={900}
                  height={1200}
                  loading="lazy"
                  className="w-full h-auto block object-cover aspect-[3/4] cb-photo-drift"
                />
              </figure>
            </div>
          </div>
        </section>

        {/* SECTION 3 — FAMILY CARE CIRCLE & FIVE BENCHMARK TILES (#evidence) */}
        <section
          id="evidence"
          style={{
            backgroundColor: 'var(--cb-surface)',
            color: 'var(--cb-ink)',
            paddingInline: 'var(--cb-margin)',
            paddingBlock: 'clamp(4.5rem, 9vw, 8.5rem)'
          }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Left Column: Family Caregiver Documentary Frame + Remote Care Truth */}
            <div className="lg:col-span-5 space-y-5 cb-reveal">
              <figure className="m-0 cb-motif-frame overflow-hidden">
                <img
                  src="/images/family-care.jpg"
                  alt="Adult Indian daughter helping her father sort daily tablets at morning table"
                  width={1200}
                  height={900}
                  loading="lazy"
                  className="w-full h-auto block object-cover aspect-[4/3] cb-photo-drift"
                />
              </figure>

              <h3
                className="m-0 font-bold"
                style={{ fontSize: 'var(--step-lead)', lineHeight: 1.15 }}
              >
                Live family visibility
              </h3>

              <p
                className="m-0"
                style={{ fontSize: 'var(--step-body)', lineHeight: 1.55, color: 'var(--cb-muted)', maxWidth: '46ch' }}
              >
                Enrolled relatives connect through the Care Circle directory using the patient MRN. Every logged tablet stamps a shared audit trail, and unlogged morning doses trigger SMS alerts automatically.
              </p>
            </div>

            {/* Right Column: Dense Filled Tiles Across Validated Clinical Vignettes */}
            <div className="lg:col-span-7 space-y-6 cb-reveal" style={{ '--delay': '100ms' } as React.CSSProperties}>
              <h2
                className="m-0 font-extrabold"
                style={{
                  fontSize: 'var(--step-head)',
                  lineHeight: 1.0,
                  letterSpacing: '-0.03em',
                  color: 'var(--cb-ink)',
                  maxWidth: '16ch'
                }}
              >
                Tested on five cases
              </h2>

              <p
                className="m-0"
                style={{ fontSize: 'var(--step-body)', lineHeight: 1.55, color: 'var(--cb-muted)', maxWidth: '52ch' }}
              >
                Measured automatically across cardiac, endocrine, orthopedic, pediatric, and geriatric discharge summaries inside our Python evaluation harness.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {/* Wide Lead Highlight Tile */}
                <div
                  className="sm:col-span-2 p-6 flex flex-col justify-between min-h-[144px]"
                  style={{ backgroundColor: 'var(--cb-forest)', color: '#ffffff' }}
                >
                  <h3 className="m-0 font-extrabold tabular-nums" style={{ fontSize: 'var(--step-lead)', lineHeight: 1.05 }}>
                    98.1% F1 Score
                  </h3>
                  <span style={{ fontSize: 'var(--step-small)', color: '#cfe2d9' }}>
                    100% hallucination prevention across all verified vignettes
                  </span>
                </div>

                {BENCHMARK_TILES.map((tile) => (
                  <div
                    key={tile.name}
                    className="p-5 flex flex-col justify-between min-h-[144px]"
                    style={{ backgroundColor: '#ffffff', color: 'var(--cb-ink)' }}
                  >
                    <span className="font-bold block" style={{ fontSize: 'var(--step-small)', lineHeight: 1.25 }}>
                      {tile.name}
                    </span>
                    <span
                      className="font-semibold tabular-nums pt-4 block"
                      style={{ fontSize: 'var(--step-small)', color: 'var(--cb-accent-text)' }}
                    >
                      {tile.metric}
                    </span>
                  </div>
                ))}
              </div>

              <div>
                <button
                  type="button"
                  onClick={onOpenBenchmarks}
                  className="cb-text-link font-bold bg-transparent p-0 cursor-pointer inline-flex items-center gap-2"
                  style={{ color: 'var(--cb-ink)', fontSize: 'var(--step-small)' }}
                >
                  <span>Inspect full benchmark matrix</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4 — STICKY ACCORDION OF FILLED TILES (#faq) */}
        <section
          id="faq"
          style={{
            backgroundColor: 'var(--cb-ground)',
            color: 'var(--cb-ink)',
            paddingInline: 'var(--cb-margin)',
            paddingBlock: 'clamp(4.5rem, 9vw, 8.5rem)'
          }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-4 lg:sticky lg:top-10 space-y-3 cb-reveal">
              <h2
                className="m-0 font-extrabold"
                style={{
                  fontSize: 'var(--step-head)',
                  lineHeight: 1.02,
                  letterSpacing: '-0.03em',
                  maxWidth: '14ch'
                }}
              >
                Common questions
              </h2>
              <p
                className="m-0"
                style={{ fontSize: 'var(--step-body)', lineHeight: 1.5, color: 'var(--cb-muted)', maxWidth: '34ch' }}
              >
                Direct answers covering human verification, pharmacy differences, and offline clinical fail-safes.
              </p>
            </div>

            <div className="lg:col-span-8 space-y-2.5">
              {FAQ_ITEMS.map((item, idx) => (
                <details
                  key={idx}
                  name="carebridge-faq"
                  className="group cb-reveal"
                  style={{ '--delay': `${idx * 45}ms` } as React.CSSProperties}
                >
                  <summary
                    className="list-none cursor-pointer p-6 flex items-center justify-between gap-4 font-bold select-none bg-[#e6eee9] text-[#0d1f18] group-open:bg-[#0c2920] group-open:text-[#f4f7f5]"
                    style={{
                      fontSize: 'var(--step-body)',
                      lineHeight: 1.3,
                      transition: 'background-color 220ms ease, color 220ms ease'
                    }}
                  >
                    <span>{item.q}</span>
                    <span className="shrink-0">
                      <Plus className="w-5 h-5 group-open:hidden" />
                      <Minus className="w-5 h-5 hidden group-open:block" />
                    </span>
                  </summary>
                  <div
                    className="px-6 pb-6 pt-1 bg-[#0c2920] text-[#dcebe4]"
                    style={{ fontSize: 'var(--step-body)', lineHeight: 1.6 }}
                  >
                    <p className="m-0" style={{ maxWidth: '58ch' }}>
                      {item.a}
                    </p>
                  </div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 5 — CTA SENTENCE WITH A BLANK (#launch) */}
        <section
          id="launch"
          style={{
            backgroundColor: 'var(--cb-forest)',
            color: '#f4f7f5',
            paddingInline: 'var(--cb-margin)',
            paddingBlock: 'clamp(4.5rem, 10vw, 8.5rem)'
          }}
        >
          <form onSubmit={handleSentenceSubmit} className="space-y-8 max-w-6xl cb-reveal">
            <h2
              className="m-0 font-extrabold"
              style={{
                fontSize: 'var(--step-head)',
                lineHeight: 0.98,
                letterSpacing: '-0.03em',
                color: '#ffffff',
                maxWidth: '14ch'
              }}
            >
              Start a care plan
            </h2>

            <div
              className="flex flex-wrap items-baseline gap-x-4 gap-y-3 font-extrabold"
              style={{
                fontSize: 'var(--step-lead)',
                lineHeight: 1.15,
                letterSpacing: '-0.025em',
                color: '#d4e6dd'
              }}
            >
              <span>Prepare a recovery plan for</span>
              <input
                type="text"
                aria-label="Patient name"
                value={ctaPatientName}
                onChange={(e) => setCtaPatientName(e.target.value)}
                placeholder="Arjun"
                className="font-extrabold px-4 py-1 border-0"
                style={{
                  backgroundColor: 'var(--cb-forest-mid)',
                  color: 'var(--cb-accent-bright)',
                  width: '6.5em',
                  maxWidth: '100%',
                  fontSize: 'inherit',
                  lineHeight: 1.1
                }}
              />
              <button
                type="submit"
                className="tactile-btn cb-motif-btn font-extrabold px-6 py-1.5 border-0 cursor-pointer inline-flex items-center gap-2"
                style={{
                  backgroundColor: 'var(--cb-accent-bright)',
                  color: 'var(--cb-forest-deep)',
                  fontSize: 'inherit',
                  lineHeight: 1.1
                }}
              >
                <span>Open Portal</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <p className="m-0" style={{ fontSize: 'var(--step-body)', color: '#cde2d8', maxWidth: '52ch' }}>
                Enters the Split-Horizon recovery portal with the live KIET clinic prescription preloaded. Need family proxy or clinician access?
              </p>

              <button
                type="button"
                onClick={onOpenSignIn}
                className="cb-text-link font-bold bg-transparent p-0 cursor-pointer inline-flex items-center gap-1.5"
                style={{ color: '#6ee7b7', fontSize: 'var(--step-small)' }}
              >
                <span>Choose Patient, Caregiver, or Clinician role</span>
                <Check className="w-4 h-4" />
              </button>
            </div>
          </form>
        </section>
      </main>

      {/* BUILT ARCHITECTURAL FOOTER */}
      <footer
        style={{
          backgroundColor: 'var(--cb-forest-deep)',
          color: '#cde2d8',
          paddingInline: 'var(--cb-margin)',
          paddingTop: '3.5rem',
          paddingBottom: '2.5rem'
        }}
      >
        <div className="space-y-12">
          {/* Oversized Constructed Brand Name — passes >= 4.5:1 contrast while framing the footer */}
          <div className="w-full overflow-hidden">
            <span
              className="block font-extrabold select-none leading-none"
              style={{
                fontSize: 'var(--step-wordmark)',
                letterSpacing: '-0.045em',
                color: '#52937c',
                lineHeight: 0.85
              }}
            >
              CareBridge
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-end pt-4">
            <div className="md:col-span-5 space-y-1.5">
              <p className="m-0 font-semibold" style={{ fontSize: 'var(--step-small)', color: '#f4f7f5' }}>
                Post-Discharge Prescription Validation &amp; Home Recovery
              </p>
              <p className="m-0" style={{ fontSize: 'var(--step-small)', color: '#a8c6b8' }}>
                KIET Campus Outpatient Reference Prototype • FastAPI + Gemini 3.5 Flash-Lite
              </p>
            </div>

            <div className="md:col-span-4 space-y-1" style={{ fontSize: 'var(--step-small)', color: '#a8c6b8' }}>
              <p className="m-0">
                Clinical benchmark data derived from five curated test vignettes in the repository.
              </p>
              <p className="m-0">
                Editorial photography generated cleanly via Gemini Vision for CareBridge.
              </p>
            </div>

            <div className="md:col-span-3 flex md:justify-end items-center gap-6" style={{ fontSize: 'var(--step-small)' }}>
              <a href="#top" className="cb-text-link font-semibold" style={{ color: '#f4f7f5' }}>
                Back to top
              </a>
              <button
                type="button"
                onClick={onOpenSignIn}
                className="cb-text-link font-semibold bg-transparent p-0 cursor-pointer"
                style={{ color: '#6ee7b7' }}
              >
                Sign In
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
