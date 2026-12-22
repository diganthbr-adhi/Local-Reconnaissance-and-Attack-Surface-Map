import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  LabWorkspace,
  ObservationKind,
  ObservationRef,
  RiskCategory,
  RiskHypothesis,
  Severity,
} from '../types/recon';
import {
  getObservationLabel,
  getSeverityStyle,
  getUnmappedObservations,
  nextId,
} from '../lib/format';
import { generateRiskCsv, triggerDownload } from '../lib/reportExport';

interface RiskMatrixViewProps {
  workspace: LabWorkspace;
  pendingMapRef: ObservationRef | null;
  onClearPendingMapRef: () => void;
  onAddRisk: (risk: RiskHypothesis) => void;
  onUpdateRiskStatus: (id: string, status: RiskHypothesis['status']) => void;
  onDeleteRisk: (id: string) => void;
}

const SEVERITIES: Array<'All' | Severity> = ['All', 'High', 'Medium', 'Low', 'Info'];
const CATEGORIES: RiskCategory[] = [
  'Exposure',
  'Auth & Session',
  'Config & Headers',
  'Input Surface',
  'Outdated Component',
  'Info Disclosure',
];

export const RiskMatrixView: React.FC<RiskMatrixViewProps> = ({
  workspace,
  pendingMapRef,
  onClearPendingMapRef,
  onAddRisk,
  onUpdateRiskStatus,
  onDeleteRisk,
}) => {
  const [severityFilter, setSeverityFilter] = useState<'All' | Severity>('All');
  const [search, setSearch] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);

  // Add hypothesis form
  const [title, setTitle] = useState('');
  const [severity, setSeverity] = useState<Severity>('Medium');
  const [category, setCategory] = useState<RiskCategory>('Input Surface');
  const [selectedObs, setSelectedObs] = useState<ObservationRef[]>([]);
  const [evidenceCmdId, setEvidenceCmdId] = useState(workspace.commands[0]?.id ?? '');
  const [rationale, setRationale] = useState('');
  const [safeCheck, setSafeCheck] = useState('');
  const [remediation, setRemediation] = useState('');

  useEffect(() => {
    if (pendingMapRef) {
      setSelectedObs([pendingMapRef]);
      setTitle('');
      setRationale('');
      setSafeCheck('');
      setRemediation('');
      setEvidenceCmdId(workspace.commands[0]?.id ?? '');
      setIsAddOpen(true);
      onClearPendingMapRef();
    }
  }, [pendingMapRef, workspace.commands, onClearPendingMapRef]);

  const unmapped = useMemo(() => getUnmappedObservations(workspace), [workspace]);

  const allObservations: ObservationRef[] = useMemo(
    () => [
      ...workspace.services.map((s) => ({ kind: 'service' as ObservationKind, id: s.id })),
      ...workspace.routes.map((r) => ({ kind: 'route' as ObservationKind, id: r.id })),
      ...workspace.headers.map((h) => ({ kind: 'header' as ObservationKind, id: h.id })),
      ...workspace.inputs.map((i) => ({ kind: 'input' as ObservationKind, id: i.id })),
    ],
    [workspace],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspace.risks.filter((r) => {
      if (severityFilter !== 'All' && r.severity !== severityFilter) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.rationale.toLowerCase().includes(q) ||
        r.remediation.toLowerCase().includes(q)
      );
    });
  }, [workspace.risks, severityFilter, search]);

  const toggleObs = (ref: ObservationRef) => {
    setSelectedObs((prev) => {
      const exists = prev.some((p) => p.kind === ref.kind && p.id === ref.id);
      if (exists) return prev.filter((p) => !(p.kind === ref.kind && p.id === ref.id));
      return [...prev, ref];
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const id = nextId('RSK', workspace.risks.map((r) => r.id));
    onAddRisk({
      id,
      title: title.trim(),
      severity,
      category,
      status: 'Open Hypothesis',
      observationRefs: selectedObs,
      evidenceCommandId: evidenceCmdId,
      rationale: rationale.trim(),
      safeCheck: safeCheck.trim(),
      remediation: remediation.trim(),
    });
    setTitle('');
    setSelectedObs([]);
    setRationale('');
    setSafeCheck('');
    setRemediation('');
    setIsAddOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#E2E8F0] pb-5">
        <div>
          <p className="text-xs font-medium text-[#64748B]">
            Observation-to-Risk Mapping · {workspace.risks.length} hypotheses recorded
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A] mt-1">
            Risk Hypotheses
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Translate each discovered service, route, header, or visible input into a non-destructive
            hypothesis paired with safe verification and remediation direction.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `labscope-risk-hypotheses-${workspace.scope.targetHost || 'lab'}.csv`,
                generateRiskCsv(workspace),
                'text/csv;charset=utf-8',
              )
            }
            className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg hover:bg-[#F8FAFC] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedObs([]);
              setIsAddOpen(true);
            }}
            className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Hypothesis
          </button>
        </div>
      </div>

      {/* Unmapped Observations Callout */}
      {unmapped.length > 0 && (
        <div className="p-4 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#78350F]">
            <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0" />
            <span>
              {unmapped.length} observation{unmapped.length === 1 ? '' : 's'} without a mapped risk
              hypothesis
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {unmapped.map((ref) => (
              <button
                key={`${ref.kind}:${ref.id}`}
                type="button"
                onClick={() => {
                  setSelectedObs([ref]);
                  setIsAddOpen(true);
                }}
                className="px-2.5 py-1 text-xs font-medium bg-white border border-[#FCD34D] text-[#78350F] rounded hover:bg-[#FEF3C7] transition-colors"
              >
                + Map {getObservationLabel(workspace, ref)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#EAECEF] rounded-lg overflow-x-auto max-w-full">
          {SEVERITIES.map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverityFilter(sev)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                severityFilter === sev
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hypotheses..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>
      </div>

      {/* Hypothesis List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-12 text-center">
          <p className="text-sm font-medium text-[#0F172A]">No risk hypotheses match this view</p>
          <p className="text-xs text-[#64748B] mt-1">
            Add a defensive hypothesis to link observations to safe verification checks.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-lg divide-y divide-[#E2E8F0]">
          {filtered.map((risk) => {
            const sevStyle = getSeverityStyle(risk.severity);
            return (
              <article key={risk.id} className="p-5 hover:bg-[#FAFBFD] transition-colors">
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#64748B]">{risk.id}</span>
                      <span className="text-[#CBD5E1]" aria-hidden="true">
                        ·
                      </span>
                      <span className={`font-semibold ${sevStyle.text}`}>
                        {risk.severity} severity
                      </span>
                      <span className="text-[#CBD5E1]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[#475569]">{risk.category}</span>
                      {risk.evidenceCommandId && (
                        <>
                          <span className="text-[#CBD5E1]" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-[#64748B]">
                            Evidence {risk.evidenceCommandId}
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="text-base font-semibold text-[#0F172A]">{risk.title}</h2>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`Status for ${risk.id}`}
                      value={risk.status}
                      onChange={(e) =>
                        onUpdateRiskStatus(risk.id, e.target.value as RiskHypothesis['status'])
                      }
                      className="px-2.5 py-1 text-xs font-medium bg-white border border-[#CBD5E1] rounded-md text-[#334155]"
                    >
                      <option value="Open Hypothesis">Open Hypothesis</option>
                      <option value="Needs Review">Needs Review</option>
                      <option value="Mitigated">Mitigated</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => onDeleteRisk(risk.id)}
                      className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded transition-colors"
                      aria-label={`Delete ${risk.id}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {risk.observationRefs.length > 0 && (
                  <p className="mt-2 text-xs text-[#475569]">
                    <span className="font-medium text-[#334155]">Mapped from: </span>
                    {risk.observationRefs.map((ref, idx) => (
                      <React.Fragment key={`${ref.kind}:${ref.id}`}>
                        {idx > 0 && (
                          <span className="text-[#CBD5E1] mx-1.5" aria-hidden="true">
                            /
                          </span>
                        )}
                        <span className="font-mono text-[#0F172A]">
                          {getObservationLabel(workspace, ref)}
                        </span>
                      </React.Fragment>
                    ))}
                  </p>
                )}

                <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-[#F1F5F9] text-xs leading-relaxed">
                  <div>
                    <p className="font-medium text-[#334155]">Rationale</p>
                    <p className="mt-1 text-[#475569]">{risk.rationale || '—'}</p>
                  </div>
                  <div>
                    <p className="font-medium text-[#334155]">Safe Verification Check</p>
                    <p className="mt-1 text-[#475569]">{risk.safeCheck || '—'}</p>
                  </div>
                  <div>
                    <p className="font-medium text-[#334155]">Remediation Direction</p>
                    <p className="mt-1 text-[#475569]">{risk.remediation || '—'}</p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add Hypothesis Modal */}
      {isAddOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0F172A]">Add Risk Hypothesis</h2>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="p-1 text-[#64748B] hover:text-[#0F172A] rounded"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto text-xs">
              <label className="block">
                <span className="font-medium text-[#334155]">Hypothesis Title</span>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Potential missing CSRF protection on login form"
                  className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block">
                  <span className="font-medium text-[#334155]">Severity</span>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as Severity)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                    <option value="Info">Info</option>
                  </select>
                </label>

                <label className="block">
                  <span className="font-medium text-[#334155]">Category</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as RiskCategory)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="font-medium text-[#334155]">Evidence Command</span>
                  <select
                    value={evidenceCmdId}
                    onChange={(e) => setEvidenceCmdId(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white"
                  >
                    <option value="">None</option>
                    {workspace.commands.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.id} · {c.tool}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div>
                <span className="font-medium text-[#334155]">
                  Link Observed Entries ({selectedObs.length} selected)
                </span>
                <div className="mt-1.5 max-h-36 overflow-y-auto border border-[#CBD5E1] rounded-md divide-y divide-[#F1F5F9]">
                  {allObservations.length === 0 ? (
                    <p className="p-3 text-[#64748B]">Add inventory observations first.</p>
                  ) : (
                    allObservations.map((ref) => {
                      const checked = selectedObs.some(
                        (p) => p.kind === ref.kind && p.id === ref.id,
                      );
                      return (
                        <label
                          key={`${ref.kind}:${ref.id}`}
                          className="flex items-center gap-2 px-3 py-2 hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleObs(ref)}
                            className="accent-[#1D4ED8]"
                          />
                          <span className="font-mono text-[#0F172A]">
                            {getObservationLabel(workspace, ref)}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <label className="block">
                <span className="font-medium text-[#334155]">Rationale</span>
                <textarea
                  rows={2}
                  value={rationale}
                  onChange={(e) => setRationale(e.target.value)}
                  placeholder="Why does the observed configuration create a potential risk?"
                  className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                />
              </label>

              <label className="block">
                <span className="font-medium text-[#334155]">
                  Safe / Non-Destructive Verification Check
                </span>
                <textarea
                  rows={2}
                  value={safeCheck}
                  onChange={(e) => setSafeCheck(e.target.value)}
                  placeholder="Describe how to verify in the lab without causing disruption."
                  className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                />
              </label>

              <label className="block">
                <span className="font-medium text-[#334155]">Remediation Direction</span>
                <textarea
                  rows={2}
                  value={remediation}
                  onChange={(e) => setRemediation(e.target.value)}
                  placeholder="Recommended hardening control or architectural fix."
                  className="mt-1 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                />
              </label>

              <div className="pt-3 border-t border-[#E2E8F0] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-[#334155] border border-[#CBD5E1] rounded-lg hover:bg-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF]"
                >
                  Save Hypothesis
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
