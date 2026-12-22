import React, { useState, useEffect } from 'react';
import {
  Users,
  UserPlus,
  CheckCircle2,
  AlertTriangle,
  Phone,
  Mail,
  Bell,
  Activity,
  Stethoscope,
  User,
  HeartHandshake
} from 'lucide-react';
import { CarePlan, CareCircle, CaregiverMember, CaregiverRole } from '../types';
import { fetchCareCircle, addCaregiverMember } from '../api/client';

interface CaregiverPortalProps {
  carePlan: CarePlan;
  activePersona: string;
  setActivePersona: (persona: string) => void;
  onRefreshCarePlan: () => void;
}

export const CaregiverPortal: React.FC<CaregiverPortalProps> = ({
  carePlan,
  activePersona,
  setActivePersona
}) => {
  const [circle, setCircle] = useState<CareCircle | null>(null);
  const [isAddOpen, setIsAddOpen] = useState<boolean>(false);
  const [name, setName] = useState<string>('');
  const [relationship, setRelationship] = useState<string>('Daughter');
  const [role, setRole] = useState<CaregiverRole>('PRIMARY_CAREGIVER');
  const [phone, setPhone] = useState<string>('+91 98100 00000');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const loadCircle = async () => {
    try {
      const data = await fetchCareCircle(carePlan.id);
      setCircle(data);
    } catch (err) {
      console.log('Error loading care circle:', err);
    }
  };

  useEffect(() => {
    loadCircle();
  }, [carePlan.id]);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsSubmitting(true);
    try {
      const newMember: Partial<CaregiverMember> = {
        name: name.trim(),
        relationship: relationship.trim(),
        role,
        phone_number: phone.trim(),
        receive_sms: true,
        receive_missed_dose_alerts: true,
        can_complete_tasks: role !== 'FAMILY_OBSERVER'
      };
      const updated = await addCaregiverMember(carePlan.id, newMember);
      setCircle(updated);
      setIsAddOpen(false);
      setName('');
    } catch (err: any) {
      alert(`Error adding member: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const pendingMorningTasks = (carePlan.tasks || []).filter(
    t => t.time_of_day === 'MORNING' && t.status !== 'COMPLETED'
  );
  const primaryCaregiverName =
    circle?.members?.find(m => m.role === 'PRIMARY_CAREGIVER')?.name || 'your primary caregiver';

  return (
    <div className="max-w-6xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="border-b pb-5 space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight" style={{ color: 'var(--cb-ink)' }}>
          Care Circle Management
        </h1>
        <p className="text-sm max-w-2xl leading-relaxed" style={{ color: 'var(--cb-muted)' }}>
          Enable family members, designated proxies, and visiting clinical staff to coordinate care, log medications, and receive escalation alerts.
        </p>
      </div>

      {/* Persona Role Switcher */}
      <div className="cb-panel p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold" style={{ color: 'var(--cb-muted)' }}>Active Clinical Persona</span>
          <h2 className="text-base font-bold mt-0.5" style={{ color: 'var(--cb-ink)' }}>
            Viewing as <span style={{ color: 'var(--cb-accent-text)' }}>{activePersona}</span>
          </h2>
          <p className="text-xs mt-0.5" style={{ color: 'var(--cb-muted)' }}>
            Toggle perspectives to test permissions and notification routing for each member.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { label: `Patient (${carePlan.patient_name})`, value: `${carePlan.patient_name} (Patient)`, icon: User, match: 'Patient' },
            { label: 'Sarah (Daughter & Proxy)', value: 'Sarah Miller (Daughter & Primary Caregiver)', icon: HeartHandshake, match: 'Sarah' },
            { label: 'Nurse David (Home RN)', value: 'Nurse David Vance, RN (Home Health)', icon: Stethoscope, match: 'Nurse' }
          ].map((p) => {
            const Icon = p.icon;
            const active = activePersona.includes(p.match);
            return (
              <button
                key={p.match}
                type="button"
                onClick={() => setActivePersona(p.value)}
                aria-pressed={active}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold cursor-pointer ${
                  active ? 'cb-btn-primary' : 'cb-btn-secondary'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{p.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Missed Care Check-in Alert Banner */}
      {pendingMorningTasks.length > 0 && (
        <div
          className="p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{ backgroundColor: 'var(--cb-amber)', color: '#1a1608' }}
        >
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <div>
              <span className="font-bold block">Caregiver Alert: Morning Tasks Incomplete</span>
              <span>
                {pendingMorningTasks.length} morning task(s) are pending for {carePlan.patient_name}. Escalation routed to {primaryCaregiverName}.
              </span>
            </div>
          </div>
          <span className="cb-badge-dark px-3 py-1 font-bold text-xs shrink-0 self-start sm:self-auto">
            Escalation Active
          </span>
        </div>
      )}

      {/* Care Circle Members Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold flex items-center gap-2" style={{ color: 'var(--cb-ink)' }}>
            <Users className="w-5 h-5" style={{ color: 'var(--cb-accent-text)' }} />
            <span>Care Circle Directory ({circle?.members?.length || 0})</span>
          </h2>

          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="cb-btn-accent tactile-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Enroll Caregiver</span>
          </button>
        </div>

        <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${
          (circle?.members?.length || 0) >= 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'
        }`}>
          {(circle?.members || []).map((member) => (
            <div key={member.id} className="cb-panel p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm" style={{ color: 'var(--cb-ink)' }}>{member.name}</h3>
                  <span className="text-xs font-semibold" style={{ color: 'var(--cb-accent-text)' }}>{member.relationship}</span>
                </div>
                <span className="cb-badge-neutral px-2 py-0.5 text-[11px] font-bold">
                  {member.role.replace(/_/g, ' ')}
                </span>
              </div>

              <div className="space-y-1.5 text-xs" style={{ color: 'var(--cb-muted)' }}>
                <div className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-semibold tabular-nums" style={{ color: 'var(--cb-ink)' }}>{member.phone_number}</span>
                </div>
                {member.email && (
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span>{member.email}</span>
                  </div>
                )}
              </div>

              <div className="pt-2.5 border-t flex items-center justify-between text-xs font-semibold" style={{ borderColor: 'var(--border-subtle)' }}>
                <span className="flex items-center gap-1.5" style={{ color: 'var(--cb-ink)' }}>
                  <Bell className="w-3.5 h-3.5" style={{ color: 'var(--cb-accent-text)' }} />
                  SMS Alerts On
                </span>
                <span style={{ color: 'var(--cb-accent-text)' }}>
                  {member.can_complete_tasks ? 'Can Log Doses' : 'View Only'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Shared Activity Timeline */}
      <div className="cb-panel p-6 sm:p-8 space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold flex items-center gap-2" style={{ color: 'var(--cb-ink)' }}>
            <Activity className="w-5 h-5" style={{ color: 'var(--cb-accent-text)' }} />
            <span>Care Coordination Audit Trail</span>
          </h2>
          <p className="text-xs" style={{ color: 'var(--cb-muted)' }}>
            Timestamped record of care events, medication logs, and provider verifications across authorized team members.
          </p>
        </div>

        <div className="divide-y pt-2" style={{ borderColor: 'var(--border-subtle)' }}>
          {(circle?.activity_feed || []).map((act) => (
            <div key={act.id} className="py-3.5 flex items-start justify-between gap-4 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-start gap-3">
                <div className="w-7 h-7 flex items-center justify-center shrink-0 mt-0.5" style={{ backgroundColor: 'var(--cb-teal-tint)', color: 'var(--cb-forest)' }}>
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold" style={{ color: 'var(--cb-ink)' }}>{act.actor_name}</span>
                    <span style={{ color: '#9ab0a5' }}>&bull;</span>
                    <span className="font-semibold" style={{ color: 'var(--cb-muted)' }}>{act.actor_role}</span>
                  </div>
                  <p className="mt-0.5 leading-relaxed" style={{ color: 'var(--cb-muted)' }}>{act.description}</p>
                </div>
              </div>

              <span className="text-xs tabular-nums shrink-0 font-semibold" style={{ color: 'var(--cb-muted)' }}>
                {act.timestamp ? `${act.timestamp.slice(11, 16)} UTC` : '—'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Add Caregiver Modal */}
      {isAddOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(7, 25, 19, 0.72)' }}
        >
          <form onSubmit={handleAddMember} className="cb-panel max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold" style={{ color: 'var(--cb-ink)' }}>Enroll New Care Circle Member</h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1" style={{ color: 'var(--cb-ink)' }}>Full Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Meera Sharma"
                  className="cb-input w-full px-3 py-2 text-xs font-medium"
                  required
                />
              </div>

              <div>
                <label className="block font-bold mb-1" style={{ color: 'var(--cb-ink)' }}>Relationship / Clinical Role</label>
                <input
                  type="text"
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  placeholder="e.g. Spouse / Physical Therapist"
                  className="cb-input w-full px-3 py-2 text-xs font-medium"
                  required
                />
              </div>

              <div>
                <label className="block font-bold mb-1" style={{ color: 'var(--cb-ink)' }}>Access Role &amp; Permissions</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as CaregiverRole)}
                  className="cb-input w-full px-3 py-2 text-xs font-medium"
                >
                  <option value="PRIMARY_CAREGIVER">Primary Caregiver (Full Management)</option>
                  <option value="FAMILY_OBSERVER">Family Observer (View Only)</option>
                  <option value="HOME_NURSE">Visiting Home Health Nurse</option>
                  <option value="PHYSICIAN">Physician / Specialist</option>
                </select>
              </div>

              <div>
                <label className="block font-bold mb-1" style={{ color: 'var(--cb-ink)' }}>Mobile Number (for SMS Alerts)</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="cb-input w-full px-3 py-2 text-xs tabular-nums"
                  required
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="cb-btn-secondary px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="cb-btn-primary px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? 'Enrolling...' : 'Confirm Enrollment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
