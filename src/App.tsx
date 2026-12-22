/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Menu,
  Network,
  Server,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import {
  CommandLogEntry,
  HeaderRecord,
  InputRecord,
  LabWorkspace,
  NavSection,
  ObservationRef,
  RiskHypothesis,
  RouteRecord,
  ScopeConfig,
  ServiceRecord,
} from './types/recon';
import { createEmptyWorkspace, SEED_LAB } from './data/seedLab';
import { nextId } from './lib/format';
import { parseHttpHeaders, parseNmapServices } from './lib/sanitizer';
import { validateScope } from './lib/scopeValidator';
import { OverviewView } from './components/OverviewView';
import { CommandLogView } from './components/CommandLogView';
import { ServiceInventoryView } from './components/ServiceInventoryView';
import { AttackSurfaceDiagram } from './components/AttackSurfaceDiagram';
import { RiskMatrixView } from './components/RiskMatrixView';
import { ExportModal } from './components/ExportModal';

const STORAGE_KEY = 'labscope_workspace_v1';

function loadInitialWorkspace(): LabWorkspace {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return SEED_LAB;
    const parsed = JSON.parse(raw) as LabWorkspace;
    if (parsed && parsed.scope && Array.isArray(parsed.commands) && Array.isArray(parsed.services)) {
      return parsed;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return SEED_LAB;
}

export default function App() {
  const [workspace, setWorkspace] = useState<LabWorkspace>(loadInitialWorkspace);
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [pendingMapRef, setPendingMapRef] = useState<ObservationRef | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
    } catch {
      // Ignore quota or storage restriction errors
    }
  }, [workspace]);

  const scopeValidation = useMemo(
    () => validateScope(workspace.scope.targetHost, workspace.scope.labCidr),
    [workspace.scope.targetHost, workspace.scope.labCidr],
  );

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: typeof ShieldCheck;
    count?: number;
  }> = [
    { id: 'overview', label: 'Scope & Summary', icon: ShieldCheck },
    {
      id: 'commands',
      label: 'Command Log',
      icon: Terminal,
      count: workspace.commands.length,
    },
    {
      id: 'inventory',
      label: 'Service Inventory',
      icon: Server,
      count:
        workspace.services.length +
        workspace.routes.length +
        workspace.headers.length +
        workspace.inputs.length,
    },
    {
      id: 'diagram',
      label: 'Attack-Surface Map',
      icon: Network,
    },
    {
      id: 'risks',
      label: 'Risk Hypotheses',
      icon: AlertTriangle,
      count: workspace.risks.length,
    },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeSection)?.label ?? 'Scope & Summary';

  const handleNavigate = (section: NavSection) => {
    setActiveSection(section);
    setIsMobileNavOpen(false);
  };

  const handleUpdateScope = (scope: ScopeConfig) => {
    setWorkspace((prev) => ({ ...prev, scope, isSampleData: false }));
  };

  const handleAddCommand = (entry: CommandLogEntry) => {
    setWorkspace((prev) => ({
      ...prev,
      isSampleData: false,
      commands: [...prev.commands, entry],
    }));
  };

  const handleDeleteCommand = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      isSampleData: false,
      commands: prev.commands.filter((c) => c.id !== id),
    }));
  };

  const handleImportParsedServices = (
    commandId: string,
    parsed: ReturnType<typeof parseNmapServices>,
  ) => {
    setWorkspace((prev) => {
      const additions: ServiceRecord[] = [];
      const existingIds = prev.services.map((s) => s.id);
      for (const item of parsed) {
        const duplicate = prev.services.some(
          (s) => s.port === item.port && s.protocol === item.protocol,
        );
        if (duplicate) continue;
        const id = nextId('SVC', [...existingIds, ...additions.map((a) => a.id)]);
        additions.push({
          id,
          port: item.port,
          protocol: item.protocol,
          state: item.state,
          service: item.service,
          product: item.product || item.service,
          version: item.version || 'unversioned',
          banner: `${item.product} ${item.version}`.trim() || 'Observed in nmap output',
          exposure: item.state === 'open' ? 'Lab Network' : 'Segmented',
          evidenceCommandId: commandId,
          notes: `Parsed automatically from ${commandId}.`,
        });
      }
      if (additions.length === 0) return prev;
      return { ...prev, isSampleData: false, services: [...prev.services, ...additions] };
    });
  };

  const handleImportParsedHeaders = (
    commandId: string,
    parsed: ReturnType<typeof parseHttpHeaders>,
  ) => {
    setWorkspace((prev) => {
      const additions: HeaderRecord[] = [];
      const existingIds = prev.headers.map((h) => h.id);
      const httpService = prev.services.find((s) =>
        s.service.toLowerCase().includes('http'),
      );
      for (const item of parsed) {
        const duplicate = prev.headers.some(
          (h) => h.name.toLowerCase() === item.name.toLowerCase(),
        );
        if (duplicate) continue;
        const id = nextId('HDR', [...existingIds, ...additions.map((a) => a.id)]);
        additions.push({
          id,
          serviceId: httpService?.id ?? prev.services[0]?.id ?? '',
          name: item.name,
          value: item.value,
          posture: item.posture,
          evidenceCommandId: commandId,
          notes: item.notes,
        });
      }
      if (additions.length === 0) return prev;
      return { ...prev, isSampleData: false, headers: [...prev.headers, ...additions] };
    });
  };

  const handleAddService = (s: ServiceRecord) =>
    setWorkspace((prev) => ({
      ...prev,
      isSampleData: false,
      services: [...prev.services, s],
    }));

  const handleDeleteService = (id: string) =>
    setWorkspace((prev) => ({
      ...prev,
      isSampleData: false,
      services: prev.services.filter((s) => s.id !== id),
    }));

  const handleAddRoute = (r: RouteRecord) =>
    setWorkspace((prev) => ({
      ...prev,
      isSampleData: false,
      routes: [...prev.routes, r],
    }));

  const handleDeleteRoute = (id: string) =>
    setWorkspace((prev) => ({
      ...prev,
      isSampleData: false,
      routes: prev.routes.filter((r) => r.id !== id),
    }));

  const handleAddHeader = (h: HeaderRecord) =>
    setWorkspace((prev) => ({
      ...prev,
      isSampleData: false,
      headers: [...prev.headers, h],
    }));

  const handleDeleteHeader = (id: string) =>
    setWorkspace((prev) => ({
      ...prev,
      isSampleData: false,
      headers: prev.headers.filter((h) => h.id !== id),
    }));

  const handleAddInput = (i: InputRecord) =>
    setWorkspace((prev) => ({
      ...prev,
      isSampleData: false,
      inputs: [...prev.inputs, i],
    }));

  const handleDeleteInput = (id: string) =>
    setWorkspace((prev) => ({
      ...prev,
      isSampleData: false,
      inputs: prev.inputs.filter((i) => i.id !== id),
    }));

  const handleAddRisk = (risk: RiskHypothesis) =>
    setWorkspace((prev) => ({
      ...prev,
      isSampleData: false,
      risks: [...prev.risks, risk],
    }));

  const handleUpdateRiskStatus = (id: string, status: RiskHypothesis['status']) =>
    setWorkspace((prev) => ({
      ...prev,
      isSampleData: false,
      risks: prev.risks.map((r) => (r.id === id ? { ...r, status } : r)),
    }));

  const handleDeleteRisk = (id: string) =>
    setWorkspace((prev) => ({
      ...prev,
      isSampleData: false,
      risks: prev.risks.filter((r) => r.id !== id),
    }));

  const handleQuickMapRisk = (ref: ObservationRef) => {
    setPendingMapRef(ref);
    setActiveSection('risks');
  };

  return (
    <div className="min-h-screen flex bg-[#F6F7F9] text-[#0F172A]">
      {/* Mobile Sidebar Backdrop */}
      {isMobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0F172A]/40 lg:hidden"
          onClick={() => setIsMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation (248px fixed on desktop) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[248px] bg-white border-r border-[#E2E8F0] flex flex-col transition-transform duration-200 lg:translate-x-0 lg:static lg:shrink-0 ${
          isMobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-14 px-5 flex items-center justify-between border-b border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => handleNavigate('overview')}
            className="font-semibold text-[17px] tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            LabScope
          </button>
          <button
            type="button"
            onClick={() => setIsMobileNavOpen(false)}
            className="lg:hidden p-1 text-[#64748B] hover:text-[#0F172A]"
            aria-label="Close navigation menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Workspace navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full px-3 py-2 rounded-lg text-[13px] font-medium flex items-center justify-between gap-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span
                    className={`font-mono tabular-nums text-xs shrink-0 ${
                      active ? 'text-[#1D4ED8]' : 'text-[#64748B]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Quiet Local Scope Footer inside Sidebar */}
        <div className="p-4 border-t border-[#E2E8F0] space-y-1.5 text-xs">
          <p className="text-[#64748B]">Active Lab Target</p>
          <p className="font-mono font-medium text-[#0F172A] truncate">
            {workspace.scope.targetHost || 'Not configured'}
          </p>
          <p className="font-mono text-[#64748B] truncate">
            {workspace.scope.labCidr || 'No CIDR set'}
          </p>
          <p
            className={`font-medium pt-0.5 ${
              scopeValidation.isApproved ? 'text-[#15803D]' : 'text-[#B91C1C]'
            }`}
          >
            {scopeValidation.isApproved ? 'Isolated scope verified' : 'Scope unverified'}
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (Breadcrumbs + 1 primary action) */}
        <header className="no-print h-14 px-4 sm:px-6 lg:px-8 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileNavOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 text-[#475569] hover:text-[#0F172A] rounded"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0 truncate">
              <span className="text-[#64748B] whitespace-nowrap shrink-0 hidden sm:inline">
                {workspace.scope.targetHost || 'Unset target'}
              </span>
              <span className="text-[#CBD5E1] hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-[#0F172A] truncate">{activeNavLabel}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsExportOpen(true)}
            className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export Report
          </button>
        </header>

        {/* Scrollable Viewport */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {activeSection === 'overview' && (
            <OverviewView
              workspace={workspace}
              onUpdateScope={handleUpdateScope}
              onNavigate={handleNavigate}
              onOpenExport={() => setIsExportOpen(true)}
            />
          )}

          {activeSection === 'commands' && (
            <CommandLogView
              workspace={workspace}
              onAddCommand={handleAddCommand}
              onDeleteCommand={handleDeleteCommand}
              onImportParsedServices={handleImportParsedServices}
              onImportParsedHeaders={handleImportParsedHeaders}
            />
          )}

          {activeSection === 'inventory' && (
            <ServiceInventoryView
              workspace={workspace}
              onAddService={handleAddService}
              onDeleteService={handleDeleteService}
              onAddRoute={handleAddRoute}
              onDeleteRoute={handleDeleteRoute}
              onAddHeader={handleAddHeader}
              onDeleteHeader={handleDeleteHeader}
              onAddInput={handleAddInput}
              onDeleteInput={handleDeleteInput}
              onQuickMapRisk={handleQuickMapRisk}
            />
          )}

          {activeSection === 'diagram' && <AttackSurfaceDiagram workspace={workspace} />}

          {activeSection === 'risks' && (
            <RiskMatrixView
              workspace={workspace}
              pendingMapRef={pendingMapRef}
              onClearPendingMapRef={() => setPendingMapRef(null)}
              onAddRisk={handleAddRisk}
              onUpdateRiskStatus={handleUpdateRiskStatus}
              onDeleteRisk={handleDeleteRisk}
            />
          )}
        </main>
      </div>

      {isExportOpen && (
        <ExportModal
          workspace={workspace}
          onClose={() => setIsExportOpen(false)}
          onImportWorkspace={(ws) => setWorkspace(ws)}
          onLoadSample={() => setWorkspace(SEED_LAB)}
          onResetEmpty={() => setWorkspace(createEmptyWorkspace())}
        />
      )}
    </div>
  );
}
