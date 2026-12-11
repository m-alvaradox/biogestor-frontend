import { ipAddress } from './ip-address';

export type ExternalReferenceKind = 'https' | 's3' | 'invalid';

const S3_BUCKET = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
const S3_KEY_SEGMENT = /^[A-Za-z0-9._~-]+$/;
const IPV4 = /^[0-9]+(?:\.[0-9]+){3}$/;
const RESERVED_PREFIXES = ['xn--', 'sthree-', 'amzn-s3-demo-'];
const RESERVED_SUFFIXES = ['-s3alias', '--ol-s3', '.mrap', '--x-s3', '--table-s3'];

function validS3Reference(value: string): boolean {
  if (!value.startsWith('s3://')) {
    return false;
  }

  const [bucket, separator, key] =
    value
      .slice(5)
      .match(/^([^/]+)(\/)(.*)$/)
      ?.slice(1) ?? [];

  if (
    !bucket ||
    !separator ||
    !key ||
    !S3_BUCKET.test(bucket) ||
    bucket.includes('..') ||
    IPV4.test(bucket) ||
    RESERVED_PREFIXES.some((prefix) => bucket.startsWith(prefix)) ||
    RESERVED_SUFFIXES.some((suffix) => bucket.endsWith(suffix)) ||
    key.length > 1024 ||
    key.includes('//')
  ) {
    return false;
  }

  return key
    .replace(/\/$/, '')
    .split('/')
    .every((segment) => S3_KEY_SEGMENT.test(segment) && !['.', '..'].includes(segment));
}

function validHttpsReference(value: string): boolean {
  if (!value.startsWith('https://')) {
    return false;
  }

  const authority = value.slice(8).split(/[/?#]/, 1)[0];
  if (
    !authority ||
    authority.includes('@') ||
    authority.includes('\\') ||
    [...authority].some((character) => /\s/.test(character) || character.charCodeAt(0) < 32)
  ) {
    return false;
  }

  const hostAndPort = parseHttpsAuthority(authority);
  if (!hostAndPort) {
    return false;
  }

  const { host, port } = hostAndPort;
  if (
    host.includes('%') ||
    (port !== null && (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535))
  ) {
    return false;
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  if (
    url.protocol !== 'https:' ||
    !url.hostname ||
    url.username ||
    url.password ||
    value.includes('\\') ||
    [...value].some((character) => /\s/.test(character) || character.charCodeAt(0) < 32)
  ) {
    return false;
  }

  const hostname = host.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!ipAddress(hostname)) {
    const labels = hostname.split('.');
    if (
      labels.length < 2 ||
      (labels.length === 4 && labels.every((label) => /^\d+$/.test(label))) ||
      labels.some(
        (label) =>
          !label || label.length > 63 || !/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(label),
      )
    ) {
      return false;
    }
  }

  return true;
}

function parseHttpsAuthority(authority: string): { host: string; port: string | null } | null {
  if (authority.startsWith('[')) {
    const closingBracket = authority.indexOf(']');
    if (closingBracket === -1) {
      return null;
    }

    const host = authority.slice(0, closingBracket + 1);
    const remainder = authority.slice(closingBracket + 1);
    if (remainder === '') {
      return { host, port: null };
    }
    if (!remainder.startsWith(':')) {
      return null;
    }
    return { host, port: remainder.slice(1) };
  }

  const colon = authority.lastIndexOf(':');
  if (colon === -1) {
    return { host: authority, port: null };
  }
  if (authority.indexOf(':') !== colon) {
    return null;
  }
  return { host: authority.slice(0, colon), port: authority.slice(colon + 1) };
}

export function classifyExternalReference(value: string): ExternalReferenceKind {
  if (value.length > 2048) {
    return 'invalid';
  }

  if (validHttpsReference(value)) {
    return 'https';
  }
  if (validS3Reference(value)) {
    return 's3';
  }
  return 'invalid';
}
