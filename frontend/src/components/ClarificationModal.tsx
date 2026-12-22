import React, { useEffect } from 'react';
import {
  X,
  Printer,
  CheckCircle2,
  FileQuestion
} from 'lucide-react';
import { CarePlan, SafetyAuditResult } from '../types';

interface ClarificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  carePlan: CarePlan;
  safetyAudit: SafetyAuditResult;
}

export const ClarificationModal: React.FC<ClarificationModalProps> = ({
  isOpen,
  onClose,
  carePlan,
  safetyAudit
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const totalQuestions = safetyAudit.flags.length;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(7, 25, 19, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="clarification-title"
      onClick={onClose}
    >
      <div
        className="cb-panel max-w-2xl w-full p-6 sm:p-8 relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b pb-4" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--cb-accent-text)' }}>
              <FileQuestion className="w-4 h-4" />
              <span>Doctor Visit Consultation Sheet</span>
            </div>
            <h2 id="clarification-title" className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--cb-ink)' }}>
              Provider Clarification Questions
            </h2>
            <p className="text-xs" style={{ color: 'var(--cb-muted)' }}>
              Patient: <strong style={{ color: 'var(--cb-ink)' }}>{carePlan.patient_name}</strong> &bull; Physician: <strong style={{ color: 'var(--cb-ink)' }}>{carePlan.primary_physician || 'Attending Physician'}</strong>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close clarification sheet"
            className="p-1.5 cursor-pointer"
            style={{ color: 'var(--cb-muted)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="py-5 space-y-4 max-h-[60vh] overflow-y-auto pr-1">
          {totalQuestions === 0 ? (
            <div className="cb-panel-muted p-6 text-center text-xs space-y-2">
              <CheckCircle2 className="w-8 h-8 mx-auto" style={{ color: 'var(--cb-accent-text)' }} />
              <p className="font-bold text-sm" style={{ color: 'var(--cb-ink)' }}>No unresolved clinical ambiguities</p>
              <p style={{ color: 'var(--cb-muted)' }}>
                All instructions, medication parameters, and appointment windows have been verified and reconciled.
              </p>
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <p className="leading-relaxed" style={{ color: 'var(--cb-muted)' }}>
                CareBridge flagged <strong style={{ color: 'var(--cb-ink)' }}>{totalQuestions} clinical question(s)</strong> for your physician or pharmacist to clarify during your next appointment:
              </p>

              <div className="space-y-3">
                {safetyAudit.flags.map((flag, idx) => (
                  <div key={idx} className="cb-panel-muted p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold" style={{ color: 'var(--cb-ink)' }}>
                        {flag.item_type} &bull; {flag.ambiguity_type}
                      </span>
                      <span className="cb-badge-warn px-2 py-0.5 font-bold text-[11px]">
                        {flag.severity} Priority
                      </span>
                    </div>

                    <div className="font-bold text-sm" style={{ color: 'var(--cb-ink)' }}>
                      &ldquo;{flag.suggested_clarification_question}&rdquo;
                    </div>

                    <p className="text-xs leading-relaxed" style={{ color: 'var(--cb-muted)' }}>
                      Clinical Rationale: {flag.description}
                    </p>

                    {flag.source_snippet && (
                      <div className="p-2.5 bg-white border text-xs font-mono" style={{ borderColor: 'var(--border-subtle)', color: 'var(--cb-ink)' }}>
                        Source Snippet: {flag.source_snippet}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-4 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            onClick={() => window.print()}
            className="cb-btn-secondary inline-flex items-center gap-2 px-4 py-2 text-xs font-bold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print Consultation Sheet</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="cb-btn-primary px-5 py-2 text-xs font-bold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
