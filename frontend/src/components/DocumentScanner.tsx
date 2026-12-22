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
  FileWarning
} from 'lucide-react';
import { uploadDocument, ingestDocument, fetchGeminiConfig, ApiError, IngestResponse } from '../api/client';
import { generateResilientCarePlan, createSampleClinicSlip } from '../api/resilientEngine';

interface DocumentScannerProps {
  onScanComplete: (response: IngestResponse, documentUrl?: string) => void;
  patientName?: string;
}

/** Downscales large smartphone photos client-side so uploads and Vision OCR stay fast. */
async function compressImageIfNeeded(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  if (file.size < 900 * 1024) return file;

  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      if (scale === 1 && file.size < 1.5 * 1024 * 1024) {
        resolve(file);
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const name = file.name.replace(/\.\w+$/, '') + '.jpg';
          resolve(new File([blob], name, { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.85
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export const DocumentScanner: React.FC<DocumentScannerProps> = ({
  onScanComplete,
  patientName
}) => {
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processingStep, setProcessingStep] = useState<string>('');
  const [ocrProgress, setOcrProgress] = useState<number>(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isSampleSlip, setIsSampleSlip] = useState<boolean>(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorType, setErrorType] = useState<'invalid' | 'retryable' | 'error' | null>(null);
  const [serverHasVision, setServerHasVision] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const progressTimersRef = useRef<number[]>([]);

  const clearProgressTimers = () => {
    progressTimersRef.current.forEach((id) => window.clearTimeout(id));
    progressTimersRef.current = [];
  };

  useEffect(() => {
    if (errorMsg && resultRef.current) {
      resultRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [errorMsg]);

  useEffect(() => {
    fetchGeminiConfig()
      .then((cfg) => setServerHasVision(Boolean(cfg.has_key)))
      .catch(() => setServerHasVision(false));
    return () => clearProgressTimers();
  }, []);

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

  const runBrowserOcr = async (file: File): Promise<{ text: string; confidence: number }> => {
    setProcessingStep('Loading image text reader...');
    setOcrProgress(12);

    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng', 1, {
      logger: (msg) => {
        if (msg.status === 'recognizing text' && typeof msg.progress === 'number') {
          const pct = Math.max(15, Math.min(92, Math.round(15 + msg.progress * 77)));
          setOcrProgress(pct);
          setProcessingStep(`Reading text from document (${Math.round(msg.progress * 100)}%)...`);
        }
      }
    });

    try {
      const result = await worker.recognize(file);
      return {
        text: (result?.data?.text || '').trim(),
        confidence: typeof result?.data?.confidence === 'number' ? Math.round(result.data.confidence) : 0
      };
    } finally {
      await worker.terminate();
    }
  };

  const handleProcessScan = async () => {
    if (!selectedFile) {
      setErrorType('error');
      setErrorMsg('Please select a prescription image, discharge PDF, or clinical text file first.');
      return;
    }

    clearProgressTimers();
    setIsProcessing(true);
    setOcrProgress(15);
    resetError();

    try {
      // Explicit sample slip button previews the workflow directly
      if (isSampleSlip) {
        setProcessingStep('Loading sample prescription care plan...');
        const sampleRes = generateResilientCarePlan(selectedFile, patientName, 'gemini-3.5-flash-lite');
        onScanComplete(sampleRes, previewUrl || undefined);
        return;
      }

      const isImage = selectedFile.type.startsWith('image/');

      // Images without server-side Vision run real-time browser OCR
      if (isImage && !serverHasVision) {
        const { text: extractedText, confidence } = await runBrowserOcr(selectedFile);
        if (extractedText.length < 12) {
          throw new ApiError(
            'Invalid document: no readable medical text was found in this image. Please upload a clear, well-lit photo of a prescription or discharge summary.',
            422
          );
        }

        setOcrProgress(94);
        setProcessingStep('Validating document & looking up medicine details...');
        const res = await ingestDocument({
          raw_text: extractedText,
          patient_name: patientName,
          ocr_source: 'browser_ocr_photo',
          ocr_confidence: confidence
        });
        setOcrProgress(100);
        onScanComplete(res, previewUrl || undefined);
        return;
      }

      // PDFs, TXT files, or images via fast single-pass server Vision
      setProcessingStep('Uploading document...');
      setOcrProgress(22);
      const fileToSend = isImage ? await compressImageIfNeeded(selectedFile) : selectedFile;

      progressTimersRef.current = [
        window.setTimeout(() => {
          setOcrProgress(45);
          setProcessingStep('Validating prescription & reading text...');
        }, 900),
        window.setTimeout(() => {
          setOcrProgress(68);
          setProcessingStep('Extracting medications & checking illness uses...');
        }, 2800),
        window.setTimeout(() => {
          setOcrProgress(84);
          setProcessingStep('Almost done — finalizing safety checks...');
        }, 6500),
        window.setTimeout(() => {
          setOcrProgress(92);
          setProcessingStep('Still working — trying backup reader if busy...');
        }, 12000)
      ];

      const res = await uploadDocument(fileToSend, patientName);
      clearProgressTimers();
      setOcrProgress(100);
      onScanComplete(res, previewUrl || undefined);
    } catch (err: any) {
      clearProgressTimers();
      const message = err?.message || 'Unable to scan this document. Please try again.';
      const status = err instanceof ApiError ? err.status : 0;
      const isInvalid =
        (err instanceof ApiError && err.isInvalidDocument) ||
        message.toLowerCase().startsWith('invalid document');
      const isRetryable = status === 503 || status === 504 || status === 429;

      if (isInvalid) {
        setErrorType('invalid');
        setErrorMsg(message);
      } else if (isRetryable) {
        setErrorType('retryable');
        setErrorMsg(message);
      } else {
        setErrorType('error');
        setErrorMsg('Unable to read this document right now. Please tap Retry Scan or try a clear photo or PDF.');
      }
    } finally {
      clearProgressTimers();
      setIsProcessing(false);
      setProcessingStep('');
      setOcrProgress(0);
    }
  };

  const loadSamplePrescription = async () => {
    const { file, dataUrl } = await createSampleClinicSlip(patientName);
    setSelectedFile(file);
    setIsSampleSlip(true);
    setPreviewUrl(dataUrl);
    resetError();
  };

  const resetSelection = () => {
    resetError();
    setSelectedFile(null);
    setPreviewUrl(null);
    setIsSampleSlip(false);
    fileInputRef.current?.click();
  };

  return (
    <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 space-y-6">
      {/* Header */}
      <div
        className="border-b pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="space-y-1.5">
          <h1
            className="text-2xl sm:text-3xl font-extrabold tracking-tight"
            style={{ color: 'var(--cb-ink)' }}
          >
            Document &amp; Prescription Scanner
          </h1>
          <p className="text-sm leading-relaxed max-w-2xl" style={{ color: 'var(--cb-muted)' }}>
            Upload hospital discharge PDFs, typed prescriptions, or clinic photos. Each medicine is cross-checked against Indian &amp; OpenFDA references — verify handwritten slips against your pharmacy strip.
          </p>
        </div>

        <span className="cb-badge-ok inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold shrink-0 self-start sm:self-auto">
          <CheckCircle className="w-3.5 h-3.5" />
          <span>OCR Ready</span>
        </span>
      </div>

      {/* Upload Dropzone Card */}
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
              Supports PDF, PNG, JPG, WEBP, or TXT &bull; Automatic non-medical document rejection
            </p>
          </div>

          <span className="cb-btn-secondary px-4 py-2 text-xs font-bold">
            Select Document File
          </span>
        </div>

        {/* Sample Prescription Link */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t text-xs"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--cb-muted)' }}
        >
          <span>Want to preview the full care plan workflow first?</span>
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

        {/* Selected File Action Row */}
        {selectedFile && (
          <div className="cb-panel-muted p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 shrink-0" style={{ backgroundColor: '#ffffff', color: 'var(--cb-accent-text)' }}>
                <FileCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold truncate" style={{ color: 'var(--cb-ink)' }}>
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
              className="cb-btn-accent tactile-btn inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-extrabold disabled:opacity-50 cursor-pointer shrink-0"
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

        {/* Live OCR Progress */}
        {isProcessing && (
          <div
            className="p-4 space-y-2"
            style={{ backgroundColor: 'var(--cb-teal-tint)', color: 'var(--cb-ink)' }}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-bold">
              <span className="flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>{processingStep}</span>
              </span>
              <span className="tabular-nums">{ocrProgress}%</span>
            </div>
            <div className="w-full h-2 overflow-hidden" style={{ backgroundColor: 'rgba(13, 31, 24, 0.16)' }}>
              <div
                className="h-full transition-all duration-500 ease-out"
                style={{ width: `${ocrProgress}%`, backgroundColor: 'var(--cb-forest)' }}
              />
            </div>
          </div>
        )}

        {/* Inline Invalid Document / Busy / Scan Error Alert */}
        {errorMsg && (
          <div
            ref={resultRef}
            role="alert"
            className="p-4 sm:p-5 flex items-start gap-3 text-sm"
            style={{
              backgroundColor: errorType === 'retryable' ? '#fffbeb' : '#fef2f2',
              border: `1px solid ${errorType === 'retryable' ? '#d97706' : '#dc2626'}`,
              color: errorType === 'retryable' ? '#78350f' : '#7f1d1d'
            }}
          >
            {errorType === 'invalid' ? (
              <FileWarning className="w-5 h-5 shrink-0 mt-0.5" style={{ color: '#b91c1c' }} />
            ) : (
              <AlertCircle
                className="w-5 h-5 shrink-0 mt-0.5"
                style={{ color: errorType === 'retryable' ? '#b45309' : '#b91c1c' }}
              />
            )}
            <div className="space-y-2.5 flex-1 min-w-0">
              <div className="space-y-1">
                <p className="font-extrabold text-sm">
                  {errorType === 'invalid'
                    ? 'Invalid Document'
                    : errorType === 'retryable'
                      ? 'Scanner Temporarily Busy'
                      : 'Unable to Scan Document'}
                </p>
                <p className="text-xs leading-relaxed break-words">{errorMsg}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {errorType !== 'invalid' && selectedFile && (
                  <button
                    type="button"
                    onClick={handleProcessScan}
                    className="cb-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Scan</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={resetSelection}
                  className="cb-btn-secondary px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                >
                  Choose Another File
                </button>
              </div>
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
              <span style={{ color: errorType === 'invalid' ? '#b91c1c' : 'var(--cb-accent-text)' }}>
                {errorType === 'invalid' ? 'Rejected — Not a Prescription' : 'Ready to Validate'}
              </span>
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
