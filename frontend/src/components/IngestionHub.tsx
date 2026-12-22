import React, { useState, useEffect } from 'react';
import {
  FileText,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
  FolderOpen
} from 'lucide-react';
import { PresetCase } from '../types';
import { fetchPresets, fetchPreset } from '../api/client';

interface IngestionHubProps {
  onIngest: (rawText: string, patientName: string, presetId?: string) => Promise<void>;
  isLoading: boolean;
  defaultPatientName?: string;
}

export const IngestionHub: React.FC<IngestionHubProps> = ({ onIngest, isLoading, defaultPatientName }) => {
  const [presets, setPresets] = useState<PresetCase[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('');
  const [rawText, setRawText] = useState<string>('');
  const [patientName, setPatientName] = useState<string>(defaultPatientName || 'Arjun');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchPresets()
      .then((data) => setPresets(data))
      .catch((err) => console.error('Could not fetch presets:', err));
  }, []);

  useEffect(() => {
    if (defaultPatientName && !selectedPresetId) {
      setPatientName(defaultPatientName);
    }
  }, [defaultPatientName, selectedPresetId]);

  const handleSelectPreset = async (presetId: string) => {
    setSelectedPresetId(presetId);
    setErrorMsg(null);
    try {
      const fullCase = await fetchPreset(presetId);
      setRawText(fullCase.raw_text);
      setPatientName(fullCase.patient_name || 'Patient');
    } catch (err: any) {
      setErrorMsg(err.message || 'Error loading preset');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawText.trim() || rawText.trim().length < 20) {
      setErrorMsg('Please provide clinical discharge or instruction text to extract.');
      return;
    }
    setErrorMsg(null);
    try {
      await onIngest(rawText, patientName, selectedPresetId || undefined);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to process clinical text. Please check that it is a valid medical document.');
    }
  };

  return (
    <div className="max-w-6xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="border-b pb-5 flex flex-col md:flex-row md:items-end justify-between gap-4" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight" style={{ color: 'var(--cb-ink)' }}>
            Transform Clinical Notes into Care Plans
          </h1>
          <p className="text-sm max-w-3xl leading-relaxed" style={{ color: 'var(--cb-muted)' }}>
            Parse physician discharge summaries, prescriptions, or post-operative instructions. CareBridge extracts medications, timelines, and tasks while flagging ambiguities for human confirmation.
          </p>
        </div>
        <div className="cb-badge-ok inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold shrink-0 self-start md:self-auto">
          <ShieldCheck className="w-4 h-4" />
          <span>Zero-Hallucination Active</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Clinical Vignettes Directory */}
        <div className="lg:col-span-4 space-y-4">
          <div className="cb-panel p-4 space-y-3">
            <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
              <h2 className="text-xs font-bold flex items-center gap-2" style={{ color: 'var(--cb-ink)' }}>
                <FolderOpen className="w-4 h-4" style={{ color: 'var(--cb-accent-text)' }} />
                <span>Reference Clinical Cases</span>
              </h2>
              <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--cb-muted)' }}>
                {presets.length} Presets
              </span>
            </div>
            <p className="text-xs" style={{ color: 'var(--cb-muted)' }}>
              Select a pre-validated clinical vignette to test extraction accuracy and ambiguity detection:
            </p>

            <div className="space-y-2">
              {presets.map((preset) => {
                const isSelected = selectedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => handleSelectPreset(preset.id)}
                    type="button"
                    className="w-full text-left p-3 transition text-xs cursor-pointer"
                    style={{
                      backgroundColor: isSelected ? 'var(--cb-teal-tint)' : 'var(--cb-ground)',
                      border: `1px solid ${isSelected ? 'var(--cb-forest)' : 'var(--border-subtle)'}`,
                      color: 'var(--cb-ink)'
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold leading-snug">{preset.title}</span>
                      {isSelected && <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--cb-forest)' }} />}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1.5 text-xs" style={{ color: 'var(--cb-muted)' }}>
                      <span className="font-semibold">{preset.category}</span>
                      <span>&bull;</span>
                      <span className="tabular-nums whitespace-nowrap">{preset.patient_name}, {preset.patient_age}y</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="cb-panel-muted p-4 text-xs space-y-1.5">
            <div className="font-bold flex items-center gap-1.5" style={{ color: 'var(--cb-ink)' }}>
              <ShieldCheck className="w-4 h-4" style={{ color: 'var(--cb-accent-text)' }} />
              <span>Clinical Safety Safeguards</span>
            </div>
            <p className="leading-relaxed" style={{ color: 'var(--cb-muted)' }}>
              Every extracted item stays tied to its verbatim source citation. Vague frequencies or missing strengths route to provider clarification instead of assumptions.
            </p>
          </div>
        </div>

        {/* Right Column: Ingestion Document Workspace */}
        <div className="lg:col-span-8">
          <form onSubmit={handleSubmit} className="cb-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3.5" style={{ borderColor: 'var(--border-subtle)' }}>
              <div>
                <h2 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--cb-ink)' }}>
                  <FileText className="w-4 h-4" style={{ color: 'var(--cb-accent-text)' }} />
                  <span>Clinical Text Workspace</span>
                </h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--cb-muted)' }}>
                  Paste or edit raw discharge documentation or outpatient notes.
                </p>
              </div>

              <div className="w-full sm:w-56">
                <label className="block text-xs font-bold mb-1" style={{ color: 'var(--cb-ink)' }}>
                  Patient Full Name
                </label>
                <input
                  type="text"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  className="cb-input w-full px-3 py-1.5 text-xs font-semibold"
                  placeholder="e.g. Arjun"
                  required
                />
              </div>
            </div>

            {errorMsg && (
              <div className="cb-badge-warn p-3 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5 text-xs" style={{ color: 'var(--cb-muted)' }}>
                <span className="font-bold" style={{ color: 'var(--cb-ink)' }}>Medical Record Content</span>
                <div className="flex items-center gap-3">
                  <span className="tabular-nums">{rawText.length} characters</span>
                  <button
                    type="button"
                    onClick={() => {
                      setRawText('');
                      setSelectedPresetId('');
                    }}
                    className="cb-text-link font-semibold cursor-pointer bg-transparent border-0 p-0"
                    style={{ color: 'var(--cb-accent-text)' }}
                  >
                    Clear Text
                  </button>
                </div>
              </div>

              <textarea
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  setSelectedPresetId('');
                }}
                rows={14}
                className="cb-input w-full p-3.5 text-xs font-mono leading-relaxed"
                style={{ backgroundColor: 'var(--cb-ground)' }}
                placeholder="Paste physician notes, medication orders, or hospital discharge summary here..."
              />
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <span className="text-xs" style={{ color: 'var(--cb-muted)' }}>
                Extracted items proceed directly to Human Clinical Validation with full source provenance.
              </span>

              <button
                type="submit"
                disabled={isLoading}
                className="cb-btn-accent tactile-btn w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-extrabold disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isLoading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Processing...</span>
                  </>
                ) : (
                  <>
                    <span>Extract &amp; Structure Care Plan</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
