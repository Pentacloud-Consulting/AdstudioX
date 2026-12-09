import dns from "dns";
import net from "net";
import { MongoConnectorError } from "./errors";

const ALLOWED_SCHEMES = ["mongodb://", "mongodb+srv://"] as const;
const DB_NAME_REGEX = /^[^/\\."$\s]{1,63}$/;

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata",
]);

function ipv4ToInt(ip: string): number {
  return ip
    .split(".")
    .map((part) => Number.parseInt(part, 10))
    .reduce((acc, octet) => ((acc << 8) + octet) >>> 0, 0);
}

function isPrivateOrBlockedIpv4(ip: string): boolean {
  const num = ipv4ToInt(ip);
  const inRange = (start: string, cidrBits: number) => {
    const mask = cidrBits === 0 ? 0 : (~0 << (32 - cidrBits)) >>> 0;
    return (num & mask) === (ipv4ToInt(start) & mask);
  };

  return (
    inRange("0.0.0.0", 8) || // current network
    inRange("10.0.0.0", 8) || // RFC1918
    inRange("100.64.0.0", 10) || // CGNAT
    inRange("127.0.0.0", 8) || // loopback
    inRange("169.254.0.0", 16) || // link-local / cloud metadata
    inRange("172.16.0.0", 12) || // RFC1918
    inRange("192.0.0.0", 24) ||
    inRange("192.168.0.0", 16) || // RFC1918
    inRange("198.18.0.0", 15) || // benchmarking
    inRange("224.0.0.0", 4) || // multicast
    inRange("240.0.0.0", 4) // reserved
  );
}

export function isBlockedIpAddress(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, "").split("%")[0].toLowerCase();

  if (net.isIPv4(clean)) {
    return isPrivateOrBlockedIpv4(clean);
  }

  if (net.isIPv6(clean)) {
    if (clean === "::1" || clean === "::") return true;
    if (clean.startsWith("::ffff:")) {
      const mappedV4 = clean.slice("::ffff:".length);
      if (net.isIPv4(mappedV4)) {
        return isPrivateOrBlockedIpv4(mappedV4);
      }
    }
    // fc00::/7 ULA, fe80::/10 link-local, ff00::/8 multicast
    if (
      clean.startsWith("fc") ||
      clean.startsWith("fd") ||
      clean.startsWith("fe8") ||
      clean.startsWith("fe9") ||
      clean.startsWith("fea") ||
      clean.startsWith("feb") ||
      clean.startsWith("ff")
    ) {
      return true;
    }
    return false;
  }

  return true;
}

export function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!lower) return true;
  if (BLOCKED_HOSTNAMES.has(lower)) return true;
  if (lower.endsWith(".local") || lower.endsWith(".internal") || lower.endsWith(".localhost")) {
    return true;
  }
  if (net.isIP(lower)) {
    return isBlockedIpAddress(lower);
  }
  return false;
}

/**
 * Extracts raw host list from a mongodb:// or mongodb+srv:// URI without leaking credentials.
 */
