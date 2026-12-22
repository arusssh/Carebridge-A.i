import React, { useState } from 'react';
import { Camera, FileText, ArrowRight } from 'lucide-react';
import { Navigation } from './components/Navigation';
import { IngestionHub } from './components/IngestionHub';
import { DocumentScanner } from './components/DocumentScanner';
import { ValidationReview } from './components/ValidationReview';
import { CarePlanView } from './components/CarePlanView';
import { TimelineView } from './components/TimelineView';
import { TaskTracker } from './components/TaskTracker';
import { NotificationCenter } from './components/NotificationCenter';
import { CaregiverPortal } from './components/CaregiverPortal';
import { BenchmarkDashboard } from './components/BenchmarkDashboard';
import { ClarificationModal } from './components/ClarificationModal';
import { AuthScreen } from './components/AuthScreen';
import { LandingPage } from './components/LandingPage';
import { createSampleClinicSlip, generateResilientCarePlan } from './api/resilientEngine';

import { 
  CarePlan, 
  SafetyAuditResult, 
  TimelineBucket, 
  AdherenceStats, 
  ValidationStatus,
  TaskStatus,
  AuthUser 
} from './types';
import { 
  ingestDocument, 
  validateItem, 
  updateTaskStatus, 
  fetchCarePlan,
  IngestResponse
} from './api/client';

