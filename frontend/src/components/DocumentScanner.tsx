import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  Camera,
  FileText,
  Check,
  X,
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
  const photoInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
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
  };

  return (
    <div className="max-w-6xl mx-auto py-8 px-4 sm:px-6 lg:px-8 flex flex-col gap-6">
      {/* Hidden file inputs so phone users get a direct Photo vs PDF choice */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.txt,image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files[0]) handleFile(e.target.files[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={photoInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files[0]) handleFile(e.target.files[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept=".pdf,.txt"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files[0]) handleFile(e.target.files[0]);
          e.target.value = '';
        }}
      />

      {/* Calm Header — one title, one sentence, status + sample link */}
      <div
        className="border-b pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-col gap-1.5">
          <h1
            className="text-2xl sm:text-3xl font-extrabold"
            style={{ color: 'var(--cb-ink)', letterSpacing: '-0.025em', lineHeight: 1.12 }}
          >
            Scan a prescription
          </h1>
          <p className="text-sm sm:text-[15px]" style={{ color: 'var(--cb-muted)', maxWidth: '52ch', lineHeight: 1.55 }}>
            Upload a clear photo or PDF. We check every medicine and flag anything unclear for you to confirm.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <span className="cb-badge-ok inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold">
            <CheckCircle className="w-3.5 h-3.5" />
            <span>OCR Ready</span>
          </span>
          <button
            type="button"
            onClick={loadSamplePrescription}
            className="cb-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            <Stethoscope className="w-3.5 h-3.5" style={{ color: 'var(--cb-accent-text)' }} />
            <span>Try Sample Slip</span>
          </button>
        </div>
      </div>

      {/* Main Split Clinical Desk — Upload left, Guidance / Live Preview right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* LEFT: Upload Desk or Active Selected File */}
        <div className="lg:col-span-7 cb-panel p-6 sm:p-8 flex flex-col gap-5">
          {!selectedFile ? (
            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className="flex-1 min-h-[300px] border-2 border-dashed p-6 sm:p-10 text-center transition flex flex-col items-center justify-center gap-5"
              style={{
                borderColor: isDragging ? 'var(--cb-forest)' : '#a9beb4',
                backgroundColor: isDragging ? 'var(--cb-teal-tint)' : 'var(--cb-ground)'
              }}
            >
              <div
                className="w-12 h-12 flex items-center justify-center"
                style={{ backgroundColor: 'var(--cb-forest)', color: '#34d399' }}
              >
                <Upload className="w-5 h-5" />
              </div>

              <div className="flex flex-col gap-1.5">
                <p className="text-base font-bold" style={{ color: 'var(--cb-ink)', lineHeight: 1.3 }}>
                  Drop your prescription or PDF here
                </p>
                <p className="text-sm" style={{ color: 'var(--cb-muted)', lineHeight: 1.5 }}>
                  Or choose how you want to add it
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 w-full">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="cb-btn-primary tactile-btn inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] text-sm font-bold cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Upload Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="cb-btn-secondary inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] text-sm font-bold cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Upload PDF</span>
                </button>
              </div>

              <p className="text-xs" style={{ color: 'var(--cb-muted)' }}>
                Supports JPG, PNG, WEBP, PDF, or TXT
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-5 flex-1">
              {/* Selected File Summary */}
              <div className="cb-panel-muted p-4 sm:p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2.5 shrink-0" style={{ backgroundColor: '#ffffff', color: 'var(--cb-accent-text)' }}>
                    <FileCheck className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex flex-col gap-0.5">
                    <p className="text-sm font-bold truncate" style={{ color: 'var(--cb-ink)' }}>
                      {selectedFile.name}
                      {isSampleSlip && (
                        <span className="ml-2 font-semibold text-xs" style={{ color: 'var(--cb-accent-text)' }}>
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
                  onClick={resetSelection}
                  disabled={isProcessing}
                  className="cb-btn-secondary px-3 py-2 text-xs font-bold cursor-pointer shrink-0 disabled:opacity-50"
                >
                  Change file
                </button>
              </div>

              {/* Primary Action */}
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleProcessScan}
                  disabled={isProcessing}
                  className="cb-btn-accent tactile-btn w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] text-sm font-extrabold disabled:opacity-60 cursor-pointer"
                >
                  {isProcessing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Reading your document...</span>
                    </>
                  ) : (
                    <>
                      <span>Validate &amp; Extract Care Plan</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
                {!isProcessing && !errorMsg && (
                  <p className="text-xs text-center" style={{ color: 'var(--cb-muted)' }}>
                    Usually takes 4&ndash;7 seconds. You&apos;ll review every medicine before saving.
                  </p>
                )}
              </div>

              {/* Live OCR Progress */}
              {isProcessing && (
                <div
                  className="p-4 flex flex-col gap-2.5"
                  style={{ backgroundColor: 'var(--cb-teal-tint)', color: 'var(--cb-ink)' }}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span className="flex items-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span>{processingStep}</span>
                    </span>
                    <span className="tabular-nums shrink-0">{ocrProgress}%</span>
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
                  <div className="flex flex-col gap-3 flex-1 min-w-0">
                    <div className="flex flex-col gap-1">
                      <p className="font-extrabold text-sm">
                        {errorType === 'invalid'
                          ? 'Invalid Document'
                          : errorType === 'retryable'
                            ? 'Scanner Temporarily Busy'
                            : 'Unable to Scan Document'}
                      </p>
                      <p className="text-xs break-words" style={{ lineHeight: 1.55 }}>{errorMsg}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {errorType !== 'invalid' && (
                        <button
                          type="button"
                          onClick={handleProcessScan}
                          className="cb-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Retry Scan</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="cb-btn-secondary px-3.5 py-2 text-xs font-bold cursor-pointer"
                      >
                        Choose Another File
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Subtle drop target hint to swap file */}
              {!isProcessing && !errorMsg && (
                <div
                  onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-auto border border-dashed px-4 py-3 text-center text-xs cursor-pointer transition"
                  style={{
                    borderColor: isDragging ? 'var(--cb-forest)' : 'var(--border-subtle)',
                    backgroundColor: isDragging ? 'var(--cb-teal-tint)' : 'transparent',
                    color: 'var(--cb-muted)'
                  }}
                >
                  Wrong file? Drop another photo/PDF here or click to replace.
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT: Calm Guide (before upload) or Live Preview (after upload) */}
        <aside className="lg:col-span-5 flex flex-col">
          {!selectedFile ? (
            <div
              className="flex-1 p-6 sm:p-7 flex flex-col justify-between gap-6"
              style={{ backgroundColor: 'var(--cb-surface)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="flex flex-col gap-4">
                <h2 className="text-base font-extrabold" style={{ color: 'var(--cb-ink)', lineHeight: 1.25 }}>
                  For best results
                </h2>

                <ul className="list-none p-0 m-0 flex flex-col gap-3 text-sm" style={{ color: 'var(--cb-ink)', lineHeight: 1.45 }}>
                  <li className="flex items-start gap-2.5">
                    <span className="p-0.5 mt-0.5 shrink-0" style={{ backgroundColor: 'var(--cb-teal-tint)', color: 'var(--cb-accent-text)' }}>
                      <Check className="w-3.5 h-3.5" />
                    </span>
                    <span>Take the photo flat in bright, even light</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="p-0.5 mt-0.5 shrink-0" style={{ backgroundColor: 'var(--cb-teal-tint)', color: 'var(--cb-accent-text)' }}>
                      <Check className="w-3.5 h-3.5" />
                    </span>
                    <span>Keep the doctor header and all medicines visible</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="p-0.5 mt-0.5 shrink-0" style={{ backgroundColor: 'var(--cb-amber)', color: '#1a1608' }}>
                      <X className="w-3.5 h-3.5" />
                    </span>
                    <span>Avoid blur, angled shots, or heavy shadows</span>
                  </li>
                </ul>
              </div>

              <div className="p-4 flex flex-col gap-2.5" style={{ backgroundColor: '#ffffff' }}>
                <p className="text-xs font-extrabold" style={{ color: 'var(--cb-ink)' }}>
                  What happens next
                </p>
                <div className="flex flex-col gap-1.5 text-xs" style={{ color: 'var(--cb-muted)', lineHeight: 1.5 }}>
                  <p><strong style={{ color: 'var(--cb-ink)' }}>1. Filter</strong> — blocks non-medical files automatically</p>
                  <p><strong style={{ color: 'var(--cb-ink)' }}>2. Decode</strong> — checks Indian &amp; OpenFDA medicine uses</p>
                  <p><strong style={{ color: 'var(--cb-ink)' }}>3. Confirm</strong> — review side-by-side before saving</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 cb-panel-muted p-5 sm:p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2 text-xs font-bold" style={{ color: 'var(--cb-ink)' }}>
                <div className="flex items-center gap-1.5">
                  <Eye className="w-4 h-4 shrink-0" style={{ color: 'var(--cb-accent-text)' }} />
                  <span>Document Preview</span>
                </div>
                <span style={{ color: errorType === 'invalid' ? '#b91c1c' : 'var(--cb-accent-text)' }}>
                  {errorType === 'invalid' ? 'Not a Prescription' : 'Ready to Validate'}
                </span>
              </div>

              {previewUrl ? (
                <div className="flex-1 flex items-center justify-center bg-white border p-3" style={{ borderColor: 'var(--border-subtle)' }}>
                  <img
                    src={previewUrl}
                    alt="Uploaded document preview"
                    className="max-h-[340px] w-full object-contain"
                  />
                </div>
              ) : (
                <div
                  className="flex-1 min-h-[220px] flex flex-col items-center justify-center gap-3 p-6 text-center bg-white border"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <FileText className="w-8 h-8" style={{ color: 'var(--cb-accent-text)' }} />
                  <p className="text-sm font-bold" style={{ color: 'var(--cb-ink)' }}>
                    {selectedFile.name}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--cb-muted)', maxWidth: '28ch', lineHeight: 1.5 }}>
                    PDF and text files are read directly on the server when you click Validate.
                  </p>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