export function extractHostsFromUri(rawUri: string): string[] {
  const trimmed = rawUri.trim();
  const hasAllowedScheme = ALLOWED_SCHEMES.some((s) =>
    trimmed.toLowerCase().startsWith(s)
  );
  if (!hasAllowedScheme) {
    throw new MongoConnectorError(
      "INVALID_URI",
      400,
      "Connection URI must start with mongodb:// or mongodb+srv://."
    );
  }

  const withoutScheme = trimmed.replace(/^mongodb(\+srv)?:\/\//i, "");
  const authorityAndPath = withoutScheme.split(/[/?]/)[0] ?? "";
  const atIndex = authorityAndPath.lastIndexOf("@");
  const hostsSegment =
    atIndex >= 0 ? authorityAndPath.slice(atIndex + 1) : authorityAndPath;

  if (!hostsSegment) {
    throw new MongoConnectorError(
      "INVALID_URI",
      400,
      "Connection URI is missing a cluster host."
    );
  }

  const hosts = hostsSegment
    .split(",")
    .map((entry) => {
      if (entry.startsWith("[")) {
        const endBracket = entry.indexOf("]");
        return endBracket > 0 ? entry.slice(1, endBracket) : entry;
      }
      return entry.split(":")[0] ?? "";
    })
    .filter(Boolean);

  if (hosts.length === 0) {
    throw new MongoConnectorError(
      "INVALID_URI",
      400,
      "Connection URI contains no valid host."
    );
  }

  return hosts;
}

/**
 * Masks the middle subdomains of a MongoDB cluster host (e.g. cluster0.****.mongodb.net).
 */
export function maskMongoHost(hostOrUri: string): string {
  let primaryHost = hostOrUri;
  if (
    hostOrUri.toLowerCase().startsWith("mongodb://") ||
    hostOrUri.toLowerCase().startsWith("mongodb+srv://")
  ) {
    primaryHost = extractHostsFromUri(hostOrUri)[0] ?? "cluster";
  }

  const parts = primaryHost.split(".");
  if (parts.length >= 3) {
    return `${parts[0]}.****.${parts.slice(-2).join(".")}`;
  }
  if (parts.length === 2) {
    const prefix = parts[0].slice(0, 3);
    return `${prefix}****.${parts[1]}`;
  }
  return `${primaryHost.slice(0, 3)}****`;
}

export function validateDatabaseName(dbName: string): string {
  const clean = dbName.trim();
  if (!DB_NAME_REGEX.test(clean)) {
    throw new MongoConnectorError(
      "INVALID_URI",
      400,
      'Database name must be 1-63 characters with no spaces or / \\ . " $.'
    );
  }
  return clean;
}

/**
 * Validates scheme, syntax, hostname allowlist, and DNS-resolved IPs (SSRF protection).
 */
export async function assertUriIsSafe(rawUri: string): Promise<string[]> {
  const hosts = extractHostsFromUri(rawUri);
  const isSrv = rawUri.trim().toLowerCase().startsWith("mongodb+srv://");

  for (const host of hosts) {
    if (isBlockedHostname(host)) {
      throw new MongoConnectorError(
        "NETWORK_BLOCKED",
        403,
        "Localhost and private network MongoDB addresses are blocked."
      );
    }

    if (isSrv) {
      try {
        const srvRecords = await dns.promises.resolveSrv(`_mongodb._tcp.${host}`);
        for (const rec of srvRecords) {
          if (isBlockedHostname(rec.name)) {
            throw new MongoConnectorError(
              "NETWORK_BLOCKED",
              403,
              "SRV target resolves to a blocked internal host."
            );
          }
          const resolved = await dns.promises.lookup(rec.name, { all: true });
          for (const addr of resolved) {
            if (isBlockedIpAddress(addr.address)) {
              throw new MongoConnectorError(
                "NETWORK_BLOCKED",
                403,
                "Cluster host resolves to a restricted private IP address."
              );
            }
          }
        }
      } catch (err) {
        if (err instanceof MongoConnectorError) throw err;
        // Fallback: direct host lookup if SRV query fails cleanly at driver stage
      }
    }

    try {
      const addresses = await dns.promises.lookup(host, { all: true });
      for (const addr of addresses) {
        if (isBlockedIpAddress(addr.address)) {
          throw new MongoConnectorError(
            "NETWORK_BLOCKED",
            403,
            "Cluster host resolves to a restricted private IP address."
          );
        }
      }
    } catch (err) {
      if (err instanceof MongoConnectorError) throw err;
      // For mongodb+srv, apex hostname may not have an A record (only SRV record)
      if (!isSrv) {
        throw new MongoConnectorError(
          "NETWORK_BLOCKED",
          422,
          "Unable to resolve the provided MongoDB host."
        );
      }
    }
  }

  return hosts;
}