export function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    try {
      const saved = localStorage.getItem('carebridge_auth_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [showLanding, setShowLanding] = useState<boolean>(() => {
    try {
      return !localStorage.getItem('carebridge_auth_user');
    } catch {
      return true;
    }
  });
  const [showAuth, setShowAuth] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<string>('scanner');
  const [activePersona, setActivePersona] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('carebridge_auth_user');
      if (saved) {
        const u = JSON.parse(saved);
        return `${u.name} (${u.role})`;
      }
    } catch {}
    return 'Arjun (Patient)';
  });

  const [carePlan, setCarePlan] = useState<CarePlan | null>(null);
  const [safetyAudit, setSafetyAudit] = useState<SafetyAuditResult | null>(null);
  const [timeline, setTimeline] = useState<TimelineBucket[]>([]);
  const [adherence, setAdherence] = useState<AdherenceStats | null>(null);
  const [scannedDocumentUrl, setScannedDocumentUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isQuestionsOpen, setIsQuestionsOpen] = useState<boolean>(false);

  const handleLogin = (user: AuthUser) => {
    setCurrentUser(user);
    setShowAuth(false);
    setShowLanding(false);
    try {
      localStorage.setItem('carebridge_auth_user', JSON.stringify(user));
    } catch (e) {
      console.error('Storage error:', e);
    }
    setActivePersona(`${user.name} (${user.role})`);
    setActiveTab('scanner');
  };

  const ensureDemoSession = (name: string) => {
    const cleanName = name.trim() || 'Arjun';
    const user: AuthUser = {
      name: cleanName,
      mrn: 'MRN-48201',
      role: 'Patient',
      facility: 'KIET Campus Clinical Center',
      loginTime: new Date().toISOString()
    };
    setCurrentUser(user);
    setActivePersona(`${user.name} (${user.role})`);
    try {
      localStorage.setItem('carebridge_auth_user', JSON.stringify(user));
    } catch {}
    return cleanName;
  };

  const handleTryLiveDemo = async (patientName?: string) => {
    const cleanName = ensureDemoSession(patientName || 'Arjun');
    const { file, dataUrl } = await createSampleClinicSlip(cleanName);
    const res = generateResilientCarePlan(file, cleanName, 'gemini-3.5-flash-lite');
    setCarePlan(res.care_plan);
    setSafetyAudit(res.safety_audit);
    setTimeline(res.timeline);
    setAdherence(res.adherence);
    setScannedDocumentUrl(dataUrl);
    setShowAuth(false);
    setShowLanding(false);
    setActiveTab('careplan');
  };

  const handleOpenLandingDestination = (tab: 'scanner' | 'benchmarks') => {
    if (!currentUser) {
      ensureDemoSession('Arjun');
    }
    setShowAuth(false);
    setShowLanding(false);
    setActiveTab(tab);
  };

  const handleSignOut = () => {
    setCurrentUser(null);
    setCarePlan(null);
    setSafetyAudit(null);
    setTimeline([]);
    setAdherence(null);
    setScannedDocumentUrl(null);
    try {
      localStorage.removeItem('carebridge_auth_user');
    } catch {}
    setShowAuth(false);
    setShowLanding(true);
    setActiveTab('scanner');
  };

  const handleIngest = async (rawText: string, patientName: string, presetId?: string) => {
    setIsLoading(true);
    try {
      const response = await ingestDocument({
        raw_text: rawText,
        patient_name: patientName,
        preset_id: presetId
      });
      setCarePlan(response.care_plan);
      setSafetyAudit(response.safety_audit);
      setTimeline(response.timeline);
      setAdherence(response.adherence);
      setActiveTab('careplan');
    } catch (err: any) {
      alert(`Ingestion error: ${err.message || 'Failed to process document'}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleScanComplete = (res: IngestResponse, docUrl?: string) => {
    setCarePlan(res.care_plan);
    setSafetyAudit(res.safety_audit);
    setTimeline(res.timeline);
    setAdherence(res.adherence);
    if (docUrl) {
      setScannedDocumentUrl(docUrl);
    }
    setActiveTab('careplan');
  };

  const handleRefreshCarePlan = async () => {
    if (!carePlan) return;
    try {
      const res = await fetchCarePlan(carePlan.id);
      setCarePlan(res.care_plan);
      setSafetyAudit(res.safety_audit);
      setTimeline(res.timeline);
      setAdherence(res.adherence);
    } catch (err) {
      console.log('Error refreshing care plan:', err);
    }
  };

  const handleValidateItem = async (
    itemType: 'medication' | 'appointment' | 'task',
    itemId: string,
    newStatus: ValidationStatus,
    updatedFields?: Record<string, any>,
    clarificationNote?: string
  ) => {
    if (!carePlan) return;
    try {
      const res = await validateItem(carePlan.id, {
        item_type: itemType,
        item_id: itemId,
        new_status: newStatus,
        updated_fields: updatedFields,
        clarification_note: clarificationNote
      });

      const updatedPlan = { ...carePlan };
      if (itemType === 'medication') {
        updatedPlan.medications = updatedPlan.medications.map(m => 
          m.id === itemId ? { ...m, ...res.updated_item } : m
        );
      } else if (itemType === 'appointment') {
        updatedPlan.appointments = updatedPlan.appointments.map(a => 
          a.id === itemId ? { ...a, ...res.updated_item } : a
        );
      } else if (itemType === 'task') {
        updatedPlan.tasks = updatedPlan.tasks.map(t => 
          t.id === itemId ? { ...t, ...res.updated_item } : t
        );
      }

      setCarePlan(updatedPlan);
      setSafetyAudit(res.safety_audit);
    } catch (err: any) {
      alert(`Validation error: ${err.message}`);
    }
  };

  const handleUpdateTaskStatus = async (taskId: string, newStatus: TaskStatus, notes?: string) => {
    if (!carePlan) return;
    try {
      const res = await updateTaskStatus(carePlan.id, taskId, {
        status: newStatus,
        completion_notes: notes
      });

      const updatedPlan = { ...carePlan };
      updatedPlan.tasks = updatedPlan.tasks.map(t => 
        t.id === taskId ? { ...t, ...res.task } : t
      );
      setCarePlan(updatedPlan);
      setAdherence(res.adherence);
    } catch (err: any) {
      alert(`Task update error: ${err.message}`);
    }
  };

  if (showLanding) {
    return (
      <LandingPage
        onTryDemo={handleTryLiveDemo}
        onOpenScanner={() => handleOpenLandingDestination('scanner')}
        onOpenBenchmarks={() => handleOpenLandingDestination('benchmarks')}
        onOpenSignIn={() => {
          setShowLanding(false);
          setShowAuth(true);
        }}
      />
    );
  }

  if (!currentUser || showAuth) {
    return (
      <AuthScreen
        onLogin={handleLogin}
        onBackToLanding={() => {
          setShowAuth(false);
          setShowLanding(true);
        }}
      />
    );
  }

  const renderEmptyState = (tabTitle: string) => (
    <div className="max-w-2xl mx-auto py-16 px-4 text-center">
      <div className="cb-panel p-8 sm:p-12 space-y-5">
        <div
          className="w-12 h-12 flex items-center justify-center mx-auto"
          style={{ backgroundColor: 'var(--cb-teal-tint)', color: 'var(--cb-forest)' }}
        >
          <Camera className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-lg font-bold" style={{ color: 'var(--cb-ink)' }}>
            No Medical Document Processed Yet
          </h3>
          <p className="text-sm max-w-md mx-auto leading-relaxed" style={{ color: 'var(--cb-muted)' }}>
            Welcome, <strong style={{ color: 'var(--cb-ink)' }}>{currentUser.name}</strong>. Upload or scan your discharge report or prescription slip to populate {tabTitle.toLowerCase()}.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => setActiveTab('scanner')}
            className="cb-btn-accent tactile-btn w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>Scan Medical Document</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ingest')}
            className="cb-btn-secondary w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold cursor-pointer"
          >
            <FileText className="w-4 h-4" style={{ color: 'var(--cb-accent-text)' }} />
            <span>Manual Text Intake</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen flex flex-col font-sans"
      style={{ backgroundColor: 'var(--cb-ground)', color: 'var(--cb-ink)' }}
    >
      {/* Navigation Header */}
      <Navigation
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        carePlan={carePlan}
        safetyAudit={safetyAudit}
        onOpenQuestions={() => setIsQuestionsOpen(true)}
        activePersona={activePersona}
        currentUser={currentUser}
        onSignOut={handleSignOut}
        onReturnHome={() => setShowLanding(true)}
      />

      {/* Main Tab Content */}
      <main key={activeTab} className="flex-1 pb-16 cb-view-enter">
        {activeTab === 'scanner' && (
          <DocumentScanner
            onScanComplete={handleScanComplete}
            patientName={carePlan?.patient_name || currentUser.name}
          />
        )}

        {activeTab === 'ingest' && (
          <IngestionHub 
            onIngest={handleIngest} 
            isLoading={isLoading} 
            defaultPatientName={carePlan?.patient_name || currentUser.name}
          />
        )}

        {activeTab === 'validation' && (
          carePlan && safetyAudit ? (
            <ValidationReview
              carePlan={carePlan}
              safetyAudit={safetyAudit}
              documentImageUrl={scannedDocumentUrl}
              onValidateItem={handleValidateItem}
              onProceedToCarePlan={() => setActiveTab('careplan')}
            />
          ) : (
            renderEmptyState('Clinical Validation Review')
          )
        )}

        {activeTab === 'careplan' && (
          carePlan && safetyAudit ? (
            <CarePlanView
              carePlan={carePlan}
              safetyAudit={safetyAudit}
              timeline={timeline}
              adherence={adherence}
              userMrn={currentUser.mrn}
              documentImageUrl={scannedDocumentUrl}
              onUpdateTaskStatus={handleUpdateTaskStatus}
              onOpenQuestions={() => setIsQuestionsOpen(true)}
              onNavigateTab={setActiveTab}
            />
          ) : (
            renderEmptyState('Care Plan Overview')
          )
        )}

        {activeTab === 'timeline' && (
          carePlan ? (
            <TimelineView
              carePlan={carePlan}
              timeline={timeline}
            />
          ) : (
            renderEmptyState('Recovery Timeline')
          )
        )}

        {activeTab === 'tasks' && (
          carePlan && adherence ? (
            <TaskTracker
              carePlan={carePlan}
              adherence={adherence}
              onUpdateTaskStatus={handleUpdateTaskStatus}
            />
          ) : (
            renderEmptyState('Daily Checklist')
          )
        )}

        {activeTab === 'notifications' && (
          carePlan ? (
            <NotificationCenter
              carePlan={carePlan}
              onTaskCompletedFromSMS={handleRefreshCarePlan}
            />
          ) : (
            renderEmptyState('Alerts & Notifications')
          )
        )}

        {activeTab === 'caregivers' && (
          carePlan ? (
            <CaregiverPortal
              carePlan={carePlan}
              activePersona={activePersona}
              setActivePersona={setActivePersona}
              onRefreshCarePlan={handleRefreshCarePlan}
            />
          ) : (
            renderEmptyState('Care Circle Portal')
          )
        )}

        {activeTab === 'benchmarks' && (
          <BenchmarkDashboard />
        )}
      </main>

      {/* Doctor Clarification Modal */}
      {carePlan && safetyAudit && (
        <ClarificationModal
          isOpen={isQuestionsOpen}
          onClose={() => setIsQuestionsOpen(false)}
          carePlan={carePlan}
          safetyAudit={safetyAudit}
        />
      )}

      {/* Footer */}
      <footer
        className="py-6 text-xs"
        style={{ backgroundColor: 'var(--cb-forest-deep)', color: '#a8c6b8' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <p className="font-semibold" style={{ color: '#f4f7f5' }}>
            &copy; {new Date().getFullYear()} CareBridge &mdash; Post-Discharge Validation &amp; Home Recovery
          </p>
          <p style={{ color: '#a8c6b8' }}>
            Informational care coordination. Confirm dosage changes with your clinician.
          </p>
        </div>
      </footer>
    </div>
  );
}

export default App;
