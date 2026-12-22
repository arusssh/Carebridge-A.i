import React, { useState } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  Stethoscope,
  FlaskConical,
  Scissors,
  Pill,
  ClipboardList,
  Milestone,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Circle
} from 'lucide-react';
import { CarePlan, TimelineBucket } from '../types';

interface TimelineViewProps {
  carePlan: CarePlan;
  timeline: TimelineBucket[];
}

export const TimelineView: React.FC<TimelineViewProps> = ({
  carePlan,
  timeline
}) => {
  const [selectedPhaseFilter, setSelectedPhaseFilter] = useState<string>('ALL');
  const [copiedAptId, setCopiedAptId] = useState<string | null>(null);
  const [expandedAptId, setExpandedAptId] = useState<string | null>(null);
  const [prepChecklist, setPrepChecklist] = useState<Record<string, boolean>>({});

  const handleCopyAppointment = (apt: any) => {
    const text = `Medical Appointment: ${apt.provider_name} (${apt.specialty || 'Consultation'})\nTimeframe: ${apt.timeframe_description}\nPurpose: ${apt.purpose}\nLocation: ${apt.location || 'Outpatient Clinic'}`;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedAptId(apt.id);
    window.setTimeout(() => setCopiedAptId(null), 2500);
  };

  const toggleChecklistItem = (key: string) => {
    setPrepChecklist(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const filteredTimeline = timeline.filter(bucket => {
    const p = bucket.phase.toLowerCase();
    if (selectedPhaseFilter === 'ALL') return true;
    if (selectedPhaseFilter === 'IMMEDIATE') return p.includes('day 0') || p.includes('immediate') || p.includes('day 1');
    if (selectedPhaseFilter === 'WEEK1_2') return p.includes('week 1') || p.includes('week 2') || p.includes('days 4');
    if (selectedPhaseFilter === 'LONGTERM') return p.includes('30') || p.includes('chronic') || p.includes('ongoing');
    return true;
  });

  const phaseFilters = [
    { id: 'ALL', label: 'All Phases' },
    { id: 'IMMEDIATE', label: 'Days 0–3' },
    { id: 'WEEK1_2', label: 'Days 4–14' },
    { id: 'LONGTERM', label: 'Day 30+' }
  ];

  const prepItems = [
    { id: 'prep-1', text: 'Bring discharge summary & prescription slip' },
    { id: 'prep-2', text: 'Record recent blood pressure & temperature log' },
    { id: 'prep-3', text: 'Bring printed Doctor Clarification Sheet' }
  ];

  return (
    <div className="max-w-5xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <div className="cb-panel p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight" style={{ color: 'var(--cb-ink)' }}>
            Recovery Timeline &amp; Consultations
          </h1>
          <p className="text-sm max-w-2xl leading-relaxed" style={{ color: 'var(--cb-muted)' }}>
            Step-by-step milestone progression from acute clinic discharge through 30-day stabilization.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 self-start sm:self-auto text-xs font-bold shrink-0" style={{ backgroundColor: 'var(--cb-surface)' }}>
          {phaseFilters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setSelectedPhaseFilter(f.id)}
              className="px-3 py-1.5 transition cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: selectedPhaseFilter === f.id ? 'var(--cb-forest)' : 'transparent',
                color: selectedPhaseFilter === f.id ? '#f4f7f5' : 'var(--cb-muted)'
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scheduled Provider Follow-ups */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold flex items-center gap-2" style={{ color: 'var(--cb-ink)' }}>
            <Stethoscope className="w-5 h-5" style={{ color: 'var(--cb-accent-text)' }} />
            <span>Scheduled Follow-ups ({carePlan.appointments.length})</span>
          </h2>
          <span className="text-xs" style={{ color: 'var(--cb-muted)' }}>Copy details or review visit prep notes</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {carePlan.appointments.map((apt) => {
            const isCopied = copiedAptId === apt.id;
            const isExpanded = expandedAptId === apt.id;

            return (
              <div key={apt.id} className="cb-panel p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="cb-badge-ok px-2 py-0.5 text-[11px] font-bold">
                      {apt.specialty || 'Clinical Follow-up'}
                    </span>
                    <h3 className="text-base font-bold mt-2" style={{ color: 'var(--cb-ink)' }}>
                      {apt.provider_name}
                    </h3>
                  </div>

                  <span className="cb-badge-neutral px-2.5 py-1 text-xs font-bold tabular-nums flex items-center gap-1 shrink-0" style={{ color: 'var(--cb-ink)' }}>
                    <Clock className="w-3.5 h-3.5" style={{ color: 'var(--cb-muted)' }} />
                    Day ~{apt.target_day_offset || 14}
                  </span>
                </div>

                <div className="space-y-1 text-xs" style={{ color: 'var(--cb-muted)' }}>
                  <p className="font-semibold" style={{ color: 'var(--cb-ink)' }}>
                    Target Window: <strong style={{ color: 'var(--cb-accent-text)' }}>{apt.timeframe_description}</strong>
                  </p>
                  <p className="leading-normal">{apt.purpose}</p>
                  <div className="flex items-center gap-1.5 pt-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>{apt.location || 'Outpatient Clinic / Surgery Center'}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
                  <button
                    type="button"
                    onClick={() => handleCopyAppointment(apt)}
                    className="cb-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 font-bold cursor-pointer"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5" style={{ color: 'var(--cb-accent-text)' }} />
                        <span style={{ color: 'var(--cb-accent-text)' }}>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" style={{ color: 'var(--cb-muted)' }} />
                        <span>Copy Details</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setExpandedAptId(isExpanded ? null : apt.id)}
                    className="inline-flex items-center gap-1 font-bold cursor-pointer bg-transparent border-0 p-0"
                    style={{ color: 'var(--cb-accent-text)' }}
                  >
                    <span>{isExpanded ? 'Hide Checklist' : 'Prep Checklist'}</span>
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>

                {isExpanded && (
                  <div className="cb-panel-muted p-3.5 text-xs space-y-2">
                    <span className="font-bold flex items-center gap-1.5" style={{ color: 'var(--cb-ink)' }}>
                      <ClipboardList className="w-3.5 h-3.5" style={{ color: 'var(--cb-accent-text)' }} />
                      Pre-Appointment Checklist
                    </span>
                    <div className="space-y-1.5">
                      {prepItems.map((item) => {
                        const key = `${apt.id}-${item.id}`;
                        const checked = !!prepChecklist[key];
                        return (
                          <button
                            key={key}
                            type="button"
                            aria-pressed={checked}
                            onClick={() => toggleChecklistItem(key)}
                            className="w-full text-left flex items-center gap-2 cursor-pointer bg-transparent border-0 p-0 text-xs"
                            style={{ color: checked ? 'var(--cb-muted)' : 'var(--cb-ink)' }}
                          >
                            {checked ? (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--cb-accent-text)' }} />
                            ) : (
                              <Circle className="w-3.5 h-3.5 shrink-0" style={{ color: '#8aa398' }} />
                            )}
                            <span className={checked ? 'line-through' : ''}>{item.text}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Chronological Roadmap Timeline */}
      <div className="space-y-6 pt-2">
        <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
          <h2 className="text-lg font-bold flex items-center gap-2" style={{ color: 'var(--cb-ink)' }}>
            <Milestone className="w-5 h-5" style={{ color: 'var(--cb-accent-text)' }} />
            <span>Milestone Recovery Phases</span>
          </h2>
          <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--cb-muted)' }}>
            Showing {filteredTimeline.length} of {timeline.length} Phase Blocks
          </span>
        </div>

        {filteredTimeline.length === 0 ? (
          <div className="cb-panel p-8 text-center text-xs space-y-1.5" style={{ color: 'var(--cb-muted)' }}>
            <Calendar className="w-8 h-8 mx-auto" style={{ color: '#8aa398' }} />
            <p className="font-bold text-sm" style={{ color: 'var(--cb-ink)' }}>No events found for this phase filter.</p>
            <p>Select &ldquo;All Phases&rdquo; to see the full 30-day care trajectory.</p>
          </div>
        ) : (
          <div className="relative pl-8 space-y-6 before:absolute before:left-3 before:top-2 before:bottom-2 before:w-px" style={{ '--tw-before-bg': '#b8cbc1' } as React.CSSProperties}>
            <div className="space-y-6">
              {filteredTimeline.map((bucket, bIdx) => (
                <div key={bucket.phase} className="relative">
                  <div
                    className="absolute -left-8 top-2 w-6 h-6 flex items-center justify-center font-bold text-xs tabular-nums"
                    style={{ backgroundColor: 'var(--cb-forest)', color: '#34d399' }}
                  >
                    {bIdx + 1}
                  </div>

                  <div className="cb-panel p-5 sm:p-6 space-y-3">
                    <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                      <h3 className="text-sm font-bold" style={{ color: 'var(--cb-ink)' }}>
                        {bucket.phase}
                      </h3>
                      <span className="cb-badge-neutral px-2.5 py-0.5 text-xs font-bold tabular-nums">
                        {bucket.events.length} Milestone(s)
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {bucket.events.map((evt) => (
                        <div key={evt.id} className="cb-panel-muted p-3.5 flex items-start justify-between gap-3 text-xs">
                          <div className="flex items-start gap-3">
                            <div className="p-2 bg-white shrink-0 mt-0.5" style={{ color: 'var(--cb-accent-text)' }}>
                              {evt.type === 'APPOINTMENT' ? (
                                <Stethoscope className="w-4 h-4" />
                              ) : evt.type === 'LAB_MILESTONE' ? (
                                <FlaskConical className="w-4 h-4" />
                              ) : evt.type === 'PROCEDURE_MILESTONE' ? (
                                <Scissors className="w-4 h-4" />
                              ) : evt.type === 'MEDICATION_COMPLETION' ? (
                                <Pill className="w-4 h-4" />
                              ) : (
                                <Calendar className="w-4 h-4" />
                              )}
                            </div>
                            <div>
                              <div className="font-bold text-sm" style={{ color: 'var(--cb-ink)' }}>{evt.title}</div>
                              <div className="font-semibold" style={{ color: 'var(--cb-accent-text)' }}>{evt.subtitle}</div>
                              <p className="mt-1 leading-normal" style={{ color: 'var(--cb-muted)' }}>{evt.details}</p>
                            </div>
                          </div>

                          <span className="bg-white border px-2 py-0.5 font-bold text-[11px] tabular-nums shrink-0" style={{ borderColor: 'var(--border-subtle)', color: 'var(--cb-ink)' }}>
                            {evt.timeframe}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
