import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { LabWorkspace, Severity } from '../types/recon';
import { getObservationLabel, getSeverityStyle } from '../lib/format';
import { triggerDownload } from '../lib/reportExport';

interface AttackSurfaceDiagramProps {
  workspace: LabWorkspace;
}

type LayerMode = 'full' | 'network' | 'web';

interface DiagramNode {
  id: string;
  col: 0 | 1 | 2 | 3;
  title: string;
  subtitle: string;
  tag: string;
  accent: string;
  bg: string;
  x: number;
  y: number;
  w: number;
  h: number;
  details: Array<[string, string]>;
  kind: 'host' | 'service' | 'surface' | 'risk';
  severity?: Severity;
}

interface DiagramEdge {
  id: string;
  from: string;
  to: string;
  color: string;
  dashed?: boolean;
}

export const AttackSurfaceDiagram: React.FC<AttackSurfaceDiagramProps> = ({ workspace }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [layerMode, setLayerMode] = useState<LayerMode>('full');
  const [severityFilter, setSeverityFilter] = useState<'All' | Severity>('All');
  const [zoom, setZoom] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { nodes, edges, width, height } = useMemo(() => {
    const colX = [36, 286, 560, 868];
    const colW = [196, 214, 240, 256];
    const nodeH = 58;
    const gapY = 14;
    const topY = 92;

    const visibleRisks = workspace.risks.filter(
      (r) => severityFilter === 'All' || r.severity === severityFilter,
    );

    const surfaceItems: Array<{
      id: string;
      serviceId: string;
      title: string;
      subtitle: string;
      tag: string;
      accent: string;
      details: Array<[string, string]>;
    }> = [];

    if (layerMode !== 'network') {
      for (const r of workspace.routes) {
        surfaceItems.push({
          id: `route:${r.id}`,
          serviceId: r.serviceId,
          title: `${r.method} ${r.path}`,
          subtitle: `HTTP ${r.status} · ${r.auth}`,
          tag: 'Route',
          accent: '#1D4ED8',
          details: [
            ['ID', r.id],
            ['Auth', r.auth],
            ['Content-Type', r.contentType],
            ['Evidence', r.evidenceCommandId || '—'],
            ['Notes', r.notes || '—'],
          ],
        });
      }
      for (const i of workspace.inputs) {
        const parentRoute = workspace.routes.find((r) => r.id === i.routeId);
        surfaceItems.push({
          id: `input:${i.id}`,
          serviceId: i.serviceId || parentRoute?.serviceId || workspace.services[0]?.id || '',
          title: `Input: ${i.name}`,
          subtitle: `${i.location} · ${i.inputType}`,
          tag: 'Input',
          accent: '#0F766E',
          details: [
            ['ID', i.id],
            ['Location', i.location],
            ['Type', i.inputType],
            ['Route', parentRoute ? `${parentRoute.method} ${parentRoute.path}` : '—'],
            ['Validation Hint', i.validationHint],
          ],
        });
      }
      for (const h of workspace.headers.filter((hdr) => hdr.posture !== 'Present')) {
        surfaceItems.push({
          id: `header:${h.id}`,
          serviceId: h.serviceId || workspace.services[0]?.id || '',
          title: h.name,
          subtitle: `${h.posture} · ${h.value.slice(0, 26)}${h.value.length > 26 ? '…' : ''}`,
          tag: 'Header',
          accent: '#B45309',
          details: [
            ['ID', h.id],
            ['Posture', h.posture],
            ['Value', h.value],
            ['Notes', h.notes || '—'],
          ],
        });
      }
    }

    const activeServices = workspace.services;
    const maxRows = Math.max(
      2,
      activeServices.length,
      layerMode === 'network' ? 0 : surfaceItems.length,
      visibleRisks.length,
    );

    const stackHeight = maxRows * (nodeH + gapY) - gapY;
    const diagramHeight = Math.max(500, topY + stackHeight + 56);
    const diagramWidth = 1160;

    const placeCol = (count: number, idx: number, customH = nodeH) => {
      const totalH = count * customH + Math.max(0, count - 1) * gapY;
      const startY = topY + Math.max(0, (stackHeight - totalH) / 2);
      return startY + idx * (customH + gapY);
    };

    const allNodes: DiagramNode[] = [];
    const allEdges: DiagramEdge[] = [];

    // Column 0: Analyst node & target host
    const hostY1 = placeCol(2, 0, 68);
    const hostY2 = placeCol(2, 1, 76);

    allNodes.push({
      id: 'node:analyst',
      col: 0,
      title: workspace.scope.analystNode || 'Analyst Node',
      subtitle: workspace.scope.analystName || 'Authorized workstation',
      tag: 'Source',
      accent: '#475569',
      bg: '#F8FAFC',
      x: colX[0],
      y: hostY1,
      w: colW[0],
      h: 68,
      kind: 'host',
      details: [
        ['Workstation IP', workspace.scope.analystNode || 'Not recorded'],
        ['Lab Boundary', workspace.scope.labCidr],
        ['Auth Ref', workspace.scope.authReference || '—'],
      ],
    });

    allNodes.push({
      id: 'node:target',
      col: 0,
      title: workspace.scope.targetHost || 'Target Host',
      subtitle: workspace.scope.targetLabel.slice(0, 32) || 'Isolated lab target',
      tag: 'Target Host',
      accent: '#0F172A',
      bg: '#FFFFFF',
      x: colX[0],
      y: hostY2,
      w: colW[0],
      h: 76,
      kind: 'host',
      details: [
        ['Target Address', workspace.scope.targetHost || 'Not set'],
        ['Label', workspace.scope.targetLabel || '—'],
        ['Environment', workspace.scope.environmentType || '—'],
        ['Boundary', workspace.scope.labCidr],
      ],
    });

    allEdges.push({
      id: 'e:analyst-target',
      from: 'node:analyst',
      to: 'node:target',
      color: '#64748B',
      dashed: true,
    });

    // Column 1: Services
    activeServices.forEach((s, idx) => {
      const nodeId = `service:${s.id}`;
      const stateColor =
        s.state === 'open' ? '#15803D' : s.state === 'filtered' ? '#B45309' : '#64748B';
      allNodes.push({
        id: nodeId,
        col: 1,
        title: `${s.port}/${s.protocol} · ${s.service}`,
        subtitle: `${s.product} ${s.version}`.trim(),
        tag: `${s.state} · ${s.exposure}`,
        accent: stateColor,
        bg: '#FFFFFF',
        x: colX[1],
        y: placeCol(activeServices.length, idx),
        w: colW[1],
        h: nodeH,
        kind: 'service',
        details: [
          ['Service ID', s.id],
          ['Port / State', `${s.port}/${s.protocol} (${s.state})`],
          ['Product & Version', `${s.product} ${s.version}`.trim()],
          ['Exposure', s.exposure],
          ['Banner', s.banner],
          ['Evidence', s.evidenceCommandId || '—'],
        ],
      });
      allEdges.push({
        id: `e:target-${nodeId}`,
        from: 'node:target',
        to: nodeId,
        color: s.state === 'open' ? '#475569' : '#94A3B8',
        dashed: s.state !== 'open',
      });
    });

    // Column 2: Web & Input Surface (routes, inputs, flagged headers)
    if (layerMode !== 'network') {
      surfaceItems.forEach((item, idx) => {
        allNodes.push({
          id: item.id,
          col: 2,
          title: item.title,
          subtitle: item.subtitle,
          tag: item.tag,
          accent: item.accent,
          bg: '#FFFFFF',
          x: colX[2],
          y: placeCol(surfaceItems.length, idx),
          w: colW[2],
          h: nodeH,
          kind: 'surface',
          details: item.details,
        });
        if (item.serviceId && activeServices.some((s) => s.id === item.serviceId)) {
          allEdges.push({
            id: `e:service:${item.serviceId}-${item.id}`,
            from: `service:${item.serviceId}`,
            to: item.id,
            color: '#94A3B8',
          });
        }
      });
    }

    // Column 3: Risk Hypotheses
    const nodeIdsPresent = new Set(allNodes.map((n) => n.id));
    visibleRisks.forEach((risk, idx) => {
      const style = getSeverityStyle(risk.severity);
      const riskNodeId = `risk:${risk.id}`;
      const riskX = layerMode === 'network' ? colX[2] + 40 : colX[3];
      const riskW = layerMode === 'network' ? 300 : colW[3];

      allNodes.push({
        id: riskNodeId,
        col: 3,
        title: `${risk.id} · ${risk.severity}`,
        subtitle: risk.title,
        tag: risk.category,
        accent: style.stroke,
        bg: style.tint,
        x: riskX,
        y: placeCol(visibleRisks.length, idx),
        w: riskW,
        h: nodeH,
        kind: 'risk',
        severity: risk.severity,
        details: [
          ['Risk ID', risk.id],
          ['Severity', risk.severity],
          ['Category', risk.category],
          ['Status', risk.status],
          ['Mapped From', risk.observationRefs.map((ref) => getObservationLabel(workspace, ref)).join(', ') || 'None'],
          ['Safe Verification', risk.safeCheck || '—'],
          ['Remediation', risk.remediation || '—'],
        ],
      });

      const linkedToSurface = new Set<string>();
      for (const ref of risk.observationRefs) {
        const refId = `${ref.kind}:${ref.id}`;
        if (nodeIdsPresent.has(refId)) {
          linkedToSurface.add(refId);
        }
      }

      if (linkedToSurface.size > 0) {
        linkedToSurface.forEach((fromId) => {
          allEdges.push({
            id: `e:${fromId}-${riskNodeId}`,
            from: fromId,
            to: riskNodeId,
            color: style.stroke,
          });
        });
      }
    });

    return { nodes: allNodes, edges: allEdges, width: diagramWidth, height: diagramHeight };
  }, [workspace, layerMode, severityFilter]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const highlighted = useMemo(() => {
    if (!selectedId) return null;
    const nodeSet = new Set<string>([selectedId]);
    const edgeSet = new Set<string>();

    // Walk upstream & downstream up to 3 hops
    for (let hop = 0; hop < 3; hop += 1) {
      for (const edge of edges) {
        if (nodeSet.has(edge.from) || nodeSet.has(edge.to)) {
          edgeSet.add(edge.id);
          nodeSet.add(edge.from);
          nodeSet.add(edge.to);
        }
      }
    }
    return { nodeSet, edgeSet };
  }, [selectedId, edges]);

  const selectedNode = selectedId ? nodeMap.get(selectedId) ?? null : null;

  const handleDownloadSvg = () => {
    if (!svgRef.current) return;
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const serialized = new XMLSerializer().serializeToString(clone);
    triggerDownload(
      `labscope-attack-surface-${workspace.scope.targetHost || 'lab'}.svg`,
      `<?xml version="1.0" encoding="UTF-8"?>\n${serialized}`,
      'image/svg+xml;charset=utf-8',
    );
  };

  const truncateText = (text: string, maxChars: number) =>
    text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text;

  const colHeaders =
    layerMode === 'network'
      ? [
          { x: 36, label: '01. Host & Source' },
          { x: 286, label: '02. Services & Ports' },
          { x: 600, label: '03. Risk Hypotheses' },
        ]
      : [
          { x: 36, label: '01. Host & Source' },
          { x: 286, label: '02. Services & Ports' },
          { x: 560, label: '03. Routes, Headers & Inputs' },
          { x: 868, label: '04. Risk Hypotheses' },
        ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#E2E8F0] pb-5">
        <div>
          <p className="text-xs font-medium text-[#64748B]">
            Deliverable 3 · Interactive Topology & Provenance Map
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A] mt-1">
            Attack-Surface Diagram
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Select any host, service, route, header, input, or risk hypothesis to highlight its
            connected path across the isolated lab boundary.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadSvg}
          className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Download SVG
        </button>
      </div>

      {/* Diagram Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#EAECEF] rounded-lg">
            {(
              [
                { id: 'full', label: 'Full Surface' },
                { id: 'network', label: 'Network Only' },
                { id: 'web', label: 'Web & Inputs' },
              ] as Array<{ id: LayerMode; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setLayerMode(m.id);
                  setSelectedId(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  layerMode === m.id
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter diagram by risk severity"
            value={severityFilter}
            onChange={(e) => {
              setSeverityFilter(e.target.value as 'All' | Severity);
              setSelectedId(null);
            }}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] rounded-lg text-[#334155]"
          >
            <option value="All">All severities</option>
            <option value="High">High only</option>
            <option value="Medium">Medium only</option>
            <option value="Low">Low only</option>
            <option value="Info">Info only</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          {selectedId && (
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="px-2.5 py-1.5 text-xs font-medium text-[#1D4ED8] hover:bg-[#EFF6FF] rounded-lg transition-colors"
            >
              Clear selection
            </button>
          )}
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(2))))}
            className="p-1.5 bg-white border border-[#CBD5E1] rounded-md text-[#334155] hover:bg-[#F8FAFC]"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="w-12 text-center text-xs font-mono tabular-nums text-[#475569]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
            className="p-1.5 bg-white border border-[#CBD5E1] rounded-md text-[#334155] hover:bg-[#F8FAFC]"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="p-1.5 bg-white border border-[#CBD5E1] rounded-md text-[#334155] hover:bg-[#F8FAFC]"
            aria-label="Reset zoom"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Canvas + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div
          className={`${
            selectedNode ? 'xl:col-span-9' : 'xl:col-span-12'
          } bg-white border border-[#E2E8F0] rounded-lg overflow-auto table-scroll`}
        >
          {workspace.services.length === 0 && workspace.risks.length === 0 ? (
            <div className="p-14 text-center">
              <p className="text-sm font-medium text-[#0F172A]">No attack-surface nodes yet</p>
              <p className="text-xs text-[#64748B] mt-1">
                Add services, routes, headers, inputs, and risk hypotheses to generate the diagram.
              </p>
            </div>
          ) : (
            <div
              style={{
                width: `${width * zoom}px`,
                minWidth: '100%',
              }}
              className="p-2"
            >
              <svg
                ref={svgRef}
                viewBox={`0 0 ${width} ${height}`}
                width="100%"
                role="img"
                aria-label="Isolated lab attack-surface diagram"
                className="block select-none"
                style={{ fontFamily: 'Public Sans, system-ui, sans-serif' }}
              >
                <defs>
                  <pattern id="lab-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                    <path
                      d="M 24 0 L 0 0 0 24"
                      fill="none"
                      stroke="#F1F5F9"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>

                {/* Crisp Background */}
                <rect x="0" y="0" width={width} height={height} fill="#FFFFFF" />
                <rect x="0" y="0" width={width} height={height} fill="url(#lab-grid)" />

                {/* Isolated Lab Boundary Box */}
                <rect
                  x="16"
                  y="16"
                  width={width - 32}
                  height={height - 32}
                  rx="10"
                  fill="none"
                  stroke="#CBD5E1"
                  strokeWidth="1.25"
                  strokeDasharray="6 5"
                />
                <text
                  x="36"
                  y="39"
                  fontSize="11"
                  fontWeight="600"
                  fill="#475569"
                  style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                >
                  Isolated Lab Boundary · {workspace.scope.labCidr || 'RFC 1918'} · Target:{' '}
                  {workspace.scope.targetHost || 'Unset'}
                </text>

                {/* Column Headers */}
                {colHeaders.map((ch) => (
                  <text
                    key={ch.label}
                    x={ch.x}
                    y="72"
                    fontSize="11"
                    fontWeight="600"
                    fill="#64748B"
                  >
                    {ch.label}
                  </text>
                ))}

                {/* Edges */}
                {edges.map((edge) => {
                  const fromNode = nodeMap.get(edge.from);
                  const toNode = nodeMap.get(edge.to);
                  if (!fromNode || !toNode) return null;

                  const isActive = !highlighted || highlighted.edgeSet.has(edge.id);
                  const x1 =
                    edge.from === 'node:analyst'
                      ? fromNode.x + fromNode.w / 2
                      : fromNode.x + fromNode.w;
                  const y1 =
                    edge.from === 'node:analyst'
                      ? fromNode.y + fromNode.h
                      : fromNode.y + fromNode.h / 2;
                  const x2 = edge.from === 'node:analyst' ? toNode.x + toNode.w / 2 : toNode.x;
                  const y2 = edge.from === 'node:analyst' ? toNode.y : toNode.y + toNode.h / 2;

                  let d: string;
                  if (edge.from === 'node:analyst') {
                    d = `M ${x1} ${y1} L ${x2} ${y2}`;
                  } else {
                    const dx = Math.max(36, (x2 - x1) * 0.48);
                    d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
                  }

                  return (
                    <path
                      key={edge.id}
                      d={d}
                      fill="none"
                      stroke={highlighted && highlighted.edgeSet.has(edge.id) ? '#1D4ED8' : edge.color}
                      strokeWidth={highlighted && highlighted.edgeSet.has(edge.id) ? 2 : 1.25}
                      strokeDasharray={edge.dashed ? '4 4' : undefined}
                      opacity={isActive ? (highlighted ? 0.95 : 0.52) : 0.12}
                    />
                  );
                })}

                {/* Nodes */}
                {nodes.map((node) => {
                  const isActive = !highlighted || highlighted.nodeSet.has(node.id);
                  const isSelected = selectedId === node.id;
                  return (
                    <g
                      key={node.id}
                      onClick={() => setSelectedId(isSelected ? null : node.id)}
                      style={{ cursor: 'pointer', opacity: isActive ? 1 : 0.25 }}
                    >
                      <rect
                        x={node.x}
                        y={node.y}
                        width={node.w}
                        height={node.h}
                        rx="6"
                        fill={node.bg}
                        stroke={isSelected ? '#1D4ED8' : '#CBD5E1'}
                        strokeWidth={isSelected ? 2 : 1}
                      />
                      <text
                        x={node.x + 12}
                        y={node.y + 18}
                        fontSize="10"
                        fontWeight="600"
                        fill={node.accent}
                      >
                        {truncateText(node.tag, 28)}
                      </text>
                      <text
                        x={node.x + 12}
                        y={node.y + 34}
                        fontSize="12"
                        fontWeight="600"
                        fill="#0F172A"
                        style={{
                          fontFamily:
                            node.kind === 'service' || node.kind === 'host'
                              ? 'IBM Plex Mono, monospace'
                              : 'Public Sans, system-ui, sans-serif',
                        }}
                      >
                        {truncateText(node.title, node.w > 230 ? 31 : 25)}
                      </text>
                      <text
                        x={node.x + 12}
                        y={node.y + 49}
                        fontSize="10.5"
                        fill="#475569"
                      >
                        {truncateText(node.subtitle, node.w > 230 ? 36 : 29)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          {/* Subtle Legend Footer */}
          <div className="px-5 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#475569]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#15803D]" /> Open Service
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#1D4ED8]" /> HTTP Route
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#0F766E]" /> Visible Input
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#B45309]" /> Flagged Header / Medium Risk
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#B91C1C]" /> High Risk Hypothesis
            </span>
          </div>
        </div>

        {/* Selected Node Details */}
        {selectedNode && (
          <aside className="xl:col-span-3 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[#E2E8F0]">
              <p className="text-xs font-medium" style={{ color: selectedNode.accent }}>
                {selectedNode.tag}
              </p>
              <h2 className="text-sm font-semibold text-[#0F172A] mt-0.5 break-words">
                {selectedNode.title}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5 break-words">{selectedNode.subtitle}</p>
            </div>
            <dl className="p-4 space-y-3 text-xs">
              {selectedNode.details.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[#64748B]">{label}</dt>
                  <dd className="mt-0.5 font-medium text-[#0F172A] break-words">{value}</dd>
                </div>
              ))}
            </dl>
          </aside>
        )}
      </div>
    </div>
  );
};
