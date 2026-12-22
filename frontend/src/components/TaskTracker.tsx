import React, { useState, useRef, useEffect } from 'react';
import {
  CheckCircle2,
  Circle,
  Sun,
  Sunset,
  Moon,
  Activity,
  TrendingUp,
  Check
} from 'lucide-react';
import { CarePlan, CareTaskItem, AdherenceStats, TaskStatus } from '../types';

interface TaskTrackerProps {
  carePlan: CarePlan;
  adherence: AdherenceStats;
  onUpdateTaskStatus: (taskId: string, newStatus: TaskStatus, notes?: string) => Promise<void>;
}

export const TaskTracker: React.FC<TaskTrackerProps> = ({
  carePlan,
  adherence,
  onUpdateTaskStatus
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [completingTaskId, setCompletingTaskId] = useState<string | null>(null);
  const [isBatchProcessing, setIsBatchProcessing] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3000);
  };

  const handleToggle = async (task: CareTaskItem) => {
    setCompletingTaskId(task.id);
    const newStatus: TaskStatus = task.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED';
    try {
      await onUpdateTaskStatus(task.id, newStatus);
      showToast(newStatus === 'COMPLETED' ? `Marked "${task.title}" as completed.` : `Reopened "${task.title}".`);
    } finally {
      setCompletingTaskId(null);
    }
  };

  const handleCompleteAllMorning = async () => {
    const morningPending = carePlan.tasks.filter(t => t.time_of_day === 'MORNING' && t.status !== 'COMPLETED');
    if (morningPending.length === 0) {
      showToast('All morning tasks are already completed.');
      return;
    }

    setIsBatchProcessing(true);
    try {
      for (const t of morningPending) {
        await onUpdateTaskStatus(t.id, 'COMPLETED');
      }
      showToast('All morning protocol tasks completed.');
    } finally {
      setIsBatchProcessing(false);
    }
  };

  const categories = [
    { id: 'ALL', label: 'All Tasks' },
    { id: 'MEDICATION', label: 'Medications' },
    { id: 'VITALS_CHECK', label: 'Vitals & Monitoring' },
    { id: 'PHYSICAL_THERAPY', label: 'Rehab & Exercises' },
    { id: 'WOUND_CARE', label: 'Wound & Incisions' },
    { id: 'DIET_LIFESTYLE', label: 'Diet & Lifestyle' }
  ];

  const filteredTasks = carePlan.tasks.filter((t) =>
    selectedCategory === 'ALL' ? true : t.category === selectedCategory
  );

  const morningTasks = filteredTasks.filter((t) => t.time_of_day === 'MORNING');
  const afternoonTasks = filteredTasks.filter((t) => t.time_of_day === 'AFTERNOON');
  const eveningTasks = filteredTasks.filter((t) => t.time_of_day === 'EVENING' || t.time_of_day === 'BEDTIME');
  const prnTasks = filteredTasks.filter((t) => t.time_of_day === 'AS_NEEDED' || t.time_of_day === 'SPECIFIC_TIME');

  const rate = Math.max(0, Math.min(100, Math.round(adherence.adherence_rate || 0)));
  const adherenceLabel = rate >= 80
    ? 'Optimal Adherence'
    : rate >= 50
    ? 'Protocol In Progress'
    : 'Action Required';

  const sections = [
    { title: 'Morning Routine', window: 'Scheduled 07:00 – 10:00', icon: Sun, items: morningTasks },
    { title: 'Afternoon Routine', window: 'Scheduled 12:00 – 15:00', icon: Sunset, items: afternoonTasks },
    { title: 'Evening & Bedtime Routine', window: 'Scheduled 18:00 – 21:00', icon: Moon, items: eveningTasks },
    { title: 'As-Needed & Milestone Tasks', window: 'Take or perform per clinical indication', icon: Activity, items: prnTasks }
  ];

  return (
    <div className="max-w-5xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
      {toastMessage && (
        <div
          className="fixed bottom-6 right-6 z-50 px-4 py-2.5 text-xs font-bold flex items-center gap-2 cb-motif-btn"
          style={{ backgroundColor: 'var(--cb-forest)', color: '#f4f7f5' }}
        >
          <Check className="w-4 h-4" style={{ color: '#34d399' }} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Adherence Overview Panel */}
      <div className="cb-panel p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight" style={{ color: 'var(--cb-ink)' }}>
              Daily Care Checklist
            </h1>
            <p className="text-sm leading-relaxed max-w-xl" style={{ color: 'var(--cb-muted)' }}>
              Track prescribed medication administrations, vitals monitoring, and daily recovery routines across your schedule.
            </p>
          </div>

          {/* Numeric Adherence Summary Block (flat tonal tile matching Landing) */}
          <div
            className="p-5 flex items-center gap-5 shrink-0"
            style={{ backgroundColor: 'var(--cb-forest)', color: '#f4f7f5' }}
          >
            <div>
              <span className="text-3xl font-extrabold tabular-nums block leading-none" style={{ color: '#34d399' }}>
                {rate}%
              </span>
              <span className="text-xs font-semibold block mt-1" style={{ color: '#cde2d8' }}>
                Completed
              </span>
            </div>
            <div className="space-y-1 text-xs pl-5 border-l" style={{ borderColor: 'var(--cb-forest-mid)' }}>
              <span className="font-bold block text-white">{adherenceLabel}</span>
              <div className="tabular-nums" style={{ color: '#cde2d8' }}>
                {adherence.completed_tasks} of {adherence.total_tasks} tasks logged
              </div>
              <div className="tabular-nums" style={{ color: '#a8c6b8' }}>
                {adherence.pending_tasks} remaining today
              </div>
            </div>
          </div>
        </div>

        {/* Filter Controls Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-4 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map((c) => {
              const active = selectedCategory === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCategory(c.id)}
                  className={`px-3 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer ${
                    active ? 'cb-btn-primary' : 'cb-btn-secondary'
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleCompleteAllMorning}
            disabled={isBatchProcessing}
            className="cb-btn-accent tactile-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold disabled:opacity-50 cursor-pointer self-start sm:self-auto shrink-0"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Complete Morning Routine</span>
          </button>
        </div>
      </div>

      {/* Task Groups */}
      <div className="space-y-6">
        {sections.map((section) => {
          if (section.items.length === 0) return null;
          const Icon = section.icon;
          return (
            <div key={section.title} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--cb-ink)' }}>
                  <Icon className="w-4 h-4" style={{ color: 'var(--cb-accent-text)' }} />
                  <span>{section.title} ({section.items.length})</span>
                </h2>
                <span className="text-xs font-medium" style={{ color: 'var(--cb-muted)' }}>{section.window}</span>
              </div>
              <div className="space-y-2">
                {section.items.map((t) => (
                  <TaskCard key={t.id} task={t} onToggle={handleToggle} isUpdating={completingTaskId === t.id} />
                ))}
              </div>
            </div>
          );
        })}

        {filteredTasks.length === 0 && (
          <div className="cb-panel p-8 text-center text-sm" style={{ color: 'var(--cb-muted)' }}>
            No tasks match your selected category filter.
          </div>
        )}
      </div>
    </div>
  );
};

