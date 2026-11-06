import type { KnowledgeItem } from "./types";

export const facultyDashboardKnowledge: KnowledgeItem[] = [
  {
    id: "kb-faculty-workflows",
    title: "Faculty Dashboard & Navigation (/dashboard)",
    category: "Faculty",
    summary:
      "Faculty control center with real-time KPI metrics, active session controls, database sync status, and quick-action toolbars.",
    content:
      "The Faculty Command Center (`/dashboard`) provides instructors with a complete administrative interface:\n" +
      "• Real-Time KPI Suite: Live counters displaying total active sessions, current listeners in lecture halls, questions authored, and overall classroom engagement velocity.\n" +
      "• Live Database Sync Badge: Color-coded WebSocket health pill showing real-time connectivity to Supabase channels.\n" +
      "• One-Click Session Creator: Rapid modal to launch a new lecture session with an auto-generated alphanumeric session code.\n" +
      "• Sidebar Navigation:\n" +
      "  - Dashboard (/dashboard): Main overview & KPI counters.\n" +
      "  - Sessions (/dashboard/sessions): Session management & departmental templates.\n" +
      "  - Intelligence (/dashboard/intelligence): Learning analytics, weak topic diagnostics, and engagement scoring.\n" +
      "  - Reports (/dashboard/reports): Export PDF, CSV, and Excel session reports.\n" +
      "  - Security (/dashboard/security): WAF metrics, traffic rates, and threat analysis.\n" +
      "  - Guide (/dashboard/guide): Step-by-step pictorial faculty manual.",
    keywords: [
      "faculty",
      "dashboard",
      "faculty dashboard",
      "command center",
      "kpi",
      "metrics",
      "navigation",
      "menu",
      "sidebar",
      "live sync",
      "how to use dashboard",
    ],
    suggestedQuestions: [
      "What is shown on the Faculty Dashboard?",
      "How do I create a new lecture session?",
      "What is the Live Database Sync badge?",
    ],
    relatedTopics: ["kb-session-management", "kb-intelligence-overview", "kb-reports-analytics"],
  },
  {
    id: "kb-faculty-guide",
    title: "Step-by-Step Faculty Walkthrough (/dashboard/guide)",
    category: "Faculty",
    summary:
      "Standard 8-step teaching workflow from sign-in and question preparation to running live lectures and exporting reports.",
    content:
      "The Advanced Faculty Guide (`/dashboard/guide`) provides an end-to-end pedagogical and technical playbook for KCT faculty:\n" +
      "1. Institutional SSO: Verified institutional sign-in with instant admin approval.\n" +
      "2. Session Workspaces: Create custom lectures or clone ready-made department curriculum templates (CSE, IT, EEE, ECE, Mech).\n" +
      "3. 3 Question Formats: Author Live Polls (formative pulse), Graded Quizzes (MCQs with points & correctness), or Word Clouds (real-time keyword clustering).\n" +
      "4. AI Question Studio: 4-provider failover fleet (Gemini, Groq, NVIDIA NIM, Together AI) auto-tags Bloom's Taxonomy levels (L1 to L6).\n" +
      "5. Zero-Friction Student Access: Projectable high-contrast QR code, 6-character shortcode, or direct URL with zero app downloads or logins required.\n" +
      "6. Presentation Integration: Embed live session widgets directly into PowerPoint (via Web Viewer) or Google Slides iframes, or use dual-monitor Projector HUD.\n" +
      "7. Exam Proctoring Shield: Page Visibility API detects tab-switches and window minimizes; 10s adaptive heartbeats log network quality.\n" +
      "8. NBA / NAAC Accreditation Dossiers: Generate comprehensive multi-page PDF dossiers and itemized Excel matrices for OBE Course Attainment files.",
    keywords: [
      "guide",
      "manual",
      "steps",
      "workflow",
      "how to teach",
      "lecture lifecycle",
      "tutorial",
      "walkthrough",
      "pictorial workflow",
      "advanced guide",
      "faculty guide",
      "blooms taxonomy",
      "slides embed",
      "powerpoint embed",
      "nba accreditation",
      "proctoring",
    ],
    suggestedQuestions: [
      "What is in the Advanced Faculty Guide?",
      "How do I embed KCT PULSE into PowerPoint or Google Slides?",
      "How does Bloom's Taxonomy question generation work?",
      "What proctoring features are included in KCT PULSE?",
    ],
    relatedTopics: ["kb-faculty-workflows", "kb-session-management"],
  },
];

