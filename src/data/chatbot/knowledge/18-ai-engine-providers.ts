import type { KnowledgeItem } from "./types";

export const aiEngineProvidersKnowledge: KnowledgeItem[] = [
  {
    id: "kb-ai-multi-provider-fleet",
    title: "4 Active Multi-Provider AI Inference Fleet & Failover Chain",
    category: "General",
    summary:
      "Architecture of the multi-provider server-side AI failover pipeline powering automated question authoring.",
    content:
      "KCT PULSE is powered by a high-availability server-only AI pipeline that balances latency, reasoning capability, and rate limits across 4 enterprise providers:\n\n" +
      "1. NVIDIA NIM Cloud (Primary):\n" +
      "   • Model: nvidia/nemotron-3.5-lightning-30b-a3b\n" +
      "   • Role: Ultra-fast reasoning model for structured Bloom's Taxonomy question generation with 16k reasoning budget.\n\n" +
      "2. Groq Cloud (Secondary Failover):\n" +
      "   • Model: openai/gpt-oss-120b (LPUs for instant token output)\n" +
      "   • Role: Sub-second inference failover if primary hits rate limits.\n\n" +
      "3. Google Gemini (Tertiary Failover):\n" +
      "   • Model: gemini-2.5-flash\n" +
      "   • Role: Multimodal understanding and high-context academic parsing.\n\n" +
      "4. Together AI (High-Throughput Standby):\n" +
      "   • Role: High-concurrency cluster backup ensuring campus lectures never face AI outages during exam periods.\n\n" +
      "All credentials are read strictly on the server (`ai-providers.server.ts`) with zero client-side browser exposure.",
    keywords: [
      "ai",
      "ai models",
      "nvidia",
      "nvidia nim",
      "groq",
      "gemini",
      "together",
      "nemotron",
      "gpt-oss-120b",
      "failover",
      "multi provider",
      "ai keys",
      "token limits",
    ],
    suggestedQuestions: [
      "What AI models generate the questions?",
      "How does the AI failover work?",
      "Are API keys visible in the browser?",
    ],
    relatedTopics: ["kb-platform-overview", "kb-developer-portal"],
  },
  {
    id: "kb-ai-question-generation-workflow",
    title: "Automated Document Question Generation (PDF, DOCX, XLSX, TXT)",
    category: "Questions",
    summary:
      "How faculty can auto-generate Bloom's Taxonomy quizzes and polls from lecture notes and textbook files.",
    content:
      "Faculty can create complete question sets in seconds using the AI Question Generator modal:\n" +
      "1. Open any lecture session in `/dashboard/session/$id` and click 'Generate with AI'.\n" +
      "2. Upload lecture files: Supports PDF, Microsoft Word (.docx), Excel (.xlsx), or plain text (.txt).\n" +
      "3. Select Question Count (1 to 15 questions) and format mix (Quizzes with marked correct answers, opinion Polls, or Word Clouds).\n" +
      "4. Select Bloom's Taxonomy Level:\n" +
      "   • Level 1 (Remembering / Recall): Definitions, formulas, and terminology.\n" +
      "   • Level 2 (Understanding): Explanations, contrasts, and concept comparisons.\n" +
      "   • Level 3 (Applying): Problem-solving, code snippets, and numerical calculations.\n" +
      "   • Level 4 (Analyzing): Error identification, edge cases, and design trade-offs.\n" +
      "5. Review & Save: Generated questions appear with plausible distractors, ready to launch or edit.",
    keywords: [
      "ai question generator",
      "generate questions",
      "pdf upload",
      "docx upload",
      "bloom taxonomy",
      "distractors",
      "auto quiz",
      "generate quiz from document",
      "lecture notes",
    ],
    suggestedQuestions: [
      "How do I generate questions from a PDF?",
      "What file formats can I upload for AI generation?",
      "What is Bloom's Taxonomy in KCT PULSE?",
    ],
    relatedTopics: ["kb-questions-polls-quizzes", "kb-ai-multi-provider-fleet"],
  },
  {
    id: "kb-exam-integrity-proctoring-engine",
    title: "Exam Integrity & Proctoring Violation Tracking",
    category: "Student",
    summary:
      "Anti-cheating protections including tab switching tracking, fullscreen enforcement, and proctoring event logs.",
    content:
      "For graded quizzes and continuous assessments, faculty can enable 'Exam Integrity Mode':\n" +
      "• Fullscreen Enforcement: The student browser is placed into full-screen mode. Any exit (Esc key, window resize, focus loss) is logged with exact duration.\n" +
      "• Tab Departure & Window Blur Tracking: Switching to another tab or browser window is recorded as a `TAB_BLUR` event.\n" +
      "• Copy-Paste & Right-Click Restrictions: Clipboard copying and context menu inspect elements are disabled on the question view.\n" +
      "• Live Violation Counters: Faculty receive real-time violation flags on the live control room (`/dashboard/session/$id`) showing participant risk scores.\n" +
      "• AI Proctoring Summary: Faculty can generate an automated audit summary of proctoring events when reviewing grades.",
    keywords: [
      "exam integrity",
      "anti cheat",
      "cheating",
      "proctoring",
      "tab switch",
      "fullscreen",
      "blur",
      "copy paste",
      "lockdown",
      "violations",
    ],
    suggestedQuestions: [
      "How does anti-cheating work?",
      "Can students switch tabs during a quiz?",
      "How do faculty see cheating logs?",
    ],
    relatedTopics: ["kb-questions-polls-quizzes", "kb-classroom-intelligence"],
  },
];