const TaskCard: React.FC<{
  task: CareTaskItem;
  onToggle: (t: CareTaskItem) => void;
  isUpdating: boolean;
}> = ({ task, onToggle, isUpdating }) => {
  const isDone = task.status === 'COMPLETED';

  return (
    <button
      type="button"
      onClick={() => onToggle(task)}
      disabled={isUpdating}
      className="w-full text-left p-4 transition-colors cursor-pointer disabled:opacity-60 flex items-start gap-3.5"
      style={{
        backgroundColor: isDone ? 'var(--cb-surface)' : '#ffffff',
        border: `1px solid ${isDone ? '#b8cbc1' : 'var(--border-subtle)'}`
      }}
    >
      <span className="mt-0.5 shrink-0">
        {isDone ? (
          <CheckCircle2 className="w-5 h-5" style={{ color: 'var(--cb-accent-text)' }} />
        ) : (
          <Circle className="w-5 h-5" style={{ color: '#8aa398' }} />
        )}
      </span>

      <div className="space-y-1 flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`text-sm font-bold ${isDone ? 'line-through' : ''}`}
            style={{ color: isDone ? 'var(--cb-muted)' : 'var(--cb-ink)' }}
          >
            {task.title}
          </span>
          <span className="cb-badge-neutral px-2 py-0.5 text-[11px] font-bold">
            {task.category.replace(/_/g, ' ')}
          </span>
          {task.urgency === 'CRITICAL' && (
            <span className="cb-badge-warn px-2 py-0.5 text-[11px] font-bold">
              Critical
            </span>
          )}
        </div>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--cb-muted)' }}>
          {task.description}
        </p>
        <div className="text-xs flex items-center gap-2 tabular-nums" style={{ color: 'var(--cb-muted)' }}>
          <span>Frequency: <strong style={{ color: 'var(--cb-ink)' }}>{task.frequency}</strong></span>
          {isDone && (
            <span className="font-bold" style={{ color: 'var(--cb-accent-text)' }}>
              &bull; Completed
            </span>
          )}
        </div>
      </div>
    </button>
  );
};
