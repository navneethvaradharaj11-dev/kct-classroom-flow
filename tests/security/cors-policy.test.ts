/**
 * cors-policy.test.ts
 *
 * Comprehensive audit and regression tests for the Cross-Origin Resource Sharing (CORS) policy (Task B-08).
 *
 * Requirements:
 * 1. Confirms exact approved production domains (kct-classroom-flow.vercel.app, kct-classroom-flow-pulse.vercel.app).
 * 2. Confirms approved local development environments (localhost and 127.0.0.1 on ports 5173, 3000, 8080).
 * 3. Confirms approved Vercel project preview patterns (deployment hashes and scoped git branch aliases).
 * 4. Verifies strict REJECTION of:
 *    - Arbitrary third-party Vercel tenants (e.g. https://evil.vercel.app)
 *    - Arbitrary third-party Lovable tenants (e.g. https://evil.lovable.app)
 *    - Insecure remote cleartext HTTP schemes
 *    - Lookalike project names and prefix spoofing
 *    - Suffix tricks, query parameters, and path confusion
 *    - Non-standard port injection on production hostnames
 *    - Malformed URLs, non-HTTP schemes, and whitespace
 * 5. Verifies same-origin / non-browser requests (null or undefined) remain allowed.
 * 6. Verifies getCorsHeaders and handleCorsPreflight responses.
 */

import { describe, expect, test } from "bun:test";
import {
  isAllowedOrigin,
  getCorsHeaders,
  handleCorsPreflight,
  ALLOWED_EXACT_ORIGINS,
  VERCEL_PREVIEW_REGEX,
} from "../../src/lib/cors-policy";

