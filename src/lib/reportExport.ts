import { LabWorkspace } from '../types/recon';
import { getObservationLabel } from './format';
import { validateScope } from './scopeValidator';

export function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function mdCell(value: string | number): string {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function csvCell(value: string | number): string {
  const str = String(value ?? '').replace(/"/g, '""');
  return `"${str}"`;
}

export function generateMarkdownReport(workspace: LabWorkspace): string {
  const validation = validateScope(workspace.scope.targetHost, workspace.scope.labCidr);
  const lines: string[] = [];

  lines.push(`# Local Reconnaissance and Attack Surface Report`);
  lines.push('');
  lines.push(`- **Target:** \`${workspace.scope.targetHost || 'Not set'}\` (${workspace.scope.targetLabel || 'Unnamed lab target'})`);
  lines.push(`- **Lab Boundary:** \`${workspace.scope.labCidr}\` (${validation.cidrRangeLabel})`);
  lines.push(`- **Scope Status:** ${validation.isApproved ? 'Verified Isolated Lab' : 'Unverified / Out of Scope'} — ${validation.classification}`);
  lines.push(`- **Analyst Node:** \`${workspace.scope.analystNode || 'Not recorded'}\``);
  lines.push(`- **Analyst / Team:** ${workspace.scope.analystName || 'Not recorded'}`);
  lines.push(`- **Authorization Ref:** ${workspace.scope.authReference || 'Not recorded'}`);
  lines.push(`- **Environment:** ${workspace.scope.environmentType || 'Not recorded'}`);
  lines.push(`- **Recorded At:** ${workspace.scope.recordedAt || 'Not recorded'}`);
  lines.push('');
  if (workspace.scope.notes) {
    lines.push(`> ${workspace.scope.notes}`);
    lines.push('');
  }

  lines.push(`## 1. Isolation Confirmation Checklist`);
  lines.push(`- [${workspace.scope.checklist.writtenAuth ? 'x' : ' '}] Written authorization verified`);
  lines.push(`- [${workspace.scope.checklist.isolatedVlan ? 'x' : ' '}] Target hosted inside isolated VLAN / host-only network`);
  lines.push(`- [${workspace.scope.checklist.egressBlocked ? 'x' : ' '}] Public target egress blocked / excluded`);
  lines.push(`- [${workspace.scope.checklist.redactionEnabled ? 'x' : ' '}] Command log redaction applied prior to export`);
  lines.push('');

  lines.push(`## 2. Sanitized Command Log`);
  if (workspace.commands.length === 0) {
    lines.push(`_No command logs recorded._`);
  } else {
    for (const cmd of workspace.commands) {
      lines.push(`### ${cmd.id} · ${cmd.phase} · ${cmd.tool}`);
      lines.push(`- **Timestamp:** \`${cmd.timestamp}\``);
      lines.push(`- **Command:** \`${cmd.command}\``);
      const redSummary = cmd.redactions.length
        ? cmd.redactions.map((r) => `${r.category} (${r.count})`).join(', ')
        : 'None detected';
      lines.push(`- **Redactions Applied:** ${redSummary}`);
      if (cmd.operatorNote) lines.push(`- **Note:** ${cmd.operatorNote}`);
      lines.push('');
      lines.push('```text');
      lines.push(cmd.sanitizedOutput);
      lines.push('```');
      lines.push('');
    }
  }

  lines.push(`## 3. Service Inventory`);
  lines.push(`| ID | Port | State | Service | Product & Version | Exposure | Evidence |`);
  lines.push(`| --- | --- | --- | --- | --- | --- | --- |`);
  for (const s of workspace.services) {
    lines.push(
      `| ${s.id} | ${s.port}/${s.protocol} | ${s.state} | ${mdCell(s.service)} | ${mdCell(`${s.product} ${s.version}`.trim())} | ${mdCell(s.exposure)} | ${s.evidenceCommandId} |`,
    );
  }
  lines.push('');

  lines.push(`## 4. Enumerated Routes`);
  lines.push(`| ID | Method | Path | Status | Auth | Content-Type | Evidence |`);
  lines.push(`| --- | --- | --- | --- | --- | --- | --- |`);
  for (const r of workspace.routes) {
    lines.push(
      `| ${r.id} | ${r.method} | \`${mdCell(r.path)}\` | ${r.status} | ${r.auth} | ${mdCell(r.contentType)} | ${r.evidenceCommandId} |`,
    );
  }
  lines.push('');

  lines.push(`## 5. Response Headers`);
  lines.push(`| ID | Header | Value (Sanitized) | Posture | Notes |`);
  lines.push(`| --- | --- | --- | --- | --- |`);
  for (const h of workspace.headers) {
    lines.push(
      `| ${h.id} | \`${mdCell(h.name)}\` | \`${mdCell(h.value)}\` | ${h.posture} | ${mdCell(h.notes)} |`,
    );
  }
  lines.push('');

  lines.push(`## 6. Visible Inputs`);
  lines.push(`| ID | Parameter | Location | Type | Validation Observation | Evidence |`);
  lines.push(`| --- | --- | --- | --- | --- | --- |`);
  for (const i of workspace.inputs) {
    lines.push(
      `| ${i.id} | \`${mdCell(i.name)}\` | ${i.location} | ${mdCell(i.inputType)} | ${mdCell(i.validationHint)} | ${i.evidenceCommandId} |`,
    );
  }
  lines.push('');

  lines.push(`## 7. Risk Hypothesis Matrix`);
  lines.push(`| ID | Severity | Category | Hypothesis | Linked Observations | Safe Verification | Remediation Direction |`);
  lines.push(`| --- | --- | --- | --- | --- | --- | --- |`);
  for (const r of workspace.risks) {
    const linked = r.observationRefs.map((ref) => getObservationLabel(workspace, ref)).join('; ');
    lines.push(
      `| ${r.id} | ${r.severity} | ${r.category} | ${mdCell(r.title)} | ${mdCell(linked)} | ${mdCell(r.safeCheck)} | ${mdCell(r.remediation)} |`,
    );
  }
  lines.push('');

  return lines.join('\n');
}

export function generateSanitizedTextLog(workspace: LabWorkspace): string {
  const header = [
    `LabScope Sanitized Reconnaissance Log`,
    `Target: ${workspace.scope.targetHost} (${workspace.scope.labCidr})`,
    `Authorization: ${workspace.scope.authReference}`,
    `Recorded: ${workspace.scope.recordedAt}`,
    '='.repeat(72),
    '',
  ];
  const entries = workspace.commands.flatMap((c) => [
    `[${c.id}] ${c.timestamp} | Phase: ${c.phase} | Tool: ${c.tool}`,
    `$ ${c.command}`,
    c.sanitizedOutput,
    c.operatorNote ? `Note: ${c.operatorNote}` : '',
    '-'.repeat(72),
    '',
  ]);
  return [...header, ...entries].join('\n');
}

export function generateInventoryCsv(workspace: LabWorkspace): string {
  const header = ['Kind', 'ID', 'Summary', 'Detail', 'Posture/State', 'Evidence', 'Notes'];
  const rows: string[][] = [header];
  for (const s of workspace.services) {
    rows.push(['Service', s.id, `${s.port}/${s.protocol} ${s.service}`, `${s.product} ${s.version}`.trim(), s.state, s.evidenceCommandId, s.notes]);
  }
  for (const r of workspace.routes) {
    rows.push(['Route', r.id, `${r.method} ${r.path}`, r.contentType, `${r.status} / ${r.auth}`, r.evidenceCommandId, r.notes]);
  }
  for (const h of workspace.headers) {
    rows.push(['Header', h.id, h.name, h.value, h.posture, h.evidenceCommandId, h.notes]);
  }
  for (const i of workspace.inputs) {
    rows.push(['Input', i.id, `${i.name} (${i.location})`, i.inputType, i.validationHint, i.evidenceCommandId, i.notes]);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}

export function generateRiskCsv(workspace: LabWorkspace): string {
  const rows: string[][] = [
    ['ID', 'Severity', 'Category', 'Status', 'Hypothesis', 'Linked Observations', 'Rationale', 'Safe Verification', 'Remediation'],
  ];
  for (const r of workspace.risks) {
    const linked = r.observationRefs.map((ref) => getObservationLabel(workspace, ref)).join('; ');
    rows.push([r.id, r.severity, r.category, r.status, r.title, linked, r.rationale, r.safeCheck, r.remediation]);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}
