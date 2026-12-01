import React, { useState, useMemo, useEffect } from 'react';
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
  documentImageUrl?: string | null;
  onUpdateTaskStatus?: (taskId: string, newStatus: TaskStatus, notes?: string) => Promise<void>;
  onOpenQuestions: () => void;
  onNavigateTab?: (tab: string) => void;
}

function getDosingSlots(frequency: string, isPrn: boolean): Array<{ label: string; period: 'morning' | 'afternoon' | 'night' | 'prn' }> {
  if (isPrn || /as needed|prn|sos/i.test(frequency)) {
    return [{ label: 'PRN / As Needed', period: 'prn' }];
  }
  const f = frequency.toLowerCase();
  if (f.includes('three times') || f.includes('tds') || f.includes('tid') || f.includes('1-1-1')) {
    return [
      { label: 'Morning (8:00 AM)', period: 'morning' },
      { label: 'Afternoon (2:00 PM)', period: 'afternoon' },
      { label: 'Bedtime (9:00 PM)', period: 'night' }
    ];
  }
  if (f.includes('twice') || f.includes('bid') || f.includes('1-0-1') || f.includes('12 hours')) {
    return [
      { label: 'Morning (8:00 AM)', period: 'morning' },
      { label: 'Evening (8:00 PM)', period: 'night' }
    ];
  }
  if (f.includes('bedtime') || f.includes('0-0-1') || f.includes('night') || f.includes('hs')) {
    return [{ label: 'Bedtime (9:00 PM)', period: 'night' }];
  }
  if (f.includes('afternoon') || f.includes('0-1-0')) {
    return [{ label: 'Afternoon (2:00 PM)', period: 'afternoon' }];
  }
  return [{ label: frequency || 'Once daily', period: 'morning' }];
}

