import { lookup as resolveHost } from 'node:dns';
import { request as requestHttp } from 'node:http';
import { request as requestHttps } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { validateExternalHealthUrl } from './team-logic';

const nonPublicV4 = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
  ['224.0.0.0', 3],
] as const) {
  nonPublicV4.addSubnet(network, prefix, 'ipv4');
}
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
const specialV6 = new BlockList();
specialV6.addSubnet('2001::', 32, 'ipv6');
specialV6.addSubnet('2001:db8::', 32, 'ipv6');
specialV6.addSubnet('2002::', 16, 'ipv6');

const localNetwork = new BlockList();
localNetwork.addSubnet('10.0.0.0', 8, 'ipv4');
localNetwork.addSubnet('172.16.0.0', 12, 'ipv4');
localNetwork.addSubnet('192.168.0.0', 16, 'ipv4');
localNetwork.addSubnet('fc00::', 7, 'ipv6');

function isAllowedAddress(address: string, fromWorkspace: boolean): boolean {
  const family = isIP(address);
  if (family === 4) {
    return !nonPublicV4.check(address, 'ipv4') || (fromWorkspace && localNetwork.check(address, 'ipv4'));
  }
  return family === 6 && (
    (globalV6.check(address, 'ipv6') && !specialV6.check(address, 'ipv6')) ||
    (fromWorkspace && localNetwork.check(address, 'ipv6'))
  );
}

class DestinationNotAllowed extends Error {}

function lookupAllowed(fromWorkspace: boolean): LookupFunction {
  return (hostname, options, callback) => {
    resolveHost(hostname, { all: true }, (error, addresses) => {
      if (error) return callback(error, '', 0);
      const allowed = addresses.filter(({ address }) => isAllowedAddress(address, fromWorkspace));
      if (allowed.length === 0) {
        return callback(new DestinationNotAllowed('Health check network address is not allowed'), '', 0);
      }
      if (options.all) return callback(null, allowed);
      const [{ address, family }] = allowed;
      callback(null, address, family);
    });
  };
}

function getTarget(rawUrl: string, fromWorkspace: boolean): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new DestinationNotAllowed('Malformed health check URL');
  }
  if (rawUrl.length > 2048 || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new DestinationNotAllowed('Use an HTTP or HTTPS health check URL without credentials');
  }
  url.hash = '';
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  if (!fromWorkspace && !validateExternalHealthUrl(url.href).valid) {
    throw new DestinationNotAllowed('Use a saved service to check a private network endpoint');
  }
  if (isIP(hostname) && !isAllowedAddress(hostname, fromWorkspace)) {
    throw new DestinationNotAllowed('Health check network address is not allowed');
  }
  return url;
}

function readStatus(url: URL, lookup: LookupFunction, signal: AbortSignal) {
  return new Promise<{ status: number; location?: string }>((resolve, reject) => {
    const request = url.protocol === 'https:' ? requestHttps : requestHttp;
    const pending = request(url, {
      agent: false,
      lookup,
      signal,
      headers: {
        Accept: 'application/json, text/plain, */*',
        'User-Agent': 'NightHub-HealthCheck/1.0',
      },
    }, (response) => {
      resolve({ status: response.statusCode ?? 0, location: response.headers.location });
      // Health checks only need the status and redirect headers.
      response.destroy();
    });
    pending.once('error', reject);
    pending.end();
  });
}

const redirectStatusCodes = new Set([301, 302, 303, 307, 308]);
const certificateErrors = new Set([
  'CERT_HAS_EXPIRED', 'CERT_NOT_YET_VALID', 'CERT_REVOKED', 'CERT_SIGNATURE_FAILURE',
  'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'ERR_TLS_CERT_ALTNAME_INVALID',
  'UNABLE_TO_GET_ISSUER_CERT', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
]);

export async function probeExternalHealth(rawUrl: string, fromWorkspace = false) {
  const signal = AbortSignal.timeout(5000);
  try {
    let target = getTarget(rawUrl, fromWorkspace);
    const lookup = lookupAllowed(fromWorkspace);
    for (let attempt = 0; attempt < 4; attempt++) {
      const { status, location } = await readStatus(target, lookup, signal);
      if (!location || !redirectStatusCodes.has(status)) {
        const ok = status >= 200 && status < 300;
        return { ok, httpStatus: status, message: ok ? 'Healthy' : `HTTP Error ${status}` };
      }

      const next = new URL(location, target);
      const sameHostUpgrade = target.protocol === 'http:' && next.protocol === 'https:' &&
        next.hostname === target.hostname;
      if (next.origin !== target.origin && !sameHostUpgrade) {
        return { ok: false, httpStatus: status, message: 'Health check redirects outside its configured origin' };
      }
      target = getTarget(next.href, fromWorkspace);
    }
    return { ok: false, httpStatus: 0, message: 'Too many health check redirects' };
  } catch (error) {
    if (error instanceof DestinationNotAllowed) {
      return { ok: false, httpStatus: 0, rejected: true, message: error.message };
    }
    const code = error instanceof Error ? (error as NodeJS.ErrnoException).code : undefined;
    if (code && (certificateErrors.has(code) || /^ERR_(SSL|TLS)_/.test(code))) {
      return { ok: false, httpStatus: 0, skipped: true, message: 'HTTPS connection could not be verified' };
    }
    return { ok: false, httpStatus: 0, message: signal.aborted ? 'Request timed out' : 'Service unreachable' };
  }
}
