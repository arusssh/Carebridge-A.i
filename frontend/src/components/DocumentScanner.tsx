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
  const [errorType, setErrorType] = useState<'invalid' | 'error' | null>(null);
  const [serverHasVision, setServerHasVision] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (errorMsg && resultRef.current) {
      resultRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [errorMsg]);

  useEffect(() => {
    fetchGeminiConfig()
      .then((cfg) => setServerHasVision(Boolean(cfg.has_key)))
      .catch(() => setServerHasVision(false));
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
    setOcrProgress(10);

    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng', 1, {
      logger: (msg) => {
        if (msg.status === 'recognizing text' && typeof msg.progress === 'number') {
          const pct = Math.max(15, Math.min(95, Math.round(15 + msg.progress * 80)));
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

    setIsProcessing(true);
    setOcrProgress(12);
    resetError();

    try {
      // Explicit sample slip button previews the workflow directly
      if (isSampleSlip) {
        setProcessingStep('Loading sample prescription care plan...');
        const sampleRes = generateResilientCarePlan(selectedFile, patientName, 'gemini-2.5-flash');
        onScanComplete(sampleRes, previewUrl || undefined);
        return;
      }

      const isImage = selectedFile.type.startsWith('image/');

      // Images without server-side Vision run real-time browser OCR (no API key required)
      if (isImage && !serverHasVision) {
        const { text: extractedText, confidence } = await runBrowserOcr(selectedFile);
        if (extractedText.length < 12) {
          throw new ApiError(
            'Invalid document: no readable medical text was found in this image. Please upload a clear, well-lit photo of a prescription or discharge summary.',
            422
          );
        }

        setOcrProgress(96);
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

      // PDFs, TXT files, or images when server Vision is active
      setProcessingStep('Validating document & extracting text in real time...');
      setOcrProgress(55);
      const res = await uploadDocument(selectedFile, patientName);
      setOcrProgress(100);
      onScanComplete(res, previewUrl || undefined);
    } catch (err: any) {
      const message = err?.message || 'Unable to scan this document. Please try again.';
      const isInvalid =
        (err instanceof ApiError && err.isInvalidDocument) ||
        message.toLowerCase().startsWith('invalid document');

      setErrorType(isInvalid ? 'invalid' : 'error');
      setErrorMsg(
        isInvalid
          ? message
          : 'Could not read text from this document. Please upload a clearer photo, a text-based PDF, or paste the text in Manual Intake.'
      );
    } finally {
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
            Best accuracy on typed discharge PDFs and digital prescriptions. Handwritten photos produce a draft reading — verify each medicine&rsquo;s illness use against your original slip and pharmacy strip.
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
              Supports PDF, PNG, JPG, WEBP, or TXT up to 25 MB &bull; Automatic non-medical document rejection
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
                className="h-full transition-all duration-300"
                style={{ width: `${ocrProgress}%`, backgroundColor: 'var(--cb-forest)' }}
              />
            </div>
          </div>
        )}

        {/* Inline Invalid Document / Scan Error Alert (shown right where user clicked) */}
        {errorMsg && (
          <div
            ref={resultRef}
            role="alert"
            className="p-4 sm:p-5 flex items-start gap-3 text-sm"
            style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #dc2626',
              color: '#7f1d1d'
            }}
          >
            {errorType === 'invalid' ? (
              <FileWarning className="w-5 h-5 shrink-0 mt-0.5" style={{ color: '#b91c1c' }} />
            ) : (
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" style={{ color: '#b91c1c' }} />
            )}
            <div className="space-y-2.5 flex-1">
              <div className="space-y-1">
                <p className="font-extrabold text-sm" style={{ color: '#7f1d1d' }}>
                  {errorType === 'invalid' ? 'Invalid Document' : 'Unable to Scan Document'}
                </p>
                <p className="text-xs leading-relaxed" style={{ color: '#7f1d1d' }}>
                  {errorMsg}
                </p>
              </div>
              <button
                type="button"
                onClick={resetSelection}
                className="cb-btn-secondary px-3.5 py-1.5 text-xs font-bold cursor-pointer"
              >
                Choose Another File
              </button>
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
