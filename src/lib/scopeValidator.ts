import { ScopeValidationResult } from '../types/recon';

interface PrivateBlock {
  label: string;
  base: number;
  maskBits: number;
}

const PRIVATE_BLOCKS: PrivateBlock[] = [
  { label: 'RFC 1918 Private (10.0.0.0/8)', base: ipToInt('10.0.0.0')!, maskBits: 8 },
  { label: 'RFC 1918 Private (172.16.0.0/12)', base: ipToInt('172.16.0.0')!, maskBits: 12 },
  { label: 'RFC 1918 Private (192.168.0.0/16)', base: ipToInt('192.168.0.0')!, maskBits: 16 },
  { label: 'Loopback (127.0.0.0/8)', base: ipToInt('127.0.0.0')!, maskBits: 8 },
  { label: 'Link-Local (169.254.0.0/16)', base: ipToInt('169.254.0.0')!, maskBits: 16 },
  { label: 'RFC 5737 TEST-NET-1 (192.0.2.0/24)', base: ipToInt('192.0.2.0')!, maskBits: 24 },
  { label: 'RFC 5737 TEST-NET-2 (198.51.100.0/24)', base: ipToInt('198.51.100.0')!, maskBits: 24 },
  { label: 'RFC 5737 TEST-NET-3 (203.0.113.0/24)', base: ipToInt('203.0.113.0')!, maskBits: 24 },
];

export function ipToInt(ip: string): number | null {
  const trimmed = ip.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const num = Number(part);
    if (num < 0 || num > 255) return null;
    // Reject leading zeroes except single "0"
    if (part.length > 1 && part.startsWith('0')) return null;
    value = (value << 8) + num;
  }
  return value >>> 0;
}

export function intToIp(num: number): string {
  return [
    (num >>> 24) & 255,
    (num >>> 16) & 255,
    (num >>> 8) & 255,
    num & 255,
  ].join('.');
}

export function parseCidr(cidr: string): { base: number; maskBits: number; first: number; last: number } | null {
  const trimmed = cidr.trim();
  const [ipPart, maskPart] = trimmed.split('/');
  if (!ipPart || maskPart === undefined) return null;
  if (!/^\d{1,2}$/.test(maskPart)) return null;
  const maskBits = Number(maskPart);
  if (maskBits < 0 || maskBits > 32) return null;
  const ipInt = ipToInt(ipPart);
  if (ipInt === null) return null;
  const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
  const base = (ipInt & mask) >>> 0;
  const broadcast = (base | (~mask >>> 0)) >>> 0;
  return { base, maskBits, first: base, last: broadcast };
}

export function isIpInBlock(ipInt: number, base: number, maskBits: number): boolean {
  const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
  return ((ipInt & mask) >>> 0) === ((base & mask) >>> 0);
}

export function classifyIpv4(ip: string): PrivateBlock | null {
  const ipInt = ipToInt(ip);
  if (ipInt === null) return null;
  for (const block of PRIVATE_BLOCKS) {
    if (isIpInBlock(ipInt, block.base, block.maskBits)) {
      return block;
    }
  }
  return null;
}

export function isPrivateHostname(host: string): boolean {
  const lower = host.trim().toLowerCase();
  if (lower === 'localhost') return true;
  if (lower.endsWith('.lab') || lower.endsWith('.local') || lower.endsWith('.internal') || lower.endsWith('.home.arpa')) {
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(lower);
  }
  return false;
}

