import type { KnowledgeItem } from "./types";

export const conversationalGreetingsKnowledge: KnowledgeItem[] = [
  {
    id: "kb-greeting-welcome",
    title: "Greeting & Welcome to KCT PULSE",
    category: "General",
    summary:
      "Welcoming greeting and quick orientation for students, faculty, and administrators using KCT PULSE.",
    content:
      "Hello and welcome to KCT PULSE! 👋 I'm your interactive assistant for Kumaraguru College of Technology's classroom engagement platform.\n\n" +
      "Here is how I can help you today:\n" +
      "• 🎓 Faculty: Create live sessions, launch polls/quizzes/word clouds, auto-generate Bloom's Taxonomy questions from documents, or export lecture reports.\n" +
      "• 📱 Students: Join sessions using a 6-character shortcode (e.g., KCT001) or QR code with zero login needed.\n" +
      "• 📺 Presenters: Embed live results directly into PowerPoint or Google Slides via iframes.\n" +
      "• 🛡️ Administrators: Monitor system health, login telemetry, and WAF security at /dashboard/developer-waf.\n\n" +
      "What would you like to explore?",
    keywords: [
      "hi",
      "hello",
      "hey",
      "heya",
      "greetings",
      "good morning",
      "good afternoon",
      "good evening",
      "namaste",
      "vanakkam",
      "yo",
      "sup",
      "whats up",
      "howdy",
      "welcome",
    ],
    suggestedQuestions: [
      "How do students join a session?",
      "How do I create a new quiz?",
      "How to embed live polls into Google Slides?",
    ],
    relatedTopics: ["kb-platform-overview", "kb-student-workflows", "kb-faculty-workflows"],
  },
  {
    id: "kb-bot-identity",
    title: "Chatbot Identity & Assistant Capabilities",
    category: "General",
    summary:
      "Information about PULSE Assistant, what it can do, and how it assists users across the campus platform.",
    content:
      "I am **PULSE AI Assistant**, the dedicated pedagogical and navigation assistant built for **KCT PULSE**.\n\n" +
      "My capabilities include:\n" +
      "1. 🚀 Instant Answers: Real-time assistance on hosting lectures, question authoring, student join workflows, and reports.\n" +
      "2. 🧠 Classroom Intelligence: Explaining engagement scoring formulas, concept error clustering, and weak topic detection.\n" +
      "3. 🔒 Security & Integrity: Explaining exam lock-down modes, tab-switch tracking, fullscreen enforcement, and KCT SHIELD WAF.\n" +
      "4. 🤖 Multi-Provider AI: Guiding automated question generation powered by NVIDIA NIM, Groq, Google Gemini, and Together AI.\n" +
      "5. 🏛️ Campus Heritage: Answering questions about Kumaraguru College of Technology (KCT), Coimbatore.",
    keywords: [
      "who are you",
      "what is your name",
      "what are you",
      "what can you do",
      "help",
      "help me",
      "how can you help",
      "features",
      "capabilities",
      "assistant",
      "bot",
      "pulse bot",
    ],
    suggestedQuestions: [
      "What is KCT PULSE?",
      "How do quizzes work?",
      "What AI models power the platform?",
    ],
    relatedTopics: ["kb-platform-overview", "kb-pulse-features"],
  },
  {
    id: "kb-app-appreciation",
    title: "User Appreciation, Thanks & Polite Closures",
    category: "General",
    summary:
      "Responses for user thanks, gratitude, and conversation endings.",
    content:
      "You're very welcome! 😊 I'm always here to help make your classroom and presentation experience smoother.\n\n" +
      "If you ever need help with session hosting, student attendance, presentation slides, or analytics, just ask. Have a productive session!",
    keywords: [
      "thanks",
      "thank you",
      "thank you so much",
      "thx",
      "tysm",
      "appreciate it",
      "awesome",
      "great",
      "cool",
      "bye",
      "goodbye",
      "see you",
      "nice",
    ],
    suggestedQuestions: [
      "How do I export PDF reports?",
      "How to embed into PowerPoint?",
      "How does engagement scoring work?",
    ],
    relatedTopics: ["kb-platform-overview", "kb-faculty-workflows"],
  },
];

