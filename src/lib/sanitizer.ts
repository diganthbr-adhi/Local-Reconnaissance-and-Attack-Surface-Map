import { HeaderPosture, RedactionMatch } from '../types/recon';
import { classifyIpv4, ipToInt } from './scopeValidator';

interface SanitizeRule {
  category: string;
  regex: RegExp;
  replace: (match: string, ...args: string[]) => string;
}

const SANITIZE_RULES: SanitizeRule[] = [
  {
    category: 'Bearer / JWT Token',
    regex: /\b(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi,
    replace: (_m, prefix) => `${prefix}[REDACTED_TOKEN]`,
  },
  {
    category: 'Authorization Header',
    regex: /^(\s*Authorization\s*:\s*(?:Basic|Digest|Token)\s+)[^\r\n]+/gim,
    replace: (_m, prefix) => `${prefix}[REDACTED_AUTH]`,
  },
  {
    category: 'Session Cookie Value',
    regex: /\b((?:PHPSESSID|JSESSIONID|connect\.sid|session_id|sid|csrf_token|auth_token|__Secure-[\w-]+)\s*=\s*)([^;\s\r\n"']+)/gi,
    replace: (_m, prefix) => `${prefix}[REDACTED_COOKIE]`,
  },
  {
    category: 'API Key / Secret',
    regex: /\b((?:api[_-]?key|secret|client_secret|access[_-]?token|password|passwd|pwd)\s*["']?\s*[:=]\s*["']?)([A-Za-z0-9\-._~+/!@#$%^&*]{6,})(["']?)/gi,
    replace: (_m, prefix, _val, suffix) => `${prefix}[REDACTED_SECRET]${suffix ?? ''}`,
  },
  {
    category: 'Email Address',
    regex: /\b[A-Za-z0-9._%+-]+@(?!example\.lab\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    replace: () => '[REDACTED_EMAIL]',
  },
  {
    category: 'Local User Path',
    regex: /(?:\/home\/|\/Users\/)[A-Za-z0-9._-]+/g,
    replace: () => '/home/[REDACTED_USER]',
  },
  {
    category: 'MAC Address',
    regex: /\b(?:[0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}\b/g,
    replace: () => '[REDACTED_MAC]',
  },
];

export function sanitizeOutput(raw: string): {
  sanitized: string;
  redactions: RedactionMatch[];
  totalRedactions: number;
} {
  let text = raw;
  const counts = new Map<string, number>();

  for (const rule of SANITIZE_RULES) {
    let ruleHits = 0;
    text = text.replace(rule.regex, (...args) => {
      ruleHits += 1;
      return rule.replace(args[0], ...args.slice(1));
    });
    if (ruleHits > 0) {
      counts.set(rule.category, (counts.get(rule.category) ?? 0) + ruleHits);
    }
  }

  // Redact unexpected public IPv4 addresses while preserving private/lab ranges
  let publicIpHits = 0;
  text = text.replace(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/g, (match) => {
    const asInt = ipToInt(match);
    if (asInt === null) return match;
    if (classifyIpv4(match) !== null) return match;
    publicIpHits += 1;
    return '[REDACTED_PUBLIC_IP]';
  });
  if (publicIpHits > 0) {
    counts.set('Public IPv4', publicIpHits);
  }

  const redactions: RedactionMatch[] = Array.from(counts.entries()).map(
    ([category, count]) => ({ category, count }),
  );
  const totalRedactions = redactions.reduce((sum, item) => sum + item.count, 0);

  return { sanitized: text, redactions, totalRedactions };
}

export function sanitizeCommandLine(cmd: string): string {
  return cmd
    .replace(/(-u\s+|-p\s+|--password[=\s]+|--token[=\s]+|-H\s+["']Authorization:\s*Bearer\s+)([^\s"']+)/gi, '$1[REDACTED]')
    .replace(/(--cookie[=\s]+["']?[^"'\s;]+=)([^"'\s;]+)/gi, '$1[REDACTED_COOKIE]');
}

export interface ParsedServiceLine {
  port: number;
  protocol: 'tcp' | 'udp';
  state: 'open' | 'filtered' | 'closed';
  service: string;
  product: string;
  version: string;
}

export function parseNmapServices(text: string): ParsedServiceLine[] {
  const results: ParsedServiceLine[] = [];
  const lineRegex = /^\s*(\d{1,5})\/(tcp|udp)\s+(open|filtered|closed)\s+([^\s]+)(?:\s+(.+))?$/i;

  for (const line of text.split(/\r?\n/)) {
    const match = line.match(lineRegex);
    if (!match) continue;
    const port = Number(match[1]);
    if (port < 1 || port > 65535) continue;
    const protocol = match[2].toLowerCase() as 'tcp' | 'udp';
    const state = match[3].toLowerCase() as 'open' | 'filtered' | 'closed';
    const service = match[4].replace(/\?$/, '');
    const rest = (match[5] ?? '').trim();

    let product = rest;
    let version = '';
    const verMatch = rest.match(/^(.+?)\s+([vV]?\d+(?:\.\d+)+(?:[a-zA-Z0-9._-]*))(?:\s+.*)?$/);
    if (verMatch) {
      product = verMatch[1].trim();
      version = verMatch[2].trim();
    }

    results.push({ port, protocol, state, service, product, version });
  }
  return results;
}

export interface ParsedHeaderLine {
  name: string;
  value: string;
  posture: HeaderPosture;
  notes: string;
}

const INFO_LEAK_HEADERS = new Set(['server', 'x-powered-by', 'x-aspnet-version', 'x-generator']);
const SECURITY_HEADERS = [
  'content-security-policy',
  'strict-transport-security',
  'x-content-type-options',
  'x-frame-options',
  'referrer-policy',
  'permissions-policy',
];

export function parseHttpHeaders(text: string): ParsedHeaderLine[] {
  const parsed: ParsedHeaderLine[] = [];
  const seen = new Set<string>();

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^HTTP\/\d/i.test(line)) continue;
    const sep = line.indexOf(':');
    if (sep <= 0) continue;
    const name = line.slice(0, sep).trim();
    const value = line.slice(sep + 1).trim();
    if (!/^[A-Za-z0-9-]+$/.test(name)) continue;

    const lower = name.toLowerCase();
    seen.add(lower);

    let posture: HeaderPosture = 'Present';
    let notes = 'Observed in HTTP response header capture.';

    if (INFO_LEAK_HEADERS.has(lower)) {
      posture = 'Info Leak';
      notes = 'Exposes server software or framework version fingerprint.';
    } else if (lower === 'access-control-allow-origin' && value === '*') {
      posture = 'Misconfigured';
      notes = 'Wildcard CORS policy permits cross-origin reads from any domain.';
    } else if (lower === 'x-frame-options' && !/^(DENY|SAMEORIGIN)$/i.test(value)) {
      posture = 'Misconfigured';
      notes = 'Unexpected X-Frame-Options directive value.';
    } else if (lower === 'x-content-type-options' && value.toLowerCase() !== 'nosniff') {
      posture = 'Misconfigured';
      notes = 'Expected "nosniff" directive to prevent MIME sniffing.';
    } else if (lower === 'set-cookie') {
      const hasHttpOnly = /httponly/i.test(value);
      const hasSameSite = /samesite/i.test(value);
      if (!hasHttpOnly || !hasSameSite) {
        posture = 'Misconfigured';
        notes = `Missing cookie attributes: ${[!hasHttpOnly ? 'HttpOnly' : '', !hasSameSite ? 'SameSite' : ''].filter(Boolean).join(', ')}.`;
      }
    }

    parsed.push({ name, value: value.replace(/((?:PHPSESSID|JSESSIONID|connect\.sid|sid)=)[^;\s]+/gi, '$1[REDACTED_COOKIE]'), posture, notes });
  }

  for (const required of SECURITY_HEADERS) {
    if (!seen.has(required) && parsed.length > 0) {
      const pretty = required
        .split('-')
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join('-');
      parsed.push({
        name: pretty,
        value: '(not returned)',
        posture: 'Missing',
        notes: 'Recommended defensive HTTP response header was absent from capture.',
      });
    }
  }

  return parsed;
}
