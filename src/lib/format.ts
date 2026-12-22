import { LabWorkspace, ObservationRef, Severity } from '../types/recon';

export function getObservationLabel(workspace: LabWorkspace, ref: ObservationRef): string {
  switch (ref.kind) {
    case 'service': {
      const svc = workspace.services.find((s) => s.id === ref.id);
      return svc ? `Port ${svc.port}/${svc.protocol} (${svc.product || svc.service})` : ref.id;
    }
    case 'route': {
      const rt = workspace.routes.find((r) => r.id === ref.id);
      return rt ? `${rt.method} ${rt.path}` : ref.id;
    }
    case 'header': {
      const hdr = workspace.headers.find((h) => h.id === ref.id);
      return hdr ? `Header: ${hdr.name}` : ref.id;
    }
    case 'input': {
      const inp = workspace.inputs.find((i) => i.id === ref.id);
      return inp ? `Input: ${inp.name} (${inp.location})` : ref.id;
    }
  }
}

export function getSeverityStyle(severity: Severity): {
  text: string;
  stroke: string;
  tint: string;
  dot: string;
} {
  switch (severity) {
    case 'High':
      return {
        text: 'text-[#B91C1C]',
        stroke: '#B91C1C',
        tint: '#FEF2F2',
        dot: '#B91C1C',
      };
    case 'Medium':
      return {
        text: 'text-[#B45309]',
        stroke: '#B45309',
        tint: '#FFFBEB',
        dot: '#B45309',
      };
    case 'Low':
      return {
        text: 'text-[#15803D]',
        stroke: '#15803D',
        tint: '#F0FDF4',
        dot: '#15803D',
      };
    case 'Info':
      return {
        text: 'text-[#475569]',
        stroke: '#64748B',
        tint: '#F1F5F9',
        dot: '#64748B',
      };
  }
}

export function getUnmappedObservations(workspace: LabWorkspace): ObservationRef[] {
  const mapped = new Set<string>();
  for (const risk of workspace.risks) {
    for (const ref of risk.observationRefs) {
      mapped.add(`${ref.kind}:${ref.id}`);
    }
  }
  const unmapped: ObservationRef[] = [];
  for (const s of workspace.services) {
    if (!mapped.has(`service:${s.id}`)) unmapped.push({ kind: 'service', id: s.id });
  }
  for (const r of workspace.routes) {
    if (!mapped.has(`route:${r.id}`)) unmapped.push({ kind: 'route', id: r.id });
  }
  for (const h of workspace.headers) {
    if (h.posture !== 'Present' && !mapped.has(`header:${h.id}`)) {
      unmapped.push({ kind: 'header', id: h.id });
    }
  }
  for (const i of workspace.inputs) {
    if (!mapped.has(`input:${i.id}`)) unmapped.push({ kind: 'input', id: i.id });
  }
  return unmapped;
}

export function nextId(prefix: string, existingIds: string[]): string {
  let max = 0;
  for (const id of existingIds) {
    const match = id.match(/(\d+)$/);
    if (match) {
      max = Math.max(max, Number(match[1]));
    }
  }
  return `${prefix}-${String(max + 1).padStart(2, '0')}`;
}
