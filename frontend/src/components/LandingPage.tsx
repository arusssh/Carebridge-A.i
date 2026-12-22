import React, { useState, useEffect, useRef } from 'react';
import { ArrowRight, Plus, Minus, ShieldCheck, Check, AlertTriangle } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface LandingPageProps {
  onTryDemo: (patientName?: string) => void;
  onOpenScanner: () => void;
  onOpenSignIn: () => void;
}

interface FolderTabSpec {
  id: 'scan' | 'audit' | 'checklist' | 'redflags';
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
  actionType: 'demo' | 'scanner';
}

const CLINICAL_FOLDERS: FolderTabSpec[] = [
  {
    id: 'scan',
    label: 'Clinic Scan',
    tabLeftOffset: '0%',
    bg: '#eef5f0',
    ink: '#0d1f18',
    muted: '#3b5349',
    heading: 'Prescriptions, decoded cleanly',
    summary: 'Reads printed discharge PDFs and Indian or international handwritten clinic slips, while rejecting non-medical files automatically.',
    detailPrimary: 'Reference slip: Dr. Manisha Agarwal • Arjun • Tab. Coldact Plus & Tab. Fevastin Plus (1 TDS for 2 days)',
    detailSecondary: 'Every medicine stays pinned beside its source snippet and shows what illness it is actually used for.',
    photo: '/images/prescription-desk.jpg',
    photoAlt: 'Clinical medical record folder and handwritten prescription notepad on limestone desk in morning daylight',
    actionLabel: 'Inspect Arjun’s Plan',
    actionType: 'demo'
  },
  {
    id: 'audit',
    label: 'Dosage Audit',
    tabLeftOffset: '25%',
    bg: '#c8e4d8',
    ink: '#0d1f18',
    muted: '#2e4a3f',
    heading: 'Paracetamol ceilings, audited live',
    summary: 'Combination cold and fever brands frequently overlap acetaminophen. CareBridge sums every milligram against safe daily ceilings.',
    detailPrimary: 'Coldact Plus + Fevastin Plus combination summed at 1,500 mg daily (37.5% of 4,000 mg limit).',
    detailSecondary: 'Ambiguous strengths or unclear handwriting route straight to pharmacist verification and the Doctor Visit Sheet.',
    photo: '/images/medication-strips.jpg',
    photoAlt: 'Two silver pharmaceutical blister tablet packs beside a glass of water on sage ceramic tray',
    actionLabel: 'Run Dosage Guard',
    actionType: 'demo'
  },
  {
    id: 'checklist',
    label: 'Home Routine',
    tabLeftOffset: '50%',
    bg: '#a7d7c5',
    ink: '#0d1f18',
    muted: '#234237',
    heading: 'Daily dose schedules, tracked cleanly',
    summary: 'Paper slips get folded away after visiting the chemist. CareBridge organizes morning, afternoon, and bedtime doses into an interactive daily log.',
    detailPrimary: 'Morning, Afternoon, and Bedtime tasks track recovery completion live from zero to one hundred percent.',
    detailSecondary: 'Print a clean copy for your fridge or carry the structured schedule straight to your follow-up visit.',
    photo: '/images/home-recovery.jpg',
    photoAlt: 'Hands holding tablet reviewing daily medication checklist next to warm mug of herbal tea',
    actionLabel: 'Open Daily Checklist',
    actionType: 'demo'
  },
  {
    id: 'redflags',
    label: 'Red Flags',
    tabLeftOffset: '75%',
    bg: '#e8c56b',
    ink: '#1a1608',
    muted: '#4d411c',
    heading: 'Emergency signs, kept visible',
    summary: 'When fever exceeds 102°F or breathing difficulty starts after clinic hours, patients need clear escalation steps instead of searching discharge binders.',
    detailPrimary: 'High-contrast warning signs pulled straight from your discharge summary or outpatient prescription.',
    detailSecondary: 'Pairs red-flag actions with plain-language medicine warnings and mismatch checks.',
    photo: '/images/family-care.jpg',
    photoAlt: 'Patient reviewing daily tablet organizer and care plan at sunlit table',
    actionLabel: 'Scan a Prescription',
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
    label: 'Cold Regimen',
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
    label: 'Extra Dolo 650',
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
    label: 'Blurry Strength',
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

const SAFETY_CHECKS = [
  { name: 'Indian & Generic Database', detail: 'Common brands like Shelcal M, Dolo, Pantocid, Saaz, and Nucoxia' },
  { name: 'Live OpenFDA Fallback', detail: 'Pulls plain-language uses & warnings for other medicines' },
  { name: 'Illness Cross-Check', detail: 'Flags when a drug does not match the stated diagnosis' },
  { name: 'Unit & Strength Guard', detail: 'Catches missing mg/ml or suspicious cursive numbers' },
  { name: 'Non-Medical Rejection', detail: 'Blocks exam sheets, invoices, resumes, and random photos' },
  { name: 'Live Strip Edit Lookup', detail: 'Edit any drug from the foil strip to refresh its illness use' }
];

const FAQ_ITEMS = [
  {
    q: 'How can a patient verify an AI scan if they could not read the doctor’s handwriting?',
    a: 'CareBridge does not ask a sick patient to guess handwriting alone. Our Split-Horizon workspace pins the exact source snippet beside each decoded medicine and displays what illness it is actually used for, so you can cross-check both the name and condition against the physical blister strip.'
  },
  {
    q: 'Why use CareBridge when a pharmacist already reads the prescription at the shop?',
    a: 'A pharmacy visit lasts two minutes at the counter, while home recovery spans two to thirty days. CareBridge turns your prescription into a clear daily schedule, sums cumulative Paracetamol across combination brands, explains what each medicine treats, and keeps red-flag warning signs visible.'
  },
  {
    q: 'What happens when a tablet strength or duration is blurry on a photo?',
    a: 'Instead of auto-filling a plausible dosage, CareBridge flags the item as Verify with Pharmacist and lowers readiness clearance until a human confirms it. It also builds a ready-to-print Doctor Visit Sheet with exact questions to ask.'
  },
  {
    q: 'Does it work for Indian prescriptions and regional brand names?',
    a: 'Yes. CareBridge checks Indian and international brand and generic names first, uses live OpenFDA labels for other medicines, and flags unclear handwriting instead of guessing.'
  }
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onTryDemo,
  onOpenScanner,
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
    else onOpenScanner();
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
        style={{ paddingInline: 'var(--cb-margin)', paddingBlock: '1.35rem' }}
        className="w-full"
      >
        <div className="cb-container flex items-center justify-between gap-4">
          <a
            href="#top"
            className="inline-flex items-center"
            style={{ textDecoration: 'none' }}
            aria-label="CareBridge home"
          >
            <BrandLogo variant="dark" size="md" knockoutColor="#0c2920" />
          </a>

          <nav className="hidden md:flex items-center gap-8" aria-label="Primary sections">
            {[
              { label: 'Method', href: '#method' },
              { label: 'Guard', href: '#guard' },
              { label: 'Safety', href: '#safety' },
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
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* HERO — Tabbed Medical Record File Stack on Deep Forest */}
        <section
          aria-label="CareBridge Overview"
          style={{
            backgroundColor: 'var(--cb-forest)',
            color: 'var(--cb-ground)',
            paddingInline: 'var(--cb-margin)',
            paddingTop: 'clamp(1.75rem, 3.5vw, 3.25rem)',
            paddingBottom: '0'
          }}
        >
          <div className="cb-container">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-end pb-12 lg:pb-14">
              <div className="lg:col-span-7">
                <h1
                  className="font-extrabold"
                  style={{
                    fontSize: 'var(--step-display)',
                    lineHeight: 1.04,
                    letterSpacing: '-0.03em',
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

              <div className="lg:col-span-5 flex flex-col gap-6">
                <p
                  style={{
                    fontSize: 'var(--step-body)',
                    lineHeight: 1.62,
                    color: '#d4e6dd',
                    maxWidth: '46ch',
                    textWrap: 'pretty'
                  }}
                >
                  Turn prescriptions and discharge summaries into checked daily schedules, see what each medicine treats, and audit safe daily drug ceilings before taking a dose.
                </p>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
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

            {/* Interactive 4-Tab Medical Record File Stack (One-Motif Hero Anchor) */}
            <div className="pt-2">
              {/* Folder Tabs Row */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5 items-end" role="tablist" aria-label="CareBridge Clinical Record Tabs">
                {CLINICAL_FOLDERS.map((folder, idx) => {
                  const isSelected = idx === activeFolderIdx;
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setActiveFolderIdx(idx)}
                      className={`cb-motif-tab cb-hero-enter px-4 lg:px-5 py-3.5 text-left font-bold cursor-pointer whitespace-nowrap truncate ${
                        isSelected ? 'opacity-100 md:translate-y-0' : 'opacity-85 md:translate-y-1.5'
                      }`}
                      style={{
                        backgroundColor: folder.bg,
                        color: folder.ink,
                        fontSize: 'var(--step-small)',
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
                className="cb-folder-panel grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center"
                style={{
                  backgroundColor: activeFolder.bg,
                  color: activeFolder.ink,
                  padding: 'clamp(1.75rem, 3.8vw, 3.5rem)'
                }}
              >
                <div key={activeFolder.id} className="lg:col-span-6 flex flex-col gap-5 cb-folio-swap">
                  <h2
                    className="font-extrabold"
                    style={{
                      fontSize: 'var(--step-lead)',
                      lineHeight: 1.16,
                      letterSpacing: '-0.022em',
                      color: activeFolder.ink,
                      maxWidth: '24ch',
                      textWrap: 'balance'
                    }}
                  >
                    {activeFolder.heading}
                  </h2>

                  <p
                    style={{
                      fontSize: 'var(--step-body)',
                      lineHeight: 1.62,
                      color: activeFolder.muted,
                      maxWidth: '50ch',
                      textWrap: 'pretty'
                    }}
                  >
                    {activeFolder.summary}
                  </p>

                  <div
                    className="p-5 flex flex-col gap-2"
                    style={{
                      backgroundColor: '#ffffff',
                      color: '#0d1f18'
                    }}
                  >
                    <p className="font-semibold" style={{ fontSize: 'var(--step-small)', lineHeight: 1.48 }}>
                      {activeFolder.detailPrimary}
                    </p>
                    <p
                      style={{
                        fontSize: 'var(--step-small)',
                        lineHeight: 1.5,
                        color: '#3b5349'
                      }}
                    >
                      {activeFolder.detailSecondary}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-2">
                    <button
                      type="button"
                      onClick={() => triggerFolderAction(activeFolder.actionType)}
                      className="tactile-btn cb-motif-btn inline-flex items-center gap-2 px-6 py-3.5 font-bold cursor-pointer"
                      style={{
                        backgroundColor: '#0c2920',
                        color: '#f4f7f5',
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
                  <figure className="cb-motif-frame overflow-hidden">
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
          </div>
        </section>

        {/* SECTION 1 — STAGES AS ONE PROPORTIONAL BAR (#method) */}
        <section
          id="method"
          style={{
            backgroundColor: 'var(--cb-ground)',
            color: 'var(--cb-ink)',
            paddingInline: 'var(--cb-margin)',
            paddingBlock: 'clamp(5rem, 9vw, 8.5rem)'
          }}
        >
          <div className="cb-container">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-end pb-14">
              <div className="lg:col-span-7 cb-reveal">
                <h2
                  className="font-extrabold"
                  style={{
                    fontSize: 'var(--step-head)',
                    lineHeight: 1.08,
                    letterSpacing: '-0.025em',
                    color: 'var(--cb-ink)',
                    maxWidth: '16ch'
                  }}
                >
                  Paper ends at the counter
                </h2>
              </div>
              <div className="lg:col-span-5 cb-reveal" style={{ '--delay': '90ms' } as React.CSSProperties}>
                <p
                  style={{
                    fontSize: 'var(--step-body)',
                    lineHeight: 1.62,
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
              className="flex flex-col md:flex-row gap-3 w-full cb-reveal"
              style={{ '--delay': '140ms' } as React.CSSProperties}
            >
              <div
                className="p-7 flex flex-col justify-between gap-6 min-h-[172px]"
                style={{ flex: '18 1 0%', backgroundColor: 'var(--cb-teal-tint)', color: 'var(--cb-ink)' }}
              >
                <h3 className="font-extrabold tabular-nums" style={{ fontSize: 'var(--step-lead)', lineHeight: 1.15 }}>
                  4 seconds
                </h3>
                <p style={{ fontSize: 'var(--step-small)', lineHeight: 1.52, color: '#243d33', maxWidth: '24ch' }}>
                  First, vision OCR reads messy ink and isolates drug rows from blank templates.
                </p>
              </div>

              <div
                className="p-7 flex flex-col justify-between gap-6 min-h-[172px]"
                style={{ flex: '22 1 0%', backgroundColor: 'var(--cb-amber)', color: '#1a1608' }}
              >
                <h3 className="font-extrabold tabular-nums" style={{ fontSize: 'var(--step-lead)', lineHeight: 1.15 }}>
                  2 seconds
                </h3>
                <p style={{ fontSize: 'var(--step-small)', lineHeight: 1.52, color: '#3b3214', maxWidth: '24ch' }}>
                  Next, Pharmacopoeia Guard calculates ceiling limits and flags missing strengths.
                </p>
              </div>

              <div
                className="p-7 flex flex-col justify-between gap-6 min-h-[172px]"
                style={{ flex: '60 1 0%', backgroundColor: 'var(--cb-forest)', color: '#f4f7f5' }}
              >
                <h3 className="font-extrabold tabular-nums" style={{ fontSize: 'var(--step-lead)', lineHeight: 1.15 }}>
                  30 days at home
                </h3>
                <p style={{ fontSize: 'var(--step-small)', lineHeight: 1.52, color: '#cfe2d9', maxWidth: '42ch' }}>
                  Then the recovery plan tracks daily doses, shows what each medicine is used for, and keeps red-flag symptoms within reach.
                </p>
              </div>
            </div>

            {/* Human Verification & Strip Cross-Check Story */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center pt-20">
              <div className="lg:col-span-6 cb-reveal">
                <figure className="cb-motif-frame overflow-hidden">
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

              <div className="lg:col-span-6 flex flex-col gap-5 cb-reveal" style={{ '--delay': '100ms' } as React.CSSProperties}>
                <h3
                  className="font-bold"
                  style={{
                    fontSize: 'var(--step-lead)',
                    lineHeight: 1.18,
                    letterSpacing: '-0.02em',
                    maxWidth: '24ch'
                  }}
                >
                  Match the printed foil strip
                </h3>

                <p
                  style={{ fontSize: 'var(--step-body)', lineHeight: 1.64, color: 'var(--cb-muted)', maxWidth: '52ch' }}
                >
                  Patients cannot always read doctor cursive on paper, yet anyone holding the dispensed tablet strip can read printed brand names like Coldact Plus or Fevastin Plus.
                </p>

                <p
                  style={{ fontSize: 'var(--step-body)', lineHeight: 1.64, color: 'var(--cb-muted)', maxWidth: '52ch' }}
                >
                  Inside our Split-Horizon view, tapping any medicine zooms straight to that verbatim snippet on the slip so a patient or counter pharmacist confirms the match in seconds.
                </p>

                <div className="pt-2">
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
            paddingBlock: 'clamp(5rem, 9vw, 8.5rem)'
          }}
        >
          <div className="cb-container">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-7 flex flex-col gap-6 cb-reveal">
                <h2
                  className="font-extrabold"
                  style={{
                    fontSize: 'var(--step-head)',
                    lineHeight: 1.08,
                    letterSpacing: '-0.025em',
                    color: '#ffffff',
                    maxWidth: '17ch'
                  }}
                >
                  Zero guessing on overlapping drugs
                </h2>

                <p
                  style={{
                    fontSize: 'var(--step-body)',
                    lineHeight: 1.62,
                    color: '#d4e6dd',
                    maxWidth: '54ch'
                  }}
                >
                  Cold and fever remedies often contain hidden duplicate Paracetamol. Toggle a real clinical state below to inspect how CareBridge enforces safe daily limits before anything enters the schedule.
                </p>

                {/* Working Blown-Up Clinical Control */}
                <div
                  data-ui="dosage-guard-simulator"
                  className="flex flex-col gap-6 p-6 sm:p-8 mt-2"
                  style={{ backgroundColor: activeGuard.toneBg, color: activeGuard.toneInk }}
                >
                  <div className="flex flex-wrap gap-2.5" role="group" aria-label="Dosage audit test cases">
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

                  <div className="flex flex-col gap-4 pt-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-3">
                      <h3 className="font-extrabold" style={{ fontSize: 'var(--step-lead)', lineHeight: 1.15 }}>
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

                    <div className="flex flex-col gap-2 pt-1">
                      <p className="font-semibold" style={{ fontSize: 'var(--step-small)', lineHeight: 1.5 }}>
                        Input parsed: {activeGuard.medicationText}
                      </p>
                      <p style={{ fontSize: 'var(--step-small)', lineHeight: 1.58, opacity: 0.9, maxWidth: '58ch' }}>
                        {activeGuard.statusBody}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 cb-reveal" style={{ '--delay': '120ms' } as React.CSSProperties}>
                <figure className="cb-motif-frame overflow-hidden">
                  <img
                    src="/images/home-recovery.jpg"
                    alt="Patient holding digital recovery schedule tablet next to morning cup of herbal tea"
                    width={900}
                    height={1200}
                    loading="lazy"
                    className="w-full h-auto block object-cover aspect-[4/5] lg:max-h-[560px] cb-photo-drift"
                  />
                </figure>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3 — BUILT-IN SAFETY & ILLNESS CROSS-CHECK (#safety) */}
        <section
          id="safety"
          style={{
            backgroundColor: 'var(--cb-surface)',
            color: 'var(--cb-ink)',
            paddingInline: 'var(--cb-margin)',
            paddingBlock: 'clamp(5rem, 9vw, 8.5rem)'
          }}
        >
          <div className="cb-container">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              <div className="lg:col-span-5 flex flex-col gap-5 cb-reveal">
                <figure className="cb-motif-frame overflow-hidden">
                  <img
                    src="/images/family-care.jpg"
                    alt="Reviewing daily tablet organizer and prescription notes at table"
                    width={1200}
                    height={900}
                    loading="lazy"
                    className="w-full h-auto block object-cover aspect-[4/3] cb-photo-drift"
                  />
                </figure>

                <h3
                  className="font-bold pt-1"
                  style={{ fontSize: 'var(--step-lead)', lineHeight: 1.2, letterSpacing: '-0.02em' }}
                >
                  Cross-check what it treats
                </h3>

                <p
                  style={{ fontSize: 'var(--step-body)', lineHeight: 1.62, color: 'var(--cb-muted)', maxWidth: '46ch' }}
                >
                  Every recognized medicine shows the illness it is actually used for alongside your slip. If a scanned drug does not match your diagnosis, CareBridge flags it immediately for verification.
                </p>
              </div>

              <div className="lg:col-span-7 flex flex-col gap-6 cb-reveal" style={{ '--delay': '100ms' } as React.CSSProperties}>
                <h2
                  className="font-extrabold"
                  style={{
                    fontSize: 'var(--step-head)',
                    lineHeight: 1.08,
                    letterSpacing: '-0.025em',
                    color: 'var(--cb-ink)',
                    maxWidth: '16ch'
                  }}
                >
                  Built to catch errors
                </h2>

                <p
                  style={{ fontSize: 'var(--step-body)', lineHeight: 1.62, color: 'var(--cb-muted)', maxWidth: '52ch' }}
                >
                  Handwritten prescriptions are never treated as blindly accurate. CareBridge combines six verification layers before anything becomes a confirmed routine.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                  {SAFETY_CHECKS.map((item) => (
                    <div
                      key={item.name}
                      className="p-6 flex flex-col justify-between gap-4 min-h-[156px]"
                      style={{ backgroundColor: '#ffffff', color: 'var(--cb-ink)' }}
                    >
                      <span className="font-bold block" style={{ fontSize: 'var(--step-small)', lineHeight: 1.3 }}>
                        {item.name}
                      </span>
                      <span
                        className="block"
                        style={{ fontSize: 'var(--step-small)', color: 'var(--cb-muted)', lineHeight: 1.5 }}
                      >
                        {item.detail}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={onOpenScanner}
                    className="cb-text-link font-bold bg-transparent p-0 cursor-pointer inline-flex items-center gap-2"
                    style={{ color: 'var(--cb-ink)', fontSize: 'var(--step-small)' }}
                  >
                    <span>Open Document Scanner</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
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
            paddingBlock: 'clamp(5rem, 9vw, 8.5rem)'
          }}
        >
          <div className="cb-container">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              <div className="lg:col-span-4 lg:sticky lg:top-10 flex flex-col gap-4 cb-reveal">
                <h2
                  className="font-extrabold"
                  style={{
                    fontSize: 'var(--step-head)',
                    lineHeight: 1.08,
                    letterSpacing: '-0.025em',
                    maxWidth: '14ch'
                  }}
                >
                  Common questions
                </h2>
                <p
                  style={{ fontSize: 'var(--step-body)', lineHeight: 1.6, color: 'var(--cb-muted)', maxWidth: '34ch' }}
                >
                  Direct answers covering human verification, pharmacy differences, and offline clinical fail-safes.
                </p>
              </div>

              <div className="lg:col-span-8 flex flex-col gap-3">
                {FAQ_ITEMS.map((item, idx) => (
                  <details
                    key={idx}
                    name="carebridge-faq"
                    className="group cb-reveal"
                    style={{ '--delay': `${idx * 45}ms` } as React.CSSProperties}
                  >
                    <summary
                      className="list-none cursor-pointer p-6 sm:p-7 flex items-center justify-between gap-4 font-bold select-none bg-[#e6eee9] text-[#0d1f18] group-open:bg-[#0c2920] group-open:text-[#f4f7f5]"
                      style={{
                        fontSize: 'var(--step-body)',
                        lineHeight: 1.38,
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
                      className="px-6 sm:px-7 pb-7 pt-1 bg-[#0c2920] text-[#dcebe4]"
                      style={{ fontSize: 'var(--step-body)', lineHeight: 1.65 }}
                    >
                      <p style={{ maxWidth: '58ch' }}>
                        {item.a}
                      </p>
                    </div>
                  </details>
                ))}
              </div>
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
            paddingBlock: 'clamp(5rem, 10vw, 8.5rem)'
          }}
        >
          <div className="cb-container">
            <form onSubmit={handleSentenceSubmit} className="flex flex-col gap-8 max-w-5xl cb-reveal">
              <h2
                className="font-extrabold"
                style={{
                  fontSize: 'var(--step-head)',
                  lineHeight: 1.06,
                  letterSpacing: '-0.025em',
                  color: '#ffffff',
                  maxWidth: '14ch'
                }}
              >
                Start a care plan
              </h2>

              <div
                className="flex flex-wrap items-baseline gap-x-4 gap-y-4 font-extrabold"
                style={{
                  fontSize: 'var(--step-lead)',
                  lineHeight: 1.25,
                  letterSpacing: '-0.02em',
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
                  className="font-extrabold px-4 py-1.5 border-0"
                  style={{
                    backgroundColor: 'var(--cb-forest-mid)',
                    color: 'var(--cb-accent-bright)',
                    width: '6.5em',
                    maxWidth: '100%',
                    fontSize: 'inherit',
                    lineHeight: 1.15
                  }}
                />
                <button
                  type="submit"
                  className="tactile-btn cb-motif-btn font-extrabold px-6 py-2 border-0 cursor-pointer inline-flex items-center gap-2"
                  style={{
                    backgroundColor: 'var(--cb-accent-bright)',
                    color: 'var(--cb-forest-deep)',
                    fontSize: 'inherit',
                    lineHeight: 1.15
                  }}
                >
                  <span>Open Portal</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <p style={{ fontSize: 'var(--step-body)', lineHeight: 1.6, color: '#cde2d8', maxWidth: '52ch' }}>
                  Enters the Split-Horizon recovery portal with a sample clinic prescription preloaded. Ready to scan your own slip?
                </p>

                <button
                  type="button"
                  onClick={onOpenScanner}
                  className="cb-text-link font-bold bg-transparent p-0 cursor-pointer inline-flex items-center gap-1.5"
                  style={{ color: '#6ee7b7', fontSize: 'var(--step-small)' }}
                >
                  <span>Open Document Scanner</span>
                  <Check className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </section>
      </main>

      {/* BUILT ARCHITECTURAL FOOTER */}
      <footer
        style={{
          backgroundColor: 'var(--cb-forest-deep)',
          color: '#cde2d8',
          paddingInline: 'var(--cb-margin)',
          paddingTop: '4rem',
          paddingBottom: '3rem'
        }}
      >
        <div className="cb-container flex flex-col gap-12">
          {/* Oversized Constructed Brand Name — balanced inside margins, zero clipping */}
          <div className="w-full overflow-hidden">
            <span
              className="block font-extrabold select-none"
              style={{
                fontSize: 'var(--step-wordmark)',
                letterSpacing: '-0.04em',
                color: '#52937c',
                lineHeight: 0.96,
                paddingBottom: '0.08em'
              }}
            >
              CareBridge
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-end pt-2">
            <div className="md:col-span-5 flex items-center gap-4">
              <BrandLogo variant="dark" size="lg" showWordmark={false} knockoutColor="#071913" />
              <div className="flex flex-col gap-1">
                <p className="font-semibold" style={{ fontSize: 'var(--step-small)', lineHeight: 1.4, color: '#f4f7f5' }}>
                  CareBridge
                </p>
                <p style={{ fontSize: 'var(--step-small)', lineHeight: 1.45, color: '#a8c6b8' }}>
                  &copy; {new Date().getFullYear()} Post-Discharge Validation &amp; Home Recovery
                </p>
              </div>
            </div>

            <div className="md:col-span-4 flex flex-col gap-1.5" style={{ fontSize: 'var(--step-small)', lineHeight: 1.5, color: '#a8c6b8' }}>
              <p>
                Cross-checks medications against Indian and OpenFDA references.
              </p>
              <p>
                For informational guidance; confirm dosage changes with your clinician.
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