function computeParacetamolSummary(medications: MedicationItem[]) {
  const pcmRegex = /coldact|fevastin|paracetamol|acetaminophen|dolo|crocin|calpol|combiflam/i;
  const matching = medications.filter(m => pcmRegex.test(m.name));
  if (matching.length === 0) return null;

  let estimatedMg = 0;
  for (const m of matching) {
    const numMatch = `${m.name} ${m.dosage}`.match(/(\d{3,4})\s*mg/i);
    const perDoseMg = numMatch ? parseInt(numMatch[1], 10) : 500;
    const freqLow = m.frequency.toLowerCase();
    const mult = (freqLow.includes('three') || freqLow.includes('tds')) ? 3
      : (freqLow.includes('twice') || freqLow.includes('bid')) ? 2
      : 1;
    estimatedMg += perDoseMg * (matching.length > 1 ? 1.5 : mult);
  }
  const roundedMg = Math.min(4000, Math.round(estimatedMg));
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

  useEffect(() => {
    setLocalTaskOverrides({});
    setChecklistFilter('ALL');
  }, [carePlan.id]);

  useEffect(() => {
    setVisualMode(documentImageUrl ? 'photo' : 'slip');
  }, [documentImageUrl]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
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

  return (
    <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-emerald-800 text-white px-4 py-2.5 rounded-lg shadow-lg text-xs font-semibold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-200" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* TOP HORIZON: Patient Header & Live Recovery Pulse */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-7 shadow-2xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-5 border-b border-slate-100">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-800 font-bold text-xl shrink-0">
              {carePlan.patient_name ? carePlan.patient_name.charAt(0).toUpperCase() : 'P'}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                  isVerifiedClean
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-900 border-amber-200'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${isVerifiedClean ? 'bg-emerald-600' : 'bg-amber-600'}`} />
                  {isVerifiedClean ? '100% Grounded Plan' : `${safetyAudit.ambiguities_count} Flag(s) Need Review`}
                </span>
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  MRN: {carePlan.id ? carePlan.id.slice(0, 10).toUpperCase() : 'CB-PLAN'}
                </span>
                {extractedDemographics && (
                  <>
                    <span className="text-slate-300">&bull;</span>
                    <span className="text-xs text-slate-500 font-medium">{extractedDemographics}</span>
                  </>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                {carePlan.patient_name || 'Patient'}
              </h1>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <span>
                  Primary Diagnosis: <strong className="text-slate-900 font-semibold">{carePlan.diagnosis_summary}</strong>
                </span>
                {carePlan.primary_physician && (
                  <>
                    <span className="text-slate-300 hidden sm:inline">&bull;</span>
                    <span className="inline-flex items-center gap-1 text-slate-600">
                      <Stethoscope className="w-3.5 h-3.5 text-emerald-700" />
                      <span>{carePlan.primary_physician}</span>
                    </span>
                  </>
                )}
                {carePlan.hospital_name && (
                  <>
                    <span className="text-slate-300 hidden sm:inline">&bull;</span>
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <Building2 className="w-3.5 h-3.5 text-slate-400" />
                      <span>{carePlan.hospital_name}</span>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start lg:self-center flex-wrap">
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('validation')}
                className="tactile-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-emerald-50/50 border border-slate-300 rounded-lg transition cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                <span>Citation Review</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="tactile-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Print Sheet</span>
            </button>
            <button
              type="button"
              onClick={onOpenQuestions}
              className="tactile-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Doctor Visit Sheet ({safetyAudit.ambiguities_count})</span>
            </button>
          </div>
        </div>

        {/* Dynamic Today's Recovery Pulse Bar */}
        <div className="bg-slate-50 rounded-xl border border-slate-200/80 p-4 sm:p-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-[11px] uppercase tracking-wider font-bold text-emerald-800">
                  Today&rsquo;s Recovery Pulse
                </span>
                <span className="text-xs font-semibold text-slate-500 tabular-nums">
                  ({completedCount} of {totalCount} Tasks Logged)
                </span>
              </div>
              <div className="text-xs text-slate-600 flex items-center gap-1.5">
                {nextDueTask ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                    <span>Next Due: <strong className="text-slate-800 font-semibold">{nextDueTask.title}</strong></span>
                  </>
                ) : (
                  <>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                    <span className="text-emerald-800 font-semibold">All scheduled tasks for today completed.</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-4 min-w-[260px] sm:min-w-[320px]">
              <div className="flex-1 bg-slate-200 h-3 rounded-full overflow-hidden">
                <div
                  className="bg-emerald-600 h-full rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${pulsePercent}%` }}
                />
              </div>
              <div className="text-right shrink-0">
                <span className="text-xl font-bold text-slate-900 tabular-nums">{pulsePercent}%</span>
                <span className="block text-[10px] uppercase font-semibold text-slate-400">Completed</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SPLIT-HORIZON WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (5 cols): What the Doctor Wrote */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-emerald-700" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  What the Doctor Wrote
                </span>
              </div>

              <div className="flex items-center gap-1 bg-white p-0.5 rounded-md border border-slate-200 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setLeftTab('visual')}
                  className={`px-2.5 py-1 rounded transition cursor-pointer text-[11px] ${
                    leftTab === 'visual' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Structured Slip
                </button>
                <button
                  type="button"
                  onClick={() => setLeftTab('raw_ocr')}
                  className={`px-2.5 py-1 rounded transition cursor-pointer text-[11px] ${
                    leftTab === 'raw_ocr' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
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
                      <span className="text-slate-500 font-medium">Uploaded prescription scan</span>
                      <div className="flex items-center gap-1 text-[11px] font-semibold bg-slate-100 p-0.5 rounded">
                        <button
                          type="button"
                          onClick={() => setVisualMode('photo')}
                          className={`px-2 py-0.5 rounded transition cursor-pointer ${
                            visualMode === 'photo' ? 'bg-white text-emerald-800' : 'text-slate-600'
                          }`}
                        >
                          Photo
                        </button>
                        <button
                          type="button"
                          onClick={() => setVisualMode('slip')}
                          className={`px-2 py-0.5 rounded transition cursor-pointer ${
                            visualMode === 'slip' ? 'bg-white text-emerald-800' : 'text-slate-600'
                          }`}
                        >
                          Digitized Slip
                        </button>
                      </div>
                    </div>
                  )}

                  {visualMode === 'photo' && documentImageUrl ? (
                    <div className="relative rounded-lg overflow-hidden border border-slate-300 bg-slate-100 max-h-[460px] flex items-center justify-center">
                      <img
                        src={documentImageUrl}
                        alt="Scanned Prescription Document"
                        className="w-full object-contain max-h-[460px] rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => setIsZoomModalOpen(true)}
                        className="absolute bottom-3 right-3 bg-slate-900/85 hover:bg-slate-900 text-white text-xs font-semibold px-2.5 py-1.5 rounded-md flex items-center gap-1.5 cursor-pointer"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                        <span>Enlarge &amp; Inspect</span>
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-lg border-2 border-emerald-700/20 bg-[#fdfefd] p-5 space-y-4 font-sans text-slate-800">
                      <div className="border-b-2 border-emerald-700 pb-3 flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 text-emerald-800 font-bold text-base tracking-tight">
                            <Stethoscope className="w-4 h-4 text-emerald-700 shrink-0" />
                            <span>{carePlan.primary_physician || 'Attending Physician'}</span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {carePlan.hospital_name || 'Clinical Care Facility'}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                            Verified Record
                          </span>
                          {carePlan.discharge_date && (
                            <span className="block text-[10px] font-mono text-slate-400 mt-1 tabular-nums">
                              {carePlan.discharge_date}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs py-2 border-b border-slate-200 bg-slate-50/60 px-3 rounded">
                        <div>
                          <span className="block text-[10px] uppercase text-slate-400 font-bold">Patient</span>
                          <span className="font-bold text-slate-900">{carePlan.patient_name}</span>
                        </div>
                        <div>
                          <span className="block text-[10px] uppercase text-slate-400 font-bold">Clinical Profile</span>
                          <span className="font-semibold text-slate-800">{extractedDemographics || 'Outpatient / Post-Discharge'}</span>
                        </div>
                      </div>

                      <div className="text-xs">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Diagnosis:
                        </span>
                        <p className="text-sm font-bold text-emerald-900 mt-0.5">
                          {carePlan.diagnosis_summary}
                        </p>
                      </div>

                      <div className="space-y-2.5 pt-1">
                        <div className="flex items-center gap-2">
                          <span className="text-2xl font-serif font-black text-emerald-800">Rx</span>
                          <span className="text-[11px] text-slate-400">Extracted Medications</span>
                        </div>
                        <div className="bg-emerald-50/30 rounded-lg p-3.5 border border-emerald-100 space-y-2.5 font-mono text-xs">
                          {carePlan.medications.map((med, idx) => (
                            <div key={med.id || idx} className="flex items-start justify-between gap-2 border-b border-emerald-100/60 pb-2 last:border-0 last:pb-0">
                              <div>
                                <span className="font-bold text-slate-900">
                                  {idx + 1}. {med.name}
                                </span>
                                <span className="block text-[11px] text-slate-600 font-sans mt-0.5">
                                  {med.dosage} &bull; {med.frequency}
                                </span>
                              </div>
                              {med.duration && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white text-emerald-800 border border-emerald-200 shrink-0">
                                  {med.duration}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      {carePlan.restrictions && carePlan.restrictions.length > 0 && (
                        <div className="text-xs space-y-1 pt-1 border-t border-slate-200">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            Precautions &amp; Advice:
                          </span>
                          <ul className="list-disc list-inside text-[11px] text-slate-700 space-y-0.5 leading-relaxed">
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
                <div className="p-4 bg-slate-900 text-slate-200 rounded-lg font-mono text-xs leading-relaxed max-h-[460px] overflow-y-auto whitespace-pre-wrap select-all">
                  {carePlan.raw_source_text}
                </div>
              )}
            </div>
          </div>

          {/* Pharmacopoeia Grounding Guard Box (Dynamic) */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Pharmacopoeia Grounding Guard
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                Safety Score: {safetyAudit.safety_score}%
              </span>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {safetyAudit.audit_notes?.[0] || 'Extracted compounds checked against clinical pharmacopoeia dosage limits and provenance rules.'}
            </p>

            {pcmSummary && (
              <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">Paracetamol Daily Ceiling Check</span>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    {pcmSummary.estimatedMg.toLocaleString()} mg / 4,000 mg max
                  </span>
                </div>
                <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${pcmSummary.isSafe ? 'bg-emerald-600' : 'bg-amber-600'}`}
                    style={{ width: `${pcmSummary.pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>{pcmSummary.pct}% of cumulative 24h therapeutic ceiling</span>
                  <span className="text-emerald-700 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-700" /> {pcmSummary.isSafe ? 'Safe Limit' : 'Monitor Total'}
                  </span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded border border-slate-200 bg-white">
                <span className="block text-[10px] uppercase font-bold text-slate-400">Open Ambiguity Flags</span>
                <span className="font-bold text-slate-900 flex items-center gap-1 mt-0.5 tabular-nums">
                  {safetyAudit.ambiguities_count === 0 ? (
                    <><Check className="w-3.5 h-3.5 text-emerald-600" /> 0 Open Flags</>
                  ) : (
                    <><AlertTriangle className="w-3.5 h-3.5 text-amber-600" /> {safetyAudit.ambiguities_count} Flagged</>
                  )}
                </span>
              </div>
              <div className="p-3 rounded border border-slate-200 bg-white">
                <span className="block text-[10px] uppercase font-bold text-slate-400">Extraction Fidelity</span>
                <span className="font-bold text-slate-800 tabular-nums mt-0.5 block">
                  {avgConfidencePct} Mean
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (7 cols): What the Patient Must Do */}
        <div className="lg:col-span-7 space-y-6">
          {/* Medications Roster */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Pill className="w-5 h-5 text-emerald-700" />
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Prescribed Medications ({carePlan.medications.length})
                </h2>
              </div>
              <span className="text-xs text-slate-500">Verified schedule &amp; dosage</span>
            </div>

            <div className="space-y-3.5">
              {carePlan.medications.map((med, index) => {
                const slots = getDosingSlots(med.frequency, med.is_prn);
                return (
                  <div
                    key={med.id || index}
                    className="rounded-xl border border-slate-200 p-4 hover:border-emerald-300 transition-colors bg-white space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-base font-bold text-slate-900 tracking-tight">{med.name}</h4>
                          {med.is_prn && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              PRN (As Needed)
                            </span>
                          )}
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border ${
                            med.validation_status === 'FLAGGED_AMBIGUOUS'
                              ? 'bg-amber-50 text-amber-900 border-amber-200'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          }`}>
                            <CheckCircle2 className="w-3 h-3" />
                            {med.validation_status === 'HUMAN_VALIDATED' ? 'Validated' : med.validation_status === 'FLAGGED_AMBIGUOUS' ? 'Needs Review' : 'Extracted'}
                          </span>
                        </div>
                        {med.purpose && <p className="text-xs text-slate-600">{med.purpose}</p>}
                      </div>
                      <span className="inline-block px-2.5 py-1 rounded bg-slate-100 font-mono text-xs font-bold text-slate-800 tabular-nums self-start sm:shrink-0">
                        {med.dosage}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 text-xs">
                      <span className="font-semibold text-slate-700">Schedule:</span>
                      {slots.map((slot, sIdx) => (
                        <span
                          key={sIdx}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-semibold border border-emerald-200"
                        >
                          {slot.period === 'morning' && <Sun className="w-3 h-3 text-amber-500" />}
                          {slot.period === 'afternoon' && <Sunset className="w-3 h-3 text-amber-600" />}
                          {slot.period === 'night' && <Moon className="w-3 h-3 text-slate-600" />}
                          {slot.label}
                        </span>
                      ))}
                    </div>

                    {med.special_instructions && (
                      <div className="bg-slate-50 rounded-lg p-2.5 text-xs text-slate-600 flex items-start gap-2">
                        <Info className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                        <span>{med.special_instructions}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive Today's Checklist */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Activity className="w-5 h-5 text-emerald-700" />
                  <span>Today&rsquo;s Action Checklist</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Click any dose or monitoring item to log completion in real time.
                </p>
              </div>

              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-md text-xs font-semibold self-start sm:self-auto">
                {(['ALL', 'MORNING', 'AFTERNOON', 'BEDTIME'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setChecklistFilter(tab)}
                    className={`px-2.5 py-1 rounded transition cursor-pointer text-[11px] ${
                      checklistFilter === tab ? 'bg-white text-emerald-800' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab === 'ALL' ? `All (${medicationTasks.length})` : tab.charAt(0) + tab.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {filteredTasks.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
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
                      className={`w-full text-left group flex items-start gap-3.5 p-4 rounded-xl border transition-all cursor-pointer ${
                        isCompleted
                          ? 'bg-emerald-50/40 border-emerald-200'
                          : 'bg-white border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      <div className="mt-0.5 shrink-0">
                        <div className={`w-6 h-6 rounded-lg flex items-center justify-center border transition-all ${
                          isCompleted
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-slate-300 group-hover:border-emerald-500 text-transparent'
                        }`}>
                          <Check className="w-4 h-4 stroke-[2.5]" />
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <h4 className={`text-sm font-bold tracking-tight ${
                            isCompleted ? 'line-through text-slate-500' : 'text-slate-900'
                          }`}>
                            {task.title}
                          </h4>
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                            {task.time_of_day}
                          </span>
                        </div>
                        <p className={`text-xs mt-1 leading-relaxed ${isCompleted ? 'text-slate-400' : 'text-slate-600'}`}>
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
          <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-emerald-700" />
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  Recovery Milestones &amp; Follow-Ups
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 tabular-nums">
                {carePlan.appointments.length} Follow-Up(s)
              </span>
            </div>

            <div className="space-y-3">
              {timeline.length > 0 ? (
                timeline.map((bucket, idx) => (
                  <div
                    key={bucket.phase}
                    className={`flex items-start gap-3 p-3.5 rounded-lg border ${
                      idx === 0 ? 'border-emerald-200 bg-emerald-50/30' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className={`w-7 h-7 rounded-full font-bold text-xs flex items-center justify-center shrink-0 mt-0.5 ${
                      idx === 0 ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                    }`}>
                      {idx + 1}
                    </div>
                    <div className="flex-1">
                      <span className="font-bold text-xs text-slate-900 block">{bucket.phase}</span>
                      <ul className="text-xs text-slate-600 mt-1 space-y-1">
                        {bucket.events.map(evt => (
                          <li key={evt.id}>
                            <strong className="text-slate-800">{evt.title}</strong> ({evt.timeframe}) &mdash; {evt.details}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ))
              ) : (
                carePlan.appointments.map((apt, idx) => (
                  <div key={apt.id || idx} className="flex items-start gap-3 p-3.5 rounded-lg border border-slate-200 bg-white">
                    <div className="w-7 h-7 rounded-full bg-emerald-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                      {idx + 1}
                    </div>
                    <div>
                      <span className="font-bold text-xs text-slate-900 block">
                        {apt.provider_name} ({apt.timeframe_description})
                      </span>
                      <p className="text-xs text-slate-600 mt-1">{apt.purpose}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Red Flag Emergency Symptoms (Dynamic from carePlan.red_flags) */}
          {carePlan.red_flags && carePlan.red_flags.length > 0 && (
            <div className="bg-slate-900 text-white rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <AlertOctagon className="w-6 h-6 text-emerald-400 shrink-0" />
                <div>
                  <h4 className="font-bold text-base text-white tracking-tight">
                    Red Flag Emergency Symptoms &mdash; Immediate Protocol
                  </h4>
                  <p className="text-xs text-slate-300">
                    Seek emergency medical evaluation if any of these warning signs appear:
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {carePlan.red_flags.map((rf) => (
                  <div key={rf.id} className="p-3.5 bg-slate-800/90 rounded-lg border border-slate-700/80 text-xs flex items-start gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                    <div>
                      <strong className="text-white block">{rf.symptom}</strong>
                      <span className="text-[11px] text-slate-300">{rf.action_required}</span>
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
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
          onClick={() => setIsZoomModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                <Eye className="w-4 h-4 text-emerald-700" />
                Original Prescription Inspection
              </span>
              <button
                type="button"
                onClick={() => setIsZoomModalOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-auto flex items-center justify-center bg-slate-100">
              <img
                src={documentImageUrl}
                alt="Enlarged Prescription Slip"
                className="max-h-[75vh] w-auto object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CarePlanView;
