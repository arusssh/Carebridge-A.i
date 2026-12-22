import React, { useState } from 'react';
import {
  ShieldCheck,
  User,
  Hospital,
  ArrowRight,
  ArrowLeft,
  FileCheck
} from 'lucide-react';
import { AuthUser } from '../types';
import { BrandLogo } from './BrandLogo';

interface AuthScreenProps {
  onLogin: (user: AuthUser) => void;
  onBackToLanding?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onLogin, onBackToLanding }) => {
  const [name, setName] = useState<string>('');
  const [mrn, setMrn] = useState<string>('');
  const [role, setRole] = useState<'Patient' | 'Clinician'>('Patient');
  const [facility, setFacility] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please provide your full legal name to proceed.');
      return;
    }
    const cleanMrn = mrn.trim() || `MRN-${Math.floor(10000 + Math.random() * 90000)}`;

    const authUser: AuthUser = {
      name: name.trim(),
      mrn: cleanMrn,
      role,
      facility: facility.trim() || 'Regional Medical Center',
      loginTime: new Date().toISOString()
    };

    onLogin(authUser);
  };

  const handleQuickLogin = (
    demoName: string,
    demoRole: 'Patient' | 'Clinician',
    demoMrn: string
  ) => {
    setName(demoName);
    setRole(demoRole);
    setMrn(demoMrn);
    onLogin({
      name: demoName,
      mrn: demoMrn,
      role: demoRole,
      facility: 'Outpatient Care',
      loginTime: new Date().toISOString()
    });
  };

  return (
    <div className="min-h-[100svh] grid grid-cols-1 lg:grid-cols-12" style={{ backgroundColor: 'var(--cb-ground)' }}>
      {/* Left Deep Forest Masthead — matches LandingPage world */}
      <aside
        className="lg:col-span-5 flex flex-col justify-between p-8 sm:p-12 lg:p-14"
        style={{ backgroundColor: 'var(--cb-forest)', color: '#f4f7f5' }}
      >
        <div className="flex flex-col gap-8">
          <div className="flex items-center justify-between gap-4">
            <BrandLogo variant="dark" size="md" knockoutColor="#0c2920" />
            {onBackToLanding && (
              <button
                type="button"
                onClick={onBackToLanding}
                className="inline-flex items-center gap-1.5 text-sm font-semibold cb-text-link bg-transparent border-0 p-0 cursor-pointer"
                style={{ color: '#cde2d8' }}
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Overview</span>
              </button>
            )}
          </div>

          <div className="flex flex-col gap-5 pt-4 lg:pt-12">
            <h1
              className="font-extrabold"
              style={{
                fontSize: 'clamp(2.1rem, 3.2vw, 3rem)',
                lineHeight: 1.08,
                letterSpacing: '-0.025em',
                color: '#ffffff',
                maxWidth: '14ch'
              }}
            >
              CareBridge Clinical Access
            </h1>
            <p className="text-base" style={{ color: '#cde2d8', maxWidth: '38ch', lineHeight: 1.62 }}>
              Sign in as a patient or clinician to review decoded prescriptions, audit daily drug ceilings, and track home recovery.
            </p>
          </div>
        </div>

        <div className="hidden lg:grid grid-cols-1 gap-3.5 pt-12">
          <div className="p-5 flex flex-col gap-1.5" style={{ backgroundColor: 'var(--cb-forest-mid)' }}>
            <p className="text-sm font-bold text-white" style={{ lineHeight: 1.35 }}>Indian Pharmacopoeia Grounding Guard</p>
            <p className="text-sm" style={{ color: '#cde2d8', lineHeight: 1.55 }}>
              Cumulative dosing checked against safe daily limits before confirmation.
            </p>
          </div>
          <div className="p-5 flex flex-col gap-1.5" style={{ backgroundColor: 'var(--cb-forest-mid)' }}>
            <p className="text-sm font-bold text-white" style={{ lineHeight: 1.35 }}>Source Provenance Always Visible</p>
            <p className="text-sm" style={{ color: '#cde2d8', lineHeight: 1.55 }}>
              Every extracted medicine stays pinned beside the original prescription snippet.
            </p>
          </div>
        </div>
      </aside>

      {/* Right Mineral Form Surface */}
      <main className="lg:col-span-7 flex flex-col justify-center p-6 sm:p-12 lg:p-16">
        <div className="w-full max-w-lg mx-auto space-y-6">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold tracking-tight" style={{ color: 'var(--cb-ink)' }}>
              Enter your workspace
            </h2>
            <p className="text-sm" style={{ color: 'var(--cb-muted)' }}>
              Select your access role and medical record ID, or launch with a demonstration account.
            </p>
          </div>

          <div className="cb-panel p-6 sm:p-8 space-y-5">
            {error && (
              <div className="cb-badge-warn p-3 text-sm font-semibold">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="fullname" className="block text-sm font-bold mb-1.5" style={{ color: 'var(--cb-ink)' }}>
                  Full Legal Name
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none" style={{ color: 'var(--cb-muted)' }}>
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    id="fullname"
                    type="text"
                    required
                    placeholder="Enter your full name"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (error) setError(null);
                    }}
                    className="cb-input block w-full pl-9 pr-3 py-2.5 text-sm placeholder-[#6d857b]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="mrn" className="block text-sm font-bold mb-1.5" style={{ color: 'var(--cb-ink)' }}>
                  Medical Record Number (MRN)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none" style={{ color: 'var(--cb-muted)' }}>
                    <FileCheck className="w-4 h-4" />
                  </div>
                  <input
                    id="mrn"
                    type="text"
                    placeholder="Optional (auto-assigned if blank)"
                    value={mrn}
                    onChange={(e) => setMrn(e.target.value)}
                    className="cb-input block w-full pl-9 pr-3 py-2.5 text-sm tabular-nums placeholder-[#6d857b]"
                  />
                </div>
              </div>

              <div>
                <span className="block text-sm font-bold mb-1.5" style={{ color: 'var(--cb-ink)' }}>
                  Clinical Access Role
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(['Patient', 'Clinician'] as const).map((r) => {
                    const isSelected = role === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRole(r)}
                        aria-pressed={isSelected}
                        className={`py-2.5 px-2 text-xs font-bold transition text-center cursor-pointer ${
                          isSelected ? 'cb-btn-primary' : 'cb-btn-secondary'
                        }`}
                      >
                        {r}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="facility" className="block text-sm font-bold mb-1.5" style={{ color: 'var(--cb-ink)' }}>
                  Hospital / Health System
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none" style={{ color: 'var(--cb-muted)' }}>
                    <Hospital className="w-4 h-4" />
                  </div>
                  <input
                    id="facility"
                    type="text"
                    placeholder="Optional (e.g. City Clinic)"
                    value={facility}
                    onChange={(e) => setFacility(e.target.value)}
                    className="cb-input block w-full pl-9 pr-3 py-2.5 text-sm placeholder-[#6d857b]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="cb-btn-accent tactile-btn w-full mt-2 inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-extrabold cursor-pointer"
              >
                <span>Access Clinical Portal</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Quick Access Demo Accounts */}
            <div className="pt-5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <span className="block text-xs font-bold mb-2.5" style={{ color: 'var(--cb-muted)' }}>
                Quick Demonstration Sessions
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickLogin('Guest Patient', 'Patient', 'DEMO-PATIENT')}
                  className="cb-btn-secondary py-2 px-3 text-xs font-bold text-left cursor-pointer"
                >
                  Guest &mdash; Patient
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickLogin('Guest Clinician', 'Clinician', 'DEMO-CLINICIAN')}
                  className="cb-btn-secondary py-2 px-3 text-xs font-bold text-left cursor-pointer"
                >
                  Guest &mdash; Clinician
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--cb-muted)' }}>
            <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--cb-accent-text)' }} />
            <span>Zero-hallucination safety auditing and session role isolation active.</span>
          </div>
        </div>
      </main>
    </div>
  );
};