export function validateScope(targetHost: string, labCidr: string): ScopeValidationResult {
  const host = targetHost.trim();
  const cidr = parseCidr(labCidr);

  if (!host) {
    return {
      isValidSyntax: false,
      isPrivateRange: false,
      isWithinCidr: false,
      isApproved: false,
      classification: 'Missing target',
      reason: 'Enter an authorized IPv4 address or .lab/.local hostname to verify scope.',
      cidrRangeLabel: cidr ? `${intToIp(cidr.first)} – ${intToIp(cidr.last)}` : 'Invalid CIDR',
      hostType: 'invalid',
    };
  }

  const hostIp = ipToInt(host);

  if (hostIp === null) {
    if (isPrivateHostname(host)) {
      return {
        isValidSyntax: true,
        isPrivateRange: true,
        isWithinCidr: true,
        isApproved: true,
        classification: 'Local / Lab Hostname',
        reason: 'Hostname resolves strictly within a reserved lab/local suffix (.lab, .local, .internal, or localhost). Confirm local /etc/hosts or internal DNS mapping points to an isolated IP.',
        cidrRangeLabel: cidr ? `${intToIp(cidr.first)} – ${intToIp(cidr.last)}` : 'Invalid CIDR',
        hostType: 'hostname',
      };
    }

    const looksPublicDomain = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(host);
    return {
      isValidSyntax: false,
      isPrivateRange: false,
      isWithinCidr: false,
      isApproved: false,
      classification: looksPublicDomain ? 'Blocked Public Domain' : 'Invalid Target Format',
      reason: looksPublicDomain
        ? 'External domain names are out of scope. Use only isolated lab IPv4 addresses or .lab/.local/.internal hostnames.'
        : 'Target must be a valid IPv4 address (e.g., 10.10.24.18) or reserved lab hostname.',
      cidrRangeLabel: cidr ? `${intToIp(cidr.first)} – ${intToIp(cidr.last)}` : 'Invalid CIDR',
      hostType: 'invalid',
    };
  }

  const privateBlock = classifyIpv4(host);
  const cidrRangeLabel = cidr ? `${intToIp(cidr.first)} – ${intToIp(cidr.last)}` : 'Invalid CIDR';

  if (!privateBlock) {
    return {
      isValidSyntax: true,
      isPrivateRange: false,
      isWithinCidr: false,
      isApproved: false,
      classification: 'Public / Routable IPv4 (Blocked)',
      reason: `${host} is outside RFC 1918 private, loopback, link-local, and RFC 5737 test ranges. Scanning public targets is prohibited.`,
      cidrRangeLabel,
      hostType: 'ipv4',
    };
  }

  if (!cidr) {
    return {
      isValidSyntax: true,
      isPrivateRange: true,
      isWithinCidr: false,
      isApproved: false,
      classification: privateBlock.label,
      reason: `Target is private, but lab CIDR "${labCidr}" is invalid. Specify a subnet such as 10.10.24.0/24.`,
      cidrRangeLabel: 'Invalid CIDR',
      hostType: 'ipv4',
    };
  }

  const cidrBasePrivate = classifyIpv4(intToIp(cidr.base)) !== null;
  if (!cidrBasePrivate || cidr.maskBits < 8) {
    return {
      isValidSyntax: true,
      isPrivateRange: true,
      isWithinCidr: false,
      isApproved: false,
      classification: privateBlock.label,
      reason: `Declared lab CIDR ${labCidr} is too broad or not strictly private. Restrict it to an isolated lab subnet (prefix /8 or narrower inside RFC 1918).`,
      cidrRangeLabel,
      hostType: 'ipv4',
    };
  }

  const inCidr = isIpInBlock(hostIp, cidr.base, cidr.maskBits);
  if (!inCidr) {
    return {
      isValidSyntax: true,
      isPrivateRange: true,
      isWithinCidr: false,
      isApproved: false,
      classification: privateBlock.label,
      reason: `${host} is private, but falls outside declared lab boundary ${labCidr} (${cidrRangeLabel}).`,
      cidrRangeLabel,
      hostType: 'ipv4',
    };
  }

  return {
    isValidSyntax: true,
    isPrivateRange: true,
    isWithinCidr: true,
    isApproved: true,
    classification: privateBlock.label,
    reason: `Confirmed inside authorized isolated lab subnet ${labCidr} (${cidrRangeLabel}).`,
    cidrRangeLabel,
    hostType: 'ipv4',
  };
}
