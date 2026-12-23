import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  AlertOctagon,
  Pill,
  Stethoscope,
  Printer,
  FileText,
  ShieldCheck,
  Eye,
  ZoomIn,
  Check,
  Sun,
  Sunset,
  Moon,
  Activity,
  X,
  Info,
  AlertTriangle
} from 'lucide-react';
import {
  CarePlan,
  SafetyAuditResult,
  TimelineBucket,
  AdherenceStats,
  TaskStatus,
  CareTaskItem,
  MedicationItem
} from '../types';

interface CarePlanViewProps {
  carePlan: CarePlan;
  safetyAudit: SafetyAuditResult;
  timeline?: TimelineBucket[];
  adherence?: AdherenceStats | null;
  userMrn?: string;
  documentImageUrl?: string | null;
  onUpdateTaskStatus?: (taskId: string, newStatus: TaskStatus, notes?: string) => Promise<void>;
  onOpenQuestions: () => void;
  onNavigateTab?: (tab: string) => void;
}

function getDosingSlots(frequency: string, isPrn: boolean): Array<{ label: string; period: 'morning' | 'afternoon' | 'night' | 'prn' | 'plain' }> {
  const raw = (frequency || '').trim();
  const f = raw.toLowerCase();

  // Never invent a schedule when the prescription does not state one.
  if (
    !raw ||
    /^(not specified|unknown|unspecified|none|n\/a|as directed(?:\s+by\s+physician)?|-)$/.test(f)
  ) {
    return isPrn ? [{ label: 'As needed (PRN / SOS)', period: 'prn' }] : [];
  }

  // Use explicit clock times only when literally written in the prescription.
  const explicitTimes = raw.match(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi);
  if (explicitTimes && explicitTimes.length > 0) {
    return explicitTimes.map((t) => {
      const upper = t.toUpperCase();
      const isPm = upper.includes('PM');
      const hour = parseInt(upper, 10);
      const period = isPm ? (hour >= 7 && hour < 12 ? 'night' : 'afternoon') : 'morning';
      return { label: upper.replace(/\s+/g, ' ').trim(), period };
    });
  }

  if (isPrn || /\b(as needed|prn|sos)\b/i.test(raw)) {
    return [{ label: 'As needed (PRN / SOS)', period: 'prn' }];
  }

  // Explicit numeric morning-afternoon-night notation (e.g. 1-0-1, 1-1-1, 0-0-1).
  const patternMatch = raw.match(/\b([01])\s*[-–]\s*([01])\s*[-–]\s*([01])\b/);
  if (patternMatch) {
    const slots: Array<{ label: string; period: 'morning' | 'afternoon' | 'night' | 'prn' | 'plain' }> = [];
    if (patternMatch[1] === '1') slots.push({ label: 'Morning', period: 'morning' });
    if (patternMatch[2] === '1') slots.push({ label: 'Afternoon', period: 'afternoon' });
    if (patternMatch[3] === '1') slots.push({ label: 'Night', period: 'night' });
    if (slots.length > 0) return slots;
  }

  // Explicit time-of-day words written on the slip (no invented clock hours).
  const wordSlots: Array<{ label: string; period: 'morning' | 'afternoon' | 'night' | 'prn' | 'plain' }> = [];
  if (/\bmorning\b/i.test(raw)) wordSlots.push({ label: 'Morning', period: 'morning' });
  if (/\b(afternoon|noon)\b/i.test(raw)) wordSlots.push({ label: 'Afternoon', period: 'afternoon' });
  if (/\bevening\b/i.test(raw)) wordSlots.push({ label: 'Evening', period: 'night' });
  if (/\b(bedtime|night|\bhs\b)\b/i.test(raw)) wordSlots.push({ label: 'Bedtime', period: 'night' });
  if (wordSlots.length > 0) return wordSlots;

  // Frequency shorthand only — show frequency honestly without inventing clock times.
  if (/\b(three times|tds|tid)\b/i.test(raw)) {
    return [{ label: 'Three times daily', period: 'plain' }];
  }
  if (/\b(twice|bid|\bbd\b)\b/i.test(raw)) {
    return [{ label: 'Twice daily', period: 'plain' }];
  }
  if (/\b(once daily|\bod\b)\b/i.test(raw)) {
    return [{ label: 'Once daily', period: 'plain' }];
  }

  return [{ label: raw, period: 'plain' }];
}

function computeParacetamolSummary(medications: MedicationItem[]) {
  const pcmRegex = /coldact|fevastin|sinarest|wikoryl|ultracet|paracetamol|acetaminophen|dolo|crocin|calpol|combiflam/i;
  const matching = medications.filter(m => pcmRegex.test(m.name));
  if (matching.length === 0) return null;

  let estimatedMg = 0;
  for (const m of matching) {
    const numMatch = `${m.name} ${m.dosage}`.match(/(\d{3,4})\s*mg/i);
    const perDoseMg = numMatch ? parseInt(numMatch[1], 10) : 500;
    const freqLow = m.frequency.toLowerCase();
    const mult = (freqLow.includes('three') || freqLow.includes('tds') || freqLow.includes('tid')) ? 3
      : (freqLow.includes('twice') || freqLow.includes('bid') || /\bbd\b/.test(freqLow)) ? 2
      : 1;
    estimatedMg += perDoseMg * (matching.length > 1 ? 1.5 : mult);
  }
  const roundedMg = Math.round(estimatedMg);
  const pct = Math.min(100, Math.round((roundedMg / 4000) * 100));
  return {
    estimatedMg: roundedMg,
    pct,
    isSafe: roundedMg <= 3000
  };
}

