/**
 * request-validator.ts
 * Centralized Request & Payload Validation Pipeline for KCT PULSE.
 * Enforces route payload size limits, path sanitization, and input parameter validation
 * against SQL Injection, Cross-Site Scripting (XSS), and Path Traversal.
 */

export interface ValidationCheckResult {
  isValid: boolean;
  status: number;
  reason?: string;
  sanitizedPath: string;
  ruleId?: string;
  rules?: string[];
}

const MAX_JSON_BODY_BYTES = 1024 * 1024; // 1 MB
const MAX_UPLOAD_BODY_BYTES = 10 * 1024 * 1024; // 10 MB

// Pre-compiled Attack Signatures (Module Level for Max Edge Speed)
const SQLI_PATTERNS = [
  /(\bunion\s+(all\s+)?select\b)/i,
  /(\bselect\s+.+\s+from\s+)/i,
  /(\binsert\s+into\s+)/i,
  /(\bupdate\s+\w+\s+set\s+)/i,
  /(\bdelete\s+from\s+)/i,
  /(\b(drop|alter|truncate)\s+(table|database|schema|view)\b)/i,
  /(;\s*--|\/\*[\s\S]*\*\/)/,
  /('\s*(or|and)\s+['"]?\d+['"]?\s*=\s*['"]?\d+)/i,
];
const XSS_PATTERNS = [/<script\b[^>]*>/i, /javascript:/i, /onload\s*=/i, /onerror\s*=/i];
const PATH_TRAVERSAL_PATTERNS = [/\.\.\//, /\.\.\\/, /\/etc\/passwd/i, /c:\\windows/i];

function isValidIpFormat(ip: string): boolean {
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(ip)) {
    return ip.split(".").map(Number).every((o) => o >= 0 && o <= 255);
  }
  return /^[a-fA-F0-9:]{2,39}$/.test(ip) && ip.includes(":");
}

/**
 * Resolves a trustworthy client IP from edge headers, preferring edge-set
 * x-real-ip / x-vercel-ip and falling back to the rightmost valid hop in x-forwarded-for.
 */
export function resolveClientIp(headers: {
  get: (name: string) => string | null | undefined;
}): string {
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp && isValidIpFormat(realIp)) return realIp;

  const vercelIp = headers.get("x-vercel-ip")?.trim();
  if (vercelIp && isValidIpFormat(vercelIp)) return vercelIp;

  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    const parts = forwardedFor.split(",").map((s) => s.trim());
    for (let i = parts.length - 1; i >= 0; i--) {
      if (isValidIpFormat(parts[i])) return parts[i];
    }
  }

  return "127.0.0.1";
}

/**
 * Validates request payload size based on route type.
 */
export function validatePayloadSize(
  path: string,
  bodySizeBytes: number,
): { isExceeded: boolean; limitBytes: number } {
  const isUploadRoute = path.includes("/upload") || path.includes("/document");
  const limitBytes = isUploadRoute ? MAX_UPLOAD_BODY_BYTES : MAX_JSON_BODY_BYTES;

  return {
    isExceeded: bodySizeBytes > limitBytes,
    limitBytes,
  };
}

/**
 * Sanitizes request paths to prevent path traversal attacks (e.g., ../../etc/passwd).
 */
export function sanitizeRequestPath(rawPath: string): string {
  if (!rawPath) return "/";
  let clean = rawPath.replace(/\.\.\//g, "").replace(/\.\.\\/g, "");
  clean = clean.replace(/\/+/g, "/");
  return clean;
}

/**
 * Inspects query string & body for common injection attack vectors (SQLi, XSS, Path Traversal).
 */
export function validateInputThreats(
  path: string,
  queryStr: string,
  bodyText: string,
): ValidationCheckResult {
  const sanitizedPath = sanitizeRequestPath(path);

  const combinedPayload = (sanitizedPath + " " + queryStr + " " + bodyText).toLowerCase();

  for (const pattern of SQLI_PATTERNS) {
    if (pattern.test(combinedPayload)) {
      const ruleId = pattern.test(bodyText) && !pattern.test(queryStr) ? "SQLI-002" : "SQLI-001";
      return {
        isValid: false,
        status: 403,
        reason: "SQL Injection detected.",
        sanitizedPath,
        ruleId,
        rules: [ruleId],
      };
    }
  }

  for (const pattern of XSS_PATTERNS) {
    if (pattern.test(combinedPayload)) {
      const ruleId = pattern.test(bodyText) && !pattern.test(queryStr) ? "XSS-002" : "XSS-001";
      return {
        isValid: false,
        status: 403,
        reason: "Cross-Site Scripting detected.",
        sanitizedPath,
        ruleId,
        rules: [ruleId],
      };
    }
  }

  for (const pattern of PATH_TRAVERSAL_PATTERNS) {
    if (pattern.test(combinedPayload)) {
      const ruleId = pattern.test(queryStr) ? "DIR-002" : "DIR-001";
      return {
        isValid: false,
        status: 403,
        reason: "Directory Traversal detected.",
        sanitizedPath,
        ruleId,
        rules: [ruleId],
      };
    }
  }

  return {
    isValid: true,
    status: 200,
    sanitizedPath,
  };
}
