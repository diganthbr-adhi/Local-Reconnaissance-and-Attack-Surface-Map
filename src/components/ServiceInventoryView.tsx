import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  AuthLevel,
  HeaderPosture,
  HeaderRecord,
  InputLocation,
  InputRecord,
  InventoryTab,
  LabWorkspace,
  ObservationRef,
  PortState,
  Protocol,
  RouteRecord,
  ServiceRecord,
} from '../types/recon';
import { getSeverityStyle, nextId } from '../lib/format';
import { generateInventoryCsv, triggerDownload } from '../lib/reportExport';

interface ServiceInventoryViewProps {
  workspace: LabWorkspace;
  onAddService: (s: ServiceRecord) => void;
  onDeleteService: (id: string) => void;
  onAddRoute: (r: RouteRecord) => void;
  onDeleteRoute: (id: string) => void;
  onAddHeader: (h: HeaderRecord) => void;
  onDeleteHeader: (id: string) => void;
  onAddInput: (i: InputRecord) => void;
  onDeleteInput: (id: string) => void;
  onQuickMapRisk: (ref: ObservationRef) => void;
}

export const ServiceInventoryView: React.FC<ServiceInventoryViewProps> = ({
  workspace,
  onAddService,
  onDeleteService,
  onAddRoute,
  onDeleteRoute,
  onAddHeader,
  onDeleteHeader,
  onAddInput,
  onDeleteInput,
  onQuickMapRisk,
}) => {
  const [tab, setTab] = useState<InventoryTab>('services');
  const [search, setSearch] = useState('');
  const [selectedRef, setSelectedRef] = useState<ObservationRef | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);

  // Add form state (shared lightweight fields per tab)
  const [svcPort, setSvcPort] = useState('443');
  const [svcProto, setSvcProto] = useState<Protocol>('tcp');
  const [svcState, setSvcState] = useState<PortState>('open');
  const [svcName, setSvcName] = useState('https');
  const [svcProduct, setSvcProduct] = useState('');
  const [svcVersion, setSvcVersion] = useState('');
  const [svcBanner, setSvcBanner] = useState('');
  const [svcExposure, setSvcExposure] = useState<ServiceRecord['exposure']>('Lab Network');

  const [rtServiceId, setRtServiceId] = useState(workspace.services[0]?.id ?? '');
  const [rtMethod, setRtMethod] = useState('GET');
  const [rtPath, setRtPath] = useState('/api/v1/profile');
  const [rtStatus, setRtStatus] = useState('200');
  const [rtAuth, setRtAuth] = useState<AuthLevel>('Session');
  const [rtType, setRtType] = useState('application/json');

  const [hdrServiceId, setHdrServiceId] = useState(workspace.services[0]?.id ?? '');
  const [hdrName, setHdrName] = useState('');
  const [hdrValue, setHdrValue] = useState('');
  const [hdrPosture, setHdrPosture] = useState<HeaderPosture>('Missing');

  const [inpServiceId, setInpServiceId] = useState(workspace.services[0]?.id ?? '');
  const [inpRouteId, setInpRouteId] = useState(workspace.routes[0]?.id ?? '');
  const [inpName, setInpName] = useState('');
  const [inpLocation, setInpLocation] = useState<InputLocation>('Query');
  const [inpType, setInpType] = useState('text');
  const [inpHint, setInpHint] = useState('');

  const [evidenceCmdId, setEvidenceCmdId] = useState(workspace.commands[0]?.id ?? '');
  const [entryNotes, setEntryNotes] = useState('');

  const q = search.trim().toLowerCase();

  const filteredServices = useMemo(
    () =>
      workspace.services.filter(
        (s) =>
          !q ||
          `${s.port}/${s.protocol}`.includes(q) ||
          s.service.toLowerCase().includes(q) ||
          s.product.toLowerCase().includes(q) ||
          s.version.toLowerCase().includes(q) ||
          s.notes.toLowerCase().includes(q),
      ),
    [workspace.services, q],
  );

  const filteredRoutes = useMemo(
    () =>
      workspace.routes.filter(
        (r) =>
          !q ||
          r.path.toLowerCase().includes(q) ||
          r.method.toLowerCase().includes(q) ||
          r.auth.toLowerCase().includes(q) ||
          r.notes.toLowerCase().includes(q),
      ),
    [workspace.routes, q],
  );

  const filteredHeaders = useMemo(
    () =>
      workspace.headers.filter(
        (h) =>
          !q ||
          h.name.toLowerCase().includes(q) ||
          h.value.toLowerCase().includes(q) ||
          h.posture.toLowerCase().includes(q) ||
          h.notes.toLowerCase().includes(q),
      ),
    [workspace.headers, q],
  );

  const filteredInputs = useMemo(
    () =>
      workspace.inputs.filter(
        (i) =>
          !q ||
          i.name.toLowerCase().includes(q) ||
          i.location.toLowerCase().includes(q) ||
          i.inputType.toLowerCase().includes(q) ||
          i.validationHint.toLowerCase().includes(q),
      ),
    [workspace.inputs, q],
  );

  const risksForRef = (kind: ObservationRef['kind'], id: string) =>
    workspace.risks.filter((r) =>
      r.observationRefs.some((ref) => ref.kind === kind && ref.id === id),
    );

  const handleOpenAdd = () => {
    setRtServiceId(workspace.services[0]?.id ?? '');
    setHdrServiceId(workspace.services[0]?.id ?? '');
    setInpServiceId(workspace.services[0]?.id ?? '');
    setInpRouteId(workspace.routes[0]?.id ?? '');
    setEvidenceCmdId(workspace.commands[0]?.id ?? '');
    setEntryNotes('');
    setIsAddOpen(true);
  };

  const handleSaveEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'services') {
      const id = nextId('SVC', workspace.services.map((s) => s.id));
      onAddService({
        id,
        port: Math.max(1, Math.min(65535, Number(svcPort) || 80)),
        protocol: svcProto,
        state: svcState,
        service: svcName.trim() || 'unknown',
        product: svcProduct.trim() || 'unidentified',
        version: svcVersion.trim() || 'unknown',
        banner: svcBanner.trim() || 'Not recorded',
        exposure: svcExposure,
        evidenceCommandId: evidenceCmdId,
        notes: entryNotes.trim(),
      });
    } else if (tab === 'routes') {
      const id = nextId('RT', workspace.routes.map((r) => r.id));
      onAddRoute({
        id,
        serviceId: rtServiceId,
        method: rtMethod.trim().toUpperCase(),
        path: rtPath.trim().startsWith('/') ? rtPath.trim() : `/${rtPath.trim()}`,
        status: Number(rtStatus) || 200,
        auth: rtAuth,
        contentType: rtType.trim() || 'text/html',
        evidenceCommandId: evidenceCmdId,
        notes: entryNotes.trim(),
      });
    } else if (tab === 'headers') {
      const id = nextId('HDR', workspace.headers.map((h) => h.id));
      onAddHeader({
        id,
        serviceId: hdrServiceId,
        name: hdrName.trim(),
        value: hdrValue.trim() || (hdrPosture === 'Missing' ? '(not returned)' : ''),
        posture: hdrPosture,
        evidenceCommandId: evidenceCmdId,
        notes: entryNotes.trim(),
      });
      setHdrName('');
      setHdrValue('');
    } else {
      const id = nextId('IN', workspace.inputs.map((i) => i.id));
      onAddInput({
        id,
        serviceId: inpServiceId,
        routeId: inpRouteId,
        name: inpName.trim(),
        location: inpLocation,
        inputType: inpType.trim() || 'text',
        validationHint: inpHint.trim() || 'Not yet verified',
        evidenceCommandId: evidenceCmdId,
        notes: entryNotes.trim(),
      });
      setInpName('');
      setInpHint('');
    }
    setIsAddOpen(false);
  };

  const tabs: Array<{ id: InventoryTab; label: string; count: number }> = [
    { id: 'services', label: 'Services & Versions', count: workspace.services.length },
    { id: 'routes', label: 'HTTP Routes', count: workspace.routes.length },
    { id: 'headers', label: 'Response Headers', count: workspace.headers.length },
    { id: 'inputs', label: 'Visible Inputs', count: workspace.inputs.length },
  ];

  const selectedDetail = useMemo(() => {
    if (!selectedRef) return null;
    const linkedRisks = risksForRef(selectedRef.kind, selectedRef.id);
    if (selectedRef.kind === 'service') {
      const item = workspace.services.find((s) => s.id === selectedRef.id);
      if (!item) return null;
      const cmd = workspace.commands.find((c) => c.id === item.evidenceCommandId);
      return {
        title: `Port ${item.port}/${item.protocol} · ${item.product || item.service}`,
        meta: `${item.id} · ${item.state} · ${item.exposure}`,
        fields: [
          ['Service Name', item.service],
          ['Detected Version', item.version],
          ['Banner Evidence', item.banner],
          ['Notes', item.notes || '—'],
        ],
        cmd,
        linkedRisks,
      };
    }
    if (selectedRef.kind === 'route') {
      const item = workspace.routes.find((r) => r.id === selectedRef.id);
      if (!item) return null;
      const cmd = workspace.commands.find((c) => c.id === item.evidenceCommandId);
      const svc = workspace.services.find((s) => s.id === item.serviceId);
      return {
        title: `${item.method} ${item.path}`,
        meta: `${item.id} · HTTP ${item.status} · ${item.auth}`,
        fields: [
          ['Service Port', svc ? `${svc.port}/${svc.protocol} (${svc.product})` : item.serviceId || '—'],
          ['Content-Type', item.contentType],
          ['Notes', item.notes || '—'],
        ],
        cmd,
        linkedRisks,
      };
    }
    if (selectedRef.kind === 'header') {
      const item = workspace.headers.find((h) => h.id === selectedRef.id);
      if (!item) return null;
      const cmd = workspace.commands.find((c) => c.id === item.evidenceCommandId);
      return {
        title: item.name,
        meta: `${item.id} · ${item.posture}`,
        fields: [
          ['Observed Value', item.value],
          ['Assessment Note', item.notes || '—'],
        ],
        cmd,
        linkedRisks,
      };
    }
    const item = workspace.inputs.find((i) => i.id === selectedRef.id);
    if (!item) return null;
    const cmd = workspace.commands.find((c) => c.id === item.evidenceCommandId);
    const rt = workspace.routes.find((r) => r.id === item.routeId);
    return {
      title: `Input: ${item.name}`,
      meta: `${item.id} · ${item.location} · ${item.inputType}`,
      fields: [
        ['Route', rt ? `${rt.method} ${rt.path}` : item.routeId || '—'],
        ['Validation Observation', item.validationHint],
        ['Notes', item.notes || '—'],
      ],
      cmd,
      linkedRisks,
    };
  }, [selectedRef, workspace]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#E2E8F0] pb-5">
        <div>
          <p className="text-xs font-medium text-[#64748B]">
            Deliverable 2 · Structured Enumeration Inventory
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A] mt-1">
            Service, Route, Header & Input Inventory
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Catalog every observed version, route, response header, and visible input with direct
            links to sanitized command evidence and risk hypotheses.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `labscope-inventory-${workspace.scope.targetHost || 'lab'}.csv`,
                generateInventoryCsv(workspace),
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
            onClick={handleOpenAdd}
            className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add {tab === 'services' ? 'Service' : tab === 'routes' ? 'Route' : tab === 'headers' ? 'Header' : 'Input'}
          </button>
        </div>
      </div>

      {/* Sub-tabs + Search */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-1 border-b border-[#E2E8F0] overflow-x-auto max-w-full">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setSelectedRef(null);
              }}
              className={`px-3.5 py-2.5 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                tab === t.id
                  ? 'border-[#1D4ED8] text-[#1D4ED8]'
                  : 'border-transparent text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {t.label}{' '}
              <span className="ml-1 font-mono tabular-nums text-[#64748B]">{t.count}</span>
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Filter ${tab}...`}
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>
      </div>

      {/* Table + Optional Inspector Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div
          className={`${
            selectedDetail ? 'xl:col-span-8' : 'xl:col-span-12'
          } bg-white border border-[#E2E8F0] rounded-lg overflow-hidden`}
        >
          <div className="overflow-x-auto table-scroll">
            {tab === 'services' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-medium text-[#475569]">
                    <th className="py-2.5 px-4">Port</th>
                    <th className="py-2.5 px-4">State</th>
                    <th className="py-2.5 px-4">Service</th>
                    <th className="py-2.5 px-4">Product & Version</th>
                    <th className="py-2.5 px-4">Exposure</th>
                    <th className="py-2.5 px-4 text-right">Risks</th>
                    <th className="py-2.5 px-4 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs">
                  {filteredServices.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-[#64748B]">
                        No services recorded. Add a discovered port or paste nmap output in the
                        Command Log.
                      </td>
                    </tr>
                  ) : (
                    filteredServices.map((s) => {
                      const mappedCount = risksForRef('service', s.id).length;
                      const isSel = selectedRef?.kind === 'service' && selectedRef.id === s.id;
                      return (
                        <tr
                          key={s.id}
                          onClick={() => setSelectedRef({ kind: 'service', id: s.id })}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <td className="py-3 px-4 font-mono tabular-nums font-medium text-[#0F172A] whitespace-nowrap">
                            {s.port}/{s.protocol}
                          </td>
                          <td
                            className={`py-3 px-4 font-medium whitespace-nowrap ${
                              s.state === 'open'
                                ? 'text-[#15803D]'
                                : s.state === 'filtered'
                                  ? 'text-[#B45309]'
                                  : 'text-[#64748B]'
                            }`}
                          >
                            {s.state}
                          </td>
                          <td className="py-3 px-4 font-mono text-[#334155] whitespace-nowrap">
                            {s.service}
                          </td>
                          <td className="py-3 px-4 text-[#0F172A]">
                            <span className="font-medium">{s.product}</span>
                            {s.version && (
                              <span className="ml-1.5 font-mono text-[#64748B]">{s.version}</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-[#475569] whitespace-nowrap">
                            {s.exposure}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {mappedCount === 0 ? (
                              <span className="text-[#B45309]">0</span>
                            ) : (
                              <span className="text-[#0F172A] font-medium">{mappedCount}</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteService(s.id);
                                if (isSel) setSelectedRef(null);
                              }}
                              className="p-1 text-[#94A3B8] hover:text-[#B91C1C] rounded"
                              aria-label={`Delete ${s.id}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}

            {tab === 'routes' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-medium text-[#475569]">
                    <th className="py-2.5 px-4">Method</th>
                    <th className="py-2.5 px-4">Route Path</th>
                    <th className="py-2.5 px-4 text-right">Status</th>
                    <th className="py-2.5 px-4">Auth Level</th>
                    <th className="py-2.5 px-4">Content-Type</th>
                    <th className="py-2.5 px-4 text-right">Risks</th>
                    <th className="py-2.5 px-4 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs">
                  {filteredRoutes.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-[#64748B]">
                        No HTTP routes recorded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredRoutes.map((r) => {
                      const mappedCount = risksForRef('route', r.id).length;
                      const isSel = selectedRef?.kind === 'route' && selectedRef.id === r.id;
                      return (
                        <tr
                          key={r.id}
                          onClick={() => setSelectedRef({ kind: 'route', id: r.id })}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <td className="py-3 px-4 font-mono font-semibold text-[#1D4ED8] whitespace-nowrap">
                            {r.method}
                          </td>
                          <td className="py-3 px-4 font-mono text-[#0F172A] whitespace-nowrap">
                            {r.path}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#334155]">
                            {r.status}
                          </td>
                          <td className="py-3 px-4 text-[#475569] whitespace-nowrap">{r.auth}</td>
                          <td className="py-3 px-4 font-mono text-[#64748B] truncate max-w-[180px]">
                            {r.contentType}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {mappedCount === 0 ? (
                              <span className="text-[#B45309]">0</span>
                            ) : (
                              <span className="text-[#0F172A] font-medium">{mappedCount}</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteRoute(r.id);
                                if (isSel) setSelectedRef(null);
                              }}
                              className="p-1 text-[#94A3B8] hover:text-[#B91C1C] rounded"
                              aria-label={`Delete ${r.id}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}

            {tab === 'headers' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-medium text-[#475569]">
                    <th className="py-2.5 px-4">Header</th>
                    <th className="py-2.5 px-4">Observed Value</th>
                    <th className="py-2.5 px-4">Posture</th>
                    <th className="py-2.5 px-4 text-right">Risks</th>
                    <th className="py-2.5 px-4 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs">
                  {filteredHeaders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-[#64748B]">
                        No response headers recorded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredHeaders.map((h) => {
                      const mappedCount = risksForRef('header', h.id).length;
                      const isSel = selectedRef?.kind === 'header' && selectedRef.id === h.id;
                      const postureColor =
                        h.posture === 'Present'
                          ? 'text-[#15803D]'
                          : h.posture === 'Missing' || h.posture === 'Misconfigured'
                            ? 'text-[#B91C1C]'
                            : 'text-[#B45309]';
                      return (
                        <tr
                          key={h.id}
                          onClick={() => setSelectedRef({ kind: 'header', id: h.id })}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <td className="py-3 px-4 font-mono font-medium text-[#0F172A] whitespace-nowrap">
                            {h.name}
                          </td>
                          <td className="py-3 px-4 font-mono text-[#475569] truncate max-w-[280px]">
                            {h.value}
                          </td>
                          <td className={`py-3 px-4 font-medium whitespace-nowrap ${postureColor}`}>
                            {h.posture}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {mappedCount === 0 && h.posture !== 'Present' ? (
                              <span className="text-[#B45309]">0</span>
                            ) : (
                              <span className="text-[#0F172A] font-medium">{mappedCount}</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteHeader(h.id);
                                if (isSel) setSelectedRef(null);
                              }}
                              className="p-1 text-[#94A3B8] hover:text-[#B91C1C] rounded"
                              aria-label={`Delete ${h.id}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}

            {tab === 'inputs' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-medium text-[#475569]">
                    <th className="py-2.5 px-4">Field / Parameter</th>
                    <th className="py-2.5 px-4">Location</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Validation Hint</th>
                    <th className="py-2.5 px-4 text-right">Risks</th>
                    <th className="py-2.5 px-4 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs">
                  {filteredInputs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-[#64748B]">
                        No visible inputs cataloged yet.
                      </td>
                    </tr>
                  ) : (
                    filteredInputs.map((i) => {
                      const mappedCount = risksForRef('input', i.id).length;
                      const isSel = selectedRef?.kind === 'input' && selectedRef.id === i.id;
                      return (
                        <tr
                          key={i.id}
                          onClick={() => setSelectedRef({ kind: 'input', id: i.id })}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <td className="py-3 px-4 font-mono font-medium text-[#0F172A] whitespace-nowrap">
                            {i.name}
                          </td>
                          <td className="py-3 px-4 text-[#334155] whitespace-nowrap">
                            {i.location}
                          </td>
                          <td className="py-3 px-4 font-mono text-[#64748B] whitespace-nowrap">
                            {i.inputType}
                          </td>
                          <td className="py-3 px-4 text-[#475569]">{i.validationHint}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {mappedCount === 0 ? (
                              <span className="text-[#B45309]">0</span>
                            ) : (
                              <span className="text-[#0F172A] font-medium">{mappedCount}</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteInput(i.id);
                                if (isSel) setSelectedRef(null);
                              }}
                              className="p-1 text-[#94A3B8] hover:text-[#B91C1C] rounded"
                              aria-label={`Delete ${i.id}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Detail & Evidence Inspector */}
        {selectedDetail && selectedRef && (
          <aside className="xl:col-span-4 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[#E2E8F0] flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs text-[#64748B] font-mono">{selectedDetail.meta}</p>
                <h3 className="text-sm font-semibold text-[#0F172A] mt-0.5 break-words">
                  {selectedDetail.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRef(null)}
                className="p-1 text-[#64748B] hover:text-[#0F172A] rounded"
                aria-label="Close inspector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 text-xs">
              <dl className="space-y-3">
                {selectedDetail.fields.map(([label, val]) => (
                  <div key={label}>
                    <dt className="text-[#64748B]">{label}</dt>
                    <dd className="mt-0.5 text-[#0F172A] font-medium break-words">{val}</dd>
                  </div>
                ))}
              </dl>

              {selectedDetail.cmd && (
                <div className="pt-3 border-t border-[#E2E8F0]">
                  <p className="text-[#64748B] mb-1.5">
                    Linked Evidence ({selectedDetail.cmd.id})
                  </p>
                  <div className="p-2.5 bg-[#0F172A] text-[#E2E8F0] rounded font-mono text-[11px] overflow-x-auto">
                    $ {selectedDetail.cmd.command}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-[#E2E8F0]">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[#64748B]">
                    Mapped Risk Hypotheses ({selectedDetail.linkedRisks.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => onQuickMapRisk(selectedRef)}
                    className="text-[#1D4ED8] font-medium hover:underline"
                  >
                    + Map Risk
                  </button>
                </div>

                {selectedDetail.linkedRisks.length === 0 ? (
                  <div className="p-3 bg-[#FFFBEB] border border-[#FDE68A] rounded text-[#78350F] flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>No risk hypothesis mapped to this observation yet.</span>
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {selectedDetail.linkedRisks.map((risk) => {
                      const style = getSeverityStyle(risk.severity);
                      return (
                        <li
                          key={risk.id}
                          className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[#64748B]">{risk.id}</span>
                            <span aria-hidden="true" className="text-[#CBD5E1]">
                              ·
                            </span>
                            <span className={`font-semibold ${style.text}`}>{risk.severity}</span>
                          </div>
                          <p className="mt-1 text-[#0F172A] font-medium">{risk.title}</p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Add Inventory Entry Modal */}
      {isAddOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-lg overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0F172A]">
                Add {tab === 'services' ? 'Service Record' : tab === 'routes' ? 'HTTP Route' : tab === 'headers' ? 'Response Header' : 'Visible Input'}
              </h2>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="p-1 text-[#64748B] hover:text-[#0F172A] rounded"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="p-5 space-y-3.5 text-xs">
              {tab === 'services' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="font-medium text-[#334155]">Port</span>
                    <input
                      type="number"
                      min={1}
                      max={65535}
                      required
                      value={svcPort}
                      onChange={(e) => setSvcPort(e.target.value)}
                      className="mt-1 w-full px-3 py-2 font-mono border border-[#CBD5E1] rounded-md text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#334155]">Protocol</span>
                    <select
                      value={svcProto}
                      onChange={(e) => setSvcProto(e.target.value as Protocol)}
                      className="mt-1 w-full px-3 py-2 border border-[#CBD5E1] rounded-md text-sm bg-white"
                    >
                      <option value="tcp">tcp</option>
                      <option value="udp">udp</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#334155]">State</span>
                    <select
                      value={svcState}
                      onChange={(e) => setSvcState(e.target.value as PortState)}
                      className="mt-1 w-full px-3 py-2 border border-[#CBD5E1] rounded-md text-sm bg-white"
                    >
                      <option value="open">open</option>
                      <option value="filtered">filtered</option>
                      <option value="closed">closed</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#334155]">Exposure</span>
                    <select
                      value={svcExposure}
                      onChange={(e) =>
                        setSvcExposure(e.target.value as ServiceRecord['exposure'])
                      }
                      className="mt-1 w-full px-3 py-2 border border-[#CBD5E1] rounded-md text-sm bg-white"
                    >
                      <option value="Lab Network">Lab Network</option>
                      <option value="Segmented">Segmented</option>
                      <option value="Host Local">Host Local</option>
                    </select>
                  </label>
                  <label className="block col-span-2">
                    <span className="font-medium text-[#334155]">Service Name</span>
                    <input
                      type="text"
                      required
                      value={svcName}
                      onChange={(e) => setSvcName(e.target.value)}
                      className="mt-1 w-full px-3 py-2 font-mono border border-[#CBD5E1] rounded-md text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#334155]">Product</span>
                    <input
                      type="text"
                      value={svcProduct}
                      onChange={(e) => setSvcProduct(e.target.value)}
                      placeholder="nginx, OpenSSH..."
                      className="mt-1 w-full px-3 py-2 border border-[#CBD5E1] rounded-md text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#334155]">Version</span>
                    <input
                      type="text"
                      value={svcVersion}
                      onChange={(e) => setSvcVersion(e.target.value)}
                      placeholder="1.24.0"
                      className="mt-1 w-full px-3 py-2 font-mono border border-[#CBD5E1] rounded-md text-sm"
                    />
                  </label>
                  <label className="block col-span-2">
                    <span className="font-medium text-[#334155]">Banner Snippet</span>
                    <input
                      type="text"
                      value={svcBanner}
                      onChange={(e) => setSvcBanner(e.target.value)}
                      className="mt-1 w-full px-3 py-2 font-mono border border-[#CBD5E1] rounded-md text-sm"
                    />
                  </label>
                </div>
              )}

              {tab === 'routes' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="font-medium text-[#334155]">Method</span>
                    <select
                      value={rtMethod}
                      onChange={(e) => setRtMethod(e.target.value)}
                      className="mt-1 w-full px-3 py-2 font-mono border border-[#CBD5E1] rounded-md text-sm bg-white"
                    >
                      <option value="GET">GET</option>
                      <option value="POST">POST</option>
                      <option value="PUT">PUT</option>
                      <option value="DELETE">DELETE</option>
                      <option value="PATCH">PATCH</option>
                      <option value="OPTIONS">OPTIONS</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#334155]">HTTP Status</span>
                    <input
                      type="number"
                      value={rtStatus}
                      onChange={(e) => setRtStatus(e.target.value)}
                      className="mt-1 w-full px-3 py-2 font-mono border border-[#CBD5E1] rounded-md text-sm"
                    />
                  </label>
                  <label className="block col-span-2">
                    <span className="font-medium text-[#334155]">Route Path</span>
                    <input
                      type="text"
                      required
                      value={rtPath}
                      onChange={(e) => setRtPath(e.target.value)}
                      className="mt-1 w-full px-3 py-2 font-mono border border-[#CBD5E1] rounded-md text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#334155]">Auth Requirement</span>
                    <select
                      value={rtAuth}
                      onChange={(e) => setRtAuth(e.target.value as AuthLevel)}
                      className="mt-1 w-full px-3 py-2 border border-[#CBD5E1] rounded-md text-sm bg-white"
                    >
                      <option value="Public">Public</option>
                      <option value="Session">Session</option>
                      <option value="Admin">Admin</option>
                      <option value="Internal">Internal</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#334155]">Parent Service</span>
                    <select
                      value={rtServiceId}
                      onChange={(e) => setRtServiceId(e.target.value)}
                      className="mt-1 w-full px-3 py-2 border border-[#CBD5E1] rounded-md text-sm bg-white"
                    >
                      {workspace.services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.port}/{s.protocol} ({s.product})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block col-span-2">
                    <span className="font-medium text-[#334155]">Content-Type</span>
                    <input
                      type="text"
                      value={rtType}
                      onChange={(e) => setRtType(e.target.value)}
                      className="mt-1 w-full px-3 py-2 font-mono border border-[#CBD5E1] rounded-md text-sm"
                    />
                  </label>
                </div>
              )}

              {tab === 'headers' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="block col-span-2">
                    <span className="font-medium text-[#334155]">Header Name</span>
                    <input
                      type="text"
                      required
                      value={hdrName}
                      onChange={(e) => setHdrName(e.target.value)}
                      placeholder="Strict-Transport-Security"
                      className="mt-1 w-full px-3 py-2 font-mono border border-[#CBD5E1] rounded-md text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#334155]">Posture</span>
                    <select
                      value={hdrPosture}
                      onChange={(e) => setHdrPosture(e.target.value as HeaderPosture)}
                      className="mt-1 w-full px-3 py-2 border border-[#CBD5E1] rounded-md text-sm bg-white"
                    >
                      <option value="Present">Present</option>
                      <option value="Missing">Missing</option>
                      <option value="Misconfigured">Misconfigured</option>
                      <option value="Info Leak">Info Leak</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#334155]">Service</span>
                    <select
                      value={hdrServiceId}
                      onChange={(e) => setHdrServiceId(e.target.value)}
                      className="mt-1 w-full px-3 py-2 border border-[#CBD5E1] rounded-md text-sm bg-white"
                    >
                      {workspace.services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.port}/{s.protocol} ({s.product})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block col-span-2">
                    <span className="font-medium text-[#334155]">Observed Value (Sanitized)</span>
                    <input
                      type="text"
                      value={hdrValue}
                      onChange={(e) => setHdrValue(e.target.value)}
                      placeholder="(not returned)"
                      className="mt-1 w-full px-3 py-2 font-mono border border-[#CBD5E1] rounded-md text-sm"
                    />
                  </label>
                </div>
              )}

              {tab === 'inputs' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="font-medium text-[#334155]">Parameter Name</span>
                    <input
                      type="text"
                      required
                      value={inpName}
                      onChange={(e) => setInpName(e.target.value)}
                      placeholder="sort, redirect, id..."
                      className="mt-1 w-full px-3 py-2 font-mono border border-[#CBD5E1] rounded-md text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#334155]">Location</span>
                    <select
                      value={inpLocation}
                      onChange={(e) => setInpLocation(e.target.value as InputLocation)}
                      className="mt-1 w-full px-3 py-2 border border-[#CBD5E1] rounded-md text-sm bg-white"
                    >
                      <option value="Query">Query</option>
                      <option value="Form Body">Form Body</option>
                      <option value="JSON Body">JSON Body</option>
                      <option value="Path Param">Path Param</option>
                      <option value="Cookie">Cookie</option>
                      <option value="Header">Header</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#334155]">Input Type</span>
                    <input
                      type="text"
                      value={inpType}
                      onChange={(e) => setInpType(e.target.value)}
                      placeholder="text, hidden, integer..."
                      className="mt-1 w-full px-3 py-2 font-mono border border-[#CBD5E1] rounded-md text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-[#334155]">Route</span>
                    <select
                      value={inpRouteId}
                      onChange={(e) => setInpRouteId(e.target.value)}
                      className="mt-1 w-full px-3 py-2 border border-[#CBD5E1] rounded-md text-sm bg-white"
                    >
                      {workspace.routes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.method} {r.path}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block col-span-2">
                    <span className="font-medium text-[#334155]">Validation Observation</span>
                    <input
                      type="text"
                      value={inpHint}
                      onChange={(e) => setInpHint(e.target.value)}
                      placeholder="e.g., No client-side pattern or length limit observed"
                      className="mt-1 w-full px-3 py-2 border border-[#CBD5E1] rounded-md text-sm"
                    />
                  </label>
                </div>
              )}

              <label className="block">
                <span className="font-medium text-[#334155]">Evidence Command Reference</span>
                <select
                  value={evidenceCmdId}
                  onChange={(e) => setEvidenceCmdId(e.target.value)}
                  className="mt-1 w-full px-3 py-2 border border-[#CBD5E1] rounded-md text-sm bg-white"
                >
                  <option value="">None linked</option>
                  {workspace.commands.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id} · {c.tool} ({c.phase})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="font-medium text-[#334155]">Notes</span>
                <textarea
                  rows={2}
                  value={entryNotes}
                  onChange={(e) => setEntryNotes(e.target.value)}
                  className="mt-1 w-full px-3 py-2 border border-[#CBD5E1] rounded-md text-sm"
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
                  Save Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
