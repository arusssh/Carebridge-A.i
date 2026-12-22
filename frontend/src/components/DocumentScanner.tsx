import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  RefreshCw,
  FileCheck,
  Eye,
  Stethoscope,
  KeyRound,
  FileWarning
} from 'lucide-react';
import { uploadDocument, fetchGeminiConfig, saveGeminiConfig, ApiError, IngestResponse } from '../api/client';
import { generateResilientCarePlan, createSampleClinicSlip } from '../api/resilientEngine';

interface DocumentScannerProps {
  onScanComplete: (response: IngestResponse, documentUrl?: string) => void;
  patientName?: string;
}

export const DocumentScanner: React.FC<DocumentScannerProps> = ({
  onScanComplete,
  patientName
}) => {
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processingStep, setProcessingStep] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isSampleSlip, setIsSampleSlip] = useState<boolean>(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorType, setErrorType] = useState<'invalid' | 'key_missing' | 'error' | null>(null);

  const [serverHasKey, setServerHasKey] = useState<boolean>(false);
  const [localApiKey, setLocalApiKey] = useState<string>(() => {
    try {
      return localStorage.getItem('carebridge_gemini_api_key') || '';
    } catch {
      return '';
    }
  });
  const [keyDraft, setKeyDraft] = useState<string>('');
  const [showKeyPanel, setShowKeyPanel] = useState<boolean>(false);
  const [keyStatusMsg, setKeyStatusMsg] = useState<string | null>(null);

  const selectedModel = 'gemini-2.5-flash';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const timersRef = useRef<number[]>([]);

  const hasVisionKey = serverHasKey || Boolean(localApiKey.trim());

  useEffect(() => {
    fetchGeminiConfig()
      .then((cfg) => setServerHasKey(Boolean(cfg.has_key)))
      .catch(() => {});

    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const clearTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  };

  const resetError = () => {
    setErrorMsg(null);
    setErrorType(null);
  };

  const handleFile = (file: File) => {
    setSelectedFile(file);
    setIsSampleSlip(false);
    resetError();

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPreviewUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    } else {
      setPreviewUrl(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleSaveKey = async () => {
    const trimmed = keyDraft.trim();
    try {
      localStorage.setItem('carebridge_gemini_api_key', trimmed);
    } catch {}
    setLocalApiKey(trimmed);
    setKeyStatusMsg(null);
    if (trimmed) {
      await saveGeminiConfig(trimmed).catch(() => {});
      setKeyStatusMsg('API key saved for real-time scanning.');
      setShowKeyPanel(false);
      if (errorType === 'key_missing') {
        resetError();
      }
    } else {
      try {
        localStorage.removeItem('carebridge_gemini_api_key');
      } catch {}
      await saveGeminiConfig('').catch(() => {});
      setKeyStatusMsg('API key cleared.');
    }
  };

  const handleProcessScan = async () => {
    if (!selectedFile) {
      setErrorType('error');
      setErrorMsg('Please select or drop a prescription image or discharge PDF first.');
      return;
    }

    setIsProcessing(true);
    resetError();
    setProcessingStep('Validating document type & reading text in real time...');

    timersRef.current = [
      window.setTimeout(() => {
        setProcessingStep('Verifying clinical prescription markers...');
      }, 1200),
      window.setTimeout(() => {
        setProcessingStep('Extracting medications, dosages, and care schedule...');
      }, 2400)
    ];

    try {
      const activeKey = localApiKey.trim() || undefined;
      const res = await uploadDocument(selectedFile, patientName, activeKey, selectedModel);
      clearTimers();
      onScanComplete(res, previewUrl || undefined);
    } catch (err: any) {
      clearTimers();
      // Only the explicit sample slip button may load sample output when server has no OCR key
      if (isSampleSlip && err instanceof ApiError && err.status === 503) {
        const sampleRes = generateResilientCarePlan(selectedFile, patientName, selectedModel);
        onScanComplete(sampleRes, previewUrl || undefined);
        return;
      }

      if (err instanceof ApiError && err.isInvalidDocument) {
        setErrorType('invalid');
        setErrorMsg(err.message);
      } else if (err instanceof ApiError && err.status === 503) {
        setErrorType('key_missing');
        setErrorMsg(err.message);
        setShowKeyPanel(true);
      } else {
        setErrorType('error');
        setErrorMsg(err?.message || 'Unable to scan this document. Please try again.');
      }
    } finally {
      setIsProcessing(false);
      setProcessingStep('');
    }
  };

  const loadSamplePrescription = async () => {
    const { file, dataUrl } = await createSampleClinicSlip(patientName);
    setSelectedFile(file);
    setIsSampleSlip(true);
    setPreviewUrl(dataUrl);
    resetError();
  };

  return (
    <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 space-y-6">
      {/* Header */}
      <div className="border-b pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight" style={{ color: 'var(--cb-ink)' }}>
            Document &amp; Prescription Scanner
          </h1>
          <p className="text-sm leading-relaxed max-w-2xl" style={{ color: 'var(--cb-muted)' }}>
            Upload hospital discharge summaries, clinical PDFs, or prescription photos. Non-medical files are automatically rejected, and valid documents are parsed in real time.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setKeyDraft(localApiKey);
            setShowKeyPanel((v) => !v);
          }}
          className={`${hasVisionKey ? 'cb-badge-ok' : 'cb-badge-warn'} inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold shrink-0 self-start sm:self-auto cursor-pointer border-0`}
        >
          {hasVisionKey ? <CheckCircle className="w-3.5 h-3.5" /> : <KeyRound className="w-3.5 h-3.5" />}
          <span>{hasVisionKey ? 'Real-Time OCR Ready' : 'Photo OCR Needs Key'}</span>
        </button>
      </div>

      {/* Optional Gemini Vision API Key Configuration */}
      {showKeyPanel && (
        <div className="cb-panel-muted p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold flex items-center gap-1.5" style={{ color: 'var(--cb-ink)' }}>
              <KeyRound className="w-4 h-4" style={{ color: 'var(--cb-accent-text)' }} />
              <span>Gemini Vision API Key (for real-time photo scanning)</span>
            </div>
            <button
              type="button"
              onClick={() => setShowKeyPanel(false)}
              className="cb-text-link font-semibold cursor-pointer bg-transparent border-0 p-0"
              style={{ color: 'var(--cb-muted)' }}
            >
              Hide
            </button>
          </div>
          <p style={{ color: 'var(--cb-muted)' }}>
            Text PDFs and TXT records work immediately. To scan camera photos of handwritten prescriptions and reject non-medical photos in real time, enter a Gemini API key (stored locally in your browser).
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="password"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder="Paste Gemini API key (AIza...)"
              className="cb-input flex-1 px-3 py-2 text-xs font-mono"
            />
            <button
              type="button"
              onClick={handleSaveKey}
              className="cb-btn-accent px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Save Key
            </button>
          </div>
          {keyStatusMsg && (
            <p className="font-semibold" style={{ color: 'var(--cb-accent-text)' }}>
              {keyStatusMsg}
            </p>
          )}
        </div>
      )}

      {/* Error / Invalid Document Banner */}
      {errorMsg && (
        <div
          role="alert"
          className="cb-panel p-4 flex items-start gap-3 text-xs"
          style={{
            borderColor: errorType === 'invalid' ? '#b91c1c' : '#b45309',
            backgroundColor: errorType === 'invalid' ? '#fef2f2' : '#fffbeb',
            color: errorType === 'invalid' ? '#7f1d1d' : '#78350f'
          }}
        >
          {errorType === 'invalid' ? (
            <FileWarning className="w-5 h-5 shrink-0 mt-0.5" style={{ color: '#b91c1c' }} />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" style={{ color: '#b45309' }} />
          )}
          <div className="space-y-2 flex-1">
            <p className="font-extrabold text-sm">
              {errorType === 'invalid'
                ? 'Invalid Document — Not a Medical Prescription'
                : errorType === 'key_missing'
                  ? 'Real-Time Photo OCR Not Configured'
                  : 'Document Scan Failed'}
            </p>
            <p className="leading-relaxed font-medium">{errorMsg}</p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  resetError();
                  setSelectedFile(null);
                  setPreviewUrl(null);
                  setIsSampleSlip(false);
                  fileInputRef.current?.click();
                }}
                className="cb-btn-secondary px-3 py-1.5 text-xs font-bold cursor-pointer"
              >
                Upload Another Document
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Dropzone */}
      <div className="cb-panel p-6 sm:p-8 space-y-6">
        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed p-8 sm:p-12 text-center cursor-pointer transition flex flex-col items-center justify-center space-y-3"
          style={{
            borderColor: isDragging ? 'var(--cb-forest)' : '#9eb5aa',
            backgroundColor: isDragging ? 'var(--cb-teal-tint)' : 'var(--cb-ground)'
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                handleFile(e.target.files[0]);
              }
              e.target.value = '';
            }}
          />

          <div
            className="w-12 h-12 flex items-center justify-center"
            style={{ backgroundColor: 'var(--cb-forest)', color: '#34d399' }}
          >
            <Upload className="w-5 h-5" />
          </div>

          <div>
            <p className="text-sm font-bold" style={{ color: 'var(--cb-ink)' }}>
              Drag and drop discharge PDF, prescription photo, or clinical note
            </p>
            <p className="text-xs mt-1" style={{ color: 'var(--cb-muted)' }}>
              Supports PDF, PNG, JPG, WEBP, or TXT up to 25 MB &bull; Validates document type before extraction
            </p>
          </div>

          <span className="cb-btn-secondary px-4 py-2 text-xs font-bold">
            Select Document File
          </span>
        </div>

        {/* Quick Sample Action */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t text-xs" style={{ borderColor: 'var(--border-subtle)', color: 'var(--cb-muted)' }}>
          <span>Need a sample prescription to preview the workflow?</span>
          <button
            type="button"
            onClick={loadSamplePrescription}
            className="cb-text-link font-bold flex items-center gap-1.5 cursor-pointer bg-transparent border-0 p-0"
            style={{ color: 'var(--cb-accent-text)' }}
          >
            <Stethoscope className="w-4 h-4" />
            <span>Load Sample Clinic Prescription Slip</span>
          </button>
        </div>

        {/* Selected File Card */}
        {selectedFile && (
          <div className="cb-panel-muted p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2" style={{ backgroundColor: '#ffffff', color: 'var(--cb-accent-text)' }}>
                <FileCheck className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold" style={{ color: 'var(--cb-ink)' }}>
                  {selectedFile.name}
                  {isSampleSlip && (
                    <span className="ml-2 font-semibold" style={{ color: 'var(--cb-accent-text)' }}>
                      (Sample)
                    </span>
                  )}
                </p>
                <p className="text-xs tabular-nums" style={{ color: 'var(--cb-muted)' }}>
                  {(selectedFile.size / 1024).toFixed(1)} KB &bull; {selectedFile.type || 'Document'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleProcessScan}
              disabled={isProcessing}
              className="cb-btn-accent tactile-btn inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-extrabold disabled:opacity-50 cursor-pointer"
            >
              {isProcessing ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Scanning...</span>
                </>
              ) : (
                <>
                  <span>Validate &amp; Extract Care Plan</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        )}

        {/* Live Processing Indicator */}
        {isProcessing && (
          <div className="p-4 space-y-2" style={{ backgroundColor: 'var(--cb-teal-tint)', color: 'var(--cb-ink)' }}>
            <div className="flex items-center justify-between gap-2 text-xs font-bold">
              <span className="flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>{processingStep}</span>
              </span>
              <span>Real-Time Scan</span>
            </div>
            <div className="w-full h-2 overflow-hidden" style={{ backgroundColor: 'rgba(13, 31, 24, 0.16)' }}>
              <div className="h-full animate-pulse w-3/4" style={{ backgroundColor: 'var(--cb-forest)' }} />
            </div>
          </div>
        )}

        {/* Image Preview */}
        {previewUrl && (
          <div className="cb-panel-muted p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--cb-ink)' }}>
              <div className="flex items-center gap-1.5">
                <Eye className="w-4 h-4" style={{ color: 'var(--cb-accent-text)' }} />
                <span>Uploaded Document Preview</span>
              </div>
              <span style={{ color: 'var(--cb-accent-text)' }}>Ready to Validate</span>
            </div>
            <img
              src={previewUrl}
              alt="Uploaded document preview"
              className="max-h-72 mx-auto object-contain bg-white border"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
