import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Printer,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { LabWorkspace } from '../types/recon';
import {
  generateInventoryCsv,
  generateMarkdownReport,
  generateRiskCsv,
  generateSanitizedTextLog,
  triggerDownload,
} from '../lib/reportExport';

interface ExportModalProps {
  workspace: LabWorkspace;
  onClose: () => void;
  onImportWorkspace: (ws: LabWorkspace) => void;
  onLoadSample: () => void;
  onResetEmpty: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  workspace,
  onClose,
  onImportWorkspace,
  onLoadSample,
  onResetEmpty,
}) => {
  const [copied, setCopied] = useState(false);
  const [importError, setImportError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const markdown = useMemo(() => generateMarkdownReport(workspace), [workspace]);
  const slug = workspace.scope.targetHost || 'lab';

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked in iframe
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as LabWorkspace;
        if (!parsed.scope || !Array.isArray(parsed.commands) || !Array.isArray(parsed.services)) {
          setImportError('Invalid LabScope archive structure.');
          return;
        }
        onImportWorkspace({ ...parsed, isSampleData: false });
        onClose();
      } catch {
        setImportError('Could not parse JSON file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Export deliverable report"
    >
      <div className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Export Lab Reconnaissance Deliverables
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              All exports use sanitized command outputs only. Data stays local to your browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded"
            aria-label="Close export dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {/* Download Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  `labscope-report-${slug}.md`,
                  markdown,
                  'text/markdown;charset=utf-8',
                )
              }
              className="p-3.5 text-left bg-white border border-[#CBD5E1] rounded-lg hover:border-[#1D4ED8] hover:bg-[#EFF6FF]/40 transition-colors"
            >
              <FileText className="w-4 h-4 text-[#1D4ED8]" />
              <p className="mt-2 text-sm font-semibold text-[#0F172A]">Markdown Report</p>
              <p className="mt-0.5 text-xs text-[#64748B]">Complete submission (.md)</p>
            </button>

            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  `labscope-sanitized-log-${slug}.txt`,
                  generateSanitizedTextLog(workspace),
                  'text/plain;charset=utf-8',
                )
              }
              className="p-3.5 text-left bg-white border border-[#CBD5E1] rounded-lg hover:border-[#1D4ED8] hover:bg-[#EFF6FF]/40 transition-colors"
            >
              <Download className="w-4 h-4 text-[#1D4ED8]" />
              <p className="mt-2 text-sm font-semibold text-[#0F172A]">Sanitized Log</p>
              <p className="mt-0.5 text-xs text-[#64748B]">Redacted commands (.txt)</p>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerDownload(
                  `labscope-inventory-${slug}.csv`,
                  generateInventoryCsv(workspace),
                  'text/csv;charset=utf-8',
                );
                triggerDownload(
                  `labscope-risks-${slug}.csv`,
                  generateRiskCsv(workspace),
                  'text/csv;charset=utf-8',
                );
              }}
              className="p-3.5 text-left bg-white border border-[#CBD5E1] rounded-lg hover:border-[#1D4ED8] hover:bg-[#EFF6FF]/40 transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#1D4ED8]" />
              <p className="mt-2 text-sm font-semibold text-[#0F172A]">CSV Tables</p>
              <p className="mt-0.5 text-xs text-[#64748B]">Inventory + Risks (.csv)</p>
            </button>

            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  `labscope-workspace-${slug}.json`,
                  JSON.stringify(workspace, null, 2),
                  'application/json;charset=utf-8',
                )
              }
              className="p-3.5 text-left bg-white border border-[#CBD5E1] rounded-lg hover:border-[#1D4ED8] hover:bg-[#EFF6FF]/40 transition-colors"
            >
              <FileCode2 className="w-4 h-4 text-[#1D4ED8]" />
              <p className="mt-2 text-sm font-semibold text-[#0F172A]">JSON Archive</p>
              <p className="mt-0.5 text-xs text-[#64748B]">Backup / re-import (.json)</p>
            </button>
          </div>

          {/* Markdown Preview */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-[#0F172A]">Deliverable Report Preview</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-2.5 py-1 text-xs font-medium text-[#334155] border border-[#CBD5E1] rounded hover:bg-[#F8FAFC] inline-flex items-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / PDF
                </button>
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="px-2.5 py-1 text-xs font-medium text-[#334155] border border-[#CBD5E1] rounded hover:bg-[#F8FAFC] inline-flex items-center gap-1"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#15803D]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Markdown
                    </>
                  )}
                </button>
              </div>
            </div>
            <pre className="h-64 overflow-auto p-4 bg-[#0F172A] text-[#E2E8F0] rounded-lg font-mono text-xs leading-relaxed whitespace-pre-wrap break-words table-scroll">
              {markdown}
            </pre>
          </div>

          {/* Workspace Management */}
          <div className="pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                onChange={handleFileImport}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="px-3 py-1.5 text-xs font-medium text-[#334155] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#F8FAFC] inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  onLoadSample();
                  onClose();
                }}
                className="px-3 py-1.5 text-xs font-medium text-[#334155] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#F8FAFC] inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reload Reference Lab
              </button>
              {importError && <span className="text-xs text-[#B91C1C]">{importError}</span>}
            </div>

            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="px-3 py-1.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Start Blank Workbook
              </button>
            ) : (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#7F1D1D] font-medium">Clear all local records?</span>
                <button
                  type="button"
                  onClick={() => {
                    onResetEmpty();
                    setConfirmClear(false);
                    onClose();
                  }}
                  className="px-2.5 py-1 font-medium text-white bg-[#B91C1C] rounded hover:bg-[#991B1B]"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2.5 py-1 font-medium text-[#334155] border border-[#CBD5E1] rounded"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
