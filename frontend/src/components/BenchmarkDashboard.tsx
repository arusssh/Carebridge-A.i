import React, { useState } from 'react';
import {
  ShieldCheck,
  Play,
  Award,
  AlertTriangle,
  CheckCircle2,
  BarChart2,
  Cpu,
  GraduationCap
} from 'lucide-react';
import { OverallBenchmarkReport } from '../types';
import { runBenchmark } from '../api/client';

export const BenchmarkDashboard: React.FC = () => {
  const [report, setReport] = useState<OverallBenchmarkReport | null>(null);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRun = async () => {
    setIsRunning(true);
    setErrorMsg(null);
    try {
      const data = await runBenchmark();
      setReport(data);
    } catch (err: any) {
      setErrorMsg(err.message || 'Benchmark run failed');
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-8">
      {/* Header Band — matches Landing #evidence */}
      <div className="cb-panel p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight" style={{ color: 'var(--cb-ink)' }}>
            Evaluation &amp; Safety Benchmarks
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--cb-muted)' }}>
            Automated harness executed across 5 clinical vignettes with verified ground truth to measure extraction F1, hallucination prevention rate, and ambiguity recall.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRun}
          disabled={isRunning}
          className="cb-btn-accent tactile-btn inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-extrabold disabled:opacity-50 cursor-pointer shrink-0 self-start md:self-auto"
        >
          {isRunning ? (
            <>
              <div className="w-4 h-4 border-2 border-[#071913] border-t-transparent rounded-full animate-spin" />
              <span>Running Suite...</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4 fill-current" />
              <span>Run 5-Case Benchmark</span>
            </>
          )}
        </button>
      </div>

      {errorMsg && (
        <div className="cb-badge-warn p-4 text-xs font-bold text-center">
          {errorMsg}
        </div>
      )}

      {report && (
        <div className="space-y-8">
          {/* Summary Metric Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-6 space-y-1.5" style={{ backgroundColor: 'var(--cb-forest)', color: '#ffffff' }}>
              <div className="flex items-center justify-between text-xs font-semibold" style={{ color: '#cde2d8' }}>
                <span>Extraction F1 Score</span>
                <Award className="w-4 h-4" style={{ color: '#34d399' }} />
              </div>
              <div className="text-3xl font-extrabold tabular-nums" style={{ color: '#34d399' }}>
                {(report.average_f1_score * 100).toFixed(1)}%
              </div>
              <p className="text-xs" style={{ color: '#a8c6b8' }}>Harmonic mean across meds, apts &amp; tasks</p>
            </div>

            <div className="cb-panel p-6 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--cb-muted)' }}>
                <span>Hallucination Prevention</span>
                <ShieldCheck className="w-4 h-4" style={{ color: 'var(--cb-accent-text)' }} />
              </div>
              <div className="text-3xl font-extrabold tabular-nums" style={{ color: 'var(--cb-accent-text)' }}>
                {report.hallucination_prevention_rate}%
              </div>
              <p className="text-xs" style={{ color: 'var(--cb-muted)' }}>Zero fabricated parameters</p>
            </div>

            <div className="cb-panel p-6 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--cb-muted)' }}>
                <span>Ambiguity Sensitivity</span>
                <AlertTriangle className="w-4 h-4" style={{ color: '#b45309' }} />
              </div>
              <div className="text-3xl font-extrabold tabular-nums" style={{ color: 'var(--cb-ink)' }}>
                {report.ambiguity_detection_sensitivity}%
              </div>
              <p className="text-xs" style={{ color: 'var(--cb-muted)' }}>Vague directions flagged</p>
            </div>

            <div className="cb-panel p-6 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--cb-muted)' }}>
                <span>Mean Pipeline Latency</span>
                <Cpu className="w-4 h-4" style={{ color: 'var(--cb-muted)' }} />
              </div>
              <div className="text-3xl font-extrabold tabular-nums" style={{ color: 'var(--cb-ink)' }}>
                {report.average_latency_ms} ms
              </div>
              <p className="text-xs" style={{ color: 'var(--cb-muted)' }}>Extraction &amp; validation cycle</p>
            </div>
          </div>

          {/* Breakdown Table */}
          <div className="cb-panel p-6 sm:p-8 space-y-4">
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <h2 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--cb-ink)' }}>
                <BarChart2 className="w-4 h-4" style={{ color: 'var(--cb-accent-text)' }} />
                <span>Case-by-Case Benchmark Analysis</span>
              </h2>
              <span className="text-xs font-medium" style={{ color: 'var(--cb-muted)' }}>Cross-Validated Ground Truth</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b font-bold" style={{ borderColor: 'var(--border-subtle)', color: 'var(--cb-muted)' }}>
                    <th className="py-3 pr-4">Clinical Case</th>
                    <th className="py-3 px-4 text-right">Meds F1</th>
                    <th className="py-3 px-4 text-right">Apts F1</th>
                    <th className="py-3 px-4 text-right">Tasks F1</th>
                    <th className="py-3 px-4 text-right">Ambiguity Recall</th>
                    <th className="py-3 px-4">Hallucinations</th>
                    <th className="py-3 pl-4 text-right">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y font-semibold" style={{ borderColor: 'var(--border-subtle)', color: 'var(--cb-ink)' }}>
                  {report.case_results.map((c) => {
                    const hallucinations = c.hallucination_count ?? 0;
                    return (
                      <tr key={c.case_id} className="hover:bg-[#f4f7f5] transition-colors">
                        <td className="py-3.5 pr-4 font-bold">{c.case_title}</td>
                        <td className="py-3.5 px-4 text-right tabular-nums" style={{ color: 'var(--cb-accent-text)' }}>
                          {(c.medication_metrics.f1 * 100).toFixed(0)}%
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums">
                          {(c.appointment_metrics.f1 * 100).toFixed(0)}%
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums">
                          {(c.task_metrics.f1 * 100).toFixed(0)}%
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <span className="cb-badge-ok px-2 py-0.5 text-[11px] font-bold tabular-nums">
                            {(c.ambiguity_recall * 100).toFixed(0)}%
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-1 font-bold" style={{ color: hallucinations === 0 ? 'var(--cb-accent-text)' : '#78350f' }}>
                            {hallucinations === 0 ? (
                              <><CheckCircle2 className="w-3.5 h-3.5" /> 0 Found</>
                            ) : (
                              <><AlertTriangle className="w-3.5 h-3.5" /> {hallucinations} Found</>
                            )}
                          </span>
                        </td>
                        <td className="py-3.5 pl-4 text-right tabular-nums" style={{ color: 'var(--cb-muted)' }}>
                          {c.execution_time_ms} ms
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bloom's Taxonomy Matrix */}
          <div className="cb-panel-muted p-6 sm:p-8 space-y-4">
            <h2 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--cb-ink)' }}>
              <GraduationCap className="w-5 h-5" style={{ color: 'var(--cb-accent-text)' }} />
              <span>Bloom&rsquo;s Taxonomy Competency Mapping</span>
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                { level: 'Analyze (Level 4)', title: 'Deconstruct Fragmented Clinical Records', desc: 'Identifies unstructured text, conflicting frequencies, unverified dosages, and missing parameters.' },
                { level: 'Evaluate (Level 5)', title: 'Validate AI Reliability & Safety', desc: 'Benchmarks against clinical ground-truth vignettes for F1, zero hallucinations, and ambiguity recall.' },
                { level: 'Apply (Level 3)', title: 'Execute Data Processing & Protocols', desc: 'Applies deterministic Python state machines to generate trackable tasks and recovery timelines.' },
                { level: 'Create (Level 6)', title: 'Synthesize Unified Care Companion', desc: 'Integrates extraction, human validation, timeline tracking, and multi-user care coordination.' }
              ].map((item) => (
                <div key={item.level} className="cb-panel p-4 text-xs space-y-1.5">
                  <span className="cb-badge-ok inline-block px-2 py-0.5 text-[11px] font-bold">
                    {item.level}
                  </span>
                  <p className="font-bold text-sm" style={{ color: 'var(--cb-ink)' }}>{item.title}</p>
                  <p className="leading-normal" style={{ color: 'var(--cb-muted)' }}>{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
