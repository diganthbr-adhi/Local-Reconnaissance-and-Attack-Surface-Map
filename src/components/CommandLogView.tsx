import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { CommandLogEntry, LabWorkspace, ReconPhase } from '../types/recon';
import { nextId } from '../lib/format';
import { generateSanitizedTextLog, triggerDownload } from '../lib/reportExport';
import {
  parseHttpHeaders,
  parseNmapServices,
  sanitizeCommandLine,
  sanitizeOutput,
} from '../lib/sanitizer';
import { validateScope } from '../lib/scopeValidator';

interface CommandLogViewProps {
  workspace: LabWorkspace;
  onAddCommand: (entry: CommandLogEntry) => void;
  onDeleteCommand: (id: string) => void;
  onImportParsedServices: (
    commandId: string,
    parsed: ReturnType<typeof parseNmapServices>,
  ) => void;
  onImportParsedHeaders: (
    commandId: string,
    parsed: ReturnType<typeof parseHttpHeaders>,
  ) => void;
}

const PHASES: Array<'All' | ReconPhase> = ['All', 'Scope', 'Network', 'HTTP', 'Routes', 'Inputs'];

export const CommandLogView: React.FC<CommandLogViewProps> = ({
  workspace,
  onAddCommand,
  onDeleteCommand,
  onImportParsedServices,
  onImportParsedHeaders,
}) => {
  const [phaseFilter, setPhaseFilter] = useState<'All' | ReconPhase>('All');
  const [search, setSearch] = useState('');
  const [showRaw, setShowRaw] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Add command form state
  const [phase, setPhase] = useState<ReconPhase>('Network');
  const [tool, setTool] = useState('nmap');
  const [command, setCommand] = useState('');
  const [rawOutput, setRawOutput] = useState('');
  const [operatorNote, setOperatorNote] = useState('');
  const [autoParse, setAutoParse] = useState(true);

  const scopeValidation = validateScope(workspace.scope.targetHost, workspace.scope.labCidr);

  const preview = useMemo(() => sanitizeOutput(rawOutput), [rawOutput]);
  const detectedServices = useMemo(() => parseNmapServices(rawOutput), [rawOutput]);
  const detectedHeaders = useMemo(
    () => (phase === 'HTTP' || /HTTP\/\d/i.test(rawOutput) ? parseHttpHeaders(rawOutput) : []),
    [phase, rawOutput],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspace.commands.filter((c) => {
      if (phaseFilter !== 'All' && c.phase !== phaseFilter) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.command.toLowerCase().includes(q) ||
        c.tool.toLowerCase().includes(q) ||
        c.sanitizedOutput.toLowerCase().includes(q) ||
        c.operatorNote.toLowerCase().includes(q)
      );
    });
  }, [workspace.commands, phaseFilter, search]);

  const totalRedactions = useMemo(
    () =>
      workspace.commands.reduce(
        (sum, cmd) => sum + cmd.redactions.reduce((acc, r) => acc + r.count, 0),
        0,
      ),
    [workspace.commands],
  );

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // Clipboard API unavailable in restricted iframe contexts
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!command.trim() || !rawOutput.trim()) return;
    const id = nextId('CMD', workspace.commands.map((c) => c.id));
    const cleanedCmd = sanitizeCommandLine(command.trim());
    const entry: CommandLogEntry = {
      id,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
      phase,
      tool: tool.trim() || 'manual',
      command: cleanedCmd,
      rawOutput,
      sanitizedOutput: preview.sanitized,
      redactions: preview.redactions,
      operatorNote: operatorNote.trim(),
      targetVerified: scopeValidation.isApproved,
    };
    onAddCommand(entry);

    if (autoParse) {
      if (detectedServices.length > 0) {
        onImportParsedServices(id, detectedServices);
      }
      if (detectedHeaders.length > 0) {
        onImportParsedHeaders(id, detectedHeaders);
      }
    }

    setCommand('');
    setRawOutput('');
    setOperatorNote('');
    setIsModalOpen(false);
  };

  const loadSamplePaste = (kind: 'nmap' | 'http') => {
    if (kind === 'nmap') {
      setPhase('Network');
      setTool('nmap');
      setCommand(`nmap -sT -sV ${workspace.scope.targetHost || '10.10.24.18'}`);
      setRawOutput(
        `Nmap scan report for target.lab (${workspace.scope.targetHost || '10.10.24.18'})\nPORT     STATE SERVICE VERSION\n21/tcp   open  ftp     vsftpd 3.0.5\n8443/tcp open  https   nginx 1.24.0\nMAC Address: 08:00:27:AA:BB:CC\nNote: accidental public callback 8.8.8.8 masked automatically.`,
      );
      setOperatorNote('Pasted secondary service check from isolated lab VM.');
    } else {
      setPhase('HTTP');
      setTool('curl');
      setCommand(`curl -sI http://${workspace.scope.targetHost || '10.10.24.18'}:8080/status`);
      setRawOutput(
        `HTTP/1.1 200 OK\nServer: nginx/1.24.0\nX-Powered-By: Express\nAuthorization: Bearer eyJhbGciOiJIUzI1NiJ9.demo.payload\nSet-Cookie: session_id=abc123demo987; Path=/\nContent-Type: application/json`,
      );
      setOperatorNote('Captured headers from direct backend listener.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#E2E8F0] pb-5">
        <div>
          <p className="text-xs font-medium text-[#64748B]">
            Deliverable 1 · {workspace.commands.length} entries · {totalRedactions} values sanitized
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A] mt-1">
            Sanitized Command Log
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Record commands executed inside the lab. Tokens, cookies, passwords, emails, MACs,
            local user paths, and unexpected public IPs are automatically redacted.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `labscope-sanitized-log-${workspace.scope.targetHost || 'lab'}.txt`,
                generateSanitizedTextLog(workspace),
                'text/plain;charset=utf-8',
              )
            }
            className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg hover:bg-[#F8FAFC] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download .txt
          </button>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add & Sanitize Log
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#EAECEF] rounded-lg overflow-x-auto max-w-full">
          {PHASES.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPhaseFilter(p)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                phaseFilter === p
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search commands or output"
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowRaw((prev) => !prev)}
            className={`px-3 py-1.5 text-xs font-medium border rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              showRaw
                ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]'
                : 'bg-white border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]'
            }`}
          >
            {showRaw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {showRaw ? 'Showing Original' : 'Sanitized View'}
          </button>
        </div>
      </div>

      {/* Warning when viewing unredacted raw output */}
      {showRaw && (
        <div className="px-4 py-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-xs text-[#78350F]">
          Viewing original unredacted evidence for local comparison only. Exports and copied logs
          always remain sanitized.
        </div>
      )}

      {/* Command Entries */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-12 text-center">
          <p className="text-sm font-medium text-[#0F172A]">No matching command logs</p>
          <p className="text-xs text-[#64748B] mt-1">
            {workspace.commands.length === 0
              ? 'Paste output from your isolated lab VM (nmap, curl, or route checks) to sanitize and archive it.'
              : 'Adjust your search query or phase filter.'}
          </p>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="mt-4 px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors"
          >
            Log First Command
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((entry) => {
            const entryRedactions = entry.redactions.reduce((sum, r) => sum + r.count, 0);
            const displayOutput = showRaw ? entry.rawOutput : entry.sanitizedOutput;
            return (
              <article
                key={entry.id}
                className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden"
              >
                <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#0F172A]">{entry.id}</span>
                    <span className="text-[#CBD5E1]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-medium text-[#334155]">{entry.phase}</span>
                    <span className="text-[#CBD5E1]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-[#64748B]">{entry.tool}</span>
                    <span className="text-[#CBD5E1]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono tabular-nums text-[#64748B]">
                      {entry.timestamp}
                    </span>
                    {entry.targetVerified && (
                      <>
                        <span className="text-[#CBD5E1]" aria-hidden="true">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#15803D] font-medium">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          In scope
                        </span>
                      </>
                    )}
                    {entryRedactions > 0 && (
                      <>
                        <span className="text-[#CBD5E1]" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[#B45309] font-medium">
                          {entryRedactions} redacted (
                          {entry.redactions.map((r) => `${r.category}: ${r.count}`).join(', ')})
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(`$ ${entry.command}\n${entry.sanitizedOutput}`, entry.id)
                      }
                      className="px-2.5 py-1 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded inline-flex items-center gap-1 transition-colors"
                      title="Copy sanitized output"
                    >
                      {copiedId === entry.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#15803D]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCommand(entry.id)}
                      className="p-1.5 text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded transition-colors"
                      aria-label={`Delete ${entry.id}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="px-5 py-3 bg-[#0F172A] text-[#F1F5F9] font-mono text-xs overflow-x-auto table-scroll">
                  <div className="text-[#93C5FD] select-all">$ {entry.command}</div>
                  <pre className="mt-2.5 leading-relaxed whitespace-pre-wrap break-words text-[#E2E8F0]">
                    {displayOutput}
                  </pre>
                </div>

                {entry.operatorNote && (
                  <div className="px-5 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] text-xs text-[#475569]">
                    <span className="font-medium text-[#334155]">Observation: </span>
                    {entry.operatorNote}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Add & Sanitize Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add and sanitize command log"
        >
          <div className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Paste & Sanitize Command Output
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Automatically redacts secrets, cookies, emails, MAC addresses, paths, and public
                  IPs before saving.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                <span className="text-xs text-[#64748B]">Try sample paste:</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadSamplePaste('nmap')}
                    className="px-2.5 py-1 text-xs font-medium text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded transition-colors"
                  >
                    Load nmap snippet
                  </button>
                  <button
                    type="button"
                    onClick={() => loadSamplePaste('http')}
                    className="px-2.5 py-1 text-xs font-medium text-[#334155] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded transition-colors"
                  >
                    Load HTTP headers
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-[#334155]">Phase</span>
                  <select
                    value={phase}
                    onChange={(e) => setPhase(e.target.value as ReconPhase)}
                    className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                  >
                    {PHASES.filter((p) => p !== 'All').map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[#334155]">Tool</span>
                  <input
                    type="text"
                    value={tool}
                    onChange={(e) => setTool(e.target.value)}
                    placeholder="nmap, curl, ss..."
                    className="mt-1 w-full px-3 py-2 text-sm font-mono bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[#334155]">Active Target</span>
                  <div className="mt-1 px-3 py-2 text-sm font-mono bg-[#F8FAFC] border border-[#E2E8F0] rounded-md text-[#475569] truncate">
                    {workspace.scope.targetHost || 'Not set'}
                  </div>
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-[#334155]">Command Executed</span>
                <input
                  type="text"
                  required
                  value={command}
                  onChange={(e) => setCommand(e.target.value)}
                  placeholder="nmap -sT -sV 10.10.24.18"
                  className="mt-1 w-full px-3 py-2 text-sm font-mono bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-[#334155]">Raw Output</span>
                  <textarea
                    required
                    rows={7}
                    value={rawOutput}
                    onChange={(e) => setRawOutput(e.target.value)}
                    placeholder="Paste terminal output from your isolated lab target..."
                    className="mt-1 w-full px-3 py-2 text-xs font-mono bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                  />
                </label>

                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#334155]">Sanitized Preview</span>
                    <span className="text-xs text-[#64748B] font-mono tabular-nums">
                      {preview.totalRedactions} masked
                    </span>
                  </div>
                  <pre className="mt-1 h-[156px] overflow-auto px-3 py-2 text-xs font-mono bg-[#0F172A] text-[#E2E8F0] rounded-md whitespace-pre-wrap break-words">
                    {preview.sanitized || 'Sanitized output preview will appear here.'}
                  </pre>
                </div>
              </div>

              {(detectedServices.length > 0 || detectedHeaders.length > 0) && (
                <label className="flex items-start gap-2.5 p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-md text-xs text-[#14532D] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoParse}
                    onChange={(e) => setAutoParse(e.target.checked)}
                    className="mt-0.5 accent-[#15803D]"
                  />
                  <span>
                    Automatically add parsed findings to Service Inventory (
                    {[
                      detectedServices.length > 0 ? `${detectedServices.length} service(s)` : '',
                      detectedHeaders.length > 0 ? `${detectedHeaders.length} header(s)` : '',
                    ]
                      .filter(Boolean)
                      .join(', ')}
                    ).
                  </span>
                </label>
              )}

              <label className="block">
                <span className="text-xs font-medium text-[#334155]">Operator Observation Note</span>
                <input
                  type="text"
                  value={operatorNote}
                  onChange={(e) => setOperatorNote(e.target.value)}
                  placeholder="Summarize what changed or what requires follow-up review."
                  className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                />
              </label>

              <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-[#334155] bg-white border border-[#CBD5E1] rounded-lg hover:bg-[#F8FAFC] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors"
                >
                  Save Sanitized Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
