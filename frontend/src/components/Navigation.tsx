import React from 'react';
import {
  Activity,
  FileText,
  CheckCircle2,
  Calendar,
  ListTodo,
  ShieldCheck,
  HelpCircle,
  AlertTriangle,
  Camera,
  BellRing,
  Users,
  LogOut,
  User
} from 'lucide-react';
import { CarePlan, SafetyAuditResult, AuthUser } from '../types';
import { BrandLogo } from './BrandLogo';

interface NavigationProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  carePlan: CarePlan | null;
  safetyAudit: SafetyAuditResult | null;
  onOpenQuestions: () => void;
  activePersona: string;
  currentUser: AuthUser | null;
  onSignOut: () => void;
  onReturnHome?: () => void;
}

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  setActiveTab,
  carePlan,
  safetyAudit,
  onOpenQuestions,
  currentUser,
  onSignOut,
  onReturnHome
}) => {
  const tabs = [
    { id: 'scanner', label: 'OCR Scanner', icon: Camera },
    { id: 'ingest', label: 'Manual Intake', icon: FileText },
    {
      id: 'validation',
      label: 'Validation',
      icon: CheckCircle2,
      badge: safetyAudit?.ambiguities_count ? `${safetyAudit.ambiguities_count}` : undefined
    },
    { id: 'careplan', label: 'Care Plan', icon: Activity },
    { id: 'timeline', label: 'Timeline', icon: Calendar },
    { id: 'tasks', label: 'Checklist', icon: ListTodo },
    { id: 'notifications', label: 'Alerts & SMS', icon: BellRing },
    { id: 'caregivers', label: 'Care Circle', icon: Users },
    { id: 'benchmarks', label: 'Benchmarks', icon: ShieldCheck }
  ];

  return (
    <header
      className="sticky top-0 z-40"
      style={{ backgroundColor: 'var(--cb-forest)', color: '#f4f7f5' }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3 h-16">
          {/* Logo & Brand — matches LandingPage seamlessly */}
          <button
            type="button"
            onClick={onReturnHome}
            className="flex items-center gap-3 text-left cursor-pointer bg-transparent border-0 p-0 shrink-0"
            title="Return to CareBridge overview"
          >
            <BrandLogo variant="dark" size="sm" knockoutColor="#0c2920" />
          </button>

          {/* Active Context & Global Actions */}
          <div className="flex items-center gap-2 min-w-0">
            {currentUser && (
              <div
                className="hidden sm:flex items-center gap-2 px-3 py-1.5 text-xs"
                style={{ backgroundColor: 'var(--cb-forest-mid)', color: '#f4f7f5' }}
              >
                <User className="w-3.5 h-3.5 shrink-0" style={{ color: '#34d399' }} />
                <span className="font-bold truncate max-w-[120px]">{currentUser.name}</span>
                <span
                  className="px-1.5 py-0.5 text-[11px] font-bold"
                  style={{ backgroundColor: '#071913', color: '#6ee7b7' }}
                >
                  {currentUser.role}
                </span>
                <span className="hidden xl:inline text-[11px] tabular-nums" style={{ color: '#a8c6b8' }}>
                  {currentUser.mrn}
                </span>
              </div>
            )}

            {carePlan && safetyAudit && (
              <div
                className="hidden lg:flex items-center gap-2 px-3 py-1.5 text-xs font-bold tabular-nums"
                style={{
                  backgroundColor: safetyAudit.ambiguities_count > 0 ? 'var(--cb-amber)' : 'var(--cb-teal-tint)',
                  color: safetyAudit.ambiguities_count > 0 ? '#1a1608' : '#0d1f18'
                }}
              >
                {safetyAudit.ambiguities_count > 0 ? (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{safetyAudit.safety_score}% Verified</span>
              </div>
            )}

            {carePlan && (
              <button
                type="button"
                onClick={onOpenQuestions}
                className="tactile-btn cb-btn-accent inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold cursor-pointer shrink-0"
                title="Open Doctor Visit Preparation Sheet"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Doctor Sheet</span>
              </button>
            )}

            {currentUser && (
              <button
                type="button"
                onClick={onSignOut}
                className="tactile-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer shrink-0 transition"
                style={{ backgroundColor: 'var(--cb-forest-mid)', color: '#f4f7f5' }}
                title="Sign out of CareBridge session"
              >
                <LogOut className="w-3.5 h-3.5" style={{ color: '#a8c6b8' }} />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            )}
          </div>
        </div>

        {/* Chamfered Folder Tab Bar lifting straight into #f4f7f5 workspace */}
        <nav
          className="flex gap-1 overflow-x-auto pt-1 scrollbar-none items-end"
          aria-label="Clinical workspace views"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className="cb-motif-tab inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs whitespace-nowrap transition-colors cursor-pointer shrink-0"
                style={{
                  backgroundColor: isActive ? 'var(--cb-ground)' : 'var(--cb-forest-mid)',
                  color: isActive ? 'var(--cb-ink)' : '#d4e6dd',
                  fontWeight: isActive ? 700 : 500
                }}
              >
                <Icon
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: isActive ? 'var(--cb-accent-text)' : '#86b5a2' }}
                />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className="px-1.5 py-0.5 text-[11px] font-bold tabular-nums leading-none"
                    style={{
                      backgroundColor: 'var(--cb-amber)',
                      color: '#1a1608'
                    }}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