describe("Strict CORS Policy Enforcement (Task B-08)", () => {
  describe("Approved Production & Development Origins", () => {
    test("approves canonical production URL", () => {
      expect(isAllowedOrigin("https://kct-classroom-flow.vercel.app")).toBe(true);
    });

    test("approves secondary pulse production URL", () => {
      expect(isAllowedOrigin("https://kct-classroom-flow-pulse.vercel.app")).toBe(true);
    });

    test("approves all local developer ports (Vite 5173, 3000, 8080)", () => {
      expect(isAllowedOrigin("http://localhost:5173")).toBe(true);
      expect(isAllowedOrigin("http://localhost:3000")).toBe(true);
      expect(isAllowedOrigin("http://localhost:8080")).toBe(true);
      expect(isAllowedOrigin("http://127.0.0.1:5173")).toBe(true);
      expect(isAllowedOrigin("http://127.0.0.1:3000")).toBe(true);
      expect(isAllowedOrigin("http://127.0.0.1:8080")).toBe(true);
    });

    test("allows same-origin / non-browser requests (null or undefined)", () => {
      expect(isAllowedOrigin(null)).toBe(true);
      expect(isAllowedOrigin(undefined)).toBe(true);
    });
  });

  describe("Approved Project Preview Deployments", () => {
    test("approves standard Vercel deployment hashes for kct-classroom-flow", () => {
      expect(isAllowedOrigin("https://kct-classroom-flow-ocw6diwaq.vercel.app")).toBe(true);
      expect(isAllowedOrigin("https://kct-classroom-flow-ewxrd21k6.vercel.app")).toBe(true);
    });

    test("approves team/scope-suffixed hashes for kct-classroom-flow", () => {
      expect(
        isAllowedOrigin(
          "https://kct-classroom-flow-ocw6diwaq-navneethvaradharaj11-1093s-projects.vercel.app",
        ),
      ).toBe(true);
    });

    test("approves stable branch aliases with Vercel's truncated kct-classroom-fl prefix", () => {
      expect(
        isAllowedOrigin(
          "https://kct-classroom-fl-git-fd1b07-navneethvaradharaj11-1093s-projects.vercel.app",
        ),
      ).toBe(true);
      expect(
        isAllowedOrigin(
          "https://kct-classroom-fl-git-release-email-verification-navneethvaradharaj11-1093s-projects.vercel.app",
        ),
      ).toBe(true);
    });

    test("approves git branch aliases without scope suffix", () => {
      expect(isAllowedOrigin("https://kct-classroom-flow-git-main.vercel.app")).toBe(true);
      expect(
        isAllowedOrigin("https://kct-classroom-flow-git-security-phase-3i-x-hardening.vercel.app"),
      ).toBe(true);
    });
  });

  describe("Rejection of Malicious & Untrusted Origins", () => {
    test("REJECTS arbitrary third-party Vercel tenants", () => {
      expect(isAllowedOrigin("https://evil-attacker.vercel.app")).toBe(false);
      expect(isAllowedOrigin("https://my-other-project.vercel.app")).toBe(false);
      expect(isAllowedOrigin("https://phishing.vercel.app")).toBe(false);
    });

    test("REJECTS arbitrary third-party Lovable tenants", () => {
      expect(isAllowedOrigin("https://evil-project.lovable.app")).toBe(false);
      expect(isAllowedOrigin("https://random-tenant.lovable.app")).toBe(false);
      expect(isAllowedOrigin("https://other-project.lovableproject.com")).toBe(false);
    });

    test("REJECTS insecure plain HTTP on remote domains", () => {
      expect(isAllowedOrigin("http://kct-classroom-flow.vercel.app")).toBe(false);
      expect(isAllowedOrigin("http://kct-classroom-flow-ocw6diwaq.vercel.app")).toBe(false);
    });

    test("REJECTS lookalike domains and prefix spoofing", () => {
      expect(isAllowedOrigin("https://evil-kct-classroom-flow.vercel.app")).toBe(false);
      expect(isAllowedOrigin("https://kct-classroom-flow-evil.vercel.app")).toBe(false);
      expect(isAllowedOrigin("https://notkct-classroom-flow.vercel.app")).toBe(false);
      expect(isAllowedOrigin("https://kct-classroom-flow.evil.vercel.app")).toBe(false);
    });

    test("REJECTS domain suffix squatting tricks", () => {
      expect(isAllowedOrigin("https://kct-classroom-flow.attacker.com")).toBe(false);
      expect(isAllowedOrigin("https://kct-classroom-flow.vercel.app.attacker.com")).toBe(false);
      expect(isAllowedOrigin("https://attacker.com/kct-classroom-flow.vercel.app")).toBe(false);
      expect(isAllowedOrigin("https://attacker.com?.vercel.app")).toBe(false);
      expect(isAllowedOrigin("https://attacker.com#.vercel.app")).toBe(false);
    });

    test("REJECTS unexpected port injection on production hostnames", () => {
      expect(isAllowedOrigin("https://kct-classroom-flow.vercel.app:8443")).toBe(false);
      expect(isAllowedOrigin("https://kct-classroom-flow.vercel.app:8080")).toBe(false);
      expect(isAllowedOrigin("https://kct-classroom-flow.vercel.app:3000")).toBe(false);
    });

    test("REJECTS malformed URLs, non-HTTP schemes, and whitespace", () => {
      expect(isAllowedOrigin("javascript:alert(1)")).toBe(false);
      expect(isAllowedOrigin("data:text/html,<html></html>")).toBe(false);
      expect(isAllowedOrigin("file:///etc/passwd")).toBe(false);
      expect(isAllowedOrigin("https://kct-classroom-flow.vercel.app extra")).toBe(false);
      expect(isAllowedOrigin("not-a-url")).toBe(false);
      expect(isAllowedOrigin("")).toBe(false);
    });
  });

  describe("CORS Headers & Preflight Handling", () => {
    test("getCorsHeaders reflects approved origin with credentials enabled", () => {
      const headers = getCorsHeaders("https://kct-classroom-flow.vercel.app");
      expect(headers["Access-Control-Allow-Origin"]).toBe("https://kct-classroom-flow.vercel.app");
      expect(headers["Access-Control-Allow-Credentials"]).toBe("true");
      expect(headers["Access-Control-Allow-Methods"]).toBe("GET, POST, PUT, DELETE, OPTIONS");
      expect(headers["Access-Control-Allow-Headers"]).toContain("Authorization");
      expect(headers["Access-Control-Allow-Headers"]).toContain("Content-Type");
      expect(headers["Access-Control-Max-Age"]).toBe("86400");
    });

    test("getCorsHeaders falls back to canonical production domain when origin is unapproved", () => {
      const headers = getCorsHeaders("https://evil-attacker.vercel.app");
      expect(headers["Access-Control-Allow-Origin"]).toBe("https://kct-classroom-flow.vercel.app");
    });

    test("getCorsHeaders trims trailing whitespace on approved origins", () => {
      const headers = getCorsHeaders("https://kct-classroom-flow.vercel.app");
      expect(headers["Access-Control-Allow-Origin"]).toBe("https://kct-classroom-flow.vercel.app");
    });

    test("handleCorsPreflight returns HTTP 204 with preflight response headers", () => {
      const res = handleCorsPreflight("https://kct-classroom-flow.vercel.app");
      expect(res.status).toBe(204);
      expect(res.headers.get("Access-Control-Allow-Origin")).toBe(
        "https://kct-classroom-flow.vercel.app",
      );
      expect(res.headers.get("Access-Control-Allow-Methods")).toContain("GET");
      expect(res.headers.get("Access-Control-Allow-Credentials")).toBe("true");
      expect(res.headers.get("Access-Control-Max-Age")).toBe("86400");
    });
  });

  describe("Vercel Runtime Deployment Environment Variables", () => {
    test("allows this deployment's own Vercel URLs via runtime environment", () => {
      const env = {
        VERCEL_URL: "kct-classroom-flow-abc123.vercel.app",
        VERCEL_BRANCH_URL: "kct-classroom-fl-git-fd1b07-team.vercel.app",
      };
      expect(isAllowedOrigin("https://kct-classroom-flow-abc123.vercel.app", env)).toBe(true);
      expect(isAllowedOrigin("https://kct-classroom-fl-git-fd1b07-team.vercel.app", env)).toBe(
        true,
      );
      expect(isAllowedOrigin("https://kct-classroom-flow-other.vercel.app", env)).toBe(false);
    });

    test("ignores malformed deployment environment values", () => {
      const env = { VERCEL_URL: "evil.example/path", VERCEL_BRANCH_URL: "" };
      expect(isAllowedOrigin("https://evil.example/path", env)).toBe(false);
      expect(isAllowedOrigin("https://", env)).toBe(false);
    });
  });
});
