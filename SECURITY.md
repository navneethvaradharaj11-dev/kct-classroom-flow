# Security Policy & Vulnerability Disclosure

KCT PULSE takes the security of faculty, student, and institutional data seriously. This policy outlines how to report security vulnerabilities, what is in scope, and our commitment to researchers.

## Supported Versions

Only the latest deployment on the `main` branch is actively supported with security updates.

| Branch / Target | Supported |
| --- | --- |
| `main` (latest release) | :white_check_mark: |
| Older commits / forks | :x: |

## Scope

### In Scope
* Authentication, session handling, and institutional (`@kct.ac.in`) access control
* Supabase Row-Level Security (RLS) policies and RPC authorization
* Server-side AI and feedback endpoints (`/_serverFn/*`, `/api/*`)
* Cross-Site Scripting (XSS), Cross-Site Request Forgery (CSRF), SQL Injection, and privilege escalation
* Exposure of server-only secrets or credentials in client bundles

### Out of Scope
* Automated volumetric scanning, Denial of Service (DoS/DDoS), or deliberate exhaustion of AI provider quotas
* Testing against live classroom sessions or modifying/deleting other users' data
* Social engineering, phishing, or physical attacks against KCT faculty, students, or maintainers
* Missing best-practice headers or CSP `'unsafe-inline'`/`'unsafe-eval'` findings without a working exploit
* Reports based solely on `localStorage` UI state tampering that does not bypass server/database enforcement
* Previously rotated or historical credentials already removed from `main`

## Reporting a Vulnerability

Please report suspected vulnerabilities privately—**do not** open a public GitHub issue.

* **Contact:** Submit a report via the institutional security contact or the repository's private security advisory (`GitHub Security Advisories`).
* **Include in your report:**
  * Clear description of the vulnerability and affected endpoint/component
  * Step-by-step reproduction instructions or minimal proof-of-concept
  * Potential security impact

### Response Targets
* **Acknowledgment:** Within 3 business days
* **Triage & Assessment:** Within 7 business days
* **Remediation & Disclosure:** Coordinated with the reporter once a fix is deployed

## Safe Harbor

We will not pursue legal action against researchers who:
* Act in good faith and follow this policy
* Avoid accessing, modifying, or exfiltrating another user's or classroom's data
* Report findings promptly and allow reasonable time for remediation before public disclosure