export const CarePlanView: React.FC<CarePlanViewProps> = ({
  carePlan,
  safetyAudit,
  timeline = [],
  userMrn,
  documentImageUrl,
  onUpdateTaskStatus,
  onOpenQuestions,
  onNavigateTab
}) => {
  const [leftTab, setLeftTab] = useState<'visual' | 'raw_ocr'>('visual');
  const [visualMode, setVisualMode] = useState<'photo' | 'slip'>(documentImageUrl ? 'photo' : 'slip');
  const [isZoomModalOpen, setIsZoomModalOpen] = useState<boolean>(false);
  const [checklistFilter, setChecklistFilter] = useState<'ALL' | 'MORNING' | 'AFTERNOON' | 'BEDTIME'>('ALL');
  const [localTaskOverrides, setLocalTaskOverrides] = useState<Record<string, TaskStatus>>({});
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setLocalTaskOverrides({});
    setChecklistFilter('ALL');
  }, [carePlan.id]);

  useEffect(() => {
    setVisualMode(documentImageUrl ? 'photo' : 'slip');
  }, [documentImageUrl]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3000);
  };

  const getTaskStatus = (task: CareTaskItem): TaskStatus =>
    localTaskOverrides[task.id] !== undefined ? localTaskOverrides[task.id] : task.status;

  const handleToggleTask = async (task: CareTaskItem) => {
    const currentStatus = getTaskStatus(task);
    const nextStatus: TaskStatus = currentStatus === 'COMPLETED' ? 'PENDING' : 'COMPLETED';
    setLocalTaskOverrides(prev => ({ ...prev, [task.id]: nextStatus }));
    if (nextStatus === 'COMPLETED') {
      showToast(`Marked "${task.title}" as completed`);
    }
    if (onUpdateTaskStatus) {
      try {
        await onUpdateTaskStatus(
          task.id,
          nextStatus,
          nextStatus === 'COMPLETED'
            ? `Checked off via Care Plan at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : undefined
        );
      } catch (err) {
        console.error('Failed to sync task status:', err);
      }
    }
  };

  const medicationTasks = useMemo(() => carePlan.tasks || [], [carePlan.tasks]);

  const { completedCount, totalCount, pulsePercent, nextDueTask } = useMemo(() => {
    let completed = 0;
    let nextDue: CareTaskItem | null = null;
    for (const t of medicationTasks) {
      if (getTaskStatus(t) === 'COMPLETED') completed += 1;
      else if (!nextDue) nextDue = t;
    }
    const total = medicationTasks.length;
    return {
      completedCount: completed,
      totalCount: total,
      pulsePercent: total > 0 ? Math.round((completed / total) * 100) : 100,
      nextDueTask: nextDue
    };
  }, [medicationTasks, localTaskOverrides]);

  const filteredTasks = useMemo(() => {
    if (checklistFilter === 'ALL') return medicationTasks;
    if (checklistFilter === 'BEDTIME') {
      return medicationTasks.filter(t => t.time_of_day === 'BEDTIME' || t.time_of_day === 'EVENING');
    }
    return medicationTasks.filter(t => t.time_of_day === checklistFilter);
  }, [medicationTasks, checklistFilter]);

  const extractedDemographics = useMemo(() => {
    const match = (carePlan.raw_source_text || '').match(/\b(\d{1,3})\s*(M|F|Yrs?)\b/i);
    if (!match) return null;
    const unit = match[2].toUpperCase() === 'F' ? 'Female' : match[2].toUpperCase() === 'M' ? 'Male' : 'Yrs';
    return unit === 'Yrs' ? `${match[1]} Yrs` : `${match[1]} Yrs • ${unit}`;
  }, [carePlan.raw_source_text]);

  const pcmSummary = useMemo(() => computeParacetamolSummary(carePlan.medications), [carePlan.medications]);

  const avgConfidencePct = useMemo(() => {
    if (!carePlan.medications.length) return '95.0%';
    const mean = carePlan.medications.reduce((acc, m) => acc + (m.confidence_score || 0.9), 0) / carePlan.medications.length;
    return `${(mean * 100).toFixed(1)}%`;
  }, [carePlan.medications]);

  const isVerifiedClean = safetyAudit.ambiguities_count === 0;
  const allMedsHumanValidated =
    carePlan.medications.length > 0 &&
    carePlan.medications.every(m => m.validation_status === 'HUMAN_VALIDATED');
  const isPhotoDraft = carePlan.ocr_source === 'browser_ocr_photo';
  const hasMismatch = carePlan.medications.some(m => Boolean(m.diagnosis_mismatch_warning));

  return (
    <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8 space-y-6">
      {toastMessage && (
        <div
          className="fixed bottom-6 right-6 z-50 px-4 py-2.5 text-xs font-bold flex items-center gap-2 cb-motif-btn"
          style={{ backgroundColor: 'var(--cb-forest)', color: '#f4f7f5' }}
        >
          <Check className="w-4 h-4" style={{ color: '#34d399' }} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* TOP HORIZON: Patient Header & Live Recovery Pulse */}
      <div className="cb-panel p-5 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-start gap-4">
            <div
              className="w-14 h-14 flex items-center justify-center font-extrabold text-xl shrink-0"
              style={{ backgroundColor: 'var(--cb-forest)', color: '#f4f7f5' }}
            >
              {carePlan.patient_name ? carePlan.patient_name.charAt(0).toUpperCase() : 'P'}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-bold ${
                    allMedsHumanValidated && isVerifiedClean ? 'cb-badge-ok' : 'cb-badge-warn'
                  }`}
                >
                  {hasMismatch
                    ? 'Possible Medicine Mismatch — Check Below'
                    : safetyAudit.ambiguities_count > 0
                      ? `${safetyAudit.ambiguities_count} Item(s) Need Pharmacist Check`
                      : allMedsHumanValidated
                        ? 'Confirmed Against Source'
                        : 'Draft — Cross-Check Before Use'}
                </span>
                <span className="text-xs font-medium tabular-nums" style={{ color: 'var(--cb-muted)' }}>
                  {userMrn ? `MRN: ${userMrn}` : `Plan ID: ${carePlan.id ? carePlan.id.slice(0, 10).toUpperCase() : 'CB-PLAN'}`}
                </span>
                {extractedDemographics && (
                  <>
                    <span style={{ color: '#9ab0a5' }}>&bull;</span>
                    <span className="text-xs font-semibold" style={{ color: 'var(--cb-muted)' }}>{extractedDemographics}</span>
                  </>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight" style={{ color: 'var(--cb-ink)' }}>
                {carePlan.patient_name || 'Patient'}
              </h1>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" style={{ color: 'var(--cb-muted)' }}>
                <span>
                  Primary Diagnosis: <strong className="font-bold" style={{ color: 'var(--cb-ink)' }}>{carePlan.diagnosis_summary}</strong>
                </span>
                {carePlan.primary_physician && (
                  <>
                    <span className="hidden sm:inline" style={{ color: '#9ab0a5' }}>&bull;</span>
                    <span className="inline-flex items-center gap-1">
                      <Stethoscope className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--cb-accent-text)' }} />
                      <span>{carePlan.primary_physician}</span>
                    </span>
                  </>
                )}
                {carePlan.hospital_name && (
                  <>
                    <span className="hidden sm:inline" style={{ color: '#9ab0a5' }}>&bull;</span>
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--cb-muted)' }} />
                      <span>{carePlan.hospital_name}</span>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start lg:self-center flex-wrap lg:flex-nowrap shrink-0">
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('validation')}
                className="cb-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--cb-accent-text)' }} />
                <span>Citation Review</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="cb-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--cb-muted)' }} />
              <span className="hidden sm:inline">Print Sheet</span>
            </button>
            <button
              type="button"
              onClick={onOpenQuestions}
              className="cb-btn-primary tactile-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>Doctor Visit Sheet ({safetyAudit.ambiguities_count})</span>
            </button>
          </div>
        </div>

        {/* Honest Photo OCR Draft Warning */}
        {isPhotoDraft && (
          <div
            role="status"
            className="p-3.5 flex items-start gap-2.5 text-xs"
            style={{ backgroundColor: '#fffbeb', border: '1px solid #d97706', color: '#78350f' }}
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: '#b45309' }} />
            <p className="leading-relaxed">
              <strong>
                Draft reading from photo
                {typeof carePlan.ocr_confidence === 'number' && carePlan.ocr_confidence > 0
                  ? ` (${carePlan.ocr_confidence}% OCR confidence)`
                  : ''}.
              </strong>{' '}
              Handwritten prescriptions can be misread. Cross-check what each medicine treats below against your original photo and medicine strip before taking anything.
            </p>
          </div>
        )}

        {/* Dynamic Today's Recovery Pulse Bar */}
        <div className="cb-panel-muted p-4 sm:p-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold" style={{ color: 'var(--cb-forest)' }}>
                  Today&rsquo;s Recovery Pulse
                </span>
                <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--cb-muted)' }}>
                  ({completedCount} of {totalCount} Tasks Logged)
                </span>
              </div>
              <div className="text-xs flex items-center gap-1.5" style={{ color: 'var(--cb-muted)' }}>
                {nextDueTask ? (
                  <>
                    <span className="w-2 h-2 inline-block shrink-0" style={{ backgroundColor: '#b45309' }} />
                    <span>Next Due: <strong className="font-bold" style={{ color: 'var(--cb-ink)' }}>{nextDueTask.title}</strong></span>
                  </>
                ) : (
                  <>
                    <span className="w-2 h-2 inline-block shrink-0" style={{ backgroundColor: 'var(--cb-accent-text)' }} />
                    <span className="font-bold" style={{ color: 'var(--cb-accent-text)' }}>All scheduled tasks for today completed.</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-4 min-w-[240px] sm:min-w-[320px]">
              <div className="flex-1 h-3 overflow-hidden" style={{ backgroundColor: '#c9d8d0' }}>
                <div
                  className="h-full transition-all duration-500 ease-out"
                  style={{ width: `${pulsePercent}%`, backgroundColor: 'var(--cb-forest)' }}
                />
              </div>
              <div className="text-right shrink-0">
                <span className="text-2xl font-extrabold tabular-nums" style={{ color: 'var(--cb-ink)' }}>{pulsePercent}%</span>
                <span className="block text-[11px] font-semibold" style={{ color: 'var(--cb-muted)' }}>Completed</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SPLIT-HORIZON WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (5 cols): What the Doctor Wrote — stays sticky beside right column */}
        <div className="lg:col-span-5 lg:sticky lg:top-[124px] lg:self-start space-y-5">
          <div className="cb-panel overflow-hidden">
            <div className="p-4 border-b flex items-center justify-between gap-2" style={{ backgroundColor: 'var(--cb-surface)', borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 shrink-0" style={{ color: 'var(--cb-accent-text)' }} />
                <span className="text-xs font-bold" style={{ color: 'var(--cb-ink)' }}>
                  What the Doctor Wrote
                </span>
              </div>

              <div className="flex items-center gap-1 p-0.5 text-xs font-bold" style={{ backgroundColor: '#ffffff', border: '1px solid var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={() => setLeftTab('visual')}
                  className="px-2.5 py-1 transition cursor-pointer"
                  style={{
                    backgroundColor: leftTab === 'visual' ? 'var(--cb-forest)' : 'transparent',
                    color: leftTab === 'visual' ? '#f4f7f5' : 'var(--cb-muted)'
                  }}
                >
                  Structured Slip
                </button>
                <button
                  type="button"
                  onClick={() => setLeftTab('raw_ocr')}
                  className="px-2.5 py-1 transition cursor-pointer"
                  style={{
                    backgroundColor: leftTab === 'raw_ocr' ? 'var(--cb-forest)' : 'transparent',
                    color: leftTab === 'raw_ocr' ? '#f4f7f5' : 'var(--cb-muted)'
                  }}
                >
                  Source Text
                </button>
              </div>
            </div>

            <div className="p-4">
              {leftTab === 'visual' ? (
                <div className="space-y-3">
                  {documentImageUrl && (
                    <div className="flex items-center justify-between text-xs pb-1">
                      <span className="font-medium" style={{ color: 'var(--cb-muted)' }}>Uploaded prescription scan</span>
                      <div className="flex items-center gap-1 text-xs font-bold p-0.5" style={{ backgroundColor: 'var(--cb-surface)' }}>
                        <button
                          type="button"
                          onClick={() => setVisualMode('photo')}
                          className="px-2 py-0.5 transition cursor-pointer"
                          style={{
                            backgroundColor: visualMode === 'photo' ? '#ffffff' : 'transparent',
                            color: visualMode === 'photo' ? 'var(--cb-ink)' : 'var(--cb-muted)'
                          }}
                        >
                          Photo
                        </button>
                        <button
                          type="button"
                          onClick={() => setVisualMode('slip')}
                          className="px-2 py-0.5 transition cursor-pointer"
                          style={{
                            backgroundColor: visualMode === 'slip' ? '#ffffff' : 'transparent',
                            color: visualMode === 'slip' ? 'var(--cb-ink)' : 'var(--cb-muted)'
                          }}
                        >
                          Digitized Slip
                        </button>
                      </div>
                    </div>
                  )}

                  {visualMode === 'photo' && documentImageUrl ? (
                    <div className="relative overflow-hidden max-h-[460px] flex items-center justify-center" style={{ backgroundColor: 'var(--cb-surface)', border: '1px solid var(--border-subtle)' }}>
                      <img
                        src={documentImageUrl}
                        alt="Scanned Prescription Document"
                        className="w-full object-contain max-h-[460px]"
                      />
                      <button
                        type="button"
                        onClick={() => setIsZoomModalOpen(true)}
                        className="cb-btn-primary absolute bottom-3 right-3 text-xs font-bold px-3 py-1.5 flex items-center gap-1.5 cursor-pointer"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                        <span>Enlarge &amp; Inspect</span>
                      </button>
                    </div>
                  ) : (
                    <div className="p-5 space-y-4 font-sans" style={{ backgroundColor: '#fafcfb', border: '1px solid #b8cbc1', color: 'var(--cb-ink)' }}>
                      <div className="border-b-2 pb-3 flex items-start justify-between gap-2" style={{ borderColor: 'var(--cb-forest)' }}>
                        <div>
                          <div className="flex items-center gap-1.5 font-bold text-base tracking-tight" style={{ color: 'var(--cb-forest)' }}>
                            <Stethoscope className="w-4 h-4 shrink-0" style={{ color: 'var(--cb-accent-text)' }} />
                            <span>{carePlan.primary_physician || 'Attending Physician'}</span>
                          </div>
                          <p className="text-xs mt-0.5" style={{ color: 'var(--cb-muted)' }}>
                            {carePlan.hospital_name || 'Clinical Care Facility'}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className={`${allMedsHumanValidated ? 'cb-badge-ok' : 'cb-badge-warn'} inline-block px-2 py-0.5 text-[11px] font-bold`}>
                            {allMedsHumanValidated ? 'Confirmed' : 'Draft Reading'}
                          </span>
                          {carePlan.discharge_date && (
                            <span className="block text-[11px] mt-1 tabular-nums" style={{ color: 'var(--cb-muted)' }}>
                              {carePlan.discharge_date}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs py-2.5 px-3" style={{ backgroundColor: 'var(--cb-surface)' }}>
                        <div>
                          <span className="block text-[11px] font-semibold" style={{ color: 'var(--cb-muted)' }}>Patient</span>
                          <span className="font-bold" style={{ color: 'var(--cb-ink)' }}>{carePlan.patient_name}</span>
                        </div>
                        <div>
                          <span className="block text-[11px] font-semibold" style={{ color: 'var(--cb-muted)' }}>Clinical Profile</span>
                          <span className="font-semibold" style={{ color: 'var(--cb-ink)' }}>{extractedDemographics || 'Outpatient / Post-Discharge'}</span>
                        </div>
                      </div>

                      <div className="text-xs">
                        <span className="text-[11px] font-bold" style={{ color: 'var(--cb-muted)' }}>Diagnosis</span>
                        <p className="text-sm font-bold mt-0.5" style={{ color: 'var(--cb-forest)' }}>
                          {carePlan.diagnosis_summary}
                        </p>
                      </div>

                      <div className="space-y-2.5 pt-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xl font-extrabold" style={{ color: 'var(--cb-forest)' }}>Rx</span>
                          <span className="text-xs" style={{ color: 'var(--cb-muted)' }}>Extracted Medications</span>
                        </div>
                        <div className="p-3.5 space-y-2.5 text-xs" style={{ backgroundColor: 'var(--cb-ground)', border: '1px solid var(--border-subtle)' }}>
                          {carePlan.medications.map((med, idx) => (
                            <div key={med.id || idx} className="flex items-start justify-between gap-2 border-b pb-2 last:border-0 last:pb-0" style={{ borderColor: 'var(--border-subtle)' }}>
                              <div>
                                <span className="font-bold" style={{ color: 'var(--cb-ink)' }}>
                                  {idx + 1}. {med.name}
                                </span>
                                <span className="block text-xs mt-0.5" style={{ color: 'var(--cb-muted)' }}>
                                  {med.dosage} &bull; {med.frequency}
                                </span>
                              </div>
                              {med.duration && (
                                <span className="cb-badge-ok px-2 py-0.5 text-[11px] font-bold shrink-0">
                                  {med.duration}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      {carePlan.restrictions && carePlan.restrictions.length > 0 && (
                        <div className="text-xs space-y-1 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                          <span className="text-[11px] font-bold" style={{ color: 'var(--cb-muted)' }}>
                            Precautions &amp; Advice
                          </span>
                          <ul className="list-disc list-inside text-xs space-y-0.5 leading-relaxed" style={{ color: 'var(--cb-ink)' }}>
                            {carePlan.restrictions.map(r => (
                              <li key={r.id}>{r.description}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div
                  className="p-4 font-mono text-xs leading-relaxed max-h-[460px] overflow-y-auto whitespace-pre-wrap select-all"
                  style={{ backgroundColor: 'var(--cb-forest-deep)', color: '#d4e6dd' }}
                >
                  {carePlan.raw_source_text}
                </div>
              )}
            </div>
          </div>

          {/* Pharmacopoeia Grounding Guard Box (Dynamic) */}
          <div className="cb-panel p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5" style={{ color: 'var(--cb-accent-text)' }} />
                <h3 className="text-sm font-bold" style={{ color: 'var(--cb-ink)' }}>
                  Pharmacopoeia Guard
                </h3>
              </div>
              <span className="cb-badge-ok px-2.5 py-0.5 text-xs font-bold tabular-nums">
                {safetyAudit.safety_score}% Safe
              </span>
            </div>

            <p className="text-xs leading-relaxed" style={{ color: 'var(--cb-muted)' }}>
              {safetyAudit.audit_notes?.[0] || 'Extracted compounds checked against clinical pharmacopoeia dosage limits and provenance rules.'}
            </p>

            {pcmSummary && (
              <div className="cb-panel-muted p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-bold" style={{ color: 'var(--cb-ink)' }}>Estimated Paracetamol / Day</span>
                  <span className="font-bold tabular-nums" style={{ color: pcmSummary.isSafe ? 'var(--cb-accent-text)' : '#78350f' }}>
                    {pcmSummary.estimatedMg.toLocaleString()} / 4,000 mg
                  </span>
                </div>
                <div className="w-full h-2.5 overflow-hidden" style={{ backgroundColor: '#c9d8d0' }}>
                  <div
                    className="h-full"
                    style={{
                      width: `${pcmSummary.pct}%`,
                      backgroundColor: pcmSummary.isSafe ? 'var(--cb-forest)' : '#b45309'
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs" style={{ color: 'var(--cb-muted)' }}>
                  <span className="tabular-nums">{pcmSummary.pct}% of 24h therapeutic cap</span>
                  <span className="font-bold flex items-center gap-1" style={{ color: pcmSummary.isSafe ? 'var(--cb-accent-text)' : '#78350f' }}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> {pcmSummary.isSafe ? 'Safe Limit' : 'Monitor Total'}
                  </span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="cb-panel-muted p-3">
                <span className="block text-[11px] font-semibold" style={{ color: 'var(--cb-muted)' }}>Open Ambiguity Flags</span>
                <span className="font-bold flex items-center gap-1 mt-0.5 tabular-nums" style={{ color: 'var(--cb-ink)' }}>
                  {safetyAudit.ambiguities_count === 0 ? (
                    <><Check className="w-3.5 h-3.5" style={{ color: 'var(--cb-accent-text)' }} /> 0 Open Flags</>
                  ) : (
                    <><AlertTriangle className="w-3.5 h-3.5" style={{ color: '#b45309' }} /> {safetyAudit.ambiguities_count} Flagged</>
                  )}
                </span>
              </div>
              <div className="cb-panel-muted p-3">
                <span className="block text-[11px] font-semibold" style={{ color: 'var(--cb-muted)' }}>Extraction Fidelity</span>
                <span className="font-bold tabular-nums mt-0.5 block" style={{ color: 'var(--cb-ink)' }}>
                  {avgConfidencePct} Mean
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (7 cols): What the Patient Must Do */}
        <div className="lg:col-span-7 space-y-6">
          {/* Medications Roster */}
          <div className="cb-panel p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-2">
                <Pill className="w-5 h-5" style={{ color: 'var(--cb-accent-text)' }} />
                <h2 className="text-base sm:text-lg font-bold" style={{ color: 'var(--cb-ink)' }}>
                  Prescribed Medications ({carePlan.medications.length})
                </h2>
              </div>
              <span className="text-xs" style={{ color: 'var(--cb-muted)' }}>Cross-check each medicine&rsquo;s illness use</span>
            </div>

            <div className="space-y-3">
              {carePlan.medications.map((med, index) => {
                const slots = getDosingSlots(med.frequency, med.is_prn);
                return (
                  <div
                    key={med.id || index}
                    className="p-4 space-y-3 transition-colors"
                    style={{ backgroundColor: '#ffffff', border: '1px solid var(--border-subtle)' }}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-base font-bold tracking-tight" style={{ color: 'var(--cb-ink)' }}>{med.name}</h4>
                          {med.is_prn && (
                            <span className="cb-badge-warn px-2 py-0.5 text-[11px] font-bold">
                              PRN
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold ${
                              med.diagnosis_mismatch_warning
                                ? 'bg-[#fef2f2] text-[#7f1d1d] border border-[#dc2626]'
                                : med.validation_status === 'FLAGGED_AMBIGUOUS' || med.needs_pharmacist_verification
                                  ? 'cb-badge-warn'
                                  : med.validation_status === 'HUMAN_VALIDATED'
                                    ? 'cb-badge-ok'
                                    : 'cb-badge-neutral'
                            }`}
                          >
                            {med.diagnosis_mismatch_warning ? (
                              <AlertTriangle className="w-3 h-3" style={{ color: '#b91c1c' }} />
                            ) : med.validation_status === 'FLAGGED_AMBIGUOUS' || med.needs_pharmacist_verification ? (
                              <AlertTriangle className="w-3 h-3" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3" />
                            )}
                            {med.diagnosis_mismatch_warning
                              ? 'Possible Mismatch'
                              : med.needs_pharmacist_verification || med.validation_status === 'FLAGGED_AMBIGUOUS'
                                ? 'Verify with Pharmacist'
                                : med.validation_status === 'HUMAN_VALIDATED'
                                  ? 'Confirmed'
                                  : 'Draft'}
                          </span>
                        </div>
                        {/* Grounded Illness Cross-Check Line */}
                        {med.treats_illness ? (
                          <div className="pt-1 text-xs leading-relaxed" style={{ color: 'var(--cb-ink)' }}>
                            <span className="font-bold" style={{ color: 'var(--cb-forest)' }}>Used for: </span>
                            <span>{med.treats_illness}</span>
                            {med.drug_info_source && (
                              <span className="ml-2 text-[11px] font-semibold" style={{ color: 'var(--cb-muted)' }}>
                                ({med.drug_info_source})
                              </span>
                            )}
                          </div>
                        ) : med.purpose && med.purpose !== 'Therapeutic prescription' ? (
                          <p className="text-xs" style={{ color: 'var(--cb-muted)' }}>{med.purpose}</p>
                        ) : (
                          <p className="text-xs font-semibold pt-1" style={{ color: '#78350f' }}>
                            Used for: Not found in our medicine reference &mdash; ask your pharmacist to confirm this medicine.
                          </p>
                        )}
                      </div>
                      <span className="cb-badge-neutral inline-block px-2.5 py-1 text-xs font-bold tabular-nums self-start sm:shrink-0" style={{ color: 'var(--cb-ink)' }}>
                        {med.dosage}
                      </span>
                    </div>

                    {/* Diagnosis vs Medicine Illness Mismatch Warning */}
                    {med.diagnosis_mismatch_warning && (
                      <div
                        role="alert"
                        className="p-3 text-xs flex items-start gap-2 leading-relaxed"
                        style={{ backgroundColor: '#fef2f2', border: '1px solid #dc2626', color: '#7f1d1d' }}
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: '#b91c1c' }} />
                        <span>{med.diagnosis_mismatch_warning}</span>
                      </div>
                    )}

                    {/* Safety / Key Warning from FDA Label or Reference */}
                    {med.key_warning && !med.diagnosis_mismatch_warning && (
                      <div className="p-2.5 text-xs flex items-start gap-2 leading-relaxed" style={{ backgroundColor: '#fffbeb', border: '1px solid #d97706', color: '#78350f' }}>
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: '#b45309' }} />
                        <span><strong>Key warning:</strong> {med.key_warning}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
                      <span className="font-bold" style={{ color: 'var(--cb-ink)' }}>Schedule:</span>
                      {slots.length === 0 ? (
                        <span className="italic" style={{ color: 'var(--cb-muted)' }}>
                          Not specified on prescription
                        </span>
                      ) : (
                        slots.map((slot, sIdx) => (
                          <span
                            key={sIdx}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold"
                            style={{ backgroundColor: 'var(--cb-ground)', color: 'var(--cb-forest)', border: '1px solid var(--border-subtle)' }}
                          >
                            {slot.period === 'morning' && <Sun className="w-3 h-3" style={{ color: '#b45309' }} />}
                            {slot.period === 'afternoon' && <Sunset className="w-3 h-3" style={{ color: '#b45309' }} />}
                            {slot.period === 'night' && <Moon className="w-3 h-3" style={{ color: 'var(--cb-forest)' }} />}
                            {slot.label}
                          </span>
                        ))
                      )}
                    </div>

                    {med.special_instructions && (
                      <div className="cb-panel-muted p-2.5 text-xs flex items-start gap-2" style={{ color: 'var(--cb-muted)' }}>
                        <Info className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--cb-accent-text)' }} />
                        <span>{med.special_instructions}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive Today's Checklist */}
          <div className="cb-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div>
                <h3 className="text-base sm:text-lg font-bold flex items-center gap-2" style={{ color: 'var(--cb-ink)' }}>
                  <Activity className="w-5 h-5" style={{ color: 'var(--cb-accent-text)' }} />
                  <span>Today&rsquo;s Action Checklist</span>
                </h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--cb-muted)' }}>
                  Click any dose or monitoring item to log completion in real time.
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 text-xs font-bold self-start sm:self-auto" style={{ backgroundColor: 'var(--cb-surface)' }}>
                {(['ALL', 'MORNING', 'AFTERNOON', 'BEDTIME'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setChecklistFilter(tab)}
                    className="px-2.5 py-1 transition cursor-pointer"
                    style={{
                      backgroundColor: checklistFilter === tab ? 'var(--cb-forest)' : 'transparent',
                      color: checklistFilter === tab ? '#f4f7f5' : 'var(--cb-muted)'
                    }}
                  >
                    {tab === 'ALL' ? `All (${medicationTasks.length})` : tab.charAt(0) + tab.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              {filteredTasks.length === 0 ? (
                <div className="cb-panel-muted p-6 text-center text-xs" style={{ color: 'var(--cb-muted)' }}>
                  No tasks scheduled in this time window.
                </div>
              ) : (
                filteredTasks.map((task) => {
                  const isCompleted = getTaskStatus(task) === 'COMPLETED';
                  return (
                    <button
                      type="button"
                      key={task.id}
                      onClick={() => handleToggleTask(task)}
                      className="w-full text-left group flex items-start gap-3.5 p-4 transition-colors cursor-pointer"
                      style={{
                        backgroundColor: isCompleted ? 'var(--cb-surface)' : '#ffffff',
                        border: `1px solid ${isCompleted ? '#b8cbc1' : 'var(--border-subtle)'}`
                      }}
                    >
                      <div className="mt-0.5 shrink-0">
                        <div
                          className="w-5 h-5 flex items-center justify-center border transition-colors"
                          style={{
                            backgroundColor: isCompleted ? 'var(--cb-forest)' : '#ffffff',
                            borderColor: isCompleted ? 'var(--cb-forest)' : '#8aa398',
                            color: isCompleted ? '#34d399' : 'transparent'
                          }}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <h4
                            className={`text-sm font-bold tracking-tight ${isCompleted ? 'line-through' : ''}`}
                            style={{ color: isCompleted ? 'var(--cb-muted)' : 'var(--cb-ink)' }}
                          >
                            {task.title}
                          </h4>
                          <span className="cb-badge-neutral text-[11px] font-bold px-2 py-0.5">
                            {task.time_of_day.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--cb-muted)' }}>
                          {task.description}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Recovery Milestones (Driven by real Timeline & Appointments) */}
          <div className="cb-panel p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5" style={{ color: 'var(--cb-accent-text)' }} />
                <h3 className="text-base sm:text-lg font-bold" style={{ color: 'var(--cb-ink)' }}>
                  Recovery Milestones &amp; Follow-Ups
                </h3>
              </div>
              <span className="cb-badge-neutral px-2 py-0.5 text-xs font-bold tabular-nums">
                {carePlan.appointments.length} Follow-Up(s)
              </span>
            </div>

            <div className="space-y-3">
              {timeline.length > 0 ? (
                timeline.map((bucket, idx) => (
                  <div
                    key={bucket.phase}
                    className="flex items-start gap-3 p-3.5"
                    style={{
                      backgroundColor: idx === 0 ? 'var(--cb-surface)' : '#ffffff',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    <div
                      className="w-7 h-7 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5 tabular-nums"
                      style={{
                        backgroundColor: idx === 0 ? 'var(--cb-forest)' : 'var(--cb-teal-tint)',
                        color: idx === 0 ? '#f4f7f5' : 'var(--cb-ink)'
                      }}
                    >
                      {idx + 1}
                    </div>
                    <div className="flex-1">
                      <span className="font-bold text-xs block" style={{ color: 'var(--cb-ink)' }}>{bucket.phase}</span>
                      <ul className="text-xs mt-1 space-y-1" style={{ color: 'var(--cb-muted)' }}>
                        {bucket.events.map(evt => (
                          <li key={evt.id}>
                            <strong style={{ color: 'var(--cb-ink)' }}>{evt.title}</strong> ({evt.timeframe}) &mdash; {evt.details}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ))
              ) : (
                carePlan.appointments.map((apt, idx) => (
                  <div key={apt.id || idx} className="flex items-start gap-3 p-3.5" style={{ backgroundColor: '#ffffff', border: '1px solid var(--border-subtle)' }}>
                    <div className="w-7 h-7 font-bold text-xs flex items-center justify-center shrink-0 tabular-nums" style={{ backgroundColor: 'var(--cb-forest)', color: '#f4f7f5' }}>
                      {idx + 1}
                    </div>
                    <div>
                      <span className="font-bold text-xs block" style={{ color: 'var(--cb-ink)' }}>
                        {apt.provider_name} ({apt.timeframe_description})
                      </span>
                      <p className="text-xs mt-1" style={{ color: 'var(--cb-muted)' }}>{apt.purpose}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Red Flag Emergency Symptoms (Deep Forest Protocol Panel matching Landing Red Flags tone) */}
          {carePlan.red_flags && carePlan.red_flags.length > 0 && (
            <div className="p-5 sm:p-6 space-y-4 cb-motif-frame" style={{ backgroundColor: 'var(--cb-forest)', color: '#f4f7f5' }}>
              <div className="flex items-center gap-2.5">
                <AlertOctagon className="w-6 h-6 shrink-0" style={{ color: 'var(--cb-amber)' }} />
                <div>
                  <h4 className="font-bold text-base text-white tracking-tight">
                    Red Flag Emergency Symptoms &mdash; Immediate Protocol
                  </h4>
                  <p className="text-xs" style={{ color: '#cde2d8' }}>
                    Seek emergency medical evaluation if any of these warning signs appear:
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {carePlan.red_flags.map((rf) => (
                  <div key={rf.id} className="p-3.5 text-xs flex items-start gap-2.5" style={{ backgroundColor: 'var(--cb-forest-mid)' }}>
                    <span className="w-2 h-2 mt-1.5 shrink-0" style={{ backgroundColor: 'var(--cb-amber)' }} />
                    <div>
                      <strong className="text-white block">{rf.symptom}</strong>
                      <span className="text-xs" style={{ color: '#cde2d8' }}>{rf.action_required}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Lightbox Zoom Modal */}
      {isZoomModalOpen && documentImageUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(7, 25, 19, 0.85)' }}
          onClick={() => setIsZoomModalOpen(false)}
        >
          <div
            className="cb-panel max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b flex items-center justify-between" style={{ backgroundColor: 'var(--cb-surface)', borderColor: 'var(--border-subtle)' }}>
              <span className="text-xs font-bold flex items-center gap-2" style={{ color: 'var(--cb-ink)' }}>
                <Eye className="w-4 h-4" style={{ color: 'var(--cb-accent-text)' }} />
                Original Prescription Inspection
              </span>
              <button
                type="button"
                onClick={() => setIsZoomModalOpen(false)}
                className="p-1 cursor-pointer"
                style={{ color: 'var(--cb-muted)' }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-auto flex items-center justify-center" style={{ backgroundColor: 'var(--cb-ground)' }}>
              <img
                src={documentImageUrl}
                alt="Enlarged Prescription Slip"
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CarePlanView;
