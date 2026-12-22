import React, { useState, useRef, useEffect } from 'react';
import { 
  CheckCircle2, 
  AlertTriangle, 
  Edit3, 
  Quote, 
  ShieldCheck, 
  X,
  Clock,
  Pill,
  Calendar,
  ListTodo,
  ArrowRight,
  FileText,
  Search,
  Check,
  Sparkles,
  ExternalLink,
  ChevronRight
} from 'lucide-react';
import { CarePlan, SafetyAuditResult, ValidationStatus } from '../types';

interface ValidationReviewProps {
  carePlan: CarePlan;
  safetyAudit: SafetyAuditResult;
  documentImageUrl?: string | null;
  onValidateItem: (
    itemType: 'medication' | 'appointment' | 'task',
    itemId: string,
    newStatus: ValidationStatus,
    updatedFields?: Record<string, any>,
    clarificationNote?: string
  ) => Promise<void>;
  onProceedToCarePlan: () => void;
}

export const ValidationReview: React.FC<ValidationReviewProps> = ({
  carePlan,
  safetyAudit,
  documentImageUrl,
  onValidateItem,
  onProceedToCarePlan
}) => {
  const [activeCategory, setActiveCategory] = useState<'medications' | 'appointments' | 'tasks'>('medications');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Record<string, any>>({});
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [selectedSnippet, setSelectedSnippet] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'FLAGGED' | 'VALIDATED'>('ALL');
  const [isConfirmingAll, setIsConfirmingAll] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const documentTextRef = useRef<HTMLDivElement>(null);
  const highlightRef = useRef<HTMLElement>(null);

  // Auto-scroll to highlight when selectedSnippet changes
  useEffect(() => {
    if (selectedSnippet && highlightRef.current && documentTextRef.current) {
      highlightRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });
    }
  }, [selectedSnippet]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const startEdit = (item: any) => {
    setEditingItemId(item.id);
    setEditForm({ ...item });
  };

  const cancelEdit = () => {
    setEditingItemId(null);
    setEditForm({});
  };

  const saveEdit = async (itemType: 'medication' | 'appointment' | 'task') => {
    if (!editingItemId) return;
    await onValidateItem(
      itemType,
      editingItemId,
      'HUMAN_VALIDATED',
      editForm,
      itemType === 'medication' ? undefined : editForm.clarification_note
    );
    showToast(`Updated and validated ${editForm.name || editForm.title || 'item'}.`);
    setEditingItemId(null);
    setEditForm({});
  };

  const handleConfirmAll = async () => {
    setIsConfirmingAll(true);
    try {
      // Validate all medications that are not yet validated
      for (const med of carePlan.medications) {
        if (med.validation_status !== 'HUMAN_VALIDATED') {
          await onValidateItem('medication', med.id, 'HUMAN_VALIDATED');
        }
      }
      for (const task of carePlan.tasks) {
        if (task.validation_status !== 'HUMAN_VALIDATED') {
          await onValidateItem('task', task.id, 'HUMAN_VALIDATED');
        }
      }
      for (const apt of carePlan.appointments) {
        if (apt.validation_status !== 'HUMAN_VALIDATED') {
          await onValidateItem('appointment', apt.id, 'HUMAN_VALIDATED');
        }
      }
      showToast('All extracted items verified and confirmed!');
    } finally {
      setIsConfirmingAll(false);
    }
  };

  const selectItemForGrounding = (itemId: string, snippet?: string) => {
    setSelectedItemId(itemId);
    setSelectedSnippet(snippet || null);
  };

  // Render raw document with highlighted snippet
  const renderDocumentWithHighlight = () => {
    const raw = carePlan.raw_source_text || '';
    if (!selectedSnippet || !raw.toLowerCase().includes(selectedSnippet.toLowerCase().trim())) {
      return (
        <span className="text-[#243d33] whitespace-pre-wrap">{raw}</span>
      );
    }

    const cleanSnippet = selectedSnippet.trim();
    const idx = raw.toLowerCase().indexOf(cleanSnippet.toLowerCase());
    if (idx === -1) {
      return <span className="text-[#243d33] whitespace-pre-wrap">{raw}</span>;
    }

    const before = raw.slice(0, idx);
    const match = raw.slice(idx, idx + cleanSnippet.length);
    const after = raw.slice(idx + cleanSnippet.length);

    return (
      <span className="text-[#243d33] whitespace-pre-wrap">
        {before}
        <mark
          ref={highlightRef}
          className="citation-highlight bg-emerald-100 text-emerald-950 font-semibold border border-emerald-300 rounded px-1"
        >
          {match}
        </mark>
        {after}
      </span>
    );
  };

  const renderBadge = (status: ValidationStatus) => {
    switch (status) {
      case 'HUMAN_VALIDATED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[#e6eee9] text-emerald-800 border border-[#b8cbc1]">
            <CheckCircle2 className="w-3 h-3 text-[#065f46]" />
            Verified
          </span>
        );
      case 'FLAGGED_AMBIGUOUS':
        return (
          <span className="cb-badge-warn inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold">
            <AlertTriangle className="w-3 h-3" />
            Verify with Pharmacist
          </span>
        );
      case 'AI_GENERATED':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[#f4f7f5] text-[#3b5349] border border-[#d2e0d9]">
            <FileText className="w-3 h-3 text-slate-400" />
            Draft Extraction
          </span>
        );
    }
  };

  // Filtered lists
  const filteredMeds = carePlan.medications.filter(m => {
    if (searchQuery && !m.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    if (statusFilter === 'FLAGGED') return m.validation_status === 'FLAGGED_AMBIGUOUS';
    if (statusFilter === 'VALIDATED') return m.validation_status === 'HUMAN_VALIDATED';
    return true;
  });

  const filteredApts = carePlan.appointments.filter(a => {
    if (searchQuery && !a.provider_name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    if (statusFilter === 'FLAGGED') return a.validation_status === 'FLAGGED_AMBIGUOUS';
    if (statusFilter === 'VALIDATED') return a.validation_status === 'HUMAN_VALIDATED';
    return true;
  });

  const filteredTasks = carePlan.tasks.filter(t => {
    if (searchQuery && !t.title.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    if (statusFilter === 'FLAGGED') return t.validation_status === 'FLAGGED_AMBIGUOUS';
    if (statusFilter === 'VALIDATED') return t.validation_status === 'HUMAN_VALIDATED';
    return true;
  });

  const totalVerified = [
    ...carePlan.medications,
    ...carePlan.appointments,
    ...carePlan.tasks
  ].filter(i => i.validation_status === 'HUMAN_VALIDATED').length;

  const totalItems = carePlan.medications.length + carePlan.appointments.length + carePlan.tasks.length;

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-emerald-800 text-white px-4 py-2.5 rounded-none shadow-lg text-xs font-semibold flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <Check className="w-4 h-4 text-emerald-200" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Banner: Clinical Safety Audit Scorecard (Taste-Skill App Archetype) */}
      <div className="bg-white rounded-none border border-[#d2e0d9] p-6 ">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0d1f18]">
              Clinical Verification &amp; Ambiguity Clearance
            </h1>
            <p className="text-xs sm:text-sm text-[#3b5349] max-w-2xl leading-relaxed">
              Every extracted medication, dosage, and task must be confirmed by the clinical staff or caregiver before entering active adherence tracking.
            </p>
          </div>

          {/* KPI Strip & Fast Batch Actions */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Divided KPI Strip (Taste-Skill: Group, don't box) */}
            <div className="flex items-center divide-x divide-slate-200 bg-[#f4f7f5] border border-[#d2e0d9] rounded-none p-2.5 text-xs ">
              <div className="px-3.5 text-center">
                <span className="block text-[10px] uppercase font-bold tracking-wider text-[#4b6359]">Safety Score</span>
                <span className="text-lg font-bold text-[#065f46] tabular-nums">
                  {safetyAudit.safety_score}%
                </span>
              </div>
              <div className="px-3.5 text-center">
                <span className="block text-[10px] uppercase font-bold tracking-wider text-[#4b6359]">Open Flags</span>
                <span className="text-lg font-bold text-[#0d1f18] tabular-nums">
                  {safetyAudit.ambiguities_count}
                </span>
              </div>
              <div className="px-3.5 text-center">
                <span className="block text-[10px] uppercase font-bold tracking-wider text-[#4b6359]">Verified</span>
                <span className="text-lg font-bold text-[#0d1f18] tabular-nums">
                  {totalVerified} <span className="text-xs font-normal text-slate-400">/ {totalItems}</span>
                </span>
              </div>
            </div>

            {/* Batch Action Buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleConfirmAll}
                disabled={isConfirmingAll || totalVerified === totalItems}
                className="tactile-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#243d33] bg-white hover:bg-[#e6eee9] border border-[#b8cbc1] rounded-md transition  disabled:opacity-50 cursor-pointer"
                title="Verify all pending items in one click"
              >
                <Check className="w-3.5 h-3.5 text-[#065f46]" />
                <span>Confirm All Drafts</span>
              </button>

              <button
                type="button"
                onClick={onProceedToCarePlan}
                className="tactile-btn inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold cb-btn-primary rounded-md transition  cursor-pointer"
              >
                <span>View Care Plan</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Workspace Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Category Switcher, Filter & Items List (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          {/* Controls Bar: Category Tabs + Search + Filter */}
          <div className="bg-white rounded-none border border-[#d2e0d9] p-3  space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {/* Category Tabs */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveCategory('medications')}
                  className={`tactile-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                    activeCategory === 'medications'
                      ? 'bg-[#0c2920] text-[#f4f7f5]'
                      : 'text-[#3b5349] hover:text-[#0d1f18] hover:bg-[#e6eee9]'
                  }`}
                >
                  <Pill className="w-3.5 h-3.5 shrink-0" />
                  <span>Medications ({carePlan.medications.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveCategory('appointments')}
                  className={`tactile-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                    activeCategory === 'appointments'
                      ? 'bg-[#0c2920] text-[#f4f7f5]'
                      : 'text-[#3b5349] hover:text-[#0d1f18] hover:bg-[#e6eee9]'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span>Appointments ({carePlan.appointments.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveCategory('tasks')}
                  className={`tactile-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                    activeCategory === 'tasks'
                      ? 'bg-[#0c2920] text-[#f4f7f5]'
                      : 'text-[#3b5349] hover:text-[#0d1f18] hover:bg-[#e6eee9]'
                  }`}
                >
                  <ListTodo className="w-3.5 h-3.5 shrink-0" />
                  <span>Tasks ({carePlan.tasks.length})</span>
                </button>
              </div>

              {/* Status Filter Segment */}
              <div className="flex items-center gap-1 bg-[#e6eee9] p-1 rounded text-xs font-medium self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setStatusFilter('ALL')}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold transition cursor-pointer ${
                    statusFilter === 'ALL' ? 'bg-white text-[#0d1f18] ' : 'text-[#4b6359] hover:text-[#0d1f18]'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('FLAGGED')}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold transition cursor-pointer ${
                    statusFilter === 'FLAGGED' ? 'bg-white text-[#0d1f18] ' : 'text-[#4b6359] hover:text-[#0d1f18]'
                  }`}
                >
                  Needs Review
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('VALIDATED')}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold transition cursor-pointer ${
                    statusFilter === 'VALIDATED' ? 'bg-white text-emerald-800 ' : 'text-[#4b6359] hover:text-[#0d1f18]'
                  }`}
                >
                  Verified
                </button>
              </div>
            </div>

            {/* Quick Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                placeholder="Quick search clinical entries..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-[#f4f7f5] border border-[#d2e0d9] rounded text-xs text-[#0d1f18] placeholder-slate-400 focus:outline-hidden focus:ring-1 focus:ring-emerald-600 focus:bg-white transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-[#3b5349] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Items Content List */}
          <div className="space-y-3">
            {/* MEDICATIONS CATEGORY */}
            {activeCategory === 'medications' && (
              filteredMeds.length > 0 ? (
                filteredMeds.map((med) => {
                  const isEditing = editingItemId === med.id;
                  const isFlagged = med.validation_status === 'FLAGGED_AMBIGUOUS';
                  const isSelected = selectedItemId === med.id;

                  return (
                    <div 
                      key={med.id} 
                      onClick={() => selectItemForGrounding(med.id, med.source_snippet)}
                      className={`bg-white rounded-none border p-4 transition duration-150  cursor-pointer ${
                        isSelected
                          ? 'border-emerald-600 ring-2 ring-emerald-600/20 bg-[#e6eee9]/10'
                          : isFlagged
                          ? 'border-slate-400 bg-[#f4f7f5]/40 hover:border-slate-500'
                          : 'border-[#d2e0d9] hover:border-emerald-300'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1.5 flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-bold text-[#0d1f18]">{med.name}</h3>
                            <span className="px-2 py-0.5 rounded font-mono text-[11px] font-semibold bg-[#e6eee9] text-[#0d1f18] border border-[#d2e0d9] tabular-nums">
                              {med.dosage}
                            </span>
                            {renderBadge(med.validation_status)}
                            {isSelected && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#065f46] bg-[#e6eee9] px-1.5 py-0.5 rounded border border-[#b8cbc1]">
                                <ExternalLink className="w-2.5 h-2.5" />
                                Inspecting Source
                              </span>
                            )}
                          </div>

                          <div className="text-xs text-[#3b5349] flex items-center gap-2.5 flex-wrap">
                            <span className="flex items-center gap-1 font-medium text-[#243d33]">
                              <Clock className="w-3 h-3 text-slate-400" />
                              {med.frequency}
                            </span>
                            <span className="text-slate-300">&bull;</span>
                            <span>Route: <strong className="text-[#243d33]">{med.route}</strong></span>
                            {med.is_prn && (
                              <span className="text-emerald-800 font-semibold bg-[#e6eee9] px-1.5 py-0.2 rounded text-[10px] border border-[#b8cbc1]">
                                PRN (As Needed)
                              </span>
                            )}
                          </div>

                          {med.treats_illness ? (
                            <p
                              className={`text-xs p-2 border leading-relaxed break-words ${
                                med.drug_info_source?.includes('AI-Assisted')
                                  ? 'text-[#78350f] bg-[#fffbeb] border-[#d97706]'
                                  : 'text-[#0d1f18] bg-[#f4f7f5] border-[#d2e0d9]'
                              }`}
                            >
                              <strong>Used for:</strong> {med.treats_illness}
                              {med.drug_info_source && (
                                <span className="ml-1.5 text-[11px] opacity-80">({med.drug_info_source})</span>
                              )}
                            </p>
                          ) : (
                            <p className="text-xs font-semibold text-[#78350f] bg-[#fffbeb] p-2 border border-[#d97706] leading-relaxed break-words">
                              Unclear handwriting or unlisted brand &mdash; click Edit to enter the exact name from your medicine strip, or ask your pharmacist.
                            </p>
                          )}

                          {med.diagnosis_mismatch_warning && (
                            <p className="text-xs font-semibold text-[#7f1d1d] bg-[#fef2f2] p-2 border border-[#dc2626] leading-relaxed break-words">
                              {med.diagnosis_mismatch_warning}
                            </p>
                          )}

                          {med.key_warning && !med.diagnosis_mismatch_warning && (
                            <p className="text-xs text-[#3b5349] bg-[#f4f7f5] p-2 border border-[#d2e0d9] leading-relaxed break-words">
                              <strong>Key warning:</strong> {med.key_warning}
                            </p>
                          )}

                          {med.special_instructions && (
                            <p className="text-xs text-[#3b5349] bg-[#f4f7f5] p-2 rounded border border-[#d2e0d9]/80 leading-relaxed">
                              <strong>Clinical Instructions:</strong> {med.special_instructions}
                            </p>
                          )}
                        </div>

                        {/* Actions */}
                        <div 
                          className="flex items-center gap-1.5 self-start shrink-0" 
                          onClick={(e) => e.stopPropagation()}
                        >
                          {med.source_snippet && (
                            <button
                              type="button"
                              onClick={() => selectItemForGrounding(med.id, med.source_snippet)}
                              className={`tactile-btn p-1.5 rounded transition cursor-pointer ${
                                isSelected ? 'bg-emerald-100 text-emerald-800' : 'text-slate-400 hover:text-[#065f46] hover:bg-[#e6eee9]'
                              }`}
                              title="Highlight verbatim citation in source document"
                            >
                              <Quote className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => startEdit(med)}
                            className="tactile-btn p-1.5 text-slate-400 hover:text-[#065f46] rounded hover:bg-[#e6eee9] transition cursor-pointer"
                            title="Edit dosage or instructions"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          {med.validation_status !== 'HUMAN_VALIDATED' ? (
                            <button
                              type="button"
                              onClick={() => onValidateItem('medication', med.id, 'HUMAN_VALIDATED')}
                              className="tactile-btn px-3 py-1 cb-btn-primary rounded text-xs font-semibold  transition cursor-pointer inline-flex items-center gap-1"
                            >
                              <Check className="w-3 h-3" />
                              <span>Confirm</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onValidateItem('medication', med.id, 'FLAGGED_AMBIGUOUS', undefined, "Marked for doctor inquiry")}
                              className="tactile-btn px-2.5 py-1 bg-[#e6eee9] hover:bg-slate-200 text-[#243d33] rounded text-xs font-medium transition cursor-pointer"
                            >
                              Flag
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Flag Warning Card — skip duplicating text already shown in the Used for / mismatch boxes */}
                      {isFlagged &&
                        med.clarification_note &&
                        med.clarification_note !== med.diagnosis_mismatch_warning &&
                        !med.clarification_note.toLowerCase().includes('not found in our medicine reference') &&
                        !med.clarification_note.toLowerCase().includes('could not be matched to a verified medicine reference') &&
                        !med.clarification_note.toLowerCase().includes('could not be matched confidently') && (
                          <div className="mt-3 p-3 bg-[#e6eee9] border border-[#b8cbc1] text-xs space-y-1 break-words">
                            <div className="font-bold text-[#0d1f18] flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#0d1f18]" />
                              <span>Clinical Verification Notice</span>
                            </div>
                            <p className="text-[#243d33] leading-relaxed break-words">{med.clarification_note}</p>
                          </div>
                        )}

                      {/* Inline Edit Form */}
                      {isEditing && (
                        <div 
                          className="mt-3 pt-3 border-t border-[#d2e0d9] space-y-3"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                            <div>
                              <label className="block font-semibold text-[#243d33] mb-1">Medication Name</label>
                              <input
                                type="text"
                                value={editForm.name || ''}
                                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                                className="w-full px-2.5 py-1.5 border border-[#b8cbc1] rounded text-xs text-[#0d1f18] focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-[#243d33] mb-1">Dosage / Strength</label>
                              <input
                                type="text"
                                value={editForm.dosage || ''}
                                onChange={(e) => setEditForm({ ...editForm, dosage: e.target.value })}
                                className="w-full px-2.5 py-1.5 border border-[#b8cbc1] rounded text-xs text-[#0d1f18] focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-[#243d33] mb-1">Frequency</label>
                              <input
                                type="text"
                                value={editForm.frequency || ''}
                                onChange={(e) => setEditForm({ ...editForm, frequency: e.target.value })}
                                className="w-full px-2.5 py-1.5 border border-[#b8cbc1] rounded text-xs text-[#0d1f18] focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-[#243d33] mb-1">Route</label>
                              <input
                                type="text"
                                value={editForm.route || ''}
                                onChange={(e) => setEditForm({ ...editForm, route: e.target.value })}
                                className="w-full px-2.5 py-1.5 border border-[#b8cbc1] rounded text-xs text-[#0d1f18] focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
                              />
                            </div>
                          </div>
                          <div className="flex justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={cancelEdit}
                              className="tactile-btn px-3 py-1 bg-[#e6eee9] text-[#3b5349] rounded text-xs font-semibold hover:bg-slate-200 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => saveEdit('medication')}
                              className="tactile-btn px-3 py-1 bg-[#0c2920] text-[#f4f7f5] rounded text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                            >
                              Save &amp; Confirm
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center bg-white rounded-none border border-[#d2e0d9] text-[#4b6359] text-xs">
                  No medications found matching your filter criteria.
                </div>
              )
            )}

            {/* APPOINTMENTS CATEGORY */}
            {activeCategory === 'appointments' && (
              filteredApts.length > 0 ? (
                filteredApts.map((apt) => {
                  const isFlagged = apt.validation_status === 'FLAGGED_AMBIGUOUS';
                  const isSelected = selectedItemId === apt.id;

                  return (
                    <div 
                      key={apt.id} 
                      onClick={() => selectItemForGrounding(apt.id, apt.source_snippet)}
                      className={`bg-white rounded-none border p-4 transition duration-150  cursor-pointer ${
                        isSelected 
                          ? 'border-emerald-600 ring-2 ring-emerald-600/20 bg-[#e6eee9]/10' 
                          : isFlagged 
                          ? 'border-slate-400 bg-[#f4f7f5]/40 hover:border-slate-500' 
                          : 'border-[#d2e0d9] hover:border-emerald-300'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1.5 flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-bold text-[#0d1f18]">{apt.provider_name}</h3>
                            {apt.specialty && (
                              <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#e6eee9] text-[#0d1f18] border border-[#d2e0d9]">
                                {apt.specialty}
                              </span>
                            )}
                            {renderBadge(apt.validation_status)}
                          </div>
                          <p className="text-xs text-[#243d33] font-medium">
                            Timeframe: <span className="text-emerald-800 font-semibold">{apt.timeframe_description}</span>
                          </p>
                          <p className="text-xs text-[#4b6359] leading-relaxed">{apt.purpose}</p>
                        </div>

                        <div 
                          className="flex items-center gap-1.5 self-start shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {apt.source_snippet && (
                            <button
                              type="button"
                              onClick={() => selectItemForGrounding(apt.id, apt.source_snippet)}
                              className="tactile-btn p-1.5 text-slate-400 hover:text-[#065f46] rounded hover:bg-[#e6eee9] transition cursor-pointer"
                              title="Show source text citation"
                            >
                              <Quote className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {apt.validation_status !== 'HUMAN_VALIDATED' ? (
                            <button
                              type="button"
                              onClick={() => onValidateItem('appointment', apt.id, 'HUMAN_VALIDATED')}
                              className="tactile-btn px-3 py-1 cb-btn-primary rounded text-xs font-semibold  transition cursor-pointer"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onValidateItem('appointment', apt.id, 'FLAGGED_AMBIGUOUS')}
                              className="tactile-btn px-2.5 py-1 bg-[#e6eee9] hover:bg-slate-200 text-[#243d33] rounded text-xs font-medium cursor-pointer"
                            >
                              Flag
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center bg-white rounded-none border border-[#d2e0d9] text-[#4b6359] text-xs">
                  No appointments found matching your filter criteria.
                </div>
              )
            )}

            {/* TASKS CATEGORY */}
            {activeCategory === 'tasks' && (
              filteredTasks.length > 0 ? (
                filteredTasks.map((task) => {
                  const isFlagged = task.validation_status === 'FLAGGED_AMBIGUOUS';
                  const isSelected = selectedItemId === task.id;

                  return (
                    <div 
                      key={task.id} 
                      onClick={() => selectItemForGrounding(task.id, task.source_snippet)}
                      className={`bg-white rounded-none border p-4 transition duration-150  cursor-pointer ${
                        isSelected 
                          ? 'border-emerald-600 ring-2 ring-emerald-600/20 bg-[#e6eee9]/10' 
                          : isFlagged 
                          ? 'border-slate-400 bg-[#f4f7f5]/40 hover:border-slate-500' 
                          : 'border-[#d2e0d9] hover:border-emerald-300'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1.5 flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-bold text-[#0d1f18]">{task.title}</h3>
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-[#e6eee9] text-[#243d33] border border-[#d2e0d9]">
                              {task.category}
                            </span>
                            {renderBadge(task.validation_status)}
                          </div>
                          <p className="text-xs text-[#3b5349] leading-relaxed">{task.description}</p>
                          <div className="text-[11px] text-[#4b6359] flex items-center gap-2.5">
                            <span>Frequency: <strong>{task.frequency}</strong></span>
                            <span className="text-slate-300">&bull;</span>
                            <span>Routine: <strong>{task.time_of_day}</strong></span>
                          </div>
                        </div>

                        <div 
                          className="flex items-center gap-1.5 self-start shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {task.source_snippet && (
                            <button
                              type="button"
                              onClick={() => selectItemForGrounding(task.id, task.source_snippet)}
                              className="tactile-btn p-1.5 text-slate-400 hover:text-[#065f46] rounded hover:bg-[#e6eee9] transition cursor-pointer"
                              title="Show source text citation"
                            >
                              <Quote className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {task.validation_status !== 'HUMAN_VALIDATED' ? (
                            <button
                              type="button"
                              onClick={() => onValidateItem('task', task.id, 'HUMAN_VALIDATED')}
                              className="tactile-btn px-3 py-1 cb-btn-primary rounded text-xs font-semibold  transition cursor-pointer"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onValidateItem('task', task.id, 'FLAGGED_AMBIGUOUS')}
                              className="tactile-btn px-2.5 py-1 bg-[#e6eee9] hover:bg-slate-200 text-[#243d33] rounded text-xs font-medium cursor-pointer"
                            >
                              Flag
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center bg-white rounded-none border border-[#d2e0d9] text-[#4b6359] text-xs">
                  No tasks found matching your filter criteria.
                </div>
              )
            )}
          </div>
        </div>

        {/* Right Column: Source Provenance & Document Inspector (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-none border border-[#d2e0d9] p-5  sticky top-20 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#0d1f18] flex items-center gap-2">
                <Quote className="w-3.5 h-3.5 text-[#065f46]" />
                <span>Source Grounding Inspector</span>
              </h2>
              {selectedSnippet && (
                <button
                  type="button"
                  onClick={() => { setSelectedSnippet(null); setSelectedItemId(null); }}
                  className="text-slate-400 hover:text-[#243d33] text-xs font-medium cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {selectedSnippet ? (
              <div className="p-3 bg-[#e6eee9] border border-[#b8cbc1] rounded-md text-xs space-y-2">
                <div className="flex items-center justify-between text-[#0d1f18] font-semibold text-[11px]">
                  <span className="flex items-center gap-1.5 text-emerald-900 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#065f46]" />
                    Verbatim Document Citation:
                  </span>
                </div>
                <blockquote className="font-mono text-[11px] text-[#0d1f18] leading-relaxed bg-white p-2.5 border border-[#b8cbc1]">
                  "{selectedSnippet}"
                </blockquote>
                <p className="text-[10px] text-[#4b6359]">
                  Scrolled and highlighted in the original OCR text below.
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#4b6359] leading-relaxed bg-[#f4f7f5] p-3 rounded border border-[#d2e0d9]">
                Click any medication card or quotation icon on the left to verify its exact source grounding in the scanned document.
              </p>
            )}

            {/* Scanned Document Image Preview if Available */}
            {documentImageUrl && (
              <div className="space-y-1.5 pb-2 border-b border-slate-100">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Scanned Document Preview
                </span>
                <div className="rounded border border-[#d2e0d9] overflow-hidden bg-[#e6eee9] max-h-48 flex items-center justify-center">
                  <img 
                    src={documentImageUrl} 
                    alt="Prescription Thumbnail" 
                    className="w-full object-contain max-h-48"
                  />
                </div>
              </div>
            )}

            {/* Document Text Pane with Live Highlight */}
            <div className="pt-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[#243d33] mb-2">
                <span className="flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                  <span>Original Document Text</span>
                </span>
                <span className="text-[10px] font-mono text-slate-400">OCR Output</span>
              </div>
              <div 
                ref={documentTextRef}
                className="max-h-96 overflow-y-auto p-3 bg-[#f4f7f5] rounded border border-[#d2e0d9] text-[11px] font-mono leading-relaxed text-[#0d1f18]"
              >
                {renderDocumentWithHighlight()}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
