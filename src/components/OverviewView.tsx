import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { LabWorkspace, NavSection, ScopeConfig } from '../types/recon';
import { getUnmappedObservations } from '../lib/format';
import { validateScope } from '../lib/scopeValidator';

interface OverviewViewProps {
  workspace: LabWorkspace;
  onUpdateScope: (scope: ScopeConfig) => void;
  onNavigate: (section: NavSection) => void;
  onOpenExport: () => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  workspace,
  onUpdateScope,
  onNavigate,
  onOpenExport,
}) => {
  const { scope } = workspace;
  const validation = validateScope(scope.targetHost, scope.labCidr);
  const [probeInput, setProbeInput] = useState('');
  const [probeResult, setProbeResult] = useState<ReturnType<typeof validateScope> | null>(null);

  const unmapped = getUnmappedObservations(workspace);
  const totalRedactions = workspace.commands.reduce(
    (sum, cmd) => sum + cmd.redactions.reduce((rSum, r) => rSum + r.count, 0),
    0,
  );
  const highCount = workspace.risks.filter((r) => r.severity === 'High').length;
  const medCount = workspace.risks.filter((r) => r.severity === 'Medium').length;
  const lowInfoCount = workspace.risks.filter(
    (r) => r.severity === 'Low' || r.severity === 'Info',
  ).length;
  const checklistDone = Object.values(scope.checklist).filter(Boolean).length;

  const updateField = <K extends keyof ScopeConfig>(key: K, value: ScopeConfig[K]) => {
    onUpdateScope({ ...scope, [key]: value });
  };

  const toggleChecklist = (key: keyof ScopeConfig['checklist']) => {
    onUpdateScope({
      ...scope,
      checklist: {
        ...scope.checklist,
        [key]: !scope.checklist[key],
      },
    });
  };

  const runProbe = (e: React.FormEvent) => {
    e.preventDefault();
    setProbeResult(validateScope(probeInput, scope.labCidr));
  };

  const checklistItems: Array<{
    key: keyof ScopeConfig['checklist'];
    label: string;
    detail: string;
  }> = [
    {
      key: 'writtenAuth',
      label: 'Written authorization confirmed',
      detail: 'Instructor or lab owner approval reference recorded before discovery.',
    },
    {
      key: 'isolatedVlan',
      label: 'Target resides inside isolated lab subnet',
      detail: 'Host-only adapter, lab VLAN, or local container bridge verified.',
    },
    {
      key: 'egressBlocked',
      label: 'Public network targets excluded',
      detail: 'No external IPs or third-party domains included in command execution.',
    },
    {
      key: 'redactionEnabled',
      label: 'Credential & token redaction enabled',
      detail: 'Cookies, tokens, emails, MACs, and local paths masked before export.',
    },
  ];

  const deliverableSteps = [
    {
      index: '01',
      title: 'Target Scope & Isolation Record',
      detail: validation.isApproved
        ? `Verified inside ${scope.labCidr} · ${checklistDone}/4 safeguards checked`
        : 'Requires valid RFC 1918 / lab host inside boundary',
      ready: validation.isApproved && checklistDone === 4,
      target: 'overview' as NavSection,
    },
    {
      index: '02',
      title: 'Sanitized Command Log',
      detail: `${workspace.commands.length} command entries · ${totalRedactions} sensitive values masked`,
      ready: workspace.commands.length > 0,
      target: 'commands' as NavSection,
    },
    {
      index: '03',
      title: 'Service, Route, Header & Input Inventory',
      detail: `${workspace.services.length} services · ${workspace.routes.length} routes · ${workspace.headers.length} headers · ${workspace.inputs.length} inputs`,
      ready: workspace.services.length > 0 && workspace.routes.length > 0,
      target: 'inventory' as NavSection,
    },
    {
      index: '04',
      title: 'Attack-Surface Diagram & Risk Hypotheses',
      detail: `${workspace.risks.length} mapped hypotheses · ${unmapped.length} unmapped observations`,
      ready: workspace.risks.length > 0 && unmapped.length === 0,
      target: 'risks' as NavSection,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Compact Workspace Summary Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between border-b border-[#E2E8F0] pb-5">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#64748B]">
            Authorized Lab Workbook · {scope.authReference || 'No reference recorded'} ·{' '}
            {workspace.isSampleData ? 'Reference lab data loaded' : 'Custom session'}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">
            {scope.targetLabel || 'Local Reconnaissance Scope'}
          </h1>
          <p className="text-sm text-[#475569] max-w-2xl">
            Confirm target isolation before enumerating services, sanitize captured outputs, and
            map every observed entry point to a defensive risk hypothesis.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('diagram')}
            className="px-4 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg hover:bg-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
          >
            Open Diagram
          </button>
          <button
            type="button"
            onClick={onOpenExport}
            className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
          >
            Export Deliverable
          </button>
        </div>
      </div>

      {/* Full-width Flat Summary Strip (single-elevation, hairline dividers, tabular-nums) */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 divide-y md:divide-y-0 md:divide-x divide-[#E2E8F0]">
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Commands</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">
            {workspace.commands.length}
          </p>
          <p className="mt-0.5 text-xs text-[#64748B]">{totalRedactions} masked</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Services</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">
            {workspace.services.length}
          </p>
          <p className="mt-0.5 text-xs text-[#64748B]">
            {workspace.services.filter((s) => s.state === 'open').length} open
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">HTTP Routes</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">
            {workspace.routes.length}
          </p>
          <p className="mt-0.5 text-xs text-[#64748B]">
            {workspace.routes.filter((r) => r.auth === 'Public').length} public
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Headers</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">
            {workspace.headers.length}
          </p>
          <p className="mt-0.5 text-xs text-[#64748B]">
            {workspace.headers.filter((h) => h.posture !== 'Present').length} flagged
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Visible Inputs</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">
            {workspace.inputs.length}
          </p>
          <p className="mt-0.5 text-xs text-[#64748B]">
            {new Set(workspace.inputs.map((i) => i.location)).size} locations
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#64748B]">Hypotheses</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">
            {workspace.risks.length}
          </p>
          <p className="mt-0.5 text-xs text-[#64748B]">
            {highCount} high · {medCount} med · {lowInfoCount} other
          </p>
        </div>
      </div>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Target Address & Isolation Record */}
        <section className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Target Address & Isolation Confirmation
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Validates targets strictly against RFC 1918, loopback, link-local, or lab suffixes.
              </p>
            </div>
            <div
              className={`flex items-center gap-1.5 text-xs font-medium ${
                validation.isApproved ? 'text-[#15803D]' : 'text-[#B91C1C]'
              }`}
            >
              {validation.isApproved ? (
                <ShieldCheck className="w-4 h-4 shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0" />
              )}
              <span>
                {validation.isApproved ? 'Confirmed Isolated Lab' : 'Out of Scope / Unverified'}
              </span>
            </div>
          </div>

          <div className="p-5 space-y-5">
            {/* Validation Banner */}
            <div
              className={`p-3.5 rounded-lg border text-xs leading-relaxed ${
                validation.isApproved
                  ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D]'
                  : 'bg-[#FEF2F2] border-[#FECACA] text-[#7F1D1D]'
              }`}
            >
              <p className="font-semibold">{validation.classification}</p>
              <p className="mt-1">{validation.reason}</p>
            </div>

            {/* Editable Scope Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-xs font-medium text-[#334155]">
                  Authorized Target IP / Hostname
                </span>
                <input
                  type="text"
                  value={scope.targetHost}
                  onChange={(e) => updateField('targetHost', e.target.value)}
                  placeholder="10.10.24.18"
                  className="mt-1.5 w-full px-3 py-2 text-sm font-mono bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[#334155]">
                  Isolated Lab Network CIDR
                </span>
                <input
                  type="text"
                  value={scope.labCidr}
                  onChange={(e) => updateField('labCidr', e.target.value)}
                  placeholder="10.10.24.0/24"
                  className="mt-1.5 w-full px-3 py-2 text-sm font-mono bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-[#334155]">Target Label</span>
                <input
                  type="text"
                  value={scope.targetLabel}
                  onChange={(e) => updateField('targetLabel', e.target.value)}
                  placeholder="e.g., Campus Inventory Web Lab (isolated-store-01)"
                  className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[#334155]">Analyst Workstation IP</span>
                <input
                  type="text"
                  value={scope.analystNode}
                  onChange={(e) => updateField('analystNode', e.target.value)}
                  placeholder="10.10.24.5"
                  className="mt-1.5 w-full px-3 py-2 text-sm font-mono bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[#334155]">Authorization Reference</span>
                <input
                  type="text"
                  value={scope.authReference}
                  onChange={(e) => updateField('authReference', e.target.value)}
                  placeholder="LAB-AUTH-2026-041"
                  className="mt-1.5 w-full px-3 py-2 text-sm font-mono bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[#334155]">Analyst / Lab Group</span>
                <input
                  type="text"
                  value={scope.analystName}
                  onChange={(e) => updateField('analystName', e.target.value)}
                  placeholder="Your name or lab group"
                  className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[#334155]">Network Isolation Type</span>
                <input
                  type="text"
                  value={scope.environmentType}
                  onChange={(e) => updateField('environmentType', e.target.value)}
                  placeholder="Host-only VirtualBox VLAN"
                  className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-[#334155]">Rules of Engagement Note</span>
                <textarea
                  rows={2}
                  value={scope.notes}
                  onChange={(e) => updateField('notes', e.target.value)}
                  placeholder="Document permitted discovery depth, rate limits, and explicit exclusions."
                  className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none"
                />
              </label>
            </div>

            {/* Interactive Address Guardrail Tester */}
            <div className="pt-4 border-t border-[#E2E8F0]">
              <p className="text-xs font-semibold text-[#0F172A]">
                Test Any Address Against Lab Boundary
              </p>
              <p className="text-xs text-[#64748B] mt-0.5">
                Verify whether an IP is allowed inside <span className="font-mono">{scope.labCidr || 'CIDR'}</span>{' '}
                before running a command. Try <span className="font-mono">8.8.8.8</span> or{' '}
                <span className="font-mono">10.10.24.42</span>.
              </p>
              <form onSubmit={runProbe} className="mt-2.5 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={probeInput}
                  onChange={(e) => setProbeInput(e.target.value)}
                  placeholder="Enter IPv4 or hostname to test"
                  className="flex-1 px-3 py-2 text-sm font-mono bg-[#F8FAFC] border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0F172A] rounded-md hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0"
                >
                  Check Scope
                </button>
              </form>
              {probeResult && (
                <div
                  className={`mt-2.5 px-3 py-2 rounded-md border text-xs flex items-start gap-2 ${
                    probeResult.isApproved
                      ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D]'
                      : 'bg-[#FEF2F2] border-[#FECACA] text-[#7F1D1D]'
                  }`}
                >
                  {probeResult.isApproved ? (
                    <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <span className="font-semibold">{probeResult.classification}: </span>
                    <span>{probeResult.reason}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Right: Isolation Checklist & Deliverable Readiness */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0]">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Pre-Discovery Safeguard Checklist
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {checklistDone} of 4 confirmations recorded
              </p>
            </div>
            <div className="divide-y divide-[#E2E8F0]">
              {checklistItems.map((item) => {
                const checked = scope.checklist[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleChecklist(item.key)}
                    className="w-full px-5 py-3.5 text-left flex items-start gap-3 hover:bg-[#F8FAFC] transition-colors"
                  >
                    <span
                      className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        checked
                          ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                          : 'bg-white border-[#94A3B8]'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" strokeWidth={2.5} />}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0F172A]">{item.label}</p>
                      <p className="text-xs text-[#64748B] mt-0.5">{item.detail}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0]">
              <h2 className="text-sm font-semibold text-[#0F172A]">Deliverable Progress</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Complete each artifact before exporting your lab submission.
              </p>
            </div>
            <div className="divide-y divide-[#E2E8F0]">
              {deliverableSteps.map((step) => (
                <button
                  key={step.index}
                  type="button"
                  onClick={() => onNavigate(step.target)}
                  className="w-full px-5 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors group"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono tabular-nums text-[#64748B]">
                        {step.index}.
                      </span>
                      <span className="text-sm font-medium text-[#0F172A] truncate">
                        {step.title}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] mt-0.5 pl-6">{step.detail}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-xs font-medium ${
                        step.ready ? 'text-[#15803D]' : 'text-[#B45309]'
                      }`}
                    >
                      {step.ready ? 'Ready' : 'In progress'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] group-hover:text-[#0F172A] transition-colors" />
                  </div>
                </button>
              ))}
            </div>
          </section>

          {unmapped.length > 0 && (
            <div className="p-4 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg flex items-start gap-2.5 text-xs text-[#78350F]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
              <div>
                <p className="font-semibold">
                  {unmapped.length} observation{unmapped.length === 1 ? '' : 's'} not yet mapped
                  to a risk hypothesis
                </p>
                <p className="mt-1">
                  Open Risk Hypotheses to link every remaining service, route, flagged header, or
                  visible input.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('risks')}
                  className="mt-2 font-medium text-[#B45309] underline underline-offset-2 hover:text-[#78350F]"
                >
                  Review unmapped observations
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
